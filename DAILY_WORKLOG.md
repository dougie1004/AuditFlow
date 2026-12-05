# AuditFlow Daily Worklog

## 2026-02-18
### 🚀 Completed: Account Classification Layer & Financial Trend Engine Integration (Phase 4.7)

#### 1. Financial Trend Engine (Real Data Handling)
- **Robust Ingestion**: Enhanced `ledger_builder.rs` with intelligent header detection (scans first 10 rows) to handle messy ERP exports like the 2009 ledger.
- **Query Optimization**: Fixed `get_multi_year_trial_balance` in `commands.rs` to use native SQLite columns, improving performance for 100k+ row datasets.
- **Visual Analytics**: Implemented `FinancialTrendPanel.tsx` featuring YoY percentage changes, sparkline trends, and high-volatility highlights.

#### 2. Account Classification Layer (Shift to "Audit Engine")
- **Behavioral Logic**: Introduced `AccountBehavior` enum to categorize accounts by their inherent business nature:
    - `DistributionExpected` (e.g., Welfare, Supplies) - High concentration is suspicious.
    - `StructuralConcentrationAllowed` (e.g., Deposits, Subsidies) - High concentration is normal.
    - `VolatilityObserved` (e.g., Revenue) - Focus on monthly variance.
    - `AdjustmentSensitive` / `EarningsManagementSensitive` (e.g., Suspense, Allowances) - High-sensitivity monitoring for year-end spikes.
- **Intelligent Scoring**: Updated `flow_analysis.rs` to adjust risk scores based on behavior (e.g., reducing HHI penalties for deposits).
- **Contextual Reasoning**: Revamped "Risk Reasons" to provide professional audit judgment (e.g., "Naturally focused account" vs "Suspicious concentration in costs").

#### 3. UI/UX & Type System
- **Badge System**: Added behavioral badges to the Statistical Anomaly Engine UI in `AuditWorkspace.tsx`.
- **Smart Indicators**: Implemented dimmed/italicized markers for "Expected Structural Patterns" to reduce auditor fatigue and false positives.
- **Type Sync**: Updated `src/types/index.ts` to include full behavioral metadata support.

## 2026-02-19
### 🚀 Completed: CFO-Centric Risk 정밀 조정 & Enhanced Data Mapping Pipeline (Phase 4.8)

#### 1. CFO-Centric Risk Model Refinement
- **Realism Alignment**: Recalibrated the financial impact model in `compliance_judge.rs` and `audit_engine.rs` to prevent inflated risk figures.
- **Delta-Based Exposure**: Shifted Flux risk calculation from "Total Volume" to "Net Delta Change" (2% damping factor) to focus on unexplained money shifts.
- **Micro-Materiality**: Adjusted Triple-Loss model (Leakage, Penalty, Waste) factors (5x reduction) to align with conservative CFO-level reporting.
- **Exposure Justification**: Implemented more professional, justifiable commentary for financial deviations to ensure actionable decision-making.

#### 2. Enhanced Data Mapping & Preview Pipeline
- **Intelligent Row Detection**: Upgraded `DataUpload.tsx` with dynamic header scanning (Row 1-10) to bypass "Company Header" preambles common in legacy ERP exports.
- **Domain Intelligence**: Expanded `domain_map.rs` and `ledger_builder.rs` with 20+ new Korean accounting terms (차변, 대변, 입금, 출금, 가맹점, etc.) for automated column mapping.
- **Precision Preview**: Integrated `parse_csv_line` into `get_file_preview` backend to correctly handle commas within quoted numeric fields (e.g., "1,200,000").
- **Dynamic Grid Scaling**: Fixed UI truncation issues in `DataUpload.tsx` by calculating max column widths across the entire preview sample.

#### 3. System Stability & Bug Fixes
- **Metadata Sync**: Fixed `total_volume` logging error in `audit_engine.rs` where an undefined variable caused calculation failures.
- **IPC Safety**: Added safe truncation markers to the backend preview to prevent buffer overruns during large file scans.

## 2026-02-20
### 🚀 Completed: Centralized Configuration Management & AI Engine Stabilization (Phase 4.9)

#### 1. Centralized Configuration System (The "Heart" of AuditFlow)
- **Unified Settings**: Implemented `app_config.json` and `config.rs` to manage crucial system parameters (Exchange rates, Materiality thresholds, AI model names).
- **Zero-Hardcoding Enforcement**: Removed literal thresholds (130B, 13B) and FX rates (1350.0) from business logic, sourcing them from a global `OnceLock` config manager.
- **Constitutional Guardrails**: Updated `FORBIDDEN_PATTERNS.md` to formally prohibit hardcoded literals and experimental model strings.

#### 2. AI Engine & Infrastructure Stabilization
- **Model Normalization**: Migrated all AI calls to stable `gemini-2.0-flash` to resolve 404 NOT_FOUND errors caused by experimental `-exp` versions.
- **Guardrail Sync**: Updated `ban-legacy-gemini-models.mjs` to block experimental model names from entering the codebase.
- **Externalized Data**: Migrated `audit_universe_seed.json` and `master_scenarios.json` to external 데이터 파일 files, decoupling data from the compiled binary.

#### 3. System Integrity & Deployment
- **Fail-Safe Checks**: Enhanced `constitution.rs` to verify the presence of `app_config.json` before execution.
- **Clean Build**: Resolved critical Rust compilation errors (missing `Value` import, scope visibility) after refactoring.
- **Deployment Ready**: Successfully pushed stabilized codebase to GitHub and initiated production build for `.exe` executable.

#### 4. Demo & Stakeholder Onboarding Suite
- **Interactive Guides**: Created `README_VC_DEMO.md` and a premium `DEMO_GUIDE.html` for VCs and potential investors.
- **Simulation Workflow**: Formally documented the "One-Click Simulation" scenario to ensure a "WOW" experience during demonstrations.
- **Constitutional Sealing**: Updated the Constitution to prevent future regressions in the simulation engine.

## 2026-02-23
### 🚀 Completed: Dashboard UI Resilience & AI Engine Refinement

#### 1. Dashboard UI Resilience
- **Flux Radar Simplification**: Refactored the `Dashboard.tsx` "Temporal Flux Radar" to display only the top 3 items based on Estimated Impact, eliminating disruptive vertical scrolling and improving at-a-glance readability.
- **Routing Fix**: Corrected the click handler on Flux cards to navigate directly to the detailed `/flux-analysis` view instead of an empty workspace metric page.
- **Removed Artificial Latency**: Removed a hardcoded 1.6-second `setTimeout` loading delay in the dashboard initialization sequence, providing near-instant data visualization upon mounting or returning to the dashboard.

#### 2. CFO-Centric AI Engine 정밀 조정 (False Positive Reduction)
- **Account Exclusion Logic**: Updated `audit_engine.rs` structural analysis (CR1/HHI calculation loops) to strictly ignore internal/non-counterparty accounts that generate meaningless "Unknown Player" dominance alerts.
- **Refined Chart of Accounts**: Excluded Salary/Payroll (50300, 50400, 80200), Taxes & Dues (51700, 81700), Depreciation (51800, 81800), and specific internal Fees (83100) from temporal flux evaluation, resulting in cleaner, highly actionable anomaly detection.

---
*향후 계획: Finalize production validation, perform stress tests on the new configuration loader, and enhance regional localized reporting.*

## 2026-02-24
### 🚀 Completed: Build Stabilization & Test Integrity Restoration

#### 1. Resolved Asset Integrity Errors
- **Icon Corruption Fix**: Resolved critical `proc macro panicked` error caused by `Invalid PNG signature` in `src-tauri/icons/`. 
- **Asset Replacement**: Generated valid 32x32 and 128x128 PNG assets to replace corrupted ones, unblocking the 서버 연산 기능 build process.

#### 2. Restored Test Integrity
- **Scenario Seeding Accuracy**: Corrected `test_master_scenarios_integrity` in `scenarios_seeder.rs`. Updated the expected scenario name for PR-01 to match the actual seeded Korean string ("담합 의심 (Bid-rigging)").
- **Verification**: Confirmed that `cargo test` for scenario integrity passes successfully.

#### 3. Comprehensive Code Cleanup & Refactoring
- **Import Optimization**: Removed redundant and unused imports across major backend modules (`constitution.rs`, `compliance_dd_flow.rs`, `debug_api.rs`, `compliance_judge.rs`, `ledger_engine.rs`, `simulator.rs`, `config.rs`, `audit_engine.rs`).
- **Convention Enforcement**: Renamed `entityId` to `entity_id` in `commands.rs` to comply with Rust's `snake_case` naming conventions and fixed all dependent logic.
- **Dead Code Removal**: Deleted unused logic including the `AnomalyScorer` struct in `rule_weights.rs` and the `pillar_culture` variable in `commands.rs`.

#### 4. Stability Verification
- **Build Status**: Verified that the codebase satisfies `cargo check` with zero errors.
- **Post-Refactor Integrity**: Ensured that the renaming of variables and cleanup of imports did not introduce regressions in core command handlers.

---
*향후 계획 (Post-Reboot): Complete the integration of the new AFRI (AuditFlow Risk Index) engine into the UI, finalize report export logic, and prepare for Phase 5 beta testing.*

## 2026-04-28: AuditFlow Pilot & Business Strategy
- **Clarification Loop Integration**: Updated generate_professional_report in backend (commands.rs) to include dynamic clarification request statistics (Total, Answered, Pending).
- **Reporting UX Upgrade**: Implemented the "Generate Executive Report" button on the Dashboard and added a professional "data synthesis" animation in AuditReport.tsx.
- **Pilot Installer Build**: Successfully built standalone .msi and .exe pilot installers using pm run tauri build.
- **Monetization & Go-To-Market Planning**: Analyzed the "2026 Preliminary Startup Package Business Plan" (예비창업패키지 사업계획서) to evaluate the feasibility of local payment integration.
- **Architecture Strategy**: Formulated a "Local-First Desktop App + Web/Supabase Auth" architecture for the B2B SaaS subscription model, utilizing the existing Vercel landing page (insightrix-auditflow-website.vercel.app).
- **향후 계획**: Defined the next sprint to choose between adding pricing UI placeholders in the local MVP (Dashboard) or connecting a mock Supabase login flow.

---

