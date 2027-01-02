// Chapter 13: over the pub wall, down into the red carpet, and home between his parents.
import { chapter, scene, Play, cam, move, fnCam, shoot, angle, ots, eyes, track, cover, ask, press, errand, attach, slide, drive, quiet, out, black, clamp, damp, lerp, halo, PI, N, S, E, W } from './kit.js';
import { surfaced, scrap, lids, passing, veil } from './fx.js';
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
const TW = 0.62, TL = 1.35, TD = 2.4;
// A lining for the trench whose floor and walls can move. st: { depth, squeeze, pulse }
function lining(g, st) {
  g.gfx(kit => {
    const { THREE } = kit, grp = kit.add(new THREE.Group());
    const mk = (w, h, f) => { const geo = new THREE.PlaneGeometry(w, h, 6, 10); f(geo); const m = surfaced(kit, 'redcarpet', geo, { tile: 2, color: [1.25, 0.9, 0.9], shade: (x, y) => 1 - 0.6 * clamp(-y / TD, 0, 1) }); grp.add(m); return m; };
    const floor = mk(TW * 2, TL * 2, q => q.rotateX(-Math.PI / 2));
    const walls = [[TL * 2, -TW, 0, PI / 2], [TL * 2, TW, 0, -PI / 2], [TW * 2, 0, -TL, 0], [TW * 2, 0, TL, PI]].map(([w, x, z, r]) => {
      const m = mk(w, TD, q => q.translate(0, -TD / 2, 0)); m.position.set(x * 0.985, 0, z * 0.99); m.rotation.y = r; return { m, x, z };
    });
    const glow = halo(kit, [1.0, 0.5, 0.15], 1.6); glow.position.set(0, 2.65, -1.0);
    return {
      update: () => {
        const t = g.time, br = Math.sin(t * 1.3) * 0.012 + (st.pulse || 0) * 0.08 * (0.6 + 0.4 * Math.sin(t * 7)), sq = 1 - (st.squeeze || 0) - br;
        floor.position.y = -st.depth + 0.005; floor.scale.x = sq;
        for (const w of walls) { w.m.scale.y = Math.max(0.001, st.depth / TD); if (w.x) w.m.position.x = w.x * 0.985 * sq; else w.m.scale.x = sq; }
        glow.material.uniforms.uS.value = 1.4 + Math.sin(t * 0.8) * 0.3 - (st.pulse || 0) * 0.6;
      },
      dispose: () => scrap(kit),
    };
  });
}

// ------------------------------------------------------------ slipping out
const slip = scene({
  id: 'slip', title: 'Away to the toilet', place: 'The Volley, Leith', set: 'volley', look: 'overcast', inside: 'pub', amb: 'pub', music: null, grade: { drain: 0.3 },
  me: ['renton_suit', 't3', 'sit', { mood: 'sad' }],
  cast: { mum: ['mum', 't4', 'sit'], dad: ['dad', 't5', 'sit'], begbie: ['begbie', 't2', 'sitTalk'], sickboy: ['sickboy', 't1', 'sit'], gav: ['gav', 't0', 'sit'], keeper: ['man2', 'keeper', 'work', { extra: true }] },
  *run(g) {
    const me = g.me, mum = g.who('mum');
    const c = { x: (g.who('gav').x + me.x) / 2, z: (g.who('gav').z + me.z) / 2 }, dx = me.x - c.x, dz = me.z - c.z;
    const close = cam([c.x - dx * 0.4, 1.25, c.z - dz * 0.4], [me.x, 1.17, me.z], 26, { dof: 0.9, to: [c.x, 1.25, c.z], dur: 12 });
    yield cover(g, 'open', { 0: close, 1: move([c.x + 3, 1.5, c.z - 2.2], [c.x + 2.2, 1.4, c.z - 2.8], [c.x, 1, c.z], 8, 42) });
    g.cam(close); yield press(g, 'Make an excuse');
    yield cover(g, 'slip', { renton: close, mum: angle(g, mum, 0.6, 1.3, 0.05, 32, { abs: Math.atan2(c.x - mum.x, c.z - mum.z) + 0.4 }) });
    me.place(g.w.free(g.near(me, -0.7, 0, 0)), 'idle'); me.face('backdoor', true);
    g.over('slipBark.0'); g.after(5, () => g.bark('slipBark.1-2'));
    yield g.use('backdoor', 'Slip out the back', { goal: 'Slip out through the back door', sfx: 'creak' });
    yield out(g, 0.3);
  },
});

