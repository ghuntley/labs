// Beams of light standing in dusty or smoky air: sun through a window, a lamp over a table, a spot on a stage.
// Each is a volume marched through in the volumetric pass (post.js), and lights the dust and smoke drifting in it.
import * as THREE from './three.js';

export const BEAMS = 8;
export const CONE = 0, SASH = 1, HAZY = 2, SPOT = 3;

const v4s = () => ({ value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) });
// uBA: origin, kind. uBX, uBY, uBZ: rows taking a point into the beam's own space, where the opening spans -1..1 and the length 0..1.
// Their w hold spread, seed and softness. uBC: colour and strength, and how quickly it dies along its length.
export const beamU = { uBN: { value: 0 }, uBA: v4s(), uBX: v4s(), uBY: v4s(), uBZ: v4s(), uBC: v4s() };

export const BEAM_PARS = `
uniform float uBN; uniform vec4 uBA[${BEAMS}], uBX[${BEAMS}], uBY[${BEAMS}], uBZ[${BEAMS}], uBC[${BEAMS}];
vec3 beamSpace(int i, vec3 d){ return vec3(dot(uBX[i].xyz, d), dot(uBY[i].xyz, d), dot(uBZ[i].xyz, d)); }
float beamFade(int i, float t){ return smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.45, 1.0, t)) * exp(-t * uBC[i].w); }
// The light passing through point q of the opening, -1..1 across. s widens the edges.
float beamMask(float kind, vec2 q, float s, float seed){
  if (kind < 0.5) { float r = length(q); return (1.0 - smoothstep(0.35 - s * 0.5, 1.0, r)) * (0.75 + 0.25 * (1.0 - r)); }
  if (kind > 2.5) { float r = length(q); float a = atan(q.y, q.x + 1e-5);
    float petals = 0.55 + 0.45 * smoothstep(-0.3, 0.5, sin(a * 6.0 + seed * 6.0));
    return (1.0 - smoothstep(0.45 - s, 1.0, r)) * (1.0 - 0.6 * r * r) * mix(petals, 1.0, 0.3 + 0.7 * (1.0 - smoothstep(0.0, 0.5, r))); }
  vec2 e = abs(q);
  float edge = kind > 1.5 ? 0.55 : 0.1 + s;
  float m = (1.0 - smoothstep(1.0 - edge, 1.0, e.x)) * (1.0 - smoothstep(1.0 - edge, 1.0, e.y));
  if (kind < 1.5) { // the meeting rail of a sash and its glazing bars
    float w = 0.035 + s * 0.5;
    float rail = smoothstep(w, w * 2.0 + 0.03, abs(q.y));
    float bar = smoothstep(w * 0.5, w * 1.5 + 0.03, abs(q.x));
    float panes = 0.85 + 0.15 * sin(floor(q.x + 1.0) * 3.1 + floor(q.y + 1.0) * 7.7 + seed * 9.0);
    m *= mix(0.15, 1.0, rail) * mix(0.35, 1.0, bar) * panes;
  }
  return m;
}
// Light arriving at p from every beam, with the way it comes summed into dir.
vec3 beamLight(vec3 p, inout vec3 dir){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${BEAMS}; i++) {
    if (float(i) >= uBN) break;
    vec3 l = beamSpace(i, p - uBA[i].xyz); if (l.z < 0.0 || l.z > 1.0) continue;
    vec2 q = l.xy / (1.0 + uBX[i].w * l.z); if (abs(q.x) > 1.0 || abs(q.y) > 1.0) continue;
    vec3 c = uBC[i].rgb * beamMask(uBA[i].w, q, uBZ[i].w + l.z * 0.15, uBY[i].w) * beamFade(i, l.z);
    acc += c; dir -= normalize(uBZ[i].xyz) * dot(c, vec3(0.3, 0.6, 0.1));
  }
  return acc;
}
`;

