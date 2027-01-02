// The changing sky: up to three suns and a moon, and a smooth passage from one sky to the next.
import * as THREE from './three.js';
import { MOODS, loadSkyMaps } from './sky.js';
import { envFor } from './hdri.js';
import { T } from '../tuning.js';
import { clamp, lerp, damp } from '../util.js';

const rad = d => d * Math.PI / 180;
// body: [elevation, azimuth offset, radius in degrees, colour, kind] kind 0 sun, 1 veiled sun, 2 flying star, 3 moon
const FLY = (el, az, c = '#c8dcff') => [el, az, 0.35, c, 2];
export const SKIES = {
  night: { mood: 'starry', b: [FLY(24, -18), FLY(38, 30, '#ffe0c0')] },
  dance: { mood: 'starry', b: [FLY(30, 0), FLY(30, 0, '#ffd8b0'), FLY(30, 0, '#b0c8ff')], move: 'dance' },
  smallsun: { mood: 'frost', b: [[7, 50, 0.9, '#a8c8ff'], FLY(35, -30)], move: 'skim' },
  giant: { mood: 'scorch', b: [[15, 10, 11, '#ff8a40']] },
  dusk: { mood: 'dusk', b: [[-1, -20, 4, '#ff6030'], FLY(30, 35)] },
  two: { mood: 'frost', over: { sun: '#c8d0ff', sunK: 1.8, hor: '#8a90b0' }, b: [[12, -25, 1.6, '#c0d4ff'], [9, -12, 1.3, '#ffd0b0']] },
  stable: { mood: 'golden', over: { el: 24, fog: 0.0018, disc: 0, cloud: 0.3 }, b: [[24, 0, 1.8, '#ffd8a0', 1]] },
  dawn: { mood: 'reddawn', over: { disc: 0, fog: 0.0015 }, b: [[5, 0, 2.5, '#ff7040']] },
  inferno: { mood: 'inferno', b: [[-38, 0, 62, '#ff6a20']] },
  ash: { mood: 'ash', b: [] },
  trisolar: { mood: 'inferno', over: { el: 28, top: '#5a1a08' }, b: [[28, 0, 7, '#ffb060'], [28, 0, 6, '#ff8040'], [28, 0, 5.5, '#ffe0a0']], move: 'fan' },
  syzygy: { mood: 'dusk', over: { el: 60, sun: '#ffd0a0', sunK: 2, fog: 0.0015, stars: 1 }, b: [[52, 0, 3.2, '#ffc080'], [52, 0, 2.4, '#ff9050'], [52, 0, 1.6, '#ffe8c0']], move: 'stack' },
  cmb: { mood: 'cmb', b: [], x: 1 },
  flicker: { mood: 'cmb', b: [], x: 1, flicker: true },
  threads: { mood: 'starry', b: [FLY(20, -40)], x: 2 },
  solids: { mood: 'starry', over: { sunK: 1.3 }, b: [], x: 3 },
  mirror: { mood: 'starry', over: { sun: '#ffd8b0', sunK: 1.8, el: 35 }, b: [], x: 4 },
  shards: { mood: 'starry', over: { sun: '#ffd8b0', sunK: 1.4, el: 35 }, b: [], x: 5 },
  sheet: { mood: 'starry', over: { sun: '#b0c8ff', sunK: 1.5, el: 70, amb: 0.8 }, b: [], x: 6 },
  moon: { mood: 'dusk', over: { sun: '#c0c8e8', sunK: 1.6, el: 25, fog: 0.0012, stars: 1, top: '#0c1228', hor: '#5a5470' }, b: [FLY(40, 60)], moon: [24, -15, 17, '#d8dce8', 3] },
  fleet: { mood: 'starry', over: { top: '#060c20', hor: '#6a4a50', sun: '#ffd8b0', sunK: 2.4, el: 40, glow: '#ff9050', glowK: 0.2, stars: 1, fog: 0.001, exp: 1.4, amb: 0.9 }, b: [] },
  last: { mood: 'sunset', over: { disc: 0, el: 6, fog: 0.0008 }, b: [[5, 0, 2.2, '#ff7a40']] },
  low: { mood: 'sunset', over: { disc: 0, el: 1.5, sunK: 1.8, hor: '#d05a40', top: '#1a2048', sun: '#ff6a40', exp: 1.15, fog: 0.0008 }, b: [[0.6, 0, 2.2, '#ff5028']] },
};
// How the air of each sky scatters light, for sets that ask for it with S.air.
const AIR = {
  night: { air: 1, phys: 0.2, airK: 0.12, airC: '#7088c0', cloud: 0.12, cloudC: '#8090b0' },
  dance: { air: 1, phys: 0.2, airK: 0.1, airC: '#7088c0' },
  smallsun: { air: 1, phys: 0.6, airK: 0.5, haze: 0.3 },
  giant: { air: 1, phys: 0.5, airK: 1.1, haze: 0.6, airC: '#ffb070' },
  dusk: { air: 1, phys: 1, airK: 0.7, airEl: -2, top: '#18223e', hor: '#a8706a', glow: '#ff8850', sun: '#e8b0a0', cloudC: '#b09098', cloud: 0.35 },
  two: { air: 1, phys: 1, airK: 1.2, haze: 0.2 },
  stable: { air: 1, phys: 1, airK: 1.3, haze: 0.35, top: '#2c4c80', hor: '#d8c0a4', cloud: 0.38, cloudC: '#fff0e0' },
  dawn: { air: 1, phys: 1, airK: 1.0, haze: 0.4 },
  inferno: { air: 1, phys: 0.3, airK: 0.9, haze: 0.8, airC: '#ff8040' },
  ash: { air: 1, phys: 0.3, airK: 0.5, haze: 1 },
  trisolar: { air: 1, phys: 0.3, airK: 0.8, haze: 0.7, airC: '#ffa060', top: '#2a1a22', hor: '#b85a30', glowK: 0.3, cloud: 0.3, exp: 0.85, rays: 0.2 },
  syzygy: { air: 1, phys: 0.6, airK: 0.8, top: '#0a0e20', hor: '#6a5a68', cloud: 0.15 },
  moon: { air: 1, phys: 0.8, airK: 0.45, airEl: -3, airC: '#c8d0f0', top: '#0e1630', hor: '#6a6c88', glow: '#c88a80', glowK: 0.22, cloud: 0.22, cloudC: '#9098b8' },
  fleet: { air: 1, phys: 0.5, airK: 0.6 },
};
const COLS = ['top', 'hor', 'gnd', 'glow', 'sun', 'cloudC'];
const NUMS = { glowK: 0.1, sunK: 1, el: 40, az: 150, cloud: 0, stars: 0, fog: 0.002, fall: 0.008, exp: 1, env: 1, wet: 0, field: 1, bloom: 0.05, amb: 0.35, sat: 1, night: 0.2, disc: 1, rays: 0, milky: 0, grade: 0, vig: 0.45, contrast: 1.04, air: 0, phys: 1, haze: 0.3 };
const _c = new THREE.Color(), _d = new THREE.Color();
function mix(A, B, t) {
  const M = { ...(t < 0.5 ? A : B), name: B.name, hdri: B.hdri, envAz: B.envAz, deckAz: B.deckAz, fogC: undefined };
  for (const k of COLS) M[k] = _c.set(A[k]).lerp(_d.set(B[k]), t).clone();
  for (const k in NUMS) M[k] = lerp(A[k] ?? NUMS[k], B[k] ?? NUMS[k], t);
  if (A.air || B.air) {
    const k = M => M.airK ?? Math.min(1.6, 0.25 + M.sunK * 0.45);
    M.airK = lerp(k(A), k(B), t); M.airEl = lerp(A.airEl ?? A.el, B.airEl ?? B.el, t); M.airAz = lerp(A.airAz ?? A.az, B.airAz ?? B.az, t);
    M.airC = _c.set(A.airC || A.sun).lerp(_d.set(B.airC || B.sun), t).clone();
  }
  M.rim = A.rim.map((v, i) => lerp(v, B.rim[i], t));
  M.tint = A.tint.map((v, j) => v.map((x, i) => lerp(x, B.tint[j][i], t)));
  return M;
}
export const dirOf = (el, az, out = new THREE.Vector3()) => out.set(Math.cos(rad(el)) * Math.sin(rad(az)), Math.sin(rad(el)), Math.cos(rad(el)) * Math.cos(rad(az)));

