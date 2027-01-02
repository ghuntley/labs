// Animals and props prepared by tests/electric-sheep/art/models.py.
import * as THREE from './three.js';
import { pack, tex, cached } from './assets.js';
import { POM } from './glsl.js';
import { SURFACE, curvature } from './surface.js';

const U = v => ({ value: v });
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const VERT = /* glsl */`
in vec2 w; in float curv; uniform mat4 uHead; uniform vec4 uBody; // breath, height, lying, 0
out vec3 vP; out vec3 vN; out vec2 vUv; out float vAo; out vec3 vR; out float vK; out vec3 vRN;
void main(){
  vec3 p=position; vR=p; vRN=normal; vK=curv;
  if(uBody.z>0.){ // lying down: the tail falls back and the legs fold
    float H=uBody.y;
    if(p.z<-.3*H&&p.y>.5*H){ float a=smoothstep(.5*H,.68*H,p.y)*(1.-smoothstep(-.36*H,-.3*H,p.z))*1.7; vec2 q=vec2(p.y-.55*H,p.z+.38*H); p.y=.55*H+q.x*cos(a)+q.y*sin(a); p.z=-.38*H+q.y*cos(a)-q.x*sin(a); }
    else if(p.y<.3*H){ float k=1.-p.y/(.3*H); p.y=.3*H-(.3*H-p.y)*.85; p.z+=(p.z>0.?.14:-.08)*k*H; }
  }
  float b=smoothstep(.25,.6,p.y/uBody.y)*(1.-w.x);
  p+=normal*uBody.x*b;
  vec4 hp=uHead*vec4(p,1.); p=mix(p,hp.xyz,w.x);
  vec3 n=normalize(mix(normal,mat3(uHead)*normal,w.x));
  vec4 wp=modelMatrix*vec4(p,1.); vP=wp.xyz; vN=normalize(mat3(modelMatrix)*n); vUv=uv; vAo=w.y;
  gl_Position=projectionMatrix*viewMatrix*wp; }`;

