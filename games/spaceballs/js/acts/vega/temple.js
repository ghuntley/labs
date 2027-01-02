// 14. Merchandising.
import { scene, holdWalk } from '../../core/blocking.js';
import { party, tag, gather, statue, dinks, lead } from './common.js';

const tunnel = scene('tunnel', 'Follow the Dinks', 40, [2626, 2680], 'desert', async g => {
  g.music('mystery');
  const hatch = g.props.get('hatch');
  await g.cut(async () => {
    const P = party(g, g.at('temple', 0, 3.5, Math.PI)), D = dinks(g, g.at('temple', 0, 1.5, Math.PI), 5);
    g.establish(g.by('hatchDoor', -5, 11, 0, 3), g.by('hatchDoor', -3.5, 9, 0, 2.4), g.by('hatchDoor', 0, 2.5, 0, 1), 4);
    hatch?.set('found', 1); g.sfx('creak'); g.fx('sand', { at: hatch, scale: 2 }); await hatch?.tween({ open: 1 }, 1.2);
    D.forEach((d, i) => d.go(['hatchDoor', g.at('hatchIn', (i % 3 - 1) * 0.4, 0)], { direct: true, speed: 3.2 - i * 0.2 }).then(() => d.hide())); for (const a of Object.values(P)) a.go('temple', { near: 1 });
    await g.wait(2.5);
  });
  await g.stage('temple');
  statue(g);
  const P = party(g, 'stairs');
  // down the first flight, out of the glare of the doorway
  ['starr', 'barf', 'vespa', 'dot'].forEach((k, i) => P[k].place(g.by('top', [-1.3, 0.2, 1.5, -0.6][i], [4.4, 4.6, 4.8, 3.4][i])));
  const D = dinks(g, g.at('stairs', 0, 1), 5); D.forEach(d => d.face(P.starr, true));
  await g.chat('tunnel', { upto: 3, each: L => { if (L.id === 'tunnel.1') g.react(D, 'wave'); } });
  g.take(P.starr); tag(g, [P.barf, P.vespa, P.dot]); D.forEach((d, i) => d.go(g.at('hall', (i - 2) * 1.2, 3)));
  await g.reach('hall', 'Follow the Dinks into the temple', { r: 3 });
  await g.cut(async () => {
    // the four of them small in the great hall, seen from behind as they take it in
    ['starr', 'barf', 'vespa', 'dot'].forEach((k, i) => { P[k].follow(null); P[k].place(g.at('hall', [-0.5, 1.0, -1.7, 2.2][i], [0, -0.5, -0.3, -1.1][i])); });
    g.cam.shot({ pos: [-0.8, 1.5, -15.5], at: [0, 3.2, 10], fov: 50, to: { pos: [-0.5, 1.7, -14] }, dur: 5 });
    await g.talk('tunnel', { from: 4, cams: { 4: 'hold' }, house: 0 });
  });
  tag(g, [P.barf, P.vespa, P.dot]);
  D.forEach((d, i) => d.run(g.at('mid', i % 2 ? 8 : -8, 4)));
  await g.reach('mid', 'Approach the great statue', { r: 3 });
});

