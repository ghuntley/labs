import lines from './lines/jump.js';
import { ch, A, W, D, TUNE, WHITE, npc, hero, posed, stand, sit, shot, rshot, cut, talk, cover, reply, go, use, to, black, shake, face, intercut, watchers, deckCam, clamp, damp, lerp, eyeOf, aimAt, heard, hold, atJack, pullJack, single } from './lib.js';
import { act, keyName, moveName, steerName, steerAxis, say, balance, steady, AMBER, RED } from './play.js';

const NEO = 'neo:dojo', MOR = 'morpheus:coat';
const WATCHERS = ['tank', 'mouse', 'apoc', 'switch', 'trinity'];

export default {
  id: 'jump', lines, sets: ['tr-jump', 'neb-core', 'neb-quarters'], cast: [NEO, MOR, 'neo:ship', 'morpheus:ship', 'cypher:ship', ...WATCHERS.map(w => w + ':ship')],
  beats: [
    { id: 'roof', title: 'Let it all go', film: [3220, 3237], set: 'tr-jump', async run(g) {
      const neo = posed(g, NEO, [-1.2, 160, -5.6, 0.15], 'fall'), mor = sit(g, MOR, [1.2, 160, -5.2, -0.15], 'fall');
      g.music('wonder', { level: 0.7 }); black(g, WHITE); g.fadeIn(0.6); g.sfx('whoosh_cine');
      await cut(g, async () => {
        // Falling between them, looking straight down as the city rushes up.
        let u0 = 0;
        const drop = u => { u0 = u; const y = 130 * (1 - u); for (const a of [neo, mor]) { a.pos[1] = y; a.pitch = 1.35 * clamp(y / 12, 0, 1); } };
        drop(0);
        g.cam.drive(c => { const y = neo.pos[1]; c.pos = [0, y + lerp(2.4, 4.2, u0 * u0), -4.9]; c.look = [0, y - 20, -3.9]; c.fov = 72; c.roll = 0.25 * (1 - u0); c.aperture = 0; });
        // Upright screens stack the two fallers one above the other.
        hold(g, { pos: () => [1.0, neo.pos[1] + lerp(3.4, 5, u0 * u0), -4.6], look: () => [0, neo.pos[1] - 20, -4.6], fov: 60 });
        await g.tween(D(g, 3.2), drop, t => t * (0.6 + 0.4 * t));
        face(neo, mor); for (const a of [neo, mor]) { a.pitch = 0; stand(a); a.anim('land_hard'); g.fx('land_dust', { pos: a.pos, scale: 1.5 }); }
        g.cam.roll = 0;
        g.sfx('land_hard'); shake(g, 0.5);
        shot(g, [0.8, 0.5, -10], [0, 1.0, -5.4], 1.5, [0.7, 0.9, -9.5], 48, { tall: { keep: [neo, mor], swing: 0.9, pull: 2 } }); await W(g, 1.3);
        await talk(g, 'free.1', { kind: 'ots', with: 'neo' });
      }, { keepCamera: true });
      cover(g, neo, mor, 'close', { dur: 8 });
      await steady(g, { title: 'Let go of fear, doubt and disbelief', label: 'Focus', goal: 'Clarity', sec: 4, update: s => g.grade({ desat: (1 - s.p) * 0.3 }) });
      g.grade({ desat: 0 });
      await cut(g, () => talk(g, 'free.2', { kind: 'close', with: 'neo' }), { keepCamera: true });
    } },

    { id: 'leap', title: 'Morpheus leaps', film: [3237, 3268], set: 'tr-jump', async run(g) {
      let neo = hero(g, NEO, [-1, 0, -6, 0.2]), mor = npc(g, MOR, [0.8, 0, -4, 0]);
      g.music('wonder', { level: 0.8 });
      await cut(g, async () => {
        shot(g, [-2.2, 1.5, -9], [0.5, 1.6, 0], 3, [-2.0, 1.5, -8.4], 45);
        await mor.walk([0.5, 0, -1.2, 0]);
        mor.anim('jump_start'); await W(g, 0.5);
        g.sfx('takeoff'); g.fx('ground_crack', { pos: mor.pos }); g.fx('land_dust', { pos: mor.pos, scale: 2 }); shake(g, 0.4);
        mor.pose('fly'); mor.anim('leap', { dur: 2.6 });
        // Chase him out over the gap, then watch from the far side.
        g.cam.drive(c => { const p = mor.pos; c.pos = [p[0] + 5, p[1] - 0.5, p[2] - 3]; c.look = [p[0], p[1] + 1, p[2] + 1]; c.fov = 55; c.aperture = 0.2; });
        g.after(1.7, () => { if (g.cine && mor.pos[1] > 0.5) shot(g, [-4, 1.0, 46], mor, 0, null, 40, { track: mor, trackUp: 1 }); });
        g.slowmo(0.5, 1.2);
        await g.leap(mor, A(g, 'far'), D(g, 2.6), { arc: 12 });
        mor.pose(null); mor.anim('land_hero'); mor.turn(Math.PI, true);
        g.fx('land_dust', { pos: mor.pos, scale: 2 }); g.sfx('land_hard');
        shot(g, [2, 1.0, 41.5], mor.chest, 1.5, [1.8, 1.2, 42], 40); await W(g, 1.2);
        await talk(g, 'whoa.1', { kind: 'close' });
      });
      await use(g, 'edge', 'Look over the edge', 'Walk to the edge', { r: 2.5 });
      await cut(g, async () => {
        neo.place([0, 0, -0.8, 0]);
        shot(g, [0.6, 2.2, 3], [60, -120, 22], 3, { pos: [0.6, 2.0, 4], look: [70, -120, 22] }, 60, { roll: 0.1, aperture: 0 }); await g.say('edge.1');
        shot(g, [1.2, 1.6, 36], [0, 1.3, 44], 2, [1.0, 1.6, 38], 30); await W(g, 1.2);
        rshot(g, neo, [0.4, 0.6, 1.8], [0, 1.6, 0], 3, [0.3, 0.7, 1.5], 40); await g.say('edge.2');
      });
      await intercut(g, 'bet', { who: WATCHERS, back: () => { neo = hero(g, NEO, [0, 0, -3, Math.PI]); npc(g, MOR, 'far'); } });
    } },

    { id: 'jump', title: 'The first jump', film: [3268, 3292], set: 'tr-jump', async run(g) {
      const neo = hero(g, NEO, [0, 0, -4, Math.PI], { kit: 'runner' }); npc(g, MOR, 'far');
      g.music('training', { level: 0.6 });
      g.say('run.1', { wait: false });
      await go(g, 'runup', 'Back up for a running start', 2.5);
      g.control('none'); neo.place(A(g, 'runup')); neo.mode = 'fixed';
      await heard(g);
      g.cam.drive((c, dt) => { c.pos = [neo.pos[0] + 0.8, neo.pos[1] + 1.7, neo.pos[2] - 4.5]; c.look = [neo.pos[0], neo.pos[1] + 1.5, neo.pos[2] + 6]; c.fov = 55 + neo.speed * 1.2; c.aperture = 0.1; });
      hold(g, { pos: () => [neo.pos[0] + 0.3, neo.pos[1] + 1.9, neo.pos[2] - 4.5], look: () => [neo.pos[0], neo.pos[1] + 0.6, neo.pos[2] + 6] });
      // Run-up: build speed, then jump inside the window before the edge (with coyote time past it).
      const r = await act(g, { kind: 'runup', max: 30, touch: ['jump'], timeout: { q: 0.3 },
        state: { v: 0, air: -1, centre: true, title: 'Run for the edge', sub: g => `Push forward with ${moveName(g)}, then ${keyName(g, 'jump')} at the edge`, gauges: [{ label: 'Speed', v: 0 }, { label: 'Take-off', v: 0, lo: 0.8, hi: 1 }] },
        update(s, dt, g, inp) {
          const push = inp.my > 0.2 || inp.down.sprint || s.t > 4 || (g.input.device === 'touch' && s.t > 1);
          s.v = clamp(s.v + (push ? TUNE.runAccelMps2 : -3) * dt * (g.quick ? 4 : 1), 0, TUNE.runMaxMps);
          neo.speed = s.v; neo.moveDir = [0, 0, 1]; neo.pos[2] += s.v * dt;
          const left = -0.6 - neo.pos[2];
          s.gauges[0].v = s.v / TUNE.runMaxMps; s.gauges[1].v = 1 - left / (TUNE.jumpWindowM * 5);
          if (left < TUNE.jumpWindowM) s.title = 'Jump!';
          if (left <= 0 && s.air < 0) s.air = 0;
          if (s.air >= 0) s.air += dt;
          const pressed = inp.consume('jump') || inp.consume('attack') || inp.consume('interact');
          if (pressed) s.buf = s.t;
          const want = s.buf !== undefined && s.t - s.buf <= TUNE.jumpBufferSec;
          if (want && left < TUNE.jumpWindowM * 1.5) return { q: clamp((1 - Math.abs(left) / (TUNE.jumpWindowM * 1.5)) * 0.6 + s.v / TUNE.runMaxMps * 0.4, 0, 1) };
          if (want) { s.buf = undefined; say(s, 'Too early', RED); }
          if (s.air > TUNE.jumpCoyoteSec) return { q: 0.2 };
        },
        bot(s, inp) { inp.my = 1; if (neo.pos[2] > -1.2) inp.tap('jump'); } });
      neo.speed = 0; g.vars.jump = r.q; g.score(Math.round(r.q * 300), 'jump');
      g.toast(r.q > 0.8 ? 'A perfect take-off' : r.q > 0.5 ? 'A strong take-off' : 'A hesitant take-off');
      const reach = 8 + r.q * 12, z0 = neo.pos[2];
      g.sfx('jump'); neo.anim('leap', { dur: 1.5 });
      g.cam.drive(c => { c.pos = [neo.pos[0] + 1.5, neo.pos[1] - 0.5, neo.pos[2] + 5]; c.look = neo.chest; c.fov = 55; });
      await g.tween(D(g, 1.1), u => { neo.pos = [0, 5 * Math.sin(u * Math.PI / 2), lerp(z0, z0 + reach, u)]; }, t => 1 - (1 - t) ** 2);
      // Hang time: try to will yourself across.
      neo.stopAnim(); neo.pose('fall'); g.slowmo(TUNE.hangScale); g.sfx('slow_in');
      await balance(g, { title: 'Will yourself across', label: 'Hanging on', noiseLabel: 'Doubt', sec: 3, max: 6, real: true, drift: 1.4, missText: 'Doubt creeps in', update: (s, dt) => { neo.pos[2] += dt * 0.3; neo.pos[1] -= dt * 0.2 * s.p; g.grade({ desat: s.p * 0.5 }); } });
      g.slowmo(1); g.sfx('slow_out'); g.grade({ desat: 0 }); g.say('run.2', { wait: false }); g.music('action', { level: 0.8 });
      // The fall: steer in the air.
      const zf = neo.pos[2];
      g.cam.drive(c => { c.pos = [neo.pos[0] + 1.5, neo.pos[1] + 5, neo.pos[2] - 1.5]; c.look = [neo.pos[0] + 0.2, neo.pos[1] - 2, neo.pos[2] + 0.6]; c.fov = 70; });
      await act(g, { kind: 'fall', max: 12, touch: [], state: { vy: 0, title: 'Brace for impact', sub: g => `Steer with ${steerName(g)} as you fall`, gauges: [{ label: 'Altitude', v: 1, color: AMBER }] },
        update(s, dt, g, inp) {
          s.vy = Math.min(45, s.vy + TUNE.fallGravity * dt * (g.quick ? 5 : 1));
          const [ax, ay] = steerAxis(inp, s, dt);
          neo.pos[1] -= s.vy * dt; neo.pos[0] = clamp(neo.pos[0] - ax * 5 * dt, -8, 8); neo.pos[2] = clamp(neo.pos[2] + ay * 4 * dt, 6, 32); if (neo.pos[1] < -40) neo.pos[2] = damp(neo.pos[2], clamp(neo.pos[2], 15, 25), 2, dt);
          neo.roll = damp(neo.roll, ax * 0.5, 5, dt); s.gauges[0].v = (neo.pos[1] + 120) / 125;
          if (neo.pos[1] < -60 && !s.cutc) { s.cutc = 1; g.cam.drive(c => { c.pos = [neo.pos[0] + 6, -118.5, neo.pos[2] + 8]; c.look = neo.chest; c.fov = 60; }); }
          if (neo.pos[1] <= -119) return 'hit';
        }, bot() {} });
      neo.roll = 0;
      await cut(g, async () => {
        const x = neo.pos[0], z = clamp(neo.pos[2], 15, 25); neo.pos[2] = z; neo.yaw = Math.PI / 2;
        g.sfx('boom_low'); g.sfx('land_hard'); shake(g, 0.8); g.fx('shockwave', { pos: [x, -120, z], scale: 3 });
        ch(g, { dentAt: [x, z] }); neo.pose('lie_front'); neo.data.seat = 0;
        shot(g, [x - 5.2, -114.2, z + 3.4], [x, -121, z], 4, [x - 4.3, -115.2, z + 2.8], 52, { aperture: 0 });
        // Damped spring: the street gives like rubber, plunges, throws him up once and settles.
        await g.tween(D(g, 3.4), (e, u = e) => {
          const d = TUNE.dentDepthM * Math.exp(-u * 2.6) * Math.sin(u * 12.6) * (1 - u * u), s = Math.max(-0.5, d);
          ch(g, { dent: s }); neo.pos[1] = -120 - s + (d < 0 ? -d * 0.6 : s * 0.05);
        }, t => t);
        ch(g, { dent: 0 }); neo.pos[1] = -120;
        g.music('none'); const e = eyeOf(neo); shot(g, [e[0] - 1.3, -119.5, e[2] + 0.8], e, 2, [e[0] - 1.1, -119.55, e[2] + 0.65], 40); aimAt(g, neo);
        g.sfx('grunt'); await W(g, 1.5);
      }, { keepCamera: true });
    } },

    { id: 'aftermath', title: 'The mind makes it real', film: [3292, 3338], set: 'neb-core', async run(g) {
      const C = watchers(g, ['tank', 'mouse', 'switch', 'cypher', 'trinity'], [['morpheus:ship', 1]]);
      const neo = posed(g, 'neo:ship', 'chair0', 'lie_chair'); neo.emote('sleep');
      await cut(g, async () => {
        deckCam(g, 5);
        await talk(g, ['mean.1', 'mean.2', 'mean.3'], { kinds: ['close', 'medium', 'close'] });
        C.trinity.walk(A(g, 'a')); await W(g, 1);
        atJack(C.tank, neo);
        stand(C.morpheus, A(g, 'beside0')).emote('neutral'); C.morpheus.turn(neo, true);
      }, { keepCamera: true });
      rshot(g, neo, [1.4, 1.8, 1.4], [0, 1, -0.4], 0, null, 45, { tall: { keep: [neo], pull: 0 } });
      await g.interact(null, 'Open your eyes');
      neo.emote('pain'); await pullJack(g, C.tank);
      await W(g, 0.4);
      await g.interact(null, 'Wipe your mouth');
      neo.effect('blood', 0.3);
      await cut(g, async () => { stand(C.tank, A(g, 'head0')); C.tank.turn(neo, true); const close = () => single(g, neo, [0.75, 1.42, 0.8], 0.44, { dur: 4, eyes: 0.08, x: 0.15 }); close(); await W(g, 0.8); await talk(g, 'blood.1', { cam: false }); await talk(g, 'blood.2', { kind: 'mcu' }); }, { keepCamera: true });
      await reply(g, [['die.1', ['die.2']]], { keepCamera: true, kinds: ['close', 'low'] });
      await g.fadeOut(0.8);
    } },

    { id: 'dinner', title: 'Supper', film: [3338, 3392], set: 'neb-quarters', stage: { variant: 'night' }, async run(g) {
      const door = g.prop('door'); door.set({ state: 1 });
      const neo = sit(g, 'neo:ship', 'bed', 'lie'); neo.emote('sleep');
      const trin = hero(g, 'trinity:ship', [-5, 0, 3.2, Math.PI / 2], { walkOnly: true, cam: TUNE.tightCam });
      trin.hold('tray'); g.music('sorrow', { level: 0.35 });
      g.banner('Trinity', 'Later that night');
      await use(g, 'outside', 'Open the hatch', "Bring Neo his supper");
      // The corridor is too narrow for the follow camera to turn through the hatch, so step her inside.
      await cut(g, async () => {
        trin.place(A(g, 'outside')); g.sfx('door_open');
        shot(g, [-1.0, 1.5, -1.7], [0.8, 1.3, 2], 3, [-0.9, 1.5, -1.6], 50, { tall: false });
        await door.to({ state: 0 }, 0.8); await trin.walk([0.9, 0, 1.2, -2.6]);
      });
      g.cam.follow({ ...TUNE.tightCam, snap: true, yaw: -2.6 });
      await use(g, 'bedside', 'Set the tray down', 'Leave the tray by his bunk', { r: 1.3 });
      trin.hold(null); g.addProp('tray', { kind: 'tray', model: 'tr_tray', pos: [-0.45, 1.3, -1.78], size: [0.4, 0.05, 0.3] }); g.sfx('glass_clink', { vol: 0.4 });
      await cut(g, async () => {
        trin.place([-0.4, 0, -0.9, -Math.PI / 2]); trin.look(neo);
        await shot(g, [1.3, 1.4, 1.1], [-1, 0.9, -0.8], D(g, 4), [0.9, 1.3, 0.8], 45);
        trin.look(null);
      });
      await go(g, [0.8, 0, 1.5], 'Slip back out', 0.8);
      const cy = npc(g, 'cypher:ship', 'lurk', { base: 'arms_crossed' });
      await cut(g, async () => { g.sfx('door_close'); door.to({ state: 1 }, 0.6); trin.place([1.2, 0, 3.2]); face(trin, cy); await talk(g, ['hall.1', 'hall.2'], { kinds: ['mcu', 'close'], with: 'trinity' }); }, { keepCamera: true });
      await reply(g, [['hall.3', [], 'ask'], ['mind.1', [], 'brush']], { keepCamera: true, kind: 'close', key: 'cypher' });
      await cut(g, async () => {
        await talk(g, ['hall.4', 'hall.5'], { kinds: ['close', 'ots'] });
        shot(g, [5, 1.6, 3.6], [0, 1.4, 3.2], 3, null, 45, { tall: false }); trin.walk(A(g, 'hall_w')); await W(g, 2); await g.fadeOut(0.8);
      }, { keepCamera: true });
    } },
  ],
};
