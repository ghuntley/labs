import lines from './lines/cruiser.js';
import * as K from './kit.js';
import { monument as MON } from './places.js';

const M = { variant: 'mattress' };
function workers(g) {
  const foreman = K.extra(g, 'foreman', 'man:worker', 'foreman', { name: 'Foreman', hold: 'clipboard' });
  const w2 = K.extra(g, 'worker2', 'man:worker', 'worker', { pose: 'look_out' });
  const crane = g.thing('crane'), [rx, ry, rz] = crane.data.reach;
  K.extra(g, 'worker3', 'man:worker', [...crane.at(-rx + 0.4, ry - 0.5, rz), crane.heading], { fixed: true, pose: 'look_out' });
  K.extra(g, 'worker4', 'man:worker', [...crane.at(-rx - 0.45, ry - 0.5, rz - 0.1), crane.heading + 0.4], { fixed: true, pose: 'arms_crossed' });
  g.hum('crane', { at: 'crane', vol: 0.5 });
  return { foreman, w2 };
}
// Looking up at the chariot from its foot, against open sky.
const [gx, gy, gz] = MON.grip;
const hero = (g, o = {}) => K.shot(g, MON.at(-9.2, 1.2, 6.2), MON.at(-0.4, MON.top + 3.6, -0.2), { fov: 46, sec: 6, push: 0.06, fit: 8, ...o });
const close = (g, o = {}) => K.shot(g, MON.at(-7.8, 2.4, 2.6), [gx + 0.6, gy - 1.0, gz], { fov: 38, sec: 5, push: 0.08, fit: 5, ...o });
function aboard(g, z = -20) {
  const car = g.car('cruiser', 'cruiser', [6.1, 0, z, K.PI]);
  const c = K.crew(g, ['phil', 'stu', 'alan'], [6.1, z], 'rough', { swap: false, idle: false });
  c.baby = g.add('baby', car.pos); K.load(g, car, [c.phil, c.stu, c.alan, c.baby]);
  c.phil.mark('shades'); g.hold(true);
  return { car, ...c };
}
// Traffic hemming the cruiser in: [lane, metres ahead]. Most of it sits beside and behind, where the cabin cameras look.
const JAM = [[6.1, 9, 'sedan'], [6.1, 17, 'van'], [6.1, -8, 'taxi'], [6.1, -17, 'sedan'], [2.5, -2, 'taxi'], [2.5, -10, 'suv'], [2.5, 10, 'luxury'], [9.7, -4, 'sedan'], [9.7, -13, 'pickup'], [9.7, 11, 'suv']];
function jam(g, car) {
  return JAM.map(([x, ahead, kind], i) => g.car('jam' + i, kind, [x, 0, car.pos[2] - ahead, K.PI], { solid: false, data: { seed: i * 7 + 3, traffic: true } }));
}

