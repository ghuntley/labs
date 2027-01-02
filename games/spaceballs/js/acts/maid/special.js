// 28. The Special.
import { scene, cab, cabin, pass, rideOf } from '../../core/blocking.js';
import { v3, damp } from '../../core/util.js';

const news = scene('news', 'Off the menu', 90, [4810, 4864], 'rv', async g => {
  g.music('none');
  const { starr, barf } = cab(g), cover = cabin(g);
  const f = g.feed('main', 'news', { newscaster: 'host' }); f.close('newscaster', 1.8);
  // Tune in the evening news.
  g.possess(barf, { control: 'none' }); g.cam.shot('feed');
  await g.play('scrub', { text: 'Tune in the evening news', style: 'dial', label: 'Channel', start: 0.15, stops: [{ at: 0.55, label: 'Find a signal' }, { at: 0.8, label: 'Clear the picture' }],
    onScrub: (g, s, v, d) => { g.grade.vhs = Math.max(Math.abs(d) * 0.7, (1 - s.i / 2) * 0.5); } });
  g.grade.vhs = 0;
  await g.chat('news', { upto: 4, cover, turn: false, each: L => { if (L.id === 'news.2') g.screen({ kind: 'news', msg: 'PIZZA THE HUTT FOUND DEAD' }); if (L.id === 'news.4') g.screen(null); } });
  g.possess(barf, { control: 'none' }); g.cam.shot('cab');
  await g.act('Switch off the news');
  await g.chat('news', { after: 4, cover, turn: false, off: async () => { barf.do('press', { upper: true }); g.sfx('tvOff'); f.end(); g.props.get('fx')?.set('tv', 0); await g.wait(0.4); } });
}, { stage: { variant: 'day' } });

const home = scene('home', 'Home again', 91, [4864, 4906], 'grounds', async g => {
  g.music('royal');
  const m = g.mark('landing'), h = rideOf(g), ship = g.ship('eagle', 'eagle5', [m.x - 70, 30, m.z + 10], { yaw: m.yaw });
  await g.cut(async () => { g.cam.shot({ pos: [4, 2.5, -34], at: [m.x - 8, 8, m.z + 6], fov: 58, to: { pos: [0, 2.2, -30], at: [m.x, 4, m.z] }, dur: 4 }); await ship.move({ to: [m.x, h + 6, m.z], yaw: m.yaw, pitch: 0 }, 3, 'out'); await ship.move({ y: h }, 1); ship.set('thrust', 0); });
  await g.stage('throne');
  const roland = g.spawn('roland', 'roland', 'king'), valium = g.spawn('valium', 'valium', 'chair', { pose: 'sit', solid: false, mood: 'sleepy' }), usher = g.spawn('usher', 'usher', g.free(g.at('chair', 1, 0)), { face: valium });
  const vespa = g.hero('vespa', 'door', { speed: 4.5 });
  const pals = ['starr', 'barf', 'dot'].map((k, i) => g.spawn(k, k, g.free(g.at('door', (i - 1) * 1.3, -0.5))));
  pals.forEach((a, i) => a.follow(vespa, 4 + i, i - 1));
  g.merch('m', g.free(g.at('mid', 7, -4)), 'Spaceballs: the royal air freshener');
  g.bark('home.1', { force: true });
  await g.reach(roland, 'Run to your father', { r: 2 });
  await g.cut(async () => {
    pals.forEach(a => a.follow(null));
    await vespa.go(roland, { near: 0.6, face: roland }); g.pair(vespa, roland, true); vespa.pose('hug'); roland.pose('hug'); g.cam.frame(vespa, 'two', { from: roland }); await g.wait(1);
    vespa.pose('idle'); roland.pose('idle');
    await g.talk('home', { after: 1, nudge: async () => { g.cam.frame(valium, 'medium'); g.fx('zzz', { at: valium.head }); await g.wait(0.6); await g.smack(usher, valium, 'slap', { react: 'wake' }); } });
  });
}, { stage: { variant: 'palace' } });

