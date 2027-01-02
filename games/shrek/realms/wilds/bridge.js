import lines from './lines/bridge.js';
import { P, banter, beat, bridge, chapter, chat, finish, film, gag, hop, open, persuade, quip, rel, scene, talk, walkTalk } from '../swamp/kit/index.js';
import { planks } from './common.js';
import { beside, lay, len, letGo, line, pin, single, slide, take, unpin, vertigo } from './lens.js';
import { edgeAcross, flingAcross } from './moves.js';

const PI = Math.PI;
const mood = (g, k, dur = 0) => { const [id, o] = g.set.layout.moods[k]; g.light(id, o, dur); };

// Hands on the crest, heads coming up over it.
function overRim(g, s, d) {
  const K = g.set.layout.peek, top = K.y + K.h;
  // Seen from the crater, Donkey stands on the left (+X) and Shrek on the right.
  const S0 = [K.x - 0.55, K.y - 0.25, K.z + 1.05], D0 = [K.x + 0.8, K.y + 0.62, K.z + 1.3];
  const grip = (k = 0) => ({ handL: [S0[0] - 0.42, top + 0.06 + k, K.z + 0.12], handR: [S0[0] + 0.42, top + 0.06 + k, K.z + 0.12] });
  return {
    S0, D0, top, grip,
    low: (p, k) => [p[0], p[1] - k, p[2] + 0.1],
    set() { pin(s, [...S0, PI]); pin(d, [...D0, PI]); s.reach = grip(); s.data.still = d.data.still = true; },
    cam(o = {}) { return take(g, [K.x + 0.15, top + 0.3, K.z - 3.4], [K.x + 0.15, top + 0.55, K.z + 1], 30, { on: [s, d], ...o }); },
    free() { for (const a of [s, d]) { delete a.data.still; letGo(a); unpin(a); } },
  };
}

