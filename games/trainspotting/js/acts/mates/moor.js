// Rannoch Moor beyond the edge of the `moor` set: snow-streaked ranges, cloud shadow racing over the ground,
// mist on the tops, showers in the distance and grass combed by the wind. Runs only inside g.gfx().
import { dispose } from '../leith/kit.js';

const C = [0, -40], HALF = 128, WY = -0.55, RAIL = -3.4;
// [x, z, height, radius, sharpness, stretch, turn]
export const PEAK = [-170, -700, 150];
const PEAKS = [
  [-170, -700, 150, 300, 1.35, 1.35, 0.15], [-400, -760, 78, 300, 1.1, 1.8, 0.1], [90, -800, 62, 280, 1.0, 1.8, -0.1], [330, -820, 100, 320, 1.2, 1.6, -0.3], [560, -700, 105, 320, 1.2, 1.3, -0.6],
  [-600, -560, 110, 320, 1.25, 1.3, 0.7], [-760, -260, 140, 340, 1.25, 1.3, 1.3], [-780, 130, 125, 340, 1.2, 1.3, 1.7], [-620, 420, 100, 340, 1.15, 1.4, 2.2], [-300, 640, 75, 360, 1.1, 1.8, 0.3],
  [100, 700, 70, 380, 1.1, 2.0, 0], [480, 560, 85, 360, 1.1, 1.6, -0.7], [780, 240, 80, 360, 1.1, 1.4, 1.3], [800, -240, 90, 360, 1.15, 1.4, 1.8], [720, -480, 95, 300, 1.2, 1.3, 2.2],
  [60, -1120, 170, 420, 1.2, 1.8, 0], [650, -1000, 160, 400, 1.2, 1.4, -0.5], [-700, -950, 180, 420, 1.2, 1.4, 0.6], [-1150, -100, 190, 400, 1.2, 1.5, 1.57], [1150, 0, 140, 420, 1.1, 1.6, 1.57], [200, 1100, 130, 420, 1.1, 1.8, 0], [-1000, 700, 150, 400, 1.1, 1.4, 0.8],
].map(([x, z, h, r, k, s, a]) => [x, z, h, r, k, s, Math.cos(a), Math.sin(a)]);

