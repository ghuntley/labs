// Terrain, snow, water and wind-blown grass. Grew out of the ground code in Hyperion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, U, settings, noiseTexture, decalAtlas } from './materials.js';
import { ALBEDO } from './baked.js';
import { rng } from '../util.js';
import { DEPTH, POM, pomHead, DECAL_HEAD } from './surface.js';

const white = n => n === 'snow' || n === 'drift';
const GAIN = { scree: 1.3, firn: 0.7, cracked: 0.6, stubble: 0.8 };
// The turf scan is straw-coloured; pull it toward living green.
const HUE = { turf: [0.42, 0.78, 0.5], stubble: [0.86, 1.08, 0.8] };
// Packed earth is drawn from the sand scan, darkened and broken up.
const ALIAS = { dirt: { tex: 'sand', hue: [0.7, 0.56, 0.44], tile: 3.2 } };
const lum = n => { const a = ALBEDO[n]; return a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; };
const gain = n => (white(n) ? 0.78 / lum(n) : n === 'trodden' ? 0.45 / lum(n) : GAIN[n] ?? Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / lum(n)))));
// metres per repeat for ground that should not share the default four
const TILE = { cobble: 2.6, flag: 3, paving: 2.6, floor: 5, forest: 3, needles: 3, grass: 3, stubble: 3.5, turf: 3, tiles: 3, gravel: 2.5, cracked: 5, sand: 5, mud: 3.5, scree: 3.5, chips: 2.5, trodden: 3 };

// Decals that belong on each kind of ground: four atlas cells and how often one turns up.
const MARKS = {
  cobble: [1, 7, 7, 1, 0.22], paving: [0, 1, 0, 7, 0.35], flag: [0, 8, 1, 7, 0.35], tiles: [0, 1, 7, 0, 0.25], floor: [0, 1, 4, 5, 0.4],
  dirt: [6, 9, 6, 1, 0.2], sand: [6, 1, 6, 9, 0.15], gravel: [1, 6, 4, 1, 0.2], mud: [3, 4, 6, 3, 0.4], cracked: [0, 1, 6, 1, 0.25],
  scree: [1, 1, 8, 1, 0.15], turf: [7, 7, 8, 7, 0.2], stubble: [7, 1, 7, 1, 0.12], snow: [6, 6, 9, 6, 0.15], trodden: [6, 6, 9, 6, 0.4],
};
const LAID = /^(cobble|flag|paving|tiles|floor)$/;
export const groundKind = n => (LAID.test(n) ? 'paved' : white(n) || n === 'trodden' ? 'snow' : /^(turf|grass|stubble|forest)$/.test(n) ? 'green' : 'bare');
// The average colour of a kind of ground, for light bounced off it.
export function groundColor(n, tint) {
  const al = ALIAS[n], t = al ? al.tex : n, a = ALBEDO[t] || [0.2, 0.2, 0.2], c = new THREE.Color(tint ?? 0xffffff).multiply(new THREE.Color(...a)).multiplyScalar(ALBEDO[t] ? gain(t) : 1);
  const h = al ? al.hue : HUE[t]; if (h) c.multiply(new THREE.Color(...h));
  return white(t) ? new THREE.Color(0.7, 0.72, 0.76) : c;
}

// Sample positions along one axis: even across the play area, then spreading toward the horizon.
function axis(count, inner, size, share) {
  const half = count >> 1, ni = Math.max(4, Math.round(half * share)), no = half - ni, out = [];
  const s0 = inner / ni;
  // geometric growth so the first outer step matches the inner one
  let lo = 1.0001, hi = 3;
  for (let k = 0; k < 40; k++) { const g = (lo + hi) / 2, len = s0 * g * (g ** no - 1) / (g - 1); if (len > size - inner) hi = g; else lo = g; }
  for (let i = 0; i <= ni; i++) out.push(i * s0);
  let x = inner, s = s0; for (let i = 0; i < no; i++) { s *= lo; x += s; out.push(x); }
  return [...out.slice(1).reverse().map(v => -v), ...out];
}

