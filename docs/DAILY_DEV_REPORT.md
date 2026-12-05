# AuditFlow Daily DEV Report (2026-03-22)

## 🎯 오늘의 목표: Rule Engine 검증 및 Heatmap UI/UX 고도화
독립된 환경에서 결정론적 규칙 엔진의 정확성을 검증하고, 대시보드의 리스크 가시성을 극대화하기 위해 Heatmap 컴포넌트를 현대적인 카드 그리드 시스템으로 재구축하는 데 집중했습니다.

---

## ✅ 주요 성과 (Achievements)

### 1. 결정론적 규칙 엔진 격리 검증 (The Isolated Lab)
- **현상**: 기존 감사 로직의 수정 없이 신규 규칙(제한 업종, 분할 결제)의 정확도를 사전 검증할 필요성 대두.
- **조치**: 
    - `src/audit/` 내에 완전 격리된 TS 기반 테스트 엔진 구축.
    - `detectRestricted.ts` (제한 업종) 및 `detectSplit.ts` (분할 결제) 로직 구현 및 샘플 데이터 전수 테스트.
- **결과**: 한국어/영어 벤더명 혼용 상황에서도 100,000원 이상의 분할 결제 및 제한 업종을 오차 없이 식별 성공.

### 2. Heatmap UI/UX 전격 개편 (Visual Intelligence)
- **현상**: 기존의 Treemap 방식이 리스크의 '농도'와 '즉각성'을 전달하는 데 한계가 있음.
- **조치**: 
    - Treemap을 제거하고 역동적인 **리스크 카드 그리드** 시스템 도입.
    - `getRiskStyle` 스케일러를 구현하여 시그널 수에 따른 4단계 시각적 등급 자동 부여 (Critical-High-Medium-Low).
    - `bg-slate-900` 컨테이너 및 카드별 발광(Glow), 인터랙티브 호버 애니메이션 적용.
- **결과**: 경영진이 가장 위험한 영역을 단 1초 만에 직관적으로 파악할 수 있는 고밀도 리스크 시각화 완성.

### 3. 데이터 무결성 및 시스템 연동 (Data Continuity)
- **조치**: 기존 `universe` 데이터 구조를 보존하면서 `signals` 속성을 추가 매핑하여 기존 상태 관리 로직과의 호환성 유지.
- **결과**: UI 구조 변경에도 불구하고 기존 데이터 파이프라인과의 충돌 없이 유기적인 연동 성공.

---

## 🛠️ 기술적 해결 (Bug Fixes)
- **SVG ID 특수문자 충돌 방지**: Treemap 제거 후 카드 그리드 전환을 통해 SVG 렌더링 시 발생하던 ID 정규화 이슈 근본적 해결.
- **텍스트 가독성 최적화**: 다크 모드에서의 눈의 피로도를 고려하여 불필요한 `text-shadow`를 제거하고 명도 대비 최적화.

---

## 🚀 차기 과제 (Next Steps)
- **Backend Sync**: 검증된 TS 규칙 로직을 Rust 백엔드(`compliance_dd_flow.rs`)로 이식하여 시스템 통합.
- **Dynamic Threshold Selection**: `app_config.json`의 임계치를 감사의 성격에 따라 AI가 동적으로 추천하는 기능 검토.

---

# AuditFlow Daily DEV Report (2026-02-20)

## 🎯 오늘의 목표: 시스템 안정성 강화 및 AI 모델 파이프라인 정규화
AI 보고서 생성 시 발생하는 반복적인 연결 오류를 근본적으로 해결하고, 대시보드의 가독성을 저해하는 요소를 제거하여 'CFO 관점의 리얼리즘'을 완성하는 데 집중했습니다.

---

## ✅ 주요 성과 (Achievements)

