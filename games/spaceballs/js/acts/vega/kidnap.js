// 17. Fooled You.
import { scene } from '../../core/blocking.js';
import { statue, dinks, parked, along, tag } from './common.js';
import { v3, vadd } from '../../core/util.js';

const NIGHT = { stage: { variant: 'night' } };
const sleepers = g => ({ starr: g.spawn('starr', 'starr', 'bed1', { pose: 'sleep', solid: false }), barf: g.spawn('barf', 'barf', 'bed2', { pose: 'sleep', solid: false }), vespa: g.spawn('vespa', 'vespa:night', 'bed3', { pose: 'sleep', solid: false }), dot: g.spawn('dot', 'dot', 'bed4', { pose: 'sleep', solid: false, st: { sleep: 1 } }) });

const hunt = scene('hunt', 'How I loathe Yogurt', 45, [2995, 3062], 'desert', async g => {
  g.music('sneak');
  const start = along(g, 'trek3', 'temple', 0.1);
  const helmet = g.spawn('helmet', 'helmet:desert', start, { st: { visor: 1 } }), sandurz = g.spawn('sandurz', 'sandurz:desert', g.by(start, 1.5, -0.5));
  const squad = g.crowd('trooper:black', [0, 1, 2, 3].map(i => g.by(start, (i - 1.5) * 5, 6 + (i % 2) * 4)), { held: 'torch', pose: 'look' });
  squad.forEach((a, i) => a.go(g.by(a, i % 2 ? 6 : -6, 3), { speed: 1 }));
  g.pair(helmet, sandurz, true);
  await g.chat('hunt', { ring: async () => { helmet.hold('ring'); helmet.tween({ glow: 1 }); g.sfx('hum'); g.fx('glitter', { at: helmet.rel(0.2, 1.2, 0.4), color: 0x40ff60, scale: 0.5 }); await g.wait(1); } });
  g.take(helmet); sandurz.follow(helmet, 2.5, 1);
  g.merch('m', g.by(start, -10, 4), 'Spaceballs: the desert pith helmet');
  const nag = g.nag('sense', 6, 1);
  await g.play('search', { cam: { yaw: Math.atan2(g.mark('temple').x - helmet.x, g.mark('temple').z - helmet.z), dist: 4.8, pitch: 0.28 }, text: 'Sense where the Schwartz is hiding', style: 'sense', items: [{ at: 'temple', hidden: true, label: 'Here!' }], scan: true, scanR: 30, scanLabel: 'Schwartz tingle', r: 3 });
  nag(); sandurz.follow(null);
  await g.cut(async () => {
    helmet.place(g.at('temple', 2.3, 0.6, Math.PI + 0.8)); sandurz.place(g.at('temple', -1.9, 0.8, Math.PI - 0.7));
    const h = g.props.get('hatch');
    await g.talk('hatch', { brush: async () => { sandurz.pose('kneel'); g.push('hatch', 2.5, 0.2); g.fx('sand', { at: h, scale: 1.5 }); g.sfx('sandstep'); h?.set('found', 1); await g.wait(2); sandurz.pose('idle'); g.pair(helmet, sandurz); } });
  });
}, NIGHT);

const lure = scene('lure', 'A familiar voice', 46, [3062, 3093], 'temple', async g => {
  g.music('mystery');
  statue(g);
  const { vespa, dot } = sleepers(g);
  const listen = () => { if (vespa.loop === 'sleep') { const p = g.by(vespa, 1.6, 1.8, 0, 1.5), q = g.by(vespa, 0, -0.2, 0, 0.3); g.cam.shot({ pos: p, at: q, fov: 45, to: { pos: g.by(vespa, 1.4, 1.5, 0, 1.4) }, dur: 4, subject: vespa }); Object.assign(g.cam.s, { auto: true, on: vespa }); } else if (g.cam.s?.on !== vespa || g.cam.mode !== 'shot') g.cam.frame(vespa, 'medium', { push: 0.1 }); };
  await g.chat('lure', { upto: 4, away: listen, each: async L => { if (L.id === 'lure.2') { vespa.pose('idle'); await vespa.do('wake'); } } });
  g.take(vespa, { walk: true });
  g.emitter('glitter', [0, 1.5, -12], { color: 0xc0a0ff });
  const nag = g.nag('lureBarks', 6, 2);
  await g.reach('hall', 'Follow your father’s voice', { r: 3 });
  nag();
  await g.chat('lure', { after: 4, away: listen, each: L => { dot.set('sleep', 0); dot.pose('idle'); dot.do('wake'); } });
  dot.follow(vespa, 5);
  await g.reach('stairs', 'Climb out into the night', { r: 3 });
}, NIGHT);

