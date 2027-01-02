// 25. In One Ear.
import { scene, flight, timing, setFx } from '../../core/blocking.js';
import { orbit, crew, hover } from './common.js';
import { v3, vadd, vsub, vnorm } from '../../core/util.js';

const CANAL = { stage: { variant: 'canal' } };

const ear = scene('ear', 'In one ear', 76, [4129, 4168], 'space', async g => {
  g.music('sneak');
  const { maid } = orbit(g, { flow: false, st: { vacuum: 0, bag: 0.2 } });
  const e = maid.mark('earL'), h = maid.mark('head'), out = vnorm(v3(e.x - h.x, 0, 0)), from = vadd(vadd(e, out, 260), v3(0, 30, 90)), inner = maid.def.marks.earInL ? maid.mark('earInL') : e;
  const ship = g.ship('eagle', 'eagle5', from, { scale: 1.5 }); ship.aimAt(e);
  await g.cut(async () => { g.cam.shot({ pos: vadd(vadd(e, out, 150), v3(0, 25, 170)), at: vadd(e, out, 30), fov: 50, to: { pos: vadd(vadd(e, out, 110), v3(0, 15, 110)), at: e }, dur: 3.5 }); await ship.move({ to: vadd(e, out, 60) }, 2.4, 'linear'); ship.aimAt(inner); await ship.move({ to: inner }, 0.8, 'in'); ship.hide(); });
  await g.stage('rv', { variant: 'canal' });
  const C = crew(g), o = { cover: C.cover, turn: false };
  await g.chat('lights', { ...o, upto: 2 });
  g.possess(C.barf, { control: 'none' }); g.cam.shot('cab');
  await g.act('Kill the cabin lights', () => { g.sfx('switch'); g.post({ fade: setFx(g, 'lights', 0) ? 0.5 : 0.85 }, 0.2); });
  await g.wait(0.6);
  await g.chat('lights', { ...o, after: 2, upto: 4, dark: () => {} });
  await g.act('Switch to infrared', () => { g.sfx('switch'); setFx(g, 'lights', 1); g.post({ fade: 0, ir: 1 }, 0.3); });
  await g.chat('lights', { ...o, after: 4, red: () => {} });
  await g.stage('space', { look: 'canal' });
  await flight(g, { text: 'Thread Eagle 5 through the ear canal', preset: 'canal', curve: 'weave', len: 1100, ir: true, soft: true, barks: { hit: 'canal', near: 'canal' }, onAt: [{ at: 0.1, fn: () => g.bark('canal.1') }, { at: 0.6, fn: () => g.bark('canal.3') }] });
});

const scan = scene('scan', 'Scanning the skull', 77, [4168, 4212], 'rv', async g => {
  g.music('sneak'); g.post({ ir: 1 }, 0);
  const C = crew(g), { starr } = C, o = { cover: C.cover, turn: false };
  await g.chat('scan', o);
  g.possess(starr, { control: 'none' }); g.cam.shot('tv');
  const S = g.screen({ kind: 'xray', v: 0.1, at: 0.7, caption: 'SCANNING' });
  await g.play('scrub', { text: 'Scan the skull for a self destruct', style: 'dial', button: 'Lock on', label: 'Scanner', start: 0.1, stops: [0.35, 0.7], rate: 0.3, tol: 0.04, barks: { miss: 'scanMiss' },
    onScrub: (g, s, v) => { S.v = v; S.caption = Math.abs(v - 0.7) < 0.06 ? 'BIG RED BUTTON' : Math.abs(v - 0.35) < 0.06 ? 'LAUNDRY?' : 'SCANNING'; },
    onStop: (g, s, i) => { if (i === 0) g.bark('scanMiss.1', { force: true }); } });
  S.found = true; S.caption = 'SELF DESTRUCT';
  await g.chat('scanFound', { ...o, each: L => { if (L.id === 'scanFound.3') g.screen(null); if (L.id === 'scanFound.5') { starr.pose('idle'); starr.place([0.5, 0, 2.5, -0.3]); C.vespa.place([0.3, 0, 1.5, 0]); } if (L.id === 'scanFound.6') starr.go('hatch'); } });
}, CANAL);

