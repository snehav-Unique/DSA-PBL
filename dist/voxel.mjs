import {TERRAINS} from './engine.mjs';

const grass=['#739c4b','#7da44a','#80a94e','#678e43'];
const colors={grass:['#769e49','#5a6a39','#414e31'],mud:['#99694a','#70543c','#533d2e'],wall:['#88969a','#566567','#414c50']};
const gridHits=new WeakMap();
const sub=(a,b)=>a.map((n,i)=>n-b[i]), dot=(a,b)=>a.reduce((r,n,i)=>r+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};

export function camera(width,height,n,zoom=1,yaw=.427){
 const target=[n/2,.1,n/2],eye=[n/2+Math.sin(yaw)*n*1.11,n*.83,n/2+Math.cos(yaw)*n*1.11],f=unit(sub(target,eye)),right=unit(cross(f,[0,1,0])),up=cross(right,f);
 const raw=p=>{const d=sub(p,eye), depth=dot(d,f);return [dot(d,right)/depth,-dot(d,up)/depth,depth];};
 const bbox=[[0,0,0],[n,0,0],[n,0,n],[0,0,n],[0,-.55,0],[n,-.55,0],[0,-.55,n],[n,-.55,n]].map(raw);
 const xs=bbox.map(p=>p[0]),ys=bbox.map(p=>p[1]),lx=Math.min(...xs),hx=Math.max(...xs),ly=Math.min(...ys),hy=Math.max(...ys);
 const scale=Math.min((width-75)/(hx-lx),(height-76)/(hy-ly))*zoom;
 return p=>{const [x,y,d]=raw(p);return [width/2+(x-(hx+lx)/2)*scale,height/2+(y-(hy+ly)/2)*scale+6,d];};
}
const center=(u,n)=>[u%n+.5,Math.floor(u/n)+.5];
const hash=(a,b)=>(Math.imul(a+17,1103515245)^Math.imul(b+29,69069))>>>0;
const top=(x,y,z,s=1)=>[[x,y,z],[x+s,y,z],[x+s,y,z+s],[x,y,z+s]];
export function pointInFace(points,x,y){
 let sign=0;
 for(let i=0;i<points.length;i++){
  const [ax,ay]=points[i],[bx,by]=points[(i+1)%points.length],d=(bx-ax)*(y-ay)-(by-ay)*(x-ax);
  if(Math.abs(d)<1e-7)continue;
  if(sign&&Math.sign(d)!==sign)return false;
  sign=Math.sign(d);
 }
 return sign!==0;
}
export function pickVoxel(cv,e){
 const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)*cv.width/b.width,y=(e.clientY-b.top)*cv.height/b.height;
 return (gridHits.get(cv)??[]).find(({points})=>pointInFace(points,x,y))?.u??null;
}

