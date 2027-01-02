// Chapter 20: a spilled pint, a bag eased out from under a sleeping arm, and the long walk across the river into an ordinary life.
import { chapter, scene, Play, K, cam, move, fnCam, angle, ots, eyes, track, cover, cycle, ask, press, errand, seatAll, drive, quiet, out, black, group, orbit, handheld, arrange, allLook, walkers, traffic, locker, clamp, damp, lerp, wrap, dist2, ring, disc, FOLK, PI, N, S, E, W } from './kit.js';
import { Brawl, Wreck } from '../../play/brawl.js';
import { Sneak } from '../../play/sneak.js';
import { veil, scrap } from '../fall/fx.js';
import { haloOf } from './fx.js';
import { lens, pubSmoke, wisp, cigSmoke, flame, puddle, curtains, blues, tunnel, sunrise, arms, helmets } from './finale.js';
import { rest, bedding } from './rest.js';
import lines from './lines/getaway.js';

const GANG = ['renton', 'sickboy', 'begbie', 'spud'];
const BAG = 'holdall';
const cast = (g, ...ids) => ids.map(id => g.who(id));

// A shot of someone from a fixed offset.
const from = (g, who, dx, dy, dz, fov = 34, o = {}) => { const h = eyes(g, who); return cam([h[0] + dx, h[1] + dy, h[2] + dz], [h[0], h[1] - (o.drop ?? 0.08), h[2]], fov, { dof: 0.7, push: 0.06, ...o }); };
// A shot of `who` taken from the direction of `other`, swung aside by `side` radians.
function toward(g, who, other, side = 0.4, dist = 1.5, fov = 34, o = {}) {
  const h = eyes(g, who), t = Array.isArray(other) ? other : eyes(g, other), a = Math.atan2(t[0] - h[0], t[2] - h[2]) + side;
  return cam([h[0] + Math.sin(a) * dist, h[1] + (o.lift || 0), h[2] + Math.cos(a) * dist], [h[0], h[1] - (o.drop ?? 0.08), h[2]], fov, { dof: 0.7, push: 0.06, ...o });
}
// A moving camera that keeps depth of field: fn(dt) gives { pos, at, fov }.
function dolly(g, L, fn, o = {}) {
  let r = fn(0); const C = { mode: 'fn', ...o, fn: dt => (r = fn(dt)) };
  L.dof = o.dof ?? 0.8; L.wide = o.wide ?? 1.5; L.focus = () => Math.hypot(r.pos[0] - r.at[0], r.pos[1] - r.at[1], r.pos[2] - r.at[2]) + (o.pull || 0);
  g.cam(C); return C;
}
const unlens = L => { L.dof = undefined; L.focus = undefined; L.wide = 1; };

// ============================================================ the pub
const PUB = { set: 'londonpub', place: 'A pub near Victoria', look: 'golden', inside: 'pub', ins: { bakeI: 0.9, lampI: 0.6, exp: 1.05, sun: 0.8, bake: [0.7, 0.8, 1.0], lamp: [1.0, 0.62, 0.36], pane: [1.2, 1.2, 1.2] }, amb: 'pub' };
const SEAT = { sickboy: 't0', begbie: 't1', renton: 't2', spud: 't3' };
const DRINKERS = ['man', 'woman', 'man3', 'oldman', 'woman3', 'panel2', 'man2', 'woman2', 'mrhouston'];
const FIGHTERS = ['man', 'man2', 'man3', 'mrhouston', 'punter', 'man'];
const DRINKER = 'londoner';
const seated = (id, o = {}) => [id, SEAT[id], 'sit', { fixed: true, ...o }];
const BARMAID = ['londoner2', 'keeper', 'idle', { fixed: true }];
const BAGAT = { x: -5.25, y: 0.5, z: 4.55, ry: 0.15 };

// Fills the room and lays the table.
function pub(g, o = {}) {
  arms(g); pubSmoke(g, o.smoke ?? 1);
  const L = { smoke: 0.05, smokeCol: [0.1, 0.1, 0.1] }; lens(g, L);
  g.prop('s_ashtray', { x: -5.25, y: 0.75, z: 3.35 }); wisp(g, [-5.25, 0.78, 3.35], { h: 0.6, w: 0.16, a: 0.1 });
  const glasses = [[-5.5, 3.1], [-5.5, 3.7], [-5.0, 3.1], [-5.0, 3.7]].map(([x, z], i) => g.prop(o.full ? 'pint' : i % 2 ? 'halfpint' : 'emptyglass', { x, y: 0.75, z }));
  g.prop('cigs', { x: -5.05, y: 0.75, z: 3.45, ry: 0.4 });
  g.light([-4.8, 2.2, 3.4], '#ffb070', 0.2, 5);
  const folk = seatAll(g, ['p1', 'p2', 'p5', 'p3', 'p7', 'p9', 'p0', 'p6', 'p4', 'p8', 'p10'], DRINKERS, ['sit', 'sitTalk', 'sit', 'sitThink']);
  const stand = [];
  const spots = o.spots || ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'];
  const n = Math.max(3, Math.round(spots.length * Math.max(0.6, g.crowdK ?? 1)));
  spots.slice(0, n).forEach((a, i) => stand.push(g.add('d' + i, DRINKERS[(i * 2 + 2) % DRINKERS.length], a, { anim: ['drink', 'talk', 'listen', 'laugh', 'talk2', 'drink'][i % 6], extra: true, fixed: true, hold: i % 3 === 1 ? undefined : i % 2 ? 'stout' : 'pint' })));
  return { L, glasses, folk, stand, all: [...folk, ...stand] };
}
const MORE = [[-1.2, -2.4, 0.6], [-0.8, -1.8, -2.5], [0.2, 2.9, 2.0], [0.9, 2.6, -1.1], [3.0, 1.8, 0.3], [3.2, 2.5, -2.8], [-1.6, -3.5, N], [2.2, -3.5, N]];
const BUSY = ['d0', 'd3', 'd5', 'd6', 'd4', 'd2', 'd1', 'd7', ...MORE];

// Coverage round the table.
function round4(g) {
  const P = id => g.who(id);
  const bench = (id, k = 0) => () => { const h = eyes(g, P(id)), s = h[2] < 3.4 ? 1 : -1; return cam([h[0] + 1.25 - k * 0.3, h[1] + 0.02, h[2] + s * (0.42 - k * 0.15)], [h[0], h[1] - 0.07, h[2]], 30, { dof: 0.8, push: 0.07 }); };
  const chair = (id, k = 0) => () => { const h = eyes(g, P(id)), s = h[2] < 3.4 ? 1 : -1; return cam([h[0] - 1.25 + k * 0.25, h[1] + 0.0, h[2] + s * (0.36 - k * 0.2)], [h[0], h[1] - 0.1, h[2]], 33, { dof: 0.8, push: 0.07 }); };
  const one = id => (id === 'sickboy' || id === 'begbie' ? cycle(bench(id), bench(id, 1)) : cycle(chair(id), chair(id, 1)));
  const front = cam([-3.3, 1.5, 3.4], [-6.0, 1.2, 3.4], 42, { dof: 0.4, push: 0.06 });            // onto the bench
  const back = cam([-6.3, 1.35, 3.4], [-4.4, 1.15, 3.4], 58, { dof: 0.5, push: 0.05 });             // from the bench, out into the pub
  const end = cam([-5.25, 1.0, 5.6], [-5.25, 1.05, 3.2], 52, { dof: 0.6, push: 0.06 });             // over the bag
  const side = cam([-3.3, 1.6, 1.3], [-5.3, 1.0, 3.5], 46, { dof: 0.4, push: 0.06 });
  const bag = cam([-4.5, 0.95, 5.2], [-5.25, 0.68, 4.55], 40, { dof: 0.9, push: 0.15 });
  const C = { '*': front }; for (const id of GANG) C[id] = one(id);
  const G = group(g, GANG.filter(id => g.cast[id]), { wide: front, cams: C });
  return Object.assign(G, { front, back, end, side, bag, bench, chair });
}

// ------------------------------------------------------------ plans
const plans = scene({
  id: 'plans', title: 'Grand investments', ...PUB, music: 'swagger', extra: DRINKERS,
  me: ['renton', SEAT.renton, 'sit', { fixed: true }], cast: { sickboy: seated('sickboy'), begbie: seated('begbie'), spud: seated('spud'), barmaid: BARMAID },
  props: { bag: [BAG, BAGAT] },
  *run(g) {
    const [me, sb, beg, spud] = cast(g, ...GANG); g.intensity = 0.3;
    pub(g, { spots: BUSY, full: true });
    const T = round4(g);
    g.cam(move([0.5, 1.9, 0.2], [-1.5, 1.7, 1.6], [-5.3, 1.1, 3.4], 5, 50, { dof: 0.2 })); yield 3;
    // a toast to sixteen grand
    for (const p of [me, sb, beg, spud]) { p.hold('pint'); p.arms = 'raise'; p.armsK = 0; }
    g.cam(cam([-5.25, 1.25, 5.0], [-5.25, 1.05, 3.3], 55, { dof: 0.5 }));
    yield g.tween(0.8, u => { for (const p of [me, sb, beg, spud]) p.armsK = u; }, 'out');
    g.cam(cam([-5.25, 1.35, 5.4], [-5.6, 1.1, 3.3], 55, { dof: 0.5 })); yield 0.3;
    g.sfx('clink'); g.sfx('laugh', 0.5); g.burst('beer', [-5.25, 1.15, 3.4], 4, 0.3);
    yield g.freeze('FOUR GRAND EACH', 'Give or take', { sec: 1.8 });
    for (const p of [me, sb, beg, spud]) { p.arms = null; p.hold(null); }
    g.cam(T.front);
    yield T.say('open', { 0: T.front });
    yield T.choose(['islandA', 'islandB'], { reply: 'islandR' });
    yield T.say('plans', { 1: T.chair('spud', 1) });
    yield T.say('plans2', {}, { 0: () => g.sfx('laugh', 0.4), 1: () => spud.act('no', 0.8) });
    yield T.say('plans3');
    yield T.say('yours');
    yield T.choose(['yoursA', 'yoursB', 'yoursC']);
    yield 0.4;
  },
});

// ------------------------------------------------------------ whose round
const round = scene({
  id: 'round', title: 'Whose round', ...PUB, music: 'swagger', card: false, extra: DRINKERS,
  me: ['renton', SEAT.renton, 'sit', { fixed: true }], cast: { sickboy: seated('sickboy'), begbie: seated('begbie'), spud: seated('spud'), barmaid: BARMAID },
  props: { bag: [BAG, BAGAT] },
  *run(g) {
    const [me, sb, beg, spud] = cast(g, ...GANG); g.intensity = 0.25;
    pub(g, { spots: BUSY });
    const T = round4(g);
    yield T.say('round', { 0: T.front }, { 1: () => sb.act('shrug', 1) });
    g.cam(T.chair('renton')()); yield 0.8;
    yield T.say('round2');
    // Sick Boy gets up
    sb.fixed = false; sb.place([-5.6, 2.15, 0.6], 'idle'); sb.face(me, true);
    const up = p => () => toward(g, p, me, 0.5, 1.5, 36, { lift: -0.15 });
    const down = p => () => toward(g, me, p, -0.45, 1.4, 34, { lift: 0.2 });
    yield T.say('loo', { 0: up(sb) }, { 0: () => { sb.arms = 'point'; } });
    sb.arms = null;
    yield T.say('loo2', { renton: down(sb), sickboy: up(sb) });
    sb.walk([[-4.2, 1.6], [-4.3, -2.6], [-6.0, -3.2]], { speed: 1.6 }); g.after(4.5, () => { sb.hide(); g.sfx('door', 0.4); });
    beg.fixed = false; beg.place([-3.9, 2.0, 0], 'idle'); beg.face(me, true);
    const downB = () => { sb.hide(); return toward(g, me, beg, 0.45, 1.4, 34, { lift: 0.2 }); };
    const C = { begbie: () => toward(g, beg, me, -0.6, 1.5, 36, { lift: -0.2 }), renton: downB };
    yield T.say('loo3', C, { 1: () => { g.music(null); beg.arms = 'point'; } });
    yield T.say('loo4', C);
    beg.arms = null; g.sfx('sting', 0.4);
    yield T.say('loo5', { 0: toward(g, beg, me, -0.45, 1.15, 32, { lift: -0.15, push: 0.12 }) });
    yield T.say('loo6', C);
    g.cam(cam([-5.3, 1.7, 3.4], [-1, 1.3, -2.5], 50, { dof: 0.4 }));
    beg.walk([[-3.0, 0.5], [-0.5, -3.4]], { speed: 1.7 });
    yield 2.2;
  },
});

