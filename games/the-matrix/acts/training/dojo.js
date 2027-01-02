import lines from './lines/dojo.js';
import { A, W, D, TUNE, WHITE, npc, hero, posed, seat, stand, sit, shot, cut, talk, cover, reply, go, use, to, black, shake, face, intercut, watchers, deckCam, move, paired, blow, square, clipOr, eyeOf, aimAt, mix3, lerp, clamp, aside, asidesDone, orbit, single, ch, yawTo, local, fovFor } from './lib.js';
import { timing, struggle, hud } from './play.js';
import { plan, fitLine, write, MONO } from './hud.js';

const NEO = 'neo:dojo', MOR = 'morpheus:dojo';
const pair = (g, kit = 'trainee') => { const neo = hero(g, NEO, 'neo', { kit }); const mor = npc(g, MOR, 'morpheus'); return [neo, mor]; };
const wide = (g, dur = 4) => shot(g, [-7.4, 1.05, 0], [7, 1.7, 0], dur, [-7.0, 1.05, 0], 34, { aperture: 0.2, tall: { keep: [g.player, g.actor('morpheus')], swing: 0.9, pull: 2 } });
// Close on an exchange: from the entrance side and a little round toward one fighter, framed from the knees up.
const duel = (g, a, b, o = {}) => {
  const m = mix3(a.pos, b.pos, o.bias ?? 0.5), ax = yawTo(a.pos, b.pos), side = o.side ?? (Math.cos(ax) > 0 ? -1 : 1), yaw = ax + side * (Math.PI / 2 + (o.turn ?? 0.35)), r = o.r ?? 3.6, h = o.h ?? 1.25, y = o.y ?? 1.3;
  const at = (k, s = 0) => local(m, yaw + s, 0, y + (o.up ?? 0), r * k);
  return shot(g, at(1), [m[0], h, m[2]], o.dur ?? 2, at(0.93, o.swing ?? 0.12), fovFor(o.size ?? 1.25, r), { aperture: 0.6, roll: o.roll || 0, tall: { keep: [a, b], swing: 0.8, pull: 2 } });
};
// A composed single: stand `a` at `at`, look at them along bearing `view` (the direction the camera
// faces, as a yaw) and turn them `turn` radians off the lens (+ turns the face toward screen right).
function mark(g, a, at, view, o = {}) {
  const back = view + Math.PI, d = o.d ?? 2.0;
  a.stop(); a.place([at[0], 0, at[1], back + (o.turn ?? 0)]);
  // Whoever else is in the hall steps out of the line of sight.
  const e = eyeOf(a), pos = local(e, back, 0, o.up ?? 0, d);
  for (const b of g.actors.values()) if (b !== a && b.visible) { b.stop(); b.place([...local(pos, view, 0, -pos[1], -1.6), view]); }
  a.look(local(e, back + (o.gaze ?? (o.turn ?? 0) * 1.3), 0, o.gazeUp ?? 0, 2));
  return single(g, a, pos, o.h ?? 0.45, { world: true, dur: o.dur ?? 5, x: o.x ?? 0, eyes: o.eyes ?? 0.1, push: o.push ?? 0.05, light: o.light, aperture: o.aperture ?? 0.75 });
}
// Compositions taken from the film's coverage of the hall: [where, bearing, options].
const SHORT = { side: 'short' }, BACKLIT = { key: 1.7, fill: 0.2, angle: 55 };
const MARKS = {
  // Neo beneath the great beam of the shaded gallery, a post beside him.
  neoBeam: [[1.6, 1.2], 0.55, { turn: -0.3, x: 0.25, up: -0.26, d: 1.6, h: 0.46, eyes: 0.12, light: SHORT }],
  neoBeam2: [[2.8, 0.8], 0.5, { turn: -0.4, x: 0.2, up: -0.22, d: 1.9, h: 0.62, eyes: 0.16, light: SHORT }],
  neoShrine: [[2.0, -0.5], 1.2, { turn: -0.3, x: 0.25, up: -0.26, d: 1.7, h: 0.52, eyes: 0.12, light: SHORT }],
  // Morpheus from below, lit screens on one side and the shrine corner on the other.
  morLow: [[3.0, -1.0], 2.35, { turn: 0.3, x: -0.3, up: -0.3, d: 1.8, h: 0.7, eyes: 0.24 }],
  morClose: [[2.5, -1.5], 2.2, { turn: 0.25, x: -0.28, up: -0.25, d: 1.6, h: 0.48, eyes: 0.14 }],
  morWide: [[2.5, -1.5], 2.25, { turn: 0.2, x: -0.25, up: -0.4, d: 2.3, h: 1.1, eyes: 0.24 }],
  morShrine: [[3.5, -2.0], 2.0, { turn: 0.3, x: -0.3, up: -0.3, d: 1.8, h: 0.7, eyes: 0.22 }],
  // Morpheus square to the lens before the shaded screens, as when he lectures.
  morFront: [[-1.0, 0.0], 2.95, { turn: -0.1, x: 0.3, up: -0.3, d: 3.0, h: 1.1, eyes: 0.3, light: BACKLIT }],
  morMid: [[-0.6, 0.6], 0.12, { turn: 0.12, x: 0.12, up: -0.3, d: 2.3, h: 0.8, eyes: 0.22 }],
  morDown: [[-1.5, 1.5], 0.5, { turn: -0.15, x: 0.25, up: -0.55, d: 1.6, h: 0.55, eyes: 0.1, gazeUp: -0.4 }],
  morTight: [[-1.0, 0.5], 0.2, { turn: 0.3, x: -0.1, up: -0.05, d: 1.8, h: 0.34, eyes: 0.12 }],
  // Neo from above, kneeling before the lit screens.
  neoKneel: [[1.0, -2.6], 3.0, { turn: 0.4, x: -0.3, up: 0.15, d: 1.8, h: 0.6, eyes: 0.12, gazeUp: 0.5, light: BACKLIT }],
  neoKneel2: [[1.0, -2.6], 3.1, { turn: 0.35, x: -0.25, up: 0.12, d: 1.7, h: 0.48, eyes: 0.1, gazeUp: 0.5, light: BACKLIT }],
  // The parting: long lens, frontal, the screens soft behind.
  neoDoor: [[-2.4, 0.8], 3.05, { turn: -0.1, x: 0.3, up: 0.5, d: 3.0, h: 0.42, eyes: 0.08, aperture: 1, light: BACKLIT }],
  morDoor: [[2.2, -0.8], 0.1, { turn: 0.1, x: -0.2, up: 0.2, d: 2.8, h: 0.48, eyes: 0.1, aperture: 1 }],
};
const take = (g, a, name, o) => { const [at, view, m] = MARKS[name]; return mark(g, a, at, view, { ...m, ...o }); };
// Coverage for `talk` and `reply` from those compositions: {line or speaker: mark, or [mark, share of the line, next mark]}.
const composed = plan => ({ look: false, frame(g, a, other, kind, o) {
  const p = plan[o.id] ?? plan[a.id];
  if (!p) return cover(g, a, other, kind, o);
  const [m, f, n] = Array.isArray(p) ? p : [p];
  take(g, a, m, { dur: o.dur });
  if (n) { const s = g.cam.s; g.after(g.lineDur(g.lines[o.id]) * f, () => { if (g.cam.s === s && g.cine) take(g, n.startsWith('neo') ? g.player : g.actor('morpheus'), n, { dur: o.dur }); }); }
} });
const say = (g, list, plan) => talk(g, list, composed(plan));
const reset = (neo, mor, gap = 2.2) => square(neo, mor, [0, 0, 0], gap, 0);
// The classic line-up: Morpheus on the left of the wide shot, Neo on the right.
const standoff = (neo, mor, gap = 3.8) => square(neo, mor, [0.8, 0, 0], gap, Math.PI);
const stances = (g, neo, mor) => { neo.pose(clipOr(g, 'stance_wide', 'fight_idle')); mor.pose('fight_idle_b'); };
const HEAVY = new Set(['kick_side', 'sweep', 'uppercut', 'kick_spin', 'flurry', 'hammer', 'kick_axe', 'charge_punch', 'one_inch', 'ground_pound', 'flying_kick', 'air_spike', 'wall_kick']);

