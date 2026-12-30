import test from 'node:test';
import assert from 'node:assert/strict';
import {makePracticeMap,solve,extraForMove} from '../dist/engine.mjs';

test('practice boards stay navigable with at most two special tiles',()=>{
 for(const n of [6,8,10])for(const level of ['grassland','maze','muddy']){
  const map=makePracticeMap(n,level);
  const special=map.tiles.filter(t=>t!=='grass');
  assert.ok(special.length<=2);
  assert.ok(special.every(t=>t==='mud'||t==='wall'));
  assert.ok(solve(map,'bfs').route.length);
  assert.ok(solve(map,'dij').route.length);
 }
});

test('one mud tile is enough to distinguish the fastest route from the cheapest',()=>{
 for(const n of [6,8,10]){
  const map=makePracticeMap(n,'muddy'), bfs=solve(map,'bfs'), dij=solve(map,'dij');
  assert.ok(bfs.hops<dij.hops);
  assert.ok(dij.cost<bfs.cost);
 }
});

test('move coach accepts tied detours and explains the price of stepping into mud',()=>{
 const n=8, maze=makePracticeMap(n,'maze'), muddy=makePracticeMap(n,'muddy');
 assert.equal(extraForMove(maze,'bfs',maze.start,maze.start-n),0);
 assert.equal(extraForMove(maze,'bfs',maze.start,maze.start+n),0);
 assert.equal(extraForMove(muddy,'dij',muddy.start+3,muddy.start+4),2);
 assert.equal(extraForMove(muddy,'bfs',muddy.start+3,muddy.start+4),0);
 assert.equal(extraForMove(maze,'bfs',maze.start+3,maze.start+4),null);
});
