import lines from './lines/found.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

const DAY = { variant: 'day' };
const HIDE = [-11.8, 0, 5, k.N];
const JADE = [8.45, 0, -6.55, -0.35], STU = [7.55, 0, -6.55, 0.35];
const seat = (a, at) => k.sit(a, at, 'sit', 0.5);
const pairTalk = (g, a, b, ids, o = {}) => k.talk(g, ids, { with: { [a.id]: b, [b.id]: a }, ...o });
// Keep passers-by off the stretch of forecourt in use.
const passers = g => { k.extras(g, { clear: true, kind: 'tourist', n: 8, area: [-28, -8, -12, -4.5], walk: 0.5, seed: 7 }); k.extras(g, { name: 'east', kind: 'tourist', n: 6, area: [14, -8, 28, -4.8], walk: 0.5, seed: 8 }); };
function bench(g) {
  const stu = k.crew(g, ['stu'], [8, 0, -4.6, k.N], 'found', { swap: false }).stu;
  const j = g.add('jade', 'jade:day', JADE, { marks: ['ring'] });
  seat(j, JADE);
  return { stu, j };
}
function others(g, at) {
  const c = k.car(g, 'car', 'classic', at, 'trashed');
  const phil = k.pal(g, 'phil', c.at(-1.7, 0, 1.2), 'found'), alan = k.pal(g, 'alan', c.at(-1.45, 0, -0.8), 'found'), doug = k.pal(g, 'doug', c.at(1.6, 0, 0.4), 'found');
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
      await g.cut(() => k.carTalk(g, f.car, 'who', { n: 1 }));
      cr.stop();
      await g.play('drive', { car: f.car, distance: 800, traffic: 0.4, maxSpeed: 38, hazards: 2, text: 'Get to the Palace', lines: 'roof' });
      g.clue('prank');
    } },

    { id: 'roof', title: 'Doug!', place: 'roof', with: DAY, script: [2583, 2602], film: [5066, 5110], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [7.6, 0, 4.6, -2.6], 'dawn', { spots: [[9.2, 0, 5.4, 2.6], [6.2, 0, 5.6, -2.2]] });
      const d = k.pal(g, 'doug', HIDE, 'found'); d.lie(HIDE, { seat: 0.02 }); d.emote('asleep');
      k.open(g, 'mystery'); g.energy(0.8); g.sound('door_slam');
      await g.cut(async () => { await k.establish(g, [13, 7, 13], [-2, 0, -2], [10, 3, 4], { sec: 2.5 }); await k.talk(g, 'hunt', { gaze: false }); });
      g.photo('mattress', [12.8, 0, 10.5]);
      k.item(g, 'bottle', 'bottle', [-1, 0.01, -8.6, 0.7], { lie: true, scale: 1.3 });
      k.loose(g, { what: ['shot_glass', 'soda', 'bottle_empty'], n: 4, at: [[-0.4, 0.02, -8.2], [1.2, 0.02, -7.5], [4, 0.02, 2], [-2, 0.02, 10.6]], rest: true, lie: true });
      g.loop('steam', { pos: [-8, 2.3, 5], scale: 0.5 });
      await g.play('search', { text: 'Search the roof for Doug', items: {
        vent: { at: [-3, 0, 10.4], label: 'Check behind the vents', run: () => k.over(g, 'vent') },
        bottle: { at: [-1, 0, -8.4], label: 'Pick up the bottle', need: 'stu', act: 'pickup', run: async () => { g.thing('bottle').hide(); k.show(f.stu, 'bottle'); await k.over(g, 'bottle'); f.stu.hold(null); k.loose(g, { what: 'bottle', pos: f.stu.at(0.3, 1, 0.3), vel: [0.5, 0.5, 0.5] }); } },
        east: { at: [12.4, 0, 0], label: 'Look behind the air handler', run: () => { g.me.play('yell'); g.effect('feathers', { pos: g.me.at(0, 1.5, 1) }); g.note('Only pigeons up here.'); return k.wait(g, 1); } },
      } });
      if (g.me !== f.alan) { k.lead(g, f.alan); g.note('Alan takes over'); }
      k.put(g, { alan: [5, 0, -2.5, -1.3], phil: [6.4, 0, -1.4, -1.3], stu: [6.2, 0, -3.8, -1.3] });
      k.roam(g, { yaw: 1.05, dist: 6.5, up: 1.4, fov: 48, free: true });
      await g.reach([-11.5, 0, 2.6], { text: 'Check the far side of the big vent', r: 2 });
      await g.cut(async () => {
        k.hold(f.all); f.alan.place([-11.2, 0, 3.2, 2.4]);
        k.frame(g, f.alan, 'medium', { angle: 0.3 }); await k.talk(g, 'found', { cam: false }); g.clue('foundhim');
        g.music('triumph', { energy: 0.6 });
        k.cam(g, [-13.4, 2.6, 8.6], [-11.8, 0.4, 4.8], { fov: 50 });
        if (f.phil.distTo(d) > 10) f.phil.place([-9, 0, 1.5]); if (f.stu.distTo(d) > 10) f.stu.place([-7.5, 0, 1.8]);
        await k.go(g, { phil: [-12.8, 0, 3.6], stu: [-11.6, 0, 2.8] }, { speed: 5, limit: 3 });
        k.put(g, { phil: [-12.9, 0, 3.5], stu: [-11.7, 0, 2.7], alan: [-10.7, 0, 3.9] }, d);
        k.sit(d, [-11.8, 0, 5.2, k.N], 'sit_floor', 0); d.emote('tired');
        await k.talk(g, 'alive', { with: { phil: d, doug: f.phil } });
      });
    } },

    { id: 'swing', title: 'Nice tan', place: 'roof', with: DAY, script: [2603, 2623], film: [5110, 5146], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], [-5.2, 0, -1.0, k.W], 'found', { spots: [[-5.6, 0, -3.4, -0.6], [-6.9, 0, -3.3, 0.3]], swap: false, still: true });
      const d = k.pal(g, 'doug', [-6.8, 0, -1.0, k.E], 'found', { pose: 'idle_tired' });
      k.open(g, 'none');
      await g.cut(async () => {
        k.frame(g, d, 'over', { with: f.phil });
        await k.ask(g, 'Say something helpful', [['tact.a'], ['tact.b']], { kind: 'medium' });
        d.setPose('idle'); await k.talk(g, 'tact.r');
      });
      await g.play('dodge', { from: d, kind: 'punch', count: 1, scripted: true, text: 'Take it like a best man', view: [[-5.2, 1.6, 2.6], [-6, 1.2, -1.2], 46] });
      await g.cut(async () => {
        f.phil.play('stagger'); d.play('hit_gut'); await k.talk(g, 'burn.1', { with: f.phil });
        k.cam(g, [-5.6, 1.5, 2.4], [-6.6, 1.0, -1.0], { fov: 46 });
        d.play('collapse'); await k.wait(g, 1.0); g.sound('body_fall'); g.effect('dust', { pos: d.pos, scale: 0.7 }); await k.wait(g, 0.6);
        d.rest(); k.sit(d, [-7.0, 0, -1.0, 1.9], 'sit_floor', 0);
        k.put(g, { alan: [-6.0, 0, -2.5], phil: [-4.3, 0, -1.0], stu: [-4.4, 0, -2.2] }, d);
        await k.talk(g, ['burn.2', 'burn.3'], { with: { doug: f.alan }, by: { 'burn.2': [[-7.6, 1.3, -0.4], [-6.0, 1.35, -2.5], 38], 'burn.3': [[-5.4, 1.1, -0.2], [-6.95, 0.62, -1.0], 36] } });
        await g.fadeOut(0.5);
      });
    } },

    { id: 'flights', title: 'Every seat taken', place: 'lobby', script: [2624, 2638], film: [5146, 5170], async run(g) {
      // A loose arc open toward the east, clear of the fountain and columns.
      const f = k.crew(g, ['stu', 'phil', 'alan', 'doug'], [4.2, 0, -2.6, 0.9], 'found', { spots: [[4.0, 0, -1.0, 1.5], [4.4, 0, 0.6, 2.1], [5.3, 0, -3.6, 0.4]], swap: false, still: true });
      f.stu.hold('phone'); f.stu.setPose('phone'); f.doug.setPose('idle_tired');
      k.open(g, 'mystery');
      k.cam(g, [6.6, 1.7, 2.4], [4.6, 1.25, -1.5], { fov: 58 });
      await g.play('fiddle', { kind: 'dial', number: '5550199', label: 'Call the last airline', text: 'Find a flight to Los Angeles' });
      await g.play('inspect', { title: 'Departures', paint: C.flights, spots: [{ x: 0.8, y: 0.25, label: 'Los Angeles: sold out' }, { x: 0.8, y: 0.4, label: 'Burbank: sold out' }] });
      await g.cut(async () => {
        f.stu.hold(null); f.stu.setPose('idle'); g.sound('hangup');
        await k.talk(g, 'flights', { with: { phil: f.stu, stu: f.phil, doug: f.stu }, side: 1 }); f.alan.hold('ticket'); g.music('race', { energy: 0.5 });
        await k.talk(g, 'drive', { with: { alan: f.phil, phil: f.alan }, shots: ['medium', 'close', 'medium'], side: 1 });
      });
    } },

    { id: 'goodbye', title: 'Goodbye, Jade', place: 'forecourt', with: DAY, script: [2639, 2674], film: [5170, 5248], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan', 'doug'], 'start', 'found', { swap: false, still: true });
      k.put(g, { stu: [1.6, 0, -6.4, 1.2], phil: [0.6, 0, -7.6, 0.8], alan: [-1.0, 0, -7.0, 0.6], doug: [-0.4, 0, -5.6, 1.6] });
      const j = seat(g.add('jade', 'jade:day', JADE, { marks: ['ring'] }), JADE); j.heading = -0.7;
      passers(g);
      k.open(g, 'sentimental');
      await k.talk(g, 'spot', { with: { jade: f.stu } });
      k.go(g, { phil: 'a', alan: 'd', doug: [-1.5, 0, -3.0, 1.2] });
      k.roam(g, { yaw: 2.9, dist: 5.5, up: 0.5, fov: 44, lead: 0.5, maxLead: 2.4 });
      await g.reach([7.4, 0, -5.2], { text: 'Say goodbye to Jade', r: 1.3 });
      const T = (ids, o) => pairTalk(g, f.stu, j, ids, o);
      await g.cut(async () => {
        seat(f.stu, STU); j.heading = JADE[3];
        await T(['bye.1', 'bye.2'], { shots: ['two', 'close'] });
        j.mark('ring', 0); j.hold('ring'); await T('bye.3');
      });
      k.frame(g, f.stu, 'two', { with: j, force: true, lift: k.K.playLift });
      await k.press(g, 'Take back Grandma’s ring');
      await g.cut(async () => {
        j.hold(null); f.stu.hold('ring'); g.effect('sparkle', { pos: f.stu.chest, scale: 0.5 });
        await T('bye.4'); f.stu.hold(null);
        await T(['tooth.1', 'tooth.2', 'tooth.3']); g.clue('bet');
        g.card({ title: 'The bet', text: 'Alan owes Stu twenty dollars.', paint: C.tooth });
        await T(['tooth.4', 'tooth.5']); g.card(null);
      });
    } },

    { id: 'date', title: 'A date to remember', place: 'forecourt', with: DAY, script: [2675, 2700], film: [5248, 5305], async run(g) {
      const { stu, j } = bench(g); j.mark('ring', 0); seat(stu, STU);
      const o = others(g, 'car'); passers(g);
      k.open(g, 'sentimental');
      k.solo(g, o.alan); o.alan.place([...o.c.at(-1.4, 0, -0.6)]); o.phil.place(o.c.at(-2.0, 0, 2.0)); o.doug.place(o.c.at(1.5, 0, -2.6)); o.alan.turn(o.phil, true); o.phil.turn(o.alan, true); o.doug.turn(o.alan, true);
      await k.talk(g, 'top.1', { keepCam: true, with: o.phil, turn: false, by: { 'top.1': [[1.6, 1.65, -0.6], [-0.6, 1.5, 1.6], 36] } });
      o.alan.turn(o.c.at(0.5, 0, -0.2), true);
      k.cam(g, [-4.6, 1.9, 0.6], [-0.4, 1.2, 2.3], { fov: 44, push: 0 });
      await g.play('effort', { label: 'Force the top down', text: 'Wrestle the convertible top down', sec: 3.5, actor: o.alan, act: 'shove', sound: 'bump', onStep: (g, s) => { o.c.roll = Math.sin(s.t * 25) * 0.01 * s.kick; } });
      o.c.roll = 0; o.c.state = 'ruined'; g.sound('crunch'); g.effect('debris', { pos: o.c.at(0, 1.4, -0.6), scale: 0.6, color: '#222222' }); g.effect('dust', { pos: o.c.at(0, 1.2, -0.8), scale: 0.8 });
      await k.talk(g, 'top.2', { with: o.alan, by: { 'top.2': [[0.2, 1.65, -0.2], [2.0, 1.5, 1.0], 38] } });
      k.board(g, o.c, [o.phil, null, o.alan, o.doug]);
      k.solo(g, stu);
      await g.cut(async () => {
        k.frame(g, stu, 'two', { with: j, side: 1 });
        await k.ask(g, 'Before you go…', [['date.a', null, { good: true }], ['date.b']]);
        await pairTalk(g, stu, j, ['date.r', 'date.c', 'date.d']);
        g.carry.jadeDate = true;
        g.sound('horn', { at: o.c }); await k.talk(g, 'go.1');
        k.stand(g, stu, [6.9, 0, -5.0, -0.8]); k.stand(g, j, [8.3, 0, -5.7, -1.1]);
        await k.talk(g, 'go.2', { with: stu });
        k.cam(g, [10.5, 1.7, -3.5], [4, 1.2, -2], { fov: 46 });
        await stu.run(o.c.at(-1.5, 0, 0), { limit: 3 });
      });
      await g.cut(async () => {
        o.c.seat(stu, 1); g.sound('car_door'); g.music('race', { energy: 0.8 });
        k.cam(g, [9.5, 1.7, -1.5], [0, 1, 3], { track: o.c, fov: 45 }); k.rev(g, o.c); k.skid(g, o.c);
        k.roll(g, o.c, ['car_out'], { sec: 3.5, through: true }); await k.wait(g, 2.5); await g.fadeOut(0.6);
      });
    } },
  ],
};