export class Heavens {
  constructor(R) { this.R = R; this.u = R.sky.material.uniforms; this.b = [0, 1, 2, 3].map(() => ({ el: -10, az: 180, r: 0, c: new THREE.Color(), k: 0 })); this.clear(); }
  clear() {
    this.name = ''; this.base = null; this.K = null; this.blend = 1; this.t = 0; this.pulse = 0.6; this.steer = null; this.x = 0; this.xs = 0; this.xt = 0; this.kick = 0;
    for (const b of this.b) b.r = 0;
    for (const v of this.u.uB.value) v.w = 0;
    this.u.uX.value.set(0, 0, 0, 0);
  }
  // Take charge of a set's sky. `az` is the bearing its suns gather around.
  attach(S) {
    this.clear(); this.S = S; if (S.L.sky || S.moon || S.suns) loadSkyMaps(!!S.air); this.base = { ...this.R.mood }; this.az = S.skyAz ?? this.base.az;
    this.hdri = envFor(S.mood, S.over); this.moon = S.moon || null;
    this.u.uXd.value.copy(dirOf(S.omen?.[0] ?? 32, this.az + (S.omen?.[1] ?? 0)));
    if (S.L.sky) this.set(S.L.sky, true); else if (this.moon || S.suns) this.set('', true);
  }
  moodFor(name) {
    const K = SKIES[name]; if (!K) return this.base;
    const own = this.S.skies?.[name] || {}, M = { ...MOODS[K.mood], ...K.over, ...(this.S.air ? AIR[name] || { air: 1, phys: 0.3, airK: 0.3 } : null), ...own, name: K.mood, hdri: this.hdri, envAz: this.base.az, deckAz: this.az };
    M.az = this.az + (K.b[0] && !K.move ? K.b[0][1] : 0);
    // the light on the land may stand off to one side of the visible sun
    if (own.lightAz !== undefined) { M.airAz = M.az; M.az = this.az + own.lightAz; }
    if (this.S.skyOver) Object.assign(M, this.S.skyOver);
    M.disc = 0; return M;
  }
  set(name, now) {
    if (!this.base || (name === this.name && !now)) return;
    this.name = name; this.K = SKIES[name] || { b: this.S.suns || [] }; this.t = 0;
    this.from = this.R.mood; this.to = this.moodFor(name); this.blend = now ? 1 : 0;
    this.x0 = this.x; this.want = this.K.x || 0;
    if (this.want !== this.x) { if (now || !this.x) { this.x = this.want; this.xs = now ? 1 : 0; this.xt = now ? 20 : 0; } else if (this.want) { this.x = this.want; this.xs = 0.4; this.xt = 0; } }
    if (now) { this.place(1e3); this.R.light(this.to); this.R.capture(); }
  }
  target(i) {
    const K = this.K, t = this.t;
    const s = i === 3 ? K.moon || this.moon : K.b[i]; if (!s) return null;
    let [el, az, r, c, k = 0] = s;
    if (i < 3) switch (K.move) {
      case 'dance': { const a = t * 0.5 + i * 2.1; el += Math.sin(a * 1.3 + i) * 5; az += Math.cos(a + i * 0.7) * 8; break; }
      case 'skim': { const u = (t * 0.06) % 1; az += (u - 0.5) * 50; el = Math.sin(u * Math.PI) * 11 - 1; break; }
      case 'fan': { const a = t * 0.35 + i * 2.094; el += Math.sin(a) * 11; az += Math.cos(a) * 13; break; }
      case 'stack': el += Math.sin(t * 0.5 + i) * 0.4; break;
    }
    if (this.steer && (i === 0 || K.move === 'dance')) { const d = this.steer; el += Math.asin(clamp(d.y, -1, 1)) * 57.3 - s[0]; az += Math.atan2(d.x, d.z) * 57.3 - this.az - s[1]; }
    return { el, az: this.az + az, r, c, k };
  }
  place(dt) {
    for (let i = 0; i < 4; i++) {
      const b = this.b[i], g = this.target(i), k = 2.2 / T.skyBlendS * 1.5;
      if (g) {
        if (b.r < 0.02 || dt > 100) { b.el = dt > 100 ? g.el : Math.min(g.el, -g.r - 2); b.az = g.az; b.c.set(g.c); if (g.k >= 2 || dt > 100) b.el = g.el; b.r = dt > 100 ? g.r : g.r * 0.3; }
        b.k = g.k;
        const f = this.steer && (i === 0 || this.K.move === 'dance') ? 1e3 : k * (this.K.move && this.t > 3 ? 4 : 1);
        b.el = damp(b.el, g.el, f, dt); b.az = damp(b.az, g.az, f, dt); b.r = damp(b.r, g.r, k, dt); b.c.lerp(_c.set(g.c), 1 - Math.exp(-k * dt));
      } else if (b.r > 0) { if (dt > 100) b.r = 0; else { b.el = damp(b.el, -b.r - 8, k, dt); b.r = damp(b.r, 0, k * 0.8, dt); if (b.r < 0.03) b.r = 0; } }
      const v = dirOf(b.el, b.az); this.u.uB.value[i].set(v.x, v.y, v.z, rad(b.r));
      this.u.uBc.value[i].set(b.c.r, b.c.g, b.c.b, b.k);
    }
    this.u.uX.value.set(this.x, this.xs, this.pulse + this.kick, this.xt);
  }
  // Where the principal sun stands.
  sunDir(out) { const b = this.b[0]; return dirOf(b.el, b.az, out); }
  update(dt, g, flash = 1) {
    if (!this.base || !this.K) return;
    this.t += dt; this.xt += dt; this.kick = damp(this.kick, 0, 4, dt);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / T.skyBlendS);
      const u = this.blend * this.blend * (3 - 2 * this.blend);
      this.R.light(this.blend < 1 ? mix(this.from, this.to, u) : this.to);
      if (this.blend >= 1) this.R.capture();
    }
    this.xs = this.want ? Math.min(1, this.xs + dt / 1.5) : Math.max(0, this.xs - dt / 1.2);
    if (!this.want && this.xs <= 0) this.x = 0;
    let p = 0.6;
    if (this.K.flicker) { const B = g?.beat; const on = B?.k === 'morse' ? B.lit : Math.sin(this.t * 7) + Math.sin(this.t * 3.1) > 0.4; p = on ? 1.1 : lerp(0.6, 0.15, 0.4 + 0.6 * flash); }
    this.pulse = damp(this.pulse, p, 25, dt);
    this.place(dt);
    if (this.x === 1 && this.R.hemi) this.R.hemi.intensity = this.R.mood.amb * (0.6 + this.pulse * 0.7);
  }
}
