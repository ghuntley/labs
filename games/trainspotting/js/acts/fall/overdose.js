// Chapter 13: over the pub wall, down into the red carpet, and home between his parents.
import { chapter, scene, Play, cam, move, fnCam, shoot, angle, ots, eyes, track, cover, ask, press, errand, attach, slide, drive, quiet, out, black, clamp, damp, lerp, PI, N, S, E, W } from './kit.js';
import { lids, passing } from './fx.js';
import { CLUB, club, watch, steady, haze, sky, preloadSky, lamps } from './look.js';
import { TW, TD, lining, carried, LIE, peerOver, haul } from './sink.js';
import { shape } from './shape.js';
import { K } from './tuning.js';
import lines from './lines/overdose.js';

// ------------------------------------------------------------ games of this chapter
// Hold the eyes open while the streetlights go by. Cannot be lost.
class Awake extends Play {
  static seated = true;
  start() { this.controls = { move: false, act: 'Keep your eyes open' }; this.help = 'Hold to keep your eyes open.'; this.v = 0.5; this.sum = 0; this.sec = this.o.sec || K.lidsSec; this.g.cam(this.o.cam); }
  tick(dt, inp) {
    this.v = clamp(this.v + (inp.held ? -K.lidsOpenPerSec : K.lidsClosePerSec * (1 + 0.5 * Math.sin(this.t * 1.7))) * dt, 0.12, 0.92);
    this.sum += (1 - this.v) * dt; this.o.lids.k = this.v; this.prompt = this.v > 0.6 ? 'Keep your eyes open' : '';
    this.g.meter('awake', 'Awake', 1 - this.v, { kind: this.v > 0.6 ? 'bad' : 'warn' });
    if (this.t > this.sec) this.finish(this.sum / this.sec, {}, 0.1);
  }
  auto() { return { held: this.v > 0.3 }; }
}
// Fight back to the surface.
class Surface extends Play {
  static seated = true;
  start() { this.controls = { move: false, act: 'Wake up' }; this.help = 'Press again and again to come round.'; this.v = 0.1; this.beat = 0; this.g.cam(this.o.cam); this.prompt = 'Wake up'; }
  tick(dt, inp) {
    const g = this.g;
    if (this.pressed()) { this.v += this.easier(K.wakePerPress); g.sfx('heartbeat', 0.8, 1 + this.v * 0.4); g.flash(0.06); }
    if (this.t > K.wakeGraceSec) this.v -= this.harder(K.wakeDrainPerSec) * dt;
    this.v = clamp(this.v, 0.05, 1); this.o.lids.k = damp(this.o.lids.k, 0.95 - this.v * 0.9, 8, dt);
    g.grade({ haze: 1 - this.v, drain: 0.6 * (1 - this.v) }, 6); g.meter('wake', 'Coming round', this.v);
    if ((this.beat -= dt) <= 0) { this.beat = 1.1; g.sfx('tick', 0.5, 2); }
    if (this.v >= 1 || this.t > K.wakeLimitSec) this.finish(1, {}, 0.1);
  }
  auto() { return { act: Math.floor(this.t * 6) !== Math.floor((this.t - 1 / 30) * 6) }; }
}

// ------------------------------------------------------------ the red carpet
// ------------------------------------------------------------ slipping out
const slip = scene({
  id: 'slip', title: 'Away to the toilet', ...CLUB, amb: 'pub', music: null, grade: { drain: 0.3 },
  me: ['renton_suit', 't5', 'sit', { mood: 'sad' }],
  cast: { mum: ['mum', 't3', 'sit'], dad: ['dad', 't6', 'sitTable'], begbie: ['begbie', 't1', 'sitTalk'], sickboy: ['sickboy', 't2', 'sit'], gav: ['gav', 't0', 'sit'], keeper: ['man2', 'keeper', 'work', { extra: true }] },
  *run(g) {
    const me = g.me, c = club(g);
    const close = c.on(me, -0.25, 0.7, 1.7, { push: 0.15, dur: 12 });
    yield cover(g, 'open', { 0: close, 1: move([c.x + 1.6, 1.5, c.z + 3.4], [c.x + 1.2, 1.4, c.z + 2.6], [c.x - 0.2, 1.05, c.z], 8, 40) });
    g.cam(close); yield press(g, 'Make an excuse');
    yield cover(g, 'slip', { renton: close, mum: c.cams.mum });
    const back = [-4.3, -2.3];
    me.place([c.x - 0.7, c.z + 1.5, -1.6], 'idle');
    g.over('slipBark.0'); g.after(5, () => g.bark('slipBark.1-2'));
    yield g.use(back, 'Slip out the back', { goal: 'Slip out through the back door', sfx: 'creak' });
    yield out(g, 0.3);
  },
});

