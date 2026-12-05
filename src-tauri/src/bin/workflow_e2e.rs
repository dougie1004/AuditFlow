// Synthetic-data workflow runner. No windows or user database access.
#[path = "../config.rs"]
mod config;
#[path = "../reporting.rs"]
mod reporting;
#[path = "../models.rs"]
mod models;
#[path = "../database.rs"]
mod database;
#[path = "../auto_intake.rs"]
mod auto_intake;
#[path = "../file_utils.rs"]
mod file_utils;
#[path = "../ai.rs"]
mod ai;
#[path = "../commands.rs"]
mod commands;
#[path = "../commands_append.rs"]
mod commands_append;
#[path = "../audit_engine.rs"]
mod audit_engine;
#[path = "../file_loader.rs"]
mod file_loader;
#[path = "../parser.rs"]
mod parser;
#[path = "../domain_map.rs"]
mod domain_map;
#[path = "../dedup.rs"]
mod dedup;
#[path = "../scenarios_seeder.rs"]
mod scenarios_seeder;
#[path = "../mapper.rs"]
mod mapper;
#[path = "../compliance_dd_flow.rs"]
mod compliance_dd_flow;
#[path = "../ai_detection.rs"]
mod ai_detection;
#[path = "../debug_api.rs"]
mod debug_api;
#[path = "../constitution.rs"]
mod constitution;
#[path = "../assurance/mod.rs"]
mod assurance;
#[path = "../simulator.rs"]
mod simulator;
#[path = "../compliance_judge.rs"]
mod compliance_judge;
#[path = "../ledger_engine.rs"]
mod ledger_engine;
#[path = "../entity_resolver.rs"]
mod entity_resolver;
#[path = "../ingestion/mod.rs"]
mod ingestion;
#[path = "../risk_interpret.rs"]
mod risk_interpret;
#[path = "../risk_score.rs"]
mod risk_score;
#[path = "../rule_weights.rs"]
mod rule_weights;
#[path = "../error.rs"]
mod error;
#[path = "../flux_engine.rs"]
mod flux_engine;
#[path = "../scenario_registry.rs"]
mod scenario_registry;
#[path = "../context_builder.rs"]
mod context_builder;

#[path = "workflow_ui/server.rs"]
mod workflow_ui;

use tauri::Manager;
use serde_json::json;

fn project(id: &str) -> models::AuditProject {
    serde_json::from_value(json!({
        "id": id, "title": format!("Workflow E2E {}", id), "status":"Planning",
        "progress_pct":0,"findings_count":0,"risk_score":0,
        "start_date":"2026-01-01","end_date":"2026-12-31","lead_auditor":"예시 감사 담당자"
    })).unwrap()
}

