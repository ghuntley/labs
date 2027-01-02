// Hands on people and things, built on actor.touch, actor.clasp and prop.carry.
import { FEEL } from './tune.js';
import { beat, flat, go, ground, heading, offset, warp } from './stage.js';

// Walk within arm's reach of someone, with a time cap. { gap, yaw, max, run }
export async function near(g, a, b, o = {}) {
  a = g.actor(a); b = g.actor(b); if (!a || !b) return a;
  if (a.leader) a.follow(null);
  const gap = o.gap ?? a.reachGap(b), yaw = o.yaw ?? heading(b.pos, a.pos), q = offset(b.pos, yaw, 0, 0, gap), to = ground(g, q[0], q[2], b.pos[1]);
  const d = flat(a.pos, to);
  if (d > 0.15 && a.mode === 'walk') {
    if (o.warp || d > (o.far ?? 14)) warp(g, a, to);
    else await go(g, a, to, { max: o.max ?? 3, avoid: false, direct: d < 3, run: o.run ?? d > 6, speed: o.speed });
  }
  if (o.face !== false) a.turn(b, !!o.now);
  if (o.both && b.mode === 'walk') b.turn(a, !!o.now);
  return a;
}

// Step in and lay a hand on someone. Returns a function that lets go.
// lay(g, shrek, donkey, 'head', { hand, hold, gap })
export async function lay(g, a, b, part = 'shoulder', o = {}) {
  a = g.actor(a); b = g.actor(b);
  if (o.walk !== false) await near(g, a, b, o);
  const hand = o.hand || 'near', h = hand === 'near' ? a.nearHand(b.pos) : hand;
  a.touch(h, b, part, { grip: o.grip, at: o.at, side: o.side, lean: o.lean, w: o.w });
  const off = () => a.touch(h, null);
  if (o.hold) { await beat(g, o.hold); off(); }
  return off;
}

// A brief pat, shove or squeeze.
export const pat = (g, a, b, part = 'shoulder', o = {}) => lay(g, a, b, part, { hold: FEEL.patSec, ...o });

// Several pats in a row.
export async function pats(g, a, b, part = 'back', n = 3, o = {}) {
  a = g.actor(a); b = g.actor(b);
  if (o.walk !== false) await near(g, a, b, o);
  const h = o.hand && o.hand !== 'near' ? o.hand : a.nearHand(b.pos);
  a.touch(h, b, part, { grip: o.grip ?? 0.2 });
  for (let i = 0; i < n; i++) {
    const R = a.reach[h]; if (!R) break;
    R.w = 0.55; await beat(g, FEEL.patBeatSec); R.w = 1; await beat(g, FEEL.patBeatSec * 0.6);
    if (o.sound !== null) g.sound(o.sound || 'slap', { at: b, vol: 0.35, rate: 0.8 + i * 0.05 });
    o.each?.(i);
  }
  if (!o.keep) a.touch(h, null);
}

// Join hands and ease into the hold.
export async function join(g, a, b, o = {}) {
  a = g.actor(a); b = g.actor(b);
  if (o.walk !== false) await near(g, a, b, { both: !!o.both, ...o, face: o.face ?? !!o.both });
  if (o.both && !o.now) { a.turn(b, true); b.turn(a, true); }
  a.clasp(b, { both: o.both, hand: o.hand, low: o.low, w: 0 });
  const R = Object.values(a.reach).filter(r => r?.part === 'clasp');
  await g.tween(o.sec ?? FEEL.claspSec, u => { for (const r of R) r.w = r.twin.w = u; });
  return () => a.clasp(null);
}

