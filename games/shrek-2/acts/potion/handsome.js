// Chapter 18: The New Shrek.
import lines from './lines/handsome.js';
import { chapter, cam, cover, L, N, S, E, W, up, faceAll, prop, banter, hop, cheer, extras, note, coinPath, take, attach, offset, clamp } from './lib/kit.js';
import { eyes } from './lib/director.js';
import { sweet, steady, roam, route, wiggle } from './lib/games.js';
import { roadX } from './stages/forest.js';
import * as U from './lib/ui.js';

const CAM = { dist: 3.6 };
function girls(g, around) {
  const list = [['maiden', 'maiden:jill', 'Jill'], ['m2', 'maiden:maiden', 'Molly'], ['m3', 'maiden:maiden2', 'Bess']];
  return list.map(([id, ref, name], i) => {
    const a = [0, 0.5, -0.5][i], r = [2.0, 2.5, 2.2][i], p = around ? [around[0] + Math.sin(a) * r, 0, around[2] + Math.cos(a) * r] : g.mark('m' + (i + 1));
    const m = g.spawn(id, ref, p, { name, face: 'love' }); if (around) m.turn(around, true); return m;
  });
}
const road = (dx, z, yaw = N) => [roadX(z) + dx, 0, z, yaw];
function roadside(g) {
  prop(g, 'wall', 'ruinwall', road(-5, -20, E), { size: [6, 1.2, 0.8], solid: true, surface: 'stone' });
  prop(g, 'arch', 'ruinarch', road(-9, -27, 0.9), { size: [4, 5, 1] });
}
function coachAt(g, at) {
  const c = prop(g, 'coach', 'coach', at, { size: [2.2, 2.8, 4.5] });
  const h1 = g.spawn('h1', 'horse:brown', c.at(0.6, 0, 4)), h2 = g.spawn('h2', 'horse:black', c.at(-0.6, 0, 4));
  const drv = g.spawn('driver', 'dwarf:driver', c.pos); drv.ride(c, [0, 1.7, 1.9], { pose: 'sit_drive' });
  attach(g, h1, c, 0.6, 0, 4.2); attach(g, h2, c, -0.6, 0, 4.2);
  return c;
}

