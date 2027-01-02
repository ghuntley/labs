// 27. Abandon Ship.
import { scene, bridge, jolt } from '../../core/blocking.js';
import { orbit, crew, hover } from './common.js';
import { v3, vadd, vsub, vnorm } from '../../core/util.js';

const ALARM = { stage: { variant: 'maidAlarm' } };
const clock = (g, t) => g.screen({ kind: 'readout', title: 'SELF DESTRUCT', rows: [t, 'HAVE A NICE DAY'], color: '#ff4030', blink: true });
function panic(g, men) {
  for (const a of men) { a.pose('panic'); a.solid = false; }
  g.bg(async h => { while (!h.dead) { for (const a of men) if (!a.path && !a.gone) a.run(g.free([g.rand.range(-5, 5), g.rand.range(-14, 3)])); await g.wait(0.5); } });
}

const red = scene('red', 'Abandon ship!', 81, [4590, 4662], 'bridge', async g => {
  g.music('escape');
  const { crew: men, sandurz, skroob } = bridge(g, { helmet: false, skroob: true, cap: true });
  g.emitter('alarmLight', g.by('mid', 0, 0, 0, 5)); clock(g, '2:45');
  const away = () => g.cam.shot('est');
  await g.chat('red', { upto: 6, away, each: L => { if (L.id === 'red.6') sandurz.hold('mic'); } });
  panic(g, men);
  g.possess(sandurz, { control: 'none' }); g.cam.frame(sandurz, 'medium');
  await g.act('Announce the evacuation');
  await g.chat('red', { after: 6, away, cams: { 7: 'est' }, each: L => { if (L.id === 'red.8') { skroob.go(sandurz, { near: 0.8, speed: 3 }); skroob.pose('beg'); } if (L.id === 'red.9') clock(g, '2:00'); } });
  g.screen(null);
  await g.stage('canal', { variant: 'alarm' });
  const ship = hover(g);
  const starr = g.hero('starr', 'exit', { speed: 5 });
  g.merch('m', [-4.5, 0, 16], 'Spaceballs: the self destruct souvenir button');
  const t = g.countdown(25, () => g.fail('Cut! The hero missed his ride.'), 'Get aboard');
  await g.reach('ladder', 'Run back to Eagle 5', { r: 2 });
  t.end();
  await g.cut(async () => {
    g.cam.shot({ pos: [4, 2, -1], at: [0, 3, -8.5], fov: 55 }); starr.fixed = true; starr.pose('climb');
    [0, 1].forEach(i => { const f = g.spawn('f' + i, 'trooper:black', [5, 0, 13 + i], { held: 'rifle', extra: true }); f.run([i * 2 - 1, 2]); });
    await g.slide(starr, [0, 4.5, -8.5], 1.5, 'linear'); starr.hide(); ship.set({ ladder: 0, hatch: 0 });
    for (let i = 0; i < 4; i++) await g.bolt([i % 2 ? 1 : -1, 1.5, 3], [g.rand.range(-1, 1), 4.6, -8], { color: 0xff3020, wait: 0.15 });
  });
  await g.stage('rv', { variant: 'canal' });
  const C = crew(g), o = { cover: C.cover, turn: false };
  C.starr.pose('idle'); C.starr.place(g.free('aisle'));
  await g.chat('aboard', { ...o, upto: 2, each: L => { if (L.id === 'aboard.2') { C.starr.place('pilot'); C.starr.pose('drive'); } } });
  g.possess(C.starr, { control: 'none' }); g.cam.shot('cab');
  await g.play('steps', { text: 'Get us out of here', limit: 4, steps: [{ label: 'Full throttle', sfx: 'lever', fn: () => { g.bark('aboard.3', { force: true }); g.prop('lever').tween({ on: 1 }, 0.3); } }, { label: 'Hyperjets', button: 'b', sfx: 'ignite', fn: () => g.bark('aboard.4', { force: true }) }], gap: 1 });
  await g.cut(async () => { g.cam.shot('cab'); jolt(g, 0.8); g.rumble(1.5, 0.5, 'warp'); for (const a of Object.values(C)) a.do?.('recoil', { upper: true }); await g.wait(1.5); });
}, ALARM);

