//! Debug-only loopback transport for exercising the actual UI against an isolated Tauri app.
//! Never registered by the production desktop binary. Only synthetic fixtures are readable.
use std::{io::{Read, Write}, net::{TcpListener, TcpStream}, path::PathBuf};
use serde_json::{json, Value};
use tauri::Manager;
use crate::{commands, commands_append};

pub fn start(app: tauri::AppHandle, session_path: PathBuf) -> Result<(), String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let token = uuid::Uuid::new_v4().to_string();
    let session = json!({"port":listener.local_addr().map_err(|e|e.to_string())?.port(),
        "token":token,"identifier":app.config().identifier,
        "database":app.path().app_data_dir().map_err(|e|e.to_string())?.join("audit_data_v4.db")});
    std::fs::write(&session_path, serde_json::to_vec_pretty(&session).map_err(|e|e.to_string())?).map_err(|e|e.to_string())?;
    let fixture_root = std::env::current_dir().map_err(|e|e.to_string())?.join("tests/golden_dataset");
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            if let Ok(mut stream) = stream {
                if let Err(error) = handle(&mut stream, &app, &token, &fixture_root) {
                    let _ = reply(&mut stream, json!({"ok":false,"error":error}));
                }
            }
        }
    });
    println!("Workflow UI backend ready (isolated DB; no native windows).");
    Ok(())
}

fn reply(stream: &mut TcpStream, body: Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(&body).map_err(|e|e.to_string())?;
    write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",bytes.len()).map_err(|e|e.to_string())?;
    stream.write_all(&bytes).map_err(|e|e.to_string())
}

fn handle(stream: &mut TcpStream, app: &tauri::AppHandle, token: &str, fixture_root: &PathBuf) -> Result<(), String> {
    stream.set_read_timeout(Some(std::time::Duration::from_secs(10))).map_err(|e|e.to_string())?;
    let mut bytes=Vec::new();
    let mut chunk=[0;8192];
    let header_end=loop {
        let n=stream.read(&mut chunk).map_err(|e|e.to_string())?;
        if n==0 {return Err("Incomplete request".into());}
        bytes.extend_from_slice(&chunk[..n]);
        if let Some(pos)=bytes.windows(4).position(|w|w==b"\r\n\r\n") {break pos+4;}
        if bytes.len()>16384 {return Err("Headers too large".into());}
    };
    let headers=String::from_utf8(bytes[..header_end].to_vec()).map_err(|e|e.to_string())?;
    if !headers.starts_with("POST /invoke HTTP/1.1\r\n") {return Err("Unsupported endpoint".into());}
    let header=|name:&str| -> Option<String> {headers.lines().filter_map(|l|l.split_once(':')).find(|(k,_)|k.eq_ignore_ascii_case(name)).map(|(_,v)|v.trim().to_string())};
    if header("x-auditflow-test-token").as_deref()!=Some(token) {return Err("Test session authorization required".into());}
    if let Some(origin)=header("origin") {
        if !allowed_test_origin(&origin) {return Err("Unexpected test origin".into());}
    }
    if header("content-type").as_deref()!=Some("application/json") {return Err("JSON required".into());}
    let length:usize=header("content-length").ok_or("Missing request length")?.parse().map_err(|_|"Invalid length")?;
    if length>1024*1024 {return Err("Request too large".into());}
    while bytes.len()<header_end+length {
        let n=stream.read(&mut chunk).map_err(|e|e.to_string())?;
        if n==0 {return Err("Incomplete body".into());}
        bytes.extend_from_slice(&chunk[..n]);
    }
    let request:Value=serde_json::from_slice(&bytes[header_end..header_end+length]).map_err(|e|e.to_string())?;
    let command=request["command"].as_str().ok_or("Missing command")?;
    let args=&request["args"];
    let start=std::time::Instant::now();
    let result=dispatch(app.clone(),command,args,fixture_root);
    println!("UI command {}: {} ({} ms)",command,if result.is_ok(){"OK"}else{"ERROR"},start.elapsed().as_millis());
    reply(stream,match result { Ok(value)=>json!({"ok":true,"value":value}), Err(error)=>json!({"ok":false,"error":error}) })
}

