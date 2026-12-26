import { T, V, group } from './art.js';
import { clamp, colors, mix, pace, pilot, PAD } from './flight.js';
import { gulf } from './gulf.js';
import { Ribbon, slipstream } from './effects.js';
import { suit } from './suit.js';
import { course } from './course.js';
import { tuning } from './tuning.js';

function flyer(parent, i) {
  const color = colors[i], root=group(parent);
  const rig=suit(root,i===0,i===0?undefined:color);
  const trails=[new Ribbon(root,color),new Ribbon(root,color)];
  return { root, rig, trails, bot:pilot(), fly(p,cam,t,hero) {
    const z=-p.s;
    if(!root.visible || this.seat!==p.seat || this.run!==p.run) {
      trails[0].mesh.visible=trails[1].mesh.visible=false;
      this.seat=p.seat; this.run=p.run;
    }
    root.visible=true;
    const yaw=hero ? -p.vx*.011 : p.bank*.44;
    rig.pose(p.x,p.h,z,p.pitch,p.bank,yaw,p.tuck,p.open,t);
    for(let j=0;j<2;j++) {
      if(p.open || p.s<16) trails[j].mesh.visible=false;
      else trails[j].follow(rig,j,cam,t,hero ? .84 : .61,hero ? 1.6 : 1.07);
    }
  } };
}
export class View {
  constructor(canvas) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
    if (!gl) throw Error('WebGL 2 unavailable');
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    this.soft=info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    this.renderer=new T.WebGLRenderer({canvas,context:gl});
    this.renderer.debug.onShaderError=(ctx,program,vs,fs)=>{throw Error(ctx.getProgramInfoLog(program)+ctx.getShaderInfoLog(vs)+ctx.getShaderInfoLog(fs));};
    const scene=this.scene=new T.Scene();
    const cam=this.camera=new T.PerspectiveCamera(50,1,.09,15000);
    cam.rotation.order='YXZ'; scene.add(cam);
    this.sky=gulf(scene); this.stream=slipstream(cam);
    this.pilots=Array.from({length:12},(_,i)=>flyer(scene,i));
    this.world=course(scene);
    this.point=V(); this.aim=0; this.offset=V();
    this.quality=1; this.sampleSec=0; this.slowSec=0; this.resize();
  }
  resize() {
    this.w=innerWidth; this.h=innerHeight;
    const cap=this.soft?1250000:2100000;
    const ratio=Math.min(devicePixelRatio,1.75,Math.sqrt(cap/(this.w*this.h)))*this.quality;
    this.camera.aspect=this.w/this.h;
    this.renderer.setDrawingBufferSize(this.w,this.h,ratio);
  }
  adapt(dt) {
    const clock=tuning.clock;
    this.sampleSec+=dt;
    if(dt>clock.slowRenderSec) this.slowSec+=dt;
    if(this.sampleSec<clock.qualityWindowSec) return;
    const slow=this.slowSec/this.sampleSec;
    const change=slow>=clock.slowShareRatio ? -clock.qualityDropRatio : slow===0 ? clock.qualityRecoveryRatio : 0;
    const q=clamp(this.quality+change,clock.minQualityRatio,1);
    if(q!==this.quality) {this.quality=q; this.resize();}
    this.sampleSec=this.slowSec=0;
  }
  project(x,h,s) {
    return this.point.set(x,h,-s).project(this.camera);
  }
  // Compose a moving cover with the same cloth, rig and coastline as the run.
  poster(t) {
    const cam=this.camera, a=cam.aspect, phone=a<=1, pulse=Math.sin(t*.65);
    const tan=phone ? .52 : .444;
    cam.fov=2*Math.atan(tan)*180/Math.PI;
    cam.position.set(-260,749+4*pulse,-1340);
    cam.rotation.set(phone?-.161:-.157,.051,-.058);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    this.world.root.visible=false; this.stream(null);
    const reach=phone?2.84:2.94;
    const cx=phone ? .482 : .72, cy=phone ? .298 : .51;
    const size=phone?Math.min(.63,a*1.11):Math.min(.90,a*.549);
    const pos=this.offset.set((cx-.5)*reach*2*tan*a,(.5-cy+.012*pulse)*reach*2*tan,-reach).applyMatrix4(cam.matrixWorld);
    for(let i=0;i<this.pilots.length;i++) this.pilots[i].root.visible=i<3;
    for(let i=0;i<3;i++) {
      const {rig,trails}=this.pilots[i];
      if(i===0) {
        rig.root.scale.setScalar(size);
        rig.pose(pos.x,pos.y,pos.z,-.18+.038*pulse,.75+.043*Math.sin(t*.54),2.075,0,0,t);
        rig.root.quaternion.premultiply(cam.quaternion);
      } else {
        const far=i===1, d=(far?18:21)*(phone?1.93:Math.max(1,1.3/a));
        const x=phone ? (far ? -.293 : .108) : (far ? .014 : .251);
        const y=phone ? (far ? .36 : .324) : (far ? .215 : .188);
        const loc=this.point.set(x*a*d,y*d,-d).applyMatrix4(cam.matrixWorld);
        rig.pose(loc.x,loc.y,loc.z,far ? -.24 : -.1,far ? .64 : .34,1.2,0,0,t);
      }
      rig.body.updateWorldMatrix(true,false);
      for(let j=0;j<2;j++) {
        const ribbon=trails[j], points=ribbon.path;
        const tip=ribbon.tip.copy(rig.anchors[j]).applyMatrix4(rig.body.matrixWorld);
        for(let n=0;n<points.length;n++) {
          const u=n/(points.length-1), w=u*(i?30:4);
          const v=points[n];
          if(!i) v.set(w,w*(.18+.09*u+.027*Math.sin(t*3+u*15+j)),-w*.39);
          else v.set(w,w*((i===1 ? .251 : .034)+.04*Math.sin(t*.4+u*4+i)),w*.31);
          v.applyQuaternion(cam.quaternion).add(tip);
        }
        ribbon.draw(cam,t,i ? .11 : .044,i ? 1.32 : .42,.94);
      }
    }
    this.sky(cam,t); this.renderer.render(this.scene,cam);
  }
  chase(p,dt,reset,reducedMotion) {
    const cam=this.camera, c=tuning.steadyCamera, open=p.open;
    const narrow=clamp((1.14-cam.aspect)*1.37), launch=clamp((p.s-17)/48);
    // Let speed widen the view. The next gate stays steady through a clean
    // pass or sustained tuck; only a collision kicks the camera.
    const amplitude=c.enabled ? p.hit*c.hitShakeM :
      p.hit*c.legacyHitShakeM+p.tuck*c.legacyTuckShakeM+p.flash*c.legacyGateShakeM;
    const shake=reducedMotion ? 0 : amplitude*Math.sin(p.time*c.shakeRadPerSec);
    const roll=reducedMotion ? 0 : -p.bank*(c.enabled ? c.rollRatio : c.legacyRollRatio);
    const dive=reducedMotion ? c.reducedSpeedRatio : clamp((p.v-49)/52);
    const kick=c.enabled || reducedMotion ? 0 : p.flash*c.legacyGateKickDeg;
    const lens=54+17*narrow+c.speedFovDeg*dive+kick-(reducedMotion ? 0 : c.canopyFovCutDeg*open);
    const target=clamp(p.pitch*.24-.288,-.46,-.25);
    this.aim=reset ? 0 : mix(this.aim,target,1-Math.exp(-c.aimRatePerSec*dt));
    // Look over the opening canopy, then lower the lens to see the flare.
    const approach=clamp((p.h-4)/32)*open;
    const glideAngle=Math.atan2(Math.max(5,p.h),Math.max(11,PAD.s-p.s));
    const pitch=mix(mix(-.072,this.aim,launch),-clamp(glideAngle+.12+.064*approach,.36,.87),open);
    const dist=(3.45+1.68*narrow+.49*dive)*(1-open)+(11+4*narrow)*open;
    const height=dist*(Math.tan(-pitch)+.23+.075*narrow+open*.23+.28*approach);
    const lead=reducedMotion ? 0 : p.vx;
    cam.position.set(p.x-lead*c.leadSec+shake,p.h+height+shake,-p.s+dist);
    cam.rotation.set(pitch,-c.yawRad*lead/tuning.bankResponse.flightSpeedMps,roll+shake*c.shakeRollRadPerM);
    cam.fov=lens;
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    return dist;
  }
  draw(p,peers,dt,reset,reducedMotion) {
    const cam=this.camera, t=p.time, open=p.open;
    const dist=this.chase(p,dt,reset,reducedMotion);
    this.world.root.visible=true; this.world.draw(p,cam);
    this.sky(cam,t); this.stream(reducedMotion ? null : p);
    for(let i=0;i<this.pilots.length;i++) {
      const unit=this.pilots[i];
      if(reset) { unit.rig.root.scale.setScalar(1); for(const trail of unit.trails) trail.mesh.visible=false; }
      const state=i===0?p:i<5?pace(unit.bot,p,i-1):peers[i-5];
      if (!state || (i && (state.s<p.s-dist || state.s>p.s+500 ||
          (open && state.h<1 && Math.abs(state.x-PAD.x)<24) ||
          (state.s-p.s<1 && Math.abs(state.x-p.x)<2 && Math.abs(state.h-p.h)<5)))) {
        unit.root.visible=false; continue;
      }
      unit.fly(state,cam,t,i===0);
    }
    this.renderer.render(this.scene,cam);
  }
}
