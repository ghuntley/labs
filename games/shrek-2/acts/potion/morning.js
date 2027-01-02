// Chapter 14: Where Is Shrek?
import lines from './lines/morning.js';
import { npc, chapter, cam, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, gatherAt, settle, hop, bonk, cheer, shotOn, twoShot, extras, note, coinPath, coinRing, patrol, crowd, offset, yawTo, mix, flatDist, clamp } from './lib/kit.js';
import { room, inBed, outOfBed } from './lib/room.js';
import { eyes } from './lib/director.js';
import { pursue, wiggle, route } from './lib/games.js';

function staff(g) {
  const chef = g.spawn('chef', 'chef', 'chef', { pose: 'work' });
  const lamp = g.spawn('lamplighter', 'servant', 'lanterns', { pose: 'work', held: { hand_r: 'lantern' } });
  patrol(g, g.spawn('s1', 'servant', [-6, 0, -6], { held: { hand_r: 'tray' } }), [[-6, 0, -6], [-8, 0, 12], [-6, 0, 22], [-8, 0, 10]]);
  patrol(g, g.spawn('s2', 'servant', [7, 0, 14], { held: { hand_r: 'flower' } }), [[7, 0, 14], [8, 0, 0], [6, 0, -14], [8, 0, 2]], { speed: 1.6 });
  g.spawn('s3', 'servant', [-11, 0, 8], { pose: 'work', yaw: N }); g.spawn('s4', 'townsman:musician', [13.5, 0, -14], { pose: 'play_trumpet', held: { hand_r: 'trumpet' }, yaw: -0.6 });
  return extras(g, [
    [lamp, 'Ask about the lanterns', async g => { lamp.turn(g.player); await g.say('xtra.1', { actor: lamp }); }],
    [chef, 'Sniff the cake', async g => { chef.turn(g.player); await g.say('xtra.2', { move: 'gasp' }); }],
    ['nook', 'Your old hiding place', 'xtra.3', 'Tutor-proof hideout'],
  ]);
}