// Light scattered toward the eye along a ray. Needs uNoise, uTime and a jitter j.
export const beamMarch = N => `
vec3 beamAir(vec3 ro, vec3 rd, float far, float j){
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${BEAMS}; i++) {
    if (float(i) >= uBN) break;
    vec3 o = beamSpace(i, ro - uBA[i].xyz), d = beamSpace(i, rd);
    float sp = uBX[i].w, ext = 1.0 + sp;
    vec3 ds = d + vec3(equal(d, vec3(0.0))) * 1e-6;
    vec3 a = (vec3(-ext, -ext, 0.0) - o) / ds, b = (vec3(ext, ext, 1.0) - o) / ds;
    vec3 lo = min(a, b), hi = max(a, b);
    float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(min(hi.x, hi.y), min(hi.z, far));
    if (t1 <= t0) continue;
    float st = (t1 - t0) / ${N}.0, sum = 0.0, kind = uBA[i].w, seed = uBY[i].w;
    for (int k = 0; k < ${N}; k++) {
      float t = t0 + (float(k) + j) * st; vec3 l = o + d * t; vec2 q = l.xy / (1.0 + sp * l.z);
      float m = beamMask(kind, q, uBZ[i].w + l.z * 0.12, seed); if (m <= 0.0) continue;
      // streaks drawn down the beam by dirt on the glass, and smoke turning slowly through it
      float streak = textureLod(uNoise, q * 0.55 + seed * 3.7, 0.0).g;
      vec3 p = ro + rd * t;
      float drift = textureLod(uNoise, p.xz * 0.16 + vec2(p.y * 0.11, -p.y * 0.07) + uTime * vec2(0.012, 0.007), 0.0).r;
      float fine = textureLod(uNoise, p.zy * 0.5 + p.x * 0.2 - uTime * 0.02, 0.0).b;
      float den = (0.35 + 1.3 * streak) * (0.3 + 1.4 * smoothstep(0.25, 0.75, drift)) * (0.7 + 0.6 * fine);
      sum += m * den * beamFade(i, l.z) * smoothstep(0.3, 1.8, t);
    }
    // dust throws most light onward
    float c = -dot(rd, normalize(uBZ[i].xyz));
    float g = 0.5, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
    // seen end on, a long path through the beam saturates gently
    float across = 2.0 * (1.0 + sp * 0.5) / max(length(uBX[i].xyz), length(uBY[i].xyz));
    float path = sum * st; path = path / (1.0 + path / (across * 1.2));
    acc += uBC[i].rgb * path * 1.4 * (0.7 + 0.3 * min(ph, 3.0));
  }
  return acc;
}`;