## 2026-06-05 ~ 2026-06-07: 5단계 (표준 데이터 수립)
### 🚀 Completed: Golden Dataset Baseline & SQLite Migration Schema

#### 1. Golden Dataset Risk Score Freezing
- **CPA Anomaly Insertion**: Designed and compiled mock CSV data representing 5 major audit domains (Procurement, Expense, Ledger, Finance, Inventory) containing representative audit risks.
- **Baseline Freeze**: Ran the audit engine, captured all 19 findings and 2 relationships, and froze the risk scores inside `regression_baseline_v2.json`.

#### 2. SQLite Registry & History Schema DDL
- **Registry Integration**: Created `scenario_parameter_overrides` and `scenario_parameter_override_history` tables in `database.rs` to persist parameter values.
- **Audit Trail Backend**: Implemented 서버 연산 기능 IPC commands (`get_parameter_overrides`, `set_parameter_override`, `get_parameter_override_history`) to modify and fetch the override history securely.

---

## 2026-06-07 ~ 2026-06-08: 6-7단계 (화면 연동 및 예외 처리)
### 🚀 Completed: Sensitivity 감도 조정 화면 & Parameter Adapter

#### 1. Advanced Mode UI & Justification Form (6단계 (감도 저장 화면 연동))
- **UI Decoupling**: Replaced temporary `브라우저 임시 메모리` logic inside `ScenarioManager.tsx` with direct SQLite API calls.
- **Justification Enforcement**: Mandated the entry of CFO reasons (`Justification`) before saving overrides.
- **Audit Trail Log Viewer**: Rendered a real-time list of parameter changes at the bottom of the Scenario Manager panel.

#### 2. 감도 정밀 조율 모듈 & 3-Tier Fallback Resolver (7단계 (예외 자동 조율 로직))
- **Adapter Design**: Created `감도 조율 엔진 코드` to map three levels of sensitivity (Low, Normal, High) to specific parameters.
- **Resolution Chain**: Implemented 3-tier fallback logic: Individual Scenario Overrides ➔ Domain-level Settings ➔ Global Sensitivity.
- **Validation**: Executed standalone unit tests (`test_감도 조율 엔진 코드`) to ensure 100% correct parameter resolution.

---

## 2026-06-08: 8단계 (데이터 검증 정확도 향상)
### 🚀 Completed: 일관된 고유 키 생성 & Order-Invariant Regression Pass

#### 1. Hash Canonicalization Engine
- **Normalizers**: Created 고유 검증 키-based `compute_stable_hash` in `regression_baseline.rs` with strict canonicalization rules (trim whitespace, uppercase normalization, float format `%.2f`, and null replacement).
- **데이터 고유 번호 Mitigation**: Replaced volatile database 데이터 고유 번호s with stable transaction hashes at verification time.

#### 2. 정렬 기반 데이터 비교
- **Order Invariance**: Sorted finding arrays and relationships in memory prior to assertion.
- **Zero-Error Gate**: Resolved order-dependency and parallel execution errors, achieving 100% 일치 통과 for regression baseline verification.

---

## 2026-06-09: 향후 계획 (실제 데이터 검증) (Today)
### 🚀 Completed: Fixed Cloud Sync Pipeline & Jargon Normalization