async fn verify(app: tauri::AppHandle) -> Result<serde_json::Value,String> {
    let a=commands::create_audit_project(app.clone(),project("E2E-A"))?;
    let b=commands::create_audit_project(app.clone(),project("E2E-B"))?;
    if commands::create_audit_project(app.clone(), project(&a)).is_ok() {return Err("Duplicate project was overwritten".into());}
    let sessions=commands::get_audit_sessions(app.clone(),Some(a.clone()))?;
    if sessions.len()!=1 {return Err("Default session not atomic".into());}
    let fixture=std::env::current_dir().unwrap().join("tests/golden_dataset/golden_ledger_sprint8a.csv");
    let upload=commands::ingest_material(app.clone(),a.clone(),fixture.to_string_lossy().into_owned())?;
    let issues=commands::get_audit_issues(app.clone(),a.clone())?;
    if !issues.iter().any(|i| i.issue_title.starts_with("[LDG-03]")) || !issues.iter().any(|i| i.issue_title.starts_with("[LDG-08]")) {
        return Err("Upload completed but expected ledger rules were not run".into());
    }
    if !commands::get_audit_issues(app.clone(),b.clone())?.is_empty() {return Err("Project findings leaked".into());}
    if !commands::get_files_by_type(app.clone(),b.clone())?.is_empty() {return Err("Project files leaked".into());}
    let duplicate=commands::ingest_material(app.clone(),a.clone(),fixture.to_string_lossy().into_owned())?;
    if duplicate["duplicate"] != true || commands::get_audit_issues(app.clone(),a.clone())?.len()!=issues.len() {return Err("Duplicate upload created findings".into());}
    let files=commands::get_files_by_type(app.clone(),a.clone())?;
    if files.len()!=1 || files[0]["file_path"]!=fixture.to_string_lossy().as_ref() {return Err("Uploaded file not restorable".into());}
    if commands::ingest_material(app.clone(),"NOT-A-PROJECT".into(),fixture.to_string_lossy().into_owned()).is_ok() {return Err("Invalid project accepted".into());}
    if commands_append::create_clarification_request(app.clone(),-1,"Invalid".into(),"Test".into()).is_ok() {return Err("Orphan clarification accepted".into());}
    if commands_append::submit_clarification_answer(app.clone(),"missing".into(),"Invalid".into()).is_ok() {return Err("Missing clarification silently accepted".into());}
    let request=commands_append::create_clarification_request(app.clone(),issues[0].id,"같은 금액의 거래가 반복된 이유와 승인 근거를 알려 주세요.".into(),"예시 담당 부서".into())?;
    commands_append::submit_clarification_answer(app.clone(),request.clone(),"각 거래의 계약서와 승인서를 확인해 주세요. 예시 자료 번호는 E2E-APPROVAL-001입니다.".into())?;
    let clarifications=commands_append::get_clarifications_by_issue(app.clone(),issues[0].id)?;
    if !clarifications.iter().any(|c| c["id"]==request && c["status"]=="ANSWERED") {return Err("Clarification not persisted".into());}
    let report=commands::generate_professional_report(app.clone(),a.clone()).await?;
    if !report.contains("답변 완료: 1건") || !report.contains("각 거래의 계약서와 승인서를 확인해 주세요. 예시 자료 번호는 E2E-APPROVAL-001입니다.") || report.contains("E2E-B") {return Err("Report evidence/clarification scope mismatch".into());}
    if commands::get_latest_professional_report(app.clone(),a.clone())?.as_ref()!=Some(&report) {return Err("Report not persisted".into());}
    if commands::get_latest_professional_report(app.clone(),b.clone())?.is_some() || commands::generate_professional_report(app.clone(),b.clone()).await.is_ok() {return Err("Empty project inherited report".into());}
    let conn=rusqlite::Connection::open(app.path().app_data_dir().unwrap().join("audit_data_v4.db")).map_err(|e|e.to_string())?;
    let invalid_file=app.path().app_data_dir().unwrap().join("invalid.csv");
    std::fs::write(&invalid_file,"not,a,ledger\ninvalid,row,data\n").map_err(|e|e.to_string())?;
    if commands::ingest_material(app.clone(),b.clone(),invalid_file.to_string_lossy().into_owned()).is_ok() {return Err("Invalid ledger accepted".into());}
    let c=commands::create_audit_project(app.clone(),project("E2E-ROLLBACK"))?;
    let mut failure_conn=rusqlite::Connection::open(app.path().app_data_dir().unwrap().join("audit_data_v4.db")).map_err(|e|e.to_string())?;
    failure_conn.execute_batch("CREATE TEMP TRIGGER e2e_reject_issue BEFORE INSERT ON audit_issues BEGIN SELECT RAISE(ABORT,'e2e forced write failure'); END;").map_err(|e|e.to_string())?;
    if ingestion::material::persist_material(&mut failure_conn,&c,&fixture).is_ok() {return Err("Scan persistence failure was hidden".into());}
    if !commands::get_audit_objects(app.clone(),Some(c.clone()))?.is_empty() || !commands::get_files_by_type(app.clone(),c.clone())?.is_empty() || !commands::get_audit_issues(app.clone(),c)?.is_empty() {return Err("Failed upload partially committed".into());}
    let b_upload=commands::ingest_material(app.clone(),b.clone(),fixture.to_string_lossy().into_owned())?;
    if b_upload["duplicate"]==true || commands::get_audit_issues(app.clone(),b.clone())?.len()!=issues.len() {return Err("File deduplication crossed projects".into());}
    let event_count:i64=conn.query_row("SELECT COUNT(*) FROM entity_event WHERE source_object_id=?1",[upload["object_id"].as_str().unwrap()],|r|r.get(0)).map_err(|e|e.to_string())?;
    if event_count!=upload["inserted_rows"].as_i64().unwrap() {return Err("Canonical ledger duplicated".into());}
    Ok(json!({"status":"PASS","project_a":a,"project_b":b,"upload":upload,"findings":issues.len(),"checks":["rapid_project_creation","duplicate_project_rejected","default_session_atomic","upload_rules_ldg03_ldg08","project_issue_isolation","project_file_isolation","duplicate_upload_idempotent","file_restoration","invalid_project_rejected","orphan_clarification_rejected","missing_clarification_rejected","clarification_answer_persisted","report_evidence_and_answer","report_saved","empty_project_report_rejected","canonical_rows_not_duplicated","invalid_ledger_rejected","scan_failure_rollback","deduplication_scoped_to_project"],"clarifications":clarifications,"report":report,"database":app.path().app_data_dir().unwrap().join("audit_data_v4.db")}))
}

