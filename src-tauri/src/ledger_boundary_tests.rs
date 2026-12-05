use super::*;
#[derive(Clone)]
struct Row { date: &'static str, amount: f64, vendor: &'static str, entity: &'static str, account: &'static str, code: &'static str, description: &'static str, project: &'static str }
fn row() -> Row { Row {date:"2026-06-01",amount:12345.0,vendor:"Vendor A",entity:"ENT-A",account:"소모품비",code:"410100",description:"물품 구매",project:"P"} }
struct Case { name: String, rule: &'static str, rows: Vec<Row>, expected: usize, canonical: bool }
fn pair(name: &str, rule: &'static str, a: Row, b: Row, expected: usize) -> Case { Case{name:name.into(),rule,rows:vec![a,b],expected,canonical:false} }
fn database() -> Connection {
 let c=Connection::open_in_memory().unwrap();
 c.execute_batch("CREATE TABLE audit_issues(project_type TEXT,issue_title TEXT,description TEXT,severity TEXT,status TEXT,verdict_mode TEXT,recommendations TEXT,detected_at TEXT,entity_id INTEGER);
 CREATE TABLE entity_event(id TEXT PRIMARY KEY,entity_id TEXT,event_date TEXT,description TEXT,amount REAL,source_object_id TEXT,account_name TEXT,account_code TEXT,metadata TEXT,is_flagged INTEGER DEFAULT 0,risk_delta REAL DEFAULT 0,rule_flags TEXT);").unwrap();c
}
fn run(case: &Case)->usize {
 let c=database();
 if !case.canonical { c.execute_batch("CREATE TEMP TABLE ldg_temp_scan(id TEXT,date_str TEXT,account TEXT,vendor TEXT,description TEXT,amount REAL,dept TEXT,entity_id TEXT,month TEXT,project_id TEXT,project_code TEXT,account_key TEXT);").unwrap(); }
 for (i,r) in case.rows.iter().enumerate() {
  let id=i.to_string();
  c.execute("INSERT INTO entity_event(id,entity_id,event_date,description,amount,source_object_id,account_name,account_code,metadata) VALUES(?1,?2,?3,?4,?5,'OBJECT',?6,?7,'{}')",params![id,r.vendor,r.date,r.description,r.amount,r.account,r.code]).unwrap();
  if !case.canonical {c.execute("INSERT INTO ldg_temp_scan VALUES(?1,?2,?3,?4,?5,?6,'Dept',?7,'2026-06','P',?8,?9)",params![id,r.date,r.account,r.vendor,r.description,r.amount,r.entity,r.project,if r.code.is_empty(){r.account}else{r.code}]).unwrap();}
 }
 if case.canonical {scan_ingested_ledger(&c,"OBJECT","P").unwrap();}else{evaluate_ledger_rules(&c,"P").unwrap();}
 c.query_row("SELECT COUNT(*) FROM audit_issues WHERE issue_title LIKE ?1",[format!("[{}]%",case.rule)],|r|r.get(0)).unwrap()
}
#[test]
fn boundary_matrix() {
 let mut cases=vec![];
 for (date,expected) in [("2026-06-01",2),("2026-06-04",2),("2026-06-05",0),("2026-05-29",2),("2026-05-28",0),("not-a-date",0)] {
  let a=row();let mut b=a.clone();b.date=date;cases.push(pair(&format!("03/date/{date}"),"LDG-03",a,b,expected));
 }
 for (amount,expected) in [(0.0,0),(-12345.0,0),(0.01,2)] {let mut a=row();a.amount=amount;cases.push(pair(&format!("03/amount/{amount}"),"LDG-03",a.clone(),a,expected));}
 let a=row();let mut b=a.clone();b.amount+=1.0;cases.push(pair("03/different_amount","LDG-03",a,b,0));
 for kw in ["임차료","구독료","리스료","보험료","유지보수"] {let mut a=row();a.description=kw;cases.push(pair(&format!("03/exception/{kw}"),"LDG-03",a.clone(),a,0));}
 for rule in ["LDG-03","LDG-08"] {
  for vendor in ["","   ","UNKNOWN","Unknown Counterparty"] {let mut a=row();a.vendor=vendor;a.entity=if vendor=="Unknown Counterparty" {"ENT-PLACEHOLDER"} else {vendor};a.amount=2_950_000.0;cases.push(pair(&format!("{rule}/missing_vendor/{vendor}"),rule,a.clone(),a,0));}
  let mut a=row();a.amount=2_950_000.0;let mut b=a.clone();b.entity="ENT-B";cases.push(pair(&format!("{rule}/conflicting_ids_same_name"),rule,a.clone(),b,0));
  let mut b=a.clone();b.vendor="Vendor alias";cases.push(pair(&format!("{rule}/resolved_alias"),rule,a.clone(),b,2));
  a.entity="UNKNOWN";cases.push(pair(&format!("{rule}/raw_name_fallback"),rule,a.clone(),a,2));
 }
 for (low,high) in [(2_900_000.0,3_000_000.0),(4_800_000.0,5_000_000.0),(9_500_000.0,10_000_000.0)] {
  for (amount,expected) in [(low-1.0,0),(low,2),(high-1.0,2),(high,0)] {let mut a=row();a.amount=amount;cases.push(pair(&format!("08/range/{amount}"),"LDG-08",a.clone(),a,expected));}
 }
 for (date,expected) in [("2026-06-08",2),("2026-06-09",0),("2026-05-25",2),("2026-05-24",0)] {let mut a=row();a.amount=2_950_000.0;let mut b=a.clone();b.date=date;cases.push(pair(&format!("08/date/{date}"),"LDG-08",a,b,expected));}
 for (label,field) in [("different_account",0),("different_band",1),("different_project_code",2),("different_vendor",3)] {let mut a=row();a.amount=2_950_000.0;let mut b=a.clone();match field {0=>{b.account="旅費";b.code="999";},1=>b.amount=4_900_000.0,2=>b.project="OTHER",_=>{b.vendor="Other vendor";b.entity="ENT-B";}}cases.push(pair(&format!("08/{label}"),"LDG-08",a,b,0));}
 for (label,account,code_a,code_b,expected) in [("missing_account","","","",0),("unknown_account","Unknown Account","","",0),("same_name_different_codes","기타비용","410100","410200",0),("code_only","","410100","410100",2),("name_fallback","소모품비","","",2)] {
  let mut a=row();a.amount=2_950_000.0;a.account=account;a.code=code_a;let mut b=a.clone();b.code=code_b;let mut case=pair(&format!("08/canonical/{label}"),"LDG-08",a,b,expected);case.canonical=true;cases.push(case);
 }
 let mut observations=vec![];let mut failures=vec![];
 for case in cases {let actual=run(&case);let passed=actual==case.expected;observations.push(serde_json::json!({"case":case.name,"rule":case.rule,"expected_findings":case.expected,"actual_findings":actual,"pass":passed}));if !passed {failures.push(case.name);}}
 if let Ok(path)=std::env::var("AUDITFLOW_BOUNDARY_RESULT") {std::fs::write(path,serde_json::to_vec_pretty(&observations).unwrap()).unwrap();}
 assert!(failures.is_empty(),"Failed cases: {:?}",failures);
}
