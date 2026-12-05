import AutoIntakePanel from '../components/AutoIntakePanel';
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { safeInvoke, isTauri, hasAuditBackend, isWorkflowTest } from '../lib/tauri-bridge';
import { pickFiles } from '../services/fileService';
import {
    Upload, Zap, Loader2,
    FileText,
    BrainCircuit, BarChart3, Database, MoveRight,
    ShieldCheck, Search, ChevronDown,
    XCircle, FileBox, Mail, Eye // Added Eye icon
} from 'lucide-react';
import VectorPreviewModal from '../components/VectorPreviewModal'; // Import Modal
import { useApp } from '../App';
import { useAudit } from '../context/AuditContext';

interface AuditFinding {
    id: string;
    category: string;
    severity: string;
    description: string;
    evidence: string;
    recommendation: string;
    status: string;
}

interface AnalysisResult {
    summary: string;
    risk_score: number;
    findings: AuditFinding[];
}

interface SheetPreview {
    name: string;
    data: string[][];
}

interface UploadedFile {
    path: string;
    name: string;
    ext: string;
    preview: string[][];
    isTable: boolean;
    fullContent?: string;
    multiSheets?: SheetPreview[];
    activeSheetIdx: number;
    persisted?: boolean;
}

export default function DataUpload() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { activeProject, setActiveProject } = useApp();

    const [projects, setProjects] = useState<any[]>([]);
    const { state, setState } = useAudit();
    const [isMasking, setIsMasking] = useState(false);

    // Sync with global state
    const uploadedFiles = state.files as UploadedFile[];
    const setUploadedFiles = (files: UploadedFile[] | ((prev: UploadedFile[]) => UploadedFile[])) => {
        if (typeof files === 'function') {
            setState(s => ({ ...s, files: files(s.files as UploadedFile[]) }));
        } else {
            setState(s => ({ ...s, files: files }));
        }
    };

    const isMasked = state.isMasked;
    const setIsMasked = (val: boolean) => setState(s => ({ ...s, isMasked: val }));

    const step = state.uploadStep;
    const setStep = (val: number) => setState(s => ({ ...s, uploadStep: val }));

    const uploadVersion = useRef(0);
    const [isIngesting, setIsIngesting] = useState(false);
    const [ingestionError, setIngestionError] = useState<string | null>(null);
    const [ingestionStatus, setIngestionStatus] = useState<string | null>(null);

    const [selectedFileIdx, setSelectedFileIdx] = useState<number>(0);
    const [isProcessing, setIsProcessing] = useState(false);

    // [VECTOR PREVIEW STATE]
    const [previewText, setPreviewText] = useState("");
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);

    const setActiveSheet = (fileIdx: number, sheetIdx: number) => {
        setUploadedFiles(prev => {
            const next = [...prev];
            next[fileIdx] = { ...next[fileIdx], activeSheetIdx: sheetIdx };
            return next;
        });
    };

    useEffect(() => {
        safeInvoke("get_audit_projects").then((res: any) => {
            setProjects(res);
            if (id) {
                setActiveProject(id);
            }
        });
    }, [id, setActiveProject]);

    useEffect(() => {
        let cancelled = false;
        const syncPreviews = async () => {
            if (uploadedFiles.length === 0) return;

            const updatedFiles = await Promise.all(uploadedFiles.map(async (file) => {
                const res: string[][] = await safeInvoke('get_file_preview', {
                    filePath: file.path,
                    limit: 100,
                    enableMasking: isMasked
                });

                // Preserve existing client-side parsed preview in Web Mode if available
                const preview = (!hasAuditBackend() && file.preview && file.preview.length > 0)
                    ? file.preview
                    : ((res && res.length > 0) ? res : (file.preview || []));

                let multiSheets = file.multiSheets;
                if (file.ext === 'xlsx' || file.ext === 'xls') {
                    const sheetDetails: { name: string, data: string[][] }[] = await safeInvoke('get_workbook_details', {
                        filePath: file.path,
                        enableMasking: isMasked
                    });
                    if (sheetDetails && sheetDetails.length > 0) {
                        multiSheets = sheetDetails.map(s => ({
                            name: s.name,
                            data: s.data.length > 0 ? s.data : [["내용이 없는 시트"]]
                        }));
                    }
                }

                return { ...file, preview, multiSheets };
            }));
            if (!cancelled) setUploadedFiles(updatedFiles);
        };

        syncPreviews().catch(error => { if (!cancelled) setIngestionError(String(error)); });
        return () => { cancelled = true; };
    }, [activeProject, isMasked, uploadedFiles.length]);

    const handlePickFiles = async () => {
        if (!activeProject) return;

        const selected = await pickFiles();

        if (selected) {
            setIsProcessing(true);
            const newFiles: UploadedFile[] = [];
            const fileList = selected instanceof FileList ? Array.from(selected) : selected;

            for (const item of fileList) {
                const filePath = typeof item === 'string' ? item : item.name; // Simple fallback for web
                const name = filePath.split(/[\\/]/).pop() || filePath;
                const ext = name.split('.').pop()?.toLowerCase() || '';
                const isTable = ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'log';

                try {
                    let preview: string[][] = [];
                    let fullContent = "";
                    let multiSheets: SheetPreview[] = [];

                    const isWebFile = typeof File !== 'undefined' && item instanceof File;
                    if (isWebFile && !isWorkflowTest()) {
                        try {
                            const rawText = await (item as File).text();
                            if (rawText && rawText.trim().length > 0) {
                                fullContent = rawText;
                                const lines = rawText.split(/\r?\n/).filter(l => l.trim().length > 0);
                                preview = lines.slice(0, 100).map(line => {
                                    let cells: string[] = [];
                                    let curr = '';
                                    let inQ = false;
                                    for (let i = 0; i < line.length; i++) {
                                        const c = line[i];
                                        if (c === '"') inQ = !inQ;
                                        else if (c === ',' && !inQ) {
                                            cells.push(curr.trim().replace(/^"|"$/g, ''));
                                            curr = '';
                                        } else curr += c;
                                    }
                                    cells.push(curr.trim().replace(/^"|"$/g, ''));
                                    return cells;
                                });
                            }
                        } catch (err) {
                            console.error("Web file text read error:", err);
                        }
                    }

                    if (!preview || preview.length === 0) {
                        const res: string[][] = await safeInvoke('get_file_preview', { filePath, limit: 100, enableMasking: isMasked });
                        preview = res || [];
                    }

                    // Phase 2: Authentic Multi-Sheet Deep Read (Backend)
                    if (ext === 'xlsx' || ext === 'xls') {
                        try {
                            const sheetDetails: { name: string, data: string[][] }[] = await safeInvoke('get_workbook_details', { filePath, enableMasking: isMasked });
                            if (sheetDetails && sheetDetails.length > 0) {
                                sheetDetails.forEach(s => {
                                    fullContent += `\n\n[[ SOURCE SHEET: ${s.name} ]]\n`;
                                    const jsonRows = s.data.map((row, i) => {
                                        if (i === 0) return null;
                                        let obj: any = {};
                                        row.forEach((cell, ci) => {
                                            const key = s.data[0][ci] || `Col${ci}`;
                                            obj[key] = cell;
                                        });
                                        return obj;
                                    }).filter(r => r !== null);
                                    fullContent += JSON.stringify(jsonRows, null, 2);
                                });
                                multiSheets = sheetDetails.map(s => ({
                                    name: s.name,
                                    data: s.data.length > 0 ? s.data : [["내용이 없는 시트"]]
                                }));
                            }
                        } catch (err) {
                            console.error("XLSX deep read failed", err);
                        }
                    } else if (!fullContent && (ext === 'csv' || ext === 'txt' || ext === 'log')) {
                        try {
                            const rawPreview: string[][] = await safeInvoke('get_file_preview', { filePath, limit: 0, enableMasking: isMasked });
                            if (rawPreview && rawPreview.length > 0) {
                                fullContent = rawPreview.map(row => row.join("\t")).join("\n");
                            }
                        } catch (err) {
                            console.error("Text content read failed", err);
                        }
                    }

                    newFiles.push({
                        path: filePath,
                        name,
                        ext,
                        preview: preview || [],
                        isTable,
                        fullContent: fullContent || undefined,
                        multiSheets: multiSheets.length > 0 ? multiSheets : undefined,
                        activeSheetIdx: 0
                    });
                } catch (err) {
                    console.error("File process failed:", filePath, err);
                }
            }

            setUploadedFiles(prev => [...prev, ...newFiles]);
            setIsProcessing(false);
            if (newFiles.length > 0) setStep(2);
        }
    };

    const removeFile = (idx: number) => {
        const next = [...uploadedFiles];
        next.splice(idx, 1);
        setUploadedFiles(next);
        if (next.length === 0) setStep(1);
        if (selectedFileIdx >= next.length) setSelectedFileIdx(Math.max(0, next.length - 1));
    };

    const handleMasking = async () => {
        setIsMasking(true);
        try {
            // Re-fetch all file previews and full content with masking enabled
            const updatedFiles = await Promise.all(uploadedFiles.map(async (file) => {
                const previewRows: string[][] = await safeInvoke('get_file_preview', {
                    filePath: file.path,
                    limit: 100, // Balanced limit for preview
                    enableMasking: true
                });

                let multiSheets = file.multiSheets;
                let fullContent = "";

                if (file.isTable && (file.ext === 'xlsx' || file.ext === 'xls')) {
                    const sheetDetails: any[] = await safeInvoke('get_workbook_details', {
                        filePath: file.path,
                        enableMasking: true
                    });
                    multiSheets = sheetDetails.map(s => ({
                        name: s.name,
                        data: s.data.length > 0 ? s.data : [["내용이 없는 시트"]]
                    }));

                    // Update fullContent for analysis
                    sheetDetails.forEach((s: { name: string, data: string[][] }) => {
                        fullContent += `\n\n[[ SOURCE SHEET: ${s.name} ]]\n`;
                        const jsonRows = s.data.map((row: string[], i: number) => {
                            if (i === 0) return null;
                            const obj: any = {};
                            s.data[0].forEach((col: string, ci: number) => { obj[col] = row[ci]; });
                            return obj;
                        }).filter((r: any) => r !== null);
                        fullContent += JSON.stringify(jsonRows, null, 2);
                    });
                } else {
                    // For non-table files, re-fetch full content with masking
                    const rawPreview: string[][] = await safeInvoke('get_file_preview', {
                        filePath: file.path,
                        limit: 0,
                        enableMasking: true
                    });
                    fullContent = rawPreview.map((row: string[]) => row.join("\t")).join("\n");
                }

                return { ...file, preview: previewRows, multiSheets, fullContent: fullContent || file.fullContent };
            }));

            setUploadedFiles(updatedFiles);
            setIsMasked(true);
        } catch (err) {
            console.error("Masking refresh failed:", err);
            alert("개인정보를 가리지 못했습니다. 파일 내용을 다시 확인해 주세요.");
        } finally {
            setIsMasking(false);
        }
    };

    useEffect(() => {
        uploadVersion.current++;
        setIsIngesting(false);
        setIngestionStatus(null);
        setIngestionError(null);
    }, [activeProject]);

    const handleIngest = async () => {
        if (!activeProject || state.currentProjectId !== activeProject) {
            setIngestionError("자료를 저장할 프로젝트를 먼저 선택해 주세요.");
            return;
        }
        if (uploadedFiles.length === 0) { setIngestionError('분석할 자료를 선택해 주세요.'); return; }
        const version = ++uploadVersion.current;
        setIngestionError(null);
        setIsIngesting(true);
        try {
            for (const file of uploadedFiles) {
                const result = await safeInvoke<{ status: string }>('ingest_material', {
                    projectId: activeProject,
                    filePath: file.path
                });
                if (version !== uploadVersion.current) return;
                if (result?.status !== 'ANALYZED') throw new Error("자료 점검을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.");
                setUploadedFiles(files => files.map(saved => saved.path === file.path ? { ...saved, persisted: true } : saved));
            }
            setIngestionStatus("MEMORIZED");
            setIsIngesting(false);
        } catch (err) {
            console.error(err);
            if (version === uploadVersion.current) setIngestionError(String(err));
        } finally {
            if (version === uploadVersion.current) setIsIngesting(false);
        }
    };

    const renderPreview = (file: UploadedFile) => {
        let tableData = file.preview || [];
        if (file.multiSheets && file.multiSheets.length > 0) {
            const activeSheet = file.multiSheets[file.activeSheetIdx] || file.multiSheets[0];
            tableData = activeSheet.data || [];
        }

        if (file.isTable) {
            // Find the most likely header row (the one with the most accounting-related keywords)
            const keywords = ['일자', '날짜', 'date', '금액', '차변', '대변', 'amount', '계정', '과목', '적요', '내용'];
            let headerRowIdx = 0;
            let maxMatches = -1;

            // Scan top 10 rows for keywords
            const rowCount = tableData ? tableData.length : 0;
            for (let i = 0; i < Math.min(10, rowCount); i++) {
                let matches = 0;
                tableData[i]?.forEach(cell => {
                    const c = (cell || "").toLowerCase().replace(/\s/g, "");
                    if (keywords.some(k => c.includes(k))) matches++;
                });
                if (matches > maxMatches && matches > 0) {
                    maxMatches = matches;
                    headerRowIdx = i;
                }
            }

            // Ensure we use the maximum column count found in the preview
            const maxCols = Math.max(1, ...(tableData || []).map(r => r ? r.length : 0));
            const displayHeader = (tableData && tableData[headerRowIdx]) || [];

            return (
                <div className="flex flex-col h-full bg-[#080E1A]">
                    {/* Tab Bar - High Visibility */}
                    {file.multiSheets && file.multiSheets.length > 0 && (
                        <div className="flex items-center gap-0 bg-white/5 border-b border-white/10 px-4 pt-2 overflow-x-auto no-scrollbar">
                            <div className="mr-4 flex items-center gap-2 px-3 py-1 bg-emerald-500/10 rounded text-[10px] font-black text-emerald-500 uppercase tracking-widest border border-emerald-500/20">
                                <Database size={12} />
                                {file.multiSheets.length}  시트
                            </div>
                            {file.multiSheets.map((sheet, si) => (
                                <button
                                    key={si}
                                    onClick={() => setActiveSheet(selectedFileIdx, si)}
                                    className={`
                                        relative px-6 py-2.5 text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap rounded-t-lg border-t border-x
                                        ${file.activeSheetIdx === si
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-md transform scale-105 z-10'
                                            : 'bg-white/5 text-slate-500 border-transparent hover:bg-white/10 hover:text-slate-300'}
                                    `}
                                >
                                    {sheet.name}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Data Grid */}
                    <div className="overflow-auto flex-1 custom-scrollbar bg-transparent">
                        <table className="min-w-full text-left border-collapse">
                            <thead className="sticky top-0 bg-[#0B1221] z-10 shadow-sm border-b border-white/10">
                                <tr>
                                    {/* Vector Preview Action Column */}
                                    <th className="p-3 w-12 text-[10px] font-black text-slate-500 uppercase tracking-widest whitespace-nowrap border-b border-white/10 bg-[#0B1221]">
                                        AI
                                    </th>
                                    {Array.from({ length: maxCols }).map((_, i) => (
                                        <th key={i} className="p-3 text-[10px] font-black text-slate-500 uppercase tracking-widest whitespace-nowrap border-b border-white/10 bg-[#0B1221]">
                                            {displayHeader[i] || `COL ${i + 1}`}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {tableData.slice(headerRowIdx + 1).map((row, ri) => (
                                    <tr key={ri} className="group hover:bg-blue-500/5 transition-colors">
                                        {/* Vector Preview Button */}
                                        <td className="p-2 border-r border-white/5 text-center">
                                            
                                        </td>
                                        {Array.from({ length: maxCols }).map((_, ci) => (
                                            <td key={ci} className="p-3 text-xs font-medium text-slate-400 border-r border-white/5 last:border-0 whitespace-nowrap max-w-[400px] truncate" title={row[ci]}>
                                                <span className={isMasked && (row[ci]?.includes('*') || row[ci]?.includes('***')) ? "bg-blue-500/10 text-blue-400 font-bold px-1 rounded-sm border border-blue-500/20" : ""}>
                                                    {row[ci] || ""}
                                                </span>
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {tableData.length === 0 && (
                            <div className="flex flex-col items-center justify-center py-20 opacity-50">
                                <FileBox size={48} className="text-slate-300 mb-4" />
                                <p className="text-sm font-bold text-slate-400">내용이 없는 시트</p>
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        // Textual content (PDF/Doc/EML)
        const content = (file.preview || []).flat().join('\n');
        return (
            <div className="p-8 text-slate-400 font-mono text-sm leading-relaxed whitespace-pre-wrap max-h-[600px] overflow-y-auto custom-scrollbar bg-black/20">
                <div>
                    {content || "파일에서 읽을 수 있는 내용이 없습니다."}
                </div>
            </div>
        );
    };

    const getFileIcon = (ext: string) => {
        if (ext === 'pdf') return <FileText className="text-rose-500" />;
        if (ext === 'eml' || ext === 'msg') return <Mail className="text-blue-400" />;
        if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return <Database className="text-emerald-500" />;
        return <FileBox className="text-slate-400" />;
    };

    return (
        <div className="min-h-screen bg-[#020617] text-slate-300 font-sans p-8 lg:p-12">
            {/* Header: Fixed and Professional */}
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start mb-12 gap-8">
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <h1 className="text-3xl font-black text-white italic tracking-tighter uppercase">자료 올리기</h1>
                    </div>

                    <div className="relative group">
                        <select
                            value={activeProject || ""}
                            onChange={(e) => {
                                setActiveProject(e.target.value);
                                setStep(1);
                                setIngestionStatus(null);
                                setIsMasked(false);
                                setUploadedFiles([]);
                            }}
                            className="appearance-none bg-slate-900 border border-white/10 text-white font-black text-xs py-4 px-8 pr-16 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/20 w-[400px] shadow-2xl transition-all cursor-pointer hover:border-blue-500/30"
                        >
                            <option value="" disabled>프로젝트를 선택하세요</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.title || p.id}</option>
                            ))}
                        </select>
                        <ChevronDown className="absolute right-6 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none group-hover:text-blue-500 transition-colors" size={20} />
                    </div>
                </div>

                <div className="flex bg-slate-900/50 border border-white/5 p-2 rounded-2xl">
                    {[1, 2, 3].map(s => (
                        <div
                            key={s}
                            className={`px-10 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${step === s ? 'bg-blue-600 text-white shadow-[0_0_20px_rgba(37,99,235,0.4)]' : 'text-slate-600'}`}
                        >
                            
                            {s}단계
                        </div>
                    ))}
                </div>
            </div>

            <AutoIntakePanel projectId={activeProject} />
            <h2 className="mx-auto mb-4 max-w-7xl text-lg font-bold text-slate-200">파일을 직접 골라 올리기</h2>
            <div className="max-w-7xl mx-auto">
                {ingestionError && <p role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">{ingestionError}</p>}
                {!activeProject ? (
                    <div className="py-32 flex flex-col items-center justify-center text-center space-y-10">
                        <div className="relative">
                            <div className="w-32 h-32 bg-blue-600/5 border border-blue-600/10 rounded-full flex items-center justify-center animate-pulse">
                                <Search className="w-12 h-12 text-blue-500/20" />
                            </div>
                            <div className="absolute inset-0 border-2 border-dashed border-blue-500/20 rounded-full animate-spin-slow" />
                        </div>
                        <h2 className="text-4xl font-black text-slate-500 uppercase tracking-widest italic opacity-40">먼저 자료를 올릴 프로젝트를 선택해 주세요.</h2>
                    </div>
                ) : (
                    <div className="space-y-10">
                        {/* PHASE 1: Real File Selection */}
                        {step === 1 && (
                            <div className="animate-in fade-in slide-in-from-bottom-8 duration-700">
                                <div
                                    onClick={handlePickFiles}
                                    className="bg-white/[0.02] backdrop-blur-3xl border-2 border-dashed border-white/10 rounded-[64px] p-32 text-center space-y-12 relative overflow-hidden group cursor-pointer hover:border-blue-500/40 transition-all shadow-2xl active:scale-[0.99]"
                                >
                                    {isProcessing ? (
                                        <div className="py-12 space-y-8 flex flex-col items-center">
                                            <Loader2 className="animate-spin text-blue-500" size={80} />
                                            <p className="text-2xl font-black text-white italic animate-pulse tracking-widest">파일을 읽고 있습니다.</p>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="w-32 h-32 bg-blue-500/10 border border-blue-500/20 rounded-full flex items-center justify-center mx-auto mb-8 text-blue-400 group-hover:scale-110 transition-transform">
                                                <Upload size={52} />
                                            </div>
                                            <div className="space-y-6">
                                                <h2 className="text-5xl font-black text-white tracking-tighter italic uppercase">분석할 파일을 선택하세요</h2>
                                                <p className="text-slate-500 text-lg font-medium max-w-xl mx-auto leading-relaxed">
                                                    감사에 사용할 파일을 선택해 주세요. <br />
                                                    
                                                    내용을 확인한 뒤 저장하고 점검할 수 있습니다.
                                                </p>
                                            </div>
                                            <div className="max-w-md mx-auto py-8">
                                                <div className="flex gap-4 justify-center">
                                                    <div className="p-4 bg-white/5 rounded-2xl text-rose-500"><FileText /></div>
                                                    <div className="p-4 bg-white/5 rounded-2xl text-emerald-500"><Database /></div>
                                                    <div className="p-4 bg-white/5 rounded-2xl text-blue-500"><Mail /></div>
                                                </div>
                                                <p className="mt-8 text-xs font-black text-slate-600 uppercase tracking-[0.3em]">파일 선택</p>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* PHASE 2: Multi-File Context Preview */}
                        {step === 2 && (
                            <div className="animate-in fade-in slide-in-from-right-8 duration-700 space-y-8">
                                <div className="flex justify-between items-end">
                                    <div className="space-y-2">
                                        <h2 className="text-4xl font-black text-white tracking-tighter italic flex items-center gap-4">
                                            
                                            파일 내용 확인
                                            <div className="h-1 flex-1 bg-gradient-to-r from-blue-500 to-transparent opacity-20 ml-4 rounded-full" />
                                        </h2>
                                        <p className="text-slate-500 font-medium">선택한 파일의 내용을 확인해 주세요.</p>
                                    </div>

                                    <div className="flex gap-4">
                                        <button
                                            onClick={handlePickFiles}
                                            className="bg-white/5 hover:bg-white/10 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest border border-white/10 transition-all flex items-center gap-2"
                                        >
                                            <Plus size={16} />  파일 더 고르기
                                        </button>
                                        <button
                                            onClick={handleMasking}
                                            className="bg-amber-500 hover:bg-amber-600 text-black px-12 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-[0_0_30px_rgba(245,158,11,0.2)] disabled:opacity-50"
                                            disabled={isMasking || isMasked}
                                        >
                                            {isMasking ? "개인정보를 가리고 있습니다." : isMasked ? "개인정보 가림 적용" : "개인정보 가리기"}
                                        </button>
                                        <button
                                            onClick={() => setStep(3)}
                                            className="bg-blue-600 hover:bg-blue-700 text-white px-12 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl flex items-center gap-2 group"
                                        >
                                            
                                            저장 단계로 이동 <MoveRight size={16} className="group-hover:translate-x-2 transition-transform" />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-12 gap-8 h-[700px]">
                                    {/* Sidebar: File List */}
                                    <div className="col-span-3 bg-slate-900 border border-white/5 rounded-[32px] overflow-hidden flex flex-col p-4 space-y-2 shadow-2xl">
                                        <p className="px-4 py-2 text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 border-b border-white/5">선택한 파일 ({uploadedFiles.length})</p>
                                        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1">
                                            {uploadedFiles.map((file, i) => (
                                                <div
                                                    key={i}
                                                    onClick={() => setSelectedFileIdx(i)}
                                                    className={`p-4 rounded-2xl flex justify-between items-center cursor-pointer transition-all group ${selectedFileIdx === i ? 'bg-blue-600/10 border border-blue-500/20' : 'hover:bg-white/5 border border-transparent'}`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="p-2 bg-black/40 rounded-lg">{getFileIcon(file.ext)}</div>
                                                        <p className={`text-xs font-bold truncate ${selectedFileIdx === i ? 'text-white' : 'text-slate-400'}`}>{file.name}</p>
                                                    </div>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                                                        className="text-slate-600 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all p-1"
                                                    >
                                                        <XCircle size={16} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Main: Contextual Content View */}
                                    <div className="col-span-9 bg-slate-900 border border-white/5 rounded-[40px] shadow-2xl flex flex-col overflow-hidden">
                                        <div className="p-6 border-b border-white/5 flex justify-between items-center bg-black/20">
                                            <div className="flex items-center gap-4">
                                                {getFileIcon(uploadedFiles[selectedFileIdx]?.ext)}
                                                <div>
                                                    <h4 className="text-sm font-black text-white">{uploadedFiles[selectedFileIdx]?.name}</h4>
                                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                                                        {uploadedFiles[selectedFileIdx]?.multiSheets
                                                            ? `Parsed ${uploadedFiles[selectedFileIdx]?.multiSheets?.length} Sheets: ${uploadedFiles[selectedFileIdx]?.multiSheets?.map(s => `'${s.name}'`).join(', ')}`
                                                            : uploadedFiles[selectedFileIdx]?.path}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="px-4 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded-full">
                                                <span className="text-[9px] font-black text-blue-500 uppercase tracking-[0.2em] italic">파일 미리보기</span>
                                            </div>
                                        </div>
                                        <div className="flex-1 overflow-auto bg-slate-950/40">
                                            {uploadedFiles[selectedFileIdx] && renderPreview(uploadedFiles[selectedFileIdx])}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* PHASE 3: AI Activation (Refined UI) */}
                        {step === 3 && (
                            <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 flex justify-center items-center h-[600px]">
                                <div className="max-w-2xl w-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-10 text-center space-y-8 relative overflow-hidden shadow-2xl ring-1 ring-white/5">
                                    {!ingestionStatus ? (
                                        <div className="space-y-8">
                                            <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl flex items-center justify-center mx-auto shadow-lg relative group ring-4 ring-black/40">
                                                <div className="absolute inset-0 bg-blue-500 animate-ping opacity-20 rounded-2xl" />
                                                <Database className="text-white relative z-10" size={32} />
                                            </div>
                                            <div className="space-y-2">
                                                <h2 className="text-2xl font-bold text-white tracking-tight">자료 저장 및 점검</h2>
                                                <p className="text-slate-400 text-sm font-medium leading-relaxed">
                                                    선택한 파일 <span className="text-blue-400 font-bold">{uploadedFiles.length}개</span>를
                                                    
                                                    선택한 프로젝트에 저장하고 점검합니다.
                                                </p>
                                            </div>
                                            <button
                                                onClick={handleIngest}
                                                disabled={isIngesting}
                                                className="bg-white text-slate-900 px-8 py-3 rounded-xl font-bold text-sm hover:bg-blue-50 transition-all flex items-center justify-center gap-3 mx-auto shadow-lg hover:scale-105 active:scale-95 disabled:opacity-50 min-w-[200px]"
                                            >
                                                {isIngesting ? <Loader2 className="animate-spin" size={16} /> : <ShieldCheck size={16} className="text-blue-600" />}
                                                {isIngesting ? "자료를 저장하고 점검하는 중입니다." : "저장하고 점검하기"}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-8 animate-in zoom-in-95 duration-500">
                                            <div className="bg-emerald-500/10 border border-emerald-500/20 p-8 rounded-2xl space-y-4 relative overflow-hidden">
                                                <div className="flex justify-center mb-2">
                                                    <div className="w-12 h-12 bg-emerald-500/20 rounded-full flex items-center justify-center">
                                                        <ShieldCheck className="text-emerald-500" size={24} />
                                                    </div>
                                                </div>
                                                <h3 className="text-xl font-bold text-white tracking-tight">자료를 저장했습니다</h3>
                                                <div className="space-y-1">
                                                    <p className="text-slate-300 text-sm font-medium">전표 점검을 마쳤습니다. 검토할 항목을 확인해 주세요.</p>
                                                    <p className="text-slate-500 text-xs italic">같은 자료를 다시 올려도 중복 저장하지 않습니다.</p>
                                                </div>
                                            </div>
                                            <div className="flex gap-3 justify-center">
                                                <button onClick={() => { setIngestionStatus(null); setUploadedFiles([]); setStep(1); }} className="bg-white/5 border border-white/10 text-slate-300 px-6 py-2.5 rounded-lg font-bold text-xs uppercase tracking-wider hover:bg-white/10 transition-all">추가 업로드</button>
                                                <button onClick={() => navigate('/issues')} className="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-bold text-xs uppercase tracking-wider hover:bg-blue-700 transition-all flex items-center gap-2">
                                                    
                                                    검토 사항과 소명 <MoveRight size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <style>{`
                .animate-spin-slow { animation: spin 8s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(59,130,246,0.2); }
            `}</style>
            
        </div>
    );
}

const Plus = ({ size }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
);
