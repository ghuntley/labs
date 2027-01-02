// Puss scales the shelves of the Potion Room. Movement is on the unrolled inner wall:
// u = metres around (right is +), row = shelf index.
import { clamp, damp, lerp, damp3 } from '../../../core/math.js';
import { T, ease } from './tuning.js';
import { TOWER, CLIMB_R, shelfAt, shelfAngle, rowY } from '../stages/vault.js';
import * as U from './ui.js';

export const SPAN = 7.5; // climbable half width in metres
// Gaps in the shelving: [row, u0, u1]. Uprights let Puss climb between rows everywhere else.
export const GAPS = [[3, -3, 1], [5, 1, 5], [7, -6, -2], [9, -1, 3], [11, 2, 6], [12, -5, -1], [6, -2, 0.5], [10, -7, -4]];
// Wobbly jars that knock Puss down a row if touched: [row, u]
export const JARS = [[2, 2.5], [4, -1.5], [6, 4.6], [8, 0.5], [10, 4.5], [11, -2.5], [4, 5.5], [8, -5]];
// Labelled bottles Puss stops to read: [row, u]
export const STOPS = [[2, -3.5], [6, 3.2], [9, -4.5]];
export const inGap = (row, u) => GAPS.some(([r, a, b]) => r === row && u > a && u < b);