// A grid dense over the play area and sparse toward the horizon.
export async function terrain({ height, cx = 0, cz = 0, size = 4000, inner = 80, innerZ = inner, n = 180, a = 'snow', b = 'drift', rock = 'cliff', tintA, tintB, tintR, scale = 1, mask, cap = 0, gloss = 0, shade, slopeK = 0.78, sun, ripple = 1, marks = 1 }) {
  const det = settings.detail, alA = ALIAS[a], alB = ALIAS[b], mA = MARKS[a] || MARKS.dirt, mB = MARKS[b] || MARKS.dirt;
  if (alA) a = alA.tex; if (alB) b = alB.tex;
  const snowy = white(a) ? 1 : 0, icy = b === 'ice' ? 1 : 0;
  const farA = snowy ? 'firn' : ['grass', 'turf', 'forest', 'stubble'].includes(a) ? 'meadow' : a;
  const rockT = rock === 'cliff' ? 'cragface' : rock;
  const maps = settings.maps, N_ = t => (maps ? tex(`tex/${t}_n.webp`, { srgb: false }) : null);
  const pom = maps && POM[settings.pom] && DEPTH[a] && DEPTH[b] ? POM[settings.pom] : null, H_ = t => (pom ? tex(`tex/${t}_h.webp`, { srgb: false }) : null);
  const [ta, tb, tr, tf, na, nb, nr, ha, hb, td] = await Promise.all([tex(`tex/${a}.webp`), tex(`tex/${b}.webp`), tex(`tex/${rockT}.webp`), tex(`tex/${farA}.webp`), N_(a), N_(b), N_(rockT), H_(a), H_(b), maps ? decalAtlas() : null]);
  const N = det ? Math.round(n * 1.35) : Math.round(n * 0.65), NZ = Math.round(N * Math.min(2.2, Math.max(1, innerZ / inner * 0.6)));
  const XS = axis(N, inner, size, 0.42), ZS = axis(NZ, innerZ, Math.max(size, innerZ + 3000), innerZ > inner * 1.5 ? 0.62 : 0.42);
  const W = XS.length, D = ZS.length, cnt = W * D, P = new Float32Array(cnt * 3), Mk = new Float32Array(cnt * 4);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const x = cx + XS[i], z = cz + ZS[j], k = j * W + i, y = height(x, z);
    P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; Mk[k * 4] = mask ? mask(x, z) : -1; Mk[k * 4 + 1] = shade ? shade(x, z, y) : 1;
  }
  // Sky visibility from the surrounding relief, and long shadows cast by the ranges.
  const H = (i, j) => P[(Math.min(D - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))) * 3 + 1];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const sl = sun ? Math.hypot(sun.x, sun.z) || 1 : 1, sx = sun ? sun.x / sl : 0, sz = sun ? sun.z / sl : 0, rise = sun ? sun.y / sl : 1;
  const find = (A, v) => { let lo = 0, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] < v) lo = m; else hi = m; } return lo; };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, y = P[k * 3 + 1];
    let occ = 0;
    for (const [di, dj] of dirs) {
      let m = 0;
      for (const st of [2, 6, 14]) {
        const ii = Math.min(W - 1, Math.max(0, i + di * st)), jj = Math.min(D - 1, Math.max(0, j + dj * st));
        const dd = Math.hypot(XS[ii] - XS[i], ZS[jj] - ZS[j]); if (dd < 1e-3) continue;
        m = Math.max(m, (H(ii, jj) - y) / dd);
      }
      occ += m / Math.sqrt(1 + m * m);
    }
    Mk[k * 4 + 2] = 1 - Math.min(0.75, occ / 8 * 1.5);
    let vis = 1;
    if (sun && det) {
      let t = Math.max(4, (XS[Math.min(W - 1, i + 1)] - XS[i]) * 1.5);
      for (let q = 0; q < 14 && t < 2500; q++, t *= 1.45) {
        const x = XS[i] + sx * t, z = ZS[j] + sz * t;
        if (Math.abs(x) >= XS[W - 1] || Math.abs(z) >= ZS[D - 1]) break;
        const h = H(find(XS, x), find(ZS, z)) - (y + rise * t + 0.5);
        vis = Math.min(vis, Math.max(0, 1 - h / (t * 0.08 + 1)));
        if (vis <= 0) break;
      }
    }
    Mk[k * 4 + 3] = vis;
  }
  const I = new Uint32Array((W - 1) * (D - 1) * 6); let o = 0;
  for (let j = 0; j < D - 1; j++) for (let i = 0; i < W - 1; i++) {
    const k = j * W + i;
    // split each quad along its flatter diagonal
    if (Math.abs(H(i, j) - H(i + 1, j + 1)) < Math.abs(H(i + 1, j) - H(i, j + 1))) { I[o++] = k; I[o++] = k + W; I[o++] = k + W + 1; I[o++] = k; I[o++] = k + W + 1; I[o++] = k + 1; }
    else { I[o++] = k; I[o++] = k + W; I[o++] = k + 1; I[o++] = k + 1; I[o++] = k + W; I[o++] = k + W + 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('mask', new THREE.BufferAttribute(Mk, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeVertexNormals();
  const c = (t, nme, al) => { const k = new THREE.Color(t ?? 0xffffff).multiplyScalar(gain(nme)), h = al ? al.hue : HUE[nme]; if (h) k.multiply(new THREE.Color(...h)); return k; };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const farGain = snowy ? 1 / lum('firn') : farA === 'meadow' ? 1 / lum('meadow') : 1 / lum(a);
  const rockGain = rockT === 'cragface' ? 0.11 / lum('cragface') : rockT === 'ice' ? 0.4 / lum('ice') : gain(rockT);
  patch(mat, 'terrain' + (det ? 'd' : maps ? 'm' : '') + (pom ? settings.pom : ''), {
    uniforms: { tHA: { value: ha }, tHB: { value: hb }, uGD: { value: new THREE.Vector4((DEPTH[a] || 0.03) * 1.2, (DEPTH[b] || 0.03) * 1.2, LAID.test(a) ? 0.35 : 1, LAID.test(b) ? 0.35 : 1) },
      tDecal: { value: td }, uMA: { value: new THREE.Vector4(...mA.slice(0, 4)) }, uMB: { value: new THREE.Vector4(...mB.slice(0, 4)) }, uMK: { value: new THREE.Vector2(mA[4] * marks, mB[4] * marks) }, tA: { value: ta }, tB: { value: tb }, tR: { value: tr }, tF: { value: tf }, tNA: { value: na }, tNB: { value: nb }, tNR: { value: nr },
      cA: { value: c(tintA, a, alA) }, cT: { value: new THREE.Color(tintA ?? 0xffffff) }, cB: { value: c(tintB, b, alB) }, cR: { value: new THREE.Color(tintR ?? (rockT === 'ice' ? 0x70b0ff : 0xffffff)).multiplyScalar(rockGain) },
      uTS: { value: new THREE.Vector4(1 / ((alA?.tile || TILE[a] || 4) * scale), cap, snowy, slopeK) }, uG2: { value: new THREE.Vector4(gloss, icy, 1 / ((alB?.tile || TILE[b] || 4.5) * scale), ripple) },
      uG3: { value: new THREE.Vector4(farGain, farA === a ? 0 : 1, white(b) ? 1 : 0, 1 / lum(rockT)) } },
    vhead: 'attribute vec4 mask; varying vec4 vMask;',
    vbegin: 'vMask = mask;',
    fhead: `uniform vec4 uPit; uniform sampler2D tA,tB,tR,tF,tNA,tNB,tNR; uniform vec3 cA,cB,cR,cT; uniform vec4 uTS,uG2,uG3; varying vec4 vMask;
${det ? '#define TDET' : ''}
${maps ? '#define TMAP' : ''}
uniform vec4 uSunW, uGD; uniform vec3 uBounce;
${pom ? 'uniform sampler2D tHA, tHB;' + pomHead(pom) : ''}
${maps ? 'uniform vec4 uMA, uMB; uniform vec2 uMK;' + DECAL_HEAD : ''}
float L3(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
vec2 gX, gY;
#ifndef TDET
vec3 tap(sampler2D t, vec2 uv, float far, float k){ return textureGrad(t,uv,gX,gY).rgb; }
#else
vec3 tap(sampler2D t, vec2 uv, float far, float k){ mat2 R=mat2(.8,.6,-.6,.8)*.173; vec3 a=textureGrad(t,uv,gX,gY).rgb; vec3 b=textureGrad(t,R*uv+.37,R*gX,R*gY).rgb; return mix(a*mix(vec3(1.), .7+.6*b/max(textureLod(t,vec2(.5),12.).rgb,.02), k), b, far*.75*k); }
#endif
// wind-carved snow: long asymmetric ridges
float dune(vec2 p){
  vec2 q=mat2(.94,.34,-.34,.94)*p;
  float w=texture2D(uNoise,q*vec2(.01,.016)).r;
  float r=texture2D(uNoise,q*vec2(.018,.05)+w*.5).g;
  float f=texture2D(uNoise,q*vec2(.07,.2)+r*.3).b;
  return r*.7+f*.3;
}
`,
    map: `
      if (uPit.z > 0.) { vec2 pq = (vW.xz - uPit.xy) / uPit.zw; float pa = atan(pq.y, pq.x); if (length(pq) < 1. + .1*sin(pa*5.) + .06*sin(pa*11.+1.)) discard; }
      vec3 wn = normalize(vWN); vec3 toC = cameraPosition - vW; float dist = length(toC); float far = smoothstep(25., 220., dist);
      vec2 uv = vW.xz * uTS.x, uvb = vW.xz * uG2.z;
      vec2 wx = dFdx(vW.xz), wy = dFdy(vW.xz);
      float nz = texture2D(uNoise, vW.xz*.011).r, nz2 = texture2D(uNoise, vW.xz*.09).g;
      float macro = texture2D(uNoise, vW.xz*.0017).b;
      float mk = vMask.x < -.5 ? smoothstep(.4,.65,nz) : vMask.x;
      float gCav = 1., gSh = 1., gH = 0., gWet = 0.; vec2 gP = vW.xz;
      #ifdef POM_MAX
      float reach = POM_RANGE*uRelief; float pk = (1. - smoothstep(reach*.5, reach+.01, dist)) * smoothstep(.6, .8, wn.y) * step(.01, uRelief);
      if (pk > .01) {
        float mk0 = mk + (nz2-.5)*.45;
        bool second = mk0 > .5;
        // ease the relief out where two surfaces meet
        pk *= smoothstep(0., .12, abs(mk0-.5)) * .8 + .2;
        float sc = second ? uG2.z : uTS.x, D = (second ? uGD.y : uGD.x) * pk;
        vec3 gu = vec3(sc,0.,0.), gv = vec3(0.,0.,sc), off; bool esc; vec2 u0 = vW.xz*sc;
        float d;
        if (second) d = pomMarch(tHB, u0, wx*sc, wy*sc, -toC/dist, wn, gu, gv, D, 0., off, esc);
        else d = pomMarch(tHA, u0, wx*sc, wy*sc, -toC/dist, wn, gu, gv, D, 0., off, esc);
        gP += off.xz; uv += off.xz*uTS.x; uvb += off.xz*uG2.z;
        vec3 hh = second ? textureGrad(tHB, uvb, wx*sc, wy*sc).rgb : textureGrad(tHA, uv, wx*sc, wy*sc).rgb;
        gCav = mix(1., hh.g, pk*.8); gH = (hh.r-.6)*pk;
        #ifdef POM_SHADOW
        if (uSunW.w > 0.) gSh = mix(1., second ? pomShadow(tHB, uvb, wx*sc, wy*sc, d, uSunW.xyz, wn, gu, gv, D) : pomShadow(tHA, uv, wx*sc, wy*sc, d, uSunW.xyz, wn, gu, gv, D), pk*.8);
        #endif
      }
      #endif
      // only the surfaces that can show here are read
      float mkN = mk + (nz2-.5)*.45; bool useA = mkN < .98, useB = mkN > .02;
      vec3 ca = vec3(0.), cb = vec3(0.);
      gX = wx*uTS.x; gY = wy*uTS.x; if (useA) ca = tap(tA,uv,far,uGD.z)*cA;
      gX = wx*uG2.z; gY = wy*uG2.z; if (useB) cb = tap(tB,uvb,far,uGD.w)*cB;
      if (uTS.z < .5) {
        // broad patches of drier and lusher ground keep open country from looking flat
        float pt = texture2D(uNoise, vW.xz*.0043+.21).g, pt2 = texture2D(uNoise, vW.xz*.031).b;
        ca *= mix(vec3(.82,.9,.8), vec3(1.16,1.06,.92), smoothstep(.3,.7,pt)) * (.88+.24*pt2);
        cb *= .8 + .4*texture2D(uNoise, vW.xz*.23).r*(.6+.8*pt2);
      }
      // the higher grains of each surface win at the boundary
      float hb = (L3(cb) - L3(ca)) * 1.5 + gH*.3;
      mk = smoothstep(.32,.68, mkN + clamp(hb,-.3,.3)*(1.-abs(mk*2.-1.)));
      vec3 fc = vec3(1.); if (uTS.z > .5 || uG3.y > .5) fc = textureGrad(tF, vW.xz*(uTS.z>.5?.006:.011), wx*.011, wy*.011).rgb*uG3.x;
      if (uTS.z > .5) {
        ca = mix(vec3(.78)*cT, vec3(L3(ca)), .4) * vec3(.97,.99,1.03);
        ca *= mix(1., clamp(.7+.3*L3(fc),.8,1.1), .2+far*.6);
      } else if (uG3.y > .5) ca *= mix(vec3(1.), clamp(fc*.5+.5,.6,1.5), .3+far*.5);
      if (uG2.y > .5) {
        vec2 pv = toC.xz/dist;
        float dp = texture2D(uNoise,(vW.xz - pv*1.5)*.05).g, dp2 = texture2D(uNoise,(vW.xz - pv*4.)*.021).r;
        float crack = smoothstep(.03,.0,abs(texture2D(uNoise,vW.xz*.07).b-.5)) + smoothstep(.015,.0,abs(dp-.45))*.6;
        cb = mix(vec3(.1,.22,.32), vec3(.4,.56,.66), dp*.6+dp2*.5) * (.75+cb*1.1) + crack*.18*(1.-far);
      } else if (uTS.z > .5) cb = mix(vec3(L3(cb)), cb, .4) * vec3(.95,.98,1.04);
      vec3 gcol = mix(ca, cb, mk);
      #ifdef TMAP
      // tracks, cracks, fallen leaves and standing water pressed into the ground
      float gNear = (1. - smoothstep(25., 50., dist)) * smoothstep(.8, .95, wn.y);
      if (gNear > 0.) {
        bool sec = mk > .5;
        vec4 dc = decalAt(gP, wx, wy, 5., sec ? uMK.y : uMK.x, sec ? uMB : uMA, false, 5.);
        float da = dc.a * gNear;
        // coloured decals (leaves, moss) cover; dark ones stain
        float cover = smoothstep(.02, .06, dc.g - dc.b);
        gcol = mix(gcol * mix(vec3(1.), vec3(.5,.46,.42), da*.75), dc.rgb*.8, da*cover*.8);
        float wetK = max(uWet, uG2.x*4.*mk);
        if (wetK > .05 && uTS.z < .5) { gWet = decalAt(gP+3., wx, wy, 6., .6*min(wetK*1.5,1.), vec4(4.), false, 21.).a * gNear; gcol *= 1. - gWet*.5; }
      }
      #endif
      // rock on the steep faces, projected from three sides
      vec3 tw = pow(abs(wn), vec3(4.)); tw /= tw.x+tw.y+tw.z;
      vec3 rp = vW * .011;
      float rl = .1; vec3 rc = vec3(.1); vec2 rbx = vec2(0.), rbz = vec2(0.);
      float slope0 = 1. - smoothstep(uTS.w-.2, uTS.w+.12, wn.y + (nz2-.5)*.1);
      float slope = 0.;
      if (slope0 > .001 || (uTS.y > 0. && vW.y > uTS.y - 150.)) {
        rc = texture2D(tR,rp.zy).rgb*tw.x + texture2D(tR,rp.xz).rgb*tw.y + texture2D(tR,rp.xy).rgb*tw.z;
        #ifdef TDET
        if (dist < 400.) { vec3 rq=vW*.07; vec3 rn=texture2D(tR,rq.zy).rgb*tw.x + texture2D(tR,rq.xz).rgb*tw.y + texture2D(tR,rq.xy).rgb*tw.z; rc = mix(rc*(.5+.5*rn*uG3.w), rc, smoothstep(100.,400.,dist)); }
        rbx = (texture2D(tNR,rp.zy).xy*2.-1.)*tw.x; rbz = (texture2D(tNR,rp.xy).xy*2.-1.)*tw.z;
        #endif
        rl = L3(rc)*uG3.w; rc *= cR;
        slope = smoothstep(uTS.w+.05, uTS.w-.1, wn.y + (nz2-.5)*.1 + (clamp(rl,.3,2.)-1.)*.12);
        float snowyR = max(uTS.z, step(.5,uTS.y) * smoothstep(uTS.y - 150., uTS.y, vW.y));
        float ledge = smoothstep(.66,.8, wn.y + (clamp(rl,.3,2.)-1.)*.18 + (texture2D(uNoise, vW.xz*.004+vW.y*.003).r-.5)*.3 + .08) * snowyR;
        rc = mix(rc, vec3(L3(rc))*vec3(.95,1.,1.1), uTS.z*.5);
        gcol = mix(gcol, mix(rc, vec3(.8,.84,.9), ledge*.85), slope);
      }
      gcol *= mix(.8 + .4*macro, .94 + .1*macro, uTS.z);
      if (uTS.y > 0.) gcol = mix(gcol, vec3(.8,.84,.9), smoothstep(uTS.y, uTS.y+120., vW.y + nz*120. + (clamp(rl,.3,2.)-1.)*60.) * smoothstep(.6,.8,wn.y+(macro-.5)*.2));
      float ao = vMask.z;
      diffuseColor.rgb = gcol * (1.-uWet*.35*(1.-uTS.z)) * vMask.y * mix(1., ao, .5);`,
    rough: `#ifdef TMAP
      vec3 tn = vec3(.5,.5,1.); if (mk < 1.) tn = textureGrad(tNA,uv,wx*uTS.x,wy*uTS.x).xyz; if (mk > 0.) tn = mix(tn, textureGrad(tNB,uvb,wx*uG2.z,wy*uG2.z).xyz, mk); roughnessFactor = mix(mix(.9, tn.b, .6), .9, slope) + (nz2-.5)*.1; nT = tn;
      #endif
      roughnessFactor = mix(roughnessFactor, .16, uG2.x*mk*(1.-slope));
      roughnessFactor = max(roughnessFactor, .4*step(.01,uWet));`,
    wet: 'roughnessFactor = mix(roughnessFactor, .08, gWet);',
    normal: `{ vec3 pw = (vec3(0.,rbx.y,rbx.x)+vec3(rbz.x,rbz.y,0.))*1.3*slope;
      #ifdef TMAP
      vec2 dn = (nT.xy*2.-1.) * (1.-far*.85) * (1.-slope);
      #ifdef TDET
      vec2 dn2 = (textureGrad(tNA, uv*.11, wx*uTS.x*.11, wy*uTS.x*.11).xy*2.-1.)*(1.-slope);
      dn = dn*mix(1.,.5,uTS.z) + dn2*mix(.6,.25,uTS.z)*pow(mix(uGD.z,uGD.w,mk), 2.);
      #endif
      dn *= 1. - gWet*.85;
      pw += vec3(dn.x,0.,-dn.y)*.9;
      #endif
      #ifdef TDET
      if (uTS.z > .5 && uG2.w > 0.) {
        float e = .25 + dist*.012, d0 = dune(vW.xz);
        vec2 dg = vec2(dune(vW.xz+vec2(e,0.))-d0, dune(vW.xz+vec2(0.,e))-d0)/e;
        pw.xz -= dg * .75 * (.25 + 1.1*smoothstep(.3,.7,nz*.6+nz2*.4)) * uG2.w * (1.-slope) * (1.-mk*uG2.y) * (1.-smoothstep(150.,500.,dist));
      }
      #endif
      normal = normalize((viewMatrix*vec4(normalize(wn+pw),0.)).xyz); }`,
    light: `float sv = mix(1., vMask.w, smoothstep(30., 70., dist)) * gSh;
      {
        reflectedLight.directDiffuse *= sv; reflectedLight.directSpecular *= sv;
        reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ao * gCav + diffuseColor.rgb * uBounce * (1. - wn.y);
        reflectedLight.indirectSpecular *= ao * gCav; }
      if (uTS.z > .5) {
        float sn = (1.-slope)*(1.-mk*uG2.y);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.12,.2,.34) * sn * ao;
        // sunlight scatters through the top of the snow
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(.05,.07,.1) * sn * sv * (1. - saturate(dot(wn, uSunW.xyz))*.6);
        float gl = texture2D(uNoise, floor(vW.xz*40.)*.0137).a;
        float sp = step(.993, fract(gl*7.+dot(toC/dist, vec3(3.1,1.7,2.3)))) * (1.-smoothstep(4.,30.,dist));
        reflectedLight.directSpecular += uSunC * sp * .5 * sn * step(.01, dot(reflectedLight.directDiffuse, vec3(.33)));
      }
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * uG2.y * mk * .5;`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.ownMat = true;
  // height of the drawn surface, for things laid on it
  mesh.userData.at = (x, z) => {
    const lx = x - cx, lz = z - cz, i = find(XS, lx), j = find(ZS, lz);
    const u = Math.min(1, Math.max(0, (lx - XS[i]) / (XS[i + 1] - XS[i]))), v = Math.min(1, Math.max(0, (lz - ZS[j]) / (ZS[j + 1] - ZS[j])));
    const a0 = H(i, j), b0 = H(i + 1, j), c0 = H(i, j + 1), d0 = H(i + 1, j + 1);
    if (Math.abs(a0 - d0) < Math.abs(b0 - c0)) return u > v ? a0 + (b0 - a0) * u + (d0 - b0) * v : a0 + (c0 - a0) * v + (d0 - c0) * u;
    return u + v < 1 ? a0 + (b0 - a0) * u + (c0 - a0) * v : d0 + (c0 - d0) * (1 - u) + (b0 - d0) * (1 - v);
  };
  return mesh;
}

export function water({ y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, sky, R, course }) {
  const L = R.env.L, o = R.env.o;
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: {
      uTime: U.uTime, tNoise: { value: noiseTexture() }, uDeep: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) },
      uSunD: { value: R.sunDir }, uSunC: { value: L.sun.clone().multiplyScalar(R.sun.intensity) },
      uHor: { value: new THREE.Color(sky ?? o.fog ?? L.hor) }, uZen: { value: L.zen.clone().multiplyScalar(1.2) },
      uP: { value: new THREE.Vector4(wave, chop, flow[0], flow[1]) }, uOp: { value: opacity }, uP0: { value: y },
    },
    vertexShader: `varying vec3 vW; uniform float uTime; uniform vec4 uP;
      float wv(vec2 p){ return sin(p.x*.11+uTime*1.1)*.5+sin(p.y*.17+p.x*.05+uTime*1.4)*.35+sin((p.x-p.y)*.31+uTime*2.1)*.15; }
      void main(){ vec4 w=modelMatrix*vec4(position,1.); float f=1.-smoothstep(200.,900.,length(w.xz-cameraPosition.xz)); w.y+=wv(w.xz)*uP.x*f; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime,uOp,uP0; uniform sampler2D tNoise; uniform vec3 uDeep,uShal,uSunD,uSunC,uHor,uZen; uniform vec4 uP;
      float h(vec2 p){ vec2 f=uP.zw*uTime; return texture2D(tNoise,p*.021+f*.021+uTime*.006).r + texture2D(tNoise,p*.067-f*.05+vec2(-uTime*.011,uTime*.008)).g*.6 + texture2D(tNoise,p*.23+f*.2+uTime*.02).b*.3; }
      void main(){
        vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
        float e=.35+dist*.01; vec2 p=vW.xz;
        float c=h(p); vec2 g=vec2(h(p+vec2(e,0.))-c, h(p+vec2(0.,e))-c)/e;
        float k=uP.y*1.5/(1.+dist*.012);
        vec3 n=normalize(vec3(-g.x*k,1.,-g.y*k));
        float fr=.02+.8*pow(1.-clamp(dot(n,V),0.,1.),5.);
        vec3 R=reflect(-V,n); R.y=abs(R.y);
        vec3 refl=mix(uHor*.8,uZen,pow(clamp(R.y,0.,1.),.5));
        float amb=dot(uHor,vec3(.33))*1.2+.03;
        vec3 body=mix(uDeep,uShal,clamp(c*.6-.2+ (vW.y-uP0)*.1,0.,1.))*(amb+uSunC*.12*max(uSunD.y,0.));
        float sp=pow(max(dot(R,uSunD),0.),mix(600.,120.,clamp(dist/800.,0.,1.)));
        vec3 col=mix(body,refl,fr)+uSunC*min(sp*8.,30.);
        col+=vec3(.8)*smoothstep(1.45,1.9,c+(vW.y-uP0)*.1)*step(1.,uP.x)*amb*.35;
        gl_FragColor=vec4(col,mix(uOp,1.,fr));
      }`,
  });
  const seg = wave > 0.5 ? 160 : 1;
  const g = new THREE.PlaneGeometry(w || size, d || size, seg, course ? 200 : seg).rotateX(-Math.PI / 2);
  // a river follows its bed
  if (course) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + course(p.getZ(i) + z) - x); }
  if (seg > 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 2.5 * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); } }
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); mesh.userData.own = mesh.userData.ownMat = true; mesh.frustumCulled = false;
  mesh.userData.follow = seg > 1;
  return mesh;
}

// Instanced blades wrapped around the camera on the GPU. `heightTex` lets them sit on the terrain.
export function grass({ density = 1, height, cx = 0, cz = 0, span = 256, spanZ = span, color = 0x4a6a20, tip = 0xa0a050, tall = 0.6, radius = 30, mask, wind = 1 }) {
  const count = Math.floor(70000 * density);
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
        vG=mix(uC1*(uC1.r>.5?.7:.25),mix(uC1,uC2,off.w*.8+gust*.3),t)*(.7+.6*nz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; uniform vec3 uSunV; uniform vec3 uSunC;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);')
      // sunlight coming through the blades
      .replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1,1.2,.6) * uSunC * pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.) * .3 * step(.002, dot(reflectedLight.directDiffuse, vec3(.33)));');
  };
  mat.customProgramCacheKey = () => 'grass';
  const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.tex = ht;
  mesh.onBeforeRender = (r_, s, cam) => { uni.uCam.value.setFromMatrixPosition(cam.matrixWorld); };
  return mesh;
}
