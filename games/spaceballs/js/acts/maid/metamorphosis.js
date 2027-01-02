// 23. Ready, Kafka?
import { scene, pass, bridge } from '../../core/blocking.js';
import { orbit, wide, command, huddle, MAID, crew, bigSwitch, woods, study } from './common.js';

const jog = scene('jog', 'President on deck', 61, [3833, 3883], 'space', async g => {
  g.music('villain');
  await g.cut(() => pass(g, 'spaceball1', { cut: true, dur: 2.5, speed: 50, sfx: 'rumble', planet: 'druidia', shot: { a: 0.6, a2: 0.8, d: 0.6, d2: 0.5, h: 0.15 } }));
  await g.stage('bridge');
  const B = bridge(g, { skroob: 'entry', cap: true, crew: 12 }), { crew: men, helmet, sandurz, skroob } = B;
  g.outside('world', 'druidia', 2600, { y: -0.1 });
  g.possess(skroob, { control: 'none' });
  await g.play('run', { text: 'Jog the length of this absurdly long ship', path: ['entry', 'mid', g.at('front', 0, -5)], style: 'base', speed: 4.5, width: 1.2, obstacles: 3, pickups: 4, label: 'To the bridge' });
  await g.cut(async () => {
    huddle(g, B); helmet.face(skroob, true); sandurz.face(skroob, true);
    await g.talk('jog', { upto: 12, host: skroob, house: 0,
      each: L => {
        if (L.who === 'crowd') { g.cam.shot('crewL', { subject: men[5], light: { wide: true } }); g.react(men, 'saluteOnce', { pose: 'attention', face: skroob }); }
        if (L.id === 'jog.3') for (const c of men) { c.pose('sit'); c.place(c.id); }
        if (L.id === 'jog.10') skroob.face('window', true);
        if (L.id === 'jog.9') { for (const a of [skroob, helmet, sandurz]) a.face('window'); g.cam.shot('window'); }
        if (L.id === 'jog.11') helmet.face(sandurz, true);
      }, cams: { 9: 'hold' },
      tongue: async () => { g.cam.frame(helmet, 'close'); helmet.set('tongue', 1); g.sfx('boing', { vol: 0.4 }); await g.wait(0.9); },
      untongue: async () => { helmet.set('tongue', 0); },
      shrug: async () => { g.cam.frame(helmet, 'medium'); await helmet.do('shrug'); } });
  });
  g.take(skroob);
  g.merch('m', g.free(g.at('mid', -4, -6)), 'Spaceballs: the presidential jogging suit');
  await g.use(g.free('console'), 'Give the order', { text: 'Take your place at the window', r: 2.5 });
  huddle(g, B, 10); await g.chat('jog', { from: 13, host: skroob, house: 0 });
});

const transform = scene('transform', 'Metamorphosis', 62, [3883, 3968], 'rv', async g => {
  g.music('tension');
  const C = crew(g);
  g.outside('world', 'druidia', 2500, { y: -0.3, x: 0.2 }); g.outside('sb1', 'spaceball1', 1500, { x: -0.2, y: 0.05, yaw: 1.2 });
  await g.chat('watch', { cover: C.cover, turn: false });
  await g.stage('space'); g.music('maid');
  const { maid } = orbit(g, { st: { morph: 0, vacuum: 0, bag: 0 }, flow: false, open: 0 });
  const stage = async (i, to, shot, steps) => {
    wide(g, maid, { dur: 8, ...shot });
    const from = maid.st.morph;
    await g.play('steps', { text: 'Run the metamorphosis sequence', list: true, gap: 0.8, limit: 8, steps: steps.map((label, k) => { const at = u => from + (to - from) * (k + u) / steps.length; return { label, button: 'abc'[(k + i) % 3], kind: k ? 'mash' : 'hold', dur: 1.4, need: 8, sfx: k ? 'gears' : 'transform', onK: (g, s, u) => maid.set('morph', Math.max(maid.st.morph, at(u))), fn: () => { maid.tween({ morph: at(1) }, 0.6); g.sfx('servo'); g.shake(0.2); } }; }) });
    await maid.tween({ morph: to }, 0.8);
  };
  await stage(0, 0.3, { a: 1.0, a2: 0.8, d: 0.95, d2: 0.8, h: 0.25, look: [0, 0, 0] }, ['Retract the hull', 'Open the plating']);
  await g.chat('t1', { nocam: true });
  await stage(1, 0.55, { a: -1.0, a2: -0.8, d: 1.0, h: 0.15, look: [0, 0, 0] }, ['Unfold the arms', 'Extend the legs']);
  await g.cut(async () => {
    await g.stage('rv', { cut: true }); const D = crew(g);
    await g.talk('t2', { cover: D.cover, turn: false });
    await g.stage('space', { cut: true });
  });
  const O = orbit(g, { st: { morph: 0.55, vacuum: 0, bag: 0 }, flow: false, open: 0 }), m2 = O.maid;
  await g.cut(async () => { wide(g, m2, { a: 0.5, a2: 0.3, d: 1.05, h: 0.1, look: [0, 0, 0], dur: 5 }); g.sfx('transform'); m2.tween({ morph: 0.74 }, 3); await g.talk('t3', { nocam: true }); });
  wide(g, m2, { a: -0.3, a2: -0.5, d: 1.15, h: 0.1, look: [0.05, 0.05, 0], dur: 8 });
  await g.play('steps', { text: 'Finish the transformation', list: true, gap: 1.2, limit: 6, steps: [
    { label: 'Raise the crown', sfx: 'transform', fn: () => m2.tween({ morph: 0.82 }, 1.2) },
    { label: 'Tie the apron', button: 'b', sfx: 'zip', fn: () => m2.tween({ morph: 0.88 }, 1.0) },
    { label: 'Deploy vacuum cleaner', button: 'c', kind: 'hold', dur: 1.2, sfx: 'gears', onK: (g, s, u) => m2.set('morph', Math.max(m2.st.morph, 0.88 + u * 0.12)), fn: () => m2.tween({ morph: 1 }, 0.5) }] });
  await g.cut(async () => {
    m2.tween({ morph: 1 }, 0.5); wide(g, m2, { a: -0.25, a2: -0.4, d: 0.75, d2: 0.85, h: -0.12, h2: -0.08, look: [0, 0.27, 0], dur: 6 });
    O.world.tween({ open: 1 }, 3); await g.talk('t4', { nocam: true, each: L => { if (L.id === 't4.3') wide(g, m2, { a: -0.45, a2: -0.55, d: 1.5, d2: 1.65, h: 0, look: [0.05, -0.05, 0.05], dur: 6 }); } });
  });
});

