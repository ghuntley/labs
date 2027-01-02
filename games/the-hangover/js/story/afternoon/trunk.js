import lines from './lines/trunk.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

const thumps = async (g, c, n = 3) => { for (let i = 0; i < n; i++) { g.sound('trunk_thump', { at: c }); g.shake(0.15); c.pitch = 0.01; await k.wait(g, 0.08); c.pitch = 0; await k.wait(g, 0.3); } };

export default {
  id: 'trunk', lines, places: ['aft-impound', 'outskirts', 'aft-roadside'], cast: [...k.castOf('rough'), 'chow:robe', 'man:worker'], props: ['classic'],
  clues: [
    { id: 'cigar', title: 'Monogrammed cigar', text: 'A costly cigar banded “L.C.” None of you smoke.', time: '??:??', scene: 1 },
    { id: 'loafers', title: 'Size six loafers', text: 'Patent leather, gold buckles, far too small for Doug.', time: '??:??', scene: 1 },
    { id: 'stowaway', title: 'A man in the trunk', text: 'A furious stranger in a bathrobe was locked in the boot. Is he who the men at the chapel wanted?', time: '??:??', scene: 3 },
    { id: 'spiked', title: 'Alan spiked the shots', text: 'He bought “Sky High” outside a liquor store and slipped it into the drinks on the roof.', time: '8:30 PM', scene: 4 },
  ],
  photos: [photo('loafers')],
  scenes: [
    { id: 'impound', title: 'Waiting at the impound', place: 'aft-impound', script: [1658, 1698], film: [3127, 3218], async run(g) {
      const f = k.crew(g, ['phil', 'alan', 'stu'], 'start', 'rough', { swap: false, still: true });
      k.sit(f.alan, 'seat1'); k.sit(f.phil, 'seat2'); f.stu.place('pace1'); f.stu.turn(f.phil, true);
      k.open(g, 'morning', 'Impound lot');
      await g.cut(async () => {
        await k.establish(g, [8, 8, 15], [-7, 1.5, -4], [2, 3.2, 8], { sec: 3 });
        await k.talk(g, 'fume');
        f.stu.walk('vend', { speed: 2 }); await k.wait(g, 1);
        f.alan.emote('sad', 0.7);
        await k.talk(g, 'worry', { shots: ['two', 'close', 'over', 'close'] });
        await k.ask(g, 'What do you tell Alan?', [['comfort.a', null, { good: true }], ['comfort.b']]);
        await k.talk(g, 'comfort.r'); f.alan.emote('neutral');
      });
      k.stand(g, f.phil, [-7, 0, 2.2, k.E]); f.stu.place('vend'); f.stu.hold('soda'); f.stu.turn(f.phil, true);
      k.lead(g, f.phil, { snap: true });
      g.photo('loafers', 'photo');
      await g.use(f.stu, 'Fetch Stu', { text: 'Round up Stu', hint: 'Stu is at the vending machine' });
      await k.talk(g, 'bet');
    } },

    { id: 'search', title: 'Not a scratch', place: 'aft-impound', script: [1699, 1730], film: [3218, 3279], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'g1', 'rough', { spots: ['g2', 'g3'], still: true });
      const c = k.car(g, 'car', 'classic', 'car_in', 'clean');
      k.open(g, 'mystery');
      await g.cut(async () => {
        g.sound('engine_rev', { at: c });
        const drive = k.roll(g, c, [[4, 0, -12], 'car'], { sec: 5, face: k.S });
        k.cam(g, [-1, 1.6, 3.5], [-3.6, 1.5, 2.4]); await k.talk(g, 'arrive.1', { cam: false });
        k.cam(g, [-4, 1.2, 9], [3, 0.8, -2], { track: c, fov: 40 }); await drive;
        await k.talk(g, ['arrive.2', 'arrive.3']);
      });
      k.release(g, f.all); c.doors = 1; g.sound('car_door');
      await g.play('search', { text: 'Search the convertible for clues', items: {
        cigar: { at: 'c_r', label: 'Check the glovebox', need: 'stu', act: 'use', clue: 'cigar', solo: true, run: async () => {
          f.stu.hold('cigar'); await g.play('inspect', { title: 'A half-smoked cigar', paint: C.cigar, spots: [{ x: 0.35, y: 0.56, label: 'Gold band: “L.C.”', text: 'Custom monogram. Whoever owns this has money.' }, { x: 0.8, y: 0.39, label: 'Fresh ash', text: 'Smoked within the last day.' }] });
          await k.over(g, 'cigar'); f.stu.hold(null); } },
        shoes: { at: 'c_rl', label: 'Look under the seat', need: 'phil', act: 'pickup', clue: 'loafers', run: async () => { f.phil.hold('shoes'); g.card({ title: 'Loafers, size 6', text: 'Patent leather with gold buckles.', paint: C.shoes }); await k.over(g, 'shoes'); g.card(null); f.phil.hold(null); } },
        pizza: { at: 'c_rr', label: 'Sniff the footwell', need: 'alan', act: 'pickup', solo: true, run: async () => {
          f.alan.hold('pizza'); await k.over(g, ['pizza.1', 'pizza.2']);
          k.lead(g, f.alan); await k.over(g, 'pizza.3');
          await g.play('toss', { item: 'pizza', at: [-8.1, 0, -6.6], up: 1, from: f.alan, label: 'Fling', text: 'Fling the soggy pizza in the bin', sound: 'splash' });
          g.effect('spill', { pos: [-8.1, 1, -6.6] }); } },
        hood: { at: 'c_front', label: 'Admire the paint', extra: true, run: () => k.card(g, { title: 'Flawless', text: 'Not one scratch. Sid will never know.' }) },
      } });
      c.doors = 0;
    } },

    { id: 'thump', title: 'Something in the trunk', place: 'outskirts', with: { variant: 'day' }, script: [1731, 1739], film: [3279, 3295], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'rough', { lane: 1 });
      k.open(g, 'roadtrip');
      await g.play('drive', { car: f.car, distance: 520, traffic: 0.35, hazards: 1, text: 'Drive back toward the Palace', maxSpeed: 28, events: [
        { at: 0.45, run: async (g, s) => { await thumps(g, f.car); await k.over(g, 'thump.1'); } },
        { at: 0.75, run: async (g, s) => { g.music('panic'); await thumps(g, f.car, 4); await k.over(g, ['thump.2', 'thump.3']); s.cap = 10; } },
      ] });
      await k.travel(g, 'aft-roadside');
      const c = k.car(g, 'car', 'classic', [-8, 0, 40, k.N], 'clean');
      const h = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'rough', { swap: false }); k.board(g, c, h.all);
      g.fadeIn(0.4);
      await g.cut(async () => { k.cam(g, [6, 1.2, -6], [0, 1, 4], { track: c }); g.sound('skid'); await k.roll(g, c, [[-6, 0, 14], 'car'], { sec: 2.6, rolling: true, face: k.N }); g.effect('dust', { at: c, scale: 2 }); k.alight(g, c); g.sound('car_door'); });
      if (c.distTo(g.spot('car')) > 0.5) { c.place(g.spot('car')); k.board(g, c, h.all); k.alight(g, c); }
      k.bg(g, 'open');
      await g.use('trunk', 'Open the trunk', { text: 'Get Doug out of the trunk', r: 1.6 });
      await k.quiet(g, 2);
      k.put(g, { phil: 't1', stu: 't2', alan: 't3' });
      await thumps(g, c, 2);
      await k.press(g, 'Pop the trunk', { kind: 'hold', hold: 0.8 });
    } },

    { id: 'ambush', title: 'Ambush in a bathrobe', place: 'aft-roadside', script: [1740, 1753], film: [3295, 3329], async run(g) {
      const c = k.car(g, 'car', 'classic', 'car', 'clean');
      const f = k.crew(g, ['phil', 'stu', 'alan'], 't1', 'rough', { spots: ['t2', 't3'], swap: false, still: true });
      k.open(g, 'none');
      let chow;
      await g.cut(async () => {
        k.cam(g, [4.5, 1.3, 5.5], [0, 1.0, 3.4], { fov: 48 });
        g.sound('trunk_open'); c.tween({ open: 1 }, 0.25, 'out');
        chow = g.add('chow', 'chow:robe', 'burst', { hold: 'crowbar', name: 'Stranger' });
        chow.glide([0.6, 0, 4.6, 0.4], 0.5, { arc: 0.8 }); g.music('chase', { energy: 1 });
        f.phil.place([-0.6, 0, 5.2, 2.2]);
        await k.talk(g, 'burst', { cam: false });
        await k.strike(g, chow, f.phil, { clip: 'swing_wild', sound: 'crowbar_clang', slow: true });
      });
      k.solo(g, f.stu); f.stu.place([4, 0, 6, -2]); k.hold(f.alan); f.alan.place([-2.5, 0, 7]); f.alan.setPose('cower');
      await g.play('dodge', { from: chow, kind: 'swing', count: 4, text: 'Dodge the crowbar' });
      await g.play('scuffle', { foes: [chow], goal: 'survive', sec: 8, forgiving: true, text: 'Keep away from the crowbar' });
      await g.cut(async () => {
        chow.place(g.world.free(f.stu.at(0, 0, 1.4)));
        await k.strike(g, chow, f.stu, { clip: 'swing_wild', sound: 'bonk' });
      });
      f.alan.setPose('idle'); k.solo(g, f.alan); f.alan.place([6, 0, 9, k.N]); chow.place([6, 0, 6.8, k.S]);
      await g.cut(async () => { k.frame(g, f.alan, 'over', { with: chow }); await k.ask(g, 'Reason with the man in the robe', [['plead.a', null, { need: 'alan' }], ['plead.b', null, { need: 'alan' }]]); });
      await g.play('dodge', { from: chow, kind: 'swing', count: 3, scripted: true, text: 'Survive as Alan' });
      await g.cut(async () => {
        await k.talk(g, 'plead.r');
        await k.strike(g, chow, f.alan, { clip: 'swing', sound: 'bonk', react: 'fall_front' });
        k.cam(g, [2, 1.5, 12], [8, 1, 0], { track: chow, fov: 45 });
        chow.go(['flee1', 'flee'], { run: true, speed: 6 }); await k.wait(g, 2.6); chow.remove();
        g.clue('stowaway'); g.music('none');
      });
    } },

    { id: 'confess', title: 'Alan has a confession', place: 'aft-roadside', script: [1754, 1822], film: [3329, 3468], async run(g) {
      const c = k.car(g, 'car', 'classic', 'car', 'clean', { open: 1 });
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'g1', 'rough', { spots: ['g2', 'g3'], swap: false, still: true });
      for (const a of f.all) { a.mark('dirt', 0.7); a.turn([4.2, 0, 3.9], true); }
      k.sit(f.alan, 'g3', 'sit_floor', 0); f.alan.turn([4.2, 0, 3.9], true);
      k.open(g, 'none');
      await g.cut(async () => {
        k.cam(g, [9, 0.7, 8], [3.5, 1.0, 3.5], { fov: 45 }); await k.wait(g, 1);
        await k.talk(g, 'after');
        g.music('mystery', { energy: 0.3 });
        await k.talk(g, 'confess', { shots: ['close', 'close', 'over'] }); g.clue('spiked'); g.sound('sting_reveal');
        await k.ask(g, 'Press Alan', [['why.a'], ['why.b', null, { need: 'stu' }]]);
        await k.talk(g, ['why.r', 'erupt']);
        f.stu.setPose('brawl_idle');
      });
      f.phil.place(g.world.free(f.stu.at(0.3, 0, 0.8))); f.phil.turn(f.stu, true);
      k.frame(g, f.phil, 'two', { with: f.stu });
      await g.play('effort', { label: 'Hold Stu back', text: 'Keep Stu off Alan', sec: 3, act: 'grab', actor: f.phil, sound: 'shove' });
      f.stu.setPose('idle');
      await g.cut(async () => {
        await k.talk(g, 'reframe');
        c.tween({ open: 0 }, 0.5); g.sound('car_door');
        f.phil.walk(c.at(-1.5, 0, 0));
        await k.talk(g, ['help.1', 'help.2']);
        await f.stu.walk(f.alan.at(0.5, 0, 0.3), { limit: 2 }); f.stu.play('stumble'); await k.talk(g, 'help.3');
        await k.talk(g, 'help.4');
        k.stand(g, f.alan); f.stu.play('give');
        await k.wait(g, 0.8); await g.fadeOut(0.6);
      });
    } },
  ],
};
