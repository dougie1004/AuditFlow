import { riskLabel, plainAuditText, statusLabel, categoryLabel } from '../lib/audit-language';
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { safeInvoke } from "../lib/tauri-bridge";
import {
    Upload, Zap, Loader2,
    FileText, EyeOff, CheckCircle2, XCircle,
    BrainCircuit, BarChart3, Database, Lock, MoveRight,
    ShieldAlert, ShieldCheck, Search, ChevronDown, Terminal,
    Layers, ClipboardList, Clock, Plus, Activity
} from 'lucide-react';
import { useApp } from '../App';
import { useAudit } from '../context/AuditContext';
import { AuditSession, ReviewItem } from '../types';
import FinancialTrendPanel from '../components/workspace/FinancialTrendPanel';

function describeRegisteredFile(obj: any): { name: string; detail: string } {
    try {
        const fields = JSON.parse(obj.extracted_fields || '{}');
        const name = typeof fields.file_name === 'string' ? fields.file_name : `자료 번호: ${obj.id}`;
        const lines: string[] = [];
        if (typeof fields.row_count === 'number') lines.push(`자료 행 수: ${fields.row_count.toLocaleString()}행`);
        for (const key of ['description', 'text', 'content']) {
            if (typeof fields[key] === 'string' && fields[key].trim()) lines.push(plainAuditText(fields[key]));
        }
        return { name, detail: lines.join('\n') || '자료를 등록했습니다. 검토할 내용은 원본 자료에서 확인해 주세요.' };
    } catch {
        return { name: `자료 번호: ${obj.id}`, detail: plainAuditText(obj.extracted_fields || '표시할 내용이 없습니다.') };
    }
}

