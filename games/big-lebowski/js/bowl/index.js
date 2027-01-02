// Bowling inside a scene. This is the stand-in; the interface below is fixed.
//
//   const r = yield g.bowl({
//     who: 'me',            // who rolls
//     lane: 0,              // lane index in the alley (see lane.js), or origin: {x, y, z, ry} for a lane elsewhere
//     frames: 2,            // frames to play, or
//     rolls: 1,             // single balls at a fresh rack
//     pins: [7, 10],        // leave only these pins standing
//     cpu: 0.8,             // someone else rolls, with this skill 0..1; the player watches
//     force: 'strike' | 'gutter' | n | [leave...],  // a scripted outcome (per roll with a function (i) => ...)
//     ball: '#c04080',      // ball colour
//     goal, target,         // target pinfall for a bonus
//     onRoll(g, { pins, strike, spare, gutter, left, i }),
//     cam: false,           // keep the scene's own camera
//     quick: true,          // shorter presentation
//     back: false,          // leave the bowler at the line afterwards (default: back where they stood)
//     style: 'showboat',    // a flourish in the delivery ('showboat' for Quintana, 'steady', 'sloppy')
//     foul: true,           // the bowler's toe crosses the line
//     slow: true,           // slow-motion delivery
//     scale: 10,            // giant lane (with origin), for dreams
//     bg: true,             // runs in the background without taking control (use with g.spawn and cpu)
//   });
//   r = { rolls: [n...], pins, strikes, spares, gutters, score }
import { LANE, SPOTS, laneX } from './lane.js';
import { turn, quickTotal } from './score.js';
import { clamp } from '../core/world.js';

