import lines from './lines/red-pill.js';
import { clipOr, begin, hold, q, hero, scene, seat, stand, npc, shot, cover, reply, explore, reveal, chatter, lerp, camSet, thunder, aside, frame, cov, scrubShot, bend, unbend, still, bodyPoint, local, mix3, yawTo, tallness, aspectOf } from './lib.js';
import { overlay, pills, signalLock, lookAround, swipe, attend, focus, struggle } from './play.js';
import { atMirror as G } from './sets/lafayette.js';

const PI = Math.PI;
const NIGHT = { variant: 'night' };
// Storm light from the windows on one side of every face, a little warmth from the sconces.
const ROOM = { key: 0.55, rim: 1.0, color: '#d8e4d4', rimColor: '#80c8d0', ang: 55, el: 25, spec: 0.2 };
const DARK = { ...ROOM, key: 0.42, rim: 1.3, ang: 70, el: 35, color: '#c8dcd4' };
const LAB = { key: 0.5, rim: 1.0, color: '#d0e8e4', rimColor: '#70d0d0', ang: 45, el: 35, spec: 0.2 };
const SILVER = '#cfe8ff';

function shut(g) { g.prop('door').set({ state: 0 }); g.prop('sidedoor').set({ state: 0 }); }
function pair(g) {
  shut(g);
  const neo = seat(hero(g, 'neo:casual', 'chair_b', { control: 'none' }), 'chair_b', 'sit'), mo = npc(g, 'morpheus', 'morpheus', 'chair_a', { base: 'sit' });
  for (const a of [neo, mo]) { a.data.fidget = false; a.data.glance = false; }
  mo.data.gestures = false; neo.look(mo); mo.look(neo);
  return { neo, mo, o: { pair: [neo, mo] } };
}
// Coverage between the chairs. The camera keeps to the south side of the line, windows behind.
// From beside the partner's chair, so its wing and a shoulder edge the frame.
const over = (k, h = 0.95) => (a, o, i, d) => frame(a.g, a, 'ms', { at: [k * 2.3, 1.4, 0.12], h, x: k * 0.3, y: 0.3, fov: 24, dur: d + 1, to: { at: [k * 2.15, 1.4, 0.1] } });
const OTS = { morpheus: over(1), neo: over(-1) };
const FRONT = { morpheus: cov('mcu', { ang: -14, h: 0.62, x: -0.22, y: 0.36 }), neo: cov('mcu', { ang: 16, h: 0.5, x: 0.22, y: 0.26 }) };
const TIGHT = { morpheus: cov('cu', { ang: -10, h: 0.4, x: -0.15, y: 0.2 }), neo: cov('cu', { ang: 12, h: 0.4, x: 0.15, y: 0.2 }) };
const WIDE = (a, o, i, d) => shot(a.g, [0, 1.05, 3.3], [0, 0.95, -0.6], { fov: 40, dur: d, to: { pos: [0, 1.05, 3.0] }, linear: true, span: 4.2, aperture: 0.15, tall: { pos: [3.7, 1.85, 1.4], look: [0.45, 1.0, -0.45], fov: 40, span: 2.6 } });
// Fingertips together in front of the chest.
const steeple = (mo, k = 8) => { bend(mo, { add: { spine: [k, 0, 0], chest: [k * 0.5, 0, 0], neck: [-k * 0.6, 0, 0], head: [-k * 0.6, 0, 0] }, reach: { R: { at: [-0.97, 0.99, -0.44], elbow: [1, -0.8, 0] }, L: { at: [-0.97, 0.99, -0.56], elbow: [-1, -0.8, 0] } },
  hand: { R: { dir: [-0.5, 0.8, 0.35], palm: [-1, -0.5, 0] }, L: { dir: [0.5, 0.8, 0.35], palm: [1, -0.5, 0] } } }); mo.hands.R = mo.hands.L = 'open'; };
const lean = (a, k = 12) => bend(a, { add: { spine: [k, 0, 0], chest: [k * 0.4, 0, 0], neck: [-k * 0.6, 0, 0], head: [-k * 0.5, 0, 0] } });

function crew(g) {
  return { ap: npc(g, 'apoc', 'apoc', 'ops_apoc', { base: 'type' }), cy: npc(g, 'cypher', 'cypher:coat', 'ops_cypher', { base: 'operate' }), sw: npc(g, 'switch', 'switch', 'ops_switch', { base: 'type' }) };
}
function storm(g, every = 14) { let t = 5; g.every(dt => { t -= dt; if (t <= 0) { t = every * (0.6 + g.rand() * 0.8); thunder(g, 0.6); } }); }
const eyeOf = a => local(bodyPoint(a), a.yaw, 0, 0, 0.08);
// A world direction in an actor's [right, up, forward] frame.
const inActor = (a, [x, y, z]) => { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); return [-x * c + z * s, y, x * s + z * c]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Look into the glass at Neo's reflection. `at` is where his face is in the mirror's frame.
const FACE = [0.2, 1.27, 0.62];
function inGlass(g, from, o = {}) {
  const f = o.at || FACE, img = G(f[0], f[1], -f[2]), pos = G(...from), to = o.to && G(...o.to);
  return shot(g, pos, o.look ? G(...o.look) : img, { fov: o.fov || 34, focus: dist(pos, img), aperture: o.aperture ?? 0.25, span: o.span || 0.7, dur: o.dur || 0, to: to ? { pos: to } : o.dur ? { fov: (o.fov || 34) - 3 } : undefined, linear: true });
}

