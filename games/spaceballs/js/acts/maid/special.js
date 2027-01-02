// 28. The Special.
import { scene, cab, cabin, pass, rideOf } from '../../core/blocking.js';
import { v3, damp } from '../../core/util.js';
import { feedSingle } from '../../core/feed.js';

const news = scene('news', 'Off the menu', 90, [4810, 4864], 'rv', async g => {
  g.music('none');
  const { starr, barf } = cab(g), cover = cabin(g);
  // the anchor slides aside for the picture over his shoulder
  const desk = (a, L) => feedSingle(a, 'mcu', L && L.id !== 'news.1' ? { x: -0.42, size: 1.15 } : {});
  const f = g.feed('main', 'news', { newscaster: 'host' }, { frame: desk }); f.close('newscaster', 1.6);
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
    pals.forEach((a, i) => { a.follow(null); a.place([[-2.2, 0, 1.6], [-3.3, 0, 1.0], [-2.6, 0, 0.0]][i]); a.face(roland, true); });
    vespa.place(g.at('king', 0, 0.6)); g.pair(vespa, roland, true); vespa.pose('hug'); roland.pose('hug'); g.cam.frame(vespa, 'two', { from: roland, angle: 0.3, side: 1 }); await g.wait(1);
    vespa.pose('idle'); roland.pose('idle'); await g.slide(vespa, g.at('king', 0, 1.4), 0.4, 'inOut');
    await g.talk('home', { after: 1, host: vespa, house: 1.57, nudge: async () => { g.cam.frame(valium, 'medium'); g.fx('zzz', { at: valium.head }); await g.wait(0.6); await g.smack(usher, valium, 'slap', { react: 'wake' }); } });
  });
}, { stage: { variant: 'palace' } });

// Coverage at the counter: patrons from behind the bar, the waitress from between the stools.
function counter(g) {
  let n = 0;
  return (a, L, pre) => {
    if (!a || a.feed || a.path || a.z < 0.8) return false;
    const to = g.listener(L, a, {}), S = g.cam.s, beat = pre || L.beat, W = g.actor('waitress');
    if (!beat && S?.auto && S.on === a && S.bar && S.t < 5) return true;
    n++;
    const mate = to?.isActor && to !== W && to.loop !== 'faint' && Math.abs(to.z - a.z) < 0.3 && to.dist(a) < 1.5 ? to : null;
    const down = g.actor('kane')?.loop === 'faint' && a.x > 3;
    if (down) a.face(Math.sign(to.x - a.x) * 0.35, true);
    else if (to?.isActor) { g.cheat(a, to, true); if (to.o.swivel) g.cheat(to, a, true); }
    if (mate && !beat && (n === 1 || n % 4 === 0)) { g.cam.frame(a, 'two', { from: mate, yaw: 0.1 * Math.sign(to.x - a.x), size: 1.05 }); g.cam.s.bar = true; return true; }
    const kind = beat ? 'close' : n % 3 === 1 && !down && !mate && a === W ? 'medium' : 'mcu';
    const lean = to?.isActor ? Math.sign(to.x - a.x) || 1 : 1;
    let yaw, dist, x;
    if (a === W) { if (to?.isActor) a.face(to, true); yaw = Math.PI - lean * 0.3; }
    else if (down) { yaw = -lean * 0.1; dist = 1.3; x = lean * 0.15; }
    else { yaw = lean * (to === W ? 0.45 : 0.4); x = -lean * 0.1; }
    g.cam.frame(a, kind, { from: to?.isActor ? to : undefined, yaw, dist, x, push: beat ? 0.1 : 0.05 });
    g.cam.s.bar = true;
    return true;
  };
}

function diner(g, seated = true) {
  const sit = (k, o = {}) => g.spawn(k, k, k, { pose: 'sit', solid: false, swivel: 0.7, ...o });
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
  const starr = g.hero('starr', 'door', { walk: true, swivel: 0.7 }), barf = g.spawn('barf', 'barf', g.at('door', 0.8, 0.6), { swivel: 0.7 });
  barf.follow(starr, 1.5);
  await g.use(g.at('starr', 0, -0.8), 'Take a stool', { text: 'Grab a bite while Eagle 5 refuels', r: 1.8 });
  await g.cut(async () => {
    barf.follow(null); await g.all(g.sitDown(starr, 'starr'), g.sitDown(barf, 'barf'));
    const cover = counter(g);
    await g.talk('order', { upto: 4, host: waitress, cover });
    await g.press({ kind: 'now', label: 'Order the soup', quiet: true });
    await g.talk('order', { after: 4, host: waitress, cover });
  });
  g.possess(barf, { control: 'none' });
  await g.cut(async () => { waitress.place([2.3, 0, 0.3]); waitress.face(D.patron, true); waitress.hold('tray'); await g.talk('tail', { upto: 2, house: 2.4 }); });
  g.cam.shot({ pos: [4, 2.2, -1.5], at: [0.3, 1, -1.5], fov: 50 });
  await g.act('Let the tail wander');
  await g.cut(async () => {
    await g.talk('tail', { after: 2, house: 1.8, smack: () => {}, tail: async () => { barf.set('wag', 1); waitress.place(g.at('barf', -1.0, -1.1, Math.PI)); g.cam.shot({ pos: [3.5, 1.8, -1], at: [0, 1, 0], fov: 50 }); g.sfx('squeak'); g.fx('crumbs', { at: waitress.chest }); await g.wait(0.6); waitress.face(barf, true); },
      howl: async () => { barf.set('wag', 0); waitress.go('serve2', { speed: 2.5 }); g.cam.shot('bar'); g.sfx('howl'); await barf.do('howl'); } });
  });
  g.possess(starr, { control: 'none' }); g.cam.shot('bar');
  await g.act('Smack Barf', null, { kind: 'tap', quiet: false });
  await g.cut(async () => { starr.face(0.6, true); barf.face(-0.6, true); g.cam.shot('bar'); starr.do('slap', { upper: true }); await g.wait(0.25); g.sfx('slap'); g.fx('bonk', { at: barf.head }); barf.do('hit', { upper: true }); await g.wait(0.4); await g.talk('tail', { from: 5, cover: counter(g) }); });
});

