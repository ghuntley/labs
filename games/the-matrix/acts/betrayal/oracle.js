// Chapter 17: The Oracle (4248–4666 s).
import lines from './lines/oracle.js';
import { TUNE, COAT, chapter, hero, npc, seat, sitDown, standUp, walk, face, up, sec, pause, scene, shot, drift, frame, around, ask, say, sfx, slow, award, secret, notice, explore, lead, caption, arc, eyeOf, isTall, cover as lensOn, lit, clearOf } from './lib.js';
import { bendSpoon, weighLives, haul } from './play.js';
import { damp, local, yawTo } from '../../core/util.js';

const CAM = { dist: 2.0, shoulder: 0.35 };
const neoAt = (g, at, o = {}) => hero(g, COAT.neo, at, { walkOnly: true, cam: CAM, ...o });

function potentials(g) {
  const K = {
    girl: seat(npc(g, 'girl', 'child:girl', 'girl_seat', { seed: 12 }), 'girl_seat', 'sit_floor'),
    reader: seat(npc(g, 'reader', 'child:girl', 'sofa_a', { seed: 10, held: { handR: 'book' } }), 'sofa_a', 'sit'),
    woman: seat(npc(g, 'woman', 'civilianf:casual', 'sofa_b', { seed: 5 }), 'sofa_b', 'sit'),
    // Seed 13 picks the robed novice from the cast's children.
    monk: seat(npc(g, 'monk', 'child:boy', 'meditate', { seed: 13 }), 'meditate', 'meditate'),
    boy: seat(npc(g, 'spoonboy', 'spoonboy', 'boy', { held: { handR: 'spoon' } }), 'boy', 'sit_floor'),
  };
  g.emit('tv_glow', { pos: [1.4, 0.7, 2.1], dir: [0, 0, -1], color: '#5aa8ff', intensity: 0.6 });
  return K;
}
const oracle = (g, at, o = {}) => npc(g, 'oracle', 'oracle', at, { glasses: false, ...o });
// Opposite signs keep both sides of the exchange on one side of the eyeline.
const cover = (g, neo, O, kind = 'close') => id => { const n = g.lineDef(id).who === 'neo'; single(g, n ? neo : O, n ? O : neo, kind); };
const broken = g => { g.prop('vase').show(false); g.prop('shards').show(true); };
const kneel = (g, neo) => seat(neo, 'boy_kneel', 'kneel');
// Unhurried coverage on long lenses. [size, mm]
const SIZES = { ecu: ['cu', 85], close: ['mcu', 75], medium: ['ms', 55], wide: ['mls', 40], ots: [0.62, 60] };
/** One side of the conversation in the kitchen. */
function single(g, a, b, kind = 'close', dur = 6, o = {}) {
  const isN = a.cast === 'neo', s = isN ? -1 : 1, [size, mm] = SIZES[kind] || SIZES.close;
  const base = { size, mm, from: b, ang: 0.38 * s, dur: Math.max(dur, 5), push: 0.05, aperture: kind === 'wide' ? 0.35 : 0.6, ...o };
  return lensOn(g, a, kind === 'ots' ? { ...base, over: b } : base);
}
/** Coverage once she sits: the counter runs away behind her, the fridge and the beads stand behind him. */
function atTable(g, neo, O, a, kind = 'close', dur = 6) {
  const isN = a === neo, mm = (SIZES[kind === 'ots' ? 'close' : kind] || SIZES.close)[1], s = isN ? 1 : -1;
  const y = yawTo(g.where('o_seat').pos, g.where('k_seat_at').pos) + (isN ? Math.PI : 0) + s * (isN ? 0.4 : 0.3);
  const r = lensOn(g, a, { size: kind === 'ecu' ? 0.32 : kind === 'medium' ? 0.7 : 0.44, mm, yaw: y, el: isN ? -0.1 : 0.2, x: isN ? 0.25 : -0.2, max: 2.4, free: true, dur: Math.max(dur, 6), push: 0.05, aperture: 0.65 });
  clearOf(g, isN ? O : neo);
  return r;
}
/** Conversation with a fixed pair, framed by hand so the kitchen walls stay out of the way. */
async function chat(g, neo, O, ids, kinds = ['ots', 'close', 'medium', 'close']) {
  let n = 0;
  for (const id of ids) {
    if (typeof id === 'number') { await pause(g, id); continue; }
    if (typeof id === 'function') { await id(); continue; }
    const isN = g.lineDef(id).who === 'neo', a = isN ? neo : O, b = isN ? O : neo;
    const kind = kinds[n++ % kinds.length], dur = g.lineDur(g.lineDef(id)) + 1;
    if (O.mode === 'fixed') atTable(g, neo, O, a, kind, dur);
    else single(g, a, b, kind, dur);
    a.look(b); b.look(a);
    await say(g, id);
  }
}