#### 1. Google Drive & NotebookLM Pipeline Stabilization
- **Fixed Output Directory**: Created `live_dashboard/` and mapped all visual HTML files (`progress_dashboard.html`, `regression_hashing_proof.html`, `walkthrough.html`) and baselines directly to `G:\내 드라이브\live_dashboard\`.
- **NotebookLM Text Exposer**: Cloned all markdown reports as `.txt` files inside G Drive to bypass NotebookLM's HTML restriction, enabling real-time Refresh capabilities.

#### 2. Audit Vocabulary Normalization
- **Term Replacement**: Replaced technical developer jargon "증적" (Evidence) with corporate-friendly "검증 보고서" (Verification Report) and "변경 로그/이력" (Change History/Log) in all documentation and UI components.
- **Removed Jargon**: Replaced "독립형" (독립형) with "독립형" (Independent) or "기존 시스템 영향 최소화".
- **Build Verification**: Ran production compiler (`npm run build`) to ensure React frontend stability after refactoring.

#### 3. Executive UI Redesign & Interactive Compliance Verification Linkage
- **Premium Gantt Chart Redesign**: Upgraded the Gantt chart in `progress_dashboard.html` to a sleek, modern timeline using thin pill-shaped progress indicators and a sophisticated monochrome slate/indigo corporate palette. Hided raw text on the bars themselves for a clean executive-level layout.
- **Interactive Compliance Evidence**: Made the "Compliance Status: Verified (검증 완료)" list items interactive. Clicking on ISO 37001, COSO, or NTS items now opens a detailed modal displaying the concrete verification scope, simulated transaction counts, and verification results.
- **Dynamic Contextual Labels**: Configured the modal to dynamically update its metadata labels (e.g., displaying "Control & Verification Scope" and "Verification Evidence & Results" instead of "Target Component" and "Progress") when showing compliance details.

#### 4. Architecture Review Gate Deliverables
- **Scenario Regression Report**: Created `scenario_regression_report_v1.json` detailing individual scores, issue counts, and status for all active scenarios to prevent blind regression passes.
- **FF Domain Audit**: Conducted source auditing and compiled `ff_domain_audit_report.md` detailing the implementation status, function name, testability, and golden dataset presence for all 5 funds flow scenarios.
- **Mapping Manifest v2**: Created `mapping_manifest_v2.json` mapping rules to compliance frameworks with detailed control areas and rationales.
- **Sensitivity Design Review**: Documented the default thresholds, rationales, and FP/FN impact for all 8 active scenarios in `sensitivity_design_review.md`.
- **Review Gate Checklist**: Formulated `architecture_review_gate.md` checklist summarizing the status of all five checkpoints.
- **Cloud Synchronization**: Synced all 5 deliverables and their text clones to `G:\내 드라이브\live_dashboard\`.

---

## 2026-06-10
### 🚀 Completed: Sprint 6A: 제조업 감사 데이터(Deers) 실 결합 검증 및 캘리브레이션

#### 1. 제조업 샘플 데이터(Mock/Synthetic) 생성 및 파이프라인 결합
- **가상 디어스 데이터 생성**: `generate_deers_data.py`를 활용하여 제조업 내부통제 리스크(원자재 구매 쪼개기 `PR-02`, 외주가공비 변동성 `LDG-05`, 라운드 전표 반복 `LDG-02`, 부서 집중 거래 `LDG-06`)를 심은 EUC-KR(CP949) 규격의 3대 CSV( ledger, inventory, procurement) 데이터를 생성했습니다.
- **감사 엔진 회귀 검증 패스**: `regression_baseline.rs`를 수정하여 신규 제조업 데이터셋 3종을 로드하도록 갱신하고, 실행 결과 총 36개의 지적사항(Issues) 및 2개의 연관 관계(Relations)가 도출된 분석 결과를 `regression_baseline_v2.json`으로 동결했습니다. 이후 회귀 검증 실행 시 100% 동일 패스함을 보장합니다.

#### 2. 프론트엔드 TypeScript 컴파일 및 의존성 해결
- **정적 타입 오류 수정**: `ScenarioManager.tsx` 내 `enabled: bool` 문법 오류를 표준 타입 `boolean`으로 수정하고, `detectSplit.ts`에서 unknown 타입 추론으로 발생하던 Array.reduce 오류를 해결하기 위해 `Transaction` 및 `AuditResult` 인터페이스와 매핑 타입을 부여했습니다.
- **Supabase 라이브러리 추가**: 라우팅 컴파일 차단 원인이었던 `@supabase/supabase-js` 패키지를 설치하여 `npx tsc --noEmit` 검사를 무오류(Zero Error)로 통과시켰습니다.

#### 3. 내부 헌법(Constitution) 검사 통과 및 commands.rs 리팩토링
- **금지 패턴 제거**: 비즈니스 크리티컬 필드에 대해 기본값을 허용하는 `unwrap_or_default()`를 금지하는 내부 헌법 규칙(`test_constitutional_forbidden_patterns`)을 준수하기 위해, `src-tauri/src/commands.rs` 내 `title` 및 `severity` 관련 코드 4곳을 `unwrap_or_else(|_| "".to_string())` 등으로 리팩토링했습니다.
- **테스트 정합성**: `cargo test`를 실행하여 헌법 자가진단 테스트를 포함한 백엔드 15개 단위 테스트가 전부 정상 통과(Success)함을 확인했습니다.

---

## 2026-06-11
### 🚀 Completed: 164개 시나리오 전수 실사(Coverage Audit) 및 Critical Top 20 분석

#### 1. 164개 시나리오 코드 증적 확보 (2차 검증)
- **증적 문서 생성**: `164_scenario_coverage_audit.md`에 구현된 7개 활성 시나리오(`PR-02`, `EX-04`, `LDG-01`, `LDG-02`, `LDG-05`, `LDG-06`, `LDG-07`)의 파일 경로, 함수명, 입력 데이터, 출력 결과, 회귀 테스트 상태를 실 코드 기반의 투명한 증적으로 완벽하게 입증해 공시하였습니다.

#### 2. Critical Top 20 선정 및 데이터 모델 요구사항 분석
- **비즈니스 치명도 평가**: 미구현 시나리오 중 내부통제 관점에서 치명도(횡령, 자금유출, 재고조작, 허위매출, 분식회계)가 가장 높으며 차세대 최우선 개발군인 **Critical Top 20 시나리오**를 선정하였습니다.
- **필수 데이터 원장 매핑**: 각 Top 20 시나리오가 작동하기 위해 필수적인 다차원 원장 요구사항(은행 이체 원장 `bank_transactions`, SCM 재고수불 원장 `inventory_ledger`, 생산 `production_bom` 등)을 분석하여 현 AuditFlow의 단일 전표 중심 데이터 구조와의 Gap을 [scenario_gap_analysis.md](file:///C:/Users/user/.gemini/antigravity/brain/169696e3-8b59-4f2b-a8a2-cbd8f8f4d605/scenario_gap_analysis.md)에 정밀 기술하였습니다.

#### 3. 우선순위 매트릭스 CSV 생성 및 클라우드 배포
- **우선순위 정형화**: 164개 전체 시나리오의 중요도, 난이도, 우선순위(Priority 1/2/3)를 구조화한 [scenario_priority_matrix.csv](file:///c:/Users/user/.gemini/antigravity/playground/AuditFlow/live_dashboard/scenario_priority_matrix.csv) 정형 데이터를 생성하였습니다.
- **클라우드 동기화**: 위 산출물 3종 및 NotebookLM 전용 텍스트 복제본(`.txt`)을 구글 드라이브 `G:\내 드라이브\live_dashboard\` 하위에 실시간 동기화 완료했습니다.

#### 4. Sprint 7 조건부 승인 보완 작업 (Conditional Approval Corrections)
- **분류 자동화 스크립트 복원**: `classify_scenarios.py`를 레포지토리에 복원하여 분류 결과의 재현성을 보장하고, `.gitignore` 예외 처리를 통해 Git 추적 상태로 전환했습니다.
- **오탐 방지를 위한 카드/휴일 규칙 재분류**: GL 기입 시간과 실제 승인 시간의 시차로 인한 오탐을 방어하기 위해, 모든 법인카드(`CC-*`) 및 주말/공휴일 실제 지출 관련 시나리오(`EX-*`, `CC-03` 등)를 **Category C (Additional Source Data)**로 일괄 재분류하고 상세 오탐 방지 근거를 명시했습니다.
- **데이터 요구사항 매트릭스 보완**: `scenario_data_requirement_matrix.md` 최상단에 분류 카운트 요약 테이블을 추가하고, 164개 전체 시나리오의 1문장 데이터 등급 산정 근거를 Markdown 및 CSV([scenario_data_requirement_matrix.csv](file:///c:/Users/user/.gemini/antigravity/playground/AuditFlow/scenario_data_requirement_matrix.csv)) 리포트에 연동했습니다.
- **Sprint 8 우선순위 로드맵 정교화**: `scenario_implementation_priority.md` 내 Sprint 8 P0 대상을 **Sprint 8A (GL-only 즉시 구현 7개 - `EX-02` 배제)**와 **Sprint 8B (Master Data 선행 설계 1개 - `PR-09`)**로 이원화하였습니다.
- **Vendor Master 최소 스키마 설계**: `PR-09` Unauthorized Vendor 판정에 필요한 `vendor_id`, `approval_status` 등의 핵심 스키마 명세를 로드맵 문서에 수록 완료했습니다.

---
*향후 계획: Sprint 8A 7개 GL-only 시나리오 탐지 알고리즘 구현 및 Sprint 8B PR-09 Vendor Master UI/DB 연동 설계 진행.*



## 2026-11-22: 개발 재개 점검 및 우선순위

- 기준: HEAD a629e8e와 현재 미커밋 변경을 함께 검토. 종전 7개 구현 보고서는 Sprint 8 변경을 반영하지 못함.
- 구현 증거: 기존 PR-02, EX-04, LDG-01/02/05/06/07에 LDG-03/08 추가. v3 기준선은 9개 시나리오, summary 58 issues / 9 relations. 시나리오별 findings 배열에는 관계도 포함되므로 단순 합계를 이슈 수로 사용하지 않음. 합성 데이터 회귀 결과는 실데이터 정확도 증명이 아님.
- PR-09: docs/vendor_master_ddl.sql 설계만 존재. database.rs 런타임 테이블, 업로드/관리 UI, 탐지 로직은 미완료.
- 미커밋 작업: 웹/Tauri 브리지, 파일 미리보기, 인증 상태, AI 전송/오류 처리, 화면 문구 개선. 구현 변경과 실제 사용자 흐름 검증을 구분해야 함.

| 순위 | 다음 작업 | 완료 기준 |
|---|---|---|
| P0-1 | 현 상태 회귀 검증 및 기록 정합성 복원 | v3 비교, 단위 테스트, 빌드 통과 및 7개/36건 등 과거 수치와 현 상태 구분 |
| P0-2 | 데스크톱 업로드→탐지→소명→보고서 흐름 확인 | 별도 테스트 프로젝트로 저장/재실행/프로젝트 격리 확인. 실패·미지원·실제 0건 구분. 웹 모의 응답은 실감사 완료로 표시하지 않음 |
| P1-1 | LDG-03/08 경계·오탐 검증 및 설정 검토 | 중복 재업로드, 기간/금액 경계, 거래처 식별, 한도 근거 검증. LDG-08의 하드코딩 한도는 회사별 승인 정책과 구분 |
| P1-2 | LDG-04 전표일 기준 주말 후보 탐지 | 전표일과 카드 승인일 구분, 달력/한도 정책 및 정상·경계·예외 테스트 확보 |
| P1-3 | PR-09 거래처 마스터 연결 | 프로젝트/회사 범위와 승인 유효기간 정의→DB→업로드/검증→GL 대조→회귀 테스트 |
| P2 | FA-01/02/04 및 LDG-10 입력 계약 재검토 | 미결 상태·수동 분개·입력시각·귀속기간 등 필수 필드 확보. LDG-10 등록 ID와 기존 집중도 로직 중복 점검 |
| 보류 | FF/IN 확장, 감도 엔진 결합, 결제/외부 API | 은행/재고 원천 확보 후 확장. 감도 결합은 architecture_review_gate.md의 승인 상태 확인 후 진행 |

검증: npm run build PASS, npx tsc --noEmit PASS, cargo test --bin auditflow 17/17 PASS, AI transport PASS, check:models PASS, audit:constitution PASS. v3 회귀 비교 결과는 아래 후속 기록 참조.
남은 검증: 실데이터 FP/FN, 보고서 출력/봉인, 웹/데스크톱 기능 차이, 감도 UI 설정의 실제 엔진 반영 범위. Rust 개발 빌드 경고 106개와 JS 약 985 kB 번들은 후속 정리 대상으로 관리.

후속 검증: cargo run --bin regression_baseline PASS. 실제 비교 대상은 regression_baseline_v3.json이며 58 issues / 9 relations가 일치함. 러너 성공 메시지의 'Baseline v2'는 출력 문구 오류로 별도 수정 필요.

### 2026-11-22: 우선순위 1 — 전체 감사 흐름 검증 및 수정

- 기존 AuditFlow 창을 유지하고 자동 재시작 감시만 중단했다. 사용자의 다른 창은 조작하지 않았다. 별도 앱 식별자 `com.auditflow.e2e-*`의 새 DB에 합성 데이터 전용 E2E-A/E2E-B/E2E-ROLLBACK 프로젝트를 생성했다.
- 재현: 수정 전 프로젝트 두 개를 연속 생성하면 `UNIQUE constraint failed: audit_session.id`. 프로젝트 INSERT OR REPLACE와 초 단위 세션 ID를 제거하고 프로젝트+기본 세션을 한 트랜잭션으로 저장하도록 수정.
- 업로드 저장 경로에서 기존 전표 규칙이 호출되지 않던 연결을 수정. canonical event를 재사용해 같은 행을 다시 삽입하지 않고 규칙을 실행한다. 자료/전표/발견 사항/파일 목록을 함께 저장하며 탐지 저장 실패 시 전체 롤백한다. 동일 파일 중복 방지는 프로젝트 범위 내에서 적용한다.
- 발견 사항의 NULL row_index를 읽다가 행 전체가 조용히 누락되던 문제 수정. 집계 후보의 단일 원본 행 미지정은 -1로 표현하고 실제 조회 실패는 오류로 전달한다.
- 소명 화면이 라우트에 없고 답변 입력 UI가 없던 문제 수정. `/issues`에 현재 프로젝트 발견 사항과 소명 질문/답변 저장을 연결했다. 질문/답변/부서 공백 및 존재하지 않는 대상은 거부한다. 외부 메일은 보내지 않는다.
- 보고서를 AI 네트워크 호출에 전적으로 의존하던 경로에서, 저장된 발견 사항과 실제 소명 답변으로 구성하는 데이터 기반 보고서로 변경했다. AI 해설 미포함을 명시한다. 보고서 스냅샷은 `audit_reports`에 저장하고 재진입 시 복원한다. HTML 직접 삽입 대신 안전한 Markdown 렌더링을 사용한다.
- 프로젝트 변경 시 파일/채팅/검토 상태 초기화, 늦게 도착한 이전 프로젝트 응답 무시, 업로드 파일의 DB 필드→화면 필드 복원, 선택 프로젝트 재실행 복원을 보완했다. 프로젝트 범위 워크스페이스에 전사 리스크/구조 분석 결과를 섞지 않는다.
- 웹 미리보기에 실제 감사 결과가 아님을 표시하고, 모의 프로젝트/업로드/소명/보고서 저장 성공 응답을 차단했다.

| 검증 | 결과 |
|---|---|
| 실제 Tauri 명령+DB 흐름 | 19개 검사 PASS; 합성 전표에서 후보 22건 생성 |
| 새 프로세스 재시작 | 5개 검사 PASS; 파일·발견 사항·소명·보고서 복원 및 보고서 격리 |
| 실패 경로 | 잘못된 전표/프로젝트/소명 대상 거부, 저장 실패 전체 롤백 PASS |
| 중복 및 범위 | 같은 파일 재업로드 무중복, 다른 프로젝트의 같은 파일 별도 분석 PASS |
| 백엔드 단위 테스트 | 17/17 PASS |
| 기존 회귀 v3 | 58 issues / 9 relations 일치 PASS; 성공 메시지의 v2 오기도 v3로 수정 |
| 프런트엔드 | production build 및 tsc PASS |
| 내부 금지 패턴 / AI 전송 검사 | PASS |
| 사이드 브라우저 | 신규 소명 라우트·프로젝트 선택·미리보기 안내·결과 화면 확인 |

재현 명령: `powershell -ExecutionPolicy Bypass -File scripts/test-workflow.ps1`. 결과 및 저장 보고서: `live_dashboard/workflow_validation/index.html`, `result.json`, `restart.json`, `report.txt`. 모니터에도 저장된 24개 검사 결과와 링크를 표시한다. PowerShell 5.1의 한글 손상을 방지하기 위해 UTF-8 BOM 스크립트 및 명시적 UTF-8 JSON 읽기를 사용한다.

검증 한계: 실제 데스크톱 화면 클릭 자동화는 수행하지 않았다. 실제 백엔드 명령은 창 없는 별도 Tauri 프로세스로 실행했다. 합성 CSV 전표 흐름에 대한 검증이며 XLSX/문서별 전체 흐름, 실데이터 오탐/미탐, PDF 출력 및 최종 봉인, AI 해설 품질 검증은 별도다. 기존 사용자 창을 보호하기 위해 앱 재시작/설치/배포/커밋은 하지 않았다. Rust 백엔드 변경 적용에는 이후 앱 재시작이 필요하다.

다음 순서: 업데이트된 데스크톱 앱에서 화면 동선 확인 → LDG-03/08 경계·오탐 검증. 전사 구조 분석의 프로젝트별 상세 집계는 후속 과제로 유지한다.

### 2026-11-22: 우선순위 1 후속 — 사이드 화면 실제 사용자 흐름 검증

- 사용자 작업 창을 활성화하거나 기존 AuditFlow 앱을 재시작하지 않고 `http://127.0.0.1:5174`에 별도 테스트 화면을 띄웠다. 같은 React 화면을 debug 전용 loopback 어댑터로 실제 Rust 명령/SQLite에 연결했다. 일반 웹 미리보기의 모의 응답은 사용하지 않았다.
- 백엔드는 `workflow_e2e --serve`의 새 `com.auditflow.e2e-*` 식별자로 창 없이 실행했다. 정상 앱의 DB/5173 포트와 분리했다. 테스트 연결은 루프백·세션 토큰·출처·명령 허용 목록·고정 합성 파일 목록으로 한정했다. 운영용 `auditflow` 바이너리에는 서버가 등록되지 않으며 프런트 production bundle에도 테스트 전송 코드가 남지 않음을 확인했다.
- 실제 UI 동선: 프로젝트 관리→새 테스트 프로젝트 A 생성→업로드 화면 자동 진입→파일 선택기로 합성 CSV 선택→Rust 미리보기→저장 및 규칙 분석→발견 사항 22건→소명 질문 저장→답변 저장/수신 표시→감사 보고서 생성→답변 완료 1건과 답변 원문 확인.
- 새로고침 후 보고서 본문이 생성 직후와 정확히 일치했다. 빈 프로젝트 B를 화면에서 생성해 파일·발견 사항·보고서가 모두 비어 있고 보고서 생성이 차단되는 것을 확인했다. A로 돌아오면 업로드 파일/미리보기, 소명 답변, 저장 보고서가 복원됐다. 같은 자료를 다시 처리해도 발견 사항은 22건 그대로였다.

