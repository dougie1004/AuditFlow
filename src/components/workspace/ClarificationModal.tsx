import { userError, displayDateTime } from '../../lib/audit-language';
import React, { useState, useEffect, useRef } from 'react';
import { safeInvoke } from '../../lib/tauri-bridge';
import { MessageSquare, Send, X, Clock, CheckCircle, AlertCircle } from 'lucide-react';

interface Clarification {
    id: string;
    question: string;
    answer: string | null;
    status: 'PENDING' | 'ANSWERED' | 'RESOLVED';
    created_at: string;
    answered_at: string | null;
    auditee_dept: string;
}

interface ClarificationModalProps {
    issueId: number;
    issueTitle: string;
    onClose: () => void;
}

export const ClarificationModal: React.FC<ClarificationModalProps> = ({ issueId, issueTitle, onClose }) => {
    const [clarifications, setClarifications] = useState<Clarification[]>([]);
    const [newQuestion, setNewQuestion] = useState('');
    const [dept, setDept] = useState('영업팀');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const alive = useRef(true);

    const fetchClarifications = async () => {
        try {
            const data = await safeInvoke<Clarification[]>('get_clarifications_by_issue', { issueId });
            if (alive.current) setClarifications(data);
        } catch (err) {
            if (alive.current) setError(`불러오기 실패: ${userError(err)}`);
        }
    };

    useEffect(() => {
        alive.current = true;
        fetchClarifications();
        return () => { alive.current = false; };
    }, [issueId]);

    const handleSendRequest = async () => {
        if (!newQuestion.trim()) return;
        setIsLoading(true);
        try {
            await safeInvoke('create_clarification_request', { 
                issueId, 
                question: newQuestion, 
                auditeeDept: dept 
            });
            setNewQuestion('');
            await fetchClarifications();
        } catch (err) {
            alert("요청을 저장하지 못했습니다. " + userError(err));
        } finally {
            setIsLoading(false);
        }
    };

    const saveAnswer = async (requestId: string) => {
        const answer = answers[requestId]?.trim();
        if (!answer) return;
        setIsLoading(true); setError(null);
        try {
            await safeInvoke('submit_clarification_answer', { requestId, answer });
            await fetchClarifications();
        } catch (err) { if (alive.current) setError(`답변 저장 실패: ${userError(err)}`); }
        finally { if (alive.current) setIsLoading(false); }
    };

    return (
        <div role="dialog" aria-modal="true" aria-label="소명 확인" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-[#1A2333] border border-white/10 w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                {/* Header */}
                <div className="p-8 border-b border-white/5 flex justify-between items-start bg-gradient-to-r from-blue-600/10 to-transparent">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <MessageSquare className="text-blue-400 w-5 h-5" />
                            <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">소명 내용</span>
                        </div>
                        <h2 className="text-xl font-black text-white tracking-tight leading-tight">
                            {issueTitle}
                        </h2>
                        <p className="text-slate-500 text-xs mt-1 font-medium">질문과 담당자에게 받은 답변을 기록하세요.</p>
                    </div>
                    <button aria-label="소명 창 닫기" onClick={onClose} className="p-2 hover:bg-white/5 rounded-full text-slate-500 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                {/* Content - Chat-like history */}
                <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                    {error && <p role="alert" className="text-red-300">{error}</p>}
                    {clarifications.length === 0 && !error ? (
                        <div className="py-12 text-center">
                            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/5">
                                <Clock className="text-slate-600" />
                            </div>
                            <p className="text-slate-600 font-bold uppercase tracking-widest text-xs">아직 작성한 소명 요청이 없습니다.</p>
                        </div>
                    ) : (
                        clarifications.map((c) => (
                            <div key={c.id} className="space-y-4 animate-in slide-in-from-bottom-2 duration-500">
                                {/* Question (Auditor) */}
                                <div className="flex flex-col items-end">
                                    <div className="bg-blue-600 text-white p-5 rounded-3xl rounded-tr-none max-w-[85%] shadow-lg shadow-blue-900/20">
                                        <p className="text-sm font-bold leading-relaxed">{c.question}</p>
                                        <div className="mt-3 flex items-center gap-2 text-[10px] opacity-60 font-black">
                                            <span>요청 부서: {c.auditee_dept}</span>
                                            <span>•</span>
                                            <span>{displayDateTime(c.created_at)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Answer (Auditee) */}
                                {c.answer ? (
                                    <div className="flex flex-col items-start">
                                        <div className="bg-white/5 border border-white/10 text-slate-200 p-5 rounded-3xl rounded-tl-none max-w-[85%]">
                                            <div className="flex items-center gap-2 mb-2 text-[10px] font-black text-emerald-500 uppercase tracking-widest">
                                                <CheckCircle size={12} />  담당 부서 답변
                                            </div>
                                            <p className="text-sm font-medium leading-relaxed">{c.answer}</p>
                                            <div className="mt-3 text-[10px] text-slate-600 font-black">
                                                {displayDateTime(c.answered_at)}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-start">
                                        <div className="bg-amber-500/5 border border-amber-500/20 text-amber-500/60 p-4 rounded-2xl flex items-center gap-3 italic text-xs font-bold">
                                            <Clock size={14} className="animate-pulse" />  아직 답변이 없습니다.
                                        </div>
                                        <label className="mt-3 w-full text-xs text-slate-400">담당자에게 받은 답변
                                            <textarea aria-label={`소명 답변 ${c.id}`} value={answers[c.id] || ''}
                                                onChange={event => setAnswers(prev => ({ ...prev, [c.id]: event.target.value }))}
                                                className="mt-2 w-full rounded-xl bg-black/30 p-3 text-sm text-white" />
                                        </label>
                                        <button disabled={isLoading || !answers[c.id]?.trim()} onClick={() => saveAnswer(c.id)}
                                            className="mt-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50">답변 저장</button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>

                {/* Footer - Input */}
                <div className="p-8 bg-black/20 border-t border-white/5">
                    <div className="flex gap-4 mb-4">
                        <select aria-label="소명 대상 부서"
                            value={dept} 
                            onChange={(e) => setDept(e.target.value)}
                            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs font-black text-slate-400 outline-none focus:border-blue-500/50 transition-all"
                        >
                            <option value="영업팀">영업팀</option>
                            <option value="재무팀">재무팀</option>
                            <option value="인사팀">인사팀</option>
                            <option value="IT운영팀">IT운영팀</option>
                        </select>
                        <span className="text-[10px] font-black text-slate-600 uppercase self-center tracking-widest">답변을 요청할 부서</span>
                    </div>
                    <div className="relative">
                        <textarea
                            value={newQuestion}
                            onChange={(e) => setNewQuestion(e.target.value)}
                            aria-label="소명 질문"
                            placeholder="담당자에게 확인할 내용을 적어 주세요."
                            className="w-full bg-black/40 border border-white/10 rounded-2xl p-5 pr-16 text-sm text-white placeholder:text-slate-700 outline-none focus:border-blue-500/50 transition-all resize-none h-24 font-medium"
                        />
                        <button 
                            aria-label="소명 요청 남기기"
                            onClick={handleSendRequest}
                            disabled={isLoading || !newQuestion.trim()}
                            className="absolute right-4 bottom-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white p-3 rounded-xl transition-all shadow-xl shadow-blue-900/40 active:scale-95"
                        >
                            <Send size={20} />
                        </button>
                    </div>
                </div>
            </div>
            <style dangerouslySetInnerHTML={{ __html: `
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
            `}} />
        </div>
    );
};