// Invisible walls around the mat while sparring, so the duel stays clear of the posts.
function ring(g) {
  const [x0, x1, z] = TUNE.ringBox;
  return [[x0 - 0.5, 0, 1, 2 * z + 2], [x1 + 0.5, 0, 1, 2 * z + 2], [(x0 + x1) / 2, z + 0.5, x1 - x0 + 2, 1], [(x0 + x1) / 2, -z - 0.5, x1 - x0 + 2, 1]].map(([x, zz, sx, sz]) => g.world.add({ box: [x, 2, zz, sx, 4, sz], clip: true }));
}

// One sparring lesson. `keys` weights what advances it: combat counters, plus `heavyHit` (a heavy blow that landed)
// and `evade` (a dodge that slipped an attack). After `easeSec` without finishing, the goal shrinks and Morpheus eases off.
async function lesson(g, mor, o) {
  const neo = g.player, real = !!g.combat.count, hp0 = 4000;
  let need = Math.max(1, Math.round(o.need * (g.difficulty === 0 ? TUNE.lessonEasyMul : 1))), got = 0, last = 0, idle = 0, eased = 0, doneT = -1;
  const own = { heavyHit: 0, evade: 0 }; let lastHeavy = null, tele = null, slowed = null;
  const [x0, x1, zr] = TUNE.ringBox;
  for (const a of [neo, mor]) { a.stopAnim(); a.pose(null); a.mode = 'ground'; a.pos[0] = clamp(a.pos[0], x0 + 0.5, x1 - 0.5); a.pos[2] = clamp(a.pos[2], -zr + 0.5, zr - 0.5); }
  const walls = ring(g);
  g.hint(o.hint, 10);
  const offs = [
    g.on('hit', e => {
      if (e.src !== neo || e.target !== mor) return;
      if (!real) { got += 0.5; return; }
      if (HEAVY.has(e.move) && neo.f?.mv !== lastHeavy) { lastHeavy = neo.f?.mv || null; own.heavyHit++; }
    }),
    g.on('telegraph', e => { if (e.target === neo) tele = { end: g.time + e.dur, used: false }; }),
    g.on('dodge', e => { if (e.actor === neo && tele && !tele.used && g.time < tele.end + 0.3) { tele.used = true; own.evade++; if (o.keys.evade && neo.f) neo.f.inv = Math.max(neo.f.inv, tele.end - g.time + 0.4); } }),
  ];
  const def = { type: o.type || 'sparring', actor: mor, id: 'morpheus', hp: hp0, floor: 0.3, name: 'Morpheus', phases: false, bark: false, stance: 'fight_idle_b', ...o.foe };
  const show = () => g.meter(`${o.word}  ${Math.min(need, Math.floor(got))} / ${need}`, got / need);
  await g.fight({
    text: o.text, music: 'dojo', keep: true, duel: true, nonlethal: true, playerFloor: 0.3, regen: 6, damageTaken: o.taken ?? 0.7, barks: false, drops: false, hints: false,
    kit: o.kit || 'trainee', remove: o.remove, bot: o.bot || Object.keys(o.keys), botForce: false,
    foes: [def],
    update(g, enc, dt) {
      if (real) { got = 0; for (const [k, w] of Object.entries(o.keys)) got += (own[k] ?? enc.counts[k] ?? 0) * w; }
      else if (!g.auto) for (const a of o.fallback || []) if (g.input.hit[a]) got += 0.5;
      idle += dt;
      if (Math.floor(got) > Math.floor(last)) {
        idle = 0; if (need <= 8) { g.sfx('qte_hit', { vol: 0.5, rate: 1 + Math.floor(got) * 0.06 }); g.combat.callout?.(`${o.word} ${Math.min(need, Math.floor(got))}/${need}`, 'good'); }
      }
      last = got; show();
      if (TUNE.on.lateHint && idle > TUNE.lessonNudgeSec) { idle = 0; g.hint(o.nudge || o.hint, 8); }
      // The first telegraphs of a defensive lesson slow down so there is time to read them.
      if (o.defend && TUNE.on.teachSlow && !g.auto && got < 2 && mor.f?.tele && mor.f.tele.left < 0.45 && mor.f.tele !== slowed) { slowed = mor.f.tele; g.slowmo(TUNE.teachSlowScale, 0.7); }
      // Ease off for players who are struggling.
      if (TUNE.on.assist && enc.t > (o.ease ?? TUNE.lessonEaseSec) * (eased + 1) && got < need) {
        eased++; need = Math.max(Math.ceil(got) + 1, Math.round(need * 0.75));
        const d = mor.f?.def; if (d) { d.windupMul = (d.windupMul || 1) * 1.15; if (d.block !== undefined && !o.defend) d.block *= 0.6; }
      }
      o.update?.(enc, got / need, dt);
      if (doneT < 0 && got >= need && enc.t >= (o.min ?? TUNE.lessonMinSec)) { doneT = enc.t; if (mor.f) mor.f.t = 9; g.slowmo(0.4, 0.5); }
    },
    until: (g, enc) => (doneT >= 0 && enc.t - doneT > 0.35) || enc.t > (g.quick ? 3 : o.max || (o.defend ? TUNE.drillMaxSec : TUNE.lessonMaxSec)) || (!real && mor.hp <= hp0 * 0.31),
  });
  for (const f of offs) f();
  for (const w of walls) g.world.remove(w);
  g.meter(null); g.hint(''); g.slowmo(1);
  neo.hp = neo.maxHp; neo.alive = true; neo.stopAnim(); neo.pose(null); neo.effect('ghost', 0); neo.effect('flash', 0);
  mor.alive = true; mor.hpFloor = 0; mor.stopAnim(); mor.pose(null); mor.team = 'neutral'; mor.ctrl = null; mor.effect('flash', 0);
  const ok = got >= need;
  g.score(ok ? 200 : 50, 'lesson'); g.sfx(ok ? 'success' : 'objective');
  if (ok) g.vars.lessons = (g.vars.lessons || 0) + 1;
  return ok;
}
// Make Morpheus attack on a steady beat whenever both fighters are ready.
const drill = (g, mor, moves, every) => { let next = 1, i = 0; return (enc, p, dt) => {
  next -= dt; const neo = g.player;
  if (next <= 0 && mor.f?.state === 'idle' && (neo.f?.state === 'idle' || neo.f?.state === 'attack') && mor.distTo(neo) < 2.6) { next = every; g.combat.command(mor, moves[i++ % moves.length], neo); }
}; };

