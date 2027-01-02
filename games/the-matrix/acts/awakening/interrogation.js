import lines from './lines/interrogation.js';
import { A, begin, hold, q, hero, scene, seat, stand, npc, shot, cover, reply, follow, lerp, clamp, camSet, aside, frame, cov, scrubShot, bend, unbend, still, clipOr, bodyPoint, local, damp } from './lib.js';
import { overlay, swipe, struggle, spots, focus, attend } from './play.js';
import { PAGES } from './sets/interrogation.js';

const PI = Math.PI;
// Hard light from above, a little bounce from the steel table.
const HARD = { key: 0.3, rim: 0.4, color: '#eef8ea', rimColor: '#d0f0d8', el: 62, ang: 40, spec: 0.2 };

function cast(g, o = {}) {
  const pose = clipOr(g, 'sit_table', 'sit');
  const neo = seat(hero(g, 'neo:shirt', 'neo', { control: 'none' }), 'neo', pose);
  const sm = o.out ? npc(g, 'smith', 'smith', 'outside') : npc(g, 'smith', 'smith', 'smith', { base: pose });
  const br = npc(g, 'brown', 'brown', o.out ? 'outside2' : 'brown', { data: { extra: 1 } }), jo = npc(g, 'jones', 'jones', o.out ? 'outside3' : 'jones', { data: { extra: 1 } });
  for (const a of [neo, sm, br, jo]) { a.data.fidget = false; a.data.glance = false; }
  sm.data.gestures = false; br.look(neo); jo.look(neo);
  return { neo, sm, br, jo, pose };
}
// Coverage across the table. Both singles keep to the east side of the line.
const over = { smith: (a, o, i, d) => frame(a.g, a, 'ms', { over: o, side: -1, h: 1.05, back: 0.55, wide: 0.36, lift: -0.08, y: 0.3, dur: d + 1 }),
  neo: (a, o, i, d) => frame(a.g, a, 'ms', { over: o, side: 1, h: 1.05, back: 0.55, wide: 0.36, lift: -0.08, y: 0.3, dur: d + 1 }) };
const single = { smith: cov('mcu', { ang: 6, h: 0.5, y: 0.28 }), neo: cov('mcu', { ang: -14, h: 0.48, x: 0.15, y: 0.26 }) };
const tight = { smith: cov('cu', { ang: 4, h: 0.4, y: 0.22 }), neo: cov('cu', { ang: -12, h: 0.4, x: 0.12, y: 0.2 }) };
const profile = (a, o, i, d) => frame(a.g, a, 'ms', { with: o, side: a.id === 'neo' ? -1 : 1, h: 1.5, y: 0.3, dur: d + 1, el: 4, tall: { at: [1.25, 1.75, -2.3], h: 2.4, mix: 0.42, span: 1.5, y: 0.15, to: { h: 2.25 } } });
const top = (g, d = 0) => { const p = g.prop('dossier').pos; return shot(g, [p[0] + 0.35, 1.42, p[2] + 0.42], [p[0] + 0.12, 0.8, p[2]], { fov: 36, dur: d, to: d ? { fov: 32 } : undefined, span: 0.62 }); };
const eyeOf = neo => local(bodyPoint(neo), neo.yaw, 0, 0, 0.05);
// Neo's answer: fist up, one finger raised, back of the hand toward Smith.
const answer = (neo, v = 1) => bend(neo, { reach: { R: { part: 'chest', off: [0.2, 0.16, 0.34], w: v, elbow: [0.4, -1, 0] } }, hand: { R: { dir: [-0.1, 1, 0.15], palm: [-0.1, 0.1, -1], w: v } }, curl: { R: [1, 1 - v, 1, 1] } });

