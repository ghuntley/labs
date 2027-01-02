  let glass = null;
// The spherical cabins of the fleet: a white shell of broad curved panels, lit from a crown overhead
// and from coves between the bands, with an iris door, handholds and displays living in its skin.
import * as THREE from '../../gfx/three.js';
import { Geo, xf } from '../../gfx/mesh.js';
import { U, patch, noiseTexture } from '../../gfx/materials.js';
import { own, V3 } from '../../gfx/props.js';
import { glowMat, cu } from '../../gfx/scenery.js';
import { rng, smooth } from '../../util.js';
import { UI_GLSL } from './ui.js';

const dirOf = (az, el) => V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

// One curved panel between two bearings and two elevations, with a rounded bevel falling into a seam.
function panel(G, R, a0, a1, e0, e1, o) {
  const { depth = 0.06, bev = 0.05, gap = 0.015, col = [1, 1, 1], x, n = 6, bulge = 0 } = o;
  const mid = (e0 + e1) / 2, W = (a1 - a0) * Math.cos(mid) * R, H = (e1 - e0) * R;
  const steps = (L, k) => { const s = [gap, gap + bev * 0.3, gap + bev]; for (let i = 1; i < k; i++) s.push(gap + bev + (L - 2 * (gap + bev)) * i / k); s.push(L - gap - bev, L - gap - bev * 0.3, L - gap); return s; };
  const su = steps(W, Math.max(1, Math.round(n * W / 3))), sv = steps(H, Math.max(1, Math.round(n * H / 3)));
  const lift = (s, L) => { const d = Math.min(s, L - s) - gap; return d < 1e-6 ? 0 : d < bev * 0.5 ? 0.72 : 1; };
  G.grid(su.length - 1, sv.length - 1, (i, j) => {
    const u = su[i], v = sv[j], l = Math.min(lift(u, W), lift(v, H));
    const b = bulge * Math.sin(Math.PI * u / W) * Math.sin(Math.PI * v / H);
    const d = dirOf(a0 + (a1 - a0) * u / W, e0 + (e1 - e0) * v / H).multiplyScalar(R - depth * l - b);
    return [[d.x, d.y, d.z], [u / W, v / H], col, 0.45 + 0.55 * l, { pn: [x[0], x[1], W, H] }];
  }, { auto: true, toward: (px, py, pz) => [-px, -py, -pz] });
}

// A profile [[elevation offset in metres, depth inward], ...] turned about the vertical axis at elevation e.
function band(G, R, e, prof, seg, col, x, a0 = 0, a1 = Math.PI * 2) {
  G.grid(seg, prof.length - 1, (i, j) => {
    const [s, d, ao = 1] = prof[j], q = dirOf(a0 + (a1 - a0) * i / seg, e + s / R).multiplyScalar(R - d);
    return [[q.x, q.y, q.z], [i / seg, j / prof.length], col, ao, { pn: x }];
  }, { auto: true, toward: (px, py, pz) => [-px, -py, -pz] });
}

// A fitting turned about the axis through direction `d`, profile [[radius, depth inward from the shell], ...].
function boss(G, R, d, prof, seg, col, x) {
  const t = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize(), b = new THREE.Vector3().crossVectors(d, t);
  G.grid(seg, prof.length - 1, (i, j) => {
    const a = i / seg * Math.PI * 2, [r, h, ao = 1] = prof[j], z = Math.sqrt(Math.max(0, R * R - r * r)) - h;
    const q = d.clone().multiplyScalar(z).addScaledVector(t, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r);
    return [[q.x, q.y, q.z], [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r], col, ao, { pn: x }];
  }, { auto: true, toward: (px, py, pz) => [-px, -py, -pz] });
}

// Kinds carried in pn.y: 0 panel, 1 trim, 2 cove light, 3 seam, 5 door, 6 crown light, 7 accent light.
const K = (seed, kind) => ({ pn: [seed, kind, 1, 1] });

