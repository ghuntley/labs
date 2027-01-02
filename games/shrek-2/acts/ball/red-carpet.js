// Chapter 21: Red Carpet.
import lines from './lines/red-carpet.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, npc, prop, shared, say, line, scene, shot, push, glide, rel, chase, two, up, P, mix, lerp, clamp, damp } from './lib/kit.js';
import { fill, charm, roam, strike } from './lib/games.js';
import * as U from './lib/ui.js';

const STOP = [0, 0, 25, E];

function gala(g, mood = 'cheer') {
  const C = K.crowds([-1, 1].map(s => K.crowd(g, 110, { kind: 'gala', area: [s * 6.5, -15, s * 13, 21], mood, face: s > 0 ? W : E })));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) prop(g, `rope${s}${i}`, 'rope_line', [s * 5.5, 0, -13 + i * 6], { solid: false });
    for (let i = 0; i < 3; i++) prop(g, `stand${s}${i}`, 'grandstand', [s * 16, 0, -9 + i * 12, s > 0 ? W : E]);
    K.barrier(g, [s * 5.4, 0, -16], [s * 5.8, 3, 21]);
  }
  npc(g, 'guardA', 'guard', 'guard1', { held: { hand_r: 'halberd' } }); npc(g, 'guardB', 'guard', 'guard2', { held: { hand_r: 'halberd' } });
  return C;
}

const host = (g, at, o = {}) => { const r = g.hero('reporter', at, { cam: { dist: 4.5 }, ...o }); r.hold('megaphone'); return r; };
const tv = g => { g.grade({ tv: 0.35 }); };
async function arrive(g, id, model, dur = 3) {
  const c = shared(g, id, model, [-34, 0, 25, E], { size: model === 'limo_coach' ? [2.2, 2.6, 8] : [2.2, 2.8, 4.5] });
  g.sound('carriage_roll', { at: c.pos });
  await c.drive([[-12, 0, 25], STOP], dur, { ease: 'out' }); g.sound('carriage_stop', { at: c.pos });
  return c;
}
const flashes = (g, rate = 3) => { let t = 0; return g.every(dt => { if ((t -= dt) <= 0) { t = (0.5 + g.rand()) / rate; const s = g.rand() < 0.5 ? -1 : 1; g.fx('flash', { pos: [s * 7, 1.8 + g.rand(), g.rand.range(-12, 18)], scale: 0.5 }); } }); };

