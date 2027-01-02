// Judgment Day cut into level slices. The hull is clipped from the intact model,
// and each slice is capped with the polished face the filament leaves behind.
import { THREE, shader, fxMesh, FOG } from './common.js';

// Measures shared with tanker() in tests/three-body-problem/art/props.py.
const sec = z => { const t = (z + 100) / 200; return t < 0.8 ? 15 * (0.75 + 0.25 * Math.min(1, t / 0.12)) : 15 * Math.max(0.03, 1 - ((t - 0.8) / 0.2) ** 2); };
const hull = (z0 = -100, k = 1) => { const P = []; for (let z = z0; z <= 100; z += 5) P.push([sec(z) * k, z]); for (let z = 100; z >= z0; z -= 5) P.push([-sec(z) * k, z]); return P; };
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const disc = (x, z, r, n = 14) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]);
// What a level cut at height y lays open.
function faces(y) {
  const F = [];
  if (y < 9.9) return [[hull(), 0]];
  if (y < 12.4) F.push([hull(75), 0]);
  const i = Math.floor((y - 10) / 3.4); if (i < 5) F.push([rect(0, -78, 24 - i * 2.5, 16 - i), 1]);
  if (y < 31.9) F.push([disc(0, -90, 3.5 - (y - 10) / 44), 2]);
  if (y < 21.9) F.push([disc(0, 20, y < 12 ? 7 : 5 - (y - 10) / 12), 2]);
  if (y < 13.9) for (const s of [-1, 1]) F.push([rect(s * 8, 40, 5, 10), 1]);
  return F;
}

const ATTR = ['position', 'normal', 'aCol', 'aSurf', 'aFin'];
// Splits every triangle of g into bands. bands[i] holds what lies between cuts[i - 1] and cuts[i].
export function clipBands(g, cuts) {
  const src = ATTR.map(a => [g.attributes[a].array, g.attributes[a].itemSize]), W = src.reduce((t, s) => t + s[1], 0);
  const out = Array.from({ length: cuts.length + 1 }, () => []), idx = g.index.array, P = src[0][0];
  const vert = i => { const v = new Float32Array(W); let o = 0; for (const [a, n] of src) for (let k = 0; k < n; k++) v[o++] = a[i * n + k]; return v; };
  const band = y => { let b = 0; while (b < cuts.length && y >= cuts[b]) b++; return b; };
  const mix = (a, b, y) => { const t = (y - a[1]) / (b[1] - a[1]), v = new Float32Array(W); for (let k = 0; k < W; k++) v[k] = a[k] + (b[k] - a[k]) * t; for (let k = 14; k < W; k++) v[k] = a[k]; v[1] = y; return v; };
  const keep = (poly, y, s) => {
    const r = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], A = (a[1] - y) * s >= 0, B = (b[1] - y) * s >= 0;
      if (A) r.push(a); if (A !== B) r.push(mix(a, b, y));
    }
    return r;
  };
  const emit = (b, poly) => { for (let i = 2; i < poly.length; i++) for (const v of [poly[0], poly[i - 1], poly[i]]) for (let k = 0; k < W; k++) out[b].push(v[k]); };
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2], y0 = P[i0 * 3 + 1], y1 = P[i1 * 3 + 1], y2 = P[i2 * 3 + 1];
    const lo = band(Math.min(y0, y1, y2)), hi = band(Math.max(y0, y1, y2)), tri = [vert(i0), vert(i1), vert(i2)];
    if (lo === hi) { emit(lo, tri); continue; }
    for (let b = lo; b <= hi; b++) { let p = tri; if (b > lo) p = keep(p, cuts[b - 1], 1); if (b < hi) p = keep(p, cuts[b], -1); emit(b, p); }
  }
  return out.map(d => {
    const o = new THREE.BufferGeometry(), n = d.length / W; let off = 0;
    src.forEach(([, w], j) => { const a = new Float32Array(n * w); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) a[i * w + k] = d[i * W + off + k]; o.setAttribute(ATTR[j], new THREE.BufferAttribute(a, w)); off += w; });
    o.computeBoundingSphere(); return o;
  });
}

