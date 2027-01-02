import lines from './lines/adams-street.js';
import { begin, hold, q, hero, scene, seat, stand, npc, shot, cover, reply, explore, cut, reveal, chatter, drive, ride, onProp, lerp, thunder, frame, bend, unbend, still, clipOr, fitFov, aspectOf, lens, damp } from './lib.js';
import { overlay, extract, swipe, tap, attend, spots } from './play.js';
import { SEATS } from './sets/bridge.js';

const PI = Math.PI;
const HOME = { key: 0.7, rim: 1.1, color: '#d0e8d0', rimColor: '#70d0c0', lamps: [{ from: [-0.5, 2.6, 0.5], at: [-2.6, 1.6, 2.6], k: 1.5, angle: 0.6, soft: 1, color: '#70c0a0', only: 'world' }] };
const RAIN = { key: 0.45, rim: 1.0, color: '#b8e0d8', rimColor: '#60e0c8', spec: 0.15 };
const CABIN = { key: 0.42, rim: 0.8, color: '#c0e4dc', rimColor: '#60d8c8', spec: 0.12, ang: 55 };
const LIT = { key: 0.4, rim: 0.6, color: '#ffe0c0', rimColor: '#70d8d0', spec: 0.12, el: 40 };

// Everyone in the car. Neo sits rear right, beside the kerb door.
function cabin(g, o = {}) {
  const car = g.prop('car'); if (o.at) car.set({ pos: o.at.slice(0, 3), yaw: o.at[3] });
  const neo = o.asTrin ? npc(g, 'neo', 'neo:casual', [0, 0, 0]) : hero(g, 'neo:casual', [0, 0, 0], { control: 'none' });
  const tr = o.asTrin ? hero(g, 'trinity', [0, 0, 0], { control: 'none' }) : npc(g, 'trinity', 'trinity', [0, 0, 0]);
  const ap = npc(g, 'apoc', 'apoc', [0, 0, 0], { base: 'sit_drive' }), sw = npc(g, 'switch', 'switch', [0, 0, 0], { base: 'sit', held: { handR: 'pistol' } });
  neo.pose('sit'); tr.pose('sit'); neo.effect('wet', 0.5);
  for (const a of [neo, tr, ap, sw]) { a.data.fidget = false; a.data.glance = false; a.solid = false; }
  const seats = [[ap, SEATS.driver], [sw, [-0.42, 0.16, 0.32], 2.95], [tr, [0.55, 0.07, -1.0], -0.55], [neo, [-0.55, 0.07, -1.0], 0.55]];
  const stop = ride(g, car, seats); sw.aim = { to: neo.chest, w: 1 }; sw.data.gestures = false;
  g.every(() => { if (sw.aim) sw.aim.to = neo.at(0, 1.32, 0); });
  const P = (x, y, z) => onProp(car, [x, y, z]);
  // Camera fixed in the car's frame.
  const cam = (from, to, fov = 50, span = 0) => g.cam.drive(c => { c.pos = P(...from); c.look = P(...to); const d = Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]); c.fov = span ? fitFov(fov, span, d, aspectOf(g)) : fov; c.roll = 0; c.aperture = lens(0.3, d, fov); });
  // Coverage from inside the cabin: the lens stays under the roof and between the doors.
  const on = (a, from, h, x = {}) => (s, b, i, d) => frame(g, a, 'mcu', { at: P(...from), h, y: 0.28, dur: (d || 3) + 1, soft: 0.22, ...x });
  const map = {
    neo: on(neo, [0.42, 1.36, -0.42], 0.5, { x: 0.18, hide: [tr] }),
    trinity: on(tr, [-0.42, 1.33, -0.42], 0.48, { x: -0.18, hide: [neo] }),
    switch: on(sw, [-0.15, 1.38, -0.85], 0.6, { x: -0.12, y: 0.36, hide: [neo], light: { key: 0.22, rim: 0.5 }, tall: { at: P(-0.3, 1.4, -0.95), x: 0, y: 0.3, span: 0.62 } }),
    apoc: on(ap, [-0.2, 1.38, -0.6], 0.6),
    wide: () => cam([0.0, 1.45, 0.15], [0, 1.18, -1.0], 64, 1.5),
  };
  return { car, neo, tr, ap, sw, seats, stop, P, cam, map, on };
}

