// 20. No Parking.
import { scene, cab, cabin, beside, rideOf, flight } from '../../core/blocking.js';
import { camper, tag, halt, DISGUISE, blendIn } from './common.js';
import { CELLS } from './sets.js';

const approach = scene('approach', 'Spaceball City', 53, [3503, 3521], 'rv', async g => {
  g.music('sneak');
  cab(g);
  await g.chat('approach', { cover: cabin(g), turn: false });
  await g.stage('space', { look: 'city' });
  await flight(g, { text: 'Slip into Spaceball City unnoticed', preset: 'city', len: 1300, merch: 'Spaceballs: the parking permit', soft: true });
  await g.stage('yard');
  await g.cut(async () => {
    const m = g.mark('park'), h = rideOf(g), s = g.ship('eagle', 'eagle5', [m.x - 60, 25, m.z - 30], { st: { gear: 1 } }); s.aimAt(m);
    g.cam.shot({ pos: [14, 6, 6], at: s, fov: 50 }); g.sfx('flyby');
    await s.move({ to: [m.x, h + 3, m.z], yaw: m.yaw, pitch: 0 }, 2.5, 'out');
    await s.move({ y: h }, 1, 'out'); g.fx('dust', { at: m, scale: 4 }); g.sfx('thud'); s.set('thrust', 0); await g.wait(0.6);
  });
}, { stage: { variant: 'city' } });

const parking = scene('parking', 'No parking', 54, [3521, 3555], 'yard', async g => {
  g.music('sneak');
  const ship = camper(g), door = beside(g, ship, 0.6);
  const guard = g.spawn('guard', 'trooper:black', 'guard1', { held: 'rifle' }), guard2 = g.spawn('guard2', 'trooper2', 'guard2', { held: 'rifle' });
  guard.place([0.7, 0, 11.5, Math.PI + 0.2]); guard2.place([-0.7, 0, 11.3, Math.PI - 0.2]);
  await g.chat('parked', { toward: [0, 1.6, -8], cover: (a, L) => { if (L.id !== 'parked.1') return false; g.cam.frame(guard, 'two', { from: guard2, angle: 0.2, side: 1, size: 1.2 }); return true; }, each: L => { if (L.id === 'parked.3') guard.do('point'); if (L.id === 'parked.4') guard2.do('point'); } });
  const barf = g.spawn('barf', 'barf', door, { face: guard });
  await g.cut(async () => {
    g.sfx('door'); await ship.tween({ door: 1 }, 0.4); g.cam.frame(barf, 'medium');
    const k = await g.pick('taunt', { prompt: 'Get under their helmets', free: true });
    barf.do(['taunt', 'spit', 'smooch'][k]); await g.wait(0.8);
    await g.talk('arrest', { upto: 2, toward: [ship.x, 1.6, ship.z], stomp: async () => { barf.hide(); g.cam.shot('park'); await g.all(guard.run(beside(g, ship, 2.6, 0.7), { face: ship }), guard2.run(beside(g, ship, 2.8, -0.7), { face: ship })); guard.pose('aim'); guard2.pose('aim'); } });
  });
  // The fight happens inside the camper.
  g.possess(barf, { control: 'none' }); barf.hide();
  await g.cut(async () => { g.cam.shot('park'); await g.all(guard.go(door, { speed: 3 }), guard2.go(door, { speed: 3 })); guard.hide(); guard2.hide(); ship.tween({ door: 0 }, 0.3); g.sfx('doorSlam'); });
  g.cam.shot('park'); g.music('action');
  const y0 = ship.y; let kick = 0;
  await g.play('mash', { text: 'Overpower the guards', label: 'Brawl!', goalLabel: 'Borrowed uniforms', need: 18, decay: 0.1,
    onPress: (g, s, n) => { kick = 1; g.sfx(['punch', 'bonk', 'thud', 'crash', 'slap', 'boing', 'dishes'][n % 7], { vol: 0.7 }); g.fx(n % 2 ? 'bonk' : 'stars', { at: ship.rel(g.rand.range(-1, 1), 2.2, g.rand.range(-2, 2)), scale: 1.5 }); g.shake(0.15); },
    onK: (g, s, k, dt) => { kick = Math.max(0, kick - dt * 4); ship.roll = Math.sin(s.t * 22) * 0.06 * kick; ship.y = y0 + Math.abs(Math.sin(s.t * 15)) * 0.12 * kick; } });
  ship.roll = 0; ship.y = y0; g.music('sneak');
  await g.cut(async () => {
    await g.talk('arrest', { after: 2, brawl: async () => { g.sfx('crash'); g.fx('stars', { at: ship.rel(0, 2.2, 0), scale: 2 }); await g.wait(1); } });
    await ship.tween({ door: 1 }, 0.4); g.sfx('door');
    barf.wear('guard'); barf.show(); barf.place(beside(g, ship, 3.2, -0.8));
    const starr = g.spawn('starr', DISGUISE.starr, beside(g, ship, 3.2, 0.8)); g.pair(starr, barf, true);
    // Barf turns side-on to show off the tail
    await g.talk('suited', { house: 0, each: L => { if (L.id === 'suited.3') { barf.face(barf.yaw + 1.9, true); barf.set('wag', 1); g.cam.frame(barf, 'two', { from: starr, yaw: 0.2, size: 1.4 }); } if (L.id === 'suited.4') barf.face(starr, true); } });
    barf.set('wag', 0);
  });
  const starr = g.actor('starr');
  g.take(starr); tag(g, [barf]);
  await g.use('entry', 'Swipe the borrowed keycard', { text: 'Let yourselves into the Prison Ball', act: 'press', r: 2.5 });
  await g.cut(async () => { g.sfx('accept'); g.cam.shot('door'); await g.door('door', 1); barf.follow(null); starr.go('door', { speed: 2.5 }); barf.go('door', { speed: 2.3 }); await g.wait(1.8); });
});