// ------------------------------------------------------------ the yard
const yard = scene({
  id: 'yard', title: 'Over the wall', place: 'Behind the club', set: 'yard', look: 'overcast', lookMod: { sat: 0.7, exp: 0.95 }, amb: 'street', music: 'tense', grade: { drain: 0.25, grain: 0.3 },
  me: ['renton_suit', 'start', 'nervous'],
  *run(g) {
    const me = g.me; g.intensity = 0.2; g.sfx('slam', 0.6);
    shoot(g, move([3.2, 0.8, 0.5], [2.4, 1.3, 1.5], [0, 1.5, 4.3], 8, 45));
    yield g.say('yard.0'); g.over('yard.1');
    g.beat = 'yard';
    yield errand(g, 'Find a way out of the yard', [
      { at: 'gate', label: 'Try the gate', sfx: 'rattle', act: 'shove', over: 'gate' },
      { at: 'kegs', label: 'Look at the kegs', over: 'kegs' },
      { at: 'crates', label: 'Check the crates', act: 'reach', sfx: 'rattle', over: 'crates' },
      { at: 'door', label: 'Go back inside', opt: true, over: 'backDoor' },
      { at: 'window', label: "Somebody's window", opt: true, over: 'window' },
      { at: 'listen', label: 'Listen at the wall', opt: true, sfx: 'laugh', over: 'listen' },
    ], { need: 3, unit: 'tried' });
    yield quiet(g, 4);
    me.place([0.3, -2.6, N], 'nervous'); g.grade({ fever: 0.25, warp: 0.15 }, 1); g.sfx('heartbeat');
    yield cover(g, ['sweat', 'need'], { 0: angle(g, me, 0.5, 1.3, 0, 34, { roll: 0.08 }), 1: move([0.6, 0.5, -1.2], [0.4, 0.7, -1.8], [0, 2.6, -5.5], 7, 55, { roll: -0.06 }) });
    yield g.goto('wall', 'Get over the wall', { r: 1.2 });
    g.beat = 'climb';
    yield g.play('climb', { goal: 'Climb the wall', at: 'wall', n: 6, height: 1.4, stay: true, quiet: true, barks: 'climb.2', onStep: n => { if (n === 2) g.over('climb.0'); if (n === 5) g.over('climb.1'); } });
    g.ungrade(2); g.music(null); g.amb('wind');
    me.b.free = true; me.place({ x: 0, y: 3.1, z: -5.7, ry: N }, 'idle'); g.sfx('land', 0.5);
    yield cover(g, 'need2', { '*': cam([1.8, 0.6, -2.6], [0, 4.2, -5.7], 50, { push: 0.08 }) });
    g.beat = 'top';
    yield cover(g, 'top', { '*': move([1.2, 4.9, -3.6], [-0.8, 5.0, -3.8], [0, 4.6, -30], 7, 55, { dof: 0 }) });
    g.cam(cam([2.6, 1.2, -2.2], [0, 4.3, -5.8], 55));
    yield press(g, 'Jump', { goal: 'Jump' });
    g.over('drop'); me.act('jump', 1.2); g.sfx('jump');
    g.tween(1.1, u => { me.b.z = -5.7 - u * 2.2; me.b.y = 3.1 + Math.sin(u * PI) * 0.7 - u * u * 2.5; me.tilt = u * 1.3; }, 'linear');
    yield 0.75; g.sfx('whoosh'); yield out(g, 0.2);
  },
});

