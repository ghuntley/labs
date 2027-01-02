// Who a shot is about, and how shots are composed.
import * as THREE from '../gfx/three.js';
import { reach } from '../gfx/sight.js';
import { SHOTS, composeSingle, composeOver, composeGroup, chooseShot, distFor, handheld } from '../core/lens.js';
import { clamp, wrap, dist2 } from '../core/world.js';
import { T } from '../core/tuning.js';

const fwd = new THREE.Vector3(), rel = new THREE.Vector3(), ndc = new THREE.Vector3();

// Finds the people a composed shot is about and hands them to the lighting.
export function findSubject(st) {
  const d = st.d, v = st.v, L = v.lighting; if (!L?.on) return;
  const C = d.camState, S = st.shot, cam = v.cam;
  const own = S?.C || C.sub?.() || C;
  let rig = st.fnOut?.rig ?? own?.rig ?? C.rig ?? d.rigState;
  const composed = !!S || !!st.cine || C.mode === 'fn' && (!d.game || d.game.busy || !!d.talk || d.frozen || !!C.sub || rig);
  if (rig === false || !composed && !rig) { L.subject = null; st.subj = null; return; }
  cam.getWorldDirection(fwd);
  const named = rig?.on || S?.cast || own?.on && own.mode === 'frame' && own.on || own?.lens?.who || (S?.who && !S.C ? S.who : null) || (own?.at?.b ? own.at : null);
  let list = named ? (Array.isArray(named) && typeof named[0] === 'number' ? [] : [].concat(named)).map(x => d.who(x)).filter(p => p && !p.hidden && !p.animal && st.figs[p.id]) : [];
  const tan = Math.tan(cam.fov * Math.PI / 360);
  if (!list.length) {
    let best = null, bs = 1e9; const by = d.speaking?.by;
    for (const id in st.figs) {
      const g = st.figs[id]; if (g.a.hidden || g.a.animal || !g.f.root.visible) continue;
      rel.subVectors(g.head, cam.position); const z = rel.dot(fwd); if (z < 0.3) continue;
      const size = 2 * z * tan; if (size > 7) continue;
      ndc.copy(g.head).project(cam); if (Math.abs(ndc.x) > 0.95 || Math.abs(ndc.y) > 1.05) continue;
      const score = Math.hypot(ndc.x, ndc.y * 0.7) + size * 0.25 + (g.a.extra ? 1 : 0) - (g.a === by ? 0.5 : 0);
      if (score < bs) { bs = score; best = g.a; }
    }
    if (best) {
      list = [best]; const h = st.figs[best.id].head, z0 = rel.subVectors(h, cam.position).dot(fwd);
      if (2 * z0 * tan > 1.6) for (const id in st.figs) { // others sharing a wider frame
        const g = st.figs[id]; if (g.a === best || g.a.hidden || g.a.extra || g.a.animal || !g.f.root.visible || g.head.distanceTo(h) > 2.5) continue;
        ndc.copy(g.head).project(cam); if (Math.abs(ndc.x) < 0.9 && ndc.z < 1) list.push(g.a);
      }
    }
  }
  if (!list.length) { L.subject = null; st.subj = null; return; }
  const Q = st.subj ||= { at: new THREE.Vector3(), clear: (a, b) => st.clear(a, b) };
  const lead = list[0], id = `${d.camN}:${st.shotN}:${lead.id}:${st.cine ? 1 : 0}`;
  Q.at.set(0, 0, 0); for (const p of list) Q.at.add(st.figs[p.id].head); Q.at.multiplyScalar(1 / list.length);
  Q.spread = 0; for (const p of list) Q.spread = Math.max(Q.spread, st.figs[p.id].head.distanceTo(Q.at));
  Q.spread = Math.min(Q.spread, 3);
  if (st.cutNow || !L.subject) Q.cut = true;
  if (Q.cut || Q.id === undefined) Q.id = id;
  Q.face = S?.face ?? headYaw(st.figs[lead.id]); Q.rig = rig || null; Q.who = lead;
  L.subject = Q;
}

// ---------------------------------------------------------------- composition
const V = p => new THREE.Vector3(p.x, p.y, p.z), A = new THREE.Vector3(), B = new THREE.Vector3(), box = new THREE.Box3(), UP = new THREE.Vector3(0, 1, 0);
const LYING = /lie|sleep|sprawl|fall|crawl/;
const PARTS = { hands: 'handR', hand: 'handR', feet: 'footR', chest: 'upperChest', waist: 'hips', knees: 'shinR', eyes: 'head', face: 'head' };