const hall = scene('hall', 'Walk like you belong', 55, [3555, 3580], 'fronthall', async g => {
  g.music('sneak');
  const starr = g.hero(DISGUISE.starr, 'start', { walk: true }), barf = g.spawn('barf', DISGUISE.barf, g.at('start', 1, -1));
  tag(g, [barf], starr, 1.5);
  const nag = g.nag('sneakBarks', 7, 1);
  await g.play(blendIn, { text: 'Stroll through the prison like you work here', to: [0, 20], pal: barf, patrols: [-8, 2, 12] });
  nag(); halt([barf]);
  await g.cut(async () => {
    starr.place([-1.6, 0, 20, 0]); barf.place([-1.6, 0, 18.6, 0]);
    const p = g.spawn('patrol', 'trooper:black', [1, 0, 24, Math.PI]);
    g.cam.shot({ pos: [1.5, 1.8, 14], at: [0, 1.4, 21], fov: 50 });
    starr.pose('attention'); barf.pose('attention');
    await p.go([1, 0, 16.5], { speed: 2 });
    starr.pose('idle'); barf.pose('idle'); starr.go([-0.5, 26]); barf.go([-0.5, 24.6]); barf.set('wag', 1);
    await g.talk('passed', { turn: false, doubletake: async () => { g.cam.shot({ pos: [1.6, 1.7, 14.5], at: [0, 1.2, 20], fov: 50 }); p.face(barf); await g.wait(0.4); p.do('doubletake'); await g.wait(0.8); }, each: L => { if (L.id === 'passed.2') { p.face(Math.PI); p.do('shrug'); } } });
    g.door('door', 1); await g.wait(1);
  });
});

