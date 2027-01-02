// 1. We Brake for Nobody.
import { scene, bridge, shotOf } from '../../core/blocking.js';
import { v3, lerp } from '../../core/util.js';

const crawl = scene('crawl', 'Once upon a wrinkle in time', 1, [0, 112], 'space', async g => {
  g.music('theme');
  g.cam.shot({ pos: [0, 0, 0], at: [0, 0, 100], fov: 50 });
  const total = g.lines.crawl.reduce((n, l) => n + (l.text ? g.durOf(l) + 0.4 : 0), 0);
  const c = g.prop('crawl', { model: 'crawl', at: [0, 0, 0], st: { k: 0, logo: 0 } });
  c.data.lines = g.lines.crawl.filter(l => l.text).map(l => l.text);
  await g.cut(async () => {
    g.sfx('gong', { vol: 0.6 });
    await c.tween({ logo: 1 }, 1.2, 'out'); await g.wait(1.6); await c.tween({ logo: 2 }, 1.4, 'in');
    c.tween({ k: 1 }, total + 2, 'linear');
    await g.wait(1);
    await g.talk('crawl', { nocam: true, upto: 4 });
  });
  g.goal('Squint at the small print'); await g.act('Squint', null); g.goal(null);
  await g.cut(async () => {
    g.cam.shot({ pos: [0, 0, 0], at: [0, 0, 100], to: { fov: 26 }, fov: 50, dur: 1.2 });
    await g.say('crawl.5', { nocam: true });
    await g.wait(0.8);
    c.tween({ k: 1.3 }, 2);
    await g.cam.shot({ pos: [0, 0, 0], at: [0, 0, 100], to: { at: [0, -60, 100] }, fov: 50, dur: 2.5 });
  });
}, { models: ['crawl'] });

const flyby = scene('flyby', 'The endless ship', 2, [112, 214], 'space', async g => {
  g.music('villain');
  const L = g.models.spaceball1.size[2], H = g.models.spaceball1.size[1];
  const big = g.ship('sb1', 'spaceball1', [0, 0, 0], { yaw: Math.PI });
  await g.cut(async () => {
    // the nose slides in overhead
    big.place([0, H * 0.62, L / 2 + 420]);
    g.cam.shot({ pos: [25, 0, 0], at: [-10, 90, 500], fov: 60 });
    g.rumble(6, 0.25); const hum = g.loop('engine', 0.8, 0.5);
    big.move({ z: L / 2 - 560 }, 7, 'linear');
    await g.wait(2.5); await g.say('flyby.1', { nocam: true }); await g.wait(2.5);
    hum.stop();
  });
  // An escort fighter has to fly the whole length of it.
  big.place([0, 0, 0], Math.PI);
  // Skim the flank of the hull, climbing over its widest shoulders.
  const W = g.models.spaceball1.size[0] * 0.5, z0 = -L / 2 + 20, z1 = L / 2 + 40;
  const say = (at, n) => ({ at, fn: () => g.bark('flyby.' + n, { force: true }) });
  await g.play('fly', { text: 'Escort Spaceball One. All of it.', model: 'fighter', preset: 'hull', path: [[W * 0.7, 45, z0], [W + 22, 55, lerp(z0, z1, 0.2)], [W + 5, 75, lerp(z0, z1, 0.4)], [W - 5, 85, lerp(z0, z1, 0.55)], [W + 15, 105, lerp(z0, z1, 0.75)], [W * 0.8, 115, z1]], speed: 60, rings: 12, hazards: 10, fire: false, soft: true, hpLabel: 'Escort',
    onAt: [say(0.3, 2), say(0.58, 3), say(0.82, 4)] });
  await g.cut(async () => {
    const key = big.def.marks.sticker ? 'sticker' : 'tail';
    // Hold on the bumper sticker, then let the ship pull away.
    let t = 0; g.cam.drive((c, dt) => { t += dt; const u = Math.min(1, t / 7), e = u * u * (3 - 2 * u), q = big.mark(key);
      c.pos = v3(q.x + lerp(150, 20, e), q.y + lerp(90, 20, e), q.z + lerp(170, 230, e) + Math.max(0, t - 5) * 20); c.at = v3(q.x, q.y + lerp(50, 25, e), q.z); c.fov = 50; });
    g.drift(big, 30); g.sfx('rumble');
    await g.wait(1.5);
    await g.say('flyby.5', { nocam: true });
    await g.wait(1.5);
  });
});

