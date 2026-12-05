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
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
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
        <div className="space-y-4">{issues.map(issue => <article key={issue.id} className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="flex justify-between gap-4"><h2 className="font-bold">#{issue.id} {plainAuditText(issue.issue_title)}</h2><span>{riskLabel(issue.severity)} · {statusLabel(issue.status)}</span></div>
            <p className="my-4 whitespace-pre-wrap text-sm text-slate-400">{plainAuditText(issue.description)}</p>
            <button className="rounded-lg bg-blue-600 px-4 py-2" onClick={() => setSelectedIssue(issue)}>소명 확인</button>
        </article>)}</div>
        {selectedIssue && <ClarificationModal key={selectedIssue.id} issueId={selectedIssue.id} issueTitle={plainAuditText(selectedIssue.issue_title)} onClose={() => setSelectedIssue(null)} />}
    </div>;
}
