// Effects. `play` answers g.fx(); `sync` keeps g.emitters alive.
import * as THREE from '../gfx/three.js';
import { FX } from './particles.js';
import { beamMaterial, domeMaterial } from '../gfx/build.js';

const V3 = p => new THREE.Vector3(p.x, p.y, p.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GREEN = 0x40ff60, GOLD = 0xffc040;
const BURST = { sparks: [0xffc080, 14, 5], impact: [0xff8040, 10, 4], clang: [0xffe0a0, 16, 6], glitter: [GOLD, 30, 2.5], stars: [0xffe060, 8, 1.5], bonk: [0xffe060, 10, 3], hearts: [0xff4080, 10, 1.5], notes: [0x80c0ff, 8, 1.2],
  cash: [0x60c060, 24, 3], glass: [0xc0e0ff, 20, 4], flash: [0xffffff, 6, 2], fizzle: [0x80ff80, 10, 1.5], appear: [GOLD, 40, 3], beamIn: [0x80c0ff, 50, 2], beamOut: [0x80c0ff, 50, 2], sweat: [0x80c0ff, 6, 1.5], tears: [0x80c0ff, 8, 1], zzz: [0xc0c0ff, 4, 0.6], alarm: [0xff2010, 8, 2], muzzle: [0xffa060, 6, 3], warpIn: [0xa0c0ff, 40, 12], warpOut: [0xa0c0ff, 40, 12] };
const PUFF = { smoke: 0x302c2a, dust: 0x8a7a68, steam: 0xd0d0d0, puff: 0xc0c0c0, poof: 0xe0e0e0, sand: 0xc8a070, snow: 0xffffff, foam: 0xffffff, splat: 0xa01030, splash: 0x90b0c0, spit: 0x6a4a30, debris: 0x605850, papers: 0xf0f0e8, feathers: 0xffffff, crumbs: 0xc09050, oil: 0x101010, stink: 0x80a040, scorch: 0x201c1a };
const EMIT = { fire: ['fire'], candle: ['fire'], flamer: ['fire'], engine: ['fire'], thrust: ['fire'], engineBlue: ['fire', 0x4090ff], smoke: ['smoke'], steam: ['smoke', 0xc0c0c0], stink: ['mist', 0x80a040], sandBlow: ['mist', 0xc8a070],
  embers: ['embers'], sparks: ['embers', 0xffd080], glitter: ['sparkle', GOLD], aura: ['sparkle', GOLD], holo: ['sparkle', 0x60c0ff], electric: ['sparkle', 0x80c0ff], flies: ['embers', 0x202020], fountain: ['sparkle', 0x80c0ff], drip: ['sparkle', 0xa01030] };
const WEATHER = { rain: 'rain', snowfall: 'snow', motes: 'motes', petals: 'petals', confettiFall: 'petals' };
const BEAM = { tractor: 0x60ff90, schwartz: GREEN, schwartzGold: GOLD, vortex: 0xa0c0ff, blow: 0xc0e0ff, searchlight: 0xfff0d0, spot: 0xfff0d0 };

export class Effects {
  constructor(V) { this.V = V; this.fx = new FX(V.R); this.live = new Map(); this.root = this.fx.root; }
  async load() {}
  clear() { for (const e of this.live.values()) this.drop(e); this.live.clear(); this.fx.clear(); }
  setQuality() { this.fx.k = this.V.R.q.fx; }

  // e: { name, p, to, on, dir, scale, color, dur, o }
  play(e) {
    const F = this.fx, p = V3(e.p), s = e.scale || 1, c = e.color;
    if (e.name === 'explode') return F.explode(p, s, c);
    if (e.name === 'bigExplode') { F.explode(p, s * 3, c); return F.wave(p, c ?? 0xffa060, 30 * s, 1); }
    if (e.name === 'shockwave') return F.wave(p, c ?? 0xffffff, 8 * s, 0.6, 3, true);
    if (e.name === 'laser' || e.name === 'zap' || e.name === 'zapGold') {
      const col = c ?? (e.name === 'laser' ? 0xff3020 : e.name === 'zap' ? GREEN : GOLD), q = e.to ? V3(e.to) : p.clone().add(new THREE.Vector3(0, 0, 5));
      if (e.name === 'laser') F.beam(p, q, col, 0.03 * s, e.dur || 0.12); else F.bolt(p, q, col, 0.05 * s, e.dur || 0.4);
      F.burst(q, { color: col, n: 10, size: 0.06 * s, speed: 4 * s }); return;
    }
    if (e.name === 'confetti') { for (const k of [0xff4060, 0xffd040, 0x40c0ff, 0x60ff80]) F.burst(p, { n: 10, color: k, i: 2, speed: 4 * s, life: 1.4, grav: 4, up: 1, size: 0.05 * s }); return; }
    if (PUFF[e.name] !== undefined) return F.puff(p, { color: c ?? PUFF[e.name], size: 0.6 * s, speed: 1.5 * s, n: 7 });
    const [col, n, sp] = BURST[e.name] || [0xffffff, 10, 3];
    F.burst(p, { n, color: c ?? col, speed: sp * s, size: 0.06 * s, life: 0.7, grav: 3 * s }); F.glowAt(p, c ?? col, 0.8 * s, 0.2);
  }

  make(e) {
    const L = { e, acc: 0 }, s = e.scale;
    if (EMIT[e.name]) { const [kind, col] = EMIT[e.name]; L.em = { kind, x: e.x, y: e.y, z: e.z, s: e.name === 'candle' ? s * 0.15 : s, color: e.color ?? col, acc: 0 }; this.fx.emitters.push(L.em); }
    else if (WEATHER[e.name]) this.fx.setWeather(WEATHER[e.name], { color: e.color });
    else if (BEAM[e.name] !== undefined) { L.o = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, (e.name.startsWith('schwartz') ? 0.2 : 1.5) * s, 1, 16, 1, true).translate(0, -0.5, 0), beamMaterial(e.color ?? BEAM[e.name], 1.2)); this.root.add(L.o); }
    else if (e.name === 'shield') { L.o = new THREE.Mesh(new THREE.SphereGeometry(1.2 * s, 32, 16), domeMaterial(e.color ?? 0x60c0ff, 1)); this.root.add(L.o); }
    return L;
  }
  drop(L) {
    if (L.em) this.fx.emitters = this.fx.emitters.filter(q => q !== L.em);
    if (L.o) { this.root.remove(L.o); L.o.geometry.dispose(); L.o.material.dispose(); }
    if (WEATHER[L.e.name]) this.fx.setWeather(null);
  }
  // Called every frame with the game.
  update(dt, g) {
    if (g) {
      for (const [id, L] of this.live) if (!g.emitters.has(id)) { this.drop(L); this.live.delete(id); }
      for (const [id, e] of g.emitters) {
        let L = this.live.get(id); if (!L) this.live.set(id, L = this.make(e));
        const s = e.scale;
        if (L.em) { L.em.x = e.x; L.em.y = e.y; L.em.z = e.z; }
        else if (L.o) {
          L.o.position.set(e.x, e.y, e.z);
          if (e.name !== 'shield') { const to = e.to ? V3(g.cam.P(e.to)) : new THREE.Vector3(e.x, e.y - 6 * s, e.z), d = to.sub(L.o.position), len = d.length() || 1; L.o.scale.set(1, len, 1); L.o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); }
        } else if (!WEATHER[e.name]) {
          L.acc += dt * 20 * this.fx.k;
          while (L.acc > 1) { L.acc--; const cam = this.V.R.cam.position;
            if (e.name === 'warp' || e.name === 'plaid' || e.name === 'speed') { const a = Math.random() * 6.28, r = 8 + Math.random() * 20; this.fx.emit(cam.x + Math.cos(a) * r, cam.y + Math.sin(a) * r, cam.z + 60, { vz: -160, color: e.name === 'plaid' ? [0xff2040, 0x20c060, 0x4060ff, 0xffd040][(Math.random() * 4) | 0] : 0xa0c0ff, i: 4, life: 0.45, s0: 0.4, s1: 0.4 }); }
            else if (e.name === 'alarmLight' || e.name === 'siren') { if (Math.sin(this.V.time * 8) > 0.6) this.fx.glowAt(e, e.color ?? 0xff2010, 1.5 * s, 0.1); }
            else this.fx.emit(e.x + rnd(0.1), e.y, e.z, { color: e.color ?? 0xffc080, i: 3, life: 0.6, s0: 0.3 * s, s1: 0 });
          }
        }
      }
    }
    this.fx.update(dt);
  }
}
