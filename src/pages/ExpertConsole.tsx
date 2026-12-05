import { statusLabel, plainAuditText } from '../lib/audit-language';
import React, { useEffect, useState } from 'react';
import { safeInvoke } from '../lib/tauri-bridge';
import {
    Activity, Shield, ShieldCheck, ShieldAlert,
    FileText, Zap, Search, ChevronRight,
    Database, Cpu, AlertCircle, BarChart3, BrainCircuit,
    ArrowUpRight, ArrowDownRight, RefreshCw, X, Info
} from 'lucide-react';

interface ExpertSignal {
    signal_id: string;
    detected_at: string;
    observation: string;
    anomaly_score: number;
    source: string;
    status: string;
    verdict_title?: string;
}

interface AdjudicationResult {
    rule_id: string;
    criterion: string;
    result: string;
    reasoning?: string;
}

interface CaseDetail {
    signal: ExpertSignal;
    adjudications: AdjudicationResult[];
    related_tx_data: string[];
}

interface EngineHealth {
    total_observations: number;
    confirmed_findings: number;
    dismissed_signals: number;
    conversion_rate: number;
    false_positive_rate: number;
    avg_anomaly_score_confirmed: number;
}

export default function ExpertConsole() {
    const [signals, setSignals] = useState<ExpertSignal[]>([]);
    const [stats, setStats] = useState<EngineHealth | null>(null);
    const [selectedSignal, setSelectedSignal] = useState<string | null>(null);
    const [caseDetail, setCaseDetail] = useState<CaseDetail | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [sigData, healthData] = await Promise.all([
                safeInvoke('get_expert_risk_signals'),
                safeInvoke('get_engine_health_stats')
            ]);
            setSignals(sigData as ExpertSignal[]);
            setStats(healthData as EngineHealth);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleSelectSignal = async (id: string) => {
        if (selectedSignal === id) {
            setSelectedSignal(null);
            setCaseDetail(null);
            return;
        }
        setSelectedSignal(id);
        setCaseDetail(null);
        try {
            const detail = await safeInvoke('get_case_detail', { signalId: id });
            setCaseDetail(detail as CaseDetail);
        } catch (e) {
            console.error(e);
        }
    };

    return (
        <div className="p-8 bg-[#0B1221] min-h-screen text-slate-300 font-sans">
            {/* 상단 헤더 */}
            <div className="flex justify-between items-end mb-10">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tighter flex items-center gap-3">
                        <Cpu className="text-blue-500" size={28} />  점검 결과 검토
                        <span className="text-[10px] bg-white/10 text-slate-400 px-3 py-1 rounded-full border border-white/10 ml-4 font-bold tracking-widest uppercase">점검 결과 검토</span>
                    </h1>
                    <p className="text-slate-500 text-sm mt-2 font-medium">적용된 점검 기준과 근거 자료를 보고 결과를 확인합니다.</p>
                </div>
                <div className="flex items-center gap-4">
                    <button
                        onClick={async () => {
                            setLoading(true);
                            try {
                                const result = await safeInvoke<any>('run_formal_adjudication');
                                alert(`🏛️ [AuditFlow Constitution] Phase 4.1 Adjudication Result\n` +
                                    `--------------------------------------------------\n` +
                                    `Total Signals   : ${result.total}\n` +
                                    `Grade A (Auto)  : ${result.confirmed_a || 0}\n` +
                                    `Grade B (Review): ${result.review_b || 0}\n` +
                                    `Grade C (Invest): ${result.invest_c || 0}\n` +
                                    `Grade D (Pass)  : ${result.dismissed || 0}\n` +
                                    `Unclassified    : ${result.unclassified || 0}\n` +
                                    `--------------------------------------------------\n` +
                                    `Verdict         : SUCCESS (Formal Adjudication Complete)`);
                                fetchData();
                            } catch (e: any) {
                                alert(e);
                            } finally {
                                setLoading(false);
                            }
                        }}
                        className="h-10 px-4 bg-rose-500/10 text-rose-500 font-black text-[10px] uppercase tracking-widest rounded-xl border border-rose-500/20 hover:bg-rose-500/20 transition-all flex items-center gap-3 whitespace-nowrap"
                    >
                        <BrainCircuit size={14} className="text-rose-500" />
                        
                        점검 기준 적용
                    </button>

                    <button onClick={fetchData} className="flex items-center gap-2 h-10 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl transition-all border border-white/5 text-xs font-bold">
                        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />  새로고침
                    </button>
                </div>
            </div>

            {/* KPI 섹션: 핵심 2종으로 요약 */}
            <div className="grid grid-cols-2 gap-8 mb-10">
                <div className="bg-gradient-to-br from-blue-600/10 to-transparent border border-blue-500/20 p-8 rounded-[32px] relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
                        <Search size={80} />
                    </div>
                    <h4 className="text-[11px] font-black text-blue-400 tracking-[0.2em] uppercase mb-2">확인할 항목</h4>
                    <div className="text-5xl font-black text-white tracking-tighter mb-2">{stats?.total_observations || 0} <span className="text-xl text-slate-500">건</span></div>
                    <p className="text-xs text-slate-500 font-bold">자료 분석에서 확인이 필요하다고 표시한 전체 항목입니다.</p>
                </div>
                <div className="bg-gradient-to-br from-emerald-600/10 to-transparent border border-emerald-500/20 p-8 rounded-[32px] relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
                        <Zap size={80} />
                    </div>
                    <h4 className="text-[11px] font-black text-emerald-400 tracking-[0.2em] uppercase mb-2">검토 결과 비율</h4>
                    <div className="text-5xl font-black text-white tracking-tighter mb-2">{stats?.conversion_rate.toFixed(1) || 0} <span className="text-xl text-slate-500">%</span></div>
                    <p className="text-xs text-slate-500 font-bold">검토가 끝난 항목의 비율입니다.</p>
                </div>
            </div>

            <div className="grid grid-cols-12 gap-10">
                {/* 리스크 시그널 로그 (좌측) */}
                <div className={`${selectedSignal ? 'col-span-7' : 'col-span-12'} transition-all duration-500`}>
                    <div className="bg-white/5 border border-white/10 rounded-[32px] overflow-hidden shadow-2xl">
                        <div className="p-6 border-b border-white/5 bg-white/[0.02] flex justify-between items-center">
                            <h3 className="font-black text-white text-xs tracking-widest flex items-center gap-2 uppercase">
                                <Activity size={14} className="text-blue-500" />  점검 항목 기록
                            </h3>
                            <div className="flex items-center gap-4">
                                <span className="text-[10px] text-emerald-500 font-black animate-pulse">점검 기준 적용 중</span>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-separate border-spacing-0">
                                <thead>
                                    <tr className="bg-white/[0.01] text-[10px] font-black uppercase tracking-widest text-slate-500">
                                        <th className="px-8 py-5 border-b border-white/5">상태</th>
                                        <th className="px-8 py-5 border-b border-white/5">확인된 내용</th>
                                        <th className="px-8 py-5 border-b border-white/5">평소 거래와 다른 정도</th>
                                        <th className="px-8 py-5 border-b border-white/5 text-right">상세</th>
                                    </tr>
                                </thead>
                                <tbody className="text-xs">
                                    {signals.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="py-24 text-center text-slate-600 font-bold italic">아직 확인할 항목이 없습니다.</td>
                                        </tr>
                                    ) : (
                                        signals.map((sig) => (
                                            <tr
                                                key={sig.signal_id}
                                                onClick={() => handleSelectSignal(sig.signal_id)}
                                                className={`hover:bg-white/[0.03] cursor-pointer transition-all ${selectedSignal === sig.signal_id ? 'bg-blue-500/10' : ''}`}
                                            >
                                                <td className="px-8 py-6">
                                                    <StatusBadge status={sig.status} />
                                                </td>
                                                <td className="px-8 py-6">
                                                    <p className="font-bold text-slate-200 tracking-tight">{plainAuditText(sig.observation)}</p>
                                                    <p className="text-[10px] text-slate-500 mt-1 font-mono uppercase">{sig.detected_at.split('T')[0]} | {sig.source}</p>
                                                </td>
                                                <td className="px-8 py-6">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex-1 w-20 h-1 bg-slate-800 rounded-full overflow-hidden">
                                                            <div
                                                                className="h-full bg-blue-500"
                                                                style={{ width: `${sig.anomaly_score * 100}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-[11px] font-black font-mono w-8 text-slate-500">
                                                            {(sig.anomaly_score * 100).toFixed(0)}%
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-6 text-right">
                                                    <ChevronRight size={18} className={`ml-auto transition-transform duration-300 ${selectedSignal === sig.signal_id ? 'rotate-90 text-blue-500' : 'opacity-20'}`} />
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* 상세 분석 패널 (우측 드릴다운) */}
                {selectedSignal && (
                    <div className="col-span-5 animate-in slide-in-from-right-10 duration-500 ease-out">
                        {caseDetail ? (
                            <div className="bg-white/5 border border-white/10 rounded-[32px] overflow-hidden shadow-2xl sticky top-8">
                                <div className="p-6 border-b border-white/5 bg-white/[0.03] flex justify-between items-center">
                                    <h3 className="font-black text-white text-xs tracking-widest uppercase flex items-center gap-2">
                                        <Search size={14} className="text-blue-500" /> 사례 검토
                                    </h3>
                                    <button onClick={() => setSelectedSignal(null)} className="text-slate-500 hover:text-white transition-colors">
                                        <X size={18} />
                                    </button>
                                </div>
                                <div className="p-8 space-y-10">
                                    {/* 1. Observation */}
                                    <section>
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 block">확인된 내용</label>
                                        <div className="bg-white/5 p-6 rounded-2xl border border-white/5">
                                            <p className="text-sm font-bold text-white leading-relaxed mb-4">"{plainAuditText(caseDetail.signal.observation)}"</p>
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                                    <p className="text-[9px] text-slate-500 uppercase font-black mb-1">평소 거래와 다른 정도</p>
                                                    <p className="text-sm font-black text-slate-400">{(caseDetail.signal.anomaly_score * 100).toFixed(1)}%</p>
                                                </div>
                                                <div className="bg-white/5 p-3 rounded-xl border border-white/5">
                                                    <p className="text-[9px] text-slate-500 uppercase font-black mb-1">분석 기능</p>
                                                    <p className="text-sm font-black text-slate-300 uppercase">{caseDetail.signal.source}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </section>

                                    {/* 2. Rule Evaluation */}
                                    <section>
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 block">적용한 점검 기준</label>
                                        <div className="space-y-4">
                                            {caseDetail.adjudications.map((adj, idx) => (
                                                <div key={idx} className="bg-emerald-500/5 p-6 rounded-2xl border border-emerald-500/10 relative overflow-hidden">
                                                    <div className="absolute top-0 right-0 p-4 opacity-10">
                                                        <ShieldCheck size={40} className="text-emerald-500" />
                                                    </div>
                                                    <div className="flex items-center gap-2 mb-3">
                                                        <span className="text-[9px] font-black bg-emerald-500 text-white px-2 py-0.5 rounded uppercase">규칙 일치</span>
                                                        <span className="text-xs font-black text-white">{adj.rule_id}</span>
                                                    </div>
                                                    <p className="text-xs text-emerald-100/60 font-medium mb-3">기준: {adj.criterion}</p>
                                                    <div className="bg-black/20 p-3 rounded-lg border border-white/5">
                                                        
                                                    </div>
                                                </div>
                                            ))}
                                            {caseDetail.adjudications.length === 0 && (
                                                <div className="p-8 text-center bg-white/5 rounded-2xl border border-dashed border-white/10">
                                                    <p className="text-xs text-slate-600 font-bold">적용된 점검 기준이 없습니다.</p>
                                                </div>
                                            )}
                                        </div>
                                    </section>

                                    {/* 3. Disposition */}
                                    <section>
                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 block">검토 결과</label>
                                        <div className={`p-6 rounded-2xl border ${caseDetail.signal.status === 'Confirmed' ? 'bg-rose-500/10 border-rose-500/20' :
                                            caseDetail.signal.status === 'NeedsEvidence' ? 'bg-amber-500/10 border-amber-500/20' :
                                                caseDetail.signal.status === 'Pending Remediation' ? 'bg-purple-500/10 border-purple-500/20' :
                                                    'bg-slate-500/5 border-white/5'}`}>
                                            <div className="flex items-center justify-between mb-4">
                                                <div className="space-y-1">
                                                    <h5 className="font-black text-white text-sm uppercase tracking-tight">{statusLabel(caseDetail.signal.status)}</h5>
                                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tighter">
                                                        {caseDetail.signal.status === 'Confirmed' ? '거래 내용을 확인해 주세요.' :
                                                            caseDetail.signal.status === 'NeedsEvidence' ? '판단에 필요한 자료가 더 필요합니다.' :
                                                                caseDetail.signal.status === 'Pending Remediation' ? '담당자의 조치를 기다리고 있습니다.' :
                                                                    '현재 추가로 요청한 조치는 없습니다.'}
                                                    </p>
                                                </div>
                                                <StatusBadge status={caseDetail.signal.status} />
                                            </div>

                                            <div className="p-4 bg-black/20 rounded-xl border border-white/5 space-y-2">
                                                <p className="text-xs text-white font-bold leading-relaxed">
                                                    {caseDetail.signal.verdict_title || (caseDetail.signal.status.startsWith('Processed') ? "사내 점검 기준에 따라 검토 대상에서 제외했습니다." : "검토하고 있습니다.")}
                                                </p>

                                                {/* [NEW] Remediation Action Button */}
                                                {caseDetail.signal.status === 'NeedsEvidence' && (
                                                    <div className="pt-4 border-t border-white/5">
                                                        <button
                                                            onClick={async () => {
                                                                if (confirm("이 항목을 조치 대기로 표시할까요? 현재 화면에만 적용되며 저장되거나 메일이 발송되지는 않습니다.")) {
                                                                    // Simulate API Call
                                                                    try {
                                                                        // await safeInvoke('send_remediation_request', { signalId: caseDetail.signal.signal_id });
                                                                        alert("이 화면에서 조치 대기로 표시했습니다. 저장이나 메일 발송은 하지 않았습니다.");

                                                                        // Optimistic UI Update
                                                                        const updatedSignal = { ...caseDetail.signal, status: 'Pending Remediation' };
                                                                        setCaseDetail({ ...caseDetail, signal: updatedSignal });
                                                                        setSignals(prev => prev.map(s => s.signal_id === updatedSignal.signal_id ? updatedSignal : s));
                                                                    } catch (e) {
                                                                        alert(e);
                                                                    }
                                                                }
                                                            }}
                                                            className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-black font-black text-xs rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
                                                        >
                                                            <FileText size={14} />  조치 대기로 표시 (예시)
                                                        </button>
                                                        <p className="text-[9px] text-amber-500/70 mt-2 text-center font-bold">
                                                            
                                                            화면 동작을 보여주는 예시입니다. 요청을 저장하거나 메일을 보내지는 않습니다.
                                                        </p>
                                                    </div>
                                                )}

                                                {caseDetail.signal.status !== 'NeedsEvidence' && (
                                                    <div className="pt-2 border-t border-white/5 flex items-center gap-2">
                                                        <Info size={10} className="text-slate-600" />
                                                        
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </section>

                                    {/* Related Artifacts */}
                                    {caseDetail.related_tx_data.length > 0 && (
                                        <section className="pt-6 border-t border-white/5">
                                            <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-4 block">연결된 근거 자료</label>
                                            <div className="bg-black/40 p-5 rounded-2xl font-mono text-[10px] text-slate-500 space-y-1.5 overflow-x-auto">
                                                {caseDetail.related_tx_data.map((item, idx) => (
                                                    <div key={idx} className="flex gap-3">
                                                        <span className="opacity-30">[{idx}]</span>
                                                        <span className="truncate">{item}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="h-[600px] flex flex-col items-center justify-center bg-white/5 rounded-[32px] border border-dashed border-white/10">
                                <RefreshCw className="animate-spin text-blue-500 mb-4" size={24} />
                                <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest">자료를 불러오고 있습니다.</p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* 하단 텔레메트리 바 */}
            
        </div>
    );
}

function StatCard({ title, value, icon, trend, sub }: any) {
    return (
        <div className="bg-white/5 border border-white/10 p-6 rounded-3xl shadow-xl hover:bg-white/[0.07] transition-all">
            <div className="flex justify-between items-start mb-4">
                <div className="p-2 border border-white/10 rounded-xl bg-white/5 text-blue-400">
                    {icon}
                </div>
                {trend && (
                    <span className={`flex items-center text-[10px] font-black uppercase ${trend === 'up' ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {trend === 'up' ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}  사용 중
                    </span>
                )}
            </div>
            <h4 className="text-[10px] font-black text-slate-500 tracking-[0.2em] uppercase mb-1">{title}</h4>
            <div className="text-3xl font-black text-white tracking-tighter mb-2">{value}</div>
            <p className="text-[10px] text-slate-500 font-bold uppercase">{sub}</p>
        </div>
    );
}

function StatusBadge({ status }: { status: string }) {
    const styles: Record<string, string> = {
        'Confirmed': 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
        'Dismissed': 'bg-slate-500/20 text-slate-400 border-slate-500/30',
        'Pending': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
        'Processing': 'bg-blue-500/20 text-blue-400 border-blue-500/30',
        'Processed (Auto-Dismissed)': 'bg-slate-500/10 text-slate-500 border-white/5',
        'Processed (Unclassified:NoRule)': 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    };
    return (
        <span className={`px-2 py-1 rounded-md text-[9px] font-black uppercase border tracking-widest ${styles[status] || styles['Pending']}`}>
            {statusLabel(status)}
        </span>
    );
}

function DetailPanel({ detail }: { detail: CaseDetail }) {
    return (
        <div className="bg-white/5 border border-white/10 rounded-3xl overflow-hidden shadow-2xl animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="p-6 border-b border-white/5 bg-white/[0.02] flex justify-between items-center">
                <h3 className="font-black text-white text-sm tracking-widest uppercase">상세 분석 결과</h3>
                <X size={16} className="text-slate-600 cursor-pointer" />
            </div>

            <div className="p-6 space-y-8">
                {/* 1. Observation (The Detective) */}
                <div>
                    <label className="text-[10px] font-black text-blue-500 uppercase tracking-widest block mb-3 flex items-center gap-2">
                        <Search size={12} />  확인된 내용
                    </label>
                    <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                        <p className="text-sm font-bold text-white leading-relaxed">{plainAuditText(detail.signal.observation)}</p>
                        <div className="flex gap-4 mt-3">
                            <div className="text-[10px] font-mono text-slate-500">점수: {detail.signal.anomaly_score.toFixed(2)}</div>
                            <div className="text-[10px] font-mono text-slate-500">자료 출처: {detail.signal.source}</div>
                        </div>
                    </div>
                </div>

                {/* 2. Rule Evaluation (The Judge) */}
                <div>
                    <label className="text-[10px] font-black text-emerald-500 uppercase tracking-widest block mb-3 flex items-center gap-2">
                        <ShieldCheck size={12} />  적용한 점검 기준
                    </label>
                    <div className="space-y-3">
                        {detail.adjudications.length === 0 ? (
                            <div className="text-[10px] text-slate-600 italic px-4">점검 기준 적용 기록이 없습니다.</div>
                        ) : (
                            detail.adjudications.map((adj, idx) => (
                                <div key={idx} className="bg-emerald-500/5 p-4 rounded-2xl border border-emerald-500/10">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="text-xs font-black text-white tracking-tight">{adj.rule_id}</div>
                                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${adj.result === 'Match' ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-400'}`}>
                                            {adj.result === 'Match' ? '확인 필요' : '특이사항 없음'}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-emerald-100/70 mb-2 font-medium">적용 기준: {adj.criterion}</p>
                                    
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* 3. Verdict (The Sentence) */}
                <div>
                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-3 flex items-center gap-2">
                        <ShieldAlert size={12} />  검토 결과
                    </label>
                    <div className={`p-4 rounded-2xl border ${detail.signal.status === 'Confirmed' ? 'bg-rose-500/10 border-rose-500/20' : 'bg-slate-500/10 border-white/10'}`}>
                        <div className="text-xs font-black text-white mb-1 uppercase tracking-tight">최종 상태: {statusLabel(detail.signal.status)}</div>
                        <p className="text-[11px] text-slate-400 font-bold">{detail.signal.verdict_title || "아직 검토 결과를 정하지 않았습니다."}</p>
                    </div>
                </div>

                {/* Related Data Snippet */}
                {detail.related_tx_data.length > 0 && (
                    <div className="pt-4 border-t border-white/5">
                        <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest block mb-3">근거 자료</label>
                        <div className="bg-black/20 p-4 rounded-xl font-mono text-[10px] text-slate-500 space-y-1 overflow-x-auto truncate">
                            {detail.related_tx_data.map((item, idx) => (
                                <div key={idx}>[{idx}] {item}</div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function TelemetryItem({ label, value, status }: { label: string, value: string, status: 'good' | 'warn' | 'bad' }) {
    return (
        <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-500 font-bold">{label}</span>
            <div className="flex items-center gap-2">
                <span className="text-white font-medium">{value}</span>
                <div className={`w-1.5 h-1.5 rounded-full ${status === 'good' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </div>
        </div>
    );
}

const ListIcon = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square" strokeLinejoin="miter" className="text-blue-500">
        <line x1="8" y1="6" x2="21" y2="6"></line>
        <line x1="8" y1="12" x2="21" y2="12"></line>
        <line x1="8" y1="18" x2="21" y2="18"></line>
        <line x1="3" y1="6" x2="3.01" y2="6"></line>
        <line x1="3" y1="12" x2="3.01" y2="12"></line>
        <line x1="3" y1="18" x2="3.01" y2="18"></line>
    </svg>
);