export default {
  id: 'cruiser', lines, places: ['forecourt', 'strip'], cast: ['phil:rough', 'stu:rough', 'alan:rough', 'baby', 'valet', 'man:worker'],
  props: ['cruiser', 'car_seat', 'mattress', 'ticket', 'keys', 'clipboard', 'sedan', 'taxi', 'cone'],
  memo: { bluffed: true },
  clues: [
    { id: 'impaled', title: 'Mattress on the statue', text: 'Doug’s mattress ended up on the raised arm of the chariot statue. Thrown from a window?', time: '??:??', scene: 1 },
    { id: 'squadcar', title: 'A police cruiser', text: 'The valet ticket belongs to a squad car. Sid’s convertible is missing too.', time: '5:15 AM', scene: 2 },
  ],
  photos: [{ id: 'salute', title: 'On patrol', text: 'Four friends salute beside a suspiciously available squad car.', art: 'assets/morning/photos/salute.webp' }],
  scenes: [
    { id: 'valet', title: 'The ticket', place: 'forecourt', with: M, script: [958, 967], film: [1899, 1914], async run(g) {
      const { phil } = K.crew(g, ['phil', 'alan', 'stu'], [1.5, 0, -6.8, 0], 'rough', { baby: true, swap: false });
      const valet = g.add('valet', 'valet'); workers(g);
      K.open(g, 'Your Car, Officers', '', 'caper'); g.energy(0.3);
      await g.cut(() => K.establish(g, [18, 2.2, 16], [0, 2.2, -6], [13, 1.8, 12], { sec: 3, fov: 32, blur: 0.15 }));
      await g.reach([-1.5, -4.2], 'Walk out to the valet stand');
      await g.cut(async () => {
        K.stage(g, { phil: [-1.9, 0, -5.4, 1.4], alan: [0.3, 0, -5.2, -1.6], stu: [-0.7, 0, -6.9, -0.2] });
        await g.talk('valet');
      });
      await g.use('valet_front', 'Hand over the valet ticket', { text: 'Give the ticket to the valet', r: 2.2 });
      phil.hold('ticket'); await phil.play('give', { sec: 0.8, with: valet }); phil.hold(null); valet.hold('ticket'); valet.play('nod');
      g.sound('paper'); valet.run([-20, -2], { speed: 4 }).then(() => valet.hide());
      await g.wait(0.8);
    } },

    { id: 'mattress', title: 'Something on the statue', place: 'forecourt', with: M, script: [968, 983], film: [1914, 1952], async run(g) {
      const { stu, phil } = K.crew(g, ['stu', 'phil', 'alan'], [1, 0, -1.5, 0.5], 'rough', { baby: true });
      const { foreman } = workers(g); g.music('mystery', { energy: 0.3 });
      g.photo('salute', 'photo');
      g.cue('lift', 0);
      await g.cut(async () => {
        close(g);
        await g.talk('crane', { cam: false });
        g.cam.frame(stu, 'medium', { sec: 3 }); await g.talk(['spot.1'], { cam: false });
        g.sound('sting_reveal');
        hero(g, { sec: 4, push: 0, to: { from: MON.at(-8.4, 1.1, 5.4), fov: 43 } });
        await g.talk(['spot.2'], { cam: false });
      });
      await g.reach('statue_view', 'Get a closer look at the statue', { r: 3 });
      hero(g, { sec: 12 });
      await g.play('deduce', { mode: 'ask', text: 'Study the scene', rounds: [
        { q: 'Whose mattress is that?', options: ['Housekeeping’s spare', 'The one missing from Doug’s bed', 'The statue’s'], answer: 1 },
      ] });
      g.clue('impaled'); g.cam.chase({ blend: 0.6 });
      g.hint('Phil does the talking. {swap} to switch, or just walk up', 5);
      await g.use(foreman, 'Ask what happened', { text: 'Find out what happened', need: 'phil', r: 2.6 });
      await g.cut(async () => {
        K.stage(g, { phil: [9.4, 0, 15.5], stu: [8.2, 0, 15.9], alan: [9.6, 0, 14.2] }, foreman.pos); foreman.turn(phil, true);
        await g.talk('ask');
        const r = await g.play('bluff', { with: 'foreman', label: 'Suspicion', rounds: [{ q: 'Play it cool', options: [
          { line: 'laugh.1', heat: -0.4, reply: 'salute.1', need: 'phil' },
          { line: 'deny.1', heat: 0.8 },
        ] }] });
        g.memo.bluffed = r.slips !== undefined ? !r.slips : (r.heat ?? 0) < 0.5;
        if (!g.memo.bluffed) await K.react(g, foreman, 'confused', { with: phil });
        g.cue('lift', 1);
        close(g, { sec: 3 }); await g.wait(g.quick ? 0.05 : 2.2);
        K.stage(g, { phil: [8, 0, 12.5, -1.4], stu: [6.5, 0, 12.3, 1.6], alan: [7.4, 0, 11, 0] });
        await g.talk('how');
      });
    } },

    { id: 'officers', title: 'Act natural', place: 'forecourt', with: M, script: [984, 1000], film: [1952, 1980], async run(g) {
      const { phil, stu, alan, baby } = K.crew(g, ['phil', 'stu', 'alan'], 'curb', 'rough', { spots: ['a', 'b'], baby: true, swap: false });
      K.stay([stu, alan]); g.cue('lift', 1);
      const car = g.car('cruiser', 'cruiser', 'car_in'); const valet = g.add('valet', 'car_in'); car.seat(valet, 0);
      g.music('none');
      await g.cut(async () => {
        g.cam.shot({ from: [11, 1.1, 7.5], at: [-10, 1, 3], fov: 20, track: car, trackUp: 0.8, blur: 0.4 });
        await K.drive(g, car, 'car', { sec: g.quick ? 0.1 : 4 });
        g.sound('car_door'); car.unseat(valet); valet.place([-2.9, 0, 0.8, K.PI - 0.5]); valet.hold('keys');
        // past the friends' backs onto the valet and the cruiser
        K.stage(g, { phil: [-0.9, 0, -1.7, -0.6], alan: [-2.0, 0, -2.4, -0.3], stu: [0.3, 0, -2.4, -0.7] });
        K.shot(g, [1.2, 1.55, -7.2], [-1.9, 1.3, 0.8], { fov: 24, sec: 4, push: 0.04, fit: 3.2, blur: 0.5, subject: valet });
        await g.talk('arrive', { cam: false });
        g.sound('sting_comic');
        K.shot(g, [0.5, 1.65, 1.7], [-0.9, 1.5, -2.1], { fov: 30, sec: 4, push: 0.04, fit: 3.2, blur: 0.5, subject: phil });
        for (const a of [phil, stu, alan]) a.emote('shocked');
        await g.wait(1); await g.talk('cool', { cam: false });
      }, { keepCam: true });
      g.clue('squadcar'); g.music('sneak', { energy: 0.5 });
      K.shot(g, [0.3, 1.65, 1.6], [-0.9, 1.45, -2.1], { fov: 32, sec: 6, push: 0.03, fit: 3.2, blur: 0.5, subject: phil });
      await K.strain(g, { text: 'Act like a police officer', label: 'Look official', meter: 'Cool', sec: 5, onPress: s => { if (!s.p || s.t - s.p > 1.5) { s.p = s.t; phil.emote('smug'); } },
        step: s => stu.emote(s.v < 0.4 ? 'scared' : 'determined', 0.8) });
      for (const a of [phil, stu, alan]) a.emote('neutral');
      await g.cut(async () => {
        valet.place([-1.5, 0, -0.5, K.PI - 0.4]); phil.place([-0.9, 0, -1.7, -0.46]);
        await g.talk('tip'); valet.hold(null); phil.hold('keys'); valet.walk(g.spot('valet'));
      });
      await g.use([1.0, 1.3], 'Get in the cruiser', { text: 'Get in before anyone asks questions', r: 2.5 });
      K.control(g, alan); alan.place([-1.2, 0, 5.0, K.PI]); car.seat(phil, 0); car.seat(stu, 1); phil.hold(null);
      g.cam.shot({ from: [-5, 1.6, 9.5], at: [-1, 1.1, 4], fov: 28, blur: 0.4 });
      await g.play('fiddle', { kind: 'pack', verb: 'Buckle', sound: 'lock', label: 'Buckle Carlos in', steps: 3, text: 'Buckle Carlos into his car seat' });
      baby.carriedBy(null); car.seat(baby, 3); g.sound('lock'); g.sound('baby_coo');
      await K.over(g, 'buckle');
      car.seat(alan, 2); g.sound('car_door'); g.sound('engine_start');
      g.cam.shot({ from: [-6, 1.4, -1], at: [4, 1, 3], fov: 36, track: car, trackUp: 0.8 });
      await g.race(K.drive(g, car, 'car_out', { speed: 9, through: true }), g.wait(2.5));
      await g.fadeOut(0.4);
    } },

    { id: 'jam', title: 'Gridlock', place: 'strip', with: { variant: 'day', amb: 'car' }, script: [1001, 1018], film: [1980, 2018], async run(g) {
      const { car, phil, baby } = aboard(g, -60); const traffic = jam(g, car);
      g.music('none'); g.sound('horn', { vol: 0.5 });
      // Crawl forward in the jam while they argue.
      let done = false; const talk = K.carTalk(g, car, 'jam').then(() => { done = true; });
      g.goal('Inch through traffic'); g.hint('Push forward to crawl. {alt} honks', 5);
      await g.minigame({
        kind: 'crawl', buttons: ['alt'], labels: { alt: 'Horn' }, state: { d: 0 },
        step(s, dt, g, inp) {
          const go = inp.y > 0.2 || inp.held.use ? 1 : 0;
          car.speed += (go * K.FEEL.crawlMps - car.speed) * Math.min(1, dt * 3);
          const lim = s.d < K.FEEL.crawlM + s.t * 0.8; if (!lim) car.speed *= 0.8;
          const m = car.speed * dt; car.pos[2] -= m; s.d += m; car.brake = !go;
          // the queue keeps pace, so the cruiser stays boxed in however far it crawls
          for (const t of traffic) { t.speed = Math.max(0.5, car.speed); t.pos[2] -= m; }
          if (inp.take('alt')) { g.sound('horn', { rate: g.rand.range(0.95, 1.05) }); g.points(5); }
          if (done && (s.d > 4 || s.t > 40 || g.quick)) return true;
        },
        bot(s, inp) { inp.y = 1; },
      });
      await talk; car.speed = 0; g.goal(''); for (const t of traffic) t.speed = 0;
      await g.cut(() => K.carTalk(g, car, 'siren'));
      K.carCam(g, car, 'dash');
      await g.react({ label: 'Hit the siren', sec: 2.5 });
      car.siren = true; car.lights = true; g.sound('siren_whoop'); g.music('chase', { energy: 0.7 }); g.shake(0.2);
      baby.setPose('happy'); g.sound('baby_laugh');
      for (const t of traffic) if (t.pos[0] === 6.1 && t.pos[2] < car.pos[2]) t.glide([t.pos[0] + 2.2, 0, t.pos[2] - 4, K.PI - 0.3], 2.5);
      phil.hold('radio'); g.sound('pa_click');
      await g.cut(() => K.carTalk(g, car, 'pa', { n: 3 }));
    } },

    { id: 'siren', title: 'Make a hole', place: 'strip', with: { variant: 'day' }, script: [1019, 1032], film: [2018, 2042], async run(g) {
      const { car, baby } = aboard(g, -150); car.siren = true; car.lights = true; baby.setPose('happy');
      g.music('chase', { energy: 0.9 }); g.hold(false);
      const giggle = () => { g.sound('baby_laugh', { vol: 0.7 }); };
      await g.play('drive', {
        car: 'cruiser', distance: 900, traffic: 0.7, siren: 'on', hazards: 2, hazard: 'cone', maxSpeed: 30, hint: 'The siren parts traffic. {alt} toggles it', text: 'Clear a path to the hospital', lines: 'drive', passengers: ['stu', 'alan'],
        events: [{ at: 0.25, run: giggle }, { at: 0.55, run: giggle }, { at: 0.8, run: () => { g.emit('feat', { kind: 'siren', n: 1 }); giggle(); } }],
      });
      g.sound('siren_whoop');
      await g.fadeOut(0.5);
    } },
  ],
};
