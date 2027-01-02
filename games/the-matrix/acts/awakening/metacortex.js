import lines from './lines/metacortex.js';
import { clipOr, begin, hold, q, hero, scene, seat, stand, npc, shot, cover, reply, explore, cut, reveal, chatter, follow, drive, clamp, lerp, camSet, aside, hush, frame, cov, two, bend, unbend, still, local, onProp } from './lib.js';
import { sign, ledge, lookAround, swipe, tap, focus } from './play.js';
import { sneak } from './stealth.js';
import { CELLS, NEO_CELL, HIDE_CELL, HIDE2_CELL, LEDGE, wipe } from './sets/office.js';

const PI = Math.PI;
const OFFICE = { key: 0.35, rim: 0.6, color: '#e4f6f2', rimColor: '#90f0e0' };
const OUTSIDE = { interior: false, hdri: { id: 'overcast', mix: 0.3 }, sun: { dir: [0.5, 0.8, 0.3], intensity: 2.4 }, fog: { density: 0.0022, color: '#9fb8b4', height: -120, falloff: 0.008 }, key: 0.13, grade: { strength: 0.7, teal: 0.8 } };
function workers(g, n = 7) {
  const pick = [1, 4, 9, 12, 15, 18, 22, 6].filter(i => ![NEO_CELL, HIDE_CELL, HIDE2_CELL].includes(i)).slice(0, n);
  pick.forEach((i, k) => { const c = CELLS[i], d = c.open === 'n' ? 1 : -1; npc(g, 'w' + k, k % 2 ? 'civilianf:suit' : 'civilian:suit', [c.x, 0, c.z + d * 0.35, d > 0 ? 0 : PI], { base: 'sit_type', seed: 100 + k, solid: false, data: { lod: 2 } }); });
}
const agents = (g, at = ['lift', 'lift2', 'lift3', 'lift4', 'lift5']) => ['smith', 'brown', 'jones', 'cop', 'cop'].map((c, i) => npc(g, i > 2 ? 'cop' + (i - 2) : c, c, at[i], { seed: 90 + i, data: i > 2 ? { extra: 1 } : {} }));
const onPhone = a => { a.hold('cellphone', 'handL'); a.data.phone = true; return a; };
// Hunched over the desk with the phone at his ear.
const hunch = (a, k = 1) => bend(a, { add: { spine: [10 * k, 0, 0], chest: [8 * k, 0, 0], head: [-8 * k, 0, 0] } });
const loop = (g, every, fn) => { let t = 0; return g.every(dt => { t -= dt; if (t <= 0) { t = every; fn(); } }); };

