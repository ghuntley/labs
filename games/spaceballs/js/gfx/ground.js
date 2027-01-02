// Terrain, water and wind-blown grass.
import * as THREE from './three.js';
import { adopt } from './seams.js';
import { tex } from '../app/assets.js';
import { patch, U, settings, noiseTexture, RELIEF, MARCH, POM_TIERS, hasRelief, loadLayers, gainOf, mapsOf } from './materials.js';
import { ALBEDO } from './baked.js';
import { canon } from './library.js';
import { rng } from '../core/util.js';

const known = (n, d) => (ALBEDO[canon(n)] ? canon(n) : d);
const sandy = n => mapsOf(n) === 'dune';

let flat = null;
const flatH = () => { if (!flat) { flat = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); flat.needsUpdate = true; } return flat; };

const warpGrid = (t, inn, size) => { const s = Math.sign(t), u = Math.abs(t); return s * (u < 0.6 ? (u / 0.6) * inn : inn + ((u - 0.6) / 0.4) ** 2.2 * (size - inn)); };

// Height of the terrain mesh itself, which cuts across the function it samples. Lets decals lie on it.
export function terrainSurface({ height, cx = 0, cz = 0, size = 1600, inner = 120, innerZ = inner, n = 160 }) {
  const N = settings.detail ? n : Math.round(n * 0.6);
  const axis = (c, inn) => Float64Array.from({ length: N + 1 }, (_, i) => c + warpGrid(i / N * 2 - 1, inn, size));
  const X = axis(cx, inner), Z = axis(cz, innerZ), H = new Map();
  const at = (i, j) => { const k = j * (N + 1) + i; let h = H.get(k); if (h === undefined) H.set(k, (h = height(X[i], Z[j]))); return h; };
  const cell = (A, v) => { let a = 0, b = N - 1; while (a < b) { const m = (a + b + 1) >> 1; if (A[m] <= v) a = m; else b = m - 1; } return a; };
  return (x, z) => {
    const i = cell(X, x), j = cell(Z, z), u = (x - X[i]) / (X[i + 1] - X[i]), v = (z - Z[j]) / (Z[j + 1] - Z[j]);
    const b = at(i, j + 1), c = at(i + 1, j);
    return u + v <= 1 ? b * v + c * u + at(i, j) * (1 - u - v) : b * (1 - u) + c * (1 - v) + at(i + 1, j + 1) * (u + v - 1);
  };
}

