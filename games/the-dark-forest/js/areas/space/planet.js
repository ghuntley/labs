// Planets seen from orbit: sunlight scattered through their air, cloud shadows, glint on the sea and cities at night.
import * as THREE from '../../gfx/three.js';
import { tex } from '../../gfx/assets.js';
import { U, noiseTexture } from '../../gfx/materials.js';

const MAPS = {};
const KINDS = {
  // rayleigh scattering, mie, thickness of air (share of radius), exposure
  earth: { R: [0.16, 0.4, 1.0], mie: 0.2, h: 0.04, k: 1.6, files: ['earth', 'earth_m'] },
  jupiter: { R: [0.8, 0.62, 0.5], mie: 0.3, h: 0.02, k: 1.7, files: ['jupiter'] },
  neptune: { R: [0.2, 0.45, 1.0], mie: 0.4, h: 0.04, k: 1.3, files: ['neptune'] },
  moon: { R: [0, 0, 0], mie: 0, h: 0.002, k: 1.4, files: [] },
};
export async function loadPlanets(L) {
  const want = new Set();
  for (const e of L.extras) if (e.k === 'planet') for (const f of KINDS[e.tex]?.files || []) want.add(f);
  await Promise.all([...want].map(async f => { MAPS[f] = await tex(`space/${f}.webp`, { clampV: true, srgb: !f.endsWith('_m') }); }));
}