const reveal = scene('reveal', 'Fooled you', 47, [3093, 3132], 'desert', async g => {
  g.music('mystery');
  g.props.get('hatch')?.set({ found: 1, open: 1 });
  const vespa = g.hero('vespa:night', 'temple', { walk: true }), roland = g.spawn('roland', 'roland', 'lure');
  roland.face(vespa, true);
  const glow = g.emitter('aura', roland, { off: [0, 1, 0], color: 0xc0a0ff });
  await g.reach(roland, 'Go to your father', { r: 2.5 });
  glow.stop();
  await g.cut(async () => {
    g.pair(vespa, roland, true); vespa.place(g.free(g.by(roland, 0, 1.7))); g.pair(vespa, roland, true);
    const dot = g.spawn('dot', 'dot', g.free(g.by(vespa, 1.5, -1.4)), { face: roland });
    let helmet;
    await g.talk('reveal', {
      scan: async () => { dot.set('scan', 1); g.cam.frame(dot, 'close'); g.sfx('bleeps'); g.fx('laser', { at: dot.eye, to: roland.chest, color: 0x40ff80, dur: 0.8 }); await g.wait(1); },
      transform: async () => { g.cam.frame(roland, 'medium'); g.sfx('magic'); g.sfx('sting'); g.music('villain'); await g.tween(0.6, u => roland.effect('dissolve', u)); g.fx('poof', { at: roland, scale: 1.5 }); g.fx('appear', { at: roland, color: 0x40ff60 }); g.flash(0.4); const p = [roland.x, roland.y, roland.z, roland.yaw]; roland.remove(); helmet = g.spawn('helmet', 'helmet:desert', p); await g.tween(0.5, u => helmet.effect('dissolve', 1 - u)); },
      faint: async () => { g.cam.frame(vespa, 'full', { angle: 0.8 }); await g.flatten(vespa, { act: 'fall', wait: 0.3 }); },
      dotoff: async () => { const t = g.spawn('g1', 'trooper:black', g.by(dot, 0, -1.2), { face: dot }); g.cam.frame(dot, 'medium', { angle: 0.8 }); t.do('grab'); await g.wait(0.4); g.sfx('powerDown'); dot.set({ scan: 0, sleep: 1 }); dot.pose('faint'); const col = g.spawn('sandurz', 'sandurz:desert', g.by(helmet, 1.8, -0.2), { face: helmet }); helmet.face(col, true); await g.wait(0.6); },
    });
  });
}, NIGHT);