// ------------------------------------------------------------ alone with Spud
// Look round the room from your seat and weigh up the way out.
class Weigh extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o; this.controls = { move: 'x', moveLabel: 'Look round', act: 'Weigh up' }; this.help = 'Look round the pub and weigh up your chances.';
    this.eye = o.eye; this.yaw = o.yaw; this.pitch = -0.05; this.k = 0; this.got = 0;
    this.list = o.targets.map(t => { const h = t.at, dx = h[0] - this.eye[0], dz = h[2] - this.eye[2]; return { ...t, h, yaw: Math.atan2(dx, dz), pitch: Math.atan2(h[1] - this.eye[1], Math.hypot(dx, dz)) }; });
    this.me.hide();
    g.cam(fnCam(() => { const e = this.eye, c = Math.cos(this.pitch); return { pos: e, at: [e[0] + Math.sin(this.yaw) * c, e[1] + Math.sin(this.pitch), e[2] + Math.cos(this.yaw) * c], fov: 58 - this.k * 16 - (this.zoom || 0) }; }));
    this.zoom = 0; this.hud();
  }
  hud() { this.g.count(this.got, this.list.length, 'weighed up'); this.g.mark(this.list.filter(t => !t.done).map(t => ({ p: { x: t.h[0], y: t.h[1] - 1, z: t.h[2] }, small: true, h: 1.25 }))); }
  tick(dt, inp) {
    const g = this.g; this.yaw = wrap(this.yaw - (inp.x || 0) * K.weighTurnPerSec * dt);
    let best = null, bd = 9; for (const t of this.list) { if (t.done) continue; const d = Math.abs(wrap(t.yaw - this.yaw)); if (d < bd) { bd = d; best = t; } }
    const on = best && bd < K.weighZoneRad ? best : null;
    if (on && Math.abs(inp.x || 0) < 0.2) this.yaw += wrap(on.yaw - this.yaw) * Math.min(1, dt * 4);
    this.pitch = damp(this.pitch, best && bd < 0.6 ? best.pitch - 0.04 : -0.05, 5, dt);
    this.zoom = damp(this.zoom, on ? on.zoom || 0 : 0, 4, dt);
    this.k = on && (inp.held || this.k > 0 && this.latch) ? this.k + dt / K.weighHoldSec : Math.max(0, this.k - dt * 3);
    if (inp.act) { if (on) { this.latch = true; this.k = Math.max(this.k, 0.01); } else g.sfx('deny', 0.3); }
    if (!on) this.latch = false;
    if (on && on !== this.was) g.sfx('tick', 0.4); this.was = on;
    this.prompt = on ? on.label : '';
    g.meter('look', on ? on.label : 'Looking round', on ? 0.15 + this.k * 0.85 : clamp(1 - bd / 2, 0, 0.5), { kind: on ? 'good' : 'warn' });
    if (on && this.k >= 1) {
      on.done = true; this.got++; this.k = 0; this.latch = false; this.prompt = ''; g.sfx('heartbeat', 0.6); g.toast(on.text); this.hud();
      if (this.got >= this.list.length) this.finish(1, {}, 1.2);
    }
  }
  auto() { const t = this.list.find(t => !t.done); if (!t || this.t < 1) return {}; const d = wrap(t.yaw - this.yaw); return Math.abs(d) < 0.1 ? { held: true } : { x: clamp(-d * 4, -1, 1) }; }
  end_() { this.me.show(); }
}
Weigh.id = 'weigh';

const alone = scene({
  id: 'alone', title: 'Fancy it?', ...PUB, music: 'tense', card: false, extra: DRINKERS,
  me: ['renton', SEAT.renton, 'sit', { fixed: true }],
  cast: { spud: seated('spud'), begbie: ['begbie', 'bar', 'idle', { fixed: true }], sickboy: ['sickboy', 'loo', 'idle', { hidden: true }], barmaid: BARMAID },
  props: { bag: [BAG, BAGAT] },
  *run(g) {
    const [me, sb, beg, spud] = cast(g, ...GANG); g.intensity = 0.2;
    pub(g, { spots: ['d0', 'd3', 'd2', 'd4', 'd1', 'd7', [3.0, 1.8, 0.3], [3.2, 2.5, -2.8]] });
    const T = round4(g);
    // the two of them, turned to each other
    me.place([-4.5, 2.9, -0.6], 'sit'); spud.place([-4.5, 3.9, N + 0.6], 'sit'); me.look(spud); spud.look(me);
    const pair = cam([-6.2, 1.35, 3.4], [-4.5, 1.15, 3.4], 52, { dof: 0.5, push: 0.08 });
    const onR = () => toward(g, me, spud, -0.95, 1.25, 30, { push: 0.1, dof: 0.9 }), onS = () => toward(g, spud, me, 0.6, 1.25, 32, { push: 0.1, dof: 0.9 });
    const G = group(g, ['renton', 'spud'], { wide: pair, cams: { renton: onR, spud: onS } });
    g.cam(pair); yield 0.8;
    yield g.play(Weigh, { goal: 'Franco and Sick Boy are both away. Weigh it up.', weight: 0, eye: [-4.45, 1.35, 2.95], yaw: 2.4,
      targets: [
        { at: [-5.25, 0.7, 4.55], label: 'The bag', text: 'Sixteen grand, within reach' },
        { at: [-0.5, 1.6, -3.5], label: 'Franco at the bar', text: 'Franco has his back turned', zoom: 22 },
        { at: [-6.4, 1.5, -3.2], label: 'The gents', text: 'Sick Boy is still in there', zoom: 22 },
        { at: [3.6, 1.5, 5.9], label: 'The door', text: 'Ten seconds to the street', zoom: 22 },
      ] });
    g.cam(T.bag); yield 1.2;
    yield press(g, 'Lean in', { goal: 'Say it to Spud', cam: pair });
    me.pose('sitThink');
    yield G.say('game');
    g.cam(onS()); yield 1.4;
    yield G.say('game2');
    yield G.say('serious');
    g.intensity = 0.6;
    const i = yield G.choose(['seriousA', 'seriousB', 'seriousC'], { limit: 10, fallback: 0 });
    if (i < 2) yield G.say('seriousR');
    else { g.cam(onS()); spud.act('shrug', 1); g.sfx('laugh', 0.25); yield 1.2; }
    // Sick Boy is back
    me.look(null); spud.look(null); g.music(null);
    yield g.cut(() => { me.place(SEAT.renton, 'sit'); spud.place(SEAT.spud, 'sit'); sb.place([-4.0, 1.9, -0.4], 'arms').show(); sb.face(me, true); }, 0.15);
    const onB = toward(g, sb, me, -0.6, 1.6, 36, { lift: -0.15 });
    const G2 = group(g, ['renton', 'sickboy'], { wide: T.side, cams: { sickboy: onB, renton: toward(g, me, sb, 0.4, 1.4, 34, { lift: 0.15 }) } });
    yield G2.say('back');
    yield G2.choose(['backA', 'backB'], { reply: 'backR' });
    sb.place(SEAT.sickboy, 'sit'); sb.fixed = true;
    yield T.say('where', { 0: T.front }, { 0: () => sb.look(beg) });
    yield 0.3;
  },
});

// ------------------------------------------------------------ the spilled pint
const SP = [-1.3, 0.6], SP2 = [-0.6, 1.25];   // where Begbie and the drinker collide
const spill = scene({
  id: 'spill', title: 'A spilled pint', ...PUB, music: null, card: false, extra: DRINKERS,
  me: ['renton', SEAT.renton, 'sit', { fixed: true }],
  cast: { sickboy: seated('sickboy'), spud: seated('spud'), begbie: ['begbie', [0.2, -2.6, -0.5], 'idle', { hold: 'pinttray', fixed: true }],
    drinker: [DRINKER, [SP2[0] + 0.3, SP2[1] + 0.2, 0.8], 'laugh', { fixed: true, hold: 'pint' }], mate: ['hardman', [0.5, 1.9, -2.3], 'listen', { extra: true, fixed: true, hold: 'pint' }], mate2: ['man3', [0.3, 1.0, -1.2], 'talk', { extra: true, fixed: true }], barmaid: BARMAID },
  props: { bag: [BAG, BAGAT] },
  *run(g) {
    const [me, sb, beg, spud, dr, m1, m2] = cast(g, ...GANG, 'drinker', 'mate', 'mate2');
    const R = pub(g, { spots: ['d0', 'd3', 'd2', 'd4', 'd1', 'd7', [2.2, -3.5, N], [3.0, 1.8, 0.3]] });
    // Begbie threads his way back through the crowd
    g.cam(cam([-4.0, 1.4, 3.0], [-0.5, 1.4, -1.5], 36, { dof: 0.6 }));
    beg.walk(SP, { speed: 1.1, direct: true });
    yield 1.6;
    g.cam(cam([-2.9, 1.45, 2.6], [-1.0, 1.25, 0.9], 44, { dof: 0.5 }));
    yield 1.3;
    dr.act('stumble', 0.6); g.tween(0.4, u => { dr.b.x = lerp(SP2[0] + 0.3, SP2[0], u); dr.b.z = lerp(SP2[1] + 0.2, SP2[1], u); });
    yield 0.25;
    beg.place([...SP, 0], 'idle'); beg.face(dr, true);
    g.sfx('bump'); g.sfx('splash', 0.7); g.sfx('clink'); g.burst('beer', [beg.x + beg.b.fx * 0.4 - 0.15, 1.05, beg.z + beg.b.fz * 0.4 + 0.15], 12, 0.5); g.burst('beer', [dr.x - 0.3, 1.2, dr.z + 0.1], 6, 0.4); puddle(g, beg.x + beg.b.fx * 0.3, beg.z + beg.b.fz * 0.3, 0.35); g.shake(0.2); g.slowmo(0.4, 0.6);
    beg.act('stumble', 0.5); yield 0.6;
    dr.face(beg); dr.pose('idle'); m1.face(beg); m2.face(beg); m1.pose('idle'); m2.pose('idle');
    const two = cam([-3.0, 1.55, 2.6], [-0.95, 1.4, 0.9], 44, { dof: 0.5, push: 0.06 });
    const onB = toward(g, beg, dr, -0.75, 1.5, 34), onB2 = toward(g, beg, dr, -0.7, 1.15, 32, { push: 0.12 });
    const onD = toward(g, dr, beg, 0.7, 1.5, 34);
    const G = group(g, ['begbie', 'drinker'], { wide: two, cams: { begbie: cycle(onB, onB2), drinker: onD } });
    g.music('tense'); g.intensity = 0.4;
    yield G.say('spill', { 0: two }, { 1: () => { dr.hold(null); dr.arms = 'calm'; } });
    yield G.say('spill2', { begbie: onB }, { 0: () => { beg.arms = null; }, 2: () => { g.intensity = 0.7; for (const p of R.stand) { p.face(beg); p.pose('look'); } } });
    dr.arms = null;
    // the others get up
    sb.fixed = spud.fixed = false; sb.place([-2.6, 0.4, E], 'nervous'); spud.place([-2.5, 1.8, 2.0], 'nervous'); sb.face(beg, true); spud.face(beg, true);
    me.place([-4.5, 2.9, 2.2], 'sit');
    const C = { renton: toward(g, me, beg, 0.5, 1.5, 34), sickboy: toward(g, sb, beg, -0.5, 1.4, 34), begbie: () => { beg.face(sb, true); return toward(g, beg, sb, -0.5, 1.4, 34); } };
    g.cam(cam([-5.6, 1.7, 2.4], [-1.2, 1.3, 1.0], 46, { dof: 0.4 }));
    const i = yield g.choose('Franco is about to go off', ['Tell him to leave it', 'Let Sick Boy handle it'], { cam: false, limit: 8, fallback: 1 });
    yield cover(g, i ? 'calmB' : 'calmA', C);
    yield cover(g, 'calmR', { 0: C.begbie });
    beg.face(dr, true);
    yield cover(g, 'snap', { 0: toward(g, dr, beg, 0.5, 1.2, 32, { push: 0.12 }) });
    // the tray drops
    g.music(null); g.amb('quiet');
    g.cam(onB2); beg.mood('cold'); yield 1.0;
    beg.hold(null);
    const tray = g.prop('pinttray', { x: beg.x + beg.b.fx * 0.4, y: 1.1, z: beg.z + beg.b.fz * 0.4 });
    // side on, both men in frame from head to foot as it falls
    const px = -beg.b.fz, pz = beg.b.fx, sg = px < 0 ? 1 : -1;
    sb.place([-3.4, -0.4, E], 'nervous'); spud.place([-3.9, 3.2, 2.0], 'nervous'); sb.face(beg, true); spud.face(beg, true);
    g.cam(cam([tray.x + px * sg * 3.2, 1.2, tray.z + pz * sg * 3.2], [tray.x, 1.0, tray.z], 48, { dof: 0.4, push: 0.08 }));
    g.tween(0.7, u => { tray.y = 1.1 * (1 - u); tray.rx = u * 0.8; }, 'in'); dr.look({ x: tray.x, y: 0, z: tray.z });
    yield 0.7; tray.remove();
    g.sfx('smash'); g.sfx('glass'); g.burst('glass', [tray.x, 0.15, tray.z], 12, 0.35); g.burst('beer', [tray.x, 0.12, tray.z], 14, 0.5); puddle(g, tray.x, tray.z, 0.6); g.prop('shards', [tray.x, tray.z, 0.5]);
    yield 0.5;
    beg.place(g.near(dr, 0.85), 'guard'); dr.pose('guard'); dr.look(null); dr.hold(null);
    g.cam(cam([-2.3, 1.45, 2.2], [-0.8, 1.45, 1.05], 44, { dof: 0.4 }));
    beg.act('punch', 0.6); yield 0.2;
    g.sfx('punch'); g.shake(0.6); dr.act('hit', 0.6); yield 0.08;
    yield g.freeze('FRANCO', 'Was having a lovely afternoon', { sec: 1.8 });
    beg.act('punch2', 0.5); yield 0.12; g.sfx('punch', 1, 0.9); dr.pose('fall'); g.sfx('fall'); g.shake(0.4);
    g.music('chase'); g.intensity = 1; g.amb('crowd'); g.sfx('murmur');
    yield 0.8;
  },
});

