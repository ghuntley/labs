// Optional: gives a core City its voice. The nearest moving buildings each get a grinding
// loop, the machines underneath swell with city.activity, and moves begin and end with a hit.
import { clamp } from '../core/util.js';
import { T } from './tuning.js';

export function cityVoice(A, city, o = {}) {
  const live = new Map(), seen = new Map();
  const base = o.vol ?? 1;
  let bed = null, lastHit = -9, clock = 0, acc = 0, idle = 0;

  const where = (b, L) => {
    // nearest point on the building's footprint, at a height near the listener
    const x = clamp(L[0], b.x - b.w / 2, b.x + b.w / 2), z = clamp(L[2], b.z - b.d / 2, b.z + b.d / 2);
    return [x, clamp(L[1] + 4, b.y, Math.max(b.y, b.y + b.h)), z];
  };
  const kindOf = b => {
    const g = b.anim?.goal || b.goal || {};
    if ((g.twist !== undefined && Math.abs(g.twist - b.twist) > 0.02) || (g.yaw !== undefined && Math.abs(g.yaw - b.yaw) > 0.02)) return 'twist';
    if (g.morph !== undefined && Math.abs(g.morph - b.morph) > 0.02) return 'morph';
    return 'move';
  };

  return {
    update(dt) {
      clock += dt; acc += dt;
      if (acc < 0.05) return; const step = acc; acc = 0;
      const L = A.listenerPos();
      const back = T.on.context && A.backdrop?.(), gain = back ? base * T.cityBackdropGain : base;
      const act = clamp(city.activity || 0, 0, 1);
      if (o.bed !== false) {
        if (!bed && act > 0.03) { bed = A.loop('city', { vol: 0, power: act, fade: 1.5 }); idle = 0; }
        if (bed) {
          idle = act > 0.02 ? 0 : idle + step;
          if (idle > T.cityIdleSec) { bed.stop(1); bed = null; }
          else bed.set({ vol: gain * Math.min(1, act * 1.6) * T.cityBedGain, power: act, glide: 0.4 });
        }
      }
      const cand = [];
      for (const b of city.list) {
        const m = Math.max(b.moving || 0, (b.strain || 0) * 0.5);
        const was = seen.get(b);
        if (m > T.cityMinMove) {
          const p = where(b, L), d = Math.hypot(p[0] - L[0], p[1] - L[1], p[2] - L[2]);
          if (d < 260) cand.push({ b, m, p, d, w: m / (1 + d / 30) + (live.has(b) ? 0.15 : 0) });
          if (!was && b.moving > T.cityMinMove) {
            const k = kindOf(b), up = b.vel ? b.vel[1] : 0;
            seen.set(b, { k, t: clock });
            if (!back && d < 200 && clock - lastHit > T.cityStartGapSec) {
              lastHit = clock;
              const size = clamp(Math.sqrt((b.w * b.d * Math.max(b.h, 4)) / 5000), 0.5, 1.5);
              A.sfx(k === 'twist' ? 'groan' : k === 'morph' ? 'ripple' : up > 0.3 ? 'rise' : up < -0.3 ? 'sink' : 'grind', { pos: p, vol: gain * 0.7 * Math.min(1.2, size), rate: 1.15 - size * 0.2 });
            }
          }
        } else if (was && m < T.cityMinMove * 0.5) {
          seen.delete(b);
          if (!back && clock - was.t > 1.5 && clock - lastHit > T.cityStartGapSec * 0.6) {
            const p = where(b, L); lastHit = clock; A.sfx('settle', { pos: p, vol: gain * 0.8 });
          }
        }
      }
      cand.sort((a, b) => b.w - a.w);
      const keep = new Set(cand.slice(0, o.voices ?? T.cityVoices).map(c => c.b));
      for (const [b, h] of live) if (!keep.has(b)) { h.stop(0.8); live.delete(b); }
      for (const c of cand) {
        if (!keep.has(c.b)) continue;
        let h = live.get(c.b);
        if (!h) { const k = seen.get(c.b)?.k; h = A.loop(k === 'twist' ? 'strain' : 'grind', { pos: c.p, vol: 0, power: c.m }); live.set(c.b, h); }
        const sp = c.b.vel ? Math.hypot(c.b.vel[0], c.b.vel[1], c.b.vel[2]) : 0;
        h.set({ pos: c.p, vol: gain * clamp(0.25 + c.m, 0, 1), power: clamp(Math.max(c.m * 0.7, sp / T.cityFullSpeed), 0, 1), glide: 0.15 });
      }
    },
    stop(f = 1) { for (const h of live.values()) h.stop(f); live.clear(); seen.clear(); bed?.stop(f); bed = null; },
  };
}