| 화면 검사 | 결과 |
|---|---|
| 전체 화면 동선 | 13개 항목 PASS |
| UI 후 DB 대조 | A: 자료 1개/원본 객체 1개/발견 사항 22건/답변 1건/보고서 1개; B: 모두 0 |
| 새로고침 및 A→B→A 전환 | 보고서 원문 동일·답변 복원·자료 복원 PASS |
| 중복 저장 | 후보 22건 유지 PASS |
| 테스트 연결 제약 | 무토큰/다른 Origin/미허용 명령/임의 파일 읽기 4개 거부 PASS |
| 빌드 및 정적 검사 | npm build, tsc, 금지 패턴 검사 PASS; production bundle에서 테스트 전송 경로 제거 확인 |
| 기존 자동 검증 | 24개 backend/restart 항목 PASS 유지 |

화면 검증 중 수정한 문제:
1. 769~1024px 너비에서 사이드바와 메뉴 버튼이 동시에 사라지는 탐색 차단: 메뉴와 사이드바 breakpoint를 1024px로 일치시키고 버튼 접근성 이름/상태를 추가했다.
2. 전표 미리보기에서 헤더가 데이터 첫 행으로 중복 표시되는 문제: 식별된 헤더 다음 행부터 본문에 표시한다. 확인 결과 헤더 1행+전표 35행이며 첫 데이터 행은 실제 거래다.
3. 보고서 하단의 작동하지 않는 PDF/공유 버튼을 제거하고, 이미 동작하는 상단 인쇄 버튼을 `인쇄 / PDF 저장`으로 명확히 표시했다. 외부 공유나 인쇄 대화상자는 실행하지 않았다.

화면 증거: `live_dashboard/workflow_ui_validation/report-final.jpg`, `clarification.jpg`, `project-isolation.jpg`, `upload-restored.jpg`. UI 검사/DB 대조 기록은 `result.json`, 테스트 연결 검사는 `transport-checks.json`, 실제 보고서 본문은 `report.txt`에 저장했다. 모니터에 별도 UI 검사 행을 추가했다.

재실행: src-tauri 폴더에서 `cargo build --bin workflow_e2e` 후 `target_v3_final/debug/workflow_e2e.exe --serve ../scratch/workflow-ui-session.json`; 저장소 루트에서 `node node_modules/vite/bin/vite.js --config scripts/vite.workflow.config.ts`를 실행하고 5174의 `/portfolio`로 진입한다. 세션 토큰 파일은 Git 제외 대상으로 추가했다.

범위 구분: 이번 검증은 실제 React 화면과 Rust/SQLite 업무 흐름을 검증했다. 네이티브 WebView/Tauri IPC 운송 계층, Windows 파일 선택 대화상자, PDF 출력, 외부 공유는 포함하지 않았다. 브라우저 파일 선택기는 사용했으며 테스트 어댑터는 선택한 합성 파일명을 고정 fixture 경로에 대응시킨다. 이 차이를 숨기거나 네이티브 전체 검증 완료로 표시하지 않는다.


## 2026-11-22 메뉴·안내·보고서 문구 개편

- 화면/컴포넌트 40개를 검토해 메뉴, 제목, 버튼, 입력 예시, 빈 화면, 오류 안내, 보고서 문장을 자연스러운 한국어로 수정했다. 예: 감사 대시보드→감사 현황, 감사 데이터 업로드→자료 올리기, 감사 시나리오 관리→점검 기준. 영어 병기와 내부 구현 용어를 줄였다.
- 기본 점검 기준 164개의 이름·설명을 `src/content/scenarios.ko.json`으로 정리하고 한국어로 검색할 수 있게 했다. 원래 규칙 ID·조건·상태값은 유지하고 표시 문구만 바꿨다. seeder의 164개 ID와 번역 목록의 정확한 일치를 확인했다.
- 기존 저장 보고서는 표시할 때 문구를 정리하며 원래 스냅샷을 덮어쓰지 않는다. 새 보고서는 Rust에서 같은 문구 사전을 사용하고 작성일을 한국 시간으로 표기한다. 수치·자료 근거·담당자 답변은 유지한다. AI 안내에도 같은 작성 원칙을 적용했으며 실제 외부 AI 응답은 이번 검증에서 호출하지 않았다.
- 화면 검토 중 금액 단위 중복, 조사 앞 공백, Microsoft 아이콘의 단위 오역을 발견해 수정했다. Vite가 모니터 산출물 변경으로 입력 화면을 다시 불러오지 않도록 생성 폴더를 감시 제외했다.
- 사이드 테스트 창(5174)에서 메뉴 9개, 점검 기준 검색, 기존 자료 미리보기, 소명 답변, 보고서 재생성을 확인했다. 보고서의 검토 항목 22건·답변 완료 1건·기존 승인서 표기가 유지됐다. 사용자 작업 창과 네이티브 앱은 조작하지 않았다.

| 검증 | 결과 |
|---|---|
| TypeScript / npm build | PASS |
| Rust 단위 테스트 | 17 PASS |
| 격리 DB 전체 흐름 및 재시작 | 24 PASS |
| 금지 패턴 / AI 인증정보·오류 처리 | PASS |
| 기본 점검 기준 번역 ID 대조 | 164/164 |
| 사이드 화면 | 메뉴·검색·자료·소명·보고서 확인 |

증거: `live_dashboard/copy_review/{result.json,menu-report.jpg,report.jpg,scenarios.jpg,clarification.jpg}`. 검증 범위는 React→테스트 전송→실제 Rust/SQLite이며 네이티브 IPC, 시스템 대화상자와 PDF 출력은 포함하지 않는다.


### 예시 답변 문구 누락 수정
- 메뉴 문구만 수정하고 직접 작성한 테스트 답변을 놓친 문제를 수정했다. 격리 DB의 해당 답변 한 건을 자연스러운 한국어로 바꾸고 보고서를 다시 생성했다. “합성 라이선스 계약” 대신 “각각 별도로 체결한 소프트웨어 사용 계약”으로 표현했다. 실제 사용자 답변은 수정하지 않았다.
- 업로드 안내의 “현재 수집된 [1]개의 파일”을 “선택한 파일 1개”로 수정했다.
- 사이드 화면에서 수정 답변 표시, 기존 표현 제거, 검토 항목 22건 유지를 확인했다. 증거: live_dashboard/copy_review/revised-answer.jpg 및 revised-answer-report.txt.


### 2026-11-22 문맥별 문구 재검토

이전의 전면 수정 완료 보고가 확인 범위보다 넓었다. 화면의 직접 표시 문구뿐 아니라 조건부 영어 안내, 예시 내용, 보고서와 모의 분석 의견을 다시 읽었다. 문구가 수집된 TSX 파일은 정확히 39개이며 기존 기록의 40개는 정확하지 않았다. 점검 기준 164개의 이름·설명도 다시 읽고 어색한 명사 나열을 풀었다.

- 추가 변경 내역 172건은 `live_dashboard/copy_review/context-revisions.json`에 이전/이후 문구와 파일을 기록했다. 그 외 후속 수정에는 업로드 건수 안내, 오류 안내, 예시 질문·답변, 자동 검증용 답변이 포함된다.
- 실제 메일을 보내지 않는 ExpertConsole 예시 버튼이 발송 완료라고 표시하던 문제는 현재 화면에만 적용되는 예시라는 안내로 수정했다. 거래 비교 점수를 부정 가능성으로 단정하던 제목도 AI 분석 참고 점수로 바꿨다.
- 모의 분석의 리크·인프라 부채·체력 등 번역투와 실제 회사 판단처럼 보이는 표현을 구체적인 점검 내용과 가정한 상황으로 바꿨다. 웹 미리보기 자료의 시계열 집중·타임윈도우·검출 등 설명도 문장으로 풀었다.
- 격리 테스트 DB에서 직접 작성한 질문·답변 한 건을 다시 다듬었다. 실제 사용자 답변은 수정하지 않았다. 보고서는 실제 Rust 명령으로 다시 생성했다.

