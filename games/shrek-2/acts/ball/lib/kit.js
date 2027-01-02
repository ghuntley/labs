// Staging helpers for act 3. Pure simulation.
import { mix, offset, yawTo, flatDist, dist, angle } from '../../../core/math.js';
import { twoShot, build, eyes, fitting, heading } from '../../../core/director.js';
export { heading };
import * as audioExtra from '../../../audio/extra.js';
import { T, ease } from './tuning.js';
import { MODELS } from './models.js';
import { LOOKS } from '../stages/court.js';
export * from '../../../core/math.js';
export { T, ease };

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const HERO = 'shrek:human', STEED = 'donkey:stallion', BRIDE = 'fiona:ball', GROOM = 'charming:ball', DIVA = 'godmother:red', KING = 'harold:armor', QUEEN = 'lillian:ball';

// L('plot', 2, 4) -> ['plot.2', 'plot.3', 'plot.4']
export const L = (grp, a, b = a) => Array.from({ length: b - a + 1 }, (_, i) => `${grp}.${a + i}`);
export const P = (g, t) => [...g.locate(t).pos];
export const up = (p, y) => [p[0], p[1] + y, p[2]];
// World offset from a target, keeping its facing unless given.
export const off = (g, t, dx = 0, dz = 0, yaw, dy = 0) => { const w = g.locate(t); return [w.pos[0] + dx, w.pos[1] + dy, w.pos[2] + dz, yaw ?? w.yaw ?? 0]; };
export const tempo = id => audioExtra.TEMPO?.[id] || T.tempo[id] || 120;
export const vary = g => 0.93 + g.rand() * 0.14;
export const sfx = (g, name, o = {}) => g.sound(name, { rate: vary(g), ...o });

// npc(g, ref, at, o) or npc(g, id, ref, at, o). Safe with bare mark names.
export function npc(g, a, b, c, d) {
  if (typeof c === 'string' || Array.isArray(c) || (c && c.pos)) return g.spawn(a, b, c, d || {});
  return g.spawn(a.split(':')[0], a, b, c || {});
}
// An act 3 model.
export const prop = (g, id, model, at, o = {}) => { if (!MODELS[model]) g.warn(`unknown act model ${model}`); return g.addProp(id, { model: 'bal_' + model, at, size: MODELS[model], ...o }); };

// Nearest free standing spot, for stages other acts own.
export function clear(g, t, r = 0.4) {
  const w = g.locate(t), base = w.pos[1];
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4, d = i ? 0.4 * Math.sqrt(i) : 0, x = w.pos[0] + Math.cos(a) * d, z = w.pos[2] + Math.sin(a) * d;
    const gr = g.world.ground(x, base + 0.3, z, 0.3); if (!gr || Math.abs(gr.y - base) > 0.6) continue;
    if (!g.world.push([x, gr.y, z], r, 1.6)) return [x, gr.y, z, w.yaw || 0];
  }
  return [w.pos[0], base, w.pos[2], w.yaw || 0];
}

