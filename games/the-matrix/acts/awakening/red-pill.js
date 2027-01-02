import lines from './lines/red-pill.js';
import { clipOr, begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, explore, qte, cut, reveal, chatter, follow, lerp, clamp, camSet, thunder, damp, aside } from './lib.js';
import { overlay, holdFill, pills, signalLock, lookAround, steady } from './play.js';

const NIGHT = { variant: 'night' };
function pair(g) {
  const neo = seat(hero(g, 'neo:casual', 'chair_b', { control: 'none' }), 'chair_b', 'sit'), mo = npc(g, 'morpheus', 'morpheus', 'chair_a', { base: 'sit' });
  return { neo, mo };
}
const D = (pos, look, fov, to) => (a, o, i, d) => shot(a.g, pos, look, { fov, dur: d, to: to ? { pos: to } : { fov: fov - 2 }, linear: true });
const OTS = { morpheus: D([2.2, 1.35, 0.05], [-1.3, 1.2, -0.5], 32, [2.05, 1.35, 0.0]), neo: D([-2.2, 1.4, 0.05], [1.3, 1.2, -0.5], 32, [-2.05, 1.4, 0.0]) };
const FRONT = { morpheus: D([0.1, 1.22, -0.42], [-1.3, 1.17, -0.5], 28, [-0.05, 1.22, -0.43]), neo: D([-0.1, 1.22, -0.42], [1.3, 1.17, -0.5], 28, [0.05, 1.22, -0.43]) };
const WIDE = (a, o, i, d) => shot(a.g, [0, 1.0, 3.4], [0, 0.95, -0.6], { fov: 42, dur: d, to: { pos: [0, 1.0, 3.1] }, linear: true, span: 4.4, tall: { pos: [2.6, 1.7, 2.6], look: [-0.2, 0.9, -0.6] } });
function crew(g) {
  return { ap: npc(g, 'apoc', 'apoc', 'ops_apoc', { base: 'type' }), cy: npc(g, 'cypher', 'cypher:coat', 'ops_cypher', { base: 'operate' }), sw: npc(g, 'switch', 'switch', 'ops_switch', { base: 'type' }) };
}
function storm(g, every = 14) { let t = 5; g.every(dt => { t -= dt; if (t <= 0) { t = every * (0.6 + g.rand() * 0.8); thunder(g, 0.6); } }); }

