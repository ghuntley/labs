// Chapter 24: the helicopter rescue.
import lines from './lines/helicopter.js';
import { chapter, narrow, TUNE, q, pause, heard, scene, cut, cam, push, captive, face, corpse, shoot, burst, arm, morph, ship, TANK, heliPoint, crew, clipOr, chatter, ride, slow, stop, fresh, recall, remember, loadout,
  lerp, mix3, local, damp, easeOut, add, sub, norm, madd } from './common.js';
import { track, strain } from './mech.js';
import { setHeli, hover, flyTo, rope, noRope, pilot, settle, minigun, sprint, drag, shatterAll, aimGun, gunPivot } from './flight.js';
import { AIR, OFFICE as O, B212, N, S, E, W } from './layout.js';
import { ROUTE, APPROACH } from './city.js';
import { HANG, HOLD } from './pairs.js';

const say = (g, id, o) => g.say(id, { wait: false, ...o });
const L = AIR.land, CX = (L.x0 + L.x1) / 2, LY = L.y;
const ROOFCAM = { dist: 3.6, shoulder: 0.5, height: 1.6 };
const wet = { fx: { wet: 1 } };

// The aircraft and its crew, hovering outside the bay.
function aircraft(g, o = {}) {
  const h = fresh(g, 'heli', { rotor: 1, gun: 1, ...(o.data || {}) }); h.show(true);
  const at = o.at || AIR.hover; setHeli(h, at, at[3]);
  noRope(g);
  const c = crew(g, h, o);
  if (c.neo) { aimGun(h, norm(sub([0, 1.3, 0], gunPivot(h)))); }
  return { h, ...c };
}
const agent = (g, id, at, o = {}) => { const a = g.spawn(id, id, at, { ...wet, ...o }); return a; };
const prisoner = g => { const m = captive(g); m.effect('wet', 1); return m; };
function wrecked(g) { shatterAll(g, undefined, true); g.prop('damage').set({ state: 1 }); g.prop('chair2').set({ pos: [2.6, 0, -4.6], rot: [1.4, 0.7, 0] }); g.prop('leads').show(false); g.prop('tray').show(false); }
const fallen = g => [['cop', [-2.2, 0, -4.6, 0.5]], ['soldier', [2.3, 0, -2.2, 2]], ['soldier', [-1.6, 0, 1.6, 4]]].forEach(([c, p], i) => corpse(g, 'dead' + i, c, p, { front: i % 2, seed: 30 + i, ...wet }));
// Cameras on the aircraft.
const onHeli = (g, h, pos, look, fov = 40, o = {}) => ride(g, () => ({ pos: heliPoint(h, pos), look: typeof look === 'function' ? look() : heliPoint(h, look), fov, roll: o.roll }), o);
const [PX, PY, PZ] = B212.pilot, [NX, NY, NZ] = B212.gunner, [GX, GY, GZ] = B212.gun;
const pilotCam = (g, h) => onHeli(g, h, [PX + 0.8, PY + 1.25, PZ + 0.62], [PX, PY + 1.17, PZ + 0.02], 36, { aperture: 0.5 });
const gunnerCam = (g, h) => onHeli(g, h, [NX - 1.5, NY + 1.22, NZ + 0.8], [NX, NY + 1.14, NZ], 22, { aperture: 0.5 });
const barrelCam = (g, h) => onHeli(g, h, [GX - 1.9, GY + 0.08, GZ + 0.45], [GX - 0.6, GY, GZ], 30, { aperture: 0.6 });

// Neo on the rope under the aircraft with Morpheus hanging from his hand, swinging as a pendulum.
function dangle(g, h, neo, m, len = 14, turn = Math.PI / 2) {
  neo.mode = m.mode = 'fixed'; neo.pose('hang'); m.pose('hang'); neo.aim = null; neo.look(null); m.look(null);
  neo.hands = { L: 'grip', R: 'grip' }; m.hands = { L: 'relaxed', R: 'grip' };
  neo.data.gestures = m.data.gestures = false;
  const pair = neo.data.pair = { kind: 'hang', with: m.id, t: 0 };
  const st = { len, p: add(heliPoint(h, B212.rope), [0, -len, 0]), v: [0, 0, 0], on: true };
  const place = () => {
    const a = heliPoint(h, B212.rope), yaw = h.rot[1] + turn, [r, u, f] = HANG.rope;
    neo.yaw = yaw; neo.pos = local(st.p, yaw, -r, -u, -f);
    m.pos = neo.at(...HANG.below); m.yaw = yaw + HANG.turn;
    rope(g, [a, st.p, neo.at(r, u - 0.12, f)], 0);
  };
  place();
  st.place = place;
  st.off = g.every(dt => {
    if (!st.on || dt <= 0) return;
    pair.t += dt;
    const a = heliPoint(h, B212.rope);
    st.v[1] -= 14 * dt; for (let i = 0; i < 3; i++) { st.v[i] *= Math.exp(-0.9 * dt); st.p[i] += st.v[i] * dt; }
    const d = sub(st.p, a), l = Math.hypot(...d);
    if (l > st.len) { const n = d.map(v => v / l), out = (st.v[0] * n[0] + st.v[1] * n[1] + st.v[2] * n[2]); st.p = madd(a, n, st.len); if (out > 0) st.v = madd(st.v, n, -out); }
    place();
  });
  st.snap = () => { st.p = add(heliPoint(h, B212.rope), [0, -st.len, 0]); st.v = [0, 0, 0]; place(); };
  st.drop = () => { st.on = false; st.off(); delete neo.data.pair; for (const a of [neo, m]) { a.hands = { L: null, R: null }; delete a.data.gestures; } };
  return st;
}
const unmount = a => { a.data.unmount?.(); a.data.unmount = null; a.pitch = a.roll = 0; a.aim = null; a.lookAt = null; delete a.data.seat; delete a.data.gestures; a.hands = { L: null, R: null }; };

