import lines from './lines/race-home.js';
import * as k from '../afternoon/kit.js';
import * as C from '../afternoon/cards.js';
import { photo } from '../afternoon/photos.js';

const FOUR = ['phil', 'stu', 'alan', 'doug'];
const ride = (g, z) => k.aboard(g, FOUR, 'found', { state: 'ruined', lane: 1, z, seats: ['phil', 'alan', 'doug', 'stu'] });

export default {
  id: 'race-home', lines, places: ['highway', 'driveway'], cast: [...k.castOf('found', ...FOUR), ...k.castOf('tux', ...FOUR), 'neeco', 'linda:gown', 'sid:tux'], props: ['classic', 'van'],
  clues: [{ id: 'chips', title: 'The chips were in Doug’s pocket', text: 'All $80,000 of Mr. Chow’s chips spent the weekend on the roof.', time: '12:15 AM', scene: 0 }],
  photos: [photo('joyride')],
  scenes: [
    { id: 'chips', title: 'Floor it', place: 'highway', with: { variant: 'day' }, script: [2701, 2712], film: [5305, 5350], async run(g) {
      const f = ride(g, -20); k.open(g, 'race', 'Los Angeles', '270 miles · 3½ hours'); g.energy(1);
      await g.cut(async () => { const cr = k.cruise(g, f.car, 34); await k.carTalk(g, f.car, 'go'); cr.stop(); }, { keepCam: true });
      await g.play('drive', { car: f.car, distance: 1100, traffic: 0.5, maxSpeed: 44, hazards: 3, text: 'Race for Los Angeles', rolling: true, lines: ['radio.1', 'pass.1', 'merge.1'], onBump: () => { k.bark(g, 'bump.1'); g.effect('sparks', { pos: f.car.at(0, 0.6, 2.4) }); } });
      const cr = k.cruise(g, f.car, 32);
      await g.cut(async () => {
        await k.carTalk(g, f.car, ['chips.1', 'chips.2']);
        f.doug.hold('chips'); g.effect('sparkle', { pos: f.car.at(-0.38, 1.1, -0.7), scale: 0.5 }); g.card({ title: '$80,000 in chips', text: 'In Doug’s pocket the entire time.', paint: C.chips });
        await k.carTalk(g, f.car, 'chips.3', { n: 1 }); g.card(null); g.clue('chips');
      }, { keepCam: true });
      k.mount(g, f.car, 'bench');
      await k.press(g, 'Celebrate!');
      await g.cut(async () => {
        g.sound('cheer'); g.effect('chips', { pos: f.car.at(0, 1.6, -0.8) }); g.effect('confetti', { pos: f.car.at(0, 1.5, -0.5), scale: 0.8 });
        for (const a of [f.stu, f.alan, f.doug]) a.play('fist_pump', { upper: true });
        await k.carTalk(g, f.car, 'cheer'); f.doug.hold(null);
      }, { keepCam: true });
      cr.stop();
    } },

    { id: 'van', title: 'Special delivery', place: 'highway', with: { variant: 'day' }, script: [2713, 2729], film: [5350, 5380], async run(g) {
      const f = ride(g, -1300); k.open(g, 'race'); g.energy(1);
      const van = k.car(g, 'van', 'van', [3.6, 0, -1420, k.N], 'clean', { solid: false });
      const n = g.add('neeco', van.pos); van.seat(n, 0);
      g.sound('truck_horn');
      await g.play('drive', { car: f.car, distance: 500, traffic: 0.2, hazards: 0, maxSpeed: 42, text: 'Catch up to the white van', rolling: true, lines: ['van.1'],
        onStep: (g, s, dt) => { const gap = f.car.pos[2] - van.pos[2], want = 4 + (1 - s.u) * 80; van.speed = Math.max(10, f.car.speed + (want - gap) * 0.8); van.pos[2] -= van.speed * dt; if (g.quick) van.pos[2] = f.car.pos[2] - want; } });
      f.car.place([7.2, 0, f.car.pos[2], k.N]); van.place([3.6, 0, f.car.pos[2] - 1, k.N]);
      const cr = k.cruise(g, f.car, 30), vr = k.cruise(g, van, 30); vr.towed = true; cr.onWrap = d => { van.pos[2] += d; van.jumps++; n.jumps++; };
      n.stand(); n.fixed = true; n.solid = false; n.mount(van, [0.72, 0.5, -0.45], -k.E); n.hold('garment_bag'); van.doors = 1;
      await g.cut(() => k.carTalk(g, f.car, ['van.2']), { keepCam: true });
      const neeco = () => k.mount(g, van, 'door', { rel: [3.3, 1.9, 0.6], relAt: [0.72, 1.85, -0.45], fov: 40 });
      neeco(); await k.over(g, 'van.3');
      k.mount(g, f.car, 'chase', { rel: [0.6, 2.5, -6.5], relAt: [-1.6, 1.3, 1.5], fov: 48 });
      await k.alongside(g, { text: 'Hold steady beside the van', sec: 5, step: (s, dt) => { cr.x = 7.2 + s.x * 1.0; van.pos[2] = k.follow(van.pos[2], f.car.pos[2] - 0.5 + s.x, 3, dt); } });
      cr.x = 7.2;
      neeco(); await k.over(g, 'toss.1');
      k.mount(g, f.car, 'hood', { rel: [2.2, 2.2, 4.2], relAt: [-1.6, 1.5, -0.6], fov: 48 });
      await g.play('catch', { item: 'garment_bag', count: 4, from: n, actor: f.stu, label: 'Tuxedos', text: 'Catch the garment bags', onHit: (g, i) => { n.play('throw', { upper: true }); if (i === 1) k.bark(g, 'toss.2'); if (i === 3) k.bark(g, 'toss.3'); } });
      await k.quiet(g, 2);
      await g.cut(async () => {
        f.stu.hold('garment_bag'); n.hold(null);
        await k.carTalk(g, f.car, ['thanks.1', 'thanks.2']);
        van.seat(n, 0); van.doors = 0; vr.mps = 14; g.sound('horn');
        await k.carTalk(g, f.car, ['thanks.3', 'thanks.4'], { n: 1 });
      }, { keepCam: true });
    } },

    { id: 'arrive', title: 'The scenic route', place: 'highway', with: { variant: 'day' }, script: [2730, 2732], film: [5380, 5419], async run(g) {
      let f = ride(g, -2000); k.open(g, 'race'); g.energy(1);
      const cr = k.cruise(g, f.car, 32);
      await g.cut(() => k.carTalk(g, f.car, 'change', { n: 1 }), { keepCam: true });
      k.mount(g, f.car, 'dash');
      const order = ['doug', 'stu', 'alan', 'phil'];
      await g.play('fiddle', { kind: 'pack', steps: 8, label: 'Change at 90 mph', verb: 'Dress', text: 'Get everyone into their tuxedos', sound: 'zipper', onHit: (g, i) => { if (i % 2) return; const a = f[order[i / 2 - 1]]; if (!a) return; a.wear('tux'); k.mount(g, f.car, i === 2 || i === 4 ? 'bench' : 'dash'); g.effect('puff', { pos: a.chest, scale: 0.5 }); g.effect('sparkle', { pos: a.chest, scale: 0.6 }); } });
      for (const a of f.all) { a.wear('tux'); a.mark('shades', 0); }
      cr.stop();
      await g.play('drive', { car: f.car, distance: 700, traffic: 0.45, maxSpeed: 44, hazards: 2, text: 'Make the final dash home' });

      await k.travel(g, 'driveway', { variant: 'wedding' });
      const c = k.car(g, 'car', 'classic', [2, 0, 27, k.N], 'ruined');
      f = k.crew(g, FOUR, 'steps', 'tux', { swap: false }); k.board(g, c, [f.phil, f.alan, f.doug, f.stu]);
      const guests = [g.add('linda', 'linda:gown', [-1.6, 0, -5.6, 0.4]), g.add('sid', 'sid:tux', [-2.7, 0, -5.9, 0.5])];
      const crowd = k.extras(g, { kind: 'wedding', seed: 6, spots: [[4.6, -5.2, -0.4, 'talk'], [5.5, -5.8, -0.8, 'idle'], [6.4, -4.8, -0.6, 'talk'], [7.4, -5.6, -0.9, 'idle'], [-4.0, -6.6, 0.5, 'idle'], [-4.4, -4.6, 0.9, 'arms_crossed']] });
      k.parked(g, 'bg1', 'luxury', [8.5, 0, 4, 0.1], { data: { seed: 2 } }); k.parked(g, 'bg2', 'limo', [-7.5, 0, 6, -0.2], { data: { color: '#f0f0f0' } });
      g.music('none'); g.fadeIn(0.4);
      await g.cut(async () => {
        k.cam(g, [-4, 1.4, -3], [2, 1, 6], { track: c, fov: 45 });
        g.after(1.6, () => k.skid(g, c, { scale: 1.6 }));
        await k.roll(g, c, [[2, 0, 3]], { sec: 2.6, rolling: true });
        g.effect('dust', { at: c, scale: 1.5 }); g.sound('crowd_gasp', { vol: 0.5 }); g.loop('steam', { pos: c.at(0, 1, 2), scale: 0.6 });
        k.loose(g, { what: ['soda', 'chips'], n: 3, pos: c.at(0, 1.2, 0), vel: [0, 2, -3], jit: 1, ignore: 'thing:car' });
        for (const a of guests) { a.turn(c); a.emote('shocked'); a.play('gasp'); }
        crowd.react(['hands_head', 'idle', 'arms_crossed'], c.pos);
        k.alight(g, c); g.sound('car_door');
        k.put(g, { phil: [0.4, 0, -0.4, -2.8], doug: [-0.8, 0, 0.6, -2.9], stu: [3.6, 0, 0.8, 2.8], alan: [2.6, 0, -0.6, 2.9] });
        await k.wait(g, 0.8); await k.talk(g, 'arrive', { with: guests[0] });
      });
      k.lead(g, f.doug, { snap: true }); g.music('wedding', { energy: 0.4 });
      k.roam(g, { yaw: 1.9, dist: 5.5, up: 0.5, fov: 46, lead: 0.4, maxLead: 2 });
      g.photo('joyride', [-9, 0, -2]);
      await g.reach('steps', { text: 'Get to your wedding', r: 1.8 });
      await g.fadeOut(0.5);
    } },
  ],
};
