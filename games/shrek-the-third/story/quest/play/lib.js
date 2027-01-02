// Staging helpers shared by the quest chapters. Pure simulation code.
import { clamp, lerp, mix3, dist, dist2, local, yawTo, damp, damp3, spline, linear, wrap } from '../../../core/math.js';
import { TUNE } from './tune.js';
import { KNOWN } from '../../../core/known.js';
import { viewFov } from '../../../core/layout.js';
export * from '../../../core/math.js';
export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

// ------------------------------------------------------------------ per-beat state read by the set view
export function ctl(g, o) { let p = g.props.get('ctl'); if (!p) p = g.addProp('ctl', { invisible: true, pos: [0, -500, 0], data: {} }); if (o) Object.assign(p.data, o); return p.data; }
export const ctlTo = (g, key, v, dur = 1, ease) => { const c = ctl(g), a = c[key] ?? 0; return g.tween(dur, u => { c[key] = lerp(a, v, u); }, ease); };

// ------------------------------------------------------------------ placing
export const pos = (g, t) => [...g.where(t).pos];
export const up = (p, y, x = 0, z = 0) => [p[0] + x, p[1] + y, p[2] + z];
// Point offset from a target in world axes, dropped to the ground.
export function off(g, t, dx, dz, yaw) { const p = g.where(t).pos, x = p[0] + dx, z = p[2] + dz, gr = g.world.ground(x, p[1] + 1, z); return [x, gr ? gr.y : p[1], z, ...(yaw !== undefined ? [yaw] : [])]; }
// Point in a target's own frame (right, forward), on the ground.
export function rel(g, t, r, f, turn = 0) { const w = g.where(t), y = w.yaw || 0, p = local(w.pos, y, r, 0, f), gr = g.world.ground(p[0], w.pos[1] + 1, p[2]); return [p[0], gr ? gr.y : p[1], p[2], y + turn]; }
export const facing = (g, at, to) => { const p = pos(g, at); return [...p, yawTo(p, pos(g, to))]; };
export const onGround = (g, x, z, yaw = 0) => [x, g.world.height(x, z), z, yaw];

// Spawn the travelling party around a leader. Returns {donkey, puss, artie}.
export function party(g, lead, o = {}) {
  const out = {}, L = g.actor(lead), spots = o.at || {};
  const def = { donkey: [-1.7, -0.8], puss: [1.5, -0.4], artie: [1.6, -1.8], shrek: [-1.8, -1.6] };
  for (const id of o.who || ['donkey', 'puss']) {
    const at = spots[id] || rel(g, L, ...def[id]);
    const cast = o.swap && id === 'donkey' ? 'puss:swapped' : o.swap && id === 'puss' ? 'donkey:swapped' : o[id] || id;
    out[id] = g.spawn(id, cast, spots[id] || [...g.world.spot(at, 0.4), at[3]], { ...(o.swap && (id === 'donkey' || id === 'puss') ? swapOpts(id) : {}), ...(o.each || {}) });
    if (o.follow !== false) out[id].follow(L, { side: def[id][0] < 0 ? -1 : 1, gap: id === 'artie' || id === 'shrek' ? 3 : undefined });
  }
  return out;
}
const swapOpts = id => ({ name: id === 'donkey' ? 'Donkey' : 'Puss in Boots', data: { voice: id, swapped: true } });
// The body-swapped pair: actor `donkey` is Donkey's mind in the cat's body, `puss` the reverse.
export const swapped = (g, id, at, o = {}) => { const s = swapOpts(id); return g.spawn(id, id === 'donkey' ? 'puss:swapped' : 'donkey:swapped', at, { ...s, ...o, data: { ...s.data, ...o.data } }); };
export const swapHero = (g, id, at, o = {}) => { const a = swapped(g, id, at, { team: 'hero' }); return g.possess(a, o); };

