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

export class Queue{
 #items=[];#head=0;
 push(e){this.#items.push(e);}
 pop(){if(!this.size)return;const e=this.#items[this.#head++];if(this.#head>64&&this.#head*2>=this.#items.length){this.#items=this.#items.slice(this.#head);this.#head=0;}return e;}
 get size(){return this.#items.length-this.#head;}
 snapshot(){return this.#items.slice(this.#head);}
}
export class MinHeap{
 a=[]; positions=new Map();
 less(x,y){return x.d<y.d||(x.d===y.d&&x.seq<y.seq);}
 swap(i,j){const a=this.a;[a[i],a[j]]=[a[j],a[i]];this.positions.set(a[i].u,i);this.positions.set(a[j].u,j);}
 up(i){while(i>0){const p=(i-1)>>1;if(!this.less(this.a[i],this.a[p]))break;this.swap(i,p);i=p;}}
 push(e){if(this.positions.has(e.u))throw Error('Tile already in heap');const i=this.a.length;this.a.push(e);this.positions.set(e.u,i);this.up(i);}
 decrease(u,d){const i=this.positions.get(u);if(i==null||d>=this.a[i].d)throw Error('Invalid decrease-key');this.a[i]={...this.a[i],d};this.up(i);}
 pop(){if(!this.size)return;const root=this.a[0],last=this.a.pop();this.positions.delete(root.u);
  if(this.size){this.a[0]=last;this.positions.set(last.u,0);let i=0;while(i*2+1<this.size){let j=i*2+1;if(j+1<this.size&&this.less(this.a[j+1],this.a[j]))j++;if(!this.less(this.a[j],this.a[i]))break;this.swap(i,j);i=j;}}
  return root;
 }
 get size(){return this.a.length;}
 snapshot(){return this.a.slice();}
}
export function reconstruct(parent,start,goal){
 const stack=[];for(let u=goal;u!==-1;u=parent[u]){stack.push(u);if(u===start)break;}if(stack.at(-1)!==start)return [];
 const route=[];while(stack.length)route.push(stack.pop());return route;
}
export function solve(map,mode,{trace=true,start=map.start,goal=map.goal}={}){
 const bfs=mode==='bfs',front=bfs?new Queue():new MinHeap(),size=map.n**2;
 const dist=Array(size).fill(Infinity),parent=new Int32Array(size).fill(-1),settled=new Set(), events=[];
 const stats={processed:0,push:0,pop:0,decrease:0,peak:0};
 let seq=0,lastFront=[];const emit=(type,fields={},changed=false)=>{
  if(!trace)return;if(changed)lastFront=front.snapshot();
  events.push({type,...fields,front:lastFront});
 };
 function push(u,d){front.push({u,d,seq:seq++});stats.push++;stats.peak=Math.max(stats.peak,front.size);}
 let route=[];
 if(passable(map,start)&&passable(map,goal)){
  dist[start]=0;push(start,0);emit('init',{u:start,d:0},true);
  while(front.size){
   const {u,d}=front.pop();stats.pop++;stats.processed++;settled.add(u);emit('pop',{u,d},true);
   if(u===goal){route=reconstruct(parent,start,goal);break;}
   for(const v of neighbors(map.n,u)){
    if(!passable(map,v)||settled.has(v))continue;
    const weight=bfs?1:moveCost(map,u,v),old=dist[v],now=d+weight;
    if(now>=old){emit('skip',{u,d,v,old,now,weight});continue;}
    dist[v]=now;parent[v]=u;
    if(Number.isFinite(old)){front.decrease(v,now);stats.decrease++;emit('decrease',{u,d,v,old,now,weight},true);}
    else{push(v,now);emit('push',{u,d,v,old,now,weight},true);}
   }
  }
 }
 emit('finish',{u:route.length?goal:null,route});
 return {events,stats,route,hops:route.length?route.length-1:Infinity,
  cost:route.length?route.slice(1).reduce((sum,v,i)=>sum+moveCost(map,route[i],v),0):Infinity};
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