const cells = scene('cells', 'A baritone princess', 56, [3580, 3654], 'cellblock', async g => {
  g.music('sneak');
  const starr = g.spawn('starr', DISGUISE.starr, 'start'), barf = g.spawn('barf', DISGUISE.barf, g.at('start', 1, -0.8));
  const vespa = g.spawn('vespa', 'vespa', 'vespa', { pose: 'sit', solid: false }), dot = g.spawn('dot', 'dot', 'dot', { pose: 'sit', solid: false, st: { sleep: 1 } });
  const cell = g.prop('cell');
  await g.cut(async () => { g.cam.shot('sign'); await g.wait(1.5); starr.place([-0.5, 0, -10.5]); barf.place([0.5, 0, -9.4]); g.pair(starr, barf, true); await g.talk('cells', { house: 0.8 }); });
  g.take(starr); tag(g, [barf], starr, 1.5);
  // Three wrong cells, whichever the player tries first.
  let n = 0; const left = {};
  CELLS.forEach((c, i) => { left['c' + i] = { at: 'cell' + (i + 1), label: 'Peek inside', act: 'reach', r: 1.6 }; });
  while (n < 3) {
    g.marks = Object.values(left).map(s => ({ at: s.at, kind: 'goal' }));
    const k = await g.useAny(left, { text: 'Find the princess’s cell' }); delete left[k]; g.marks = [];
    g.sfx('clang', { vol: 0.4 });
    g.screen({ kind: 'card', lines: [['OCCUPIED', 'A duke, doing his taxes'], ['OCCUPIED', 'Earl of Somewhere. Snoring.'], ['VACANCY', 'Ask about our royal rates']][n], bg: '#202428', fg: '#d0d8e0' });
    await g.say('cellMiss.' + [1, 2, 4][n], { noBeat: true }); g.screen(null); n++;
  }
  halt([barf]);
  const song = { away: () => { g.cam.shot({ pos: [0.5, 1.8, starr.z - 3], at: [-2, 1.5, 10], fov: 50 }); g.fx('notes', { at: [-1.8, 1.6, 10] }); } };
  barf.place(g.free(g.by(starr, 1.3, 0.3))); g.pair(starr, barf, true);
  await g.chat('song', { ...song, upto: 3 });
  tag(g, [barf], starr, 1.5);
  let ht = 0; const hum = g.every(dt => { if ((ht -= dt) <= 0) { ht = 1.5; g.fx('notes', { at: [-1.8, 1.6, 10] }); } });
  await g.use('outside', 'Open the slot', { text: 'Follow that foghorn', act: 'reach' });
  hum(); halt([barf]);
  await g.cut(async () => {
    starr.place([-0.8, 0, 9.4, -Math.PI / 2]); barf.place([-0.6, 0, 10.8, -Math.PI / 2 - 0.3]);
    await g.talk('song', { after: 3, turn: false, house: 1.57, away: () => g.cam.frame(starr, 'medium', { yaw: -2.3 }),
      peek: async () => { g.sfx('clang', { vol: 0.5 }); cell.set('slot', 1); g.cam.shot('slot'); g.fx('notes', { at: vespa.head }); await g.wait(1.2); },
      cover: a => { if (a !== vespa) { if (a) g.pair(starr, barf, true); return false; } g.cam.shot('slot'); g.fx('notes', { at: vespa.head }); return true; } });
  });
  await g.act('Swipe the keycard', null, { kind: 'hold', dur: 0.6, quiet: false });
  await g.cut(async () => {
    await g.talk('freed', {
      door: async () => { g.sfx('unlock'); g.cam.shot({ pos: [1.5, 1.8, 7], at: [-2.5, 1.3, 10], fov: 55 }); await g.door('cell', 1); starr.go([-4, 0, 10.8], { speed: 2.5 }); await barf.go([-3, 0, 9.6], { speed: 2.5 }); },
      tailpinch: async () => { g.cam.shot('cell'); g.sfx('doorSlam'); await cell.tween({ open: 0.1 }, 0.2, 'in'); barf.do('jump'); g.shake(0.3); cell.tween({ open: 1 }, 0.4); vespa.pose('idle'); vespa.place([-5.0, 0, 10.9]); starr.place([-3.6, 0, 10.6]); barf.place([-3.4, 0, 9.2]); g.pair(starr, vespa, true); barf.face(vespa, true); }, house: 2.6,
      each: L => { if (L.id === 'freed.3') { starr.set('hatless', 1); starr.do('visor'); } if (L.id === 'freed.4') { barf.set('hatless', 1); dot.set('sleep', 0); dot.pose('idle'); dot.place([-5.3, 0, 9.6]); dot.face(barf, true); } if (L.id === 'freed.8') barf.face(dot, true); },
    });
    g.music('chase'); g.cam.shot({ pos: [1, 2, -4], at: [-1, 1.3, 10], fov: 50 });
    [starr, vespa, barf, dot].forEach((a, i) => a.run([[0, 10], [(i % 2) - 0.5, -6 - i]]));
    await g.wait(2.5);
  });
});

export default { id: 'disguise', cast: ['starr', 'barf', 'starr:guard', 'barf:guard', 'trooper:black', 'trooper2', 'vespa', 'dot'], models: ['eagle5'], optional: ['sneakBarks', 'spotted'], scenes: [approach, parking, hall, cells] };