// An unseen handle a hand can hold, so the body leans in to reach a point in the world.
// const H = grip(g, shrek, point, { hand }); H.move(p); H.off();
export function grip(g, a, at, o = {}) {
  a = g.actor(a); const p = g.pos(at), s = o.size || 0.04;
  const h = g.addProp('grip' + g.seq++, { pos: [p[0], p[1] - s / 2, p[2]], size: [s, s, s], visible: false });
  const hand = !o.hand || o.hand === 'near' ? a.nearHand(p) : o.hand;
  a.touch(hand, h, o.part, { grip: o.grip ?? 0.6, lean: o.lean, w: o.w });
  return {
    prop: h, hand,
    move(q) { h.pos = [q[0], q[1] - s / 2, q[2]]; },
    set w(v) { for (const k in a.reach) if (a.reach[k]?.on === h) a.reach[k].w = v; },
    off() { for (const k in a.reach) if (a.reach[k]?.on === h) a.touch(k, null); g.removeProp(h); },
  };
}

// Bend down, take a prop in hand and straighten up.
export async function lift(g, a, p, how = 'both', o = {}) {
  a = g.actor(a);
  if (o.walk !== false && a.mode === 'walk') {
    if (a.leader) a.follow(null);
    const gap = o.gap ?? a.r + Math.max(p.size[0], p.size[2]) * p.scale * 0.5 + 0.1, to = offset(p.pos, heading(p.pos, a.pos), 0, 0, gap);
    if (flat(a.pos, to) > 0.25) await go(g, a, to, { max: 3, avoid: false, direct: flat(a.pos, to) < 3 });
    a.turn(p.pos, true);
  }
  const biped = a.info.rig === 'biped';
  if (biped) a.touch(/hand/.test(how) ? how : 'both', p, o.part, { grip: 0.6 }); else a.play('pick_up', { dur: 0.6 });
  await beat(g, o.reach ?? FEEL.liftReachSec);
  if (biped) a.touch('both', null);
  p.carry(a, how, o.carry || {});
  if (o.sound !== null) g.sound(o.sound || 'cloth', { at: a, vol: 0.6 });
  await beat(g, o.settle ?? 0.25);
  return p;
}

// Put a carried prop down at a place.
export async function put(g, p, at, o = {}) {
  const a = p.carrier?.on, to = g.pos(at);
  if (a) { p.follow(); p.carry(null); if (a.info.rig === 'biped') a.play('put_down', { dur: 0.7 }); }
  await p.to({ pos: to, ...(o.yaw !== undefined ? { yaw: o.yaw } : {}), ...(o.rot ? { rot: o.rot } : {}) }, o.sec ?? 0.35, 'inOut');
  if (o.sound !== null) g.sound(o.sound || 'thud', { pos: to, vol: 0.5 });
  return p;
}

// Hurl a carried prop.
export async function hurl(g, p, to, o = {}) {
  const a = p.carrier?.on;
  if (a) { p.follow(); p.carry(null); a.play(o.clip || 'throw', { dur: 0.6 }); }
  g.sound(o.sound || 'whoosh', { pos: p.pos });
  return g.arc(p, to, o.sec ?? 0.7, { height: o.h ?? 1.5 });
}

// Scoop a creature up under one arm or in both.
export async function scoop(g, a, who, hold = 'under', o = {}) {
  a = g.actor(a); who = g.actor(who);
  if (o.walk !== false) await near(g, a, who, o);
  who.follow(null); who.halt(); who.turn(null);
  a.touch('both', who, 'side'); await beat(g, FEEL.liftReachSec); a.touch('both', null);
  who.attach(a, { hold, ...(o.attach || {}) });
  g.sound(o.sound || 'cloth', { at: a });
  return who;
}
// Set a scooped creature down again.
export async function setDown(g, who, at, o = {}) {
  who = g.actor(who); const a = who.mount?.on; if (!a) return who;
  const to = at ? g.pos(at) : a.at(a.r + who.r + 0.4, 0, 0.6);
  who.attach(null); who.pose(null);
  who.mode = 'walk';
  await g.arc(who, ground(g, to[0], to[2], a.pos[1]), o.sec ?? 0.4, { height: o.h ?? 0.3, walk: true, turn: false });
  who.play('land'); g.sound('land', { at: who, vol: 0.6 });
  return who;
}