export function face(a, b, now = true) { a.turn(b, now); b.turn(a, now); }
export function lookAll(list, t) { for (const a of list) if (a && a !== t) a.look(t); }
export function turnAll(list, t, now) { for (const a of list) if (a && a !== t) a.turn(now || typeof t === 'number' ? t : yawTo(a.pos, a.g.where(t).pos), now); }
export function react(list, clip, o = {}) { list.forEach((a, i) => { if (!a) return; const go = () => { if (a.removed) return; if (clip) a.anim(Array.isArray(clip) ? clip[i % clip.length] : clip); if (o.face) a.emote(o.face); if (o.base) a.pose(o.base); }; if (o.stagger) a.g.after(i * o.stagger, go); else go(); }); }
export function sit(a, seat = 0.45, base = 'sit') { a.data.seat = seat; a.pose(base); return a; }
export function lie(a, base = 'lie', seat = 0) { a.data.seat = seat; a.pose(base); return a; }
export function stand(a, base = 'idle') { delete a.data.seat; a.stopAnim(); a.pose(base); if (a.mode === 'fixed' && !a.mount) a.mode = 'ground'; return a; }
export function hold(a, at, base) { a.stop(); a.leader = null; a.mode = 'fixed'; if (at) a.place(at); if (base) a.pose(base); return a; }
export function free(a, base = 'idle') { if (a.mount) a.attach(null); a.mode = 'ground'; a.pitch = a.roll = 0; a.ctrl = a === a.g.player ? a.ctrl : null; a.pose(base); a.stopAnim(); const gr = a.g.world.ground(a.pos[0], a.pos[1] + 0.5, a.pos[2]); if (gr) a.pos[1] = gr.y; return a; }
// Bring stragglers next to the leader before a scene.
export function gather(g, list, lead = g.player, max = 7) { list.forEach((a, i) => { if (!a) return; a.follow(null); if (a.distTo(lead) > max) a.place(g.world.spot(lead.at(i % 2 ? 1.6 : -1.6, 0, -1 - i * 0.4), a.radius), lead.yaw); }); }
export function heel(list, lead) { list.forEach((a, i) => a && a.follow(lead, { side: i % 2 ? 1 : -1 })); }
// Walk and don't wait forever.
export const go = (a, t, o = {}) => a.go(t, { timeout: 8, ...o });
export const run = (a, t, o = {}) => a.go(t, { run: true, timeout: 8, ...o });
// Glide an actor or prop along points regardless of collision.
export function glide(g, who, pts, dur, o = {}) {
  const isA = !!who.uid, P = [o.from ? pos(g, o.from) : [...who.pos], ...pts.map(p => pos(g, p))];
  if (isA) { who.stop(); who.leader = null; who.mode = 'fixed'; if (o.base) who.pose(o.base); }
  let prev = P[0];
  return g.tween(dur, u => { const p = P.length > 2 ? spline(P, u) : mix3(P[0], P[1], u); if (o.face !== false && dist2(p, prev) > 1e-3) { const y = yawTo(prev, p); if (isA) who.yaw = y; else who.rot[1] = who.yaw = y; } if (isA) who.speed = o.speed ?? (g.dt ? dist(p, prev) / g.dt : 0); who.pos = p; prev = p; }, o.ease || linear)
    .then(r => { if (isA) { who.speed = 0; if (!o.stay) who.mode = 'ground'; } else who.sync(); return r; });
}
// Knock someone flying, comically.
export async function fling(g, a, to, o = {}) { g.fx('hit_heavy', { pos: a.chest }); g.sfx(o.sfx || 'punch_heavy', { at: a }); a.anim('launched', { hold: true }); await g.leap(a, to, o.dur || 0.9, { arc: o.arc ?? 2.5, spin: o.spin ?? 1, face: false }); g.fx('land_dust', { pos: [...a.pos] }); g.sfx('body_fall', { at: a }); a.anim('knockdown', { hold: true, from: 0.7 }); if (o.stars !== false) g.fx('ko_stars', { actor: a }); }
export function bonk(g, a, o = {}) { g.fx('bonk', { pos: a.top }); g.sfx('bonk', { at: a }); a.anim(o.clip || 'bonk'); if (o.stars) g.fx('ko_stars', { actor: a }); }
export function poof(g, a, show = false, fx = 'poof') { g.fx(fx, { pos: a.chest, scale: clamp(a.height / 1.6, 0.5, 2) }); g.sfx(fx === 'poof' ? 'poof' : 'magic', { at: a }); a.show(show); }
// Background life: wander between spots or fidget.
export function wander(g, a, spots, o = {}) { g.bg(async () => { let i = 0; await g.wait(g.rand() * 2); while (!a.removed) { await a.walk(spots[i++ % spots.length], { speed: o.speed || 1.3, timeout: 20 }); if (o.anim) a.anim(g.rand.pick([].concat(o.anim))); await g.wait(g.rand.range(1.5, 4)); } }); return a; }
export function fidget(g, list, clips = ['look_around', 'shrug', 'laugh', 'nod', 'point'], every = 3) { g.bg(async () => { for (;;) { await g.wait(every * g.rand.range(0.5, 1.5)); const a = g.rand.pick(list); if (a && !a.removed && !a.act && !a.speaking && a.visible) a.anim(g.rand.pick(clips)); } }); }
// Extras who scatter when the player comes near.
export function shy(g, list, o = {}) { const r = o.r || 5; return g.every(() => { const p = g.player; if (!p || g.cine) return; for (const a of list) { if (a.data.fled || a.removed || a.distTo(p) > r) continue; a.data.fled = true; const y = yawTo(p.pos, a.pos) + g.rand.range(-0.6, 0.6), to = o.to ? g.rand.pick(o.to) : g.world.spot([a.pos[0] + Math.sin(y) * 9, a.pos[1], a.pos[2] + Math.cos(y) * 9]); a.emote('fear'); g.bg(async () => { a.anim('startle', { dur: 0.5 }); if (g.rand() < 0.3) g.sfx('gasp', { at: a, vol: 0.5 }); await g.wait(0.35); await a.run(to, { gait: 'panic_run', timeout: 5 }); a.pose(o.after || 'cower'); a.turn(p); }); } }); }

