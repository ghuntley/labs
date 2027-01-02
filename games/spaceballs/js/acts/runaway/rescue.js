// 8. Matched Luggage.
import { scene, cab, car, cabin, jolt } from '../../core/blocking.js';
import { v3, vadd, vmix, lerp } from '../../core/util.js';

function docked(g, gap = 3.2) {
  const big = g.ship('sb1', 'spaceball1', [0, 200, -700], { st: { bay: 1 } }), bay = big.mark(big.def.marks.beam ? 'beam' : 'bay');
  const c = g.ship('car', 'mercedes', [0, 0, 0]);
  g.emitter('tractor', bay, { to: c, scale: 3 });
  // hang the hatch right over the sunroof, close enough for the ladder to reach
  const E = g.models.eagle5.marks, lad = E.ladder || E.hatch, roof = c.mark('roof'), y = E.ladderEnd ? roof.y - E.ladderEnd[1] + 0.2 : gap + 2.4;
  const e = g.ship('eagle', 'eagle5', [roof.x - lad[0], y, roof.z - lad[2]]);
  return { big, c, e };
}

const knock = scene('knock', 'Who knocks in space?', 23, [1361, 1418], 'space', async g => {
  g.music('heroic');
  const { c, e } = docked(g);
  const home = g.pos(e); e.place([30, 30, -60]);
  g.shipShot(c, { a: 1.3, a2: 1.5, d: 4, h: 1.2, dur: 12, wait: 0, look: [0, 0.8, 0] });
  await g.play('focus', { text: 'Dock Eagle 5 over the princess’s car', style: 'dock', label: 'Docking', color: '#60b0ff', dur: 5, button: 'Steady',
    onK: (g, s, k, on) => { const w = on ? 0.1 : 0.8; e.x = lerp(14, home.x, k) + Math.sin(s.t * 3) * w; e.y = lerp(16, home.y, k); e.z = lerp(-25, home.z, k); e.roll = Math.sin(s.t * 2) * 0.1 * (1 - k); } });
  await g.stage('car', { cut: true });
  const { vespa, dot } = car(g), cover = cabin(g, 'est'); g.prop('fx').set('beam', 0.5);
  // Barf hangs upside down through the sunroof.
  const roof = g.mark('roof'), barf = g.spawn('barf', 'barf', [roof.x, 0, roof.z - 0.25], { fixed: true, visible: false, yaw: roof.yaw, solid: false, attend: false });
  const hang = 1.0 + barf.h * 0.93; barf.y = hang + 1.2; barf.roll = Math.PI;
  const peek = () => g.cam.shot({ pos: v3(0.02, 1.3, 0.75), at: v3(barf.x, 1.12, barf.z), fov: 40, subject: barf, dof: 0.5 });
  await g.chat('knock', { cover: (a, L, pre) => { if (a === barf) { peek(); return true; } return cover(a, L, pre); },
    thump: async () => { jolt(g, 0.6); await g.wait(0.5); },
    knock: async () => { vespa.look(roof); dot.look(roof); g.sfx('knock'); await g.wait(1.2); },
    open: async () => { g.cam.shot('up'); g.sfx('servo'); await g.props.get('roof')?.tween({ open: 1 }, 0.8); barf.show(); peek(); await g.slide(barf, [barf.x, hang, barf.z], 0.6); vespa.look(null); dot.look(null); },
  });
  await g.cut(async () => {
    // He drops into the back seat.
    barf.roll = 0; barf.o.attend = true; barf.place([roof.x, 0, roof.z - 0.3], roof.yaw); barf.pose('sit');
    // they glance back over their shoulders without turning their backs on the lens
    const glance = () => { vespa.look(v3(0.3, 1.2, 0.1)); dot.look(v3(-0.3, 1.2, 0.1)); };
    glance();
    // Barf is seen from the windscreen, between the front seats
    const back = (fov = 30) => { const e = barf.eye; g.cam.shot({ pos: v3(0, 1.42, 0.55), at: v3(e.x, e.y - 0.08, e.z), fov: fov * 1.3, subject: barf, dof: 0.6, to: { pos: v3(0, 1.42, 0.47) }, dur: 5, ease: 'out' }); Object.assign(g.cam.s, { auto: true, kind: 'mcu', on: barf, fit: { a: barf, ea: e, k: 1 } }); };
    const three = () => { g.cam.shot({ pos: v3(0, 1.36, 1.3), at: v3(0, 1.22, -0.3), fov: 52, subject: vespa }); Object.assign(g.cam.s, { auto: true, kind: 'two', on: vespa, with: barf }); };
    let n = 0;
    await g.talk('meet', { turn: false, cover: (a, L, pre) => {
      if (a !== barf) { if (L.id === 'meet.1') { three(); return true; } return cover(a, L, pre); }
      if (++n === 1 && !pre) three(); else back(pre || L.beat ? 24 : n % 2 ? 30 : 36);
      return true;
    }, whimper: async () => { back(26); g.sfx('whimper'); g.emote(barf, 'sad'); await g.wait(1.2); } });
  });
});