// Scripted clinch, used when combat has no grab of its own or none landed.
async function clinch(g, neo, mor) {
  await cut(g, async () => {
    reset(neo, mor, 0.75); mor.pose('choke'); neo.pose('choked'); g.sfx('punch_heavy'); shake(g, 0.4);
    duel(g, neo, mor, { size: 1.0, h: 1.4, y: 1.5, dur: 0 });
  }, { keepCamera: true });
  g.control('none');
  await struggle(g, { title: 'Break free of his hold', onPress: () => shake(g, 0.1) });
  mor.pose(null); neo.pose(null); neo.anim('shove'); mor.anim('stagger'); g.sfx('punch');
  await W(g, 0.6); g.control('walk');
}

// A burst of blows traded in place.
async function trade(g, a, b, seq, gap = 0.12) { for (const [c, r] of seq) { await blow(a, b, c, r, { speed: 1.5 }); await g.wait(gap); } }
const floor = (g, a) => { g.sfx('body_fall'); g.fx('dust', { pos: [...a.pos], scale: 0.8 }); shake(g, 0.3); };

// Morpheus turns Neo's charge into a throw.
async function thrown(g, neo, mor) {
  reset(neo, mor, 3); stances(g, neo, mor);
  shot(g, [-5.6, 0.9, 1.4], [0, 1.05, 0.5], 2, [-5.3, 0.95, 1.3], 30, { tall: { keep: [neo, mor], swing: 0.8, pull: 2 } });
  await neo.run([0, 0, 0.6], { speed: 6 });
  square(mor, neo, [0, 0, 1.0], 0.8, Math.PI); neo.pose(null); mor.pose(null);
  duel(g, mor, neo, { size: 1.7, h: 1.0, y: 0.9, turn: -0.3 });
  paired(mor, neo, 'throw_hip'); await g.wait(0.75); floor(g, neo);
  g.cam.drive(c => { const p = neo.pos; c.pos = [p[0] + 0.4, 3.8, p[2] - 0.8]; c.look = [p[0], 0, p[2] - 0.5]; c.fov = 38; c.roll = 0; }); await g.wait(0.9);
  neo.stopAnim(); neo.pose('down');
}
// Neo runs up a post, flips off it, and is kicked out of the air.
async function postFlip(g, neo, mor) {
  square(neo, mor, [0, 0, 2.2], 1.4, Math.PI); neo.pose('fight_idle'); mor.pose('fight_idle_b');
  duel(g, neo, mor, { size: 1.6, h: 1.15, y: 1.2 });
  await trade(g, mor, neo, [['palm', 'block_high'], ['kick_front', 'block_mid']]);
  shot(g, [-5.4, 1.2, 1.6], [0, 1.5, 3.4], 2, [-5.2, 1.3, 1.9], 38);
  neo.pose(null); neo.turn(0, true);
  await neo.run([0, 0, 4.2], { speed: 6.5, direct: true });
  // up the post at (0, 5)
  neo.mode = 'fixed'; neo.anim('jump_start'); g.sfx('step_run', { surface: 'wood' });
  await g.tween(0.35, u => { neo.pos = [0, u * 1.1, lerp(4.2, 4.5, u)]; neo.pitch = -u * 0.7; });
  g.sfx('impact_wood', { vol: 0.5 }); g.fx('splinters', { pos: [0, 1.8, 4.8], dir: [0, 0, -1], count: 6 });
  neo.anim('backflip', { dur: 1.1 });
  shot(g, [-6.0, 0.8, 1.4], [0, 1.9, 2.9], 2, [-5.7, 0.9, 1.6], 40, { roll: 0.08 });
  g.slowmo(0.3, 1.3); g.sfx('slow_in');
  mor.place([0.3, 0, 1.3, 0]);
  g.after(0.3, () => mor.anim('kick_high', { speed: 0.9 }));
  await g.tween(0.62, u => { neo.pos = [0.1 * u, 1.1 + Math.sin(u * 2.4) * 0.5 - u * 0.5, lerp(4.5, 2.3, u)]; neo.pitch = -0.7 * (1 - u); }, t => t);
  neo.pitch = 0; g.slowmo(1);
  g.sfx('kick_heavy'); g.fx('hit_heavy', { pos: neo.chest, dir: [0, 0, 1] }); shake(g, 0.6); g.freeze(0.08);
  neo.turn(Math.PI, true); neo.anim('knockdown', { hold: true });
  await g.leap(neo, [-1.6, 0, 3.4], 0.55, { arc: 0.4, face: false });
  neo.mode = 'ground'; floor(g, neo);
  await W(g, 0.6); neo.stopAnim(); neo.pose('down'); mor.pose(null);
}
// The fist that stops a hair from the face. Where the fist and the yielding head end up was measured
// from the held poses, in the striker's frame.
const FIST = [-0.05, 1.63, 0.83], YIELD = [0, 1.68, 1.0];
async function stopFist(g, a, b, o = {}) {
  const m = g.clip('jab'), hit = m.hits?.[0] ?? 0.12, yaw = o.yaw ?? 0;
  square(a, b, o.at || [0, 0, 0], 1.0, yaw); a.pose('fight_idle'); b.pose('fight_idle_b');
  const fist = a.at(...FIST), head = a.at(...YIELD), mid = a.at(0, 0, 0.58);
  // From the side that keeps the striker on the left, as the film frames it.
  const c0 = yaw - Math.PI / 2;
  g.cam.orbit(mid, { from: c0 + 0.4, to: c0 - 0.1, radius: 3.5, radiusTo: 3.2, height: 1.5, up: 1.4, dur: 2.4, abs: true, fov: 31, aperture: 0.6, light: { group: true } });
  g.slowmo(0.2, 3, { now: true }); g.sfx('slow_in');
  a.anim('jab', { hold: true }); b.anim('startle', { hold: true, from: 0.04, speed: 0.5 });
  await g.wait(hit + 0.02);
  if (b.act) b.act.speed = 0.01;
  g.sfx('whoosh_heavy'); g.fx('shockwave', { pos: fist, kind: 'air', radius: 0.6, dur: 0.12, glow: 0, strength: 0.25, dust: false }); g.freeze(0.1);
  b.emote('surprise');
  await g.wait(0.7, true);
  // Insert: the fist a hair from the face. The blow has settled on its mark, so giving way on the cut opens that gap.
  b.mode = 'fixed'; b.pos = local(b.pos, yaw, 0, 0, 0.12);
  const at = mix3(fist, head, 0.5), pos = local(at, c0 + 0.2, 0, 0.03, 1.6);
  shot(g, pos, at, 1.0, mix3(pos, at, 0.08), fovFor(0.44, 1.6), { aperture: 0.8, subject: b, light: { with: a.id, second: 1 }, tall: { keep: [b], pull: 0 } });
  if (g.cam.s) g.cam.s.subject = { a: b, eye: at, k: 1, between: [a, m.limb || 'handL'] };
  await g.wait(0.8, true);
  g.slowmo(1); g.sfx('slow_out');
  a.stopAnim(); b.stopAnim(); b.mode = 'ground';
}

