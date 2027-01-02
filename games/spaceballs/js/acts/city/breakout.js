// 21. Stunt Doubles.
import { scene } from '../../core/blocking.js';
import { party, tag, halt, crossfire } from './common.js';

const FOES = { cast: 'trooper:black', weapon: 'rifle' };
const wave = (g, ...ks) => ks.map(k => g.free(g.at('foe' + k, g.rand.range(-0.8, 0.8), g.rand.range(0, 1.5))));
function shelter(g, P) { P.vespa.place([-1.2, 0, -12, 0]); P.dot.place([1.2, 0, -12.5, 0]); P.vespa.pose('cower'); P.dot.pose('cower'); }

const ambush = scene('ambush', 'Nobody move!', 57, [3654, 3690], 'innerhall', async g => {
  g.music('chase');
  const P = party(g, 'start', { armed: true }), { starr, barf, vespa, dot } = P, all = Object.values(P);
  g.take(starr); tag(g, all);
  await g.reach('mid', 'Make a run for the exit', { r: 2 });
  halt(all);
  const guard = g.spawn('guard', 'trooper:undies', [1, 0, 8, Math.PI], { held: 'rifle', pose: 'aim' }), guard2 = g.spawn('guard2', 'trooper2:undies', [-1.2, 0, 8.5, Math.PI], { held: 'rifle', pose: 'aim' });
  all.forEach((a, i) => a.place([[0.6, -7], [-0.8, -7.6], [1.6, -9], [-1.8, -9.2]][i]));
  await g.chat('ambush', { upto: 3, turn: false, host: starr });
  g.cam.shot({ pos: [2.2, 1.9, -10], at: [0, 1.3, 8], fov: 45 });
  await g.act('Open fire!', null, { kind: 'tap', quiet: false });
  await g.cut(async () => {
    g.music('action');
    await g.talk('ambush', { after: 3, turn: false, shoot: async () => {
      g.cam.shot({ pos: [2.2, 1.9, -10], at: [0, 1.3, 8], fov: 45 });
      for (let i = 0; i < 3; i++) await g.bolt(starr, [g.rand.range(-2, 2), 1.5, 11], { color: 0x50ff70, wait: 0.15 });
      for (const a of [guard, guard2]) { a.pose('panic'); a.run([0, 40]).then(() => a.remove()); }
      await g.wait(1);
      for (const k of ['west', 'east']) await g.bolt(g.by(k, 0, 0, 0, 1.5), [g.rand.range(-2, 2), 1, -9], { color: 0xff3020 });
    } });
    shelter(g, P); vespa.place([-0.9, 0, -10.4, 0.3]); dot.place([0.5, 0, -10.8, -0.3]); barf.place([-1.9, 0, -9.2, 0.6]); starr.place([1.4, 0, -8.6, -0.3]);
    await g.talk('pinned', { turn: false, house: 0 });
    shelter(g, P);
  });
  g.merch('m', [-8.5, 0, -9], 'Spaceballs: the prison soap');
  await g.play('shoot', { ...FOES, text: 'Hold off the prison guards', waves: [wave(g, 1, 2, 5), wave(g, 3, 4, 6, 5)], allies: [barf], barks: { kill: 'fightBarks' }, soft: true });
});

const pipe = scene('pipe', 'Return to sender', 57, [3690, 3712], 'innerhall', async g => {
  g.music('action');
  const P = party(g, 'mid', { armed: true }), { starr, barf } = P;
  shelter(g, P); starr.place([0.5, 0, -7.5, 0]); barf.place([-1.5, 0, -8, 0]);
  const fire = crossfire(g, ['north', 'west'], [0, -8], 0.6);
  await g.chat('empty', { upto: 3, each: L => { if (L.id === 'empty.1') { g.toss('rifle', barf, g.by(barf, 1.5, 1)); } if (L.id === 'empty.3') barf.face('pipes'); } });
  barf.hold(null);
  g.take(barf);
  await g.use('pipes', 'Grab the plumbing', { text: 'Barf has a notion. Get to the pipes!', r: 2.2 });
  barf.place('pipes'); barf.face(1.57, true);
  await g.chat('empty', { after: 3 });
  barf.place([8.9, 0, -6.5]); barf.face([9.8, -5.9], true); barf.pose('pull'); g.perform(barf, { with: [[9.8, 1.3, -6]], yaw: -0.45, span: 2.0, below: 1.3, drop: 0.1 });
  await g.play('mash', { text: 'Wrench the pipes off the wall', label: 'Heave', goalLabel: 'Plumbing', need: 12, sfx: 'clang', onPress: () => { g.fx('steam', { at: [9.8, 1.2, -6], scale: 0.6 }); g.shake(0.1); } });
  fire(); g.prop('pipes').hide(); g.sfx('crash'); g.fx('steam', { at: [9.8, 1.2, -6], scale: 2 });
  barf.pose('idle');
  await g.cut(async () => { g.cam.shot('est'); await barf.run([0, 0, -3, 0]); });
  starr.place([2.5, 0, -9, 0]);
  g.bark('pipe.1', { force: true });
  await g.play('shoot', { text: 'Send their fire straight back', cast: 'trooper:black', reflect: true, foes: wave(g, 5, 6, 1, 2, 3), barks: { reflect: 'pipe' }, soft: true });
  await g.chat('piped', { host: barf, more: async () => { g.cam.shot('est'); g.sfx('alarm'); for (let i = 0; i < 4; i++) { const a = g.spawn('more' + i, 'trooper:black', [i % 2 ? 13 : -13, (i >> 1) * 1.5], { held: 'rifle', extra: true }); a.run([i % 2 ? 7 : -7, i - 2]); } for (let i = 0; i < 4; i++) await g.bolt([i % 2 ? 12 : -12, 1.4, 0], [g.rand.range(-3, 3), 1, -4], { color: 0xff3020, wait: 0.15 }); } });
});