// What a camera composed about point `c` has to work with.
function surroundings(st, c, r, keep, ignoreWalls) {
  const w = st.d.w, tris = st.sight(c, Math.min(r + 1, 12)), inside = w.blocked(c.x, c.z, 0.12, 1.3);
  const free = (to) => { const L = c.distanceTo(to); if (!tris.length) return L; const f = reach(tris, c, to); return f < 0.2 && ignoreWalls ? L : f; };
  return {
    aspect: st.v.cam.aspect, indoor: w.indoor, ceil: w.indoor ? Math.max(w.ceil, c.y + 0.6) : 1e9,
    floor: (x, z) => w.height(x, z, c.y),
    room(bear, dist, lift) {
      const dx = Math.sin(bear), dz = Math.cos(bear), far = dist + 0.25;
      let m = far;
      if (!inside) { const q = w.ray(c.x, c.z, dx, dz, far, 1.3); if (q < far) m = q; }
      if (tris.length) { B.set(c.x + dx * far, c.y + lift, c.z + dz * far); const L = c.distanceTo(B), f = free(B); if (f < L - 1e-3) m = Math.min(m, f * far / L); }
      return m >= far ? dist : Math.max(0.35, m - 0.25);
    },
    clear(a, b) { A.copy(a); B.copy(b); const L = A.distanceTo(B); return tris.length ? reach(tris, A, B) / L : 1; },
    crowd(bear, dist) {
      const dx = Math.sin(bear), dz = Math.cos(bear); let pen = 0;
      for (const id in st.figs) {
        const g = st.figs[id]; if (g.a.hidden || keep.includes(g.a)) continue;
        const px = g.head.x - c.x, pz = g.head.z - c.z, t = px * dx + pz * dz, off = Math.abs(px * dz - pz * dx);
        if (t > 0.2 && t < dist + 0.5 && off < 0.35 + 0.3 * Math.max(0, dist - t)) pen -= (off < 0.45 ? 1.2 : 0.6) * (g.a.extra ? 0.6 : 1);
      }
      return -pen;
    },
  };
}
const out = (r, o, more) => ({ ...r, pos: V(r.pos), at: V(r.at), dof: o.dof ?? r.dof, ...more });
// The way a face really points.
function headYaw(g) {
  const b = g?.f.bones?.[5]; if (!b || g.a.animal || b.name !== 'head') return g ? g.a.ry : 0;
  const e = b.matrixWorld.elements; return Math.hypot(e[8], e[10]) < 0.3 ? g.a.ry : Math.atan2(e[8], e[10]);
}
// The way a face points, or will once it has turned to whom it speaks.
function facing(st, who, toward) {
  const g = st.figs[who.id];
  const now = g ? headYaw(g) : who.ry, c = g?.f.cur;
  if (!toward || LYING.test(who.anim) || c?.floor || c?.still || who.b.speed > 0.15) return now;
  const h = g?.head || who, t = wrap(Math.atan2(toward.x - h.x, toward.z - h.z) - who.ry), k = Math.min(1, c?.gaze ?? 1) * 0.85;
  return Math.abs(t) < 2.1 ? now + wrap(who.ry + clamp(t, -1.1, 1.1) - now) * k : now;
}
function propOf(d, on) { if (!on) return null; if (typeof on === 'string') return d.who(on) ? null : d.props[on] || null; return on.remove && on.model && !on.b ? on : on.prop ? (typeof on.prop === 'string' ? d.props[on.prop] : on.prop) : null; }
function partOf(st, who, part) {
  const g = st.figs[who.id]; if (!g || who.animal) return st.headOf(who);
  if (!part && g.f.grip?.o) { box.setFromObject(g.f.grip.o); if (!box.isEmpty()) return box.getCenter(new THREE.Vector3()); }
  const name = PARTS[part] || part || 'handR';
  if (name === 'head') return g.head.clone();
  try { return g.f.bonePos(name, new THREE.Vector3()); } catch { return g.head.clone(); }
}