// A grid that is dense near the focus path and sparse toward the horizon.
export async function terrain({ height, cx = 0, cz = 0, size = 1600, inner = 120, innerZ = inner, n = 160, a = 'grass', b = 'dirt', rock = 'rock', tintA, tintB, tintR, scale = 1, mask, snow = 0, relief = 1, slope: slopeAt, shadow }) {
  const det = settings.detail, maps = settings.maps;
  a = known(a, 'sand'); b = known(b, a); rock = known(rock, 'rock');
  const dunes = sandy(a);
  const tier = hasRelief(a) || hasRelief(b) ? POM_TIERS[settings.pom] : null;
  const hmap = n => (hasRelief(n) ? tex(`gfx/tex/${mapsOf(n)}_h.webp`, { srgb: false }) : flatH());
  const [ha, hb] = tier ? await Promise.all([hmap(a), hmap(b), loadLayers()]) : [null, null];
  const freq = (dunes ? 0.22 : 0.28) / scale;
  const depth = tier ? Math.min(dunes ? 0.09 : 0.07, (Math.max(RELIEF[a] || 0, RELIEF[b] || 0) * (dunes ? 1.1 : 0.8) * relief) / freq) : 0;
  const T = n => `gfx/tex/${mapsOf(n)}`;
  const [ta, tb, tr, na, nr] = await Promise.all([tex(`${T(a)}.webp`), tex(`${T(b)}.webp`), tex(`${T(rock)}.webp`), maps ? tex(`${T(a)}_n.webp`, { srgb: false }) : null, maps ? tex(`${T(rock)}_n.webp`, { srgb: false }) : null]);
  const N = det ? n : Math.round(n * 0.6);
  const warp = (t, inn) => warpGrid(t, inn, size);
  const cnt = (N + 1) * (N + 1), P = new Float32Array(cnt * 3), Mk = new Float32Array(cnt);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = cx + warp(i / N * 2 - 1, inner), z = cz + warp(j / N * 2 - 1, innerZ), k = j * (N + 1) + i;
    P[k * 3] = x; P[k * 3 + 1] = height(x, z); P[k * 3 + 2] = z; Mk[k] = mask ? mask(x, z) : -1;
  }
  const I = new Uint32Array(N * N * 6); let o = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; I.set([k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2], o); o += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('mask', new THREE.BufferAttribute(Mk, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeVertexNormals();
  const c = (t, nme, soft = 0) => (Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t ?? 0xffffff)).lerp(new THREE.Color(1, 1, 1), soft).multiply(new THREE.Color(...gainOf(nme)));
  const same = dunes && mapsOf(a) === mapsOf(b) ? 0.6 : 0; // one sand, gently varied
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const sl = slopeAt ?? (dunes ? 0.72 : 0.82);
  patch(mat, 'terrain' + (det ? 'd' : '') + (maps ? 'm' : '') + (tier ? settings.pom : '') + (dunes ? 's' : ''), {
    sun: tier?.shade ? 'pomLit' : '',
    light: (tier ? 'reflectedLight.indirectDiffuse *= 1. - pomZ * .2;' : '') + (dunes ? `{
      // sand throws light forward at grazing angles, and single grains glint
      vec3 V = normalize(vViewPosition); float gr = 1. - saturate(dot(normal, V));
      reflectedLight.directDiffuse *= 1. + gr * gr * gr * .35;
      reflectedLight.directSpecular *= .4;
      #if defined(TDET) && defined(TMAPS)
      if (dist < 14.) { vec2 gc = floor(vW.xz * 140.); float gh = fract(sin(dot(gc, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 gn = normalize(normal + (fract(gh * vec3(13.1, 71.7, 39.3)) - .5) * 1.4);
        reflectedLight.directSpecular += uSunC * step(.96, gh) * pow(saturate(dot(reflect(-V, gn), uSunV)), 80.) * 2. * (1. - smoothstep(5., 14., dist)) * pomLit; }
      #endif
    }` : ''),
    uniforms: { tHA: { value: ha }, tHB: { value: hb }, uDepth: { value: depth }, tA: { value: ta }, tB: { value: tb }, tR: { value: tr }, tNA: { value: na }, tNR: { value: nr }, cA: { value: c(tintA, a) }, cB: { value: c(tintB, b, same) }, cR: { value: c(tintR, rock) }, uTS: { value: new THREE.Vector2(freq, snow) }, uSlope: { value: sl } },
    vhead: 'attribute float mask; varying float vMask; varying vec3 vWN;',
    vbegin: 'vMask = mask; vWN = normal;',
    fhead: `uniform sampler2D tA,tB,tR,tNA,tNR; uniform vec3 cA,cB,cR; uniform vec2 uTS; uniform float uSlope; varying float vMask;
varying vec3 vWN;
${dunes ? '#define DUNES' : ''}
${det ? '#define TDET' : ''}
${maps ? '#define TMAPS' : ''}
${tier ? `#define POM
uniform sampler2D tHA, tHB, uWear; uniform float uDepth; float pomMix;
${MARCH(tier.steps, tier.shade, `float h = mix(textureGrad(tHA, p, dx, dy).r, textureGrad(tHB, p * 1.13, dx, dy).r, pomMix); return ${dunes ? 'clamp((h - .17) * 1.72, 0., 1.)' : 'h'};`)}` : ''}
      #ifndef TDET
      vec3 tap(sampler2D t, vec2 uv, float far){ return texture2D(t,uv).rgb; }
#else
vec3 tap(sampler2D t, vec2 uv, float far){ vec3 a=texture2D(t,uv).rgb; vec3 b=texture2D(t,uv*.173+.37).rgb; return mix(a*(.65+.7*b/ max(textureLod(t,uv,9.).rgb,.02)), b, far*.7); }
#endif
`,
    map: `
      vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition); float far = smoothstep(20., 160., dist);
      vec2 uv = vW.xz * uTS.x;
      float nz = texture2D(uNoise, vW.xz*.011).r, nz2 = texture2D(uNoise, vW.xz*.09).g;
      #ifdef DUNES
      uv += (vec2(nz, texture2D(uNoise, vW.xz*.007+.5).g) - .5) * 1.5; // ripples wander, hiding the repeat
      #endif
      float mk = vMask < -.5 ? smoothstep(.42,.62,nz) : vMask;
      mk = smoothstep(.3,.7, mk + (nz2-.5)*.5);
      float slope = smoothstep(uSlope, uSlope - .2, wn.y + (nz2-.5)*.15);
      float pomLit = 1., pomZ = 0.;
      #ifdef POM
      {
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        float reach = uPom.y * .8;
        float D = uDepth * (1. - smoothstep(reach * .5, reach, dist)) * (1. - slope);
        vec3 V = (cameraPosition - vW) / dist; float cs = dot(wn, V);
        if (D > 1e-3 && cs > .02 && uPom.x > 0.) {
          pomMix = mk;
          vec3 o = -(V - wn * cs) / max(cs, .2) * D;
          vec4 hit = pomMarch(uv, o.xz * uTS.x, 0., clamp(floor(mix(uPom.x * .7, 4., cs)), 4., uPom.x), dx, dy);
          uv = hit.xy; pomZ = hit.z;
          vec3 L = inverseTransformDirection(uSunV, viewMatrix); float ls = dot(wn, L);
          if (ls > .05 && uPom.z > 0.) pomLit = mix(.55, 1., pomShade(uv, pomZ, ((L - wn * ls) / max(ls, .2) * D).xz * uTS.x, uPom.z, dx, dy));
        }
      }
      #endif
      #ifdef DUNES
      vec3 avgA = textureLod(tA, uv, 10.).rgb;
      vec3 gcol = mix(mix(texture2D(tA,uv).rgb, avgA, far*.85)*cA, mix(texture2D(tB,uv*1.13).rgb, textureLod(tB, uv, 10.).rgb, far*.85)*cB, mk);
      // broad swells of wind-combed sand carry the eye to the horizon
      float swell = texture2D(uNoise, vW.xz*vec2(.004,.012)).r;
      gcol *= .93 + .14*swell;
      #else
      vec3 gcol = mix(tap(tA,uv,far)*cA, tap(tB,uv*1.13,far)*cB, mk);
      #endif
      vec2 ruv = (abs(wn.x) > abs(wn.z) ? vW.zy : vW.xy) * uTS.x * .35;
      if (slope > .01) gcol = mix(gcol, tap(tR,ruv,far)*cR, slope);
      #ifdef DUNES
      gcol *= .92 + .16*texture2D(uNoise, vW.xz*.0023).b;
      #else
      gcol *= .8 + .4*texture2D(uNoise, vW.xz*.0023).b;
      #endif
      if (uTS.y > 0.) gcol = mix(gcol, vec3(.85,.88,.95), smoothstep(uTS.y, uTS.y+60., vW.y + nz*80.) * smoothstep(.5,.8,wn.y));
      #ifdef POM
      float stain = texture2D(uWear, vW.xz * .09).r;
      #ifndef DUNES
      gcol *= .9 + .2 * stain;
      #endif
      #endif
      diffuseColor.rgb = gcol * (1.-uWet*.35);`,
    rough: `#ifdef TMAPS
      vec3 tn = mix(texture2D(tNA,uv).xyz, texture2D(tNR,ruv).xyz, slope); roughnessFactor = mix(.95, tn.b, .6); nT = tn;
      #endif
      #ifdef POM
      roughnessFactor += (stain - .5) * .2;
      #endif`,
    normal: `#ifdef TMAPS
      vec2 dn = (nT.xy*2.-1.) * (1.-far*.8);
      #ifdef DUNES
      // a second, larger train of ripples in the middle distance
      float patchy = smoothstep(.35, .65, texture2D(uNoise, vW.xz*.02+.7).g);
      vec2 dn2 = (texture2D(tNA, mat2(.8,.6,-.6,.8)*uv*.27+.3).xy*2.-1.) * smoothstep(10., 35., dist) * (1.-smoothstep(90., 260., dist)) * (1.-slope) * patchy;
      dn = dn*(.7+.5*patchy)*(1.-.6*smoothstep(25., 90., dist)) + dn2*.35;
      #endif
      #ifdef DUNES
      vec3 pw = slope > .5 ? (abs(wn.x)>abs(wn.z) ? vec3(0.,dn.y,dn.x) : vec3(dn.x,dn.y,0.)) : vec3(dn.x,0.,dn.y);
      #else
      vec3 pw = slope > .5 ? (abs(wn.x)>abs(wn.z) ? vec3(0.,dn.y,dn.x) : vec3(dn.x,dn.y,0.)) : vec3(dn.x,0.,-dn.y);
      #endif
      normal = normalize((viewMatrix*vec4(normalize(wn+pw*.9),0.)).xyz);
      #endif`,
  });
  mat.userData.relief = !!tier;
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = !!shadow; mesh.userData.own = true; mesh.userData.ownMat = true;
  return mesh;
}

