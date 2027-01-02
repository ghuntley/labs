import lines from './lines/trace.js';
import { frame, cov, range, bodyPoint, paired, travelAt, mood, lerp, clipOr, begin, hold, q, hero, scene, seat, npc, shot, cover, reply, explore, qte, reveal, impact, fire, drive, follow, local, dist2, yawTo, clamp, chatter, aside, sweep, A, bend, unbend, HOTEL_NIGHT, roomBox } from './lib.js';
import { overlay, trace, breathe, attend, swipe } from './play.js';

const NIGHT = { variant: 'night' };
const MOOD = { key: 0.65, rim: 1.6, ang: 70, color: '#d8f0ec', rimColor: '#60e0ec', faces: { level: 0.9, balance: 0.5 } };
// Dress the shared hotel set for the opening: torch beams, debris, the stencilled wall.
function dress(g, o = {}) {
  const st = begin(g, { torches: [], aim: {}, dropped: [], bulb: 0, house: 0.15, mood: MOOD, room: roomBox(g), ...o });
  mood(g, HOTEL_NIGHT);
  for (const e of [...g.emitters.values()]) if (e.name === 'dust_motes') e.stop();
  g.emit('dust_motes', { pos: [st.room.c[0], 1.5, st.room.c[2]], size: [6, 2.5, 6], count: 60 });
  g.addProp('awk303', { model: 'awk303', pos: [0, 0, 0], size: [0.1, 0.1, 0.1] });
  return st;
}
function openDoor(g, now) { const d = g.prop('door303'); if (g.setDef.anchors.room_back || g.setDef.anchors.escape) return now ? d.set({ state: 1 }) : d.to({ state: 1 }, 0.25); const y = d.home.rot[1] - 1.7; return now ? d.set({ yaw: y }) : d.to({ yaw: y }, 0.25); }
function cops(g, spots) {
  const C = spots.map((s, i) => npc(g, i ? 'cop' + (i + 1) : 'bigcop', i ? 'cop' : 'bigcop', s, { base: 'pistol_aim', held: { handR: 'pistol', handL: 'flashlight' }, seed: 30 + i, glasses: false }));
  // Torches ride high beside the head, clear of the gun hand.
  g.every(() => { const low = g.awk?.low; for (const c of C) { if (c.held.handL) c.ik.handL = low ? c.at(-0.12, 1.36 * c.height / 1.8, 0.5) : c.at(-0.3, 1.55 * c.height / 1.8, 0.38); else delete c.ik.handL; } });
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
      const call = range('call', 3, 10), wire = chatter(g, call, { gap: 0.25 });
      await trace(g, { onLock: v => { st.lock = v; } });
      wire.cancel();
      await scene(g, async () => {
        overlay(g, 'term', { lines: ['312-555-0690', 'TRACE COMPLETE', 'origin: room 303'], cps: 40, big: true, zoom: 0.012 });
        g.sfx('click'); await wire;
        await g.talk([...call.slice(Math.max(wire.said.length, 4)), 'heard.1', 'heard.2', 'heard.3', 'heard.4', 'heard.5'], { cam: false, gap: 0.12 }); g.sfx('phone_hangup');
        st.mode = 'tunnel'; g.sfx('riser'); g.music('tension', { level: 0.6 });
        overlay(g, 'zero', { dur: 2.2 }); shot(g, [0, 4.5, -16], [0, 4.5, 100], { fov: 60, aperture: 0, dur: 2.2, to: { pos: [0, 4.5, -3] }, ease: t => t * t });
        await hold(g, 2.2); g.screen(null); g.sfx('whoosh_cine');
        await shot(g, [0, 4.5, -3], [0, 4.5, 100], { fov: 60, dur: q(g, 3.2), to: { pos: [0, 4.5, 180], look: [0, 4.5, 300], fov: 85, roll: 0.25 }, ease: t => t * (0.5 + 0.5 * t), aperture: 0 });
        g.flash(0.8); await g.fadeOut(q(g, 0.25), [0.8, 1, 0.95]);
      });
    } },

    { id: 'breach', title: 'Room 303', film: [86, 125], set: 'hotel', stage: NIGHT, async run(g) {
      const st = dress(g, { house: 0.1, hall: 0.25 });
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
        delete st.aim.bigcop; st.flare = 0.6; st.hall = 0.5;
        frame(g, C[0], 'mcu', { ang: -45, x: -0.3, h: 0.7, track: true, dur: 1.4, push: 0.1, light: { key: 0.5, rim: 1.8, ang: 80 } }); await hold(g, 1.3);
        // From behind their shoulders: two silhouettes and their guns against the pool of torchlight on the door.
        const door = g.prop('door303').pos, eye2 = [-1.9, 1.45, door[2] + 1.9], yaw2 = yawTo(eye2, door); st.low = true;
        C.forEach(c => c.stop());
        [[-0.56, 1.5], [0.56, 1.35], [-0.9, -0.6], [0.2, -1.2]].forEach(([r, fw], i) => { C[i].place(local([eye2[0], 0, eye2[2]], yaw2, r, 0, fw)); C[i].turn([door[0], 0, door[2]], true); if (i > 1) C[i].show(false); });
        st.aim = { bigcop: [door[0], 1.45, door[2] - 0.1], cop2: [door[0], 1.2, door[2] + 0.25] }; st.torches = ['bigcop', 'cop2'];
        st.hall = 0.08; st.torch = 0.12; st.haze = 1.2; st.pool = { from: local(eye2, yaw2, 0.1, -0.15, 2.0), at: [door[0], 1.35, door[2]], k: 0.5, angle: 0.42, soft: 0.7, color: 0xfff0e0 };
        st.lit = { who: 'bigcop', h: 1.6, key: 0.08, rim: 1.2, rimAng: 25 };
        g.cam.handheld = 0.6;
        shot(g, eye2, [door[0], 1.4, door[2] + 0.05], { fov: 32, dur: 3, to: { pos: local(eye2, yaw2, 0.05, 0, 0.3) }, linear: true, aperture: 0.35, span: 1.3 }); await hold(g, 2.6);
        g.cam.handheld = 0; C[2].show(); C[3].show(); st.pool = null; st.low = false; st.torch = 1; st.torches = C.map(c => c.id); st.hall = 0.4;
        st.aim = {}; st.lit = null; st.flare = 1; st.haze = 1;
        C.forEach((c, i) => c.place([i ? -0.6 + (i % 2) * 0.5 : 0.35, 0, out[2] + (i ? 0.6 + i * 0.8 : 0), i ? 2.6 : Math.PI / 2]));
        frame(g, C[0], 'ms', { ang: 150, el: 4, x: -0.45, h: 1.3, light: { key: 0.6, rim: 1.6 } });
        await hold(g, 0.5); C[0].anim('kick_door'); await g.wait(0.33);
        g.sfx('door_kick'); g.fx('splinters', { pos: [1.4, 1.2, out[2]], dir: [1, 0, 0] }); g.fx('dust', { pos: [1.6, 1.2, out[2]] }); g.shake(0.5); openDoor(g);
        const shout = aside(g, 'breach.1');
        // From behind the officers: Trinity small in the pool of torchlight, her shadow on the boards.
        const d = g.anchor('desk');
        C.forEach((c, i) => { c.place([d[0] + [2.6, -2.9, 3.0, -3.4][i], 0, d[2] - [4.4, 3.0, 2.6, 2.2][i]]); c.turn(tr, true); });
        shot(g, [d[0] + 0.7, 1.5, R.n + 0.3], [d[0] - 0.1, 1.2, d[2]], { fov: 40, dur: 3, to: { pos: [d[0] + 0.65, 1.5, R.n + 0.6] }, aperture: 0.15, span: 2.6 });
        st.hall = 0; st.bulb = 0; st.torch = 0.1; st.haze = 0.6; st.flare = 0.3; st.torches = ['cop2', 'cop3'];
        st.pool = { from: [d[0] - 0.7, 1.5, d[2] - 3.8], at: [d[0] + 0.2, 1.15, d[2] + 1], k: 0.4, angle: 0.4, soft: 0.55, color: 0xd8e8c4 };
        st.lit = { who: 'trinity', h: 1.5, key: 0.2, rim: 1.4 };
        await hold(g, 2.3);
        st.pool = null; st.lit = null; st.bulb = 0.5; st.torch = 1; st.haze = 1; st.flare = 1; st.torches = C.map(c => c.id);
        C.forEach((c, i) => { c.place(P[i]); c.turn(tr, true); }); st.aim = {};
        g.cam.handheld = 1.2;
        frame(g, C[1], 'mcu', { from: tr, ang: 25, el: -8, x: -0.2, dur: 2, push: 0.12, light: { key: 0.8, ang: 20, el: -10 } }); await shout; await g.say('breach.2');
        g.cam.handheld = 0;
      }, { keep: true });
      // Seen across the desk, her face rises over the laptop with the torches burning behind her.
      const d = g.anchor('desk'); st.aim = {}; st.flare = 1.2; st.torch = 0.6;
      C.forEach((c, i) => { c.show(); c.place([clamp(d[0] + [-1.5, -0.6, 0.7, 1.6][i], R.w + 0.4, R.e - 0.4), 0, d[2] - [2.2, 3.2, 3.0, 2.3][i]]); c.turn(tr, true); });
      tr.pose('sit'); tr.emote('focus', 0.6); tr.data.glance = false; tr.look([d[0], 1.3, d[2] + 2]);
      const L = { key: 0.5, rim: 1.8, ang: 60, spec: 0.15 };
      frame(g, tr, 'cu', { ang: 0, el: -6, y: 0.0, dur: 4, to: { el: 3, y: 0.3 }, ease: 'out', light: L, clip: false, soft: 0.3 });
      frame(g, tr, 'mcu', { ang: 0, h: 0.7, y: 0.4, blend: 0.8, light: L, clip: false, soft: 0.3 });
      await swipe(g, { label: 'Push up to raise your hands', dir: [0, 1], sec: 1.1, onStep: v => { for (const [k, s] of [['handR', 1], ['handL', -1]]) tr.ik[k] = { pos: tr.at(s * 0.3, lerp(0.85, 1.3, v), 0.15), w: Math.min(1, v * 3) }; tr.hands.L = tr.hands.R = 'open'; } });
      tr.ik = {}; tr.hands.L = tr.hands.R = null; tr.anim('hands_up', { loop: true, upper: true, fade: 0.4 });
      await hold(g, 1); await g.fadeOut(q(g, 0.3));
    } },

    { id: 'agents', title: 'The Agents arrive', film: [125, 173], set: 'awk-street', async run(g) {
      begin(g, { mood: { key: 0.55, rim: 1.5, ang: 75, el: 30, color: '#e0ecd8', rimColor: '#50e0e0', faces: { level: 0.85, balance: 0.5 } } }); g.music('noir', { level: 0.5 });
      mood(g, { sun: { shadow: false, intensity: 0.2 }, ambient: { intensity: 0.22 }, fog: 0.006, vol: { density: 0.004, lights: 0.5, sun: 0, ambient: 0.05 }, key: 0.04, autoExposure: [-1.5, 1.0], fill: { key: 0.4, rim: 1.3 }, grade: { contrast: 1.15, sat: 1.0, teal: 0.8 } });
      const L = g.setDef.layout, s1 = g.prop('sedan1'), s2 = g.prop('sedan2');
      const lt = npc(g, 'lieutenant', 'lieutenant', 'lt', { base: 'hands_hips' });
      const C = [1, 2, 3, 4].map(i => npc(g, 'c' + i, 'cop', 'cop' + i, { seed: 50 + i, base: i % 2 ? 'arms_crossed' : 'idle', data: { lod: 2 } }));
      const h1 = [...s1.pos], h2 = [...s2.pos]; s1.set({ pos: [h1[0] - 40, 0, h1[2]] }); s2.set({ pos: [h2[0] - 40, 0, h2[2]] });
      let sm, br, jo;
      await scene(g, async () => {
        reveal(g, 0.6);
        // Tilt down the blade sign to the neon.
        await shot(g, [L.sign[0] - 3.8, 10.6, 6.0], [L.sign[0], 11.6, L.sign[2] + 0.3], { fov: 40, dur: q(g, 3.4), to: { pos: [0.2, 2.8, 6.0], look: [L.neon[0], L.neon[1], L.neon[2]] }, aperture: 0.15 });
        g.sfx('engine'); shot(g, [12, 5.5, -6], [-8, 0.5, 1], { fov: 42, to: { look: [0, 0.8, 1] }, dur: 3.5, aperture: 'wide' });
        await g.all(drive(g, s1, [h1], 14, { stop: true, brake: 16 }), drive(g, s2, [h2], 14, { stop: true, brake: 16 }));
        g.sfx('car_door');
        sm = hero(g, 'smith', 'exit1', { walkOnly: true, outdoor: true }); br = npc(g, 'brown', 'brown', 'exit2', { data: { extra: 1 } }); jo = npc(g, 'jones', 'jones', 'exit3', { data: { extra: 1 } });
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
      const onSmith = (a, o, i, d) => frame(g, sm, 'mcu', { from: lt, over: lt, side: -1, h: 1.0, back: 0.9, wide: 0.5, lift: -0.15, x: 0.4, y: 0.3, dur: d + 1, soft: 0.35 });
      const onLt = (a, o, i, d) => frame(g, lt, 'mcu', { from: sm, over: sm, side: 1, h: 0.62, back: 0.7, wide: 0.42, lift: 0.08, x: -0.25, dur: d + 1, soft: 0.5 });
      const map = { smith: [onSmith, cov('cu', { ang: -22, el: -10, x: 0.25 })], lieutenant: [onLt, cov('cu', { ang: 20, x: -0.25 })] };
      await scene(g, async () => {
        sm.place('smith'); br.place('brown'); jo.place('jones'); C[3].place([-0.9, 0, 9.2, 2.4]); C[1].place([-1.4, 0, 6.3, 1.2]); lt.turn(sm, true); sm.turn(lt, true); br.turn(lt, true); jo.turn(lt, true);
        await cover(g, ['street.1', 'street.2'], map, { pair: [sm, lt] });
      }, { keep: true });
      // Read the man before answering him.
      sm.show(false);
      await attend(g, { eye: [1.7, 1.75, 7.9], at: lt, fov: 45, lines: ['street.3', 'street.4'], min: 6, label: 'Size up the lieutenant and his men', spots: [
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
      const st = dress(g, { bulb: 0.9, back: 0.8, house: 0.4, wash: 0.8 }); openDoor(g, true); g.music('none');
      // She kicks east, so the orbit opens on the boards behind the desk with him on the left.
      const R = roomBox(g), face = Math.PI / 2 + 0.12;
      const meta = g.clip('crane_kick'), hit = meta.hits?.[0] || 1.1, authored = meta.pose !== undefined;
      const apex = authored ? meta.pose * meta.dur : Math.max(0.3, hit - 0.35), lift = authored ? 0 : 0.45;
      const run = authored ? travelAt(meta, apex) : 0.3, gap = A.craneGapM;
      // The pair hangs in the middle of the clear floor, so the camera has room all the way round.
      const mid = inRoom(R, 0.5, 0.56), c = local(mid, face, 0, 0, -run - gap * 0.4);
      const tr = hero(g, 'trinity', [...c, face], { kit: 'awakened', control: 'none', cam: { dist: 3 }, style: 'trinity', glasses: false }); tr.pose('hands_head');
      const C = cops(g, [local(c, face, 0, 0, 0.9), inRoom(R, 0.2, 0.15), inRoom(R, 0.85, 0.15), inRoom(R, 0.15, 0.7)]); C.forEach(k => k.turn(tr, true)); st.torches = C.map(k => k.id);
      const big = C[0]; big.pose('idle'); big.hold('cuffs'); big.hold(null, 'handL');
      await scene(g, async () => {
        reveal(g, 0.3);
        st.torch = 0.6; frame(g, tr, 'mw', { ang: 40, el: 40, h: 1.6, y: 0.15, dur: 2, push: 0.12 }); big.anim('reach'); g.sfx('cloth'); await hold(g, 1.5);
        frame(g, tr, 'ecu', { ang: 55, x: 0.4, h: 0.26, dur: 1.6, push: 0.1, light: { key: 0.8, rim: 1.6 } }); g.sfx('heartbeat'); await hold(g, 1.3);
      }, { keep: true });
      frame(g, tr, 'mw', { with: big, side: 1, ang: -25, h: 1.6 });
      await qte(g, { action: 'attack', label: 'Strike', slow: 0.3 });
      tr.pose('fight_idle'); tr.anim('palm'); await g.wait(0.15); g.sfx('punch_heavy'); g.fx('blood', { pos: bodyPoint(big), dir: [Math.sin(face), 0, Math.cos(face)] }); impact(g, bodyPoint(big), 0.4); big.anim('hit_face'); big.emote('pain');
      await g.wait(0.4);
      frame(g, tr, 'mw', { with: big, side: 1, ang: 15, el: 5, h: 1.5 });
      await qte(g, { action: 'counter', label: 'Break his arm', slow: 0.25, window: 1.8 });
      paired(g, tr, big, 'disarm', 'stagger', { holdV: true }); await g.wait(0.4); g.sfx('bone'); g.sfx('hurt'); big.hold(null); impact(g, big.chest, 0.3, 'hit');
      await g.wait(0.6);
      // He reels back, opening the gap she will cross.
      const top = local(c, face, 0, 0, run), foe = local(top, face, 0, 0, gap);
      const hurt = g.clip('disarm').pair?.clip; if (!hurt) big.anim('stagger');
      await g.leap(big, foe, 0.4, { face: false }); big.turn(tr, true);
      frame(g, tr, 'mw', { with: big, side: 1, h: 2.2, el: -6 });
      st.torch = 0.8;
      await qte(g, { action: 'heavy', label: 'Crane kick', slow: 0.3 });
      // The first bullet-time shot: freeze at the apex and sweep round the pair.
      tr.mode = 'fixed'; tr.anim('crane_kick'); const act = tr.act; act.root = false;
      const reach = authored ? travelAt(meta, hit) - run : 0.3, close = Math.max(0, gap - (meta.reach || 1.1) * 0.9);
      const along = t => {
        const f = t <= apex ? (authored ? travelAt(meta, t) : run * t / apex) : run + close * clamp(authored ? (travelAt(meta, t) - run) / (reach || 1) : (t - apex) / (hit - apex), 0, 1);
        tr.pos = local(c, face, 0, lift * Math.sin(Math.PI * clamp(t / (apex * 2), 0, 1)), f);
      };
      const stop = g.every(() => along(act.t));
      g.sfx('whoosh'); big.look(tr);
      if (!hurt) g.after(Math.max(0, apex - 0.2), () => big.anim('hit_body', { hold: true }));
      await g.until(() => act.t >= apex, 2); along(apex);
      g.slowmo(0.015, 0, { now: true }); g.sfx('slow_in'); g.music('bullet_time', { level: 0.8 });
      big.emote('fear'); big.look(null); if (hurt) bend(big, { add: { spine: [8, 0, 0], chest: [6, 0, 0] }, head: [-18, 0, 0] });
      // The others stand clear of the camera's path, their beams crossing behind her.
      C.slice(1).forEach((k, i) => { k.place(inRoom(R, [0.08, 0.5, 0.92][i], [0.08, 0.06, 0.08][i])); k.turn(tr, true); });
      st.aim = { cop2: inRoom(R, 1, 0.3, 2.6), cop3: inRoom(R, 1, 0.1, 2.2), cop4: inRoom(R, 0, 0.3, 2.4) };
      st.torch = 0.6; st.flare = 0.5; st.bulb = 0.3; st.wash = 0; st.haze = 2;
      const y0 = authored ? 0 : -0.2;
      st.stage = { at: [top[0], 1.75 + y0, top[2]], k: 1 };
      st.lit = { who: 'trinity', h: 2.2, key: 0.6, rim: 2.4, ang: 70, el: 20, side: 1, spec: 0.9 }; g.grade({ exposure: 0.2 }, true);
      await sweep(g, top, foe, { from: 70, to: -110, lo: 0.85 + y0, hi: 2.7 + y0, wide: 1.6, weight: 0.45, radius: A.craneOrbitM, eye: [1.4, 1.5], box: [R.w + 0.35, R.n + 0.35, R.e - 0.35, R.s - 1.0], dur: q(g, A.craneOrbitSec) });
      unbend(big, true); g.grade({ exposure: 0 }, true); st.lit = null; st.stage = null; st.aim = {}; st.haze = 1; st.flare = 1; st.torch = 1; st.back = 1; st.bulb = 1.1; st.wash = 1;
      g.slowmo(1, 0, { now: true }); g.sfx('slow_out'); g.music('action', { level: 1 });
      await g.until(() => act.t >= hit || act.ended, 1.5);
      g.sfx('kick_heavy'); impact(g, big.chest, 0.8); big.anim('launched', { hold: true });
      const wall = [R.e - 0.45, 0, clamp(local(c, face, 0, 0, 6)[2] - 1.6, R.n + 1.2, R.n + 2.6)];
      st.lit = { who: 'bigcop', h: 2.2, key: 0.9, rim: 1.6 };
      shot(g, local(mid, face, 1.6, 1.4, -1.2), [wall[0], 1.2, wall[2]], { fov: 50, aperture: 0.1 });
      await g.leap(big, wall, 0.4, { arc: 0.4, face: false });
      stop(); tr.pos = [tr.pos[0], 0, tr.pos[2]]; tr.mode = 'ground';
      g.sfx('wall_break'); g.fx('debris', { pos: [R.e, 1.2, wall[2]], normal: [-1, 0, 0], surface: 'plaster' }); g.fx('ground_crack', { pos: [R.e - 0.02, 1.3, wall[2]], normal: [-1, 0, 0], radius: 0.8, surface: 'plaster' }); g.fx('dust', { pos: [R.e - 0.3, 1, wall[2]], scale: 2 }); g.shake(0.6);
      big.alive = false; big.solid = false; big.mode = 'fixed'; big.data.ragdoll = false;
      await hold(g, 0.5);
      // Wall run along the north wall.
      st.bulb = 1.2; st.back = 1; st.wash = 1.2; st.lit = { who: 'trinity', h: 2.6, key: 0.9, rim: 1.8 };
      const w0 = [R.w + 2.2, 0, R.n + 0.5], w1 = [Math.min(R.e - 1.2, R.w + 6), 0, R.n + 0.5];
      C[1].place(inRoom(R, 0.45, 0.55)); C[2].place(inRoom(R, 0.7, 0.6)); C[3].place(inRoom(R, 0.25, 0.6)); C.slice(1).forEach(k => k.turn(tr, true));
      shot(g, [mid[0] + 0.5, 1.2, R.n + 4.2], [(w0[0] + w1[0]) / 2, 1.5, R.n], { fov: 55, aperture: 0.1 });
      await qte(g, { action: 'jump', label: 'Run the wall', slow: 0.35 });
      const cries = aside(g, 'fight.1');
      await g.leap(tr, w0, 0.3, { stay: true }); tr.yaw = Math.PI / 2;
      const wl = authored ? 0 : 0.9; tr.anim('wall_run_l', { dur: 0.8 }); g.sfx('whoosh');
      for (let i = 0; i < 3; i++) g.after(0.15 + i * 0.2, () => { const at = [lerp(w0[0], w1[0], i / 3), 1.6, R.n]; fire(g, C[1 + (i % 2)], at); g.fx('impact', { pos: at, normal: [0, 0, 1], surface: 'wood' }); });
      await g.leap(tr, [w1[0], wl, w1[2]], 0.75, { arc: authored ? 0 : 0.5, stay: true });
      tr.anim('backflip', { dur: 0.7 });
      await g.leap(tr, inRoom(R, 0.72, 0.3), 0.6, { arc: authored ? 0.3 : 0.6 }); tr.mode = 'ground'; tr.turn(C[1], true); g.sfx('land');
      C.slice(1).forEach((k, i) => { k.hold(null, 'handL'); const p = k.at(0.4, 0.05, 0.3); st.dropped.push([p[0], 0.05, p[2], yawTo(p, inRoom(R, 0.5, 0.3)) + i * 0.5]); }); st.torches = [];
      st.bulb = 1.5; st.house = 0.8; st.torch = 1; st.wash = 1; st.back = 1.2; st.lit = { who: 'trinity', h: 3, key: 0.6, rim: 1.5, follow: true }; g.grade({ exposure: 0.35 });
      follow(g, { blend: 0.4 });
      // The first fight in the game: hip fire finds the last officer even if the player never turns the camera.
      await g.fight({ kit: 'awakened', style: 'trinity', autoAim: true, damageTaken: A.fightDamageTaken, text: 'Take down the officers', failText: 'The officers overwhelmed Trinity.', barks: false, waves: [
        { foes: [{ type: 'cop_melee', actor: C[1], hp: A.officerHp }, { type: 'cop_melee', actor: C[2], hp: A.officerHp, delay: 1.5 }] },
        { text: 'Take a gun and finish it', foes: [{ type: 'cop', actor: C[3], hp: A.officerHp }], start: () => { g.arm(tr, 'pistol'); g.sfx('cock'); cries.swap('fight.2'); } },
      ] });
      g.slowmo(0.3, 0.8); await g.all(hold(g, 1.2), cries.cancel());
    } },

    { id: 'exit', title: 'Another way out', film: [201, 226], set: 'hotel', stage: NIGHT, async run(g) {
      const R = roomBox(g), B = bodies(g); openDoor(g, true);
      const st = dress(g, { dropped: B.map((b, i) => { const p = b.at(0.6, 0.05, 0.3); return [p[0], 0.05, p[2], [1.2, 2.4, 4.4, 0.6][i]]; }), bulb: 0.7, back: 1.2, house: 0.3, wash: 0.3, torch: 1.4, haze: 1.6 });
      g.music('tension', { level: 0.3 });
      const tr = hero(g, 'trinity', [...inRoom(R, 0.55, 0.45), -2], { kit: 'awakened', glasses: false }); tr.hold('pistol');
      await scene(g, async () => { shot(g, [R.e - 0.4, 2.9, R.n + 0.4], inRoom(R, 0.45, 0.5, 0.2), { fov: 58, dur: 3.5, to: { pos: [R.e - 0.8, 2.8, R.n + 0.8] }, aperture: 'wide' }); await hold(g, 0.8); await g.say('after.1'); });
      await explore(g, { at: 'desk', label: 'Check the hardline', text: 'Get back to the hardline' }, {
        badge: { at: B[0].pos, label: 'Search the officer', text: 'Orders countersigned an hour ago. Someone knew you would be here.' },
        window: { at: [R.e - 0.8, 0, R.c[2]], label: 'Listen at the boards', text: 'Sirens below. More cars than one squad needs.' },
      });
      g.sfx('phone_pickup'); g.toast('The line is dead.'); await hold(g, 1);
      tr.hold('cellphone'); tr.pose('phone_talk'); g.control('none');
      await scene(g, async () => {
        // The stencilled wall behind her for the whole call.
        const sx = (R.w + R.e) / 2 - 0.6; tr.place([sx - 1.3, 0, R.s - 1.9, Math.PI - 1.3]); st.wash = 1; B[0].show(false);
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
      await breathe(g, { n: 1.5, onStep: v => { g.grade({ desat: 0.5 * (1 - v) }); tr.emote(v < 0.6 ? 'fear' : 'focus', 0.6); } });
      g.grade({ desat: 0 }); g.music('chase', { level: 0.8 });
      await scene(g, async () => { await g.talk(['exit2.5', 'exit2.6'], { cam: false }); }, { keep: true });
      st.wash = 0.4; B[0].show(); tr.hold(null); tr.pose(null); g.control('walk'); tr.turn('door_in', true); follow(g, { yaw: tr.yaw });
      await g.reach('door_out', { text: 'Get out. Head for Wells and Lake.', r: 1.3 });
    } },
  ],
};
