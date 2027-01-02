// 9. Ludicrous Speed.
import { scene, bridge, cab, cabin, planet, jolt, flight } from '../../core/blocking.js';
import { v3, vadd } from '../../core/util.js';

const jets = scene('jets', 'Secret hyperjets', 27, [1609, 1630], 'rv', async g => {
  g.music('chase');
  const { starr, barf } = cab(g), cover = cabin(g);
  await g.cut(async () => { g.screen({ kind: 'radar', mode: 'chase' }); g.sfx('beep'); await g.wait(1.2); await g.talk('jets', { cover, upto: 3 }); g.screen(null); });
  g.possess(barf, { control: 'none' }); g.cam.shot('cab');
  await g.play('steps', { text: 'Kick in the secret hyperjets', limit: 3, steps: [
    { label: 'Flip the secret switch', fn: () => barf.do('press') },
    { label: 'Prime the jets', button: 'b', sfx: 'ignite', fn: () => { barf.do('press'); g.rumble(1.5, 0.3, null); } },
    { label: 'Pull the lever', button: 'c', sfx: 'lever', fn: () => { barf.do('pullLever'); g.props.get('lever')?.tween({ on: 1 }, 0.3); } },
  ] });
  await g.chat('jets', { after: 3, cover, each: L => { if (L.id === 'jets.5') starr.hold('mic'); } });
});

const count = scene('count', 'Light speed is for turtles', 28, [1630, 1700], 'bridge', async g => {
  g.music('tension');
  const { crew, helmet, sandurz } = bridge(g);
  const e = g.outside('eagle', 'eagle5', 120, { yaw: 0, scale: 2 });
  await g.chat('count', { zip: async () => { g.cam.shot('window'); await g.warp(e); await g.wait(0.4); } });
  await g.chat('ludicrous', { gasp: async () => { g.sfx('gasp'); g.cam.shot('est'); g.react(crew, 'gasp', { face: helmet }); sandurz.do('gasp'); await g.wait(1); sandurz.hold('mic'); } });
  g.take(sandurz); sandurz.hold('mic');
  g.merch('m', g.free(g.at('mid', 4, -6)), 'Spaceballs: the plaid beach towel');
  const stops = [['console', 'Buckle every belt'], [g.free(g.at('crew3', 0, -1.5)), 'Shutter the galleria'], [g.free(g.at('crew6', 0, -1.5)), 'Postpone the circus'], [g.free(g.at('brake', 0, 1)), 'Secure the zoo animals']];
  await g.play('steps', { walk: true, time: 45, soft: true, text: 'Prepare the ship for ludicrous speed', steps: stops.map(([at, label], i) => ({ at, label, act: 'press', r: 2.5, sfx: 'intercom', fn: () => { g.bark('checklist.' + (i + 1), { force: true }); g.react(crew, 'saluteOnce'); } })) });
  await g.cut(async () => {
    sandurz.place('sandurz'); helmet.face(sandurz, true); sandurz.face(helmet, true);
    helmet.do('grab'); await g.say('checklist.5'); sandurz.hold(null); helmet.hold('mic');
  });
});

const go = scene('go', 'Ludicrous speed! Punch it!', 28, [1700, 1752], 'bridge', async g => {
  g.music('action');
  const { helmet, sandurz } = bridge(g, { visor: 1 });
  helmet.hold('mic');
  await g.chat('go', { upto: 4, each: L => { if (L.id === 'go.2') { sandurz.place('seat'); sandurz.pose('sit'); sandurz.solid = false; g.sfx('click'); } } });
  g.possess(helmet, { control: 'none' });
  await g.act('Punch it!', null, { kind: 'tap', retry: true, quiet: false });
  await g.cut(async () => {
    g.sfx('ludicrous'); g.flash(0.6); g.shake(1);
    await g.stage('space', { cut: true });
    const big = g.ship('sb1', 'spaceball1'), t = big.mark('tail'); g.cam.shot({ pos: vadd(t, v3(80, 20, -350)), at: t, fov: 55 }); await g.wait(0.6); g.fx('shockwave', { at: t, scale: 20, color: 0x80c0ff }); await g.warp(big); });
  await g.stage('bridge', { cut: true });
  const B = bridge(g, { visor: 1 });
  B.sandurz.place('seat'); B.sandurz.pose('sit'); B.sandurz.solid = false;
  const h = B.helmet; h.place(g.at('console', 0, -0.6)); h.pose('strain');
  let w = g.emitter('warp', [0, 2, 0]); g.post({ warp: 1 }, 0.5); const tr = g.tremor(0.35);
  const sp2 = g.props.get('speedo'), S = g.screen({ kind: 'speed', level: 0 });
  g.possess(h, { control: 'none' });
  g.cam.frame(h, 'full', { angle: 1.2, push: 0 }); g.cam.hand = 3;
  g.bark('go.5', { force: true });
  const home = g.pos(h);
  await g.play('balance', { text: 'Hang on! You really should have worn a seat belt.', dur: 10, tip: 1.3, label: 'Grip', goalLabel: 'Ludicrous speed',
    onLean: (g, s, v) => {
      const lv = Math.min(3, 1 + Math.floor(s.t / 2.5)); if (lv !== S.level) { S.level = lv; sp2?.set('level', lv); g.sfx('beep', { rate: 1 + lv * 0.3 }); if (lv === 3) { w.stop(); w = g.emitter('plaid', [0, 2, 0]); } }
      h.roll = -v * 0.3; h.pitch = -0.25 - Math.abs(v) * 0.2; const q = h.rel(0, 0, -Math.abs(v) * 0.8); h.x = home.x + (q.x - h.x); h.z = home.z + (q.z - h.z);
    } });
  tr(); w.stop(); g.screen(null); g.post({ warp: 0 }, 0);
  // Meanwhile, in Eagle 5.
  await g.stage('rv', { cut: true });
  const C = cab(g); g.emitter('warp', [0, 1, 0]);
  await g.chat('plaid', { cover: cabin(g), pass: async () => {
    g.cam.shot('wind'); const p = g.emitter('plaid', [0, 1, 0]); g.sfx('flyby'); g.sfx('ludicrous', { vol: 0.6 }); g.rumble(2, 0.7, null); g.screen({ kind: 'plaid' });
    g.setLook({ base: 'rv', sun: 0xff60a0, hemiC: 0x60ff90 }); C.starr.do('startle', { upper: true }); C.barf.do('startle', { upper: true });
    await g.wait(2); p.stop(); g.screen(null); g.setLook('rv');
  } });
});