const VERT = 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
const frag = (steps, lsteps) => `
uniform sampler2D tMap,tM,tNoise; uniform vec3 uC,uSun,uRay,uTint; uniform mat3 uRot; uniform vec4 uP; uniform vec4 uQ; uniform float uTime;
varying vec3 vW;
// uP: radius, air thickness, mie, exposure. uQ: kind (0 earth, 1 giant, 2 rock), cloud drift, lightning, night glow
vec2 hit(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec2 dens(vec3 p){ float h=max(length(p)-1.,0.)/uP.y; return vec2(exp(-h*4.5),exp(-h*9.))*(1.-smoothstep(.8,1.,h)); }
vec2 sph(vec3 n){ return vec2(atan(n.z,-n.x)/6.2832, .5+asin(clamp(n.y,-1.,1.))/3.14159); }
vec3 tx(sampler2D t, vec2 uv){ vec2 dx=dFdx(uv), dy=dFdy(uv); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5); return textureGrad(t,uv,dx,dy).rgb; }
void main(){
  vec3 o=(cameraPosition-uC)/uP.x, d=normalize(vW-cameraPosition);
  float top=1.+uP.y; vec2 A=hit(o,d,top); if(A.y<0.) discard;
  vec2 G=hit(o,d,1.); bool ground=G.x>0.&&G.x<1e8;
  vec3 sun=vec3(1.,.97,.93)*uP.w;
  vec3 col=vec3(0.); float alpha=0.;
  vec3 beta=uRay*(uQ.x<.5?.2:.06)/max(uP.y,.001); float bm=uP.z*.1/max(uP.y,.001);
  if(ground){
    vec3 n=normalize(o+d*G.x), m=uRot*n; vec2 uv=sph(m); float nl=dot(n,uSun);
    vec3 a=tx(tMap,uv)*uTint;
    // sunlight reddens on its long way through the air near the terminator
    vec3 ext=exp(-(beta*uP.y*.22+bm*uP.y*.1)/max(nl+.12,.06));
    if(uQ.x<.5){
      vec3 M=tx(tM,uv); vec2 cu=uv+vec2(uQ.y,0.); float cl=tx(tM,cu).r;
      vec3 ms=uRot*uSun; vec3 t1=normalize(cross(vec3(0,1,0),m)), t2=cross(m,t1);
      vec2 off=vec2(-dot(ms,t1)*.5,dot(ms,t2))/3.1416*.012/max(nl,.25);
      float sh=tx(tM,cu+off).r;
      float det=texture2D(tNoise,uv*vec2(40.,20.)).g; cl=clamp(cl*(.75+.5*det),0.,1.);
      float lam=max(nl,0.);
      a=mix(a,vec3(.012,.035,.09),M.g*.8); vec3 g=a*1.8*(1.-sh*.6);
      vec3 H=normalize(uSun-d); float sp=pow(max(dot(n,H),0.),400.)*1.5+pow(max(dot(n,H),0.),40.)*.06;
      vec3 lit=(g*lam+sp*M.g*(1.-sh)*vec3(1.,.9,.75)*step(0.,nl))*ext;
      float cl2=tx(tM,cu+off*.4).r; float relief=clamp(1.+(cl-cl2)*2.5,.6,1.4);
      vec3 cext=exp(-(beta*uP.y*.22)/max(nl+.15,.08)*.6);
      col=mix(lit,vec3(.8)*max(nl+.05,0.)*relief*cext,cl*.92)*sun;
      float night=1.-smoothstep(-.18,.08,nl);
      col+=vec3(1.,.62,.28)*M.b*M.b*2.2*night*(1.-cl*.8)*uP.w*.6;
      col+=a*.004;
    } else if(uQ.x<1.5){
      // bands shear slowly past one another
      float lat=uv.y; vec2 w=vec2(sin(lat*40.)*.0015*sin(uTime*.05),0.);
      a=tx(tMap,uv+w)*uTint; a=max(mix(vec3(dot(a,vec3(.33))),a,1.35),0.); a=pow(a,vec3(1.15))*1.25;
      float det=texture2D(tNoise,uv*vec2(24.,48.)+w*4.).g; a*=.9+.2*det;
      float mu=max(dot(n,-d),0.); float lam=max(nl,0.);
      float limb=pow(lam,.9)*(.45+.55*pow(max(mu,1e-3),.5));
      col=a*limb*sun*mix(vec3(1.),ext,.5);
      // faint phosphorescence and storms on the night side
      float night=1.-smoothstep(-.1,.15,nl);
      col+=a*vec3(.5,.6,1.)*.012*night*uQ.w;
      if(uQ.z>0.){ vec2 cell=floor(uv*vec2(60.,30.)); float h=fract(sin(dot(cell,vec2(12.9,78.2)))*43758.5);
        float ph=fract(uTime*.35+h*17.); float on=step(.93,h)*exp(-ph*30.)*(.6+.4*sin(uTime*60.+h*90.));
        vec2 f=fract(uv*vec2(60.,30.))-.5; col+=vec3(.7,.8,1.)*on*exp(-dot(f,f)*30.)*night*uQ.z*3.; }
    } else {
      float lam=max(nl,0.); col=a*mix(lam,lam/(lam+max(dot(n,-d),0.)+.1)*1.2,.5)*sun;
    }
    alpha=1.;
  }
  if(uRay.r+uRay.g+uRay.b>0.){
    float t0=max(A.x,0.), t1=ground?G.x:A.y, ds=(t1-t0)/${steps}.;
    vec3 sr=vec3(0.), sm=vec3(0.); vec2 od=vec2(0.);
    for(int i=0;i<${steps};i++){
      vec3 p=o+d*(t0+ds*(float(i)+.5)); vec2 dn=dens(p)*ds; od+=dn;
      vec2 L=hit(p,uSun,top); float ls=L.y/${lsteps}.; vec2 ol=vec2(0.);
      for(int j=0;j<${lsteps};j++) ol+=dens(p+uSun*ls*(float(j)+.5))*ls;
      float shade=smoothstep(-.02,.02,length(cross(p,uSun))-1.+step(0.,dot(p,uSun))*9.);
      vec3 tr=exp(-(beta*(od.x+ol.x)+bm*1.1*(od.y+ol.y)));
      sr+=tr*dn.x*shade; sm+=tr*dn.y*shade;
    }
    float mu=dot(d,uSun), g=.76;
    float pr=.0597*(1.+mu*mu), pm=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
    vec3 ins=(sr*beta*pr+sm*bm*pm)*sun*14.;
    vec3 tr=exp(-(beta*od.x+bm*od.y));
    if(ground) col=col*tr+ins; else { col=ins; alpha=clamp(1.-dot(tr,vec3(.33)),0.,1.); }
  }
  if(!ground&&alpha<=0.&&col.b+col.r<.0005) discard;
  gl_FragColor=vec4(min(col,vec3(30.)),alpha);
}`;

