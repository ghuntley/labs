// Chapter 21: Smith's interrogation, Neo's decision and the armoury.
import lines from './lines/plan.js';
import { lightFor, single, two, insert, place, converse, eyesOf, attend, sayCut, chapter, tallOr, TUNE, q, pause, scene, cut, cam, push, cover, seat, captive, lean, gripHead, face, headOf, ship, ride, beside, SHIPCAM, TANK, examine, LOADOUTS, EDGES, setLoadout, remember, forget, arm, local, yawTo } from './common.js';
import { resist, strain } from './mech.js';
import { drawVitals, drawCard } from './hud.js';
import { AIR, OFFICE as O, N, S, E, W } from './layout.js';
import { BOUND, GRIP, INJECT } from './pairs.js';
import { STANDS } from './armoury.js';

const ROOMCAM = { dist: 2.4, shoulder: 0.45, height: 1.55 };
// Alone with the prisoner the room closes in: one hard key, little fill.
const LOW = { angle: 78, range: [68, 92], elevation: 18, key: 1.5, fill: 0.1, keep: 0.15, soft: 0.8, rim: 1.2, color: '#f4ead8', fillColor: '#6a8a84', rimColor: '#a8d8d0' };
const mood = (g, v, d = 2) => g.prop('mood').to({ state: v }, q(g, d));

// Tight behind Morpheus's head toward the bay, the film's master shot: his skull dark against the window.
const master = (g, o = {}) => {
  const tall = tallOr(g, true, false), x = o.x ?? 0.1;
  push(g, o.pos || [x, tall ? 1.5 : 1.31, tall ? 2.0 : 0.95], o.look || [x * 0.5, 1.36, -7], { fov: o.fov || (tall ? 40 : 34), k: 0.1, dur: o.dur || 7, aperture: 0.35, focus: g.actors.get('smith') || undefined, fixed: true, light: { preset: 'back', wide: false } });
};
// Morpheus from the front, a little above his eyes.
const captiveCu = (g, m, o = {}) => single(g, m, o.kind || 'cu', { ang: 0.3, up: 0.08, ...o });
// Smith against the bright window.
const smithAt = (g, s, m, kind = 'ms', o = {}) => single(g, s, kind, { from: m, ang: 0.25, up: -0.15, ...o });
const cuffs = (g, m, o = {}) => { const c = m.at(...BOUND.mid); return insert(g, [c[0], c[1] - 0.03, c[2]], 0.27, 0.1, { fov: 22, el: 0.04, k: 0.1, dur: 3, aperture: 0.5, subject: m, light: { side: 'left', angle: 55, elevation: 35, key: 1.3 }, ...o }); };
const overShip = (g, a, o = {}) => single(g, a, o.kind || 'cu', { ang: 0.35, ...o });
// Close on someone lying in a jack chair, from the foot side.
const lying = (g, m, o = {}) => {
  const e = eyesOf(m), s = o.side ?? -1, d = o.d ?? 1;
  return place(g, local(e, m.yaw, s * 0.75 * d, 0.7 * d, 0.95 * d), m, { h: o.h ?? 0.36, y: 0.1, x: 0.15 * s, k: o.k ?? 0.08, dur: o.dur ?? 4, aperture: 0.7 });
};
// Conversation on the main deck: clean close-ups on long lenses, the odd shoulder in the foreground.
const deck = (g, ids, kinds, o = {}) => converse(g, ids, { kinds, axis: [1, 0, 0.4], each: { ang: 0.38 }, ...o });
// Low across the jack chair, the patient's head in the near corner and the speaker beyond.
const across = (g, a, m, o = {}) => {
  const e = eyesOf(m), t = eyesOf(a), dx = e[0] - t[0], dz = e[2] - t[2], l = Math.hypot(dx, dz) || 1;
  const plain = () => single(g, a, 'mcu', { from: m, dur: o.dur });
  if (tallOr(g, true, false)) return plain();
  for (const s of [o.side ?? 1, -(o.side ?? 1)]) for (const off of [0.3, 0.45, 0.6]) {
    const pos = [e[0] + dx / l * 1.5 - dz / l * off * s, e[1] + 0.05, e[2] + dz / l * 1.5 + dx / l * off * s];
    const clear = [...g.actors.values()].every(b => b === a || b === m || !b.visible || Math.hypot(b.pos[0] - pos[0], b.pos[2] - pos[2]) > 0.6);
    if (clear) return place(g, pos, a, { h: o.h ?? 0.85, x: -0.3 * s, y: 0.25, dur: o.dur ?? 6, k: 0.05, aperture: 0.6, lock: 0.5 });
  }
  return plain();
};
// A choice spoken on camera: frame the speaker above the menu.
const ask = (g, a, o = {}) => { g.control('none'); single(g, a, 'mcu', { ang: 0.35, lift: 0.16, k: 0.05, dur: 8, ...o }); };

function crewAround(g, o = {}) {
  const c = ship(g);
  c.tank = g.spawn('tank', TANK, beside(g, 'chair1', 0.85, -0.35));
  c.trinity = g.spawn('trinity', 'trinity:ship', beside(g, 'chair1', -0.95, 0.1), { base: 'arms_crossed' });
  c.neo = g.hero('neo:ship', o.neo || beside(g, 'chair1', -0.9, -0.9), { walkOnly: true, cam: SHIPCAM });
  return c;
}