// g.frame(on, kind, o). See core/lens.js for the kinds.
// o: { side, abs, over, fov, size, zoom, lift, lead, x, eye, dof, focus, part, push, drift, roll, track, handheld, rig, free, fixed, keep }
export function compose(st, on, kind = 'mid', o = {}) {
  const d = st.d; st.shotN++;
  const sgn = o.side !== undefined ? (o.side < 0 ? -1 : 1) : st.shotN % 2 ? 1 : -1;
  const P = propOf(d, on);
  const raw = P ? [] : Array.isArray(on) && typeof on[0] !== 'number' ? on : [on];
  const list = raw.map(x => d.who(x)).filter(Boolean);
  const K = SHOTS[kind] || SHOTS.mid;

  if (!list.length || kind === 'insert') { // a thing, a place or a part of someone
    let c, size = o.size, base = 0, follow = null; const who = list[0];
    if (P) {
      const m = st.props[P.id]?.m; c = new THREE.Vector3(P.x, P.y + 0.1, P.z); base = P.ry;
      if (m) { m.updateMatrixWorld(true); box.setFromObject(m); if (!box.isEmpty()) { box.getCenter(c); const e = box.getSize(A); size ??= clamp(Math.max(e.y, Math.max(e.x, e.z) * 0.7) * 1.7, 0.25, 6); } }
      follow = () => { const q = st.props[P.id]?.m; return q ? box.setFromObject(q).getCenter(new THREE.Vector3()) : c; };
    } else if (who) { c = partOf(st, who, o.part); base = who.ry; follow = () => partOf(st, who, o.part); }
    else { c = V(d.point(on, o.h ?? 1.2)); if (kind !== 'insert') size ??= kind === 'close' || kind === 'tight' ? 0.8 : 2; }
    const k = kind === 'insert' || !who && P ? 'insert' : kind, KK = SHOTS[k] || SHOTS.mid; size ??= KK.size;
    const env = surroundings(st, c, distFor(size, o.fov || KK.fov), list, true);
    const r = composeSingle(k, { head: c, face: base }, env, { ...o, size, side: o.side ?? sgn * KK.turn, bear: o.abs ?? o.bear, lead: 0, eye: o.eye ?? 0, lift: o.lift ?? Math.min(1.5, Math.max(KK.lift, size * 0.5)) });
    return out(r, o, { who, cast: who ? [who] : null, sub: c.clone(), follow, track: o.track ?? (who ? 0.6 : 1) });
  }

  const who = list[0], h = st.headOf(who);
  if (kind === 'ots') {
    const from = d.who(o.over || o.from) || list[1] || (who.isMe ? st.partner || st.nearest(who) : d.me.hidden ? st.nearest(who) : d.me);
    if (from && from !== who && !from.hidden) {
      const f = st.headOf(from), env = surroundings(st, h, h.distanceTo(f) + 2, [who, from]);
      const s0 = o.line ?? sgn;
      for (const s of o.fixed || o.line ? [s0] : [s0, -s0]) for (const more of [{}, { back: 0.7 }, { back: 0.6, edge: 1.15 }]) {
        const r = composeOver(h, f, s, env, { ...o, ...more });
        if (r && (o.free || !env.crowd(r.bear, Math.hypot(r.pos.x - h.x, r.pos.z - h.z)))) return out(r, o, { who, cast: [who], keep: [from], face: facing(st, who, f), sub: h.clone(), follow: () => st.headOf(who), track: o.track ?? 0 });
      }
    }
    return compose(st, who, 'mcu', { ...o, side: undefined, fixed: false, bear: o.bear ?? (from ? Math.atan2(from.x - who.x, from.z - who.z) + sgn * 0.5 : undefined) });
  }
  if (list.length > 1) {
    const heads = list.map(a => st.headOf(a)), c = new THREE.Vector3(); for (const q of heads) c.add(q); c.multiplyScalar(1 / heads.length);
    let spread = 0; for (const q of heads) spread = Math.max(spread, q.distanceTo(c));
    const a = list[0], b = list[1], axis = Math.atan2(b.x - a.x, b.z - a.z);
    let bear = o.abs ?? o.bear ?? axis + (o.side ?? 1.3);
    if (o.abs === undefined && o.bear === undefined && o.side === undefined) { // prefer the side both faces turn toward
      const fx = list.reduce((s, p) => s + Math.sin(p.ry), 0), fz = list.reduce((s, p) => s + Math.cos(p.ry), 0);
      if (fx * Math.sin(bear) + fz * Math.cos(bear) < -0.3) bear = axis - 1.3;
    }
    const env = surroundings(st, c, spread * 3 + 4, list);
    const r = composeGroup(SHOTS[kind] ? kind : 'two', heads, bear, env, o);
    return out(r, o, { who, cast: list, sub: c, track: 0 });
  }
  const g = st.figs[who.id], lying = LYING.test(who.anim);
  const face = lying ? who.ry : facing(st, who, o.toward);
  const S = { head: h, face, foot: g ? g.f.root.position.y : who.y, scale: who.animal ? 0.6 : who.scale };
  const env = surroundings(st, h, Math.min(12, distFor((o.size ?? K.size) / (o.zoom || 1), o.fov || K.fov)), [who]);
  const opt = { ...o, bear: o.abs ?? o.bear };
  if (opt.bear === undefined && o.side === undefined) opt.bear = face + sgn * K.turn;
  if (lying && kind !== 'top') { opt.lift = o.lift ?? Math.max(0.6, (o.size ?? K.size) * 1.1); opt.eye = o.eye ?? 0.1; if (o.abs === undefined && o.bear === undefined) opt.bear = who.ry + (o.side ?? sgn * 0.6) + 0.8; opt.side ??= 0.6; }
  const r = composeSingle(SHOTS[kind] ? kind : 'mid', S, env, opt);
  return out(r, o, { who, cast: [who], face: o.toward ? face : undefined, sub: h.clone(), follow: () => st.headOf(who), track: o.track ?? (kind === 'wide' || kind === 'top' ? 0 : 0.5) });
}

