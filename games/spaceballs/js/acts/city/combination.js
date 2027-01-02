// 19. 1-2-3-4-5.
import { scene } from '../../core/blocking.js';

// Strap the princess to the doctor's tilting table.
function surgery(g, flat) {
  const table = g.prop('table').show().set('tilt', flat ? 1 : 0);
  const vespa = g.spawn('vespa', 'vespa', 'table', { fixed: true, solid: false, attend: false, pose: 'attention' });
  const fit = () => {
    const a = table.st.tilt * 1.45 + 0.12, s = Math.sin(a), c = Math.cos(a), ly = -0.88 - table.st.tilt * 0.12, lz = 0.2 - table.st.tilt * 0.1;
    const f = -ly * s + lz * c, u = 1.05 + ly * c + lz * s, p = table.rel(0, u, f);
    vespa.x = p.x; vespa.y = p.y; vespa.z = p.z; vespa.yaw = table.yaw; vespa.pitch = -a;
  };
  fit(); g.every(fit, true);
  const doc = g.spawn('schlotkin', 'schlotkin', g.free('doctor'), { face: vespa }), nurse = g.spawn('nurse', 'nurse', g.free('nurse'), { face: vespa, held: 'tray' }), arnold = g.spawn('orderly', 'orderly', g.free('orderly'), { face: vespa, pose: 'crossed' });
  return { table, vespa, doc, nurse, arnold, fit };
}
function villains(g, visor = 0) {
  const helmet = g.spawn('helmet', 'helmet', 'watch', { st: { visor } }), sandurz = g.spawn('sandurz', 'sandurz', 'watch2');
  return { helmet, sandurz };
}
const king = g => { const f = g.feed('main', 'royal', { roland: 'host' }); f.close('roland', 2.2, 40); return f; };
// Vespa is pinned to the table, so cover her from the front.
const slabCam = (g, vespa) => a => { if (a !== vespa) return false; const e = vespa.rel(0, 1.5 * Math.cos(vespa.pitch), 1.5 * Math.sin(vespa.pitch)); g.cam.shot({ pos: g.cam.pull(e, vespa.rel(0.5, 1.6, 1.9)), at: { x: e.x, y: e.y - 0.1, z: e.z }, fov: 36, dof: 0.5 }); g.cam.s.auto = true; return true; };

const threat = scene('threat', 'The original nose', 52, [3343, 3405], 'office', async g => {
  g.music('villain');
  const { table, vespa, doc, nurse, arnold } = surgery(g), { helmet, sandurz } = villains(g), cover = slabCam(g, vespa);
  king(g);
  await g.cut(async () => { await g.push('wide', 2); await g.talk('threat', { upto: 4, cover, each: L => { if (L.id === 'threat.2') helmet.face(doc); if (L.id === 'threat.3') doc.do('bow'); } }); });
  g.take(helmet);
  g.merch('m', g.free(g.at('mid', -5, -3)), 'Spaceballs: the novelty nose');
  await g.use(nurse, 'Take the incriminating photo', { text: 'Collect the evidence from the nurse', r: 2.2 });
  await g.cut(async () => {
    await g.give('photo', nurse, helmet); nurse.hold('tray');
    helmet.place('watch'); helmet.face('wall', true);
    await g.talk('threat', { after: 4, cover, photo: async () => { helmet.do('give'); g.sfx('sting'); g.screen({ kind: 'photo' }); await g.wait(1.2); } });
    g.screen(null); helmet.hold(null);
    await g.talk('standoff', { upto: 5, cover, each: L => { if (L.id === 'standoff.4') helmet.face(doc); if (L.id === 'standoff.5') doc.do('cheerOnce'); } });
  });
  g.possess(doc, { control: 'none' });
  g.cam.shot({ pos: table.rel(3, 1.8, 2.6), at: table.rel(0, 1.1, 0), fov: 45 });
  await g.play('steps', { text: 'Prepare the procedure', steps: [
    { label: 'Snap on gloves', sfx: 'slap', act: 'flex' },
    { label: 'Polish the scalpel', button: 'b', sfx: 'clang', fn: () => { nurse.do('give'); g.fx('glitter', { at: nurse.chest, scale: 0.5 }); } },
    { label: 'Crack Arnold’s knuckles', button: 'c', sfx: 'crunch', fn: () => { arnold.pose('idle'); arnold.do('flex'); } },
    { label: 'Lower the table', sfx: 'servo', act: 'pullLever' },
  ] });
  await g.cut(async () => {
    await g.talk('standoff', { after: 5, cover, tilt: async () => { g.cam.shot({ pos: table.rel(3, 1.8, 2.6), at: table.rel(0, 1.1, 0), fov: 45 }); g.sfx('servo'); g.emote(vespa, 'panic', 2, 3); await table.tween({ tilt: 1 }, 1.6); vespa.feel('sleepy'); await g.wait(0.4); } });
    helmet.face('wall'); sandurz.face('wall');
  });
});

