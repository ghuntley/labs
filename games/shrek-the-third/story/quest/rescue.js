// 22. Storm the Castle
import lines from './lines/rescue.js';
import * as Q from './play/lib.js';
import { charge, timing, rain } from './play/games.js';
import { at, shackle, open, opened, crowd, group, cluster, LADIES, CRITTERS } from './play/stage.js';
import { AVE, ZOO, ROOF, ground } from './sets/gardens.js';
const { talk, scene, shot, chat, span, thing, up } = Q;

const G = (x, z, yaw = 0) => [x, ground(x, z), z, yaw];
const R = (x, z, yaw = Q.E) => [x, ROOF.y, z, yaw];
function ladies(g, p, hero = 'fiona:battle', list = LADIES) {
  const me = g.hero(hero, p, { cam: { dist: 6 } });
  const c = group(g, list, cluster(me.at(0, 0, -2.5), list.length, me.yaw, 1.7, 3));
  c.all.forEach((a, i) => { a.place(g.world.spot(a.pos, 0.4), me.yaw); a.follow(me, { side: i % 2 ? 1 : -1, gap: 2.5 + i * 0.6 }); });
  return { me, ...c };
}
function duo(g, lead, p) {
  const other = lead === 'donkey' ? 'puss' : 'donkey', me = Q.swapHero(g, lead, p, { cam: { dist: 5 } });
  const pal = Q.swapped(g, other, [...g.world.spot(me.at(1.6, 0, -1), 0.4), me.yaw]); pal.follow(me);
  return { me, pal, [lead]: me, [other]: pal };
}
const knights = (n, where, type = 'guard') => ({ type, cast: 'knight:evil', at: where, n });

