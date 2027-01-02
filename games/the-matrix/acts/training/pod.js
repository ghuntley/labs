import lines from './lines/pod.js';
import { pipePath } from './sets/own.js';
import { inhabit, markOf, solved } from './womb.js';
import { ch, ramp, W, D, TUNE, npc, posed, shot, cut, talk, cover, to, black, shake, clamp, lerp, damp, mix3, blur, heard, hold } from './lib.js';
import { struggle, lookAround, glide, act, hit, held, keyName, timing, RED } from './play.js';

// The line a body takes down the waste pipe, just above the torrent.
const ride = u => { const p = pipePath(u); return [p[0], p[1] - 1.5, p[2]]; };
const neoIn = (g, at = 'pod', pose = 'kneel') => posed(g, 'neo:pod', at, pose, { fx: { wet: 1 } });
// A close shot on a landmark of one of the poses Neo takes in the pod. Offsets are in pod space.
function near(g, pose, from, look, dur, to, fov, { mark = 'eye', shift = [0, 0, 0], ...o } = {}) {
  const m = markOf(pose, mark).map((v, i) => v + shift[i]), at = d => m.map((v, i) => v + d[i]);
  return shot(g, at(from), at(look), dur, to && at(to), fov, { aperture: 0.6, tall: { keep: [{ at: at(look), r: 0.2 }], pull: 0.5 }, ...o });
}