const code = scene('code', 'One. Two. Three.', 52, [3405, 3475], 'office', async g => {
  g.music('tension');
  const { vespa, doc, nurse, arnold } = surgery(g, true), { helmet, sandurz } = villains(g);
  vespa.feel('sleepy');
  const f = king(g);
  sandurz.hold('notepad');
  g.possess(sandurz, { control: 'none' });
  const S = { kind: 'shield', caption: 'AIR SHIELD CODE', code: '_ _ _ _ _' };
  for (let i = 1; i <= 5; i++) {
    await g.chat('d' + i, { upto: 2, turn: false });
    S.code = [1, 2, 3, 4, 5].map(n => (n < i ? n : '_')).join(' '); g.screen(S);
    g.cam.frame(sandurz, 'medium', { angle: 0.6 });
    await g.play('keypad', { text: `Write down digit ${i} of the combination`, hint: 'Key in the digit the king just gave.', code: String(i), show: false, on: { miss: () => g.toast('Try listening to the king.') } });
    S.code = [1, 2, 3, 4, 5].map(n => (n <= i ? n : '_')).join(' '); sandurz.do('press', { upper: true });
    await g.chat('d' + i, { after: 2, turn: false });
  }
  g.screen(null);
  await g.cut(async () => {
    g.music('none');
    await g.talk('stupid', { turn: false });
    await g.talk('blackout', { upto: 6, turn: false, black: async () => { sandurz.hold('remote'); g.cam.frame(sandurz, 'medium'); sandurz.do('point'); await g.wait(0.5); g.sfx('tvOff'); g.post({ fade: 1 }, 0); f.end(); await g.wait(0.8); } });
  });
  // Fumble for the right button in the dark.
  await g.play('steps', { text: 'Find the right button in the dark', steps: [
    { label: 'Press something', sfx: 'flush', fn: () => g.toast('That was the toilet.') },
    { label: 'Press something else', button: 'b', sfx: 'honk', fn: () => g.toast('That was a goose.') },
    { label: 'The big one', button: 'c', sfx: 'boing', fn: () => g.toast('That was Lord Helmet.') },
    { label: 'POWER', sfx: 'tvOn' },
  ] });
  await g.cut(async () => {
    // Caught practising his short game.
    doc.place('putt'); doc.hold('cane'); doc.pose('work');
    await g.talk('blackout', { after: 6, on: async () => { g.cam.frame(helmet, 'two', { from: sandurz }); g.post({ fade: 0 }, 0); await g.wait(0.6); } });
    await g.talk('dismiss', { each: L => { if (L.id === 'dismiss.2') helmet.face(doc); if (L.id === 'dismiss.3') { doc.pose('idle'); doc.hold(null); doc.face(helmet); } },
      exit: async () => { g.cam.shot('reverse'); g.door('door', 1); for (const a of [doc, nurse, arnold]) { a.pose('idle'); a.go(['door', 'outside'], { speed: 2.6 }).then(() => a.remove()); } await g.wait(2.5); } });
  });
});

const luggage = scene('luggage', 'Same as my suitcase', 52, [3475, 3503], 'office', async g => {
  g.music('villain');
  surgery(g, true);
  const helmet = g.spawn('helmet', 'helmet', g.free(g.at('mid', 0.8, 0.5)), { st: { visor: 1 } }), sandurz = g.spawn('sandurz', 'sandurz', g.free(g.at('mid', -0.8, 0.3)));
  g.prop('door').set('open', 1);
  const skroob = g.hero('skroob', 'door');
  await g.reach(g.free(g.at('mid', 0, -1.5)), 'Find out whether the plan worked', { r: 1.8 });
  await g.cut(async () => {
    g.door('door', 0, 0.3); helmet.face(skroob); sandurz.face(skroob); skroob.face(helmet);
    await g.talk('skroob', { upto: 9 });
  });
  await g.cut(async () => { g.door('door', 1); });
  await g.reach(g.free(g.at('door', 0, 1.2)), 'Lead the way to Spaceball One', { r: 1.5 });
  await g.cut(async () => {
    sandurz.place(g.free(g.at('door', 0.6, 2.6))); helmet.place(g.free(g.at('door', -0.5, 3.6)));
    const D = g.prop('door');
    g.cam.shot({ pos: g.cam.pull(g.pos(g.at('door', 0, 1)), D.rel(2.2, 1.8, 5)), at: D.rel(0, 1.3, 0.5), fov: 45 });
    await g.talk('skroob', { after: 9, cam: 'hold', turn: false,
      each: L => { if (L.id === 'skroob.10') { skroob.go(['door', 'outside'], { speed: 2 }).then(() => skroob.hide()); sandurz.go(['door', 'outside'], { speed: 2.6 }).then(() => sandurz.hide()); } if (L.id === 'skroob.11') helmet.do('groin'); },
      slam: async () => {
        skroob.hide(); sandurz.hide(); await helmet.hurry('door');
        g.sfx('doorSlam'); await D.tween({ open: 0.15 }, 0.15, 'in'); g.shake(0.5); g.hitStop(); helmet.tween({ squash: 0.6 }, 0.1); g.fx('bonk', { at: helmet.head });
      } });
    await g.wait(0.8);
  });
});

export default { id: 'combination', cast: ['helmet', 'sandurz', 'vespa', 'roland', 'schlotkin', 'nurse', 'orderly', 'skroob'], models: [], scenes: [threat, code, luggage] };
