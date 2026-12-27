use tauri::AppHandle;
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use tauri::Manager;

#[tauri::command]
pub fn promote_risk_to_review(app_handle: AppHandle, session_id: String, signal_id: String) -> Result<String, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    // 1. Fetch risk details from suspicion_inbox (the AI insight)
    let (observation, related_tx_ids, metadata) = conn.query_row(
        "SELECT observation, related_tx_ids, metadata FROM suspicion_inbox WHERE signal_id = ?1",
        params![signal_id],
        |row| Ok((
            row.get::<_, String>(0)?,
            row.get::<_, Option<String>>(1)?,
            row.get::<_, Option<String>>(2)?
        ))
    ).map_err(|e| e.to_string())?;

    // 2. Determine Linked Object ID
    // If related_tx_ids is JSON array, pick first. Else use full string. Fallback to signal_id.
    let related_tx_str = related_tx_ids.unwrap_or_default(); // ALLOW_MOCK: optional relation metadata; existing signal_id is used below.
    let object_id = if related_tx_str.starts_with('[') {
         // Simple heuristic parse: find first quoted string inside
         related_tx_str.split('"').nth(1).unwrap_or(&signal_id).to_string()
    } else if !related_tx_str.is_empty() {
         related_tx_str.clone()
    } else {
        signal_id.clone()
    };

    // 3. Insert into review_item (The "Queue")
    let new_review_id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO review_item (
            id, session_id, object_id, relation_candidate_id, reason, status, snapshot_data, created_at, reviewer_note
        ) VALUES (?1, ?2, ?3, ?4, ?5, 'PENDING', ?6, CURRENT_TIMESTAMP, '')",
        params![
            new_review_id,
            session_id,
            object_id,
            signal_id,
            observation,
            metadata.unwrap_or_default()
        ]
    ).map_err(|e| e.to_string())?;

    // 4. Mark suspicion as Processed so it doesn't clutter the inbox
    conn.execute(
        "UPDATE suspicion_inbox SET status = 'In Review' WHERE signal_id = ?1",
        params![signal_id]
    ).map_err(|e| e.to_string())?;

    Ok(new_review_id)
}


#[tauri::command]
pub fn create_clarification_request(
    app_handle: AppHandle, 
    issue_id: i64, 
    question: String, 
    auditee_dept: String
) -> Result<String, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    if question.trim().is_empty() || auditee_dept.trim().is_empty() {
        return Err("소명 질문과 담당 부서를 입력해 주세요.".into());
    }
    let exists: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM audit_issues WHERE id=?1)", [issue_id], |r| r.get(0)).map_err(|e| e.to_string())?;
    if !exists { return Err("소명 대상 발견 사항을 찾을 수 없습니다.".into()); }
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO clarification_request (id, issue_id, auditor_id, auditee_dept, question) VALUES (?1, ?2, 'AUDITOR_01', ?3, ?4)",
        params![id, issue_id, auditee_dept, question]
    ).map_err(|e| e.to_string())?;

    Ok(id)
}