export function water({ y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, sky, R }) {
  const L = R.env.L, o = R.env.o;
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: {
      uTime: U.uTime, tNoise: { value: noiseTexture() }, uDeep: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) },
      uSunD: { value: R.sunDir }, uSunC: { value: L.sun.clone().multiplyScalar(R.sun.intensity) },
      uHor: { value: new THREE.Color(sky ?? o.fog ?? L.hor) }, uZen: { value: o.polar ? new THREE.Color(...o.polar[0]).multiplyScalar(1.3) : L.zen.clone().multiplyScalar(1.2) },
      uP: { value: new THREE.Vector4(wave, chop, flow[0], flow[1]) }, uOp: { value: opacity },
    },
    vertexShader: `varying vec3 vW; uniform float uTime; uniform vec4 uP;
      float wv(vec2 p){ return sin(p.x*.11+uTime*1.1)*.5+sin(p.y*.17+p.x*.05+uTime*1.4)*.35+sin((p.x-p.y)*.31+uTime*2.1)*.15; }
      void main(){ vec4 w=modelMatrix*vec4(position,1.); float f=1.-smoothstep(200.,900.,length(w.xz-cameraPosition.xz)); w.y+=wv(w.xz)*uP.x*f; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime,uOp; uniform sampler2D tNoise; uniform vec3 uDeep,uShal,uSunD,uSunC,uHor,uZen; uniform vec4 uP;
      float h(vec2 p){ vec2 f=uP.zw*uTime; return texture2D(tNoise,p*.021+f*.021+uTime*.006).r + texture2D(tNoise,p*.067-f*.05+vec2(-uTime*.011,uTime*.008)).g*.6 + texture2D(tNoise,p*.23+f*.2+uTime*.02).b*.3; }
      void main(){
        vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
        float e=.35+dist*.01; vec2 p=vW.xz;
        float c=h(p); vec2 g=vec2(h(p+vec2(e,0.))-c, h(p+vec2(0.,e))-c)/e;
        float k=uP.y*2.2/(1.+dist*.012);
        vec3 n=normalize(vec3(-g.x*k,1.,-g.y*k));
        float fr=.02+.98*pow(1.-max(dot(n,V),0.),5.);
        vec3 R=reflect(-V,n); R.y=abs(R.y);
        vec3 refl=mix(uHor,uZen,pow(clamp(R.y,0.,1.),.5));
        float amb=dot(uHor,vec3(.33))*1.2+.03;
        vec3 body=mix(uDeep,uShal,clamp(c*.6-.2+ (vW.y)*.1,0.,1.))*(amb+uSunC*.12*max(uSunD.y,0.));
        float sp=pow(max(dot(R,uSunD),0.),mix(600.,120.,clamp(dist/800.,0.,1.)));
        vec3 col=mix(body,refl,fr)+uSunC*min(sp*8.,30.);
        col+=vec3(.8)*smoothstep(1.45,1.9,c+vW.y*.1)*step(1.,uP.x)*amb*.35;
        gl_FragColor=vec4(col,mix(uOp,1.,fr));
      }`,
  });
  const seg = wave > 0.5 ? 160 : 1;
  const g = new THREE.PlaneGeometry(w || size, d || size, seg, seg).rotateX(-Math.PI / 2);
  if (seg > 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 2.5 * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); } }
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); mesh.userData.own = mesh.userData.ownMat = true; mesh.frustumCulled = false;
  mesh.userData.follow = seg > 1;
  return mesh;
}

