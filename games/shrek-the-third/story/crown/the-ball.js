import lines from './lines/the-ball.js';
import { chapter, sit, stand, pin, idle, prop, breakables, toss, pop, bonk, chat, hush, shot, move, frame, line, intro, fix, beat, tryQte, mustQte, go, act, extra, trail, end, staged, take, pair, floor_, scatterProps, blaze, wobble, easeIn, easeOut, N, S, E, W } from './lib/kit.js';
import { seek, course, timing, lanes } from './lib/games.js';
import { DAIS as D } from './sets/hall.js';

const BALL = { variant: 'ball' };
const guests = (g, list, base = 'idle') => list.map((p, i) => g.spawn('guest' + i, i % 2 ? 'townswoman:noble' : 'townsman:noble', p, { base, seed: i + 3 }));

export default chapter({
  id: 'the-ball', lines, cast: ['shrek', 'shrek:royal', 'fiona', 'fiona:royal', 'donkey', 'puss', 'raul', 'fiddlesworth', 'townsman:herald', 'townsman:noble', 'townswoman:noble', 'townsman:waiter', 'townsman:page', 'knight'],
  fx: ['sparks', 'food_splat', 'confetti', 'splinters'],
  beats: [
    { id: 'makeover', title: 'The Makeover', film: [332, 366], set: 'c-salon', async run(g) {
      const sh = g.hero('shrek', 'start', { cam: { dist: 4.4 } });
      const fi = g.spawn('fiona', [1.6, 0, 3.2, N - 0.4]);
      const ra = g.spawn('raul', [0, 0, -3.6, S], { base: 'arms_crossed' });
      const dk = g.spawn('donkey', [-2.2, 0, 1.2, 1.9]), pu = g.spawn('puss', [-3.2, 0, 2.4, 1.6], { base: 'arms_crossed' });
      const kit = prop(g, 'kit', 'c-tools', [0, 0.91, -5.25], { scale: 1.3 });
      const shears = prop(g, 'shears', 'c-shears', [-0.9, 0.95, -5.2], { rot: [Math.PI / 2, 0.5, 0] });
      g.music('mischief', { level: 0.5 });
      await intro(g, 'intro.1', { pos: [5.5, 3.8, 4.5], look: [0, 1.4, -2], to: { pos: [3.5, 2.4, 5], look: [-0.5, 1.4, 0] } });
      await g.scene(async () => {
        await line(g, 'salon.1', 'medium', { to: sh, anim: 'rear_up' });
        ra.pose('idle'); ra.walk([0, 0, -0.4, S], { speed: 2.4, gait: 'strut' });
        shot(g, [2.2, 1.9, 2.2], ra, { fov: 40 });
        await g.until(() => !ra.goal, 2.5); ra.place([0, 0, -0.4, S]); ra.pose('idle');
        await line(g, 'salon.2', 'close', { to: sh });
      });
      ra.place([0, 0, -0.4, S]); ra.pose('idle');
      g.secret('corner', 'secret');
      trail(g, [[0, 0, 2.5], [-4, 0, 0.5]], 4);
      breakables(g, [[-5.5, 0, 3], [4, 0, -3.2]], 'c-vase', { size: [0.5, 0.8, 0.5], mat: 'glass', breakSfx: 'pottery_break' });
      extra(g, 'mirror', 'Admire yourself', async () => { sh.turn(E); sh.anim('pose_hero'); await beat(g, 1.2); sh.stopAnim(); g.toast('Dashing already, surely.'); });
      // Raul sends Shrek for supplies.
      const wig = prop(g, 'wig', 'c-wig', [6.3, 1.5, 1.0], { scale: 1.4 }), ruff = prop(g, 'ruff', 'c-ruff', [-5.7, 1.3, 0.5], { rot: [0, E, 1.3], scale: 0.8 });
      await g.useAll({ wig: { at: [5.2, 0, 1], label: 'Take the wig' }, ruff: { at: 'rack', label: 'Take the collar' } }, { text: 'Fetch the wig and collar Raul picked out', count: 'Supplies', each: async k => {
        sh.anim('take'); g.sfx('cloth'); (k === 'wig' ? wig : ruff).remove(); g.toast(k === 'wig' ? 'That wig weighs more than Puss.' : 'This collar could serve dinner for six.');
      } });
      await act(g, ra, 'Hand over', 'Bring everything to Raul', { anim: 'give' });
      await g.scene(async () => {
        sh.place([0.4, 0, -3.9, N]); ra.place([-1.0, 0, -4.0, 2.6]);
        sh.place([1.6, 0, -4.2, -2.2]); shot(g, [0.3, 2.5, -4.0], [0, 0.9, -5.25], { fov: 40, to: { pos: [0.2, 2.0, -4.4] }, dur: 3 });
        g.sfx('clink'); pop(g, kit); await beat(g, 1.2);
        shot(g, [-0.2, 2.1, -5.6], sh, { fov: 40 }); await line(g, 'salon.3', null, { to: ra });
        await line(g, 'salon.4', 'close', { to: sh, anim: 'present' });
        await g.fadeOut(0.3);
        sh.place('chairS'); sit(sh, 0.56); fi.place('chairF'); sit(fi, 0.56);
        ra.place([-3.2, 0, -2.0, 1.9]); dk.place([-4.5, 0, 2.6, 2.4]); pu.place([4.5, 0, 2.8, -2.4]);
        g.fadeIn(0.3);
      });
      shears.remove();
      const help = g.spawn('help', 'townswoman:noble', [3.2, 0, -2.0, -1.9], { name: 'Assistant' });
      sh.place('chairS'); sit(sh, 0.56); fi.place('chairF'); sit(fi, 0.56);
      const cams = [[-0.8, 1.7, 0.8, -2.3, 1.3, -2.4], [0.8, 1.7, 0.8, 2.3, 1.3, -2.4], [0, 2.3, 2.4, 0, 1.2, -2.4], [-1.2, 1.1, 0.4, -2.2, 0.9, -2.2]];
      const cam = i => { const c = cams[i % 4]; g.cam.shot({ pos: c.slice(0, 3), look: c.slice(3), fov: 45, blend: 0.3, play: true, star: [sh, fi, sh, sh][i % 4] }); };
      fix(g, [0, 2.3, 2.2], [0, 1.2, -2.4], { fov: 50 });
      const steps = ['attack', 'jump', 'heavy', 'attack', 'heavy', 'jump', 'attack'];
      await g.game('sequence', { text: 'Endure Raul\'s makeover routine', steps, labels: { attack: 'Snip', jump: 'Pluck', heavy: 'Powder' }, quiet: true,
        onStep(g, i, ok) {
          if (!ok) { sh.emote('angry'); g.sfx('boing'); return; }
          const a = steps[i]; cam(i);
          if (a === 'attack') { ra.anim('slash'); g.sfx('snip'); g.fx('sparks', { pos: sh.at(0.2, 0.5, 0.7) }); sh.emote('pain'); sh.boing(-0.4); toss(g, 'c-shears', ra.chest, sh.at(0, 0.6, 0.8), 0.3, { arc: 0.3, scale: 0.6 }); }
          if (a === 'jump') { help.anim('reach'); g.sfx('pop', { rate: 1.6 }); fi.emote('pain'); fi.boing(0.6); g.fx('hit', { pos: fi.eye, scale: 0.4 }); if (i === 1) chat(g, 'salon.5'); }
          if (a === 'heavy') { ra.anim('present'); g.sfx('poof', { vol: 0.6 }); g.fx('smoke_puff', { pos: sh.eye, scale: 0.6, color: '#f8e8f0' }); sh.emote('disgust'); sh.anim('cough'); }
        } });
      await hush(g);
      // The shoe.
      const shoe = prop(g, 'shoe', 'c-shoe', [-2, 0.2, -1.5], { scale: 1.8 });
      ra.place([-2.9, 0, -1.2, 2.3]); ra.pose('push'); sh.emote('effort');
      fix(g, [-0.6, 1.1, -0.2], [-2.1, 0.8, -2.0], { fov: 45 });
      chat(g, 'salon.6');
      await g.game('mash', { text: 'Cram that foot into the tiny shoe', label: 'Shove!', count: 14, sfx: 'squeaky', quiet: true, onStep(g, i) { shoe.pos[2] = -1.5 - i * 0.015; wobble(g, shoe, 0.2, 0.2); if (i % 4 === 0) g.fx('sweat', { pos: sh.eye }); } });
      g.sfx('cork'); g.fx('shockwave', { pos: shoe.pos, scale: 0.4 }); shoe.remove();
      await g.leap(ra, [-3.6, 0, 0.4], 0.6, { arc: 0.6, clip: 'knockdown' }); ra.anim('knockdown');
      await hush(g);
      await g.fadeOut(0.5);
    } },

    { id: 'reveal', title: 'The Big Reveal', film: [366, 382], set: 'c-salon', async run(g) {
      const sh = g.hero('shrek:royal', 'revealS', { cam: { dist: 4.6 } });
      const fi = g.spawn('fiona:royal', 'revealF');
      const dk = g.spawn('donkey', [-1.6, 0, 4.2, 2.9]), pu = g.spawn('puss', [0.2, 0, 4.6, N]), ra = g.spawn('raul', [3.2, 0, 1.8, -1.9], { base: 'idle_proud' });
      g.music('pomp', { level: 0.5 }); g.sfx('tada');
      await g.scene(async () => {
        move(g, [0, 0.6, 4.0], [0, 2.0, 5.6], [0, 0.6, 0.5], 3, { look2: [0, 1.5, 0.5], fov: 55 });
        g.fx('sparkle', { pos: [0, 1.8, 1], scale: 2 });
        await g.say('reveal.1');
        await line(g, 'reveal.2', 'close', { to: sh });
        await line(g, 'reveal.3', 'medium', { to: ra });
        await ra.walk([0.2, 0, 2.6, -2.5], { speed: 3 }); ra.turn(sh, true);
        await line(g, 'reveal.4', 'ots', { to: sh });
        await line(g, 'reveal.5', 'close', { to: ra });
        ra.anim('shrug'); ra.walk([4, 0, -1], { speed: 2 });
      });
      ra.place([4, 0, -1, -1.2]);
      dk.place([-3.6, 0, 2.5, 2.2]); pu.place([3.2, 0, 2.6, -2.2]);
      fix(g, [0, 2.2, 5.6], [0, 1.15, 0.5], { fov: 56, keep: [sh, fi] });
      await staged(g, 'balance', { text: 'Learn to stand up straight in this outfit', label: 'Poise', dur: 6, drift: 0.6,
        onTick(g, s) { sh.roll = (s.v - 0.5) * 0.5; fi.roll = Math.sin(s.t * 2) * 0.06; },
        onStep(g, i, ok) { if (ok) { dk.anim('cheer_once'); g.fx('sparkle', { pos: sh.top }); } else { g.sfx('creak'); pu.anim('facepalm'); } } });
      fi.roll = 0;
      await g.scene(async () => { await line(g, 'reveal.6', 'low', { anim: 'point' }); });
      fi.follow(sh, { gap: 2.4 }); dk.follow(sh, { gap: 3 });
      trail(g, [[-1, 0, 2], [0, 0, 4.5]], 3);
      await go(g, [0, 0, 5], 'Waddle out to the ball', { r: 1.4 });
      await g.fadeOut(0.4);
    } },

    { id: 'backstage', title: 'Waiting in the Wings', film: [382, 430], set: 'c-hall', stage: BALL, async run(g) {
      const sh = g.hero('shrek:royal', [-1.2, D, -23, S], { cam: { dist: 4 } });
      const fi = g.spawn('fiona:royal', [1.3, D, -23, S]);
      const fw = g.spawn('fiddlesworth', 'fiddles', { held: 'scepter', base: 'idle_proud' });
      const hands = [g.spawn('hand1', 'townsman:page', [-7, D, -24.3, N], { base: 'hammer_work' }), g.spawn('hand2', 'townswoman:noble', [5, D, -25, 0.3], { held: 'scroll' })];
      g.music('tender', { level: 0.4 }); g.ambience('backstage');
      sh.turn(fi, true); fi.turn(sh, true);
      await g.scene(async () => {
        pair(g, sh, fi, { yaw: 0.35, min: 4.2, max: 3.4 });
        await line(g, 'wait.1', null, { anim: 'sigh' });
        await line(g, 'wait.2', 'close', { side: 1 });
        sh.look(null); sh.emote('sad'); await beat(g, 0.6);
        await line(g, 'wait.3', 'close', { side: 1 });
        await line(g, 'wait.4', 'close', { to: fi, side: -1 });
      });
      fix(g, [0, D + 1.9, -19.6], [0, D + 1.4, -23], { fov: 58, keep: [sh, fi] });
      await mustQte(g, 'Lean in for a kiss', { action: 'use' });
      await g.scene(async () => {
        shot(g, [0, D + 1.8, -19.6], [0, D + 1.5, -23], { fov: 55 });
        sh.anim('kiss'); fi.anim('kiss');
        const a = [...sh.pos], b = [...fi.pos]; sh.mode = 'fixed';
        await g.tween(0.7, u => { sh.pos[0] = a[0] + u * 0.45; fi.pos[0] = b[0] - u * 0.45; sh.pitch = fi.pitch = u * 0.15; });
        g.sfx('boing'); g.fx('hit', { pos: [0, D + 1.6, -23], scale: 0.6 }); sh.boing(-0.5); fi.boing(-0.5);
        await g.tween(0.5, u => { sh.pos[0] = a[0] + (1 - u) * 0.45; fi.pos[0] = b[0] - (1 - u) * 0.45; sh.pitch = fi.pitch = (1 - u) * 0.15; }, easeOut);
        sh.mode = 'ground'; sh.stopAnim(); fi.stopAnim();
        await line(g, 'wait.5', null); fi.anim('laugh');
        g.music('mischief', { level: 0.5 });
        sh.anim('scratch'); sh.turn(0.3, true); await line(g, 'itch.1', 'medium', { side: -1 });
      });
      sh.mode = 'ground'; sh.pitch = fi.pitch = 0;
      // Try scratching on things first.
      const post = prop(g, 'post', 'c-armour', [-9.5, D, -21, E], { solid: true, size: [0.8, 2, 0.8], cam: false });
      extra(g, [-8.6, D, -21], 'Rub against the armour', async () => { sh.anim('scratch'); wobble(g, post, 0.1); g.sfx('clang'); await beat(g, 0.8); post.to({ rot: [0, E, 1.45] }, 0.5, easeIn); g.sfx('crash', { delay: 0.45 }); g.toast('No luck. And now the armour is cross.'); });
      extra(g, hands[1], 'Ask for a scratch', async () => { hands[1].anim('recoil'); hands[1].emote('disgust'); g.toast('She pretends to be very busy.'); });
      trail(g, [[1, D, -21], [7, D, -22.5]], 5);
      breakables(g, [[-5, D, -24.5], [6.5, D, -20.5], [-12, D, -21]], ['c-crate', 'c-vase']);
      await act(g, fw, 'Whistle', 'Find someone backstage with a long stick', { r: 5 });
      await g.scene(async () => {
        sh.place([-1.2, D, -23, S]); fi.place([1.3, D, -23, S]); sh.turn(fw, true);
        g.sfx('whistle');
        await line(g, 'itch.2', 'medium', { to: fw, anim: 'beckon' });
        fw.pose('idle'); shot(g, [-3, D + 2.2, -20.5], fw, { fov: 40 });
        await fw.run([0.8, D, -21.3], { speed: 6 }); fw.place([0.8, D, -21.3]); fw.turn(sh, true); fi.place([2.6, D, -24.2, -1.2]);
        await line(g, 'itch.3', 'close', { to: sh, anim: 'bow', side: -1 });
        await line(g, 'itch.4', 'close', { to: fw, anim: 'laugh', side: 1 });
      });
    } },

    { id: 'entrance', title: 'Grand Entrance', film: [430, 453], set: 'c-hall', stage: BALL, async run(g) {
      const sh = pin(g.hero('shrek:royal', [-0.6, D, -20.6, E]));
      const fi = g.spawn('fiona:royal', [2.4, D, -20.8, -0.3]);
      const fw = g.spawn('fiddlesworth', [-2.3, D, -20.6, E], { held: 'scepter', base: 'scrub' });
      const he = g.spawn('herald', 'townsman:herald', 'herald', { held: 'scroll' });
      const G = guests(g, [[-2, 0, -6, N], [1.5, 0, -6.5, N], [3.5, 0, -5, N - 0.3], [-4, 0, -4.5, N + 0.3], [0, 0, -3.5, N]], 'clap');
      g.music('pomp', { level: 0.6 }); g.sfx('fanfare');
      await g.scene(async () => {
        move(g, [6, 6, 14], [0, 4, 2], [0, 5, -18], 3, { fov: 50 });
        const l = g.say('announce.1'); await beat(g, 1.6);
        frame(g, he, 'medium'); he.anim('present'); await l;
        g.sfx('applause'); g.call('crowd', 'cheer');
      });
      fix(g, [0.5, D + 2.2, -15.2], [-0.8, D + 1.3, -20.6], { fov: 50, keep: [sh, fw] });
      g.sfx('curtain'); g.world.enable('curtain', false); g.prop('curtain').to({ state: 1 }, 4);
      sh.emote('love'); sh.pose('idle_happy');
      chat(g, 'announce.2', () => { g.call('crowd', 'idle'); G.forEach(a => { a.pose('idle'); a.anim('gasp'); a.emote('surprise'); }); g.sfx('gasp'); g.music('none'); fi.emote('fear'); }, 'announce.3');
      await seek(g, { text: 'Guide Fiddlesworth to that itch', label: 'Ahh, relief', dur: 7, onStep() { sh.boing(0.25); }, onTick(g, s) { sh.roll = s.x * 0.12; fw.pos[2] = -20.6 + s.y * 0.3; } });
      sh.roll = 0; await hush(g);
      await g.scene(async () => {
        await line(g, 'announce.4', 'close', { from: sh }); g.shake(0.3);
        fw.pose('idle'); sh.pose('idle'); sh.emote('surprise'); sh.turn(S, true); fw.turn(S, true); fw.emote('fear');
        shot(g, [-1, D + 2.6, -23], [0, 1.5, -4], { fov: 55 }); g.sfx('record_scratch'); await beat(g, 1.4);
        g.sfx('cough', { vol: 0.5 });
        await line(g, 'announce.5', 'medium', { anim: 'wave', zoom: 1.15 });
      });
    } },

    { id: 'chaos', title: 'Chain Reaction', film: [453, 487], set: 'c-hall', stage: BALL, async run(g) {
      g.world.enable('curtain', false); g.prop('curtain').set({ state: 1 });
      const sh = g.hero('shrek:royal', [-1, D, -16.5, S]);
      const fi = g.spawn('fiona:royal', [1.8, D, -16.5, S]);
      const fw = g.spawn('fiddlesworth', [-3.6, D, -17.2, 0.5], { held: 'scepter' });
      const dk = g.spawn('donkey', [0.5, 0, -7.5, N]);
      const lady = g.spawn('lady', 'townswoman:noble', [2.5, 0, 19, N]);
      const guard = g.spawn('guard', 'knight', [5.5, 0, 18, W], { held: 'halberd' });
      const pu = g.spawn('puss', [7.5, 0, 8, W]);
      const ped = prop(g, 'ped', 'c-pedestal', [7.6, 0, 6], { size: [0.6, 1.8, 0.6] });
      const waiter = g.spawn('waiter', 'townsman:waiter', [4, 0, -6, W], { held: 'tray' });
      const plank = prop(g, 'plank', 'c-plank', [-2.6, D, -16.8], { rot: [0, E, 0], data: { len: 3 } });
      const G = guests(g, [[-7.8, 0, 0, E], [7.8, 0, -4, W], [-7.8, 0, 15, E], [7.8, 0, 20, W], [-5.5, 0, 21, N], [-3, 0, 22.5, N]]);
      for (let i = 0; i < 4; i++) g.prop('buffet' + i).show(false);
      g.call('crowd', 'hide'); g.call('aisles', 'show');
      // Keep the crowd to the side aisles so the floor is clear.
      const side = []; for (let i = 0; i < 10; i++) side.push(g.spawn('side' + i, i % 2 ? 'townswoman:noble' : 'townsman:noble', [(i % 2 ? 1 : -1) * 7.2, 0, -5 + i * 2.6, i % 2 ? W : E], { seed: i + 20, held: i % 3 ? 'goblet' : undefined }));
      await g.scene(async () => {
        shot(g, [-0.6, D + 1.1, -14.6], [-1, D + 1.0, -16.5], { fov: 35 });
        g.sfx('stretch'); sh.boing(0.8); await beat(g, 0.6);
        g.sfx('cork'); g.sfx('boing');
        shot(g, [3.5, 2.2, -5], dk, { fov: 45 });
        await toss(g, 'c-buckle', sh.at(0, 1, 0.6), dk.eye, 0.5, { arc: 0.3, scale: 2 });
        bonk(g, dk, { sfx: 'clang' }); dk.emote('pain');
        g.music('chaos', { level: 0.9 });
        dk.anim('rear_up'); shot(g, [2.6, 1.6, -10], [dk.pos[0], 1.1, dk.pos[2]], { fov: 50, single: true }); await line(g, 'chaos.1');
      });
      // Link one: Donkey careens through the party.
      take(g, dk);
      await course(g, { text: 'Steer the half-blind Donkey through the party', hint: 'Steer with {move} into the party pieces. {jump} to buck', path: [[0.5, 0, -7.5], [-3, 0, 0], [3, 0, 8], [-1, 0, 14], [2.2, 0, 17.5]], speed: 3.6, width: 3, n: 9, bad: false, good: 'c-cakestand', cam: [5.5, 3], count: 'Wrecked', anim: 'panic_run', bank: 0.35, sfx: 'crash', fx: 'food_splat', button: 'Buck',
        items: ['c-cakestand', 'c-glasses', 'c-pedestal', 'c-trolley', 'c-armour', 'c-glasses', 'c-cakestand', 'c-pedestal', 'c-trolley'].map((kind, i) => ({ u: 0.1 + i * 0.095, x: Math.sin(i * 1.9) * 2.4, kind })),
        onGet(g, m, n) { g.shake(0.25); g.sfx(m.kind === 'c-glasses' ? 'glass_break' : m.kind === 'c-armour' ? 'clang' : 'splat'); scatterProps(g, ['c-cupcake', 'c-drumstick', 'c-pie'], [m.p[0], 1, m.p[2]], 4, 3); const a = side[(n * 3) % 10]; a.anim('gasp'); a.emote('surprise'); } });
      await g.scene(async () => {
        dk.place([2.2, 0, 17.8, S]); lady.place([2.5, 0, 19, N]);
        pair(g, dk, lady, { side: 1, min: 4 }); dk.anim('rear_up');
        await line(g, 'chaos.2', null, { to: dk });
        lady.anim('shove'); await beat(g, 0.25); g.sfx('slap');
        await g.leap(dk, [5, 0, 18.2], 0.6, { arc: 0.8 });
        bonk(g, guard); floor_(g, guard); floor_(g, dk);
      });
      take(g, sh); sh.place([-1, D, -16.5, S]);
      fix(g, [1, 6, 23], [6, 1.5, 10], { fov: 55 });
      await tryQte(g, 'Fling the halberd', { action: 'attack' });
      await g.scene(async () => {
        guard.hold(null);
        const h = prop(g, 'halb', 'c-halberd', [5.5, 1.5, 18]);
        g.cam.shot({ pos: [1, 4, 14], look: h, fov: 50 }); g.sfx('whoosh_heavy');
        g.after(0.5, () => { pu.anim('dodge'); g.fx('sweat', { pos: pu.top }); });
        await g.leap(h, [7.6, 1, 6], 0.9, { arc: 1.5, spin: 3 }); h.remove();
        ped.remove(); g.sfx('clang'); g.shake(0.3);
        const v = prop(g, 'vase', 'c-vase', [7.6, 1.2, 6], { scale: 1.6 });
        g.cam.shot({ pos: [-4, 5, 4], look: v, fov: 50 });
        await g.leap(v, [2, D + 6, -16.5], 1.2, { arc: 3, spin: 2 }); v.remove();
      });
      // Link two: Fiona scrambles under the falling crockery.
      take(g, fi); sh.place([-4.5, D, -17.5, 0.6]); fw.place([-3.4, D, -18.2, 0.3]);
      fix(g, [1, D + 3, -8.5], [1, D + (g.aspect < 1 ? 1.4 : 2.2), -16.5], { fov: 55 });
      await lanes(g, { text: 'Catch the flying crockery as Fiona', at: [1, D, -16.5, N], width: 2.8, count: 8, kinds: ['c-vase', 'c-teapot', 'c-cake'], dropScale: 1.6, scales: { 'c-vase': 1.1 }, height: 6, every: 0.9, anim: 'catch', sfx: 'clink', landSfx: 'pottery_break', landFx: 'shatter' });
      await g.scene(async () => {
        fi.place([1.8, D, -16.5, S]); sh.place([-1, D, -16.5, 1.2]); fw.place([-3.8, D, -16.8, E]);
        g.fx('splash', { pos: fi.pos }); g.sfx('splash'); prop(g, 'puddle', 'c-puddle', [1.8, D, -16.5]);
        shot(g, [1, D + 2, -11.5], [0.5, D + 1, -16.5], { fov: 50 });
        fi.anim('trip'); await beat(g, 0.5); floor_(g, fi);
        await line(g, 'chaos.3', 'medium', { to: fi });
      });
      // Link three: Shrek stumbles onto the loose plank.
      take(g, sh);
      fix(g, [-1, D + 2.4, -11], [-1.5, D + 1, -16.6], { fov: 50 });
      await timing(g, { text: 'Stomp the loose plank at just the wrong moment', rounds: 1, label: 'Stumble', button: 'Stomp!', onStep() { sh.anim('trip'); } });
      await g.scene(async () => {
        sh.place([-1.3, D, -16.8, E]); plank.to({ rot: [0, E, 0.35] }, 0.15); g.sfx('wood_break'); g.sfx('boing');
        shot(g, [-2, 7, 6], fw, { fov: 55 });
        await g.leap(fw, [8.3, 5.2, -3, W], 1.3, { arc: 4, spin: 1, stay: true, clip: 'launched' });
        fw.turn(W, true); fw.stopAnim(); fw.pose('hang'); g.sfx('rip');
        await line(g, 'chaos.4', 'medium');
      });
      fw.place([8.3, 5.2, -3, W]); fw.mode = 'fixed'; fw.pose('hang');
      waiter.place([6, 0, -3.5, W]);
      fix(g, [0, 5, 3], [7, 3, -3.5], { fov: 55, keep: [fw, waiter] });
      await g.game('mash', { text: 'Wriggle until the jacket gives way', label: 'Wriggle', count: 10, sfx: 'rip', quiet: true, onStep() { fw.boing(0.4); fw.pos[1] -= 0.03; } });
      await g.scene(async () => {
        g.sfx('slide_down'); shot(g, [0, 4, 3], [6.5, 2.5, -3.5], { fov: 55 });
        await g.leap(fw, [6.2, 0, -3.4], 0.7, { arc: 0.3 }); fw.mode = 'ground'; fw.pose('idle');
        bonk(g, waiter); floor_(g, waiter); floor_(g, fw); g.sfx('crash');
        dk.stopAnim(); dk.place([2.5, 0, -6.5, 0.6]);
        for (let i = 0; i < 5; i++) toss(g, 'c-skewer', [6, 1.5, -3.5], [-3 + i * 1.5, D + 3 + (i % 2) * 2, -18.6], 1 + i * 0.1, { arc: 3, spin: 3, scale: 1.6 });
        g.sfx('fire_whoosh'); shot(g, [8, 5, 2], [0, 5, -16], { fov: 55 }); await beat(g, 1.3);
        g.sfx('fire_ignite');
        const fires = [[-3.6, D, -18.5], [3.6, D, -18.5], [-6.6, D + 1, -18.6], [6.6, D + 1, -18.6], [0, D + 8, -18.4]].map(p => blaze(g, p, 2.6));
        g.call('aisles', 'panic'); g.look('palace-night', { ambient: { color: '#ff9060', intensity: 0.9 } }, 2);
        g.emit('smoke', { pos: [0, 12, -17], scale: 4 });
        for (const a of [...G, ...side]) { a.emote('fear'); a.run([a.pos[0] * 0.3, 0, 23], { speed: 6, gait: 'panic_run' }); }
        g.sfx('scream');
        const sk = prop(g, 'sk', 'c-skewer', dk.at(0.4, 1.05, 0.75), { rot: [0, dk.yaw, 1.45], scale: 1.1 });
        shot(g, dk.at(-0.8, 1.6, 3.4), dk, { fov: 42 });
        await line(g, 'chaos.5', null, { anim: 'eat' }); g.sfx('chomp'); sk.remove();
      });
      fix(g, [0, 6, -4], [0, 6, -17], { fov: 58 });
      const crest = g.prop('crest'); wobble(g, crest, 0.08, 3); g.sfx('creak');
      await tryQte(g, 'Brace for impact!', { action: 'use' });
      await g.scene(async () => {
        shot(g, [0, 6, -2], [0, 5, -17], { fov: 58 });
        await crest.to({ pos: [0, D - 0.5, -16.8], rot: [0.3, 0, 0.2] }, 0.8, easeIn);
        g.sfx('wall_crash'); g.sfx('impact_cine'); g.shake(1); g.flash(0.4, [1, 0.8, 0.5]);
        g.fx('splinters', { pos: [0, D + 1, -16.5], scale: 4 }); g.fx('land_dust', { pos: [0, D, -15], scale: 5 });
        prop(g, 'rubble', 'c-splinters', [0, D, -16], { scale: 2.5 });
        scatterProps(g, ['c-cake', 'c-ham', 'c-pie', 'c-chair'], [0, D + 1, -16], 10, 8, { arc: 4, scale: 1.5 });
        g.leap(sh, [-2, 0, -8], 1, { arc: 2, clip: 'launched' }); g.leap(fi, [1.5, 0, -8.5], 1, { arc: 2, clip: 'launched' });
        await beat(g, 1.1);
        floor_(g, sh); floor_(g, fi); sh.effect('soot', 0.8); fi.effect('soot', 0.8);
        g.music('none'); g.sfx('cymbal');
        shot(g, [0, 2.5, -3], [0, 0.6, -8.3], { fov: 50 }); await beat(g, 1.2);
        g.sfx('clink', { vol: 0.6 }); await beat(g, 0.6);
        await end(g, 0.3);
      });
    } },
  ],
});
