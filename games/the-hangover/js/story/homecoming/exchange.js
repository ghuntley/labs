import lines from './lines/exchange.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

const DAWN = { variant: 'dawn' };
// The two sides, close enough to talk across.
const NEAR = { phil: [-1.3, 0, 2.2, 3.0], stu: [0, 0, 1.8, k.N], alan: [1.3, 0, 2.3, -3.0] };
const FAR = { chow: [0, 0, -3.6, 0], thug1: [-1.7, 0, -4.3, 0.2], thug2: [1.8, 0, -4.4, -0.2] };
const HELD = [0.9, 0, -5.0, 0];
function meet(g, lead = 'stu', named = false) {
  const f = k.crew(g, [lead, ...['phil', 'stu', 'alan'].filter(n => n !== lead)], 'b', 'dawn', { swap: false, still: true });
  k.put(g, NEAR);
  f.car = k.car(g, 'car', 'classic', 'car', 'ruined'); f.suv = k.car(g, 'suv', 'suv', 'suv');
  f.chow = g.add('chow', 'chow:suit', FAR.chow, named ? {} : { name: 'Stranger' });
  f.t1 = g.add('thug1', FAR.thug1); f.t2 = g.add('thug2', FAR.thug2);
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
      g.effect('dust', { at: c, scale: 2 }); const dust = k.trail(g, c, { scale: 1.6 });
      await g.play('drive', { car: c, to: [0, 0, 40], r: 16, maxSpeed: 20, traffic: 0, hazards: 0, text: 'Drive out across the lakebed', lines: ['signal.1'], onStep: (g, s) => { if (c.pos[2] < 50) s.finish = true; } });
      await g.cut(async () => {
        if (c.pos[2] < 30 || Math.abs(c.pos[0]) > 25) c.place([0, 0, 45, k.N]);
        k.cam(g, [14, 1.4, 2], [0, 1, 20], { track: c, fov: 40 });
        await k.roll(g, c, [[0, 0, 20], 'car'], { sec: 3, rolling: true, face: k.N }); dust(); g.effect('dust', { pos: c.at(0, 0.2, -1), scale: 2 });
        await k.carTalk(g, c, ['signal.2', 'signal.3', 'signal.4'], { n: 1 });
      }, { keepCam: true });
      k.cam(g, [6, 1.7, 13.5], [0, 1, 0], { fov: 42, push: 0 });
      await g.play('timing', { rounds: 2, label: 'Flash lights', text: 'Signal with the headlights', onHit: () => { c.lights = true; g.effect('flash', { pos: c.at(0.6, 0.7, 2.5), scale: 0.8 }); g.effect('flash', { pos: c.at(-0.6, 0.7, 2.5), scale: 0.8 }); g.sound('switch'); g.after(0.3, () => { c.lights = false; }); } });
      await g.cut(async () => { k.cam(g, [2.5, 1.5, 3], [0, 1, -10], { fov: 30 }); await k.wait(g, 0.8); await blink(g, suv); await k.carTalk(g, c, 'flashed', { n: 1 }); k.alight(g, c); g.sound('car_door'); });
      const chow = g.add('chow', 'chow:suit', FAR.chow, { name: 'Stranger' }); g.add('thug1', FAR.thug1); g.add('thug2', FAR.thug2);
      g.gaitLimit = 'walk'; g.regroup();
      g.photo('twodougs', [-7, 0, 9]);
      k.put(g, { phil: [-1.8, 0, 8.6, 0.3], stu: [1.8, 0, 8.4, -0.3], alan: [-1.8, 0, 10, 0.5] }); k.release(g, f.all);
      c.tween({ open: 1 }, 0.8); g.sound('trunk_open');
      const bag = k.item(g, 'bag', 'money_bag', [...c.at(0, 0.62, -1.95), 0.3], { lie: false });
      k.roam(g, { yaw: -2.2, dist: 6.5, up: 0.6, fov: 44, lead: 0.3 });
      await g.use([0, 0, 11.3], 'Take the ransom from the trunk', { text: 'Get the money', r: 2.0, act: 'pickup', sound: 'grab' });
      bag.remove(); f.stu.hold('money_bag'); c.tween({ open: 0 }, 0.5); g.sound('car_door');
      await g.reach(NEAR.stu, { text: 'Walk out to meet them', r: 1.5 });
      await g.cut(async () => {
        k.hold(f.all); k.put(g, { phil: NEAR.phil, stu: NEAR.stu }); f.alan.place([2.4, 0, 7.5, k.N]);
        k.cam(g, [7.5, 1.1, 3.5], [2.2, 0.8, 5.2], { fov: 42 });
        await f.alan.walk([2.3, 0, 5.6], { limit: 2 }); f.alan.play('trip'); await k.wait(g, 0.5);
        g.sound('body_fall'); g.effect('dust', { at: f.alan, scale: 1.4 });
        await f.alan.play('fall_front');
        await k.talk(g, 'trip'); chow.play('laugh');
        await k.getUp(g, f.alan); await f.alan.walk(NEAR.alan, { limit: 3.5 });
      });
    } },

    { id: 'haggle', title: 'Good morning, Mr. Chow', place: 'lakebed', with: DAWN, script: [2396, 2421], film: [4710, 4778], async run(g) {
      const f = meet(g); f.stu.hold('money_bag'); k.open(g, 'desert'); g.energy(0.6);
      await g.cut(async () => {
        await k.establish(g, [22, 1.5, 0], [0, 1.5, -1], [18, 1.5, -1], { sec: 2.5, fov: 35 });
        await k.talk(g, 'meet');
        const v = await k.ask(g, 'Open negotiations', [['polite.a', null, { need: 'stu', good: true }], ['polite.b', 'polite.br']]);
        if (v === 1) await k.talk(g, 'polite.a');
        f.chow.name = 'Mr. Chow'; await k.talk(g, 'polite.r'); g.clue('chow');
      }, { keepCam: true });
      // Size up the other side before handing anything over.
      await k.spot(g, { from: [0.2, 1.65, 1.2], fov: 44, text: 'Size up Chow’s crew before you pay', label: 'Size up', idle: 'Look them over', count: 2, spots: [
        { at: f.t1, label: 'The big one', note: 'Cracking his knuckles. Impatient.' },
        { at: [0.9, 1.5, -8], label: 'The SUV', note: 'Tinted windows. Doug must be inside.' },
        { at: f.t2, label: 'The other one', note: 'Keeps glancing back at the SUV.' },
      ] });
      await g.cut(async () => {
        await k.ask(g, 'Before you hand over the money', [['verify.1', null, { need: 'stu', good: true }], [null, async () => { f.phil.play('shake_head'); g.note('Phil stops you. See Doug first.'); await k.talk(g, 'verify.1'); }, { text: 'Throw the bag right now' }]]);
        await k.talk(g, 'verify.2');
        g.add('hostage', 'otherdoug:hooded', 'suv_back', { name: 'Hostage', marks: ['hood'] });
        f.t2.place([2.2, 0, -12]); f.suv.tween({ open: 1 }, 0.6); k.cam(g, [4.5, 1.6, 1], [1.5, 1.3, -7], { fov: 35 });
        await k.go(g, { hostage: [[2.4, 0, -9], HELD], thug2: [[3, 0, -9], [1.9, 0, -5.4, 0]] }, { speed: 2.2 }); f.suv.tween({ open: 0 }, 0.6);
        await k.talk(g, 'threat');
      });
      await g.play('toss', { item: 'money_bag', at: f.t1, from: f.stu, label: 'Throw the bag', text: 'Throw over the ransom', view: [[6.4, 1.7, -0.4], [-0.8, 1.4, -1.2], 50], onHit: () => { f.t1.play('catch', { upper: true }); g.effect('cash', { pos: f.t1.chest, scale: 0.4 }); } });
      f.t1.hold('money_bag');
      await k.talk(g, 'paid.1', { with: f.chow });
    } },

    { id: 'reveal', title: 'One Doug, slightly used', place: 'lakebed', with: DAWN, script: [2422, 2472], film: [4778, 4866], async run(g) {
      const f = meet(g, 'phil', true); f.t1.hold('money_bag');
      let od = g.add('otherdoug', 'otherdoug:hooded', HELD, { name: 'Hostage', marks: ['hood'] });
      k.open(g, 'desert');
      await g.cut(async () => {
        k.cam(g, [4.5, 1.5, 1.5], [0.6, 1.3, -3], { fov: 40 });
        await od.walk([0.8, 0, -1.2, 0], { speed: 1.8 });
        await k.talk(g, 'paid.2');
      });
      k.roam(g, { yaw: -1.7, dist: 5, up: 0.5, fov: 44, lead: 0.5 });
      await g.use(od, 'Pull off the hood', { text: 'Get Doug back', r: 2.2 }); k.roam(g, null);
      await g.cut(async () => {
        f.phil.place([0.0, 0, -0.6]); f.phil.turn(od, true); f.phil.play('take'); await k.wait(g, 0.4);
        f.phil.place([-0.9, 0, 0.6]); f.phil.turn(od, true);
        k.put(g, { stu: [0.6, 0, 1.3, k.N], alan: [2.3, 0, 0.8, -2.5] });
        k.frame(g, od, 'medium', { angle: 0.2 }); g.sound('cloth'); g.effect('puff', { pos: od.eye, scale: 0.5 });
        od = g.add('otherdoug', 'otherdoug:casual', [0.8, 0, -1.2, 0], { name: 'Doug?' });
        g.sound('sting_comic'); g.music('none'); await k.wait(g, 1.2);
        await k.talk(g, ['wrong', 'other.1', 'other.2', 'other.3'], { with: { stu: od, chow: f.phil } });
      }, { keepCam: true });
      // Alan tries to place that face.
      k.frame(g, od, 'close', { with: f.alan, zoom: 1.2 });
      await k.focus(g, { text: 'Help Alan place that face', label: 'Remember', hint: '{move} left and right until the memory comes clear' });
      await g.cut(async () => {
        await k.ask(g, 'Where does Alan know him from?', [[null, null, { text: 'The guy outside the liquor store', need: 'alan', good: true }], [null, () => { g.note('Alan squints harder. No… the liquor store!'); }, { text: 'Summer camp?' }]]);
        await k.talk(g, 'other.4', { with: od }); g.clue('wrongdoug');
        await k.talk(g, 'name', { with: { phil: od, otherdoug: f.phil, alan: od }, shots: ['close', 'medium', 'close'] }); od.name = 'Other Doug';
        k.go(g, { chow: [1.8, 0, -9.5], thug1: [-1.8, 0, -9.5], thug2: [1.8, 0, -11] }, { speed: 1.6 });
        k.frame(g, f.phil, 'close', { lift: k.K.playLift });
      }, { keepCam: true });
      await k.press(g, 'Snap out of it', { kind: 'mash', count: 5 });
      k.roam(g, { yaw: -1.35, dist: 7, up: 0.5, fov: 46, lead: 0.4, maxLead: 2.5 }); g.cam.chase({ blend: 0.5 });
      await g.reach([1.5, 0, -5.5], { text: 'Demand a refund', r: 2 });
      await g.cut(async () => {
        f.chow.place([2.2, 0, -8.6, 0]); f.phil.place([1.4, 0, -5.6]); f.chow.turn(f.me, true); f.phil.turn(f.chow, true); od.place([3.0, 0, -5.4]); od.turn(f.chow, true);
        k.put(g, { stu: [-1.5, 0, -3.5, k.N], alan: [0, 0, -3.0, 2.9] });
        await k.talk(g, 'refund', { with: { otherdoug: f.chow, chow: f.phil } });
        k.board(g, f.suv, [f.t1, f.chow, f.t2]); g.sound('car_door'); k.rev(g, f.suv);
        k.cam(g, [-5.5, 1.5, -0.5], [1.5, 1.3, -8], { fov: 44, sec: 5 });
        g.effect('dust', { at: f.suv, scale: 3 }); k.trail(g, f.suv, { every: 0.2, scale: 2.2 });
        k.roll(g, f.suv, [[8, 0, -14], [14, 0, -30], 'suv_far'], { sec: 7, through: true });
        await k.wait(g, 1.5);
        f.phil.play('kick'); g.effect('dust', { pos: f.phil.at(0, 0.1, 0.6), scale: 1.2 });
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
        await k.talk(g, ['call.1', 'call.2', 'call.3'], { cam: false });
      }, { keepCam: true });
      await k.nerve(g, { who: f.phil, text: 'Work up the nerve to tell Tracy', label: 'Come clean', sec: 3, sound: 'heartbeat', step: s => f.phil.emote(s.v < 0.5 ? 'pained' : 'sad', 0.8) });
      await g.cut(async () => {
        g.cam.shot({ from: [o[0] + 4.2, 1.6, o[2] + 1.0], at: [o[0], 1.55, o[2]], fov: 30, blur: 0.7, sec: 8, ease: 'linear', to: { from: [o[0] + 3.6, 1.6, o[2] + 0.8] } });
        await k.talk(g, ['call.4', 'call.5'], { cam: false });
        k.frame(g, f.phil, 'close', { angle: 0.5, sec: 6 });
        await k.talk(g, 'call.6', { cam: false });
      });
      k.look([f.stu, f.alan], f.od); f.stu.setPose('idle'); f.alan.setPose('idle');
      await g.use(f.od, 'Question the other Doug', { text: 'Find out how he got mixed up in this', r: 3.5 });
      await g.cut(async () => {
        k.put(g, { stu: [7.0, 0, 10.9], alan: [7.6, 0, 13.6] }, f.od); f.od.turn(f.stu, true);
        await k.talk(g, 'ride', { with: { otherdoug: f.stu } });
      }, { keepCam: true });
      k.frame(g, f.od, 'medium', { with: f.stu });
      await g.play('bluff', { with: f.od, label: 'The other Doug’s nerves', start: 0.4, rounds: [
        { q: 'Get him talking', options: [{ text: '“We just paid $80,000 for you. Help us out.”', heat: -0.2, need: 'stu' }, { text: '“Talk, or we leave you out here.”', heat: 0.3 }] },
      ] });
      await g.cut(async () => { await k.talk(g, 'mixup', { with: { otherdoug: f.alan } }); g.clue('mixup'); }, { keepCam: true });
      await g.play('deduce', { text: 'How the wrong Doug got here', events: [
        { text: 'Alan buys Sky High outside a liquor store', short: 'Liquor store', time: 'Friday' },
        { text: 'The other Doug joins your craps game', short: 'Craps', time: '11:15 PM' },
        { text: 'Chow grabs the first Doug he can find', short: 'Grabbed', time: 'Saturday' },
        { text: 'You pay $80,000 for the wrong man', short: 'Paid', time: 'Sunrise' },
      ] });
      await g.cut(async () => {
        g.cam.shot({ from: [o[0] + 2.6, 1.65, o[2] - 0.7], at: [o[0], 1.55, o[2]], fov: 26, blur: 0.7, sec: 8, ease: 'linear', to: { from: [o[0] + 2.1, 1.65, o[2] - 0.55] } });
        await k.talk(g, ['call.7', 'call.8', 'call.9', 'call.10'], { cam: false });
        await k.talk(g, 'muse', { with: { otherdoug: f.stu, alan: f.od } });
      });
      k.frame(g, f.stu, 'close', { with: f.od, lift: k.K.playLift });
      await k.press(g, 'Wait. “Up high”?');
      await k.talk(g, 'eureka', { keepCam: true, with: { alan: f.stu, stu: f.od } });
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
      k.roam(g, { yaw: 0.6, dist: 5.5, up: 0.6, fov: 46, lead: 0.5, maxLead: 2.5 });
      await g.reach(f.phil, { text: 'Stop Phil before he says more!', r: 3 });
      const [px, , pz] = f.phil.pos;
      f.stu.place([px - 2.4, 0, pz + 0.3, k.E]); k.cam(g, [px - 0.8, 1.3, pz + 4.6], [px - 0.8, 1.0, pz], { fov: 44, push: 0 });
      await k.press(g, 'Tackle!', { slow: 0.4 });
      await g.cut(async () => {
        g.hush(); f.stu.turn(f.phil, true); f.stu.play('tackle');
        await f.stu.glide([px - 0.7, 0, pz + 0.5], 0.35, { ease: 'linear' });
        k.hit(g, f.phil.chest, { sound: 'thud', fx: 'dust', shake: 0.6 }); f.phil.hold(null); f.phil.setPose('idle');
        // Phil goes over backwards, away from the hit.
        f.phil.turn(k.W, true); f.stu.place([px - 0.9, 0, pz + 0.9, k.E]);
        f.phil.play('tackled'); await f.stu.play('fall_front', { sec: 0.8 }); g.effect('dust', { at: f.phil, scale: 1.8 });
        await k.getUp(g, f.stu); f.stu.turn(0.6, true); f.stu.hold('phone'); f.stu.setPose('phone');
        k.frame(g, f.stu, 'close', { angle: 0.4 }); await k.talk(g, 'smooth', { shots: ['close'], gaze: false });
      });
      k.frame(g, f.stu, 'close', { lift: k.K.playLift });
      g.card({ title: 'Tracy', text: 'On the line', paint: C.phone('Tracy', '00:42') });
      let ok = false;
      await g.play('bluff', { label: 'Tracy’s panic', start: 0.6, limit: 10, rounds: [
        { ask: 'cover.q', options: [{ line: 'cover.a', heat: -0.4, run: () => { ok = true; } }, { line: 'cover.b', heat: 0.3, reply: 'cover.br' }] },
      ] });
      if (!ok) await k.over(g, 'cover.a', { cam: false });
      await k.over(g, 'cover.r', { cam: false }); g.card(null); g.sound('hangup');
      await g.cut(async () => {
        f.stu.hold(null); f.stu.setPose('idle'); f.stu.place([f.phil.pos[0] - 1.4, 0, f.phil.pos[2] + 0.5]); await k.getUp(g, f.phil); f.phil.turn(f.stu, true); f.stu.turn(f.phil, true);
        await k.talk(g, 'know', { shots: ['close', 'tight'] }); g.sound('sting_reveal'); await k.wait(g, 0.8);
      });
    } },
  ],
};