// Instanced blades wrapped around the camera on the GPU. `heightTex` lets them sit on the terrain.
export function grass({ density = 1, height, cx = 0, cz = 0, span = 256, spanZ = span, color = 0x4a6a20, tip = 0xa0a050, tall = 0.6, radius = 30, mask, wind = 1 }) {
  const count = Math.floor(90000 * density);
  if (!count) return null;
  const HW = 128, HD = Math.min(512, Math.round(128 * spanZ / span));
  const data = new Float32Array(HW * HD * 2);
  for (let j = 0; j < HD; j++) for (let i = 0; i < HW; i++) {
    const x = cx + (i / (HW - 1) - 0.5) * span, z = cz + (j / (HD - 1) - 0.5) * spanZ;
    data[(j * HW + i) * 2] = height(x, z); data[(j * HW + i) * 2 + 1] = mask ? mask(x, z) : 1;
  }
  const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const ht = new THREE.DataTexture(half, HW, HD, THREE.RGFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const base = new THREE.InstancedBufferGeometry();
  const w = 0.022;
  base.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.7, 0.5, 0, w * 0.7, 0.5, 0, 0, 1, 0], 3));
  base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3], 3));
  base.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const r = rng(7), off = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) off[i] = r();
  base.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); base.instanceCount = count;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  const uni = { tH: { value: ht }, uBox: { value: new THREE.Vector4(cx, cz, span, spanZ) }, uG: { value: new THREE.Vector4(radius, tall, wind, 0) }, uC1: { value: new THREE.Color(color) }, uC2: { value: new THREE.Color(tip) }, uCam: { value: new THREE.Vector3() } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; uniform sampler2D tH, uNoise; uniform vec4 uBox, uG; uniform vec3 uC1,uC2,uCam,uPlayer; uniform float uTime; varying vec3 vG;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', `
        float R2=uG.x*2.; vec2 cell=off.xy*R2; vec2 wp=uCam.xz+mod(cell-uCam.xz+uG.x,R2)-uG.x;
        vec2 huv=(wp-uBox.xy)/uBox.zw+.5; vec2 hm=texture2D(tH,huv).rg;
        float inside=step(0.,huv.x)*step(huv.x,1.)*step(0.,huv.y)*step(huv.y,1.);
        float d=length(wp-uCam.xz); float fade=(1.-smoothstep(uG.x*.6,uG.x,d))*inside*hm.y;
        float nz=texture2D(uNoise,wp*.02).r;
        float H=uG.y*(.5+off.w*.9)*(.6+nz*.8)*fade;
        float a=off.z*6.283; vec2 dir=vec2(cos(a),sin(a));
        float t=position.y;
        float gust=sin(uTime*1.7+wp.x*.15+wp.y*.11)*.5+.5; gust=gust*gust*.6+sin(uTime*3.1+off.z*40.)*.12+.15;
        vec2 bend=(vec2(.8,.5)*gust*uG.z+dir*.35)*t*t*H;
        vec2 away=wp-uPlayer.xz; float push=1.-smoothstep(.2,1.1,length(away)); bend+=normalize(away+1e-3)*push*t*H*.8;
        vec3 transformed=vec3(wp.x+dir.x*position.x*(1.+d*.05)*(.8+uG.y*.5)+bend.x, hm.x-.05+t*H*(1.-push*.4), wp.y+dir.y*position.x*(1.+d*.05)*(.8+uG.y*.5)+bend.y);
        vG=mix(uC1*.25,mix(uC1,uC2,off.w*.8+gust*.3),t)*(.7+.6*nz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);')
      // sunlight shining through the blades
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunV;')
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= 1. + .8 * pow(saturate(dot(normalize(vViewPosition), -uSunV)), 4.); reflectedLight.directSpecular *= .5;');
  };
  mat.customProgramCacheKey = () => 'grass';
  adopt(mat, 'ground');
  const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.tex = ht;
  mesh.onBeforeRender = (r_, s, cam) => { uni.uCam.value.setFromMatrixPosition(cam.matrixWorld); };
  return mesh;
}
