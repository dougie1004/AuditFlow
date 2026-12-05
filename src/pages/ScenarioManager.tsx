import { scenarioName, scenarioDescription, originLabel, parameterLabel } from '../lib/audit-language';
import { categoryLabel, riskLabel, plainAuditText } from '../lib/audit-language';
import { useState, useEffect } from "react";
import { safeInvoke } from "../lib/tauri-bridge";
import {
    History, Building2, Calendar, BrainCircuit, User,
    Search, Plus, ShieldCheck, Zap, AlertCircle, Database, Download
} from "lucide-react";
import { useLocation } from "react-router-dom";

interface Scenario {
    id: string;
    category: string;
    name: string;
    risk_level: string;
    description: string;
    origin_audit_type: string;
    origin_department: string;
    detected_date: string;
    is_ai_generated: boolean;
}

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={`bg-white/5 rounded-3xl border border-white/10 shadow-sm hover:shadow-xl hover:border-blue-500 transition-all duration-300 overflow-hidden group ${className}`}>{children}</div>
);

const ScenarioCard = ({ 
    s, 
    isAdvancedMode, 
    hasConfig, 
    onOpenCalib 
}: { 
    s: Scenario; 
    isAdvancedMode: boolean; 
    hasConfig: boolean; 
    onOpenCalib: () => void 
}) => (
    <Card className="relative">
        {/* Lineage Badge */}
        <div className={`absolute top-0 right-0 p-6 z-10 flex flex-col items-end gap-2`}>
            {s.is_ai_generated ? (
                <>
                    <div className="flex items-center gap-1.5 bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tight border border-blue-500/20 shadow-sm animate-pulse">
                        <Zap size={10} className="fill-blue-400" />  새 항목
                    </div>
                    <div className="flex items-center gap-1.5 bg-white/5 text-slate-400 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tight border border-white/10">
                        <BrainCircuit size={10} />  AI가 제안한 기준
                    </div>
                </>
            ) : s.origin_audit_type === '시스템 마스터' ? (
                <div className="flex items-center gap-1.5 bg-slate-900 text-white px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tight border border-slate-700">
                    <Database size={10} />  기본 제공 기준
                </div>
            ) : (
                <div className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tight border border-emerald-500/20">
                    <User size={10} />  직접 등록한 기준
                </div>
            )}
        </div>

        <div className="p-8 pb-4">
            <div className="flex items-center gap-2 mb-6">
                <span className="bg-slate-900 text-white px-3 py-1 rounded-lg text-[10px] font-black tracking-widest">{categoryLabel(s.category)}</span>
                <span className={`px-3 py-1 rounded-lg text-[10px] font-black tracking-widest ${s.risk_level === 'High' ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-amber-50 text-amber-600 border border-amber-100'}`}>
                    위험 수준: {riskLabel(s.risk_level)}
                </span>
            </div>

            <h3 className="text-xl font-black text-white tracking-tight mb-4 leading-tight group-hover:text-blue-500 transition-colors">
                {scenarioName(s.id, s.name)}
            </h3>

            <p className="text-sm text-slate-400 font-medium leading-relaxed line-clamp-3 min-h-[4.5rem] mb-6">
                {scenarioDescription(s.id, s.description)}
            </p>
            <div className="flex items-center justify-between mt-auto">
                <span className="text-[10px] font-mono text-slate-600">번호: {s.id}</span>
                
            </div>
        </div>

        {isAdvancedMode && hasConfig && (
            <div className="px-8 pt-4 pb-1 bg-white/[0.02]">
                <button
                    onClick={onOpenCalib}
                    className="w-full bg-blue-600/10 hover:bg-blue-600 border border-blue-500/20 hover:border-blue-500 text-blue-400 hover:text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-sm"
                >
                    <BrainCircuit size={12} />  세부 기준 설정
                </button>
            </div>
        )}

        {/* Detailed Metadata Footer */}
        <div className="px-8 py-6 bg-white/[0.02] border-t border-white/5 grid grid-cols-2 gap-y-4">
            <div className="space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1">
                    <History size={10} />  등록 경로
                </p>
                <p className="text-xs font-bold text-slate-300">{originLabel(s.origin_audit_type)}</p>
            </div>
            <div className="space-y-1">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1">
                    <Building2 size={10} />  업무 영역
                </p>
                <p className="text-xs font-bold text-slate-300">{s.origin_department || '-'}</p>
            </div>
            <div className="space-y-1 col-span-2">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1">
                    <Calendar size={10} />  등록일
                </p>
                <p className="text-xs font-bold text-slate-300">{s.detected_date ? s.detected_date.split(' ')[0] : '-'}</p>
            </div>
        </div>
    </Card>
);

interface MockParam {
    key: string;
    data_type: string;
    default_value: string;
    description?: string;
}

interface MockScenarioConfig {
    id: string;
    name: string;
    domain: string;
    version: string;
    enabled: boolean;
    parameters: MockParam[];
}