function diner(g, seated = true) {
  const sit = (k, o = {}) => g.spawn(k, k, k, { pose: 'sit', solid: false, ...o });
  const D = { kane: sit('kane', { pose: 'eat' }), trucker: sit('trucker'), patron: sit('patron'), waitress: g.spawn('waitress', 'waitress', 'serve', { held: 'notepad' }) };
  D.folk = g.crowd(['guest', 'guestf:b', 'trucker', 'guest:b'], ['stool1', 'stool2', 'guest1', 'guest2'], { pose: 'sit' });
  g.mill(D.folk, ['drink', 'nod', 'laugh'], 2);
  if (seated) { D.starr = sit('starr'); D.barf = sit('barf'); }
  return D;
}

const order = scene('order', 'Space truck stop', 94, [4906, 4985], 'space', async g => {
  g.music('cruise');
  await g.cut(() => pass(g, 'eagle5', { cut: true, dur: 2.5, setup: () => g.prop('stop', { model: 'truckstop', at: [40, -10, 400] }), shot: { a: 2.6, a2: 2.9, d: 2.5, d2: 3 } }));
  await g.stage('diner'); g.music('diner');
  const D = diner(g, false), { waitress } = D;
  const starr = g.hero('starr', 'door', { walk: true }), barf = g.spawn('barf', 'barf', g.at('door', 0.8, 0.6));
  barf.follow(starr, 1.5);
  await g.use(g.at('starr', 0, -0.8), 'Take a stool', { text: 'Grab a bite while Eagle 5 refuels', r: 1.8 });
  await g.cut(async () => {
    barf.follow(null); await g.all(g.sitDown(starr, 'starr'), g.sitDown(barf, 'barf'));
    await g.talk('order', { upto: 4, turn: false, each: L => { if (L.id === 'order.1') waitress.look(barf); if (L.id === 'order.2') waitress.look(starr); } });
    waitress.look(null);
    await g.press({ kind: 'now', label: 'Order the soup', quiet: true });
    await g.talk('order', { after: 4, turn: false });
  });
  g.possess(barf, { control: 'none' });
  await g.cut(async () => { waitress.place('table'); waitress.face('guest1', true); waitress.hold('tray'); await g.talk('tail', { upto: 2, turn: false }); });
  g.cam.shot({ pos: [4, 2.2, -1.5], at: [0.3, 1, -1.5], fov: 50 });
  await g.act('Let the tail wander');
  await g.cut(async () => {
    await g.talk('tail', { after: 2, turn: false, smack: () => {}, tail: async () => { barf.set('wag', 1); waitress.place(g.at('barf', 0.3, -1.6, Math.PI)); g.cam.shot({ pos: [3.5, 1.8, -1], at: [0, 1, 0], fov: 50 }); g.sfx('squeak'); g.fx('crumbs', { at: waitress.chest }); await g.wait(0.6); waitress.face(barf); },
      howl: async () => { barf.set('wag', 0); waitress.go('serve2', { speed: 2.5 }); g.cam.shot('bar'); g.sfx('howl'); await barf.do('howl'); } });
  });
  g.possess(starr, { control: 'none' }); g.cam.shot('bar');
  await g.act('Smack Barf', null, { kind: 'tap', quiet: false });
  await g.cut(async () => { g.cam.shot('bar'); starr.do('slap', { upper: true }); await g.wait(0.25); g.sfx('slap'); g.fx('bonk', { at: barf.head }); barf.do('hit', { upper: true }); await g.wait(0.4); await g.talk('tail', { from: 5, turn: false }); });
});

// The counter is the alien's stage, seen from behind the bar with the patrons beyond.
const stage = (g, a) => { g.cam.shot({ pos: [a.x + 0.15, 1.25, 3.2], at: [a.x, 1.1, a.z], fov: 40, dof: 0.4 }); g.cam.s.auto = true; };

