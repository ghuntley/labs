// Effects that surround the camera: hyperspace streaks, the plaid of ludicrous speed, and rushing air.
import * as THREE from '../gfx/three.js';
import { COMMON } from '../gfx/glsl.js';
import { KEEP as PREMUL } from './sprites.js';
import { rng } from '../core/util.js';

// Everything is laid out in a tunnel frame whose +Z is the direction of travel.
const DOME_V = 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position=p.xyww; }';
const DOME_F = COMMON + `
uniform float uTime, uWarp, uPlaid, uHue, uRun; uniform vec3 uTint; uniform sampler2D tNoise;
varying vec3 vD;
// one family of threads across a sett: broad orange pairs, red bands and fine yellow lines on black
float F, AA;
float band(float c, float h){ float d=abs(F-c); float w=max(h,AA*.5); return smoothstep(w+AA,w-AA,d)*(h/w); }
vec3 sett(float x, float w){
  F=fract(x); AA=w;
  vec3 col=vec3(0.);
  col+=vec3(1.,.04,.01)*band(.5,.05)*.7;
  col+=vec3(1.,.3,.01)*(band(.32,.022)+band(.68,.022))*1.2;
  col+=vec3(1.,.3,.01)*(band(.25,.01)+band(.75,.01))*1.1;
  col+=vec3(1.,.06,.01)*(band(.1,.02)+band(.9,.02))*.8;
  col+=vec3(1.,.6,.08)*(band(.5,.005)+band(.42,.004)+band(.58,.004))*1.4;
  return col;
}
void main(){
  vec3 d=normalize(vD); vec3 c=vec3(0.); float a=0.;
  float r=length(d.xy); float fwd=d.z;
  if(uWarp>0.){
    float glow=exp(-r/max(abs(fwd),.05)*9.)*step(0.,fwd);
    c+=uTint*glow*.12*uWarp;
    a=max(a,uWarp*.8);
  }
  if(uPlaid>0.){
    // a square corridor rushing past
    vec2 q=d.xy/max(abs(fwd),1e-3);
    float m=max(abs(q.x),abs(q.y));
    float z=1./max(m,1e-3);
    bool wall=abs(q.x)>abs(q.y);
    float across=wall?q.y/m:q.x/m;
    float open=.04+uPlaid*uPlaid*2.5;
    float inside=fwd>0.?step(m,open):step(.9,uPlaid);
    float zz=(fwd>0.?z:-z)*.4+uRun*.7;
    float u=across*.75+.5;
    float w=clamp(fwidth(u),.002,.25), wz=clamp(fwidth(zz),.002,.3);
    vec3 warpT=sett(u,w), weftT=sett(zz,wz);
    float chk=mod(floor(u*24.)+floor(zz*24.),2.);
    vec3 p=mix(max(warpT,weftT*.6),max(weftT,warpT*.6),mix(chk,.5,sat(wz*10.)));
    float fog=smoothstep(16.,4.,z);
    p*=fog*(wall?.85:1.);
    // long spokes that run out past the frame
    float an=atan(q.y,q.x); float sp=an/6.2832*12.+.5; float si=floor(sp+.5);
    float sd=abs(sp-si)*6.2832/12.*length(q); float on=step(.4,hash12(vec2(mod(si,12.),7.)));
    float sw=.003+.008*length(q); float spoke=smoothstep(sw,sw*.6,sd)*on*step(0.,fwd);
    p=max(p,vec3(1.,.3,.02)*spoke*1.*smoothstep(.05,.2,length(q)));
    float rim=smoothstep(.03,0.,abs(m-open))*step(uPlaid,.95)*step(0.,fwd);
    float lq=length(q)*step(0.,fwd)+(1.-step(0.,fwd))*9.;
    float star=exp(-abs(q.x)*90.)*exp(-abs(q.y)*9.)+exp(-abs(q.y)*90.)*exp(-abs(q.x)*9.);
    vec2 dq=vec2(q.x+q.y,q.x-q.y)*.7071; star+=.6*(exp(-abs(dq.x)*90.)*exp(-abs(dq.y)*14.)+exp(-abs(dq.y)*90.)*exp(-abs(dq.x)*14.));
    p+=vec3(1.,.55,.15)*(exp(-lq*35.)*5.+exp(-lq*12.)*.25+star*1.5*step(0.,fwd));
    c=mix(c,p,inside)+vec3(1.,.4,.05)*rim*2.; a=max(a,inside);
  }
  gl_FragColor=vec4(c,a);
}`;

const STREAK_V = COMMON + `
attribute vec4 iS; uniform float uRun, uLen, uK, uHue, uRad, uFar, uNear, uPx, uWidth; uniform vec3 uTint;
varying vec2 vQ; varying vec3 vC; varying float vA;
void main(){
  float an=iS.x*6.2832; float rad=uRad*(.12+.88*iS.y);
  float sp=.6+iS.w*.8;
  float z=uFar-mod(iS.z*uFar*1.2+uRun*sp*uFar*.5,uFar*1.2);
  float L=uLen*uFar*(.3+.7*iS.w)*(.2+.8*uK);
  vec3 head=vec3(cos(an)*rad,sin(an)*rad,z), tail=head+vec3(0.,0.,L);
  vec3 p=mix(head,tail,position.y*.5+.5);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  vec3 ax=normalize((modelViewMatrix*vec4(0.,0.,1.,0.)).xyz);
  vec3 side=normalize(cross(ax,normalize(mv.xyz))+1e-5);
  float w=max(uWidth*uRad,uPx*max(-mv.z,.1)*1.3);
  mv.xyz+=side*position.x*w;
  vQ=position.xy;
  vec3 hue=clamp(abs(fract(floor(iS.w*37.)/6.+iS.y*.1+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);
  vC=mix(uTint*(.5+.8*iS.w),hue*1.5+.08,step(fract(iS.w*13.7+iS.x),uHue*.85));
  vA=uK*smoothstep(uFar,uFar*.6,z)*smoothstep(uNear,uNear*2.+.01,-mv.z)*step(fract(iS.z*91.7),uK*1.2);
  gl_Position=projectionMatrix*mv;
}`;
const STREAK_F = `uniform float uGain; varying vec2 vQ; varying vec3 vC; varying float vA;
void main(){ float x=max(1.-abs(vQ.x),0.); float y=vQ.y*.5+.5; float a=x*smoothstep(0.,.1,y)*smoothstep(1.,.3,y)*vA; gl_FragColor=vec4(vC*a*1.5*uGain,0.); }`;