// ------------------------------------------------------------------ props
let seq = 0;
// A prop drawn by the quest kit. name is a kit/props.js or Blender model.
export const thing = (g, name, at, o = {}) => { const [file, make] = name.includes('/') ? name.split('/') : [undefined, name]; return g.addProp(o.id || `q${make}${++seq}`, { at, kind: o.kind || make, model: 'q', ...o, data: { make, ...(file ? { file } : {}), ...(o.v !== undefined ? { v: o.v } : {}), ...o.data } }); };
// Breakable kit props with coins.
const BRK = { barrel: [[0.75, 1, 0.75]], crate: [[0.9, 0.9, 0.9]], vase: [[0.5, 0.8, 0.5], 'stone', 'pottery_break'], pot: [[0.5, 0.5, 0.5], 'stone', 'pottery_break'], urn: [[0.8, 1.1, 0.8], 'stone', 'pottery_break'], hay: [[1.3, 0.7, 0.8], 'grass', 'rip', 'straw'], dummy: [[0.7, 1.8, 0.7]], stool: [[0.45, 0.5, 0.45]], chair: [[0.5, 1, 0.5]], sack: [[0.6, 0.7, 0.6], 'grass', 'rip', 'dust'], leafpile: [[1.4, 0.6, 1.4], 'leaves', 'rip', 'leaves'], bottles: [[0.8, 1.2, 0.6], 'glass', 'glass_break'], pumpkin: [[0.7, 0.6, 0.7], 'wood', 'splat', 'food_splat'], gifts: [[0.8, 0.9, 0.8], 'wood', 'rip', 'confetti'] };
export function smashables(g, spots, kinds = ['crate', 'barrel'], o = {}) { return spots.map((s, i) => { const k = kinds[i % kinds.length], p = pos(g, s), [size, mat = 'wood', breakSfx, breakFx] = BRK[k] || [[1, 1, 1]]; return g.addProp(`brk${++seq}`, { kind: k, model: 'q', data: { make: k }, pos: p, yaw: i * 1.3, size, solid: true, cam: false, breakable: true, coins: 3, mat, breakSfx, breakFx, ...o }); }); }
export function trail(g, pts, n = 4, o) { for (let i = 1; i < pts.length; i++) { const a = pos(g, pts[i - 1]), b = pos(g, pts[i]); for (let k = 0; k < n; k++) { const p = mix3(a, b, (k + 0.5) / n); if (!o?.arc) { const gr = g.world.ground(p[0], p[1] + 2, p[2]); if (gr) p[1] = gr.y; } else p[1] += o.arc * Math.sin((k + 0.5) / n * Math.PI); g.pickup(p); } } }
// Rope or chain between points or actor ids. Move its ends through prop.data.a / b.
export const rope = (g, a, b, o = {}) => g.addProp('rope' + ++seq, { model: 'q', pos: [0, 0, 0], data: { make: 'rope', a, b, ...o } });
export const marker = (g, at, r = 1.5, col) => g.addProp('mk' + ++seq, { model: 'q', at, size: [r * 2, 0.1, r * 2], data: { make: 'ring', u: 1, col } });
// Optional bit of fun in the world.
export function extra(g, at, label, fn, o = {}) { return g.usable(at, label, async () => { await fn(g); if (o.score !== 0) g.score(o.score || 25, 'extra'); }, { once: true, r: o.r || 2.4 }); }
export async function note(g, title, text, dur = 4) { const s = g.screen({ kind: 'note', title, text }); g.sfx('paper', { vol: 0.6 }); await g.wait(g.dur(dur, 0.2)); if (g.ui.screen === s) g.screen(null); }

