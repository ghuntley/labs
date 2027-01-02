// 12. Under the Stars.
import { scene, dirOf } from '../../core/blocking.js';
import { v3, vadd, lerp } from '../../core/util.js';

function camp(g, coat) {
  const c = g.mark('fire');
  g.prop('fire').show(); g.emitter('embers', [c.x, c.y + 0.5, c.z]);
  const sit = (id, cast, at) => g.spawn(id, cast, at, { pose: 'sit', solid: false, fixed: true });
  const starr = sit('starr', 'starr', 'sit1'), vespa = sit('vespa', coat ? 'vespa:jacket' : 'vespa', 'sit2');
  const barf = g.spawn('barf', 'barf', 'sit3', { pose: 'sleep', solid: false });
  const dot = g.spawn('dot', 'dot', 'sit4', { pose: 'sit', solid: false, st: { sleep: 1 } });
  return { c, starr, vespa, barf, dot };
}
const NIGHT = { stage: { variant: 'night' } };

const stars = scene('stars', 'The bright blue one', 36, [2233, 2290], 'desert', async g => {
  g.music('romance');
  const { c, starr, vespa, barf } = camp(g, false);
  await g.cut(async () => {
    g.insert(c, { d: 3, lift: 0.5, up: 0.6 }); g.sfx('fire'); await g.wait(2);
    g.cam.frame(barf, 'medium'); g.sfx('snore'); g.fx('zzz', { at: barf.head }); await g.wait(1.2);
    vespa.do('bump', { upper: true });
    await g.talk('coat', { each: async L => { if (L.id === 'coat.3') { starr.do('give'); await g.wait(0.4); vespa.wear('jacket'); } } });
    await g.talk('stars');
  });
  g.possess(starr, { control: 'none' });
  const from = v3(c.x, c.y + 1.6, c.z + 1.5);
  await g.play('scan', { text: 'Find Druidia among the stars', label: 'That one', style: 'stars', from, yaw: Math.PI, pitch: 0.45, fov: 40, dist: 400, range: [0.9, 0.3], meter: 'Familiarity', barks: { miss: 'starMiss' },
    spots: [{ yaw: -0.5, pitch: 0.1, look: 'world', color: 0xff6040 }, { yaw: 0.05, pitch: -0.15, look: 'sat' }, { yaw: -0.2, pitch: 0.22, look: 'star' }, { yaw: 0.8, pitch: -0.15, look: 'world', color: 0x60e0c0 }, { yaw: -0.8, pitch: -0.12, look: 'red' },
      { yaw: 0.32, pitch: 0.16, look: 'cluster' }, { yaw: 0.45, pitch: 0.12, look: 'planet', ok: true }] });
  await g.cut(async () => {
    const d = dirOf(Math.PI + 0.45, 0.57); g.prop('druidiaStar', { shape: 'orb', size: [5, 5, 5], color: 0x50a0ff, glow: 6, at: vadd(from, d, 400) });
    for (let i = 0; i < 9; i++) g.prop('cluster' + i, { shape: 'orb', size: [1.6, 1.6, 1.6], color: 0xfff0d0, glow: 6, at: vadd(from, dirOf(Math.PI + 0.32 + g.rand.range(-0.03, 0.03), 0.61 + g.rand.range(-0.025, 0.025)), 400) });
    starr.do('point');
    await g.talk('starFound', { cover: (a, L) => { if (L.id !== 'starFound.2') return false; g.cam.shot({ pos: from, at: vadd(from, d, 100), fov: 30 }); return true; } });
  });
}, NIGHT);

const past = scene('past', 'The medallion', 36, [2290, 2350], 'desert', async g => {
  g.music('romance');
  const { c, starr, vespa, barf, dot } = camp(g, true);
  // Keep the fire going first.
  g.possess(starr, { control: 'none' });
  g.cam.shot({ pos: [c.x + 2.6, c.y + 1.25, c.z - 0.9], at: [c.x + 0.1, c.y + 0.8, c.z + 1.3], fov: 40, subject: starr }); g.cam.s.with = vespa;
  await g.play('rhythm', { text: 'Feed the campfire', hint: 'Toss on kindling in time.', bpm: 80, pattern: 'x.x.xx.x', names: ['Toss'], sfx: ['fire'], onBeat: (g, s, i, r) => { if (r !== 'miss') { starr.do('toss', { upper: true }); g.fx('sparks', { at: v3(c.x, c.y + 0.4, c.z), scale: 0.8 }); } } });
  await g.chat('past', { medallion: async () => { starr.hold('medallion'); starr.do('give'); const m = g.item('medallion', starr.rel(0.1, 1.0, 0.45), { scale: 1.5, yaw: Math.PI }); g.insert(m, { yaw: Math.PI, d: 0.5 }); g.fx('glitter', { at: m, scale: 0.3 }); g.sfx('chime', { vol: 0.4 }); await g.wait(1.8); m.remove(); } });
  starr.hold(null);
  // A chance to stretch your legs.
  g.take(starr, { walk: true, at: g.off(c, 1.5, 3.2, 0) });
  g.merch('m', g.off(c, 9, 8), 'Spaceballs: the campfire marshmallows');
  await g.errands({
    barf: { at: barf, label: 'Check on Barf', r: 2.5, fn: async () => { g.sfx('snore'); g.fx('zzz', { at: barf.head }); barf.set('wag', 1); g.toast('Barf is dreaming about biscuits.'); await g.wait(1); } },
    dot: { at: dot, label: 'Check on Dot', r: 2.5, fn: async () => { g.sfx('beep'); g.toast('Chaperone systems: armed.'); await starr.do('shrug'); } },
  }, { text: 'Make sure the others are asleep', need: 1 });
  await g.cut(async () => { await starr.go(g.off(c, 0.55, 2.2)); starr.place('sit1'); starr.pose('sit'); starr.fixed = true; starr.solid = false; await g.talk('why'); });
}, NIGHT);

