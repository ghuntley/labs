import lines from './lines/ransom.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

function standoff(g, lead = 'phil', era = 'robbed') {
  const f = k.crew(g, [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)], 'f1', era, { swap: false, still: true });
  f.car = k.car(g, 'car', 'classic', 'car', 'trashed', { lights: true });
  f.suv = k.car(g, 'suv', 'suv', SUV, 'dented', { lights: false });
  f.suv2 = k.parked(g, 'suv2', 'suv', [13, 0, -3, -1.3], { state: 'clean', lights: true });
  aftermath(g, f.car);
  k.put(g, { phil: 'f2', stu: 'f1', alan: 'f3' });
  f.chow = g.add('chow', 'chow:suit', 'chow', { name: 'Stranger' });
  f.t1 = g.add('thug1', 'th1'); f.t2 = g.add('thug2', 'th2');
  g.loop('steam', { pos: f.car.at(0, 1, 2), scale: 0.8 });
  return f;
}
const WIDE = [[1.0, 1.8, 10.2], [4, 1.2, 5.6]], SUV = [10.5, 0, 5.0, -2.0];
// What the crash left on the road.
function aftermath(g, c) {
  c.data.hazard = true;
  k.scuff(g, 'glass_bits', [4.2, 0.01, 2.2], { size: 2.5 }); k.scuff(g, 'oil', [c.pos[0] + 0.6, 0.01, c.pos[2] + 0.8], { size: 1.8, opacity: 0.8 });
  k.loose(g, { what: ['soda', 'bottle_empty', 'paper'], n: 3, at: [[4.6, 0.02, 1.2], [3.6, 0.02, 2.6], [5.2, 0.02, 2.4]], rest: true, lie: true });
}