export default function ScenarioManager() {
    const location = useLocation();
    const [scenarios, setScenarios] = useState<Scenario[]>([]);
    const [viewMode, setViewMode] = useState<"all" | "category" | "project" | "new" | "risk">("risk");
    const [searchTerm, setSearchTerm] = useState("");
    const [activeFilter, setActiveFilter] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    // 상세 설정 state declarations
    const [isAdvancedMode, setIsAdvancedMode] = useState(false);
    const [mockConfigs, setMockConfigs] = useState<MockScenarioConfig[]>([]);
    const [selectedScenarioForCalib, setSelectedScenarioForCalib] = useState<Scenario | null>(null);
    const [calibValues, setCalibValues] = useState<Record<string, string>>({});

    // Sprint 5A Sensitivity States
    const [globalSensitivity, setGlobalSensitivity] = useState<"Low" | "Normal" | "High">("Normal");
    const [domainSensitivities, setDomainSensitivities] = useState<Record<string, "Inherit" | "Low" | "Normal" | "High">>({
        PROCUREMENT: "Inherit",
        EXPENSE: "Inherit",
        LEDGER: "Inherit",
        FINANCE: "Inherit",
        INVENTORY: "Inherit"
    });
    const [changeReason, setChangeReason] = useState("");
    const [dbOverrides, setDbOverrides] = useState<any[]>([]);
    const [overrideHistory, setOverrideHistory] = useState<any[]>([]);
    const [justification, setJustification] = useState("");

    // Load Mock Registry Configurations
    useEffect(() => {
        fetch("/registry_mock.json")
            .then(res => res.json())
            .then(data => setMockConfigs(data))
            .catch(err => console.error("Failed to load mock configs:", err));
    }, []);

    const loadOverrides = async () => {
        try {
            const overrides = await safeInvoke("get_parameter_overrides");
            setDbOverrides(overrides as any[]);
            const history = await safeInvoke("get_parameter_override_history", { scenarioId: null });
            setOverrideHistory(history as any[]);
        } catch (err) {
            console.error("Failed to load parameter overrides:", err);
        }
    };

    useEffect(() => {
        const glob = dbOverrides.find(o => o.scenario_id === "GLOBAL" && o.parameter_key === "sensitivity")?.parameter_value;
        if (glob) {
            setGlobalSensitivity(glob as any);
        } else {
            setGlobalSensitivity("Normal");
        }

        const newDomains = {
            PROCUREMENT: "Inherit",
            EXPENSE: "Inherit",
            LEDGER: "Inherit",
            FINANCE: "Inherit",
            INVENTORY: "Inherit"
        } as any;

        ["PROCUREMENT", "EXPENSE", "LEDGER", "FINANCE", "INVENTORY"].forEach(dom => {
            const val = dbOverrides.find(o => o.scenario_id === `DOMAIN_${dom}` && o.parameter_key === "sensitivity")?.parameter_value;
            if (val) {
                newDomains[dom] = val;
            }
        });
        setDomainSensitivities(newDomains);
    }, [dbOverrides]);

    const handleOpenCalibration = (s: Scenario) => {
        setSelectedScenarioForCalib(s);
        const config = mockConfigs.find(cfg => cfg.id === s.id);
        if (config) {
            const initialVals: Record<string, string> = {};
            config.parameters.forEach(p => {
                const dbVal = dbOverrides.find(o => o.scenario_id === s.id && o.parameter_key === p.key)?.parameter_value;
                initialVals[p.key] = dbVal !== undefined ? dbVal : p.default_value;
            });
            setCalibValues(initialVals);
            setJustification("");
        }
    };

    const handleSaveCalibration = async () => {
        if (!selectedScenarioForCalib) return;
        if (!justification.trim()) {
            alert("설정을 바꾸는 이유를 적어 주세요. 변경 이력에 함께 남깁니다.");
            return;
        }
        try {
            for (const [key, val] of Object.entries(calibValues)) {
                await safeInvoke("set_parameter_override", {
                    scenarioId: selectedScenarioForCalib.id,
                    parameterKey: key,
                    parameterValue: val,
                    actorId: "user_admin",
                    reason: justification.trim()
                });
            }
            alert(`${scenarioName(selectedScenarioForCalib.id, selectedScenarioForCalib.name)} 설정과 변경 사유를 저장했습니다.`);
            setSelectedScenarioForCalib(null);
            setJustification("");
            loadOverrides();
        } catch (err) {
            alert("저장하지 못했습니다: " + err);
        }
    };

    const handleSaveSensitivitySettings = async () => {
        if (!changeReason.trim()) {
            alert("설정을 바꾸는 이유를 적어 주세요. 변경 이력에 함께 남깁니다.");
            return;
        }

        try {
            await safeInvoke("set_parameter_override", {
                scenarioId: "GLOBAL",
                parameterKey: "sensitivity",
                parameterValue: globalSensitivity,
                actorId: "user_admin",
                reason: changeReason.trim()
            });

            for (const [dom, val] of Object.entries(domainSensitivities)) {
                await safeInvoke("set_parameter_override", {
                    scenarioId: `DOMAIN_${dom}`,
                    parameterKey: "sensitivity",
                    parameterValue: val,
                    actorId: "user_admin",
                    reason: changeReason.trim()
                });
            }

            alert("점검 민감도와 변경 사유를 저장했습니다.");
            setChangeReason("");
            loadOverrides();
        } catch (err) {
            alert("저장하지 못했습니다: " + err);
        }
    };
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        category: "FSC",
        risk_level: "Medium",
        description: "",
        origin_audit: "",
        origin_dept: "",
        is_ai: false
    });

    const loadScenarios = async () => {
        try {
            const res: Scenario[] = await safeInvoke("get_all_scenarios");
            setScenarios(res);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadScenarios();
        loadOverrides();

        // Handle pre-fill from navigation state
        if (location.state?.prefill) {
            const { name, category, risk_level, description, source, isAI } = location.state.prefill;
            setFormData({
                name: name || "",
                category: category || "FSC",
                risk_level: risk_level || "Medium",
                description: description || "",
                origin_audit: source || "",
                origin_dept: "",
                is_ai: isAI || false
            });
            setIsModalOpen(true);
            // Clear location state to prevent re-opening on refresh
            window.history.replaceState({}, document.title);
        }
    }, [location]);

    const handleImportFromFindings = async () => {
        try {
            const latestAccepted: any = await safeInvoke("get_latest_accepted_finding");
            if (latestAccepted) {
                setFormData({
                    name: `[${categoryLabel(latestAccepted.category)}] 가져온 검토 항목`,
                    category: latestAccepted.category,
                    risk_level: latestAccepted.severity,
                    description: `[확인할 내용]\n${latestAccepted.description}\n\n[근거 자료]\n${latestAccepted.evidence}`,
                    origin_audit: latestAccepted.audit_id || "최근 감사",
                    origin_dept: "",
                    is_ai: false
                });
                alert("최근 검토 항목을 가져왔습니다.");
            } else {
                alert("가져올 수 있는 최근 검토 항목이 없습니다.");
            }
        } catch (err) {
            console.error("가져오지 못했습니다:", err);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await safeInvoke("create_custom_scenario", {
                category: formData.category,
                name: formData.name,
                riskLevel: formData.risk_level,
                description: formData.description,
                originAudit: formData.origin_audit,
                originDept: formData.origin_dept,
                isAi: formData.is_ai
            });
            setIsModalOpen(false);
            setFormData({ name: "", category: "FSC", risk_level: "Medium", description: "", origin_audit: "", origin_dept: "", is_ai: false });
            loadScenarios();
        } catch (err) {
            alert("저장하지 못했습니다: " + err);
        }
    };

    const filtered = scenarios.filter(s => {
        const matchesSearch = scenarioName(s.id, s.name).toLowerCase().includes(searchTerm.toLowerCase()) ||
            scenarioDescription(s.id, s.description).toLowerCase().includes(searchTerm.toLowerCase()) ||
            categoryLabel(s.category).toLowerCase().includes(searchTerm.toLowerCase()) ||
            (s.origin_audit_type && s.origin_audit_type.toLowerCase().includes(searchTerm.toLowerCase()));

        // Active Filter Logic (Context-Aware)
        let matchesFilter = true;
        if (activeFilter) {
            if (viewMode === 'category') {
                matchesFilter = s.category === activeFilter;
            } else if (viewMode === 'project') {
                matchesFilter = (s.origin_audit_type || "기타/사용자정의") === activeFilter;
            } else {
                // Default to risk level filtering for 'risk', 'all', 'new'
                matchesFilter = s.risk_level === activeFilter;
            }
        }

        if (viewMode === "new") return matchesSearch && matchesFilter && s.is_ai_generated;
        return matchesSearch && matchesFilter;
    });

    const groupedByCategory = filtered.reduce((acc, s) => {
        (acc[s.category] = acc[s.category] || []).push(s);
        return acc;
    }, {} as Record<string, Scenario[]>);

    const groupedByProject = filtered.reduce((acc, s) => {
        const proj = s.origin_audit_type || "기타/사용자정의";
        (acc[proj] = acc[proj] || []).push(s);
        return acc;
    }, {} as Record<string, Scenario[]>);

    const groupedByRisk = ["High", "Medium", "Low"].reduce((acc, r) => {
        acc[r] = filtered.filter(s => s.risk_level === r);
        return acc;
    }, {} as Record<string, Scenario[]>);

    // Dynamic Filter Options Generator
    const getFilterOptions = () => {
        if (viewMode === 'category') {
            const categories = Array.from(new Set(scenarios.map(s => s.category))).sort();
            return {
                label: "전체 업무 영역",
                options: categories.map(c => ({ value: c, label: categoryLabel(c) }))
            };
        }
        if (viewMode === 'project') {
            const projects = Array.from(new Set(scenarios.map(s => s.origin_audit_type || "기타/사용자정의"))).sort();
            return {
                label: "전체 감사 유형",
                options: projects.map(p => ({ value: p, label: originLabel(p) }))
            };
        }
        return {
            label: "전체 위험 수준",
            options: [
                { value: "High", label: "높음" },
                { value: "Medium", label: "보통" },
                { value: "Low", label: "낮음" }
            ]
        };
    };

    const filterConfig = getFilterOptions();

    if (loading) return <div className="h-screen flex items-center justify-center bg-[#0B1221]"><Zap className="animate-pulse text-blue-500 w-12 h-12" /></div>;

    return (
        <div className="p-8 md:p-12 bg-[#0B1221] min-h-screen text-slate-300">
            <div className="max-w-7xl mx-auto">
                {/* Header Area */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
                    <div className="space-y-3">
                        <div className="flex items-center gap-2">
                            <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/20">
                                <ShieldCheck className="text-white" />
                            </div>
                            <span className="text-xs font-black text-blue-500 uppercase tracking-widest">점검 기준</span>
                        </div>
                        <h1 className="text-4xl font-black text-white tracking-tighter">점검 기준</h1>
                        <p className="text-slate-500 text-lg font-medium leading-relaxed max-w-2xl">
                            
                            어떤 거래를 확인할지 정하는 점검 기준을 관리합니다.
                        </p>
                    </div>
                    <div className="flex items-center gap-4">
                        {/* 상세 설정 Toggle Switch */}
                        <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 px-5 py-3.5 rounded-2xl backdrop-blur-sm">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider select-none">상세 설정</label>
                            <button
                                onClick={() => setIsAdvancedMode(!isAdvancedMode)}
                                className={`w-12 h-6.5 rounded-full p-1 transition-all duration-300 relative ${isAdvancedMode ? 'bg-blue-600' : 'bg-slate-800'}`}
                            >
                                <div className={`w-4.5 h-4.5 bg-white rounded-full transition-all duration-300 shadow-md ${isAdvancedMode ? 'translate-x-5.5' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="bg-blue-600 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-blue-500 transition-all active:scale-95 shadow-2xl shadow-blue-900/50"
                        >
                            <Plus size={16} />  점검 기준 추가
                        </button>
                    </div>
                </div>

                {/* View Mode Switching */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6 mb-10 p-3 bg-white/5 rounded-3xl border border-white/10 backdrop-blur-sm">
                    <div className="flex flex-wrap gap-2 p-1 bg-white/5 rounded-2xl overflow-x-auto">
                        {[
                            { id: "risk", label: "위험 수준별", icon: <AlertCircle size={14} className="text-red-500" /> },
                            { id: "all", label: "전체 목록", icon: <History size={14} /> },
                            { id: "new", label: "새 점검 기준", icon: <Zap size={14} className="text-blue-500 fill-blue-500" /> },
                            { id: "category", label: "업무 영역별", icon: <Building2 size={14} /> },
                            { id: "project", label: "감사 유형별", icon: <Calendar size={14} /> }
                        ].map(mode => (
                            <button
                                key={mode.id}
                                onClick={() => {
                                    setViewMode(mode.id as any);
                                    setActiveFilter(null); // Reset filter on mode switch
                                }}
                                className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 whitespace-nowrap shrink-0 ${viewMode === mode.id ? 'bg-blue-600 text-white shadow-sm border border-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                            >
                                {mode.icon}
                                {mode.label}
                            </button>
                        ))}
                        <button
                            onClick={() => { setViewMode("all"); setSearchTerm("기본 제공"); }}
                            className="bg-white/10 text-white px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 hover:bg-white/20 shadow-lg shadow-black/20 whitespace-nowrap shrink-0"
                        >
                            <Database size={14} />
                            
                            기본 점검 기준 <span className="text-blue-400">{scenarios.filter(s => s.origin_audit_type === '시스템 마스터').length}건</span>
                        </button>
                    </div>
                    <div className="flex items-center gap-4 pr-4 flex-1 justify-end">
                        <select
                            value={activeFilter || ""}
                            onChange={(e) => setActiveFilter(e.target.value || null)}
                            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-300 outline-none focus:ring-2 focus:ring-blue-500/20"
                        >
                            <option value="" className="bg-[#0B1221]">{filterConfig.label}</option>
                            {filterConfig.options.map(opt => (
                                <option key={opt.value} value={opt.value} className="bg-[#0B1221]">{opt.label}</option>
                            ))}
                        </select>
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                            <input
                                type="text"
                                placeholder="점검 기준 검색"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="bg-white/5 border border-white/10 rounded-2xl pl-12 pr-6 py-3 text-xs font-bold text-white focus:ring-2 focus:ring-blue-500/20 outline-none w-full shadow-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Advanced Compliance Theme Selector (Sprint 4) */}
                {isAdvancedMode && (
                    <div className="mb-10 p-6 bg-white/5 border border-white/10 rounded-3xl backdrop-blur-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-purple-600/10 border border-purple-500/20 rounded-2xl flex items-center justify-center shadow-lg">
                                <ShieldCheck className="text-purple-400" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-white">관련 규정 선택</h3>
                                <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                    
                                    점검에 참고할 규정 묶음을 선택합니다.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                            {[
                                { id: "ISO37001", label: "ISO 37001 (부패방지)", desc: "구매·경비의 부패 방지 기준" },
                                { id: "COSO", label: "COSO 내부통제", desc: "내부통제와 재무 보고 기준" },
                                { id: "NTS", label: "세무 점검", desc: "법인세와 세무 점검 기준" }
                            ].map(theme => {
                                const isActive = localStorage.getItem("override_compliance_theme") === theme.id;
                                return (
                                    <button
                                        key={theme.id}
                                        type="button"
                                        onClick={() => {
                                            if (isActive) {
                                                localStorage.removeItem("override_compliance_theme");
                                                alert("관련 규정 선택을 해제했습니다.");
                                            } else {
                                                localStorage.setItem("override_compliance_theme", theme.id);
                                                alert(`[${theme.id}] ${theme.label} 컴플라이언스 테마 패키지가 성공적으로 활성화(Apply)되었습니다.`);
                                            }
                                            // Force reload by simply re-fetching scenarios
                                            loadScenarios();
                                        }}
                                        title={theme.desc}
                                        className={`px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all border ${
                                            isActive 
                                                ? 'bg-purple-600 border-purple-500 text-white shadow-lg shadow-purple-900/40' 
                                                : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-300 hover:bg-white/10'
                                        }`}
                                    >
                                        {theme.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Advanced Sensitivity Calibration Panel (Sprint 5A) */}
                {isAdvancedMode && (
                    <div className="mb-10 p-8 bg-white/5 border border-white/10 rounded-3xl backdrop-blur-sm shadow-xl space-y-8">
                        <div className="flex justify-between items-center border-b border-white/10 pb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-blue-600/10 border border-blue-500/20 rounded-2xl flex items-center justify-center shadow-lg">
                                    <BrainCircuit className="text-blue-400" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-white">점검 민감도 조절</h3>
                                    <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                        
                                        점검할 거래의 범위를 조절합니다.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Global Sensitivity Selector */}
                        <div className="space-y-4">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                
                                전체 점검 민감도
                            </label>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {[
                                    { level: "Low", label: "낮음", desc: "정상 거래가 검토 목록에 포함되는 일을 줄입니다." },
                                    { level: "Normal", label: "보통", desc: "기본 설정으로 점검합니다." },
                                    { level: "High", label: "높음", desc: "확인할 거래를 더 넓게 찾습니다." }
                                ].map(item => {
                                    const isSel = globalSensitivity === item.level;
                                    return (
                                        <button
                                            key={item.level}
                                            type="button"
                                            onClick={() => setGlobalSensitivity(item.level as any)}
                                            className={`p-5 rounded-2xl text-left border transition-all duration-300 relative flex flex-col justify-between ${
                                                isSel 
                                                    ? 'bg-slate-800/80 border-blue-500 text-white shadow-lg shadow-blue-500/10' 
                                                    : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
                                            }`}
                                        >
                                            <div className="flex justify-between items-center w-full">
                                                <span className="text-xs font-black tracking-tight">{item.label}</span>
                                                {isSel && <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />}
                                            </div>
                                            <p className="text-[10px] text-slate-400 mt-2 font-medium">{item.desc}</p>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Domain-Specific Selectors */}
                        <div className="space-y-4">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                
                                업무 영역별 민감도
                            </label>
                            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                                {[
                                    { key: "PROCUREMENT", label: "구매" },
                                    { key: "EXPENSE", label: "여비·법인카드" },
                                    { key: "LEDGER", label: "일반 전표" },
                                    { key: "FINANCE", label: "자금" },
                                    { key: "INVENTORY", label: "재고" }
                                ].map(dom => {
                                    const val = domainSensitivities[dom.key];
                                    const effective = val === "Inherit" ? globalSensitivity : val;
                                    return (
                                        <div key={dom.key} className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-4">
                                            <div className="space-y-1">
                                                <h4 className="text-xs font-black text-white tracking-tight">{dom.label}</h4>
                                                <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-md ${
                                                    effective === "Low" ? "bg-emerald-500/10 text-emerald-400" :
                                                    effective === "Normal" ? "bg-blue-500/10 text-blue-400" :
                                                    "bg-orange-500/10 text-orange-400"
                                                }`}>
                                                    {effective} {val === "Inherit" ? "(Global)" : "(Override)"}
                                                </span>
                                            </div>
                                            <select
                                                value={val}
                                                onChange={e => setDomainSensitivities({ ...domainSensitivities, [dom.key]: e.target.value as any })}
                                                className="w-full bg-[#0B1221] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-slate-300 outline-none focus:ring-2 focus:ring-blue-500/20"
                                            >
                                                <option value="Inherit">전체 설정 따르기</option>
                                                <option value="Low">낮음</option>
                                                <option value="Normal">보통</option>
                                                <option value="High">높음</option>
                                            </select>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Change Reason & Save button */}
                        <div className="pt-4 border-t border-white/10 flex flex-col md:flex-row items-end gap-6">
                            <div className="flex-1 space-y-2 w-full">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                                    <AlertCircle size={12} className="text-blue-400" />
                                    
                                    설정을 바꾸는 이유
                                </label>
                                <input
                                    type="text"
                                    value={changeReason}
                                    onChange={e => setChangeReason(e.target.value)}
                                    placeholder="예: 결산 전 비용 거래를 더 자세히 확인하기 위해 민감도를 높임"
                                    className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-xs font-medium text-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all shadow-sm"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleSaveSensitivitySettings}
                                className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all hover:scale-[1.01] active:scale-[0.99] shadow-xl shadow-blue-900/40 w-full md:w-auto shrink-0"
                            >
                                
                                민감도 저장
                            </button>
                        </div>

                        {/* Audit Trail Log History */}
                        {overrideHistory.length > 0 && (
                            <div className="pt-6 border-t border-white/10 space-y-4">
                                <div className="flex items-center gap-2">
                                    <History size={14} className="text-slate-400" />
                                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest">설정 변경 이력</h4>
                                </div>
                                <div className="bg-slate-950/40 border border-white/10 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                                    <table className="w-full text-left border-collapse text-[10px] font-medium text-slate-400">
                                        <thead>
                                            <tr className="bg-white/5 border-b border-white/10 text-[9px] font-black uppercase tracking-wider text-slate-500">
                                                <th className="p-3">시간</th>
                                                <th className="p-3">변경한 사람</th>
                                                <th className="p-3">대상</th>
                                                <th className="p-3">변경</th>
                                                <th className="p-3">사유</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {overrideHistory.map(hist => (
                                                <tr key={hist.id} className="hover:bg-white/[0.02]">
                                                    <td className="p-3 whitespace-nowrap text-slate-500">{hist.changed_at}</td>
                                                    <td className="p-3 font-mono text-blue-400">{hist.actor_id}</td>
                                                    <td className="p-3 font-semibold text-slate-300">{hist.scenario_id}.{hist.parameter_key}</td>
                                                    <td className="p-3">
                                                        <span className="text-slate-500">{hist.old_value || "None"}</span>
                                                        <span className="mx-1 text-slate-600">→</span>
                                                        <span className="text-white font-bold">{hist.new_value}</span>
                                                    </td>
                                                    <td className="p-3 text-slate-400 max-w-xs truncate" title={hist.reason}>{hist.reason}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {viewMode === "all" && filtered.length > 0 && scenarios.filter(s => s.origin_audit_type === '시스템 마스터').length === filtered.length && (
                    <div className="mb-12 p-8 bg-blue-600/10 border border-blue-500/20 rounded-3xl backdrop-blur-md">
                        <div className="flex items-center gap-4 mb-4">
                            <ShieldCheck className="text-blue-500 w-8 h-8" />
                            <h2 className="text-2xl font-black text-white">기본 제공 점검 기준</h2>
                        </div>
                        <p className="text-slate-400 font-medium leading-relaxed">
                            
                            구매·경비·전표 등 업무별 점검 기준을 확인하세요.
                        </p>
                    </div>
                )}
                {/* Content Area based on View Mode */}
                {(viewMode === "all" || viewMode === "new") && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {filtered.map(s => (
                            <ScenarioCard 
                                key={s.id} 
                                s={s} 
                                isAdvancedMode={isAdvancedMode}
                                hasConfig={mockConfigs.some(cfg => cfg.id === s.id)}
                                onOpenCalib={() => handleOpenCalibration(s)}
                            />
                        ))}
                    </div>
                )}

                {viewMode === "risk" && (
                    <div className="space-y-16">
                        {Object.entries(groupedByRisk).map(([risk, items]) => (
                            <div key={risk} className="space-y-6">
                                <div className="flex items-center gap-4">
                                    <h2 className={`text-xl font-black px-4 py-1 rounded-full border-2 ${risk === 'High' ? 'bg-red-500/10 text-red-500 border-red-500/20' : risk === 'Medium' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' : 'bg-blue-500/10 text-blue-500 border-blue-500/20'}`}>
                                        {risk === 'High' ? "위험 수준: 높음" : risk === 'Medium' ? "위험 수준: 보통" : "위험 수준: 낮음"}
                                    </h2>
                                    <div className="flex-1 h-[1px] bg-white/5" />
                                    <span className="text-xs font-black text-slate-400 uppercase tracking-widest">점검 기준 {items.length}개</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                                    {items.map(s => (
                                    <ScenarioCard 
                                        key={s.id} 
                                        s={s} 
                                        isAdvancedMode={isAdvancedMode}
                                        hasConfig={mockConfigs.some(cfg => cfg.id === s.id)}
                                        onOpenCalib={() => handleOpenCalibration(s)}
                                    />
                                ))}
                                </div>
                                {items.length === 0 && (
                                    <div className="text-center py-10 text-slate-400 font-medium">이 위험 수준에 해당하는 점검 기준이 없습니다.</div>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {viewMode === "category" && (
                    <div className="space-y-16">
                        {Object.entries(groupedByCategory).map(([cat, list]) => (
                            <div key={cat} className="space-y-8">
                                <div className="flex items-center gap-4">
                                    <div className="h-px flex-1 bg-white/5" />
                                    <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-3">
                                        <span className="w-2 h-8 bg-blue-600 rounded-full" />
                                        {categoryLabel(cat)} 점검 기준 <span className="text-blue-600 text-sm">{list.length}</span>
                                    </h2>
                                    <div className="h-px flex-1 bg-white/5" />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                                    {list.map(s => (
                                    <ScenarioCard 
                                        key={s.id} 
                                        s={s} 
                                        isAdvancedMode={isAdvancedMode}
                                        hasConfig={mockConfigs.some(cfg => cfg.id === s.id)}
                                        onOpenCalib={() => handleOpenCalibration(s)}
                                    />
                                ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {viewMode === "project" && (
                    <div className="space-y-16">
                        {Object.entries(groupedByProject).map(([proj, list]) => (
                            <div key={proj} className="space-y-8">
                                <div className="flex items-center gap-4">
                                    <div className="h-px flex-1 bg-white/5" />
                                    <div className="bg-white/5 text-white px-6 py-2 rounded-2xl border border-white/10">
                                        <h2 className="text-sm font-black tracking-widest flex items-center gap-3 uppercase">
                                            <Calendar size={14} className="text-blue-400" />
                                            {originLabel(proj)} <span className="text-blue-400">{list.length}건</span>
                                        </h2>
                                    </div>
                                    <div className="h-px flex-1 bg-white/5" />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                                    {list.map(s => (
                                    <ScenarioCard 
                                        key={s.id} 
                                        s={s} 
                                        isAdvancedMode={isAdvancedMode}
                                        hasConfig={mockConfigs.some(cfg => cfg.id === s.id)}
                                        onOpenCalib={() => handleOpenCalibration(s)}
                                    />
                                ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {filtered.length === 0 && (
                    <div className="py-40 text-center">
                        <p className="text-slate-400 font-black text-xl uppercase tracking-widest italic opacity-50">조건에 맞는 점검 기준이 없습니다.</p>
                    </div>
                )}
            </div>

            {/* New Scenario Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6">
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setIsModalOpen(false)} />
                    <div className="bg-[#0B1221] w-full max-w-2xl rounded-3xl shadow-2xl relative border border-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-8 border-b border-white/10 flex justify-between items-center bg-white/5">
                            <div>
                                <h2 className="text-xl font-black text-white tracking-tight">점검 기준 추가</h2>
                                <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">직접 점검 기준을 등록합니다.</p>
                            </div>
                            <div className="flex items-center gap-4">
                                <button
                                    type="button"
                                    onClick={handleImportFromFindings}
                                    title="최근 검토 항목에서 가져오기"
                                    className="flex items-center gap-2 px-3 py-2 bg-purple-600/20 text-purple-400 border border-purple-600/30 rounded-xl text-[10px] font-black uppercase tracking-tight hover:bg-purple-600/30 transition-all"
                                >
                                    <Download size={14} />  검토 항목에서 가져오기
                                </button>
                                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-200 transition-colors">
                                    <Plus size={24} className="rotate-45" />
                                </button>
                            </div>
                        </div>
                        <form onSubmit={handleCreate} className="p-8 space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-2 col-span-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">점검 기준 이름</label>
                                    <input
                                        required
                                        type="text"
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:border-blue-500 transition-all"
                                        placeholder="예: 한 거래처에 반복해서 지급한 현금"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">업무 영역</label>
                                    <select
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none"
                                        value={formData.category}
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                                    >
                                        <option value="FSC" className="bg-[#0B1221]">자금·회계</option>
                                        <option value="HR" className="bg-[#0B1221]">인사·노무</option>
                                        <option value="TRE" className="bg-[#0B1221]">재무</option>
                                        <option value="EXP" className="bg-[#0B1221]">경비·지출</option>
                                        <option value="STP" className="bg-[#0B1221]">구매</option>
                                        <option value="OTC" className="bg-[#0B1221]">판매·채권</option>
                                        <option value="ITG" className="bg-[#0B1221]">IT 관리</option>
                                        <option value="TAX" className="bg-[#0B1221]">세무·공과금</option>
                                        <option value="LEG" className="bg-[#0B1221]">법무·준법</option>
                                        <option value="ETC" className="bg-[#0B1221]">기타</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">위험 수준</label>
                                    <select
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none"
                                        value={formData.risk_level}
                                        onChange={e => setFormData({ ...formData, risk_level: e.target.value })}
                                    >
                                        <option value="High" className="bg-[#0B1221]">높음</option>
                                        <option value="Medium" className="bg-[#0B1221]">보통</option>
                                        <option value="Low" className="bg-[#0B1221]">낮음</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">등록한 프로젝트</label>
                                    <input
                                        type="text"
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:border-blue-500 transition-all"
                                        placeholder="예: 2026 정기감사"
                                        value={formData.origin_audit}
                                        onChange={e => setFormData({ ...formData, origin_audit: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">담당 부서·업무 영역</label>
                                    <input
                                        type="text"
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:border-blue-500 transition-all"
                                        placeholder="예: 영업기획팀"
                                        value={formData.origin_dept}
                                        onChange={e => setFormData({ ...formData, origin_dept: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-2 col-span-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">점검 내용</label>
                                    <textarea
                                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3 font-medium text-white outline-none h-32 resize-none focus:border-blue-500 transition-all placeholder:text-slate-600"
                                        placeholder="어떤 거래를 어떤 기준으로 확인할지 적어 주세요."
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="pt-4 flex gap-4">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-white/5 text-slate-400 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-white/10 transition-all">
                                    
                                    취소
                                </button>
                                <button type="submit" className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-blue-500 transition-all shadow-xl shadow-blue-900/50">
                                    
                                    점검 기준 저장
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            
            {/* Dynamic Calibration Settings Modal (Sprint 3) */}
            {selectedScenarioForCalib && (
                <div className="fixed inset-0 z-[2500] flex items-center justify-center p-6">
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setSelectedScenarioForCalib(null)} />
                    <div className="bg-[#0B1221] w-full max-w-lg rounded-3xl shadow-2xl relative border border-white/10 overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-8 border-b border-white/10 flex justify-between items-center bg-white/5">
                            <div>
                                <h2 className="text-xl font-black text-white tracking-tight">세부 점검 기준</h2>
                                <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">
                                    {scenarioName(selectedScenarioForCalib.id, selectedScenarioForCalib.name)}
                                </p>
                            </div>
                            <button onClick={() => setSelectedScenarioForCalib(null)} className="text-slate-400 hover:text-slate-200 transition-colors">
                                <Plus size={24} className="rotate-45" />
                            </button>
                        </div>
                        <div className="p-8 space-y-6">
                            {mockConfigs.find(cfg => cfg.id === selectedScenarioForCalib.id)?.parameters.map(p => {
                                const currentVal = calibValues[p.key] || p.default_value;
                                return (
                                    <div key={p.key} className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                                {parameterLabel(p.key)}
                                            </label>
                                            <span className="text-xs font-mono font-black text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-lg border border-blue-500/20">
                                                {currentVal}
                                            </span>
                                        </div>
                                        
                                        {/* Dynamic UI Renderer based on Parameter Type */}
                                        {p.data_type === "Int" && (
                                            <div className="flex items-center gap-4">
                                                <input
                                                    type="range"
                                                    min="1"
                                                    max={p.key.includes("window") ? "90" : "20"}
                                                    step="1"
                                                    value={parseInt(currentVal) || 1}
                                                    onChange={e => setCalibValues({ ...calibValues, [p.key]: e.target.value })}
                                                    className="flex-1 accent-blue-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                                                />
                                            </div>
                                        )}

                                        {p.data_type === "Float" && (
                                            <div className="flex items-center gap-4">
                                                <input
                                                    type="range"
                                                    min="0.1"
                                                    max="2.0"
                                                    step="0.05"
                                                    value={parseFloat(currentVal) || 0.1}
                                                    onChange={e => setCalibValues({ ...calibValues, [p.key]: e.target.value })}
                                                    className="flex-1 accent-blue-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                                                />
                                            </div>
                                        )}

                                        {p.data_type === "Boolean" && (
                                            <button
                                                onClick={() => setCalibValues({ ...calibValues, [p.key]: currentVal === "true" ? "false" : "true" })}
                                                className={`w-12 h-6.5 rounded-full p-1 transition-all duration-300 relative ${currentVal === "true" ? 'bg-blue-600' : 'bg-slate-800'}`}
                                            >
                                                <div className={`w-4.5 h-4.5 bg-white rounded-full transition-all duration-300 shadow-md ${currentVal === "true" ? 'translate-x-5.5' : 'translate-x-0'}`} />
                                            </button>
                                        )}

                                        {p.data_type === "String" && (
                                            <input
                                                type="text"
                                                value={currentVal}
                                                onChange={e => setCalibValues({ ...calibValues, [p.key]: e.target.value })}
                                                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-bold text-white outline-none focus:border-blue-500"
                                            />
                                        )}

                                        {p.description && (
                                            <p className="text-[10px] text-slate-500 font-medium">
                                                * {plainAuditText(p.description)}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}

                            {/* Justification Field for Audit Trail */}
                            <div className="space-y-2 pt-4 border-t border-white/5">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                                    <AlertCircle size={10} className="text-blue-400" />
                                    
                                    변경 사유 <span className="text-red-500">*</span>
                                </label>
                                <textarea
                                    value={justification}
                                    onChange={e => setJustification(e.target.value)}
                                    placeholder="설정을 바꾸는 이유를 적어 주세요."
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs font-medium text-white outline-none focus:border-blue-500 h-16 resize-none"
                                />
                            </div>

                            <div className="pt-4 flex gap-4">
                                <button
                                    type="button"
                                    onClick={() => setSelectedScenarioForCalib(null)}
                                    className="flex-1 bg-white/5 text-slate-400 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-white/10 transition-all"
                                >
                                    
                                    취소
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveCalibration}
                                    className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-blue-500 transition-all shadow-xl shadow-blue-900/50"
                                >
                                    
                                    설정 저장
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}