// ------------------------------------------------------------ talk
export const say = (g, id, o) => g.say(id, { gap: g.quick ? 0 : T.lineGapSec, ...o });
// One line on a chosen framing: a frame kind, a shot object, or a function.
export function line(g, id, kind = 'medium', o = {}) {
  const l = g.lineDef(id), a = g.speaker(l, o), dur = g.lineDur(l) + 0.4;
  aim(g, a, kind, dur, o);
  if (a && o.from) a.lookAt(o.from);
  return say(g, id, o);
}
function aim(g, a, kind, dur, o = {}) {
  if (!kind) return;
  if (typeof kind === 'function') kind(a, dur);
  else if (kind.pos) {
    if (kind.again) kind = kind.again();
    g.cam.shot({ fov: 40, dur, ease: 'linear', ...kind, to: kind.to || { pos: mix(kind.pos, g.cam.point(kind.look), 0.06) } });
  }
  else if (a) g.cam.frame(a, kind, { dur, push: 0.05, ...o });
}
// Conversation over authored angles. angles: { who | lineId | '*': kind | [kinds] }.
export async function scene(g, list, angles = {}, o = {}) {
  if (typeof list === 'string') list = g.group(list);
  const cast = [...new Set(list.filter(i => typeof i === 'string').map(i => g.speaker(g.lineDef(i))).filter(Boolean))], seen = {};
  let prev = null;
  for (const id of list) {
    if (typeof id === 'function') { await id(g); continue; }
    if (typeof id === 'number') { await g.wait(id); continue; }
    const l = g.lineDef(id), a = g.speaker(l), key = angles[id] ? id : a && angles[a.id] ? a.id : angles[l.who] ? l.who : '*';
    let k = angles[key] ?? ['medium', 'close', 'ots', 'two'];
    if (Array.isArray(k)) k = k[(seen[key] = (seen[key] ?? -1) + 1) % k.length];
    const b = (o.to?.[a?.id] && g.actor(o.to[a.id])) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
    if (a && b && o.look !== false) { a.lookAt(b); b.lookAt(a); }
    if ((k === 'ots' || k === 'two') && (!b || dist(a?.pos || b?.pos || [0, 0, 0], b.pos) > 6)) k = 'medium';
    aim(g, a, k, g.lineDur(l) + 0.4, { from: b, side: o.side ?? 1 });
    o.each?.(id, a);
    await say(g, id); if (a) prev = a;
  }
  if (o.look !== false) for (const c of cast) c.lookAt(null);
}
// Queued background banter.
export function banter(g) {
  const q = []; let busy = false, dead = false;
  const pump = () => {
    if (busy || dead) return; busy = true;
    g.side(async () => {
      while (q.length && !dead) {
        const it = q.shift();
        if (typeof it === 'function') { await it(g); continue; }
        if (typeof it === 'number') { await g.wait(it); continue; }
        await g.until(() => !g.line, 6); if (dead) break;
        await say(g, it);
      }
      busy = false;
    });
  };
  const B = (...ids) => { for (const i of ids.flat()) q.push(...(typeof i === 'string' && !i.includes('.') ? g.group(i) : [i])); pump(); return B; };
  B.busy = () => busy; B.done = (max = T.banterFlushSec) => g.until(() => !busy, g.quick ? 4 : max);
  B.stop = () => { q.length = 0; g.hush(); }; B.drop = () => { q.length = 0; };
  return B;
}
// Choose between voiced options; each has its own reply.
export async function ask(g, prompt, opts, replies, o = {}) {
  const a = g.speaker(g.lineDef(opts[0])); if (a && g.cine) g.cam.frame(a, 'medium', { from: o.from });
  const i = await g.choose(opts.map((l, i) => ({ text: o.labels?.[i] || g.lineDef(l).text, value: i })), { prompt, key: o.key });
  if (o.memo) g.memo[o.memo] = i + 1;
  await scene(g, [opts[i], ...(replies?.[i] ? [replies[i]] : [])], o.angles || {});
  return i;
}

