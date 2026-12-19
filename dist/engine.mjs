import {runCore,unpackResult} from './c-solver.mjs';

// The graph is implicit: a tile is a vertex and valid cardinal moves are edges.
export const TERRAINS = {
  grass:{name:'Grass',cost:1,color:'#75a849'}, stone:{name:'Stone',cost:2,color:'#879495'},
  sand:{name:'Sand',cost:3,color:'#d5b573'}, mud:{name:'Mud',cost:5,color:'#936641'},
  water:{name:'Water',cost:8,color:'#429ab8'}, mountain:{name:'Mountain',cost:null,color:'#798390'},
  wall:{name:'Wall',cost:null,color:'#414851'},
};
export const LEVELS = [
 {id:'grassland',name:'Open Grassland',chapter:'01',goal:'bfs',lesson:'Learn why a FIFO queue explores the world in layers.'},
 {id:'maze',name:'Stone Maze',chapter:'02',goal:'bfs',lesson:'Walls block edges. Find a path with the fewest moves.'},
 {id:'muddy',name:'Muddy Shortcut',chapter:'03',goal:'dij',lesson:'The shorter route crosses mud. Is it actually cheaper?'},
 {id:'river',name:'River Crossing',chapter:'04',goal:'dij',lesson:'Save energy by finding the bridge instead of wading through water.'},
 {id:'valley',name:'Mountain Valley',chapter:'05',goal:'dij',lesson:'Predict which valley route each algorithm will choose.'},
 {id:'custom',name:'Custom Map',chapter:'06',goal:'dij',lesson:'Paint terrain, move the endpoints, and test your own hypothesis.'},
];
export const HEAP_LEVEL={id:'heap',name:'Bridge Toll Lab',chapter:'LAB',goal:'dij',lesson:'One-way tolls change edge costs. Predict when a heap entry moves up.'};
export function neighbors(n,u){
 const r=Math.floor(u/n), c=u%n;
 return [c<n-1?u+1:-1,r<n-1?u+n:-1,c?u-1:-1,r?u-n:-1].filter(v=>v>=0);
}
export function makeMap(n,id){
 if(!Number.isInteger(n)||n<4||n>32)throw new RangeError('Grid size must be a whole number from 4 to 32.');
 const tiles=Array(n*n).fill('grass');let start=0,goal=n*n-1;const edges={};
 if(id==='maze'){
  for(let x=1;x<n-1;x+=2)for(let y=0;y<n;y++)if(y!==(x%4===1?n-1:0))tiles[y*n+x]='wall';
  for(let i=0;i<tiles.length;i++)if(tiles[i]==='grass'&&(i*17+7)%9<3)tiles[i]='stone';
 } else if(id==='muddy'){
  const width=Math.min(n,5);tiles.fill('wall');start=n;goal=n+width-1;
  for(let x=0;x<width;x++){tiles[x]='grass';tiles[n+x]=(x===0||x===width-1)?'grass':'mud';}
 } else if(id==='river'){
  start=n;goal=2*n-1;const middle=Math.floor(n/2),bridge=n-2;
  for(let r=0;r<n;r++)tiles[r*n+middle]=r===bridge?'grass':'water';
  for(let i=0;i<tiles.length;i++)if(tiles[i]==='grass'&&i%n!==middle&&(i*13+7)%11===0)tiles[i]='sand';
 } else if(id==='valley'){
  const middle=Math.floor(n/2);
  for(let i=0;i<tiles.length;i++){const x=i%n,y=Math.floor(i/n);if(y===0||x===n-1)continue;
    if(x===middle&&y!==n-2)tiles[i]='mountain';else if((x*13+y*17)%9<3)tiles[i]='mud';else if((x+y)%4===0)tiles[i]='stone';
  }
 } else if(id==='heap'){
  tiles.fill('wall');
  for(const i of [0,1,2,n,n+1])tiles[i]='grass';
  goal=n+1;
  Object.assign(edges,{['0>'+n]:2,'1>2':4,['1>'+(n+1)]:8});
 }
 tiles[start]=tiles[goal]='grass';
 const coins=neighbors(n,start).concat(neighbors(n,goal)).filter((i,p,a)=>a.indexOf(i)===p&&i!==start&&i!==goal&&tiles[i]==='grass');
 return {n,id,tiles,start,goal,edges,coins};
}
// Adventure boards use only grass, plus at most one wall and one mud tile.
export function makePracticeMap(n,id){
 const map=makeMap(n,'grassland'), middle=Math.floor(n/2);
 map.id=id;map.practice=true;
 if(id==='maze'){
  map.start=n*middle;map.goal=map.start+n-1;
  map.tiles[map.start+middle]='wall';
 } else if(id==='muddy'){
  map.start=n*middle;map.goal=map.start+n-1;
  map.tiles[map.start+middle]='mud';map.tiles[map.goal+n]='wall';
 }
 map.coins=[...new Set([...neighbors(n,map.start),...neighbors(n,map.goal)])]
  .filter(u=>u!==map.start&&u!==map.goal&&map.tiles[u]==='grass');
 return map;
}
export function moveCost(map,u,v){return map.edges?.[u+'>'+v]??TERRAINS[map.tiles[v]]?.cost??null;}
export const passable=(map,u)=>TERRAINS[map.tiles[u]]?.cost!=null;

