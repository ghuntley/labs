// Staging helpers shared by the act 2 chapters. Pure simulation.
import { offset, yawTo, flatDist, mix, angle } from '../../../core/math.js';
import { viewFov } from '../../../core/layout.js';
import { T } from './tuning.js';
import { direct, vantage, fitting, cover, duo, eyes } from './director.js';
export { cover };
import { card } from './ui.js';
export * from '../../../core/math.js';
export { T };

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

// lines('knock', 3, 6) -> ['knock.3', ..., 'knock.6']
export const L = (grp, a, b = a) => Array.from({ length: b - a + 1 }, (_, i) => `${grp}.${a + i}`);

// Point relative to a mark: r right, u up, f forward. Keeps the mark's yaw unless given.
export function rel(g, mark, r = 0, f = 0, u = 0, yaw) {
  const m = typeof mark === 'string' ? g.mark(mark) : mark;
  const p = offset(m, m[3] || 0, r, u, f);
  return [p[0], p[1], p[2], yaw ?? m[3] ?? 0];
}
export const pos = (g, t) => [...g.locate(t).pos];
export const up = (p, u) => [p[0], p[1] + u, p[2]];
export const face = (a, b) => { a.turn(b, true); b.turn(a, true); };
export const faceAll = (list, t) => list.forEach(a => a.turn(t, true));

// A walkable point near p on the same level, for dressing stages owned by others.
export function clear(g, p, r = 0.4, y) {
  const w = g.locate(p), base = y ?? w.pos[1];
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, d = i ? 0.25 * Math.sqrt(i) * 1.6 : 0, x = w.pos[0] + Math.cos(a) * d, z = w.pos[2] + Math.sin(a) * d;
    const gr = g.world.ground(x, base + 0.3, z, 0.3); if (!gr || Math.abs(gr.y - base) > 0.6) continue;
    const q = [x, gr.y, z]; if (!g.world.push([...q], r, 1.6)) return [q[0], q[1], q[2], w.yaw || 0];
  }
  return [w.pos[0], base, w.pos[2], w.yaw || 0];
}

// Add one of act 2's own models.
export const prop = (g, id, model, at, o = {}) => g.addProp(id, { model: 'pot_' + model, at, ...o });

// Background banter that queues instead of cutting itself off.
export function banter(g) {
  const q = []; let busy = false, dead = false;
  const pump = () => {
    if (busy || dead) return; busy = true;
    g.side(async () => {
      while (q.length && !dead) {
        const it = q.shift();
        if (typeof it === 'function') { await it(); continue; }
        if (typeof it === 'number') { await g.wait(it); continue; }
        await g.until(() => !g.line, 6); if (dead) break;
        await g.say(it, { gap: g.quick ? 0 : 0.2 });
      }
      busy = false;
    });
  };
  const B = {
    add(...ids) { for (const i of ids.flat()) q.push(...(typeof i === 'string' && !i.includes('.') ? g.group(i) : [i])); pump(); return B; },
    now(id) { if (!busy && !g.line) B.add(id); return B; },
    get busy() { return busy; },
    flush(max = 12) { return g.until(() => !busy, g.quick ? 3 : max); },
    stop() { dead = true; q.length = 0; g.hush(); },
    drop() { q.length = 0; },
  };
  return B;
}

// Companions trotting behind the hero.
export function pals(g, hero, list) {
  return list.map((ref, i) => {
    const side = i % 2 ? 1.5 : -1.5, a = g.spawn(ref, clear(g, hero.at(side, 0, -1.6 - i * 0.4)), { yaw: hero.yaw });
    a.follow(hero, { gap: 1.8 + i * 0.6, side: side * 0.9 }); return a;
  });
}
// Bring followers to their marks for a conversation.
export function gatherAt(g, pairs, o = {}) {
  return g.all(pairs.map(([a, at]) => {
    a.leader = null; const p = g.locate(at).pos;
    if (flatDist(a.pos, p) > (o.snap ?? 14) || g.skipping) { a.place(at); return null; }
    return a.go(at, { run: o.run ?? flatDist(a.pos, p) > 5, timeout: o.timeout ?? 4 });
  }));
}
// Make sure everyone ends on their mark.
export const settle = pairs => pairs.forEach(([a, at]) => { if (a.distTo(at) > 0.6) a.place(at); });

// The Godmother floats.
export function fairy(g, at, o = {}) {
  const a = g.spawn('godmother', o.look ? `godmother:${o.look}` : 'godmother', at, { mode: 'fly', pose: 'hover', held: { hand_r: 'wand' }, ...o });
  return a;
}
export const glide = (a, to, speed = 3) => a.go(to, { speed, direct: true });

