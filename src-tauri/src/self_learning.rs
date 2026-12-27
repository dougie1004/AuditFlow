use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningOutcome {
    pub scenario_id: String,
    pub verdict: String,
    pub false_positive_count: i64,
    pub sensitivity_adjusted: bool,
    pub new_sensitivity: String,
}

/// Records an auditor verdict (`Confirmed`, `FalsePositive`, `Clarified`) into `adjudication_log`
/// and automatically tunes `scenario_parameter_overrides` when false positives accumulate (>= 3).
pub fn record_verdict_and_learn(
    conn: &Connection,
    issue_id: i64,
    scenario_id: &str,
    verdict: &str,
    rationale: &str,
) -> Result<LearningOutcome, String> {
    conn.execute(
        "INSERT INTO adjudication_log (issue_id, scenario_id, verdict, rationale)
         VALUES (?1, ?2, ?3, ?4)",
        params![issue_id, scenario_id, verdict, rationale],
    )
    .map_err(|e| format!("Failed to record adjudication: {}", e))?;

    let fp_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM adjudication_log WHERE scenario_id = ?1 AND verdict = 'FalsePositive'",
            params![scenario_id],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let (sensitivity_adjusted, new_sensitivity) = if verdict == "FalsePositive" && fp_count >= 3 {
        let _ = conn.execute(
            "INSERT INTO scenario_parameter_overrides (scenario_id, param_key, param_value)
             VALUES (?1, 'sensitivity_level', 'Low')
             ON CONFLICT(scenario_id, param_key) DO UPDATE SET param_value = 'Low'",
            params![scenario_id],
        );
        (true, "Low".to_string())
    } else {
        (false, "Default".to_string())
    };

    Ok(LearningOutcome {
        scenario_id: scenario_id.to_string(),
        verdict: verdict.to_string(),
        false_positive_count: fp_count,
        sensitivity_adjusted,
        new_sensitivity,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LearningHistoryItem {
    pub id: i64,
    pub issue_id: i64,
    pub scenario_id: String,
    pub verdict: String,
    pub rationale: String,
    pub current_sensitivity: String,
}

/// Returns recent adjudication & self-learning history joined with current sensitivity overrides.
pub fn get_learning_history(conn: &Connection) -> Result<Vec<LearningHistoryItem>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT a.id, COALESCE(a.issue_id, 0), COALESCE(a.scenario_id, ''), COALESCE(a.verdict, ''), COALESCE(a.rationale, ''),
                    COALESCE(o.param_value, 'Default')
             FROM adjudication_log a
             LEFT JOIN scenario_parameter_overrides o
               ON a.scenario_id = o.scenario_id AND o.param_key = 'sensitivity_level'
             ORDER BY a.id DESC LIMIT 50",
        )
        .map_err(|e| format!("Failed to query learning history: {}", e))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(LearningHistoryItem {
                id: row.get(0)?,
                issue_id: row.get(1)?,
                scenario_id: row.get(2)?,
                verdict: row.get(3)?,
                rationale: row.get(4)?,
                current_sensitivity: row.get(5)?,
            })
        })
        .map_err(|e| format!("Failed to map learning history: {}", e))?;

    Ok(rows.flatten().collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_self_learning_adjusts_sensitivity_after_three_false_positives() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE adjudication_log (id INTEGER PRIMARY KEY, issue_id INTEGER, scenario_id TEXT, verdict TEXT, rationale TEXT);
             CREATE TABLE scenario_parameter_overrides (scenario_id TEXT, param_key TEXT, param_value TEXT, PRIMARY KEY (scenario_id, param_key));",
        )
        .unwrap();

        let r1 = record_verdict_and_learn(&conn, 1, "LDG-03", "FalsePositive", "정상 월말 정산").unwrap();
        assert!(!r1.sensitivity_adjusted);

        let r2 = record_verdict_and_learn(&conn, 2, "LDG-03", "FalsePositive", "정상 월말 정산").unwrap();
        assert!(!r2.sensitivity_adjusted);

        let r3 = record_verdict_and_learn(&conn, 3, "LDG-03", "FalsePositive", "정상 월말 정산").unwrap();
        assert!(r3.sensitivity_adjusted);
        assert_eq!(r3.false_positive_count, 3);
        assert_eq!(r3.new_sensitivity, "Low");
    }
}