export default chapter('bridge', lines, 'shrek donkey', [
  scene('climb', 'Brimstone', [1752, 1790], 'wilds-crater', async g => {
    const L = g.set.layout, V = L.vista;
    const s = g.hero('shrek', [V.x + 1.0, V.y, V.z - 1, 0]), d = g.add('donkey', [V.x - 0.4, V.y, V.z - 2, 0]);
    open(g, 'dread');
    await film(g, async () => {
      // The volcano across the plain.
      mood(g, 'vista');
      s.walk([V.x + 1.0, V.y, V.z + 8], { direct: true, speed: 1.5 }); d.walk([V.x - 0.4, V.y, V.z + 7.5], { direct: true, speed: 1.5 });
      await take(g, [V.x, V.y + 1.5, V.z - 8], [V.x - 14, V.y + 16, V.z + 80], 48, { to: [V.x, V.y + 1.7, V.z - 6.5], dur: 4, blur: 0, ease: 'linear', wide: 0.2 });
      // Into the gully.
      mood(g, 'gully'); g.ambience('volcano');
      s.place('t0'); d.place(rel(g, 't0', 1.3, -1.2));
      const a = g.pos('t0'), b = g.pos('t1');
      s.walk('t1', { speed: 1.8 }); d.walk(rel(g, 't1', 1.3, -1), { speed: 1.8 });
      await take(g, [a[0] + 2.2, a[1] + 1.6, a[2] + 5], [b[0], b[1] + 2.5, b[2]], 46, { to: [a[0] + 1.2, a[1] + 2.2, a[2] + 1], dur: 3, blur: 0.1 });
    });
    if (g.lightId !== 'volcano') mood(g, 'gully');
    s.stop(); d.stop();
    g.secret('cinder', 'secret1', 'A lump of pure brimstone');
    gag(g, rel(g, 't0', -1.5, 6), 'Read the sign', () => { s.play('scoff'); d.play('whimper'); }, { toast: '"Turn back. Dragon ahead." Someone has added "Seriously."' });
    const [vx, vz] = L.vents[0], vent = g.pos([vx, vz]);
    d.follow(s, { gap: 1, side: 1.3 });
    await g.reach(vent, { text: 'Climb the smoking slope', r: 5 });
    g.fx('stink', { pos: [vent[0], vent[1] + 0.6, vent[2]], scale: 2.5 }); g.fx('smoke_puff', { pos: d.eye, scale: 1.2 }); g.sound('bubble');
    d.follow(null); d.play('recoil'); d.emote('disgust');
    await chat(g, 'fumes.1', { turn: true, shots: ['medium'], after: () => { s.play('sniff'); } });
    d.emote('neutral');
    await walkTalk(g, ['t2', 't3', 't4', 't5'], ['fumes:2-4', 'climb'], { with: [d], text: 'Climb through the brimstone fumes', side: 1.4,
      on: { 'fumes.3': () => s.play('sniff'), 'climb.1': () => { d.play('hop'); g.sound('sizzle', { vol: 0.5 }); } } });
    d.follow(s, { gap: 1.5, side: 1 });
    await g.use('t6', 'Peer over the rim', { text: 'Scramble up to the crater rim', r: 4 });
    d.follow(null);
    const R = overRim(g, s, d);
    await film(g, async () => {
      R.set(); s.pos = R.low(R.S0, 1.1); d.pos = R.low(R.D0, 1.3); s.reach = {};
      R.cam({ on: undefined, hold: false });
      await beat(g, 0.5);
      s.reach = R.grip(); g.sound('cloth');
      await slide(g, s, R.low(R.S0, 0.5), 0.4, 'out'); await beat(g, 0.5);
      g.sound('step_heavy', { vol: 0.5 });
      await slide(g, s, R.S0, 1.0, 'out');
      s.emote('surprise');
      g.sound('hoof'); await slide(g, d, R.D0, 0.7, 'back'); d.emote('shock');
      await beat(g, 0.9);
      R.free(); s.emote('neutral'); d.emote('neutral');
      s.place('t6'); d.place(rel(g, s, 1.2, -1.5)); g.cam.cut();
    });
  }, { amb: 'volcano' }),

  scene('lip', 'The Keep', [1790, 1852], 'wilds-crater', async g => {
    const L = g.set.layout, W = L.window, lava = L.LAVA;
    const s = g.hero('shrek', [-0.9, 0, 28.2, PI]), d = g.add('donkey', [1.3, 0, 30.5, PI + 0.3]);
    const R = overRim(g, s, d);
    await film(g, async () => {
      R.set();
      // The reveal: down the bridge, then up the keep to the one lit window.
      g.music('dragon_theme', { energy: 0.5 }); g.sound('rumble', { vol: 0.6 });
      await take(g, [1.5, 9, 36], [0, -6, -60], 52, { to: [1, 14, 26], at2: [2, 30, -120], dur: 4.2, blur: 0, ease: 'inOut', wide: 0 });
      await take(g, [1, 14, 26], [2, 30, -120], 52, { to: [3, 40, -20], at2: [W[0], W[1] - 6, W[2]], fov2: 34, dur: 3.6, blur: 0, ease: 'out', wide: 0 });
      await beat(g, 0.6);
      s.emote('smirk'); d.emote('worried');
      R.cam();
      await line(g, 'reveal.1', 0.55, () => { s.play('laugh', { upper: true }); });
      d.look(s);
      await beat(g, 0.4);
      R.free(); d.look(null); s.emote('neutral');
      s.place([-0.9, 0, 28.2, PI]); d.place([1.3, 0, 30.5, PI + 0.3]);
      take(g, [-2.5, 2.6, 35], [0.5, 1.2, 26], 50, { hold: false });
    });
    gag(g, 'bones', 'Inspect the bones', () => { s.play('shrug'); d.play('whimper'); }, { sound: 'wood_crack', toast: 'An earlier rescuer. He packed light.' });

    // Donkey hangs back and confesses while Shrek looks the crossing over.
    d.pose('shiver'); d.emote('worried'); d.look(s);
    const b = banter(g, 'fear.1', { delay: 0.6 });
    await g.use([0, 0, 26], 'Test the bridge', { text: 'Check that the bridge will hold', r: 2.6 });
    await finish(g, b, { tail: 12 });

    await film(g, async () => {
      s.place([-0.7, 0, 26.6, PI]); d.place([1.0, 0, 28.6, PI + 0.4]); d.pose(null);
      s.reach = { handL: [-1.1, 1.15, 25.2] }; bridge(g, 'sway', 1.5); g.sound('creak');
      take(g, [2.6, 1.9, 31.5], [-0.5, 0.6, 20], 48, { on: [s, d], hold: false });
      await beat(g, 0.8);
      letGo(s); s.turn(d, true); d.turn(s, true);
      await talk(g, 'fear.2', { shots: ['medium'] });
      // The dizzying look down.
      single(g, d, { ang: 0.5, size: 0.32 });
      const said = g.say('fear.3', { gap: 0.2 });
      await g.wait(Math.min(1.1, len(g, 'fear.3') * 0.3));
      pin(d, [0.3, -0.6, 21.5, PI - 0.2]); d.look([8, lava, 0]); d.emote('fear'); s.place([-2.6, 0, 28.5, PI]);
      g.sound('whoosh_big', { vol: 0.5 }); g.fx('embers_burst', { pos: [8, lava + 20, 2], scale: 3 });
      await vertigo(g, [0.8, 2.6, 22.8], [9, lava, -2], { fov: 72, k: 1.15, dur: 2.6, roll: 0.3 });
      await said;
      unpin(d, [1.2, 0, 29.5]); d.look(null); d.pose('shiver');
      s.place([-0.6, 0, 27.8]); s.turn(d, true); d.turn(s, true);
      g.cam.frame(d, 'two', { with: s });
    });

    await persuade(g, 'How do you get Donkey onto the bridge?', [
      { text: 'Give him a shove', me: 'annoyed shove', them: 'fear cower', sound: 'boing', toast: 'He digs in all four hooves.' },
      { text: 'Promise to stay beside him', line: 'fear.4', then: 'fear.5', right: true, me: 'smile hands_out', them: 'worried nod' },
      { text: 'Tell him to look down', me: 'smirk point', them: 'fear faint', sound: 'sting_comic', toast: 'That made it worse.', do: () => g.after(1.2, () => d.halt()) },
    ], { with: d });
    d.halt();
    await film(g, async () => {
      d.pose(null); d.place([1.0, 0, 29.2, -PI / 2 - 0.25]); d.turn(null);
      beside(g, s, d, { y: 0, yaw: -PI / 2, gap: 1.55 }); s.turn(d, true); d.look(s);
      take(g, [0.3, 1.5, 32.6], [0.1, 1.25, 29.2], 40, { on: [s, d], push: 0.06 });
      lay(g, s, 'near', d, 'neck');
      await g.say('fear.6', { gap: 0.3 });
      d.emote('neutral'); letGo(s);
      single(g, d, { abs: -0.35, ang: 0, d: 1.9, drop: 0.2, shift: -0.3, pin: true, up: 0.1 });
      await g.say('fear.7', { gap: 0.3 });
      d.look(null);
    });
  }),

  scene('cross', 'One Step at a Time', [1852, 1873], 'wilds-crater', async g => {
    const B = planks(g), lava = g.set.layout.LAVA, s = g.hero('shrek', [...B(0.06), PI]), d = g.add('donkey', [...B(0.02), PI]);
    g.music('peril', { energy: 0.4 });
    d.emote('worried');
    const end = 0.5 - B.m(1.2);
    await film(g, async () => {
      s.place([...B(0.2), PI]); d.place([...B(0.2 - B.m(3.2)), PI]);
      const m = B(0.19);
      await take(g, [9, m[1] + 9, m[2] + 8], [0, m[1], m[2] - 2], 50, { to: [8, m[1] + 7, m[2] + 5], dur: 2.2, blur: 0 });
    });
    const b = banter(g, 'cross', { gap: 0.6 });
    await edgeAcross(g, B, d, 0.2 - B.m(3.2), end, { text: 'Hold {use} to edge across. Keep Donkey close.', stops: [0.4, 0.75],
      onStop: () => { g.fx('embers_burst', { pos: P(g, d, 0, -3, 0), scale: 2 }); g.shake(0.15); },
      onGo: () => g.sound('creak', { rate: 1.3 }) });
    await finish(g, b, { tail: 8 });
    await film(g, async () => {
      // A plank gives way under Donkey's hoof.
      const plank = g.prop('plank'), p0 = [...plank.pos], y = p0[1], z = p0[2];
      s.place([...B(0.5 + B.m(2.6), 0.2), 0]); pin(d, [...B(0.5 - B.m(1.1)), PI]);
      take(g, [1.3, y + 1.0, z - 1.6], [0, y + 0.5, z + 0.8], 44, { blur: 0.2 });
      await slide(g, d, B(0.5 - B.m(0.75)), 0.6);
      g.sound('wood_crack'); g.fx('splinters', { pos: p0 }); bridge(g, 'sway', 2); g.shake(0.25);
      plank.to({ pos: [p0[0] + 1.5, lava, p0[2] - 1], rot: [5, 1, 3] }, 2.4, 'in').then(() => { plank.show(false); g.fx('fire_burst', { pos: [p0[0] + 1.5, lava, p0[2] - 1], scale: 3 }); g.sound('sizzle'); });
      d.emote('shock'); d.look([0, lava, z - 1]);
      // Straight down through the gap, then up through it.
      await take(g, [0.9, y + 3.6, z + 3.4], [0, lava, z - 14], 60, { to: [0.8, y + 3.3, z + 3.1], dur: 1.5, blur: 0, roll: 0.1, wide: 0 });
      await take(g, [0.4, y - 1.8, z - 0.9], [0, y + 1, z + 0.5], 62, { to: [0.4, y - 2.2, z - 1.0], dur: 1.3, blur: 0.1, wide: 0 });
      d.look(null); d.pose('shiver'); d.emote('fear');
      await slide(g, d, B(0.5 - B.m(1.4)), 0.3, 'out');
      await talk(g, 'plank', { shots: ['close', 'medium', 'close'], on: { 'plank.3': () => { d.turn(0.6, true); } } });
    });
  }),

  scene('bounce', 'A Little Dance', [1873, 1925], 'wilds-crater', async g => {
    const B = planks(g), d = g.add('donkey', [...B(0.5 - B.m(1.4)), 0.6]), s = g.hero('shrek', [...B(0.5 + B.m(2.6), 0.2), 0]);
    g.prop('plank').show(false);
    g.music('peril', { energy: 0.5 });
    d.emote('fear'); d.pose('shiver');
    const u0 = 0.5 - B.m(5);
    await film(g, async () => {
      await talk(g, 'bounce.1', { shots: ['medium'] });
      const m = B(0.48);
      take(g, [6.5, m[1] + 1.5, m[2] + 1], [0, m[1] + 1.3, m[2]], 48);
      await hop(g, s, B(u0), { dur: 1.0, h: 1.8, clip: 'leap', land: 'wood_crack' });
      bridge(g, 'sway', 2.5); s.turn(d, true); d.turn(s, true); d.play('startle');
      single(g, s, { ang: 0.45, size: 0.3 });
      await line(g, 'bounce.2', 0.6, () => { bridge(g, 'sway', 2.5); g.sound('creak'); s.play('stomp_once'); });
    });
    g.music('romp', { energy: 0.8 });
    const cues = ['bounce.3', 'bounce.4', 'bounce.5', 'bounce.6'], said = new Set();
    await flingAcross(g, B, d, u0, 1 - B.m(4), { label: 'Across', text: 'Bounce Donkey across! Press {use} as the bridge dips',
      hold: g => !!g.line || !!g._quips?.busy,
      onBounce: (g, st) => { const upto = Math.ceil(st.p * cues.length * 1.25); for (const c of cues.slice(0, upto)) if (!said.has(c)) { said.add(c); quip(g, c); } } });
    cues.forEach(c => { if (!said.has(c)) quip(g, c); });
    await film(g, async () => {
      // Flung onto solid stone, still wailing.
      const land = [0.6, 0, B.z1 - 3.5];
      take(g, [1.6, 2.4, B.z1 - 8.5], [0, 1.2, B.z1], 50);
      d.play('launched', { dur: 0.9 }); g.sound('whoosh');
      await g.arc(d, land, 0.9, { height: 2.2, turn: false });
      g.sound('thud'); g.fx('dust', { pos: land }); d.halt(); d.turn(0.5, true);
      d.pose('cower'); d.emote('fear');
      s.walk([-1.4, 0, B.z1 - 1.8], { speed: 3, direct: true });
      single(g, d, { ang: 0.2, d: 2.4, drop: 1.0, pin: true, push: 0.1 });
      await line(g, 'bounce.7', 0.86, () => { d.pose(null); d.emote('confused'); });
      await beat(g, 0.5);
      d.play('look_around'); await beat(g, 1.0); d.emote('neutral');
    });
    s.stop(); d.pose(null); d.emote('neutral');
    if (s.distTo(d) > 6) s.place([-1.2, 0, B.z1 - 2.2, PI]);
    g.music('dread', { energy: 0.3 });
    g.secret('favour', 'secret2', 'A singed knight\'s favour');
    gag(g, [-2, 0, B.z1 - 5.5], 'Poke the abandoned armour', () => { d.play('startle'); }, { anim: 'kick', sound: 'clang', fx: 'clang', toast: 'Empty. Mostly.' });
    await walkTalk(g, [[0, 0, B.z1 - 14], [0, 0, B.z1 - 24]], 'gate:1-2', { with: [d], text: 'Head for the castle gate', r: 2.5, side: 1.3, lead: false });
    await film(g, async () => {
      const z = s.pos[2];
      s.place([1.0, 0, z, -PI / 2]); d.place([-1.0, 0, z + 0.3, PI / 2]); s.turn(d, true); d.look(s);
      single(g, d, { abs: 0.75, ang: 0, d: 2.2, drop: 0.3, pin: true });
      await g.say('gate.3', { gap: 0.4 });
      d.look(null);
      const G = g.set.layout.gate;
      s.walk([0.6, 0, G[2] + 3], { speed: 2.2 }); d.walk([-0.8, 0, G[2] + 4], { speed: 2.2 });
      await take(g, [4, 6, B.z1 - 6], [0, 4, G[2]], 52, { to: [6, 12, B.z1 + 2], at2: [0, 9, G[2]], dur: 3, blur: 0, wide: 0 });
    });
  }),
]);
