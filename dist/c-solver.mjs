// WebAssembly memory adapter only. All search and frontier operations are in C.
import { wasmBase64 } from './pathfinder.wasm.mjs';

const bytes=Uint8Array.from(atob(wasmBase64), c=>c.charCodeAt(0));
const {exports: core}=new WebAssembly.Instance(new WebAssembly.Module(bytes));
const mem=(address,length)=>new Int32Array(core.memory.buffer,address,length);
const API_VERSION=2;
export {API_VERSION};

// Numeric wire format: square board, endpoint indices, passable tiles, and
// four directed edge costs per tile (east, south, west, north).
export function validateBoard(board) {
 const {n,start,goal,open,edges}=board??{};
 const size=n*n;
 if(!Number.isInteger(n)||n<4||n>32||!Number.isInteger(start)||start<0||start>=size||
    !Number.isInteger(goal)||goal<0||goal>=size||
    !Array.isArray(open)||open.length!==size||open.some(v=>v!==0&&v!==1)||
    !Array.isArray(edges)||edges.length!==4*size||edges.some(v=>!Number.isInteger(v)||v<0||v>100))
   throw new RangeError('Invalid board: expected 4–32 tiles per side and integer edge costs 0–100.');
}

export function runCore(board,mode,trace=true) {
 // Copy the numeric board into C arrays, then call the C entry point.
 validateBoard(board);
 if(mode!=='bfs'&&mode!=='dij') throw new RangeError('Unknown algorithm.');
 const {n,start,goal,open,edges}=board;
 mem(core.bq_open(),open.length).set(open);
 mem(core.bq_weights(),edges.length).set(edges);
 if(!core.bq_solve(n,start,goal,Number(mode==='dij'),Number(trace))) throw Error('C pathfinder rejected board.');
 const [size,hops,cost,push,pop,decrease,peak,len,snapSize]=mem(core.bq_result(),9);
 // Copy WASM arrays: the same instance is reused by the next search.
 return {route:Array.from(mem(core.bq_route(),size)),hops,cost,stats:{processed:pop,push,pop,decrease,peak},
  checked:Array.from(new Uint32Array(core.memory.buffer,core.bq_checked(),Math.ceil(n*n/32))),
  events:Array.from(mem(core.bq_events(),9*len)),snapshots:Array.from(mem(core.bq_snapshots(),snapSize))};
}

export function unpackResult({route,hops,cost,stats,checked,events:packed,snapshots}) {
 // Translate compact numeric events into readable objects for the replay.
 const events=[], cached=new Map(), names=['','init','pop','push','decrease','skip','finish','stack-push','stack-pop'];
 for(let k=0;k<packed.length;k+=9) {
  const [id,u,d,v,old,now,weight,offset,size]=packed.slice(k,k+9);
  const type=names[id], key=offset+':'+size;
  if(!cached.has(key))cached.set(key,snapshots.slice(offset,offset+size).map(p=>({u:p&1023,d:p>>>10})));
  const front=cached.get(key);
  events.push(type==='finish'?{type,u:u<0?null:u,route,front}:id<=2||id>=7?{type,u,d,front}:
    {type,u,d,v,old:old<0?Infinity:old,now,weight,front});
 }
 return {route,hops:hops<0?Infinity:hops,cost:cost<0?Infinity:cost,stats,checked,events};
}
