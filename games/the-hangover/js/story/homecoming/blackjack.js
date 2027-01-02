import lines from './lines/blackjack.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

// The other tables are filled by the casino's own crowd.
const SEAT2 = [0, 0, 1.3, k.N], SEAT3 = [0.9, 0, 1.2, -2.85];
function floor(g) {
  const d = g.add('dealer', [0, 0, -0.95, k.S], { pose: 'deal' }); d.solid = false;
  const gm = k.sit(k.npc(g, 'gambler', 'man:gambler', SEAT3), SEAT3, 'sit_table', 0.6);
  return { d, gm };
}
const TABLE = [[-3.6, 1.6, -1.6], [0, 1.2, 1.0]];
// From beside the dealer on a long lens, so Alan's face, the cards and the crowd behind him share the frame.
const VIEWS = [[[-1.5, 1.72, -2.5], [0.05, 1.2, 0.9], 24], [[1.9, 1.62, -2.2], [-0.1, 1.22, 1.0], 22], [[-0.75, 1.95, -2.3], [0.05, 1.12, 0.8], 25]];
const view = (i = 0) => { const [a, b, fov] = VIEWS[i % VIEWS.length]; return [a, b, fov, { subject: 'alan', blur: 0.45, focus: Math.hypot(a[0], a[2] - 0.9) }]; };
const PLAY = view(0);
const FALL = [4.5, 0, 1.3, -2.4];
const FANS = [[0.5, 2.7], [1.9, 2.3], [-0.9, 3.3], [1.3, 3.2], [2.5, 1.4], [-2.3, 2.9], [0.2, 3.7], [2.4, 3.1], [-1.6, 3.9], [1.0, 4.1], [3.0, 2.3], [-2.6, 1.6]].map(([x, z], i) => [x, z, Math.atan2(-x, 0.5 - z), ['idle', 'arms_crossed', 'talk', 'listen'][i % 4]]);

