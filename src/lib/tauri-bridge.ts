import { userError } from './audit-language';
import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { listen as tauriListen, UnlistenFn } from "@tauri-apps/api/event";
import { sendMessageToGemini } from "../services/geminiService";
import {
    AuditIssue,
    AuditProject,
    SystemEvent,
    DashboardSummary,
    AuditUniverseEntity,
    AuditPlan
} from "../types";

/**
 * Robust check if running inside Tauri environment.
 */
export const isTauri = (): boolean => {
    return typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined;
};

// Enabled only by scripts/vite.workflow.config.ts; omitted from production builds.
export const isWorkflowTest = (): boolean => !isTauri() && import.meta.env.DEV && import.meta.env.VITE_WORKFLOW_UI === '1';
export const hasAuditBackend = (): boolean => isTauri() || isWorkflowTest();

/**
 * Standardized error notification handler.
 * In a real app, this could trigger a Toast UI.
 */
const notifyError = (message: string) => {
    console.error(`[App Error] ${message}`);
    // Optional: Trigger a window event that UI components can listen to
    window.dispatchEvent(new CustomEvent('app-error', { detail: message }));
};

/**
 * Safe Invoke wrapper with type safety and error handling.
 */
export const safeInvoke = async <T>(command: string, args?: Record<string, any>): Promise<T> => {
    try {
        if (isWorkflowTest()) {
            const response = await fetch('/__workflow_invoke', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command, args: args || {} }),
            });
            if (!response.ok) throw new Error(`Test backend HTTP ${response.status}`);
            const result = await response.json();
            if (!result.ok) throw new Error(result.error || 'Test backend command failed');
            return result.value as T;
        }
        if (isTauri()) {
            return await tauriInvoke<T>(command, args);
        } else {
            return await mockInvoke<T>(command, args);
        }
    } catch (error: any) {
        const errorMessage = error?.message || String(error);
        console.error(`Backend command failed: ${command}`, error);
        notifyError(userError(errorMessage));

        throw error; // Still throw so the caller knows it failed, but we notified the user
    }
};

/**
 * Mock implementation of backend commands for Web (Vercel) mode.
 */
