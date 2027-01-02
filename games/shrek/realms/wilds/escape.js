import lines from './lines/escape.js';
import { P, beat, breathe, bridge, chapter, chase, chat, dodgeRun, during, face, film, flat, follow3, gag, go, heading, here, impact, mix, offset, open, press, prop, quip, reveal, scene, sneakUp, sub, swingOn, talk, tether, unit } from '../swamp/kit/index.js';
import { bellow, convoy, dragon, hunt, laden, loom, planks, prowl, sideCam, thud, unload } from './common.js';

const PI = Math.PI;
const at = (x, z, yaw) => (yaw === undefined ? [x, 0, z] : [x, 0, z, yaw]);

// Dragon courts Donkey in the hoard.
function court(g, d, D) {
  const H = loom(g, D, d, 3.2, 1.4); D.emote('love'); d.emote('worried');
  return { H, on: {
    'woo.1': () => { D.play('purr'); g.sound('dragon_purr'); },
    'woo.2': () => { D.play('flutter'); H.gap = 2.8; },
    'woo.3': () => { D.play('smoke_ring'); g.fx('heart_smoke', { pos: D.eye, dir: unit(sub(d.eye, D.eye)), scale: 1.5 }); },
    'woo.4': () => { D.play('nuzzle'); d.play('buck'); H.gap = 2.2; },
    'woo.5': () => { D.emote('pucker'); H.gap = 1.8; H.up = 0.8; },
  } };
}

