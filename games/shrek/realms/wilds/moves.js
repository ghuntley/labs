// Set-piece interactions of the wilds. Each has an autopilot and always comes to an end.
import * as S from '../swamp/kit/index.js';
import { heaveK } from '../../fx/span.js';
import { pin, rig, unpin } from './lens.js';
const { clamp, mix, follow, toy, award, tick, ease, fit, slim } = S;

export const MOVES = {
  // edging across the bridge
  edgeMps: 2.6, edgeLeadM: 3.2, edgeMaxLeadM: 6, edgeFollowMps: 2.4, edgeCreepSec: 24,
  // bouncing
  bouncePeriodSec: 1.15, bounceWindow: 0.24, bounceCount: 7, bounceDipM: 0.9, bounceFlingM: 2.6, bounceReachM: 9, bounceGapM: 3.4, bounceAutoSec: 20,
};

// The deck of the rope bridge, displaced the same way fx draws it.
export function deck(g, B) {
  const D = { u: 0.5, y: 0, x: 0, roll: 0, w: MOVES.bounceReachM };
  const len = B.len;
  D.set = (u, y, x = 0, roll = 0) => { Object.assign(D, { u, y, x, roll }); S.bridge(g, 'heave', u, { y, x, roll, w: D.w }); };
  D.k = u => heaveK(u, D.u, D.w / len);
  // fx's sideways axis points along -X on a bridge that runs north.
  D.at = (u, x = 0) => { const p = B(u, x), k = D.k(u); return [p[0] - D.x * k, p[1] + D.y * k, p[2]]; };
  D.rest = () => D.set(D.u, 0);
  return D;
}

// Edge out along the bridge with a frightened companion. Forward walks on; when the companion freezes, beckon.
export async function edgeAcross(g, B, d, u0, u1, o = {}) {
  const s = g.player, L = (u1 - u0) * B.len, M = u => u0 + u / B.len, D = deck(g, B);
  const k = fit(g, o, L / MOVES.edgeMps * 1.4), v = MOVES.edgeMps / k;
  const stops = (o.stops || [0.35, 0.7]).map(f => f * L);
  pin(s, [...B(M(MOVES.edgeLeadM)), Math.PI]); pin(d, [...B(u0), Math.PI], 'sneak');
  let shot = 0;
  const cams = o.cams || [
    (a, b) => ({ pos: [5.5, a[1] + 3.2, a[2] - 3.5], look: [0, (a[1] + b[1]) / 2 + 1, (a[2] + b[2]) / 2], fov: 46 }),
    (a, b) => ({ pos: [1.6, a[1] + 1.5, a[2] - 4.2], look: [0, a[1] + 1.3, a[2] + 1.5], fov: 42 }),
    (a, b) => ({ pos: [-5.2, b[1] + 1.4, (a[2] + b[2]) / 2 - 2.4], look: [0, (a[1] + b[1]) / 2 + 1.1, (a[2] + b[2]) / 2], fov: 46 }),
  ];
  let last = 0;
  const r = await S.staged(g, () => rig(g, () => { const c = cams[shot % cams.length](s.pos, d.pos); c.cut = shot !== last; last = shot; return c; }, { safe: false, blend: 0 }), () => toy(g, 'creep', { ...o, body: false }, {
    buttons: ['use'], labels: { use: 'Walk on' }, text: 'Hold {use} to edge across. Keep Donkey close.',
    state: { a: MOVES.edgeLeadM, b: 0, frozen: false, n: 0, ph: 0, amp: 0.1 },
    update(st, dt, g, i) {
      const go = i.held.use || i.y > 0.3 || st.t > MOVES.edgeCreepSec;
      let va = 0, vb = 0;
      if (st.frozen) {
        st.wait += dt;
        if ((i.take('use') || i.take('jump') || st.wait > 6) && st.wait > 0.4) {
          st.frozen = false; st.n++; s.play('beckon'); g.sound('ui_ok'); g.score(25); d.pose('sneak'); d.emote('worried');
          st.text = o.text; g.ui.labels = { use: 'Walk on' }; o.onGo?.(g, st.n); shot++;
        }
      } else {
        i.take('use');
        if (go && st.a - st.b < MOVES.edgeMaxLeadM && st.a < L + MOVES.edgeLeadM) va = v;
        if (st.a - st.b > MOVES.edgeLeadM * 0.8) vb = MOVES.edgeFollowMps / k * (st.a - st.b > 4.5 ? 1.3 : 1);
        if (st.n < stops.length && st.b >= stops[st.n]) {
          st.frozen = true; st.wait = 0; st.amp = 0.5; vb = 0; d.pose('shiver'); d.emote('fear'); g.sound('creak'); g.sound('wood_crack', { vol: 0.5 });
          st.text = o.callText || 'Donkey froze! Press {use} to encourage him'; g.ui.labels = { use: 'Encourage' }; o.onStop?.(g, st.n); shot++;
        }
      }
      st.a += va * dt; st.b = Math.min(L, st.b + vb * dt); st.p = st.b / L;
      st.ph += dt * 5; st.amp = follow(st.amp, va || vb ? 0.12 : 0.05, 2, dt);
      if ((va || vb) && tick(st, 'c', 1.3)) g.sound('creak', { vol: 0.35, rate: 0.9 + g.rand() * 0.3 });
      D.set(M((st.a + st.b) / 2), -0.15 + Math.sin(st.ph) * st.amp * 0.4, Math.sin(st.ph * 0.6) * st.amp, Math.sin(st.ph * 0.6) * st.amp * 0.2);
      s.pos = D.at(M(st.a), 0.15); d.pos = D.at(M(st.b), -0.1);
      s.speed = follow(s.speed, va, 10, dt); d.speed = follow(d.speed, vb, 10, dt);
      const face = st.frozen || (!va && st.a - st.b > 4.5) ? 0.5 : Math.PI;
      s.yaw = S.angle(s.yaw + clamp(S.angle(face - s.yaw), -6 * dt, 6 * dt));
      s.look(st.frozen ? d : null);
      if (st.b >= L - 0.01) { g.sound('prompt_hit'); return award(g, 1 - Math.max(0, st.t - 20) / 20); }
    },
    bot(st, i) { if (st.frozen) { i.release('use'); if (st.wait > 0.8 && tick(st, 'bt', 0.5)) i.tap('use'); } else i.press('use'); },
    draw: (c, w, h, st, g) => slim(c, w, h, st, g, { label: o.label || 'Across' }),
  }));
  D.rest(); s.look(null); unpin(s, [...B(M(L + MOVES.edgeLeadM), 0.15), Math.PI]); unpin(d, [...B(u1), Math.PI]);
  return r;
}