fn text(args:&Value,key:&str)->Result<String,String> {args[key].as_str().map(str::to_string).ok_or_else(||format!("Missing {}",key))}
fn value<T:serde::Serialize>(result:Result<T,String>)->Result<Value,String> {serde_json::to_value(result?).map_err(|e|e.to_string())}
fn fixture(args:&Value,root:&PathBuf)->Result<String,String> {
    let path=text(args,"filePath")?;
    let name=std::path::Path::new(&path).file_name().and_then(|s|s.to_str()).ok_or("Missing fixture name")?;
    // No arbitrary filesystem access through this transport.
    if name!="golden_ledger_sprint8a.csv" && name!="golden_ledger_sprint8a_utf8.csv" {return Err("Only synthetic workflow fixtures are allowed".into());}
    Ok(root.join(name).to_string_lossy().into_owned())
}

// Preview only snapshots owned by this isolated test DB; never arbitrary local files.
fn preview_fixture(app: &tauri::AppHandle, args: &Value, root: &PathBuf) -> Result<String,String> {
    if let Ok(path) = fixture(args, root) { return Ok(path); }
    if !app.config().identifier.starts_with("com.auditflow.e2e-auto-") { return Err("Only synthetic workflow fixtures are allowed".into()); }
    let storage = app.path().app_data_dir().map_err(|e|e.to_string())?.join("auto_intake_files");
    let storage = storage.canonicalize().map_err(|e|e.to_string())?;
    let candidate = PathBuf::from(text(args,"filePath")?).canonicalize().map_err(|e|e.to_string())?;
    if !candidate.starts_with(&storage) || !candidate.is_file() { return Err("Only owned isolated intake snapshots are allowed".into()); }
    let conn = rusqlite::Connection::open(app.path().app_data_dir().map_err(|e|e.to_string())?.join("audit_data_v4.db")).map_err(|e|e.to_string())?;
    let mut stmt = conn.prepare("SELECT snapshot_path FROM auto_intake_jobs WHERE state='DONE' AND snapshot_path IS NOT NULL").map_err(|e|e.to_string())?;
    let owned = stmt.query_map([], |r| r.get::<_,String>(0)).map_err(|e|e.to_string())?.filter_map(Result::ok).any(|p| PathBuf::from(p).canonicalize().ok().as_ref() == Some(&candidate));
    if !owned { return Err("Snapshot is not registered by this isolated test DB".into()); }
    Ok(candidate.to_string_lossy().into_owned())
}