const sweep = scene('sweep', 'Operation Clean Sweep', 66, [3968, 4033], 'bridge', async g => {
  g.music('maid');
  command(g, { visor: 1 });
  const drummer = g.spawn('drummer', 'drummer', 'drums', { pose: 'drums', solid: false });
  await g.chat('maid', { upto: 1, house: 0 });
  g.possess(drummer, { control: 'none' }); g.perform(drummer, { with: [drummer.rel(0, 1.0, 0.8)], angle: 0.6, span: 2.0, below: 1.2, lift: 0.4 });
  await g.play('rhythm', { text: 'Roll the timpani for the big reveal', bpm: 120, pattern: 'a.a.b.b.aaaab', names: ['Boom', 'Bam'], sfx: ['timpani', 'timpani'], onBeat: (g, s, i, r) => { if (r !== 'miss') g.shake(0.1); } });
  await g.cut(async () => {
    await g.talk('maid', { after: 1, house: 0, drums: async () => { g.sfx('drumroll'); g.cam.frame(drummer, 'medium'); await g.wait(1.2); } });
    await g.stage('space');
    const O = orbit(g, { st: { bag: 0.1, vacuum: 0 }, flow: false }), sw = bigSwitch(O.maid, g, 0.12); sw.view({ dur: 3, dx: -12 }); await g.wait(0.8); g.sfx('switch', { rate: 0.5 }); g.sfx('clang', { rate: 0.5 }); await sw.tween({ sw: 0 }, 0.3, 'in'); g.shake(0.4); g.sfx('vacuum'); await g.wait(0.8);
    O.suck(); wide(g, O.maid); O.maid.tween({ bag: 0.5 }, 3); await g.wait(3);
    await woods(g, true);
    await g.stage('bridge', { variant: 'maid' });
  });
  const B = command(g, { visor: 1 }), trio = [B.skroob, B.helmet, B.sandurz];
  trio.forEach((a, i) => a.place(g.at('front', (i - 1) * 1.3, -2, Math.PI)));
  g.possess(B.skroob, { control: 'none' }); g.group(trio, { yaw: Math.PI, span: 2.2, up: 0.1 });
  g.bark('chant.1', { force: true });
  await g.play('rhythm', { text: 'Lead the chant', style: 'chant', crew: [B.helmet, B.sandurz], labels: ['Suck!'], onBeat: (g, s, i) => { if (i === 6) g.bark('chant.1'); } });
  await g.cut(async () => {
    g.music('sad');
    const roland = await study(g); roland.pose('choke'); g.prop('fx').set('gale', 1);
    g.emitter('sandBlow', roland, { off: [0, 1.5, 0], scale: 1 }); g.fx('papers', { at: roland });
    await g.talk('roland');
    roland.pose('idle'); g.cam.frame(roland, 'full'); await g.flatten(roland, { act: 'fall', wait: 1 });
  });
}, MAID);

export default { id: 'metamorphosis', cast: ['skroob:cap', 'helmet', 'sandurz', 'trooper:crew', 'drummer', 'starr', 'barf', 'vespa', 'dot', 'roland'], models: ['spaceball1', 'megamaid', 'druidia'], scenes: [jog, transform, sweep] };