const closer = scene('closer', 'The chaperone alarm', 36, [2350, 2446], 'desert', async g => {
  g.music('romance');
  const { c, starr, vespa, barf, dot } = camp(g, true);
  const lean = k => { starr.x = c.x + lerp(0.55, 0.3, k); vespa.x = c.x - lerp(0.55, 0.3, k); starr.yaw = Math.PI + k * 1.1; vespa.yaw = Math.PI - k * 1.1; };
  await g.chat('closer', { upto: 8, turn: false, each: (L, i) => lean(i / 16) });
  g.possess(starr, { control: 'none' });
  g.perform(starr, { with: vespa, yaw: Math.PI + 0.15, span: 1.25, below: 0.75, lift: 0.25, push: 0.15, dur: 6, dof: 0.5 });
  await g.play('focus', { text: 'Lean in. Slowly.', label: 'Romance', color: '#ff7ab0', dur: 5, drift: 0.6, r: 0.4, button: 'Lean in', onK: (g, s, k) => lean(0.5 + k * 0.4) });
  let siren;
  await g.cut(async () => {
    await g.talk('closer', { after: 8, turn: false, each: (L, i) => lean(0.9 + (i - 8) * 0.02),
      alarm: async () => {
        g.cam.shot({ pos: [c.x, c.y + 1.3, c.z + 0.2], at: [c.x, c.y + 1.15, c.z + 2.2], fov: 32, dof: 0.6 }); await g.wait(1.2);
        g.music('none'); g.sfx('siren'); g.sfx('klaxon'); dot.set({ sleep: 0, alarm: 1 }); siren = g.emitter('siren', dot, { off: [0, 1.9, 0] });
        g.cam.frame(dot, 'medium', { angle: 0.3 }); g.shake(0.5); await g.wait(0.8);
        lean(0); barf.pose('panic'); barf.do('jump'); dot.pose('idle'); dot.run(g.off(c, -1.9, 1.3), { face: vespa });
      } });
    await g.talk('alarm', { upto: 10, each: L => {
      if (L.id === 'alarm.2') { siren.stop(); dot.set('alarm', 0); dot.place(g.off(c, -1.9, 1.3)); for (const a of [starr, vespa]) { a.fixed = false; a.pose('idle'); a.place(g.off(c, a.x - c.x, a === starr ? 1.9 : 1.6)); a.face(dot, true); } dot.face(starr, true); barf.pose('idle'); barf.place(g.off(c, 2.0, 1.2)); barf.face(starr, true); }
      if (L.id === 'alarm.8') { vespa.go(g.off(c, -5, 4)); dot.go(g.off(c, -4.2, 4.4)); g.pair(starr, barf, true); }
    } });
    g.cam.shot({ pos: [c.x + 6, c.y + 3, c.z - 8], at: [c.x, c.y + 1, c.z], fov: 50 });
    g.fx('shockwave', { at: v3(c.x, c.y + 1, c.z), scale: 2, color: 0xffc040 }); await g.tween(1.2, u => { g.grade.white = u * 0.9; });
    g.setLook('desertHarsh'); g.ambience('desert'); await g.tween(1, u => { g.grade.white = 0.9 * (1 - u); });
    g.cam.shot({ pos: [c.x + 4, c.y + 1.8, c.z - 4.5], at: [c.x + 0.5, c.y + 1, c.z + 1.2], fov: 45 });
    await g.say('alarm.11', { nocam: true }); await g.wait(0.5);
  });
}, NIGHT);

export default { id: 'campfire', cast: ['starr', 'barf', 'vespa', 'vespa:jacket', 'dot'], models: [], optional: ['starMiss'], scenes: [stars, past, closer] };
