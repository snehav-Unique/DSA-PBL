import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,makeMap,neighbors,passable,moveCost,solve,Queue,MinHeap,createRun,movePlayer,buyHint,score} from '../dist/engine.mjs';
import {searchState,geometry,pick} from '../dist/view.mjs';

test('queue is FIFO through compaction and empty pops',()=>{
 const q=new Queue();
 for(let i=0;i<300;i++)q.push(i);
 for(let i=0;i<250;i++)assert.equal(q.pop(),i);
 assert.deepEqual(q.snapshot(),Array.from({length:50},(_,i)=>250+i));
 for(let i=250;i<300;i++)assert.equal(q.pop(),i);
 assert.equal(q.pop(),undefined);
});
test('indexed heap reorders decreased keys and preserves stable ties',()=>{
 const h=new MinHeap();[9,5,4,8,4].forEach((d,u)=>h.push({d,u,seq:u}));h.decrease(0,2);
 assert.deepEqual(Array.from({length:5},()=>h.pop().u),[0,2,4,1,3]);
 assert.equal(h.size,0);assert.equal(h.positions.size,0);
});
test('Muddy Shortcut has 4 moves / 16 energy vs 6 moves / 6 energy',()=>{
 const m=makeMap(8,'muddy'),a=solve(m,'bfs'),b=solve(m,'dij');
 assert.deepEqual([a.hops,a.cost,b.hops,b.cost],[4,16,6,6]);
 assert.equal(b.stats.decrease,0);
 const state=searchState(b.events,b.events.length);assert.deepEqual(state.route,b.route);
});
test('Bridge Toll Lab shows a real heap reordering from 9 to 3',()=>{
 const m=makeMap(8,'heap'),a=solve(m,'dij'),j=a.events.findIndex(e=>e.type==='decrease');
 assert.ok(j>0);assert.equal(a.events[j-1].front[0].u,2);
 assert.deepEqual([a.events[j].old,a.events[j].now,a.events[j].front[0].u],[9,3,m.goal]);
 assert.deepEqual(a.route,[0,8,9]);assert.equal(a.cost,3);assert.equal(a.stats.decrease,1);
});
// Slow repeated-relaxation reference; no heap and no traversal queue.
function reference(m,weighted){
 const d=m.tiles.map(()=>Infinity);d[m.start]=0;
 for(let k=0;k<d.length-1;k++){
  let changed=false;
  for(let u=0;u<d.length;u++)if(Number.isFinite(d[u]))for(const v of neighbors(m.n,u)){
   if(!passable(m,v))continue;
   const next=d[u]+(weighted?moveCost(m,u,v):1);
   if(next<d[v]){d[v]=next;changed=true;}
  }
  if(!changed)break;
 }
 return d[m.goal];
}
test('all 203 level/size combinations agree with an independent reference',()=>{
 for(const id of [...LEVELS.map(l=>l.id),'heap'])for(let n=4;n<=32;n++){
  const m=makeMap(n,id),a=solve(m,'bfs',{trace:false}),b=solve(m,'dij',{trace:false});
  assert.equal(a.hops,reference(m,false),id+' n='+n+' BFS');assert.equal(b.cost,reference(m,true),id+' n='+n+' Dijkstra');
  for(const r of [a,b]){assert.equal(r.route[0],m.start);assert.equal(r.route.at(-1),m.goal);
   assert.ok(r.route.slice(1).every((v,i)=>neighbors(n,r.route[i]).includes(v)&&passable(m,v)));}
 }
});
test('unreachable and same-tile cases have coherent routes and hint handling',()=>{
 const m=makeMap(4,'custom');m.tiles.fill('wall');m.tiles[m.start]=m.tiles[m.goal]='grass';
 for(const alg of ['bfs','dij']){
  assert.deepEqual(solve(m,alg).route,[]);
  assert.equal(solve(m,alg,{start:m.goal}).cost,0);
  assert.equal(solve(m,alg,{start:m.goal}).hops,0);
 }
 const run=createRun(m);assert.equal(buyHint(m,run,'dij','dij').run.coins,100);
 assert.equal(movePlayer(m,run,m.goal),run);
});
test('Adventure costs, hint origin, coin anti-farming, goal and score',()=>{
 const m=makeMap(8,'muddy');let r=createRun(m);
 assert.equal(movePlayer(m,r,16),r);r=movePlayer(m,r,0);assert.equal(r.energy,1);
 assert.equal(r.coins,105);r=movePlayer(m,r,8);r=movePlayer(m,r,0);assert.equal(r.coins,105);
 const hint=buyHint(m,r,'next','dij');assert.deepEqual(hint.route,[0,1]);
 assert.equal(hint.run.coins,100);assert.equal(hint.run.spent,5);
 r=hint.run;for(const v of [1,2,3,4,12])r=movePlayer(m,r,v);
 assert.equal(r.won,true);assert.equal(r.energy,8);assert.equal(r.trail.length-1,8);
 assert.equal(score(r,'dij',6),95);assert.equal(movePlayer(m,r,4),r);
 assert.equal(buyHint(m,{...createRun(m),coins:0},'bfs','bfs').error,'Not enough coins.');
 assert.equal(score({...r,energy:1000},'dij',6),0);
});
test('canvas centers invert to tile coordinates at every grid size and zoom',()=>{
 const cv={width:1000,height:640,getBoundingClientRect:()=>({left:10,top:20,width:500,height:320})};
 for(const n of [4,8,32])for(const z of [.65,1,1.45])for(let u=0;u<n*n;u++){
  const [x,y]=geometry(cv,n,z).xy(u);assert.equal(pick(cv,{clientX:10+x/2,clientY:20+y/2},n,z),u);
 }
});
