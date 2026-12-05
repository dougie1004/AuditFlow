import { categoryLabel, statusLabel } from '../lib/audit-language';
import React, { useState, useEffect } from 'react';
import { safeInvoke } from "../lib/tauri-bridge";
import { useNavigate } from 'react-router-dom';
import { useApp } from '../App';
import {
    Plus, ClipboardList, Calendar, Target, AlertCircle,
    CheckCircle2, ChevronRight, Hash, ArrowLeft, Loader2, History, X, Download, TrendingUp,
    Clock, Trash2, Building2
} from 'lucide-react';
import { AuditProject, AuditPlan } from '../types';

// Local UI wrapper for Card


const Card = ({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) => (
    <div onClick={onClick} className={`bg-white/5 backdrop-blur-xl rounded-2xl border border-white/10 shadow-sm overflow-hidden ${className}`}>{children}</div>
);

export default function AuditTask() {
    const { activeProject, setActiveProject } = useApp();
    const navigate = useNavigate();
    const [projects, setProjects] = useState<AuditProject[]>([]);
    const [universe, setUniverse] = useState<any[]>([]);
    const [isCreating, setIsCreating] = useState(false);
    const [loading, setLoading] = useState(true);

    // Report State
    const [showReport, setShowReport] = useState(false);
    const [reportPeriod, setReportPeriod] = useState(3);
    const [reportYear, setReportYear] = useState(new Date().getFullYear());
    const [reportData, setReportData] = useState<{
        total_findings: number;
        year_data: { year: string; count: number }[];
        avg_compliance?: number;
    } | null>(null);

    const [reportLoading, setReportLoading] = useState(false);

    const [formData, setFormData] = useState({
        audit_type: '정기진단',
        target_year: String(new Date().getFullYear()),
        target_month: String(new Date().getMonth() + 1).padStart(2, '0'),
        department: '',
        target_period: '',
        execution_period: '',
        audit_scope: '',
        valuation_tier: 'startup',
        entity_id: ''
    });
    const updatePeriod = (field: 'target_period' | 'execution_period', index: 0 | 1, value: string) => {
        setFormData(previous => {
            const dates = previous[field].split(' ~ ');
            dates[index] = value;
            return { ...previous, [field]: `${dates[0] || ''} ~ ${dates[1] || ''}` };
        });
    };
    const [idSuffix, setIdSuffix] = useState("");

    const fetchProjects = async () => {
        setLoading(true);
        try {
            const res: AuditProject[] = await safeInvoke('get_audit_projects');
            setProjects(res);

            // Also fetch universe for the selector
            const u: any[] = await safeInvoke('get_audit_universe');
            setUniverse(u);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const fetchReport = async (year: number, years: number) => {
        setReportLoading(true);
        try {
            const res = await safeInvoke<{
                total_findings: number;
                year_data: { year: string; count: number }[];
                avg_compliance?: number;
            }>('get_annual_performance', { targetYear: year, yearsCount: years });
            setReportData(res);
        } catch (err) {
            console.error(err);
        } finally {
            setReportLoading(false);
        }
    };


    useEffect(() => {
        fetchProjects();
    }, []);

    const generateId = () => {
        const base = `${formData.audit_type}_${formData.target_year}-${formData.target_month}_${formData.department}`;
        return idSuffix ? `${base}_${idSuffix}` : base;
    };

    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null); // 초기화

        const [targetStart, targetEnd] = formData.target_period.split(' ~ ').map(d => d.trim());
        const [executionStart, executionEnd] = formData.execution_period.split(' ~ ').map(d => d.trim());
        const today = new Date().toISOString().split('T')[0];

        const project: AuditProject = {
            id: generateId(),
            title: `${formData.department} ${formData.audit_type} `,
            status: 'Planning',
            progress_pct: 0,
            findings_count: 0,
            risk_score: 0,
            start_date: targetStart || executionStart || today,
            end_date: targetEnd || executionEnd || today,
            lead_auditor: '',
            planning_start: executionStart || today,
            planning_end: executionStart || today,
            fieldwork_start: executionStart || today,
            fieldwork_end: executionEnd || today,
            reporting_start: executionEnd || today,
            reporting_end: executionEnd || today,
            audit_scope: formData.audit_scope,
            audit_type: formData.audit_type,
            created_at: new Date().toISOString(),
            valuation_tier: formData.valuation_tier as 'seed' | 'startup' | 'enterprise',
            entity_id: (formData.entity_id && formData.entity_id !== 'new') ? parseInt(formData.entity_id) : null
        };

        try {
            const projectId = await safeInvoke<string>('create_audit_project', { project });
            setActiveProject(projectId);
            navigate(`/data-upload/${encodeURIComponent(projectId)}`);
            setIsCreating(false);
            setIdSuffix("");
            fetchProjects();
        } catch (err: any) {
            console.error(err);
            const errStr = err.toString();
            if (errStr.includes("UNIQUE constraint failed")) {
                setErrorMsg("같은 프로젝트 번호가 있습니다. '구분 번호 추가'를 누르거나 부서·기간을 바꿔 주세요.");
            } else {
                setErrorMsg("저장하지 못했습니다: " + err);
            }
        }
    };

    const handleDeleteProject = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (!confirm(`'${id}' 프로젝트와 연관된 모든 데이터(파일, 이슈)를 삭제하시겠습니까 ? `)) return;
        try {
            await safeInvoke('delete_audit_project', { projectId: id });
            fetchProjects();
            if (activeProject === id) setActiveProject(null);
        } catch (err) {
            alert("삭제하지 못했습니다: " + err);
        }
    };

    const handleResetDB = async () => {
        if (!confirm("모든 프로젝트와 점검 기준, 검토 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.")) return;
        try {
            await safeInvoke('reset_database');
            fetchProjects();
            setActiveProject(null);
            alert("저장 자료를 삭제했습니다.");
        } catch (err) {
            alert("삭제하지 못했습니다: " + err);
        }
    };

    return (
        <div className="max-w-7xl mx-auto px-6 py-10 space-y-12 font-sans bg-[#0B1221] min-h-screen text-slate-300">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 px-3 py-1 rounded-full text-blue-400 text-[10px] font-black uppercase tracking-widest">
                        
                        프로젝트
                    </div>
                    <h1 className="text-4xl font-black text-white tracking-tight">프로젝트 관리</h1>
                    <p className="text-slate-500 font-medium">진행 중인 프로젝트와 지난 감사 기록을 확인하세요.</p>
                </div>

                {!isCreating && (
                    <div className="flex gap-4">
                        <button
                            onClick={handleResetDB}
                            className="bg-white/5 text-rose-500 border border-rose-500/20 px-4 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-rose-500/10 transition-all shadow-sm"
                        >
                            <Trash2 size={18} />  전체 자료 삭제
                        </button>
                        <button
                            onClick={() => { setShowReport(true); fetchReport(reportYear, reportPeriod); }}
                            className="bg-white/5 text-slate-300 border border-white/10 px-6 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-white/10 transition-all shadow-sm"
                        >
                            <TrendingUp size={18} className="text-blue-500" /> 통계 보고서
                        </button>
                        <button
                            onClick={() => setIsCreating(true)}
                            className="bg-slate-900 text-white px-8 py-3 rounded-2xl font-black text-sm flex items-center gap-2 hover:bg-black transition-all shadow-xl shadow-slate-200 active:scale-95"
                        >
                            <Plus size={18} />  프로젝트 만들기
                        </button>
                    </div>
                )}
            </div>

            {isCreating ? (
                <Card className="animate-in slide-in-from-bottom-4 duration-300">
                    <div className="p-8 border-b border-white/5 flex justify-between items-center bg-white/5">
                        <h2 className="text-xl font-black text-white flex items-center gap-2">
                            <ClipboardList className="text-blue-500" />  새 프로젝트
                        </h2>
                        <button onClick={() => setIsCreating(false)} className="text-slate-400 hover:text-slate-200 flex items-center gap-1 text-sm font-bold">
                            <ArrowLeft size={16} /> 돌아가기
                        </button>
                    </div>
                    <form onSubmit={handleCreate} className="p-10 space-y-8 bg-[#0B1221]">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">감사 유형</label>
                                <select
                                    value={formData.audit_type}
                                    onChange={e => setFormData({ ...formData, audit_type: e.target.value })}
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all [&>option]:bg-[#0B1221] [&>option]:text-white"
                                >
                                    <option value="정기진단">정기진단</option>
                                    <option value="수사진단">수사진단</option>
                                    <option value="제보실사">제보실사</option>
                                    <option value="특별실사">특별실사</option>
                                </select>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">감사할 부서 또는 조직</label>
                                <select
                                    value={formData.entity_id}
                                    onChange={e => {
                                        const unit = universe.find(u => u.id.toString() === e.target.value);
                                        setFormData({
                                            ...formData,
                                            entity_id: e.target.value,
                                            department: unit ? unit.unit_name : ''
                                        });
                                    }}
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all [&>option]:bg-[#0B1221] [&>option]:text-white"
                                >
                                    <option value="">부서 또는 조직 선택</option>
                                    {universe.map(u => (
                                        <option key={u.id} value={u.id}>{u.unit_name} ({categoryLabel(u.category)})</option>
                                    ))}
                                    <option value="new">+ 부서 이름 직접 입력</option>
                                </select>
                                {formData.entity_id === 'new' && (
                                    <input
                                        type="text"
                                        placeholder="부서 또는 조직 이름을 입력해 주세요."
                                        value={formData.department}
                                        onChange={e => setFormData({ ...formData, department: e.target.value })}
                                        className="w-full mt-2 bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all placeholder:text-slate-600 animate-in slide-in-from-top-2"
                                    />
                                )}
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">감사 대상 월</label>
                                <div className="relative">
                                    <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                                    <input
                                        type="month"
                                        aria-label="감사 대상 월"
                                        onInput={e => {
                                            const [year, month] = e.currentTarget.value.split('-');
                                            if (year && month) setFormData(previous => ({ ...previous, target_year: year, target_month: month }));
                                        }}
                                        value={`${formData.target_year}-${formData.target_month.padStart(2, '0')}`}
                                        onChange={e => {
                                            if (!e.target.value) return;
                                            const [y, m] = e.target.value.split('-');
                                            setFormData(previous => ({ ...previous, target_year: y, target_month: m }));
                                        }}
                                        className="w-full bg-white/5 border border-white/10 rounded-xl px-12 py-3 font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">기업 규모</label>
                                <select
                                    value={formData.valuation_tier}
                                    onChange={e => setFormData({ ...formData, valuation_tier: e.target.value })}
                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all [&>option]:bg-[#0B1221] [&>option]:text-white"
                                >
                                    <option value="seed">초기 창업 기업</option>
                                    <option value="startup">성장 중인 기업</option>
                                    <option value="enterprise">중견·대기업</option>
                                </select>
                            </div>
                        </div>

                        <div className="p-6 bg-blue-500/10 rounded-2xl border border-blue-500/20 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Hash className="text-blue-600" />
                                <div>
                                    <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">프로젝트 번호</p>
                                    <p className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                                        {generateId()}
                                        {!idSuffix && (
                                            <button
                                                type="button"
                                                onClick={() => setIdSuffix(Math.random().toString(36).substring(2, 6).toUpperCase())}
                                                className="bg-blue-500/20 text-blue-400 p-1 px-2 rounded-lg text-[9px] font-black hover:bg-blue-500/30 transition-colors"
                                                title="중복되지 않는 번호 추가"
                                            >
                                                
                                                + 구분 번호 추가
                                            </button>
                                        )}
                                        {idSuffix && (
                                            <button
                                                type="button"
                                                onClick={() => setIdSuffix("")}
                                                className="text-slate-400 hover:text-red-500 transition-colors"
                                                title="구분 번호 지우기"
                                            >
                                                <X size={14} />
                                            </button>
                                        )}
                                    </p>
                                </div>
                            </div>
                            <CheckCircle2 className="text-blue-200 w-10 h-10" />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 flex items-center gap-2"><Calendar size={14} className="text-slate-400" />  자료를 확인할 기간</label>
                                <div className="flex items-center gap-3">
                                    <input type="date" aria-label="자료 확인 시작일" className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white text-xs focus:ring-2 focus:ring-blue-500/20" value={formData.target_period.split(' ~ ')[0] || ''} onInput={e => updatePeriod('target_period', 0, e.currentTarget.value)} onChange={e => updatePeriod('target_period', 0, e.target.value)} />
                                    <span className="font-bold text-slate-400">~</span>
                                    <input type="date" aria-label="자료 확인 종료일" className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white text-xs focus:ring-2 focus:ring-blue-500/20" value={formData.target_period.split(' ~ ')[1] || ''} onInput={e => updatePeriod('target_period', 1, e.currentTarget.value)} onChange={e => updatePeriod('target_period', 1, e.target.value)} />
                                </div>
                            </div>
                            <div className="space-y-3">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 flex items-center gap-2"><Clock size={14} className="text-slate-400" />  감사 진행 기간</label>
                                <div className="flex items-center gap-3">
                                    <input type="date" aria-label="감사 진행 시작일" className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white text-xs focus:ring-2 focus:ring-blue-500/20" value={formData.execution_period.split(' ~ ')[0] || ''} onInput={e => updatePeriod('execution_period', 0, e.currentTarget.value)} onChange={e => updatePeriod('execution_period', 0, e.target.value)} />
                                    <span className="font-bold text-slate-400">~</span>
                                    <input type="date" aria-label="감사 진행 종료일" className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 font-bold text-white text-xs focus:ring-2 focus:ring-blue-500/20" value={formData.execution_period.split(' ~ ')[1] || ''} onInput={e => updatePeriod('execution_period', 1, e.currentTarget.value)} onChange={e => updatePeriod('execution_period', 1, e.target.value)} />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <label className="text-sm font-bold text-slate-400 flex items-center gap-2"><Target size={16} className="text-slate-400" />  감사 범위</label>
                            <textarea
                                placeholder="확인할 부서, 계정, 자료 범위를 적어 주세요."
                                className="w-full bg-white/5 text-white border border-white/10 rounded-xl px-4 py-3 text-sm h-32 focus:ring-2 focus:ring-blue-500/20 outline-none font-medium relative z-10"
                                value={formData.audit_scope}
                                onChange={e => setFormData({ ...formData, audit_scope: e.target.value })}
                            />
                        </div>

                        <div className="flex flex-col items-end pt-6">
                            {errorMsg && (
                                <div className="mb-4 flex items-center gap-2 text-rose-500 bg-rose-500/10 px-4 py-2 rounded-lg text-xs font-bold animate-in fade-in slide-in-from-bottom-2 border border-rose-500/20">
                                    <AlertCircle size={14} /> {errorMsg}
                                </div>
                            )}
                            <button type="submit" className="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-blue-500 transition-all shadow-xl active:scale-95">
                                
                                프로젝트 만들고 자료 올리기
                            </button>
                        </div>
                    </form>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    {loading ? (
                        <div className="col-span-full py-20 flex flex-col items-center justify-center gap-4 text-slate-400">
                            <Loader2 className="animate-spin" size={40} />
                            <p className="font-bold uppercase tracking-widest text-xs">프로젝트 목록을 불러오고 있습니다.</p>
                        </div>
                    ) : projects.length === 0 ? (
                        <div className="col-span-full py-32 border-2 border-dashed border-white/10 rounded-[40px] flex flex-col items-center justify-center gap-6 bg-white/5">
                            <div className="p-6 bg-white/5 rounded-full text-slate-500">
                                <ClipboardList size={48} />
                            </div>
                            <div className="text-center">
                                <h3 className="text-xl font-black text-white">아직 만든 프로젝트가 없습니다.</h3>
                                <p className="text-slate-500 font-medium mt-1">위의 '프로젝트 만들기'를 눌러 시작해 주세요.</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Company Wide (Global) Context Card */}
                            <Card
                                onClick={() => {
                                    setActiveProject(null);
                                    navigate('/');
                                }}
                                className={`group border-2 transition-all cursor-pointer ${!activeProject ? 'border-indigo-500 ring-4 ring-indigo-500/10 bg-indigo-500/5' : 'hover:border-indigo-300 hover:shadow-2xl hover:-translate-y-2 duration-500'}`}
                            >
                                <div className="p-8 space-y-6">
                                    <div className="flex justify-between items-start">
                                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:bg-indigo-600 group-hover:text-white transition-all duration-500">
                                            <Building2 size={24} />
                                        </div>
                                        <div className="flex flex-col items-end gap-2">
                                            <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-500/10 text-indigo-400">
                                                전체 프로젝트
                                            </span>
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <h3 className="text-lg font-black text-white line-clamp-1 leading-tight">전체 감사 현황</h3>
                                        <p className="text-sm font-bold text-slate-400 flex items-center gap-1 group-hover:text-indigo-400 transition-colors">
                                            <Target size={14} /> 범위: 전체 프로젝트
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 py-6 border-y border-white/5">
                                        <div className="space-y-1">
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">진행 중인 프로젝트</p>
                                            <p className="text-xs font-bold text-indigo-400 truncate">{projects.length}  개</p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">검토 항목</p>
                                            <p className="text-xs font-bold text-white truncate">{projects.reduce((acc, p) => acc + (p.findings_count || 0), 0)}  건</p>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">감사 범위</p>
                                        <p className="text-xs text-slate-500 font-medium line-clamp-2 leading-relaxed">
                                            
                                            진행 중인 모든 프로젝트의 점검 결과를 모아 볼 수 있습니다.
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 group">
                                        <div className="flex -space-x-2">
                                            <div className="w-8 h-8 rounded-full border-2 border-slate-900 bg-slate-800 flex items-center justify-center text-[10px] font-bold">전체</div>
                                        </div>
                                        <div className="flex items-center gap-1 text-slate-300 group-hover:text-indigo-400 transition-all font-black text-[10px] uppercase tracking-widest">
                                            
                                            전체 현황 보기 <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                        </div>
                                    </div>
                                </div>
                            </Card>

                            {projects.map((p) => (
                                <Card
                                    key={p.id}
                                    onClick={() => {
                                        setActiveProject(p.id);
                                        navigate(`/project/${p.id}`);
                                    }}
                                    className={`group border-2 transition-all cursor-pointer ${activeProject === p.id ? 'border-blue-500 ring-4 ring-blue-500/10' : 'hover:border-blue-300 hover:shadow-2xl hover:-translate-y-2 duration-500'}`}
                                >
                                    <div className="p-8 space-y-6">
                                        <div className="flex justify-between items-start">
                                            <div className="w-12 h-12 rounded-2xl bg-white/10 text-white flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:bg-blue-600 transition-all duration-500">
                                                <Target size={24} />
                                            </div>
                                            <div className="flex flex-col items-end gap-2">
                                                <div className="flex gap-2">
                                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${p.audit_type === '정기감사' ? 'bg-blue-500/10 text-blue-400' :
                                                        p.audit_type === '수시감사' ? 'bg-amber-500/10 text-amber-400' :
                                                            'bg-rose-500/10 text-rose-400'
                                                        }`}>
                                                        {p.audit_type}
                                                    </span>
                                                    <button
                                                        onClick={(e) => handleDeleteProject(e, p.id)}
                                                        className="p-1 px-2 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                                <p className="text-[10px] text-slate-400 font-bold mt-1 font-mono uppercase tracking-tighter">
                                                    등록일: {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'N/A'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="space-y-1">
                                            <h3 className="text-lg font-black text-white line-clamp-1 leading-tight">{p.title || p.id}</h3>
                                            <p className="text-sm font-bold text-slate-400 flex items-center gap-1 group-hover:text-blue-500 transition-colors">
                                                <CheckCircle2 size={14} />  번호: {p.id}
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4 py-6 border-y border-white/5">
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">진행 상태</p>
                                                <p className="text-xs font-bold text-blue-400 truncate">{statusLabel(p.status)}</p>
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">검토 항목</p>
                                                <p className="text-xs font-bold text-white truncate">{p.findings_count || 0}</p>
                                            </div>
                                        </div>

                                        <div className="space-y-2">
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">감사 범위</p>
                                            <p className="text-xs text-slate-500 font-medium line-clamp-2 leading-relaxed">
                                                {p.audit_scope || '아직 감사 범위를 입력하지 않았습니다.'}
                                            </p>
                                        </div>

                                        <div className="flex items-center justify-between pt-4 group">
                                            <div className="flex -space-x-2">
                                                <div className="w-8 h-8 rounded-full border-2 border-slate-900 bg-slate-800 flex items-center justify-center text-[10px] font-bold">AI</div>
                                                <div className="w-8 h-8 rounded-full border-2 border-slate-900 bg-blue-900 flex items-center justify-center text-[10px] font-bold text-blue-400 italic">G</div>
                                            </div>
                                            <div className="flex items-center gap-1 text-slate-300 group-hover:text-blue-500 transition-all font-black text-[10px] uppercase tracking-widest">
                                                프로젝트 보기 <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                            </div>
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </>
                    )}
                </div>
            )
            }

            {/* Annual Report Modal */}
            {
                showReport && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 backdrop-blur-md bg-slate-900/60 transition-all">
                        <Card className="max-w-4xl w-full max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200 bg-[#0B1221] border-white/10">
                            <div className="p-8 border-b border-white/10 flex justify-between items-center bg-[#0B1221] sticky top-0 z-10">
                                <div>
                                    <h2 className="text-2xl font-black text-white tracking-tight">감사 통계</h2>
                                    <p className="text-slate-500 text-sm font-medium">연도별 감사 활동과 점검 결과를 살펴보세요.</p>
                                </div>
                                <button onClick={() => setShowReport(false)} className="p-2 hover:bg-white/5 rounded-full transition-all">
                                    <X size={24} className="text-slate-400" />
                                </button>
                            </div>

                            <div className="p-8 space-y-10">
                                {/* Controls */}
                                <div className="flex items-center gap-6 p-6 bg-white/5 rounded-[32px] border border-white/10">
                                    <div className="flex items-center gap-4">
                                        <span className="text-xs font-black uppercase tracking-widest text-slate-400">기준 연도</span>
                                        <input
                                            type="number"
                                            value={reportYear}
                                            onChange={e => setReportYear(parseInt(e.target.value))}
                                            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 font-bold text-white outline-none w-24"
                                        />
                                    </div>
                                    <div className="flex items-center gap-4 border-l border-slate-200 pl-6">
                                        <span className="text-xs font-black uppercase tracking-widest text-slate-400">조회 기간</span>
                                        <select
                                            value={reportPeriod}
                                            onChange={e => setReportPeriod(parseInt(e.target.value))}
                                            className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 font-bold text-white outline-none"
                                        >
                                            <option value={3}>최근 3년</option>
                                            <option value={5}>최근 5년</option>
                                        </select>
                                    </div>
                                    <button
                                        onClick={() => fetchReport(reportYear, reportPeriod)}
                                        className="ml-auto bg-blue-600 text-white px-6 py-2 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg shadow-blue-200"
                                    >
                                        
                                        다시 조회
                                    </button>
                                </div>

                                {reportLoading ? (
                                    <div className="py-20 flex flex-col items-center justify-center gap-4 text-slate-400">
                                        <Loader2 className="animate-spin" size={40} />
                                        <p className="font-bold uppercase tracking-widest text-xs">연도별 통계를 계산하고 있습니다.</p>
                                    </div>
                                ) : reportData && (
                                    <div className="space-y-12 animate-in fade-in duration-500">
                                        {/* Stats Grid */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                            <div className="p-8 rounded-[32px] bg-slate-900 text-white space-y-4">
                                                <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                                                    <TrendingUp className="text-blue-400" size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">검토 항목</p>
                                                    <p className="text-3xl font-black">{reportData.total_findings} <span className="text-sm font-medium text-slate-400">건</span></p>
                                                </div>
                                            </div>
                                            <div className="p-8 rounded-[32px] bg-white border border-slate-200 space-y-4 shadow-sm">
                                                <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center">
                                                    <AlertCircle className="text-rose-500" size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">평균 검토 항목 수</p>
                                                    <p className="text-3xl font-black text-white">{(reportData.total_findings / reportPeriod).toFixed(1)} <span className="text-sm font-medium text-slate-400">연간</span></p>
                                                </div>
                                            </div>
                                            <div className="p-8 rounded-[32px] bg-white/5 border border-white/10 space-y-4 shadow-sm">
                                                <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
                                                    <History className="text-emerald-500" size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">업무 진행률</p>
                                                    <p className="text-3xl font-black text-white">{reportData?.avg_compliance || 0.0} <span className="text-sm font-medium text-slate-400">%</span></p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Chart */}
                                        <div className="space-y-6">
                                            <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-400 flex items-center gap-2">
                                                <TrendingUp size={14} />  연도별 검토 항목과 감사 활동
                                            </h3>
                                            <div className="flex items-end justify-between h-48 gap-4 pt-10">
                                                {reportData.year_data.map((y, idx: number) => {
                                                    const maxFindings = Math.max(...reportData.year_data.map(v => v.count), 1);
                                                    const height = (y.count / maxFindings) * 100;

                                                    return (
                                                        <div key={idx} className="flex-1 flex flex-col items-center gap-4 group">
                                                            <div className="w-full relative flex flex-col items-center justify-end h-full">
                                                                <div
                                                                    className="w-12 bg-white/5 rounded-t-xl transition-all duration-700 group-hover:bg-blue-600 relative overflow-hidden"
                                                                    style={{ height: `${height}% ` }}
                                                                >
                                                                    <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent" />
                                                                    <div className="absolute top-2 left-1/2 -translate-x-1/2 text-[10px] font-black text-slate-400 group-hover:text-white transition-colors">
                                                                        {y.count}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <span className="text-xs font-black text-slate-500 group-hover:text-blue-400 transition-colors uppercase tracking-widest">{y.year}년</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="pt-10 flex justify-between items-center border-t border-white/10">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                        
                                        AuditFlow 감사 통계
                                    </p>
                                    <button className="text-blue-600 font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:underline">
                                        <Download size={14} />  인쇄 / PDF 저장
                                    </button>
                                </div>
                            </div>
                        </Card>
                    </div>
                )
            }
        </div >
    );
}