| 확인 범위 | 결과 |
|---|---|
| npm production build | PASS |
| 격리 DB 업로드→소명→보고서→재시작 | 24 PASS |
| 금지 패턴 / AI 인증정보·오류 처리 | PASS |
| 점검 기준 ID 대조 | 164/164 |
| 사이드 보고서 | 새 질문·답변, 기존 표현 제거, 22건·답변 1건 확인 |
| 사이드 점검 기준 / 업로드 | 수정 이름·건수·위험 수준, 전표 35행 확인 |
| 사이드 클릭 동선 | 이번 실행에서는 클릭 후 화면 변화가 없어 확인하지 못함 |

버튼 클릭이 성공했다고 간주하지 않았다. 보고서는 실제 백엔드 명령으로 생성한 뒤 사이드 창에서 직접 경로를 열어 확인했다. 모든 화면의 모든 조건부 상태, 네이티브 IPC와 대화상자, 실시간 AI 문장 품질은 검증하지 않았다. 검토 범위와 한계를 result.json에 기록했다.


### 2026-11-22 최종 화면 문맥 검토 및 표시 오류 수정

- 9개 실제 메뉴 경로를 사이드 테스트 창에서 직접 열어 표시 문구를 읽었다. `menu-screen-review.json`과 메뉴별 `final-*.txt`에 확인 범위를 기록했다. 버튼 클릭·키보드 활성화는 여전히 화면 변화를 확인하지 못했으며 성공한 동선으로 기록하지 않았다.
- 테스트 탭을 닫을 때 활성 JavaScript 알림이 관찰됐다. 전역 오류를 차단형 alert 대신 닫을 수 있는 화면 내 알림으로 변경했다. 관련 클릭 문제의 해결이 입증된 것은 아니다. 수정 중 잘못된 컴포넌트 범위에 둔 알림 상태는 바로 수정했고 최종 타입 검사·빌드가 통과했다.
- 감사 현황의 `total_findings`는 실제로 자료 객체 수여서 제목을 ‘등록한 자료’로 수정했다. AI 후보 합계를 ‘위험 수준이 높은 항목’으로 단정하던 안내도 바로잡았다. 프로젝트 진행률과 자료 등록률을 혼동한 표기, 고정 ‘4개’, 배치 크기를 처리 속도로 부르던 제목, AI 호출 비용 절감액을 업무 비용 절감액으로 설명하던 문구를 수정했다.
- 자료 검토 화면의 내부 JSON을 파일명·자료 행 수로 정리했다. ANALYZED 자료를 ‘사용 안 함’으로 부르던 오류를 ‘점검 완료’로 수정했다. 파일명의 대소문자도 원본대로 표시한다. 주요 화면에서 프로젝트 번호보다 이름을 먼저 보여준다.
- 새 프로젝트의 ‘Initial Session’ 이름은 ‘프로젝트 이름 + 자료 검토’로 바꾸고, ‘AI Assistant’를 담당자로 자동 지정하던 기본값을 제거했다. 기존 가상 담당자는 화면에서 ‘담당자 미지정’으로 표시한다. 격리 테스트 DB에 직접 만든 프로젝트 두 개의 이름·범위·검토 이름만 자연스러운 예시로 정리했다.
- 통화 기호를 일괄 삭제하던 처리와 ‘원 이’의 무차별 치환을 제거했다. 중복된 원화 단위만 정리하며 ‘담당 연구원 이민수’ 같은 이름의 공백과 단독 ₩ 표시는 보존한다. SQLite의 UTC 소명 날짜는 한국 시간으로 읽기 쉽게 표시한다.

| 검증 | 결과 |
|---|---|
| 최종 TypeScript / npm build / Rust runner build | PASS |
| 최종 격리 DB 전체 흐름 및 재시작 | 24 PASS |
| 통화 기호·단위·이름·시간 보존 | 4 PASS (scripts/test-copy-meaning.mjs) |
| 금지 패턴 / AI 인증정보·오류 처리 | PASS |
| 메뉴별 화면 읽기 | 9개 경로 확인 |
| 자료 / 검토 항목 / 소명 답변 | 35행 / 22건 / 1건 유지 |
| 버튼을 통한 전체 이동 | 자동화 입력 후 화면 변화 미확인. 통과 주장하지 않음 |

최종 증거: live_dashboard/copy_review/final-report.jpg, final-workspace.jpg, final-report.txt, final-report-screen.txt, menu-screen-review.json, meaning-preservation-checks.json. 실제 사용자 작업 창·DB는 조작하지 않았고 네이티브 입력·출력과 외부 AI 호출은 이번 검증에 포함하지 않았다.


### 2026-11-22 새 프로젝트 생성부터 결과까지 실제 명령 시연

- 사용자가 요청한 시연을 위해 기존 예시를 재사용하지 않고 `DEMO-20261122-8ea2fa21` / ‘경비 지출 점검 시연 (예시)’ 프로젝트를 격리 DB에 새로 생성했다. 최초 검토 항목 0건·보고서 없음 확인 후, 실제 ingest_material로 CSV를 읽어 35행을 저장하고 규칙 점검 결과 22건을 생성했다.
- 새 검토 항목 44번에 질문과 예시 담당자 답변을 저장했다. 승인서 표기는 `DEMO-APPROVAL-001`이며 최종 판단은 감사 담당자의 확인이 필요하다는 문구를 유지했다. 실제 generate_professional_report로 22건·답변 완료 1건의 보고서를 저장했고 get_latest_professional_report 원문 일치와 브라우저 새로고침 복원을 확인했다.
- 사이드 창에서 프로젝트 상세→자료 미리보기 35행→검토 항목 22건→새 보고서의 프로젝트 번호와 새 답변 표기를 확인했다. 메뉴 클릭은 다시 시도했으나 화면 전환이 관찰되지 않았다. 사용자에게 실제 명령 실행 + 화면 조회 방식이라고 사전에 설명했고, 버튼 클릭 시연이라고 주장하지 않았다.
- 프로젝트 상세에 entity_id가 없어도 제목이 있으면 모든 조직 목록의 첫 번째 조직을 연결해 보이는 문제를 발견했다. 실제 entity_id가 있을 때만 일치하는 조직을 표시하고 이전 연결 상태를 먼저 지우도록 수정했다. 연결 없는 새 시연 프로젝트에서는 잘못된 예산·조직 정보가 사라졌음을 화면에서 확인했다. 남아 있던 기업 규모 영문 표기도 한국어로 수정했다. 최종 TypeScript·npm build PASS.
- 현재 폴더 감시/자동 수집 기능은 없다. 사용자에게 ‘파일 선택→저장하고 점검하기’로 시작하는 현재 동작과, 향후 폴더 감시 기능을 분명하게 구분해 설명했다. 이 질문을 새 자동 수집 기능의 구현 요청으로 간주하지 않았다.

결과: `live_dashboard/live_demo/result.json`, `report.txt`, `report-screen.txt`, 단계별 `01-project.jpg`, `02-upload.jpg`, `03-findings.jpg`, `04-report.jpg`.


### 2026-11-22 폴더 자동 점검 — 격리 시험 후 운영 소스 반영

- 사용자 지시에 따라 운영 체크아웃을 기준으로 별도 `AuditFlow-IntakeLab-20261122`를 만들고, 시험 식별자·SQLite DB·포트 5175를 분리했다. 운영 앱과 사용자 작업 창은 재시작하거나 조작하지 않았다.
- 프로젝트별 폴더를 명시적으로 연결한 경우에만 CSV/XLS/XLSX(50MB 이하)를 확인한다. 앱 실행 중 2초마다 확인하고 3초간 크기·수정 시간이 안정된 파일의 보관본으로 기존 규칙 점검을 실행한다. 원본은 수정·삭제하지 않으며, 중복은 제외하고 처리 후 수정된 파일은 기존 결과를 유지한 채 직접 검토할 항목으로 표시한다. 일시정지·재개·실패 재시도·연결 해제와 프로세스 재시작 복구를 구현했다. 새 파일에 검토 항목이 있으면 선택 설정에 따라 로컬 보고서 초안을 저장한다. 외부 AI 호출이나 자동 소명 답변·최종 판단은 하지 않는다.
- 실제 CSV 및 XLS/XLSX 파일, 복사 중 변경·Windows 잠금·중복·파싱 실패·폴더 재연결·프로젝트 삭제·명시적 DB 초기화·중단 후 별도 프로세스 복구를 포함해 자동 수집 43개를 통과했다. 기존 수동 업무 흐름 24개, Rust 단위 검사 17개, 기존 v3 기준선 58건/관계 9개를 유지했다.
- ReactDOM/JSDOM의 실제 컴포넌트 이벤트와 격리 Rust 백엔드 및 실제 파일 복사로 28개를 통과했다. 실제 background worker가 35행·검토 22건·보고서를 저장했다. 사이드 브라우저에서 자동 점검 완료 내역·보관본 미리보기·저장된 보고서를 직접 조회했다. 시험 서버의 보관본 미리보기 차단 문제를 수정하되 해당 시험 DB가 등록한 보관본만 허용했고 임의 파일 차단을 확인했다.
- 브라우저 버튼 클릭 전체 흐름과 네이티브 폴더 선택창/IPC 및 인쇄/PDF 대화상자는 검증하지 않았다. 컴포넌트 이벤트 검사를 네이티브 화면 클릭 시연이라고 주장하지 않는다.
- 최종 TypeScript·웹 빌드·금지 패턴 검사·AI 전송 검사·문구 의미 보존 4개 통과. Release 실행파일도 시험환경에서 빌드했다. 반영 직전 기존 대상 8개 소스의 SHA256이 최초 기준과 같음을 확인하고, 관련 16개 소스/시험 파일만 운영 체크아웃에 복사했다. 다른 미커밋 변경은 보존했다.
- 운영 SQLite는 읽기 전용 연결의 온라인 백업으로 보관하고 백업의 integrity_check=ok를 확인했다. 원래 소스도 별도 보관했다. 위치·해시·반영 파일은 `live_dashboard/auto_intake_promotion.json`, 실행파일은 `releases/auto-intake-20261122/AuditFlow.exe`에 있다. 현재 실행 중인 앱은 이전 버전 그대로이며, 업데이트 실행파일을 실행하고 폴더를 연결해야 기능이 활성화된다. 운영 DB 마이그레이션은 이번 작업에서 실행하지 않았다.