const PROGRAMS = ['Ju-jitsu', 'Drunken boxing', 'Savate', 'Karate', 'Escrima', 'Tae kwon do', 'Kenpo', 'Kung fu'];
// Operator display: program list, a wireframe fighter and the upload bar.
const POSES = [[0, -1, 0, 0, -0.5, 1.6, 0.5, 1.6, -0.6, -0.3, 0.7, -0.6], [0.1, -1, 0, 0, -0.4, 1.6, 1.5, 0.1, -0.7, 0.2, 0.5, -0.9], [0.3, -0.9, 0, 0.1, -0.9, 1.5, 0.8, 1.5, 1.4, -0.6, 1.2, -0.3], [-0.2, -1, 0, 0, -0.3, 1.6, 0.6, 0.7, -0.8, -1.2, 0.8, -1.3]];
// Wire fighter turning inside a perspective box centred on (cx, cy), `k` pixels per unit.
function wireFighter(c, cx, cy, k, s, g) {
  const t = g.realTime * (s.loading ? 5 : 1.2), n = Math.floor(t), f = t - n, e = f * f * (3 - 2 * f);
  const A_ = POSES[(n + s.i) % 4], B_ = POSES[(n + s.i + 1) % 4], P = A_.map((v, i) => v + (B_[i] - v) * e), ry = Math.cos(t * 0.3) * 0.5 + 0.6;
  const pt = (a, b) => [cx + a * k * ry, cy + b * k];
  c.strokeStyle = 'rgba(100,200,255,.4)'; c.lineWidth = 1; c.strokeRect(cx - k * 2.2, cy - k * 2.1, k * 4.4, k * 4.1);
  c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(cx + i * k * 0.55, cy + k * 1.2); c.lineTo(cx + i * k * 1.1, cy + k * 2); } c.stroke();
  const seg = (a, b, bend) => { const m = [(a[0] + b[0]) / 2 + bend * k, (a[1] + b[1]) / 2]; c.moveTo(...a); c.lineTo(...m); c.lineTo(...b); };
  const sh = pt(P[0], P[1]), hp = pt(P[2], P[3]);
  c.strokeStyle = s.loading ? '#dff' : '#7cf'; c.lineWidth = Math.max(1.5, k * 0.11); c.lineJoin = 'round'; c.beginPath();
  c.moveTo(...sh); c.lineTo(...hp); seg(hp, pt(P[4], P[5]), 0.2); seg(hp, pt(P[6], P[7]), 0.25); seg(sh, pt(P[8], P[9]), -0.15); seg(sh, pt(P[10], P[11]), 0.15); c.stroke();
  c.beginPath(); c.arc(sh[0], sh[1] - k * 0.42, k * 0.28, 0, 7); c.stroke();
}
// The display docks beside the picture on wide screens and along an edge on narrow ones.
function uploadBlock(c, F, s, g) {
  const clock = `${String(Math.floor(s.hours)).padStart(2, '0')}:${String(Math.floor(s.hours * 60) % 60).padStart(2, '0')} H`;
  const name = i => PROGRAMS[i].toUpperCase();
  const row = (i, x, y, w, rh, fs) => {
    const on = i === s.i, done = i < s.i;
    if (on) { c.fillStyle = 'rgba(100,200,255,.25)'; c.fillRect(x, y, w, rh); }
    const T = fitLine(c, `${done ? '+' : on ? '>' : ' '} ${name(i)}`, w - 8, fs, on ? 700 : 400, MONO);
    write(c, T, x + 4, y + (rh - T.h) / 2, on ? '#fff' : done ? '#6d9' : '#7ad', 'left');
  };
  const meter = (x, y, w, h) => {
    c.strokeStyle = '#6cf'; c.lineWidth = 1.5; c.strokeRect(x, y, w, h);
    const n = Math.max(10, Math.min(30, Math.floor(w / 9))), sw = (w - 4) / n;
    for (let i = 0; i < Math.floor(s.p * n); i++) { c.fillStyle = i > n * 0.8 ? '#cff' : '#4af'; c.fillRect(x + 2 + i * sw, y + 2, sw - 2, h - 4); }
  };
  const shell = (r, u) => {
    c.fillStyle = 'rgba(3,16,40,.88)'; c.fillRect(r.x, r.y, r.w, r.h);
    c.strokeStyle = 'rgba(90,190,255,.16)'; c.lineWidth = 1; c.beginPath();
    for (let x = r.x + u; x < r.r - 1; x += u) { c.moveTo(x, r.y); c.lineTo(x, r.b); } for (let y = r.y + u; y < r.b - 1; y += u) { c.moveTo(r.x, y); c.lineTo(r.r, y); }
    c.stroke(); c.strokeStyle = '#6cf'; c.lineWidth = 2; c.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  };
  return {
    docks: F.tall ? ['top', 'bottom'] : F.short ? ['left', 'bottom', 'top'] : ['left', 'top', 'bottom'],
    anchor: d => (d === 'left' ? 'middle' : d === 'bottom' ? 'bottom' : 'top'),
    make(mw, mh, level, dock) {
      const fs = clamp(Math.round(F.px * 0.72), 12, 16), rh = Math.round(fs * 1.5), hh = Math.round(fs * 1.8), pad = 8, bh = Math.round(fs * 1.1);
      const side = dock === 'left' || dock === 'right';
      const w = Math.floor(Math.min(mw, side ? 320 : 460)); if (w < 150) return null;
      const head = r => {
        c.fillStyle = '#6cf'; c.fillRect(r.x, r.y, r.w, hh);
        const K = fitLine(c, clock, 80, fs, 700, MONO), T = fitLine(c, 'COMBAT UPLOAD', r.w - K.w - 22, fs, 700, MONO);
        write(c, T, r.x + 8, r.y + (hh - T.h) / 2, '#031028', 'left'); write(c, K, r.r - 8, r.y + (hh - K.h) / 2, '#031028', 'right');
      };
      if (side && level < 2) {
        // Column: fighter over the program list.
        const fixed = hh + pad * 3 + bh, rows = clamp(Math.floor((mh - fixed - pad - (level ? 64 : 110)) / rh), 0, level ? 3 : 8);
        const fig = Math.min(w * 0.8, mh - fixed - rows * rh - pad, 220);
        if (fig >= 60 && rows >= 1) {
          const h = fixed + fig + rows * rh + pad, i0 = clamp(s.i - Math.floor(rows / 2), 0, PROGRAMS.length - rows);
          return { w, h, draw(r) {
            shell(r, 24); head(r);
            const k = Math.min(fig / 4.3, (w - 16) / 4.6); wireFighter(c, r.cx, r.y + hh + pad + fig / 2, k, s, g);
            for (let j = 0; j < rows; j++) row(i0 + j, r.x + pad, r.y + hh + pad * 2 + fig + j * rh, w - pad * 2, rh, fs);
            meter(r.x + pad, r.b - pad - bh, w - pad * 2, bh);
          } };
        }
      }
      // Strip: fighter at the left, the current programs and the bar beside it.
      const rows = level === 0 ? 3 : level === 1 ? 2 : 1, top = level === 2 ? 0 : hh;
      const h = top + pad * 2 + rows * rh + 6 + bh, fig = level < 2 && w > 260 ? h - top - pad * 2 : 0, i0 = clamp(s.i - (rows > 2 ? 1 : 0), 0, PROGRAMS.length - rows);
      return { w, h, draw(r) {
        shell(r, 20); if (top) head(r);
        if (fig) wireFighter(c, r.x + pad + fig / 2, r.y + top + pad + fig / 2, fig / 4.5, s, g);
        const x = r.x + pad + (fig ? fig + pad : 0), iw = r.r - pad - x;
        for (let j = 0; j < rows; j++) row(i0 + j, x, r.y + top + pad + j * rh, iw, rh, fs);
        meter(x, r.b - pad - bh, iw, bh);
      } };
    },
  };
}
function loadScreen(c, w, h, s, g) {
  const a = g.ui.activity, p = plan(c, w, h, a?.draw === hud ? a : null, g).below;
  if (p) { c.save(); p.draw(p.r); c.restore(); }
}
// Shots around Neo's jack chair that keep clear of the core.
const chairCam = (g, neo, dur = 4, k = 0) => (k ? single(g, neo, [1.2, 1.4, 0.2], 0.44, { dur, eyes: 0.08, x: 0.15 }) : shot(g, neo.at(1.6, 1.7, 1.9), neo.at(0, 0.95, -0.3), dur, neo.at(1.45, 1.65, 1.7), 32, { tall: { keep: [neo], pull: 0 }, subject: neo }));
const opCam = (g, dur = 4) => single(g, g.actor('tank'), [1.9, 1.7, -5.9], 0.45, { world: true, dur, x: -0.2 });