// Perch Puss on a shoulder.
export const perch = (puss, on, seat = 'shoulder_l') => puss.ride(on, seat);

// Hop an actor somewhere.
export async function hop(g, a, to, o = {}) {
  if (a.mount) { const p = [...a.pos]; a.dismount(p); a.pos = p; a.mode = 'fixed'; }
  a.play(o.move || 'leap', { dur: o.dur || 0.7 }); g.sound(o.sound || 'whoosh', { at: a, vol: 0.6 });
  await g.arc(a, to, o.dur || 0.7, { height: o.height ?? 1, land: !o.stay, stay: o.stay });
  if (!o.stay) { g.fx('land_dust', { pos: a.pos, scale: 0.6 }); g.sound('land', { at: a, vol: 0.5 }); }
  if (o.face !== undefined) a.turn(o.face);
}

// Freeze an actor partway through a move, e.g. holding out a bottle.
export function strike(a, name, at = 0.5, o = {}) { a.play(name, { hold: true, ...o }); a.move.t = a.move.dur * at; a.move.speed = 0; return a; }

// Layered impact.
export function bonk(g, at, o = {}) {
  const p = g.locate(at), c = p.actor ? p.actor.chest : p.pos;
  g.fx(o.fx || 'bonk', { pos: c, scale: o.scale || 1 }); g.sound(o.sound || 'bonk', { pos: c, rate: 0.94 + g.rand() * 0.12 });
  g.shake(o.shake ?? T.shakeLight); if (o.stop !== 0) g.hitstop(o.stop ?? T.hitStopSec);
}
export function poof(g, at, color) { const p = g.locate(at); g.fx('poof', { pos: p.actor ? p.actor.chest : p.pos, color }); g.sound('poof', { pos: p.pos }); }
export function zap(g, from, to, o = {}) {
  from.play('cast', { hitAt: 0.2 }); g.sound('wand', { at: from });
  const tgt = g.locate(to), wait = o.wait ?? 0.45;
  // Leaves from the tip of the wand.
  g.fx(o.fx || 'wand_bolt', { actor: from, to: tgt.actor ? tgt.actor.chest : tgt.pos, color: o.color, dur: Math.max(0.25, wait - 0.05) });
  return g.wait(wait);
}
export function cheer(g, n = 100, text) { g.score(n); g.sound('objective'); if (text) g.toast(text); }

// Cutscene that always leaves actors where the next beat expects them.
export async function cine(g, fn, after) { const r = await g.cinema(fn); after?.(); return r; }

// Two-shot from the side, leaning toward a's face.
export const twoShot = (g, a, b, o = {}) => duo(g, a, b, o);

// Fade between stages inside a scene.
export async function cutTo(g, stage, o = {}) { await g.fadeOut(o.out ?? 0.4); g.ui.overlay = null; await g.stage(stage, o); }

// A story brawl with a safety cap so it can never stall.
export async function brawl(g, spec) {
  const { cap = T.brawlCapSec, update, ...rest } = spec;
  return g.brawl({ ...rest, update: (g, F, dt) => {
    update?.(g, F, dt);
    if (F.t > cap * (1 + Math.max(0, F.wave) * 0.5)) for (const f of F.list) if (f.alive && !f.gone && f.team === 'foe') {
      if (rest.until || f.hpFloor > 0) f.hp = Math.max(f.hpFloor || 0, 0.01); else g.play.knockOut(f, g.player);
    }
  } });
}

// Hand control to another actor and give it back later.
export function take(g, a, o = {}) { a.leader = null; a.halt(); a.idle(o.pose || 'idle'); if (a.mode === 'fixed') a.mode = 'ground'; return g.possess(a, { cam: { blend: 0.5 }, ...o }); }

// Optional inspection spots. Each: [at, label, lineOrFn, secret?]
export function extras(g, list) {
  const items = {};
  const clues = [];
  list.forEach(([at, label, run, secret], i) => {
    const clue = secret && { at, t: 1 + i, found: false }; if (clue) clues.push(clue);
    items['x' + i] = { at, label, secret, run: async g => { if (clue) clue.found = true; await (typeof run === 'string' ? g.say(run) : run(g)); } };
  });
  // A faint glint now and then rewards a wandering eye.
  const stop = clues.length ? g.every(dt => { for (const c of clues) if (!c.found && (c.t -= dt) <= 0 && g.free) { c.t = T.glintEverySec; if (g.near(c.at, T.glintRangeM, 6)) g.fx('sparkle', { pos: up(pos(g, c.at), 0.8), scale: 0.5 }); } }) : null;
  const off = g.extras(items);
  return () => { off(); stop?.(); if (g.ui.prompt?.extra) g.ui.prompt = null; };
}
export const label = (g, title, text) => g.overlay({ kind: 'note', title, text, paint: card });
// A written aside for wordless secrets.
export async function note(g, title, text, dur = 4) {
  const o = label(g, title, text); g.sound('page_turn', { vol: 0.6 });
  await g.wait(g.quick ? 0.1 : dur); if (g.ui.overlay === o) g.overlay(null);
}