const pods = scene('pods', 'Find an escape pod', 85, [4662, 4738], 'podbay', async g => {
  g.music('escape');
  const skroob = g.hero('skroob:cap', 'start'), sandurz = g.spawn('sandurz', 'sandurz', g.at('start', 1, -1)), helmet = g.spawn('helmet', 'helmet', g.at('start', -1, -1.5), { st: { visor: 1 } });
  sandurz.follow(skroob, 2, 1); helmet.follow(skroob, 2.5, -1);
  const H = i => g.prop('hatch' + i);
  H(1).set({ open: 0, gone: 1 });
  const launch = async (i, who) => { g.cam.shot('pod' + i); who?.place('pod' + i); g.sfx('doorSlam'); await H(i).tween({ open: 0 }, 0.4, 'in'); who?.hide(); g.sfx('whoosh'); g.sfx('ignite'); H(i).set('gone', 1); g.shake(0.5); g.fx('steam', { at: g.by('pod' + i, 0, 0, 0, 1), scale: 1.5 }); await g.wait(0.8); };
  const gather = (i, lead) => { const L = [lead, ...[skroob, sandurz, helmet].filter(a => a !== lead)]; L.forEach((a, k) => { a.follow(null); a.place(g.at('at' + i, [0, 1.6, -1.6][k], k ? -0.8 : 0)); a.face('pod' + i, true); }); };
  const regroup = () => { sandurz.follow(skroob, 2, 1); helmet.follow(skroob, 2.5, -1); };
  const guy = g.spawn('pizzaguy', 'pizzaguy', 'pod2', { held: 'pizza' }), lady = g.spawn('lady', 'lady', 'pod3');
  await g.reach('at2', 'Find a free escape pod', { r: 2 });
  await g.cut(async () => { gather(2, skroob); await g.talk('pods', { upto: 2 }); await launch(2, guy); });
  regroup();
  await g.reach('at3', 'Try the next pod', { r: 2 });
  await g.cut(async () => { gather(3, helmet); await g.talk('pods', { from: 3, knee: async () => { await lady.go(helmet, { near: 0.8, face: helmet }); await g.smack(lady, helmet, 'kick', { react: 'groin', sfx: 'bonk' }); }, launch2: async () => { await lady.go('pod3', { speed: 3 }); await launch(3, lady); } }); });
  regroup();
  const bear = g.spawn('bear', 'bear', 'pod4', { visible: false });
  await g.reach('at4', 'One pod left. Claim it!', { r: 2 });
  await g.cut(async () => { gather(4, skroob); await g.talk('bear', { upto: 2 }); });
  await g.act('Abandon your loyal officers');
  await g.cut(() => g.talk('bear', { after: 2, turn: false,
    sit: async () => { g.cam.shot('pod4'); await skroob.go(g.at('pod4', 0, 0.3), { speed: 3 }); skroob.face(Math.PI, true); skroob.pose('sit'); bear.place(g.at('pod4', 0, -0.3)); bear.show(); await g.wait(0.5); },
    roar: async () => { g.cam.shot('pod4'); g.sfx('roar'); g.shake(0.6); bear.do('flex'); await g.wait(0.5); },
    launch3: async () => { skroob.pose('panic'); await skroob.run(g.at('at4', 0, -2)); skroob.pose('idle'); skroob.face(bear); bear.do('wave'); await g.wait(0.8); await launch(4, bear); } }));
});

const cancel = scene('cancel', 'Out of service', 85, [4738, 4772], 'bridge', async g => {
  g.music('escape');
  const { helmet, sandurz, skroob } = bridge(g, { crew: 0, skroob: g.at('mid', 1, -8), helmet: g.at('mid', -1, -9), sandurz: g.at('mid', 0, -10), cap: true, visor: 1 });
  const away = () => g.group([skroob, helmet, sandurz]);
  clock(g, '0:20');
  await g.chat('cancel', { away });
  g.screen(null);
  g.take(skroob, { speed: 5 }); helmet.follow(skroob, 2, 1); sandurz.follow(skroob, 2.4, -1);
  const nag = g.nag('hunt', 4, 0.5);
  const decoy = (m, msg) => ({ at: g.free(m), decoy: true, hidden: true, label: 'Check here', onFind: () => g.toast(msg) });
  await g.play('search', { text: 'Find the cancellation switch', mark: true, scan: true, scanR: 20, scanLabel: 'Hunch', r: 2.2,
    items: [decoy('coffee', 'Just the coffee machine.'), decoy('brake', 'Emergency brake. Wrong emergency.'), decoy(g.at('mid', 4, -4), 'A lost sock.'), { at: g.free('cancel'), hidden: true, label: 'Open the panel' }] });
  nag();
  await g.cut(async () => {
    [skroob, helmet, sandurz].forEach((a, i) => { a.follow(null); a.place(g.free(g.at('cancel', (i - 1) * 1.1, -0.3))); });
    await g.talk('broken', { panel: async () => { sandurz.do('press'); g.sfx('click'); await g.prop('cancel').tween({ open: 1 }, 0.5); g.screen({ kind: 'card', lines: ['OUT OF SERVICE', 'Technician due next millennium'], bg: '#f0e8d0', fg: '#b01010' }); await g.wait(1.2); } });
    g.screen(null); clock(g, '0:10');
    for (const a of [skroob, helmet, sandurz]) { a.face(Math.PI); a.pose('cower'); }
    await g.talk('ten', { away, turn: false });
  });
}, ALARM);

