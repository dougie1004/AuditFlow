import fs from 'node:fs';import ts from 'typescript';import vm from 'node:vm';import assert from 'node:assert/strict';
const js=ts.transpileModule(fs.readFileSync('src/lib/audit-language.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
const exports={};vm.runInNewContext(js,{exports,require:p=>JSON.parse(fs.readFileSync('src/content/'+p.split('/').pop(),'utf8')),Intl,Date});
const footer='\n## 보고서를 읽기 전에\n\n검토 목록에 올랐다는 이유만으로 위반이나 부정행위가 확정되는 것은 아닙니다. 소명 답변의 사실 여부와 조치 결과는 감사 담당자가 직접 확인해야 합니다. 이 보고서는 관련 법규 준수를 인증하거나 모든 문제를 찾아냈음을 보장하지 않습니다.';
const notes=['자료에서 추가로 확인할 항목과 담당자의 소명 답변을 정리했습니다. AI 해설은 포함하지 않았습니다.','저장된 규칙 탐지 후보와 검토·소명 이력을 기준으로 작성했습니다. AI 해설이 포함되지 않은 데이터 기반 보고서입니다.','자료에서 추가로 확인할 항목과 담당자의 소명 답변을 정리했습니다.'];
for(const note of notes){const old='# 감사 보고서\n\n## 점검 결과 요약\n\n'+note+'\n\n- 검토 항목: 2건\n\n담당자 답변: AI 해설은 포함하지 않았습니다.\n금액: 123,456원'+footer+'\n';const result=exports.readableReport(old);assert.ok(!result.includes('정리했습니다.'));assert.ok(!result.includes('보고서를 읽기 전에'));assert.ok(result.includes('담당자 답변: AI 해설은 포함하지 않았습니다.'));assert.ok(result.includes('검토 항목: 2건'));assert.ok(result.includes('금액: 123,456원'));}
const forbidden={
 'src/components/AIAnalysisReport.tsx':['sig.reasoning.map','step.reasoning'],
 'src/pages/AuditWorkspace.tsx':['insight.score_formula'],
 'src/pages/EntityTimeline.tsx':['verdict.formula_used'],
 'src/pages/ExpertConsole.tsx':['adj.reasoning'],
 'src/pages/DataImport.tsx':['logs.map'],
 'src/pages/Dashboard.tsx':['AI 호출 비용 절감 추정액'],
};
for(const[file,terms]of Object.entries(forbidden)){const text=fs.readFileSync(file,'utf8');for(const term of terms)assert.ok(!text.includes(term),file+': '+term);}
fs.writeFileSync('live_dashboard/copy_cleanup_20261129/checks.json',JSON.stringify({status:'PASS',saved_report_versions:3,checks:['Fixed report boilerplate removed','User clarification text preserved','Amounts and counts preserved','Internal reasoning/formulas/logs not rendered','Internal cost metric removed']},null,2));console.log('PASS: saved report versions, user text preservation and internal-display checks');
