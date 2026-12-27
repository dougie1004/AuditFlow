import { plainAuditText, riskLabel, statusLabel } from '../lib/audit-language';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../App';
import { safeInvoke, hasAuditBackend } from '../lib/tauri-bridge';
import { ClarificationModal } from '../components/workspace/ClarificationModal';

interface Finding { id: number; issue_title: string; description: string; severity: string; status: string; }

export default function IssueTracker() {
    const { activeProject, activeProjectTitle } = useApp();
    const [issues, setIssues] = useState<Finding[]>([]);
    const [selectedIssue, setSelectedIssue] = useState<Finding | null>(null);
    const [investigationTrace, setInvestigationTrace] = useState<{
        hypotheses: string[];
        evidence_items: Array<{ source: string; summary: string; amount_krw?: number }>;
        recommended_action: string;
        clarification_draft: string;
    } | null>(null);
    const [learningNote, setLearningNote] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleInvestigate = async (issueId: number) => {
        setError(null);
        setInvestigationTrace(null);
        try {
            const trace = await safeInvoke<typeof investigationTrace>('run_autonomous_investigation', { issueId });
            setInvestigationTrace(trace);
        } catch (err) {
            setError(String(err));
        }
    };

    const handleMarkFalsePositive = async (issue: Finding) => {
        setError(null);
        setLearningNote(null);
        try {
            const res = await safeInvoke<{ false_positive_count: number; sensitivity_adjusted: boolean; new_sensitivity: string }>(
                'record_adjudication_and_learn',
                {
                    issueId: Number(issue.id),
                    scenarioId: (issue as unknown as { scenario_id?: string }).scenario_id || 'GENERAL',
                    verdict: 'FalsePositive',
                    rationale: '감사인 오탐 판정',
                }
            );
            setLearningNote(
                res?.sensitivity_adjusted
                    ? `오탐 ${res.false_positive_count}건 누적 — 시나리오 민감도를 '${res.new_sensitivity}'로 자동 조정했습니다.`
                    : `오탐 판정이 기록되었습니다 (누적 ${res?.false_positive_count ?? 1}건).`
            );
        } catch (err) {
            setError(String(err));
        }
    };
    useEffect(() => {
        let cancelled = false;
        setIssues([]); setSelectedIssue(null); setError(null);
        if (!activeProject) { setLoading(false); return; }
        setLoading(true);
        safeInvoke<Finding[]>('get_audit_issues', { projectType: activeProject })
            .then(data => { if (!cancelled) setIssues(data); })
            .catch(err => { if (!cancelled) setError(String(err)); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [activeProject]);
    return <div className="min-h-screen bg-[#0B1221] p-10 text-slate-200">
        <div className="mb-8 flex items-center justify-between gap-4">
            <div><h1 className="text-3xl font-bold">검토 사항과 소명</h1><p className="mt-2 text-slate-400">{activeProjectTitle || activeProject || '프로젝트를 먼저 선택해 주세요.'}</p></div>
            {activeProject && <Link to="/report" className="rounded-xl bg-blue-600 px-5 py-3">감사 보고서</Link>}
        </div>
        {!hasAuditBackend() && <p className="mb-4 text-amber-200">실제 점검 결과와 소명 답변은 데스크톱 앱에서 확인할 수 있습니다.</p>}
        <p className="mb-6 text-sm text-slate-400">검토할 항목을 확인하고 소명 내용을 기록하세요.</p>
        {error && <p role="alert" className="mb-4 text-red-300">불러오지 못했습니다: {error}</p>}
        {loading ? <p role="status">검토할 항목을 불러오고 있습니다.</p> : !error && issues.length === 0 ? <p>아직 검토할 항목이 없습니다. 먼저 자료를 올리고 점검해 주세요.</p> : null}
        {issues.length > 0 && (
            <div className="mt-4 grid gap-3">
                {issues.map(issue => {
                    const isSelected = selectedIssue?.id === issue.id;
                    const label = (issue as unknown as { title?: string }).title || issue.description || `검토 항목 #${issue.id}`;
                    return (
                        <button
                            key={issue.id}
                            type="button"
                            onClick={() => { setSelectedIssue(issue); setInvestigationTrace(null); setLearningNote(null); }}
                            className={`w-full rounded-xl border p-4 text-left transition ${isSelected ? 'border-indigo-500 bg-indigo-950/40' : 'border-slate-800 bg-slate-900/50 hover:border-slate-600'}`}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <span className="font-medium text-white">{label}</span>
                                <span className="text-xs text-slate-400">#{issue.id}</span>
                            </div>
                        </button>
                    );
                })}
            </div>
        )}
        {selectedIssue && (
            <div className="mt-6 rounded-xl border border-slate-700 bg-slate-900/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold text-white">{(selectedIssue as unknown as { title?: string }).title || selectedIssue.description || '검토 항목'}</h2>
                    <div className="flex gap-2">
                        <button type="button" onClick={() => handleInvestigate(Number(selectedIssue.id))} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
                            자율 심층 조사 실행
                        </button>
                        <button type="button" onClick={() => handleMarkFalsePositive(selectedIssue)} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-600">
                            오탐 학습 반영
                        </button>
                    </div>
                </div>
                {learningNote && <p className="mt-3 text-sm text-emerald-300">{learningNote}</p>}
                {investigationTrace && (
                    <div className="mt-4 space-y-3 border-t border-slate-800 pt-4 text-sm">
                        <p className="font-semibold text-indigo-300">권고 조치: {investigationTrace.recommended_action}</p>
                        <div>
                            <p className="font-medium text-slate-300">수립된 감사 가설</p>
                            <ul className="mt-1 list-disc pl-5 text-slate-400">
                                {investigationTrace.hypotheses.map((h, i) => <li key={i}>{h}</li>)}
                            </ul>
                        </div>
                        <pre className="whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-slate-300">{investigationTrace.clarification_draft}</pre>
                    </div>
                )}
            </div>
        )}
        <div className="space-y-4">{issues.map(issue => <article key={issue.id} className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="flex justify-between gap-4"><h2 className="font-bold">#{issue.id} {plainAuditText(issue.issue_title)}</h2><span>{riskLabel(issue.severity)} · {statusLabel(issue.status)}</span></div>
            <p className="my-4 whitespace-pre-wrap text-sm text-slate-400">{plainAuditText(issue.description)}</p>
            <button className="rounded-lg bg-blue-600 px-4 py-2" onClick={() => setSelectedIssue(issue)}>소명 확인</button>
        </article>)}</div>
        {selectedIssue && <ClarificationModal key={selectedIssue.id} issueId={selectedIssue.id} issueTitle={plainAuditText(selectedIssue.issue_title)} onClose={() => setSelectedIssue(null)} />}
    </div>;
}