export default {
  id: 'red-carpet', lines, stages: ['palace-front'],
  cast: ['reporter', 'guard', 'townsman:gala', 'townswoman:gala', 'kid:hansel', 'kid:gretel', 'tiny:tom', 'tiny:thumbelina', 'servant', 'beauty', 'godmother', 'frog:lady'],
  moves: ['strut', 'skip', 'sweep_floor', 'faint', 'blow_kiss', 'hover'], fx: ['firework', 'confetti', 'sparkle', 'glitter', 'hearts'], models: ['limo_coach', 'coach', 'fairy_carriage'],
  scenes: [
    { id: 'arrivals', title: 'Everyone Who Is Anyone', film: [3818, 3837], stage: 'palace-front', variant: 'gala', async run(g) {
      const C = gala(g), rep = host(g, [0, 0, 16, N]);
      g.music('fanfare', { level: 0.7 }); flashes(g);
      const guests = [[-3.5, 8, 'townswoman:gala', 'gossip.2'], [3.5, 0, 'townsman:gala', 'gossip.3'], [-3.5, -9, 'townswoman:gala', 'gossip.4']].map(([x, z, ref, id], i) => ({ a: npc(g, 'guest' + i, ref, [x, 0, z, x < 0 ? E : W], { pose: i === 1 ? 'idle_proud' : 'idle' }), id }));
      const frog = npc(g, 'frog:lady', [5.5, 1, 5, W], { mode: 'fixed', size: 1.8 });
      await g.cinema(async () => {
        g.sound('firework'); g.fx('firework', { pos: [-20, 50, -60], scale: 4 }); g.fx('firework', { pos: [25, 60, -70], scale: 4, color: '#ff70c0' });
        glide(g, [30, 45, 70], [10, 14, 40], [0, 40, -60], [0, 2, 0], 6, { fov: 55 });
        await say(g, 'open.1');
        tv(g); g.overlay({ kind: 'tv', label: 'Royal Ball Tonight' });
        rep.turn(S, true); shot(g, [0.8, 1.6, 19], rep, { fov: 40 });
        await say(g, 'open.2', { move: 'present' }); await say(g, 'open.3', { move: 'cheer' });
        g.overlay(null); g.grade({ tv: 0 });
      });
      rep.turn(N, true); K.back(g, { yaw: N }); g.music('pompous', { level: 0.5 });
      const B = K.banter(g); B('gossip.1');
      K.coins(g, [[0, 0, 13], [1.5, 0, 4], [-1.5, 0, -5], [0, 0, -13]], 4);
      const offS = K.secret(g, [4.6, 0, 5], 'Peer into the front row', 'Front-row frog', 'xfrog.1', { r: 1.5, before: () => { g.sound('ribbit'); frog.play('jump'); } });
      await g.gather(Object.fromEntries(guests.map((q, i) => ['g' + i, { at: q.a, label: 'Interview', run: async () => {
        K.face(rep, q.a); await B.done(2); B.stop();
        await g.cinema(async () => { two(g, rep, q.a, { side: q.a.pos[0] < 0 ? 1 : -1 }); g.overlay({ kind: 'tv', label: 'On the Carpet' }); await say(g, q.id, { actor: q.a, to: rep }); g.overlay(null); });
        q.a.walk([q.a.pos[0] * 0.3, 3, -30], { speed: 1.5 }).then(() => q.a.remove()); g.score(50);
      } }])), { text: 'Interview the arriving guests', counter: 'Interviews' });
      offS(); C.mood('applaud'); g.sound('applause');
      await say(g, 'gossip.5', { move: 'laugh' });
    } },

    { id: 'crumbs', title: 'Mind the Crumbs', film: [3837, 3847], stage: 'palace-front', variant: 'gala', async run(g) {
      const C = gala(g, 'applaud'), rep = npc(g, 'reporter', [3.8, 0, 12, -1.2], { held: { hand_r: 'megaphone' } });
      const hans = g.hero('kid:hansel', [-0.5, 0, 21, N], { id: 'hansel', speed: 0.8 }), gret = npc(g, 'gretel', 'kid:gretel', [0.6, 0, 21, N]);
      hans.hold('basket', 'hand_l');
      shared(g, 'limo', 'limo_coach', STOP, { size: [2.2, 2.6, 8] });
      g.music('comedy', { level: 0.6 });
      await g.cinema(async () => { await line(g, 'crumbs.1', 'medium'); shot(g, [1.5, 0.5, 15], [0, 0.6, 21], { fov: 45 }); hans.walk([-0.5, 0, 18]); gret.walk([0.6, 0, 18]); await g.wait(1.5); });
      gret.follow(hans, { gap: 1, side: 1 });
      // Scatter a trail of crumbs down the carpet.
      let n = 0, cool = 0; const B = K.banter(g);
      const drop = () => { const p = hans.at(g.rand.range(-0.6, 0.6), 0, -0.4); prop(g, 'crumb' + n, 'crumbs', p); g.fx('crumbs', { pos: up(p, 0.6) }); K.sfx(g, 'munch', { vol: 0.4, rate: 1 + n * 0.05 }); hans.play('throw', { dur: 0.4, upper: true }); n++; g.score(20); if (n === 3) B('crumbs.2'); };
      g.goal('Skip up the carpet and scatter crumbs', [0, 0, -12]);
      await roam(g, { kind: 'crumbs', text: 'Press {act} to toss breadcrumbs as you go', label: 'Toss', buttons: ['act'],
        update(s, dt, g, i) {
          cool -= dt; g.counter('Crumbs', Math.min(n, 8), 8); g.ui.marker = { target: [0, 0, -12] };
          if ((i.take('act') || i.take('use')) && cool <= 0 && n < 8) { cool = 0.5; drop(); }
          if (hans.pos[2] < -11 || (n >= 8 && hans.pos[2] < 0)) { if (n >= 8 || s.t > 25) return { won: true, score: clamp(n / 8) }; g.hint('Toss more crumbs with {act}!', 2); }
        },
        bot(s, i, g, t) { g.steerTo(Math.sin(s.t) * 0.3, -1); i.y *= 0.6; if (cool <= -0.3) i.tap('act'); } });
      g.goal(''); await B.done(3);
      hans.run([-0.5, 3, -30]); gret.run([0.6, 3, -30]);

      // Now the tiniest guests, with a broom on their heels.
      await g.fadeOut(0.3);
      const tom = npc(g, 'tiny', 'tiny:tom', [-0.15, 0, 16, N], { name: 'Tom Thumb' }), tina = npc(g, 'thumbelina', 'tiny:thumbelina', [0.15, 0, 16, N], { name: 'Thumbelina' });
      const sweeper = npc(g, 'servant', [0.5, 0, 21, N], { held: { hand_r: 'broom' }, pose: 'sweep_floor' });
      K.take(g, tom, { kit: ['sprint', 'dodge'], speed: 1.5, cam: { dist: 2.2, height: 0.5, pitch: -0.25 } });
      tina.follow(tom, { gap: 0.4, side: 0.35, speed: 5 });
      await g.cinema(async () => { g.fadeIn(0.3); shot(g, [0.5, 0.25, 14.8], [0, 0.15, 16], { fov: 40 }); await say(g, 'tiny.1'); shot(g, [-1.5, 0.4, 14], [0.3, 1, 20], { fov: 55 }); await say(g, 'sweep.1'); });
      g.music('chase', { level: 0.6 });
      K.coins(g, [[0, 0, 14], [1.5, 0, 9], [-1.5, 0, 4], [0, 0, -1]], 5, { kind: 'gumdrop' });
      B('sweep.2', 'tiny.2');
      await g.challenge('escape', { to: [0, 0, -4], r: 2, chasers: [{ actor: sweeper, weapon: 'broom' }], speed: 2.6, text: 'Outrun the broom!', label: 'Escape the bristles', strikes: 4, noFail: true,
        update: () => { if (sweeper.pose !== 'sweep_floor') sweeper.idle('sweep_floor'); } }).then(async r => {
        if (!r.won) { g.sound('slide_whistle'); await K.hop(g, tom, [0, 0, -4], { dur: 1, height: 2, move: 'flip' }); tina.place([0.3, 0, -4]); }
      });
      sweeper.idle('idle'); sweeper.play('shrug');
      await g.cinema(async () => { tina.leader = null; tina.place(tom.at(0.3, 0, 0)); K.faceAll([tom, tina], S); shot(g, tom.at(0.4, 0.25, 1.1), tom.at(0.15, 0.12, 0), { fov: 40 }); tina.play('cheer'); await say(g, 'sweep.3'); C.mood('cheer'); g.sound('crowd_laugh'); await g.wait(0.6); });
    } },

    { id: 'beauty', title: 'Wide Awake', film: [3847, 3853], stage: 'palace-front', variant: 'gala', async run(g) {
      const C = gala(g, 'idle'), rep = npc(g, 'reporter', [-3.5, 0, 17, 0.8], { held: { hand_r: 'megaphone' } });
      const foot = g.hero('servant', [2.5, 0, 20, S], { id: 'servant', name: 'Footman' });
      g.music('pompous', { level: 0.4 });
      let coach;
      await g.cinema(async () => { shot(g, [6, 2, 14], [-6, 1.5, 25], { fov: 50 }); say(g, 'beauty.1'); coach = await arrive(g, 'coach', 'coach', 3); });
      await g.use([0.5, 0, 22.8], 'Open the carriage door', { text: 'Welcome the next guest', r: 2 });
      const sb = npc(g, 'beauty', [0, 0.6, 23.6, N], { mode: 'fixed', face: 'sleep' });
      await g.cinema(async () => {
        foot.place([1.6, 0, 22.4, -2.2]); g.sound('door_open'); shot(g, [-2.5, 1.3, 18.5], [0, 1, 23], { fov: 45 });
        await g.wait(0.5); sb.play('ko_front', { dur: 0.9 }); await g.arc(sb, [0, 0, 21.6], 0.7, { height: 0.2, land: true, ease: 'in' });
        g.sound('body_fall'); g.sound('crowd_gasp'); C.mood('gasp'); g.shake(0.2); await g.wait(0.6);
        await line(g, 'beauty.2', 'medium'); g.sound('crowd_laugh');
      });
      sb.stopMove(); sb.idle('sleep'); g.music('comedy', { level: 0.5 });
      await g.use(sb, 'Try to wake her', { text: 'Wake Sleeping Beauty', r: 2.2 });
      g.setControl('none'); foot.turn(sb, true); foot.idle('kneel'); shot(g, [2.8, 1.6, 19.5], [0.3, 0.5, 21.8], { fov: 45, blend: 0.5 });
      await say(g, 'wake.1');
      await strike(g, { n: 3, text: 'Nudge her awake: press {act} in the zone', label: 'Nudge', bar: 'Nudge', onHit: (k, sc) => { foot.play('pat'); g.sound(sc > 0.5 ? 'bell' : 'boing', { vol: 0.4, rate: 1 + k * 0.2 }); g.fx('stars', { actor: sb, dur: 0.6 }); } });
      await say(g, 'wake.2');
      foot.idle('idle'); foot.play('shrug');
      const f2 = npc(g, 'foot2', 'servant', [-3, 0, 22, E]);
      await g.cinema(async () => { await line(g, 'wake.3', 'medium'); });
      // Carry her up the carpet with some dignity.
      const lit = prop(g, 'litter', 'litter', [0, 0.8, 21, N]);
      f2.place([0, 0, 19.6, N]); foot.place([0, 0, 22.4, N]); sb.mode = 'fixed';
      for (const a of [foot, f2]) a.idle('carry');
      const put = (z, tilt) => { lit.pos = [tilt * 0.6, 0.8, z]; lit.rot[2] = tilt * 0.5; sb.pos = [tilt * 0.6, 1.0, z]; sb.roll = tilt * 0.5; foot.pos = [tilt * 0.4, 0, z + 1.5]; f2.pos = [tilt * 0.4, 0, z - 1.5]; foot.speed = f2.speed = 3; };
      foot.mode = f2.mode = 'fixed'; put(20, 0);
      g.cam.drive((cam, dt) => { cam.pos = K.damp3(cam.pos, [3.5, 2.6, lit.pos[2] + 6], dt ? 5 : 1e3, dt || 1); cam.look = [0, 1.2, lit.pos[2] - 2]; cam.fov = 50; });
      C.mood('applaud');
      await g.challenge('balance', { dur: 8, text: 'Carry Sleeping Beauty inside without tipping her', label: 'Steady', update: (o, p) => put(lerp(20, -14, p), o) });
      g.sound('applause'); K.win(g, 100, 'Delivered, still asleep');
      await g.fadeOut(0.4);
    } },

    { id: 'star', title: 'The One and Only', film: [3853, 3877], stage: 'palace-front', variant: 'gala', async run(g) {
      const C = gala(g, 'idle'), rep = host(g, [-3, 0, 14, 0.6], { control: 'none' });
      g.music('fairy', { level: 0.7 });
      const car = shared(g, 'fcar', 'fairy_carriage', [30, 30, 60, -2.6], { size: [2.4, 3, 5] });
      const trail = g.emit('magic_trail', { pos: car.pos, color: '#ffb0f0', scale: 3 });
      const follow = g.every(() => trail.set({ pos: up(car.pos, 1.5) }));
      await g.cinema(async () => {
        await line(g, 'star.1', 'close');
        g.sound('shimmer'); car.drive([[15, 16, 40], [4, 4, 28], [0, 0, 25]], 4.5, { ease: 'out' });
        shot(g, [-4, 1.5, 12], car, { track: car, trackUp: 1.5, fov: 50 });
        await say(g, 'star.2'); await g.wait(1.2);
      });
      car.set({ pos: [0, 0, 25], yaw: E }); follow(); trail.stop();
      const gm = K.fairy(g, [0, 0.4, 22.5, N]);
      await g.cinema(async () => {
        g.fx('magic_burst', { actor: gm, scale: 2, color: '#ffc0f0' }); g.sound('magic'); g.flash(0.4, [1, 0.8, 1]);
        C.mood('cheer'); g.sound('crowd_cheer');
        shot(g, [1.5, 1.2, 17], gm, { fov: 42, track: true }); K.fly(gm, [0, 0.5, 19], 2);
        await say(g, 'star.3', { move: 'present' }); g.sound('crowd_cheer'); await say(g, 'star.4');
      });
      // Take a turn as the star herself.
      K.take(g, gm, { pose: 'hover', speed: 0.6, cam: { dist: 5.5, blend: 0.6 } }); gm.mode = 'fly';
      const keep = g.every(() => { gm.pos[1] = damp(gm.pos[1], 0.5 + Math.sin(g.time * 2) * 0.1, 6, 1 / 60); gm.pos[0] = clamp(gm.pos[0], -4, 4); });
      g.banner('Work the crowd', 'as the Fairy Godmother', 2.5);
      const fans = []; for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1; fans.push(npc(g, 'fan' + i, i % 3 ? 'townswoman:gala' : 'townsman:gala', [s * 6.3, 0, 15 - i * 3.1, s > 0 ? W : E], { pose: 'cheer_loop', face: 'awe' })); }
      const B = K.banter(g); flashes(g, 5);
      const ch = charm(g, { marks: fans, range: 6.5, gain: 0.16, start: 0.1, label: 'Adoration',
        onCharm: (m, n) => { gm.play(n % 2 ? 'blow_kiss' : 'wave'); g.fx('hearts', { actor: m.at }); g.fx('glitter', { pos: K.tip(gm), to: m.at.chest }); m.at.play(n % 3 ? 'cheer' : 'faint'); if (n === 2) B('star2.1'); if (n === 5) B('star2.2'); },
        onWhiff: () => gm.play('wave') });
      g.goal('Glide up the carpet', [0, 0, -15]);
      await roam(g, { kind: 'charm', text: 'Press {act} near fans to blow them a kiss', label: 'Kiss', buttons: ['act'],
        update(s, dt, g, i) { ch.tick(dt, i); g.ui.marker = { target: [0, 0, -15] }; if (gm.pos[2] < -13) { if (ch.n >= 5 || s.t > 40) return { won: true, score: clamp(ch.n / 8) }; if (!s.warned) { s.warned = 1; g.toast('Your public wants more kisses!', 2.5); } } },
        bot(s, i, g, t) { const m = ch.marks.find(m => !m.used); const p = m && ch.n < 8 ? [m.at.pos[0] * 0.4, 0, m.at.pos[2]] : [0, 0, -16]; g.botWalk(p, t); },
        paint: (c, w, h) => ch.paint(c, w, h) });
      keep(); g.goal(''); await B.done(3);
      await g.cinema(async () => {
        gm.place([0, 0.6, -14, S]); shot(g, [1.2, 1.6, -9.5], gm, { fov: 42 });
        await say(g, 'star.5', { move: 'blow_kiss' });
        g.fx('firework', { pos: [0, 40, -50], scale: 5, color: '#ff90e0' }); g.sound('firework'); g.sound('applause');
        K.fly(gm, [0, 4, -30], 5); await glide(g, [1.2, 1.6, -9.5], [0, 6, 6], [0, 2, -14], [0, 14, -32], 2.5);
      });
    } },
  ],
};