export default {
  id: 'ransom', lines, places: ['outskirts', 'hom-crash', 'casino', 'villa'], cast: [...k.castOf('hurt'), ...k.castOf('lost', 'phil', 'stu', 'alan', 'doug'), 'chow:suit', 'thug1', 'thug2', 'otherdoug:hooded', 'dealer'], props: ['classic', 'suv'],
  clues: [
    { id: 'streak', title: 'The hot streak', text: 'A high roller rode your craps streak to $80,000.', time: '11:30 PM', scene: 2 },
    { id: 'swapped', title: 'Swapped satchels', text: 'Alan walked off with the stranger’s identical bag, full of chips.', time: '12:15 AM', scene: 3 },
    { id: 'charm', title: 'Phil’s lucky charm', text: 'Phil stuffed the stranger in the trunk as a good-luck souvenir.', time: '12:20 AM', scene: 3 },
    { id: 'ransom', title: '$80,000 by dawn', text: 'He has a hostage he calls Doug. Bring cash to Big Rock at sunrise.', time: '??:??', scene: 4 },
  ],
  photos: [photo('dice'), photo('bags')],
  scenes: [
    { id: 'truth', title: 'Time to tell the truth', place: 'outskirts', with: { variant: 'night' }, script: [2134, 2150], film: [4086, 4121], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'hurt', { state: 'wrecked', lane: 1, z: -900 });
      k.open(g, 'sentimental', 'Saturday night');
      const cr = k.cruise(g, f.car, 16);
      await g.cut(async () => {
        await k.carTalk(g, f.car, 'truth');
        k.mount(g, f.car, 'hood');
        await k.ask(g, 'How much of the truth?', [['omit.a', null, { need: 'stu' }], ['omit.b', null, { need: 'alan' }]]);
        await k.carTalk(g, f.car, 'omit.r', { n: 1 });
      }, { keepCam: true });
      cr.stop(); g.music('roadtrip', { energy: 0.3 });
      await g.play('drive', { car: f.car, distance: 420, traffic: 0.3, hazards: 0, maxSpeed: 24, lines: 'dad', text: 'Head back to the Palace', rolling: true });
    } },

    { id: 'crash', title: 'T-boned', place: 'hom-crash', script: [2151, 2192], film: [4121, 4204], async run(g) {
      const c = k.car(g, 'car', 'classic', [3.5, 0, 40, k.N], 'wrecked', { lights: true });
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'hurt', { swap: false }); k.board(g, c, f.all);
      const suv = k.car(g, 'suv', 'suv', [45, 0, 1.5, k.W], 'clean', { lights: true });
      k.open(g, 'none');
      await g.cut(async () => {
        k.mount(g, c, 'dash');
        const a = k.roll(g, c, [[3.5, 0, 8]], { sec: 2.4, rolling: true, through: true });
        const b = k.roll(g, suv, [[12, 0, 1.5]], { sec: 2.4, rolling: true, through: true });
        await k.wait(g, 1.2); k.rider(g, f.stu); await k.talk(g, 'crash', { cam: false }); await g.all(a, b);
      }, { keepCam: true });
      g.cam.shot({ from: [-1.5, 1.5, -3.0], at: [6.5, 1, 4], fov: 52, blur: 0.05 });
      await k.press(g, 'Brace!', { once: true, sec: 1.2 });
      await g.cut(async () => {
        await g.all(k.roll(g, c, ['car_hit'], { sec: 0.3, rolling: true, through: true }), k.roll(g, suv, [[6.9, 0, 1.8]], { sec: 0.3, rolling: true, through: true }));
        k.hit(g, [4.5, 1, 1.8], { sound: 'crash', shake: 1, stop: 0.15, fx: 'glass', scale: 2 }); g.effect('debris', { pos: [4.5, 1, 1.8] }); g.effect('sparks', { pos: [4.5, 1, 1.8], scale: 1.5 }); g.effect('glass', { pos: [4.5, 1.2, 2.4], dir: [-1, 0.5, -0.5], scale: 1.5 }); g.flash(0.5); k.slowmo(g, 0.4, 0.5);
        k.loose(g, { what: ['soda', 'bottle_empty', 'paper', 'shoes', 'cigar'], n: 6, pos: [3.5, 1.3, 1.5], vel: [-3, 3, -1.5], jit: 1.5, ignore: 'thing:car' });
        c.state = 'trashed'; suv.state = 'dented';
        await c.glide(k.mark(g, 'car'), 0.7, { ease: 'out' }); c.speed = suv.speed = 0;
        g.grade({ daze: 0.8, blur: 0.5 }, true); g.grade({ daze: 0, blur: 0 });
        g.loop('steam', { pos: c.at(0, 1, 2) }); c.data.hazard = true; k.scuff(g, 'glass_bits', [4.2, 0.01, 2.2], { size: 2.5 }); g.effect('dust', { pos: c.pos, scale: 1.5 });
        k.mount(g, c, 'dash'); await k.wait(g, 1.2); await k.talk(g, 'dazed.1', { cam: false });
        const chow = g.add('chow', 'chow:suit', [7.5, 0, 4.2, -2.0], { name: 'Stranger' });
        g.add('thug1', [5.6, 0, -0.6, -1.8]); g.add('thug2', [6.4, 0, 5.4, -2.2]); suv.doors = 1;
        g.music('menace', { energy: 0.6 });
        k.frame(g, chow, 'low', { sec: 3 }); await k.talk(g, 'dazed.2', { cam: false });
        await k.talk(g, ['out.1', 'out.2']);
        k.alight(g, c); g.sound('car_door'); suv.doors = 0;
        suv.place(SUV); suv.lights = false;
        k.go(g, { phil: 'f2', stu: 'f1', alan: 'f3', thug1: 'th1', thug2: 'th2', chow: 'chow' }, { speed: 2.5 });
        k.cam(g, ...WIDE, { fov: 48 }); await k.talk(g, 'out.3', { cam: false }); await k.wait(g, 1);
        k.put(g, { phil: 'f2', stu: 'f1', alan: 'f3', thug1: 'th1', thug2: 'th2', chow: 'chow' });
        await k.talk(g, 'purse');
      });
    } },

    { id: 'streak', title: 'The hot streak', place: 'hom-crash', script: [2193, 2201], film: [4204, 4220], async run(g) {
      standoff(g, 'phil', 'hurt'); k.open(g, 'menace');
      await g.cut(async () => { await k.talk(g, 'story'); g.sound('whoosh_cut'); await g.fadeOut(0.4, [1, 1, 1]); });
      await g.go('casino', { variant: 'flashback', fade: false });
      g.grade({ warm: 0.6, vignette: 0.6 }, true);
      const f = k.crew(g, ['alan', 'phil', 'stu', 'doug'], [-8, 0, -1.5, k.N], 'lost', { spots: [[-6.6, 0, -3.0, k.W], [-6.6, 0, -4.1, k.W], [-6.6, 0, -5.2, k.W]], swap: false, still: true });
      const chow = g.add('chow', 'chow:suit', [-9.4, 0, -3.0, k.E], { name: 'Stranger' });
      g.add('dealer', [-9.4, 0, -4.6, k.E], { pose: 'deal' });
      const fans = k.extras(g, { kind: 'casino', seed: 8, spots: [[-10.6, -5.6, 1.4, 'idle'], [-10.7, -2.2, 1.8, 'arms_crossed'], [-9.2, -7.2, 0.4, 'idle'], [-7.0, -7.3, -0.4, 'talk'], [-5.4, -6.2, -1.0, 'idle'], [-10.4, -0.8, 2.2, 'idle']] });
      g.music('swagger', { energy: 0.9 }); g.title('Earlier that night', 'The Bellavista');
      await g.fadeIn(0.5);
      await k.talk(g, 'flash', { with: { chow: f.alan, alan: chow } });
      await g.play('craps', { stake: 5000, target: 80000, rolls: 5, table: [-8, 0, -4], text: 'Ride the hot streak', view: [[-4.6, 2.2, -8.4], [-8.2, 1.15, -3.4], 34, { blur: 0.3 }], onRoll: (g, S) => {
        for (const a of [chow, f.phil, f.stu, f.doug]) a.play(S.streak ? 'fist_pump' : 'gasp', { upper: true });
        if (S.streak) { g.effect('chips', { pos: [-8, 1.2, -4] }); g.effect('sparkle', { pos: [-8, 1.3, -3], scale: 1 }); fans.react(['cheer', 'clap']); g.after(2, () => fans.react(null)); }
      } });
      g.clue('streak');
      await g.cut(async () => { for (const a of [...f.all, chow]) a.setPose('cheer'); fans.react('cheer'); g.sound('crowd_cheer'); g.effect('cash', { pos: [-8, 2, -4], scale: 1.5 }); g.effect('chips', { pos: [-8, 1.3, -3], scale: 1.5 }); await g.cam.orbit([-8, 0, -3.6], { r: 4.6, h: 2.2, sec: g.quick ? 0.05 : 2.5, a0: 2.2, a1: 2.9, abs: true }); await g.fadeOut(0.4, [1, 1, 1]); });
    } },

    { id: 'charm', title: 'Lucky charm', place: 'hom-crash', script: [2202, 2226], film: [4220, 4267], async run(g) {
      const f = standoff(g, 'phil', 'hurt'); k.open(g, 'menace');
      await g.cut(async () => { await k.talk(g, ['swap.1', 'swap.2']); f.chow.hold('satchel'); await k.talk(g, 'swap.3'); }, { keepCam: true });
      await g.play('inspect', { title: 'The other satchel', paint: C.satchel, spots: [
        { x: 0.45, y: 0.28, label: 'Gummy worms', text: 'Assorted. Slightly melted.', line: 'swap.4' },
        { x: 0.67, y: 0.78, label: 'Initials “A.G.”', text: 'This is Alan’s real bag. So where is the one full of chips?', clue: 'swapped' },
      ] });
      await g.cut(async () => {
        f.chow.hold(null); f.alan.mark('satchel', 0);
        f.alan.place([2.6, 0, 7.4, 1.6]); f.t2.place(f.alan.at(0, 0, 1.0)); await k.strike(g, f.t2, f.alan, { clip: 'shove', sound: 'shove', yaw: 0.3 });
        k.loose(g, { what: ['candy', 'gum', 'candy'], n: 4, pos: f.alan.at(0, 0.8, 0), vel: [-1, 2, 0.5], jit: 1, life: 10 });
        f.chow.play('laugh'); await k.talk(g, 'hit');
        f.t2.place('th2'); await k.getUp(g, f.alan); f.alan.place('f3');
        await k.talk(g, 'charm'); g.clue('charm');
        f.stu.setPose('laugh_loop');
      });
      k.frame(g, f.phil, 'close', { with: f.chow, lift: k.K.playLift });
      await k.nerve(g, { text: 'Don’t laugh at the kidnapper', label: 'Keep it in', sec: 4, drain: 0.3, step: s => f.phil.emote(s.v < 0.5 ? 'laugh' : 'determined', 0.8) });
      await g.cut(async () => { f.phil.emote('laugh'); f.phil.play('laugh'); k.frame(g, f.chow, 'close'); f.chow.emote('furious'); await k.wait(g, 1.4); });
    } },

    { id: 'hostage', title: 'They have Doug', place: 'hom-crash', script: [2227, 2272], film: [4267, 4352], async run(g) {
      const f = standoff(g, 'stu'); k.open(g, 'menace'); g.energy(0.8);
      const h = g.add('hostage', 'otherdoug:hooded', f.suv.pos, { name: 'Hostage', marks: ['hood'] }); f.suv.seat(h, 2);
      await g.cut(async () => {
        await k.talk(g, ['hostage.1', 'hostage.2']);
        f.suv.doors = { rl: 1 }; const glow = k.lamp(g, { pos: f.suv.at(-1.6, 2.0, -0.7), color: '#ffe0c0', power: 6, range: 5 }); k.cam(g, f.suv.at(-3.6, 1.7, -0.1), f.suv.at(-0.4, 1.5, -0.7), { fov: 38, sec: 3 });
        g.sound('sting_reveal'); await k.wait(g, 1.2);
        f.alan.place([6.6, 0, 8.2]); f.alan.turn(h, true); f.t1.place([7.3, 0, 7.4]); await k.talk(g, 'hostage.3', { with: h, by: { 'hostage.3': [[8.4, 1.6, 9.8], [6.6, 1.5, 8.2], 40] } });
        await k.strike(g, f.t1, f.alan, { clip: 'shove', sound: 'shove', react: 'stagger' }); await k.talk(g, 'hostage.4');
        f.alan.place('f3'); f.t1.place('th1'); f.suv.doors = 0; glow.stop(); g.clue('ransom');
        await k.ask(g, 'Make an offer', [['fix.a', 'fix.ar', { need: 'phil' }], ['fix.b', 'fix.br', { need: 'stu' }]]);
        await k.talk(g, 'bored');
        k.board(g, f.suv, [f.t1, f.chow]); f.t2.remove(); f.suv2.remove(); g.sound('car_door'); f.suv.lights = true; f.suv.place([10, 0, 5.5, -1.75]); k.rev(g, f.suv, 'engine_start');
        k.put(g, { phil: [-2.5, 0, 11.5, 2.2], alan: [-3.2, 0, 12.8, 2.0], stu: [0.5, 0, 9, 2.4] });
      });
      k.roam(g, { yaw: 2.6, dist: 6, up: 0.8, fov: 48, lead: 0.4 });
      await g.reach([3, 0, 6.2], { text: 'Block the SUV', r: 1.5 });
      f.stu.place([3, 0, 6.2, k.E]); f.stu.setPose('hands_up');
      await k.talk(g, 'block', { keepCam: true, gaze: false, by: { 'block.1': [[6.2, 1.5, 7.6], [3, 1.5, 6.2], 40] } });
      k.cam(g, [1.2, 1.5, 3.4], [5.2, 1.2, 6.1], { fov: 50, push: 0 });
      k.rev(g, f.suv); f.suv.set({ solid: false });
      await k.nerve(g, { text: 'Hold your ground', label: 'Stand firm', sec: 3, step: (s, dt) => { f.suv.pos[0] -= dt * 0.5; } });
      await k.press(g, 'Dive clear!', { slow: 0.4 });
      await g.cut(async () => {
        f.stu.setPose('idle'); f.stu.play('dodge_r'); g.sound('whoosh');
        await f.stu.glide([3, 0, 2.6, k.S], 0.5, { ease: 'out' });
        await k.roll(g, f.suv, [[2.5, 0, 6.6]], { sec: 1.2, face: k.W });
        // Chow leans out of the passenger window.
        f.chow.stand([...f.suv.at(1.6, 0, 0.2)]); f.chow.turn(f.stu, true); f.suv.doors = { fr: 1 };
        await k.talk(g, ['dawn.1', 'dawn.2'], { with: f.stu, by: { 'dawn.1': [[3.9, 1.6, 3.0], [2.3, 1.45, 5.0], 40], 'dawn.2': [[3.4, 1.6, 3.6], [2.3, 1.55, 5.0], 34] } });
        f.suv.seat(f.chow, 1); f.suv.doors = 0; g.sound('car_door');
        k.skid(g, f.suv, { scale: 1.0 }); k.roll(g, f.suv, ['suv_out'], { sec: 3, through: true });
        f.stu.turn([-6, 0, 6.6], true); await k.talk(g, 'dawn.3', { by: { 'dawn.3': [[0.9, 1.6, 3.3], [3, 1.45, 2.6], 36] } }); await g.fadeOut(0.5);
      });
    } },

    { id: 'hunt', title: 'Tearing the villa apart', place: 'villa', with: { variant: 'night' }, script: [2273, 2296], film: [4352, 4406], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'center', 'robbed');
      k.open(g, 'mystery', 'The villa', 'Hours until dawn');
      k.bg(g, 'search');
      g.photo('dice', [-12.2, 0, -1.2]); g.photo('bags', [12.3, 0, 1.0]);
      k.loose(g, { what: ['bottle_empty', 'soda', 'beer', 'pillow'], n: 6, at: [[0.6, 0.02, -1.2], [-1.5, 0.02, 1.5], [-4.2, 0.02, -0.5], [4.5, 0.02, 2.2], [-5.5, 0.02, 1.4], [1.6, 0.02, 2.4]], rest: true, lie: true });
      const dig = (line, fx = 'paper', junk = ['paper', 'paper', 'receipt']) => async () => {
        g.sound('rummage'); g.me.play('rummage', { sec: 1 }); g.effect(fx, { pos: g.me.at(0, 1, 0.8) });
        const back = g.me.at(0, 0, -1); k.loose(g, { what: junk, n: 3, pos: g.me.at(0, 1.0, 0.5), vel: [(back[0] - g.me.pos[0]) * 1.8, 2.6, (back[2] - g.me.pos[2]) * 1.8], jit: 1.2 });
        await k.wait(g, 0.8); if (line) await k.over(g, line);
      };
      await g.play('search', { text: 'Find the satchel full of chips', items: {
        couch: { at: [-2, 0, 0.5], label: 'Dig through the sofa', need: 'phil', run: dig('couch', 'feathers', ['pillow', 'remote', 'pillow']) },
        piano: { at: 'piano', label: 'Look inside the piano', need: 'alan', run: async () => { g.sound('piano_chord'); f.alan.place([-4.2, 0, -1.7, k.N]); await k.over(g, 'piano'); } },
        bar: { at: 'bar', label: 'Empty the bar', need: 'stu', run: dig('bar', 'puff', ['bottle_empty', 'soda', 'beer']) },
        bed: { at: 'doug_room', label: 'Check Doug’s room', run: async () => { await dig()(); g.note('Still no mattress. Still no satchel.'); } },
        closet: { at: 'closet', label: 'Search the closet', extra: true, run: async () => { await dig('', 'puff', ['jacket', 'shoes'])(); g.note('One bathrobe. Not his.'); } },
      } });
      await g.cut(async () => {
        k.put(g, { phil: [-1.1, 0, -2.0, 1.9], stu: [1.1, 0, -2.0, -1.9], alan: [0.1, 0, -3.3, k.S] });
        await k.talk(g, 'money');
        f.alan.hold('pizza'); await k.talk(g, 'pizza'); f.alan.hold(null); k.loose(g, { what: 'pizza', pos: f.alan.at(0.2, 1.0, 0.3), vel: [0.3, 0.5, 0.5] });
        await k.talk(g, 'plan.1');
        f.alan.hold('book'); g.music('heist', { energy: 0.6 });
        await k.talk(g, 'plan.2');
      }, { keepCam: true });
      await g.play('inspect', { title: 'Alan’s discovery', paint: C.book, spots: [{ x: 0.52, y: 0.25, label: 'Count Your Way to Riches', text: 'A well-thumbed guide to counting cards.' }, { x: 0.5, y: 0.7, label: 'The plan', text: 'Turn Stu’s $10,000 into $80,000 at the blackjack tables.' }] });
      await g.fadeOut(0.5);
    } },
  ],
};