// Neo stretched back along the rear bench, Trinity perched beside his knees with the extractor.
function recline(g, C) {
  const { neo, tr, seats, P } = C;
  neo.wear('shirtless'); neo.effect('wet', 0); neo.effect('sweat', 0.4);
  seats[3][1] = [-0.12, 0, -1.0]; seats[3][2] = PI / 2; neo.pose(clipOr(g, 'lie_chair', 'lie')); neo.data.seat = 0.52; still(neo);
  bend(neo, { reach: { legL: { at: P(0.5, 0.4, -0.85), elbow: [0, 1, 0.3] }, legR: { at: P(0.42, 0.38, -0.5), elbow: [0, 1, 0.3] }, L: { at: P(-0.42, 0.6, -1.24) }, R: { at: P(-0.36, 0.6, -0.74) } } });
  seats[2][1] = [0.3, 0.1, -0.95]; seats[2][2] = -1.75; tr.pose('sit'); still(tr); tr.look(neo);
  bend(tr, { hold: 1, add: { spine: [14, 0, 0], chest: [6, 0, 0] }, reach: { R: { at: P(0.0, 0.95, -0.95), elbow: [0.8, -1, 0] }, L: { at: P(0.0, 1.0, -0.9), elbow: [-0.8, -1, 0] } } });
  tr.hands.R = tr.hands.L = 'grip';
}
// A point on the extractor, given its placement.
function onEx([x, y, z], [rx, ry]) {
  return ([a, b, c]) => { const y1 = b * Math.cos(rx) - c * Math.sin(rx), z1 = b * Math.sin(rx) + c * Math.cos(rx); return [x + a * Math.cos(ry) + z1 * Math.sin(ry), y + y1, z - a * Math.sin(ry) + z1 * Math.cos(ry)]; };
}

