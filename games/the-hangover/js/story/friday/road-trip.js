import lines from './lines/road-trip.js';
import * as K from '../morning/kit.js';

const FOUR = ['doug', 'phil', 'stu', 'alan'];
function aboard(g, z, lead = 'doug') {
  const car = g.car('classic', 'classic', [7.2, 0, z, K.PI], { state: 'topdown' });
  const c = K.crew(g, [lead, ...FOUR.filter(n => n !== lead)], [7.2, z], 'day', { swap: false, idle: false });
  K.load(g, car, [c.doug, c.phil, c.alan, c.stu]);
  c.phil.mark('shades'); c.doug.mark('shades');
  return { car, ...c };
}
// A few cars streaming past during scripted stretches.
function traffic(g, car, n = 5) {
  const kinds = ['sedan', 'suv', 'pickup', 'truck', 'van'];
  const list = Array.from({ length: n }, (_, i) => {
    const oncoming = i % 2 === 0, x = oncoming ? (i % 4 ? -7.2 : -3.6) : 3.6;
    const t = g.car('tr' + i, kinds[i % kinds.length], [x, 0, car.pos[2] - 60 - i * 70, oncoming ? 0 : K.PI], { solid: false, data: { seed: i + 5, traffic: true } });
    t.speed = oncoming ? 28 : 30; return t;
  });
  return g.every(dt => list.forEach((t, i) => {
    const dir = t.pos[0] < 0 ? 1 : -1; t.pos[2] += dir * t.speed * dt;
    const rel = t.pos[2] - car.pos[2];
    if (rel > 80) t.pos[2] = car.pos[2] - 300 - i * 30; else if (rel < -420) t.pos[2] = car.pos[2] + 60;
  }));
}

