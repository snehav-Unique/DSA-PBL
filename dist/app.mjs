import {LEVELS,HEAP_LEVEL,TERRAINS,makeMap,makePracticeMap,neighbors,passable,solve,solverBoard,createRun,movePlayer,extraForMove,buyHint,score,HINTS} from './engine.mjs';
import {draw,pick,searchState} from './view.mjs';
import {drawVoxel,pickVoxel} from './voxel.mjs';
import {API_VERSION,unpackResult} from './c-solver.mjs';
import {lessonFrames,explainLesson,inspectStructures} from './lesson.mjs';
const $=id=>document.getElementById(id), $$=sel=>[...document.querySelectorAll(sel)];
const board=$('board'), modes=$$('[data-mode]'), algos=$$('[data-algo]'), hintBtns=$$('[data-hint]');
const levelList=[...LEVELS,HEAP_LEVEL], practiceLevels=new Set(['grassland','muddy']), storageKey='block-routes-v2';
let saved={best:{},maps:{},tutorialDone:false};
try{const parsed=JSON.parse(localStorage.getItem(storageKey)||'{}'); saved={best:parsed.best||{},maps:parsed.maps||{},tutorialDone:parsed.tutorialDone===true};}catch{}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch{}}
function element(tag,t,cls){const e=document.createElement(tag);if(t!=null)e.textContent=t;if(cls)e.className=cls;return e;}
const practiceBoards=new Map([[6,'6 × 6 · Scout'],[8,'8 × 8 · Explorer'],[10,'10 × 10 · Pathfinder']]);
const fmt=x=>Number.isFinite(x)?String(x):'—', coord=u=>'('+ (Math.floor(u/map.n)+1) +', '+ (u%map.n+1) +')';
let mode='adventure', voxelReplay=false, detailed=false, algorithm='bfs', level=LEVELS[0], map, run, results={}, brush='grass', hint=[], notice='', coach='', painting=false,guided=!saved.tutorialDone;
const guidedRun=()=>mode==='adventure'&&guided;
let i=1, duelI=Infinity, timer=0, frame=0, generation=0,sound=false,audio=null,predictionKey='',predictionUsed=new Set();
let backendSource='C engine · connecting to backend', requestController;
let guideCache={};
let yaw=.427, cameraDrag, ignoreBoardClick=false;
const tempo=()=>mode==='learn'&&!detailed?Math.max(900,2550-Number($('speed').value)*170):Math.max(55,800-Number($('speed').value)*71);
const zoom=()=>Number($('zoom').value)/100;
const bestKey=()=>level.id+':'+map.n;
const objectiveLabel=()=>level.goal==='bfs'?'fewest moves':'lowest energy';
const target=()=>level.goal==='bfs'?results.bfs.hops:results.dij.cost;
function beep(freq=360){
 if(!sound)return;try{audio??=new AudioContext();audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.025,t);g.gain.exponentialRampToValueAtTime(.001,t+.11);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.12);}catch{}
}
function updateOptions(){
 $('level').replaceChildren(...levelList.filter(l=>practiceLevels.has(l.id)).map(l=>{const complete=Object.keys(saved.best).some(k=>k.startsWith(l.id+':'));const op=element('option',(l.id==='muddy'?'02':l.chapter)+' · '+levelName(l)+(complete?' ✓':''));op.value=l.id;return op;}));
 $('level').value=level.id;
}
const levelName=l=>map.practice&&l.id==='maze'?'Wall Detour':l.name;
function displayMap(){
 $('chapter').textContent='CHAPTER '+(level.id==='muddy'?'02':level.chapter);
 $('title').textContent=levelName(level);$('lesson').textContent=map.practice&&level.id==='maze'?'Go around the wall in as few moves as possible.':level.lesson;
 $('map-label').textContent=level.id==='heap'?'DIRECTED TOLLS':level.id==='custom'?'CUSTOM WORLD':'OVERWORLD';
 $('world-count').textContent=map.n+' × '+map.n+' · '+map.tiles.filter((_,u)=>passable(map,u)).length+' open tiles';
 $('row').max=$('col').max=map.n;
 $('row').value=Math.min(map.n,Number($('row').value)||1);
 $('col').value=Math.min(map.n,Number($('col').value)||1);
}
function loadMap(resetCustom=false){
 if(guidedRun())$('size').value=6;
 stop();cancelAnimationFrame(frame);frame=0;generation++;
 map=(practiceLevels.has(level.id)?makePracticeMap:makeMap)(Number($('size').value),level.id);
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
 const ticket=generation;
 results={bfs:solve(map,'bfs'),dij:solve(map,'dij')};
 for(const r of Object.values(results))r.lesson=lessonFrames(r.events);
 guideCache={};resetRun();i=Math.min(1,results[algorithm].events.length);
 duelI=Infinity;displayMap();updateOptions();
 requestController?.abort();
 const controller=new AbortController();requestController=controller;
 backendSource='C engine · connecting to backend';render();
 void fetchSolutions(ticket,solverBoard(map),controller);
}
async function fetchSolutions(ticket,board,controller){
 const timeout=setTimeout(()=>controller.abort(),4000);
 try{
  const reply=await fetch('/api/solve',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(board),signal:controller.signal});
  if(!reply.ok)throw Error('Solver unavailable.');
  const data=await reply.json();
  if(data.engine!=='c-wasm'||data.version!==API_VERSION)throw Error('Unexpected solver version.');
  if(ticket!==generation||controller!==requestController)return;
  const next={bfs:unpackResult(data.bfs),dij:unpackResult(data.dij)};
  for(const r of Object.values(next))r.lesson=lessonFrames(r.events);
  results=next;i=Math.min(i,results[algorithm].events.length);
  backendSource='Solved on server · C / WebAssembly';
 }catch{
  if(ticket!==generation||controller!==requestController)return;
  backendSource='Solved on this device · C / WebAssembly';
 }finally{clearTimeout(timeout);}
 $('engine-source').textContent=backendSource;
 if(mode==='compare'){$('metrics').dataset.state='';renderDuel();}
 else if(mode==='learn'){drawMain();renderLab();}
}
function guidedTile(){
 if(guideCache.u!==run.u)guideCache={u:run.u,tile:solve(map,'bfs',{trace:false,start:run.u}).route[1]};
 return guideCache.tile;
}
function resetRun(){run=createRun(map);hint=[];notice='';coach='';predictionUsed=new Set();clearPrediction();}
function clearPrediction(){predictionKey='';$('prediction').replaceChildren();}
function switchMode(next){
 stop();cancelAnimationFrame(frame);frame=0;mode=next;painting=false;voxelReplay=false;clearPrediction();
 if(next==='compare')duelI=Infinity;
 if(next==='adventure'){
  if(guided&&(level.id!==LEVELS[0].id||map.n!==6)){$('size').value=6;setLevel(LEVELS[0].id);return;}
  if(!guided&&(!practiceBoards.has(map.n)||!map.practice||!practiceLevels.has(level.id))){$('size').value=practiceBoards.has(map.n)?map.n:8;setLevel(practiceLevels.has(level.id)?level.id:'muddy');return;}
 }
 render();
}
function setLevel(id){level=levelList.find(l=>l.id===id)??LEVELS[0];algorithm=level.goal;painting=false;loadMap();}
function render(){
 $('engine-source').textContent=backendSource;
 updateOptions();
 for(const b of modes)b.setAttribute('aria-pressed', b.dataset.mode===mode);
 $('view').hidden=mode==='compare';$('compare').hidden=mode!=='compare';
 $('adventure').hidden=mode!=='adventure';$('learn').hidden=mode!=='learn';
 const playing=mode==='adventure'&&!painting;
 $('level').disabled=guidedRun();$('tutorial-label').hidden=!guidedRun();$('arena-select').hidden=mode!=='adventure'||guided;
 $('grid-control').hidden=mode==='adventure';$('practice-size').value=map.n;
 $('world-count').hidden=guidedRun();
 $('arena-hud').hidden=mode!=='adventure';$('arena-controls').hidden=!playing;
 $('build-switch').hidden=level.id!=='custom'||mode!=='learn';
 $('paint-mode').setAttribute('aria-pressed',painting);$('walk-mode').setAttribute('aria-pressed',!painting);
 $('editor').hidden=!painting||level.id!=='custom'||mode!=='learn';
 for(const chip of $('legend').children)chip.hidden=chip.dataset.terrain==='coin'?!playing:Boolean(map.practice)&&!['grass','mud','wall'].includes(chip.dataset.terrain);
 board.dataset.boardMode=painting?'paint':playing?'play':voxelReplay?'replay':'observe';
 board.setAttribute('aria-label',mode==='adventure'?'Voxel map. Tap an adjacent tile or use the arrow controls.':'Algorithm replay board.');
 $('replay-view').hidden=mode!=='learn'||level.id==='custom';
 $('orbit-controls').hidden=!(playing||(mode==='learn'&&voxelReplay&&!painting&&level.id!=='custom'));
 $('replay-view').textContent=voxelReplay?'Switch to diagram':'Switch to 3D replay';
 if(mode==='compare'){renderDuel();return;}
 drawMain();
 if(mode==='adventure')renderAdventure();else renderLab();
}
function drawMain(walk){
 if(mode==='adventure'&&!painting){
  drawVoxel(board,map,run,{hint,zoom:zoom(),walk,yaw,
   targets:!run.won&&(guided||run.trail.length===1)?neighbors(map.n,run.u).filter(u=>passable(map,u)):[],
   guidedTile:guidedRun()&&!run.won?guidedTile():undefined});
 }else if(mode==='learn'&&voxelReplay&&!painting&&level.id!=='custom'){
  drawVoxel(board,map,null,{zoom:zoom(),yaw,trace:searchState(results[algorithm].events,i)});
 }else draw(board,map,{trace:mode==='learn'&&!painting?searchState(results[algorithm].events,i):null,zoom:zoom(),edit:painting});
}
function animateMove(old){
 cancelAnimationFrame(frame);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){drawMain();return;}
 const started=performance.now(),g=generation,world=u=>[u%map.n+.5,Math.floor(u/map.n)+.5],from=world(old),to=world(run.u);
 const facing=[to[0]-from[0],to[1]-from[1]];
 const animate=now=>{if(g!==generation||mode!=='adventure')return;const p=Math.min(1,(now-started)/270);
 const ease=p*p*(3-2*p);
 drawMain(p<1?{position:from.map((v,j)=>v+(to[j]-v)*ease),progress:p,from,facing}:undefined);
 if(p<1)frame=requestAnimationFrame(animate);else frame=0;};
 frame=requestAnimationFrame(animate);
}
function renderAdventure(){
 $('objective').textContent='Target: '+objectiveLabel()+'. '+(Number.isFinite(target())?'Earn a score by reaching the chest.':'This map has no open route to the chest.');
 $('energy').textContent=run.energy;$('moves').textContent=run.trail.length-1;$('coins').textContent=run.coins;
 $('next-hint').textContent='Show next move';
 $('quest-goal').textContent=guided?'Guided quest · reach the chest':'Reach the chest · '+objectiveLabel();
 $('move-guide').textContent=run.won?(guided?'Tutorial complete! Try a practice board or watch the algorithm.':'Treasure found! Try the same map in the Learning Lab.'):guided?'Free tip: the gold tile leads toward the chest. Move with arrow keys or WASD, or tap a glowing tile.':'Move with arrow keys or WASD, or tap an open neighboring tile. Drag the board to rotate.';
 $('status').textContent=notice||(run.won?'Chest reached!':'Player at '+coord(run.u)+'. Collect gold coins for hints.');
 for(const b of hintBtns)b.disabled=guided||run.won||run.coins<HINTS[b.dataset.hint];
 $('move-coach').hidden=guided||run.won;
 $('move-coach').textContent=coach||({grassland:'Challenge: can you reach the chest without backtracking?',maze:'Challenge: go above or below the wall. Are both routes equally short?',muddy:'Challenge: is going straight through mud cheaper than going around?'})[level.id]||'Try a route, then compare it in the Learning Lab.';
 $('hint-note').textContent=guided?'Your free tip is the gold tile. Coin hints unlock in practice.':'Hints cost coins. Walking uses energy.';
 $('practice-next').hidden=!guided||!run.won;
 $('learn-run').hidden=!run.won;$('result').hidden=!run.won; $('result-card').hidden=!run.won;
 if(run.won){const value=score(run,level.goal,target());$('result-card').textContent='Score '+value+' · Best '+(saved.best[bestKey()]??value)+' · Optimal target: '+fmt(target())+' '+(level.goal==='bfs'?'moves':'energy')+'.';}
}
function move(to){
 if(mode!=='adventure'||painting||to==null)return;
 const before=run,next=movePlayer(map,run,to);
 if(next===run){if(!run.won){notice='That move is blocked. Choose an open neighboring tile.';renderAdventure();}return;}
 if(!guided){
  const extra=extraForMove(map,level.goal,before.u,to);
  coach=extra==null?'No route to the chest from here. Try another move.':extra===0?'Good move. This still leaves an optimal route from where you were.':'That move adds '+extra+(level.goal==='bfs'?(extra===1?' extra move.':' extra moves.'):' extra energy.')+' Try another direction next time.';
 }
 run={...next,facing:[to%map.n-before.u%map.n,Math.floor(to/map.n)-Math.floor(before.u/map.n)]};hint=hint[1]===to?hint.slice(1):[];if(hint.length<2)hint=[];
 notice=(run.won?'Treasure found! ':'')+TERRAINS[map.tiles[to]].name+': +'+(run.energy-before.energy)+' energy used.'+(run.earned>before.earned?' Coin collected: +5.':'');
 if(run.won){if(guided){saved.tutorialDone=true;save();}const s=score(run,level.goal,target());if(s>(saved.best[bestKey()]??-1)){saved.best[bestKey()]=s;save();updateOptions();}}
 beep(run.won?700:run.earned>before.earned?530:220);renderAdventure();animateMove(before.u);
 if(run.won){
  $('victory-score').textContent='Score '+score(run,level.goal,target())+' · '+(run.trail.length-1)+' moves · '+run.energy+' energy used';
  $('victory-next').textContent=guided?'Choose a practice board':'Next challenge';
  $('victory').showModal();
 }
}
function shift(dx,dy){
 if(painting||run.won)return;
 const x=run.u%map.n+dx,y=Math.floor(run.u/map.n)+dy;
 if(x<0||x>=map.n||y<0||y>=map.n){notice='That move leaves the map.';renderAdventure();return;}
 move(y*map.n+x);
}
function paint(to){
 if(to==null||level.id!=='custom'||!painting)return;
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
 if(!e)return 'Search ready. Press Next algorithm step to expand from the camp.';
 if(e.type==='stack-push')return 'Push tile '+coord(e.u)+' onto the path stack. Stack size: '+e.d+'. Follow its parent toward camp.';
 if(e.type==='stack-pop')return 'Pop tile '+coord(e.u)+' from the top of the stack and append it to the forward route. Stack size: '+e.d+'.';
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
function story(stage){
 if(stage?.type==='stack')return stage.phase==='push'?'Stack: push the backward parent chain, chest to camp.':'Stack: pop to produce the forward route, camp to chest.';
 if(!stage||stage.type==='ready')return 'Start at camp. '+(algorithm==='bfs'?'BFS explores nearby tiles first.':'Dijkstra explores the cheapest reachable tiles first.');
 if(stage.type==='finish')return stage.reached?'Chest found in '+results[algorithm].hops+' moves. The highlighted route leads from camp to the chest.':'The search ran out of reachable tiles. There is no open path to the chest.';
 const units=algorithm==='bfs'?' move':' energy',label=algorithm==='bfs'?'Wave at ':'Tiles at ';
 const extra=stage.found?' Found '+stage.found+' more to check.':'';
 return label+stage.distance+units+(algorithm==='bfs'&&stage.distance!==1?'s':'')+': checked '+stage.visited+(stage.visited===1?' tile.':' tiles.')+extra+(stage.improved?' Found a cheaper way to '+stage.improved+(stage.improved===1?' tile.':' tiles.'):'');
}
function stageIndex(r){const pos=r.lesson.findIndex(s=>s.frame>=i);return pos<0?r.lesson.length-1:pos;}
function renderLab(){
 const r=results[algorithm],e=r.events[i-1],done=i>=r.events.length;
 for(const b of algos)b.setAttribute('aria-pressed',b.dataset.algo===algorithm);
 $('algo-desc').textContent=algorithm==='bfs'?'BFS asks: which route takes the fewest moves? It checks closer tiles first, using a queue (first in, first out).':'Dijkstra asks: which route uses the least energy? It checks the cheapest total first, using a min-heap.';
 const at=stageIndex(r),stage=r.lesson[at];
 $('progress').max=detailed?r.events.length:r.lesson.length;$('progress').value=detailed?i:at+1;
 $('ticks').textContent=detailed?'Operation '+i+' of '+r.events.length:'Teaching step '+(at+1)+' of '+r.lesson.length;
 $('trace-toggle').textContent=detailed?'Use simpler teaching steps':'Show every operation';
 $('trace-details').hidden=!detailed;
 $('step').textContent=detailed?'Next operation':'Next teaching step';
 $('prev').textContent=detailed?'Previous operation':'Previous teaching step';
 $('lesson-log').replaceChildren(...r.lesson.filter(s=>s.frame<=i).map(s=>element('li',story(s),s===stage?'current':'')));
 $('lesson-log').scrollTop=$('lesson-log').scrollHeight;
 $('step').disabled=done;$('prev').disabled=i<=1;
 const explanation=explainLesson(detailed?{...stage,frame:i}:stage,algorithm,r,map.n);
 $('explain').replaceChildren(element('h3',explanation.title),element('p',detailed?pretty(e):explanation.action),element('p',explanation.why),element('strong',explanation.next));
 $('board-reading').textContent=explanation.numberLabel+' Yellow = waiting to be checked; blue = already checked; purple = current tile; gold = final route. These colors show the search, not the player walking.';
 const a=results.bfs,b=results.dij;
 $('chapter-context').textContent=level.id==='grassland'?'Here, every tile costs 1 energy. Saving moves also saves energy, so both algorithms achieve the same best totals. Try BFS first, then Dijkstra.':level.id==='muddy'?'Here, entering mud costs 5 energy, but still counts as just 1 move. BFS can take the short muddy route; Dijkstra can take more steps to save energy.':'Both algorithms search this same map. BFS optimizes moves; Dijkstra optimizes total energy.';
 $('algorithm-outcome').textContent=done?'BFS: '+fmt(a.hops)+' moves / '+fmt(a.cost)+' energy. Dijkstra: '+fmt(b.hops)+' moves / '+fmt(b.cost)+' energy. '+(a.cost>b.cost?'Dijkstra saves '+(a.cost-b.cost)+' energy on this map.':a.cost===b.cost?'Both use the same energy on this map.':'Compare their moves and energy separately.'):'The algorithm is exploring possible routes. The gold final route appears only when the search finishes.';
 $('structure-title').textContent=(algorithm==='bfs'?'FIFO queue':'Binary min-heap')+' · '+(e?.front.length??0)+' waiting';
 structure(e?.front??[]);
 renderStructures(r);
 const active={init:0,pop:1,skip:2,push:3,decrease:3,finish:4}[e?.type]??0;
 $('pseudo').replaceChildren(...pseudo[algorithm].map((line,j)=>element('li',line,j===active?'active':'')));
 $('predict').disabled=done;
}

// Show C's recorded operations, rather than running a second search in JavaScript.
function renderStructures(r){
 const state=inspectStructures(r.events,i,map.n*map.n),panel=$('structures-live');
 panel.replaceChildren();
 panel.append(element('h3','1. '+(algorithm==='bfs'?'Queue · first in, first out':'Min-heap · lowest energy first')),
  element('p',algorithm==='bfs'?'C: insert() adds to the back; remove_next() takes from the front.':'C: insert() and sift_up() keep the cheapest tile at the root; remove_next() extracts it.'));
 const waiting=element('div',null,'queue');
 waiting.append(...(r.events[i-1]?.front??[]).slice(0,8).map(x=>element('span',coord(x.u)+' : '+x.d)));
 panel.append(waiting,element('h3','2. Parent array · where did we come from?'));
 const table=element('table'),head=table.createTHead().insertRow();
 for(const text of ['Tile (row, col)','Best '+(algorithm==='bfs'?'moves':'energy'),'Parent'])head.append(element('th',text));
 const body=table.createTBody();
 for(const [u,cost] of [...state.costs].slice(-8)){
  const row=body.insertRow();row.append(element('td',coord(u)),element('td',cost),element('td',state.parents.get(u)==null?'Camp':coord(state.parents.get(u))));
 }
 panel.append(table,element('p','Up to 8 recently discovered entries. C updates parent[v] whenever it records a better route.','muted'),element('h3','3. Stack · last in, first out'));
 panel.append(element('p','C: path_stack[stack_size++] pushes; path_stack[--stack_size] pops.'));
 const stack=element('div',null,'queue');
 stack.append(...state.stack.slice(-8).map((u,j,items)=>element('span',coord(u)+(j===items.length-1?' ← TOP':''))));
 panel.append(stack,element('p',state.stack.length?'Stack size: '+state.stack.length+'. Last 8 entries shown, top on the right.':state.route.length?'Stack is empty: all tiles have been popped.':'Stack is empty until the chest is found.'));
 panel.append(element('p','Route popped so far: '+(state.route.length?state.route.slice(0,10).map(coord).join(' → ')+(state.route.length>10?' …':''):'none yet')),
  element('h3','4. Bitset · one checked flag per tile'));
 const event=r.events[i-1],word=Math.floor(Math.max(0,event?.u??0)/32),start=word*32,bits=element('div',null,'bitset-grid');
 for(let u=start;u<Math.min(start+32,map.n*map.n);u++){
  const checked=(state.checked[word]>>>(u%32))&1,bit=element('span',checked,'bit '+(checked?'checked':''));
  bit.title='Tile '+coord(u)+' · '+(checked?'checked':'not checked');bits.append(bit);
 }
 panel.append(element('p','Tile IDs '+start+'–'+Math.min(start+31,map.n*map.n-1)+': 1 = checked, 0 = not checked. Hover a bit to identify its tile.'),bits,
  element('p','C: mark_checked(u) sets a bit; is_checked(u) tests it. Fixed storage: 128 bytes for 1,024 tiles, instead of 4,096 bytes for 32-bit integer flags.'));
}
function challenge(){
 stop();
 const replay=results[algorithm].events;
 const nextIndex=replay.findIndex((e,j)=>j>=i&&e.type==='pop');
 const answer=replay[nextIndex]?.u;
 const container=$('prediction');container.replaceChildren();
 if(answer==null){container.append(element('p','No more tiles will be popped. Use Next algorithm step to finish.'));return;}
 const key=algorithm+':'+nextIndex;if(predictionKey===key){clearPrediction();return;}predictionKey=key;
 const answerLabel=coord(answer),options=new Set([answer]); const frontier=results[algorithm].events[i-1]?.front??[];
 for(const u of [...frontier.map(x=>x.u),...neighbors(map.n,answer),map.start,map.goal])if(options.size<3&&passable(map,u))options.add(u);
 const sorted=[...options].sort((a,b)=>a-b),row=element('div',null,'flex'),feedback=element('p');
 container.append(element('p','Which tile will be removed from the '+(algorithm==='bfs'?'queue':'heap')+' next?'),row,feedback);
 for(const u of sorted){
  const b=element('button',coord(u));b.onclick=()=>{
   if(u===answer&&!predictionUsed.has(key)&&!run.won){predictionUsed.add(key);run={...run,coins:run.coins+5,earned:run.earned+5};feedback.textContent='Correct! +5 Adventure coins.';beep(590);}
   else feedback.textContent=u===answer?'Correct!':'The next tile is '+answerLabel+'.';
   feedback.textContent+=' '+(algorithm==='bfs'?'BFS takes the tile at the front of the queue.':'Dijkstra takes the tile with the lowest total cost from camp.');
   for(const x of row.children)x.disabled=true;
  };row.append(b);
 }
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
 const a=results.bfs,b=results.dij,verts=map.tiles.reduce((list,_,u)=>{if(passable(map,u))list.push(u);return list;},[]),edgeCount=verts.reduce((n,u)=>n+neighbors(map.n,u).filter(v=>passable(map,v)).length,0);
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
 ];
 for(const [label,x,y,p,highlight] of rows){const tr=body.insertRow();const th=element('th',label);th.scope='row';tr.append(th);
  for(const [j,v] of (run.won?[x,y,p]:[x,y]).entries())tr.append(element('td',typeof v==='string'?v:fmt(v),highlight&&((j===0&&x<y)||(j===1&&y<x))?'winner':''));
 }
 const wrap=element('div',null,'table-wrap');wrap.append(table);
 const takeaway=element('div',null,'comparison-takeaway');
 takeaway.append(element('h3','What does this example prove?'));
 if(!a.route.length)takeaway.append(element('p','The chest is unreachable. Both algorithms checked the reachable area and found no route.'));
 else {
  takeaway.append(element('p','BFS chooses '+a.hops+' moves, costing '+a.cost+' energy. Dijkstra chooses '+b.hops+' moves, costing '+b.cost+' energy.'));
  takeaway.append(element('strong',a.cost>b.cost?'Taking '+(b.hops-a.hops)+' more moves saves '+(a.cost-b.cost)+' energy. Fewest moves and least energy can be different goals.':'Both achieve the same energy here. On grass, every move costs 1; try the mud example to see why weights matter.'));
 }
 $('metrics').replaceChildren(takeaway,wrap,element('p',verts.length+' vertices · '+edgeCount+' directed edges. A tile is a vertex; an allowed move is an edge.','muted'));
}
function stop(){clearTimeout(timer);timer=0;$('play').textContent='Auto-play';$('duel-play').textContent='Replay both';}
function stepOne(amount=1){
 clearPrediction();
 const r=results[algorithm];
 if(detailed)i=Math.max(1,Math.min(i+amount,r.events.length));
 else i=r.lesson[Math.max(0,Math.min(stageIndex(r)+amount,r.lesson.length-1))].frame;
 drawMain();renderLab();
}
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
function openClassroom(){
 mode='learn';voxelReplay=false;detailed=false;painting=false;algorithm='bfs';level=LEVELS[0];
 $('size').value=4;loadMap();
}
for(const b of modes)b.onclick=()=>b.dataset.mode==='learn'?openClassroom():switchMode(b.dataset.mode);
$('classroom-demo').onclick=openClassroom;
$('mud-demo').onclick=()=>{mode='learn';voxelReplay=false;detailed=false;painting=false;$('size').value=8;setLevel('muddy');algorithm='bfs';i=1;render();};
$('compare-lesson').onclick=()=>switchMode('compare');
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
$('victory-replay').onclick=()=>{$('victory').close();$('learn-run').click();};
$('victory-next').onclick=()=>{
 $('victory').close();
 if(guided){$('practice-next').click();return;}
 const options=[...practiceLevels],idx=options.indexOf(level.id);
 if(idx<options.length-1){setLevel(options[idx+1]);return;}
 const sizes=[...practiceBoards.keys()],i=sizes.indexOf(map.n);
 $('size').value=sizes[(i+1)%sizes.length];
 setLevel(options[0]);
};
$('learn-run').onclick=()=>{
 algorithm=level.goal;detailed=false;i=1;switchMode('learn');voxelReplay=true;render();
 $('view').scrollIntoView({block:'start'});$('step').focus({preventScroll:true});
};
$('replay-view').onclick=()=>{voxelReplay=!voxelReplay;render();};
$('paint-mode').onclick=()=>{painting=true;cancelAnimationFrame(frame);render();};
$('walk-mode').onclick=()=>{painting=false;render();};
$('predict').onclick=challenge;
$('trace-toggle').onclick=()=>{stop();detailed=!detailed;if(!detailed){const r=results[algorithm];i=r.lesson[stageIndex(r)].frame;}clearPrediction();render();};