// ------------------------------------------------------------ camera
export const shot = (g, pos, look, o = {}) => g.cam.shot({ pos, look, fov: 42, ...o });
export const push = (g, pos, look, dur = 3, k = 0.15, o = {}) => g.cam.shot({ pos, look, fov: 42, dur, ease: 'linear', to: { pos: mix(pos, g.cam.point(look), k) }, ...o });
export const glide = (g, a, b, la, lb, dur = 3, o = {}) => g.cam.shot({ pos: a, look: la, fov: 45, dur, to: { pos: b, look: lb }, ...o });
// A fixed angle from (x, z) onto an actor's face, whatever their height. `drop` lowers the aim in body heights.
export function onto(a, at, lens = 36, drop = 0.06, lift = 0.03) {
  const [x, z] = at, B = build(a), e = eyes(a), d = Math.hypot(x - e[0], z - e[2]);
  // Leave room for hats and ears above the eyes.
  const crown = B.crown || (B.quad ? B.face * 0.5 : 0), least = (2 * Math.atan((B.face * 2.2 + crown * 1.5) / 2 / Math.max(d, 0.1)) * 180) / Math.PI;
  const fov = Math.max(lens, Math.min(60, least));
  const seen = 2 * d * Math.tan((fov * Math.PI) / 360), down = Math.min(drop * a.height, seen * 0.16) - (B.crown || 0) * 0.6;
  return { pos: [x, e[1] + lift, z], look: [e[0], e[1] - down, e[2]], fov, fit: fitting([a], 'close'), again: () => onto(a, at, lens, drop, lift) };
}
// Shot placed in an actor's frame.
export const rel = (g, a, r, u, f, o = {}) => g.cam.shot({ pos: a.at(r, u, f), look: a, fov: 40, ...o });
// Camera riding along with a mover.
export const chase = (g, a, r, u, f, o = {}) => g.cam.shot({ attach: a, rel: [r, u, f], pos: a.at(r, u, f), look: a, track: true, fov: 48, blur: 0.1, ...o });
// Two people standing close open up toward the lens, as actors do, so neither is seen only in profile.
export function cheat(g, a, b, k = 0.45) {
  const mid = mix(a.pos, b.pos, 0.5), axis = yawTo(a.pos, b.pos);
  let n = axis + Math.PI / 2; if (Math.abs(angle(yawTo(mid, g.cam.pos) - n)) > Math.PI / 2) n += Math.PI;
  for (const [x, y] of [[a, b], [b, a]]) { const to = yawTo(x.pos, y.pos); x.turn(to + angle(n - to) * k * 0.6, true); x.lookAt(y); }
}
export const two = (g, a, b, o = {}) => twoShot(g, a, b, { ...o, push: o.dur ? o.push ?? 0.08 : 0 });
// Slow drift around a point during a minigame.
export function sway(g, c, r, h, a0, o = {}) {
  const C = P(g, c); let t = 0;
  return g.cam.drive((cam, dt) => { t += dt; const a = a0 + (o.spin ? t * o.spin : Math.sin(t * (o.rate || 0.25)) * (o.arc ?? 0.35)); const k = g.aspect < 1 ? 1.25 : 1;
    cam.pos = [C[0] + Math.sin(a) * r * k, C[1] + h, C[2] + Math.cos(a) * r * k]; cam.look = [C[0], C[1] + (o.lookY ?? 1), C[2]]; cam.fov = o.fov || 48; }, { blend: o.blend ?? 0.6, blur: o.blur ?? 0.1 });
}
export const back = (g, o = {}) => g.cam.follow({ ...g.cam.opts, blend: 0.6, ...o });