export default {
  id: 'interrogation', lines, sets: ['awk-interrogation', 'awk-apartment'], cast: ['neo:shirt', 'neo:shirtless', 'neo:casual', 'smith', 'brown', 'jones'],
  clips: ['glasses_off', 'glasses_on', 'struggle', 'choke', 'sit_table', 'wake'],
  beats: [
    { id: 'cctv', title: 'Under observation', film: [1021, 1043], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { cctv: 1, mood: HARD }); g.music('dread', { level: 0.3 });
      const { sm, br, jo, pose } = cast(g, { out: true }); const [x, y, z] = g.setDef.layout.cctv, cam = g.setDef.layout.cam;
      await scene(g, async () => { const rep = aside(g, 'cctv.1'); await shot(g, [x - 1.2, y + 0.4, z + 3.6], [x, y, z], { fov: 42, dur: q(g, 3), to: { pos: [x, y, z + 1.9] }, aperture: 0.2, span: 1.6 }); await rep; }, { keep: true });
      await swipe(g, { label: 'Push up to dive into the feed', dir: [0, 1], sec: 1.4, sfx: 'glitch', drain: 0.2, onStep: v => { camSet(g, [x, y, lerp(z + 1.9, z + 0.5, v * v)], [x, y, z], 42); g.grade({ glitch: v > 0.8 ? (v - 0.8) * 2 : 0 }); } });
      g.grade({ glitch: 0 });
      await scene(g, async () => {
        st.cctv = 0; g.screen({ kind: 'cctv', label: 'ROOM 7  //  FEED 12' }); shot(g, cam, [0.3, 0.6, -0.2], { fov: 70, aperture: 0, span: 3.6 });
        g.sfx('door_open'); await g.prop('door').to({ state: 1 }, 0.6);
        sm.walk([[1.2, 0, -2], [0, 0, -0.9]], { direct: true });
        g.after(0.9, () => br.walk([[1.2, 0, -2], [1.7, 0, 0], [1.2, 0, 2.1], 'brown'], { direct: true, speed: 2.1 }));
        g.after(1.6, () => jo.walk([[1.2, 0, -2], 'jones'], { direct: true, speed: 1.8 }));
        await hold(g, 4.2); seat(sm, 'smith', pose); br.place('brown'); jo.place('jones'); g.prop('door').set({ state: 0 }); g.sfx('door_close');
        await hold(g, 0.8); g.screen(null);
      }, { keep: true });
    } },

    { id: 'lives', title: 'Two lives', film: [1043, 1133], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { mood: HARD }); g.music('dread', { level: 0.35 }); const { neo, sm } = cast(g), d = g.prop('dossier'), o = { pair: [neo, sm] };
      await scene(g, async () => {
        top(g); d.set({ pos: [-0.12, 1.25, -0.22], visible: true }); await d.to({ pos: [-0.12, 0.76, -0.22] }, 0.22, t => t * t); g.sfx('impact_wood'); g.shake(0.25);
        await hold(g, 0.6); g.sfx('cloth'); await d.to({ state: 1 }, 0.6);
        await cover(g, ['file.1'], over, o);
        await cover(g, ['lives.1'], single, o);
      }, { keep: true });
      // Three pages spread across the steel. Neo chooses which two to look at.
      const spotsAt = [[0.36, 0.76, 0.18, -0.1], [0.6, 0.76, 0.22, 0.04], [0.84, 0.76, 0.16, 0.12]];
      st.prints = spotsAt.map(p => [...p]); neo.pose('sit');
      for (let i = 0; i < 2; i++) {
        // Upright screens look along the row from the end of the table.
        shot(g, [0.6, 1.5, 0.5], [0.6, 0.76, 0.18], { fov: 38, aperture: 0.1, span: 0.8, tall: { pos: [1.45, 1.75, 0.3], look: [0.58, 0.76, 0.19], span: 0.5 } });
        const k = await spots(g, { pick: true, style: 'box', sfx: 'cloth', label: i ? 'One more page. Select with {interact}' : 'The file lies open between you. Select with {interact}',
          spots: st.prints.map((p, j) => p && { at: p.slice(0, 3), key: j, label: PAGES[j].label, r: 0.3 }).filter(Boolean) });
        st.prints[k] = null; st.page = k; g.score(25);
        await g.tween(q(g, 0.35), u => { st.flip = u; }); st.flip = 0;
        const p = d.pos; shot(g, [p[0] - 0.1, 1.3, p[2] + 0.25], [p[0] - 0.1, 0.8, p[2] + 0.03], { fov: 42, dur: 6, to: { fov: 38 }, linear: true, aperture: 0.1 });
        overlay(g, 'dossier', PAGES[k]);
        await g.say(i ? 'lives.3' : 'lives.2'); await hold(g, 0.8); g.screen(null);
      }
      st.prints = null; neo.pose(clipOr(g, 'sit_table', 'sit'));
      single.neo(neo, sm, 0, 3);
      const v = await reply(g, [['lives1.1', 1], ['lives2.1', 2]], { who: neo, from: sm });
      await scene(g, async () => {
        await cover(g, [`lives${v}.2`], over, o); await cover(g, ['lives.4'], tight, o);
        top(g); await d.to({ state: 0 }, 0.4); g.sfx('impact_wood', { vol: 0.6 });
      }, { keep: true });
    } },

    { id: 'offer', title: 'The offer', film: [1133, 1202], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { mood: HARD }); g.music('tension', { level: 0.4 }); const { neo, sm, jo } = cast(g), o = { pair: [neo, sm] }; g.prop('dossier').show();
      await scene(g, async () => {
        tight.smith(sm, neo, 0, 2); sm.anim('glasses_off'); await g.wait(0.6); sm.glasses = false; await hold(g, 0.5);
        await cover(g, ['offer.1'], { smith: profile }, o);
      }, { keep: true });
      // Hear him out through Neo's own eyes.
      neo.show(false); st.lit = { who: 'smith', ...HARD };
      await attend(g, { eye: eyeOf(neo), at: sm, fov: 42, lines: ['offer.2', 'offer.3'], min: 5, label: 'Size up the room while he talks', spots: [
        { at: jo, label: 'The agent by the corner', text: 'He has not blinked once. His earpiece never stops murmuring.', r: 0.13 },
        { at: g.setDef.layout.mirror, label: 'One-way glass', text: 'Somebody on the other side is taking notes. Or nobody is.', r: 0.2 },
        { at: [1.2, 1.2, -2.6], label: 'The only door', text: 'No handle on this side that you trust. No window either.', r: 0.14 },
        { at: [-0.12, 0.84, -0.22], label: 'Your file', text: 'Thicker than a phone book, and most of it is true.', r: 0.14 },
      ] });
      const off = aside(g, 'offer.4');
      await focus(g, { talk: off, eye: eyeOf(neo), at: sm, pulls: [jo, g.setDef.layout.mirror, [1.2, 1.2, -2.6], [-0.12, 0.84, -0.22]], fov: 30, r: 0.09, sec: 3.5, max: 12, label: 'Hold his stare', pullSfx: 'heartbeat',
        onStep: (p, on, s) => { s.fov = lerp(30, 20, p); g.grade({ vignette: on ? 0.3 + p * 0.3 : 0.8, blur: on ? 0 : 0.25 }); } });
      g.grade({ vignette: 0, blur: 0 }); await off; neo.show(); st.lit = null;
      await scene(g, () => cover(g, ['offer.5'], tight, o), { keep: true });
      tight.neo(neo, sm, 0, 3);
      if (await reply(g, [['defy.1', 0, 'Make a counteroffer'], ['accept.1', 1]], { who: neo, from: sm })) await scene(g, () => cover(g, ['accept.2', 'accept.3'], tight, o), { keep: true });
      neo.hands.R = 'fist'; neo.data.gestures = false; answer(neo, 0);
      frame(g, neo, 'mcu', { from: sm, ang: -16, h: 0.62, x: 0.15, y: 0.42, tall: { ang: -24, x: 0.3, y: 0.3, span: 0.72 } });
      await swipe(g, { label: 'Push up to give him your answer', dir: [0, 1], sec: 0.6, sfx: 'cloth', onStep: v => answer(neo, Math.max(0.02, v)) });
      answer(neo, 1); g.score(100); g.sfx('qte_hit');
      await scene(g, async () => {
        await g.say('defy.2');
        sm.emote('disgust', 0.5); tight.smith(sm, neo, 0, 2); await hold(g, 1.1);
        neo.hands.R = null; unbend(neo, true);
      }, { keep: true });
    } },

    { id: 'seal', title: 'No voice', film: [1202, 1242], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { mood: HARD }); g.music('dread', { level: 0.6 }); const { neo, sm } = cast(g), o = { pair: [neo, sm] }; sm.glasses = false; g.prop('dossier').show();
      await scene(g, async () => {
        tight.smith(sm, neo, 0, 3); sm.anim('glasses_on'); g.after(0.6, () => { sm.glasses = true; }); await g.say('seal.1'); sm.glasses = true;
        await cover(g, ['seal.2'], tight, o); st.dim = 0.8;
        await cover(g, ['seal.3'], { smith: cov('cu', { ang: 0, h: 0.42, to: { h: 0.32 } }) }, o);
      }, { keep: true });
      g.sfx('goo'); g.sfx('heartbeat'); neo.emote('fear'); neo.look(null); still(neo);
      const push = scrubShot(g, neo, 'cu', { from: sm, ang: -8, h: 0.5, y: 0.22, to: { h: 0.3, y: 0.12 }, track: 4 });
      const B = bend(neo, { add: { head: [0, 0, 0], spine: [0, 0, 0] }, reach: { R: { part: 'neck', off: [0.07, -0.02, 0.1], w: 0 }, L: { part: 'neck', off: [-0.08, -0.04, 0.1], w: 0 } } });
      let sway = 0, beat = 1;
      // Struggle as you like: the mouth closes anyway.
      await struggle(g, { futile: true, sec: A.sealSec, label: 'Shout! Tap {interact} quickly', sfx: 'grunt', onPush: (d, v, s) => { g.shake(0.08); sway = d * (1 - (s.clock || 0) * 0.7); },
        onStep: (v, k, s) => {
          if (v > 0.5) s.label = ''; s.voice = Math.max(0, 1 - v + k * 0.05); neo.effect('mouthseal', Math.max(0.01, clamp(v * 1.15, 0, 1)));
          sway = damp(sway, 0, 5, 1 / 60); B.add.head = [v * 6, sway * 9, sway * 4]; B.add.spine = [v * 5, sway * 3, 0];
          const w = clamp((v - 0.35) * 4, 0, 1); B.reach.R.w = B.reach.L.w = w; if (w > 0) neo.hands.R = neo.hands.L = 'claw';
          beat -= 1 / 60; if (beat <= 0) { beat = 0.9 - v * 0.4; g.sfx('heartbeat', { vol: 0.7 }); }
          push(v); g.grade({ vignette: v * 0.8, aberration: v * 0.4 });
        } });
      neo.effect('mouthseal', 1);
      await scene(g, async () => { g.grade({ vignette: 0.3, aberration: 0 }); sm.emote('smirk'); frame(g, sm, 'cu', { from: neo, ang: 4, h: 0.36, dur: 2 }); await hold(g, 1.5); }, { keep: true });
    } },

    { id: 'bug', title: 'The bug', film: [1242, 1295], set: 'awk-interrogation', async run(g) {
      const st = begin(g, { mood: HARD, dim: 0.85 }); g.music('action', { level: 0.7 }); const { neo, sm, br, jo } = cast(g); neo.effect('mouthseal', 1); neo.emote('fear');
      stand(neo, [0.9, 0, 1.3, 3.0]); g.control('walk'); follow(g, { snap: true, dist: 1.9 });
      g.prop('chair_n').to({ pos: [-0.6, 0, 1.7], yaw: 1.2 }, 0.3); g.sfx('impact_metal', { vol: 0.5 });
      jo.walk([1.0, 0, -1.7], { speed: 2.6, direct: true }); br.walk([[1.6, 0, 1.2], [1.9, 0, -0.6]], { speed: 2.8, direct: true });
      g.objective('Get to the door!', 'door_in');
      await g.task((dt, rdt, t) => neo.distTo('door_in') < 1.5 || (t.t > 0.8 && (neo.distTo(jo) < 0.9 || neo.distTo(br) < 0.9)) || t.t > (g.quick ? 1 : 5), { kind: 'reach', bot: (inp, t) => g.botWalk('door_in', t) });
      g.objective(''); g.control('none');
      const lie = [0.05, 0.76, 0, PI / 2];
      const face = () => frame(g, neo, 'cu', { yaw: 35, ang: 0, el: 40, h: 0.4, y: 0, fov: 30, hide: [br, jo], clip: false, light: { ...HARD, el: 60 } });
      await scene(g, async () => {
        // Seized short of the door.
        g.cam.handheld = 1.5; neo.place([1.5, 0, -1.9, 0.2]); jo.place([1.0, 0, -1.75, 1.4]); br.place([2.05, 0, -1.7, -1.5]);
        for (const a of [neo, jo, br]) { a.mode = 'fixed'; a.solid = false; still(a); }
        neo.pose('idle_tense'); neo.anim('struggle', { loop: true }); if (neo.act) neo.act.w = 0.5;
        bend(jo, { reach: { R: { who: 'neo', part: 'chest', off: [0.1, 0.05, 0.05] }, L: { who: 'neo', part: 'elbowR' } } });
        bend(br, { reach: { L: { who: 'neo', part: 'chest', off: [-0.1, 0.05, 0.05] }, R: { who: 'neo', part: 'elbowL' } } });
        g.sfx('punch'); g.sfx('grunt');
        frame(g, neo, 'ms', { ang: -10, el: -6, h: 1.1, fov: 40, y: 0.35, span: 1.5, dur: 1.2, to: { h: 0.95 }, hide: [sm] }); await hold(g, 1.2);
        unbend(jo, true); unbend(br, true);
        g.prop('chair_n').set({ pos: [-1.3, 0, 2.0], yaw: 1 }); g.prop('chair_s').set({ pos: [-1.5, 0, -2.0], yaw: 2 });
        neo.stopAnim(); jo.stopAnim(); br.stopAnim();
        shot(g, [-2.2, 1.9, 1.9], [0.3, 0.9, -0.2], { fov: 50, span: 2.6 });
        neo.anim('thrown', { dur: 0.7, root: false }); g.sfx('whoosh');
        await g.leap(neo, [0.05, 0.76, 0], 0.55, { arc: 0.35, stay: true });
        neo.stopAnim(); seat(neo, lie, 'lie', { seat: 0 }); g.sfx('impact_metal'); g.sfx('body_fall'); g.shake(0.5);
        pin(g, neo, br, jo, sm);
        await hold(g, 0.5);
        // The shirt comes open on a cut.
        g.sfx('cloth'); g.sfx('cable_snap', { vol: 0.4 }); neo.wear('shirtless'); neo.effect('sweat', 0.15);
        face(); await hold(g, 1.0);
        g.cam.handheld = 0; g.music('dread', { level: 0.8 });
        g.prop('case').show();
        // From the table, looking up at the three of them.
        shot(g, [-0.5, 1.12, 0.42], [-0.1, 1.5, -0.8], { fov: 62, roll: 0.12, dur: 5, to: { fov: 56 }, span: 1.6, aperture: 0.2 });
        await g.say('bug.1');
      }, { keep: true });
      const bug = g.prop('bug'), belly = bodyPoint(neo, 'navel');
      await scene(g, async () => {
        // Smith lifts the device out and lets it hang.
        const hand = [0.12, 1.45, -0.3];
        bend(sm, { reach: { R: { at: hand, elbow: [0.6, -1, 0] } }, add: { spine: [8, 0, 0] } }); sm.hands.R = 'fist'; sm.ik = { handR: hand };
        st.held = 'smith'; st.heldYaw = 0.6; bug.set({ pos: [hand[0], hand[1] - 0.15, hand[2]], rot: [1.5, 0.6, 0], visible: true, state: 0 });
        frame(g, sm, 'ecu', { part: 'handR', off: [0, -0.16, 0], yaw: -25, ang: 0, el: -6, h: 0.32, fov: 30, dur: 3, to: { h: 0.26 }, soft: 0.7, clip: false, hide: [jo], light: { key: 0.5, rim: 0.8 } });
        g.sfx('servo'); g.sfx('morph');
        await bug.to({ state: 1 }, q(g, 2.2));
        face(); neo.emote('fear'); await hold(g, 0.9);
      }, { keep: true });
      // Fight the hands holding you down.
      g.prop('case').show(false);
      // From his feet, looking up the open shirt between the two who hold him.
      frame(g, neo, 'ms', { part: 'chest', yaw: 90, ang: 4, el: 28, h: 0.8, fov: 40, y: 0.05, track: 3, hide: [sm], tall: { ang: 0, el: 55, h: 1.2 } });
      neo.anim('struggle', { loop: true }); if (neo.act) neo.act.w = 0.5; st.frenzy = 0.8;
      await struggle(g, { futile: true, sec: A.pinnedSec, label: 'Fight them off! Alternate left and right, or tap', sfx: 'impact_metal',
        onPush: () => { g.shake(0.15); }, onStep: (v, k) => { if (neo.act) neo.act.speed = 0.6 + k * 1.4; g.grade({ vignette: 0.3 + v * 0.4 }); } });
      neo.stopAnim();
      await scene(g, async () => {
        st.held = null; unbend(sm, true); sm.ik = {}; sm.hands.R = null; bend(sm, { add: { spine: [14, 0, 0] } });
        bug.set({ pos: [belly[0] - 0.1, belly[1] + 0.3, belly[2]], rot: [1.5, PI / 2, 0] }); st.crawl = 0;
        frame(g, neo, 'cu', { part: 'navel', yaw: 60, ang: 0, el: 60, h: 0.42, fov: 32, soft: 0.5, clip: false, hide: [sm, br], track: 2 });
        g.tween(0.3, u => { st.onBelly = Math.max(0.01, u); }, t => t * t); await bug.to({ pos: [belly[0] - 0.1, belly[1] + 0.02, 0], rot: [0, PI / 2, 0] }, 0.3, t => t * t); st.onBelly = 1; g.sfx('impact_flesh', { vol: 0.5 });
        await g.tween(q(g, 0.9), u => { st.crawl = u; }, t => t);
        // Low over his chest, looking down the belly to the belt as the bug goes in.
        frame(g, neo, 'ecu', { part: 'navel', yaw: -68, ang: 0, el: 42, h: 0.28, y: -0.15, fov: 34, dur: 3, to: { h: 0.23 }, soft: 0.4, clip: false, hide: [sm, br, jo], track: 2, tall: { yaw: -85, el: 55, h: 0.4, y: -0.2, span: 0.3, to: { h: 0.34 } } });
        g.sfx('goo'); neo.emote('pain'); neo.anim('spasm', { loop: true }); if (neo.act) neo.act.w = 0.35; st.burrow = 0;
        g.after(q(g, 1.5), () => g.sfx('goo', { rate: 0.8 }));
        await g.tween(q(g, 3), u => { st.burrow = u; g.cam.trauma = 0.12; }, t => t);
        g.sfx('heartbeat'); bug.show(false); await g.fadeOut(0.1);
        await g.stage('awk-apartment', { fadeIn: false }); begin(g, { screen: '', house: 1.8, mood: { key: 0.7, rim: 1.1, color: '#dce8d0', rimColor: '#70d0c0' } }); g.music('none');
        const n2 = seat(hero(g, 'neo:casual', 'bed', { control: 'none' }), 'bed', 'lie'); n2.emote('fear'); n2.effect('sweat', 0.7);
        n2.anim('wake', { hold: true, from: 0.3 });
        frame(g, n2, 'mcu', { ang: 50, el: 8, h: 0.85, x: -0.15, y: 0.3, track: 8, dur: 2 });
        g.fadeIn(0.05); await g.say('wake.1'); await hold(g, 0.6);
      }, { keep: true });
    } },
  ],
};

