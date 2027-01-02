// Chapter 27: Stop the Kiss.
import lines from './lines/showdown.js';
import * as K from './lib/kit.js';
import { L, N, S, E, W, T, HERO, STEED, BRIDE, GROOM, DIVA, KING, QUEEN, npc, prop, say, line, scene, shot, push, glide, rel, chase, two, up, P, mix, lerp, clamp, damp, flatDist } from './lib/kit.js';
import { strike, fill, hazardField, wiggle } from './lib/games.js';

const VIOLET = '#b070ff';

function cast(g, o = {}) {
  const C = K.court(g, { clock: o.clock ?? 8, show: 0.15, crowdMood: 'gasp', n: 0.8 });
  const [k, q] = K.royals(g);
  k.place([-9, 0, -6, 1.2]); q.place([-10, 0, -4.5, 1.3]);
  const hero = o.hero || HERO;
  const mk = (ref, at, x = {}) => (ref === hero ? g.hero(ref, at, { cam: { dist: 5 }, ...(o.opts || {}), ...x }) : npc(g, ref, at, x));
  const s = mk(HERO, o.s || [0, 0, -6, S]), f = mk(BRIDE, o.f || [3, 0, 3, -2.6]), c = mk(GROOM, o.c || [4.2, 0, 3.5, -2.6]);
  const d = npc(g, STEED, o.d || [-4, 0, -8, 0.3]);
  const gm = K.fairy(g, o.gm || [0, 1.5, 9, N], { look: DIVA });
  const G = K.gang(g, o.gang || [6, 0, -9, -0.3], { spread: 1.5 });
  G.gingy = npc(g, 'gingy', o.gi || [-6, 0, -3, 1]);
  return { C, k, q, s, f, c, d, gm, G };
}
const grounded = (a, at) => { a.halt(); a.mode = 'ground'; a.idle('idle'); if (at) a.place(at); return a; };
const aloft = (a, at) => { a.halt(); a.mode = 'fly'; a.idle('hover'); if (at) a.place(at); return a; };