const FRAG = /* glsl */`
in float vAo; in vec3 vR; in float vK; in vec3 vRN;
uniform sampler2D tCol, tR, tH; uniform vec4 uTint; uniform vec4 uFx; uniform float uGhost; uniform vec3 uCoat; // lift, rim, sheen
uniform vec4 uRelief; // depth in metres, scale of the model, scattering, kind of prop or strength of bump
uniform mat3 uRot;
uniform vec4 uBody;
${SURFACE}
vec2 gDx, gDy;
float pomH(vec2 uv){ return textureGrad(tH,uv,gDx,gDy).r; }
${POM}
#ifdef PROP
// Distance in metres to the nearest panel seam of a prop, in its own frame.
float seamAt(vec3 q, vec3 an, float kind){
  if(kind<1.5){
    if(q.y>.92||q.y<.3) return 9.;
    float dz=min(abs(q.z-1.05),abs(q.z+.95)); if(an.x>.6) dz=min(dz,abs(q.z+.05));
    float dx=(q.z>1.05||q.z<-.95)&&an.y>.5?abs(abs(q.x)-.62):9.;
    return min(dz,dx);
  }
  if(kind<2.5) return q.y<.085&&an.y<.5?abs(q.y-.062):9.;
  return q.z>.16?abs(fract(q.z*60.)-.5)/60.:9.;
}
#endif
void main(){
  vec3 gN=normalize(vN); if(!gl_FrontFacing) gN=-gN;
  vec3 v=normalize(cameraPosition-vP); vec3 c;
  gDx=dFdx(vUv); gDy=dFdy(vUv);
  vec3 gu, gv; uvFrame(vP,gN,vUv,gu,gv);
  float px=max(length(fwidth(vP)),1e-6);
  // relief, carved into the outline where the body curves away
  float D=uRelief.x*uRelief.y, R=vK>0.?uRelief.y/vK:0., cs=dot(gN,v);
  vec2 duv=-vec2(dot(gu,v),dot(gv,v));
  Pom pm=Pom(vUv,0.,0.,true);
#ifdef PROP
  D*=smoothstep(.6,2.5,D/px);
  if(D>0.) pm=pomMarch(vUv,duv,max(cs,.35),D,0.,1e9);
  vec2 uv=pm.uv;
#else
  if(R>0.) D=min(D,R*.08);
  D*=smoothstep(.8,3.,D/px);
  if(D>0.){
    bool carve=R>0.&&R<D*150.&&uFx.y<.5;
    // the far wall of a limb must not show through where its near wall was cut away
    if(carve&&!gl_FrontFacing&&cs<.5) discard;
    pm=pomMarch(vUv,duv,carve?cs:max(cs,.3),D,carve?R:0.,1e9);
    if(!pm.hit) discard;
  }
  // colour is shifted only so far, or it would wander out of its island in the atlas
  vec2 sh2=pm.uv-vUv; float lim=.012, sl2=length(sh2);
  vec2 uv=vUv+sh2*min(1.,lim/max(sl2,1e-6));
#endif
  float self=1.;
  if(D>0.&&uLN>0){ vec3 L=uLPos[0].w>0.?normalize(uLPos[0].xyz-vP):uLPos[0].xyz; float lc=dot(gN,L);
    if(lc>.05) self=mix(1.,pomShadow(pm,vec2(dot(gu,L),dot(gv,L))*D/max(lc,.3)),.45); }
  vec3 alb=textureGrad(tCol,uv,gDx,gDy).rgb*uTint.rgb; alb=mix(alb,vec3(luma(alb)),uTint.a);
  vec3 t=textureGrad(tR,uv,gDx,gDy).rgb;
  float cav=mix(1.,.86,pm.z);
  vec3 rn=normalize(vRN), an=abs(rn);
  vec2 tp=an.x>an.y&&an.x>an.z?vR.zy:an.y>an.z?vR.xz:vR.xy; // object-space projection
#ifdef PROP
  float kind=uRelief.w, rough=max(t.g,.08), metal=t.b, sc=kind<1.5?1.:kind<2.5?.25:.08, opx=px/uRelief.y;
  vec3 wr=texture(tWear,tp/(1.6*sc)).rgb, wr2=texture(tWear,tp/(5.*sc)+.37).rgb;
  float paint=(1.-step(.7,metal))*(1.-step(.05,t.r));
  // panel seams, sunk into the skin, with a bevelled lip
  float sw=.008*sc*(kind>2.5?1.5:1.), d=seamAt(vR,an,kind), aa=max(opx,sw*.3);
  float seam=(1.-smoothstep(sw-aa*.5,sw+aa*.5,d))*min(1.,sw*2./aa), lip=sat(1.-smoothstep(sw,sw*3.+aa,d)-seam);
  float e2=sw*1.5; vec3 sg=vec3(seamAt(vR+vec3(e2,0,0),an,kind),seamAt(vR+vec3(0,e2,0),an,kind),seamAt(vR+vec3(0,0,e2),an,kind))-d;
  sg=clamp(sg/e2,-1.,1.);
  // decals
  vec4 dc=vec4(0.); float lod=clamp(log2(opx/(sc*.3)*256.),0.,6.);
  if(kind<1.5&&an.x>.5){
    if(kind<1.2) dc=decal(13.,vec2(-sign(rn.x)*(vR.z+.5),vR.y-.45)/.24+.5,lod);
    else dc=decal(15.,vec2(-sign(rn.x)*(vR.z-.55),vR.y-.72)/.6+.5,lod); }
  if(kind>1.5&&kind<2.5&&an.x>.6&&vR.y<.08) dc=decal(12.,vec2(-sign(rn.x)*vR.z,vR.y-.032)/.13+.5,lod);
  if(kind>2.5&&an.x>.6) dc=decal(10.,vec2(-sign(rn.x)*(vR.z+.04),vR.y)/.06+.5,lod);
  alb=mix(alb,dc.rgb*.8,dc.a*paint); rough=mix(rough,.5,dc.a*paint); metal*=1.-dc.a*paint;
  // worn edges, smudged gloss, scratches and road grime
  float edge=smoothstep(.3,1.,vK*sc*.1+(wr.r-.5)*1.2)*paint;
  vec3 bare=kind>1.5&&kind<2.5?vec3(.2,.15,.11):vec3(.5,.5,.52); // leather scuffs, paint chips to metal
  alb=mix(alb,bare,edge*.6); if(kind<1.5||kind>2.5) metal=mix(metal,1.,edge*.6); rough=mix(rough,.4,edge);
  rough=clamp(rough+(wr.r-.5)*.22+wr.g*.3,.06,1.);
  float grime=kind<1.5?sat((1.-smoothstep(.25,.7,vR.y+(wr2.b-.5)*.5))*.6+smoothstep(.55,.8,wr2.b)*.2):smoothstep(.5,.85,wr2.r)*.25;
  grime*=1.-step(.05,t.r);
  alb=mix(alb,vec3(.16,.13,.1),grime*.6); rough=mix(rough,.85,grime); metal*=1.-grime*.8;
  alb*=1.-seam*.8;
  // relief, seams and scratches bend the normal
  float e=.004; vec2 sl=vec2(pomH(uv+vec2(e,0))-pomH(uv-vec2(e,0)),pomH(uv+vec2(0,e))-pomH(uv-vec2(0,e)));
  vec3 n=normalize(gN-(normalize(gu+1e-9)*sl.x+normalize(gv+1e-9)*sl.y)*.35+uRot*sg*lip*.6+vec3(wr.g,0.,-wr.g)*.25);
  c=shade(vP,n,alb,rough,metal,cav*(1.-seam*.5))*(.6+.4*self)+alb*t.r*4.*uFx.z;
  c+=alb*bounceAt(vP,n)+rimAt(n,v)*.5;
#else
  vec3 tn=vec3(t.xy*2.-1.,0.);
  float e=.003; vec2 sl=vec2(pomH(uv+vec2(e,0))-pomH(uv-vec2(e,0)),pomH(uv+vec2(0,e))-pomH(uv-vec2(0,e)));
  tn.xy-=sl*uRelief.w;
  tn.z=sqrt(max(1.-dot(tn.xy,tn.xy),.05));
  vec3 n=perturb(gN,vP,uv,tn); float ao=mix(.3,1.,vAo)*cav;
  vec3 wr=texture(tWear,tp/uBody.y*1.5).rgb;
  float rough=clamp(t.b+(wr.r-.5)*.2,.2,1.);
  // dust gathers low on the legs
  float dust=(1.-smoothstep(.03,.3,vR.y/uBody.y+(wr.b-.5)*.25))*.25*step(uBody.z,.5);
  alb=mix(alb,vec3(.3,.25,.2),dust);
  float nv=clamp(dot(n,v),1e-3,1.); float sh=shadowAt(vP,gN)*self;
  c=alb*(shIrr(n)+bounceAt(vP,n))*ao*(1.+pow(1.-nv,3.)*.8);
  for(int i=0;i<NL;i++){ if(i>=uLN) break; vec3 L; vec3 lc=lightAt(i,vP,L); if(i==0) lc*=sh;
    float nl=sat((dot(n,L)+.25)/1.25);
    c+=lc*(alb*nl/PI*(1.+pow(1.-nv,3.)*1.2)+specGGX(n,v,L,max(rough,uLCol[i].w),vec3(.035))*.7)*mix(1.,ao,.4);
    c+=lc*alb*sssAt(gN,v,L,vec3(1.,.45,.3))*uRelief.z*.1; }
  c+=envAt(reflect(-v,n),rough)*envBRDF(vec3(.035),rough,nv)*ao;
  c+=rimAt(n,v)*ao*(.3+luma(alb));
  // dark coats get a lifted albedo and a soft edge light so their shape reads
  vec3 amb=shIrr(vec3(0,1,0))+uLCol[0].rgb*.12;
  vec3 up=normalize(vec3(-v.z*.6,.8,v.x*.6)-v*.5);
  c+=(alb+vec3(.05,.042,.036)*uCoat.x)*amb*uCoat.x*(.4+.6*sat(dot(n,normalize(v+vec3(0,.8,0)))))*ao;
  c+=amb*vec3(1.,.95,.9)*pow(1.-nv,2.5)*sat(dot(n,up)*.6+.6)*uCoat.y*ao;
  c+=specGGX(n,v,normalize(v*.5+vec3(.3,.8,.2)),.45,vec3(.04))*amb*uCoat.z*ao;
#endif
  if(uFx.y>0.){ float rim=pow(1.-sat(dot(gN,v)),2.); vec3 g=abs(fract(vR/uFx.w)-.5); float grid=smoothstep(.4,.5,max(g.x,max(g.y,g.z)));
    c=mix(c,vec3(.15,.75,1.)*(rim*2.5+grid*.8+.05),uFx.y); }
  if(uFx.x>0.) c=c*(1.+uFx.x*2.)+vec3(1.,.35,.15)*uFx.x*(.08+1.6*pow(1.-sat(dot(gN,v)),2.));
  if(uGhost>0.){ // an apparition: pale, edged with light, thinning away
    if(uGhost>.98) discard;
    float edge=pow(1.-sat(dot(gN,v)),2.);
    c=mix(c,vec3(luma(c))*vec3(.9,1.,1.1)+vec3(.5,.65,.8)*edge*.8,min(1.,uGhost*2.5));
    if(uGhost>.35&&hash12(floor(gl_FragCoord.xy*.5))<(uGhost-.35)/.63) discard; }
  o=vec4(applyFog(c,vP),1.); }`;