export default function AuditWorkspace() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { activeProject, setActiveProject } = useApp();
    const { state, setState } = useAudit();

    const { activeTab, role, currentSessionId } = state.workspaceState;

    const [projects, setProjects] = useState<any[]>([]);
    const refreshVersion = useRef(0);
    const [auditObjects, setAuditObjects] = useState<any[]>([]);
    const [relationCandidates, setRelationCandidates] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [sessions, setSessions] = useState<AuditSession[]>([]);
    const [reviewQueue, setReviewQueue] = useState<ReviewItem[]>([]);
    const [structuralInsights, setStructuralInsights] = useState<any[]>([]);
    const [expandedInsight, setExpandedInsight] = useState<string | null>(null);
    const [deepDiveResult, setDeepDiveResult] = useState<any | null>(null);
    const [isDeepDiveLoading, setIsDeepDiveLoading] = useState(false);

    const location = useLocation();

    // Helper to update workspace state
    const setWorkspaceState = (patch: Partial<typeof state.workspaceState>) => {
        setState(prev => ({
            ...prev,
            workspaceState: { ...prev.workspaceState, ...patch }
        }));
    };

    useEffect(() => {
        const routeState = location.state as any;
        if (routeState?.metric === "Pending Reviews") {
            setWorkspaceState({ activeTab: 'queue' });
        }
    }, [location]);

    useEffect(() => {
        safeInvoke("get_audit_projects").then((res: any) => {
            setProjects(res);
            if (id) {
                setActiveProject(id);
            }
        });
    }, [id, setActiveProject]);

    useEffect(() => {
        setAuditObjects([]); setRelationCandidates([]); setStructuralInsights([]); setReviewQueue([]); setSessions([]);
        refreshAllData();
        return () => { refreshVersion.current++; };
    }, [id, activeProject]);

    const refreshAllData = () => {
        const version = ++refreshVersion.current;
        setIsLoading(true);
        const fetchContext = activeProject || null;

        Promise.all([
            safeInvoke("get_audit_objects", { projectId: fetchContext }),
            safeInvoke("get_relation_candidates", { projectId: fetchContext }),
            safeInvoke("get_audit_sessions", { projectId: fetchContext }),
            fetchContext ? Promise.resolve({ items: [] }) : safeInvoke("get_risk_summary", {}),
            fetchContext ? Promise.resolve([]) : safeInvoke("get_strategic_deviations", {})
        ]).then(([objs, candidates, sess, riskData, structuralData]: [any, any, any, any, any]) => {
            if (version !== refreshVersion.current) return;
            setAuditObjects(objs || []);
            setStructuralInsights(structuralData || []);
            setSessions(sess);

            // 1. Map GPT/LLM Risks
            const newRisks = (riskData?.items || []).map((r: any) => {
                let parsedMeta = {};
                try { parsedMeta = JSON.parse(r.metadata || '{}'); } catch (e) { }
                return {
                    from_object_id: r.source || "AI_JUROR",
                    to_object_id: "RISK_FOUND",
                    reason_codes: r.observation,
                    confidence: (r.score || 0) >= 0.8 ? 'exact' : 'high',
                    original_id: r.id,
                    meta: parsedMeta,
                    type: 'LLM'
                };
            });

            // 2. Map Structural (Deterministic AI) Risks
            const structuralRisks = (structuralData || [])
                .filter((s: any) => s.audit_score > 0.15) // WATCH threshold
                .map((s: any) => ({
                    from_object_id: "ENGINE_CORE",
                    to_object_id: s.account_name || s.account_code,
                    reason_codes: s.detection_reason,
                    confidence: s.audit_severity === "CRITICAL" ? "exact" : "high",
                    original_id: null, // Virtual ID
                    meta: {
                        is_structural: true,
                        score: s.audit_score,
                        status: s.audit_severity,
                        vol: s.delta_magnitude,
                        category: s.risk_category_label,
                        l1_signal: s.statistical_signature
                    },
                    type: 'STRUCTURAL'
                }));

            setRelationCandidates([...structuralRisks, ...newRisks, ...candidates]);

            if (activeProject) {
                const relevantSession = sess.find((s: any) => s.project_id === activeProject);
                if (relevantSession) {
                    setWorkspaceState({ currentSessionId: relevantSession.id });
                } else if (activeProject !== "_ALL_") {
                    console.log("No session found for project, auto-creating...");
                    safeInvoke("create_audit_session", {
                        projectId: activeProject,
                        name: "기본 검토",
                        periodStart: "2026-01-01",
                        periodEnd: "2026-12-31",
                        includedObjectTypes: "ALL"
                    }).then((newSessId: any) => {
                        setWorkspaceState({ currentSessionId: newSessId });
                        safeInvoke("get_audit_sessions", { projectId: activeProject }).then((updatedSess: any) => setSessions(updatedSess));
                    });
                }
            } else {
                if (sess.length > 0 && !currentSessionId) {
                    setWorkspaceState({ currentSessionId: sess[0].id });
                }
            }
            setIsLoading(false);
        }).catch(err => {
            if (version !== refreshVersion.current) return;
            console.error(err);
            setIsLoading(false);
        });
    };

    const handleDeepDive = (item: ReviewItem) => {
        setIsDeepDiveLoading(true);
        // We need the numeric ID of the audit_issue.
        // Assuming original_id or similar is passed. 
        // For simplicity, we'll try to find it via get_audit_issues if not direct.
        // In this mock context, we'll use a numeric seed from the string ID if necessary.
        const numericId = parseInt(item.id.replace('task-', '')) || 1; 

        safeInvoke("get_ai_fraud_deep_dive", { issueId: numericId })
            .then((res: any) => {
                setDeepDiveResult(res);
                setIsDeepDiveLoading(false);
            })
            .catch(err => {
                console.error(err);
                setIsDeepDiveLoading(false);
            });
    };

    const fetchStructuralInsights = () => {
        if (activeProject) { setStructuralInsights([]); return; }
        setIsLoading(true);
        safeInvoke("get_strategic_deviations", {}).then((res: any) => {
            setStructuralInsights(res || []);
            setIsLoading(false);
        }).catch(() => setIsLoading(false));
    };

    useEffect(() => {
        let cancelled = false;
        setReviewQueue([]);
        if (currentSessionId) {
            safeInvoke("get_review_queue", { sessionId: currentSessionId }).then((res: any) => {
                if (!cancelled) setReviewQueue(res);
            }).catch(console.error);
        }
        return () => { cancelled = true; };
    }, [currentSessionId]);

    const handleCreateSession = () => {
        const name = prompt("검토 이름을 입력해 주세요. 예: 2026년 1분기 경비 검토");
        if (!name || !activeProject) return;

        safeInvoke("create_audit_session", {
            projectId: activeProject,
            name,
            periodStart: "2026-01-01",
            periodEnd: "2026-03-31",
            includedObjectTypes: "LEDGER,POLICY,EMAIL"
        }).then((sessId: any) => {
            setWorkspaceState({ currentSessionId: sessId, activeTab: 'queue' });
            safeInvoke("get_audit_sessions", { projectId: activeProject }).then((sess: any) => setSessions(sess));
        });
    };

    const handlePromoteToReview = (signalId: string) => {
        if (!currentSessionId) {
            alert("진행 중인 검토가 없습니다. 먼저 검토를 시작해 주세요.");
            return;
        }

        safeInvoke("promote_risk_v2", { sessionId: currentSessionId, signalId: signalId })
            .then(() => {
                alert("검토 목록에 추가했습니다.");
                if (activeProject) {
                    Promise.all([
                        safeInvoke("get_risk_summary", {}),
                        safeInvoke("get_review_queue", { sessionId: currentSessionId }),
                        safeInvoke("get_relation_candidates", { projectId: activeProject })
                    ]).then(([riskData, queue, candidates]: [any, any, any]) => {
                        const newRisks = (riskData?.items || []).map((r: any) => ({
                            from_object_id: r.source || "AI_ENGINE",
                            to_object_id: "RISK_FOUND",
                            reason_codes: r.observation,
                            confidence: (r.score || 0) >= 0.8 ? 'exact' : 'high',
                            original_id: r.id
                        }));
                        setRelationCandidates([...newRisks, ...candidates]);
                        setReviewQueue(queue);
                    });
                }
            })
            .catch((err: any) => alert("등록하지 못했습니다: " + err));
    };

    const handleUpdateStatus = (itemId: string, status: 'CONFIRMED' | 'ESCALATED' | 'DEFERRED' | 'DISMISSED') => {
        safeInvoke("update_status_v2", { itemId, status, note: "Updated status in Workspace" }).then(() => {
            setReviewQueue(prev => prev.map(item => item.id === itemId ? { ...item, status } : item));
        });
    };

    const handleResolveEscalation = (itemId: string, status: 'CONFIRMED' | 'DISMISSED' | 'SEALED') => {
        // If SEALED, we map it to CONFIRMED for backend but add a special note or handle local state to hide it
        const effectiveStatus = status === 'SEALED' ? 'CONFIRMED' : status;

        // For SEALED, we auto-generate the note to speed up workflow
        const note = status === 'SEALED'
            ? "Final Approval Granted. Sealed by Reviewer."
            : prompt("검토 결과와 판단 근거를 적어 주세요.");

        if (!note) return;

        safeInvoke("resolve_escalation", { itemId, status: effectiveStatus, finalNote: note }).then(() => {
            setReviewQueue(prev => prev.map(item => item.id === itemId ? {
                ...item,
                status: effectiveStatus,
                // If sealed, we artificially add a flag or just rely on the note/status combination. 
                // Ideally, we update the local state to reflect 'SEALED' behavior visually immediately.
                reviewer_final_note: note
            } : item));
        });
    };

    const handleAcknowledgeReport = () => {
        if (!currentSessionId) return;
        const name = prompt("보고서를 최종 승인할 검토 책임자의 이름을 입력해 주세요.");
        if (!name) return;
        safeInvoke("acknowledge_session_report", { sessionId: currentSessionId, reviewerName: name }).then(() => {
            alert("보고서를 승인하고 승인 기록을 저장했습니다.");
            safeInvoke("get_audit_sessions", { projectId: activeProject }).then((sess: any) => setSessions(sess));
        });
    };

    const handleCloseSession = () => {
        if (!currentSessionId) return;
        safeInvoke("close_audit_session", { sessionId: currentSessionId })
            .then(() => {
                alert("검토를 마쳤습니다.");
                // Refresh sessions
                safeInvoke("get_audit_sessions", { projectId: activeProject }).then((sess: any) => setSessions(sess));
            })
            .catch((err) => {
                alert(err);
            });
    };

    const currentSession = sessions.find(s => s.id === currentSessionId);


    return (
        <div className="min-h-screen bg-[#020617] text-slate-300 font-sans p-8 lg:px-12">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start mb-12 gap-8">
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <h1 className="text-3xl font-black text-white tracking-tight italic uppercase">자료 검토</h1>
                        {currentSession?.status === 'CLOSED' && (
                            <span className="bg-slate-800 text-slate-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/5 flex items-center gap-2">
                                <Lock size={12} /> 감사 종료
                            </span>
                        )}
                        {currentSession?.reviewer_ack && (
                            <span className="bg-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/30 flex items-center gap-2 animate-pulse">
                                <ShieldCheck size={12} />  최종 승인 완료
                            </span>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center">
                        <div className="relative group">
                            <select
                                value={activeProject || ""}
                                onChange={(e) => setActiveProject(e.target.value || null)}
                                className="appearance-none bg-slate-900/80 border border-white/10 text-white font-black text-xs py-3 px-6 pr-12 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/20 w-80 shadow-2xl transition-all cursor:pointer hover:border-blue-500/30 font-mono"
                            >
                                <option value="" className="font-bold text-emerald-400">전체 프로젝트</option>
                                <option value="" disabled>──────────────────────────</option>
                                {projects.map(p => (
                                    <option key={p.id} value={p.id}>{p.id} - {p.title}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none group-hover:text-blue-500 transition-colors" size={16} />
                        </div>

                        <div className="flex items-center gap-6">
                            <div className="flex items-center gap-3 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl group relative cursor-help">
                                <ShieldCheck size={16} className="text-emerald-500 animate-pulse" />
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest leading-none">개인정보 보호</span>
                                    <span className="text-[8px] font-bold text-emerald-600 uppercase tracking-tighter">개인정보 처리 안내</span>
                                </div>
                                <div className="absolute top-full right-0 mt-3 hidden group-hover:block z-50">
                                    <div className="bg-slate-900 border border-emerald-500/30 p-4 rounded-2xl shadow-2xl w-64">
                                        <p className="text-[11px] font-black text-emerald-500 uppercase tracking-widest mb-2">개인정보 처리 안내</p>
                                        <p className="text-[10px] text-slate-300 leading-relaxed">
                                            
                                            AI 분석을 요청하기 전에 이름, 연락처, 계좌번호 등 개인정보가 가려졌는지 확인해 주세요.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={refreshAllData}
                                className={`p-4 bg-slate-900 border border-white/5 rounded-3xl text-slate-400 hover:text-white hover:border-white/20 transition-all ${isLoading ? 'animate-spin' : ''}`}
                            >
                                <Zap size={20} />
                            </button>
                        </div>

                        <div className="flex bg-black/40 p-1 rounded-2xl border border-white/5">
                            <button
                                onClick={() => setWorkspaceState({ role: 'Auditor' })}
                                className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${role === 'Auditor' ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'text-slate-500 hover:text-white'}`}
                            >
                                
                                감사 담당자
                            </button>
                            <button
                                onClick={() => setWorkspaceState({ role: 'Reviewer' })}
                                className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${role === 'Reviewer' ? 'bg-rose-600 text-white shadow-lg shadow-rose-900/40' : 'text-slate-500 hover:text-white'}`}
                            >
                                
                                검토 책임자
                            </button>
                        </div>

                        <div className="flex items-center gap-3 bg-white/5 p-1 rounded-2xl border border-white/5">
                            <button
                                onClick={() => setWorkspaceState({ activeTab: 'explorer' })}
                                className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'explorer' ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'text-slate-500 hover:text-white'}`}
                            >
                                <Zap size={14} />  등록한 자료
                            </button>
                            <button
                                onClick={() => setWorkspaceState({ activeTab: 'queue' })}
                                className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === 'queue' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40' : 'text-slate-500 hover:text-white'}`}
                            >
                                <ClipboardList size={14} /> {currentSession?.status === 'CLOSED' ? '감사 결과 보고서' : (role === 'Reviewer' ? "항목 최종 승인" : "검토 목록")}
                                {reviewQueue.filter(i => i.status === 'PENDING').length > 0 && (
                                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="bg-slate-900/50 border border-white/5 rounded-3xl p-6 flex flex-col gap-4 w-full md:w-auto min-w-[320px]">
                    <div className="flex justify-between items-center">
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">진행 중인 검토</p>
                        <div className="flex gap-4">
                            {currentSession?.status === 'OPEN' && (
                                <button onClick={handleCloseSession} className="text-emerald-500 hover:text-emerald-400 text-[10px] font-black uppercase tracking-widest">
                                    
                                    검토 마치기
                                </button>
                            )}
                            <button onClick={handleCreateSession} className="text-blue-400 hover:text-blue-300 transition-colors">
                                <Plus size={16} />
                            </button>
                        </div>
                    </div>
                    <div className="relative">
                        <select
                            value={currentSessionId || ""}
                            onChange={(e) => {
                                setWorkspaceState({ currentSessionId: e.target.value, activeTab: 'queue' });
                            }}
                            className="appearance-none bg-black/40 border border-white/5 text-slate-200 font-bold text-sm py-3 px-4 pr-10 rounded-xl outline-none w-full cursor-pointer hover:bg-black/60 transition-all font-mono"
                        >
                            <option value="" disabled>진행 중인 검토가 없습니다.</option>
                            {sessions.map(s => (
                                <option key={s.id} value={s.id}>{s.status === 'CLOSED' ? "🔒" : "🔓"} {s.name}</option>
                            ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" size={14} />
                    </div>
                    {currentSession && (
                        <div className="flex items-center gap-4 text-[9px] font-black text-slate-500 uppercase tracking-widest">
                            <div className="flex items-center gap-1.5"><Clock size={12} /> {currentSession.period_start} ~ {currentSession.period_end}</div>
                            <div className="flex items-center gap-1.5"><Database size={12} /> {currentSession.included_object_types}</div>
                        </div>
                    )}
                </div>
            </div>

            <div className="max-w-7xl mx-auto">
                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-32 space-y-4 opacity-50">
                        <Loader2 className="animate-spin text-blue-500" size={48} />
                        <p className="text-xs font-black uppercase tracking-[0.3em]">자료를 불러오고 있습니다.</p>
                    </div>
                ) : (
                    activeTab === 'explorer' ? (
                        <div className="grid grid-cols-12 gap-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {/* Audit Memory Objects (Left) */}
                            <div className="col-span-12 lg:col-span-5 space-y-6">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xl font-black text-white italic uppercase flex items-center gap-3">
                                        <Database className="text-blue-500" size={24} />  등록한 자료
                                    </h3>
                                    <button onClick={() => navigate('/import')} className="bg-blue-600/10 border border-blue-500/20 text-blue-500 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600/20 transition-all">
                                        + 자료 추가
                                    </button>
                                </div>

                                <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                                    {auditObjects.length === 0 ? (
                                        <div className="bg-white/5 border border-white/5 rounded-[32px] p-12 text-center opacity-30">
                                            <p className="text-xs font-black uppercase tracking-widest">아직 등록한 자료가 없습니다.</p>
                                        </div>
                                    ) : (
                                        auditObjects.map((obj, i) => (
                                            <div key={i} className="bg-white/5 border border-white/5 rounded-[32px] p-6 hover:border-blue-500/30 transition-all group">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="p-2 bg-blue-500/10 rounded-lg text-blue-400">
                                                            {obj.object_type === 'POLICY' ? <ShieldCheck size={16} /> : obj.object_type === 'EMAIL' ? <Search size={16} /> : <FileText size={16} />}
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-black text-white">
                                                                {obj.object_type === 'POLICY' ? "사내 규정" :
                                                                    obj.object_type === 'EMAIL' ? "이메일" :
                                                                        obj.object_type === 'LEDGER' ? "전표 원장" :
                                                                            obj.object_type === 'COMMUNICATION' ? "대화 기록" :
                                                                                categoryLabel(obj.object_type)}
                                                            </p>
                                                            <p className="mt-1 text-xs text-slate-400 break-all">{describeRegisteredFile(obj).name}</p>
                                                        </div>
                                                    </div>
                                                    <span className={`text-[9px] font-black px-2 py-1 rounded ${obj.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-white/5 text-slate-500'}`}>
                                                        {statusLabel(obj.status)}
                                                    </span>
                                                </div>
                                                <div className="bg-black/20 rounded-2xl p-4 font-mono text-[10px] text-slate-400 max-h-32 overflow-hidden relative">
                                                    {describeRegisteredFile(obj).detail}
                                                    <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-[#1a1c2e]/50 to-transparent" />
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            {/* Relation Candidates (Right) */}
                            <div className="col-span-12 lg:col-span-7 space-y-6">
                                <h3 className="text-xl font-black text-white italic uppercase flex items-center gap-3">
                                    <BrainCircuit className="text-emerald-500" size={24} />  AI가 찾은 확인 사항
                                </h3>

                                <div className="space-y-8">
                                    {/* Financial Trend Analysis Section */}
                                    <FinancialTrendPanel projectId={activeProject || undefined} />

                                    {/* 1. Structural Analytics (Deterministic) */}
                                    <div className="bg-amber-500/5 border border-amber-500/10 rounded-[48px] p-8">
                                        <div className="flex items-center justify-between mb-8">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-amber-500/10 rounded-lg">
                                                    <BarChart3 className="text-amber-500" size={18} />
                                                </div>
                                                <div>
                                                    <h4 className="text-[11px] font-black uppercase text-amber-500 tracking-[0.2em]">거래 구성의 변화</h4>
                                                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5 flex gap-2">
                                                        <span>변화 정도</span>
                                                        <span className="text-slate-700">|</span>
                                                        <span>검토 우선순위</span>
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={fetchStructuralInsights}
                                                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 transition-all active:scale-95"
                                            >
                                                <Loader2 className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {structuralInsights.length > 0 ? (
                                                structuralInsights.map((insight, idx) => {
                                                    const isExpanded = expandedInsight === insight.account_name;
                                                    return (
                                                        <div
                                                            key={`strategic-${idx}`}
                                                            onClick={() => setExpandedInsight(isExpanded ? null : insight.account_name)}
                                                            className={`border rounded-3xl p-6 transition-all group relative overflow-hidden flex flex-col gap-4 cursor-pointer select-none
                                                            ${isExpanded
                                                                    ? 'bg-amber-500/10 border-amber-500/40 shadow-lg shadow-amber-500/10'
                                                                    : 'bg-black/40 border-white/5 hover:border-amber-500/30'}`}
                                                        >
                                                            {/* Severity Bar */}
                                                            <div className={`absolute left-0 top-0 bottom-0 w-1 ${insight.audit_severity === 'CRITICAL' ? 'bg-red-500' :
                                                                insight.audit_severity === 'HIGH' ? 'bg-orange-500' :
                                                                    insight.audit_severity === 'WATCH' ? 'bg-blue-500' : 'bg-slate-700'
                                                                }`} />

                                                            {/* Header */}
                                                            <div className="pl-2">
                                                                <div className="flex justify-between items-start">
                                                                    <div>
                                                                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{insight.account_code}</span>
                                                                        <h5 className={`font-black text-sm truncate ${isExpanded ? 'text-amber-400' : 'text-white'}`}>{insight.account_name}</h5>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <div className="px-2 py-1 bg-white/5 rounded border border-white/5 text-[9px] font-mono text-slate-400">
                                                                            ₩{(insight.total_volume / 1000000).toFixed(0)}백만원
                                                                        </div>
                                                                        <div className={`text-slate-500 transition-transform duration-200 ${isExpanded ? 'rotate-90 text-amber-500' : ''}`}>
                                                                            ▶
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Dual Metrics */}
                                                            <div className="pl-2 grid grid-cols-2 gap-4 border-t border-white/5 pt-3">
                                                                <div>
                                                                    <p className="text-[8px] font-black text-slate-600 uppercase tracking-widest mb-1">변화 정도</p>
                                                                    <div className="text-lg font-black text-slate-300">
                                                                        {(insight.statistical_signature * 100).toFixed(1)}%
                                                                    </div>
                                                                </div>
                                                                <div className="relative group/score">
                                                                    <p className="text-[8px] font-black text-slate-600 uppercase tracking-widest mb-1">검토 우선순위</p>
                                                                    <div className={`text-lg font-black cursor-help ${insight.audit_severity === 'CRITICAL' ? 'text-red-500' :
                                                                        insight.audit_severity === 'HIGH' ? 'text-orange-500' :
                                                                            insight.audit_severity === 'WATCH' ? 'text-blue-500' : 'text-slate-500'
                                                                        }`}>
                                                                        {riskLabel(insight.audit_severity)}
                                                                    </div>
                                                                    
                                                                </div>
                                                            </div>

                                                            {/* Logic Context */}
                                                            <div className="pl-2 bg-white/5 p-3 rounded-xl border border-white/5">
                                                                <div className="flex items-center gap-2 mb-1">
                                                                    <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest">판단 근거:</span>
                                                                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{insight.risk_category_label}</span>
                                                                </div>
                                                                <p className="text-[10px] text-slate-300 leading-tight">{insight.nature_context}</p>
                                                            </div>

                                                            {/* ── Drill-Down Detail (클릭 시 펼침) ── */}
                                                            {isExpanded && (
                                                                <div className="pl-2 border-t border-amber-500/20 pt-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
                                                                    <p className="text-[8px] font-black text-amber-500 uppercase tracking-widest">거래 상세</p>
                                                                    <div className="bg-black/60 rounded-xl p-3 border border-white/5">
                                                                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">확인할 내용</p>
                                                                        <p className="text-[11px] text-slate-200 leading-relaxed">{plainAuditText(insight.detection_reason)}</p>
                                                                    </div>
                                                                    <div className="grid grid-cols-2 gap-2">
                                                                        <div className="bg-black/40 rounded-xl p-3 border border-white/5">
                                                                            <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest mb-1">변동 규모</p>
                                                                            <p className="text-sm font-black text-white">{(insight.delta_magnitude * 100).toFixed(1)}%</p>
                                                                        </div>
                                                                        <div className="bg-black/40 rounded-xl p-3 border border-white/5">
                                                                            <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest mb-1">필요한 조치</p>
                                                                            <p className="text-[10px] font-black text-amber-400">{insight.recommended_action}</p>
                                                                        </div>
                                                                    </div>
                                                                    
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                            ) : (
                                                <div className="col-span-2 py-10 text-center opacity-40">
                                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">현재 점검 기준에서는 눈에 띄는 거래 변화가 없습니다.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* 2. Transaction Relations (AI Juror) */}
                                    <h4 className="text-[11px] font-black uppercase text-emerald-500 tracking-[0.2em] flex items-center gap-3 px-4">
                                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />  함께 확인할 자료
                                    </h4>

                                    {relationCandidates.length === 0 ? (
                                        <div className="bg-white/5 border border-white/5 rounded-[48px] p-24 text-center">
                                            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-6 opacity-20">
                                                <Search size={32} />
                                            </div>
                                            <p className="text-slate-500 font-bold">아직 관련 자료를 찾지 못했습니다.</p>
                                            <p className="text-xs text-slate-600 mt-2">자료나 사내 규정을 추가하면 관련 내용을 찾아볼 수 있습니다.</p>
                                        </div>
                                    ) : (
                                        relationCandidates.map((rel, i) => (
                                            <div key={i} className={`${rel.type === 'STRUCTURAL' ? 'bg-rose-500/5 border-rose-500/10' : 'bg-emerald-500/5 border-emerald-500/10'} border rounded-[40px] p-8 flex items-center gap-8 relative overflow-hidden group hover:border-emerald-500/30 transition-all shadow-lg`}>
                                                <div className="flex-1 space-y-2">
                                                    <p className={`text-[10px] font-black ${rel.type === 'STRUCTURAL' ? 'text-rose-500' : 'text-emerald-500'} uppercase tracking-widest`}>
                                                        {rel.type === 'STRUCTURAL' ? "거래 구성의 변화" : `함께 확인할 항목 ${i + 1}`}
                                                    </p>
                                                    <div className="flex items-center gap-4">
                                                        <div className="text-xs font-black text-white px-2 py-1 bg-white/5 rounded truncate max-w-[120px]">{rel.from_object_id}</div>
                                                        <MoveRight className={rel.type === 'STRUCTURAL' ? 'text-rose-500/40' : 'text-emerald-500/40'} size={16} />
                                                        <div className="text-xs font-black text-white px-2 py-1 bg-white/5 rounded truncate max-w-[120px]">{rel.to_object_id}</div>
                                                    </div>
                                                </div>
                                                <div className="flex-[2]">
                                                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">확인이 필요한 이유</p>
                                                    <p className="text-xs text-slate-300 font-bold leading-relaxed">{rel.reason_codes}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">검토 상태</p>
                                                    <span className={`px-3 py-1 text-[9px] font-black rounded-full uppercase tracking-widest ${rel.type === 'STRUCTURAL' ? 'bg-rose-500 text-white' : (rel.confidence === 'exact' ? 'bg-emerald-500 text-black' : 'bg-white/10 text-slate-400')}`}>
                                                        {rel.meta?.status || (rel.confidence === 'exact' ? "정확히 일치" : rel.confidence === 'high' ? '높음' : "유사한 거래 형태")}
                                                    </span>
                                                </div>
                                                {role === 'Auditor' && rel.original_id && (
                                                    <button
                                                        onClick={() => handlePromoteToReview(rel.original_id)}
                                                        className="ml-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase rounded-lg transition-all shadow-lg shadow-blue-900/40 whitespace-nowrap"
                                                    >
                                                        
                                                        검토 목록에 추가
                                                    </button>
                                                )}
                                                {rel.type === 'STRUCTURAL' && (
                                                    <div className="absolute top-0 right-0 p-2 opacity-20 group-hover:opacity-100 transition-opacity">
                                                        <BarChart3 size={24} className="text-rose-500" />
                                                    </div>
                                                )}
                                            </div>
                                        ))
                                    )}



                                    {/* [New] Audit Evidence Detail Modal Logic Placeholder */}
                                    {/* Implementing inline for now to avoid large refactor */}
                                    {relationCandidates.map((rel, i) => (
                                        (rel.meta?.evidence_quote) && (
                                            <div key={`evidence-${i}`} className="hidden group-hover:block absolute z-50 bg-slate-800 border border-emerald-500/30 p-6 rounded-2xl shadow-2xl w-[400px] right-full mr-4 top-0 animate-in fade-in zoom-in-95">
                                                <h5 className="text-emerald-500 font-black uppercase text-xs mb-2 flex items-center gap-2">
                                                    <BrainCircuit size={12} />  AI가 참고한 자료
                                                </h5>
                                                <div className="bg-black/40 p-3 rounded-lg border border-white/5 mb-4">
                                                    <p className="text-white text-xs italic">"{rel.meta.evidence_quote}"</p>
                                                </div>

                                                <h5 className="text-blue-500 font-black uppercase text-xs mb-2 flex items-center gap-2">
                                                    <Database size={12} />  점검 내용
                                                </h5>
                                                <div className="space-y-1 text-[10px] text-slate-400 font-mono">
                                                    <div className="flex justify-between">
                                                        <span>적용한 점검 기준:</span>
                                                        <span className="text-white">{rel.meta.matched_criterion}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>거래 변화:</span>
                                                        <span className="text-white">{rel.meta.s_score?.toFixed(2)}</span>
                                                    </div>
                                                    <div className="flex justify-between border-t border-white/10 pt-1 mt-1">
                                                        <span>검토 결과:</span>
                                                        <span className="text-emerald-400 font-bold">{rel.meta.risk_label === 'HIGH' ? '심각' : rel.meta.risk_label === 'MEDIUM' ? '주의' : '낮음'}  위험</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (currentSession?.status === 'CLOSED' || currentSession?.status === 'ARCHIVED') ? (
                        /* [PHASE 6] FINAL RECAP REPORT VIEW - ARCHITECTURE REVISION */
                        <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in zoom-in-95 duration-500">
                            {/* Header Section */}
                            <div className="bg-slate-900/80 border border-white/10 rounded-[48px] p-12 shadow-2xl">
                                <div className="flex justify-between items-start mb-12">
                                    <div className="space-y-3">
                                        <span className="bg-emerald-500 text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest">최종 감사 보고서</span>
                                        <h2 className="text-4xl font-black text-white italic tracking-tighter uppercase">{currentSession.name}</h2>
                                        <div className="flex items-center gap-4 text-slate-500 font-bold uppercase tracking-widest text-[10px]">
                                            <span>검토 번호: {currentSession.id}</span>
                                            <span className="w-1 h-1 bg-slate-700 rounded-full" />
                                            <span>대상 기간: {currentSession.period_start} ~ {currentSession.period_end}</span>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-1">검토 종료일</p>
                                        <p className="text-xl font-black text-white">{currentSession.created_at.split(' ')[0]}</p>
                                    </div>
                                </div>

                                {/* [ARCHITECTURE V2] 3-BLOCK EXECUTIVE SUMMARY */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
                                    {/* [1] Confirmed Risk Level */}
                                    <div className="bg-black/40 border border-emerald-500/20 p-8 rounded-[32px] relative overflow-hidden group">
                                        <div className="relative z-10">
                                            <h4 className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <ShieldCheck size={14} />  확인된 항목의 위험 점수
                                            </h4>
                                            <div className="flex items-baseline gap-2">
                                                <span className="text-5xl font-black text-white italic">
                                                    {(() => {
                                                        const conf = reviewQueue.filter(i => i.status === 'CONFIRMED');
                                                        const h = conf.filter(i => i.reason.toLowerCase().includes('high') || i.reason.toLowerCase().includes('critical')).length;
                                                        const m = conf.length - h;
                                                        return Math.min(100, (h * 25) + (m * 10));
                                                    })()}
                                                </span>
                                                <span className="text-slate-500 font-black text-xl italic uppercase">점</span>
                                            </div>
                                            
                                        </div>
                                        <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                                            <Zap size={80} />
                                        </div>
                                    </div>

                                    {/* [2] Review Status Overview */}
                                    <div className="bg-black/40 border border-amber-500/20 p-8 rounded-[32px] relative overflow-hidden group">
                                        <div className="relative z-10">
                                            <h4 className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <BrainCircuit size={14} />  항목별 검토 상태
                                            </h4>
                                            <div className="flex items-center gap-4">
                                                <div className="flex flex-col">
                                                    <span className="text-3xl font-black text-white italic">
                                                        {reviewQueue.filter(i => ['PENDING', 'ESCALATED', 'DEFERRED'].includes(i.status)).length}
                                                    </span>
                                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">검토 대기</span>
                                                </div>
                                                <div className="h-10 w-[1px] bg-white/10" />
                                                <div className="flex flex-col">
                                                    <span className="text-3xl font-black text-white/40 italic">
                                                        {reviewQueue.filter(i => i.status === 'CONFIRMED').length}
                                                    </span>
                                                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">확인 완료</span>
                                                </div>
                                            </div>
                                            
                                        </div>
                                    </div>

                                    {/* [3] Financial Exposure Summary */}
                                    <div className="bg-black/40 border border-blue-500/20 p-8 rounded-[32px] relative overflow-hidden group">
                                        <div className="relative z-10">
                                            <h4 className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <Database size={14} />  영향 금액
                                            </h4>
                                            <div className="space-y-2">
                                                <div className="flex justify-between items-baseline">
                                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">확인 완료</span>
                                                    <span className="text-xl font-black text-white italic">
                                                        ₩{reviewQueue.filter(i => i.status === 'CONFIRMED').reduce((acc, curr) => {
                                                            try { return acc + (JSON.parse(curr.snapshot_data || '{}').amount || 0); } catch (e) { return acc; }
                                                        }, 0).toLocaleString()}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between items-baseline opacity-40">
                                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">검토 중인 예상 금액</span>
                                                    <span className="text-lg font-black text-slate-300 italic">
                                                        ₩{reviewQueue.filter(i => ['PENDING', 'ESCALATED', 'DEFERRED'].includes(i.status)).reduce((acc, curr) => {
                                                            try { return acc + (JSON.parse(curr.snapshot_data || '{}').amount || 0); } catch (e) { return acc; }
                                                        }, 0).toLocaleString()}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Main Report Content */}
                                <div className="prose prose-invert max-w-none">
                                    <div className="p-12 bg-black/60 border border-white/5 rounded-[40px] font-sans text-slate-300 leading-relaxed whitespace-pre-wrap text-sm shadow-inner">
                                        {currentSession.final_report || "아직 이 검토의 요약 보고서를 만들지 않았습니다."}
                                    </div>

                                    <div className="mt-8 text-center text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] italic">
                                        
                                        이 보고서의 위험 점수에는 감사 담당자가 검토를 마친 항목만 반영했습니다.
                                    </div>
                                </div>
                            </div>

                            <div className="mt-12 p-8 bg-emerald-500/5 border border-emerald-500/10 rounded-[32px] flex flex-col md:flex-row justify-between items-center gap-8">
                                <div>
                                    <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest mb-1">최종 검토 상태</p>
                                    <h4 className="text-xl font-black text-white italic uppercase tracking-tighter">
                                        {currentSession.reviewer_ack ? "최종 승인 완료" : "최종 승인 대기"}
                                    </h4>
                                    {currentSession.reviewer_ack && (
                                        <p className="text-xs font-bold text-slate-500 mt-1 uppercase tracking-widest">
                                            
                                            승인자: {currentSession.reviewer_name}  승인일 {currentSession.reviewer_ack.substring(0, 10)}
                                        </p>
                                    )}
                                </div>
                                {currentSession.reviewer_ack ? (
                                    <div className="flex items-center gap-3 text-emerald-500">
                                        <ShieldCheck size={32} />
                                        <span className="text-[10px] font-black uppercase tracking-widest">최종 승인 기록을 저장했습니다.</span>
                                    </div>
                                ) : role === 'Reviewer' ? (
                                    <button
                                        onClick={handleAcknowledgeReport}
                                        className="px-10 py-4 bg-emerald-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-emerald-500 transition-all shadow-xl shadow-emerald-900/40 flex items-center gap-3"
                                    >
                                        <CheckCircle2 size={18} />  보고서 최종 승인
                                    </button>
                                ) : (
                                    <div className="text-slate-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                                        <Clock size={16} />  검토 책임자의 승인을 기다리고 있습니다.
                                    </div>
                                )}
                            </div>

                            <div className="mt-12 flex items-center justify-center gap-6">
                                <button className="px-8 py-3 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black text-slate-400 uppercase tracking-widest hover:bg-white/10 transition-all flex items-center gap-2">
                                    <FileText size={16} />  인쇄 / PDF 저장
                                </button>
                                <button className="px-8 py-3 bg-blue-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-500 transition-all flex items-center gap-2 shadow-lg shadow-blue-900/40">
                                    <Layers size={16} />  준법 담당자와 공유
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-2xl font-black text-white italic uppercase flex items-center gap-3">
                                        <ShieldAlert className="text-rose-500" size={28} />  검토할 항목
                                    </h3>
                                    <p className="text-xs font-bold text-slate-500 mt-1 uppercase tracking-widest">추가 확인이 필요한 항목입니다. 근거 자료를 살펴보고 처리해 주세요.</p>
                                </div>
                                <div className="flex gap-4">
                                    <div className="bg-white/5 px-6 py-3 rounded-2xl border border-white/5 flex items-center gap-6 shadow-2xl">
                                        <div className="text-center">
                                            <p className="text-[9px] font-black text-slate-500 uppercase">검토 대기</p>
                                            <p className="text-xl font-black text-white">{reviewQueue.filter(i => i.status === 'PENDING').length}</p>
                                        </div>
                                        <div className="w-px h-8 bg-white/10" />
                                        <div className="text-center">
                                            <p className="text-[9px] font-black text-slate-500 uppercase">확인 완료</p>
                                            <p className="text-xl font-black text-emerald-500">{reviewQueue.filter(i => i.status === 'CONFIRMED').length}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-6">
                                {reviewQueue.length === 0 ? (
                                    <div className="bg-white/5 border border-white/5 border-dashed rounded-[64px] p-32 text-center shadow-inner">
                                        <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-8">
                                            <CheckCircle2 className="text-emerald-500" size={40} />
                                        </div>
                                        <h4 className="text-xl font-black text-white uppercase italic">검토할 항목이 없습니다.</h4>
                                        <p className="text-slate-500 font-bold mt-2 max-w-md mx-auto">자료를 추가로 점검하면 확인이 필요한 항목이 여기에 표시됩니다.</p>
                                    </div>
                                ) : (
                                    reviewQueue
                                        .filter(item => {
                                            if (role === 'Reviewer') return item.status === 'ESCALATED' || item.status === 'CONFIRMED' || item.status === 'DISMISSED';
                                            return true;
                                        })
                                        .map((item) => {
                                            const isActionable = !currentSession?.reviewer_ack && ((role === 'Auditor' && item.status === 'PENDING') || (role === 'Reviewer' && item.status === 'ESCALATED'));

                                            return (
                                                <div key={item.id} className={`bg-white/5 border border-white/10 rounded-[48px] p-10 flex flex-col xl:flex-row gap-10 transition-all ${!isActionable ? 'opacity-40 grayscale-[0.6]' : 'hover:bg-white/[0.08] hover:border-emerald-500/20 shadow-xl'}`}>
                                                    <div className="flex-1 space-y-6">
                                                        <div className="flex items-center gap-4">
                                                            <span className={`px-4 py-1.5 rounded-full text-[10px] font-black tracking-widest uppercase ${item.status === 'PENDING' ? 'bg-amber-500/20 text-amber-500' :
                                                                item.status === 'CONFIRMED' ? 'bg-emerald-500/20 text-emerald-500' :
                                                                    item.status === 'ESCALATED' ? 'bg-rose-500/20 text-rose-500' :
                                                                        'bg-slate-500/20 text-slate-500'
                                                                }`}>
                                                                {item.status === 'PENDING' ? "검토 대기" :
                                                                    item.status === 'CONFIRMED' ? "확인 완료" :
                                                                        item.status === 'ESCALATED' ? "책임자 검토 요청" :
                                                                            item.status === 'DISMISSED' ? "검토 대상에서 제외" : item.status}
                                                            </span>
                                                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">항목 번호:{item.id}</span>
                                                        </div>

                                                        <div className="space-y-6">
                                                            <h4 className="text-2xl font-black text-white tracking-tight leading-snug">
                                                                {item.reason}
                                                            </h4>

                                                            {item.snapshot_data && (
                                                                <div className="space-y-3">
                                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2"><EyeOff size={11} />  분석 내용과 근거 자료</p>
                                                                    <div className="bg-black/60 border border-white/5 rounded-2xl p-6 font-mono text-[11px] text-emerald-500/80 leading-relaxed shadow-inner">
                                                                        {item.snapshot_data}
                                                                    </div>
                                                                </div>
                                                            )}



                                                            {item.reviewer_final_note && (
                                                                <div className="p-6 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                                                                    <p className="text-[9px] font-black text-emerald-500 uppercase tracking-widest mb-2 flex items-center gap-2"><ShieldCheck size={11} />  검토 책임자 의견</p>
                                                                    <p className="text-xs text-white font-bold italic">"{item.reviewer_final_note}"</p>
                                                                </div>
                                                            )}

                                                            <div className="flex flex-wrap items-center gap-4">
                                                                <div className="flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/5 text-blue-400">
                                                                    <Database size={14} />
                                                                    <span className="text-[10px] font-black font-mono uppercase">대상: {item.object_id || '전체 자료'}</span>
                                                                </div>
                                                                {item.relation_candidate_id && (
                                                                    <div className="flex items-center gap-2 bg-black/40 px-3 py-2 rounded-xl border border-white/5 text-emerald-400">
                                                                        <BrainCircuit size={14} />
                                                                        <span className="text-[10px] font-black font-mono uppercase">관련 자료: {item.relation_candidate_id}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="w-full xl:w-96 flex flex-col justify-center gap-3">
                                                        {role === 'Reviewer' && item.status === 'ESCALATED' ? (
                                                            <>
                                                                <button
                                                                    onClick={() => handleResolveEscalation(item.id, 'CONFIRMED')}
                                                                    className="w-full bg-rose-600 text-white py-5 rounded-[28px] font-black text-xs uppercase tracking-[0.2em] hover:bg-rose-500 shadow-xl shadow-rose-950/20 transition-all flex items-center justify-center gap-3 active:scale-95"
                                                                >
                                                                    <ShieldCheck size={18} />  확인 완료로 표시
                                                                </button>
                                                                <button
                                                                    onClick={() => handleResolveEscalation(item.id, 'DISMISSED')}
                                                                    className="w-full bg-white/5 border border-white/10 text-slate-400 py-4 rounded-[24px] font-black text-[10px] uppercase tracking-widest hover:bg-white/10 transition-all"
                                                                >
                                                                    
                                                                    요청 반려
                                                                </button>
                                                            </>

                                                        ) : role === 'Reviewer' && item.status === 'CONFIRMED' ? (
                                                            // Check if it's already "Sealed" (has a final note from reviewer)
                                                            item.reviewer_final_note ? (
                                                                <div className="p-6 bg-emerald-500/5 border border-emerald-500/20 rounded-[32px] text-center flex flex-col items-center justify-center gap-3 animate-in fade-in zoom-in w-full h-full">
                                                                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                                                                        <Lock size={20} />
                                                                    </div>
                                                                    <div>
                                                                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">최종 승인 완료</p>
                                                                        <p className="text-[9px] text-slate-500 font-bold mt-1">수정 불가</p>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <>
                                                                    <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl mb-2 text-center">
                                                                        <p className="text-[10px] font-black text-emerald-500 uppercase tracking-widest">감사 담당자 검토 완료</p>
                                                                    </div>
                                                                    <button
                                                                        onClick={() => handleResolveEscalation(item.id, 'SEALED')}
                                                                        className="w-full bg-emerald-500 text-white py-5 rounded-[28px] font-black text-xs uppercase tracking-[0.2em] hover:bg-emerald-400 shadow-xl shadow-emerald-500/50 hover:shadow-emerald-500/70 transition-all flex items-center justify-center gap-3 active:scale-95 animate-pulse hover:animate-none"
                                                                    >
                                                                        <CheckCircle2 size={18} />  최종 승인
                                                                    </button>
                                                                </>
                                                            )
                                                        ) : role === 'Auditor' && item.status === 'PENDING' ? (
                                                            <>
                                                                <button
                                                                    onClick={() => handleUpdateStatus(item.id, 'CONFIRMED')}
                                                                    className="w-full bg-emerald-600 text-white py-5 rounded-[28px] font-black text-xs uppercase tracking-[0.2em] hover:bg-emerald-500 shadow-xl shadow-emerald-950/20 transition-all flex items-center justify-center gap-3 active:scale-95"
                                                                >
                                                                    <CheckCircle2 size={18} />  검토 완료로 확정
                                                                </button>
                                                                <button
                                                                    onClick={() => handleDeepDive(item)}
                                                                    disabled={isDeepDiveLoading}
                                                                    className="w-full bg-blue-600/20 border border-blue-500/30 text-blue-400 py-4 rounded-[24px] font-black text-[10px] uppercase tracking-widest hover:bg-blue-600/30 transition-all flex items-center justify-center gap-3"
                                                                >
                                                                    {isDeepDiveLoading ? <Loader2 className="animate-spin" size={14} /> : <BrainCircuit size={14} />}
                                                                    
                                                                    AI 상세 분석
                                                                </button>
                                                                <div className="grid grid-cols-2 gap-3">
                                                                    <button
                                                                        onClick={() => handleUpdateStatus(item.id, 'ESCALATED')}
                                                                        className="bg-rose-500/10 border border-rose-500/20 text-rose-500 py-4 rounded-[24px] font-black text-[10px] uppercase tracking-widest hover:bg-rose-500/20 transition-all flex items-center justify-center gap-2"
                                                                    >
                                                                        <ShieldAlert size={14} />  책임자에게 검토 요청
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleUpdateStatus(item.id, 'DEFERRED')}
                                                                        className="bg-slate-500/10 border border-slate-500/20 text-slate-400 py-4 rounded-[24px] font-black text-[10px] uppercase tracking-widest hover:bg-slate-500/20 transition-all flex items-center justify-center gap-2"
                                                                    >
                                                                        <Clock size={14} />  나중에 검토
                                                                    </button>
                                                                </div>
                                                                <button
                                                                    onClick={() => handleUpdateStatus(item.id, 'DISMISSED')}
                                                                    className="w-full bg-white/5 border border-white/10 text-slate-500 py-3 rounded-[24px] font-black text-[9px] uppercase tracking-widest hover:bg-white/10 transition-all"
                                                                >
                                                                    
                                                                    검토 대상에서 제외
                                                                </button>
                                                            </>
                                                        ) : (
                                                            <div className="text-center py-8 opacity-40">
                                                                <Lock size={24} className="mx-auto mb-2" />
                                                                <p className="text-[9px] font-black uppercase tracking-widest">
                                                                    {currentSession?.reviewer_ack ? "검토를 마쳤습니다." : `Action Locked for ${role}`}
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                )}
                            </div>
                        </div>
                    )
                )}
            </div>

            <AnimatePresence>
                {deepDiveResult && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#020617]/90 backdrop-blur-xl animate-in fade-in duration-300">
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="bg-slate-900 border border-white/10 rounded-[48px] shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col relative"
                        >
                            <button 
                                onClick={() => setDeepDiveResult(null)}
                                className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors"
                            >
                                <XCircle size={32} />
                            </button>

                            <div className="p-12 overflow-y-auto custom-scrollbar">
                                <div className="flex items-center gap-4 mb-8">
                                    <div className="w-12 h-12 rounded-2xl bg-blue-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                                        <BrainCircuit size={28} />
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-black text-white italic uppercase tracking-tight">AI 상세 분석</h2>
                                        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">거래의 목적과 반복 양상을 살펴봅니다.</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
                                    <div className="md:col-span-4 space-y-8">
                                        <div className="bg-black/40 rounded-[32px] p-8 border border-white/5 text-center">
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4">AI 분석 참고 점수</p>
                                            <div className="relative inline-flex items-center justify-center">
                                                <svg className="w-32 h-32 transform -rotate-90">
                                                    <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-slate-800" />
                                                    <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent" 
                                                        strokeDasharray={364.4}
                                                        strokeDashoffset={364.4 * (1 - deepDiveResult.fraud_probability)}
                                                        className={deepDiveResult.fraud_probability > 0.8 ? "text-rose-500" : "text-amber-500"} 
                                                    />
                                                </svg>
                                                <span className="absolute text-3xl font-black text-white italic">{(deepDiveResult.fraud_probability * 100).toFixed(0)}%</span>
                                            </div>
                                            <p className={`mt-4 text-[10px] font-black uppercase tracking-widest ${deepDiveResult.fraud_probability > 0.8 ? "text-rose-500" : "text-amber-500"}`}>
                                                {deepDiveResult.fraud_probability > 0.8 ? "우선 확인 필요" : "추가 확인 필요"}
                                            </p>
                                        </div>

                                        <div className="bg-blue-500/5 rounded-[32px] p-6 border border-blue-500/10">
                                            <h4 className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <Activity size={14} />  유사한 사례
                                            </h4>
                                            <div className="text-3xl font-black text-white italic mb-1">{deepDiveResult.similar_cases_count} 건</div>
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">관련 자료를 찾았습니다.</p>
                                        </div>
                                    </div>

                                    <div className="md:col-span-8 space-y-8">
                                        <section>
                                            <h4 className="text-[11px] font-black text-emerald-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <Terminal size={14} />  거래 목적 검토
                                            </h4>
                                            <div className="bg-black/60 rounded-3xl p-8 border border-white/5 shadow-inner">
                                                <p className="text-slate-200 leading-relaxed font-bold italic text-sm">
                                                    "{deepDiveResult.intent_analysis}"
                                                </p>
                                            </div>
                                        </section>

                                        <section>
                                            <h4 className="text-[11px] font-black text-amber-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <Layers size={14} />  반복되는 거래 특징
                                            </h4>
                                            <div className="space-y-3">
                                                {deepDiveResult.pattern_correlation.map((p: string, i: number) => (
                                                    <div key={i} className="flex items-start gap-4 bg-white/5 p-4 rounded-2xl border border-white/5">
                                                        <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                                                        <p className="text-[11px] font-bold text-slate-300">{p}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>

                                        <section>
                                            <h4 className="text-[11px] font-black text-rose-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <ClipboardList size={14} />  담당자에게 확인할 질문
                                            </h4>
                                            <div className="space-y-3">
                                                {deepDiveResult.suggested_interview_questions.map((q: string, i: number) => (
                                                    <div key={i} className="bg-rose-500/5 border border-rose-500/10 p-5 rounded-2xl">
                                                        <p className="text-xs text-rose-300 font-black italic">질문: {q}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    </div>
                                </div>

                                <div className="mt-12 pt-8 border-t border-white/5">
                                    <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-6">함께 확인할 거래 자료</h4>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {deepDiveResult.evidence_cluster.map((e: string, i: number) => (
                                            <div key={i} className="bg-black/40 p-4 rounded-2xl border border-white/5 font-mono text-[9px] text-slate-400">
                                                {e}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 bg-black/40 border-t border-white/5 flex justify-end">
                                <button 
                                    onClick={() => setDeepDiveResult(null)}
                                    className="px-10 py-4 bg-slate-800 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-700 transition-all"
                                >
                                    
                                    분석 창 닫기
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
            `}</style>
        </div>
    );
}