// Keeps a composed shot on its subject. Returns { pos, at }.
export function hold(st, s, dt, m) {
  const S = s.C || {};
  if (s.follow && s.track) {
    const now = s.follow(), e = 1 - Math.exp(-(s.track >= 1 ? 10 : 2.5) * dt);
    A.subVectors(now, s.sub);
    // small movements of the head are left alone; the frame follows when the subject really moves
    const slack = s.track >= 1 ? 0 : s.size * 0.08, L = A.length();
    if (L > slack) { A.multiplyScalar((L - slack) / L * e); s.sub.add(A); s.at.add(A); if (s.track >= 1) s.pos.add(A); else s.pos.addScaledVector(A, 0.5); }
  }
  const off = s.pos.clone().sub(s.sub), u = Math.min(1, s.t / (S.dur || 10)), push = S.push ?? s.push ?? 0.07;
  off.applyAxisAngle(UP, (s.drift || 0) * Math.min(s.t, 12) * m).multiplyScalar(1 - push * (u * u * (3 - 2 * u) * 0.5 + u * 0.5) * m);
  const pos = s.sub.clone().add(off);
  return { pos, at: s.at };
}

// ---------------------------------------------------------------- automatic coverage
// Which side of the line between two people the camera keeps to for the length of a conversation.
function axisFor(st, a, b) {
  const [p, q] = a.id < b.id ? [a, b] : [b, a], key = p.id + '|' + q.id;
  st.axes ||= {};
  if (st.axes[key] === undefined) {
    // keep to the side the camera is already on, unless the other side has far more room
    const hp = st.headOf(p), hq = st.headOf(q), c = hp.clone().add(hq).multiplyScalar(0.5), ax = Math.atan2(hq.x - hp.x, hq.z - hp.z);
    const env = surroundings(st, c, 4, [p, q]), now = Math.atan2(st.pos.x - c.x, st.pos.z - c.z);
    const score = s => { const b = ax + s * 1.3; return env.room(b, 3, 0) / 3 - env.crowd(b, 2.5) * 0.5 + Math.cos(wrap(b - now)) * 0.4; };
    st.axes[key] = score(1) >= score(-1) ? 1 : -1;
  }
  return { p, q, s: st.axes[key], ax: Math.atan2(q.x - p.x, q.z - p.z) };
}

