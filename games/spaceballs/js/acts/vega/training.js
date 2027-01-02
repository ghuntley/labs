// 16. Schwartz Training.
import { scene } from '../../core/blocking.js';
import { statue } from './common.js';
import { v3 } from '../../core/util.js';

const riddle = scene('riddle', 'A frog in the throat', 44, [2883, 2925], 'temple', async g => {
  g.music('temple');
  statue(g);
  const starr = g.spawn('starr', 'starr', 'train', { held: 'medallion' }), yogurt = g.spawn('yogurt', 'yogurt', 'coach');
  yogurt.place(g.at('train', -1.0, 0.5)); g.pair(starr, yogurt, true);
  await g.chat('riddle', { upto: 2 });
  g.possess(starr, { control: 'none' });
  await g.act('Hand over the medallion');
  await g.chat('riddle', { after: 2, take: async () => { await g.give('medallion', starr, yogurt); yogurt.face(starr, true); g.insert(yogurt.rel(0.15, 0.7, 0.3), { yaw: yogurt.yaw, d: 0.7 }); await g.wait(1); } });
  await g.cut(async () => { await g.give('medallion', yogurt, starr); starr.hold(null); await g.talk('lesson', { each: L => { if (L.id === 'lesson.1') { starr.hold('ring'); } } }); });
  // Warm up on something smaller.
  g.possess(starr, { control: 'none' }); starr.place([0, 0, -2, 0]); starr.tween({ glow: 1 });
  const urns = [[-3.5, 1.6, 5], [3.2, 2.4, 6], [-1.5, 3.6, 7], [1.8, 1.4, 4.5], [0.2, 2.8, 6.5], [-3, 3.4, 6.5]];
  g.cam.shot({ pos: [1.2, 2.6, -6], at: [0, 2.5, 6], fov: 55 });
  await g.play('aim', { text: 'Warm up: pop the floating urns with the Schwartz', hint: 'Yogurt is juggling the crockery. Zap it.', style: 'gold', shooter: starr, need: 6, scale: 1.2, gap: 0.35, soft: true, time: 40, boom: 'glass',
    targets: urns.map((at, i) => ({ at, model: 'vega/urn', size: [0.8, 1, 0.8], r: 0.1, move: [0.8, 0.5, 0, 0.7 + i * 0.1] })),
    onHit: () => { g.sfx('glass', { vol: 0.5 }); if (g.rand() < 0.4) yogurt.do('cheerOnce'); } });
  starr.tween({ glow: 0 });
});

const lift = scene('lift', 'Mind the foot', 44, [2925, 2995], 'temple', async g => {
  g.music('mystery');
  const idol = statue(g); idol.solidify(false);
  const starr = g.spawn('starr', 'starr', 'train', { held: 'ring' }), yogurt = g.spawn('yogurt', 'yogurt', 'coach');
  const barf = g.spawn('barf', 'barf', g.at('mid', -7, 6), { visible: false });
  starr.place([0, 0, 3, 0]); yogurt.place([-1.3, 0, 3.5, 0]); g.pair(starr, yogurt, true);
  await g.chat('lift'); starr.face(idol);
  g.possess(starr, { control: 'none' }); starr.pose('castHold'); starr.tween({ glow: 1 });
  g.cam.shot({ pos: [2.8, 1.1, -0.2], at: [-0.4, 3.8, 12], fov: 60, subject: starr });
  const target = v3(idol.x, 3, idol.z - 2), nag = g.nag('liftBarks', 5, 2);
  let rumble = 0;
  await g.play('focus', { text: 'Lift the statue with the Schwartz', style: 'lift', pose: 'castHold', dur: 7, drift: 1.1, beam: { from: starr, to: target },
    onK: (g, s, k, on) => { idol.y = k * 2.2; idol.roll = Math.sin(s.t * 9) * 0.01 * k; if (on && (rumble -= 1 / 60) <= 0) { rumble = 1.5; g.sfx('rumble', { vol: 0.5 }); g.fx('dust', { at: [idol.x, 0, idol.z - 2], scale: 3 }); } g.trauma = Math.max(g.trauma, on ? 0.15 : 0); } });
  nag(); idol.y = 2.2; idol.roll = 0;
  const aura = g.emitter('schwartzGold', starr, { to: target, off: [0.2, 1.3, 0.5] });
  await g.cut(async () => {
    g.music('triumph');
    await g.talk('lifted', { each: L => { if (L.id === 'lifted.2') starr.look(v3(idol.x, 5, idol.z)); if (L.id === 'lifted.3') starr.look(null); },
      barf: async () => { barf.show(); g.cam.shot({ pos: [2.2, 1.3, 5.2], at: [-1.2, 1.8, 9.3], fov: 50, subject: barf }); await barf.go('under', { speed: 2.6, face: starr }); },
      crush: async () => { aura.stop(); starr.pose('idle'); starr.tween({ glow: 0 }); g.music('none'); g.cam.shot({ pos: [2.2, 1.3, 5.2], at: [-1.2, 1.6, 9.3], fov: 50, subject: barf }); await idol.move({ y: 0 }, 0.35, 'in'); g.sfx('crash'); g.sfx('thud'); g.shake(1); g.hitStop(0.1); g.fx('dust', { at: barf, feet: true, scale: 4 }); g.fx('debris', { at: barf, feet: true }); barf.pose('strain'); barf.set('flat', 1); g.sfx('howl'); await g.wait(0.4); },
    });
  });
  g.pair(starr, yogurt, true); await g.chat('rescue', { upto: 1 });
  g.possess(yogurt, { control: 'none' });
  await g.act('Take the ring back', async () => { await g.give('ring', starr, yogurt); starr.hold(null); yogurt.face(idol); });
  await g.cut(async () => {
    await g.talk('rescue', { after: 1, each: L => { if (L.id === 'rescue.2') { yogurt.look(v3(idol.x, 4, idol.z)); starr.place([0.6, 0, 3.6]); starr.face(yogurt, true); } if (L.id === 'rescue.3') { yogurt.look(null); starr.face(barf, true); } }, free: async () => {
      yogurt.pose('castHold'); g.cam.shot({ pos: [4.5, 1.5, 1.5], at: [-1, 2.2, 8], fov: 50, subject: barf }); g.sfx('magic');
      const e = g.emitter('schwartzGold', yogurt, { to: target, off: [0.1, 0.7, 0.3] }); await idol.move({ y: 1.5 }, 1); barf.pose('hop'); await barf.go(g.at('under', -1.6, 4.4), { speed: 1.8, face: starr }); await idol.move({ y: 0 }, 0.8); e.stop(); yogurt.pose('idle'); g.sfx('thud');
      const f = barf.rel(-0.15, 0.1, 0.1); g.cam.shot({ pos: barf.rel(-0.9, 0.9, 1.5), at: f, fov: 40, dof: 0.5 }); await g.wait(1.2);
    } });
    await g.merchChance('Spaceballs: the novelty Schwartz ring', 'Pocket a spare ring', starr);
  });
});

export default { id: 'training', cast: ['starr', 'barf', 'yogurt'], models: ['statue', 'vega/urn'], scenes: [riddle, lift] };