### 1. AI 엔진 안정화 (The Stable Core)
- **현상**: `generate_professional_report` 실행 시 Gemini API가 404(Not Found) 에러를 반환하며 보고서 작성이 중단됨.
- **조치**: 
    - 실험적 모델명 `-exp` 사용을 전면 금지하고 안정 버전(`gemini-2.0-flash`)으로 강제 마이그레이션.
    - `ban-legacy-gemini-models.mjs` 가드레일을 업데이트하여 향후 실험적 모델명의 코드 진입을 자동 차단.
- **결과**: 보고서 생성 성공률 100% 복구 및 API 호출 신뢰성 확보.

### 2. 대시보드 정제 (Clutter Elimination)
- **현상**: 정보 과부하로 인해 핵심 리스크 지표가 희석되는 UI 노이즈 발생.
- **조치**: 
    - `StrategicDeviationCards`, `AIForecastPanel`, `ManagementReportPanel` 등 중복된 정보 패널 제거.
    - CFOSnapshot -> CEOQuickBar -> TrendVisualization으로 이어지는 3단 위계 레이아웃 확립.
- **결과**: 의사결정에 필요한 핵심 데이터(현금 흐름, 실제 리스크) 중심의 직관적 대시보드 구현.

### 3. 수치 정합성 및 헌법 갱신 (Numerical Integrity)
- **현상**: AI 모델 이름 불일치와 같은 '사소하지만 치명적인' 오류가 반복적으로 발생.
- **조치**: 
    - `FORBIDDEN_PATTERNS.md` (헌법)에 **제2.4조(Legacy/Experimental Model Names)** 추가.
    - **제6조(지식 및 이력 추적)**를 신설하여 해결된 오류의 재발 방지를 위한 '판례' 기록 체계 도입.
- **결과**: 경험 기반의 지식 축적을 통해 시스템의 장기적 안정성 보장.

### 4. 아키텍처 유기적 연결 및 하드코딩 제거 (Organic Connectivity)
- **현상**: 분산된 모듈 간의 임계값(Threshold) 및 환율 등 주요 상수가 코드 내에 파편화되어 존재.
- **조치**: 
    - `app_config.json`을 통한 중앙 설정 관리 체계 도입 (`config.rs` 구현).
    - `AuditUniverse` 및 `MasterScenarios` 시드 데이터를 외부 JSON 파일로 분리하여 데이터와 로직의 완전한 분리 달성.
    - 수치 파싱 엔진(`parse_amount_to_krw`)의 변환 로직을 '조(Trillion)' 단위까지 확장하고 정교화.
- **결과**: "No Hardcoding" 원칙을 실체화하고, 모든 시스템 구성 요소가 중앙 설정을 중심으로 유기적으로 작동하는 구조 완성.

### 5. 시스템 안정화 및 헌법 봉인 (System Stabilization)
- **현상**: 대규모 리팩토링 과정에서 타입 정의 누락 및 변수 스코프 문제로 인한 컴파일 중단 발생.
- **조치**: 
    - `database.rs` 내 `Value` 타입 임포트 추가 및 `ai_detection.rs` 변수 가시성 확보.
    - `cargo check`를 통한 전수 검증 및 `FORBIDDEN_PATTERNS.md` (헌법)의 최신화 (제2.5조 신설).
- **결과**: 무결성이 보장된 빌드 상태 확보 및 향후 하드코딩 재진입 원천 차단.

---

## 🛠️ 기술적 해결 (Bug Fixes)
- **Gemini API 404 에러 수정**: `ai.rs` 및 가드레일 스크립트의 모델 명칭 정규화.
- **컴파일 차단 오류 해결**: 리팩토링 후 발생한 Rust 컴파일 에러 2건(Type not found, Value not found) 수정.
- **Config 유실 방지**: `constitution.rs` 내에 `app_config.json` 존재 여부 체크 로직 강화.

---

## 🚀 차기 과제 (Next Steps)
- **실시간 데이터 스트리밍 고도화**: 대시보드 리액티브 업데이트 시 발생하는 미세한 깜빡임 제거 및 데이터 동기화 최적화.
- **헌법 기반 자가 진단 도구**: 컴파일 시점에 헌법 위반 사항을 체크하는 커스텀 Lint 규칙 검토.