export default {
  id: 'blackjack', lines, places: ['casino', 'highway'], cast: [...k.castOf('heist'), 'jade:glamour', 'dealer', 'pitboss', 'man:gambler', 'bodyguard'], props: ['classic'],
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
        // Alan comes down the aisle under the crystal, the others a step behind.
        k.put(g, { alan: [0, 0, 17.2, k.N], stu: [-0.75, 0, 18.0, k.N], jade: [0.8, 0, 18.2, k.N] });
        k.go(g, { alan: [0, 0, 6, k.N], stu: [-0.75, 0, 6.8, k.N], jade: [0.8, 0, 7.0, k.N] }, { speed: 1.1, limit: 16 });
        await k.establish(g, [0.5, 1.4, 10.5], [0, 2.0, 17], [0.3, 1.45, 9.4], { sec: 2.6, fov: 30, at2: [0, 1.7, 14.5], subject: f.alan, blur: 0.4 });
        g.slow(0.6);
        const lead = (who, rel, relAt, fov) => k.mount(g, who, 'hood', { rel, relAt, fov, subject: who, blur: 0.6, focus: Math.hypot(rel[0], rel[2]) });
        lead(f.alan, [0.5, 1.35, 5.2], [0.05, 1.42, 0], 20);
        await k.talk(g, 'walk.1', { cam: false });
        lead(f.alan, [-1.3, 1.55, 5.0], [-0.35, 1.5, -0.3], 17);
        await k.talk(g, 'walk.2', { cam: false });
        lead(f.alan, [1.5, 1.55, 4.6], [0.4, 1.48, -0.4], 17);
        await k.talk(g, 'walk.3', { cam: false }); g.slow(1);
        k.put(g, { alan: [0, 0, 5.6, 0.2], stu: [-1.4, 0, 6.6, 2.0], jade: [1.4, 0, 6.7, -2.1] });
        await k.talk(g, 'lesson', { with: { alan: f.stu } });
      }, { keepCam: true });
      await g.play('deduce', { wrong: 'wrong', rounds: [
        { q: 'A 4 and a 5 hit the table. What happens to the count?', options: ['It drops by two', 'It rises by two', 'Nothing'], answer: 1 },
        { q: 'Now a king and an ace. The count…', options: ['Drops by two', 'Rises by two', 'Stays put'], answer: 0 },
        { q: 'The count is +6. How do you bet?', options: ['Small', 'Sit this one out', 'Big. The deck is rich'], answer: 2 },
      ] });
      g.cam.chase({ blend: 0.5 }); k.roam(g, { yaw: 2.6, dist: 6.5, up: 0.7, fov: 40, box: [-16, -15, 16, 17.5] });
      g.photo('tower', 'photo');
      await g.gather({
        table: { at: 'c', label: 'Sit down', r: 1.8 },
        boss: { at: [3.4, 0, -5], label: 'Clock the pit boss', need: 'stu', extra: true, run: () => k.card(g, { title: 'The pit', text: 'Win too fast and the man in the suit comes over. Then Jade earns her share.' }) },
        slots: { at: [10, 0, 6], label: 'Try one lucky spin', need: 'alan', extra: true, run: async () => { g.sound('slot_spin'); g.effect('sparkle', { pos: [10, 1.4, 7.4] }); await k.wait(g, 1); g.sound('fail', { vol: 0.5 }); g.note('Two cherries and a lemon. Stick to maths.'); } },
      }, { text: 'Take a seat at the high-limit table', hint: 'The table under the big chandelier' });
    } },

    { id: 'count', title: 'Counting cards', place: 'casino', script: [2300, 2316], film: [4462, 4540], async run(g) {
      const { d } = floor(g);
      const f = k.crew(g, ['alan', 'stu'], 'seat2', 'heist', { spots: ['a'], swap: false, still: true });
      k.sit(f.alan, SEAT2, 'sit_table', 0.6);
      f.stu.place([-1.25, 0, 2.2, 2.7]); const j = g.add('jade', 'jade:glamour', [-0.45, 0, 2.5, 3.0]);
      const boss = g.add('pitboss', 'pit3', { pose: 'arms_crossed' });
      k.open(g, 'heist'); g.energy(0.6);
      await g.cut(async () => { k.cam(g, ...TABLE, { fov: 28, subject: f.alan }); g.sound('chips_clack'); await k.wait(g, 0.8);
        await k.talk(g, 'buyin', { by: { 'buyin.1': [[0.5, 1.42, 0.95], [-0.12, 0.98, 0.22], 28, { subject: d, focus: 0.95, blur: 0.5 }], 'buyin.2': { kind: 'medium', with: d, angle: 0.35 } } }); });
      const crowd = []; let seen = 0;
      const gather = n => { crowd.push(k.extras(g, { name: 'fans' + crowd.length, kind: 'casino', spots: FANS.slice(seen, seen += n), keep: true, seed: 30 + seen })); };
      gather(4);
      const cheer = () => { for (const c of crowd) c.react(['cheer', 'clap']); g.after(1.8, () => { for (const c of crowd) c.react(null); }); };
      let vi = 0;
      const back = () => { const [a, b, fov, o] = view(vi); k.cam(g, a, b, { fov, push: 0, ...o }); };
      const wins = ['win1.1', 'win2.1', 'win3.1']; let w = 0, l = 0;
      const r = await g.play('blackjack', { stake: 10000, target: 82400, hands: 12, dealer: d, table: [0, 0, 0], view: PLAY, text: 'Win the $80,000 ransom',
        onHand: (g, T, net) => {
          if (net > 0) { if (w % 2 === 0) k.bark(g, wins[(w / 2) % 3]); w++; for (const a of [f.stu, j]) a.play('fist_pump', { upper: true }); cheer(); g.effect('chips', { pos: [0, 1.1, 0.3], scale: 0.6 }); if (w % 3 === 0) { vi++; back(); } }
          else if (net < 0 && l++ % 2 === 0) k.bark(g, 'lose1.1');
          g.energy(0.5 + 0.5 * k.clamp(T.cash / 82400));
        },
        onHeat: async () => { boss.walk('pit2'); await k.over(g, 'heat'); back(); },
        events: [
          { at: 0.2, run: async () => { gather(4); await k.talk(g, 'split', { keepCam: true, with: { gambler: f.alan, alan: g.find('gambler') }, by: { 'split.1': [[1.3, 1.5, -1.6], [0.6, 1.3, 1.25], 20, { subject: 'gambler' }], 'split.2': [[0.9, 1.45, -1.5], [0.05, 1.3, 1.3], 18] } }); vi = 1; back(); } },
          { at: 0.45, run: async () => { gather(4); boss.walk('pit'); await k.talk(g, 'streak', { keepCam: true }); back(); } },
          { at: 0.7, run: async () => { boss.place('pit2'); boss.turn(f.alan, true); g.cue('watch', true); await k.talk(g, 'watch', { keepCam: true, shots: ['close', 'close'] }); back(); } },
        ] });
      g.memo.cash = r.cash || 82400;
    } },

    { id: 'diversion', title: 'Jade takes a dive', place: 'casino', script: [2317, 2340], film: [4540, 4578], async run(g) {
      floor(g);
      const alan = k.sit(k.pal(g, 'alan', SEAT2, 'heist'), SEAT2, 'sit_table', 0.6);
      const stu = k.pal(g, 'stu', [2.2, 0, 3.6, 1.9], 'heist');
      const j = g.lead('jade:glamour', [3.5, 0, 4.0, -1.3]);
      const fans = k.extras(g, { kind: 'casino', spots: FANS.filter(s => s[0] < 2), seed: 31 });
      const boss = g.add('pitboss', [3.5, 0, -4, -0.3], { pose: 'arms_crossed' });
      k.open(g, 'heist'); g.energy(0.9);
      await k.talk(g, 'signal');
      boss.walk('pit2', { speed: 0.8 });
      k.roam(g, { yaw: 2.3, dist: 5.5, up: 1.2, fov: 48, lead: 0.4 });
      await g.reach('tumble', { text: 'Get between the pit boss and the table', r: 1.2 });
      j.place(FALL); boss.place([3.0, 0, -1.6]); boss.turn(j, true);
      await g.play('timing', { rounds: 1, label: 'Tumble', text: 'Time the perfect pratfall', width: 0.3, view: [[2.4, 1.6, -0.6], [4.4, 1.2, 1.2], 46] });
      await g.cut(async () => {
        j.place(FALL); g.say('tumble.1', { wait: false }); k.slowmo(g, 0.4, 0.8);
        g.effect('chips', { pos: j.chest, scale: 1.5 }); g.sound('chips_clack'); g.sound('crowd_gasp');
        k.loose(g, { what: ['chips', 'cocktail', 'cards'], n: 5, pos: j.chest, vel: [-0.8, 2, -0.8], jit: 1.2, life: 20 });
        fans.react('hands_head', j.pos);
        k.cam(g, [2.2, 1.5, 2.6], [4.6, 0.9, 1.4], { fov: 48 }); await j.play('faint'); g.sound('body_fall');
        k.scuff(g, 'chips_scatter', [4.0, 0.01, 0.6], { size: 1.6 });
        // She props herself up to sell it.
        j.rest(); k.sit(j, [4.6, 0, 1.4, -1.75], 'sit_floor', 0); k.axis(g, k.W);
        boss.setPose('idle'); await k.go(g, { pitboss: [4.5, 0, 0.3] }, { speed: 4, limit: 3 }); boss.stop(); boss.place([4.5, 0, 0.3]); boss.turn(j, true); boss.setPose('kneel');
        fans.react(null, j.pos);
        await k.talk(g, 'fuss', { with: { jade: boss }, by: { 'fuss.1': { kind: 'two', on: j, with: boss, force: true, low: 0.6 }, 'fuss.2': { kind: 'close', with: boss, zoom: 1.2 } } });
      }, { keepCam: true });
      await g.play('bluff', { with: boss, label: 'Pit boss’s doubt', start: 0.3, rounds: [
        { q: 'Sell the injury', options: [{ line: 'act.a', heat: -0.2, reply: 'act.ar' }, { line: 'act.b', heat: 0.3, reply: 'act.br' }] },
      ] });
      await g.cut(async () => {
        await stu.run([3.9, 0, 2.5], { limit: 2 }); stu.place([3.9, 0, 2.5]); stu.turn(boss, true); await k.talk(g, 'act.c');
        stu.turn(j, true); stu.setPose('kneel'); await k.talk(g, ['act.d', 'act.dr'], { with: { jade: stu } });
      });
      // Alan slips away while everyone looks at Jade.
      k.stand(g, alan, [-1.8, 0, 1.6, -2.6]); alan.hold('chips'); k.solo(g, alan); k.roam(g, { yaw: 2.9, dist: 7, up: 2.6, fov: 52, box: [-16, -15, 16, 17.5], lead: 0.3, maxLead: 2.5 });
      g.music('sneak', { energy: 0.6 });
      const g1 = g.add('guard1', 'bodyguard', 'guard1', { name: 'Security' }), g2 = g.add('guard2', 'pitboss', 'guard2', { name: 'Floor manager' });
      await g.play('sneak', { to: 'cage', r: 1.8, text: 'Slip away to the cashier’s cage', noise: 'chips_clack', caught: 'Spotted! Alan ducks back.', tricks: 3,
        watchers: [{ actor: g1, path: [[-5.5, 0, -6], [-1, 0, -5.5]], range: 6, pause: 2 }, { actor: g2, path: [[6.5, 0, -10], [1.5, 0, -9.5]], range: 6, pause: 2 }] });
      alan.hold(null); g.sound('register'); g.effect('cash', { pos: [0, 1.4, -13.2], scale: 1.3 });
      await g.cut(async () => {
        await k.talk(g, 'leave.1', { with: boss, by: { 'leave.1': [[2.6, 1.4, 0.6], [4.0, 1.0, 2.3], 40] } }); stu.setPose('idle'); boss.setPose('idle'); k.stand(g, j, [4.8, 0, 1.8, -1.8]);
        boss.place([3.9, 0, 0.5]); await k.give(g, stu, boss, 'chip'); await k.talk(g, 'leave.2');
        await g.fadeOut(0.5);
      });
    } },

    { id: 'chant', title: 'Back on top', place: 'highway', with: { variant: 'dawn' }, script: [2341, 2378], film: [4578, 4662], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'heist', { state: 'trashed', lane: 1 });
      k.open(g, 'none', 'Before dawn');
      const cr = k.cruise(g, f.car, 24);
      f.stu.hold('cash_stack'); k.mount(g, f.car, 'dash');
      await g.play('fiddle', { kind: 'count', steps: 8, each: 10300, label: 'Count the winnings', text: 'Count Alan’s winnings' });
      g.clue('winnings'); g.effect('cash', { pos: f.car.at(0.3, 1.3, 0.2), scale: 0.6 });
      await g.cut(async () => {
        g.card({ title: '$82,400', text: 'Enough for the ransom and breakfast.', paint: C.cash });
        g.music('triumph', { energy: 0.7 });
        await k.carTalk(g, f.car, 'count', { n: 1 }); g.card(null); f.stu.hold(null);
        await k.carTalk(g, f.car, ['next', 'back'], { n: 1 });
      }, { keepCam: true });
      k.mount(g, f.car, 'dash');
      await g.play('rhythm', { song: 'chant', lines: 'song', lanes: 2, names: ['Hey', 'Ho'], text: 'Join Alan’s victory chant', act: 'fist_pump', actor: f.alan, crew: f.all,
        onBeat: (g, b) => { if (b % 8 === 4) { const m = ['dash', 'side', 'bench', 'dash', 'bench', 'low'][(b >> 3) % 6]; k.mount(g, f.car, m); } } });
      cr.mps = 30; await g.fadeOut(0.8);
    } },
  ],
};