export default {
  id: 'rescue', lines, sets: ['q-theatre', 'q-backstage', 'q-gardens', 'rodeo'],
  cast: ['fiona:battle', ...LADIES, 'puss:swapped', 'donkey:swapped', 'shrek:chained', 'cyclops', 'cyclopskid', 'rumple', 'hook:conductor', 'knight:evil', 'tree:ed', 'tree:steve', 'dronkey:coco', 'dronkey:peanut', 'dronkey:bananas', ...CRITTERS, 'artie', 'critter:deer', 'critter:rabbit', 'critter:squirrel', 'critter:raccoon', 'witch:hag'],
  beats: [
    { id: 'overture', title: 'Family day', film: [3975, 4050], set: 'q-theatre', stage: { variant: 'premiere' }, async run(g) {
      const guard = g.spawn('guard', 'knight:evil', at(0, 30, 0, -1.6), { held: 'halberd' });
      const fan = g.spawn('fan', 'townsman:common', at(0.6, 32, Q.N, -1.6), { held: 'drumstick' });
      const hook = g.spawn('hook', 'hook:conductor', 'pit', { held: 'baton', base: 'conduct' });
      const rumple = g.spawn('rumple', at(-6, 3, Q.E), { held: 'script' });
      g.music('pomp', { level: 0.6 }); crowd(g, 'sit');
      await Q.opening(g, 'overture.1', [-4, 9, 42], [0, 8, 0], [2, 5, 30], { fov: 40, look2: [0, 7, 0], then: async () => {
        await talk(g, 'overture.2', { 2: { cam: 'medium', to: fan, anim: 'point', post: () => { fan.hold(null); fan.anim('cower', { dur: 0.6 }); } } });
        shot(g, [3, 0.5, 16], hook.chest, { fov: 45 }); await Q.pause(g, 1.2);
        rumple.run(at(4, 3.5), { speed: 3 });
        await talk(g, 'overture.3', { 3: { shot: [[-3.5, 1.5, 6.5], rumple, { fov: 40 }], anim: 'wave' } });
      } });
      await g.cut('q-backstage');
      const shrek = g.hero('shrek:chained', 'lift', { control: 'none' });
      const cyc = g.spawn('cyclops', 'under'); const kid = g.spawn('cyclopskid', 'underDark', { visible: false });
      shackle(g, shrek, { r: 1.4 }); Q.face(shrek, cyc);
      g.music('villain', { level: 0.35 });
      shot(g, [52, 2.6, 5], [51, 1.8, 0.5], { fov: 50 });
      cyc.pose('tug');
      await g.game('tug', { text: 'Resist while Cyclops tightens the chains', label: 'Resist', rival: cyc, pose: false, dur: 6, pull: 0.3, anim: 'struggle', quiet: true, pass: 0 });
      cyc.pose('idle'); g.sfx('chain'); g.shake(0.3); shrek.anim('hit');
      await scene(g, async () => {
        await talk(g, 'cyclops', {
          1: { cam: 'close', to: cyc },
          2: { cam: 'medium', to: shrek, anim: 'shrug', post: async () => { kid.show(true); cyc.turn(kid); await Q.go(kid, at(54, 0.5, -1.8), { run: true, timeout: 3 }); } },
          3: { cam: 'close', to: kid, pre: () => { shrek.anim('recoil'); } },
          4: { cam: 'two', from: kid, to: kid, pre: async () => { await Q.go(cyc, at(53, 1, 1.9), { timeout: 2 }); Q.face(cyc, kid); kid.attach(cyc, [0, 1.3, 0.7], { base: 'carried', yaw: Math.PI }); cyc.pose('carry'); g.fx('hearts', { pos: up(cyc.pos, 2.6) }); } },
        });
        Q.frame(g, shrek, 'close', { from: cyc, dur: 3, push: 0.15 }); shrek.emote('sad'); await Q.pause(g, 1.2); shrek.emote('determined'); g.sfx('dun', { vol: 0.5 }); await Q.pause(g, 1.3);
        await g.fadeOut(0.5);
      });
    } },

    { id: 'garden', title: 'Woodland friends', film: [4050, 4130], set: 'q-gardens', async run(g) {
      const { me: fiona, ...c } = ladies(g, 'start');
      const ed = g.spawn('ed', 'tree:ed', 'ed', { name: 'Ed' }), steve = g.spawn('steve', 'tree:steve', 'steve', { name: 'Steve' });
      g.music('heist', { level: 0.5 });
      g.banner('Fiona', 'Storm the castle', 2);
      g.secret('hollow', G(-24, 62));
      Q.trail(g, [G(-6, 60), G(-14, 62), G(-20, 62)], 2);
      Q.smashables(g, [[6, 58], [-12, 60], [10, 64]], ['leafpile', 'barrel', 'crate']);
      await g.reach('hide', { text: 'Sneak up to the fallen log', r: 3 });
      await scene(g, async () => {
        const team = [c.lillian, c.snow, fiona, c.cinderella, c.beauty, c.doris]; team.forEach((a, i) => { a.follow(null); a.place(G(-9.5 + i * 1.4, 54 + (i % 2) * 0.8, Q.N)); a.sneak = true; });
        shot(g, [-4, 2.2, 58], [0, 3, 22], { fov: 40, to: [-3, 2.4, 56], dur: 3 }); await Q.pause(g, 1.8);
        fiona.hold('duck_call'); g.sfx('duck_call');
        await talk(g, 'garden.1', { 1: { shot: [up(fiona.pos, 1.8, -0.6, 3.2), up(fiona.pos, 1.2, -0.6, 0), { fov: 45 }], to: c.snow, turn: true, pre: () => c.snow.turn(Q.yawTo(c.snow.pos, fiona.pos)) } });
        fiona.hold(null); c.snow.anim('nod');
      });
      await Q.become(g, c.snow, { sub: 'Call your woodland friends', follow: false, cam: { dist: 5.5 } });
      const snow = c.snow; snow.sneak = false;
      g.coinLine(G(-3, 49), G(0, 38), 6);
      await g.reach('glade', { text: 'Skip up to the guards at the gate', r: 3 });
      snow.place('glade');
      await scene(g, async () => {
        snow.pose('sing');
        await talk(g, span(g, 'garden', 2, 3), { 2: { cam: 'medium', front: true, look: false, with: () => g.fx('music_notes', { actor: snow }) }, 3: { cam: 'low', to: snow } });
      });
      // Gather the creatures with song.
      const kinds = ['critter:rabbit', 'critter:squirrel', 'critter:deer', 'critter:raccoon'], pets = [];
      const call = n => { for (let i = 0; i < n; i++) { const k = pets.length, a = k * 2.4, s = k % 2 ? 1 : -1; const p = g.spawn('pet' + k, kinds[k % 4], G(s * 16, 30 + (k * 3.7) % 14), { solid: false }); p.run(G(Math.sin(a) * (1.5 + k * 0.15), 36 + Math.cos(a) * (1.5 + k * 0.15)), { speed: 7 }); pets.push(p); } };
      g.cam.orbit(snow, { radius: 6, height: 2, from: 2.4, to: 3.9, dur: 14, fov: 50 });
      g.music('fairytale', { level: 0.6 });
      await g.game('rhythm', { text: 'Sing the woodland creatures to your side', bpm: 104, beats: 16, lanes: 2, labels: { attack: 'Sing', jump: 'Trill' }, pattern: [1, 2, 1, 0, 2, 1, 2, 0],
        onStep: (g, i, ok) => { if (ok) { g.fx('music_notes', { actor: snow }); if (i % 2 === 0) { call(1); g.sfx('tweet', { vol: 0.4, rate: 1 + (i % 4) * 0.1 }); } } } });
      if (pets.length < 8) call(8 - pets.length);
      snow.pose('idle');
      await scene(g, async () => {
        pets.forEach((p, k) => p.place(G(Math.sin(k * 2.4) * 2.5, 36.5 + Math.cos(k * 2.4) * 2.5, Q.N)));
        g.music('none'); await Q.pause(g, 0.6);
        await talk(g, 'garden.4', { 4: { cam: 'close', front: true, anim: 'roar', look: false, push: 0.2, with: () => { g.music('brawl_big', { level: 0.9 }); g.fx('birds_burst', { pos: snow.top, count: 30 }); g.shake(0.5); } } });
        shot(g, [8, 3, 34], [0, 2, 25], { fov: 50 });
        pets.forEach((p, k) => p.run(G((k % 2 ? 2.5 : -2.5) + Math.sin(k) * 1.5, 23 + Math.cos(k) * 1.5), { speed: 12 }));
        await Q.pause(g, 1); ed.anim('hit_heavy'); steve.anim('stagger'); g.fx('leaves', { pos: ed.top, scale: 2 }); g.fx('feathers', { pos: steve.top, scale: 2 }); g.sfx('creak_tree');
        [fiona, ...c.all.filter(a => a !== snow)].forEach((a, i) => { a.sneak = false; a.turn(null); a.place(G(-4 + i * 2, 40 + (i % 2) * 1.5, Q.N)); if (i) a.run(G(-4 + i * 2, 33 + (i % 2)), { speed: 5 }); });
        await talk(g, 'garden.5', { 5: { shot: [[-2.6, 1.2, 36.8], [-3.4, 1.4, 40], { fov: 45 }], anim: 'point', look: false, with: async () => { await g.wait(0.9); fiona.run(G(-4, 32)); } } });
      });
      for (const p of pets) { g.fx('leaves', { pos: p.chest }); p.remove(); }
      await g.brawl({ text: 'Drive off the evil trees', allies: ['fiona', 'doris', 'cinderella'], foes: [{ type: 'tree', actor: ed, hp: 160, name: 'Ed' }, { type: 'tree', actor: steve, hp: 160, name: 'Steve' }, { type: 'dwarf', at: [G(-8, 26), G(8, 26)], n: 3 }] });
      await open(g, 'gate');
      await g.reach('garden', { text: 'Into the gardens!', r: 4 });
    } },

    { id: 'zoo', title: "Daddy's here", film: [4130, 4145], set: 'q-gardens', async run(g) {
      opened(g, 'gate');
      const { donkey, puss } = duo(g, 'donkey', at(14, -10, Q.E));
      const kids = ['coco', 'peanut', 'bananas', 'coco', 'peanut'].map((k, i) => g.spawn('kid' + i, 'dronkey:' + k, at(ZOO[0] + 5 + (i % 2) * 2, ZOO[1] - 2 + i, Q.W), { solid: false }));
      g.banner('Donkey', 'In the wrong body, but still Dad', 2.2); g.music('heist');
      g.coinLine(at(16, -10), at(26, -8.5), 6);
      Q.smashables(g, [[30, -2], [31, -15], [36, -16]], ['hay', 'crate', 'barrel']);
      Q.extra(g, at(36.5, ZOO[1] + 12), 'Read the cage sign', () => Q.note(g, 'Exhibit B', 'The Invisible Man.\nPlease do not feed.\nWe think he is in there.', 3.5));
      await g.reach('zoo', { text: 'Find the royal menagerie', r: 4 });
      await g.brawl({ text: 'Clear out the zookeepers', allies: ['puss'], foes: [knights(3, [at(33, -12), at(33, -4), at(35, -8)])] });
      await Q.act(g, 'cageDoor', 'Pick the lock', { text: 'Free the Dronkeys', anim: 'claw', r: 3 });
      donkey.place(at(ZOO[0] + 2, ZOO[1], Q.E));
      shot(g, [ZOO[0] - 2, 2.5, ZOO[1] + 4], [ZOO[0] + 3, 1.2, ZOO[1]], { fov: 50 });
      await timing(g, { text: 'Pick the lock with your borrowed claws', label: 'Pick', rounds: 3, sfx: 'lock', good: 'Click!', onStep: () => donkey.anim('claw') });
      g.sfx('unlock'); g.prop('cagedoor').to({ state: 1 }, 0.6);
      await scene(g, async () => {
        Q.arrange(g, { donkey: at(ZOO[0] + 1, ZOO[1] + 2, 2.2), puss: at(ZOO[0] - 3, ZOO[1] - 1, Q.E) });
        await talk(g, 'zoo', {
          1: { cam: 'medium', to: kids[0], anim: 'cheer_once', post: async () => { shot(g, [ZOO[0] - 1, 2.5, ZOO[1] + 6], puss.chest, { fov: 50 }); await g.all(kids.map((k, i) => g.leap(k, puss.at(Math.sin(i * 1.3) * 0.8, 0.6 + (i % 3) * 0.4, Math.cos(i * 1.3) * 0.8), 0.8 + i * 0.1, { arc: 1.5, stay: true }))); kids.forEach((k, i) => k.attach(puss, [Math.sin(i * 1.3) * 0.7, 0.5 + (i % 3) * 0.45, Math.cos(i * 1.3) * 0.7], { base: 'hover', yaw: i * 1.3 + Math.PI })); g.fx('hearts', { pos: puss.top }); g.sfx('giggle'); } },
          2: { cam: 'full', front: true, anim: 'struggle', look: false },
          3: { cam: 'medium', to: puss, anim: 'tantrum' },
        });
      });
    } },

    { id: 'charge', title: 'Up and over', film: [4145, 4155], set: 'q-gardens', async run(g) {
      opened(g, 'gate');
      const { me: cin, ...c } = ladies(g, at(0, 6, Q.N), 'cinderella:battle', ['fiona:battle', 'lillian:battle', 'snow:battle', 'beauty:battle', 'doris:battle']);
      g.banner('Cinderella', 'Fetch!', 2); g.music('heist', { level: 0.8 });
      const spread = g.aspect < 1 ? 0.6 : 1;
      const targets = g.extras('t', 'knight:evil', [at(-5 * spread, -6, 0.3), at(5 * spread, -6, -0.3), at(-3.5 * spread, -2, 0.5), at(3.5 * spread, -2, -0.5)], { held: 'halberd' });
      chat(g, 'fight.1');
      await g.game('aim', { text: 'Bowl over the guards with your slipper', kind: 'slipper', label: 'Throw', targets: targets.map((t, i) => ({ at: t, move: i > 1 ? [1.5 * spread, 0, 0] : undefined })), count: 'Guards', react: false,
        onStep: (g, i, ok) => { if (ok) { const t = targets[i]; Q.fling(g, t, t.at(0, 0, -3), { arc: 1 }).then(() => { g.fx('smoke_puff', { pos: t.chest }); t.remove(); }); } } });
      await g.reach(at(0, -22), { text: 'Push on through the gardens', r: 5 });
      await Q.fight(g, { text: 'Fight through to the inner gate', allies: ['fiona', 'snow', 'lillian'], foes: [knights(4, [at(-6, -32), at(6, -32), at(0, -36)]), { type: 'witch', at: at(8, -28) }] });

      // Sleeping Beauty's nap.
      await Q.become(g, c.beauty, { sub: 'Time for a nap', follow: false });
      const b = c.beauty; await Q.blink(g, () => { b.place(at(0, -28, Q.N)); [cin, c.fiona, c.snow, c.lillian, c.doris].forEach((a, i) => { a.follow(null); a.place(at(-5 + i * 0.3 - (i % 2), -24 - i, 2.5)); }); });
      const rushers = g.extras('r', 'knight:evil', [at(-1, -38), at(1, -38.5), at(0, -39)], { held: 'halberd' });
      shot(g, [6, 2.8, -28.5], [0, 0.8, -30], { fov: 55 });
      rushers.forEach((a, i) => Q.glide(g, a, [[a.pos[0], 0, -31 - i * 0.5]], 2.2));
      await Q.pause(g, 1.2);
      await Q.mustQte(g, 'Fall asleep!', { action: 'dodge', slow: 0.25 });
      Q.lie(b, 'swoon'); b.yaw = Q.E; g.say('fight.3', { wait: false });
      await g.all(rushers.map((a, i) => Q.fling(g, a, at(a.pos[0] * 2, -24 + i, 0), { dur: 0.8 + i * 0.15, arc: 1.5, sfx: 'clang' })));
      await g.until(() => !g.line, 4); for (const a of rushers) { g.fx('smoke_puff', { pos: a.chest }); a.remove(); }
      Q.stand(b);

      // Doris handles the gate.
      await Q.become(g, c.doris, { sub: 'Knock knock', follow: false });
      const d = c.doris, rest = [cin, c.fiona, c.snow, c.lillian, b]; Q.heel(rest, d);
      await Q.act(g, at(0, -38.5), 'Punch the lock', { text: 'Break open the inner gate', r: 3, anim: 'windup' });
      d.place(at(0, -38.6, Q.N)); shot(g, [4, 2.2, -35], [0, 1.4, -40], { fov: 48 });
      await charge(g, { text: 'Punch through the lock', label: 'Punch', good: 'Open sesame!' });
      d.anim('hook'); g.fx('clang', { pos: [0, 1.3, -40] }); g.fx('sparks', { pos: [0, 1.3, -40] }); g.shake(0.5); open(g, 'gate2', { dur: 0.4, sfx: 'clang' });
      Q.unfollow(g);
      await g.reach('canopy', { text: 'Get to the canopy by the wall', r: 3.5 });
      await scene(g, async () => {
        d.place(at(-20, -45, 0)); d.pose('kneel');
        rest.forEach((a, i) => { a.follow(null); a.place(at(-24.5 + i * 0.9, -43.5 + (i % 2) * 0.8, 2.2)); });
        await talk(g, 'fight.2', { 2: { cam: 'medium', front: true, anim: 'beckon' } });
        shot(g, [-12, 5, -38], [-20, 5, -48], { fov: 55 });
        for (const [i, a] of rest.entries()) {
          g.bg(async () => { await g.wait(i * 0.35); await g.leap(a, [-20, 1, -45.3], 0.4, { arc: 0.5 }); g.sfx('boing', { vol: 0.5 }); await g.leap(a, [-20 + i - 2, 3.2, -47.5], 0.5, { arc: 1, stay: true }); await g.leap(a, R(-24 + i * 1.5, -53), 0.8, { arc: 2, clip: 'flip' }); });
        }
        await Q.pause(g, 3.6); await g.fadeOut(0.4);
      });
    } },

    { id: 'town', title: 'Jailbreak on the high street', film: [4155, 4170], set: 'rodeo', stage: { variant: 'occupied' }, async run(g) {
      const P = g.mark('puppets'), B = g.mark('bakery');
      const { puss, donkey } = duo(g, 'puss', at(0, P[2] - 12, 0));
      g.banner('Puss in Boots', 'Hooves have their uses', 2.2); g.music('heist');
      // Our own booth and display case stand on the kerb by the shared marks.
      const bx = P[0] - 2.5, kx = B[0] + 2.5;
      thing(g, 'booth', at(bx, P[2], Q.W), { size: [2, 3, 1], solid: true, cam: false });
      const bars = thing(g, 'bars', at(bx - 0.6, P[2], Q.W, 1.15));
      const pin = Q.hold(g.spawn('pinocchio', at(bx - 0.1, P[2], Q.W, 1.18)), null, 'struggle');
      thing(g, 'display', at(kx, B[2], Q.E), { size: [1.6, 0.9, 0.9], solid: true, cam: false });
      const glass = thing(g, 'glasscase', at(kx, B[2], Q.E), { size: [1.6, 1.8, 0.9], mat: 'glass' });
      const gingy = Q.hold(g.spawn('gingy', at(kx, B[2], Q.E, 0.96)), null, 'idle_angry');
      g.coinLine(at(0, P[2] - 8), at(0, P[2] + 60), 24);
      Q.smashables(g, [[-3.5, P[2] + 10], [3.5, P[2] + 30], [-3.5, P[2] + 50]], ['crate', 'barrel', 'pumpkin']);

      await Q.act(g, at(bx - 1.8, P[2]), 'Kick in the bars', { text: 'Free Pinocchio from the puppet booth', r: 3, anim: 'windup' });
      puss.place(at(bx - 2, P[2], Q.W)); shot(g, [bx - 5, 2.2, P[2] + 4], [bx - 1, 1.3, P[2]], { fov: 48, also: puss });
      await charge(g, { text: 'Buck the bars off the booth', label: 'Buck', good: 'Splinters!' });
      puss.anim('buck'); await Q.pause(g, 0.3); bars.remove(); g.fx('splinters', { pos: [bx - 0.6, 1.8, P[2]], scale: 1.5 }); g.fx('clang', { pos: [bx - 0.6, 1.8, P[2]] }); g.sfx('wood_break');
      await scene(g, async () => {
        Q.free(pin); await g.leap(pin, [bx - 2.5, 0, P[2] + 1.8], 0.6, { arc: 1, clip: 'flip' }); puss.turn(pin);
        await talk(g, 'town.1', { 1: { cam: 'medium', front: true, anim: 'cheer_once' } });
      });
      pin.follow(puss);
      await g.reach(at(0, (P[2] + B[2]) / 2), { text: 'Gallop up the street to the bakery', r: 6 });
      await g.brawl({ text: 'Trample the patrol', allies: ['donkey', 'pinocchio'], foes: [knights(3, [at(-3, puss.pos[2] + 10), at(3, puss.pos[2] + 10), at(0, puss.pos[2] + 13)]), { type: 'archer', at: at(2, puss.pos[2] + 16) }] });
      await Q.act(g, at(kx + 1.8, B[2]), 'Open the display case', { text: "Free Gingy from the baker's display", r: 3 });
      await scene(g, async () => {
        Q.arrange(g, { donkey: at(kx + 1, B[2] - 0.6, Q.W), puss: at(kx + 2.2, B[2] + 1.2, Q.W), pinocchio: at(kx + 3.5, B[2] - 1.5, Q.W) });
        shot(g, [kx + 4, 2, B[2] - 3.5], [kx + 0.8, 1, B[2]], { fov: 48 });
        for (let i = 0; i < 3; i++) { donkey.anim('claw'); g.sfx('squeaky', { rate: 1 + i * 0.2 }); await Q.pause(g, 0.45); }
      });
      shot(g, [kx + 4.5, 2.2, B[2] + 4], [kx + 1, 1, B[2]], { fov: 48 });
      await Q.mustQte(g, 'Show him how it is done', { action: 'heavy' });
      puss.anim('kick'); await Q.pause(g, 0.2); glass.destroy({ dir: [-1, 0, 0] }); g.fx('shatter', { pos: [kx, 1.4, B[2]] });
      await scene(g, async () => {
        await talk(g, span(g, 'town', 2), { 2: { cam: 'close', to: donkey, anim: 'tantrum' }, 3: { shot: [[kx + 2.6, 1.5, B[2] - 2.4], [kx + 2.2, 1.1, B[2] + 1.2], { fov: 45 }], to: donkey, anim: 'hair_flip', pre: () => { puss.turn(donkey, true); pin.place(at(kx + 4.5, B[2] + 2.5, Q.W)); } } });
      });
    } },

    { id: 'roof', title: 'Over the rooftops', film: [4170, 4195], set: 'q-gardens', async run(g) {
      opened(g, 'gate', 'gate2');
      const { me: fiona, ...c } = ladies(g, 'roof');
      g.banner('Fiona', 'Across the rooftops', 2); g.music('sneak', { level: 0.7 });
      Q.trail(g, [R(-24, -55), R(-12, -53.5), R(-4, -58), R(4, -54), R(9, -59)], 4);
      Q.smashables(g, [R(-20, -60), R(-8, -60.5), R(0, -52)], ['crate', 'urn', 'barrel']);
      // Witches strafe the roof.
      const witch = g.spawn('flier', 'witch:hag', R(-10, -44), { mode: 'fixed', base: 'broom_ride', held: 'broom' });
      g.every(() => { const t = g.time * 0.5; witch.pos = [fiona.pos[0] + Math.sin(t) * 8, ROOF.y + 6 + Math.sin(t * 2), -45]; witch.yaw = Math.cos(t) > 0 ? Q.E : Q.W; });
      const stop = rain(g, { every: 2.6, first: 2, r: 1.8, warnSfx: 'zap', make: (g, h) => thing(g, 'orb', [...witch.pos], { v: { col: '#80ff60', r: 0.3 } }), move: (g, h, u) => { h.from ||= [...h.obj.pos]; h.obj.pos = Q.mix3(h.from, h.pos, u); h.obj.pos[1] += Math.sin(u * Math.PI) * 2; },
        hit: (g, h) => { h.obj.remove(); g.fx('magic_burst', { pos: h.pos, color: '#80ff60' }); g.sfx('zap', { vol: 0.5 }); } });
      g.hint('Keep moving and stay out of the red circles', 4);
      await g.reach('roofMid', { text: 'Cross the rooftops. Dodge the hexes!', r: 3 });
      await g.brawl({ text: 'Ambush on the roof!', allies: ['snow', 'lillian'], noFail: true, foes: [knights(3, [R(8, -53), R(8, -56), R(-2, -60)])] });
      await g.reach('corner', { text: 'Slip past the chimneys', r: 2.5 });
      stop(); witch.remove();
      const gs = g.extras('g', 'knight:evil', [R(20, -55, Q.W), R(21, -57.5, Q.W)], { held: 'halberd' }); gs[0].data.voice = 'guard';
      await scene(g, async () => {
        Q.arrange(g, { fiona: R(10, -58.5, Q.E), doris: R(9.5, -60, Q.E) });
        shot(g, [9, ROOF.y + 2.2, -60.5], [20, ROOF.y + 1.2, -56], { fov: 40 }); await Q.pause(g, 1);
        g.fx('idea', { actor: fiona, pos: fiona.top }); g.sfx('chime'); fiona.look(c.doris);
        await Q.blink(g, () => { c.doris.place(R(17.5, -56, Q.E)); c.doris.pose('hands_hips'); });
        await talk(g, 'roof.1', { 1: { shot: [[20.5, ROOF.y + 0.4, -55.5], [17.5, ROOF.y + 0.3, -56], { fov: 40, look2: [17.5, ROOF.y + 1.6, -56], to: [20.5, ROOF.y + 1.6, -55.5] }], look: false } });
      });
      await Q.become(g, c.doris, { banner: false, follow: false });
      shot(g, [19, ROOF.y + 2.2, -51.5], [19, ROOF.y + 1.2, -56], { fov: 50 });
      await Q.mustQte(g, 'Sweep the leg!', { action: 'attack' });
      c.doris.anim('kick_spin'); g.sfx('whoosh_heavy');
      await g.all(gs.map((a, i) => Q.fling(g, a, R(25, -53 - i * 4), { arc: 1, sfx: 'clang' })));
      await scene(g, async () => {
        gs.forEach((a, i) => { a.stopAnim(); a.place(R(23, -54 - i * 3, Q.W)); a.turn(c.doris, true); }); c.all.forEach((a, i) => { if (a !== c.doris) { a.follow(null); a.place(R(14.5 - (i % 2), -56 - i * 1.2)); } }); fiona.place(R(15, -57));
        await talk(g, 'roof.2', { 2: { shot: [[19.8, ROOF.y + 1.8, -53], [23, ROOF.y + 1.4, -54.5], { fov: 48 }], to: c.doris, anim: 'startle' } });
        for (const a of gs) a.run('roofEnd', { gait: 'panic_run' }).then(() => a.remove());
        await Q.pause(g, 1.2);
      });
      await g.reach('roofEnd', { text: 'Into the castle', r: 2.5 });
    } },

    { id: 'truth', title: 'The truth', film: [4195, 4255], set: 'q-gardens', stage: { variant: 'dusk' }, async run(g) {
      opened(g, 'gate');
      const { donkey, puss } = duo(g, 'donkey', at(AVE + 22, -20, Q.W));
      const crew = group(g, CRITTERS, cluster([AVE + 25, 0, -20], 6, Q.W, 1.3, 3));
      crew.all.forEach((a, i) => a.follow(donkey, { side: i % 2 ? 1 : -1, gap: 2 + i * 0.5 }));
      crew.horst.data.voice = 'pig';
      g.music('sneak', { level: 0.5 });
      Q.trail(g, [at(AVE + 20, -20), at(AVE + 14, -12), at(AVE + 13, 0)], 4);
      await g.reach('bushes', { text: 'Lead the team to the castle road', r: 3.5 });
      const artie = g.spawn('artie', at(AVE, 4, Q.N));
      await scene(g, async () => {
        Q.arrange(g, { donkey: at(AVE + 15, 1, 1.2), puss: at(AVE + 15, -1.2, 1.9) });
        crew.all.forEach((a, i) => { const k = -0.3 + i * 0.7; a.follow(null); a.place(Q.facing(g, at(AVE + 15 + Math.sin(k) * 3.6, Math.cos(k) * 3.6), at(AVE + 15, 0))); });
        await talk(g, 'team', {
          1: { shot: [[AVE + 12.6, 1.5, -0.4], [AVE + 15, 1, -1.2], { fov: 45 }], look: false, pre: () => puss.turn(-1.3, true) }, 2: { cam: 'medium', to: crew.wolf, anim: 'fist_pump' }, 3: { cam: 'close', to: donkey }, 4: { cam: 'close', to: donkey, anim: 'stomp' },
          5: { cam: 'close', to: donkey, anim: 'shrug' }, 6: { cam: 'medium', to: crew.pinocchio, anim: 'tantrum' }, 7: { cam: 'medium', to: donkey, anim: 'point', angle: -0.3 },
        });
        shot(g, [AVE + 8, 2.2, -3], artie, { fov: 30 }); await Q.pause(g, 1);
        await talk(g, 'artie.1', { 1: { cam: 'close', front: true, anim: 'gasp' } });
        artie.turn(0); artie.walk(at(AVE, 60), { speed: 3 });
      });
      crew.all.forEach(a => a.remove()); chat(g, 'artie.2');
      await g.game('chase', { target: artie, path: [at(AVE, 40)], speed: 4.5, catch: true, text: 'Catch up with Artie' });
      const z = Q.clamp(artie.pos[2], 24, 50);
      await scene(g, async () => {
        Q.arrange(g, { artie: at(AVE, z, Q.N), donkey: at(AVE - 0.6, z - 1.8, 0.2), puss: at(AVE + 1.2, z - 2.6, -0.4) });
        g.music('sorrow', { level: 0.5 });
        await talk(g, span(g, 'artie', 3, 5), { 3: { cam: 'high', to: donkey }, 4: { cam: 'medium', to: artie, anim: 'plead' }, 5: { cam: 'close', to: donkey, post: () => { artie.walk(at(AVE, z + 8), { speed: 1.5 }); } } });
      });
      // One last try to make him listen.
      await g.use(artie, 'Tell him the truth', { text: "Don't let Artie walk away", r: 4 });
      await scene(g, async () => {
        artie.stop(); const zz = artie.pos[2];
        Q.arrange(g, { puss: at(AVE + 1, zz - 2.5, -0.3), donkey: at(AVE - 0.7, zz - 2, 0.3) }); artie.turn(0, true);
        await talk(g, span(g, 'artie', 6), { 6: { shot: [[AVE + 2.7, 1.5, zz + 1.2], [AVE + 0.6, 1.15, zz - 2], { fov: 42 }], to: artie, post: () => artie.turn(Q.yawTo(artie.pos, puss.pos)) }, 7: { cam: 'close', to: artie, anim: 'plead' } });
        g.music('heroic', { level: 0.5 });
        Q.frame(g, artie, 'close', { from: donkey, dur: 3, push: 0.15 }); artie.emote('surprise'); await Q.pause(g, 1.2); artie.emote('determined'); artie.look([0, 30, -80]); await Q.pause(g, 1.3);
        artie.run(at(AVE, -30)); shot(g, [AVE + 2, 1, zz + 4], [AVE, 6, -40], { fov: 50 }); await Q.pause(g, 2); await Q.outro(g, 0.8);
      });
    } },
  ],
};