// Climb until Puss reaches target {u, row}. st persists between legs.
export function climb(g, puss, st, target, o = {}) {
  const goal = shelfAt(target.u, rowY(target.row) + 0.3, CLIMB_R + 0.4);
  const put = () => { puss.pos = shelfAt(st.u, st.y, CLIMB_R + 0.3); puss.yaw = shelfAngle(st.u) + (st.face || 0); };
  puss.mode = 'fixed'; puss.halt();
  if (st.y === undefined) st.y = rowY(st.row);
  put();
  let camPos = null;
  g.cam.drive((c, dt) => {
    const back = g.aspect < 1 ? 3.8 : 2.9, want = shelfAt(st.u * 0.95, st.y + 0.8, CLIMB_R - back), look = shelfAt(st.u, st.y + 0.5);
    camPos = camPos && dt ? damp3(camPos, want, 6, dt) : want; c.pos = camPos; c.look = look; c.fov = 55;
  }, { blend: 0.4 });
  return g.minigame({ kind: 'climb', buttons: ['jump'], labels: { jump: 'Leap' },
    state: { text: o.text || 'Climb with {move}. {jump} leaps up.', cool: 0, slip: 0, leap: null, buf: 0 },
    update(s, dt, g, i) {
      if (g.quick && s.t > 0.5) { st.u = target.u; st.row = target.row; st.y = rowY(st.row); put(); return { won: true, score: 1 }; }
      s.cool -= dt; s.slip -= dt; s.buf -= dt;
      if (i.take('jump') || i.take('act')) s.buf = T.bufferSec;
      let moving = 0, vert = 0;
      if (s.leap) {
        const Lp = s.leap; Lp.t += dt / T.leapSec; const u = clamp(Lp.t);
        st.u = lerp(Lp.u0, Lp.u1, u); st.y = lerp(Lp.y0, Lp.y1, u) + Math.sin(u * Math.PI) * 0.5;
        if (u >= 1) { s.leap = null; st.row = Lp.row; st.y = Lp.y1; g.sound('land', { vol: 0.4, rate: 1.3 }); if (Lp.fell) g.fx('dust', { pos: puss.pos, scale: 0.3 }); }
      } else if (s.slip <= 0) {
        const go = (row, du, fell) => { row = clamp(row, 0, TOWER.rows - 1); let u1 = clamp(st.u + du, -SPAN, SPAN); while (inGap(row, u1) && row > 0) row--; s.leap = { t: 0, u0: st.u, u1, y0: st.y, y1: rowY(row), row, fell }; };
        if (Math.abs(i.x) > 0.2) {
          const nu = clamp(st.u + i.x * T.climbMps * dt, -SPAN, SPAN);
          if (!inGap(st.row, nu)) { st.u = nu; moving = Math.sign(i.x); } else if (!s.edge) { s.edge = true; g.hint('A gap! Leap over it with {jump}', 2.5); }
        }
        if (s.buf > 0) {
          s.buf = 0; const dir = Math.abs(i.x) > 0.3 ? Math.sign(i.x) : 0;
          if (dir) go(st.row + (inGap(st.row + 1, clamp(st.u + dir * T.leapM, -SPAN, SPAN)) ? 0 : 1), dir * T.leapM);
          else { let r = st.row + 2; if (inGap(r, st.u)) r = st.row + 1; if (inGap(r, st.u)) r = st.row + 3; go(r, 0); }
          puss.play('leap', { dur: T.leapSec }); g.sound('jump', { vol: 0.5, rate: 1.3 });
        } else if (Math.abs(i.y) > 0.4 && s.cool <= 0) {
          const dir = Math.sign(i.y); let r = st.row + dir;
          if (inGap(r, st.u)) { if (dir > 0) { r += 1; if (!inGap(r, st.u)) { go(r, 0); g.sound('jump', { vol: 0.4, rate: 1.3 }); } } else { while (inGap(r, st.u) && r > 0) r--; go(r, 0); } }
          else if (r >= 0 && r < TOWER.rows) { st.row = r; s.cool = TOWER.row / T.climbUpMps; vert = dir; g.sound('cloth', { vol: 0.25, rate: 1.4 }); }
        }
        for (const [r, u] of JARS) if (r === st.row && Math.abs(u - st.u) < 0.3 && !s.leap && (st.mercy || 0) < g.time) {
          st.mercy = g.time + 1.5; g.sound('glass_clink'); g.sound('meow', { vol: 0.5 }); g.fx('potion_splash', { pos: puss.chest, scale: 0.4 }); g.shake(0.15);
          s.jars = (s.jars || 0) + 1; o.onJar?.(g); go(st.row - 1, st.u < u ? -0.8 : 0.8, true); s.slip = T.slipSec;
        }
      }
      if (!s.leap) { const ty = rowY(st.row); if (Math.abs(ty - st.y) > 0.02) vert = Math.sign(ty - st.y); st.y = damp(st.y, ty, 12, dt); }
      st.face = damp(st.face || 0, moving ? -moving * 1.3 : 0, 10, dt);
      puss.speed = moving ? T.climbMps : 0; puss.pose = vert || s.leap ? 'climb' : 'idle';
      put();
      for (const c of st.coins || []) if (!c.got && !c.p.got && Math.abs(c.u - st.u) < 0.6 && Math.abs(rowY(c.row) - st.y) < 0.5) { c.got = true; c.p.got = true; g.stats.coins++; g.score(10); g.sound('coin', { vol: 0.5 }); }
      if (!s.leap && Math.abs(st.row - target.row) <= (s.t > T.assistAfterSec ? 1 : 0) && Math.abs(st.u - target.u) < T.climbReachM * ease(g)) { g.sound('glass_clink'); g.score(75); return { won: true, score: clamp(1 - (s.jars || 0) * 0.25, 0.3, 1) }; }
    },
    bot(s, i) {
      st.mercy = g.time + 1;
      const du = target.u - st.u, dr = target.row - st.row;
      if (Math.abs(du) > 0.3 && (dr === 0 || inGap(st.row + Math.sign(dr), st.u) || Math.abs(du) > 2)) {
        i.x = clamp(du * 3, -1, 1); if (Math.abs(i.x) < 0.3) i.x = Math.sign(du) * 0.3;
        if (inGap(st.row, st.u + Math.sign(du) * 0.2)) { if (dr) { i.x = 0; i.y = Math.sign(dr); } else i.tap('jump'); }
      } else if (dr) i.y = Math.sign(dr);
      if (s.t > 20) { st.u = target.u; st.row = target.row; st.y = rowY(st.row); s.leap = null; }
    },
    draw(c, w, h, s, g) { U.frame(c, w, h, s, g); U.beacon(c, g, w, h, goal, s.t, o.color || U.GOLD); },
    end() { puss.speed = 0; puss.pose = 'idle'; st.face = 0; put(); } });
}

export function shelfCoins(g, st, list) {
  st.coins = list.map(([row, u]) => { g.coins([shelfAt(u, rowY(row), CLIMB_R - 0.1)], { lift: 0.35 }); return { row, u, p: g.pickups.at(-1), got: false }; });
}