export class Warp {
  constructor(U, count) {
    const V = v => ({ value: v });
    this.u = { uTime: U.uTime, tNoise: U.tNoise, uGain: U.uGain, uPx: U.uPx, uWarp: V(0), uPlaid: V(0), uHue: V(0), uRun: V(0), uTint: V(new THREE.Color(0.7, 0.82, 1)) };
    this.group = new THREE.Group(); this.group.visible = false;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: DOME_F, uniforms: this.u, side: THREE.BackSide, depthFunc: THREE.LessEqualDepth, ...PREMUL }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -900;
    this.group.add(this.dome);
    this.streaks = this.field(count, 1);
    this.rush = this.field(Math.round(count / 4), 0.5);
    this.group.add(this.streaks, this.rush);
    this.k = { warp: 0, plaid: 0, speed: 0 }; this.want = { warp: 0, plaid: 0, speed: 0 };
    this.dir = new THREE.Vector3(0, 0, 1); this.age = 0; this.run = 0; this.rushRun = 0;
  }
  field(n, s) {
    const g = new THREE.InstancedBufferGeometry(), r = rng(n + 7);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4)); g.instanceCount = n;
    const V = v => ({ value: v });
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STREAK_V, fragmentShader: STREAK_F, side: THREE.DoubleSide, ...PREMUL,
      uniforms: { uGain: this.u.uGain, uPx: this.u.uPx, uHue: s === 1 ? this.u.uHue : V(0), uTint: s === 1 ? this.u.uTint : V(new THREE.Color(0.8, 0.85, 0.9)), uRun: V(0), uLen: V(0.3), uK: V(0), uRad: V(100), uFar: V(600), uNear: V(1), uWidth: V(0.0022 * s + 0.0008) } }));
    m.frustumCulled = false; m.renderOrder = s === 1 ? -800 : 16; return m;
  }
  get active() { return this.k.warp + this.k.plaid + this.k.speed > 0.001; }
  clear() { for (const k in this.k) this.k[k] = this.want[k] = 0; this.age = 0; this.group.visible = false; this.hue = 0; }
  // env: { cam, dir, scale, near, indoor }
  update(dt, env, T) {
    const K = this.k, W = this.want;
    const ease = (k, up, down) => { K[k] += Math.max(-dt / down, Math.min(dt / up, W[k] - K[k])); };
    ease('warp', T.warpFadeS, T.warpFadeS * 0.7); ease('plaid', T.plaidGrowS, 0.35); ease('speed', 0.3, 0.4);
    this.group.visible = this.active;
    if (!this.active) { this.age = 0; return; }
    this.age += dt;
    const motion = 0.35 + 0.65 * env.motion;
    this.run += dt * (0.6 + K.warp * 1.4 + K.plaid * 1.5) * motion * (env.rate || 1); this.rushRun += dt * 1.6 * motion * (env.rate || 1);
    this.group.position.copy(env.cam.position);
    this.group.lookAt(this._t = (this._t || new THREE.Vector3()).copy(env.cam.position).add(env.dir));
    // streaks take on colour as ludicrous speed nears, or after a long burn
    const hue = Math.max(env.hue ?? Math.min(0.5, Math.max(0, this.age - T.warpHueAfterS) * 0.25), K.plaid > 0 || W.plaid > 0 ? 1 : 0);
    this.hue = (this.hue || 0) + (hue - (this.hue || 0)) * Math.min(1, dt * 3);
    const u = this.u; u.uWarp.value = K.warp; u.uPlaid.value = K.plaid; u.uHue.value = this.hue; u.uRun.value = this.run;
    u.uTint.value.set(env.tint ?? 0xb0c8ff);
    this.dome.visible = K.warp > 0 || K.plaid > 0;
    const S = this.streaks.material.uniforms, R = env.scale;
    S.uRun.value = this.run; S.uK.value = Math.max(K.warp, K.plaid > 0 ? 1 : 0) * (1 - Math.max(0, K.plaid - 0.6) / 0.4); S.uRad.value = R; S.uFar.value = R * 6; S.uNear.value = env.near; S.uLen.value = 0.15 + 0.4 * K.warp;
    this.streaks.visible = S.uK.value > 0.01;
    const Q = this.rush.material.uniforms;
    Q.uRun.value = this.rushRun; Q.uK.value = K.speed * 0.35 * env.motion; Q.uRad.value = env.rush; Q.uFar.value = env.rush * 5; Q.uNear.value = env.rush * 0.3; Q.uLen.value = 0.18;
    if (env.rushTint !== undefined) Q.uTint.value.set(env.rushTint);
    this.rush.visible = Q.uK.value > 0.01;
  }
  dispose() { for (const m of [this.dome, this.streaks, this.rush]) { m.geometry.dispose(); m.material.dispose(); } this.group.removeFromParent(); }
}
