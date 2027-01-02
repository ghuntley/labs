// 4. Beam Me Down, Snotty.
import { scene, planet } from '../../core/blocking.js';

const office = scene('office', 'No shortage of air', 9, [826, 929], 'space', async g => {
  g.music('villain');
  const w = planet(g, 'spaceballWorld', [0, -900, 900]);
  await g.cut(() => g.shipShot(w, { a: 0, a2: 0.1, d: 0.75, d2: 0.6, h: 0.5, dur: 3 }));
  await g.stage('office');
  const skroob = g.spawn('skroob', 'skroob', 'chair', { pose: 'phone', held: 'phone' });
  await g.cut(async () => {
    await g.push('est', 2.5);
    await g.talk('phone', { hangup: async () => { skroob.pose('idle'); skroob.hold(null); g.sfx('thump', { vol: 0.5 }); await g.wait(0.5); } });
  });
  g.take(skroob);
  g.merch('m', g.free(g.at('mid', 5, -2.5)), 'Spaceballs: the air freshener');
  const drawer = g.prop('drawer');
  await g.use(g.free(g.at('chair', 0.9, 0)), 'Open the secret drawer', { text: 'Sneak some of the good air', act: 'reach' });
  await g.cut(async () => {
    g.sfx('creak', { vol: 0.5 }); g.push('drawer', 1.5, 0.12); await drawer.tween({ open: 1 }, 0.5); await g.wait(0.5);
    skroob.hold('aircan'); g.sfx('can'); g.fx('puff', { at: skroob.eye, scale: 0.3 }); skroob.do('drink');
    await g.talk('air');
    g.sfx('intercom'); g.emote(skroob, 'panic'); g.cam.frame(skroob, 'close'); skroob.do('startle'); await g.wait(0.8);
  });
  // Stash the private reserve before answering.
  skroob.hold(null); g.take(skroob);
  const cans = [[3, -1], [-3, 3.5], [1.5, 4], [-2, -0.5], [4.5, 1.5]].map(([x, z]) => ({ at: g.free(g.at('mid', x, z)), look: 'canister' }));
  await g.play('stash', { text: 'Hide the contraband air before you answer the call', hint: 'Grab the cans and stash them behind the desk.', style: 'contraband', items: cans, to: g.free(g.at('chair', -1.6, -0.5)), time: 30, carry: 2 });
  await g.cut(async () => {
    skroob.place(g.free(g.at('chair', 0.9, 0))); skroob.hold('aircan');
    await g.talk('summon', {
      screen: async () => { g.sfx('intercom'); g.feed('main', 'comms', { zircon: 'host' }).close('zircon', 1.8); g.cam.shot('feed'); await g.wait(0.7); },
      hide: async () => { g.cam.frame(skroob, 'medium'); skroob.do('startle'); g.toss(null, skroob, g.by(skroob, 0.5, -2), { shape: 'cyl', size: [0.08, 0.2, 0.08], color: 0x40a060 }); drawer.tween({ open: 0 }, 0.2); g.sfx('doorSlam', { vol: 0.4 }); await g.wait(0.6); skroob.face('wall'); },
      pod: async () => { g.cam.shot('pod'); await skroob.hurry(['pod', 'podIn'], { speed: 3 }); skroob.face(g.mark('podIn').yaw); g.prop('pod').set('on', 1); },
    });
  });
  g.cam.shot('pod');
  const e = g.emitter('electric', skroob, { off: [0, 1, 0] });
  await g.play('focus', { text: 'Hold still for the transporter', style: 'beam', pose: null, hint: 'Hold still and keep the spark in the ring.', label: 'Transporter lock', color: '#60c0ff', dur: 4, button: 'Hold still', onK: (g, s, k) => { skroob.effect('dissolve', k * 0.8); e.k = 0.3 + k; } });
  e.stop();
  await g.cut(async () => { await g.beam(skroob, false); await g.wait(0.4); });
});

const controlRoom = g => {
  const crew = g.crowd('trooper:crew', 'crew', { pose: 'sit', id: 'crew' });
  const zircon = g.spawn('zircon', 'zircon', 'zircon'), snotty = g.spawn('snotty', 'snotty', 'snotty');
  return { crew, zircon, snotty };
};

