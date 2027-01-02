// Chapter 22: Knights on Patrol.
import lines from './lines/knights.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, HERO, STEED, npc, prop, say, line, scene, shot, push, glide, rel, chase, two, up, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { catcher, struggle, rewind, wiggle } from './lib/games.js';
import * as U from './lib/ui.js';

// The couch faces east toward the mirror. Gingy perches on the armrest.
const GP = [-3.25, 0.8, 3.22, 1.9];
function lounge(g) {
  const mirror = prop(g, 'mirror', 'mirror', [1.2, 0, 2, W]);
  const glow = g.emit('magic_aura', { pos: [1, 1.5, 2], color: '#9ac0ff', scale: 0.6 });
  const wolf = K.sit(npc(g, 'wolf', [-3.55, 0, 1.2, E]), null, 0.5, 'sit_slump');
  const pigs = ['horst', 'dieter', 'heim'].map((p, i) => K.sit(npc(g, i ? 'pig' + (i + 1) : 'pig', 'pig:' + p, [-3.45, 0, 1.78 + i * 0.47, E]), null, 0.5));
  const pin = npc(g, 'pinocchio', [-2.7, 0, 3.75, 1.9]);
  const gingy = g.hero('gingy', GP, { mode: 'fixed', control: 'none' });
  gingy.mode = 'fixed'; gingy.place(GP);
  const mice = [0, 1, 2].map(i => npc(g, i ? 'mouse' + (i + 1) : 'mouse', 'mouse', [-2.5 + i * 0.1, 0, 1.5 + i * 0.35, E], { held: { hand_r: 'cane' } }));
  const plate = prop(g, 'plate', 'wings', [-2.1, 0, 2.6]);
  return { mirror, glow, wolf, pigs, pin, gingy, mice, plate, all: [wolf, ...pigs, pin, gingy, ...mice] };
}
const COUCH = { pos: [0.6, 1.4, 2.3], look: [-3.4, 0.95, 2.3], fov: 52 };
const MIRROR = { pos: [-2.2, 1.5, 2.3], look: [1.2, 1.5, 2], fov: 45 };
// A close angle in front of a lounger.
const near = (a, r, u, f, drop, fov) => { const e = a.eye; a.g.cam.shot({ pos: a.at(r, e[1] - a.pos[1] + u, f), look: [e[0], e[1] - drop * a.height, e[2]], fov, faces: [a], kind: 'close' }); };
const GINGY = a => near(a, 0.3, 0.03, 0.75, 0.2, 36);
const PIN = a => near(a, -0.3, 0.05, 1.0, 0.12, 38);

function broadcast(g, label = 'Knights on Patrol') { g.grade({ tv: 0.6, vignette: 0.4 }); g.cam.sway = 1; return g.overlay({ kind: 'copcam', label, paint: U.copcam }); }
function balloon(g, i, at) { return prop(g, 'balloon' + i, 'balloon', at); }
function knight(g, i, at) { const h = npc(g, 'steed' + i, 'horse:armored', at, { mode: 'fixed' }); const k = npc(g, i ? 'knight' + i : 'guard', 'guard', h.pos, { held: { hand_r: 'spear' } }); k.ride(h); return h; }
function mounted(g, at) { const d = npc(g, STEED, at), s = g.hero(HERO, d.pos, { kit: 'rider' }), p = npc(g, 'puss', d.pos); s.ride(d, 'saddle'); p.ride(d, 'saddle2'); return { d, s, p }; }
// Pursuers hang behind the rider; balloons drift overhead.
function pursuit(g, steeds, balloons, gap = 10) {
  return (s, dt) => {
    steeds.forEach((h, i) => { const back = gap + i * 2.5 + Math.sin(s.t * 0.8 + i * 2) * 2.5 - s.bumps * 0.8; const d = Math.max(0, s.d - Math.max(4, back)); const p = s.route.side(d, [-2.2, 2.2, 0, -1][i % 4]); p[1] = g.world.ground(p[0], p[1] + 2, p[2])?.y ?? p[1]; h.pos = p; h.yaw = s.route.yaw(d); h.speed = s.v; });
    balloons.forEach((b, i) => { const p = s.route.side(s.d + 30 + i * 25, i ? 14 : -14); b.pos = K.damp3(b.pos, [p[0], p[1] + 22 + i * 6, p[2]], s.t < 0.1 ? 1e3 : 2, dt); });
  };
}

