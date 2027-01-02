import lines from './lines/check-in.js';
import * as K from '../morning/kit.js';
import * as C from '../morning/cards.js';

const EVE = { variant: 'evening' };
const FOUR = ['phil', 'stu', 'alan', 'doug'];
function desk(g) {
  const lisa = g.add('lisa', 'clerk');
  K.extra(g, 'clerk2', 'man:clerk', 'clerk3', { pose: 'write' });
  K.extra(g, 'g1', 'woman:guest', [-3.5, 0, -6.6, K.PI]);
  K.prop(g, 'cart', 'luggage_cart', [5.5, 0, -4.5, 0.5], { solid: true });
  return lisa;
}
const atDesk = g => K.stage(g, { stu: [0.35, 0, -6.9, K.PI], phil: [-0.6, 0, -6.85, 2.85], alan: [1.25, 0, -6.3, -2.7], doug: [-1.5, 0, -6.2, 2.5] });
const D = {};
// The bedroom where the phone call and the ring happen.
function bedroom(g, lead = 'stu') {
  const order = [lead, ...['stu', 'phil', 'doug'].filter(n => n !== lead)];
  const c = K.crew(g, order, 'doug_room', 'night', { swap: false, idle: false });
  c.phil.sit([-11.2, 0, 0.75, K.PI / 2], { seat: 0.62, pose: 'sit_slump' });
  c.doug.place([-10.6, 0, 3.4, 2.4]); K.stay(c.doug);
  c.stu.place([-9.0, 0, 0.6, -1.6]);
  return c;
}