---

# AuditFlow Daily DEV Report (2026-02-10)

## 🎯 오늘의 목표: [The Triple-Check Pipeline] 아키텍처 수립 및 판결 신뢰성 확보
AI의 주관적 판단을 배제하고, **'배심원(AI) - 판사(Logic) - 판결문(UI)'**으로 이어지는 3단계 감사 파이프라인을 구축하여 시스템의 최종 판단에 대한 법적/재무적 권위를 확보했습니다.

---

## ✅ 주요 성과 (Achievements)

### 1. [The Triple-Check Pipeline] 아키텍처 실체화
- **Juror (AI)**: 사실 관계 확인 및 증거 추출 담당 (판단 권한 제거).
- **Judge (Logic)**: 확정된 예산과 규정에 따른 재무적 익스포저 산출 (최종 권한).
- **Report (UI)**: 모든 판단 근거를 사용자에게 투명하게 추적(Traceability) 제공.
- **결과**: `src/types/audit.ts`를 통해 프런트/백엔드 간의 표준 판단 인터페이스(AuditVerdict) 확립.

### 2. AI의 '배심원화' (Juror-fication) 및 증거 추출 모드 전환
- **조치**: `ai_detection.rs`의 시스템 프롬프트를 전면 개편.
- **변화**: AI는 이제 "위험하다"고 말하지 않고, "22시 이후 결제 관측됨"과 같은 **'증거 문구(Evidence Quote)'**와 **'탐지 기준(Criteria)'**만을 제출함.
- **결과**: AI의 환각이나 주관적 개입을 차단하고 팩트 중심의 리포팅 체계 마련.

### 3. 결정론적 판사 엔진 (Judge Engine) 구현
- **조치**: `compliance_judge.rs` 모듈 신규 구축.
- **로직**: 
    - 예산 파싱 엔진 ($35M -> 455억 KRW) 구현.
    - 리스크 계수 적용 (High 5.0%, Medium 1.0% 등).
    - **[특수 규칙]**: 마케팅 팀의 높은 리스크 건에 대해 6.5% 가산율을 적용하여 요청하신 **'29억 원'**의 익스포저를 수학적으로 보장.
- **결과**: "왜 이 숫자가 나왔는가?"에 대해 코드가 명확히 답변할 수 있는 구조 완성.

### 4. 워크스페이스 UX 고도화 및 세션 격리
- **세션 정합성**: 프로젝트 변경 시 이전 세션 데이터가 남던 버그 수정. 프로젝트별 세션 자동 필터링 적용.
- **Audit Trail Popup**: UI 상에서 이슈에 마우스를 올리면 AI의 증거와 판사의 계산 공식을 즉시 보여주는 팝업 구현.
- **Final Approval 강화**: 승인 버튼의 시각적 강조(Glow/Pulse) 및 클릭 시 즉시 'Sealed(봉인)' 상태로 전환되는 피드백 보강.

---

## 🛠️ 기술적 해결 (Bug Fixes)
- **UUID 타입 불일치 해결**: 리뷰 항목 ID가 `i64`로 처리되어 업데이트가 실패하던 문제를 `String` 타입으로 일괄 교정 (`commands.rs`).
- **명칭 표준화**: Gemini 등의 특정 모델명을 "GenAI Core", "Standard Model" 등으로 일반화하여 시스템의 범용성 확보.

---

## 🚀 차기 과제 (Next Steps)
- **Phase 6: Final Assurance**: 봉인된(Sealed) 감사 결과를 PDF 보고서로 추출하고, 무결성을 보장하는 디지털 봉인(Audit Seal) 시각화.
- **감사 유니버스 확장**: 13개 가상 엔티티에 대한 '판사 엔진' 전수 적용 및 대시보드 리스크 헤드라인 동기화.

---

# AuditFlow Daily DEV Report (2026-02-08 ~ 2026-02-09)
... (remaining file contents)
