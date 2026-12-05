// Component events run in JSDOM against the real isolated backend on port 5175.
// Test-only dependency: npm install --prefix .ui-test --no-save --package-lock=false --ignore-scripts jsdom@26.1.0
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const lab = process.cwd();
const { JSDOM } = require(path.join(lab, '.ui-test/node_modules/jsdom'));
const esbuild = require('esbuild');
const output = path.join(lab, 'live_dashboard/auto_intake_ui_validation');
const checks = [];
const sessionFile = path.join(lab, 'scratch/auto-intake-ui-session.json');
const nativeFetch = global.fetch;
let root; let dom;
async function api(command, args = {}) {
  const response = await nativeFetch('http://127.0.0.1:5175/__workflow_invoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command, args }) });
  const result = await response.json();
  assert.equal(result.ok, true, result.error);
  return result.value;
}
async function main() {
  await fs.mkdir(output, { recursive: true });
  const session = JSON.parse(await fs.readFile(sessionFile, 'utf8'));
  assert.match(session.identifier, /^com\.auditflow\.e2e-auto-/);
  const id = Date.now().toString(36);
  const a = `INTAKE-UI-A-${id}`, b = `INTAKE-UI-B-${id}`, demo = `INTAKE-UI-DEMO-${id}`;
  for (const [projectId, title] of [[a, '자동 수집 화면 시험 A'], [b, '자동 수집 화면 시험 B'], [demo, '폴더 자동 점검 시연 (시험)']]) {
    await api('create_audit_project', { project: { id: projectId, title, status: 'Planning', progress_pct: 0, findings_count: 0, risk_score: 0, start_date: '2026-06-01', end_date: '2026-06-30', lead_auditor: '시험 담당자' } });
  }
  const folder = path.join(lab, 'src-tauri/tests/auto_intake_drop', `controls-${id}`);
  const demoFolder = path.join(lab, 'src-tauri/tests/auto_intake_drop', `demo-${id}`);
  await fs.mkdir(folder, { recursive: true }); await fs.mkdir(demoFolder, { recursive: true });
  const fixture = await fs.readFile(path.join(lab, 'src-tauri/tests/golden_dataset/golden_ledger_sprint8a_utf8.csv'));
  dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1:5175/import' });
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'Event', 'MouseEvent', 'CustomEvent', 'Node']) Object.defineProperty(global, key, { value: key === 'window' ? dom.window : key === 'document' ? dom.window.document : dom.window[key], configurable: true });
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.fetch = (input, init) => nativeFetch(typeof input === 'string' && input.startsWith('/') ? 'http://127.0.0.1:5175' + input : input, init);
  await esbuild.build({ entryPoints: [path.join(lab, 'src/components/AutoIntakePanel.tsx')], outfile: path.join(lab, '.ui-test/AutoIntakePanel.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['react', 'react-dom', 'react-router-dom'], define: { 'import.meta.env': JSON.stringify({ DEV: true, VITE_WORKFLOW_UI: '1' }) }, plugins: [{ name: 'raw-text', setup(build) { build.onResolve({ filter: /\?raw$/ }, args => ({ path: path.resolve(args.resolveDir, args.path.slice(0, -4)), namespace: 'raw-text' })); build.onLoad({ filter: /.*/, namespace: 'raw-text' }, async args => ({ contents: await fs.readFile(args.path, 'utf8'), loader: 'text' })); } }] });
  const React = require('react'); global.React = React; const { act } = React;
  const { createRoot } = require('react-dom/client'); const { MemoryRouter } = require('react-router-dom');
  const Panel = require(path.join(lab, '.ui-test/AutoIntakePanel.cjs')).default;
  root = createRoot(document.getElementById('root'));
  const text = () => document.body.textContent;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const status = projectId => api('get_auto_intake_status', { projectId });
  const render = async projectId => { await act(async () => { root.render(React.createElement(MemoryRouter, null, React.createElement(Panel, { projectId }))); }); };
  const wait = async (predicate, label, timeout = 30000) => {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      let result;
      await act(async () => { result = await predicate(); if (!result) await sleep(100); });
      if (result) { checks.push(label); console.log('PASS:', label); return result; }
    }
    throw new Error('Timed out: ' + label + '\n' + text());
  };
  const click = async name => {
    const button = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === name);
    assert(button, 'Missing button: ' + name); assert.equal(button.disabled, false, 'Disabled button: ' + name);
    await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  const setPath = async value => {
    const input = document.querySelector('input[aria-label="시험 폴더 경로"]'); assert(input);
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  await render(a); await wait(() => text().includes('폴더 미연결'), 'Initial panel has no enabled folder');
  await setPath(folder); await click('폴더 연결하고 자동 점검 시작');
  await wait(async () => (await status(a)).folder?.enabled === true, 'Configure button persists the selected folder');
  await fs.writeFile(path.join(folder, '전표.csv'), fixture);
  await wait(async () => (await status(a)).jobs.some(job => job.state === 'DONE' && job.rows === 35 && job.findings === 22), 'Real background worker detects a filesystem copy: 35 rows / 22 findings');
  await wait(() => text().includes('35행 · 검토 22건') && text().includes('저장 완료'), 'Component polling displays actual findings and saved report');
  assert((await api('get_latest_professional_report', { projectId: a })).includes('검토 항목: 22건')); checks.push('Real report draft is retrievable');
  await click('일시정지'); await wait(async () => (await status(a)).folder?.enabled === false, 'Pause button disables folder intake');
  const one = '일자,계정코드,계정명,거래처,금액,적요\n2026-06-20,410900,기타비용,PAUSE_VENDOR,123456,시험 비용\n';
  await fs.writeFile(path.join(folder, '일시정지후.csv'), one);
  await act(async () => { await sleep(5500); });
  assert.equal((await status(a)).jobs.some(job => job.file_name === '일시정지후.csv'), false); checks.push('A filesystem copy stays unprocessed during pause');
  await click('다시 시작'); await wait(async () => (await status(a)).jobs.some(job => job.file_name === '일시정지후.csv' && job.state === 'DONE' && job.rows === 1), 'Resume button discovers the file added while paused');
  const beforeObjects = (await api('get_audit_objects', { projectId: a })).length;
  await fs.writeFile(path.join(folder, '같은내용.csv'), fixture);
  await wait(async () => (await status(a)).jobs.some(job => job.file_name === '같은내용.csv' && job.state === 'DUPLICATE'), 'A renamed duplicate is excluded by the live worker');
  assert.equal((await api('get_audit_objects', { projectId: a })).length, beforeObjects); checks.push('Duplicate does not append audit objects');
  await fs.writeFile(path.join(folder, '잘못된파일.csv'), 'date,amount\ninvalid,wrong');
  const failed = await wait(async () => (await status(a)).jobs.find(job => job.file_name === '잘못된파일.csv' && job.state === 'FAILED'), 'An invalid file is shown as a real failed job');
  await wait(() => text().includes('다시 시도'), 'Failed job exposes its retry action'); await click('다시 시도');
  await wait(async () => (await status(a)).jobs.some(job => job.id === failed.id && job.state === 'WAITING'), 'Retry button queues the correct failed job');
  await fs.writeFile(path.join(folder, '잘못된파일.csv'), one.replace('PAUSE_VENDOR', 'REPAIRED_VENDOR'));
  await wait(async () => (await status(a)).jobs.some(job => job.file_name === '잘못된파일.csv' && job.state === 'DONE'), 'Corrected file is detected and processed after retry');
  await render(b); await wait(() => text().includes('폴더 미연결') && document.querySelector('input').value === '' && !text().includes('전표.csv'), 'Changing projects clears the previous folder and file history');
  await setPath(folder); await click('폴더 연결하고 자동 점검 시작');
  await wait(() => text().includes('다른 프로젝트에 연결된 폴더입니다.'), 'Cross-project folder conflict is explained by the real backend');
  await act(async () => { await sleep(2500); }); assert(text().includes('다른 프로젝트에 연결된 폴더입니다.')); checks.push('Polling does not erase the user-facing configuration error');
  await render(a); await wait(() => text().includes('연결 해제'), 'Previous project configuration is restored');
  const objectCount = (await api('get_audit_objects', { projectId: a })).length;
  await click('연결 해제'); await wait(async () => (await status(a)).folder === null, 'Disconnect button removes the watch configuration');
  assert.equal((await api('get_audit_objects', { projectId: a })).length, objectCount); checks.push('Disconnect keeps registered evidence intact');
  await render(b); await wait(() => text().includes('폴더 미연결'), 'Another project is ready to explicitly reuse the disconnected folder');
  await setPath(folder); await click('폴더 연결하고 자동 점검 시작'); await wait(async () => (await status(b)).folder?.enabled === true, 'An explicitly reused folder can be configured by another project');
  await click('연결 해제'); await wait(async () => (await status(b)).folder === null, 'Reused test folder is disconnected after validation');
  await render(demo); await wait(() => text().includes('폴더 미연결'), 'Clean demonstration project starts disconnected');
  await setPath(demoFolder); await click('폴더 연결하고 자동 점검 시작'); await wait(async () => (await status(demo)).folder?.enabled === true, 'Clean demonstration is enabled through component events');
  await fs.writeFile(path.join(demoFolder, '자동점검_전표.csv'), fixture);
  await wait(async () => (await status(demo)).jobs.some(job => job.state === 'DONE' && job.rows === 35 && job.findings === 22 && job.report_state === 'DONE'), 'Clean demonstration automatically saves 35 rows, 22 findings and a report');
  await wait(() => text().includes('35행 · 검토 22건') && text().includes('저장 완료'), 'Final clean demonstration is rendered by the component');
  assert.deepEqual(await fs.readFile(path.join(demoFolder, '자동점검_전표.csv')), fixture); checks.push('Real filesystem source is byte-for-byte preserved');
  const result = { status: 'PASS', method: 'ReactDOM/JSDOM component events + actual isolated backend worker and real filesystem. Does not claim native browser clicks or OS directory dialog.', checks, project_id: demo, demo_folder: demoFolder, database: session.database };
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  await fs.writeFile(path.join(output, 'component-screen.txt'), text());
  await act(async () => root.unmount()); dom.window.close();
  console.log('PASS:', checks.length, 'component/live-backend checks. Demo project:', demo);
}
main().catch(async error => { console.error(error); await fs.mkdir(output, { recursive: true }); await fs.writeFile(path.join(output, 'result.json'), JSON.stringify({ status: 'FAIL', error: String(error), checks }, null, 2)); if (root) try { root.unmount(); } catch {} if (dom) dom.window.close(); process.exitCode = 1; });
