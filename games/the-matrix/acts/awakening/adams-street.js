import lines from './lines/adams-street.js';
import { begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, explore, qte, cut, reveal, chatter, bark, follow, drive, ride, onProp, lerp, clamp, camSet, thunder } from './lib.js';
import { overlay, holdFill, extract, lookAround } from './play.js';
import { SEATS } from './sets/bridge.js';

// Everyone in the car. Neo sits rear right, beside the kerb door.
function cabin(g, o = {}) {
  const car = g.prop('car'); if (o.at) car.set({ pos: o.at.slice(0, 3), yaw: o.at[3] });
  const neo = o.asTrin ? npc(g, 'neo', 'neo:casual', [0, 0, 0]) : hero(g, 'neo:casual', [0, 0, 0], { control: 'none' });
  const tr = o.asTrin ? hero(g, 'trinity', [0, 0, 0], { control: 'none' }) : npc(g, 'trinity', 'trinity', [0, 0, 0]);
  const ap = npc(g, 'apoc', 'apoc', [0, 0, 0], { base: 'sit_drive' }), sw = npc(g, 'switch', 'switch', [0, 0, 0], { base: 'sit', held: { handR: 'pistol' } });
  neo.pose('sit'); tr.pose('sit'); neo.effect('wet', 0.8);
  const seats = [[ap, SEATS.driver], [sw, SEATS.passenger, 2.3], [tr, SEATS.rearL, -0.7], [neo, SEATS.rearR, 0.7]];
  const stop = ride(g, car, seats); sw.aim = { to: neo.chest, w: 1 };
  g.every(() => { if (sw.aim) sw.aim.to = neo.at(0, 1.0, 0); });
  const P = (x, y, z) => onProp(car, [x, y, z]);
  // Camera fixed in the car's frame.
  const cam = (from, to, fov = 50) => g.cam.drive(c => { c.pos = P(...from); c.look = P(...to); c.fov = fov; c.roll = 0; c.aperture = 0.4; });
  const map = { neo: () => cam([0.45, 1.2, -0.35], [-0.48, 1.15, -0.85], 48), trinity: () => cam([-0.45, 1.2, -0.35], [0.48, 1.12, -0.85], 48), switch: () => cam([-0.1, 1.2, -1.0], [-0.45, 1.12, 0.25], 50), wide: () => cam([0.05, 1.25, 0.75], [0, 1.0, -0.9], 62) };
  return { car, neo, tr, ap, sw, seats, stop, P, cam, map };
}

