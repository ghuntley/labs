// 23. Showtime
import lines from './lines/showtime.js';
import * as Q from './play/lib.js';
import { crank, dodge, charge } from './play/games.js';
import { spotlight, parade } from './play/show.js';
import { at, shackle, crowd, house, spot, spot2, gallery, flat, rise, dim, arena, horde, inTower, windowShot, braid, towerAt, houseAt, SILL, GAL, floor, MARK, IRONS, prisoner, cherubs, dronkeys, dragon, wide, audience, group, LADIES, CRITTERS, CLAM, TRAP, TOWER } from './play/stage.js';
const { talk, scene, shot, chat, span, thing, up, ctl } = Q;

const CH = at(-1.6, 3, 2.3);   // where Charming menaces Shrek
const mount = (rider, horse) => rider.attach(horse, [0, 1.5, -0.1], { base: 'ride', socket: 'seat' });
const seated = (g, id, cast, m, o) => Q.sit(Q.hold(g.spawn(id, cast, m, o)));
const chorus = (g, spots, base = 'dance') => { const l = g.extras('chorus', ['tree:plain', 'dwarf:evil', 'pirate:deckhand', 'dwarf:evil', 'tree:plain', 'knight:evil'], spots, { base }); l[0].data.voice = 'chorus'; return l; };
const CHORUS = [at(-3.5, -7.5, 0.2), at(-1.2, -6.5, 0), at(0.8, -8, 0), at(2.6, -6.8, -0.1), at(4.2, -8.5, -0.3), at(-0.2, -5, 0)];
const vanish = (g, a) => { g.fx('smoke_puff', { pos: a.chest }); a.remove(); };
const WINGS = [at(-9, 1), at(9, 1), at(-8, 5), at(8, 5), at(-4, -3)];

// One round of heckling. A good line wins the house; a bad one dies in silence.
async function heckle(g, n, shrek, ch) {
  Q.frame(g, shrek, 'close', { from: ch, dur: 6, push: 0.08 }); shrek.look(ch);
  const good = await Q.pick(g, `h${n}a.1`, `h${n}b.1`, { prompt: 'Heckle him!', limit: 9, flip: n === 2 });
  if (good) {
    g.vars.laughs++; g.score(200, 'heckle'); g.sfx('rimshot', { vol: 0.5 });
    house(g, 'cheer', 'laugh_crowd', 3, 0.9); shrek.emote('smirk'); ch.emote('surprise'); ch.anim('recoil');
    g.meter('The house is with you', g.vars.laughs / 3);
    shot(g, ...audience(n % 2 ? 5 : -5)); await Q.pause(g, 1.4);
    ch.emote('angry'); g.fx('anger', { actor: ch });
  } else {
    g.meter('The house is with you', Math.max(0.05, g.vars.laughs / 3));
    shot(g, ...audience()); g.sfx('cough', { vol: 0.7 }); await Q.pause(g, 1.3);
    Q.frame(g, ch, 'medium', { from: shrek }); ch.anim('laugh'); shrek.emote('sheepish'); await Q.pause(g, 1);
  }
  shrek.look(null);
  return good;
}
// Charming shows off with his sword while Shrek shuffles in his chains.
async function flourish(g, shrek, ch, n) {
  g.control('none');
  // Seen from behind Shrek, so left and right on screen match.
  const c = at(1.5, 0.5, 0); shrek.place(c); shrek.pose('fight_idle');
  ch.place(at(1.5, 4, Q.N)); ch.pose('fight_idle');
  shot(g, [1.5, 4.6, -5.5], [1.5, 1, 2.5], { fov: 55, aperture: 0, tall: 1 });
  await dodge(g, { text: 'Shuffle out of the way of his flourishes', at: c, yaw: Q.S, n, gap: 1.2, warn: 1.2, warnSfx: 'sword_draw', good: 'Missed me!', bad: 'Poked!', count: 'Dodged', quiet: true,
    spawn: (g, h) => { h.x0 = ch.pos[0]; ch.anim('windup', { hold: true }); return Q.marker(g, h.pos, 0.7); },
    move: (g, h, u) => { h.obj.data.u = u; if (!h.hit) ch.pos = [Q.lerp(h.x0, h.pos[0], Q.smooth(Math.min(1, u * 1.6))), 0, 4.2 - Q.easeIn(u) * 2]; },
    strike: (g, h, hit) => { ch.anim(h.i % 2 ? 'thrust' : 'overhead', { dur: 0.4 }); g.sfx('swish'); g.fx('slash', { pos: up(h.pos, 1.3) }); if (!hit) { g.sfx('laugh_crowd', { vol: 0.25 }); } else g.sfx('gasp', { vol: 0.5 }); } });
  ch.pose('idle'); ch.stopAnim(); shrek.place(MARK); shrek.pose(IRONS.base); ch.place(CH);
}

