import lines from './lines/triplets.js';
import { chapter, sit, lie, stand, pin, fly, react, idle, wander, circle, hop, glide, prop, breakables, toss, pop, wobble, holdProp, chat, hush, quip, shot, move, frame, line, scene, intro, fix, unfix, beat, tryQte, mustQte, go, act, extra, trail, end, card, staged, take, pair, say, facing, local, yawTo, N, S, E, W } from './lib/kit.js';
import { timing, fling, seek, stance } from './lib/games.js';
import { spline } from '../../core/math.js';
import { SLIDE, POOL } from './sets/swamp.js';

const CAM = { cam: { dist: 4.4 } }, NIGHT = { variant: 'night' };
const NAMES = ['fergus', 'farkle', 'felicia'];
const trips = (g, spots, o = {}) => NAMES.map((n, i) => g.spawn('b' + (i + 1), 'baby:' + n, spots[i], { name: n[0].toUpperCase() + n.slice(1), scale: 1.25, face: 'grin', ...o }));
const hold = (b, who, side = 0) => { b.stop(); delete b.data.seat; b.attach(who, [side * 0.35, who.height * 0.5, 0.6], { base: 'carried', socket: side ? null : 'carry' }); who.pose('hold_baby'); return b; };
const put = (b, at, base = 'idle') => { b.attach(null, null, { base }); b.mode = at[1] > 0.05 ? 'fixed' : 'ground'; b.place(at); b.pose(base); if (base.startsWith('sit')) b.data.seat = 0; return b; };
const brood = (g, spots) => spots.map((p, i) => fly(g, 'dr' + i, 'dronkey:' + ['coco', 'peanut', 'bananas'][i % 3], p));
const burp = (g, a, k = 1) => { a.anim('burp'); g.sfx('burp', { rate: 1.5 / k, vol: 0.8 }); g.fx('burp', { actor: a, scale: k }); };

