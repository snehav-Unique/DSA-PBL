import {test} from 'node:test';
import assert from 'node:assert/strict';
import solver from '../api/solve.js';
import {makePracticeMap,solverBoard,solve} from '../dist/engine.mjs';
import {unpackResult} from '../dist/c-solver.mjs';

const url='http://localhost/api/solve';
const post=(data,headers={'Content-Type':'application/json'})=>solver.fetch(new Request(url,{method:'POST',headers,body:JSON.stringify(data)}));

test('POST /api/solve runs both C algorithms and returns the teaching trace',async()=>{
 const map=makePracticeMap(8,'muddy'),response=await post(solverBoard(map));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.engine,'c-wasm');
 assert.deepEqual([data.bfs.hops,data.bfs.cost,data.dij.hops,data.dij.cost],[7,11,9,9]);
 assert.deepEqual(unpackResult(data.bfs),solve(map,'bfs'));
 assert.deepEqual(unpackResult(data.dij),solve(map,'dij'));
});
test('API rejects invalid costs, oversized requests, wrong method and wrong media type',async()=>{
 const board=solverBoard(makePracticeMap(4,'grassland'));
 board.edges[0]=-1;
 assert.equal((await post(board)).status,400);
 assert.equal((await post('x'.repeat(65537))).status,413);
 assert.equal((await post({},{})).status,415);
 const response=await solver.fetch(new Request(url));
 assert.equal(response.status,405);assert.equal(response.headers.get('Allow'),'POST');
});