// ------------------------------------------------------------------ camera
// Fixed or moving shot. In portrait the camera backs off so the subject survives, or widens its lens when a wall is in the way.
// `also` names a second subject that a portrait frame should keep in view. Outside cutscenes a portrait shot
// raises its subject into the clear band above the thumbs (`lift`, as a fraction of the screen).
export function shot(g, p, look, o = {}) {
  let L = Array.isArray(look) && look.length >= 3 ? look.slice(0, 3) : g.cam.pt(look);
  if (o.also && g.aspect < 1) { L = mix3(L, g.where(o.also).actor?.chest || g.cam.pt(o.also), 0.6); look = L; }
  const k = g.aspect < 1 ? (o.tall ?? (o.also ? 1.5 : 1.25)) : 1; let got = k;
  const back = (q, l) => {
    if (k === 1) return q; const d = dist(q, l) || 1, dir = [0, 1, 2].map(i => (q[i] - l[i]) / d), hit = g.world.raycast(q, dir, d * (k - 1) + 0.3, 'cam');
    const kk = hit ? Math.max(1, 1 + (hit.t - 0.3) / d) : k; got = Math.min(got, kk); return mix3(l, q, kk);
  };
  const P0 = back(p, L), to = o.to ? { pos: back(o.to, o.look2 || L), look: o.look2, fov: o.fov2 } : o.push ? { pos: mix3(P0, L, o.push) } : undefined;
  const fov = Math.min(80, (o.fov || 45) * (k / got)), lift = g.aspect < 1 && Array.isArray(look) ? o.lift ?? (g.cine ? 0 : TUNE.tallLiftFrac) : 0;
  const aim = (q, l) => (lift ? [l[0], l[1] - lift * 2 * dist(q, l) * Math.tan(viewFov(fov, g.aspect) * Math.PI / 360), l[2]] : l);
  if (lift && to?.look) to.look = aim(to.pos, to.look);
  return g.cam.shot({ pos: P0, look: Array.isArray(look) ? aim(P0, L) : look, fov, to, dur: o.dur || (to ? 5 : 0), blend: o.blend, linear: o.linear ?? !o.to, aperture: o.aperture ?? 0.25, roll: o.roll, track: o.track });
}
// Shot placed in an actor's frame: right, up, forward.
export const shotOn = (g, a, r, u, f, o = {}) => shot(g, a.at(r, u, f), o.look || a.at(0, o.h ?? a.height * 0.75, 0), { track: false, ...o });
// Is another actor standing between the lens and the subject?
function blocked(g, subj, skip) {
  const c = g.cam.pos, e = subj.eye, dx = e[0] - c[0], dz = e[2] - c[2], l2 = dx * dx + dz * dz || 1;
  for (const o of g.actors.values()) {
    if (o === subj || o === skip || !o.visible || o.removed) continue;
    const t = ((o.pos[0] - c[0]) * dx + (o.pos[2] - c[2]) * dz) / l2; if (t < -0.1 || t > 0.9) continue;
    const y = lerp(c[1], e[1], clamp(t)); if (y > o.pos[1] + o.height + 0.1 || y < o.pos[1] - 0.2) continue;
    if (Math.hypot(o.pos[0] - c[0] - dx * t, o.pos[2] - c[2] - dz * t) < o.radius + 0.25) return true;
  }
  return false;
}
// Where an actor is facing, or will face once a turn under way ends.
const heading = (g, a) => { const t = a.faceTarget; return t == null ? a.yaw : typeof t === 'number' ? t : yawTo(a.pos, g.where(t).pos); };
// Finish a turn toward someone without staying tied to them after the scene.
const settleTurn = (g, a) => { if (a.faceTarget != null && typeof a.faceTarget !== 'number') a.faceTarget = heading(g, a); };
// Frame an actor, swinging round anyone in the way.
export function frame(g, a, kind = 'medium', o = {}) {
  a = g.actor(a); if (!a) return;
  // Cross-legged people sit taller than the simulation guesses. Lift the guess while the shot is worked out.
  const low = [a, g.actor(o.from)].filter((x, i, l) => x && l.indexOf(x) === i && x.base === 'sit_floor' && x.body !== 'quad' && x.body !== 'ogre' && !x.data.seat);
  if (!low.length) return frame1(g, a, kind, o);
  for (const x of low) x.data.seat = x.height * 0.1;
  try { return frame1(g, a, kind, o); } finally { for (const x of low) x.data.seat = 0; }
}
function frame1(g, a, kind, o) {
  const base = { dur: 4, push: 0.05, ...o }, side = base.side ?? 1, from = g.actor(base.from);
  // Riders and carried actors have their origin at the pelvis, so frame them by hand.
  if (a.mount || a.base === 'ride' || a.base === 'carried' || a.base === 'ride_gallop') {
    const e = a.at(0, a.height * 0.42, 0), k = a.frame, d = ({ ecu: 0.8, close: 1.5, medium: 2.8, low: 3, high: 4, full: 5, wide: 9 }[kind] || 2.8) * k * (o.zoom ?? 1);
    const yaw = (from && from !== a ? yawTo(a.pos, from.pos) : a.yaw) + (o.angle ?? 0.4 * side), look = up(e, kind === 'close' || kind === 'ecu' ? -0.05 : -0.3 * k);
    return shot(g, local(look, yaw, 0, kind === 'low' ? -0.8 : kind === 'high' ? 1.5 : 0.1, d), look, { fov: 36, dur: base.dur, push: base.push, aperture: 0.5 });
  }
  if (kind === 'ots' && from && (from.frame > a.frame * 1.2 || from.mount)) kind = 'medium';
  if (base.zoom === undefined) base.zoom = kind === 'close' ? (a.body === 'quad' ? 1.6 : a.body === 'small' ? 1.5 : a.body === 'ogre' ? 1.3 : 1.15) : a.body === 'quad' && kind === 'medium' ? 1.25 : a.body === 'small' && kind === 'medium' ? 1.2 : undefined;
  // Keep the lens on the face side, allowing for a turn still under way and for a listener standing behind the subject.
  const still = !a.goal && !a.path, has = from && from !== a, face = still ? heading(g, a) : a.yaw;
  const off2 = has ? wrap(yawTo(a.pos, from.pos) - face) : 0, lim = a.base.startsWith('sit') ? 1.3 : 1.0;
  const free1 = still && !a.base.startsWith('lie'), behind = free1 && Math.abs(off2) > lim;
  if (behind && kind === 'ots') kind = 'medium';
  const one = (k, t = {}) => {
    const q = { ...base, ...t };
    if (free1 && k !== 'two' && k !== 'ots') {
      const ang = q.angle ?? ({ close: 0.35, ecu: 0.25, wide: 0.6 }[k] ?? 0.5) * (q.side ?? 1), reach = Math.max(0.9, Math.abs(ang));
      const rel = behind ? clamp(Math.sign(off2) * 0.25 + ang * 0.8, -reach, reach) : o.angle !== undefined ? off2 + ang : clamp(off2 + ang, -Math.max(1.05, reach), Math.max(1.05, reach));
      q.angle = has ? rel - off2 : rel + wrap(face - a.yaw);
    }
    return g.cam.frame(a, k, q);
  };
  let p = one(kind);
  const skip = kind === 'ots' || kind === 'two' ? from : null;
  if (o.angle !== undefined || !blocked(g, a, skip)) return p;
  const tries = kind === 'ots' || kind === 'two' ? [[kind, { side: -side }], ['medium', { side }], ['medium', { side: -side }]] : [[kind, { side: -side }], [kind, { angle: 0.15 * side }], [kind, { angle: 0.9 * side }], [kind, { angle: -0.9 * side }], [kind, { angle: 1.3 * side }]];
  for (const [k, t] of tries) { p = one(k, t); if (!blocked(g, a, k === 'ots' || k === 'two' ? from : null)) return p; }
  return one(kind);
}