export default {
  id: 'road-trip', lines, places: ['highway', 'fri-gas'], cast: FOUR.map(n => n + ':day').concat(['man:old', 'man:clerk']),
  props: ['classic', 'truck', 'sedan', 'pickup', 'beer', 'water', 'book', 'cash', 'cards'],
  memo: { swerved: true },
  clues: [
    { id: 'manual', title: 'Alan’s care manual', text: 'Tracy’s rules: no gambling, and go easy on the drinks.', time: 'Friday', scene: 2 },
    { id: 'counting', title: 'Alan studies card counting', text: 'He calls it guaranteed income and wants a spotter.', time: 'Friday', scene: 4 },
  ],
  scenes: [
    { id: 'wheel', title: 'Precious cargo', place: 'highway', script: [296, 314], film: [556, 599], async run(g) {
      const { car, phil } = aboard(g, -20); phil.hold('beer');
      K.open(g, 'Vegas, Baby', 'Interstate 15, somewhere past the last tree', 'roadtrip');
      const run = K.cruise(g, car, 24), stopT = traffic(g, car);
      await g.cut(async () => {
        K.carCam(g, car, 'grille'); phil.setPose('sit_cheer');
        await g.wait(1.2); await g.talk('yahoo', { cam: false });
        K.carCam(g, car, 'side'); await g.wait(1.2); phil.setPose('sit_ride');
      });
      run.stop(); stopT(); for (const t of [...g.things.values()]) if (t.id.startsWith('tr')) t.remove();
      await g.play('drive', { car: 'classic', distance: 700, traffic: 0.35, careful: true, maxSpeed: 27, text: 'Drive carefully toward Vegas', hint: '{move} to drive. Don’t scratch Sid’s car', lines: 'wheel', passengers: ['phil', 'stu', 'alan'], rolling: true, hazards: 1, hazard: 'cone' });
      await g.cut(() => { const r = K.cruise(g, car, 24); return K.carTalk(g, car, 'dad').then(() => r.stop()); });
    } },

    { id: 'lane', title: 'Totally clear', place: 'highway', script: [315, 347], film: [599, 661], async run(g) {
      const { car, doug, alan, stu, phil } = aboard(g, -900);
      g.music('roadtrip', { energy: 0.5 });
      await g.play('drive', { car: 'classic', distance: 650, traffic: 0.4, careful: true, maxSpeed: 27, text: 'Keep cruising. Ignore Phil', lines: 'married', passengers: ['phil', 'stu', 'alan'], rolling: true, hazards: 1, hazard: 'cone' });
      car.place([7.2, 0, Math.max(car.pos[2], -2400), K.PI]);
      const run = K.cruise(g, car, 24, { lane: 1.6 });
      await g.cut(() => K.carTalk(g, car, K.seq(g, 'single', 'lane')), { keepCam: true });
      // The truck in the blind spot.
      const truck = g.car('truck', 'truck', [3.6, 0, car.pos[2] + 16, K.PI], { solid: false });
      let closing = 9; const stopK = g.every(dt => { truck.speed = run.mps + closing; truck.pos[2] -= truck.speed * dt; });
      run.x = 5.6; K.carCam(g, car, 'chase', { rel: [1.5, 2.6, -9], relAt: [-1.5, 1.2, 6] });
      await g.wait(g.quick ? 0.05 : 0.7);
      g.sound('truck_horn'); g.music('none');
      const r = await g.react({ label: 'Swerve!', sec: K.FEEL.swerveWindowSec, once: true, slow: K.FEEL.on.slowmo ? K.FEEL.swerveSlow : 0 });
      g.memo.swerved = r !== 'miss';
      run.x = 8.6; g.sound('skid'); g.shake(r === 'miss' ? 0.8 : 0.5); g.effect('skid', { pos: car.at(0, 0.1, -2) });
      closing = 14;
      await g.cut(async () => {
        for (const a of [doug, stu]) a.emote('scared'); alan.emote('laugh'); phil.emote('grin');
        K.carCam(g, car, 'hood', { rel: [0.5, 1.5, 4.5], fov: 42 });
        g.tween(1.6, u => { car.roll = Math.sin(u * 9) * 0.05 * (1 - u); car.heading = K.PI + Math.sin(u * 7) * 0.12 * (1 - u); });
        await g.talk(['miss.1'], { cam: false });
        await K.carTalk(g, car, ['miss.2', 'miss.3', 'miss.4']);
        for (const a of [doug, stu, alan, phil]) a.emote('neutral');
        await g.fadeOut(0.5);
      });
      stopK(); run.stop(); car.roll = 0;
    } },

    { id: 'gas', title: 'Guard duty', place: 'fri-gas', script: [348, 370], film: [661, 710], async run(g) {
      g.car('classic', 'classic', 'car', { state: 'topdown' });
      g.car('other', 'pickup', 'other');
      const c = K.crew(g, ['alan', 'doug', 'phil'], [1.6, 0, -1.2, 0.2], 'day', { spots: ['talk1', 'talk2'], swap: false });
      K.stay([c.doug, c.phil]); c.phil.mark('shades');
      const old = K.extra(g, 'oldman', 'man:old', 'old_from', { name: 'Old timer' });
      g.music('desert', { energy: 0.3 });
      await g.cut(async () => {
        await K.establish(g, [14, 2.5, 14], [0, 2, -4], [9, 1.8, 10], { sec: 2.5 });
        old.walk('old', { speed: 2.2 }); await g.wait(2.5); old.place('old');
      });
      await g.use(old, 'Defend the convertible', { text: 'Guard Sid’s car from admirers', r: 3 });
      await g.cut(async () => { c.alan.turn(old, true); old.turn(c.alan, true); await g.talk('guard'); });
      await g.choose([{ text: 'Glare until he leaves', need: 'alan' }, { text: 'Spread your arms across the hood' }], { title: 'Alan’s security protocol' });
      c.alan.play('flex', { sec: 1.2, upper: true }); g.points(60);
      old.play('shake_head'); old.walk('old_out', { speed: 1.6 });
      await g.wait(1);
      K.control(g, c.doug); c.alan.stay = true; g.leave(c.alan);
      await g.use(c.phil, 'Talk about Alan', { text: 'Have a word with Phil', r: 3 });
      await g.cut(async () => {
        K.stage(g, { doug: 'talk1', phil: 'talk2', alan: [0.8, 0, 0.5, 0.4] });
        await g.talk(K.seq(g, 'odd', 'rules'));
      });
      g.clue('manual');
    } },

    { id: 'store', title: 'One water', place: 'fri-gas', script: [371, 393], film: [710, 754], async run(g) {
      g.car('classic', 'classic', 'car', { state: 'topdown' });
      const c = K.crew(g, ['stu', 'doug', 'phil'], [0.3, 0, -13.0, K.PI], 'day', { spots: ['g1', 'g2'], swap: false });
      K.stay([c.doug, c.phil]);
      const cashier = K.extra(g, 'cashier', 'man:clerk', 'cashier', { name: 'Cashier' });
      const bottle = K.item(g, 'water', 'water', [1, 1.1, -17.15], { lie: false, scale: 1.4 });
      g.music('lounge', { energy: 0.2 });
      await g.use('fridge', 'Take a bottle of water', { text: 'Buy a water for the road', r: 1.8 });
      await K.take(g, c.stu, bottle, 'water');
      await g.use('counter', 'Pay at the counter', { text: 'Pay for the water', r: 2 });
      await g.cut(async () => {
        K.stage(g, { stu: 'counter', doug: 'g1', phil: 'g2' });
        await g.talk('water');
        c.stu.turn(-K.PI / 2, true); c.doug.turn(c.stu, true); c.phil.turn(c.stu, true);
        await g.talk(K.seq(g, 'lie', 'strange', 'cruise.1'));
        await K.pickOne(g, 'Set the record straight', [{ line: 'cruise.2', good: true, need: 'stu' }]);
        await K.react(g, c.phil, 'tired', { with: c.stu, clip: 'facepalm' });
        await g.talk('pay');
      });
      await g.choose([{ text: 'Pay with exact change', need: 'stu' }, { text: 'Let Phil’s envelope handle it', need: 'phil' }], { title: 'Who pays the $32.50?' });
      g.sound('register'); c.stu.hold(null); cashier.play('nod');
      await g.fadeOut(0.4);
    } },

    { id: 'cards', title: 'Guaranteed income', place: 'highway', with: { variant: 'dusk' }, script: [394, 423], film: [754, 826], async run(g) {
      const { car, alan } = aboard(g, -1800, 'alan'); alan.hold('book'); g.hold(true);
      g.music('roadtrip', { energy: 0.4 });
      const run = K.cruise(g, car, 26); traffic(g, car, 4);
      await g.cut(() => K.carTalk(g, car, K.seq(g, 'book', 'system')), { keepCam: true });
      K.carCam(g, car, 'rear', (g.aspect || 1.78) < 1 ? K.seatCam(car, alan) : { rel: [0.05, 1.62, -0.3], relAt: [-0.1, 1.08, -1.05], fov: 58 });
      g.hint('Help Alan practise keeping count', 4);
      await g.play('deduce', { mode: 'ask', text: 'Practise counting with Alan', rounds: [
        { q: 'Low cards add one. A 5 and a 3 come out. The count is…', options: ['Zero', 'Plus two', 'Purple'], answer: 1 },
        { q: 'High cards subtract one. Then a king appears. Now the count is…', options: ['Plus one', 'Plus three', 'Minus ten'], answer: 0 },
      ] });
      g.clue('counting'); g.sound('card_flip');
      await g.cut(async () => {
        await K.carTalk(g, car, 'smart');
        g.energy(0.9); g.cue('skyline', 1);
        K.carCam(g, car, 'chase', { rel: [0, 1.6, -7], relAt: [0, 3, 30], fov: 50 });
        await g.wait(1); await g.talk('arrive', { cam: false }); await g.wait(1.5);
        await g.fadeOut(0.6);
      });
      run.stop();
    } },
  ],
};
