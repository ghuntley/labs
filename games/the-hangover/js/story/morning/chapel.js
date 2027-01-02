import lines from './lines/chapel.js';
import * as K from './kit.js';
import * as C from './cards.js';

const PHOTO = 'assets/morning/photos/wedding.webp';
const front = g => K.stage(g, { stu: 'a', phil: 'b', alan: [0.2, 0, -2.3, K.PI], eddie: [0, 0, -4.9, 0] });
function inside(g, order = ['stu', 'phil', 'alan'], o = {}) {
  const c = K.crew(g, order, 'front', 'late', { baby: o.baby ?? true, swap: o.swap ?? false });
  c.eddie = g.add('eddie', 'eddie'); c.asst = g.add('assistant', 'assist', { name: 'Assistant' });
  front(g); K.stay(c.all); return c;
}
function outside(g, order = ['stu', 'phil', 'alan']) {
  const car = g.car('cruiser', 'cruiser', 'car');
  const c = K.crew(g, order, 'a', 'late', { swap: false });
  K.stage(g, { stu: 'a', phil: 'b', alan: 'c' }, [7.6, 0, 4.3]); K.stay(c.all);
  return { car, ...c };
}
function ambushers(g, car) {
  const suv = g.car('suv', 'suv', [-3.5, 0, 7.5, 2.2]);
  const t1 = g.add('thug1', [0.7, 0, 3.6, K.PI / 2], { hold: 'bat', pose: 'threaten' });
  const t2 = g.add('thug2', [4.2, 0, 5.8, K.PI], { hold: 'bat', pose: 'threaten' });
  return { suv, t1, t2 };
}
const bleat = g => { g.sound('goat', { vol: 0.8, at: 'pen' }); g.cue('goat'); g.note('A goat bleats next door', 1.8); };

