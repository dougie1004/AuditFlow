//! Project-scoped opt-in intake. Never modifies or removes original files.
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
static LOCK: Mutex<()> = Mutex::new(());
static RUNNING: AtomicBool = AtomicBool::new(false);
static WORKER_ERROR: Mutex<Option<String>> = Mutex::new(None);
pub const SETTLE_MS: i64 = 3000;
const MAX_BYTES: u64 = 50 * 1024 * 1024;
type Result<T> = std::result::Result<T, String>;
fn sql<T>(r: rusqlite::Result<T>) -> Result<T> {
    r.map_err(|e| e.to_string())
}
fn io<T>(r: std::io::Result<T>) -> Result<T> {
    r.map_err(|e| e.to_string())
}
fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}
pub fn operation_guard() -> Result<std::sync::MutexGuard<'static, ()>> {
    LOCK.lock()
        .map_err(|_| "자동 점검 작업을 확인하지 못했습니다.".to_string())
}
fn connect(db: &Path) -> Result<Connection> {
    let c = sql(Connection::open(db))?;
    sql(c.busy_timeout(Duration::from_secs(10)))?;
    Ok(c)
}
pub fn initialize(c: &Connection) -> Result<()> {
    sql(c.execute_batch("CREATE TABLE IF NOT EXISTS auto_intake_folders(
 id INTEGER PRIMARY KEY AUTOINCREMENT,project_id TEXT NOT NULL UNIQUE,folder_path TEXT NOT NULL,path_key TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 0,auto_report INTEGER NOT NULL DEFAULT 1,last_error TEXT,last_checked_at TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS auto_intake_jobs(id TEXT PRIMARY KEY,folder_id INTEGER NOT NULL,project_id TEXT NOT NULL,
 source_path TEXT NOT NULL,signature TEXT NOT NULL,file_name TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'WAITING',stable_since INTEGER NOT NULL,
 source_hash TEXT,snapshot_path TEXT,rows_count INTEGER DEFAULT 0,findings_count INTEGER DEFAULT 0,report_state TEXT DEFAULT 'NOT_REQUESTED',
 last_error TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(folder_id,source_path,signature));
 CREATE INDEX IF NOT EXISTS idx_auto_intake_pending ON auto_intake_jobs(folder_id,state);
 CREATE INDEX IF NOT EXISTS idx_auto_intake_project ON auto_intake_jobs(project_id,created_at);"))
}
pub fn recover(c: &Connection) -> Result<()> {
    sql(c.execute("UPDATE auto_intake_jobs SET state='WAITING',last_error='중단된 작업을 다시 확인합니다.' WHERE state='PROCESSING'",[]))?;
    Ok(())
}
fn project_open(c: &Connection, id: &str) -> Result<bool> {
    let s: Option<String> = sql(c
        .query_row("SELECT status FROM audit_projects WHERE id=?1", [id], |r| {
            r.get(0)
        })
        .optional())?;
    Ok(s.is_some_and(|s| !matches!(s.to_lowercase().as_str(), "closed" | "completed")))
}
fn path_key(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    if cfg!(windows) {
        s.to_lowercase()
    } else {
        s
    }
}
pub fn configure(
    db: &Path,
    project: &str,
    folder: &Path,
    enabled: bool,
    auto_report: bool,
) -> Result<Value> {
    let _g = operation_guard()?;
    let mut c = connect(db)?;
    if !project_open(&c, project)? {
        return Err("진행 중인 감사 프로젝트를 먼저 선택해 주세요.".into());
    }
    let folder = io(fs::canonicalize(folder))
        .map_err(|_| "폴더를 찾지 못했습니다. 연결 상태와 경로를 확인해 주세요.")?;
    if !folder.is_dir() {
        return Err("파일이 아닌 폴더를 선택해 주세요.".into());
    }
    let key = path_key(&folder);
    let other: bool = sql(c.query_row(
        "SELECT EXISTS(SELECT 1 FROM auto_intake_folders WHERE path_key=?1 AND project_id!=?2)",
        params![key, project],
        |r| r.get(0),
    ))?;
    if other {
        return Err(
            "다른 프로젝트에 연결된 폴더입니다. 프로젝트마다 별도 폴더를 선택해 주세요.".into(),
        );
    }
    let previous: Option<(i64, String)> = sql(c
        .query_row(
            "SELECT id,folder_path FROM auto_intake_folders WHERE project_id=?1",
            [project],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional())?;
    let tx = sql(c.transaction())?;
    if let Some((id, old)) = previous {
        if path_key(Path::new(&old)) != key {
            sql(tx.execute("UPDATE auto_intake_jobs SET state='SKIPPED',last_error='폴더를 바꿔 대기 중인 작업을 취소했습니다.' WHERE folder_id=?1 AND state='WAITING'",[id]))?;
        }
    }
    sql(tx.execute("INSERT INTO auto_intake_folders(project_id,folder_path,path_key,enabled,auto_report) VALUES (?1,?2,?3,?4,?5)
 ON CONFLICT(project_id) DO UPDATE SET folder_path=excluded.folder_path,path_key=excluded.path_key,enabled=excluded.enabled,auto_report=excluded.auto_report,last_error=NULL,updated_at=CURRENT_TIMESTAMP",params![project,folder.to_string_lossy(),key,enabled,auto_report]))?;
    sql(tx.commit())?;
    status(&c, project)
}
pub fn pause(db: &Path, project: &str, paused: bool) -> Result<Value> {
    let _g = operation_guard()?;
    let c = connect(db)?;
    if !paused && !project_open(&c, project)? {
        return Err("종료한 감사는 자동 점검을 재개할 수 없습니다.".into());
    }
    let n=sql(c.execute("UPDATE auto_intake_folders SET enabled=?1,updated_at=CURRENT_TIMESTAMP WHERE project_id=?2",params![!paused,project]))?;
    if n != 1 {
        return Err("먼저 자동 수집 폴더를 연결해 주세요.".into());
    }
    status(&c, project)
}
pub fn disconnect(db: &Path, project: &str) -> Result<Value> {
    let _g = operation_guard()?;
    let mut c = connect(db)?;
    let tx = sql(c.transaction())?;
    sql(tx.execute("UPDATE auto_intake_jobs SET state='SKIPPED',last_error='폴더 연결을 해제해 대기 작업을 취소했습니다.' WHERE project_id=?1 AND state='WAITING'",[project]))?;
    sql(tx.execute(
        "DELETE FROM auto_intake_folders WHERE project_id=?1",
        [project],
    ))?;
    sql(tx.commit())?;
    status(&c, project)
}
pub fn retry(db: &Path, project: &str, job: &str) -> Result<Value> {
    let _g = operation_guard()?;
    let c = connect(db)?;
    let n=sql(c.execute("UPDATE auto_intake_jobs SET state='WAITING',stable_since=?1,snapshot_path=NULL,source_hash=NULL,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?2 AND project_id=?3 AND state='FAILED'",params![now_ms(),job,project]))?;
    if n != 1 {
        return Err("다시 시도할 수 있는 실패 작업을 찾지 못했습니다.".into());
    }
    status(&c, project)
}
pub fn status(c: &Connection, project: &str) -> Result<Value> {
    let folder:Option<Value>=sql(c.query_row("SELECT folder_path,enabled,auto_report,last_error,last_checked_at FROM auto_intake_folders WHERE project_id=?1",[project],|r|Ok(json!({"path":r.get::<_,String>(0)?,"enabled":r.get::<_,bool>(1)?,"auto_report":r.get::<_,bool>(2)?,"error":r.get::<_,Option<String>>(3)?,"last_checked_at":r.get::<_,Option<String>>(4)?}))).optional())?;
    let mut s=sql(c.prepare("SELECT id,file_name,state,rows_count,findings_count,report_state,last_error,updated_at FROM auto_intake_jobs WHERE project_id=?1 ORDER BY rowid DESC LIMIT 50"))?;
    let rows=sql(s.query_map([project],|r|Ok(json!({"id":r.get::<_,String>(0)?,"file_name":r.get::<_,String>(1)?,"state":r.get::<_,String>(2)?,"rows":r.get::<_,i64>(3)?,"findings":r.get::<_,i64>(4)?,"report_state":r.get::<_,String>(5)?,"error":r.get::<_,Option<String>>(6)?,"updated_at":r.get::<_,String>(7)?}))))?;
    let jobs = rows
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;
    let waiting:i64=sql(c.query_row("SELECT COUNT(*) FROM auto_intake_jobs WHERE project_id=?1 AND state IN ('WAITING','PROCESSING')",[project],|r|r.get(0)))?;
    let running=RUNNING.load(Ordering::Relaxed)||sql(c.query_row("SELECT EXISTS(SELECT 1 FROM auto_intake_folders WHERE enabled=1 AND last_checked_at>=datetime('now','-10 seconds'))",[],|r|r.get::<_,bool>(0)))?;
    let worker_error = if running {
        None
    } else {
        WORKER_ERROR.lock().ok().and_then(|e| e.clone())
    };
    Ok(
        json!({"folder":folder,"jobs":jobs,"waiting":waiting,"worker_running":running,"worker_error":worker_error,"supported_extensions":["csv","xls","xlsx"],"max_file_mb":50}),
    )
}
fn is_link(m: &fs::Metadata) -> bool {
    if m.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    false
}
fn signature(m: &fs::Metadata) -> String {
    format!(
        "{}:{}",
        m.len(),
        m.modified()
            .unwrap_or(UNIX_EPOCH)
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    )
}
fn finish(c: &Connection, id: &str, state: &str, error: Option<&str>) -> Result<()> {
    sql(c.execute("UPDATE auto_intake_jobs SET state=?1,last_error=?2,updated_at=CURRENT_TIMESTAMP WHERE id=?3",params![state,error,id]))?;
    Ok(())
}
#[derive(Debug)]
struct Job {
    id: String,
    source: PathBuf,
    sig: String,
    name: String,
    hash: Option<String>,
    snapshot: Option<String>,
}
fn process(
    c: &mut Connection,
    storage: &Path,
    project: &str,
    auto_report: bool,
    job: &Job,
) -> Result<()> {
    if sql(c.execute(
        "UPDATE auto_intake_jobs SET state='PROCESSING' WHERE id=?1 AND state='WAITING'",
        [&job.id],
    ))? != 1
    {
        return Ok(());
    }
    let resumed = job.snapshot.is_some();
    let snapshot = if let Some(ref saved) = job.snapshot {
        let p = PathBuf::from(saved);
        if !p.starts_with(storage) {
            return Err("보관한 파일 경로를 확인하지 못했습니다.".into());
        }
        let hash = format!("{:x}", md5::compute(io(fs::read(&p))?));
        if job.hash.as_deref() != Some(hash.as_str()) {
            return Err("보관한 파일의 내용이 달라졌습니다. 원본 파일을 확인해 주세요.".into());
        }
        p
    } else {
        let meta = match fs::symlink_metadata(&job.source) {
            Ok(m) => m,
            Err(_) => {
                finish(
                    c,
                    &job.id,
                    "FAILED",
                    Some("파일을 찾지 못했습니다. 이동·삭제 여부와 폴더 연결을 확인해 주세요."),
                )?;
                return Ok(());
            }
        };
        if is_link(&meta) || !meta.is_file() {
            finish(
                c,
                &job.id,
                "SKIPPED",
                Some("바로가기와 연결 파일은 자동 점검하지 않습니다."),
            )?;
            return Ok(());
        }
        if signature(&meta) != job.sig {
            finish(
                c,
                &job.id,
                "SKIPPED",
                Some("파일이 바뀌어 최신 파일의 복사가 끝나기를 기다립니다."),
            )?;
            return Ok(());
        }
        if meta.len() > MAX_BYTES {
            finish(
                c,
                &job.id,
                "FAILED",
                Some("자동 점검은 파일당 50MB까지 지원합니다. 파일을 나눠 주세요."),
            )?;
            return Ok(());
        }
        let mut options = fs::OpenOptions::new();
        options.read(true);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            options.share_mode(1);
        }
        let mut file = match options.open(&job.source) {
            Ok(f) => f,
            Err(_) => {
                sql(c.execute("UPDATE auto_intake_jobs SET state='WAITING',last_error='파일을 복사하거나 사용 중입니다. 작업이 끝나면 다시 확인합니다.' WHERE id=?1",[&job.id]))?;
                return Ok(());
            }
        };
        let mut bytes = Vec::new();
        io((&mut file).take(MAX_BYTES + 1).read_to_end(&mut bytes))?;
        if bytes.len() as u64 > MAX_BYTES || signature(&io(file.metadata())?) != job.sig {
            sql(c.execute("UPDATE auto_intake_jobs SET state='WAITING',last_error='파일 내용이 바뀌고 있습니다. 복사가 끝나면 다시 확인합니다.' WHERE id=?1",[&job.id]))?;
            return Ok(());
        }
        let hash = format!("{:x}", md5::compute(&bytes));
        let duplicate:bool=sql(c.query_row("SELECT EXISTS(SELECT 1 FROM audit_object WHERE project_id=?1 AND json_extract(extracted_fields,'$.source_hash')=?2 AND status='ANALYZED')",params![project,hash],|r|r.get(0)))?;
        if duplicate {
            sql(c.execute(
                "UPDATE auto_intake_jobs SET source_hash=?1 WHERE id=?2",
                params![hash, job.id],
            ))?;
            finish(
                c,
                &job.id,
                "DUPLICATE",
                Some("이미 등록한 내용과 같아 다시 저장하지 않았습니다."),
            )?;
            return Ok(());
        }
        let changed:bool=sql(c.query_row("SELECT EXISTS(SELECT 1 FROM auto_intake_jobs WHERE project_id=?1 AND source_path=?2 AND state IN ('DONE','DUPLICATE'))",params![project,job.source.to_string_lossy()],|r|r.get(0)))?;
        if changed {
            finish(c,&job.id,"CHANGED",Some("이미 처리한 파일이 수정됐습니다. 기존 결과는 유지하며, 변경 내용은 직접 검토해 주세요."))?;
            return Ok(());
        }
        let dir = storage.join(&job.id);
        io(fs::create_dir_all(&dir))?;
        let p = dir.join(&job.name);
        io(fs::write(&p, bytes))?;
        sql(c.execute("UPDATE auto_intake_jobs SET state='PROCESSING',source_hash=?1,snapshot_path=?2,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?3",params![hash,p.to_string_lossy(),job.id]))?;
        p
    };
    let result = crate::ingestion::material::persist_ledger_snapshot(c, project, &snapshot)?;
    let duplicate = result["duplicate"].as_bool().unwrap_or(false);
    let rows = result["inserted_rows"].as_i64().unwrap_or(0);
    let findings = result["findings_count"].as_i64().unwrap_or(0);
    let tx = sql(c.transaction())?;
    let mut report_state = "NOT_REQUESTED";
    let mut error = None;
    if auto_report && (!duplicate || resumed) {
        let count:i64=sql(tx.query_row("SELECT COUNT(*) FROM audit_issues WHERE (audit_id=?1 OR (audit_id IS NULL AND project_type=?1)) AND status!='Dismissed'",[project],|r|r.get(0)))?;
        if count == 0 {
            report_state = "NOT_NEEDED";
        } else {
            match crate::reporting::build_report(&tx, project)
                .and_then(|text| crate::reporting::save_report(&tx, project, &text))
            {
                Ok(()) => report_state = "DONE",
                Err(e) => {
                    eprintln!("Automatic report failed: {}", e);
                    report_state = "FAILED";
                    error=Some("자료 점검은 끝났지만 보고서를 만들지 못했습니다. 보고서 화면에서 다시 만들어 주세요.");
                }
            }
        }
    }
    sql(tx.execute("UPDATE auto_intake_jobs SET state=?1,rows_count=?2,findings_count=?3,report_state=?4,last_error=?5,updated_at=CURRENT_TIMESTAMP WHERE id=?6",params![if duplicate{"DUPLICATE"}else{"DONE"},rows,findings,report_state,error,job.id]))?;
    sql(tx.commit())?;
    Ok(())
}
pub fn scan_once(db: &Path, storage: &Path, now: i64) -> Result<()> {
    let _g = operation_guard()?;
    let mut c = connect(db)?;
    let folders = {
        let mut s = sql(c.prepare(
            "SELECT id,project_id,folder_path,auto_report FROM auto_intake_folders WHERE enabled=1",
        ))?;
        let r = sql(s.query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, bool>(3)?,
            ))
        }))?;
        r.collect::<std::result::Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?
    };
    for (folder, project, root, auto_report) in folders {
        if !project_open(&c, &project)? {
            sql(c.execute("UPDATE auto_intake_folders SET enabled=0,last_error='프로젝트가 종료되거나 삭제되어 자동 점검을 멈췄습니다.' WHERE id=?1",[folder]))?;
            continue;
        }
        let entries = match fs::read_dir(&root) {
            Ok(e) => e,
            Err(_) => {
                sql(c.execute("UPDATE auto_intake_folders SET last_error='폴더를 읽지 못했습니다. 연결 상태와 접근 권한을 확인해 주세요.',last_checked_at=CURRENT_TIMESTAMP WHERE id=?1",[folder]))?;
                continue;
            }
        };
        sql(c.execute("UPDATE auto_intake_folders SET last_error=NULL,last_checked_at=CURRENT_TIMESTAMP WHERE id=?1",[folder]))?;
        for entry in entries.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name.starts_with("~$") {
                continue;
            }
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase();
            if !matches!(ext.as_str(), "csv" | "xls" | "xlsx") {
                continue;
            }
            let meta = match fs::symlink_metadata(&path) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if !meta.is_file() || is_link(&meta) {
                continue;
            }
            sql(c.execute("INSERT OR IGNORE INTO auto_intake_jobs(id,folder_id,project_id,source_path,signature,file_name,stable_since) VALUES (?1,?2,?3,?4,?5,?6,?7)",params![uuid::Uuid::new_v4().to_string(),folder,project,path.to_string_lossy(),signature(&meta),name,now]))?;
        }
        let jobs = {
            let mut s=sql(c.prepare("SELECT id,source_path,signature,file_name,source_hash,snapshot_path FROM auto_intake_jobs WHERE folder_id=?1 AND state='WAITING' AND stable_since<=?2 ORDER BY created_at,id LIMIT 10"))?;
            let r = sql(s.query_map(params![folder, now - SETTLE_MS], |r| {
                Ok(Job {
                    id: r.get(0)?,
                    source: PathBuf::from(r.get::<_, String>(1)?),
                    sig: r.get(2)?,
                    name: r.get(3)?,
                    hash: r.get(4)?,
                    snapshot: r.get(5)?,
                })
            }))?;
            r.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?
        };
        for job in jobs {
            let current: Option<(bool, String)> = sql(c
                .query_row(
                    "SELECT enabled,folder_path FROM auto_intake_folders WHERE id=?1",
                    [folder],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional())?;
            if !current.is_some_and(|(enabled, path)| {
                enabled && path_key(Path::new(&path)) == path_key(Path::new(&root))
            }) {
                break;
            }
            if job.source.parent().map(path_key) != Some(path_key(Path::new(&root))) {
                finish(
                    &c,
                    &job.id,
                    "SKIPPED",
                    Some("이전 감시 폴더의 대기 작업을 제외했습니다."),
                )?;
                continue;
            }
            let attempt = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                process(&mut c, storage, &project, auto_report, &job)
            }))
            .unwrap_or_else(|_| {
                Err(
                    "파일을 읽는 중 오류가 발생했습니다. 파일을 확인한 뒤 다시 시도해 주세요."
                        .into(),
                )
            });
            if let Err(error) = attempt {
                eprintln!("Automatic intake failed: {}", error);
                let transient = error.contains("locked") || error.contains("busy");
                let message = if transient {
                    "다른 작업을 처리 중입니다. 잠시 후 다시 점검합니다."
                } else if error.chars().any(|ch| ('가'..='힣').contains(&ch)) {
                    &error
                } else {
                    "파일을 점검하지 못했습니다. 파일 형식과 날짜·금액 열을 확인해 주세요."
                };
                finish(
                    &c,
                    &job.id,
                    if transient { "WAITING" } else { "FAILED" },
                    Some(message),
                )?;
            }
        }
    }
    Ok(())
}
pub fn start(app: AppHandle) -> Result<()> {
    if RUNNING.load(Ordering::SeqCst) {
        return Ok(());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db = dir.join("audit_data_v4.db");
    let storage = dir.join("auto_intake_files");
    let mut options = fs::OpenOptions::new();
    options.create(true).read(true).write(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.share_mode(0);
    }
    let worker_file = match options.open(dir.join("auto_intake.worker.lock")) {
        Ok(file) => file,
        Err(error) => {
            eprintln!("Automatic intake worker lock unavailable: {}", error);
            if let Ok(mut state) = WORKER_ERROR.lock() {
                *state=Some("자동 점검을 시작하지 못했습니다. 다른 AuditFlow 창에서 점검 중인지 확인한 뒤 앱을 다시 실행해 주세요.".into());
            }
            return Ok(());
        }
    };
    recover(&connect(&db)?)?;
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    std::thread::spawn(move || {
        let _worker_file = worker_file;
        loop {
            if let Err(e) = scan_once(&db, &storage, now_ms()) {
                eprintln!("Automatic intake worker: {}", e);
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    });
    Ok(())
}
#[tauri::command]
pub fn get_auto_intake_status(app: AppHandle, project_id: String) -> Result<Value> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    status(&connect(&db)?, &project_id)
}
#[tauri::command]
pub fn configure_auto_intake(
    app: AppHandle,
    project_id: String,
    folder_path: String,
    enabled: bool,
    auto_report: bool,
) -> Result<Value> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    configure(
        &db,
        &project_id,
        Path::new(&folder_path),
        enabled,
        auto_report,
    )
}
#[tauri::command]
pub fn pause_auto_intake(app: AppHandle, project_id: String, paused: bool) -> Result<Value> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    pause(&db, &project_id, paused)
}
#[tauri::command]
pub fn retry_auto_intake_job(app: AppHandle, project_id: String, job_id: String) -> Result<Value> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    retry(&db, &project_id, &job_id)
}

#[tauri::command]
pub fn disconnect_auto_intake(app: AppHandle, project_id: String) -> Result<Value> {
    let db = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("audit_data_v4.db");
    disconnect(&db, &project_id)
}
