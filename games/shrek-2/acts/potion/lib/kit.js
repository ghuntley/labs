// Staging helpers shared by the act 2 chapters. Pure simulation.
import { clamp, offset, yawTo, flatDist, mix, lerp } from '../../../core/math.js';
import { T } from './tuning.js';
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

// Layered impact.
export function bonk(g, at, o = {}) {
  const p = g.locate(at), c = p.actor ? p.actor.chest : p.pos;
  g.fx(o.fx || 'bonk', { pos: c, scale: o.scale || 1 }); g.sound(o.sound || 'bonk', { pos: c, rate: 0.94 + g.rand() * 0.12 });
  g.shake(o.shake ?? T.shakeLight); if (o.stop !== 0) g.hitstop(o.stop ?? T.hitStopSec);
}
export function poof(g, at, color) { const p = g.locate(at); g.fx('poof', { pos: p.actor ? p.actor.chest : p.pos, color }); g.sound('poof', { pos: p.pos }); }
export function zap(g, from, to, o = {}) {
  from.play('cast'); g.sound('wand', { at: from });
  const tgt = g.locate(to); g.fx(o.fx || 'wand_bolt', { pos: from.at(0.3, from.height * 0.7, 0.5), to: tgt.actor ? tgt.actor.chest : tgt.pos, color: o.color });
  return g.wait(o.wait ?? 0.45);
}
export function cheer(g, n = 100, text) { g.score(n); g.sound('objective'); if (text) g.toast(text); }

// Cutscene that always leaves actors where the next beat expects them.
export async function cine(g, fn, after) { const r = await g.cinema(fn); after?.(); return r; }

// Camera shot from an offset in a subject's frame.
export function shotOn(g, a, r, u, f, o = {}) {
  const look = o.look || (a.chest ? mix(a.chest, a.eye, 0.5) : up(a.pos, 1));
  const p = a.at(r, u, f), to = o.to ? { pos: a.at(...o.to), look: o.toLook || look } : undefined;
  return cam(g, { pos: p, look, fov: o.fov || 40, dur: o.dur, to, blend: o.blend, blur: o.blur, track: o.track });
}
// Two-shot from the side.
export function twoShot(g, a, b, o = {}) {
  const mid = mix(a.eye, b.eye, 0.5), span = Math.max(1.5, flatDist(a.pos, b.pos)), axis = yawTo(a.pos, b.pos), side = o.side ?? 1;
  const d = (o.dist || Math.max(3.2, span * 1.7)) * (g.aspect < 1 ? 1.35 : 1), look = [mid[0], mid[1] - (o.drop ?? 0.35), mid[2]];
  // Swing around until the view is clear of walls.
  let p, got = -1;
  for (const [s, an] of [[side, 0], [-side, 0], [side, 0.6], [side, -0.6], [-side, 0.6], [-side, -0.6], [side, 1.1], [side, -1.1]]) {
    const q = offset(look, axis + (Math.PI / 2) * s + (o.angle || 0) + an, 0, o.up ?? 0.2, d), v = [q[0] - look[0], q[1] - look[1], q[2] - look[2]], l = Math.hypot(...v), n = v.map(c => c / l);
    const hit = g.world.ray(look, n, l, 'cam'), free = hit ? Math.max(0.5, hit.t - 0.25) : l;
    if (free > got + 0.3) { got = free; p = look.map((c, i) => c + n[i] * free); }
    if (!hit) { got = l; p = q; break; }
  }
  const fov = Math.min(75, (o.fov || 42) * Math.max(1, (d / got) ** 0.8));
  return cam(g, { pos: p, look, fov, dur: o.dur, to: o.dur ? { pos: mix(p, look, o.push ?? 0.1) } : undefined, blend: o.blend });
}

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
  list.forEach(([at, label, run, secret], i) => { items['x' + i] = { at, label, secret, run: typeof run === 'string' ? (g => g.say(run)) : run }; });
  return g.extras(items);
}
// A written aside for wordless secrets.
export async function note(g, title, text, dur = 4) {
  const o = g.overlay({ kind: 'note', title, text }); g.sound('page_turn', { vol: 0.6 });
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

// Camera cut or move. A zero-length shot trips over itself in some engine builds, so give every shot a duration.
export const cam = (g, o) => g.cam.shot({ ...o, dur: o.dur || 0.001 });

// Is another body in the way between the camera and its subject?
function blocked(g, pos, look, skip) {
  const dx = look[0] - pos[0], dz = look[2] - pos[2], L2 = dx * dx + dz * dz || 1;
  for (const o of g.actors.values()) {
    if (!o.visible || o.gone || skip.includes(o) || o.mount || o.height < 0.9) continue;
    const t = clamp(((o.pos[0] - pos[0]) * dx + (o.pos[2] - pos[2]) * dz) / L2);
    if (t > 0.85) continue;
    const y = look[1] + (pos[1] - look[1]) * (1 - t);
    if (y < o.pos[1] || y > o.pos[1] + o.height + 0.2) continue;
    if (Math.hypot(o.pos[0] - pos[0] - dx * t, o.pos[2] - pos[2] - dz * t) < o.radius + 0.25) return true;
  }
  return false;
}

// Wraps a chapter so every scene gets the same small engine safeguards.
export function chapter(def) {
  for (const s of def.scenes) {
    const run = s.run;
    s.run = g => {
      if (!g.cam.potSafe) {
        const shot = g.cam.shot.bind(g.cam); g.cam.potSafe = true;
        g.cam.shot = o => (o.dur ? shot(o) : (shot({ ...o, dur: 0.001, to: o.to }), Promise.resolve(true)));
        // Swing framings around bystanders.
        const frame = g.cam.frame.bind(g.cam);
        g.cam.frame = (subject, kind = 'medium', o = {}) => {
          const a = g.actor(subject); let r = frame(subject, kind, o);
          if (!a || kind === 'two' || !g.cam.shotState) return r;
          const skip = [a, kind === 'ots' && o.from ? g.actor(o.from) : null];
          const bad = () => blocked(g, g.cam.shotState.A.pos, g.cam.shotState.A.look, skip);
          if (!bad()) return r;
          const side = o.side ?? 1, base = o.angle ?? 0.35 * side;
          const tries = kind === 'ots' ? [['ots', { side: -side }], ['medium', { angle: 0.6 * side }], ['medium', { angle: -0.6 * side }]] : [];
          for (const d of [0.5, -0.9, 0.9, -1.3, 1.3]) tries.push([kind === 'ots' ? 'medium' : kind, { angle: base + d * side }]);
          for (const [k, p] of tries) { r = frame(subject, k, { ...o, ...p }); if (!bad()) return r; }
          return frame(subject, kind, o);
        };
      }
      return run(g);
    };
  }
  return def;
}
// Spawn with a mark name, which g.spawn(ref, 'mark') would misread.
export const npc = (g, ref, at, o = {}) => g.spawn(o.id || ref.split(':')[0], ref, at, o);
