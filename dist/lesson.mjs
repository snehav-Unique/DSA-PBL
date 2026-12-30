// Each story entry groups all operations for a single BFS distance or Dijkstra cost.
export function lessonFrames(events){
 if(!events.length)return [];
 const finish=events.at(-1);
 const steps=[{frame:1,type:'ready'}];
 let current=null;
 const flush=frame=>{if(current)steps.push({...current,frame});};
 for(let k=0;k<events.length;k++){
  const e=events[k];
  if(e.type==='stack-push'||e.type==='stack-pop'){
   flush(k);current=null;
   const phase=e.type==='stack-push'?'push':'pop',last=steps.at(-1);
   if(last.type==='stack'&&last.phase===phase)last.frame=k+1;
   else steps.push({type:'stack',phase,frame:k+1});
  }else if(e.type==='finish'){
   flush(k);current=null;
   steps.push({frame:k+1,type:'finish',reached:Boolean(e.route?.length)});
  }else if(e.type==='pop'){
   if(!current||current.distance!==e.d){
    flush(k);current={type:'wave',distance:e.d,visited:0,found:0,improved:0};
   }
   current.visited++;
  }else if(e.type==='push'&&current)current.found++;
  else if(e.type==='decrease'&&current)current.improved++;
 }
 if(finish?.type!=='finish')flush(events.length);
 return steps.filter((s,i)=>i===0||s.frame>steps[i-1].frame);
}

// Explain the displayed batch, using the actual next extraction from the C trace.
export function explainLesson(stage,algorithm,result,n){
 const bfs=algorithm==='bfs',name=bfs?'BFS':'Dijkstra',unit=bfs?'moves':'energy';
 const next=result.events.slice(stage.frame).find(e=>e.type==='pop');
 const position=u=>'row '+(Math.floor(u/n)+1)+', column '+(u%n+1);
 let title,action,why;
 if(stage.type==='ready'){
  title='1. Start at camp';
  action='Only the camp is on our waiting list. No route has been chosen yet.';
  why=bfs?'BFS checks tiles in order of discovery: first those 1 move away, then 2, and so on. A queue keeps that order.':'Dijkstra checks the lowest total energy first. A min-heap keeps the cheapest waiting tile at the front.';
 }else if(stage.type==='stack'){
  title=stage.phase==='push'?'Rebuild the path: push onto a stack':'Read the path: pop from the stack';
  action=stage.phase==='push'?'Follow the parent links backward from chest to camp. Push each tile onto the stack; camp ends up on top.':'Pop the stack one tile at a time. The last tile pushed (camp) comes out first, giving the route from camp to chest.';
  why='A stack is last in, first out (LIFO). It reverses the backward parent chain without changing the route chosen by '+name+'.';
 }else if(stage.type==='finish'){
  title=stage.reached?'The route is ready':'No route is possible';
  action=stage.reached?name+' found a route with '+result.hops+' moves and '+result.cost+' energy. Follow the gold tiles from camp to chest.':'Every reachable tile was checked, but the chest could not be reached.';
  why=stage.reached?(bfs?'This uses the fewest moves. BFS does not try to save energy: entering mud still costs 5 energy.':'This uses the least energy. An extra move can be worth taking if it avoids expensive terrain.'):'Walls may separate the camp from the chest. Neither algorithm can walk through a wall.';
 }else{
  title='Check tiles '+(bfs?stage.distance+' moves away':'costing '+stage.distance+' energy');
  action=name+' checked '+stage.visited+' '+(stage.visited===1?'tile':'tiles')+' at '+stage.distance+' '+unit+' from camp and added '+stage.found+' new '+(stage.found===1?'tile':'tiles')+' to the waiting list.';
  why=bfs?'Why these tiles? The queue checks every closer tile first. Each neighboring move adds 1 to the move count, whether it is grass or mud.':'Why these tiles? They have the cheapest waiting energy total. For each neighbor, add its entry cost: grass +1, mud +5. Keep the route if it is cheaper.';
  if(stage.improved)action+=' It also replaced '+stage.improved+' earlier cost estimates with cheaper ones.';
 }
 return {title,action,why,next:stage.type==='finish'?'Try the other algorithm on this same map.':stage.type==='stack'?(stage.phase==='push'?'Next: pop the stack to get the forward route.':'Next: show the completed route.'):next?'Next: check '+position(next.u)+' at '+next.d+' '+unit+' from camp.':'Next: rebuild the route using the stack.',numberLabel:bfs?'Numbers on tiles = fewest moves from camp.':'Numbers on tiles = best energy total found so far.'};
}

// Reconstruct only the operations already visible, so the panel never reveals future steps.
export function inspectStructures(events,frame,tileCount){
 const stack=[],route=[],parents=new Map(),costs=new Map(),checked=new Uint32Array(Math.ceil(tileCount/32));
 for(const e of events.slice(0,frame)){
  if(e.type==='init'){costs.set(e.u,0);parents.set(e.u,null);}
  if(e.type==='push'||e.type==='decrease'){costs.set(e.v,e.now);parents.set(e.v,e.u);}
  if(e.type==='pop')checked[e.u>>>5]|=1<<(e.u&31);
  if(e.type==='stack-push')stack.push(e.u);
  if(e.type==='stack-pop'){stack.pop();route.push(e.u);}
 }
 return {stack,route,parents,costs,checked:Array.from(checked)};
}
