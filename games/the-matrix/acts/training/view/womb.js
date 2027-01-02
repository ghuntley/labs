// Draws Neo inside the pod: the poses solved in ../womb.js, the film of gel on his skin, the gel
// itself, the membrane over it, and the cables, strands and drips that hang off him.
import { THREE, TX } from './kit.js';
import { surface, FILM } from './pbr.js';
import { BODY, rig, poseAt, solve, GEL, POD, podHalf, podRim, podT } from '../womb.js';

// ---------------------------------------------------------------- the body
// Takes over one figure's skeleton while `state()` returns a performance.
export function puppet(S, actor, state) {
  const f = S.V.figs?.get(actor); if (!f) return null;
  const { fig, an } = f;
  if (!an || !BODY.every(n => fig.bones?.[n])) return null;
  const rest = n => fig.rest?.[n] || fig.bones[n].position;
  const eye = fig.rest?.eyeL;
  const marks = eye && eye.z > 0 ? { eye: [0, eye.y, eye.z], mouth: [0, eye.y - 0.077, eye.z + 0.034], chin: [0, eye.y - 0.127, eye.z + 0.027], nose: [0, eye.y - 0.039, eye.z + 0.052], crown: [0, eye.y + 0.11, eye.z - 0.081], plug: [0, eye.y - 0.044, eye.z - 0.169] } : {};
  const R = rig(BODY.map(n => rest(n).toArray()), marks);
  const P = { fig, actor, rig: R, S: null, pose: null };
  const apply = () => {
    const st = state(); P.S = null;
    if (!st) return;
    const p = P.pose = poseAt(st, S.g.time, R), K = P.S = solve(p, R);
    for (let i = 0; i < BODY.length; i++) fig.bones[BODY[i]].quaternion.fromArray(K.local[i]);
    const o = fig.root.position;
    fig.bones.hips.position.set(K.p[0][0] - o.x, K.p[0][1] - o.y, K.p[0][2] - o.z);
    if (!actor.speaking) fig.setMouth?.(p.mouth, p.mouth > 0.05 ? 'A' : 'sil');
  };
  // Pose between the animator and the figure, so the figure's helper bones follow.
  const up = an.update;
  an.update = (dt, a, ctx) => { up.call(an, dt, a, ctx); apply(); };
  apply(); fig.update?.(0, { camera: S.R.camera });
  fig.root.updateMatrixWorld(true);
  return P;
}

// ---------------------------------------------------------------- shared shading
// Tileable wet detail: rg slope of beads and rivulets, b rivulets, a beads.
const wetTex = () => TX.once('wet', () => {
  const N = 256, H = new Float32Array(N * N), Rv = new Float32Array(N * N), Bd = new Float32Array(N * N), r = TX.rng(77);
  const blob = (F, cx, cy, rx, ry, k) => {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
      const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2; if (d >= 1) continue;
      const o = ((j + N) % N) * N + ((i + N) % N), v = Math.sqrt(1 - d) * k; if (v > F[o]) F[o] = v;
    }
  };
  for (let i = 0; i < 260; i++) { const s = 1.2 + r() ** 3 * 4; blob(Bd, r() * N, r() * N, s, s * 1.25, 0.5 + r() * 0.5); }
  for (let i = 0; i < 22; i++) {
    let x = r() * N; const y0 = r() * N, L = 60 + r() * 180, w = 1.5 + r() * 3, ph = r() * 6;
    for (let s = 0; s < L; s++) { x += Math.sin(s * 0.07 + ph) * 0.35; const u = s / L; blob(Rv, x, y0 + s, w * (0.5 + u * 0.7), w, 0.4 + 0.6 * Math.sin(u * Math.PI) ** 0.5); }
  }
  for (let i = 0; i < N * N; i++) H[i] = Math.max(Rv[i] * 0.8, Bd[i]);
  const out = new Uint8Array(N * N * 4), at = (i, j) => H[((j + N) % N) * N + ((i + N) % N)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i;
    out[o * 4] = 128 + Math.max(-127, Math.min(127, (at(i + 1, j) - at(i - 1, j)) * 300));
    out[o * 4 + 1] = 128 + Math.max(-127, Math.min(127, (at(i, j + 1) - at(i, j - 1)) * 300));
    out[o * 4 + 2] = Rv[o] * 255; out[o * 4 + 3] = Bd[o] * 255;
  }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
});

