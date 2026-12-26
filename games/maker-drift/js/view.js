import * as T from '../../skyspine/vendor/three.module.min.js';
import { angle, clamp, height, mix } from './desert.js';
import { FAR, landscape, lighting } from './landscape.js';
import { Makers } from './maker.js';
import { Effects } from './effects.js';
import { tuning } from './tuning.js';

export class View {
  constructor(canvas) {
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:devicePixelRatio<1.5,powerPreference:'high-performance'});
    if (!gl) throw Error('WebGL 2 unavailable');
    const debug=gl.getExtension('WEBGL_debug_renderer_info');
    this.soft=debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    this.renderer=new T.WebGLRenderer({canvas,context:gl});
    this.scene=new T.Scene(); this.camera=new T.PerspectiveCamera(45,1,.14,FAR);
    this.camera.rotation.order='YXZ';
    this.uniforms=lighting();
    landscape(this.scene,this.uniforms);
    this.makers=new Makers(this.scene,this.uniforms);
    this.fx=new Effects(this.scene,this.uniforms);
    this.projected=new T.Vector3();
    this.quality=1; this.elapsedSec=this.slowSec=0;
    this.resize();
  }
  resize() {
    this.w=innerWidth; this.h=innerHeight;
    this.camera.aspect=this.w/this.h;
    const cap=this.soft ? 1210000 : 2060000;
    const ratio=Math.min(devicePixelRatio,1.85,Math.sqrt(cap/(this.w*this.h)))*this.quality;
    this.renderer.setSize(Math.round(this.w*ratio),Math.round(this.h*ratio),false);
  }
  adapt(dt) {
    this.elapsedSec+=dt;
    if(dt>tuning.slowRenderSec) this.slowSec+=dt;
    if(this.elapsedSec<tuning.qualityWindowSec) return;
    const overBudget=this.slowSec/this.elapsedSec>tuning.slowBudgetRatio;
    const q=clamp(this.quality+(overBudget?-.12:!this.slowSec?.047:0),.6,1);
    if(q!==this.quality) { this.quality=q; this.resize(); }
    this.elapsedSec=this.slowSec=0;
  }
  poster(t) {
    const cam=this.camera, u=this.uniforms;
    const narrow=cam.aspect<=1 ? 1 : 0;
    const span=Math.max(.85,cam.aspect);
    cam.fov=47+narrow*18; cam.position.set(0,17,0);
    cam.rotation.set(-.045+narrow*.089,0,-.025);
    cam.updateProjectionMatrix();
    const x=8.94*span*(1-narrow)-narrow*.15, y=18.95+narrow*.64+.26*Math.sin(t*.38), z=-43;
    const r=mix(7.32,Math.min(6.42,cam.aspect*13.27),narrow);
    u.sun.value.set(narrow ? -.382*cam.aspect : .042*span,.182+.03*narrow,-1).normalize();
    u.time.value=t; u.poster.value=1; u.gust.value=.18;
    this.makers.begin(); this.makers.poster(x,y,z,r,.85-.206*narrow,t,narrow,cam.aspect); this.makers.end();
    this.fx.poster(x,y,z,r,t);
    this.renderer.render(this.scene,cam);
  }
  draw(world,dt,high,reset,reduced) {
    const cam=this.camera, w=world.me, u=this.uniforms;
    u.time.value=world.time; u.poster.value=0;
    u.sun.value.set(-.45,.261,-1).normalize();
    u.gust.value=clamp(Math.sin(world.time*.27)*4-2.9);
    this.makers.begin();
    if (!w.dead) this.makers.ride(w,true);
    const follow=1-Math.exp(-dt*tuning.cameraFollowPerSec);
    const flight=clamp(w.air*.13), thrust=clamp((w.speed-25)/17);
    const narrow=clamp((1.18-cam.aspect)*1.57);
    if(reset || this.heading===undefined) {
      this.heading=w.yaw; this.lift=0; this.wide=+high; this.punch=0;
    }
    this.heading+=angle(w.yaw-this.heading)*follow;
    this.punch=reduced ? 0 : mix(this.punch,Math.max(thrust,w.shock),follow);
    this.wide=mix(this.wide,w.dead ? 1 : +high,follow);
    const bank=w.bank, a=this.heading, wide=this.wide, anchor=this.makers.anchor;
    const drag=8.25+wide*17+narrow*2.4+flight*3;
    const ax=w.dive||w.dead?w.x:anchor.x, az=w.dive||w.dead?w.z:anchor.z;
    const x=ax-Math.sin(a)*drag, z=az+Math.cos(a)*drag;
    const shake=reduced ? 0 : (tuning.rideShakeM+this.punch*tuning.surgeShakeM)*Math.sin(world.time*tuning.shakeRadPerSec);
    const cameraBase=w.dead || w.dive ? w.y+4.45 : anchor.y;
    const up=cameraBase+4.34+wide*12+flight*2+shake;
    const y=Math.max(up,height(x,z)+5.35);
    cam.position.set(x,y,z);
    this.lift=mix(this.lift,clamp((height(w.x+Math.sin(a)*22,w.z-Math.cos(a)*22)-w.y)*.01,-.1,.105),follow);
    cam.fov=57+14*narrow+this.punch*tuning.speedFovDeg;
    const roll=reduced ? 0 : tuning.bankRollRad*bank+shake*tuning.shakeRollRadPerM;
    cam.rotation.set(-.208-.192*wide+this.lift-.093*flight-.065*narrow,-a,roll);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.makers.clip(cam);
    for (const o of world.riders) if (o!==w && !o.dead) this.makers.ride(o,false);
    this.makers.end();
    this.fx.draw(world,dt);
    this.renderer.render(this.scene,cam);
  }
}