const sighting = scene('sighting', 'Planet Druidia has come into view', 3, [214, 300], 'bridge', async g => {
  g.music('villain');
  const { crew, sandurz } = bridge(g, { helmet: false, sandurz: 'front' });
  const rico = g.spawn('rico', 'rico', g.at('mid', 2, 0));
  rico.place(g.at('front', 1.5, -6));
  await g.cut(async () => { await g.push('est', 3); await rico.hurry(g.at('front', 0.6, -1.6)); g.pair(rico, sandurz); await g.talk('sighting'); });
  // Dark Helmet's entrance is the player's to make.
  const helmet = g.spawn('helmet', 'helmet', g.at('door', 0, 0.6), { visible: false, st: { visor: 0 } });
  await g.cut(async () => {
    g.cam.shot('door');
    await g.talk('entrance', { upto: 2, nocam: true, each: L => { if (L.who === 'sandurz') { g.cam.frame(sandurz, 'medium'); g.react(crew, null, { pose: 'attention', face: g.at('mid', 0, 4) }); } } });
    for (const c of crew) { c.pose('attention'); c.face([g.mark('mid').x, c.z]); }
    g.cam.shot('door');
    await g.door('door', 1, 1); g.fx('steam', { at: helmet, feet: true, scale: 2 }); helmet.show(); g.sfx('sting');
    await g.wait(1);
  });
  g.take(helmet, { walk: true }); helmet.pose('swagger');
  g.merch('m', g.free(g.at('entry', -5, 1)), 'Spaceballs: the lunchbox');
  await g.reach('mid', 'Make a terrifying entrance', { r: 2.5 });
  g.react(crew, 'saluteOnce');
  await g.reach(g.at('rico', 0, -1.5), 'Stride menacingly to the front of the bridge', { r: 2.5 });
  helmet.pose('idle');
  await g.cut(async () => {
    helmet.place(g.at('helmet', 0, -1.5)); sandurz.place('sandurz'); rico.place(g.at('rico', -0.5, 0.5));
    g.pair(helmet, sandurz, true); rico.face(helmet, true);
    g.cam.frame(helmet, 'medium'); helmet.pose('choke'); g.sfx('hiss'); g.emote(helmet, 'panic');
    await g.wait(1.6); helmet.pose('idle'); await g.visor(true);
    await g.talk('entrance', { from: 3 });
  });
});

const zap = scene('zap', 'Anything but that', 3, [300, 345], 'bridge', async g => {
  g.music('tension');
  const { crew, helmet, sandurz } = bridge(g, { visor: 1, crewPose: 'attention', helmet: g.at('helmet', 0, -1.5) });
  const rico = g.spawn('rico', 'rico', g.at('rico', -0.5, 0.5));
  g.pair(helmet, sandurz, true); rico.face(helmet, true);
  for (const c of crew) c.face([g.mark('mid').x, c.z]);
  await g.chat('report', {
    ring: async () => { helmet.face(rico); helmet.hold('ring'); helmet.pose('castHold'); helmet.tween({ glow: 1 }, 0.5); g.sfx('powerUp'); g.insert(helmet.rel(0.25, 1.3, 0.5), { yaw: helmet.yaw, d: 0.9, angle: 0.5 }); g.fx('glitter', { at: helmet.rel(0.25, 1.3, 0.5), color: 0x40ff60, scale: 0.5 }); await g.wait(1.4); },
  });
  g.possess(helmet, { control: 'none' });
  helmet.face(rico, true); g.cam.frame(rico, 'two', { from: helmet, push: 0, angle: 0.35, size: 1.5 });
  const low = () => v3(rico.x, rico.y + rico.h * 0.47, rico.z);
  let n = 0;
  await g.play('mash', { text: 'Give Sergeant Rico the Schwartz', label: 'Zap!', goalLabel: 'Schwartz', need: 12, sfx: 'zap', onPress: () => {
    g.fx('zap', { at: helmet.rel(0.25, 1.3, 0.5), to: low(), dur: 0.25 }); g.shake(0.12);
    if (n++ % 3 === 0) { rico.pose('idle'); rico.do('groin'); rico.effect('flash', 0.6); g.after(0.1, () => rico.effect('flash', 0)); }
    if (n === 4) g.bark('zap.1', { force: true });
  } });
  await g.cut(async () => {
    if (!g.said.has('zap.1')) await g.say('zap.1');
    helmet.pose('idle'); helmet.tween({ glow: 0 }); helmet.hold(null);
    g.cam.frame(rico, 'full'); await g.flatten(rico, { act: 'fall' }); g.fx('smoke', { at: low() });
    await g.say('zap.2');
    const two = crew.slice(-2); g.group([rico, helmet], { yaw: helmet.yaw + 1.4 });
    await g.all(two.map((c, i) => c.hurry(g.by(rico, i ? 0.8 : -0.8, 0))));
    two.forEach(c => c.do('pickup')); await g.wait(0.6);
    rico.pose('wounded'); rico.go('entry', { speed: 2.5 }); two.forEach((c, i) => c.follow(rico, 0.8, i ? 0.7 : -0.7));
    await g.wait(1);
    await g.talk('zap', { from: 3 });
    rico.remove(); two.forEach(c => c.remove());
  });
});

