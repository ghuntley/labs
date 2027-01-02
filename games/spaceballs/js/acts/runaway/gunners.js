// 5. Across Her Nose.
import { scene, bridge, car, cabin, flak, jolt, setFx } from '../../core/blocking.js';
import { v3, vadd } from '../../core/util.js';

// Spaceball One looming behind the little white car.
function pursuit(g, gap = 120) {
  const big = g.ship('sb1', 'spaceball1', [0, 0, 0]);
  const nose = big.mark('nose'), c = g.ship('car', 'mercedes', [nose.x, nose.y - 10, nose.z + gap]);
  return { big, c, nose };
}

const order = scene('order', 'A warning shot', 14, [1019, 1033], 'space', async g => {
  g.music('tension');
  const { big, c } = pursuit(g);
  g.drift(big, 10); g.drift(c, 10);
  await g.cut(async () => {
    await g.shipShot(c, { a: 0.5, a2: 0.3, d: 3, d2: 2.4, h: 0.3, dur: 3.5, fov: 55 });
    await g.stage('bridge', { cut: true });
    bridge(g); g.outside('target', 'mercedes', 60, { yaw: 0, scale: 2 });
    g.cam.shot('window'); await g.wait(1); await g.talk('order');
  });
  await g.stage('space', { cut: true });
  const P = pursuit(g, 70);
  const eye = vadd(P.nose, v3(0, 14, 10));
  g.cam.shot({ pos: eye, at: P.c, fov: 30 });
  await g.play('aim', { text: 'Fire warning shots across her nose. Do not hit her!', hint: 'Aim near the car, never at it.', preset: 'warning', miss: true, need: 5, targets: [{ thing: P.c, move: [8, 3, 0, 0.8], r: 0.12 }], scale: 5, sfx: 'laserBig', range: 70, gap: 0.6, barks: { hit: 'near', oops: 'oops' }, time: 30, soft: true });
  await g.cut(async () => {
    g.shipShot(P.c, { a: 1.2, d: 3, dur: 2, wait: 0 });
    g.bolt(vadd(P.nose, v3(0, 14, 0)), P.c, { scale: 6, sfx: 'laserBig' }); g.boom(P.c.mark('nose'), 0.6); await g.wait(1.5);
  });
});

const fireworks = scene('fireworks', 'Fireworks', 15, [1033, 1056], 'car', async g => {
  g.music('action');
  const { vespa, dot } = car(g); flak(g, 1.4);
  await g.cut(async () => { jolt(g, 0.6); await g.wait(0.5); await g.talk('car', { cover: cabin(g, 'est'), each: L => { if (L.id === 'car.3') { vespa.hold('phone'); vespa.do('grab'); } } }); });
  g.possess(vespa, { control: 'none' }); g.cam.shot('est');
  await g.play('keypad', { text: 'Dial 1-800-DRUIDIA', code: '1800', keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'], sfx: 'dial', onKey: () => { dot.do('bump', { upper: true }); } });
  await g.cut(() => g.merchChance('Spaceballs: the car air freshener', 'Grab the air freshener', vespa));
});

const cousin = scene('cousin', 'Major who?', 16, [1056, 1095], 'bridge', async g => {
  g.music('villain');
  const { crew, helmet, sandurz } = bridge(g, { crew: 15 });
  const gunner = g.spawn('gunner', 'gunner', 'gunner', { pose: 'sit', solid: false }), major = g.spawn('major', 'major', 'major');
  g.take(helmet);
  await g.use(gunner, 'Berate the gunner', { text: 'Have a word with that gunner', r: 3 });
  await g.cut(async () => {
    helmet.place(g.free(g.at('gunner', 0.6, -2.2))); sandurz.place(g.free(g.at('gunner', 1.8, -2.6))); major.place(g.free(g.at('gunner', -1, -1.6)));
    helmet.face(gunner, true); sandurz.face(helmet, true); major.face(helmet, true); gunner.pose('idle'); gunner.face(helmet, true);
    await g.talk('cousin', {
      each: L => { if (L.id === 'cousin.2') { gunner.tween({ visor: 1 }); gunner.do('visor'); } if (L.id === 'cousin.4') major.go(helmet, { near: 1.5 }); },
      stand: async () => {
        // the whole rank across the deck springs up
        for (const c of crew) { c.place(g.by(c, 0, -0.5)); c.face(c.x < 0 ? [0, c.z + 2.5] : helmet, true); }
        g.cam.shot({ pos: [-2.6, 1.75, 6.6], at: [-5.6, 1.35, 0.6], fov: 42, to: { pos: [-2.7, 1.72, 6.1] }, dur: 3, subject: crew[6], light: { wide: true } }); g.react(crew, 'saluteOnce', { pose: 'attention', spread: 0.15 }); g.sfx('thump'); await g.wait(0.7); },
    });
  });
});

const plea = scene('plea', 'Hurry, Daddy', 17, [1095, 1104], 'car', async g => {
  g.music('tension');
  const { vespa, dot } = car(g); vespa.hold('phone'); flak(g, 0.7); setFx(g, 'alarm', 0.4);
  await g.cut(async () => { jolt(g, 0.7); await g.talk('plea', { cover: cabin(g, 'est') }); dot.do('facepalm'); jolt(g, 0.8); await g.wait(1); });
});

export default { id: 'gunners', cast: ['helmet', 'sandurz', 'gunner', 'major', 'vespa', 'dot', 'trooper:crew'], models: ['spaceball1', 'mercedes'], optional: ['oops'], scenes: [order, fireworks, cousin, plea] };