// ------------------------------------------------------------------ dialogue
const ids = (g, x) => (Array.isArray(x) ? x : g.lines[x] ? [x] : g.group(x));
export const span = (g, group, a = 1, b = 99) => g.group(group).filter(id => { const n = +id.split('.').pop(); return n >= a && n <= b; });

// Directed conversation. `dir` maps a line id (or its number) to staging:
//   'close' | ['ots', side] | {cam, on, side, angle, from, anim, to, turn, pre(), post(), with(), wait, face, shot:[pos,look,o], all:[actors], react:[[actor, clip, face]]}
export async function talk(g, lines, dir = {}, o = {}) {
  const list = ids(g, lines), turned = new Set(); let prev = null, n = o.n || 0;
  const cast = [...new Set(list.map(i => { const l = g.lineDef(i); return l.vo ? null : g.speaker(l); }).filter(Boolean))];
  const kinds = o.kinds || ['medium', 'close', 'ots', 'medium', 'two', 'close'];
  for (const id of list) {
    let d = dir[id] ?? dir[id.split('.').pop()] ?? {};
    if (typeof d === 'string') d = { cam: d }; else if (Array.isArray(d)) d = { cam: d[0], side: d[1] }; else if (typeof d === 'function') d = { with: d };
    const l = g.lineDef(id), a = l.vo ? null : g.speaker(l, d.actor ? { actor: d.actor } : {});
    if (d.pre) await d.pre(g, a);
    const other = g.actor(d.to) || (l.to && g.actor(l.to)) || (o.with && a && g.actor(o.with[a.id])) || (prev && prev !== a ? prev : cast.find(c => c !== a)) || (a !== g.player ? g.player : null);
    if (a && other && other !== a && o.look !== false && d.look !== false) { a.look(other); other.look(a); if (d.turn ?? o.turn) { if (!a.base.startsWith('sit') && !a.base.startsWith('lie')) { a.turn(other); turned.add(a); } } }
    if (d.face && a) a.emote(d.face);
    const dur = g.lineDur(l) + 0.4;
    if ((o.cam ?? g.cine) && !g.skipping) {
      const subj = g.actor(d.on) || a;
      if (d.shot) shot(g, d.shot[0], d.shot[1], { dur, push: 0.04, ...d.shot[2] });
      else if (d.all) g.cam.frameAll(d.all, { yaw: d.yaw, up: d.up ?? 0.15, dur });
      else if (subj && d.cam !== 'keep' && !(o.keep && !d.cam)) {
        let kind = d.cam || l.cam || kinds[n % kinds.length]; const from = g.actor(d.from) || (subj === a ? other : a);
        if ((kind === 'ots' || kind === 'two') && (!from || from === subj || dist(subj.pos, from.pos) > 7 || (!d.cam && Math.max(subj.frame, from.frame) / Math.min(subj.frame, from.frame) > 2.2))) kind = 'medium';
        frame(g, subj, kind, { from: d.front ? null : from, side: d.side ?? o.side ?? 1, angle: d.angle, zoom: d.zoom, dur, push: d.push ?? 0.06 });
      }
    }
    n++;
    for (const [who, clip, f, delay] of d.react || []) { const r = g.actor(who); if (r) g.after(delay ?? 0.5, () => { if (clip) r.anim(clip); if (f) r.emote(f); }); }
    if (d.with) g.bg(() => d.with(g, a));
    await g.say(id, { gap: o.gap ?? (g.quick ? 0 : 0.22), anim: d.anim, actor: d.actor, to: d.to && g.actor(d.to) ? g.actor(d.to).id : undefined });
    if (d.post) await d.post(g, a);
    if (d.wait) await g.wait(d.wait);
    if (a) prev = a;
  }
  for (const c of turned) settleTurn(g, c);
  if (o.look !== false && !o.keepLook) for (const c of cast) c.look(null);
}