export default chapter({
  id: 'oracle', lines, sets: ['btr-oracle'],
  cast: [COAT.neo, COAT.morpheus, 'priestess', 'oracle', 'spoonboy', 'child:girl', 'child:boy', 'civilianf:casual'],
  clips: ['sit_floor', 'meditate', 'kneel', 'sit', 'smoke', 'look_hands'], fx: ['glass_shatter'],
  beats: [
    { id: 'welcome', title: 'The other Potentials', film: [4248, 4268], set: 'btr-oracle', async run(g) {
      const neo = neoAt(g, 'start'), M = npc(g, 'morpheus', COAT.morpheus, 'start2', { team: 'hero' }), P = npc(g, 'priestess', 'priestess', 'greet');
      potentials(g); g.music('oracle', { level: 0.3 });
      await scene(g, async () => {
        g.sfx('door_close');
        neo.place([-7.5, 0, -4.95, 1.3]); M.place([-8.05, 0, -4.2, 1.57]); P.place([-5.9, 0, -4.3, -1.9]);
        drift(g, [-8.2, 1.62, -3.6], up(P.eye, -0.15), { fov: 32, subject: P });
        await say(g, 'welcome.1', { to: neo, gesture: 'beckon' });
        g.bg(() => sitDown(g, M, 'bench'));
      });
      g.banner('The Oracle', '', 2.5);
      await lead(g, P, ['hall_end', [-1.6, 0, -1.2, 0.8]], 'Follow the priestess', { speed: 1.5, r: 3 });
      await scene(g, async () => {
        seat(M, 'bench'); M.glasses = false;
        // The room opens past her shoulder: sofa, copper relief and the children.
        neo.place([-1.6, 0, 1.9, 2.6]); P.place([0.62, 0, -0.3]).turn(-1.1, true); P.look([-1.6, 1.6, 1.2]);
        await shot(g, [0.5, 1.5, 1.9], [2.0, 1.2, -1.6], { fov: 32, to: { pos: [-0.2, 1.45, 1.9], look: [0.0, 1.3, -2.4] }, dur: 3.2, aperture: 0.35, subject: P, focus: 2.35, tall: { look: [0.6, 1.25, -2.4], to: { pos: [0.3, 1.45, 1.9], look: [0.6, 1.3, -2.4] } } });
        face(P, neo); P.turn(neo, true); neo.turn(P, true); lensOn(g, P, { size: 'mcu', mm: 60, from: neo, ang: 0.4, max: 2.2 });
        await say(g, 'welcome.3', { to: neo });
        P.look(null); neo.look(null);
      });
      g.bg(async () => { await walk(g, P, ['k_door', 'k_in']); P.show(false); });
      await pause(g, 0.5);
    } },

    { id: 'potentials', title: 'Waiting room', film: [4268, 4288], set: 'btr-oracle', async run(g) {
      const neo = neoAt(g, 'w_door'), K = potentials(g), blocks = g.prop('blocks');
      seat(npc(g, 'morpheus', COAT.morpheus, 'bench', { glasses: false }), 'bench').emote('sleep');
      g.music('oracle', { level: 0.35 });
      const stop = notice(g, [K.woman, K.boy, K.reader], 3.5);
      const opts = {
        blocks: { at: 'girl_at', label: 'Watch the floating blocks', r: 1.3, look: K.girl, run: async () => {
          g.control('none');
          neo.place([0.4, 0, -0.3], 0.5); const G = K.girl, e = eyeOf(G);
          // One hand raised under the blocks, the television glowing behind her.
          G.ik = { handR: G.at(0.3, e[1] - 0.1, 0.2) }; G.hands = { L: null, R: 'open' }; G.data.gestures = false;
          drift(g, local(e, G.yaw, -0.3, 0.3, 2.3), local(e, G.yaw, 0.1, 0.08, 0.1), { fov: 25, aperture: 0.55, fit: 1.0, subject: G }); clearOf(g, neo, K.monk, K.boy);
          lit(g, { who: 'girl', solo: true, k: 1.0, r: 1.1, rim: '#70c0f0', ang: 75 }); g.grade({ exposure: -1.0 });
          blocks.to({ state: 2 }, 1.2); g.sfx('spoon', { rate: 0.6 });
          await say(g, 'pot_blocks.1', { to: neo, actor: 'girl' });
          await g.qte({ kind: 'hold', action: 'interact', label: 'Let go', holdSec: 1, window: 4 });
          blocks.to({ state: 3 }, 1.5); g.sfx('whoosh_cine', { vol: 0.4 }); await pause(g, 1.4); blocks.to({ state: 1 }, 2);
          K.girl.ik = {}; K.girl.hands = { L: null, R: null }; g.grade({ exposure: 0 }); secret(g, 'blocks', 'Let go'); g.control('walk'); g.cam.follow({ ...CAM, blend: 0.5 });
        } },
        reader: { at: 'sofa_at', label: 'Peek at her book', r: 1.2, look: K.reader, run: async () => { await say(g, 'pot_read.1', { to: neo, actor: 'reader' }); secret(g, 'reader', 'Shh'); } },
        tv: { at: 'tv_at', label: 'Look at the television', r: 1.1, look: [1.4, 0.7, 2.4], run: async () => {
          g.control('none'); g.prop('tvscreen').set({ state: 2 });
          neo.place([2.4, 0, 0.9]); drift(g, [1.75, 0.85, 1.35], [1.4, 0.7, 2.35], { fov: 40, tall: { pos: [1.85, 0.9, 0.95] }, fit: 0.85 });
          await say(g, 'pot_tv.1'); g.prop('tvscreen').set({ state: 1 });
          secret(g, 'tv', 'Rabbits again'); g.control('walk'); g.cam.follow({ ...CAM, blend: 0.5 });
        } },
        chess: { at: 'chess_at', label: 'Study the chessboard', r: 1.1, look: [-3.45, 0.7, -1.3], run: async () => { g.toast('Mid-game. Every white piece is a spoon.', 3.5); secret(g, 'chess', 'Curious'); } },
      };
      await explore(g, { at: 'boy_at', label: 'Approach the boy with the spoons', text: 'Wait with the other Potentials', r: 1.3 }, opts, { auto: 2 });
      stop();
    } },

    { id: 'spoon', title: 'There is no spoon', film: [4288, 4354], set: 'btr-oracle', async run(g) {
      const neo = neoAt(g, 'boy_at', { control: 'none' }), K = potentials(g), boy = K.boy, sp = g.prop('spoon');
      g.music('oracle', { level: 0.4 });
      // Clean singles: the reeded cabinet stands left of the boy and the open wall unit right of him.
      const onBoy = (o = {}) => { lensOn(g, boy, { size: 0.4, mm: 55, ang: -0.4, el: 0.12, x: -0.25, y: 0.3, free: true, push: 0.06, ...o }); clearOf(g, neo); lit(g, { who: 'spoonboy', side: -1, k: 1.3, ang: 70, pool: 0.12 }); };
      const onNeo = (o = {}) => { lensOn(g, neo, { size: 0.52, mm: 55, ang: 0.4, el: -0.22, x: 0.2, y: 0.4, max: 1.3, free: true, push: 0.06, ...o }); lit(g, { who: 'neo', side: 1 }); };
      // Spoon held up between them, hollow toward whoever studies it.
      const hold = (who, side = 0.1, f = 0.3, dy = 0.42) => { const e = eyeOf(who), p = who.at(side, 0, f); sp.set({ pos: [p[0], e[1] - dy, p[2]], yaw: who.yaw + Math.PI, visible: true }); sp.data.by = who.id; sp.data.see = who.id; who.ik = { handR: [p[0], e[1] - dy, p[2]] }; who.hands = { L: null, R: 'pinch' }; };
      // Insert shot: `who` sits at (sx, sy) on screen and the spoon is composed in front of the lens.
      // `tall` replaces any of these on a narrow screen.
      const insert = (who, o) => {
        if (o.tall && isTall(g)) o = { ...o, ...o.tall, spoon: { ...o.spoon, ...o.tall.spoon } };
        const { ang = 0, d = 1.2, lift = 0, fov = 20, sx = 0, sy = 0, ap = 0.12, push = 0, dur: T = 8, focus } = o;
        const e = eyeOf(who), yaw = who.yaw + ang, pos = local(e, yaw, 0, lift, d), th = Math.tan(fov * Math.PI / 360) * d;
        const look = local(e, yaw, sx * th * (isTall(g) ? 0.6 : 16 / 9), -sy * th, 0);
        if (push) drift(g, pos, look, { fov, aperture: ap, push, dur: T, focus, subject: who }); else shot(g, pos, look, { fov, aperture: ap, focus, subject: who });
        sp.set({ visible: true }); sp.data.stage = { cut: g.cam.cuts, ...o.spoon };
      };
      await scene(g, async () => {
        neo.show(false);
        await shot(g, boy.at(0, 1.6, 1.1), boy.at(0.2, 0, 0.5), { fov: 45, to: { look: up(boy.eye, -0.05) }, dur: 1.8 });
        // The boy's spoon folds over in front of him.
        boy.hold(null); boy.data.glance = false; boy.data.fidget = false; boy.look(local(eyeOf(boy), boy.yaw, 0.08, -0.08, 0.4));
        insert(boy, { ang: -0.3, d: 1.0, lift: 0.06, fov: 20, sx: 0.45, sy: 0.15, ap: 0.1, spoon: { dist: 0.6, x: -0.35, y: 0.3, size: 0.56, back: true, turn: 0.7, bend: [-0.6, 0, 0.8], max: 2.3, hold: 0.6, see: [-1.0, 1.4, -1.5], span: 80 },
          tall: { sx: 0.2, sy: 0.5, fov: 24, spoon: { x: 0.1, y: -0.05, size: 0.26 } } });
        await pause(g, 0.4);
        g.sfx('spoon'); await sp.to({ state: 1 }, sec(g, 1.4)); await pause(g, 0.5); await sp.to({ state: 0 }, sec(g, 0.6));
        neo.show(true); boy.look(null);
        kneel(g, neo); onNeo({ push: 0.1 }); await pause(g, 0.8);
      }, { keepCamera: true });
      kneel(g, neo); boy.ik = {}; boy.hands = { L: null, R: null }; boy.hold('spoon'); sp.set({ visible: false, state: 0 });
      onBoy();
      await g.interact(null, 'Take the spoon');
      boy.anim('give', { upper: true }); neo.anim('take', { upper: true }); await pause(g, 0.6);
      boy.hold(null); hold(neo); g.sfx('glass_clink', { vol: 0.4 });
      await scene(g, async () => {
        onBoy(); await say(g, 'spoon.1', { to: neo });
        onNeo(); await say(g, 'spoon.3', { to: boy });
        onBoy({ size: 0.35, push: 0.1, dur: 10 }); await say(g, 'spoon.4', { to: neo });
        await pause(g, 0.4);
        await say(g, 'spoon.6', { to: neo });
      }, { keepCamera: true });
      // The three framings of the film: the back of the spoon beside Neo's face, his own face upside down
      // in the hollow, and the spoon folding over in front of the boy.
      neo.ik = {}; neo.data.glance = false; neo.data.fidget = false; boy.data.glance = false; boy.data.fidget = false;
      const E = eyeOf(neo);
      const beside = (o = {}) => { neo.look(local(E, neo.yaw, 0.1, -0.04, 0.6)); insert(neo, { ang: -0.12, d: 1.25, fov: 12, sx: 0.28, sy: 0.02, ap: 0.06, ...o,
        spoon: { dist: 0.8, x: -0.55, y: 0.22, size: 0.62, back: true, turn: -0.4, tilt: 0.1, bend: [-0.3, 0, 1], max: 0.7, hold: 0.8, see: 'spoonboy', span: 0.8, glint: 1.2, even: 0.5, gain: 0.85, sat: 0.45, cool: 0.8 },
        tall: { sx: 0.2, sy: 0.4, fov: 20, spoon: { x: -0.45, y: -0.2, size: 0.28 } } }); };
      const within = () => { neo.look(local(E, neo.yaw, 0, -0.05, 0.4)); insert(neo, { ang: 2.9, d: 0.05, fov: 30, ap: 0.6, focus: 0.4,
        spoon: { x: 0.15, y: 0.25, size: 0.62, turn: -0.2, bend: [-0.8, 0, 0.6], max: 1.3, hold: 0.7, see: 'neo', hide: 'neo', even: 0.6, gain: 1.1 },
        tall: { spoon: { x: 0.15, y: 0.15, size: 0.36 } } }); };
      const folding = () => { neo.look(local(E, neo.yaw, 0, -0.05, 0.4)); boy.look(E); insert(boy, { ang: -0.3, d: 1.05, lift: 0.05, fov: 20, sx: 0.5, sy: 0.05, ap: 0.05, focus: 0.92,
        spoon: { dist: 0.85, x: -0.4, y: 0.1, size: 0.66, turn: 0.5, tilt: -0.1, bend: [-1, 0, 0.25], base: 0.4, max: 1.3, hold: 0.15, see: 'neo', hide: 'neo', face: 0.3, span: 0.62, from: 0.8, even: 0.8, gain: 1.1, glint: 0.4, sat: 0.6, cool: 0.7 },
        tall: { sx: 0.3, sy: 0.45, fov: 24, spoon: { x: -0.15, y: -0.15, size: 0.28 } } }); };
      // Cooler, harder light for the close work, as in the film.
      g.look(g.lookId, { fill: { key: 0.08, rim: 0.25, color: '#e8f0f0', rimColor: '#f0f4e8' }, grade: { sat: 0.8, contrast: 1.15, strength: 0.3, balance: [0.94, 1.02, 1.0] } });
      g.btr.light = { key: '#eef0e8', rim: '#e0ecec', k: 1.3, ang: 78, el: 28, fill: 0.04 };
      let view = 0;
      beside(); neo.emote('focus', 0.6);
      const r = await bendSpoon(g, {
        onForce: () => { if (!g.line) g.say('force.1', { wait: false }); },
        tick: (s, dt) => {
          sp.state = damp(sp.state, s.v, 6, dt); sp.data.sway = s.x; sp.data.shake = s.forcing ? 1 : 0;
          g.intensity(0.3 + s.v * 0.6); g.grade({ vignette: s.v * 0.4 });
          if (view === 0 && s.v > 0.3) { view = 1; within(); } else if (view === 1 && s.v > 0.65) { view = 2; folding(); }
        },
      });
      g.carry.btrSpoon = r.forced === 0;
      if (!r.forced) award(g, TUNE.scoreClean, 'No spoon');
      await scene(g, async () => {
        sp.data.shake = 0; sp.data.sway = 0; sp.to({ state: 1.2 }, 1); g.sfx('spoon', { rate: 0.7 });
        beside({ push: 0.06, dur: 4 }); neo.emote('awe', 0.6); await say(g, 'bent.1');
        const P = npc(g, 'priestess', 'priestess', neo.at(-0.6, 0, -0.5)); P.turn(neo, true); P.ik = { handR: up(neo.at(-0.18, 0, 0), 1.08) };
        around(g, P, -0.35, -0.3, 1.1, { fov: 32, dy: -0.08, skip: [P, neo] });
        await say(g, 'call.1', { to: neo }); P.ik = {};
        beside(); await pause(g, 0.3);
        g.sfx('spoon', { rate: 1.5 }); sp.to({ state: 0 }, 0.15); neo.emote('surprise'); neo.look(P);
        g.grade({ vignette: 0 }); await pause(g, 0.9);
        sp.set({ visible: false }); neo.look(null);
        boy.emote('smile'); onBoy(); await pause(g, 1.4);
      }, { keepCamera: true });
    } },

    { id: 'kitchen', title: 'Cookies in the oven', film: [4354, 4382], set: 'btr-oracle', async run(g) {
      const neo = neoAt(g, [-1.5, 0, 0.6, 2.3]); potentials(g).boy.emote('smile');
      const O = seat(oracle(g, 'stool'), 'stool', 'sit', 0.5);
      g.music('oracle', { level: 0.3 });
      await g.reach('k_door', { text: 'Go through to the kitchen', r: 1.2 });
      g.control('none');
      g.prop('beads').to({ state: 1 }, 0.6); sfx(g, 'glass_clink', { vol: 0.5, rate: 0.7 });
      await scene(g, async () => {
        neo.place('passage'); walk(g, neo, 'k_in', { speed: 1.2 });
        drift(g, [3.5, 1.55, -8.0], [2.8, 1.5, -4.8], { fov: 30, subject: neo });
        await pause(g, 1.5); g.prop('beads').to({ state: 0 }, 1);
        neo.place([2.0, 0, -5.75, 2.9]);
        // Square on to the stove wall, she sits left of centre beside the oven with her back to us.
        drift(g, [3.45, 1.35, -5.6], [3.05, 1.02, -9.3], { fov: 31, aperture: 0.3, push: 0.06, subject: O, fit: 1.6, tall: { pos: [2.7, 1.3, -5.6], look: [2.55, 1.0, -9.3] } });
        clearOf(g, neo);
        await say(g, 'kitchen.1');
        single(g, neo, O, 'medium'); await say(g, 'kitchen.2', { to: O });
        drift(g, [3.6, 1.35, -5.7], [2.9, 1.15, -8.8], { fov: 32, aperture: 0.35, subject: O, fit: 1.4 }); clearOf(g, neo);
        await standUp(g, O, 'o_range'); O.turn(neo);
        await say(g, 'kitchen.3', { to: neo });
        await say(g, 'kitchen.4', { gesture: 'laugh' });
      });
    } },

    { id: 'vase', title: 'The vase', film: [4382, 4415], set: 'btr-oracle', async run(g) {
      const neo = neoAt(g, 'k_in', { control: 'none' }), O = oracle(g, 'o_range'), vase = g.prop('vase');
      neo.place([2.3, 0, -5.7, 2.9]); face(neo, O); neo.turn(O, true); O.turn(neo, true);
      g.music('oracle', { level: 0.3 });
      await scene(g, async () => { single(g, O, neo, 'wide'); await say(g, 'vase.1', { to: neo }); }, { keepCamera: true });
      single(g, neo, O, 'medium');
      await g.interact(null, 'Look for the vase');
      await scene(g, async () => {
        g.say('vase.2', { wait: false }); neo.turn(vase.pos); neo.anim('turn_l');
        await pause(g, 0.6);
        neo.place([2.35, 0, -5.45], yawTo([2.35, 0, -5.45], vase.pos));
        shot(g, [1.75, 1.15, -6.5], [1.9, 1.05, -5.2], { fov: 42, to: { look: [2.0, 0.3, -5.55] }, dur: 1.3, aperture: 0.4 });
        slow(g, 0.9, 0.35);
        await vase.to({ pos: [2.0, 0.05, -5.55], rot: [1.4, 0.5, 0.6] }, 0.45, t => t * t);
        vase.destroy({ dir: [0.3, 0.5, -0.5], force: 3 }); g.prop('shards').show(true);
        g.sfx('glass_break', { pos: vase.pos }); caption(g, '[glass shatters]'); g.shake(0.2);
        neo.anim('recoil'); await pause(g, 0.8);
        neo.turn(O);
        await chat(g, neo, O, ['vase.3', 'vase.5', 'vase.6'], ['medium', 'ots', 'close']);
        walk(g, O, 'o_sink2');
        O.hold('cigarette');
        await chat(g, neo, O, ['vase.7'], ['medium']);
      }, { keepCamera: true });
    } },

    { id: 'look', title: 'Know thyself', film: [4415, 4475], set: 'btr-oracle', async run(g) {
      broken(g);
      const neo = neoAt(g, [2.4, 0, -5.8, 2.6]), O = oracle(g, 'o_sink2', { held: { handR: 'cigarette' } });
      g.music('oracle', { level: 0.35 });
      await g.reach('k_mid', { text: 'Step closer to the Oracle', r: 0.6 });
      g.control('none');
      await scene(g, async () => {
        await walk(g, neo, 'k_mid'); await walk(g, O, 'o_near'); face(neo, O);
        O.turn(neo, true); neo.turn(O, true);
        arc(g, O, { from: 1.3, to: 0.6, radius: 1.5, fov: 24, dur: 7 });
        await say(g, 'look.4', { to: neo });
      }, { keepCamera: true });
      face(neo, O); single(g, neo, O, 'close');
      const a = await ask(g, ['ans_no.1', 'ans_deny.1'], { prompt: 'Are you the One?', key: 'answer', cover: cover(g, neo, O) });
      g.carry.btrAnswer = a;
      await scene(g, async () => { O.anim('point', { upper: true }); single(g, O, neo, 'medium'); await pause(g, 0.6); }, { keepCamera: true });
      drift(g, [3.9, 1.75, -7.3], [2.8, 2.0, -4.8], { fov: 45, tall: { look: [2.8, 2.3, -4.8] }, fit: 1.2 });
      await g.interact(null, 'Read the sign');
      await scene(g, async () => {
        neo.turn([2.8, 0, -4.8]); neo.look([2.8, 2.4, -4.8]);
        shot(g, [3.5, 1.7, -6.7], [2.8, 1.9, -4.8], { fov: 36, to: { look: [2.8, 2.36, -4.83], fov: 26 }, dur: 1.1, fit: 1.15 });
        await say(g, 'sign.1');
        neo.look(O); neo.turn(O);
        await chat(g, neo, O, ['sign.3'], ['close']);
      }, { keepCamera: true });
    } },

    { id: 'exam', title: 'The examination', film: [4475, 4528], set: 'btr-oracle', async run(g) {
      broken(g);
      const neo = neoAt(g, 'k_mid', { control: 'none' }), O = oracle(g, 'o_near');
      face(neo, O); neo.turn(O, true); O.turn(neo, true);
      g.music('oracle', { level: 0.3 });
      await scene(g, async () => {
        single(g, O, neo, 'medium'); O.anim('glasses_on'); g.after(0.6, () => { O.glasses = true; });
        await say(g, 'exam.1', { to: neo });
        await chat(g, neo, O, ['exam.2'], ['ots']);
      }, { keepCamera: true });
      single(g, neo, O, 'ots');
      await g.qte({ kind: 'hold', action: 'interact', label: 'Say ahh', holdSec: TUNE.examHoldSec, window: 4 });
      await scene(g, async () => { neo.emote('surprise'); await say(g, 'exam.3'); }, { keepCamera: true });
      frame(g, O, 'two', { from: neo });
      await haul(g, { text: 'Hold out your hands', sub: 'Palms up', label: 'Offer', sec: 0.8, col: '#ffd890', sfx: 'cloth', onStart: () => neo.pose('offer_hands') });
      await scene(g, async () => {
        neo.pose('offer_hands'); O.look(neo.at(0, 1.22, 0.4)); O.anim('nod');
        drift(g, neo.at(0.75, 1.95, 0.75), neo.at(0, 1.22, 0.4), { fov: 40 }); await pause(g, 1.6);
        neo.pose('idle');
        await chat(g, neo, O, ['verdict.1'], ['ots']);
      }, { keepCamera: true });
      single(g, neo, O, 'ots');
      await ask(g, [{ line: 'verdict.2', value: 1 }], { prompt: 'She is waiting for your line', limit: 6 });
      await scene(g, async () => {
        await chat(g, neo, O, ['verdict.3', 'verdict.4', 'verdict.5', 'verdict.7'], ['ots', 'close', 'ots', 'medium']);
        O.anim('glasses_off'); g.after(0.6, () => { O.glasses = false; });
        g.grade({ desat: 0.25 });
        neo.look(null); single(g, neo, O, 'medium'); neo.anim('look_hands'); await pause(g, 1.8);
        g.grade({ desat: 0 });
      }, { keepCamera: true });
    } },

    { id: 'fate', title: 'One life in each hand', film: [4528, 4603], set: 'btr-oracle', async run(g) {
      broken(g);
      const neo = neoAt(g, [2.6, 0, -6.6, 1.9]), O = oracle(g, 'o_sink');
      g.music('oracle', { level: 0.25 });
      g.say('verdict.9', { wait: false }); neo.anim('laugh', { upper: true });
      await g.until(() => !g.line, 5);
      await g.interact(O, 'Talk to the Oracle', { text: 'Ask about Morpheus', r: 2.2 });
      g.control('none');
      await scene(g, async () => {
        g.music('sorrow', { level: 0.3, fade: 2 }); g.grade({ vignette: 0.35 });
        // She has crossed to her chair and speaks with the kitchen behind her.
        O.place([2.35, 0, -7.5]); neo.place([2.4, 0, -5.7]); O.turn(neo, true); neo.turn(O, true);
        O.look(local(eyeOf(O), 0.12, 0, -0.18, 1.2)); neo.look(O); O.emote('sad', 0.6);
        lensOn(g, O, { size: 0.42, mm: 70, yaw: 0.42, el: 0.1, x: -0.05, y: 0.3, max: 2.3, free: true, dur: 8, push: 0.06, aperture: 0.7 }); clearOf(g, neo);
        await say(g, 'fate.1');
        await chat(g, neo, O, ['fate.2'], ['medium']);
        drift(g, [5.3, 1.6, -7.4], [2.1, 1.05, -6.9], { fov: 36, push: 0.06, subject: O, tall: { look: [1.8, 1.0, -7.0] } });
        walk(g, neo, 'k_seat_at');
        await sitDown(g, O, 'o_seat'); O.hold('cigarette'); O.emote('neutral');
        await chat(g, neo, O, ['fate.3'], ['medium']);
      }, { keepCamera: true });
      neo.place('k_seat_at'); seat(O, 'o_seat'); O.hold('cigarette');
      neo.look(O); O.look(neo); atTable(g, neo, O, neo);
      await ask(g, ['fate_yes.1', 'fate_no.1'], { cover: () => atTable(g, neo, O, neo), key: 'fate' });
      await scene(g, async () => {
        await chat(g, neo, O, ['fate.4', 'fate.5', 'fate.6', 'fate.7', 'fate.8'], ['close', 'close', 'close', 'medium', 'ecu']);
      }, { keepCamera: true });
      neo.look(null); neo.pose('offer_hands');
      shot(g, neo.at(0.25, 2.05, 1.25), neo.at(0, 1.3, 0.35), { fov: 48, aperture: 0.2, fit: 1.0 });
      g.carry.btrHand = await weighLives(g);
      await scene(g, async () => { neo.pose('idle'); await chat(g, neo, O, ['hand.1'], ['close']); }, { keepCamera: true });
    } },

    { id: 'cookie', title: 'Take a cookie', film: [4603, 4645], set: 'btr-oracle', async run(g) {
      broken(g);
      const neo = neoAt(g, 'k_seat_at', { control: 'none' }), O = seat(oracle(g, 'o_seat'), 'o_seat'), plate = g.prop('cookies');
      g.music('oracle', { level: 0.3, fade: 2 });
      await scene(g, async () => { await chat(g, neo, O, ['comfort.1', 'comfort.3'], ['close', 'medium']); }, { keepCamera: true });
      await scene(g, async () => {
        drift(g, [2.2, 1.25, -6.3], up(plate.pos, 0.03), { fov: 38 });
        await say(g, 'comfort.4', { to: neo });
      }, { keepCamera: true });
      g.control('walk');
      await g.interact([2.1, 0, -6.4], 'Take a cookie', { text: 'Take a cookie', r: 1.2 });
      g.control('none');
      await scene(g, async () => {
        neo.place([2.12, 0, -6.3]); neo.turn(plate.pos, true); neo.look(plate.pos); O.look(neo);
        drift(g, [2.3, 1.5, -8.4], [2.0, 1.1, -6.5], { fov: 34, dur: 3, fit: 1.2, subject: neo });
        neo.anim('take'); neo.look(plate.pos); neo.ik = { handR: up(plate.pos, 0.08) };
        await pause(g, 0.55); plate.set({ state: 1 }); neo.hold('cookie'); neo.ik = {}; g.sfx('click', { vol: 0.4 });
        await pause(g, 0.3);
        neo.look(O); O.emote('smile'); atTable(g, neo, O, O); await pause(g, 1.2);
        await g.fadeOut(sec(g, 0.6));
      }, { keepCamera: true });
    } },

    { id: 'leave', title: 'For you alone', film: [4645, 4666], set: 'btr-oracle', stage: { variant: 'dim' }, async run(g) {
      const neo = neoAt(g, 'hall_end'); neo.hold('cookie');
      const M = seat(npc(g, 'morpheus', COAT.morpheus, 'bench', { glasses: false }), 'bench'); M.emote('sleep');
      g.music('mystery', { level: 0.25 });
      await scene(g, async () => {
        walk(g, neo, [-4.2, 0, -4.2], { speed: 1.1 });
        await shot(g, [-7.2, 1.05, -4.2], [-4.5, 1.3, -4.6], { fov: 34, to: { pos: [-7.0, 1.1, -4.3] }, dur: 2, subject: M });
      });
      await g.interact('bench_at', 'Tell Morpheus', { text: 'Return to Morpheus', r: 1.5 });
      g.control('none');
      await scene(g, async () => {
        neo.place('bench_at'); M.emote('neutral'); M.look(neo);
        neo.place([-4.3, 0, -4.3]); await standUp(g, M, [-5.5, 0, -4.6]); M.turn(neo, true); neo.turn(M, true); face(neo, M);
        arc(g, M, { from: 0.9, to: 0.45, radius: 1.4, fov: 34, dur: 6 });
        await say(g, 'leave.1', { to: neo });
        M.anim('glasses_on'); await pause(g, 0.6); M.glasses = true; await pause(g, 0.4);
        M.look(null); M.turn(null); walk(g, M, 'start');
        neo.turn(null); neo.look(neo.at(0.1, 1.1, 0.4)); neo.emote('sad', 0.6);
        neo.turn(null); neo.yaw = -1.57; neo.look(neo.at(0.1, 1.1, 0.4));
        lensOn(g, neo, { size: 'mcu', mm: 60, ang: -0.4, push: 0.05 });
        await pause(g, 2.2); await g.fadeOut(sec(g, 0.8));
      }, { keepCamera: true });
    } },
  ],
});