// ---- noise
const PERM = new Uint8Array(512), VAL = new Float32Array(256);
{ let s = 1894; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = r(); } for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [PERM[i], PERM[j]] = [PERM[j], PERM[i]]; } for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i]; }
function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = PERM[xi & 255], b = PERM[(xi + 1) & 255], c = yi & 255;
  const p = VAL[PERM[a + c]], q = VAL[PERM[b + c]], s = VAL[PERM[a + c + 1]], t = VAL[PERM[b + c + 1]];
  return p + (q - p) * u + (s - p) * v + (p - q - s + t) * u * v;
}
const fbm = (x, y, o = 4) => { let t = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { t += a * vn(x, y); n += a; a *= 0.5; const k = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 7.1; x = k + 3.3; } return t / n; };
const ridge = (x, y, o = 4) => { let t = 0, a = 0.5, n = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(vn(x, y) * 2 - 1); r *= r; t += a * r * w; w = Math.min(1, r * 1.6); n += a; a *= 0.5; const k = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 1.7; x = k + 5.3; } return t / n; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Height of the far country.
function far(x, z) {
  const ox = (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 180, oz = (fbm(x * 0.004 + 9, z * 0.004 + 4, 3) - 0.5) * 180;
  let h = 0;
  for (let i = 0; i < PEAKS.length; i++) {
    const P = PEAKS[i], w = i === 0 ? 0.3 : 1, ex = x + ox * w - P[0], ez = z + oz * w - P[1], R = P[3];
    if (Math.abs(ex) > R * 2.2 || Math.abs(ez) > R * 2.2) continue;
    const dx = (ex * P[6] + ez * P[7]) / P[5], dz = -ex * P[7] + ez * P[6], d = Math.sqrt(dx * dx + dz * dz) / R;
    if (d >= 1) continue;
    const u = 1 - d, inv = 1 / (Math.sqrt(dx * dx + dz * dz) + 1e-3), ca = dx * inv, sa = dz * inv;
    // spurs and corries fanning off the summit
    const g1 = vn(ca * 2.6 + i * 7 + d * 1.2, sa * 2.6 + i * 3), g2 = vn(ca * 7 + i * 5 + d * 2.5, sa * 7 - i), g3 = vn(ca * 17 + d * 5, sa * 17 + i);
    const cut = (1 - Math.abs(g1 * 2 - 1)) * 0.5 + (1 - Math.abs(g2 * 2 - 1)) * 0.33 + (1 - Math.abs(g3 * 2 - 1)) * 0.17;
    let v = P[2] * Math.pow(u, P[4]) * (1.25 - 0.25 * u);
    v *= 1 - (cut - 0.45) * 0.55 * ss(0.03, 0.35, d);
    const m = Math.max(0, 24 - Math.abs(v - h)) / 24; h = Math.max(h, v) + m * m * 6 * ss(0, 0.25, u);
  }
  if (h > 1) h += (ridge(x * 0.011, z * 0.011, 4) - 0.28) * h * 0.4 + (fbm(x * 0.045, z * 0.045, 3) - 0.5) * (1.5 + h * 0.08);
  const r = Math.hypot(x - C[0], z - C[1]);
  const roll = Math.max(0, (fbm(x * 0.007 + 3, z * 0.007, 4) - 0.38) * 45) * ss(140, 420, r) + ss(350, 1000, r) * 20;
  // the railway keeps to a glen that bends away behind a shoulder
  const ax = Math.abs(x), bend = ss(250, 650, ax) * 260 * Math.sign(x);
  const pass = Math.max(ss(10, 200, Math.abs(z - RAIL - bend)), ss(480, 700, ax));
  return (roll + Math.max(0, h)) * (0.03 + 0.97 * pass);
}

const SPAN = 2600;
let FIELD = null;
// A heightfield of the far country with its slopes, hollows and the shadows the tops cast.
function field(lv, sun) {
  const key = lv + ':' + sun.x.toFixed(2) + sun.z.toFixed(2);
  if (FIELD && FIELD.key === key) return FIELD;
  const n = [160, 256, 384, 512][lv], cell = SPAN / (n - 1), H = FIELD && FIELD.lv === lv ? FIELD.H : new Float32Array(n * n);
  const X = i => C[0] - SPAN / 2 + i * cell, Z = j => C[1] - SPAN / 2 + j * cell;
  if (!(FIELD && FIELD.lv === lv)) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = X(i), z = Z(j), e = Math.max(Math.abs(x - C[0]), Math.abs(z - C[1]));
    H[j * n + i] = e < HALF ? 0 : far(x, z) * ss(HALF, HALF + 110, e);
  }
  // hollows: how far a point lies below its neighbourhood
  const blur = (src, r) => {
    const a = new Float32Array(n * n), b = new Float32Array(n * n), w = 1 / (2 * r + 1);
    for (let j = 0; j < n; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * n + Math.min(n - 1, Math.max(0, i))]; for (let i = 0; i < n; i++) { a[j * n + i] = s * w; s += src[j * n + Math.min(n - 1, i + r + 1)] - src[j * n + Math.max(0, i - r)]; } }
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += a[Math.min(n - 1, Math.max(0, j)) * n + i]; for (let j = 0; j < n; j++) { b[j * n + i] = s * w; s += a[Math.min(n - 1, j + r + 1) * n + i] - a[Math.max(0, j - r) * n + i]; } }
    return b;
  };
  const B1 = blur(H, Math.max(1, Math.round(14 / cell))), B2 = blur(H, Math.max(2, Math.round(60 / cell)));
  const D = new Uint8Array(n * n * 4), hl = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / hl, sz = sun.z / hl, rise = sun.y / hl * cell;
  const at = (i, j) => H[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const steps = Math.ceil(400 / cell / 1.5);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[k], gx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), l = Math.hypot(gx, 1, gz);
    let sh = 1;
    for (let s = 1; s < steps; s++) { const q = s * 1.5, y = h + rise * q + 1; if (y > 230) break; const o = at(Math.round(i + sx * q), Math.round(j + sz * q)) - y; if (o > -6) { sh = Math.min(sh, Math.max(0, 0.5 - o / 12)); if (sh <= 0) break; } }
    const cav = (B1[k] - h) / 6 * 0.6 + (B2[k] - h) / 25 * 0.4;
    D[k * 4] = (-gx / l * 0.5 + 0.5) * 255; D[k * 4 + 1] = (-gz / l * 0.5 + 0.5) * 255; D[k * 4 + 2] = Math.min(255, Math.max(0, 128 + cav * 127)); D[k * 4 + 3] = sh * 255;
  }
  const sample = (x, z) => { const fx = Math.min(n - 1.001, Math.max(0, (x - C[0] + SPAN / 2) / cell)), fz = Math.min(n - 1.001, Math.max(0, (z - C[1] + SPAN / 2) / cell)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v; };
  return (FIELD = { key, lv, n, H, D, sample });
}