export function cover(st, x, who, other) {
  const d = st.d, C = st.cov ||= { n: 0, last: null, t: -99 };
  const fresh = d.time - C.t > T.coverResetSec; C.t = d.time;
  if (fresh) { C.n = 0; C.last = null; st.axes = {}; }
  const pair = !!(who && other && other !== who && !other.hidden && !other.animal && !who.animal);
  const gap = pair ? dist2(who, other) : 99;
  let s;
  if (x.ask) {
    const t = st.partner || d.me, o = t === d.me ? null : d.me;
    if (o && !o.hidden && dist2(t, o) < 5) { const L = axisFor(st, t, o); s = compose(st, t, 'mcu', { bear: single(st, t, o, L, 0.55), toward: st.headOf(o), offs: offsFor(t, L) }); }
    else s = compose(st, t, 'mcu');
  } else if (!who) {
    const t = d.me.hidden ? st.partner || d.me : d.me, o = st.partner && st.partner !== t && !st.partner.hidden ? st.partner : null;
    if (o && dist2(t, o) < 6 && C.n % 2 === 0) { const L = axisFor(st, t, o); s = compose(st, [t, o], C.n % 4 ? 'two' : 'wide', { bear: L.ax + L.s * 1.2 }); }
    else s = compose(st, t, ['mid', 'full', 'close', 'profile'][C.n % 4]);
    s.vo = true; s.push = 0.1;
  } else {
    const pick = chooseShot(C, x.line?.mood || '', { pair: pair && !LYING.test(who.anim) && !LYING.test(other.anim), gap, dur: d.talk?.dur || 3, first: fresh && (d.talk?.L.length || 0) > 2 });
    let kind = pick.kind;
    if (kind === 'ots' && !attends(st, who, other)) kind = 'mcu';
    if (pair) {
      const L = axisFor(st, who, other), toward = st.headOf(other);
      // in composeOver, +1 keeps the lens to the right of the way from `other` to `who`
      const line = who === L.q ? -L.s : L.s;
      if (kind === 'two') s = compose(st, [who, other], 'two', { bear: L.ax + L.s * 1.15 });
      else if (kind === 'ots') s = compose(st, who, 'ots', { over: other, line, bear: single(st, who, other, L, 0.5), toward, offs: offsFor(who, L) });
      else s = compose(st, who, kind, { bear: single(st, who, other, L, kind === 'profile' ? 1.35 : kind === 'tight' ? 0.35 : 0.5), toward, offs: offsFor(who, L) });
    } else s = compose(st, who, kind === 'two' || kind === 'ots' ? 'mcu' : kind);
    s.who = who; s.handheld = pick.handheld; if (kind === 'tight' || kind === 'close') s.push = 0.1;
  }
  C.n++; C.last = s.kind;
  return s;
}
// A bearing off the line toward the other person, on the kept side, and never far round the back of the head.
function single(st, who, other, L, off) {
  const to = Math.atan2(other.x - who.x, other.z - who.z), side = who === L.p ? L.s : -L.s, face = facing(st, who, st.headOf(other));
  const b = to + side * off, miss = wrap(b - face), most = off > 1 ? 1.5 : 0.85;
  if (Math.abs(miss) <= most) return b;
  return Math.abs(miss) > 2 ? face + side * Math.min(off, most) : face + Math.sign(miss) * most;
}
const attends = (st, who, other) => Math.abs(wrap(Math.atan2(other.x - who.x, other.z - who.z) - facing(st, who, st.headOf(other)))) < 0.8;
const offsFor = (who, L) => { const s = who === L.p ? L.s : -L.s; return [0, 0.2, -0.2, 0.4, -0.4, 0.65, -0.65, 1.0].map(v => v * s); };

const hh = [0, 0, 0];
// Applies the wander of a hand-held camera.
export function shakeHand(st, cam, k) {
  k *= st.opts.motion; if (!(k > 0.001)) return;
  handheld(st.v.time, k * clamp(cam.fov / 40, 0.35, 1.3), hh);
  cam.rotateY(hh[0]); cam.rotateX(hh[1]); cam.rotateZ(hh[2]);
}

// How far along the view a focus target lies.
export function focusOn(st, f) {
  if (typeof f === 'number') return f;
  if (typeof f === 'function') return focusOn(st, f());
  const d = st.d, cam = st.v.cam, who = d.who(f), P = !who && propOf(d, f);
  if (who) A.copy(st.figs[who.id]?.head || V(who.head)); else if (P) A.set(P.x, P.y, P.z); else { const q = d.point(f); A.set(q.x, q.y, q.z); }
  cam.getWorldDirection(B); return Math.max(0.2, A.sub(cam.position).dot(B));
}
