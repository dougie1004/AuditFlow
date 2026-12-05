use rusqlite::{params, Connection, OptionalExtension};

pub fn initialize_reports(conn: &Connection) -> Result<(), String> {
    conn.execute_batch("CREATE TABLE IF NOT EXISTS audit_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL,
        content TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(project_id) REFERENCES audit_projects(id));
        CREATE INDEX IF NOT EXISTS idx_reports_project ON audit_reports(project_id,id);")
        .map_err(|e| e.to_string())
}

fn readable_text(value: &str) -> String {
    let replacements: Vec<(String, String)> = serde_json::from_str(include_str!("../../src/content/audit-copy.ko.json"))
        .expect("Audit display copy must be valid JSON");
    let text = replacements.into_iter().fold(value.to_string(), |text, (from, to)| text.replace(&from, &to));
    regex::Regex::new(r"₩([\d,.]+)원").expect("Valid won display pattern").replace_all(&text, "$1원").into_owned()
}

fn risk_name(value: &str) -> &str {
    match value { "Critical" => "매우 높음", "High" => "높음", "Medium" => "보통", "Low" => "낮음", _ => value }
}
fn status_name(value: &str) -> &str {
    match value {
        "Open" => "검토 전", "Pending" | "PENDING" => "검토 대기", "In Review" | "In Progress" => "검토 중",
        "Confirmed" => "확인 완료", "Accepted" => "검토 대상", "Dismissed" => "검토 제외",
        "ANSWERED" => "답변 완료", "RESOLVED" => "처리 완료", "Closed" => "종료", _ => value
    }
}

pub fn build_report(conn: &Connection, project_id: &str) -> Result<String, String> {
    let title: String = conn.query_row("SELECT title FROM audit_projects WHERE id=?1", [project_id], |r| r.get(0)).map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id,issue_title,description,severity,status,manager_comment FROM audit_issues
        WHERE (audit_id=?1 OR (audit_id IS NULL AND project_type=?1)) AND status!='Dismissed' ORDER BY id").map_err(|e| e.to_string())?;
    let issues = stmt.query_map([project_id], |r| Ok((r.get::<_,i64>(0)?,r.get::<_,String>(1)?,r.get::<_,String>(2)?,r.get::<_,String>(3)?,r.get::<_,String>(4)?,r.get::<_,Option<String>>(5)?)))
        .map_err(|e| e.to_string())?.collect::<Result<Vec<_>,_>>().map_err(|e| e.to_string())?;
    if issues.is_empty() {return Err("보고서에 담을 검토 항목이 없습니다. 먼저 자료를 올리고 점검해 주세요.".into());}
    let mut total = 0;
    let mut answered = 0;
    let mut details = String::new();
    for (id,title,description,severity,status,comment) in &issues {
        details.push_str(&format!("\n## 검토 항목 {}. {}\n\n- 위험 수준: {}\n- 검토 상태: {}\n\n{}\n",id,readable_text(title),risk_name(severity),status_name(status),readable_text(description)));
        if let Some(comment) = comment {details.push_str(&format!("\n검토 의견: {}\n",comment));}
        let mut clar = conn.prepare("SELECT question,answer,status FROM clarification_request WHERE issue_id=?1 ORDER BY created_at,id").map_err(|e| e.to_string())?;
        let rows = clar.query_map([id],|r| Ok((r.get::<_,String>(0)?,r.get::<_,Option<String>>(1)?,r.get::<_,String>(2)?))).map_err(|e| e.to_string())?;
        for row in rows {
            let (question,answer,status) = row.map_err(|e| e.to_string())?;
            total += 1;
            if status == "ANSWERED" || status == "RESOLVED" {answered += 1;}
            details.push_str(&format!("\n소명 요청 ({}): {}\n\n담당자 답변: {}\n",status_name(&status),question,answer.as_deref().unwrap_or("아직 답변이 없습니다.")));
        }
    }
    let written_at = chrono::Utc::now().with_timezone(&chrono::FixedOffset::east_opt(9 * 3600).expect("Valid Korea time offset"))
        .format("%Y년 %m월 %d일 %H:%M (한국 시간)").to_string();
    Ok(format!("# 감사 보고서\n\n프로젝트: {}\n\n프로젝트 번호: {}\n\n작성일: {}\n\n## 점검 결과 요약\n\n- 검토 항목: {}건\n- 소명 요청: {}건 (답변 완료: {}건, 답변 대기: {}건)\n\n{}\n",
        title,project_id,written_at,issues.len(),total,answered,total-answered,details))
}

pub fn save_report(conn: &Connection, project_id: &str, content: &str) -> Result<(), String> {
    conn.execute("INSERT INTO audit_reports (project_id,content) VALUES (?1,?2)",params![project_id,content]).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn latest_report(conn: &Connection, project_id: &str) -> Result<Option<String>, String> {
    conn.query_row("SELECT content FROM audit_reports WHERE project_id=?1 ORDER BY id DESC LIMIT 1",[project_id],|r|r.get(0)).optional().map_err(|e|e.to_string())
}

#[cfg(test)]
mod product_copy_tests {
    use super::*;
    #[test]
    fn report_contains_results_without_process_notes() {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch("CREATE TABLE audit_projects(id TEXT,title TEXT); CREATE TABLE audit_issues(id INTEGER,issue_title TEXT,description TEXT,severity TEXT,status TEXT,manager_comment TEXT,audit_id TEXT,project_type TEXT); CREATE TABLE clarification_request(issue_id INTEGER,question TEXT,answer TEXT,status TEXT,created_at TEXT,id TEXT);
        INSERT INTO audit_projects VALUES('P','구매팀 감사'); INSERT INTO audit_issues VALUES(1,'[LDG-03] 반복 거래','금액: 123,456원','Medium','Open',NULL,'P','P'); INSERT INTO clarification_request VALUES(1,'승인 근거 확인','AI 해설은 포함하지 않았습니다.','ANSWERED','2026-06-01','C');").unwrap();
        let report = build_report(&c,"P").unwrap();
        assert!(report.contains("검토 항목: 1건"));
        assert!(report.contains("답변 완료: 1건"));
        assert!(report.contains("금액: 123,456원"));
        assert!(report.contains("담당자 답변: AI 해설은 포함하지 않았습니다."));
        assert!(!report.contains("보고서를 읽기 전에"));
        assert!(!report.contains("정리했습니다."));
    }
}