// The insert of Neo's hand at the glass. For these close shots alone he sits an arm's length off, so the
// forearm runs straight into the wrist and the hand meets its reflection side on.
const clamp01 = v => Math.max(0, Math.min(1, v));
function reachGlass(g, st, neo, B) {
  const T = [-0.1, 1.11], [px, , pz] = G(0.27, 0, 0.78);
  neo.place([px, 0, pz, -2.1]); neo.look(G(T[0], T[1], 0));
  st.touchAt = G(T[0], T[1], 0);
  // From his shoulder to the point he touches, in the mirror's frame.
  const l = Math.hypot(0.46, 0.07, 0.61), u = [-0.46 / l, 0.07 / l, -0.61 / l], o = G(0, 0, 0);
  const dir = ([x, y, d]) => { const w = G(x, y, d); return inActor(neo, [w[0] - o[0], y, w[2] - o[2]]); };
  const aim = dir(u), palm = dir([0.25, -1, -0.1]);
  // Two fingers lead and the others hang beneath them, apart, so the hand has depth from the side.
  const reachTo = (d, lift = 0, open = 0) => {
    const b = d + 0.1, lean = 14 - 16 * clamp01(d / 0.18);
    B.add = { spine: [lean, -8, 0], chest: [lean * 0.5, -8, 0] };
    B.reach = { R: { at: G(T[0] - u[0] * b, T[1] - u[1] * b + lift, -u[2] * b), elbow: [0.6, -1, 0] } };
    B.hand = { R: { dir: aim, palm } };
    B.grip = { R: [0.15 + open * 0.1, 0.05 + open * 0.06, 0.08 + open * 0.06, 0.45 - open * 0.05, 0.55 - open * 0.06, 0.7 + open * 0.2, 0.4, 1.1] };
  };
  const tall = tallness(aspectOf(g));
  let wide = false, last = [0.14, 0];
  const side = (d, k = 0) => {
    last = [d, k];
    const at = G(T[0] + 0.05 + d * 0.25, T[1] - 0.02, 0.07 + d * 0.4);
    const pos = wide ? G(T[0] - lerp(0.24, 0.18, tall), T[1] + 0.11, 0.37 + d * 0.4) : G(T[0] - lerp(0.32, 0.22, tall) + k * 0.03, T[1] + 0.05, 0.31 + d * 0.4);
    camSet(g, pos, at, 32, 0, 0.28); g.cam.aperture = 0.02;
  };
  neo.hands.R = 'relaxed'; reachTo(0.14, -0.05);
  st.keyL = null; st.lit = { who: 'neo', part: 'handR', h: 0.6, key: 0.25, rim: 0.7, ang: 85, el: 60, side: -1, color: '#d0e4e4', rimColor: '#90d8e0', spec: 0.35 };
  g.grade({ exposure: -0.8 }, true);
  side(0.14);
  return {
    to(v) { const d = lerp(0.14, 0, v); reachTo(d, lerp(-0.05, 0, Math.min(1, v * 1.5))); side(d, v * 0.6); },
    touch() { reachTo(0); st.touch = 1; },
    turn() { wide = true; side(...last); },
    pull(v) { const d = v * 0.2; st.pull = v; reachTo(d, v * 0.015, v); side(d, 0.6); },
    done() { st.lit = null; st.keyL = G(-0.5, 1.8, 0.9); st.touch = 0; delete B.grip; g.grade({ exposure: 0 }, true); neo.place('ops_chair'); },
  };
}