// Uniforms every wet surface in the pod shares. Colours are in exposed units; wGain undoes exposure.
export function wetGlobals() {
  return { wT: { value: 0 }, wGain: { value: 0.35 }, wTex: { value: TX.noise4() }, wWet: { value: wetTex() }, wLevel: { value: GEL }, wUnder: { value: 0 },
    wKey: { value: new THREE.Vector3(0.35, 0.85, 0.4).normalize() }, wGel: { value: new THREE.Color(1.0, 0.05, 0.1) }, wCold: { value: new THREE.Color(0.45, 0.85, 0.9) } };
}
const PARS = /* glsl */`
uniform float wT, wGain, wLevel, wUnder; uniform sampler2D wTex, wWet; uniform vec3 wKey, wGel, wCold;
// What a wet surface in the alcove mirrors: a cold softbox overhead, the ring lamps behind, the gel below.
vec3 wEnv(vec3 r, float soft){
  vec3 c=wCold*.02*(.5+.5*r.y);
  vec3 kx=normalize(cross(wKey,vec3(0.,0.,1.))), ky=cross(kx,wKey);
  float k=dot(r,wKey); vec2 kq=abs(vec2(dot(r,kx),dot(r,ky)));
  float box=(1.-smoothstep(.2-soft,.3+soft,kq.x))*(1.-smoothstep(.1-soft*.5,.18+soft,kq.y))*step(0.,k);
  c+=mix(wCold,vec3(1.),.35)*(box*4.+pow(max(k,0.),10.)*.25);
  // a long strip to the other side
  vec3 s2=normalize(vec3(-.85,.4,.3)); float st=abs(dot(r,normalize(cross(s2,vec3(0.,0.,1.)))));
  c+=wCold*(1.-smoothstep(.02,.1+soft,st))*smoothstep(.5,.8,dot(r,s2))*1.5;
  // ring lamps
  for(int i=0;i<2;i++){ vec3 l=normalize(vec3(i==0?.7:-.7,.3,-.65)); float d=dot(r,l); c+=vec3(.8,.95,1.)*(smoothstep(.95-soft*.3,.975,d)*(1.-smoothstep(.985,.995,d)*.6))*2.; }
  c+=wGel*smoothstep(-.2,-.9,r.y)*.12;
  return c;
}
// The same surroundings in soft lobes, for skin: hard edges would show every facet of the mesh.
vec3 wSoft(vec3 r){
  float k=max(dot(r,wKey),0.);
  vec3 c=mix(wCold,vec3(1.),.3)*(pow(k,24.)*2.2+pow(k,5.)*.18);
  float s=max(dot(r,normalize(vec3(-.85,.4,.3))),0.);
  c+=wCold*(pow(s,30.)*1.1+pow(s,6.)*.08);
  float l=max(max(dot(r,normalize(vec3(.7,.3,-.65))),dot(r,normalize(vec3(-.7,.3,-.65)))),0.);
  c+=vec3(.8,.95,1.)*pow(l,40.)*1.2;
  return c+wCold*.02*(.5+.5*r.y);
}
vec3 wToWorld(vec3 n){ return normalize((vec4(n,0.)*viewMatrix).xyz); }
vec3 wMurk(vec3 c, float d){ return mix(c*mix(vec3(1.),vec3(1.,.6,.45),wUnder), vec3(.3,.07,.03)*wGain, wUnder*(1.-exp(-max(d-.2,0.)*2.6))); }
`;
// ---------------------------------------------------------------- gel on the skin
// Lays a film of gel over a figure's own materials. It hooks in only at three.js's standard points,
// so a material it does not recognise is simply left alone.
export function coat(fig, G) {
  const u = { ...G, wCoat: { value: new THREE.Vector4(1, 1, 1, 0) }, wEye: { value: new THREE.Vector3(0, 1.75, 0.1) } };
  const done = new Set(), eye = fig.bones?.eyeL;
  fig.root.traverse(o => {
    const m = o.material;
    // Where the eyes sit in the mesh's own bind space.
    const ei = eye && o.skeleton ? o.skeleton.bones.indexOf(eye) : -1;
    if (ei >= 0 && !done.size) u.wEye.value.setFromMatrixPosition(new THREE.Matrix4().copy(o.skeleton.boneInverses[ei]).invert()); if (!o.isSkinnedMesh || !m || Array.isArray(m) || done.has(m) || !m.isMeshStandardMaterial || m.transparent) return;
    if (/eye|mouth|lash|hair|lens|glass/i.test(o.name + ' ' + (m.userData.kind || ''))) return;
    done.add(m);
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      const f = sh.fragmentShader, v = sh.vertexShader;
      if (!f.includes('#include <emissivemap_fragment>') || !f.includes('#include <opaque_fragment>') || !v.includes('#include <project_vertex>')) return;
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vWR; varying vec3 vWN; varying vec3 vWP;\n' + v.replace('#include <project_vertex>', `#include <project_vertex>
vWR=position; vWN=normal; vWP=cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz;`);
      sh.fragmentShader = PARS + 'uniform vec4 wCoat; uniform vec3 wEye; varying vec3 vWR; varying vec3 vWN; varying vec3 vWP;\n' + f
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 wN; vec3 wG; float wGloss, wLow;
{ vec3 an=abs(normalize(vWN)); vec3 tw=an*an*an; tw/=tw.x+tw.y+tw.z;
  vec3 q=vWR;
  vec4 n1=texture2D(wTex,q.zy*1.3)*tw.x+texture2D(wTex,q.xz*1.3)*tw.y+texture2D(wTex,q.xy*1.3)*tw.z;
  vec4 n2=texture2D(wTex,q.zy*3.1+.4)*tw.x+texture2D(wTex,q.xz*3.1+.4)*tw.y+texture2D(wTex,q.xy*3.1+.4)*tw.z;
  vec2 fl=vec2(0.,wT*.04);
  vec4 r1=texture2D(wWet,q.zy*vec2(2.2,1.3)+fl)*tw.x+texture2D(wWet,q.xz*2.2)*tw.y+texture2D(wWet,q.xy*vec2(2.2,1.3)+fl)*tw.z;
  vec4 b1=texture2D(wWet,q.zy*3.3+.3)*tw.x+texture2D(wWet,q.xz*3.3+.3)*tw.y+texture2D(wWet,q.xy*3.3+.3)*tw.z;
  float h=vWP.y-wLevel;
  float head=smoothstep(wEye.y-.2,wEye.y-.12,q.y);
  wG=wToWorld(normalize(mix(nonPerturbedNormal,normal,.3*(1.-head))));
  float front=smoothstep(wEye.z-.07,wEye.z-.02,q.z);
  float face=head*front*(1.-smoothstep(.03,.08,q.y-wEye.y));
  float arm=smoothstep(.38,.62,abs(q.x));
  // gel clings low on the body, on the forearms and in runs down the chest and chin
  wLow=1.-smoothstep(-.02,.14,h+(n1.r-.5)*.12);
  float chin=head*(1.-smoothstep(-.17,-.1,q.y-wEye.y))*front;
  float run=smoothstep(.2,.8,r1.b)*smoothstep(.35,.65,n1.a)*(1.-head*.8);
  float stain=clamp(wLow*.9+arm*.5*wCoat.y*(.4+n1.r)+chin*.35*wCoat.y*(.5+n1.r)+run*.4*wCoat.y,0.,1.)*wCoat.x;
  vec3 alb=diffuseColor.rgb;
  // pallid, bloodless skin
  float l=dot(alb,vec3(.3,.59,.11));
  alb=mix(alb,vec3(l)*vec3(.9,1.,1.02),.6*wCoat.x)*mix(1.,.72,wCoat.x);
  diffuseColor.rgb=mix(alb,alb*vec3(.85,.12,.2),stain*.75);
  roughnessFactor=mix(roughnessFactor,mix(.3,.4,head),wCoat.x);
  // relief of the film, from the slopes stored in the texture
  vec2 sl=(r1.rg-.5)*(.7-.65*head)+(b1.rg-.5)*(.45-.3*head)+(n2.ra-.5)*.2*(1.-head);
  vec3 tx=normalize(cross(wG,vec3(.1,.2,1.))), ty=cross(wG,tx);
  wN=normalize(wG-(tx*sl.x+ty*sl.y)*.5);
  wGloss=wCoat.z*(.6+.4*smoothstep(.2,.8,n1.r+run*.5))*(1.-face*.3);
  wLow*=wCoat.x;
}`)
        .replace('#include <opaque_fragment>', `{ vec3 v=normalize(cameraPosition-vWP); float nv=max(dot(wN,v),0.);
  float h=max(vWP.y-wLevel,0.);
  // shape the body: cold from above, shadow beneath, magenta thrown up by the gel
  float kd=dot(wG,wKey);
  outgoingLight*=mix(1.,mix(.35,1.1,smoothstep(-.4,.8,kd)),wCoat.x*(1.-wUnder));
  float up=clamp(.1-wG.y,0.,1.)*exp(-h*7.);
  outgoingLight+=wGel*(up*.12+wLow*.05)*wGain*wCoat.x;
  float fr=.04+.96*pow(1.-nv,5.);
  vec3 rv=reflect(-v,wN); vec3 e=wSoft(rv);
  // a second, tighter glint that rides with the camera keeps the wetness readable from any side
  vec3 cl=normalize(v+vec3(.25,.9,0.));
  float glint=pow(max(dot(rv,cl),0.),40.)*.9+pow(max(dot(rv,cl),0.),8.)*.05;
  outgoingLight+=(e*(fr*1.4+.3)+wCold*glint)*wGloss*wGain*(1.-wUnder)*smoothstep(-.7,.1,kd+fr);
  outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.2,.4,.4)+wGel*.3*wGain,wCoat.w);
  outgoingLight=wMurk(outgoingLight,length(cameraPosition-vWP)); }
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = function () { return key.call(this) + '|tr-coat7'; };
    m.needsUpdate = true;
  });
  return u.wCoat.value;
}

// ---------------------------------------------------------------- frame and hoses
const VERT = {
  vpars: 'uniform float wT; varying vec3 vW; varying float vSeed;\n',
  vert: `vSeed=.37; vec4 fW=vec4(transformed,1.);
#ifdef USE_INSTANCING
vSeed=fract(sin(dot(floor(instanceMatrix[3].xyz*4.),vec3(12.9898,78.233,37.719)))*43758.5453); fW=instanceMatrix*fW;
#endif
vW=(modelMatrix*fW).xyz;`,
};
const FPARS = PARS + 'uniform vec4 wK; varying vec3 vW; varying float vSeed;\n';
const MURK = 'outgoingLight=wMurk(outgoingLight,length(cameraPosition-vW));';
let detail = 2;
export const setDetail = d => { detail = d; };

// Wet chitin, iron and corrugated hose. `ribs` is corrugations per metre along the hose's v.
export function hide(G, key, { kind = 'chitin', color, rough = 0.35, metal = 0, tile = 1, bump = 1, ribs = 0, gloss = 0.3, glow = 1, pom, fine = false, side = THREE.FrontSide }) {
  const u = { ...G, wK: { value: new THREE.Vector4(glow, gloss, 0, 0) } };
  return surface(ribs ? 'hose' : kind, { name: key, color, rough, metal, tile: ribs ? +(8 / ribs).toFixed(4) : tile, bump, side, detail, pom, fine,
    finish: { imperfect: 0.6, weather: 0.5, wear: metal ? 0.7 : 0.3 }, hook: {
    key: 'podhide', uniforms: u, ...VERT, pars: FPARS,
    surf: `{ vec4 fN=texture2D(wTex,pbP.xy*.23+pbP.z*.17); diffuseColor.rgb*=.7+.6*fN.r; roughnessFactor=clamp(roughnessFactor+(fN.a-.5)*.2,.06,1.); }`,
    emit: `{ vec3 n=wToWorld(normal), v=normalize(cameraPosition-vW); float fr=1.-max(dot(n,v),0.), sm=1.-roughnessFactor;
      // magenta spill around Neo's pod, and a cold sheen everywhere
      vec3 d=vW-vec3(0.,wLevel,-.1); float near=exp(-dot(d*vec3(1.,1.3,.6),d*vec3(1.,1.3,.6))*1.1);
      totalEmissiveRadiance+=wGel*near*(.25+.75*clamp(-n.y+.5,0.,1.))*.16*wK.x*wGain;
      totalEmissiveRadiance+=(wEnv(reflect(-v,n),.15)*(.02+pow(fr,4.)*.35)+wCold*pow(fr,3.)*clamp(n.y+.6,0.,1.)*.05)*wK.y*wGain*(.4+sm); }`,
    out: MURK,
  } });
}

// The translucent hull and cover of a pod, lit from inside.
export function hullMat(G, key, { k = 1, opacity = 0.8, side = THREE.FrontSide, clear = 0 } = {}) {
  const tr = opacity < 1;
  const u = { ...G, wK: { value: new THREE.Vector4(k, clear, 0, 0) } };
  return surface('membrane', { name: 'hull-' + key, color: 0x3a0c16, rough: 0.18, tile: 1.4, bump: 0.8, detail, ao: 0, finish: { sss: 0.8, thin: 1, weather: 0, wear: 0 }, through: 0xff6040, gain: 2, cut: false, transparent: tr, opacity, depthWrite: !tr, side, hook: {
    key: 'podhull', uniforms: u, ...VERT, pars: FPARS + 'vec4 fN, fM; float vein;\n',
    surf: `vec2 fq=vec2(pbP.z*.8+pbP.x*.3,pbP.y*1.2+pbP.x*.9)+vSeed*5.;
      fN=texture2D(wTex,fq*.7); fM=texture2D(wTex,fq*2.1+fN.ra*.12);
      vein=max(fN.b*.8,fM.b*.4);`,
    emit: `{ vec3 n=wToWorld(normal), v=normalize(cameraPosition-vW); float nv=abs(dot(n,v)), fr=1.-nv;
      vec3 dc=(pbP-vec3(0.,.5,-.15))*vec3(1.3,1.5,.75); float body=exp(-dot(dc,dc)*1.6);
      float cloud=smoothstep(.15,.9,fN.r*.7+fM.g*.4);
      float pulse=(.9+.1*sin(wT*1.7+vSeed*40.))*(.7+.6*vSeed);
      vec3 g=mix(wGel*vec3(.5,.3,.5),wGel*vec3(1.,1.6,1.1),cloud)*(.12+body)*(.45+cloud*.8)*(1.-vein*.5)*pulse*wK.x;
      totalEmissiveRadiance+=g*(.3+.7*nv)*wGain+wEnv(reflect(-v,n),.05)*(.03+pow(fr,4.)*.6)*.6*wGain;
      diffuseColor.a=clamp(diffuseColor.a*(.7+.5*cloud)+fr*fr*.5+vein*.2-wK.y*nv*.3,0.,1.); }`,
    // light passing through the thin wall from behind
    light: 'reflectedLight.directDiffuse+=reflectedLight.indirectDiffuse*.5*wGel;',
  } });
}

// A body seen dimly through gel.
export function sleeperMat(G) {
  return surface('flesh', { name: 'sleeper', color: 0x6a4a48, rough: 0.35, tile: 0.5, detail, ao: 0, finish: { sss: 0.7, thin: 0, weather: 0, wear: 0 }, through: 0xff7050, gain: 1.4, hook: { key: 'sleeper', uniforms: G, ...VERT, pars: PARS + 'varying vec3 vW; varying float vSeed;\n',
    emit: `{ float top=clamp(normalize(pbO).y*.5+.5,0.,1.); totalEmissiveRadiance+=mix(wGel*.4,vec3(.6,.24,.2),top*top)*wGain*(.7+.5*vSeed); }` } });
}

// ---------------------------------------------------------------- the gel
// Grid over the pod's opening. aE runs -1..1 across and 0..1 along.
function sheet(nu, nv, inset = 1, t0 = 0, t1 = 1) {
  const P = [], E = [], I = [], U = [];
  for (let j = 0; j <= nv; j++) {
    const t = t0 + (t1 - t0) * j / nv, w = podHalf(t) * inset;
    for (let i = 0; i <= nu; i++) { const e = i / nu * 2 - 1; P.push(e * w, 0, POD.z0 + t * POD.len); E.push(e, t, podRim(t)); U.push(e * w, POD.z0 + t * POD.len); }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2.5);
  return g;
}
// A translucent standard material. `h.surf` sets pbCover, the colour and pbGlow (light from within, in
// exposed units), and may set pbW, a world-space normal to shade with.
function film(S, kind, o, h) {
  const m = S.keep(surface(kind, { ...FILM.params, detail, ao: 0, ...o, hook: { key: 'film-' + h.key, uniforms: h.uniforms, vpars: h.vpars, vert: h.vert,
    pars: PARS + FILM.pars + 'vec3 pbGlow=vec3(0.); vec3 pbW=vec3(0.,1.,0.);\n' + (h.pars || ''), surf: h.surf,
    normal: h.world ? 'normal=normalize(mat3(viewMatrix)*pbW);' : '', emit: 'totalEmissiveRadiance+=pbGlow*wGain;', post: FILM.post, fog: FILM.fog } }));
  m.userData.atmosphere = false;
  return m;
}
const SLOPE = q => `(texture2D(normalMap,${q}).xy*2.-1.)`;

const NRIP = 8, NBODY = 4;

export function gel(S, G, tier) {
  const geo = S.keep(sheet(tier < 2 ? 16 : 32, tier < 2 ? 32 : 64, 0.985));
  const u = { ...G, gAmp: { value: 0.01 }, gDrain: { value: 0 }, gRip: { value: Array.from({ length: NRIP }, () => new THREE.Vector4(0, 0, -9, 0)) },
    gBody: { value: Array.from({ length: NBODY }, () => new THREE.Vector4(0, 0, 0.1, 0)) } };
  const WAVE = `uniform float gAmp, gDrain; uniform vec4 gRip[${NRIP}]; uniform vec4 gBody[${NBODY}];
float gH(vec2 p){
  float h=(sin(p.x*9.+wT*1.7+sin(p.y*5.))+sin(p.y*7.-wT*1.3)+.5*sin((p.x+p.y)*17.+wT*2.3))*gAmp;
  for(int i=0;i<${NRIP};i++){ vec4 r=gRip[i]; float a=wT-r.z; if(a<0.||a>3.) continue; float d=length(p-r.xy)-a*.4;
    h+=sin(d*40.)*exp(-d*d*50.-a*1.5)*r.w*.006; }
  for(int i=0;i<${NBODY};i++){ vec4 b=gBody[i]; float d=max(length(p-b.xy)-b.z,0.); h+=(exp(-d*30.)*.012+sin(d*45.-wT*5.)*exp(-d*8.)*.002)*b.w; }
  vec2 c=p-vec2(0.,-.6); h-=gDrain*.25*exp(-dot(c,c)*6.);
  return h; }
`;
  const m = film(S, 'ripple', { name: 'gel', depthWrite: true, color: 0x4a0a18, rough: 0.12, tile: 1.2, finish: { sss: 0.6, thin: 0 } }, { key: 'gel', uniforms: u, world: true,
    vpars: `uniform float wT, wLevel; attribute vec3 aE; varying vec3 vE; varying vec3 vW;\n${WAVE}`,
    vert: 'vE=aE; transformed.xz*=1.-gDrain*.5; transformed.y=wLevel+gH(position.xz)*(1.-aE.x*aE.x*.8)+.02*pow(abs(aE.x),6.); vW=transformed;',
    pars: `${WAVE}varying vec3 vE; varying vec3 vW;`,
    surf: `{ vec2 p=vW.xz; float e=.015;
  float h0=gH(p); vec2 sl=vec2(gH(p+vec2(e,0.))-h0,gH(p+vec2(0.,e))-h0)/e;
  vec4 n1=texture2D(wTex,p*.7+vec2(wT*.01,wT*.015)), n2=texture2D(wTex,p*1.9-vec2(wT*.02,-wT*.01)+n1.ra*.2);
  sl+=(${SLOPE('p*.8+vec2(-wT*.01,wT*.012)')}+${SLOPE('p*1.3+vec2(wT*.02,-wT*.015)')})*.1;
  vec3 n=pbW=normalize(vec3(-sl.x,1.,-sl.y)), v=normalize(cameraPosition-vW); float nv=max(dot(n,v),0.);
  float edge=smoothstep(.5,1.,abs(vE.x));
  float men=0.; for(int i=0;i<${NBODY};i++){ vec4 b=gBody[i]; men=max(men,exp(-max(length(p-b.xy)-b.z,0.)*16.)*b.w); }
  // look down into the lit fluid
  vec2 deep=p-v.xz*.3/max(v.y,.4);
  vec4 n3=texture2D(wTex,deep*.45+vec2(-wT*.008,wT*.01)+n1.r*.1);
  vec2 dc=(deep-vec2(0.,-.15))*vec2(1.6,.8); float body=exp(-dot(dc,dc)*1.2);
  float cloud=n3.r*.65+n1.a*.35;
  vec3 g=mix(wGel*vec3(.26,.3,.8),wGel*vec3(1.,1.3,1.3),smoothstep(.25,.9,cloud+(n2.g-.5)*.2))*(.22+body*.62)*(.93+.07*sin(wT*1.7));
  g*=(1.-edge*.6)*(1.-n3.b*.2);
  float froth=smoothstep(.55,.9,n2.g+men*.5)*men;
  float fr=.03+.97*pow(1.-nv,5.);
  pbCover=clamp(.8+cloud*.12+edge*.15+fr*.1+men*.05,0.,.98);
  roughnessFactor=mix(roughnessFactor,.5,froth);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.2,.25),froth*.5);
  pbSpec=.22;
  vec3 rr=reflect(-v,n); float gl=pow(max(dot(rr,normalize(vec3(-.5,.5,-.7))),0.),140.)*.7;
  pbGlow=g*pbCover*(1.-fr*.3)+wGel*men*.15+wCold*gl*(.2+fr*.6)+mix(wGel,wCold,.2)*froth*.03; }` });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.userData.noGI = true; S.root.add(mesh);
  let ri = 0;
  return {
    mesh, u,
    ripple(x, z, k = 1) { u.gRip.value[ri++ % NRIP].set(x, z, G.wT.value, k); },
    body(i, x, z, r, k) { u.gBody.value[i].set(x, z, r, k); },
    reset() { for (const r of u.gRip.value) r.z = -9; for (const b of u.gBody.value) b.w = 0; },
  };
}

// ---------------------------------------------------------------- the membrane
const NPUSH = 7;
export function membraneSheet(S, G, tier) {
  const nu = tier < 2 ? 24 : 48, nv = tier < 2 ? 40 : 80;
  const geo = S.keep(sheet(nu, nv, 0.99, 0.01, 0.99));
  const P = geo.attributes.position, E = geo.attributes.aE, base = Float32Array.from(P.array);
  P.setUsage(THREE.DynamicDrawUsage); geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  const B = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { B[i * 2] = base[i * 3]; B[i * 2 + 1] = base[i * 3 + 2]; }
  geo.setAttribute('aB', new THREE.BufferAttribute(B, 2));
  const u = { ...G, mTear: { value: 0 }, mStrain: { value: 0 }, mAt: { value: new THREE.Vector2(0, -0.35) }, mPush: { value: Array.from({ length: NPUSH }, () => new THREE.Vector4()) } };
  const m = film(S, 'membrane', { name: 'membrane', depthWrite: true, color: 0x0c5a58, rough: 0.3, tile: 1.1, finish: { sss: 0.8, thin: 1 }, through: 0x80ffd0, gain: 2 }, { key: 'membrane', uniforms: u, world: true,
    vpars: 'attribute vec3 aE; attribute vec2 aB; varying vec3 vE; varying vec3 vW; varying vec2 vB;',
    vert: 'vE=aE; vW=position; vB=aB;',
    pars: `uniform float mTear, mStrain; uniform vec2 mAt; uniform vec4 mPush[${NPUSH}]; varying vec3 vE; varying vec3 vW; varying vec2 vB;`,
    surf: `{ vec2 p=vB;
  vec4 n1=texture2D(wTex,p*.9), n2=texture2D(wTex,p*2.7+n1.ra*.15), n3=texture2D(wTex,p*7.+n2.ra*.1);
  float press=0., crease=0., inside=0.; vec2 wr=vec2(0.);
  for(int i=0;i<${NPUSH};i++){ vec4 q=mPush[i]; if(q.w<=0.) continue;
    vec3 d3=vW-(q.xyz-vec3(0.,q.w*1.1,0.)); float l3=length(d3);
    vec3 d4=d3*vec3(1.,d3.y<0.?.45:1.,1.);
    if(i<5) press=max(press,(1.-smoothstep(q.w*.4,q.w*1.9,length(d4)))*smoothstep(.62,.75,q.y));
    inside=max(inside,exp(-dot(d4,d4)/(q.w*q.w*7.)));
    if(i<3){ vec2 d=p-q.xz; float l=length(d)+1e-4, a=atan(d.y,d.x+1e-5);
      // creases radiating from each point of pressure
      float ph=a*(i==2?11.:8.)+n1.r*5.+float(i)*2.;
      float w=exp(-l*2.2)*smoothstep(q.w*.4,q.w*1.6,l)*smoothstep(.7,.9,q.y);
      wr+=vec2(-d.y,d.x)/l*cos(ph)*w; crease+=pow(.5+.5*sin(ph),5.)*w; } }
  // the split runs along the body and opens outward
  vec2 td=(p-mAt)*vec2(1.5,.75); float tl=length(td)+(n1.r-.5)*.5+(n2.g-.5)*.15;
  float cut=mTear*1.6-.15;
  if(mTear>0.&&tl<cut) discard;
  float lip=mTear>0.?1.-smoothstep(0.,.1,tl-cut):0.;
  vec3 g=normalize(pbO);
  vec4 bd=texture2D(wWet,p*3.);
  vec2 sl=(n2.ga-.5)*.16-${SLOPE('p*.9')}*.1+wr*(.2+.35*mStrain)+(bd.rg-.5)*.25;
  vec3 tx=normalize(cross(g,vec3(0.,0.,1.))+1e-4), ty=cross(g,tx);
  vec3 n=pbW=normalize(g+tx*sl.x+ty*sl.y), v=normalize(cameraPosition-vW);
  float nv=max(dot(n,v),0.), fr=1.-nv;
  float milk=smoothstep(.2,.85,n1.r*.6+n2.g*.5), fib=n1.b*.6+n2.b*.4;
  float lift=smoothstep(.72,1.05,vW.y), top=clamp(dot(n,wKey)*.6+.4,0.,1.);
  // Stretched thin where the body presses, milky cyan on the taut skirts. The two stay apart:
  // mixed evenly they turn grey.
  float thin=smoothstep(.4,.95,press*(.6+.5*mStrain)+inside*.6+(n1.a-.5)*1.1+(n2.g-.5)*.6-crease*.4);
  float low=1.-smoothstep(.7,.86,vW.y+(n1.r-.5)*.12);
  float red=max(thin*.85,low*smoothstep(.25,.7,n1.a*.6+n2.g*.5+.15)*(1.-mStrain*.6)*.85);
  pbCover=clamp(.8+milk*.12+fr*fr*.2+lip*.3-thin*.6,0.,.98);
  vec3 tint=vec3(0.,.42,.33);
  vec3 skin=tint*(.1+.8*top*top)*(.6+.6*milk)*(.7+crease*1.1)*(1.-fib*.3)*(.85+.3*n3.g);
  vec3 blood=vec3(.6,.04,.06)*(.5+.8*milk)*(.6+.6*top);
  vec3 r=reflect(-v,n);
  vec3 cl=normalize(v+vec3(.4,.8,.1));
  float glint=pow(max(dot(r,cl),0.),60.)*.5+pow(max(dot(r,wKey),0.),40.)*.6;
  vec3 sheen=(wSoft(r)*vec3(.2,1.,.9)*(.08+.9*pow(fr,3.))+vec3(.6,1.,1.)*(glint+bd.a*.12*top))*(1.-mTear*.9);
  pbGlow=mix(skin,blood,red)*pbCover+sheen+wCold*lip*.05*(1.-mTear);
  pbSpec=.12; pbDiff=.08; pbKeep=1.-smoothstep(.4,1.,mTear); }` });
  const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 5; mesh.frustumCulled = false; mesh.userData.noGI = true; S.root.add(mesh);
  return {
    mesh, u,
    // pushers: [[x, y, z, r], ...] tops of whatever presses up from inside
    shape(pushers, strain, tear, t) {
      u.mStrain.value = strain; u.mTear.value = tear;
      for (let i = 0; i < NPUSH; i++) { const q = pushers[i]; if (q) u.mPush.value[i].set(q[0], q[1], q[2], q[3]); else u.mPush.value[i].set(0, 0, 0, 0); }
      const A = P.array, fall = 1 - Math.min(1, tear * 1.3);
      for (let i = 0; i < P.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2], e = Math.abs(E.getX(i)), s = E.getY(i), rim = E.getZ(i) - 0.02;
        const across = Math.sqrt(Math.max(0, 1 - e * e)), along = Math.sin(Math.PI * Math.min(1, 0.15 + s * 0.85)) ** 0.7;
        let y = rim + 0.14 * across * along + Math.sin(t * 2 + z * 5 + x * 3) * 0.006 * across;
        const pin = Math.min(1, (1 - e) * 3.5) * Math.min(1, s * 6) * fall;
        for (const q of pushers) {
          if (q[1] < rim) continue;
          // a rounded cap over the pusher, then a taut skirt down to the rim
          const d = Math.hypot(x - q[0], z - q[2]), r = q[3], out = Math.sqrt(d * d + r * r) - r;
          const h = rim + (q[1] - out * 2.0 + Math.min(0.4, out * out * 1.6) - rim) * pin;
          if (h > y - 0.16) { const w = Math.max(0.16 - Math.abs(h - y), 0) / 0.16; y = Math.max(h, y) + w * w * 0.04; }
        }
        // Torn, what is left slumps onto the gel.
        if (tear > 0) { const rest = GEL + 0.006 + (rim - GEL) * e ** 4; y = rest + (y - rest) * fall; }
        A[i * 3 + 1] = y;
      }
      P.needsUpdate = true; geo.computeVertexNormals();
    },
  };
}

// ---------------------------------------------------------------- tubes
// A batch of round tubes rebuilt every frame. Each is laid along a list of points.
export function tubes(S, mat, { count = 8, seg = 20, sides = 8, order = 0 } = {}) {
  const per = (seg + 1) * (sides + 1), N = per * count;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), I = [];
  for (let c = 0; c < count; c++) for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = c * per + i * (sides + 1) + j, b = a + sides + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = S.keep(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(I);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.userData.noGI = true; S.root.add(mesh);
  const cs = [], sn = []; for (let j = 0; j <= sides; j++) { cs.push(Math.cos(j / sides * Math.PI * 2)); sn.push(Math.sin(j / sides * Math.PI * 2)); }
  const C = new Float32Array((seg + 1) * 3);
  let n = 0;
  return {
    mesh, seg,
    begin() { n = 0; },
    // at(u, out) fills out[0..2]; rad(u) gives the radius.
    add(at, rad) {
      if (n >= count) return;
      const o = [0, 0, 0];
      for (let i = 0; i <= seg; i++) { at(i / seg, o); C[i * 3] = o[0]; C[i * 3 + 1] = o[1]; C[i * 3 + 2] = o[2]; }
      let nx = 0, ny = 1, nz = 0, acc = 0, v = n * per;
      for (let i = 0; i <= seg; i++) {
        const a = Math.max(0, i - 1) * 3, b = Math.min(seg, i + 1) * 3, c = i * 3;
        let tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        if (i) acc += Math.hypot(C[c] - C[c - 3], C[c + 1] - C[c - 2], C[c + 2] - C[c - 1]);
        else if (Math.abs(ty) > 0.9) { nx = 1; ny = 0; }
        const d = nx * tx + ny * ty + nz * tz; nx -= tx * d; ny -= ty * d; nz -= tz * d;
        let nl = Math.hypot(nx, ny, nz); if (nl < 1e-4) { nx = -tz; ny = 0; nz = tx; nl = Math.hypot(nx, nz) || 1; } nx /= nl; ny /= nl; nz /= nl;
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx, r = typeof rad === 'number' ? rad : rad(i / seg);
        for (let j = 0; j <= sides; j++, v++) {
          const x = nx * cs[j] + bx * sn[j], y = ny * cs[j] + by * sn[j], z = nz * cs[j] + bz * sn[j];
          nor[v * 3] = x; nor[v * 3 + 1] = y; nor[v * 3 + 2] = z;
          pos[v * 3] = C[c] + x * r; pos[v * 3 + 1] = C[c + 1] + y * r; pos[v * 3 + 2] = C[c + 2] + z * r;
          uv[v * 2] = j / sides * 0.1; uv[v * 2 + 1] = acc;
        }
      }
      n++;
    },
    end() {
      geo.setDrawRange(0, n * seg * sides * 6); mesh.visible = n > 0;
      if (n) for (const k of ['position', 'normal', 'uv']) geo.attributes[k].needsUpdate = true;
    },
  };
}
// Cubic Bézier through a, leaving along da and arriving at b along -db, with sag.
export const curve = (a, da, b, db, sag = 0, floor = -9, wob = 0, t = 0) => (u, o) => {
  const v = 1 - u, w0 = v * v * v, w1 = 3 * v * v * u, w2 = 3 * v * u * u, w3 = u * u * u, s = 4 * u * v;
  for (let i = 0; i < 3; i++) o[i] = a[i] * w0 + (a[i] + da[i]) * w1 + (b[i] + db[i]) * w2 + b[i] * w3;
  o[1] -= sag * s;
  if (wob) { o[0] += Math.sin(u * 7 + t) * wob * s; o[1] += Math.cos(u * 5 + t * 1.3) * wob * s * 0.6; }
  if (o[1] < floor + 0.04) o[1] = floor + 0.04 * Math.exp((o[1] - floor - 0.04) / 0.04);
};

// Viscous threads and drops of gel.
export function slimeMat(S, G) {
  return film(S, 'ripple', { name: 'slime', color: 0x8a3040, rough: 0.08, tile: 0.3, bump: 0.3 }, { key: 'slime', uniforms: G,
    vpars: 'varying vec3 vW;',
    vert: `vec4 sw=vec4(transformed,1.);
#ifdef USE_INSTANCING
sw=instanceMatrix*sw;
#endif
vW=(modelMatrix*sw).xyz;`,
    pars: 'varying vec3 vW;',
    surf: `{ vec3 n=wToWorld(normalize(vNormal)), v=normalize(cameraPosition-vW); float nv=max(dot(n,v),0.), fr=1.-nv;
  float low=1.-smoothstep(0.,.3,vW.y-wLevel);
  vec3 r=reflect(-v,n);
  float glint=pow(max(dot(r,wKey),0.),16.)*1.5+pow(max(dot(r,normalize(v+vec3(.3,.8,0.))),0.),30.)*.5;
  pbCover=clamp(.18+fr*.3+low*.3,0.,.8);
  pbGlow=mix(wCold*.08,wGel*.5,.4+low*.6)*pbCover+wSoft(r)*(.08+fr*.6)+wCold*glint*.35; }` });
}

// ---------------------------------------------------------------- everything inside Neo's pod
// Where cables meet the body: [bone, point, outward direction, radius, anchor in the pod].
const LINES = [
  ['upperArmR', [-0.117, 0.043, 0], [0, 1, 0], 0.011, [-0.42, 0.62, -1.42]],
  ['upperArmL', [0.116, 0.043, 0], [0, 1, 0], 0.011, [0.42, 0.62, -1.42]],
  ['foreArmR', [-0.105, 0.028, 0.008], [0, 1, 0.1], 0.009, [-0.45, 0.4, -1.2]],
  ['foreArmL', [0.104, 0.028, 0.011], [0, 1, 0.1], 0.009, [0.45, 0.4, -1.2]],
  ['upperChest', [-0.1, 0.07, 0.125], [-0.2, 0.1, 1], 0.009, [-0.4, 0.35, -0.9]],
  ['upperChest', [0.1, 0.07, 0.125], [0.2, 0.1, 1], 0.009, [0.4, 0.35, -0.9]],
  ['upperChest', [0, 0.15, -0.092], [0, 0.1, -1], 0.013, [0.12, 0.8, -1.5]],
  ['upperChest', [0, 0.058, -0.085], [0, -0.1, -1], 0.012, [-0.15, 0.7, -1.5]],
  ['chest', [0, 0.071, -0.062], [0, -0.2, -1], 0.012, [0.25, 0.55, -1.45]],
];
// Where gel runs off the body: [bone or head mark, point, size].
const DRIPS = [['chin', null, 1.2], ['nose', null, 0.8], ['head', [0.05, -0.03, 0.07], 0.8], ['head', [-0.05, -0.03, 0.07], 0.8], ['head', [0.02, -0.045, 0.1], 0.8],
  ['upperChest', [0.08, 0.0, 0.13], 1.2], ['upperChest', [-0.09, -0.02, 0.13], 1.2], ['chest', [0.03, 0.02, 0.12], 1.3], ['chest', [-0.06, -0.04, 0.11], 1.1],
  ['foreArmL', [0.02, -0.03, 0], 1.1], ['foreArmR', [-0.02, -0.03, 0], 1.1], ['foreArmL', [0.15, -0.03, 0], 0.9], ['foreArmR', [-0.15, -0.03, 0], 0.9],
  ['handL', [0.15, -0.01, 0], 0.8], ['handR', [-0.15, -0.01, 0], 0.8], ['upperArmL', [0.14, -0.04, 0], 1], ['upperArmR', [-0.14, -0.04, 0], 1], ['neck', [0, 0.06, 0.06], 1]];

const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sc3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

export function cradle(S, G, tier) {
  detail = tier;
  const lo = tier < 2;
  const pool = gel(S, G, tier), sheetM = membraneSheet(S, G, tier);
  const hoseM = S.keep(hide(G, 'line', { color: 0x262c2e, rough: 0.3, ribs: 90, bump: 0.8, gloss: 0.9 }));
  const thickM = S.keep(hide(G, 'thick', { color: 0x2a3032, rough: 0.3, ribs: 45, bump: 1, gloss: 0.9 }));
  const ironM = S.keep(hide(G, 'plug', { kind: 'iron', color: 0x6a7476, rough: 0.3, metal: 1, gloss: 0.8, tile: 6, bump: 0.5 }));
  const lines = tubes(S, hoseM, { count: LINES.length + (lo ? 6 : 14), seg: lo ? 14 : 26, sides: lo ? 5 : 8 });
  const thick = tubes(S, thickM, { count: 3, seg: lo ? 18 : 36, sides: lo ? 8 : 12 });
  const slime = slimeMat(S, G);
  const nDrip = lo ? 8 : DRIPS.length;
  const threads = tubes(S, slime, { count: nDrip + 10, seg: lo ? 8 : 12, sides: lo ? 4 : 6, order: 4 });
  // connector at each socket
  const plugGeo = S.keep(new THREE.LatheGeometry([[1.7, -0.3], [1.7, 0.3], [1.35, 0.5], [1.35, 1.4], [1.15, 1.6], [1.15, 2.6], [1, 3.2]].map(([r, y]) => new THREE.Vector2(r, y)), lo ? 8 : 14));
  const plugs = S.keep(new THREE.InstancedMesh(plugGeo, ironM, LINES.length + 1)); plugs.frustumCulled = false; plugs.userData.noGI = true; S.root.add(plugs);
  const nDrop = lo ? 16 : 48;
  const drops = S.keep(new THREE.InstancedMesh(S.keep(new THREE.SphereGeometry(1, 8, 6)), slime, nDrop)); drops.frustumCulled = false; drops.renderOrder = 4; drops.count = 0; S.root.add(drops);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let np = 0;
  const plug = (p, d, r) => { Q.setFromUnitVectors(UP, V3.fromArray(d).normalize()); plugs.setMatrixAt(np++, M4.compose(V3.fromArray(p), Q, S3.setScalar(r))); };

  const r = TX.rng(31);
  // Loose lines lying in the gel around the body.
  const loose = Array.from({ length: lo ? 6 : 14 }, (_, i) => {
    const s = i % 2 ? 1 : -1, z = -0.9 + r() * 1.6, w = podHalf(podT(z));
    return { a: [s * (0.15 + r() * 0.3), 0.42 + r() * 0.2, -1.45], b: [s * w * (0.55 + r() * 0.35), 0.25 + r() * 0.2, z + 0.3], da: [s * 0.4, r() * 0.12, 0.5], db: [s * (0.1 + r() * 0.5), 0.15 * r(), -0.5 - r() * 0.4], r: 0.006 + r() * 0.008, ph: r() * 6 };
  });
  const drips = DRIPS.slice(0, nDrip).map(([b, p, k]) => ({ b, p, k, per: 0.9 + r() * 1.6, ph: r() * 10, last: -1, foot: null, len: 0.04 + r() * 0.1 }));
  const live = [];
  const drop = (p, v, s) => { if (live.length < nDrop) live.push({ p: [...p], v, s }); };

  // Murk seen from inside the gel.
  const murk = new THREE.Mesh(S.keep(new THREE.SphereGeometry(1.6, 24, 16)), S.keep(new THREE.ShaderMaterial({ uniforms: G, side: THREE.BackSide, depthWrite: true,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: PARS + `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec2 q=vec2(atan(d.z,d.x)*.6,d.y*1.2);
      vec4 a=texture2D(wTex,q+vec2(wT*.02,wT*.01)), b=texture2D(wTex,q*2.3-wT*.03+a.ra*.2);
      float up=smoothstep(-.6,.9,d.y);
      vec3 c=mix(vec3(.08,.01,.012),vec3(.55,.14,.06),up*(.3+1.*a.r))*(.6+.8*b.g)*(1.-a.b*.3);
      c+=vec3(.6,.25,.1)*pow(max(dot(d,normalize(vec3(-.4,.7,-.5))),0.),5.)*.8;
      gl_FragColor=vec4(c*wGain,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })));
  murk.renderOrder = -5; murk.userData.noGI = true; murk.frustumCulled = false; murk.visible = false; S.root.add(murk);
  const nMote = lo ? 60 : 200, mp = new Float32Array(nMote * 3); for (let i = 0; i < nMote * 3; i++) mp[i] = (r() - 0.5) * 1.6;
  const mg = S.keep(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, S.keep(new THREE.PointsMaterial({ map: TX.glowTex(), color: new THREE.Color(0.5, 0.2, 0.1), size: 0.012, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));
  motes.frustumCulled = false; motes.visible = false; S.root.add(motes);

  let pup = null, coated = null, coatU = null, lastBurst, lastStrain = 0, ripT = 0, tubeEnd = null;
  S.onReset(() => { pool.reset(); live.length = 0; lastBurst = undefined; lastStrain = 0; for (const d of drips) d.foot = null; tubeEnd = null; });

  const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
  const boneAt = (fig, b, p) => { const o = fig.bones[b]; _v.fromArray(p); o.localToWorld(_v); return [_v.x, _v.y, _v.z]; };
  const boneDir = (fig, b, d) => { fig.bones[b].getWorldQuaternion(_q); _v.fromArray(d).applyQuaternion(_q).normalize(); return [_v.x, _v.y, _v.z]; };

  const api = { pool, pup: null };
  api.update = (dt, g, c) => {
    const t = G.wT.value, strain = c.strain || 0, drain = c.drain || 0, under = !!c.under;
    const neo = g.actors.get('neo'), fig = neo && neo.visible ? S.V.figure(neo) : null;
    if (fig && c.body && (pup?.fig !== fig)) pup = puppet(S, neo, () => S.ch().body);
    if (fig && coated !== fig && neo.costume === 'pod') { coated = fig; coatU = coat(fig, G); }
    const K = fig && c.body && pup?.fig === fig ? pup.S : null;
    api.pup = K ? pup : null;
    const since = c.burst === undefined ? 99 : Math.max(0, g.time - c.burst);
    const fresh = c.fresh ?? (c.burst === undefined ? 0.35 : 1 - 0.5 * Math.min(1, since / 12));
    if (coatU) coatU.set(1, fresh, 1, c.skin && !under ? 0.85 : 0);

    G.wUnder.value = under ? 1 : 0;
    G.wLevel.value = GEL - drain * 0.5;
    const cam = S.R.camera.position;
    murk.visible = motes.visible = under;
    if (under) { murk.position.copy(cam); motes.position.set(cam.x + Math.sin(t * 0.3) * 0.05, cam.y + ((t * 0.02) % 0.2), cam.z - 0.3); motes.rotation.y = t * 0.03; }

    // ---- gel
    pool.mesh.visible = !under && drain < 0.98;
    pool.u.gDrain.value = drain;
    const churn = Math.max(strain, Math.max(0, 1 - since / 3), c.churn || 0);
    pool.u.gAmp.value = 0.004 + churn * 0.012 + drain * 0.03;
    ripT -= dt;
    if ((strain > lastStrain + 0.03 || drain > 0 || (churn > 0.2 && ripT < -0.3)) && ripT <= 0) { ripT = 0.2; pool.ripple((Math.random() - 0.5) * 0.6, -0.6 + Math.random(), 1 + churn); }
    lastStrain = strain;
    if (c.burst !== undefined && c.burst !== lastBurst) {
      lastBurst = c.burst;
      if (since < 0.5) for (let i = 0; i < nDrop; i++) { const a = Math.random() * 6.28, s = 0.5 + Math.random() * 1.5; drop([Math.cos(a) * 0.25, 0.8 + Math.random() * 0.2, -0.35 + Math.sin(a) * 0.3], [Math.cos(a) * s, 1 + Math.random() * 2.2, Math.sin(a) * s], 0.006 + Math.random() * 0.012); }
    }
    const marks = fig ? fig.bones : null;
    if (fig && marks.upperChest) {
      fig.root.updateMatrixWorld(true);
      const hips = boneAt(fig, 'hips', [0, 0, 0]), ch = boneAt(fig, 'chest', [0, 0, 0]);
      const k = clamp01((ch[1] - hips[1]) / Math.max(0.01, GEL - hips[1]));
      pool.body(0, hips[0] + (ch[0] - hips[0]) * k, hips[2] + (ch[2] - hips[2]) * k, 0.16, hips[1] < GEL + 0.1 ? 1 : 0);
      ['handL', 'handR', 'foreArmL'].forEach((b, i) => { const p = boneAt(fig, b, [0, 0, 0]); pool.body(i + 1, p[0], p[2], 0.04, clamp01(1 - Math.abs(p[1] - GEL) / 0.15)); });
    } else for (let i = 0; i < NBODY; i++) pool.body(i, 0, 0, 0.1, 0);

    // ---- membrane
    const tear = c.skin ? 0 : c.burst !== undefined ? Math.min(1, 0.05 + since / 0.7) : 1;
    sheetM.mesh.visible = !under && !c.infant && tear < 1 && drain < 0.5;
    if (sheetM.mesh.visible) {
      const push = [];
      if (K && tear < 1) {
        const top = (p, r) => push.push([p[0], p[1] + r * 1.1, p[2], r]);
        top(K.at('handL', [0.12, 0, 0]), 0.11); top(K.at('handR', [-0.12, 0, 0]), 0.11); top(K.at('head', [0, 0.08, 0.03]), 0.15);
        top(K.at('foreArmL'), 0.08); top(K.at('foreArmR'), 0.08); top(K.at('upperArmL'), 0.1); top(K.at('upperArmR'), 0.1);
      }
      sheetM.shape(push, strain, tear, t);
    }

    // ---- cables
    lines.begin(); thick.begin(); threads.begin(); np = 0;
    const fl = under ? -9 : GEL - 0.12;
    if (fig && marks.head) {
      const mk = pup?.fig === fig ? pup.rig.marks : rig().marks;
      if (!c.unplugged && !(c.skin && !under)) {
        const d = boneDir(fig, 'head', [0, -0.35, -1]), p = add3(boneAt(fig, 'head', mk.plug), d, (c.unscrew || 0) * 0.25 - 0.01);
        plug(p, d, 0.022);
        const a = add3(p, d, 0.07);
        // As the membrane tears it rises out of the gel.
        const low = 1 - tear;
        thick.add(curve(a, sc3(d, 0.3 - low * 0.15), [0, 1.13 - low * 0.6, -1.4], [0, 0.05, 0.4], 0.12 + low * 0.2, fl, 0.01 + strain * 0.02, t * 3), u => 0.024 + u * 0.012);
      }
      LINES.forEach(([b, p0, d0, rad, end], i) => {
        if (i < (c.snapped || 0) * 2.5 || !marks[b] || (c.skin && !under)) return;
        const d = boneDir(fig, b, d0), p = boneAt(fig, b, p0), s = Math.sign(end[0]) || 1;
        plug(add3(p, d, -0.004), d, rad);
        const a = add3(p, d, rad * 3.2);
        const out = i === 4 || i === 5;
        const da = out ? [d[0] * 0.1 + s * 0.1, -0.25, d[2] * 0.1] : add3(sc3(d, 0.09), [s * 0.05, -0.14, -0.06]);
        lines.add(curve(a, da, end, [s * 0.2, -0.1, 0.5], 0.25, fl, 0.015, t * 0.8 + i), rad);
      });
      // breathing tube
      if ((c.tube && (!c.skin || under)) || (c.tubeOut !== undefined && g.time - c.tubeOut < 1.2)) {
        const mouth = boneAt(fig, 'head', mk.mouth), fw = boneDir(fig, 'head', [0, 0, 1]), dn = boneDir(fig, 'head', [0, -1, 0]);
        const grip = boneAt(fig, 'handR', [-0.075, -0.035, 0]);
        const end = under ? [-0.5, 0.55, -0.3] : [-0.3, 0.35, 0.35];
        const rad = u => 0.012 + 0.003 * u;
        if (c.tube) {
          const a = add3(mouth, fw, -0.03), held = c.pull !== undefined && K ? clamp01(c.held ?? 1) : 0;
          // Through the fist when he holds it, then down into the gel.
          const free = under ? add3(add3(mouth, fw, 0.08), [-1, 0, 0], 0.08) : add3(add3(mouth, fw, 0.1), dn, 0.08);
          const m = [free[0] + (grip[0] - free[0]) * held, free[1] + (grip[1] - free[1]) * held, free[2] + (grip[2] - free[2]) * held];
          const dir = [m[0] - a[0], m[1] - a[1], m[2] - a[2]], l = Math.hypot(...dir) || 1;
          let tdir = sc3(dir, 1 / l);
          if (held > 0) { let ax = boneDir(fig, 'handR', [0, 0, 1]); if (ax[0] * tdir[0] + ax[1] * tdir[1] + ax[2] * tdir[2] < 0) ax = sc3(ax, -1); tdir = sc3(add3(sc3(tdir, 1 - held * 0.7), ax, held * 0.7), 1); }
          const c1 = curve(a, sc3(fw, l * 0.5), m, sc3(tdir, -l * 0.4)), c2 = curve(m, sc3(tdir, 0.15), end, [0.05, 0.3, -0.1], 0.05, under ? -9 : GEL - 0.15, 0.01, t * 2);
          thick.add((u, o) => (u < 0.35 ? c1(u / 0.35, o) : c2((u - 0.35) / 0.65, o)), rad);
          tubeEnd = m;
        } else {
          const f = Math.min(1, (g.time - c.tubeOut) / 0.7), s0 = tubeEnd || grip;
          const a = [s0[0] - 0.1 * f, Math.max(GEL - 0.1, s0[1] - f * f * 0.8), s0[2] + 0.1 * f];
          thick.add(curve(a, [0, 0.1, 0.05], end, [0.05, 0.3, -0.1], 0.05, GEL - 0.15), rad);
        }
      }
    } else if (c.infant) thick.add(curve([0, 0.5, -0.42], [0, 0.05, -0.3], [0, 1.13, -1.4], [0, 0.05, 0.4], 0.05), 0.025);
    if (under) for (let i = 0; i < 6; i++) {
      // Lines drifting around the body, clear of the face.
      const s = i % 2 ? 1 : -1, j = i >> 1, x = s * (0.3 + j * 0.08), y = 0.42 + j * 0.1;
      lines.add(curve([x * 0.8, y + 0.15, -1.4], [s * 0.2, 0.1, 0.4], [x * 1.3, y - 0.1, -0.1 + j * 0.1], [s * 0.1, 0.1, -0.4], 0.05, -9, 0.05, t * 0.6 + i * 2), 0.006 + j * 0.003);
    }
    else if (!c.skin) for (const l of loose) if (drain < 0.6) lines.add(curve(l.a, l.da, l.b, l.db, 0.15, -9, 0.01, t * 0.7 + l.ph), l.r);
    plugs.count = np; plugs.instanceMatrix.needsUpdate = true; plugs.visible = np > 0;

    // ---- threads and drips
    if (K && !under && !c.skin) {
      const amt = 0.35 + fresh;
      drips.forEach((d, i) => {
        if (i > 5 + amt * 14) return;
        const p = d.p ? K.at(d.b, d.p) : K.mark(d.b), h = p[1] - GEL;
        if (h < 0.03) { d.foot = null; return; }
        const per = d.per / (0.5 + amt), ph = (t + d.ph) / per, cyc = Math.floor(ph), u = ph - cyc;
        const rad = 0.003 * d.k * (0.7 + fresh * 0.5);
        if (h < 0.16 + fresh * 0.12 && i % 2 === 0) {
          // a thread still joined to the pool, its foot trailing behind
          if (!d.foot || Math.hypot(d.foot[0] - p[0], d.foot[2] - p[2]) > 0.5) d.foot = [p[0], GEL, p[2]];
          const e = 1 - Math.exp(-dt * 1.5); d.foot[0] += (p[0] - d.foot[0]) * e; d.foot[2] += (p[2] - d.foot[2]) * e;
          const f = [d.foot[0], GEL - 0.01, d.foot[2]];
          threads.add((s, o) => { o[0] = p[0] + (f[0] - p[0]) * s * s; o[1] = p[1] + (f[1] - p[1]) * s; o[2] = p[2] + (f[2] - p[2]) * s * s; },
            s => rad * (0.35 + 1.6 * (1 - s) ** 6 + 2.2 * s ** 8 + 0.5 * Math.exp(-(((s - u) * 8) ** 2))));
          return;
        }
        d.foot = null;
        // a pendant that stretches, lets go and springs back
        const L = Math.min(h * 0.8, d.len * (0.6 + fresh * 0.8)), grow = u < 0.8 ? (u / 0.8) ** 1.5 : 1 - (u - 0.8) / 0.2 * 0.9;
        const l = 0.01 + L * (u < 0.8 ? grow : grow * 0.3);
        if (u >= 0.8 && d.last !== cyc) { d.last = cyc; if (dt > 0) drop([p[0], p[1] - L, p[2]], [0, -0.3, 0], rad * 1.3); }
        threads.add((s, o) => { o[0] = p[0] + Math.sin(t * 3 + i) * 0.004 * s; o[1] = p[1] - l * s; o[2] = p[2]; },
          s => rad * (0.35 + 1.5 * (1 - s) ** 5 + 1.1 * Math.exp(-(((s - 0.9) * 9) ** 2))) * (s > 0.97 ? 0.3 : 1));
      });
      // sheets of gel peeling off as he comes up
      if (since < 2.2) {
        const k = 1 - since / 2.2;
        [['upperArmL', [0.05, 0, 0]], ['upperArmR', [-0.05, 0, 0]], ['foreArmL', [0, 0, 0]], ['foreArmR', [0, 0, 0]], ['upperChest', [0, 0.15, -0.1]], ['head', [0, 0.15, -0.05]], ['upperChest', [0.1, 0.1, 0.1]], ['upperChest', [-0.1, 0.1, 0.1]], ['handL', [0.1, 0, 0]], ['handR', [-0.1, 0, 0]]].forEach(([b, o], i) => {
          if (k < (i % 5) * 0.15) return;
          const p = K.at(b, o), a = i * 2.4, f = [p[0] * 1.3 + Math.cos(a) * 0.12, GEL - 0.01, p[2] + Math.sin(a) * 0.2];
          threads.add(curve(p, [0, -0.15, 0], f, [0, 0.2, 0], 0.05), s => (0.004 + 0.02 * (1 - s) ** 4 + 0.03 * s ** 5) * (0.3 + k));
        });
      }
    }
    lines.end(); thick.end(); threads.end();
    let n = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      const d = live[i]; d.v[1] -= 9.8 * dt; for (let j = 0; j < 3; j++) d.p[j] += d.v[j] * dt;
      if (d.p[1] < G.wLevel.value) { if (Math.random() < 0.5) pool.ripple(d.p[0], d.p[2], 0.5); live.splice(i, 1); }
    }
    Q.identity();
    for (const d of live) drops.setMatrixAt(n++, M4.compose(V3.fromArray(d.p), Q, S3.set(d.s, d.s * (1 + Math.min(2, Math.abs(d.v[1]) * 0.6)), d.s)));
    drops.count = n; drops.instanceMatrix.needsUpdate = true; drops.visible = n > 0;
  };
  return api;
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
