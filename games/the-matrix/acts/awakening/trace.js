import lines from './lines/trace.js';
import { frame, cov, range, bodyPoint, paired, travelAt, mood, lerp, clipOr, begin, hold, q, hero, scene, seat, npc, shot, cover, reply, explore, qte, reveal, impact, fire, drive, follow, local, dist2, yawTo, clamp } from './lib.js';
import { overlay, trace, holdFill, breathe, attend, swipe } from './play.js';

const NIGHT = { variant: 'night' };
const DARK = { ambient: { sky: '#5a8a90', ground: '#1a2424', intensity: 0.12 }, fog: { density: 0.01, color: '#0a1a1c' }, vol: false,
  fill: { key: 0.15, rim: 0.6, rimColor: '#70e0e8' }, autoExposure: false, exposure: 0.6, grade: { teal: 0.9, contrast: 1.18, cool: 0.2 }, bloom: 0.1, vignette: 0.5 };
const MOOD = { key: 0.45, rim: 1.3, color: '#c8f0f0', rimColor: '#60e0f0' };
// Dress the shared hotel set for the opening: torch beams, debris, the stencilled wall.
function dress(g, o = {}) {
  const st = begin(g, { torches: [], aim: {}, dropped: [], bulb: 0, house: 0.15, mood: MOOD, room: roomBox(g), ...o });
  mood(g, DARK);
  for (const e of [...g.emitters.values()]) if (e.name === 'dust_motes') e.stop();
  g.emit('dust_motes', { pos: [st.room.c[0], 1.5, st.room.c[2]], size: [6, 2.5, 6], count: 60 });
  g.addProp('awk303', { model: 'awk303', pos: [0, 0, 0], size: [0.1, 0.1, 0.1] });
  return st;
}
// Probe the hotel room so staging fits whatever layout finale ships.
function roomBox(g) {
  const c = g.anchor('room_mid'), o = [c[0], 1.2, c[2]];
  const hit = (d, f) => g.world.raycast(o, d, 12, 'walk')?.t ?? f;
  return { c, e: c[0] + hit([1, 0, 0], 3), n: c[2] - hit([0, 0, -1], 3), s: c[2] + hit([0, 0, 1], 3), w: c[0] - hit([-1, 0, 0], 3) };
}
function openDoor(g, now) { const d = g.prop('door303'); if (g.setDef.anchors.room_back || g.setDef.anchors.escape) return now ? d.set({ state: 1 }) : d.to({ state: 1 }, 0.25); const y = d.home.rot[1] - 1.7; return now ? d.set({ yaw: y }) : d.to({ yaw: y }, 0.25); }
function cops(g, spots) {
  const C = spots.map((s, i) => npc(g, i ? 'cop' + (i + 1) : 'bigcop', i ? 'cop' : 'bigcop', s, { base: 'pistol_aim', held: { handR: 'pistol', handL: 'flashlight' }, seed: 30 + i, glasses: false }));
  // Torches ride high beside the head, clear of the gun hand.
  g.every(() => { for (const c of C) { if (c.held.handL) c.ik.handL = c.at(-0.3, 1.55 * c.height / 1.8, 0.38); else delete c.ik.handL; } });
  return C;
}
// Point inside the room from fractions of its width (west to east) and depth (north to south).
const inRoom = (R, u, v, y = 0) => [lerp(R.w, R.e, u), y, lerp(R.n, R.s, v)];
function bodies(g) {
  const R = roomBox(g);
  return [[0.2, 0.62, 1.2], [0.45, 0.22, 2], [0.78, 0.4, 4], [0.3, 0.3, 1]].map(([u, v, y], i) => npc(g, 'body' + i, i ? 'cop' : 'bigcop', [...inRoom(R, u, v), y], { base: clipOr(g, i % 2 ? 'dead_front' : 'dead_back', 'down'), solid: false, seed: 30 + i }));
}
// Where the officers fan out once inside, facing the desk.
const posts = (g, R) => { const d = g.anchor('desk'); return [[-1.5, -1.3], [-2.6, -2.2], [-0.4, -2.9], [1.0, -2.0]].map(([x, z]) => [clamp(d[0] + x, R.w + 0.6, R.e - 0.6), 0, clamp(d[2] + z, R.n + 0.6, R.s - 1)]); };