// Neo spread on the table with an agent on each arm.
function pin(g, neo, br, jo, sm) {
  br.stopAnim(); jo.stopAnim(); br.place('hold1'); jo.place('hold2'); stand(sm, 'hold3');
  for (const a of [neo, br, jo, sm]) { still(a); a.mode = 'fixed'; a.solid = false; }
  br.pose('idle'); jo.pose('idle'); sm.pose('idle');
  // Lying with his head to the west, his right arm points south.
  bend(neo, { reach: { R: { at: [-0.75, 0.8, 0.44], elbow: [1, 0, 0.3] }, L: { at: [-0.75, 0.8, -0.44], elbow: [-1, 0, 0.3] } } });
  // Each leans over one arm, a palm on the shoulder and the other on the elbow.
  const press = { dir: [0, -0.5, 1], palm: [0, -1, -0.3] };
  for (const [a, s, inner, outer] of [[jo, 'L', 'R', 'L'], [br, 'R', 'L', 'R']]) {
    bend(a, { add: { spine: [24, 0, 0], chest: [14, 0, 0] }, reach: { [inner]: { who: 'neo', part: 'shoulder' + s, off: [0, 0.03, 0] }, [outer]: { who: 'neo', part: 'elbow' + s, off: [0, 0.03, 0] } }, hand: { R: press, L: press } });
    a.hands.R = a.hands.L = 'claw'; a.look(neo);
  }
  bend(sm, { add: { spine: [10, 0, 0] } }); sm.look(neo);
}
