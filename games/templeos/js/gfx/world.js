// Terrain, water and scanned PBR surfaces.
import * as THREE from './three.js';
import { tex, ready } from './assets.js';
import { U } from './models.js';
import { SKIES } from './skies.js';

// metres covered by one tile of each scan
const TILE = { sand: 4, sandrock: 5, grass: 3, meadow: 30, dirt: 4, rock: 6, cliff: 14, snow: 5, ashlar: 3.2, castle: 3.5, flag: 3, marble: 3, asphalt: 5, cedar: 2.5, wood: 1.5, planks: 2.5, concrete: 4, court: 4, cobble: 3 };

const cache = new Map();
/** Scanned material. Geometry UVs are expected in metres. */
export function surface(name, o = {}) {
  const key = name + JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const map = tex(name), nrm = tex(name + '_n', { srgb: false });
  const m = new THREE.MeshStandardMaterial({ map, color: o.color ?? 0xffffff, roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide });
  if (o.gain) m.color.multiplyScalar(o.gain);
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  const tile = o.tile || TILE[name] || 3, bump = o.bump ?? 1;
  m.userData.ready = ready(map, nrm); m.userData.keep = true;
  m.customProgramCacheKey = () => 'surf' + (o.tri ? 't' : '') + (o.macro ? 'm' : '');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tN: { value: nrm }, uTile: { value: 1 / tile }, uBump: { value: bump }, uRK: { value: o.rk ?? 1 }, uDesat: { value: o.desat ?? 0 }, tNoise: { value: tex('noise', { srgb: false }) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);');
    sh.fragmentShader = (o.tri ? '#define TRI\n' : '') + (o.macro ? '#define MACRO\n' : '') + sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D tN,tNoise; uniform float uTile,uBump,uRK,uDesat;')
      .replace('#include <map_fragment>', `
        #ifdef TRI
        vec3 an=abs(vWN); vec2 sUV=(an.y>an.x&&an.y>an.z?vWP.xz:an.x>an.z?vWP.zy:vWP.xy)*uTile;
        #else
        vec2 sUV=vMapUv*uTile;
        #endif
        vec3 alb=texture2D(map,sUV).rgb; vec3 nt=texture2D(tN,sUV).rgb;
        #ifdef MACRO
        float mc=texture2D(tNoise,vWP.xz*.013+vWP.y*.01).r; alb*=.75+.5*mc;
        #endif
        alb=mix(alb,vec3(dot(alb,vec3(.3,.59,.11))),uDesat);
        diffuseColor.rgb*=alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(nt.b*roughness*uRK,.04,1.);')
      .replace('#include <normal_fragment_maps>', `{
        vec2 n=(nt.rg*2.-1.)*uBump; vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(sUV),s1=dFdy(sUV);
        vec3 p1=cross(q1,normal),p0=cross(normal,q0); vec3 T=p1*s0.x+p0*s1.x,B=p1*s0.y+p0*s1.y;
        float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); normal=normalize(normal+(T*n.x-B*n.y)*im); }`);
  };
  cache.set(key, m); return m;
}

/** Box whose UVs are in metres. */
export function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0], uv.getY(k) * dims[f][1]); }
  return g;
}
export function block(parent, mat, w, h, d, x, y, z, ry = 0) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
/** Merge many static boxes that share a material into one mesh. */
export function blocks(parent, mat, list, shadow = true) {
  const n = list.length, pos = new Float32Array(n * 72), nrm = new Float32Array(n * 72), uv = new Float32Array(n * 48), idx = new (n * 24 > 65535 ? Uint32Array : Uint16Array)(n * 36), m = new THREE.Matrix4(), e = new THREE.Euler();
  list.forEach((b, i) => {
    const g = boxGeo(b.w, b.h, b.d); g.applyMatrix4(m.makeRotationFromEuler(e.set(b.rx || 0, b.ry || 0, b.rz || 0)).setPosition(b.x, b.y, b.z));
    pos.set(g.attributes.position.array, i * 72); nrm.set(g.attributes.normal.array, i * 72); uv.set(g.attributes.uv.array, i * 48);
    for (let k = 0; k < 36; k++) idx[i * 36 + k] = g.index.array[k] + i * 24; g.dispose();
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
export function plane(parent, mat, w, d, y = 0, x = 0, z = 0) {
  const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
}

export const GROUNDS = {
  desert: { a: 'sand', b: 'sandrock', c: 'cliff', ta: [1.15, 1.0, .82], tb: [1.1, .95, .8], tc: [1.1, .9, .75], mix: .45 },
  grass: { a: 'grass', b: 'meadow', c: 'rock', ta: [.55, .95, .5], tb: [.6, .95, .55], tc: [1, 1, 1], mix: .5 },
  dry: { a: 'meadow', b: 'dirt', c: 'rock', ta: [1.1, 1.0, .75], tb: [1, .95, .9], tc: [1, .95, .9], mix: .35 },
  snow: { a: 'snow', b: 'snow', c: 'rock', ta: [1.1, 1.12, 1.18], tb: [1, 1.02, 1.1], tc: [.8, .8, .85], mix: .3, slope: .62 },
  dirt: { a: 'dirt', b: 'grass', c: 'rock', ta: [1, .95, .9], tb: [.8, .95, .65], tc: [1, 1, 1], mix: .4 },
  alpine: { a: 'grass', b: 'meadow', c: 'rock', ta: [.7, .95, .6], tb: [.8, .95, .7], tc: [.95, .95, 1], mix: .5, snow: 90, sand: 2 },
  stone: { a: 'flag', b: 'flag', c: 'castle', ta: [1, 1, 1], tb: [.9, .9, .9], tc: [1, 1, 1], mix: .3 },
};

/** Heightfield. h(x,z) in metres; optional mask(x,z)->0..1 paints layer b (paths, scorch). */
export function terrain({ size = 400, seg = 128, h = () => 0, kind = 'grass', mask, cx = 0, cz = 0, over = {}, skirt = 0 }) {
  const G = { ...GROUNDS[kind], ...over };
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, mk = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    if (skirt) { // stretch the rim outward so the horizon is filled cheaply
      const f = v => { const t = Math.abs(v) / (size / 2); return Math.sign(v) * (t < .7 ? t / .7 * .5 : .5 + ((t - .7) / .3) ** 2 * skirt) * size / 2; };
      x = f(x); z = f(z);
    }
    x += cx; z += cz; p.setXYZ(i, x, h(x, z), z); if (mask) mk[i] = mask(x, z);
  }
  g.setAttribute('aMask', new THREE.BufferAttribute(mk, 1)); g.computeVertexNormals();
  const T = [G.a, G.b, G.c].flatMap(n => [tex(n), tex(n + '_n', { srgb: false })]);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.customProgramCacheKey = () => 'terrain';
  const v3 = a => ({ value: new THREE.Vector3(...a) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      tA: { value: T[0] }, tAn: { value: T[1] }, tB: { value: T[2] }, tBn: { value: T[3] }, tC: { value: T[4] }, tCn: { value: T[5] }, tNoise: { value: tex('noise', { srgb: false }) },
      uTa: v3(G.ta), uTb: v3(G.tb), uTc: v3(G.tc), uSc: v3([1 / (TILE[G.a] * 1.5), 1 / (TILE[G.b] * (TILE[G.b] > 10 ? 1 : 1.7)), 1 / (TILE[G.c] * 2)]),
      uMix: { value: new THREE.Vector4(G.mix, G.slope ?? .72, G.snow ?? 1e5, G.sand ?? -1e5) },
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMask; varying vec3 vWP; varying vec3 vWN; varying float vMask;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP=transformed; vWN=objectNormal; vMask=aMask;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; varying vec3 vWN; varying float vMask; uniform sampler2D tA,tAn,tB,tBn,tC,tCn,tNoise; uniform vec3 uTa,uTb,uTc,uSc; uniform vec4 uMix;`)
      .replace('#include <map_fragment>', `
        vec3 N0=normalize(vWN); float dist=length(vViewPosition);
        vec3 nz=texture2D(tNoise,vWP.xz*.004).rgb, nz2=texture2D(tNoise,vWP.xz*.031).rgb;
        float far=smoothstep(20.,160.,dist);
        vec2 ua=vWP.xz*uSc.x, ub=vWP.xz*uSc.y;
        mat2 rot=mat2(.8,.6,-.6,.8);
        vec3 A=mix(texture2D(tA,ua).rgb,texture2D(tA,rot*ua*.23).rgb,.35+.4*far)*uTa;
        vec3 B=mix(texture2D(tB,ub).rgb,texture2D(tB,rot*ub*.31).rgb,.3+.4*far)*uTb;
        vec3 an=texture2D(tAn,ua).rgb, bn=texture2D(tBn,ub).rgb;
        float k=clamp(smoothstep(.62-uMix.x*.4,.72-uMix.x*.4+.1,nz.r*.7+nz2.g*.3)+vMask,0.,1.);
        vec3 alb=mix(A,B,k); vec3 nt=mix(an,bn,k);
        vec2 cuv=abs(N0.x)>abs(N0.z)?vWP.zy:vWP.xy; cuv*=uSc.z;
        vec3 Cc=mix(texture2D(tC,cuv).rgb,texture2D(tC,cuv*.21).rgb,.5)*uTc; vec3 cn=texture2D(tCn,cuv).rgb;
        float r=smoothstep(uMix.y+.08,uMix.y-.08,N0.y+(nz2.r-.5)*.15);
        float beach=smoothstep(uMix.w+1.5,uMix.w,(vWP.y+(nz2.g-.5)*2.));
        alb=mix(alb,vec3(.42,.36,.26)*(.7+.6*nz2.r),beach);
        alb=mix(alb,Cc,r); nt=mix(nt,cn,r);
        float sn=smoothstep(uMix.z,uMix.z+15.,vWP.y+(nz.g-.5)*40.)*(1.-r*.6);
        alb=mix(alb,vec3(.85,.88,.95),sn);
        alb*=.78+.44*nz.b;
        diffuseColor.rgb=alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(nt.b,.75,1.);')
      .replace('#include <normal_fragment_maps>', `{ vec2 n=(nt.rg*2.-1.)*(.9-far*.6); vec3 wn=normalize(N0+vec3(n.x,0.,-n.y)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.ready = ready(...T, tex('noise', { srgb: false }));
  return mesh;
}

/** Water surface with scrolling normals, fresnel sky reflection and sun glitter. */
export function water(env, { size = 4000, y = 0, deep = [.01, .05, .07], shallow = [.05, .2, .2], scale = 1, seg = 1, waves = 0, opacity = 1, flow = [1, .6] } = {}) {
  const S = env.E.sky ? SKIES[env.E.sky] : null;
  const hor = new THREE.Color(...env.look.fogC), zen = S ? new THREE.Color(...S.zen).multiplyScalar(env.E.gain || 1) : hor.clone();
  const m = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: { tW: { value: tex('water_n', { srgb: false }) }, tNoise: { value: tex('noise', { srgb: false }) }, uTime: U.uTime, uSunD: { value: env.dir }, uSunC: { value: env.sunC.clone().multiplyScalar(env.E.I) },
      uHor: { value: hor }, uZen: { value: zen }, uDeep: { value: new THREE.Color(...deep) }, uShal: { value: new THREE.Color(...shallow) }, uK: { value: new THREE.Vector4(scale, waves, opacity, env.E.I * .3 + .05) }, uFlow: { value: new THREE.Vector2(...flow) } },
    vertexShader: `uniform float uTime; uniform vec4 uK; varying vec3 vW;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); w.y+=uK.y*(sin(w.x*.08+uTime)+sin(w.z*.11+uTime*1.3)*.7); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tW,tNoise; uniform float uTime; uniform vec3 uSunD,uSunC,uHor,uZen,uDeep,uShal; uniform vec4 uK; uniform vec2 uFlow; varying vec3 vW;
      void main(){ vec3 V=cameraPosition-vW; float L=length(V); V/=L; vec2 p=vW.xz/uK.x; vec2 f=uFlow*uTime;
        vec2 n=(texture2D(tW,p*.05+f*.02).xy-.5)+(texture2D(tW,p*.13-f.yx*.03).xy-.5)*.8+(texture2D(tW,p*.011+f*.008).xy-.5)*1.2;
        n*=mix(.42,.12,smoothstep(20.,700.,L/uK.x));
        vec3 N=normalize(vec3(n.x,1.,n.y)); float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
        vec3 R=reflect(-V,N); R.y=abs(R.y);
        vec3 sky=mix(uHor,uZen,pow(R.y,.5));
        float nz=texture2D(tNoise,p*.004).r;
        vec3 body=mix(uDeep,uShal,clamp(nz*.8+(n.x)*.5,0.,1.))*uK.w*2.;
        float s=max(dot(R,uSunD),0.);
        vec3 c=mix(body,sky,min(fr,.85))+uSunC*(pow(s,900.)*8.+pow(s,120.)*.12);
        gl_FragColor=vec4(c,mix(uK.z,1.,fr)); }`,
  });
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = y; return mesh;
}