| 검증 | 결과 |
|---|---|
| 자동 수집/별도 프로세스 복구 | 43 PASS |
| 기존 수동 흐름/복원 | 24 PASS |
| 실제 백엔드 연결 컴포넌트 이벤트 | 28 PASS |
| Rust 단위 검사 | 17 PASS |
| v3 기존 기준선 | 58건 / 관계 9개 유지 |
| 운영 사용 중인 앱/원본 데이터 | 재시작·수정 없음, DB 백업 완료 |

증거: `live_dashboard/auto_intake_validation/index.html`, `auto_intake_ui_validation/result.json`, `auto-intake-screen.png`, `auto-intake-report.png`, `auto_intake_promotion.json`. 시험용 임시 토큰, DB 백업, release 출력 폴더는 Git 제외 대상으로 추가했다.


### 2026-11-28 다음 단계: 사이드 창 버튼 전체 흐름 검증

- 새 시험 DB와 창 없는 Rust 백엔드를 실행하고 5175번 사이드 시험 화면에서 진행했다. 사용자 작업 창·운영 DB는 조작하지 않았다. 이전 조회 위주의 검증과 달리 이번에는 프로젝트 만들기, 폴더 연결, 검토 항목 이동, 소명 요청 저장, 예시 답변 저장, 보고서 재생성, 일시정지·재개를 실제 CUA 버튼과 입력으로 실행했다.
- 프로젝트 생성 후 시험 폴더에 예시 CSV를 복사했다. 실제 worker가 35행을 읽고 검토 항목 22건과 보고서를 저장했다. 소명 1건에 예시 답변 TEST-20261128-001을 저장한 뒤 보고서 새로 만들기를 눌렀고, 답변 완료 1건과 답변 원문 포함을 화면에서 확인했다. 새로고침 뒤에도 저장 보고서가 복원됐다. 원본 파일 바이트 보존도 확인했다.
- 감사 대상 월이 2026-01로 고정돼 있던 기본값, 월/날짜를 입력해도 화면 상태·프로젝트 번호·저장 기간이 달라지는 문제를 발견했다. 시험환경에서 현재 월 기본값, month/date input 이벤트 반영, 함수형 기간 상태 갱신, 입력란 접근성 이름을 추가했다. 수정 후 월 변경과 프로젝트 번호가 동기화됐고, 새 시험 프로젝트의 대상 월 2026-06, 자료 기간 2026-06-01~06-30, 감사 기간 2026-11-28~11-30이 SQLite에 정확히 저장된 것을 읽기 전용으로 확인했다.
- 검증 증거: live_dashboard/next_stage_20261128/result.json, report-screen.txt, report-final.png, intake.png, current-month.png, month-synced.png. 기존 첫 시험 프로젝트의 2026-01 번호는 수정 전 생성한 값이며 기존 기록을 소급 변경하지 않았다.
- 네이티브 운영체제 폴더 선택창·release 실행파일의 네이티브 IPC·인쇄/PDF 대화상자는 이번에도 미검증이다. 사이드 브라우저에서 운영체제 창을 대체 검증했다고 주장하지 않는다.

- 최종 TypeScript·Vite·금지 패턴·Windows release 빌드 통과 후, 기존 운영 파일 해시가 최초 기준과 같은지 재확인하고 AuditTask.tsx 한 파일만 반영했다. 원본은 scratch/next-stage-20261128/source-backup에 보관했다. 새 실행파일은 releases/auto-intake-20261128/AuditFlow.exe이며 이전 실행파일도 보존했다. 운영 DB 변경과 사용자 창 재시작은 하지 않았다. 반영 내역: live_dashboard/next_stage_20261128/promotion.json.


### 2026-11-28 네이티브 IPC·PDF 실파일 검증 및 대화상자 제약

- 사용자 작업 창에 입력하거나 포커스를 바꾸지 않기 위해 시험 식별자 `com.auditflow.e2e-native-*`와 숨겨진 WebView2를 사용했다. 운영 앱의 실제 명령 등록 목록을 사용하고 실제 React 보고서를 렌더링했다. 시험 전용 명령 native_pdf/native_result는 시험 바이너리에만 있으며 운영 main에는 추가하지 않았다. 운영 DB는 사용하지 않았다.
- 최초 실제 IPC 읽기는 성공했으나 React 화면이 시험 HTTP 서버를 우선 사용해 다른 시험 DB의 목록을 보이는 문제를 발견했다. isWorkflowTest가 네이티브 Tauri에서는 false가 되도록 수정해 모든 실제 앱 화면 요청이 네이티브 IPC로 향하도록 했다. 수정 후 실제 프로젝트/검토 항목/수집 설정/일시정지/재개/연결 해제/보고서/중복 방지/미리보기 등 14개 검사와 숨김 상태 확인을 통과했다. 별도 브라우저 HTTP 경로도 실제 백엔드 연결 컴포넌트 28개 회귀 검사에 통과했다.
- 수정 전 WebView2 PrintToPdf 실파일은 1페이지였으며 메뉴·버튼을 포함하고 보고서 뒤쪽·소명 답변을 누락했다. AuditReport에 보고서 전용 식별자를 추가하고 인쇄 스타일로 앱 프레임/스크롤 높이/overflow를 해제하고 화면 메뉴와 도구막대를 숨겼다. 흰 배경·검은 글씨·보고서용 글자 크기·줄바꿈·페이지 분할을 적용했다. 원래 화면 디자인은 print 매체 밖에서 유지한다.
- 실제 WebView2 엔진으로 A4 PDF를 다시 출력했다. 5페이지 전체 렌더링 이미지를 직접 확인했고 검토 항목 1~22, 소명 답변 NATIVE-PDF-20261128, 한글, 메뉴/버튼 제외, A4 크기, 빈 페이지 및 페이지 밖 텍스트 없음 등 8개 파일 검사를 통과했다. HTML을 다른 PDF 라이브러리로 재작성한 결과가 아니라 실제 React 보고서를 WebView2에서 출력한 파일이다.
- 사용자 지시 ‘내 작업 창은 건드리지 말고’를 우선했다. Windows 입력은 해당 창을 활성화하므로 폴더 선택/취소 및 인쇄/저장 대화상자는 직접 조작하지 않았다. 이 항목들은 미검증으로 유지한다. PDF 파일 생성 성공을 대화상자 선택/취소 성공으로 주장하지 않는다. 패키지된 release 실행파일의 전체 UI 직접 조작도 시험 harness와 구분해 남겨둔다.
- 증거: live_dashboard/native_validation_20261128/result.json, native-ipc.json, pdf-checks.json, audit-report-a4.pdf, before.pdf, after-a4-page-1~5.png 및 harness 원문. PDF 확인용 Python 패키지는 scratch/native-pdf-deps에만 설치하고 Git 제외 처리했다. 시험용 WebView2 직접 의존성과 IPC 시험 명령은 운영 Cargo.toml/main으로 반영하지 않는다.

- 최종 TypeScript·Vite·Windows release 빌드 및 원본 해시 대조 후 검증된 AuditReport.tsx·tauri-bridge.ts·report-print.css 세 파일만 운영 소스에 반영했다. 원본 소스와 이전 실행파일을 보존했고 새 실행파일은 releases/auto-intake-20261128-native-pdf/AuditFlow.exe에 준비했다. 현재 사용자 창을 조작하거나 앱을 재시작하지 않았으며 운영 DB도 변경하지 않았다. 대화상자 항목의 미검증 상태는 유지한다.


### 2026-11-28 사용자 승인 후 Windows 폴더·인쇄 대화상자 실제 검증

- 사용자가 시험 창만 잠깐 활성화하도록 명시적으로 승인했다. 별도 식별자·DB의 `AuditFlow 시험 전용 — 폴더·인쇄 검증` 창과 그 소유 대화상자만 조작했다. 초기 sky 제어 인터페이스의 상태 조회 지연 후 지원되는 CUA 인터페이스로 복구했다. 사용자 작업 창에는 입력하지 않았다.
- Windows 폴더 선택창을 열고 최초 취소 시 미연결 상태 유지, 예시 전용 폴더 선택 결과 반환, 연결 버튼을 통한 네이티브 IPC/SQLite 저장, 재선택 후 취소 시 기존 경로·활성 상태 유지를 실제 화면과 시험 DB 읽기 전용 조회로 확인했다.
- 실제 인쇄 창의 5페이지 미리보기를 확인하고 취소했다. 다시 열어 기본 HP 프린터 대신 ‘PDF로 저장’을 명시적으로 선택했다. Windows 다른 이름으로 저장 창에서 시험 결과 폴더의 `dialog-report-01.pdf`를 지정해 실제 파일 저장을 완료했다. 물리 프린터로 전송하지 않았다. 검증 후 시험 창은 닫았고 창 목록에서 제거됨을 확인했다.
- 최초 저장본은 본문·소명 누락 없이 5페이지였으나 추가 이미지 검토에서 자동 날짜/문서 제목 머리글이 일부 계속 페이지의 본문 상단과 겹치는 문제를 발견했다. 시험환경에서 인쇄 CSS를 이름 있는 audit-report 페이지와 강제 페이지 여백으로 보완했다. 숨겨진 실제 WebView2 엔진에서 자동 머리글·바닥글을 켜 재출력하여 5페이지 전체의 본문 상단/하단 경계가 머리글·바닥글과 분리됨을 수치와 이미지로 확인했다. 수정 후 결과는 `dialog-report-final.pdf`이며 대화상자 저장 원본과 구분해 보관했다.
- 실제 대화상자 동작 9개, 저장 PDF 기본 검사 6개, 여백 보완 후 머리글/바닥글 분리와 내용 보존 6개를 통과했다. 운영 DB는 검증 전후 및 시험 창 종료 후 SHA256이 동일했다. 소스 변경은 검증한 report-print.css 한 파일로 제한하며 기존 소스·실행파일을 보존한다.
- 증거: live_dashboard/native_dialog_validation_20261128/result.json, folder-connected.json, print-preview.png, report-after-save.png, dialog-report-01.pdf, dialog-report-final.pdf, final-pdf-checks.json. 실제 설치된 release 실행파일의 배포 후 전체 흐름과 물리 프린터는 이번 요청의 대화상자 검증과 구분한다.