// ------------------------------------------------------------ Swanney's
const SW = { inside: 'squalid', look: 'overcast' };
const swanney = scene({
  id: 'swanney', title: 'The house speciality', place: "Swanney's", set: 'swanney', ...SW, amb: 'flat', music: 'drift',
  me: ['renton_suit', [0.4, 1.3, 2.6], 'lie'],
  cast: { swanney: ['swanney', 'host', 'arms'], lodger: ['man3', 'f2', 'lie', { extra: true, eyes: true, dy: 0.12 }], lodger2: ['woman3', 'f0', 'recline', { extra: true, eyes: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney');
    const spot = g.w.free({ x: 0.3, z: 1.2, ry: 2.6 }); me.place(spot, 'lie');
    g.cam(cam([me.x + 0.01, 3.1, me.z + 0.3], [me.x, 0, me.z], 60));
    me.dy = 1.6; yield g.tween(0.3, u => { me.dy = 1.6 * (1 - u); }, 'in');
    g.sfx('fall'); g.sfx('thud'); g.shake(0.5); g.burst('dust', me, 16, 1.2, 0.2);
    yield g.freeze('SWANNEY\'S', 'Open all hours', { sec: 1.4 });
    sw.place(g.w.free(g.near(me, 0.2, 1.4)), 'arms'); sw.face(me, true);
    yield cover(g, 'land', { swanney: cam([me.x, 0.4, me.z], [sw.x, 1.6, sw.z], 55), renton: cam([sw.x, 1.8, sw.z], eyes(g, me), 45) });
    yield g.cut(() => { me.place(g.w.free(g.near(sw, 1.5)), 'idle'); me.face(sw, true); sw.face(me, true); sw.pose('idle'); }, 0.25);
    yield cover(g, 'room', { '*': move([2.6, 2.4, 3.4], [1.6, 2.0, 3.6], [-1, 1, -2], 7, 55) });
    g.autoCam();
    // the waiter routine. Nothing here is scored.
    const two = () => ({ swanney: ots(g, me, sw, 1, 36), renton: ots(g, sw, me, -1, 36) });
    const choose = function* (ids) { g.cam(two().renton); return yield ask(g, '', ids, { cam: false, onPick: () => g.cam(two().swanney) }); };
    g.beat = 'menu';
    yield cover(g, 'menu', two(), { 1: () => sw.act('shrug', 1) });
    yield choose(['menuA', 'menuB']);
    const table = g.w.free(g.near('f4', 1.3, 0.6));
    sw.walk(table, { speed: 1.3 }); me.walk(g.w.free(g.near(table, -1.3, 0.4)), { speed: 1.2 });
    g.autoCam(); yield g.say('table', { on: { 0: () => { sw.overlay = 'offer'; } } }); sw.overlay = null;
    yield g.until(() => !sw.walker && !me.walker, 4);
    sw.place(table); me.place(g.w.free(g.near(sw, 1.3))); sw.face(me, true); me.face(sw, true);
    yield cover(g, 'bill', two());
    yield choose(['billA', 'billB']);
    yield cover(g, 'cash', two(), { 0: () => { me.overlay = 'offer'; me.hold('s_notes'); }, 1: () => { me.overlay = null; me.hold(null); sw.hold('s_notes'); sw.overlay = 'offer'; g.sfx('cash'); } });
    yield cover(g, 'check', two(), { 0: () => sw.look([sw.x, 2.2, sw.z - 1]) });
    sw.look(null); sw.overlay = null; sw.hold(null);
    yield choose(['checkA', 'checkB']);
    yield cover(g, 'starter', two());
    yield choose(['starterA', 'starterB']);
    g.music(null);
    yield cover(g, 'wish2', { '*': angle(g, sw, 0.2, 1.2, 0, 32, { push: 0.15 }) });
    // cut to black
    g.fade(1, 0); g.amb('quiet'); yield 1.2;
    yield g.say('black', { cam: false }); yield 1.0;
  },
});

// ------------------------------------------------------------ the trench
const trench = scene({
  id: 'trench', title: 'The red carpet', place: "Swanney's", set: 'trench', look: 'overcast', inside: 'squalid',
  ins: { bake: [1.0, 1.0, 0.86], bakeI: 1.0, lampI: 0.8, lamp: [1, 0.2, 0.2], pane: [1, 1, 1], amb: 0.1, sun: 0, aim: -4.9, pool: 0, shape: 0.3, grime: 0.5, air: 0.6, sat: 0.95, tint: [1.0, 1.02, 0.93], rig: { fill: 0.7, color: [1, 0.95, 0.85] } },
  amb: 'drone', music: 'wistful', card: false, grade: { haze: 0.12 }, extra: ['mum', 'spud', 'sheriff', 'sickboy'],
  me: ['renton_suit', 'pit', 'lie', { free: true, fixed: true, mood: 'dazed', seatY: 0 }], cast: { swanney: ['swanney', [-2.4, 2.4, 2.4], 'arms', { fixed: true, hidden: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), st = { depth: 0, squeeze: 0, pulse: 0 }, eye = { k: 0 };
    watch(g); steady(g); shape(g); lining(g, st); lids(g, eye); me.gape = 0.4;
    haze(g, [-2, 0.8, -3.5, 2.5, 2.6, 1], { n: 8, k: 0.5, size: 3 });
    // one hard light from the side, following him down
    const L = g.light([1.6, 2.6, 0.8], '#fff0d0', 1.0, 7, { to: [0, 0, -0.3], angle: 0.4, soft: 0.6 });
    me.place({ x: 0, y: 0, z: 0.1, ry: S }, 'lie'); me.shape = LIE.topple; me.shapeK = 0;
    g.every(() => { me.b.y = -st.depth; const u = st.depth / TD; L.to = [0, -st.depth, -0.2]; L.p = [lerp(1.6, 0.45, u), lerp(2.0, 1.2, u), lerp(1.2, 0.6, u)]; });
    // low across the pile
    const low = fnCam(() => ({ pos: [2.7, 0.42, 0.2], at: [0, 0.2, 0.0], fov: 30, dof: 0.6, focus: me }), { rig: { on: me, side: 1, angle: 1.1, lift: 0.7, key: 1.5 } });
    const headOf = S_ => { const h = S_?.figs?.[me.id]?.head; return h ? [h.x, h.y, h.z] : [0, -st.depth + 0.2, -0.55]; };
    const sway = (k = 0.03) => Math.sin(g.time * 0.25) * k * (g.motion ?? 1);
    // straight down on his face
    const face = fnCam((dt, S_) => { const [x, y, z] = headOf(S_), d = 0.72 - g.camT * 0.03; return { pos: [x, y + d, z + 0.2], at: [x, y, z - 0.01], up: [sway(), 0, -1], fov: 30, dof: 0.5, focus: me }; },
      { rig: { on: me, side: 1, angle: 1.5, lift: 0.75, key: 2.0, fill: 0.4, spill: 0.05 } });
    // and drawing back as the floor gives way, the body lying across the frame
    const over = { k: 0 };
    const above = fnCam(() => { const y = -st.depth, d = lerp(1.4, 2.7, over.k), z = lerp(-0.2, -0.08, over.k); return { pos: [0.05, y + d, z], at: [0, y, z], up: [-1, 0, sway(0.05)], fov: 40, dof: 0.3, focus: me }; },
      { rig: { on: me, side: -1, angle: 1.4, lift: 0.9, key: 2.0, fill: 0.5, spill: 0.04 } });
    const aim = { x: 0, z: 0, tx: 0, tz: 0 };
    g.every(dt => { aim.x = damp(aim.x, aim.tx, 2, dt); aim.z = damp(aim.z, aim.tz, 2, dt); });
    const kneel = peerOver(0.3);
    const peer = (p, [x, z, ry]) => { p.place([Math.sign(x) * (TW + 0.3), z, ry], 'kneel').show(); p.shape = kneel; aim.tx = x * 0.3; aim.tz = z * 0.5; };
    const below = fnCam(() => {
      const m = g.motion ?? 1;
      return { pos: [-aim.x, -st.depth + 1.1, -0.1], at: [aim.x + Math.sin(g.time * 0.3) * 0.06 * m, 1.5, aim.z + Math.cos(g.time * 0.23) * 0.06 * m], up: [sway(0.05), 0, -1], fov: 62 - st.pulse * 8, dof: 0.4, focus: 1.7 };
    }, { rig: { key: 1.3, fill: 0.9, lift: -0.5, angle: 0.8 } });
    black(g); g.cam(low); g.fade(0, 1.5);
    g.tween(2.2, u => { me.shapeK = u; }, 'in');
    g.after(2.1, () => g.sfx('thud', 0.4, 0.7));
    g.over('sink'); yield 2.6;
    g.tween(3, u => { st.depth = u * 0.35; });
    yield 1.6; yield quiet(g, 3);
    g.cam(face); g.beat = 'sink';
    const d0 = st.depth;
    g.tween(7, u => { st.depth = lerp(d0, TD, u); });
    g.over('sink2'); yield 2.6;
    me.shape = LIE.under; me.jumped++; g.cam(above);
    g.tween(4.4, u => { over.k = u; });
    yield quiet(g, 6); yield g.until(() => st.depth >= TD - 0.01, 4); st.depth = TD;
    me.hide(); g.cam(below);
    sw.place([1.9, -0.5, W], 'idle').show(); sw.walk([0.9, -0.3], { direct: true, speed: 1.3 }); yield g.until(() => !sw.walker, 3);
    peer(sw, [0.8, -0.3, W]);
    yield 0.6; yield g.say('taxiCall', { cam: false });
    sw.shape = null; sw.pose('idle'); sw.walk([2.6, 2.4], { direct: true, speed: 1.2 }); aim.tx = 0; aim.tz = 0;
    g.beat = 'endure';
    const ghosts = ['mum', 'spud', 'sheriff', 'sickboy'], spots = [[-0.8, -0.3, E], [0.8, 0.2, W], [-0.8, 0.3, E], [0.8, -0.4, W]];
    let ghost = null;
    yield g.play('endure', {
      goal: 'Stay awake', verb: 'Hold on', meter: 'Consciousness', sec: 32, waves: 4, grade: 'haze', orbs: false, cam: below, quiet: true, soft: true, barks: 'hold', why: 'The dark took you',
      labels: ['Mum', 'Spud', 'The Sheriff', 'Sick Boy'],
      onWave: i => { ghost?.remove(); ghost = g.add('ghost', ghosts[i], spots[i], { anim: 'kneel', fixed: true }); peer(ghost, spots[i]); g.over(`echo.${i}`, { now: true }); },
      onTick: (v, p) => { st.pulse = p; st.squeeze = (1 - v) * 0.3 + p * 0.1; eye.k = clamp((1 - v) * 0.7 + p * 0.25 - 0.1, 0, 0.85); },
    });
    ghost?.remove();
    g.cam(below); peer(sw, [0.8, -0.3, W]);
    yield g.tween(2, u => { eye.k = lerp(eye.k, 1, u); st.squeeze = u * 0.5; });
    g.fade(1, 0);
  },
});

// ------------------------------------------------------------ down the stairs and into a cab
// The flight in sets/stair.py.
const FL = { n: 18, rise: 0.175, run: 0.29, z0: 3.0 }; FL.top = FL.n * FL.rise; FL.z1 = FL.z0 - FL.n * FL.run; FL.z2 = FL.z1 - 2.2;
const stairY = z => clamp((FL.z0 - z) / FL.run, 0, FL.n) * FL.rise + clamp((FL.z2 - z) / FL.run, 0, 12) * FL.rise;
const stair = scene({
  id: 'stair', title: 'Every step', place: 'The close', set: 'stair', look: 'overcast', inside: 'dim',
  ins: { bake: [0.5, 0.85, 0.9], bakeI: 0.6, lampI: 1.0, lamp: [0.8, 0.95, 0.8], pane: [0.4, 0.5, 0.6], amb: 0.05, sun: 0, aim: -6.0, pool: 0.4, shape: 0.8, grime: 0.7, sat: 1.2, tint: [0.8, 1.04, 1.14], rig: { key: 0.6, fill: 0.8 } },
  exp: 0.5, amb: 'flat', music: 'wistful', grade: { haze: 0.08 },
  me: ['renton_suit', 'top', 'lie', { free: true, eyes: true, seatY: 0 }], cast: { swanney: ['swanney', 'brink', 'idle', { free: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), st = { k: 0, s: 0, jolt: 0 };
    watch(g); steady(g); shape(g); carried(g, st); me.gape = 0.35; preloadSky('s_dusksky', g.crowdK < 0.7 ? 1024 : 0);
    let z = FL.z1 - 0.5, step = 0; const go = { on: false, v: 0.55 }, GAP = 1.05;
    const H = haul(sw, me, 'feet', { lift: 0.85, ahead: 0.42, gap: 0.13, ground: (x, z) => stairY(z) + (z > FL.z1 && z < FL.z0 ? 0.12 : 0) });
    const put = () => {
      const ph = (z - FL.z1) / FL.run, on = z > FL.z1 - 0.3 && z < FL.z0, bump = on ? Math.pow(1 - (ph - Math.floor(ph)), 3) * 0.04 : 0;
      const pitch = Math.atan2(stairY(z - 0.7) - stairY(z + 0.3), 1.0);
      Object.assign(me.b, { x: 0, z, y: stairY(z) + (on ? 0.12 : 0) + bump, ry: S }); me.tilt = pitch * 0.8;
      const sz = z + GAP, son = sz > FL.z1 && sz < FL.z0; Object.assign(sw.b, { x: 0, z: sz, y: stairY(sz) + (son ? 0.1 : 0), ry: N });
      if (!st.k) H.lift = 0.78 + (stairY(z) - stairY(sz)) * 0.3; st.jolt = bump * 25;
    };
    put(); me.jumped = (me.jumped || 0) + 1; sw.jumped = (sw.jumped || 0) + 1; sw.gait = 'walkSlow';
    g.every(dt => {
      if (!go.on) { sw.b.speed = 0; H.pull = damp(H.pull, 0, 4, dt); return; }
      // he hauls in pulls, a step at a time
      const ph = (z - FL.z1) / FL.run, k = Math.abs(Math.sin(ph * PI)), v = go.v * (0.5 + k);
      z = Math.min(FL.z0 + 1.0, z + dt * v); sw.b.speed = v; H.pull = k;
      const n = Math.floor((z - FL.z1) / FL.run); if (n !== step) { step = n; if (n > 0 && n <= FL.n) g.sfx('thud', 0.35, 0.8 + g.rand() * 0.2); }
      put();
    });
    // from below, looking up the flight past his back
    const up = fnCam(() => { const cz = z + 2.1; return { pos: [0.45, stairY(cz) + 1.15, cz], at: [-0.12, stairY(z + 0.9) + 1.0, z + 0.9], fov: 56, dof: 0.4, focus: sw }; }, { handheld: 0.35, rig: { on: sw, rim: 1.5 } });
    yield cover(g, 'drag.0', { '*': up }, { 0: () => { g.after(0.8, () => { go.on = true; }); } });
    go.on = true;
    yield 0.8; yield g.over('drag.1'); yield 0.4;
    // over his shoulder, down onto the body
    g.cam(fnCam(() => { const cz = z + 1.6; return { pos: [-0.4, stairY(z + GAP) + 1.65, cz], at: [0.05, stairY(z - 0.3) + 0.35, z - 0.3], fov: 58, dof: 0.5, focus: me }; }, { handheld: 0.4, rig: { on: me, key: 1.4 } }));
    yield 2.4;
    g.beat = 'drag';
    // through his eyes, the trench still round him
    st.k = 1; me.hide(); Object.assign(H, { lean: 1.0, dip: 0.25, head: -0.75, lift: 0.6, ahead: 0.6 });
    z = Math.min(z, FL.z0 - 2.4); go.v = 0.45; put();
    g.cam(fnCam(() => ({ pos: [0, stairY(z) + 0.55 + st.jolt * 0.03 * (g.motion ?? 1), z + 0.05], at: [0.1, stairY(z + GAP) + 1.15, z + GAP - 0.3], fov: 62, dof: 0.5, focus: sw }), { handheld: 0.5, rig: { on: sw, key: 1.4, side: 1, angle: 1.2 } }));
    yield g.say('dragVo', { cam: false }); yield 1; go.on = false;
    yield out(g, 0.5);
  },
});

// The estate outside (sets/close.py). The lens that matters lies on the tarmac at the origin, looking north.
const DUSK = { sky: 'overcast', skyI: 1.0, skyTint: [0.75, 0.95, 1.2], sun: [35, 150], sunCol: [0.7, 0.85, 1.0], sunI: 0.35, env: 0.7, fog: 0.0025, fogCol: [0.12, 0.15, 0.2],
  lamps: 1, aim: -5.0, exp: 0.85, sat: 0.95, tint: [0.86, 1.02, 1.04], shade: [0.82, 1.0, 1.12], high: [0.92, 1.0, 1.08], con: 1.2, toe: 0.03, vib: 0.15, bloom: 0.12, halo: 0.05, rig: { key: 0.8, fill: 0.9 } };
const DUSKSKY = { at: 0.5, toward: PI, gain: 1.1, fog: [0.14, 0.18, 0.23], haze: 0.25, avg: [0.4, 0.47, 0.6], ground: [0.03, 0.03, 0.03] };
const street = scene({
  id: 'street', title: 'Taxi', place: 'Leith', set: 'close', look: 'dusk', lookMod: DUSK, amb: 'street', music: 'wistful', grade: { haze: 0.06 },
  me: ['renton_suit', 'kerb', 'lie', { eyes: true, seatY: 0, fixed: true }], cast: { swanney: ['swanney', 'kerb', 'idle', { fixed: true }], cabbie: ['man2', 'kerb', 'idle', { hidden: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), stop = g.pos('taxi');
    watch(g); shape(g); sky(g, 's_dusksky', DUSKSKY);
    const lay = () => { me.place([-0.5, 0, W - 0.2], 'lie').show(); me.shape = LIE.sunk; me.gape = 0.3; };
    lay(); sw.place([1.6, -7.5, 0.4], 'crouch').hide();
    // on the ground beside his head, which fills the corner of the frame
    const ground = (o = {}) => fnCam((dt, S_) => {
      const h = S_?.figs?.[me.id]?.head, hx = h ? h.x : 0.2, hz = h ? h.z : -0.1, yaw = o.yaw ?? 0, d = o.d ?? 0.62;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx, off = o.off ?? 0.16;
      const pos = [hx - fx * d - rx * off, o.y ?? 0.22, hz - fz * d - rz * off];
      return { pos, at: [pos[0] + fx * 10, pos[1] + (o.up ?? 1.2), pos[2] + fz * 10], fov: o.fov ?? 40, dof: 0.7, focus: o.focus ?? 8 };
    }, { handheld: 0.15, rig: o.rig || { on: me, key: 0.6, fill: 1.1, lift: 1.0 } });

    // the ambulance, seen across the waste ground
    const AZ = -85.5, amb = g.prop('ambulance', [30, AZ, E]), blue = g.light([30, 3.4, AZ + 1.5], '#3050ff', 1, 14);
    lamps(g, amb, [[0.8, 2.56, 1.12, '#3060ff', 1.0, 2.5, { flash: 0 }], [-0.8, 2.56, 1.12, '#3060ff', 1.0, 2.5, { flash: 1 }], [-1.08, 2.5, 0.8, '#3060ff', 0.9, 2, { flash: 1 }], [-1.08, 2.5, -2.55, '#3060ff', 0.9, 2, { flash: 0 }],
      [0.66, 0.84, 2.85, '#fff0d0', 1.0, 4, { dir: [0, 1] }], [-0.66, 0.84, 2.85, '#fff0d0', 1.0, 4, { dir: [0, 1] }]]);
    const fl = g.every(() => { blue.p = [amb.x, amb.y + 3.2, amb.z + 1.8]; const ph = (g.time * 1.3) % 0.5; blue.i = ph < 0.1 || (ph > 0.18 && ph < 0.28) ? 1.2 : 0.2; });
    g.sfx('siren', 0.8); drive(g, amb, [[52, AZ], [200, AZ]], 11, { gone: true });
    const pan = { x: 70 };
    g.every(dt => { pan.x = damp(pan.x, clamp(amb.x + 3, 72, 104), 2.5, dt); });
    const gy = g.w.height(84, -56);
    g.cam(fnCam(() => ({ pos: [84, gy + 1.3, -56], at: [pan.x, 3.8, AZ], fov: 27, dof: 0.5, focus: 29 }), { handheld: 0.3, rig: false }));
    g.beat = 'ambulance';
    yield 1.5;
    yield g.say('ambulance.0', { cam: false });
    yield g.say('ambulance.1', { cam: false });
    fl.remove(); blue.remove();

    // down the empty street
    sw.place([0.6, -6.5, -0.3], 'crouch').show();
    g.cam(fnCam(() => ({ pos: [-101.6, 0.6, 34 - g.camT * 0.4], at: [-102.2, 4.0, -10], fov: 40, dof: 0.3, focus: 40 }), { rig: false }));
    yield 2.4;

    // the cab
    const low = ground({ focus: sw });
    g.cam(low); yield 1.6;
    sw.pose('idle'); sw.walk([0.9, -5.4], { direct: true, speed: 1.4, face: -1.9 });
    const fx = Math.sin(stop.ry), fz = Math.cos(stop.ry);
    const cab = g.prop('cab', [-60, -11.5, E]);
    const head = g.light([cab.x, 1, cab.z], '#ffe8c0', 0.8, 16, { to: [0, 0, 0], angle: 0.4, soft: 0.8 });
    g.every(() => { const a = Math.sin(cab.ry), b = Math.cos(cab.ry); head.p = [cab.x + a * 2.5, cab.y + 0.85, cab.z + b * 2.5]; head.to = [cab.x + a * 12, 0, cab.z + b * 12]; });
    lamps(g, cab, [[0.54, 0.72, 2.3, '#ffe8c0', 0.55, 2.5, { dir: [0, 1] }], [-0.54, 0.72, 2.3, '#ffe8c0', 0.55, 2.5, { dir: [0, 1] }], [0, 1.85, 0.58, '#ffa030', 0.4, 0.8, { dir: [0, 1] }],
      [0.6, 0.68, -2.32, '#ff2010', 0.5, 2, { dir: [0, -1] }], [-0.6, 0.68, -2.32, '#ff2010', 0.5, 2, { dir: [0, -1] }]]);
    const arrive = drive(g, cab, [[-9, -12.5], [stop.x - fx * 4, stop.z - fz * 4], [stop.x, stop.z]], 14, { stop: true });
    yield 0.9;
    yield g.say('hail', { cam: false, on: { 0: () => { sw.overlay = 'raise'; } } });
    g.sfx('engine', 0.6); yield g.any(arrive, 6); Object.assign(cab, { x: stop.x, z: stop.z, ry: stop.ry }); sw.overlay = null; g.sfx('brakes', 0.3);
    // a point in the cab's frame: x to its left, z ahead
    const C = (x, z, y = 0) => ({ x: stop.x + x * fz + z * fx, y, z: stop.z - x * fx + z * fz });
    const CV = (x, y, z) => { const p = C(x, z, y); return [p.x, y, p.z]; };

    // hauled over to the open door
    const door = g.prop('s_cabdoor', [stop.x, 0, stop.z, stop.ry]); g.sfx('door');
    const cabin = g.light(CV(-1.2, 1.5, -0.6), '#ffc890', 0.25, 4);
    const H = haul(sw, me, 'arms'); me.lockPose = true; sw.gait = 'walkSlow';
    const to = C(-1.8, -0.9), from = C(-2.6, 1.6), ry = Math.atan2(from.x - to.x, from.z - to.z), go = { u: 0 };
    const carry = () => {
      const x = lerp(from.x, to.x, go.u), z = lerp(from.z, to.z, go.u);
      Object.assign(sw.b, { x, y: 0, z, ry }); Object.assign(me.b, { x: x + Math.sin(ry) * 0.3, y: 0, z: z + Math.cos(ry) * 0.3, ry });
    };
    carry(); me.jumped++; sw.jumped++;
    const haulT = g.every(dt => { const k = Math.abs(Math.sin(g.time * 3)); go.u = Math.min(1, go.u + dt * 0.16 * (0.4 + k * 1.2)); H.pull = k; sw.b.speed = go.u < 1 ? 0.5 : 0; carry(); });
    g.cam(fnCam(() => ({ pos: CV(-4.0, 0.45, 6.4), at: CV(-1.3, 1.3, 0), fov: 32, dof: 0.6, focus: sw }), { handheld: 0.2, rig: { on: [sw, me], key: 0.9 } }));
    yield 2.6;

    haulT.remove(); H.end(); sw.b.speed = 0; me.lockPose = false; me.hide();
    const cabbie = g.who('cabbie'); cabbie.place(C(-0.4, 0.4)); // a voice from the front seat
    const at = C(-2.1, 0.5); sw.place({ ...at, ry: stop.ry + PI / 2 - 0.2 }, 'idle');
    const side = fnCam(() => ({ pos: CV(-3.6, 0.8, 4.6), at: CV(-1.3, 1.3, 0), fov: 32, dof: 0.6, focus: sw }), { handheld: 0.2, rig: { on: sw, key: 1 } });
    const front = fnCam(() => ({ pos: CV(-3.2, 0.45, 6.5), at: CV(-0.7, 1.2, 0), fov: 30, dof: 0.5, focus: cab }), { rig: { on: sw } });
    yield cover(g, 'load', { '*': side, 1: front }, { 2: () => { sw.act('throw', 0.8); g.sfx('cash', 0.6); } });
    g.sfx('slam'); g.sfx('engine'); door.remove(); cabin.remove();
    sw.place({ ...C(-2.2, -1.2), ry: stop.ry + 0.6 }, 'idle');
    drive(g, cab, [[stop.x, stop.z], [stop.x + fx * 3, stop.z + fz * 3], [6, -8], [20, -11], [120, -11]], 10, { from: 1 });
    sw.walk([-12, 2], { direct: true, speed: 1.6 });
    g.cam(fnCam(() => ({ pos: [-3, 0.4, -2.5], at: [clamp(cab.x, 0, 16), 1.8, -11], fov: 40, dof: 0.4, focus: cab }), { rig: false }));
    yield g.say('loadVo', { cam: false });
    yield out(g, 0.6);
  },
});

// ------------------------------------------------------------ the cab and the kerb
const cab = scene({
  id: 'cab', title: 'Streetlights', place: 'The back of a cab', set: 'taxi', look: 'night', inside: 'night', ins: { lampI: 0.7, bakeI: 0.8, exp: 1.5 }, amb: 'coach', music: 'wistful', grade: { haze: 0.4, drain: 0.3 },
  me: ['renton_suit', 'r2', 'slump', { fixed: true }], cast: { cabbie: ['man2', 'driver', 'drive', { fixed: true }] },
  *run(g) {
    const me = g.me, eye = { k: 0.5 }; me.roll = 0.25;
    passing(g, { speed: 12, sweep: 2.2, glass: 0.5 }); lids(g, eye);
    const pov = fnCam(() => ({ pos: [0.1, 1.05 + Math.sin(g.time * 9) * 0.004, 0.6], at: [-2.2, 1.7, -1.6], fov: 70, roll: 0.3 + Math.sin(g.time * 0.7) * 0.05 }));
    me.hide(); g.cam(pov);
    g.tween(3, u => { eye.k = 1 - u * 0.55; });
    yield g.say('cab', { cam: false });
    g.over('cabbie');
    yield g.play('awake', { goal: 'Stay with it', lids: eye, cam: pov, weight: 0, sec: 9 });
    yield quiet(g, 4);
    yield g.tween(1.2, u => { eye.k = lerp(eye.k, 1, u); }); g.fade(1, 0);
  },
});

const kerb = scene({
  id: 'kerb', title: 'Casualty', place: 'Accident & Emergency', set: 'casualty', look: 'night', lookMod: { exp: 2.0, wet: 0.7 }, amb: 'night', music: 'wistful', grade: { drain: 0.25 },
  me: ['renton_suit', 'drop', 'sprawl', { hidden: true, eyes: true }],
  cast: { cabbie: ['man2', [0.4, -1.6, N], 'idle', { hidden: true }], p1: ['porter', 'door', 'idle', { voice: 'man', hidden: true }], p2: ['porter', [0.8, -7.2, S], 'idle', { voice: 'man3', hidden: true }] },
  *run(g) {
    const me = g.me, cb = g.who('cabbie'), p1 = g.who('p1'), p2 = g.who('p2');
    const taxi = g.prop('cab', [-22, 40]);
    g.cam(move([7, 1.0, 9], [6, 1.2, 7.5], [-2, 2.2, -3], 6, 50));
    g.sfx('engine', 0.7);
    yield g.any(drive(g, taxi, [[-16, 10], [-10, 1.5], [-4, -0.2], [0, -0.3]], 11, { stop: true }), 5);
    Object.assign(taxi, { x: 0, z: -0.3, ry: E });
    g.cam(cam([-3.2, 0.5, -5.2], [0, 1.0, -1], 50));
    g.sfx('door'); cb.show(); cb.pose('lean');
    yield g.say('dump', { cam: false });
    me.place([0.6, -3.0, -1.2], 'lie').show(); g.light([1.5, 2.6, -4], '#d8f0e0', 0.8, 8); g.sfx('fall'); g.shake(0.3);
    cb.hide(); g.sfx('slam'); g.sfx('engine');
    drive(g, taxi, [[0, -0.3], [6, 0], [7, 14], [8, 45]], 10, { from: 1, gone: true });
    g.beat = 'dump';
    yield cover(g, 'dumpVo', { '*': move([2.4, 0.35, -4.6], [2.0, 0.4, -4.2], [0.4, 0.5, -2.8], 5, 50) });
    p1.show(); p2.show(); p1.run([-0.6, -3.8], { face: me }); p2.run([1.6, -4.0], { face: me });
    yield cover(g, 'porter', { '*': cam([3.5, 1.6, -1.8], [0, 1.0, -4.2], 50) }, { 1: () => p1.pose('crouch') });
    yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ hospital
const CLIN = { look: 'night', inside: 'clinical', ins: { bake: [0.7, 1.0, 1.0], lamp: [0.75, 1.0, 0.95], exp: 1.1 } };
const hospital = scene({
  id: 'hospital', title: 'Wake up', place: 'Casualty', set: 'hospital', ...CLIN, amb: 'hospital', music: 'wistful', card: false,
  me: ['renton_suit', [0, 10, N], 'lie', { dy: 0.72, fixed: true }],
  cast: { p1: ['porter', [0, 11.5, N], 'push'], doctor: ['doctor', 'side', 'idle', { fixed: true }], nurse: ['nurse', 'side2', 'idle', { voice: 'woman', fixed: true }],
    mum: ['mum', 'foot', 'arms', { hidden: true, mood: 'sad' }], dad: ['dad', 'foot', 'arms', { hidden: true }] },
  *run(g) {
    const me = g.me, p1 = g.who('p1'), doc = g.who('doctor'), nurse = g.who('nurse'), mum = g.who('mum'), dad = g.who('dad'), eye = { k: 0.35 };
    lids(g, eye);
    // rushed down the corridor
    const tr = g.prop('s_trolley', me); me.lockPose = true; me.hide();
    const a1 = attach(g, tr, me), a2 = attach(g, p1, me, [0, 0, -1.5]);
    g.cam(fnCam(() => ({ pos: [me.x, 1.05, me.z + 0.5], at: [me.x + Math.sin(g.time) * 0.1, 3, me.z - 2.4], fov: 75, roll: Math.sin(g.time * 3) * 0.03 })));
    const rush = slide(g, me, [0, -6], 9, 'linear'); const roll = g.every(() => { p1.b.speed = 2.2; });
    g.grade({ haze: 0.5, chill: 0.4 }, 0); const lampL = g.light([0, 2.2, 10], '#d8f4ff', 0.8, 8); g.every(() => { lampL.p = [0, 2.2, me.z - 1]; });
    const strips = [-8, -5, -2, 1, 4, 7, 10].map(z => g.emitter('glow', [0, 2.9, z], { c: '#d8f4ff', s: 1.6, i: 0.8 }));
    yield g.say('trolley', { cam: false });
    yield g.tween(0.8, u => { eye.k = lerp(0.35, 1, u); });
    rush.cancel(); a1.remove(); a2.remove(); roll.remove(); tr.remove(); p1.remove(); lampL.remove(); strips.forEach(e => e.remove());
    me.lockPose = false; me.place('bed', 'lie'); g.music(null);
    doc.place([0.75, -13.5, W], 'lean'); nurse.place([-0.8, -13.2, E], 'idle');
    const pov = fnCam(() => ({ pos: [0, 1.0, -13.75], at: [0.35, 2.2, -13.3], fov: 75 }));
    g.cam(pov); eye.k = 0.8;
    yield g.say('wake', { cam: false });
    g.beat = 'wake';
    yield g.play('surface', { goal: 'Come round', lids: eye, cam: pov, weight: 0 });
    g.sfx('gasp', 1, 1); g.flash(0.6); g.shake(0.4); eye.k = 0; g.ungrade(3);
    me.show(); me.place({ x: 0, y: 0, z: -13.4, ry: S }, 'recline'); me.dy = 0.62; doc.place([0.95, -13.2, W], 'idle'); nurse.place('side2', 'arms');
    const onMe = cam([0.9, 1.9, -12.2], [0, 1.2, -13.7], 40, { dof: 0.7, push: 0.06 }), onDoc = cam([-0.3, 1.3, -13.6], [0.95, 1.6, -13.2], 45, { dof: 0.6 }), onNurse = cam([0.3, 1.35, -13.6], [-1.0, 1.55, -12.9], 45, { dof: 0.6 });
    const C = { renton: onMe, doctor: onDoc, woman: onNurse };
    yield cover(g, 'gasp', C);
    yield cover(g, 'revive', { 0: onDoc, 1: cam([1.4, 2.5, -11.0], [0, 1.0, -13.4], 50) });
    g.cam(onMe); yield ask(g, '', ['reviveA', 'reviveB'], { cam: false, onPick: () => g.cam(onDoc) });
    yield cover(g, ['nurse', 'nurse2'], { 0: onNurse, 1: onMe }, { 0: () => { nurse.overlay = 'offer'; } }); nurse.overlay = null;

    // collected
    yield g.cut(() => {
      g.card('Later', 'Casualty', 2.5); doc.hide(); nurse.hide();
      me.place([0, -10.6, S], 'slump'); me.dy = 0.04; mum.place([0.7, -9.2, -2.7], 'arms').show(); dad.place([-0.6, -9.4, 2.8], 'arms').show();
      g.cam(cam([0.3, 1.7, -12.2], [0, 1.3, -9.3], 50));
    }, 0.6);
    const chair = g.prop('s_wheelchair', me);
    yield cover(g, 'collect', { dad: cam([0.2, 1.1, -10.7], [-0.6, 1.6, -9.4], 45), mum: cam([-0.1, 1.1, -10.7], [0.7, 1.5, -9.2], 45) });
    yield g.cut(() => { me.place([0.2, -8, S], 'slump'); me.lockPose = true; dad.place([0.2, -8.7, S]); mum.place([-0.75, -7.2, S]); g.cam(track(g, me, [0.3, 1.4, 4.2], [0.2, 1.1, 0], 45, { ry: S })); }, 0.3);
    attach(g, chair, me); attach(g, dad, me, [0, 0, -0.75]);
    g.every(() => { dad.b.speed = 1.3; });
    slide(g, me, [0.2, 8], 12.3, 'linear'); mum.walk([-0.75, 12], { direct: true, speed: 1.5 });
    g.music('numb'); g.beat = 'corridor';
    yield g.say('corridor', { cam: false });
    g.cam(cam([0.6, 1.8, -9], [0, 1.0, 6], 40)); yield 2.5;
    yield out(g, 0.8);
  },
});

const home = scene({
  id: 'home', title: 'Bookends', place: 'The taxi home', set: 'taxi', look: 'overcast', inside: 'day', ins: { bakeI: 1.3, lampI: 0.3, sun: 0.3 }, amb: 'coach', music: 'numb', grade: { drain: 0.3 },
  me: ['renton_suit', 'r2', 'sit', { fixed: true, mood: 'guilty' }],
  cast: { dad: ['dad', 'r3', 'sit', { fixed: true, mood: 'stern' }], mum: ['mum', 'r1', 'sit', { fixed: true, mood: 'cold' }], cabbie: ['man', 'driver', 'drive', { extra: true }] },
  props: { bag: ['s_handbag', [-0.48, 0.6, 0.45, PI], { s: 0.85 }] },
  *run(g) {
    passing(g, { speed: 9, night: false, sweep: 0.5 });
    const front = cam([0, 1.2, -0.75], [0, 1.0, 0.7], 62, { dof: 0.2 }), face = x => cam([x * 0.5, 1.2, -0.5], [x, 1.12, 0.7], 34, { dof: 0.6, push: 0.06 });
    const C = { dad: face(0.48), mum: face(-0.48), renton: face(0), '*': front };
    yield cover(g, 'ride', C);
    yield ask(g, '', ['rideA', 'rideB'], { cam: false, onPick: i => g.cam(i ? C.dad : C.mum) });
    yield cover(g, 'ride2', { '*': cam([-0.1, 1.0, -0.5], [-0.48, 0.75, 0.45], 40, { dof: 0.7, push: 0.1 }) });
    yield cover(g, 'end', { '*': face(0.48) });
    g.cam(front); yield 1.2; g.sfx('bolt'); yield out(g, 0.6);
  },
});

export default chapter({ id: 'overdose', lines, games: { awake: Awake, surface: Surface }, scenes: [slip, yard, swanney, trench, stair, street, cab, kerb, hospital, home] });
