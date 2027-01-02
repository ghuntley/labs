// Framing for conversations: who to look at and from where.
import { Ground } from './collide.js';
import { BOTS } from './gfx/manifest.js';
import { canTurn } from './sim.js';
import { T } from './tuning.js';
import { clamp, damp, lerp, wrapA } from './util.js';

const gap2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const yawOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

// Fraction of the segment a->b that stays clear of large bodies.
export function bodyClear(g, a, b, skip) {
  let best = 1;
  for (const o of g.actors.values()) {
    if (o.hidden || o === skip || o === g.p.ride || !(o.K.big || o.r >= 0.9) || o.K.body === 'hatch') continue;
    if (skip && (skip.on === o.id || o.on === skip.id)) continue;
    const B = BOTS[o.K.body]; if (!B) continue;
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), y = o.y + o.lift;
    const L = q => { const dx = q[0] - o.x, dz = q[2] - o.z; return [dx * c - dz * s, q[1] - y, dx * s + dz * c]; };
    const A = L(a), E = L(b); let t0 = 0, t1 = best, hit = true;
    for (let i = 0; i < 3; i++) {
      const lo = B.lo[i] - 0.2, hi = B.hi[i] + 0.2, d = E[i] - A[i];
      if (Math.abs(d) < 1e-6) { if (A[i] < lo || A[i] > hi) { hit = false; break; } continue; }
      let u = (lo - A[i]) / d, v = (hi - A[i]) / d; if (u > v) [u, v] = [v, u];
      if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) { hit = false; break; }
    }
    if (hit && t0 > 0) best = t0;
  }
  return best;
}

// Sight line that ignores whatever the subject is sitting in, such as a bed.
function sight(G, a, b, r, all, own) {
  if (!own?.length) return G.clear(a[0], a[1], a[2], b[0], b[1], b[2], r, all);
  for (const o of own) o.on = false;
  const k = G.clear(a[0], a[1], a[2], b[0], b[1], b[2], r, all);
  for (const o of own) o.on = true;
  return k;
}
const enclosing = (G, a) => G.near(a.x, a.z, 0.3, []).filter(o => Ground.gap(o, a.x, a.z) < 0.25 && (o.x1 - o.x0) * (o.z1 - o.z0) < 40);

// Does furniture stand in the line of sight?
function furnished(G, e, at, own) {
  const chest = [at[0], at[1] - 0.45, at[2]], k = 0.75; // the subject's own seat does not count
  const near = q => q.map((v, i) => lerp(e[i], v, k));
  return sight(G, e, near(at), 0.15, true, own) < 1 || sight(G, e, near(chest), 0.1, true, own) < 1;
}
// Does someone stand right behind the subject, muddling the silhouette?
function crowded(g, e, at, who) {
  const dx = at[0] - e[0], dz = at[2] - e[2], l = Math.hypot(dx, dz) || 1;
  for (const o of g.actors.values()) {
    if (o.hidden || o === who || o.K.big || o.h < 1 || o.inCab && o.on) continue;
    const ox = o.x - at[0], oz = o.z - at[2], along = (ox * dx + oz * dz) / l;
    if (along > -0.3 && along < 4 && Math.abs(ox * dz - oz * dx) / l < o.r + 0.3 + along * 0.12) return true;
  }
  return false;
}
// Is a standing figure between the lens and its subject?
function blocked(g, e, at, ...skip) {
  const dx = at[0] - e[0], dz = at[2] - e[2], l2 = dx * dx + dz * dz || 1;
  for (const o of [g.p, ...g.actors.values()]) {
    if (o.hidden || skip.includes(o) || o.K.big || o.h < 1 || o.inCab && o.on) continue;
    const t = ((o.x - e[0]) * dx + (o.z - e[2]) * dz) / l2; if (t < -0.1 || t > 0.92) continue;
    const k = Math.max(0, t), d = Math.hypot(o.x - e[0] - dx * k, o.z - e[2] - dz * k);
    if (d < o.r + 0.25 && lerp(e[1], at[1], k) < o.y + o.lift + o.h + 0.2) return true;
  }
  return false;
}
// How much of the foreground a bystander fills.
function foreground(g, e, at, who) {
  const dx = at[0] - e[0], dz = at[2] - e[2], l = Math.hypot(dx, dz) || 1;
  let worst = 0;
  for (const o of [g.p, ...g.actors.values()]) {
    if (o.hidden || o === who || o.K.big || o.h < 1 || o.inCab && o.on) continue;
    const ox = o.x - e[0], oz = o.z - e[2], along = (ox * dx + oz * dz) / l;
    if (along < -0.2 || along > l * 0.6) continue;
    const off = Math.abs(ox * dz - oz * dx) / l - o.r;
    if (along < 1.3 && off < 0.5 + along * 0.5) worst = Math.max(worst, 1.5);
    else if (off < along * 0.35) worst = Math.max(worst, 0.6);
  }
  return worst;
}