function shell(R, o) {
  const G = new Geo().attr('pn', 4), r = rng(o.seed || 5), big = R > 20, k = big ? 2.6 : 1, seg = o.lite ? 64 : 128, n = (o.lite ? 2 : 4) / k;
  const white = [0.84, 0.845, 0.85], trim = [0.55, 0.57, 0.6], dark = [0.16, 0.17, 0.19], back = R + 0.25 * k;
  G.grid(48, 24, (i, j) => { const d = dirOf(i / 48 * 6.2832, (j / 24 - 0.5) * Math.PI); return [[d.x * back, d.y * back, d.z * back], [-d.x, -d.y, -d.z], [0, 0], dark, 0.6, K(0, 3)]; });
  const cove = 0.2 * k / R;
  const E = big ? [-1.25, -0.95, -0.62, -0.3, 0.02, 0.34, 0.66, 0.98, 1.25] : [-1.2, -0.85, -0.5, -0.27, 0.27, 0.5, 0.85, 1.18];
  const coves = big ? [-0.62, 0.02, 0.66] : [-0.5, 0.5];
  for (let ri = 0; ri < E.length - 1; ri++) {
    const e0 = E[ri], e1 = E[ri + 1], lo = e0 + (coves.includes(e0) ? cove : 0), hi = e1 - (coves.includes(e1) ? cove : 0), mid = (lo + hi) / 2;
    const cnt = big ? Math.max(8, Math.round(2 * Math.PI * Math.cos(mid) * R / 11)) : [8, 16, 24, 12, 24, 16, 8][ri], off = ri % 2 ? 0.5 : 0;
    for (let i = 0; i < cnt; i++) {
      const a0 = (i + off) / cnt * Math.PI * 2, a1 = (i + 1 + off) / cnt * Math.PI * 2, s = r(), g = 0.93 + r() * 0.1, tone = e1 <= -0.5 ? 0.74 : !big && ri !== 3 ? 0.9 : 1;
      panel(G, R, a0, a1, lo, hi, { depth: 0.06 * k, bev: 0.07 * k, gap: 0.01 * k, col: white.map(c => c * g * tone), x: [s, 0], n, bulge: 0.05 * k });
    }
  }
  for (const e of coves) { // a slot of light between two soft lips
    const w = 0.2 * k;
    band(G, R, e, [[-w, 0.04 * k], [-w * 0.7, 0.12 * k], [-w * 0.45, 0.13 * k], [-w * 0.3, 0.0, 0.7]], seg, trim, [0, 1, 1, 1]);
    band(G, R, e, [[w * 0.3, 0.0, 0.7], [w * 0.45, 0.13 * k], [w * 0.7, 0.12 * k], [w, 0.04 * k]], seg, trim, [0, 1, 1, 1]);
    band(G, R, e, [[-w * 0.3, 0.02], [w * 0.3, 0.02]], seg, [1, 1, 1], [e, 2, 1, 1]);
  }
  // the crown overhead: concentric diffusers
  const top = V3(0, 1, 0), cr = R * Math.cos(E.at(-1));
  boss(G, R, top, [[cr + 0.1, 0.03 * k], [cr, 0.2 * k], [cr * 0.94, 0.24 * k], [cr * 0.9, 0.05, 0.6]], seg, trim, [0, 1, 1, 1]);
  boss(G, R, top, [[cr * 0.9, 0.06], [cr * 0.6, 0.0], [cr * 0.3, -0.04], [0.001, -0.05]], seg, [1, 1, 1], [cr, 6, 1, 1]);
  // the well below
  const bot = V3(0, -1, 0), br = R * Math.cos(E[0]);
  boss(G, R, bot, [[br + 0.1, 0.03 * k], [br, 0.16 * k], [br * 0.9, 0.18 * k], [br * 0.86, 0.04, 0.6], [br * 0.5, 0.04, 0.8], [br * 0.45, 0.12 * k], [0.001, 0.14 * k]], seg, trim.map(c => c * 0.7), [0, 1, 1, 1]);
  boss(G, R, bot, [[br * 0.7, 0.06], [br * 0.67, 0.06]], seg, [1, 1, 1], [0, 7, 1, 1]);

  if (!big) {
    const d = dirOf(o.door ?? 2.4, 0.0); // an iris door
    boss(G, R, d, [[2.1, 0.0], [2.0, 0.1], [1.75, 0.24], [1.55, 0.26], [1.45, 0.2], [1.4, 0.12, 0.6]], 64, trim, [0, 1, 1, 1]);
    boss(G, R, d, [[1.66, 0.265], [1.62, 0.265]], 64, [1, 1, 1], [0, 7, 1, 1]);
    boss(G, R, d, [[1.42, 0.13], [1.0, 0.15], [0.5, 0.17], [0.001, 0.18]], 64, [0.7, 0.71, 0.73], [0, 5, 1, 1]);
    for (let i = 0; i < 12; i++) { // handholds under the lower cove
      const a = (i + 0.5) / 12 * 6.2832, e = -0.5 - 0.7 / R, pts = [];
      for (let s = 0; s <= 10; s++) { const u = s / 10, out = 0.06 + 0.14 * smooth(Math.min(1, Math.min(u, 1 - u) * 5)); const q = dirOf(a + (u - 0.5) * 1.2 / (R * Math.cos(e)), e).multiplyScalar(R - out); pts.push([q.x, q.y, q.z]); }
      G.tube(pts, 0.022, 8, [0.6, 0.62, 0.65], { x: K(0, 1) });
    }
  } else {
    for (let i = 0; i < 12; i++) { // great ribs of the assembly hall
      const a = i / 12 * 6.2832, pts = [];
      for (let s = 0; s <= 40; s++) { const q = dirOf(a, -1.25 + 2.5 * s / 40).multiplyScalar(R - 0.3); pts.push([q.x, q.y, q.z]); }
      G.tube(pts, 0.5, 8, trim, { x: K(0, 1) });
    }
  }
  return G.build();
}

