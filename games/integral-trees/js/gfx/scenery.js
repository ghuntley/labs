// Builds the visible world from a World's props.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { model, instance, Batch, loadKit, KITS } from './kit.js';
import { U, patch, noiseTexture, glowMat, settings, pomUniform, upgrade, deferDetail, material } from './materials.js';
import { RELIEF } from './pom.js';
import { Decals, decalMat } from './decals.js';
import { rng, hashStr, qlook, add, sub, norm, madd, len, cross, fwd } from '../../core/math.js';
import { World } from '../../core/world.js';
import { TEAMS } from '../../core/arenas.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const M4 = (p, q = [0, 0, 0, 1], s = 1) => new THREE.Matrix4().compose(V(p), new THREE.Quaternion(...q), Array.isArray(s) ? V(s) : new THREE.Vector3(s, s, s));
const facing = (n, up = [0, 1, 0]) => qlook([-n[0], -n[1], -n[2]], up); // model +Z along n
const randQ = r => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3)); return [q.x, q.y, q.z, q.w]; };
const yawQ = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

// value noise for shaping trunks
function h3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}

let barkMat, waterMat, cloudTex, coreDry, coreLush, ropeMat, woodMat, emberMat;
const barkU = { tB2: { value: null }, tMoss: { value: null }, tDecal: { value: null }, tHeight: { value: null }, uPom: pomUniform(0.075, 3), uChar: { value: 0 } };
async function shared() {
  if (barkMat) { await upgrade(); return; }
  const lin = n => tex(`tex/${n}.webp`, { srgb: false });
  const [map, map2, cl, moss, decal, grime] = await Promise.all([tex('tex/trunk.webp'), tex('tex/bark.webp'), lin('cloud'), tex('tex/moss.webp'), tex('tex/decals.webp', { repeat: false }), lin('grime'), decalMat(), ...KITS.map(loadKit)]);
  U.tGrime.value = grime;
  [coreDry, coreLush, ropeMat, woodMat] = await Promise.all([wallMat('canopydry', 0.035, 0xd0d0c8), wallMat('canopy', 0.035, 0xd0d8c8), wallMat('knit', 1.5, 0xa89878), wallMat('bark2', 0.2, 0xd8d0c8)]);
  cloudTex = await tex('tex/puffs.webp', { srgb: false, repeat: false }).catch(() => null);
  barkU.tB2.value = map2; barkU.tMoss.value = moss; barkU.tDecal.value = decal;
  const more = async () => { const [n, h] = await Promise.all([lin('trunk_n'), lin('trunk_h')]); barkU.tHeight.value = h; barkO.pom = true; barkMat.normalMap = n; barkMat.needsUpdate = true; };
  // Trunks bend their relief around the true radius of the trunk, carried in the `bend` attribute.
  const BARK = `
    varying float vBend;
    void pomBark(vec2 uv, vec3 P, vec3 N, vec3 L){
      pomUv = uv; pomDx = dFdx(uv); pomDy = dFdy(uv);
      vec3 px = dFdx(P), py = dFdy(P); float dist = length(P);
      float fade = 1. - smoothstep(uPom.z*.6, uPom.z, dist);
      if (fade <= 0. || uPom.y < 1.) return;
      vec3 gu, gv; if (!pomFrame(px, py, gu, gv)) return;
      float D = uPom.x*fade/sqrt(max(length(gu)*length(gv), 1e-10));
      vec3 V = -P/dist; float c0 = dot(N, V); vec3 tang = N*c0 - V;
      // only travel around the trunk curves away
      vec3 axis = normalize(gv - N*dot(gv, N));
      float c = max(c0, vBend > 0. ? .035 : .18);
      vec3 per = tang*(D/c); vec3 around = per - axis*dot(per, axis);
      float bend = .5*vBend*dot(around, around)/D;
      // travel along the trunk is held in check, or the relief smears
      per = around + (per - around)*min(1., c/.12);
      vec2 duv = vec2(dot(gu, per), dot(gv, per));
      float steps = max(6., floor(mix(uPom.y*1.2, uPom.y*.4, c)*(.5+.5*fade)));
      if (!pomMarch(uv, duv, bend, min(steps, 40.))) discard;
      pomLight(gu, gv, N, L, D, fade);
    }`;
  const barkSrc = pom => `${pom ? `pomBark(vMapUv, -vViewPosition, normalize(vNormal), uSunV); vec2 buv = pomUv;
      #define BK(s, q) textureGrad(s, q, pomDx, pomDy)
      float bh = pomH;` : `vec2 buv = vMapUv;
      #define BK(s, q) texture2D(s, q)
      float bh = .6;`}
    float mossy = 0.;
    { vec3 a = BK(map, buv).rgb;
      float d = length(vViewPosition);
      // a finer grain of scanned bark up close, and a broader one far off to hide the repeat
      vec3 fine = texture2D(tB2, buv*vec2(5., 4.)).rgb; float fl = dot(fine, vec3(.33));
      vec3 broad = texture2D(map, buv*vec2(.25, .2)+.37).rgb;
      float m = texture2D(uNoise, buv*vec2(.11, .07)).r, m2 = texture2D(uNoise, buv*vec2(.37, .23)+.5).g;
      vec3 col = a*mix(clamp(.55+fl*5., .6, 1.5), 1., smoothstep(20., 90., d));
      col = mix(col, col*(.5+dot(broad, vec3(.33))*4.), .6);
      col = mix(col, broad, smoothstep(300., 1200., d)*.7);
      col *= mix(vec3(.82, .8, .8), vec3(1.15, 1.08, 1.), m);
      // moss gathers in the fissures
      mossy = smoothstep(.7, .9, m2 + (1.-bh)*.25 - m*.1 + (fl-.1)*1.5) * (1.-uChar);
      vec3 mc = texture2D(tMoss, buv*vec2(3., 5.)).rgb*vec3(.75, .62, 1.2);
      col = mix(col, mc, mossy*.6);
      // decals: lichen, sap and scorch laid into the relief, one to a cell here and there
      vec2 cellq = buv*vec2(1., 1.4); vec2 id = floor(cellq); vec2 f = fract(cellq);
      float hsh = fract(sin(dot(id, vec2(127.1, 311.7)))*43758.5453);
      if (hsh < .3) {
        float kind = hsh < .12 ? 10. : hsh < .2 ? 15. : hsh < .25 ? 11. : 9.;
        if (uChar > 0.) kind = hsh < .2 ? 8. : 12.;
        vec2 o = (f - .5)/(.45 + hsh) + .5 + (vec2(fract(hsh*91.), fract(hsh*57.))-.5)*.15;
        if (all(greaterThan(o, vec2(0.))) && all(lessThan(o, vec2(1.)))) {
          vec2 at = (vec2(mod(kind, 4.), 3.-floor(kind/4.)) + o)/4.;
          vec4 dc = textureLod(tDecal, at, clamp(log2(d*.05), 0., 5.));
          col = mix(col, dc.rgb*(.5+fl*4.), dc.a*.8*smoothstep(.1, .5, bh));
        }
      }
      col = mix(col, col*.35, uChar*smoothstep(.4, .7, m2));
      diffuseColor.rgb *= col*1.35; }`;
  const barkO = {
    vhead: 'attribute float bend; varying float vBend;', vbegin: 'vBend = bend;',
    get fhead() { return 'uniform sampler2D tB2, tMoss, tDecal; uniform float uChar;' + (barkO.pom && settings.pom > 0 ? BARK : ''); }, uniforms: barkU, pom: false,
    get map() { return barkSrc(barkO.pom && settings.pom > 0); },
    rough: 'roughnessFactor = mix(roughnessFactor, 1., mossy);',
  };
  barkMat = patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) }), 'bark', barkO);
  if (settings.detail) await more(); else deferDetail(more);
  emberMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, tN: { value: cl }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime,uK; uniform sampler2D tN; varying vec2 vUv;
      void main(){ vec2 q=vUv*2.-1.; float r=length(q); vec3 n=texture2D(tN,vUv*2.).rgb; vec3 n2=texture2D(tN,vUv*6.+uTime*.01).rgb;
        float rings=.5+.5*sin(r*60.+n.r*12.); float heat=smoothstep(.45,.75,n.g*.6+n2.r*.5+rings*.15)*(1.-smoothstep(.75,1.,r));
        heat*=.75+.25*sin(uTime*2.+n.r*20.);
        vec3 c=vec3(.03,.02,.018)*(.5+n2.b)+mix(vec3(1.2,.15,.02),vec3(4.,1.6,.4),heat*heat)*heat*uK;
        gl_FragColor=vec4(c,1.); }` });
  waterMat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { tN: { value: cl }, uTime: U.uTime, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFog: { value: 0.001 }, tSky: { value: null }, uCube: { value: 0 } },
    vertexShader: `uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec3 vO;
      void main(){ vO=position; vec3 p=position*(1.+.012*sin(position.x*5.+uTime*.7)*sin(position.y*4.+uTime*.5)+.008*sin(position.z*9.-uTime));
      vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tN; uniform samplerCube tSky; uniform float uTime,uFog,uCube; uniform vec3 uSun,uSunC,uSky,uDeep; varying vec3 vW; varying vec3 vN; varying vec3 vO;
      void main(){ vec3 o=normalize(vO); float t=uTime*.02;
        vec3 n1=texture2D(tN,o.xy*.8+t).rgb, n2=texture2D(tN,o.zy*1.3-t*1.3).rgb, n3=texture2D(tN,o.xz*3.1+t*2.).rgb;
        vec3 N=normalize(vN+(n1+n2+n3-1.5)*.35); vec3 Vd=normalize(cameraPosition-vW); bool inn=!gl_FrontFacing; if(inn) N=-N;
        float f=pow(1.-max(dot(N,Vd),0.),4.); vec3 R=reflect(-Vd,N);
        float spec=pow(max(dot(R,uSun),0.),300.)*8.+pow(max(dot(R,uSun),0.),30.)*.3;
        float weed=smoothstep(.5,.75,texture2D(tN,o.xy*.5+o.z*.3).r);
        float lit=.35+.65*max(dot(normalize(vN),uSun)*.5+.5,0.);
        vec3 body=mix(vec3(.02,.16,.2),vec3(.08,.3,.16),weed*.7)*lit*(uSky*1.5+.2);
        body+=vec3(.1,.4,.4)*pow(max(dot(-Vd,uSun),0.),4.)*.6;
        vec3 refl=uCube>.5?min(textureCube(tSky,R).rgb,vec3(4.)):mix(uDeep,uSky,.5+.5*sin(R.x*3.+R.y*2.));
        vec3 c=mix(body,refl,.1+.85*f)+uSunC*spec;
        float a=.6+.4*f;
        float d=length(cameraPosition-vW); c=mix(c,uSky,1.-exp(-d*uFog));
        if(inn){ // seen from within: a clear window overhead, a mirror toward the rim
          float win=smoothstep(.55,.8,dot(N,Vd)); float glint=smoothstep(.6,.8,n3.g*.6+n2.r*.5);
          c=vec3(.03,.2,.24)*(.6+uSky)+uSunC*vec3(.5,.9,.9)*(glint*.25+pow(max(dot(-Vd,uSun),0.),12.)*.8);
          a=mix(.85,.12,win)+glint*.1; }
        gl_FragColor=vec4(c,a); }`,
  });
}

/** Radius of the drawn bark at an angle and height. */
function barkR(R, a, y, seed) {
  const cx = Math.cos(a), cz = Math.sin(a), k = R / 30, amp = Math.min(5, R * 0.05);
  const ridge = vn(cx * k * 2.2 + seed, y / 90, cz * k * 2.2), big = vn(cx * k * 0.5 + seed, y / 260, cz * k * 0.5), fine = vn(cx * k * 7, y / 14, cz * k * 7 + seed), f = 1 - Math.abs(ridge * 2 - 1);
  return R + ((big - 0.5) * 1.6 - f * f * 1.4 + (fine - 0.5) * 0.5) * amp - amp * 0.2;
}

/** A trunk of radius R. Rings crowd around the play area and thin out with distance. */
function trunkGeo(R, y0, y1, yc, q, seed, coarse = 1) {
  const seg = Math.round((R > 60 ? 160 : 64) * (0.5 + 0.5 * Math.min(1, q)) / coarse);
  const ys = [yc]; let step = (R > 60 ? 6 : 4) * coarse; if (q < 0.5) step *= 2;
  for (const dir of [1, -1]) { let y = yc, s = step; for (;;) { y += dir * s; if (Math.abs(y - yc) > 350) s *= 1.18; const lim = dir > 0 ? y1 : y0; if ((dir > 0 && y >= lim) || (dir < 0 && y <= lim)) { dir > 0 ? ys.push(lim) : ys.unshift(lim); break; } dir > 0 ? ys.push(y) : ys.unshift(y); } }
  const n = (seg + 1) * ys.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), T = new Float32Array(n * 2), I = [];
  const rep = Math.max(2, Math.round(2 * Math.PI * R / 30)), tile = 2 * Math.PI * R / rep, amp = Math.min(5, R * 0.05);
  ys.forEach((y, j) => {
    const far = Math.min(1, Math.max(0, 1 - (Math.abs(y - yc) - 600) / 1500));
    for (let i = 0; i <= seg; i++) {
      const a = (i % seg) / seg * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a), k = R / 30;
      const ridge = vn(cx * k * 2.2 + seed, y / 90, cz * k * 2.2), big = vn(cx * k * 0.5 + seed, y / 260, cz * k * 0.5), fine = vn(cx * k * 7, y / 14, cz * k * 7 + seed);
      const furrow = 1 - Math.abs(ridge * 2 - 1);
      const d = ((big - 0.5) * 1.6 - furrow * furrow * 1.4 + (fine - 0.5) * 0.5) * amp * far;
      const r = R + d - amp * 0.2, o = j * (seg + 1) + i;
      P[o * 3] = cx * r; P[o * 3 + 1] = y; P[o * 3 + 2] = cz * r;
      const sh = 0.6 + 0.55 * (1 - furrow * furrow) * (0.6 + 0.6 * big), moss = Math.max(0, vn(cx * k + 9, y / 60, cz * k) - 0.62) * 2;
      C[o * 3] = sh * (1 - moss * 0.3); C[o * 3 + 1] = sh * (0.97 + moss * 0.05); C[o * 3 + 2] = sh * (0.94 - moss * 0.35);
      T[o * 2] = i / seg * rep; T[o * 2 + 1] = y / (tile * 1.8);
      if (i < seg && j < ys.length - 1) I.push(o, o + seg + 1, o + 1, o + 1, o + seg + 1, o + seg + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.setAttribute('bend', new THREE.BufferAttribute(new Float32Array(n).fill(1 / R), 1));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

function tubeGeo(a, b, r0, r1, seed = 1) {
  const A = V(a), B = V(b), d = B.clone().sub(A), L = d.length(); d.normalize();
  const g = new THREE.CylinderGeometry(r1, r0, L, r0 > 20 ? 40 : 20, Math.max(2, Math.min(60, Math.round(L / Math.max(6, r0)))), false);
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3).fill(1), nrm = g.attributes.normal;
  const rep = Math.max(1, Math.round(2 * Math.PI * r0 / 24)), tile = 2 * Math.PI * r0 / rep, f = 3 / Math.max(r0, 1);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), side = Math.abs(nrm.getY(i)) < 0.9, k = 1 + (vn(x * f + seed, y * f * 0.3, z * f) - 0.5) * 0.2;
    p.setXYZ(i, x * k, y, z * k); uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * L / (tile * 1.25));
    if (side) { const s = 0.7 + (k - 0.9) * 2.5; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('bend', new THREE.BufferAttribute(new Float32Array(p.count).fill(1 / ((r0 + r1) / 2)), 1));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** The torn, glowing end of a broken trunk. */
function brokenEnd(R, dir) {
  const g = new THREE.RingGeometry(0.01, R * 0.99, 48, 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y) / R;
    uv.setXY(i, x / R / 2 + 0.5, y / R / 2 + 0.5);
    const h = (vn(x / R * 5 + 9, y / R * 5, dir + 3) - 0.4) * R * 0.35 + (vn(x / R * 14, y / R * 14 + 5, 1) - 0.5) * R * 0.15;
    p.setXYZ(i, x, dir * h * Math.min(1, (1 - r) * 5), y);
  }
  g.computeVertexNormals(); return g;
}

/** A limb that wanders through a list of points, tapering from r0 to r1. */
function limbGeo(pts, r0, r1, seg = 10, n = 24, seed = 1) {
  const curve = new THREE.CatmullRomCurve3(pts.map(V)), L = curve.getLength(), fr = curve.computeFrenetFrames(n, false);
  const P = [], N = [], T = [], C = [], I = [], K = [], rep = Math.max(1, Math.round(2 * Math.PI * r0 / 6)), tile = 2 * Math.PI * r0 / rep;
  for (let j = 0; j <= n; j++) {
    const t = j / n, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= seg; i++) {
      const a = (i % seg) / seg * Math.PI * 2, d = fr.normals[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[j], Math.sin(a));
      const k = 0.85 + 0.3 * vn(d.x * 1.5 + seed, d.y * 1.5 + t * 6, d.z * 1.5);
      P.push(c.x + d.x * r * k, c.y + d.y * r * k, c.z + d.z * r * k); N.push(d.x, d.y, d.z); T.push(i / seg * rep, t * L / (tile * 1.3)); C.push(k, k, k); K.push(1 / r);
      if (i < seg && j < n) { const o = j * (seg + 1) + i; I.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('bend', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  return g;
}

/** How far the drawn wall of a warren lies behind its collision. */
const swell = (x, y, z) => 1.0 + vn(x * 0.12, y * 0.12, z * 0.12) * 1.6 + vn(x * 0.35, y * 0.35, z * 0.35) * 0.6;

/** Inner surface of a warren, by surface nets over the union of its hollows. */
function warrenGeo(w, cell, tint) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const h of w.inside) for (const p of [h.a, h.b]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - h.r - 6); hi[i] = Math.max(hi[i], p[i] + h.r + 6); }
  const N = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), [nx, ny, nz] = N;
  const F = new Float32Array(nx * ny * nz).fill(50);
  const segs = w.inside.map(h => ({ t: 1, a: h.a, b: h.b, r: h.r, r2: h.r }));
  const n3 = [0, 0, 0], p = [0, 0, 0];
  for (const s of segs) {
    const i0 = [0, 1, 2].map(i => Math.max(0, Math.floor((Math.min(s.a[i], s.b[i]) - s.r - 4 - lo[i]) / cell))), i1 = [0, 1, 2].map(i => Math.min(N[i] - 1, Math.ceil((Math.max(s.a[i], s.b[i]) + s.r + 4 - lo[i]) / cell)));
    for (let k = i0[2]; k <= i1[2]; k++) for (let j = i0[1]; j <= i1[1]; j++) for (let i = i0[0]; i <= i1[0]; i++) {
      p[0] = lo[0] + i * cell; p[1] = lo[1] + j * cell; p[2] = lo[2] + k * cell;
      const o = i + nx * (j + ny * k), d = World.sd(s, p, n3); if (d < F[o]) F[o] = d;
    }
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + nx * (j + ny * k); if (Math.abs(F[o]) < 5) F[o] -= swell(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
  const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const at = (i, j, k) => i + nx * (j + ny * k);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m++; }
    if (m === 0 || m === 8) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    const v = idx[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
    const quad = (a, b, d, e, f) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; f ? I.push(a, b, d, a, d, e) : I.push(a, d, b, a, e, d); };
    const s0 = c[0] < 0;
    if (j > 0 && k > 0 && s0 !== c[1] < 0) quad(v, idx[at(i, j - 1, k)], idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], !s0);
    if (i > 0 && k > 0 && s0 !== c[2] < 0) quad(v, idx[at(i, j, k - 1)], idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)], !s0);
    if (i > 0 && j > 0 && s0 !== c[4] < 0) quad(v, idx[at(i - 1, j, k)], idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], !s0);
  }
  // face every triangle inward and take smooth normals from the field itself
  const NN = new Float32Array(P.length), col = new Float32Array(P.length), tc = new THREE.Color(tint), e = cell * 0.7;
  const at3 = (x, y, z) => F[Math.max(0, Math.min(nx - 1, x)) + nx * (Math.max(0, Math.min(ny - 1, y)) + ny * Math.max(0, Math.min(nz - 1, z)))];
  const field = (x, y, z) => {
    const fx = (x - lo[0]) / cell, fy = (y - lo[1]) / cell, fz = (z - lo[2]) / cell, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, t = fz - k;
    const L = (a, b, s) => a + (b - a) * s, row = (b, c) => L(at3(i, j + b, k + c), at3(i + 1, j + b, k + c), u);
    return L(L(row(0, 0), row(1, 0), v), L(row(0, 1), row(1, 1), v), t);
  };
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    let gx = field(x - e, y, z) - field(x + e, y, z), gy = field(x, y - e, z) - field(x, y + e, z), gz = field(x, y, z - e) - field(x, y, z + e);
    const l = Math.hypot(gx, gy, gz) || 1; NN[i] = gx / l; NN[i + 1] = gy / l; NN[i + 2] = gz / l;
    const s = (0.55 + 0.7 * vn(x * 0.08, y * 0.08, z * 0.08)) * (1.25 - swell(x, y, z) * 0.18);
    col[i] = tc.r * s; col[i + 1] = tc.g * s; col[i + 2] = tc.b * s;
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    if ((uy * vz - uz * vy) * NN[a] + (uz * vx - ux * vz) * NN[a + 1] + (ux * vy - uy * vx) * NN[a + 2] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); g.setIndex(I);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
let wallMats = {};
async function wallMat(name, scale = 0.15, tint = 0xffffff, o = {}) {
  const key = name + scale + tint + JSON.stringify(o);
  if (wallMats[key]) return wallMats[key];
  const [map, nmap, hmap] = await Promise.all([tex(`tex/${name}.webp`), tex(`tex/${name}_n.webp`, { srgb: false }), tex(`tex/${name}_h.webp`, { srgb: false })]);
  const leafy = name.startsWith('canopy');
  // Triplanar PBR: albedo, normal and roughness projected along the three axes.
  // Relief is marched through the dominant projection. `vBend` carries the curvature of convex bodies.
  return (wallMats[key] = patch(new THREE.MeshStandardMaterial({ map, color: tint, vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'wall' + (leafy ? 'L' : ''), {
    vhead: 'attribute float bend; varying vec3 vWN; varying float vBend;', vbegin: 'vWN = normalize(mat3(modelMatrix)*objectNormal); vBend = bend;',
    fhead: 'uniform sampler2D tNR; uniform float uScale; uniform float uGain; varying vec3 vWN; varying float vBend;',
    uniforms: { tNR: { value: nmap }, uScale: { value: scale }, uGain: { value: o.gain ?? 1.6 }, tHeight: { value: hmap }, uPom: pomUniform(o.depth ?? RELIEF[name] ?? 0.03, o.reach ?? 1) }, pom: true,
    get map() { return `vec3 wn = normalize(vWN); vec3 R = vW - cameraPosition; float dist = length(R); R /= dist;
      if (!gl_FrontFacing) wn = -wn;
      vec3 bw = pow(abs(wn), vec3(6.)); bw /= bw.x+bw.y+bw.z; vec3 wp = vW*uScale;
      vec3 gx = dFdx(wp), gy = dFdy(wp);
      ${settings.pom > 0 ? `{
        float fade = 1. - smoothstep(uPom.z*.6, uPom.z, dist);
        vec3 an = abs(wn); int ax = an.x > an.y && an.x > an.z ? 0 : an.y > an.z ? 1 : 2;
        vec2 q = ax == 0 ? wp.zy : ax == 1 ? wp.xz : wp.xy, rq = ax == 0 ? R.zy : ax == 1 ? R.xz : R.xy;
        pomDx = ax == 0 ? gx.zy : ax == 1 ? gx.xz : gx.xy; pomDy = ax == 0 ? gy.zy : ax == 1 ? gy.xz : gy.xy;
        if (fade > 0. && uPom.y >= 1.) {
          float D = uPom.x*fade, c0 = abs(dot(wn, R));
          float cc = max(c0, vBend > 0. ? .05 : .3);
          vec3 tg = R - wn*dot(wn, R); float x = length(tg)*D/cc;
          float bend = .5*(vBend/uScale)*x*x/D;
          vec2 duv = rq*(D/(bend > .25 ? cc : max(c0, .3)));
          if (!pomMarch(q, duv, bend, max(6., floor(mix(uPom.y, uPom.y*.4, c0)*(.5+.5*fade))))) discard;
          vec2 o = pomUv - q; if (ax == 0) wp.zy += o; else if (ax == 1) wp.xz += o; else wp.xy += o;
          pomCav = mix(1., .5+.5*smoothstep(0., .85, pomH), fade);
        }
      }` : ''}
      vec3 tc = textureGrad(map, wp.zy, gx.zy, gy.zy).rgb*bw.x + textureGrad(map, wp.xz, gx.xz, gy.xz).rgb*bw.y + textureGrad(map, wp.xy, gx.xy, gy.xy).rgb*bw.z;
      vec3 nx = textureGrad(tNR, wp.zy, gx.zy, gy.zy).xyz, ny = textureGrad(tNR, wp.xz, gx.xz, gy.xz).xyz, nz = textureGrad(tNR, wp.xy, gx.xy, gy.xy).xyz;
      vec3 nr = nx*bw.x + ny*bw.y + nz*bw.z;
      vec3 pert = vec3(0., nx.y*2.-1., nx.x*2.-1.)*bw.x + vec3(ny.x*2.-1., 0., ny.y*2.-1.)*bw.y + vec3(nz.x*2.-1., nz.y*2.-1., 0.)*bw.z;
      ${leafy ? `// broad variation so that the repeat does not show across a whole jungle
      float mv = texture2D(uNoise, (vW.xz + vW.y*.7)*uScale*.09).r, mv2 = texture2D(uNoise, (vW.zy + vW.x*.6)*uScale*.31).g;
      tc *= mix(vec3(.7, .75, .8), vec3(1.25, 1.15, .95), mv)*(.8+.4*mv2);` : ''}
      diffuseColor.rgb *= tc*uGain;`; },
    rough: 'roughnessFactor = nr.b;',
    normal: 'normal = normalize(normal + mat3(viewMatrix)*pert*1.2);',
    light: leafy ? 'reflectedLight.directDiffuse += diffuseColor.rgb*uSunC*vec3(1., 1., .7)*.06*saturate(dot(normal, uSunV)*.5+.5);' : '',
  }));
}

/** A lumpy ball of foliage in world space. */
function massGeo(c, rad, detail = 5, lump = 0.04, seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal;
  const R = Array.isArray(rad) ? rad : [rad, rad, rad], col = new Float32Array(p.count * 3), K = new Float32Array(p.count).fill(1 / Math.min(...R));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), v = vn(x * 3 + seed, y * 3, z * 3) * 0.65 + vn(x * 9, y * 9 + seed, z * 9) * 0.35, k = 1 + (v - 0.5) * 2 * lump;
    p.setXYZ(i, c[0] + x * R[0] * k, c[1] + y * R[1] * k, c[2] + z * R[2] * k);
    const l = Math.hypot(x / R[0], y / R[1], z / R[2]); n.setXYZ(i, x / R[0] / l, y / R[1] / l, z / R[2] / l);
    const s = 0.6 + 0.8 * v; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('bend', new THREE.BufferAttribute(K, 1));
  g.computeBoundingSphere();
  return g;
}
const white = g => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };

/** Cloud sprites baked from ray-marched volumes. Each faces the eye and turns its lit crown toward the sun. */
function clouds(list, env) {
  if (!cloudTex || !list.length) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1.5, -1, 0, 1.5, -1, 0, 1.5, 1, 0, -1.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 2);
  list.forEach((c, i) => { a.set([c[0], c[1], c[2], c[3] * 1.25], i * 4); b.set([c[4], c[5]], i * 2); });
  g.setAttribute('ic', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('id', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = list.length;
  const k = env.gain ?? 1, sun = V(env.dir).normalize();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tC: { value: cloudTex }, tN: { value: noiseTexture() }, uLit: { value: new THREE.Color(env.lit).multiplyScalar(k * 1.25) }, uDark: { value: new THREE.Color(env.dark).lerp(new THREE.Color(env.deep), 0.25).multiplyScalar(k * 1.1) },
      uFog: { value: new THREE.Color(env.haze).multiplyScalar(k) }, uFog2: { value: new THREE.Color(env.deep).lerp(new THREE.Color(env.haze), 0.25).multiplyScalar(k) },
      uSun: { value: sun }, uSunC: { value: new THREE.Color(env.sun).multiplyScalar(Math.min(env.power ?? 3, 3.5) * 0.5) }, uD: { value: (env.dens || 0.001) * 0.8 }, uA: { value: env.clouds > 2 ? 0.7 : 0.95 } },
    vertexShader: `attribute vec4 ic; attribute vec2 id; uniform vec3 uSun; varying vec2 vUv; varying vec3 vL; varying float vD; varying float vA; varying vec2 vQ; varying vec3 vR;
      void main(){ vec3 to=ic.xyz-cameraPosition; vD=length(to); vec3 f=to/vD;
        // a fixed lean keeps the crown steady when the sun lies along the line of sight
        vec3 lean=vec3(cos(id.y),sin(id.y)*.6,sin(id.y*1.7));
        vec3 up=uSun-f*dot(uSun,f)+(lean-f*dot(lean,f))*.25; up=normalize(up+vec3(0,1e-3,0));
        vec3 rt=normalize(cross(f,up)); up=cross(rt,f);
        vec3 w=ic.xyz+(rt*position.x+up*position.y)*ic.w; vR=w-cameraPosition;
        float mu=dot(f,uSun); vL=vec3(length(uSun-f*mu),max(-mu,0.),max(mu,0.));
        float t=floor(id.x); vec2 q=position.xy/vec2(3.,2.)+.5; if(fract(id.y*7.3)>.5) q.x=1.-q.x;
        vUv=q*.5+vec2(mod(t,2.),floor(t/2.))*.5;
        vQ=position.xy+ic.xy*.01; vA=smoothstep(ic.w*.5,ic.w*1.8,vD); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D tC,tN; uniform vec3 uLit,uDark,uFog,uFog2,uSun,uSunC; uniform float uD,uA; varying vec2 vUv; varying vec3 vL; varying float vD; varying float vA; varying vec2 vQ; varying vec3 vR;
      void main(){ vec4 t=texture2D(tC,vUv); if(t.a<.01) discard;
        vec3 w=vL*vL; w/=w.x+w.y+w.z+1e-3;
        float l=t.r*w.x+(.3+.7*t.g)*w.y+t.b*.8*w.z;
        float f=texture2D(tN,vQ*1.7).g;
        l=clamp(l+(f-.5)*.08,0.,1.);
        vec3 c=mix(uDark,uLit,pow(l,.8));
        vec3 rd=normalize(vR); float sd=max(dot(rd,uSun),0.);
        c+=uSunC*(pow(sd,6.)*.25+pow(sd,24.)*.8)*(.25+t.b);
        vec3 fog=mix(uFog,uFog2,pow(abs(rd.z),1.5))+uSunC*(pow(sd,6.)*.12+pow(sd,40.)*.3);
        c=mix(c,fog,1.-exp(-vD*uD));
        gl_FragColor=vec4(c,t.a*vA*uA); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}

function flowMat(color, k = 1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(color).multiplyScalar(k) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D tN; uniform vec3 uC; varying vec2 vUv;
      void main(){ float n=texture2D(tN,vec2(vUv.x*2.,vUv.y*30.+uTime*.4)).r, m=texture2D(tN,vec2(vUv.x*5.,vUv.y*60.+uTime*.7)).g;
        float e=smoothstep(0.,.3,vUv.x+(n-.5)*.3)*smoothstep(1.,.7,vUv.x+(n-.5)*.3);
        gl_FragColor=vec4(uC*(.6+.8*m)+smoothstep(.6,.8,m)*.6, e*.85); }` });
}

/** Shafts of daylight falling through gaps in the foliage. Each is a soft column whose brightness follows the depth of air crossed. */
function shafts(list, color, dir) {
  if (!list.length) return null;
  const g = new THREE.CylinderGeometry(0.6, 1, 1, 20, 1, true).translate(0, -0.5, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uTime: U.uTime, tN: { value: noiseTexture() } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vS;
      void main(){ vUv=uv; vec4 w=instanceMatrix*vec4(position,1.); vS=instanceMatrix[3].x*.37; vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal); vec4 mv=viewMatrix*w; vV=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uTime; uniform sampler2D tN; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vS;
      void main(){ float d=length(vV); float body=pow(abs(dot(normalize(vN),-vV/d)),2.5);
        float streak=.5+texture2D(tN,vec2(vUv.x*2.+vS,uTime*.02+vS)).r;
        float a=body*streak*smoothstep(0.,.5,vUv.y)*smoothstep(1.,.85,vUv.y)*smoothstep(2.,10.,d);
        gl_FragColor=vec4(uC*a*.09,1.); }` });
  const im = new THREE.InstancedMesh(g, m, list.length), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(dir).normalize());
  list.forEach(([p, r, L], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(V(p), q, new THREE.Vector3(r, L, r))));
  im.frustumCulled = false; im.renderOrder = 12; im.userData.own = true;
  return im;
}

