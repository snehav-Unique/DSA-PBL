import test from 'node:test';
import assert from 'node:assert/strict';
import {makePracticeMap,solve} from '../dist/engine.mjs';
import {lessonFrames,explainLesson,inspectStructures} from '../dist/lesson.mjs';

test('lessons compress the trace without dropping visits or the final route',()=>{
 for(const mode of ['bfs','dij']){
  const r=solve(makePracticeMap(8,'grassland'),mode);
  const s=lessonFrames(r.events);
  assert.ok(s.length<r.events.length/4);
  assert.equal(s.at(-1).frame,r.events.length);
  assert.equal(s.at(-1).reached,true);
  assert.equal(s.filter(x=>x.type==='wave').reduce((a,x)=>a+x.visited,0),r.stats.processed);
 }
});

test('lesson instructions follow the real next extraction and separate moves from energy',()=>{
 for(const algorithm of ['bfs','dij']){
  const result=solve(makePracticeMap(8,'muddy'),algorithm);
  for(const stage of lessonFrames(result.events)){
   const explanation=explainLesson(stage,algorithm,result,8);
   const next=result.events.slice(stage.frame).find(e=>e.type==='pop');
   if(stage.type!=='finish'&&next){
    assert.ok(explanation.next.includes('row '+(Math.floor(next.u/8)+1)+', column '+(next.u%8+1)));
    assert.ok(explanation.next.includes(next.d+(algorithm==='bfs'?' moves':' energy')));
   }
   if(stage.type==='finish'){
    assert.ok(explanation.action.includes(result.hops+' moves and '+result.cost+' energy'));
    assert.match(explanation.why,algorithm==='bfs'?/fewest moves/:/least energy/);
   }
  }
 }
});

test('unreachable lessons do not promise a route',()=>{
 const map=makePracticeMap(4,'grassland');
 map.tiles[1]=map.tiles[4]='wall';
 const result=solve(map,'dij'),stage=lessonFrames(result.events).at(-1);
 assert.equal(stage.reached,false);
 assert.equal(explainLesson(stage,'dij',result,4).title,'No route is possible');
});

test('C stack operations obey LIFO and reproduce the route; bitset matches visits',()=>{
 for(const mode of ['bfs','dij'])for(const n of [4,8,32]){
  const result=solve(makePracticeMap(n,'muddy'),mode),stack=[],popped=[];
  for(const event of result.events){
   if(event.type==='stack-push'){stack.push(event.u);assert.equal(event.d,stack.length);}
   if(event.type==='stack-pop'){assert.equal(stack.pop(),event.u);popped.push(event.u);assert.equal(event.d,stack.length);}
  }
  assert.deepEqual(popped,result.route);
  const state=inspectStructures(result.events,result.events.length,n*n);
  assert.deepEqual(state.route,result.route);
  assert.deepEqual(state.checked,result.checked);
  const visited=new Set(result.events.filter(e=>e.type==='pop').map(e=>e.u));
  for(let u=0;u<n*n;u++)assert.equal((result.checked[u>>>5]>>>(u&31))&1,Number(visited.has(u)));
  const full=result.events.findIndex(e=>e.type==='stack-pop');
  assert.deepEqual(inspectStructures(result.events,full,n*n).stack,result.route.toReversed());
  const phases=lessonFrames(result.events).filter(s=>s.type==='stack');
  assert.deepEqual(phases.map(s=>s.phase),['push','pop']);
  assert.deepEqual(inspectStructures(result.events,phases[0].frame,n*n).stack,result.route.toReversed());
  assert.deepEqual(inspectStructures(result.events,phases[1].frame,n*n).route,result.route);
 }
});

test('each C search resets bitset and stack, including unreachable and same-tile boards',()=>{
 const map=makePracticeMap(8,'grassland');
 solve(map,'dij');
 map.tiles[1]=map.tiles[8]='wall';
 const blocked=solve(map,'bfs');
 assert.deepEqual(blocked.checked,[1,0]);
 assert.ok(!blocked.events.some(e=>e.type.startsWith('stack-')));
 const same=solve(map,'dij',{start:0,goal:0});
 assert.deepEqual(same.events.filter(e=>e.type.startsWith('stack-')).map(e=>[e.type,e.u,e.d]),[['stack-push',0,1],['stack-pop',0,0]]);
 const silent=solve(map,'dij',{trace:false,start:0,goal:0});
 assert.deepEqual(silent.route,[0]);assert.deepEqual(silent.events,[]);assert.deepEqual(silent.checked,[1,0]);
});