const pinch = scene('pinch', 'The famous nerve pinch', 78, [4212, 4280], 'canal', async g => {
  g.music('sneak');
  hover(g);
  const starr = g.spawn('starr', 'starr', [0, 4, -8.5, 0], { pose: 'climb', fixed: true });
  await g.cut(async () => { g.cam.shot({ pos: [4, 2, -2], at: [0, 2.5, -8.5], fov: 50 }); await g.slide(starr, [0, 0, -8.5], 2, 'linear'); starr.fixed = false; starr.pose('idle'); });
  g.take(starr);
  g.merch('m', [-4.5, 0, -16], 'Spaceballs: the giant cotton swab');
  await g.use('exit', 'Emergency exit', { text: 'Find a way inside', r: 2.2 });
  await g.cut(async () => { g.cam.shot('exit'); await g.door('door', 1); await starr.go('exit'); starr.hide(); await g.door('door', 0); g.emitter('alarmLight', [6, 3.2, 14]); await g.wait(1.2); });
  await g.stage('corridor');
  const hero = g.hero('starr', 'start', { walk: true });
  const guard = g.spawn('guard', 'trooper:black', 'guard', { pose: 'attention' });
  await g.play('sneak', { text: 'Creep up behind the guard', distract: true, to: [0.6, 8.5], r: 1.5, caught: 'reset', guards: [{ actor: guard, sweep: 1.6, rate: 0.7, range: 9, fov: 0.9 }] });
  await g.cut(async () => { guard.place([0.6, 0, 10.5, 0]); hero.place([0.6, 0, 9.7, 0]); g.cam.frame(guard, 'two', { from: hero, yaw: -1.3, size: 1.2 }); });
  await g.act('Apply the famous nerve pinch');
  await g.chat('pinch', { upto: 3, house: -1.57, pinch: async () => { g.cam.frame(guard, 'two', { from: hero, yaw: -1.3, size: 1.2 }); hero.do('pinch'); g.sfx('squeak'); await g.wait(0.8); guard.pose('idle'); guard.face(hero); await g.slide(hero, [0.6, 0, 9.1], 0.4, 'inOut'); await g.wait(0.2); } });
  g.cam.frame(guard, 'two', { from: hero, yaw: -1.57 });
  await g.play(timing, { text: 'Find the right spot on his shoulder', label: 'Pinch here', n: 1, soft: true, sfx: 'squeak', onGo: () => guard.do('point'), onHit: () => hero.do('pinch') });
  await g.chat('pinch', { after: 3, turn: false, house: -1.57, adjust: async () => { guard.face(0.5); await g.slide(hero, [0.5, 0, 9.75], 0.4, 'inOut'); hero.face(guard, true); g.cam.frame(guard, 'two', { from: hero, yaw: -1.45, size: 1.2 }); hero.do('pinch'); await g.wait(0.5); }, drop: async () => { g.cam.frame(guard, 'full', { yaw: -1.3 }); await g.flatten(guard, { act: 'fall' }); } });
  await g.use('panel', 'Use the guard’s keycard', { text: 'Open the self-destruct room', act: 'press' });
  await g.cut(async () => { g.cam.shot('panel'); g.sfx('deny'); await g.talk('palm', { nocam: true }); });
  const nag = g.nag('palmLoop', 4, 1.5);
  await g.use(guard, 'Borrow his glove', { text: 'The scanner wants an authorized hand', act: 'pickup', r: 2.2 });
  hero.hold('glove');
  await g.use('panel', 'Present the glove', { text: 'Present the borrowed hand', act: 'press' });
  nag();
  await g.cut(async () => {
    await g.talk('palmOk', { glove: async () => { g.cam.shot('panel'); g.sfx('bleeps'); await g.wait(0.6); g.prop('panel').set('ok', 1); g.sfx('accept'); hero.hold(null); await g.door('door', 1); } });
    await hero.go('door');
  });
});

const inside = scene('inside', 'Pleasant dreams', 80, [4280, 4337], 'vault', async g => {
  g.music('sneak');
  g.prop('bars').set('open', 0);
  const starr = g.spawn('starr', 'starr', g.at('door', 0, 2)), guard = g.spawn('guard3', 'trooper:black', 'guard', { pose: 'work' });
  const can = g.item('shaving', 'shelf', { scale: 1.3 });
  await g.chat('inside', { upto: 1, turn: false });
  g.possess(starr, { control: 'none' });
  starr.place([-4.0, 0, -3.6]); starr.face(can, true);
  g.perform(starr, { with: [can, guard], yaw: 1.35, span: 2.4, below: 1.2, room: 1.0, fov: 46 });
  const to = starr.rel(0.2, 1.3, 0.5);
  await g.play('focus', { text: 'Summon the shaving cream with the Schwartz', style: 'schwartz', dur: 4, stages: 1, slide: { thing: can, to }, button: 'Summon' });
  starr.place([-1.5, 0, -5.5]); starr.face(guard, true);
  await g.chat('inside', { after: 1,
    summon: async () => { can.remove(); starr.hold('shaving'); starr.do('catch'); guard.pose('idle'); await guard.hurry([-2.6, -4.6], { face: starr }); g.pair(starr, guard, true); },
    spray: async () => { g.cam.frame(guard, 'two', { from: starr, angle: 0.15, size: 1.3 }); starr.do('spray'); g.sfx('spray'); for (let i = 0; i < 4; i++) { g.fx('foam', { at: guard.eye, scale: 0.8 }); await g.wait(0.25); } guard.do('recoil'); await g.wait(0.4); await g.flatten(guard, { act: 'fall' }); starr.hold(null); } });
  g.take(starr);
  await g.use('reader', 'Insert the keycard', { text: 'Lower the barrier around the button', act: 'press' });
  await g.cut(async () => { g.cam.shot('bars'); g.sfx('powerDown'); await g.prop('bars').tween({ open: 1 }, 1.5); });
  await g.reach('button', 'Approach the big red button', { r: 1.2 });
  await g.cut(async () => { starr.place('button'); g.cam.shot('button'); await g.talk('button', { cams: { 1: 'hold' }, bars: () => {} }); });
});

export default { id: 'infiltrate', cast: ['starr', 'barf', 'vespa', 'dot', 'trooper:black'], models: ['megamaid', 'druidia', 'eagle5'], optional: ['palmLoop', 'scanMiss'], scenes: [ear, scan, pinch, inside] };