#[tauri::command]
pub fn get_clarifications_by_issue(app_handle: AppHandle, issue_id: i64) -> Result<Vec<Value>, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    let mut stmt = conn.prepare(
        "SELECT id, question, answer, status, created_at, answered_at, auditee_dept FROM clarification_request WHERE issue_id = ?1 ORDER BY created_at ASC"
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map(params![issue_id], |row| {
        Ok(json!({
            "id": row.get::<_, String>(0)?,
            "question": row.get::<_, String>(1)?,
            "answer": row.get::<_, Option<String>>(2)?,
            "status": row.get::<_, String>(3)?,
            "created_at": row.get::<_, String>(4)?,
            "answered_at": row.get::<_, Option<String>>(5)?,
            "auditee_dept": row.get::<_, String>(6)?
        }))
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

#[tauri::command]
pub fn submit_clarification_answer(app_handle: AppHandle, request_id: String, answer: String) -> Result<(), String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    if answer.trim().is_empty() { return Err("소명 답변을 입력해 주세요.".into()); }
    let changed = conn.execute(
        "UPDATE clarification_request SET answer = ?1, status = 'ANSWERED', answered_at = CURRENT_TIMESTAMP WHERE id = ?2",
        params![answer, request_id]
    ).map_err(|e| e.to_string())?;

    if changed != 1 { return Err("소명 요청을 찾을 수 없습니다.".into()); }

    Ok(())
}
#[tauri::command]
pub fn get_parameter_overrides(app_handle: AppHandle) -> Result<Vec<Value>, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    let mut stmt = conn.prepare(
        "SELECT scenario_id, parameter_key, parameter_value, updated_at, actor_id, reason FROM scenario_parameter_overrides"
    ).map_err(|e| e.to_string())?;

    let rows = stmt.query_map([], |row| {
        Ok(json!({
            "scenario_id": row.get::<_, String>(0)?,
            "parameter_key": row.get::<_, String>(1)?,
            "parameter_value": row.get::<_, String>(2)?,
            "updated_at": row.get::<_, String>(3)?,
            "actor_id": row.get::<_, Option<String>>(4)?,
            "reason": row.get::<_, Option<String>>(5)?
        }))
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

#[tauri::command]
pub fn set_parameter_override(
    app_handle: AppHandle,
    scenario_id: String,
    parameter_key: String,
    parameter_value: String,
    actor_id: String,
    reason: String
) -> Result<(), String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let mut conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    let tx = conn.transaction().map_err(|e| e.to_string())?;

    // 1. Get the old value if exists
    let old_value: Option<String> = tx.query_row(
        "SELECT parameter_value FROM scenario_parameter_overrides WHERE scenario_id = ?1 AND parameter_key = ?2",
        params![scenario_id, parameter_key],
        |row| row.get(0)
    ).ok();

    // 2. Insert or replace new override
    tx.execute(
        "INSERT OR REPLACE INTO scenario_parameter_overrides (scenario_id, parameter_key, parameter_value, actor_id, reason, updated_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP)",
        params![scenario_id, parameter_key, parameter_value, actor_id, reason]
    ).map_err(|e| e.to_string())?;

    // 3. Log history
    tx.execute(
        "INSERT INTO scenario_parameter_override_history (scenario_id, parameter_key, old_value, new_value, actor_id, reason, changed_at) 
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, CURRENT_TIMESTAMP)",
        params![scenario_id, parameter_key, old_value, parameter_value, actor_id, reason]
    ).map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_parameter_override_history(app_handle: AppHandle, scenario_id: Option<String>) -> Result<Vec<Value>, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    let mut query = "SELECT id, scenario_id, parameter_key, old_value, new_value, changed_at, actor_id, reason FROM scenario_parameter_override_history".to_string();
    if scenario_id.is_some() {
        query.push_str(" WHERE scenario_id = ?1");
    }
    query.push_str(" ORDER BY changed_at DESC");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;

    let mapper = |row: &rusqlite::Row| -> rusqlite::Result<Value> {
        Ok(json!({
            "id": row.get::<_, i64>(0)?,
            "scenario_id": row.get::<_, String>(1)?,
            "parameter_key": row.get::<_, String>(2)?,
            "old_value": row.get::<_, Option<String>>(3)?,
            "new_value": row.get::<_, String>(4)?,
            "changed_at": row.get::<_, String>(5)?,
            "actor_id": row.get::<_, String>(6)?,
            "reason": row.get::<_, String>(7)?
        }))
    };

    let mut results = Vec::new();
    if let Some(ref sid) = scenario_id {
        let rows = stmt.query_map(params![sid], mapper).map_err(|e| e.to_string())?;
        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
    } else {
        let rows = stmt.query_map([], mapper).map_err(|e| e.to_string())?;
        for row in rows {
            results.push(row.map_err(|e| e.to_string())?);
        }
    }

    Ok(results)
}


#[tauri::command]
pub async fn run_autonomous_investigation(
    app_handle: tauri::AppHandle,
    issue_id: i64,
) -> Result<crate::autonomous_investigator::InvestigationTrace, String> {
    let trace = {
        let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
        let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
        crate::autonomous_investigator::investigate_issue(&conn, issue_id)?
    };
    Ok(crate::autonomous_investigator::enrich_trace_with_ai(trace).await)
}

#[tauri::command]
pub async fn record_adjudication_and_learn(
    app_handle: tauri::AppHandle,
    issue_id: i64,
    scenario_id: String,
    verdict: String,
    rationale: String,
) -> Result<crate::self_learning::LearningOutcome, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    crate::self_learning::record_verdict_and_learn(&conn, issue_id, &scenario_id, &verdict, &rationale)
}

#[tauri::command]
pub async fn get_learning_history(
    app_handle: tauri::AppHandle,
) -> Result<Vec<crate::self_learning::LearningHistoryItem>, String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    crate::self_learning::get_learning_history(&conn)
}

#[tauri::command]
pub async fn approve_sensitivity_override(
    app_handle: tauri::AppHandle,
    scenario_id: String,
    new_level: String,
) -> Result<(), String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    crate::self_learning::approve_sensitivity_override(&conn, &scenario_id, &new_level)
}

#[tauri::command]
pub async fn revert_sensitivity_override(
    app_handle: tauri::AppHandle,
    scenario_id: String,
) -> Result<(), String> {
    let db_path = app_handle.path().app_data_dir().unwrap().join("audit_data_v4.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    crate::self_learning::revert_sensitivity_override(&conn, &scenario_id)
}