const brake = scene('brake', 'Everybody take five', 30, [1752, 1814], 'bridge', async g => {
  g.music('action');
  const { crew, helmet, sandurz } = bridge(g, { visor: 1, helmet: g.at('console', 0, -0.6) });
  sandurz.place('seat'); sandurz.pose('sit'); sandurz.solid = false; helmet.pose('strain');
  const w = g.emitter('plaid', [0, 2, 0]), tr = g.tremor(0.35); g.post({ warp: 1 }, 0);
  await g.chat('brake', { upto: 3, turn: false });
  g.possess(sandurz, { control: 'none' }); g.cam.frame(sandurz, 'medium');
  await g.press({ kind: 'mash', label: 'Emergency stop!', dur: 3 });
  await g.cut(async () => {
    sandurz.do('pullLever'); g.props.get('brake')?.tween({ on: 1 }, 0.2); g.sfx('brake');
    await g.wait(0.5); w.stop(); tr(); g.post({ warp: 0 }, 0.1); g.music('none');
    g.cam.shot('est');
    const hit = g.at('console', 0, 0.6);
    helmet.pose('tumble'); await g.leap(helmet, [hit[0], 1, hit[2]], 0.35, 0.3);
    g.sfx('crash'); g.sfx('clang'); g.fx('sparks', { at: helmet }); g.fx('debris', { at: helmet }); g.shake(1); g.flash(0.5); g.hitStop(0.12);
    await g.leap(helmet, g.at('console', 0, -1), 0.5, 0.2); helmet.pose('faint'); g.fx('stars', { at: helmet.head });
    await g.wait(1.5);
    sandurz.pose('idle'); await sandurz.hurry(g.by(helmet, 1, 0), { face: helmet }); sandurz.do('pickup');
    const two = crew.slice(-2); two.forEach((c, i) => { c.pose('idle'); c.hurry(g.free(g.by(helmet, i ? -1.2 : 1.2, -1)), { face: helmet }); });
    await g.getUp(helmet); helmet.pose('stagger'); g.emote(helmet, 'confuse', 30);
    await g.talk('dazed', { turn: false, timber: async () => { g.cam.frame(helmet, 'full'); g.sfx('slideDown'); await g.flatten(helmet, { act: 'fall', wait: 1.2 }); } });
  });
});

const empty = scene('empty', 'Five bucks’ worth', 31, [1814, 1860], 'space', async g => {
  g.music('cruise');
  planet(g, 'vega', [0, -1400, 3500]);
  const e = g.ship('eagle', 'eagle5');
  await flight(g, { text: 'Cruise home through hyperspace', ship: e, len: 1400, speed: 110, rings: 8, hazards: 0, fire: false, soft: true, onAt: [{ at: 0, fn: () => g.emitter('warp', [0, 0, 0]) }] });
  await g.stage('rv', { cut: true });
  const { starr, barf } = cab(g), cover = cabin(g);
  const vespa = g.spawn('vespa', 'vespa', 'bunk', { pose: 'sit', solid: false });
  let tr = null;
  await g.cut(async () => {
    await g.talk('empty', { cover: (a, L, pre) => (a === vespa ? false : cover(a, L, pre)),
      each: L => { if (L.id === 'empty.11') barf.do('gasp', { upper: true }); if (L.id === 'empty.13') starr.hold('mic'); },
      sputter: async () => { g.music('tension'); g.sfx('sputter'); g.sfx('powerDown'); jolt(g, 0.7); tr = g.tremor(0.35); g.screen({ kind: 'fuel' }); g.cam.shot('cab'); await g.wait(1.5); g.screen(null); } });
    tr?.();
  });
});

export default { id: 'ludicrous', cast: ['starr', 'barf', 'vespa', 'helmet', 'sandurz', 'trooper:crew'], models: ['eagle5', 'spaceball1', 'vega'], scenes: [jets, count, go, brake, empty] };