export function drawVoxel(cv,map,run,{zoom=1,targets=[],guidedTile,hint=[],walk,trace,yaw}={}){
 const c=cv.getContext('2d'),{width,height}=cv,{n,tiles}=map,project=camera(width,height,n,zoom,yaw);
 c.clearRect(0,0,width,height);c.lineJoin='round';
 const shape=(p,fill,stroke,w=1)=>{
  c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke();}
 };
 const world=(p,fill,stroke,w)=>shape(p.map(project),fill,stroke,w);
 const box=(x,y,z,w,h,d,[upper,front,side],angle=0,cx=x+w/2,cz=z+d/2)=>{
  const spin=([a,b,g])=>[cx+(a-cx)*Math.cos(angle)-(g-cz)*Math.sin(angle),b,cz+(a-cx)*Math.sin(angle)+(g-cz)*Math.cos(angle)];
  const A=[x,y,z],B=[x+w,y,z],C=[x+w,y,z+d],D=[x,y,z+d],E=[x,y+h,z],F=[x+w,y+h,z],G=[x+w,y+h,z+d],H=[x,y+h,z+d];
  const faces=[[[E,F,G,H],upper],[[A,B,F,E],side],[[B,C,G,F],side],[[C,D,H,G],front],[[D,A,E,H],front]];
  for(const [points,ink] of faces.map(([p,f])=>[p.map(spin).map(project),f]).filter(([p],i)=>{
   const a=p[0],b=p[1],d=p[2],z=(b[0]-a[0])*(d[1]-b[1])-(b[1]-a[1])*(d[0]-b[0]);
   return i===0||z>0;
  }).sort(([a],[b])=>b.reduce((s,p)=>s+p[2],0)-a.reduce((s,p)=>s+p[2],0)))shape(points,ink,'#101a1a28',.7);
 };
 const coin=(col,row)=>{
  const [x,y]=project([col+.5,.27,row+.5]),[edge]=project([col+.64,.27,row+.5]);
  const r=Math.max(4,Math.round(Math.abs(edge-x)*1.32));
  const oct=(a,b,k)=>[[-.5,-1],[.5,-1],[1,-.5],[1,.5],[.5,1],[-.5,1],[-1,.5],[-1,-.5]].map(([i,j])=>[Math.round(x+a+i*r*k),Math.round(y+b+j*r*k)]);
  shape(oct(2,2,1),'#9c6124','#573c22',1);
  shape(oct(0,0,1),'#ffc747','#683f1d',1.2);
  shape(oct(0,0,.64),'#ffdb65','#fff0a0',.85);
  c.fillStyle='#ae6e25';c.fillRect(Math.round(x-r*.12),Math.round(y-r*.38),Math.max(1,Math.round(r*.24)),Math.max(2,Math.round(r*.76)));
 };
 const [wx,wz]=walk?.position??center(run?.u??map.start,n),near=walk?.facing??run?.facing??[0,1],t=walk?.progress;
 const faceAngle=Math.atan2(-near[0],near[1]);
 const hero=()=>{
  const stride=t==null?0:Math.sin(t*Math.PI*2)*.12,bob=t==null?0:Math.sin(Math.PI*t)*.075;
  world(top(wx-.23,.008,wz-.23,.46),'#24371d55');
  const drawPart=(x,y,z,w,h,d,p)=>box(wx+x,y+bob,wz+z,w,h,d,p,faceAngle,wx,wz);
  const jeans=['#4866a0','#334c77','#26395b'],boots=['#43392e','#362c26','#2a2424'];
  const palms=['#edb982','#c99568','#aa744e'],shirt=['#8ac6bd','#4e9c96','#387a79'],head=['#f3cb96','#d8a674','#b58b66'],hair=['#6a4c34','#56382b','#473022'];
  for(const side of [-1,1]){
   const x=side<0?-.16:.02,off=stride*side;
   drawPart(x,.07,off-.07,.14,.30,.14,jeans);drawPart(x,.02,off-.085,.14,.08,.17,boots);
  }
  drawPart(-.18,.37,-.11,.36,.30,.22,shirt);
  for(const side of [-1,1]){
   const x=side<0?-.29:.18,off=-stride*side;
   drawPart(x,.42,off-.07,.11,.22,.13,shirt);drawPart(x,.32,off-.065,.11,.11,.12,palms);
  }
  drawPart(-.18,.68,-.17,.36,.30,.34,head);drawPart(-.185,.93,-.175,.37,.08,.35,hair);
  for(const x of [-.11,.058])drawPart(x,.817,.169,.044,.038,.014,['#253e49','#253e49','#253e49']);
 };
 const specials=new Set(targets), hints=new Set(hint), remaining=new Set(run?map.coins.filter(u=>!run.collected.has(u)):[]);
 const solved=new Set(trace?.route??[]);
 const tilesByDepth=Array.from({length:n*n},(_,u)=>{const [x,z]=center(u,n);return {u,depth:project([x,0,z])[2]};}).sort((a,b)=>b.depth-a.depth);
 const index=Math.floor(Math.max(0,Math.min(n-.0001,wz)))*n+Math.floor(Math.max(0,Math.min(n-.0001,wx)));
 const hits=[];
 for(const {u} of tilesByDepth){
  const x=u%n,z=Math.floor(u/n),type=tiles[u],palette=colors[type]??colors.grass,blocked=TERRAINS[type].cost==null;
  box(x,-.47,z,1,.47,1,palette);
  const points=top(x,blocked?.63:0,z).map(project);hits.unshift({u,points});
  if(type==='grass'||type==='mud'){
   const pixel=type==='grass'?grass:['#b58254','#875d41','#a6744c'];
   for(let j=0;j<7;j++){const h=hash(u,j),px=(h%10)/12+.02,pz=((h>>>7)%10)/12+.02;
    world(top(x+px,.002,z+pz, .08+((h>>>13)%2)*.03),pixel[(h>>>15)%pixel.length]);}
  }
  if(specials.has(u)||hints.has(u)){
   const gold=u===guidedTile||hints.has(u);world(top(x+.065,.012,z+.065,.87),gold?'#f1bf4788':'#c8f27b35',gold?'#fff0a4':'#d5f891',gold?2.5:1.6);
  }
  if(trace?.known.has(u)||solved.has(u)){
   const active=trace.event?.type==='pop'&&trace.event.u===u;
   const fill=solved.has(u)?'#ffce60ce':active?'#ac87f3d9':trace.settled.has(u)?'#4b9fd196':'#e7bc6799';
   world(top(x+.03,.017,z+.03,.94),fill,solved.has(u)?'#fff0a0':null,1.8);
  }
  if(blocked)box(x+.03,0,z+.03,.94,.63,.94,palette);
  if(u===map.start){box(x+.08,0,z+.08,.22,.19,.2,['#dfc98c','#a08b53','#757047']);}
  if(u===map.goal){
   box(x+.24,.01,z+.24,.52,.30,.50,['#e9b75f','#a24e30','#793b27']);box(x+.22,.27,z+.22,.56,.12,.54,['#ffd276','#c9883e','#9a612d']);
   box(x+.458,.16,z+.74,.087,.115,.026,['#fff2a7','#f3cf63','#e5a445']);
  }else if(remaining.has(u))coin(x,z);
  if(run&&index===u)hero();
 }
 if(walk&&t<1){
  c.save();c.globalAlpha=(1-t)*.78;const [fx,fz]=walk.from;
  for(let k=0;k<6;k++){
   const spread=(k-2.5)*(.047+t*.055),px=fx-near[0]*t*.37+near[1]*spread,pz=fz-near[1]*t*.37-near[0]*spread;
   const [x,y,d]=project([px,.075+t*(.22+k*.035),pz]),s=Math.max(1.5,16/d);
   c.fillStyle=k%2?'#e7d7a4':'#bbac7b';c.fillRect(x,y,s,s);
  }
  c.restore();
 }
 gridHits.set(cv,hits);
}