/** The lower end of an integral tree, seen whole enough to read its curve: trunk, bend and wind-combed tuft. */
function heroTree(sc, pr, B, md, q) {
  const r = rng(pr.seed || 5), R = pr.r, o = pr.p;
  const spine = new THREE.CatmullRomCurve3([[0, 5200], [0, 2400], [-15, 1100], [-70, 600], [-190, 280], [-380, 90], [-640, 0], [-950, -30], [-1300, -40]].map(([x, y]) => new THREE.Vector3(o[0] + x, o[1] + y, o[2])), false, 'centripetal');
  const L = spine.getLength(), n = 220, seg = 48, P = [], N = [], T = [], C = [], K = [], I = [];
  const radAt = s => { const e = L - s; return R * (e > 1500 ? 1 : 0.08 + 0.92 * Math.pow(e / 1500, 0.8)); };
  const rep = Math.round(2 * Math.PI * R / 30), Z = new THREE.Vector3(0, 0, 1);
  // samples crowd toward the bend
  const sAt = j => L * (1 - Math.pow(1 - j / n, 2.2));
  for (let j = 0; j <= n; j++) {
    const s = sAt(j), u = Math.min(1, s / L), c = spine.getPointAt(u), t = spine.getTangentAt(u), b = new THREE.Vector3().crossVectors(t, Z).normalize(), rad = radAt(s);
    for (let i = 0; i <= seg; i++) {
      const a = (i % seg) / seg * Math.PI * 2, d = b.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a));
      const ridge = vn(d.x * 5 + 3, s / 120, d.z * 5 + d.y * 5), f = 1 - Math.abs(ridge * 2 - 1), k = 1 - f * f * 0.05 + (vn(d.x * 1.5, s / 300, d.z * 1.5) - 0.5) * 0.08;
      P.push(c.x + d.x * rad * k, c.y + d.y * rad * k, c.z + d.z * rad * k); N.push(d.x, d.y, d.z); T.push(i / seg * rep, -s / 54);
      const sh = 0.65 + 0.45 * (1 - f * f); C.push(sh, sh * 0.97, sh * 0.94); K.push(1 / rad);
      if (i < seg && j < n) { const v = j * (seg + 1) + i; I.push(v, v + 1, v + seg + 1, v + 1, v + seg + 2, v + seg + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('bend', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  // make sure faces wind outward
  { const A = new THREE.Vector3(P[0], P[1], P[2]), Bv = new THREE.Vector3(P[3], P[4], P[5]).sub(A), w = (seg + 1) * 3, Cv = new THREE.Vector3(P[w], P[w + 1], P[w + 2]).sub(A);
    if (Bv.cross(Cv).dot(new THREE.Vector3(N[0], N[1], N[2])) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } } }
  const trunkM = sc.mesh(g, barkMat); trunkM.receiveShadow = trunkM.castShadow = true;
  const at = e => spine.getPointAt(Math.min(1, (L - e) / L)).toArray(), tan = e => spine.getTangentAt(Math.min(0.999, (L - e) / L)).toArray();
  const put = (k, p, qq, s, sh = false) => B.many(md[k], M4(p, qq, s), null, sh, 600);
  // growth on the bark above the tuft
  for (let i = 0; i < 90 * q; i++) {
    const e = r.range(1350, 2800), c = at(e), a = r() * 6.283, d = [Math.cos(a), 0, Math.sin(a)], p = madd(c, d, R - 3);
    if (i % 5 === 0) put(r() < 0.6 ? 'fan' : 'fan2', p, facing(d), r.range(1.2, 2.4), true);
    else put(r.pick(['fronds', 'spray', 'sprayteal', 'hang']), p, facing(d), r.range(3, 6));
  }
  // the brush: lobes of foliage gathered along the bend, each combed downwind
  const E = 1400, prof = e => { const t = 1 - e / E; return 20 + 150 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t * 0.95 + 0.02)), 0.85)), 1.2); };
  const qq = Math.max(0.5, q), wind = new THREE.Vector3(-1, 0, 0);
  const combed = (k, p, s, tone, sh) => {
    const qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), wind.clone().add(new THREE.Vector3(0, r.range(-0.3, 0.3), r.range(-0.3, 0.3))).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r() * 6.283));
    B.many(md[k], M4(p, [qn.x, qn.y, qn.z, qn.w], [s * 1.5, s, s]), tone, sh, 600);
  };
  for (let e = E - 80; e > 40; e -= 90) {
    const c = at(e), rad = prof(e);
    const m = sc.mesh(massGeo(c, [rad * 1.0, rad * 0.5, rad * 0.6], 5, 0.3, e & 31), coreLush); m.receiveShadow = true; m.castShadow = true;
  }
  const lobes = Math.round(70 * qq);
  for (let i = 0; i < lobes; i++) {
    const e = 30 + (E - 30) * ((i + r()) / lobes), c = at(e), rad = prof(e), a = i * 2.39996 + r(), t = tan(e), b = norm(cross(t, [0, 0, 1]));
    const d = add(madd([0, 0, 0], b, Math.cos(a) * 0.8), [0, 0, Math.sin(a)]);
    const lr = rad * r.range(0.3, 0.5), lc = madd(c, d, rad * r.range(0.55, 0.95));
    const hue = r(), v = r.range(0.75, 1.15), tone = new THREE.Color(v * (0.85 + hue * 0.3), v, v * (1.05 - hue * 0.3));
    const core = sc.mesh(massGeo(lc, [lr * 1.1, lr * 0.6, lr * 0.7], 3, 0.25, i & 31), coreLush); core.receiveShadow = true; core.castShadow = true;
    const kind = i % 9 === 4 ? 'clumpbloom' : 'clump';
    for (let k = 0; k < 9; k++) {
      const o2 = r.dir(); if (o2[0] * d[0] + o2[1] * d[1] + o2[2] * d[2] < -0.3) { o2[0] = -o2[0]; o2[1] = -o2[1]; o2[2] = -o2[2]; }
      combed(k % 3 ? 'clump' : kind, add(lc, [o2[0] * lr * 1.2, o2[1] * lr * 0.7, o2[2] * lr * 0.8]), Math.max(1.2, lr / 16) * r.range(0.7, 1.2), tone, k % 3 === 0);
    }
  }
  // spine branches combed downwind
  for (let i = 0; i < 16 * qq; i++) {
    const e = r.range(150, 1100), c = at(e), rad = prof(e), a = r() * 6.283, out = norm([-1.8, Math.cos(a) * 0.55, Math.sin(a) * 0.8]), l = r.range(80, 140);
    const base = madd(c, [0, Math.cos(a), Math.sin(a)], rad * 0.6), pt = t => add(madd(base, out, l * t), [-l * 0.4 * t * t, 0, 0]);
    const lg = limbGeo([0, 0.35, 0.7, 1].map(pt), 4, 0.5, 6, 10, i); const uv = lg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3, uv.getY(k) * 0.3);
    sc.mesh(lg, barkMat).receiveShadow = true;
    for (let k = 1; k <= 10; k++) { const t = k / 10; combed('clump', add(pt(t), [0, r.range(-5, 5), r.range(-5, 5)]), (2.6 - t * 1.8) * r.range(0.8, 1.2), null, false); }
  }
}

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = new THREE.Group(); R.scene.add(this.root); this.anim = []; this.own = []; this.refs = {}; }

  clear() {
    this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const d of this.own) d.dispose();
    this.root.clear(); this.anim = []; this.own = []; this.refs = {}; this.R.lights = [];
  }
  mesh(g, m, parent = this.root, own = true) { const o = new THREE.Mesh(g, m); o.userData.own = true; if (own && m !== barkMat && m !== waterMat && m !== emberMat && !Object.values(wallMats).includes(m)) this.own.push(m); parent.add(o); return o; }
  /** Where the drawn surface lies under a collision point, for marks left on it. */
  surface(p, n, s) {
    if (s.kind === 'deck') return n[1] > 0.9 ? [p[0], p[1] + 0.06, p[2]] : null;
    if (s.kind !== 'trunk') return null;
    const t = this.w.trunks?.find(t => Math.abs(t.x - s.a[0]) < 1 && Math.abs(t.z - s.a[2]) < 1); if (!t) return null;
    const a = Math.atan2(p[2] - t.z, p[0] - t.x), r = barkR(t.r, a, p[1], Math.round(t.x) & 63) + 0.3;
    return [t.x + Math.cos(a) * r, p[1], t.z + Math.sin(a) * r];
  }
  light(p, color, i, range, flicker) { this.R.lights.push({ pos: V(p), color, i, range, flicker }); }

  async build(w, env) {
    await shared();
    this.clear(); this.w = w; this.env = env;
    const names = ['fan', 'fan2', 'hand', 'ledge', 'rock0', 'rock1', 'rock2', 'slab', 'parasol', 'podbush', 'hair', 'clump', 'clumpdry', 'clumpbloom', 'clumpfar', 'spray', 'sprayteal', 'spraydry', 'spraylush', 'spraybloom', 'fronds', 'yfern', 'weed', 'hang', 'den', 'hut', 'hutL', 'deck', 'stand', 'mast', 'station', 'pad', 'cookpot', 'vat', 'hammock', 'crops', 'winch', 'drum', 'pinion', 'pump', 'nest', 'comlink', 'heartroot', 'campfire', 'strut', 'dq', 'petal', 'funnel', 'treemouth', 'fartree', 'fartree2', 'cabin', 'discipline', 'raft', 'knot', 'crate', 'barrel', 'coil', 'sacks', 'logs', 'case', 'lamp', 'rack'];
    const md = this.md = Object.fromEntries(await Promise.all(names.map(async n => [n, await model(n)])));
    const q = this.R.q.density, r = rng(hashStr(w.id || 'x')), B = new Batch(), D = new Decals(), cr = rng(hashStr(w.id || 'x') + 99);
    // places the story uses, kept clear of dressing
    const marks = [...Object.values(w.marks), ...(w.lore || [])], others = w.props.filter(o => o.kind !== 'deck' && o.kind !== 'trunk' && o.kind !== 'warren' && o.kind !== 'cable' && o.kind !== 'tuft' && o.kind !== 'branch');
    const clearOf = (p, d) => !marks.some(m => Math.hypot(m[0] - p[0], m[2] - p[2]) < d && Math.abs(m[1] - p[1]) < 12) && !others.some(o => len(sub(o.p, p)) < d + 3);
    const clutter = (c, n, hx, hz, kinds, s = 1.3) => {
      // gathered in small groups along the rim
      const groups = Math.max(1, Math.round(n / 3));
      for (let gI = 0; gI < groups; gI++) {
        const side = cr.int(0, 3), t = cr.range(-0.85, 0.85), e = 0.86;
        const gx = side < 2 ? (side ? e : -e) * hx : t * hx, gz = side < 2 ? t * hz : (side === 2 ? e : -e) * hz;
        for (let i = 0; i < Math.max(1, Math.round(3 * Math.max(0.4, q))); i++) {
          const at = [c[0] + gx + cr.range(-1.6, 1.6) * s, c[1], c[2] + gz + cr.range(-1.6, 1.6) * s], k = cr.pick(kinds);
          if (Math.abs(at[0] - c[0]) > hx * 0.93 || Math.abs(at[2] - c[2]) > hz * 0.93 || !clearOf(at, 3.5)) continue;
          many(k, at, yawQ(cr() * 6.283), s * cr.range(0.85, 1.2));
        }
      }
    };
    barkU.uChar.value = w.env === 'ember' ? 1 : 0;
    const u = waterMat.uniforms; u.uSun.value.set(...env.dir).normalize(); u.uSunC.value.set(env.sun).multiplyScalar(env.power * 0.4); u.uSky.value.set(env.haze).multiplyScalar(env.gain ?? 1); u.uDeep.value.set(env.deep); u.uFog.value = env.dens || 0; u.tSky.value = this.R.sky.cube?.texture || null; u.uCube.value = u.tSky.value ? 1 : 0;
    const dry = w.env === 'dry';
    const put = (n, p, qq, s, tint) => B.add(md[n], M4(p, qq || undefined, s), tint);
    const many = (n, p, qq, s, tint, sh = true) => B.many(md[n], M4(p, qq || undefined, s), tint, sh, 400);
    const tinted = (n, p, qq, s, team) => { const o = instance(md[n]); o.position.set(...p); if (qq) o.quaternion.set(...qq); o.scale.setScalar(s); teamify(o, team); this.root.add(o); return o; };
    const pond = (p, s) => { const o = this.mesh(new THREE.SphereGeometry(1, 48, 32), waterMat); o.position.set(...p); o.scale.setScalar(s); o.renderOrder = 8; return o; };
    const cl = [];
    const leaf = dry ? 'clumpdry' : 'clump';
    // the drawn bark beneath a point on the trunk
    const seat = (p, n, off) => { const t = w.tr; if (!t) return madd(p, n, off); const a = Math.atan2(p[2] - t.z, p[0] - t.x), rr = barkR(t.r, a, p[1], w.id === 'median' ? 3 : Math.round(t.x) & 63) + off; return [t.x + Math.cos(a) * rr, p[1], t.z + Math.sin(a) * rr]; };
    // A mass of foliage. Large ones are built from many smaller ones so that leaves keep a believable size.
    const grove = (c, s, kind, shadow = true) => {
      if (s <= 16) { many(kind, c, randQ(r), s / 9, null, shadow); return; }
      const core = this.mesh(massGeo(c, s * 0.68, 6, 0.15, Math.round(c[0]) & 31), kind === 'clumpdry' ? coreDry : coreLush); core.castShadow = shadow; core.receiveShadow = true;
      const n = Math.round(Math.min(26, 8 + s * 0.4) * Math.max(0.5, q)), each = Math.max(s * 0.42, Math.min(s * 0.5, 14));
      for (let i = 0; i < n; i++) {
        const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + r(), k = Math.sqrt(1 - y * y);
        many(kind === 'clumpbloom' && i % 2 ? 'clump' : kind, madd(c, [Math.cos(a) * k, y, Math.sin(a) * k], s - each * r.range(0.7, 1.1)), randQ(r), each / 9 * r.range(0.8, 1.2), null, shadow && i % 3 === 0);
      }
    };

    for (const pr of w.props) {
      const p = pr.p;
      switch (pr.kind) {
        case 'trunk': {
          const root = w.props.find(o => o.kind === 'tuft' && Math.abs(o.p[0] - pr.x) < 1);
          const y0 = root ? root.p[1] - 60 : Math.max(pr.y0, -6000), y1 = Math.min(pr.y1, 6000);
          if (w.id === 'median') { // two halves, ready to part
            this.refs.halves = [[0, y1], [y0, 0]].map(([a, b]) => { const g = new THREE.Group(); g.position.set(pr.x, 0, pr.z); const o = this.mesh(trunkGeo(pr.r, a, b, 0, q, 3), barkMat, g); o.receiveShadow = o.castShadow = true;
              const cap = this.mesh(brokenEnd(pr.r, a === 0 ? -1 : 1), emberMat, g); cap.visible = false; g.userData.cap = cap;
              const s = a === 0 ? 1 : -1, sr = rng(40 + s);
              for (let i = 0; i < 18; i++) { const an = sr() * 6.283, o = sr.range(40, 90), l = sr.range(15, 70), b = [Math.cos(an) * o, s * 8, Math.sin(an) * o];
                const sp = tubeGeo(b, [b[0] * 1.1, -s * l, b[2] * 1.1], sr.range(5, 12), 0.8, i), cc = sp.attributes.color; for (let k = 0; k < cc.array.length; k++) cc.array[k] *= 0.3; this.mesh(sp, barkMat, cap); } this.root.add(g); return g; });
          } else { const o = this.mesh(trunkGeo(pr.r, y0, y1, w.center[1], q, Math.round(pr.x) & 63, w.id === 'reentry' ? 1.8 : 1), barkMat); o.position.set(pr.x, 0, pr.z); o.receiveShadow = true; o.castShadow = true; }
          // distant tufts
          if (pr.r > 50) for (const s of [1, -1]) { if (s < 0 && pr.y0 > -1000) continue; for (let i = 0; i < 6; i++) many('clumpfar', [pr.x + s * i * pr.r * 0.9, s * (4200 + i * 40), pr.z], randQ(r), pr.r / 4.5, null, false); }
          // burls and small growth over the bark near play
          const seed = w.id === 'median' ? 3 : Math.round(pr.x) & 63, around = () => (w.tr ? Math.PI / 2 + cr.range(-1.8, 1.8) : cr() * 6.3);
          const onBark = (a, y, off = 0) => { const rr = barkR(pr.r, a, y, seed) + off; return [pr.x + Math.cos(a) * rr, y, pr.z + Math.sin(a) * rr]; };
          const busy = p => w.props.some(o => (o.kind === 'dq' || o.kind === 'den' || o.kind === 'holes' || o.kind === 'crack' || o.kind === 'hand') && len(sub(o.p, p)) < (o.kind === 'hand' ? 60 : 22)) || marks.some(m => len(sub(m, p)) < 9);
          const sc = Math.min(1, pr.r / 80);
          for (let i = 0; i < (w.tr ? 60 : 20) * q; i++) { const a = around(), y = w.center[1] + cr.range(-350, 350), at = onBark(a, y, -1); if (busy(at)) continue; many('knot', at, facing([Math.cos(a), 0, Math.sin(a)]), cr.range(0.7, 2) * sc, null, false); }
          const n = Math.round((w.tr ? 160 : w.id === 'reentry' ? 30 : 80) * q);
          for (let i = 0; i < n; i++) {
            const a = w.tr ? Math.PI / 2 + r.range(-1.8, 1.8) : r() * 6.3, y = w.center[1] + r.range(-350, 350), nn = [Math.cos(a), 0, Math.sin(a)];
            const kind = r.pick(dry ? ['fronds', 'hang', 'spraydry', 'spraydry'] : ['fronds', 'fronds', 'hang', 'spray', 'sprayteal', 'fan2']);
            const at = onBark(a, y, -1.5), s = kind === 'fan2' ? r.range(0.15, 0.4) : r.range(1.5, 3.5);
            if (busy(at)) continue;
            many(kind, at, facing(nn), s * Math.max(0.6, sc), null, false);
          }
          break;
        }
        case 'fan': many(r() < 0.6 ? 'fan' : 'fan2', seat(p, pr.n, -1.5), facing(pr.n), pr.s / 10); break;
        case 'hand': this.refs.hand = instance(md.hand); this.refs.hand.position.set(...p); this.refs.hand.quaternion.set(...facing(pr.n)); this.refs.hand.scale.setScalar(pr.s / 10.5); this.root.add(this.refs.hand); break;
        case 'ledge': many('ledge', seat(p, pr.n, -1), facing(pr.n), pr.s / 10); break;
        case 'parasol': case 'podbush': many(pr.kind, seat(p, pr.n, -1), facing(pr.n), pr.s / 9); break;
        case 'rock': many('rock' + ((pr.seed || 0) % 3), p, randQ(r), pr.s / 9);
          if (pr.s > 12) for (let i = 0; i < 5 * q; i++) { const d = norm([r.range(-1, 1), r.range(0.2, 1), r.range(-1, 1)]); many(i % 2 ? 'fronds' : 'spray', madd(p, d, pr.s * 0.72), facing(d, [0.3, 1, 0.2]), Math.min(4, pr.s / 7), null, false); }
          if (pr.s > 15) for (let i = 0; i < 4 * q; i++) many('rock' + (i % 3), madd(p, cr.dir(), pr.s * cr.range(1.4, 2.2)), randQ(cr), pr.s / 9 * cr.range(0.04, 0.1), null, false); // drifting grit
          break;
        case 'slab': case 'bark': many('slab', p, pr.q, [pr.h[0] / 9, pr.h[1], pr.h[2] / 9], pr.char ? new THREE.Color(0.45, 0.4, 0.38) : null); break;
        case 'branch': { const o = this.mesh(tubeGeo(p, pr.b, pr.r, pr.r2), barkMat); o.receiveShadow = o.castShadow = true; break; }
        case 'clump': grove(p, pr.s, pr.bloom ? 'clumpbloom' : leaf); break;
        case 'pond': pond(p, pr.s);
          for (let i = 0; i < 10 * q; i++) { const d = r.dir(); many('weed', madd(p, d, pr.s * r.range(0.3, 0.7)), randQ(r), pr.s / 10, null, false); }
          if (pr.caged) for (let i = 0; i < 3; i++) { const t = this.mesh(white(new THREE.TorusGeometry(pr.s * 1.08, 0.3, 6, 48)), woodMat); t.position.set(...p); t.rotation.set(i * 1.05, i * 0.7, 0); }
          break;
        case 'bigpond': pond(p, pr.s); for (let i = 0; i < 4; i++) cl.push([p[0] - pr.s * (1.0 + i * 0.7), p[1] + r.range(-0.25, 0.25) * pr.s, p[2] + r.range(-0.25, 0.25) * pr.s, pr.s * (0.6 + i * 0.15), i % 4, r() * 6]); break;
        case 'deck': {
          put('deck', [p[0], p[1] + pr.h[1] - 0.84, p[2]], pr.q, [pr.h[0] / 10, 1.4, pr.h[2] / 10]);
          const top = [p[0], p[1] + pr.h[1] + 0.04, p[2]], R = Math.min(pr.h[0], pr.h[2]), hx = pr.h[0], hz = pr.h[2];
          clutter(top, R * 0.7, hx, hz, pr.team === 1 ? ['crate', 'barrel', 'coil', 'case', 'rack', 'lamp', 'sacks', 'crate'] : ['crate', 'barrel', 'coil', 'sacks', 'logs', 'rack', 'lamp', 'logs']);
          for (let i = 0; i < R * 0.5; i++) D.quad(cr.pick(i === 0 ? [pr.team === 1 ? 'navy' : 'triune'] : pr.team === 1 ? ['scorch', 'sap', 'sap', 'rust', 'cracks', 'tally', 'moss'] : ['scorch', 'sap', 'moss', 'moss', 'cracks', 'tally']), [top[0] + cr.range(-0.8, 0.8) * hx, top[1], top[2] + cr.range(-0.8, 0.8) * hz], [0, 1, 0], [cr.range(-1, 1), 0, 1.1], cr.range(2.5, 6));
          break;
        }
        case 'stand': tinted('stand', p, pr.q, 1, pr.team); break;
        case 'station': tinted('station', p, pr.q, 1.2, pr.team); break;
        case 'pad': tinted('pad', p, pr.q, 1, pr.team); break;
        case 'mast': put('mast', p, pr.q, 1); break;
        case 'struts': for (const [x, y] of [[-10, 0], [10, 0], [-10, -25], [10, -25]]) { const s = cross(pr.n, [0, 1, 0]), a = add(madd(p, s, x), [0, y, 0]), b = add(madd(madd(p, s, x), pr.n, pr.len), [0, -1, 0]); put('strut', a, facing(norm(sub(b, a))), [2.5, 2.5, len(sub(b, a)) / 10]); } break;
        case 'cable': { const o = this.mesh(white(new THREE.CylinderGeometry(0.35, 0.35, pr.len, 6)), ropeMat); o.position.set(...p); break; }
        case 'hut': put(pr.team === 1 ? 'hutL' : 'hut', p, facing(pr.n), 1.1); break;
        case 'hutIn': {
          // huts are woven into the growth: set them down on the wall beneath
          const s = pr.london ? 0.6 : 0.8, h = w.ray(p, [0, -1, 0], 30), at = h ? [p[0], h.p[1] + (pr.london ? 2.6 : 3.2) * s, p[2]] : p;
          put(pr.london ? 'hutL' : 'hut', at, facing(fwd(pr.q)), s); this.light(madd(add(at, [0, 1, 0]), fwd(pr.q), 5), 0xffb060, 18, 22);
          for (let i = 0; i < 8; i++) { const a = i * 0.8; many(w.style === 'dry' ? 'spraydry' : 'spray', [at[0] + Math.cos(a) * 4 * s, at[1] - 3 * s, at[2] + Math.sin(a) * 4 * s], facing(norm([Math.cos(a), 1, Math.sin(a)])), 1.3, null, false); }
          break;
        }
        case 'tuft': {
          // the great brush of foliage swept west along the branch
          const R = pr.r, kind = pr.dry ? 'clumpdry' : 'clump', mat = pr.dry ? coreDry : coreLush, qq = Math.max(0.5, q);
          const pickK = i => (pr.dry ? 'clumpdry' : i % 11 === 0 ? 'clumpbloom' : 'clump');
          const o = this.mesh(tubeGeo([p[0], p[1] - 20, p[2]], [p[0] - 900, p[1] - 40, p[2]], R * 0.45, R * 0.08), barkMat); o.receiveShadow = true;
          const core = this.mesh(massGeo([p[0] - 380, p[1] - 40, p[2]], [520, 62, 105], 10, 0.12, 2), mat); core.receiveShadow = true;
          const core2 = this.mesh(massGeo([p[0], p[1] - 55, p[2]], [R + 60, 70, R + 60], 10, 0.1, 3), mat); core2.receiveShadow = true;
          // fill each solid mass of the tuft
          for (const s of w.solids) if (s.kind === 'foliage') {
            const m = this.mesh(massGeo(s.c, s.r * 0.85, 6, 0.12, Math.round(s.c[0]) & 15), mat); m.receiveShadow = true;
            const n = Math.round(12 * qq);
            for (let i = 0; i < n; i++) { const d = r.dir(); if (d[1] < -0.5 && s.c[1] > p[1] - 10 && i % 2) continue; many(pickK(i), madd(s.c, d, s.r * r.range(0.8, 0.95)), randQ(r), r.range(1.6, 2.6), null, i % 4 === 0); }
          }
          const N = Math.round(170 * qq);
          for (let i = 0; i < N; i++) {
            let c, s;
            if (i < N * 0.35) { const a = r() * 6.283, e = r.range(-1.2, 1), o = (R + 58) * Math.cos(e * 0.9); c = [p[0] + Math.cos(a) * o, p[1] - 55 + Math.sin(e) * 68, p[2] + Math.sin(a) * o]; s = r.range(2.2, 3.6); }
            else { const t = r(), a = r() * 6.283, x = -100 - t * 780, u = (x + 380) / 520, rad = Math.sqrt(Math.max(0.05, 1 - u * u)); c = [p[0] + x, p[1] - 40 + Math.sin(a) * 62 * rad, p[2] + Math.cos(a) * 105 * rad]; s = r.range(2.4, 4.2) * (0.5 + rad * 0.6); }
            many(pickK(i), c, randQ(r), s, null, i % 4 === 0);
          }
          // spine branches reaching out of the brush, and loose growth above it
          for (let i = 0; i < 26 * qq; i++) {
            const a = r() * 6.283, x = r.range(-700, 60), base = x > -120 ? [p[0] + Math.cos(a) * (R + 30), p[1] - 40, p[2] + Math.sin(a) * (R + 30)] : [p[0] + x, p[1] - 40, p[2] + Math.cos(a) * 70];
            const out = norm([x > -120 ? Math.cos(a) - 0.6 : -1, r.range(-0.3, 0.8), x > -120 ? Math.sin(a) : Math.cos(a)]), L = r.range(50, 110);
            const pts = [base, madd(base, out, L * 0.4), add(madd(base, out, L * 0.75), [-15, r.range(-10, 15), r.range(-10, 10)]), add(madd(base, out, L), [-35, r.range(-5, 20), 0])];
            if (marks.some(m => pts.some(t => len(sub(t, m)) < 25))) continue;
            const g = limbGeo(pts, 2.2, 0.3, 6, 10, i); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.4, uv.getY(k) * 0.4);
            this.mesh(g, barkMat).receiveShadow = true;
            for (let k = 1; k < 4; k++) many(kind, pts[k], randQ(r), r.range(0.8, 1.5), null, false);
          }
          for (let i = 0; i < 50 * q; i++) { const a = Math.PI / 2 + r.range(-1.5, 1.5), o = R + r.range(5, 80), c = [p[0] + Math.cos(a) * o, p[1] + r.range(28, 40), p[2] + Math.sin(a) * o]; if (marks.some(m => len(sub(m, c)) < 18)) continue; many(kind, c, randQ(r), r.range(0.7, 1.4), null, false); }
          break;
        }
        case 'jungle': case 'jungleFar': {
          const far = pr.kind === 'jungleFar', qq = Math.max(0.5, q), N = Math.round((far ? 50 : 180) * qq);
          const core = this.mesh(massGeo(p, pr.s * (far ? 0.88 : 0.955), far ? 6 : 24, far ? 0.06 : 0.012, 5), coreLush); core.receiveShadow = !far;
          const fib = (i, n) => { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, k = Math.sqrt(1 - y * y); return [Math.cos(a) * k, y, Math.sin(a) * k]; };
          for (let i = 0; i < N; i++) {
            const d = fib(i, N);
            if (!far && d[1] < -0.4) continue;
            many(far ? 'clumpfar' : i % 3 ? 'clump' : 'clumpbloom', madd(p, d, pr.s * (far ? r.range(0.84, 0.9) : r.range(0.93, 0.96))), randQ(r), far ? pr.s / 22 * r.range(0.8, 1.3) : r.range(1.8, 3.2), null, !far && i % 5 === 0);
          }
          if (!far) {
            // close cover over the crown where play happens, thinner where people gather
            const spots = marks.filter(m => len(sub(m, p)) < pr.s + 30);
            const open = c => spots.reduce((m, s) => Math.min(m, len(sub(s, c))), 1e9);
            const cap = (spread, cx = 0, cz = 0) => norm([cx + r.range(-spread, spread), 1, cz + r.range(-spread, spread)]);
            for (let i = 0; i < 320 * qq; i++) {
              const d = cap(0.75, -0.1, -0.15), c = madd(p, d, pr.s * 0.955), gap = open(c);
              if (gap < 16) continue;
              many(r() < 0.3 ? 'clumpbloom' : 'clump', madd(p, d, pr.s * r.range(0.95, 0.965)), randQ(r), Math.min(r.range(0.6, 1.4), (gap - 6) / 11), null, false);
            }
            for (let i = 0; i < 1400 * q; i++) {
              const d = i % 3 ? cap(0.28) : cap(0.6, -0.3, -0.3), c = madd(p, d, pr.s * r.range(0.958, 0.972)), gap = open(c);
              const k = r.pick(['spraylush', 'spray', 'fronds', 'sprayteal', 'spraylush', 'spraybloom', 'spray']);
              many(k, c, facing(d, [1, 0, r()]), gap < 8 ? r.range(0.6, 1) : r.range(1.2, 2.6), null, false);
            }
            // vines arching out of the crown
            for (let i = 0; i < 24 * qq; i++) {
              const d = cap(0.5, -0.1, -0.1), e = norm(add(d, [r.range(-0.2, 0.2), 0, r.range(-0.2, 0.2)])), mid = norm(add(d, e)), h = r.range(4, 12);
              const pts = [madd(p, d, pr.s * 0.94), madd(p, norm(add(add(d, d), e)), pr.s + h * 0.6), madd(p, mid, pr.s + h), madd(p, norm(add(add(e, e), d)), pr.s + h * 0.6), madd(p, e, pr.s * 0.94)];
              if (pts.some(t => open(t) < 60)) continue;
              this.mesh(limbGeo(pts, 2.2, 1.4, 8, 14, i), await material('roots'), this.root, false).castShadow = true;
              for (let k = 1; k < 4; k++) for (let j = 0; j < 3; j++) many(j ? 'spraylush' : 'spraybloom', pts[k], facing(norm(add(mid, r.dir()))), r.range(1.5, 2.5), null, false);
            }
          }
          if (pr.plume) { const e = this.fx.emitter('plume', add(p, [pr.s * 0.5, 0, pr.s * 0.8]), pr.s * 0.15); e.dir = [0.5, 0, 1]; }
          break;
        }
        case 'flower': {
          const g = new THREE.Group(); g.position.set(...p); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(pr.n)); g.scale.setScalar(pr.s / 60); this.root.add(g);
          g.add(instance(md.funnel, { shadow: false }));
          const petals = [];
          for (let i = 0; i < 12; i++) { const piv = new THREE.Group(); piv.rotation.y = i / 12 * 6.283; const hinge = new THREE.Group(); hinge.position.set(0, 18, 27); const pt = instance(md.petal, { shadow: false }); hinge.add(pt); piv.add(hinge); g.add(piv); hinge.rotation.x = 0.9 + (i % 2) * 0.25; petals.push(hinge); }
          this.refs.flower = { g, petals, set: k => petals.forEach((h, i) => { h.rotation.x = -0.2 + k * 1.1 + (i % 2) * 0.25; }) };
          const e = this.fx.emitter('plume', madd(p, pr.n, 60), 25); e.dir = pr.n; e.on = false; this.refs.plume = e;
          break;
        }
        case 'warren': {
          const isDry = pr.style === 'dry', qq = Math.max(0.5, q);
          const g = warrenGeo(w, q < 0.5 ? 3 : 2, isDry ? 0xe0d4c0 : 0xd8e0d0);
          this.mesh(g, await wallMat(isDry ? 'canopydry' : 'canopy', 0.16, 0xffffff, { gain: 1.5, depth: 0.07, reach: 0.6 }), this.root, false);
          const kinds = isDry ? ['spraydry', 'spraydry', 'spraydry', 'spraydry', 'spraydry', 'spray'] : ['spraylush', 'spray', 'spray', 'sprayteal', 'fronds', 'spraylush', 'spray', 'spraybloom'];
          const keep = [...marks, ...others.map(o => o.p)];
          const room = c => keep.reduce((m, s) => Math.min(m, len(sub(s, c))), 1e9);
          const dress = (c, R, n) => {
            for (let i = 0; i < n; i++) {
              const d = r.dir(), h = w.ray(c, d, R * 2.2); if (!h) continue;
              const at = madd(h.p, h.n, -1.3), gap = room(at); if (gap < 2.5) continue;
              many(r.pick(kinds), at, facing(h.n, [r() - 0.5, 1, r() - 0.5]), Math.min(r.range(0.8, 1.4) * (R > 15 ? 1.6 : R > 9 ? 1.25 : 1), gap / 3), null, false);
            }
          };
          const limbMat = await material('bark2'), beams = [];
          for (const [x, y, z, R] of Object.values(pr.nodes)) {
            const c = [x, y, z];
            dress(c, R, Math.round(R * (R > 15 ? 16 : 14) * qq));
            if (R > 8) this.light([x, y + R * 0.45, z], env.lamp || (isDry ? 0xffd8a8 : 0xfff0dc), (env.lamp ? 30 : 28) * R / 10, R * 3);
            if (R >= 9 && env.shafts && q > 0.5) for (let i = 0; i < (R > 15 ? 5 : 2); i++) beams.push([[x + cr.range(-0.5, 0.5) * R, y + R * 0.95, z + cr.range(-0.5, 0.5) * R], cr.range(0.08, 0.16) * R, R * 1.7]);
            // boughs that hug the walls of the larger rooms
            if (R >= 9) for (let i = 0; i < (R > 15 ? 7 : 3); i++) {
              const a = cr() * 6.283, span = cr.range(1.4, 2.6), e0 = cr.range(-0.8, 0.8), e1 = cr.range(-0.8, 0.8), pts = [];
              for (let k = 0; k <= 6; k++) {
                const t = k / 6, aa = a + span * t, e = e0 + (e1 - e0) * t + Math.sin(t * 5 + i) * 0.15, d = norm([Math.cos(aa) * Math.cos(e), Math.sin(e), Math.sin(aa) * Math.cos(e)]);
                const rr = R * (k === 0 || k === 6 ? 1.25 : 0.97 + cr() * 0.06);
                pts.push(madd(c, d, rr));
              }
              if (pts.slice(1, 6).some(t => room(t) < 5 || w.sd(t) > 3)) continue;
              const th = R * cr.range(0.03, 0.05), lg = limbGeo(pts, th, th * 0.5, 8, 28, i);
              const col = lg.attributes.color; for (let k = 0; k < col.count; k++) col.setXYZ(k, col.getX(k) * 1.6, col.getY(k) * 1.5, col.getZ(k) * 1.4);
              this.mesh(lg, limbMat, this.root, false);
              for (let k = 1; k < 6; k++) if (cr() < 0.6) many(r.pick(kinds), pts[k], facing(norm(sub(c, pts[k])), [r() - 0.5, 1, r() - 0.5]), R > 15 ? 1.8 : 1.1, null, false);
            }
            // belongings stowed in the lower growth
            if (R >= 9 && w.id !== 'tunnels') for (let i = 0; i < R * 0.5 * qq; i++) {
              const a = cr() * 6.283, d = norm([Math.cos(a), cr.range(-1.6, -0.5), Math.sin(a)]), h = w.ray(c, d, R * 1.3);
              if (!h || room(h.p) < 5) continue;
              many(cr.pick(['sacks', 'logs', 'barrel', 'coil', 'crate', 'sacks']), madd(h.p, h.n, -0.6), yawQ(cr() * 6.283), cr.range(1, 1.5), null, false);
            }
          }
          const sm = shafts(beams, env.shafts, env.dir); if (sm) { this.own.push(sm.material); this.root.add(sm); }
          for (const [a, b, R = 4.5] of pr.links) { const A = pr.nodes[a], C = pr.nodes[b], L = len(sub(C, A)); for (let t = 0; t < L; t += 4) dress(madd(A, sub(C, A), t / L), R, Math.round(8 * qq)); }
          break;
        }
        case 'cookpot': put('cookpot', p, null, 1.3); this.light(add(p, [0, -2, 0]), 0xff8030, 80, 40, true); this.fx.emitter('fire', add(p, [0, -4, 0]), 1); break;
        case 'greatpot': put('cookpot', p, null, 2.2); this.light(add(p, [0, -4, 0]), 0xff8030, 120, 50, true); this.fx.emitter('fire', add(p, [0, -7, 0]), 1.6); break;
        case 'campfire': put('campfire', p, null, 1.2); this.light(p, 0xff8030, 80, 40, true); this.fx.emitter('fire', p, 1.2); break;
        case 'treemouthIn': put('treemouth', p, null, 0.8); break;
        case 'crops': { const h = w.ray(p, [0, -1, 0], 20); put('crops', h ? [p[0], h.p[1] - 0.2, p[2]] : p, pr.row ? null : yawQ(0.6), pr.row ? 1 : 0.7); break; }
        case 'vat': { const h = w.ray(p, [0, -1, 0], 20); put('vat', h ? [p[0], h.p[1] - 0.6, p[2]] : p, yawQ(r() * 3), 1); break; }
        case 'winch': {
          put('winch', p, null, 1);
          const drum = instance(md.drum), pin = instance(md.pinion); drum.position.set(p[0], p[1] + 4.4, p[2]); pin.position.set(p[0], p[1] + 0.55, p[2] + 3.9); this.root.add(drum, pin);
          this.refs.winch = 0; this.anim.push(dt => { this.refs.winch = Math.max(0.15, this.refs.winch - dt * 0.8); drum.rotation.x -= dt * this.refs.winch; pin.rotation.x -= dt * this.refs.winch * 3.6; });
          break;
        }
        case 'hammock': case 'nest': case 'comlink': case 'pump': put(pr.kind, p, yawQ(r() * (pr.kind === 'winch' ? 0 : 3)), 1); if (pr.kind === 'nest') this.light(add(p, [0, 0, 4]), 0xffb050, 14, 18); break;
        case 'heartroot': put('heartroot', p, null, 1); this.light(add(p, [-10, 4, 10]), 0xb0e8a0, 30, 40); break;
        case 'yfern': for (let i = 0; i < 4; i++) many('yfern', add(p, [r.range(-1, 1), -1, r.range(-2, 2)]), facing([0, 1, 0], [1, 0, r()]), 1.3); break;
        case 'stream': { const g = new THREE.PlaneGeometry(16, pr.len, 1, 1); const o = this.mesh(g, flowMat(0x6a90b0, 1.2)); o.position.set(...madd(p, pr.n, 2.5)); o.quaternion.set(...facing(pr.n)); break; }
        case 'dq': {
            // the mark is cut into a bared patch of wood
            const at = seat(p, pr.n, 0.5);
            const pad = this.mesh(white(new THREE.SphereGeometry(1, 24, 12)), woodMat); pad.position.set(...madd(at, pr.n, -3)); pad.quaternion.set(...facing(pr.n)); pad.scale.set(pr.s * 1.6, pr.s * 1.2, 3.2);
            put('dq', madd(at, pr.n, 0.1), facing(pr.n), pr.s); break;
          }
        case 'den': put('den', seat(p, pr.n, 2.5), facing(pr.n), pr.s / 10); break;
        case 'holes': case 'crack': for (let i = 0; i < (pr.kind === 'crack' ? 6 : 14); i++) { const s = cross(pr.n, [0, 1, 0]); const o = pr.kind === 'crack' ? add(madd(p, s, (i % 2) * 4 - 2), [0, i * 6 - 15, 0]) : add(madd(p, s, r.range(-pr.s, pr.s)), [0, r.range(-pr.s, pr.s), 0]); many('den', seat(o, pr.n, 1), facing(pr.n), pr.kind === 'crack' ? [0.25, 0.6, 0.3] : r.range(0.06, 0.15), null, false); } break;
        case 'fanRaft': put('fan', add(p, [0, 0, -pr.s * 0.5]), null, pr.s / 10, new THREE.Color(0.75, 0.7, 0.65)); break;
        case 'raftProp': put('raft', [p[0], p[1] - 3, p[2]], [0.1, 0.3, 0.05, 0.948], 1.2); break;
        case 'arch': { const o = this.mesh(white(new THREE.TorusGeometry(30, 5, 12, 32, Math.PI)), woodMat); o.castShadow = o.receiveShadow = true; o.position.set(...p); o.rotation.y = Math.PI / 2; break; }
        case 'halves': {
          const g = new THREE.Group(); g.position.set(...p); this.root.add(g);
          for (const s of [1, -1]) {
            const h = new THREE.Group(); h.position.set(s * -200, s * 380, 0); h.rotation.z = 0.25; g.add(h);
            const geo = trunkGeo(90, s > 0 ? 0 : -2500, s > 0 ? 2500 : 0, s * 60, 0.4, 7 + s), col = geo.attributes.color, pos = geo.attributes.position;
            for (let i = 0; i < col.count; i++) { const k = 0.25 + 0.75 * Math.min(1, Math.abs(pos.getY(i)) / 260); col.setXYZ(i, col.getX(i) * k, col.getY(i) * k * 0.95, col.getZ(i) * k * 0.92); }
            this.mesh(geo, barkMat, h);
            this.mesh(brokenEnd(92, -s), emberMat, h);
            // splinters left standing around the break
            const HB = new Batch();
            for (let i = 0; i < 22; i++) {
              const a = r() * 6.283, o = r.range(30, 84), l = r.range(20, 90), b = [Math.cos(a) * o, s * 10, Math.sin(a) * o];
              const sp = tubeGeo(b, [b[0] * 1.08, -s * l, b[2] * 1.08], r.range(6, 14), 0.8, i); const cc = sp.attributes.color; for (let k = 0; k < cc.array.length; k++) cc.array[k] *= 0.3;
              this.mesh(sp, barkMat, h);
            }
            for (let i = 0; i < 14; i++) { const a = r() * 6.283; HB.many(md.knot, M4([Math.cos(a) * 88, s * r.range(100, 900), Math.sin(a) * 88], facing([Math.cos(a), 0, Math.sin(a)]), r.range(2, 4)), null, false); }
            HB.build(h);
            h.updateMatrix();
            const W2 = v => V(v).applyMatrix4(h.matrix).add(V(p)).toArray();
            for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(); const e = this.fx.emitter('fire', W2([Math.cos(a) * 55, -s * 15, Math.sin(a) * 55]), pr.far ? 40 : 55); e.dir = [-0.4, -s, 0]; }
            const sm = this.fx.emitter('smoke', W2([-60, -s * 160, 0]), 80, 0x5a504a); sm.dir = [-2.2, -s * 0.3, 0];
          }
          break;
        }
        case 'swarm': this.refs.swarm = pr; break;
        case 'grove': {
          // spaced out across the line of sight so that each keeps its own outline
          const to = norm([p[0] - w.center[0], 0, p[2] - w.center[2]]), side = [-to[2], 0, to[0]], n = Math.min(pr.n, 6), gap = Math.min(900, 4200 / n);
          for (let i = 0; i < n; i++) { const at = add(madd(madd(p, side, (i - (n - 1) / 2) * gap + r.range(-200, 200)), to, r.range(-300, 900)), [0, r.range(-500, 500), 0]); many(i % 2 ? 'fartree2' : 'fartree', at, yawQ(Math.atan2(to[0], to[2]) + r.range(-0.5, 0.5)), r.range(22, 34) * (pr.s || 1), null, false); }
          break;
        }
        case 'treeFar': many(pr.s < 32 ? 'fartree2' : 'fartree', p, yawQ(pr.yaw || 0), pr.s, null, false); break;
        case 'thicket': {
          // a passage up through the crown of the tuft, open to the sky at its far end
          const d = sub(pr.to, p), L = len(d), f = norm(d), s1 = norm(cross(f, [0, 1, 0])), s2 = cross(s1, f), qq = Math.max(0.5, q);
          const ring = (t, a, R) => add(madd(p, f, t), add(s1.map(v => v * Math.cos(a) * R), s2.map(v => v * Math.sin(a) * R)));
          for (let i = 0; i < 70 * qq; i++) {
            const t = r.range(-14, L), u = Math.max(0, t / L), a = r() * 6.283, up = Math.sin(a);
            if (up > 0.3 && r() < u * 1.3) continue;
            const R = 13 + u * 8 + r.range(0, 5); many(i % 6 ? leaf : 'clump', ring(t, a, R), randQ(r), r.range(0.7, 1.1), null, i % 3 === 0);
          }
          for (let i = 0; i < 260 * qq; i++) {
            const t = r.range(-10, L), u = Math.max(0, t / L), a = r() * 6.283;
            if (Math.sin(a) > 0.3 && r() < u * 1.2) continue;
            const c = ring(t, a, r.range(7, 10) + u * 7), n = norm(sub(madd(p, f, t + 3), c));
            many(r.pick(['spraydry', 'spraydry', 'spray', 'fronds']), c, facing(n, [r() - 0.5, 1, r() - 0.5]), r.range(1.3, 2.4), null, false);
          }
          for (let i = 0; i < 9; i++) {
            const a = i * 0.7 + r(), t0 = r.range(-10, L * 0.5), pts = [0, 1, 2, 3, 4].map(k => ring(t0 + k * 9, a + k * 0.35, 9 + k * 1.5 + r() * 2));
            const o = this.mesh(limbGeo(pts, 0.9, 0.2, 7, 14, i), barkMat); o.castShadow = o.receiveShadow = true;
          }
          for (let i = 0; i < 6; i++) many(leaf, ring(-20, i, 8), randQ(r), 1.3);
          for (let i = 0; i < 12; i++) many(leaf, add(ring(i / 12 * L, -1.57 + r.range(-1, 1), 26), [0, -8, 0]), randQ(r), 2);
          break;
        }
        case 'hero': heroTree(this, pr, B, md, q); break;
        case 'halftree': {
          // half a tree gone wild: a web of growth at one end, a swollen knob at the other
          const top = add(p, [60, 900, 0]);
          const lg = limbGeo([p, add(p, [10, 400, 0]), add(p, [30, 750, 0]), top, add(top, [120, 120, 0])], 45, 15, 16, 30, 4);
          const uv = lg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.2, uv.getY(k) * 0.2);
          this.mesh(lg, barkMat);
          this.mesh(massGeo(p, [95, 110, 95], 8, 0.12, 6), await wallMat('bark2', 0.02, 0xd8c8b8));
          for (let i = 0; i < 26; i++) { const d = r.dir(); many('clumpfar', add(top, [d[0] * 320 + 80, d[1] * 160, d[2] * 220]), randQ(r), r.range(7, 13), null, false); }
          for (let i = 0; i < 10; i++) { const d = norm([r.range(-1, 1.4), r.range(-0.4, 1), r.range(-1, 1)]), L = r.range(250, 420); this.mesh(limbGeo([top, madd(top, d, L * 0.5), add(madd(top, d, L), [60, -30, 0])], 8, 1, 5, 8, i), barkMat); }
          break;
        }
        case 'stormbank': for (let i = 0; i < 24; i++) { const d = madd(p, r.dir(), pr.s * r()); cl.push([d[0], d[1], d[2], pr.s * r.range(0.4, 0.8), i % 4, r() * 6]); } break;
        case 'discipline': { const o = instance(md.discipline, { shadow: false }); o.position.set(...p); o.quaternion.set(...pr.q); o.scale.setScalar(1.2); this.root.add(o); break; }
        case 'cabin': put('cabin', p, null, 1);
          for (const s of [-1, 1]) { D.quad(s < 0 ? 'warn' : 'hull', [s * 3.74, 1.2, -3.2], [-s, 0, 0], [0, 1, 0], 0.5); D.quad('stencil', [s * 3.74, 1.3, 2.5], [-s, 0, 0], [0, 1, 0], 0.5); D.quad('hazard', [s * 3.44, -0.35, -4.9], [-s, 0, 0], [0, 1, 0], 0.9); D.quad('drips', [s * 4.1, -0.6, 0.3], [-s, 0, 0], [0, 1, 0], 1.4); }
          D.quad('arrow', [0, -3.13, 4], [0, 1, 0], [1, 0, 0], 1.3); D.quad('name', [0, -1.6, -6.99], [0, 0, 1], [0, 1, 0], 1.6); D.quad('scorch', [1.2, -3.13, -2], [0, 1, 0], [0, 0, 1], 1.6); D.quad('hull', [0, 2.5, 11.75], [0, 0, -1], [0, 1, 0], 1.2);
          many('case', [1.9, -3.14, 5], yawQ(0.4), 1); many('coil', [-1.5, -3.14, 5.5], null, 1.2); many('sacks', [0.6, -3.14, 10.3], yawQ(1), 0.9); many('case', [-2.2, -1.05, 9], yawQ(0.2), 0.6);
          this.light([0, 2.8, -1], 0xdfe8ff, 14, 16); this.light([0, 2.6, 6], 0xffe0c0, 9, 12); this.light([0, -0.3, -6.8], 0x6090ff, 4, 7); break;
      }
    }
    // the wider sky
    if (env.far) {
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + r() * 1.2, d = r.range(3500, 5500); many(i % 2 ? 'fartree2' : 'fartree', [w.center[0] + Math.cos(a) * d, w.center[1] + r.range(-800, 800), w.center[2] + Math.sin(a) * d], yawQ(Math.PI / 2 - a + r.range(-0.5, 0.5)), r.range(22, 36), null, false); }
      for (let i = 0; i < 3; i++) { const a = r() * 6.283, d = r.range(1500, 3500); pond([w.center[0] + Math.cos(a) * d, w.center[1] + r.range(-900, 900), w.center[2] + Math.sin(a) * d], r.range(40, 140)); }
      for (let i = 0; i < 6; i++) { const a = r() * 6.283, d = r.range(1500, 3500); many('clumpfar', [w.center[0] + Math.cos(a) * d, w.center[1] + r.range(-900, 900), w.center[2] + Math.sin(a) * d], randQ(r), r.range(8, 20), null, false); }
    }
    const nc = Math.round((env.clouds || 0) * (env.clouds > 2 ? 30 : 22) * Math.max(0.5, q));
    for (let i = 0; i < nc; i++) {
      const d = r.dir(), storm = env.clouds > 2, R = storm ? r.range(150, 900) : r.range(900, 4000);
      const c = w.id === 'reentry' ? [r.range(-1500, 1500), r.range(-800, 800), r.range(-5000, 500)] : storm ? [r.range(-300, 2800), r.range(-700, 400), r.range(-600, 600)] : madd(w.center, d, R);
      cl.push([c[0], c[1], c[2], storm ? r.range(80, 220) : r.range(150, 500), i % 4, r() * 6.3]);
    }
    cl.sort((a, b) => len(sub(b, w.center)) - len(sub(a, w.center)));
    const cm = clouds(cl, env); if (cm) { cm.userData.own = true; this.own.push(cm.material); this.root.add(cm); }
    let host = this.root; if (this.refs.halves) { host = this.refs.dress = new THREE.Group(); this.root.add(host); }
    B.build(host, 300); const dm = D.build(); if (dm) host.add(dm);
  }
}

export function teamify(o, team) {
  const c = TEAMS[team ?? 0].color;
  for (const m of o.children) {
    if (m.userData.part === 'teamglow') m.material = teamGlow[team] ||= glowMat(c, 3);
    else if (m.userData.part === 'cloth2') { const k = 'c' + team; if (!teamGlow[k]) { teamGlow[k] = m.material.clone(); teamGlow[k].onBeforeCompile = m.material.onBeforeCompile; teamGlow[k].customProgramCacheKey = m.material.customProgramCacheKey; teamGlow[k].color.set(c); } m.material = teamGlow[k]; }
  }
  return o;
}
const teamGlow = {};