// Height of a figure as drawn, and the height of its eyes.
function stature(a) {
  const B = BOTS[a.K.body], k = a.look?.h || a.K.look?.h || 1;
  if (B && !a.K.big && !a.K.over) return (B.h ? Math.max(a.h, B.hi[1] * 0.97) : a.h) * k;
  return a.h * k;
}
function eyeLine(a) {
  const H = stature(a), pose = a.pose || a.clip || '';
  if (a.on) return a.y + a.lift + H * 0.86;
  const B = BOTS[a.K.body];
  if (B && !B.h) return a.y + a.lift + H * 0.72;
  if (pose === 'lie' || pose === 'curl' || pose === 'die') return a.y + a.lift + 0.4;
  if (pose === 'sitg') return a.y + a.lift + H * 0.42;
  if (/sit|slouch|kneel|crouch/.test(pose)) return a.y + a.lift + H * 0.66;
  return a.y + a.lift + H * 0.86;
}

const VOICED = new Set(['H', 'DOC', 'CS', 'FARM', 'LIB', 'V', 'GOD', 'BUNK', 'DL', 'RADIO', 'KING', 'SYS', 'SIG', 'NET', 'Q1', 'Q2', 'ALL', 'FAC']);
// Is this exchange worth turning the camera on the valet alone?
function alone(g) {
  const D = g.dlg, s = g.S?.s;
  if (s?.solo !== undefined) return s.solo;
  if (g.alone) return true;
  if (!D) return !!g.ask && (g.ask.sp.actor === g.p || VOICED.has(s?.t === 'ask' ? s.q[s.q.length - 1].who : s?.who));
  if (D.i < (D.skip || 0) || D.line.beat) return false;
  const L = D.list.slice(D.skip || 0).filter(l => !l.cmd);
  // narration that opens an exchange keeps the wider view of the place
  if (D.line.who === 'N' && !D.list.slice(D.skip || 0, D.i).some(l => !l.cmd && l.who !== 'N')) return false;
  if (L.some(l => l.who === 'C')) return true;
  return L.length > 1 && L.some(l => VOICED.has(l.who));
}

export class TalkCam {
  constructor() { this.n = 0; this.reset(); }
  reset() { this.K = null; }
  end() { this.K = null; }