const wake = scene('wake', 'Yogurt?', 41, [2680, 2768], 'temple', async g => {
  g.music('mystery');
  const idol = statue(g), P = party(g, 'hero'); gather(g, P, true);
  const all = Object.values(P);
  const yogurt = g.spawn('yogurt', 'yogurt', g.at('statue', 0, 0.5), { visible: false });
  let steam = [], fire = [];
  gather(g, P, true); [[0.5, -0.5], [-0.9, -0.9], [1.8, -1.1], [-2.2, -1.5]].forEach(([x, z], i) => all[i].place([x, 0, z, 0]));
  await g.cut(async () => {
    await g.talk('wake', { upto: 7, house: 0,
      steam: async () => { g.cam.shot('statue'); g.rumble(2, 0.4); g.sfx('steam'); steam = ['earL', 'earR'].map(k => g.emitter('steam', idol.mark(k), { scale: 2 })); await g.wait(1.8); },
      each: L => { if (L.id === 'wake.2') P.dot.face(2.2, true); if (L.id === 'wake.3') P.dot.run('hall'); if (L.id === 'wake.4') { P.dot.stop(); P.dot.run('p4'); } },
    });
    g.cam.shot('face'); idol.tween({ eyes: 1 }, 0.5); g.sfx('flamer'); g.shake(0.6); fire = ['eyeL', 'eyeR'].map(k => g.emitter('embers', idol.mark(k), { scale: 1 })); g.react(all, 'recoil'); await g.wait(1.5);
  });
  // The statue puts on a show.
  g.music('action'); g.take(P.starr);
  all.slice(1).forEach((a, i) => { a.stop(); a.place([[-4.5, -6], [4.5, -6], [-3.5, -8]][i]); a.face(idol, true); a.pose('cower'); });
  const eye = g.prop('eyes', { shape: 'none', at: idol.mark('eyeL') });
  g.faceThreat(P.starr, eye, { high: 5, toward: 0.3, dist: 5.6, up: 3.2, fov: 58 });
  await g.play('dodge', { keepCam: true, text: 'Dodge the statue’s fire!', hint: 'Keep out of the marked spots. Dive to escape.', from: eye, n: 6, fx: 'explode', sfx: 'flamer', color: 0xff7020, patterns: ['one', 'line', 'one', 'rain', 'lead', 'cross'], soft: true });
  await g.cut(async () => {
    all.forEach(a => a.pose('idle')); gather(g, P, true);
    // close enough to the little sage for one picture to hold them
    [[0.5, 5.3], [-0.9, 4.9], [1.8, 4.8], [-2.2, 4.5]].forEach(([x, z], i) => { all[i].place([x, 0, z, 0]); all[i].face('sage', true); });
    await g.talk('wake', { from: 8 });
    g.music('none');
    await g.talk('voice', { host: yogurt, away: () => g.cam.shot('statue'), emerge: async () => {
      [...steam, ...fire].forEach(e => e.stop()); idol.tween({ eyes: 0 });
      g.cam.shot({ pos: [3.6, 1.0, 5.5], at: [0, 1, 9.5], fov: 45 }); g.sfx('gears'); g.rumble(1.5, 0.3);
      await idol.tween({ door: 1 }, 1.5); g.fx('steam', { at: idol.mark('door'), scale: 0.7 });
      yogurt.show(); await yogurt.go('sage', { speed: 1.4 }); g.music('temple');
    } });
  });
  g.possess(P.starr, { control: 'none' });
  await g.act('Bow to the great Yogurt', () => g.react(all, 'bow', { wait: 1 }));
  await g.chat('fame', { host: yogurt, each: L => { if (L.id === 'fame.7') { yogurt.hold('ring'); yogurt.tween({ glow: 1 }); g.fx('glitter', { at: yogurt.chest }); g.sfx('magic'); } } });
  yogurt.tween({ glow: 0 }); yogurt.hold(null);
  await g.chat('secret', { host: yogurt, reveal: async () => { g.cam.shot('gate'); g.sfx('gears'); g.rumble(2, 0.3); await g.prop('gate').tween({ open: 1 }, 2); g.music('shop'); g.fx('confetti', { at: [9, 2, 1], scale: 2 }); await g.wait(0.8); } });
});