// ------------------------------------------------------------ bodies
export const face = (a, b) => { a.turn(b, true); b.turn(a, true); };
export const faceAll = (list, t, now = true) => list.forEach(a => a.turn(t, now));
export function sit(a, at, seat = 0.5, pose = 'sit') { if (at) a.place(at); a.data.seat = seat; a.idle(pose); return a; }
export function stand(a, at) { delete a.data.seat; a.idle('idle'); a.stopMove(); if (at) a.place(at); return a; }
export function take(g, a, o = {}) { a.leader = null; a.halt(); a.stopMove(); a.idle(o.pose || 'idle'); if (a.mode === 'fixed' && !a.mount) a.mode = 'ground'; return g.possess(a, { cam: { blend: 0.5 }, ...o }); }
export function pals(g, hero, refs) {
  return refs.map((ref, i) => { const [id, r] = Array.isArray(ref) ? ref : [ref.split(':')[0], ref]; const s = i % 2 ? 1 : -1, k = Math.max(0.5, hero.k);
    const a = g.spawn(id, r, clear(g, hero.at(s * 1.4 * k, 0, -(1.5 + i * 0.7) * k)), { yaw: hero.yaw }); a.follow(hero, { gap: (1.6 + i * 0.6) * k, side: s * 1.2 * k }); return a; });
}
export const tail = (list, hero, gap = 2) => list.forEach((a, i) => a.follow(hero, { gap: gap + i * 0.6, side: (i % 2 ? 1 : -1) * 1.2 }));
// Bring actors to marks, snapping any that are far away.
export async function gather(g, pairs, o = {}) {
  await g.all(pairs.map(([a, at]) => { a.leader = null; const p = P(g, at), d = flatDist(a.pos, p);
    if (d > (o.snap ?? 16) || g.skipping || g.quick) { a.place(at); return null; }
    return a.go(at, { run: o.run ?? d > 5, speed: o.speed, timeout: o.timeout ?? 4 }); }));
  for (const [a, at] of pairs) { const w = g.locate(at); if (flatDist(a.pos, w.pos) > 0.5) a.place(at); else if (w.yaw !== undefined) a.turn(w.yaw); }
}
export async function hop(g, a, to, o = {}) {
  if (a.mount) { const p = [...a.pos]; a.dismount(p); a.pos = p; a.mode = 'fixed'; }
  const dur = o.dur || 0.7; a.play(o.move || 'leap', { dur }); sfx(g, o.sound || 'whoosh', { at: a, vol: 0.6 });
  await g.arc(a, to, dur, { height: o.height ?? 1, land: !o.stay, stay: o.stay, face: o.turn });
  if (!o.stay) { a.grounded = true; g.fx('land_dust', { pos: a.pos, scale: 0.6 * a.k }); sfx(g, 'land', { at: a, vol: 0.5 }); }
  if (o.face !== undefined) a.turn(o.face);
}
// Straight glide regardless of mode.
export function slide(g, a, to, dur, o = {}) {
  const p0 = [...a.pos], p1 = P(g, to), mode = a.mode; a.halt(); a.leader = null; a.mode = 'fixed';
  if (o.face !== false && flatDist(p0, p1) > 0.2) a.yaw = yawTo(p0, p1);
  const sp = o.anim === false ? 0 : dist(p0, p1) / Math.max(dur, 0.01);
  return g.tween(dur, u => { a.pos = mix(p0, p1, u); a.speed = sp; }, o.ease || 'inOut').then(() => { a.speed = 0; a.mode = o.mode || mode; });
}
export function fairy(g, at, o = {}) { return g.spawn('godmother', o.look || 'godmother', at, { mode: 'fly', pose: 'hover', held: { hand_r: 'wand' }, ...o }); }
export function bob(g, a, amp = 0.12, rate = 1.8) {
  let base = a.pos[1], last = base, t = a.uid;
  return g.every(dt => { if (a.gone || a.trip || a.mode === 'ground' || a.f?.kind) { base = last = a.pos[1]; return; } if (Math.abs(a.pos[1] - last) > 1e-6) base = a.pos[1]; t += dt; a.pos[1] = last = base + Math.sin(t * rate) * amp; });
}
export const fly = (a, to, speed = 4) => { a.mode = 'fly'; return a.go(to, { speed, direct: true, timeout: 8 }); };
// Keep something glued to an actor.
export function glue(g, p, a, r = 0, u = 0, f = 0, yaw = 0) {
  const fn = () => { p.pos = a.at(r, u, f); p.yaw = a.yaw + yaw; if (p.rot) p.rot[1] = p.yaw; else { p.mode = 'fixed'; p.speed = a.speed; } };
  fn(); return g.every(fn);
}
// Riders on a mount: [[ref|id,ref], seat]
export function mount(g, steed, list) { return list.map(([ref, seat, id]) => g.spawn(id || ref.split(':')[0], ref, steed.pos).ride(steed, seat)); }
// The whole gang piled on Donkey's back.
export const GANG = [['pig', 'pig:horst'], ['pig2', 'pig:dieter'], ['pig3', 'pig:heim'], ['pinocchio', 'pinocchio'], ['wolf', 'wolf'], ['mouse', 'mouse'], ['mouse2', 'mouse'], ['mouse3', 'mouse']];
export const GANG_REFS = ['pig:horst', 'pig:dieter', 'pig:heim', 'pinocchio', 'wolf', 'mouse', 'gingy'];
export function gang(g, c, o = {}) {
  const w = g.locate(c), out = {}, list = o.only ? GANG.filter(([id]) => o.only.includes(id)) : GANG, sp = o.spread || 1.3;
  list.forEach(([id, ref], i) => {
    const col = (i % 4) - 1.5, row = Math.floor(i / 4), p = offset(w.pos, w.yaw || 0, col * sp, 0, -row * sp * (i > 4 ? 0.6 : 1));
    out[id] = g.spawn(id, ref, [...(o.raw ? p : clear(g, p, 0.25).slice(0, 3)), w.yaw || 0], { pose: o.pose, face: o.face });
  });
  out.all = Object.values(out); return out;
}

