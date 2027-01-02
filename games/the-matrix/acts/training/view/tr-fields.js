import { stage, THREE, TX, lightning, stormSky, drift, fxFallback } from './kit.js';
import { surface, scatter as glowScatter } from './pbr.js';
import { scatter, laneX, Z0, LEN, ROW, HERO, HERO_SAC, HERO_VIEW, HERO_YAW, HARVESTERS, beside, fieldPath } from '../fields.js';

const BUMP = `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1)*faceDirection;
  vec2 dh=vec2(dFdx(fH),dFdy(fH))*uK.z; vec3 gr=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(abs(det)*normal-gr); }`;
const VERT = (extra = '') => ({
  vpars: 'uniform float uT; varying float vSeed; varying float vY;\n#define vL pbP\n#define vO pbO\n',
  vert: `vSeed=.37; vec4 fW=vec4(position,1.);
#ifdef USE_INSTANCING
vSeed=fract(sin(dot(floor(instanceMatrix[3].xyz*8.),vec3(12.9898,78.233,37.719)))*43758.5453); fW=instanceMatrix*fW;
#endif
fW=modelMatrix*fW; vY=fW.y;
${extra}` });
const FPARS = 'uniform float uT, uFlash; uniform vec3 uRim, uUnder, uGlow; uniform vec4 uK; uniform sampler2D uTex; varying float vSeed; varying float vY;\n#define vL pbP\n#define vO pbO\n';

// Wet hide, hose and iron on the shared mapped surfaces, so parallax and weathering apply. A cold rim
// from above and a dull red glow from the crop below keep silhouettes legible in the murk.
function hide(S, G, key, { kind, color, rough, metal = 0, rim, under, scale = 0.5, tile = 1, pom, bump = 1, vein = 0.5, side = THREE.FrontSide }) {
  const u = { ...G, uRim: { value: new THREE.Color(rim[0]).multiplyScalar(rim[1]) }, uUnder: { value: new THREE.Color(under[0]).multiplyScalar(under[1]) }, uGlow: { value: new THREE.Color() }, uK: { value: new THREE.Vector4(scale, vein, 0, 0) } };
  return surface(kind, { name: 'field-' + key, color, rough, metal, tile, pom, bump, side, detail: S.tier, fine: pom !== 0 && kind !== 'hose', hook: {
    key: 'fieldhide', uniforms: u, ...VERT(), pars: FPARS + 'vec4 fN, fM;\n',
    surf: `{ vec3 fA=abs(normalize(vO)); vec2 fq=(fA.y>fA.x&&fA.y>fA.z?vL.xz:fA.x>fA.z?vL.zy:vL.xy)*uK.x+vSeed;
      fN=texture2D(uTex,fq*.35); fM=texture2D(uTex,fq*1.7+fN.ra*.1);
      diffuseColor.rgb*=(.6+.8*fN.r)*(1.-fM.b*.4*uK.y);
      roughnessFactor=clamp(roughnessFactor*(.8+.4*fM.g),.08,1.); }`,
    emit: `{ vec3 n=normalize(normal), v=normalize(vViewPosition); float fr=1.-max(dot(n,v),0.);
        vec3 w=(vec4(n,0.)*viewMatrix).xyz; float up=w.y*.5+.5;
        totalEmissiveRadiance+=uRim*(pow(fr,3.)*(.25+up*1.2)+up*up*.06)*(.6+.8*fM.g)*(1.+uFlash*3.);
        totalEmissiveRadiance+=uUnder*(1.-up)*(1.-up)*exp(-max(vY,0.)*.22)*(.5+fN.r); }` } });
}