export default {
  id: 'red-pill', lines, sets: ['lafayette'], cast: ['neo:casual', 'morpheus', 'trinity', 'apoc', 'switch', 'cypher:coat'], clips: ['handshake', 'drink', 'swallow'], fx: ['lightning', 'ripple', 'goo'],
  beats: [
    { id: 'arrive', title: 'Hotel Lafayette', film: [1510, 1542], set: 'lafayette', stage: NIGHT, async run(g) {
      begin(g); g.music('mystery', { level: 0.4 }); g.prop('door').set({ state: 0 }); storm(g);
      const neo = hero(g, 'neo:casual', 'stairs', { walkOnly: true }), tr = npc(g, 'trinity', 'trinity', [-8.6, 0, 5.6, Math.PI / 2]);
      await scene(g, async () => { reveal(g, 0.8); await shot(g, [-12.6, 5.5, 5.5], [-12.6, -20, 5.6], { fov: 60, dur: q(g, 3.5), to: { pos: [-12.6, 4.5, 5.5], roll: 1.2 }, linear: true }); });
      tr.walk('hall_door2', { speed: 1.5 });
      await explore(g, { at: 'hall_door', label: 'Join Trinity at the door', text: 'Follow Trinity', r: 1.8, autoExtras: 0 }, {
        far: { at: 'hall_end', label: 'Try the far door', text: 'Locked. Behind it, something hums like a hundred machines.', r: 1.6 },
      });
      await scene(g, async () => {
        neo.place('hall_door'); tr.place('hall_door2'); neo.turn(tr, true); tr.turn(neo, true);
        await cover(g, 'hall', { trinity: D([-4.6, 1.7, 6.4], [-2.5, 1.6, 5.1], 36, [-4.4, 1.7, 6.3]) }, { pair: [neo, tr] });
        g.sfx('door_open'); await g.prop('door').to({ state: 1 }, 1);
      });
    } },

    { id: 'meet', title: 'Morpheus', film: [1542, 1623], set: 'lafayette', stage: NIGHT, async run(g) {
      begin(g); g.music('wonder', { level: 0.4 }); storm(g);
      const neo = hero(g, 'neo:casual', [-3, 0, 5, Math.PI], { walkOnly: true }), tr = npc(g, 'trinity', 'trinity', [-2.4, 0, 4.6, Math.PI]), mo = npc(g, 'morpheus', 'morpheus', 'window');
      await scene(g, async () => {
        tr.walk([-1.6, 0, 2.8]); neo.walk([-2.6, 0, 2.4], { direct: true }); thunder(g);
        await shot(g, [-3.6, 1.9, 3.7], [-0.5, 1.4, -3], { fov: 50, dur: q(g, 2.5), to: { pos: [-3.3, 1.8, 3.0] } });
        mo.turn(neo); mo.emote('smile', 0.8); g.cam.frame(mo, 'medium', { from: neo, dur: 3 }); await hold(g, 0.8); await g.say('greet.1');
        mo.walk('greet_b', { speed: 1.3 });
      });
      await explore(g, { at: 'greet_a', label: 'Shake his hand', text: 'Meet Morpheus', r: 1.6, autoExtras: 0 }, {
        fire: { at: 'fireplace', label: 'Examine the fireplace', text: 'Cold ash and gilded cherubs with their faces worn away.', r: 1.4 },
      });
      await scene(g, async () => {
        neo.place('greet_a'); mo.place('greet_b');
        await cover(g, ['greet.2'], { '*': 'medium' }, { pair: [neo, mo] });
        neo.anim('handshake'); mo.anim('handshake');
        await cover(g, ['greet.3', 'greet.4'], { '*': ['two', 'ots'] }, { pair: [neo, mo] });
        mo.emote('neutral'); tr.walk(['side_door', 'ops_in'], { speed: 1.8 });
      });
      await g.interact([1.3, 0, 0.4], 'Sit down', { text: 'Take a seat', r: 1.5 });
      tr.remove(); g.control('none'); seat(neo, 'chair_b'); g.sfx('cloth');
      await scene(g, async () => {
        mo.place([0.2, 0, -2.4, 0.4]); mo.walk([-1.6, 0, -2.0], { speed: 0.8 });
        await cover(g, ['alice.1', 'alice.2'], { morpheus: D([2.3, 1.3, 0.4], [-1, 1.6, -2.2], 38), neo: OTS.neo }, { pair: [neo, mo] });
        mo.turn(neo); await cover(g, ['alice.3', 'alice.4'], { morpheus: [D([0.6, 1.5, -0.6], [-1.6, 1.7, -2.0], 34, [0.4, 1.5, -0.75]), D([1.8, 1.2, 1.2], [-1.5, 1.5, -1.8], 40)] }, { pair: [neo, mo] });
        seat(mo, 'chair_a'); await cover(g, ['alice.5'], OTS, { pair: [neo, mo] });
      }, { keep: true });
      OTS.neo(neo, mo, 0, 3);
      const v = await reply(g, [['fate.1', 'fate'], ['fate2.1', 'fate2']], { key: 'fate' });
      await scene(g, () => cover(g, [v + '.2'], OTS, { pair: [neo, mo] }), { keep: true });
    } },

    { id: 'truth', title: 'What is the Matrix', film: [1623, 1731], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { dim: 0 }); g.music('mystery', { level: 0.4 }); storm(g, 18); const { neo, mo } = pair(g), o = { pair: [neo, mo] };
      await scene(g, () => cover(g, 'why', FRONT, o), { keep: true });
      FRONT.neo(neo, mo, 0, 3);
      if (await reply(g, [['what.1', 0], ['what2.1', 1]])) { await scene(g, () => cover(g, ['what2.2', 'what.1'], FRONT, o), { keep: true }); }
      thunder(g); await scene(g, () => cover(g, 'offertruth', FRONT, o), { keep: true });
      await reply(g, [['offertruth2.1', 0], ['(Nod)', 1]]); neo.anim('nod');
      // See it for yourself while he speaks.
      neo.show(false); const said = chatter(g, ['matrix.1', 'matrix.2']);
      await lookAround(g, [1.2, 1.25, -0.5], -Math.PI / 2 + 0.5, [
        { at: [0, 2.2, -4], label: 'Beyond the window', fn: () => { thunder(g, 0.8); g.post.glitch = 0.5; g.postTarget.glitch = 0; } },
        { at: [-4.6, 1.2, -0.5], label: 'In the walls of this room', fn: () => { g.post.code = 0.5; g.postTarget.code = 0; g.sfx('glitch', { vol: 0.4 }); } },
      ], { label: 'Look where he points you', limit: 1.5, dwell: 0.7, timeout: 16, talk: said });
      await said; neo.show();
      await scene(g, () => cover(g, ['matrix.3'], { '*': WIDE }, o), { keep: true });
      FRONT.neo(neo, mo, 0, 3); await reply(g, [['truth.1', 0]]);
      await scene(g, async () => {
        g.music('dread', { level: 0.4 }); g.tween(8, u => { st.dim = u; });
        await cover(g, ['slave.1', 'slave.2'], { morpheus: [D([-0.3, 1.25, -0.45], [-1.3, 1.25, -0.5], 30, [-0.45, 1.25, -0.46]), D([-0.5, 1.22, -0.3], [-1.3, 1.24, -0.5], 28, [-0.6, 1.22, -0.33])] }, o);
        await hold(g, 1); await cover(g, ['slave.3'], { morpheus: WIDE }, o);
      }, { keep: true });
    } },

    { id: 'pills', title: 'Red or blue', film: [1731, 1792], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { dim: 0.6 }); g.music('none'); const { neo, mo } = pair(g);
      // Blue in the right hand (screen left from Neo's seat), red in the left.
      const hands = () => { if (clipOr(g, 'sit_offer')) mo.pose('sit_offer'); else { mo.ik.handR = [-0.92, 0.93, -0.75]; mo.ik.handL = [-0.92, 0.93, -0.25]; mo.hands.R = mo.hands.L = 'open'; } mo.data.gestures = false; st.pills = 1; };
      await scene(g, async () => {
        WIDE(mo, neo, 0, 6); await g.say('pills.1'); g.sfx('click'); hands(); g.music('wonder', { level: 0.5 });
        shot(g, [-0.4, 1.35, -0.95], [-0.85, 0.96, -0.75], { fov: 34 }); await g.say('pills.2');
        shot(g, [-0.4, 1.35, -0.05], [-0.85, 0.96, -0.25], { fov: 34 }); await g.say('pills.3');
      }, { keep: true });
      for (;;) {
        st.reflect = 1; st.sel = 0; neo.show(false);
        camSet(g, [-0.72, 1.27, -0.5], [-1.3, 1.27, -0.5], 24);
        const promise = aside(g, 'pills.4');
        let k = 0;
        const pick = await pills(g, { talk: promise, onStep: (sel, p) => { st.sel = sel; st.pick = p; k = damp(k, sel, 5, 1 / 60); camSet(g, [-0.72 - p * 0.12, 1.27, -0.5 + k * 0.03], [-1.3, 1.27, -0.5 + k * 0.035], 24); } });
        await promise; st.reflect = 0; neo.show();
        if (pick === 'red') break;
        await scene(g, async () => { neo.anim('swallow'); g.sfx('gulp'); await g.fadeOut(q(g, 1), [0.02, 0.05, 0.2]); overlay(g, 'card', { text: 'Mr. Anderson', sub: 'Employee of the month. Every month.', bg: '#040a1c', color: '#8fb4ff' }); await g.say('blue.1'); await hold(g, 1.5); g.screen(null); g.post.fadeColor = [0, 0, 0]; FRONT.morpheus(mo, neo, 0, 3); await reveal(g, 0.6); await g.say('blue.2'); }, { keep: true });
      }
      g.score(250, 'red');
      await scene(g, async () => {
        st.pills = 0; st.sel = 0; mo.ik = {}; mo.hands.R = mo.hands.L = null; FRONT.neo(neo, mo, 0, 4); neo.anim('swallow'); await g.wait(0.6); g.sfx('gulp');
        g.prop('water').show(false); neo.hold('glass_drink'); await neo.anim('drink'); neo.hold(null); g.prop('water').show();
        mo.pose('sit'); mo.emote('smile'); thunder(g); FRONT.morpheus(mo, neo, 0, 2); await hold(g, 1.2);
        stand(mo, [-0.6, 0, 0.4, 1.4]); WIDE(mo, neo, 0, 2); await g.say('follow.1');
      }, { keep: true });
    } },

    { id: 'ops', title: 'The other room', film: [1792, 1848], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1 }); g.music('tension', { level: 0.35 }); const { ap, cy, sw } = crew(g);
      const neo = hero(g, 'neo:casual', [2.5, 0, 0.8, Math.PI / 2]), mo = npc(g, 'morpheus', 'morpheus', [4, 0, 1, Math.PI / 2]), tr = npc(g, 'trinity', 'trinity', 'ops_beside');
      mo.hold('cellphone', 'handL'); mo.walk(['ops_in', 'ops_front']);
      const ops = chatter(g, [0.8, ['ops.1', 'ops.2'], 'ops.3']);
      await explore(g, { at: [8.8, 0, 0.6], label: 'Sit in the chair', text: 'Follow Morpheus and take the chair', r: 1.4 }, {
        rack: { at: [11.4, 0, 2.7], label: 'Inspect the equipment', text: 'Telephone exchanges, oscilloscopes, a cardiac monitor. All wired into one chair.', r: 1.3 },
        mir: { at: 'ops_mirror', label: 'Look in the cracked mirror', text: 'Your reflection, split down the middle.', r: 1.1 },
      });
      g.control('none'); ops.cancel(); seat(neo, 'ops_chair'); mo.place('ops_front'); st.wired = 1;
      const map = { neo: D([8.4, 1.3, 0.0], [9.6, 1.22, 0.4], 34), trinity: D([8.8, 1.5, 0.6], [9.7, 1.6, -0.6], 34), morpheus: D([9.0, 1.5, 0.9], [7.6, 1.7, 0.2], 36), cypher: D([8.6, 1.6, -1.2], [9.2, 1.68, -2.5], 34) };
      await scene(g, async () => {
        tr.pose('operate'); await shot(g, [6, 2.6, 3.4], [9.6, 1, 0], { fov: 55, dur: q(g, Math.max(2, ops.left)), to: { pos: [6.5, 2.3, 3] } }); await ops;
        await cover(g, 'rig', map, { pair: [neo, tr] }); await cover(g, ['trace.1', 'trace.2'], map, { pair: [neo, mo] });
        cy.pose(null); cy.turn(neo, true); cy.hold('battery'); await cover(g, ['trace.3'], map); cy.hold(null);
      }, { keep: true });
    } },

    { id: 'mirror', title: 'The mirror', film: [1848, 1915], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1, wired: 1 }); g.music('wonder', { level: 0.4 }); crew(g);
      const neo = seat(hero(g, 'neo:casual', 'ops_chair', { control: 'none' }), 'ops_chair', 'sit'), mo = npc(g, 'morpheus', 'morpheus', 'ops_front', { held: { handL: 'cellphone' } });
      npc(g, 'trinity', 'trinity', 'ops_vitals', { base: 'operate' });
      const mir = g.prop('mirror'), M = [11.7, 1.3, 1.7];
      await scene(g, async () => { g.tween(3, u => { neo.effect('sweat', u); g.grade({ blur: u * 0.4, aberration: u * 0.4 }); }); shot(g, [8.6, 1.3, 0.2], [9.6, 1.25, 0.4], { fov: 32, dur: 3, to: { fov: 26 } }); g.sfx('heartbeat'); await hold(g, 2.5); }, { keep: true });
      // Neo has turned toward the mirror.
      const at = [11.1, 0, 1.46, 1.19]; neo.place(at); g.prop('opschair').set({ pos: at.slice(0, 3), yaw: 1.19 });
      neo.show(false);
      await lookAround(g, [10.6, 1.3, 1.25], 0.2, [{ at: M, label: 'The mirror', r: 0.2 }], { label: 'Something in the room is moving', limit: 1.8, dwell: 0.5 });
      await holdFill(g, { label: 'Hold {interact} to watch the cracks heal', sec: 3, drain: 0, sfx: 'mirror', color: '#cfe8ff', onStep: v => { mir.state = v; camSet(g, [lerp(10.4, 10.85, v), 1.5, lerp(0.75, 1.05, v)], M, 50); } });
      mir.set({ state: 1 }); g.grade({ blur: 0.1, aberration: 0.2 }); neo.show();
      await scene(g, async () => { shot(g, [11.2, 1.4, 0.4], [11.1, 1.25, 1.46], { fov: 38 }); await g.say('mirror.1'); }, { keep: true });
      shot(g, [10.9, 1.5, 0.45], [11.45, 1.2, 1.65], { fov: 42 });
      await holdFill(g, { label: 'Hold {interact} to touch the glass', sec: 1.2, sfx: 'splash', color: '#cfe8ff', onStep: v => { st.reach = v; neo.ik.handR = [lerp(11.3, 11.6, v), lerp(1.0, 1.25, v), lerp(1.7, 1.72, v)]; } });
      g.fx('ripple', { pos: [11.66, 1.25, 1.74], normal: [-0.93, 0, -0.37], kind: 'mirror' }); st.touch = 1;
      const dream = chatter(g, ['dream.1', 'dream.2']);
      await holdFill(g, { talk: dream, label: 'Hold {interact} to pull your hand away', sec: 2.5, drain: 0.5, sfx: 'goo', color: '#cfe8ff', onStep: v => { st.pull = v; neo.ik.handR = [lerp(11.6, 11.3, v), 1.25 + v * 0.05, lerp(1.72, 1.62, v)]; neo.effect('chrome', v * 0.15); } });
      st.touch = 0; delete neo.ik.handR; g.fx('goo', { pos: [11.3, 1.3, 1.62], kind: 'chrome', scale: 0.5 }); thunder(g);
      await dream;
      await scene(g, async () => {
        neo.anim('look_hands'); g.tween(5, u => neo.effect('chrome', 0.15 + u * 0.2));
        await cover(g, ['dream.3', 'dream.4'], { neo: D([11.3, 1.5, 0.5], [11.2, 1.2, 1.5], 42), morpheus: D([9.2, 1.6, 0.6], [7.6, 1.7, 0.2], 34) });
      }, { keep: true });
    } },

    { id: 'lock', title: 'Find him', film: [1915, 1942], set: 'lafayette', stage: NIGHT, async run(g) {
      const st = begin(g, { ops: 1, wired: 1, alarm: 1 }); g.music('action', { level: 0.8 }); g.prop('mirror').set({ state: 1 });
      const { ap, cy, sw } = crew(g);
      const neo = npc(g, 'neo', 'neo:casual', 'ops_chair', { base: 'sit', fx: { chrome: 0.35 } }); neo.emote('fear');
      const mo = npc(g, 'morpheus', 'morpheus', 'ops_front', { base: 'phone_talk', held: { handR: 'cellphone' } }), tr = npc(g, 'trinity', 'trinity', 'ops_beside', { base: 'operate' });
      const neoCam = D([8.5, 1.35, 0.1], [9.6, 1.25, 0.4], 36, [8.7, 1.35, 0.15]);
      await scene(g, async () => {
        g.tween(10, u => neo.effect('chrome', 0.35 + u * 0.3)); g.cam.handheld = 1;
        await cover(g, 'spread', { neo: neoCam, '*': 'medium', trinity: D([8.7, 1.6, 0.3], [9.7, 1.6, -0.6], 36) }, { gap: 0.05 });
      }, { keep: true });
      g.possess(ap, { control: 'none' }); ap.pose('type'); g.banner('Apoc', 'Lock on to his signal');
      g.cam.handheld = 0; shot(g, [8.3, 1.9, -1.4], [7.6, 1.2, -3.4], { fov: 50 }); g.sfx('alarm', { vol: 0.5 });
      const calls = chatter(g, [['arrest.1', 'arrest.2']], { gap: 0.05 });
      await signalLock(g, { talk: calls, onStep: v => { st.lock = v; neo.effect('chrome', 0.6 + v * 0.3); }, onStage: i => { if (i === 0) calls.swap('arrest.3'); if (i === 1) calls.swap('arrest.4'); } });
      await calls.cancel();
      await scene(g, async () => {
        await cover(g, ['arrest.5', 'arrest.6'], { '*': 'close' }, { gap: 0 });
        neo.effect('chrome', 1); neo.anim('gasp'); g.sfx('modem'); g.sfx('riser');
        await shot(g, [8.7, 1.3, 0.4], [9.6, 1.2, 0.4], { fov: 40, dur: q(g, 1.6), to: { pos: [9.45, 1.2, 0.4], fov: 70 }, ease: t => t * t * t });
        await g.fadeOut(0.1); g.music('none'); await hold(g, 0.8);
      }, { keep: true });
    } },
  ],
};
