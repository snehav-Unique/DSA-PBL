import test from 'node:test';
import assert from 'node:assert/strict';
import {makePracticeMap,solve} from '../dist/engine.mjs';
import {lessonFrames} from '../dist/lesson.mjs';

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