function capGeometry(y) {
  const pos = [], uv = [];
  for (const [poly, kind] of faces(y)) {
    let cx = 0, cz = 0; for (const [x, z] of poly) { cx += x / poly.length; cz += z / poly.length; }
    for (let i = 0; i < poly.length; i++) for (const [x, z] of [[cx, cz], poly[i], poly[(i + 1) % poly.length]]) { pos.push(x, y, z); uv.push(kind, y); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// Returns a group of slices. fan(u) spreads them from whole (0) to fully apart (1).
export function slicedShip(S, ship, n = 24) {
  const top = 31, step = (top - 1) / n, cuts = Array.from({ length: n }, (_, i) => 1 + i * step + 0.013);
  const mirror = shader(S, FOG + `void main(){
      vec3 V = normalize(vW - cameraPosition); float kind = vU.x, id = floor(vU.y * 3.1);
      vec2 cell = kind < .5 ? vec2(9.6, 22.) : kind < 1.5 ? vec2(4.6, 4.) : vec2(100.);
      vec2 q = (vL.xz + vec2(4.8, 3.)) / cell, c = floor(q), f = abs(fract(q) - .5) * cell, e = cell * .5 - f;
      float h = hash12(c + id * 1.7), edge = min(e.x, e.y), aa = fwidth(edge) + .02;
      // each compartment tilts its reflection a little
      vec3 N = normalize(vec3((h - .5) * .05, 1., (hash12(c + 9.) - .5) * .05 + (hash12(vec2(id)) - .5) * .08));
      vec3 R = reflect(V, N); float sun = max(dot(R, normalize(vec3(uSunDir.x, .32, uSunDir.z))), 0.);
      float cl = texture2D(tC, R.xz / (max(R.y, 0.) + .2) * .35 + vL.xz * .002).r;
      vec3 sky = mix(vec3(1.3, .78, .42), vec3(.24, .27, .36), smoothstep(.05, .7, R.y));
      sky = mix(sky, vec3(.9, .55, .35), smoothstep(.45, .8, cl) * .6);
      sky += vec3(3., 1.8, .8) * (pow(sun, 40.) * 1.5 + pow(sun, 6.) * .25);
      // open holds are dark; steel, machinery and cabins catch the light
      float open = kind < .5 ? step(.62, h) : kind < 1.5 ? step(.6, h) : .8;
      float rib = 1. - smoothstep(.08, .12 + aa, abs(fract(vL.z / 3.6) - .5) * 3.6);
      vec3 steel = sky * (.7 + .2 * h);
      vec3 hold = vec3(.06, .05, .045) + sky * .2 + vec3(.5, .22, .06) * step(.9, h) * (.6 + .4 * sin(uTime * 7. + h * 50.));
      vec3 col = mix(steel, hold, open);
      col = mix(col, sky * 1.05, rib * (.15 + open * .35) * (1. - step(1.5, kind)));
      float wall = 1. - smoothstep(kind < .5 ? .35 : .15, (kind < .5 ? .35 : .15) + aa + .05, edge);
      col = mix(col, sky * 1.25 + .05, wall);
      gl_FragColor = vec4(fogged(col), 1.); }`, {}, { side: THREE.DoubleSide });
  const root = new THREE.Group(), mat = ship.userData.mat;
  const slices = clipBands(ship.userData.def.g, cuts).map((g, i) => {
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.rotation.order = 'YXZ'; root.add(m);
    if (i < n) { const c = fxMesh(capGeometry(cuts[i] - 0.01), mirror, 0); c.frustumCulled = true; m.add(c); }
    return m;
  });
  const deck = (10 - 1) / step;
  return {
    root, slices,
    fan(u) {
      slices.forEach((m, i) => {
        // hull slices spread wide; what stood on deck shears more gently above them
        const k = Math.min(i, deck) / deck, up = Math.max(0, i - deck) / (n - deck);
        const lag = Math.min(1, Math.max(0, u * 1.25 - up * 0.25)), e = lag * lag * (3 - 2 * lag);
        const f = k * e + up * 0.13 * e, a = f * 0.2;
        // swing about the bow, which has run aground
        const px = 0, pz = 90, c = Math.cos(a), s = Math.sin(a);
        const x = px - (px * c + pz * s), z = pz - (-px * s + pz * c);
        m.position.set(x - f * 18, -f * 4.5 - up * e * 3, z + f * 42);
        m.rotation.set(0, a, -f * 0.02);
      });
    },
  };
}
