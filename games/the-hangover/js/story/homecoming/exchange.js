import lines from './lines/exchange.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

const DAWN = { variant: 'dawn' };
function meet(g, lead = 'stu', named = false) {
  const f = k.crew(g, [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)], 'b', 'dawn', { swap: false, still: true });
  k.put(g, { phil: 'a', stu: 'b', alan: 'c' });
  f.car = k.car(g, 'car', 'classic', 'car', 'ruined'); f.suv = k.car(g, 'suv', 'suv', 'suv');
  f.chow = g.add('chow', 'chow:suit', 'x', named ? {} : { name: 'Stranger' });
  f.t1 = g.add('thug1', 'y'); f.t2 = g.add('thug2', 'z');
  return f;
}
// Matches the staging of the same call in the cold open.
function roadside(g) {
  const f = k.crew(g, ['stu', 'alan'], 'call_stu', 'dawn', { spots: ['call_alan'], swap: false, still: true });
  f.car = k.car(g, 'car', 'classic', 'call_car', 'ruined');
  f.phil = k.pal(g, 'phil', 'call', 'dawn', { hold: 'phone', pose: 'phone' });
  f.od = g.add('otherdoug', 'otherdoug:casual', 'call_other');
  f.stu.setPose('idle_tired'); f.alan.setPose('hands_hips');
  return f;
}
const blink = async (g, c, n = 2) => { for (let i = 0; i < n; i++) { c.lights = true; g.sound('switch'); g.cue('headlights', c.pos); await k.wait(g, 0.25); c.lights = false; await k.wait(g, 0.2); } };

