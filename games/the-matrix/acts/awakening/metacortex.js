import lines from './lines/metacortex.js';
import { clipOr, begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, explore, qte, cut, reveal, chatter, follow, drive, clamp, lerp, diff, camSet, aside, hush } from './lib.js';
import { overlay, holdFill, sign, ledge, lookAround, steady } from './play.js';
import { sneak } from './stealth.js';
import { CELLS, NEO_CELL, HIDE_CELL, HIDE2_CELL, LEDGE, cellSpot } from './sets/office.js';

const PI = Math.PI;
function workers(g, n = 7) {
  const pick = [1, 4, 9, 12, 15, 18, 22, 6].filter(i => ![NEO_CELL, HIDE_CELL, HIDE2_CELL].includes(i)).slice(0, n);
  pick.forEach((i, k) => { const c = CELLS[i], d = c.open === 'n' ? 1 : -1; npc(g, 'w' + k, k % 2 ? 'civilianf:suit' : 'civilian:suit', [c.x, 0, c.z + d * 0.35, d > 0 ? 0 : PI], { base: 'sit_type', seed: 100 + k, solid: false, data: { lod: 1 } }); });
}
const agents = (g, at = ['lift', 'lift2', 'lift3', 'lift4', 'lift5']) => ['smith', 'brown', 'jones', 'cop', 'cop'].map((c, i) => npc(g, i > 2 ? 'cop' + (i - 2) : c, c, at[i], { seed: 90 + i }));
const onPhone = a => { a.hold('cellphone', 'handL'); a.data.phone = true; return a; };
const deskCam = (g, d = 4) => shot(g, [0.3, 1.2, -3.3], [1.5, 1.15, -3.9], { fov: 38, dur: d, to: { pos: [0.4, 1.2, -3.35] } });

