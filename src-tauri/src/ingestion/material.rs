use std::path::Path;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use super::{EventBuilder, ledger_builder::LedgerBuilder};

/// Commit a project's material, canonical rows, and deterministic findings together.
pub fn persist_material(conn: &mut Connection, project_id: &str, path: &Path) -> Result<Value, String> {
    persist_with_mode(conn,project_id,path,false)
}
pub fn persist_ledger_snapshot(conn: &mut Connection, project_id: &str, path: &Path) -> Result<Value, String> {
    persist_with_mode(conn,project_id,path,true)
}
fn persist_with_mode(conn: &mut Connection, project_id: &str, path: &Path, ledger_only: bool) -> Result<Value, String> {
    conn.busy_timeout(std::time::Duration::from_secs(10)).map_err(|e| e.to_string())?;
    let bytes = std::fs::read(path).map_err(|e| format!("자료를 읽을 수 없습니다: {}", e))?;
    let source_hash = format!("{:x}", md5::compute(&bytes));
    let file_name = path.file_name().and_then(|s| s.to_str()).ok_or("Invalid file name")?;
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let object_type = if ledger_only { "LEDGER" } else if file_name.to_lowercase().contains("policy") || file_name.contains("규정") {
        "POLICY"
    } else {
        match ext.as_str() {
            "csv" | "xls" | "xlsx" => "LEDGER",
            "eml" | "msg" => "EMAIL",
            "pdf" | "docx" | "doc" => "DOC",
            "txt" | "json" => "DATA",
            _ => return Err("지원하지 않는 자료 형식입니다.".into()),
        }
    };
    let events = if object_type == "LEDGER" {
        let rows = LedgerBuilder { file_path: path.to_string_lossy().into_owned() }.build_events();
        if rows.is_empty() { return Err("분석 가능한 전표가 없습니다. 날짜·금액 열과 파일 형식을 확인해 주세요.".into()); }
        rows
    } else { vec![] };

    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate).map_err(|e| e.to_string())?;
    let exists: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM audit_projects WHERE id = ?1)", [project_id], |r| r.get(0)).map_err(|e| e.to_string())?;
    if !exists { return Err("저장할 감사 프로젝트를 먼저 선택해 주세요.".into()); }
    let duplicate: Option<String> = tx.query_row(
        "SELECT id FROM audit_object WHERE project_id = ?1 AND json_extract(extracted_fields, '$.source_hash') = ?2 AND status = 'ANALYZED' LIMIT 1",
        params![project_id, source_hash], |r| r.get(0)
    ).optional().map_err(|e| e.to_string())?;
    if let Some(object_id) = duplicate {
        return Ok(json!({"status":"ANALYZED", "object_id":object_id,"object_type":object_type,"file_name":file_name,"duplicate":true}));
    }
    let previously_registered: bool = tx.query_row(
        "SELECT EXISTS(SELECT 1 FROM audit_object WHERE project_id=?1 AND json_extract(extracted_fields,'$.file_path')=?2 AND status='ANALYZED')",
        params![project_id, path.to_string_lossy().as_ref()], |r| r.get(0)
    ).map_err(|e| e.to_string())?;
    if previously_registered {
        return Err("이미 등록한 파일의 내용이 바뀌었습니다. 기존 자료와 비교해 중복 거래를 제외한 추가분만 별도 파일로 올려 주세요.".into());
    }
    let object_id = format!("obj-{}", uuid::Uuid::new_v4());
    let metadata = json!({"file_path":path.to_string_lossy(),"file_name":file_name,"source_hash":source_hash,"row_count":events.len()});
    tx.execute("INSERT INTO audit_object (id,object_type,source,extracted_fields,project_id,status) VALUES (?1,?2,'file',?3,?4,'ANALYZING')",
        params![object_id,object_type,metadata.to_string(),project_id]).map_err(|e| e.to_string())?;
    for event in &events {
        tx.execute("INSERT OR IGNORE INTO entity_master (id,entity_type,canonical_name,normalized_key,risk_score) VALUES (?1,'VENDOR',?1,?2,0.0)",
            params![event.entity_id,event.entity_id.to_lowercase()]).map_err(|e| e.to_string())?;
        tx.execute("INSERT INTO entity_event (id,entity_id,event_type,amount,event_date,description,source_object_id,is_flagged,risk_delta,source_type,metadata,account_code,account_name,debit,credit,net_amount)
            VALUES (?1,?2,?3,?4,?5,?6,?7,0,0.0,'LEDGER',?8,?9,?10,?11,?12,?13)",
            params![event.id,event.entity_id,event.event_type,event.amount,event.event_date,event.description,object_id,event.metadata,event.account_code,event.account_name,event.debit,event.credit,event.net_amount])
            .map_err(|e| e.to_string())?;
    }
    let findings = if object_type == "LEDGER" {
        crate::ledger_engine::scan_ingested_ledger(&tx, &object_id, project_id)?
    } else { 0 };
    if object_type == "LEDGER" {
        tx.execute("INSERT INTO account_month_profile (object_id,account_code,year_month,total_debit,total_credit,net_change,transaction_count)
            SELECT source_object_id,account_code,substr(event_date,1,7),SUM(debit),SUM(credit),SUM(net_amount),COUNT(*)
            FROM entity_event WHERE source_object_id=?1 GROUP BY account_code,substr(event_date,1,7)", [&object_id]).map_err(|e| e.to_string())?;
    }
    if object_type == "EMAIL" || object_type == "DOC" {
        tx.execute("INSERT OR IGNORE INTO entity_master (id,entity_type,canonical_name,normalized_key,risk_score) VALUES ('SYSTEM_CONTEXT','SYSTEM','System Context','system_context',0.0)", []).map_err(|e| e.to_string())?;
        tx.execute("INSERT INTO entity_event (id,entity_id,event_type,event_date,description,source_object_id,source_type,metadata)
            VALUES (?1,'SYSTEM_CONTEXT',?2,datetime('now'),?3,?4,?5,?6)",
            params![uuid::Uuid::new_v4().to_string(),if object_type=="EMAIL" {"COMMUNICATION"} else {"DOCUMENT"},format!("{} Ingested: {}",object_type,file_name),object_id,object_type,metadata.to_string()]).map_err(|e| e.to_string())?;
    }
    if object_type == "POLICY" {
        tx.execute("INSERT INTO review_tasks (id,session_id,object_id,reason,status,snapshot_data)
            SELECT ?1,id,?2,?3,'PENDING',?4 FROM audit_session WHERE project_id=?5 AND status='OPEN' ORDER BY created_at DESC LIMIT 1",
            params![uuid::Uuid::new_v4().to_string(),object_id,format!("New policy uploaded: [{}]",file_name),metadata.to_string(),project_id]).map_err(|e| e.to_string())?;
    }
    tx.execute("UPDATE audit_object SET status='ANALYZED' WHERE id=?1", [&object_id]).map_err(|e| e.to_string())?;
    tx.execute("INSERT INTO audit_data (project_type,file_name,file_type,file_path) VALUES (?1,?2,?3,?4)",params![project_id,file_name,ext,path.to_string_lossy().as_ref()]).map_err(|e| e.to_string())?;
    tx.execute("UPDATE audit_projects SET status=CASE WHEN status='Planning' THEN 'Fieldwork' ELSE status END,
        progress_pct=MIN(99,progress_pct+5),findings_count=(SELECT COUNT(*) FROM audit_issues WHERE project_type=?1 OR audit_id=?1) WHERE id=?1",[project_id]).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    Ok(json!({"status":"ANALYZED","object_id":object_id,"object_type":object_type,"file_name":file_name,"duplicate":false,"inserted_rows":events.len(),"findings_count":findings}))
}