export default {
  id: 'exchange', lines, places: ['lakebed'], cast: [...k.castOf('dawn'), 'chow:suit', 'thug1', 'thug2', 'otherdoug:hooded', 'otherdoug:casual'], props: ['classic', 'suv'],
  clues: [
    { id: 'chow', title: 'Mr. Leslie Chow', text: 'The “L.C.” on the cigar. Owner of the tiny loafers and the $80,000.', time: '??:??', scene: 1 },
    { id: 'wrongdoug', title: 'The wrong Doug', text: 'Chow grabbed the hustler who sold Alan the Sky High. His name is also Doug.', time: '??:??', scene: 2 },
    { id: 'mixup', title: 'A mixed-up order', text: 'The other Doug played craps with you at the Bellavista after handing Alan the wrong order.', time: '11:15 PM', scene: 3 },
    { id: 'uphigh', title: 'Nobody ends up high', text: 'Except, maybe, one person. Where could a mattress fall from?', time: '??:??', scene: 3 },
  ],
  photos: [photo('twodougs')],
  scenes: [
    { id: 'signal', title: 'Big Rock', place: 'lakebed', with: DAWN, script: [2379, 2395], film: [4662, 4710], async run(g) {
      const c = k.car(g, 'car', 'classic', [0, 0, 130, k.N], 'ruined'), suv = k.car(g, 'suv', 'suv', 'suv');
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'dawn', { swap: false }); k.board(g, c, f.all);
      k.open(g, 'desert', 'Big Rock', 'Sunrise');
      await g.cut(() => k.establish(g, [60, 6, 30], [0, 2, 20], [50, 4, 20], { at2: [0, 1.5, 0], sec: 3, fov: 40 }));
      g.effect('dust', { at: c, scale: 2 });
      await g.play('drive', { car: c, to: [0, 0, 40], r: 16, maxSpeed: 20, traffic: 0, hazards: 0, text: 'Drive out across the lakebed', lines: ['signal.1'], onStep: (g, s) => { if (c.pos[2] < 50) s.finish = true; } });
      await g.cut(async () => {
        if (c.pos[2] < 30 || Math.abs(c.pos[0]) > 25) c.place([0, 0, 45, k.N]);
        k.cam(g, [14, 1.4, 2], [0, 1, 20], { track: c, fov: 40 });
        await k.roll(g, c, [[0, 0, 20], 'car'], { sec: 3, rolling: true, face: k.N });
        await k.carTalk(g, c, ['signal.2', 'signal.3', 'signal.4'], { n: 1 });
      }, { keepCam: true });
      k.mount(g, c, 'chase', { rel: [1.2, 2.0, -5], relAt: [0, 1, 15] });
      await g.play('timing', { rounds: 2, label: 'Flash lights', text: 'Signal with the headlights', onHit: () => { c.lights = true; g.sound('switch'); g.after(0.3, () => { c.lights = false; }); } });
      await g.cut(async () => { await k.wait(g, 0.8); await blink(g, suv); await k.carTalk(g, c, 'flashed'); k.alight(g, c); g.sound('car_door'); });
      const chow = g.add('chow', 'chow:suit', 'x', { name: 'Stranger' }); g.add('thug1', 'y'); g.add('thug2', 'z');
      g.gaitLimit = 'walk'; g.regroup();
      g.photo('twodougs', [-7, 0, 9]);
      const bag = k.item(g, 'bag', 'money_bag', [0, 0.9, 10.2, 0], { lie: false });
      await g.use([0, 0, 11.2], 'Take the ransom from the trunk', { text: 'Get the money', r: 2.2, act: 'take', sound: 'trunk_open' });
      bag.remove(); f.stu.hold('money_bag');
      await g.reach('b', { text: 'Walk out to meet them', r: 1.5 });
      await g.cut(async () => {
        k.hold(f.all); k.put(g, { phil: 'a', stu: 'b' }); f.alan.place([1.6, 0, 7, k.N]);
        k.cam(g, [6, 1.0, 3], [1.4, 0.8, 5.5], { fov: 42 });
        await f.alan.walk([1.4, 0, 5.4], { limit: 2 }); g.sound('body_fall'); g.effect('dust', { at: f.alan });
        await f.alan.play('fall_front');
        await k.talk(g, 'trip'); chow.play('laugh');
        await k.getUp(g, f.alan); await f.alan.walk('c', { limit: 2 });
      });
    } },

    { id: 'haggle', title: 'Good morning, Mr. Chow', place: 'lakebed', with: DAWN, script: [2396, 2421], film: [4710, 4778], async run(g) {
      const f = meet(g); f.stu.hold('money_bag'); k.open(g, 'desert'); g.energy(0.6);
      await g.cut(async () => {
        await k.establish(g, [28, 1.5, 0], [0, 1.5, -1], [24, 1.5, -1], { sec: 2.5, fov: 35 });
        await k.talk(g, 'meet');
        const v = await k.ask(g, 'Open negotiations', [['polite.a', null, { need: 'stu', good: true }], ['polite.b', 'polite.br']]);
        if (v === 1) await k.talk(g, 'polite.a');
        f.chow.name = 'Mr. Chow'; await k.talk(g, 'polite.r'); g.clue('chow');
        await k.ask(g, 'Before you hand over the money', [['verify.1', null, { need: 'stu', good: true }], [null, async () => { f.phil.play('shake_head'); g.note('Phil stops you. See Doug first.'); await k.talk(g, 'verify.1'); }, { text: 'Throw the bag right now' }]]);
        await k.talk(g, 'verify.2');
        g.add('hostage', 'otherdoug:hooded', 'suv_back', { name: 'Hostage', marks: ['hood'] });
        f.t2.place([2.2, 0, -12]); k.cam(g, [5, 1.6, 2], [1.5, 1.3, -8], { fov: 35 });
        await k.go(g, { hostage: [[2.4, 0, -9], [1.0, 0, -6.8, 0]], thug2: [[3, 0, -9], [1.9, 0, -7.2, 0]] }, { speed: 2 });
        await k.talk(g, 'threat');
      });
      await g.play('toss', { item: 'money_bag', at: f.t1, from: f.stu, label: 'Throw the bag', text: 'Throw over the ransom' });
      f.t1.hold('money_bag');
      await k.talk(g, 'paid.1');
    } },

    { id: 'reveal', title: 'One Doug, slightly used', place: 'lakebed', with: DAWN, script: [2422, 2472], film: [4778, 4866], async run(g) {
      const f = meet(g, 'phil', true); f.t1.hold('money_bag');
      let od = g.add('otherdoug', 'otherdoug:hooded', [1.0, 0, -6.8, 0], { name: 'Hostage', marks: ['hood'] });
      k.open(g, 'desert');
      await g.cut(async () => {
        k.cam(g, [3.5, 1.5, 2], [0.8, 1.3, -4], { fov: 40 });
        await od.walk([0.8, 0, -1.5, 0], { speed: 1.8 });
        await k.talk(g, 'paid.2');
      });
      k.cam(g, [3.2, 1.6, 1.5], [0.8, 1.3, -1.5], { fov: 40 });
      await g.use(od, 'Pull off the hood', { text: 'Get Doug back', r: 2.2 });
      await g.cut(async () => {
        f.phil.place([-0.1, 0, -1.0]); f.phil.turn(od, true); f.phil.play('take'); await k.wait(g, 0.4);
        k.frame(g, od, 'medium'); g.sound('cloth'); g.effect('puff', { pos: od.eye, scale: 0.5 });
        od = g.add('otherdoug', 'otherdoug:casual', [0.8, 0, -1.5, 0], { name: 'Doug?' });
        g.sound('sting_comic'); g.music('none'); await k.wait(g, 1.2);
        await k.talk(g, ['wrong', 'other.1', 'other.2', 'other.3']);
        await k.ask(g, 'Where does Alan know him from?', [[null, null, { text: 'The guy outside the liquor store', need: 'alan', good: true }], [null, () => { g.note('Alan squints harder. No… the liquor store!'); }, { text: 'Summer camp?' }]]);
        await k.talk(g, 'other.4'); g.clue('wrongdoug');
        await k.talk(g, 'name'); od.name = 'Other Doug';
        k.go(g, { chow: [1.8, 0, -9.5], thug1: [-1.8, 0, -9.5], thug2: [1.8, 0, -11] }, { speed: 1.6 });
        k.frame(g, f.phil, 'close');
      }, { keepCam: true });
      await k.press(g, 'Snap out of it', { kind: 'mash', count: 5 });
      g.cam.chase({ blend: 0.5 });
      await g.reach([1.5, 0, -5.5], { text: 'Demand a refund', r: 2 });
      await g.cut(async () => {
        f.chow.place([2, 0, -8.5, 0]); f.chow.turn(f.me, true);
        await k.talk(g, 'refund');
        k.board(g, f.suv, [f.t1, f.chow, f.t2]); g.sound('car_door'); g.sound('engine_rev');
        k.cam(g, [-6, 1.4, 4], [0, 1.2, -10], { fov: 45, sec: 5 });
        g.effect('dust', { at: f.suv, scale: 3 });
        k.roll(g, f.suv, [[8, 0, -14], [14, 0, -30], 'suv_far'], { sec: 7, through: true });
        await k.wait(g, 1.5);
        f.phil.play('kick'); g.effect('dust', { at: f.phil });
        await k.talk(g, 'gone.1', { cam: false }); await k.talk(g, 'gone.2');
        await g.fadeOut(0.8);
      });
    } },

    { id: 'call', title: 'We messed up', place: 'lakebed', with: DAWN, script: [2473, 2528], film: [4866, 4972], async run(g) {
      const f = roadside(g); k.open(g, 'desert'); g.energy(0.2);
      const o = f.phil.pos;
      await g.cut(async () => {
        g.sound('phone_ring', { vol: 0.5 });
        g.cam.shot({ from: [o[0] + 5, 1.6, o[2] + 1.2], at: [o[0], 1.55, o[2]], fov: 30, blur: 0.7, sec: 14, ease: 'linear', to: { from: [o[0] + 3.6, 1.6, o[2] + 0.8] } });
        await k.talk(g, ['call.1', 'call.2', 'call.3', 'call.4', 'call.5'], { cam: false });
        k.frame(g, f.phil, 'close', { angle: 0.5, sec: 6 });
        await k.talk(g, 'call.6', { cam: false });
      });
      k.look([f.stu, f.alan], f.od); f.stu.setPose('idle'); f.alan.setPose('idle');
      await g.use(f.od, 'Question the other Doug', { text: 'Find out how he got mixed up in this', r: 3.5 });
      await g.cut(async () => {
        k.put(g, { stu: [7.2, 0, 10.6], alan: [7.4, 0, 13.4] }, f.od); f.od.turn(f.stu, true);
        await k.talk(g, 'ride');
      }, { keepCam: true });
      k.frame(g, f.od, 'medium', { with: f.stu });
      await g.play('bluff', { with: f.od, label: 'The other Doug’s nerves', start: 0.4, rounds: [
        { q: 'Get him talking', options: [{ text: '“We just paid $80,000 for you. Help us out.”', heat: -0.2, need: 'stu' }, { text: '“Talk, or we leave you out here.”', heat: 0.3 }] },
      ] });
      await g.cut(async () => { await k.talk(g, 'mixup'); g.clue('mixup'); }, { keepCam: true });
      await g.play('deduce', { text: 'How the wrong Doug got here', events: [
        { text: 'Alan buys Sky High outside a liquor store', short: 'Liquor store', time: 'Friday' },
        { text: 'The other Doug joins your craps game', short: 'Craps', time: '11:15 PM' },
        { text: 'Chow grabs the first Doug he can find', short: 'Grabbed', time: 'Saturday' },
        { text: 'You pay $80,000 for the wrong man', short: 'Paid', time: 'Sunrise' },
      ] });
      await g.cut(async () => {
        g.cam.shot({ from: [o[0] + 3.4, 1.6, o[2] + 0.6], at: [o[0], 1.6, o[2]], fov: 30, blur: 0.7 });
        await k.talk(g, ['call.7', 'call.8', 'call.9', 'call.10'], { cam: false });
        await k.talk(g, 'muse');
      });
      k.frame(g, f.stu, 'close');
      await k.press(g, 'Wait. “Up high”?');
      await k.talk(g, 'eureka', { keepCam: true });
      g.music('mystery', { energy: 0.7 });
      await g.play('deduce', { rounds: [
        { q: 'Where was Doug’s mattress found?', options: ['In the pool', 'Impaled on the statue out front', 'In the trunk'], answer: 1 },
        { q: 'Could it have gone out a hotel window?', options: ['No. Hotel windows are sealed', 'Sure, they open wide'], answer: 0 },
        { q: 'So the only place above the statue is…', options: ['The parking garage', 'The chapel', 'The roof'], answer: 2, clue: 'uphigh' },
      ] });
    } },

    { id: 'tackle', title: 'Stu knows', place: 'lakebed', with: DAWN, script: [2529, 2546], film: [4972, 5007], async run(g) {
      const f = roadside(g); f.stu.setPose('idle'); k.open(g, 'mystery'); g.energy(0.9);
      g.say('tackle.1', { wait: false });
      await g.reach(f.phil, { text: 'Stop Phil before he says more!', r: 3 });
      await k.press(g, 'Tackle!', { slow: 0.4 });
      await g.cut(async () => {
        g.hush(); f.stu.turn(f.phil, true); f.stu.play('tackle');
        k.cam(g, [f.phil.pos[0] - 1, 1.2, f.phil.pos[2] + 5], f.phil.chest, { fov: 45 });
        await f.stu.glide(f.phil.at(0, 0, -0.6), 0.35, { ease: 'linear' });
        k.hit(g, f.phil.chest, { sound: 'thud', fx: 'dust', shake: 0.6 }); f.phil.hold(null); f.phil.setPose('idle');
        f.phil.play('tackled'); await f.stu.play('fall_front', { sec: 0.8 }); g.effect('dust', { at: f.phil, scale: 1.5 });
        await k.getUp(g, f.stu); f.stu.hold('phone'); f.stu.setPose('phone');
        await k.talk(g, 'smooth', { shots: ['close'] });
      });
      k.frame(g, f.stu, 'close');
      g.card({ title: 'Tracy', text: 'On the line', paint: C.phone('Tracy', '00:42') });
      let ok = false;
      await g.play('bluff', { label: 'Tracy’s panic', start: 0.6, limit: 10, rounds: [
        { ask: 'cover.q', options: [{ line: 'cover.a', heat: -0.4, run: () => { ok = true; } }, { line: 'cover.b', heat: 0.3, reply: 'cover.br' }] },
      ] });
      if (!ok) await k.over(g, 'cover.a');
      await k.over(g, 'cover.r'); g.card(null); g.sound('hangup');
      await g.cut(async () => {
        f.stu.hold(null); f.stu.setPose('idle'); f.stu.place([f.phil.pos[0] - 1.2, 0, f.phil.pos[2] + 0.4]); await k.getUp(g, f.phil); f.phil.turn(f.stu, true); f.stu.turn(f.phil, true);
        await k.talk(g, 'know', { shots: ['close', 'tight'] }); g.sound('sting_reveal'); await k.wait(g, 0.8);
      });
    } },
  ],
};