export default {
  id: 'adams-street', lines, sets: ['awk-apartment', 'awk-bridge', 'awk-street'], cast: ['neo:casual', 'trinity', 'switch', 'apoc', 'civilian:old'], fx: ['rain', 'electric', 'splash'],
  beats: [
    { id: 'wake', title: 'Only a dream', film: [1295, 1356], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '' }); g.music('none');
      const neo = seat(hero(g, 'neo:casual', 'bedsit', { control: 'none' }), 'bedsit', 'sit'); neo.effect('sweat', 0.7);
      shotOn(g, neo, [0.4, 0, 1.4], { fov: 40 });
      await holdFill(g, { label: 'Hold {interact} to check that your mouth is still there', sec: 0.8, sfx: 'breath' });
      neo.anim('look_hands'); await g.say('wake.1');
      const ph = g.prop('phone');
      const ring = g.every(dt => { st.r = (st.r || 0) - dt; if (st.r <= 0) { st.r = 2.4; g.sfx('phone_ring', { pos: ph.pos }); } }); st.ring = 1;
      await scene(g, async () => { g.music('mystery', { level: 0.3 }); await shot(g, [ph.pos[0] + 0.2, 1.5, 1.2], [ph.pos[0], 0.95, ph.pos[2]], { fov: 35, dur: q(g, 2.6), to: { pos: [ph.pos[0] + 0.1, 1.2, 1.95] } }); });
      stand(neo, 'bedside');
      await g.interact('phone', 'Answer', { text: 'Answer the phone', r: 1.5, sfx: 'phone_pickup' }); ring(); st.ring = 0;
      g.control('none'); neo.place([-1.1, 0, 1.7, Math.PI * 0.8]); neo.hold('handset'); neo.pose('phone_talk');
      await scene(g, async () => { shotOn(g, neo, [0.35, 0, 1.0], { fov: 32, look: [0.18, -0.03, 0], dur: 25, push: 0.2 }); await g.talk('call', { cam: false }); }, { keep: true });
      if (await reply(g, [['meet.1', 0], ['meet2.1', 1]])) { await g.say('meet2.2'); await g.say('meet.1'); }
      await scene(g, async () => { await g.say('where.1'); g.sfx('phone_hangup'); neo.emote('sleep', 0.6); await hold(g, 1.2); await g.fadeOut(q(g, 0.6)); }, { keep: true });
    } },

    { id: 'bridge', title: 'Adams Street bridge', film: [1356, 1375], set: 'awk-bridge', async run(g) {
      const st = begin(g); g.music('noir', { level: 0.4 });
      const neo = hero(g, 'neo:casual', 'start', { outdoor: true }); neo.effect('wet', 1);
      const w = npc(g, 'watcher', 'civilian:old', 'watcher', { seed: 9 }); w.look(neo); w.turn(neo);
      await scene(g, async () => { reveal(g, 0.8); thunder(g); await shot(g, [0, 1.2, 12], [0, 2.5, -16], { fov: 55, dur: q(g, 3), to: { pos: [0, 1.4, 9] } }); });
      chatter(g, [1, 'street.1']);
      await explore(g, { at: 'wait', label: 'Wait under the bridge', text: 'Wait under the Adams Street bridge', r: 2.5, autoExtras: 0 }, {
        watcher: { at: [-4, 0, 40], label: 'Look at the stranger', text: 'When you look again, the doorway is empty.', r: 3, fn: () => { w.show(false); g.sfx('glitch', { vol: 0.4 }); } },
        alley: { at: [8, 0, 30], label: 'Look up at the windows', line: 'street2', r: 2 },
      });
      const car = g.prop('car');
      await scene(g, async () => {
        neo.place('wait'); g.control('none'); st.lights = 1; g.sfx('engine');
        car.set({ pos: [3.6, 0, -50], yaw: 0 });
        shot(g, [-3, 1.0, 13], [3, 1.2, -16], { fov: 45 });
        await drive(g, car, [[3.6, 0, 2.9]], 13, { stop: true, brake: 18 });
        const tr = npc(g, 'trinity', 'trinity', [0, 0, 0], { base: 'sit' }); ride(g, car, [[tr, SEATS.rearL, -1.2]]);
        const ap = npc(g, 'apoc', 'apoc', [0, 0, 0], { base: 'sit_drive' }); ride(g, car, [[ap, SEATS.driver]]);
        g.sfx('car_door'); await g.tween(0.6, u => { st.door = u; });
        shot(g, onProp(car, [2.6, 1.3, -0.6]), onProp(car, [0.4, 1.1, -0.85]), { fov: 40 });
      }, { keep: true });
      // The kerb is on the car's left here, so Trinity leans across from the far side.
      await g.say('pickup.1');
      await g.interact(null, 'Get in the car');
      await scene(g, async () => {
        neo.show(false); await g.tween(0.4, u => { st.door = 1 - u; }); g.sfx('car_door');
        shot(g, [-2, 1.3, 12], [3, 1.5, -16], { fov: 50 });
        car.set({ pos: [3, 0, 8], yaw: Math.PI });
        drive(g, car, [[2, 0, -60]], 12, { from: 2 }); await hold(g, 3.2); await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },

    { id: 'car', title: 'Our way or the highway', film: [1375, 1439], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1 }); g.music('tension', { level: 0.4 });
      const C = cabin(g, { at: g.anchor('road') }), { neo, tr, sw, map } = C;
      await scene(g, async () => { reveal(g, 0.4); map.wide(); await hold(g, 1); g.sfx('cock'); await cover(g, 'car', map, { pair: [neo, tr] }); g.sfx('skid', { vol: 0.6 }); await g.tween(1.2, u => { st.speed = 11 * (1 - u); }); }, { keep: true });
      st.speed = 0; st.stopped = 1;
      await scene(g, async () => { C.cam([-5, 0.6, -7], [0, 0.8, 0], 40); await hold(g, 1.6); await cover(g, 'ultimatum', map); map.neo(); await g.say('leave.1'); g.sfx('car_door'); await g.tween(0.6, u => { st.door = u; }); }, { keep: true });
      for (;;) {
        C.cam([-0.3, 1.2, -0.7], [-6, 1.0, 14], 50);
        await scene(g, async () => { await cover(g, ['stay.1', 'stay.2'], map, { pair: [neo, tr] }); C.cam([-0.6, 1.25, -0.9], [-3, 1.0, 30], 45); await g.say('stay.3'); map.trinity(); await g.say('stay.4'); }, { keep: true });
        C.cam([-0.4, 1.25, -1.0], [-4, 1.0, 20], 55);
        const v = await g.choose([{ text: 'Close the door and stay', value: 'stay' }, { text: 'Walk away down that road', value: 'go' }], { prompt: 'Rain hammers the empty road' });
        if (v === 'stay') break;
        await g.fadeOut(q(g, 0.8)); overlay(g, 'card', { text: 'The road you know', sub: 'Some choices only lead back.' }); await g.say('gone.1'); await hold(g, 1.5); g.screen(null); await reveal(g, 0.5);
      }
      g.score(100); await g.tween(0.4, u => { st.door = 1 - u; }); g.sfx('car_door');
      await g.tween(1, u => { st.speed = 11 * u; });
    } },

    { id: 'extract', title: 'Extraction', film: [1439, 1483], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1 }); g.music('tension', { level: 0.5 });
      const C = cabin(g, { at: g.anchor('road'), asTrin: true }), { neo, tr, sw, map, P, seats } = C, ex = g.prop('extractor');
      g.banner('Trinity', 'Get the tracker out of him');
      await scene(g, async () => {
        await cover(g, ['lights.1'], map); g.sfx('click'); st.dome = 1;
        await cover(g, ['lights.2'], map);
        seats[3][1] = [-0.35, 0.55, -0.75]; seats[3][2] = -Math.PI / 2 + 0.3; neo.pose('lie'); neo.data.seat = 0; seats[2][1] = [0.55, 0.12, -0.55]; seats[2][2] = -1.6;
        ex.set({ pos: P(0.15, 0.85, -0.7), yaw: -Math.PI / 2, visible: true });
        C.cam([-0.1, 1.3, -0.2], [0.1, 0.85, -0.75], 50); g.sfx('servo');
        await cover(g, ['lights.3', 'lights.4'], { neo: map.wide, trinity: map.trinity });
      }, { keep: true });
      C.cam([0.5, 1.32, -0.3], [-0.2, 0.75, -0.85], 60);
      g.say('hunt.1', { wait: false });
      let zap = 0;
      await extract(g, { onMove: () => g.say('moving.1', { wait: false }), onLose: () => chatter(g, ['lose.1', 'nolose.1']),
        onStep: (s, pull, dt) => { st.pull = s.p; ex.pos = P(-0.05 + s.cx * 0.08, 0.82, -0.8 + s.cy * 0.08); neo.emote(pull ? 'pain' : 'fear', 0.5 + s.p * 0.5); zap -= dt; if (pull && zap <= 0) { zap = 0.8; g.sfx('servo', { vol: 0.3 }); } } });
      await scene(g, async () => {
        map.wide(); await g.say('clear.1'); g.sfx('zap'); g.flash(0.5); g.shake(0.6); g.fx('electric', { pos: [...ex.pos], kind: 'body', actor: neo });
        neo.anim('spasm'); st.flicker = 1; await hold(g, 1.2); st.flicker = 0; g.sfx('goo');
      }, { keep: true });
    } },

    { id: 'discard', title: 'Proof', film: [1483, 1510], set: 'awk-bridge', stage: { ambience: 'car' }, async run(g) {
      const st = begin(g, { speed: 11, lights: 1, inside: 1, dome: 1 }); g.music('mystery', { level: 0.5 });
      const C = cabin(g, { at: g.anchor('road') }), { neo, tr, sw, map, P } = C, ex = g.prop('extractor'), bug = g.prop('bug');
      sw.hold(null); sw.aim = null;
      ex.set({ pos: P(0.15, 1.0, -0.6), rot: [-1.2, 0, 0], visible: true, state: 1 });
      await scene(g, async () => { C.cam([-0.15, 1.1, -0.35], [0.15, 1.05, -0.6], 40); await hold(g, 1.6); neo.emote('fear'); await cover(g, 'real', map, { pair: [neo, tr] }); }, { keep: true });
      C.cam([-0.2, 1.2, -0.4], [0.15, 1.05, -0.6], 45);
      await holdFill(g, { label: 'Hold {interact} to look closer', sec: 1, sfx: 'goo', onStep: v => camSet(g, P(lerp(-0.2, 0.0, v), 1.15, lerp(-0.4, -0.5, v)), P(0.15, 1.08, -0.6), 40) });
      await scene(g, async () => {
        map.trinity(); await g.say('real2.1'); ex.show(false);
        st.speed = 0; st.inside = 0; st.dome = 0; C.stop(); g.ambience('rain');
        bug.set({ pos: [202, 0.03, -3], visible: true, state: 0.2, rot: [0, 0.6, 0] });
        shot(g, [202.25, 0.12, -2.7], [202, 0.05, -3], { fov: 40, aperture: 0.8 }); g.sfx('impact_metal', { vol: 0.5 }); g.fx('splash', { pos: [202, 0, -3], scale: 0.3 });
        drive(g, C.car, [[200, 0, 80]], 14, { from: 8 });
        await bug.to({ state: 0 }, q(g, 2.5));
        await cut(g, 'awk-street', { variant: 'lafayette' }); begin(g);
        reveal(g, 0.6); thunder(g, 0.7);
        await shot(g, [-9, 1.0, -4], [0, 6, 9], { fov: 60, roll: 0.3, dur: q(g, 3.2), to: { pos: [-8, 1.0, -3], look: [0, 16, 10], roll: 0.45 } });
        await g.fadeOut(q(g, 0.6));
      }, { keep: true });
    } },
  ],
};