  frame(g, dt, portrait, motion = 1) {
    const p = g.p, D = g.dlg, sp = D?.line?.sp || g.ask?.sp;
    const cue = g.camCue;
    if (cue) return this.cued(g, cue, dt, portrait, motion);
    let o = g.partner && !g.partner.hidden && g.actors.get(g.partner.id) === g.partner ? g.partner : null;
    if (o && gap2(o, p) < 0.5) o = null;
    const src = D || g.ask;
    let K = this.K;
    if (!K) K = this.K = { src, o: null, side: g.si % 2 ? -1 : 1, solo: false };
    if (K.src !== src) { K.src = src; if (!o && !K.o && !alone(g) && !g.ask) { K.solo = false; K.cam = null; K.subj = null; } }
    if (o) K.o = o;
    else if (K.o && (K.o.hidden || g.actors.get(K.o.id) !== K.o)) { K.o = null; K.cam = null; K.subj = null; }
    if (g.alone && K.o) { K.o = null; K.cam = null; K.subj = null; }
    o = K.o;
    if (!o) {
      if (!K.solo) K.solo = alone(g);
      if (!K.solo) return null;
    }
    const focusMe = !o || sp?.actor === p || (D?.line.beat && !sp?.actor && K.subj === 'me');
    const who = focusMe ? p : o, subj = focusMe ? 'me' : o.id;
    const fr = !focusMe && (o.frame || o.K.frame), rise = fr ? (o.st.lift || 0) : 0;
    const moved = K.cam && K.at0 ? Math.hypot(who.x - K.at0[0], who.z - K.at0[1]) : 0;
    const posed = (who.pose || who.clip || '') + (o?.frame?.face ? o.pose : '');
    const walking = this.walking(g, who);
    const stale = K.cam && !K.cam.wide && (moved > 6 || (!walking && (moved > 2.2 || (K.walking && !K.cam.held && K.t > 0.3))) || (K.posed !== posed && /sit|lie|slouch|kneel|curl/.test(posed + K.posed)));
    if (K.subj !== subj || K.mate !== o || K.rise !== rise || stale || (K.cam && portrait !== K.portrait)) {
      K.subj = subj; K.mate = o; K.walking = walking; K.rise = rise; K.posed = posed; K.portrait = portrait; K.t = 0;
      K.at0 = [who.x, who.z]; K.pan = [0, 0, 0]; K.y0 = who.y;
      K.cam = this.choose(g, K, who, o, focusMe, fr, rise, portrait);
    }
    if (!K.cam) return null;
    K.t += dt;
    const C = K.cam;
    // follow a subject on the move
    if (!C.wide && !C.fixed && !C.held) {
      const tx = who.x - K.at0[0], tz = who.z - K.at0[1], ty = who.y - K.y0;
      K.pan[0] = damp(K.pan[0], tx, 5, dt); K.pan[1] = damp(K.pan[1], ty, 4, dt); K.pan[2] = damp(K.pan[2], tz, 5, dt);
    }
    const dolly = 0.6;
    const at = [C.at[0] + K.pan[0], C.at[1] + K.pan[1], C.at[2] + K.pan[2]];
    // a slow push in keeps the picture alive
    const push = (1 - Math.exp(-K.t / 8)) * T.camPushK * motion;
    const eye = [lerp(C.eye[0], C.at[0], push) + K.pan[0] * dolly, lerp(C.eye[1], C.at[1], push), lerp(C.eye[2], C.at[2], push) + K.pan[2] * dolly];
    return { key: C.key, eye, at, fov: C.fov, dof: C.dof, cut: true, who: C.who, subj: [who.x, who.y, who.z] };
  }
  walking(g, a) { const m = a.on ? g.who(a.on) : a; return !!(m?.goal || (m?.path && !(m.mode === 'follow' && gap2(m, g.p) < 6))); }

  cued(g, c, dt, portrait, motion) {
    c.t = (c.t || 0) + dt;
    const a = c.actor && !c.actor.hidden ? c.actor : c, y = a.y + (a.lift || 0);
    if (!c.look) c.look = [a.x, y, a.z];
    c.look[0] = damp(c.look[0], a.x, 4, dt); c.look[1] = damp(c.look[1], y, 4, dt); c.look[2] = damp(c.look[2], a.z, 4, dt);
    const d = c.d * (portrait ? 1.3 : 1) * (1 - (1 - Math.exp(-c.t / 8)) * T.camPushK * 1.5 * motion), ang = c.a + (1 - Math.exp(-c.t / 10)) * 0.12 * motion;
    const [x, yy, z] = c.look;
    const eye = [x + Math.sin(ang) * d, yy + c.h, z + Math.cos(ang) * d];
    eye[1] = Math.max(eye[1], g.G.height(eye[0], eye[2]) + 0.4);
    this.K = null;
    return { key: c, eye, at: [x, yy + c.aim, z], fov: portrait ? Math.max(c.fov, 1.0) : c.fov, cut: true, who: c.actor, subj: [x, yy, z], dof: c.d < 6 ? [d, 3, 6, 0.5] : undefined };
  }