// A gestation sac hanging from its origin, one unit tall. Opaque sacs paint the curled shape inside;
// clear ones are drawn over real geometry, in front of a glowing `fluid` lining.
function sacMat(S, G, kind, murk = 0.36) {
  const clear = kind === 'clear', fluid = kind === 'fluid';
  if (fluid) return fluidMat(S, G);
  const u = { ...G, uRim: { value: new THREE.Color(0x6a98a0).multiplyScalar(0.14) }, uUnder: { value: new THREE.Color(0.12, 0.014, 0.006) }, uGlow: { value: new THREE.Color(1.0, 0.3, 0.11).multiplyScalar(0.42) }, uK: { value: new THREE.Vector4(1, 1, 0.004, murk) } };
  return S.keep(surface('membrane', { name: 'sac-' + kind, color: clear ? 0x3a120a : 0x4a1c12, rough: clear ? 0.14 : 0.22, tile: [0.5, 1], bump: 0.5, ao: 0, pom: 0, detail: S.tier,
    transparent: clear, depthWrite: !clear, finish: { sss: 0.4, thin: 1, imperfect: 0.2, weather: 0, wear: 0 }, through: 0xffa070, gain: 1, hook: {
    key: 'sac-' + kind, uniforms: u, ...VERT('float sw=-position.y; transformed.x+=sin(uT*1.1+vSeed*40.)*.03*sw; transformed.z+=cos(uT*.9+vSeed*23.)*.025*sw; transformed.xz*=1.+.02*sin(uT*2.2+vSeed*50.);'),
    pars: FPARS + 'vec4 fN, fM; float fH, vein;\n',
    surf: `vec2 fq=vec2(vL.x+vL.z*.7,vL.y*.8+vL.z*.4)*1.3+vSeed*7.;
      fN=texture2D(uTex,fq*.6); fM=texture2D(uTex,fq*1.6+fN.ra*.15);
      fH=fN.a*.6+fM.g*.3; vein=max(fN.b,fM.b*.5);
      diffuseColor.rgb*=(.6+.8*fN.r)*(1.-vein*.5);`,
    normal: BUMP,
    emit: `pbSSS=1.-vein*.6;
      { vec3 n=normalize(normal), v=normalize(vViewPosition); float ndv=max(dot(n,v),0.), fr=1.-ndv;
        float body=smoothstep(-.02,-.35,vL.y)*(1.-.45*smoothstep(-.8,-1.,vL.y));
        float cloud=smoothstep(.1,.95,fN.r*.7+fM.g*.4);
        float h=fract(vSeed*7.31);
        float pulse=(.88+.12*sin(uT*2.2+vSeed*50.))*(.3+1.1*h*h);
        vec3 tint=mix(vec3(1.,.8,.85),vec3(1.,1.3,1.15),fract(vSeed*3.7));
        ${clear ? `vec3 g=mix(uUnder*.7,uGlow*.9,cloud*ndv*ndv)*body;
        totalEmissiveRadiance+=g*.7*(1.-vein*.5)+uRim*pow(fr,3.)*(1.+uFlash*2.);
        diffuseColor.a=clamp(uK.w+smoothstep(.15,.85,fr)*.7+vein*.3+(cloud-.4)*.6+(1.-body)*.5,0.,1.);`
    : `vec3 g=mix(uUnder,uGlow*tint,cloud*(.35+.65*ndv))*body*pulse*(1.-vein*.6);
        // the curled body shows as a soft shadow through the middle of the sac
        vec3 o=normalize(vO); vec2 q=vec2(dot(o,normalize(vec3(vSeed-.5,.01,fract(vSeed*5.)-.5))),vL.y+.58);
        float hd=length((q-vec2(.25,.17))*vec2(1.,2.6)), bd=length((q-vec2(-.2,-.08))*vec2(1.1,1.7));
        float inner=(1.-smoothstep(.3,.8,min(hd,bd)))*smoothstep(.2,.7,ndv);
        g*=1.-.55*inner;
        totalEmissiveRadiance+=g*(.35+.65*ndv*ndv)+uRim*pow(fr,3.)*(1.+uFlash*2.);`} }`,
    // Lamps passing close would turn a sac flat red; roll that off.
    light: 'reflectedLight.directDiffuse/=1.+reflectedLight.directDiffuse.r*8.;' } }));
}
// The glow inside a clear sac.
function fluidMat(S, G) {
  const m = S.keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G);
    sh.vertexShader = 'varying vec3 vL; varying vec3 vN; varying vec3 vV;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
