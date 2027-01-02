import lines from './lines/blackjack.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

function floor(g) {
  const d = g.add('dealer', 'dealer', { pose: 'deal' });
  const gm = k.sit(k.npc(g, 'gambler', 'man:gambler', 'seat3'), 'seat3', 'sit_table', 0.6);
  g.add('dealer2', 'dealer', 'd_t2', { pose: 'deal' }); g.add('dealer3', 'dealer', 'd_t3', { pose: 'deal' });
  [['p1', 'woman:gambler', 'table2'], ['p2', 'man:old', 'g_t2'], ['p3', 'woman:old', 'g_t2b']].forEach(([id, w, m]) => k.sit(k.npc(g, id, w, m), m, 'sit_table', 0.6));
  k.npc(g, 'cashier', 'man:clerk', 'cashier');
  return { d, gm };
}
const TABLE = [[3.4, 2.3, 4.2], [0, 1.1, 0.4]];

export default {
  id: 'blackjack', lines, places: ['casino', 'highway'], cast: [...k.castOf('heist'), 'jade:glamour', 'dealer', 'pitboss', 'man:gambler', 'woman:gambler', 'man:clerk'], props: ['classic'],
  memo: { cash: 82400 },
  clues: [{ id: 'winnings', title: '$82,400', text: 'Alan counted cards and won the ransom, with change to spare.', time: '4:30 AM', scene: 3 }],
  photos: [photo('tower')],
  scenes: [
    { id: 'entrance', title: 'Mathematics has arrived', place: 'casino', script: [2297, 2299], film: [4406, 4462], async run(g) {
      floor(g);
      const f = k.crew(g, ['alan', 'stu'], [0, 0, 15.5, k.N], 'heist', { spots: [[-1.1, 0, 16.3, k.N]], swap: false, pace: 'walk' });
      const j = g.add('jade', 'jade:glamour', [1.1, 0, 16.3, k.N]); g.join(j);
      k.open(g, 'heist', 'The Bellavista', '2:00 AM'); g.energy(0.7);
      await g.cut(async () => {
        k.go(g, { alan: [0, 0, 6, k.N], stu: [-1.1, 0, 6.8, k.N], jade: [1.1, 0, 6.8, k.N] }, { speed: 1.2, limit: 12 });
        await k.establish(g, [-9, 4.2, 4], [2, 1.5, -3], [-5, 3.2, 6], { sec: 3, fov: 55 });
        g.slow(0.6);
        g.cam.shot({ from: [0, 0.7, 5], at: [0, 1.3, 12], fov: 40, sec: 6, to: { from: [0, 1.2, 3.4] }, track: f.alan });
        await k.talk(g, 'walk', { cam: false }); g.slow(1);
        k.put(g, { alan: [0, 0, 5.5, 0.3], stu: [-1.2, 0, 6.4, 2.2], jade: [1.2, 0, 6.5, -2.3] });
        await k.talk(g, 'lesson');
      }, { keepCam: true });
      await g.play('deduce', { wrong: 'wrong', rounds: [
        { q: 'A 4 and a 5 hit the table. What happens to the count?', options: ['It drops by two', 'It rises by two', 'Nothing'], answer: 1 },
        { q: 'Now a king and an ace. The count…', options: ['Drops by two', 'Rises by two', 'Stays put'], answer: 0 },
        { q: 'The count is +6. How do you bet?', options: ['Small', 'Sit this one out', 'Big. The deck is rich'], answer: 2 },
      ] });
      g.cam.chase({ blend: 0.5 });
      g.photo('tower', 'photo');
      await g.gather({
        table: { at: 'c', label: 'Sit down', r: 1.8 },
        boss: { at: [3.4, 0, -5], label: 'Clock the pit boss', need: 'stu', extra: true, run: () => k.card(g, { title: 'The pit', text: 'Win too fast and the man in the suit comes over. Then Jade earns her share.' }) },
        slots: { at: [10, 0, 6], label: 'Try one lucky spin', need: 'alan', extra: true, run: async () => { g.sound('slot_spin'); await k.wait(g, 1); g.sound('fail', { vol: 0.5 }); g.note('Two cherries and a lemon. Stick to maths.'); } },
      }, { text: 'Take a seat at the high-limit table', hint: 'The table under the big chandelier' });
    } },

    { id: 'count', title: 'Counting cards', place: 'casino', script: [2300, 2316], film: [4462, 4540], async run(g) {
      const { d } = floor(g);
      const f = k.crew(g, ['alan', 'stu'], 'seat2', 'heist', { spots: ['a'], swap: false, still: true });
      k.sit(f.alan, 'seat2', 'sit_table', 0.6);
      const j = g.add('jade', 'jade:glamour', 'b');
      const boss = g.add('pitboss', 'pit3', { pose: 'arms_crossed' });
      k.open(g, 'heist'); g.energy(0.6);
      await g.cut(async () => { k.cam(g, ...TABLE, { fov: 45 }); g.sound('chips_clack'); await k.wait(g, 0.8); await k.talk(g, 'buyin'); });
      const crowd = [];
      const gather = n => { const spots = ['crowd1', 'crowd2', 'crowd3', 'crowd4', 'crowd5']; for (let i = 0; i < n && crowd.length < 5; i++) { const m = spots[crowd.length]; const a = k.npc(g, 'fan' + crowd.length, ['man:gambler', 'woman:gambler', 'man:guest', 'woman:guest'][crowd.length % 4], m, { solid: false }); a.turn([0, 0, 0], true); crowd.push(a); } };
      const back = () => k.cam(g, [1.6, 2.6, 3.8], [0, 1.0, 0], { fov: 50, blend: 0.5 });
      const wins = ['win1.1', 'win2.1', 'win3.1']; let w = 0, l = 0;
      const r = await g.play('blackjack', { stake: 10000, target: 82400, hands: 12, dealer: d, table: [0, 0, 0], text: 'Win the $80,000 ransom',
        onHand: (g, T, net) => {
          if (net > 0) { if (w % 2 === 0) k.bark(g, wins[(w / 2) % 3]); w++; for (const a of [f.stu, j, ...crowd]) a.play('fist_pump', { upper: true }); g.effect('chips', { pos: [0, 1.1, 0.3], scale: 0.6 }); }
          else if (net < 0 && l++ % 2 === 0) k.bark(g, 'lose1.1');
          g.energy(0.5 + 0.5 * k.clamp(T.cash / 82400));
        },
        onHeat: async () => { boss.walk('pit2'); await k.over(g, 'heat'); },
        events: [
          { at: 0.2, run: async () => { gather(2); await k.talk(g, 'split', { keepCam: true }); back(); } },
          { at: 0.45, run: async () => { gather(3); boss.walk('pit'); await k.talk(g, 'streak', { keepCam: true }); back(); } },
          { at: 0.7, run: async () => { boss.place('pit2'); boss.turn(f.alan, true); g.cue('watch', true); await k.talk(g, 'watch', { keepCam: true, shots: ['close', 'close'] }); back(); } },
        ] });
      g.memo.cash = r.cash || 82400;
    } },

    { id: 'diversion', title: 'Jade takes a dive', place: 'casino', script: [2317, 2340], film: [4540, 4578], async run(g) {
      floor(g);
      const alan = k.sit(k.pal(g, 'alan', 'seat2', 'heist'), 'seat2', 'sit_table', 0.6);
      const stu = k.pal(g, 'stu', [2.4, 0, 3.2, 2.6], 'heist');
      const j = g.lead('jade:glamour', [3.2, 0, 3.6, -2.6]);
      const boss = g.add('pitboss', [3.5, 0, -4, -0.3], { pose: 'arms_crossed' });
      k.open(g, 'heist'); g.energy(0.9);
      await k.talk(g, 'signal');
      boss.walk('pit2', { speed: 0.8 });
      await g.reach('tumble', { text: 'Get between the pit boss and the table', r: 1.2 });
      await g.play('timing', { rounds: 1, label: 'Tumble', text: 'Time the perfect pratfall', width: 0.3 });
      await g.cut(async () => {
        j.place('tumble'); g.say('tumble.1', { wait: false }); k.slowmo(g, 0.4, 0.8);
        g.effect('chips', { pos: j.chest, scale: 1.5 }); g.sound('chips_clack'); g.sound('crowd_gasp');
        k.frame(g, j, 'full'); await j.play('faint'); g.sound('body_fall');
        await k.go(g, { pitboss: 'tumble_by' }, { speed: 4, limit: 3 }); boss.setPose('kneel'); boss.turn(j, true);
        await k.talk(g, 'fuss');
      }, { keepCam: true });
      await g.play('bluff', { with: boss, label: 'Pit boss’s doubt', start: 0.3, rounds: [
        { q: 'Sell the injury', options: [{ line: 'act.a', heat: -0.2, reply: 'act.ar' }, { line: 'act.b', heat: 0.3, reply: 'act.br' }] },
      ] });
      await g.cut(async () => {
        await stu.run('tumble_stu', { limit: 2 }); stu.turn(j, true); await k.talk(g, 'act.c');
        stu.setPose('kneel'); await k.talk(g, ['act.d', 'act.dr']);
      });
      // Alan slips away while everyone looks at Jade.
      k.stand(g, alan, [-1.6, 0, 1.8, -2.2]); alan.hold('chips'); k.solo(g, alan);
      g.music('sneak', { energy: 0.6 });
      const g1 = g.add('guard1', 'bodyguard', 'guard1', { name: 'Security' }), g2 = g.add('guard2', 'pitboss', 'guard2', { name: 'Floor manager' });
      await g.play('sneak', { to: 'cage', r: 1.8, text: 'Slip away to the cashier’s cage', noise: 'chips_clack', caught: 'Spotted! Alan ducks back.', tricks: 3,
        watchers: [{ actor: g1, path: [[-5.5, 0, -6], [-1, 0, -5.5]], range: 6, pause: 2 }, { actor: g2, path: [[6.5, 0, -10], [1.5, 0, -9.5]], range: 6, pause: 2 }] });
      alan.hold(null); g.sound('register'); g.effect('cash', { pos: [0, 1.4, -13.5] });
      await g.cut(async () => {
        await k.talk(g, 'leave.1'); stu.setPose('idle'); await k.getUp(g, j);
        await k.give(g, stu, boss, 'chip'); boss.setPose('idle'); await k.talk(g, 'leave.2');
        await g.fadeOut(0.5);
      });
    } },

    { id: 'chant', title: 'Back on top', place: 'highway', with: { variant: 'dawn' }, script: [2341, 2378], film: [4578, 4662], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'heist', { state: 'trashed', lane: 1 });
      k.open(g, 'none', 'Before dawn');
      const cr = k.cruise(g, f.car, 24);
      f.stu.hold('cash_stack'); k.mount(g, f.car, 'hood');
      await g.play('fiddle', { kind: 'count', steps: 8, each: 10300, label: 'Count the winnings', text: 'Count Alan’s winnings' });
      g.clue('winnings'); g.effect('cash', { pos: f.car.at(0, 1.5, 0) });
      await g.cut(async () => {
        g.card({ title: '$82,400', text: 'Enough for the ransom and breakfast.', paint: C.cash });
        g.music('triumph', { energy: 0.7 });
        await k.carTalk(g, f.car, 'count'); g.card(null); f.stu.hold(null);
        await k.carTalk(g, f.car, ['next', 'back'], { n: 1 });
      }, { keepCam: true });
      k.mount(g, f.car, 'hood');
      await g.play('rhythm', { song: 'chant', lines: 'song', lanes: 2, names: ['Hey', 'Ho'], text: 'Join Alan’s victory chant', act: 'fist_pump', actor: f.alan, crew: f.all,
        onBeat: (g, b) => { if (b % 8 === 4) k.mount(g, f.car, ['hood', 'side', 'left', 'low'][(b >> 3) % 4]); } });
      cr.mps = 30; await g.fadeOut(0.8);
    } },
  ],
};
