import lines from './lines/fitting.js';
import * as K from '../morning/kit.js';

function pair(g) {
  const doug = g.lead('doug:day', 'doug');
  const alan = g.add('alan', 'alan:fitting', 'alan');
  doug.turn(alan, true); alan.turn(doug, true);
  return { doug, alan };
}

export default {
  id: 'fitting', lines, places: ['fri-study', 'driveway'], cast: ['doug:day', 'alan:fitting', 'alan:day', 'tailor', 'sid:day', 'tracy:day'],
  props: ['classic', 'hybrid', 'keys', 'duffel', 'luggage'],
  memo: { comfort: 'brother', pitch: 'mellow' },
  clues: [{ id: 'promise', title: 'Only Doug drives', text: 'Sid lent his prized convertible on one condition.', time: 'Friday', scene: 3 }],
  scenes: [
    { id: 'measure', title: 'Pins, not swords', place: 'fri-study', script: [47, 57], film: [218, 246], async run(g) {
      const { doug, alan } = pair(g); const floyd = g.add('tailor', 'tailor', { pose: 'measure' });
      alan.turn(0.5, true); floyd.turn(alan, true);
      K.open(g, 'Brothers Now', 'The Garner house', 'lounge'); g.energy(0.2);
      await g.cut(async () => {
        await K.establish(g, [4.2, 1.5, 3.3], [-0.8, 1.3, -0.8], [3.4, 1.5, 2.9], { sec: 2.5, fov: 34, blur: 0.3 });
        await g.talk(['measure.1', 'measure.2']);
      });
      K.teach(g, 'Walk up to someone and press {use}', 5);
      await g.use(alan, 'Reassure Alan about the pins', { text: 'Help Alan through the fitting', r: 2.5 });
      await K.scene(g, ['measure.3'], { keepCam: true });
      g.cam.shot({ from: [2.6, 1.5, 2.6], at: [-0.8, 1.25, -0.6], fov: 32 });
      await g.play('timing', { label: 'Hold Alan still', rounds: 2, width: 0.28, onMiss: () => alan.play('gasp', { upper: true }), text: 'Keep Alan from fidgeting' });
      await g.cut(async () => { floyd.setPose('idle'); await g.talk(['measure.4']); floyd.walk('door'); await g.wait(1); floyd.remove(); });
    } },

    { id: 'brothers', title: 'A vault', place: 'fri-study', script: [58, 90], film: [246, 321], async run(g) {
      const { doug, alan } = pair(g); g.music('sentimental', { energy: 0.2 });
      await K.scene(g, ['offer', 'why']);
      await g.cut(async () => {
        g.cam.frame(alan, 'close', { with: doug, sec: 5 });
        g.carry.comfort = await K.pickOne(g, 'How does Doug reassure Alan?', [
          { line: 'reassure.brother', value: 'brother', need: 'doug', good: true },
          { line: 'reassure.fun', value: 'fun', good: true },
          { line: 'reassure.low', value: 'low' },
        ], { key: 'comfort' });
        await K.react(g, alan, 'awed', { with: doug, sec: 0.8 });
        await g.talk('oath');
        alan.walk(doug.at(0, 0, 0.6), { speed: 1.5 });
        await g.talk('hug');
      }, { keepCam: true });
      doug.place([0.6, 0, -0.2, -2.3]); alan.place([...doug.at(0, 0, 0.5)]); alan.turn(doug, true);
      // over Doug's shoulder onto Alan's face
      const hug = doug.at(0, 1.52, 0.36);
      K.shot(g, doug.at(-1.5, 1.6, -2.3), hug, { fov: 22, sec: 6, fit: 1.0, blur: 0.6, push: 0.05, subject: alan });
      alan.play('hug', { loop: true, with: doug }); doug.play('hug', { loop: true, with: alan }); doug.emote('sheepish');
      await K.strain(g, { text: 'Survive the hug', label: 'Pat his back', meter: 'Brotherly patience', sec: 4 });
      alan.rest(); doug.rest(); doug.emote('neutral');
    } },

    { id: 'sendoff', title: 'Packed two weeks ago', place: 'fri-study', script: [91, 133], film: [321, 322], async run(g) {
      const { doug, alan } = pair(g); g.music('lounge', { energy: 0.2 });
      const sid = g.add('sid', 'door'), tr = g.add('tracy', 'tracy:day', 'door2');
      g.sound('door_open');
      await g.cut(async () => {
        doug.turn(sid); alan.turn(sid);
        await g.talk(K.seq(g, 'sid', 'legs'));
        alan.walk('away'); sid.walk('desk');
        await tr.walk(K.facing(g, [1.6, 0, 1.0], doug)); 
      });
      await g.use(tr, 'Say goodbye to Tracy', { text: 'Say goodbye to Tracy', r: 2.5 });
      await g.cut(async () => {
        K.stage(g, { doug: [0.6, 0, 0.6], tracy: [1.4, 0, 1.2], alan: 'away', sid: 'desk' }); doug.turn(tr, true); tr.turn(doug, true);
        g.music('sentimental', { energy: 0.3 });
        await g.talk('send');
        await K.pickOne(g, 'Tracy looks touched', [{ text: 'Kiss her goodbye', good: true, then: async () => { doug.play('kiss', { with: tr }); tr.play('kiss', { with: doug }); await g.wait(1.6); } }, { text: 'Squeeze her hand', then: () => { tr.emote('smile'); } }]);
        await g.talk('thanks');
      });
      await g.use('bag', 'Grab your bag', { text: 'Grab your bag and head out', act: 'pickup' });
      doug.hold('duffel'); await g.fadeOut(0.4);
    } },

    { id: 'keys', title: 'Arrive properly', place: 'driveway', with: { variant: 'day' }, script: [134, 176], film: [322, 364], async run(g) {
      const doug = g.lead('doug:day', [0.6, 0, -5.6, -0.3]);
      const car = g.car('classic', 'classic', 'car', { state: 'topdown' });
      g.car('hybrid', 'hybrid', 'hybrid');
      const sid = g.add('sid', [-1.0, 0, -1.8, K.PI]);
      const alan = g.add('alan', 'alan:day', [-3, 0, 0.5, 1.2], { hold: 'suitcase' });
      g.music('swagger', { energy: 0.3 });
      await g.cut(() => K.establish(g, [9, 1.6, 16], [0, 2.2, -8], [7, 1.5, 12], { look2: [1, 1.3, 0], sec: 3, fov: 34, blur: 0.2 }));
      await g.use(sid, 'Thank Sid', { text: 'Thank Sid before you leave', r: 2.6 });
      await g.cut(async () => {
        K.stage(g, { doug: [-0.6, 0, -4.0], sid: [-1.2, 0, -2.6] }); doug.turn(sid, true); sid.turn(doug, true);
        await g.talk('sidtalk');
        await K.pickOne(g, 'What’s the plan for Vegas?', [
          { line: 'plan.mellow', value: 'mellow', good: true },
          { line: 'plan.wild', value: 'wild', then: () => K.react(g, sid, 'laugh', { clip: 'laugh', sec: 1 }) },
        ], { key: 'pitch' });
        await g.talk('sidknows');
        await g.talk(['hybrid.1']);
        K.shot(g, [0, 1.2, 12], [-4, 0.8, 4], { fov: 24, sec: 2, blur: 0.4 }); await g.wait(1);
        await g.talk(['hybrid.2']);
        g.sound('sting_reveal', { vol: 0.6 }); g.energy(0.7);
        await g.cam.orbit(car, { a0: 0.9, a1: 0.4, r: 8, h: 1.0, up: 0.75, fov: 28, blur: 0.4, sec: g.quick ? 0.05 : 3 });
        await g.talk('keys');
        sid.hold('keys');
        await g.talk(['care.1', 'care.2']);
      });
      await g.play('deduce', { mode: 'ask', text: 'Repeat Sid’s rules', rounds: [
        { q: 'Who is allowed to drive the convertible?', options: ['Phil, on the highway', 'Only Doug', 'Alan, in emergencies'], answer: 1, right: 'care.3' },
      ] });
      g.clue('promise');
      await g.use(sid, 'Accept the keys', { text: 'Take the keys from Sid', r: 3 });
      await sid.play('give', { sec: 0.7, with: doug }); sid.hold(null); doug.hold('keys'); g.sound('keys');
      await g.cut(async () => { await g.talk('bye'); await K.react(g, doug, 'confused', { with: sid, sec: 0.8 }); });
      await g.use('car_door', 'Get behind the wheel', { text: 'Take the convertible', r: 2.2 });
      await g.cut(async () => {
        doug.hold(null); alan.hold(null); K.load(g, car, [doug, alan]); g.sound('engine_start'); g.music('roadtrip', { energy: 0.6 });
        g.cam.shot({ from: [-3, 1.3, -3], at: car.pos, fov: 38, track: car, trackUp: 0.7 });
        sid.play('wave');
        await g.race(K.drive(g, car, 'car_out', { speed: 7, through: true }), g.wait(3.2));
        await g.fadeOut(0.5);
      });
    } },
  ],
};