// ------------------------------------------------------------ effects
export function bonk(g, at, o = {}) {
  const w = g.locate(at), c = w.actor ? w.actor.chest : w.pos;
  g.fx(o.fx || 'bonk', { pos: c, scale: o.scale || 1, color: o.color }); sfx(g, o.sound || 'bonk', { pos: c });
  g.shake(o.shake ?? T.shakeLight); if (o.stop !== 0) g.hitstop(o.stop ?? T.hitStopSec);
}
export function poof(g, at, o = {}) { const w = g.locate(at), c = w.actor ? w.actor.chest : w.pos; g.fx(o.fx || 'poof', { pos: c, color: o.color, scale: o.scale || 1 }); sfx(g, o.sound || 'poof', { pos: c }); }
export const tip = a => a.at(0.3, a.height * 0.75, 0.5);
export function zap(g, from, to, o = {}) {
  from.play(o.move || 'cast'); g.sound('wand', { at: from });
  const w = g.locate(to); g.fx(o.fx || 'wand_bolt', { pos: tip(from), to: w.actor ? w.actor.chest : w.pos, color: o.color, dur: o.dur });
  return g.wait(o.wait ?? 0.45);
}
export function boom(g, at, o = {}) { const p = P(g, at); g.fx(o.fx || 'explosion', { pos: p, scale: o.scale || 1, color: o.color }); sfx(g, o.sound || 'explosion', { pos: p }); g.shake(o.shake ?? T.shakeHeavy); }
export function win(g, n = 100, text) { g.score(n); g.sound('objective', { vol: 0.7 }); if (text) g.toast(text); }
export function toss(g, p, to, dur = 0.7, h = 1.2) { sfx(g, 'whoosh', { vol: 0.5 }); return g.arc(p, to, dur, { height: h }); }

// ------------------------------------------------------------ flow
export async function cutTo(g, stage, o = {}) { await g.fadeOut(o.out ?? 0.35); g.ui.overlay = null; g.ui.goal = ''; g.ui.marker = null; g.meter(null); g.counter(null); g.grade({ tv: 0, desat: 0, vignette: 0, magic: 0, dream: 0 }, true); g.cam.sway = 0; await g.stage(stage, o); }
export async function dip(g, fn, d = 0.3) { await g.fadeOut(d); await fn(); await g.fadeIn(d); }
export const press = (g, label, action = 'use') => g.use(null, label, { action });
export const beat = (g, s) => g.wait(g.quick ? Math.min(s, 0.05) : s);
// A fight that can never stall. `yieldAt` ends it once the hero is worn down to that share of health,
// for scraps the story has to lose.
export async function brawl(g, spec) {
  const { cap = T.brawlCapSec, update, yieldAt, ...rest } = spec, p = g.player;
  if (yieldAt) {
    const u = rest.until, sv = rest.survive; delete rest.survive; p.hpFloor = Math.max(1, p.maxHp * yieldAt * 0.5);
    rest.until = (g, F) => { if (sv) g.meter(rest.label || 'Hold out', F.t / sv); return p.hp <= p.maxHp * yieldAt || (sv && F.t >= (g.quick ? 2 : sv)) || !!u?.(g, F); };
  }
  const r = await g.brawl({ ...rest, update: (g, F, dt) => {
    update?.(g, F, dt);
    if (F.wt > cap) for (const f of F.list) if (f.alive && !f.gone && f.team === 'foe') { if (f.hpFloor > 0) f.hp = f.hpFloor; else g.play.knockOut(f, g.player); }
  } });
  if (yieldAt) { p.hpFloor = 0; p.hp = p.maxHp; g.meter(null); }
  return r;
}
export const low = (f, k) => f && f.hp <= f.maxHp * k + 0.5;
// Walk a chain of points under one goal.
export async function path(g, pts, text, o = {}) { for (let i = 0; i < pts.length; i++) { await g.reach(pts[i], { text, r: o.r || 2.5, keep: i < pts.length - 1, hint: o.hint }); o.each?.(i); } }