const dive = scene('dive', 'Everybody dive!', 57, [3712, 3728], 'innerhall', async g => {
  g.music('escape');
  const P = party(g, 'run'), { starr } = P, all = Object.values(P), rest = all.slice(1);
  g.possess(starr, { control: 'none' });
  const fire = crossfire(g, [[0, 0]], () => ({ x: starr.x, y: 0, z: starr.z + 12 }), 0.5, { r: 2 });
  await g.play('run', { text: 'Run for it!', path: [[0, 12], [0, 40], [0, 70]], style: 'escape', crew: rest, speed: 7, width: 1.8, obstacles: 7, label: 'Blast door', onK: (g, s, k) => { g.prop('blast').set('open', 1 - k * 0.45); } });
  fire();
  const B = g.prop('blast');
  await g.chat('door', { upto: 2, turn: false, cover: (a, L) => { if (L.id !== 'door.1') return false; g.cam.shot({ pos: [1, 1.8, 72], at: [0, 1.5, 80], fov: 50 }); B.tween({ open: 0.4 }, 1.5); g.sfx('gears'); return true; } });
  g.cam.shot({ pos: [2, 1.2, 86], at: [0, 1, 76], fov: 55 });
  await g.act('Dive!', null, { kind: 'tap', quiet: false });
  await g.cut(() => g.talk('door', { after: 2, dive: async () => {
    g.slowmo(0.5, 1.2);
    all.forEach((a, i) => { a.place([(i - 1.5) * 1.2, 0, 76 - (i % 2), 0]); a.do('dive'); g.leap(a, [(i - 1.5) * 1.2, 0, 83 - (i % 2)], 1.1, 0.6).then(() => a.pose('lie')); });
    B.tween({ open: 0 }, 1.4, 'in'); await g.wait(1.4); g.sfx('doorSlam'); g.shake(0.6); g.fx('dust', { at: [0, 0.2, 80.5], scale: 2 }); await g.wait(0.6);
  } }));
}, { stage: { variant: 'alarm' } });

const doubles = scene('doubles', 'The stunt doubles', 58, [3728, 3773], 'guardroom', async g => {
  g.music('tension');
  // Seen from behind until the reveal.
  const D = ['starr', 'barf', 'dot', 'vespa'].map((k, i) => g.spawn(k, k + ':stunt', 'dbl' + (i + 1), { pose: 'lie', solid: false, attend: false }));
  D[3].hold('cigar');
  const G = g.crowd('trooper:black', 'g', { held: 'rifle', pose: 'aim', face: 'mid' });
  const guard = g.spawn('guard', 'trooper:black', [2, 0, 2.5], { held: 'rifle', pose: 'aim', face: D[1] });
  const captain = g.spawn('captain', 'captain', 'door', { visible: false });
  const behind = () => { g.cam.shot({ pos: [0.6, 2.0, -5.2], at: [0.3, 1.3, 2], fov: 48 }); g.cam.s.auto = true; };
  await g.cut(async () => {
    behind();
    await g.talk('doubles', { upto: 2, turn: false, cover: a => { if (a === captain) return false; behind(); return true; },
      each: async L => { if (L.id === 'doubles.1') D.forEach(a => { a.pose('handsUp'); }); if (L.id === 'doubles.2') { await g.door('door', 1); captain.show(); await captain.go([0, 0, 2.2, Math.PI], { speed: 2 }); } } });
  });
  g.possess(captain, { control: 'none' }); g.cam.frame(captain, 'medium');
  await g.act('Savor the victory', () => captain.do('laugh'));
  await g.chat('doubles', { after: 2, cues: { turn: async () => {
    g.music('none'); g.sfx('scratch'); D.forEach(a => { a.face(0); a.pose('idle'); });
    captain.place([0.6, 0, 2.6]); captain.face(D[1], true); g.cam.shot('lineup'); await g.wait(1.6);
    g.cam.frame(D[3], 'close', { angle: 0.2 }); D[3].do('shrug'); g.fx('smoke', { at: D[3].eye, scale: 0.3 }); await g.wait(1);
    guard.place([2.1, 0, 2.4]); guard.pose('idle'); g.pair(captain, guard, true);
  } }, each: L => { if (L.id === 'doubles.5') { captain.do('tantrum'); G.forEach((a, i) => { a.pose('idle'); a.run([i % 2 ? 1 : -1, 5.5]).then(() => a.remove()); }); } } });
});

export default { id: 'breakout', cast: ['starr:guard', 'barf:guard', 'vespa', 'dot', 'trooper:undies', 'trooper2:undies', 'trooper:black', 'captain', 'starr:stunt', 'barf:stunt', 'vespa:stunt', 'dot:stunt'], scenes: [ambush, pipe, dive, doubles] };