// Coins scattered in a ring.
export function coinRing(g, c, r, n = 8, o) { const p = pos(g, c); g.coins(Array.from({ length: n }, (_, i) => [p[0] + Math.cos((i / n) * 6.283) * r, p[1], p[2] + Math.sin((i / n) * 6.283) * r]), o); }
export function coinPath(g, pts, per = 4, o) { for (let i = 1; i < pts.length; i++) { const a = pos(g, pts[i - 1]), b = pos(g, pts[i]); g.coins(Array.from({ length: per }, (_, k) => mix(a, b, (k + 0.5) / per)), o); } }

// Keep a prop glued to an actor.
export function attach(g, p, a, r = 0, u = 0, f = 0, yaw = 0) {
  const f1 = () => { p.pos = a.at(r, u, f); p.yaw = a.yaw + yaw; if (p.rot) p.rot[1] = p.yaw; else p.mode = 'fixed'; p.speed = a.speed; };
  f1(); return g.every(f1);
}

// Walk an NPC back and forth forever.
export function patrol(g, a, pts, o = {}) {
  g.side(async () => { let i = 0; while (!a.gone) { await a.go(pts[i++ % pts.length], { speed: o.speed || 1.4, timeout: 30 }); if (o.pose) a.idle(o.pose); await g.wait(o.pause ?? 1.5); a.idle('idle'); } });
  return a;
}

// Browser-only dressing for this scene: calls view/dress.js[name](V, g, args).
export const dress = (g, name, args = {}) => { g.view((V, g) => import('../view/dress.js').then(m => m.run(name, V, g, args))); return args; };
// Background crowd. Returns a handle: h.mood = 'cheer'; h.on = false.
export const crowd = (g, n, o) => dress(g, 'crowd', { n, mood: 'idle', on: true, ...o });

// Wait for the player to press any main button, with a prompt.
export const press = (g, label, action = 'use') => g.use(null, label, { action });

export const vary = g => 0.93 + g.rand() * 0.14;

// Camera cut or move.
export const cam = (g, o) => {
  if (!o.on) return g.cam.shot(o);
  const { on, ...rest } = o, list = [].concat(on);
  if (g.aspect < 1 && list.length > 1 && Array.isArray(rest.pos) && Array.isArray(rest.look)) Object.assign(rest, widen(g, rest, list));
  return g.cam.shot({ ...rest, fit: fitting(list, list.length > 1 ? 'two' : rest.kind || 'medium') });
};
// On tall screens, open the lens until every face of an authored group shot fits.
function widen(g, o, list) {
  const fov = o.fov ?? 40, axis = yawTo(o.pos, o.look), k = viewFov(fov, g.aspect) / fov;
  let half = 0; for (const a of list) { const e = eyes(a); half = Math.max(half, Math.abs(angle(yawTo(o.pos, e) - axis)) + Math.atan(0.25 / Math.max(0.5, flatDist(o.pos, e)))); }
  const need = (2 * Math.atan(Math.tan(Math.min(half, 1.2)) / g.aspect) * 180) / Math.PI / k;
  if (need <= fov) return {};
  const f = Math.min(need, 100 / k, fov * 1.6);
  return { fov: f, to: o.to?.fov ? { ...o.to, fov: o.to.fov * (f / fov) } : o.to };
}
// A cut or move that swings round to a clear view if the asked-for position is blocked.
// `on` names the actor or actors the shot is composed around, so it settles onto their drawn faces.
export function view(g, pos, look, o = {}) {
  const { on, ...rest } = o, L = g.cam.point(look), list = on ? [].concat(on) : null;
  const p = vantage(g, L, pos, list ? { skip: list, ...rest } : rest);
  return g.cam.shot({ fov: 42, ...rest, fit: list ? fitting(list, list.length > 1 ? 'two' : rest.kind || 'medium') : rest.fit, pos: p, look, to: o.to || (o.dur ? { pos: mix(p, L, o.push ?? 0.08) } : undefined) });
}

// Wraps a chapter so every scene gets the same direction.
export function chapter(def) {
  for (const s of def.scenes) {
    const run = s.run;
    s.run = g => { direct(g); return run(g); };
  }
  return def;
}
// Spawn with a mark name, which g.spawn(ref, 'mark') would misread.
export const npc = (g, ref, at, o = {}) => g.spawn(o.id || ref.split(':')[0], ref, at, o);