vL=position; vV=-mvPosition.xyz; vec3 fn=normal;
#ifdef USE_INSTANCING
fn=mat3(instanceMatrix)*fn;
#endif
vN=-(mat3(modelViewMatrix)*fn);`);
    sh.fragmentShader = 'uniform float uT; uniform sampler2D uTex; varying vec3 vL; varying vec3 vN; varying vec3 vV;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{
      float ndv=max(dot(normalize(vN),normalize(vV)),0.); vec2 fq=vec2(vL.x+vL.z*.7,vL.y*.8+vL.z*.4)*1.3;
      vec4 a=texture2D(uTex,fq*.6), b=texture2D(uTex,fq*1.6+a.ra*.15+vec2(0.,uT*.01));
      float cloud=smoothstep(.1,.95,a.r*.7+b.g*.4), body=smoothstep(-.02,-.35,vL.y)*(1.-.45*smoothstep(-.8,-1.,vL.y));
      diffuseColor.rgb=mix(vec3(.12,.014,.006),vec3(.72,.23,.08),smoothstep(.1,1.,ndv)*(.5+.6*cloud))*body*(1.-a.b*.3)*(.92+.08*sin(uT*2.2)); }`);
  };
  m.customProgramCacheKey = () => 'tr-fluid';
  return m;
}
// Skin seen through murky fluid: light passes through the thin edges.
function fleshMat(S) {
  return glowScatter(new THREE.MeshStandardMaterial({ name: 'field-flesh', color: 0x2a100c, roughness: 0.8 }), 0.8, { thin: 0, weather: 0, wear: 0, tint: 0xff6040, gain: 1.2, detail: S.tier, hook: {
    key: 'fieldflesh', uniforms: { uTex: { value: TX.noise4() } }, pars: 'uniform sampler2D uTex;\n#define vL pbP\n',
    emit: `{ vec3 n=normalize(normal); float ndv=max(dot(n,normalize(vViewPosition)),0.);
      float top=max(dot(n,normalize(vec3(.5,.7,.5))),0.); vec4 q=texture2D(uTex,vL.xy*2.2+vL.z);
      vec3 core=vec3(.1,.022,.012)+vec3(.3,.09,.035)*top*top;
      vec3 c=mix(vec3(.5,.16,.06),core,smoothstep(.05,.8,ndv));
      totalEmissiveRadiance+=c*(.65+.7*q.r)*(1.-q.b*.3); }` } });
}
function sacGeo(n, m) {
  const P = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m, y = -1 + t; // bottom to top
    const r = 0.35 * Math.sin(Math.PI * Math.pow(t, 0.78)) ** 0.7 + (t > 0.85 ? (t - 0.85) * 0.5 : 0);
    P.push(new THREE.Vector2(Math.max(0.002, i === m ? 0.07 : r), y));
  }
  const g = new THREE.LatheGeometry(P, n), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + 0.06 * Math.sin(x * 9 + y * 7) * Math.cos(z * 8 - y * 5); a.setXYZ(i, x * k, y, z * k * 0.94); }
  g.computeVertexNormals();
  return g;
}

// Soil with furrows along the rows. Beyond the modelled crop it carries on as painted rows of embers.
function soil(S, G, far) {
  const m = S.keep(surface('soil', { name: 'field-soil', color: 0x1a1e1e, rough: 0.85, tile: 2.4, pom: 0.03, bump: 0.7, cut: false, fine: true, detail: S.tier, finish: { weather: 0.3 }, hook: {
    key: 'fieldsoil', uniforms: { ...G, uFar: { value: far } }, vpars: 'varying vec3 vW;', vert: 'vW=(modelMatrix*vec4(position,1.)).xyz;',
    pars: 'uniform sampler2D uTex; uniform float uFar, uT; varying vec3 vW; vec4 n1; float lx, fur;\n',
    surf: `lx=vW.x-sin((vW.z-(${Z0}.))/${LEN}.*4.2)*7.; float row=abs(fract(lx/${ROW}+.5)-.5)*${ROW};
      n1=texture2D(uTex,vW.xz*.05); vec4 n2=texture2D(uTex,vW.xz*.4);
      fur=smoothstep(.3,1.6,row);
      diffuseColor.rgb*=(.5+n1.r)*(.8+.4*n2.g)*mix(1.3,.6,fur);
      roughnessFactor=clamp(roughnessFactor*mix(1.1,.85,smoothstep(.5,.8,n1.a*.6+n2.r*.3+fur*.3)),.5,1.);`,
    emit: `{ float d=length(vW-cameraPosition); vec2 c=vec2(lx/${ROW},vW.z/1.6); vec2 id=floor(c), f=fract(c)-.5;
        float h=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453); float px=length(fwidth(c));
        float dot_=(1.-smoothstep(.1,.3+px,length(f*vec2(1.6,1.)+vec2(h-.5,0.)*.4)))*step(.25,h);
        float e=mix(dot_,.12,smoothstep(.4,1.5,px));
        totalEmissiveRadiance+=vec3(1.,.28,.12)*e*smoothstep(uFar*.6,uFar,d)*.3+vec3(.5,.1,.05)*(1.-fur)*.03*n1.r; }` } }));
  const g = S.keep(new THREE.PlaneGeometry(900, 900, 1, 1).rotateX(-Math.PI / 2)), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 900, uv.getY(i) * 900);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(0, 0, 60); mesh.userData.noGI = true; S.root.add(mesh);
}