const show = scene('show', 'The house special', 95, [4985, 5070], 'diner', async g => {
  g.music('diner');
  const { starr, barf, kane, trucker, patron, waitress, folk } = diner(g);
  waitress.place('serve2');
  await g.chat('joke', { turn: false, each: L => { if (L.id === 'joke.4') trucker.do('laugh', { upper: true }); } });
  await g.chat('sick', { turn: false,
    groan: async () => { g.music('none'); g.cam.frame(kane, 'close'); kane.pose('sit'); kane.do('hit', { upper: true }); g.emote(kane, 'pain', 3, 3); g.sfx('gulp'); await g.wait(0.8); },
    collapse: async () => { g.cam.shot('bar2'); g.music('tension'); kane.place([4.8, 0.85, 2, -Math.PI / 2]); kane.fixed = true; kane.pose('faint'); g.sfx('crash'); g.sfx('dishes'); g.react([trucker, patron], 'gasp'); await g.wait(0.6); },
    each: L => { if (L.id === 'sick.5') waitress.place('serve'); } });
  let alien;
  await g.chat('alien', { upto: 1, turn: false,
    burst: async () => { waitress.place([7.6, 0, 3.4, -1.2]); g.cam.shot({ pos: [4.8, 1.9, 3.9], at: [4.8, 1.15, 2], fov: 45 }); g.rumble(1, 0.3, 'heartbeat'); alien = g.spawn('alien', 'alien', [5.0, 1.1, 2, 0], { fixed: true, solid: false }); g.sfx('splat'); g.sfx('pop'); g.fx('crumbs', { at: alien, scale: 1.5 }); g.fx('confetti', { at: alien, scale: 0.5 }); g.sfx('gasp'); g.react([...folk, trucker, patron, starr, barf], 'recoil'); await g.wait(0.8); },
    cover: a => { if (a !== kane) return false; g.cam.shot({ pos: [4.8, 2.3, 3.4], at: [4.8, 1.0, 2], fov: 45 }); return true; } });
  await g.cut(async () => {
    await g.talk('alien', { after: 1, upto: 2, turn: false, cover: a => { if (a !== alien) return false; stage(g, alien); return true; }, hat: async () => { g.music('ragtime'); g.cam.shot({ pos: [3.6, 1.5, 3.8], at: [3.8, 1.15, 2], fov: 45 }); await g.leap(alien, [3.4, 0.85, 2.25], 0.6, 0.5); alien.face(0, true); alien.hold('cane'); alien.hold('hat', 'L'); g.sfx('boing'); g.fx('glitter', { at: alien, scale: 0.5 }); await alien.do('twirl'); } });
  });
  // The number.
  g.possess(alien, { control: 'none' }); alien.fixed = true; alien.place([3.4, 0.85, 2.25, 0]);
  let cx = alien.x;
  g.cam.drive((c, dt) => { cx = damp(cx, alien.x, 4, dt || 1); c.pos = v3(cx - 0.3, 1.35, 3.8); c.at = v3(cx, 1.12, 2.25); c.fov = 45; });
  await g.play('rhythm', { text: 'Put on a show!', style: 'dance', to: [-5.5, 0.85, 2.25], repeat: 2, onBeat: (g, s, i) => { if (i === 0) g.bark('alien.3', { force: true }); if (i === 16) g.bark('alien.4', { force: true }); } });
  await g.cut(async () => {
    alien.fixed = true; alien.y = 0.85; alien.pose('idle'); alien.face(0, true);
    await g.talk('alien', { from: 5, turn: false, cover: a => { if (a !== alien) return false; stage(g, alien); return true; }, exit: async () => {
      g.cam.shot({ pos: [-5.2, 1.5, 3.6], at: [-6.8, 1.1, 2], fov: 45 }); alien.do('bow'); await g.wait(0.6);
      g.prop('flap').tween({ open: 1 }, 0.3); await alien.go('flap', { speed: 2 }); alien.hide(); await g.prop('flap').tween({ open: 0 }, 0.4, 'bounce'); g.sfx('creak'); g.music('none');
      for (const a of [starr, barf]) { a.pose('idle'); a.place(g.at(a.id, 0, -0.6)); }
    } });
  });
});

export default { id: 'special', cast: ['starr', 'barf', 'newscaster', 'vespa', 'roland', 'valium', 'usher', 'dot', 'waitress', 'kane', 'trucker', 'patron', 'alien', 'guest', 'guestf:b', 'guest:b'], models: ['eagle5', 'truckstop'], scenes: [news, home, order, show] };