const shop = scene('shop', 'Where the real money is made', 41, [2768, 2819], 'shop', async g => {
  g.music('shop');
  const yogurt = g.spawn('yogurt', 'yogurt', g.at('entry', 0, 1.5)), P = party(g, 'entry'), all = Object.values(P);
  const D = dinks(g, g.at('mid', 2.5, -3), 4);
  g.pair(yogurt, P.starr, true);
  await g.chat('tour', { upto: 1, host: yogurt });
  g.possess(P.starr, { control: 'none' });
  // Walk this way.
  lead(g, P.starr, { ahead: 4, side: 1, up: 1.5, look: 1, fov: 44, blend: 0.5 });
  P.starr.pose('limp');
  await g.play(holdWalk, { text: 'Walk this way', label: 'Shuffle', to: 'mid', speed: 1.1, goalLabel: 'Shuffle', escort: [[yogurt, 0, 1.6], [P.barf, 1, -1.2], [P.vespa, -1, -1.4], [P.dot, 0, -2.4]] });
  P.starr.pose('idle');
  yogurt.face(P.starr, true); await g.chat('tour', { after: 1, host: yogurt });
  g.take(P.starr, { walk: true });
  g.merch('m', [-6, 0, -7], 'Spaceballs: the toilet paper');
  const pitch = k => async () => {
    await g.cut(async () => { yogurt.place(g.free(g.at(k, 0.7, 0))); P.starr.place(g.free(g.at(k, -0.6, -1.0))); g.pair(yogurt, P.starr, true); yogurt.do('present'); await g.talk(k, { host: yogurt, kind: 'medium', house: g.mark(k).yaw + Math.PI }); });
  };
  await g.errands({ shirt: { at: 'shirt', label: 'The undershirt', fn: pitch('shirt') }, book: { at: 'book', label: 'The coloring pages', fn: pitch('book') }, lunch: { at: 'lunch', label: 'The lunch pail', fn: pitch('lunch') }, cereal: { at: 'cereal', label: 'The breakfast flakes', fn: pitch('cereal') } }, { text: 'Browse the merchandise' });
  await g.use('flamer', 'The flamethrower', { text: 'See Yogurt’s personal favorite' });
  await g.cut(async () => {
    yogurt.place([2.6, 0, -1.5, 0]); P.starr.place([1.3, 0, -2.3]); P.starr.face(yogurt, true); yogurt.face(P.starr, true);
    all.slice(1).forEach((a, i) => { a.place([1.6 + i * 0.9 - (i % 2) * 1.6, 0, -3.5 - i * 0.5]); a.face(yogurt, true); });
    D.forEach((d, i) => { d.place([3.6 - (i % 2) * 0.8, 0, 2.6 + (i >> 1) * 0.9]); d.face(yogurt, true); });
    yogurt.hold('flamer');
    await g.talk('flamer', { turn: false, each: L => { if (L.id === 'flamer.2') g.group(D, { yaw: Math.PI - 0.5, up: 0.3 }); if (L.id === 'flamer.3') yogurt.face(P.starr, true); }, flame: async () => {
      yogurt.face(0, true); g.cam.shot({ pos: [-1.6, 1.4, 0.4], at: [2.6, 1.2, 0.5], fov: 55, subject: yogurt }); yogurt.pose('aim');
      const m = yogurt.rel(0.1, 0.6, 0.6), e = g.emitter('flamer', m, { to: yogurt.rel(0.1, 2.2, 4.5) }); g.sfx('flamer'); g.shake(0.3); g.react(D, 'jump');
      await g.wait(1.8); e.stop(); yogurt.pose('idle');
    } });
    yogurt.hold(null);
  });
  await g.use('doll', 'The action figure', { text: 'Behold the collector’s piece' });
  await g.cut(async () => {
    yogurt.place(g.at('doll', 0, -1, Math.PI)); P.starr.place(g.at('doll', 1.1, -1.9)); g.pair(yogurt, P.starr, true);
    all.slice(1).forEach((a, i) => { a.place(g.at('doll', [2.2, 1.2, 2.6][i], [-2.4, -3.1, -3.6][i])); a.face(yogurt, true); });
    yogurt.hold('doll');
    await g.talk('doll', { house: -2.2, pull: async () => { g.cam.frame(yogurt, 'close'); yogurt.do('pullLever'); g.sfx('zip'); await g.wait(0.7); } });
    yogurt.do('laugh'); await g.wait(1);
  });
});

export default { id: 'temple', cast: ['starr', 'barf', 'vespa', 'dot', 'yogurt', 'dink', 'dink:chief'], models: ['statue'], scenes: [tunnel, wake, shop] };