export function loadModel(id) {
  return cached('m:' + id, async () => {
    const [m, c, r, h] = await Promise.all([pack('models/' + id), tex(`models/${id}.webp`), tex(`models/${id}_r.webp`, { srgb: false }), tex(`models/${id}_h.webp`, { srgb: false })]);
    const n = m.pos.length, pos = new Float32Array(n), nrm = new Float32Array(n), uv = new Float32Array(m.uv.length);
    for (let i = 0; i < n; i++) { const k = i % 3; pos[i] = m.lo[k] + m.pos[i] / 65535 * (m.hi[k] - m.lo[k]); nrm[i] = m.nrm[i] / 127; }
    for (let i = 0; i < uv.length; i++) uv[i] = m.uv[i] / 65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('w', new THREE.BufferAttribute(m.w, 2, true));
    g.setAttribute('curv', new THREE.BufferAttribute(curvature(pos, nrm, m.idx, m.rig === 'prop' ? 0 : 3), 1));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingSphere();
    return { id, m, g, c, r, h };
  });
}

// Depth of relief as a share of height, how much light passes through, and the strength of its bump.
const RELIEF = { sheep: [0.014, 0.6, 0.8], toad: [0.03, 1, 1.6], mercer: [0.005, 0.2, 0.6], spider: [0.015, 0.5, 0.8], owl: [0.012, 0.6, 0.8], ostrich: [0.007, 0.5, 0.8], rabbit: [0.014, 1.2, 0.8], chicken: [0.014, 0.6, 0.8], raccoon: [0.016, 0.6, 1.2], goat: [0.012, 0.8, 1], horse: [0.005, 0.8, 0.6], donkey: [0.007, 0.8, 0.7] };
const PROPS = { policecar: [0.008, 1], hovercar: [0.008, 1.3], vk: [0.0015, 2], laser: [0.0008, 3] };

