import { statusLabel } from '../lib/audit-language';
import { Link, useLocation } from "react-router-dom";
import { safeInvoke } from "../lib/tauri-bridge";
import {
    LayoutDashboard,
    Upload,
    Activity,
    Box,
    CreditCard,
    FileText,
    Briefcase,
    ShieldAlert,
    Settings,
    LogOut,
    BookOpen, // Added BookOpen for Knowledge Base
    Bot, // Added Bot for AI Assistant
    Sparkles,
    ArrowRight
} from "lucide-react";

const menuItems = [
    { path: "/", label: "감사 현황", icon: LayoutDashboard },
    { path: "/upload", label: "자료 올리기", icon: Upload },
    { path: "/tasks", label: "자료 검토", icon: Briefcase },
    { path: "/issues", label: "검토 사항과 소명", icon: ShieldAlert },
    { path: "/scenarios", label: "점검 기준", icon: Activity },
    { path: "/process", label: "업무 절차 점검", icon: Activity },
    { path: "/production", label: "운영 위험 살펴보기", icon: Box },
    { path: "/corp-card", label: "법인카드 점검", icon: CreditCard },
    { path: "/ai-assistant", label: "AI에게 질문", icon: Bot },
    { path: "/knowledge-base", label: "참고 자료", icon: BookOpen },
    { path: "/report", label: "감사 보고서", icon: FileText },
    { path: "/history", label: "감사 이력", icon: BookOpen }, // Added Audit History
];

const ActiveAuditWidget = () => {
    // This would typically come from a context or API
    // For now, we mock the concept of "Multiple Active Sessions" as requested
    const auditSessions = [
        { id: '2025-Legal', name: "법무팀 연간 감사", status: 'Active', updated: '2m ago' },
        { id: '2025-Sales', name: "국내영업본부 감사", status: 'Escalated', updated: '1h ago' },
        { id: '2024-Closing', name: "2024년 결산 감사", status: 'Reviewing', updated: '1d ago' }
    ];

    return (
        <div className="mb-6 px-4">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 flex justify-between items-center">
                <span>선택한 프로젝트</span>
                <span className="text-blue-400 cursor-pointer hover:text-blue-300">+ 프로젝트 만들기</span>
            </div>
            <div className="space-y-2">
                {auditSessions.map(session => (
                    <div key={session.id} className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-3 hover:bg-slate-800 hover:border-blue-500/30 transition-all cursor-pointer group">
                        <div className="flex justify-between items-start mb-1">
                            <span className="text-xs font-bold text-slate-200 group-hover:text-white truncate max-w-[140px]">{session.name}</span>
                            <div className={`w-1.5 h-1.5 rounded-full ${session.status === 'Active' ? 'bg-amber-500 animate-pulse' :
                                session.status === 'Escalated' ? 'bg-rose-500' : 'bg-blue-400'
                                }`} />
                        </div>
                        <div className="flex justify-between items-center text-[9px]">
                            <span className={`${session.status === 'Escalated' ? 'text-rose-400' : 'text-slate-500'
                                }`}>{statusLabel(session.status)}</span>
                            <span className="text-slate-600 font-mono">{session.updated}</span>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default function Sidebar() {
    const location = useLocation();

    return (
        <div style={{ width: "260px", background: "#1e293b", color: "white", height: "100vh", display: "flex", flexDirection: "column", padding: "20px 0", flexShrink: 0 }}>
            <div style={{ padding: "0 24px 20px", textAlign: "center" }}>
                <h1 style={{ fontSize: "20px", fontWeight: "900", color: "#3b82f6", margin: 0, letterSpacing: "-0.5px" }}>AuditFlow <span className="text-slate-500 font-light">감사 업무 도우미</span></h1>
                <p className="text-[9px] text-slate-500 mt-1 uppercase tracking-widest">자료 확인부터 보고서 작성까지</p>
                
                <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800/80 border border-slate-700 rounded-full group cursor-pointer hover:border-indigo-500/50 transition-all">
                    <Sparkles size={10} className="text-indigo-400 group-hover:animate-pulse" />
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">기본 요금제</span>
                    <ArrowRight size={8} className="text-slate-600 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                </div>
            </div>

            <ActiveAuditWidget />

            <div className="px-4 mb-2">
                <div className="h-px bg-slate-700/50 w-full" />
            </div>

            <nav style={{ flex: 1, padding: "0 12px", overflowY: "auto" }}>
                {menuItems.map((item) => (
                    <Link
                        key={item.path}
                        to={item.path}
                        style={{
                            display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", borderRadius: "8px",
                            color: location.pathname === item.path ? "white" : "#94a3b8",
                            background: location.pathname === item.path ? "#334155" : "transparent",
                            textDecoration: "none", marginBottom: "4px", transition: "0.2s"
                        }}
                    >
                        <item.icon size={20} />
                        <span style={{ fontSize: "14px", fontWeight: "500" }}>{item.label}</span>
                    </Link>
                ))}
            </nav>

            <div style={{ padding: "20px 24px", borderTop: "1px solid #334155" }}>
                <div
                    onClick={async () => {
                        if (confirm("저장 공간을 정리할까요? 임시 파일을 지우며 약 10초가 걸립니다.")) {
                            try {
                                const res = await safeInvoke('optimize_database');
                                const count = await safeInvoke('clean_temp_files');
                                alert(`저장 공간을 정리했습니다.\n${res}\n지운 임시 파일: ${count}개`);
                            } catch (e) {
                                alert("저장 공간을 정리하지 못했습니다: " + e);
                            }
                        }
                    }}
                    style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px", cursor: "pointer", color: "#f59e0b" }}
                >
                    <Activity size={18} /> <span style={{ fontSize: "14px" }}>저장 공간 정리</span>
                </div>
                <div
                    onClick={async () => {
                        const status = await safeInvoke<string>('get_gemini_api_key').catch(() => "미설정");
                        const newKey = prompt(`Gemini 연결 키를 입력해 주세요.\n현재 상태: ${status}\n\n취소하면 기존 설정을 유지합니다.`, "");
                        if (newKey !== null && newKey.trim() !== "") {
                            try {
                                await safeInvoke('set_gemini_api_key', { key: newKey.trim() });
                                alert("AI 연결 설정을 저장했습니다.");
                            } catch (e) {
                                alert("저장하지 못했습니다: " + e);
                            }
                        }
                    }}
                    style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px", cursor: "pointer", color: "#94a3b8" }}
                >
                    <Settings size={18} /> <span style={{ fontSize: "14px" }}>AI 연결 설정</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", cursor: "pointer", color: "#ef4444" }}>
                    <LogOut size={18} /> <span style={{ fontSize: "14px" }}>로그아웃</span>
                </div>
            </div>
        </div>
    );
}