// The crop is refilled around the camera every few metres, so bounce light is solved once from a
// stand-in that is never drawn: the ground and a glowing block for each bed and column.
function bounceProxy(S, layout, box) {
  if (S.fb || !S.q.gi) return;
  const [x0, , z0, x1, , z1] = box, inside = t => t.p[0] > x0 && t.p[0] < x1 && t.p[2] > z0 && t.p[2] < z1;
  const hidden = o => S.keep(new THREE.MeshStandardMaterial({ ...o, colorWrite: false, depthWrite: false }));
  const ground = new THREE.Mesh(S.keep(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2)), hidden({ color: 0x303434 }));
  ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const list = [...layout.colA, ...layout.colB].filter(inside).map(t => [t, 1.2, 7 * t.s]).concat(layout.bed.filter(inside).map(t => [t, 1.4, 2.6]));
  const step = Math.ceil(list.length / 256) || 1, some = list.filter((_, i) => i % step === 0);
  const crop = S.keep(new THREE.InstancedMesh(S.keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), hidden({ color: 0x302420, emissive: new THREE.Color(0.5, 0.14, 0.05) }), Math.max(1, some.length)));
  const M = new THREE.Matrix4();
  some.forEach(([t, w, h], i) => crop.setMatrixAt(i, M.makeScale(w, h, w * 2).setPosition(t.p[0], 0, t.p[2])));
  crop.count = some.length;
  for (const o of [ground, crop]) { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.userData.pom = false; o.userData.finish = false; o.userData.contact = false; S.root.add(o); }
}

const parts = node => { const out = []; node.updateMatrixWorld(true); node.traverse(c => { if (c.isMesh) out.push(c); }); return out; };
const hangs = node => { const s = node?.userData.s; return s ? JSON.parse(s) : []; };