// Neo braced at the edge with Trinity on the line below.
const EX = AIR.edgeX, at = (x, y, z) => [EX + x, LY + y, L.z0 + z];
function lifeline(g, neo, t) {
  const st = { depth: 11, swing: 0, ph: 0, out: 1.6, lean: 0 };
  t.mode = 'fixed'; t.pose('hang'); t.yaw = S;
  const hand = () => neo.at(0, 0.62, 0.32), lip = at(0, 0.4, -0.05);
  const upd = dt => {
    st.ph += dt;
    const sw = Math.sin(st.ph * 2.2) * st.swing;
    const top = at(sw * 1.2 + st.lean, -st.depth, -st.out - Math.abs(Math.cos(st.ph * 1.1)) * st.swing);
    t.pos = [top[0], top[1] - 2.0, top[2] - 0.28]; t.yaw = S + Math.sin(st.ph * 0.8) * 0.5 * st.swing;
    t.ik = { handR: top, handL: [top[0], top[1] - 0.15, top[2]] };
    rope(g, [hand(), lip, top], 0);
  };
  upd(0); st.off = g.every(upd); st.upd = upd;
  return st;
}
const spot = [CX + 0.6, LY, L.z0 + 3.2];
function part(...who) { for (const a of who) { delete a.data.pair; delete a.data.gestures; delete a.data.shift; a.hands = { L: null, R: null }; a.mode = 'ground'; a.emote('neutral'); } }
const braced = (g, neo) => { neo.pose(clipOr(g, 'sit_brace', 'sit_floor')); neo.data.seat = 0; };
const brace = (g, neo) => { neo.mode = 'fixed'; neo.place([EX, LY, L.z0 + 1.3, N]); braced(g, neo); };