// Build the numeric board once per call; the C core owns traversal and cost.
export function solverBoard(map,start=map.start,goal=map.goal){
 const n=map.n,open=map.tiles.map((_,u)=>Number(passable(map,u))),edges=Array(n*n*4).fill(0);
 for(let u=0;u<open.length;u++){
  if(!open[u])continue;
  const cs=[u%n<n-1?u+1:-1,u+n<n*n?u+n:-1,u%n>0?u-1:-1,u>=n?u-n:-1];
  for(let i=0;i<4;i++)if(open[cs[i]])edges[4*u+i]=moveCost(map,u,cs[i]);
 }
 return {n,start,goal,open,edges};
}
export function solve(map,mode,{trace=true,start=map.start,goal=map.goal}={}){
 return unpackResult(runCore(solverBoard(map,start,goal),mode,trace));
}
// Compare this move plus the best remaining route to the best route before moving.
export function extraForMove(map,mode,from,to){
 const weight=moveCost(map,from,to);
 if(weight==null||!neighbors(map.n,from).includes(to))return null;
 const metric=mode==='bfs'?'hops':'cost';
 const before=solve(map,mode,{trace:false,start:from})[metric];
 const after=solve(map,mode,{trace:false,start:to})[metric];
 return Number.isFinite(before)&&Number.isFinite(after)?Math.max(0,(mode==='bfs'?1:weight)+after-before):null;
}
export const HINTS={next:5,bfs:15,dij:20};
export function createRun(map){return {u:map.start,trail:[map.start],energy:0,coins:100,earned:0,spent:0,collected:new Set(),won:map.start===map.goal};}
export function movePlayer(map,run,to){
 if(run.won||!neighbors(map.n,run.u).includes(to)||!passable(map,to))return run;
 const found=map.coins.includes(to)&&!run.collected.has(to),collected=new Set(run.collected);
 if(found)collected.add(to);
 return {...run,u:to,trail:[...run.trail,to],energy:run.energy+moveCost(map,run.u,to),coins:run.coins+(found?5:0),earned:run.earned+(found?5:0),collected,won:to===map.goal};
}
export function buyHint(map,run,kind,objective){
 const price=HINTS[kind];if(!price||run.coins<price)return {run,error:'Not enough coins.'};
 if(run.won)return {run,error:'You’re already at the chest.'};
 const mode=kind==='next'?objective:kind;
 const {route}=solve(map,mode,{start:run.u,trace:false});
 if(!route.length)return {run,error:'No route from here. No coins charged.'};
 return {run:{...run,coins:run.coins-price,spent:run.spent+price},route:kind==='next'?route.slice(0,2):route,mode};
}
export function score(run,objective,optimum){
 if(!run.won)return 0;const used=objective==='bfs'?run.trail.length-1:run.energy;
 return Math.max(0,100+run.earned-5*Math.max(0,used-optimum)-run.spent);
}