export default chapter({
  id: 'plan', lines, sets: ['gov-office', 'neb-core', 'construct'],
  cast: ['smith', 'smith:noglasses', 'morpheus:captive', 'morpheus:ship', 'brown', 'jones', 'neo:ship', 'trinity:ship', TANK, 'neo:coat', 'trinity:coat'],
  clips: ['sit_bound', 'lie_chair', 'struggle', 'glasses_off', 'earpiece', 'phone_talk'],

  beats: [
    // ------------------------------------------------------------------ 1
    { id: 'arrival', title: 'Oblivious', film: [5488, 5517], set: 'gov-office', async run(g) {
      forget(g);
      const m = captive(g);
      const brown = seat(g, 'brown', 'brown', 'desk_seat', 'sit_type');
      const smith = g.hero('smith', [1.2, 0, -3.2, N], { walkOnly: true, cam: ROOMCAM });
      const heli = g.addProp('heli_far', { kind: 'heli', model: 'b212', pos: [10, 40, -40], yaw: 0.4, state: 1, size: [3, 4, 13], data: { rotor: 1, gun: 0 } });
      g.music('dread', { level: 0.3 });
      g.grade({ fade: 1 }, true); g.fadeIn(1.2);
      await scene(g, async () => {
        g.sfx('heli', { vol: 0.6 });
        heli.to({ pos: [4, AIR.tower.top + 6, 6] }, q(g, 5));
        // Worm's-eye up the tower as the helicopter comes in.
        await g.cam.shot({ pos: [14, AIR.street + 20, -26], look: [4, -20, -8], fov: 62, dur: q(g, 4.5), to: { pos: [14, AIR.street + 40, -24], look: [6, 40, -20] }, aperture: 0 });
        heli.show(false);
        push(g, [-1.2, 1.7, -6.6], [-30, -5, -300], { to: [0.6, 1.7, -6.6], look2: [-10, -5, -300], fov: 40, dur: 6, aperture: 0 });
        await g.say('city.1', { vo: true });
      });
      heli.show(false);
      g.banner('The Interrogation', 'You are Agent Smith');
      const seen = {};
      const spots = {
        towers: { at: 'window_l', label: 'Study the skyline' },
        crowd: { at: 'window_r', label: 'Watch the crowds below' },
      };
      while (Object.keys(spots).length) {
        const k = await g.interactAny(spots, { text: 'Admire the city from the window' });
        delete spots[k]; seen[k] = 1;
        smith.place(k === 'towers' ? 'window_l' : 'window_r');
        await scene(g, async () => {
          if (k === 'towers') push(g, [-1.8, 1.7, -6.9], [-150, 20, -330], { to: [-1.5, 1.7, -6.9], look2: [-60, 40, -500], fov: 34, dur: 5, aperture: 0 });
          else push(g, [1.8, 1.8, -7.1], [30, AIR.street, -60], { to: [1.6, 1.8, -7.1], look2: [10, AIR.street, -70], fov: 40, dur: 5, aperture: 0 });
          // The view, then his face filling the frame.
          let close = false;
          const ecu = () => { close = true; single(g, smith, 'ecu', { ang: k === 'towers' ? 0.12 : -0.2, x: k === 'towers' ? -0.12 : 0.15, noclip: true, k: 0.06, dur: 4, aperture: 0.8, light: { side: 'left', angle: 50, elevation: 20, key: 1.2 } }); };
          await sayCut(g, k === 'towers' ? 'look_towers.1' : 'look_crowd.1', 0.55, ecu);
          if (!close) ecu();
          await pause(g, 1.2);
        });
        if (Object.keys(spots).length && !g.auto) {
          // The second view is optional.
          const r = await g.choose([{ text: 'Keep looking', value: 1 }, { text: 'Turn to the prisoner', value: 0 }], { prompt: 'The city carries on below.' });
          if (!r) break;
        }
      }
      smith.turn(m); brown.look(m);
    } },

    // ------------------------------------------------------------------ 2
    { id: 'first-matrix', title: 'The First Matrix', film: [5517, 5611], set: 'gov-office', async run(g) {
      const m = captive(g);
      const brown = g.spawn('brown', 'brown', 'cart');
      const smith = g.hero('smith', [1.0, 0, -4.6, S], { walkOnly: true, cam: ROOMCAM });
      g.music('dread', { level: 0.4 });
      const tray = g.prop('tray').pos;
      await scene(g, async () => {
        // Straight down on the instruments, drifting along the tray.
        const tall = tallOr(g, true, false), tz = tray[2] + 0.14;
        if (tall) push(g, [tray[0] + 0.04, tray[1] + 0.9, tz + 0.1], [tray[0], tray[1], tz], { to: [tray[0] + 0.04, tray[1] + 0.85, tz - 0.1], look2: [tray[0], tray[1], tz - 0.2], fov: 26, dur: 2.6, aperture: 0.5, fixed: true });
        else push(g, [tray[0] + 0.2, tray[1] + 0.72, tz + 0.04], [tray[0] + 0.02, tray[1], tz + 0.04], { to: [tray[0] + 0.2, tray[1] + 0.7, tz - 0.1], look2: [tray[0] + 0.02, tray[1], tz - 0.1], fov: 26, dur: 2.6, aperture: 0.5, fixed: true });
        g.sfx('glass_clink', { pos: tray });
        await pause(g, 2.2);
        master(g, { x: 0.12 });
        smith.walk('front', { speed: 0.7 });
        await g.say('first.1');
      });
      smith.place('front');

      // Smith works the room. Each station presses a different point.
      const stops = {
        cuffs: { at: [0.9, 0, 1.3], label: 'Check his restraints' },
        inject: { at: [1.6, 0, -1.2], label: 'Signal for the injection' },
      };
      let n = 0;
      while (Object.keys(stops).length) {
        const k = await g.interactAny(stops, { text: 'Work on the prisoner', r: 1.6 });
        delete stops[k]; n++;
        await scene(g, async () => {
          if (k === 'cuffs') {
            cuffs(g, m);
            g.sfx('lock', { pos: m.pos }); m.anim('struggle', { dur: 1.2 });
            await pause(g, 1.6);
            // Smith is put back in front of the window for his answer.
            smith.place([0.5, 0, -3.4, S]); smith.turn(m, true); smith.look(m);
            smithAt(g, smith, m, 'ms', { ang: -0.12, x: -0.3, up: -0.2, dur: 6, noclip: true });
            await g.say('first.2');
            smith.place([-0.5, 0, -2.8, S]); smith.turn(m, true);
            m.look(smith); captiveCu(g, m, { from: smith, ang: 0.3, x: 0.05, dur: 3 }); m.emote('angry', 0.8);
            await g.say('inject.1'); m.look(null);
          } else {
            smith.place([1.3, 0, -2.8, 0.6]); smith.turn(m, true);
            brown.hold('syringe'); brown.walk([[-0.9, 0, 1.4], [0.9, 0, 0.9], [0.9, 0, 0.3, -2.2]]);
            smithAt(g, smith, m, 'mcu', { ang: 0.4, dur: 6 });
            await sayCut(g, 'first.3', 0.55, () => single(g, m, 'mcu', { over: smith, side: 1, dur: 4 }));
            brown.stop(); brown.hold(null); attend(brown, 'inject', m);
            // Macro on the needle going in.
            const mid = m.at(INJECT.neck[0] + 0.1, INJECT.neck[1] - 0.01, INJECT.neck[2] - 0.06);
            insert(g, mid, 0.2, yawTo(mid, m.at(0.45, 1.2, 1.0)), { fov: 20, el: 0.1, y: -0.15, k: 0.08, dur: 2, aperture: 0.5, subject: m, light: { key: 1.2, angle: 50 } });
            await pause(g, 1.3);
            attend(brown); brown.place('inject');
            captiveCu(g, m, { ang: -0.5, dur: 2, k: 0.12 });
            m.anim('spasm', { dur: 1.4 }); m.emote('pain', 1); g.sfx('heartbeat'); g.sfx('monitor_beep', { rate: 1.3 });
            g.prop('tray').set({ state: 1 });
            await pause(g, 1.4);
            brown.walk([[0.9, 0, 1.3], [-0.9, 0, 1.4], 'cart']);
            // Wide from the side as Smith crosses in front of the glass, then in on him.
            push(g, [3.3, 1.25, 0.9], [-0.2, 1.3, -2.6], { fov: 34, dur: 6, aperture: 0.3, keep: [smith, m] });
            smith.walk('side_l', { speed: 0.8 });
            await sayCut(g, 'first.4', 0.5, () => { smith.stop(); smith.turn(m, true); smithAt(g, smith, m, 'mcu', { ang: 0.45, dur: 5 }); });
          }
          smith.look(null);
        });
        g.intensity(0.4 + n * 0.15);
      }
      smith.stop();
      await g.interact('behind', 'Lean in over his shoulder', { text: 'Show him whose world this is', r: 1.5 });
      await scene(g, async () => {
        brown.place('cart'); attend(smith, 'over', m);
        // Both faces stacked in one long-lens frame.
        const pair = (o = {}) => two(g, m, smith, { yaw: N + 0.08, h: 0.5, fov: 20, y: 0.2, k: 0.12, dur: 6, lead: smith, tall: 'mcu', solo: { yaw: N + 0.3, ang: 0, noclip: true }, aperture: 0.9, ...o });
        pair();
        await cover(g, ['evo.1', ['evo.2', () => { m.look([0, 1.5, -7]); pair({ yaw: N - 0.12, h: 0.44 }); }]]);
        await pause(g, 0.4);
        attend(smith); smith.place('behind'); m.look(null);
        const jones = g.spawn('jones', 'jones', 'door_out');
        g.prop('door').to({ state: 1 }, 0.4); g.sfx('door_open', { pos: jones.pos });
        jones.walk('door_in');
        g.cam.shot({ dur: 0.35, to: { pos: [1.2, 1.6, 0.7], look: [3.9, 1.6, 1.2], fov: 26 } }); g.sfx('whoosh');
        smith.look(jones);
        await pause(g, 0.8);
        jones.place('door_in'); jones.look(smith);
        single(g, jones, 'mcu', { from: smith, ang: 0.3, dur: 3 });
        await g.say('problem.1');
      });
    } },

    // ------------------------------------------------------------------ 3
    { id: 'breaking-in', title: 'Breaking In', film: [5611, 5668], set: 'neb-core', async run(g) {
      const { morpheus: m, tank, trinity, neo } = crewAround(g, { neo: beside(g, 'chair1', -1.2, 2.2) });
      g.music('sorrow', { level: 0.4 });
      await scene(g, async () => {
        lying(g, m); g.sfx('monitor_beep'); await pause(g, 1.8);
        const c = g.anchor('chair1');
        // Side-on at chest height: the patient between the two who keep watch.
        push(g, local(c, c[3], 3.4, 1.3, 1.6), local(c, c[3], 0, 1.15, 0.1), { fov: 36, dur: 4, aperture: 0.4, keep: [m, tank, trinity] });
        neo.walk([beside(g, 'chair1', -1.7, 0.2), beside(g, 'chair1', -0.9, -0.9)]);
        await pause(g, 1.5);
      });
      neo.place(beside(g, 'chair1', -0.9, -0.9));
      const stopEx = examine(g, {
        bodies: { at: [-3.6, 0, -5.0], label: 'Look at the fallen crew', run: async () => { await g.say('bodies.1'); } },
      });
      await g.interact(tank, 'Ask Tank', { text: 'Find out what is happening to Morpheus', r: 2.6 });
      await scene(g, async () => {
        neo.place(beside(g, 'chair1', -1.0, 1.1)); neo.turn(tank, true);
        neo.look(tank); tank.look(neo); overShip(g, neo, { from: tank, kind: 'mcu', dur: 3 });
        await g.say('ship.1');
        across(g, tank, m, { dur: 6 });
        await g.say('ship.2');
        tank.anim('press'); g.sfx('beep');
        g.screen({ kind: 'vitals', paint: drawVitals });
        await g.say('ship.3');
        g.screen(null);
      });
      g.screen(null);
      // Neo may look around the deck before pressing on.
      const opts = { codes: { at: tank, label: 'Ask what they want', r: 2.6 }, vitals: { at: beside(g, 'chair1', 0.9, 0.9), label: 'Check his vitals', r: 1.5 } };
      for (;;) {
        const k = await g.interactAny(opts, { text: 'Learn what is at stake' });
        if (k === 'codes') break;
        delete opts.vitals; g.stats.secrets++; g.score(50);
        g.screen({ kind: 'vitals', paint: drawVitals, order: 0, title: 'VITALS // PULSE 142' }); g.sfx('monitor_beep', { rate: 1.4 });
        await g.say('vitals.1'); g.screen(null);
      }
      stopEx();
      await scene(g, async () => {
        neo.place(beside(g, 'chair1', -0.9, -0.9));
        await deck(g, ['codes.1'], ['mcu']);
        trinity.pose('idle'); trinity.look(tank);
        await deck(g, ['codes.2'], [{ kind: 'ots', size: 'cu' }]);
        cam(g, [-1.6, 2.0, -3.9], [-3.8, 0.2, -6.4], { fov: 44 });
        await pause(g, 1.6);
      }, { keepCamera: true });
      neo.place(beside(g, 'chair1', -0.9, -0.9)); neo.turn(tank, true); ask(g, neo);
      await g.choose([{ line: 'plug.1' }], { prompt: 'There has to be a way.' });
      await scene(g, async () => {
        await deck(g, ['plug.2', 'plug.3', 'plug.4'], ['cu', 'cu', 'mcu']);
      });
    } },

    // ------------------------------------------------------------------ 4
    { id: 'sentinels', title: 'Deploy the Sentinels', film: [5668, 5703], set: 'gov-office', async run(g) {
      const m = g.hero('morpheus:captive', 'chair', { control: 'none', mode: 'fixed', base: 'sit_bound' });
      m.mode = 'fixed'; m.pose('sit_bound'); m.effect('sweat', 1); m.emote('pain', 0.8);
      g.music('tension', { level: 0.5 });
      const smith = g.spawn('smith', 'smith', 'trio_c'), brown = g.spawn('brown', 'brown', 'trio_l'), jones = g.spawn('jones', 'jones', 'trio_r');
      brown.look(smith); jones.look(smith);
      // The first taste of holding out, before the long interrogations.
      let st = null;
      ride(g, () => { const k = st ? st.grip : 0; return { pos: [0.6 - k * 0.2, 1.2 + k * 0.12, -1.9 + k * 0.3], look: [0, 1.2, -0.25], fov: 26, roll: (1 - k) * 0.08 }; }, { aperture: 0.7, focus: m });
      g.sfx('heartbeat'); g.grade({ desat: 0.5, vignette: 0.6 }, true);
      await strain(g, { fill: true, presses: 9, drain: 0.12, label: 'Fight off the serum', verb: 'Resist', gripLabel: 'WILL', side: 0.75,
        onPull: s => { if (s.n % 3 === 1) { m.anim('struggle', { dur: 0.8 }); g.sfx(s.n % 2 ? 'heartbeat' : 'lock', { pos: m.pos, vol: 0.6 }); } },
        update: s => { st = s; g.grade({ desat: 0.5 * (1 - s.grip), vignette: 0.6 * (1 - s.grip) }); } });
      g.grade({ desat: 0, vignette: 0 }); m.emote('focus', 0.8); g.score(100, 'will');
      // On a tall screen the three close ranks so the same symmetrical shot still fills the frame.
      const tri = () => {
        if (!tallOr(g, true, false)) {
          brown.place([1.45, 0, 1.45, E - 0.35]); jones.place([2.55, 0, 1.45, W + 0.35]);
          return place(g, [2.0, 1.66, -1.6], [2.0, 1.68, 1.6], { h: 0.72, y: 0.42, k: 0.05, dur: 12, aperture: 0.5, subject: smith, keep: [smith, brown, jones], light: { group: true, angle: 50, elevation: 45, key: 1.1, fill: 0.15 } });
        }
        brown.place([1.42, 0, 1.75, E - 0.7]); jones.place([2.58, 0, 1.75, W + 0.7]);
        return push(g, [2.0, 1.55, -1.5], [2.0, 1.4, 1.8], { fov: 34, k: 0.06, dur: 12, aperture: 0.4, keep: [smith, brown, jones] });
      };
      await scene(g, async () => {
        tri();
        await cover(g, ['agents.1', ['agents.2', () => single(g, brown, 'mcu', { ang: 0.75, dur: 6 })], ['agents.3', () => single(g, jones, 'mcu', { ang: -0.75, dur: 5 })]]);
      }, { keepCamera: true });
      // Hand the order to the player.
      smith.look(null); brown.place([0.9, 0, 1.2, E - 0.5]); ask(g, smith, { ang: 0.2 });
      await g.choose([{ line: 'agents.4' }], { prompt: 'Give the order.', quickPick: true });
      await scene(g, async () => {
        g.sfx('boom_low'); smith.look(jones); tri();
        smith.anim('earpiece'); g.sfx('click'); g.sfx('sentinel', { vol: 0.5 });
        await pause(g, 1.3);
      }, { keepCamera: true });

      await cut(g, 'neb-core');
      g.music('sorrow', { level: 0.6 });
      const c = crewAround(g, { neo: [5.6, 0, 4.2, -2.6] });
      c.trinity.pose('idle'); c.tank.pose('kneel'); c.tank.look(headOf(c.morpheus));
      await g.reach(beside(g, 'chair1', 1.5, 1.6), { text: 'Join Tank at Morpheus\'s side', r: 1.8 });
      await scene(g, async () => {
        c.neo.place(beside(g, 'chair1', -0.9, -0.9));
        const ch = g.anchor('chair1');
        place(g, local(ch, ch[3], -1.2, 1.45, 2.6), local(ch, ch[3], 0.3, 1.2, -0.4), { h: 1.1, dur: 6, aperture: 0.5, subject: c.tank, keep: [c.tank, c.morpheus] });
        c.tank.ik = { handR: c.morpheus.at(0.3, 0.75, -0.25) };
        await g.say('farewell.1');
        overShip(g, c.tank, { ang: -0.4, up: 0.1, dur: 5 });
        await g.say('farewell.2');
        c.trinity.emote('grief', 1); overShip(g, c.trinity, { dur: 3 });
        await pause(g, 1.5);
      }, { keepCamera: true });
      c.tank.ik = {}; c.neo.place(beside(g, 'chair1', -0.9, -0.9));
      ask(g, c.neo, { ang: 0.3 });
      const said = await g.choose([{ text: 'Stay with him a moment longer', value: 1 }, { text: 'Step back and let Tank do it', value: 0 }], { prompt: 'Tank reaches for the plug.' });
      if (said) await scene(g, async () => { c.neo.place(beside(g, 'chair1', -1.6, -1.4)); lying(g, c.morpheus, { d: 1.4, h: 0.6, dur: 3 }); g.sfx('monitor_beep'); await pause(g, 2.2); }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 5
    { id: 'choice', title: 'The Choice', film: [5703, 5806], set: 'neb-core', async run(g) {
      const { morpheus: m, tank, trinity, neo } = crewAround(g);
      g.music('sorrow', { level: 0.5 }); g.control('none');
      const h = headOf(m), ch = g.anchor('chair1'), at = (r, u, f) => local(ch, ch[3], r, u, f);
      // Tank stands at the head of the chair, hand on the jack.
      const plug = local(h, ch[3], 0, -0.12, -0.14);
      tank.place(beside(g, 'chair1', 0.6, -0.75)); tank.turn(plug, true);
      lean(tank, 0.6); tank.ik = { handR: plug }; tank.look(h);
      neo.place(beside(g, 'chair1', -1.0, -0.7)); trinity.place(beside(g, 'chair1', -1.05, 0.35));
      // From the foot of the chair: Morpheus in the foreground, the three of them around him.
      push(g, at(1.1, 1.5, 2.8), at(0, 1.2, -0.5), { to: at(0.8, 1.45, 2.2), fov: 32, dur: 5, aperture: 0.4, keep: [m, tank, neo] });
      g.sfx('heartbeat'); g.slowmo(0.4);
      await pause(g, 1.4);
      push(g, at(1.6, 1.7, 2.0), at(-0.1, 1.1, -0.6), { fov: 32, dur: 4, k: 0.1, aperture: 0.5, keep: [m, tank, neo] });
      await g.qte({ action: 'interact', label: 'Stop him', window: 2.5 });
      g.slowmo(1); g.sfx('sting');
      tank.ik = {}; lean(tank, 0); tank.look(null);
      await scene(g, async () => {
        overShip(g, neo, { from: tank, k: 0.15, dur: 2 }); await g.say('stop.1');
        tank.turn(neo); trinity.turn(neo);
        await deck(g, ['stop.3', 'oracle.1', 'oracle.2'], ['mcu', 'cu', 'cu']);
        neo.look(null);
      });
      g.music('resolve', { level: 0.3 }); g.control('walk');
      await g.reach('e', { text: 'Go to the console', r: 1.6 });
      neo.place('e'); neo.turn('console', true);
      // She stops him with the console's monitors behind her.
      trinity.place([3.0, 0, -3.4]); trinity.turn(neo, true);
      tank.place([-1.2, 0, -4.4]); tank.turn(neo, true);
      await scene(g, async () => {
        neo.place([2.45, 0, -2.25]); neo.turn(trinity, true); trinity.turn(neo, true);
        trinity.pose('idle'); trinity.look(neo); overShip(g, trinity, { from: neo, kind: 'mcu', ang: 0.5, dur: 3 });
        await g.say('going.1');
        neo.turn(trinity, true);
        await deck(g, ['going.2', 'going.3', 'going.4'], ['mcu', { kind: 'cu', ang: 0.5 }, 'cu'], { axis: [1, 0, 0] });
      }, { keepCamera: true });
      neo.turn(trinity, true); ask(g, neo);
      await g.choose([{ line: 'notone.1' }], { prompt: 'Tell her what the Oracle said.' });
      await scene(g, async () => {
        await deck(g, ['notone.2'], ['cu'], { axis: [1, 0, 0] });
        trinity.look(null); trinity.emote('sad', 0.8); await pause(g, 1.2);
        await deck(g, ['crazy.1'], [{ kind: 'ots', size: 'mcu' }]);
        neo.turn(tank, true);
        single(g, neo, 'mcu', { ang: 0.4, k: 0.3, dur: 7 });
        await g.say('believe.1');
      }, { keepCamera: true });
      g.intensity(0.7);
      neo.turn(tank, true); ask(g, neo);
      remember(g, 'belief', await g.choose([{ line: 'believe_a.1', value: 'home' }, { line: 'believe_b.1', value: 'faith' }], { prompt: 'Why go back?', key: 'belief' }));
      await scene(g, async () => { overShip(g, trinity, { k: 0.15, dur: 3 }); trinity.emote('awe', 0.6); await pause(g, 1.6); });
    } },

    // ------------------------------------------------------------------ 6
    { id: 'ranking', title: 'Ranking Officer', film: [5806, 5845], set: 'neb-core', async run(g) {
      ship(g);
      const neo = g.hero('neo:ship', 'e', { walkOnly: true, cam: SHIPCAM });
      const trinity = g.spawn('trinity', 'trinity:ship', [2.6, 0, -3.6, -2.4]);
      const tank = g.spawn('tank', TANK, 'd');
      g.music('resolve', { level: 0.5 });
      trinity.walk(beside(g, 'chair2', 0.9, 0.6), { speed: 1.2 });
      await g.reach('beside0', { text: 'Go to your chair', r: 1.8 });
      await scene(g, async () => {
        // Symmetrical wide: both walk to their chairs either side of the core.
        neo.place([3.0, 0, 6.2, -2.6]); trinity.place([-0.4, 0, 6.4, 2.8]);
        push(g, [1.2, 1.6, 7.8], [1.8, 1.2, 3], { fov: 44, dur: 3, keep: [neo, trinity] });
        neo.walk(beside(g, 'chair0', -0.9, 0.4)); trinity.walk(beside(g, 'chair0', 1.0, 0.6));
        await pause(g, 2.2);
        neo.place(beside(g, 'chair0', -0.9, 0.3)); trinity.place(beside(g, 'chair0', 1.0, 0.3));
        neo.turn(trinity, true); trinity.turn(neo, true);
        await deck(g, ['join.1', 'join.2'], ['mcu', 'mcu']);
      }, { keepCamera: true });
      neo.place(beside(g, 'chair0', -0.9, 0.3)); trinity.place(beside(g, 'chair0', 1.0, 0.3)); neo.turn(trinity, true); trinity.turn(neo, true);
      ask(g, neo);
      await g.choose([{ line: 'join_a.1' }, { text: 'Say nothing', value: 'silent' }], { prompt: 'Trinity is coming.' });
      await scene(g, async () => {
        await deck(g, ['rank.1', 'rank.2'], ['cu', { kind: 'cu', zoom: 0.85, k: 0.1 }]);
        tank.walk('operator');
        await deck(g, ['rank.3'], [{ kind: 'mcu', from: neo }], { look: false });
        for (const [a, c] of [[neo, 'chair0'], [trinity, 'chair2']]) { a.mode = 'fixed'; a.place(c); a.pose('lie_chair'); a.look(null); a.emote('sleep'); }
        const c = g.anchor('chair0');
        push(g, local(c, c[3], 0.8, 2.2, 1.6), local(c, c[3], 0, 0.8, -0.3), { fov: 42, dur: 2 });
        g.sfx('jack_in'); g.fx('jack_in', { actor: neo });
        await pause(g, 1.2);
      });
    } },

    // ------------------------------------------------------------------ 7
    { id: 'virus', title: 'A Virus', film: [5845, 5923], set: 'gov-office', stage: { variant: 'seated' }, async run(g) {
      const m = g.hero('morpheus:captive', 'chair', { control: 'none', mode: 'fixed', base: 'sit_bound' });
      m.mode = 'fixed'; m.pose('sit_bound'); m.effect('sweat', 1); m.emote('pain', 0.6);
      const chair = g.prop('chair2'), smith = g.spawn('smith', 'smith', [-1.6, 0, -3.6, 0.6]);
      g.music('dread', { level: 0.5 }); mood(g, 0.5, 0);
      await scene(g, async () => {
        // Low on the chair as Smith drags it in, his hand on its top rail.
        chair.set({ pos: [-0.9, 0, -3.2], yaw: 0.5 });
        smith.place([-1.15, 0, -3.7, 0.5]);
        ride(g, () => { const c = chair.pos; return { pos: [c[0] + 0.35, 0.85, c[2] + 1.7], look: [c[0], 0.8, c[2]], fov: 22 }; }, { aperture: 0.6 });
        g.sfx('skid', { vol: 0.3, rate: 1.4, pos: chair.pos });
        smith.walk([-0.25, 0, -1.85, 0.6], { speed: 0.85, direct: true });
        const hold = g.every(() => { smith.ik = { handR: local(chair.pos, chair.rot[1], 0.05, 1.0, -0.3) }; });
        await chair.to({ pos: [0, 0, -1.35], yaw: S }, q(g, 2.4));
        hold(); smith.ik = {};
        smith.mode = 'fixed'; smith.place('smith_chair'); smith.pose('sit');
        single(g, smith, 'mcu', { over: m, side: -1, dur: 2 });
        await pause(g, 0.8);
      }, { keepCamera: true });
      chair.set({ pos: [0, 0, -1.35], yaw: S }); smith.mode = 'fixed'; smith.place('smith_chair'); smith.pose('sit_talk');
      g.banner('Hold On', 'You are Morpheus. Keep the codes buried.');
      smith.look(m); m.look(smith);
      const lift = 0.12;
      const cover4 = {
        'virus.1': () => (tallOr(g, true, false) ? single(g, smith, 'mcu', { ang: -0.5, lift, dur: 6 }) : two(g, m, smith, { yaw: E - 0.3, h: 0.9, fov: 24, pad: 0.8, y: 0.4, k: 0.1, dur: 6, lead: smith })),
        'virus.2': () => single(g, smith, 'mcu', { ang: -0.28, x: -0.3, up: -0.08, lift, dur: 5, k: 0.1 }),
        'virus.4': () => single(g, smith, 'cu', { ang: 0.22, lift, dur: 3, k: 0.1 }),
        'virus.5': () => single(g, smith, 'mcu', { over: m, side: -1, lift, dur: 4 }),
      };
      cover4['virus.1']();
      let done = false;
      g.bg(async () => {
        for (const id of Object.keys(cover4)) {
          cover4[id]();
          if (id === 'virus.5') await sayCut(g, id, 0.5, () => single(g, smith, 'cu', { ang: -0.3, lift, dur: 6, k: 0.12 }), { gap: g.quick ? 0 : 0.5 });
          else if (id === 'virus.2') await sayCut(g, id, 0.55, () => single(g, m, 'cu', { ang: 0.4, lift, dur: 5 }), { gap: g.quick ? 0 : 0.5 });
          else await g.say(id, { gap: g.quick ? 0 : 0.5 });
        }
        done = true;
      });
      const r = await resist(g, { dur: 16, label: 'Shut out his voice', until: () => done, onSurge: () => { m.anim('struggle', { dur: 1 }); } });
      g.score(Math.round(r.low * 200), 'will');
      await scene(g, async () => { single(g, smith, 'cu', { ang: -0.2, k: 0.12, dur: 3 }); smith.emote('smirk', 0.8); await pause(g, 1.4); }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 8
    { id: 'guns', title: 'Lots of Guns', film: [5923, 5951], set: 'neb-core', async run(g) {
      ship(g, { jacked: true });
      g.spawn('tank', TANK, 'operator', { base: 'operate' });
      g.music('resolve', { level: 0.6 });
      await scene(g, async () => {
        const o = g.anchor('operator');
        push(g, local(o, o[3], 1.1, 1.75, -2.4), local(o, o[3], 0, 1.55, 0.6), { fov: 32, dur: 4, aperture: 0.5 });
        await g.say('guns.1');
      }, { keepCamera: true });
      await cut(g, 'construct', { variant: 'guns' });
      if (g.props.has('racks')) g.prop('racks').show(false);
      const neo = g.hero('neo:coat', [-0.9, 0, 0, E], { cam: { dist: 3, shoulder: 0.5 } });
      const trinity = g.spawn('trinity', 'trinity:coat', [0.9, 0, 0, W]);
      neo.glasses = trinity.glasses = false;
      neo.hold('cellphone'); neo.pose('phone_talk'); g.control('none');
      single(g, neo, 'mcu', { ang: 0.4, lift: 0.16, dur: 6 });
      await g.choose([{ text: g.lineDef('guns.2').text, value: 1 }], { prompt: 'What do you need?' });
      let racks = null;
      const arrive = (z, data) => (racks ||= g.addProp('armoury', { kind: 'racks', model: 'rescue-kit', pos: [0, 0, z], size: [6, 2.4, 200], data }));
      await scene(g, async () => {
        // Side-on in the white void. As he finishes, a thread of racking races in along the horizon behind them.
        neo.place([0, 0, 1.0, N]); trinity.place([0, 0, -1.0, S]);
        const tall = tallOr(g, true, false);
        if (tall) place(g, [7, 1.2, 0], [0, 1.0, 0], { fov: 40, k: 0.03, dur: 4, aperture: 0.1 });
        else place(g, [9, 1.15, 0], [0, 1.0, 0], { h: 2.6, k: 0.03, dur: 4, aperture: 0.1, keep: [neo, trinity] });
        const dur = g.quick ? 0.1 : g.lineDur(g.lineDef('guns.2'));
        const said = g.say('guns.2');
        await pause(g, Math.max(0.1, dur - 1.5));
        neo.hold(null); neo.pose('idle');
        // Far off for this shot only: the row is drawn back from the pair.
        const r = arrive(TUNE.rackRushM, { only: -1, front: true });
        const run = { x: -45, z: 110, v: 130, stop: false };
        const drive = g.every(dt => {
          if (run.stop) { run.v = Math.max(0, Math.sqrt(2 * run.a * Math.max(0, run.z))); run.z = Math.max(0, run.z - Math.max(run.v, 0.5) * dt); }
          else run.z -= run.v * dt;
          r.pos = [run.x, 0, run.z];
        });
        r.pos = [run.x, 0, run.z];
        g.sfx('riser'); g.sfx('whoosh_cine'); g.intensity(1);
        await said; await pause(g, 0.25);
        // Then close on Neo while the racks tear past behind him and slam to a stop.
        neo.place([-0.9, 0, 0, E - 0.35]); trinity.place([0.9, 0, -1.2, W]);
        const T2 = TUNE.rackRushSec - 0.6, D = 36;
        Object.assign(run, { x: 0, z: D, stop: true, a: 2 * D / (T2 * T2) }); r.pos = [0, 0, D]; r.set({ data: { only: -1, drop: -0.25 } });
        single(g, neo, 'mcu', { yaw: E, ang: 0.1, x: 0.05, y: 0.3, k: 0.06, dur: 3, aperture: 0.4, noclip: true });
        neo.look([1.5, 1.6, 1.6]);
        await pause(g, T2); drive(); r.set({ pos: [0, 0, 0] });
        g.sfx('boom_low'); g.shake(0.25);
        r.set({ state: 1 }); neo.look(null);
        await pause(g, 0.6);
      });
      arrive(0); racks.set({ pos: [0, 0, 0], state: 1, data: {} }); neo.hold(null); neo.pose('idle'); neo.look(null);
      neo.place([-0.6, 0, 0, S]); trinity.place([0.9, 0, -1.2, W]);
      // Keep the player inside the aisle.
      for (const s of [-1, 1]) g.addProp('aisle' + s, { kind: 'marker', hidden3d: true, pos: [s * 2.0, 0, 0], size: [0.6, 3, 40], solid: true });
      for (const s of [-1, 1]) g.addProp('end' + s, { kind: 'marker', hidden3d: true, pos: [0, 0, s * 14], size: [6, 3, 0.5], solid: true });
      g.control('walk'); g.cam.follow({ dist: 2.8, shoulder: 0.4, yaw: 0, snap: true });

      const keys = Object.keys(LOADOUTS), spots = STANDS.map(([x, z]) => [x, 0, z]);
      const map = {};
      keys.forEach((k, i) => {
        const p = spots[i];
        g.addProp('pick_' + k, { kind: 'display', model: 'rescue-kit', pos: [p[0] * 1.35, 0, p[2]], yaw: p[0] < 0 ? E : W, size: [1.3, 2, 0.5], data: { weapon: k } });
        map[k] = { at: [p[0] * 0.7, 0, p[2]], label: LOADOUTS[k].label, r: 1.6 };
      });
      let pick = null;
      while (!pick) {
        const k = await g.interactAny(map, { text: 'Choose your weapon from the racks' });
        const L = LOADOUTS[k];
        const stand = g.prop('pick_' + k); stand.set({ state: 1 });
        arm(neo, L.weapon); g.sfx('cock'); neo.anim('draw');
        neo.turn(stand.pos, true); neo.yaw += Math.PI * 0.75;
        single(g, neo, 'mw', { ang: 0.3, lift: 0.1, noclip: true, fov: 40 });
        g.screen({ kind: 'loadout', paint: drawCard, title: L.label, sub: L.blurb });
        const ok = await g.choose([{ text: `Carry the ${L.label.toLowerCase()}`, value: 1 }, { text: 'Keep looking', value: 0 }], { prompt: 'Your primary weapon.' });
        g.screen(null);
        if (ok) pick = k; else { arm(neo, null); stand.set({ state: 0 }); }
        g.cam.follow({ dist: 2.8, shoulder: 0.4, yaw: 0, snap: true });
      }
      setLoadout(g, pick);
      await g.say('kit.1');
      const ek = Object.keys(EDGES);
      const edge = await g.choose(ek.map(k => ({ text: `${EDGES[k].label}: ${EDGES[k].blurb}`, value: k })), { prompt: 'One more edge. Choose what else to carry.' });
      setLoadout(g, pick, edge); g.sfx('reload');
      g.toast(`${LOADOUTS[pick].label} · ${EDGES[edge].label}`);

      await g.interact(trinity, 'Join Trinity', { text: 'Regroup with Trinity', r: 2.4 });
      await scene(g, async () => {
        // Each is framed square against a wall of guns.
        neo.place([-0.9, 0, -1.5, E]); trinity.place([0.9, 0, -1.5, W]);
        await converse(g, ['doubt.1'], { kinds: [{ kind: 'mcu', ang: 0.35, noclip: true, aperture: 0.4 }] });
      }, { keepCamera: true });
      neo.place([-0.9, 0, -1.5, E]); trinity.place([0.9, 0, -1.5, W]);
      ask(g, neo, { ang: -0.35, noclip: true });
      await g.choose([{ line: 'doubt_a.1' }], { prompt: 'Answer her.' });
      await scene(g, async () => {
        g.sfx('cock');
        await converse(g, ['kit_ready.1'], { kinds: [{ kind: 'ms', ang: 0.3, noclip: true }] });
        push(g, [0, 1.3, -7], [0, 1.2, -1.5], { to: [0, 1.6, -11], fov: 36, dur: 2.5, aperture: 0.1, keep: [neo, trinity] });
        await pause(g, 1.5);
        await g.fadeOut(q(g, 0.6), [1, 1, 1]);
      }, { keepCamera: true });
    } },

    // ------------------------------------------------------------------ 9
    { id: 'alone', title: 'I Hate This Place', film: [5951, 6064], set: 'gov-office', stage: { variant: 'seated' }, async run(g) {
      g.post.fadeColor = [0, 0, 0];
      let m = captive(g);
      let smith = g.spawn('smith', 'smith', [0.9, 0, -2.6, -0.3]);
      const brown = seat(g, 'brown', 'brown', 'desk_seat', 'sit_type'), jones = g.spawn('jones', 'jones', [1.2, 0, 0.75, -2.6]);
      g.prop('chair2').set({ pos: [2.2, 0, -1.6], yaw: -0.8 });
      g.music('dread', { level: 0.6 }); g.prop('mood').set({ state: 0.6 });
      await scene(g, async () => {
        // Over Brown's shoulder onto the twin laptops.
        const dk = O.desk, scr = [dk.x - 0.08, dk.h + 0.17, dk.z];
        insert(g, scr, 0.46, W + 0.62, { fov: 34, el: 0.3, k: 0.08, dur: 2.5, aperture: 0.5, x: 0.1 });
        g.sfx('monitor_beep'); await pause(g, 1.4);
        // Low behind the prisoner's crown, Jones's profile on the right, Smith against the window.
        smith.look(jones); jones.look(smith);
        if (tallOr(g, true, false)) master(g, { x: 0.2 });
        else push(g, [0.62, 1.5, 1.9], [0.75, 1.52, -5], { fov: 34, k: 0.08, dur: 5, aperture: 0.4, focus: smith, fixed: true, light: { with: jones, key: 0.9 } });
        await g.say('serum.1');
        brown.mode = 'ground'; brown.pose('idle'); brown.place('desk'); brown.turn(smith, true); brown.look(smith); smith.look(brown);
        single(g, brown, 'mcu', { from: smith, ang: -0.4, dur: 3 });
        await g.say('serum.2');
        smith.look(null); single(g, smith, 'cu', { ang: 0.35, dur: 4, k: 0.1 });
        await g.say('serum.3');
        jones.look(null); brown.look(null);
        push(g, [-1.5, 1.5, -3.6], [1.8, 1.4, 0.5], { fov: 32, k: 0.05, dur: 3, aperture: 0.3, keep: [smith] });
        g.prop('door').to({ state: 1 }, 0.5); g.sfx('door_open');
        brown.walk(['door_in', 'door_out', 'corr_mid'], { speed: 1.8 }); jones.walk(['door_in', 'door_out', 'corr_s'], { speed: 1.8 });
        await pause(g, 1.8);
      }, { keepCamera: true });
      await cut(g, 'neb-core');
      const c = ship(g, { jacked: true });
      const tank = g.spawn('tank', TANK, beside(g, 'chair1', 0.8, 0.1), { base: 'kneel' });
      await scene(g, async () => {
        tank.look(headOf(c.morpheus)); single(g, tank, 'mcu', { ang: 0.6, up: 0.1, dur: 4 });
        await g.say('hold.1');
      }, { keepCamera: true });
      await cut(g, 'gov-office', { variant: 'seated' });
      g.prop('chair2').set({ pos: [0.9, 0, -1.3], yaw: -0.6 });
      g.prop('mood').set({ state: 1 });
      m = g.hero('morpheus:captive', 'chair', { control: 'none', mode: 'fixed', base: 'sit_bound' });
      m.mode = 'fixed'; m.pose('sit_bound'); m.effect('sweat', 1); m.emote('pain', 0.7);
      smith = g.spawn('smith', 'smith', [0.2, 0, -1.0, S]);
      await scene(g, async () => {
        single(g, smith, 'mcu', { ang: 0.3, up: -0.1, dur: 6 });
        await g.say('hate.1');
        smith.anim('glasses_off'); await pause(g, 0.6);
        smith.wear('noglasses'); smith.hold('glasses', 'handL');
        smith.anim('earpiece'); g.sfx('click'); await pause(g, 1.0);
        smith.hold(null, 'handL');
      }, { keepCamera: true });
      smith.wear('noglasses'); smith.hold(null, 'handL');
      smith.mode = 'fixed'; smith.place([0.1, 0, -0.95, S - 0.1]); smith.pose('sit_talk');
      g.prop('chair2').set({ pos: [0.1, 0, -0.95], yaw: S - 0.1 });
      g.intensity(0.9);
      let done = false, i = 0;
      const lift = 0.1, tall = tallOr(g, true, false);
      // A tight frame from beside the pair, on a longer lens set further back along the same line.
      const beside2 = (from, who, at, h, x, light) => { const d = [from[0] - at[0], from[1] - at[1], from[2] - at[2]], l = Math.hypot(...d), far = 1.5; return place(g, m.at(at[0] + d[0] / l * far, at[1] + d[1] / l * far, at[2] + d[2] / l * far), who, { h, x, y: 0.25 + lift, dur: 6, k: 0.08, aperture: 0.6, light }); };
      lightFor(g, LOW);
      const shots = [() => single(g, smith, 'cu', { over: m, side: 1, back: 0.8, edge: 0.95, x: 0.3, up: 0.1, lift, dur: 6, k: 0.06, light: { side: 'left', angle: 72 } }), () => single(g, m, 'cu', { over: smith, side: -1, back: 0.8, edge: 0.95, up: 0.08, lift, dur: 6, k: 0.06 }),
        // On his feet now, gripping Morpheus's head: past Morpheus's skull onto Smith, then back onto Morpheus.
        () => beside2([0.6, 1.44, -0.2], smith, GRIP.smith, 0.3, tall ? 0 : 0.35, { side: 'left', angle: 80, elevation: 15, shadow: 0.6 }),
        () => beside2([0.2, 1.45, 0.9], m, GRIP.morpheus, 0.32, tall ? 0 : -0.25, { side: 'short', angle: 75, elevation: 20 })];
      shots[0]();
      g.bg(async () => {
        for (const id of ['hate.2', 'hate.3', 'hate.4', 'hate.5']) {
          if (id === 'hate.4') { gripHead(smith, m); g.prop('chair2').set({ pos: [0.45, 0, -1.5], yaw: -0.3 }); g.sfx('boom_low'); lightFor(g, { ...LOW, key: 1.75, fill: 0.11, grade: { ev: -0.2 } }); }
          shots[i++ % 4]();
          await g.say(id, { gap: g.quick ? 0 : 0.4 });
        }
        done = true;
      });
      const r = await resist(g, { dur: 18, hard: 1.3, label: 'Guard the codes to Zion', until: () => done, onSurge: () => { if (!smith.data.pair) m.anim('struggle', { dur: 1 }); g.shake(0.3); } });
      remember(g, 'will', +r.low.toFixed(2)); g.score(Math.round(r.low * 300), 'will');
      g.banner('The codes held', r.low > 0.7 ? 'Unbroken' : 'Battered, but unbroken', 2.5);
      await pause(g, 2);
      await g.fadeOut(q(g, 0.8));
    } },
  ],
});