const haul = scene('haul', 'Fourteen bags', 24, [1418, 1431], 'space', async g => {
  g.music('circus');
  const { c, e } = docked(g, 4);
  c.set('roof', 1); e.set({ hatch: 1, ladder: 1 });
  const roof = c.mark('roof'), top = e.mark(e.def.marks.ladder ? 'ladder' : 'hatch');
  const barf = g.spawn('barf', 'barf', [roof.x, roof.y, roof.z], { fixed: true, pose: 'climb', solid: false });
  const bags = [0, 1, 2].map(i => g.prop('bag' + i, { model: 'luggage', at: [0, 0, 0] }));
  bags.forEach((b, i) => b.ride(barf, (i - 1) * 0.25, 0.5 + i * 0.45, -0.35, i * 0.4));
  g.possess(barf, { control: 'none' });
  g.cam.drive(cam => { cam.at = v3(barf.x, barf.y + 1.05, barf.z); cam.pos = v3(barf.x + 2.5, barf.y + 0.9, barf.z - 1.6); cam.fov = 50; }, 0, { subject: barf, light: { preset: 'soft', key: 1.3, wide: true, keep: 0.6 } });
  const span = Math.max(1.5, top.y - roof.y - 1.6);
  for (let trip = 0; trip < 3; trip++) {
    barf.y = roof.y; bags.forEach(b => b.show());
    g.bark('haul.' + (trip * 2 % 5 + 1), { force: true });
    await g.play('mash', { text: `Haul the luggage up the ladder (trip ${trip + 1} of 3)`, label: 'Climb', goalLabel: 'Ladder', keepCam: true, need: 12 + trip * 3, decay: 0.1, sfx: 'creak',
      onK: (g, s, k) => { barf.y = roof.y + span * k; barf.roll = Math.sin(s.t * 5) * 0.06; },
      onPress: (g, s, n) => { if (n === 8) g.bark('haul.' + ((trip * 2 + 1) % 5 + 1)); } });
    g.sfx('thud');
  }
  await g.cut(() => g.merchChance('Spaceballs: the matching vanity case', 'Snag one more bag', barf));
});

const pile = g => { for (let i = 0; i < 9; i++) { const p = g.at('mid', (i % 2 ? 0.75 : -0.75), -2 + (i >> 1) * 0.7); g.prop('lug' + i, { model: i === 4 ? 'trunk' : 'luggage', at: [p[0], i > 6 ? 0.5 : 0, p[2]], yaw: i * 1.3, scale: i === 4 ? 0.6 : 1 }); } };

const aboard = scene('aboard', 'A genuine Druish princess', 25, [1431, 1530], 'rv', async g => {
  g.music('cruise');
  const { starr } = cab(g, { barf: false }); pile(g);
  const barf = g.spawn('barf', 'barf', 'mid', { pose: 'carryHeavy' });
  const vespa = g.spawn('vespa', 'vespa', g.at('mid', 0.3, -1.2), { visible: false }), dot = g.spawn('dot', 'dot', g.at('mid', -0.4, -2), { visible: false });
  g.possess(barf, { walk: true });
  // from the side and above, so his face clears the stack
  g.cam.drive(cam => { cam.at = v3(barf.x, 1.3, barf.z + 0.25); cam.pos = v3(-1.3, 1.85, Math.min(2.4, barf.z + 1.05)); cam.fov = 60; }, 0, { subject: barf, light: { wide: [3.5, 7] } });
  await g.play('balance', { text: 'Carry the luggage without dropping it', style: 'luggage', keepCam: true, path: ['hatch', 'aisle'], speed: 0.7, tip: 1.2, label: 'Luggage', barks: { drop: 'haul' } });
  await g.cut(async () => {
    vespa.show(); dot.show(); barf.hold('suitcase'); barf.hold('suitcase', 'L');
    barf.place(g.at('aisle', -0.3, 0.4)); barf.face(starr, true);
    vespa.place([0.3, 0, -0.4, -0.15]); dot.place([-0.3, 0, -1.5, 0.3]);
    const fore = cabin(g);
    await g.talk('aboard', { turn: false, cover: (a, L, pre) => a === starr && fore(a, L, pre), each: L => { if (L.id === 'aboard.4') { barf.pose('idle'); barf.hold(null); barf.hold(null, 'L'); g.sfx('thud'); } },
      tail: async () => { g.cam.shot('cab'); barf.set('wag', 1); barf.do('spin'); g.sfx('slap'); starr.do('hit', { upper: true }); await g.wait(0.6); } });
    await g.sitDown(barf, 'copilot');
    starr.hold('mic'); g.music('none');
    const cover = cabin(g);
    const both = (a, L, pre) => (a === starr || a === barf ? cover(a, L, pre) : false);
    await g.talk('intercom', { upto: 2, turn: false, cover: both });
    await g.act('Snatch the intercom', null, { limit: 4, pass: true });
    await g.talk('intercom', { after: 2, turn: false, cover: both,
      each: L => { if (L.id === 'intercom.3') { vespa.hold('mic'); vespa.do('grab'); } if (L.id === 'intercom.5') g.sfx('sting', { vol: 0.5 }); } });
    starr.hold(null); vespa.hold(null); dot.do('facepalm'); await g.wait(0.8);
  });
});