// Lines spoken over play, queued so they never cut each other off.
export function chat(g, lines, o = {}) {
  const Q = queue(g); for (const id of ids(g, lines)) Q.push(id, o);
  return Q.idle();
}
function queue(g) {
  if (g._q && g._q.gen === g.gen) return g._q;
  const Q = g._q = { gen: g.gen, items: [], busy: false, waiters: [] };
  Q.push = (id, o) => { Q.items.push([id, o]); if (!Q.busy) run(); };
  Q.idle = () => (Q.busy ? g.promise(r => Q.waiters.push(r)) : g.promise(r => r(true)));
  Q.clear = () => { Q.items.length = 0; };
  const run = () => { Q.busy = true; g.bg(async () => { while (Q.items.length) { const [id, o] = Q.items.shift(); if (o.delay) await g.wait(o.delay); while (g.line) await g.wait(0.1); o.before?.(id); await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.25, anim: o.anim, to: o.to }); o.after?.(id); } Q.busy = false; for (const w of Q.waiters.splice(0)) w(true); }); };
  return Q;
}
export const hush = g => { if (g._q?.gen === g.gen) g._q.clear(); g.endLine(); };
export const spoken = g => (g._q?.gen === g.gen ? g._q.idle() : g.promise(r => r(true)));
// Run play with chatter over it; afterwards let the remaining lines finish (or drop them).
export async function over(g, lines, play, o = {}) { chat(g, lines, o); const r = await play; if (o.drop) hush(g); else await spoken(g); return r; }
// Drip lines out one per call: const next = drip(g, 'fight'); next();
export function drip(g, lines, o = {}) { const l = [...ids(g, lines)]; const f = () => { if (l.length) chat(g, [l.shift()], o); return l.length; }; f.left = () => l.length; f.rest = () => chat(g, l.splice(0), o); return f; }
// Drip on a clock while something runs.
export function dripEvery(g, lines, sec, o = {}) { const f = drip(g, lines, o); let t = o.first ?? sec * 0.5; const stop = g.every(dt => { if ((t -= dt) <= 0) { t = sec; if (!f()) stop(); } }); return stop; }

// A cutscene that also silences leftover chatter. The hero finishes any turn before control returns.
export const scene = async (g, fn, o = {}) => {
  if (o.drop) hush(g); else await spoken(g);
  return g.scene(async () => { await fn(g); const p = g.player; if (p && p.faceTarget != null && !p.goal) p.turn(heading(g, p), true); }, o);
};
// Opening: narrator over a moving establishing shot.
export async function opening(g, line, p, look, to, o = {}) {
  g.post.fade = 1; g.fadeIn(1.2);
  await g.scene(async () => { const d = g.lineDur(g.lineDef(line)) + 1; shot(g, p, look, { to, dur: d, fov: 50, aperture: 0, ...o }); o.during?.(); await g.wait(0.5); await g.say(line); await g.wait(0.3); if (o.then) await o.then(); });
}