export default {
  id: 'metacortex', lines, sets: ['awk-apartment', 'awk-office', 'awk-street'], cast: ['neo:office', 'neo:casual', 'rhineheart', 'courier', 'smith', 'brown', 'jones', 'cop', 'trinity', 'civilian:suit', 'civilianf:suit', 'civilian:vendor'],
  clips: ['crouch_idle', 'crouch_walk', 'strafe_l', 'sit_type', 'wake', 'ride', 'bound'],
  beats: [
    { id: 'late', title: 'A cog in the machine', film: [717, 776], set: 'awk-apartment', stage: { variant: 'morning' }, async run(g) {
      const st = begin(g, { alarm: 1, screen: '' }); g.music('none');
      let neo = seat(hero(g, 'neo:casual', 'bed', { control: 'none' }), 'bed', 'lie'); neo.emote('sleep');
      const ck = g.prop('clock').pos, ckCam = local(ck, g.prop('clock').rot[1], 0.12, 0.1, 0.42);
      shot(g, ckCam, [ck[0], ck[1] + 0.04, ck[2]], { fov: 30, dur: 4, to: { fov: 25 }, span: 0.3 });
      const buzz = loop(g, 0.5, () => g.sfx('beep', { rate: 1.3 }));
      await tap(g, '9:18. Kill the alarm', { sfx: 'impact_wood' }); buzz(); st.alarm = 0; g.shake(0.15);
      await scene(g, async () => {
        neo.emote('fear', 0.8); neo.anim('wake', { hold: true, speed: 1.4 });
        frame(g, neo, 'ms', { ang: 55, el: 12, h: 1.1, x: -0.15, y: 0.3, track: 6 });
        await g.say('alarm.1');
      }, { keep: true });
      await cut(g, 'awk-office'); const s2 = begin(g, { wash: 1, mood: OFFICE }); g.music('noir', { level: 0.25 });
      neo = hero(g, 'neo:office', 'start', { control: 'none' }); neo.data.fidget = false;
      const boss = npc(g, 'rhineheart', 'rhineheart', 'boss', { base: 'sit_talk' }), o = { pair: [neo, boss] };
      const ww = [1, 2].map(i => npc(g, 'ww' + i, 'civilian:vendor', 'washer' + i, { base: 'idle', mode: 'fixed', seed: 6 + i, solid: false }));
      const marks = ww.map(w => [...w.pos]);
      g.every(() => ww.forEach((w, i) => { const [x, y, z] = wipe(marks[i], g.time, i); w.ik = { handR: [x, y, z] }; }));
      // Rhineheart against the bright towers; Neo against the dark red wall, past the boss's shoulder.
      const map = { rhineheart: [cov('mcu', { ang: 10, h: 0.55, y: 0.3, el: 6 }), cov('cu', { ang: -8, h: 0.42, el: 4 })],
        neo: [(a, b, i, d) => frame(g, neo, 'ms', { over: boss, side: 1, h: 1.3, back: 0.7, wide: 0.42, lift: -0.05, y: 0.4, dur: d + 1 }), cov('mcu', { ang: -15, x: 0.15 })] };
      await scene(g, async () => {
        reveal(g, 0.4);
        g.look('matrix-day', OUTSIDE);
        await shot(g, [30, -112, 22], [12, 0, 4], { fov: 62, dur: q(g, 2.4), to: { pos: [29, -104, 20], roll: 0.12 }, aperture: 'wide' });
        g.look('office');
        await shot(g, [-14.2, 1.4, -8.4], [30, 8, -60], { fov: 50, dur: q(g, 1.1), to: { pos: [-15.0, 1.15, -8.3], look: [-16, 1.3, -11] }, aperture: 0.1 });
        await cover(g, ['boss.1'], { '*': (a, b, i, d) => shot(g, [-15.1, 1.0, -8.1], [-16.05, 1.3, -10.6], { fov: 46, dur: d, to: { pos: [-15.2, 1.0, -8.3] }, linear: true, span: 2.2, tall: { look: [-16.05, 1.25, -10.6], span: 1.3 } }) }, o);
        await cover(g, ['boss.2'], { '*': map.neo[0] }, o);
        // The squeegee, squeaking across the glass.
        const m = marks[1]; shot(g, [m[0] - 0.35, 1.55, -10.6], [m[0], 1.6, -12.4], { fov: 42, aperture: 0.2 }); g.sfx('cloth', { rate: 1.6 }); await hold(g, 1.1);
      }, { keep: true });
      neo.show(false); s2.lit = { who: 'rhineheart', ...OFFICE };
      const lect = chatter(g, ['boss.3', 'boss.4']);
      await focus(g, { talk: lect, eye: [-16, 1.62, -8.2], at: boss, pulls: [ww[0], ww[1]], fov: 36, r: 0.09, sec: 4, max: 14, label: 'Keep your eyes on the boss. The window washers can wait', pullSfx: 'cloth',
        onStep: (p, on) => g.grade({ blur: on ? 0 : 0.2, vignette: on ? 0.2 : 0.5 }) });
      g.grade({ blur: 0, vignette: 0 }); await lect; neo.show(); s2.lit = null;
      await scene(g, () => cover(g, ['boss.5'], { rhineheart: map.rhineheart[1] }, o), { keep: true });
      map.neo[1](neo, boss, 0, 3, g);
      if (await reply(g, [['yes.1', 0], ['yes2.1', 1]], { key: 'cheeky', who: neo, from: boss })) await scene(g, () => cover(g, ['yes2.2'], { rhineheart: map.rhineheart[0] }, o), { keep: true });
    } },

    { id: 'courier', title: 'Special delivery', film: [776, 816], set: 'awk-office', async run(g) {
      const st = begin(g, { mood: OFFICE }); g.music('none'); workers(g);
      const neo = hero(g, 'neo:office', 'boss_door');
      await explore(g, { at: [2.1, 0, -2.8], label: 'Sit down', text: 'Go to your cubicle', r: 1.4 }, {
        w: { at: [-6.5, 0, -8.6], label: 'Glance at a colleague\'s screen', text: 'The same spreadsheet as yesterday. And the day before.', r: 1.5 },
        copier: { at: [15.3, 0, 2], label: 'Check the copier', text: 'A single page in the tray. It is blank on both sides.', r: 1.6 },
        water: { at: [18.6, 0, 4.6], label: 'Get some water', text: 'The cooler gurgles. Somebody nearby is discussing the same quarterly numbers.', r: 1.3 },
      });
      seat(neo, 'desk', 'sit_type'); g.control('none');
      const chair = g.prop('chair'), swivel = g.every(() => { chair.rot[1] = neo.yaw; });
      const cr = npc(g, 'courier', 'courier', [8, 0, -1, -PI / 2], { held: { handR: 'envelope', handL: 'clipboard' } });
      const map = { courier: cov('mcu', { ang: -18, el: -10, x: 0.15, h: 0.62 }), neo: cov('mcu', { ang: 18, el: 12, x: -0.15, h: 0.62 }) };
      await scene(g, async () => {
        cr.walk('courier');
        // Slide past the partition to find him at his desk.
        await shot(g, [-1.2, 1.25, -0.5], [0.2, 1.05, -3.8], { fov: 40, dur: q(g, 3), to: { pos: [2.3, 1.3, -0.4], look: [1.7, 1.05, -3.8] }, aperture: 0.2 });
        cr.place('courier'); neo.pose('sit'); neo.turn(0.3, true);
        await cover(g, ['courier.1', 'courier.2'], map, { pair: [neo, cr] });
      }, { keep: true });
      frame(g, cr, 'ms', { from: neo, ang: -18, el: -6, h: 1.0, fov: 40 });
      await sign(g);
      const env = g.prop('envelope'), cell = g.prop('cell');
      await scene(g, async () => {
        frame(g, neo, 'ms', { with: cr, at: [2.75, 1.55, -4.3], fov: 58, y: 0.2, mix: 0.45, span: 1.2, soft: 0.2 });
        cr.anim('give'); neo.anim('take', { upper: true }); await g.say('courier.3'); cr.hold(null); env.show(); cr.look(null); neo.look(null); cr.walk([-10, 0, -1]);
        neo.turn(PI, true); frame(g, neo, 'mcu', { at: [2.5, 1.25, -4.45], h: 0.6, x: 0.2 }); neo.look(env.pos); await hold(g, 0.9);
      }, { keep: true });
      swivel();
      const e = env.pos; neo.show(false);
      shot(g, [e[0] + 0.1, e[1] + 0.5, e[2] + 0.28], [e[0], e[1], e[2] - 0.02], { fov: 36, aperture: 0.3, span: 0.4 });
      await swipe(g, { label: 'Pull right to tear open the envelope', dir: [1, 0], sec: 0.7, sfx: 'cloth', drain: 0, onStep: v => { env.state = v; } });
      env.set({ pos: [0.85, 0.75, -4.5], state: 1, yaw: -0.3 }); cell.show(); st.ring = 1;
      const c = cell.pos; shot(g, [c[0] + 0.12, c[1] + 0.24, c[2] + 0.16], c, { fov: 34, dur: 3, to: { fov: 28 }, aperture: 0.4 });
      const stop = loop(g, 1.8, () => g.sfx('cell_ring'));
      await hold(g, 1); await tap(g, 'Answer the phone', { sfx: 'phone_pickup' }); stop(); st.ring = 0; cell.show(false); neo.show(); onPhone(neo);
    } },

    { id: 'call', title: 'The call', film: [816, 862], set: 'awk-office', async run(g) {
      begin(g, { mood: OFFICE }); g.music('mystery', { level: 0.4 }); workers(g);
      const neo = onPhone(seat(hero(g, 'neo:office', 'desk', { control: 'none' }), 'desk', 'sit')); still(neo);
      // Low, close angles inside the cubicle. The phone is at his left ear.
      const side = (a, o, i, d) => frame(g, neo, 'cu', { at: [0.8, 1.1, -4.5], h: 0.48, x: -0.15, y: 0.2, dur: d + 1, push: 0.08 });
      const front = (a, o, i, d) => frame(g, neo, 'mcu', { at: [2.35, 1.2, -4.5], h: 0.55, x: 0.25, dur: d + 1 });
      const back = (a, o, i, d) => frame(g, neo, 'mcu', { at: [1.15, 1.35, -2.9], h: 0.6, x: 0.1, dur: d + 1 });
      await scene(g, async () => {
        await cover(g, ['call.1', 'call.2', 'call.3'], { '*': [front, back, side] }, { listen: neo });
        hunch(neo);
        await cover(g, ['call.4', 'call.5'], { '*': [side, front] }, { listen: neo });
      }, { keep: true });
      await reply(g, [['callask.1', 0], ['callask2.1', 1]], { who: neo, cam: { ang: -40, h: 0.5 } });
      const AG = agents(g); const gr = npc(g, 'greeter', 'civilianf:suit', 'greeter', { seed: 44 });
      front(0, 0, 0, 4); await g.say('rise.1'); g.music('tension', { level: 0.6 });
      unbend(neo, true); stand(neo, [2.3, 0, -2.6, 0]); neo.mode = 'fixed'; neo.show(false);
      // Rise just far enough to see over the partitions.
      const eye = [3.6, 1.62, -1.3], far = [0.3, 1.45, 11];
      await swipe(g, { label: 'Push up to rise slowly over the partition', dir: [0, 1], sec: 1.8, drain: 0.6, sfx: 'cloth', onStep: v => camSet(g, [eye[0], lerp(1.15, eye[1], v), eye[2]], [far[0], lerp(1.3, far[1], v), far[2]], 34) });
      await lookAround(g, eye, -0.55, [{ at: AG[0].eye, label: 'Three men in dark suits', r: 0.12 }], { label: 'Look toward the elevators', limit: 1, dwell: 0.5, fov: 34 });
      await scene(g, async () => {
        gr.turn(AG[0], true); gr.look([1.5, 1.5, -3.5]); gr.anim('point', { hold: true });
        shot(g, eye, far, { fov: 20, dur: 2, to: { fov: 17 }, span: 3.5, aperture: 0.3 }); g.sfx('sting'); await g.say('rise.2');
        neo.show(); neo.pose('crouch_idle'); g.sfx('cloth');
        AG.forEach((a, i) => { const x = 4 + [-0.1, -0.55, 0.5, -0.4, 0.45][i], z = 6.5 + [0, 0.9, 1.0, 2.0, 2.3][i]; a.place([x, 0, z + 2, PI]); a.walk([x, 0, z - 6], { speed: 1.7, direct: true }); });
        frame(g, AG[0], 'mw', { ang: 4, el: -12, h: 1.9, fov: 36, y: 0.4, track: 6, span: 2.0, light: { key: 0.6, rim: 0.8, ang: 30 } }); await hold(g, 2.3);
      }, { keep: true });
    } },

    { id: 'stealth', title: 'Follow my voice', film: [862, 918], set: 'awk-office', async run(g) {
      const st = begin(g, { stealth: 1 }); g.music('stealth', { level: 0.4 }); workers(g, 5);
      const neo = onPhone(hero(g, 'neo:office', [1.9, 0, -3.0, 0], { control: 'none' })); neo.mode = 'fixed'; neo.pose('crouch_idle');
      const [sm, br, jo, c1, c2] = agents(g, [[-4, 0, 7, PI], [-4.3, 0, 8, PI], [-3.7, 0, 8.6, PI], [4, 0, 9, PI], [12.8, 0, 7, PI]]);
      st.guards = [sm, br, jo, c1, c2].map(a => a.id);
      await scene(g, async () => { shot(g, [1.7, 2.9, -2.9], [1.7, 0, -3.3], { fov: 64, dur: 8, to: { roll: 0.3 }, aperture: 'wide', span: 2.6 }); await g.talk(['rise.3', 'rise.4'], { cam: false }); }, { keep: true });
      const cell = i => [CELLS[i].x, 0, CELLS[i].z];
      const leg = async o => { const r = await sneak(g, neo, { warnLine: 'warn.1', r: 0.7, ...o }); if (r === 'caught') { g.endLine(); /* the attempt is over: the shout cuts across the call */ const seen = aside(g, 'spotted.1', { actor: 'cop1', gap: 0 }); g.sfx('sting'); g.control('none'); await g.all(g.wait(1.1), seen); await g.fail('They saw you. Wait for Morpheus and stay behind the partitions.'); } };
      const sp = g.quick ? 4 : 1;
      // 1. Across the aisle while the agents come up the west cross-aisle.
      const G1 = [{ a: sm, path: [[-4, -1.2, 0.8, PI / 2], [1.0, -1.2], [1.0, -3.2, 99, PI]], speed: 1.6 * sp, delay: 2.5 }, { a: br, path: [[-4.3, -1.4, 1.2, PI / 2], [2.2, -1.4], [2.2, -3.2, 99, PI]], speed: 1.6 * sp, delay: 3 }, { a: jo, path: [[-4, -1], [-8, -1, 99, -PI / 2]], speed: 1.6 * sp, delay: 3.5 },
        { a: c1, path: [[4, 7.5], [8, 7.5, 99, PI / 2]], speed: 1.4 * sp }, { a: c2, path: [[12.8, 5, 99, 0]], speed: 1.2 * sp }];
      await leg({ goal: [1.5, 0, 1.2], via: [[2.1, -1.5]], text: 'Cross to the empty cubicle', guards: G1, goLine: 'guide1.1', safe: [cell(HIDE_CELL)] });
      // 2. Wait for them to settle in Neo's cubicle, then slip east and north.
      const rest = G => { const i = Math.min(G.i, G.path.length - 1); return { a: G.a, path: G.path.slice(i), speed: 2.2 * sp, scan: 0.2, delay: G.i === 0 ? G.wait : 0 }; };
      const G2 = G1.map(rest);
      await leg({ goal: [9.5, 0, -7.2], via: [[1.5, -0.6], [4, -0.6], [4, -9.5], [9.5, -9.5]], text: 'Keep low. Head north, then east along the windows', guards: G2, waitLine: 'guide2.1', goLine: 'guide3.1', waitFor: () => sm.pos[2] < -2.6 && br.pos[2] < -2.4 && jo.pos[0] < -5.5, maxWait: 20, safe: [cell(HIDE_CELL), cell(HIDE2_CELL)] });
      // 3. A patrolling officer between Neo and the corner office.
      c2.place([12.8, 0, -7, PI]);
      const G3 = [{ a: c2, path: [[12.8, -10.8, 1.5, -PI / 2], [12.8, -1, 6, 0]], loop: true, speed: 1.9 * sp, scan: 0.2 }, ...G2.slice(0, 4).map(rest)];
      await leg({ goal: [16, 0, -9.5], via: [[9.5, -9.5], [13, -9.5]], text: 'Slip behind the officer into the corner office', guards: G3, waitLine: 'guide4.1', goLine: 'guide5.1', waitFor: () => c2.pos[2] > -8.5 && Math.cos(c2.yaw) > 0.5, maxWait: 20, safe: [cell(HIDE2_CELL)] });
      g.prop('officedoor').to({ state: 0 }, 0.5); g.sfx('door_close'); await hold(g, 0.6); await hush(g, true);
    } },

    { id: 'office', title: 'Two ways out', film: [918, 960], set: 'awk-office', async run(g) {
      begin(g, { mood: OFFICE }); g.music('tension', { level: 0.5 }); g.prop('officedoor').set({ state: 0 });
      const neo = onPhone(hero(g, 'neo:office', [15.3, 0, -9.5, PI / 2])); neo.pose('phone_talk'); neo.emote('fear', 0.6);
      await scene(g, async () => {
        frame(g, neo, 'ms', { ang: 15, h: 1.2, el: 8, dur: 5 }); await g.say('office.1');
        // Whip out through the glass to the platform.
        g.sfx('whoosh_cine', { vol: 0.5 });
        await shot(g, [19, 1.6, -9], [21, 1.5, -9], { fov: 45, dur: q(g, 0.7), to: { pos: [23.5, 2.2, -8], look: [21.9, 1.0, 4.5] }, focus: 8, aperture: 'wide' });
        await shot(g, [23.5, 2.2, -8], [21.9, 1.0, 4.5], { fov: 40, dur: q(g, 1.2), to: { fov: 24 }, aperture: 0.1 });
      }, { keep: true });
      await reply(g, [['officeask.1', 0], ['officeask2.1', 1]], { who: neo, cam: { ang: 25 } });
      // Neo can cross the office while Morpheus answers; the latch is offered once he has said what to do.
      neo.pose(null); follow(g); const guide = chatter(g, 'office2');
      g.objective('Open the window', 'window'); await guide;
      await g.interact('window', 'Open the window', { text: 'Open the window', r: 1.5 });
      g.control('none'); neo.place('window');
      g.sfx('door_open'); await g.prop('window').to({ state: 1 }, 0.8); g.ambience('wind_high'); g.fx('paper_burst', { pos: [17, 1, -7.2] });
      await scene(g, async () => {
        await cover(g, 'window', { '*': [
          (a, o, i, d) => shot(g, [17.4, 1.7, -10.4], [20.5, 1.5, -8.6], { fov: 42, dur: d, to: { pos: [17.8, 1.7, -10.1] }, linear: true }),
          (a, o, i, d) => frame(g, neo, 'mcu', { at: [20.9, 1.75, -8.5], h: 0.6, x: 0.15, dur: d + 1 }),
          (a, o, i, d) => frame(g, neo, 'cu', { at: [19.9, 1.7, -10.2], h: 0.45, x: -0.2, dur: d + 1 }),
        ] }, { listen: neo });
        neo.place([17.2, 0, -9.2, PI]); neo.walk([17.4, 0, -10.6], { speed: 1.2 });
        frame(g, neo, 'ms', { ang: 10, h: 1.1, track: 4, dur: 4 }); await g.say('panic.1');
      });
      neo.stop(); g.control('walk');
      for (;;) {
        const k = await g.interactAny({ win: { at: 'window', label: 'Climb out onto the ledge' }, door: { at: [15.2, 0, -9.5], label: 'Listen at the door' } }, { text: 'Choose a way out', r: 1.4 });
        if (k === 'win') break;
        g.sfx('step', { pos: [13, 0, -9] }); g.toast('Footsteps and a radio. They are checking every office.', 3.5); g.score(25);
      }
    } },

    { id: 'ledge', title: 'The ledge', film: [960, 1008], set: 'awk-office', stage: { ambience: 'wind_high', look: 'matrix-day' }, async run(g) {
      begin(g, { outside: 1 }); g.look('matrix-day', OUTSIDE); g.music('dread', { level: 0.6 }); g.prop('window').set({ state: 1 });
      // Chest to the glass, edging sideways toward the platform.
      const X = LEDGE.x - 0.08, Y = LEDGE.y;
      const neo = hero(g, 'neo:office', [X, Y, LEDGE.z0, -PI / 2], { control: 'none' }); neo.mode = 'fixed'; neo.pose('idle_tense'); neo.hold('cellphone', 'handR'); neo.data.phone = false; neo.emote('fear', 0.8); still(neo);
      const B = bend(neo, { add: { spine: [6, 0, 0] }, head: [12, 65, 0], reach: { L: { at: [20.3, Y + 1.55, LEDGE.z0 + 0.5] }, R: { at: [20.3, Y + 1.4, LEDGE.z0 - 0.45] } } });
      const cling = (z, s = 0, ph = 0) => { neo.pos = [X, Y, z]; B.reach.L.at = [20.32, Y + 1.55 + Math.sin(ph) * 0.03, z + 0.5 + Math.sin(ph) * 0.08]; B.reach.R.at = [20.32, Y + 1.4, z - 0.45 + Math.sin(ph) * 0.06]; B.add.spine = [6 - Math.abs(s) * 8, 0, s * 10]; };
      g.emit('wind_debris', { pos: [23, 0, -4], size: [6, 8, 20], kind: 'grit' });
      await scene(g, async () => {
        shot(g, [21.7, Y + 0.3, -8.1], [X, Y + 0.12, -9], { fov: 34, dur: 1.4, to: { pos: [21.6, Y + 0.28, -8.3] } }); await hold(g, 1.2);
        // Dolly zoom straight down the facade.
        g.sfx('riser'); const H = 7;
        await g.tween(q(g, 3), u => { const h = lerp(2.5, 16, u), fov = 2 * Math.atan(H / 2 / h) * 180 / PI; camSet(g, [22.6, h, -8.4], [22.4, -120, -8.0], clamp(fov, 15, 110), 0.3); g.cam.aperture = 0; }, t => t);
        frame(g, neo, 'cu', { at: [21.5, Y + 1.75, -8.0], h: 0.5, x: 0.15, dur: 3 }); await g.say('ledge.1');
      }, { keep: true });
      let z = LEDGE.z0, sw = 0, ph = 0;
      g.cam.drive(c => { c.pos = [23.2, Y + 3.0, z - 2.2]; c.look = [21.3, Y + 0.2, z + 1.6]; c.fov = 62; c.roll = sw * 0.1; c.aperture = 0; });
      const r = await ledge(g, { onMove: (u, s, mv) => { z = lerp(LEDGE.z0, LEDGE.z0 + 7, u); sw = s; if (mv) ph += 0.08; cling(z, s, ph); neo.roll = -s * 0.08; const b = mv ? 'strafe_l' : 'idle_tense'; if (neo.base !== b) neo.pose(b); neo.speed = mv ? 0.9 : 0; neo.moveDir = [0, 0, 1]; } });
      neo.speed = 0; neo.pose('idle_tense');
      if (r === 'end') g.score(200, 'ledge');
      await scene(g, async () => {
        g.sfx('whoosh_heavy'); g.shake(0.6); neo.roll = 0; cling(z, 0.8); neo.hold(null, 'handR');
        const cell = g.prop('cell').set({ pos: [21.1, Y + 1.4, z - 0.4], visible: true });
        const lost = aside(g, 'gust.1');
        // Watch it tumble away down the canyon.
        g.cam.drive(c => { c.pos = [21.9, Y + 2.4, z + 0.3]; c.look = [cell.pos[0] + 1.5, cell.pos[1] - 6, cell.pos[2]]; c.fov = 50; c.roll = 0.25; c.aperture = 0; });
        await g.tween(q(g, 2.4), u => { cell.pos = [21.3 + u * 2, Y + 1.4 - 70 * u * u, z - 0.4]; cell.rot = [u * 20, u * 9, 0]; }, t => t);
        cell.show(false); cling(z, 0); delete B.add.head; B.add.chest = [0, 25, 0]; B.head = [8, 80, 0]; B.reach.L.at = [20.4, Y + 1.3, z + 0.4];
        frame(g, neo, 'mcu', { at: [21.9, Y + 1.95, z + 1.0], h: 0.7, x: 0.1, roll: 0.15, dur: 4 }); await lost; await g.say('giveup.1'); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },

    { id: 'arrest', title: 'In custody', film: [1008, 1021], set: 'awk-street', stage: { variant: 'day' }, async run(g) {
      const st = begin(g, { crowd: 1 }); g.music('sorrow', { level: 0.4 });
      const bike = g.prop('bike'), seatAt = () => onProp(bike, [0, 0, -0.2]);
      const tr = seat(hero(g, 'trinity', 'bike', { control: 'none', outdoor: true, glasses: true }), [...seatAt(), PI / 2], clipOr(g, 'ride', 'sit_drive'), { seat: 0.8 });
      const neo = npc(g, 'neo', 'neo:office', 'lobby', { base: 'bound' }), sm = npc(g, 'smith', 'smith', [0.8, 0, 9.5, PI]), br = npc(g, 'brown', 'brown', [-0.8, 0, 9.5, PI], { data: { extra: 1 } });
      const cop = npc(g, 'cop1', 'cop', [3.2, 0, 6.6, -2], { seed: 5, data: { extra: 1 } }); cop.look(neo);
      [[-4.5, 8.6, 1.2], [5.2, 8.8, -1.3], [6.0, 7.6, -1.6], [-5.4, 7.4, 1.5]].forEach(([x, z, y], i) => npc(g, 'by' + i, i % 2 ? 'civilianf:suit' : 'civilian:suit', [x, 0, z, y], { seed: 30 + i, held: i === 2 ? { handR: 'briefcase' } : {}, data: { lod: 2 } }).look(neo));
      const trio = [neo, sm, br];
      await scene(g, async () => {
        reveal(g, 0.4); trio.forEach((a, i) => a.walk([[1, 1.8, 0.2][i], 0, 6.6 + (i ? 0.4 : 0)], { speed: 1, direct: true }));
        await shot(g, [-3.6, 1.45, 6.3], [0.8, 1.45, 7.8], { fov: 34, dur: q(g, 2.8), to: { look: [1, 1.4, 7.0] }, span: 2.6 });
      }, { keep: true });
      trio.forEach((a, i) => { a.place([[1, 1.7, 0.4][i], 0, [7.2, 7.9, 6.6][i], -2.2]); a.look(null); });
      // Tilt the handlebar mirror until the arrest comes into view.
      const at = onProp(bike, [0.33, 1.22, 0.45]), eye = onProp(bike, [0.2, 1.27, -0.15]), from = [-6.5, 1.4, 6.9], fov = 30, D = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
      const camFov = 2 * Math.atan(0.065 / 0.7 / D) * 180 / PI;
      tr.show(false); shot(g, eye, at, { fov: camFov, aperture: 0.5, span: 0.2 });
      st.mirror = { at, eye, from, look: [1, 1.2, 7.2], fov, tilt: 0 };
      await focus(g, { eye: from, at: [1, 1.2, 7.2], fov, r: 0.09, sec: 1.6, max: 10, pull: 0.12, start: [0.35, -0.08], ring: [0.065 / D * 1.3, -1], label: 'Tilt the mirror until you can see him',
        apply: (y, p, s) => { st.mirror.look = [from[0] + Math.sin(y) * Math.cos(p) * 10, from[1] + Math.sin(p) * 10, from[2] + Math.cos(y) * Math.cos(p) * 10]; st.mirror.tilt = s.ox * 0.3; } });
      await scene(g, async () => {
        st.mirror.look = [1, 1.2, 7.2]; st.mirror.tilt = 0; trio.forEach(a => a.walk([a.pos[0] - 0.4, 0, a.pos[2] - 0.5], { speed: 0.5, direct: true }));
        await g.tween(q(g, 1.4), u => { st.mirror.fov = lerp(fov, 22, u); });
        st.mirror = null; tr.show(); g.sfx('car_door'); trio.forEach(a => a.show(false));
        frame(g, tr, 'cu', { ang: 28, el: 4, h: 0.4, x: -0.15, dur: 2.5 }); await g.say('arrest.1');
        g.sfx('engine'); shot(g, [-16, 1.1, -3.2], [-8, 1, -1.5], { fov: 45, aperture: 0.1 });
        const stop = g.every(() => { tr.pos = seatAt(); tr.yaw = bike.rot[1]; }); await drive(g, bike, [[40, 0, -1.5]], 16, { from: 2, k: 1 }); stop();
        await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },
  ],
};
