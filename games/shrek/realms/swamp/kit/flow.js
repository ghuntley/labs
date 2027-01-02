// Conversation carried by play: walking and talking, talking over an activity, errands.
import { FEEL, TEMPO } from './tune.js';
import * as S from './stage.js';
import { TUNE } from '../../../engine/tune.js';
import { toSegment } from '../../../engine/math.js';

const { clamp, flat, heading, offset, alongPath, pathLength, ground, ids, banter, finish, talkLen } = S;

// ------------------------------------------------------------------ things to do
// One small job in the world: { at, label, model, size, scale, data, anim, sound, fx, gone: 'fly'|'poof'|'take'|'keep', toast, say, do, r, auto, hold }.
// Without a `label` it completes on touch.
export function job(g, spec, at) {
  const J = { ...spec, at: g.pos(at ?? spec.at) }, id = 'job' + g.seq++;
  if (J.model) J.prop = g.addProp(id, { model: J.model, at: J.up ? [J.at[0], J.at[1] + J.up, J.at[2]] : J.at, yaw: J.yaw ?? g.rand() * 6.28, size: J.size || [0.6, 0.6, 0.6], scale: J.scale || 1, data: { glow: J.glow ?? !J.label, ...(J.data || {}) } });
  J.r ??= (J.label ? 2.2 : 1.5) * clamp(g.player.pace, 0.4, 3);
  J.done = () => {
    const p = g.player, pos = J.prop ? [...J.prop.pos] : J.at;
    if (J.anim) p.play(J.anim, { dur: J.dur ?? 0.7 });
    g.sound(J.sound || (J.label ? 'ui_ok' : 'pickup'), { pos, rate: 0.95 + g.rand() * 0.15 });
    if (J.fx !== null) g.fx(J.fx || 'sparkle', { pos: [pos[0], pos[1] + 0.5, pos[2]], scale: J.fxScale || 1 });
    if (J.prop) {
      const how = J.gone || 'take';
      if (how === 'fly') { g.arc(J.prop, beyond(pos, p, 7), 0.8, { height: 3 }).then(() => g.removeProp(J.prop)); J.prop.to({ rot: [5, 3, 2] }, 0.8); }
      else if (how === 'smash') { J.prop.smash(); g.after(2, () => g.removeProp(J.prop)); }
      else if (how !== 'keep') g.removeProp(J.prop);
    }
    if (typeof J.hold === 'string') p.hold(J.hold);
    if (J.toast) g.toast(J.toast, 3);
    if (J.say) S.quip(g, J.say);
    g.score(J.score ?? 25);
    return J.do?.(g, J);
  };
  J.clear = () => { if (J.prop && J.gone !== 'keep') g.removeProp(J.prop); };
  return J;
}
const beyond = (pos, p, d) => offset(pos, heading(p.pos, pos), 0, 0, d);