const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Works out a beam's frame. `kind` SASH or HAZY leaves through an upright opening in the nearest wall.
export function makeBeam({ p, d, len = 6, w = 1, hw: hw0, h, c, kind = CONE, spread, soft, fall, seed = Math.random(), wall }) {
  const dir = _d.set(d[0], d[1], d[2]).normalize();
  const b = { p: new THREE.Vector3(p[0], p[1], p[2]), dir: dir.clone(), len, w, kind, c: new THREE.Color(c), X: new THREE.Vector4(), Y: new THREE.Vector4(), Z: new THREE.Vector4(), on: true, k: 1 };
  const upright = (kind === SASH || kind === HAZY) && Math.hypot(dir.x, dir.z) > 0.4;
  if (upright) {
    if (wall) _n.set(wall[0], 0, wall[1]).normalize();
    else if (Math.abs(dir.x) > Math.abs(dir.z)) _n.set(Math.sign(dir.x), 0, 0); else _n.set(0, 0, Math.sign(dir.z));
    _x.set(-_n.z, 0, _n.x); _y.copy(UP);
  } else {
    _n.copy(dir); _x.crossVectors(Math.abs(dir.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : UP, dir).normalize(); _y.crossVectors(dir, _x);
  }
  // l.z runs 0..1 along the beam; l.xy is where the ray through a point crossed the opening
  const dn = Math.max(0.2, dir.dot(_n)), zk = 1 / (dn * len);
  const zx = _n.x * zk, zy = _n.y * zk, zz = _n.z * zk;
  const hw = hw0 ?? (upright ? w * 0.6 : w * 0.35), hh = h ?? (upright ? w * 0.75 : hw);
  const sx = dir.dot(_x) * len, sy = dir.dot(_y) * len;
  const sp = spread ?? (upright ? (kind === HAZY ? 0.6 : 0.12) : 1 / 0.35 - 1);
  b.X.set((_x.x - zx * sx) / hw, (_x.y - zy * sx) / hw, (_x.z - zz * sx) / hw, sp);
  b.Y.set((_y.x - zx * sy) / hh, (_y.y - zy * sy) / hh, (_y.z - zz * sy) / hh, seed);
  b.Z.set(zx, zy, zz, soft ?? (kind === SASH ? 0.04 : 0.1));
  b.fall = fall ?? (kind === SASH ? 0.8 : kind === HAZY ? 2.2 : kind === SPOT ? 1.8 : 1.3);
  b.mid = b.p.clone().addScaledVector(dir, len / 2); b.r = len / 2 + Math.max(hw, hh) * (1 + sp);
  return b;
}

// Hands the beams nearest the eye to the shaders.
export function sendBeams(list, eye, most = BEAMS) {
  let live = list.filter(b => b.on && b.k > 0.001);
  if (live.length > most) live = live.map(b => [b, b.mid.distanceTo(eye) - b.r]).sort((a, b) => a[1] - b[1]).slice(0, most).map(a => a[0]);
  live.forEach((b, i) => {
    beamU.uBA.value[i].set(b.p.x, b.p.y, b.p.z, b.kind);
    beamU.uBX.value[i].copy(b.X); beamU.uBY.value[i].copy(b.Y); beamU.uBZ.value[i].copy(b.Z);
    beamU.uBC.value[i].set(b.c.r * b.k, b.c.g * b.k, b.c.b * b.k, b.fall);
  });
  beamU.uBN.value = live.length;
  return live.length;
}

// How much of a beam reaches a point, for choosing where dust hangs.
export function inBeam(b, x, y, z) {
  const dx = x - b.p.x, dy = y - b.p.y, dz = z - b.p.z, t = b.Z.x * dx + b.Z.y * dy + b.Z.z * dz;
  if (t < 0 || t > 1) return 0;
  const s = 1 + b.X.w * t, u = (b.X.x * dx + b.X.y * dy + b.X.z * dz) / s, v = (b.Y.x * dx + b.Y.y * dy + b.Y.z * dz) / s;
  return Math.abs(u) < 1 && Math.abs(v) < 1 ? Math.exp(-t * b.fall) : 0;
}

// Gathers the glazing of a set into windows: { x, y, z, nx, nz, hw, hh }.
export function findWindows(groups) {
  const out = [];
  for (const g of groups) {
    if (g.m !== 'pane' && g.m !== 'glass') continue;
    const P = g.pos, I = g.idx;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-6) continue;
      nx /= l; ny /= l; nz /= l; if (Math.abs(ny) > 0.5) continue;
      const h = Math.hypot(nx, nz); nx /= h; nz /= h; if (nx < -1e-3 || Math.abs(nx) <= 1e-3 && nz < 0) { nx = -nx; nz = -nz; }
      const t = [a, b, c].map(j => -P[j] * nz + P[j + 2] * nx), y = [a, b, c].map(j => P[j + 1]);
      out.push({ nx, nz, o: P[a] * nx + P[a + 2] * nz, t0: Math.min(...t), t1: Math.max(...t), y0: Math.min(...y), y1: Math.max(...y) });
    }
  }
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) {
      const A = out[i], B = out[j], gap = 0.12;
      if (A.nx * B.nx + A.nz * B.nz < 0.98 || Math.abs(A.o - B.o) > 0.2 || A.t0 > B.t1 + gap || B.t0 > A.t1 + gap || A.y0 > B.y1 + gap || B.y0 > A.y1 + gap) continue;
      A.t0 = Math.min(A.t0, B.t0); A.t1 = Math.max(A.t1, B.t1); A.y0 = Math.min(A.y0, B.y0); A.y1 = Math.max(A.y1, B.y1); out.splice(j, 1); merged = true;
    }
  }
  return out.filter(w => w.t1 - w.t0 > 0.25 && w.y1 - w.y0 > 0.25).map(w => { const t = (w.t0 + w.t1) / 2; return { x: w.nx * w.o - w.nz * t, y: (w.y0 + w.y1) / 2, z: w.nz * w.o + w.nx * t, nx: w.nx, nz: w.nz, hw: (w.t1 - w.t0) / 2, hh: (w.y1 - w.y0) / 2 }; });
}
// The window nearest a point, if one is close.
export function windowNear(list, p, reach = 1.2) {
  let best = null, bd = reach;
  for (const w of list || []) {
    const dx = p[0] - w.x, dz = p[2] - w.z, o = Math.abs(dx * w.nx + dz * w.nz), t = Math.max(0, Math.abs(-dx * w.nz + dz * w.nx) - w.hw), y = Math.max(0, Math.abs(p[1] - w.y) - w.hh);
    const d = Math.hypot(o, t, y) + Math.hypot(dx, dz) * 0.05; if (d < bd) { bd = d; best = w; }
  }
  return best;
}
