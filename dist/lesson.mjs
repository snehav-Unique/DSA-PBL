// Each story entry groups all operations for a single BFS distance or Dijkstra cost.
export function lessonFrames(events){
 if(!events.length)return [];
 const finish=events.at(-1);
 const steps=[{frame:1,type:'ready'}];
 let current=null;
 const flush=frame=>{if(current)steps.push({...current,frame});};
 for(let k=0;k<events.length;k++){
  const e=events[k];
  if(e.type==='finish'){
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
 return {title,action,why,next:stage.type==='finish'?'Try the other algorithm on this same map.':next?'Next: check '+position(next.u)+' at '+next.d+' '+unit+' from camp.':'Next: show the final route.',numberLabel:bfs?'Numbers on tiles = fewest moves from camp.':'Numbers on tiles = best energy total found so far.'};
}
