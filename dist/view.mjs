import {TERRAINS} from './engine.mjs';
const palette={grass:['#75a849','#4e653c','#3a4d31'],stone:['#879495','#565e65','#444b52'],sand:['#d5b573','#9e7e50','#80603d'],mud:['#936641','#6f4a33','#513828'],water:['#429ab8','#296d84','#20576f'],mountain:['#798390','#57606b','#3d4652'],wall:['#414851','#333b46','#292f38']};
export function geometry(cv,n,zoom=1){
 const scale=Math.min(76,(cv.width-56)/(2*n),(cv.height-120)/(1.1*n))*zoom,ys=scale*.55,top=cv.height/2-n*ys-8;
 const xy=u=>[cv.width/2+(u%n-Math.floor(u/n))*scale,top+(u%n+Math.floor(u/n)+1)*ys];
 return {scale,ys,top,xy};
}
export function pick(cv,e,n,zoom){
 const b=cv.getBoundingClientRect(),{top,ys,scale}=geometry(cv,n,zoom);
 const x=(e.clientX-b.left)*cv.width/b.width-cv.width/2,y=(e.clientY-b.top)*cv.height/b.height-top;
 const c=Math.floor((y/ys+x/scale)/2),r=Math.floor((y/ys-x/scale)/2);
 return c>=0&&c<n&&r>=0&&r<n?r*n+c:null;
}
export function searchState(events,k){
 const settled=new Set(),known=new Map();let event;
 for(let i=0;i<k;i++){
  event=events[i];if(!event)break;
  if(event.type==='init')known.set(event.u,0);
  if(event.type==='pop')settled.add(event.u);
  if(event.type==='push'||event.type==='decrease')known.set(event.v,event.now);
 }
 return {event,settled,known,route:event?.type==='finish'?event.route:[]};
}
export function draw(cv,map,{trace,run,hint=[],zoom=1,ghost=null,routeColor='#ffc35e',edit=false,targets=[],guidedTile}={}){
 const c=cv.getContext('2d'),{width,height}=cv,{n,tiles,start,goal}=map,{scale,ys,xy}=geometry(cv,n,zoom);
 c.clearRect(0,0,width,height);c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 const poly=(pts,fill,stroke)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke();}};
 const path=new Set(trace?.route??[]),trail=new Set(run?.trail??[]),suggested=new Set(hint), moves=new Set(targets), event=trace?.event;
 const coinSet=new Set(run?map.coins.filter(v=>!run.collected.has(v)):[]);
 const line=(x1,y1,x2,y2,color,w=1)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=w;c.stroke();};
 for(let d=0;d<2*n-1;d++)for(let r=Math.max(0,d-n+1);r<=Math.min(n-1,d);r++){
  const u=r*n+d-r,[x,y]=xy(u),tile=tiles[u],blocked=TERRAINS[tile].cost===null,colors=palette[tile];
  const z=tile==='mountain'?Math.max(8,ys*.95):tile==='wall'?Math.max(5,ys*.43):0, y0=y-z,H=Math.max(3,ys*.44), active=event?.u===u&&event.type!=='finish';
  let t=colors[0];if(trace?.known.has(u))t=trace.settled.has(u)?'#4888b5':'#d3aa54';
  if(active)t='#9d80e3';if(path.has(u))t=routeColor;if(suggested.has(u))t='#9fbd73';if(u===start&&!path.has(u))t='#a6d770';if(u===goal&&!path.has(u))t='#bc705e';
  poly([[x-scale,y0],[x,y0+ys],[x,y+ys+H],[x-scale,y+H]],colors[1]);
  poly([[x,y0+ys],[x+scale,y0],[x+scale,y+H],[x,y+ys+H]],colors[2]);
  poly([[x-scale,y0],[x,y0-ys],[x+scale,y0],[x,y0+ys]],t,blocked?'#98a0a356':'#263e37');
  if(moves.has(u)){c.save();const gold=u===guidedTile;c.shadowColor=gold?'#ffd45c':'#cbff60';c.shadowBlur=gold?23:12;poly([[x-scale*.8,y0],[x,y0-ys*.8],[x+scale*.8,y0],[x,y0+ys*.8]],gold?'#ffbd3985':'#e4ff8950',gold?'#fff1a2':'#eefc9a');c.restore();}
  if(scale>12&&!blocked&&!trace?.known.has(u)&&!path.has(u)){
   const mx=scale*.22,my=ys*.12;
   if(tile==='water'){line(x-2*mx,y0,x-mx*.3,y0+my,'#a2ddf098',1.2);line(x+mx*.2,y0-my,x+mx*1.6,y0,'#c0ecf099',1.3);}
   else if((u*17+13)%5===0){c.fillStyle=tile==='grass'?'#d2e4967a':'#ffffff32';c.fillRect(x-mx,y0-my,Math.max(2,scale*.09),2);c.fillRect(x+mx*.4,y0+my,Math.max(2,scale*.075),2);}
  }
  if(u===start||u===goal){
    const b=Math.max(3,scale*.24),h=Math.max(4,ys*.5);
    if(u===start){poly([[x-b,y0],[x,y0-h*1.85],[x+b,y0]],'#fff0cb','#614732');poly([[x-b*.3,y0],[x,y0-h*.8],[x+b*.34,y0]],'#6d5b3a');}
    else{c.fillStyle='#663e25';c.fillRect(x-b,y0-h,2*b,h);c.fillStyle='#ffd277';c.fillRect(x-b,y0-h,b*2,h*.35);c.fillRect(x-b*.16,y0-h*.68,b*.32,h*.6);}
  }else if(trace?.known.has(u)&&ys>=8){
   c.fillStyle=trace.settled.has(u)&&!path.has(u)?'#fff':'#1a271a';c.font='bold '+Math.max(8,ys*.56)+'px monospace';c.fillText(trace.known.get(u),x,y0);
  }else if(coinSet.has(u)){poly([[x,y0-ys*.55],[x+scale*.13,y0-ys*.20],[x,y0+ys*.15],[x-scale*.13,y0-ys*.20]],'#ffe284','#946b31');}
  else if(suggested.has(u)){poly([[x,y0-ys*.27],[x+scale*.16,y0],[x,y0+ys*.27],[x-scale*.16,y0]],'#eaffb5','#4c642d');}
  else if(trail.has(u)){c.fillStyle='#fff2d3';c.fillRect(x-2,y0-2,4,4);}
  else if(!edit&&n<=12&&u%11===7&&tile==='grass'&&!trace){
   const b=Math.max(3,scale*.13);c.fillStyle='#6a5138';c.fillRect(x-2,y0-b,4,b);poly([[x-b,y0-b],[x,y0-4*b],[x+b,y0-b]],'#356742','#234c36');
  }
 }
 if(run){const [x,y]=ghost??xy(run.u),s=Math.max(4,scale*.17);
  c.fillStyle='#15241c99';c.beginPath();c.ellipse(x,y,s*1.2,s*.48,0,0,Math.PI*2);c.fill();
  c.fillStyle='#57a2e3';c.fillRect(x-s*.68,y-s*1.4,s*1.36,s*1.4);
  c.fillStyle='#f6c894';c.fillRect(x-s*.86,y-s*2.72,s*1.72,s*1.24);
  c.fillStyle='#3d3329';c.fillRect(x-s*.86,y-s*2.72,s*1.72,s*.35);c.fillRect(x+s*.26,y-s*2.16,Math.max(1,s*.18),Math.max(1,s*.18));
 }
}
