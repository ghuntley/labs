// 8. Matched Luggage.
import { scene, cab, car, cabin, jolt, pump } from '../../core/blocking.js';
import { v3, vadd, vmix, lerp } from '../../core/util.js';

function docked(g, gap = 3.2) {
  const big = g.ship('sb1', 'spaceball1', [0, 200, -700]), bay = big.mark('bay');
  const c = g.ship('car', 'mercedes', [0, 0, 0]);
  g.emitter('tractor', bay, { to: c, scale: 3 });
  const e = g.ship('eagle', 'eagle5', [0, gap + 2.4, 0.3]);
  return { big, c, e };
}

const knock = scene('knock', 'Who knocks in space?', 23, [1361, 1418], 'space', async g => {
  g.music('heroic');
  const { c, e } = docked(g);
  e.place([30, 30, -60]);
  g.shipShot(c, { a: 1.3, a2: 1.5, d: 4, h: 1.2, dur: 12, wait: 0, look: [0, 0.8, 0] });
  await g.play('focus', { text: 'Dock Eagle 5 over the princess’s car', label: 'Docking', color: '#60b0ff', dur: 5, buttons: { a: 'Steady' },
    onK: (g, s, k, on) => { const w = on ? 0.1 : 0.8; e.x = lerp(14, 0, k) + Math.sin(s.t * 3) * w; e.y = lerp(16, 5.6, k); e.z = lerp(-25, 0.3, k); e.roll = Math.sin(s.t * 2) * 0.1 * (1 - k); } });
  await g.stage('car', { cut: true });
  const { vespa, dot } = car(g), cover = cabin(g, 'est');
  const roof = g.mark('roof'), barf = g.spawn('barf', 'barf', [roof.x, roof.y + 0.6, roof.z - 0.3], { fixed: true, visible: false, yaw: roof.yaw, solid: false, pose: 'crouch' });
  await g.chat('knock', { cover: (a, L, pre) => { if (a === barf) { const e = barf.eye; g.cam.shot({ pos: v3(e.x + 0.1, e.y - 0.25, e.z + 1.3), at: v3(e.x, e.y - 0.1, e.z), fov: 45 }); return true; } return cover(a, L, pre); },
    thump: async () => { jolt(g, 0.6); await g.wait(0.5); },
    knock: async () => { vespa.look(roof); dot.look(roof); g.sfx('knock'); await g.wait(1.2); },
    open: async () => { g.cam.shot('up'); g.sfx('servo'); await g.props.get('roof')?.tween({ open: 1 }, 0.8); barf.show(); await g.slide(barf, [roof.x, roof.y - 0.9, roof.z - 0.3], 0.6); vespa.look(null); dot.look(null); },
  });
  await g.cut(async () => {
    // He drops into the back seat.
    barf.place([roof.x, 0, roof.z - 0.3], roof.yaw); barf.pose('crouch');
    vespa.look(barf); dot.look(barf);
    await g.talk('meet', { turn: false, whimper: async () => { g.cam.frame(barf, 'close'); g.sfx('whimper'); g.emote(barf, 'sad'); await g.wait(1.2); } });
  });
});
const lerpN = (a, b, k) => a + (b - a) * k;