export default {
  id: 'pod', lines, sets: ['tr-pods', 'tr-drain', 'tr-infirmary'], cast: ['neo:pod', 'morpheus:ship', 'trinity:ship', 'dozer:ship', 'tank:ship'],
  beats: [
    { id: 'membrane', title: 'Under the skin', film: [1942, 1972], set: 'tr-pods', async run(g) {
      const neo = neoIn(g, 'pod', 'kneel'); neo.emote('sleep');
      const B = inhabit(g, neo, ch, 'asleep', { skin: 1, under: 1, tube: 1 });
      g.music('dread', { level: 0.3 }); black(g, [0.1, 0, 0]);
      g.grade({ vignette: 0.7, blur: blur(0.5) }, true);
      // Adrift in the fluid, close on his face.
      near(g, 'asleep', [0.3, 0.36, 0.36], [0, -0.04, 0.06], 4, [0.2, 0.3, 0.22], 50, { roll: 0.25 });
      g.fadeIn(1.5); g.sfx('heartbeat');
      await W(g, 1.6);
      g.grade({ blur: blur(0.1), vignette: 0.55 });
      neo.emote('fear'); g.cam.handheld = 0.6; g.sfx('heartbeat', { rate: 1.3 });
      await W(g, 0.6);
      // From outside: hands claw up against the skin.
      ch(g, { under: 0 }); B.scrub('asleep', 'claw', 0.6);
      g.cam.drive(c => { const k = ch(g).strain || 0; c.pos = [lerp(0.5, 0.85, k), lerp(1.2, 1.15, k), lerp(0.25, 1.0, k)]; c.look = [0.03, lerp(0.74, 1.02, k), -0.48]; c.fov = 40; c.roll = 0.08; c.aperture = 0.5; });
      hold(g, { keep: [{ at: [0.03, 0.85, -0.48], r: 0.3 }], pull: 0.6 });
      await struggle(g, { title: 'Break through the membrane', ease: 0.8,
        onPress: () => { shake(g, 0.1); if (g.rand() < 0.3) g.sfx('goo'); },
        update: s => { ch(g, { strain: s.p }); if (s.p < 0.4) B.scrub('asleep', 'claw', 0.6 + s.p / 0.4 * 0.4); else B.scrub('claw', 'tent', (s.p - 0.4) / 0.6); g.intensity(0.3 + s.p * 0.5); } });
      g.cam.roll = 0;
      ch(g, { skin: 0, strain: 0, burst: g.time }); g.fx('goo', { pos: [0, 0.8, -0.4], scale: 1.2, color: 0x8a1820 }); g.sfx('splash'); g.sfx('goo'); g.flash(0.15); shake(g, 0.3);
      g.grade({ vignette: 0.4, blur: 0 });
      B.to('burst', D(g, 0.45), 'out');
      near(g, 'burst', [0.3, 0.3, 1.3], [0, -0.22, 0], 1.5, [0.25, 0.25, 1.15], 42);
      await W(g, 0.9);
      // He folds over, choking on the tube.
      B.cut('hunch'); ch(g, { pull: 0, held: 0 });
      near(g, 'grip', [0.5, 0.22, 1.0], [0, -0.02, -0.05], 6, [0.4, 0.18, 0.9], 38);
      await W(g, 0.5);
      ramp(g, 'held', 0, 1, D(g, 0.6));
      await B.to('grip', D(g, 0.6));
      const off = g.every(dt => { const c = ch(g); c.pull = damp(c.pull, g.ui.qte?.p || 0, 10, dt); B.scrub('grip', 'pull', c.pull); c.churn = c.pull * 0.5; });
      await g.qte({ kind: 'hold', action: 'interact', label: 'Pull out the breathing tube', holdSec: 1.2 });
      off();
      ch(g, { tube: 0, tubeOut: g.time, churn: 0.3 }); g.sfx('goo'); g.sfx('breath'); shake(g, 0.25);
      g.fx('goo', { pos: B.eye, scale: 0.4, color: 0x8a1820 });
      await B.to('gasp', D(g, 0.35), 'out');
      ch(g, { churn: 0 });
      near(g, 'pant', [-0.3, 0.06, 0.8], [0, -0.06, 0], 4, [-0.22, 0.05, 0.68], 36);
      B.to('pant', D(g, 0.8));
      await g.say('air.1'); neo.emote('fear'); g.cam.handheld = 0.3;
    } },

    { id: 'look', title: 'Cables', film: [1972, 2007], set: 'tr-pods', async run(g) {
      const neo = neoIn(g); neo.emote('fear'); g.music('dread', { level: 0.4 }); g.cam.handheld = 0.4;
      const B = inhabit(g, neo, ch, 'pant', { fresh: 0.5 });
      await cut(g, async () => {
        B.to('arm', D(g, 0.7));
        // Insert on the line plugged into his forearm.
        const K = solved('arm'), at = K.at('foreArmL', [0.104, 0.028, 0.011]), up = K.dir('foreArmL', [0, 1, 0.1]);
        const off = (d, s) => [up[0] * d + s, Math.max(0.1, up[1] * d) + 0.08, up[2] * d + 0.22];
        shot(g, at.map((v, i) => v + off(0.5, 0.1)[i]), at, 1.6, at.map((v, i) => v + off(0.44, 0.08)[i]), 34, { aperture: 0.6, tall: { keep: [{ at, r: 0.15 }], pull: 0.5 } });
        await W(g, 1.3);
        near(g, 'arm', [-0.3, 0.15, 0.85], [0, -0.1, 0], 4, [-0.25, 0.13, 0.75], 38);
        await talk(g, 'arm.1', { cam: false }); neo.emote('fear');
      }, { keepCamera: true });
      B.to('sit', 0.6);
      // Three-quarter on, so the hand clawing at the plug shows beside his face.
      near(g, 'skull', [1.02, 0.14, 0.52], [0, -0.08, -0.1], 8, [0.95, 0.12, 0.34], 36);
      await g.qte({ kind: 'press', label: 'Feel the back of your head', window: 2.5 });
      B.to('skull', D(g, 0.5)); await talk(g, 'skull.1', { cam: false }); neo.emote('fear');
      let tug = 0;
      const off = g.every(dt => { tug = damp(tug, g.ui.qte?.p || 0, 12, dt); B.scrub('skull', 'tug', clamp(tug * 1.2 + Math.sin(g.time * 14) * 0.15 * tug, 0, 1)); ch(g, { strain: tug * 0.6 }); });
      await g.qte({ kind: 'mash', label: 'Tug at the cable', count: 6, window: 1.5, retry: false });
      off(); ch(g, { strain: 0 });
      g.sfx('zap'); g.fx('electric', { pos: markOf('tug', 'plug'), scale: 0.4 }); shake(g, 0.35); neo.emote('pain');
      await B.to('shock', D(g, 0.15), 'out'); await W(g, 0.5);
      // Over his shoulder, along the curve of the tower.
      neo.emote('awe'); B.cut('peer');
      await cut(g, async () => {
        const e = markOf('peer');
        shot(g, [e[0] + 1.2, e[1] + 0.25, e[2] + 0.95], [e[0] - 3, e[1] - 1.1, e[2] - 0.6], D(g, 3), [e[0] + 1.1, e[1] + 0.22, e[2] + 0.88], 45, { tall: { pos: [e[0] + 1.1, e[1] + 0.4, e[2] + 0.5], look: [e[0] - 3, e[1] - 1.5, e[2] - 1.3], fov: 45 } });
        await W(g, 2.6);
      }, { keepCamera: true });
      neo.show(false); ch(g, { close: 0 }); g.cam.handheld = 0;
      await lookAround(g, { eye: [0, 1.35, 0.2], yaw: -0.6, title: 'Look around you', guide: true, targets: [
        { at: [6.8, 0.7, -1.5], label: 'Another pod', fn: () => g.say('pods.1', { wait: false }) },
        { at: [-3.5, 0.7, -0.4], label: 'Someone inside', fn: () => g.toast('They are all asleep.') },
        { at: [-8.2, 6.6, -2.3], label: 'More pods above', fn: () => { g.sfx('sting'); g.toast('Row after row, without end.'); } },
      ] });
      await heard(g);
      neo.show(true); B.cut('lip');
      await cut(g, async () => {
        await shot(g, [6, 3, 9], [0, 0.5, -1], D(g, 3), [3, 2.2, 7], 50, { tall: false });
        ch(g, { close: 1 });
        await near(g, 'lip', [0.15, 0.12, 1.8], [0, -0.08, 0], D(g, 2.5), [0.05, 0.05, 0.8], 35);
      });
    } },

    { id: 'towers', title: 'The towers', film: [2007, 2022], set: 'tr-pods', async run(g) {
      const neo = neoIn(g, 'lip'); neo.emote('awe'); g.music('wonder', { level: 0.7 });
      await cut(g, async () => {
        g.sfx('boom_low');
        const p = shot(g, [4, 6, 14], [0, 60, 160], D(g, 6), { pos: [6, 3, 18], look: [0, -60, 120] }, 60);
        g.after(2.5, () => { ch(g, { bolt: g.time }); g.sfx('thunder', { vol: 0.5 }); });
        await p;
      });
      neo.show(false);
      await lookAround(g, { eye: [0, 1.6, 1.8], yaw: 0, fov: 60, title: 'Take in the abyss', targets: [
        { at: [-60, 40, 120], label: 'A tower of pods', fn: () => g.say('towers.1', { wait: false }) },
        { at: [70, 10, 110], label: 'Lights moving between towers', fn: () => { ch(g, { swarm: 1 }); g.toast('Machines tend the pods.'); } },
        { at: [10, -80, 40], label: 'Lightning far below', fn: () => { ch(g, { bolt: g.time }); g.sfx('thunder'); } },
      ] });
      await heard(g);
    } },

    { id: 'docbot', title: 'Unplugged', film: [2022, 2049], set: 'tr-pods', async run(g) {
      const neo = neoIn(g, 'lip'); neo.emote('fear');
      const bot = g.prop('docbot'); bot.show(true); bot.state = 0;
      g.music('tension', { level: 0.8 });
      await cut(g, async () => {
        g.sfx('sentinel'); g.sfx('whoosh_heavy');
        shot(g, [-3, 2.5, 6], bot, 0, null, 50, { track: bot });
        await g.leap(bot, [0, 1.6, 3.6], D(g, 2.6), { arc: 4, ease: t => 1 - (1 - t) ** 3 });
        bot.set({ yaw: Math.PI });
        shot(g, [1.6, 1.6, 2.0], neo.eye, 2, [1.4, 1.55, 1.9], 40); await g.say('bot.1');
      }, { keepCamera: true });
      shot(g, [5, 1.8, 2.2], [0, 1.4, 2], 0, null, 45, { tall: { keep: [neo, { at: () => bot.pos, r: 0.7 }], swing: 0.9, pull: 4 } });
      bot.to({ state: 1, pos: [0, 1.5, 2.75] }, 1.2); g.sfx('servo');
      const r = await g.qte({ kind: 'press', action: 'dodge', label: 'Pull away', window: 1.2, slow: 0.3, retry: false });
      neo.anim('recoil'); if (r !== 'miss') g.toast('Too slow. It has you.');
      neo.pose('choked'); neo.pos = [0, -0.2, 1.0]; ch(g, { grab: 1 }); g.sfx('lock'); shake(g, 0.5);
      shot(g, [3.4, 2.1, 0.2], [0, 1.3, 1.6], 0, null, 48, { tall: { keep: [neo, { at: () => bot.pos, r: 0.5 }], swing: 0.6, pull: 3 } });
      g.say('bot.2', { wait: false });
      await struggle(g, { title: 'Fight the grip', ease: 1.2, onPress: () => shake(g, 0.08), update: s => { ch(g, { strain: s.p }); } });
      await cut(g, async () => {
        await shot(g, [0.5, 1.9, 1.2], [0, 1.6, 3.3], D(g, 1.8), [0.35, 1.8, 1.6], 45, { tall: false });
        shot(g, [1.0, 1.8, -0.2], [0, 1.4, 0.8], 2, [0.8, 1.7, 0.0], 40, { tall: false });
        g.sfx('servo'); await ramp(g, 'unscrew', 0, 1, D(g, 1.6));
        g.sfx('cable_snap'); g.fx('sparks', { pos: [0, 1.45, 0.85] }); ch(g, { grab: 0, unplugged: 1 });
      }, { keepCamera: true });
    } },

    { id: 'flush', title: 'Flushed', film: [2049, 2068], set: 'tr-pods', async run(g) {
      let neo = neoIn(g); ch(g, { unplugged: 1 });
      const bot = g.prop('docbot'); bot.set({ pos: [0, 1.6, 3.2], yaw: Math.PI, visible: true, state: 1 });
      g.music('chase', { level: 0.8 });
      await cut(g, async () => {
        shot(g, [2.5, 4, 4], [0, 0.5, 0], 3, [1.5, 4.5, 2.5], 50, { tall: [neo] });
        bot.to({ state: 0, pos: [8, 10, 20] }, 2.5);
        neo.place([0, -0.2, -0.1, 0]); neo.pose('lie');
        for (let i = 0; i < 4; i++) { g.sfx('cable_snap'); g.fx('goo', { pos: [g.rand.range(-.4, .4), 0.6, g.rand.range(-.8, .8)], color: 0x8a1820 }); ch(g, { snapped: i + 1 }); await W(g, 0.25); }
        g.sfx('splash'); await g.all(ramp(g, 'drain', 0, 1, D(g, 2)), g.tween(D(g, 2), u => { neo.pos[1] = -0.2 - u * 2; neo.pos[2] = -0.1 - u; }));
        await to(g, 'tr-drain', { out: 0.2, setup: () => { neo = posed(g, 'neo:pod', ride(0), 'tread', { fx: { wet: 1 } }); neo.emote('fear'); } });
      }, { keepCamera: true });
      g.cam.handheld = 0.8;
      let cam = pipePath(-0.03), look = pipePath(0.06);
      g.cam.drive(c => { c.pos = cam; c.look = look; c.fov = 68; c.roll = Math.sin(g.time * 1.3) * 0.08; c.aperture = 0; });
      await glide(g, { title: 'Ride the torrent', label: 'Waste line', sec: TUNE.pipeLengthM / TUNE.pipeSpeedMps, gates: 7, span: [1.7, 0.7], avoid: true, path: ride, verb: 'Dodge the debris', hitText: 'Clear', missText: 'Slammed',
        init: s => ch(g, { debris: s.gates }),
        update: (s, dt) => {
          const a = ride(s.u), b = ride(s.u + 0.01), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
          neo.pos = [s.pos[0], s.pos[1] - 1.55 + Math.sin(g.time * 9) * 0.05, s.pos[2]]; neo.yaw = Math.atan2(dx, dz) + 0.5; neo.pitch = -0.45; neo.roll = damp(neo.roll, -s.x * 0.4, 6, dt);
          const back = mix3(ride(s.u - 0.018), [s.pos[0] - dx / l * 2.5, s.pos[1] + 1.1, s.pos[2] - dz / l * 2.5], 0.5); cam = [back[0], back[1] + 1.15, back[2]];
          const far = ride(s.u + 0.07); look = mix3([far[0], far[1] - 1.2, far[2]], [s.pos[0] + dx / l * 8, s.pos[1] - 4.4, s.pos[2] + dz / l * 8], 0.5);
          if (g.rand() < dt * 3) g.fx('splash', { pos: [s.pos[0] + dx / l, s.pos[1] - 0.8, s.pos[2] + dz / l], y: s.pos[1] - 0.8, scale: 0.7 });
        } });
      g.cam.handheld = 0; await g.fadeOut(0.3);
    } },

    { id: 'rescue', title: 'The sump', film: [2068, 2103], set: 'tr-drain', async run(g) {
      const neo = posed(g, 'neo:pod', 'mouth', 'fall', { fx: { wet: 1 } }); g.music('tension', { level: 0.7 });
      await cut(g, async () => {
        shot(g, [8, 3, 206], [0, 5, 190], 2, [7, 2, 205], 55);
        await g.leap(neo, [0, -1.5, 194], D(g, 1.4), { arc: 2, stay: true });
        g.fx('splash', { pos: [0, 0, 194], scale: 4 }); g.sfx('splash'); shake(g, 0.4);
        neo.place([0, -4, 198, 0]); neo.pose('tread');
      }, { keepCamera: true });
      ch(g, { under: 1 }); const bub = g.emit('bubbles', { pos: [0, -4, 199], size: [6, 7, 6], count: 400, speed: 1.2 });
      g.cam.drive(c => { c.pos = [2.2, Math.min(-0.4, neo.pos[1] + 1.0), neo.pos[2] + 3]; c.look = neo.chest; c.fov = 60; });
      // Swim up: each stroke lifts, the current drags down.
      await act(g, { kind: 'swim', max: 40, state: { y: -TUNE.swimDepthM, air: 1, title: 'Swim for the surface', sub: g => `Stroke with ${keyName(g)}`, gauges: [{ label: 'Surface', v: 0 }, { label: 'Breath', v: 1, color: '#8cf' }], vy: 0 },
        update(s, dt, g, inp) {
          if (hit(inp)) { s.vy += TUNE.swimStrokeM * 3 * (g.quick ? 3 : 1); g.sfx('splash', { vol: 0.3 }); }
          if (held(inp)) s.vy += dt * 2;
          s.vy = damp(s.vy, -TUNE.swimSinkMps, 2.5, dt); s.y = clamp(s.y + s.vy * dt, -6, 0);
          s.air = Math.max(0.05, s.air - dt / 30); g.grade({ vignette: 1 - s.air * 0.6 });
          neo.pos[1] = s.y - 1.4; s.gauges[0].v = 1 + s.y / TUNE.swimDepthM; s.gauges[1].v = s.air; s.gauges[1].color = s.air < 0.3 ? RED : '#8cf';
          if (s.y >= 0) return 'up';
        },
        bot(s, inp) { const k = Math.floor(s.t * 6); if (k !== s.k) { s.k = k; inp.tap('attack'); } } });
      ch(g, { under: 0 }); bub.stop(); g.grade({ vignette: 0.2 }); neo.pos = [0, -1.4, 200];
      g.fx('splash', { pos: [0, 0, 200], scale: 2 }); g.sfx('breath');
      shot(g, [1.5, 0.5, 202.5], neo.eye, 0, null, 45);
      await g.say('swim.1');
      const claw = g.prop('claw');
      await cut(g, async () => {
        ch(g, { lights: 1 }); g.sfx('engine'); g.music('resolve', { level: 0.6 });
        await shot(g, [1, 0.4, 201], [0, 16, 200], D(g, 2), [1.2, 0.3, 201.5], 60);
        claw.show(true); claw.state = 1;
        await claw.to({ pos: [0, -1, 200] }, D(g, 1.2), t => t * t);
        g.fx('splash', { pos: [0, 0, 200], scale: 4 }); g.sfx('splash');
      }, { keepCamera: true });
      await g.tween(D(g, 1), u => { neo.pos[1] = -1.4 - u * 2; claw.pos[1] = -1 - u * 1.5; });
      ch(g, { under: 1 }); const bub2 = g.emit('bubbles', { pos: [0, -3, 200], size: [4, 5, 4], count: 300, speed: 1.2 }); shot(g, [3, -2.5, 203], [0, -2.5, 200], 0, null, 50);
      await timing(g, { n: 1, title: 'Grab the harness', label: 'Reach', sweep: 1.6, window: 0.3 });
      claw.to({ state: 0 }, 0.4); g.sfx('lock'); g.say('catch.1', { wait: false, vo: true });
      await cut(g, async () => {
        neo.pose('hang');
        await g.until(() => !g.line, 3);
        ch(g, { under: 0, lift: 1 }); bub2.stop();
        // From the water, looking up: Neo hangs dark against the bright square of the hatch.
        // He trails back from the grip so his whole length crosses the light.
        const lean = -0.6, yaw = 0.6; neo.pitch = lean; neo.yaw = yaw;
        const hy = 2 * Math.cos(lean), hz = 2 * Math.sin(lean), ox = Math.sin(yaw) * hz * 0.5, oz = Math.cos(yaw) * hz * 0.5;
        const lift = u => { const y = lerp(5.5, 13.5, u); claw.pos = [ox, y, 200 + oz]; neo.pos = [-ox, y + 0.1 - hy, 200 - oz]; };
        lift(0);
        g.cam.drive(c => { const y = claw.pos[1], k = clamp((y - 5.5) / 8, 0, 1); c.pos = [lerp(0.3, 0.2, k), 0.6, 200 + lerp(0.45, 0.3, k)]; c.look = [0, lerp(y, 17, 0.45), 200]; c.fov = lerp(56, 36, k); c.roll = 0.35; c.aperture = 0; });
        g.sfx('servo');
        await g.tween(D(g, 4), lift, t => t);
        await g.fadeOut(0.6, [1, 1, 1]); neo.pitch = 0;
      }, { keepCamera: true });
    } },

    { id: 'welcome', title: 'Welcome', film: [2103, 2121], set: 'tr-infirmary', async run(g) {
      const neo = posed(g, 'neo:pod', [10, 2.5, 0, 0], 'hang', { fx: { wet: 1 } });
      const trin = npc(g, 'trinity:ship', 'bay_a'), doz = npc(g, 'dozer:ship', 'bay_b'), mor = npc(g, 'morpheus:ship', 'bay_c'), tank = npc(g, 'tank:ship', 'bay_d');
      for (const a of [trin, doz, mor, tank]) a.turn(neo, true);
      ch(g, { winch: 1 }); g.music('sorrow', { level: 0.4 }); g.cam.handheld = 0.8;
      await cut(g, async () => {
        shot(g, [12.5, 1.2, 3], [10, 2.5, 0], 3, { pos: [12.2, 1.4, 2.6], look: [10, 1, 0] }, 50, { tall: { keep: [neo, trin, doz], pull: 2.5 } });
        g.sfx('servo'); trin.anim('reach'); doz.anim('reach');
        await g.tween(D(g, 2.5), u => { neo.pos[1] = lerp(2.5, 0, u); ch(g, { winchY: neo.pos[1] + 2.0 }); });
      }, { keepCamera: true });
      neo.pose('kneel'); ch(g, { winch: 0 });
      await g.qte({ kind: 'press', label: 'Take her hand', window: 3 });
      trin.pose('kneel'); trin.mode = 'fixed';
      await cut(g, async () => {
        await talk(g, 'catch.2', { kind: 'close' });
        g.grade({ blur: blur(0.25), vignette: 0.6 });
        mor.walk([10, 0, 1.1, Math.PI]); await W(g, 0.6); mor.stop(); mor.turn(neo, true); mor.pose('kneel'); mor.mode = 'fixed';
        cover(g, neo, mor, 'close', { dur: 2 }); await W(g, 1.2);
        await talk(g, 'welcome', { kinds: ['close', 'ecu'], with: 'neo', cover: { angle: 0.3, lead: 0.12 } });
        g.grade({ blur: blur(1) }); await g.fadeOut(1.5);
      }, { keepCamera: true });
    } },
  ],
};