export const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function* bowl(g, o = {}) {
  const who = g.who(o.who || 'me') || g.me, lane = o.lane || 0;
  const O = o.origin ? g.pos(o.origin) : { x: laneX(lane), y: 0, z: 0, ry: Math.PI };
  // lane space (x right, d down the lane) to world
  const fx = Math.sin(O.ry), fz = Math.cos(O.ry), W = (x, d, y = 0) => ({ x: O.x + fx * d - fz * x, y: O.y + y, z: O.z + fz * d + fx * x, ry: O.ry });
  const single = o.rolls || (o.frames ? 0 : 1), count = o.frames || 0;
  const res = { rolls: [], pins: 0, strikes: 0, spares: 0, gutters: 0, score: 0 };
  const cpu = (o.cpu !== undefined && o.cpu !== false) || !!o.bg;
  const was = { x: who.x, y: who.y, z: who.z, ry: who.ry }, anim = who.anim;
  let rack = (o.pins || ALL).slice();
  const forced = i => (typeof o.force === 'function' ? o.force(i) : o.force);
  const outcome = (i, aim) => {
    const f = forced(i); let left;
    if (f === 'strike') left = [];
    else if (f === 'gutter') left = rack.slice();
    else if (Array.isArray(f)) left = rack.filter(p => f.includes(p));
    else {
      let n = typeof f === 'number' ? f : Math.round(rack.length * clamp(aim, 0, 1));
      n = clamp(n, 0, rack.length); left = rack.slice(n);
    }
    return left;
  };
  const record = (left, i) => {
    const n = rack.length - left.length, full = rack.length === 10;
    const r = { pins: n, strike: full && n === 10, spare: !full && !left.length && !single, gutter: n === 0, left, i };
    res.rolls.push(n); res.pins += n; if (r.strike) res.strikes++; if (r.spare) res.spares++; if (r.gutter) res.gutters++;
    const t = single ? null : turn(res.rolls, count);
    rack = single || t.standing === 10 ? (o.pins || ALL).slice() : left;
    res.score = single ? res.pins : quickTotal(res.rolls, count);
    return r;
  };
  const more = i => (single ? i < single : !turn(res.rolls, count).done);
  if (g.ff) { for (let i = 0; more(i); i++) record(outcome(i, cpu ? (o.cpu ?? 0.8) : 0.8), i); return res; }

  const key = `bowl${lane}`, S = (g.state.lanes ||= {});
  const st = S[key] = { O, lane, ball: { x: 0, d: -0.5, on: false, color: o.ball || '#5a2a8a' }, pins: SPOTS.map(([x, d], k) => ({ n: k + 1, x, d, down: 0, on: true })) };
  const setRack = () => st.pins.forEach(p => { p.on = rack.includes(p.n); p.down = 0; });
  const cam = o.cam === false ? null : () => { const d = st.ball.on ? clamp(st.ball.d - 4, -5, 13) : -5.5; const a = W(0.3, d, st.ball.on ? 0.9 : 1.7), b = W(0, Math.max(d + 8, 6), 0.2); return { pos: [a.x, a.y, a.z], at: [b.x, b.y, b.z], fov: 50 }; };
  let i = 0, phase = 'aim', aim = 0, dir = 1, t = 0, left = [];
  const def = {
    kind: 'bowl', o, mode: cpu ? 'none' : 'tap', buttons: cpu ? {} : { act: 'Roll' }, goal: o.goal || (cpu ? '' : 'Roll'), cam, points: cpu ? 0 : undefined,
    start() { who.ride = null; who.place(W(0.2, -3), 'idle'); setRack(); },
    update(dt, inp) {
      t += dt;
      if (phase === 'aim') {
        aim += dir * dt * 1.3 / g.ease; if (Math.abs(aim) > 1) { aim = clamp(aim, -1, 1); dir = -dir; }
        if (!cpu) g.hud.track = { kind: 'zone', label: 'Roll', pos: aim / 2 + 0.5, lo: 0.4, hi: 0.6, sweet: 0.5 };
        g.hud.count = single ? '' : `Frame ${Math.min(count, turn(res.rolls, count).frame + 1)} · ${res.score}`;
        if (cpu ? t > 0.8 : inp.press && t > 0.3) {
          const q = cpu ? (o.cpu ?? 0.8) * (0.7 + g.rand() * 0.5) : 1.15 - Math.abs(aim) * 1.3;
          left = outcome(i, q); phase = 'roll'; t = 0; g.hud.track = null; who.act('bowl', 1.6); g.sfx('bowlrelease');
          Object.assign(st.ball, { x: 0, d: 0, on: true });
        }
      } else if (phase === 'roll') {
        st.ball.d = t * 9; g.loop('roll', 0.6);
        if (st.ball.d >= LANE.length) {
          g.loop('roll', 0); phase = 'settle'; t = 0; st.ball.on = false;
          for (const p of st.pins) if (p.on && !left.includes(p.n)) p.down = 0.01;
          const r = record(left, i++); if (r.pins) g.sfx(r.pins > 6 ? 'strike' : 'pins', 0.5 + r.pins / 20);
          if (!cpu) g.judge(r.strike || r.spare ? 2 : r.pins >= 6 ? 1 : 0, r.strike ? 'Strike!' : r.spare ? 'Spare!' : r.gutter ? 'Gutter' : `${r.pins} down`);
          const c = o.onRoll?.(g, r); if (c?.next) g.spawn(c);
        }
      } else {
        for (const p of st.pins) if (p.down) p.down = Math.min(1, p.down + dt * 4);
        if (t > (o.quick ? 0.6 : 1.3)) { if (!more(i)) return res; phase = 'aim'; t = 0; setRack(); }
      }
    },
    auto: () => ({ press: phase === 'aim' && t > 0.5 && Math.abs(aim) < 0.08 }),
    end() { delete S[key]; if (o.back !== false) who.place(was, anim); },
  };
  if (o.bg) {
    const hud = g.hud; def.start(); let r;
    while (r === undefined && !g.ff) { yield; const keep = { ...hud }; r = def.update(g.dt, {}); Object.assign(hud, keep); }
    def.end(); return res;
  }
  yield g.play(def);
  if (o.target && res.pins >= o.target) g.award(100);
  return res;
}