// ------------------------------------------------------------------ choices
// One round from the ask/yes/no convention. A poor answer is heard, then the player tries again.
export async function win(g, n, o = {}) {
  const ask = o.ask || `ask${n}.1`, yes = o.yes || `yes${n}`, no = o.no || `no${n}`, Y = ids(g, yes), Nn = ids(g, no);
  const who = o.who ? g.actor(o.who) : g.speaker(g.lineDef(ask)), me = g.speaker(g.lineDef(Y[0]));
  const cam = (a, k = 'medium') => { if (o.cam !== false && a) frame(g, a, k, { from: a === me ? who : me, side: o.side ?? 1, dur: 4, push: 0.05 }); };
  if (who && me) { who.look(me); me.look(who); }
  if (o.ask !== null) { cam(who, 'medium'); o.onAsk?.(); await g.say(ask); }
  let tries = 0;
  for (;;) {
    const opts = [{ line: Y[0], value: 1 }, ...(tries ? [] : [{ line: Nn[0], value: 0 }])];
    if (!tries && (n + (o.flip || 0)) % 2) opts.reverse();
    if (o.cam !== false && me) frame(g, me, who && Math.max(me.frame, who.frame) / Math.min(me.frame, who.frame) < 2 ? 'ots' : 'medium', { from: who, side: o.side ?? 1 });
    const v = await g.choose(opts, { prompt: o.prompt || '', auto: opts.findIndex(x => x.value === 1) });
    if (v === 1) break;
    tries++; g.sfx('prompt_miss', { vol: 0.5 });
    if (who) { who.anim('shake_head'); cam(who, 'close'); }
    o.onNo?.();
    for (const id of Nn.slice(1)) await g.say(id, { gap: 0.2 });
    if (o.once) return false;
  }
  g.sfx('prompt_hit', { vol: 0.6 }); g.score(tries ? 50 : 150, 'choice');
  if (who) { who.anim(o.yesAnim || 'nod'); g.fx('sparkle', { pos: who.top }); }
  o.onYes?.();
  for (const id of Y.slice(1)) { const a = g.speaker(g.lineDef(id)); if (a && o.cam !== false) frame(g, a, 'close', { from: a === who ? me : who, side: o.side ?? 1, dur: 3 }); await g.say(id, { gap: 0.2 }); }
  who?.look(null); me?.look(null);
  return !tries;
}
// Timed or untimed pick between a good and a bad line. Returns true for good.
export async function pick(g, good, bad, o = {}) {
  const opts = [{ line: good, value: true, text: o.goodText }, { line: bad, value: false, text: o.badText }]; if (o.flip) opts.reverse();
  return g.choose(opts, { prompt: o.prompt, limit: o.limit ? o.limit * TUNE.ease[g.difficulty] : 0, timeout: opts.findIndex(x => !x.value), auto: opts.findIndex(x => x.value) });
}

// ------------------------------------------------------------------ flow
// Hand control to another hero with a short flourish.
export async function become(g, a, o = {}) {
  a = g.actor(a); const old = g.player;
  if (o.fade !== false && old && old !== a && old.distTo(a) > 12) { await g.fadeOut(0.25); g.fadeIn(0.35); }
  a.follow(null); a.stop(); a.turn(null); stand(a); g.possess(a, o);
  if (old && old !== a && o.follow !== false && old.distTo(a) < 30) old.follow(a);
  if (o.banner !== false) { g.banner(o.banner || a.name, o.sub || '', 1.8); g.sfx('whoosh_cine', { vol: 0.5 }); }
  return a;
}
// Quick dip to black to rearrange a scene.
export async function blink(g, fn, d = 0.3) { await g.fadeOut(d); await fn?.(); g.fadeIn(d + 0.1); }
export async function outro(g, d = 1) { await g.wait(0.4); await g.fadeOut(d); }
// A prompt that never blocks the story: returns whether it was hit.
// Control is held while a prompt is up, or the fighter would swallow the press.
async function prompt(g, o) { const was = g.ctrl; if (!g.cine) g.control('none'); const r = await g.qte(o); if (!g.cine && g.ctrl === 'none') g.control(was); return r; }
export const tryQte = async (g, label, o = {}) => (await prompt(g, { label, action: 'attack', retry: false, window: 2.2, ...o })) !== 'miss';
export const mustQte = (g, label, o = {}) => prompt(g, { label, action: 'attack', window: 2.4, ...o });
// Wait until the player does anything or time passes; used for gentle beats.
export const beat = (g, s = 0.6) => g.wait(g.quick ? 0.05 : s);

// Smoothly driven camera for activities.
export function chaseCam(g, fn, o = {}) { let first = true; return g.cam.drive((c, dt, rdt) => { const [p, l, fov = 55] = fn(c); const k = o.k || 6; if (first || !rdt) { c.pos = p; c.look = l; c.fov = fov; first = false; } else { c.pos = damp3(c.pos, p, k, rdt); c.look = damp3(c.look, l, k * 1.5, rdt); c.fov = damp(c.fov, fov, 4, rdt); } c.roll = o.roll ? o.roll() : 0; }, { blend: o.blend ?? 0.6 }); }
export const unfollow = (g, o = {}) => g.cam.follow({ ...(g.heroOpts?.cam || {}), blend: 0.6, ...o });