export default {
  id: 'chapel', lines, places: ['mor-lot', 'mor-chapel'], cast: ['stu:rough', 'phil:rough', 'alan:rough', 'baby', 'eddie', 'assistant', 'thug1', 'thug2'],
  props: ['cruiser', 'suv', 'bat', 'phone', 'frame', 'mug', 'cap', 'calendar', 'paper', 'car_seat'],
  memo: { slips: 0 },
  clues: [
    { id: 'married', title: 'Stu got married', text: 'Photographic proof. Doug was there, apparently as best man.', time: '~1:00 AM', scene: 2 },
    { id: 'jade', title: 'The bride is Jade', text: 'Carlos’s mother. An annulment needs her signature too.', time: '~1:00 AM', scene: 2 },
    { id: 'address', title: 'Jade’s address', text: 'Apartment 825. She may know where Doug went.', time: '~1:00 AM', scene: 3 },
    { id: 'thugs', title: 'Two men with bats', text: 'They want someone back. “Where is he?” Who is he?', time: '??:??', scene: 6 },
  ],
  photos: [
    { id: 'vows', title: 'Best man Doug', text: 'Doug dabs his eyes with a cocktail napkin at the altar.', art: 'assets/morning/photos/vows.webp' },
    { id: 'goat', title: 'Ring bearer', text: 'Alan introduces Phil to a goat in a bow tie.', art: 'assets/morning/photos/goat.webp' },
  ],
  scenes: [
    { id: 'arrive', title: 'The Littlest Chapel', place: 'mor-lot', script: [1122, 1130], film: [2221, 2244], async run(g) {
      const car = g.car('cruiser', 'cruiser', [24, 0, 28, -K.PI / 2]);
      const c = K.crew(g, ['stu', 'phil', 'alan'], 'start', 'late', { swap: false });
      const baby = g.add('baby', car.pos); K.load(g, car, [c.phil, c.stu, c.alan, baby]);
      K.open(g, 'Just Married', '', 'mystery');
      await g.cut(async () => {
        g.cam.shot({ from: [-9, 1.3, 24], at: [2.5, 2.8, -4], fov: 28, sec: 5, blur: 0.15, to: { from: [-7.5, 1.3, 22] } });
        await K.drive(g, car, [[14, 14], [10, 5], 'car'], { sec: 4 });
        car.place('car'); K.unload(g, car); g.sound('car_door');
        K.stage(g, { stu: [-1.8, 0, 1.2, 1.0], phil: [0.4, 0, 1.0, -1.0], alan: [-0.7, 0, 0.2, 0] });
        baby.carriedBy(c.alan);
        K.shot(g, [1.5, 1.5, 10], [-0.8, 1.7, 0.5], { fov: 24, sec: 8, fit: 3.2, blur: 0.4, push: 0.04 });
        await g.talk(['arrive.1'], { cam: false });
        await g.talk(['arrive.2', 'arrive.3']);
      });
      g.photo('goat', 'photo'); g.flank?.([c.phil, c.alan]);
      await g.reach('door', 'Go inside the chapel', { r: 1.8 });
      await g.fadeOut(0.4);
    } },

    { id: 'eddie', title: 'Old friends', place: 'mor-chapel', script: [1131, 1181], film: [2244, 2306], async run(g) {
      const c = K.crew(g, ['phil', 'stu', 'alan'], [0, 0, 4.6, K.PI], 'late', { baby: true, swap: false });
      const eddie = g.add('eddie', 'eddie'); const asst = g.add('assistant', 'office', { name: 'Assistant' });
      g.music('lounge', { energy: 0.4 });
      await g.reach([0, 0.5], 'Walk up the aisle', { r: 1.6 });
      await g.cut(async () => {
        g.cam.shot({ from: [0.6, 1.6, -1.4], at: [0, 1.5, -5], fov: 24, blur: 0.5, subject: eddie }); eddie.emote('grin');
        await eddie.walk([0, -4.6], { speed: 2 });
        await g.talk(['eddie.1'], { cam: false });
        front(g); await g.talk(['eddie.2', 'eddie.3', 'nohug.1']);
        await K.pickOne(g, 'Eddie wants a hug', [
          { text: 'Give Eddie a hug', value: 'hug', good: true, then: async () => { c.phil.play('hug', { with: eddie }); eddie.play('hug', { with: c.phil }); await g.wait(1.4); } },
          { text: 'Keep a professional distance', value: 'no', then: () => K.react(g, eddie, 'sad', { sec: 0.7 }) },
        ]);
        await g.talk(['nohug.2', 'nohug.3', 'nohug.4']);
        asst.walk('assist', { speed: 2 });
      });
      K.stay([c.stu, c.alan]);
      await g.use(eddie, 'Ask about Doug', { text: 'Ask Eddie about Doug', r: 3.5 });
      await g.cut(async () => { front(g); await g.talk('doug'); });
    } },

    { id: 'photo', title: 'Congratulations', place: 'mor-chapel', script: [1182, 1210], film: [2306, 2354], async run(g) {
      const { stu, phil, alan, eddie, asst } = inside(g); g.music('lounge', { energy: 0.3 });
      eddie.hold('frame');
      await g.use(eddie, 'Take the photo from Eddie', { text: 'See what Eddie is holding', r: 3.5 });
      eddie.hold(null); stu.hold('frame'); g.music('none'); g.sound('sting_reveal');
      K.stage(g, { stu: 'a', phil: 'b', alan: [0.2, 0, -2.3, K.PI], eddie: [0, 0, -5.6, 0] }); g.cam.shot({ from: [-0.2, 1.65, -5.9], at: [-0.8, 1.5, -3.2], fov: 34, blur: 0.5 });
      await K.inspect(g, 'Wedding photo', 'Fresh from the Littlest Chapel darkroom.', C.wedding, [
        { id: 'groom', label: 'The groom', x: 0.62, y: 0.42, line: 'photo.1', clue: 'married' },
        { id: 'face', label: 'The bride', x: 0.44, y: 0.46, line: 'photo.3' },
        { id: 'doug', label: 'Doug, best man', x: 0.26, y: 0.43, text: 'Doug was here for the ceremony, grinning.' },
      ], { art: PHOTO, model: 'frame' });
      stu.hold(null);
      await g.cut(async () => { await g.talk(['photo.2']); stu.setPose('hands_head'); await g.talk('handle'); stu.setPose('idle'); });
      g.music('caper', { energy: 0.3 });
      asst.place([-3.2, 0, -6.6, 1.2]);
      await g.use('merch', 'Look at the merchandise', { text: 'See what else you bought', r: 2.4 });
      await g.cut(async () => {
        K.stage(g, { stu: [-2.9, 0, -4.7, -2.6], phil: [-2.3, 0, -4.0, -2.7], alan: [-3.2, 0, -3.6, -2.9], eddie: [-3.1, 0, -6.6, 0.5] });
        asst.place('assist');
        K.shot(g, [1.2, 1.6, -5.0], [-3.4, 1.4, -5.4], { fov: 30, sec: 5, fit: 3, blur: 0.45, push: 0.04, subject: eddie });
        g.card({ title: 'High Roller package', text: 'Mugs, caps and calendars.', paint: C.merch });
        await g.talk(['merch.1'], { cam: false }); g.card(null);
        await g.talk(['merch.2', 'merch.3', 'merch.4']);
      });
      g.clue('jade');
    } },

    { id: 'annul', title: 'Both signatures', place: 'mor-chapel', script: [1211, 1236], film: [2354, 2390], async run(g) {
      const { phil, stu, alan, eddie, asst, baby } = inside(g, ['phil', 'stu', 'alan'], { swap: true });
      g.music('caper', { energy: 0.3 }); g.photo('vows', 'photo');
      await g.use(eddie, 'Ask for an annulment', { text: 'Get Stu out of this marriage', need: 'phil', r: 3.5 });
      await g.cut(async () => { front(g); await g.talk(K.seq(g, 'annul', 'address')); asst.walk('office', { speed: 2.5 }); await g.wait(0.8); });
      K.stay([phil, stu, alan], false);
      g.hint('Paperwork is Stu’s department', 4);
      await g.play('search', { text: 'Help find Jade’s paperwork', items: {
        files: { at: 'files', label: 'Dig through the files', need: 'stu', act: 'use', solo: true, run: async () => { g.sound('paper'); g.effect('paper', { pos: [7, 1.5, -6.5] }); await K.show(g, { title: 'Marriage license', text: 'Bride: Jade. Address: apartment 825.', paint: C.address }, 3); } },
        book: { at: 'guestbook', label: 'Read the guest book', extra: true, run: () => K.show(g, { title: 'Guest book', text: '“Best night of my life. Probably.” — D. Billings' }, 2.5) },
      } });
      g.clue('address');
      await g.cut(async () => {
        await g.fadeOut(0.25); front(g); asst.place([1.3, 0, -2.0, -1.6]); alan.turn(asst, true); g.fadeIn(0.3);
        await g.talk('minder');
      }, { keepCam: true });
      await g.choose([{ text: 'Hand Carlos to the assistant', need: 'alan' }], { title: 'The back office is quiet and cool' });
      await g.cut(async () => {
        baby.carriedBy(asst); g.sound('baby_coo'); alan.play('wave');
        g.cam.shot({ from: [-1.5, 1.6, 0.5], at: [4.2, 1.3, -4.3], fov: 30, blur: 0.4 });
        await asst.walk([[4.2, -4.5], [7, -4.5]], { speed: 2, limit: 4 });
        await K.door(g, 'officedoor', 0);
      });
    } },

    { id: 'evidence', title: 'No evidence, no night', place: 'mor-lot', script: [1237, 1279], film: [2390, 2443], async run(g) {
      const { car, stu, phil, alan } = outside(g); g.music('mystery', { energy: 0.3 });
      const boxes = [[1.2, -5.6], [-1.0, -5.4], [2.4, -6.2]].map(([x, z], i) => K.prop(g, 'box' + i, 'mor-box', [x, 0, z, i], { size: [0.5, 0.4, 0.4] }));
      car.open = 1; K.stay([phil, alan], false);
      let n = 0;
      await g.gather(Object.fromEntries(boxes.map((b, i) => [b.id, { at: b, label: 'Load a box of mugs', act: 'pickup', solo: true, run: async () => {
        b.place(car.at((n - 1) * 0.5, 0.7, -2.1)); g.sound('thud', { vol: 0.5 }); n++;
        if (n === 1) K.bg(g, 'car');
      } }])), { text: 'Load the wedding merchandise' });
      await K.hush(g);
      await g.cut(async () => {
        K.stage(g, { stu: 'a', phil: 'b', alan: 'c' }, [7.6, 0, 4.3]); K.stay([phil, alan]);
        await g.talk('destroy');
      }, { keepCam: true });
      await g.choose([{ text: 'Hear Alan’s disposal plan', need: 'alan' }, { text: 'Ask how this would even work', need: 'phil' }], { title: 'Destroy a police car?' });
      await g.cut(async () => {
        await g.talk('plan');
        await K.react(g, phil, 'tired', { clip: 'facepalm', sec: 1 });
        for (const b of boxes) b.hide(); car.tween({ open: 0 }, 0.4); g.sound('trunk_thump');
        g.sound('phone_ring', { at: stu }); await g.wait(1);
        stu.hold('phone'); g.card({ title: 'Incoming call', text: 'Melissa (3 missed)', paint: C.phone('Melissa', '3 missed calls') });
        await g.talk('ring'); g.card(null);
        await g.talk('shotgun');
      });
    } },

    { id: 'call', title: 'Giant redwoods', place: 'mor-lot', script: [1280, 1307], film: [2443, 2485], async run(g) {
      const { car, stu, phil, alan } = outside(g); K.load(g, car, [phil, stu, alan]); stu.hold('phone'); g.hold(true);
      g.music('sneak', { energy: 0.3 });
      K.carCam(g, car, 'rider');
      await g.react({ label: 'Answer Melissa', sec: 2.5 });
      const r = await g.play('bluff', { label: 'Melissa’s suspicion', limit: 10, rounds: [
        { ask: 'call.1', options: [{ line: 'call.2', heat: -0.4 }, { text: '“My phone was… in a lake. A wine lake.”', heat: 0.6 }] },
        { ask: 'night.1', options: [{ line: 'night.2', heat: -0.4 }, { line: 'slip.1', heat: 0.7 }] },
      ] });
      g.memo.slips = r.slips ?? ((r.heat ?? 0) > 0.5 ? 1 : 0);
      const suv = g.car('suv', 'suv', [-25, 0, 28, K.PI / 2]);
      await g.cut(async () => {
        g.music('menace', { energy: 0.6 });
        g.cam.shot({ from: [3, 1.6, -3], at: [-6, 1.1, 10], fov: 34, blur: 0.3 });
        K.drive(g, suv, [[-12, 16], [-3.5, 0, 7.5]], { sec: 3 }); g.after(2.4, () => g.sound('skid'));
        await g.talk('tractor', { cam: false });
      });
      suv.remove(); const { t1 } = ambushers(g, car);
      await g.cut(async () => {
        g.cam.shot({ from: [6, 1.6, -3], at: [2, 1.2, 4], fov: 30, blur: 0.4 });
        t1.play('swing'); await g.wait(0.4); K.impact(g, car.at(0, 1, 2), { sound: 'bat_hit', shake: 0.5 });
        await g.talk(['ambush.1', 'ambush.2'], { cam: false });
      }, { keepCam: true });
      K.carCam(g, car, 'dash');
      await g.play('bluff', { label: 'Melissa’s suspicion', limit: 6, start: 0.5, rounds: [
        { q: 'Explain the bang', options: [{ line: 'ambush.3', heat: -0.3 }, { text: '“That was a… very large grape.”', heat: 0.6 }] },
      ] });
    } },

    { id: 'ambush', title: 'Start the tractor', place: 'mor-lot', script: [1308, 1345], film: [2485, 2532], async run(g) {
      const { car, stu, phil, alan } = outside(g); K.load(g, car, [phil, stu, alan]); stu.hold('phone'); g.hold(true);
      const { t1, t2 } = ambushers(g, car); g.music('panic', { energy: 0.8 });
      const ext = () => g.cam.shot({ from: [12, 1.7, 13], at: [3, 1.1, 4.5], fov: 26, blur: 0.35 });
      await g.cut(async () => { ext(); await g.talk('where', { cam: false }); }, { keepCam: true });
      g.clue('thugs');
      bleat(g); await g.wait(0.8); K.carCam(g, car, 'dash');
      await g.play('bluff', { label: 'Melissa’s suspicion', limit: 6, start: 0.6, rounds: [
        { ask: 'goat.1', options: [{ line: 'goat.2', heat: -0.3 }, { text: '“Phil does impressions now.”', heat: 0.5 }] },
      ] });
      await g.cut(() => K.carTalk(g, car, 'start'), { keepCam: true });
      ext();
      g.side(async () => { for (let i = 0; i < 6 && g.ui.game; i++) { (i % 2 ? t1 : t2).play('swing'); await g.wait(0.4); g.sound('bat_hit', { vol: 0.6 }); g.shake(0.25); await g.wait(0.5); } });
      await g.play('effort', { label: 'Rock the car free', sec: 3, sound: 'bump', onStep: (g, s) => { car.roll = Math.sin(s.t * 14) * 0.03 * s.p; }, text: 'Help Phil rock the car loose' });
      car.roll = 0;
      await g.cut(async () => {
        await K.carTalk(g, car, 'babygoat'); g.sound('hangup'); stu.hold(null);
        const eddie = g.add('eddie', 'door');
        g.cam.shot({ from: [1.5, 1.6, 7], at: [-3, 1.4, -4], fov: 28, track: eddie, trackUp: 1.3 });
        eddie.run([-5.6, 1.2], { speed: 4.5 }); t1.run([-4.6, 2.2], { speed: 4 });
        await g.talk('eddieout', { cam: false });
        eddie.place([-5.9, 0, 0.6]); t1.place([-5.0, 0, 1.4]); eddie.turn(t1, true); t1.turn(eddie, true);
        g.cam.shot({ from: [-4, 2.2, 6], at: [-6.8, 1.0, 0.2], fov: 32, blur: 0.3 });
        t1.play('shove', { with: eddie }); await g.wait(0.35); g.hitStop(0.1);
        if (K.FEEL.on.slowmo) g.slow(0.4, 0.5);
        eddie.fixed = true; eddie.play('knockdown');
        await eddie.glide([-8.0, 0.35, -0.6], 0.7, { arc: 0.8 });
        g.effect('splash', { pos: [-8, 0.7, -0.6], scale: 1.6 }); g.sound('splash'); g.shake(0.3);
        await g.talk(['splash.1'], { cam: false });
        await K.carTalk(g, car, ['splash.2', 'go.1']);
      }, { keepCam: true });
    } },

    { id: 'escape', title: 'Precious passenger', place: 'mor-lot', script: [1346, 1361], film: [2532, 2568], async run(g) {
      const { car, stu, phil, alan } = outside(g); K.load(g, car, [phil, stu, alan]);
      const { suv, t1, t2 } = ambushers(g, car); car.place([-6, 0, 16, K.PI / 2]); suv.place([-14, 0, 12, 1.2]);
      t1.place([-11, 0, 15, K.PI / 2]); t2.place([-11, 0, 18, K.PI / 2]);
      const eddie = g.add('eddie', [-8, 0.35, -0.6], { fixed: true, pose: 'sit_floor' });
      g.become(phil); g.music('chase', { energy: 0.9 }); g.sound('skid'); g.effect('skid', { pos: car.pos });
      t1.run([4, 15], { speed: 4 }); t2.run([4, 18], { speed: 4 });
      await g.play('drive', { car: 'cruiser', to: [26, 0, 16], text: 'Floor it out of the car park!', maxSpeed: 16, r: 7 });
      for (const a of [t1, t2, eddie]) a.remove(); suv.remove();
      await g.cut(async () => {
        await g.fadeOut(0.3); car.place([30, 0, -30, -K.PI / 2]); car.speed = 0; g.music('none'); g.fadeIn(0.4);
        await K.carTalk(g, car, 'after');
      });
      const asst = g.add('assistant', [7.2, 0, -24, 2.2], { name: 'Assistant' });
      const baby = K.carry(g, asst);
      await g.play('drive', { car: 'cruiser', to: [13, 0, -30], text: 'Pull around back for Carlos', maxSpeed: 10, r: 5 });
      await g.cut(async () => {
        await g.fadeOut(0.25); car.place([12, 0, -30, -K.PI / 2]); car.unseat(alan); alan.place([10, 0, -27.4]); asst.place([9, 0, -26.4]);
        alan.turn(asst, true); asst.turn(alan, true); g.music('sentimental', { energy: 0.2 }); g.fadeIn(0.3);
        K.shot(g, [13.5, 1.6, -22.8], [9.5, 1.4, -26.9], { fov: 20, sec: 8, fit: 2, blur: 0.5, subject: asst });
        await g.talk(['collect.1'], { cam: false }); baby.carriedBy(alan); g.sound('baby_laugh'); await g.talk(['collect.2'], { cam: false });
        baby.carriedBy(null); car.seat(baby, 3); car.seat(alan, 2); g.sound('car_door');
        g.sound('phone_ring'); stu.hold('phone');
        await K.carTalk(g, car, 'voicemail');
        g.music('caper', { energy: 0.5 });
        g.cam.shot({ from: [18, 2.2, -24], at: car.pos, fov: 36, track: car, trackUp: 0.8 });
        await g.race(K.drive(g, car, [[-10, -30], [-26, -30]], { speed: 10, through: true }), g.wait(2.5));
        await g.fadeOut(0.6);
      });
    } },
  ],
};
