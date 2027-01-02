import lines from './lines/jump.js';
import { ch, A, W, D, TUNE, WHITE, npc, hero, posed, stand, sit, shot, rshot, cut, talk, cover, reply, go, use, to, black, shake, face, intercut, watchers, deckCam, clamp, damp, lerp } from './lib.js';
import { act, keyName, say, balance, steady, AMBER, RED } from './play.js';

const NEO = 'neo:dojo', MOR = 'morpheus:coat';
const WATCHERS = ['tank', 'mouse', 'apoc', 'switch', 'trinity'];

export default {
  id: 'jump', lines, sets: ['tr-jump', 'neb-core', 'neb-quarters'], cast: [NEO, MOR, 'neo:ship', 'morpheus:ship', 'cypher:ship', ...WATCHERS.map(w => w + ':ship')],
  beats: [
    { id: 'roof', title: 'Let it all go', film: [3220, 3237], set: 'tr-jump', async run(g) {
      const neo = posed(g, NEO, [-1, 150, -5, 0.6], 'fall'), mor = sit(g, MOR, [0.8, 150, -4, -2.4], 'fall');
      g.music('wonder', { level: 0.7 }); black(g, WHITE); g.fadeIn(0.8); g.sfx('whoosh_cine');
      await cut(g, async () => {
        g.cam.drive(c => { c.pos = [0, neo.pos[1] + 6, -4.6]; c.look = [0, -120, -4]; c.fov = 65; });
        await g.tween(D(g, 3.5), u => { neo.pos[1] = mor.pos[1] = 150 * (1 - u); }, t => t * t);
        for (const a of [neo, mor]) { stand(a); a.anim('land_hard'); g.fx('land_dust', { pos: a.pos, scale: 1.5 }); }
        g.sfx('land_hard'); shake(g, 0.5);
        shot(g, [3, 0.4, -2], [0, 0.8, -4.5], 1.5, [3.2, 0.8, -1.8], 45); await W(g, 1.3);
        face(neo, mor);
        await talk(g, 'free.1', { kind: 'ots', with: 'neo' });
      }, { keepCamera: true });
      cover(g, neo, mor, 'close');
      await steady(g, { title: 'Let go of fear, doubt and disbelief', label: 'Focus', goal: 'Clarity', sec: 4, update: s => g.grade({ desat: (1 - s.p) * 0.5 }) });
      g.grade({ desat: 0 });
      await cut(g, () => talk(g, 'free.2', { kind: 'close', with: 'neo' }), { keepCamera: true });
    } },

    { id: 'leap', title: 'Morpheus leaps', film: [3237, 3268], set: 'tr-jump', async run(g) {
      let neo = hero(g, NEO, [-1, 0, -6, 0.2]), mor = npc(g, MOR, [0.8, 0, -4, 0]);
      g.music('wonder', { level: 0.8 });
      await cut(g, async () => {
        await mor.walk([0.5, 0, -1.2, 0]);
        shot(g, [-1.6, 1.8, -8], [0.5, 1.5, 0], 2, null, 45);
        mor.anim('jump_start'); await W(g, 0.5);
        g.sfx('takeoff'); g.fx('ground_crack', { pos: mor.pos }); g.fx('land_dust', { pos: mor.pos, scale: 2 }); shake(g, 0.4);
        mor.pose('fly'); mor.anim('leap', { dur: 2.6 });
        shot(g, [-2, 0.6, -5], mor, 0, null, 55, { track: mor, trackUp: 1 });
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
        shot(g, [0.5, 2.0, 0.6], [0, -120, 16], 3, [0.5, 2.2, 1.4], 60); await g.say('edge.1');
        shot(g, [0, 1.7, -1], mor.chest, 2, null, 12); await W(g, 1.2);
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
      await g.until(() => !g.line, 3);
      g.cam.drive((c, dt) => { c.pos = [neo.pos[0] + 0.8, neo.pos[1] + 2.0, neo.pos[2] - 4.5]; c.look = [neo.pos[0], neo.pos[1] + 1.4, neo.pos[2] + 6]; c.fov = 55 + neo.speed * 1.5; });
      // Run-up: build speed, then jump inside the window before the edge (with coyote time past it).
      const r = await act(g, { kind: 'runup', max: 30, touch: ['jump'], timeout: { q: 0.3 },
        state: { v: 0, air: -1, title: 'Run for the edge', sub: g => `Hold forward, then ${keyName(g, 'jump')} at the edge`, gauges: [{ label: 'Speed', v: 0 }, { label: 'Take-off', v: 0, lo: 0.8, hi: 1 }] },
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
      g.cam.drive(c => { c.pos = [neo.pos[0] + 2, neo.pos[1] + 7, neo.pos[2] - 3]; c.look = [neo.pos[0], neo.pos[1] - 10, neo.pos[2]]; c.fov = 70; });
      await act(g, { kind: 'fall', max: 12, touch: ['jump'], state: { vy: 0, title: 'Brace for impact', sub: 'Steer as you fall', gauges: [{ label: 'Altitude', v: 1, color: AMBER }] },
        update(s, dt, g, inp) {
          s.vy = Math.min(45, s.vy + TUNE.fallGravity * dt * (g.quick ? 5 : 1));
          neo.pos[1] -= s.vy * dt; neo.pos[0] = clamp(neo.pos[0] - inp.mx * 5 * dt, -8, 8); neo.pos[2] = clamp(neo.pos[2] + inp.my * 4 * dt, 6, 32);
          neo.roll = damp(neo.roll, inp.mx * 0.5, 5, dt); s.gauges[0].v = (neo.pos[1] + 120) / 125;
          if (neo.pos[1] < -60 && !s.cutc) { s.cutc = 1; g.cam.drive(c => { c.pos = [neo.pos[0] + 6, -118.5, neo.pos[2] + 8]; c.look = neo.chest; c.fov = 60; }); }
          if (neo.pos[1] <= -119) return 'hit';
        }, bot() {} });
      neo.roll = 0;
      await cut(g, async () => {
        const x = neo.pos[0], z = neo.pos[2];
        g.sfx('boom_low'); g.sfx('land_hard'); shake(g, 0.8); g.fx('shockwave', { pos: [x, -120, z], scale: 3 });
        ch(g, { dentAt: [x, z] }); neo.pose('lie_front'); neo.data.seat = 0;
        shot(g, [x + 9, -116, z + 9], [x, -121, z], 4, [x + 7, -117, z + 7], 55);
        // Damped spring: the street gives like rubber.
        await g.tween(D(g, 3), (e, u = e) => { const d = 5 * Math.exp(-u * 4) * Math.cos(u * 16) * Math.min(1, u * 12); ch(g, { dent: Math.max(-1, d) }); neo.pos[1] = -120 - d + (d < 0 ? -d * 1.5 : 0); }, t => t);
        ch(g, { dent: 0 }); neo.pos[1] = -120;
        g.music('none'); shot(g, [x + 1.2, -119.3, z + 1.6], [x, -119.8, z + 0.5], 2, [x + 1, -119.4, z + 1.3], 40);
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
        C.tank.pose(null); C.tank.place(A(g, 'head0')); C.tank.turn(neo, true);
        stand(C.morpheus, A(g, 'beside0')); C.morpheus.turn(neo, true);
      }, { keepCamera: true });
      rshot(g, neo, [1.4, 1.8, 1.4], [0, 1, -0.4], 0, null, 45);
      await g.interact(null, 'Open your eyes');
      neo.emote('pain'); g.sfx('jack_out'); C.tank.anim('pull_plug');
      await W(g, 0.8);
      await g.interact(null, 'Wipe your mouth');
      neo.effect('blood', 0.3);
      await cut(g, async () => { rshot(g, neo, [0.6, 1.6, 0.8], [0, 1.0, -0.5], 2, [0.5, 1.5, 0.6], 35); await W(g, 0.8); await talk(g, 'blood', { kinds: ['close', 'low'] }); }, { keepCamera: true });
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
      g.sfx('door_open'); await door.to({ state: 0 }, 0.8);
      await use(g, 'bedside', 'Set the tray down', 'Leave the tray by his bunk', { r: 1.6 });
      trin.hold(null); g.addProp('tray', { kind: 'tray', model: 'tr_tray', pos: [-0.45, 1.3, -1.78], size: [0.4, 0.05, 0.3] }); g.sfx('glass_clink', { vol: 0.4 });
      await cut(g, async () => {
        trin.place([-0.4, 0, -0.9, -Math.PI / 2]); trin.look(neo);
        await shot(g, [1.5, 1.4, 1.2], [-1, 0.9, -0.8], D(g, 4), [1.0, 1.3, 0.8], 45);
        trin.look(null);
      });
      await go(g, [0.6, 0, 3.2], 'Slip back out', 0.8);
      const cy = npc(g, 'cypher:ship', 'lurk', { base: 'arms_crossed' });
      await cut(g, async () => { g.sfx('door_close'); door.to({ state: 1 }, 0.6); trin.place([1.2, 0, 3.2]); face(trin, cy); await talk(g, ['hall.1', 'hall.2'], { kinds: ['medium', 'close'], with: 'trinity' }); }, { keepCamera: true });
      await reply(g, [['hall.3', [], 'ask'], ['mind.1', [], 'brush']], { keepCamera: true, kind: 'close', key: 'cypher' });
      await cut(g, async () => {
        await talk(g, ['hall.4', 'hall.5'], { kinds: ['close', 'ots'] });
        shot(g, [5, 1.6, 3.6], [0, 1.4, 3.2], 3, null, 45); trin.walk(A(g, 'hall_w')); await W(g, 2); await g.fadeOut(0.8);
      }, { keepCamera: true });
    } },
  ],
};
