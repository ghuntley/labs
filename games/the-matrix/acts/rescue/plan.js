// Chapter 21: Smith's interrogation, Neo's decision and the armoury.
import lines from './lines/plan.js';
import { lightFor, single, two, insert, place, converse, eyesOf, attend, sayCut, chapter, tallOr, TUNE, q, pause, scene, cut, cam, push, cover, seat, captive, lean, gripHead, face, headOf, reclined, ship, ride, beside, SHIPCAM, TANK, examine, LOADOUTS, EDGES, setLoadout, remember, forget, arm, local, easeOut, yawTo } from './common.js';
import { resist, strain } from './mech.js';
import { drawVitals, drawCard } from './hud.js';
import { AIR, OFFICE as O, N, S, E, W } from './layout.js';
import { BOUND, GRIP, OVER, INJECT } from './pairs.js';

const ROOMCAM = { dist: 2.4, shoulder: 0.45, height: 1.55 };
// Alone with the prisoner the room closes in: one hard key, little fill.
const LOW = { angle: 85, range: [70, 100], elevation: 30, key: 1, fill: 0.08, keep: 0.15, soft: 0.7, rim: 1.1 };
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
const overShip = (g, a, o = {}) => face(g, a, { d: 1.15, ang: 0.3, ...o });
const lying = (g, m, o = {}) => reclined(g, m, { side: -1, d: 1.1, ...o });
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
        push(g, local(c, c[3], 2.2, 2.0, 3.0), local(c, c[3], 0, 1, 0), { fov: 48, dur: 4, aperture: 0.3 });
        neo.walk(beside(g, 'chair1', -0.9, -0.9));
        await pause(g, 1.5);
      });
      neo.place(beside(g, 'chair1', -0.9, -0.9));
      const stopEx = examine(g, {
        bodies: { at: [-3.6, 0, -5.0], label: 'Look at the fallen crew', run: async () => { await g.say('bodies.1'); } },
      });
      await g.interact(tank, 'Ask Tank', { text: 'Find out what is happening to Morpheus', r: 2.6 });
      await scene(g, async () => {
        overShip(g, neo, { yaw: yawTo(neo.pos, tank.pos) }); neo.look(tank); tank.look(neo);
        await g.say('ship.1');
        overShip(g, tank, { yaw: yawTo(tank.pos, neo.pos), ang: -0.3 });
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
        await g.talk(['codes.1'], { kinds: ['close'] });
        trinity.pose('idle'); trinity.look(tank);
        await g.talk(['codes.2'], { kinds: ['ots'] });
        cam(g, [-1.6, 2.0, -3.9], [-3.8, 0.2, -6.4], { fov: 44 });
        await pause(g, 1.6);
      }, { keepCamera: true });
      neo.place(beside(g, 'chair1', -0.9, -0.9)); neo.turn(tank, true); ask(g, neo);
      await g.choose([{ line: 'plug.1' }], { prompt: 'There has to be a way.' });
      await scene(g, async () => {
        await g.talk(['plug.2', 'plug.3', 'plug.4'], { kinds: ['close'] });   // a medium on Tank would stand inside Neo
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
        push(g, local(ch, ch[3], 0.3, 1.6, 2.4), local(ch, ch[3], 0, 1.1, -0.5), { fov: 40, dur: 6 });
        c.tank.ik = { handR: c.morpheus.at(0.3, 0.75, -0.25) };
        await g.say('farewell.1');
        overShip(g, c.tank, { ang: -0.4, up: 0.1 });
        await g.say('farewell.2');
        c.trinity.emote('grief', 1); overShip(g, c.trinity, { d: 1.1 });
        await pause(g, 1.5);
      }, { keepCamera: true });
      c.tank.ik = {}; c.neo.place(beside(g, 'chair1', -0.9, -0.9));
      ask(g, c.neo, { ang: 0.3 });
      const said = await g.choose([{ text: 'Stay with him a moment longer', value: 1 }, { text: 'Step back and let Tank do it', value: 0 }], { prompt: 'Tank reaches for the plug.' });
      if (said) await scene(g, async () => { c.neo.place(beside(g, 'chair1', -1.6, -1.4)); lying(g, c.morpheus, { d: 1.5, dur: 3 }); g.sfx('monitor_beep'); await pause(g, 2.2); }, { keepCamera: true });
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
      push(g, at(0.9, 1.75, 2.3), at(0, 1.2, -0.5), { to: at(0.6, 1.65, 1.7), fov: 40, dur: 5, aperture: 0.35, keep: [m, tank, neo] });
      g.sfx('heartbeat'); g.slowmo(0.4);
      await pause(g, 1.4);
      push(g, at(1.3, 2.0, 1.5), at(-0.1, 1.05, -0.6), { fov: 44, dur: 4, k: 0.1, aperture: 0.4, keep: [m, tank, neo] });
      await g.qte({ action: 'interact', label: 'Stop him', window: 2.5 });
      g.slowmo(1); g.sfx('sting');
      tank.ik = {}; lean(tank, 0); tank.look(null);
      await scene(g, async () => {
        overShip(g, neo, { d: 1.1, k: 0.15 }); await g.say('stop.1');
        tank.turn(neo); trinity.turn(neo);
        await g.talk(['stop.3', 'oracle.1', 'oracle.2'], { kinds: ['close', 'close', 'ots'] });
        neo.look(null);
      });
      g.music('resolve', { level: 0.3 }); g.control('walk');
      await g.reach('e', { text: 'Go to the console', r: 1.6 });
      neo.place('e'); neo.turn('console', true);
      trinity.place([2.6, 0, -3.6]); trinity.turn(neo, true);
      tank.place([-1.2, 0, -4.4]); tank.turn(neo, true);
      await scene(g, async () => {
        push(g, [1.0, 1.9, -2.6], [1.2, 1.4, -6], { fov: 44, dur: 4 });
        await g.say('going.1');
        neo.turn(trinity);
        await g.talk(['going.2', 'going.3', 'going.4'], { kinds: ['close', 'ots', 'close'] });
      }, { keepCamera: true });
      neo.turn(trinity, true); ask(g, neo);
      await g.choose([{ line: 'notone.1' }], { prompt: 'Tell her what the Oracle said.' });
      await scene(g, async () => {
        await g.talk(['notone.2'], { kinds: ['close'] });
        trinity.look(null); trinity.emote('sad', 0.8); await pause(g, 1.2);
        await g.talk(['crazy.1'], { kinds: ['ots'] });
        neo.turn(tank, true);
        face(g, neo, { d: 1.3, k: 0.3, dur: 7 });
        await g.say('believe.1');
      }, { keepCamera: true });
      g.intensity(0.7);
      neo.turn(tank, true); ask(g, neo);
      remember(g, 'belief', await g.choose([{ line: 'believe_a.1', value: 'home' }, { line: 'believe_b.1', value: 'faith' }], { prompt: 'Why go back?', key: 'belief' }));
      await scene(g, async () => { overShip(g, trinity, { d: 1.1, k: 0.15 }); trinity.emote('awe', 0.6); await pause(g, 1.6); });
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
        push(g, [1.2, 1.8, 7.8], [1.8, 1.2, 3], { fov: 50, dur: 3, keep: [neo, trinity] });
        neo.walk(beside(g, 'chair0', -0.9, 0.4)); trinity.walk(beside(g, 'chair0', 1.0, 0.6));
        await pause(g, 2.2);
        neo.place(beside(g, 'chair0', -0.9, 0.3)); trinity.place(beside(g, 'chair0', 1.0, 0.3));
        neo.turn(trinity, true); trinity.turn(neo, true);
        await g.talk(['join.1', 'join.2'], { kinds: ['close', 'close'] });
      }, { keepCamera: true });
      neo.place(beside(g, 'chair0', -0.9, 0.3)); trinity.place(beside(g, 'chair0', 1.0, 0.3)); neo.turn(trinity, true); trinity.turn(neo, true);
      ask(g, neo);
      await g.choose([{ line: 'join_a.1' }, { text: 'Say nothing', value: 'silent' }], { prompt: 'Trinity is coming.' });
      await scene(g, async () => {
        await g.talk(['rank.1', 'rank.2'], { kinds: ['close', 'ecu'] });
        tank.walk('operator');
        await g.talk(['rank.3'], { kinds: ['medium'] });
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
        push(g, local(o, o[3], 0.8, 1.9, -2.6), local(o, o[3], 0, 1.5, 1), { fov: 44, dur: 4 });
        await g.say('guns.1');
      }, { keepCamera: true });
      await cut(g, 'construct', { variant: 'guns' });
      if (g.props.has('racks')) g.prop('racks').show(false);
      const neo = g.hero('neo:coat', [-0.9, 0, 0, E], { cam: { dist: 3, shoulder: 0.5 } });
      const trinity = g.spawn('trinity', 'trinity:coat', [0.9, 0, 0, W]);
      neo.hold('cellphone'); neo.pose('phone_talk'); g.control('none');
      face(g, neo, { d: 1.0, ang: 0.4 });
      await g.choose([{ line: 'guns.2' }], { prompt: 'What do you need?' });
      const racks = g.addProp('armoury', { kind: 'racks', model: 'rescue-kit', pos: [0, 0, TUNE.rackRushM], size: [6, 2.4, 200] });
      await scene(g, async () => {
        neo.hold(null); neo.pose('idle');
        cam(g, [0, 1.3, -6.5], [0, 1.2, 0], { fov: 46, aperture: 0.1, keep: [neo, trinity] });
        g.sfx('riser'); g.sfx('whoosh_cine'); g.intensity(1);
        const rush = racks.to({ pos: [0, 0, 0] }, q(g, TUNE.rackRushSec), easeOut);
        await pause(g, 1.0);
        face(g, neo, { d: 1.1, ang: 0.5, fov: 36 });
        await rush;
        g.sfx('boom_low'); g.shake(0.25);
        racks.set({ state: 1 });
      });
      racks.set({ pos: [0, 0, 0], state: 1 }); neo.hold(null); neo.pose('idle');
      // Keep the player inside the aisle.
      for (const s of [-1, 1]) g.addProp('aisle' + s, { kind: 'marker', hidden3d: true, pos: [s * 2.0, 0, 0], size: [0.6, 3, 40], solid: true });
      for (const s of [-1, 1]) g.addProp('end' + s, { kind: 'marker', hidden3d: true, pos: [0, 0, s * 14], size: [6, 3, 0.5], solid: true });
      g.control('walk'); g.cam.follow({ dist: 2.8, shoulder: 0.4, yaw: 0, snap: true });

      const keys = Object.keys(LOADOUTS), spots = [[-1.5, 0, 3], [1.5, 0, 5.5], [-1.5, 0, 8.5]];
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
        face(g, neo, { d: 2.6, ang: 0.3, dy: -0.4, fov: 40, lift: 0.05, noclip: true });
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
        neo.place([-0.7, 0, 2, E]); trinity.place([0.7, 0, 2, W]);
        await g.talk(['doubt.1'], { kinds: ['close'] });
      }, { keepCamera: true });
      neo.place([-0.7, 0, 2, E]); trinity.place([0.7, 0, 2, W]);
      ask(g, neo, { ang: 0.6 });
      await g.choose([{ line: 'doubt_a.1' }], { prompt: 'Answer her.' });
      await scene(g, async () => {
        g.sfx('cock');
        await g.talk(['kit_ready.1'], { kinds: ['medium'] });
        push(g, [0, 1.2, -5], [0, 1.2, 2], { to: [0, 1.6, -9], fov: 44, dur: 2.5, aperture: 0.1, keep: [neo, trinity] });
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
        face(g, tank, { d: 1.2, ang: 0.6, up: 0.1 }); tank.look(headOf(c.morpheus));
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
      const shots = [() => single(g, smith, 'cu', { over: m, side: 1, back: 0.8, edge: 0.95, x: 0.3, up: 0.1, lift, dur: 6, k: 0.06, light: { side: 'left', angle: 75 } }), () => single(g, m, 'cu', { over: smith, side: -1, back: 0.8, edge: 0.95, up: 0.08, lift, dur: 6, k: 0.06 }),
        // On his feet now, gripping Morpheus's head: past Morpheus's skull onto Smith, then back onto Morpheus.
        () => beside2([0.6, 1.44, -0.2], smith, GRIP.smith, 0.3, tall ? 0 : 0.35, { side: 'right', angle: 80 }),
        () => beside2([0.2, 1.45, 0.9], m, GRIP.morpheus, 0.32, tall ? 0 : -0.25, { side: 'right', angle: 80 })];
      shots[0]();
      g.bg(async () => {
        for (const id of ['hate.2', 'hate.3', 'hate.4', 'hate.5']) {
          if (id === 'hate.4') { gripHead(smith, m); g.prop('chair2').set({ pos: [0.45, 0, -1.5], yaw: -0.3 }); g.sfx('boom_low'); lightFor(g, { ...LOW, key: 0.85, fill: 0.06, grade: { ev: -0.4 } }); }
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
