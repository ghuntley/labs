import lines from './lines/tiger.js';
import * as k from './kit.js';
import { photo } from './photos.js';

const V = { variant: 'wrecked' };
const bathdoor = (g, v) => { const d = g.things.get('bathdoor'); if (d) d.open = v; return d; };
const STEAK = [5.5, 1.105, 4.08];
// Empty bottles that skitter away underfoot.
const bottles = (g, at) => k.loose(g, { what: ['bottle_empty', 'soda', 'beer'], n: at.length, at: at.map(([x, z]) => [x, 0.02, z]), rest: true, lie: true });

export default {
  id: 'tiger', lines, places: ['villa', 'corridor', 'elevator', 'outskirts'], cast: [...k.castOf('rough'), ...k.castOf('lost', 'phil', 'stu', 'alan', 'doug'), 'tiger', 'oddball', 'chicken'], props: ['classic', 'covered_cart'],
  clues: [
    { id: 'cargo', title: 'One sleeping tiger', text: 'The Champ’s cat is fed, sedated and headed home in Sid’s back seat.', time: '??:??', scene: 3 },
  ],
  photos: [photo('kitty')],
  scenes: [
    { id: 'steak', title: 'Rock, paper, scissors', place: 'villa', with: V, script: [1923, 1939], film: [3667, 3712], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [4.5, 0, 2.5, 1.5], 'rough', { spots: [[5.9, 0, 2.6, -1.6], [5.1, 0, 1.2, 0.1]], swap: false, still: true });
      f.alan.mark('bruise'); f.alan.setPose('dazed'); bathdoor(g, 0);
      k.item(g, 'plate', 'plate', STEAK, { scale: 1.2 });
      const steak = k.item(g, 'steak', 'steak', [STEAK[0], STEAK[1] + 0.02, STEAK[2], 0.4], { scale: 1.2 });
      k.prop(g, 'vetkit', 'vetkit', [4.6, 1.105, 4.3, 2.8], [0.4, 0.28, 0.16]);
      k.open(g, 'sneak', 'Forty minutes on the clock');
      await k.talk(g, 'rps');
      await g.play('fiddle', { kind: 'rps', lose: true, with: f.phil, label: 'Loser feeds the tiger', view: g => k.frame(g, f.stu, 'two', { with: f.phil, force: true, yaw: 0.1, lift: k.K.menuLift }) });
      await k.talk(g, 'lost', { with: { phil: f.stu }, shots: ['close', 'close', 'two', 'medium'] });
      k.put(g, { phil: [5.75, 0, 3.4, -0.9], stu: [4.6, 0, 3.0, 1.2] }); f.phil.hold('pepper');
      await k.talk(g, 'pepper', { turn: false, with: { phil: f.stu }, by: { 'pepper.1': [[5.9, 1.65, 2.2], [4.6, 1.5, 3.0], 36], 'pepper.2': [[4.9, 1.65, 1.9], [5.75, 1.5, 3.4], 36] } });
      f.phil.turn(STEAK, true);
      const close = [[5.2, 1.75, 3.55], [STEAK[0], 1.1, STEAK[2]], 38]; k.cam(g, close[0], close[1], { fov: 38, push: 0 });
      await g.play('timing', { rounds: 3, label: 'Grind pepper', text: 'Help season the steak', sound: 'crunch', onHit: () => g.effect('puff', { pos: [STEAK[0], 1.2, STEAK[2]], scale: 0.15, color: 0x222222 }) });
      f.phil.hold(null);
      await g.play('fiddle', { kind: 'pour', steps: 1, label: 'Add the vet’s drops', verb: 'Drip', text: 'Prepare the steak', view: close, onHit: () => g.effect('splash', { pos: [STEAK[0], 1.15, STEAK[2]], scale: 0.15, color: '#a0e0c0' }) });
      await g.cut(async () => { f.phil.turn(f.stu, true); steak.remove(); f.phil.hold('steak'); await k.talk(g, 'drops'); await k.give(g, f.phil, f.stu, 'steak'); });
    } },

    { id: 'feed', title: 'Here, kitty', place: 'villa', with: V, script: [1940, 1952], film: [3712, 3744], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [4.4, 0, 1.8, 2.9], 'rough', { spots: [[-1.9, 0, 2.9, 1.9], [-1.3, 0, 4.0, 2.2]], swap: false, still: true });
      f.stu.hold('steak'); bathdoor(g, 0);
      const t = g.add('tiger', [10.4, 0, -1.9, -1.85], { pose: 'lie' });
      bottles(g, [[4.6, 0.6], [5.0, -1.4], [3.4, -2.4], [1.2, -1.6], [-1.4, 0.4]]);
      k.open(g, 'sneak');
      g.photo('kitty', [-5.5, 0, 3.2]);
      k.roam(g, { zones: [{ area: [3.8, -5, 7.1, 5], yaw: 2.75, dist: 4, up: 0.8, fov: 50, box: [3.9, -4.5, 6.6, 3.6] }, { area: [-7, -5, 7.1, 5], yaw: 1.9, dist: 4.6, up: 0.9, fov: 50, box: [-6.6, -4.5, 6.6, 4.7] }, { yaw: 1.9, dist: 3, up: 0.6, fov: 58, box: [5, -3.2, 10.3, -1.2] }] });
      await g.reach([5.6, 0, -2.5], { text: 'Approach the bathroom', r: 1.2 });
      g.gaitLimit = 'sneak'; f.stu.gait = 'sneak';
      await g.use('bath_door', 'Ease the door open', { text: 'Open the bathroom door' });
      await k.door(g, 'bathdoor', 1, 1.4); g.sound('tiger_growl', { at: t });
      const hb = g.hum('heartbeat', { vol: 0.6 });
      await g.reach([7.9, 0, -2.5], { text: 'Creep inside', r: 0.7 });
      t.setPose('idle'); t.watch(f.stu);
      f.stu.place([8.0, 0, -2.6, 1.9]);
      k.cam(g, [9.8, 1.45, -3.5], [8.0, 1.4, -2.6], { fov: 42 }); await k.over(g, 'feed');
      const drop = [9.1, 0, -2.25];
      // Low and side-on from the far corner, so thrower, landing spot and tiger share the frame.
      f.stu.place([7.95, 0, -1.75, 1.9]); t.place([10.5, 0, -1.95, -1.7]);
      await g.play('toss', { view: [[9.3, 1.4, -4.8], [9.1, 0.85, -2.0], 48, { subject: t, blur: 0.2, focus: 2.8 }], item: 'steak', at: drop, up: 0.05, from: f.stu, label: 'Toss steak', text: 'Toss the steak to the tiger' });
      const s = k.item(g, 'steak2', 'steak', [drop[0], 0.02, drop[2]], { scale: 1.3 });
      await g.cut(async () => {
        k.cam(g, [7.6, 1.0, -1.3], [9.8, 0.85, -2.1], { fov: 50 });
        t.play('roar'); g.sound('tiger_roar', { at: t }); g.shake(0.6);
        k.loose(g, { what: ['bottle', 'soda'], n: 2, pos: [9.6, 1.0, -0.6], vel: [-0.5, 1, -1.5], jit: 0.5 });
        await k.wait(g, 0.9);
      });
      hb.stop(); g.gaitLimit = null; f.stu.gait = 'run_panic'; g.music('panic', { energy: 1 });
      k.bg(g, 'flee'); t.watch(null);
      k.roam(g, { zones: [{ area: [7.1, -5, 12, 0], yaw: 1.9, dist: 3, up: 0.6, fov: 58, box: [5, -3.2, 10.3, -1.2] }, { yaw: 2.2, dist: 5.5, up: 1.2, fov: 54, box: [-6.6, -4.5, 6.6, 4.7] }] });
      await g.reach([-1.0, 0, 2.6], { text: 'Run!', r: 1.6 });
      f.stu.gait = ''; t.setPose('eat'); k.roam(g, null);
      await g.cut(async () => {
        k.door(g, 'bathdoor', 0, 0.25); g.music('none'); s.remove();
        k.put(g, { stu: [-0.3, 0, 2.5, -1.1], phil: [-1.9, 0, 2.9, 1.7], alan: [-1.2, 0, 4.1, 2.8] });
        await k.wait(g, 0.8); await k.talk(g, 'wait');
      });
    } },

    { id: 'lullaby', title: 'A song for the tiger', place: 'villa', with: V, script: [1953, 1972], film: [3744, 3808], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'piano', 'rough', { swap: false, still: true });
      k.sit(f.stu, [-5, 0, -2.15, k.N], 'sit_piano', 0.5); k.sit(f.phil, 'sofa_w', 'sit_slump'); k.sit(f.alan, 'sofa_e', 'sit_slump'); f.alan.mark('bruise');
      bathdoor(g, 0);
      const t = g.add('tiger', [10.0, 0, -2.2, -1.9], { pose: 'lie' });
      k.open(g, 'none'); g.sound('piano_chord');
      const homes = [[[-3.5, 1.5, -2.75], [-5, 1.15, -2.2]], [[-6.5, 1.5, -2.7], [-5, 1.15, -2.2]], [[-3.9, 1.35, -2.6], [-5, 1.2, -2.2]]]; let hi = 0;
      const home = () => { g.look('villa_wreck'); g.grade({ mono: 0 }, true); k.cam(g, ...homes[hi++ % 3], { fov: 34, sec: 5, subject: f.stu, blur: 0.5 }); };
      home();
      // Monochrome flashes of the night before, staged in the same room.
      const ghosts = ['phil', 'stu', 'alan', 'doug'].map((w, i) => g.add('m_' + w, `${w}:night`, [i - 1.5, 0, -3.2, 0], { visible: false, solid: false }));
      const flashes = [
        { at: [[-1.2, -3.4], [-0.4, -3.8], [0.4, -3.8], [1.2, -3.4]], pose: 'cheer', hold: 'shot_glass', cam: [[0, 1.5, -0.6], [0, 1.4, -3.6]] },
        { at: [[-1.1, -2.6], [1.1, -2.8], [-0.2, -3.6], [0.4, -1.9]], pose: 'dance_silly', hold: 'champagne', cam: [[1.6, 1.3, 0.2], [0, 1.2, -2.8]], fx: 'fizz' },
        { at: [[4.5, -2.0], [5.6, -1.6], [4.4, -0.8], [5.7, -0.5]], pose: 'laugh_loop', hold: 'chips', cam: [[4.6, 1.6, 2.4], [5, 1.3, -1.2]], fx: 'chips' },
      ];
      let n = 0, busy = false;
      const off = g.on('line', e => {
        n++; if (n % 2 || busy || g.quick) return; busy = true;
        const F = flashes[(n / 2 - 1) % flashes.length];
        g.side(async () => {
          await g.wait(1.2);
          ghosts.forEach((a, i) => { a.place([F.at[i][0], 0, F.at[i][1], (i - 1.5) * -0.4]); a.setPose(F.pose); a.hold(i % 2 ? null : F.hold); a.show(); });
          g.look('flashback'); g.grade({ mono: 1 }, true); g.flash(0.4); k.cam(g, ...F.cam, { fov: 45, sec: 2 }); g.effect(F.fx || 'confetti', { pos: [F.cam[1][0], 1.8, F.cam[1][2]], scale: 0.8 });
          await g.wait(k.K.flashSec);
          ghosts.forEach(a => a.hide()); home(); busy = false;
        });
      });
      await g.play('rhythm', { song: 'lullaby', lines: 'song', lanes: 2, names: ['Low', 'High'], sound: 'piano_chord', text: 'Play the tiger to sleep' });
      off(); await g.until(() => !busy, 4); ghosts.forEach(a => a.remove()); home();
      await g.cut(async () => {
        k.cam(g, [7.7, 1.3, -2.9], [9.7, 0.5, -2.2], { fov: 50 });
        t.setPose('sleep'); g.sound('body_fall', { at: t }); g.shake(0.3); g.effect('dust', { pos: t.pos, scale: 0.6 }); g.music('none'); await k.wait(g, 1.2);
        g.sound('tiger_snore', { at: t });
        hi = 0; home(); await k.talk(g, 'thud', { cam: false });
      });
    } },

    { id: 'haul', title: 'Precious cargo', place: 'corridor', script: [1973, 1981], film: [3808, 3822], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [0, 0, -9.5, k.S], 'rough', { spots: [[-0.8, 0, -8.6, k.S], [0.8, 0, -8.6, k.S]], swap: false });
      const cart = g.thing('cart', { model: 'covered_cart', at: [0, 0, -8, k.S] });
      k.open(g, 'sneak'); g.sound('tiger_snore', { at: cart });
      k.bg(g, 'haul.1');
      f.phil.gait = 'push'; f.stu.gait = f.alan.gait = 'sneak';
      await g.play('haul', { thing: cart, path: [[0, 0, 4], [0, 0, 17.5]], direct: true, crew: [f.stu, f.alan], label: 'Roll gently', meter: 'Tiger stirring', warn: 'tiger_growl', bump: 'bump', oops: 'The tiger stirred! Hold still.', text: 'Wheel the tiger to the elevator', speed: 1.8,
        // Ahead of the cart, looking back at three worried faces.
        follow: g => k.dolly(g, cart, { box: [-1.1, -19, 1.1, 19.7], cuts: [[0, [0.7, 1.6, 4.2], [0, 1.05, -1.0], 46], [9, [-0.6, 1.0, 3.6], [0, 1.15, -1.0], 50], [18, [0.9, 2.4, 3.4], [0, 0.9, -1.0], 54]] }),
        onStep: (g, s) => { f.phil.pos[2] = cart.pos[2] - 1.55; f.stu.pos[0] = -0.75; f.alan.pos[0] = 0.8; f.stu.pos[2] = cart.pos[2] - 0.9; f.alan.pos[2] = cart.pos[2] - 2.3; },
        onWarn: () => { g.effect('puff', { pos: cart.at(0, 1.0, 0), scale: 0.4 }); cart.roll = 0.04; cart.tween({ roll: 0 }, 0.5); } });
      for (const a of f.all) a.gait = '';
      g.clue('cargo');
      await g.cut(async () => { g.sound('elevator'); g.things.get('liftdoors')?.tween({ open: 1 }, 1); k.put(g, { phil: [-0.7, 0, 16.2, 0.5], stu: [0.75, 0, 16.4, -0.6], alan: [0.3, 0, 15.2, -0.2] }); cart.place([0, 0, 18.2, 0]); k.cam(g, [0.9, 1.75, 19.4], [-0.2, 1.4, 16], { fov: 50 }); await k.talk(g, 'haul.2', { cam: false }); });
    } },

    { id: 'elevator', title: 'Going down', place: 'elevator', script: [1982, 2006], film: [3822, 3828], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], [0.85, 0, 0.2, -1.9], 'rough', { spots: [[-0.85, 0, 0.75, 2.8], [0.85, 0, 0.85, -2.8]], swap: false, still: true });
      const cart = g.thing('cart', { model: 'covered_cart', at: [-0.82, 0, 0.1, 0] });
      f.phil.place([-0.05, 0, 0.9, -2.75]); f.stu.place([0.98, 0, 0.85, -2.6]); f.alan.place([0.5, 0, 0.55, -2.7]);
      for (const a of f.all) { a.solid = false; a.data.rooted = true; }
      const doors = g.things.get('doors'); if (doors) doors.open = 0;
      const view = () => k.cam(g, [1.15, 2.25, -1.1], [0.3, 1.35, 0.75], { fov: 68, push: 0, blur: 0 });
      const back = () => k.cam(g, [-0.9, 2.0, 0.95], [0.0, 1.45, -0.7], { fov: 60, push: 0, blur: 0 });
      k.open(g, 'lounge'); view();
      let o;
      await g.cut(async () => {
        view(); await k.wait(g, 1); g.sound('elevator'); doors?.tween({ open: 1 }, 0.8);
        o = g.add('oddball', 'out'); o.solid = false; o.data.rooted = true;
        k.cam(g, [1.1, 2.3, 1.05], [-0.1, 1.3, -1.5], { fov: 66, push: 0, blur: 0 });
        await o.walk([0.05, 0, -0.7, 0.3], { speed: 1.6, direct: true, limit: 3 });
        o.turn(0.2, true); for (const a of f.all) a.watch(o);
        doors?.tween({ open: 0 }, 0.8);
        await k.talk(g, 'lift', { cam: false });
      }, { keepCam: true });
      view(); g.sound('tiger_growl', { vol: 0.5 });
      const off = g.on('line', e => { if (e.line.who === 'oddball') { back(); o.watch(f.stu); } else { view(); o.watch(e.line.body); } });
      const off2 = g.on('menu', view);
      await g.play('bluff', { with: o, cover: false, label: 'Curiosity', start: 0.35, rounds: [
        { ask: 'lump.a', options: [{ line: 'lump.b', heat: 0.3, reply: 'lump.br' }, { line: 'lump.c', heat: -0.15, need: 'stu', reply: 'lump.cr' }, { line: 'lump.d', heat: -0.05, need: 'alan', reply: 'lump.dr' }] },
        { ask: 'lump.e', options: [{ line: 'lump.f', heat: -0.2, need: 'alan', reply: 'lump.fr' }, { line: 'lump.g', heat: 0.3, reply: 'lump.gr' }] },
      ], onEach: () => { g.sound('tiger_snore', { vol: 0.6 }); cart.roll = 0.03; cart.tween({ roll: 0 }, 0.5); } });
      off(); off2(); view();
      await k.nerve(g, { text: 'Keep a straight face', label: 'Act natural', sec: 3.5, step: s => { for (const a of f.all) a.emote(s.v < 0.5 ? 'scared' : 'smile', 0.7); } });
      g.sound('elevator'); doors?.tween({ open: 1 }, 0.8); await k.wait(g, 0.8);
    } },

    { id: 'comet', title: 'Waiting for a comet', place: 'outskirts', with: { variant: 'night' }, script: [2007, 2038], film: [3828, 3905], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'rough', { lane: 1, z: -180, seats: ['phil', 'alan', 'stu'] });
      const t = g.add('tiger', f.car.pos); f.car.seat(t, 3); t.mount(f.car, [0.35, 0.4, -1.0], k.E);
      k.open(g, 'lounge');
      const ride = k.cruise(g, f.car, 14);
      await g.cut(async () => { await k.carTalk(g, f.car, ['comet.1', 'comet.2', 'comet.3'], { n: 1, by: { 'comet.3': { rel: [0.0, 1.28, -0.25], relAt: [0, 1.05, -1.0], fov: 72 } } }); });
      ride.stop(); f.car.solid = true; f.car.sync();
      await g.play('drive', { car: f.car, to: [5.5, 0, -690], careful: true, bumps: 3, traffic: 0.25, hazards: 0, maxSpeed: 22, lines: ['comet.4', 'comet.5', 'comet.6'], text: 'Drive gently. Don’t wake the tiger',
        onBump: () => { g.sound('tiger_growl'); g.effect('sparks', { pos: f.car.at(0, 0.5, 2.3), scale: 0.6 }); }, stop: true });
      await g.cut(async () => {
        t.setPose('idle'); g.music('panic', { energy: 1 }); g.sound('tiger_roar'); g.shake(0.8);
        k.mount(g, f.car, 'dash', { rel: [-0.1, 1.2, 0.62], relAt: [0.05, 1.12, -0.6], fov: 66 }); t.play('roar');
        for (const a of f.all) a.emote('scared');
        await k.talk(g, 'wake', { cam: false });
        k.skid(g, f.car); g.cam.sway = 3;
      }, { keepCam: true });
      await k.press(g, 'Bail out!', { kind: 'mash', count: 6 });
      g.cam.sway = 0;
      await g.cut(async () => {
        const z = f.car.pos[2]; f.car.place([6.4, 0, z, k.N + 0.15]); f.car.state = 'wrecked'; f.car.doors = 1;
        k.alight(g, f.car); t.mount(f.car, [0.4, 0.45, -0.8], 0); t.setPose('idle');
        k.put(g, { phil: [10.2, 0.12, z + 0.6], stu: [11.2, 0.12, z - 0.8], alan: [11.3, 0.12, z + 2.0] }, f.car);
        g.sound('car_door'); g.sound('horn'); f.car.doors = 0; f.car.data.hazard = true;
        k.lamp(g, { pos: [7.5, 5, z - 3], at: [10.8, 1, z + 0.5], angle: 0.5, color: '#c8dce8', power: 40, range: 14 });
        k.loose(g, { what: ['soda', 'paper', 'shoes'], n: 3, pos: f.car.at(1.1, 0.8, 0), vel: [2, 1.5, 0], jit: 1 });
        f.phil.wear('scratched');
        await k.talk(g, 'bail', { shots: ['medium', 'close', 'group'], gaze: false });
        k.cam(g, [12.5, 1.8, z - 4.5], [8.8, 1.1, z + 0.3], { fov: 50 });
        t.play('roar'); g.sound('tiger_roar', { at: t }); for (const a of f.all) a.play('recoil');
        await k.wait(g, 1);
      });
    } },

    { id: 'push', title: 'The last mile', place: 'outskirts', with: { variant: 'night' }, script: [2039, 2049], film: [3905, 3927], async run(g) {
      const c = k.car(g, 'car', 'classic', [6, 0, -700, k.N], 'wrecked', { lights: true });
      const t = g.add('tiger', c.pos); t.fixed = true; t.solid = false; t.setPose('lie'); t.mount(c, [0, 0.45, -1.0], k.E);
      c.data.hazard = true;
      const f = k.crew(g, ['phil', 'alan', 'stu'], [9.2, 0.12, -698.2, k.W], 'hurt', { spots: [[10.8, 0.12, -698.8, k.W], [12.2, 0.12, -698.0, k.W]], swap: false, still: true });
      k.look(f.all, [10.7, 0, -697.0], true); k.axis(g, k.S);
      // Cool moonlight from behind and above edges the car and the pushers.
      k.lamp(g, { follow: c, off: [5, 5, 4], aim: [0, 0.8, -1], angle: 0.55, color: '#b0cce8', power: 90, range: 16 });
      k.open(g, 'sneak');
      await g.cut(async () => {
        await k.talk(g, 'steer', { with: { alan: f.phil }, turn: false, shots: ['medium', 'medium'] });
        await k.ask(g, 'Get Alan to the wheel', [['shine.a', null, { need: 'stu', good: true }], ['shine.b', null, { need: 'phil', good: true }]], { kind: 'medium' });
        await k.talk(g, 'shine.r', { with: f.stu, turn: false });
      });
      g.music('caper', { energy: 0.6 });
      g.after(g.quick ? 0 : 2, () => k.bg(g, 'push'));
      await g.play('push', { car: c, pushers: [f.alan, f.phil, f.stu], distance: 40, heaves: 12, text: 'Push the car to the Champ’s gate',
        follow: g => k.dolly(g, c, { blur: 0.3, cuts: [[0, [-10, 1.2, 3.5], [0, 1.0, 1.0], 26], [14, [-7, 1.2, -9], [-0.2, 1.0, 0.6], 30], [28, [-7.5, 1.4, 9], [0, 1.0, 0.8], 28]] }) });
      await k.quiet(g, 4);
      await g.fadeOut(0.6);
    } },
  ],
};