// Several persuasion rounds with a meter. Rounds are numbers or option objects for win().
export async function persuade(g, who, rounds, o = {}) {
  who = g.actor(who); let n = 0, clean = 0; const label = o.label || `Winning over ${who.name}`;
  g.meter(label, 0.05);
  for (const r of rounds) { const [k, ro] = typeof r === 'object' ? [r.n, r] : [r, {}]; await ro.before?.(); if (await win(g, k, { ...o, ...ro })) clean++; n++; g.meter(label, n / rounds.length); await ro.after?.(); }
  g.meter(null); g.sfx('success', { vol: 0.6 }); return clean;
}
// A gentle choice where every answer is fine. list of [lineId, replyIds?]
export async function gentle(g, list, o = {}) {
  const i = await g.choose(list.map((c, k) => ({ line: [].concat(c)[0], value: k })), { prompt: o.prompt || '', key: o.key, auto: o.auto || 0 });
  const rep = [].concat(list[i]).slice(1); if (rep.length) await talk(g, rep.flatMap(r => ids(g, r)), o.dir || {}, o);
  g.score(50, 'choice'); return i;
}
// Brawl with chatter dripped over it.
export async function fight(g, spec, lines, every = 7) {
  const next = lines ? drip(g, lines) : null; let t = 1.5; const up = spec.update;
  const r = await g.brawl({ ...spec, update: (g2, enc, dt) => { if (next && (t -= dt) <= 0) { t = every; next(); } up?.(g2, enc, dt); } });
  if (next && spec.keepLines) await next.rest();
  return r;
}
// Fight one foe down to a fraction of health, keeping them for the next scene.
export const duel = (g, foe, frac, spec = {}) => { const a = g.actor(foe.actor); return g.brawl({ ...spec, foes: [{ ...foe, floor: frac }, ...(spec.foes || [])], until: (g2, enc) => (a.f && a.hp <= a.maxHp * frac + 0.5) || enc.t > (spec.limit || 90) }); };
export const revive = (g, a) => { if (!a.alive) g.play.revive(a); a.f = null; a.ctrl = null; a.hpFloor = 0; a.team = 'neutral'; a.stopAnim(); a.pose('idle'); return a; };

// Walk-up interaction that plays an animation and waits a moment.
export async function act(g, at, label, o = {}) { await g.use(at, label, { anim: o.anim || 'use', ...o }); if (at != null) g.player.turn(yawTo(g.player.pos, g.where(at).pos)); await g.wait(o.wait ?? 0.45); g.player.turn(null); }
// Collect things drawn with kit models.
export function gatherAll(g, name, items, o = {}) {
  const list = items.map(i => pos(g, i));
  const p = g.game('collect', { kind: o.kind || 'apple', items: list, ...o });
  for (const k of g.pickups.values()) if (k.kind === (o.kind || 'apple') && !k.q && list.some(l => l[0] === k.pos[0] && l[2] === k.pos[2])) { k.q = name; k.v = o.v; k.fit = o.fit; }
  return p;
}
// Keep a prop attached to an actor.
export function carryProp(g, p, a, r = 0, u = 1, f = 0.4, o = {}) { const stop = g.every(() => { p.pos = a.at(r, u, f); p.rot[1] = p.yaw = a.yaw + (o.yaw || 0); }); p.pos = a.at(r, u, f); p.rot[1] = a.yaw + (o.yaw || 0); return stop; }
// Throw a prop along an arc and remove it.
export async function lob(g, name, from, to, o = {}) { const p = thing(g, name, pos(g, from), { v: o.v, data: o.data }); g.sfx('throw', { vol: 0.5 }); await g.leap(p, to, o.dur || 0.6, { arc: o.arc ?? 1.5, spin: 1 }); if (!o.keep) p.remove(); return p; }
// Everyone nearby hops in surprise.
export function startle(g, list) { list.forEach((a, i) => a && g.after(i * 0.07, () => { a.anim('startle'); a.boing(0.4); })); }
export function cheer(g, list, base = 'cheer') { for (const a of list) if (a) { a.pose(base); a.emote('grin'); } }
export const pause = (g, s) => g.wait(g.dur(s, 0.1));
// Place several actors at once: {id: target}
export function arrange(g, map) { for (const [id, t] of Object.entries(map)) { const a = g.actor(id); if (a) { a.follow(null); a.turn(null); a.place(t); } } }
// Walk several actors at once.
export const moveAll = (g, map, o = {}) => g.all(Object.entries(map).map(([id, t]) => go(g.actor(id), t, o)));
// Run fn once when the player comes near.
export function when(g, at, r, fn) { const stop = g.every(() => { if (g.near(at, r)) { stop(); g.bg(fn); } }); return stop; }
export const burst = (g, fx, at, sfx, o = {}) => { g.fx(fx, { pos: Array.isArray(at) && at.length === 3 ? at : pos(g, at), ...o }); if (sfx) g.sfx(sfx, { at, vol: o.vol }); };
// Richer effects where the effects library has them, a plain stand-in otherwise.
const SPARE = { high_note: 'music_notes', teleport: 'magic_burst', fizzle: 'smoke_puff', spell_cast: 'magic_bolt', alert: 'idea' };
export const flourish = (g, name, o = {}) => g.fx(KNOWN.FX.has(name) ? name : SPARE[name] || 'sparkle', o);
// Fireworks that keep going until the beat ends.
export function display(g, c = [0, 18, 0], every = 1.1) { if (KNOWN.EMITTERS.has('fireworks')) return g.emit('fireworks', { pos: [c[0], 0, c[2]] }).stop; let t = 0; return g.every(dt => { if ((t -= dt) <= 0) { t = every; g.fx('fireworks', { pos: [c[0] + g.rand.range(-14, 14), c[1] + g.rand.range(-3, 4), c[2]] }); } }); }
