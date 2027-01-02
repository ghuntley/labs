// 13. Mutiny at the Helm
import lines from './lines/shipwreck.js';
import * as Q from './play/lib.js';
import { hushGame, helm, charge } from './play/games.js';
const { ctl, talk, scene, shot, chat, span, thing, up } = Q;

const DECK = { dist: 5, pitch: -0.25 };

function crew(g, at = {}) {
  const shrek = g.hero('shrek', at.shrek || [0.5, 0, -3, 0], { cam: DECK });
  const artie = g.spawn('artie', at.artie || [2.9, 0, 6.5, 1.9]);
  const donkey = g.spawn('donkey', at.donkey || [-1.8, 0, -1, 0.6]);
  const puss = g.spawn('puss', at.puss || [-0.6, 0, 3.8, 2.5]);
  const captain = g.spawn('captain', at.captain || 'helm', { base: 'steer' });
  return { shrek, artie, donkey, puss, captain };
}

export default {
  id: 'shipwreck', lines, sets: ['ship', 'q-wilds'], cast: ['shrek', 'artie', 'donkey', 'puss', 'puss:frizz', 'captain'], fx: ['splash', 'splinters', 'confetti'],
  beats: [
    { id: 'voyage', title: 'The voyage home', film: [2340, 2385], set: 'ship', stage: { variant: 'dusk' }, async run(g) {
      const { shrek, artie, donkey, puss, captain } = crew(g);
      artie.pose('lean'); g.music('voyage');
      await Q.opening(g, 'intro.1', [-30, 6, -40], [0, 5, 0], [-16, 5, 22], { look2: [0, 4, 2] });
      g.coinLine([0.5, 0, -1.5], [2, 0, 4.5], 5); g.coinLine([-2.5, 0, 0], [-2.5, 0, 9], 6);
      g.secret('stern', [-3.1, 0, -10.2]);
      Q.smashables(g, [[2.9, 0, -2.5], [-2.9, 0, -5]], ['barrel', 'crate']);
      Q.extra(g, captain, 'Chat with the captain', async () => { captain.anim('wave'); g.sfx('foghorn', { vol: 0.5 }); g.toast('The captain says his hip predicts weather. And lunch.', 3.5); });
      Q.extra(g, donkey, 'Pat Donkey', async () => { donkey.anim('bray'); g.sfx('bray'); g.fx('hearts', { pos: donkey.top }); });
      Q.extra(g, puss, 'Admire the hat', async () => { puss.anim('bow'); g.sfx('tada', { vol: 0.4 }); });
      Q.extra(g, [0, 0, 11], 'Strike a pose at the bow', async () => { shrek.turn(0, true); shrek.anim('pose_hero'); g.sfx('fanfare', { vol: 0.5 }); await g.wait(1.5); shrek.stopAnim(); });

      await g.use(artie, 'Join Artie at the rail', { text: 'Join Artie at the rail', r: 2.6 });
      await scene(g, async () => {
        shrek.place([2.8, 0, 4.6, 1.3]); artie.pose('idle'); artie.turn(shrek);
        await talk(g, span(g, 'deck', 1, 3), {
          1: { shot: [[-1.5, 2.2, 9.5], [2.8, 1.6, 5.5], { to: [-0.5, 2, 8.5] }], anim: 'shrug' },
          2: { cam: 'ots', side: -1, anim: 'scratch' },
          3: { cam: 'medium', side: -1, anim: 'present' },
        });
      });
      // Bottle practice on toy ships bobbing alongside.
      const boats = (g.aspect < 1 ? [[13, -2.8, 4], [17, -2.8, 7.5], [20, -2.8, 3.5], [15, -2.8, 9]] : [[14, -2.8, 1], [17, -2.8, 6], [13, -2.8, 10], [19, -2.8, 11]]).map((p, i) => thing(g, 'toyboat', p, { size: [1, 2, 2.5], breakable: true, yaw: i, data: { s: 1.6 } }));
      const bob = g.every(() => boats.forEach((b, i) => { b.pos[1] = -2.9 + Math.sin(g.time * 1.5 + i) * 0.25; b.pos[2] += Math.sin(g.time * 0.6 + i * 2) * 0.01; b.rot[2] = Math.sin(g.time * 1.3 + i) * 0.12; }));
      shrek.place([2.6, 0, 5, Q.E]);
      if (g.aspect < 1) shot(g, [-1, 6, 6], [16, -2.2, 6.2], { fov: 55, blend: 0.6, aperture: 0, tall: 1 }); else shot(g, [-1.5, 5.5, 5.5], [15, -1.5, 6], { fov: 55, blend: 0.6, aperture: 0 });
      const r = await g.game('aim', { text: 'Show Artie how to christen a ship', hint: 'Aim at the toy ships and throw with {attack}', label: 'Throw', kind: 'rock', targets: boats.map(b => ({ at: b, r: 0.09 })), need: 3, dur: 30, arc: 2.5, count: 'Ships christened',
        onStep: (g, i, ok) => { if (ok) { g.fx('splash', { pos: boats[i].pos, scale: 2 }); g.fx('confetti', { pos: up(boats[i].pos, 2) }); g.sfx('glass_break'); artie.anim('cheer_once'); } else { g.sfx('splash', { vol: 0.5 }); artie.anim('laugh'); } } });
      bob(); boats.forEach(b => b.remove()); g.vars.bottles = r.got;
      await scene(g, async () => {
        Q.face(shrek, artie);
        await talk(g, span(g, 'deck', 4), { 4: { cam: 'close', anim: 'laugh' }, 5: { cam: 'close', anim: 'scratch', push: 0.12 } });
      });
    } },

    { id: 'doom', title: 'The perks of royalty', film: [2385, 2442], set: 'ship', stage: { variant: 'dusk' }, async run(g) {
      const { shrek, artie, donkey, puss } = crew(g, { shrek: [1.2, 0, 3.6, 0.4], artie: [2.4, 0, 6.4, -2.6], donkey: [-1.6, 0, 6.8, 1.8], puss: [-0.4, 0, 8.4, 2.6] });
      g.music('mischief');
      await scene(g, async () => {
        await talk(g, 'dream', { 1: { shot: [[-1.6, 2, 3.6], [1.8, 1.2, 7], { fov: 52 }], anim: 'celebrate', look: false, with: () => { Q.run(donkey, [0.6, 0, 8.4, 2.6]); g.leap(puss, [1.6, 0, 8.6], 0.6, { arc: 1 }); } }, 2: { cam: 'medium', anim: 'cheer_once' } });
      });
      Q.arrange(g, { shrek: [-1.6, 0, 5.2, 0.5], artie: [2.3, 0, 6.6, -1.6], donkey: [-1.3, 0, 8.6, 2.8], puss: [1.0, 0, 9.4, 3.0] });
      shot(g, [1.6, 3.3, 2.6], [0, 1.0, 8.2], { fov: 55, aperture: 0.1, tall: 1 });
      let worry = 0; g.meter("Artie's nerves", 0.1, { danger: true });
      const blab = (i, say, after) => ({ i, say, after, window: 3, end: (g, ok) => { worry = Q.clamp(worry + (ok ? 0.12 : 0.25)); g.meter("Artie's nerves", worry, { danger: true }); artie.anim(ok ? 'recoil' : 'startle'); artie.emote('fear'); if (!ok) g.fx('sweat', { pos: artie.top }); } });
      await hushGame(g, { text: 'Cover for your friends before Artie panics', label: 'Cover', good: 'Covered!', bad: 'He heard that!', hint: 'Press the button of whoever is blabbing to cover it up', who: [donkey, puss],
        cues: [blab(1, 'doom.1', ['doom.2', 'doom.3']), blab(1, 'doom.4'), blab(0, 'doom.5'), blab(0), blab(1, 'doom.6')] });
      g.meter(null);
      await scene(g, async () => {
        await talk(g, 'doom.7', { 7: { cam: 'medium', to: puss, anim: 'laugh', with: () => { artie.run([1.5, 0, -6.5]); } } });
        artie.place([0.6, 0, -7.6, 0]);
        shrek.place([-0.5, 0, 5, 0.3]); await talk(g, 'gone', { 1: { shot: [[1.5, 2.2, 10], [-0.5, 1.4, 5], { fov: 50 }], anim: 'look_around', look: false } });
      });
    } },

    { id: 'mutiny', title: 'Mutiny', film: [2442, 2480], set: 'ship', stage: { variant: 'dusk' }, async run(g) {
      const { shrek, artie, donkey, puss, captain } = crew(g, { shrek: [0.5, 0, 6, Q.N], artie: [0, 0, -7.6, 0], donkey: [-1.5, 0, 7.5, Q.N], puss: [1.5, 0, 8, Q.N], captain: [1.4, 0, -7.5, 0] });
      const c = ctl(g, { roll: 0, head: 0 }), wheel = g.prop('wheel');
      artie.pose('steer'); g.music('chaos', { level: 0.8 }); g.look('dusk', { clouds: 0.8, wind: 2.5, waves: 1.8 }, 4);
      await scene(g, async () => {
        shot(g, [2.8, 1.8, -3.5], [0.3, 1.2, -7.5], { fov: 45, roll: 0.12 });
        wheel.to({ state: 6 }, 1.2); c.roll = 0.22; c.head = 1.2; g.shake(0.6); g.sfx('creak'); g.sfx('splash_big');
        Q.fling(g, captain, [2.6, 0, -3], { sfx: 'thud', arc: 1 });
        await talk(g, 'mutiny.1', { 1: 'keep' });
        shot(g, [-2.5, 2.6, 2], [0.5, 1.5, 6.5], { fov: 48, roll: -0.1 });
        Q.fling(g, donkey, [-2.8, 0, 4], { arc: 0.6, sfx: 'bray' }); Q.fling(g, puss, [-2.4, 0, 9], { arc: 1, sfx: 'meow' });
        await talk(g, 'mutiny.2', { 2: { cam: 'keep', anim: 'point' } });
      });
      for (const a of [donkey, puss, captain]) { a.stopAnim(); a.pose(a === captain ? 'down' : 'cower'); }
      // Keep your feet while the deck heaves.
      shrek.place([1.8, 0, 5, Q.N]);
      Q.chaseCam(g, () => [[2.6, 3.4, shrek.pos[2] + 5], [1, 1, shrek.pos[2] - 5], 55]);
      shrek.pose('balance');
      await g.game('balance', { text: 'Keep your footing on the heaving deck', label: 'Footing', dur: 9, drift: 0.7,
        onTick: (g, s) => { c.roll = (s.v - 0.5) * 0.5; shrek.pos[2] = Q.lerp(5, -3.5, s.prog); shrek.pos[0] = 1.8 - (s.v - 0.5) * 1.6; shrek.roll = (s.v - 0.5) * 0.8; wheel.state += 0.05; if (Math.floor(s.t * 0.7) !== s.w) { s.w = Math.floor(s.t * 0.7); g.fx('splash', { pos: [s.w % 2 ? 4 : -4, 1, shrek.pos[2] - 2], scale: 2 }); g.sfx('splash', { vol: 0.5 }); } },
        onStep: (g, i, ok) => { if (!ok) { shrek.anim('stumble'); g.shake(0.3); } } });
      shrek.roll = 0; shrek.pose('idle'); c.roll = 0;
      await g.reach([-1, 0, -7.4], { text: 'Get to the wheel', r: 1.8 });

      Q.arrange(g, { shrek: [-0.9, 0, -7.7, 0.9], artie: [0.9, 0, -7.6, -0.9] });
      shot(g, [0.2, 2.3, -3.4], [0, 1.4, -7.6], { fov: 48 });
      const next = Q.drip(g, span(g, 'mutiny', 3, 5)); next(); let t = 3.2;
      await g.game('tug', { text: 'Wrestle the wheel from Artie', label: 'Heave', rival: artie, pose: 'steer', pull: 0.16, dur: 14, quiet: true,
        onTick: (g, s, dt) => { wheel.state = (s.v - 0.5) * 10; c.roll = (0.5 - s.v) * 0.4; c.head = (0.5 - s.v) * 2; if ((t -= dt) <= 0) { t = 3.2; next(); } },
        onStep: (g, i, ok) => { if (ok && i % 8 === 0) { g.shake(0.15); g.sfx('creak', { vol: 0.5 }); } } });
      await next.rest(); c.roll = 0;
      await scene(g, async () => {
        shrek.pose('steer'); artie.pose('steer');
        await talk(g, 'mutiny.6', { 6: { cam: 'close', push: 0.15, post: async () => {
          g.music('none', { fade: 0.3 }); artie.pose('idle_sad'); artie.emote('sad'); Q.frame(g, artie, 'close', { from: shrek, push: 0.1 }); await Q.pause(g, 1.4);
          shot(g, [0.5, 2.2, -3], [-0.5, 1.2, -7.8], { fov: 50 });
          g.sfx('wood_break'); g.sfx('crash', { vol: 0.6 }); g.fx('splinters', { pos: [0, 1.1, -6.8], scale: 1.5 }); g.shake(0.5);
          wheel.data.gone = true; const w = thing(g, 'wheel', [-0.9, 1.1, -7.2], { v: 0.6, data: { rot: [0, Q.E, 0] } });
          const stop = Q.carryProp(g, w, shrek, 0, 1.2, 0.6);
          await g.leap(shrek, [-1.6, 0, -8.3], 0.5, { arc: 0.3, face: false }); shrek.pose('carry'); shrek.turn(artie, true); stop(); w.pos = shrek.at(0, 1.2, 0.6); w.rot[1] = shrek.yaw;
        } } });
        await talk(g, 'broke', { 1: { cam: 'medium' }, 2: { cam: 'ots', anim: 'point' } });
      });
    } },

    { id: 'rocks', title: 'Rocks ahead', film: [2480, 2502], set: 'ship', stage: { variant: 'dusk', look: 'dusk' }, async run(g) {
      const { shrek, artie, donkey, puss, captain } = crew(g, { shrek: [0, 0, -7.8, 0], artie: [1.8, 0, -7.8, -0.5], donkey: [-2.6, 0, 9.5, 0], puss: [-1.5, 0, -5, 0], captain: [2.6, 0, -3, 0] });
      captain.pose('down'); g.look('dusk', { clouds: 0.85, wind: 2.5, waves: 1.8 });
      const c = ctl(g, { reef: 1, x: 0, z: 0, roll: 0, snap: true }), wheel = g.prop('wheel');
      g.music('storm', { level: 0.9 });
      await scene(g, async () => {
        await talk(g, 'rocks', { 1: { shot: [[-0.5, 2, 6.5], [-2.6, 1.3, 9.5]], anim: 'rear_up' } });
        shot(g, [1.5, 4, 4], [0, 6, 80], { fov: 55, to: [1.5, 4.5, 10], dur: 2 }); g.sfx('dun'); await Q.pause(g, 1.6);
        wheel.data.gone = false; shrek.anim('use'); g.sfx('thud');
      });
      c.snap = false; shrek.pose('steer'); artie.pose('cower'); puss.pose('cower');
      const hz = []; let x = 0;
      for (let i = 0; i < 16; i++) { const z = 70 + i * 28; if (i % 2 === 0) { x = Q.clamp(x + (i % 4 ? 12 : -12) * g.rand.range(0.6, 1), -12, 12); hz.push({ x, z, r: 3.5, h: 14 + (i % 3) * 4 }); } else { hz.push({ x: -x * 0.8, z, r: 4, good: true }); } }
      Q.chaseCam(g, () => [[0, 24, -30], [0, 0, 45], 58], { roll: () => -c.roll * 0.3 });
      await helm(g, { text: 'Steer through the reef', label: 'To shore', hazards: hz, len: 520,
        make: (g, h) => (h.good ? thing(g, 'buoy', [0, -3, h.z]) : thing(g, 'stack', [0, -3, h.z], { v: { r: h.r, h: h.h, seed: h.i } })),
        onHit: (g, h) => { if (h.good) g.fx('sparkle', { pos: up(h.obj.pos, 4), scale: 3 }); else { donkey.anim('startle'); g.fx('splash', { pos: [0, 0, 14], scale: 3 }); } },
        onMove: (g, s) => { c.x = -s.x; c.z = s.z * 0.85; c.roll = -s.vx * 0.012; c.head = -s.vx * 0.012; wheel.state = s.vx * 0.4; } });
      await scene(g, async () => {
        shot(g, [24, 4, 20], [0, 3, 4], { fov: 50, to: [30, 5, 34], dur: 2.5 });
        g.tween(2, u => { c.z = 442 + u * 60; }); await Q.pause(g, 1.8);
        g.music('none', { fade: 0.1 }); g.sfx('crash'); g.sfx('wood_break'); g.sfx('splash_big'); g.shake(1); g.post.fade = 1;
        await Q.pause(g, 1); await g.say('crash.1'); await Q.pause(g, 0.5);
      });
    } },

    { id: 'beach', title: 'Washed ashore', film: [2502, 2550], set: 'q-wilds', stage: { variant: 'beach' }, async run(g) {
      const shrek = g.hero('shrek', [1, 66], { yaw: Q.N, cam: { dist: 6 } });
      const donkey = g.spawn('donkey', [1, 66]), puss = g.spawn('puss', [1, 66]), artie = g.spawn('artie', [5, 67]);
      for (const a of [shrek, donkey, puss, artie]) a.effect('wet', 1);
      g.music('sorrow', { level: 0.4 });
      donkey.attach(shrek, [-0.8, 0.9, 0.1], { base: 'carried' }); puss.attach(shrek, [0.8, 1.0, 0.1], { base: 'carried' });
      const B = g.mark('beach');
      await scene(g, async () => {
        shot(g, up(B, 1.2, -3, -5), up(B, 1.5, 2, 10), { fov: 45, to: up(B, 1.6, -2, -3), dur: 5 });
        shrek.walk([1, 56], { speed: 2.2 }); artie.walk([4.5, 58], { speed: 2, gait: 'stagger_walk' });
        g.sfx('splash'); await Q.pause(g, 3.5);
        await Q.blink(g, () => { donkey.attach(null); puss.attach(null); Q.arrange(g, { shrek: Q.onGround(g, 0.5, 55, Q.N), donkey: Q.onGround(g, -1.5, 56, 2.6), puss: Q.onGround(g, 2, 56.5, -2.6), artie: Q.onGround(g, 4, 53, -1.8) }); artie.pose('idle'); });
        Q.frame(g, puss, 'medium', { angle: 0.3 });
        await puss.anim('shake_off'); puss.effect('wet', 0); puss.wear('frizz'); g.fx('splash', { pos: puss.chest }); g.sfx('boing'); puss.boing(0.6);
        await talk(g, 'beach.1', { 1: { cam: 'medium', front: true, anim: 'facepalm', zoom: 1.3 } });
      });
      // Fish the luggage out of the surf while everyone drips.
      const loot = [[-8, 60], [9, 61], [-3, 62.5], [13, 57], [-13, 57]];
      g.coinLine([-6, 54], [8, 55], 7); Q.smashables(g, [[-10, 50], [11, 52], [12, 53.2]], ['crate', 'barrel']);
      const gull = g.spawn('gull', 'bird:gull', [-5, 49]);
      Q.extra(g, gull, 'Shoo the gull', async () => { g.sfx('gull'); gull.mode = 'fly'; gull.pose('fly'); await gull.go([-20, 15, 80], { speed: 8 }); gull.remove(); });
      Q.extra(g, [10, 47.8], 'Sit on the driftwood', async () => { shrek.anim('sigh'); g.toast('Salt water. Sand everywhere. Not a swamp in sight.', 3); });
      donkey.follow(shrek);
      await Q.gatherAll(g, 'coinbag', loot, { kind: 'coinpurse', text: 'Salvage what washed ashore', label: 'Salvaged', onStep: (g, i) => { if (i === 1) g.toast('Mostly socks.', 2); } });

      await scene(g, async () => {
        await Q.blink(g, () => { Q.arrange(g, { shrek: 'beach', artie: 'beach2', donkey: 'beach3', puss: 'beach4' }); shrek.turn(artie, true); });
        await talk(g, span(g, 'beach', 2), {
          2: { cam: 'ots', side: 1, anim: 'present' }, 3: { cam: 'ots', side: -1, anim: 'shrug' },
          4: { cam: 'low', anim: 'point', react: [[donkey, 'gasp', 'surprise', 2.2], [puss, 'gasp', 'surprise', 2.3]] },
          5: { cam: 'medium', to: shrek }, 6: { cam: 'medium', to: artie, anim: 'facepalm' },
          7: { cam: 'medium', anim: 'shake_head', post: () => { artie.walk(['trailhead', 'trail1'], { speed: 3.2 }); } },
        });
        shot(g, up(B, 2.2, 2.5, 3), artie, { fov: 42 });
        await Q.pause(g, 2);
      });
    } },

    { id: 'approach', title: 'A new approach', film: [2550, 2590], set: 'q-wilds', stage: { variant: 'beach' }, async run(g) {
      const shrek = g.hero('shrek', 'beach', { yaw: Q.N });
      const donkey = g.spawn('donkey', 'beach3'), puss = g.spawn('puss', 'puss:frizz', 'beach4');
      g.music('tender', { level: 0.4 });
      await scene(g, async () => {
        shrek.turn(donkey, true);
        await talk(g, span(g, 'after', 1, 4), { 1: { shot: [up(shrek.pos, 2, 1.5, 6.5), up(shrek.pos, 1.1, -1.5, 1.5), { fov: 50 }] }, 2: { cam: 'medium', to: shrek }, 3: { cam: 'close', anim: 'shrug' }, 4: { cam: 'medium', pre: () => Q.run(donkey, Q.rel(g, shrek, 0, 2.2, Math.PI)) } });
      });
      const stick = thing(g, 'driftwood', [-9, 47], { data: { s: 1.5 } }); const glint = thing(g, 'glint', up(stick.pos, 1.2), { data: { spin: 3, bob: 0.15, s: 0.6 } });
      Q.trail(g, ['beach', [-9, 47]], 5);
      await Q.act(g, stick, 'Pick up a "new approach"', { text: 'Find a new approach on the beach', anim: 'pickup' });
      stick.remove(); glint.remove(); shrek.hold('stick');
      await charge(g, { text: 'Give the stick a test swing', label: 'Swing', rounds: 1, good: 'Whoosh!', quiet: true, onStep: (g, i, ok) => { if (ok) { shrek.anim('overhead'); g.sfx('whoosh_heavy'); } } });
      await scene(g, async () => {
        shrek.place(Q.onGround(g, -9.5, 49, 1.9)); donkey.place(Q.onGround(g, -7.1, 50, -1.9)); puss.place(Q.onGround(g, -10.9, 50.8, 1.6)); Q.turnAll([donkey, puss], shrek, true); shrek.turn(donkey, true);
        const trio = [[-8.9, 3.3, 42.6], [-8.7, 2.6, 49.5], { fov: 40, also: shrek }];
        await talk(g, span(g, 'after', 5), { 5: { shot: trio, anim: 'present' }, 6: { shot: [[-8.3, 2.9, 46.6], [-7.4, 2.6, 50], { fov: 36, subject: donkey }], anim: 'shake_head' },
          7: { cam: 'medium', anim: 'laugh', with: async () => { await g.wait(0.6); shrek.hold(null); shrek.anim('throw'); Q.lob(g, 'driftwood', shrek.chest, shrek.at(-5, 0, -4)); } } });
        shrek.walk(['trailhead', 'trail1'], { speed: 2.5 }); Q.heel([donkey, puss], shrek);
        shot(g, up(g.mark('trailhead'), 3, 6, 12), up(g.mark('trail1'), 2), { fov: 45, to: up(g.mark('trailhead'), 6, 8, 16), dur: 4 });
        await Q.pause(g, 2.5); await Q.outro(g);
      });
    } },
  ],
};
