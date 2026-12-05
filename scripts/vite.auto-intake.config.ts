import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
const session = JSON.parse(fs.readFileSync(path.resolve('scratch/auto-intake-ui-session.json'), 'utf8'));
export default defineConfig({plugins:[react()],cacheDir:'.vite-auto-intake',define:{'import.meta.env.VITE_WORKFLOW_UI':JSON.stringify('1')},server:{host:'127.0.0.1',port:5175,strictPort:true,watch:{ignored:['**/live_dashboard/**','**/scratch/**','**/src-tauri/target*/**']},proxy:{'/__workflow_invoke':{target:`http://127.0.0.1:${session.port}`,rewrite:()=>'/invoke',headers:{'X-AuditFlow-Test-Token':session.token}}}}});
