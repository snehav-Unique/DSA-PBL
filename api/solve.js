import { API_VERSION, runCore, validateBoard } from '../dist/c-solver.mjs';

const MAX_BODY=64*1024;
function json(value,status=200,extra={}) {
 return Response.json(value,{status,headers:{'Cache-Control':'no-store',...extra}});
}
export default {
 // HTTP adapter only: reject bad input, then ask the compiled C engine for both results.
 async fetch(request) {
  if(request.method!=='POST')return json({error:'Use POST.'},405,{Allow:'POST'});
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))
   return json({error:'Expected application/json.'},415);
  if(Number(request.headers.get('content-length'))>MAX_BODY) return json({error:'Board request too large.'},413);
  let board;
  try {
   // Bound requests even when a proxy/client did not send Content-Length.
   const reader=request.body?.getReader(), chunks=[];let size=0;
   if(!reader)throw new Error('Missing body');
   while(true){
    const {value,done}=await reader.read();if(done)break;
    size+=value.byteLength;
    if(size>MAX_BODY){ await reader.cancel().catch(()=>{});return json({error:'Board request too large.'},413); }
    chunks.push(value);
   }
   const input=new Uint8Array(size);let at=0;
   for(const chunk of chunks){input.set(chunk,at);at+=chunk.byteLength;}
   board=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(input));validateBoard(board);
  }catch{return json({error:'Invalid board.'},400);}
  try {
   // Run synchronously and copy each result before reusing WebAssembly memory.
   return json({engine:'c-wasm',version:API_VERSION,bfs:runCore(board,'bfs'),dij:runCore(board,'dij')});
  }catch{
   return json({error:'The pathfinding engine could not complete this request.'},500);
  }
 }
};
