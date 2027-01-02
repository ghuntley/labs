import lines from './lines/jade.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

const seatAll = f => { k.sit(f.alan, 'seat1'); k.sit(f.phil, 'seat2'); k.sit(f.stu, 'seat3'); };
const jade = (g, at, o = {}) => g.add('jade', 'jade:day', at, { marks: ['ring'], ...o });
const ROOM = [[0.4, 1.6, -0.9], [-3.4, 1.0, -2.6]];
const HALL = { stu: [-10.0, 0, 0.7, -0.5], phil: [-11.9, 0, 1.7, 1.2], alan: [-11.0, 0, 1.0, 0.9] };
// Jade carries Tyler in her arms.
const cradle = (g, j) => { const b = k.baby(g, j); j.mark('carrier', 0); j.setPose('hold_baby'); return b; };
const blocks = g => k.loose(g, { name: 'toys', what: ['dice', 'teddy', 'bottle_baby', 'dice'], at: [[1.0, 0.02, -3.6], [0.3, 0.02, -3.0], [1.1, 0.02, -3.1], [0.5, 0.02, -3.8]], rest: true, scale: 1.6 });

export default {
  id: 'jade', lines, places: ['aft-apartment'], cast: [...k.castOf('rough'), 'jade:day', 'baby', 'franklin', 'garden'],
  memo: { opener: 0 },
  clues: [
    { id: 'bestman', title: 'Doug was best man', text: 'Jade remembers Doug at the chapel. He was in high spirits.', time: '~1:00 AM', scene: 2 },
    { id: 'heirloom', title: 'Grandma’s ring', text: 'Stu gave his grandmother’s heirloom to Jade.', time: '~1:00 AM', scene: 2 },
    { id: 'revue', title: 'Jade’s late shift', text: 'After the wedding Jade went back to dance at the Midnight Revue.', time: '1:30 AM', scene: 3 },
    { id: 'nodoug', title: 'No Doug by dawn', text: 'When Jade reached the villa with Tyler, three men were asleep and Doug was gone.', time: '~6:00 AM', scene: 3 },
  ],
  photos: [photo('veil')],
  scenes: [
    { id: 'walkway', title: 'Apartment 825', place: 'aft-apartment', script: [1362, 1367], film: [2568, 2580], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'start', 'rough', { spots: ['s2', 's3'], pace: 'walk' });
      k.baby(g, f.alan);
      k.open(g, 'mystery', 'Saturday afternoon', 'Apartment 825');
      await g.cut(async () => {
        k.go(g, HALL, { speed: 1.3 });
        await k.establish(g, [0, 2.6, 10], [-12, 1.3, 1], [-6.5, 1.9, 4.5], { at2: [-11.2, 1.3, 1.4], sec: 3.5 });
        k.put(g, HALL);
        const three = [[-7.6, 1.6, 2.45], [-11.0, 1.35, 1.2], 34, { keep: true }];
        await k.talk(g, 'hall', { shots: ['medium', 'close', 'medium', 'two'], turn: false, by: { 'hall.1': three, 'hall.4': three } });
      });
      g.photo('veil', 'photo');
      g.hint('Check the door numbers. {use} to knock', 5);
      const wrong = { label: 'Check the number', extra: true, act: 'knock', sound: 'knock' };
      const items = { right: { at: 'door', label: 'Knock on 825', act: 'knock', sound: 'knock' }, w1: { ...wrong, at: 'd823' }, w2: { ...wrong, at: 'd824' } };
      for (;;) {
        const pick = await g.pick(items, { text: 'Find apartment 825', hint: 'The numbers climb as you walk east' });
        if (pick === 'right') break;
        delete items[pick]; f.phil.play('shake_head'); await k.over(g, 'wrong');
      }
    } },

    { id: 'door', title: 'Hello, husband', place: 'aft-apartment', script: [1368, 1388], film: [2580, 2629], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'w1', 'rough', { spots: ['w2', 'w3'], swap: false, still: true });
      let b = k.baby(g, f.alan); const j = jade(g, 'jade_in', { hold: 'phone', pose: 'phone' });
      k.open(g, 'mystery');
      await g.cut(async () => {
        k.cam(g, [4.6, 1.8, 2.4], [1.2, 1.35, 0.9], { fov: 46 });
        await k.talk(g, 'phone');
        k.door(g, 'frontdoor'); await j.walk([1.7, 0, 0.55, 0]);
        j.hold(null); j.setPose('idle'); g.music('sentimental', { energy: 0.3 });
        await k.talk(g, 'door.1', { with: f.stu, gaze: false });
      });
      k.frame(g, f.alan, 'two', { with: j, force: true, lift: k.K.playLift });
      await g.use(null, 'Hand Tyler back', { text: 'Return the baby to his mother' });
      await g.cut(async () => {
        k.put(g, { jade: [1.7, 0, 0.7], alan: [2.5, 0, 1.3], stu: [0.5, 0, 1.5] }); f.alan.turn(j, true); j.turn(f.alan, true); f.stu.turn(j, true);
        k.frame(g, j, 'two', { with: f.alan, force: true, yaw: 0.2 });
        f.alan.play('give'); j.play('take'); await k.wait(g, 0.5);
        b = cradle(g, j); b.setPose('happy'); g.sound('baby_laugh'); await k.wait(g, 0.5);
        await k.talk(g, ['door.2']);
        k.put(g, { jade: [1.7, 0, 0.5, -0.3], alan: 'w3', stu: [1.1, 0, 1.6, 2.6] }); b.setPose('carried');
        await k.talk(g, ['door.3']);
        k.put(g, { jade: [1.9, 0, 1.1, -1.4], stu: [1.15, 0, 1.25, 1.75] });
      });
      k.frame(g, f.stu, 'two', { with: j, force: true, yaw: 0.1, lift: k.K.playLift });
      await g.play('timing', { rounds: 1, label: 'Brace', text: 'Brace for the kiss', sound: 'good' });
      await g.cut(async () => {
        f.stu.emote('shocked'); k.frame(g, f.stu, 'two', { with: j, force: true, yaw: 0.1, low: 0.6 });
        f.stu.place([1.3, 0, 1.22, 1.75]); j.play('kiss', { sec: 1.2, upper: true }); await k.wait(g, 1.2);
        k.put(g, { jade: [1.7, 0, 0.5, -0.3], stu: 'w1' }); f.stu.emote('neutral');
        await k.talk(g, ['kiss.1', 'kiss.2', 'kiss.3', 'kiss.4', 'kiss.5']);
        k.frame(g, f.stu, 'medium', { with: j, lift: k.K.playLift });
      }, { keepCam: true });
      await k.nerve(g, { text: 'Act like a normal husband', label: 'Act normal', sec: 3, step: s => f.stu.emote(s.v < 0.5 ? 'scared' : 'sheepish', 0.8) });
      f.stu.emote('neutral');
      await g.cut(async () => {
        await k.talk(g, ['kiss.6', 'kiss.7']);
        j.walk('kitchen', { speed: 1.6 });
        k.put(g, { phil: 'w4', alan: 'w5' }); f.phil.turn(f.alan, true); f.alan.turn(f.phil, true);
        await k.talk(g, 'tyler', { shots: ['close', 'two'] });
        await g.fadeOut(0.5);
      });
    } },

    { id: 'ring', title: 'Grandma’s ring', place: 'aft-apartment', script: [1389, 1421], film: [2629, 2679], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'inside', 'rough', { swap: false }); seatAll(f);
      const j = jade(g, 'jade'); j.turn(f.phil, true); const b = cradle(g, j);
      k.open(g, 'lounge');
      await g.cut(async () => {
        k.cam(g, ...ROOM, { fov: 50 }); await k.wait(g, 1);
        await k.talk(g, 'ask', { with: { jade: f.phil } });
        await k.ask(g, 'How do you ask about Doug?', [['doug.a', null, { need: 'phil', good: true }], ['doug.b', null, { need: 'alan' }]], { key: 'opener', kind: 'medium', with: j });
        await k.talk(g, ['doug.r', 'doug.1']); g.clue('bestman');
        await k.talk(g, 'doug.2', { shots: ['medium'] }); await k.beat(g, f.stu, 'confused');
        g.sound('baby_fuss'); b.setPose('fuss'); j.setPose('rock_baby'); await k.talk(g, 'fuss');
      }, { keepCam: true });
      // A last look at that ring before she goes.
      j.setPose('hold_baby'); b.setPose('carried');
      k.frame(g, j, 'close', { with: f.stu, angle: 0.5, zoom: 1.35, lift: -0.1 });
      await k.focus(g, { text: 'Squint at the ring on Jade’s hand', label: 'Squint', hint: '{move} left and right to squint until you can make out the ring' });
      await g.cut(async () => {
        g.effect('sparkle', { pos: j.chest, scale: 0.4 });
        k.cam(g, [-2.6, 1.7, -0.8], [2.5, 1.2, -4.4], { fov: 46, track: j });
        await j.go(['nursery', 'nursery_in'], { speed: 2.4, limit: 4 });
        j.hide(); j.solid = false; b.hide();
        await k.talk(g, 'ring.1');
      }, { keepCam: true });
      await g.play('inspect', { title: 'The ring on Jade’s hand', paint: C.ring, spots: [
        { x: 0.55, y: 0.42, label: 'Grandma’s diamond', text: 'Unmistakable. Three generations in the family.', clue: 'heirloom' },
        { x: 0.18, y: 0.75, label: 'Meant for Melissa', text: 'Stu planned to propose at Doug’s reception.' },
        { x: 0.83, y: 0.6, label: 'The first scratch', text: 'Ninety years without a mark. Until last night.' },
      ] });
      await k.talk(g, ['ring.2', 'ring.3'], { keepCam: true });
      k.frame(g, f.stu, 'medium', { with: f.phil, lift: k.K.playLift });
      await k.nerve(g, { text: 'Keep Stu from hyperventilating', label: 'Breathe', sec: 3, sound: 'heartbeat', step: s => f.stu.emote(s.v < 0.5 ? 'scared' : 'tired', 0.8) });
      f.stu.emote('neutral');
      await k.talk(g, ['ring.4', 'ring.5']);
      k.stand(g, f.stu, [-2.2, 0, -1.1, k.E]); k.stand(g, f.alan, [-3.0, 0, -3.6, k.E]); k.stand(g, f.phil, [-2.0, 0, -2.8, k.E]);
      g.canSwap = true; k.lead(g, f.stu, { snap: true }); blocks(g);
      await g.play('search', { text: 'Look around while Jade is busy', items: {
        poster: { at: 'poster', label: 'Read the poster', need: 'stu', up: 1.5, r: 2.2, run: async () => { f.stu.place([2.9, 0, -1.9, -2.3]); k.cam(g, [0.9, 1.7, -3.5], [3.3, 1.55, -2.3], { fov: 44 }); g.card({ title: 'The Midnight Revue', text: 'Starring Jade. Nightly until 4 AM.', paint: C.poster }); await k.over(g, 'poster'); await k.wait(g, 1); g.card(null); } },
        fridge: { at: 'fridge', label: 'Check the fridge door', extra: true, r: 1.3, act: 'use', run: () => { g.sound('paper'); return k.card(g, { title: 'Fridge magnets', text: 'A sitter’s number and a note: “Tyler — bottle at 2.”' }); } },
        shelf: { at: 'shelf', label: 'Browse the bookshelf', need: 'phil', extra: true, act: 'reach_high', run: async () => { f.phil.hold('book'); await k.card(g, { title: 'Parenting for One', text: 'Bookmarked at “When your toddler adopts three strangers.”' }); f.phil.hold(null); } },
        toys: { at: 'toys', label: 'Admire the toys', need: 'alan', extra: true, r: 1.2, act: 'pickup', run: async () => { f.alan.hold('teddy'); await k.card(g, { title: 'A stuffed wolf', text: 'Alan approves of this child’s upbringing.' }); f.alan.hold(null); } },
      } });
    } },

    { id: 'account', title: 'Jade’s side of the night', place: 'aft-apartment', script: [1422, 1455], film: [2679, 2737], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'inside', 'rough', { swap: false }); seatAll(f);
      const j = jade(g, 'nursery');
      k.open(g, 'mystery');
      await g.cut(async () => {
        k.cam(g, [-3.4, 1.6, -0.7], [1.5, 1.2, -4.2], { fov: 46, track: j });
        await j.walk([-1.9, 0, -2.4], { speed: 2.4, limit: 4 }); k.sit(j, 'chair');
        await k.talk(g, ['back.1', 'back.2', 'back.3'], { with: { jade: f.phil }, by: { 'back.2': [[-0.6, 1.3, -4.3], [-4.0, 1.0, -2.2], 30, { blur: 0.4 }] } });
      }, { keepCam: true });
      // Keep track of her story as she tells it.
      k.frame(g, j, 'medium', { with: f.phil, lift: k.K.playLift });
      await g.play('timing', { rounds: 2, label: 'Take note', text: 'Jot down the times as Jade talks', actor: f.stu, act: 'nod', sound: 'paper', width: 0.3 });
      await k.talk(g, ['back.4', 'back.5', 'back.6'], { keepCam: true, with: { jade: f.phil } });
      await g.play('deduce', { text: 'Jade’s night', events: [
        { text: 'Wedding at the Littlest Chapel, Doug as best man', short: 'Wedding', time: '1:00 AM' },
        { text: 'Jade goes back to finish her shift', short: 'Back to work', time: '1:30 AM', clue: 'revue' },
        { text: 'The four of you visit the hospital', short: 'Hospital', time: '2:45 AM' },
        { text: 'Jade arrives at the villa. No Doug', short: 'No Doug', time: '6:00 AM', clue: 'nodoug' },
        { text: 'Jade steps out for coffee', short: 'Coffee', time: '9:00 AM' },
      ] });
      await k.talk(g, 'job.1', { keepCam: true });
      await g.play('deduce', { rounds: [{ q: 'So what does Jade do on the night shift?', options: ['Nurse', 'Croupier', 'Dancer at the Midnight Revue'], answer: 2 }] });
      await k.talk(g, ['job.2', 'job.3', 'job.4']);
    } },

    { id: 'arrest', title: 'Nobody move', place: 'aft-apartment', script: [1456, 1461], film: [2737, 2748], async run(g) {
      const f = k.crew(g, ['stu', 'phil', 'alan'], 'inside', 'rough', { swap: false }); seatAll(f);
      const j = jade(g, 'nursery'); j.turn('nursery_in', true);
      g.thing('frontdoor').open = 0;
      k.open(g, 'lounge');
      await g.cut(async () => {
        k.cam(g, [0.8, 1.6, -3.0], [4, 1.3, -4.6], { fov: 45 });
        await k.door(g, 'nurserydoor', 0, 0.9);
        j.turn(f.stu, true); await k.talk(g, 'nap', { with: f.stu });
        g.music('none'); k.cam(g, ...ROOM, { fov: 50 }); await k.wait(g, 0.8);
        g.sound('knock', { vol: 1 }); for (const a of f.all) a.watch([1.6, 1.5, 0]); await k.wait(g, 0.5);
        const a = g.add('franklin', [1.6, 0, 0.2, k.N], { hold: 'taser' }), b = g.add('garden', [1.7, 0, 1.2, k.N], { hold: 'radio' });
        k.door(g, 'frontdoor', 1, 0.2); g.sound('door_slam'); g.shake(0.5); g.music('panic', { energy: 0.8 });
        g.effect('puff', { pos: [1.6, 1.2, -0.3], scale: 0.6 }); g.loop('siren_lights', { pos: [1.6, 2.2, 1.6], scale: 0.7 });
        k.cam(g, [-1.6, 1.5, -3.6], [1.6, 1.4, -1.2], { fov: 46, push: 0.1, sec: 2 });
        k.go(g, { franklin: 'cop1', garden: [[1.8, 0, -1.0], 'cop2'] }, { speed: 4.5, direct: true }); await k.wait(g, 0.5);
        a.setPose('aim'); await k.talk(g, 'arrest.1', { cam: false });
        k.put(g, { franklin: 'cop1', garden: 'cop2' });
        k.stand(g, f.stu, [-2.0, 0, -2.3]); k.stand(g, f.phil, [-2.2, 0, -3.4]); k.stand(g, f.alan, [-2.7, 0, -1.1]);
        for (const x of f.all) { x.watch(null); x.emote('scared'); }
        k.look([...f.all, j], a, true);
      });
      k.cam(g, [0.6, 1.7, -2.6], [-2.3, 1.3, -2.3], { fov: 52 });
      await k.press(g, 'Hands up!');
      await g.cut(async () => {
        for (const a of f.all) { a.setPose('hands_up'); a.emote('scared'); }
        k.loose(g, { what: 'pillow', pos: [-3.9, 0.7, -2.3], vel: [0.8, 1.5, 0.6] });
        await k.talk(g, ['arrest.2', 'arrest.3'], { cam: false });
        k.cam(g, [0.2, 1.6, -0.9], [-2.3, 1.2, -2.4], { fov: 52 });
        for (const a of f.all) { a.mark('cuffs'); a.setPose('cuffed'); }
        g.sound('cuffs'); await k.beat(g, j, 'shocked', { sec: 1.2 });
        await g.fadeOut(0.6);
      });
    } },
  ],
};
