import lines from './lines/pickup.js';
import * as K from '../morning/kit.js';
import * as C from '../morning/cards.js';

function waiting(g) {
  const car = g.car('classic', 'classic', 'car', { state: 'topdown' });
  const doug = g.add('doug', 'doug:day', 'car'), alan = g.add('alan', 'alan:day', 'car');
  car.seat(doug, 0); car.seat(alan, 2);
  return { car, doug, alan };
}
function students(g) {
  [[-3.4, -13], [2.6, -13], [0.6, -11.4]].forEach(([x, z], i) => K.extra(g, 'seat' + i, 'teen', [x, 0, z - 0.55, 0], { name: 'Student' }).sit([x, 0, z - 0.55, 0], { pose: i % 2 ? 'sit_slump' : 'sit_table' }));
  return ['k1', 'k2', 'k3', 'k4'].map((m, i) => K.extra(g, 'kid' + (i + 1), 'teen', m, { name: 'Student', hold: i < 3 ? 'envelope' : null }));
}

export default {
  id: 'pickup', lines, places: ['fri-school', 'fri-home'], cast: ['phil:day', 'doug:day', 'alan:day', 'stu:day', 'melissa:home', 'teen'],
  props: ['classic', 'envelope', 'cash', 'marker', 'duffel', 'suitcase', 'chips', 'book', 'mug'],
  memo: { honest: 0 },
  clues: [
    { id: 'fund', title: 'The Vegas envelope', text: 'Field-trip money, temporarily reassigned. Probably.', time: 'Friday 3 PM', scene: 0 },
    { id: 'napa', title: 'The Napa story', text: 'As far as Melissa knows, this is a quiet wine weekend.', time: 'Friday', scene: 4 },
  ],
  scenes: [
    { id: 'class', title: 'Field-trip fund', place: 'fri-school', script: [177, 203], film: [364, 404], async run(g) {
      const phil = g.lead('phil:day', 'start'); const kids = students(g);
      const max = K.extra(g, 'max', 'teen', 'max', { name: 'Max', pose: 'idle_nervous' });
      K.open(g, 'The Getaway', 'Friday, last period', 'swagger'); g.energy(0.3);
      g.sound('doorbell', { rate: 1.4 });
      await g.cut(async () => { K.shot(g, [1.9, 1.35, -13.8], [-1.3, 1.45, -6.6], { fov: 20, sec: 6, fit: 1.6, blur: 0.6, push: 0.05, subject: phil }); await g.talk('bell', { cam: false }); });
      phil.place([0.6, 0, -8.3, K.PI + 0.3]);
      await g.gather(Object.fromEntries(kids.slice(0, 3).map((k, i) => [k.id, { at: k, label: 'Collect $90', r: 1.8, solo: true, run: async () => {
        k.turn(phil); k.play('give', { with: phil }); await g.wait(0.4); k.hold(null); g.sound('cash', { rate: 1 + i * 0.08 }); g.points(90, 'cash');
        K.bg(g, 'pay' + (i + 1));
      } }])), { text: 'Collect the field-trip money', hint: 'Students holding envelopes owe ninety dollars' });
      await K.hush(g, 3);
      await g.use(max, 'Check on Max', { text: 'Max hasn’t paid', r: 2.2 });
      await g.cut(async () => {
        max.turn(phil, true); phil.turn(max, true); await g.talk('max');
        await K.pickOne(g, 'Max is seventy dollars short', [
          { text: 'Cover the rest for him', need: 'phil', good: true },
          { text: 'Cover it, and call it a loan', value: 1 },
        ]);
        await g.talk('cover'); g.sound('cash');
      });
      await g.use('tdesk', 'Stash the cash', { text: 'Put the money somewhere safe', r: 1.8 });
      const env = K.item(g, 'env', 'envelope', [-1.2, 0.8, -7.4]);
      g.cam.shot({ from: [-0.6, 1.9, -6.5], at: [-1.3, 0.8, -7.4], fov: 45, blend: 0.4 });
      await g.play('fiddle', { kind: 'count', label: 'Count the cash', steps: 6, each: 90, text: 'Count the weekend fund' });
      phil.hold('marker'); g.card({ title: 'Field-trip fund', text: 'Relabelled.', paint: C.envelope });
      await K.over(g, 'envelope'); await g.wait(g.quick ? 0 : 1); g.card(null);
      phil.hold(null); env.hide(); g.clue('fund');
    } },

    { id: 'escape', title: 'No more questions', place: 'fri-school', script: [204, 217], film: [404, 430], async run(g) {
      const { car } = waiting(g); const phil = g.lead('phil:day', 'door_in'); phil.hold('duffel', 'L');
      g.music('sneak', { energy: 0.4 });
      await g.cut(() => K.carTalk(g, car, 'curb'));
      const a1 = K.extra(g, 'asker', 'teen', 'q1', { name: 'Student', hold: 'book' });
      const a2 = K.extra(g, 'asker2', 'teen', 'q2', { name: 'Student' });
      const a3 = K.extra(g, 'asker3', 'teen', 'q3', { name: 'Student', hold: 'paper' });
      K.bg(g, 'escape');
      let caught = false;
      await g.play('sneak', { to: 'curb', r: 2, text: 'Slip past the students to the car', hint: 'Stay out of their sight. {alt} tosses a distraction', noise: 'phone_ring', tricks: 3, caught: 'Cornered about homework! Try again.',
        onSeen: () => { if (!caught) { caught = true; g.say('caught.1', { wait: false }); } }, watchers: [
        { actor: 'asker', path: ['q1', 'q1b'], fov: 1.1, range: 5 },
        { actor: 'asker2', path: ['q2', 'q2b'], fov: 1.1, range: 5 },
        { actor: 'asker3', path: ['q3', 'q3b'], fov: 1.1, range: 5 },
      ] });
      if (!caught) { a2.place(g.world.free(phil.at(2.5, 0, -3))); await K.over(g, 'caught'); }
      await K.hush(g, 3);
    } },

    { id: 'car', title: 'Over the door', place: 'fri-school', script: [218, 230], film: [430, 448], async run(g) {
      const { car } = waiting(g); const phil = g.lead('phil:day', [2.2, 0, 10.8, 0.1]); phil.hold('duffel', 'L');
      g.music('swagger', { energy: 0.6 });
      await g.reach([2.5, 14.3], 'Get to the convertible', { r: 1.5 });
      await g.cut(async () => { phil.place([2.6, 0, 14.4, 0]); await K.carTalk(g, car, ['car.1'], { n: 3 }); await K.carTalk(g, car, ['car.2']); }, { keepCam: true });
      K.carCam(g, car, 'sideL', { rel: [-5.5, 1.3, 1.8], fov: 30 });
      await g.react({ label: 'Vault over the door', sec: 2.2 });
      await g.cut(async () => {
        phil.hold(null, 'L'); phil.fixed = true; phil.play('jump_joy', { sec: 0.7 }); g.sound('whoosh');
        await phil.glide(car.at(0.38, 0.3, -0.15), 0.6, { arc: 0.9 });
        car.seat(phil, 1); g.sound('thud'); g.shake(0.2);
        await K.carTalk(g, car, K.seq(g, 'go', 'who'));
        g.sound('engine_rev'); g.music('roadtrip', { energy: 0.6 });
        g.cam.shot({ from: [-4, 1.2, 12], at: car.pos, fov: 34, track: car, trackUp: 0.7 });
        await g.race(K.drive(g, car, 'car_out', { speed: 12, through: true }), g.wait(2.6));
        await g.fadeOut(0.4);
      });
    } },

    { id: 'pack', title: 'Supervised packing', place: 'fri-home', script: [231, 247], film: [448, 479], async run(g) {
      const stu = g.lead('stu:day', [3.7, 0, 1.0, 1.4]); const mel = g.add('melissa', [5.6, 0, 0.3, -1.2], { pose: 'arms_crossed', hold: 'mug' });
      K.prop(g, 'case', 'luggage', [4.9, 0.62, -1.5, 1.57], { size: [0.6, 0.25, 0.4] });
      g.music('lounge', { energy: 0.2 });
      const things = [
        ['sun', 'Sunscreen', 'dresser', [4.2, 0.92, 3.65], 'water', true],
        ['guide', 'Wine country guidebook', 'shelf', [-4.4, 1.0, -0.3], 'book', true],
        ['sweater', 'Sensible sweater', 'wardrobe', [6.35, 1.1, 1.6], 'jacket', true],
        ['chips', 'Lucky poker chips', 'ctable', [-1.7, 0.47, 1.0], 'chips', false],
        ['shades', 'Flashy sunglasses', 'sideboard', [0.8, 0.92, -3.6], 'shades', false],
      ];
      await K.scene(g, ['pack.1']);
      mel.watch(stu);
      const follow = g.every(() => { if (!g.cine) mel.turn(stu); });
      let packed = 0, warned = false;
      const items = {};
      for (const [id, label, m, pos, what, ok] of things) {
        const t = K.item(g, id, what, pos, { lie: true, scale: 1.3 });
        items[id] = { at: m, label: `Pack: ${label}`, r: 1.5, up: 1.3, extra: !ok, solo: true, run: async () => {
          if (!ok) { g.sound('ui_no'); mel.emote('angry'); if (!warned) { warned = true; await K.over(g, 'wrongpack'); } else g.note('Melissa narrows her eyes'); mel.emote('neutral'); return; }
          await K.take(g, stu, t); packed++; g.meter('packed', 'Packed for “Napa”', packed / 3, { text: `${packed}/3` });
          if (id === 'sun') await K.over(g, ['pack.2']);
        } };
      }
      g.hint('Pack only what a man would take to wine country', 5);
      await g.gather(items, { text: 'Pack for a wine weekend' });
      follow(); g.meter('packed', null);
      await g.use('bag', 'Zip up the suitcase', { text: 'Close the suitcase', r: 1.8 });
      await g.play('fiddle', { kind: 'pack', label: 'Fold and zip', steps: 3 });
      g.sound('zipper');
      await g.cut(async () => { K.stage(g, { stu: [3.6, 0, -0.6], melissa: [3.4, 0, 1.0] }); stu.turn(mel, true); mel.turn(stu, true); await g.talk('callme'); });
    } },

    { id: 'napa', title: 'A quiet wine weekend', place: 'fri-home', script: [248, 295], film: [479, 556], async run(g) {
      const stu = g.lead('stu:day', [0.4, 0, -1.3, -0.4]); stu.hold('suitcase', 'L');
      const mel = g.add('melissa', [-1.3, 2.5], { hold: 'mug' }); mel.sit([-1.45, 0, 2.45, K.PI - 0.35]);
      g.music('sneak', { energy: 0.2 });
      await g.reach([-1.2, 0.1], 'Say goodbye to Melissa', { r: 1.0 });
      await g.cut(async () => {
        await g.fadeOut(0.25); stu.hold(null, 'L'); stu.sit([-2.25, 0, 2.45, K.PI + 0.35]); g.fadeIn(0.3);
        K.shot(g, [-1.2, 1.2, -0.9], [-1.85, 1.08, 2.45], { fov: 17, sec: 20, push: 0.06, fit: 1.6, blur: 0.6, subject: mel, light: { with: 'stu' } });
        await g.talk('worry', { cam: false });
        const r = await g.play('bluff', { with: 'melissa', label: 'Melissa’s suspicion', rounds: [
          { q: 'Calm her down', options: [{ line: 'napa.1', heat: -0.5 }, { line: 'slip.1', heat: 0.7 }] },
          { ask: 'phil.1', options: [{ line: 'phil.2', heat: -0.5 }, { text: '“Phil has really matured lately.”', heat: 0.4 }] },
        ] });
        g.memo.honest = r.slips ?? ((r.heat ?? 0) > 0.5 ? 1 : 0);
        await g.talk(K.seq(g, 'threat', 'mature'), { shots: ['close', 'two', 'close'] });
        g.clue('napa');
        g.music('none'); g.sound('horn');
        K.shot(g, [-2.3, 1.2, -0.8], [-1.85, 1.1, 2.45], { fov: 16, sec: 6, push: 0.04, fit: 1.6, blur: 0.6, subject: stu, light: { with: 'melissa' } });
        await g.talk('holler', { cam: false });
        stu.emote('pained'); mel.emote('smug'); await g.wait(1);
        await g.talk('leave', { shots: ['close', 'close', 'two'] });
      });
      stu.stand([-2.6, 0, 1.6, K.PI]); stu.hold('suitcase', 'L'); stu.emote('neutral');
      g.music('roadtrip', { energy: 0.5 }); g.cam.chase({ blend: 0.4 });
      await g.use('door', 'Leave for “Napa”', { text: 'Get out while you can', act: 'open_door' });
      g.sound('door_open'); await g.fadeOut(0.5);
    } },
  ],
};