  choose(g, K, who, o, focusMe, fr, rise, portrait) {
    // someone about to arrive is framed where they will stop
    if (o && who === o && o.goal && !o.goal.exit && !o.on && !fr && o.h <= 3.2 && !o.K.hull && gap2(o, o.goal) / o.goal.mps < 3.5 && gap2(o.goal, g.p) > o.r + 1.3) {
      const keep = [o.x, o.y, o.z, o.goal];
      o.x = o.goal.x; o.z = o.goal.z; o.y = g.G.height(o.x, o.z); o.goal = null;
      const c = gap2(o, g.p) > 0.5 ? this.pick(g, K, who, o, focusMe, fr, rise, portrait) : null;
      [o.x, o.y, o.z, o.goal] = keep;
      if (c) { c.held = true; return c; }
    }
    return this.pick(g, K, who, o, focusMe, fr, rise, portrait);
  }
  pick(g, K, who, o, focusMe, fr, rise, portrait) {
    const p = g.p, G = g.G, side = K.side;
    const d = o ? gap2(o, p) : 3, base = o ? yawOf(p, o) : p.yaw, big = o && o.h > 3.2;
    const tries = [], own = enclosing(G, who);
    const add = t => tries.push({ cost: 0, ...t });
    if (o?.frame?.face) { // someone who can only be seen from in front, as in a cupboard
      const low = focusMe ? 0.86 : 0.8, tgt = [who.x, who.y + who.h * low, who.z], F2 = o.frame, a = o.yaw + (focusMe ? F2.back : F2.face);
      add({ s: side, a, d: focusMe ? 2.2 : F2.d, y: tgt[1] + 0.05, at: [tgt[0], tgt[1] - 0.2, tgt[2]], from: tgt, fixed: true });
    } else if (fr) { // a figure raised behind a dais
      const reach = o.st.reach || 0, tgt = [o.x + Math.sin(o.yaw) * reach, o.y + fr.up + rise, o.z + Math.cos(o.yaw) * reach];
      for (const s of [side, -side]) for (const off of [0.3, 0.55]) add({ s, a: base + Math.PI + s * off, d: fr.d + Math.max(0, rise) * 0.6, y: Math.max(p.y + 2.6, tgt[1] - 1.2), at: [tgt[0], tgt[1] - 0.2, tgt[2]], from: tgt, wide: true });
    } else if (big && !focusMe) {
      const y0 = o.y + o.lift, H = o.h;
      const far = d > 5 + H * 1.4;
      for (const s of [side, -side]) for (const k of [1, 0.7, 1.3]) for (const off of [0.35, 0.7, 1.0]) {
        const D = (5 + H * 0.9) * k * (o.K.hull ? 1.3 : 1.15);
        if (far || o.K.hull) { // frame the machine itself
          const aim = o.K.hull ? [o.x + Math.sin(o.yaw) * o.K.hull[2] * 0.5, y0 + H * 0.55, o.z + Math.cos(o.yaw) * o.K.hull[2] * 0.5] : [o.x, y0 + H * 0.55, o.z];
          const front = o.K.hull ? o.yaw + clamp(wrapA(base + Math.PI - o.yaw), -1.1, 1.1) : base + Math.PI;
          add({ s, a: front + s * off, d: D + (o.K.hull ? 1 : H * 0.5), y: y0 + 1.8 + H * 0.15, at: aim, from: [aim[0], aim[1], aim[2]], wide: true, free: true });
        } else add({ s, a: base + Math.PI + s * off, d: D, y: p.y + 1.6 + H * 0.15, at: [lerp(p.x, o.x, 0.75), y0 + H * 0.5, lerp(p.z, o.z, 0.75)], from: [p.x, p.y + 1.5, p.z], wide: true });
      }
    } else {
      const H = stature(who), ey = eyeLine(who), tgt = [who.x, ey, who.z], low = (ey - who.y - who.lift) / H;
      const other = o ? (focusMe ? o : p) : null;
      const toward = other ? yawOf(who, other) : who.yaw;
      // where the face will point once everyone has turned
      const moving = this.walking(g, who);
      const goal = moving && (who.on ? g.who(who.on) : who).goal;
      const face = !other ? who.yaw : who.avert ? toward : goal ? yawOf(who, goal) : canTurn(who) ? toward : who.yaw;
      const off = wrapA(toward - face), long = who.K.hull;
      const bulk = Math.max(0, who.r - 0.45) * 2.2 + Math.max(0, H - 1.85) * 2.5;
      let L = (o ? clamp(d, 2.1, 3.0) : 2.9) + (portrait ? 0.8 : 0.3) + bulk + (long ? 2.5 : 0) + (who.on ? 1.2 : 0);
      if (H < 1.4 && who.r < 0.6) L -= 0.4;
      const drop = (low < 0.5 ? 0.05 : 0.14) * Math.min(1.3, H / 1.8), up = low < 0.35 ? 1 : low < 0.6 ? 0.25 : 0.05;
      const at = [tgt[0], tgt[1] - drop, tgt[2]];
      // anchor between the line of conversation and the way the subject faces
      const anchor = !other || long ? toward : Math.abs(off) < 0.5 ? toward : face + clamp(off, -0.45, 0.45);
      const lean = Math.abs(off) >= 0.5 && other ? Math.sign(off) : 0;
      const sides = lean ? [lean, -lean] : [side, -side];
      const offs = !other ? [[0.75, 1, 0], [1.1, 1, 0.2], [0.45, 1, 0.3], [1.5, 0.95, 0.9]] : [[0.5, 1, 0], [0.8, 0.95, 0.25], [1.15, 0.9, 0.8], [0.3, 0.8, 0.9]];
      sides.forEach((s, i) => {
        for (const [a, k, c] of offs) add({ s, a: anchor + s * a, d: L * k, y: ey + up, at, from: tgt, cost: c + i * (lean ? 0.8 : 0.5), face: long ? null : face });
        if (!long) {
          for (const a of [0.6, 1.1]) add({ s, a: anchor + s * a, d: L * 0.85, y: ey + up + 0.55, at, from: tgt, cost: 1.4 + i * 0.5, face });
          add({ s, a: anchor + s * 0.6, d: Math.max(1.7, L * 0.68), y: ey + up, at, from: tgt, cost: 1.8 + i * 0.5, face });
          add({ s, a: anchor + s * 1.7, d: L * 0.85, y: ey + up, at, from: tgt, cost: 2.2 + i * 0.5, face });
          add({ s, a: anchor + s * 2.4, d: L * 0.85, y: ey + up + 0.2, at, from: tgt, cost: 3 + i * 0.5, face });
        }
      });
      tries.sort((a, b) => a.cost - b.cost);
    }
    let pick = null, best = 1e9;
    for (const t of tries) {
      if (t.cost >= best) break;
      const e = [t.from[0] + Math.sin(t.a) * t.d, t.y, t.from[2] + Math.cos(t.a) * t.d];
      if (t.fixed) { pick = { ...t, e }; break; }
      if (t.free) e[1] = Math.max(e[1], G.height(e[0], e[2]) + 1.2);
      if (sight(G, t.from, e, 0.2, false, own) < 1 || bodyClear(g, t.from, e, t.free || !focusMe ? o : null) < 1) continue;
      if (!t.wide) {
        if (bodyClear(g, e, t.at, who) < 1) continue;
        if (G.clear(e[0], e[1], e[2], e[0] + 0.01, e[1], e[2], 0.1, true) < 1) continue; // never inside a cupboard
        const room = g.roomAt(e[0], e[2]); if (room && e[1] > room.y + room.h - 0.2) continue;
      }
      let r = t.cost + (blocked(g, e, t.at, who, ...(t.wide ? [p] : [])) ? 5 : 0);
      if (!t.wide) {
        if (t.face != null) { const f = Math.abs(wrapA(t.a - t.face)); r += Math.max(0, f - 1.0) * 2.5; }
        if (r >= best) continue;
        r += foreground(g, e, t.at, who) + (crowded(g, e, t.at, who) ? 1 : 0);
        if (r >= best) continue;
        if (furnished(G, e, t.at, own)) r += 2.5;
        if (r < best && G.clear(e[0], e[1], e[2], e[0] + (e[0] - t.at[0]) * 0.12, e[1], e[2] + (e[2] - t.at[2]) * 0.12, 0.2) < 1) r += 0.4; // backed against a wall
      }
      if (r < best) { best = r; pick = { ...t, e }; }
      if (t.wide && !r) break;
    }
    if (!pick) return null;
    K.side = pick.s; this.n++;
    const fd = Math.hypot(pick.e[0] - pick.at[0], pick.e[1] - pick.at[1], pick.e[2] - pick.at[2]);
    const fov = portrait ? 0.95 : pick.wide ? 0.8 : pick.fixed ? 0.72 : o ? 0.64 : 0.7;
    return { key: 't' + this.n, eye: pick.e, at: pick.at, fov, wide: pick.wide,  fixed: pick.fixed, dof: pick.wide ? undefined : [fd, 2.5, 5, 0.5], who };
  }
}
