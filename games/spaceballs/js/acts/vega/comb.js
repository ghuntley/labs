// 15. Comb the Desert.
import { scene, planet, holdWalk } from '../../core/blocking.js';
import { cruiser, riders } from './common.js';
import { v3 } from '../../core/util.js';

const bedroom = scene('bedroom', 'Affairs of state', 42, [2819, 2852], 'space', async g => {
  g.music('circus');
  const w = planet(g, 'spaceballWorld', [0, -900, 900]);
  await g.cut(() => g.shipShot(w, { a: 0.4, a2: 0.5, d: 0.7, d2: 0.6, h: 0.5, dur: 2.5 }));
  await g.stage('bedroom');
  const skroob = g.spawn('skroob', 'skroob:robe', 'bed', { pose: 'sit', fixed: true, solid: false });
  const t = [g.spawn('charlene', 'twin', 'bed2', { pose: 'sit', fixed: true, solid: false }), g.spawn('marlene', 'twin', 'bed3', { pose: 'sit', fixed: true, solid: false })];
  // A pillow fight, nothing racier.
  g.possess(skroob, { control: 'none' }); g.cam.shot('bed');
  await g.play('rhythm', { text: 'Win the presidential pillow fight', bpm: 110, pattern: 'a.b.a.b.ab.a', names: ['Swat left', 'Swat right'], sfx: ['thump', 'thump'],
    onBeat: (g, s, i, r) => { const o = t[i % 2]; if (r === 'miss') { o.do('slap', { upper: true }); skroob.do('hit', { upper: true }); } else { skroob.do('slap', { upper: true }); o.do('laugh', { upper: true }); } g.fx('feathers', { at: skroob.chest, scale: 0.7 }); } });
  await g.chat('bedroom', { turn: false,
    screen: async () => { g.music('none'); g.sfx('intercom'); g.feed('main', 'comms', { zircon: 'host' }).close('zircon', 1.8); g.cam.shot('feed'); await g.wait(0.6); },
    scramble: async () => { g.cam.shot('bed'); g.react([skroob, ...t], 'startle'); g.fx('feathers', { at: skroob.chest }); g.fx('papers', { at: skroob.chest }); await g.wait(0.5); t.forEach(a => a.hide()); skroob.hold('book'); g.sfx('paper'); await g.wait(0.5); },
  });
});