const coffee = scene('coffee', 'Mister Mocha', 3, [345, 433], 'bridge', async g => {
  g.music('villain');
  const { crew, helmet, sandurz } = bridge(g, { helmet: g.at('helmet', 0, -1.5) });
  helmet.face('window', true); sandurz.face(helmet, true);
  await g.chat('where', { cams: { 1: 'window' } });
  g.take(helmet); sandurz.follow(helmet, 2.2, 0.8);
  await g.use('coffee', 'Consult the radar', { text: 'Find the radar yourself', act: 'press' });
  const cm = g.prop('coffee');
  await g.cut(async () => {
    helmet.place('coffee'); sandurz.follow(null); sandurz.place(g.at('coffee', -1.3, -0.5)); sandurz.face(helmet, true);
    cm.set('on', 1); g.insert(cm, { yaw: helmet.yaw + Math.PI, d: 1.6, lift: 0.3, angle: 0.6 }); g.fx('steam', { at: v3(cm.x, cm.y + 0.5, cm.z), scale: 0.5 }); g.sfx('pour'); await g.wait(1.2);
    helmet.face(sandurz);
    await g.talk('coffee', { cams: { 1: shotOf(g, 'coffee', 'medium') }, each: L => { if (L.who === 'crowd') { g.cam.shot('est'); g.react(crew, null, { face: helmet, pose: 'cover' }); } } });
    sandurz.do('give'); g.sfx('pour', { vol: 0.5 }); await g.wait(0.5); helmet.hold('mug');
  });
  sandurz.hurry(g.at('radar', -1.3, -0.4));
  const route = [g.free(g.at('coffee', -1, -2.5)), g.free(g.at('front', 0, -1.5)), g.free('radar')];
  g.leadWalk(helmet, { to: route[0], angle: 0.6, dist: 3.6, up: 1.45, look: 1.1 });
  await g.play('balance', { text: 'Carry your scalding coffee over to the radar', hint: 'Lean against the tilt. Do not spill a drop.', style: 'tray', load: null, pose: 'carry', keepCam: true, path: route, speed: 1.8, label: 'Coffee', goalLabel: 'To the radar', sfx: 'splash', fx: 'steam' });
  helmet.hold('mug');
  await g.cut(async () => {
    helmet.place('radar'); sandurz.place(g.at('radar', -1.3, -0.3)); g.pair(helmet, sandurz, true);
    const rd = g.prop('radar');
    await g.talk('radar', {
      cams: { 2: shotOf(g, 'radar', 'medium') },
      viewer: async () => { sandurz.do('press'); g.sfx('tvOn'); rd.set('on', 1); g.screen({ kind: 'radar', mode: 'planet' }); g.cam.shot('radar'); await g.wait(2); g.screen(null); },
      sip: async () => { g.cam.frame(helmet, 'close'); helmet.do('drink'); await g.wait(0.8); },
      slap: async () => { await g.smack(sandurz, helmet, 'slap', { wait: 0 }); g.fx('spit', { at: helmet.eye, to: helmet.rel(0, 1.4, 1) }); g.sfx('spit'); await g.wait(0.4); },
    });
    g.fx('steam', { at: helmet.head }); helmet.pose('flail'); g.shake(0.3); await g.wait(1.2);
  });
});

export default { id: 'arrival', cast: ['helmet', 'sandurz', 'rico', 'trooper:crew'], models: ['spaceball1', 'fighter', 'crawl'], scenes: [crawl, flyby, sighting, zap, coffee] };