// Bounce the bridge in rhythm. Every good bounce flings the companion further along.
export async function flingAcross(g, B, d, u0, u1, o = {}) {
  const s = g.player, D = deck(g, B), per = MOVES.bouncePeriodSec, win = MOVES.bounceWindow / ease(g);
  const n = Math.round(MOVES.bounceCount * fit(g, o, MOVES.bounceCount * per * 1.3)), L = (u1 - u0) * B.len, M = m => u0 + m / B.len;
  const gap = MOVES.bounceGapM;
  pin(s, [...B(u0), Math.PI]); pin(d, [...B(M(gap)), 0], 'struggle');
  const cams = [
    (a, b) => ({ pos: [8.5, a[1] + 2.5, (a[2] + b[2]) / 2 + 1], look: [0, a[1] + 1.8, (a[2] + b[2]) / 2], fov: 48 }),
    (a, b) => ({ pos: [3.4, b[1] + 1.5, b[2] + 1.6], look: [0, b[1] + 1.7, b[2] + 0.4], fov: 52 }),
    (a, b) => ({ pos: [-2.4, a[1] + 1.6, a[2] - 4.6], look: [0, a[1] + 1.7, a[2] - 0.8], fov: 46 }),
    (a, b) => ({ pos: [4.5, a[1] + 6, a[2] + 6], look: [0, a[1] + 1, (a[2] + b[2]) / 2], fov: 50 }),
  ];
  let shot = 0, last = 0, base = null;
  const r = await S.staged(g, () => rig(g, () => { const [a, b] = base || [s.pos, d.pos]; const c = cams[b[2] < B.z1 + 14 ? 0 : shot % cams.length](a, b); const k = b[2] < B.z1 + 14 ? -1 : shot; c.cut = k !== last; last = k; return c; }, { safe: false, blend: 0, rate: 4 }), () => toy(g, 'tug', { ...o, body: false }, {
    buttons: ['use'], labels: { use: 'Bounce' }, text: 'Press {use} as the bridge dips to bounce Donkey along',
    state: { ph: 0.3, hits: 0, hit: -1, amp: 0.35, a: 0, b: gap, fly: null, ga: 0 },
    update(st, dt, g, i) {
      st.ph += dt / per; const f = st.ph % 1, cyc = Math.round(st.ph), off = Math.abs(st.ph - cyc);
      const auto = st.t > MOVES.bounceAutoSec && off < 0.03;
      if ((i.take('use') || i.take('jump') || auto) && st.hit !== cyc && st.hits < n) {
        if (off < win + Math.min(0.15, st.misses * 0.04) || auto) {
          st.hit = cyc; st.hits++; st.p = st.hits / n; st.amp = 1;
          const to = gap + (L - gap) * st.p;
          st.fly = { from: st.b, to, t: -0.12, dur: per * 0.85, h: MOVES.bounceFlingM * (0.8 + 0.4 * g.rand()), spin: g.rand() < 0.5 ? -1 : 1 };
          st.ga = Math.max(0, to - gap - 0.5);
          g.sound('boing', { rate: 0.7 + st.p * 0.5 }); g.sound('creak', { vol: 0.7 }); g.shake(0.2);
          s.play('jump', { dur: per * 0.8 }); d.play(st.hits % 2 ? 'rear' : 'buck', { dur: per * 0.8 });
          if (st.hits % 2 === 0) shot++;
          if (st.p > 0.4) g.fx('splinters', { pos: s.pos, scale: 0.5 });
          o.onBounce?.(g, st);
        } else { st.misses++; g.sound('prompt_miss', { vol: 0.4 }); }
      }
      st.amp = follow(st.amp, 0.35, 1.2, dt);
      const wave = -Math.cos(f * Math.PI * 2);           // -1 at the bottom of the dip
      st.m = (1 - wave) / 2;
      const prev = st.a; st.a = follow(st.a, st.ga, 2.5, dt);
      D.set(M(st.a + 1), wave * MOVES.bounceDipM * st.amp, Math.sin(st.ph * 3.1) * 0.3 * st.amp, Math.sin(st.ph * 3.1) * 0.12 * st.amp);
      s.pos = D.at(M(st.a)); s.pos[1] += Math.max(0, wave) * 0.5 * st.amp; s.speed = (st.a - prev) / Math.max(dt, 1e-3);
      let up = Math.max(0, -Math.cos((f - 0.15) * Math.PI * 2)) * 0.4 * st.amp;
      if (st.fly) {
        const F = st.fly; F.t += dt; const u = clamp(F.t / F.dur);
        st.b = mix(F.from, F.to, u); up = F.h * 4 * u * (1 - u); d.roll = Math.sin(u * Math.PI) * 0.7 * F.spin; d.pitch = -Math.sin(u * Math.PI * 2) * 0.4;
        if (u >= 1) { st.fly = null; d.roll = d.pitch = 0; g.sound('thud', { vol: 0.6 }); g.sound('wood_crack', { vol: 0.3 }); }
      }
      d.pos = D.at(M(st.b)); d.pos[1] += up;
      base = [B(M(st.a)), B(M(st.b))];
      if (st.hits >= n && !st.fly && (!o.hold || !o.hold(g) || (st.held = (st.held || 0) + dt) > 4)) { g.sound('prompt_hit'); return award(g, 1 - st.misses * 0.1); }
    },
    bot(st, i) { if (Math.abs(st.ph - Math.round(st.ph)) < 0.05 && st.ph > 0.5 && st.hit !== Math.round(st.ph)) i.tap('use'); },
    draw: (c, w, h, st, g) => { const H = slim(c, w, h, st, g, { label: o.label || 'Across' }); H.bar('bottom', '', clamp(st.m || 0), { lo: (1 + Math.cos(win * Math.PI * 2)) / 2, hi: 1 }); },
  }));
  D.rest(); unpin(s, [...B(M(Math.max(0, L - gap))), Math.PI]); unpin(d, [...B(u1), 0]);
  return r;
}