export default chapter({
  id: 'triplets', lines, sets: ['c-swamp', 'c-hut'], cast: ['shrek', 'shrek:muddy', 'shrek:nightshirt', 'fiona', 'fiona:nightgown', 'baby:fergus', 'baby:farkle', 'baby:felicia', 'donkey', 'puss', 'puss:diaper', 'dronkey', 'dragon', 'lillian', 'dwarf:nanny'],
  beats: [
    { id: 'breakfast', title: 'Breakfast of Champions', film: [4828, 4859], set: 'c-swamp', async run(g) {
      g.hero('shrek', 'porch').show(false); g.music('fairytale', { level: 0.5 });
      await intro(g, 'intro.1', { pos: [-14, 12, 34], look: [0, 6, -14], to: { pos: [-2, 3, 8], look: [0, 3, -12] } }, { pad: 1 });
      await g.cut('c-hut', { out: 0.5 });
      const sh = g.hero('shrek', [-2, 0, 0, W], CAM);
      const fi = sit(g.spawn('fiona', 'chairL', { face: 'smile' }), 0.7);
      const [b1, b2, b3] = trips(g, [[-1, 0, -1.5], [1.5, 0, 0], [0.5, 0, 2.5]]);
      const roam = [b1, b2, b3].map(b => wander(g, b, [0.5, 0, 0.5], 2.5, { speed: 1 }));
      const gourd = prop(g, 'gourd', 'c-gourd', [-4.9, 0.95, 1.4], { scale: 1.5 });
      const ing = { slug: [[-6.2, 0, -3], [-7.3, 1.05, -3.2], 'c-slug', 'slug juice'], eye: [[5.5, 0, -4.4], [5.5, 1.4, -5.3], 'c-eyeball', 'eyeballs'], worm: [[4.3, 0, 3.2], [5.6, 0.8, 3.6], 'c-worm', 'a pinch of worm'] };
      const map = {};
      for (const [k, [at, p, kind, label]] of Object.entries(ing)) { ing[k].push(prop(g, k, kind, p, { scale: 2 })); map[k] = { at, label: 'Grab ' + label }; }
      extra(g, [0, 0, -3.8], 'Warm your hands', async () => { g.toast('No schedule. No crown. Bliss.'); sh.anim('yawn'); });
      extra(g, [2, 0, 2.2], 'Tidy the blocks', async () => { g.sfx('baby_laugh'); g.toast('Farkle knocks them straight over again.'); });
      await g.useAll(map, { text: 'Gather ingredients for the babies\' breakfast', count: 'Ingredients', r: 2, each: async k => { sh.anim('pickup', { speed: 1.5 }); ing[k][4].remove(); g.sfx('squelch'); if (k === 'worm') g.toast('Extra wriggly.'); } });
      await act(g, 'table', 'Mix the shake', 'Mix breakfast at the table');
      sh.place([-3.8, 0, 1.3, W]);
      fix(g, [-6.8, 2.4, 3.2], [-4.4, 1.4, 1.3], { fov: 50, tall: 1 });
      chat(g, 'breakfast.1');
      await g.game('sequence', { text: 'Mix the ogre shake', steps: ['attack', 'jump', 'heavy', 'attack', 'attack'], labels: { attack: 'Shake', jump: 'Pour', heavy: 'Squish' }, quiet: true,
        onStep(g, i, ok) { sh.anim('use', { dur: 0.4 }); wobble(g, gourd, 0.3, 0.3); g.sfx(ok ? ['squelch', 'pour', 'splat'][i % 3] : 'boing'); g.fx(ok ? 'goo' : 'stink', { pos: [-4.9, 1.5, 1.4], scale: 0.6 }); } });
      gourd.remove(); sh.hold('gourd'); unfix(g); await hush(g);
      await act(g, [-1.6, 0, -2.2], 'Bring Fiona the bottle', 'Take breakfast to Fiona');
      roam.forEach(f => f());
      await g.scene(async () => {
        sh.place([-1.2, 0, -2.2, -1.9]); sh.hold(null); sh.anim('give'); fi.hold('gourd');
        shot(g, [0.5, 2.2, 0.8], [-2.2, 1.2, -3], { fov: 50 });
        await line(g, 'breakfast.2', null, { to: b2 });
        for (const [b, s] of [[b2, -0.25], [b3, 0.25]]) { b.stop(); await g.leap(b, fi.at(s, 0.85, 0.4), 0.5, { arc: 0.6, stay: true }); b.yaw = fi.yaw; b.data.seat = 0; b.pose('sit_floor'); }
        b1.place([-0.6, 0, -1.4, -2.4]);
        shot(g, [-1.6, 1.2, -0.4], b1, { fov: 40 }); await line(g, 'breakfast.3', null, { to: sh, anim: 'cheer_once' });
        hold(b1, sh); await line(g, 'breakfast.4', 'medium', { from: fi });
        g.fx('hearts', { pos: [-2, 2, -3] }); g.sfx('aww');
        move(g, [0.5, 2, 0.5], [1.5, 2.6, 2.5], [-2.2, 1.2, -3], 3, { fov: 50 }); await beat(g, 2.5);
      });
    } },

    { id: 'chores', title: 'Full House', film: [4859, 4896], set: 'c-hut', async run(g) {
      const sh = g.hero('shrek', [0, 0, 0, S], CAM), fi = g.spawn('fiona', [-1.5, 0, -1, 0.4]), door = g.prop('door');
      const [b1, b2, b3] = trips(g, [[1, 0, 1], [-0.5, 0, 1.5], [2, 0, -1]]);
      const dk = g.spawn('donkey', [0.5, 0, 8.5, N]), pu = g.spawn('puss', [-0.6, 0, 8, N]), qu = g.spawn('lillian', [0, 0, 10, N]);
      const dr = pin(g.spawn('dragon', [0, -2.2, 14, N], { scale: 0.6 }));
      const kids = brood(g, [[0, 1.5, 9], [0.8, 2, 9.5], [-0.8, 1.8, 9.5], [0.3, 2.4, 10]]);
      g.secret('nook', 'secret');
      g.music('party', { level: 0.6 });
      await g.scene(async () => {
        sh.place([-2.2, 0, 1.5, 0.6]); shot(g, [1.2, 2, 0.2], [0, 1.3, 6], { fov: 55 }); g.sfx('door_open'); await door.to({ state: 1 }, 0.5);
        dk.walk([0.8, 0, 3.5, N]); pu.walk([-1, 0, 3.8, N]);
        await line(g, 'chores.1', null, { to: sh });
        kids.forEach((d, i) => { circle(g, d, [0, 0, 0], 3 + i * 0.4, { up: 3.3 + (i % 2) * 0.4, speed: 1 + i * 0.2, phase: i * 1.6 }); });
        g.sfx('wings'); g.sfx('dragon_roar', { vol: 0.25, rate: 1.4 }); qu.walk([1.5, 0, 2]);
        shot(g, [3, 3, 4], [0, 1.5, -1], { fov: 60 }); sh.anim('facepalm'); await beat(g, 1.8);
      });
      door.set({ state: 0 }); dr.remove();
      kids.forEach((d, i) => { if (d.mode !== 'fixed') circle(g, d, [0, 0, 0], 3 + i * 0.4, { up: 3.3 + (i % 2) * 0.4, speed: 1 + i * 0.2, phase: i * 1.6 }); });
      // First nappy.
      qu.place('chairR'); sit(qu, 0.7); dk.place([2.5, 0, -1, W]); pu.place([-2.5, 0, 3.5, 1]); fi.place([1.5, 0, 3.5, E]);
      put(b1, [4.6, 0.98, 5.4, E], 'lie'); put(b2, [1.4, 0, -1, E], 'sit_floor'); put(b3, [-1.8, 0, 3.5, W]);
      await act(g, 'change', 'Change Fergus', 'Change your first nappy');
      sh.place([4.6, 0, 4.2, S]);
      sh.place([3.9, 0, 4.3, 0.6]); fix(g, [6.6, 2.8, 3.4], [4.4, 1.3, 5], { fov: 50, tall: 1 });
      chat(g, 'chores.2');
      await timing(g, { text: 'Fold, tuck and pin', rounds: 3, label: 'Nappy technique', button: 'Fold', onStep(g, i, ok) { sh.anim('use', { dur: 0.4 }); g.sfx(ok ? 'cloth' : 'stretch'); b1.boing(0.4); } });
      await hush(g);
      await g.scene(async () => {
        fi.place([2, 0, 2.6]); shot(g, [5.5, 2.6, 0.5], [3, 1.3, 3.6], { fov: 55 }); g.sfx('stretch'); g.sfx('boing');
        delete b1.data.seat; b1.pose('cheer'); fi.turn(sh, true);
        await g.leap(b1, fi.at(0, 1, 0.6), 0.8, { arc: 1.5, spin: 2 }); hold(b1, fi); g.sfx('baby_laugh');
        await line(g, 'chores.3', 'medium', { to: sh });
        sh.anim('shrug'); put(b2, [2.4, 0, 2.6, 0.5]); await line(g, 'door.5', 'close', { anim: 'cheer_once' });
      });
      // Juggle the household.
      put(b1, [5.6, 0.6, 3.6, -1.8], 'cheer'); put(b3, qu.at(0, 0.85, 0.4), 'sit_floor'); b3.yaw = qu.yaw; put(b2, [-1.9, 0, 3.4, W], 'tug');
      pu.place([-2.6, 0, 3.4, W]); pu.pose('tug'); dk.place([1.2, 0, -1.2, W]); fi.place([-3.6, 0, 0, E]);
      const jobs = [
        { at: [4.3, 0, 3.2], label: 'Bathe Fergus', anim: 'use', l: null, f: () => { g.fx('splash', { pos: b1.pos }); g.sfx('splash'); b1.boing(0.5); } },
        { at: [-1.5, 0, 2.8], label: 'Free Puss\'s tail', anim: 'pickup', l: 'chores.4', f: () => { g.sfx('meow'); b2.boing(0.5); pu.anim('hiss'); } },
        { at: [1.8, 0, -2.2], label: 'Check on Granny', anim: 'give', l: 'chores.6', f: () => { hop(g, b3, 0.4); g.sfx('boing'); } },
        { at: [0.6, 0, -0.4], label: 'Join Donkey\'s peekaboo', anim: 'cheer_once', l: 'chores.5', f: () => { dk.anim('rear_up'); g.sfx('baby_laugh'); } },
        { at: [-3, 0, 0.6], label: 'Hand Fiona a bottle', anim: 'give', f: () => { toss(g, 'c-gourd', sh.chest, fi.chest, 0.4, { arc: 0.6 }); fi.anim('catch'); } },
      ];
      const said = new Set();
      await g.game('juggle', { text: 'Keep the whole household happy', spots: jobs.map(({ at, label, anim }) => ({ at, label, anim })), dur: 32, rate: 0.13, label: 'Chores', missSfx: 'baby_cry', missFx: 'stink', sfx: 'giggle',
        onStep(g, i, ok) { const j = jobs[i]; if (!ok) return; j.f(); if (j.l && !said.has(j.l)) { said.add(j.l); chat(g, j.l); } } });
      for (const j of jobs) if (j.l && !said.has(j.l)) { said.add(j.l); chat(g, j.l); }
      await hush(g, 12);
      await g.scene(async () => {
        sh.place([0.5, 0, -0.5, 2.4]);
        shot(g, [0.8, 1.8, -1.2], [2.8, 1.2, -3.5], { fov: 45 });
        hop(g, b3, 0.4); await beat(g, 0.6); g.sfx('squelch'); g.fx('goo', { pos: qu.chest }); qu.effect('wet', 1);
        await line(g, 'chores.7', null, { to: b3 });
      });
    } },

    { id: 'door', title: 'A Knock at the Door', film: [4896, 4906], set: 'c-hut', async run(g) {
      const sh = g.hero('shrek', [-2, 0, -1.5, 0.6], CAM), fi = g.spawn('fiona', [-2.5, 0, 0, 0.8]), door = g.prop('door');
      const [b1, b2, b3] = trips(g, [[-1, 0, 1], [1, 0, 0], [2, 0, 1.5]]);
      const dk = lie(g.spawn('donkey', [1.5, 0, 2.5, W]), 0.05); dk.hold('gourd');
      const nanny = g.spawn('nanny', 'dwarf:nanny', 'outside', { name: 'Nanny Dwarf' });
      g.music('mischief', { level: 0.5 }); g.sfx('knock'); g.after(1.5, () => g.sfx('knock'));
      await act(g, dk, 'Confiscate the bottle', 'Someone is at the door. First, deal with Donkey', { r: 2.2 });
      await g.scene(async () => {
        shot(g, [1.2, 2.2, 5.4], [1, 0.9, 2.4], { fov: 55 }); sh.place([-0.2, 0, 2.2, E]);
        await line(g, 'door.1', null, { to: dk }); dk.hold(null); sh.hold('gourd'); g.sfx('cork'); stand(dk);
        await line(g, 'door.2', null, { to: sh });
      });
      stand(dk); dk.hold(null); sh.hold('gourd');
      await act(g, 'door', 'Answer the door', 'Answer the door');
      await g.scene(async () => {
        sh.place([-1.3, 0, 4.8, 0.45]); dk.place([2.4, 0, 2, -0.5]); g.sfx('door_open');
        shot(g, [1, 2.2, 2.2], [0, 1.1, 7.4], { fov: 50 }); await door.to({ state: 1 }, 0.5);
        shot(g, [0.4, 1.6, 5.4], nanny, { fov: 45 }); await line(g, 'door.3', null, { to: sh });
      });
      sh.place([-1.3, 0, 4.8, 0.45]); dk.place([2.4, 0, 2, -0.5]); door.set({ state: 1 });
      fix(g, [1.2, 2.4, 2], [-0.3, 1.2, 7], { fov: 50, tall: 1 });
      await mustQte(g, 'Offer the nanny a bottle', { action: 'attack' });
      await g.scene(async () => {
        shot(g, [1, 2.2, 2.4], [-0.3, 1.2, 7], { fov: 50 }); sh.hold(null); sh.anim('throw');
        await toss(g, 'c-gourd', sh.chest, nanny.eye, 0.4, { arc: 0.4 }); nanny.hold('gourd'); nanny.emote('surprise'); g.sfx('cork');
        shot(g, [0.9, 2, 7.2], sh, { fov: 45 }); await line(g, 'door.4', null, { to: nanny }); shot(g, [1, 2.2, 2.4], [0, 1.4, 6], { fov: 50 });
        g.sfx('door_slam'); await door.to({ state: 0 }, 0.2); g.shake(0.3);
        react([b1, b2, b3], 'cheer_once'); g.sfx('baby_laugh'); await beat(g, 1);
      });
      await g.fadeOut(0.5);
    } },

    { id: 'mud', title: 'The Mud Slide', film: [4906, 4916], set: 'c-swamp', async run(g) {
      const T = SLIDE[0], y0 = yawTo(SLIDE[0], SLIDE[1]), at = (r, f, u = 0) => [...local(T, y0, r, u, f), y0];
      const sh = pin(g.hero('shrek', at(-1.5, -2))); const fi = pin(g.spawn('fiona', at(1.5, 0)));
      const kids = trips(g, [at(1, 2), at(2.2, 2.5), at(0, 3)], { mode: 'fixed', scale: 1.5 });
      g.music('party', { level: 0.6 });
      await g.scene(async () => {
        shot(g, at(2, 8, 1.5), at(0, 0, 1.2), { fov: 50 });
        await line(g, 'mud.1', 'medium', { to: sh, anim: 'cheer_once' });
        kids.forEach((k, i) => { k.pose('slide'); glide(g, k, spline(SLIDE, 0.06 + i * 0.01), 2.5, { stay: true }); });
        g.fx('mud_splat', { pos: at(0, 3) }); g.sfx('squelch');
        shot(g, at(-3, 12, 0.5), kids[2], { fov: 45 }); await g.say('mud.3');
        await line(g, 'mud.2', 'low', { anim: 'fist_pump' });
      });
      // The babies slide ahead of Daddy.
      let u = 0;
      const stop = g.every(dt => kids.forEach((k, i) => { const v = Math.min(1, u + 0.05 + i * 0.015), a = spline(SLIDE, v), b = spline(SLIDE, Math.min(1, v + 0.005)); const y = yawTo(a, b); k.pos = local(a, y, (i - 1) * 2.2, 0, 0); k.yaw = y; k.base = 'slide'; }));
      let spray = 0;
      await g.game('steer', { text: 'Slide down the mud run!', hint: 'Steer with {move}, {jump} for a belly-flop boost', path: SLIDE, speed: 11, width: 3.2, gates: 12, obstacles: 9, obstacle: 'c-stump', anim: 'slide', label: 'Boost', count: 'Rings', camDist: 7, camHeight: 3.4, hitSfx: 'splat',
        onTick(g, s, dt) { u = s.u; if ((spray -= dt) <= 0) { spray = 0.35; g.fx('mud_splat', { pos: sh.at(0, 0.2, 0.8), scale: 0.8 }); } if (s.u > 0.3 && sh.costume !== 'muddy') sh.wear('muddy'); },
        onStep(g, i, ok) { if (ok && i % 5 === 0) g.sfx('baby_laugh'); if (!ok) g.fx('mud_splat', { pos: sh.chest, scale: 1.5 }); } });
      stop();
      await g.scene(async () => {
        sh.wear('muddy'); sh.effect('mud', 1);
        const [X, , Z] = POOL;
        sh.place([X - 1, 0, Z, W]); fi.place([X - 1, 0, Z + 2.2, W]); fi.effect('mud', 0.6);
        kids.forEach((k, i) => { k.place([X + 1.5 + i, 0, Z - 1.5 + i * 1.6, W]); k.pose('cheer'); k.effect('mud', 1); });
        g.fx('mud_splat', { pos: [X, 0.5, Z], scale: 3 }); g.sfx('splash_big'); g.shake(0.4);
        shot(g, [X - 9, 3, Z + 4], [X, 1, Z], { fov: 50 }); await beat(g, 1.8);
        sh.turn(fi, true); fi.turn(sh, true); g.music('tender', { level: 0.5 });
        shot(g, [X - 4, 2, Z - 0.5], fi, { fov: 42 }); await line(g, 'mud.4', null, { to: sh }); shot(g, [X - 4, 2.1, Z + 2.8], sh, { fov: 42 }); await line(g, 'mud.5', null, { to: fi });
        pair(g, sh, fi, { yaw: W, min: 6.5, down: 0.5 }); sh.anim('laugh'); fi.anim('laugh'); g.fx('hearts', { pos: [X - 1, 2.4, Z + 1] }); await beat(g, 2);
        await g.fadeOut(0.6);
      });
    } },

    { id: 'evening', title: 'Professionals', film: [4916, 4935], set: 'c-hut', stage: NIGHT, async run(g) {
      const sh = pin(g.hero('shrek', [0.9, 0, 0.5, N], CAM)), fi = pin(g.spawn('fiona', [-0.9, 0, 0.5, N]));
      prop(g, 'bench', 'c-table', [0, 0, -0.7], { data: { w: 3.2, d: 1.1, cloth: '#8a8a60' }, scale: 1.1 });
      const [b1, b2, b3] = trips(g, [[0.9, 0.9, -0.7, E], [-0.9, 0.9, -0.7, E], [0, 0.9, -0.7, E]], { mode: 'fixed', base: 'lie', data: { seat: 0 } });
      const pu = g.spawn('puss', [2.6, 0, -0.5, W]);
      g.music('party', { level: 0.5 });
      await g.scene(async () => { shot(g, [0, 2.6, -4], [0, 1.4, 0], { fov: 50 }); await line(g, 'evening.1', null, { to: sh }); });
      fix(g, [0, 3.6, -4.6], [0, 0.7, 0], { fov: 55, tall: 1.1 });
      await g.game('rhythm', { text: 'Change nappies in perfect unison', music: 'party', beats: 16, lanes: 2, labels: { attack: 'Fold', jump: 'Pin' }, pattern: [1, 2, 1, 2, 1, 1, 2, 0],
        onStep(g, i, ok) { const c = i % 2 ? 'use' : 'give'; fi.anim(c, { dur: 0.4 }); if (ok) { sh.anim(c, { dur: 0.4 }); g.sfx('cloth', { vol: 0.5 }); [b1, b2, b3][i % 3].boing(0.4); } else { sh.anim('shrug', { dur: 0.4 }); } } });
      await g.scene(async () => {
        g.fx('poof', { pos: [0, 1.2, -0.7], scale: 1.5 }); g.sfx('poof');
        hold(b3, fi); put(b1, [2.5, 0, 1.5, -2]); put(b2, [-2.5, 0, 1.5, 2]);
        pu.wear('diaper'); hold(pu, sh); pu.emote('angry');
        shot(g, [0, 2, -3.5], [0, 1.5, 0.5], { fov: 50 }); await beat(g, 1);
        shot(g, [1.2, 1.7, -1.6], pu, { fov: 40 }); await g.say('evening.2');
        fi.anim('laugh'); sh.anim('laugh'); await beat(g, 1);
      });
      g.prop('bench').remove(); put(pu, [3, 0, 2, W]); pu.pose('arms_crossed');
      sh.place([-3, 0, 1, E]); fi.place([2, 0, 0, W]); put(b2, fi.at(0, 0.3, 0.6), 'sit_floor');
      fix(g, [-5.5, 3, 3.5], [2, 1.3, 0], { fov: 55, tall: 1 });
      await fling(g, { text: 'Toss the bottles to Fiona', targets: [fi.at(0.5, 1.8, 0.3), fi.at(-0.5, 1.4, 0.3), fi.at(0, 2.2, 0.3)], kind: 'c-gourd', scale: 1.6, fx: 'sparkle', sfx: 'cork', count: 'Bottles', onHit() { fi.anim('twirl'); } });
      const d = pin(g.spawn('dr', 'dronkey:bananas', [1.6, 0, -3, -1.9]));
      await g.scene(async () => {
        sh.place([-1, 0, -1.5, 0.3]); fi.place([0.8, 0, -1.8, -0.3]); hold(b1, sh); put(b2, [2.4, 0, -3.2, W]);
        shot(g, [0, 2, 2.5], [0, 1.4, -1.6], { fov: 50 });
      });
      fix(g, [0, 2.2, 2.8], [0, 1.4, -1.6], { fov: 50, tall: 1 });
      await g.game('rhythm', { text: 'Pat Fergus on the back', bpm: 90, beats: 6, label: 'Pat', pattern: [1, 1, 1, 0], quiet: true, onStep(g, i, ok) { if (ok) { b1.boing(0.3); g.sfx('slap', { vol: 0.3 }); } } });
      await g.scene(async () => {
        shot(g, [0, 2, 2.5], [0, 1.4, -1.6], { fov: 50 });
        burp(g, b1, 1.2); await beat(g, 0.8); await g.say('evening.3'); burp(g, b3, 1); await beat(g, 0.8);
        shot(g, [-1, 1.6, -0.5], [1, 0.8, -4.5], { fov: 55 });
        g.sfx('fart', { rate: 1.4 }); g.fx('fart', { pos: b2.pos }); await beat(g, 0.5);
        d.anim('breathe_fire'); g.fx('fire_breath', { pos: d.eye, to: [0, 0.8, -5.4] }); g.sfx('fire_whoosh'); g.flash(0.4, [1, 0.6, 0.2]);
        const f = g.emit('fire', { pos: [0, 0.2, -5.3], scale: 2.5 }); await beat(g, 1.5); f.stop();
        shot(g, [0, 2, 2.5], [0, 1.6, -1.6], { fov: 45 }); sh.emote('surprise'); fi.emote('surprise'); await beat(g, 0.8); sh.anim('laugh'); fi.anim('laugh'); await beat(g, 1.2);
      });
    } },

    { id: 'bedtime', title: 'Happily, Messily', film: [4935, 4967], set: 'c-hut', stage: NIGHT, async run(g) {
      const sh = g.hero('shrek', [9.4, 0, 0.5, N], CAM), fi = g.spawn('fiona', [10.8, 0, -1.6, N]);
      const kids = trips(g, [9.2, 10, 10.8].map(x => [x, 0.57, -2.9, S]), { mode: 'fixed', base: 'lie', data: { seat: 0 }, face: 'sleep' });
      g.music('lullaby', { level: 0.5 });
      await act(g, [9.4, 0, -1.7], 'Tuck them in', 'Tuck the triplets into bed');
      sh.place([9.4, 0, -1.7, N]);
      fix(g, [10, 3.2, -0.6], [10, 0.8, -2.9], { fov: 50, tall: 1 });
      sh.show(false); fi.show(false);
      await seek(g, { text: 'Hum them gently to sleep', label: 'Sleepy', dur: 4, drift: 0.3, sfx: 'chime', onStep() { g.fx('zzz', { pos: g.rand.pick(kids).top, scale: 0.5 }); } });
      sh.show(true); fi.show(true);
      await g.scene(async () => {
        shot(g, [10, 2.4, -0.2], [10, 1, -2.8], { fov: 50 }); await g.say('bed.1');
        sh.place([9.5, 0, 0.6, E]); fi.place([11, 0, 0.6, W]);
        shot(g, [11.6, 2, 2.8], sh, { fov: 42 }); await line(g, 'bed.2', null, { to: fi }); shot(g, [9, 1.9, 2.9], fi, { fov: 42 }); await line(g, 'bed.3', null, { to: sh });
        await g.fadeOut(0.6);
        sh.wear('nightshirt'); fi.wear('nightgown'); sh.place('bedL'); fi.place('bedR'); lie(sh, 0.85); lie(fi, 0.85); sh.emote('sleep'); fi.emote('sleep');
        move(g, [9.5, 3.4, 2.5], [10, 3, 2], [13, 1, 0], 4, { fov: 50 });
        await g.fadeIn(0.6); g.sfx('snore'); g.fx('zzz', { actor: sh }); g.fx('zzz', { actor: fi }); await beat(g, 1.5); g.sfx('snore', { rate: 1.3 }); await beat(g, 1.8);
      });
      await g.cut('c-swamp', { ...NIGHT, out: 0.8 });
      g.hero('shrek', 'porch').show(false);
      await g.scene(async () => {
        move(g, [2, 3, -2], [-3, 9, 30], [0, 4, -14], 12, { fov: 50, aperture: 0, linear: true });
        await beat(g, 1); g.sfx('baby_cry', { vol: 0.5 }); await beat(g, 1.8);
        await g.say('night.1'); await beat(g, 1);
        g.music('title', { level: 0.6 });
        await g.say('night.2');
        await card(g, 'The End', 'Happily, messily, ever after', 4);
        await end(g, 1.5);
      });
    } },
  ],
});