export default chapter('escape', lines, 'shrek:helmet donkey fiona dragon:chained', [
  scene('woo', 'Pen Pals', [2269, 2290], 'wilds-lair', async g => {
    const d = g.hero('donkey', 'd1'), D = dragon(g, at(0, -9, 0));
    open(g, 'romance_comic');
    const { H, on } = court(g, d, D);
    await film(g, () => reveal(g, [8, 6, 14], [5, 3, 10], [0, 3, -4], 2.5, { fov: 50 }));
    // Back away from her advances while stalling.
    g.cam.watch(D);
    await during(g, 'woo:1-2', async (g, b) => {
      const spots = [at(-4, 3), at(4, 5), at(-3, 7), at(3, 2)];
      let i = 0, next = 0;
      const stop = g.every(dt => {
        const yaw = heading(D.pos, d.pos), dist_ = flat(D.pos, d.pos);
        D.turn(d); D.speed = dist_ > 10 ? 2.5 : 0; if (D.speed) D.pos = offset(D.pos, yaw, 0, 0, D.speed * dt);
        if ((next -= dt) <= 0 && g.free) { next = 2.4; const p = [...d.pos]; g.fx('heart_smoke', { pos: P(g, p, 0, 1, 0), scale: 1.2 }); g.after(1, () => { if (d.distTo(p) < 1.5) { d.play('startle'); g.sound('kiss'); g.toast('Too close! Keep backing away.', 1.5); } }); }
      });
      while ((!b.done && b.left > 1) || i < 2) { await g.reach(spots[i++ % spots.length], { text: 'Back away from Dragon!', r: 2.5, keep: true }); g.score(20); if (g.quick && i > 1) break; }
      stop(); D.speed = 0; g.ui.goal = ''; g.cam.watch(null);
    }, { on });
    H.stop();
  }),

  scene('sneak', 'Hold Tight', [2290, 2316], 'wilds-lair', async g => {
    const s = g.hero('shrek:helmet', 'start'), d = g.add('donkey', 'donkey'), D = dragon(g, at(0, -13, 0));
    const { H, on } = court(g, d, D);
    g.music('sneaky');
    g.secret('goblet', 'secret', 'A jewelled goblet from the hoard', { model: 'wd_coins' });
    gag(g, at(4, 20), 'Pocket a gold coin', () => { g.fx('coins', { pos: s.chest }); g.sound('coins'); }, { anim: 'pick_up', toast: 'She won\'t miss one. Probably.' });
    await film(g, async () => { g.cam.shot({ from: [2, 2.6, 29], at: [0, 3, -5], fov: 40, dur: 2, to: { fov: 28 } }); await g.say('sneak.1'); });
    await g.reach('sneak1', { text: 'Sneak through the hoard', r: 3 });
    // Dragon glances round between nuzzles.
    await during(g, 'woo:3-4', () => sneakUp(g, ['sneak1', 'sneak2', 'chain'], null, { dur: 6, text: 'Hold {use} to creep. Freeze when Dragon looks up!', warnSound: 'dragon_growl', sound: 'coins',
      onPhase: (g, ph) => { const up = ph !== 'free'; H.up = up ? 5 : 1.4; H.gap = up ? 6 : 3; D.look(up ? s : d); },
      onSeen: () => { g.fx('coins', { pos: s.pos, scale: 2 }); g.sound('coins'); } }), { on });
    H.stop();
    await chat(g, 'sneak.2', { before: () => s.turn(d, true) });
  }),

  scene('swing', 'The Chandelier', [2316, 2338], 'wilds-lair', async g => {
    const s = g.hero('shrek:helmet', 'chain'), d = g.add('donkey', 'donkey'), D = dragon(g, at(0, -13, 0));
    const { H } = court(g, d, D);
    g.music('suspense');
    quip(g, 'woo.5'); D.emote('pucker'); H.gap = 2; H.up = 0.8;
    await g.use('chain', 'Grab the chain', { text: 'Swing in on the chain', r: 3 });
    g.prop('tether').show(false);
    g.music('escape', { energy: 0.7 });
    // First pass sails clean over Donkey.
    await swingOn(g, [0, 12, -3], at(8, -3), { kind: 'chain', r: 0.1, len: 8.5, label: 'Swing', text: 'Pump with {use} at each end of the swing', letGo: 'Grab Donkey with {use}!', fit: false,
      cam: () => g.cam.shot({ from: [0, 4, 9], at: [0, 3.5, -3], fov: 55, blend: 0.4 }), onPump: () => g.sound('chain_rattle') });
    await film(g, async () => {
      g.cam.frame(s, 'medium'); await g.say('swing.1');
      s.look([0, 13, -3]); g.cam.shot({ from: [9, 1.5, 0], at: [0, 13, -3], fov: 50 });
      await g.say('swing.2'); s.look(null);
    });
    await here(g, () => g.games.tug({ text: 'Yank the chandelier loose! Tap {use}', label: 'Heave', button: 'Yank', sound: 'chain_rattle', onUpdate: st => {
      const c = g.prop('chandelier'); c.rot[2] = Math.sin(st.t * 9) * 0.06 * st.p; c.pos[1] = 13 - st.p * 0.8; } }), { face: at(0, -3), pose: 'pull', cam: { from: [12, 2.5, 6], at: [4, 6, -3], fov: 58 } });
    await film(g, async () => {
      H.stop(); D.look(null); D.emote('shock');
      g.cam.shot({ from: [12, 4, 10], at: [0, 5, -6], fov: 55 });
      prowl(g, D, at(0, -6), { dur: 0.6 });
      const c = g.prop('chandelier'); g.sound('chain'); g.sound('whoosh_big');
      await c.to({ pos: [0, 3.2, -4], rot: [0.3, 0, 0.2] }, 0.8, 'in');
      impact(g, [0, 3, -4], { sound: 'clang', fx: 'sparks', scale: 4, shake: 0.8, stop: true }); g.sound('crash_body'); g.fx('embers_burst', { pos: [0, 3, -4], scale: 4 });
      g.cue('light', { id: 'chand', intensity: 80 });
      D.play('hit_big'); g.sound('dragon_whimper');
      await go(g, s, at(1.5, -1), { run: true, max: 2 });
      s.play('lift'); await beat(g, 0.4); laden(s, null, d); d.emote('neutral');
    });
  }),

  scene('grab', 'It Can Speak!', [2338, 2362], 'wilds-lair', async g => {
    const s = g.hero('shrek:helmet', at(1.5, -1, 0)), d = g.add('donkey', 'donkey'), D = dragon(g, at(0, -8, 0)), f = g.add('fiona', at(1, 24, PI));
    g.prop('tether').show(false); g.prop('chandelier').set({ pos: [0, 0.5, -4] });
    laden(s, null, d); D.emote('angry');
    g.music('escape', { energy: 1 });
    await film(g, () => { g.cam.shot({ from: [4, 2, 8], at: [0, 6, -6], fov: 55 }); return bellow(g, D, { dur: 1.6 }); });
    let stop = hunt(g, D, { keep: 12, speed: 4, bounds: [-12, -12, 12, 14], every: 1.8 });
    await g.reach(at(-8, 8), { text: 'Dodge Dragon\'s fire!', r: 3, keep: true });
    await g.reach(at(6, 14), { text: 'Run for the door!', r: 3, keep: true });
    await g.reach(f, { text: 'Run for the door!', r: 3 });
    stop();
    await film(g, async () => {
      face(s, f); g.cam.frame(f, 'two', { with: s });
      await talk(g, 'grab:1-2');
    });
    await press(g, 'Scoop up the princess');
    s.play('lift'); await beat(g, 0.4); laden(s, f, d);
    stop = hunt(g, D, { keep: 12, speed: 5, bounds: [-12, -12, 12, 16], every: 1.6 });
    await during(g, 'grab.3', async () => { await g.reach(at(-6, 18), { text: 'Carry them both out!', r: 3, keep: true }); await g.reach('door', { text: 'Carry them both out!', r: 2.5 }); });
    stop();
  }),

  scene('slide', 'The Long Way Down', [2362, 2388], 'wilds-passage', async g => {
    const s = g.hero('shrek:helmet', [0, 24, 60, PI]), f = g.add('fiona', 'p1'), d = g.add('donkey', 'p1');
    laden(s, f, d);
    g.music('escape', { energy: 1 });
    // Dragon keeps pace outside the open bridge.
    const D = dragon(g, [-22, 14, 30, PI], { pose: 'fly' });
    const keepUp = g.every(dt => { D.pos = follow3(D.pos, [-20, s.pos[1] - 1, s.pos[2] + 4], 3, dt); D.yaw = PI - 0.4; });
    const cam = { back: 4.2, up: 2.6, side: 0.6, fov: 58 };
    quip(g, 'chase.1');
    await g.games.course({ path: [[0, 24, 60], 'p1', 'p2', 'p3', [0, 16, 12]], speed: 6.5, width: 1.6, every: 6.5, obstacle: 'wd_rubble', pickup: 'wd_coins', pose: 'carry_shoulder', text: 'Race down the stairs!', label: 'Escape', cam });
    await dodgeRun(g, [[0, 16, 12], 'p4'], { kind: 'fire', count: 5, lane: 1.5, gap: 1.0, pose: 'carry_shoulder', text: 'Dodge Dragon\'s fire with {move}!', label: 'Escape', warnSound: 'fire_whoosh', back: 5, up: 2.8,
      onWarn: (g, st) => breathe(g, D, st.pos, 0.8) });
    keepUp(); D.show(false);
    await press(g, 'Charge through the gallery!', { action: 'jump' });
    // Armour lines the gallery (28 m); past it the floor drops away into the chute.
    const lanes = [0.7, -0.7, 0.7, -0.7, 0, 0.7, -0.7, 0.7];
    const obstacles = lanes.map((x, i) => ({ d: 8 + i * 7.5, x, kind: x ? 'block' : 'low', model: i < 3 ? 'armor_empty' : 'wd_rubble' }));
    await g.games.course({ path: ['p4', 'p5', 'p6', [0, 4, -84]], speed: 9, width: 1.7, obstacles, pickups: obstacles.map(b => ({ d: b.d + 3.7, x: -b.x })), pickup: 'wd_coins', pose: 'carry_shoulder', text: 'Weave through the armour!', label: 'Escape', cam,
      events: [{ d: 27, do: (g, st) => { s.pose('slide'); st.text = 'Slide! Steer with {move}'; quip(g, 'chase.2'); g.sound('whoosh_big'); g.after(3, () => { st.text = ''; }); } }],
      onUpdate: st => { if (st.d > 27) s.speed = 0; } });
    s.pose('carry_shoulder'); thud(g, s);
  }),

  scene('sword', 'Pin the Chain', [2388, 2406], 'wilds-keep', async g => {
    const s = g.hero('shrek:helmet', at(-6, -8, 0)), f = g.add('fiona', 'mid'), d = g.add('donkey', 'mid'), D = dragon(g, 'dragon');
    laden(s, f, d);
    g.music('escape', { energy: 0.8 });
    const sword = prop(g, 'blade', 'wd_sword', [4, 0, 6], [0.3, 1.4, 0.3], { scale: 1.8 });
    const link = prop(g, 'link', 'wd_link', [0, 0, 22], [1, 0.3, 1.4], { scale: 2.2 });
    const chain = tether(g, 'tether', D.at(0, 5, 2), [0, 0.3, 22], { kind: 'chain', r: 0.18, sag: 3 });
    g.every(() => { chain.data.to = D.at(0, 4.5 * D.k, 2.5); });
    await film(g, async () => {
      unload(g, s, f, d); s.turn(f, true);
      await talk(g, 'sword.1');
      f.run('gate'); d.run(at(1.5, 41));
      g.cam.shot({ from: [-4, 3, 6], at: [0, 6, -30], fov: 55 });
      g.sound('wings'); await prowl(g, D, at(0, -16), { dur: 1.4, arc: 5, pose: 'fly' }); D.pose(null); D.play('touchdown');
      impact(g, D, { sound: 'land_heavy', fx: 'shockwave', scale: 4, shake: 0.6 });
    });
    const stop = hunt(g, D, { keep: 14, speed: 3, bounds: [-12, -18, 12, 6] });
    await g.use(sword, 'Grab the sword', { text: 'Find something to pin her chain', r: 2.5, anim: 'pick_up' });
    sword.show(false); s.hold('sword'); g.sound('sword_draw');
    await g.use(at(0, 20.5), 'Pin the chain', { text: 'Pin Dragon\'s chain to the floor', r: 3 });
    stop();
    await here(g, async () => {
      s.turn(link, true);
      await g.games.charge({ rounds: 2, text: 'Drive the sword through the link! Hold {use} and release', label: 'Force', button: 'Stab', sound: 'clang',
        onRound: (g, i) => { s.play('smash_prop', { dur: 0.6 }); impact(g, link, { sound: 'clang', fx: 'sparks', scale: 2, shake: 0.4, stop: true }); } });
      s.hold(null); sword.set({ pos: [0, -0.6, 22], visible: true });
    }, { face: link, on: [0, 0.5, 22], cam: { from: [3.5, 2.2, 25], at: [0, 1.3, 20.5], fov: 50 } });
    await film(g, async () => {
      g.cam.frame(s, 'medium'); await g.say('sword.2');
      g.cam.shot({ from: [5, 3, 30], at: [0, 5, 5], fov: 55 });
      await bellow(g, D, { dur: 1.5, open: true });
      s.turn(0, true); g.cam.frame(s, 'close'); await g.say('sword.3');
    });
    const stop2 = hunt(g, D, { keep: 12, speed: 6, bounds: [-4, -18, 4, 24], every: 1.5 });
    await g.reach('gate', { text: 'RUN!', r: 3 });
    stop2();
  }),

  scene('bridge', 'The Burning Bridge', [2406, 2450], 'wilds-crater', async g => {
    const B = planks(g), Z = B.z1 + 26;   // offsets from the far end of the bridge
    const s = g.hero('shrek:helmet', at(0, Z - 36, 0)), f = g.add('fiona', at(1.5, Z - 32, 0)), d = g.add('donkey', at(-1.2, Z - 31, 0));
    const D = dragon(g, [0, 30, Z - 70, 0], { pose: 'fly' });
    g.prop('plank').show(false);
    g.music('escape', { energy: 1 });
    const way = [at(0, Z - 36), at(0, Z - 26), ...B.path(1, 0, 0, 12), at(0, 32)];
    let stop = convoy(g, way, [d, f], { ahead: true, gap: 4 });
    await film(g, async () => {
      g.cam.shot({ from: [6, 3, Z - 22], at: [0, 12, Z - 50], fov: 55 });
      g.sound('wings'); await prowl(g, D, [0, 16, Z - 52], { dur: 1.5, pose: 'fly' });
      await bellow(g, D, { dur: 1.4, open: true });
    });
    await g.reach(B(0.8), { text: 'Get across the bridge!', r: 3 });
    await film(g, async () => {
      g.cam.shot({ from: [14, 6, Z - 6], at: [0, 2, Z - 24], fov: 55 });
      await breathe(g, D, B(0.97), 1.2, { scale: 1.5 });
      bridge(g, 'burn', 0.97, { speed: 1.6, r: 2 }); g.sound('ignite');
      g.cam.frame(d, 'medium'); await g.say('bridge.1');
    });
    stop();
    await dodgeRun(g, B.path(0.8, 0.8 - B.m(20)), { kind: 'fire', count: 6, lane: 0.6, gap: 1.1, size: [0.6, 1.2, 0.6], text: 'Outrun the flames! Dodge with {move}', label: 'Across', warnSound: 'fire_whoosh',
      cam: () => chase(g, s, { back: 5, up: 3.2, ahead: 4, side: 1 }),
      onUpdate: (st, g) => { const u = B.u(s.pos); d.pos = B(u - B.m(5), -0.4); f.pos = B(u - B.m(3.5), 0.4); d.speed = f.speed = s.speed; d.yaw = f.yaw = 0; } });
    await film(g, async () => {
      laden(s, f, d);
      sideCam(g, s, s, { d: 6, up: 1.8, z: 3, blend: 0 });
      await g.say('bridge.2');
      g.sound('wood_crack'); g.sound('chain'); bridge(g, 'drop', 0.4, { shed: 0.1, wall: 2.5 }); g.world.toggle('bridge', false);
      // The near half swings down against the cliff with everyone clinging on.
      const rope = tether(g, 'hang', [0, 0, 24], s.eye, { r: 0.08, sag: 0 }), L = 16;
      s.mode = 'fixed'; s.yaw = 0; g.sound('whoosh_big');
      await g.tween(1.8, u => { const a = mix(1.45, 0.55, u); s.pos = [0, -Math.cos(a) * L, 24 - Math.sin(a) * L]; rope.pos = P(g, s, 0, 2.2, 0); }, 'in');
      thud(g, s, 2); g.sound('wood_break');
      g.removeProp(rope);
    });
    // Climb.
    const hang = tether(g, 'hang', [0, 0, 24], P(g, s, 0, 2, 0), { r: 0.08, sag: 0 }), y0 = s.pos[1], z0 = s.pos[2];
    await here(g, () => g.games.tug({ text: 'Climb the dangling bridge! Tap {use}', label: 'Climb', button: 'Climb', sound: 'creak', start: 0.1, pull: 0.06,
      onUpdate: st => { s.pos = [0, mix(y0, -3, st.p), mix(z0, 21.5, st.p)]; hang.pos = P(g, s, 0, 2.2, 0); } }),
      { cam: () => chase(g, s, { yaw: 0, side: 3, back: 5, up: 1, ahead: 0, look: 1.5 }) });
    g.removeProp(hang);
    await film(g, async () => {
      g.cam.shot({ from: [5, 2, 34], at: [0, 1, 26], fov: 50 });
      await g.arc(s, at(0, 28), 0.8, { height: 1.5, walk: true }); thud(g, s); unload(g, s, f, d);
      // Dragon lunges and is jerked back by her chain.
      const chain = tether(g, 'leash', [0, 4, Z - 44], D.chest, { kind: 'chain', r: 0.2, sag: 1 });
      const follow_ = g.every(() => { chain.pos = D.at(0, 4.5, 2); });
      g.cam.shot({ from: [8, 4, 34], at: [0, 12, -20], fov: 55 });
      g.sound('dragon_roar'); g.sound('wings');
      await prowl(g, D, [0, 12, -8], { dur: 1.6, pose: 'fly', ease: 'in' });
      g.sound('chain'); g.sound('clang'); g.shake(0.5); D.play('hit_big');
      await prowl(g, D, [0, 0, Z - 34], { dur: 1.4, pose: 'fall' });
      D.pose(null); D.play('touchdown'); impact(g, D, { sound: 'crash_body', fx: 'dust', scale: 5, shake: 0.4 });
      g.music('tender', { energy: 0.3 });
      D.look(d); D.play('whimper'); g.sound('dragon_whimper');
      await g.cam.shot({ from: [10, 6, Z - 14], at: [0, 6, Z - 30], fov: 45, dur: 2.5, to: { from: [8, 6, Z - 18] } });
      d.turn(D, true); g.cam.frame(d, 'medium');
      await g.say('after.1');
      follow_();
    });
  }),
]);