$('prev').onclick=()=>{stop();stepOne(-1);};
$('step').onclick=()=>{stop();stepOne();beep(315);};
$('reset').onclick=()=>{stop();i=1;clearPrediction();render();};
$('play').onclick=()=>{if(timer){stop();return;}if(i>=results[algorithm].events.length)i=1;$('play').textContent='Pause replay';tick();};
$('duel-play').onclick=()=>{if(timer){stop();return;}if(duelI>=Math.max(results.bfs.events.length,results.dij.events.length))duelI=1;$('duel-play').textContent='Pause';tick();};
$('duel-step').onclick=()=>{stop();duelI=duelI>=Math.max(results.bfs.events.length,results.dij.events.length)?1:duelI+1;renderDuel();};
$('duel-show').onclick=()=>{stop();duelI=Infinity;renderDuel();};
$('sound').onclick=()=>{sound=!sound;$('sound').setAttribute('aria-pressed',sound);$('sound').textContent=sound?'Sound on':'Sound off';beep(417);};
const turnCamera=delta=>{yaw=(yaw+delta)%(2*Math.PI);drawMain();};
$('orbit-left').onclick=()=>turnCamera(-Math.PI/4);
$('orbit-right').onclick=()=>turnCamera(Math.PI/4);
board.onpointerdown=e=>{
 ignoreBoardClick=false;
 if(!e.isPrimary||e.button!==0||!['play','replay'].includes(board.dataset.boardMode))return;
 cameraDrag={id:e.pointerId,start:e.clientX,last:e.clientX,active:false};
};
board.onpointermove=e=>{
 if(cameraDrag?.id!==e.pointerId)return;
 if(!cameraDrag.active&&Math.abs(e.clientX-cameraDrag.start)<8)return;
 if(!cameraDrag.active){cameraDrag.active=true;ignoreBoardClick=true;board.setPointerCapture(e.pointerId);}
 turnCamera((e.clientX-cameraDrag.last)*.012);cameraDrag.last=e.clientX;
};
const endCamera=e=>{if(cameraDrag?.id===e.pointerId)cameraDrag=null;};
board.onpointerup=endCamera;board.onpointercancel=endCamera;board.onlostpointercapture=endCamera;
board.onclick=e=>{if(ignoreBoardClick){ignoreBoardClick=false;return;}const u=mode==='adventure'&&!painting?pickVoxel(board,e):pick(board,e,map.n,zoom());if(painting)paint(u);else move(u);};
const dirs={arrowup:[0,-1],w:[0,-1],arrowleft:[-1,0],a:[-1,0],arrowdown:[0,1],s:[0,1],arrowright:[1,0],d:[1,0]};
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||painting||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 const key=e.key.toLowerCase();
 if(mode==='adventure'){
  const dir=dirs[key];if(dir){e.preventDefault();shift(...dir);}
 }else if(mode==='learn'){
  // Keep Space's native activation for focused buttons and disclosure controls.
  if(key===' '&&e.target.closest('button,a,summary,[role="button"]'))return;
  const action={arrowright:'step',arrowleft:'prev',' ':'play',r:'reset'}[key];
  if(action){e.preventDefault();if(!e.repeat||action==='step'||action==='prev')$(action).click();}
 }
});
const brushList=[...Object.entries(TERRAINS).map(([key,value])=>[key,value.name]),['start','Set camp'],['goal','Set chest']];
for(const [key,name] of brushList){
 const b=element('button',name);b.setAttribute('aria-pressed',key===brush);b.onclick=()=>{brush=key;for(const x of $('brushes').children)x.setAttribute('aria-pressed',x===b);};$('brushes').append(b);
}
for(const [key,{name,cost,color}] of Object.entries(TERRAINS)){
 const p=element('span');p.dataset.terrain=key;const chip=element('i');chip.style.setProperty('--color',color);p.append(chip,element('span',name+' '+(cost??'· blocked')));$('legend').append(p);
}
const coinLegend=element('span');coinLegend.dataset.terrain='coin';
coinLegend.append(element('i',null,'coin-icon'),element('span','Coin +5'));$('legend').append(coinLegend);
$('paint-form').onsubmit=e=>{e.preventDefault();paint((Number($('row').value)-1)*map.n+Number($('col').value)-1);};
$('clear-map').onclick=()=>{loadMap(true);$('edit-status').textContent='Custom map reset.';};
for(const [n,title] of practiceBoards){const option=element('option',title);option.value=n;$('practice-size').append(option);}
$('practice-size').onchange=()=>{$('size').value=$('practice-size').value;loadMap();};
$('practice-next').onclick=()=>{guided=false;$('size').value=8;setLevel('muddy');$('practice-size').focus();};
$('rules-open').onclick=()=>{$('rules-close').textContent='Back to the game';$('rules').showModal();};
$('size').value=guided?6:8;
loadMap();
if(guided)$('rules').showModal();