// Optional inspection. run: line id, group, or fn.
export function secret(g, at, label, name, run, o = {}) {
  return g.extras({ s: { at, label, secret: name, r: o.r, run: async g => { o.before?.(g); if (typeof run === 'function') await run(g); else if (run) await g.talk(run.includes('.') ? [run] : run, { cam: false }); } } });
}
export async function note(g, title, text, dur = 4.5) {
  const o = g.overlay({ kind: 'note', title, text }); g.sound('page_turn', { vol: 0.6 });
  await beat(g, dur); if (g.ui.overlay === o) g.overlay(null);
}
export function coins(g, pts, per = 4, o) { for (let i = 1; i < pts.length; i++) { const a = P(g, pts[i - 1]), b = P(g, pts[i]); g.coins(Array.from({ length: per }, (_, k) => mix(a, b, (k + 0.5) / per)), o); } }
export function coinRing(g, c, r, n = 8, o) { const p = P(g, c); g.coins(Array.from({ length: n }, (_, i) => [p[0] + Math.cos((i / n) * 6.283) * r, p[1], p[2] + Math.sin((i / n) * 6.283) * r]), o); }

// ------------------------------------------------------------ crowds and dressing
// Background crowd. h.data.mood = 'cheer' | 'gasp' | 'dance' | 'panic' | 'applaud' | 'bow' | 'idle' | 'walk'.
let crowdN = 0;
export function crowd(g, n, o) {
  const [x0, z0, x1, z1] = o.area;
  const h = g.addProp('crowd' + crowdN++, { model: 'bal_crowd', kind: 'crowd', pos: [0, 0, 0], size: [0.1, 0.1, 0.1], data: { n, kind: 'gala', mood: 'idle', y: 0, ...o, area: [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)] } });
  return h;
}
export function crowds(list) { return { list, mood(m) { for (const c of list) c.data.mood = m; return this; }, show(v) { for (const c of list) c.show(v); return this; } }; }
// A rope or string drawn between two moving points. Each end: point, actor, or fn.
export function rope(g, id, a, b, o = {}) { return g.addProp(id, { model: 'bal_rope', kind: 'rope', pos: [0, 0, 0], size: [0.1, 0.1, 0.1], data: { a, b, width: o.width || 0.02, color: o.color || '#d8c8a0', sag: o.sag || 0, n: o.n || 1, spread: o.spread || 0, chain: !!o.chain } }); }
export const hand = (a, r = 0.25, u = 0.6, f = 0.2) => () => a.at(r * a.k, a.height * u, f * a.k);