export default {
  id: 'knights', lines, stages: ['swamp-house', 'forest', 'city'],
  cast: ['gingy', 'pinocchio', 'wolf', 'pig:horst', 'pig:dieter', 'pig:heim', 'mouse', HERO, STEED, 'puss', 'guard', 'guard:visor', 'horse:armored'],
  moves: ['struggle', 'ride_gallop', 'pounce', 'crossbow_aim'], fx: ['pepper', 'stars'],
  scenes: [
    { id: 'couch', title: 'Couch Potatoes', film: [3877, 3903], stage: 'swamp-house', variant: 'night', async run(g) {
      const R = lounge(g); g.music('home', { level: 0.3 });
      const A = { gingy: GINGY, pinocchio: PIN, '*': COUCH, mirror: MIRROR };
      await g.cinema(async () => {
        shot(g, MIRROR.pos, MIRROR.look, { fov: 45 }); await say(g, 'couch.1');
        await scene(g, ['couch.2', 'couch.3', 'couch.4'], A, { look: false });
      }, { keepCamera: true });
      // Gingy hops down to catch whatever the mice fling.
      await K.hop(g, R.gingy, [-1.2, 0, 2.2], { dur: 0.5, height: 0.4 }); R.gingy.turn(W, true); R.gingy.mode = 'fixed';
      shot(g, [0.6, 1.1, 2.2], [-2.4, 0.3, 2.2], { fov: 50, blend: 0.4 });
      const B = K.banter(g); B('snack.1');
      await catcher(g, { need: 5, text: 'Catch the snacks the mice throw: move with {move}', color: '#c8642a', sound: 'munch', missSound: 'splat',
        onDrop: () => { const m = g.rand.pick(R.mice); m.turn(g.rand() * 6.28); m.play('throw', { dur: 0.5 }); },
        onCatch: n => { R.gingy.play('cheer', { dur: 0.5 }); g.fx('crumbs', { actor: R.gingy, scale: 0.4 }); if (n === 2) B('snack.2'); if (n === 4) B('couch.5'); },
        // Facing west, screen right is north (-z).
        update: x => { const z = 2.2 + (x - 0.5) * -1.8; R.gingy.speed = Math.abs(z - R.gingy.pos[2]) * 30; R.gingy.pos = [-1.2, 0, z]; } });
      R.gingy.speed = 0; await B.done(4);
      await g.cinema(async () => {
        const sn = prop(g, 'snack', 'snack', R.mice[0].chest); R.mice[0].play('throw');
        shot(g, [1.2, 1.8, 2.6], [3.2, 1.1, 0.8], { fov: 40 });
        await K.toss(g, sn, [3.2, 1.15, 0.8], 0.9, 1.2); g.sound('splash'); g.fx('splash', { pos: [3.2, 1.3, 0.8], scale: 0.4, color: '#90b060' }); sn.remove();
        await line(g, 'snack.3', 'close', { angle: 0.3 });
      });
      // A moment to poke around before the next programme.
      R.gingy.mode = 'ground'; g.setControl('free'); g.abilities('tiny', { speed: 1.2 }); K.back(g, { dist: 2 });
      const offS = K.secret(g, [-4.6, 0, 4], 'Sniff the barrel', 'Vintage swamp pickles', () => K.note(g, 'Pickled eyeballs', 'Best before the last full moon. Somebody has been snacking.'), { r: 1 });
      g.coins([[-1, 0, 0.5], [0, 0, -1.5], [-1.5, 0, -1], [1.5, 0, 3.8]], { kind: 'gumdrop' });
      await g.use([-2.6, 0, 3.2], 'Back to the couch', { text: 'Hop back on the couch', r: 1 });
      offS(); g.pickups = [];
      await g.cinema(async () => {
        R.gingy.mode = 'fixed'; R.gingy.place(GP);
        g.music('copshow', { level: 0.7 }); shot(g, MIRROR.pos, MIRROR.look, { fov: 45, dur: 3, to: { pos: [-0.6, 1.5, 2.1] } });
        await say(g, 'show.1'); await line(g, 'show.2', GINGY, { move: 'cheer' });
        await push(g, [-0.6, 1.5, 2.1], [1.2, 1.5, 2], 0.8, 0.8, { ease: 'in' }); g.flash(0.6);
      });
    } },

    { id: 'pursuit', title: 'White Stallion, Heading East', film: [3903, 3912], stage: 'forest', variant: 'day', async run(g) {
      g.music('copshow', { level: 0.9 });
      let { d, s, p } = mounted(g, 'road_s');
      let ks = [0, 1, 2].map(i => knight(g, i, d.at(i - 1, 0, -8))), bs = [balloon(g, 0, d.at(-14, 24, 30)), balloon(g, 1, d.at(14, 30, 55))];
      broadcast(g);
      await g.cinema(async () => {
        d.go(['road1'], { speed: 12 }); ks.forEach((k, i) => k.go(K.off(g, 'road1', i * 2 - 2, 8), { speed: 12, direct: true }));
        // Aerial shot, as from the balloon.
        g.cam.drive(cam => { cam.pos = [d.pos[0] - 2, 16, d.pos[2] + 12]; cam.look = [...d.pos]; cam.fov = 45; });
        await say(g, 'show.3');
        bs[0].set({ pos: d.at(-4, 30, 40) }); shot(g, d.at(0, 14, 10), up(bs[0].pos, 9), { fov: 50 });
        say(g, 'show.4'); await g.wait(2.5);
      });
      const B = K.banter(g);
      let chaseFn = pursuit(g, ks, bs);
      await g.challenge('ride', { path: ['road1', 'road2', 'road3', 'road4', 'road_n'], mount: d, speed: 12, width: 3, text: 'Outride the patrol!', obstacles: 6, look: 'log', coins: 16,
        onPoint: i => { if (i === 0) B('show.5', 'show.6'); if (i === 2) B('chase.1'); }, update: (st, dt) => chaseFn(st, dt) });
      await B.done(5);
      await K.cutTo(g, 'city', { variant: 'day', out: 0.25 });
      ({ d, s, p } = mounted(g, [0, 0, 185, N]));
      ks = [0, 1, 2, 3].map(i => knight(g, i, d.at(i - 1.5, 0, -8))); bs = [balloon(g, 0, d.at(-14, 24, 30)), balloon(g, 1, d.at(14, 30, 55))];
      broadcast(g); g.ambience('city');
      const block = prop(g, 'block', 'roadblock', [0, 0, -40, S], { size: [12, 1.4, 1] });
      for (let i = 0; i < 5; i++) npc(g, 'rb' + i, 'guard', [-4 + i * 2, 0, -42, S], { held: { hand_r: 'crossbow' }, pose: 'crossbow_aim' });
      for (const sd of [-1, 1]) K.crowd(g, 40, { kind: 'town', area: [sd * 9, -40, sd * 11.5, 100], mood: 'gasp', face: sd > 0 ? W : E });
      chaseFn = pursuit(g, ks, bs, 9);
      const B2 = K.banter(g); B2('chase.2');
      const obs = Array.from({ length: 10 }, (_, i) => ({ at: 0.1 + i * 0.08, x: [-2.5, 2.5, 0, 3, -3, 1, -1.5, 2, -2, 0][i], kind: i % 3 === 2 ? 'hurdle' : 'block', look: i % 3 === 2 ? 'fence' : ['crate', 'barrel', 'hay'][i % 3] }));
      await g.challenge('ride', { path: [[0, 0, 140], [0, 0, 30], [0, 0, -30]], mount: d, speed: 14, width: 4.5, text: 'Race through town to the palace', obstacles: obs, coins: 18,
        onPoint: i => { if (i === 0) B2('chase.3'); if (i === 1) B2('chase.4'); }, update: (st, dt) => chaseFn(st, dt) });
      await g.cinema(async () => { chase(g, d, 3, 1.5, 6); d.play('rear'); g.sound('whinny'); await g.wait(1.2); });
    } },

    { id: 'arrest', title: 'Resisting Arrest', film: [3912, 3943], stage: 'city', variant: 'day', async run(g) {
      g.music('copshow', { level: 0.9 }); broadcast(g);
      prop(g, 'block', 'roadblock', [0, 0, -40, S], { size: [12, 1.4, 1] });
      const wagon = prop(g, 'wagon', 'wagon', [-5, 0, -36, 0.4]);
      balloon(g, 0, [10, 26, -50]);
      const shrek = g.hero(HERO, [0, 0, -26, N], { kit: 'auto' }), donkey = npc(g, STEED, [3, 0, -24, N]), puss = npc(g, 'puss', [-2, 0, -23, N]);
      const cap = npc(g, 'guard', 'guard', [0, 0, -33, S], { held: { hand_r: 'sword' } });
      await g.cinema(async () => { await line(g, 'fight.1', 'medium', { from: shrek, move: 'point' }); await line(g, 'fight.2', 'close', { from: cap }); });
      const ring = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.sin(a0 + (i / n) * 6.28) * r * 0.7, 0, -27 + Math.cos(a0 + (i / n) * 6.28) * r]);
      await K.brawl(g, { text: 'Hold off the knights!', allies: ['donkey', 'puss'], survive: 22, label: 'Hold them off', yieldAt: 0.25,
        waves: [{ foes: [{ type: 'guard', actor: cap }, { type: 'guard', at: ring(9, 3), n: 3 }] }],
        update: (g, F, dt) => { F.more = (F.more || 0) - dt; if (g.play.foes.length < 3 && F.more <= 0 && F.t < 18) { F.more = 3; for (let i = 0; i < 2; i++) g.play.addFighter({ type: i ? 'guard_spear' : 'guard', hp: 90, at: ring(10, 5, F.t)[i * 2] }, 20 + Math.floor(F.t) * 2 + i); } } });
      // Overpowered.
      await g.fadeOut(0.2);
      shrek.place([0, 0, -27, S]); shrek.stopMove(); shrek.idle('struggle'); g.setControl('none'); g.abilities('walk');
      donkey.place([4, 0, -25, -0.6]); donkey.idle('struggle'); puss.place([-6, 0, -20, 2.4]);
      const hold = [-1, 1].map((sd, i) => npc(g, 'hold' + i, 'guard:visor', [sd * 0.8, 0, -27.3, sd * -1.2], { pose: 'pull' }));
      const aims = [-2.5, 2.5].map((x, i) => npc(g, 'aim' + i, 'guard', [x, 0, -23.5, N + x * 0.2], { held: { hand_r: 'crossbow' }, pose: 'crossbow_aim' }));
      const dh = [0, 1].map(i => npc(g, 'dh' + i, 'guard', donkey.at(i ? 1 : -1, 0, 0.3), { pose: 'pull' })); dh.forEach(a => a.turn(donkey, true));
      const cop = npc(g, 'guard', 'guard', [0.8, 0, -24.8, N + 0.3], { held: { hand_r: 'pepper' } });
      g.fadeIn(0.2);
      await g.cinema(async () => { shot(g, [-1, 1.7, -24.2], shrek, { fov: 45, roll: 0.08 }); await say(g, 'arrest.1'); rel(g, donkey, 2.5, 1.8, 3.5, { roll: -0.1 }); await say(g, 'arrest.2'); });
      shot(g, [-1.2, 1.6, -24], shrek, { fov: 45, roll: -0.06 });
      say(g, 'arrest.3');
      await struggle(g, { text: 'Break free! Mash {act}', label: 'Struggle', bar: 'Ogre strength (missing)', dur: 5, onPush: n => { if (n % 4 === 0) hold[(n / 4) % 2].play('hit', { dur: 0.3 }); } });
      await g.cinema(async () => {
        await g.until(() => !g.line, 3);
        await line(g, 'arrest.4', 'medium', { from: shrek });
        cop.play('thrust'); g.fx('pepper', { pos: cop.at(0.2, 1.5, 0.6), to: shrek.eye }); g.sound('sneeze'); g.flash(0.3, [0.6, 0.5, 0.4]);
        shrek.play('hit_head'); g.cam.frame(shrek, 'close'); await say(g, 'arrest.5');
        shot(g, puss.at(1.5, 0.4, -2), up(puss.pos, 0.6), { fov: 45 }); await say(g, 'arrest.6');
      });
      // Puss joins in.
      for (const a of aims) a.remove();
      K.take(g, puss, { kit: 'auto' }); puss.hold('rapier'); g.sound('sword_draw');
      await g.cinema(async () => { g.cam.frame(puss, 'low', { from: shrek }); await say(g, 'arrest.7', { move: 'flourish' }); });
      const B = K.banter(g);
      let kos = 0; const offK = g.on('ko', () => { if (++kos === 2) B('fight.3'); });
      await K.brawl(g, { text: 'Puss to the rescue!', yieldAt: 0.25, foes: [{ type: 'guard', at: [[-3, 0, -16], [0, 0, -18], [-6, 0, -15], [2, 0, -20]], n: 4 }], until: (g, F) => F.t > 30 || !F.list.some(f => f.alive) });
      offK(); B.stop();
      await g.fadeOut(0.2);
      puss.hold(null); puss.stopMove(); puss.place([-2, 0, -21, S]); g.setControl('none'); g.abilities('walk');
      const net = prop(g, 'net', 'net', [-2, 0, -21]); puss.idle('trapped');
      cop.place([-0.8, 0, -20.6, -1.9]); cop.hold(null);
      g.fadeIn(0.2); g.sound('whoosh');
      shot(g, [-1.5, 1.2, -18], [-1.5, 0.8, -21], { fov: 45 });
      await wiggle(g, { text: 'Wriggle out of the net! Shake {move}', bar: 'Wrath', gain: 1.6, onShake: (sd, n) => { if (n % 3 === 0) g.sound('hiss', { vol: 0.5 }); } });
      await g.cinema(async () => {
        cop.play('pickup', { dur: 0.8 }); await g.wait(0.6); cop.hold('bag');
        g.cam.frame(cop, 'medium', { angle: 0.3 }); await say(g, 'arrest.8', { move: 'present' });
        await line(g, 'arrest.9', 'close', { angle: -0.4 });
        // Into the wagon.
        await g.fadeOut(0.25); net.remove();
        for (const a of [...hold, ...dh]) a.remove();
        const rear = wagon.at(0, 0, -2.2);
        shrek.idle('idle'); donkey.idle('idle'); puss.idle('idle');
        shrek.place([...wagon.at(0.5, 0, -3.2), wagon.yaw + 2.6]); donkey.place([...wagon.at(-1.5, 0, -3.8), wagon.yaw + 3.4]); puss.show(false);
        cop.place([...wagon.at(1.8, 0, -4.2)]); cop.turn(shrek, true); cop.hold('pepper');
        g.fadeIn(0.25); shot(g, wagon.at(3, 1.8, -7.5), up(rear, 1.4), { fov: 48 });
        await say(g, 'wagon.1'); await say(g, 'wagon.2');
        g.sound('door_close'); g.sound('lock');
        donkey.show(false); shrek.mode = 'fixed'; shrek.place([...wagon.at(0, 0.5, -1.7), wagon.yaw + Math.PI]); shrek.idle('struggle');
        prop(g, 'bars', 'cage', [...wagon.at(0, 0.5, -2.25), wagon.yaw]);
        shot(g, wagon.at(0.4, 2.2, -4.3), shrek.eye, { fov: 38 });
        const l = say(g, 'wagon.3'); await g.wait(Math.max(0.1, g.lineDur(g.lineDef('wagon.3')) - 0.6));
        g.fx('pepper', { pos: wagon.at(0.8, 2.2, -3), to: shrek.eye }); g.sound('sneeze'); await l;
        g.grade({ sepia: 0.8, desat: 0.5 }); g.sound('sting_drama'); shrek.timeScale = 0;
        await say(g, 'wagon.4');
      });
    } },

    { id: 'rewind', title: 'Run That Back', film: [3943, 3954], stage: 'swamp-house', variant: 'night', async run(g) {
      const R = lounge(g); g.music('none');
      await g.cinema(async () => { R.gingy.play('startle'); await line(g, 'rewind.1', GINGY); });
      shot(g, [-1.6, 1.5, 2.1], [1.2, 1.5, 2], { fov: 45 }); g.grade({ tv: 0.7 });
      say(g, 'tape.1');
      await rewind(g, { at: 0.35, update: (v, m) => { R.mirror.data.scrub = v; R.mirror.data.rew = m; g.post.dizzy = Math.abs(m) * 0.3; } });
      g.grade({ dizzy: 0, tv: 0 }); g.music('mystery', { level: 0.6 });
      await g.cinema(async () => {
        await say(g, 'rewind.2', { vo: true });
        for (const a of R.all) a.emote('shock');
        push(g, COUCH.pos, COUCH.look, 3, 0.15, { fov: 50 }); await g.wait(1);
        await scene(g, ['rewind.3', 'rewind.4'], { '*': a => g.cam.shot(K.onto(a, [a.pos[0] + 1.6 * Math.max(0.6, a.k), a.pos[2] - 0.4], 36, 0.08)) }, { look: false });
      }, { keepCamera: true });
      shot(g, COUCH.pos, COUCH.look, { fov: 50 });
      await K.press(g, 'Rally the gang');
      await g.cinema(async () => {
        g.music('heroic', { level: 0.7 });
        await line(g, 'tape.2', PIN, { move: 'point' });
        R.pigs[0].hold('dynamite'); await line(g, 'tape.3', K.onto(R.pigs[0], [-1.6, 1.6], 40, 0.15), { move: 'cheer' });
        for (const a of R.all) { a.emote('focus'); if (a !== R.wolf) a.play('cheer'); }
        shot(g, COUCH.pos, COUCH.look, { fov: 50 }); g.sound('crowd_cheer', { vol: 0.4 }); await g.wait(1.2);
      });
    } },
  ],
};
