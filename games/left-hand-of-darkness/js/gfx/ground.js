// Terrain, snow, water and wind-blown grass. Grew out of the ground code in Hyperion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, U, settings, noiseTexture, reliefOf } from './materials.js';
import { ALBEDO } from './baked.js';
import { rng } from '../util.js';

const white = n => n === 'snow' || n === 'drift';
const GAIN = { trodden: 0.42, ice: 3, basalt: 5, scree: 1.3, firn: 0.7 };
const lum = n => { const a = ALBEDO[n]; return a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; };
const gain = n => (white(n) ? 0.78 / lum(n) : n === 'trodden' ? 0.45 / lum(n) : GAIN[n] ?? Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / lum(n)))));
// metres per repeat for ground that should not share the default four
const TILE = { cobble: 1.8, flag: 3, paving: 2.6, floor: 5, forest: 3, needles: 3, grass: 3, stubble: 3.5, mud: 3.5, scree: 3.5, chips: 2.5, trodden: 3 };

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
export async function terrain({ height, cx = 0, cz = 0, size = 4000, inner = 80, innerZ = inner, n = 180, a = 'snow', b = 'drift', rock = 'cliff', tintA, tintB, tintR, scale = 1, mask, cap = 0, gloss = 0, shade, slopeK = 0.78, sun, ripple = 1 }) {
  const det = settings.detail;
  const snowy = white(a) ? 1 : 0, icy = b === 'ice' ? 1 : 0;
  const farA = snowy ? 'firn' : ['grass', 'forest', 'needles', 'stubble', 'mud'].includes(a) ? 'meadow' : a;
  const rockT = rock === 'cliff' ? 'cragface' : rock;
  const tier = settings.tier, nrm = det || tier > 0;
  const N_ = t => (nrm ? tex(`tex/${t}_n.webp`, { srgb: false }) : null);
  const H_ = t => (tier > 0 && reliefOf(t) ? tex(`tex/${t}_h.webp`, { srgb: false }) : null);
  const [ta, tb, tr, tf, na, nb, nr, ha, hb, wear] = await Promise.all([tex(`tex/${a}.webp`), tex(`tex/${b}.webp`), tex(`tex/${rockT}.webp`), tex(`tex/${farA}.webp`), N_(a), N_(b), N_(rockT), H_(a), H_(b), tier ? tex('tex/wear.webp', { srgb: false }) : null]);
  const pom = !!(ha || hb);
  // ground relief reads a little deeper than on walls, since it is seen from above at a slant
  const dep = (t, h) => (h ? reliefOf(t) * (white(t) ? 1.2 : t === 'ice' ? 0.5 : 1.1) : 0);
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
  const c = (t, nme) => new THREE.Color(t ?? 0xffffff).multiplyScalar(gain(nme));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const farGain = snowy ? 1 / lum('firn') : farA === 'meadow' ? 1 / lum('meadow') : 1 / lum(a);
  const rockGain = rockT === 'cragface' ? 0.11 / lum('cragface') : rockT === 'ice' ? 0.4 / lum('ice') : gain(rockT);
  patch(mat, 'terrain' + (det ? 'd' : '') + (pom ? 'p' + tier : ''), {
    sss: pom && snowy ? ['vec3(.5,.75,1.)', '.6 * (1. - gSlope)'] : null,
    uniforms: { ...(pom ? { tHA: { value: ha || hb }, tHB: { value: hb || ha }, tWear: { value: wear }, uG4: { value: new THREE.Vector4(dep(a, ha), dep(b, hb), a === 'floor' ? 1 : 0, b === 'floor' ? 1 : 0) } } : {}), tA: { value: ta }, tB: { value: tb }, tR: { value: tr }, tF: { value: tf }, tNA: { value: na }, tNB: { value: nb }, tNR: { value: nr },
      cA: { value: c(tintA, a) }, cT: { value: new THREE.Color(tintA ?? 0xffffff) }, cB: { value: c(tintB, b) }, cR: { value: new THREE.Color(tintR ?? (rockT === 'ice' ? 0x70b0ff : 0xffffff)).multiplyScalar(rockGain) },
      uTS: { value: new THREE.Vector4(1 / ((TILE[a] || 4) * scale), cap, snowy, slopeK) }, uG2: { value: new THREE.Vector4(gloss, icy, 1 / ((TILE[b] || 4.5) * scale), ripple) },
      uG3: { value: new THREE.Vector4(farGain, farA === a ? 0 : 1, white(b) ? 1 : 0, 1 / lum(rockT)) } },
    vhead: 'attribute vec4 mask; varying vec4 vMask;',
    vbegin: 'vMask = mask;',
    fhead: `uniform vec4 uPit; uniform sampler2D tA,tB,tR,tF,tNA,tNB,tNR; uniform vec3 cA,cB,cR,cT; uniform vec4 uTS,uG2,uG3; varying vec4 vMask;
${det ? '#define TDET' : ''}
${nrm ? '#define TNRM' : ''}
float L3(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
float gSlope = 0.;
#ifndef TDET
vec3 tap(sampler2D t, vec2 uv, float far){ return texture2D(t,uv).rgb; }
#else
vec3 tap(sampler2D t, vec2 uv, float far){ vec3 a=texture2D(t,uv).rgb; vec3 b=texture2D(t,mat2(.8,.6,-.6,.8)*uv*.173+.37).rgb; return mix(a*(.7+.6*b/max(textureLod(t,uv,9.).rgb,.02)), b, far*.75); }
#endif
${pom ? `#define TPOM
uniform sampler2D tHA, tHB, tWear; uniform vec4 uG4, uPom;
float gH(vec2 p, float k, float lod){
  if (k < .02) return textureLod(tHA, p*uTS.x, lod).r;
  if (k > .98) return textureLod(tHB, p*uG2.z, lod).r;
  return mix(textureLod(tHA, p*uTS.x, lod).r, textureLod(tHB, p*uG2.z, lod).r, k);
}` : ''}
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
      float nz = texture2D(uNoise, vW.xz*.011).r, nz2 = texture2D(uNoise, vW.xz*.09).g;
      float macro = texture2D(uNoise, vW.xz*.0017).b;
      float mk = vMask.x < -.5 ? smoothstep(.4,.65,nz) : vMask.x;
      vec2 gp = vW.xz; float gh = .6, gsh = 1., gk = 0.;
      #ifdef TPOM
      {
        float k0 = smoothstep(.32,.68, mk + (nz2-.5)*.45);
        float D = mix(uG4.x, uG4.y, k0) * (1. - smoothstep(uPom.y*.5, uPom.y, dist)) * smoothstep(.6, .85, wn.y);
        vec2 fw = fwidth(vW.xz); float lod = max(0., log2(max(fw.x, fw.y) * uTS.x * 512.) - .5);
        if (D > .002 && uPom.x > 0.) {
          gk = D / max(mix(uG4.x, uG4.y, k0), 1e-4);
          vec3 V = toC / dist; float vy = max(V.y, .12);
          vec2 full = -V.xz / vy * D;
          float n = floor(mix(min(uPom.x, ${[0, 6, 10, 20, 32][tier]}.), max(4., uPom.x*.35), vy)), stp = 1./n;
          float jit = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
          float f = 0., pf = 0., pg = 1.;
          for (int i = 0; i <= ${[0, 6, 10, 20, 32][tier]}; i++) {
            f = i == 0 ? 0. : (float(i) - jit*.5) * stp;
            if (float(i) >= n) f = 1.;
            float gap = (1. - gH(gp + full*f, k0, lod)) - f;
            if (gap <= 0.) { if (i > 0) f = mix(pf, f, saturate(pg / max(pg - gap, 1e-5))); break; }
            pf = f; pg = gap;
            if (float(i) >= n) break;
          }
          gp += full * f; uv = gp * uTS.x; uvb = gp * uG2.z;
          gh = gH(gp, k0, lod);
          ${tier >= 2 ? `vec3 Lw = inverseTransformDirection(uSunV, viewMatrix);
          if (uPom.z > 0. && Lw.y > .03 && gh < .97) {
            float rise = 1. - gh, occ = 0.; vec2 lo = Lw.xz / max(Lw.y, .15) * D * rise;
            for (int i = 1; i <= ${[0, 0, 3, 6, 10][tier]}; i++) { if (float(i) > uPom.z) break; float t = (float(i) - jit*.5) / min(uPom.z, ${[0, 0, 3, 6, 10][tier]}.); occ = max(occ, (gH(gp + lo*t, k0, lod+.5) - (gh + rise*t)) * (1. - t*.6)); }
            gsh = 1. - saturate(occ*5.) * mix(.85, .5, uTS.z) * gk;
          }` : ''}
        } else if (dist < 80.) gh = gH(gp, k0, lod);
      }
      #endif
      vec3 ca = tap(tA,uv,far)*cA;
      vec3 cb = tap(tB,uvb,far)*cB;
      // the higher grains of each surface win at the boundary
      float hb = (L3(cb) - L3(ca)) * 1.5;
      #ifdef TPOM
      if (dist < 60. && mk > .05 && mk < .95) hb = mix(hb, (textureLod(tHB, uvb, 1.).r - textureLod(tHA, uv, 1.).r) * .8, .7);
      #endif
      mk = smoothstep(.32,.68, mk + (nz2-.5)*.45 + clamp(hb,-.3,.3)*(1.-abs(mk*2.-1.)));
      vec3 fc = texture2D(tF, vW.xz*(uTS.z>.5?.006:.011)).rgb*uG3.x;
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
        float snowyR = max(uTS.z, step(.5,uTS.y));
        float ledge = smoothstep(.66,.8, wn.y + (clamp(rl,.3,2.)-1.)*.18 + (texture2D(uNoise, vW.xz*.004+vW.y*.003).r-.5)*.3 + .08) * snowyR;
        rc = mix(rc, vec3(L3(rc))*vec3(.95,1.,1.1), uTS.z*.5);
        gcol = mix(gcol, mix(rc, vec3(.8,.84,.9), ledge*.85), slope);
      }
      gcol *= mix(.8 + .4*macro, .94 + .1*macro, uTS.z);
      if (uTS.y > 0.) gcol = mix(gcol, vec3(.8,.84,.9), smoothstep(uTS.y, uTS.y+120., vW.y + nz*120. + (clamp(rl,.3,2.)-1.)*60.) * smoothstep(.6,.8,wn.y+(macro-.5)*.2));
      float ao = vMask.z; gSlope = slope;
      float gflaw = 0.;
      #ifdef TPOM
      { float nearG = (1. - smoothstep(30., 80., dist)) * (1. - slope);
        float cv = mix(.32, .12, uTS.z) * (1. - mk*uG2.y*.7);
        gcol *= mix(1., mix(1. - cv, 1. + cv*.3, smoothstep(.05, .75, gh)), nearG);
        gcol *= 1. - mix(uG4.z, uG4.w, mk) * (1. - smoothstep(.1, .6, gh)) * .3 * nearG;
        vec3 fl = texture2D(tWear, gp*.23).rgb; gflaw = fl.r - .4;
        gcol *= 1. - gflaw * mix(.25, .06, uTS.z) * nearG; }
      #endif
      diffuseColor.rgb = gcol * (1.-uWet*.35*(1.-uTS.z)) * vMask.y * mix(1., ao, .5);`,
    rough: `#ifdef TNRM
      vec3 tn = mix(texture2D(tNA,uv).xyz, texture2D(tNB,uvb).xyz, mk); roughnessFactor = mix(mix(.9, tn.b, .6), .9, slope) + gflaw*.3; nT = tn;
      #endif
      roughnessFactor = mix(roughnessFactor, .16, uG2.x*mk*(1.-slope));`,
    normal: `{ vec3 pw = (vec3(0.,rbx.y,rbx.x)+vec3(rbz.x,rbz.y,0.))*1.3*slope;
      #ifdef TNRM
      vec2 dn = (nT.xy*2.-1.) * (1.-far*.85) * (1.-slope);
      vec2 dn2 = (texture2D(tNA, uv*.11).xy*2.-1.)*(1.-slope);
      dn = dn*mix(1.,.5,uTS.z) + dn2*mix(.6,.25,uTS.z);
      pw += vec3(dn.x,0.,dn.y)*.9;
      #endif
      #ifdef TDET
      if (uTS.z > .5 && uG2.w > 0.) {
        float e = .25 + dist*.012, d0 = dune(vW.xz);
        vec2 dg = vec2(dune(vW.xz+vec2(e,0.))-d0, dune(vW.xz+vec2(0.,e))-d0)/e;
        pw.xz -= dg * .75 * (.25 + 1.1*smoothstep(.3,.7,nz*.6+nz2*.4)) * uG2.w * (1.-slope) * (1.-mk*uG2.y) * (1.-smoothstep(150.,500.,dist));
      }
      #endif
      normal = normalize((viewMatrix*vec4(normalize(wn+pw),0.)).xyz); }`,
    light: `{ float sv = mix(1., vMask.w, smoothstep(30., 70., dist)) * mix(gsh, 1., slope);
        reflectedLight.directDiffuse *= sv; reflectedLight.directSpecular *= sv;
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; }
      if (uTS.z > .5) {
        float sn = (1.-slope)*(1.-mk*uG2.y);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.12,.2,.34) * sn * ao;
        float gl = texture2D(uNoise, floor(vW.xz*40.)*.0137).a;
        float sp = step(.993, fract(gl*7.+dot(toC/dist, vec3(3.1,1.7,2.3)))) * (1.-smoothstep(4.,30.,dist));
        reflectedLight.directSpecular += uSunC * sp * .5 * sn * step(.01, dot(reflectedLight.directDiffuse, vec3(.33)));
      }
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * uG2.y * mk * .5;`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.ownMat = true;
  return mesh;
}

export function water({ y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, sky, R }) {
  const L = R.env.L, o = R.env.o;
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: {
      uTime: U.uTime, tNoise: { value: noiseTexture() }, uDeep: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) },
      uSunD: { value: R.sunDir }, uSunC: { value: L.sun.clone().multiplyScalar(R.sun.intensity) },
      uHor: { value: new THREE.Color(sky ?? o.fog ?? L.hor) }, uZen: { value: L.zen.clone().multiplyScalar(1.2) },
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
        float k=uP.y*1.5/(1.+dist*.012);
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);');
  };
  mat.customProgramCacheKey = () => 'grass';
  const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.tex = ht;
  mesh.onBeforeRender = (r_, s, cam) => { uni.uCam.value.setFromMatrixPosition(cam.matrixWorld); };
  return mesh;
}