export default chapter({
  id: 'helicopter', lines, sets: ['gov-air', 'neb-core'],
  cast: ['neo:black', 'trinity:assault', 'morpheus:captive', 'smith', 'brown', 'jones', 'soldier', 'cop', TANK, 'neo:ship', 'trinity:ship', 'morpheus:ship'],
  clips: ['minigun_fire', 'hang', 'sit_drive', 'agent_dodge', 'struggle', 'dive', 'roll', 'sit_floor'],
  fx: ['glass_shatter', 'muzzle_big', 'brass_rain', 'explosion', 'fireball', 'splash', 'debris'],

  beats: [
    // ------------------------------------------------------------------ 1
    { id: 'approach', title: 'Approach', film: [6467, 6473], set: 'gov-air', async run(g) {
      const a0 = APPROACH[0];
      const { h, trinity } = aircraft(g, { at: [...a0, E] });
      prisoner(g);
      const smith = agent(g, 'smith', [1.4, 0, -0.4, 1.2]), brown = agent(g, 'brown', [2.2, 0, 1.3, 2.4]), jones = agent(g, 'jones', [3.2, 0, 0.4, -1.6]);
      g.music('rescue', { level: 0.6 });
      g.grade({ fade: 1 }, true); g.fadeIn(0.8);
      await scene(g, async () => {
        g.ambience('sprinklers');
        push(g, [0.3, 1.6, -2.2], [2.4, 1.6, 0.6], { fov: 40, dur: 3 });
        smith.look(jones); jones.anim('nod'); brown.look(smith);
        await pause(g, 1.8);
        g.ambience('helicopter'); g.sfx('heli');
        flyTo(g, h, [...APPROACH[1], E], 4, { ease: t => t, pitch: 0.15 });
        ride(g, () => ({ pos: add(h.pos, [-13, 5, -9]), look: add(h.pos, [6 * (1 - narrow(g)), 1.5 * narrow(g), 2]), fov: 48 }), { aperture: 0, fixed: true });
        await pause(g, 1.5);
        pilotCam(g, h);
        await g.say('approach.1');
      }, { keepCamera: true });
      g.ambience('helicopter');
      setHeli(h, APPROACH[1], E, 0.15);
      g.possess(trinity, { control: 'none' }); trinity.mode = 'fixed';
      g.banner('Take the controls', 'You are Trinity', 2.5);
      chatter(g, [3, 'approach.2']);
      const r = await pilot(g, h, { pts: [...APPROACH.slice(1, 6), [-6, 5, -22]], label: 'Fly to the government tower', gates: 4, brake: true, speed: 30, corridor: 13 });
      if (r.hits === r.gates) g.score(300, 'perfect approach');
      ride(g, () => { const n = narrow(g); return { pos: [h.pos[0] * 0.6 - 9 * (1 - n * 0.7), h.pos[1] + 7 + n * 5, h.pos[2] - 15 - n * 4], look: [h.pos[0] * 0.5 - 1, h.pos[1] - 0.5, -10], fov: 55 }; }, { blend: 1, aperture: 0, fixed: true });
      await settle(g, h, [AIR.hover[0], AIR.hover[1] + 3, AIR.hover[2], AIR.hover[3]], { label: 'Line up with the corner office' });
      await scene(g, async () => {
        // The aircraft sinks into view over Morpheus's head.
        g.ambience('sprinklers');
        setHeli(h, [AIR.hover[0], 9, AIR.hover[2]], E);
        for (const a of [smith, brown, jones]) { a.look(null); a.turn([0, 0, -10]); }
        push(g, [0.2, 1.55, 1.6], [0, 1.7, -8], { fov: 48, dur: 4, k: 0.1, aperture: 0.1 });
        g.sfx('heli'); g.intensity(1);
        await flyTo(g, h, AIR.hover, 3, { ease: easeOut });
      }, { keepCamera: true });
      g.ambience('helicopter');   // the set stays loaded, so later beats inherit this
    } },

    // ------------------------------------------------------------------ 2
    { id: 'minigun', title: 'No', film: [6473, 6524], set: 'gov-air', async run(g) {
      const { h, neo } = aircraft(g); hover(g, h);
      const m = prisoner(g);
      g.prop('chair2').set({ pos: [-1.2, 0, -1.0], yaw: 2.4 });
      const spots = { w: [[-2.0, 0, -4.4], [-2.2, 0, -2.6], [-3.4, 0, -1.3]], e: [[2.2, 0, -4.6], [2.6, 0, -2.4], [2.8, 0, 0.2]], e2: [[1.9, 0, 1.6], [3.2, 0, 1.4], [2.4, 0, -0.6]] };
      const smith = arm(agent(g, 'smith', [...spots.e[0], N]), 'deagle'), brown = arm(agent(g, 'brown', [...spots.w[0], N]), 'deagle'), jones = arm(agent(g, 'jones', [...spots.e2[0], N]), 'deagle');
      g.music('rescue', { level: 0.8 });
      await scene(g, async () => {
        barrelCam(g, h);
        g.sfx('minigun_spin'); await g.tween(q(g, 1.2), u => { h.data.spin = u * 0.5; });
        face(g, smith, { d: 0.95, ang: 0.2, k: 0.15 });
        await g.say('no.1');
        gunnerCam(g, h);
        await pause(g, 0.6);
      }, { keepCamera: true });
      h.data.spin = 0; g.intensity(1);
      say(g, 'approach.3');
      const cop = (id, cast, sp, from) => { const a = arm(g.spawn(id, cast, from || [...sp[0], N], { ...wet }), cast === 'cop' ? 'pistol' : 'rifle'); if (from) a.run([...sp[0], N]); a.pose(cast === 'cop' ? 'pistol_aim' : 'rifle_aim'); return { a, hp: TUNE.soldierHp, spots: sp }; };
      for (const a of [smith, brown, jones]) a.pose('pistol_aim');
      const k = loadout(g);
      const r = await minigun(g, h, neo, {
        friend: m, warn: 'careful.1', reinforceAt: 1,
        waves: [
          () => [{ a: brown, agent: true, spots: spots.w }, { a: jones, agent: true, spots: spots.e2 }, { a: smith, agent: true, hp: TUNE.agentHp * 1.6, spots: spots.e }],
          () => { g.prop('door').set({ state: 1 }); g.toast('Reinforcements through the door'); return [cop('cop0', 'cop', [[1.9, 0, -5.2], [2.8, 0, -4.8]], 'door_in'), cop('sol0', 'soldier', spots.w, [3.9, 0, 1.6, W]), cop('sol1', 'soldier', spots.e2, 'door_out')]; },
          () => [cop('sol2', 'soldier', spots.e, 'door_in'), cop('sol3', 'soldier', [[-2.0, 0, -5.0], [-1.9, 0, -3.4]], [3.9, 0, 1.6, W]), cop('cop1', 'cop', spots.e2, 'door_out')],
        ],
        onKill: (t, s) => { if (t.a === jones) g.prop('chair2').to({ pos: [2.6, 0, -4.6], rot: [1.4, 0.7, 0] }, 0.4); },
      });
      g.score(Math.round(r.hull * 300 * (k.stunt < 1 ? 1.2 : 1)));
      shatterAll(g); g.prop('damage').set({ state: 1 });
      await scene(g, async () => {
        // Casings rain down the face of the tower.
        cam(g, [2.5, -13, -11.5], [0.5, 0, -14.5], { fov: 62, roll: 1.4, aperture: 0 });
        for (let i = 0; i < 6; i++) g.after(i * 0.25, () => g.fx('brass_rain', { pos: heliPoint(h, [-1.5, 0.5 - i, 0.3]), scale: 2.5 }));
        h.data.brass = 1;
        await pause(g, 2);
        h.data.brass = 0;
        barrelCam(g, h);
        g.fx('steam_puff', { pos: heliPoint(h, [GX - 1, GY, GZ]) });
        await g.tween(q(g, 1.2), u => { h.data.spin = 0.6 * (1 - u); });
        gunnerCam(g, h);
        await g.say('down.1');
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 3
    { id: 'breakout', title: 'Get Up', film: [6524, 6565], set: 'gov-air', async run(g) {
      const { h, neo } = aircraft(g); hover(g, h); wrecked(g); fallen(g);
      neo.data.onGun = false;
      const m = prisoner(g);
      g.music('tension', { level: 0.7 });
      let sol = g.spawn('sol', 'soldier', 'corr_s', { ...wet }), smith;
      await scene(g, async () => {
        push(g, [0.5, 1.6, -12], [0, 1.1, 0], { fov: 40, dur: 3, k: 0.15, aperture: 0.2 });
        await pause(g, 1.8);
        face(g, sol, { d: 1.6, ang: 0.2, dy: -0.15 });
        smith = await morph(g, sol, 'smith', 'smith', { spawn: { ...wet } });
        gunnerCam(g, h);
        await g.say('getup.1');
      }, { keepCamera: true });
      if (!smith) { sol.remove(); smith = agent(g, 'smith', 'corr_s'); }
      arm(smith, 'deagle');
      g.possess(m, { control: 'none' }); m.mode = 'fixed';
      const will = recall(g, 'will', 0.5);
      g.banner('Break free', will > 0.7 ? 'You are Morpheus. Your will held firm.' : 'You are Morpheus', 2.5);
      face(g, m, { d: 1.8, ang: 0.5, up: 0.3, dy: -0.3, fov: 38, k: 0.1, dur: 3 });
      m.look([0, 3, -0.8]); m.emote('focus', 1);
      await pause(g, 2.2);
      // Cuffs first.
      cam(g, [0.65, 0.72, 1.2], [0, 0.62, 0.3], { fov: 38, aperture: 0.3 });
      const presses = Math.round(TUNE.breakoutMash * (will > 0.7 ? 0.8 : 1));
      await strain(g, { fill: true, presses, drain: 0.12, label: 'Snap the cuffs', gripLabel: 'STRENGTH', onPull: s => { if (s.n % 3 === 1) { m.anim('struggle', { dur: 0.6 }); g.sfx('lock', { vol: 0.4, rate: 0.8 + s.grip * 0.5 }); } } });
      g.sfx('cable_snap', { rate: 1.4 }); g.fx('sparks', { pos: [0, 0.65, 0.3] }); g.shake(0.3);
      await scene(g, async () => {
        smith.place([6, 0, 9, N]); smith.walk([6, 0, 3, N], { speed: 1.6 });
        g.cam.handheld = 2;
        push(g, [6.4, 1.5, 3.5], [6, 1.5, 9], { fov: 40, dur: 2.5 });
        await pause(g, 1.8);
      }, { keepCamera: true });
      m.look(null); m.emote('rage', 1);
      face(g, m, { d: 1.6, ang: -0.35, up: -0.1, dy: -0.3, dur: 4 });
      g.music('rescue', { level: 1 });
      await strain(g, { fill: true, presses: presses + 2, drain: 0.15, label: 'Tear loose from the chair', gripLabel: 'STRENGTH', onPull: s => { if (s.n % 3 === 1) { m.anim('struggle', { dur: 0.6 }); g.shake(0.15); } } });
      await scene(g, async () => {
        m.stopAnim();
        face(g, m, { d: 1.15, ang: 0.1, up: -0.1, k: 0.12, dur: 1.5 });
        g.shake(0.5); g.fx('splash', { pos: [0, 1.2, 0], scale: 1.5 });
        await g.say('roar.1');
        onHeli(g, h, [NX + 0.75, NY + 1.3, NZ + 0.75], () => [0, 1.2, -0.5], 34);
        m.mode = 'ground'; m.pose('idle'); m.place([0, 0, -0.5, N]);
        g.prop('chair').to({ pos: [0.3, 0.1, 1.2], rot: [-1.4, N + 0.4, 0] }, q(g, 0.4));
        await m.anim('stand_up', { dur: q(g, 1.0) });
      }, { keepCamera: true });
      m.stopAnim(); m.mode = 'fixed'; m.pose('idle'); m.place([0, 0, -0.6, N]); m.emote('effort', 1);
      g.prop('chair').set({ pos: [0.3, 0.1, 1.2], rot: [-1.4, N + 0.4, 0] });
      smith.place([6, 0, 1.5, W]); smith.pose('pistol_aim');
      say(g, 'run.1');
      const holes = g.prop('holes');
      ride(g, () => ({ pos: [m.pos[0] * 0.5 + 0.6 * (1 - narrow(g) * 0.7), 1.5, m.pos[2] + 2.8], look: [m.pos[0] * 0.5, 1.3, m.pos[2] - 5], fov: 55 }), { fixed: true, focus: m });
      let n = 0;
      const shootThrough = (z, y = 1.3) => {
        const p = [O.x1 - 0.02, y, z];
        g.fx('impact', { pos: p, dir: [-1, 0, 0], normal: [-1, 0, 0], surface: 'plaster', scale: 1.4 }); g.fx('dust', { pos: p, normal: [-1, 0, 0], surface: 'plaster', color: '#4a5854', opacity: 0.2, scale: 0.5 });
        g.fx('tracer', { pos: p, to: [O.x0, y, z] }); g.fx('impact', { pos: [O.x0, y, z], normal: [1, 0, 0], surface: 'plaster' });
        g.sfx('deagle', { pos: p }); g.sfx('impact_concrete', { pos: p });
        holes.set({ state: Math.min(1, ++n / 12) });
      };
      await sprint(g, m, {
        z1: -5.6,
        onCue: () => { for (let i = 0; i < 2; i++) g.after(i * 0.15, () => shootThrough(m.pos[2] - 1.5 - i * 0.6, 1.2 + i * 0.4)); },
        onShot: (s, ok) => { shootThrough(m.pos[2] + (ok ? 0.5 : 0), 1.2); if (!ok) g.fx('blood', { pos: m.chest }); },
      });
    } },

    // ------------------------------------------------------------------ 4
    { id: 'catch', title: 'The Catch', film: [6565, 6589], set: 'gov-air', async run(g) {
      const { h, neo } = aircraft(g); const hv = hover(g, h); wrecked(g); fallen(g);
      g.prop('holes').set({ state: 1 }); g.prop('chair').set({ pos: [0.3, 0.1, 1.2], rot: [-1.4, N + 0.4, 0] });
      neo.data.onGun = false;
      const m = g.spawn('morpheus', 'morpheus:captive', [0, 0, -3.5, N], { ...wet, mode: 'fixed' });
      const smith = arm(agent(g, 'smith', 'door_in'), 'deagle'); smith.pose('pistol_aim');
      g.music('rescue', { level: 1 });
      const meet = [0, -3.2, -12.2];
      await scene(g, async () => {
        // Low on the water, then the hit.
        cam(g, [0.9, 0.25, -6.6], [0, 0.6, -4], { fov: 44 });
        m.speed = 5; m.moveDir = [0, 0, -1];
        g.bg(async () => { for (let i = 0; i < 4; i++) { g.fx('splash', { pos: [...m.pos] }); g.sfx('splash', { vol: 0.5 }); await g.wait(0.2); } });
        await g.tween(q(g, 0.8), u => { m.pos = [0, 0, lerp(-3.5, -5.8, u)]; }, t => t);
        shoot(g, smith, m.at(0.1, 0.6, 0)); g.fx('blood_mist', { pos: m.at(0.1, 0.6, 0) }); m.effect('blood', 0.4);
        m.speed = 0; m.anim('dive', { dur: 3, hold: true, root: false });
        cam(g, [-6, 0.6, -12.5], [0, 1.2, -9.5], { fov: 50, aperture: 0.2, focus: m });
        slow(g, 0.4, 1.5);
        await g.tween(q(g, 0.6), u => { m.pos = [0, Math.sin(u * 2) * 0.8, lerp(-5.8, -8.6, u)]; }, t => t);
        gunnerCam(g, h);
        await g.say('wont.1');
      }, { keepCamera: true });
      m.speed = 0; m.pos = [0, 0.7, -8.6]; m.effect('blood', 0.4);
      gunnerCam(g, h);
      await g.qte({ action: 'jump', label: 'Dive after him', slow: 0.25, window: 2 });
      unmount(neo); neo.yaw = S; neo.anim('dive', { dur: 4, hold: true, root: false });
      if (!m.act) m.anim('dive', { dur: 4, hold: true, root: false });
      g.sfx('whoosh_cine'); g.sfx('slow_in');
      const n0 = [...neo.pos], m0 = [...m.pos];
      // The film's rolled frame: the fall runs across the screen.
      let k = 0;
      const mid = () => [(neo.pos[0] + m.pos[0]) / 2, (neo.pos[1] + m.pos[1]) / 2 + 0.8, (neo.pos[2] + m.pos[2]) / 2];
      ride(g, () => { const c = mid(), gap = Math.hypot(neo.pos[1] - m.pos[1], neo.pos[2] - m.pos[2]), n = narrow(g), d = (4.5 + gap * 0.75) * (1 + n * 0.3); return { pos: [c[0] - d, c[1] + 0.8 + k, c[2] - 1], look: c, fov: 50, roll: (0.25 + k * 0.9) * (1 - n * 0.75) }; }, { aperture: 0.2, fixed: true, keep: [neo, m] });
      const place = (u, ox = 0, oy = 0) => {
        k = u; const e = 1 - (1 - u) * (1 - u);
        // the dive clip is already horizontal, so only a modest extra pitch
        m.pos = [0, lerp(m0[1], meet[1] - 0.4, u * u * 0.5 + u * 0.5), lerp(m0[2], meet[2] + 0.7, e)]; m.pitch = 0.15 + 0.45 * u;
        neo.pos = [ox * (1 - u * 0.7), lerp(n0[1] - 0.6, meet[1], u) + oy * (1 - u * 0.7), lerp(n0[2] + 1.2, meet[2] - 0.7, e)]; neo.pitch = 0.2 + 0.4 * u;
        rope(g, [heliPoint(h, B212.rope), add(neo.pos, [0, 0.9, 0])], 1.5 * (1 - u));
      };
      place(0);
      await track(g, { update: s => place(Math.min(0.92, s.prog), (s.x - s.tx) * 1.5, (s.y - s.ty) * 1.5) });
      await scene(g, async () => {
        const k0 = k; await g.tween(q(g, 0.3), u => place(lerp(k0, 1, u)));
        stop(g, TUNE.hitStopHeavyMs); g.sfx('punch'); g.shake(0.4); g.score(300, 'catch');
        neo.stopAnim(); m.stopAnim(); neo.pitch = m.pitch = 0;
        // Turned out from the tower, into the light.
        const d = dangle(g, h, neo, m, 9, Math.PI / 2 + 0.9);
        d.p = [0, meet[1] + 1.5, meet[2]]; d.v = [0, -6, 0]; d.place();
        m.emote('pain', 0.7);
        const on = (p, r = 0, u = 0, f = 0) => neo.at(p[0] + r, p[1] + u, p[2] + f);
        // The rope snaps taut with both of them on it.
        ride(g, () => ({ pos: on(HANG.clasp, 1.8, 0.2, 5.6), look: on(HANG.clasp, 0.05, -0.35), fov: 46, roll: 0.25 * (1 - narrow(g)) }), { aperture: 0.1, fixed: true });
        g.sfx('cable_snap', { rate: 0.6 });
        await pause(g, 1.0);
        // Neo straining above, his arm running down through the grip to Morpheus.
        ride(g, () => ({ pos: on(HANG.neo, -0.4, -0.4, 3.0), look: on(HANG.neo, -0.2, -0.55), fov: 42, roll: 0.15 }), { aperture: 0.3, fixed: true });
        await g.say('got.1');
        ride(g, () => ({ pos: on(HANG.morpheus, 0.8, 0.4, 1.4), look: on(HANG.morpheus, 0.08, 0.05), fov: 38, roll: 0.15 }), { aperture: 0.4, fixed: true });
        await pause(g, 1.2);
        pilotCam(g, h);
        await pause(g, 0.8);
        hv.off(); g.sfx('heli');
        ride(g, () => ({ pos: [-14, 2, -34 - (h.pos[2] + 17) * -0.5], look: add(h.pos, [0, -3.5, 0]), fov: 55 }), { aperture: 0 });
        g.tween(q(g, 3), u => { d.len = lerp(9, 14, u); });
        await flyTo(g, h, [14, -2, -48, 2.6], 3.2, { pitch: 0.25, roll: 0.3 });
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 5
    { id: 'descent', title: 'Going Down', film: [6589, 6645], set: 'gov-air', async run(g) {
      const start = [12, -2, -44, 2.65];
      const { h, neo, trinity } = aircraft(g, { at: start }); wrecked(g);
      unmount(neo);
      const m = g.spawn('morpheus', 'morpheus:captive', [0, 0, 0], { ...wet, mode: 'fixed' });
      const d = dangle(g, h, neo, m, 10);
      const smith = arm(agent(g, 'smith', [0.3, 0, -5.7, N + 0.3]), 'deagle'); smith.pose('pistol_aim'); smith.turn(h.pos, true);
      g.music('action_big', { level: 0.9 });
      let smoke = null;
      const wound = () => { h.data.damage = 1; smoke ||= g.emit('smoke', { pos: heliPoint(h, B212.tail), scale: 2, color: '#222222', prewarm: false }); };
      g.every(() => smoke?.set({ pos: heliPoint(h, B212.tail) }));
      await scene(g, async () => {
        flyTo(g, h, [20, -5, -60, 2.7], 4, { ease: t => t, pitch: 0.1 });
        ride(g, () => ({ pos: [-0.5, 1.9, -3.6], look: mix3(smith.eye, add(h.pos, [0, 1, 0]), 0.12), fov: 44 }), { aperture: 0.1, focus: smith });
        await burst(g, smith, add(h.pos, [0, 2, 0]), 3, 0.3, { spread: 1 });
        push(g, smith.at(-1.7, 1.55, 1.5), smith.at(0, 1.5, 0.3), { fov: 36, dur: 1.5, k: 0.06 });
        await burst(g, smith, add(h.pos, [0, 2, 0]), 2, 0.3);
        onHeli(g, h, [-4.5, 3.2, -3.5], [0, 2.4, -7.2], 45, { focus: 5.9 });
        await pause(g, 0.4);
        const tp = heliPoint(h, B212.tail);
        g.fx('sparks', { pos: tp, scale: 2 }); g.fx('explosion', { pos: tp, scale: 0.5, kind: 'air' }); g.sfx('explosion', { pos: tp, vol: 0.7 }); g.shake(0.5);
        wound();
        await pause(g, 0.9);
        pilotCam(g, h); trinity.emote('effort');
        await g.say('hit.1');
      }, { keepCamera: true });
      wound(); smith.remove();
      setHeli(h, [20, -5, -60], 2.7); d.snap();
      g.possess(trinity, { control: 'none' }); trinity.mode = 'fixed';
      let told = false, puff = 0;
      await pilot(g, h, {
        pts: [[20, -5, -60], ...ROUTE.slice(2)], speed: 330 / TUNE.descentSec * 1.1, drift: true, gates: 4, seed: 2, corridor: 12,
        label: 'Wrestle her down to the rooftop', progLabel: 'DESCENT', camBack: 24, camUp: 3, camSide: 8, camLook: -4,
        update: (s, dt) => {
          if (!told && s.prog > 0.55) { told = true; say(g, 'hit.2'); }
          if ((puff -= dt) <= 0) { puff = 0.5; g.fx('sparks', { pos: heliPoint(h, B212.tail) }); g.shake(0.12); }
        },
      });
      if (!told) say(g, 'hit.2');
      // Over the roof.
      const over = [CX, LY + 14.5, L.z1 - 7, N];
      await flyTo(g, h, over, 1.2);
      g.possess(neo, { control: 'none' }); neo.mode = 'fixed';
      ride(g, () => ({ pos: [CX - 5.5, LY + 0.8, L.z1 - 15], look: [neo.pos[0], Math.max(LY + 1, neo.pos[1] + 0.6), neo.pos[2]], fov: 55 }), { aperture: 0.2, focus: neo });
      say(g, 'drop.1');
      await g.qte({ action: 'jump', label: 'Let go', window: 2.2, slow: 0.4 });
      await scene(g, async () => {
        d.drop(); rope(g, [heliPoint(h, B212.rope), add(heliPoint(h, B212.rope), [0, -10, 2])], 0.5);
        const land = g.anchor('land'), land2 = g.anchor('land2');
        neo.pos[1] = Math.min(neo.pos[1], LY + 5); m.pos[1] = Math.min(m.pos[1], LY + 5);
        neo.pose('fall'); m.pose('fall');
        flyTo(g, h, [CX + 2, LY + 6, L.z0 - 12, N - 0.6], 3, { ease: t => t, roll: 0.3 });
        await g.all(g.leap(neo, land, q(g, 0.6), { ease: t => t * t }), g.leap(m, land2, q(g, 0.6), { ease: t => t * t }));
        g.sfx('land_hard'); g.shake(0.5); g.fx('land_dust', { pos: neo.pos }); g.fx('land_dust', { pos: m.pos });
        neo.pose('idle'); m.pose('idle');
        neo.anim('roll', { root: false }); m.anim('roll', { root: false });
        await g.all(g.leap(neo, add(land, [0, 0, -3]), q(g, 0.7)), g.leap(m, add(land2, [0, 0, -3]), q(g, 0.7)));
        await pause(g, 0.5);
        await heard(g);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 6
    { id: 'rope', title: 'Hold On', film: [6645, 6690], set: 'gov-air', async run(g) {
      const h0 = [...at(6, 3, -16), N - 0.8], I = AIR.impact;
      const { h, neo, trinity } = aircraft(g, { at: h0, data: { damage: 1 } });
      unmount(neo); neo.mode = 'ground'; neo.pose('idle'); neo.place([...at(3, 0, 20), N]);
      const m = g.spawn('morpheus', 'morpheus:captive', [CX + 4, LY, L.z1 - 8, N - 0.4], { base: 'kneel' });
      const hv = hover(g, h, h0, 6);
      const smoke = g.emit('smoke', { pos: heliPoint(h, B212.tail), scale: 2.5, color: '#222222' });
      let sag = 6;
      const line = g.every(() => { smoke.set({ pos: heliPoint(h, B212.tail) }); rope(g, [neo.at(0, neo.data.seat === 0 ? 0.62 : 1, 0.3), at(0, 0.4, 0), heliPoint(h, B212.rope)], sag); });
      g.music('action_big', { level: 0.8 });
      await scene(g, async () => {
        // High over Neo, the slack line coiled around him.
        push(g, neo.at(1.2, 4.2, 2.2), neo.at(0, 0.8, 0), { fov: 46, dur: 3, k: 0.15, aperture: 0.2 }); neo.emote('fear'); neo.look(neo.at(0, 5, 2));
        hv.base[1] = LY + 6;
        g.tween(q(g, 6), u => { hv.base[1] = LY + 6 - u * 8; });
        await g.say('rope.1');
        neo.look(null);
        ride(g, () => ({ pos: neo.at(1.0 - narrow(g) * 0.5, 1.9 + narrow(g) * 0.6, -2.4), look: mix3(neo.at(0, 1.6, 6), add(h.pos, [0, 1.5, 0]), 0.35 + narrow(g) * 0.4), fov: 46 }), { aperture: 0.1, fixed: true });
        await g.say('rope.2');
      }, { keepCamera: true });
      neo.look(null);
      hv.base = [...at(7, 0, -18), N - 0.8];
      // Over Morpheus's shoulder, then low behind Neo as the edge rushes up.
      let dp = 0;
      ride(g, () => { const n = narrow(g); return dp < 0.35
        ? { pos: [m.pos[0] + 1.4, LY + 2.6, m.pos[2] + 2.2], look: mix3(add(neo.pos, [0, 0.5, 0]), at(2, -3, -6), 0.5 - n * 0.35), fov: 52 }
        : { pos: add(neo.pos, [1.8 - n * 1.2, 2.2 + dp * 1.6, 3.6]), look: add(neo.pos, [-0.5 + n * 0.5, -1 - dp * 3, -6 + n * 2]), fov: 58 }; }, { aperture: 0.1, fixed: true, focus: neo });
      g.sfx('cable_snap', { rate: 0.5 }); g.shake(0.5);
      neo.mode = 'fixed'; braced(g, neo);
      const z0 = neo.pos[2], x0 = neo.pos[0]; let dustT = 0;
      g.sfx('skid');
      const r = await drag(g, { update: (s, dt) => {
        if (dp < 0.35 && s.prog >= 0.35) g.cam.cuts++;
        dp = s.prog; sag = 0; neo.pos = [lerp(x0, EX, s.prog), LY, lerp(z0, L.z0 + 1.3, s.prog)]; neo.yaw = N + 0.15 * (1 - s.prog);
        if ((dustT -= dt) <= 0) { dustT = 0.25; g.fx('dust', { pos: neo.at(0, 0, 0.6), scale: 0.4 }); }
      } });
      brace(g, neo); g.sfx('land_hard'); g.shake(0.5); stop(g, TUNE.hitStopLightMs);
      if (r.grip > 0.8) g.score(150, 'brace');

      // Trinity takes the line.
      line(); hv.off(); trinity.remove();
      const t = g.spawn('trinity', 'trinity:assault', h.pos, { mode: 'fixed', glasses: false, base: 'hang' });
      const ll = lifeline(g, neo, t); ll.depth = 7; ll.out = 9; ll.swing = 0.5;
      g.every(() => { if (h.visible) smoke.set({ pos: heliPoint(h, B212.tail) }); });
      flyTo(g, h, [I[0] - 6, I[1] + 6, I[2] + 16, N + 2], 6, { ease: t => t, roll: 0.4, spin: 5 });
      await scene(g, async () => {
        // Down past her along the corner of the building to the street.
        ride(g, () => ({ pos: add(t.pos, [3.2, 4.2, 1.2]), look: add(t.pos, [-1.2 * (1 - narrow(g)), -0.6, -1.0]), fov: 62, roll: 0.15 }), { aperture: 0, fixed: true });
        await g.tween(q(g, 1.8), u => { ll.out = lerp(9, 3, u); ll.depth = lerp(7, 11, u); });
      }, { keepCamera: true });
      ll.out = 3; ll.depth = 11;
      ll.swing = 1;
      // Along the face of the building, with the city falling away beyond her.
      let ht = 0;
      ride(g, () => { const n = narrow(g); return { pos: at(4.4 - ht * 0.7, (t.pos[1] - LY) * 0.78, -5.6), look: [t.pos[0] - 0.8 * (1 - n), t.pos[1] + 0.9 - n * 0.5, lerp(L.z0 - 3.2, t.pos[2], n)], fov: 50 }; }, { aperture: 0.05, fixed: true, focus: t });
      neo.emote('effort');
      await strain(g, { dur: TUNE.holdSec * 0.7, lean: true, label: 'Hold the rope', side: 0.8, fail: 'The rope tore out of your hands.',
        update: (s, dt) => { ht = s.prog * 1.5; ll.depth = 11 + (1 - s.grip) * 3; ll.lean = damp(ll.lean, s.pull * 1.2, 3, dt); } });
      ll.lean = 0;

      await scene(g, async () => {
        // Into the glass.
        setHeli(h, [I[0] - 6, I[1] + 5, I[2] + 24], N + 1.5, 0.2, 0.4);
        ride(g, () => ({ pos: [I[0] - 20, I[1] + 8, I[2] + 30], look: mix3(h.pos, I, 0.5), fov: 52 }), { aperture: 0 });
        await flyTo(g, h, [I[0], I[1] - 1.5, I[2] + 3, N + 3], 1.1, { ease: t => t, roll1: 0.5, pitch1: 0.3 });
        const fac = g.prop('facade');
        g.sfx('crash'); g.sfx('boom_low'); g.shake(0.6);
        push(g, [I[0] - 14, I[1] + 6, I[2] + 38], [I[0], I[1], I[2]], { fov: 56, dur: 4, to: [I[0] - 16, I[1] + 7, I[2] + 40], aperture: 0 });
        slow(g, 0.5, 1.5);
        h.data.rotor = 0;
        flyTo(g, h, [I[0], I[1] - 2, I[2] - 2, N + 3.4], 1.6, { roll1: 0.6 });
        await fac.to({ state: 0.5 }, q(g, 1.6), t => t);
        g.fx('explosion', { pos: [I[0], I[1], I[2] + 2], kind: 'crash', scale: 5, dur: TUNE.crashBurnSec, dir: [0, 0, 1], normal: [0, 0, 1] });
        g.sfx('explosion_big'); g.sfx('glass_break'); g.shake(TUNE.shakeBlast); g.flash(0.3);
        h.show(false); smoke.stop();
        g.emit('embers', { pos: [I[0], I[1], I[2] + 6], size: [24, 20, 10] });
        fac.to({ state: 1 }, q(g, 2));
        await pause(g, TUNE.crashHoldSec);
        // Trinity swings in front of the fire.
        ll.swing = 0;
        ride(g, () => { const c = add(t.pos, [0, 1.2, 0]), d = norm(sub(I, c)); return { pos: madd(c, d, -5.5), look: madd(c, d, 10), fov: 60 }; }, { aperture: 0 });
        ll.out = 6; ll.depth = 9; ll.upd(0);
        await g.tween(q(g, 1.6), u => { ll.out = lerp(6, 10, u); ll.depth = lerp(9, 7, u); }, easeOut);
        cam(g, at(4, -8.4, -4.5), at(0, -9.6, -0.8), { fov: 50, focus: 5.5 });
        await g.tween(q(g, 0.8), u => { ll.out = lerp(10, 0.6, u); ll.depth = lerp(7, 8.6, u); }, x => x * x);
        g.prop('crack').set({ state: 1 }); g.fx('impact', { pos: at(0, -9.4, 0), normal: [0, 0, -1], surface: 'glass', scale: 3 }); g.sfx('impact_glass'); g.shake(0.4);
        ll.out = 0.8;
        await pause(g, 0.8);
        face(g, neo, { yaw: N, d: 1.5, ang: -0.9, up: 0.25, noclip: true });
        await g.say('rope.3');
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 7
    { id: 'path', title: 'Walking the Path', film: [6690, 6746], set: 'neb-core', async run(g) {
      let c = ship(g, { jacked: true });
      let tank = g.spawn('tank', TANK, 'operator', { base: 'operate' });
      g.music('resolve', { level: 0.8 });
      await scene(g, async () => {
        tank.pose('idle'); tank.anim('come_on', { upper: true });
        face(g, tank, { d: 1.6, ang: 0.9, k: 0.4, dur: 2.5 });
        await g.say('knew.1');
      }, { keepCamera: true });

      await cut(g, 'gov-air', { variant: 'after' });
      g.prop('crack').set({ state: 1 }); noRope(g);
      const neo = g.hero('neo:black', 'edge', { control: 'none', walkOnly: true, glasses: false, cam: ROOFCAM });
      const t = g.spawn('trinity', 'trinity:assault', 'edge', { glasses: false, mode: 'fixed' });
      const m = g.spawn('morpheus', 'morpheus:captive', [CX - 2, LY, L.z0 + 9, N]);
      brace(g, neo);
      const ll = lifeline(g, neo, t); ll.depth = 8.6; ll.out = 0.9; ll.swing = 0.2;
      // Looking down over the kerb: Neo's line, Trinity, and the long drop beneath her.
      ride(g, () => { const k = 1 - ll.depth / 8.6; return { pos: at(3.2 - k * 1.2, lerp(-2.5, 1.8, k), -3.2), look: [t.pos[0] - 0.5 * (1 - narrow(g)), t.pos[1] + 0.6, L.z0 - 1.4], fov: 58, roll: 0.1 }; }, { aperture: 0.05, fixed: true, focus: t });
      await strain(g, { fill: true, presses: TUNE.haulPresses, drain: 0.08, label: 'Haul Trinity up', gripLabel: 'ROPE', side: 0.8, update: (s, dt) => { ll.depth = damp(ll.depth, lerp(8.6, 0.5, s.grip), 6, dt); } });
      await scene(g, async () => {
        ll.off(); noRope(g); t.ik = {};
        cam(g, at(4.5, 1.3, 5.5), at(0, 1, 1.5), { fov: 46 });
        neo.mode = 'ground'; neo.pose('idle'); delete neo.data.seat; neo.place([...at(0, 0, 2.2), N]);
        t.anim('climb_up', { root: false });
        await g.leap(t, at(0, 0, 1.2), q(g, 0.9), { arc: 0.5, face: false });
        t.mode = 'ground'; t.pose('idle');
        // A moment in each other's arms, then a step apart, face to face.
        t.stopAnim();
        for (const a of [neo, t]) { a.mode = 'fixed'; a.data.gestures = false; a.data.shift = false; a.hands = { L: 'relaxed', R: 'relaxed' }; a.emote('smile', 0.35); }
        // Turned so the light finds her face over his shoulder, with the skyline behind.
        neo.place([...spot, W + 1.4]); t.place([...neo.at(0, 0, HOLD.close), E + 1.4]);
        const hold = neo.data.pair = { kind: 'hold', with: t.id, t: 0, open: 0 };
        const breathe = g.every(dt => { hold.t += dt; });
        push(g, neo.at(-1.6, 1.65, -0.6), neo.at(0, 1.53, 0.12), { fov: 34, dur: 3, k: 0.08, aperture: 0.6, fixed: true });
        m.place([CX - 1.5, LY, L.z0 + 9.5, N]); m.walk('sage', { speed: 1.2 });
        await pause(g, 1.8);
        hold.open = 1; neo.place([...spot, W]); t.place([...neo.at(0, 0, HOLD.apart), E]);
        neo.emote('neutral'); t.emote('smile', 0.25);
        const mid = neo.at(0, 1.67, HOLD.apart / 2);
        if (narrow(g) > 0.4) push(g, neo.at(-0.7, 1.68, -0.8), neo.at(0.02, 1.62, HOLD.apart), { fov: 36, dur: 3, k: 0.06, aperture: 0.6, fixed: true });
        else push(g, neo.at(-1.5, 1.67, HOLD.apart / 2), mid, { fov: 27, dur: 3, k: 0.06, aperture: 0.6, fixed: true });
        await pause(g, 2);
        breathe();
        part(neo, t);
        neo.place([CX - 0.2, LY, L.z0 + 3.2]); t.place([CX + 1.0, LY, L.z0 + 3.4]); m.place('sage');
        neo.turn(m, true); t.turn(m, true); m.turn(t, true);
        // The three of them small against the skyline.
        if (narrow(g) > 0.4) { m.place([CX - 1.6, LY, L.z0 + 4.6]); m.turn(t, true); neo.turn(m, true); t.turn(m, true); push(g, [CX + 1.6, LY + 3.0, L.z0 + 11.5], [CX - 0.3, LY + 1.0, L.z0 + 3.8], { to: [CX + 1.3, LY + 2.7, L.z0 + 10.6], fov: 46, dur: 4, aperture: 0.05, keep: [m, neo, t] }); }
        else push(g, [CX + 4.2, LY + 2.6, L.z0 + 11.5], [CX - 0.6, LY + 0.9, L.z0 + 3.5], { to: [CX + 3.4, LY + 2.2, L.z0 + 10.2], fov: 50, dur: 4, aperture: 0.05, keep: [m, neo, t] });
        m.look(t); t.look(m); neo.look(m);
        await g.say('path.1');
      }, { keepCamera: true });
      ll.off(); noRope(g); t.ik = {}; neo.stopAnim(); t.stopAnim(); delete neo.data.seat; part(neo, t);
      neo.mode = t.mode = 'ground'; neo.pose('idle'); t.pose('idle');
      neo.place([CX - 0.2, LY, L.z0 + 3.2]); t.place([CX + 1.0, LY, L.z0 + 3.4]); m.place('sage');
      neo.turn(m, true); t.turn(m, true); m.turn(neo, true);
      const faith = recall(g, 'belief') === 'faith';
      g.control('none'); face(g, neo, { d: 1.6, ang: -0.4, dy: -0.12, fov: 36, lift: 0.07, k: 0.05, dur: 8 });
      const opts = [{ line: 'path_a.1', value: 'a' }, { line: 'path_b.1', value: 'b' }];
      remember(g, 'doubt', await g.choose(faith ? opts.reverse() : opts, { prompt: 'The Oracle said you were not the One.' }));
      await scene(g, async () => {
        await g.talk(['path2.1', 'path2.2'], { kinds: ['close', 'ots'] });
        m.hold('cellphone'); m.anim('phone_answer', { upper: true });
        await pause(g, 0.8);
      }, { keepCamera: true });

      await cut(g, 'neb-core');
      c = ship(g, { jacked: true }); c.morpheus.emote('neutral');
      tank = g.spawn('tank', TANK, 'operator', { base: 'operate' });
      const o = g.anchor('operator');
      await scene(g, async () => {
        face(g, tank, { d: 1.1, ang: 0.8 });
        await g.talk(['exit.1', 'exit.2', 'exit.3'], { cam: false });
        push(g, local(o, o[3], -1.6, 2.0, -2.8), local(o, o[3], 0, 1.5, 1), { fov: 46, dur: 6 });
        g.sfx('typing');
        await g.talk(['exit.4', 'exit.5'], { cam: false });
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 8
    { id: 'trace', title: 'The Trace', film: [6746, 6776], set: 'gov-air', stage: { variant: 'after' }, async run(g) {
      noRope(g); g.prop('crack').set({ state: 1 });
      const door = g.prop('plantdoor'), harness = g.prop('harness').show(true), dz = door.pos[2];
      g.music('dread', { level: 0.7 });
      const smith = g.hero('smith', [AIR.plant.x0 - 0.6, LY, dz, W], { walkOnly: true, cam: ROOFCAM });
      const jones = g.spawn('jones', 'jones', [AIR.plant.x0 - 0.6, LY, dz - 0.3, W], { visible: false });
      const brown = g.spawn('brown', 'brown', [AIR.plant.x0 - 0.6, LY, dz + 0.3, W], { visible: false });
      smith.show(false);
      await scene(g, async () => {
        push(g, [CX - 3, LY + 1.6, dz], [door.pos[0], LY + 1.4, dz], { fov: 40, dur: 2, k: 0.2 });
        await pause(g, 1.0);
        door.to({ state: 1 }, q(g, 0.5)); g.sfx('door_open', { pos: door.pos });
        await pause(g, 0.4);
        cam(g, [AIR.plant.x0 - 2, LY + 0.4, dz + 4.5], [CX, LY + 1.2, dz - 2], { fov: 50, focus: smith });
        smith.show(true); smith.walk([CX + 2, LY, dz + 0.5, W], { speed: 1.8 });
        await pause(g, 0.7);
        jones.show(true); jones.walk('ag2', { speed: 1.6 });
        await pause(g, 0.6);
        brown.show(true); brown.walk('ag3', { speed: 1.6 });
        await pause(g, 1.6);
      });
      door.set({ state: 1 });
      for (const a of [smith, jones, brown]) a.show(true);
      if (smith.distTo(door.pos) < 1.5) smith.place([CX + 2, LY, dz + 0.5, W]);
      jones.walk('ag2'); brown.walk('ag3');
      g.banner('Too late', 'You are Agent Smith', 2.2);
      await g.interact(harness.pos, 'Snatch up the harness', { text: 'Search the empty roof', r: 2.2 });
      await scene(g, async () => {
        smith.turn(harness.pos, true); smith.anim('pickup');
        cam(g, add(harness.pos, [-1.2, 0.5, 0.8]), add(harness.pos, [0, 0.2, 0]), { fov: 38, aperture: 0.6 });
        await pause(g, 0.6);
        harness.show(false); smith.hold('harness');
        face(g, smith, { d: 1.5, ang: 0.4, dy: -0.2 });
        await g.say('trace.1');
        smith.anim('throw'); await pause(g, 0.4);
        smith.hold(null); harness.set({ visible: true, pos: smith.at(0.3, 1.5, 0.4) }); g.sfx('whoosh');
        await g.leap(harness, [CX - 4, LY, dz + 5], q(g, 0.7), { arc: 1 });
        jones.place(smith.at(-1.3, 0, 0.8)); brown.place(smith.at(1.3, 0, 0.9));
        for (const a of [jones, brown]) { a.turn(smith, true); }
        smith.turn(jones, true);
        await g.talk(['trace.2', 'trace.3', 'trace.4'], { kinds: ['two', 'ots', 'close'] });
        g.sfx('boom_low');
      });
      harness.set({ visible: true, pos: [CX - 4, LY, dz + 5] }); smith.hold(null);
      await g.reach('ag_edge', { text: 'Look out over the city', r: 2 });
      await scene(g, async () => {
        smith.place('ag_edge');
        push(g, smith.at(0.7, 1.8, -2.2), smith.at(0, 1.5, 10), { fov: 44, dur: 2, aperture: 0.3, focus: smith });
        await pause(g, 1.2);
        face(g, smith, { d: 1.0, ang: 0.3, k: 0.2, dur: 4 });
        await g.say('trace.5');
        g.sfx('sting');
        await pause(g, 0.8);
        await g.fadeOut(q(g, 1));
      }, { keepCamera: true });
    } },
  ],
});