fn reopen(app: tauri::AppHandle, previous: &serde_json::Value) -> Result<serde_json::Value,String> {
    let a=previous["project_a"].as_str().ok_or("Missing project A")?.to_string();
    let b=previous["project_b"].as_str().ok_or("Missing project B")?.to_string();
    if commands::get_audit_issues(app.clone(),a.clone())?.len() as u64 != previous["findings"].as_u64().unwrap() {return Err("Findings lost after restart".into());}
    if commands::get_files_by_type(app.clone(),a.clone())?.len()!=1 {return Err("File lost after restart".into());}
    if commands::get_latest_professional_report(app.clone(),a)?.as_deref()!=previous["report"].as_str() {return Err("Report changed after restart".into());}
    if commands::get_latest_professional_report(app.clone(),b)?.is_some() {return Err("Report leaked after restart".into());}
    let request=previous["clarifications"][0]["id"].as_str().ok_or("Missing request")?;
    let conn=rusqlite::Connection::open(app.path().app_data_dir().unwrap().join("audit_data_v4.db")).map_err(|e|e.to_string())?;
    let status:String=conn.query_row("SELECT status FROM clarification_request WHERE id=?1",[request],|r|r.get(0)).map_err(|e|e.to_string())?;
    if status!="ANSWERED" {return Err("Answer lost after restart".into());}
    Ok(json!({"status":"PASS","mode":"restart","checks":["findings_restored","files_restored","report_restored_unchanged","report_project_isolation","clarification_restored"]}))
}

fn main() {
    dotenvy::dotenv().ok();
    let serve = std::env::args().nth(1).as_deref() == Some("--serve");
    let output=std::env::args().nth(if serve {2} else {1}).expect("Output JSON path required");
    let previous=std::env::args().nth(if serve {3} else {2}).map(|path| serde_json::from_slice::<serde_json::Value>(&std::fs::read(path).expect("Previous result missing")).expect("Invalid previous result"));
    let mut context=tauri::generate_context!();
    // Separate application identifier isolates all app_data_dir() calls from user data.
    context.config_mut().identifier=if let Some(previous)=&previous {
        let db=std::path::Path::new(previous["database"].as_str().expect("Missing database"));
        let identifier=db.parent().and_then(|p|p.file_name()).and_then(|s|s.to_str()).expect("Invalid test database path");
        assert!(identifier.starts_with("com.auditflow.e2e-"), "Only isolated E2E databases may be reopened");
        identifier.to_string()
    } else { format!("com.auditflow.e2e-{}",uuid::Uuid::new_v4().simple()) };
    context.config_mut().app.windows.clear();
    tauri::Builder::default().setup(move |app| {
        database::initialize_database(app.handle())?;
        let handle=app.handle().clone();
        if serve {
            if !cfg!(debug_assertions) { return Err("UI test server is debug-only".into()); }
            commands::register_user(handle.clone(), "Workflow UI Tester".into(), "tester@example.invalid".into(), "Synthetic test".into(), "Trial".into())?;
            workflow_ui::start(handle, std::path::PathBuf::from(output))?;
            return Ok(());
        }
        tauri::async_runtime::spawn(async move {
            let result=if let Some(previous)=previous { reopen(handle.clone(), &previous) } else { verify(handle.clone()).await };
            let code=if result.is_ok(){0}else{1};
            let result=result.unwrap_or_else(|error|json!({"status":"FAIL","error":error,"database":handle.path().app_data_dir().unwrap().join("audit_data_v4.db")}));
            std::fs::write(output,serde_json::to_vec_pretty(&result).unwrap()).unwrap();
            handle.exit(code);
        });
        Ok(())
    }).run(context).expect("Workflow E2E runtime failed");
}