// lift, rim, sheen per animal
const COATS = { goat: [1.3, 0.9, 1.5], ostrich: [0.6, 0.6, 0.5], donkey: [0.5, 0.5, 0.3], spider: [1.2, 1.2, 1.5], cat: [0.45, 0.5, 0.3], raccoon: [0.4, 0.5, 0.3] };

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler(), _v = new THREE.Vector3();

export class Model {
  constructor(R, d, o = {}) {
    this.d = d; this.m = d.m; this.id = d.id; this.h = d.m.h || d.m.hi[1];
    const prop = d.m.rig === 'prop';
    const [rd, rs, rb] = RELIEF[d.id] || [0.011, 0.8, 0.8], [pd, pk] = PROPS[d.id] || [0, 2];
    this.u = { tCol: U(d.c), tR: U(d.r), tH: U(d.h), uRelief: U(new THREE.Vector4(prop ? pd : rd * this.h, o.scale || 1, prop ? 0 : rs, prop ? pk : rb)), uRot: U(new THREE.Matrix3()), uTint: U(new THREE.Vector4(...(o.tint || [1, 1, 1]), o.desat || 0)), uFx: U(new THREE.Vector4(0, 0, 1, this.h / 24)),
      uGhost: U(o.ghost || 0), uCoat: U(new THREE.Vector3(...(COATS[d.id] || [0, d.id === 'mercer' ? 0.2 : 0.3, 0]))), uHead: U(new THREE.Matrix4()), uBody: U(new THREE.Vector4(0, this.h, o.lie && d.id === 'cat' ? 1 : 0, 0)) };
    this.mesh = new THREE.Mesh(d.g, R.material(FRAG, this.u, { side: THREE.DoubleSide, ...(prop ? { defines: { PROP: 1 } } : {}) }, VERT));
    if (prop) this.mesh.onBeforeRender = () => { this.u.uRot.value.getNormalMatrix(this.mesh.matrixWorld); };
    this.depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float; out vec4 o; void main(){o=vec4(1.);}', uniforms: this.u, side: THREE.DoubleSide });
    this.root = new THREE.Group(); this.root.add(this.mesh);
    if (o.scale) this.root.scale.setScalar(o.scale);
    this.pivot = new THREE.Vector3(...(d.m.pivot || [0, 0, 0]));
    this.t = o.seed ?? Math.random() * 20; this.rng = ((this.t * 7919) | 0) % 2147483646 + 1;
    this.yaw = 0; this.pitch = 0; this.gy = 0; this.gp = 0; this.next = 1; this.gaze = null; this.still = o.still || 0; this.graze = o.graze ?? (d.m.rig === 'quad');
    this.len = d.m.hi[2] - d.m.lo[2]; this.wid = d.m.hi[0] - d.m.lo[0];
    this.hop = 0;
  }
  rand() { this.rng = (this.rng * 16807) % 2147483647; return this.rng / 2147483647; }
  get xray() { return this.u.uFx.value.y; } set xray(v) { this.u.uFx.value.y = v; }
  // Lay the animal on its side, resting on the ground.
  lie() {
    this.mesh.rotation.z = -Math.PI / 2 * 0.9; this.mesh.updateMatrix();
    const P = this.d.g.attributes.position, box = new THREE.Box3();
    for (let i = 0; i < P.count; i += 3) box.expandByPoint(_v.fromBufferAttribute(P, i).applyMatrix4(this.mesh.matrix));
    const c = box.getCenter(new THREE.Vector3());
    this.mesh.position.set(-c.x, -box.min.y - (box.max.y - box.min.y) * 0.12, -c.z);
    this.rest = (box.max.y - box.min.y) * 0.45; this.still = 1; this.lying = true;
  }
  center(out = new THREE.Vector3()) { return out.set(0, this.lying ? this.rest : this.h * 0.55, 0).applyMatrix4(this.root.matrixWorld); }
  update(dt) {
    this.u.uFx.value.x = damp(this.u.uFx.value.x, 0, 10, dt);
    const rig = this.m.rig; if (rig === 'prop') return;
    this.t += dt;
    const life = 1 - this.still;
    this.u.uBody.value.x = Math.sin(this.t * (rig === 'blob' ? 5 : 2.2)) * this.h * (rig === 'blob' ? 0.012 : 0.005) * life;
    this.next -= dt;
    if (this.gaze) {
      _v.copy(this.gaze); this.root.worldToLocal(_v); _v.sub(this.pivot);
      const lim = rig === 'up' ? 1.1 : 0.7;
      this.gy = THREE.MathUtils.clamp(Math.atan2(_v.x, _v.z), -lim, lim); this.gp = THREE.MathUtils.clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.3, 0.4);
    } else if (this.next <= 0) {
      const r = this.rand();
      if (this.graze && r < 0.4) { this.gy = (this.rand() - 0.5) * 0.4; this.gp = 0.45; this.next = 3 + this.rand() * 4; }
      else { this.gy = (this.rand() - 0.5) * (rig === 'up' ? 1.6 : 1.0); this.gp = (this.rand() - 0.4) * 0.25; this.next = 1.5 + this.rand() * 3.5; }
    }
    const k = rig === 'up' || rig === 'bird' ? 6 : 1.8;
    this.yaw = damp(this.yaw, this.gy * life, k, dt); this.pitch = damp(this.pitch, this.gp * life, k, dt);
    const chew = this.gp > 0.4 ? Math.sin(this.t * 9) * 0.03 * life : 0;
    _m.makeRotationFromEuler(_e.set(this.pitch + chew, this.yaw, 0, 'YXZ'));
    this.u.uHead.value.makeTranslation(this.pivot.x, this.pivot.y, this.pivot.z).multiply(_m).multiply(_m2.makeTranslation(-this.pivot.x, -this.pivot.y, -this.pivot.z));
  }
  dispose() { this.root.removeFromParent(); this.mesh.material.dispose(); this.depthMat.dispose(); }
}
