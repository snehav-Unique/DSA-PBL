import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import solver from '../api/solve.js';

const assets=new Map([
 ['index.html','text/html; charset=utf-8'],['style.css','text/css; charset=utf-8'],['cube.svg','image/svg+xml'],
 ...['app','engine','view','voxel','lesson','c-solver','pathfinder.wasm'].map(n=>[n+'.mjs','text/javascript; charset=utf-8'])
]);
const port=Number(process.env.PORT||8000);
const server=createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/solve'){
   const request=new Request(url,{method:req.method,headers:req.headers,
    ...(req.method!=='GET'&&req.method!=='HEAD'?{body:Readable.toWeb(req),duplex:'half'}:{})});
   const response=await solver.fetch(request);
   res.writeHead(response.status,Object.fromEntries(response.headers)).end(Buffer.from(await response.arrayBuffer()));
   return;
  }
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!assets.has(name)||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end('Not found');return;}
  const data=await readFile(new URL('../dist/'+name,import.meta.url));
  res.writeHead(200,{'Content-Type':assets.get(name)}).end(req.method==='HEAD'?undefined:data);
 }catch{ if(!res.headersSent)res.writeHead(500);res.end(); }
});
server.listen(port,'127.0.0.1',()=>console.log('BlockQuest: http://127.0.0.1:'+server.address().port));