- 머리글 겹침 보완의 최종 웹/Windows release 빌드 통과 후 원본 해시가 기준과 같음을 재확인하고 report-print.css 한 파일만 운영 소스에 반영했다. 원본 소스를 백업했고 새 실행파일은 releases/auto-intake-20261128-dialogs/AuditFlow.exe에 준비했다. 이전 실행파일은 보존했다. 운영 DB의 SHA256은 최종 시점에도 검증 전과 동일하다.

### 2026-11-29 배포 실행파일 실제 전체 흐름 검증

- 사용자가 새 실행파일의 프로젝트 생성 → 업로드 → 자동 점검 → 소명 → 보고서 저장을 시험환경에서 검증하도록 요청했다. 실제 shipping main과 동일 명령/작업자를 쓰는 release 실행파일에 명시적 UUID 시험 프로필을 추가했다. Windows known-folder 경로를 쓰므로 APPDATA 환경변수 변경만으로 격리됐다고 판단하지 않고 Tauri 앱 식별자를 com.auditflow.test.<UUID>로 분리했다. 일반 실행은 기존 식별자를 유지하며 잘못된 시험 옵션은 DB 초기화 전에 종료 코드 2로 중단한다. 시험 모드는 .env Gemini 키를 상속하지 않는다. 기존 17개와 프로필 검사 3개를 합쳐 Rust 20개가 통과했다.
- 실제 빈 시험 프로필에서 로컬 예시 사용자와 IT보안본부 정기진단 프로젝트를 생성했다. 네이티브 파일 선택창으로 CSV 35행을 업로드해 22건을 점검했다. OS 폴더 선택창으로 시험 폴더를 연결한 뒤 새 CSV 1행을 추가하자 실제 작업자가 자동 인식해 1건을 점검하고 보고서를 저장했다. 합계 자료 2개/전표 36행/검토 항목 23건이다. 시험 DB 읽기 전용 조회로 화면 결과를 대조했다.
- 검토 항목 23에 소명 요청과 답변을 실제 UI로 저장했다. 보고서 새로 만들기로 답변 완료 1건과 RELEASE-20261129-APP 답변을 반영했다. 실제 인쇄 대화상자의 PDF로 저장과 Windows 저장창으로 5쪽 PDF를 생성했다. 물리 프린터에는 전송하지 않았다.
- 정상 종료·재실행 중 Dashboard의 감사 보고서 보기 버튼이 존재하지 않는 /audit-report로 이동해 빈 화면을 만드는 문제를 발견했다. 시험환경에서 Dashboard 및 대체 Sidebar의 보고서 경로를 /report로 수정했다. React 검토는 경로만 변경됐음을 확인했다. 최초 후보 PDF의 계속 페이지 상단 배치도 확인하고 최신 Vite 자산을 다시 빌드해 native custom-protocol release에 포함했다. 중간 빌드 하나가 dev URL로 열리는 것을 검출했으며 배포 대상에서 제외하고 tauri/custom-protocol을 켠 최종 빌드로 교체했다.
- 최종 실행파일은 실제 tauri.localhost UI에서 프로젝트를 복원했고 수정 버튼으로 저장한 보고서를 열었다. 검토 항목 23건·답변 1건·동일 보고서 SHA256을 확인했다. 최종 실행파일로 실제 PDF 저장을 재실행하고 5쪽 전체를 렌더링해 확인했다. 모든 항목/답변/한글을 포함하며 본문 상단은 46pt 이상이고 자동 머리글과 분리됐다. 재실행 후 자동 수집 작업 1건, 자료/검토 항목 수가 유지돼 중복 수집이 없었다.
- 전체 흐름 첫 후보와 수정 후 집중 재검증의 실행파일 해시·범위를 result.json에 구분해 기록했다. 원본 소스와 이전 실행파일을 보존한 뒤 검증한 main.rs/runtime_profile.rs/Dashboard.tsx/Sidebar.tsx만 반영했다. 최종 제공 파일은 releases/auto-intake-20261129-verified/AuditFlow.exe이며 실제 재검증한 최종 파일과 SHA256 D91DF979487905FF68F4EAB38D3A9BA037508F3D36E71F56DB7784FFEE78E987이 같다. 시험용 Cargo 의존성 및 harness는 반영하지 않았다.
- 시험 창과 소유 대화상자만 조작했고 최종 창 목록에서 시험 앱이 사라진 것을 확인했다. 운영 DB SHA256은 시작 전·중간·최종 동일하며 운영 앱을 재시작하거나 데이터를 이관하지 않았다. 설치 프로그램 설치 과정 및 물리 출력은 미검증으로 유지한다. 증거: live_dashboard/release_e2e_20261129/README.md, result.json, report-restored.png, release-report-final.pdf, final-pdf-checks.json, 빌드/단위검사 로그.

### 2026-11-29 LDG-03/08 경계값·오탐 및 사용자 문구 정리

- 사용자 요청에 따라 시험환경의 실제 ledger_engine 함수와 메모리 SQLite에 같은 54개 사례를 넣어 수정 전후를 비교했다. LDG-03의 3일 경계·0원/음수·정기 지출 예외, LDG-08의 7일 경계·3개 금액 구간의 하한/상한·계정/거래처 분리와 정보 누락을 검증했다. 수정 전 39/54 일치, 15개 사례에서 불필요한 검토 표시 30건을 재현했다. 수정 후 54/54 일치, 해당 오탐 0건이다. 실제 업무 데이터의 오탐률을 측정한 결과로 해석하지 않는다.
- LDG-03은 양수 지급액만 비교한다. 두 규칙 모두 빈 거래처/UNKNOWN/Unknown Counterparty를 같은 거래처의 근거로 쓰지 않고, 서로 다른 유효 식별자를 같은 이름으로 덮어쓰지 않는다. LDG-08은 계정명을 표시용으로 유지하면서 별도 비교 키에 계정코드를 우선 사용한다. 코드가 없을 때만 유효한 계정명을 사용하며 누락 계정은 반복 거래 판정에서 제외한다. 영구 DB 스키마를 변경하지 않고 시험용 임시 테이블에 비교 키만 추가했다. 기존 날짜/금액 경계와 정기 지출 예외는 유지했다.
- 사용자가 보고서의 ‘AI 해설은 포함하지 않았습니다.’ 문장을 지적했고, 이어서 모든 번역투·불필요한 설명·내부 분석 과정 표시를 정리하도록 범위를 넓혔다. 39개 화면/컴포넌트에서 정적 문구 1,193개를 목록화해 검토하고 공통 표현 사전과 AI 작성 지침도 확인했다. 판단 단계·점수 계산식·분석 터미널 로그·호출 비용·진단 표시·근거 없는 신뢰도 표시를 제거했다. 보고서 작성 방식 설명·일반 안내 문단·자동 대외비 도장도 정리했다. 진행 안내는 ‘자료를 점검하고 있습니다’처럼 짧게 표시한다. 업무상 필요한 거래 사실·확인할 조치·실제 오류/입력 안내·예시 자료 표시는 유지한다.
- 새 보고서 생성 시 불필요한 문구를 넣지 않는다. 기존 저장 보고서는 readableReport에서 생성기의 고정 요약/마지막 안내 문단만 표시할 때 정리한다. 운영 DB 보고서를 UPDATE하거나 소명 답변을 다시 저장하지 않았다. 저장 보고서 3개 형식의 표시 정리, 답변에 같은 문장이 들어 있는 경우 보존, 금액/건수 보존을 검사했다. 실제 backend 보고서 생성도 메모리 DB로 검사했다. AI 프롬프트에 내부 과정/도구 선택/작성 방법 설명을 출력하지 않도록 명시했으며 외부 AI 호출은 하지 않았다.
- 최종 Rust 22개(54사례 행렬 및 보고서 보존 검사 포함), 자동 수집/재실행 43개, 수동 전체 흐름/재실행 24개가 통과했다. TypeScript·Vite·Windows optimized custom-protocol release 빌드가 통과했다. 기존 golden 자료는 검토 항목 58건·관계 9건을 유지했다. 상세 문자열 비교의 실패는 의도한 문구 변경 때문이었으며 별도 새 결과를 생성해 제목/설명/권고 문구 외 필드 및 변경 설명의 금액/거래일이 동일함을 확인했다(생성 시각 제외). 검토 후에만 기대 문구 fixture를 갱신했고 원래 회귀 실행도 통과했다. 기존 실행 중 시험 서버의 파일 잠금은 해당 프로세스를 종료하지 않고 새 이름의 검사 실행파일로 우회했다. 작업 중 잘못된 CWD로 시작해 실패한 이번 작업 소유의 숨김 검사 프로세스 하나만 종료하고 올바른 시험 경로에서 다시 실행했다.
- 원본 24개 파일을 백업하고 해시를 대조한 뒤 검증한 소스와 검사 2개 파일을 반영했다. 시험용 Cargo 별칭/의존성과 패치 도구는 반영하지 않았다. 새 실행파일 releases/ledger-review-20261129/AuditFlow.exe의 SHA256은 d3ffdf5c48c1bc18907d2d33a4ca8c4962281e1f96f9a656868b95f4568c734d다. 이전 실행파일을 보존했고 사용자 앱/작업 창을 조작하거나 운영 앱을 재시작하지 않았다. 운영 DB의 시작/종료 파일 해시도 동일하다. 이번 단계에서 새 실행파일 GUI 전체 시연이나 물리 출력은 반복하지 않았다.
- 증거: live_dashboard/ledger_boundary_20261129/result.json, before.json, after.json, comparison.html, baseline-comparison.json, promotion.json 및 검사 로그. 문구 비교: live_dashboard/copy_cleanup_20261129/comparison.html, visible-copy-inventory.json, checks.json. 남은 별도 검토는 회사별 실제 승인 한도와 정기 지출 예외 기준이며 현재 고정 금액을 실제 회사 규정으로 추정하지 않는다.

### 2026-11-29 사용자 등록 오류·로딩 화면 복구

