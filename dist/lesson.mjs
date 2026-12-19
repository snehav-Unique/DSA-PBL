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