const farewell = scene('farewell', 'See you in the sequel', 49, [3132, 3213], 'temple', async g => {
  g.music('tension');
  statue(g);
  const S = sleepers(g); S.vespa.remove(); S.dot.remove();
  const D = dinks(g, g.at('bed1', -0.6, 3.6, Math.PI), 5), y0 = g.spawn('yogurt', 'yogurt', g.at('bed1', 0.3, 2.0));
  await g.cut(async () => {
    g.react(D, 'jump'); S.starr.pose('idle'); S.barf.pose('idle'); S.starr.do('wake'); S.barf.do('wake'); y0.face(S.starr, true); S.starr.face(y0, true); S.barf.face(y0, true);
    await g.talk('alarm', { each: L => { if (L.who === 'dinks') { g.group(D, { yaw: D[1].yaw + 0.5, up: 0.6 }); g.react(D, 'jump'); } } });
    await g.stage('desert', { variant: 'night' });
    g.props.get('hatch')?.set({ found: 1, open: 1 });
    const starr = g.spawn('starr', 'starr', g.at('temple', 0.6, 1)), barf = g.spawn('barf', 'barf', g.at('temple', -0.8, 0.5));
    const up = vadd(g.mark('temple'), v3(-120, 190, -480)), big = g.ship('sb1', 'spaceball1', up, { scale: 0.4 }); big.aimAt(vadd(up, v3(-300, 120, -120)));
    g.cam.shot({ pos: g.by(starr, 0.6, -2.4, 0, 1.2), at: vadd(g.pos(starr), v3(-45, 62, -180)), fov: 55 }); g.drift(big, 60); g.sfx('rumble'); await g.wait(2.5); big.remove();
    g.pair(starr, barf); await g.talk('late');
  });
  const starr = g.actor('starr'), barf = g.actor('barf');
  const ship = parked(g, 'lure'); ship.set('door', 1);
  const yogurt = g.spawn('yogurt', 'yogurt', g.free(g.by(ship, 6, 2))), D2 = dinks(g, g.free(g.by(ship, 8, -3)), 6);
  g.music('sad');
  g.take(starr); tag(g, [barf]);
  await g.reach(yogurt, 'Head back to Eagle 5', { r: 3 });
  barf.follow(null);
  const yard = g.free(g.by(ship, 9, 0));
  D2.forEach((d, i) => d.place(g.free(g.by(yard, Math.cos(i * 1.1) * 8, Math.sin(i * 1.1) * 8))));
  await g.play('herd', { text: 'Round up the Dinks for one last goodbye', style: 'dinks', flock: D2, center: yard, spread: 9, to: g.free(g.by(ship, 6, -3)), r: 2.5, keep: true, time: 60 });
  barf.follow(null);
  await g.cut(async () => {
    // clear of the wing, with the Dinks gathered behind their master
    starr.place(g.free(g.by(ship, 5.5, 1))); barf.place(g.free(g.by(ship, 5.2, -0.6))); yogurt.place(g.free(g.by(ship, 7.2, 1))); g.pair(starr, yogurt, true); barf.face(yogurt, true);
    D2.forEach((d, i) => { d.stop(); d.place(g.free(g.by(ship, 8.8 + (i % 2) * 1.0, -0.6 + i * 0.75))); d.face(starr, true); });
    await g.talk('farewell', {
      toss: async () => { g.cam.frame(starr, 'two', { from: yogurt }); await g.toss('cookie', yogurt, starr); starr.hold(null); },
      shake: async () => { g.cam.frame(yogurt, 'two', { from: starr, angle: 0.15 }); await starr.go(yogurt, { near: 0.85, face: yogurt }); g.pair(starr, yogurt); starr.do('handshake'); yogurt.do('handshake'); await g.wait(1); starr.hold('ring'); g.fx('glitter', { at: starr.rel(0.1, 1, 0.4), scale: 0.5 }); g.sfx('chime'); await g.slide(starr, g.by(yogurt, 0, 1.4), 0.35, 'inOut'); },
      each: L => { if (L.who === 'dinks') { g.group(D2, { yaw: D2[2].yaw + 0.55, up: 0.6 }); g.react(D2, 'wave'); } },
    });
    starr.hide(); barf.hide(); ship.set({ door: 0, thrust: 1, gear: 0 }); g.sfx('ignite'); g.music('heroic');
    g.cam.shot({ pos: g.by(yogurt, 2, -5, 0, 1.2), at: ship, fov: 55 });
    await ship.move({ y: ship.y + 6 }, 1.5); const to = ship.rel(0, 60, 200); await ship.move({ to, pitch: 0.3 }, 2.5, 'in');
  });
}, NIGHT);

export default { id: 'kidnap', cast: ['helmet:desert', 'sandurz:desert', 'trooper:black', 'starr', 'barf', 'vespa:night', 'dot', 'roland', 'yogurt', 'dink', 'dink:chief'], models: ['statue', 'eagle5', 'spaceball1'], optional: ['lureBarks', 'sense'], scenes: [hunt, lure, reveal, farewell] };