export default {
  id: 'showtime', lines, sets: ['q-theatre'], vars: { laughs: 0 },
  cast: ['shrek:chained', 'charming:stage', 'rapunzel:queen', 'rapunzel:bald', 'rumple', 'raul', 'mabel', 'hook', 'horse:chauncey', 'dwarf:cherub', 'dwarf:evil', 'tree:plain', 'pirate:deckhand', 'pirate:burly', 'knight:evil', 'witch:hag', 'witch:crone', 'townsman:fan', 'townswoman:noble', 'dragon', 'dronkey:coco', 'dronkey:peanut', 'dronkey:bananas', 'fiona:battle', 'puss:swapped', 'donkey:swapped', 'pinocchio:strings', 'cyclops:stage', 'evilqueen', ...LADIES, ...CRITTERS],
  beats: [
    // ------------------------------------------------------------ Rumple runs the show from the gallery
    { id: 'curtain', title: 'Curtain up', film: [4255, 4291], set: 'q-theatre', async run(g) {
      const rumple = g.hero('rumple', GAL(-6.5, 0), { noFight: true, noJump: true, held: 'script', cam: { dist: 4.5 } });
      const rap = inTower(g); braid(g);
      const choir = chorus(g, CHORUS, 'idle');
      const ch = cherubs(g, 17);
      const raul = seated(g, 'raul', 'raul', 'seat');
      const knight = seated(g, 'fanK', 'knight:evil', 'seat2', { held: 'torch' });
      const winch = thing(g, 'winch', GAL(-2, Q.E, -0.5), { size: [1.2, 1, 0.8], data: { hero: 'winch' } });
      dim(g, 0.45, 0);
      g.music('showtune', { level: 0.5 }); g.ambience('audience');
      await Q.opening(g, 'intro.1', [5, 8.5, 42], [0, 8, -4], [0, 5, 29], { fov: 40, look2: [0, 7, -4], during: () => { g.after(0.5, () => { g.sfx('drumroll', { vol: 0.5 }); dim(g, 0.25, 3); }); } });
      g.banner('Rumpelstiltskin', 'Stage manager, against all advice', 2.4);
      g.coinLine(GAL(-5), GAL(2.5), 6);
      g.secret('rafters', GAL(-8.3, 0, -0.6));
      await Q.act(g, GAL(3.6), 'Grab the spotlight', { text: 'Get to the spotlight at the end of the gallery', r: 1.6 });
      rumple.place(GAL(3.4, 1.2)); rumple.hold(null);
      const onGal = [[-12.6, 10.9, 2.2], [-15.4, 9.9, 3.5], { fov: 42 }];
      await scene(g, async () => { await talk(g, 'cue.1', { 1: { shot: onGal, anim: 'point', look: false } }); });

      // Find the star in the dark.
      dim(g, 1, 0.6); shot(g, [2, 6, 17], [-5, 5, -4], { fov: 50, aperture: 0, tall: 1.1 });
      g.sfx('lever'); ctl(g, { snapSpot: true });
      await spotlight(g, { text: 'Find Rapunzel with the spotlight', label: 'Spotlight', from: [0.5, -0.4], hold: 1.2, good: 'Found her!', quiet: true,
        targets: [{ at: rap }], aim: p => gallery(g, p) });
      ctl(g, { snapSpot: false }); gallery(g, null); spot(g, rap); dim(g, 0.3, 2);
      rap.pose('sing'); for (const a of choir) a.pose('dance');
      await scene(g, async () => {
        await talk(g, span(g, 'song', 1, 2), {
          1: { shot: windowShot(3.6, 0.8), look: false, with: async () => { g.fx('music_notes', { actor: rap }); await g.wait(2.4); shot(g, ...windowShot(3.2, -0.6)); g.fx('petals', { pos: rap.top }); } },
          2: { shot: [[1.6, -0.1, 14.2], raul.eye, { fov: 38 }], look: false, with: () => { g.fx('tears', { actor: raul }); raul.emote('cry'); }, post: async () => {
            shot(g, [-1.2, 0.3, 15.2], up(knight.eye, 0.3), { fov: 45 }); knight.anim('wave'); g.emit('candle', { actor: knight, socket: 'handR' }); await Q.pause(g, 1.4);
          } },
        });
        await talk(g, 'song.3', { 3: { shot: onGal, anim: 'beckon', look: false } });
      });
      g.cam.follow({ dist: 4.5, yaw: Q.N, snap: true });
      await Q.act(g, winch, 'Work the winch', { text: 'Lower the cherubs', r: 1.8 });
      rumple.place(GAL(-0.9, Q.N, 0.2)); rumple.pose('tug');
      shot(g, [-4, 6, 13], [0, 11, -4], { fov: 55, aperture: 0, to: [-3, 5, 12], look2: [0, 7.5, -4], dur: 5 });
      await crank(g, { text: 'Crank the cherubs down', label: 'Lower', sfx: 'crank', onTick: (g, s) => { ch.st.y = Q.lerp(17, 6.5, Q.clamp(s.v)); }, onStep: (g, i) => { if (i % 6 === 0) g.sfx('squeak', { vol: 0.4 }); } });
      rumple.pose('idle'); g.fx('petals', { pos: [0, 7, -4], radius: 5 }); house(g, 'clap', 'applause', 2, 0.4);
      await Q.pause(g, 1);
    } },

    // ------------------------------------------------------------ Charming's big number
    { id: 'number', title: 'Upon my noble horse', film: [4291, 4336], set: 'q-theatre', async run(g) {
      const rap = inTower(g); braid(g); spot(g, rap);
      const ch = cherubs(g, 7);
      const clam = g.prop('clam'); clam.set({ visible: true, pos: [CLAM[0], -4, CLAM[1]], state: 0 });
      const horse = Q.hold(g.spawn('horse', 'horse:chauncey', 'clamIn', { name: 'Chauncey', visible: false }));
      const prince = g.hero('charming:stage', 'clamIn', { control: 'none', held: 'sword' }); mount(prince, horse); prince.show(false);
      g.music('showtune', { level: 0.8 }); dim(g, 0.25, 0);
      await scene(g, async () => {
        shot(g, [3, 4, 16], [CLAM[0], 3, CLAM[1]], { fov: 50, aperture: 0 });
        spot2(g, [CLAM[0], 2, CLAM[1]], '#ffd0e8'); g.sfx('drumroll'); g.sfx('crank');
        g.fx('smoke_puff', { pos: [CLAM[0], 0.5, CLAM[1]], scale: 4 });
        await clam.to({ pos: [CLAM[0], 0, CLAM[1]] }, 1.6, Q.easeOut);
        horse.show(true); prince.show(true); g.sfx('harp'); g.fx('sparkle', { pos: [CLAM[0], 3, CLAM[1]], radius: 4, scale: 2 });
        await clam.to({ state: 1 }, 1.2, Q.backOut);
        ctl(g, { petals: true }); spot2(g, prince); horse.anim('rear_up'); g.sfx('neigh');
        await talk(g, 'song.4', { 4: { shot: [[2.5, 3.6, 10.5], [CLAM[0], 3.4, CLAM[1]], { fov: 45, to: [3, 3.8, 8.5] }], look: false, anim: 'present', with: async () => { await g.wait(3); Q.frame(g, prince, 'medium', { dur: 3, angle: 0.5 }); prince.anim('hair_flip'); } } });
        house(g, 'clap', 'applause', 2, 0.5);
        shot(g, [0, 3, 13], [3, 2, 2], { fov: 50 });
        await g.leap(horse, at(2.5, 3.5, Q.W), 0.9, { arc: 1.5, stay: true }); horse.yaw = Q.W; g.fx('land_dust', { pos: [...horse.pos], scale: 1.5 }); g.sfx('land_heavy');
        clam.to({ state: 0 }, 0.6); clam.to({ pos: [CLAM[0], -7, CLAM[1]] }, 1.4).then(() => clam.show(false));
        await Q.pause(g, 0.8);
      });
      ctl(g, { petals: false }); ch.to(16, 3);
      g.banner('Prince Charming', 'Star, writer and director', 2.2);

      // The heroic journey: gallop on the spot while the scenery rolls past.
      const C = [2.5, 0, 3]; horse.place([...C, Q.W]); prince.pose('ride_gallop');
      let land = 'dunes';
      const back = [0, 1, 2, 3, 4].map(i => ({ i, x: -16 + i * 8, p: flat(g, 'dunes', -16 + i * 8, -1.5 - (i % 2) * 0.6, 0, 0.9) }));
      const fore = [0, 1, 2, 3].map(i => ({ i, x: -15 + i * 10, p: flat(g, 'dunes', -15 + i * 10, 0.5, 0, 0.5) }));
      const sun = flat(g, 'sun', -3, -3, 0, 0.7, { y: 4 });
      const swap = (f, s, z) => { f.p.remove(); f.p = flat(g, land, f.x, z, 0, s); };
      const roll = (list, k, s, z) => { for (const f of list) { f.x += k; if (f.x > 20) { f.x -= 40; if (f.p.data.make !== 'flat_' + land) swap(f, s, z(f)); } f.p.pos[0] = f.x; f.p.pos[1] = land === 'waves' ? Math.sin(g.time * 3 + f.i) * 0.15 : 0; } };
      ctl(g, { wash: '#ffb060' }); dim(g, 0.5, 1);
      const choir = chorus(g, [at(-4, -6, 0.3), at(-1.5, -7), at(1, -6.5), at(3.5, -7, -0.3)], 'dance');
      const cut = (kind, o = {}) => ({ kind: 'slash', ...o, make: (g, h) => flat(g, kind, h.pos[0], h.pos[2], 0, o.s || 1.1, { y: o.y || 0 }),
        move: (g, h) => { h.obj.pos[1] = (o.y || 0) + (o.y ? Math.sin(g.time * 5) * 0.3 : 0); },
        done: (g, h, ok) => { if (!ok) return; g.fx('splinters', { pos: h.obj.center }); g.fx('confetti', { pos: h.obj.center }); g.sfx('wood_break', { vol: 0.6 }); h.obj.remove(); h.state = 'gone'; } });
      const hurdle = (kind, o = {}) => ({ kind: 'hop', ...o, make: (g, h) => flat(g, kind, h.pos[0], h.pos[2], 0, 0.8),
        done: (g, h, ok) => { if (ok) return; g.fx(kind === 'wave' ? 'splash' : 'splinters', { pos: h.obj.center }); g.sfx(kind === 'wave' ? 'splash' : 'wood_break'); h.obj.remove(); h.state = 'gone'; } });
      const serpent = (o = {}) => ({ kind: 'slash', up: 4.2, ...o, make: (g, h) => { h.head = thing(g, 'stage/serpenthead', h.pos, { data: { s: 1.3 } }); return thing(g, 'stage/serpent', h.pos, { data: { s: 1.2 } }); },
        move: (g, h, dt) => { if (!h.v) h.head.pos = up(h.pos, 2.9, 1.45); else { h.v[1] -= 14 * dt; for (let j = 0; j < 3; j++) h.head.pos[j] += h.v[j] * dt; h.head.rot[2] += dt * 8; if (h.head.pos[1] < 0.3) { h.head.pos[1] = 0.3; h.v = [0, 0, 0]; } } h.head.visible = h.obj.visible; if (h.ahead < -13) h.head.remove(); },
        done: (g, h, ok) => { if (!ok) return; h.v = [3, 7, 2]; g.fx('confetti', { pos: [...h.head.pos] }); g.sfx('squeaky'); g.sfx('pop'); } });
      if (g.aspect < 1) shot(g, [10, 4.2, 8.5], [0.8, 1.2, 3.2], { fov: 55, aperture: 0, tall: 1 }); else shot(g, [0, 1.6, 12.5], [0, 0.9, 3], { fov: 48, aperture: 0 });
      g.sfx('gallop');
      await parade(g, { text: 'Gallop heroically through the scenery', body: horse, at: C, yaw: Q.W, label: 'Slash', jumpLabel: 'Leap', count: 'Heroics',
        scroll: (g, d, dd) => { roll(back, dd * 0.6, 0.9, f => -1.5 - (f.i % 2) * 0.6); roll(fore, dd * 0.85, 0.5, () => 0.5); },
        onSlash: () => prince.anim(g.rand() < 0.5 ? 'slash' : 'slash2', { dur: 0.35, upper: true }),
        onHop: () => g.sfx('neigh', { vol: 0.25, rate: 1.2 }),
        items: [
          cut('griffin', { y: 1.2, up: 4.4, cue: () => chat(g, 'song.5') }),
          hurdle('cactus', { gap: 1.3 }), hurdle('cactus'), cut('griffin', { y: 1.2, up: 4.4 }),
          hurdle('wave', { gap: 1.8, cue: () => { land = 'waves'; ctl(g, { wash: '#70a0ff' }); sun.to({ pos: [-3, 22, -3] }, 2); for (const f of back) { g.fx('smoke_puff', { pos: f.p.center }); swap(f, 0.9, -1.5 - (f.i % 2) * 0.6); } for (const f of fore) swap(f, 0.5, 0.5); g.sfx('splash_big', { vol: 0.5 }); chat(g, 'song.6', { before: () => Q.react(choir, 'cheer_once') }); } }),
          serpent({ gap: 1.3 }), hurdle('wave'), serpent(),
          cut('deer', { gap: 1.8, s: 1.2, cue: () => { land = 'hills'; ctl(g, { wash: '#c0ffa0' }); for (const f of back) { g.fx('leaves', { pos: f.p.center, scale: 2 }); swap(f, 0.9, -1.5 - (f.i % 2) * 0.6); } for (const f of fore) swap(f, 0.5, 0.5); g.sfx('tweet'); } }),
          cut('deer', { s: 1.2 }),
        ] });
      for (const p of [...g.props.values()]) if (p.data.make === 'serpenthead') p.remove();
      await Q.spoken(g);

      await scene(g, async () => {
        await Q.blink(g, () => {
          for (const f of [...back, ...fore]) f.p.remove(); sun.remove(); ctl(g, { wash: '' }); dim(g, 0.25, 0);
          Q.free(prince); prince.place(at(-3.5, 1.5, -1.8)); Q.free(horse); horse.place(at(4, 0, Q.E)); horse.run(at(20, 0), { speed: 8 }).then(() => horse.remove());
        });
        prince.turn(-0.6, true);
        await talk(g, 'song.7', { 7: { shot: [prince.at(0.8, 1.5, 3.4), prince.at(0, 1.5, 0), { fov: 42 }], look: false, anim: 'present' } });
        prince.stop(); prince.place([...towerAt(4.6), TOWER[2] + 0.5]); prince.pose('idle'); prince.anim('pose_hero');
        g.fx('sparkle', { pos: prince.chest, radius: 3 }); g.sfx('cymbal', { vol: 0.6 });
        shot(g, towerAt(12, 2.5, 3), towerAt(2.5, 4), { fov: 50 }); await Q.pause(g, 1.5);
      });
    } },

    // ------------------------------------------------------------ enter the beast
    { id: 'beast', title: 'Enter the beast', film: [4336, 4377], set: 'q-theatre', async run(g) {
      const rumple = g.hero('rumple', at(-16.5, -2.2, Q.W), { noFight: true, noJump: true, held: 'script', cam: { dist: 5 } });
      const rap = inTower(g); braid(g);
      const prince = g.spawn('charming', 'charming:stage', [...towerAt(5), 0.9], { held: 'sword' });
      const mabel = g.spawn('mabel', at(-18.5, -3, 1.2), { held: 'megaphone', face: 'bored' });
      const witches = g.extras('w', ['witch:hag', 'witch:crone'], [at(-21.8, -6, Q.E), at(-20, -7.8, 0)], { base: 'push' });
      const dwarf = g.spawn('dw', 'dwarf:evil', at(-22.6, 1, Q.E));
      const shrek = g.spawn('shrek', 'shrek:chained', 'trap', { visible: false });
      g.music('showtune', { level: 0.3 }); g.ambience('backstage');
      Q.smashables(g, [at(-22.5, -2.5), at(-18, 5.5)], ['crate', 'vase']);
      Q.extra(g, at(-22, 4), 'Read the prompt sheet', () => Q.note(g, 'Act Three', 'Ogre rises. Ogre roars.\nOgre loses.\n(Do not let the ogre improvise.)', 3.5));
      await scene(g, async () => {
        rumple.turn(mabel, true); rumple.anim('point');
        await talk(g, 'beast.1', { 1: { shot: [[-15.6, 1.9, -1.2], [-18.5, 1.5, -3], { fov: 42 }], look: false, anim: 'sigh', post: () => { mabel.place(at(-22.5, -8.5, 1.2)); } } });
      });
      await Q.act(g, at(-20.5, -1.2), 'Pump the bellows', { text: 'Fire up the smoke machine', r: 2.4 });
      rumple.hold(null); rumple.place(at(-20.5, -1, 0));
      shot(g, [-17.5, 2.8, 4.5], [-20.5, 1, 0.3], { fov: 50, also: rumple, tall: 1 });
      await g.game('mash', { text: 'Pump the bellows', label: 'Pump', count: 12, sfx: 'wind_gust', anim: 'shove', quiet: true, onStep: (g, i) => { if (i % 3 === 0) { g.fx('smoke_puff', { pos: [-18.5, 1.1, 1], scale: 1.5 }); dwarf.anim('shove'); } } });
      Q.unfollow(g);
      await Q.act(g, 'capstan', 'Turn the capstan', { text: 'Hoist the ogre up through the trapdoor', r: 2.4 });
      rumple.place('capstan'); rumple.pose('push');
      shot(g, [-22.8, 3.4, -2.4], [-19.8, 1, -6], { fov: 55, tall: 1 });
      await crank(g, { text: 'Hoist the ogre', label: 'Hoist', sfx: 'chain', onStep: (g, i) => { if (i % 4 === 0) for (const w of witches) w.boing(0.3); } });
      rumple.pose('idle');

      const fans = g.extras('fan', 'townsman:fan', [floor(-1, 14.1, Q.N), floor(0, 14.3, Q.N), floor(1, 14.1, Q.N)], { visible: false });
      const noble = seated(g, 'noble', 'townswoman:noble', 'seat3', { held: 'goblet' });
      await scene(g, async () => {
        g.ambience('audience'); g.music('showdown', { level: 0.6 }); dim(g, 0.5, 0.5);
        prince.place(at(-5, 2, 1.2));
        shot(g, [1.5, 2.5, 13], [1.5, 4.5, -4], { fov: 55, aperture: 0 });
        g.flash(0.6, [1, 0.6, 0.3]); g.sfx('thunder'); g.sfx('fire_ignite'); ctl(g, { flares: 1, shade: 1 });
        g.emit('fog', { pos: [TRAP[0], 0, TRAP[1]], size: [10, 1.5, 6], dur: 4, opacity: 0.5, color: '#a89890' });
        await Q.pause(g, 1.2);
        await rise(g, shrek, { dur: 2.2 });
        ctl(g, { shade: 0, flares: 0 }); dim(g, 0.15, 1); spot(g, shrek);
        g.possess(shrek, { control: 'none' });
        await Q.go(shrek, MARK, { speed: 1.8, timeout: 3 });
        shackle(g, shrek, IRONS); g.sfx('chain');
        shrek.anim('look_around');
        // The fans.
        for (const f of fans) { f.show(true); f.pose('cheer'); }
        shot(g, [0.5, 0.6, 10.5], [0, -0.3, 14.2], { fov: 50 }); house(g, 'cheer', 'cheer', 1.5, 0.8); await Q.pause(g, 1.2);
        g.sfx('arrow'); g.sfx('thud', { delay: 0.2 }); fans[1].anim('hit'); for (const f of fans) { f.pose('cower'); f.emote('fear'); }
        crowd(g, 'sit'); await Q.pause(g, 0.9); for (const f of fans) f.remove();

        const dancers = g.extras('d', ['pirate:deckhand', 'knight:evil'], [at(-14, -1), at(14, -1), at(-14, 3), at(14, 3)]);
        dancers.forEach((d, i) => d.run(at([-8, 7, -9.5, 9][i], [-2, -1.5, 4.5, 4][i], i % 2 ? -0.5 : 0.5), { timeout: 3 }).then(() => d.pose('dance')));
        prince.place(at(-3, 3, 2)); prince.walk(CH, { gait: 'strut', speed: 1.2 });
        await talk(g, span(g, 'beast', 2), {
          2: { shot: [[1.5, 1.8, 6.5], prince, { fov: 40 }], to: shrek, anim: 'point' },
          3: { shot: windowShot(4), look: false, anim: 'plead' },
          4: { shot: [[-3.5, 1, 6.5], [-1.6, 1.6, 3], { fov: 45, push: 0.15 }], look: false, anim: 'draw', pre: () => prince.place(at(-1.6, 3, -0.5)), with: async () => {
            await g.wait(1.8); Q.flourish(g, 'high_note', { actor: prince, radius: 10 }); shrek.emote('pain'); shrek.anim('recoil');
            await g.wait(1.2); shot(g, [2.2, 0.2, 14], up(noble.eye, -0.2), { fov: 42 });
            noble.hold(null); g.fx('shatter', { pos: noble.at(0.3, 1, 0.4), scale: 0.5 }); g.fx('shatter', { pos: [-4, 0, 18], scale: 0.5 }); g.sfx('glass_break'); noble.anim('gasp');
          } },
          5: { shot: [[-2.4, 1.4, 6.4], [2.2, 1.4, 0.9], { fov: 30, subject: shrek, also: shrek }], look: false, pre: () => { shrek.emote('bored'); prince.place(at(3.3, 1.3, -1.5)); }, post: () => prince.place(CH) },
        });
      });
    } },

    // ------------------------------------------------------------ heckling
    { id: 'heckle', title: 'Tough crowd', film: [4377, 4437], set: 'q-theatre', async run(g) {
      g.vars.laughs = 0;
      const shrek = prisoner(g), prince = g.spawn('charming', 'charming:stage', CH, { held: 'sword' });
      inTower(g); braid(g);
      const hook = g.spawn('hook', at(7, -1, -1));
      const rumple = Q.hold(g.spawn('rumple', [TRAP[0] - 0.6, -1.4, TRAP[1]], { visible: false, held: 'script' }));
      const extras = g.extras('x', ['pirate:deckhand', 'knight:evil', 'dwarf:evil'], [at(5, -3.5, -0.6), at(8.5, 2, -1.2), at(-6, -0.5, 0.8)], { base: 'fight_idle' });
      spot(g, shrek); spot2(g, prince); g.music('showtune', { level: 0.35 });
      g.meter('The house is with you', 0.03);
      await scene(g, async () => {
        await talk(g, 'heckle1.1', { 1: { cam: 'medium', to: shrek, anim: 'thrust' } });
        await heckle(g, 1, shrek, prince);
      });
      await flourish(g, shrek, prince, 3);
      g.meter('The house is with you', Math.max(0.03, g.vars.laughs / 3));
      await scene(g, async () => {
        // The prompter.
        const hatch = thing(g, 'hatch', at(-3.6, 4.2)); prince.place(at(-2.4, 3.8, -1.2)); rumple.place([-3.6, -1.4, 4.2, 1.2]); rumple.show(true); g.sfx('trapdoor', { vol: 0.5 });
        await g.tween(0.4, u => { rumple.pos[1] = -1.4 + u * 0.95; });
        await talk(g, 'h2', {
          1: { shot: [[-2.6, 1.3, 7.4], [-3.1, 0.9, 4], { fov: 45 }], to: prince, post: () => { g.tween(0.3, u => { rumple.pos[1] = -0.45 - u * 1.2; }).then(() => { rumple.show(false); hatch.remove(); }); } },
          2: { cam: 'medium', to: shrek, anim: 'present', pre: () => prince.place(CH) },
        });
        await heckle(g, 2, shrek, prince);
      });
      await flourish(g, shrek, prince, 4);
      g.meter('The house is with you', Math.max(0.03, g.vars.laughs / 3));
      await scene(g, async () => {
        prince.place(at(-0.2, 1.9, 2.2));
        await talk(g, 'h3.1', { 1: { shot: [[-1.5, 2, 6], [0.6, 1.6, 1.2], { fov: 42 }], to: shrek, anim: 'stomp' } });
        if (await heckle(g, 3, shrek, prince)) await talk(g, 'h3a.2', { 2: { cam: 'medium', front: true, anim: 'laugh', look: false, react: extras.map((e, i) => [e, 'laugh', 'laugh', 0.3 + i * 0.2]) } });
        else { hook.anim('shrug'); }
        g.meter(null);
        g.music('none'); crowd(g, 'sit');
        await talk(g, 'rage', {
          1: { cam: 'close', front: true, look: false, anim: 'roar', pre: () => prince.place(at(-2, 3.5, 0.3)), with: () => { g.shake(0.4); g.sfx('impact_cine', { vol: 0.6 }); } },
          2: { shot: [[2.2, 2.6, 2.6], [-1.5, 1.6, 3], { fov: 40, push: 0.15 }], to: shrek, pre: () => { prince.place(at(-1.5, 3, 2.2)); g.music('villain', { level: 0.6 }); dim(g, 0.35, 2); ctl(g, { wash: '#ff6050' }); } },
        });
        prince.anim('windup_heavy', { hold: true }); g.sfx('sword_draw');
        shot(g, [0, 0.8, 7], [-0.5, 1.8, 2], { fov: 45 }); await Q.pause(g, 1.2);
      });
    } },

    // ------------------------------------------------------------ the cavalry
    { id: 'rescue', title: 'Bratwurst attack', film: [4437, 4483], set: 'q-theatre', async run(g) {
      const shrek = prisoner(g, MARK, { npc: true });
      const prince = g.spawn('charming', 'charming:stage', at(-1.5, 3, 2.2), { held: 'sword' }); prince.anim('windup_heavy', { hold: true });
      const rap = inTower(g); const hair = braid(g);
      const dr = dragon(g, [-6, 16, 26, Q.N], { base: 'hover', scale: 0.65 });
      dim(g, 0.3, 0); ctl(g, { wash: '#ff6050' }); spot(g, prince); g.music('villain', { level: 0.7 });

      // Dragon strikes first.
      const pig = g.hero('pig:horst', floor(0, 34, Q.N), { id: 'horst', name: 'Horst', data: { voice: 'pig' }, control: 'none' });
      const pigs = [pig, g.spawn('dieter', 'pig:dieter', floor(-1, 36, Q.N)), g.spawn('heimie', 'pig:heimie', floor(1, 36, Q.N))];
      shot(g, [3, 1.5, 9], [-1.5, 3, 2], { fov: 55, aperture: 0 });
      g.objective('Dragon is overhead!'); g.sfx('wings'); g.sfx('dragon_roar', { vol: 0.4 }); await Q.pause(g, 1.2);
      await Q.mustQte(g, 'Dragon, fire!', { action: 'attack', slow: 0.3 });
      g.objective('');
      await scene(g, async () => {
        const blade = prince.at(0.3, 2.2, 0.3);
        shot(g, [4, 2, -3], [-2, 5, 8], { fov: 60, aperture: 0 });
        g.fx('fireball', { pos: dr.eye, to: blade, speed: 40, scale: 1.5 }); g.sfx('fire_whoosh');
        await Q.pause(g, 0.7);
        prince.hold(null); prince.anim('recoil'); prince.emote('fear'); g.fx('flame_puff', { pos: blade, scale: 1.5 }); g.fx('sparks', { pos: blade, scale: 2 }); g.sfx('sizzle'); g.flash(0.5, [1, 0.6, 0.2]);
        dim(g, 0, 1); ctl(g, { wash: '' }); spot(g, null); g.music('heroic', { level: 0.9 });
        dronkeys(g, [0, 17, 16], 9);
        const dh = dr.height; dr.place([7, 13, 14, Q.W]); dr.pose('fly'); dr.anim('breathe_fire'); Q.glide(g, dr, [[3, 13.3, 13.5], [-8, 15, 13], [-20, 20, 24]], 4, { stay: true });
        shot(g, [0, 13 - dh * 0.5, 14 - dh * 3], [3, 13 + dh * 0.7, 14], { fov: 50, aperture: 0, to: [-4, 13 - dh * 0.4, 14 - dh * 3], look2: [-6, 14.5 + dh * 0.7, 13.5], dur: 2.2, linear: true, light: false });
        g.fx('fire_breath', { actor: dr, dir: [-1, 0.1, 0], scale: 1.6, range: dh * 1.6, dur: 1.8 }); g.sfx('dragon_roar'); g.sfx('fire_breath'); g.sfx('gasp', { delay: 0.5 });
        await Q.pause(g, 2);
        await talk(g, 'rescue.1', { 1: { shot: [[1.2, -0.3, 29.5], [0, -0.9, 34], { fov: 45 }], look: false, anim: 'fist_pump', with: () => { spot2(g, [0, -1, 34]); pigs.slice(1).forEach(p => p.anim('cheer_once')); }, post: () => spot2(g, null) } });
      });
      // Roll down the aisle.
      g.banner('The Three Pigs', 'Bratwurst attack!', 2);
      pigs.forEach((p, i) => p.place(floor([0, -0.9, 0.9][i], 36 + (i ? 1.5 : 0), Q.N)));
      const guards = [0, 1, 2].map(i => g.spawn('ag' + i, 'knight:evil', floor(i % 2 ? 0.8 : -0.8, 30 - i * 5.5, 0), { held: 'halberd', solid: false }));
      await g.game('ride', { text: 'Bowl down the aisle!', path: [floor(0, 36), floor(0, 28), floor(0, 20), floor(0, 14.5)], speed: 6, width: 1.3, anim: 'charge_run', camDist: 5, camHeight: 2.4, count: 'Momentum', label: 'Hop', coins: false, gate: 'ring', obstacle: 'barrel',
        layout: [{ u: 0.15, x: 0.8 }, { u: 0.4, x: -0.8 }, { u: 0.65, x: 0.8 }, { u: 0.9, x: 0 }],
        onTick: (g, s) => {
          pigs.slice(1).forEach((p, i) => { p.mode = 'fixed'; p.pos = [Q.clamp(pig.pos[0] + (i ? 0.8 : -0.8), -1.6, 1.6), pig.pos[1], pig.pos[2] + 1.3 + i * 0.6]; p.yaw = Q.N; p.speed = s.v; });
          for (const k of guards) if (!k.data.hit && k.pos[2] > pig.pos[2] - 0.3) { k.data.hit = true; Q.fling(g, k, [k.pos[0] * 6, 0.5, k.pos[2] - 2], { arc: 2, sfx: 'clang', stars: false }).then(() => vanish(g, k)); g.score(50, 'bowl'); }
        } });
      for (const k of guards) k.remove();
      for (const p of pigs) Q.free(p);

      const pin = g.spawn('pinocchio', 'pinocchio:strings', [-1, 16, 4], { mode: 'fixed', base: 'hang' });
      const strings = [-0.3, 0.3].map(x => Q.rope(g, [-1 + x, 20, 4], 'pinocchio', { kind: 'string', bo: [x, 0.9, 0], sag: 0 }));
      await scene(g, async () => {
        shot(g, [6, 3, 13], [0, 1, 6], { fov: 55, aperture: 0 });
        prince.place(at(-3, 2, 1.5));
        await g.all(pigs.map((p, i) => g.leap(p, at(-1.2 + i * 1.1 - 0.5, 3.6 + (i % 2) * 0.8), 1 + i * 0.15, { arc: 3.5, spin: 2 })));
        g.sfx('body_fall'); g.fx('land_dust', { pos: [0, 0, 4], scale: 2 });
        for (const p of pigs) { p.turn(prince, true); p.pose('fight_idle'); }
        g.tween(1, u => { pin.pos[1] = 16 * (1 - u); }, Q.easeOut).then(() => { for (const s of strings) s.remove(); pin.wear('plain'); Q.free(pin, 'fight_idle'); pin.anim('flurry'); });
        const wolf = g.spawn('wolf', 'wolf:plain', at(6, 4, -0.8));
        await Q.pause(g, 1.1);
        shot(g, [4, 1.6, 8], wolf.chest, { fov: 42 }); g.sfx('zip'); await Q.pause(g, 0.4);
        g.fx('smoke_puff', { pos: wolf.chest, scale: 1.2 }); wolf.wear('nightgown'); wolf.pose('fight_idle'); g.sfx('growl', { vol: 0.6 }); await Q.pause(g, 0.8);
      });

      // Gingy takes the hair.
      const gingy = g.hero('gingy', [...towerAt(2.1, SILL + 0.02, 0.3), TOWER[2]], { control: 'none', mode: 'fixed' });
      shot(g, ...windowShot(3.5, 1.2));
      g.banner('Gingy', 'Going down?', 1.6);
      await Q.pause(g, 0.8);
      await Q.mustQte(g, 'Grab the hair and jump!', { action: 'jump' });
      const line = Q.rope(g, towerAt(2, SILL + 0.5, 0.3), 'gingy', { kind: 'hair', w: 0.12, col: '#e8c060', sag: 0, bo: [0, 0.3, 0] });
      hair.remove();
      const top = towerAt(3, SILL, 0.3), bot = towerAt(4.2, 0.8, 0.3);
      shot(g, towerAt(12, 3, 4), towerAt(3, 3.3), { fov: 50, aperture: 0 });
      gingy.pose('hang'); g.sfx('slide_down');
      await g.tween(0.8, u => { gingy.pos = Q.mix3(top, bot, u); }, Q.easeIn);
      g.sfx('stretch'); g.sfx('boing');
      await g.tween(1.4, u => { gingy.pos = up(bot, Math.abs(Math.sin(u * 9)) * 2.5 * (1 - u)); }, Q.linear);
      shot(g, towerAt(8, 1.6, 2.5), towerAt(3, 2.6), { fov: 60, aperture: 0 });
      await charge(g, { text: 'Give it one good yank', label: 'Yank', good: 'Yoink!', quiet: true, onTick: (g, s) => { gingy.pos = up(bot, -s.v * 0.4); } });
      await scene(g, async () => {
        line.remove(); g.sfx('pop'); rap.wear('bald'); rap.emote('fear');
        Q.free(gingy); gingy.place([...towerAt(4.5), TOWER[2]]);
        const pile = thing(g, 'hairpile', up(towerAt(4.2, 0, -1.2), 6)); await pile.to({ pos: towerAt(4.2, 0, -1.2) }, 0.5, Q.easeIn); g.sfx('thud');
        gingy.anim('startle'); shot(g, towerAt(7, 0.8, 1), towerAt(4.3, 0.3, -0.5), { fov: 45 }); await Q.pause(g, 1);
        await talk(g, 'rescue.2', { 2: { shot: windowShot(3.5), look: false, anim: 'gasp', with: () => g.fx('tears', { actor: rap }) } });
        rap.pose('cry'); await g.tween(0.6, u => { rap.pos = Q.mix3(g.mark('window').slice(0, 3), towerAt(0.3, SILL - 2), u); }); rap.remove();
      });

      // Dragon lands with two passengers.
      const donkey = Q.swapped(g, 'donkey', [0, 20, 30], { held: 'rapier' }), puss = Q.swapped(g, 'puss', [0, 20, 30]);
      donkey.attach(dr, [0, 3.2, 0.5], { base: 'ride', socket: 'seat' }); puss.attach(dr, [0, 3, -0.8], { base: 'ride' });
      await scene(g, async () => {
        dr.place([0, 18, 30, Q.N]); dr.pose('fly');
        shot(g, [8, 3, 0], [0, 8, 14], { fov: 60, aperture: 0, track: dr });
        g.sfx('wings'); g.sfx('gasp');
        await Q.glide(g, dr, [[-2, 10, 14], [-1, 4, 2], [-1, 0, -7.5]], 2.6, { stay: true, ease: Q.easeOut });
        dr.yaw = 0.3; dr.pose('idle'); g.sfx('land_heavy'); g.shake(0.6); g.fx('land_dust', { pos: [...dr.pos], scale: 4 });
        pigs.forEach((p, i) => p.place(at(-4 + i, 5.5, -1))); g.actor('wolf').place(at(10, 1, -1)); prince.place(at(-8, 3, 1.2)); gingy.place(at(-6, 5));
        pin.place(at(4.6, 4.6, -1.4));
        await g.all([donkey, puss].map((a, i) => { a.attach(null); a.pose('idle'); return g.leap(a, at(i ? 7.4 : 5.6, i ? 3.6 : 4.6), 0.8 + i * 0.2, { arc: 1.5, clip: 'flip' }); }));
        for (const a of [donkey, puss]) { a.mode = 'ground'; a.turn(-0.2, true); }
        await talk(g, span(g, 'rescue', 3), {
          3: { shot: [[5.4, 0.5, 6.6], [5.6, 0.55, 4.6], { fov: 40 }], look: false, anim: 'draw' },
          4: { shot: [[6.6, 0.9, 7.4], [7.4, 1.1, 3.6], { fov: 42 }], look: false, anim: 'rear_up' },
          5: { shot: [[5.2, 0.9, 7.2], [5.2, 0.6, 4.6], { fov: 42 }], look: false, anim: 'twirl', post: () => { donkey.turn(pin, true); donkey.anim('slash'); g.sfx('swish'); g.fx('splinters', { pos: pin.chest, scale: 0.4 }); } },
          6: { shot: [[5.6, 1, 6.6], [4.7, 0.75, 4.6], { fov: 40 }], to: donkey, turn: true, anim: 'tantrum' },
        });
      });

      // The princesses crash in.
      const wall = flat(g, 'hills', -6, -1.5, 0.5, 0.6, { size: [7, 2.4, 0.3] });
      const L = group(g, LADIES, [at(-6.8, -3), at(-8, -3.5), at(14, 2), at(-7.5, -2.5), at(-6, -3.5)], { visible: false });
      L.cinderella.hold('mop');
      await scene(g, async () => {
        prince.place(at(0, 6, Q.N));
        shot(g, [-1, 2.5, 7], [-6, 1.8, -1.5], { fov: 55, aperture: 0 });
        await Q.pause(g, 0.4);
        wall.destroy({ dir: [0.5, 0, 1] }); g.sfx('crash'); g.shake(0.4);
        for (const [a, to] of [[L.lillian, at(-4, 1.5, 0.5)], [L.beauty, at(-5.5, 2.5, 0.6)], [L.doris, at(-2.6, 0.5, 0.4)]]) { a.show(true); a.run(to, { timeout: 2 }).then(() => a.pose('fight_idle')); }
        L.lillian.anim('headbutt');
        L.cinderella.show(true); L.cinderella.run(at(7, 1, -0.6), { timeout: 2.5 }).then(() => L.cinderella.pose('fight_idle'));
        L.snow.show(true); L.snow.place([-10, 8, 0]); const birds = g.emit('birds', { actor: L.snow, variant: 'song', count: 14 });
        g.fx('birds_burst', { pos: [-10, 8, 0], count: 20 }); g.sfx('tweet');
        await Q.glide(g, L.snow, [[-6, 5, 3], [-3, 0, 4]], 1.8, { base: 'hover' }); birds.stop(); L.snow.turn(0.4); L.snow.pose('fight_idle');
        house(g, 'cheer', 'applause', 3, 0.9);
        shot(g, ...wide({ y: 4, z: 17 })); await Q.pause(g, 1.6);
      });

      // Hold the stage.
      puss.place(at(4, 4, Q.N));
      await Q.become(g, puss, { sub: 'Clear the stage', follow: false, cam: { dist: 6.5, yaw: Q.N, pitch: -0.3 } });
      arena(g); prince.run(at(-11, 5, 1), { timeout: 3 }).then(() => prince.pose('arms_crossed'));
      for (const a of [L.beauty, L.cinderella, L.snow, ...pigs, gingy]) a.run(at(a.pos[0] * 0.6 + 3, -3.5 - (a.uid % 3) * 0.5), { timeout: 3 });
      Q.smashables(g, [at(-10, 1), at(10, 5), at(-3, -2)], ['crate', 'vase', 'barrel']);
      g.on('ko', e => { if (e.target.team === 'foe' && g.rand() < 0.4) house(g, 'cheer', 'cheer', 1.2, 0.3); });
      await g.brawl({ text: 'Clear the villains off the stage', allies: ['donkey', 'lillian', 'doris'], music: 'brawl_big', follow: false, waves: [
        { foes: [{ type: 'pirate', at: WINGS, n: 4 }, { type: 'dwarf', at: WINGS[4], n: 2 }] },
        { title: 'The chorus line', sub: 'They want an encore', foes: [{ type: 'guard', cast: 'knight:evil', at: WINGS, n: 3 }, { type: 'witch', at: WINGS[1] }, { type: 'brute', at: WINGS[0] }] },
      ] });
      house(g, 'cheer', 'applause', 2); await Q.pause(g, 1);
    } },

    // ------------------------------------------------------------ Fiona arrives, and the tables turn
    { id: 'fiona', title: 'Sorry we are late', film: [4483, 4531], set: 'q-theatre', async run(g) {
      const shrek = prisoner(g, MARK, { npc: true });
      const fiona = g.hero('fiona:battle', 'houseIn', { mode: 'fixed', cam: { dist: 6.5 } });
      const prince = g.spawn('charming', 'charming:stage', at(-4, 3.5, 1.2));
      const L = group(g, [...LADIES, ...CRITTERS], [at(-1, -2.5, -0.8), at(3.5, -2, -1), at(4.5, 0, -1.2), at(0.5, -3.5, -0.6), at(-2.5, -1, -1), at(3, 3, -1.3), at(2.2, 3.6, -1.3), at(5, 2, -1.3), at(0, 4.5, -1.4), at(1, 5.2, -1.4), at(-0.8, 5.4, -1.4)], { base: 'fight_idle' });
      L.horst.data.voice = 'pig';
      const donkey = Q.swapped(g, 'donkey', at(-1, 3, -1.4)), puss = Q.swapped(g, 'puss', at(-1.5, 1, -1.4));
      dragon(g, at(-1.5, -8, 0.2), { scale: 0.65 });
      const friends = [...L.all, donkey, puss];
      g.music('heroic', { level: 0.5 });
      shot(g, houseAt(9, 2, 1.5), houseAt(3, 1.8), { fov: 48 });
      g.objective('Make an entrance');
      await Q.mustQte(g, 'Kick the door down!', { action: 'attack' });
      g.objective('');
      await scene(g, async () => {
        fiona.anim('kick'); await Q.pause(g, 0.2);
        await g.prop('swampdoor').to({ state: 1 }, 0.35, Q.easeIn); g.sfx('door_slam'); g.sfx('crash', { vol: 0.5 }); g.shake(0.4); g.fx('land_dust', { pos: houseAt(5), scale: 2 });
        spot(g, fiona);
        await talk(g, span(g, 'fiona', 1, 2), {
          1: { shot: [houseAt(7.5, 1.9, 0.8), houseAt(2.2, 1.5), { fov: 40 }], look: false, anim: 'wave', post: async () => { await Q.glide(g, fiona, [houseAt(5.5)], 1.2); } },
          2: { shot: [[0.2, 2, 3.6], [1.5, 1.85, 0.6], { fov: 38 }], to: fiona, pre: () => { fiona.place(at(2.6, 1.9, -2.4)); shrek.pose('idle'); g.music('tender', { level: 0.5 }); for (const a of [L.pinocchio, L.gingy, L.horst, L.dieter, L.heimie, donkey, puss]) a.place(at(-6 + (a.uid % 7) * 0.9 - 2, 5.5 + (a.uid % 2), 1)); }, post: async () => {
            house(g, 'clap', 'aww', 2.5, 0.8); g.fx('hearts', { pos: [1.9, 2.5, 1.2] });
            shot(g, [-1.2, 2, 4.8], [2, 1.6, 1.2], { fov: 42 }); await Q.pause(g, 1.5);
          } },
        });
        spot(g, null); g.music('showdown', { level: 0.5 });
        shrek.pose(IRONS.base); fiona.turn(prince, true);
        await talk(g, span(g, 'fiona', 3), {
          3: { shot: [[-1.6, 2, 3.2], [1.5, 1.7, 0.6], { fov: 42 }], to: prince },
          4: { cam: 'close', to: shrek, anim: 'think_tap', post: () => { prince.anim('present'); g.sfx('gong'); } },
        });
      });

      // Cyclops bursts up.
      const cyc = g.spawn('cyclops', 'cyclops:stage', 'trap', { visible: false });
      await scene(g, async () => {
        donkey.place(at(0.5, -1, 2.5)); puss.place(at(2.8, -1, -2.5));
        L.lillian.place(at(-3, -2.5, -0.5)); L.beauty.place(at(-4, -1, -0.8));
        shot(g, [6, 3, 5], [1.5, 1.5, -2.5], { fov: 55 });
        await rise(g, cyc, { dur: 0.8 });
        cyc.anim('roar'); g.sfx('roar'); g.shake(0.5);
        await g.all([Q.fling(g, donkey, at(-1, 2), { arc: 1.5, stars: false }), Q.fling(g, puss, at(5, 1), { arc: 1.5, stars: false })]);
      });
      for (const a of [donkey, puss]) a.stopAnim();
      fiona.mode = 'ground'; fiona.place(at(3, 4.5, Q.N)); g.control('walk'); Q.unfollow(g, { yaw: Q.N, pitch: -0.3 });
      arena(g); prince.run(at(-10, 5.5, 1.2), { timeout: 3 }).then(() => prince.pose('arms_crossed'));
      for (const a of [L.beauty, L.cinderella, L.snow, L.wolf, L.gingy, L.horst, L.dieter, L.heimie, L.pinocchio, donkey]) a.run(at(g.rand.range(-4, 5), -3.5 - g.rand() * 1.5), { timeout: 3 });
      g.banner('Fiona', 'Protect Shrek', 2);
      await g.game('defend', { text: 'Keep the villains away from Shrek!', at: shrek, postLabel: 'Shrek', label: 'Shrek', dur: 28, r: 3.5, max: 5, every: 2.6, hp: 1.6, music: 'brawl_big', allies: ['puss', 'doris', 'lillian'],
        foes: [{ type: 'pirate', at: WINGS }, { type: 'dwarf', at: WINGS }, { type: 'guard', cast: 'knight:evil', at: WINGS }, { type: 'witch', at: WINGS }] });

      // Overwhelmed.
      await scene(g, async () => {
        await Q.blink(g, () => {
          g.music('betrayal', { level: 0.7 }); horde(g, 'idle'); dim(g, 0.3, 0); ctl(g, { wash: '#ff7050' });
          const put = { shrek: MARK, fiona: at(5, 3, -1.2), charming: at(-2.5, 3, 1.4), cyclops: at(-0.5, -3, 0.3), donkey: at(-1.5, -1.5), puss: at(0.8, -1.2), lillian: at(-5, 0, 0.6), snow: at(-6.5, 2, 0.8), cinderella: at(-7.5, 0, 0.8), beauty: at(-6, -1.5, 0.6), doris: at(7, 0, -0.8), pinocchio: at(7.5, 4.5, -1), gingy: at(-0.5, 5.5, 0), wolf: at(8.5, 2, -1), horst: at(3, 5.8, -0.5), dieter: at(4, 6.2, -0.6), heimie: at(5, 5.8, -0.7) };
          Q.arrange(g, put); for (const a of friends) { a.stopAnim(); a.hold(null); a.pose('hands_up'); a.emote('angry'); }
          donkey.pose('down'); puss.pose('down'); fiona.pose('struggle'); L.lillian.pose('bound');
          for (const a of [L.horst, L.dieter, L.heimie]) a.pose('struggle');
        });
        g.spawn('evilqueen', at(-5.4, -0.7, 0.6), { base: 'fight_idle' });
        g.extras('cap', ['pirate:burly', 'pirate:deckhand'], [at(5.6, 2.4, -1.2), at(5.5, 3.7, -1.4)], { base: 'tug' });
        g.extras('wit', ['witch:hag', 'witch:crone'], [[-9, 2.5, 3, 1.2], [-8.5, 3, -1, 1.2]], { mode: 'fixed', base: 'broom_ride', held: 'broom' });
        g.extras('dw', 'dwarf:evil', [at(3, 6.6, Q.N), at(4, 7, Q.N), at(5, 6.6, Q.N)], { base: 'tug' });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Q.TAU; g.spawn('ring' + i, 'knight:evil', at(-0.5 + Math.sin(a) * 1.4, 5.5 + Math.cos(a) * 1.4, a + Q.N), { held: 'halberd' }); }
        g.extras('xb', 'knight:evil', [at(-4, -5, 1.2), at(4.5, -5.5, -1.2), at(-3.5, -8, 1.6)], { held: 'crossbow', base: 'fight_idle' });
        shot(g, ...wide({ y: 6, z: 16, look: [0, 1.5, 0] })); g.sfx('gasp'); await Q.pause(g, 1.6);
        L.gingy.emote('fear'); shot(g, [-0.5, 3.2, 8.5], [-0.5, 0.3, 5.5], { fov: 40 }); await Q.pause(g, 0.5);
        Q.lob(g, 'ball', L.gingy.at(0, 0.1, -0.1), [-0.5, 0.04, 4.9], { v: { col: '#e03060' }, data: { s: 0.2 }, keep: true, arc: 0.2, dur: 0.4 }); g.sfx('pop', { rate: 1.5 }); await Q.pause(g, 0.9);
        await talk(g, span(g, 'caught', 1, 2), { 1: { shot: [[2.8, 1.9, 5.2], [5.2, 1.6, 3], { fov: 42 }], look: false }, 2: { shot: [[3.6, 2, 3.4], [1.6, 1.85, 0.6], { fov: 40 }], to: fiona, pre: () => shrek.pose(IRONS.base) } });
      });
      g.possess(shrek, { control: 'none' }); shrek.pose('struggle'); shot(g, [4.5, 2.2, 5.5], [1.5, 1.4, 0.5], { fov: 48 });
      await g.game('mash', { text: 'Break free!', label: 'Strain', count: 20, dur: 5, sfx: 'chain', quiet: true, pass: 0, onStep: (g, i) => { if (i % 5 === 0) { g.fx('sparks', { pos: shrek.at(i % 2 ? 0.7 : -0.7, 1.0, 0.3) }); g.shake(0.15); } } });
      shrek.pose(IRONS.base); g.fx('clang', { pos: shrek.at(0.7, 1.0, 0.3) });
      await scene(g, async () => {
        const mob = g.extras('mob', ['knight:evil', 'pirate:burly', 'knight:evil', 'pirate:deckhand'], [at(-4, 1, 1.5), at(-4.5, 4.5, 1.8), at(-5, 2.8, 1.7), at(-3.5, -0.5, 1.2)], { held: 'axe', base: 'fight_idle' });
        prince.place(at(-2.5, 5, 2));
        await talk(g, 'caught.3', { 3: { cam: 'close', to: shrek, anim: 'point', push: 0.15 } });
        horde(g, 'fight');
        shot(g, [4, 2.6, -1], [-3, 1.2, 2.5], { fov: 50 });
        mob.forEach((m, i) => m.walk(at(-0.8 - (i % 2), 0 + i * 0.8), { speed: 1.5 }));
        await Q.pause(g, 1.8); await Q.outro(g, 0.6);
      });
    } },
  ],
};