// ------------------------------------------------------------ the courtyard
export function court(g, o = {}) {
  const rig = g.prop('rig'), mood = o.mood || 'ball';
  Object.assign(rig.data, { mood, show: o.show ?? (mood === 'party' ? 1 : 0), clock: o.clock ?? 30, pulse: 0, spot: null });
  g.light(...LOOKS[mood]);
  if (mood === 'party') g.ambience('party');
  if (mood === 'after') g.ambience('palace_night');
  g.prop('doors').set({ state: o.doors ?? 1 });
  const C = { rig, set(k, v) { if (k === 'mood' && v !== rig.data.mood) g.light(...LOOKS[v], 1.2); rig.data[k] = v; }, pulse() { rig.data.pulse = 1; } };
  g.every(dt => { if (rig.data.pulse > 0) rig.data.pulse = Math.max(0, rig.data.pulse - dt * 3); });
  if (o.crowd !== false && mood !== 'after') {
    const m = o.crowdMood || (mood === 'party' ? 'dance' : 'idle'), n = o.n || 1;
    const R = (k, area, f) => crowd(g, Math.round(k * n), { kind: 'gala', area, mood: m, face: f });
    C.crowd = crowds(mood === 'party'
      ? [R(40, [-13, -13, -5, 12], 0), R(40, [5, -13, 13, 12], 0), R(24, [-5, -14, 5, -7], 0), R(16, [-5, 8, 5, 13], 0)]
      : [R(45, [12, -15, 16, 14], W), R(30, [-16, 1, -12, 14], E), R(20, [-14, -18, -7, -13], 0.5), R(20, [7, -18, 14, -13], -0.5), R(16, [-14, 14, -5, 17.5], N), R(16, [5, 14, 14, 17.5], N),
        R(12, [-15.5, -13, -12.5, -9], E), R(8, [17.5, -6, 20.5, -3], W), R(8, [17.5, 3, 20.5, 6], W), R(8, [-20.5, 2, -17.5, 7], E)]);
  } else C.crowd = crowds([]);
  if (o.band !== false && mood !== 'after') {
    C.band = [npc(g, 'pianist', 'townsman:musician', 'piano'), ...[-5, -1.7, 1.7, 5].map((x, i) => npc(g, 'band' + i, 'townsman:musician', [x, 2.2, 28.5, N], { mode: 'fixed', held: i % 2 ? {} : { hand_r: 'trumpet' } }))];
    sit(C.band[0], null, 0.5, 'play_piano');
    C.play = on => C.band.forEach((b, i) => { if (i) b.idle(on ? (i % 2 ? 'play_drum' : 'play_trumpet') : 'idle'); });
    C.play(!!o.playing);
  } else { C.band = []; C.play = () => {}; }
  return C;
}
export function royals(g, o = {}) {
  const k = o.king === false ? null : npc(g, KING, 'king'), q = npc(g, QUEEN, 'queen');
  if (o.seated) { if (k) sit(k, [-19.4, 0.3, -5.6, E], 0.5, 'sit_throne'); sit(q, [-19.4, 0.3, -3.4, E], 0.5, 'sit_throne'); }
  return [k, q];
}
// A couple turning slowly on the floor.
export function waltz(g, a, b, c, o = {}) {
  const C = P(g, c), st = { a: o.a ?? 0, r: o.r ?? 0, t: 0, gap: o.gap ?? 0.75, spin: o.spin ?? 0.7, on: true };
  for (const x of [a, b]) { x.halt(); x.leader = null; x.mode = 'fixed'; x.idle(o.pose || 'dance_ball'); x.facing = null; }
  const put = () => { const cx = C[0] + Math.sin(st.t * 0.3) * st.r, cz = C[2] + Math.cos(st.t * 0.3) * st.r, h = st.gap / 2;
    a.pos = [cx + Math.sin(st.a) * h, C[1], cz + Math.cos(st.a) * h]; b.pos = [cx - Math.sin(st.a) * h, C[1], cz - Math.cos(st.a) * h]; a.yaw = st.a + Math.PI; b.yaw = st.a; };
  put();
  const stop = g.every(dt => { if (!st.on) return; st.t += dt; st.a += st.spin * dt; put(); });
  st.stop = () => { stop(); for (const x of [a, b]) { x.mode = 'ground'; x.idle('idle'); } };
  return st;
}
export function couples(g, n = 4) {
  const spots = [[-7, -5], [7, -5], [-7, 6], [7, 6], [0, 9], [-9, 1]];
  return spots.slice(0, n).map(([x, z], i) => waltz(g, npc(g, 'dm' + i, 'townsman:gala', [x, 0, z]), npc(g, 'dw' + i, 'townswoman:gala', [x, 0, z]), [x, 0, z], { a: i * 1.7, spin: 0.5 + i * 0.07 }));
}

// An invisible wall that lasts for this scene only.
export function barrier(g, a, b) {
  const s = g.world.add({ min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])], hidden: true });
  s.def = { ...s.def, off: true }; return s;
}
