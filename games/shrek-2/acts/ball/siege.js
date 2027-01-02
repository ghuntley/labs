// Chapter 26: Storming the Castle.
import lines from './lines/siege.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, T, HERO, STEED, BRIDE, GROOM, DIVA, KING, npc, prop, say, line, scene, shot, push, glide, rel, chase, two, up, P, mix, lerp, clamp, damp, flatDist } from './lib/kit.js';
import { hazardField, strike, fend, climb, fill, wiggle } from './lib/games.js';
import { giant } from './lib/giant.js';
import { MOAT, CATAPULTS } from './stages/moat.js';

const FIRE = '#a070ff';
const bpm = () => K.tempo('powerballad');

// ---------------------------------------------------------------- the ball
function ball(g, o = {}) {
  const C = K.court(g, { show: o.show ?? 1, clock: o.clock ?? 20, playing: o.show !== 0, crowdMood: o.mood || 'idle' });
  const [k, q] = K.royals(g, { seated: true, king: o.king });
  const f = g.hero(BRIDE, o.f || [0.4, 0, 0, W], { control: o.control || 'none', cam: { dist: 5 } });
  const c = npc(g, GROOM, o.c || [-0.4, 0, 0, E]);
  const gm = o.gm === false ? null : npc(g, o.gmLook || DIVA, o.gm || 'stage', { held: { hand_r: 'wand' }, pose: o.show === 0 ? 'idle' : 'sing' });
  if (o.show !== 0) { C.set('mood', 'show'); g.emit('stage_lights', { pos: [0, 8, 24], size: [24, 8, 8] }); }
  return { C, k, q, f, c, gm };
}
const DANCECAM = (g, o = {}) => K.sway(g, [0, 0, 0], 6.5, 2.0, o.a ?? 0.6, { lookY: 0.35, spin: 0.12, fov: 48, ...o });

// ---------------------------------------------------------------- the walls
function walls(g, o = {}) {
  const cap = npc(g, 'guard', 'guard:captain', [-18.2, MOAT.wallH, -3.4, -0.75], { name: 'Captain', held: { hand_r: 'sword' } });
  const g2 = npc(g, 'guard2', 'guard', [3.2, MOAT.wallH, -5.6, S]);
  const crew = CATAPULTS.map((p, i) => npc(g, 'crew' + i, 'guard', [p[0] + Math.sign(p[0]) * 3, p[1], p[2] + 1, p[0] < 0 ? E : W], { pose: 'work' }));
  const cats = CATAPULTS.map((_, i) => g.prop('cat' + i));
  if (o.broken) { cats[0].show(false); crew[0].remove(); }
  // The rest of the garrison mans the stretches of wall between the engines.
  const watch = K.crowds([[-36.5, -28], [28, 36.5], [-46, -43.5], [43.5, 46]].map(([a, b]) => K.crowd(g, b - a > 5 ? 8 : 3, { kind: 'guards', area: [a, -6.5, b, -1.2], y: MOAT.wallH, mood: 'cheer', face: S, tense: true })));
  const W_ = { cap, g2, crew, cats, watch, i: 0 };
  W_.from = () => { const live = cats.filter(c => c.visible); const c = live[W_.i++ % live.length]; c.to({ state: 1 }, 0.25, 'out').then(() => c.to({ state: 0 }, 1)); g.sound('catapult', { pos: c.pos, vol: 0.6 }); return up(c.pos, 5); };
  return W_;
}
function rearguard(g, at) {
  const d = npc(g, STEED, at); const p = npc(g, 'puss', d.pos); p.ride(d, 'saddle');
  const G = K.gang(g, K.off(g, at, 0, 4), { spread: 1.6 });
  return { d, p, G, all: [d, ...G.all] };
}
function bridge(g, v) {
  g.prop('bridge').state = v;
  const down = v > 0.95; g.world.enable('deck', down); g.world.enable('leaf', !down); g.world.enable('bank', !down);
}
// A point on the outer face of the drawbridge leaf, `d` metres from the hinge.
function onLeaf(v, x, d, out = 0) { const t = (1 - v) * Math.PI / 2, o = 0.9 + out; return [x, d * Math.sin(t) - o * Math.cos(t), d * Math.cos(t) + o * Math.sin(t)]; }
const lowerBridge = (g, v, dur) => { const b = g.prop('bridge'), a = b.state; g.sound('drawbridge'); return g.tween(dur, u => bridge(g, lerp(a, v, u)), 'in'); };
// March Mongo up the field under fire.
async function advance(g, M, Wl, to, text, o = {}) {
  const lives = T.giantLives[g.difficulty];
  const F = hazardField(g, { kind: 'fireball', color: FIRE, r: T.barrageRadiusM, warn: T.barrageWarnSec, gap: o.gap || T.barrageGapSec, extra: o.extra ?? 1, scale: 4, from: Wl.from, fx: 'explosion',
    onHit: n => { M.a.play('hit', { dur: 0.5 }); g.fx('crumbs', { pos: M.a.chest, scale: 6 }); if (lives < 20) { g.counter('Gingerbread', Math.max(0, lives - n), lives); if (n >= lives) g.fail('Mongo was blasted to crumbs! Keep moving out of the marked circles.'); } } });
  if (lives < 20) g.counter('Gingerbread', lives, lives);
  g.hint('Keep moving. Step out of the glowing circles before the fire lands.', 5);
  await g.reach(to, { text, r: 6, dy: 5 });
  F.end(); g.counter(null);
}
const fireball = (g, from, to, dur = 1.6, h = 14) => {
  const b = prop(g, 'fb' + Math.floor(g.rand() * 1e6), 'fireball', from, { data: { color: FIRE } }); const tr = g.emit('magic_trail', { pos: from, color: FIRE, scale: 4 });
  const st = g.every(() => tr.set({ pos: b.pos })); g.sound('fire_whoosh', { pos: from });
  return g.arc(b, to, dur, { height: h }).then(() => { st(); tr.stop(); b.remove(); });
};