export async function build(ctx) {
  const G = { uT: { value: 0 }, uTex: { value: TX.noise4() }, uFlash: { value: 0 } };
  const S = await stage(ctx, 'tr-fields', { rt: {
    chitin: S => hide(S, G, 'c', { kind: 'chitin', color: 0x24282a, rough: 0.42, rim: [0x70a0a8, 0.09], under: [0xff5a30, 0.06], tile: 1.4, pom: 0.025, side: THREE.DoubleSide }),
    hose: S => hide(S, G, 'h', { kind: 'hose', color: 0x463e38, rough: 0.55, rim: [0x70a0a8, 0.06], under: [0xff5a30, 0.05], scale: 0.8, tile: 0.6, pom: 0.012, bump: 0.7, vein: 0.3 }),
    iron: S => hide(S, G, 'i', { kind: 'iron', color: 0x4a4c4a, rough: 0.42, metal: 1, rim: [0x80a8b0, 0.1], under: [0xff5a30, 0.04], scale: 0.7, vein: 0.2 }),
    armour: S => hide(S, G, 'a', { kind: 'plating', color: 0x4a4c4a, rough: 0.45, metal: 1, rim: [0x80a8b0, 0.1], under: [0xff5a30, 0.04], scale: 0.7, tile: 2, pom: 0.03, vein: 0.2 }),
    fetus: fleshMat,
    cord: () => Object.assign(new THREE.MeshStandardMaterial({ name: 'cord', color: 0x1a0c0a, roughness: 0.5, metalness: 0, emissive: new THREE.Color(0.03, 0.008, 0.005) }), { userData: { finish: false } }),
  } });
  const tier = Math.min(4, S.q.detail ?? 2), pick = a => a[tier];
  S.ambient({ sky: 0x7a949c, ground: 0x2a1c1a, hemi: 1.0, env: 0.3, fog: [0x2a3c40, 0.02], sun: { dir: [-0.3, 0.7, 0.6], color: 0xb0c8d0, i: 1.0, shadow: false } });
  const sky = stormSky(S, { dir: [-0.15, 0.14, 1], gap: [0.6, 0.1], dark: 0x020404, lit: 0x0c181a, horizon: 0x2c4446, glowK: 0.12, glow: 0x80b8c0, cover: 0.8, haze: 0.22, fogBelow: true });
  const far = pick([55, 80, 100, 130, 150]), near = pick([0, 12, 18, 26, 32]);
  soil(S, G, far);

  // ---- instanced crop, refilled around the camera with the detailed model up close
  const layout = scatter(tier), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), L4 = new THREE.Matrix4();
  if (S.def.env.giBox) bounceProxy(S, layout, S.def.env.giBox);
  const compose = (t, o = new THREE.Matrix4()) => { E.set(0, t.yaw || 0, 0); Q.setFromEuler(E); Array.isArray(t.s) ? Sc.fromArray(t.s) : Sc.setScalar(t.s ?? 1); return o.compose(P.fromArray(t.p), Q, Sc); };
  const pool = (geo, mat, cap) => { const im = S.keep(new THREE.InstancedMesh(geo, mat, Math.max(1, cap))); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = false; im.userData.noGI = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.root.add(im); return im; };
  const put = (im, a) => { if (im.count < im.instanceMatrix.count) { im.instanceMatrix.array.set(a, im.count * 16); im.count++; } };
  const flush = im => { im.instanceMatrix.needsUpdate = true; im.visible = im.count > 0; };
  const proto = name => { const n = S.node(name); if (!n) return null; n.removeFromParent(); return { parts: parts(n), sacs: hangs(n) }; };
  const r = TX.rng(9);
  const sacXf = (base, s, i, out) => { E.set(0, r() * 6.28, 0); Q.setFromEuler(E); const k = s[i + 3]; L4.compose(P.set(s[i], s[i + 1], s[i + 2]), Q, Sc.set(k, k, k)); return out.multiplyMatrices(base, L4); };

  // Per kind: reach of the detailed model and of the cheap one (multiples of near and far), and how many detailed copies.
  const RANGE = { colA: [1, 0.8, 8], colB: [1, 0.8, 8], bed: [0.8, 1, 10], creep: [0, 0.5, 0], arch: [2.2, 1.4, 1], rack: [1.5, 1.1, 3], pump: [0, 1.2, 0], litter: [0, 0.4, 0] };
  const kinds = [];
  for (const [name, list] of Object.entries(layout)) {
    if (!RANGE[name]) continue;
    const [nk, fk, cap] = RANGE[name], hi = proto(name), lo = proto(name + 'lo') || hi;
    const items = list.map(t => { const b = compose(t), src = (lo.sacs.length ? lo : hi).sacs, sacs = new Float32Array(src.length * 4); for (let i = 0; i < src.length; i += 4) sacXf(b, src, i, M4).toArray(sacs, i * 4); return { x: t.p[0], z: t.p[2], m: Float32Array.from(b.elements), sacs }; });
    items.sort((a, b) => a.z - b.z);
    const mk = (pr, c) => pr.parts.map(p => pool(p.geometry, p.material, c));
    kinds.push({ items, near: near * nk, far: far * fk, hi: cap && near ? mk(hi, Math.round(cap * (tier > 2 ? 1.6 : tier < 2 ? 0.6 : 1))) : [], lo: mk(lo, Math.min(items.length, 700)), big: name === 'arch' || name === 'pump' });
  }
  const gHi = S.keep(sacGeo(12, 9)), gMid = S.keep(sacGeo(7, 5)), gLo = S.keep(sacGeo(4, 3));
  const solid = sacMat(S, G, 'solid'), clear = sacMat(S, G, 'clear'), fluid = sacMat(S, G, 'fluid');
  const sacsNear = pool(gHi, clear, pick([1, 8, 16, 28, 40])), sacsMid = pool(gMid, solid, pick([120, 300, 450, 700, 900])), sacsFar = pool(gLo, solid, pick([500, 900, 1400, 2000, 2600]));
  const lining = pool(gMid, fluid, sacsNear.instanceMatrix.count);
  sacsNear.renderOrder = 2;
  const flo = proto('fetuslo'), babies = flo.parts.map(p => pool(p.geometry, p.material, sacsNear.instanceMatrix.count));
  const clearR = pick([0, 6, 9, 12, 14]), midR = pick([12, 20, 28, 40, 50]);
  const all = [...kinds.flatMap(k => [...k.hi, ...k.lo]), sacsNear, lining, sacsMid, sacsFar, ...babies];
  const last = new THREE.Vector3(1e9, 0, 0), fwd = new THREE.Vector3(), lastF = new THREE.Vector3();
  const refill = cam => {
    for (const im of all) im.count = 0;
    for (const k of kinds) for (const it of k.items) {
      const dx = it.x - cam.x, dz = it.z - cam.z; if (dz < -k.far) continue; if (dz > k.far) break;
      const d = Math.hypot(dx, dz); if (d > k.far) continue;
      const ahead = dx * fwd.x + dz * fwd.z;
      if (ahead < (k.big ? -25 : -6) || (!k.big && d > 10 && ahead < d * 0.5)) continue;
      const set = d < k.near && k.hi.length && k.hi[0].count < k.hi[0].instanceMatrix.count ? k.hi : k.lo;
      for (const im of set) put(im, it.m);
      const A = it.sacs;
      for (let i = 0; i < A.length; i += 16) {
        const sd = Math.hypot(A[i + 12] - cam.x, A[i + 13] - cam.y, A[i + 14] - cam.z), a = A.subarray(i, i + 16);
        if (sd < clearR && sacsNear.count < sacsNear.instanceMatrix.count) { put(sacsNear, a); put(lining, a); for (const b of babies) put(b, a); }
        else if (sd < midR && sacsMid.count < sacsMid.instanceMatrix.count) put(sacsMid, a);
        else if (sd < far * 0.6 || (i >> 4) & 1) put(sacsFar, a);
      }
    }
    for (const im of all) flush(im);
  };

  // ---- the column the scene opens on
  const hero = S.node('hero'), hs = hangs(hero), fhi = proto('fetus'), jack = proto('jack');
  hero.position.fromArray(HERO);
  const heroSacs = new THREE.Group(); heroSacs.position.fromArray(HERO); heroSacs.userData.contact = false; S.root.add(heroSacs);
  const gHero = S.keep(sacGeo(28, 20)), veil = sacMat(S, G, 'clear', 0.4);
  for (let i = 0; i < hs.length; i += 4) {
    const g = new THREE.Group(); g.position.set(hs[i], hs[i + 1], hs[i + 2]); g.scale.setScalar(hs[i + 3]); g.rotation.y = i ? i * 1.3 : HERO_YAW; heroSacs.add(g);
    for (const p of (i ? flo : fhi).parts) g.add(new THREE.Mesh(p.geometry, p.material));
    if (!i) for (const p of jack.parts) g.add(new THREE.Mesh(p.geometry, p.material));
    g.add(new THREE.Mesh(i ? gMid : gHero, fluid));
    const s = new THREE.Mesh(i ? gHi : gHero, i ? clear : veil); s.renderOrder = 2; g.add(s);
  }
  S.light([HERO_SAC[0] + HERO_VIEW[0] * 0.6 + 0.6, HERO_SAC[1] + 0.5, HERO_SAC[2] + HERO_VIEW[1] * 0.6 - 0.3], 0xff9060, 0.3, 3, { bounce: 0 });
  S.light([HERO[0] + 1.5, 6.5, HERO[2] + 3], 0x70c0c8, 12, 14, { bounce: 0 });

  // ---- tenders working the thicket
  const tp = proto('tender'), tenders = layout.tender.slice(0, pick([3, 6, 10, 10, 10]));
  const tms = tp.parts.map(p => pool(p.geometry, p.material, tenders.length));

  // ---- harvesters
  const hp = proto('harvester'), hlo = proto('harvlo');
  // Cold light breaking through the cloud deck over the rows.
  for (const [u, dx] of [[0.3, -14], [0.55, 16], [0.15, 12], [0.8, -18], [1.1, 20], [0.45, -30]]) {
    const p = beside(u, dx, 60); S.beam(p, [p[0] + 12, 0, p[2] - 25], { r0: 3, radius: 9, color: 0x70b0b8, intensity: 1.2, raw: true, density: 0.06, falloff: 0.9, soft: 1, noise: 0.7, noiseScale: 0.12 });
  }
  const beamGeo = S.keep(new THREE.CylinderGeometry(0.4, 4, 26, 20, 1, true).translate(0, -13, 0));
  const beamMat = S.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(1, 0.93, 0.8).multiplyScalar(0.16) } },
    vertexShader: 'varying float vA; varying float vF; void main(){ vA=-position.y/26.; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 c; varying float vA; varying float vF; void main(){ gl_FragColor=vec4(c*vF*vF*(1.-vA)*(1.-vA)*smoothstep(0.,.03,vA),1.); }' }));
  beamMat.userData.atmosphere = false;
  const harv = [];
  const makeHarv = (pr, parent, lit) => {
    const w = new THREE.Group(); w.userData.contact = false; parent.add(w);
    for (const p of pr.parts) { const m = new THREE.Mesh(p.geometry, p.material); m.userData.noGI = true; w.add(m); }
    if (pr.sacs.length) { const im = S.keep(new THREE.InstancedMesh(gMid, solid, pr.sacs.length / 4)); for (let i = 0; i < pr.sacs.length; i += 4) im.setMatrixAt(i / 4, sacXf(new THREE.Matrix4(), pr.sacs, i, M4)); im.computeBoundingSphere(); w.add(im); }
    S.sprite([0, -0.9, 7], 0x70e0ff, 5, 0.5, w);
    const piv = new THREE.Group(); piv.position.set(0, -2.5, 5.9); w.add(piv);
    // The searchlight is a true volume where the tier allows, otherwise a soft cone. Its lamp stays out
    // of the haze, or the renderer would hang a second, far brighter cone on it.
    const vol = lit && !S.fb && S.q.vol ? S.R.addVolume({ type: 'cone', parent: piv, pos: [0, 0, 0], target: [0, -26, 0], r0: 0.5, radius: 5, color: 0xfff0d8, intensity: 2.6, density: 0.12, soft: 0.9, falloff: 1.5, noise: 0.5, noiseScale: 0.3, aniso: 0.3 }) : null;
    if (lit) { if (!vol) piv.add(new THREE.Mesh(beamGeo, beamMat)); S.sprite([0, 0, 0], 0xfff0d0, 4, 0.8, piv); }
    const h = { w, piv, vol, light: lit ? S.light([0, 10, 0], 0xffe8c8, 120, 40, { target: [0, 0, 0], angle: 0.3, penumbra: 0.8, beam: false, bounce: 0, specular: 0.2, volumetric: 0 }) : null, fill: lit ? S.light([0, 10, 0], 0x80c0c8, 40, 18, { bounce: 0, volumetric: 0.2 }) : null };
    harv.push(h); return h;
  };
  for (const [u, dx, y, yaw, s] of HARVESTERS) { const h = Object.assign(makeHarv(tier ? hp : hlo, S.root, true), { home: beside(u, dx, y), yaw }); h.w.scale.setScalar(s); }
  const distant = [[1.0, -50, 22, 2.2, 1.4], [1.4, 45, 26, -2.4, 1.6], [1.7, -35, 30, 2.8, 1.8], [1.9, 80, 30, -2, 1.8], [0.8, 70, 22, -1.8, 1.3], [2.1, 15, 36, 3, 2.2], [1.5, -90, 30, 2, 1.8]].slice(0, pick([2, 4, 6, 7, 7]));
  for (const [u, dx, y, yaw, s] of distant) { const h = makeHarv(hlo, S.root, false); h.home = beside(u, dx, y); h.yaw = yaw; h.w.scale.setScalar(s); }


  // ---- light that travels with the camera
  // A broad source, so a sac it passes close to is never scorched.
  const warm = S.light([0, 2, 0], 0xff7040, 8, 16, { bounce: 0, volumetric: 0.3, radius: 3 });
  const cold = S.light([0, 14, 0], 0x80c0c8, 40, 34, { bounce: 0, volumetric: 0.3 });
  const fl = S.fb ? S.light([0, 80, 100], 0xb0d0ff, 5000, 400, { fixed: true }) : null; fl?.set(0);
  lightning(S, { sky, light: fl, power: 0.3, where: (c, cam) => [c.boltX || 0, 120, 0, cam.z + 200, 1.2] });

  const gates = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(TX.once('gatering2', () => new THREE.TorusGeometry(1.3, 0.025, 6, 48)), S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 0.55), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }))); m.visible = false; S.root.add(m); return m; });
  const fog = []; for (let i = 0; i < 16; i++) { const p = fieldPath(i / 12); fog.push([p[0] + (i % 2 ? 1 : -1) * (14 + r() * 30), 3, p[2] + 20, 30 + r() * 25]); }
  S.haze(fog, 0x3a5458, 0.3);
  if (fxFallback(S.V)) drift(S, 300, 0xa0b0b0, 0.04, 30, [0.5, -0.3, 0]);

  const A = new THREE.Vector3(), B = new THREE.Vector3();
  S.onReset(() => last.set(1e9, 0, 0));
  S.on((dt, rdt, g, c) => {
    G.uT.value += dt; G.uFlash.value = sky.flash.value * 0.5;
    if (!S.fb && S.R.fxLight?.fogDensity) sky.hor.value.fromArray(S.R.fxLight.fog);
    const cam = S.R.camera.position; S.R.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    if (cam.distanceToSquared(last) > 4 || fwd.dot(lastF) < 0.97) { last.copy(cam); lastF.copy(fwd); refill(cam); }
    hero.visible = heroSacs.visible = cam.z < HERO[2] + 30;
    const lx = laneX(cam.z + 12);
    warm?.move(lx, 1.2, cam.z + 8); cold?.move(lx + 6, 16, cam.z + 16);
    for (const im of tms) im.count = 0;
    tenders.forEach((t, i) => {
      if (t.p[2] - cam.z > 40 || t.p[2] - cam.z < -5) return;
      const ph = S.t * 0.4 + i * 1.7; E.set(Math.sin(ph * 2) * 0.1, t.yaw + Math.sin(ph) * 0.5, 0, 'YXZ'); Q.setFromEuler(E);
      M4.compose(P.set(t.p[0] + Math.sin(ph) * 0.5, t.p[1] + Math.sin(ph * 1.7) * 0.4, t.p[2] + Math.cos(ph * 0.8) * 0.8), Q, Sc.setScalar(t.s));
      for (const im of tms) put(im, M4.elements);
    });
    E.order = 'XYZ'; for (const im of tms) flush(im);
    harv.forEach((h, i) => {
      const t = S.t + i * 7;
      // Creep along their heading, never far from their station.
      const adv = Math.sin(t * 0.08) * 2.5;
      h.w.position.set(h.home[0] + Math.sin(h.yaw) * adv, h.home[1] + Math.sin(t * 0.6) * 0.6, h.home[2] + Math.cos(h.yaw) * adv);
      h.w.rotation.set(Math.sin(t * 0.4) * 0.04, h.yaw + Math.sin(t * 0.2) * 0.12, Math.sin(t * 0.5) * 0.05, 'YXZ');
      h.w.visible = h.home[2] > cam.z - 30 && (h.light === null || h.home[2] < cam.z + 110);
      h.piv.rotation.set(-0.75 + Math.sin(t * 0.5) * 0.15, 0, Math.sin(t * 0.7) * 0.35);
      if (h.light) {
        h.w.updateMatrixWorld(true); h.piv.getWorldPosition(A); B.set(0, -20, 0); h.piv.localToWorld(B);
        if (h.vol) h.vol.enabled = h.w.visible;
        h.light.move(A.x, A.y, A.z); h.light.l.target?.position.copy(B); h.light.set(h.w.visible ? 1 : 0);
        B.set(5, 6, 12); h.w.localToWorld(B); h.fill?.move(B.x, B.y, B.z); h.fill?.set(h.w.visible ? 1 : 0);
      }
    });
    let shown = 0;
    gates.forEach((m, i) => { const q = c.gates?.[i]; m.visible = !!q && !q.done && shown < 2; if (m.visible) { shown++; m.position.fromArray(q.pos); m.scale.setScalar(1 + Math.sin(S.t * 4) * 0.05); m.material.opacity = 0.22 * Math.min(1, Math.max(0, (m.position.distanceTo(cam) - 2) / 10)); } });
  });
  return S.done();
}
