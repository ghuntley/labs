import lines from './lines/trunk.js';
import * as k from './kit.js';
import * as C from './cards.js';
import { photo } from './photos.js';

const thumps = async (g, c, n = 3) => { for (let i = 0; i < n; i++) { g.sound('trunk_thump', { at: c }); if (g.placeId === 'aft-roadside') g.effect('dust', { pos: c.at(0, 0.1, -2.4), scale: 0.4 }); g.shake(0.15); c.pitch = 0.01; await k.wait(g, 0.08); c.pitch = 0; await k.wait(g, 0.3); } };

// Loose cones and a couple of workers in the yard.
function yard(g) {
  k.loose(g, { what: 'cone', at: [[-5.6, 0.02, -8.2], [-1.2, 0.02, 6.8], [6.8, 0.02, -6], [7.2, 0.02, 4.5], [-6.4, 0.02, 5.2]], n: 5, rest: true, stuff: 'plastic' });
  k.loose(g, { what: ['soda', 'bottle_empty', 'soda'], n: 3, at: [[-7.3, 0.03, -6.9], [-7.5, 0.03, -7.3], [-5.8, 0.02, 4.2]], rest: true, lie: true });
  k.parked(g, 'lot1', 'taxi', [13, 0, -8.25, k.W]); k.parked(g, 'lot2', 'hybrid', [1.0, 0, -21.5, 0.1], { data: { seed: 4 } });
  k.extras(g, { kind: 'street', spots: [[9.8, -7.4, 1.4, 'arms_crossed'], [-7.5, -14.2, 0.6, 'rummage'], [16.5, -4.5, 0.3, 'idle']], seed: 21 });
}