const CLOUD = `uniform vec4 uCloud; // cover, strength, drift
float cloudAt(vec2 p){ vec2 q = p * 0.0016 + uCloud.zw; float n = texture2D(uNoise, q).r * 0.65 + texture2D(uNoise, q * 2.7 + 0.3).g * 0.35; return smoothstep(uCloud.x - 0.08, uCloud.x + 0.08, n); }`;

// st: { gloom 0..1 (cloud closes over), gust 0..1 }
export function moor(g, st = {}) {
  st.gloom ??= 0; st.gust ??= 0.3;
  g.gfx(kit => {
    const { THREE, view, G } = kit, lv = kit.q.mat, land = view.land; if (!land) return {};
    const fog = view.scene.fog;
    const uCloud = { value: new THREE.Vector4(0.5, 0.6, 0.13, 0.4) }, uGust = { value: 0.3 };
    const sun0 = view.sun.intensity, col0 = G.uSunCol.value.clone();

    // ---- the ranges
    const skirt = view.world.children.find(o => o !== land.mesh && o.material === land.mesh.material); if (skirt) skirt.visible = false;
    const F = field(lv, view.sunDir);
    const segs = [160, 256, 384, 512][lv], rings = [24, 36, 48, 64][lv], W = segs + 1, pos = new Float32Array(W * (rings + 1) * 3), idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i % segs) / segs * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), r0 = HALF / Math.max(Math.abs(dx), Math.abs(dz)) * 0.995, e = land.h(C[0] + dx * r0, C[1] + dz * r0);
      for (let j = 0; j <= rings; j++) {
        const t = j / rings, r = r0 + (1290 - r0) * Math.pow(t, 1.5), x = C[0] + dx * r, z = C[1] + dz * r, k = (j * W + i) * 3;
        pos[k] = x; pos[k + 1] = F.sample(x, z) + e * (1 - ss(0, 160, r - r0)) - (j ? 0 : 0.1); pos[k + 2] = z;
        if (i < segs && j < rings) { const p = j * W + i, q = p + W; idx.push(p, p + 1, q, p + 1, q + 1, q); }
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const tex = new THREE.DataTexture(F.D, F.n, F.n); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const ground = view.ground || [0.06, 0.08, 0.01], gt = view.set.d.gtint || [1, 1, 1];
    const sky = view.sky.u;
    const U = { uCloud, uNoise: G.uNoise, uTime: G.uTime, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uFog: { value: fog.color }, uAmbC: { value: new THREE.Color() }, uGround: { value: new THREE.Color(ground[0] * gt[0], ground[1] * gt[1], ground[2] * gt[2] + 0.01) },
      uAir: { value: new THREE.Vector2(0.0006, 0) }, tSky: sky.tSky, uRot: sky.uRot, uRange: sky.uRange, uSkyI: sky.uI, tF: { value: tex }, uF: { value: new THREE.Vector3(C[0] - SPAN / 2, C[1] - SPAN / 2, 1 / SPAN) } };
    const mat = new THREE.ShaderMaterial({ uniforms: U, fog: false,
      vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D uNoise, tSky, tF; uniform float uTime, uRot, uRange, uSkyI; uniform vec3 uSunDir, uSunCol, uFog, uAmbC, uGround, uF; uniform vec2 uAir;
        varying vec3 vW; ${CLOUD}
        vec3 skyAt(vec3 d){ float el = asin(clamp(d.y, 0., 1.)); vec3 e = texture2D(tSky, vec2(atan(d.z, d.x) / 6.2831853 + .5 + uRot, clamp((1. - el / 1.5707963) * (64. / 65.), .002, .99))).rgb; return e * e * uRange * uSkyI; }
        void main(){
          vec3 V = vW - cameraPosition; float dist = length(V); V /= dist;
          vec2 p = vW.xz; float h = vW.y;
          vec4 f = texture2D(tF, (p - uF.xy) * uF.z); vec2 nxz = f.xy * 2. - 1.; vec3 N = vec3(nxz.x, sqrt(max(0., 1. - dot(nxz, nxz))), nxz.y);
          float cav = f.z * 2. - 1.;
          vec3 n1 = texture2D(uNoise, p * .003).rgb, n2 = texture2D(uNoise, p * .013).rgb, n3 = texture2D(uNoise, p * .05).rgb;
          // runnels down the fall line, read on the two upright planes
          vec2 w2 = abs(N.xz) + .05; w2 /= w2.x + w2.y;
          float run = texture2D(uNoise, vec2(p.y * .03, h * .006)).r * w2.x + texture2D(uNoise, vec2(p.x * .03, h * .006)).g * w2.y;
          float run2 = texture2D(uNoise, vec2(p.y * .11, h * .02)).b * w2.x + texture2D(uNoise, vec2(p.x * .11, h * .02)).r * w2.y;
          float up = smoothstep(8., 40., h);
          N = normalize(N + (vec3(n2.r - .5, 0., n2.g - .5) * .5 + vec3(n3.g - .5, (run2 - .5) * .5, n3.b - .5) * .5 + vec3(run - .5, 0., run2 - .5) * .5) * (.3 + up));
          float slope = 1. - N.y;
          vec3 grass = mix(uGround, uGround.ggg * vec3(.9, .85, .5), .4) * (1. + .8 * n1.r);
          vec3 moor = mix(vec3(.085, .075, .04), vec3(.07, .055, .04), n2.b) * (.7 + .6 * n3.r);
          vec3 rock = vec3(.075, .072, .07) * (.55 + .9 * run2);
          vec3 alb = mix(grass, moor, smoothstep(.35, .7, n1.g * .7 + h * .006 + (n2.r - .5) * .4));
          alb = mix(alb, rock, smoothstep(.25, .5, slope + (n2.g - .5) * .35 + (run - .5) * .3 + h * .0015 - .05));
          alb *= 1. - .35 * smoothstep(0., .6, cav);
          // last winter's snow, caught in the high gullies
          float lee = smoothstep(-.2, .5, dot(normalize(nxz + 1e-4), vec2(.8, .6)));
          float sn = cav * 1.1 + (run - .5) * 1.6 + (run2 - .5) * .7 + (n1.b - .5) * 1.0 + (n3.r - .5) * .4 + lee * .3 + smoothstep(60., 150., h) * .5;
          float snow = smoothstep(.86, .93, sn) * smoothstep(50., 75., h);
          alb = mix(alb, vec3(.8, .82, .86), snow);
          float sh = (1. - cloudAt(p + uSunDir.xz * 200.) * uCloud.y) * f.w;
          float nl = max(dot(N, uSunDir), 0.);
          float occ = clamp(1. - cav * .6, .5, 1.15);
          vec3 c = alb * (uSunCol * nl * sh * .318 + uAmbC * (.6 + .4 * N.y) * occ);
          // air between here and there, thicker low down and bluer than the fog at hand
          float air = 1. - exp(-max(dist - 40., 0.) * uAir.x * (.7 + 1.5 * exp(-max(h, 0.) / 30.)));
          vec3 hz = mix(uFog, skyAt(normalize(vec3(V.x, max(V.y, .04), V.z))), .25);
          hz *= mix(vec3(1.), vec3(.72, .86, 1.08), smoothstep(150., 700., dist));
          c = mix(c, hz, clamp(air + uAir.y, 0., .9));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const hills = kit.add(new THREE.Mesh(geo, mat)); hills.frustumCulled = false;

    // ---- cloud shadow over the near ground
    const tm = land.mesh.material, prev = tm.onBeforeCompile, key = tm.customProgramCacheKey;
    tm.onBeforeCompile = (s, r) => {
      prev.call(tm, s, r); s.uniforms.uCloud = uCloud;
      s.fragmentShader = s.fragmentShader.replace('void main() {', `${CLOUD}\nvoid main() {`).replace('diffuseColor.rgb = tc;', `
        { // drifts of heather, dead grass and dark moss break up the green
          vec3 m1 = texture2D(uNoise, tp * .011 + .5).rgb, m2 = texture2D(uNoise, tp * .047).rgb, m3 = texture2D(uNoise, tp * .31).rgb;
          float soft = bw.x + bw.z, lum = dot(tc, vec3(.3, .6, .1));
          float hth = smoothstep(.5, .62, m1.r * .6 + m2.g * .3 + m3.b * .1), dry = smoothstep(.5, .65, m1.b * .6 + m2.r * .3 + m3.g * .1);
          tc = mix(tc, lum * vec3(1.1, .8, .6) * (.6 + .8 * m3.r), hth * .6 * soft);
          tc = mix(tc, lum * vec3(1.5, 1.2, .6), dry * .6 * soft);
          tc *= mix(1., .75 + .5 * m2.b, soft); }
        diffuseColor.rgb = tc;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float cs = cloudAt(vWPos.xz + uSunDir.xz * 200.) * uCloud.y; reflectedLight.directDiffuse *= 1. - cs; reflectedLight.directSpecular *= 1. - cs; }`);
    };
    tm.customProgramCacheKey = () => key.call(tm) + '|moor'; tm.needsUpdate = true;

    // ---- mist lying along the tops and showers trailing under far cloud
    const card = (frag, extra = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNoise: G.uNoise, uTime: G.uTime, uC: { value: new THREE.Color() }, uK: { value: 1 }, ...extra },
      vertexShader: 'attribute vec3 seed; varying vec2 vUv; varying vec3 vS; void main(){ vUv = uv; vS = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uK; uniform vec3 uC; varying vec2 vUv; varying vec3 vS; void main(){ ${frag}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const cards = (list) => {
      const P = [], T = [], S = [], I = [];
      list.forEach(([x, y, z, w, h, k], i) => {
        const a = Math.atan2(x - C[0], z - C[1]), rx = Math.cos(a) * w / 2, rz = -Math.sin(a) * w / 2;
        P.push(x - rx, y - h / 2, z - rz, x + rx, y - h / 2, z + rz, x + rx, y + h / 2, z + rz, x - rx, y + h / 2, z - rz); T.push(0, 0, 1, 0, 1, 1, 0, 1);
        for (let q = 0; q < 4; q++) S.push(i * 0.37, k, w / h); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      });
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); q.setAttribute('seed', new THREE.Float32BufferAttribute(S, 3)); q.setIndex(I); return q;
    };
    const mistM = card(`vec2 q = vec2(vUv.x * vS.z * .25 + vS.x + uTime * .004, vUv.y * .25 + vS.x);
      float n = texture2D(uNoise, q).r * .6 + texture2D(uNoise, q * 3.1 - uTime * .003).g * .4;
      vec2 e = (vUv - .5) * 2.; float m = smoothstep(1., .2, length(e));
      gl_FragColor = vec4(uC * (.85 + .3 * vUv.y), smoothstep(.35, .75, n) * m * vS.y * uK);`);
    const mists = [[-420, 110, -700, 500, 90, 0.7], [330, 95, -720, 520, 80, 0.7], [-640, 130, -300, 500, 100, 0.8], [-700, 120, 60, 520, 90, 0.8], [620, 90, -450, 500, 80, 0.6], [700, 80, 150, 500, 80, 0.6], [-300, 80, 520, 600, 80, 0.6], [300, 80, 520, 600, 80, 0.6], [-60, 165, -800, 300, 50, 0.5]];
    const mist = kit.add(new THREE.Mesh(cards(mists), mistM)); mist.frustumCulled = false; mist.renderOrder = 3;
    const rainM = card(`float x = vUv.x + vUv.y * .25; float n = texture2D(uNoise, vec2(x * 3. + vS.x, vUv.y * .08 + uTime * .02)).r;
      float b = texture2D(uNoise, vec2(vUv.x * .6 + vS.x, .3)).g; float m = smoothstep(0., .35, vUv.x) * smoothstep(1., .65, vUv.x) * smoothstep(0., .3, vUv.y) * smoothstep(1., .6, vUv.y);
      gl_FragColor = vec4(uC, m * m * (.5 + .6 * n) * (.4 + .6 * smoothstep(.3, .7, b)) * vS.y * uK);`);
    const rain = kit.add(new THREE.Mesh(cards([[420, 120, -700, 500, 280, 0.3], [-600, 120, -560, 460, 280, 0.28]]), rainM)); rain.frustumCulled = false; rain.renderOrder = 3;

    // ---- a broken deck of cloud driving over, heavier as the mood darkens
    const deckM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      uniforms: { uNoise: G.uNoise, uTime: G.uTime, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uFog: U.uFog, uCover: { value: 0.5 }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uCover; uniform vec3 uSunDir, uSunCol, uFog, uLit, uDark; varying vec3 vD;
        float den(vec2 q){ vec2 w = vec2(uTime * .0025, uTime * .001); return texture2D(uNoise, q * .09 + w).r * .5 + texture2D(uNoise, q * .23 + w * 1.6 + .3).g * .28 + texture2D(uNoise, q * .61 + w * 2.4).b * .14 + texture2D(uNoise, q * 1.7 + w * 3.).r * .08; }
        void main(){ vec3 d = normalize(vD); if (d.y < .0) discard;
          vec2 q = d.xz / (d.y + .09); float n = den(q), th = 1. - uCover;
          float a = smoothstep(th - .01, th + .1, n);
          float l = den(q + uSunDir.xz * .25) * .6 + den(q + uSunDir.xz * .7) * .4; float lit = clamp(.6 + (n - l) * 7. - (n - th) * 2.2, 0., 1.);
          float sd = pow(max(dot(d, uSunDir), 0.), 6.);
          vec3 c = mix(uDark, uLit, lit) + uSunCol * sd * .12 * (1. - a * .6);
          c = mix(uFog, c, smoothstep(.0, .25, d.y));
          gl_FragColor = vec4(c, a * smoothstep(.0, .12, d.y) * .96);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const deck = kit.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), deckM)); deck.frustumCulled = false; deck.renderOrder = -9;

    // ---- tussocks of moor grass that bow as gusts cross them
    let s0 = 77; const rnd = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
    const count = [0, 1200, 2600, 4500][lv];
    if (count) {
      const P = [], Cc = [], I = [];
      for (let b = 0; b < 14; b++) {
        const a = b / 14 * 6.283 + rnd(), r0 = rnd() * 0.2, h = 0.2 + rnd() * 0.32, lean = 0.12 + rnd() * 0.3, w = 0.014, ca = Math.cos(a), sa = Math.sin(a), o = P.length / 3;
        const pt = (t, s) => P.push(ca * (r0 + lean * t * t) - sa * w * s, h * t, sa * (r0 + lean * t * t) + ca * w * s);
        pt(0, -1); pt(0, 1); pt(0.55, -0.7); pt(0.55, 0.7); pt(1, 0);
        Cc.push(0, 0, 0, 0, 0, 0, 0.55, b / 14, 0, 0.55, b / 14, 0, 1, b / 14, 0); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
      }
      const tg = new THREE.InstancedBufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); tg.setIndex(I);
      const at = new Float32Array(count * 4), path = g.path('walk'); let n = 0, cx = 0, cz = 0;
      for (let tries = 0; n < count && tries < count * 4; tries++) {
        if (tries % 9 === 0) { const i = (rnd() * (path.length - 1)) | 0, u = rnd(), A = path[i], B = path[i + 1], a = rnd() * 6.283, d = 2 + Math.pow(rnd(), 1.5) * 26; cx = A.x + (B.x - A.x) * u + Math.cos(a) * d; cz = A.z + (B.z - A.z) * u + Math.sin(a) * d; }
        const x = cx + (rnd() + rnd() - 1) * 2.2, z = cz + (rnd() + rnd() - 1) * 2.2, y = land.h(x, z);
        if (y < WY + 0.12 || land.grassAt(x, z) < 0.4 || Math.abs(z - RAIL) < 6 || Math.hypot(x - 5, z + 101) < 2.5 || Math.hypot(x - 3, z + 80) < 3) continue;
        at.set([x, y - 0.03, z, 0.6 + rnd() * 0.9], n * 4); n++;
      }
      tg.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); tg.instanceCount = n;
      const tmat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uCloud, uNoise: G.uNoise, uTime: G.uTime, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uAmbC: U.uAmbC, uGround: U.uGround, uGust, uFog: U.uFog },
        vertexShader: `attribute vec3 color; attribute vec4 at; uniform float uTime, uGust; varying vec3 vW; varying vec3 vC;
          void main(){ float r = fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 43758.5453); float a = r * 6.283; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
            float d = length(at.xz - cameraPosition.xz); float k = at.w * (1. - smoothstep(35., 55., d));
            vec3 p = position; p.xz = R * p.xz; p *= k; float t = color.r;
            float wave = sin(dot(at.xz, vec2(.9, .4)) * .35 - uTime * 2.2) * .5 + .5; wave = wave * wave;
            float f = (.08 + uGust * .5) * (.4 + wave) + sin(uTime * 5. + r * 40. + color.g * 9.) * .04;
            p.xz += vec2(.9, .4) * f * t * t * k; p.y -= f * .3 * t * t * k;
            vW = at.xyz + p; vC = vec3(t, r, 0.);
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
        fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunDir, uSunCol, uAmbC, uGround, uFog; varying vec3 vW; varying vec3 vC; ${CLOUD}
          void main(){ vec3 alb = mix(uGround * 1.1, vec3(.16, .13, .06), smoothstep(.2, 1., vC.y) * .7) * (.6 + .7 * vC.x);
            float sh = 1. - cloudAt(vW.xz + uSunDir.xz * 200.) * uCloud.y;
            vec3 V = normalize(vW - cameraPosition); float back = pow(max(dot(V, uSunDir), 0.), 3.) * vC.x;
            vec3 c = alb * (uSunCol * (.45 + back * .8) * sh * .318 + uAmbC * (.5 + .5 * vC.x));
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` });
      const tufts = kit.add(new THREE.Mesh(tg, tmat)); tufts.frustumCulled = false;
    }

    // ---- a few birds wheeling high up
    const bn = lv ? 7 : 0, bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -1, 0.25, -0.1, 0, 0, -0.3, 0, 0, 0.3, 0, 0, -0.3, 1, 0.25, -0.1], 3));
    const birds = kit.add(new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0x151515, side: THREE.DoubleSide }), Math.max(1, bn))); birds.count = bn; birds.frustumCulled = false;
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), BP = new THREE.Vector3(), BS = new THREE.Vector3();

    const amb = new THREE.Color(); let t = 0;
    return {
      update(dt) {
        t += dt; const gl = st.gloom, L2 = view.look;
        uCloud.value.set(0.52 - gl * 0.3, 0.6, 0.13 + t * 0.004, 0.4 + t * 0.0015); uGust.value = st.gust;
        const dim = 1 - gl * 0.55; view.sun.intensity = sun0 * dim; G.uSunCol.value.copy(col0).multiplyScalar(dim);
        amb.setRGB(0.42, 0.5, 0.7).lerp(fog.color, 0.5).multiplyScalar(1.25 * L2.env * (1 - gl * 0.2)); U.uAmbC.value.copy(amb);
        U.uAir.value.set(0.00055 + gl * 0.0005, 0);
        mistM.uniforms.uC.value.copy(fog.color).multiplyScalar(1.5 - gl * 0.5); mistM.uniforms.uK.value = 0.6 + gl * 0.6;
        rainM.uniforms.uC.value.copy(fog.color).multiplyScalar(0.7); rainM.uniforms.uK.value = 0.7 + gl * 0.8;
        const D = deckM.uniforms; D.uCover.value = 0.5 + gl * 0.2; D.uLit.value.setRGB(1.25, 1.25, 1.28).multiplyScalar(1 - gl * 0.5); D.uDark.value.setRGB(0.3, 0.33, 0.4).multiplyScalar(1 - gl * 0.4);
        for (let i = 0; i < bn; i++) { const a = t * (0.12 + i * 0.01) + i * 1.7, r = 30 + i * 6; BP.set(-10 + Math.cos(a) * r, 28 + i * 3 + Math.sin(t + i) * 1.5, -60 + Math.sin(a) * r); Q.setFromEuler(E.set(0, -a, 0.3)); BS.set(0.8, 1 + Math.sin(t * 7 + i * 2) * 2.5, 0.8); birds.setMatrixAt(i, M4.compose(BP, Q, BS)); }
        birds.instanceMatrix.needsUpdate = true;
      },
      dispose() { if (skirt) skirt.visible = true; view.sun.intensity = sun0; G.uSunCol.value.copy(col0); tm.onBeforeCompile = prev; tm.customProgramCacheKey = key; tm.needsUpdate = true; birds.dispose(); tex.dispose(); dispose(kit); },
    };
  });
  return st;
}