const UP = new THREE.Vector3(0, 1, 0);
export function planetMesh(v, e, parent) {
  const K = KINDS[e.tex] || KINDS.moon, q = v.R.q, kind = e.tex === 'earth' ? 0 : K === KINDS.moon ? 2 : 1;
  const map = MAPS[K.files[0]] || v.sc.TX?.[`tex/${e.tex}.webp`] || v.K.moon;
  const rot = new THREE.Matrix3(), M4 = new THREE.Matrix4(), tilt = new THREE.Quaternion(), turn = new THREE.Quaternion(), Q = new THREE.Quaternion();
  // keep the poles, where the map pinches, turned away from the eye
  const toEye = new THREE.Vector3(-e.x, -e.y, -e.z).normalize(), ax = UP.clone().addScaledVector(toEye, -UP.dot(toEye) * 0.8).normalize();
  tilt.setFromUnitVectors(UP, ax.applyAxisAngle(toEye, kind === 1 ? 0.15 : 0.35)); let ang = e.spin ?? 2.5;
  const u = { tMap: { value: map }, tM: { value: MAPS[K.files[1]] || map }, tNoise: { value: noiseTexture() }, uC: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(1, 0, 0) },
    uRay: { value: new THREE.Vector3(...K.R) }, uTint: { value: new THREE.Color(e.tint ?? 0xffffff) }, uRot: { value: rot }, uTime: U.uTime,
    uP: { value: new THREE.Vector4(e.r, K.h, K.mie, K.k * (e.gain ?? 1)) }, uQ: { value: new THREE.Vector4(kind, 0, e.storms ?? 0, 1) } };
  const steps = q.detail ? (q.density < 0.7 ? 8 : 12) : 5, ls = q.detail ? 4 : 2;
  const m = new THREE.Mesh(new THREE.SphereGeometry(e.r * (1 + K.h) * 1.01, 96, 48), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag(steps, ls), side: THREE.FrontSide, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  // an unseen core writes depth so that nothing behind shows through
  const core = new THREE.Mesh(new THREE.SphereGeometry(e.r * 0.995, 48, 24), new THREE.MeshBasicMaterial({ colorWrite: false }));
  core.renderOrder = -5; m.renderOrder = -4;
  for (const o of [core, m]) { o.userData.own = o.userData.ownMat = true; parent.add(o); }
  m.onBeforeRender = () => { m.getWorldPosition(u.uC.value); };
  const spin = dt => { ang += dt * (e.rate ?? 0.004); Q.copy(tilt).multiply(turn.setFromAxisAngle(UP, ang)); rot.setFromMatrix4(M4.makeRotationFromQuaternion(Q)).transpose(); u.uQ.value.y += dt * 0.0006; };
  spin(0);
  return { u, spin, mesh: m };
}

export function planet(v, e) {
  const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); v.sc.tag(e, g); if (e.tag) v.sc.show(e.tag, false);
  (v.sc.hooks.planets ||= []).push(g); g.userData.at = g.position.clone();
  const P = planetMesh(v, e, g);
  // lit from the side whatever the key light, so that a crescent and a lit face both show
  const toCam = new THREE.Vector3(-e.x, -e.y, -e.z).normalize(), side = new THREE.Vector3().crossVectors(toCam, UP).normalize().multiplyScalar(e.side ?? 1);
  P.u.uSun.value.copy(toCam).multiplyScalar(e.face ?? 0.55).addScaledVector(side, 0.85).addScaledVector(UP, 0.45).normalize();
  g.userData.sun = P.u.uSun.value;
  return dt => { P.spin(dt); if (v.L.space) g.position.copy(g.userData.at).addScaledVector(v.R.cam.position, 0.9); };
}