export default {
  id: 'dojo', lines, sets: ['neb-quarters', 'neb-core', 'dojo', 'neb-mess'], cast: ['neo:ship', 'tank:ship', 'morpheus:ship', NEO, MOR, 'mouse:ship', 'apoc:ship', 'switch:ship', 'trinity:ship', 'cypher:ship', 'dozer:ship'],
  beats: [
    { id: 'tank', title: 'Your operator', film: [2798, 2874], set: 'neb-quarters', async run(g) {
      const door = g.prop('door'); door.set({ state: 1 });
      const neo = posed(g, 'neo:ship', 'bed_edge', 'sit', { seat: 0.5, walkOnly: true }); neo.emote('sad', 0.5);
      const tank = npc(g, 'tank:ship', [1.6, 0, 3.2, -Math.PI / 2]); ch(g, { cold: 1, light: { color: '#c8e0ec', rimColor: '#70b8d8' } });
      g.music('ship', { level: 0.4 }); black(g); g.fadeIn(1.2);
      await cut(g, async () => {
        // locked wide along the bunk
        shot(g, [1.0, 1.35, -1.8], [-0.3, 1.2, 1.2], 8, [0.95, 1.35, -1.7], 54, { tall: { pos: [-1.5, 1.75, -1.75], look: [0.5, 1.2, 1.4], fov: 58 } });
        await W(g, 1.2); g.sfx('lock'); await W(g, 0.4); g.sfx('door_open'); neo.look(tank);
        await door.to({ state: 0 }, D(g, 0.8));
        await tank.walk([[0.8, 0, 3], [0.6, 0, 0.5]], { speed: 2 }); tank.turn(neo);
        await talk(g, ['morning.1', 'morning.2'], { cam: false });
        await talk(g, ['morning.3', 'morning.4'], { kinds: ['close', 'medium'] });
      }, { keepCamera: true });
      await reply(g, [['holes.1', [() => tank.anim('shrug'), 'holes.2', 'holes.3']]], { keepCamera: true, kinds: ['close', 'medium', 'close'] });
      await reply(g, [['zion.1', ['zion.2', 'zion.3']]], { keepCamera: true, kinds: ['close', 'ots', 'close'] });
      await cut(g, async () => {
        await tank.walk([0.1, 0, 0.1]); tank.turn(neo, true); tank.anim('kneel_down'); await W(g, 0.7); tank.stopAnim(); tank.pose('kneel');
        await talk(g, 'excite', { kinds: ['close', 'ecu'], with: 'neo' });
        tank.pose(null); tank.anim('get_up', { speed: 1.6 }); await W(g, 0.6);
      });
      neo.look(null); stand(neo, [-0.3, 0, -0.6, 0.8]); neo.anim('stand_up', { speed: 1.5 }); g.control('walk'); g.combat.walkOnly = true; g.cam.follow({ ...TUNE.tightCam, snap: true });
      tank.walk([[0.8, 0, 3.2], [6.5, 0, 3.2]], { speed: 1.6 });
      await go(g, [5.5, 0, 3.2], 'Follow Tank to the core', 2);
      await g.fadeOut(0.4);
    } },

    { id: 'load', title: 'Uploading', film: [2874, 2954], set: 'neb-core', async run(g) {
      const neo = hero(g, 'neo:ship', [4.5, 0, 5, -2.4], { walkOnly: true, cam: TUNE.deckCam });
      const tank = npc(g, 'tank:ship', [3.6, 0, 5.6, 1.2], { held: { handR: 'disk' } }); face(neo, tank);
      g.music('ship', { level: 0.4 });
      await cut(g, () => talk(g, ['load.1', () => tank.anim('shrug'), 'load.2'], { kinds: ['medium', 'close'] }));
      tank.walk([0, 0, -5.6, Math.PI], { speed: 2.4 });
      await use(g, 'beside0', 'Jack in', 'Get in the chair');
      g.control('none');
      await cut(g, async () => {
        seat(neo, A(g, 'chair0'), 'lie_chair'); chairCam(g, neo, 3);
        if (g.env.clips?.lie_down_chair) { neo.anim('lie_down_chair', { speed: 1.4 }); await W(g, 1.2); neo.stopAnim(); }
        g.sfx('jack_in'); g.fx('jack_in', { actor: neo, pos: neo.eye, kind: 'chair' }); neo.anim('spasm', { speed: 1.6 }); await W(g, 0.6);
        tank.hold(null); tank.place([0, 0, -5.6, Math.PI]); tank.pose('operate');
        shot(g, [0.9, 1.5, -5.3], [0, 1.05, -6.3], 1.2, [0.8, 1.45, -5.4], 40, { tall: false }); g.sfx('click'); await W(g, 0.8);
        chairCam(g, neo, 4, 1); await talk(g, 'load.3', { cam: false });
      }, { keepCamera: true });
      const scr = g.screen({ kind: 'upload', paint: loadScreen, block: uploadBlock, i: 0, p: 0, hours: 0, loading: false });
      const upload = async (i, dur = 1.6) => {
        scr.i = i; scr.loading = true; g.sfx('download'); neo.anim('spasm', { loop: true });
        await g.tween(D(g, dur), u => { scr.p = u; neo.emote('effort', u); g.grade({ code: u * 0.2 }, true); });
        scr.loading = false; g.flash(0.35); g.grade({ code: 0 }); neo.stopAnim(); neo.anim('gasp'); neo.emote('awe'); g.fx('code_burst', { pos: eyeOf(neo), count: 14 }); shake(g, 0.2);
      };
      // frame Neo on the right, clear of the display
      const side = () => shot(g, neo.at(1.2, 1.7, 0.9), neo.at(0.25, 0.95, -0.95), 0, null, 42, { tall: { keep: [neo], pull: 0 } });
      side();
      await g.interact(null, 'Accept the upload');
      await upload(0);
      await W(g, 0.5); g.screen(null);
      await cut(g, async () => {
        chairCam(g, neo, 3, 1); await talk(g, 'load.4', { cam: false });
        tank.pose(null); tank.turn(2.2); opCam(g); await talk(g, 'load.5', { cam: false, with: 'neo' });
      }, { keepCamera: true });
      chairCam(g, neo, 4, 1);
      await reply(g, [['load.6', [() => { opCam(g); }, 'more.1']]], { keepCamera: true, cam: false });
      tank.turn(Math.PI); tank.pose('operate');
      g.screen(scr); side(); scr.i = 1;
      g.music('training', { level: 0.6 });
      // Absorb each program on the beat; the hours roll by.
      const order = [1, 2, 3, 5, 6, 7];
      await timing(g, { n: 5, title: 'Absorb the programs', label: 'Sync', sweep: 1.2,
        update: (s, dt) => { scr.loading = true; scr.p = (scr.p + dt * 0.8) % 1; scr.hours = Math.min(10, scr.hours + dt * 0.15); },
        onHit: k => { scr.i = order[k] ?? 7; scr.hours = Math.max(scr.hours, k * 2); scr.p = 0; g.sfx('download'); g.flash(0.12); neo.anim('spasm', { speed: 1.5 }); g.fx('electric', { actor: neo, kind: 'body', dur: 0.4 });
          if (k === 1) aside(g, 'more.2'); if (k === 3) aside(g, 'more.3'); } });
      await W(g, 0.4); g.screen(null); await asidesDone(g);
      neo.emote('sleep');
      const mor = npc(g, 'morpheus:ship', [-1.2, 0, -5.2, 1.9]);
      await cut(g, async () => {
        await g.fadeOut(0.3); g.fadeIn(0.5);
        tank.pose(null); tank.turn(-2.4, true); shot(g, [0.9, 1.7, -3.0], [-0.6, 1.55, -5.4], 6, [0.75, 1.7, -3.2], 28, { tall: [tank, mor] });
        await talk(g, 'ten.1', { cam: false, with: 'tank' });
        await talk(g, 'ten.2', { kind: 'close', with: 'morpheus' });
        // Morpheus waits by the head of the chair, leaving the near side open for the reclining profile.
        mor.place([3.5, 0, 1.7, 0]); mor.turn(neo, true); neo.emote('awe'); neo.look(neo.at(-0.5, 1.9, 0.5));
        single(g, neo, [-1.2, 1.25, 0.1], 0.29, { dur: 4, eyes: 0.2, x: 0.2, push: 0.08, light: { key: 1.6, angle: 80, elevation: 40, side: 'left' } });
        await W(g, 0.6); await talk(g, 'ten.3', { cam: false, with: 'morpheus', look: false });
        neo.look(null); mor.place(A(g, 'beside0')); mor.turn(neo, true);
        await talk(g, 'ten.4', { kind: 'close', with: 'neo' });
        await g.fadeOut(0.4, WHITE);
      }, { keepCamera: true });
    } },

    { id: 'show', title: 'The dojo', film: [2954, 2987], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g); g.music('dojo', { level: 0.4 });
      square(neo, mor, [-2.6, 0, -1.2], 2.2, 0);
      black(g, WHITE); g.fadeIn(1);
      await cut(g, async () => {
        // Descend into a two-shot that keeps both fighters large against the hall.
        shot(g, [-8.6, 1.9, -2.8], [-2.2, 1.3, -1.0], D(g, 5), [-7.6, 1.35, -2.2], 34, { aperture: 0.4, tall: { keep: [neo, mor], swing: 0.8, pull: 2 } });
        mor.walk([-1.7, 0, -0.1], { speed: 0.8 }); neo.turn(mor);
        const len = id => g.lineDur(g.lines[id]);
        let live = true;
        g.after(len('rules.1') * 0.45, () => { if (live && g.cine) { take(g, mor, 'morWide', { dur: 4 }); mor.anim('talk_explain'); } });
        await talk(g, 'rules.1', { cam: false, with: 'neo' }); live = false;
        await say(g, 'rules.2', { 'rules.2': ['morLow', 0.6, 'neoBeam2'] });
        neo.look(null); mor.look(null); mor.stopAnim();
        square(neo, mor, [-2.2, 0, -1.2], 2.2, 0.6);
      });
      mor.walk([0, 0, 1.4, Math.PI]);
      await go(g, [0, 0, -1.2], 'Step onto the mat', 1.0);
      await cut(g, async () => {
        // The challenge lands on Neo's face beneath the gallery beam.
        take(g, neo, 'neoBeam', { dur: 4 }); neo.emote('focus');
        await talk(g, 'rules.3', { cam: false, with: 'neo', look: false });
        take(g, mor, 'morClose', { dur: 2 }); mor.anim('come_on'); g.sfx('cloth'); await W(g, 1.1);
        neo.look(null); mor.look(null); mor.stopAnim(); neo.emote(null);
        standoff(neo, mor);
        orbit(g, [0.8, 0, 0], { from: -2.2, to: g.aspect < 1 ? -2.5 : -1.57, radius: 5.6, radiusTo: 6.4, height: 1.2, up: 1.2, dur: D(g, 2.6), abs: true, fov: 32, aperture: 0.4, tall: { keep: [neo, mor], swing: 0, pull: 3 } });
        mor.anim('taunt'); neo.anim('come_on'); g.sfx('cloth');
        await W(g, 1.2); stances(g, neo, mor); await W(g, 1);
        await wide(g, D(g, 2.2));
      });
    } },

    { id: 'strike', title: 'Strike', film: [2987, 3033], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      reset(neo, mor, 3);
      await lesson(g, mor, { text: 'Strike Morpheus', word: 'Strikes', need: TUNE.lessonHits, keys: { hits: 1 }, bot: ['light'],
        hint: 'Press {attack} repeatedly to chain strikes', foe: { block: 0.15, gap: 3.5, dmg: 3, heavies: [], wait: 3 } });
      await cut(g, async () => { reset(neo, mor, 3); mor.pose('fight_idle_b'); take(g, mor, 'morLow', { dur: 1.5 }); await mor.anim('come_on'); reset(neo, mor, 3); });
      await lesson(g, mor, { text: 'Break through with heavy blows', word: 'Heavy blows', need: TUNE.lessonHeavy, keys: { heavyHit: 1, guardBreak: 1 }, bot: ['heavy'], fallback: ['heavy'],
        hint: '{heavy} lands a heavy blow. Follow a few strikes with it for a different finisher', nudge: 'Get close and press {heavy}', foe: { block: 0.3, gap: 3, dmg: 3, heavies: [], guard: 40, wait: 2 } });
      await cut(g, async () => {
        await thrown(g, neo, mor);
        const lay = [...neo.pos, neo.yaw];
        await say(g, 'good.1', { morpheus: 'morDown' });
        neo.place(lay); neo.pose(null); neo.anim('get_up', { speed: 1.3 });
        const e = eyeOf(neo); shot(g, [e[0] - 2.6, 0.9, e[2] + 0.8], [e[0], 0.8, e[2]], 1.2, [e[0] - 2.5, 1.1, e[2] + 0.8], 30, { aperture: 0.6, subject: neo, tall: [neo] });
        await W(g, 1.1);
        await say(g, 'good.2', { morpheus: 'morClose' });
      });
      await cut(g, async () => {
        let m;
        await to(g, 'neb-mess', { fade: 0, in: 0.15, setup: () => {
          ['apoc', 'switch', 'trinity', 'cypher', 'dozer'].forEach((c, i) => sit(g, c + ':ship', 's' + [0, 2, 4, 6, 7][i], 'sit_eat'));
          m = npc(g, 'mouse:ship', 'door'); m.run([3.1, 0, 1.5]);
          shot(g, [-3.8, 1.55, 1.6], [2, 1.25, 0.6], 4, [-3.6, 1.55, 1.5], 40, { tall: { keep: [m], pull: 0 } });
        } });
        await W(g, 0.5); m.turn(-1.9); m.anim('wave');
        for (const a of g.actors.values()) if (a !== m) a.look(m);
        await g.say('news.1');
        // Nearest the door leave first, each in a lane of their own.
        let i = 0; for (const a of [...g.actors.values()].filter(a => a !== m).sort((p, q) => q.pos[0] + q.pos[2] - p.pos[0] - p.pos[2])) { const n = i++, lane = 1.75 + (n % 3) * 0.4; g.after(n * 0.22, () => { a.look(null); stand(a, [a.pos[0], 0, a.pos[2] * 1.7]); a.run([[a.pos[2] < 0 ? 3.0 + (n % 2) * 0.4 : 2.6, 0, lane], [3.6, 0, 1.9 + (n % 3) * 0.25], A(g, 'door')]); }); }
        m.run(A(g, 'door'));
        await W(g, 1.3);
        await to(g, 'dojo', { fade: 0, in: 0.15, setup: () => { [neo, mor] = pair(g); reset(neo, mor, 2.6); stances(g, neo, mor); wide(g, 0); } });
      });
    } },

    { id: 'block', title: 'Defend', film: [3033, 3068], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      await cut(g, async () => { reset(neo, mor, 2.2); await say(g, 'again.1', { morpheus: 'morLow' }); reset(neo, mor, 2.2); });
      await lesson(g, mor, { text: 'Block his attacks', word: 'Blocks', need: TUNE.lessonBlocks, keys: { block: 1, counter: 1 }, bot: ['block'], fallback: ['counter', 'aim'], defend: true,
        hint: 'Hold {counter} to block when he winds up', nudge: 'Stop attacking and hold {counter} to block', taken: 0.5, foe: { gap: 6, windupMul: 1.3, block: 0.9, guard: 400, heavies: [], wait: 6 },
        update: drill(g, mor, ['jab', 'cross', 'palm', 'kick_front', 'hook'], TUNE.drillEverySec) });
      await lesson(g, mor, { text: 'Dodge the attacks you cannot block', word: 'Dodges', need: TUNE.lessonDodges, keys: { evade: 1 }, bot: ['dodge'], fallback: ['dodge'], defend: true,
        hint: 'Red spiked markers cannot be blocked. Press {dodge} to slip aside', taken: 0.4, foe: { gap: 6, windupMul: 1.1, block: 0.9, guard: 400, heavies: ['kick_spin'], wait: 6 },
        update: drill(g, mor, ['kick_spin', 'haymaker'], TUNE.drillEverySec * 1.1) });
      await cut(g, async () => {
        // Morpheus comes down from above; Neo rolls clear.
        reset(neo, mor, 4); neo.pose('fight_idle');
        shot(g, [-7.5, 0.8, -0.5], [0, 1.9, 0], 2.5, [-7.2, 0.9, 0], 40, { tall: { keep: [neo, mor], swing: 0, pull: 3 } });
        mor.anim('jump_kick', { dur: 1.1 }); g.sfx('whoosh_heavy');
        g.after(0.45, () => { neo.pose(null); neo.turn(-Math.PI / 2, true); move(neo, 'dodge_roll', { fallback: 2.5 }); });
        await g.leap(mor, [0, 0, -1.6], 0.9, { arc: 2.0 });
        g.fx('land_dust', { pos: [...mor.pos], scale: 1.6 }); g.sfx('land_hard'); shake(g, 0.4);
        await W(g, 0.5);
        // ...but the follow-up sweep catches him.
        square(mor, neo, [-1.5, 0, -1.2], 1.1, -Math.PI / 2);
        shot(g, [-1.2, 0.55, -4.6], [-1.8, 0.8, -1.2], 2, [-1.4, 0.6, -4.4], 34, { aperture: 0.5 });
        await blow(mor, neo, 'sweep', 'knockdown', { heavy: true, rhold: true }); await g.wait(0.5); floor(g, neo); await W(g, 0.5);
      });
      await intercut(g, 'watch.1', { who: ['tank', 'mouse', 'apoc', 'switch', 'cypher'], with: 'apoc', back: () => { [neo, mor] = pair(g); reset(neo, mor, 2.6); wide(g, 0); } });
    } },

    { id: 'counter', title: 'Answer', film: [3068, 3141], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g);
      await cut(g, async () => { reset(neo, mor, 2.2); await say(g, 'counter.1', { morpheus: 'morClose' }); reset(neo, mor, 2.2); });
      await lesson(g, mor, { text: 'Counter his attacks', word: 'Counters', need: TUNE.lessonCounters, keys: { counter: 1 }, bot: ['counter'], fallback: ['counter'], defend: true,
        hint: 'Tap {counter} when the amber chevron appears over him', nudge: 'Wait for the amber chevron, then tap {counter}. Do not hold it', taken: 0.5, foe: { gap: 6, windupMul: 1.3, block: 0.9, guard: 400, heavies: [], wait: 6 },
        update: drill(g, mor, ['cross', 'palm', 'hook', 'kick_front', 'jab'], TUNE.drillEverySec * 1.2) });
      // Clinch: break free. Uses combat's own grab when available.
      let freed = false;
      if (g.combat.command) {
        reset(neo, mor, 1.2); let next = 0.6;
        freed = await lesson(g, mor, { text: 'Break free when he grabs you', word: 'Escapes', need: TUNE.lessonBreaks, min: 0, max: 40, keys: { breakFree: 1 }, bot: ['breakFree'], defend: true,
          hint: 'When Morpheus grabs you, tap {attack} rapidly to break free', foe: { gap: 8, heavies: [], block: 0.9, guard: 400, wait: 8 },
          update: (e, p, dt) => { next -= dt; if (next <= 0 && mor.f?.state === 'idle' && neo.f?.state !== 'grabbed' && neo.f?.state !== 'down' && mor.distTo(neo) < 2.2) { next = TUNE.grabEverySec; g.combat.command(mor, 'grab', neo); } } });
      }
      if (!freed) await clinch(g, neo, mor);
      await cut(g, async () => {
        await postFlip(g, neo, mor);
        neo.effect('sweat', 1); neo.emote('pain');
        neo.stopAnim(); neo.pose('kneel');
        await say(g, 'how.1', { morpheus: 'morFront' });
        take(g, neo, 'neoKneel');
      }, { keepCamera: true });
      const lesson2 = composed({ neo: 'neoKneel2', 'air.1': 'morMid', 'air.2': ['morDown', 0.65, 'neoKneel2'] });
      await reply(g, [['fast.1', ['air.1']], ['strong.1', ['air.1']]], { keepCamera: true, ...lesson2 });
      await cut(g, async () => {
        await talk(g, 'air.2', lesson2);
        reset(neo, mor, 2.4); neo.pose(null); neo.emote('focus'); neo.anim('get_up', { speed: 1.3 }); g.sfx('breath');
        shot(g, [-3.4, 1.0, -2.2], [0, 1.1, -1.0], 1.2, [-3.3, 1.2, -2.1], 30, { aperture: 0.6, subject: neo, tall: [neo] });
        await W(g, 1.1);
        await say(g, 'air.3', { morpheus: 'morClose' });
        reset(neo, mor, 2.4);
      });
    } },

    { id: 'free', title: 'Know it', film: [3141, 3200], set: 'dojo', async run(g) {
      let [neo, mor] = pair(g);
      const back = (gap = 2.4) => () => { [neo, mor] = pair(g); neo.effect('sweat', 1); reset(neo, mor, gap); };
      neo.effect('sweat', 1);
      await cut(g, async () => {
        reset(neo, mor, 3.2);
        take(g, neo, 'neoBeam2', { dur: 1.6 }); await neo.anim('come_on', { speed: 1.2 });
        standoff(neo, mor, 3.6);
        mor.pose(clipOr(g, 'stance_crane', 'fight_idle_b')); neo.pose(clipOr(g, 'stance_wide', 'fight_idle'));
        await shot(g, [-5.6, 1.1, 0], [0.8, 1.25, 0], D(g, 1.4), [-5.2, 1.1, 0], 32, { tall: { keep: [neo, mor], swing: 0, pull: 3 } });
      });
      await lesson(g, mor, { text: 'Press the attack', word: 'Pressure', need: TUNE.lessonPressure, keys: { hits: 1, counter: 3, perfectDodge: 2 }, type: 'master', max: 70, min: 15, taken: 0.8, add: ['sprint'],
        hint: 'Chain {attack} into {heavy}. Counter with {counter}', foe: { block: 0.5, heavies: ['sweep', 'kick_spin', 'jump_kick'] } });
      await intercut(g, 'crowd', { alt: 1, cheer: true, back: back() });
      await cut(g, async () => {
        reset(neo, mor, 1.15); neo.pose('fight_idle'); mor.pose('fight_idle_b');
        duel(g, neo, mor, { turn: 0.4, swing: -0.25 });
        await trade(g, neo, mor, [['jab', 'parry_l'], ['cross', 'parry_r'], ['hook', 'block_high']], 0.06);
        // Against the corner of the hall, as the film stages this exchange.
        await stopFist(g, mor, neo, { at: [3.2, 0, 1.6], yaw: -0.6 });
        neo.emote('focus'); mor.pose(null); neo.pose(null);
        await say(g, 'know.1', { morpheus: 'morClose' });
        mor.pose('guard_one');
        await say(g, 'know.2', { morpheus: 'morTight' });
        mor.pose(null); reset(neo, mor, 1.6);
      });
      g.say('know.3', { wait: false });
      await lesson(g, mor, { text: 'Land a decisive blow', word: 'Decisive blows', need: TUNE.lessonFinal, keys: { heavyHit: 1, counter: 1, guardBreak: 1, hits: 0.1 }, bot: ['heavy'], fallback: ['heavy'], type: 'master', max: 60, min: 10, taken: 0.8, add: ['sprint'],
        hint: 'Land heavy blows with {heavy}, or counter with {counter}', foe: { block: 0.4, heavies: ['kick_round', 'sweep'] } });
      await cut(g, async () => {
        reset(neo, mor, 1.15); neo.pose('fight_idle'); mor.pose('fight_idle_b');
        duel(g, neo, mor, { turn: -0.4, swing: 0.25 });
        neo.anim('flurry', { speed: 1.3 });
        const one = clipOr(g, 'block_flurry', null); if (one) mor.anim(one, { speed: 1.3 });
        for (let i = 0; i < 6; i++) { await g.wait(0.1); if (!one && i % 2 === 0) mor.anim(i % 4 ? 'block_high' : 'block_mid', { speed: 1.6 }); g.sfx(i % 2 ? 'block' : 'punch', { vol: 0.7, rate: 1 + i * 0.04 }); g.fx('hit', { pos: [0, 1.4, 0.2], scale: 0.6 }); }
        await stopFist(g, neo, mor, { at: [3.2, 0, 1.6], yaw: -0.6 });
      }, { keepCamera: true });
      await intercut(g, 'wow.1', { back: back(1.6) });
    } },

    { id: 'door', title: 'The door', film: [3200, 3220], set: 'dojo', async run(g) {
      const [neo, mor] = pair(g, 'civilian'); reset(neo, mor, 1.8); g.music('resolve', { level: 0.5 });
      g.look('dojo', { exposure: -0.3, grade: { warm: -0.3, sat: 0.85 }, fill: { key: 0.8 }, gradeTrim: { tint: [0.7, 1, 1.35] } }, 0);
      ch(g, { dusk: 1, light: { color: '#e8ecf0', rimColor: '#b8d4f0', skin: { color: 0.3 } } });
      g.control('none'); take(g, neo, 'neoDoor');
      await reply(g, [['door.1', ['door.2']]], { keepCamera: true, ...composed({ neo: 'neoDoor', 'door.2': ['morDoor', 0.7, 'neoDoor'] }) });
      await cut(g, async () => {
        standoff(neo, mor, 2.2); neo.anim('salute_bow'); mor.anim('salute_bow'); await wide(g, D(g, 2));
        mor.stopAnim(); take(g, mor, 'morMid', { gazeUp: 1.5 }); await talk(g, 'door.3', { cam: false, look: false });
        await to(g, 'neb-core', { fade: 0, in: 0.15, setup: () => { const C = watchers(g); C.apoc.look(C.switch); C.switch.look(C.apoc); C.tank.hold('disk'); deckCam(g, 3); } });
        g.sfx('click'); await W(g, 1.8); await g.fadeOut(0.4, WHITE);
      }, { keepCamera: true });
    } },
  ],
};
