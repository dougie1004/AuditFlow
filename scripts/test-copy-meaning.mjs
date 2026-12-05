import fs from 'node:fs';import ts from 'typescript';import vm from 'node:vm';import assert from 'node:assert/strict';
const js=ts.transpileModule(fs.readFileSync('src/lib/audit-language.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
const exports={};vm.runInNewContext(js,{exports,require:p=>JSON.parse(fs.readFileSync('src/content/'+p.split('/').pop(),'utf8')),Intl,Date});
assert.equal(exports.plainAuditText('승인 금액 ₩1,200,000'),'승인 금액 ₩1,200,000');
assert.equal(exports.plainAuditText('금액: ₩1,200,000원'),'금액: 1,200,000원');
assert.equal(exports.plainAuditText('담당 연구원 이민수'),'담당 연구원 이민수');
assert.match(exports.displayDateTime('2026-11-22 07:23:02'),/04:23/);
fs.writeFileSync('live_dashboard/copy_review/meaning-preservation-checks.json',JSON.stringify({status:'PASS',checks:['Standalone currency symbol preserved','Duplicate won units normalized without changing amount','Person name spacing preserved','SQLite UTC timestamp displayed in Korea time']},null,2));console.log('PASS: 4 currency/name/time meaning checks');