const HEAD = UI_GLSL + `
uniform float uOpen, uR, uAlert, uLit, uSelf, uSeal; uniform vec3 uKey, uGlowC, uAcc, uFrom; uniform vec4 uScr[6]; uniform vec4 uScrK[6];
varying vec4 vPn; varying vec2 vQ;
vec3 cEmit; float cRough, cMetal; float cAA;
`;
const COLOR = `
vec3 cd=normalize(vW); float kind=vPn.y; cEmit=vec3(0.); cRough=.42; cMetal=0.; cAA=max(length(fwidth(vW))*.7,.002);
float openD=0.;
if(uOpen>0.){ // the wall clears panel by panel, outward from where it was touched
  float ang=acos(clamp(dot(cd,uFrom),-1.,1.))/3.1416;
  openD=ang*.8+vPn.x*.12+texture2D(uNoise,cd.xy*1.3+cd.z).r*.08-uOpen*1.1+.02;
  if(openD<0.) discard;
}
float grain=texture2D(uNoise,vW.xy*.7+vW.z*.53).b;
vec3 glowC=mix(uGlowC,vec3(1.,.16,.08),uAlert);
float el=asin(clamp(cd.y,-1.,1.)), az=atan(cd.x,-cd.z);
if(kind<.5){
  vec2 m=vQ*vPn.zw, e=min(m,vPn.zw-m); float ed=min(e.x,e.y), s=uR>20.?2.6:1.; uAA=cAA;
  // a fine engraved border, and a quiet field of perforations low on some panels
  diffuseColor.rgb*=1.-ln(ed-.18*s,.004*s)*.18;
  if(vPn.x>.55&&vPn.w<4.*s){ vec2 g=m-vPn.zw*.5; vec2 cell=fract(g/(.07*s))-.5; float inb=step(abs(g.x),vPn.z*.3)*step(abs(g.y),vPn.w*.22);
    float dots=mix(1.-smoothstep(.18,.28,length(cell)),.15,smoothstep(.01,.04,cAA/s)); diffuseColor.rgb*=1.-dots*inb*.5; }
  cRough=.32+.08*grain;
  // the shell itself glows faintly, brightest overhead
  cEmit=glowC*uLit*(.03+.16*smoothstep(-.6,1.2,el))*uSelf;
  if(uR<20.){ // a ribbon of readouts circling the cabin
    vec2 q=vec2(az*uR*cos(.385),(el+.385)*uR); float sec=floor(q.x/6.); vec2 l=vec2(mod(q.x,6.)-3.,q.y);
    if(abs(l.y)<.5&&ed>.25){ float h=uh1(sec+3.);
      float line=ln(l.y+.42,.006)*.5+ln(l.y-.42,.006)*.2;
      float tk=ln((fract(q.x*2.)-.5)*.5,.006)*step(abs(l.y+.36),.05)*.5;
      float body=h<.4?glyphs(l-vec2(-1.2,0.),vec2(1.2,.22),3.,sec,uTime):h<.75?wave(l,vec2(2.4,.26),sec,uTime*.5,.008):bars(l,vec2(2.4,.24),40.,sec,uTime*.5);
      vec3 ink=mix(uAcc,vec3(1.,.3,.2),uAlert);
      cEmit+=ink*(line+tk+body*.7)*.55*uSelf; diffuseColor.rgb*=1.-.25*(line+body); }
  }
  // displays living in the skin of the wall
  for(int i=0;i<6;i++){
    vec4 S=uScr[i]; if(S.w<=0.) continue;
    float f=dot(cd,S.xyz); if(f<.8) continue;
    vec3 rt=normalize(cross(S.xyz,vec3(0.,1.,0.))), up=cross(rt,S.xyz);
    vec2 q=vec2(dot(cd,rt),dot(cd,up))/f*uR; vec2 sz=vec2(S.w,uScrK[i].x);
    if(abs(q.x)>sz.x*.5+.6||abs(q.y)>sz.y*.5+.6) continue;
    uAA=cAA;
    float grow=uScrK[i].w; vec2 gq=q/max(grow,.01);
    vec3 ui3=ui(gq,sz,uScrK[i].y,uScrK[i].z,uTime);
    float halo=exp(-max(sdBox(q,sz*.5*grow,.2),0.)*5.);
    vec3 ink=mix(uAcc,vec3(1.,.3,.2),uAlert*.8), acc=mix(vec3(1.,.62,.3),vec3(1.,.9,.8),uAlert);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.03,.05),ui3.z*.94);
    cRough=mix(cRough,.15,ui3.z);
    cEmit=cEmit*(1.-ui3.z)+(ink*ui3.x+acc*ui3.y)*1.5+ink*(ui3.z*(.05+.05*(q.y/sz.y+.5))+halo*(1.-ui3.z)*.12);
  }
} else if(kind<1.5){ cRough=.28+.08*grain; cMetal=.6; }
else if(kind<2.5){ float sg=smoothstep(.0,.01,abs(fract(az/6.2832*12.)-.5)-.01); float run=.8+.2*sin(az*2.-uTime*.5);
  cEmit=glowC*uLit*3.*sg*run*(vPn.x<0.?.6:1.); diffuseColor.rgb*=.2; }
else if(kind<3.5){ cRough=.8; }
else if(kind<5.5){ vec2 q=vQ-.5; float r=length(q), a=atan(q.y,q.x); uAA=cAA;
  float bl=fract(a/6.2832*8.+r*.5); float sm=ln((bl-.5)*r*.78,.008)*step(.25,r);
  diffuseColor.rgb*=(1.-sm*.6)*(.9+.1*step(.5,fract(floor(a/6.2832*8.+r*.5)*.5)));
  diffuseColor.rgb*=1.-ln(r-1.2,.01)*.5; cMetal=.4; cRough=.35;
  cEmit+=mix(uAcc,vec3(1.,.2,.1),uAlert)*(ln(r-.25,.02)+fl(r-.08)*.6)*2.; }
else if(kind<6.5){ float r=length(vQ-.5)/vPn.x; float rings=smoothstep(.03,.08,abs(fract(r*4.)-.5)); float spokes=smoothstep(.0,.03,abs(fract(atan(vQ.y-.5,vQ.x-.5)/6.2832*12.)-.5)-.0);
  cEmit=glowC*uLit*(2.6-1.2*r)*mix(.25,1.,rings)*mix(.5,1.,spokes); diffuseColor.rgb*=.2; }
else { cEmit=mix(uAcc,vec3(1.,.2,.1),uAlert)*uLit*1.8; diffuseColor.rgb*=.2; }
if(uOpen>0.) cEmit+=vec3(.5,.75,1.)*(1.-smoothstep(0.,.05,openD))*4.;
`;
// Light falls from the crown and dies away below, whatever else lights the room.
const LIGHT = `
{ float hgt=cd.y*.5+.5; float fall=mix(.3,1.2,smoothstep(.15,.95,hgt));
  float side=.8+.2*dot(cd,uKey);
  reflectedLight.indirectDiffuse*=fall*side; reflectedLight.directDiffuse*=mix(.4,1.,smoothstep(.2,.8,hgt));
  reflectedLight.indirectSpecular*=fall;
  // spill from the coves onto the panels beside them
  float sp=uR>20.?min(min(abs(el+.62),abs(el-.02)),abs(el-.66)):abs(abs(el)-.5);
  if(kind<1.5) reflectedLight.indirectDiffuse+=diffuseColor.rgb*glowC*uLit*exp(-sp*uR/(uR>20.?3.:1.2))*.4;
  if(uSeal>0.&&vW.z<-3.05){ vec3 sl=vec3(.42,.55,.8); reflectedLight.indirectDiffuse*=sl; reflectedLight.directDiffuse*=sl; reflectedLight.indirectSpecular*=sl; cEmit*=vec3(.8,.9,1.1); }
  totalEmissiveRadiance=cEmit; }
`;