// The counter is the alien's stage, seen from behind the bar with the patrons beyond.
const stage = (g, a) => { g.cam.shot({ pos: [a.x + 0.15, 1.25, 3.2], at: [a.x, 1.1, a.z], fov: 40, dof: 0.4 }); g.cam.s.auto = true; };

const show = scene('show', 'The house special', 95, [4985, 5070], 'diner', async g => {
  g.music('diner');
  const { starr, barf, kane, trucker, patron, waitress, folk } = diner(g);
  waitress.place([8, 0, 3.8, -1.57]);
  const cover = counter(g);
  await g.chat('joke', { cover, each: L => { if (L.id === 'joke.4') trucker.do('laugh', { upper: true }); } });
  await g.chat('sick', { cover,
    groan: async () => { g.music('none'); g.cam.frame(kane, 'close'); kane.pose('sit'); kane.do('hit', { upper: true }); g.emote(kane, 'pain', 3, 3); g.sfx('gulp'); await g.wait(0.8); },
    collapse: async () => { g.cam.shot('bar2'); g.music('tension'); kane.place([4.8, 0.85, 2, -Math.PI / 2]); kane.fixed = true; kane.pose('faint'); g.sfx('crash'); g.sfx('dishes'); g.react([trucker, patron], 'gasp'); await g.wait(0.6); },
    each: L => { if (L.id === 'sick.5') waitress.place('serve'); } });
  let alien;
  await g.chat('alien', { upto: 1, turn: false,
    burst: async () => { waitress.place([7.6, 0, 3.4, -1.2]); g.cam.shot({ pos: [4.8, 1.9, 3.9], at: [4.8, 1.15, 2], fov: 45 }); g.rumble(1, 0.3, 'heartbeat'); alien = g.spawn('alien', 'alien', [5.0, 1.1, 2, 0], { fixed: true, solid: false }); g.sfx('splat'); g.sfx('pop'); g.fx('crumbs', { at: alien, scale: 1.5 }); g.fx('confetti', { at: alien, scale: 0.5 }); g.sfx('gasp'); g.react([...folk, trucker, patron, starr, barf], 'recoil'); await g.wait(0.8); },
    cover: a => { if (a !== kane) return false; g.cam.shot({ pos: [4.8, 2.3, 3.4], at: [4.8, 1.0, 2], fov: 45 }); return true; } });
  await g.cut(async () => {
    alien.look([alien.x, 1.3, 6]);
    await g.talk('alien', { after: 1, upto: 2, turn: false, cover: a => { if (a !== alien) return false; stage(g, alien); return true; }, hat: async () => { g.music('ragtime'); g.cam.shot({ pos: [3.6, 1.5, 3.8], at: [3.8, 1.15, 2], fov: 45 }); await g.leap(alien, [3.4, 0.85, 2.25], 0.6, 0.5); alien.face(0, true); alien.hold('cane'); alien.hold('hat', 'L'); g.sfx('boing'); g.fx('glitter', { at: alien, scale: 0.5 }); await alien.do('twirl'); } });
  });
  // The number.
  g.possess(alien, { control: 'none' }); alien.fixed = true; alien.place([3.4, 0.85, 2.25, 0]);
  let cx = alien.x;
  g.cam.drive((c, dt) => { cx = damp(cx, alien.x, 4, dt || 1); c.pos = v3(cx - 0.3, 1.35, 3.8); c.at = v3(cx, 1.12, 2.25); c.fov = 45; });
  await g.play('rhythm', { text: 'Put on a show!', style: 'dance', to: [-5.5, 0.85, 2.25], repeat: 2, onBeat: (g, s, i) => { if (i === 0) g.bark('alien.3', { force: true }); if (i === 16) g.bark('alien.4', { force: true }); } });
  await g.cut(async () => {
    alien.fixed = true; alien.y = 0.85; alien.pose('idle'); alien.face(0, true); alien.look([alien.x, 1.3, 6]);
    await g.talk('alien', { from: 5, turn: false, cover: a => { if (a !== alien) return false; stage(g, alien); return true; }, exit: async () => {
      g.cam.shot({ pos: [-5.2, 1.5, 3.6], at: [-6.8, 1.1, 2], fov: 45 }); alien.do('bow'); await g.wait(0.6);
      g.prop('flap').tween({ open: 1 }, 0.3); await alien.go('flap', { speed: 2 }); alien.hide(); await g.prop('flap').tween({ open: 0 }, 0.4, 'bounce'); g.sfx('creak'); g.music('none');
      for (const a of [starr, barf]) { a.pose('idle'); a.place(g.at(a.id, 0, -0.6)); }
    } });
  });
});

export default { id: 'special', cast: ['starr', 'barf', 'newscaster', 'vespa', 'roland', 'valium', 'usher', 'dot', 'waitress', 'kane', 'trucker', 'patron', 'alien', 'guest', 'guestf:b', 'guest:b'], models: ['eagle5', 'truckstop'], scenes: [news, home, order, show] };