export default {
  id: 'trunk', lines, places: ['aft-impound', 'outskirts', 'aft-roadside'], cast: [...k.castOf('rough'), 'chow:robe', 'man:worker'], props: ['classic', 'cone'],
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
      k.sit(f.alan, 'seat1'); k.sit(f.phil, 'seat2'); f.stu.place([-5.9, 0, 2.9]); f.stu.turn(f.phil, true);
      yard(g);
      k.open(g, 'morning', 'Impound lot');
      await g.cut(async () => {
        await k.establish(g, [9, 9, 18], [-7, 1.5, -6], [2, 3.2, 8], { sec: 3 });
        k.axis(g, k.S); await k.talk(g, 'fume', { with: { stu: f.phil }, shots: ['medium', 'medium', 'close'] }); k.axis(g, null);
        f.stu.walk('vend', { speed: 2 }); await k.wait(g, 1);
        f.alan.emote('sad', 0.7);
        await k.talk(g, 'worry', { shots: ['two', 'close', 'over', 'close'] });
        await k.ask(g, 'What do you tell Alan?', [['comfort.a', null, { good: true }], ['comfort.b']]);
        await k.talk(g, 'comfort.r'); f.alan.emote('neutral');
      });
      k.stand(g, f.phil, [-6.8, 0, 2.4, k.N]); k.roam(g, { yaw: -1.9, dist: 6.5, up: 1.0, fov: 44, lead: 0.4, maxLead: 2.5 }); f.stu.place('vend'); f.stu.hold('soda'); f.stu.turn(f.phil, true);
      k.lead(g, f.phil, { snap: true });
      g.photo('loafers', 'photo');
      await g.use(f.stu, 'Fetch Stu', { text: 'Round up Stu', hint: 'Stu is at the vending machine' });
      k.stand(g, f.alan, [-5.2, 0, -3.4, -2.2]); k.put(g, { phil: [-6.3, 0, -3.6, 2.9], stu: [-6.4, 0, -5.4, 0.3] });
      await k.talk(g, 'bet', { with: { stu: f.phil } });
    } },

    { id: 'search', title: 'Not a scratch', place: 'aft-impound', script: [1699, 1730], film: [3218, 3279], async run(g) {
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'g1', 'rough', { spots: ['g2', 'g3'], still: true });
      const c = k.car(g, 'car', 'classic', 'car_in', 'clean');
      yard(g);
      k.open(g, 'mystery');
      await g.cut(async () => {
        k.rev(g, c);
        const drive = k.roll(g, c, [[4, 0, -12], 'car'], { sec: 5, face: k.S });
        k.cam(g, [-0.6, 1.6, 3.6], [-3.6, 1.35, 2.5], { fov: 50 }); await k.talk(g, 'arrive.1', { cam: false });
        k.cam(g, [-4.5, 1.2, 7.5], [3, 0.8, -2], { track: c, fov: 40 }); await drive;
        g.effect('sparkle', { pos: c.at(0, 1.1, 1.6), scale: 1.2 });
        await k.talk(g, ['arrive.2', 'arrive.3'], { gaze: false });
      });
      k.release(g, f.all); c.doors = 1; g.sound('car_door');
      const found = { cigar: k.item(g, 'i_cigar', 'cigar', [...c.at(0.3, 0.62, -0.1), 0.6], { scale: 1.5 }), shoes: k.item(g, 'i_shoes', 'shoes', [...c.at(-0.35, 0.5, -0.95), 1.2]), pizza: k.item(g, 'i_pizza', 'pizza', [...c.at(0.35, 0.5, -0.95), 0.4]) };
      await g.play('search', { text: 'Search the convertible for clues', items: {
        cigar: { at: 'c_r', label: 'Check the glovebox', need: 'stu', act: 'use', clue: 'cigar', solo: true, run: async () => {
          found.cigar.remove(); f.stu.hold('cigar'); await g.play('inspect', { title: 'A half-smoked cigar', paint: C.cigar, spots: [{ x: 0.35, y: 0.56, label: 'Gold band: “L.C.”', text: 'Custom monogram. Whoever owns this has money.' }, { x: 0.8, y: 0.39, label: 'Fresh ash', text: 'Smoked within the last day.' }] });
          f.stu.place([-0.6, 0, 1.6, -1.2]); k.show(f.stu, 'cigar'); await k.over(g, 'cigar'); f.stu.hold(null); } },
        shoes: { at: 'c_rl', label: 'Look under the seat', need: 'phil', act: 'pickup', clue: 'loafers', run: async () => { found.shoes.remove(); f.phil.place([4.4, 0, 0.2, 1.9]); k.show(f.phil, 'shoes'); g.card({ title: 'Loafers, size 6', text: 'Patent leather with gold buckles.', paint: C.shoes }); await k.over(g, 'shoes'); g.card(null); f.phil.hold(null); } },
        pizza: { at: 'c_rr', label: 'Sniff the footwell', need: 'alan', act: 'pickup', solo: true, run: async () => {
          found.pizza.remove(); f.alan.place([-0.8, 0, -1.2, -1.9]); k.show(f.alan, 'pizza'); await k.over(g, ['pizza.1', 'pizza.2']);
          k.lead(g, f.alan); await k.over(g, 'pizza.3');
          f.alan.place([-4.8, 0, -4.2, -2.2]); for (const [a, p] of [[f.phil, [-1.4, 0, -4.6]], [f.stu, [-1.2, 0, -6.2]]]) if (a.distTo([-5.5, 0, -5]) < 5 || a.distTo(f.alan) < 1.5) { a.place(p); a.turn(f.alan, true); }
          await g.play('toss', { item: 'pizza', at: [-8.1, 0, -6.6], up: 1, from: f.alan, label: 'Fling', view: [[-3.9, 1.7, -8.0], [-6.4, 1.15, -5.4], 56], text: 'Fling the soggy pizza in the bin', sound: 'splash' });
          g.effect('spill', { pos: [-8.1, 1, -6.6] }); g.effect('debris', { pos: [-8.1, 1.1, -6.6], scale: 0.4, color: '#c86a2a' }); k.loose(g, { what: ['soda', 'paper'], n: 3, pos: [-8.1, 1.1, -6.6], vel: [1.2, 2.5, 0.3], life: 12 }); } },
        hood: { at: 'c_front', label: 'Admire the paint', extra: true, run: () => { g.effect('sparkle', { pos: c.at(0, 1.1, 1.6) }); return k.card(g, { title: 'Flawless', text: 'Not one scratch. Sid will never know.' }); } },
      } });
      c.doors = 0;
    } },

    { id: 'thump', title: 'Something in the trunk', place: 'outskirts', with: { variant: 'day' }, script: [1731, 1739], film: [3279, 3295], async run(g) {
      const f = k.aboard(g, ['phil', 'stu', 'alan'], 'rough', { lane: 1 });
      k.open(g, 'roadtrip');
      await g.play('drive', { car: f.car, distance: 520, traffic: 0.35, hazards: 1, text: 'Drive back toward the Palace', maxSpeed: 28, events: [
        { at: 0.45, run: async (g, s) => { await thumps(g, f.car); await k.over(g, 'thump.1'); } },
        { at: 0.75, run: async (g, s) => { g.music('panic'); await thumps(g, f.car, 4); s.cap = 10; await k.pullUp(g, s, f.car, ['thump.2', 'thump.3']); } },
      ] });
      await k.travel(g, 'aft-roadside');
      const c = k.car(g, 'car', 'classic', [-8, 0, 40, k.N], 'clean');
      const h = k.crew(g, ['phil', 'stu', 'alan'], 'start', 'rough', { swap: false }); k.board(g, c, h.all);
      g.fadeIn(0.4);
      await g.cut(async () => { k.cam(g, [6, 1.2, -6], [0, 1, 4], { track: c }); k.skid(g, c, { dust: true }); const stop = k.trail(g, c, { every: 0.15 }); await k.roll(g, c, [[-6, 0, 14], 'car'], { sec: 2.6, rolling: true, face: k.N }); stop?.(); g.effect('dust', { at: c, scale: 2 }); k.alight(g, c); g.sound('car_door'); });
      if (c.distTo(g.spot('car')) > 0.5) { c.place(g.spot('car')); k.board(g, c, h.all); k.alight(g, c); }
      k.bg(g, 'open');
      await g.use('trunk', 'Open the trunk', { text: 'Get Doug out of the trunk', r: 1.6 });
      await k.quiet(g, 2);
      k.put(g, { phil: [0.5, 0, 3.7, -2.6], stu: [-0.7, 0, 4.0, 2.9], alan: [-1.6, 0, 3.3, 2.2] });
      k.cam(g, [3.4, 1.8, 0.9], [-0.4, 1.25, 3.9], { fov: 46 });
      await thumps(g, c, 2);
      await k.press(g, 'Pop the trunk', { kind: 'hold', hold: 0.8 });
    } },

    { id: 'ambush', title: 'Ambush in a bathrobe', place: 'aft-roadside', script: [1740, 1753], film: [3295, 3329], async run(g) {
      const c = k.car(g, 'car', 'classic', 'car', 'clean');
      const f = k.crew(g, ['phil', 'stu', 'alan'], 't1', 'rough', { spots: ['t2', 't3'], swap: false, still: true });
      k.open(g, 'none');
      let chow;
      await g.cut(async () => {
        k.put(g, { phil: [1.9, 0, 4.4, -2.3], stu: [2.9, 0, 5.6, -2.4], alan: [-1.9, 0, 4.8, 2.4] });
        k.cam(g, [1.0, 1.3, 9.6], [0.5, 1.3, 3.6], { fov: 38 });
        g.sound('trunk_open'); c.tween({ open: 1 }, 0.25, 'out');
        chow = g.add('chow', 'chow:robe', [0, 0.5, 1.9, 0], { hold: 'crowbar', name: 'Stranger' }); chow.fixed = true;
        chow.glide([0.4, 0, 4.0, 0.5], 0.5, { arc: 0.8 }).then(() => { chow.fixed = false; g.effect('dust', { pos: chow.pos, scale: 0.8 }); }); g.music('chase', { energy: 1 });
        k.loose(g, { what: ['shoes', 'soda', 'paper', 'cigar'], n: 4, pos: [0, 1.0, 1.9], vel: [0, 3, 2], jit: 1.2, ignore: 'thing:car' });
        for (const a of f.all) { a.play('startle'); a.emote('shocked'); }
        await k.talk(g, 'burst', { cam: false });
        chow.fixed = false; for (const a of f.all) a.emote('neutral');
        await k.strike(g, chow, f.phil, { clip: 'swing_wild', sound: 'crowbar_clang', slow: true, yaw: 0.2 });
        g.effect('sparks', { pos: f.phil.at(0, 1.2, 0.3), scale: 0.5 });
      });
      k.solo(g, f.stu); f.stu.place([5.5, 0, 6.5, -1.9]); chow.place([3.9, 0, 6.1, 1.3]); k.hold(f.alan); f.alan.place([-2.5, 0, 6.5, 1.5]); f.alan.setPose('cower');
      const kick = () => g.effect('dust', { pos: g.me.pos, scale: 0.6 });
      await g.play('dodge', { from: chow, kind: 'swing', count: 4, text: 'Dodge the crowbar', onDodge: kick });
      k.roam(g, { yaw: 2.8, dist: 6.5, up: 0.8, fov: 44 });
      await g.play('scuffle', { foes: [chow], goal: 'survive', sec: 8, forgiving: true, text: 'Keep away from the crowbar' });
      k.roam(g, null);
      await g.cut(async () => {
        if (f.stu.distTo(c) < 4 || f.stu.distTo(f.phil) < 2.5 || f.stu.distTo([6, 0, 9]) < 3) f.stu.place([7, 0, 3, -1.6]);
        chow.place(g.world.free(f.stu.at(0, 0, 1.4)));
        await k.strike(g, chow, f.stu, { clip: 'swing_wild', sound: 'bonk' });
      });
      f.alan.setPose('idle'); k.solo(g, f.alan); f.alan.place([6.8, 0, 9.4, -2.4]); chow.place([5.4, 0, 7.8, 0.7]);
      await g.cut(async () => { k.frame(g, f.alan, 'over', { with: chow }); await k.ask(g, 'Reason with the man in the robe', [['plead.a', null, { need: 'alan' }], ['plead.b', null, { need: 'alan' }]]); });
      await g.play('dodge', { from: chow, kind: 'swing', count: 3, scripted: true, text: 'Survive as Alan', onDodge: kick });
      await g.cut(async () => {
        await k.talk(g, 'plead.r');
        await k.strike(g, chow, f.alan, { clip: 'swing', sound: 'bonk', react: 'fall_front' });
        k.cam(g, [3, 1.3, 13], [8, 1, 0], { track: chow, fov: 42 });
        chow.go(['flee1', 'flee'], { run: true, speed: 6 }); await k.wait(g, 2.6); chow.remove();
        g.clue('stowaway'); g.music('none');
      });
    } },

    { id: 'confess', title: 'Alan has a confession', place: 'aft-roadside', script: [1754, 1822], film: [3329, 3468], async run(g) {
      const c = k.car(g, 'car', 'classic', 'car', 'clean', { open: 1 });
      const f = k.crew(g, ['phil', 'stu', 'alan'], 'g1', 'rough', { spots: ['g2', 'g3'], swap: false, still: true });
      for (const a of f.all) { a.mark('dirt', 0.7); a.turn([4.4, 0, 5.2], true); }
      k.sit(f.alan, 'g3', 'sit_floor', 0);
      k.open(g, 'none');
      await g.cut(async () => {
        k.cam(g, [6.5, 0.9, 10], [3.6, 1.1, 4], { fov: 42 }); await k.wait(g, 1);
        await k.talk(g, 'after', { by: { 'after.3': [[4.7, 1.35, 5.5], [4.4, 0.72, 3.5], 30] } });
        g.music('mystery', { energy: 0.3 });
        await k.talk(g, 'confess', { shots: ['close', 'close', 'medium'], by: { 'confess.1': [[4.6, 1.0, 5.6], [4.4, 0.65, 3.5], 32] } }); g.clue('spiked'); g.sound('sting_reveal');
        await k.ask(g, 'Press Alan', [['why.a'], ['why.b', null, { need: 'stu' }]], { kind: 'medium' });
        await k.talk(g, ['why.r', 'erupt'], { shots: ['close', 'medium', 'close', 'medium', 'close'] });
        f.stu.setPose('brawl_idle');
      });
      f.stu.place([5.6, 0, 4.3]); f.stu.turn(f.alan, true); f.phil.place(f.stu.at(0, 0, 0.95)); f.phil.turn(f.stu, true);
      k.frame(g, f.phil, 'two', { with: f.stu, force: true, yaw: 0.3, lift: k.K.playLift });
      await g.play('effort', { label: 'Hold Stu back', text: 'Keep Stu off Alan', sec: 3, act: 'grab', actor: f.phil, sound: 'shove' });
      f.stu.setPose('idle');
      await g.cut(async () => {
        k.put(g, { phil: 'g1', stu: 'g2' }, [4.4, 0, 5.2]);
        await k.talk(g, 'reframe', { shots: ['medium', 'close', 'medium', 'close', 'medium'] });
        c.tween({ open: 0 }, 0.5); g.sound('car_door');
        f.phil.walk(c.at(-1.5, 0, 0));
        await k.talk(g, ['help.1', 'help.2']);
        k.cam(g, [5.0, 1.2, 8.2], [4.9, 0.9, 4.2], { fov: 44 });
        await f.stu.walk(f.alan.at(-0.75, 0, 0.75), { limit: 2 }); f.stu.play('stumble'); g.effect('dust', { pos: f.stu.pos, scale: 0.6 }); await k.talk(g, 'help.3', { cam: false });
        await k.talk(g, 'help.4');
        k.stand(g, f.alan); f.alan.turn(f.stu, true); f.stu.turn(f.alan, true); f.stu.play('give'); f.alan.play('take');
        await k.wait(g, 0.8); await g.fadeOut(0.6);
      });
    } },
  ],
};
