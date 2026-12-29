import test from 'node:test';
import assert from 'node:assert/strict';
import {makePracticeMap,solve} from '../dist/engine.mjs';
import {lessonFrames,explainLesson} from '../dist/lesson.mjs';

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