const speech = scene('speech', 'The car is empty', 26, [1530, 1609], 'space', async g => {
  g.music('villain');
  const big = g.ship('sb1', 'spaceball1', [0, 0, 0]), bay = big.mark('bay'), c = g.ship('car', 'mercedes', vadd(bay, v3(0, -60, 40)));
  g.emitter('tractor', bay, { to: c, scale: 3 }); big.set('bay', 1); g.sfx('tractor');
  await g.cut(async () => { c.move({ to: bay }, 3.5, 'in'); await g.cam.shot({ pos: vadd(bay, v3(60, -80, 120)), at: vmix(c, bay, 0.5), fov: 50, dur: 3.5 }); });
  await g.stage('bay');
  const car2 = g.ship('car', 'mercedes', [0, -4, 4], { yaw: Math.PI, st: { thrust: 0 } });
  const guards = g.crowd('trooper:black', 'guard', { held: 'rifle', pose: 'guard', face: [0, 4], id: 'g' });
  const guard = g.spawn('guard', 'trooper:black', 'lead', { held: 'rifle' });
  const helmet = g.spawn('helmet', 'helmet', 'helmetIn'), sandurz = g.spawn('sandurz', 'sandurz', 'sandurzIn');
  g.possess(guard, { control: 'none' }); g.cam.shot('lift');
  await g.play('steps', { text: 'Bring the captured car aboard', list: true, gap: 0.3, steps: [
    { label: 'Seal the bay', sfx: 'doorSlam', fn: () => g.shake(0.3) },
    { label: 'Crank up the lift', kind: 'hold', dur: 2.5, startSfx: 'gears', sfx: 'clang', onK: (g, s, k) => { car2.y = lerp(-4, 0.8, k); g.trauma = Math.max(g.trauma, 0.12); }, fn: () => { car2.y = 0.8; } },
    { label: 'Surround the prisoner', button: 'b', sfx: 'lock', fn: () => g.react(guards, null, { pose: 'aim' }) },
  ] });
  car2.y = 0.8;
  g.take(helmet, { walk: true }); helmet.pose('swagger'); sandurz.follow(helmet, 2, 1);
  await g.reach('helmet', 'Swagger in to gloat over your prisoner', { r: 2 });
  helmet.pose('idle'); sandurz.follow(null);
  await g.cut(async () => {
    helmet.place('helmet'); sandurz.place('sandurz');
    await g.talk('speech', { upto: 5, guard: async () => { g.cam.shot('est'); g.react(guards, null, { pose: 'aim' }); await guard.hurry('carSide', { face: car2 }); guard.do('reach'); } });
    guard.go('lead'); await helmet.go('carSide', { face: car2 });
  });
  g.cam.shot({ pos: [-1.45, 1.45, 1.3], at: [-1.85, 1.15, 3.6], fov: 44, subject: helmet, light: { wide: true } });
  await g.play('tug', { text: 'Tear the door clean off', label: 'Wrench!', pull: true, style: 'strain', dur: 5, sfx: 'creak', winSfx: 'rip', act: 'flex', onK: (g, s, k) => { car2.roll = Math.sin(s.t * 30) * 0.015 * k; } });
  car2.roll = 0;
  await g.cut(async () => {
    helmet.place('carSide'); helmet.face(car2, true); g.cam.frame(helmet, 'medium', { angle: 1.0, side: -1 });
    await g.talk('speech', { after: 5,
      door: async () => { helmet.do('pullLever'); g.sfx('rip'); g.sfx('clang'); car2.set('doorOff', 1); const d = g.prop('cardoor', { at: vadd(car2, v3(-1.2, 0, 0)), shape: 'box', size: [0.1, 0.8, 1.4], color: 0xf0f0f0, mat: 'gloss', mid: true }); d.move({ to: [-4, 0.1, 1], roll: 1.57, arc: 1 }, 0.7); g.shake(0.3); await g.wait(1); },
      cower: async () => { g.react([...guards, guard, sandurz], 'recoil', { pose: 'cower' }); g.cam.shot({ pos: [-0.5, 1.6, -0.5], at: [-5, 1, 1.5], fov: 50 }); await g.wait(1); },
      slam: async () => { g.cam.frame(helmet, 'medium'); helmet.do('tantrum'); g.sfx('clang'); g.shake(0.6); car2.move({ roll: 0.05 }, 0.1).then(() => car2.move({ roll: 0 }, 0.4, 'elastic')); await g.wait(1.6); },
    });
  });
});

export default { id: 'rescue', cast: ['starr', 'barf', 'vespa', 'dot', 'helmet', 'sandurz', 'trooper:black'], models: ['spaceball1', 'mercedes', 'eagle5', 'luggage', 'trunk'], optional: ['haul'], scenes: [knock, haul, aboard, speech] };
