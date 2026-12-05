
import { safeInvoke } from "../lib/tauri-bridge";
import { AuditUniverseEntity, AuditPlan, AiRiskAnalysis } from "../types";

export interface ResilienceStressResult {
    year: number;
    resilience_score: number;
    risk_factors: string[];
    cfo_commentary: string;
    metrics: {
        revenue_concentration: number;
        opex_efficiency: number;
        compliance_exposure: number;
    };
}

export interface StrategicRiskScore {
    id: number;
    unit_name: string;
    exposure_score: number;
    priority_level: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    ai_recommendation: string;
}

/**
 * StrategicBridge acts as a centralized interface for all core financial 
 * and strategic audit logic, protecting internal models and providing 
 * clean access for both frontend components and AI agents.
 * 
 * ⚠️ BOUNDARY REMINDER (See docs/constitution/STRATEGIC_BRIDGE_BOUNDARY.md):
 * - MAY evaluate: Abstracted Audit Universe, Strategic Roadmaps, Governance Reporting.
 * - MUST NOT evaluate: Individual transactions, dynamic rule creation, autonomous decision-making.
 */
export const StrategicBridge = {
    /**
     * Executes the 'Resilience Stress Test' simulation for a given period.
     * Evaluates enterprise stability against extreme financial & compliance shocks.
     * Compliant with Manifesto Principle 4: Evaluations, not fortune-telling.
     */
    async simulateResilience(startYear: number = 2026): Promise<ResilienceStressResult[]> {
        console.log(`>>> [StrategicBridge] Initiating Resilience Stress Test starting ${startYear}`);

        const scenarios: ResilienceStressResult[] = [
            {
                year: startYear,
                resilience_score: 85.5,
                risk_factors: ["상위 거래처 3곳에 매출의 80% 집중", "AWS 이용 비용 급증", "유럽 개인정보 보호 규정 점검 대기"],
                metrics: { revenue_concentration: 0.82, opex_efficiency: 0.65, compliance_exposure: 0.45 },
                cfo_commentary: "이 예시에서는 자금 여유를 확보하는 일을 우선합니다. 자산 구매의 필요성과 구매·지급 내역을 확인하는 상황을 가정했습니다."
            },
            {
                year: startYear + 1,
                resilience_score: 72.0,
                risk_factors: ["노후 시스템의 장애 위험", "주요 인력 이탈", "대출 약정 조건을 지키기 어려운 상황"],
                metrics: { revenue_concentration: 0.75, opex_efficiency: 0.58, compliance_exposure: 0.60 },
                cfo_commentary: "이 예시에서는 노후 시스템과 해결하지 못한 규정 위반이 위험을 높이는 상황을 가정했습니다. 시스템 보완과 미완료 조치의 우선순위를 확인합니다."
            },
            {
                year: startYear + 2,
                resilience_score: 91.2,
                risk_factors: ["시장 상황 회복", "규정 준수 체계 개선", "비용 절감"],
                metrics: { revenue_concentration: 0.60, opex_efficiency: 0.88, compliance_exposure: 0.15 },
                cfo_commentary: "이 예시에서는 위험을 줄이고 내부통제를 보완해 대응 여력이 나아진 상황을 가정했습니다. 실제 투자 가능 여부를 판단한 결과는 아닙니다."
            }
        ];

        return new Promise(resolve => setTimeout(() => resolve(scenarios), 800));
    },

    /**
     * Calculates strategic priority scores for the entire Audit Universe.
     * Centralizes the quadrant logic previously scattered across UI components.
     */
    async getStrategicPriorities(entities: AuditUniverseEntity[]): Promise<StrategicRiskScore[]> {
        return entities.map(e => {
            const exposure = e.impact_score * e.likelihood_score;
            let priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';

            if (e.impact_score >= 8 && e.likelihood_score >= 8) priority = 'CRITICAL';
            else if (exposure >= 50) priority = 'HIGH';
            else if (exposure >= 25) priority = 'MEDIUM';

            return {
                id: e.id,
                unit_name: e.unit_name,
                exposure_score: exposure,
                priority_level: priority,
                ai_recommendation: e.ai_analysis?.audit_approach || "Standard monitoring protocol."
            };
        });
    },

    /**
     * Bridge to backend annual report generation.
     */
    async generateExecutiveReport(year: number) {
        return await safeInvoke<any>("generate_annual_report", { year });
    },

    /**
     * Bridge to strategic planning management.
     */
    async getAuditPlans(year: number): Promise<AuditPlan[]> {
        return await safeInvoke<AuditPlan[]>("get_audit_plans", { year });
    },

    async addAuditPlan(plan: Partial<AuditPlan>) {
        return await safeInvoke("add_audit_plan", {
            year: plan.year,
            domain: plan.audit_domain,
            riskScore: plan.risk_score,
            importance: plan.strategic_importance,
            days: plan.resource_days,
            description: plan.description
        });
    }
};