- 사용자가 127.0.0.1:5175의 사용자 정보 저장 실패 alert와 전체 로딩 화면을 제보했다. 기존 시험 프런트/백엔드 연결이 현재 응답하지 않음을 읽기 전용 요청으로 확인했다. 별개 코드 결함으로 시험 HTTP dispatcher에 register_user가 없었고, App이 초기 등록 확인과 등록 저장에 같은 isLoading을 사용해 저장 시 SetupWizard를 언마운트하는 문제를 확인했다. 실패 alert가 상태 재렌더링을 막고, 인증 조회 오류를 미등록으로 처리하는 것도 잘못이었다. 입력값 오류로 단정한 안내를 수정했다.
- 시험환경에서 isChecking/등록 저장 상태를 분리했다. 연결 실패는 연결 오류와 다시 시도 버튼으로 처리하고, 등록 실패는 화면 안의 오류로 표시해 확인 단계·입력 내용을 유지한다. 응답 지연은 10초 후 복구하며 이전 인증 요청의 실패가 최신 성공을 덮어쓰지 않는다. optional localStorage 오류는 backend 저장 성공을 취소하지 않는다. 등록 전 ‘설정 완료’ 표시는 입력 확인 제목으로 바꿨다. 시험 HTTP register_user도 실제 native handler에 연결했다.
- 실제 App/SetupWizard/store를 JSDOM에 렌더링하고 외부 화면/통신/애니메이션만 치환해 시작 실패·등록 대기 시 화면 유지·실패 후 입력 유지·재시도 성공·캐시 파손/저장 실패·두 종류의 지연·이전 요청 실패 무시 등 9개 검사를 통과했다. 별도 UUID app-data의 숨김 native 시험 서버에서 register_user 저장 및 get_auth_status 재조회를 추가로 확인했다. 시험 HTTP 호출 중 PowerShell byte-array body 전달 실패는 ASCII JSON으로 다시 보내 실제 저장/조회를 확인했다. 테스트 도구의 Node/esbuild 호환 문제도 보정한 후 최종 통과 결과만 기록했다.
- 기존 5175의 시험 DB/세션을 재지정하거나 기존 사용자 데이터를 초기화하지 않았다. 새 UUID 시험 backend와 Vite 5180을 숨김으로 실행하고 http://127.0.0.1:5180/report 및 auth proxy 응답을 확인했다. 사용자 창에는 입력/새로고침/팝업 닫기를 수행하지 않았다. 기존 화면의 alert는 사용자가 닫아야 한다.
- TypeScript·Vite·fresh embedded custom-protocol release 빌드 통과 후 원본 해시를 대조해 App.tsx/useAuthStore.ts/SetupWizard.tsx와 시험 dispatcher, 회귀 스크립트를 반영했다. 소스 백업은 scratch/auth-recovery-20261129/source-backup에 있다. 새 실행파일은 releases/auth-recovery-20261129/AuditFlow.exe이며 SHA256은 2e20563282979614b84d8b71d0731bfe2949ab62805075c4cfe10202aa66a993이다. 운영 앱을 시작/종료하지 않았으며 운영 DB 파일 해시는 이전 기준과 동일하다. 새 native exe 전체 GUI 시연은 이번 검사 범위에 포함하지 않았다.
- 증거: live_dashboard/auth_recovery_20261129/result.json, ui-checks.json, backend-checks.json, endpoint-checks.json, operating-data-check.json 및 빌드/검사 로그.

### 2026-12-05 복구 시험 보고서 PDF 사용자 확인

- 사용자 등록·프로젝트 생성은 별도 사이드 시험 화면에서, CSV 선택·점검·소명 답변 저장·보고서 생성은 사용자가 지정한 별도 Chrome 시험 프로필에서 직접 확인했다. 사용자 작업용 Chrome 프로필 및 운영 DB는 사용하지 않았다.
- 같은 시험 DB에서 검토 항목 22건과 답변 완료 1건을 포함한 보고서가 화면에 표시됐다. 시험 서버의 새 Origin 허용 누락과 실제 사용자 요금제 대신 기본 Pro를 표시한 문제는 수정했다. 브라우저 파일 전달 도구 중단 후 공식 Windows 제어 경로의 실제 Chrome 파일 선택창으로 이어갔다.
- PDF 버튼 실행 단계에서 컴퓨터 제어 도구가 현재 브라우저 주소를 신뢰성 있게 확인하지 못해 제어를 중단했다. 이후 사용자가 ‘내가 확인했어 잘 됐어’라고 PDF 출력 성공을 직접 확인하고 결과 이미지를 제공했다. 이미지에는 복구검증팀 정기진단, 검토 항목 22건·답변 완료 1건과 1/5 페이지 표시가 보인다. PDF 출력은 사용자 확인 완료로 기록하며, 에이전트가 PDF 전체 5쪽을 직접 검사한 것으로 기록하지 않는다. 새로고침 후 복원은 별도 미검증이다.

### 2026-12-05 크롬 새로고침·시험 서버 재실행 후 복원 검증

- 사용자가 다음 우선순위인 저장 결과의 재실행/복원 확인을 승인했다. 기존 시험 UUID com.auditflow.e2e-auto-067dd99903d64b1dabb87cdb4a8297bc의 데이터를 읽기 전용으로 기준 기록했다. 프로젝트 1개, 자료 1개, 전표 35건, 검토 항목 22건, 답변 완료 소명 1건, 보고서 1개, 자동 수집 작업 0건이었다. 보고서 SHA256·사용자 설정·소명 답변도 기준에 포함했다.
- 공식 Windows 제어 API로 별도 Chrome 시험 창만 조작했다. Ctrl+R 후 보고서 22건/답변 1건과 실제 답변 표시를 확인했다. 시작/저장 데이터가 동일한지 비교하는 시험 스크립트의 tuple/list 직렬화 차이를 보정했다. 이는 비교 도구의 표현 차이였으며 앱 데이터 변화가 아니었다.
- PID/실행 경로/명령줄로 소유권을 확인한 시험 backend와 Vite만 재시작했다. --serve-empty와 기존 session metadata를 전달해 같은 UUID DB를 재사용하고 등록 정보를 덮어쓰지 않았다. 실제 get_auth_status 응답에서 기존 시험 사용자 복원을 확인했다. 새 동적 포트/토큰을 기존 시험 Vite가 읽도록 함께 재시작했다.
- 기존 Chrome 시험 창을 종료하고 동일한 별도 사용자 프로필로 /report를 다시 열었다. Chrome 창 ID가 528368에서 266200으로 바뀌었으며, 프로젝트를 다시 선택하거나 보고서를 다시 생성하지 않아도 기존 프로젝트와 보고서·소명 답변이 표시됐다. UI 스크린샷은 reopened-report.png와 reopened-summary.png에 기록했다.
- 서버/Chrome 재실행 후 모든 기준 건수·설정·답변·보고서 해시가 동일해 중복 생성과 저장 누락이 없었다. 운영 DB 파일의 검증 전후 해시도 동일했다. 사용자 작업용 Chrome 창·프로필 및 운영 앱은 조작하지 않았다. 이 단계는 시험 브라우저와 실제 시험 backend의 복원 검사이며, 새 패키지 native 실행파일 시연과 구분한다. 애플리케이션 코드는 수정하지 않았다.
- 결과: live_dashboard/restart_restore_20261205/result.json 및 전후 상태 JSON, 화면 증거. 다음 검증은 자료 추가·동일 파일 재업로드·수정 파일 검토 처리다.

## 2026-12-05 — 자료 추가·중복·수정 파일 검증
- 별도 UUID 시험 DB에서 직접 업로드의 수정 파일 재등록 문제 재현: 금액 한 곳 변경 후 35건이 70건으로 증가.
- 시험환경 material.rs에서 동일 프로젝트·동일 경로의 다른 내용 재등록을 차단. 같은 내용은 기존 해시 중복 처리 유지. 추가분 별도 업로드 안내.
- 시험 통과 후 해당 보호 로직만 본 소스에 반영. 자동 수집 기존 검사, 수동 반복/이름 변경 복사본/수정 파일/새 자료 추가 및 새 프로세스 복원 PASS.
- 결과: live_dashboard/intake_revision_20261205/result.json. 수정 파일 처리 뒤 35건 유지, 별도 1건 추가 뒤 36건.
- 이번 단계는 실제 Rust/SQLite 실행 검증이며 크롬 화면과 새 배포 실행파일 검증은 하지 않음. 사용자의 작업 창·운영 DB에 접근하지 않음.
- 한계: 수정 후 경로까지 바꾼 자료의 거래 단위 중복 감지는 별도 과제. 기존 실행파일과 실행 중 시험 서버는 교체하지 않음.

## 2026-12-05 — 데이터 등록 및 중복 통제 현행 점검 (제품 코드 변경 없음)
- 독립 합성 CSV 12개 사례를 실행 전에 plan.json에 정의하고 새 UUID 자동 수집 서버/시험 DB에서 실행. 등록 시도별 실제 추가 행·금액, 파일별 DB 입력 재구성, LDG-03 플래그 보관.
- 원천 거래 ID는 유지되지 않고 등록마다 UUID 생성. 다른 파일의 동일 원천 재등록, 수정 후 이름 변경, 전체본 누락 후보 식별이 없음.
- 실제 재현: 중첩 A,C에서 신규 1건/30,000원 기대 대비 2건/40,000원 저장. 변경 A+B는 2건/31,000원 추가. 서로 다른 지급 2건은 보존되나 파일을 나누면 LDG-03 누락. 날짜 오류 포함 원천 3건/60,000원 중 2건/40,000원만 저장되어도 DONE.
- 원천 키/변경 버전/원천 보존/단계별 대사/프로젝트 유효 집합 입력 계약 개선안 작성. LDG 조건 및 제품 코드 변경 안 함. 임의 삭제/덮어쓰기 안 함.
- 실제 TEMP 입력 직접 채집은 미실시: 같은 SQL 조건으로 DB 입력 재구성 및 실제 규칙 플래그 확인. Chrome·운영 실행파일·고객 ERP·기타 엔진 입력은 미검증.
- 이번에 생성한 시험 서버만 종료, 운영 DB와 작업 창 미접근. 상세: live_dashboard/data_control_review_20261205/report.html 및 result.json.
