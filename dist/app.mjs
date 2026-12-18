import {LEVELS,HEAP_LEVEL,TERRAINS,makeMap,neighbors,passable,solve,createRun,movePlayer,buyHint,score,HINTS} from './engine.mjs';
import {draw,geometry,pick,searchState} from './view.mjs';
const $=id=>document.getElementById(id), $$=sel=>[...document.querySelectorAll(sel)];
const board=$('board'), modes=$$('[data-mode]'), algos=$$('[data-algo]'), hintBtns=$$('[data-hint]');
const levelList=[...LEVELS,HEAP_LEVEL], storageKey='block-routes-v2';
let saved={best:{},maps:{}};
try{const parsed=JSON.parse(localStorage.getItem(storageKey)||'{}'); saved={best:parsed.best||{},maps:parsed.maps||{}};}catch{}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch{}}
function element(tag,t,cls){const e=document.createElement(tag);if(t!=null)e.textContent=t;if(cls)e.className=cls;return e;}
const fmt=x=>Number.isFinite(x)?String(x):'—', coord=u=>'('+ (Math.floor(u/map.n)+1) +', '+ (u%map.n+1) +')';
let mode='adventure', algorithm='bfs', level=LEVELS[0], map, run, results={}, times=null, brush='grass', hint=[], notice='';
let i=1, duelI=Infinity, timer=0, frame=0, generation=0,sound=false,audio=null,predictionKey='',predictionUsed=new Set();
const tempo=()=>Math.max(55,800-Number($('speed').value)*71);
const zoom=()=>Number($('zoom').value)/100;
const bestKey=()=>level.id+':'+map.n;
const objectiveLabel=()=>level.goal==='bfs'?'fewest moves':'lowest energy';
const target=()=>level.goal==='bfs'?results.bfs.hops:results.dij.cost;
function beep(freq=360){
 if(!sound)return;try{audio??=new AudioContext();audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.025,t);g.gain.exponentialRampToValueAtTime(.001,t+.11);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.12);}catch{}
}
function updateOptions(){
 $('level').replaceChildren(...levelList.map(l=>{const complete=Object.keys(saved.best).some(k=>k.startsWith(l.id+':'));const op=element('option',l.chapter+' · '+l.name+(complete?' ✓':''));op.value=l.id;return op;}));
 $('level').value=level.id;
}
function displayMap(){
 $('chapter').textContent='CHAPTER '+level.chapter;
 $('title').textContent=level.name;$('lesson').textContent=level.lesson;
 $('map-label').textContent=level.id==='heap'?'DIRECTED TOLLS':level.id==='custom'?'CUSTOM WORLD':'OVERWORLD';
 $('world-count').textContent=map.n+' × '+map.n+' · '+map.tiles.filter((_,u)=>passable(map,u)).length+' open tiles';
 $('row').max=$('col').max=map.n;
 $('row').value=Math.min(map.n,Number($('row').value)||1);
 $('col').value=Math.min(map.n,Number($('col').value)||1);
}
function loadMap(resetCustom=false){
 stop();cancelAnimationFrame(frame);frame=0;generation++;
 map=makeMap(Number($('size').value),level.id);
 if(level.id==='custom'){
  const old=saved.maps[map.n];
  if(!resetCustom&&old&&old.tiles?.length===map.tiles.length&&old.tiles.every(t=>Object.hasOwn(TERRAINS,t))&&
   [old.start,old.goal].every(u=>Number.isInteger(u)&&u>=0&&u<map.tiles.length)&&old.start!==old.goal){
    map.tiles=old.tiles.slice();map.start=old.start;map.goal=old.goal;map.coins=[];
  }
  if(resetCustom){delete saved.maps[map.n];save();}
 }
 applyMap();
}
function applyMap(){
 results={bfs:solve(map,'bfs'),dij:solve(map,'dij')};times=null;resetRun();i=Math.min(1,results[algorithm].events.length);
 duelI=Infinity;displayMap();updateOptions();render();
}
function resetRun(){run=createRun(map);hint=[];notice='';predictionUsed=new Set();clearPrediction();}
function clearPrediction(){predictionKey='';$('prediction').replaceChildren();}
function switchMode(next){
 stop();cancelAnimationFrame(frame);frame=0;mode=next;clearPrediction();
 if(next==='compare')duelI=Infinity;
 render();
}
function setLevel(id){level=levelList.find(l=>l.id===id)??LEVELS[0];algorithm=level.goal;loadMap();}
function render(){
 for(const b of modes)b.setAttribute('aria-pressed', b.dataset.mode===mode);
 $('view').hidden=mode==='compare';$('compare').hidden=mode!=='compare';
 $('adventure').hidden=mode!=='adventure';$('learn').hidden=mode!=='learn';
 $('editor').hidden=level.id!=='custom'||mode==='compare';
 if(mode==='compare'){renderDuel();return;}
 drawMain();
 if(mode==='adventure')renderAdventure();else renderLab();
}
function drawMain(ghost){
 draw(board,map,{trace:mode==='learn'?searchState(results[algorithm].events,i):null,
  run:mode==='adventure'?run:null,hint:mode==='adventure'?hint:[],zoom:zoom(),ghost,
  edit:level.id==='custom'});
}
function animateMove(old){
 cancelAnimationFrame(frame);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){drawMain();return;}
 const started=performance.now(),g=generation,from=geometry(board,map.n,zoom()).xy(old),to=geometry(board,map.n,zoom()).xy(run.u);
 const animate=now=>{if(g!==generation||mode!=='adventure')return;const p=Math.min(1,(now-started)/145);
 drawMain([from[0]+(to[0]-from[0])*p,from[1]+(to[1]-from[1])*p-Math.sin(Math.PI*p)*5]);
 if(p<1)frame=requestAnimationFrame(animate);else frame=0;};frame=requestAnimationFrame(animate);
}
function renderAdventure(){
 $('objective').textContent='Target: '+objectiveLabel()+'. '+(Number.isFinite(target())?'Earn a score by reaching the chest.':'This map has no open route to the chest.');
 $('energy').textContent=run.energy;$('moves').textContent=run.trail.length-1;$('coins').textContent=run.coins;
 $('next-hint').textContent='Next move · '+objectiveLabel();
 $('status').textContent=notice||(run.won?'Chest reached!':'Player at '+coord(run.u)+'. Collect gold coins for hints.');
 for(const b of hintBtns)b.disabled=run.won||run.coins<HINTS[b.dataset.hint];
 $('result').hidden=!run.won; $('result-card').hidden=!run.won;
 if(run.won){const value=score(run,level.goal,target());$('result-card').textContent='Score '+value+' · Best '+(saved.best[bestKey()]??value)+' · Optimal target: '+fmt(target())+' '+(level.goal==='bfs'?'moves':'energy')+'.';}
}
function move(to){
 if(mode!=='adventure'||to==null)return;
 const before=run,next=movePlayer(map,run,to);
 if(next===run){if(!run.won){notice='That move is blocked. Choose an open neighboring tile.';renderAdventure();}return;}
 run=next;hint=hint[1]===to?hint.slice(1):[];if(hint.length<2)hint=[];
 notice=run.won?'Chest reached!':run.earned>before.earned?'Coin collected: +5.':'';
 if(run.won){const s=score(run,level.goal,target());if(s>(saved.best[bestKey()]??-1)){saved.best[bestKey()]=s;save();updateOptions();}}
 beep(run.won?700:run.earned>before.earned?530:220);renderAdventure();animateMove(before.u);
}
function shift(dx,dy){
 const x=run.u%map.n+dx,y=Math.floor(run.u/map.n)+dy;
 if(x<0||x>=map.n||y<0||y>=map.n){notice='That move leaves the map.';renderAdventure();return;}
 move(y*map.n+x);
}
function paint(to){
 if(to==null||level.id!=='custom')return;
 if(brush==='start'||brush==='goal'){
  const other=brush==='start'?'goal':'start';
  if(to===map[other]){$('edit-status').textContent='Put camp and chest on different tiles.';return;}
  map[brush]=to;if(!passable(map,to))map.tiles[to]='grass';
 }else{
  if((to===map.start||to===map.goal)&&TERRAINS[brush].cost===null){$('edit-status').textContent='Move the camp or chest before blocking that tile.';return;}
  map.tiles[to]=brush;
 }
 map.coins=[];saved.maps[map.n]={tiles:map.tiles.slice(),start:map.start,goal:map.goal};delete saved.best[bestKey()];save();
 stop();generation++;applyMap();$('edit-status').textContent='Updated tile '+coord(to)+'.';
}
const pseudo={
 bfs:['Mark start discovered; enqueue it','Dequeue from the front','For each open neighbor, check if discovered','Record distance and parent; enqueue','Stop at chest or empty queue; unwind parents'],
 dij:['Set start cost to zero; insert into min-heap','Extract minimum; settle that tile','Compute candidate = current cost + edge cost','If cheaper, update parent and insert or decrease-key','Stop at chest or empty heap; unwind parents'],
};
function pretty(e){
 if(!e)return 'Search ready. Press Step to expand from the camp.';
 if(e.type==='init')return 'Start at '+coord(e.u)+' with '+(algorithm==='bfs'?'depth':'cost')+' 0. Add it to the '+(algorithm==='bfs'?'queue.':'heap.');
 if(e.type==='pop')return (algorithm==='bfs'?'Dequeue ':'Extract minimum ')+coord(e.u)+' at '+(algorithm==='bfs'?'depth ':'cost ')+e.d+'. This tile is now explored.';
 if(e.type==='finish')return e.route.length?'Chest found. Follow the parent pointers backward, then reverse the route using a stack.':'The frontier is empty. No route reaches the chest.';
 const math=e.d+' + '+e.weight+' = '+e.now;
 if(e.type==='skip')return coord(e.v)+' already has '+e.old+'. '+math+' is no better, so keep its parent.';
 if(e.type==='decrease')return 'Decrease-key '+coord(e.v)+': '+e.old+' → '+e.now+' ('+math+'). Change its parent to '+coord(e.u)+' and bubble it up as needed.';
 return (algorithm==='bfs'?'Enqueue ':'Insert ')+coord(e.v)+' at '+e.now+' ('+math+'). Its parent is '+coord(e.u)+'.';
}
function structure(front){
 const container=$('structure');container.replaceChildren();if(!front.length){container.append(element('p','Empty frontier.','muted'));return;}
 const token=e=>element('span',coord(e.u)+' · '+e.d);
 if(algorithm==='bfs'){
  const q=element('div',null,'queue');q.append(...front.slice(0,12).map(token));container.append(q,element('p','Front at left'+(front.length>12?' · first 12 shown':'')+'.','muted'));return;
 }
 const levels=[front.slice(0,1),front.slice(1,3),front.slice(3,7)];
 levels.filter(x=>x.length).forEach(arr=>{const row=element('div',null,'heap-row');row.append(...arr.map(token));container.append(row);});
 const a=element('div',null,'heap-array');a.append(...front.slice(0,10).map(token));
 container.append(element('p','Heap array · '+(front.length>10?'first 10 entries':'level order')+'. The root is minimum; the rest is not sorted.','muted'),a);
}
function renderLab(){
 const r=results[algorithm],e=r.events[i-1],done=i>=r.events.length;
 for(const b of algos)b.setAttribute('aria-pressed',b.dataset.algo===algorithm);
 $('algo-desc').textContent=algorithm==='bfs'?'Breadth-first search · FIFO queue · O(V + E). Every move counts as 1.':'Dijkstra · indexed binary min-heap · O((V + E) log V). Edge weights must be nonnegative.';
 $('progress').max=Math.max(1,r.events.length);$('progress').value=i;$('ticks').textContent='Operation '+i+' of '+r.events.length;
 $('step').disabled=done;$('prev').disabled=i<=1;
 $('explain').textContent=pretty(e);
 $('structure-title').textContent=(algorithm==='bfs'?'FIFO queue':'Binary min-heap')+' · '+(e?.front.length??0)+' waiting';
 structure(e?.front??[]);
 const active={init:0,pop:1,skip:2,push:3,decrease:3,finish:4}[e?.type]??0;
 $('pseudo').replaceChildren(...pseudo[algorithm].map((line,j)=>element('li',line,j===active?'active':'')));
 $('predict').disabled=done;
}
function challenge(){
 stop();
 const replay=results[algorithm].events;
 const nextIndex=replay.findIndex((e,j)=>j>=i&&e.type==='pop');
 const answer=replay[nextIndex]?.u;
 const container=$('prediction');container.replaceChildren();
 if(answer==null){container.append(element('p','No more tiles will be popped. Step to finish.'));return;}
 const key=algorithm+':'+nextIndex;if(predictionKey===key){clearPrediction();return;}predictionKey=key;
 const answerLabel=coord(answer),options=new Set([answer]); const frontier=results[algorithm].events[i-1]?.front??[];
 for(const u of [...frontier.map(x=>x.u),...neighbors(map.n,answer),map.start,map.goal])if(options.size<3&&passable(map,u))options.add(u);
 const sorted=[...options].sort((a,b)=>a-b),row=element('div',null,'flex'),feedback=element('p');
 container.append(element('p','Which tile will be removed from the '+(algorithm==='bfs'?'queue':'heap')+' next?'),row,feedback);
 for(const u of sorted){
  const b=element('button',coord(u));b.onclick=()=>{
   if(u===answer&&!predictionUsed.has(key)&&!run.won){predictionUsed.add(key);run={...run,coins:run.coins+5,earned:run.earned+5};feedback.textContent='Correct! +5 Adventure coins.';beep(590);}
   else feedback.textContent=u===answer?'Correct!':'Not this one. The next tile is '+answerLabel+'. Step forward to see why.';
   for(const x of row.children)x.disabled=true;
  };row.append(b);
 }
}
function measure(){
 if(times)return times;
 times=Object.fromEntries(['bfs','dij'].map(m=>{
  for(let j=0;j<3;j++)solve(map,m,{trace:false});
  const batch=16;const samples=Array.from({length:15},()=>{const a=performance.now();for(let j=0;j<batch;j++)solve(map,m,{trace:false});return (performance.now()-a)/batch;}).sort((a,b)=>a-b);
  return [m,samples[7]];
 }));return times;
}
function renderDuel(){
 const cap=Math.max(results.bfs.events.length,results.dij.events.length);
 for(const m of ['bfs','dij']){
  const r=results[m],visible=Math.min(duelI,r.events.length);
  draw($('cmp-'+m),map,{trace:searchState(r.events,visible),routeColor:m==='bfs'?'#ffcb6b':'#bef087'});
 }
 $('duel-step').textContent=duelI>=cap?'Step from start':'Step both';$('duel-progress').textContent=duelI>=cap?'Final paths':('Operation '+duelI+' / '+cap);
 renderMetrics();
}
function renderMetrics(){
 if($('metrics').dataset.state===generation+':'+run.trail.length+':'+run.spent+':'+run.earned)return;
 $('metrics').dataset.state=generation+':'+run.trail.length+':'+run.spent+':'+run.earned;
 const a=results.bfs,b=results.dij,t=measure(),verts=map.tiles.reduce((list,_,u)=>{if(passable(map,u))list.push(u);return list;},[]),edgeCount=verts.reduce((n,u)=>n+neighbors(map.n,u).filter(v=>passable(map,v)).length,0);
 const table=element('table'),head=table.createTHead().insertRow();
 for(const title of ['Metric','BFS','Dijkstra',...(run.won?['Your run']:[])])head.append(element('th',title));
 const body=table.createTBody();
 const rows=[
  ['Moves',a.hops,b.hops,run.trail.length-1,true],
  ['Energy',a.cost,b.cost,run.energy,true],
  ['Tiles processed',a.stats.processed,b.stats.processed],
  ['Enqueues / heap inserts',a.stats.push,b.stats.push],
  ['Dequeues / extract-min',a.stats.pop,b.stats.pop],
  ['Decrease-key',null,b.stats.decrease],
  ['Peak frontier size',a.stats.peak,b.stats.peak],
  ['Median compute time',t.bfs.toFixed(3)+' ms',t.dij.toFixed(3)+' ms'],
 ];
 for(const [label,x,y,p,highlight] of rows){const tr=body.insertRow();const th=element('th',label);th.scope='row';tr.append(th);
  for(const [j,v] of (run.won?[x,y,p]:[x,y]).entries())tr.append(element('td',typeof v==='string'?v:fmt(v),highlight&&((j===0&&x<y)||(j===1&&y<x))?'winner':''));
 }
 const wrap=element('div',null,'table-wrap');wrap.append(table);
 $('metrics').replaceChildren(wrap,element('p',verts.length+' vertices · '+edgeCount+' directed edges. '+(a.route.length?'Both routes reach the chest.':'Neither route reaches the chest.'),'muted'));
}
function stop(){clearTimeout(timer);timer=0;$('play').textContent='Play';$('duel-play').textContent='Replay both';}
function stepOne(amount=1){clearPrediction();i=Math.max(1,Math.min(i+amount,results[algorithm].events.length));drawMain();renderLab();}
function tick(){
 if(mode==='learn'){
  if(i>=results[algorithm].events.length){stop();return;}
  stepOne();if(i>=results[algorithm].events.length){stop();return;}
 }else{
  const max=Math.max(results.bfs.events.length,results.dij.events.length);
  if(duelI>=max){stop();return;}
  duelI++;renderDuel();if(duelI>=max){stop();return;}
 }
 timer=setTimeout(tick,tempo());
}
for(const b of modes)b.onclick=()=>switchMode(b.dataset.mode);
for(const b of algos)b.onclick=()=>{stop();algorithm=b.dataset.algo;i=1;clearPrediction();render();};
for(const b of $$('[data-dir]'))b.onclick=()=>shift(...b.dataset.dir.split(',').map(Number));
for(const b of hintBtns)b.onclick=()=>{
 const res=buyHint(map,run,b.dataset.hint,level.goal);
 if(!res.error){run=res.run;hint=res.route;notice='Hint shown from '+coord(run.u)+' · '+(res.mode==='bfs'?'fewest moves':'lowest energy')+'.';beep(450);}
 else notice=res.error;render();
};
$('size').onkeydown=e=>{if(e.key==='Enter')$('resize').click();};$('size').required=true;
$('resize').onclick=()=>{if($('size').reportValidity())loadMap();};
$('level').onchange=()=>{ $('size').value=map.n;setLevel($('level').value);};
$('bridge-lab').onclick=()=>{$('size').value=map.n;setLevel('heap');};
$('zoom').oninput=()=>{if(mode!=='compare')drawMain();};
$('restart').onclick=()=>{cancelAnimationFrame(frame);resetRun();render();};
$('result').onclick=()=>switchMode('compare');
$('predict').onclick=challenge;
$('prev').onclick=()=>{stop();stepOne(-1);};
$('step').onclick=()=>{stop();stepOne();beep(315);};
$('reset').onclick=()=>{stop();i=1;clearPrediction();render();};
$('play').onclick=()=>{if(timer){stop();return;}if(i>=results[algorithm].events.length)i=1;$('play').textContent='Pause';tick();};
$('duel-play').onclick=()=>{if(timer){stop();return;}if(duelI>=Math.max(results.bfs.events.length,results.dij.events.length))duelI=1;$('duel-play').textContent='Pause';tick();};
$('duel-step').onclick=()=>{stop();duelI=duelI>=Math.max(results.bfs.events.length,results.dij.events.length)?1:duelI+1;renderDuel();};
$('duel-show').onclick=()=>{stop();duelI=Infinity;renderDuel();};
$('sound').onclick=()=>{sound=!sound;$('sound').setAttribute('aria-pressed',sound);$('sound').textContent=sound?'Sound on':'Sound off';beep(417);};
board.onclick=e=>{const u=pick(board,e,map.n,zoom());if(level.id==='custom')paint(u);else move(u);};
const dirs={arrowup:[0,-1],w:[0,-1],arrowleft:[-1,0],a:[-1,0],arrowdown:[0,1],s:[0,1],arrowright:[1,0],d:[1,0]};
window.addEventListener('keydown',e=>{if(mode!=='adventure'||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 const dir=dirs[e.key.toLowerCase()];if(dir){e.preventDefault();shift(...dir);}
});
const brushList=[...Object.entries(TERRAINS).map(([key,value])=>[key,value.name]),['start','Set camp'],['goal','Set chest']];
for(const [key,name] of brushList){
 const b=element('button',name);b.setAttribute('aria-pressed',key===brush);b.onclick=()=>{brush=key;for(const x of $('brushes').children)x.setAttribute('aria-pressed',x===b);};$('brushes').append(b);
}
for(const {name,cost,color} of Object.values(TERRAINS)){
 const p=element('span');const chip=element('i');chip.style.setProperty('--color',color);p.append(chip,element('span',name+' '+(cost??'· blocked')));$('legend').append(p);
}
$('paint-form').onsubmit=e=>{e.preventDefault();paint((Number($('row').value)-1)*map.n+Number($('col').value)-1);};
$('clear-map').onclick=()=>{loadMap(true);$('edit-status').textContent='Custom map reset.';};
loadMap();