export default {
  id: 'trace', lines, sets: ['awk-code', 'hotel', 'awk-street'], cast: ['trinity', 'cop', 'bigcop', 'smith', 'brown', 'jones', 'lieutenant'],
  clips: ['crane_kick', 'wall_run_r', 'kick_door', 'hands_head'], fx: ['muzzle', 'debris', 'police_lights'],
  beats: [
    { id: 'signal', title: 'Trace program', film: [0, 86], set: 'awk-code', async run(g) {
      const st = begin(g, { mode: 'screen', lock: 0 });
      g.music('title', { level: 0.5 }); shot(g, [0, 4.5, -12], [0, 4.5, 0]);
      await scene(g, async () => {
        overlay(g, 'rain'); g.sfx('code'); await hold(g, 3);
        overlay(g, 'title', { text: 'THE MATRIX' }); g.sfx('boom_low'); await hold(g, 3.6);
        overlay(g, 'term', { lines: [], x: 0.06, y: 0.17 }); g.music('mystery', { level: 0.3 });
        g.sfx('phone_ring'); await hold(g, 1.6); g.sfx('phone_ring'); await hold(g, 1.4); g.sfx('phone_pickup');
        overlay(g, 'term', { lines: ['inbound call logged  02-19-98 13:24:18  [rec]', 'trace daemon: active'], cps: 30, x: 0.06, y: 0.17 }); g.sfx('typing');
        await g.talk(['call.1', 'call.2'], { cam: false });
      });
      g.screen(null);
      // The tapped call runs under the trace; whatever is left plays over the resolved number.
      const call = range('call', 3, 10); let said = 0, done = false;
      g.bg(async () => { while (said < call.length && !done) { await g.say(call[said++], { gap: 0.25 }); } });
      await trace(g, { onLock: v => { st.lock = v; } });
      done = true;
      await scene(g, async () => {
        overlay(g, 'term', { lines: ['312-555-0690', 'TRACE COMPLETE', 'origin: room 303'], cps: 40, big: true, zoom: 0.012 });
        g.sfx('click'); await g.until(() => !g.line, 6);
        await g.talk([...call.slice(Math.max(said, 4)), 'heard.1', 'heard.2', 'heard.3', 'heard.4', 'heard.5'], { cam: false, gap: 0.12 }); g.sfx('phone_hangup');
        st.mode = 'tunnel'; g.sfx('riser'); g.music('tension', { level: 0.6 });
        overlay(g, 'zero', { dur: 2.2 }); shot(g, [0, 4.5, -16], [0, 4.5, 100], { fov: 60, aperture: 0, dur: 2.2, to: { pos: [0, 4.5, -3] }, ease: t => t * t });
        await hold(g, 2.2); g.screen(null); g.sfx('whoosh_cine');
        await shot(g, [0, 4.5, -3], [0, 4.5, 100], { fov: 60, dur: q(g, 3.2), to: { pos: [0, 4.5, 180], look: [0, 4.5, 300], fov: 85, roll: 0.25 }, ease: t => t * (0.5 + 0.5 * t), aperture: 0 });
        g.flash(0.8); await g.fadeOut(q(g, 0.25), [0.8, 1, 0.95]);
      });
    } },

    { id: 'breach', title: 'Room 303', film: [86, 125], set: 'hotel', stage: NIGHT, async run(g) {
      const st = dress(g, { house: 0.08 });
      const tr = seat(hero(g, 'trinity', 'desk', { kit: 'awakened', control: 'none', glasses: false }), 'desk', 'sit_type');
      const out = g.anchor('door_out'), R = roomBox(g), P = posts(g, R);
      const C = cops(g, [0, 1, 2, 3].map(i => [i % 2 ? 0.55 : -0.5, 0, out[2] + 6.5 + i * 1.4, Math.PI]));
      st.torches = C.map(c => c.id); g.music('tension', { level: 0.5 });
      g.post.fade = 1; g.post.fadeColor = [0, 0, 0];
      const adv = () => C.forEach((c, i) => c.walk([i % 2 ? 0.45 : -0.4, 0, out[2] + (i < 2 ? i * 1.2 - 0.3 : 1.8 + i * 0.6)], { speed: 1.3, direct: true }));
      await scene(g, async () => {
        // A pinprick of light swells into a torch.
        const eye = [0.1, 1.45, out[2] + 1.5]; st.aim.bigcop = eye; st.flare = 2.2;
        shot(g, eye, [0, 1.45, out[2] + 8], { fov: 24, dur: 2, to: { fov: 34 }, aperture: 0.2 });
        adv(); reveal(g, 0.8); await hold(g, 1.5);
        delete st.aim.bigcop; st.flare = 1;
        frame(g, C[1], 'cu', { ang: 70, x: 0.35, track: true, dur: 1.4, push: 0.1, light: { key: 0.5, rim: 1.6, ang: 80 } }); await hold(g, 1.3);
        // Long lens down the corridor: silhouettes behind their beams.
        shot(g, [-0.3, 1.35, out[2] - 3.5], [0, 1.3, out[2] + 6], { fov: 26, dur: 3, to: { pos: [-0.2, 1.3, out[2] - 2.8] }, linear: true, aperture: 0.3 }); await hold(g, 2.6);
        C.forEach((c, i) => c.place([i ? -0.6 + (i % 2) * 0.5 : 0.35, 0, out[2] + (i ? 0.6 + i * 0.8 : 0), i ? 2.6 : Math.PI / 2]));
        frame(g, C[0], 'ms', { ang: 150, el: 4, x: -0.45, h: 1.3, light: { key: 0.1, rim: 1.5 } });
        await hold(g, 0.5); C[0].anim('kick_door'); await g.wait(0.33);
        g.sfx('door_kick'); g.fx('splinters', { pos: [1.4, 1.2, out[2]], dir: [1, 0, 0] }); g.fx('dust', { pos: [1.6, 1.2, out[2]] }); g.shake(0.5); openDoor(g);
        g.say('breach.1', { wait: false });
        C.forEach((c, i) => { g.after(i * 0.35, () => c.run(['door_in', P[i]], { speed: 4.5, timeout: 4 }).then(() => c.turn(tr))); });
        // From the doorway: Trinity small in the pool of torchlight.
        const d = g.anchor('desk');
        shot(g, [R.e - 0.5, 2.0, R.n + 0.5], [d[0] - 0.8, 0.9, d[2]], { fov: 48, dur: 3, to: { pos: [R.e - 0.7, 1.9, R.n + 0.9] }, aperture: 0.2 });
        st.aim.cop2 = [d[0], 1.1, d[2]]; st.aim.cop3 = [d[0] + 0.5, 1.4, d[2] + 1];
        await hold(g, 2.3);
        C.forEach((c, i) => { c.place(P[i]); c.turn(tr, true); }); st.aim = {};
        g.cam.handheld = 1.2;
        frame(g, C[1], 'mcu', { from: tr, ang: 25, el: -8, x: -0.2, dur: 2, push: 0.12, light: { key: 0.8, ang: 20, el: -10 } }); await g.say('breach.2');
        g.cam.handheld = 0;
      }, { keep: true });
      // Seen across the desk, her face rises over the laptop with the torches burning behind her.
      const d = g.anchor('desk'); st.aim = {}; st.flare = 1.2; st.torch = 0.6;
      C.forEach((c, i) => { c.place([clamp(d[0] + [-1.5, -0.6, 0.7, 1.6][i], R.w + 0.4, R.e - 0.4), 0, d[2] - [2.2, 3.2, 3.0, 2.3][i]]); c.turn(tr, true); });
      tr.pose('sit'); tr.emote('focus', 0.6); tr.data.glance = false; tr.look([d[0], 1.3, d[2] + 2]);
      const L = { key: 0.6, rim: 1.8, ang: 30 };
      frame(g, tr, 'cu', { ang: 0, el: -6, y: 0.0, dur: 4, to: { el: 3, y: 0.3 }, ease: 'out', light: L, clip: false, soft: 0.3 });
      frame(g, tr, 'mcu', { ang: 0, h: 0.7, y: 0.4, blend: 0.8, light: L, clip: false, soft: 0.3 });
      await swipe(g, { label: 'Push up to raise your hands', dir: [0, 1], sec: 1.1, onStep: v => { for (const [k, s] of [['handR', 1], ['handL', -1]]) tr.ik[k] = { pos: tr.at(s * 0.3, lerp(0.85, 1.3, v), 0.15), w: Math.min(1, v * 3) }; tr.hands.L = tr.hands.R = 'open'; } });
      tr.ik = {}; tr.hands.L = tr.hands.R = null; tr.anim('hands_up', { loop: true, upper: true, fade: 0.4 });
      await hold(g, 1); await g.fadeOut(q(g, 0.3));
    } },

    { id: 'agents', title: 'The Agents arrive', film: [125, 173], set: 'awk-street', async run(g) {
      begin(g, { mood: { key: 0.6, rim: 1.2, color: '#d8f0e0', rimColor: '#60e0e0' } }); g.music('noir', { level: 0.5 });
      const L = g.setDef.layout, s1 = g.prop('sedan1'), s2 = g.prop('sedan2');
      const lt = npc(g, 'lieutenant', 'lieutenant', 'lt', { base: 'hands_hips' });
      const C = [1, 2, 3, 4].map(i => npc(g, 'c' + i, 'cop', 'cop' + i, { seed: 50 + i, base: i % 2 ? 'arms_crossed' : 'idle', data: { lod: 2 } }));
      const h1 = [...s1.pos], h2 = [...s2.pos]; s1.set({ pos: [h1[0] - 40, 0, h1[2]] }); s2.set({ pos: [h2[0] - 40, 0, h2[2]] });
      let sm, br, jo;
      await scene(g, async () => {
        reveal(g, 0.6);
        // Tilt down the blade sign to the neon.
        await shot(g, [L.sign[0] - 4.5, 11.5, 5.2], [L.sign[0], 12, L.sign[2]], { fov: 42, dur: q(g, 3.4), to: { pos: [0.6, 2.6, 5.4], look: [L.neon[0], L.neon[1], L.neon[2]] }, aperture: 0.1 });
        g.sfx('engine'); shot(g, [12, 5.5, -6], [-8, 0.5, 1], { fov: 42, to: { look: [0, 0.8, 1] }, dur: 3.5, aperture: 0 });
        await g.all(drive(g, s1, [h1], 14, { stop: true, brake: 16 }), drive(g, s2, [h2], 14, { stop: true, brake: 16 }));
        g.sfx('car_door');
        sm = hero(g, 'smith', 'exit1', { walkOnly: true, outdoor: true }); br = npc(g, 'brown', 'brown', 'exit2'); jo = npc(g, 'jones', 'jones', 'exit3');
        sm.walk([2.4, 0, 4.2]); br.walk([3.8, 0, 3.6]); jo.walk([-0.5, 0, 3]);
        frame(g, sm, 'mw', { at: [5.5, 0.7, 6.2], track: 5, h: 1.7, x: 0.2 }); await hold(g, 1.6);
      });
      g.banner('Agent Smith', 'The police moved too early');
      br.follow(sm, { gap: 1.6 }); jo.follow(sm, { gap: 2.2 });
      await explore(g, { at: [1.9, 0, 7.2], label: 'Confront the lieutenant', text: 'Confront the lieutenant', r: 1.6, autoExtras: 0 }, {
        radio: { at: 'radio', label: 'Listen to the police radio', text: 'Four officers went up six minutes ago. None has checked in.', r: 1.6, fn: () => g.sfx('beep', { vol: 0.5 }) },
        cop: { at: C[1], label: 'Question the officer', text: 'He looks at his shoes. "Orders came from the lieutenant, sir."', r: 1.6, fn: () => { C[1].look(sm); C[1].anim('shake_head'); } },
      });
      br.follow(null); jo.follow(null); g.control('none');
      // Smith against the hotel front with the lieutenant's shoulder in frame; the reverse holds the cruisers.
      const onSmith = (a, o, i, d) => frame(g, sm, 'mcu', { from: lt, over: lt, side: -1, h: 1.05, back: 0.55, wide: 0.5, lift: -0.3, x: 0.25, dur: d + 1 });
      const onLt = (a, o, i, d) => frame(g, lt, 'mcu', { from: sm, over: sm, side: 1, h: 0.8, back: 0.6, wide: 0.48, x: -0.25, dur: d + 1 });
      const map = { smith: [onSmith, cov('cu', { ang: -22, el: -10, x: 0.25 })], lieutenant: [onLt, cov('cu', { ang: 20, x: -0.25 })] };
      await scene(g, async () => {
        sm.place('smith'); br.place('brown'); jo.place('jones'); lt.turn(sm, true); sm.turn(lt, true); br.turn(lt, true); jo.turn(lt, true);
        await cover(g, ['street.1', 'street.2'], map, { pair: [sm, lt] });
      }, { keep: true });
      // Read the man before answering him.
      sm.show(false); g.bg(() => g.say('street.3', { vo: true }));
      await attend(g, { eye: [1.7, 1.75, 7.9], at: lt, fov: 45, lines: [2.2, 'street.4'], min: 6, label: 'Size up the lieutenant and his men', spots: [
        { at: C[3], label: 'The officer behind him', text: 'Young. Nervous. His hand keeps drifting to his holster.', fn: () => C[3].look(null) },
        { at: [-6.5, 1.6, 4.4], label: 'The cruisers', text: 'Four cars. Far too much noise for one woman.' },
        { at: C[2], label: 'Another officer', text: 'Twenty years on the force between them. None of it will help.' },
      ] });
      sm.show();
      await reply(g, [['streetask.1', 0], ['streetask2.1', 1]], { prompt: 'Agent Smith', who: sm, from: lt });
      await scene(g, async () => {
        frame(g, lt, 'cu', { from: sm, ang: 15, x: -0.2, dur: 4 }); await g.say('street2.1');
        frame(g, sm, 'mcu', { from: lt, ang: -15, x: 0.2 }); sm.anim('nod'); await hold(g, 0.6);
        sm.look(null); sm.walk([-0.6, 0, 9.0], { speed: 1.3 }); br.walk('lobby'); jo.walk([0.9, 0, 9.2]); lt.walk([-1.2, 0, 7.2]);
        shot(g, [4.5, 1.5, 5.2], [0, 1.5, 8.4], { fov: 40, dur: 4, to: { pos: [4.2, 1.5, 5.5] }, aperture: 0.2 }); await g.say('street2.2');
        // Profile against the neon.
        sm.place([-3.0, 0, 7.9, -Math.PI / 2]); lt.place([-5, 0, 7.9]); lt.turn(sm, true);
        frame(g, sm, 'cu', { ang: -65, el: -22, x: 0.4, h: 0.46, dur: 5, push: 0.12, light: { key: 0.5, rim: 1.8, rimColor: '#40f0f0' } }); g.sfx('sting'); await g.say('street2.3'); await hold(g, 0.5);
        await g.fadeOut(q(g, 0.3));
      }, { keep: true });
    } },

    { id: 'fight', title: 'The crane kick', film: [173, 201], set: 'hotel', stage: NIGHT, async run(g) {
      const st = dress(g, { bulb: 0.6, back: 0.8, house: 0.3 }); openDoor(g, true); g.music('none');
      const R = roomBox(g), c = inRoom(R, 0.55, 0.42), face = -Math.PI / 2 - 0.35;
      const tr = hero(g, 'trinity', [...c, face], { kit: 'awakened', control: 'none', cam: { dist: 3 }, style: 'trinity', glasses: false }); tr.pose('hands_head');
      const C = cops(g, [local(c, face, 0, 0, 0.9), inRoom(R, 0.2, 0.15), inRoom(R, 0.85, 0.15), inRoom(R, 0.15, 0.7)]); C.forEach(k => k.turn(tr, true)); st.torches = C.map(k => k.id);
      const big = C[0]; big.pose('idle'); big.hold('cuffs'); big.hold(null, 'handL');
      await scene(g, async () => {
        reveal(g, 0.3);
        st.torch = 0.5; frame(g, tr, 'mw', { ang: 40, el: 40, h: 1.6, y: 0.15, dur: 2, push: 0.12 }); big.anim('reach'); g.sfx('cloth'); await hold(g, 1.5);
        frame(g, tr, 'ecu', { ang: 55, x: 0.4, h: 0.26, dur: 1.6, push: 0.1, light: { key: 0.6, rim: 1.6 } }); g.sfx('heartbeat'); await hold(g, 1.3);
      }, { keep: true });
      frame(g, tr, 'mw', { with: big, side: 1, ang: -25, h: 1.6 });
      await qte(g, { action: 'attack', label: 'Strike', slow: 0.3 });
      tr.pose('fight_idle'); tr.anim('palm'); await g.wait(0.15); g.sfx('punch_heavy'); g.fx('blood', { pos: bodyPoint(big), dir: [Math.sin(face), 0, Math.cos(face)] }); impact(g, bodyPoint(big), 0.4); big.anim('hit_face'); big.emote('pain');
      await g.wait(0.4);
      frame(g, tr, 'mw', { with: big, side: 1, ang: 15, el: 5, h: 1.5 });
      await qte(g, { action: 'counter', label: 'Break his arm', slow: 0.25, window: 1.8 });
      paired(g, tr, big, 'disarm', 'stagger'); await g.wait(0.4); g.sfx('bone'); g.sfx('hurt'); big.hold(null); impact(g, big.chest, 0.3, 'hit');
      await g.wait(0.6);
      // He reels back, opening the gap she will cross.
      const meta = g.clip('crane_kick'), hit = meta.hits?.[0] || 1.1, authored = meta.pose !== undefined;
      const apex = authored ? meta.pose * meta.dur : Math.max(0.3, hit - 0.35), lift = authored ? 0 : 0.45;
      const run = authored ? travelAt(meta, hit) : 0.6, gap = (meta.reach || 1.1) + 0.15;
      big.anim('stagger'); await g.leap(big, local(c, face, 0, 0, run + gap), 0.4, { face: false });
      frame(g, tr, 'mw', { with: big, side: 1, h: 2.2, el: -6 });
      st.torch = 1;
      await qte(g, { action: 'heavy', label: 'Crane kick', slow: 0.3 });
      // The first bullet-time shot: freeze at the apex and orbit.
      tr.mode = 'fixed'; tr.anim('crane_kick'); const act = tr.act; act.root = false;
      const along = t => { const p = local(c, face, 0, lift * Math.sin(Math.PI * clamp(t / (apex * 2), 0, 1)) , authored ? Math.min(run, travelAt(meta, t)) : run * clamp(t / hit, 0, 1)); tr.pos = p; };
      const stop = g.every(() => along(act.t));
      g.sfx('whoosh'); await g.until(() => act.t >= apex, 2);
      g.slowmo(0.015, 0, { now: true }); g.sfx('slow_in'); g.music('bullet_time', { level: 0.8 }); st.back = 1.4; st.bulb = 0.8; st.torch = 0.6;
      big.emote('fear');
      const mid = local(tr.pos, face, 0, 0, 0.55);
      C.slice(1).forEach((k, i) => { k.place(inRoom(R, [0.1, 0.9, 0.12][i], [0.1, 0.12, 0.75][i])); k.turn(tr, true); });
      // Swing from her flank round behind her and on to the other flank, inside the walls.
      const room = Math.min(mid[0] - R.w, R.e - mid[0], mid[2] - R.n, R.s - 0.8 - mid[2]) - 0.25;
      const rad = clamp(room, 2.0, 3.4), fov = clamp(2 * Math.atan(1.35 / rad) * 180 / Math.PI, 40, 75);
      st.lit = { who: 'trinity', h: 2, key: 0.8, rim: 1.8 };
      await g.cam.orbit({ pos: mid, yaw: face }, { from: 1.25, to: Math.PI * 2 - 1.1, radius: rad, height: 1.0, heightTo: 1.5, up: 1.35, dur: q(g, 4.2), fov, aperture: 0.15 });
      st.lit = null; g.slowmo(1, 0, { now: true }); g.sfx('slow_out'); g.music('action', { level: 1 });
      await g.until(() => act.t >= hit || act.ended, 1.5);
      g.sfx('kick_heavy'); impact(g, big.chest, 0.8); big.anim('launched', { hold: true });
      const wall = [R.w + 0.45, 0, clamp(local(c, face, 0, 0, 6)[2], R.n + 1.2, R.s - 1.6)];
      shot(g, local(mid, face, -1.6, 1.3, -1.2), [wall[0], 1.1, wall[2]], { fov: 50, aperture: 0.1 });
      await g.leap(big, wall, 0.4, { arc: 0.4, face: false });
      stop(); tr.pos = [tr.pos[0], 0, tr.pos[2]]; tr.mode = 'ground';
      g.sfx('wall_break'); g.fx('debris', { pos: [R.w, 1.2, wall[2]], normal: [1, 0, 0], surface: 'plaster' }); g.fx('ground_crack', { pos: [R.w + 0.02, 1.3, wall[2]], normal: [1, 0, 0], radius: 0.8, surface: 'plaster' }); g.fx('dust', { pos: [R.w + 0.3, 1, wall[2]], scale: 2 }); g.shake(0.6);
      big.alive = false; big.solid = false; big.mode = 'fixed'; big.data.ragdoll = false;
      await hold(g, 0.5);
      // Wall run along the north wall.
      st.bulb = 0.7; st.back = 1;
      const w0 = [R.w + 2.2, 0, R.n + 0.5], w1 = [Math.min(R.e - 1.2, R.w + 6), 0, R.n + 0.5];
      C[1].place(inRoom(R, 0.45, 0.55)); C[2].place(inRoom(R, 0.7, 0.6)); C[3].place(inRoom(R, 0.25, 0.6)); C.slice(1).forEach(k => k.turn(tr, true));
      shot(g, [mid[0] + 0.5, 1.2, R.n + 4.2], [(w0[0] + w1[0]) / 2, 1.5, R.n], { fov: 55, aperture: 0.1 });
      await qte(g, { action: 'jump', label: 'Run the wall', slow: 0.35 });
      g.say('fight.1', { wait: false });
      await g.leap(tr, w0, 0.3, { stay: true }); tr.yaw = Math.PI / 2;
      const wl = authored ? 0 : 0.9; tr.anim('wall_run_l', { dur: 0.8 }); g.sfx('whoosh');
      for (let i = 0; i < 3; i++) g.after(0.15 + i * 0.2, () => { const at = [lerp(w0[0], w1[0], i / 3), 1.6, R.n]; fire(g, C[1 + (i % 2)], at); g.fx('impact', { pos: at, normal: [0, 0, 1], surface: 'wood' }); });
      await g.leap(tr, [w1[0], wl, w1[2]], 0.75, { arc: authored ? 0 : 0.5, stay: true });
      tr.anim('backflip', { dur: 0.7 });
      await g.leap(tr, inRoom(R, 0.72, 0.3), 0.6, { arc: authored ? 0.3 : 0.6 }); tr.mode = 'ground'; tr.turn(C[1], true); g.sfx('land');
      C.slice(1).forEach((k, i) => { k.hold(null, 'handL'); const p = k.at(0.4, 0.05, 0.3); st.dropped.push([p[0], 0.05, p[2], yawTo(p, inRoom(R, 0.5, 0.3)) + i * 0.5]); }); st.torches = [];
      st.bulb = 1.4; st.house = 1; st.torch = 1; g.grade({ exposure: 0.5 });
      follow(g, { blend: 0.4 });
      await g.fight({ kit: 'awakened', style: 'trinity', damageTaken: 0.6, text: 'Take down the officers', failText: 'The officers overwhelmed Trinity.', barks: false, waves: [
        { foes: [{ type: 'cop_melee', actor: C[1], hp: 70 }, { type: 'cop_melee', actor: C[2], hp: 70, delay: 1.5 }] },
        { text: 'Take a gun and finish it', foes: [{ type: 'cop', actor: C[3], hp: 80 }], start: () => { g.arm(tr, 'pistol'); g.sfx('cock'); g.say('fight.2', { wait: false }); } },
      ] });
      g.slowmo(0.3, 0.8); await hold(g, 1.2);
    } },

    { id: 'exit', title: 'Another way out', film: [201, 226], set: 'hotel', stage: NIGHT, async run(g) {
      const R = roomBox(g), B = bodies(g); openDoor(g, true);
      const st = dress(g, { dropped: B.map((b, i) => { const p = b.at(0.6, 0.05, 0.3); return [p[0], 0.05, p[2], [1.2, 2.4, 4.4, 0.6][i]]; }), bulb: 0.8, back: 0.8, house: 0.5 });
      g.music('tension', { level: 0.3 });
      const tr = hero(g, 'trinity', [...inRoom(R, 0.55, 0.45), -2], { kit: 'awakened', glasses: false }); tr.hold('pistol');
      await scene(g, async () => { shot(g, [R.e - 0.4, 2.9, R.n + 0.4], inRoom(R, 0.45, 0.5, 0.2), { fov: 58, dur: 3.5, to: { pos: [R.e - 0.8, 2.8, R.n + 0.8] }, aperture: 0 }); await hold(g, 0.8); await g.say('after.1'); });
      await explore(g, { at: 'desk', label: 'Check the hardline', text: 'Get back to the hardline' }, {
        badge: { at: B[0].pos, label: 'Search the officer', text: 'Orders countersigned an hour ago. Someone knew you would be here.' },
        window: { at: [R.e - 0.8, 0, R.c[2]], label: 'Listen at the boards', text: 'Sirens below. More cars than one squad needs.' },
      });
      g.sfx('phone_pickup'); g.toast('The line is dead.'); await hold(g, 1);
      tr.hold('cellphone'); tr.pose('phone_talk'); g.control('none');
      await scene(g, async () => {
        // The stencilled wall behind her for the whole call.
        const sx = (R.w + R.e) / 2 + 0.6; tr.place([sx + 1.0, 0, R.n + 1.2, -1.3]); st.wash = 1; B[1].show(false);
        frame(g, tr, 'ms', { ang: 75, x: 0.4, h: 1.3, y: 0.3, dur: 12, arc: -20, push: 0.15 });
        await g.talk('exit', { cam: false });
      }, { keep: true });
      await reply(g, [['exitask.1', 0], ['exitask2.1', 1]]);
      await scene(g, async () => {
        frame(g, tr, 'mcu', { ang: 50, x: 0.3, dur: 6, arc: -15 });
        await g.talk(['exit2.1', 'exit2.2'], { cam: false });
        frame(g, tr, 'cu', { ang: 80, x: 0.45, h: 0.5, dur: 10, push: 0.15 });
        await g.talk(['exit2.3', 'exit2.4'], { cam: false });
      }, { keep: true });
      frame(g, tr, 'cu', { ang: 70, x: 0.4, h: 0.55, y: 0.35 });
      await breathe(g, { n: 1.5, label: 'Steady your breathing. Hold {interact} in, release out', onStep: v => { g.grade({ desat: 0.5 * (1 - v) }); tr.emote(v < 0.6 ? 'fear' : 'focus', 0.6); } });
      g.grade({ desat: 0 }); g.music('chase', { level: 0.8 });
      await scene(g, async () => { await g.talk(['exit2.5', 'exit2.6'], { cam: false }); }, { keep: true });
      st.wash = 0; tr.hold(null); tr.pose(null); g.control('walk'); tr.turn('door_in', true); follow(g, { yaw: tr.yaw });
      await g.reach('door_out', { text: 'Get out. Head for Wells and Lake.', r: 1.3 });
    } },
  ],
};
