import { plainAuditText } from '../lib/audit-language';
import { useState, useEffect } from "react";
import { safeInvoke, safeListen } from "../lib/tauri-bridge";
import {
    ArrowRight, ShieldAlert, Cpu, Database,
    Server, Monitor, LayoutDashboard, AlertCircle,
    CheckCircle2, Share2, GitBranch, Terminal, X, Activity
} from "lucide-react";
import { useApp } from "../App";

interface Violation {
    id: string;
    description: string;
    severity: "High" | "Medium" | "Low";
    timestamp: string;
    affected_nodes: string[];
}

interface MiningResult {
    total_nodes: number;
    total_edges: number;
    violation_count: number;
    throughput_avg: string;
    violations: Violation[];
}

interface MockFile {
    name: string;
    type: string;
    size: string;
    path: string;
}

export default function ProcessMonitoring() {
    const { activeProject } = useApp();
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [result, setResult] = useState<MiningResult | null>(null);
    const [progress, setProgress] = useState(0);
    const [mockFiles, setMockFiles] = useState<MockFile[]>([]);
    const [selectedMock, setSelectedMock] = useState<MockFile | null>(null);

    useEffect(() => {
        let unlistenFn: (() => void) | undefined;

        const setupListener = async () => {
            const unlisten = await safeListen("process-mining-progress", (e: any) => {
                setProgress(e.payload);
            });
            unlistenFn = unlisten;
        };

        setupListener();
        return () => { if (unlistenFn) unlistenFn(); };
    }, []);

    const runAnalysis = async () => {
        setIsAnalyzing(true);
        setResult(null);
        try {
            const res: MiningResult = await safeInvoke("analyze_process_mining", { projectType: activeProject || "Default" });
            setResult(res);
        } catch (err) {
            alert(err);
        } finally {
            setIsAnalyzing(false);
        }
    };

    const generateMock = async () => {
        try {
            const res: MockFile[] = await safeInvoke("generate_mining_mock_data");
            setMockFiles(res);
            if (res.length > 0) setSelectedMock(res[0]);
        } catch (err) {
            alert(err);
        }
    };

    return (
        <div className="p-8 md:p-12 space-y-10 bg-[#0B1221] min-h-screen text-slate-300">
            <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <GitBranch className="text-blue-500 w-5 h-5" />
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">업무 처리 이력 확인</span>
                    </div>
                    <h1 className="text-4xl font-black text-white tracking-tighter">업무 절차 점검</h1>
                    <p className="text-slate-500 font-medium">업무 처리 기록을 시간순으로 살펴보고 승인 누락이나 순서가 바뀐 부분을 찾습니다.</p>
                </div>
                <div className="flex gap-4">
                    <button
                        onClick={generateMock}
                        className="bg-white/5 border border-white/10 text-white px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-white/10 transition-all active:scale-95"
                    >
                        
                        예시 자료 만들기
                    </button>
                    <button
                        onClick={runAnalysis}
                        disabled={isAnalyzing}
                        className="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-blue-500 transition-all shadow-xl shadow-blue-900/40 disabled:opacity-50 active:scale-95 flex items-center gap-2"
                    >
                        {isAnalyzing ? <Cpu className="animate-spin w-4 h-4" /> : <Activity className="w-4 h-4" />}
                        {isAnalyzing ? "업무 기록을 점검하고 있습니다." : "업무 처리 순서 점검하기"}
                    </button>
                </div>
            </header>

            {isAnalyzing && (
                <div className="bg-white/5 border border-blue-500/30 p-12 rounded-[40px] animate-in fade-in duration-500 flex flex-col items-center gap-8">
                    <div className="relative">
                        <Cpu size={64} className="text-blue-500 animate-pulse" />
                        <div className="absolute inset-0 bg-blue-500/20 blur-3xl animate-ping rounded-full" />
                    </div>
                    <div className="w-full max-w-xl space-y-4">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-blue-400">
                            <span>업무 처리 순서를 확인하고 있습니다.</span>
                            <span>{progress}%</span>
                        </div>
                        <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${progress}%` }} />
                        </div>
                    </div>
                </div>
            )}

            {result && !isAnalyzing && (
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    {/* Metrics */}
                    <div className="lg:col-span-1 space-y-6">
                        {[
                            { label: "확인이 필요한 항목", value: result.violation_count, color: "text-rose-500", icon: <ShieldAlert /> },
                            { label: "전체 처리 기록", value: result.total_nodes, color: "text-white", icon: <GitBranch /> },
                            { label: "연결된 처리 단계", value: result.total_edges, color: "text-blue-400", icon: <Share2 /> },
                            { label: "평균 처리량", value: result.throughput_avg, color: "text-emerald-400", icon: <Monitor /> }
                        ].map((m, i) => (
                            <div key={i} className="bg-white/5 border border-white/10 p-6 rounded-3xl">
                                <div className="flex justify-between items-start mb-4">
                                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{m.label}</span>
                                    <span className={`${m.color} opacity-20`}>{m.icon}</span>
                                </div>
                                <p className={`text-3xl font-black ${m.color}`}>{m.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Detailed Violations List */}
                    <div className="lg:col-span-3 bg-white/5 border border-white/10 rounded-[32px] overflow-hidden flex flex-col">
                        <div className="p-8 border-b border-white/10 flex justify-between items-center bg-white/5">
                            <h3 className="text-xl font-black text-white flex items-center gap-3">
                                <AlertCircle className="text-rose-500" />  추가로 확인할 처리 단계
                            </h3>
                            <button className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-white transition-colors">
                                <Terminal size={14} />  원본 기록 보기
                            </button>
                        </div>
                        <div className="p-8 space-y-4 overflow-y-auto max-h-[600px] custom-scrollbar">
                            {result.violations.map((v) => (
                                <div key={v.id} className="bg-white/5 border border-white/5 rounded-2xl p-6 hover:border-rose-500/30 transition-all group">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-3">
                                            <span className={`w-2 h-2 rounded-full ${v.severity === 'High' ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'}`} />
                                            <span className="text-xs font-black text-white uppercase tracking-tighter">{v.id}</span>
                                        </div>
                                        <span className="text-[10px] font-bold text-slate-500 font-mono">{v.timestamp}</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-200 leading-relaxed mb-6">{plainAuditText(v.description)}</p>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest mr-2">처리 순서:</span>
                                        {v.affected_nodes.map((node, idx) => (
                                            <div key={idx} className="flex items-center gap-2">
                                                <span className="bg-slate-900 border border-white/10 px-3 py-1.5 rounded-lg text-[10px] font-bold text-slate-400 group-hover:text-blue-400 transition-colors">
                                                    {node}
                                                </span>
                                                {idx < v.affected_nodes.length - 1 && <ArrowRight size={12} className="text-slate-700" />}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {!result && !isAnalyzing && mockFiles.length === 0 && (
                <div className="py-32 flex flex-col items-center justify-center gap-8 border-4 border-dashed border-white/5 rounded-[60px] bg-white/[0.01]">
                    <div className="p-10 bg-white/5 rounded-full text-slate-700">
                        <Monitor size={80} />
                    </div>
                    <div className="text-center space-y-2">
                        <h3 className="text-2xl font-black text-white">아직 분석한 자료가 없습니다.</h3>
                        <p className="text-slate-500 font-medium">업무 기록을 불러오거나 예시 자료로 시작해 보세요.</p>
                    </div>
                </div>
            )}

            {mockFiles.length > 0 && !result && !isAnalyzing && (
                <div className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-6">
                    <h3 className="text-xl font-black text-white flex items-center gap-3">
                        <Database className="text-blue-500" /> 등록된 업무 기록 ({mockFiles.length}건)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {mockFiles.map((file, i) => (
                            <div key={i} className="bg-white/5 border border-white/10 p-6 rounded-2xl hover:bg-white/10 transition-all cursor-pointer group">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="p-3 bg-slate-900 rounded-xl group-hover:bg-blue-600 transition-colors border border-white/5">
                                        <Server size={20} className="text-slate-400 group-hover:text-white" />
                                    </div>
                                    <span className="text-[9px] font-bold text-slate-500">{file.size}</span>
                                </div>
                                <h4 className="font-bold text-slate-200 mb-1">{file.name}</h4>
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{file.type}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}