// Ready-made roadside business. Pass a name, a list of job specs, or a function (g, i) => spec as `todo`.
export const TODO = {
  ogre: [
    { label: 'Kick the log aside', model: 'c_driftwood', anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' },
    { label: 'Boot the rock away', model: 'k_rock', size: [0.7, 0.6, 0.7], anim: 'kick', sound: 'thud', fx: 'dust', gone: 'fly' },
    { label: 'Squash the toadstools', model: 'k_mushrooms', anim: 'stomp_once', sound: 'mud_squelch', fx: 'puff', gone: 'take' },
  ],
  snack: [
    { label: 'Grab a grub', model: 'k_grub', anim: 'pick_up', sound: 'chomp', fx: 'goo' },
    { label: 'Pocket an onion', model: 'k_onion', size: [0.35, 0.35, 0.35], anim: 'pick_up', sound: 'pop', fx: 'leaves' },
    { label: 'Swat the flies', model: 'k_bugs', up: 1.2, anim: 'swat', sound: 'slap', fx: 'puff' },
  ],
  donkey: [
    { label: 'Munch the clover', model: 'k_flowers', data: { color: '#e8e0f0' }, anim: 'eat', sound: 'chomp', fx: 'leaves' },
    { label: 'Sniff the flowers', model: 'k_flowers', anim: 'sniff', sound: 'sniff', fx: 'petals', gone: 'keep' },
    { label: 'Kick up some dust', model: 'k_rock', size: [0.4, 0.3, 0.4], anim: 'buck', sound: 'thud', fx: 'dust', gone: 'fly' },
  ],
  fiona: [
    { label: 'Pick a flower', model: 'k_flowers', anim: 'pluck', sound: 'pop', fx: 'petals' },
    { label: 'Shoo the butterflies', model: 'k_bugs', data: { kind: 'butterfly' }, up: 1.2, anim: 'wave', sound: 'twinkle', fx: 'petals' },
    { label: 'Gather berries', model: 'k_berries', anim: 'pick_up', sound: 'pickup', fx: 'leaves' },
  ],
  trail: [{ model: 'k_orb', up: 0.8, size: [0.5, 0.5, 0.5], sound: 'chime' }],
  rubble: [
    { label: 'Shove the rubble aside', model: 'k_rock', size: [0.9, 0.7, 0.9], data: { color: '#4a4448' }, anim: 'shove', sound: 'crumble', fx: 'debris', gone: 'smash' },
    { label: 'Kick the old helmet', model: 'c_helmet', anim: 'kick', sound: 'clang', fx: 'clang', gone: 'fly' },
    { label: 'Step over the bones', model: 'c_bone', anim: 'hop', sound: 'wood_crack', fx: 'dust', gone: 'fly' },
  ],
  tidy: [
    { label: 'Tidy up', model: 'c_papers', anim: 'pick_up', sound: 'page', fx: 'dust' },
    { label: 'Pick up the bowl', model: 'c_bowl', anim: 'pick_up', sound: 'knock', fx: 'dust' },
    { label: 'Sweep the dust', model: 'k_dust', anim: 'swat', sound: 'scrub', fx: 'dust' },
  ],
};
const todoOf = (g, t) => { if (!t) return null; if (typeof t === 'function') return i => t(g, i); const L = typeof t === 'string' ? TODO[t] : t; return i => ({ ...L[i % L.length] }); };

// A walkable point near `c`, between r0 and r1 away, reachable from `from`.
export function spotNear(g, c, r0, r1, o = {}) {
  c = g.pos(c); const from = o.from ? g.pos(o.from) : c, base = o.yaw ?? g.rand() * 6.28;
  for (let i = 0; i < 24; i++) {
    const a = base + (o.arc ? g.rand.range(-o.arc, o.arc) : i * 2.4), r = r0 + (r1 - r0) * ((i * 0.618) % 1), q = offset(c, a, 0, 0, r), gr = g.world.ground(q[0], c[1], q[2], 1.5);
    if (!gr || Math.abs(gr.y - c[1]) > 2.5) continue; q[1] = gr.y;
    const w = g.world.waterAt(q[0], q[2]); if (w && w.y > q[1] + 0.3) continue;
    if (g.world.push([...q], 0.6) || !g.world.walkable(from, q, 0.45)) continue;
    if (o.avoid?.some(v => flat(v, q) < 2.5)) continue;
    return q;
  }
  return null;
}

// Offer several jobs; resolves when `until()` or when all are done. `more(i)` tops the offer up.
function offer(g, list, o = {}) {
  const live = [...list]; let n = 0, made = list.length;
  const top = () => { while (o.more && live.length < (o.open || 2) && made < 40) { const j = o.more(made++); if (!j) break; live.push(j); } };
  top();
  if (o.text !== undefined) g.goal(o.text, null, o);
  let mine = null;
  return g.job((dt, J) => {
    const p = g.player; if (!p) return false;
    if (o.until?.()) return { v: n };
    if (!live.length) return { v: n };
    g.ui.marks = live.map(j => ({ at: j.at }));
    let best = null, bd = Infinity;
    for (const j of live) if (g.near(j.at, j.r)) { const d = flat(p.pos, j.at); if (d < bd) { bd = d; best = j; } }
    let take = null;
    if (best && !best.label) take = best;
    else if (best) { g.ui.use = mine = { action: 'use', label: best.label }; if (J.t > 0.15 && g.input.take('use')) take = best; }
    else if (mine && g.ui.use === mine) g.ui.use = mine = null;
    if (take) {
      live.splice(live.indexOf(take), 1); n++; g.ui.use = mine = null; J.route = null;
      if (take.label) p.turn(take.at);
      take.done();
      o.each?.(g, take, n); top();
      if (!live.length) return { v: n };
    }
    return false;
  }, { kind: 'errand', bot: (i, J) => { const j = [...live].sort((a, b) => flat(a.at, g.player.pos) - flat(b.at, g.player.pos))[0]; if (!j) return; if (!g.near(j.at, j.r * 0.7)) g.botGo(j.at, J, !o.walk); else if (j.label) i.tap('use'); },
    end: () => { g.ui.marks = []; g.ui.use = null; if (o.text) g.ui.goal = ''; for (const j of live) j.clear(); } });
}

// ------------------------------------------------------------------ talking over an activity
// Seconds of conversation still to cover inside `during`, or 0.
export const talkLeft = g => (g._over && g._over.gen === g.gen && !g.quick ? Math.max(0, g._over.b.left * g._over.share - FEEL.stretchTailSec) : 0);
// Stretch factor for an activity that normally lasts `sec`, never past `max` seconds.
export const stretch = (g, sec, max = Infinity) => { const L = Math.min(talkLeft(g), max); return L > sec ? Math.min(FEEL.stretchMax, L / sec) : 1; };
// Music and tempo for a rhythm game, so its notes land on the beat of the cue.
export const onBeat = (g, o = {}) => { const music = o.music === false ? undefined : o.music || g.musicId; return TEMPO[music] ? { music, bpm: TEMPO[music] } : { music: undefined, bpm: o.bpm || 100 }; };

const FIT = {
  balance: (o, L) => ({ dur: Math.max(o.dur || 8, Math.min(L, (o.dur || 8) * FEEL.stretchMax)) }),
  steady: (o, L) => ({ dur: Math.max(o.dur || 7, Math.min(L * 0.9, (o.dur || 7) * FEEL.stretchMax)) }),
  charge: (o, L) => ({ rounds: Math.max(o.rounds || 1, Math.min((o.rounds || 1) * FEEL.stretchMax + 1, 4, Math.round(L / 2.2))) }),
  // gains shrink so the struggle lasts a little longer, but mashing never drags on
  tug: (o, L) => { const want = Math.min(L, FEEL.tugMaxSec), k = clamp(4 / want, 1 / FEEL.stretchMax, 1), s0 = o.start ?? 0.4; let last = s0; return { pull: (o.pull || 0.12) * Math.max(0.6, k), onUpdate: (s, g, dt) => { const d = s.p - last; if (d > 0) s.p = Math.min(1, last + (s.t < want ? Math.min(d, Math.max(d * 0.3, (1 - last) * 0.2 / Math.max(0.5, want - s.t))) : d)); if (s.t > FEEL.tugMaxSec - 1.5) s.p = Math.min(1, s.p + dt * 0.6); last = s.p; o.onUpdate?.(s, g, dt); } }; },
  rhythm: (o, L) => (Array.isArray(o.beats) ? {} : { beats: Math.max(o.beats || 12, Math.min(48, (o.beats || 12) * FEEL.stretchMax + 4, Math.floor((L - 1.5) * (o.bpm || 100) / 60))) }),
};
// Play a conversation while the player does something else. Activities inside stretch to fit the lines.
// during(g, 'group', async (g, b) => { await scrub(g, {...}); }, { on, parts, tail, with })
// `parts` is how many activities share the lines.
export async function during(g, spec, fn, o = {}) {
  const b = banter(g, spec, o), prev = g._over, G = g.games, saved = {};
  g._over = { b, gen: g.gen, share: 1 / (o.parts || 1) };
  // Keep the untouched games, in case an earlier scene was cut short mid-activity.
  const base = g._games ||= Object.fromEntries(Object.keys(FIT).map(k => [k, G[k]])), gen = g.gen;
  for (const k in FIT) { saved[k] = prev?.gen === gen ? G[k] : base[k]; G[k] = (spec_ = {}) => { if (g.gen !== gen) return base[k](spec_); if (k === 'rhythm' && spec_.music) spec_ = { ...spec_, ...onBeat(g, spec_) }; const L = talkLeft(g); return base[k](L > 0 && spec_.fit !== false ? { ...spec_, ...FIT[k](spec_, L) } : spec_); }; }
  const pals = (o.with || []).map(w => g.actor(w)).filter(Boolean);
  pals.forEach((a, i) => a.follow(g.player, { gap: 1.6, side: i % 2 ? -1.8 : 1.8 }));
  const r = await fn(g, b);
  Object.assign(G, saved); g._over = prev;
  if (!b.done && o.todo) await fill(g, b, o);
  for (const a of pals) a.follow(null);
  if (o.finish !== false) await finish(g, b, o);
  return r;
}
// Keep offering small jobs around the hero until the conversation is nearly over.
async function fill(g, b, o) {
  if (b.left < 3 || g.quick) return;
  const make = todoOf(g, o.todo), c = g.pos(o.around || g.player), [r0, r1] = o.range || [3, 8], used = [];
  await offer(g, [], { text: o.text || o.fillText || '', walk: true, open: o.open || 2, until: () => b.left < 1.5, more: i => { const at = o.spots ? g.pos(o.spots[i % o.spots.length]) : spotNear(g, c, r0, r1, { from: g.player.pos, avoid: used.slice(-3) }); if (!at) return null; used.push(at); return job(g, make(i), at); } });
}

// Keep busy while a conversation plays. `items` are jobs (or [at, label, do]); `todo` adds more until the talk ends.
// errands(g, spec, items, { text, with, todo, around, range, spots, all })
export async function errands(g, spec, items, o = {}) {
  const list = items.map(it => job(g, Array.isArray(it) ? { at: it[0], label: it[1], do: it[2], ...(it[3] || {}) } : it));
  const was = g.sys.walkOnly; if (o.walk !== false) g.sys.walkOnly = true;
  const pals = (o.with || []).map(w => g.actor(w)).filter(Boolean);
  pals.forEach((a, i) => a.follow(g.player, { gap: 1.8, side: i % 2 ? -1.8 : 1.8 }));
  const b = banter(g, spec, o), make = todoOf(g, o.todo);
  const c = g.pos(o.around || g.player), [r0, r1] = o.range || [3, 8], used = list.map(j => j.at);
  const more = make && (i => { if (b.left < 4 && i >= list.length) return null; const at = o.spots ? g.pos(o.spots[i % o.spots.length]) : spotNear(g, c, r0, r1, { from: g.player.pos, avoid: used.slice(-4) }); if (!at) return null; used.push(at); return job(g, make(i), at); });
  if (o.label && !make) g.counter(o.label, 0, list.length);
  await offer(g, list, { text: o.text || '', more, open: o.open || 2, walk: o.walk !== false, until: o.all || !make ? null : () => b.left < 1.5 && list.every(j => j.taken),
    each: (g, j, n) => { j.taken = true; if (o.label && !make) g.counter(o.label, n, list.length); } });
  g.counter(null);
  for (const a of pals) a.follow(null);
  g.sys.walkOnly = was;
  await finish(g, b, o);
  return b;
}

// A conversation told in steps: each step is [at, label, lines, do?, opts?]. A step's lines start as the player
// sets off toward it and run on into the next walk. `hold: true` on a step waits there for its lines.
export async function steps(g, list, o = {}) {
  const was = g.sys.walkOnly; if (o.walk !== false) g.sys.walkOnly = true;
  const pals = (o.with || []).map(w => g.actor(w)).filter(Boolean);
  pals.forEach((a, i) => a.follow(g.player, { gap: 1.6, side: i % 2 ? -1.8 : 1.8 }));
  const S_ = list.map(st => (Array.isArray(st) ? { at: st[0], label: st[1], lines: st[2], do: st[3], ...(st[4] || {}) } : st));
  const all = [], end = [], gate = [];
  S_.forEach((s, i) => { for (const id of s.lines ? ids(g, s.lines) : []) { all.push(id); gate.push(i); } end.push(all.length); });
  let open = 0;
  const on = Object.assign({}, o.on, ...S_.map(s => s.on || {}));
  const b = banter(g, all, { ...o, on, hold: k => gate[k] > open });
  const leftIn = i => talkLen(g, all.slice(b.i, end[i]));
  for (const [i, s] of S_.entries()) {
    open = i;
    const J = job(g, { ...s, do: null }), text = s.text || o.text || s.label || '';
    if (s.label) await g.use(J.at, s.label, { text, r: s.r ?? J.r }); else await g.reach(J.at, { text, r: s.r ?? 2.5 });
    await J.done(); await s.do?.(g, J, b);
    if (s.hold && leftIn(i) > 0) await g.until(() => b.i >= end[i] || b.done, 60);
    o.each?.(g, i);
  }
  if (o.todo) await fill(g, b, o);
  for (const a of pals) a.follow(null);
  g.sys.walkOnly = was;
  await finish(g, b, { on, tail: o.tail, spill: o.spill, light: o.light, tight: o.tight, cams: o.cams });
}

// ------------------------------------------------------------------ walking and talking
const EMPHATIC = /excited|giddy|angry|furious|pleading|amazed|surprised|panicked|shouting|showman|proud|determined|triumphant/;

// Walk and talk. The pace fits the lines, the first companion walks ahead and stops now and then to make a point,
// and there are things to do on the way.
// walkTalk(g, path, spec, { with, text, stops: [job & { u }], todo, lead, walk, each, on })
// `stops` are authored jobs placed at `at` or at fraction `u` of the route. Give it a long route: outdoors the engine
// films the walkers from the front, so the walk carries the scene. `todo` adds at most a couple of extra stops.
export async function walkTalk(g, path, spec, o = {}) {
  const p = g.player, pals = (o.with || []).map(w => g.actor(w)).filter(Boolean), list = spec ? ids(g, spec) : [];
  const was = { walk: g.sys.walkOnly, mul: g.sys.speedMul }, strolling = o.walk !== false;
  if (strolling) g.sys.walkOnly = true;
  const top = (strolling ? TUNE.walkMps * 1.35 : TUNE.jogMps) * p.pace;
  const T = g.quick ? 0 : talkLen(g, list, o.gap ?? 0.35);
  const route = [[...p.pos], ...path.map(q => g.pos(q))], L = pathLength(route);
  const vmin = Math.min(top, FEEL.strollMinMps * p.pace), vmax = strolling ? Math.min(top, FEEL.strollMaxMps * p.pace) : top;

  // stops along the way
  const stops = (o.stops || []).map((s, i, A) => ({ ...s, u: s.u ?? (i + 0.7) / (A.length + 0.4) }));
  const make = todoOf(g, o.todo);
  if (make) {
    const spare = T - L / (vmin * 1.15) - stops.length * FEEL.strollStopSec, n = o.n ?? clamp(Math.floor(spare / FEEL.strollStopSec), o.min ?? 0, FEEL.strollMaxStops);
    for (let i = 0; i < n; i++) stops.push({ ...make(i), u: (i + 0.6) / (n + 0.3), gen: true });
  }
  for (const s of stops) if (s.at) { const q = g.pos(s.at); let bd = 1e9; for (let d = 0; d <= L; d += 1) { const k = flat(alongPath(route, d).pos, q); if (k < bd) { bd = k; s.u = d / (L || 1); } } }
  stops.sort((a, b) => a.u - b.u);
  const legs = []; let side = 1;
  for (const s of stops) {
    let at = s.at && g.pos(s.at);
    if (!at) { const q = alongPath(route, s.u * L); q.pos = ground(g, q.pos[0], q.pos[2], q.pos[1]); const w = o.spread ?? FEEL.strollSideM; side = -side;
      at = spotNear(g, q.pos, w * 0.5, w, { yaw: q.yaw + side * 1.57, arc: 0.6 }) || spotNear(g, q.pos, w * 0.4, w, { yaw: q.yaw - side * 1.57, arc: 0.6 }) || q.pos; }
    legs.push({ u: s.u, at, job: job(g, s, at) });
  }
  let acc = 0; path.forEach((q, i) => { acc += S.dist(route[i], route[i + 1]); legs.push({ u: acc / (L || 1) + 1e-6, at: q, i }); });
  legs.sort((a, b) => a.u - b.u);
  // Long legs suit the walking camera: skip waypoints that barely bend the route.
  if (!o.each && !o.exact) for (let i = legs.length - 2; i >= 0; i--) {
    const l = legs[i]; if (l.job) continue;
    const a = i ? g.pos(legs[i - 1].at) : p.pos, m = g.pos(l.at), z = g.pos(legs[i + 1].at), seg = toSegment(m[0], m[2], a, z);
    if (seg.d < FEEL.strollBendM && flat(a, z) < FEEL.strollLegM * 2 && g.world.walkable(ground(g, a[0], a[2], a[1]), ground(g, z[0], z[2], z[1]), 0.5)) legs.splice(i, 1);
  }
  let total = 0, from = p.pos; for (const l of legs) { const q = g.pos(l.at); l.d = (total += flat(from, q)); from = q; }

  // companions
  const lead = o.lead !== false && pals[0] && pals[0].mode === 'walk' && list.length ? pals[0] : null;
  pals.forEach((a, i) => { if (a !== lead) a.follow(p, { gap: 1.2, side: (i % 2 ? -1 : 1) * (o.side ?? 1.9) }); });
  let pause = 0, goal = g.pos(legs[0].at), since = 1, repath = 0;
  if (lead) { lead.follow(null); lead.turn(null); }
  const b = list.length ? banter(g, list, { ...o, hold: () => !!lead && lead.distTo(p) > 16, each: (g, id, i) => {
    const l = g.lines[id]; if (!lead || !l) return; since++;
    const sp = g.speaker(l);
    if (FEEL.on.strollPauses && o.pauses !== false && !g.cam.stroll?.active && sp === lead && (since >= FEEL.strollPauseEvery || (since > 1 && (EMPHATIC.test(l.mood) || (l.power || 0) >= 0.8))) && lead.distTo(p) < 8) {
      since = 0; pause = Math.min(FEEL.strollPauseSec * 1.5, g.lengthOf({ id, ...l }) * 0.7); lead.stop(); lead.turn(p);
      if (!l.anim) lead.play(lead.info.rig === 'biped' ? g.rand.pick(['hands_out', 'point', 'shrug', 'present']) : g.rand.pick(['hop', 'shake_ears', 'nod', 'bray']));
    }
    o.eachLine?.(g, id, i);
  } }) : null;

  let leg = legs[0], jobsLeft = stops.length;
  const tick = g.every(dt => {
    if (b && strolling && !g.quick) {
      const rem = total - leg.d + flat(p.pos, goal);
      const time = b.left - jobsLeft * 2.5;
      const v = time > 1 ? clamp(rem / time, vmin, vmax) : vmax;
      g.sys.speedMul = (pause > 0 && lead && lead.distTo(p) < 4 ? Math.min(v, vmin) : v) / top;
    }
    if (!lead || lead.gone) return;
    // The walking camera keeps companions abreast by itself.
    if (g.cam.stroll?.active) { pause = 0; if (!lead.leader && !lead.goal) lead.follow(p, { gap: 1.2, side: o.side ?? 1.9 }); return; }
    if (pause > 0) { pause -= dt; if (pause <= 0) { lead.turn(null); repath = 0; } return; }
    if ((repath -= dt) > 0) return; repath = 0.5;
    const d = lead.distTo(p), toGoal = flat(p.pos, goal), yaw = heading(p.pos, goal);
    if (d > FEEL.strollWaitM && flat(lead.pos, goal) < toGoal) { lead.stop(); lead.turn(p); return; }
    if (d > 40) { S.warp(g, lead, S.freeSpot(g, p, 2, 2.5)); return; }
    let want = offset(p.pos, yaw, o.side ?? 1.6, 0, Math.min(FEEL.strollLeadM, Math.max(0, toGoal - 0.5)));
    want = ground(g, want[0], want[2], p.pos[1]);
    if (!g.world.walkable(p.pos, want, 0.4)) want = offset(p.pos, yaw, 0, 0, Math.min(2.5, toGoal));
    if (flat(lead.pos, want) > 1) { lead.turn(null); lead.walk(want, { speed: clamp(Math.max(p.speed * 1.15, d * 0.8), 1.3 * lead.pace, TUNE.runMps * lead.pace), near: 0.4 }); }
    else if (!lead.goal) lead.turn(p);
  });

  for (const l of legs) {
    leg = l; goal = g.pos(l.at);
    if (l.job) {
      const J = l.job;
      if (J.label) await g.use(J.at, J.label, { text: J.text || o.text || J.label, r: J.r }); else await g.reach(J.at, { text: J.text || o.text || '', r: J.r, keep: true });
      jobsLeft--; await J.done();
    } else {
      await g.reach(l.at, { text: o.text || '', r: o.r || 3, keep: true, hint: o.hint });
      await o.each?.(g, l.i);
    }
  }
  tick(); g.ui.goal = ''; g.sys.speedMul = was.mul;
  if (lead) { lead.stop(); lead.turn(null); }
  for (const a of pals) a.follow(null);
  g.sys.walkOnly = was.walk;
  if (b && o.finish !== false) {
    for (const [i, a] of pals.entries()) { if (a.distTo(p) > 5) a.run(S.freeSpot(g, p, 2.6, i % 2 ? -0.8 : 0.8), { speed: 5 }).then(() => a.turn(p)); else a.turn(p); }
    await finish(g, b, { on: o.on, spill: o.spill, tail: o.tail, light: o.light, tight: o.tight, cams: o.cams }); S.unface(pals, p);
  }
  return b;
}

// Keep after someone who stalks from spot to spot while the two of you talk. They move on when you catch up.
// pursue(g, who, [spots], spec, { text, speed, r })
export async function pursue(g, who, spots, spec, o = {}) {
  const a = g.actor(who), p = g.player, b = banter(g, spec, { ...o, hold: () => a.distTo(p) > (o.earshot || 14) });
  a.follow(null); a.turn(null); a.pose(o.pose || null);
  let i = 0, rest = 0;
  const next = () => { a.turn(null); a.walk(spots[i++ % spots.length], { speed: o.speed || 3 * a.pace }); };
  next(); g.goal(o.text || 'Keep up', a);
  await g.job(dt => {
    if (b.done || (g.quick && i > 1)) return true;
    if (!a.goal) { a.turn(p); rest += dt; if (a.distTo(p) < (o.r || 3.5) && rest > (o.rest ?? 1.5)) { rest = 0; next(); } }
    return false;
  }, { kind: 'pursue', bot: (inp, j) => { if (a.distTo(p) > 2.5) g.botGo(a, j, false); }, end: () => { g.ui.goal = ''; g.ui.mark = null; } });
  a.stop(); a.pose(null);
  await finish(g, b, o);
}