const mockInvoke = async <T>(command: string, args?: any): Promise<T> => {
    console.warn(`[Web Mode] Falling back to mock for command: ${command}`, args);

    switch (command) {
        case 'ask_ai_assistant': {
            const systemPrompt = "당신은 기업 내부 감사 전문가입니다. 사용자의 질문에 전문적인 지식을 바탕으로 감사인의 관점에서 답변하세요.";
            const contents = [{ role: "user", parts: [{ text: args.message }] }];
            const res = await sendMessageToGemini(contents, systemPrompt, "general-chat", false);
            return (res.response || res.error) as unknown as T;
        }

        case 'generate_professional_report':
            throw new Error('실제 감사 보고서는 AuditFlow 데스크톱 앱에서 생성해 주세요. 웹 미리보기 자료로는 생성할 수 없습니다.');

        case 'get_audit_projects':
        case 'get_projects':
            return [{
                id: "P2026-001",
                title: "제조업 감사 예시",
                status: "Planning",
                progress_pct: 0,
                findings_count: 0,
                start_date: "2026-01-01",
                end_date: "2026-12-31",
                lead_auditor: "예시 담당자",
                risk_score: 0
            }] as unknown as T;

        case 'get_dashboard_summary':
            return {
                total_risks: 3,
                ai_signals: 3,
                critical_coverage: "98.5%",
                open_findings: 3,
                risk_score: 84.5,
                trends: [],
                flux_signals: [
                    {
                        id: "FLUX-001",
                        type: "FLUX_VOLATILITY_SPIKE",
                        description: "[LDG-08] 기타비용(410900)에서 승인 한도에 가까운 299만·495만·985만 원의 거래 6건이 7일 안에 기록됐습니다. 거래 목적과 승인 근거를 확인해 주세요.",
                        score: 0.92,
                        amount: 32660000,
                        account: "410900"
                    },
                    {
                        id: "FLUX-002",
                        type: "FLUX_DUPLICATE_SHORT_WINDOW",
                        description: "[LDG-03] 기타비용(410900)에서 같은 거래처(VEN_DUP_P1/P2/P3)에 같은 금액을 기록한 전표 6건이 3일 안에 반복됐습니다.",
                        score: 0.85,
                        amount: 9450000,
                        account: "410900"
                    },
                    {
                        id: "FLUX-003",
                        type: "FLUX_CONCENTRATION_BREAK",
                        description: "[PR-02] 외주가공비(510200)의 특정 업체 거래 비중은 85.2%, 월별 거래 금액의 변동계수는 1.82입니다. 거래 집중도와 금액이 변한 이유를 확인해 주세요.",
                        score: 0.78,
                        amount: 48000000,
                        account: "510200"
                    }
                ]
            } as unknown as T;

        case 'init_db': return true as unknown as T;
        case 'get_auth_status': {
            const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('auditflow_user') : null;
            if (saved) {
                try {
                    return { is_registered: true, user: JSON.parse(saved) } as unknown as T;
                } catch (e) {}
            }
            return { is_registered: true, user: { name: "예시 사용자", email: "auditor@company.com", company: "예시 회사", tier: "Pro" } } as unknown as T;
        }
        case 'register_user': {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem('auditflow_user', JSON.stringify(args));
            }
            return true as unknown as T;
        }
        case 'get_file_preview': {
            const fp = (args?.filePath || "").toLowerCase();
            if (fp.includes('inventory')) {
                return [
                    ["일자", "품목코드", "품목명", "수량", "단가", "금액", "창고"],
                    ["2026-01-31 10:00:00", "RAW-001", "원자재 A (철강)", "500", "150,000", "75,000,000", "제1창고"],
                    ["2026-02-28 10:00:00", "RAW-001", "원자재 A (철강)", "300", "150,000", "45,000,000", "제1창고"],
                    ["2026-03-31 10:00:00", "RAW-002", "원자재 B (구리)", "200", "300,000", "60,000,000", "제2창고"],
                    ["2026-04-30 10:00:00", "RAW-002", "원자재 B (구리)", "400", "300,000", "120,000,000", "제2창고"],
                    ["2026-05-31 10:00:00", "SUB-001", "부자재 C", "1000", "15,000", "15,000,000", "제3창고"]
                ] as unknown as T;
            } else if (fp.includes('procurement') || fp.includes('po')) {
                return [
                    ["발주일자", "발주번호", "공급업체", "품목", "수량", "총금액", "승인자"],
                    ["2026-06-06 14:00:00", "PO-2026-001", "(주)디어스이엔지", "원자재 쪼개기 구매 1", "50", "2,900,000", "김구매"],
                    ["2026-06-06 14:15:00", "PO-2026-002", "(주)디어스이엔지", "원자재 쪼개기 구매 2", "50", "2,900,000", "김구매"],
                    ["2026-06-06 10:00:00", "PO-2026-003", "(주)한국솔루션", "설비 부품", "10", "4,800,000", "박자재"]
                ] as unknown as T;
            } else if (fp.includes('expense') || fp.includes('card')) {
                return [
                    ["일자", "카드번호", "가맹점", "소유자", "금액", "승인번호"],
                    ["2026-06-01 22:30:00", "9410-****-1234", "강남 유흥업소", "홍길동", "1,200,000", "AP882190"],
                    ["2026-06-02 23:15:00", "9410-****-1234", "호텔 룸서비스", "홍길동", "850,000", "AP882191"],
                    ["2026-06-06 12:00:00", "9410-****-5678", "백화점 상품권", "김철수", "3,000,000", "AP991023"]
                ] as unknown as T;
            } else {
                return [
                    ["일자", "계정코드", "계정명", "거래처", "금액", "적요"],
                    ["2026-06-01 10:00:00", "410900", "기타비용", "VEN_DUP_P1", "1,525,000", "사무용품 대량 구매"],
                    ["2026-06-03 14:00:00", "410900", "기타비용", "VEN_DUP_P1", "1,525,000", "사무용품 대량 구매 분할"],
                    ["2026-06-10 09:00:00", "410900", "기타비용", "VEN_DUP_P2", "2,350,000", "비품 교체"],
                    ["2026-06-11 11:00:00", "410900", "기타비용", "VEN_DUP_P2", "2,350,000", "비품 교체 2"],
                    ["2026-06-15 10:00:00", "410900", "기타비용", "VEN_DUP_P3", "850,000", "소모품 구매"],
                    ["2026-06-01 10:00:00", "410900", "기타비용", "VEN_LIM_P1", "2,990,000", "승인 한도에 가까운 지출 1"],
                    ["2026-06-03 11:00:00", "410900", "기타비용", "VEN_LIM_P1", "2,995,000", "승인 한도에 가까운 지출 2"]
                ] as unknown as T;
            }
        }
        case 'get_multi_year_trial_balance':
            return [
                {
                    account: "410900 기타비용",
                    yearly_totals: { "2024": 12500000, "2025": 14200000, "2026": 28900000 },
                    yoy: { "2024": 0, "2025": 0.136, "2026": 1.035 },
                    max_abs_yoy: 1.035
                },
                {
                    account: "510200 외주가공비",
                    yearly_totals: { "2024": 45000000, "2025": 48000000, "2026": 89000000 },
                    yoy: { "2024": 0, "2025": 0.066, "2026": 0.854 },
                    max_abs_yoy: 0.854
                },
                {
                    account: "802000 복리후생비",
                    yearly_totals: { "2024": 8200000, "2025": 8500000, "2026": 19500000 },
                    yoy: { "2024": 0, "2025": 0.036, "2026": 1.294 },
                    max_abs_yoy: 1.294
                }
            ] as unknown as T;

        case 'get_strategic_deviations':
            return [
                {
                    account_code: "410900",
                    account_name: "기타비용 (LDG-08 한도 쪼개기 후보)",
                    audit_score: 0.85,
                    audit_severity: "CRITICAL",
                    delta_magnitude: 2.45,
                    risk_category_label: "승인 한도에 가까운 반복 거래",
                    statistical_signature: "[LDG-08] 7일 안에 300만·500만 원의 승인 한도에 가까운 거래 6건이 기록됐습니다.",
                    detection_reason: "같은 거래처(VEN_LIM_P1/P2/P3)에 승인 한도에 가까운 금액을 반복 지급했습니다."
                },
                {
                    account_code: "410900",
                    account_name: "기타비용 (LDG-03 단기 중복 전표)",
                    audit_score: 0.72,
                    audit_severity: "HIGH",
                    delta_magnitude: 1.82,
                    risk_category_label: "짧은 기간에 반복된 같은 금액",
                    statistical_signature: "[LDG-03] 같은 거래처에 같은 금액을 기록한 전표 6건이 3일 안에 반복됐습니다.",
                    detection_reason: "거래처 VEN_DUP_P1/P2/P3에 같은 금액이 짧은 기간에 반복 기록됐습니다."
                }
            ] as unknown as T;

        case 'get_risk_summary':
            return {
                items: [
                    {
                        id: 101,
                        source: "AUDIT_ENGINE_V4",
                        observation: "[LDG-08] 300만·500만·1,000만 원의 승인 한도에 가까운 거래 6건을 확인해 주세요.",
                        score: 0.92
                    },
                    {
                        id: 102,
                        source: "AUDIT_ENGINE_V4",
                        observation: "[LDG-03] 같은 거래처의 같은 금액 전표 6건이 3일 안에 반복됐습니다.",
                        score: 0.88
                    }
                ]
            } as unknown as T;

        case 'get_audit_sessions':
            return [
                {
                    session_id: "SESS-2026-001",
                    project_id: args?.projectId || "PRJ-2026-001",
                    name: "2026년 1분기 정기감사 검토",
                    period_start: "2026-01-01",
                    period_end: "2026-06-30",
                    included_object_types: "LEDGER, POLICY, EXPENSE"
                }
            ] as unknown as T;

        case 'get_workbook_details': 
            return [
                { id: "WB-01", name: "2026년 1분기 원장 점검 자료", file_count: 3, row_count: 1420, pii_flagged: 0 },
                { id: "WB-02", name: "구매·법인카드 지출 점검 자료", file_count: 2, row_count: 850, pii_flagged: 0 }
            ] as unknown as T;
        case 'upload_audit_file': return { status: "Success", pii_count: 0 } as unknown as T;
        case 'get_audit_issues':
            return [] as unknown as T;
        case 'get_system_events': 
            return [
                { id: 1, timestamp: "2026-06-06 14:20:00", event_type: "ANALYSIS_RUN", description: "거래 금액과 반복 내역 점검을 마쳤습니다." },
                { id: 2, timestamp: "2026-06-06 14:15:00", event_type: "FILE_INGEST", description: "golden_ledger_sprint8a.csv를 읽었습니다. 개인정보는 발견되지 않았습니다." },
                { id: 3, timestamp: "2026-06-06 14:00:00", event_type: "SESSION_START", description: "프로젝트 P2026-001의 검토를 시작했습니다." }
            ] as unknown as T;
        case 'get_all_scenarios':
            return [
                {
                    id: "PR-01",
                    category: "Procurement",
                    name: "담합 의심 (Bid-rigging)",
                    risk_level: "High",
                    description: "같은 접속 주소나 비슷한 제안서를 사용한 입찰 업체를 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "구매자재팀",
                    detected_date: "2026-06-01 10:00:00",
                    is_ai_generated: false
                },
                {
                    id: "PR-02",
                    category: "Procurement",
                    name: "품의 분할 (Split PO - 전결한도 회피)",
                    risk_level: "High",
                    description: "하나의 계약을 7일 안에 여러 발주로 나눠 승인 한도를 피했는지 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "구매자재팀",
                    detected_date: "2026-06-02 11:30:00",
                    is_ai_generated: true
                },
                {
                    id: "EX-01",
                    category: "Expense/Travel",
                    name: "Spilling Receipt (카드 쪼개기 결제)",
                    risk_level: "High",
                    description: "같은 가맹점에서 15분 안에 나누어 결제했는지 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "재무회계팀",
                    detected_date: "2026-06-03 14:20:00",
                    is_ai_generated: true
                },
                {
                    id: "EX-02",
                    category: "Expense/Travel",
                    name: "Weekend/Night Usage (심야 및 주말 결제)",
                    risk_level: "Medium",
                    description: "밤 10시 이후나 주말·공휴일에 사용한 법인카드의 업무 목적을 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "재무회계팀",
                    detected_date: "2026-06-04 09:15:00",
                    is_ai_generated: false
                },
                {
                    id: "FA-02",
                    category: "Finance/Accounting",
                    name: "Manual Journal Abuse (수기 분개 오남용)",
                    risk_level: "High",
                    description: "업무 시간 밖에 직접 입력한 분개와 근거 자료가 부족한 계정 조정을 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "재무경영팀",
                    detected_date: "2026-06-05 16:40:00",
                    is_ai_generated: true
                },
                {
                    id: "SA-01",
                    category: "Sales/AR",
                    name: "Channel Stuffing (분기말 매출 밀어내기)",
                    risk_level: "High",
                    description: "분기 말 3일에 특정 거래처 매출이 몰렸거나 분기 종료 직후 반품이 늘었는지 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "영업관리팀",
                    detected_date: "2026-06-06 18:00:00",
                    is_ai_generated: false
                },
                {
                    id: "IN-01",
                    category: "Inventory",
                    name: "Shrinkage Peak (재고자산 감모손실 이상)",
                    risk_level: "Medium",
                    description: "특정 물류센터의 재고 손실률이 2.5%를 넘는지, 실사 수량과 장부가 맞는지 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "물류운영팀",
                    detected_date: "2026-06-07 13:10:00",
                    is_ai_generated: false
                },
                {
                    id: "HR-01",
                    category: "HR/Payroll",
                    name: "Ghost Payroll Entry (유령 직원 급여 지급)",
                    risk_level: "Low",
                    description: "퇴사자나 출퇴근 기록이 없는 사람에게 지급한 급여를 확인합니다.",
                    origin_audit_type: "시스템 마스터",
                    origin_department: "인사총무팀",
                    detected_date: "2026-06-08 10:00:00",
                    is_ai_generated: false
                }
            ] as unknown as T;
        case 'create_custom_scenario': return true as unknown as T;
        case 'get_parameter_overrides': return [] as unknown as T;
        case 'get_parameter_override_history': return [] as unknown as T;
        case 'set_parameter_override': return true as unknown as T;
        case 'get_audit_universe': 
            return [
                { id: 1, entity_name: "구매 및 서플라이 체인 프로세스", risk_score: 88, status: "Active", department: "구매자재팀" },
                { id: 2, entity_name: "법인카드 및 임직원 경비 집행", risk_score: 92, status: "Active", department: "재무회계팀" },
                { id: 3, entity_name: "총계정원장 수기분개 및 대차대조표", risk_score: 85, status: "Active", department: "재무경영팀" },
                { id: 4, entity_name: "재고자산 수불 및 창고 실사 통제", risk_score: 74, status: "Active", department: "물류운영팀" }
            ] as unknown as T;
        case 'get_audit_plans': 
            return [
                { id: 1, plan_name: "2026 Q1 구매 및 법인카드 지출 정밀 실사", period: "2026-01-01 ~ 2026-06-30", status: "In Progress", lead_auditor: "홍길동 수석감사인" },
                { id: 2, plan_name: "2026 상반기 재무제표 및 수기분개 특별 점검", period: "2026-04-01 ~ 2026-06-30", status: "Planned", lead_auditor: "김철수 감사위원" }
            ] as unknown as T;

        case 'get_latest_professional_report':
            return null as T;
        case 'create_audit_project':
        case 'ingest_material':
        case 'create_clarification_request':
        case 'submit_clarification_answer':
            throw new Error('자료 저장과 규칙 탐지는 AuditFlow 데스크톱 앱에서 실행해 주세요. 웹 미리보기에서는 지원하지 않습니다.');
        default:
            if (command.startsWith('get_')) return [] as unknown as T;
            return null as unknown as T;
    }
};

/**
 * Safe Listen wrapper for Tauri events.
 */
export const safeListen = async <T>(event: string, handler: (event: any) => void): Promise<UnlistenFn> => {
    try {
        if (isTauri()) {
            return await tauriListen<T>(event, handler);
        } else {
            console.warn(`[Web Mode] Listen called for event: ${event}`);
            return () => { };
        }
    } catch (error) {
        console.error('Event subscription failed:', event, error);
        notifyError('작업 상태를 실시간으로 불러오지 못했습니다. 화면을 다시 열어 주세요.');
        return () => { };
    }
};

