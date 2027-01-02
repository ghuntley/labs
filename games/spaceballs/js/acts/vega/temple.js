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
  ['starr', 'barf', 'vespa', 'dot'].forEach((k, i) => P[k].place(g.by('top', [-0.5, 0.7, -1.5, 1.6][i], [0.3, 0.1, 1.6, 1.5][i])));
  const D = dinks(g, 'stairs', 5);
  await g.chat('tunnel', { upto: 3, each: L => { if (L.id === 'tunnel.1') g.react(D, 'wave'); } });
  g.take(P.starr); tag(g, [P.barf, P.vespa, P.dot]); D.forEach((d, i) => d.go(g.at('hall', (i - 2) * 1.2, 3)));
  await g.reach('hall', 'Follow the Dinks into the temple', { r: 3 });
  await g.cut(async () => {
    // the four of them small in the great hall, seen from behind as they take it in
    ['starr', 'barf', 'vespa', 'dot'].forEach((k, i) => { P[k].follow(null); P[k].place(g.at('hall', [-0.6, 1.0, -2.0, 2.4][i], [0, -0.6, -0.4, -1.4][i])); });
    g.cam.shot({ pos: [-0.8, 1.5, -15.5], at: [0, 3.2, 10], fov: 50, to: { pos: [-0.5, 1.7, -14] }, dur: 5 });
    await g.talk('tunnel', { from: 4, cams: { 4: 'hold' } });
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
  gather(g, P, true); ['hero', 'p2', 'p3', 'p4'].forEach((m, i) => all[i].place(g.at(m, 0, -5)));
  await g.cut(async () => {
    await g.talk('wake', { upto: 7,
      steam: async () => { g.cam.shot('statue'); g.rumble(2, 0.4); g.sfx('steam'); steam = ['earL', 'earR'].map(k => g.emitter('steam', idol.mark(k), { scale: 2 })); await g.wait(1.8); },
      each: L => { if (L.id === 'wake.2') P.dot.run('hall'); if (L.id === 'wake.4') { P.dot.stop(); P.dot.run('p4'); } },
    });
    g.cam.shot('face'); idol.tween({ eyes: 1 }, 0.5); g.sfx('flamer'); g.shake(0.6); fire = ['eyeL', 'eyeR'].map(k => g.emitter('embers', idol.mark(k), { scale: 1 })); g.react(all, 'recoil'); await g.wait(1.5);
  });
  // The statue puts on a show.
  g.music('action'); g.take(P.starr);
  all.slice(1).forEach((a, i) => { a.stop(); a.place([[-4.5, -6], [4.5, -6], [-3.5, -8]][i]); a.face(idol, true); a.pose('cower'); });
  const eye = g.prop('eyes', { shape: 'none', at: idol.mark('eyeL') });
  await g.play('dodge', { text: 'Dodge the statue’s fire!', hint: 'Keep out of the marked spots. Dive to escape.', from: eye, n: 6, fx: 'explode', sfx: 'flamer', color: 0xff7020, patterns: ['one', 'line', 'one', 'rain', 'lead', 'cross'], soft: true });
  await g.cut(async () => {
    all.forEach(a => a.pose('idle')); gather(g, P, true);
    await g.talk('wake', { from: 8 });
    g.music('none');
    await g.talk('voice', { away: () => g.cam.shot('statue'), emerge: async () => {
      [...steam, ...fire].forEach(e => e.stop()); idol.tween({ eyes: 0 });
      g.cam.shot({ pos: [3.6, 1.0, 5.5], at: [0, 1, 9.5], fov: 45 }); g.sfx('gears'); g.rumble(1.5, 0.3);
      await idol.tween({ door: 1 }, 1.5); g.fx('steam', { at: idol.mark('door'), scale: 0.7 });
      yogurt.show(); await yogurt.go('sage', { speed: 1.4 }); g.music('temple');
    } });
  });
  g.possess(P.starr, { control: 'none' });
  await g.act('Bow to the great Yogurt', () => g.react(all, 'bow', { wait: 1 }));
  await g.chat('fame', { each: L => { if (L.id === 'fame.7') { yogurt.hold('ring'); yogurt.tween({ glow: 1 }); g.fx('glitter', { at: yogurt.chest }); g.sfx('magic'); } } });
  yogurt.tween({ glow: 0 }); yogurt.hold(null);
  await g.chat('secret', { reveal: async () => { g.cam.shot('gate'); g.sfx('gears'); g.rumble(2, 0.3); await g.prop('gate').tween({ open: 1 }, 2); g.music('shop'); g.fx('confetti', { at: [9, 2, 1], scale: 2 }); await g.wait(0.8); } });
});