export default {
  id: 'check-in', lines, places: ['forecourt', 'lobby', 'villa'], cast: [...FOUR.map(n => n + ':day'), ...FOUR.map(n => n + ':night'), 'lisa', 'valet'],
  props: ['classic', 'luggage_cart', 'pager', 'card', 'almonds', 'phone', 'ringbox', 'wallet'],
  memo: { charm: 0, cabin: 0, side: 'doug' },
  clues: [
    { id: 'villa', title: 'The villa: $4,200', text: 'Held on Stu’s credit card. What could go wrong?', time: '6:30 PM', scene: 1 },
    { id: 'ring', title: 'Grandma’s ring', text: 'Stu plans to propose to Melissa at Doug’s reception.', time: '7:15 PM', scene: 5 },
    { id: 'satchel', title: 'Alan’s satchel', text: 'Alan slipped out alone and came back with a satchel full of supplies.', time: '7:30 PM', scene: 6 },
  ],
  scenes: [
    { id: 'arrive', title: 'The Palace', place: 'forecourt', with: EVE, script: [424, 436], film: [826, 876], async run(g) {
      const car = g.car('classic', 'classic', 'car_in', { state: 'topdown', lights: true });
      const c = K.crew(g, FOUR, 'curb', 'day', { swap: false });
      K.load(g, car, [c.doug, c.phil, c.alan, c.stu]);
      const valet = g.add('valet', [-3.0, 0, 0.2, 1.2]);
      K.open(g, 'The Villa', 'Las Vegas, Friday evening', 'arrival');
      await g.cut(async () => {
        g.cam.shot({ from: [14, 3.5, 26], at: [-6, 2.5, -2], fov: 32, sec: 6, blur: 0.15, to: { from: [12, 2.2, 18], at: [0, 1.6, 1] } });
        await K.drive(g, car, 'car', { sec: 5 });
        K.unload(g, car); g.sound('car_door');
        K.stage(g, { phil: [-0.4, 0, 0.2, K.PI - 0.7], doug: [0.7, 0, 0.9, K.PI - 0.9], stu: [1.7, 0, 1.3, K.PI - 1.0], alan: [-1.5, 0, 1.2, K.PI - 0.8] });
        K.shot(g, [7, 1.4, -3], [0, 1.3, 1.5], { fov: 22, sec: 5, push: 0.05, fit: 3.4, blur: 0.45, subject: 'doug' });
        await g.talk('arrive', { cam: false }); valet.play('wave');
      });
      K.stage(g, { phil: [-0.3, 0, -2.8, K.PI], doug: [1.0, 0, -2.0, K.PI], stu: [2.0, 0, -1.2, K.PI], alan: [-1.5, 0, -1.8, K.PI] });
      await g.reach('doors', 'Head inside the Palace', { r: 2.2 });
      await g.fadeOut(0.4);
      await g.go('lobby');
      K.crew(g, FOUR, [0, 0, 9.6, K.PI], 'day', { swap: false }); desk(g);
      await g.cut(() => K.establish(g, [-4.5, 1.8, 12.5], [0, 2.6, -6], [-3.2, 1.8, 10], { sec: 3, fov: 40 }));
      await g.reach('desk', 'Check in at the front desk', { r: 2.2 });
      await g.cut(async () => { atDesk(g); await g.talk('desk', D); });
    } },

    { id: 'desk', title: 'Is it incredible?', place: 'lobby', script: [437, 491], film: [876, 964], async run(g) {
      const c = K.crew(g, FOUR, 'desk', 'day'); const lisa = desk(g); atDesk(g); K.stay(c.all);
      g.music('lounge', { energy: 0.3 });
      await g.use(lisa, 'Let Alan ask his question', { text: 'Alan has a question for the desk', need: 'alan', r: 4 });
      await g.cut(async () => { atDesk(g); c.alan.hold('pager'); await g.talk(K.seq(g, 'pager', 'suite'), D); c.alan.hold(null); });
      K.teach(g, 'Some moments need a particular friend. {swap} switches, or just press {use}', 7);
      await g.use(lisa, 'Charm your way into an upgrade', { text: 'Get a better room', need: 'phil', r: 4 });
      await g.cut(async () => {
        atDesk(g); g.cam.frame(lisa, 'over', { with: c.phil, force: true, h: 0.9, sec: 20 });
        const r = await g.play('bluff', { with: 'lisa', label: 'Lisa’s doubts', start: 0.5, rounds: [
          { q: 'A two bedroom suite. Tempting?', options: [{ line: 'upgrade.1', heat: -0.6, need: 'phil' }, { text: '“Do you know who my dentist is?”', heat: 0.6, reply: 'upgrade.1' }] },
          { ask: 'upgrade.2', q: 'Stu is objecting', options: [{ text: 'Ignore him and hold Lisa’s gaze', heat: -0.3, need: 'phil', reply: 'upgrade.3' }, { text: 'Offer to split a bunk bed', heat: 0.5, reply: 'upgrade.3' }] },
        ] });
        g.memo.charm = r.slips ? 0 : 1;
        await g.talk(['upgrade.4', 'price.1', 'price.2', 'price.3'], D);
        await g.talk(['card.1', 'card.2', 'card.3'], D);
      });
      await g.use(lisa, 'Hand over Stu’s card', { text: 'Somebody has to pay', need: 'stu', r: 4 });
      await g.cut(async () => {
        atDesk(g); await g.talk(['card.4'], D); c.stu.hold('card'); await c.stu.play('give', { sec: 0.8, with: lisa }); c.stu.hold(null); g.sound('register');
      });
      g.clue('villa');
      await g.cut(async () => { await g.talk('emperor', D); await K.react(g, lisa, 'confused', { with: c.alan, sec: 0.8 }); });
      K.stay(c.all, false);
      await g.reach('lifts', 'Take the elevator up to the villa', { r: 2.5 });
      g.sound('elevator'); await g.fadeOut(0.4);
    } },

    { id: 'villa', title: 'Now we’re in Vegas', place: 'villa', with: EVE, script: [492, 503], film: [964, 991], async run(g) {
      const c = K.crew(g, ['doug', 'phil', 'stu', 'alan'], [0, 0, 8.6, K.PI], 'day', { spots: [[-0.7, 9.2], [0.7, 9.3], [0, 9.5]] });
      g.music('arrival', { energy: 0.7 }); g.thing('frontdoor').open = 1;
      await g.cut(async () => {
        g.sound('door_open');
        K.stage(g, { doug: [0, 0, 6.2, K.PI], phil: [-0.7, 0, 7.0, K.PI], stu: [0.7, 0, 7.1, K.PI], alan: [0.1, 0, 7.9, K.PI] });
        g.cam.shot({ path: [[0.3, 1.8, 9.7], [0.3, 1.75, 7.6], [0.4, 1.7, 6.2]], from: [0.3, 1.8, 9.7], at: [-0.3, 1.4, -5], fov: 40, sec: 6, ease: 'inOut', blur: 0.1 });
        K.moveAll(g, { doug: [0, 0, 2.6, K.PI], phil: [-1.6, 0, 2.8, 2.8], stu: [1.6, 0, 2.9, -2.8], alan: [0.8, 0, 4, K.PI] }, { speed: 1.6 });
        await g.wait(2.5); await g.talk(['villa.1'], { cam: false });
        g.cam.shot({ from: [-5.5, 1.6, -1.5], at: [0.5, 1.3, 2.5], fov: 36, sec: 5, blur: 0.3, to: { from: [-5.0, 1.55, -1.9] } });
        await g.talk(['villa.2', 'villa.3'], { cam: false });
      });
      g.thing('frontdoor').open = 0;
      const see = (title, text, snd) => async () => { if (snd) g.sound(snd); await K.show(g, { title, text }, 2.6); };
      await g.play('search', { text: 'Explore the villa', hint: '{swap} switches between friends. {clue} uses their knack', lateHint: 'Each marker belongs to one friend', items: {
        view: { at: 'window', label: 'Take in the view', need: 'doug', run: async () => { for (const a of g.party) a.hide(); await g.cut(() => K.establish(g, [0, 1.7, -2.5], [0, 0, -60], [0.5, 1.7, -4.2], { sec: 2.5, fov: 55 })); for (const a of g.party) a.show(); } },
        piano: { at: 'piano', label: 'Plink the grand piano', need: 'stu', act: 'press', run: see('Grand piano', 'Nobody here can play. Stu suspects that won’t stop anyone.', 'piano_chord') },
        bar: { at: 'bar', label: 'Inspect the bar', need: 'phil', run: see('Fully stocked bar', 'Phil counts forty bottles and zero regrets.', 'glass_clink') },
        tub: { at: 'tub', label: 'Marvel at the tub', need: 'alan', run: see('Roman tub', 'Eleven jets. Alan wonders if it came with the emperor.', 'splash') },
        bed: { at: 'doug_room', label: 'Claim the master bedroom', extra: true, run: see('Master bedroom', 'The groom gets the good mattress. Memorise it.') },
      } });
    } },

    { id: 'almonds', title: 'Fourteen dollar almonds', place: 'villa', with: EVE, script: [504, 529], film: [991, 999], async run(g) {
      const c = K.crew(g, ['stu', 'alan', 'phil', 'doug'], [-1.5, 0, -2.5, 0.5], 'day', { spots: [[1.4, 0, 0.6, -1.57], [-1.6, 0, 1.2, 1.57], [1.5, 0, -1.8, -0.6]], swap: false });
      K.stay(c.all); g.music('lounge', { energy: 0.3 });
      const jar = K.item(g, 'jar', 'almonds', [0.5, 0.47, 0.6], { lie: false, scale: 1.5 });
      await g.cut(async () => {
        jar.hide(); c.alan.hold('almonds'); g.sound('beep');
        await g.talk(K.seq(g, 'almonds', 'sensor'));
      });
      g.music('panic', { energy: 0.5 });
      // Alan wanders off with the jar.
      const route = [[2, 3.2], [-1.5, 3.4], [-4.8, 2.6], [-4.6, -0.8], [-1, -3.4], [4.6, -2.6], [4.8, 1.5]];
      let i = 0, caught = false, late = false;
      g.side(async () => { while (!caught) { await c.alan.walk(route[i++ % route.length], { speed: g.easy ? 1.3 : 1.9 }); await g.wait(0.6); } });
      const stopT = g.timer(K.FEEL.almondSec, () => { late = true; g.sound('register'); g.note('Charged! $14 on Stu’s card'); }, 'Sensor');
      g.hint('Catch Alan before the sensor bills the room', 5);
      await g.use(c.alan, 'Grab the almonds', { text: 'Rescue the almonds from Alan', r: 1.8 });
      caught = true; stopT(); c.alan.stop(); c.alan.hold(null); c.stu.hold('almonds'); g.sound('grab');
      if (!late) g.points(K.FEEL.pointsBonus, 'almonds');
      await g.use('almonds', 'Put them back on the sensor', { text: 'Return the almonds to the tray', r: 1.8 });
      c.stu.hold(null); jar.show(); g.sound('beep', { rate: 0.8 }); g.music('lounge', { energy: 0.3 });
      await g.cut(async () => {
        K.stage(g, { stu: [1.4, 0, 1.0, -1.57], phil: [-1.4, 0, 0.4, 1.57], alan: [1.3, 0, -0.6, -1.0], doug: [-1.3, 0, -1.0, 1.0] });
        await g.talk('saved');
      });
      K.control(g, c.phil); c.phil.stay = false;
      await g.use('table', 'Fool the sensor with your wallet', { text: 'Solve the almond crisis, Phil style', r: 2.5 });
      await g.play('timing', { label: 'Swap in the wallet', rounds: 1, width: 0.3, sound: 'beep' });
      jar.hide(); K.item(g, 'wallet', 'wallet', [0.5, 0.47, 0.6]);
      await K.scene(g, ['swap', 'dress']);
      await g.fadeOut(0.5);
    } },

    { id: 'cabin', title: 'A very rustic cabin', place: 'villa', with: EVE, script: [530, 547], film: [999, 1042], async run(g) {
      const c = K.crew(g, ['stu', 'phil', 'doug'], [-4.6, 0, 2.9, 1.9], 'night', { spots: [[-11.2, 0.75], [-11.0, 3.6]], swap: false });
      c.phil.sit([-11.2, 0, 0.75, K.PI / 2], { seat: 0.62, pose: 'sit_slump' }); K.stay(c.doug);
      c.stu.hold('phone'); g.music('sneak', { energy: 0.2 }); g.sound('phone_ring');
      K.shot(g, [-1.6, 1.6, 3.6], [-4.6, 1.5, 2.9], { fov: 22, sec: 12, blur: 0.6, subject: c.stu });
      await g.use(null, 'Answer Melissa', { text: 'Melissa is calling' });
      await K.over(g, 'cabin'); g.cam.chase({ yaw: 2.1 });
      const fib = (line, from, look) => async () => { await g.cut(async () => { c.stu.hide(); K.shot(g, from, look, { fov: 50, sec: 4 }); await g.talk(line, { cam: false }); }); c.stu.show(); g.memo.cabin++; };
      await g.gather({
        tv: { at: 'tv', label: 'Describe the giant TV', solo: true, run: fib('tv', [2.2, 1.6, 2.4], [3.0, 1.6, 4.9]) },
        marble: { at: 'table', label: 'Describe the marble', solo: true, run: fib('marble', [1.8, 1.7, 3.4], [0, 0.5, 0.3]) },
        tub: { at: 'tub', label: 'Describe the tub', solo: true, run: fib('tub', [9.0, 1.9, -1.6], [11.2, 0.6, -3.8]) },
      }, { text: 'Invent details about your “cabin”', count: 3, hint: 'Pick anything in the villa and make it sound rustic' });
      await g.cut(async () => {
        await g.fadeOut(0.2); c.stu.place([-9.0, 0, 0.6, -1.6]); c.stu.setPose('phone'); g.fadeIn(0.3);
        g.cam.frame(c.stu, 'mcu', { sec: 6 });
        await g.play('bluff', { label: 'Melissa’s suspicion', rounds: [{ ask: 'owner.1', options: [
          { line: 'name.1', heat: -0.2 }, { text: '“Mister… Jackpot? Mister Jack Potts.”', heat: 0.5, reply: 'name.1' },
        ] }] });
        g.sound('hangup'); c.stu.hold(null); c.stu.setPose('idle');
        await g.talk('cringe');
      });
    } },

    { id: 'ring', title: 'Grandma’s ring', place: 'villa', with: EVE, script: [548, 586], film: [1042, 1111], async run(g) {
      const { stu, phil, doug } = bedroom(g); g.music('sentimental', { energy: 0.2 });
      await g.use(phil, 'Show the guys something', { text: 'Share your big news', r: 3.2 });
      await g.cut(async () => { stu.place([-9.4, 0, 1.4, -1.57]); await g.talk(['ring.1']); stu.hold('ringbox'); await g.talk(['ring.2']); }, { keepCam: true });
      await K.inspect(g, 'Grandma’s ring', 'A family heirloom in a velvet box.', C.ring, [
        { id: 'stone', label: 'The diamond', x: 0.5, y: 0.4, show: true, run: () => g.talk(['propose.1', 'propose.2'], { cam: false }) },
        { id: 'band', label: 'The gold band', x: 0.5, y: 0.74, show: true, line: 'propose.3', clue: 'ring' },
      ], { model: 'ringbox' });
      await g.cut(async () => {
        await g.talk(['object.1']);
        g.memo.side = await K.pickOne(g, 'Weigh in on the proposal', [
          { text: 'Back Stu up. It’s his life', need: 'doug', value: 'doug', good: true, then: () => { doug.play('nod'); g.note('Doug is in. The reception has a second act.'); } },
          { text: 'Side with Phil', need: 'phil', value: 'phil', good: true, then: () => { phil.play('thumbs_up'); g.note('Phil feels vindicated. Stu does not.'); } },
        ]);
        await g.talk(K.seq(g, 'object.2', 'sailor'));
      });
      g.carry.ringSide = g.memo.side;
    } },

    { id: 'satchel', title: 'Unleash the moose', place: 'villa', with: EVE, script: [587, 609], film: [1111, 1164], async run(g) {
      const c = K.crew(g, ['doug', 'phil', 'stu'], [0.2, 0, 1.75, 0], 'night', { spots: [[-1.5, 0, 1.9, 0.5], [1.8, 0, 1.9, -0.6]], swap: false });
      K.stay(c.all);
      const alan = K.pal(g, 'alan', [0, 0, 9.0, K.PI], 'night');
      g.sound('door_open'); g.thing('frontdoor').open = 1; g.music('swagger', { energy: 0.6 });
      await g.cut(async () => {
        // clear of the three waiting friends, looking straight down the foyer
        g.cam.shot({ from: [0.5, 1.5, 2.9], at: [0, 1.35, 8], fov: 44, blur: 0.25, sec: 2.2, ease: 'out', to: { from: [0.6, 1.5, 2.6], at: [0, 1.35, 4.6] } });
        await alan.walk([0, 0, 4.6, K.PI], { speed: 2.2 });
        alan.place([0, 0, 4.3, K.PI]); K.stage(g, { doug: [0.1, 0, 2.1], phil: [-1.4, 0, 2.7], stu: [1.5, 0, 2.8] }, alan.pos);
        await g.talk(['satchel.1', 'satchel.2'], { shots: ['medium', 'close'] });
      });
      await K.pickOne(g, 'Alan is waiting for an answer', [
        { text: 'Play along with Alan', need: 'doug', good: true },
        { text: 'Stare in silence', then: async () => { await g.cut(() => K.react(g, c.phil, 'confused', { sec: 1.2 })); } },
      ]);
      await g.cut(async () => { await g.talk(['satchel.3']); alan.play('horns'); await g.talk('purse'); });
      g.clue('satchel');
      K.stay(c.all, false); g.join(alan); g.canSwap = true;
      await g.reach('door', 'Head out for the night', { r: 1.6 });
      await g.fadeOut(0.5);
    } },
  ],
};
