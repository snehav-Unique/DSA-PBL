import test from 'node:test';
import assert from 'node:assert/strict';
import {camera,pointInFace} from '../dist/voxel.mjs';

test('perspective camera keeps compact practice boards on-screen and supports tile picking',()=>{
 for(const n of [6,8,10])for(const yaw of [0,.427,.9,1.8,3.1,4.3,5.7]){
  const project=camera(1000,640,n,1,yaw);
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){
   const poly=[[c,0,r],[c+1,0,r],[c+1,0,r+1],[c,0,r+1]].map(project);
   assert.ok(poly.every(([x,y])=>x>0&&x<1000&&y>0&&y<640));
   assert.ok(pointInFace(poly,...project([c+.5,0,r+.5])));
   assert.ok(!pointInFace(poly,...project([c+1.5,0,r+.5])));
  }
 }
});