export default {
  id: 'siege', lines, stages: ['bal-court', 'bal-moat', 'palace-front', 'palace-hall'],
  cast: [BRIDE, GROOM, KING, K.QUEEN, 'godmother', DIVA, 'herald:announcer', 'townsman:musician', 'townsman:gala', 'townswoman:gala', HERO, STEED, 'puss', 'mongo', 'mongo:foam', 'mongo:armless', 'guard', 'guard:captain', 'guard:visor', ...K.GANG_REFS],
  moves: ['dance_ball', 'dance_slow', 'sing', 'dip_kiss', 'pull', 'climb', 'zipline', 'plead'], fx: ['fireball', 'explosion', 'milk_splash', 'foam_burst', 'milk_pour', 'stage_lights', 'crumbs'],
  scenes: [
    { id: 'present', title: 'Presenting the Happy Couple', film: [4251, 4276], stage: 'bal-court', async run(g) {
      const { C, k, q, f, c } = ball(g, { show: 0, clock: 30, f: [0.6, 3.2, -36, S], c: [-1.2, 3.2, -27.5, 2.6], gm: 'wings', gmLook: 'godmother' });
      K.stand(k, [-0.4, 3.2, -36.3, S]); c.place([-2.5, 3.2, -27, 2.4]);
      const her = npc(g, 'announcer', 'herald:announcer', 'herald');
      g.music('fanfare', { level: 0.6 }); g.setControl('free'); g.abilities('stroll');
      k.follow(f, { gap: 1, side: 1, speed: 2.5 });
      const B = K.banter(g); B('present2');
      await g.reach([0.5, 3.2, -28], { text: 'Step out to face the ball', r: 1.5 });
      await B.done(3); k.leader = null;
      await g.cinema(async () => {
        f.place([0.6, 3.2, -27.5, S]); k.place([1.8, 3.2, -28, S]); c.place([-0.6, 3.2, -27.3, S]);
        shot(g, [0, 4.5, -18], [0, 4.8, -28], { fov: 45 });
        await say(g, 'present.1', { move: 'present' });
        C.crowd.mood('applaud'); g.sound('applause'); g.sound('crowd_cheer', { vol: 0.6 });
        f.walk([0.6, 0, -15], { speed: 1.3 }); c.walk([-0.6, 0, -15], { speed: 1.3 }); c.play('wave');
        await glide(g, [0, 7, -31], [0, 6, -27], [0, 2, 0], [0, 3, 20], 3.5, { fov: 60 });
        k.place('king');
      });
      // Down the stairs at his side.
      c.follow(f, { gap: 1.2, side: 1.2, speed: 3 });
      const guest = npc(g, 'guest', 'townswoman:gala', [6, 0, -13, -1.2]);
      K.coins(g, [[0, 0, -22], [0, 0, -12]], 5);
      await g.reach([0, 0, -15], { text: 'Descend to the dance floor', r: 2.5 });
      c.leader = null; c.halt();
      await g.cinema(async () => {
        f.place([0.6, 0, -15.5, S]); c.place([-0.6, 0, -15.5, S]); C.crowd.mood('idle'); g.music('awkward', { level: 0.4 });
        c.play('wave');
        const A = { fiona: ['close', 'medium'], charming: ['close', 'ots'] };
        shot(g, [0, 1.7, -11.5], [0, 1.5, -15.5], { fov: 40 }); await say(g, 'present.2', { to: c });
        await scene(g, ['present.3', () => { c.turn(f); f.turn(c); g.fx('sparkle', { pos: c.at(0, 1.68, 0.15), color: '#ff80a0', scale: 0.4 }); }, 'present.4', 'present.5'], A);
      }, { keepCamera: true });
      await g.choose([{ text: 'Storm off' }, { text: 'Storm off in disgust' }], { prompt: 'Strawberry shimmer?' });
      await g.cinema(async () => { await line(g, 'present.6', 'close', { from: c }); });
      g.abilities('walk'); K.back(g, { yaw: N });
      const offS = K.secret(g, guest, 'Listen to the gossip', 'Spoon reflections', async () => { await say(g, 'xguest.1', { actor: guest }); });
      B('present.7'); c.walk([0, 0, -17]);
      await g.reach([0, 1.6, -22], { text: 'Leave this farce', r: 2 });
      offS(); await B.done(2);
    } },

    { id: 'song', title: 'This One\'s for the Newlyweds', film: [4276, 4340], stage: 'bal-court', async run(g) {
      const { C, f, c, gm } = ball(g, { show: 0, clock: 28, f: [0, 1.6, -22, N], c: [0, 0, -15, N], gm: [-10, 1.4, 21.5, E], gmLook: 'godmother' });
      g.music('none');
      await g.cinema(async () => {
        g.cam.frame(c, 'medium'); c.turn(gm, true); await c.play('shrug');
        gm.walk([-6.5, 1.4, 21.5]); shot(g, [-4, 3, 18], [-8, 2.6, 22.5], { fov: 45 }); await g.wait(0.8);
        await say(g, 'song.1', { move: 'flick' }); g.sound('click');
        gm.place('stage'); await g.transform(gm, DIVA, { dur: 1.6, color: '#ff3050' });
        C.set('mood', 'show'); g.tween(1.5, u => C.set('show', u * 0.5));
        shot(g, [1.5, 2.6, 15], gm, { fov: 42 }); await say(g, 'song.2', { move: 'present' });
        C.set('spot', [0, 0, -14]); g.emit('spotlight', { pos: [0, 0, -14], size: 3 }); g.sound('click');
        f.turn(S); c.place([0, 0, -14.5, N]);
        shot(g, [1.5, 3.6, -24], c, { fov: 40 }); c.play('bow'); await say(g, 'song.3');
      });
      g.setControl('free'); g.abilities('stroll'); K.back(g, { yaw: S });
      g.music('powerballad', { level: 0.3 }); gm.idle('sing'); C.play(true);
      const B = K.banter(g); B('song.5');
      await g.reach([0, 0, -16], { text: 'Every eye is on you. Go down to him.', r: 1.6 });
      await B.done(6);
      C.crowd.mood('cheer'); await say(g, 'song.4');
      g.setControl('none'); K.face(f, c); two(g, f, c);
      await K.press(g, 'Reluctantly take his hand');
      await K.dip(g, () => { C.set('spot', [0, 0, 0]); C.crowd.mood('idle'); });
      const Wz = K.waltz(g, f, c, [0, 0, 0], { pose: 'dance_slow', spin: 0.35 }); K.couples(g, 4);
      DANCECAM(g, { blend: 0 });
      await g.challenge('rhythm', { bpm: bpm(), every: 4, beats: 8, lanes: ['act'], labels: { act: 'Step' }, text: 'Endure the slow dance', window: 1.3,
        onBeat: (i, hit) => { if (hit) { Wz.spin = 0.6; C.pulse(); } else { Wz.spin = 0.1; f.emote('disgust'); } if (i === 1) B('dance.1', 'dance.2'); } });
      await B.done(6);
      await g.cinema(async () => {
        gm.mode = 'fixed'; gm.place([-8.1, 2.48, 24.2, N]); gm.idle('lie');
        await glide(g, [-8, 6, 23.4], [-8, 4.8, 23.3], [-8.1, 2.5, 23.6], [-8.1, 2.5, 23.6], 1.5, { fov: 45 });
        gm.idle('sing'); gm.place([-8.1, 2.48, 23.6, N]);
        shot(g, [-7, 3.6, 20], gm, { fov: 40 }); g.intensity(1); await say(g, 'dance.3', { move: 'point' });
        g.tween(0.8, u => C.set('show', 0.5 + u * 0.5)); g.emit('stage_lights', { pos: [0, 8, 24], size: [24, 8, 8] }); C.crowd.mood('dance');
        await glide(g, [0, 3, 4], [0, 6, -4], [0, 5, 24], [0, 6, 24], 2, { fov: 60 });
      });
    } },

    { id: 'walls', title: 'Not the Gumdrop!', film: [4340, 4376], stage: 'bal-moat', async run(g) {
      g.music('siege', { level: 0.9 }); bridge(g, 0);
      const Wl = walls(g), M = giant(g, 'start', { control: 'none' }), R = rearguard(g, [-14, 0, 185, N]);
      await g.cinema(async () => {
        M.face(); await say(g, 'walls.1', { move: 'point' });
        await glide(g, [20, 6, 150], [10, 30, 120], [0, 15, 0], [0, 18, 0], 2.2, { fov: 50 });
        g.cam.shot({ ...K.onto(Wl.cap, [-19.9, -0.9], 42, 0.12, -0.2), light: 'fire' }); await say(g, 'walls.2', { move: 'point' });
      });
      g.setControl('free');
      const follow = g.every(() => { const z = M.a.pos[2] + 22; R.all.forEach((a, i) => { if (a.pos[2] > z + 6 && !a.trip) a.go([-16 + (i % 4) * 2 - (i ? 0 : -3), 0, z + Math.floor(i / 4) * 2.5], { speed: 12, direct: true }); }); });
      const B = K.banter(g); B('walls2.1');
      K.coins(g, [[0, 0, 160], [-12, 0, 140], [10, 0, 120]], 4, { kind: 'gumdrop', lift: 5 });
      await advance(g, M, Wl, [0, 0, 100], 'March on the castle through the barrage');
      follow(); R.all.forEach(a => a.halt());
      await g.cinema(async () => {
        M.face(); say(g, 'walls.3');
        const hitAt = M.a.at(0, 11, 3);
        shot(g, M.a.at(14, 14, 26), M.a.at(0, 14, 0), { fov: 55 });
        const fb = fireball(g, Wl.from(), hitAt, 2.6, 10);
        await g.until(() => !g.line, 2); say(g, 'walls.4'); await fb;
        K.boom(g, hitAt, { scale: 5, color: FIRE, shake: 1 }); g.flash(0.5, [0.7, 0.6, 1]);
        M.a.play('stagger', { dur: 1.2 }); K.slide(g, M.a, M.a.at(0, 0, -6), 1, { face: false });
      }, { keepCamera: true });
      g.setControl('none');
      const drop = prop(g, 'drop', 'gumdrop', M.a.at(0, 11, 3.5)); const burn = g.emit('fire', { pos: drop.pos, color: FIRE, scale: 3 });
      const tr = g.every(() => burn.set({ pos: up(drop.pos, 1.5) }));
      await g.cinema(async () => {
        M.face(M.gi); const l = say(g, 'walls.5'); await g.wait(1);
        shot(g, M.a.at(16, 4, 22), M.a.at(0, 6, 6), { fov: 55 });
        await g.arc(drop, M.a.at(0, 0, 9), 1.1, { height: 2 }); g.sound('thud'); g.shake(0.4); await l;
        M.a.emote('rage'); shot(g, M.a.at(4, 17, 16), M.a.eye, { fov: 45 }); await g.wait(0.6);
      }, { keepCamera: true });
      await fill(g, { text: 'Hold {act} to unleash Mongo\'s fury', label: 'Roar', bar: 'Gumdrop rage', color: '#ff5a3a', rate: 0.8, sound: 'riser' });
      M.a.play('roar'); g.sound('roar_giant'); g.fx('roar', { actor: M.a, scale: 10, radius: 40 }); g.shake(1); await K.beat(g, 1.4);
      B('walls2.2');
      M.a.turn(N, true); shot(g, [Math.min(40, M.a.pos[0] + 30), 20, M.a.pos[2] + 44], [M.a.pos[0] - 6, 8, M.a.pos[2] - 16], { fov: 60 });
      await strike(g, { text: 'Kick the gumdrop back! Press {act} in the zone', label: 'Kick!', bar: 'Aim for the catapult', strict: true, color: '#b070ff' });
      await g.cinema(async () => {
        B.stop(); M.a.play('kick', { dur: 0.9 }); await g.wait(0.35); g.sound('kick_heavy'); g.sound('whoosh_heavy'); g.hitstop(0.08);
        const tgt = up(CATAPULTS[0], 2);
        g.cam.drive(cam => { cam.pos = [drop.pos[0] + 6, drop.pos[1] + 4, drop.pos[2] + 16]; cam.look = [...drop.pos]; cam.fov = 60; });
        const fl = g.arc(drop, tgt, 2.2, { height: 22 });
        await g.wait(1); Wl.g2.place([-26.5, 20, -3, 0.6]); Wl.cap.place([-27.5, 20, -6.5, 1]); shot(g, [-30, 22.6, -1.2], [-23, 21.8, -5], { fov: 55 });
        say(g, 'walls.6'); Wl.crew[0].run([-29, 20, -8.5]); Wl.watch.mood('panic'); await fl;
        tr(); burn.stop(); drop.remove(); Wl.cats[0].show(false);
        K.boom(g, tgt, { scale: 6, color: FIRE, sound: 'explosion_big', shake: 1 }); g.fx('splinters', { pos: tgt, scale: 6 }); g.flash(0.5, [0.7, 0.5, 1]);
        await g.wait(1.2);
        R.d.place(M.a.at(-14, 0, -8)); R.d.turn(N, true); rel(g, R.d, 3, 1.8, 4); R.d.play('rear'); await say(g, 'walls.7');
      });
    } },

    { id: 'toes', title: 'Watch the Feet', film: [4376, 4384], stage: 'bal-court', async run(g) {
      const { C, k, q, f, c } = ball(g, { clock: 22, mood: 'idle' });
      g.music('powerballad', { level: 0.8 });
      const Wz = K.waltz(g, f, c, [0, 0, 0], { spin: 0.9, r: 1.5 }); K.couples(g, 4);
      DANCECAM(g, { blend: 0, a: 2 });
      const B = K.banter(g); B('dance2.2');
      await g.challenge('rhythm', { bpm: bpm(), every: 2, beats: 14, lanes: ['act', 'jump'], labels: { act: 'Step', jump: 'Stomp' }, text: 'Dance, and tread on his toes', moves: ['twirl', 'stomp'], actor: f,
        onBeat: (i, hit, g) => { const nt = g.ui.game?.notes[i]; if (!hit) return; C.pulse(); if (nt?.lane === 1) { c.play('hit', { dur: 0.4 }); g.fx('bonk', { pos: up(c.pos, 0.2), scale: 0.6 }); g.sound('bonk', { vol: 0.5 }); if (!Wz.ow) { Wz.ow = 1; B('dance2.3', 'dance2.4'); } } } });
      await B.done(5);
      await g.cinema(async () => { shot(g, [-13, 2, -4.5], [-19, 1.5, -4.5], { fov: 42 }); k.play('facepalm'); q.lookAt(k); q.emote('confused'); g.sound('breath', { vol: 0.5 }); await g.wait(2.2); });
    } },

    { id: 'milk', title: 'Hold the Froth', film: [4384, 4416], stage: 'bal-moat', async run(g) {
      g.music('siege', { level: 1 }); bridge(g, 0);
      const Wl = walls(g, { broken: true }), M = giant(g, [0, 0, 100, N]), R = rearguard(g, 'wait');
      const B = K.banter(g); B('advance.1');
      g.after(5, () => B('advance.2'));
      await advance(g, M, Wl, [0, 0, 26], 'Push on to the drawbridge', { gap: 1.1, extra: 2 });
      await B.done(2); B.stop();
      await g.cinema(async () => { M.a.place([0, 0, 24, N]); M.face(); await say(g, 'advance.3', { move: 'present' }); });
      // Wade in and haul.
      g.setControl('none'); M.stop();
      await K.slide(g, M.a, [0, -4, 9], 1.5); g.fx('splash', { pos: [0, -5, 9], scale: 8 }); g.sound('splash_big');
      M.a.idle('pull'); shot(g, [26, 14, 34], [0, 10, 4], { fov: 55, blend: 0.6 }); B('advance2.1');
      await g.challenge('tug', { text: 'Haul down the drawbridge!', label: 'Heave', start: 0.2, pull: 0.08, update: v => { g.prop('bridge').state = v * 0.3; M.a.pitch = -v * 0.12; } });
      const vat = g.prop('vat');
      await g.cinema(async () => {
        B.stop(); Wl.cap.place([-3.4, 20, -5.2, 2.3]); shot(g, [-1.6, 21.9, -8.6], [-2.6, 21.7, -4.4], { fov: 50, light: 'fire' }); await say(g, 'advance.4', { move: 'point' });
        vat.to({ state: 1 }, 0.8);
      }, { keepCamera: true });
      M.face();
      const r = await g.timing({ action: 'dodge', label: 'Duck!', window: 1.6, slow: 0.35, retry: false });
      await g.cinema(async () => {
        say(g, 'advance.5'); M.s.play('duck', { dur: 1 }); M.gi.play('duck', { dur: 1 });
        const pour = g.emit('milk_pour', { pos: [0, 21, 1], to: M.a.at(0, 20, 0), size: 5, scale: 5 }); const fall = prop(g, 'fall', 'milkfall', [0, 12, 8.5], { size: [5, 13.5, 5], rot: [-0.72, 0, 0] });
        g.sound('splash_big'); g.sound('wave');
        shot(g, [24, 16, 30], [0, 14, 6], { fov: 55 });
        await g.wait(1.2); say(g, 'advance.6');
        g.fx('milk_splash', { pos: M.a.eye, scale: 8 }); g.fx('foam_burst', { pos: M.a.eye, scale: 8 }); g.flash(r === 'miss' ? 0.9 : 0.5);
        M.a.wear('foam'); M.a.pitch = 0; bridge(g, 0); await g.wait(1.2); pour.stop(); fall.remove(); vat.to({ state: 0 }, 1);
        M.a.idle('idle'); await g.until(() => !g.line, 2);
        shot(g, [20, 17, 20], [0, 13, 9], { fov: 50 }); M.a.play('shake_off'); await say(g, 'advance2.2');
        Wl.g2.place([3.0, 20, -5.4, -2.2]); g.cam.shot({ ...K.onto(Wl.g2, [1.3, -7.4], 42, 0.12), light: 'fire' }); await say(g, 'advance.7', { move: 'tantrum' });
      });
    } },

    { id: 'rose', title: 'A Rose Between Them', film: [4416, 4425], stage: 'bal-court', async run(g) {
      const { C, f, c, gm } = ball(g, { clock: 16 });
      g.music('powerballad', { level: 0.9 });
      const Wz = K.waltz(g, f, c, [0, 0, 0], { spin: 0.5, gap: 1 }); K.couples(g, 4);
      c.hold('rose', 'mouth');
      await g.cinema(async () => { shot(g, [3, 2, 14], gm, { fov: 45 }); gm.play('kick_high'); await g.wait(1); two(g, f, c, { dist: 3.5 }); await say(g, 'rose2.1'); });
      K.sway(g, [0, 0, 0], 5.5, 1.8, 1, { lookY: 0.9, spin: 0.15 });
      const B = K.banter(g);
      await fend(g, { n: 6, text: 'Fend him off! {act} blocks a kiss, {dodge} ducks a dip', label: 'Block', label2: 'Duck', where: () => up(mix(f.pos, c.pos, 0.5), 2.4),
        onLean: (kind, i) => { c.emote('kiss'); if (i === 0) B('dance2.1'); },
        update: u => { Wz.gap = 1 - u * 0.55; },
        onBlock: (kind, i) => { f.play(kind ? 'duck' : 'shove', { dur: 0.5 }); c.play('recoil', { dur: 0.5 }); c.emote('surprise'); g.fx('petals', { pos: c.eye, scale: 0.6 }); C.pulse(); },
        onFail: () => { f.play('recoil', { dur: 0.5 }); f.emote('disgust'); } });
      Wz.gap = 0.8;
      B.stop();
      await g.cinema(async () => { Wz.on = false; c.hold(null, 'mouth'); c.play('dip_kiss', { dur: 2 }); two(g, f, c, { dist: 3.2 }); await g.wait(1); });
    } },

    { id: 'fall', title: 'Over the Top', film: [4425, 4449], stage: 'bal-moat', async run(g) {
      g.music('siege', { level: 1 }); bridge(g, 0.3);
      const Wl = walls(g, { broken: true }), M = giant(g, [0, -4, 9, N], { npc: true, look: 'foam' }), R = rearguard(g, 'wait');
      M.stop(); M.a.mode = 'fixed'; M.a.idle('pull');
      const s = M.s, gi = M.gi; g.possess(s, { control: 'none' });
      // Once more on the chains, from Shrek's perch.
      shot(g, [22, 18, 30], [0, 12, 4], { fov: 55 });
      const B = K.banter(g); B('fall.1');
      await g.challenge('tug', { text: 'One more heave on the drawbridge!', label: 'Heave', start: 0.3, pull: 0.1, update: v => { g.prop('bridge').state = 0.2 + v * 0.25; } });
      const arms = [-1, 1].map(sd => prop(g, 'arm' + sd, 'arm', [sd * 4, 12, 6], { visible: false, scale: 0.7 }));
      await g.cinema(async () => {
        B.stop(); const vat = g.prop('vat'); vat.to({ state: 1 }, 0.6);
        const pour = g.emit('milk_pour', { pos: [0, 21, 1], size: 5, scale: 5 }); g.sound('splash_big');
        shot(g, [28, 14, 36], [0, 10, 8], { fov: 58 }); await g.wait(0.8);
        g.sound('wood_break'); g.sound('crumble'); g.fx('crumbs', { pos: M.a.at(0, 16, 3), scale: 10 }); g.shake(0.7);
        // Top of the half-open leaf. The torn arms stay clamped to its edge.
        bridge(g, 0.3); const lip = onLeaf(0.3, 1.5, 15.5, -0.4);
        s.dismount(lip); s.mode = 'fixed'; s.pos = M.a.at(3.7, 15.3, 1);
        M.a.wear('armless'); arms.forEach((a, i) => { a.set({ visible: true, pos: onLeaf(0.3, i ? 3.8 : -3.2, 12.6, -0.1), rot: [-(0.7 * Math.PI) / 2, 0, 0] }); });
        say(g, 'fall2.1'); K.hop(g, s, lip, { dur: 0.9, height: 2, stay: true });
        g.tween(3, u => { M.a.yaw = lerp(N, Math.PI * 1.5, Math.min(1, u * 2)); M.a.pitch = -u * 1.4; M.a.pos = [u * 8, lerp(-4, -8, u), lerp(9, 8, u)]; }, 'in');
        pour.stop(); vat.to({ state: 0 }, 1);
        await g.wait(0.8); say(g, 'fall.2'); await g.wait(2.2);
        g.fx('splash', { pos: [20, -5, 8], scale: 10 }); g.sound('splash_big'); g.shake(0.6); await g.wait(0.8);
      }, { keepCamera: true });
      // Climb the leaf while the guards pour.
      s.mode = 'fixed'; s.idle('climb'); arms.forEach(a => a.show(false)); bridge(g, 0.12);
      const where = (x, y) => onLeaf(0.12, x, 4 + y, 0.35);
      s.place([...where(0, 0), N]);
      g.cam.drive((cam, dt) => { const want = [s.pos[0] * 0.6, s.pos[1] + 1.5, s.pos[2] + 9]; cam.pos = dt ? K.damp3(cam.pos, want, 6, dt) : want; cam.look = [s.pos[0] * 0.6, s.pos[1] + 2, s.pos[2]]; cam.fov = 58; });
      B('fall2.2', 'fall.3');
      await climb(g, { height: 11, width: 3.8, speed: 0.7, where, bar: 'Up the drawbridge', text: 'Climb with {move} or hold {act}. Dodge the scalding milk!',
        place: (x, y, mv) => { s.pos = where(x, y); s.yaw = N; s.speed = mv ? 2 : 0; },
        onSpill: sp => { sp.e = g.emit('milk_pour', { pos: onLeaf(0.12, sp.x, 17, 0.6), size: 2 }); g.fx('milk_splash', { pos: where(sp.x, s.pos[1] - 4), scale: 2 }); },
        onEnd: sp => sp.e?.stop(), onHit: () => { s.play('hit'); s.effect('wet', 1); } });
      await g.cinema(async () => { s.idle('idle'); await K.hop(g, s, [2, 13.5, -2], { dur: 0.7, height: 1.5, stay: true }); });
    } },

    { id: 'dip', title: 'Saved by a Rose', film: [4449, 4460], stage: 'bal-court', async run(g) {
      const { f, c } = ball(g, { clock: 12, f: [0.35, 0, 0, W], c: [-0.35, 0, 0, E] });
      g.music('powerballad', { level: 0.7 }); K.couples(g, 4);
      const rose = prop(g, 'rose', 'rose', [0.6, 0, 0.8]);
      await g.cinema(async () => {
        shot(g, [1.2, 0.3, 1.6], [0.5, 0.1, 0.6], { fov: 40 }); await g.wait(0.8);
        await glide(g, [6, 12, 6], [3, 9, 3], [0, 0, 0], [0, 0, 0], 1.6, { fov: 50 });
        c.play('dip_kiss', { dur: 3, hold: true }); two(g, f, c, { dist: 3 }); await g.wait(0.8);
      }, { keepCamera: true });
      await g.timing({ label: 'Grab the rose!', window: 1.8, slow: 0.3 });
      await g.cinema(async () => {
        rose.remove(); f.hold('rose', 'mouth'); g.sound('munch', { vol: 0.5 }); c.stopMove(); c.play('recoil'); c.emote('shock');
        c.place([-0.8, 0, 0, E]); g.cam.frame(f, 'close', { from: c }); await say(g, 'rose.1'); g.cam.frame(c, 'close', { from: f }); g.sound('sting_comic'); await g.wait(1.2);
      });
    } },

    { id: 'bridge', title: 'Be Nice', film: [4460, 4478], stage: 'bal-moat', async run(g) {
      g.music('siege', { level: 0.9 }); bridge(g, 0.15);
      const s = g.hero(HERO, [2.6, 12.6, -11.2, 0.6], { mode: 'fixed', control: 'none', cam: { dist: 5 } }); s.mode = 'fixed'; s.idle('hang');
      const crew = [0, 1, 2].map(i => npc(g, 'hauler' + i, 'guard', [6 + i * 1.2, 0, -19 - i * 1.3, 0.4], { pose: 'pull' }));
      K.rope(g, 'chain', [2.4, 15.5, -10.6], [7.6, 1.2, -20.2], { width: 0.07, color: '#555', chain: true });
      await g.cinema(async () => { shot(g, [7, 12, -19], s, { fov: 50 }); await say(g, 'fall2.3'); });
      await g.timing({ action: 'jump', label: 'Swing down the chain!', window: 1.8 });
      s.idle('zipline'); g.sound('chain');
      await K.slide(g, s, [7, 0.5, -19], 1.1, { ease: 'in', anim: false });
      s.mode = 'ground'; s.pos[1] = 0; s.idle('idle'); s.grounded = true;
      crew.forEach((a, i) => { K.bonk(g, a, { sound: 'impact_metal' }); a.play('launched'); g.arc(a, [8 + i * 3, 0, -26 - i * 2], 0.7, { height: 1.5 }); });
      g.sound('crash'); await K.beat(g, 0.8);
      g.setControl('free'); g.abilities('auto'); K.back(g, { yaw: S });
      await K.brawl(g, { text: 'Clear the gatehouse!', foes: [{ type: 'guard', at: [[-8, 0, -28], [-4, 0, -32], [12, 0, -30]], n: 3 }, { type: 'guard_heavy', at: [0, 0, -34] }], restore: true });
      await g.use('winch', 'Grab the winch', { text: 'Get to the winch', r: 2.5 });
      s.place('winch'); g.setControl('none'); shot(g, [3.5, 3.2, -23], [9, 0.6, -17], { fov: 50, blend: 0.5 });
      const wheel = g.prop('winchwheel');
      await g.challenge('crank', { turns: 5, text: 'Lower the drawbridge!', label: 'Crank', pose: 'push', sound: 'chain', update: (p, a) => { wheel.state = a; bridge(g, 0.15 + p * 0.85); } });
      bridge(g, 1); g.sound('crash'); g.shake(0.5);
      const R = rearguard(g, [-6, 0, 26, N]);
      // Mongo floats on his back in the moat, head toward the bridge.
      const M = npc(g, 'mongo:armless', [31, -5.8, 9, E], { mode: 'fixed' }); M.pitch = -Math.PI / 2;
      const face = [14.2, -4.05, 10.2], gi = npc(g, 'gingy', [...face, 2.4], { mode: 'fixed', face: 'cry', size: 4 });
      await g.cinema(async () => {
        s.place([0, 0, 2, S]); g.sound('whistle'); shot(g, [3, 2, 8], s, { fov: 45 }); await say(g, 'gate.1', { move: 'beckon' });
        R.all.forEach((a, i) => { a.play('cheer'); a.go([(i % 3 - 1) * 2, 0, -14 - i], { speed: 9 }); });
        shot(g, [-8, 5, 30], [0, 2, 8], { fov: 55 }); g.sound('crowd_cheer', { vol: 0.5 }); await g.wait(1.8);
        g.music('sorrow', { level: 0.6 });
        shot(g, [18.5, -0.6, 13.5], [13, -3.4, 9.6], { fov: 50 });
        K.slide(g, M, up(M.pos, -0.3), 6, { anim: false, face: false }); const sink = g.every(dt => { gi.pos[1] -= dt * 0.05; });
        await say(g, 'gate.2'); await g.wait(0.6); sink();
      }, { keepCamera: true });
      // Puss fishes Gingy out.
      R.p.dismount([4, 0, 12]); R.p.turn(gi, true); R.p.hold('rapier');
      const pin = R.G.pinocchio; R.all.forEach(a => a.halt()); pin.place([3, 0, 13, E]); R.d.place([0, 0, 10, N]);
      shot(g, [0, 3, 18], mix(R.p.pos, gi.pos, 0.5), { fov: 55 });
      await g.timing({ label: 'Scoop up Gingy!', window: 2 });
      await g.cinema(async () => {
        R.p.play('slash'); g.sound('sword_swing'); await K.hop(g, gi, pin.at(0, 0.6, 0.3), { dur: 0.8, height: 2.5, stay: true });
        gi.resize(1); gi.ride(pin, 'carry', { pose: 'struggle' }); pin.idle('carry_person');
        g.cam.frame(pin, 'medium', { from: R.p }); await say(g, 'gate.3');
        g.emit('bubbles', { pos: [14, -5, 9], size: 4 }); await g.wait(0.5);
      });
    } },

    { id: 'leap', title: 'Over the Guard', film: [4478, 4490], stage: 'palace-front', variant: 'night', async run(g) {
      g.music('siege', { level: 1 });
      const d = npc(g, STEED, [-12, 0, 62, 2.9]);
      const s = g.hero(HERO, d.pos, { kit: 'rider' }), p = npc(g, 'puss', d.pos); s.ride(d, 'saddle'); p.ride(d, 'saddle2');
      const line5 = Array.from({ length: 6 }, (_, i) => npc(g, i ? 'gd' + i : 'guard', 'guard:visor', [(i - 2.5) * 1.3, 0, -12, S], { held: { hand_r: 'halberd' }, pose: 'fight_idle' }));
      const B = K.banter(g);
      await g.challenge('ride', { path: [[-8, 0, 40], [0, 0, 22], [0, 0, -2]], mount: d, speed: 14, width: 3, text: 'Ride for the palace doors!', coins: 14, obstacles: [{ at: 0.45, x: 1.5, look: 'barrel' }, { at: 0.7, kind: 'hurdle', look: 'fence' }],
        onPoint: i => { if (i === 1) B('door2.1'); } });
      g.setControl('none'); B.stop();
      await g.cinema(async () => { d.place([0, 0, -3, N]); shot(g, [3.5, 2.8, 3], [0, 1.5, -10], { fov: 48 }); d.go([0, 0, -6], { speed: 8 }); await say(g, 'door.1'); }, { keepCamera: true });
      await g.timing({ action: 'jump', label: 'Leap over the guards!', window: 1.6, slow: 0.3 });
      await g.cinema(async () => {
        shot(g, [12, 3, -12], [0, 3, -13], { fov: 55 }); g.slowmo(0.5, 0.8);
        d.play('leap', { dur: 1.2 }); g.sound('whoosh_heavy'); line5.forEach(a => a.play('duck', { dur: 1 }));
        await g.arc(d, [0, 2.2, -24], 1.2, { height: 4.5, land: true }); g.sound('land_hard');
        line5.forEach(a => a.run([a.pos[0] * 0.6, 3, -28]));
        await d.go([0, 3, -31], { speed: 12, timeout: 2 }); await g.fadeOut(0.25);
      });
    } },

    { id: 'debt', title: 'A Debt Repaid', film: [4490, 4523], stage: 'palace-hall', variant: 'night', async run(g) {
      g.prop('front_doors').set({ state: 1 }); g.music('heroic', { level: 0.6 });
      const d = npc(g, STEED, [14, 0, 4, E]), s = g.hero(HERO, d.pos, { kit: 'rider', control: 'none' }), p = npc(g, 'puss', d.pos);
      s.ride(d, 'saddle'); p.ride(d, 'saddle2');
      const pack = Array.from({ length: 6 }, (_, i) => npc(g, 'pk' + i, i % 2 ? 'guard' : 'guard:visor', [-4 + (i % 3) * 1.5, 0, 3 + Math.floor(i / 3) * 2, E], { held: { hand_r: 'sword' } }));
      await g.cinema(async () => {
        d.go([30, 0, 4], { speed: 10 }); chase(g, d, 1.5, 2, 6); await g.wait(0.8);
        await K.hop(g, p, [24, 0, 4], { dur: 0.7, height: 1.2 });
        await d.go([32, 0, 4], { speed: 8, timeout: 2 }); d.turn(W);
        shot(g, [27, 1.8, 5.5], s, { fov: 42 }); await say(g, 'door.2');
        p.turn(d, true); await line(g, 'door.3', 'low', { from: d });
        d.go([51, 0, 4], { speed: 12 }); shot(g, [22, 0.8, 3], [40, 1.2, 4], { fov: 45 }); await g.wait(1.5);
      });
      s.remove(); d.remove();
      K.take(g, p, { kit: 'auto', control: 'none' }); p.turn(W, true); p.hold('rapier');
      pack.forEach((a, i) => a.place([17 - Math.floor(i / 3) * 1.6, 0, 2.6 + (i % 3) * 1.4, E]));
      await g.cinema(async () => {
        pack.forEach(a => a.run(a.at(0, 0, 3.5), { speed: 4 }));
        shot(g, [26, 0.7, 4.6], [16, 1.2, 4], { fov: 50 }); await g.wait(1);
        g.music('none', { fade: 0.5 });
        g.cam.frame(p, 'medium', { angle: 0.2 }); p.hold(null); await say(g, 'door.4', { move: 'hat_off' });
      }, { keepCamera: true });
      g.cam.frame(p, 'ecu', { angle: 0, zoom: 1.3 });
      await fill(g, { text: 'Hold {act} to make the big eyes', label: 'Plead', bar: 'Irresistible', color: '#ffd76a', rate: 0.6, sound: 'purr', end: 'shimmer', update: v => p.effect('bigeyes', v), onStart: () => p.idle('beg') });
      await g.cinema(async () => {
        g.music('tender', { level: 0.4 }); await g.wait(0.8);
        pack.forEach(a => { a.wear('armor'); a.emote('love'); a.idle('idle'); });
        shot(g, [23, 1.2, 4], [20, 1.6, 4], { fov: 50 }); g.fx('hearts', { pos: [20.5, 2.2, 4] }); g.sound('crowd_aww'); await say(g, 'door.5');
      }, { keepCamera: true });
      g.cam.frame(p, 'close', { angle: 0 });
      await g.timing({ label: 'Pounce!', window: 1.8 });
      p.effect('bigeyes', 0); p.idle('idle'); p.emote('rage'); p.hold('rapier'); g.sound('sword_draw'); g.sound('hiss');
      await g.cinema(async () => { await say(g, 'door.6', { move: 'flourish' }); });
      // Into the open hall for a proper brawl.
      await K.dip(g, () => { p.place([4, 0, 8, W]); pack.forEach((a, i) => a.place([-4 + (i % 3) * 2.5, 0, i < 3 ? 3 : 12, E])); }, 0.2);
      g.setControl('free'); K.back(g, { yaw: W }); g.music('swashbuckle', { level: 1 });
      const B = K.banter(g);
      await K.brawl(g, { text: 'Hold the hall!', waves: [
        { foes: pack.slice(0, 4).map(a => ({ type: 'guard', actor: a, hp: 45 })) },
        { text: 'More guards! Use {special} for the big eyes', start: () => B('door2.2'), foes: [...pack.slice(4).map(a => ({ type: 'guard_spear', actor: a })), { type: 'guard', at: [[-3, 0, 14], [3, 0, 14]], n: 2 }, { type: 'crossbow', at: [-8, 0, 6] }] },
        { text: 'The captain of the guard', foes: [{ type: 'captain', at: [0, 0, 13], boss: true, hp: 320 }] },
      ] });
      pack.forEach(a => !a.gone && a.remove());
      await g.cinema(async () => { p.emote('smirk'); g.cam.frame(p, 'full', { angle: 0.4 }); await p.play('flourish'); p.hold(null); g.sound('sword_draw', { rate: 0.8 }); await g.wait(0.4); });
    } },
  ],
};