export default {
  id: 'red-pill', lines, sets: ['lafayette'], cast: ['neo:casual', 'morpheus', 'trinity', 'apoc', 'switch', 'cypher:coat'], clips: ['handshake', 'drink', 'swallow', 'sit_offer', 'look_hands'], fx: ['goo'],
  beats: [
    { id: 'arrive', title: 'Hotel Lafayette', film: [1510, 1542], set: 'lafayette', stage: NIGHT, async run(g) {
      begin(g, { mood: ROOM }); g.music('mystery', { level: 0.4 }); shut(g); storm(g);
      const [wx, , wz] = g.setDef.layout.well;
      const neo = hero(g, 'neo:casual', 'stairs', { walkOnly: true }), tr = npc(g, 'trinity', 'trinity', [-9.0, 0, 5.3, PI / 2]);
      await scene(g, async () => {
        // Straight down the well, turning as it sinks.
        reveal(g, 0.8); neo.place([wx + 1.5, 0, wz + 1.2, PI]); tr.place([wx + 1.5, 0, wz + 0.2, PI]);
        neo.walk([wx + 1.4, 0, wz - 0.2], { speed: 0.5, direct: true }); tr.walk([wx + 1.9, 0, wz - 0.6], { speed: 0.5, direct: true });
        await shot(g, [wx - 0.1, 5.5, wz + 0.2], [wx, -25, wz + 0.25], { fov: 46, roll: 1.2, dur: q(g, 4), to: { pos: [wx, 2.5, wz + 0.05], roll: 2.1 }, linear: true, focus: 12, aperture: 'wide' });
        neo.place('stairs'); tr.place([-8.6, 0, 5.6, PI / 2]);
      });
      tr.walk('hall_door2', { speed: 1.5 });
      await explore(g, { at: 'hall_door', label: 'Join Trinity at the door', text: 'Follow Trinity', r: 1.8, autoExtras: 0 }, {
        far: { at: 'hall_end', label: 'Try the far door', text: 'Locked. Behind it, something hums like a hundred machines.', r: 1.6 },
        well: { at: [-10.3, 0, 6.3], label: 'Look back down the well', text: 'Thirteen floors of black and white tile. Nobody followed you up.', r: 1.0 },
      });
      await scene(g, async () => {
        neo.place([-3.9, 0, 5.6]); tr.place([-2.6, 0, 5.3]); neo.turn(tr, true); tr.turn(neo, true); still(neo); still(tr);
        await cover(g, ['hall.1'], { trinity: (a, o, i, d) => frame(g, a, 'ms', { over: o, side: 1, h: 1.1, back: 0.9, wide: 0.4, dur: d + 1 }) }, { pair: [neo, tr] });
        await cover(g, ['hall.2'], { trinity: cov('mcu', { ang: 28, h: 0.55, x: 0.2, y: 0.28 }) }, { pair: [neo, tr] });
        frame(g, neo, 'cu', { from: tr, ang: -28, x: -0.2 }); neo.anim('nod'); await hold(g, 0.9);
      }, { keep: true });
      tr.turn('door', true); tr.look(null); neo.look(null); neo.place([-3.5, 0, 5.7, 2.6]);
      shot(g, [-4.6, 1.6, 6.5], [-2.9, 1.5, 4.2], { fov: 45, span: 1.8 });
      await swipe(g, { label: 'Push up to open the door', dir: [0, 1], sec: 0.8, sfx: 'door_open', drain: 0, onStep: v => { g.prop('door').set({ state: v * 0.6 }); } });
      await g.prop('door').to({ state: 1 }, q(g, 0.4));
    } },

    { id: 'meet', title: 'Morpheus', film: [1542, 1623], set: 'lafayette', stage: NIGHT, async run(g) {
      begin(g, { mood: ROOM }); g.music('wonder', { level: 0.4 }); storm(g);
      const neo = hero(g, 'neo:casual', [-3, 0, 5, PI], { walkOnly: true }), tr = npc(g, 'trinity', 'trinity', [-2.6, 0, 4.5, PI]), mo = npc(g, 'morpheus', 'morpheus', [-2.6, 0, -3.1, PI]);
      await scene(g, async () => {
        neo.place([-2.8, 0, 3.4, PI]); tr.place([-2.2, 0, 3.2, PI]); tr.walk([-1.3, 0, 2.2], { direct: true }); neo.walk([-2.4, 0, 1.5], { direct: true }); thunder(g);
        await shot(g, [-3.3, 1.7, 3.8], [-2.0, 1.3, -3], { fov: 52, dur: q(g, 2.6), to: { pos: [-3.1, 1.65, 3.5] }, span: 3.5, aperture: 0.15 });
        mo.place([-2.6, 0, -2.8]); mo.turn(neo, true); mo.emote('smile', 0.8);
        frame(g, mo, 'mcu', { from: neo, ang: 10, el: -6, h: 0.6, y: 0.28, dur: 3, to: { h: 0.48 }, light: { key: 1.1, rim: 1.6, ang: 35, el: 20 } }); await hold(g, 0.5); await g.say('greet.1');
        mo.walk('greet_b', { speed: 1.3 });
      });
      await explore(g, { at: 'greet_a', label: 'Shake his hand', text: 'Meet Morpheus', r: 1.6, autoExtras: 0 }, {
        fire: { at: 'fireplace', label: 'Examine the fireplace', text: 'Cold ash and gilded cherubs with their faces worn away.', r: 1.4 },
      });
      await scene(g, async () => {
        const yaw = yawTo([-1.5, 0, 1.5], [-0.8, 0, 0.8]);
        neo.place([-1.5, 0, 1.5, yaw]); mo.place([...local(neo.pos, yaw, 0, 0, 1.0), yaw + PI]); tr.place([-0.4, 0, 2.4]); tr.turn(mo, true); tr.look(mo);
        const o = { pair: [neo, mo] };
        await cover(g, ['greet.2'], { morpheus: cov('mcu', { ang: 18, x: -0.15 }) }, o);
        neo.anim('handshake'); mo.anim('handshake');
        await cover(g, ['greet.3'], { neo: (a, b, i, d) => frame(g, a, 'ms', { with: b, side: 1, h: 1.3, y: 0.4, dur: d + 1, ang: 10, light: { key: 1.0, rim: 1.5, ang: 40 } }) }, o);
        await cover(g, ['greet.4'], { morpheus: (a, b, i, d) => frame(g, a, 'mcu', { over: b, side: -1, h: 0.7, dur: d + 1 }) }, o);
        mo.emote('neutral'); tr.look(null); tr.walk(['side_door', 'ops_in'], { speed: 1.8 });
      });
      await g.interact([1.3, 0, 0.4], 'Sit down', { text: 'Take a seat', r: 1.5 });
      tr.remove(); shut(g); g.control('none'); seat(neo, 'chair_b'); g.sfx('cloth'); neo.data.fidget = false;
      const o = { pair: [neo, mo] };
      await scene(g, async () => {
        mo.place([-0.6, 0, -2.5, -1.2]); mo.walk([-1.9, 0, -2.0], { speed: 0.5, direct: true }); neo.look(mo);
        await cover(g, ['alice.1'], { morpheus: (a, b, i, d) => frame(g, a, 'mw', { at: [2.3, 1.45, 0.5], h: 1.6, x: 0.25, y: 0.4, track: 2, dur: d + 1 }) }, { ...o, look: false });
        await cover(g, ['alice.2'], { neo: cov('ms', { ang: 35, h: 0.9, x: 0.25, y: 0.35 }) }, o);
        mo.place([-1.9, 0, -2.0]); mo.turn(neo, true);
        await cover(g, ['alice.3', 'alice.4'], { morpheus: [cov('mcu', { ang: -20, el: -8, x: -0.2, h: 0.6 }), over(1, 1.2)] }, o);
        seat(mo, 'chair_a'); mo.data.gestures = false; await cover(g, ['alice.5'], OTS, o);
      }, { keep: true });
      FRONT.neo(neo, mo, 0, 3);
      const v = await reply(g, [['fate.1', 'fate'], ['fate2.1', 'fate2']], { key: 'fate', who: neo });
      await scene(g, () => cover(g, [v + '.2'], FRONT, o), { keep: true });
    } },

    { id: 'truth', title: 'What is the Matrix', film: [1623, 1731], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { dim: 0, mood: ROOM }); g.music('mystery', { level: 0.4 }); storm(g, 18); const { neo, mo, o } = pair(g);
      steeple(mo, 8);
      await scene(g, () => cover(g, 'why', { morpheus: [OTS.morpheus, FRONT.morpheus, TIGHT.morpheus] }, o), { keep: true });
      FRONT.neo(neo, mo, 0, 3);
      if (await reply(g, [['what.1', 0], ['what2.1', 1]], { who: neo })) { await scene(g, () => cover(g, ['what2.2', 'what.1'], TIGHT, o), { keep: true }); }
      thunder(g); await scene(g, () => cover(g, 'offertruth', TIGHT, o), { keep: true });
      FRONT.neo(neo, mo, 0, 3);
      if (await reply(g, [['offertruth2.1', 0], ['(Nod)', 1]], { who: neo })) { neo.anim('nod'); await hold(g, 0.8); }
      // See it for yourself while he speaks.
      neo.show(false); st.lit = { who: 'morpheus', ...ROOM };
      const glimpse = (k, v) => { g.post[k] = v; g.postTarget[k] = 0; };
      await attend(g, { eye: eyeOf(neo), at: mo, fov: 50, lines: ['matrix.1', 'matrix.2'], min: 6, label: 'Look where he points you', spots: [
        { at: [0, 2.0, -4], label: 'Outside every window', text: 'The same drop runs down the glass twice.', r: 0.2, fn: () => { thunder(g, 0.8); glimpse('glitch', 0.5); } },
        { at: [-4.8, 2.3, -0.5], label: 'In the walls of this room', text: 'For an instant the plaster is made of falling numbers.', r: 0.14, fn: () => { glimpse('code', 0.6); g.sfx('glitch', { vol: 0.4 }); } },
        { at: [0.08, 0.78, -0.98], label: 'The glass of water', text: 'Even the water seems to be waiting for an instruction.', r: 0.14, fn: () => { glimpse('code', 0.35); g.sfx('code', { vol: 0.3 }); } },
        { at: [3.5, 0.9, -3.3], label: 'The telephone', text: 'A dead line. Or the only way out.', r: 0.14 },
      ] });
      neo.show(); st.lit = null;
      await scene(g, () => cover(g, ['matrix.3'], { '*': WIDE }, o), { keep: true });
      TIGHT.neo(neo, mo, 0, 3); await reply(g, [['truth.1', 0]], { who: neo });
      await scene(g, async () => {
        g.music('dread', { level: 0.4 }); g.tween(8, u => { st.dim = u; }); st.mood = DARK; steeple(mo, 12); lean(neo, 10);
        await cover(g, ['slave.1', 'slave.2'], { morpheus: [cov('cu', { ang: -12, h: 0.44, x: -0.18, to: { h: 0.36 } }), cov('cu', { ang: -28, el: -6, h: 0.38, x: -0.25, to: { h: 0.32 } })] }, o);
        frame(g, neo, 'cu', { from: mo, ang: 14, h: 0.38, x: 0.18, dur: 2 }); neo.emote('fear', 0.3); await hold(g, 1.3);
        await cover(g, ['slave.3'], { morpheus: TIGHT.morpheus }, o);
      }, { keep: true });
    } },

    { id: 'pills', title: 'Red or blue', film: [1731, 1792], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { dim: 0.6, mood: DARK }); g.music('none'); const { neo, mo, o } = pair(g);
      lean(neo, 10);
      // Blue in his right hand (screen left from Neo's seat), red in his left.
      const hands = () => { unbend(mo, true); mo.hands.R = mo.hands.L = null; if (clipOr(g, 'sit_offer')) mo.pose('sit_offer'); else { mo.ik.handR = [-0.86, 0.96, -0.24]; mo.ik.handL = [-0.86, 0.96, -0.76]; mo.hands.R = mo.hands.L = 'open'; } still(mo); st.pills = 1; };
      const palm = (part, k) => (a, b, i, d) => { st.fillL = [-0.6, 1.4, -0.5 + k * 0.4]; st.fillK = 0.2; frame(g, mo, 'ecu', { part, ang: -k * 18, el: 50, h: 0.2, fov: 28, dur: d + 1, to: { h: 0.16 }, soft: 0.3, clip: false, light: { ...DARK, key: 0.5 } }); };
      await scene(g, async () => {
        st.pillcase = [-0.1, 0.7, -1.0]; g.prop('water').show(false);
        WIDE(mo, neo, 0, 6); await g.say('pills.1');
        shot(g, [0.2, 1.02, -0.72], [-0.1, 0.73, -1.0], { fov: 30, aperture: 0.4, span: 0.25 }); st.fillL = [0.1, 1.3, -0.8];
        g.sfx('click'); await g.tween(q(g, 0.5), u => { st.caseOpen = u; }); await hold(g, 0.4);
        st.pillcase = null; g.prop('water').show(); hands(); g.music('wonder', { level: 0.5 });
        await cover(g, ['pills.2'], { '*': palm('handR', 1) }, o);
        await cover(g, ['pills.3'], { '*': palm('handL', -1) }, o);
      }, { keep: true });
      hands(); st.pillcase = null; g.prop('water').show();
      for (;;) {
        // Reflected in his lenses. Neo stays in the room so that the glass can hold him.
        st.reflect = 1; st.sel = 0; st.pick = 0; still(mo); mo.look(null);
        bend(mo, { head: [4, 0, 0], reach: { R: { at: [-0.86, 0.95, -0.26], elbow: [0.5, -1, -0.5] }, L: { at: [-0.86, 0.95, -0.74], elbow: [-0.5, -1, -0.5] } }, hand: { R: { dir: [-0.35, 0.1, 1], palm: [0, 1, -0.15] }, L: { dir: [0.35, 0.1, 1], palm: [0, 1, -0.15] } }, curl: { R: [0.22, 0.25, 0.3, 0.35], L: [0.22, 0.25, 0.3, 0.35] } });
        st.lit = { who: 'morpheus', ...DARK, key: 0.45, rim: 0.5, ang: 65, el: 35, color: '#90c8d8', spec: 0.4 }; st.keyL = [-0.2, 1.7, 0.3]; st.keyK = 0.9; st.fillL = [-0.7, 1.6, -0.5]; st.fillK = 0.2; g.grade({ exposure: -0.4 }, true);
        camSet(g, [-0.6, 1.33, -0.5], [-1.1, 1.33, -0.5], 24);
        const promise = aside(g, 'pills.4');
        const pick = await pills(g, { talk: promise, onStep: (sel, p) => { st.sel = sel; st.pick = p; } });
        await promise; st.reflect = 0; g.grade({ exposure: 0 }, true); st.lit = st.keyL = st.fillL = null; unbend(mo, true); mo.look(neo);
        if (pick === 'red') break;
        await scene(g, async () => { FRONT.neo(neo, mo, 0, 2); neo.anim('swallow'); g.sfx('gulp'); await g.fadeOut(q(g, 1), [0.02, 0.05, 0.2]); overlay(g, 'card', { text: 'Mr. Anderson', sub: 'Employee of the month. Every month.', bg: '#040a1c', color: '#8fb4ff' }); await g.say('blue.1'); await hold(g, 1.5); g.screen(null); g.post.fadeColor = [0, 0, 0]; FRONT.morpheus(mo, neo, 0, 3); await reveal(g, 0.6); await g.say('blue.2'); }, { keep: true });
      }
      g.score(250, 'red'); st.taken = 1; st.sel = 0;
      unbend(neo, true); still(neo); neo.look(null); neo.hands.R = 'fist'; st.inHand = 'neo';
      frame(g, neo, 'mcu', { from: mo, ang: 25, h: 0.6, x: 0.15, y: 0.3 });
      const B = bend(neo, { reach: { R: { part: 'mouth', off: [0.02, -0.05, 0.07], w: 0.3, elbow: [0.5, -1, 0.3] } } });
      await swipe(g, { label: 'Push up to swallow the pill', dir: [0, 1], sec: 0.7, color: '#ff4a4a', onStep: v => { B.reach.R.w = 0.3 + v * 0.7; } });
      st.inHand = null; neo.hands.R = null; unbend(neo); g.sfx('gulp');
      await scene(g, async () => {
        st.pills = 0; mo.ik = {}; mo.hands.R = mo.hands.L = null; mo.pose('sit');
        over(-1, 1.1)(neo, mo, 0, 2);
        g.prop('water').show(false); neo.hold('glass_drink'); await neo.anim('drink'); neo.hold(null); g.prop('water').show();
        mo.emote('smile'); thunder(g); TIGHT.morpheus(mo, neo, 0, 2); await hold(g, 1.2);
        stand(mo, [-0.5, 0, 0.6, 1.2]); g.prop('sidedoor').set({ state: 1 });
        frame(g, mo, 'ms', { from: neo, ang: -20, el: -8, h: 1.0 }); await g.say('follow.1');
      }, { keep: true });
    } },

    { id: 'ops', title: 'The other room', film: [1792, 1848], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1, mood: LAB }); g.music('tension', { level: 0.35 }); const { ap, cy } = crew(g);
      g.prop('door').set({ state: 0 });
      const neo = hero(g, 'neo:casual', [2.5, 0, 0.8, PI / 2]), mo = npc(g, 'morpheus', 'morpheus', [4, 0, 1, PI / 2]), tr = npc(g, 'trinity', 'trinity', [10.25, 0, 1.6, -2.6]);
      mo.hold('cellphone', 'handL'); mo.data.phone = false; mo.walk(['ops_in', 'ops_front']);
      const ops = chatter(g, [0.8, ['ops.1', 'ops.2'], 'ops.3']);
      await explore(g, { at: [9.2, 0, 1.0], label: 'Sit in the chair', text: 'Follow Morpheus and take the chair', r: 1.3, autoExtras: 0 }, {
        rack: { at: [11.4, 0, 2.7], label: 'Inspect the equipment', text: 'Telephone exchanges, oscilloscopes, a cardiac monitor. All wired into one chair.', r: 1.2 },
        mir: { at: [9.3, 0, 0.0], label: 'Look in the cracked mirror', text: 'Your reflection, split down the middle.', r: 0.9 },
      });
      g.control('none'); ops.cancel(); seat(neo, 'ops_chair'); mo.place([8.4, 0, 0.0]); mo.turn(neo, true); st.wired = 1; g.prop('sidedoor').set({ state: 0 });
      for (const a of [neo, tr, mo]) a.data.fidget = false;
      const map = { neo: cov('mcu', { yaw: -90, ang: 22, h: 0.6, x: -0.2 }), trinity: cov('mcu', { ang: -20, h: 0.6, x: 0.2, el: -5, hide: [neo] }), morpheus: cov('mcu', { ang: 18, h: 0.62, x: -0.2, el: -6 }), cypher: cov('mcu', { ang: -12, h: 0.7, x: 0.15, y: 0.4 }) };
      await scene(g, async () => {
        bend(tr, { add: { spine: [18, 0, 0] }, reach: { L: { who: 'neo', part: 'neck', off: [-0.07, -0.02, 0.03] }, R: { who: 'neo', part: 'chest', off: [-0.1, 0.05, 0.04] } } });
        await shot(g, [6.0, 2.4, 2.7], [9.6, 0.9, 0.2], { fov: 52, dur: q(g, Math.max(2.2, ops.left)), to: { pos: [6.5, 2.1, 2.4] }, span: 4, aperture: 0.1 }); await ops;
        unbend(tr, true); tr.place([10.3, 0, 1.9]); tr.turn(neo, true); tr.look(neo);
        await cover(g, 'rig', { ...map, 'rig.1': (a, b, i, d) => { neo.look(mo); map.neo(a, b, i, d, g); } }, { pair: [neo, tr], look: false });
      }, { keep: true });
      // Take in the machinery while Morpheus explains.
      neo.show(false); st.lit = { who: 'morpheus', ...LAB };
      await attend(g, { eye: eyeOf(neo), at: mo, fov: 52, lines: ['trace.1'], min: 5, label: 'Take in the machinery around you', spots: [
        { at: ap, label: 'Apoc at the console', text: 'He is searching a map with no streets on it.', r: 0.13 },
        { at: cy, label: 'The man who keeps glancing over', text: 'He smiles like someone who knows the punchline.', r: 0.13 },
        { at: [11.0, 1.4, 2.0], label: 'Your heartbeat', text: 'A hundred and ten and climbing.', r: 0.15, fn: () => g.sfx('monitor_beep') },
        { at: G(0, 1.3, 0), label: 'The cracked mirror', text: 'Nobody else in the room seems to see it.', r: 0.2 },
      ] });
      neo.show(); st.lit = null;
      await scene(g, async () => {
        await cover(g, ['trace.2'], map, { pair: [neo, mo] });
        cy.pose(null); cy.place([8.9, 0, -1.3]); cy.turn(neo, true); cy.emote('smirk'); neo.look(cy); cy.anim('shrug');
        await cover(g, ['trace.3'], map);
      }, { keep: true });
    } },

    { id: 'mirror', title: 'The mirror', film: [1848, 1915], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1, wired: 1, glass: 1, mood: LAB }); g.music('dread', { level: 0.4 }); shut(g); crew(g);
      const neo = seat(hero(g, 'neo:casual', 'ops_chair', { control: 'none' }), 'ops_chair', 'sit'), mo = npc(g, 'morpheus', 'morpheus', [8.3, 0, 0.2], { held: { handL: 'cellphone' } });
      mo.data.phone = false; mo.turn(neo, true); mo.look(neo); still(neo);
      const tr = npc(g, 'trinity', 'trinity', [7.6, 0, 2.5, 0], { base: 'operate' });
      const mir = g.prop('mirror'), mid = G(0, 1.3, 0);
      await scene(g, async () => {
        neo.emote('sleep', 0.5); bend(neo, { add: { head: [14, 0, 0], spine: [5, 0, 0] } });
        g.tween(3, u => { neo.effect('sweat', u); g.grade({ blur: u * 0.25, aberration: u * 0.35, vignette: u * 0.5 }); });
        frame(g, neo, 'cu', { ang: 8, h: 0.5, y: 0.2, dur: 3, to: { h: 0.38 }, track: 2 }); g.sfx('heartbeat'); await hold(g, 2.6);
        unbend(neo, true); neo.emote('neutral');
      }, { keep: true });
      g.grade({ blur: 0.1, aberration: 0.2, vignette: 0.3 });
      // Turned in the chair toward the glass at his right.
      const turned = (k = 1) => bend(neo, { add: { spine: [6 * k, -14 * k, 4 * k], chest: [4 * k, -16 * k, 3 * k] } });
      neo.show(false); g.sfx('mirror', { vol: 0.5 });
      await lookAround(g, eyeOf(neo), -PI / 2 - 0.2, [{ at: mid, label: 'The mirror', r: 0.3 }], { label: 'Look toward the sound', limit: 2.2, dwell: 0.5 });
      neo.show(); const B = turned(); neo.look(G(0.0, 1.3, 0)); neo.emote('awe', 0.4);
      st.keyL = G(-0.5, 1.8, 0.9); st.keyK = 0.45;
      // Watching the cracks close. The gaze drifts as the drug takes hold.
      const from = [-0.62, 1.34, 1.3], img = G(FACE[0] - lerp(0.08, 0.02, tallness(aspectOf(g))), FACE[1] - 0.05, -FACE[2]);
      inGlass(g, from, { fov: 36 });
      const cam0 = G(...from), d0 = dist(cam0, img);
      g.sfx('mirror');
      await focus(g, { eye: cam0, at: img, fov: 36, r: 0.1, sec: 4, max: 14, pull: 0.5, start: [0.12, 0.05], label: 'Keep your eyes on the healing glass', pullSfx: 'heartbeat',
        apply: (y, p, s) => { const k = 1 - s.p * 0.25, c = mix3(img, cam0, k); camSet(g, c, [c[0] + Math.sin(y) * Math.cos(p) * 2, c[1] + Math.sin(p) * 2, c[2] + Math.cos(y) * Math.cos(p) * 2], 36, 0, 0.7); g.cam.focusOverride = d0 * k; g.cam.aperture = 0.05; },
        onStep: (p, on) => { mir.set({ state: Math.max(mir.state, p) }); g.grade({ blur: on ? 0.05 * (1 - p) : 0.25, aberration: 0.25 * (1 - p) }); } });
      g.cam.focusOverride = undefined;
      mir.set({ state: 1 }); g.grade({ blur: 0, aberration: 0.1, vignette: 0.2 }); st.liquid = 0.3;
      await scene(g, async () => {
        neo.look(mo); frame(g, neo, 'mcu', { yaw: -90, ang: 20, h: 0.55, x: -0.2, dur: 3 }); await g.say('mirror.1');
        tr.pose(null); tr.turn(neo, true); tr.look(neo); frame(g, tr, 'mcu', { from: neo, ang: -15, h: 0.55, x: 0.2, dur: 2 }); await hold(g, 1.1);
        tr.pose('operate'); tr.turn(0, true); tr.look(null); neo.look(G(0.1, 1.2, 0));
      }, { keep: true });

      // Reach out and touch it.
      const hand = reachGlass(g, st, neo, B);
      await swipe(g, { label: 'Push left to touch the glass', dir: [-1, 0], sec: 1.1, sfx: 'cloth', color: SILVER, onStep: v => { st.reach = v; hand.to(v); } });
      hand.touch(); g.sfx('splash', { vol: 0.6 }); g.sfx('goo');
      neo.emote('surprise');
      // A second angle from further behind the knuckles.
      const dream = chatter(g, [['dream.1', 'dream.2']], { onLine: (id) => { if (id === 'dream.2') hand.turn(); } });
      await hold(g, 0.6);
      await swipe(g, { talk: dream, label: 'Pull right to draw your hand away', dir: [1, 0], sec: 3, drain: 0.15, sfx: 'goo', color: SILVER,
        onStep: v => { hand.pull(v); neo.effect('chrome', v > 0.5 ? (v - 0.5) * 0.28 : 0); } });
      hand.done(); neo.effect('chrome', 0.14);
      g.fx('goo', { pos: G(0.1, 1.16, 0.25), kind: 'chrome', scale: 0.4 }); g.sfx('goo', { rate: 1.3 }); thunder(g, 0.7);
      await dream;
      // He stares at the silvered hand.
      B.add = { spine: [8, -6, 0], chest: [4, -6, 0] };
      const held = neo.at(0.2, 1.14, 0.4);
      B.reach = { R: { at: held, elbow: [0.7, -1, 0] } }; B.hand = { R: { dir: [-0.2, 1, 0.25], palm: [-0.3, 0.1, -1] } }; B.grip = { R: [0.15, 0.1, 0.12, 0.18, 0.25, 0.9, 0.3, 0.9] }; neo.hands.R = 'open';
      neo.look(held); neo.emote('fear', 0.7);
      await scene(g, async () => {
        g.tween(6, u => neo.effect('chrome', 0.14 + u * 0.1));
        frame(g, neo, 'cu', { part: 'handR', off: [0, 0.04, 0], ang: 20, el: 4, x: -0.15, h: 0.36, fov: 32, dur: 2, to: { h: 0.3 }, clip: false, light: { ...LAB, key: 0.6 } });
        await hold(g, 1.4);
        await cover(g, ['dream.3', 'dream.4'], { neo: (a, b, i, d) => frame(g, a, 'mcu', { ang: 28, h: 0.66, x: 0.28, y: 0.3, dur: d + 1, tall: { ang: 38, x: 0.25, y: 0.25, span: 0.62 } }), morpheus: cov('mcu', { ang: -15, el: -6, h: 0.55, x: 0.2, light: { key: 0.75 } }) }, { pair: [neo, mo], look: false });
      }, { keep: true });
    } },

    { id: 'lock', title: 'Find him', film: [1915, 1942], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1, wired: 1, alarm: 1, mood: LAB }); g.music('action', { level: 0.8 }); shut(g); g.prop('mirror').set({ state: 1 });
      const { ap } = crew(g);
      const neo = seat(hero(g, 'neo:casual', 'ops_chair', { control: 'none' }), 'ops_chair', 'sit'); neo.effect('chrome', 0.24); neo.emote('fear'); still(neo);
      const mo = npc(g, 'morpheus', 'morpheus', 'ops_front', { base: 'phone_talk', held: { handR: 'cellphone' } }), tr = npc(g, 'trinity', 'trinity', [10.2, 0, 1.55]);
      tr.turn(neo, true); tr.look(neo); mo.turn(neo, true); still(tr);
      bend(tr, { add: { spine: [14, 0, 0] }, reach: { R: { who: 'neo', part: 'armL', off: [0, 0.05, 0] } } });
      // Fingers spread, the back of the silvered hand toward the room.
      const held = (dx = 0, dy = 0) => neo.at(0.22 + dx, 1.2 + dy, 0.42);
      const B = bend(neo, { add: { spine: [-6, 0, 0], head: [0, 0, 0] }, reach: { R: { at: held(), elbow: [0.7, -1, 0] } }, hand: { R: { dir: [-0.35, 1, 0.15], palm: [0.1, 0.1, -1] } }, grip: { R: [0.15, 0.1, 0.13, 0.18, 0.25, 1.15, 0.25, 0.85] } }); neo.hands.R = 'open'; neo.look(held());
      const map = { neo: cov('mcu', { yaw: -90, ang: 26, h: 0.7, x: 0.28, y: 0.3, tall: { ang: 36, x: 0.25, y: 0.25, span: 0.66 } }), trinity: cov('mcu', { ang: 30, el: -12, h: 0.55, x: 0.15, hide: [neo] }), morpheus: cov('mcu', { ang: 15, el: -8, h: 0.55, x: -0.2 }), apoc: (a, b, i, d) => { a.look([6.6, 1.7, -2.6]); frame(g, a, 'mcu', { at: [6.6, 1.72, -2.75], h: 0.6, x: -0.15, dur: d + 1, track: 4, light: { key: 0.9, ang: 30, color: '#b0f0d0' } }); } };
      await scene(g, async () => {
        g.tween(8, u => neo.effect('chrome', 0.24 + u * 0.1)); g.cam.handheld = 1;
        await cover(g, ['spread.1', 'spread.2', 'spread.3'], map, { gap: 0.05 });
      }, { keep: true });
      // Fight the cold climbing your arm. It cannot be stopped.
      const cries = chatter(g, [['spread.4', 'spread.5']], { gap: 0.05 });
      const push = scrubShot(g, neo, 'cu', { part: 'handR', off: [0, 0.03, 0], ang: 24, el: 4, h: 0.44, x: -0.2, y: 0.15, fov: 34, to: { h: 0.37, x: -0.15 }, clip: false, soft: 0.35, hide: [mo, tr, g.actor('cypher')],
        tall: { ang: 14, h: 0.55, x: -0.3, y: 0.2, span: 0.5, to: { h: 0.5 } } });
      let sway = 0; const c0 = neo.fx.chrome || 0.3;
      await struggle(g, { futile: true, sec: Math.max(3.5, Math.min(7, cries.left)), label: 'Shake it off! Alternate left and right, or tap', color: SILVER, sfx: 'goo',
        onPush: d => { sway = d; g.shake(0.1); },
        onStep: (v, k) => { neo.effect('chrome', lerp(c0, 0.41, v)); B.add.spine = [-6, sway * k * 8, sway * k * 4]; B.add.head = [-8 * v, -sway * k * 10, 0]; B.reach.R.at = held(sway * k * 0.05, v * 0.03); B.grip.R = [0.15 + k * 0.2, 0.1 + k * 0.15, 0.13 + k * 0.15, 0.18 + k * 0.15, 0.25 + k * 0.15, 1.15, 0.25, 0.85]; push(v); g.grade({ vignette: v * 0.6, aberration: v * 0.3 }); } });
      await cries; g.grade({ vignette: 0.2, aberration: 0 });
      ap.look(null); g.possess(ap, { control: 'none' }); ap.pose('type'); g.banner('Apoc', 'Lock on to his signal');
      g.cam.handheld = 0.5;
      const S = g.setDef.layout.scope;
      // Over Apoc's shoulder. Each stage cuts away to the chair for a moment.
      const desk = () => shot(g, [8.3, 1.75, -2.05], [S[0] - 0.05, S[1] - 0.16, S[2]], { fov: 46, span: 1.2, aperture: 0.2 });
      desk(); g.sfx('alarm', { vol: 0.5 });
      const calls = chatter(g, [['arrest.1', 'arrest.2']], { gap: 0.05 });
      let back = 0;
      await signalLock(g, { talk: calls, onStep: (v, s, dt) => { st.lock = v; st.cur = s.cur; st.target = s.target; neo.effect('chrome', 0.41 + v * 0.07); if (back > 0 && (back -= dt) <= 0) desk(); },
        onStage: i => {
          if (i === 0) { calls.swap('arrest.3'); frame(g, neo, 'cu', { ang: 15, h: 0.5, y: 0.25, dur: 2 }); back = 1.6; }
          if (i === 1) { calls.swap('arrest.4'); frame(g, tr, 'cu', { ang: 30, el: -12, h: 0.5, dur: 2, hide: [neo] }); back = 1.4; }
        } });
      st.lock = 1; await calls.cancel();
      await scene(g, async () => {
        await cover(g, ['arrest.5', 'arrest.6'], map, { gap: 0 });
        g.cam.handheld = 0; neo.effect('chrome', 0.62); B.add.head = [-15, 0, 0]; B.reach = null; B.hand = null; B.grip = null; neo.look(null); B.jaw = 1; neo.emote('fear');
        g.sfx('modem'); g.sfx('riser');
        // Down his throat.
        frame(g, neo, 'cu', { part: 'mouth', ang: 0, el: 10, h: 0.6, fov: 40, dur: q(g, 1.5), to: { h: 0.03, fov: 70 }, ease: t => t * t * t, soft: 0, clip: false, track: true, hide: [tr, mo], light: { ...LAB, key: 0.7 } });
        g.tween(q(g, 1.5), u => g.grade({ blur: u * u * 0.6, aberration: u }, true));
        await hold(g, 1.4);
        await g.fadeOut(0.1); g.music('none'); await hold(g, 0.8);
      }, { keep: true });
    } },
  ],
};