// ------------------------------------------------------------ the yard
const yard = scene({
  id: 'yard', title: 'Over the wall', place: 'Behind the Volley', set: 'yard', look: 'overcast', lookMod: { sat: 0.7, exp: 0.95 }, amb: 'street', music: 'tense', grade: { drain: 0.25, grain: 0.3 },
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
    yield g.play('climb', { goal: 'Climb the wall', at: 'wall', n: 6, height: 2.0, stay: true, quiet: true, barks: 'climb.2', onStep: n => { if (n === 2) g.over('climb.0'); if (n === 5) g.over('climb.1'); } });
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
  id: 'trench', title: 'The red carpet', place: "Swanney's", set: 'trench', look: 'dusk', inside: 'squalid', ins: { bake: [0.9, 0.7, 0.6], bakeI: 1.0, lampI: 1.2, lamp: [1, 0.55, 0.35], amb: 0.14, sun: 0 },
  amb: 'drone', music: 'wistful', card: false, grade: { haze: 0.35 }, extra: ['mum', 'spud', 'sheriff', 'sickboy'],
  me: ['renton_suit', 'pit', 'lie', { free: true, fixed: true }], cast: { swanney: ['swanney', [2.2, 2.4, -2.4], 'arms', { fixed: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), st = { depth: 0.02, squeeze: 0, pulse: 0 }, eye = { k: 0 };
    lining(g, st); lids(g, eye);
    const L = g.light([0, 0.8, 0.3], '#ffb080', 0.35, 4);
    g.every(() => { me.b.y = -st.depth; L.p = [0.1, -st.depth + 1.3, 0.4]; });
    const above = fnCam(() => ({ pos: [0.05, 3.3, 0.75], at: [0, -st.depth, 0.05], fov: 52, roll: Math.sin(g.time * 0.2) * 0.05 }));
    const aim = { x: 0, z: -0.2, tx: 0, tz: -0.2 };
    g.every(dt => { aim.x = damp(aim.x, aim.tx, 2, dt); aim.z = damp(aim.z, aim.tz, 2, dt); });
    const peer = (p, [x, z, ry]) => { p.place([x, z, ry], 'lean'); p.tilt = 0.45; aim.tx = x * 0.9; aim.tz = z * 0.9; };
    const below = fnCam(() => ({ pos: [-aim.x * 0.3, -st.depth + 0.35, -0.3 - aim.z * 0.3], at: [aim.x + Math.sin(g.time * 0.3) * 0.25, 2.4, aim.z + Math.cos(g.time * 0.23) * 0.2], fov: 80 - st.pulse * 10, roll: Math.sin(g.time * 0.4) * 0.06 }));
    black(g); g.cam(above); g.fade(0, 2.5);
    g.tween(5, u => { st.depth = 0.02 + u * 0.5; });
    yield g.say('sink', { cam: false });
    g.beat = 'sink';
    g.tween(6, u => { st.depth = lerp(st.depth, TD, u * u); });
    yield g.say('sink2', { cam: false });
    yield g.tween(1.5, u => { st.depth = lerp(st.depth, TD, u); });
    me.hide(); g.cam(below);
    sw.walk([1.05, -0.4], { direct: true, speed: 1.6 }); yield g.until(() => !sw.walker, 4);
    peer(sw, [1.05, -0.4, W]);
    yield g.say('taxiCall', { cam: false });
    sw.tilt = 0; sw.pose('idle'); sw.walk([2.4, 2.6], { direct: true, speed: 1.2 }); aim.tx = 0; aim.tz = -0.2;
    g.beat = 'endure';
    const ghosts = ['mum', 'spud', 'sheriff', 'sickboy'], spots = [[-1.05, -0.5, E], [0, -1.8, S], [1.05, 0.1, W], [0, 1.8, N]];
    let ghost = null;
    yield g.play('endure', {
      goal: 'Stay awake', verb: 'Hold on', meter: 'Consciousness', sec: 32, waves: 4, grade: 'haze', orbs: false, cam: below, quiet: true, soft: true, barks: 'hold', why: 'The dark took you',
      labels: ['Mum', 'Spud', 'The Sheriff', 'Sick Boy'],
      onWave: i => { ghost?.remove(); ghost = g.add('ghost', ghosts[i], spots[i], { anim: 'lean', fixed: true }); peer(ghost, spots[i]); g.over(`echo.${i}`, { now: true }); },
      onTick: (v, p) => { st.pulse = p; st.squeeze = (1 - v) * 0.35 + p * 0.12; eye.k = clamp((1 - v) * 0.7 + p * 0.25 - 0.1, 0, 0.85); },
    });
    ghost?.remove();
    g.cam(below); peer(sw, [1.05, -0.4, W]);
    yield g.tween(2, u => { eye.k = lerp(eye.k, 1, u); st.squeeze = u * 0.5; });
    g.fade(1, 0);
  },
});

// ------------------------------------------------------------ down the stairs and into a cab
// The trench travels with him: four red walls hung round the camera.
function carried(g, st) {
  g.gfx(kit => {
        const u = veil(kit, `vec2 p = abs(vUv - .5) * 2.0; vec2 q = vec2(p.x / (0.62 - uS), p.y / (0.95 - uS * 0.5)); float e = max(q.x, q.y);
      float n = fract(sin(dot(floor(vUv * vec2(400.0 * uA, 400.0)), vec2(12.9898, 78.233))) * 43758.5453);
      float depth = clamp((e - 1.0) * 1.4, 0.0, 1.0); float side = q.x > q.y ? 1.0 : 0.7;
      vec3 col = vec3(0.32, 0.02, 0.015) * side * (0.35 + depth * 0.9) * (0.75 + n * 0.5);
      c = vec4(col, smoothstep(0.98, 1.02, e) * uK);`, { uK: { value: 1 }, uS: { value: 0 } });
    return { update: () => { u.uK.value = st.k; u.uS.value = st.s + Math.sin(g.time * 1.5) * 0.01; }, dispose: () => scrap(kit) };
  });
}

const stair = scene({
  id: 'stair', title: 'Every step', place: 'The close', set: 'stair', look: 'dusk', inside: 'dim', ins: { bakeI: 1.0, lampI: 1.3, exp: 1.35 }, amb: 'flat', music: 'wistful', grade: { haze: 0.3, drain: 0.3 },
  me: ['renton_suit', 'top', 'lie', { free: true, eyes: true }], cast: { swanney: ['swanney', 'brink', 'idle'] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), st = { k: 0, s: 0 };
    carried(g, st);
    const slope = Math.atan2(3.6, 6.4);
    sw.place([-0.85, 3.6, -3.5, N]); me.place({ x: -0.85, y: 3.6, z: -4.9, ry: S });
    yield cover(g, 'drag.0', { '*': cam([0.8, 5.2, -3.4], [-0.9, 4.4, -4.4], 55) }, { 0: () => sw.pose('lean') });
    // bump down the flight, Swanney backing ahead
    let z = -3.0, step = 0; const hAt = q => clamp((3.4 - q) / 6.4, 0, 1) * 3.6;
    const go = { on: true };
    g.every(dt => {
      if (!go.on) return; z = Math.min(3.6, z + dt * 0.75);
      const n = Math.floor((z + 3) / 0.32); if (n !== step) { step = n; g.sfx('thud', 0.35, 0.8 + g.rand() * 0.2); }
      const bump = Math.abs(Math.sin((z + 3) / 0.32 * PI)) * 0.05;
      Object.assign(me.b, { x: -0.85, z, y: hAt(z) + 0.12 + bump, ry: S }); me.tilt = z < 3.2 ? slope : damp(me.tilt, 0, 5, dt);
      const sz = z + 1.35; Object.assign(sw.b, { x: -0.85, z: sz, y: hAt(sz) + 0.05, ry: N });
    });
    sw.pose('lean'); sw.overlay = 'hands';
    g.cam(fnCam(() => ({ pos: [0.15, hAt(z - 2.5) + 2.3, Math.max(-6, z - 2.6)], at: [-0.85, hAt(z) + 0.5, z + 0.8], fov: 58 })));
    yield 1.2; yield g.over('drag.1'); yield 1.5;
    g.beat = 'drag';
    st.k = 1; me.hide();
    g.cam(fnCam(() => ({ pos: [-0.85, hAt(z) + 0.45 + Math.abs(Math.sin((z + 3) / 0.32 * PI)) * 0.04, z - 0.4], at: [-0.85, hAt(z) + 1.3, z + 1.6], fov: 75, roll: Math.sin(g.time * 5) * 0.03 })));
    yield g.say('dragVo', { cam: false }); yield 1; go.on = false;
    yield out(g, 0.5);
  },
});

