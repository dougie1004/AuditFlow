import { categoryLabel } from '../lib/audit-language';
import React, { useState, useEffect } from 'react';
import { safeInvoke } from "../lib/tauri-bridge";
import { open } from '@tauri-apps/plugin-dialog';
import {
    Upload, Book, FileText, CheckCircle, RefreshCw, Globe,
    Shield, TrendingUp, Trash2, Info,
    Search, Lock
} from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';

interface KnowledgeDoc {
    id: number;
    category: string;
    title: string;
    created_at: string;
}

interface GlobalPattern {
    signature: string;
    sector: string;
    frequency: number;
    impact: number;
    last_detected: string;
}

const KnowledgeBase: React.FC = () => {
    const [activeTab, setActiveTab] = useState<'local' | 'global'>('local');
    const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
    const [patterns, setPatterns] = useState<GlobalPattern[]>([]);
    const [learningHistory, setLearningHistory] = useState<Array<{
        id: number;
        issue_id: number;
        scenario_id: string;
        verdict: string;
        rationale: string;
        current_sensitivity: string;
    }>>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const [parent] = useAutoAnimate();

    useEffect(() => {
        if (activeTab === 'local') fetchDocs();
        else fetchPatterns();
        safeInvoke<typeof learningHistory>('get_learning_history')
            .then(data => { if (Array.isArray(data)) setLearningHistory(data); })
            .catch(() => {});
    }, [activeTab]);

    const fetchDocs = async () => {
        setLoading(true);
        try {
            const data = await safeInvoke<KnowledgeDoc[]>('get_knowledge_docs');
            setDocs(data);
        } catch (error) {
            console.error('Failed to fetch docs:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchPatterns = async () => {
        if (!isAdmin) return;
        setLoading(true);
        try {
            const data = await safeInvoke<GlobalPattern[]>('get_global_patterns');
            setPatterns(data);
        } catch (error) {
            console.error('Failed to fetch patterns:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteDoc = async (id: number) => {
        if (!confirm('이 참고 자료를 삭제할까요?')) return;
        try {
            await safeInvoke('delete_knowledge_doc', { id });
            await fetchDocs();
        } catch (error) {
            console.error('Failed to delete doc:', error);
        }
    };

    const handleUpload = async () => {
        try {
            const selected = await open({
                multiple: false,
                filters: [{ name: "문서", extensions: ['pdf', 'txt', 'md', 'docx', 'pptx', 'xlsx', 'xls', 'csv', 'html'] }]
            });

            if (selected && typeof selected === 'string') {
                setUploading(true);
                await safeInvoke('upload_knowledge_doc', { filePath: selected, category: '외부 참고 자료' });
                await fetchDocs();
                setUploading(false);
            }
        } catch (error) {
            console.error('Upload failed:', error);
            setUploading(false);
        }
    };

    const toggleAdmin = () => {
        setIsAdmin(!isAdmin);
    };

    return (
        <div className="p-10 space-y-10 animate-fade-in text-slate-100 h-full flex flex-col bg-[#0B1221]">
            {/* Header Section */}
            <header className="flex justify-between items-end">
                <div className="space-y-4">
                    <div
                        onClick={toggleAdmin}
                        className="inline-flex items-center gap-2 px-3 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full text-[10px] font-black uppercase tracking-widest text-blue-400 cursor-pointer select-none"
                    >
                        <Shield className="w-3 h-3" />
                        
                        참고 자료 관리
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter flex items-center gap-4 text-white">
                        <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/20">
                            <Book className="w-6 h-6 text-white" />
                        </div>
                        
                        참고 자료
                    </h1>
                    <p className="text-slate-400 max-w-2xl leading-relaxed text-sm">
                        
                        사내 규정과 지난 감사 사례를 모아 점검할 때 참고합니다.
                        {isAdmin && <span className="text-blue-400 font-bold ml-1">관리자 화면</span>}
                    </p>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={handleUpload}
                        disabled={uploading}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl font-black text-xs transition-all shadow-xl shadow-blue-600/20 active:scale-95 disabled:opacity-50"
                    >
                        {uploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        
                        자료 추가
                    </button>
                </div>
            </header>

            {/* Navigation Tabs */}
            <div className="flex gap-2 p-1 bg-slate-900/50 border border-white/5 rounded-2xl w-fit">
                <button
                    onClick={() => setActiveTab('local')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black transition-all ${activeTab === 'local'
                        ? 'bg-slate-800 text-white shadow-xl ring-1 ring-white/10'
                        : 'text-slate-500 hover:text-slate-300'
                        }`}
                >
                    <FileText className="w-4 h-4" />
                    
                    내가 등록한 자료
                </button>

                {isAdmin && (
                    <button
                        onClick={() => setActiveTab('global')}
                        className={`flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black transition-all ${activeTab === 'global'
                            ? 'bg-blue-600 text-white shadow-xl ring-1 ring-white/10'
                            : 'text-slate-500 hover:text-slate-300'
                            }`}
                    >
                        <Globe className="w-4 h-4" />
                        
                        참고할 거래 유형
                    </button>
                )}
            </div>

            {/* Main Content Area */}
            <main className="flex-1 overflow-hidden flex flex-col" ref={parent}>
                {activeTab === 'local' ? (
                    <div className="flex-1 overflow-y-auto pr-2 space-y-6 custom-scrollbar">
                        {/* Self-Learning History */}
                        <div className="bg-slate-900/40 border border-indigo-500/20 p-5 rounded-2xl">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-sm font-bold text-indigo-300">경험 기반 자기학습 이력</h3>
                                <span className="text-xs text-slate-400">누적 판정 {learningHistory.length}건</span>
                            </div>
                            {learningHistory.length === 0 ? (
                                <p className="text-xs text-slate-500">아직 기록된 오탐/확정 학습 이력이 없습니다. 검토 사항에서 판정을 기록하면 여기에 반영됩니다.</p>
                            ) : (
                                <div className="space-y-2 max-h-48 overflow-y-auto">
                                    {learningHistory.slice(0, 8).map(item => (
                                        <div key={item.id} className="flex items-center justify-between gap-2 text-xs bg-slate-950/60 px-3 py-2 rounded-lg border border-white/5">
                                            <span className="text-slate-200 font-medium">[{item.scenario_id || 'GENERAL'}] {item.verdict} — {item.rationale}</span>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-indigo-300">민감도: {item.current_sensitivity}</span>
                                                {item.current_sensitivity !== 'Low' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => safeInvoke('approve_sensitivity_override', { scenarioId: item.scenario_id, newLevel: 'Low' }).then(() => safeInvoke<typeof learningHistory>('get_learning_history').then(d => Array.isArray(d) && setLearningHistory(d))).catch(() => {})}
                                                        className="rounded bg-indigo-600/80 px-2 py-1 text-[11px] text-white hover:bg-indigo-500"
                                                    >
                                                        하향 승인
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => safeInvoke('revert_sensitivity_override', { scenarioId: item.scenario_id }).then(() => safeInvoke<typeof learningHistory>('get_learning_history').then(d => Array.isArray(d) && setLearningHistory(d))).catch(() => {})}
                                                        className="rounded bg-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-600"
                                                    >
                                                        기본값 복원
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        {/* Stats Summary */}
                        <div className="grid grid-cols-4 gap-4">
                            <div className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl">
                                <div className="text-[10px] font-black text-slate-500 uppercase mb-2">등록한 문서</div>
                                <div className="text-2xl font-black text-white">{docs.length}</div>
                            </div>
                            <div className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl">
                                <div className="text-[10px] font-black text-slate-500 uppercase mb-2">최근 수정일</div>
                                <div className="text-2xl font-black text-white">{docs[0]?.created_at.split(' ')[0] || '-'}</div>
                            </div>
                            <div className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl">
                                <div className="text-[10px] font-black text-slate-500 uppercase mb-2">자료 상태</div>
                                <div className="text-2xl font-black text-emerald-400 flex items-center gap-2">
                                    <CheckCircle className="w-6 h-6" />  정리 완료
                                </div>
                            </div>
                            <div className="bg-slate-900/40 border border-white/5 p-5 rounded-2xl">
                                <div className="text-[10px] font-black text-slate-500 uppercase mb-2">분석 기능</div>
                                <div className="text-2xl font-black text-blue-400">참고 자료 검색</div>
                            </div>
                        </div>

                        {/* List Section */}
                        <div className="bg-slate-900/40 border border-white/5 rounded-3xl overflow-hidden">
                            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                                <h3 className="text-sm font-black text-white uppercase tracking-tight flex items-center gap-2">
                                    <Search className="w-4 h-4 text-slate-500" />  등록한 참고 자료
                                </h3>
                                <div className="flex gap-2">
                                    <button onClick={fetchDocs} className="p-2 hover:bg-white/5 rounded-lg text-slate-500 transition-all">
                                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                                    </button>
                                </div>
                            </div>

                            <div className="p-2">
                                {docs.length === 0 ? (
                                    <div className="p-20 text-center space-y-4">
                                        <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-slate-600">
                                            <Info className="w-8 h-8" />
                                        </div>
                                        <div className="text-slate-400 font-bold">등록한 참고 자료가 없습니다.</div>
                                        <button onClick={handleUpload} className="text-blue-400 text-xs font-black underline underline-offset-4">문서 올리기</button>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-white/5">
                                        {docs.map((doc) => (
                                            <div key={doc.id} className="p-4 flex items-center justify-between hover:bg-white/[0.02] transition-all group">
                                                <div className="flex items-center gap-4 flex-1 min-w-0">
                                                    <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-slate-500 group-hover:bg-blue-600/20 group-hover:text-blue-400 transition-all flex-shrink-0">
                                                        <FileText className="w-5 h-5" />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="text-sm font-black text-slate-200 group-hover:text-white transition-all truncate">{doc.title}</div>
                                                        <div className="flex items-center gap-3 mt-1">
                                                            <span className="text-[10px] font-black text-blue-500 uppercase px-1.5 py-0.5 bg-blue-500/10 rounded-md border border-blue-500/20">
                                                                {categoryLabel(doc.category)}
                                                            </span>
                                                            <span className="text-[10px] font-bold text-slate-600">{doc.created_at}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-4 opacity-0 group-hover:opacity-100 transition-all">
                                                    <div className="text-[10px] font-black text-emerald-500 flex items-center gap-1">
                                                        <CheckCircle className="w-3 h-3" />  사용 가능
                                                    </div>
                                                    <button
                                                        onClick={() => handleDeleteDoc(doc.id)}
                                                        className="p-2 text-slate-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                                                        title="참고 자료 삭제"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex-1 overflow-y-auto space-y-6 animate-slide-in">
                        <div className="bg-gradient-to-br from-blue-900/40 to-indigo-900/40 p-8 rounded-[32px] border border-blue-500/20 shadow-2xl relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-8 opacity-10">
                                <Globe size={120} />
                            </div>
                            <div className="relative z-10 max-w-2xl">
                                <div className="flex items-center gap-3 mb-6">
                                    <Globe className="text-blue-400" size={32} />
                                    <h3 className="text-2xl font-black text-white tracking-tight uppercase italic">공통 참고 유형</h3>
                                </div>
                                <p className="text-base text-slate-300 leading-relaxed mb-6 font-medium">
                                    
                                    여러 업무에서 참고할 수 있는 거래 유형을 살펴봅니다.
                                    <span className="text-blue-400 font-black">  개인정보를 제외하고 정리</span>  한 거래 특징을 참고합니다. 원본 자료의 개인정보는 따로 확인해 주세요.
                                </p>
                                <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/5 rounded-xl border border-white/10 text-xs font-black text-slate-400">
                                    <Lock className="w-3 h-3 text-emerald-400" />  AuditFlow 참고 자료
                                </div>
                            </div>
                        </div>

                        <div className="bg-slate-900/40 border border-white/5 rounded-3xl overflow-hidden">
                            <div className="p-6 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                                <h3 className="text-sm font-black text-white uppercase tracking-tight flex items-center gap-2">
                                    <Shield className="w-4 h-4 text-emerald-500" />  주의해서 볼 거래 유형
                                </h3>
                                <button onClick={fetchPatterns} className="p-2 hover:bg-white/5 rounded-lg text-slate-500 transition-all">
                                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                                </button>
                            </div>

                            <div className="divide-y divide-white/5">
                                {patterns.length === 0 ? (
                                    <div className="p-20 text-center text-slate-500 font-bold">아직 참고할 거래 유형이 없습니다.</div>
                                ) : (
                                    patterns.map((pat, idx) => (
                                        <div key={idx} className="p-6 flex items-center justify-between hover:bg-white/[0.01] transition-all">
                                            <div className="flex items-center gap-6 flex-1">
                                                <div className="w-12 h-12 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-400 border border-emerald-500/20">
                                                    <Shield size={20} />
                                                </div>
                                                <div>
                                                    <div className="text-base font-black text-white">{pat.signature}</div>
                                                    <div className="flex items-center gap-3 mt-1">
                                                        <span className="text-[10px] font-black text-slate-500 uppercase">{pat.sector}  업무 영역</span>
                                                        <span className="w-1 h-1 bg-slate-700 rounded-full"></span>
                                                        <span className="text-[10px] font-bold text-slate-600">확인일: {pat.last_detected}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="text-right">
                                                <div className="inline-flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-500 rounded-xl font-black border border-red-500/20">
                                                    <TrendingUp className="w-4 h-4" />
                                                    {pat.frequency.toLocaleString()}  건 확인
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </main>

            <style dangerouslySetInnerHTML={{
                __html: `
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #334155; }
            `}} />
        </div>
    );
};

export default KnowledgeBase;
