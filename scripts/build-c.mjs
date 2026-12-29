import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync,mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const temp=mkdtempSync(join(tmpdir(),'blockquest-wasm-'));
try{
 const output=join(temp,'pathfinder.wasm');
 const clang=process.env.CLANG||'clang';
 const options=process.env.ZIG_CC==='1'?['cc','-target','wasm32-freestanding']:['--target=wasm32'];
 const symbols=['bq_weights','bq_open','bq_route','bq_result','bq_events','bq_snapshots','bq_checked','bq_solve'];
 execFileSync(clang,[...options,'-std=c11','-O2','-Wall','-Wextra','-Werror','-ffreestanding','-fno-builtin',
  '-nostdlib','-Wl,--no-entry','-Wl,--export-memory','-Wl,--strip-all',
  ...symbols.map(s=>'-Wl,--export='+s),fileURLToPath(new URL('../backend/pathfinder.c',import.meta.url)),'-o',output],
  {stdio:'inherit'});
 const encoded=readFileSync(output).toString('base64');
 writeFileSync(new URL('../dist/pathfinder.wasm.mjs',import.meta.url),
  '// Generated from backend/pathfinder.c by npm run build:c. Do not edit.\nexport const wasmBase64 = '+JSON.stringify(encoded)+';\n');
}finally{rmSync(temp,{recursive:true,force:true});}
