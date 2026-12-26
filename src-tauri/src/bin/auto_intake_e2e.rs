// Synthetic-data workflow runner. No windows or user database access.
#[path = "../ai.rs"]
mod ai;
#[path = "../ai_detection.rs"]
mod ai_detection;
#[path = "../assurance/mod.rs"]
mod assurance;
#[path = "../audit_engine.rs"]
mod audit_engine;
#[path = "../auto_intake.rs"]
mod auto_intake;
#[path = "../commands.rs"]
mod commands;
#[path = "../autonomous_investigator.rs"]
mod autonomous_investigator;
#[path = "../self_learning.rs"]
mod self_learning;
#[path = "../commands_append.rs"]
mod commands_append;
#[path = "../compliance_dd_flow.rs"]
mod compliance_dd_flow;
#[path = "../compliance_judge.rs"]
mod compliance_judge;
#[path = "../config.rs"]
mod config;
#[path = "../constitution.rs"]
mod constitution;
#[path = "../context_builder.rs"]
mod context_builder;
#[path = "../database.rs"]
mod database;
#[path = "../debug_api.rs"]
mod debug_api;
#[path = "../dedup.rs"]
mod dedup;
#[path = "../domain_map.rs"]
mod domain_map;
#[path = "../entity_resolver.rs"]
mod entity_resolver;
#[path = "../error.rs"]
mod error;
#[path = "../file_loader.rs"]
mod file_loader;
#[path = "../file_utils.rs"]
mod file_utils;
#[path = "../flux_engine.rs"]
mod flux_engine;
#[path = "../ingestion/mod.rs"]
mod ingestion;
#[path = "../ledger_engine.rs"]
mod ledger_engine;
#[path = "../mapper.rs"]
mod mapper;
#[path = "../models.rs"]
mod models;
#[path = "../parser.rs"]
mod parser;
#[path = "../reporting.rs"]
mod reporting;
#[path = "../risk_interpret.rs"]
mod risk_interpret;
#[path = "../risk_score.rs"]
mod risk_score;
#[path = "../rule_weights.rs"]
mod rule_weights;
#[path = "../scenario_registry.rs"]
mod scenario_registry;
#[path = "../scenarios_seeder.rs"]
mod scenarios_seeder;
#[path = "../simulator.rs"]
mod simulator;

#[path = "workflow_ui/server.rs"]
mod workflow_ui;

use serde_json::json;
use tauri::Manager;

