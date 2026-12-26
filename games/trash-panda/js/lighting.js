import { buffer, TAU } from './ink.js';
import { tuning } from './tuning.js';

export const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
// Slab intersection with the same rectangles used by the movement solver.
function cast(blocks,x,y,dx,dy,limit,pad=0) {
  const ix=1/(dx||1e-10), iy=1/(dy||1e-10);
  for(const b of blocks){
    const w=b.w*.5+pad,h=b.h*.5+pad;
    const ax=(b.x-w-x)*ix,bx=(b.x+w-x)*ix,ay=(b.y-h-y)*iy,by=(b.y+h-y)*iy;
    const near=Math.max(Math.min(ax,bx),Math.min(ay,by));
    if(near>=0 && near<limit && near<=Math.min(Math.max(ax,bx),Math.max(ay,by)))limit=near;
  }
  return limit;
}
export function sight(blocks,a,b,pad=0){
  return cast(blocks,a.x,a.y,b.x-a.x,b.y-a.y,1,pad)>=.999;
}
export function litBy(blocks,light,p){
  if(!light.on)return false;
  const x=p.x-light.x,y=p.y-light.y;
  return x*x+y*y<light.r*light.r && Math.abs(angleDiff(Math.atan2(y,x),light.angle))<light.arc/2 && sight(blocks,light,p);
}
export function visibility(blocks,{x,y,angle,arc,r}){
  const near=blocks.filter(b=>Math.abs(x-b.x)<r+b.w/2 && Math.abs(y-b.y)<r+b.h/2);
  const steps=Math.ceil(arc*18), angles=[];
  for(let i=0;i<=steps;i++)angles.push(arc*(i/steps-.5));
  // Grazing both sides of each corner gives sharp penumbra boundaries, even on thin fences.
  for(const b of near)for(const i of [-1,1])for(const j of [-1,1]){
    const a=angleDiff(Math.atan2(b.y-y+b.h*j/2,b.x-x+b.w*i/2),angle);
    if(Math.abs(a)<arc*.5-.0003)angles.push(a-.00025,a+.00025);
  }
  angles.sort((a,b)=>a-b);
  const path=new Path2D();if(arc<TAU)path.moveTo(x,y);
  for(const a of angles){
    const dx=Math.cos(angle+a),dy=Math.sin(angle+a),dist=cast(near,x,y,dx,dy,r);
    path.lineTo(x+dx*dist,y+dy*dist);
  }
  path.closePath();return path;
}

export class Lighting {
  constructor(level) {
    this.blocks=level.blocks;
    this.fixed=level.lights.map(l=>({l,polygon:visibility(this.blocks,l)}));
  }
  resize(w,h,dpr) {
    this.ratio=Math.min(1.25,dpr);this.layer=buffer(w,h,this.ratio);
    const c=this.layer;
    this.vignette=c.createRadialGradient(w*.5,h*.5,Math.min(w,h)*.21,w*.5,h*.5,Math.hypot(w,h)*.54);
    this.vignette.addColorStop(0,'#01071a00');this.vignette.addColorStop(1,'#010721c9');
  }
  draw(target,world,cam,w,h,scale,reduced=false) {
    const c=this.layer;
    c.clearRect(0,0,w,h);c.fillStyle='#080e2d47';c.fillRect(0,0,w,h);
    c.save();c.scale(scale,scale);c.translate(-cam.x,-cam.y);
    const beam=(l,path)=>{
      const {x,y,kind,r}=l, lamp=kind==='lamp',porch=kind==='porch',flood=kind==='flood';
      const g=c.createRadialGradient(x,y,0,x,y,r);
      if(lamp||porch){
        g.addColorStop(0,'#ffda83a8');g.addColorStop(.46,'#ffa44560');g.addColorStop(1,'#fb802100');
      }else{
        const color=flood?'209,244,255':l.alert?'255,102,71':'255,220,113';
        g.addColorStop(0,`rgba(${color},.8)`);g.addColorStop(.78,`rgba(${color},.3)`);g.addColorStop(.97,`rgba(${color},.24)`);g.addColorStop(1,`rgba(${color},.12)`);
      }
      c.fillStyle=g;c.fill(path);
      if(!lamp){c.strokeStyle=flood?'#d9f7ff61':'#ffea8936';c.lineWidth=1.5;c.stroke(path);}
    };
    for(const {l,polygon} of this.fixed){
      if(!l.on)continue;
      // Keep an active floodlight visible even as it warms up.
      if(!reduced&&l.kind==='flood'&&l.timer>=tuning.floodWarmupEndSec&&Math.sin(l.timer*TAU*tuning.floodPulseHz)<0){
        c.globalAlpha=tuning.floodWarmupAlphaRatio;
      }
      beam(l,polygon);c.globalAlpha=1;
    }
    for(const a of world.actors)if(a.beam)beam(a.beam,visibility(this.blocks,a.beam));
    c.restore();c.fillStyle=this.vignette;c.fillRect(0,0,w,h);
    target.drawImage(c.canvas,0,0,w,h);
  }
}