const boom = scene('boom', 'Have a pleasant afternoon', 86, [4772, 4810], 'space', async g => {
  g.music('escape');
  await g.play('fly', { text: 'Race out of the ear canal before it blows', preset: 'escape', curve: 'weave', len: 1300, soft: true, onAt: [{ at: 0.05, fn: () => g.bark('run.1', { force: true }) }, { at: 0.55, fn: () => g.bark('run.2', { force: true }) }] });
  await g.cut(async () => {
    await g.stage('bridge', { variant: 'maidAlarm' });
    const B = bridge(g, { crew: 0, skroob: true, cap: true, visor: 1 }), trio = [B.sandurz, B.skroob, B.helmet];
    trio.forEach((a, i) => { a.place(g.at('mid', (i - 1) * 0.9, 0, Math.PI)); a.pose('cower'); });
    clock(g, '0:04'); g.group(trio, { yaw: Math.PI, d: 4 });
    await g.talk('last', { nocam: true });
    g.screen(null);
    await g.stage('space', { cut: true });
    const { maid } = orbit(g, { flow: false, st: { vacuum: 0, damage: 1 } });
    const e = maid.mark('earR'), out = vnorm(v3(e.x - maid.mark('head').x, 0, 0)), end = vadd(vadd(e, out, 900), v3(0, 100, 700));
    const ship = g.ship('eagle', 'eagle5', e, { scale: 4, st: { hyper: 1 } }); ship.aimAt(end); ship.move({ to: end }, 5, 'linear');
    const eye = vadd(vadd(e, out, 1000), v3(0, 100, 1200)); g.cam.shot({ pos: eye, at: [0, 50, 0], fov: 55 });
    // the lucky ones, already well away
    const toCam = vnorm(v3(eye.x, eye.y - 50, eye.z)), side = vnorm(v3(toCam.z, 0, -toCam.x));
    for (let i = 0; i < 6; i++) {
      const s = (i % 2 ? 1 : -1) * (0.5 + (i >> 1) * 0.3), from = vadd(vadd(vadd(v3(0, 50, 0), toCam, 1050 + i * 40), side, s * 150), v3(0, (i % 3 - 1) * 60, 0));
      const pod = g.flyPast('pod', from, vadd(vadd(vadd(from, toCam, 420), side, s * 380), v3(0, (i % 3 - 1) * 80, 0)), 6, { scale: 9, sfx: i ? null : 'flyby' });
      g.emitter('trail', pod, { scale: 6, color: 0x80c0ff });
    }
    for (let i = 0; i < 4; i++) { g.after(i * 0.3, () => g.boom(vadd(maid, v3(g.rand.range(-120, 120), g.rand.range(-300, 300), 100)), 40, { vol: 0.6 })); }
    await g.wait(1.4);
    maid.tween({ explode: 1 }, 6, 'linear'); g.sfx('bigExplode'); g.shake(1); g.flash(0.6);
    g.fx('shockwave', { at: maid, scale: 400 });
    await g.wait(3.5);
    await g.talk('boom', { nocam: true });
    g.music('triumph');
    await g.stage('rv');
    const C = crew(g);
    for (const [k, m] of [['starr', g.at('aisle', 0.4, -0.6)], ['vespa', g.at('aisle', -0.3, -1.4)], ['barf', g.at('aisle', 0.3, -2.6)], ['dot', g.at('aisle', -0.3, -3.6)]]) { C[k].pose('idle'); C[k].place(g.free(m)); }
    g.pair(C.starr, C.vespa, true); C.barf.face(C.starr, true); C.dot.face(C.starr, true);
    await g.talk('cheer', { hug: async () => { g.cam.shot('rear'); C.dot.pose('dance'); C.barf.pose('cheer'); g.sfx('cheer'); await C.vespa.go(C.starr, { near: 0.5, face: C.starr }); C.vespa.pose('hug'); C.starr.pose('hug'); await g.wait(1); } , each: () => { C.vespa.pose('idle'); C.starr.pose('idle'); } });
  });
}, { stage: { look: 'canal' } });

export default { id: 'countdown', cast: ['skroob:cap', 'sandurz', 'helmet', 'trooper:crew', 'trooper:black', 'starr', 'barf', 'vespa', 'dot', 'pizzaguy', 'lady', 'bear'], models: ['eagle5', 'megamaid', 'druidia', 'pod'], optional: ['hunt'], scenes: [red, pods, cancel, boom] };