const haul = scene('haul', 'Fourteen bags', 24, [1418, 1431], 'space', async g => {
  g.music('circus');
  const { c, e } = docked(g, 4);
  c.set('roof', 1); e.set({ hatch: 1, ladder: 1 });
  const roof = c.mark('roof'), top = e.mark('hatch');
  const barf = g.spawn('barf', 'barf', [roof.x, roof.y, roof.z], { fixed: true, pose: 'climb', solid: false });
  const bags = [0, 1, 2].map(i => g.prop('bag' + i, { model: 'luggage', at: [0, 0, 0] }));
  bags.forEach((b, i) => b.ride(barf, (i - 1) * 0.5, 0.6 + i * 0.45, -0.4, i));
  g.possess(barf, { control: 'none' });
  g.cam.drive(cam => { cam.at = v3(barf.x, barf.y + 1, barf.z); cam.pos = v3(barf.x + 4.5, barf.y + 1.2, barf.z + 4); cam.fov = 50; });
  const span = Math.max(1.5, top.y - roof.y - 1.6);
  for (let trip = 0; trip < 3; trip++) {
    barf.y = roof.y; bags.forEach(b => b.show());
    g.bark('haul.' + (trip * 2 % 5 + 1), { force: true });
    await g.play(pump, { text: `Haul the luggage up the ladder (trip ${trip + 1} of 3)`, label: 'Climb', goalLabel: 'Ladder', need: 12 + trip * 3, decay: 0.1, sfx: 'creak',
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
  const barf = g.spawn('barf', 'barf', 'hatch', { pose: 'carryHeavy', held: 'suitcase', heldL: 'suitcase' });
  const vespa = g.spawn('vespa', 'vespa', g.at('mid', 0.3, -0.6)), dot = g.spawn('dot', 'dot', g.at('mid', -0.4, -1.4));
  g.possess(barf, { walk: true });
  await g.play('balance', { text: 'Carry the luggage without dropping it', path: [g.at('hatch', 0, 0.3), 'aisle'], speed: 0.8, tip: 1.2, label: 'Luggage', barks: { drop: 'haul' } });
  await g.cut(async () => {
    barf.place(g.at('aisle', -0.3, 0.4)); barf.face(starr, true);
    await g.talk('aboard', { turn: false, each: L => { if (L.id === 'aboard.4') { barf.pose('idle'); barf.hold(null); barf.hold(null, 'L'); g.sfx('thud'); } },
      tail: async () => { g.cam.shot('cab'); barf.set('wag', 1); barf.do('spin'); g.sfx('slap'); starr.do('hit', { upper: true }); await g.wait(0.6); } });
    await g.sitDown(barf, 'copilot');
    starr.hold('mic'); g.music('none');
    const cover = cabin(g);
    await g.talk('intercom', { turn: false, cover: (a, L, pre) => (a === starr || a === barf ? cover(a, L, pre) : false),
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
  await g.cut(async () => {
    g.cam.shot('lift'); g.sfx('gears'); g.rumble(3, 0.2, null);
    await car2.move({ y: 0.8 }, 3.5, 'out');
    helmet.go('helmet', { speed: 2.2 }); sandurz.go('sandurz', { speed: 2.2 });
    await g.cam.shot('est', { dur: 2.5 });
    await g.talk('speech', {
      guard: async () => { g.cam.shot('est'); g.react(guards, null, { pose: 'aim' }); await guard.hurry('carSide', { face: car2 }); guard.do('reach'); },
      door: async () => { guard.go('lead'); await helmet.go('carSide', { face: car2 }); helmet.do('pullLever'); g.sfx('rip'); g.sfx('clang'); car2.set('doorOff', 1); const d = g.prop('cardoor', { at: vadd(car2, v3(-1.2, 0, 0)), shape: 'box', size: [0.1, 0.8, 1.4], color: 0xf0f0f0, mat: 'gloss', mid: true }); d.move({ to: [-4, 0.1, 1], roll: 1.57, arc: 1 }, 0.7); g.shake(0.3); await g.wait(1); },
      cower: async () => { g.react([...guards, guard, sandurz], 'recoil', { pose: 'cower' }); g.cam.shot('est'); await g.wait(1); },
      slam: async () => { g.cam.frame(helmet, 'medium'); helmet.do('tantrum'); g.sfx('clang'); g.shake(0.6); car2.move({ roll: 0.05 }, 0.1).then(() => car2.move({ roll: 0 }, 0.4, 'elastic')); await g.wait(1.6); },
    });
  });
});

export default { id: 'rescue', cast: ['starr', 'barf', 'vespa', 'dot', 'helmet', 'sandurz', 'trooper:black'], models: ['spaceball1', 'mercedes', 'eagle5', 'luggage', 'trunk'], optional: ['haul'], scenes: [knock, haul, aboard, speech] };
