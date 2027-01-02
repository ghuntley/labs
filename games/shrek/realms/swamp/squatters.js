import lines from './lines/squatters.js';
import { SWAMP, clearAway, fixedCam, lens, lensAt, lensOf, tmp } from './common.js';
import { FIRE, MX, MZ, PI, at, bearTorch, broom, edge, evictions, extras, flyby, form, frame, herd, lit, onCrowd, onShrek, pitch, rally, rank, scan, setOff, squatters, throughCrowd, throng } from './camp.js';
import { G, beat, chapter, chat, crowd, during, each, film, fixed, flat, frameAll, frameOn, go, here, lie, makeWay, mix3, onFace, open, persuade, press, prop, rel, scene, sit, stand, swat, swing, talk } from './kit/index.js';

const IN = { kit: 'stroll', cam: { dist: 3.6 } };
const LAMP = { preset: 'side', from: [-2.4, 2.1, -4.1], angle: 65, elevation: 25 };
const mice = g => [[2.75, 0.5], [3.3, 0.4], [3.75, 0.3]].map(([x, z], i) => fixed(g, 'mouse', [x, 1.0, z, -1.57], { id: 'm' + i, h: 0.4 }));

export default chapter('squatters', lines, 'shrek donkey mouse dwarf snowwhite wolf pinocchio pig:bricks pig:straw pig:sticks witch bear:baby bear:mama bear:papa piper peterpan fairy cinderella critter:rat', [
  scene('noise', 'Noises in the Night', [726, 824], 'swamp-hut/guests', async g => {
    const s = sit(g.hero('shrek', 'chair', IN), 'chair', 0.58);
    const M = mice(g); prop(g, 'scraps', 'hp_scraps', [3.3, 1.0, 0.4, 0], [2, 0.4, 1.2]);
    open(g, 'sneaky');
    await film(g, async () => {
      g.sound('squeak'); g.sound('thud');
      lensAt(g, 'chair', [-0.4, 1.4, 4.2], [-0.3, 1.35, 0], 34, { on: s, wide: 3, back: 1.3, push: 0.1, dur: 4, light: LAMP });
      await g.say('noise.1');
      // the voice comes through the window
      lens(g, [2.2, 1.8, 2.0], [4.6, 2.1, 4.4], 34, { light: false, push: 0.08, dur: 2 });
      await g.say('noise.2', { vo: true });
      stand(s, 'chairBy'); s.turn('table', true); frameOn(g, s, 'close', { ang: 0.4, light: 'side' });
      await g.say('search.1');
    });
    await g.games.search({ text: 'Find out who is in your house', spots: {
      shelf: { at: 'hide1', label: 'Check the shelf', do: () => { g.sound('clang'); g.toast('Just your good crockery. Rattling.'); } },
      chest: { at: 'hide2', label: 'Check the chest', do: () => { g.sound('creak'); g.toast('Empty. Suspiciously empty.'); } },
      table: { at: 'tableBy', label: 'Check the table', right: true },
    } });
    // down at mouse height on the tabletop
    await film(g, async () => {
      s.place([1.3, 0, 1.6], 2.2); M[0].turn(0.9, true); M[1].turn(-0.9, true); M[2].turn(-0.3, true);
      lens(g, [2.9, 1.4, 2.1], [3.1, 1.22, 0.4], 32, { on: [M[0], M[1]], hold: false, wide: 1.4, push: 0.12, dur: 5, light: { preset: 'three', ev: -0.4 } });
      await g.say('mice.1');
      await talk(g, 'mice:2-', { cams: {
        'mice.2': onFace('medium', { abs: -0.3, fixed: true, zoom: 1.25, top: 0.36, light: { preset: 'three', ev: -0.4 } }),
        'mice.3': () => { M[2].pose('lie'); lens(g, [3.5, 1.8, 1.5], [3.75, 1.1, 0.25], 36, { on: M[2], hold: false, light: { preset: 'soft', ev: -0.4 } }); },
      } });
      M[2].pose(null);
    });
    await here(g, () => during(g, 'grab:1-4', () => swat(g, { targets: M, need: 5, move: (t, b, i) => [b[0] + Math.sin(t * 1.5 + i * 2) * 0.4, b[1], b[2] + Math.cos(t * 1.2 + i) * 0.25],
      text: 'Keep grabbing the mice with {hit}', button: 'Grab', hitSound: 'squeak', radius: 0.2, botEvery: 1.6, fxScale: 0.3,
      onHit: (g, i) => { M[i].play('startle'); const h = s.nearHand(M[i].pos); s.touch(h, M[i], 'back'); g.after(0.5, () => s.touch(h, null)); } })),
    { before: async () => { await go(g, s, [3.0, 0, -0.8], { max: 2, direct: true }); s.turn([3.1, 0, 0.4], true); }, cam: lensOf(g, [2.8, 2.1, 2.8], [3.2, 1.4, 0.2], 40, { wide: 2.4, back: 1.3, subject: [s, ...M], light: 'three' }) });
    s.touch('both', null);
    each(M, m => { m.speed = 0; m.turn(s); });
    await chat(g, 'grab.5', { cams: { 'grab.5': onFace('bust', { ang: 0.35, lift: -0.4, zoom: 1.1, light: { preset: 'hard', ev: -0.3 } }) } });
  }),

  scene('guests', 'Uninvited Guests', [824, 847], 'swamp-hut/guests', async g => {
    const s = g.hero('shrek', [-0.6, 0, 1.4, 1.8], IN);
    prop(g, 'coffin', 'hp_coffin', [3.4, 1.0, 0.4, -1.57], [1, 0.9, 2.4]);
    lie(fixed(g, 'snowwhite', [3.35, 1.0, 0.4, -1.57]), null, 0.3, 'sleep');
    const dw = crowd(g, 'dwarf', [[2.5, 1.6, 3.14], [4.4, 1.6, 3.14], [2.4, -0.8, 0], [4.4, -0.8, 0], [5.2, 0.4, -1.57]].map(([x, z, y]) => [x, 0, z, y]), { ids: ['dw0'], prefix: 'dw' });
    const wolf = sit(g.add('wolf', 'bed'), rel(g, 'bed', 0, -0.75), 0.62);
    g.music('whimsy'); g.sound('thud'); g.shake(0.3);
    await g.reach([0.9, 0, 0.9], { text: 'See what landed on your table', r: 1.2 });
    await film(g, async () => {
      s.place([1.5, 0, -0.9]); s.turn([3.4, 0, 0.6], true); each(dw, a => a.turn(s, true));
      await talk(g, 'dwarves', { cams: {
        // Shrek in the foreground, the coffin and its bearers beyond
        'dwarves.1': fixedCam([0.9, 1.9, 3.6], [2.9, 1.15, 0.0], 42, { on: s, subject: [s, dw[0]], wide: 4, back: 1.2, push: 0.06, dur: 4, light: 'three' }),
        'dwarves.2': () => { dw[0].place([1.7, 0, 1.3]); dw[0].turn(s, true); s.turn(dw[0], true); frameOn(g, dw[0], 'medium', { toward: s, ang: 0.55, lift: 0.5, zoom: 1.2, fixed: true }); },
        'dwarves.3': onFace('close', { ang: 0.3, light: 'side' }),
      } });
    });
    await g.use('bedBy', 'Look in your bed', { text: 'Who is in your bed?' });
    await film(g, async () => {
      s.place(rel(g, 'bed', -0.9, 2.6, 'back')); s.turn(wolf, true);
      lensAt(g, 'bed', [-0.3, 2.0, 4.4], [0, 1.2, -0.4], 38, { on: [wolf], subject: [wolf, s], wide: 3, light: 'soft' });
      await beat(g, 0.9);
      frameOn(g, wolf, 'close', { ang: 0.3, lift: 0.2, zoom: 1.1, fixed: true, light: { preset: 'three', ev: -0.3 } });
      await g.say('wolf.1'); await beat(g, 0.4);
    });
    const bed = [...wolf.pos];
    await during(g, 'drag', async () => {
      await here(g, async () => {
        wolf.pose('lie'); s.touch('both', wolf, 'hand');
        await g.games.tug({ text: 'Haul the wolf out of bed! Tap {use}', label: 'Heave', button: 'Haul', pull: 0.2, onUpdate: st => { wolf.pos = mix3(bed, G(g, rel(g, 'bed', 0, 1.6)), st.p * 0.8); } });
        s.touch('both', null);
      }, { before: async () => { await go(g, s, rel(g, 'bed', -0.8, 1.9), { max: 1.5, direct: true }); s.turn(wolf, true); }, pose: 'pull',
        cam: () => lensAt(g, 'bed', [1.0, 2.6, 5.0], [0, 1.2, 1.0], 40, { on: [s, wolf], wide: 3.4, blend: 0.4 }) });
      stand(wolf, rel(g, 'bed', 0.3, 1.9)); wolf.follow(s, { gap: 1 });
      await g.use('doorOut', 'Throw the wolf out', { text: 'Drag the wolf outside' });
    }, { parts: 1.5 });
    await swing(g, 'door', 1, 0.3, 'door_burst');
  }),

  scene('overrun', 'Overrun', [847, 903], 'swamp-home/camp', async g => {
    const s = g.hero('shrek', at(g, 0, -8.4, 0), { cam: { dist: 5.5 } });
    g.cam.light(FIRE, undefined, true);
    g.prop('door').set({ state: 1 }); g.music('whimsy', { energy: 0.8 });
    const T = squatters(g), R = rank(g, { dw: true });
    throng(g, { mood: ['idle', 'laugh', 'idle', 'dance', 'idle', 'clap'] });
    each(R, (a, i) => { a.turn(a.yaw + (i % 2 ? 1.2 : -1.4), true); if (i % 3 === 0) a.pose('laugh_loop'); else if (i === 4) a.pose('dance'); });
    // Donkey, Pinocchio and the pigs keep out of sight until they are needed
    const d = g.add('donkey', at(g, 1.5, 16, PI), { visible: false }), pin = g.add('pinocchio', at(g, -1, 16.5, PI), { visible: false });
    const pigs = [g.add('pig:bricks', at(g, 0.2, 17, PI), { id: 'pig0', visible: false }), g.add('pig:sticks', at(g, -0.6, 17.6, PI), { id: 'pig1', visible: false })];
    const pig = pigs[0];

    await film(g, async () => {
      // out of the door into the noise
      s.walk(at(g, 0.2, -6.8, 0), { speed: 1.6, direct: true });
      lens(g, [1.9, 1.7, -3.6], [0.3, 1.7, -7.4], 32, { on: s, hold: false, subject: s, wide: 2.6, back: 1.3, push: 0.08, dur: 3, light: lit('left', { angle: 70, rimColor: '#ffb070', rim: 1.3, ev: -0.2 }), kind: 'medium' });
      await g.say('overrun.1', { anim: 'hands_out' });
      // the whole swamp overrun
      s.place(at(g, MX, MZ - 1, 0));
      flyby(g, [[-12, 4.5, 4], [-4, 3.4, 2], [4, 4.0, 5], [14, 7, 12]], { dur: 2.6 });
      lens(g, [6.5, 8.5, -7.5], [-1.5, 0, 6.5], 46, { to: { from: [5.2, 7.6, -6.2], at: [-1.5, 0.3, 7] }, dur: SWAMP.campRevealSec + 0.4, ease: 'out', light: false, blur: 0.1, wide: 12, back: 1.2, kind: 'wide' });
      await beat(g, SWAMP.campRevealSec);
      // the bellow
      s.place(at(g, MX, MZ, 0));
      onShrek(g, s, 'medium', { ang: 0.35, lift: -0.8, x: -0.2, push: 0.1, dur: 1.5 });
      g.music('none'); g.shake(0.4);
      const said = g.say('overrun.2', { anim: 'tantrum' });
      await beat(g, SWAMP.bellowHoldSec);
      // and the camp falls silent
      throng(g, { mood: ['gasp', 'gasp', 'idle'], face: s, look: s, clear: [[0.6, 1.6, 1.6], [2.6, 1.4, 0.8]] });
      form(g, R, [[0.9, 1.5], [0.2, 1.9], [3.6, 1.6], [-1.6, 3.6], [-0.9, 2.4], [-2.2, 2.0], [1.9, 2.6], [0.6, 3.4], [-0.2, 4.4], [2.6, 3.4]], s);
      each(R, (a, i) => { a.look(s); a.emote(i % 2 ? 'shock' : 'fear'); a.pose(i === 6 ? 'cower' : i % 3 === 1 ? 'nervous' : null); if (i % 3 === 0) a.play('gasp'); });
      const bowl = tmp(g, 'hp_bowl', R[0].pos, [0.26, 0.1, 0.26]); bowl.carry(R[0], 'both');
      onCrowd(g, [R[0], R[1], R[4]], { from: [0.2, 1.6, -2.6], at: [0.9, 1.15, 2.4], fov: 34, wide: 4.5, up: [[0.4, 1.7, -2.8], [0.6, 1.2, 2.4], 3.6], push: 0.05, dur: 3 });
      g.sound('gasp_crowd'); g.ambience('crowd_hush');
      await said;
      await beat(g, 0.5);
      g.sound('cricket');
      // two small faces in the hush
      R[1].place(at(g, 0.25, 1.75)); R[1].turn(s, true); throng(g, { sight: 1.3 });
      frameAll(g, [R[0], R[1]], { yaw: PI + 0.15, size: 'bust', fixed: true, zoom: 1.15, light: lit('left', { angle: 55 }) });
      makeWay(g, R, { keep: [R[0], R[1]] });
      await g.say('overrun.3');
      await beat(g, 0.3); throng(g, { sight: null });
      clearAway(g, bowl);
    });
    g.music('whimsy'); g.ambience('crowd_small');
    each(R, a => { a.pose(null); a.emote('neutral'); a.look(null); });

    // extras about the camp
    extras(g, s);

    await during(g, 'shoo.1', (g, b) => herd(g, s, R, b), { finish: false });
    await g.tasks(evictions(g, s, T), { text: 'Clear the squatters off your lawn', label: 'Evicted' });

    // who is to blame
    const third = T.pig.gone ? g.add('pig:straw', at(g, 0.8, 22, PI), { id: 'pig2', visible: false }) : T.pig;
    third.stop(); pigs.push(third);
    each([d, pin, pigs[0], pigs[1]], a => a.show(true));
    d.run(at(g, 0.9, 1.2), { speed: 6 }); pin.run(at(g, -0.6, 1.4), { speed: 5 }); each(pigs.slice(0, 2), (p, i) => p.run(at(g, -1.6 - i * 0.7, 2.2), { speed: 5 }));
    await g.reach(at(g, 0, 0.5), { text: 'Find out who brought them here', r: 3.5 });
    const group = () => {
      s.halt(); s.place(at(g, MX, MZ, 0)); s.look(d);
      throng(g, { mood: 'idle', face: s, look: s, sight: null, clear: [[0, 1.0, 2.3], [-1.6, 0.8, 1.2]] });
      d.place(at(g, 0.75, 1.0)); pin.place(at(g, -0.65, 0.9));
      [[-1.7, 1.5], [-2.35, 1.9], [-1.75, 2.3]].forEach((p, i) => { pigs[i].show(true); pigs[i].place(at(g, ...p)); });
      form(g, R, [[2.0, 1.8], [2.6, 2.4], [1.6, 3.0], [-0.4, 3.6], [0.4, 2.7], [-3.2, 2.6], [-0.9, 2.6], [-1.6, 3.8], [3.2, 3.6], [3.0, 1.4]], s);
      each([d, pin, ...pigs, ...R], a => { a.halt(); a.pose(null); a.turn(s, true); a.look(s); a.emote('neutral'); });
    };
    const lineup = o => onCrowd(g, [d, pin, pig], { from: [0.1, 1.35, -2.9], at: [-0.1, 1.05, 1.4], fov: 32, on: [d, pin], wide: 3.8, up: [[0.1, 1.4, -2.9], [0.05, 1.0, 1.2], 2.8], ...o });
    await film(g, async () => {
      group();
      await talk(g, 'blame:1-2', { cams: {
        'blame.1': () => { lineup({ push: 0.06, dur: 5 }); d.play('shake_head'); },
        'blame.2': () => lineup({ from: [-0.3, 1.15, -2.2], at: [-0.3, 0.95, 1.2], fov: 30, wide: 3, up: [[-0.5, 1.2, -2.4], [-0.6, 0.9, 1.2], 2.3], push: 0.05, dur: 4 }),
      } });
    });
    // the question, and the evidence
    g.control = 'none';
    onShrek(g, s, 'close', { ang: -0.35, x: 0.2, zoom: 1.1 });
    s.look(pin); s.emote('confused');
    await press(g, 'Demand to know who sent them', { window: 5 });
    await g.say('blame.3');
    // the pigs step forward
    [[0.1, -0.4], [-0.6, 0.5], [0.85, 0.7]].forEach((p, i) => { pigs[i].place(at(g, ...p)); pigs[i].turn(s, true); pigs[i].look(s); });
    d.place(at(g, 2.4, 1.6)); d.turn(s, true); pin.place(at(g, -2.0, 1.4)); pin.turn(s, true);
    throng(g, { clear: [[0, 0, 1.8]] });
    const notice = tmp(g, 'sv_sheet', pig.pos, [0.26, 0.34, 0.02], { data: { tex: 'eviction', tint: '#d8ccb8' } });
    frame(g, [0.4, 1.9, -3.1], [0.1, 0.75, 0.1], 32, { on: pigs, hold: false, subject: pigs, wide: 2.4, up: [[0.3, 2.0, -2.9], [0.1, 0.6, 0.0], 2.1], back: 1.4, blur: 0.4, push: 0.08, dur: 6, kind: 'medium', light: lit('right', { angle: 65, elevation: 30, shadow: false, ev: -0.5, color: '#ffe0b8' }) });
    edge(g, R[2], 1, { depth: 0.42, out: 0.12, face: pig }); edge(g, R[7], -1, { depth: 0.5, out: 0.15, face: pig });
    pig.data.still = true; pig.reach = { handR: pig.at(0.38, 0.55, 0.25) };
    notice.data.held = { on: pig.id, hand: 'handR', out: true, tilt: 0.3, at: [-0.3, 0.25, 0.03] };
    g.sound('page');
    pigs[1].play('nod'); g.after(2.5, () => pigs[2].play('shake_head'));
    await g.say('blame.4');
    await press(g, 'Take the eviction notice', { window: 5 });
    // Shrek stoops for it
    s.place(at(g, 0.15, -1.5)); s.turn(pig, true); pig.turn(s, true); s.data.still = true;
    pig.reach = { handR: pig.at(0.2, 0.78, 0.3) }; notice.data.held = { on: pig.id, hand: 'handR', out: true, tilt: 0.3, at: [0, 0.35, 0.03] };
    pigs[1].place(at(g, -0.5, 0.6)); pigs[2].place(at(g, -1.1, 0.0)); each(pigs.slice(1), p => p.turn(s, true));
    frame(g, [3.3, 1.55, -0.5], [0.1, 1.15, -0.9], 36, { on: [s, pig], hold: false, subject: [s, pig], wide: 2.6, up: [[2.6, 1.7, 0.9], [0.1, 1.1, -1.0], 2.2], back: 1.4, kind: 'two', light: lit('left', { shadow: false, ev: -0.2 }) });
    makeWay(g, [d, pin, ...R], { keep: [s, pig], width: 1.2 });
    s.touch('handL', pig, 'hand', { grip: 0.6 });
    await beat(g, 0.55);
    pig.reach = {}; delete pig.data.still; s.touch('both', null); g.sound('page');
    // held up before him in both hands
    const page = [0, 1.58, 0.98];
    s.reach = { handR: s.at(0.32, 1.48, 0.86), handL: s.at(-0.32, 1.48, 0.86) };
    notice.data.held = { on: s.id, at: page, tilt: 0.9 }; notice.scale = 1.7;
    s.look(s.at(...page)); s.emote('annoyed');
    lensAt(g, s, [-1.3, 2.5, -0.4], [0, 1.6, 0.8], 36, { subject: s, wide: 1.8, kind: 'medium', light: lit('left', { ev: -0.2 }) });
    makeWay(g, [d, pin, ...R], { keep: [s], width: 0.8 });
    await beat(g, 1.0);
    g.sound('paper_rip', { vol: 0.6 }); g.fx('paper', { pos: s.at(...page), scale: 0.5 }); clearAway(g, notice); s.reach = {}; s.look(null); delete s.data.still;
    g.control = 'walk';
  }),

  scene('guide', 'Choosing a Guide', [903, 985], 'swamp-home/camp', async g => {
    const s = g.hero('shrek', at(g, MX, MZ, 0), { kit: 'stroll' });
    g.cam.light(FIRE, undefined, true);
    g.music('whimsy');
    const S = pitch(g, 'straw'); tmp(g, 'hp_strawheap', S(0, 0, -0.3), [2.4, 0.4, 2.2], { yaw: S.yaw });
    const R = rank(g);
    const d = g.add('donkey', at(g, 0.9, 0.9)), pin = g.add('pinocchio', at(g, -0.7, 0.9)), witch = g.add('witch', at(g, -2.2, 1.6), { seed: 0, held: { handR: 'broom' } });
    const pigs = ['pig:bricks', 'pig:sticks', 'pig:straw'].map((w, i) => g.add(w, at(g, 2.0 + i * 0.6, 1.0 + (i % 2) * 0.6), { id: 'pig' + i }));
    const all = [d, pin, witch, ...pigs, ...R];
    const muster = () => {
      s.halt(); s.place(at(g, MX, MZ, 0));
      d.place(at(g, 0.9, 0.9)); pin.place(at(g, -0.7, 0.9)); witch.place(at(g, -2.0, 1.7));
      pigs.forEach((p, i) => p.place(at(g, 2.0 + (i % 2) * 0.7, 0.9 + i * 0.55)));
      form(g, R, [[-0.1, 2.2], [3.4, 1.2], [1.4, 2.8], [-1.2, 3.4], [-1.3, 2.2], [0.5, 3.3], [-3.0, 2.4], [2.8, 3.4], [-2.6, 3.8], [3.8, 2.4]], s);
      each(all, a => { a.halt(); a.pose(null); a.turn(s, true); a.look(s); });
      throng(g, { mood: 'idle', face: s, look: s, clear: [[0.3, 1.2, 2.4]], sight: null, gather: null });
    };
    muster();
    await film(g, async () => {
      // through the crowd to Shrek at his door
      throng(g, { clear: [], gather: { at: [MX, MZ], r: 14, k: 0.62, near: 3.0 } });
      form(g, R, [[-0.6, 1.6], [2.8, 2.4], [1.9, 1.4], [-1.8, 0.2], [-0.8, 0.0], [2.4, -0.2], [0.2, 2.6], [-0.6, 3.0], [3.4, 0.8], [-1.6, 2.6]], s);
      d.place(at(g, 1.4, -0.8)); pin.place(at(g, -1.0, -1.4)); witch.place(at(g, 2.6, -1.8));
      pigs.forEach((p, i) => p.place(at(g, -2.4 - i * 0.6, -1.4 + i * 0.5)));
      each(all, a => a.turn(s, true));
      throughCrowd(g, s, { from: [0.9, 1.8, 4.6], dx: 0.6, push: 0.06, dur: 5 });
      s.look([0, 1.3, 3]);
      await g.say('guide.1', { anim: 'hands_out' });
      // the first hoof in the air
      muster();
      onCrowd(g, [d, pin, witch], { from: [0.2, 1.4, -2.9], at: [0.2, 1.1, 1.4], fov: 32, on: [d, pin], up: [[0.3, 1.5, -2.9], [0.3, 1.1, 1.2], 2.8], push: 0.05, dur: 3 });
      d.pose('cheer'); d.play('rear', { dur: 1.2 }); g.sound('boing', { vol: 0.4 });
      await g.say('guide.2');
    });
    // anyone but Donkey
    g.control = 'none';
    await during(g, 'guide:3-4', (g, b) => {
      // clear the front for the candidates
      pin.place(at(g, -3.8, 3.0)); witch.place(at(g, 4.2, 4.4)); pigs.forEach((p, i) => p.place(at(g, -4.6 + i * 0.2, 4.0 + i * 0.8)));
      const cands = [R[4], R[3], R[5], R[0]];
      each(R, (a, i) => { if (!cands.includes(a)) { a.place(at(g, ...[[0, 0], [1.2, 3.4], [-1.2, 3.6], [0, 0], [0, 0], [0, 0], [0.2, 4.4], [2.4, 4.4], [-2.6, 4.6], [3.2, 3.2]][i])); a.turn(s, true); } });
      return scan(g, s, d, cands, b);
    }, { finish: false });

    // one choice
    g.control = 'none';
    muster();
    const choose3 = () => onCrowd(g, [d, pin, witch], { from: [-0.2, 1.5, -3.0], at: [-0.4, 1.1, 1.4], fov: 34, on: [d, pin, witch], wide: 4.2, up: [[-0.4, 1.6, -2.9], [-0.5, 1.1, 1.3], 3.8] });
    choose3(); d.pose('cheer'); s.look(d);
    await persuade(g, 'Who will guide you to Farquaad?', [
      { text: 'Fine. Donkey.', right: true },
      { text: 'Ask Pinocchio', then: async () => {
        d.pose(null); s.look(pin);
        await chat(g, 'wrong', { cams: {
          'wrong.1': () => frameOn(g, pin, 'medium', { ang: 0.75, fixed: true, zoom: 1.35, x: -0.25, light: lit('left') }),
          'wrong.2': () => onShrek(g, s, 'close', { ang: -0.3 }),
        }, on: { 'wrong.1': () => { g.after(g.quick ? 0 : 1.4, () => { g.sound('nose_grow'); g.tween(1.0, u => pin.fx('nose', u)); }); } } });
        g.tween(1.5, u => pin.fx('nose', 1 - u));
      } },
      { text: 'Ask the witch', then: async () => {
        d.pose(null); s.look(witch);
        frameOn(g, witch, 'medium', { ang: -0.4, fixed: true, zoom: 1.4, light: lit('right') });
        witch.emote('smug'); witch.play('shake_head'); g.sound('magic_chime', { vol: 0.6 });
        await beat(g, 0.9);
        // she only flies solo
        const B = broom(g, witch, '#c080ff'); g.sound('whoosh_big', { vol: 0.6 });
        const p = [...witch.pos];
        lens(g, [p[0] + 1.5, 1.8, p[2] - 4.5], [p[0] - 0.5, 2.2, p[2] + 1], 42, { subject: witch, hold: false, wide: 4, kind: 'full' });
        await B.fly([[p[0] - 0.5, 1.5, p[2] + 1], [p[0] - 3, 3.5, p[2] + 5], [p[0] - 8, 7, p[2] + 14]], 2.2, { ease: 'in' });
        B.off(); witch.show(false); witch.mode = 'walk';
      } },
    ], { wrong: () => { choose3(); d.pose('cheer'); s.look(d); } });
    d.pose(null);

    await film(g, async () => {
      onShrek(g, s, 'bust', { ang: 0.45, x: -0.25 });
      s.play('facepalm', { dur: 1.4 });
      await g.say('speech.1');
    });
    // the speech carries him out through the crowd
    await during(g, 'speech:2-3', (g, b) => {
      each(all, (a, i) => { if (a === d) return; const side = i % 2 ? 1 : -1; a.halt(); a.pose(null); a.place(at(g, side * (2.6 + (i % 3) * 0.8), -1 + i * 0.5)); a.turn(s, true); });
      d.place(at(g, 1.9, -3.2)); d.turn(s, true);
      throng(g, { clear: [], gather: { at: [MX, MZ], r: 14, k: 0.65, near: 3.0 } });
      const tag = g.every(dt => { const q = at(g, s.pos[0] + 1.9, s.pos[2] - 1.2), gap = flat(q, d.pos); if (gap > 0.3) { const k = Math.min(1, dt * 2.2); d.pos = mix3(d.pos, q, k); d.yaw = 0; d.speed = gap * 2.2; } else d.speed = 0; });
      d.mode = 'fixed'; d.turn(null);
      return rally(g, s, all.filter(a => a !== d && a.visible), b, { to: 4.5 }).then(() => { tag(); d.mode = 'walk'; d.speed = 0; });
    }, { finish: false });

    await film(g, async () => {
      // they take it for a promise
      const z = s.pos[2], x = s.pos[0];
      throng(g, { mood: 'cheer', face: s, look: s, sight: null, gather: null });
      each(all, (a, i) => { if (a !== d) { a.pose(i % 3 ? 'cheer' : 'clap'); a.emote('grin'); a.turn(s, true); } });
      each(all, (a, i) => { if (a !== d && Math.abs(a.pos[0] - x - 0.6) < 2.6 && a.pos[2] > z) a.place(at(g, x + (i % 2 ? 3.6 : -3.4), a.pos[2] - 2)); });
      pigs.forEach((p, i) => { p.place(at(g, x + 1.4 - i * 0.75, z + 3.6 + (i % 2) * 0.6)); p.turn(s, true); });
      R[5].place(at(g, x - 1.0, z + 4.2)); R[5].turn(s, true); R[3].place(at(g, x + 2.5, z + 5.0)); R[3].turn(s, true);
      throng(g, { clear: [[x + 0.6, z + 4, 1.8]] });
      g.sound('cheer'); g.sound('applause', { vol: 0.7 });
      g.fx('fairy_dust', { pos: R[5].at(0.3, 1.4, 0.3), color: '#80ff90', scale: 0.8 });
      onCrowd(g, [pigs[0], R[5], R[3]], { from: [x + 0.6, 1.8, z + 0.6], at: [x + 0.6, 1.15, z + 4.8], fov: 34, wide: 4, push: 0.05, dur: 2.5 });
      await beat(g, 1.8);
      // you
      d.place(at(g, x - 2.0, z + 0.9)); d.turn(s, true); s.turn(d, true); s.look(d); d.look(s);
      makeWay(g, all, { keep: [s, d], from: [x + 1.2, 1.8, z + 3.5], at: s.pos, width: 1.2 });
      onShrek(g, s, 'medium', { ang: 0.75, x: -0.3, zoom: 1.1, light: lit('left') });
      makeWay(g, all, { keep: [s, d], width: 0.8 });
      await g.say('speech.4');
    });

    // off down the road by torchlight
    s.look(null); d.look(null); s.place(at(g, 0.8, Math.max(4, s.pos[2]), 0));
    each(all, a => { if (a !== d) { a.data.ghost = true; a.solid = false; } });
    throng(g, { mood: ['cheer', 'clap', 'cheer'], part: 1.8, sight: 1.0, clear: [] });
    each(all, (a, i) => { if (a !== d) { a.place(at(g, (i % 2 ? 1 : -1) * (3.0 + (i % 3) * 0.7), (i % 2 ? 4 : 0.5) + (i >> 1) * 0.8)); a.turn(s, true); } });
    bearTorch(g, s);
    g.music('travel');
    const torch = lit('left', { angle: 75, elevation: 28 });
    const pair = { off: [0.9, 1.6, 4.6], look: [0.8, 1.55, 0.4], fov: 36, light: torch };
    await setOff(g, s, d, [[0.6, 14], [0.2, 24], [0, 32]], ['speech.5', 'road'], { text: 'Set off for DuLoc',
      shots: {
        'speech.5': pair,
        // low and wide, the cheering camp behind them
        'road.1': { off: [2.2, 1.3, 6.2], look: [0.6, 1.5, -0.4], fov: 38, light: lit('left', { angle: 80, elevation: 25 }), kind: 'full' },
        'road.2': { off: [1.2, 2.0, 3.3], look: [0, 2.05, 0.2], fov: 34, who: [s], light: lit('left', { angle: 70, elevation: 28 }) },
        'road.3': { off: [2.8, 1.4, 3.6], look: [1.6, 1.25, 1.0], fov: 32, who: [d], light: torch },
        'road.4': { off: [2.2, 1.7, 4.4], look: [0.8, 1.55, 0.4], fov: 36, light: torch },
        'road.6': { off: [1.6, 1.6, 4.4], look: [0.8, 1.6, 0.2], fov: 40, light: torch, kind: 'full' },
      },
      on: { 'speech.5': () => d.play('hop'), 'road.1': () => { d.pose('prance'); g.ambience('swamp_night'); }, 'road.2': () => d.pose(null) } });
  }),
]);