export default {
  id: 'showdown', lines, stages: ['bal-court'],
  cast: [HERO, STEED, BRIDE, GROOM, DIVA, KING, QUEEN, 'puss', 'pinocchio:real', 'guard', 'henchman', 'townswoman:gala', ...K.GANG_REFS],
  moves: ['dip_kiss', 'headbutt', 'huff', 'throw', 'kneel_down', 'zapped'], fx: ['wand_bolt', 'wand_beam', 'reflect_beam', 'magic_burst', 'transform', 'bubble_burst', 'roar'],
  scenes: [
    { id: 'stop', title: 'Stop!', film: [4523, 4543], stage: 'bal-court', async run(g) {
      const { C, k, q, s, f, c, d, gm, G } = cast(g, { clock: 10, f: [0.35, 0, 0, W], c: [-0.35, 0, 0, E], d: [0, 3.2, -40, S], gm: [0, 1.4, 21.5, N], gang: [0, 3.2, -41, S], opts: { control: 'none' } });
      g.prop('doors').set({ state: 0 }); C.set('show', 1); C.set('mood', 'show'); C.play(true); C.crowd.mood('idle');
      for (const a of [...G.all, G.gingy]) a.show(false);
      s.ride(d, 'saddle'); grounded(gm); gm.idle('sing');
      g.music('powerballad', { level: 1 });
      await g.cinema(async () => {
        shot(g, [2, 2.5, 15], gm, { fov: 40 }); await g.wait(1.2);
        c.play('dip_kiss', { dur: 4, hold: true }); f.emote('sleep', 0.5);
        await push(g, [0.5, 1.7, 2.6], [0, 1.5, 0], 2.5, 0.3, { fov: 36 });
      }, { keepCamera: true });
      await g.timing({ label: 'STOP!', window: 2.2, slow: 0.3 });
      await g.cinema(async () => {
        g.music('none', { fade: 0.05 }); g.sound('record_scratch'); C.play(false); C.set('show', 0.15); C.set('mood', 'ball');
        g.sound('door_kick'); g.prop('doors').to({ state: 1 }, 0.3, 'out'); d.place([0, 3.2, -29, S]);
        shot(g, [1.5, 3.5, -21], [0, 5.2, -29], { fov: 45 }); g.shake(0.4);
        await say(g, 'stop.1');
        c.stopMove(); f.emote('shock'); C.crowd.mood('gasp'); g.sound('crowd_gasp');
        g.music('showdown', { level: 0.5 });
      });
      g.setControl('free'); g.abilities('rider'); K.back(g, { yaw: S });
      K.coins(g, [[0, 3.2, -26], [0, 0, -17], [0, 0, -9]], 4);
      await g.reach([0, 0, -8], { text: 'Ride down to the dance floor', r: 3 });
      await g.cinema(async () => {
        d.place([-2, 0, -8, S]); await K.hop(g, s, [0, 0, -6.5], { face: S });
        f.place([1, 0, 0.5, N]); c.place([-0.5, 0, 1, N]);
        await line(g, 'stop.2', 'medium', { from: c, move: 'point' });
        await line(g, 'stop.3', 'close', { from: s });
        aloft(gm, [-1.5, 0.6, 4, N]); g.fx('magic_burst', { actor: gm, color: VIOLET });
        await line(g, 'stop.4', 'close', { from: s });
        await line(g, 'fight.1', 'medium', { from: s, move: 'cast' });
      });
      f.run([8, 0, -2]); c.run([9, 0, 4]); K.fly(gm, [0, 3, 13, N], 8);
      g.abilities('auto'); g.intensity(1);
      const B = K.banter(g); B('fight.2');
      await K.brawl(g, { text: 'Fight through to Fiona!', allies: ['donkey'], restore: true, waves: [
        { foes: [{ type: 'guard', at: [[-8, 0, 6], [8, 0, 8], [0, 0, 10], [-6, 0, -12]], n: 4 }] },
        { text: "The Godmother's hired muscle", foes: [{ type: 'henchman', at: [[-5, 0, 10], [5, 0, 10]], n: 2 }, { type: 'guard_spear', at: [10, 0, -6] }],
          start: () => { for (const p of [[-5, 1, 10], [5, 1, 10]]) K.poof(g, p, { fx: 'conjure', color: VIOLET }); } },
      ] });
      await g.cinema(async () => {
        s.place([0, 0, -5, S]); G.all.forEach((a, i) => { a.show(); a.place([4 + (i % 4) * 1.4, 0, -9 - Math.floor(i / 4) * 1.5, -0.3]); }); G.gingy.show();
        await line(g, 'stop.5', 'low', { from: gm, move: 'point' });
      });
    } },

    { id: 'launch', title: 'Airborne Pigs', film: [4543, 4566], stage: 'bal-court', async run(g) {
      const { C, s, f, c, d, gm, G } = cast(g, { clock: 8, gm: [0, 4, 8, N], f: [9, 0, -1, W], c: [10, 0, 5, W], opts: { control: 'none' } });
      g.music('showdown', { level: 0.9 });
      // She weaves through the air.
      let t = 0, weave = 1; const air = g.every(dt => { t += dt; if (!weave) return; gm.pos = [Math.sin(t * 0.9) * 5 * weave, 4 + Math.sin(t * 1.7) * 0.8, 8]; gm.yaw = K.yawTo(gm.pos, [0, 0, -8]); });
      // Slingshot.
      const pad = [3, 0, -7];
      G.pig.place([1.5, 0, -7, S]); G.pig3.place([4.5, 0, -7, S]); G.pig2.place([3, 0, -8.5, S]);
      const bl = prop(g, 'blanket', 'blanket', [3, 0.6, -7.2], { size: [3, 0.1, 0.6], data: { pull: 1 } });
      G.pig.idle('pull'); G.pig3.idle('pull');
      await g.cinema(async () => { shot(g, [6, 1.6, -3.5], [3, 0.8, -7.5], { fov: 48 }); await say(g, 'launch.1'); });
      shot(g, [4.5, 2.6, -13], [0, 3.5, 6], { fov: 55, blend: 0.5 });
      await strike(g, { text: 'Launch a pig! Press {act} when the power is right', label: 'Launch', bar: 'Slingshot', strict: true, color: '#ff9ab0',
        update: v => { G.pig2.pos = [3, 0, -8 - v * 1.5]; bl.data.pull = 1.1 + v * 1.5; }, onMiss: () => G.pig2.play('stumble') });
      await g.cinema(async () => {
        g.sound('boing'); g.sound('oink'); bl.show(false); G.pig.idle('cheer_loop'); G.pig3.idle('cheer_loop');
        shot(g, [10, 4, -2], [1, 3, 2], { fov: 55 }); weave = 0;
        G.pig2.play('flying_kick', { dur: 1 }); await g.arc(G.pig2, gm.at(0, -0.6, 0.2), 1, { height: 2, stay: true });
        K.bonk(g, gm); G.pig2.ride(gm, [0, -0.7, 0.25], { pose: 'hang' }); gm.play('hit');
        g.cam.frame(gm, 'full', { angle: 0.5 }); await say(g, 'launch.2');
      }, { keepCamera: true });
      weave = 0.6;
      // Whirl Pinocchio.
      const pin = G.pinocchio; pin.place(s.at(1.5, 0, 0)); pin.mode = 'fixed';
      const str = K.rope(g, 'str', K.hand(s, 0.2, 0.7, 0.3), () => pin.chest, { n: 2, spread: 0.1, width: 0.012 });
      await g.cinema(async () => { await line(g, 'launch.3', 'medium', { from: gm }); });
      K.sway(g, s.pos, 6, 3, 2.6, { lookY: 1.5, arc: 0.2 });
      let spinA = 0, spinV = 2;
      const whir = g.every(dt => { spinA += spinV * dt; s.yaw = spinA; pin.pos = s.at(0, 1.2, 2.2); pin.yaw = spinA + 1.57; pin.roll = 1.2; });
      pin.idle('fly');
      await g.challenge('crank', { turns: 4, text: 'Whirl Pinocchio around!', label: 'Whirl', actor: s, pose: 'tug', sound: 'whoosh', update: p => { spinV = 3 + p * 10; } });
      whir(); pin.roll = 0; s.turn(gm, true); str.remove();
      await g.cinema(async () => {
        s.play('throw'); weave = 0; gm.place([-2, 4, 8, N]);
        say(g, 'launch.4'); g.sound('whoosh_heavy');
        shot(g, [9, 5, 0], pin, { fov: 55, track: true });
        const miss = [1.5, 5, 10]; await g.arc(pin, miss, 1, { height: 2, stay: true });
        await K.zap(g, gm, pin, { color: '#ffd0ff' });
        g.arc(pin, [4, 0, 6], 0.8, { height: 0.5, land: true }); await g.transform(pin, 'pinocchio:real', { dur: 1, color: '#ffd890' });
        pin.idle('idle'); pin.turn(s, true); pin.play('look_hands');
        await line(g, 'launch.5', 'medium', { angle: 0.3 });
        // She shakes the pig loose, into a lit window.
        const lady = npc(g, 'lady', 'townswoman:gala', 'window_e', { mode: 'fixed' });
        gm.play('kick'); const from = [...G.pig2.pos]; G.pig2.dismount(from); G.pig2.pos = from; G.pig2.mode = 'fixed';
        shot(g, [6, 7, -16], [11.5, 10.5, -32], { fov: 45 }); g.sound('oink'); g.sound('slide_whistle');
        await g.arc(G.pig2, [11.5, 9.5, -35], 1.3, { height: 4, stay: true }); G.pig2.show(false); lady.play('startle'); g.sound('crash', { pos: lady.pos }); g.fx('feathers', { pos: lady.chest, scale: 2 });
        await g.wait(0.7); lady.remove();
      });
      // The wolf steps up.
      air(); const wolf = G.wolf; wolf.place([-2, 0, 1, S]); gm.place([-2, 1.8, 8, N]); gm.turn(s, true);
      K.take(g, wolf, { control: 'none' }); g.banner('Huff and puff', 'as the Big Bad Wolf', 2);
      shot(g, [3, 2.5, -2], [-2, 2, 5], { fov: 50 });
      await say(g, 'wolf.1');
      await fill(g, { text: 'Hold {act} to draw an enormous breath', label: 'Inhale', bar: 'Lungful', color: '#a8d8ff', rate: 0.6, sound: 'breath', onStart: () => wolf.play('huff', { dur: 1.8 }) });
      await g.cinema(async () => {
        wolf.play('roar', { dur: 1.5 }); g.sound('howl'); g.sound('fire_whoosh', { rate: 0.6 }); g.fx('roar', { actor: wolf, dir: [0, 0.2, 1], scale: 2, radius: 10 }); g.fx('leaves', { pos: [-2, 2, 5], scale: 2 });
        gm.hold(null); gm.play('hit_heavy'); K.slide(g, gm, [-3, 3, 15], 1.2, { face: false, ease: 'out' });
        const wand = prop(g, 'wand', 'wand', K.tip(gm), { scale: 1.5 });
        say(g, 'wolf.2'); G.pig3.idle('idle'); G.pig3.place([2, 0, 3, W]);
        await g.arc(wand, G.pig3.chest, 1.2, { height: 3 }); wand.remove(); G.pig3.hold('wand'); g.sound('pickup');
        await g.until(() => !g.line, 2);
      });
    } },

    { id: 'keepaway', title: 'Keep It Away', film: [4566, 4589], stage: 'bal-court', async run(g) {
      const { C, s, f, c, d, gm, G } = cast(g, { clock: 6, gm: [-2, 0, 8, N], s: [-7, 0, 2, E], d: [0, 0, -7, S], f: [10, 0, -3, W], c: [11, 0, 6, W], gi: [6, 0, -4, W], opts: { control: 'none' } });
      g.music('showdown', { level: 1 });
      grounded(gm, [-1, 0, 8, N]); gm.hold(null); gm.emote('rage');
      G.pinocchio.wear('real'); G.pinocchio.place([8, 0, 6, W]); G.pig2.show(false);
      const pig = G.pig; pig.place([0, 0, 3, N]); pig.hold('wand');
      // First, run with it yourself.
      K.take(g, pig, { kit: ['sprint', 'dodge'], speed: 1.25, cam: { dist: 4.5, blend: 0 } });
      const B = K.banter(g); B('pass2.1');
      K.coins(g, [[0, 0, 0], [-5, 0, -3], [-3, 0, -8], [4, 0, -8]], 4, { kind: 'star' });
      await g.challenge('escape', { to: [5, 0, -9], r: 2.5, chasers: [{ actor: gm, weapon: null, type: 'chaser' }], speed: 4.6, text: 'Run! Keep the wand from the Godmother', label: 'Keep away', noFail: true, strikes: 3 });
      gm.emote('rage');
      // Then pass it round the ring.
      await K.dip(g, () => {
        K.take(g, s, { control: 'none' });
        const ringAt = i => [Math.sin(i * 1.2566) * 6.5, 0, Math.cos(i * 1.2566) * 6.5];
        [pig, d, G.gingy, s, G.wolf].forEach((a, i) => { a.place(ringAt(i)); a.turn([0, 0, 0], true); });
        gm.place([0, 0, 0, S]);
      }, 0.2);
      shot(g, [0, 11, -15], [0, 0.5, 0], { fov: 58 });
      // friends order chosen so the wand goes pig, Donkey, Gingy.
      const r = await g.challenge('keepaway', { holder: pig, friends: [d, s, G.gingy, G.wolf, pig], grabber: gm, item: 'wand', passes: 6, text: 'Pass the wand around!',
        // Over the thrower's shoulder, so each pass reads.
        onAim: (i, a, b) => { const y = K.yawTo(a.pos, b.pos), h = Math.max(1, a.height), sd = i % 2 ? 1 : -1; shot(g, K.offset(a.pos, y, sd * (0.8 + h * 0.5), h + 0.9, -(2.2 + h)), mix(a.chest, b.chest, 0.55), { fov: 55, blur: 0.1, blend: i ? 0.35 : 0 }); },
        onPass: (i, a, b) => { if (i === 0) B('pass.1', 'pass.2'); if (i === 3) B('pass2.3'); g.fx('glitter', { actor: b, scale: 0.8 }); } });
      await B.done(3);
      // The mice were never going to catch it.
      const mice = [G.mouse, G.mouse2, G.mouse3]; mice.forEach((m, i) => m.place([5 + i * 0.4, 0, 4, -2.4]));
      await g.cinema(async () => {
        const h = r.holder; h.hold(null); h.play('throw');
        const wand = prop(g, 'wand', 'wand', h.chest, { scale: 1.5 });
        shot(g, [3.5, 0.8, 1.5], [5.4, 0.3, 4], { fov: 45 });
        say(g, 'pass2.2'); await g.arc(wand, [5.8, 0, 4.6], 0.9, { height: 1.5 }); g.sound('impact_wood');
        await g.until(() => !g.line, 3);
        G.pinocchio.place([7.5, 0, 5.5, -1.8]); g.cam.frame(G.pinocchio, 'medium');
        const l = say(g, 'pass.3'); await g.wait(Math.min(1.2, g.lineDur(g.lineDef('pass.3')) * 0.6));
        g.fx('wand_bolt', { pos: wand.pos, to: G.pinocchio.chest, color: '#ffd0ff' }); g.sound('zap');
        await g.transform(G.pinocchio, 'pinocchio:puppet', { dur: 0.8 }); await l; wand.remove();
      });
      // Scramble.
      const wand = prop(g, 'wand2', 'wand', [0, 0, 6], { scale: 2 }); const glow = g.emit('sparkles', { pos: [0, 0.4, 6], color: VIOLET });
      await K.dip(g, () => { s.place([-8, 0, -4, 0.7]); gm.place([8, 0, -3, -0.6]); for (const a of [pig, G.wolf, G.gingy]) a.place(a.at(0, 0, -3)); d.place([-9, 0, 8, 1.8]); }, 0.2);
      g.setControl('free'); g.abilities('run'); K.back(g);
      B('pass.4');
      gm.go([0.6, 0, 6], { speed: 4.2 });
      // She always gets a hand on it at the same moment.
      const pace = g.every(() => { if (gm.trip) gm.trip.speed = clamp(flatDist(gm.pos, wand.pos) / Math.max(0.3, flatDist(s.pos, wand.pos) / 7), 2, 9); });
      await g.reach([0, 0, 6], { text: 'Race her to the wand!', r: 1.5 });
      pace(); glow.stop(); wand.remove(); gm.halt(); gm.place([0.7, 0, 6.2]); s.place([-0.6, 0, 5.8]); K.face(s, gm); gm.hold('wand');
      g.setControl('none'); s.idle('tug'); gm.idle('tug'); two(g, s, gm, { dist: 4 });
      await g.challenge('tug', { text: 'Wrest the wand away!', label: 'Yank', start: 0.35 });
      await g.cinema(async () => {
        s.idle('idle'); gm.idle('idle'); gm.hold(null); s.play('uppercut'); gm.play('stagger');
        const w3 = prop(g, 'wand3', 'wand', gm.chest, { scale: 1.5 });
        const p = npc(g, 'puss', [-9, 0, 12, 1.5]);
        shot(g, [2, 3, -4], [-4, 3, 8], { fov: 55 });
        d.run([-4, 0, 9], { speed: 9 }); p.run([-4.5, 0, 9.5], { speed: 9 });
        await g.arc(w3, [-4, 4, 9], 1.2, { height: 4 });
        d.place([-4, 0, 9, 2.6]); s.place([1.5, 0, 4.5]); gm.place([3, 0, 5.5]); s.turn(d, true); gm.turn(d, true); p.ride(d, 'head', { pose: 'idle' }); w3.remove(); p.hold('wand');
        g.music('swashbuckle', { level: 0.8 }); g.sound('sting');
        shot(g, d.at(1.5, 1.9, 4.2), d.at(0, 2.0, 0.8), { fov: 42 });
        await say(g, 'pass.5'); await say(g, 'pass.6', { move: 'flourish' });
      });
    } },

    { id: 'kiss', title: 'The Kiss', film: [4589, 4621], stage: 'bal-court', async run(g) {
      const { C, k, q, s, f, c, d, gm, G } = cast(g, { clock: 4, hero: BRIDE, s: [-5, 0, -6, 0.8], f: [2, 0, 2, -2.2], c: [5, 0, 5, -2.4], d: [-6, 0, 6, 2], gm: [-1, 0, 7, N], opts: { control: 'none' } });
      grounded(gm); gm.hold(null); const p = npc(g, 'puss', d.pos, { held: { hand_r: 'wand' } }); p.ride(d, 'saddle');
      g.music('tension', { level: 0.7 });
      await g.cinema(async () => {
        await line(g, 'kiss.1', 'close', { from: c, move: 'point' });
        await c.run(f.at(0, 0, 0.6), { timeout: 2 }); c.place([...f.at(0, 0, 0.55)]); K.face(c, f);
        two(g, f, c, { dist: 3 }); c.play('kiss', { dur: 2 }); g.music('none', { fade: 0.1 }); await g.wait(0.7);
        g.cam.frame(s, 'medium', { from: f }); s.play('kneel_down'); await say(g, 'kiss.2'); s.idle('kneel'); s.stopMove();
        shot(g, [-5, 1.8, -3], [-9.5, 1.5, -5.2], { fov: 40 }); k.emote('fear'); q.emote('shock'); await g.wait(1.2);
        g.cam.frame(gm, 'close'); gm.emote('smirk'); await g.wait(1);
        // A long, uncertain beat.
        g.music('romance', { level: 0.3 }); f.place([...c.at(0, 0, 0.8)]); f.turn(c, true);
        f.emote('surprise'); g.cam.frame(f, 'close', { from: c }); await g.wait(1.4);
        f.emote('love', 0.7); c.play('give'); await g.wait(1.2);
        g.cam.frame(c, 'close', { from: f }); c.emote('smirk'); await g.wait(1);
      }, { keepCamera: true });
      two(g, f, c, { dist: 2.6 });
      await fill(g, { text: 'Hold {act} to take his face in your hands…', label: 'Caress', bar: 'True feelings', color: '#ff7eb6', rate: 0.7, sound: 'shimmer', onStart: () => f.play('reach', { dur: 1.5 }) });
      await g.timing({ label: 'HEADBUTT!', window: 2, slow: 0.35 });
      await g.cinema(async () => {
        g.music('none', { fade: 0.05 }); f.emote('rage');
        say(g, 'kiss.3'); f.play('headbutt', { dur: 0.7 }); await g.wait(0.3);
        K.bonk(g, c, { fx: 'hit_heavy', sound: 'punch_heavy', shake: 0.7, stop: 0.15, scale: 1.5 }); g.sound('bonk'); g.slowmo(0.35, 0.6);
        c.play('ko'); g.arc(c, c.at(0, 0, -1.5), 0.5, { height: 0.3, face: false }); g.fx('stars', { actor: c, dur: 3 });
        C.crowd.mood('gasp'); g.sound('crowd_gasp'); await g.wait(1.5);
      });
      f.emote('smile'); s.idle('idle'); s.stopMove(); g.music('romance', { level: 0.5 });
      g.setControl('free'); K.back(g);
      s.walk([-3, 0, -3.5]);
      // A parting word for the flattened prince, for anyone petty enough.
      f.place([...f.at(1.5, 0, 0)]);
      const offS = K.secret(g, c, 'Nudge the prince', 'He loosened it for you', 'xcharm.1', { r: 1.3 });
      K.coins(g, [f.pos, [-3, 0, -3.5]], 4, { kind: 'heart' });
      await g.reach(s, { text: 'Go to Shrek', r: 1.6 });
      offS();
      await g.cinema(async () => {
        s.halt(); s.place([...f.at(0, 0, 1.5)]); K.face(s, f); K.cheat(g, s, f);
        await scene(g, ['kiss.4', 'kiss.5'], { '*': 'close' });
      });
    } },

    { id: 'blast', title: 'No Happy Endings', film: [4621, 4660], stage: 'bal-court', async run(g) {
      const { C, k, q, s, f, c, d, gm, G } = cast(g, { clock: 2, s: [-0.6, 0, -1, 1.2], f: [0.6, 0, -0.6, -1.9], c: [4, 0, 3, W], d: [-5, 0, 4, 1.8], gm: [-4, 0, 6, 2.6], opts: { control: 'none' } });
      grounded(gm); gm.hold(null); K.face(s, f);
      const p = npc(g, 'puss', [3, 0, 5, W], { held: { hand_r: 'wand' } });
      c.idle('knocked_out');
      g.music('tension', { level: 0.6 });
      await g.cinema(async () => {
        gm.turn(k, true); await line(g, 'wrong.1', 'medium', { from: k, move: 'point' });
        await line(g, 'wrong.2', 'close', { from: gm, move: 'shrug' });
        if (g.memo.balTea) g.toast(g.memo.balTea === 2 ? 'He remembered what Fiona loved about Shrek.' : 'He only ever wanted her safe and happy.', 3);
        // Charming crawls for the wand.
        c.idle('idle'); c.place([3.6, 0, 4.4]); c.turn(p, true); shot(g, [1, 1.2, 2.5], [3.3, 0.8, 4.7], { fov: 45 });
        c.play('grab'); await g.wait(0.3); p.hold(null); c.hold('wand'); p.play('startle');

        c.play('throw'); const l = say(g, 'wrong.3'); c.hold(null);
        const w = prop(g, 'wand', 'wand', c.chest, { scale: 1.5 }); await g.arc(w, K.tip(gm), 0.8, { height: 2 }); w.remove(); gm.hold('wand'); await l;
        await line(g, 'wrong.4', 'close', { from: gm });
        g.music('showdown', { level: 1 }); aloft(gm); gm.emote('rage');
        K.fly(gm, [0, 5, 10, N], 5); g.emit('magic_aura', { actor: gm, color: VIOLET, scale: 2 });
        shot(g, [0, 1.5, 0], [0, 6, 10], { fov: 50 }); await say(g, 'blast2.1', { move: 'cast' });
      });
      // Weather her fury.
      g.setControl('free'); g.abilities(['sprint', 'dodge']); K.back(g, { yaw: S }); gm.turn(s);
      f.follow(s, { gap: 2.5 }); for (const a of [c, p, d, ...G.all, G.gingy]) a.run(K.clear(g, [a.pos[0] * 1.6 + (a.pos[0] < 0 ? -4 : 4), 0, -12]));
      const B = K.banter(g); B('blast2.2', 'blast2.3');
      // First drive her down out of the sky.
      gm.pos = [0, 1.2, 8]; gm.turn(null);
      await K.brawl(g, { text: 'Stand up to the Fairy Godmother! Strike her spells back at her', allies: [], failText: 'The Godmother got the last word.',
        foes: [{ type: 'godmother_boss', actor: gm, boss: true, hp: 900, floor: 0.3, name: 'Fairy Godmother', onPhase: (g, a, ph) => { if (ph === 1) for (const x of [-6, 6]) { K.poof(g, [x, 1, 6], { fx: 'conjure', color: VIOLET }); g.play.addFighter({ type: 'henchman', at: [x, 0, 6], hp: 70 }, 50 + x); } } }],
        until: (g, F) => K.low(gm, 0.3) });
      for (const e of g.play.foes) e.remove();
      aloft(gm); gm.hold('wand'); gm.emote('rage'); gm.stopMove(); await K.fly(gm, [0, 5, 10, N], 10); gm.turn(s);
      g.abilities(['sprint', 'dodge']);
      let zapT = 0;
      await g.challenge('dodge', { dur: 10, area: [0, 0, 9], kind: 'magic', color: VIOLET, from: [0, 6.5, 10], text: "Survive the Godmother's fury!", label: 'Hold on', r: 2.2, rate: 0.9, extra: 2, warnSound: 'wand', failText: 'Zapped into next Tuesday! Keep dodging.',
        update: (st, dt) => { if ((zapT -= dt) <= 0) { zapT = 0.9; gm.play('cast', { dur: 0.6 }); } } });
      B.stop(); f.leader = null;
      await K.dip(g, () => { s.place([-0.5, 0, 0, S]); f.place([0.5, 0, -0.2, S]); gm.place([0, 4, 10, N]); k.place([-7, 0, 1, E]); q.place([-10, 0, -2, E]); g.setControl('none'); }, 0.2);
      await g.cinema(async () => {
        shot(g, [1, 4.5, 6.5], gm, { fov: 40 }); await say(g, 'blast.1');
        g.grade({ vignette: 0.5 }); push(g, [0.5, 5, 7], gm.eye, 3, 0.3, { fov: 36 }); await say(g, 'blast.2', { move: 'cast' });
      }, { keepCamera: true });
      two(g, f, s, { side: -1, dist: 4, angle: 0.6 });
      await g.timing({ action: 'dodge', label: 'Push Fiona clear!', window: 1.8, slow: 0.25 });
      await g.cinema(async () => {
        s.play('shove'); g.sound('whoosh'); f.play('knockdown'); await g.arc(f, [3.5, 0, -1], 0.5, { height: 0.3, face: false }); if (f.move) f.move.t = Math.max(f.move.t, f.move.dur * 0.6);
        g.music('sacrifice', { level: 0.9 });
        gm.play('cast', { dur: 2 }); g.sound('beam'); g.fx('wand_beam', { pos: K.tip(gm), to: [0, 1.2, 4], color: VIOLET, dur: 2 });
        await line(g, 'blast.4', 'close', { angle: 0.5 });
      });
      // Harold's moment.
      K.take(g, k, { kit: ['sprint'], cam: { dist: 5, yaw: E } }); f.stopMove(); f.idle('kneel'); f.turn(s, true);
      g.slowmo(0.5); k.timeScale = 1.8;
      say(g, 'blast.3');
      const beam = g.emit('magic_aura', { pos: [0, 1.3, 3], color: VIOLET, scale: 1.5 });
      g.goal('Get between the beam and Shrek!', [-0.3, 0, 1.5]);
      await g.task((dt, rdt, t) => g.near([-0.3, 0, 1.5], 1.8) || t.real2 > 6 || ((t.real2 = (t.real2 || 0) + rdt), false), { kind: 'reach', bot: (i, t) => g.botWalk([-0.3, 0, 1.5], t) });
      g.goal(''); g.slowmo(1); k.timeScale = 1; beam.stop();
      await g.cinema(async () => {
        k.place([-3, 0, 1.5, E]);
        shot(g, [6, 2, 6], [-0.5, 1.5, 1.5], { fov: 50 });
        const l = say(g, 'blast.5'); g.slowmo(0.4, 1.2);
        k.play('leap', { dur: 1.2 }); await g.arc(k, [-0.4, 0.4, 1.6], 0.8, { height: 0.8, stay: true }); k.turn(gm, true);
        g.fx('wand_beam', { pos: K.tip(gm), to: k.chest, color: VIOLET, dur: 1.5 }); g.sound('beam'); g.flash(0.6, [0.8, 0.6, 1]); g.shake(0.6);
        await g.wait(0.5);
        shot(g, [-8, 3, -3], [0, 3, 6], { fov: 55 });
        g.fx('reflect_beam', { pos: k.chest, to: gm.chest, color: VIOLET, dur: 1.5 }); g.sound('zap'); g.sound('impact_metal');
        await g.wait(0.5); await l;
        k.show(false); g.fx('smoke_puff', { pos: k.chest, scale: 2 }); const armor = prop(g, 'armor', 'armor', [-0.4, 0, 1.6, 0.5]); g.sound('impact_metal', { vol: 0.6 });
        gm.play('zapped'); g.fx('magic_burst', { actor: gm, color: VIOLET, scale: 2 });
        await K.slide(g, gm, [0, 1, 13], 0.8, { face: false, ease: 'out' });
        g.music('none', { fade: 1 }); g.grade({ vignette: 0 });
        for (const e of [...g.emitters.values()]) if (!e.o.fixed) e.stop();
        await g.wait(0.8); g.cam.frame(gm, 'medium', { angle: 0.2 }); gm.play('look_hands', { dur: 1 }); await g.wait(0.8);
        await say(g, 'blast.6');
      });
    } },
  ],
};
