import lines from './lines/homecoming.js';
import { chapter, cradle, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, coinPath, ids, N, S, E, W, lerp, mix, aim, fit } from './lib/kit.js';
import { herd, crank, strike, choose3 } from './lib/games.js';

const CAM = { dist: 3.6, fov: 60 };
const trio = (g, s = [-1, 0, 1.5, E], f = [-1.6, 0, 0, E], d = [1, 0, 0.8, W]) => [g.hero('shrek', s, { cam: CAM }), npc(g, 'fiona', f), npc(g, 'donkey', d)];
const wide = { pos: [4.5, 2.8, 4.2], look: [-0.5, 1.2, 0], fov: 55 };
const F = { from: { shrek: 'donkey', donkey: 'shrek', fiona: 'donkey' } };
// Angles for the standoff by the hearth.
const H = { shrek: [{ pos: [0.1, 1.9, -1.2], on: 'shrek', fov: 50 }, { pos: [-0.1, 1.3, -1.1], on: 'shrek', fov: 52 }],
  donkey: [{ pos: [-0.5, 1.6, -0.6], on: 'donkey', fov: 48 }, { pos: [-0.6, 2.1, -0.9], on: 'donkey', fov: 50 }] };

export default chapter({ id: 'homecoming', lines, stages: ['swamp', 'swamp-house'], cast: ['shrek', 'fiona:white', 'donkey'], moves: ['carry_person', 'carried', 'dip_kiss'],
  scenes: [
    { id: 'home', title: 'Home Sweet Swamp', film: [290, 305], stage: 'swamp', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'far', { kit: 'walk' }), fi = npc(g, 'fiona:white', at(g, 'far', 1.6, 0.5)); g.music('home'); g.light('golden');
      await g.cinema(async () => {
        g.cam.shot({ pos: [0, 4, 43], look: [1.5, 1.5, 0], fov: fit(g, 48, 8, 9), dur: 4, to: { pos: [0.5, 3.4, 41] } });
        await say(g, 'home.1');
      });
      fi.follow(sh, { gap: 1.8, side: 1.3 });
      coinPath(g, ['far', 'start', [2, 0, 15]], 5, { kind: 'onion' });
      await g.reach([2.5, 0, 16.5], { text: 'Walk home with Fiona', r: 2.5 });
      await g.cinema(async () => {
        fi.follow(null); fi.place([2.6, 0, 15.6, 1.2]); sh.place([1.5, 0, 16.3, 1.4]); fi.lookAt([4, 1.5, 15]);
        g.cam.shot({ pos: [3.6, 1.8, 19.8], look: [2.9, 1.5, 15.6], fov: fit(g, 45, 3.6, 4.1), dur: 3, ease: 'linear', to: { pos: [3.6, 1.75, 19.4] } });
        await say(g, 'home.2');
        fi.lookAt(sh); sh.lookAt(fi); face(sh, fi); aim(g, [sh, fi], [2.6, 1.9, 20], { fov: 42, dur: 4 });
        await say(g, 'home.3');
      });
      fi.lookAt(null); sh.lookAt(null);
      await g.use(fi, 'Sweep her off her feet', { text: 'Pick Fiona up' });
      sh.play('lift', { dur: 0.5 }); await g.wait(0.3);
      cradle(sh, fi); g.sound('cloth');
      g.coinLine([1, 0, 12], [0, 0, -4], 8, { kind: 'onion' });
      await g.use([0, 0, -6], 'Open the door', { text: 'Carry Fiona over the threshold' });
      await door(g, 'door'); await g.fadeOut(0.4);
    } },

    { id: 'inside', title: 'The House-Sitter', film: [305, 329], stage: 'swamp-house', variant: 'day', async run(g) {
      const sh = g.hero('shrek', 'door', { cam: CAM }), fi = npc(g, 'fiona:white', 'door'), d = npc(g, 'donkey', 'armchair', { pose: 'sit', mode: 'fixed', data: { seat: 0.52 } });
      cradle(sh, fi); opened(g, 'door');
      await g.cinema(async () => {
        g.music('lonely', { level: 0.3 });
        aim(g, d, [0.9, 2.0, 2.6], { fov: 42, dur: 5, to: [-0.2, 1.8, 0.6], drop: 0.22 });
        await say(g, 'sing.1');
        g.music('none', { fade: 0.2 });
        aim(g, [sh, fi], [0.9, 2.5, 1.2], { fov: 42, drop: 0.18 }); await say(g, 'inside.1');
        g.music('comedy'); delete d.data.seat; d.mode = 'ground'; d.idle('idle'); g.sound('boing');
        await g.arc(d, [-0.8, 0, -1], 0.5, { height: 0.8, land: true });
        g.cam.shot({ ...wide, fov: fit(g, 55, 5, 6.5) });
        sh.stopMove(); fi.dismount([-1.4, 0, 2.6]); sh.place([0.2, 0, 3.2]); fi.turn(d, true); sh.turn(d, true);
        d.run([-0.4, 0, 0.4]); await say(g, 'inside.2'); d.place([-0.4, 0, 0.4]); d.turn(fi, true); fi.turn(d, true); sh.turn(d, true);
        await converse(g, ['inside.3', 'inside.4', 'inside.5'], { donkey: [{ pos: [1.0, 1.6, 2.0], on: d, fov: 46 }, { pos: [2.6, 2.3, 1.6], on: [d, sh, fi], fov: 60 }], shrek: { pos: [-0.9, 2.0, 1.0], on: sh, fov: 40 } }, { from: { donkey: 'shrek', shrek: 'donkey' } });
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
      const inspect = async (me, where, fn) => {
        d.follow(null); d.place(where); sh.place(me); sh.turn(d, true); d.turn(sh, true); sh.lookAt(d); d.lookAt(sh);
        await g.cinema(fn); sh.lookAt(null); d.lookAt(null); d.follow(sh, { gap: 2 });
      };
      const bowl = (pos, fov = 35) => g.cam.shot({ pos, look: [3.2, 1.08, 0.8], fov, dur: 3, ease: 'linear', to: { pos: mix(pos, [3.2, 1.08, 0.8], 0.12) } });
      await g.gather({
        mail: { at: 'mail', label: 'Check the post', run: () => inspect([4.5, 0, 3.8], [3.0, 0, 2.3], async () => {
          g.cam.shot({ pos: [4.6, 1.7, 1.9], look: [5.5, 0.8, 3], fov: 40 }); g.fx('paper_burst', { pos: [5.5, 1, 3], scale: 0.6 }); await g.wait(0.9);
          aim(g, sh, [2.4, 1.9, 3.6], { fov: 42, dur: 2 }); await say(g, 'mail.1');
          aim(g, d, [3.6, 1.6, 4.3], { fov: 40, dur: 3 }); await say(g, 'mail.2'); }) },
        plants: { at: 'plants', label: 'Check the ferns', run: () => inspect([2.6, 0, -3.0], [0.8, 0, -1.4], async () => {
          aim(g, sh, [2.3, 1.9, -0.6], { fov: 42, dur: 2 }); sh.play('point'); await say(g, 'plants.1');
          sh.show(false); g.cam.shot({ pos: [1.8, 1.5, -3.1], look: [2.6, 1.05, -4.4], fov: 40 }); plant.to({ rot: [0, 0, 0.5] }, 0.6, 'in'); g.fx('leaves', { pos: [2.6, 1.1, -4.4], color: '#8a6a30', scale: 0.5 }); await g.wait(1); sh.show(true);
          aim(g, d, [1.2, 1.6, -3.4], { fov: 40, dur: 3 }); await say(g, 'plants.2'); }) },
        fish: { at: 'fishbowl', label: 'Look in the fishbowl', r: 1.6, run: () => inspect([1.9, 0, 2.5], [1.6, 0, 0.3], async () => {
          aim(g, d, [2.7, 1.6, 1.7], { fov: 50, dur: 2 }); await say(g, 'fish.1');
          aim(g, sh, [2.6, 1.9, 0.9], { fov: 50, dur: 2 }); await say(g, 'fish.2');
          bowl([2.5, 1.35, 1.3]); g.prop('fishbowl').set({ state: 1 });
          await say(g, 'fish.3');
          d.place([2.0, 0, 0.9, E]); d.lookAt([3.2, 1.1, 0.8]);
          aim(g, d, [3.6, 1.5, 2.2], { fov: 42, dur: 4 }); await say(g, 'fish.4'); }) },
      }, { text: "Inspect Donkey's housekeeping", counter: 'Inspected' });
    } },

    { id: 'nudge', title: 'Take the Hint', film: [342, 384], stage: 'swamp-house', variant: 'day', async run(g) {
      const [sh, fi, d] = trio(g, [0.8, 0, 3.4, N], [-1.8, 0, 0.5, E], [0, 0, 0.5, S]); fi.wear('white'); g.music('comedy');
      await g.use('door', 'Hold the door open', { text: 'Show Donkey the door' });
      await door(g, 'door'); sh.place([-1.5, 0, 3.8, 2.6]); fi.place([-2.3, 0, 1.6, 1.2]); d.place([0.6, 0, 1.4]); d.turn(sh, true);
      await g.cinema(async () => { g.cam.shot({ pos: [-0.6, 2.3, -2.2], look: [-0.8, 1.3, 3.0], fov: fit(g, 54, 4.8, 5.2) }); sh.play('point'); await say(g, 'door.1'); });
      sh.place([-0.5, 0, -2, S]); g.cam.follow({ snap: true });
      await herd(g, d, [0, 0, 3.6], { text: 'Nudge Donkey toward the door', gauge: 'Out you go', r: 1.3 });
      await g.cinema(async () => {
        d.place([0.2, 0, 3.4]); sh.place([-1.2, 0, 1.2]); face(d, sh); d.lookAt(sh);
        aim(g, d, [0.6, 1.6, 0.9], { fov: 44, dur: 3 }); d.play('cheer'); await say(g, 'door.2');
        await cut(g, () => { d.place([0.2, 0, -2.6, 0.8]); fi.place([1.8, 0, -1.4]); sh.place([-1.6, 0, -1.2]); face(fi, d); sh.turn(d, true); d.lookAt(fi); fi.lookAt(d); shut(g, 'door'); }, 0.25);
        g.music('sorrow', { level: 0.3 });
        const G = { from: { fiona: 'donkey', donkey: 'fiona' } };
        await converse(g, ['dragon.1', 'dragon.2'], { fiona: { pos: [-0.3, 1.9, -0.6], on: fi, fov: 38 }, donkey: { pos: [0.9, 1.5, -1.0], on: d, fov: 46 } }, G);
        g.music('comedy'); await converse(g, ['dragon.3'], { donkey: { pos: [0.7, 1.6, -0.8], on: d, fov: 50 } }, G);
        fi.play('nod'); await converse(g, ['dragon.4'], { fiona: { pos: [-0.2, 1.8, 1.2], on: [fi, d], fov: 46 } }, G);
        d.turn(sh, true); d.lookAt(sh);
        await converse(g, ['hint.1'], H, F);
      });
      sh.place([-1.6, 0, -1.2]); d.place([0.2, 0, -2.6]); face(sh, d);
      aim(g, [sh, d], [0.2, 2.0, 1.2], { fov: 50, blend: 0.4, drop: 0.18 });
      for (const [id, label] of [['hint.2', 'Hint harder'], ['hint.3', 'Even harder']]) {
        await g.timing({ action: 'act', label, window: 2.5 }); sh.play('point'); await say(g, id);
      }
      await g.cinema(async () => {
        sh.stopMove(); await converse(g, ['hint.4', 'hint.5', 'hint.6'], H, F);
      });
      aim(g, sh, H.shrek[0].pos, { fov: 46, drop: 0.12 });
      await crank(g, { dur: 1.5, text: 'Spell it out: tap {act}', label: 'Spell it out', gauge: 'Bluntness', color: '#e8604a' });
      await g.cinema(() => converse(g, ['hint.7'], { shrek: { pos: [0.2, 2.0, -1.1], on: sh, fov: 40 } }, F));
    } },

    { id: 'leave', title: 'Alone at Last', film: [384, 417], stage: 'swamp-house', variant: 'day', async run(g) {
      const [sh, fi, d] = trio(g, [-1.6, 0, -1.2, 2.3], [1.8, 0, -1.4, -2.3], [0.2, 0, -2.6, -0.9]); fi.wear('white'); g.music('lonely', { level: 0.4 });
      await g.cinema(async () => {
        d.emote('sad'); await converse(g, ['leave.1'], { donkey: { pos: [-0.4, 1.5, -0.5], on: d, fov: 40 } }, F);
        d.lookAt(null); d.go([0, 0, 4.4], { speed: 2.4 }); say(g, 'leave.2', { wait: false });
        g.cam.shot({ pos: [1.8, 1.7, 4.3], look: d, fov: 46 });
        await g.until(() => !g.line || d.pos[2] > 2, 6);
        g.cam.shot({ pos: [0.2, 2.4, -1.0], look: [0, 1.1, 4.5], fov: 50 });
        await g.until(() => !d.trip && !g.line, 8); await door(g, 'door', 1, 0.4); await d.go('outside', { speed: 2.5 }); d.show(false); await door(g, 'door', 0, 0.4);
        g.music('romance'); sh.place([-0.7, 0, 1, E]); fi.place([0.7, 0, 1, W]); sh.lookAt(fi); fi.lookAt(sh);
        aim(g, [sh, fi], [-0.3, 1.9, -2.6], { fov: 44, dur: 3 }); await say(g, 'alone.1');
      });
      await g.use(fi, 'Dip Fiona for a kiss', { text: 'Pick up where you left off' });
      await g.cinema(async () => {
        sh.place([-0.9, 0, 0.4, E]); fi.place([0.4, 0, 0.4, W]);
        g.cam.shot({ pos: [0, 1.8, -2.8], look: [0, 1.45, 0.6], fov: fit(g, 45, 3.2, 3.4) });
        sh.play('dip_kiss'); fi.play('dip_kiss'); await g.wait(1.4);
        d.emote(null); d.place([0.3, 0, 3.8, N]); d.show(true); opened(g, 'door');
        g.music('none', { fade: 0.1 }); g.sound('sting_comic');
        g.cam.shot({ pos: [2.6, 2.4, 1.6], look: [-0.2, 1.1, 1.9], fov: fit(g, 62, 4.6, 2.8) });
        sh.stopMove(); sh.lookAt(d); fi.lookAt(null); fi.play('knockdown'); g.after(0.5, () => { g.sound('body_fall'); g.shake(0.3); });
        sh.turn(d);
        await say(g, 'back.1');
        d.place([0.3, 0, 3.4]); face(sh, d); d.lookAt(sh);
        await converse(g, ['back.2', 'back.3'], { donkey: [{ pos: [-1.9, 1.5, 2.2], on: d, fov: 42 }, { pos: [-1.5, 1.5, 2.5], on: d, fov: 40 }] }, F);
        g.sound('fanfare', { vol: 0.5 }); await g.wait(1.2); await g.fadeOut(0.4);
      });
    } },
  ] });