// ------------------------------------------------------------ the brawl
// The shared brawl in its dodging form, with Spud trying to keep out of the way of flying fists and furniture.
class Melee extends Brawl {
  start() {
    super.start(); this.help = 'Keep clear of the fists. Dodge when the red ring fills.'; this.chat = 0.8; this.said = 0; this.toss_ = 3;
    const me = this.me; let fx = me.x, fz = me.z;
    this.view(dt => { fx = damp(fx, me.x, 4, dt); fz = damp(fz, me.z, 4, dt); return { pos: [clamp(fx - 0.8, -3, 3), 2.9, clamp(fz + 3.8, 1.5, 5.6)], at: [fx, 0.9, fz - 0.6], fov: 60 }; }, { yaw: N });
  }
  hud() { super.hud(); this.g.meter('hp', this.hp <= 2 ? 'Nearly flattened' : 'Still standing', this.hp / this.max, { kind: this.hp <= 2 ? 'bad' : 'good' }); }
  tick(dt, inp) {
    super.tick(dt, inp); if (this.over) return;
    const g = this.g;
    if ((this.chat -= dt) <= 0 && !g.voice) { this.chat = 2.2; g.over(`brawlBark.${this.said++ % 5}`); }
    // chairs and glasses sail across the room
    if ((this.toss_ -= dt) <= 0) {
      this.toss_ = this.r(1.5, 3); const a = this.r(0, 6.28), c = this.centre, x = c.x + Math.sin(a) * 3.5, z = c.z + Math.cos(a) * 3;
      const P = this.prop(this.one(['g_pint', 'g_bottle', 'g_stool']), { x, y: 1.6, z });
      this.toss(P, -Math.sin(a) * 5, 2.5, -Math.cos(a) * 5, { life: 2.5, sfx: P.model === 'g_stool' ? 'thud' : 'smash' });
    }
  }
}
Melee.id = 'brawl';

// Pairs of drinkers laying into each other in the background.
function scuffle(g, pairs) {
  const L = pairs.map(([p, q], i) => ({ p, q, t: 0.3 + i * 0.4 }));
  for (const s of L) { s.p.face(s.q, true); s.q.face(s.p, true); s.p.pose('guard'); s.q.pose('guard'); s.p.hold(null); s.q.hold(null); }
  const h = g.every(dt => {
    for (const s of L) if ((s.t -= dt) <= 0) {
      s.t = 0.7 + g.rand() * 0.9; [s.p, s.q] = [s.q, s.p];
      s.p.act(['punch', 'punch2', 'shove', 'swing', 'headbutt'][Math.floor(g.rand() * 5)], 0.5);
      const q = s.q; g.after(0.15, () => { q.act(g.rand() < 0.5 ? 'hit' : 'stumble', 0.45); if (q.dist(g.me) < 8) g.sfx('punch', 0.35, 0.9 + g.rand() * 0.3); });
    }
  });
  return { remove() { h.remove(); } };
}
const debris = g => {
  [[0.5, 1.5, 0.4], [2.8, -1.8, 2], [-2.2, 2.6, 1.2], [3.4, 2.4, 4]].forEach(([x, z, r], i) => g.prop(i % 2 ? 'pubstool' : 's_pubchair', { x, y: 0.2, z, ry: r }, { rz: 1.5 }));
  [[-1, 1, 0], [1.5, -0.5, 2], [0.2, 2.8, 4]].forEach(([x, z, r]) => g.prop('shards', [x, z, r]));
};

const brawl = scene({
  id: 'brawl', title: 'The whole pub', ...PUB, music: 'chase', amb: 'crowd', card: false, extra: [...DRINKERS, ...FIGHTERS], games: ['brawl'],
  me: ['spud', [1.0, 1.2, 2.6], 'nervous'],
  cast: { renton: ['renton', SEAT.renton, 'sitThink', { fixed: true }], sickboy: ['sickboy', [-1.6, -0.6, 1.2], 'guard', { fixed: true }], begbie: ['begbie', [-0.6, -1.6, 1.4], 'guard', { fixed: true }],
    drinker: [DRINKER, [0.4, -1.7, -1.7], 'guard', { fixed: true }], mate: ['hardman', [3.2, 0.2, -1.2], 'guard', { fixed: true }], mate2: ['man3', [0.0, 3.2, 2.8], 'guard', { fixed: true }],
    mate3: ['man2', [3.6, -2.6, -0.6], 'guard', { fixed: true }], barmaid: ['londoner2', 'keeper', 'angry', { fixed: true }] },
  props: { bag: [BAG, { x: -5.3, y: 0.75, z: 2.95, ry: 1.4 }] },
  *run(g) {
    const [me, sb, beg, spud, dr, m1, m2, m3] = cast(g, ...GANG, 'drinker', 'mate', 'mate2', 'mate3'); g.intensity = 1;
    const R = pub(g, { spots: [], smoke: 1.3 });
    for (const p of R.folk) { p.look(beg); }
    const bg = [[-2.6, -2.4], [4.0, 2.0], [-1.4, 3.4]].slice(0, (g.crowdK ?? 1) < 0.6 ? 2 : 3).map(([x, z], i) => [g.add('f' + i, FIGHTERS[i * 2], [x - 0.5, z, E], { extra: true, fixed: true }), g.add('g' + i, FIGHTERS[i * 2 + 1], [x + 0.5, z, W], { extra: true, fixed: true })]);
    const S1 = scuffle(g, [[beg, dr], ...bg]);
    debris(g);
    // Renton does not look up
    g.cam(cam([-5.9, 1.35, 2.6], [-4.6, 1.2, 3.1], 40, { dof: 0.8 }));
    g.over('brawlBark.0'); yield 1.6;
    spud.face(beg, true); g.cam(toward(g, spud, beg, 0.6, 1.7, 40)); spud.arms = 'calm'; yield 0.4;
    yield g.freeze('SPUD', 'Peacemaker', { sec: 1.5 });
    spud.arms = null;
    yield g.play('brawl', { goal: 'As Spud, stay out of the way of the fight', mode: 'dodge', sec: 16, hp: 6, at: [1.2, 0.6], foes: ['mate', 'mate2', { id: 'mate3', throws: true }], soft: true, weight: 0.7, why: 'Spud took one too many' });
    g.hush();
    // back to the one still man in the room
    yield g.cut(() => { for (const p of [m1, m2, m3]) p.place([2.5 + g.rand() * 1.5, -1 + g.rand() * 3, W], 'guard'); spud.place([0.6, -0.4, N], 'nervous'); g.intensity = 0.5; }, 0.15);
    const S2 = scuffle(g, [[m1, m2]]);
    g.beat = 'still';
    me.look({ x: -5.3, y: 0.9, z: 2.95 });
    yield cover(g, 'still', { 0: cam([-5.9, 1.35, 3.9], [-4.85, 1.15, 3.0], 38, { dof: 1, push: 0.15 }) });
    g.cam(cam([-5.0, 1.35, 3.75], [-5.25, 0.78, 3.35], 36, { dof: 0.9, push: 0.1 })); yield 1.4;
    // Spud gets in the way
    S1.remove(); S2.remove();
    yield g.cut(() => {
      beg.place([0.4, -1.0, 0.3], 'angry'); spud.place([0.8, 0.0, N + 0.3], 'idle'); sb.place([-0.8, -0.2, 1.6], 'idle');
      beg.face(spud, true); spud.face(beg, true); sb.face(beg, true);
      dr.place([1.8, -2.2, 1], 'lie'); m1.place([2.8, 0.6, 2], 'sprawl'); m2.place([3.8, -0.8, W], 'cower'); m3.hide();
      for (const [p, q] of bg) { p.hide(); q.hide(); }
      spud.arms = 'calm';
    }, 0.15);
    g.cam(cam([2.6, 1.5, 0.4], [0.6, 1.4, -0.5], 46));
    beg.act('swing', 0.5); yield 0.2; g.sfx('thud'); g.sfx('smash', 0.6); g.burst('glass', [0.6, 1.1, -0.5], 10, 0.5); g.hitstop(100); g.shake(0.4);
    spud.arms = 'clutch'; spud.act('hit', 0.5); g.music(null); g.amb('quiet');
    g.tween(0.5, u => { spud.b.x = lerp(0.8, 1.1, u); spud.b.z = lerp(0, 0.8, u); }); yield 0.6;
    sb.place([0.0, 0.6, 2.6], 'angry'); sb.face(beg, true);
    const C = { spud: () => toward(g, spud, beg, 0.7, 1.5, 36), sickboy: () => toward(g, sb, beg, -0.6, 1.5, 36), begbie: () => toward(g, beg, spud, -0.35, 1.4, 34, { lift: -0.1 }) };
    yield cover(g, 'hurt', C);
    yield cover(g, 'hurt2', C, { 0: () => { beg.face(sb); beg.arms = 'point'; g.shake(0.2); }, 1: () => { beg.arms = null; }, 2: () => beg.face(spud) });
    // anyone else?
    const watch = [[3.6, -2.8], [4.2, 1.6], [2.4, 3.6], [-1.8, -3.2], [-2.8, -2.6]].map(([x, z], i) => { const p = g.add('v' + i, DRINKERS[i + 1], [x, z, 0], { anim: i % 2 ? 'cower' : 'nervous', extra: true, fixed: true }); p.face(beg, true); return p; });
    sb.place([-1.2, 0.2, 1.8], 'nervous'); spud.place([-1.6, 1.0, 2.0], 'sad'); beg.face([3.5, 0.5], true);
    yield cover(g, 'room', { 0: cam([2.6, 1.1, 0.6], [0.4, 1.5, -1.0], 44, { dof: 0.5, push: 0.1 }), 1: cam([-0.8, 1.9, -2.4], [3.4, 1.3, 1.0], 52, { dof: 0.4 }) },
      { 0: () => { beg.pose('angry'); }, 1: () => { beg.arms = 'point'; beg.face(watch[1]); g.after(1, () => beg.face(watch[0])); } });
    beg.arms = null;
    yield 0.5;
  },
});

