import lines from './lines/tiger.js';
import * as k from './kit.js';
import { photo } from './photos.js';

const V = { variant: 'wrecked' };
const bathdoor = (g, v) => { const d = g.things.get('bathdoor'); if (d) d.open = v; return d; };

export default {
  id: 'tiger', lines, places: ['villa', 'corridor', 'elevator', 'outskirts'], cast: [...k.castOf('rough'), ...k.castOf('lost', 'phil', 'stu', 'alan', 'doug'), 'tiger', 'oddball', 'chicken'], props: ['classic', 'covered_cart'],
  clues: [
    { id: 'cargo', title: 'One sleeping tiger', text: 'The Champ’s cat is fed, sedated and headed home in Sid’s back seat.', time: '??:??', scene: 3 },
  ],
  photos: [photo('kitty')],
  scenes: [
    { id: 'steak', title: 'Rock, paper, scissors', place: 'villa', with: V, script: [1923, 1939], film: [3667, 3712], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [4.7, 0, 2.6, 1.6], 'rough', { spots: [[6.1, 0, 2.7, -1.6], [4.6, 0, 1.2, 0.8]], swap: false, still: true });
      f.alan.mark('bruise'); f.alan.setPose('dazed'); bathdoor(g, 0);
      const steak = k.item(g, 'steak', 'steak', [5.4, 1.12, 4.2], { scale: 1.4 });
      k.open(g, 'sneak', 'Forty minutes on the clock');
      await k.talk(g, 'rps');
      await g.play('fiddle', { kind: 'rps', lose: true, with: f.phil, label: 'Loser feeds the tiger' });
      await k.talk(g, 'lost');
      f.phil.turn([5.4, 0, 4.2]); f.phil.hold('pepper');
      await k.talk(g, 'pepper');
      k.cam(g, [5.4, 2.1, 3.5], [5.4, 1.1, 4.2], { fov: 40 });
      await g.play('timing', { rounds: 3, label: 'Grind pepper', text: 'Help season the steak', sound: 'crunch', onHit: () => g.effect('puff', { pos: [5.4, 1.2, 4.2], scale: 0.2, color: 0x222222 }) });
      f.phil.hold(null);
      await g.play('fiddle', { kind: 'pour', steps: 1, label: 'Add the vet’s drops', verb: 'Drip', text: 'Prepare the steak' });
      await g.cut(async () => { await k.talk(g, 'drops'); steak.remove(); f.stu.hold('steak'); });
    } },

    { id: 'feed', title: 'Here, kitty', place: 'villa', with: V, script: [1940, 1952], film: [3712, 3744], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [4.2, 0, 1.5, 2.6], 'rough', { spots: [[-1.6, 0, 3.2, 1.8], [-1.2, 0, 4.0, 2.0]], swap: false, still: true });
      f.stu.hold('steak'); bathdoor(g, 0);
      const t = g.add('tiger', [10.2, 0, -2.6, k.W], { pose: 'lie' });
      k.open(g, 'sneak');
      g.photo('kitty', [-5.5, 0, 3.2]);
      await g.reach([5.6, 0, -2.5], { text: 'Approach the bathroom', r: 1.2 });
      g.gaitLimit = 'sneak'; f.stu.gait = 'sneak';
      await g.use('bath_door', 'Ease the door open', { text: 'Open the bathroom door' });
      await k.door(g, 'bathdoor', 1, 1.4); g.sound('tiger_growl', { at: t });
      const hb = g.hum('heartbeat', { vol: 0.6 });
      await g.reach([7.9, 0, -2.5], { text: 'Creep inside', r: 0.7 });
      t.setPose('idle');
      f.stu.place([7.9, 0, -2.5, k.E]);
      k.cam(g, [9.6, 1.5, -3.3], [7.9, 1.5, -2.5], { fov: 40 }); await k.over(g, 'feed');
      k.cam(g, [7.6, 2.3, -1.3], [9.5, 0.3, -2.7], { fov: 55, push: 0 });
      await g.play('toss', { cam: false, item: 'steak', at: [9.4, 0, -2.6], up: 0.05, from: f.stu, label: 'Toss steak', text: 'Toss the steak to the tiger' });
      const s = k.item(g, 'steak2', 'steak', [9.4, 0.02, -2.6], { scale: 1.4 });
      await g.cut(async () => {
        k.cam(g, [7.6, 1.0, -1.4], [10, 0.8, -2.6], { fov: 50 });
        t.play('roar'); g.sound('tiger_roar', { at: t }); g.shake(0.6); await k.wait(g, 0.9);
      });
      hb.stop(); g.gaitLimit = null; f.stu.gait = 'run_panic'; g.music('panic', { energy: 1 });
      k.bg(g, 'flee');
      await g.reach([-1.5, 0, 2.6], { text: 'Run!', r: 1.6 });
      f.stu.gait = ''; t.setPose('eat');
      await g.cut(async () => {
        k.door(g, 'bathdoor', 0, 0.25); g.music('none'); s.remove();
        k.put(g, { stu: [-0.6, 0, 2.6, -1.2], phil: [-1.8, 0, 3.0, 1.6], alan: [-1.4, 0, 4.0, 2.6] });
        await k.wait(g, 0.8); await k.talk(g, 'wait');
      });
    } },

    { id: 'lullaby', title: 'A song for the tiger', place: 'villa', with: V, script: [1953, 1972], film: [3744, 3808], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'piano', 'rough', { swap: false, still: true });
      k.sit(f.stu, [-5, 0, -2.15, k.N], 'sit_piano', 0.5); k.sit(f.phil, 'sofa_w', 'sit_slump'); k.sit(f.alan, 'sofa_e', 'sit_slump');
      bathdoor(g, 0);
      const t = g.add('tiger', [9.8, 0, -2.6, k.W], { pose: 'lie' });
      k.open(g, 'none'); g.sound('piano_chord');
      const home = () => { g.look('villa_wreck'); g.grade({ mono: 0 }, true); k.cam(g, [-3.3, 1.6, -2.9], [-5, 1.2, -2.15], { fov: 40, sec: 5 }); };
      home();
      // Monochrome flashes of the night before, staged in the same room.
      const ghosts = ['phil', 'stu', 'alan', 'doug'].map((w, i) => g.add('m_' + w, `${w}:night`, [i - 1.5, 0, -3.2, 0], { visible: false, solid: false }));
      const flashes = [
        { at: [[-1.2, -3.4], [-0.4, -3.8], [0.4, -3.8], [1.2, -3.4]], pose: 'cheer', hold: 'shot_glass', cam: [[0, 1.5, -0.6], [0, 1.4, -3.6]] },
        { at: [[-1, -2.4], [1, -2.4], [0, -3.4], [0.2, -1.6]], pose: 'dance_silly', hold: 'champagne', cam: [[2.4, 1.2, -0.8], [0, 1.2, -2.6]] },
        { at: [[4.6, -1.5], [5.2, -0.4], [4.4, 0.6], [5.6, 0.8]], pose: 'laugh_loop', hold: 'chips', cam: [[1.8, 1.6, 1.8], [5, 1.3, -0.3]] },
      ];
      let n = 0, busy = false;
      const off = g.on('line', e => {
        n++; if (n % 2 || busy || g.quick) return; busy = true;
        const F = flashes[(n / 2 - 1) % flashes.length];
        g.side(async () => {
          await g.wait(1.2);
          ghosts.forEach((a, i) => { a.place([F.at[i][0], 0, F.at[i][1], (i - 1.5) * -0.4]); a.setPose(F.pose); a.hold(i % 2 ? null : F.hold); a.show(); });
          g.look('flashback'); g.grade({ mono: 1 }, true); g.flash(0.4); k.cam(g, ...F.cam, { fov: 45, sec: 2 });
          await g.wait(k.K.flashSec);
          ghosts.forEach(a => a.hide()); home(); busy = false;
        });
      });
      await g.play('rhythm', { song: 'lullaby', lines: 'song', lanes: 2, names: ['Low', 'High'], sound: 'piano_chord', text: 'Play the tiger to sleep' });
      off(); await g.until(() => !busy, 4); ghosts.forEach(a => a.remove()); home();
      await g.cut(async () => {
        k.cam(g, [8, 1.2, -1.6], [9.8, 0.6, -2.6], { fov: 48 });
        t.setPose('sleep'); g.sound('body_fall', { at: t }); g.shake(0.3); g.music('none'); await k.wait(g, 1.2);
        g.sound('tiger_snore', { at: t });
        home(); await k.talk(g, 'thud', { cam: false });
      });
    } },

    { id: 'haul', title: 'Precious cargo', place: 'corridor', script: [1973, 1981], film: [3808, 3822], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [0, 0, -9.5, k.S], 'rough', { spots: [[-0.8, 0, -8.6, k.S], [0.8, 0, -8.6, k.S]], swap: false });
      const cart = g.thing('cart', { model: 'covered_cart', at: [0, 0, -8, k.S] });
      k.open(g, 'sneak'); g.sound('tiger_snore', { at: cart });
      k.bg(g, 'haul.1');
      await g.play('haul', { thing: cart, path: [[0, 0, 4], [0, 0, 17.5]], direct: true, crew: [f.stu, f.alan], label: 'Roll gently', meter: 'Tiger stirring', warn: 'tiger_growl', bump: 'bump', oops: 'The tiger stirred! Hold still.', text: 'Wheel the tiger to the elevator', speed: 1.8,
        onStep: (g, s) => { f.stu.pos[0] = -0.95; f.alan.pos[0] = 0.95; f.stu.pos[2] = cart.pos[2] - 2.0; f.alan.pos[2] = cart.pos[2] - 2.4; },
        onWarn: () => g.effect('puff', { at: cart, scale: 0.4 }) });
      g.clue('cargo');
      await g.cut(async () => { g.sound('elevator'); g.things.get('liftdoors')?.tween({ open: 1 }, 1); k.cam(g, [1.0, 2.3, 14.5], [0, 1.1, 19], { fov: 55 }); await k.talk(g, 'haul.2', { cam: false }); });
    } },

    { id: 'elevator', title: 'Going down', place: 'elevator', script: [1982, 2006], film: [3822, 3828], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [0.85, 0, 0.2, -1.9], 'rough', { spots: [[-0.85, 0, 0.75, 2.8], [0.85, 0, 0.85, -2.8]], swap: false, still: true });
      const cart = g.thing('cart', { model: 'covered_cart', at: [-0.55, 0, -0.25, 0] });
      f.phil.place([-0.2, 0, 0.9, k.N]); f.stu.place([0.9, 0, 0.75, -2.6]); f.alan.place([0.35, 0, 0.85, k.N]);
      for (const a of f.all) a.solid = false;
      const doors = g.things.get('doors'); if (doors) doors.open = 0;
      const view = () => k.cam(g, [1.15, 2.45, -1.1], [-0.1, 1.15, 0.6], { fov: 70, push: 0, blur: 0 });
      k.open(g, 'lounge'); view();
      let o;
      await g.cut(async () => {
        view(); await k.wait(g, 1); g.sound('elevator'); doors?.tween({ open: 1 }, 0.8);
        o = g.add('oddball', 'out'); await o.walk([0.45, 0, -0.25, -2.9], { speed: 1.6, direct: true, limit: 3 });
        doors?.tween({ open: 0 }, 0.8);
        await k.talk(g, 'lift', { cam: false });
      }, { keepCam: true });
      view(); g.sound('tiger_growl', { vol: 0.5 });
      await g.play('bluff', { with: o, label: 'Curiosity', start: 0.35, rounds: [
        { ask: 'lump.a', options: [{ line: 'lump.b', heat: 0.3, reply: 'lump.br' }, { line: 'lump.c', heat: -0.15, need: 'stu', reply: 'lump.cr' }, { line: 'lump.d', heat: -0.05, need: 'alan', reply: 'lump.dr' }] },
        { ask: 'lump.e', options: [{ line: 'lump.f', heat: -0.2, need: 'alan', reply: 'lump.fr' }, { line: 'lump.g', heat: 0.3, reply: 'lump.gr' }] },
      ], onEach: () => { g.sound('tiger_snore', { vol: 0.6 }); cart.roll = 0.03; cart.tween({ roll: 0 }, 0.5); } });
      await k.nerve(g, { text: 'Keep a straight face', label: 'Act natural', sec: 3.5 });
      g.sound('elevator'); doors?.tween({ open: 1 }, 0.8); await k.wait(g, 0.8);
    } },

    { id: 'comet', title: 'Waiting for a comet', place: 'outskirts', with: { variant: 'night' }, script: [2007, 2038], film: [3828, 3905], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'rough', { lane: 1, z: -180, seats: ['phil', 'alan', 'stu'] });
      const t = g.add('tiger', f.car.pos); f.car.seat(t, 3); t.mount(f.car, [0.35, 0.4, -1.0], k.E);
      k.open(g, 'lounge');
      await g.play('drive', { car: f.car, to: [5.5, 0, -690], careful: true, bumps: 3, traffic: 0.25, hazards: 0, maxSpeed: 22, lines: 'comet', text: 'Drive gently. Don’t wake the tiger',
        onBump: () => g.sound('tiger_growl'), stop: true });
      await g.cut(async () => {
        t.setPose('idle'); g.music('panic', { energy: 1 }); g.sound('tiger_roar'); g.shake(0.8);
        k.mount(g, f.car, 'hood'); t.play('roar');
        await k.talk(g, 'wake', { cam: false });
        g.sound('skid'); g.cam.sway = 3;
      }, { keepCam: true });
      await k.press(g, 'Bail out!', { kind: 'mash', count: 6 });
      g.cam.sway = 0;
      await g.cut(async () => {
        const z = f.car.pos[2]; f.car.place([6.4, 0, z, k.N + 0.15]); f.car.state = 'wrecked'; f.car.doors = 1;
        k.alight(g, f.car); t.mount(f.car, [0, 0.45, -0.6], 0); t.setPose('idle');
        k.put(g, { phil: [10, 0, z + 1], stu: [10.8, 0, z - 0.6], alan: [10.4, 0, z + 2.6] }, f.car);
        g.sound('car_door'); g.sound('horn'); f.car.doors = 0;
        f.phil.wear('scratched');
        await k.talk(g, 'bail', { shots: ['medium', 'close', 'group'] });
        t.play('roar'); g.sound('tiger_roar', { at: t }); for (const a of f.all) a.play('recoil');
        await k.wait(g, 1);
      });
    } },

    { id: 'push', title: 'The last mile', place: 'outskirts', with: { variant: 'night' }, script: [2039, 2049], film: [3905, 3927], async run(g) {
      const c = k.car(g, 'car', 'classic', [6, 0, -700, k.N], 'wrecked', { lights: true });
      const t = g.add('tiger', c.pos); t.fixed = true; t.solid = false; t.setPose('lie'); t.mount(c, [0, 0.45, -1.0], k.E);
      const f = k.crew(g, ['phil', 'alan', 'stu'], [9.6, 0, -698.4, k.W], 'hurt', { spots: [[10.2, 0, -700, k.W], [10.8, 0, -697.2, k.W]], swap: false, still: true });
      k.look(f.all, [10.2, 0, -698.5], true);
      k.open(g, 'sneak');
      await g.cut(async () => {
        await k.talk(g, 'steer');
        await k.ask(g, 'Get Alan to the wheel', [['shine.a', null, { need: 'stu', good: true }], ['shine.b', null, { need: 'phil', good: true }]]);
        await k.talk(g, 'shine.r');
      });
      g.music('caper', { energy: 0.6 });
      g.after(g.quick ? 0 : 2, () => k.bg(g, 'push'));
      await g.play('push', { car: c, pushers: [f.alan, f.phil, f.stu], distance: 40, heaves: 12, text: 'Push the car to the Champ’s gate' });
      await k.quiet(g, 4);
      await g.fadeOut(0.6);
    } },
  ],
};