const combing = scene('combing', 'Comb the desert', 43, [2852, 2883], 'desert', async g => {
  g.music('circus');
  const R = cruiser(g, g.at('field', 0, -22)), { c, helmet } = R, { cover } = riders(g, R);
  helmet.set('visor', 1);
  const squads = [1, 2, 3, 4].map(i => {
    const m = 'row' + i, comb = g.prop('comb' + i, { model: 'comb', at: m });
    const men = ['gripL', 'gripR'].map((k, j) => { const a = g.spawn(i === 1 && !j ? 'trooper' : i === 2 && !j ? 'trooper3' : `t${i}${j}`, 'trooper:desert', m, { pose: 'push', extra: j > 0, solid: false }); const p = comb.def.marks[k]; a.ride(comb, p[0], 0, p[2] - 0.4); return a; });
    return { comb, men };
  });
  const small = [['trooper2', 'trooper2'], ['mini', 'trooper:desert']].map(([id, cast], i) => g.spawn(id, cast, g.at('field', -3 + i * 1.2, -14, Math.PI), { pose: 'comb', held: 'minicomb', solid: false }));
  await g.cut(async () => {
    squads.forEach(s => { s.men.forEach(a => { a.speed = 0.5; }); s.comb.move({ to: s.comb.rel(0, 0, 6) }, 12, 'linear'); });
    g.cam.shot({ pos: g.by('row2', 8, 16, 0, 5), at: g.by('row2', -2, 2, 0, 1.5), fov: 48, to: { pos: g.by('row2', 5, 13, 0, 4) }, dur: 4 }); await g.wait(3);
    await g.talk('combing', { turn: false, cover });
  });
  // The player pushes one of the giant combs.
  const S = squads[0], me = S.men[0];
  me.ride(null); me.place(g.pos(me), S.comb.yaw); g.possess(me, { control: 'none' });
  const off = S.comb.def.marks.gripL; S.comb.ride(me, -off[0], 0, -(off[2] - 0.4));
  const dust = g.emitter('sandBlow', S.comb, { scale: 1.5 }); dust.k = 0;
  const far = g.aspect < 1 ? 1.6 : 1; g.cam.drive(cam => { cam.at = v3(S.comb.x, S.comb.y + 1.2, S.comb.z); const p = S.comb.rel(5 * far, 2.3 * far, 6 * far); p.y = Math.max(p.y, g.world.ground(p.x, p.z) + 1); cam.pos = p; cam.fov = 42; }, 0.5);
  const nag = g.nag('combBarks', 4, 0.5);
  await g.play(holdWalk, { text: 'Comb the desert. Long, even strokes.', label: 'Comb', to: me.rel(0, 0, 16), speed: 2.2, goalLabel: 'Desert combed', nag: 2, barks: { idle: 'combBarks' }, onToggle: (g, s, on) => { dust.k = on ? 1 : 0; S.men[1].speed = on ? 2 : 0; if (on) g.sfx('sandstep'); } });
  nag(); dust.stop(); S.men[1].speed = 0;
  await g.cut(() => g.merchChance('Spaceballs: the pocket comb', 'Pocket what you found', me));
  await g.cut(async () => {
    // the cruiser draws up between the two squads
    c.place(g.at('field', 0, -16)); for (const a of [helmet, R.sandurz, R.driver]) a.syncRide();
    const S2 = squads[1];
    S.comb.ride(null); S.comb.place(g.by(c, 7, 11, Math.PI + 0.55)); S.men[1].syncRide(); me.place(g.by(S.comb, -off[0], 0));
    S2.comb.place(g.by(c, -7, 12, Math.PI - 0.5)); S2.men.forEach(a => a.syncRide());
    // whoever answers holds the end nearer the cruiser
    for (const q of [S, S2]) { const [l, r] = ['gripL', 'gripR'].map(k => q.comb.def.marks[k][0]); const near = q.comb.mark('gripL'), far = q.comb.mark('gripR'); q.out = Math.hypot(near.x - c.x, near.z - c.z) < Math.hypot(far.x - c.x, far.z - c.z) ? l : r; q.men[1].ride(q.comb, -q.out, 0, -0.52); }
    small.forEach((a, i) => { a.place(g.by(c, 2.2 + i * 1.0, 5.2 + i * 0.4)); a.face(helmet, true); });
    const answer = (a, L, pre) => {
      if (cover(a, L, pre)) return true;
      if (a === small[0]) { g.cam.frame(a, 'mcu', { from: helmet, angle: 0.5, side: 1 }); return true; }
      // step out from behind the comb to answer, with its teeth still in the picture
      const sq = a === me ? S : S2, out = Math.sign(sq.out);
      // step round in front of the comb, so its teeth fill the background
      a.ride(null); a.place(g.by(sq.comb, -out * 2.2, 1.6));
      a.pose('idle'); a.face(sq.comb.yaw - out * 0.2, true); a.look(a.rel(0, 1.6, 6));
      g.cam.frame(a, 'cowboy', { yaw: sq.comb.yaw + out * 0.35, size: 1.15, x: out * 0.35 }); return true;
    };
    await g.talk('report', { turn: false, cover: answer, host: helmet, tiny: async () => { g.group(small, { yaw: small[0].yaw + 0.3, up: -0.3, span: 1.8 }); small.forEach(a => a.pose('kneel')); await g.wait(1.2); } });
  });
});

export default { id: 'comb', cast: ['skroob:robe', 'twin', 'zircon', 'helmet:desert', 'sandurz:desert', 'trooper:desert', 'trooper2'], models: ['spaceballWorld', 'cruiser', 'comb'], scenes: [bedroom, combing] };