export function cabin(v, e) {
  const R = e.r, big = R > 20, lite = v.lite, g = new THREE.Group(); v.root.add(g);
  const dim = !!e.dim, ch = v.g.beat.ch?.n || 20;
  const scr = [], scrK = [];
  const add = (az, el, w, h, kind, seed) => { const d = dirOf(az, el); scr.push(new THREE.Vector4(d.x, d.y, d.z, w)); scrK.push(new THREE.Vector4(h, kind, seed, 1)); };
  if (!big) {
    // screens sit where the conversation cameras look, behind the speakers
    const at = (n, w, h, kind) => [n * Math.PI / 6, 0.02, w, h, kind]; // centred on the broad panels of the middle band
    const set = e.glass ? [at(0, 5, 3.2, 4), at(-2, 4.6, 3, 1), at(2, 4.6, 3, 3), at(-4, 4.4, 3, 2), at(6, 4.6, 3, 5)] : ch === 21 ? [at(0, 5, 3.2, 4), at(-2, 4.6, 3, 1), at(2, 4.6, 3, 3), at(-4, 2.6, 3.4, 0)] : dim ? [at(0, 5, 3.2, 1), at(2, 4.6, 3, 3), at(-3, 4.6, 3, 2), at(6, 4.6, 3, 5)]
      : [at(3, 5, 3.2, 1), at(-3, 5, 3.2, 4), at(0, 5, 3.2, 2), at(-5, 4.4, 3, 3), at(6, 4.6, 3, 5), at(-1, 2.6, 3.4, 0)];
    set.forEach((s, i) => add(...s, i * 3.7 + ch));
  }
  if (big) for (let i = 0; i < 6; i++) add(i * 1.047 + 0.26, 0.18, 16, 9, [1, 4, 2][i % 3], i * 5.1);
  while (scr.length < 6) { scr.push(new THREE.Vector4()); scrK.push(new THREE.Vector4(1, 0, 0, 1)); }
  const warm = dim;
  const u = {
    uOpen: { value: e.open ? 1 : 0 }, uR: { value: R }, uAlert: { value: 0 }, uLit: { value: dim ? 0.4 : big ? 0.8 : 1 }, uSelf: { value: big ? 0.5 : 1 }, uSeal: { value: e.glass ? 1 : 0 },
    uKey: { value: V3(0.5, 0.6, 0.4).normalize() }, uGlowC: { value: new THREE.Color(...(warm ? [1, 0.75, 0.45] : [0.92, 0.96, 1])) },
    uAcc: { value: new THREE.Color(...(dim ? [0.75, 0.5, 1] : [0.3, 0.65, 1])) }, uFrom: { value: V3(0, 0.4, -1).normalize() }, uScr: { value: scr }, uScrK: { value: scrK },
  };
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0, color: dim ? 0x8a8478 : 0xffffff }), 'rooms_cabin', {
    uniforms: u, vhead: '\nattribute vec4 pn; varying vec4 vPn; varying vec2 vQ;', vbegin: 'vPn=pn; vQ=uv;', fhead: HEAD, color: COLOR,
    rough: 'roughnessFactor=cRough;', metal: 'metalnessFactor=cMetal;', light: LIGHT,
  });
  const m = own(shell(R, { lite, seed: 5, door: Math.PI * 5 / 6 }), mat, g); m.receiveShadow = true;
  v.sc.hooks.cabin = { g, u };

  if (e.glass) { // the clear bulkhead Beihai sealed himself behind
    const rr = Math.sqrt(R * R - 9);
    const glass = own(new THREE.CircleGeometry(rr, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, uC: { value: new THREE.Color(0.5, 0.7, 1) }, uR: { value: rr } },
      vertexShader: 'varying vec3 vP; varying vec3 vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vV=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position; gl_Position=projectionMatrix*mv; }',
      fragmentShader: UI_GLSL + `uniform float uTime,uR; uniform sampler2D tNoise; uniform vec3 uC; varying vec3 vP; varying vec3 vV;
        void main(){ vec2 p=vP.xy; float r=length(p); vec3 V=normalize(vV); float f=.04+.96*pow(1.-abs(V.z),5.); uAA=max(fwidth(p.x),.002);
          vec2 hx=p/1.6; vec2 s=vec2(1.,1.732); vec4 c=floor(vec4(hx,hx-vec2(.5,1.))/s.xyxy)+.5; vec4 h=vec4(hx-c.xy*s,hx-(c.zw+.5)*s); vec4 q=dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,c.xy):vec4(h.zw,c.zw+9.);
          vec2 a=abs(q.xy); float hd=max(dot(a,s*.5),a.x)-.5; float cell=uh(q.zw);
          float edge=smoothstep(uR*.45,uR,r); float pulse=exp(-abs(fract(r*.08-uTime*.15)-.5)*18.);
          float lat=ln(hd*1.6,.008)*(.1+edge*.8+pulse*.4)+step(.9,cell)*.06*(.5+.5*sin(uTime+cell*90.));
          float sheen=(1.-smoothstep(0.,.3,abs(fract((p.x+p.y)*.05+V.x*.4)-.5)))*.03+texture2D(tNoise,p*.15).r*.02;
          float rim=exp(-(uR-r)*2.5)*1.2+ln(r-uR+.5,.02)*.6+ticks(p,uR-.8,180.,.12,.015)*.5;
          vec2 lp=p-vec2(2.6,.4); vec3 L=ui(lp,vec2(1.3,.85),4.,3.,uTime);
          vec3 col=uC*(lat+sheen*1.5+f*.5+rim+.025)+vec3(1.,.35,.25)*(L.x+L.y)*1.2;
          gl_FragColor=vec4(col,1.); }` }), v.root, 8);
    glass.position.z = -3;
    const G = new Geo().attr('pn', 4);
    const fr = new THREE.TorusGeometry(rr - 0.1, 0.12, 10, 128); G.add(fr, xf(0, 0, -3), [0.5, 0.52, 0.55], 1, K(0, 1));
    G.add(new THREE.TorusGeometry(rr - 0.24, 0.025, 6, 128), xf(0, 0, -3), [1, 1, 1], 1, K(0, 7));
    own(G.build(), mat, g).userData.ownMat = false;
  }

  let flood = null, t0 = 0;
  return (dt, T) => {
    const fx = v.g.fx; t0 += dt;
    if (fx.has('dissolve')) u.uOpen.value = Math.min(1, u.uOpen.value + dt * 0.35);
    g.visible = u.uOpen.value < 1;
    scrK.forEach((s, i) => { s.w = v.g.mode === 'eva' ? Math.max(0.02, smooth(Math.min(1, Math.max(0, t0 * 1.2 - i * 0.4)))) : 1; });
    if (fx.has('alert') || fx.has('alarm')) u.uAlert.value = 0.65 + 0.35 * Math.sin(T * 4) * Math.max(0.2, v.opts.flash);
    if (fx.has('flood')) {
      if (!flood) {
        flood = own(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=vP.xz; float n=texture2D(tNoise,p*.12+uTime*.04).r, n2=texture2D(tNoise,p*.3-uTime*.06).g;
          float c=pow(1.-abs(n*2.-1.),6.)+pow(1.-abs(n2*2.-1.),8.)*.6; float f=1.-abs(dot(normalize(vN),normalize(vV)));
          gl_FragColor=vec4(uC*(.18+c*.5+f*f*.6)*uA,1.); }`, cu(0x40a0ff, 0.9)), v.root, 8);
        flood.userData.y = -R;
      }
      flood.userData.y = Math.min(R * 0.3, flood.userData.y + dt * 2); const y = flood.userData.y; flood.position.y = y; flood.scale.setScalar(Math.sqrt(Math.max(0.01, 1 - (y / R) ** 2)));
    }
  };
}
