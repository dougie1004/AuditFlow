import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { open } from '@tauri-apps/plugin-dialog';
import { invoke } from '@tauri-apps/api/core';
import { FolderOpen, Pause, Play, RefreshCw } from 'lucide-react';
import { hasAuditBackend, isTauri, isWorkflowTest, safeInvoke } from '../lib/tauri-bridge';
import { displayDateTime, userError } from '../lib/audit-language';
interface IntakeJob { id: string; file_name: string; state: string; rows: number; findings: number; report_state: string; error: string | null; updated_at: string }
interface IntakeStatus {
  folder: { path: string; enabled: boolean; auto_report: boolean; error: string | null; last_checked_at: string | null } | null;
  jobs: IntakeJob[]; waiting: number; worker_running: boolean; worker_error?: string | null;
}
const labels: Record<string, string> = { WAITING: '복사 완료 확인 중', PROCESSING: '점검 중', DONE: '점검 완료', DUPLICATE: '같은 내용 · 중복 제외', CHANGED: '수정된 파일 · 직접 검토 필요', FAILED: '처리 실패', SKIPPED: '처리 제외' };
const request = <T,>(command: string, args: Record<string, unknown>): Promise<T> => isTauri() ? invoke<T>(command, args) : safeInvoke<T>(command, args);
export default function AutoIntakePanel({ projectId }: { projectId: string | null }) {
  const [data, setData] = useState<IntakeStatus | null>(null);
  const [path, setPath] = useState('');
  const [autoReport, setAutoReport] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsRestart, setNeedsRestart] = useState(false);
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const lastDone = useRef('');
  const configured = useRef(false);
  useEffect(() => {
    const scope = ++version.current;
    setData(null); setPath(''); setError(null); setLoadError(null); setNeedsRestart(false); setNotice(''); setBusy(false);
    configured.current = false; lastDone.current = '';
    if (!projectId || !hasAuditBackend()) return;
    let disposed = false; let inFlight = false; let unsupported = false;
    const load = async () => {
      if (disposed || inFlight || unsupported) return;
      const requestVersion = version.current;
      inFlight = true;
      try {
        const status = await request<IntakeStatus>('get_auto_intake_status', { projectId });
        if (disposed || requestVersion !== version.current) return;
        setData(status); setLoadError(null);
        if (!configured.current) { setPath(status.folder?.path || ''); setAutoReport(status.folder?.auto_report ?? true); configured.current = true; }
        const done = status.jobs.find(job => job.state === 'DONE');
        if (done && done.id !== lastDone.current) {
          lastDone.current = done.id;
          setNotice(`${done.file_name}: ${done.rows}행을 점검했습니다. 검토할 항목은 ${done.findings}건입니다.`);
        }
      } catch (err) {
        if (disposed || requestVersion !== version.current) return;
        if (/not found|unknown command|invalid command/i.test(String(err))) { unsupported = true; setNeedsRestart(true); }
        else setLoadError(userError(err));
      } finally { inFlight = false; }
    };
    void load(); const timer = window.setInterval(() => void load(), 2000);
    return () => { disposed = true; window.clearInterval(timer); if (version.current === scope) version.current++; };
  }, [projectId]);
  const apply = async (command: string, args: Record<string, unknown>) => {
    if (!projectId) return;
    const currentProject = projectId; const actionVersion = ++version.current;
    setBusy(true); setError(null);
    try {
      const result = await request<IntakeStatus>(command, { projectId: currentProject, ...args });
      if (actionVersion !== version.current) return;
      setData(result); setNotice(command === 'pause_auto_intake' ? (args.paused ? '자동 점검을 일시정지했습니다.' : '자동 점검을 다시 시작했습니다.') : command === 'disconnect_auto_intake' ? '폴더 연결을 해제했습니다. 등록한 자료와 점검 결과는 유지합니다.' : command === 'retry_auto_intake_job' ? '실패한 파일을 다시 확인합니다.' : '폴더를 연결했습니다. 현재 폴더에 있는 파일부터 확인합니다.');
    } catch (err) { if (actionVersion === version.current) setError(userError(err)); }
    finally { if (actionVersion === version.current) setBusy(false); }
  };
  const chooseFolder = async () => {
    const selectionVersion = version.current;
    try {
      const selected = await open({ directory: true, multiple: false, title: '이 프로젝트의 자동 수집 폴더 선택' });
      if (selectionVersion === version.current && typeof selected === 'string') setPath(selected);
    } catch (err) { if (selectionVersion === version.current) setError(userError(err)); }
  };
  if (!projectId) return null;
  if (!hasAuditBackend()) return <section className="mx-auto mb-8 max-w-7xl rounded-2xl border border-slate-700 p-5 text-sm text-slate-400">폴더 자동 점검은 데스크톱 앱에서 사용할 수 있습니다.</section>;
  return <section aria-labelledby="auto-intake-title" className="mx-auto mb-8 max-w-7xl rounded-2xl border border-blue-500/25 bg-slate-900/70 p-6 text-slate-200">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 id="auto-intake-title" className="text-xl font-bold">폴더에 넣으면 자동 점검</h2>
        <p className="mt-2 text-sm text-slate-400">이 프로젝트의 폴더를 연결하면 새 전표 파일을 찾아 저장하고 점검합니다. 앱이 켜져 있는 동안 작동합니다.</p></div>
      <span className="rounded-full bg-slate-800 px-3 py-1 text-xs">{needsRestart ? '앱 재실행 필요' : !data ? '연결 상태 확인 중' : !data.folder ? '폴더 미연결' : !data.folder.enabled ? '일시정지' : data.worker_running ? '새 파일 확인 중' : '자동 점검 준비 중'}</span>
    </div>
    {needsRestart ? <p className="mt-4 text-sm text-amber-200">자동 수집 기능을 사용하려면 업데이트한 앱을 다시 실행해 주세요. 기존 자료 올리기는 계속 사용할 수 있습니다.</p> : <>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="min-w-0 flex-1 text-xs text-slate-400">{isWorkflowTest() ? '시험 폴더 경로' : '선택한 폴더'}
          <input aria-label={isWorkflowTest() ? '시험 폴더 경로' : '선택한 폴더'} value={path} readOnly={!isWorkflowTest()} onChange={event => setPath(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200" placeholder="이 프로젝트에서 사용할 폴더를 선택해 주세요." />
        </label>
        {isTauri() && <button type="button" disabled={busy} onClick={() => void chooseFolder()} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm disabled:opacity-50"><FolderOpen size={16} />폴더 선택</button>}
        <button type="button" disabled={busy || !path.trim() || !data} onClick={() => void apply('configure_auto_intake', { folderPath: path, enabled: true, autoReport })} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold disabled:opacity-50">폴더 연결하고 자동 점검 시작</button>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={autoReport} disabled={busy} onChange={event => setAutoReport(event.target.checked)} />검토 항목이 있으면 보고서 초안도 자동 저장</label>
      <p className="mt-3 text-xs leading-relaxed text-slate-400">CSV·XLS·XLSX 파일을 지원합니다. 파일당 최대 50MB이며, 선택한 폴더 안의 파일만 확인합니다.</p>
      {data?.folder && <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
        <button type="button" disabled={busy} onClick={() => void apply('pause_auto_intake', { paused: data.folder?.enabled })} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 disabled:opacity-50">{data.folder.enabled ? <Pause size={14} /> : <Play size={14} />}{data.folder.enabled ? '일시정지' : '다시 시작'}</button>
        <button type="button" disabled={busy} onClick={() => void apply('disconnect_auto_intake', {})} className="text-xs text-slate-400 underline disabled:opacity-50">연결 해제</button>
        <span className="text-xs text-slate-400">대기 {data.waiting}건 · 최근 확인 {data.folder.last_checked_at ? displayDateTime(data.folder.last_checked_at) : '아직 확인 전'}</span>
        <Link to="/issues" className="text-blue-300 underline">검토 항목 보기</Link><Link to="/report" className="text-blue-300 underline">보고서 보기</Link>
      </div>}
      <p role="status" aria-live="polite" className="mt-3 text-sm text-emerald-300">{notice}</p>
      {(error || loadError || data?.folder?.error || data?.worker_error) && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error || loadError || data?.folder?.error || data?.worker_error}</p>}
      {data && data.jobs.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><caption className="mb-2 text-left text-xs text-slate-400">최근 파일 처리 내역 · 최대 50건</caption>
        <thead className="text-xs text-slate-400"><tr><th className="p-2">파일</th><th className="p-2">처리 상태</th><th className="p-2">점검 결과</th><th className="p-2">보고서 초안</th><th className="p-2">확인·재시도</th></tr></thead>
        <tbody>{data.jobs.map(job => <tr key={job.id} className="border-t border-slate-800"><td className="max-w-xs break-all p-2">{job.file_name}</td><td className="p-2">{labels[job.state] || '상태 확인 필요'}</td><td className="p-2">{job.state === 'DONE' ? `${job.rows}행 · 검토 ${job.findings}건` : '—'}</td><td className="p-2">{job.report_state === 'DONE' ? '저장 완료' : job.report_state === 'FAILED' ? '생성 실패' : job.report_state === 'NOT_NEEDED' ? '검토 항목 없음' : '—'}</td><td className="max-w-sm p-2 text-xs text-slate-400">{job.error}{job.state === 'FAILED' && <button type="button" disabled={busy} onClick={() => void apply('retry_auto_intake_job', { jobId: job.id })} className="mt-2 flex items-center gap-1 text-blue-300"><RefreshCw size={12} />다시 시도</button>}</td></tr>)}</tbody>
      </table></div>}
      <p className="mt-3 text-xs text-slate-500">폴더를 연결하면 기존 파일도 점검합니다. 일시정지는 처리 중인 파일을 마친 뒤 적용됩니다.</p>
    </>}
  </section>;
}