fn dispatch(app:tauri::AppHandle,command:&str,args:&Value,root:&PathBuf)->Result<Value,String> {
    match command {
        "get_auth_status"=>commands::get_auth_status(app),
        "register_user"=>value(commands::register_user(app,text(args,"name")?,text(args,"email")?,text(args,"company")?,text(args,"tier")?)),
        "disconnect_auto_intake"=>crate::auto_intake::disconnect_auto_intake(app,text(args,"projectId")?),
        "get_auto_intake_status"=>crate::auto_intake::get_auto_intake_status(app,text(args,"projectId")?),
        "configure_auto_intake"=>{
            let folder=std::fs::canonicalize(text(args,"folderPath")?).map_err(|e|e.to_string())?;
            let allowed=std::fs::canonicalize(std::env::current_dir().map_err(|e|e.to_string())?.join("tests/auto_intake_drop")).map_err(|e|e.to_string())?;
            if !folder.starts_with(&allowed){return Err("시험 전용 폴더만 연결할 수 있습니다.".into());}
            crate::auto_intake::configure_auto_intake(app,text(args,"projectId")?,folder.to_string_lossy().into_owned(),args["enabled"].as_bool().ok_or("Missing enabled")?,args["autoReport"].as_bool().ok_or("Missing auto report")?)
        },
        "pause_auto_intake"=>crate::auto_intake::pause_auto_intake(app,text(args,"projectId")?,args["paused"].as_bool().ok_or("Missing paused")?),
        "retry_auto_intake_job"=>crate::auto_intake::retry_auto_intake_job(app,text(args,"projectId")?,text(args,"jobId")?),
        "get_optimization_stats"=>commands::get_optimization_stats(app),
        "get_multi_year_trial_balance"=>value(commands::get_multi_year_trial_balance(app,args["projectId"].as_str().map(str::to_string))),
        "get_dashboard_summary"=>commands::get_dashboard_summary(app,args["projectId"].as_str().map(str::to_string)),
        "get_system_events"=>value(commands::get_system_events(app,args["projectId"].as_str().map(str::to_string))),
        "get_risk_report_data"=>value(crate::debug_api::get_risk_report_data(app)),
        "get_assurance_map_stats"=>commands::get_assurance_map_stats(app),
        "get_audit_objects"=>value(commands::get_audit_objects(app,args["projectId"].as_str().map(str::to_string))),
        "get_relation_candidates"=>value(commands::get_relation_candidates(app,args["projectId"].as_str().map(str::to_string))),
        "get_audit_sessions"=>value(commands::get_audit_sessions(app,args["projectId"].as_str().map(str::to_string))),
        "get_review_queue"=>value(commands::get_review_queue(app,text(args,"sessionId")?)),
        "get_strategic_deviations"=>value(commands::get_strategic_deviations(app)),
        "create_audit_session"=>value(commands::create_audit_session(app,text(args,"projectId")?,text(args,"name")?,text(args,"periodStart")?,text(args,"periodEnd")?,text(args,"includedObjectTypes")?)),

        "get_all_scenarios"=>value(commands::get_all_scenarios(app)),
        "get_parameter_overrides"=>value(commands_append::get_parameter_overrides(app)),
        "get_parameter_override_history"=>value(commands_append::get_parameter_override_history(app,None)),
        "get_audit_projects"=>value(commands::get_audit_projects(app)),
        "get_audit_universe"=>value(commands::get_audit_universe(app,None)),
        "create_audit_project"=>value(commands::create_audit_project(app,serde_json::from_value(args["project"].clone()).map_err(|e|e.to_string())?)),
        "get_audit_issues"=>value(commands::get_audit_issues(app,text(args,"projectType")?)),
        "get_files_by_type"=>value(commands::get_files_by_type(app,text(args,"projectType")?)),
        "get_file_preview"=>value(commands::get_file_preview(preview_fixture(&app,args,root)?,args["limit"].as_u64().map(|n|n as usize),args["enableMasking"].as_bool())),
        "ingest_material"=>commands::ingest_material(app,text(args,"projectId")?,fixture(args,root)?),
        "create_clarification_request"=>value(commands_append::create_clarification_request(app,args["issueId"].as_i64().ok_or("Missing issue ID")?,text(args,"question")?,text(args,"auditeeDept")?)),
        "get_clarifications_by_issue"=>value(commands_append::get_clarifications_by_issue(app,args["issueId"].as_i64().ok_or("Missing issue ID")?)),
        "submit_clarification_answer"=>value(commands_append::submit_clarification_answer(app,text(args,"requestId")?,text(args,"answer")?)),
        "generate_professional_report"=>value(tauri::async_runtime::block_on(commands::generate_professional_report(app,text(args,"projectId")?))),
        "get_latest_professional_report"=>value(commands::get_latest_professional_report(app,text(args,"projectId")?)),
        _=>Err(format!("Command not exposed by isolated UI test: {}",command)),
    }
}

fn allowed_test_origin(origin: &str) -> bool {
    matches!(origin, "http://127.0.0.1:5174" | "http://127.0.0.1:5175" | "http://127.0.0.1:5180" | "http://127.0.0.1:5181")
}
#[cfg(test)]
mod origin_tests {
    #[test]
    fn test_origin_allowlist_is_explicit_loopback_only() {
        for port in [5174,5175,5180,5181] { assert!(super::allowed_test_origin(&format!("http://127.0.0.1:{}",port))); }
        for origin in ["https://example.com", "http://127.0.0.1:9999", "http://127.0.0.1:5181.evil.test", "null", "http://localhost:5181"] { assert!(!super::allowed_test_origin(origin)); }
    }
}