export default chapter({
  id: 'morning', lines, stages: ['fiona-room', 'pot-garden'], cast: ['fiona', 'puppy', 'lillian', 'harold', 'cedric', 'servant', 'chef', 'townsman:musician'],
  scenes: [
    { id: 'wake', title: 'Rude Awakening', film: [2292, 2313], stage: 'fiona-room', variant: 'morning', async run(g) {
      const R = room(g);
      const fiona = inBed(g.hero('fiona', R.bed_l, { control: 'none', cam: { dist: 3.4 } }), R.bed_l); fiona.emote('sleep');
      const pup = g.spawn('puppy', [...offset(fiona.pos, fiona.yaw, R.bedSide * 0.6, 0, -0.75), fiona.yaw + R.bedSide * 1.6], { mode: 'fixed' });
      g.music('home', { level: 0.3 });
      g.thing('diary')?.show(false);
      const dAt = clear(g, R.between(R.center, R.door, 0.5, 0.8), 0.3, 0);
      const diary = prop(g, 'dropped', 'diary', dAt, { size: [0.25, 0.06, 0.3] });
      await g.cinema(async () => {
        const hd = mix(eyes(fiona), up(pup.pos, 0.2), 0.3); cam(g, { pos: offset(hd, R.bed_l[3], -R.bedSide * 0.2, 1.5, 1.6), look: hd, fov: 42, dur: 3, to: { pos: offset(hd, R.bed_l[3], -R.bedSide * 0.2, 1.3, 1.3) } });
        g.sound('bark', { vol: 0.4, rate: 1.3 }); await g.say('wake.1');
      }, { keepCamera: true });
      await wiggle(g, { text: 'Wake up! Wiggle {move}', label: 'Stir', bar: 'Awake', gain: 1.6, onShake: n => { if (g.rand.chance(0.3)) g.sound('bark', { vol: 0.4, rate: 1.4 }); } });
      await g.cinema(async () => {
        fiona.emote('surprise'); g.sound('bark', { vol: 0.5, rate: 1.3 });
        outOfBed(fiona, clear(g, rel(g, R.bed, 0, -0.6), 0.4, 0)); fiona.turn(R.bed[3] + R.bedSide * 1.9, true); fiona.play('stretch');
        pup.mode = 'ground'; pup.place(clear(g, fiona.at(-0.9 * R.bedSide, 0, 0.5), 0.2, 0)); pup.turn(fiona, true);
        cam(g, { pos: fiona.at(0.6 * R.bedSide, 1.7, 3.6), look: fiona.at(-0.6 * R.bedSide, 1.2, 0), fov: 48 });
        await g.say('wake.2', { move: 'look_around' });
      });
      g.setControl('free'); pup.follow(fiona, { gap: 1.5 });
      g.coins([R.between(R.bed, R.balcony_in, 0.5), R.between(R.balcony_in, R.center, 0.5, 1)]);
      await g.reach(clear(g, R.balcony, 0.4, 0), { text: 'Look for Shrek', r: 1.5 });
      fiona.play('look_around'); await g.say('wake.3');
      const glint = g.emit('sparkles', { pos: up(dAt, 0.3), size: 0.4 });
      await g.use(dAt, 'Pick up the diary', { text: 'Something is lying on the floor', r: 1.8 }); glint.stop();
      await g.cinema(async () => {
        fiona.place([...offset(dAt, 0.6, 0, 0, -0.9), 0.6]); pup.place(offset(dAt, 0.6, 1.2, 0, -1));
        cam(g, { pos: offset(dAt, 0.6, 0.5, 0.6, 1.0), look: up(dAt, 0.05), fov: 35 });
        await g.wait(0.8); g.cam.frame(fiona, 'full', { angle: 0.8 }); fiona.play('pickup'); await g.wait(0.6); diary.remove(); fiona.hold('diary'); g.music('sorrow', { level: 0.4 });
        g.cam.frame(fiona, 'close', { dur: 3 }); await g.say('wake.4');
      });
      await g.reach(clear(g, R.door, 0.4, 0), { text: 'Go and find your parents', r: 1.6 });
      g.sound('door_open'); await g.fadeOut(0.5);
    } },

    { id: 'carpets', title: 'Crimson or Scarlet', film: [2313, 2345], stage: 'pot-garden', async run(g) {
      const fiona = g.hero('fiona', 'start', { control: 'none' });
      const lil = npc(g, 'lillian', 'queen'), hal = npc(g, 'harold', 'king', { pose: 'idle_nervous' });
      const s1 = g.spawn('c1', 'servant', 'servant1', { pose: 'carry' }), s2 = g.spawn('c2', 'servant', 'servant2', { pose: 'carry' });
      prop(g, 'rug1', 'rugroll', s1.at(0, 1.0, 0.45).concat(s1.yaw), { size: [1.2, 0.25, 0.25], data: { color: '#b0102a' } });
      prop(g, 'rug2', 'rugroll', s2.at(0, 1.0, 0.45).concat(s2.yaw), { size: [1.2, 0.25, 0.25], data: { color: '#e8402a' } });
      const off = staff(g); g.music('kingdom', { level: 0.4 });
      await g.cinema(async () => {
        cam(g, { pos: [0, 1.8, -4.5], look: [0, 1.4, -12], fov: 52, dur: 5, to: { pos: [0, 1.7, -5.6] } });
        await g.say('carpets.1', { move: 'present' });
        await g.talk(L('carpets', 2, 4));
      });
      g.setControl('free');
      coinPath(g, [[0, 2.4, -25], [0, 0, -18.5]], 5);
      await g.reach([0, 0, -18], { text: 'Go down to your parents', r: 2.5 });
      await g.cinema(async () => {
        fiona.place([0, 0, -17.5, S]); faceAll([lil, hal], fiona);
        cam(g, { pos: [0.4, 1.9, -9.5], look: [0, 1.7, -17], fov: 40 });
        await g.say('carpets.5', { move: 'wave' });
        await g.talk(['carpets.6'], { shots: ['medium'] });
        g.cam.frame(hal, 'close', { from: fiona }); hal.emote('fear'); await g.say('carpets.7', { move: 'point' });
        cam(g, { pos: [3, 2.5, -8], look: [-6, 1.2, -12], fov: 50 });
        hal.idle('idle'); hal.run([[-8, 0, -16], [-14, 0, -15]]); g.sound('slide_whistle'); g.music('comedy', { level: 0.5 });
        await fiona.walk([0.6, 0, -13.2]); face(fiona, lil);
        await g.talk(['carpets.8', 'carpets.9'], { shots: ['two', 'ots'] });
      });
      off();
    } },

    { id: 'pursuit', title: 'The Evasive King', film: [2345, 2383], stage: 'pot-garden', async run(g) {
      const fiona = g.hero('fiona', [-2, 0, -14, W], { kit: 'run' });
      const hal = npc(g, 'harold', 'stop1'), ced = npc(g, 'cedric', 'cedric', { held: { hand_r: 'tray' } });
      const off = staff(g); g.music('comedy', { level: 0.6 });
      coinPath(g, [[-3, 0, -14], [-14, 0, -12]], 6);
      await g.reach([-13.5, 0, -12], { text: 'Catch up with your father', r: 3 });
      await g.cinema(async () => {
        twoShot(g, ced, hal, { side: 1 });
        await g.say('pursuit.1'); await g.say('pursuit.2', { move: 'take' });
        hal.play('eat'); g.sound('munch'); await g.wait(1);
        await g.talk(['pursuit.3', 'pursuit.4'], { shots: ['close', 'ots'] });
        hal.emote('disgust'); g.cam.frame(hal, 'close', { from: ced }); await g.wait(0.5); await g.say('pursuit.5'); hal.emote('neutral');
        ced.walk([-22, 0, -20]);
      });
      const B = banter(g);
      const legs = [
        { path: [[-19, 0, -6], [-19, 0, 2], 'stop2'], say: ['pursuit.6', 'pursuit.7'] },
        { path: [[-14, 0, 20], [-5, 0, 23], 'stop3'], say: ['pursuit.8', 'pursuit.9'] },
        { path: [[13, 0, 21], [15, 0, 14], 'stop4'], say: ['pursuit.10'] },
        { path: [[13, 0, 2], [14, 0, -6], 'stop5'], say: ['pursuit.11'] },
      ];
      g.hint('Hold {sprint} to run him down.', 4);
      for (let i = 0; i < legs.length; i++) {
        g.counter('Excuses', i, legs.length);
        coinPath(g, [hal.pos, ...legs[i].path], 3);
        B.add(legs[i].say[0]); if (legs[i].say[1]) B.add(legs[i].say[1]);
        await pursue(g, hal, legs[i].path, { text: 'Chase down your father', speed: 5.4 + i * 0.3 });
        await B.flush(6);
        // Corner him.
        hal.turn(fiona, true); fiona.turn(hal, true);
        await g.timing({ action: 'act', label: ['Grab his sleeve', 'Block his way', 'Cut him off', 'Corner him!'][i], window: 1.8, retry: i === 3 });
        if (i < 3) { fiona.play('grab'); hal.play('dodge_l'); g.sound('whoosh'); g.fx('dust', { pos: hal.pos }); await g.wait(0.4); }
        else { fiona.play('grab'); hal.play('startle'); cheer(g, 200, 'Got him!'); }
      }
      g.counter(null); off();
      await g.wait(0.5);
    } },

    { id: 'standoff', title: 'Father and Daughter', film: [2383, 2400], stage: 'pot-garden', async run(g) {
      const fiona = g.hero('fiona', 'final_f', { control: 'none' }), hal = npc(g, 'harold', 'final');
      g.music('argument', { level: 0.4 });
      await g.cinema(async () => {
        await g.talk(['standoff.1', 'standoff.2'], { shots: ['ots', 'ots'] });
        g.music('sorrow', { level: 0.4 }); g.cam.frame(fiona, 'close', { from: hal });
        g.memo.potPlea = await g.choose([{ line: 'standoff.3', value: 'love' }, { line: 'xopt.1', value: 'self' }, { line: 'xopt.2', value: 'chance' }], { prompt: 'What do you tell him?' });
        await g.talk(['standoff.4'], { shots: ['ots'] });
        g.cam.frame(fiona, 'close', { from: hal, dur: 3, push: 0.12 }); await g.wait(0.5); await g.say('standoff.5');
        cam(g, { pos: [2.5, 1.8, -1], look: [5.5, 1.4, -4.5], fov: 45 });
        fiona.walk([-2, 0, -17]); hal.emote('sad'); hal.turn(fiona); await g.wait(1.2); hal.turn(null); hal.play('sigh'); await g.wait(1.2);
        await g.fadeOut(1);
      });
    } },
  ],
});