export default chapter({
  id: 'handsome', lines, stages: ['pot-barn', 'forest'], cast: ['shrek:human_baggy', 'shrek:human_wig', 'shrek:human', 'donkey:stallion', 'puss', 'maiden:jill', 'maiden:maiden', 'maiden:maiden2', 'lord', 'lord:undies', 'heir', 'heir:undies', 'dwarf:driver', 'horse:brown', 'horse:black'],
  scenes: [
    { id: 'wake', title: 'Good Morning, Handsome', film: [3181, 3232], stage: 'pot-barn', variant: 'morning', async run(g) {
      const bed = [-0.5, 0, 0, S];
      const shrek = g.hero('shrek:human_baggy', bed, { control: 'none', pose: 'sleep', cam: CAM });
      const [jill, m2, m3] = girls(g, [bed[0], 0, bed[2] - 0.8]);
      const puss = g.spawn('puss', m2.pos); puss.ride(m2, 'carry', { pose: 'carried' });
      g.music('none'); g.post.fade = 1;
      const pov = () => cam(g, { pos: [bed[0], 0.5, bed[2] - 1.1], look: [bed[0], 1.25, bed[2] + 1.3], fov: g.aspect < 1 ? 70 : 62, roll: 0.12 });
      for (const m of [jill, m2, m3]) m.lookAt([bed[0], 0.3, bed[2] - 0.8]);
      await g.cinema(async () => {
        pov(); shrek.show(false); await g.say('wake.1', { vo: true });
        g.grade({ blur: 0.8 }); await g.fadeIn(1.5); g.grade({ blur: 0 }); g.music('comedy', { level: 0.3 });
        await g.say('wake.2'); await g.say('wake.3'); g.sound('purr');
      }, { keepCamera: true });
      await wiggle(g, { text: 'Come round. Wiggle {move}', label: 'Stir', bar: 'Consciousness', gain: 1.8 });
      const pail = prop(g, 'pail', 'pail', [0.3, 0, 0.75], { size: [0.4, 0.4, 0.4] });
      await g.cinema(async () => {
        shrek.show(); shrek.idle('sit_floor'); jill.place([0.8, 0, -0.1, -0.9]); m2.place([-1.9, 0, -0.1, 0.9]); m3.place([-1.2, 0, -1.4]); m3.turn(shrek, true);
        for (const m of [jill, m2, m3]) m.lookAt(shrek);
        cam(g, { pos: [-0.3, 1.5, 3.6], look: [-0.5, 0.95, 0], fov: 48 });
        await g.say('wake.4'); jill.play('give'); await g.say('wake.5');
      }, { keepCamera: true });
      await g.use(null, 'Take the pail');
      await g.cinema(async () => {
        pail.set({ pos: shrek.at(0, 0, 0.95) }); pail.data.mirror = 1; pail.set({ state: 1 });
        cam(g, { pos: up(pail.pos, 1.25).map((v, i) => v + (i === 2 ? 0.05 : 0)), look: up(pail.pos, 0.3), fov: 40, dur: 2.5, to: { pos: up(pail.pos, 1.0).map((v, i) => v + (i === 2 ? 0.04 : 0)) } });
        g.fx('ripple', { pos: up(pail.pos, 0.35), scale: 0.3 }); await g.wait(1.5); g.sound('sting_comic');
        shrek.idle('idle'); shrek.place([-0.3, 0, -0.5, S]); shrek.play('startle'); pail.set({ pos: [0.9, 0, 0.9], state: 0 });
        g.music('wonder', { level: 0.5 });
        g.cam.frame(shrek, 'medium'); await g.say('mirror.1', { move: 'look_hands' });
      }, { keepCamera: true });
      // Admire the new features.
      const feats = [['Feel your nose', 'mirror.2', 'look_hands', 'close'], ['Tousle that hair', null, 'hair_flip', 'close'], ['Strike a pose', 'mirror.3', 'flex', 'full']];
      for (const [label, line, mv, fr] of feats) {
        g.cam.frame(shrek, fr, { angle: 0.3 });
        await g.use(null, label); shrek.play(mv); g.sound('sparkle', { vol: 0.5 }); g.fx('sparkle', { pos: shrek.eye, scale: 0.5 }); g.score(25);
        if (line) await g.say(line); else await g.wait(1.2);
      }
      await g.cinema(async () => {
        jill.place([1.4, 0, 0.1]); m2.place([-1.8, 0, -0.2]); m3.place([-0.9, 0, -2.0]); faceAll([jill, m2, m3], shrek);
        await g.talk(L('mirror', 4, 7), { shots: ['close', 'medium', 'close', 'close'] });
        shrek.turn(S, true); jill.place([0.9, 0, -0.6, -0.8]); m2.place([-1.5, 0, -0.6, 0.8]); m3.place([0.3, 0, -1.9, S]);
        cam(g, { pos: [-0.3, 1.65, 2.6], look: [-0.3, 1.4, -0.6], fov: 46, on: [shrek, jill, m2] });
        m2.play('reach'); await g.say('mirror.8'); jill.play('shove'); await g.say('mirror.9'); await g.say('mirror.10', { move: 'look_around' });
      });
    } },

    { id: 'stallion', title: 'Mane Attraction', film: [3232, 3251], stage: 'pot-barn', variant: 'morning', async run(g) {
      const shrek = g.hero('shrek:human_baggy', [0, 0, 2, S], { control: 'none', cam: CAM });
      const [jill, m2, m3] = girls(g); [[jill, 1.2, 1.2], [m2, -1.2, 1.3], [m3, 0.3, 0.6]].forEach(([m, x, z]) => m.place([x, 0, z, S]));
      const donkey = g.spawn('donkey', 'donkey:stallion', [0.2, 0, 12, -2.2]);
      g.music('heroic', { level: 0.5 });
      const frameDoor = () => cam(g, { pos: [0, 1.7, 5.4], look: [0, 1.5, 12], fov: 40 });
      await g.cinema(async () => {
        frameDoor(); g.sound('whinny'); await g.say('stallion.1');
        cam(g, { pos: [0.4, 1.75, 5.0], look: up(eyes(shrek), -0.25), fov: 40, on: shrek }); await g.say('stallion.2', { move: 'gasp' });
        cam(g, { pos: [0, 1.7, 5.0], look: [0, 1.7, 12], fov: 46 }); donkey.play('rear'); g.sound('whinny'); await g.say('stallion.3'); donkey.turn(E, true);
      });
      take(g, donkey, { kit: 'rider', speed: 0.8, cam: { dist: 6, blend: 0.6 } }); g.banner('Play as Donkey', 'Show off those legs', 2.2);
      g.music('triumph', { level: 0.6 });
      const B = banter(g); B.add(1, 'stallion.4');
      const loop = ['y1', 'y2', 'y3', 'y4'];
      coinPath(g, ['threshold', ...loop, 'yard'], 5);
      await route(g, loop, 'Prance around the farmyard', { r: 3.5, count: 'Laps', each: i => { g.fx('dust', { pos: donkey.pos }); if (i === 1) g.sound('whinny'); } });
      await g.reach('yard', { text: 'Finish in the middle of the yard', r: 3 });
      donkey.place([0, 0, 20, 0.9]); cam(g, { pos: [2.5, 1.9, 27.5], look: [0.3, 0.5, 20], fov: 50, blend: 0.5 });
      await g.challenge('rhythm', { beats: 8, bpm: 120, lanes: ['act', 'jump'], labels: { act: 'Prance', jump: 'Rear' }, text: 'Show-pony routine! Hit the beats', onBeat: (i, hit) => { if (hit) { donkey.play(i % 4 === 3 ? 'rear' : 'stomp', { dur: 0.6 }); g.sound('hoof'); g.fx('sparkle', { actor: donkey }); } } });
      g.sound('applause'); cheer(g, 150, 'Magnificent!');
      await g.cinema(async () => {
        cam(g, { pos: [2.6, 2.0, 11.5], look: donkey, fov: 45, track: true }); donkey.go([0, 0, 16, 0.5], { speed: 3 });
        await g.say('stallion.5'); await g.wait(0.5);
      });
    } },

    { id: 'fineprint', title: 'The Fine Print', film: [3251, 3320], stage: 'pot-barn', variant: 'morning', async run(g) {
      const shrek = g.hero('shrek:human_baggy', [0, 0, 3, S], { control: 'none', cam: CAM });
      const donkey = g.spawn('donkey', 'donkey:stallion', [0.4, 0, 11, N + 0.5]);
      const puss = g.spawn('puss', [-1.8, 0, 4.5, 0.8], { held: { hand_r: 'potion' } });
      const gs = girls(g); gs.forEach((m, i) => { m.place([-2 + i * 2, 0, -1.5, S]); });
      g.music('comedy', { level: 0.4 });
      const onP = () => g.cam.frame(puss, 'medium', { angle: 0.3, zoom: 1.15 });
      await g.cinema(async () => { shrek.turn(puss, true); onP(); await g.say('fineprint.1'); await g.say('fineprint.2'); }, { keepCamera: true });
      // Squint at the tiny print.
      // The bottle stands on the straw so its label can be read.
      const b = prop(g, 'bottle', 'potion', puss.at(0, 0, 0.6).concat(puss.yaw), { size: [0.25, 0.4, 0.25], data: { color: '#a0c8ff', glow: 0.3, label: 2 } }); puss.hold(null); puss.show(false);
      cam(g, { pos: b.at(0, 0.22, 1.3), look: up(b.pos, 0.12), fov: 35 });
      await steady(g, { text: 'Focus on the tiny print with {move}', bar: 'Focus', goal: 'Deciphered', dur: 3, update: (d, p) => { g.post.blur = clamp(Math.abs(d) * 1.5) * (1 - p * 0.5); b.rot[1] = b.yaw = puss.yaw + d; } });
      g.post.blur = 0; b.remove(); puss.show(); puss.hold('potion');
      await g.cinema(async () => {
        cam(g, { pos: [0.2, 1.7, 5.2], look: [0.3, 1.5, 11], fov: 40 }); donkey.play('stomp'); g.sound('hoof'); g.after(0.5, () => g.sound('hoof'));
        await g.say('fineprint.3'); await g.wait(0.6); await g.say('fineprint.4');
        onP(); g.music('tension', { level: 0.4 }); await g.say('fineprint.5');
        g.cam.frame(shrek, 'close'); g.sound('clock_chime', { vol: 0.5 }); await g.say('fineprint.6', { move: 'facepalm' });
      });
      // Swarmed by admirers.
      g.music('comedy', { level: 0.6 }); g.setControl('free'); g.abilities('walk');
      const off = extras(g, [['nook', 'Rummage under the loft', g => note(g, 'Lost property', 'One left boot, a very old turnip and a note: "Back in five minutes." It has been forty years.', 4), 'Back in five minutes']]);
      gs.forEach((m, i) => m.follow(shrek, { gap: 1.1 + i * 0.3, side: (i - 1) * 1.0, speed: 3.2 }));
      const B = banter(g); B.add('fineprint.7', 'fineprint.8');
      await roam(g, { kind: 'swarm', text: 'Escape your admirers! Get to the hay and make an announcement', target: [-2.5, 0, -3], state: { hearts: 0 },
        update(s, dt, g) { if ((s.hearts -= dt) <= 0) { s.hearts = 0.8; g.fx('hearts', { actor: g.rand.pick(gs), scale: 0.6 }); } return g.near([-2.5, 0, -3], 1.5); },
        bot: (s, i, g, t) => g.botWalk([-2.5, 0, -3], t), finish: () => shrek.place([-2.5, 0, -3]) });
      off(); await B.flush(3);
      await g.use(null, 'Make an announcement');
      await g.cinema(async () => {
        shrek.place([-1, 0, -1.5, S]); gs.forEach((m, i) => { m.leader = null; m.place([-2.2 + i * 1.2, 0, 1.4 + (i % 2) * 0.3]); m.turn(shrek, true); });
        g.cam.frame(shrek, 'medium', { angle: 0.25 }); await g.say('fineprint.9');
        gs.forEach(m => { m.emote('sad'); m.play('sigh'); }); g.sound('crowd_aww', { vol: 0.4 });
        cam(g, { pos: [-1, 1.7, -1.6], look: [-1, 1.35, 1.5], fov: 48 }); shrek.show(false); await g.wait(1.2); shrek.show();
        gs.forEach((m, i) => m.place([2.2 + (i % 2) * 0.8, 0, -2.6 + i * 1.1, W]));
        shrek.place([-0.6, 0, 2.6, 0.4]); puss.hold(null); puss.place([-1.8, 0, 4.2]); puss.turn(shrek, true); donkey.place([1.6, 0, 5.4]); donkey.turn(shrek, true);
        g.music('tender', { level: 0.4 });
        await g.talk(['fineprint.10'], { shots: ['high'] });
        await g.talk(L('fineprint', 11, 14), { shots: ['medium', 'close', 'close', 'close'] });
      }, { keepCamera: true });
      shrek.place([0, 0, 3.2, S]); puss.place([-1.3, 0, 3.8]); puss.turn(shrek, true); donkey.place([2.9, 0, 3.4]); donkey.turn(shrek, true);
      cam(g, { pos: [-0.6, 1.2, 7.4], look: [-0.2, 1.15, 3.3], fov: 42 });
      await g.use(null, 'Strike a heroic pose');
      await g.cinema(async () => {
        g.music('heroic', { level: 0.8 }); shrek.play('pose_hero'); await g.say('fineprint.15');
        g.music('none', { fade: 0.1 }); g.sound('record_scratch');
        cover(g, donkey, 'close', { from: shrek }); await g.say('fineprint.16');
        cam(g, { pos: [0, 0.8, 5.6], look: [0, 0.65, 3.2], fov: 40 }); g.sound('fanfare_fail'); await g.wait(1.5);
        shrek.stopMove(); await g.fadeOut(0.6);
      });
    } },

    { id: 'sting', title: 'Highway Robbery', film: [3320, 3350], stage: 'forest', variant: 'day', async run(g) {
      roadside(g);
      const shrek = g.hero('shrek:human_baggy', road(-6.2, -19.5, 1.9), { control: 'none', pose: 'crouch' });
      const donkey = g.spawn('donkey', 'donkey:stallion', road(-7.2, -22.6, 2.6)), puss = g.spawn('puss', road(-6.2, -18.3, 2.0));
      const coach = coachAt(g, road(0, 40));
      g.music('scheme', { level: 0.5 });
      await g.cinema(async () => {
        coach.drive([road(0, 25), road(0, 10)], 6);
        cam(g, { pos: up(road(1, -15), 1.5), look: up(road(0, 30), 2), fov: 25 }); await g.wait(2.5);
        shrek.lookAt(donkey); cam(g, { pos: up(road(-3.0, -19.6), 2.5), look: up(road(-6.6, -20.6), 1.3), fov: 50 }); await g.say('sting.1', { move: 'nod' }); shrek.lookAt(null);
      });
      take(g, donkey, { kit: 'walk', speed: 0.6, cam: { dist: 5.5, blend: 0.5 } }); g.banner('Play as Donkey', 'This is your big scene', 2);
      await g.reach(road(0, -24), { text: 'Get into the middle of the road', r: 2.5 });
      await g.use(null, 'Collapse dramatically');
      donkey.place(road(0, -24, E)); donkey.idle('writhe'); g.sound('body_fall'); g.fx('dust', { pos: donkey.pos });
      const lord = g.spawn('lord', road(0, 0), { visible: false });
      await g.cinema(async () => {
        coach.set({ pos: road(0, 0).slice(0, 3) });
        cam(g, { pos: up(road(4, -30), 1.5), look: up(road(0, -16), 1.3), fov: 45 });
        const stopAt = road(0, -12);
        const mv = coach.drive([stopAt], 2.5, { ease: 'out' }); await g.wait(0.8); await g.say('sting.2', { vo: true }); await mv; g.sound('carriage_stop'); g.sound('whinny');
        lord.place(road(1.6, -21.2)); lord.turn(donkey, true); lord.show(); lord.lookAt(up(donkey.pos, 0.4));
      }, { keepCamera: true });
      cam(g, { pos: up(road(3.4, -27.4), 2.1), look: up(road(0.9, -22.8), 0.7), fov: 46 });
      await sweet(g, { text: 'Overact! Press {act} in the zone', label: 'Swoon', bar: 'Melodrama', need: 3, sound: 'whinny', onHit: n => { g.fx('tears', { actor: donkey }); if (n === 1) g.say('sting.3', { wait: false }); lord.emote('sad'); }, onMiss: () => g.sound('bray', { vol: 0.5 }) });
      await g.until(() => !g.line, 4);
      await g.cinema(async () => {
        await g.talk(['sting.4'], { shots: ['low'] });
        donkey.idle('lie'); await g.wait(0.5); const hd = donkey.at(-0.55, 0.35, 1.1); cam(g, { pos: offset(hd, donkey.yaw + 0.6, 0, 0.9, 2.1), look: hd, fov: 42 }); donkey.emote('sly'); await g.say('sting.5'); lord.lookAt(null);
      }, { keepCamera: true });
      puss.place(road(-3, -25.5)); puss.turn(donkey, true); take(g, puss, { kit: 'walk', control: 'none' }); puss.hold('rapier');
      cam(g, { pos: up(road(1.5, -30), 2.2), look: up(road(-0.6, -23.8), 0.9), fov: 52 });
      await g.timing({ action: 'jump', label: 'Spring the trap!', window: 2.2, slow: 0.5 });
      await g.cinema(async () => {
        // Lands on the fallen stallion's flank.
        await hop(g, puss, donkey.at(0, 0.55, -0.2), { stay: true, move: 'flip' }); puss.turn(lord, true); g.sound('sword_draw'); g.music('swashbuckle', { level: 0.7 });
        g.cam.frame(puss, 'low', { from: lord }); await g.say('sting.6', { move: 'thrust' });
        g.cam.frame(lord, 'close', { from: puss }); lord.play('startle'); lord.emote('shock'); await g.wait(0.8);
        await g.fadeOut(0.4);
      });
    } },

    { id: 'fit', title: 'A Better Fit', film: [3350, 3383], stage: 'forest', variant: 'day', async run(g) {
      roadside(g);
      coachAt(g, road(0, -12));
      const shrek = g.hero('shrek:human_wig', road(0, -26, S), { control: 'none' });
      const donkey = g.spawn('donkey', 'donkey:stallion', road(3.0, -22.2)), puss = g.spawn('puss', road(-1.4, -23.6));
      const lord = g.spawn('lord', 'lord:undies', road(-3.4, -18.5), { pose: 'cower', face: 'sad' });
      faceAll([donkey, puss, lord], shrek); g.music('comedy', { level: 0.5 });
      await g.cinema(async () => {
        await g.talk(['fit.1', 'fit.2'], { shots: ['medium', 'medium'] });
        g.cam.frame(shrek, 'full', { angle: 0.1 }); shrek.play('twirl'); await g.wait(1.2);
      }, { keepCamera: true });
      await g.use(null, 'Take a bow in these breeches');
      await g.cinema(async () => {
        shrek.play('bow'); await g.wait(0.7); g.sound('cloth', { rate: 0.6 }); g.sound('boing'); g.shake(0.15);
        cam(g, { pos: up(road(0.4, -27.5), 1.6), look: up(road(0.8, -23), 1.1), fov: 62 }); shrek.show(false);
        donkey.play('laugh'); puss.play('laugh'); await g.wait(0.7); donkey.play('collapse'); await g.wait(0.6); g.sound('body_fall', { vol: 0.5 }); await g.wait(0.8); shrek.show();
        const heir = g.spawn('heir', road(-2.2, -13.5, W)); heir.turn(shrek, true);
        cam(g, { pos: heir.at(1.0, 1.7, 3.4), look: up(eyes(heir), -0.3), fov: 42, on: heir }); lord.place(road(3.2, -16)); await g.say('fit.3');
        g.cam.frame(shrek, 'close'); shrek.emote('sly'); await g.wait(0.8);
        await g.fadeOut(0.4);
        shrek.wear('human'); shrek.emote('neutral'); heir.wear('undies'); heir.place(road(-3.2, -18.5)); heir.idle('cower'); heir.turn(road(0, -30), true); lord.place(road(-2.2, -17)); lord.turn(road(0, -30), true);
        donkey.stopMove(); donkey.idle('idle'); donkey.place(road(0, -30, 2.3)); shrek.ride(donkey, 'saddle'); puss.place(road(2.2, -26, N));
        g.music('heroic', { level: 0.8 }); g.fadeIn(0.4);
        cam(g, { pos: up(road(5, -29.5), 1.4), look: up(donkey.pos, 1.9), fov: 48 });
        donkey.play('rear'); g.sound('whinny'); await g.say('fit.4', { move: 'wave' });
        cam(g, { pos: donkey.at(-2.3, 2.4, 1.2), look: donkey.at(0, 2.1, 0.3), fov: 38, on: shrek }); await g.say('fit.5', { move: 'wink' }); donkey.turn(N, true);
      });
      const B = banter(g); puss.follow(donkey, { gap: 3, speed: 11.5 }); B.add(1.5, 'fit.6');
      const path = [-40, -50, -60, -70, -82].map(z => road(0, z));
      coinPath(g, [road(0, -34), ...path], 3);
      shrek.idle('ride_gallop');
      await g.challenge('ride', { path, mount: donkey, speed: 11, text: 'Ride for Far Far Away!' });
      await B.flush(3); await g.fadeOut(0.6);
    } },
  ],
});