const street = scene({
  id: 'street', title: 'Taxi', place: 'Leith', set: 'close', look: 'dusk', lookMod: { exp: 1.8, sat: 0.85, wet: 0.6 }, amb: 'street', music: 'wistful', grade: { haze: 0.2, drain: 0.3 },
  me: ['renton_suit', 'close', 'lie', { eyes: true }], cast: { swanney: ['swanney', 'close', 'idle'], cabbie: ['man2', 'kerb', 'idle', { hidden: true }] },
  *run(g) {
    const me = g.me, sw = g.who('swanney'), close = g.pos('close'), kerb = g.pos('kerb'), cabAt = g.pos('taxi');
    // inward: from the close toward the road
    let ix = kerb.x - close.x, iz = kerb.z - close.z; const l = Math.hypot(ix, iz) || 1; ix /= l; iz /= l;
    const along = Math.atan2(ix, iz) + PI / 2, ax = Math.sin(along), az = Math.cos(along);
    const P = (i, a, y) => ({ x: kerb.x + ix * i + ax * a, z: kerb.z + iz * i + az * a, ...(y === undefined ? {} : { y }) });
    const V = (i, a, y) => { const p = P(i, a); return [p.x, g.w.height(p.x, p.z) + y, p.z]; };
    const st = { k: 0, s: 0 }; carried(g, st);
    const lie = P(-1.6, 0); me.place({ ...lie, ry: along + PI }); sw.place({ ...P(-1.2, 1.3), ry: Math.atan2(ix, iz) }, 'nervous');
    g.light(V(-1, 1, 3), '#ffb070', 0.8, 10);
    // the ambulance
    const amb = g.prop('s_ambulance', P(5, -70)); const blue = g.light(V(5, -70, 3), '#3050ff', 3, 22);
    const fl = g.every(() => { blue.p = [amb.x, amb.y + 3, amb.z]; blue.i = Math.sin(g.time * 18) > 0 ? 4 : 0.3; });
    g.sfx('siren', 0.8); drive(g, amb, [P(5, -70), P(5, 90)], 15, { gone: true });
    g.cam(fnCam(() => ({ pos: V(-2.3, 3.5, 1.3), at: [lerp(V(0, 0, 0)[0], amb.x, 0.6), 1.3, clamp(amb.z, kerb.z - 25, kerb.z + 25)], fov: 55, k: 4 })));
    g.beat = 'ambulance';
    yield 1.5; sw.pose('cower');
    yield g.say('ambulance.0', { cam: false });
    yield g.say('ambulance.1', { cam: false });
    fl.remove(); blue.remove(); sw.pose('idle');
    // the cab
    const stop = { x: cabAt.x, z: cabAt.z };
    const cab = g.prop('s_cab', [stop.x - ax * 60, stop.z - az * 60]); const head = g.light([cab.x, 1, cab.z], '#fff0d0', 1.2, 14);
    g.every(() => { head.p = [cab.x + ax * 3, cab.y + 1.2, cab.z + az * 3]; });
    const arrive = drive(g, cab, [[stop.x - ax * 45, stop.z - az * 45], [stop.x, stop.z]], 13, { stop: true });
    g.cam(cam(V(-1.2, 4.5, 0.5), V(1.5, -12, 1.3), 50));
    sw.walk(P(-0.2, -1.5), { direct: true, face: Math.atan2(ix - ax, iz - az) });
    yield g.say('hail', { cam: false, on: { 0: () => { sw.overlay = 'raise'; } } });
    g.sfx('engine', 0.6); yield g.any(arrive, 6); Object.assign(cab, { x: stop.x, z: stop.z, ry: along }); sw.overlay = null; g.sfx('brakes', 0.3);
    const door = { x: stop.x - ix * 1.4 - ax * 0.3, z: stop.z - iz * 1.4 - az * 0.3 };
    sw.place({ ...door, ry: Math.atan2(ix, iz) }, 'idle'); me.hide(); g.sfx('door');
    const cabbie = g.who('cabbie'); cabbie.place({ x: stop.x - ix * 0.3 + ax * 0.6, z: stop.z - iz * 0.3 + az * 0.6 }); // a voice from the front seat
    const side = cam([door.x - ix * 1.6 - ax * 4.5, 1.3, door.z - iz * 1.6 - az * 4.5], [stop.x - ix * 0.6, 1.2, stop.z], 45);
    yield cover(g, 'load', { '*': side }, { 2: () => { sw.act('throw', 0.8); g.sfx('cash', 0.6); } });
    g.sfx('slam'); g.sfx('engine');
    sw.walk(P(-2.5, 2), { direct: true });
    drive(g, cab, [[stop.x, stop.z], [stop.x + ax * 80, stop.z + az * 80]], 12, { from: 1 });
    g.cam(cam(V(-1, -4, 0.5), V(0.6, 20, 1.2), 45));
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
    passing(g, { speed: 12, sweep: 2.2 }); lids(g, eye);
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
    const taxi = g.prop('s_cab', [-22, 40]);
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
    g.grade({ haze: 0.5 }, 0); const lampL = g.light([0, 2.2, 10], '#d8f4ff', 0.8, 8); g.every(() => { lampL.p = [0, 2.2, me.z - 1]; });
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
