use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvidenceItem {
    pub source: String,
    pub summary: String,
    pub amount_krw: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvestigationTrace {
    pub issue_id: i64,
    pub title: String,
    pub hypotheses: Vec<String>,
    pub evidence_items: Vec<EvidenceItem>,
    pub historical_precedents: usize,
    pub recommended_action: String,
    pub clarification_draft: String,
}

/// Runs an autonomous multi-step investigation for a given `audit_issues.id`:
/// 1) Loads the target issue,
/// 2) Generates audit hypotheses,
/// 3) Cross-checks related `entity_event` and `adjudication_log` records,
/// 4) Produces a structured trace and Korean clarification draft.
pub fn investigate_issue(conn: &Connection, issue_id: i64) -> Result<InvestigationTrace, String> {
    let (title, description, scenario_id, entity_name): (String, String, String, String) = conn
        .query_row(
            "SELECT COALESCE(title, ''), COALESCE(description, ''), COALESCE(scenario_id, ''), COALESCE(entity_name, '')
             FROM audit_issues WHERE id = ?1",
            params![issue_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .map_err(|e| format!("Issue {} not found: {}", issue_id, e))?;

    let mut hypotheses = vec![
        format!("[가설 1] '{}' 관련 거래의 분할 집행 또는 승인 한도 회피 여부 확인", title),
        format!("[가설 2] 대상('{}')의 동일 기간 내 반복·유사 거래 존재 여부 교차 검증", if entity_name.is_empty() { "미지정" } else { &entity_name }),
    ];
    if !scenario_id.is_empty() {
        hypotheses.push(format!("[가설 3] 시나리오({}) 과거 오탐/확정 이력과의 패턴 일치 여부 확인", scenario_id));
    }

    let mut evidence_items = Vec::new();
    if !entity_name.is_empty() {
        if let Ok(mut stmt) = conn.prepare(
            "SELECT COALESCE(event_type, 'event'), COALESCE(description, ''), amount
             FROM entity_event
             WHERE counterparty LIKE ?1 OR description LIKE ?1
             ORDER BY id DESC LIMIT 5",
        ) {
            let pattern = format!("%{}%", entity_name);
            if let Ok(rows) = stmt.query_map(params![pattern], |row| {
                Ok(EvidenceItem {
                    source: format!("entity_event:{}", row.get::<_, String>(0)?),
                    summary: row.get(1)?,
                    amount_krw: row.get(2).ok(),
                })
            }) {
                for item in rows.flatten() {
                    evidence_items.push(item);
                }
            }
        }
    }

    let historical_precedents: usize = if !scenario_id.is_empty() {
        conn.query_row(
            "SELECT COUNT(*) FROM adjudication_log WHERE scenario_id = ?1",
            params![scenario_id],
            |row| row.get::<_, i64>(0),
        )
        .unwrap_or(0) as usize
    } else {
        0
    };

    let recommended_action = if evidence_items.len() >= 2 {
        "RequestClarification".to_string()
    } else if historical_precedents > 3 {
        "ReviewWithPrecedent".to_string()
    } else {
        "EscalateForReview".to_string()
    };

    let clarification_draft = format!(
        "[소명 요청 초안]\n- 대상 건: {title}\n- 확인 내용: {desc}\n- 요청 사항: 해당 거래의 집행 사유, 승인 증빙(품의서/영수증) 및 동일 거래처({entity}) 반복 거래 여부를 회신해 주시기 바랍니다.",
        title = title,
        desc = if description.is_empty() { "세부 내역 확인 필요" } else { &description },
        entity = if entity_name.is_empty() { "미지정" } else { &entity_name },
    );

    Ok(InvestigationTrace {
        issue_id,
        title,
        hypotheses,
        evidence_items,
        historical_precedents,
        recommended_action,
        clarification_draft,
    })
}

/// Enriches a deterministic `InvestigationTrace` with Gemini Flash reasoning when an API key
/// is configured, falling back gracefully to the deterministic trace when offline or unconfigured.
pub async fn enrich_trace_with_ai(mut trace: InvestigationTrace) -> InvestigationTrace {
    let api_key = crate::ai::get_api_key();
    if api_key.trim().is_empty() {
        return trace;
    }

    let evidence_summary: String = trace
        .evidence_items
        .iter()
        .map(|e| format!("- [{}] {} ({:?} KRW)", e.source, e.summary, e.amount_krw))
        .collect::<Vec<_>>()
        .join("\n");

    let prompt = format!(
        "당신은 한국 기업 내부감사 전문가입니다. 아래 탐지 건과 교차 검증 증거를 바탕으로 핵심 감사 가설 1줄과 피감사인에게 보낼 정중하고 구체적인 소명 요청서를 작성하세요.\n\n[대상 건] {}\n[권고 조치] {}\n[과거 유사 판정 수] {}\n[교차 검증 증거]\n{}",
        trace.title,
        trace.recommended_action,
        trace.historical_precedents,
        if evidence_summary.is_empty() { "관련 추가 증거 없음".to_string() } else { evidence_summary }
    );

    if let Ok(ai_response) = crate::ai::call_gemini_flash(&prompt).await {
        let trimmed = ai_response.trim();
        if !trimmed.is_empty() {
            trace.hypotheses.push("[AI 심층 추론] Gemini 기반 맥락 분석이 반영되었습니다.".to_string());
            trace.clarification_draft = trimmed.to_string();
        }
    }

    trace
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_investigate_issue_generates_trace_and_draft() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE audit_issues (id INTEGER PRIMARY KEY, title TEXT, description TEXT, scenario_id TEXT, entity_name TEXT);
             CREATE TABLE entity_event (id INTEGER PRIMARY KEY, event_type TEXT, description TEXT, counterparty TEXT, amount REAL);
             CREATE TABLE adjudication_log (id INTEGER PRIMARY KEY, scenario_id TEXT, verdict TEXT);
             INSERT INTO audit_issues (id, title, description, scenario_id, entity_name)
             VALUES (1, '법인카드 심야 분할 결제 의심', '동일 가맹점 10분 간격 2건 결제', 'CARD-01', '스타벅스');
             INSERT INTO entity_event (id, event_type, description, counterparty, amount)
             VALUES (1, 'card_tx', '심야 결제 1건', '스타벅스 강남점', 45000.0),
                    (2, 'card_tx', '심야 결제 2건', '스타벅스 강남점', 48000.0);",
        )
        .unwrap();

        let trace = investigate_issue(&conn, 1).unwrap();
        assert_eq!(trace.issue_id, 1);
        assert_eq!(trace.hypotheses.len(), 3);
        assert_eq!(trace.evidence_items.len(), 2);
        assert_eq!(trace.recommended_action, "RequestClarification");
        assert!(trace.clarification_draft.contains("소명 요청 초안"));
    }
}