// ------------------------------------------------------------ the cigarette
// Hold out a light without letting your hand shake.
class Hands extends Play {
  start() {
    const g = this.g, o = this.o; this.controls = { move: 'x', moveLabel: 'Steady', act: 'Hold still' }; this.help = 'Keep your hand steady. Hold to brace it, but not for long.';
    this.v = 0.15; this.vel = 0; this.fill = 0; this.outT = 0; this.grip = 1; this.spent = false; this.next = 1.6; this.warn = 0; this.n = 0; this.beat = 0;
    this.fl = this.own(flame(g, { on: true, at: [...o.at], who: this.me.id, off: [0, 0, 0] }));
    this.me.arms = 'lighter'; this.me.armsK = 0.5;
    const [P, A] = o.view; g.cam(fnCam(() => ({ pos: [P[0] + this.v * 0.03, P[1], P[2]], at: A, fov: 44 - this.fill * 5, roll: this.v * 0.02 })));
  }
  tick(dt, inp) {
    const g = this.g, o = this.o, z = this.easier(K.handsZone);
    this.next -= dt;
    if (this.next <= 0 && !this.warn) { this.warn = K.handsWarnSec; this.dir = this.n++ % 2 ? -1 : 1; g.sfx('creak', 0.5, 0.8); g.toast(o.jolts[this.n % o.jolts.length], 'bad'); o.jolt?.(this.n); }
    if (this.warn > 0 && (this.warn -= dt) <= 0) { this.warn = 0; this.vel += this.dir * this.harder(K.handsJolt, 0.5); this.next = K.handsJoltEverySec * this.r(0.8, 1.3); g.shake(0.1); }
    const brace = inp.held && !this.spent;
    this.grip = clamp(this.grip + (brace ? -0.35 : 0.3) * dt, 0, 1); if (this.grip <= 0) { this.spent = true; g.sfx('breath', 0.5); } if (this.spent && this.grip > 0.4) this.spent = false;
    const calm = brace ? 0.4 : 1;
    this.vel += ((Math.sin(this.t * 1.4) + Math.sin(this.t * 3.1 + 1) * 0.6 + this.v * 0.6) * this.harder(K.handsDriftPerSec) * 1.4 * calm + (inp.x || 0) * K.handsPushPerSec) * dt;
    this.vel *= Math.exp(-(brace ? 3 : 1.5) * dt); this.v = clamp(this.v + this.vel * dt, -1, 1);
    const ok = Math.abs(this.v) < z; if (ok) this.fill += dt / K.handsSec; else this.outT += dt;
    if ((this.beat -= dt) <= 0) { this.beat = ok ? 0.9 : 0.5; g.sfx('heartbeat', ok ? 0.35 : 0.7); }
    this.me.armsK = clamp(0.2 + Math.abs(this.v), 0, 1);
    const j = Math.sin(this.t * 30) * 0.004 * (0.3 + Math.abs(this.v));
    this.fl.off = [o.side[0] * this.v * 0.05 + j, j, o.side[1] * this.v * 0.05];
    g.show({ k: 'balance', v: this.v, zone: z, label: this.warn ? 'Brace…' : 'Steady hands' });
    g.meter('lit', 'Lighting it', this.fill); g.meter('grip', this.spent ? 'Ease off' : 'Grip', this.grip, { kind: this.spent ? 'bad' : 'warn' });
    g.grade({ drain: ok ? 0.15 : 0.4 }, 3);
    if (this.fill >= 1) { g.sfx('breath', 0.6, 0.8); this.finish(clamp(1 - this.outT / K.handsOutSec, 0.3, 1), {}, 0.4); }
    else if (this.outT > this.easier(K.handsOutSec)) this.fail('He saw your hands shake');
  }
  auto() { return { x: clamp(-(this.v * 4 + this.vel * 2), -1, 1), held: this.grip > 0.5 && Math.abs(this.v) > 0.15 }; }
  draw(kit) {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); float e = smoothstep(0.7 - uK * 0.3, 1.15 - uK * 0.3, length(p)); c = vec4(0.0, 0.0, 0.0, e * (0.4 + 0.5 * uK));`, { uK: { value: 0 } });
    return { update: () => { u.uK.value = clamp(Math.abs(this.v) * 1.2, 0, 1); }, dispose: () => scrap(kit) };
  }
  end_() { this.me.arms = null; }
}
Hands.id = 'hands';

const smoke = scene({
  id: 'smoke', title: 'Fetch me a smoke', ...PUB, music: 'dread', amb: 'quiet', card: false, extra: DRINKERS,
  me: ['renton', SEAT.renton, 'sit', { fixed: true }],
  cast: { begbie: ['begbie', [1.2, -0.6, -2.2], 'angry', { fixed: true }], sickboy: ['sickboy', [2.3, 0.9, -2.4], 'nervous', { fixed: true }], spud: ['spud', [2.6, 1.9, W], 'sad', { fixed: true }],
    drinker: [DRINKER, [2.2, -2.6, 1], 'lie', { extra: true, fixed: true }], mate: ['hardman', [3.6, 1.8, 2], 'sprawl', { extra: true, fixed: true }], barmaid: ['londoner2', 'keeper', 'nervous', { fixed: true, extra: true }] },
  props: { bag: [BAG, BAGAT] },
  *run(g) {
    const [me, sb, beg, spud] = cast(g, ...GANG); g.intensity = 0.3;
    const R = pub(g, { spots: [], smoke: 1.2 }); debris(g);
    for (const p of R.folk) p.look(beg);
    [[4.4, -2.6], [-2.0, -3.3], [4.6, 2.6]].forEach(([x, z], i) => g.add('v' + i, DRINKERS[i * 2 + 1], [x, z, 0], { anim: 'nervous', extra: true, fixed: true }).face(beg, true));
    spud.arms = 'clutch'; beg.face(me, true); sb.face(beg, true); spud.face(beg, true);
    me.place([-4.5, 2.9, 2.2], 'sit');
    const onB = () => toward(g, beg, [-1.5, 1.6, -0.2], 0, 1.6, 32, { lift: -0.05, push: 0.1 });
    const onR = () => toward(g, me, beg, -0.5, 1.4, 32, { push: 0.1 });
    const C = { begbie: onB, renton: onR, sickboy: () => toward(g, sb, beg, -0.45, 1.5, 34), spud: () => toward(g, spud, beg, 0.3, 1.5, 34) };
    yield cover(g, 'smoke', { 0: cam([-5.3, 1.6, 2.2], [1.2, 1.5, -0.6], 30, { dof: 0.7, push: 0.1 }) });
    g.cam(onR()); yield 1.0;
    yield cover(g, 'smoke2', C, { 0: () => beg.face(sb), 2: () => { beg.face(sb, true); beg.arms = 'point'; g.shake(0.25); } });
    beg.arms = null; beg.face(me);
    yield cover(g, 'smoke3', C);
    g.cam(onR()); yield 1.0;
    me.fixed = false; me.place([-4.1, 2.3, 2.2], 'idle'); me.act('reach', 0.6); g.sfx('pickup', 0.5);
    yield cover(g, 'smoke4', C);
    g.cam(cam([-2.6, 1.7, 5.3], [-4.9, 0.9, 4.4], 52));
    yield me.walk([-4.6, 4.7], { speed: 1.4, face: [-5.25, 4.55] });
    me.act('pick', 0.8); yield 0.45; g.props.bag.remove(); me.hold(BAG); g.sfx('grab', 0.5);
    // the long walk across the carpet
    const T = { k: 0.2 }; tunnel(g, T); let beat = 0;
    const to = g.near(beg, 1.3);
    g.over('steady');
    yield g.goto(to, 'Take Franco his cigarette and the bag', { r: 0.9, speed: 1.1, gait: 'walkSlow', cam: { dist: 2.4, shoulder: 0.5 }, mark: true,
      tick: dt => { T.k = 0.2 + 0.5 * clamp(1 - me.dist(beg) / 6, 0, 1); if ((beat -= dt) <= 0) { beat = 0.8; g.sfx('heartbeat', 0.5); } } });
    yield quiet(g, 3);
    yield g.cut(() => { T.k = 0; beg.place([1.2, -0.6, -0.9], 'idle'); me.place(g.near(beg, 1.0), 'idle'); sb.place([3.6, 2.6, W], 'nervous'); spud.place([4.2, 2.0, W], 'sad'); g.cam(cam([-1, 1.6, 1], [1, 1.4, -0.4], 42)); }, 0.2);
    const mid = [(me.x + beg.x) / 2, 1.5, (me.z + beg.z) / 2], sx = -beg.b.fz, sz = beg.b.fx;   // across the line between them
    const prof = cam([mid[0] + sx * 2.2, 1.55, mid[2] + sz * 2.2], [mid[0], 1.4, mid[2]], 42, { dof: 0.6, push: 0.06 });
    const closeB = toward(g, beg, me, 0.55, 1.1, 32, { push: 0.1 }), closeR = toward(g, me, beg, -0.55, 1.1, 32, { push: 0.1 });
    g.cam(prof); yield 0.4;
    me.act('reach', 0.7); yield 0.35; me.hold(null); beg.hold(BAG); g.sfx('grab', 0.6); yield 0.6;
    g.cam(closeB); yield 1.0;
    me.hold('cigs'); me.arms = 'offer'; me.armsK = 0.8; g.cam(prof); yield 0.8;
    beg.act('reach', 0.6); yield 0.4; me.hold(null); me.arms = null; beg.hold('cigarette'); beg.arms = 'light'; me.place(g.near(beg, 0.85), 'idle');
    const bag = g.prop(BAG, { x: beg.x - beg.b.fz * 0.45, y: 0, z: beg.z + beg.b.fx * 0.45, ry: beg.ry + 1.4 }); g.sfx('thud', 0.5);
    g.sfx('click');
    const at = [beg.x + beg.b.fx * 0.3, 1.5, beg.z + beg.b.fz * 0.3];
    yield g.play(Hands, { goal: 'Light it for him. Keep your hand steady.', at, side: [sx, sz], view: [[mid[0] + sx * 1.75 + beg.b.fx * 0.25, 1.62, mid[2] + sz * 1.75 + beg.b.fz * 0.25], [mid[0] - beg.b.fx * 0.2, 1.6, mid[2] - beg.b.fz * 0.2]], soft: true, weight: 0.6,
      jolts: ['Franco stares you out', 'Spud whimpers', 'A glass crunches underfoot'], jolt: n => { if (n % 3 === 0) g.sfx('crunch', 0.5); } });
    me.arms = null; beg.arms = null; beg.pose('smoke'); cigSmoke(g, beg, { h: 0.6, w: 0.18, a: 0.15 });
    g.cam(closeB); yield 1.2;
    g.sfx('breath', 0.7, 0.7); const h = eyes(g, beg);
    for (let i = 0; i < 4; i++) g.after(i * 0.2, () => g.burst('smoke', [h[0] + beg.b.fx * (0.25 + i * 0.12), h[1] - 0.08, h[2] + beg.b.fz * (0.25 + i * 0.12)], 3, 0.35));
    yield 0.8; g.cam(closeR); me.mood('cold'); g.music(null);
    yield 2.2; bag.remove();
    yield out(g, 1.2);
  },
});

// ============================================================ the hotel room
const ROOM = { set: 'hotel', place: 'Room 216', look: 'dawn', inside: 'dim', ins: { bakeI: 0.4, lampI: 0.45, exp: 1.1, sun: 0.5, bake: [0.6, 0.7, 1.0], lamp: [1.0, 0.6, 0.28], amb: 0.08 }, amb: 'room' };
const BED = 0.53;
const LIE = { renton: [-0.2, -2.3, S], sickboy: [0.6, -2.3, 0.08], begbie: [-2.3, 0.2, PI + 0.2], spud: [1.3, 1.3, -1.75] };
const asleep = (id, o = {}) => [id, LIE[id], 'sleep', { fixed: true, eyes: true, dy: id === 'sickboy' || id === 'renton' ? BED : 0, ...o }];
// A point beside someone lying at p: l to their left, f toward their feet.
const off = (p, l, f) => ({ x: p[0] + Math.cos(p[2]) * l + Math.sin(p[2]) * f, y: 0, z: p[1] - Math.sin(p[2]) * l + Math.cos(p[2]) * f, ry: p[2] });
// Begbie sleeps on his side facing into the room, an arm over the bag against his chest.
const NEST = { ...off(LIE.begbie, -0.46, -0.3), ry: LIE.begbie[2] + PI / 2 };
const FREED = { ...off(LIE.begbie, -1.0, -0.25), ry: NEST.ry };
const KNEEL = { ...off(LIE.begbie, -1.55, -0.25), ry: LIE.begbie[2] + PI / 2 };
const RESTING = { renton: 'awake', sickboy: 'back', begbie: 'guard', spud: 'curl' };

function door(g, open) {
  const D = g.prop('s_hoteldoor', { x: -2.0, y: 0, z: 3.42, ry: open ? 1.45 : 0 });
  D.swing = (to, sec = 0.8, v = 0.6) => { const a = D.ry; g.sfx(to ? 'creak' : 'door', v); if (!to) g.after(sec, () => g.sfx('click', v)); return g.tween(sec, u => { D.ry = lerp(a, to ? 1.45 : 0, u); }); };
  return D;
}
// The room as they left it, everyone tucked in. Returns handles for the curtains and the bedding.
function bedroom(g, o = {}) {
  arms(g); rest(g); const st = curtains(g, { k: o.k ?? 1 });
  for (const id in RESTING) { const p = g.cast[id]; if (p && /lie|sleep/.test(p.anim)) p.rest = RESTING[id]; }
  g.prop('s_sheet', off(LIE.begbie, -0.2, 0)); g.prop('s_spread', off(LIE.spud, -0.15, 0));
  g.prop('pillow', off(LIE.begbie, -0.12, -0.7), { s: 1.15 }); g.prop('pillow', off(LIE.spud, -0.1, -0.76), { s: 1.15 });
  const inBed = ['renton', 'sickboy'].filter(id => g.cast[id]?.rest);
  st.bed = bedding(g, { at: [0.2, 0.55, -2.3], w: 2.2, len: 1.55, top: 0.2, edge: [0.8, 1.0, 0.3], over: inBed, color: '#c8c0b4', surf: 'linen', fold: false, seed: 2 });
  const sp = off(LIE.spud, -0.18, 0);
  st.spud = bedding(g, { at: [sp.x, 0.02, sp.z], ry: sp.ry, w: 1.4, len: 1.35, top: 0.3, over: ['spud'], skew: 0.15, seed: 5 });
  g.prop('s_heap', [0.3, -0.9, 0.4]);
  g.prop('bigtv', { x: 1.3, y: 0.8, z: 3.1, ry: PI }, { s: 0.8 });
  g.prop('g_chair', [2.3, 2.3, -2.4]);
  g.light([2.3, 1.8, -1.8], '#ffa040', 0.45, 7); g.light([2.3, 1.8, 1.8], '#ffa040', 0.35, 7);
  return st;
}
function snoring(g) { let t = 1; return g.every(dt => { if ((t -= dt) <= 0) { t = 3.5 + g.rand() * 2; g.sfx('snore', 0.35, 0.9 + g.rand() * 0.2); } }); }
const ABOVE = cam([-2.5, 3.25, 3.0], [0.5, 0.2, -1.0], 70, { dof: 0 });
// A high camera over the room for playing in.
const overRoom = g => { let fx = g.me.x * 0.6, fz = g.me.z * 0.7; return fnCam(dt => { fx = damp(fx, g.me.x * 0.6, 3, dt); fz = damp(fz, g.me.z * 0.7, 3, dt); return { pos: [fx * 0.7, 3.25, Math.min(3.3, fz + 2.2)], at: [fx, 0.4, fz - 0.3], fov: 78 }; }, { yaw: N }); };

// The shared sneak among sleepers, with a faint ring round each to show how near is too near.
// o.creep: a slower pace, and the first sleeper stirs now and then, when any movement is heard.
class Tiptoe extends Sneak {
  start() {
    super.start();
    for (const w of this.guards) { w.p.cone = null; w.update = () => {}; }
    this.state = 'calm'; this.next = K.creepFirstSec; this.n = 0; this.beat = 0;
    if (this.o.creep) { this.controls.run = false; this.help = 'Creep for the door. Stand still whenever Franco stirs.'; }
    else this.help = 'Move gently. Keep out of the rings and never run.';
  }
  tick(dt, inp) {
    const g = this.g, o = this.o, w = this.guards[0];
    if (o.creep) {
      inp = { ...inp, mx: (inp.mx || 0) * K.creepPace, mz: (inp.mz || 0) * K.creepPace, run: false };
      if ((this.next -= dt) <= 0) {
        if (this.state === 'calm') { this.state = 'warn'; this.next = this.easier(K.easeWarnSec + 0.2); g.sfx('snore', 0.7, 1.2); g.sfx('creak', 0.4); }
        else if (this.state === 'warn') { this.state = 'stir'; this.next = K.creepStirSec; this.at = this.t; if (this.n++ % 2 === 0) g.over('stir.0', { now: true }); else g.sfx('cough', 0.35, 0.8); }
        else { this.state = 'calm'; this.next = K.creepEverySec * this.r(0.85, 1.25); }
      }
      w.p.restK = damp(w.p.restK || 0, this.state === 'calm' ? 0 : 1, 6, dt);
      if (this.state === 'stir' && this.t - this.at > K.easeGraceSec && this.me.b.speed > 0.3) w.k = Math.min(1, w.k + dt * this.harder(K.creepNoisePerSec) + dt * 0.35);
      if ((this.beat -= dt) <= 0) { this.beat = this.state === 'calm' ? 1.0 : 0.5; g.sfx('heartbeat', 0.4); }
    }
    super.tick(dt, inp);
    if (o.creep && !this.over) g.meter('alert', this.state === 'calm' ? 'Franco is asleep' : this.state === 'warn' ? 'Franco is stirring…' : 'Freeze!', Math.max(this.alert, this.state === 'calm' ? 0 : 0.1), { kind: this.state === 'stir' || this.alert > 0.5 ? 'bad' : 'warn' });
  }
  auto() { return this.o.creep && this.state !== 'calm' && this.t < 60 ? {} : super.auto(); }
  draw(kit) {
    const { THREE } = kit, geo = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2);
    const R = this.guards.map(w => {
      const r = (w.o.hear || 3.5) * (this.o.noise ?? 1) * 0.45 + 0.25;
      const m = kit.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uK: { value: 0 }, uA: { value: 0 }, uT: kit.G.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uK, uA, uT; varying vec2 vUv; void main(){ vec2 p = vUv * 2.0 - 1.0; float d = length(p);
          float dash = step(0.4, fract(atan(p.y, p.x) * 3.82 + uT * 0.1)); float line = smoothstep(0.035, 0.0, abs(d - 0.95)) * mix(dash, 1.0, step(0.05, uK));
          float fill = smoothstep(0.5, 0.95, d) * step(d, 0.95) * (0.08 + uK * 0.3);
          gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.5), vec3(1.0, 0.25, 0.12), uK), (line * 0.4 + fill) * uA); }` })));
      m.position.set(w.p.x, 0.09, w.p.z); m.scale.setScalar(r); m.renderOrder = 5; return { w, m, r };
    });
    return { update: () => { for (const { w, m, r } of R) { const u = m.material.uniforms, near = clamp(1 - (dist2(w.p, this.me) - r) / 2.5, 0, 1); u.uK.value = w.k; u.uA.value = this.outro >= 0 ? 0 : Math.max(0.2 + near * 0.55, w.k); } }, dispose: () => scrap(kit) };
  }
  end_() { for (const w of this.guards) w.p.restK = 0; }
}
Tiptoe.id = 'sneak';

