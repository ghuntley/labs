import lines from './lines/found.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

const DAY = { variant: 'day' };
const HIDE = [-11.6, 0, 5, k.W];
function bench(g) {
  const stu = k.crew(g, ['stu'], [8, 0, -4.6, k.N], 'found', { swap: false }).stu;
  const j = g.add('jade', 'jade:day', [8, 0, -6.4, k.S], { marks: ['ring'] });
  k.sit(j, [8.4, 0, -6.45, k.S]);
  return { stu, j };
}
function others(g, at) {
  const c = k.car(g, 'car', 'classic', at, 'trashed');
  const phil = k.pal(g, 'phil', c.at(-1.6, 0, 0.5), 'found'), alan = k.pal(g, 'alan', c.at(-1.6, 0, -1), 'found'), doug = k.pal(g, 'doug', c.at(1.6, 0, 0), 'found');
  return { c, phil, alan, doug };
}

export default {
  id: 'found', lines, places: ['highway', 'roof', 'lobby', 'forecourt'], cast: [...k.castOf('found', 'phil', 'stu', 'alan', 'doug'), 'otherdoug:casual', 'jade:day'], props: ['classic'],
  clues: [
    { id: 'signal', title: 'The mattress was a signal', text: 'Hotel windows are sealed. Doug threw his mattress off the roof to call for help.', time: '??:??', scene: 0 },
    { id: 'prank', title: 'The summer camp prank', text: 'You carried sleeping Doug up to the roof, just like at camp. Then you forgot.', time: '5:30 AM', scene: 0 },
    { id: 'foundhim', title: 'Doug, well done', text: 'Alive on the roof of the Palace, badly sunburnt and extremely late.', time: '10:30 AM', scene: 1 },
    { id: 'bet', title: 'The tooth bet', text: 'Alan bet Stu couldn’t extract his own tooth. Stu won.', time: '1:15 AM', scene: 4 },
  ],
  photos: [photo('mattress')],
  scenes: [
    { id: 'deduce', title: 'Look up', place: 'highway', with: DAY, script: [2547, 2582], film: [5007, 5066], async run(g) {
      const f = k.aboard(g, ['stu', 'phil', 'alan'], 'dawn', { state: 'ruined', lane: 1 });
      const od = g.add('otherdoug', 'otherdoug:casual', f.car.pos); f.car.seat(od, 3);
      k.open(g, 'race', 'Sunday morning'); g.energy(0.7); g.cue('skyline', 1);
      await g.play('drive', { car: f.car, distance: 700, traffic: 0.35, maxSpeed: 38, hazards: 1, text: 'Race back to the city', rolling: true, lines: ['explain.1', 'explain.2'] });
      const cr = k.cruise(g, f.car, 30); k.mount(g, f.car, 'hood');
      await g.play('inspect', { title: 'Where did the mattress come from?', paint: C.roofmap, spots: [
        { x: 0.48, y: 0.59, label: 'Sealed windows', line: 'explain.3' },
        { x: 0.84, y: 0.74, label: 'Fell onto the statue', line: 'explain.4', clue: 'signal' },
      ] });
      cr.stop();
      await g.play('drive', { car: f.car, distance: 900, traffic: 0.4, maxSpeed: 38, hazards: 2, text: 'Get to the Palace', lines: [...g.group('who'), ...g.group('roof')] });
      g.clue('prank');
    } },

    { id: 'roof', title: 'Doug!', place: 'roof', with: DAY, script: [2583, 2602], film: [5066, 5110], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'dawn', { spots: [[7, 0, 6.3, k.N], [9, 0, 6.3, k.N]] });
      const d = k.pal(g, 'doug', HIDE, 'found'); d.lie(HIDE, { seat: 0.02 }); d.emote('asleep');
      k.open(g, 'mystery'); g.energy(0.8); g.sound('door_slam');
      await g.cut(async () => { await k.establish(g, [13, 7, 13], [-2, 0, -2], [10, 3, 4], { sec: 2.5 }); await k.talk(g, 'hunt'); });
      g.photo('mattress', [12.8, 0, 10.5]);
      k.item(g, 'bottle', 'bottle', [-1, 0.05, -8.6]);
      await g.play('search', { text: 'Search the roof for Doug', items: {
        vent: { at: [-3, 0, 10.4], label: 'Check behind the vents', run: () => k.over(g, 'vent') },
        bottle: { at: [-1, 0, -8.4], label: 'Pick up the bottle', need: 'stu', act: 'pickup', run: async () => { g.thing('bottle').hide(); f.stu.hold('bottle'); await k.over(g, 'bottle'); f.stu.hold(null); } },
        east: { at: [12.4, 0, 0], label: 'Look behind the air handler', run: () => { g.me.play('yell'); g.note('Only pigeons up here.'); return k.wait(g, 1); } },
      } });
      if (g.me !== f.alan) { k.lead(g, f.alan); g.note('Alan takes over'); }
      await g.reach([-11.5, 0, 2.6], { text: 'Check the far side of the big vent', r: 2 });
      await g.cut(async () => {
        k.frame(g, f.alan, 'medium'); await k.talk(g, 'found', { cam: false }); g.clue('foundhim');
        g.music('triumph', { energy: 0.6 });
        k.cam(g, [-13.2, 2.8, 8.5], [-11.6, 0.3, 5], { fov: 50 });
        await k.go(g, { phil: [-12.4, 0, 3.4], stu: [-11, 0, 3.2] }, { speed: 5, limit: 3 });
        k.put(g, { phil: [-12.6, 0, 3.6], stu: [-11, 0, 3.4], alan: [-10.8, 0, 6.4] }, d);
        d.stand([-11.6, 0, 5, k.N]); d.setPose('sit_floor'); d.emote('tired');
        await k.talk(g, 'alive');
      });
    } },

    { id: 'swing', title: 'Nice tan', place: 'roof', with: DAY, script: [2603, 2623], film: [5110, 5146], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [-6, 0, 0.5, k.W], 'found', { spots: [[-5.4, 0, -2.2, k.W], [-5.6, 0, 2.6, k.W]], swap: false, still: true });
      const d = k.pal(g, 'doug', [-7.4, 0, 0.5, k.E], 'found', { pose: 'idle_tired' });
      k.open(g, 'none');
      await g.cut(async () => {
        k.frame(g, d, 'over', { with: f.phil });
        await k.ask(g, 'Say something helpful', [['tact.a'], ['tact.b']]);
        d.setPose('idle'); await k.talk(g, 'tact.r');
      });
      await g.play('dodge', { from: d, kind: 'punch', count: 1, scripted: true, text: 'Take it like a best man' });
      await g.cut(async () => {
        f.phil.play('stagger'); d.play('hit_gut'); await k.talk(g, 'burn.1');
        d.play('collapse'); await k.wait(g, 0.8);
        await k.talk(g, ['burn.2', 'burn.3']);
        await g.fadeOut(0.5);
      });
    } },

    { id: 'flights', title: 'Every seat taken', place: 'lobby', script: [2624, 2638], film: [5146, 5170], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan', 'doug'], [4, 0, 0, k.S], 'found', { spots: [[5, 0, 1.4, -2.4], [3, 0, 1.6, 2.4], [4.2, 0, 2.4, k.N]], swap: false, still: true });
      f.stu.hold('phone'); f.stu.setPose('phone'); f.doug.setPose('idle_tired');
      k.open(g, 'mystery');
      k.cam(g, [8, 1.8, 4], [4, 1.3, 1.2], { fov: 45 });
      await g.play('fiddle', { kind: 'dial', number: '5550199', label: 'Call the last airline', text: 'Find a flight to Los Angeles' });
      await g.play('inspect', { title: 'Departures', paint: C.flights, spots: [{ x: 0.8, y: 0.25, label: 'Los Angeles: sold out' }, { x: 0.8, y: 0.4, label: 'Burbank: sold out' }] });
      await g.cut(async () => {
        f.stu.hold(null); f.stu.setPose('idle'); g.sound('hangup');
        await k.talk(g, 'flights'); f.alan.hold('ticket'); g.music('race', { energy: 0.5 }); await k.talk(g, 'drive');
      });
    } },

    { id: 'goodbye', title: 'Goodbye, Jade', place: 'forecourt', with: DAY, script: [2639, 2674], film: [5170, 5248], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan', 'doug'], 'start', 'found', { swap: false, still: true });
      k.put(g, { stu: [1.3, 0, -6, 0.6], phil: [0, 0, -6.5, 0.3], alan: [-1.2, 0, -6.2, 0.4], doug: [-0.4, 0, -5.2, 0.8] });
      const j = k.sit(g.add('jade', 'jade:day', [8.4, 0, -6.45, k.S], { marks: ['ring'] }), [8.4, 0, -6.45, k.S]);
      k.open(g, 'sentimental');
      await k.talk(g, 'spot');
      k.go(g, { phil: 'a', alan: 'd', doug: [-0.2, 0, -2.4, 0] });
      await g.reach([7.4, 0, -5.2], { text: 'Say goodbye to Jade', r: 1.3 });
      await g.cut(async () => {
        k.sit(f.stu, [7.5, 0, -6.45, 0.3]); j.turn(f.stu, true); j.heading = -0.3;
        await k.talk(g, ['bye.1', 'bye.2']);
        j.mark('ring', 0); j.hold('ring'); await k.talk(g, 'bye.3');
      });
      await k.press(g, 'Take back Grandma’s ring');
      await g.cut(async () => {
        j.hold(null); f.stu.hold('ring'); g.effect('sparkle', { pos: f.stu.chest, scale: 0.5 });
        await k.talk(g, 'bye.4'); f.stu.hold(null);
        await k.talk(g, ['tooth.1', 'tooth.2', 'tooth.3']); g.clue('bet');
        g.card({ title: 'The bet', text: 'Alan owes Stu twenty dollars.', paint: C.tooth });
        await k.talk(g, ['tooth.4', 'tooth.5']); g.card(null);
      });
    } },

    { id: 'date', title: 'A date to remember', place: 'forecourt', with: DAY, script: [2675, 2700], film: [5248, 5305], async run(g) {
      const { stu, j } = bench(g); j.mark('ring', 0); k.sit(stu, [7.5, 0, -6.45, 0.3]); j.heading = -0.3;
      const o = others(g, 'car');
      k.open(g, 'sentimental');
      k.solo(g, o.alan); o.alan.turn(o.c, true); o.phil.turn(o.c, true);
      k.cam(g, [4, 2.2, -2.5], [0, 1, 3], { fov: 45 });
      await k.talk(g, 'top.1', { keepCam: true, cam: false });
      await g.play('effort', { label: 'Force the top down', text: 'Wrestle the convertible top down', sec: 3.5, actor: o.alan, act: 'shove', sound: 'bump', onStep: (g, s) => { o.c.roll = Math.sin(s.t * 25) * 0.01 * s.kick; } });
      o.c.roll = 0; o.c.state = 'ruined'; g.sound('crunch');
      await k.talk(g, 'top.2');
      k.board(g, o.c, [o.phil, null, o.alan, o.doug]);
      k.solo(g, stu);
      await g.cut(async () => {
        k.frame(g, stu, 'two', { with: j, side: 1 });
        await k.ask(g, 'Before you go…', [['date.a', null, { good: true }], ['date.b']]);
        await k.talk(g, ['date.r', 'date.c', 'date.d']);
        g.carry.jadeDate = true;
        g.sound('horn', { at: o.c }); await k.talk(g, 'go.1');
        k.stand(g, stu, [7.4, 0, -5.4, -0.8]); k.stand(g, j, [8.4, 0, -5.6, -1]);
        await k.talk(g, 'go.2');
        await stu.run(o.c.at(-1.5, 0, 0), { limit: 3 });
      });
      await g.cut(async () => {
        o.c.seat(stu, 1); g.sound('car_door'); g.music('race', { energy: 0.8 });
        k.cam(g, [9.5, 1.7, 0.6], [0, 1, 3], { track: o.c, fov: 45 });
        k.roll(g, o.c, ['car_out'], { sec: 3.5, through: true }); await k.wait(g, 2.5); await g.fadeOut(0.6);
      });
    } },
  ],
};