fn project(id: &str) -> models::AuditProject {
    serde_json::from_value(json!({"id":id,"title":format!("자동 수집 시험 {}",id),"status":"Planning","progress_pct":0,"findings_count":0,"risk_score":0,"start_date":"2026-06-01","end_date":"2026-06-30","lead_auditor":"시험 담당자"})).unwrap()
}
fn count(c: &rusqlite::Connection, table: &str, project: &str) -> i64 {
    let query=match table{"objects"=>"SELECT COUNT(*) FROM audit_object WHERE project_id=?1","rows"=>"SELECT COUNT(*) FROM entity_event e JOIN audit_object o ON e.source_object_id=o.id WHERE o.project_id=?1","issues"=>"SELECT COUNT(*) FROM audit_issues WHERE audit_id=?1 OR project_type=?1","reports"=>"SELECT COUNT(*) FROM audit_reports WHERE project_id=?1",_=>panic!("Unknown test count")};
    c.query_row(query, [project], |r| r.get(0)).unwrap()
}
fn verify(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db = dir.join("audit_data_v4.db");
    let storage = dir.join("auto_intake_files");
    let drops = dir.join("drop-test");
    std::fs::create_dir_all(&drops).map_err(|e| e.to_string())?;
    let mut c = rusqlite::Connection::open(&db).map_err(|e| e.to_string())?;
    let mut checks = Vec::<String>::new();
    macro_rules! check {
        ($condition:expr,$label:expr) => {
            if !$condition {
                return Err($label.into());
            } else {
                checks.push($label.to_string());
            }
        };
    }
    let fixture = std::fs::read("tests/golden_dataset/golden_ledger_sprint8a_utf8.csv")
        .map_err(|e| e.to_string())?;
    let api_before = ai::get_api_stats().0;
    for id in [
        "INTAKE-A",
        "INTAKE-B",
        "INTAKE-C",
        "INTAKE-RELINK",
        "INTAKE-RECOVER",
    ] {
        commands::create_audit_project(app.clone(), project(id))?;
    }
    let a = drops.join("A");
    let b = drops.join("B");
    let d = drops.join("recover");
    for p in [&a, &b, &d] {
        std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    check!(
        c.query_row("SELECT COUNT(*) FROM auto_intake_folders", [], |r| r
            .get::<_, i64>(0))
            .unwrap()
            == 0,
        "No folder is enabled by default"
    );
    check!(
        auto_intake::configure(&db, "MISSING", &a, true, true).is_err(),
        "Unknown project cannot be configured"
    );
    auto_intake::configure(&db, "INTAKE-A", &a, true, true)?;
    check!(
        auto_intake::configure(&db, "INTAKE-B", &a, true, true).is_err(),
        "One folder cannot silently feed two projects"
    );
    auto_intake::pause(&db, "INTAKE-A", true)?;
    let original = a.join("규정_전표.csv");
    std::fs::write(&original, &fixture).map_err(|e| e.to_string())?;
    let mut t = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64;
    auto_intake::scan_once(&db, &storage, t)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 0,
        "Paused folders do not import files"
    );
    auto_intake::pause(&db, "INTAKE-A", false)?;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 1000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 0,
        "A newly discovered file waits for copy stabilization"
    );
    t += 4000;
    auto_intake::scan_once(&db, &storage, t)?;
    check!(
        count(&c, "rows", "INTAKE-A") == 35 && count(&c, "issues", "INTAKE-A") == 22,
        "Folder detection persists 35 real rows and 22 findings"
    );
    check!(
        count(&c, "reports", "INTAKE-A") == 1,
        "Background intake saves a real report draft"
    );
    check!(
        std::fs::read(&original).map_err(|e| e.to_string())? == fixture,
        "Original source bytes remain unchanged"
    );
    let snapshot: String = c
        .query_row(
            "SELECT file_path FROM audit_data WHERE project_type='INTAKE-A'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    check!(
        std::path::Path::new(&snapshot) != original && std::fs::read(&snapshot).unwrap() == fixture,
        "Registered evidence uses an independent owned snapshot"
    );
    auto_intake::scan_once(&db, &storage, t + 5000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 1 && count(&c, "reports", "INTAKE-A") == 1,
        "Unchanged files do not repeat ingestion or reports"
    );
    std::fs::write(a.join("같은내용.csv"), &fixture).unwrap();
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 1
            && c.query_row(
                "SELECT COUNT(*) FROM auto_intake_jobs WHERE state='DUPLICATE'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap()
                == 1,
        "Renamed copies are identified by content and skipped"
    );
    let mut changed = fixture.clone();
    changed.extend_from_slice(b"\n");
    std::fs::write(&original, &changed).unwrap();
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 1
            && c.query_row(
                "SELECT COUNT(*) FROM auto_intake_jobs WHERE state='CHANGED'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap()
                == 1,
        "Editing an imported path requests review without appending duplicate data"
    );
    check!(
        std::fs::read(&snapshot).unwrap() == fixture,
        "Changing an original does not alter registered evidence"
    );
    let bad = a.join("수정할파일.csv");
    std::fs::write(&bad, b"date,amount\ninvalid,wrong").unwrap();
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    let failed: String = c
        .query_row(
            "SELECT id FROM auto_intake_jobs WHERE file_name='수정할파일.csv' AND state='FAILED'",
            [],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    check!(
        count(&c, "objects", "INTAKE-A") == 1 && count(&c, "rows", "INTAKE-A") == 35,
        "Malformed files fail without partially saved audit data"
    );
    check!(
        auto_intake::retry(&db, "INTAKE-B", &failed).is_err(),
        "A project cannot retry another project's job"
    );
    auto_intake::retry(&db, "INTAKE-A", &failed)?;
    auto_intake::scan_once(&db, &storage, t + 8000)?;
    check!(
        c.query_row(
            "SELECT state FROM auto_intake_jobs WHERE id=?1",
            [&failed],
            |r| r.get::<_, String>(0)
        )
        .unwrap()
            == "FAILED",
        "Failed jobs can be retried and remain accurate if still invalid"
    );
    let one="일자,계정코드,계정명,거래처,금액,적요\n2026-06-20,410900,기타비용,RETRY_VENDOR,111111,수정한 비용\n";
    std::fs::write(&bad, one).unwrap();
    t += 20000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == 2 && count(&c, "rows", "INTAKE-A") == 36,
        "A repaired failed file is discovered and successfully processed"
    );
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        let locked_path = a.join("사용중.csv");
        std::fs::write(&locked_path, one.replace("RETRY_VENDOR", "LOCK_VENDOR")).unwrap();
        let locked = std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .share_mode(0)
            .open(&locked_path)
            .unwrap();
        t += 10000;
        auto_intake::scan_once(&db, &storage, t)?;
        auto_intake::scan_once(&db, &storage, t + 4000)?;
        check!(
            count(&c, "objects", "INTAKE-A") == 2,
            "Windows writer locks prevent reading incomplete files"
        );
        drop(locked);
        auto_intake::scan_once(&db, &storage, t + 5000)?;
        auto_intake::scan_once(&db, &storage, t + 9000)?;
        check!(
            count(&c, "objects", "INTAKE-A") == 3,
            "The same locked file is imported after it becomes readable"
        );
    }
    let partial = a.join("복사중.csv");
    std::fs::write(&partial, "일자,금액\n").unwrap();
    t += 15000;
    auto_intake::scan_once(&db, &storage, t)?;
    let before = count(&c, "objects", "INTAKE-A");
    std::fs::write(&partial, one.replace("RETRY_VENDOR", "COPY_VENDOR")).unwrap();
    auto_intake::scan_once(&db, &storage, t + 1000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == before,
        "Changing bytes restart the copy stabilization period"
    );
    auto_intake::scan_once(&db, &storage, t + 5000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == before + 1,
        "A completed copy is subsequently processed"
    );
    std::fs::write(a.join("설명.txt"), "not a ledger").unwrap();
    std::fs::create_dir_all(a.join("하위폴더")).unwrap();
    std::fs::write(a.join("하위폴더/무시.csv"), one).unwrap();
    std::fs::write(a.join("~$임시.csv"), one).unwrap();
    t += 10000;
    let before = count(&c, "objects", "INTAKE-A");
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        count(&c, "objects", "INTAKE-A") == before,
        "Unsupported, temporary and nested files are not ingested"
    );
    let big = a.join("너무큰파일.csv");
    let f = std::fs::File::create(&big).unwrap();
    f.set_len(50 * 1024 * 1024 + 1).unwrap();
    drop(f);
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        c.query_row(
            "SELECT state FROM auto_intake_jobs WHERE file_name='너무큰파일.csv'",
            [],
            |r| r.get::<_, String>(0)
        )
        .unwrap()
            == "FAILED",
        "Oversize files fail before loading their bytes into memory"
    );
    check!(
        count(&c, "objects", "INTAKE-B") == 0,
        "An unrelated project remains empty"
    );
    auto_intake::configure(&db, "INTAKE-B", &b, true, false)?;
    std::fs::write(b.join("별도프로젝트.csv"), &fixture).unwrap();
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(
        count(&c, "rows", "INTAKE-B") == 35 && count(&c, "issues", "INTAKE-B") == 22,
        "Identical content is isolated and allowed in a separately configured project"
    );
    check!(
        count(&c, "reports", "INTAKE-B") == 0,
        "Automatic report creation respects the user's disabled setting"
    );
    auto_intake::disconnect(&db, "INTAKE-B")?;
    check!(
        count(&c, "rows", "INTAKE-B") == 35
            && auto_intake::status(&c, "INTAKE-B")?["folder"].is_null(),
        "Disconnect preserves registered data and processing history"
    );
    auto_intake::configure(&db, "INTAKE-RELINK", &b, true, false)?;
    t += 10000;
    auto_intake::scan_once(&db, &storage, t)?;
    auto_intake::scan_once(&db, &storage, t + 4000)?;
    check!(count(&c,"rows","INTAKE-RELINK")==35,"An explicitly disconnected folder can be linked to another project without stale job collisions");
    commands::delete_audit_project(app.clone(), "INTAKE-RELINK".into())?;
    auto_intake::scan_once(&db, &storage, t + 10000)?;
    check!(
        auto_intake::status(&c, "INTAKE-RELINK")?["folder"].is_null(),
        "Deleting a project removes its automatic intake configuration"
    );

    c.execute(
        "UPDATE audit_projects SET status='Closed' WHERE id='INTAKE-C'",
        [],
    )
    .unwrap();
    check!(
        auto_intake::configure(&db, "INTAKE-C", &drops, true, true).is_err(),
        "Closed projects cannot enable automatic intake"
    );
    c.execute(
        "UPDATE audit_projects SET status='Closed' WHERE id='INTAKE-A'",
        [],
    )
    .unwrap();
    auto_intake::scan_once(&db, &storage, t + 10000)?;
    check!(
        !c.query_row(
            "SELECT enabled FROM auto_intake_folders WHERE project_id='INTAKE-A'",
            [],
            |r| r.get::<_, bool>(0)
        )
        .unwrap(),
        "Closing a project stops its folder intake"
    );
    for ext in ["xls", "xlsx"] {
        let pid = format!("INTAKE-FORMAT-{}", ext);
        commands::create_audit_project(app.clone(), project(&pid))?;
        let folder = drops.join(&pid);
        std::fs::create_dir_all(&folder).unwrap();
        auto_intake::configure(&db, &pid, &folder, true, false)?;
        let bytes = std::fs::read(format!("tests/golden_dataset/auto_ledger.{}", ext))
            .map_err(|e| e.to_string())?;
        let source = folder.join(format!("전표.{}", ext));
        std::fs::write(&source, &bytes).unwrap();
        t += 10000;
        auto_intake::scan_once(&db, &storage, t)?;
        auto_intake::scan_once(&db, &storage, t + 4000)?;
        check!(
            count(&c, "rows", &pid) == 35 && count(&c, "issues", &pid) == 22,
            format!(
                "Real {} workbook yields the same 35 rows and 22 findings",
                ext
            )
        );
        check!(
            std::fs::read(source).unwrap() == bytes,
            format!("Original {} workbook is preserved", ext)
        );
    }
    commands::create_audit_project(app.clone(), project("MANUAL-REVISION"))?;
    let manual = drops.join("manual.csv");
    std::fs::write(&manual, &fixture).unwrap();
    ingestion::material::persist_material(&mut c, "MANUAL-REVISION", &manual)?;
    let repeated = ingestion::material::persist_material(&mut c, "MANUAL-REVISION", &manual)?;
    check!(repeated["duplicate"] == true && count(&c, "rows", "MANUAL-REVISION") == 35,
        "Manual repeated upload does not append rows");
    let renamed = drops.join("manual-copy.csv");
    std::fs::write(&renamed, &fixture).unwrap();
    let repeated = ingestion::material::persist_material(&mut c, "MANUAL-REVISION", &renamed)?;
    check!(repeated["duplicate"] == true && count(&c, "objects", "MANUAL-REVISION") == 1,
        "Manual renamed identical content is deduplicated");
    let revised = String::from_utf8(fixture.clone()).unwrap().replacen("1525000", "1525100", 1);
    std::fs::write(&manual, revised.as_bytes()).unwrap();
    let revision = ingestion::material::persist_material(&mut c, "MANUAL-REVISION", &manual);
    check!(revision.is_err() && count(&c, "rows", "MANUAL-REVISION") == 35,
        "Modified manual source requires review without appending the original rows again");
    let extra = drops.join("additional.csv");
    std::fs::write(&extra, "일자,계정코드,계정명,거래처,금액,적요\n2026-06-30,410900,기타비용,EXTRA_VENDOR,12345,추가 거래\n").unwrap();
    ingestion::material::persist_material(&mut c, "MANUAL-REVISION", &extra)?;
    check!(count(&c, "rows", "MANUAL-REVISION") == 36 && count(&c, "objects", "MANUAL-REVISION") == 2,
        "A separate additional file appends only its one new row");
    // Prepare the actual crash boundary: ingestion committed, job completion/report not committed.
    auto_intake::configure(&db, "INTAKE-RECOVER", &d, true, true)?;
    std::fs::write(d.join("중단복원.csv"), &fixture).unwrap();
    t += 20000;
    auto_intake::scan_once(&db, &storage, t)?;
    let jid: String = c
        .query_row(
            "SELECT id FROM auto_intake_jobs WHERE project_id='INTAKE-RECOVER'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    let snap = storage.join(&jid).join("중단복원.csv");
    std::fs::create_dir_all(snap.parent().unwrap()).unwrap();
    std::fs::write(&snap, &fixture).unwrap();
    c.execute("UPDATE auto_intake_jobs SET state='PROCESSING',source_hash=?1,snapshot_path=?2 WHERE id=?3",rusqlite::params![format!("{:x}",md5::compute(&fixture)),snap.to_string_lossy(),jid]).unwrap();
    ingestion::material::persist_ledger_snapshot(&mut c, "INTAKE-RECOVER", &snap)?;
    check!(
        count(&c, "objects", "INTAKE-RECOVER") == 1 && count(&c, "reports", "INTAKE-RECOVER") == 0,
        "Crash-boundary fixture contains a committed ingestion and unfinished report"
    );
    check!(
        ai::get_api_stats().0 == api_before,
        "Automatic local intake does not call external AI providers"
    );
    Ok(
        json!({"status":"PASS","checks":checks,"database":db,"storage":storage,"source":original,"source_hash":format!("{:x}",md5::compute(&changed)),"next_scan_time":t+60000}),
    )
}
fn reopen(
    app: tauri::AppHandle,
    previous: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    let c = rusqlite::Connection::open(&db).map_err(|e| e.to_string())?;
    let storage = PathBuf::from(previous["storage"].as_str().unwrap());
    auto_intake::recover(&c)?;
    auto_intake::scan_once(&db, &storage, previous["next_scan_time"].as_i64().unwrap())?;
    if count(&c, "objects", "INTAKE-RECOVER") != 1
        || count(&c, "rows", "INTAKE-RECOVER") != 35
        || count(&c, "issues", "INTAKE-RECOVER") != 22
        || count(&c, "reports", "INTAKE-RECOVER") != 1
    {
        return Err("Restart created duplicate data or failed to restore its report".into());
    }
    auto_intake::scan_once(
        &db,
        &storage,
        previous["next_scan_time"].as_i64().unwrap() + 10000,
    )?;
    if count(&c, "reports", "INTAKE-RECOVER") != 1 {
        return Err("Report repeated after recovery".into());
    }
    let source = std::fs::read(previous["source"].as_str().unwrap()).map_err(|e| e.to_string())?;
    if format!("{:x}", md5::compute(source)) != previous["source_hash"].as_str().unwrap() {
        return Err("Original file changed during recovery".into());
    }
    commands::reset_database(app)?;
    if c.query_row("SELECT COUNT(*) FROM auto_intake_folders", [], |r| {
        r.get::<_, i64>(0)
    })
    .unwrap()
        != 0
        || c.query_row("SELECT COUNT(*) FROM auto_intake_jobs", [], |r| {
            r.get::<_, i64>(0)
        })
        .unwrap()
            != 0
    {
        return Err("Reset left active folder intake data".into());
    }
    auto_intake::scan_once(
        &db,
        &storage,
        previous["next_scan_time"].as_i64().unwrap() + 20000,
    )?;
    Ok(
        json!({"status":"PASS","checks":["A separate process recovers an interrupted job","Committed ingestion is not duplicated after restart","The missing report is generated once","Original source remains unchanged after restart","Explicit database reset clears automatic intake settings and jobs","Scanning after reset does not reimport removed projects"],"database":db}),
    )
}
use std::path::PathBuf;
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let serve = args.get(1).is_some_and(|v| v == "--serve");
    let index = if serve { 2 } else { 1 };
    let output = args.get(index).expect("Output JSON path required").clone();
    let previous = args
        .get(index + 1)
        .map(|p| serde_json::from_slice::<serde_json::Value>(&std::fs::read(p).unwrap()).unwrap());
    let mut context = tauri::generate_context!();
    context.config_mut().identifier = if let Some(ref p) = previous {
        let id = std::path::Path::new(p["database"].as_str().unwrap())
            .parent()
            .unwrap()
            .file_name()
            .unwrap()
            .to_str()
            .unwrap();
        assert!(id.starts_with("com.auditflow.e2e-auto-"));
        id.to_string()
    } else {
        format!("com.auditflow.e2e-auto-{}", uuid::Uuid::new_v4().simple())
    };
    context.config_mut().app.windows.clear();
    tauri::Builder::default().setup(move|app|{
  database::initialize_database(app.handle())?;let handle=app.handle().clone();
  if serve{if !cfg!(debug_assertions){return Err("Debug-only test server".into());}commands::register_user(handle.clone(),"자동 수집 시험 담당자".into(),"tester@example.invalid".into(),"시험 조직".into(),"Trial".into())?;auto_intake::start(handle.clone())?;workflow_ui::start(handle,PathBuf::from(output))?;return Ok(());}
  tauri::async_runtime::spawn(async move{let result=if let Some(p)=previous{reopen(handle.clone(),&p)}else{verify(handle.clone())};let code=if result.is_ok(){0}else{1};let result=result.unwrap_or_else(|e|json!({"status":"FAIL","error":e,"database":handle.path().app_data_dir().unwrap().join("audit_data_v4.db")}));std::fs::write(output,serde_json::to_vec_pretty(&result).unwrap()).unwrap();handle.exit(code);});Ok(())
 }).run(context).expect("Automatic intake test runtime failed");
}
