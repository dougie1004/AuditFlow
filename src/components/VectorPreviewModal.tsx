import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { X, ShieldCheck, Eye, Database, ArrowRight } from 'lucide-react';

interface VectorPreviewProps {
    isOpen: boolean;
    onClose: () => void;
    rawText: string;
}

interface VectorPayload {
    evidence_hash: string;
    extracted_signals: string[];
    meta_dimension: Record<string, string>;
    masked_snippet: string | null;
}

const VectorPreviewModal: React.FC<VectorPreviewProps> = ({ isOpen, onClose, rawText }) => {
    const [vectorData, setVectorData] = useState<VectorPayload | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (isOpen && rawText) {
            fetchVector();
        }
    }, [isOpen, rawText]);

    const fetchVector = async () => {
        setLoading(true);
        try {
            const data = await invoke<VectorPayload>('preview_vectorization', { rawText });
            setVectorData(data);
        } catch (error) {
            console.error("Vector preview failed:", error);
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        // Z-Index 9999 to cover sidebar, w-[95vw] to use full screen width
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-[#0f172a] border border-cyan-500/30 rounded-2xl w-[95vw] max-w-7xl shadow-2xl relative overflow-hidden flex flex-col h-[85vh]">

                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-white/10 bg-slate-900/50 shrink-0">
                    <div className="flex items-center gap-3">
                        <ShieldCheck className="w-6 h-6 text-cyan-400" />
                        <div>
                            <h2 className="text-xl font-bold text-white tracking-wide flex items-center gap-3">
                                
                                AI 분석용 정보 미리보기
                                <span className="px-2 py-0.5 text-[10px] font-mono bg-cyan-500/20 text-cyan-300 rounded border border-cyan-500/30 tracking-widest uppercase">
                                    
                                    참고용 미리보기
                                </span>
                            </h2>
                            <p className="text-sm text-slate-400 mt-1">
                                
                                이 화면은 원본에서 추출한 <strong>분석용 정보</strong>를 보여줍니다. 실제 전송 내용은 사용하는 AI 기능에 따라 다를 수 있습니다.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-white/10 rounded-full transition-colors text-slate-400 hover:text-white"
                    >
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-8 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-8 items-stretch overflow-hidden h-full">

                    {/* Left: Raw Data (User View) */}
                    <div className="flex flex-col gap-4 min-w-0 h-full overflow-hidden">
                        <div className="flex items-center gap-2 text-rose-400 font-semibold mb-2 shrink-0">
                            <Database className="w-4 h-4" />
                            <span>원본 자료</span>
                        </div>
                        <div className="bg-slate-900/80 p-6 rounded-xl border border-rose-500/20 shadow-inner h-full font-mono text-sm text-slate-300 leading-relaxed whitespace-pre-wrap break-all overflow-y-auto custom-scrollbar relative group">
                            {rawText}
                            <div className="absolute inset-0 bg-rose-500/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl pointer-events-none" />
                        </div>
                        <div className="text-xs text-rose-500/70 text-center shrink-0">
                            
                            AI 기능을 사용하기 전 개인정보 가림 설정과 전송 내용을 확인해 주세요.
                        </div>
                    </div>
                    {/* Center: Transformation Arrow */}
                    <div className="flex flex-col items-center justify-center gap-4 text-slate-500">
                        <div className="h-full w-px bg-gradient-to-b from-transparent via-white/10 to-transparent absolute left-1/2 -z-10" />
                        <div className="p-3 rounded-full bg-slate-800 border border-slate-700 shadow-xl z-10 animate-pulse">
                            <ArrowRight className="w-6 h-6 text-cyan-400" />
                        </div>
                        <span className="text-xs font-mono tracking-widest uppercase">분석용 정보 추출</span>
                    </div>

                    {/* Right: Vector Data (AI View) */}
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-2 text-cyan-400 font-semibold mb-2">
                            <Eye className="w-4 h-4" />
                            <span>AI 분석에 참고할 정보</span>
                        </div>

                        {loading ? (
                            <div className="bg-slate-900/80 p-5 rounded-xl border border-cyan-500/20 h-full flex items-center justify-center">
                                <div className="animate-spin w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full" />
                            </div>
                        ) : vectorData ? (
                            <div className="bg-slate-900/80 p-5 rounded-xl border border-cyan-500/20 h-full flex flex-col gap-4 font-mono text-sm overflow-y-auto">
                                {/* 1. Signals */}
                                <div>
                                    <div className="text-xs text-slate-500 uppercase mb-2">추출한 정보</div>
                                    <div className="flex flex-wrap gap-2">
                                        {vectorData.extracted_signals.length > 0 ? (
                                            vectorData.extracted_signals.map((sig, idx) => {
                                                let style = "bg-cyan-500/10 text-cyan-300 border-cyan-500/30";
                                                if (sig.startsWith("TIME:")) style = "bg-amber-500/10 text-amber-400 border-amber-500/30";
                                                else if (sig.startsWith("CTX:")) style = "bg-purple-500/10 text-purple-400 border-purple-500/30";
                                                else if (sig.startsWith("LOCATION:")) style = "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
                                                else if (sig.startsWith("PATTERN:")) style = "bg-rose-500/10 text-rose-400 border-rose-500/30";
                                                else if (sig.startsWith("AMOUNT_BUCKET:")) style = "bg-blue-500/10 text-blue-300 border-blue-500/30";

                                                return (
                                                    <span key={idx} className={`px-2 py-1 rounded border text-xs ${style}`}>
                                                        {sig}
                                                    </span>
                                                );
                                            })
                                        ) : (
                                            <span className="text-slate-600 italic">뚜렷한 특징을 찾지 못했습니다.</span>
                                        )}
                                    </div>
                                </div>

                                {/* 2. Hash */}
                                <div>
                                    <div className="text-xs text-slate-500 uppercase mb-2">자료 식별값</div>
                                    <div className="break-all text-[10px] text-slate-400 bg-black/30 p-2 rounded">
                                        {vectorData.evidence_hash}
                                    </div>
                                </div>

                                {/* 3. Snippet Check */}
                                <div>
                                    <div className="text-xs text-slate-500 uppercase mb-2">참고한 원문</div>
                                    <div className={`p-2 rounded text-xs border ${vectorData.masked_snippet === null ? 'bg-green-500/10 border-green-500/30 text-green-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                                        {vectorData.masked_snippet === null ? "✅ NONE (Safe)" : "개인정보가 남아 있을 수 있습니다"}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-slate-500 text-center mt-10">자료를 불러오지 못했습니다.</div>
                        )}

                        <div className="text-xs text-cyan-500/70 text-center">
                            
                            이 미리보기만으로 실제 AI 전송 내용을 모두 확인할 수는 없습니다.
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default VectorPreviewModal;
