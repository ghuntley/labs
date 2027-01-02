// 24. Suck to Blow.
import { scene } from '../../core/blocking.js';
import { vadd, v3 } from '../../core/util.js';
import { orbit, wide, command, crew, bigSwitch, woods, study } from './common.js';

const plan = scene('plan', 'A two step plan', 71, [4033, 4072], 'space', async g => {
  g.music('tension');
  const O = orbit(g, { st: { bag: 0.85 }, air: 0.3 });
  await g.cut(() => wide(g, O.maid, { dur: 2.5, wait: 2.5, a: -1, a2: -0.9 }));
  // Fly in close for a look, through everything the vacuum is pulling up.
  const sw = O.maid.mark('switch'), P = (x, y, z) => { const q = vadd(sw, v3(x, y, z)); return [q.x, q.y, q.z]; };
  await g.play('fly', { text: 'Get close to Mega Maid through the flying debris', path: [P(-500, -150, 900), P(-380, -100, 650), P(-300, -40, 420), P(-200, 0, 260)], speed: 60, rings: 8, hazards: 12, hazardKind: 'debris', fire: false, soft: true });
  await g.stage('rv');
  const C = crew(g), { starr } = C, o = { cover: C.cover, turn: false };
  g.outside('maid', 'megamaid', 1400, { y: 0.05 });
  await g.chat('plan', { ...o, upto: 6 });
  g.possess(starr, { control: 'none' }); g.cam.shot('cab');
  await g.act('Fish out Yogurt’s ring');
  await g.chat('plan', { ...o, after: 6, ring: async () => { starr.hold('ring'); starr.tween({ glow: 1 }); g.cam.frame(starr, 'close'); g.fx('glitter', { at: starr.rel(0.1, 1.1, 0.4), color: 0xffc040, scale: 0.4 }); g.sfx('chime'); await g.wait(1); } });
});

const flip = scene('flip', 'Go, Schwartz!', 72, [4072, 4094], 'space', async g => {
  g.music('heroic');
  const O = orbit(g, { st: { bag: 0.9 }, air: 0.3 });
  const sw = bigSwitch(O.maid, g, 0);
  const ship = g.ship('eagle', 'eagle5', [sw.x - 150, sw.y - 25, sw.z + 110], { scale: 3 }); ship.aimAt(sw);
  sw.view({ x: -8, y: 6, z: 62, dx: -75, dy: -10, dur: 10 });
  g.bark('push.1', { force: true });
  const S = g.screen({ kind: 'readout', title: 'MEGA VAC', rows: [['MODE', 'SUCK'], ['AIR LEFT', '10%']], v: 0.1, color: '#ffc040' });
  const grip = g.prop('grip', { shape: 'none', at: O.maid.mark('switch'), size: [10, 10, 10] });
  await g.play('focus', { text: 'Wrestle the vacuum into reverse', style: 'reverse', dur: 9, beam: { from: ship, to: grip, raw: true, off: [0, 0, 10], scale: 1 },
    onK: (g, s, k) => { sw.set({ sw: k * 0.2, glow: 0.05 + k * 0.2 }); S.v = 0.1 + k * 0.9; S.rows[0][1] = k > 0.6 ? 'S…BLOW?' : 'SUCK'; },
    onStage: (g, s, n) => g.bark(n === 1 ? 'push.2' : 'cheer.' + ((n % 3) + 1), { force: true }) });
  g.screen(null);
  await g.cut(async () => {
    sw.view({ dur: 4 });
    if (!g.said.has('cheer.2')) await g.say('cheer.2', { nocam: true });
    g.sfx('clang', { rate: 0.5 }); g.sfx('switch', { rate: 0.5 }); await sw.tween({ sw: 1 }, 0.3, 'in'); g.flash(0.5); g.shake(0.6); g.fx('shockwave', { at: grip, scale: 40, color: 0xffc040 }); await g.wait(1);
    ship.hide(); sw.set('glow', 0);
    O.blow(); g.sfx('blow'); g.music('triumph'); wide(g, O.maid, { dur: 4 }); O.maid.tween({ bag: 0.4 }, 3.5); O.world.tween({ air: 1 }, 3.5); await g.wait(2.5); await g.merchChance('Spaceballs: the Schwartz foam finger', 'Wave the foam finger'); await g.wait(0.8);
  });
});

const blow = scene('blow', 'Suck to blow', 73, [4094, 4129], 'bridge', async g => {
  g.music('circus');
  const { helmet, sandurz, skroob } = command(g);
  await g.chat('flipped', { upto: 3, house: 0, flip: async () => { g.cam.shot('window'); g.rumble(1, 0.5); g.sfx('powerDown'); await g.wait(0.8); } });
  // Pass the buck down the chain of command.
  g.possess(skroob, { control: 'none' }); g.group([skroob, helmet, sandurz], { yaw: 0, span: 2.2, up: 0.1 });
  await g.act('Order Helmet to act', () => { skroob.face(helmet); skroob.do('point'); });
  await g.chat('flipped', { after: 3, upto: 4, house: 0 });
  g.possess(helmet, { control: 'none' });
  await g.act('Order Sandurz to act', () => { helmet.face(sandurz); helmet.do('point'); }, { kind: 'tap', quiet: false });
  await g.chat('flipped', { after: 4, upto: 5, house: 0 });
  g.possess(sandurz, { control: 'none' });
  await g.act('Order anybody to act', () => { sandurz.hold('mic'); }, { kind: 'tap', quiet: false });
  // Somebody takes action. It achieves nothing.
  const nobody = g.spawn('nobody', 'trooper:crew', g.free('mid'));
  g.take(nobody, { speed: 4.5 }); g.music('chase');
  const tries = [['console', 'Jiggle the main switch', 'Nothing happens.'], ['radar', 'Thump Mister Radar', 'Mister Radar is offended.'], ['coffee', 'Try Mister Mocha', 'Have a decaf.'], ['brake', 'Pull the brake', 'Wrong lever.']];
  await g.play('steps', { text: 'You are Somebody. Take action!', walk: true, any: true, list: true, time: 30, soft: true,
    steps: tries.map(([m, label, msg]) => ({ at: g.free(m), label, act: 'press', r: 2.5, sfx: 'deny', fn: () => { g.toast(msg); g.fx('sparks', { at: nobody, scale: 0.5 }); } })) });
  nobody.remove(); g.player = null; g.control = 'none'; g.music('circus');
  await g.cut(async () => {
    await g.talk('flipped', { after: 5, house: 0 });
    g.music('triumph');
    await woods(g, false);
    const roland = await study(g); roland.pose('faint'); g.prop('fx').set('gale', 0.7).tween({ gale: 0 }, 2.5);
    g.cam.frame(roland, 'full'); g.sfx('wind'); g.fx('glitter', { at: roland, color: 0x80c0ff, scale: 2 }); await g.wait(1);
    await g.getUp(roland); roland.do('cheerOnce');
    await g.talk('revived');
  });
}, { stage: { variant: 'maid' } });

export default { id: 'reverse', cast: ['starr', 'barf', 'vespa', 'dot', 'skroob:cap', 'helmet', 'sandurz', 'trooper:crew', 'roland'], models: ['megamaid', 'druidia', 'eagle5'], optional: ['push', 'cheer'], scenes: [plan, flip, blow] };