export default {
  id: 'metacortex', lines, sets: ['awk-apartment', 'awk-office', 'awk-street'], cast: ['neo:office', 'neo:casual', 'rhineheart', 'courier', 'smith', 'brown', 'jones', 'cop', 'trinity', 'civilian:suit', 'civilianf:suit', 'civilian:vendor'],
  clips: ['crouch_idle', 'crouch_walk', 'strafe_r', 'balance', 'sit_type'],
  beats: [
    { id: 'late', title: 'A cog in the machine', film: [717, 776], set: 'awk-apartment', stage: { variant: 'morning' }, async run(g) {
      const st = begin(g, { alarm: 1, screen: '' }); g.music('none');
      let neo = seat(hero(g, 'neo:casual', 'bed', { control: 'none' }), 'bed', 'lie');
      const ck = g.prop('clock').pos; shot(g, [ck[0] - 0.4, ck[1] + 0.1, ck[2] - 0.19], [ck[0], ck[1] + 0.04, ck[2]], { fov: 30, dur: 4, to: { fov: 24 } });
      const buzz = g.every(dt => { st.b = (st.b || 0) - dt; if (st.b <= 0) { st.b = 0.5; g.sfx('beep', { rate: 1.3 }); } });
      await holdFill(g, { label: '9:18. Hold {interact} to kill the alarm', sec: 0.5, color: '#ff7a5a' }); buzz(); st.alarm = 0;
      await g.say('alarm.1');
      await cut(g, 'awk-office'); begin(g, { wash: 1 }); g.music('noir', { level: 0.25 });
      neo = hero(g, 'neo:office', 'start', { control: 'none' });
      const boss = npc(g, 'rhineheart', 'rhineheart', 'boss', { base: 'sit_talk' });
      const ww = [1, 2].map(i => npc(g, 'ww' + i, 'civilian:vendor', 'washer' + i, { base: 'idle', mode: 'fixed', seed: 6 + i }));
      g.every(() => ww.forEach((w, i) => { const a = g.time * 2.2 + i * 2; w.ik = { handR: [w.pos[0] + Math.sin(a) * 0.35, 1.6 + Math.sin(a * 2) * 0.15, -12.5] }; }));
      const map = { rhineheart: (a, o, i, d) => shot(g, [-15.7, 1.3, -8.3], [-16, 1.2, -10.2], { fov: 32, dur: d, to: { pos: [-15.75, 1.3, -8.5] } }), neo: (a, o, i, d) => shot(g, [-16.3, 1.6, -8.9], [-16, 1.68, -7.4], { fov: 32, dur: d }) };
      await scene(g, async () => {
        reveal(g, 0.4);
        await shot(g, [34, -110, 30], [10, 0, 0], { fov: 60, dur: q(g, 2.4), to: { pos: [32, -100, 26] } });
        await shot(g, [-14.5, 1.3, -8], [30, 8, -60], { fov: 50, dur: q(g, 1.2), to: { pos: [-15.2, 1.1, -8.2], look: [-16, 1.3, -11] } });
        shot(g, [-15.0, 0.95, -8.3], [-16.1, 1.25, -10.5], { fov: 48 });
        await cover(g, ['boss.1', 'boss.2'], { '*': () => {} }, { pair: [neo, boss] });
        await cover(g, ['boss.3'], map, { pair: [neo, boss] });
      }, { keep: true });
      const lect = aside(g, 'boss.4');
      shot(g, [-15.3, 1.75, -7.9], [-16, 1.3, -11], { fov: 50 });
      await steady(g, { talk: lect, label: 'Left and right: keep your eyes on the boss, not the window washers', sec: 3, width: 0.2 });
      await lect;
      await scene(g, () => cover(g, ['boss.5'], map, { pair: [neo, boss] }), { keep: true });
      map.neo(neo, boss, 0, 3);
      if (await reply(g, [['yes.1', 0], ['yes2.1', 1]], { key: 'cheeky' })) await scene(g, () => cover(g, ['yes2.2'], map, { pair: [neo, boss] }), { keep: true });
    } },

    { id: 'courier', title: 'Special delivery', film: [776, 816], set: 'awk-office', async run(g) {
      begin(g); g.music('none'); workers(g);
      const neo = hero(g, 'neo:office', 'boss_door');
      await explore(g, { at: [1.5, 0, -2.6], label: 'Sit down', text: 'Go to your cubicle', r: 1.4 }, {
        w: { at: [-6.5, 0, -8.6], label: 'Glance at a colleague\'s screen', text: 'The same spreadsheet as yesterday. And the day before.', r: 1.5 },
        copier: { at: [15.3, 0, 2], label: 'Check the copier', text: 'A single page in the tray. It is blank on both sides.', r: 1.6 },
      });
      seat(neo, 'desk', 'sit_type'); g.control('none');
      const cr = npc(g, 'courier', 'courier', [8, 0, -1, -PI / 2], { held: { handR: 'envelope', handL: 'clipboard' } });
      await scene(g, async () => {
        cr.walk('courier');
        await shot(g, [-2.5, 1.5, -0.6], [1.5, 1.1, -3.8], { fov: 40, dur: q(g, 3), to: { pos: [0.6, 1.5, -0.8] } });
        cr.place('courier'); neo.turn(0.3); neo.pose('sit');
        await cover(g, ['courier.1', 'courier.2'], { '*': 'medium' }, { pair: [neo, cr] });
      }, { keep: true });
      await sign(g);
      const env = g.prop('envelope'), cell = g.prop('cell');
      await scene(g, async () => { cr.anim('give'); neo.anim('take', { upper: true }); await g.say('courier.3'); cr.hold(null); env.show(); cr.walk([-10, 0, -1]); neo.turn(PI); deskCam(g); await hold(g, 0.8); }, { keep: true });
      shot(g, [1.6, 1.4, -3.9], [1.2, 0.76, -4.4], { fov: 35 });
      await holdFill(g, { label: 'Hold {interact} to tear open the envelope', sec: 0.7, sfx: 'cloth', onStep: v => { env.state = v; } });
      env.set({ pos: [0.8, 0.75, -4.45], state: 1 }); cell.show(); g.awk.ring = 1;
      const stop = g.every(dt => { g.awk.r = (g.awk.r || 0) - dt; if (g.awk.r <= 0) { g.awk.r = 1.8; g.sfx('cell_ring'); } });
      await hold(g, 1); await g.interact(null, 'Answer the phone', { sfx: 'phone_pickup' }); stop(); g.awk.ring = 0; cell.show(false); onPhone(neo);
    } },

    { id: 'call', title: 'The call', film: [816, 862], set: 'awk-office', async run(g) {
      begin(g); g.music('mystery', { level: 0.4 }); workers(g);
      const neo = onPhone(seat(hero(g, 'neo:office', 'desk', { control: 'none' }), 'desk', 'sit'));
      await scene(g, async () => { deskCam(g, 12); await g.talk(['call.1', 'call.2', 'call.3'], { cam: false }); shot(g, [1.0, 1.3, -4.6], [1.5, 1.2, -3.85], { fov: 35, dur: 10, to: { fov: 28 } }); await g.talk(['call.4', 'call.5'], { cam: false }); }, { keep: true });
      await reply(g, [['callask.1', 0], ['callask2.1', 1]]);
      const AG = agents(g); const gr = npc(g, 'greeter', 'civilianf:suit', 'greeter', { seed: 44 });
      await g.say('rise.1'); g.music('tension', { level: 0.6 });
      stand(neo, [2.4, 0, -2.6, 0]); neo.mode = 'fixed'; neo.pose('phone_talk'); neo.show(false);
      await holdFill(g, { label: 'Hold {interact} to rise slowly', sec: 2, drain: 0.8, sfx: 'cloth', onStep: v => camSet(g, [3.9, lerp(1.0, 1.75, v), -1.2], [0.5, lerp(1.2, 1.4, v), 11], 40) });
      await lookAround(g, [3.9, 1.75, -1.2], -0.25, [{ at: AG[0].eye, label: 'Three men in dark suits', r: 0.15 }], { label: 'Look toward the elevators', limit: 1, dwell: 0.5, fov: 40 });
      await scene(g, async () => {
        gr.anim('point'); shot(g, [3.9, 1.75, -1.2], [0, 1.5, 11], { fov: 22 }); g.sfx('sting'); await g.say('rise.2');
        neo.show(); neo.pose('crouch_idle'); g.sfx('cloth');
        AG.forEach((a, i) => a.walk([4 + (i % 2) * 0.5 - 0.25, 0, 5 + i * 0.9], { speed: 1.8 }));
        shot(g, [4, 0.6, 1], [4, 1.5, 8], { fov: 40 }); await hold(g, 2.2);
      }, { keep: true });
    } },

    { id: 'stealth', title: 'Follow my voice', film: [862, 918], set: 'awk-office', async run(g) {
      const st = begin(g, { stealth: 1 }); g.music('stealth', { level: 0.4 }); workers(g, 5);
      const neo = onPhone(hero(g, 'neo:office', [1.5, 0, -2.9, 0], { control: 'none' })); neo.mode = 'fixed'; neo.pose('crouch_idle');
      const [sm, br, jo, c1, c2] = agents(g, [[-4, 0, 7, PI], [-4.3, 0, 8, PI], [-3.7, 0, 8.6, PI], [4, 0, 9, PI], [12.8, 0, 7, PI]]);
      st.guards = [sm, br, jo, c1, c2].map(a => a.id);
      await scene(g, async () => { shot(g, [1.5, 2.9, -2.6], [1.5, 0, -3.2], { fov: 60, dur: 8, to: { roll: 0.3 } }); await g.talk(['rise.3', 'rise.4'], { cam: false }); }, { keep: true });
      const cell = i => [CELLS[i].x, 0, CELLS[i].z];
      const leg = async o => { const r = await sneak(g, neo, { warnLine: 'warn.1', r: 0.7, ...o }); if (r === 'caught') { g.endLine(); /* the attempt is over: the shout cuts across the call */ const seen = aside(g, 'spotted.1', { actor: 'cop1', gap: 0 }); g.sfx('sting'); g.control('none'); await g.all(g.wait(1.1), seen); await g.fail('They saw you. Wait for Morpheus and stay behind the partitions.'); } };
      const sp = g.quick ? 4 : 1;
      // 1. Across the aisle while the agents come up the west cross-aisle.
      const G1 = [{ a: sm, path: [[-4, -1.2, 0.8, PI / 2], [1.0, -1.2], [1.0, -3.2, 99, PI]], speed: 1.6 * sp, delay: 2.5 }, { a: br, path: [[-4.3, -1.4, 1.2, PI / 2], [2.2, -1.4], [2.2, -3.2, 99, PI]], speed: 1.6 * sp, delay: 3 }, { a: jo, path: [[-4, -1], [-8, -1, 99, -PI / 2]], speed: 1.6 * sp, delay: 3.5 },
        { a: c1, path: [[4, 7.5], [8, 7.5, 99, PI / 2]], speed: 1.4 * sp }, { a: c2, path: [[12.8, 5, 99, 0]], speed: 1.2 * sp }];
      await leg({ goal: [1.5, 0, 1.2], text: 'Cross to the empty cubicle', guards: G1, goLine: 'guide1.1', safe: [cell(HIDE_CELL)] });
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
      begin(g); g.music('tension', { level: 0.5 }); g.prop('officedoor').set({ state: 0 });
      const neo = onPhone(hero(g, 'neo:office', [15.6, 0, -9.5, PI / 2])); neo.pose('phone_talk');
      await scene(g, async () => { g.cam.frame(neo, 'medium', { angle: 0.5 }); await g.say('office.1'); await shot(g, [19, 1.6, -9], [21, 1.5, -9], { fov: 45, dur: q(g, 0.8), to: { pos: [21.5, 1.8, -9], look: [21.9, 1.5, 4.5] } }); await hold(g, 1); }, { keep: true });
      g.cam.frame(neo, 'close'); await reply(g, [['officeask.1', 0], ['officeask2.1', 1]]);
      // Neo can cross the office while Morpheus answers; the latch is offered once he has said what to do.
      follow(g); const guide = chatter(g, 'office2');
      g.objective('Open the window', 'window'); await guide;
      await g.interact('window', 'Open the window', { text: 'Open the window', r: 1.5 });
      g.sfx('door_open'); await g.prop('window').to({ state: 1 }, 0.8); g.ambience('wind_high'); g.fx('paper_burst', { pos: [17, 1, -7.2] });
      await scene(g, async () => {
        neo.place('window');
        await cover(g, 'window', { '*': [(a, o, i, d) => shot(g, [17, 1.7, -10.8], [19.5, 1.5, -9], { fov: 40, dur: d }), (a, o, i, d) => shot(g, [21.2, 1.7, -8.6], [19.3, 1.65, -9], { fov: 35, dur: d })] });
        neo.pose(null); neo.walk([16.5, 0, -10.5]); shot(g, [19.5, 2.4, -6.5], [17, 1, -10], { fov: 50 }); await g.say('panic.1');
      });
      for (;;) {
        const k = await g.interactAny({ win: { at: 'window', label: 'Climb out onto the ledge' }, door: { at: [15.2, 0, -9.5], label: 'Listen at the door' } }, { text: 'Choose a way out', r: 1.4 });
        if (k === 'win') break;
        g.sfx('step', { pos: [13, 0, -9] }); g.toast('Footsteps and a radio. They are checking every office.', 3.5); g.score(25);
      }
    } },

    { id: 'ledge', title: 'The ledge', film: [960, 1008], set: 'awk-office', stage: { ambience: 'wind_high', look: 'matrix-day' }, async run(g) {
      begin(g, { outside: 1 }); g.music('dread', { level: 0.6 }); g.prop('window').set({ state: 1 });
      const neo = onPhone(hero(g, 'neo:office', 'ledge', { control: 'none' })); neo.mode = 'fixed'; neo.pose('balance'); neo.yaw = PI / 2;
      g.emit('wind_debris', { pos: [23, 0, -4], size: [6, 8, 20], kind: 'grit' });
      await scene(g, async () => {
        shot(g, [21.6, 0.9, -8.2], [20.75, 0.65, -9], { fov: 35 }); await hold(g, 1.2);
        // Dolly zoom straight down the facade.
        g.sfx('riser'); const H = 6;
        await g.tween(q(g, 3), u => { const h = lerp(2, 14, u), fov = 2 * Math.atan(H / 2 / h) * 180 / PI * 0.9; camSet(g, [22.5, h, -8.6], [22.2, -100, -8.4], clamp(fov, 15, 110)); }, t => t);
        shot(g, [23, 2.2, -10.5], [20.8, 1.8, -9], { fov: 40 }); await g.say('ledge.1');
      }, { keep: true });
      let z = LEDGE.z0, sw = 0;
      g.cam.drive(c => { c.pos = [22.6, 2.7, z - 2.6]; c.look = [21.2, 0.6, z + 2.5]; c.fov = 62; c.roll = sw * 0.12; c.aperture = 0.1; });
      const r = await ledge(g, { onMove: (u, s, mv) => { z = lerp(LEDGE.z0, LEDGE.z0 + 7, u); sw = s; neo.pos = [LEDGE.x, LEDGE.y, z]; neo.roll = s * 0.15; const b = mv ? 'strafe_r' : 'balance'; if (neo.base !== b) neo.pose(b); } });
      if (r === 'end') g.score(200, 'ledge');
      await scene(g, async () => {
        g.sfx('whoosh_heavy'); g.shake(0.6); neo.roll = 0; neo.anim('stumble'); neo.hold(null, 'handL');
        const cell = g.prop('cell').set({ pos: [21.2, 1.8, z], visible: true });
        const lost = aside(g, 'gust.1');
        g.cam.drive(c => { c.pos = [22.4, 3, z + 0.4]; c.look = [cell.pos[0], cell.pos[1], cell.pos[2]]; c.fov = 50; c.roll = 0; });
        await g.tween(q(g, 2.4), u => { cell.pos = [21.4 + u, 1.8 - 90 * u * u, z]; cell.rot = [u * 20, u * 9, 0]; }, t => t);
        cell.show(false); neo.pose('cower');
        shot(g, [22.2, 1.2, z + 1.2], [20.8, 1.7, z], { fov: 40 }); await lost; await g.say('giveup.1'); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },

    { id: 'arrest', title: 'In custody', film: [1008, 1021], set: 'awk-street', stage: { variant: 'day' }, async run(g) {
      begin(g, { crowd: 1 }); g.music('sorrow', { level: 0.4 });
      const tr = seat(hero(g, 'trinity', 'bike', { control: 'none', outdoor: true, glasses: true }), 'bike', clipOr(g, 'ride', 'sit_drive'), { seat: 0.8 });
      const neo = npc(g, 'neo', 'neo:office', 'lobby', { base: 'bound' }), sm = npc(g, 'smith', 'smith', [0.8, 0, 9.5, PI]), br = npc(g, 'brown', 'brown', [-0.8, 0, 9.5, PI]);
      npc(g, 'cop1', 'cop', [3, 0, 6.6, -2], { seed: 5 });
      await scene(g, async () => {
        reveal(g, 0.4); [neo, sm, br].forEach((a, i) => a.walk([[1, 1.8, 0.2][i], 0, 6.4 + (i ? 0.4 : 0)], { speed: 1, direct: true }));
        await shot(g, [-3.5, 1.5, 6.4], [0.8, 1.45, 7.6], { fov: 36, dur: q(g, 2.6), to: { look: [1, 1.4, 6.8] } });
      }, { keep: true });
      overlay(g, 'mirror'); tr.show(false);
      await lookAround(g, [-11.4, 1.25, -1.2], 0.75, [{ at: [1, 1.5, 6.4], label: 'They have him', r: 0.12 }], { label: 'Watch through the mirror', limit: 0.7, dwell: 0.8, fov: 22 });
      await scene(g, async () => {
        await hold(g, 0.8); g.screen(null); tr.show(); g.sfx('car_door'); [neo, sm, br].forEach(a => a.show(false));
        shotOn(g, tr, [0.7, 0.25, 1.3], { fov: 35, look: [0, 0.2, 0] }); await g.say('arrest.1');
        g.sfx('engine'); const bike = g.prop('bike'); shot(g, [-16, 1.2, -3], [-8, 1, -1.5], { fov: 45 });
        const stop = g.every(() => { tr.pos = [...bike.pos]; }); await drive(g, bike, [[40, 0, -1.5]], 16, { from: 2, k: 1 }); stop();
        await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },
  ],
};
