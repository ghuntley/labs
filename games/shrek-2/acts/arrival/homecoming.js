import lines from './lines/homecoming.js';
import { chapter, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, coinPath, ids, N, S, E, W, lerp, mix } from './lib/kit.js';
import { herd, crank, strike, choose3 } from './lib/games.js';

const CAM = { dist: 3.6, fov: 60 };
const trio = (g, s = [-1, 0, 1.5, E], f = [-1.6, 0, 0, E], d = [1, 0, 0.8, W]) => [g.hero('shrek', s, { cam: CAM }), npc(g, 'fiona', f), npc(g, 'donkey', d)];
const wide = { pos: [4.5, 2.8, 4.2], look: [-0.5, 1.2, 0], fov: 55 };

export default chapter({ id: 'homecoming', lines, stages: ['swamp', 'swamp-house'], cast: ['shrek', 'fiona:white', 'donkey'], moves: ['carry_person', 'carried', 'dip_kiss'],
  scenes: [
    { id: 'home', title: 'Home Sweet Swamp', film: [290, 305], stage: 'swamp', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'far', { kit: 'walk' }), fi = npc(g, 'fiona:white', at(g, 'far', 1.6, 0.5)); g.music('home'); g.light('golden');
      await g.cinema(async () => {
        g.cam.shot({ pos: [-6, 5, 44], look: [0, 4, -10], fov: 45, dur: 4, to: { pos: [-3, 3, 40] } });
        await say(g, 'home.1');
      });
      fi.follow(sh, { gap: 1.8, side: 1.3 });
      coinPath(g, ['far', 'start', [2, 0, 15]], 5, { kind: 'onion' });
      await g.reach([2.5, 0, 16.5], { text: 'Walk home with Fiona', r: 2.5 });
      await g.cinema(async () => {
        fi.place([1.8, 0, 17, 2.4]); sh.place([0.6, 0, 16.4, 2]);
        g.cam.shot({ pos: [2.2, 2, 19.5], look: [4, 1.5, 15], fov: 45 });
        await say(g, 'home.2');
        face(sh, fi); g.cam.frame(sh, 'two', { from: fi, side: -1 });
        await say(g, 'home.3');
      });
      await g.use(fi, 'Sweep her off her feet', { text: 'Pick Fiona up' });
      sh.play('lift', { dur: 0.5 }); await g.wait(0.3);
      fi.ride(sh, 'carry', { pose: 'carried' }); sh.play('carry_person', { loop: true, upper: true }); g.sound('cloth');
      g.coinLine([1, 0, 12], [0, 0, -4], 8, { kind: 'onion' });
      await g.use([0, 0, -6], 'Open the door', { text: 'Carry Fiona over the threshold' });
      await door(g, 'door'); await g.fadeOut(0.4);
    } },

    { id: 'inside', title: 'The House-Sitter', film: [305, 329], stage: 'swamp-house', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'door', { cam: CAM }), fi = npc(g, 'fiona:white', 'door'), d = npc(g, 'donkey', 'armchair', { pose: 'sit', mode: 'fixed' });
      fi.ride(sh, 'carry', { pose: 'carried' }); sh.play('carry_person', { loop: true, upper: true }); opened(g, 'door');
      await g.cinema(async () => {
        g.music('lonely', { level: 0.3 });
        g.cam.shot({ pos: [0.8, 2, 4.6], look: [-1.8, 1.2, -2.6], fov: 45, dur: 5, to: { pos: [0.2, 1.8, 1.5] } });
        await say(g, 'sing.1');
        g.music('none', { fade: 0.2 });
        await line(g, 'inside.1', 'close', { from: d });
        g.music('comedy'); d.mode = 'ground'; d.idle('idle'); g.sound('boing');
        await g.arc(d, [-0.8, 0, -1], 0.5, { height: 0.8, land: true });
        g.cam.shot(wide);
        sh.stopMove(); fi.dismount([-1.3, 0, 3]); fi.turn(d, true); sh.turn(d, true);
        d.run([0, 0, 1.6]); await say(g, 'inside.2'); d.place([0.2, 0, 1.8]); d.turn(fi, true);
        await g.talk(['inside.3', 'inside.4', 'inside.5'], { shots: ['medium', 'ots', 'two'] });
      });
    } },

    { id: 'chores', title: 'Inspection', film: [329, 342], stage: 'swamp-house', variant: 'day', async run(g) {
      const [sh, fi, d] = trio(g); fi.wear('white'); shut(g, 'door'); g.music('comedy', { level: 0.4 });
      prop(g, 'mail', 'mail', [5.5, 0.6, 3], { size: [0.6, 0.4, 0.6] });
      const plant = prop(g, 'plant', 'plant', [2.6, 0.7, -4.4], { size: [0.5, 0.6, 0.5], data: { dead: 1 } });
      d.follow(sh, { gap: 2 });
      secret(g, 'barrel', 'Check the wash bucket', 'Used toothbrush', 'secret.1');
      secret(g, 'shelves', 'Browse the shelf', 'Alphabetised earwax', 'secret.2');
      g.coins([[-2, 0, -0.5], [3.5, 0, -2.2], [-2.5, 0, 3.8], [1.5, 0, 3.5]], { kind: 'onion' });
      const inspect = async (where, cam, fn) => { d.follow(null); d.place(where); await g.cinema(async () => { sh.turn(d); g.cam.shot(cam); await fn(); }); d.follow(sh, { gap: 2 }); };
      await g.gather({
        mail: { at: 'mail', label: 'Check the post', run: () => inspect([3.6, 0, 2.2, 1.2], { pos: [3.4, 1.8, 4.4], look: [5.4, 0.8, 3], fov: 45 }, async () => {
          g.fx('paper_burst', { pos: [5.5, 1, 3] }); await say(g, 'mail.1'); await line(g, 'mail.2', 'close', { from: sh }); }) },
        plants: { at: 'plants', label: 'Check the ferns', run: () => inspect([1.4, 0, -2.6, 2], { pos: [1.5, 1.8, -2.2], look: [2.6, 1, -4.4], fov: 40 }, async () => {
          await say(g, 'plants.1'); plant.to({ rot: [0, 0, 0.5] }, 0.6, 'in'); g.fx('leaves', { pos: [2.6, 1.1, -4.4], color: '#8a6a30' }); await line(g, 'plants.2', 'close', { from: sh }); }) },
        fish: { at: 'fishbowl', label: 'Look in the fishbowl', r: 1.6, run: () => inspect([1.6, 0, 0.4, 1.6], { pos: [4.1, 1.25, 0.9], look: [3.2, 1.1, 0.8], fov: 40 }, async () => {
          await say(g, 'fish.1'); await line(g, 'fish.2', 'close', { from: d });
          g.cam.shot({ pos: [2.5, 1.3, 1.1], look: [3.2, 1.1, 0.8], fov: 35 }); g.prop('fishbowl').set({ state: 1 });
          await say(g, 'fish.3'); await say(g, 'fish.4'); }) },
      }, { text: "Inspect Donkey's housekeeping", counter: 'Inspected' });
    } },

    { id: 'nudge', title: 'Take the Hint', film: [342, 384], stage: 'swamp-house', variant: 'day', async run(g) {
      const [sh, fi, d] = trio(g, [0.8, 0, 3.4, N], [-1.8, 0, 0.5, E], [0, 0, 0.5, S]); fi.wear('white'); g.music('comedy');
      await g.use('door', 'Hold the door open', { text: 'Show Donkey the door' });
      await door(g, 'door'); sh.place([1.3, 0, 3.8, W]);
      await g.cinema(async () => { g.cam.shot({ pos: [-3, 2.4, -1.5], look: [0, 1.2, 3.5], fov: 50 }); await say(g, 'door.1'); });
      sh.place([-0.5, 0, -2, S]); g.cam.follow({ snap: true });
      await herd(g, d, [0, 0, 3.6], { text: 'Nudge Donkey toward the door', gauge: 'Out you go', r: 1.3 });
      await g.cinema(async () => {
        g.cam.shot(wide); d.run([-0.5, 0, -2]); await say(g, 'door.2');
        await cut(g, () => { d.place([0, 0, -2, 0.6]); fi.place([1.2, 0, -1, -2.2]); sh.place([-1.6, 0, -0.6, 2.3]); shut(g, 'door'); }, 0.25);
        g.music('sorrow', { level: 0.3 });
        await g.talk(['dragon.1', 'dragon.2'], { shots: ['ots', 'close'] });
        g.music('comedy'); await line(g, 'dragon.3', 'medium', { from: fi });
        fi.idle('kneel'); await line(g, 'dragon.4', 'ots', { from: d }); fi.idle('idle');
        await line(g, 'hint.1', 'medium', { from: d });
      });
      sh.place([-1.4, 0, -0.8, 2.3]); d.place([0, 0, -2]); d.turn(sh, true);
      g.cam.shot({ pos: [0.8, 2.0, 1.8], look: [-0.7, 1.4, -1.4], fov: 48, blend: 0.4 });
      for (const [id, label] of [['hint.2', 'Hint harder'], ['hint.3', 'Even harder']]) {
        await g.timing({ action: 'act', label, window: 2.5 }); sh.play('point'); await say(g, id);
      }
      await g.cinema(async () => {
        sh.stopMove(); await line(g, 'hint.4', 'medium', { from: sh, side: -1 });
        await line(g, 'hint.5', 'low', { from: d }); await line(g, 'hint.6', 'high', { from: sh });
      });
      g.cam.frame(sh, 'medium', { from: d });
      await crank(g, { dur: 1.5, text: 'Spell it out: tap {act}', label: 'Spell it out', gauge: 'Bluntness', color: '#e8604a' });
      await g.cinema(() => line(g, 'hint.7', 'close', { from: d, push: 0.15 }));
    } },

    { id: 'leave', title: 'Alone at Last', film: [384, 417], stage: 'swamp-house', variant: 'day', async run(g) {
      const [sh, fi, d] = trio(g, [-1.4, 0, -0.8, 2.3], [1.2, 0, -1, -2.2], [0, 0, -2, -0.8]); fi.wear('white'); g.music('lonely', { level: 0.4 });
      await g.cinema(async () => {
        d.emote('sad'); await line(g, 'leave.1', 'close', { from: sh });
        g.cam.shot({ pos: [-3.5, 2.2, -2], look: [0, 1, 4], fov: 50 });
        d.go([0, 0, 4.4], { speed: 2.4 }); say(g, 'leave.2', { wait: false });
        await g.until(() => !d.trip && !g.line, 8); await door(g, 'door', 1, 0.4); await d.go('outside', { speed: 2.5 }); d.show(false); await door(g, 'door', 0, 0.4);
        g.music('romance'); sh.place([-0.6, 0, 1, E]); fi.place([0.7, 0, 1, W]);
        await line(g, 'alone.1', 'two', { from: fi });
      });
      await g.use(fi, 'Dip Fiona for a kiss', { text: 'Pick up where you left off' });
      await g.cinema(async () => {
        sh.place([-0.5, 0, 1, E]); fi.place([0.5, 0, 1, W]);
        g.cam.shot({ pos: [0, 1.8, -2.5], look: [0, 1.5, 1], fov: 45 });
        sh.play('dip_kiss'); fi.play('dip_kiss'); await g.wait(1.4);
        d.place([1.8, 0, 2.2, -2]); d.show(true); opened(g, 'door');
        g.music('none', { fade: 0.1 }); g.sound('sting_comic');
        g.cam.shot({ pos: [-2.5, 2.3, -2.5], look: [0.8, 1.2, 1.5], fov: 50 });
        fi.play('knockdown'); g.sound('body_fall'); g.shake(0.3);
        await say(g, 'back.1'); await line(g, 'back.2', 'medium', { angle: 0.2 });
        await line(g, 'back.3', 'close', { angle: 0.3, zoom: 1.3 });
        g.sound('fanfare', { vol: 0.5 }); await g.wait(1.2); await g.fadeOut(0.4);
      });
    } },
  ] });