// ------------------------------------------------------------ dawn
const dawn = scene({
  id: 'dawn', title: 'Five in the morning', ...ROOM, music: null, amb: 'quiet',
  me: ['renton', LIE.renton, 'lie', { fixed: true, dy: BED }],
  cast: { sickboy: asleep('sickboy'), begbie: asleep('begbie'), spud: asleep('spud'), double: ['renton', 'reflect', 'idle', { extra: true, fixed: true, hidden: true }] },
  props: { bag: [BAG, NEST], coat: ['s_coat', [-2.6, 0.45, -2.9, 0.6]] },
  *run(g) {
    const [me, sb, beg, spud, dbl] = cast(g, ...GANG, 'double');
    const room = bedroom(g); door(g, false); snoring(g);
    black(g); g.cam(cam([-2.5, 3.25, 3.0], [0.5, 0.2, -1.0], 70, { to: [-2.2, 3.2, 2.7], dur: 8, dof: 0 }));
    g.fade(0, 1.5); yield 1.2;
    yield cover(g, 'dawn', { 0: g.camState });
    const face = cam([-1.25, 1.45, -2.35], [-0.15, 0.72, -2.95], 42, { dof: 0.8, push: 0.1 });
    g.cam(face); yield 1.2;
    yield press(g, 'Get up', { goal: 'Everyone else is asleep', cam: face });
    g.sfx('creak', 0.4);
    yield g.cut(() => { me.dy = 0; me.fixed = false; me.rest = null; me.place([-1.0, -1.9, 0.8], 'idle'); room.bed.cover(['sickboy']); }, 0.3);
    g.music('tense'); g.intensity = 0.1;
    // the mirror
    yield errand(g, 'Splash some water on your face', [{ at: 'bath', label: 'Wash your face', r: 1.2 }], { sneak: true, cam: { dist: 2.4 } });
    yield g.cut(() => { me.place([2.35, 0, E], 'idle'); dbl.place([4.05, 0, W], 'idle').show(); }, 0.2);
    g.sfx('switch', 0.6); const bulb = g.light([2.6, 2.3, 0], '#ffd8a0', 0.25, 3); g.light([3.7, 2.1, 0], '#ffd8a0', 0.5, 3);
    const glass = cam([1.55, 1.72, 0.42], [3.6, 1.6, -0.05], 40, { dof: 0.6, push: 0.08 });
    g.cam(glass); yield 0.6;
    g.cam(cam([2.75, 1.6, 1.25], [2.6, 1.25, 0], 55, { dof: 0.5 })); me.arms = dbl.arms = 'wash';
    for (let i = 0; i < 3; i++) { g.sfx('splash', 0.4, 1.2); g.burst('splash', [2.85, 0.95, 0], 3, 0.2); yield 0.55; }
    me.arms = dbl.arms = null; dbl.mood('cold'); me.mood('cold');
    yield cover(g, 'mirror', { 0: cam([2.0, 1.72, 0.45], [4.05, 1.6, 0.0], 30, { dof: 0.7, push: 0.15 }) });
    yield g.cut(() => { dbl.hide(); bulb.remove(); me.place([2.1, 0, W], 'idle'); }, 0.2);
    g.sfx('switch', 0.5);
    // gather your things without waking anyone
    g.music('sneaky'); g.intensity = 0.2;
    yield g.play('sneak', { goal: 'Gather your things without waking anyone', verb: 'Take', take: 0.8, unit: 'gathered', noise: 1, cam: overRoom(g), barks: { huh: 'stir', caught: 'stir' }, why: 'You woke them up', quiet: true,
      guards: [{ id: 'begbie', sleep: true, hear: 1.8 }, { id: 'sickboy', sleep: true, hear: 2.0 }, { id: 'spud', sleep: true, hear: 1.5 }],
      items: [
        { at: [-2.4, -2.5], label: 'Your jacket', sfx: 'pickup', act: 'pick', fn: () => { g.props.coat.hidden = true; } },
        { at: [0.9, 2.5], propAt: [0.8, 3.05], dy: 0.8, prop: 's_key', label: 'Locker key', sfx: 'keys' },
        { at: [1.4, -1.6], propAt: [1.3, -1.7], prop: 'wallet', label: 'Wallet', sfx: 'pickup', act: 'pick' },
      ] });
    g.props.coat.hidden = true; g.hush();
    for (const p of [sb, beg, spud]) p.eyes = true;
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the theft
// Ease the bag free an inch at a time, freezing whenever Begbie stirs.
class Ease extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o; this.controls = { move: false, act: 'Ease' }; this.help = 'Hold to ease the bag free. Let go the moment Franco stirs.';
    this.v = 0; this.noise = 0; this.state = 'calm'; this.next = 1.8; this.n = 0; this.drag = 0; this.beat = 0;
    this.bag = o.bag; this.a = { ...o.a }; this.b = { ...o.b }; this.put();
    this.me.arms = 'ease'; g.cam(o.view);
  }
  put() { const u = this.v; this.bag.x = lerp(this.a.x, this.b.x, u); this.bag.z = lerp(this.a.z, this.b.z, u); this.bag.y = Math.sin(u * PI) * 0.03; this.me.armsK = u; }
  tick(dt, inp) {
    const g = this.g, o = this.o, beg = o.who; this.next -= dt;
    if (this.next <= 0) {
      if (this.state === 'calm') { this.state = 'warn'; this.next = this.easier(K.easeWarnSec); g.sfx('snore', 0.6, 1.2); g.sfx('creak', 0.3); beg.restK = 0.4; }
      else if (this.state === 'warn') { this.state = 'stir'; this.next = K.easeStirSec; this.at = this.t; if (this.n++ % 2 === 0) g.over('stir.0', { now: true }); else g.sfx('cough', 0.3, 0.8); beg.restK = 1; }
      else { this.state = 'calm'; this.next = K.easeStirEverySec * this.r(0.8, 1.3); beg.restK = 0; }
    }
    const hot = this.state === 'stir' && this.t - this.at > K.easeGraceSec;
    if (inp.held) {
      this.v = Math.min(1, this.v + dt / K.easeSec * (hot ? 0.3 : 1)); this.noise += dt * (hot ? this.harder(K.easeNoisePerSec) : 0.03);
      if ((this.drag -= dt) <= 0) { this.drag = 0.7; g.sfx('stepsneak', 0.5, 0.8); }
    } else this.noise -= dt * K.easeCalmPerSec;
    this.noise = clamp(this.noise, 0, 1); this.put();
    if ((this.beat -= dt) <= 0) { this.beat = this.state === 'calm' ? 1.0 : 0.55; g.sfx('heartbeat', 0.4); }
    g.meter('fill', 'The bag', this.v);
    g.meter('noise', this.state === 'calm' ? 'Franco is asleep' : this.state === 'warn' ? 'Franco is stirring…' : 'Freeze!', Math.max(this.noise, this.state === 'calm' ? 0 : 0.1), { kind: this.state === 'stir' ? 'bad' : 'warn' });
    this.prompt = this.state === 'calm' ? (inp.held ? '' : 'Ease') : '';
    g.intensity = this.state === 'calm' ? 0.3 : 0.8;
    if (!this.half && this.v > 0.5 && o.half) { this.half = true; this.state = 'calm'; this.next = 1.5; beg.restK = 0; this.call(o.half); return; }
    if (this.v >= 1) { g.sfx('pickup', 0.4); this.finish(1 - this.noise * 0.5, {}, 0.4); }
    else if (this.noise >= 1) { beg.eyes = false; g.sfx('sting', 0.7); this.fail('Franco woke up'); }
  }
  auto() { return { held: this.state === 'calm' }; }
  draw(kit) {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); float e = smoothstep(0.6, 1.15, length(p)); c = vec4(0.25, 0.02, 0.0, e * uK);`, { uK: { value: 0 } });
    return { update: dt => { u.uK.value = damp(u.uK.value, this.state === 'calm' ? 0.15 : this.state === 'warn' ? 0.5 : 0.9, 8, dt || 0.016); }, dispose: () => scrap(kit) };
  }
  end_() { const beg = this.o.who; beg.restK = 0; beg.eyes = true; this.me.arms = null; }
}
Ease.id = 'steady';

const theft = scene({
  id: 'theft', title: 'An inch at a time', ...ROOM, music: 'sneaky', amb: 'quiet', card: false,
  me: ['renton', [1.6, -0.6, -1.6], 'sneakIdle'],
  cast: { sickboy: asleep('sickboy'), begbie: asleep('begbie'), spud: asleep('spud') },
  props: { bag: [BAG, NEST] },
  *run(g) {
    const [me, sb, beg, spud] = cast(g, ...GANG), bag = g.props.bag; g.intensity = 0.2;
    bedroom(g); const D = door(g, false); const sn = snoring(g);
    const A = NEST, B = FREED;
    yield g.goto(KNEEL, 'Creep over to Franco', { r: 0.8, sneak: true, cam: { dist: 2.2, pitch: 0.4 } });
    yield g.cut(() => { me.place(KNEEL, 'kneel'); g.light([-0.8, 1.8, 0.6], '#ffb070', 0.25, 5); }, 0.25);
    sn.remove();
    const c = off(LIE.begbie, -1.0, -2.3), aim = off(LIE.begbie, -0.75, -0.3), view = cam([c.x, 1.25, c.z], [aim.x, 0.45, aim.z], 52, { dof: 0.6 });
    const low = off(LIE.begbie, -0.3, 0.5), hm = eyes(g, me), onMe = cam([low.x, 0.7, low.z], [hm[0], hm[1] - 0.08, hm[2]], 42, { dof: 0.9, push: 0.1 });
    // Spud, awake on his side, watching from his pillow. The frame leans partway with him.
    const watching = (dist = 1.35, up = 0.5, fov = 34) => {
      spud.eyes = false; spud.rest = 'watch'; spud.place(LIE.spud, 'lieSide'); spud.mood('sad');
      const h = off(LIE.spud, -0.12, -0.6), c = off(LIE.spud, -0.1 - dist, -0.8);
      return cam([c.x, up, c.z], [h.x, 0.3, h.z], fov, { dof: 0.9, push: 0.1, roll: 0.3 });
    };
    yield cover(g, 'ease', { 0: onMe });
    yield g.play('steady', { goal: "Ease the bag out from under Franco's arm", bag, a: A, b: B, who: beg, view, quiet: true,
      *half() {
        // Spud is watching
        g.music(null); g.beat = 'watched';
        me.hide(); yield cover(g, 'watched', { 0: watching() }); me.show();
        g.cam(onMe); yield 1.6;
        g.music('sneaky');
      } });
    Object.assign(bag, { x: B.x, y: 0, z: B.z });
    g.cam(view); yield 0.5;
    bag.remove(); me.pose('idle'); me.hold(BAG); g.music('numb'); g.intensity = 0.2;
    // a last look at Spud, from the far side of the room
    yield g.cut(() => { me.place([1.7, -0.9, 0], 'idle'); me.face(spud, true); }, 0.3);
    me.hide(); g.cam(watching(1.6, 0.85, 36)); yield 1.8; me.show();
    g.cam(toward(g, me, spud, -0.4, 1.6, 34, { lift: -0.4, push: 0.1 })); me.mood('guilty'); yield 0.8;
    me.act('yes', 1.2); yield 1.4;
    D.swing(1, 1.2, 0.3);
    // the long way round, past the foot of the bed
    const block = g.prop('s_heap', off(LIE.spud, -0.1, 0.05), { hidden: true, solid: [0.45, 0.85, 0.4] });
    let cx = me.x, cz = me.z;
    yield g.play('sneak', { goal: 'Slip out of the room', creep: true, items: [], exit: [-1.5, 4.0], exitGoal: 'Slip out of the room with the bag', quiet: true, weight: 0.5,
      cam: fnCam(dt => { cx = damp(cx, me.x, 3, dt); cz = damp(cz, me.z, 3, dt); return { pos: [clamp(cx * 0.4 - 0.3, -1.6, 1.0), 2.6, -3.0 + Math.max(0, cz - 1.0) * 0.5], at: [cx * 0.7 - 0.4, 0.6, Math.max(cz, 0.6) + 0.8], fov: 66 }; }, { yaw: S }),
      guards: [{ id: 'begbie', sleep: true, hear: 2.2 }, { id: 'sickboy', sleep: true, hear: 1.6 }], barks: { huh: 'stir.0' }, why: 'You woke them up' });
    block.remove(); D.ry = 1.45; g.hush();
    yield g.cut(() => { me.place([-1.5, 4.6, W], 'idle'); g.cam(cam([-7.5, 1.5, 4.6], [-1.5, 1.4, 4.6], 40, { dof: 0.5 })); }, 0.2);
    yield D.swing(0, 0.8, 0.3);
    g.cam(fnCam(() => ({ pos: [Math.max(-7.7, me.x - 4.5), 1.55, 4.75], at: [me.x, 1.4, 4.64], fov: 46 }), { yaw: W }));
    yield g.goto([-6.2, 4.64], 'Get down the stairs', { r: 0.8, keepCam: true, mark: false, speed: 2.2 });
    me.walk([-7.4, 4.64], { speed: 2, direct: true });
    yield out(g, 0.6);
  },
});

// ------------------------------------------------------------ the passport
const justify = scene({
  id: 'justify', title: 'So-called pals', place: 'Belgrave Road, six in the morning', set: 'terrace', look: 'dawn', sun: [10, 160], lookMod: { fog: 0.006, sat: 0.8, sunI: 1.8 }, amb: 'street', music: 'numb',
  me: ['renton', [19.6, 0, W], 'idle', { hold: BAG }],
  *run(g) {
    const me = g.me; g.intensity = 0.3; arms(g);
    const L = {}; lens(g, L);
    traffic(g, [{ x: 10, dir: 1, z0: -88, z1: 120, n: 1, speed: 11 }, { x: -10, dir: -1, z0: -88, z1: 120, n: 1, speed: 10 }], ['cab', 'whitevan'], { far: 120 });
    g.sfx('door', 0.6);
    me.walk([18.3, -2], { speed: 1.3, direct: true });
    g.cam(cam([14.5, 0.5, 5.5], [22, 2.6, 0], 55, { to: [15, 0.6, 5], dur: 5, dof: 0.3 }));
    yield 2.2;
    // up the empty pavement
    me.hold('s_slung'); me.arms = 'sling';
    const vo = g.over(['justify', 'justify2']);
    let done = false; g.fork(function* () { yield vo; done = true; });
    g.cam(fnCam(() => ({ pos: [me.x - 0.5, 1.75, me.z + 3.6], at: [me.x - 0.3, 1.5, me.z - 3], fov: 50 }), { yaw: N }));
    yield g.free('Walk away from the hotel', () => done || me.z < -34, { target: () => ({ x: 18.3, y: 0.12, z: -38 }), speed: 1.5, keepCam: true });
    if (!done) { me.walk([me.x, Math.max(-60, me.z - 20)], { speed: 1.5, direct: true }); yield quiet(g, 12); }
    // in profile against the morning
    yield g.cut(() => { me.place([18.3, -10, N], 'idle'); me.walk([18.3, -60], { speed: 1.4, direct: true }); }, 0.2);
    yield cover(g, 'justify3', { 0: () => dolly(g, L, () => ({ pos: [me.x - 3.2, 1.75, me.z - 1.2], at: [me.x, 1.62, me.z - 0.15], fov: 16 }), { dof: 1, wide: 2 }), 1: () => dolly(g, L, () => ({ pos: [me.x - 0.8, 1.7, me.z - 5], at: [me.x, 1.6, me.z], fov: 14 }), { dof: 1, wide: 2 }) });
    yield out(g, 0.4);
  },
});

const passport = scene({
  id: 'passport', title: 'Locker 309', place: 'Left luggage', set: 'lockers', look: 'dawn', inside: 'clinical', ins: { exp: 1.0 }, amb: 'train', music: 'numb', card: false,
  me: ['renton', 'start', 'idle', { hold: BAG }],
  *run(g) {
    const me = g.me, L = locker(g); g.intensity = 0.3;
    yield errand(g, 'Collect your passport from locker 309', [{ at: 'locker', label: 'Open locker 309', sfx: 'keys' }]);
    me.place([-1.2, -0.05, W], 'idle'); me.hold(null);
    const bag = g.prop('cashbag', [-1.4, -1.0, 1.4]);
    const P = g.prop('s_passport', L.inside());
    const wide = cam([-0.3, 1.65, -1.5], [-1.7, 1.25, -0.05], 52, { dof: 0.5 });
    g.cam(wide);
    yield L.open();
    g.cam(cam([-2.25, 1.3, 0.05], [-1.2, 1.5, -0.05], 62, { dof: 0.4 }));   // from inside the locker
    me.act('reach', 0.8); yield 0.5; P.remove(); me.hold('s_passport'); g.sfx('paper', 0.6); yield 0.6;
    me.place([-0.9, -0.3, 0.5], 'read');
    yield cover(g, 'justify4', { 0: cam([-0.2, 1.62, 0.95], [-0.9, 1.52, -0.3], 36, { dof: 0.8, push: 0.12 }) });
    me.place([-1.25, 0.15, -1.8], 'idle');
    me.hold(null);
    g.cam(wide);
    yield press(g, "Leave Spud's share", { goal: 'Four grand for Spud', cam: g.camState, hold: 1.0, label: "Spud's share" });
    g.sfx('zip', 0.6); me.act('reach', 0.8); g.sfx('cash', 0.7);
    const share = g.prop('s_share', { x: -1.6, y: 1.0, z: -0.05, ry: PI / 2 }); yield g.glide(share, L.inside(), 0.7, { arc: 0.1 });
    yield 0.6; yield L.close();
    bag.remove(); me.hold(BAG);
    g.cam(cam([-0.8, 1.6, -2.5], [0, 1.4, 4], 50, { dof: 0.4 }));
    me.walk([0, 4.2], { speed: 1.6 }); yield 2.2;
    yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ Begbie wakes
const MORNING = { ...ROOM, look: 'day', inside: 'day', ins: { bakeI: 1.3, lampI: 0.5, exp: 1.15, sun: 1.0 } };

const wake = scene({
  id: 'wake', title: "Where's the bag?", ...MORNING, music: null,
  me: ['begbie', LIE.begbie, 'sleep', { fixed: true, eyes: true }],
  cast: { sickboy: asleep('sickboy'), spud: asleep('spud') },
  *run(g) {
    const [beg, sb, spud] = cast(g, 'begbie', 'sickboy', 'spud');
    const room = bedroom(g, { k: 0.6 }); const D = door(g, false);
    // down on the floor with him: his face, and the empty carpet in front of it
    const h = off(LIE.begbie, -0.3, -0.42), c = off(LIE.begbie, -1.6, -0.95);
    const floor = cam([c.x, 0.6, c.z], [h.x, 0.25, h.z], 42, { dof: 0.7, push: 0.08 });
    g.cam(floor); yield 1.0;
    beg.rest = 'grope'; beg.restK = 0; g.sfx('stepsneak', 0.6); g.after(0.6, () => g.sfx('stepsneak', 0.6));
    yield 1.2;
    beg.eyes = false; beg.pose('lieSide'); g.sfx('cough', 0.4); g.tween(0.6, u => { beg.restK = u; });
    yield press(g, 'Feel for the bag', { goal: 'Something is missing', cam: floor });
    yield cover(g, 'wake.0', { 0: floor });
    beg.rest = null; beg.place([LIE.begbie[0], LIE.begbie[1], 1.2], 'angry'); 
    const onB = () => from(g, beg, 1.5, -0.15, 0.7, 42);
    const onS = cam([-0.5, 1.6, -1.0], [0.6, 1.3, -2.2], 40, { dof: 0.7, push: 0.06 });
    g.shake(0.3); g.music('tense'); g.intensity = 0.8;
    yield cover(g, 'wake.1-2', { 0: onB(), 1: onS }, { 1: () => { sb.eyes = false; sb.rest = null; sb.pose('sitGround'); room.bed.cover([]); spud.eyes = false; spud.rest = null; spud.pose('sitGround'); room.spud.cover([]); } });
    // Renton's side of the bed
    g.cam(cam([-0.9, 1.6, -1.5], [-0.25, 0.62, -2.85], 42, { dof: 0.6, push: 0.15 })); yield 1.3;
    beg.place([-1.2, 0.2, 0.5], 'angry');
    g.cam(from(g, beg, 0.7, -0.2, 1.6, 44, { push: 0.15 })); beg.mood('furious'); yield 0.9;
    g.music('chase'); g.intensity = 1;
    sb.dy = 0; sb.place([0.4, 0.4, -0.6], 'nervous'); spud.place([1.3, 0.9, -1.2], 'nervous'); sb.fixed = spud.fixed = false;
    yield cover(g, 'wake2', { 0: from(g, beg, 0.7, -0.3, 1.6, 46, { push: 0.15 }), 1: cam([0.0, 1.6, 2.6], [0.85, 1.45, 0.65], 46, { dof: 0.6, push: 0.06 }) }, { 0: () => { g.shake(0.6); g.sfx('sting', 0.6); }, 1: () => { sb.face([-1.5, 3.4], true); D.swing(1, 0.4); } });
    D.ry = 1.45;
    g.cam(cam([1.6, 1.8, -1.0], [-1.3, 1.1, 2.2], 58, { dof: 0.3 }));
    sb.run([[-1.5, 3.0], [-1.5, 4.6], [2, 4.6]]); spud.run([[-1.4, 2.8], [-1.5, 4.6], [2.5, 4.6]]);
    beg.act('kick', 0.5); g.sfx('thud'); g.burst('feathers', [0.2, 1.0, -1.5], 20);
    yield 1.6;
  },
});

// ------------------------------------------------------------ Begbie wrecks the room
// The shared wreck, with sturdier furniture and a camera down among the splinters.
class Rampage extends Wreck {
  start() {
    super.start(); this.help = 'Take it out on the furniture. Keep hitting until it gives.'; this.said = 0; this.controls.mash = true;
    const me = this.me; let fx = me.x, fz = me.z;
    for (const it of this.list) it.max = it.hp;
    // so many blows in a small room want smaller bursts
    const g = this.g, burst = g.burst; g.burst = (kind, at, n = 12, s = 1, h) => burst.call(g, kind, at, Math.max(3, Math.round(n * 0.5)), s * (kind === 'glass' ? 0.45 : 0.7), h);
    this.view(dt => {
      fx = damp(fx, me.x, 4, dt); fz = damp(fz, me.z, 4, dt);
      const z = Math.min(3.15, fz + K.wreckCamBackM), close = clamp(1 - (z - fz) / K.wreckCamBackM, 0, 1);
      return { pos: [clamp(fx * 0.7, -2.6, 2.6), K.wreckCamUpM + close * 0.5, z], at: [fx * 0.9, 1.0 - close * 0.3, Math.min(fz, z - 1.6) - 0.4], fov: K.wreckCamFovDeg + close * 12 };
    }, { yaw: N });
  }
  tick(dt, inp) {
    const n = this.n, g = this.g, was = this.swing;
    super.tick(dt, inp);
    if (this.swing > was) this.swing = K.wreckSwingSec;
    if (this.n > n && (!g.voice || this.n - this.said > 2)) g.over(`wreckBark.${this.said++ % 4}`, { now: true });
    const it = this.nearest(this.list);
    if (it && this.prompt && it.hp < it.max) g.meter('give', it.label, it.hp / it.max, { kind: 'warn' }); else g.meter('give', null);
    g.meter('rage', 'Rage', 0.3 + this.rage * 0.7, { kind: 'bad' });
  }
  end_() { delete this.g.burst; }
}
Rampage.id = 'wreck';

const wreck = scene({
  id: 'wreck', title: 'Thieving rat', ...MORNING, music: 'chase', card: false, games: ['wreck'], extra: ['man', 'woman2', 'oldman'], need: ['s_helmet'],
  me: ['begbie', [-0.6, 1.2, N], 'angry'],
  cast: { sickboy: ['sickboy', [3.2, 5.2, W], 'arms', { fixed: true }], spud: ['spud', [4.0, 5.0, W], 'nervous', { fixed: true }],
    cop1: ['cop', [7.5, 4.4, W], 'idle', { voice: 'londoner', hidden: true, fixed: true }], cop2: ['cop', [7.6, 5.0, W], 'idle', { extra: true, hidden: true, fixed: true }] },
  *run(g) {
    const [beg, sb, spud, c1, c2] = cast(g, 'begbie', 'sickboy', 'spud', 'cop1', 'cop2'); g.intensity = 1;
    arms(g); helmets(g, ['cop1', 'cop2']); curtains(g, { k: 0.6 }); const D = door(g, true); spud.arms = 'clutch';
    const mess = () => { g.prop('s_wreckage', [0.3, 0.2, 0.4]); g.prop('s_wreckage', [-1.6, -1.2, 2.2]); g.prop('s_spread', [1.4, 1.2, 1]); g.prop('s_sheet', [-0.6, 1.8, 2]); g.prop('s_heap', [0.4, -0.8, 1]); g.prop('pillow', [2.2, -1.2, 0.5]); g.prop('pillow', [-2.2, 0.8, 2]); };
    const B = { k: 0 };
    // everything worth hitting stands in the far half of the room, in front of the camera
    yield g.play('wreck', { goal: 'As Begbie, take the room apart', sec: 60, leave: true, soft: true, weight: 0.8, n: 8,
      onSmash: (it, n) => { if (n === 4) { g.sfx('siren', 0.6); blues(g, B); g.tween(3, u => { B.k = u; }); g.toast('Sirens outside', 'bad'); } if (it.fx === 'feathers') g.burst('feathers', [it.p.x, 1, it.p.z], 20, 1); },
      props: [
        { at: [1.5, 0.6, -0.6], prop: 'g_tv', hp: 6, label: 'Telly' },
        { at: [-1.6, 0.9, 2.4], prop: 'g_chair', hp: 4, label: 'Chair' },
        { at: [1.4, -3.15], dy: 0.6, prop: 'g_lamp', hp: 3, label: 'Lamp' },
        { at: [-1.0, -3.15], dy: 0.6, prop: 'g_phone', hp: 3, label: 'Phone' },
        { at: [0.2, -1.5], dy: 0.55, prop: 'pillow', hp: 4, fx: 'feathers', sfx: 'rip', label: 'Bedding' },
        { at: [-2.6, -0.6], prop: 'g_vase', hp: 3, label: 'Vase' },
        { at: [-2.3, -2.2], prop: 'g_stool', hp: 4, label: 'Luggage rack' },
        { at: [2.6, -0.9], prop: 'g_bottle', hp: 2, label: 'Bottle' },
        { at: [0.0, 0.2], prop: 'g_papers', hp: 3, label: 'Papers' },
      ] });
    g.hush(); mess(); g.cam(ABOVE); g.over('wreckBark.3');
    if (!B.k) { blues(g, B); B.k = 1; g.sfx('siren', 0.6); }
    // out in the corridor
    yield g.cut(() => {
      D.ry = 0; beg.place([0.2, 0.6, 0.4], 'angry');
      [['man', 6.4, 5.3], ['woman2', 7.0, 5.2], ['oldman', -6.5, 5.3]].forEach(([m, x, z], i) => g.add('n' + i, m, [x, z, W], { anim: i ? 'look' : 'arms', extra: true, fixed: true }));
      sb.place([2.6, 4.9, 0]); spud.place([4.4, 4.9, 0]); sb.face(spud, true); spud.face(sb, true); g.who('n2').face(E, true); g.intensity = 0.4;
    }, 0.25);
    const bang = g.every(dt => { if ((bang.t = (bang.t ?? 0.5) - dt) <= 0) { bang.t = 1.2 + g.rand(); g.sfx(g.rand() < 0.5 ? 'thud' : 'smash', 0.35); } });
    yield cover(g, 'corridor', { spud: cam([3.2, 1.62, 4.3], [4.4, 1.55, 4.9], 38, { dof: 0.7, push: 0.06 }), sickboy: cam([3.8, 1.62, 4.3], [2.6, 1.55, 4.9], 38, { dof: 0.7, push: 0.06 }) });
    // the police
    g.cam(cam([-3.0, 1.5, 4.7], [4, 1.4, 4.7], 40, { dof: 0.5 }));
    c1.place([7.4, 4.3, W], 'idle').show(); c2.place([7.8, 4.8, W], 'idle').show();
    sb.place([3.2, 5.35, N]); spud.place([4.0, 5.35, N]);
    c1.run([-1.2, 4.2], { direct: true, speed: 3.5, face: N }); c2.run([-2.0, 4.5, N], { direct: true, speed: 3.5, face: N });
    g.intensity = 0.9;
    yield cover(g, 'police', { 0: g.camState, 1: cam([-3.3, 1.6, 5.3], [-1.5, 1.45, 4.0], 46, { dof: 0.5 }) }, { 1: () => { c1.place([-1.4, 4.1, -2.7], 'idle'); c2.place([-0.5, 4.6, -2.2], 'guard'); c1.act('knock', 1.2); g.sfx('knock'); g.after(0.5, () => g.sfx('knock')); } });
    bang.remove();
    yield g.cut(() => { beg.place([-0.6, 1.2, -0.4], 'guard'); beg.face([-1.5, 3.4], true); }, 0.15);
    yield cover(g, 'police2', { 0: from(g, beg, -0.5, -0.2, 1.5, 44, { push: 0.15 }) }, { 0: () => { g.shake(0.3); } });
    g.cam(cam([1.6, 1.5, -0.6], [-1.1, 1.2, 2.4], 55, { dof: 0.4 })); g.sfx('slam'); g.sfx('crunch'); D.swing(1, 0.25); g.shake(0.5);
    c1.place([-1.4, 3.6, N]); c2.place([-1.6, 4.2, N]); c1.run([-1.2, 2.2], { direct: true, anim: 'guard', face: beg }); c2.run([[-1.5, 3.0], [-1.7, 2.6]], { anim: 'guard', face: beg });
    yield 0.9;
    yield g.freeze('FRANCO', 'Checking out', { sec: 2 });
    black(g); g.music(null); g.amb('quiet'); yield 0.8;
  },
});

// ============================================================ the bridge
const LANE = 9.0;
// What each line of the litany sets down on the pavement: [prop, scale, label].
const LITANY = [
  ['litany2', [['briefcase', 2.61, 'The job'], ['s_ladder', 0.87, 'The ladder'], ['pram', 0.91, 'The family'], ['bigtvon', 1.74, 'The telly']]],
  ['litany3', [['s_dryer', 1.88, 'The tumble dryer'], ['hatch', 0.39, 'The hatchback'], ['s_hifi', 1.2, 'The hi-fi'], ['kettle', 3.59, 'The gadget']]],
  ['litany4', [['dumbbell', 2.79, 'A healthy heart'], ['s_tub', 6.76, 'Low fat spread'], ['mouthwash', 4.75, 'The dental plan'], ['s_details', 3.83, 'The mortgage']]],
  ['litany5', [['s_house', 1.88, 'The wee box'], ['suitcase', 1.77, 'Suitcases'], ['s_sofa', 0.83, 'A beige sofa'], ['bookcase', 0.6, 'Shelves']]],
  ['litany6', [['tvquiz', 2.74, 'Quiz shows'], ['crisps', 6.76, 'Crisps'], ['highchair', 1.62, 'The weans'], ['s_golf', 1.29, 'A decent golf swing']]],
  ['litany7', [['bucket', 3.59, 'Polishing the car'], ['s_jumpers', 2.95, 'Jumpers'], ['s_tree', 1.05, 'Christmas'], ['s_bankbook', 8.21, 'A pension']]],
];
const TRAPPINGS = LITANY.flatMap(l => l[1].map(t => t[0]));
const FLAT = new Set(['s_details', 's_bankbook', 'crisps']);

// Walk north into the morning while the trappings of an ordinary life turn up in your path.
// He keeps walking by himself; the player steers through what he names and strides in time with the music.
class Stride extends Play {
  static id = 'stride';
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: 'x', moveLabel: 'Steer', act: 'Stride' }; this.help = 'Steer through the life you are choosing. Stride in time with the beat.';
    this.items = []; this.got = 0; this.total = 0; this.line = -1; this.over_ = false; this.hits = 0; this.beats = 0; this.streak = 0; this.v = K.strideMps; this.kick = 0; this.lane = 1;
    this.list = []; for (let i = 0; i < 120; i++) this.list.push({ t: 1.5 + i * K.strideEverySec, lane: 0, hit: 0 });
    me.gait = 'walk'; this.st = o.st; this.cx = me.x; this.shot = 0; this.moods = ['amused', 'amused', 'joy', 'joy', 'manic', 'manic'];
    this.view(dt => this.camera(dt), { yaw: N });
    const self = this;
    this.own(g.fork(function* () {
      for (let i = 0; i < LITANY.length; i++) {
        self.line = i; self.lay(LITANY[i][1]); me.mood(self.moods[i]);
        if (i === 2 || i === 4) { self.shot = i === 2 ? 1 : 0; g.camN++; }
        yield g.over(LITANY[i][0]);
        yield g.until(() => self.items.every(t => t.done), 2.5);
      }
      self.over_ = true;
    }));
  }
  camera(dt) {
    const me = this.me, u = clamp((this.line + 1) / LITANY.length, 0, 1); this.cx = damp(this.cx, me.x, 2.5, dt); this.u = damp(this.u ?? 0, u, 1, dt);
    // behind and to the left, so that the river and the dome stay in view
    if (this.shot === 1) return { pos: [this.cx - 3.2, 2.0, me.z + 4.0], at: [this.cx + 1.4, 0.5, me.z - 4.5], fov: 55 + this.kick * 2 };
    return { pos: [this.cx - 1.2 + this.u * 0.4, 2.7 - this.u * 0.3, me.z + 4.8 - this.u * 0.6], at: [this.cx + 0.6, 0.4, me.z - 5], fov: 55 + this.kick * 2 };
  }
  lay(list) {
    const g = this.g, z0 = Math.min(this.me.z - K.strideAheadM * 0.7, ...this.items.filter(t => !t.done).map(t => t.z - K.strideGapM));
    list.forEach(([model, s, label], i) => {
      this.lane = (this.lane + 1 + Math.floor(this.r(0, 2))) % 3;
      const x = LANE + (this.lane - 1) * K.strideLaneM, z = z0 - i * K.strideGapM;
      const P = this.prop(model, { x, y: 0.12, z, ry: 0 }, { s: 0.01 });
      if (FLAT.has(model)) P.rx = 1.1;
      this.items.push({ P, x, z, s, label, t: -i * 0.25, done: false, gone: 0, up: FLAT.has(model) ? 0.8 : model === 'hatch' ? 0.6 : 0.45 }); this.total++;
    });
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = me.b, win = this.easier(K.strideWindowMs / 1000);
    // striding on the beat
    if (this.pressed()) {
      const bt = this.list.find(q => !q.hit && Math.abs(q.t - this.t) < win);
      if (bt) { bt.hit = 1; this.hits++; this.beats++; this.streak++; this.kick = 1; this.st.pulse = 1; g.sfx('stepout', 0.8, 1 + Math.min(this.streak, 8) * 0.04); if (this.streak % 4 === 0) g.sfx('perfect', 0.3); }
      else { this.streak = 0; g.sfx('stepout', 0.4, 0.8); }
    }
    for (const q of this.list) { if (q.t > this.t) break; if (!q.hit && this.t - q.t > win) { q.hit = -1; this.beats++; this.streak = 0; } }
    this.kick = damp(this.kick, 0, 5, dt); this.st.pulse = damp(this.st.pulse || 0, 0, 4, dt);
    this.v = damp(this.v, lerp(K.strideMps, K.strideBriskMps, clamp(this.streak / 6, 0, 1)), 2, dt);
    me.gait = this.streak > 2 ? 'swagger' : 'walk';
    const sx = clamp(inp.x || 0, -1, 1);
    b.x = clamp(b.x + sx * K.strideSteerMps * dt, LANE - 1.5, LANE + 1.4); b.z -= this.v * dt; b.y = 0.12;
    b.vx = sx * K.strideSteerMps; b.vz = -this.v; b.speed = this.v; b.ry = damp(wrap(b.ry - PI), -sx * 0.3, 8, dt) + PI;
    // the trappings
    for (const t of this.items) {
      t.t += dt; const P = t.P;
      if (!t.done) {
        const k = clamp(t.t / 0.5, 0, 1); P.s = Math.max(0.01, t.s * (1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2)); P.ry = Math.sin(t.t * 1.5) * 0.5 + (P.model === 'hatch' ? 0.7 : 0); P.y = t.up + Math.sin(t.t * 3) * 0.06;
        if (b.z - t.z < 0.5) {
          t.done = true;
          if (Math.abs(b.x - t.x) < this.easier(K.strideReachM, 0.5)) {
            t.won = true; this.got++; g.sfx('pickup', 0.6, 1 + (this.got % 8) * 0.06); g.sfx('coin', 0.25, 1.2); g.burst('glint', [t.x, 1.0, t.z], 10, 1.2); g.toast(t.label, 'good'); this.st.pulse = 1; this.kick = 0.6;
          }
        }
      } else {
        t.gone += dt * (t.won ? 3 : 1.5); const k = Math.max(0.01, 1 - t.gone);
        P.s = t.s * k * (t.won ? 1 + t.gone : 1); if (t.won) { P.y += dt * 3; P.ry += dt * 12; } else P.y -= dt * 0.5;
        if (t.gone >= 1) P.hidden = true;
      }
    }
    this.items = this.items.filter(t => { if (t.gone >= 1) { t.P.remove(); return false; } return true; });
    this.st.k = damp(this.st.k, 0.45 + 0.55 * clamp((this.line + 1) / LITANY.length, 0, 1), 0.8, dt);
    g.intensity = 0.6 + 0.4 * clamp(this.line / 5, 0, 1);
    g.show({ k: 'beats', list: this.list, lanes: 1, now: this.t, lead: 1.6, label: 'Stride' });
    g.meter('life', 'Choosing life', this.got / TRAPPINGS.length, { text: `${this.got} of ${TRAPPINGS.length}` });
    if (this.over_ || b.z < -95) this.finish(clamp(0.3 + 0.5 * this.got / Math.max(1, this.total) + 0.2 * this.hits / Math.max(1, this.beats), 0, 1), { got: this.got }, 0.3);
  }
  idle(dt) { const b = this.me.b; b.z -= this.v * dt; b.speed = this.v; }
  auto() {
    const t = this.items.find(t => !t.done), d = t ? t.x - this.me.x : 0;
    return { x: clamp(d * 3, -1, 1), act: this.list.some(q => !q.hit && Math.abs(q.t - this.t) < 0.03) };
  }
  draw(kit) {
    const pool = Array.from({ length: 8 }, () => ({ r: ring(kit, 0.65, [2.2, 1.4, 0.5], 0.06, 0.8), d: disc(kit, 0.6, [1.6, 1.0, 0.4], 0.22), h: kit.add(haloOf(kit, [0.5, 0.33, 0.14], 2.4)) }));
    return { update: () => {
      const live = this.items.filter(t => !t.done && t.t > 0);
      pool.forEach((o, i) => { const t = live[i]; o.r.visible = o.d.visible = o.h.visible = !!t; if (!t) return; o.r.position.set(t.x, 0.17, t.z); o.d.position.set(t.x, 0.16, t.z); o.r.scale.setScalar(1 + Math.sin(t.t * 5) * 0.08); o.h.position.set(t.x, 1.0, t.z - 0.9); });
    }, dispose: () => scrap(kit) };
  }
}

const bridge = scene({
  id: 'bridge', title: 'Going straight', place: 'Waterloo Bridge, dawn', set: 'bridge', look: 'dawn', sun: [20, 128], fogBase: -10,
  lookMod: { fog: 0.0026, fogH: 0.012, fogCol: [0.5, 0.46, 0.42], env: 0.9, skyI: 0.9, exp: 1.0, con: 1.12, tint: [1.03, 1.0, 0.95], sat: 1.0, sunI: 3.0 }, amb: 'wind', music: null, solemn: true, need: [...TRAPPINGS, 's_slung', 'redbus', 'cab', 'whitevan'],
  me: ['renton', [LANE, 105, N], 'idle', { hold: 's_slung' }],
  *run(g) {
    const me = g.me; arms(g); me.arms = 'sling';
    const st = { k: 0.25, pulse: 0, white: 0, far: 1, motes: 0 }; sunrise(g, st);
    const L = { bloom: 0.03, vol: 0.6 }; lens(g, L);
    const walkOn = (v = 1.5) => me.walk([me.x, -200], { speed: v, direct: true });
    // a little soft light on his face for the close shots
    const fill = g.light([LANE, 2.2, 0], '#ffe2c4', 0, 5, { k: 'fill' });
    g.every(() => { fill.p = [me.x - 0.9, 2.3, me.z - 1.8]; fill.i = L.dof ? 0.3 - st.k * 0.15 : 0; });
    // the long view down the river: one arch, the dome behind it
    me.place([LANE, 14, N]); walkOn(1.4);
    const van = g.prop('whitevan', [-1.8, 45, N]); drive(g, van, [[-1.8, 45], [-1.8, -200]], 10);
    black(g); g.cam(cam([-175, -3.5, 0], [0, 5.5, 0], 12.5, { to: [-165, -3.4, 0], dur: 9, dof: 0 }));
    g.fade(0, 1.5);
    yield cover(g, 'why', { 0: g.camState });
    // and the man himself, coming toward us
    van.remove();
    const front = (d0, d1, dur, fov = 10, o = {}) => { let t = 0; return () => { st.motes = 0; return dolly(g, L, dt => { t += dt; const u = clamp(t / dur, 0, 1), d = lerp(d0, d1, u); return { pos: [me.x + (o.x ?? 0.5), 1.74 + (o.up || 0), me.z - d], at: [me.x + 0.03, 1.72 - (o.drop ?? 0.1), me.z], fov }; }, { dof: 1.3, wide: 2.2 }); }; };
    yield g.cut(() => { me.place([LANE, 100, N]); walkOn(); st.far = 0; }, 0.3);
    me.mood('flat');
    yield cover(g, 'why2', { 0: front(6.5, 5.8, 5, 8) });
    // the walk begins
    const road = traffic(g, [{ x: -1.8, dir: -1, z0: -280, z1: 280, n: 2, speed: 11, models: ['redbus', 'cab'] }, { x: 1.8, dir: 1, z0: -280, z1: 280, n: 2, speed: 12, models: ['cab', 'whitevan'] }], undefined, { far: 300, focus: 0 });
    unlens(L); st.motes = 1; g.music('escape'); g.intensity = 0.3;
    g.tween(20, u => { st.k = Math.max(st.k, 0.25 + u * 0.2); });
    let done = false; const vo = g.over(['why3', 'why4'], { on: { 2: () => { me.mood('warm'); g.intensity = 0.5; }, 3: () => me.mood('amused') } });
    g.fork(function* () { yield vo; done = true; });
    g.cam(fnCam(() => ({ pos: [me.x - 2.2, 2.0, me.z + 4.0], at: [me.x + 2.4, 1.6, me.z - 6], fov: 55 }), { yaw: N }));
    yield g.free('Walk on into the morning', () => done || me.z < 60, { target: () => ({ x: LANE, y: 0.12, z: 0 }), speed: 1.6, keepCam: true, tick: () => { me.b.x = clamp(me.b.x, 7.6, 10.4); } });
    walkOn(); if (!done) yield quiet(g, 15);
    me.mood('wry');
    yield cover(g, 'litany1', { 0: front(5.6, 5, 4, 8) });
    unlens(L); st.motes = 1;
    yield g.cut(() => { me.place([LANE, 95, N]); }, 0.2);
    yield g.play(Stride, { goal: 'Pick out your new life', st, weight: 1 });
    g.hush();
    // the last of it, straight down the lens
    yield g.cut(() => { me.place([LANE, 20, N]); me.gait = 'walk'; walkOn(1.4); st.k = 1; road.stop(); }, 0.2);
    me.mood('warm'); g.intensity = 0.8;
    yield cover(g, 'litany8', { 0: front(5.5, 4.2, 6, 8, { x: 0.3, drop: 0.08 }) });
    me.mood('joy'); g.beat = 'grin';
    let t = 0;
    dolly(g, L, dt => { t += dt; const u = clamp(t / 3.6, 0, 1), d = lerp(4.2, 1.3, u * u * 0.6 + u * 0.4); return { pos: [me.x + 0.3 * (1 - u), 1.74, me.z - d], at: [me.x + 0.03, 1.64 + u * 0.08, me.z], fov: 8 + u * u * 11 }; }, { dof: 1.3, wide: 2.2 });
    g.over('litany9');
    yield 1.2;
    g.tween(2.2, u => { L.blur = u; st.white = u * u * 0.06; }, 'in');
    yield 2.4; yield quiet(g, 2);
    black(g); L.blur = 0; st.white = 0; unlens(L);
    yield 1.5;
    yield g.card('Trainspotting', 'After the novel by Irvine Welsh', 3.5);
    yield 0.8;
  },
});

// ------------------------------------------------------------ after the credits
const after = scene({
  id: 'after', title: 'One more thing', place: 'Left luggage', set: 'lockers', look: 'day', inside: 'clinical', ins: { exp: 1.0 }, amb: 'train', music: null,
  me: ['spud', 'start', 'idle', { hold: 's_key' }],
  *run(g) {
    const me = g.me, L = locker(g);
    const share = g.prop('s_share', L.inside());
    yield errand(g, 'See what is in locker 309', [{ at: 'locker', label: 'Try the key in locker 309', sfx: 'keys' }]);
    me.place([-1.2, -0.05, W], 'idle'); me.hold(null);
    const wide = cam([-0.3, 1.65, -1.5], [-1.7, 1.25, -0.05], 52, { dof: 0.5 });
    g.cam(wide); yield L.open();
    yield cover(g, 'after', { 0: cam([-2.25, 1.35, 0.05], [-1.2, 1.5, -0.05], 62, { dof: 0.4 }), 1: cam([-0.55, 1.6, -1.25], [-1.2, 1.5, -0.05], 38, { dof: 0.8, push: 0.1 }) },
      { 1: () => { g.music('wistful'); g.sfx('cash', 0.6); me.mood('joy'); me.face(3.0, true); } });
    me.place([-1.25, 0.15, -1.8], 'idle'); g.cam(wide); yield 0.3;
    me.act('reach', 0.8); yield 0.45; share.remove(); me.hold('cash'); g.sfx('cash');
    me.place([-0.9, -0.3, 0.5], 'idle');
    yield cover(g, 'after2', { 0: cam([-0.2, 1.6, 0.95], [-0.9, 1.5, -0.3], 40, { dof: 0.7, push: 0.1 }) }, { 0: () => me.act('yes', 1) });
    me.mood('joy');
    g.cam(cam([-0.6, 1.6, -3.2], [0, 1.4, 4], 50, { dof: 0.4 }));
    me.gait = 'swagger'; me.walk([0, 4.2], { speed: 1.4 }); yield 2.6;
    yield out(g, 1.5);
  },
});

export default chapter({ id: 'getaway', lines, games: { brawl: Melee, steady: Ease, wreck: Rampage, sneak: Tiptoe }, scenes: [plans, round, alone, spill, brawl, smoke, dawn, theft, justify, passport, wake, wreck, bridge, after] });