export default {
  id: 'adams-street', lines, sets: ['awk-apartment', 'awk-bridge', 'awk-street'], cast: ['neo:casual', 'neo:shirtless', 'trinity', 'switch', 'apoc', 'civilian:old'], fx: ['rain', 'electric', 'splash'], clips: ['wake', 'lie_chair', 'spasm'],
  beats: [
    { id: 'wake', title: 'Only a dream', film: [1295, 1356], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '', mood: HOME, house: 1.8 }); g.music('none');
      const neo = seat(hero(g, 'neo:casual', 'bed', { control: 'none' }), 'bed', 'lie'); neo.effect('sweat', 0.7); neo.emote('fear', 0.7); still(neo);
      neo.anim('wake', { hold: true, from: 1.9 });
      frame(g, neo, 'ms', { ang: 50, el: 8, h: 1.0, x: -0.1, y: 0.38, track: 4 });
      const B = bend(neo, { reach: { R: { part: 'mouth', off: [0.02, -0.03, 0.06], w: 0 } }, hand: { R: { dir: [-0.3, 1, -0.3], palm: [0, 0, -1] } } });
      await swipe(g, { label: 'Push up to feel for your mouth', dir: [0, 1], sec: 0.7, sfx: 'breath', onStep: v => { B.reach.R.w = v; } });
      B.reach.R.w = 1; await hold(g, 0.5);
      B.reach = { R: { part: 'belly', off: [0.03, 0, 0.05] }, L: { part: 'belly', off: [-0.05, -0.04, 0.05] } }; B.hand = null; B.add = { head: [25, 0, 0] };
      await hold(g, 0.6); unbend(neo); neo.emote('neutral');
      await scene(g, () => g.say('wake.1'), { keep: true });
      const ph = g.prop('phone'), p = ph.pos;
      const ring = g.every(dt => { st.r = (st.r || 0) - dt; if (st.r <= 0) { st.r = 2.4; g.sfx('phone_ring', { pos: ph.pos }); } }); st.ring = 1;
      await scene(g, async () => { g.music('mystery', { level: 0.3 }); await shot(g, [p[0] + 0.25, 1.45, 1.3], [p[0], 0.96, p[2]], { fov: 34, dur: q(g, 2.6), to: { pos: [p[0] + 0.12, 1.2, 2.05] }, span: 0.5 }); });
      neo.stopAnim(); stand(neo, 'bedside'); neo.data.fidget = neo.data.glance = neo.data.gestures = undefined;
      await g.interact('phone', 'Answer', { text: 'Answer the phone', r: 1.5, sfx: 'phone_pickup' }); ring(); st.ring = 0;
      g.control('none'); neo.place([-1.15, 0, 1.75, PI * 0.85]); neo.hold('handset'); neo.pose('phone_talk'); st.offHook = 1; still(neo);
      // One off-centre close-up that creeps in while he listens.
      const listen = (h, d, to) => frame(g, neo, 'cu', { ang: 22, h, x: 0.35, y: 0.2, dur: d, to: { h: to } });
      await scene(g, async () => { listen(0.55, 16, 0.46); await g.talk(['call.1', 'call.2', 'call.3'], { cam: false }); }, { keep: true });
      // His eyes wander the dark room while the voice goes on.
      neo.show(false);
      await attend(g, { eye: [-1.15, 1.7, 1.8], at: [-1.3, 1.1, -2.3], fov: 50, lines: ['call.4'], min: 5, label: 'Listen. Look around the room', spots: [
        { at: [-1.3, 1.0, -2.37], label: 'The dead monitors', text: 'Every screen is dark. You do not remember switching them off.' },
        { at: [1.8, 1.3, 2.8], label: 'The front door', text: 'The chain is still on. Whoever took you did not need the door.' },
        { at: [-3.4, 1.7, 0.9], label: 'The blinds', text: 'A black car idles across the street. Or it is only a shadow.' },
      ] });
      neo.show();
      await scene(g, async () => { listen(0.46, 6, 0.42); await g.say('call.5'); }, { keep: true });
      if (await reply(g, [['meet.1', 0], ['meet2.1', 1]], { who: neo })) { await g.say('meet2.2'); await g.say('meet.1'); }
      await scene(g, async () => { listen(0.42, 6, 0.36); await g.say('where.1'); g.sfx('phone_hangup'); neo.emote('sleep', 0.6); await hold(g, 1.2); await g.fadeOut(q(g, 0.6)); }, { keep: true });
    } },

    { id: 'bridge', title: 'Adams Street bridge', film: [1356, 1375], set: 'awk-bridge', async run(g) {
      const st = begin(g, { mood: RAIN }); g.music('noir', { level: 0.4 });
      const neo = hero(g, 'neo:casual', [-7.2, 0, 44, PI], { outdoor: true }); neo.effect('wet', 1);
      const w = npc(g, 'watcher', 'civilian:old', 'watcher', { seed: 9 }); w.look(neo); w.turn(neo);
      await scene(g, async () => { reveal(g, 0.8); thunder(g); neo.show(false); await shot(g, [0, 1.2, 12], [0, 2.5, -16], { fov: 55, dur: q(g, 3), to: { pos: [0, 1.4, 9] }, aperture: 'wide' }); }); neo.show();
      const mutter = chatter(g, [1, 'street.1']);
      await explore(g, { at: 'wait', label: 'Wait under the bridge', text: 'Wait under the Adams Street bridge', r: 2.5, autoExtras: 0 }, {
        watcher: { at: [5, 0, 40], label: 'Look at the stranger', text: 'When you look again, the doorway is empty.', r: 3.5, fn: () => { w.show(false); g.sfx('glitch', { vol: 0.4 }); } },
        alley: { at: [-8, 0, 30], label: 'Look up at the windows', line: 'street2', r: 2 },
      });
      await mutter.cancel();
      const car = g.prop('car');
      let tr;
      await scene(g, async () => {
        neo.place('wait'); g.control('none'); st.lights = 1; g.sfx('engine');
        car.set({ pos: [-3.6, 0, -50], yaw: 0 });
        shot(g, [3, 1.0, 13], [-3, 1.2, -16], { fov: 45, aperture: 'wide' });
        const go = drive(g, car, [[-3.6, 0, 2.9]], 13, { stop: true, brake: 18 });
        await hold(g, 2.2); neo.look(car); frame(g, neo, 'mcu', { ang: 12, h: 0.62, x: -0.15, y: 0.25, dur: 3, light: { key: 0.8, rim: 1.5, ang: 35, el: 30 } }); await go; neo.look(null);
        tr = npc(g, 'trinity', 'trinity', [0, 0, 0], { base: 'sit' }); ride(g, car, [[tr, [-0.3, 0.07, -1.0], -1.3]]);
        const ap = npc(g, 'apoc', 'apoc', [0, 0, 0], { base: 'sit_drive' }); ride(g, car, [[ap, SEATS.driver]]);
        g.sfx('car_door'); frame(g, tr, 'ms', { at: onProp(car, [-2.2, 1.38, -0.75]), h: 0.75, y: 0.3, hide: [neo], light: { key: 0.9, rim: 1.3, ang: 30 } });
        await g.tween(0.6, u => { st.door = u; });
        await g.say('pickup.1');
      }, { keep: true });
      await tap(g, 'Get in the car', { sfx: 'cloth' });
      await scene(g, async () => {
        neo.show(false); await g.tween(0.4, u => { st.door = 1 - u; }); g.sfx('car_door');
        shot(g, [2, 1.3, 12], [-3, 1.5, -16], { fov: 50, aperture: 'wide' });
        car.set({ pos: [-3, 0, 8], yaw: PI });
        drive(g, car, [[-2, 0, -60]], 12, { from: 2 }); await hold(g, 3.2); await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },

    { id: 'car', title: 'Our way or the highway', film: [1375, 1439], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1, mood: CABIN }); g.music('tension', { level: 0.4 });
      const C = cabin(g, { at: g.anchor('road') }), { neo, tr, sw, ap, map, P } = C, o = { pair: [neo, tr] };
      // Neo with the barrel in the foreground.
      const gun = C.on(neo, [0.04, 1.3, 0.3], 0.8, { x: 0.3, y: 0.3, soft: 0.3, hide: [tr] });
      await scene(g, async () => {
        reveal(g, 0.4); map.wide(); neo.look(sw); await hold(g, 1); g.sfx('cock');
        neo.look(P(0.2, 1.35, 0.2)); await cover(g, ['car.1'], { neo: gun }, { ...o, look: false }); await cover(g, ['car.2', 'car.3', 'car.4'], map, o);
      }, { keep: true });
      // Take stock of the company he is keeping.
      neo.show(false); st.lit = { who: 'switch', ...CABIN, key: 0.2, rim: 0.5 };
      await attend(g, { eye: P(-0.5, 1.38, -0.95), at: sw, fov: 55, lines: ['car.5'], min: 5, label: 'Take stock of your company', spots: [
        { at: P(-0.4, 1.22, -0.25), label: 'The pistol', text: 'Chrome, cocked, and very steady.', r: 0.14 },
        { at: ap, label: 'The driver', text: 'He watches you in the mirror and says nothing.', r: 0.14 },
        { at: tr, label: 'Trinity', text: 'She has not looked at the gun once. Only at you.', r: 0.16 },
      ] });
      neo.show(); st.lit = null;
      await scene(g, async () => {
        await cover(g, ['car.6', 'car.7'], map, o);
        g.sfx('skid', { vol: 0.6 }); st.inside = 0; C.cam([-4.5, 0.7, -8], [0, 0.8, 0], 38, 5);
        await g.tween(1.4, u => { st.speed = 11 * (1 - u); });
      }, { keep: true });
      st.speed = 0; st.stopped = 1; st.inside = 1;
      await scene(g, async () => {
        await cover(g, 'ultimatum', map); map.neo(0, 0, 0, 2); await g.say('leave.1');
        g.sfx('car_door'); await g.tween(0.6, u => { st.door = u; });
      }, { keep: true });
      const road = () => C.cam([-1.6, 1.25, -0.6], [-4, 1.3, 40], 45);
      for (;;) {
        await scene(g, async () => { await cover(g, ['stay.1', 'stay.2'], map, o); neo.show(false); road(); await g.say('stay.3'); neo.show(); map.trinity(0, 0, 0, 3); await g.say('stay.4'); }, { keep: true });
        // From the kerb: Trinity waiting inside, the long wet road beyond the open door.
        neo.show(false);
        frame(g, tr, 'ms', { at: P(-1.75, 1.3, -0.55), h: 0.95, y: 0.4, x: 0.1, soft: 0.2, dur: 8, light: { key: 0.55 } }); tr.look(P(-1.6, 1.3, -0.6));
        const v = await g.choose([{ text: 'Close the door and stay', value: 'stay' }, { text: 'Walk away down that road', value: 'go' }], { prompt: 'Rain hammers the empty road' });
        tr.look(null);
        if (v === 'stay') break;
        await scene(g, async () => { await g.fadeOut(q(g, 0.8)); overlay(g, 'card', { text: 'The road you know', sub: 'Some choices only lead back.' }); await g.say('gone.1'); await hold(g, 1.5); g.screen(null); await reveal(g, 0.5); }, { keep: true });
      }
      g.score(100);
      C.cam([-0.1, 1.4, -0.3], [-1.7, 1.0, -1.15], 62, 1.4);
      await swipe(g, { label: 'Pull down to shut the door', dir: [0, -1], sec: 0.5, sfx: 'cloth', onStep: v => { st.door = 1 - v; } });
      st.door = 0; g.sfx('car_door'); g.shake(0.1); neo.show(); map.wide();
      await g.tween(1, u => { st.speed = 11 * u; });
    } },

    { id: 'extract', title: 'Extraction', film: [1439, 1483], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1, mood: CABIN }); g.music('tension', { level: 0.5 });
      const C = cabin(g, { at: g.anchor('road'), asTrin: true }), { neo, tr, sw, ap, map, P } = C, ex = g.prop('extractor');
      g.banner('Trinity', 'Get the tracker out of him');
      sw.hold(null); sw.aim = null; C.seats[1][2] = 2.3;
      await scene(g, async () => {
        await cover(g, ['lights.1'], map);
        bend(ap, { now: 0, reach: { R: { at: P(0.05, 1.55, -0.45) } } }); await hold(g, 0.4); g.sfx('click'); st.dome = 1; st.mood = LIT; unbend(ap);
        await cover(g, ['lights.2'], map);
        // Trinity brings the device up from the floor.
        g.sfx('cloth'); recline(g, C);
        ex.set({ pos: P(-0.16, 0.95, -0.9), rot: [0.5, -1.75, 0], visible: true });
        C.cam([-0.55, 1.3, -0.25], [0.05, 1.08, -0.9], 48, 0.9); st.lit = { who: 'trinity', ...LIT, world: true }; g.sfx('servo'); await hold(g, 1.0); st.lit = null;
        const trc = C.on(tr, [-0.5, 1.3, -0.4], 0.6, { x: 0.15, y: 0.3, hide: [neo] });
        await cover(g, ['lights.3', 'lights.4'], { neo: C.on(neo, [0.05, 1.4, -0.4], 0.5, { x: 0.15, hide: [tr] }), trinity: trc });
      }, { keep: true });
      ex.set({ pos: P(-0.3, 0.8, -1.0), rot: [1.0, -PI / 2, 0] }); st.press = 0.01;
      // Over the device, with his face beyond it. The instrument panel takes the right of a wide screen and the foot of an upright one.
      frame(g, neo, 'ms', { part: 'navel', off: [0, 0.08, -0.12], at: P(0.05, 1.36, -0.2), h: 0.86, x: aspectOf(g) < 1.6 ? -0.15 : -0.3, y: -0.15, span: 0.8, soft: 0.15, tall: { at: P(0.2, 1.45, -0.3), h: 1.1, x: 0, y: 0.22, span: 0.85 }, light: { ...LIT, key: 0.5, world: true } });
      await swipe(g, { label: 'Push down to seat the extractor', dir: [0, -1], sec: 0.6, sfx: 'servo', color: '#7cc4ff', onStep: v => { st.press = Math.max(0.01, v); } });
      st.press = 1; g.sfx('goo', { vol: 0.5 });
      const calls = chatter(g, ['hunt.1'], { gap: 0.1 });
      let zap = 0;
      await extract(g, { talk: calls, onMove: () => calls.push('moving.1'), onLose: () => calls.swap(['lose.1', 'nolose.1']),
        onStep: (s, pull, dt) => { st.pull = s.p; st.needle = s.needle; st.pulling = pull; st.px = damp(st.px || 0, s.cx, 8, dt); st.py = damp(st.py || 0, s.cy, 8, dt); neo.emote(pull ? 'pain' : 'fear', 0.5 + s.p * 0.5); zap -= dt; if (pull && zap <= 0) { zap = 0.8; g.sfx('servo', { vol: 0.3 }); } } });
      st.pulling = false; await calls.cancel();
      await scene(g, async () => {
        C.on(tr, [-0.5, 1.3, -0.4], 0.5, { x: 0.15, hide: [neo] })(); await g.say('clear.1');
        frame(g, neo, 'ms', { part: 'chest', at: P(0.3, 1.35, -0.25), h: 0.95, span: 1.0, soft: 0.15, light: { ...LIT, key: 0.4 } });
        g.sfx('zap'); g.flash(0.3); g.shake(0.6); g.fx('electric', { pos: [...ex.pos], kind: 'crackle', scale: 0.5, dur: 1 });
        neo.anim('spasm'); if (neo.act) neo.act.w = 0.6; st.flicker = 1; await hold(g, 1.2); st.flicker = 0; ex.set({ state: 1 }); g.sfx('goo');
        await g.tween(q(g, 0.5), u => { st.press = Math.max(0.01, 1 - u); });
      }, { keep: true });
    } },

    { id: 'discard', title: 'Proof', film: [1483, 1510], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1, dome: 1, mood: LIT }); g.music('mystery', { level: 0.5 });
      const C = cabin(g, { at: g.anchor('road') }), { neo, tr, sw, map, P } = C, ex = g.prop('extractor'), bug = g.prop('bug');
      sw.hold(null); sw.aim = null; still(tr);
      // Held up between them, bell toward the roof and the gauge toward Neo.
      const at = [0.1, 1.38, -0.62], rot = [-1.2, 1.15], X = v => P(...onEx(at, rot)(v));
      ex.set({ pos: P(...at), rot: [rot[0], rot[1], 0], visible: true, state: 1 });
      bend(tr, { hold: 1, reach: { R: { at: X([0, -0.1, -0.28]), elbow: [0.6, -1, 0] } } }); tr.hands.R = 'grip';
      const mid = X([0, 0.03, -0.18]), from = P(-0.55, 1.3, -0.6);
      st.lit = { who: 'trinity', ...LIT, world: true, key: 0.3 };
      await scene(g, async () => { shot(g, from, mid, { fov: 44, aperture: 0.3, span: 0.36, dur: 1.2, to: { fov: 40 } }); }, { keep: true });
      shot(g, from, mid, { fov: 40, aperture: 0.3, span: 0.36 });
      await spots(g, { label: 'Look closer. Select with {interact}', need: 2, sfx: 'goo', spots: [
        { at: X([0, 0, -0.07]), r: 0.22, label: 'Something alive in the glass', text: 'Metal legs, a red eye. It was inside you an hour ago.' },
        { at: X([0, 0.085, -0.25]), r: 0.18, label: 'The gauge', text: 'The needle is still twitching.' }] });
      st.lit = null;
      await scene(g, async () => { neo.emote('fear'); await cover(g, 'real', { ...map, neo: (a, b, i, d) => { ex.show(false); C.on(neo, [0.3, 1.36, -0.5], 0.46, { x: 0.15, hide: [tr], to: { h: 0.38 } })(a, b, i, d); } }, { pair: [neo, tr] }); ex.show(); }, { keep: true });
      await scene(g, async () => {
        map.trinity(0, 0, 0, 2); await g.say('real2.1'); ex.show(false); unbend(tr, true); tr.hands.R = null;
        st.speed = 0; st.inside = 0; st.dome = 0; C.stop(); g.ambience('rain');
        bug.set({ pos: [202, 0.5, -3], visible: true, state: 0.2, rot: [0, 1.9, 0] });
        shot(g, [202.3, 0.16, -3.4], [202, 0.06, -3.0], { fov: 36, aperture: 0.3, span: 0.4 });
        await bug.to({ pos: [202, 0.03, -3] }, 0.3, t => t * t); g.sfx('impact_metal', { vol: 0.5 }); g.fx('splash', { pos: [202, 0, -3], scale: 0.3 });
        drive(g, C.car, [[200, 0, 80]], 14, { from: 8 });
        await bug.to({ state: 0 }, q(g, 2.5));
        await cut(g, 'awk-street', { variant: 'lafayette' }); begin(g);
        reveal(g, 0.6); thunder(g, 0.7);
        await shot(g, [-9, 1.0, -4], [0, 6, 9], { fov: 60, roll: 0.3, dur: q(g, 3.2), to: { pos: [-8, 1.0, -3], look: [0, 16, 10], roll: 0.45 }, aperture: 'wide' });
        await g.fadeOut(q(g, 0.6));
      }, { keep: true });
    } },
  ],
};