const shop = scene('shop', 'Where the real money is made', 41, [2768, 2819], 'shop', async g => {
  g.music('shop');
  const yogurt = g.spawn('yogurt', 'yogurt', g.at('entry', 0, 1.5)), P = party(g, 'entry'), all = Object.values(P);
  const D = dinks(g, g.at('mid', 2.5, -3), 4);
  await g.chat('tour', { upto: 1 });
  g.possess(P.starr, { control: 'none' });
  // Walk this way.
  lead(g, P.starr, { ahead: 4, side: 1, up: 1.5, look: 1, fov: 44, blend: 0.5 });
  P.starr.pose('limp');
  await g.play(holdWalk, { text: 'Walk this way', label: 'Shuffle', to: 'mid', speed: 1.1, goalLabel: 'Shuffle', escort: [[yogurt, 0, 1.6], [P.barf, 1, -1.2], [P.vespa, -1, -1.4], [P.dot, 0, -2.4]] });
  P.starr.pose('idle');
  await g.chat('tour', { after: 1 });
  g.take(P.starr, { walk: true });
  g.merch('m', [-6, 0, -7], 'Spaceballs: the toilet paper');
  const pitch = k => async () => {
    await g.cut(async () => { yogurt.place(g.free(g.at(k, 1.1, -0.2))); yogurt.face(P.starr, true); P.starr.face(yogurt); yogurt.do('present'); await g.talk(k); });
  };
  await g.errands({ shirt: { at: 'shirt', label: 'The undershirt', fn: pitch('shirt') }, book: { at: 'book', label: 'The coloring pages', fn: pitch('book') }, lunch: { at: 'lunch', label: 'The lunch pail', fn: pitch('lunch') }, cereal: { at: 'cereal', label: 'The breakfast flakes', fn: pitch('cereal') } }, { text: 'Browse the merchandise' });
  await g.use('flamer', 'The flamethrower', { text: 'See Yogurt’s personal favorite' });
  await g.cut(async () => {
    yogurt.place([2.6, 0, -1.5, 0]); P.starr.place([1.2, 0, -2.6]); P.starr.face(yogurt, true);
    all.slice(1).forEach((a, i) => { a.place([0.2 - i * 0.9, 0, -3.4 - (i % 2) * 0.6]); a.face(yogurt, true); });
    D.forEach((d, i) => { d.place([3.4 - (i % 2) * 0.9, 0, 2.2 + (i >> 1) * 1]); d.face(yogurt, true); });
    yogurt.hold('flamer');
    await g.talk('flamer', { turn: false, flame: async () => {
      g.cam.shot({ pos: [-2.2, 1.5, 0.2], at: [2.6, 1.1, 0.3], fov: 55 }); yogurt.pose('aim');
      const m = yogurt.rel(0.1, 0.6, 0.6), e = g.emitter('flamer', m, { to: yogurt.rel(0.1, 2.2, 4.5) }); g.sfx('flamer'); g.shake(0.3); g.react(D, 'jump');
      await g.wait(1.8); e.stop(); yogurt.pose('idle');
    } });
    yogurt.hold(null);
  });
  await g.use('doll', 'The action figure', { text: 'Behold the collector’s piece' });
  await g.cut(async () => {
    yogurt.place(g.at('doll', 0, -1, Math.PI)); P.starr.place(g.at('doll', 1.2, -2.2)); g.pair(yogurt, P.starr, true);
    all.slice(1).forEach((a, i) => { a.place(g.at('doll', [-1.6, -0.4, 2.4][i], -3.4)); a.face(yogurt, true); });
    yogurt.hold('doll');
    await g.talk('doll', { pull: async () => { g.cam.frame(yogurt, 'close'); yogurt.do('pullLever'); g.sfx('zip'); await g.wait(0.7); } });
    yogurt.do('laugh'); await g.wait(1);
  });
});

export default { id: 'temple', cast: ['starr', 'barf', 'vespa', 'dot', 'yogurt', 'dink', 'dink:chief'], models: ['statue'], scenes: [tunnel, wake, shop] };