const backwards = scene('backwards', 'Facing the wrong way', 10, [929, 984], 'control', async g => {
  g.music('circus');
  const { crew, zircon, snotty } = controlRoom(g);
  const skroob = g.spawn('skroob', 'skroob', 'podIn', { visible: false, st: { backwards: 1 } });
  await g.cut(async () => {
    await g.push('est', 2);
    g.cam.shot('pod'); g.prop('pod').set('on', 1); await g.beam(skroob, true); g.prop('pod').set('on', 0);
    await skroob.go('pod');
    zircon.place(g.free(g.at('pod', 1.5, -2.5))); zircon.face(skroob, true); snotty.face(skroob, true);
    await g.talk('backwards', { upto: 4, each: L => { if (L.id === 'backwards.1') { g.cam.frame(skroob, 'medium', { angle: 0.9 }); g.sfx('gasp'); } }, cams: { 1: 'hold' } });
  });
  // Walk him in a circle to inspect the damage.
  g.possess(skroob, { walk: true });
  await g.reach(g.free(g.at('pod', 0, -4)), 'Stagger off the pad', { r: 1.5 });
  await g.cut(async () => {
    await g.meet(zircon, skroob, 2, { speed: 3 });
    // Snotty comes up beside Zircon, clear of her
    const q = Math.atan2(zircon.x - skroob.x, zircon.z - skroob.z) + 0.8; await snotty.go(g.free([skroob.x + Math.sin(q) * 2.1, skroob.z + Math.cos(q) * 2.1]), { speed: 3.5, face: skroob });
    await g.talk('backwards', { after: 4, upto: 6, turn: false,
      look: async () => { g.cam.frame(skroob, 'full'); skroob.look(skroob.rel(0, 0.5, -0.6)); skroob.do('doubletake'); await g.wait(1); skroob.look(null); g.react(crew, 'laugh', { face: skroob }); g.sfx('laugh'); } });
  });
  snotty.face(skroob, true); g.cam.frame(snotty, 'medium', { from: skroob, angle: 0.5 }); snotty.pose('work');
  await g.play('steps', { text: 'Help Snotty reverse the beam', limit: 4, steps: [1, 2, 3].map(i => ({ label: ['First lock', 'Second lock', 'Third lock'][i - 1], button: 'abc'[i - 1], sfx: 'lever', fn: () => { snotty.do('pullLever'); g.fx('sparks', { at: skroob, scale: 0.5 }); } })).concat([{ label: 'And away!', button: 'a', sfx: 'powerUp' }]) });
  await g.cut(async () => {
    snotty.pose('idle'); await g.say('backwards.7', { to: skroob }); g.cam.frame(skroob, 'full'); await g.beam(skroob, false);
    await g.stage('office');
    const s2 = g.spawn('skroob', 'skroob', 'podIn', { visible: false });
    g.cam.shot('pod'); g.prop('pod').set('on', 1); await g.beam(s2, true); g.prop('pod').set('on', 0);
    g.feed('main', 'comms', { zircon: 'host' }).close('zircon', 1.8);
    await g.talk('fixed');
    g.cam.shot('door'); g.door('door', 1); await s2.hurry(['door', 'outside'], { speed: 4.5 });
  });
});

const arrive = scene('arrive', 'Central Control', 12, [984, 1019], 'control', async g => {
  g.music('villain');
  const { crew, zircon } = controlRoom(g);
  const skroob = g.hero('skroob', 'door');
  const t1 = g.spawn('charlene', 'twin', 'twin1'), t2 = g.spawn('marlene', 'twin', 'twin2');
  g.prop('door').set('open', 1);
  await g.chat('arrive', { upto: 2, each: L => { if (L.who === 'crowd') { g.cam.shot('est'); g.react(crew, 'saluteOnce', { pose: 'attention', face: skroob }); } } });
  await g.reach(g.free(g.at('twin1', 0, 1.8)), 'Greet your adoring staff', { r: 2 });
  await g.cut(async () => {
    skroob.face(t1); t1.face(skroob); t2.face(skroob); t1.do('wave'); t2.do('wave');
    await g.talk('arrive', { from: 3, upto: 7 });
    g.walkOff(t1, ['door', 'outside']); g.walkOff(t2, ['door', 'outside']);
    await g.meet(skroob, zircon, 1.8, { speed: 3 });
    await g.talk('arrive', { from: 8, each: L => { if (L.id === 'arrive.8') { zircon.do('point'); g.screen({ kind: 'radar', mode: 'chase' }); g.cam.shot('screen'); } }, cams: { 8: 'hold' } });
    g.screen(null);
  });
});

export default { id: 'beam', cast: ['skroob', 'zircon', 'snotty', 'twin', 'trooper:crew'], models: ['spaceballWorld'], scenes: [office, backwards, arrive] };
