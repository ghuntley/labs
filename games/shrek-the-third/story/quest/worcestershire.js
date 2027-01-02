// 8. Worcestershire Academy
import lines from './lines/worcestershire.js';
import * as Q from './play/lib.js';
import { crank, carry, timing, charge } from './play/games.js';
import { FIELD } from './sets/academy.js';
const { ctl, talk, scene, shot, chat, thing, up } = Q;

const P3 = (x, z, yaw = 0) => [x, 0, z, yaw];
const X = FIELD[0];
function trio(g, at) { const shrek = g.hero('shrek', at, { cam: { dist: 6.5 } }); return { shrek, ...Q.party(g, shrek) }; }
const mount = (rider, horse) => rider.attach(horse, [0, 1.5, -0.1], { base: 'ride', socket: 'seat' });
const pupils = (g, spots) => g.extras('kid', ['student:boy', 'student:girl', 'student:jock', 'student:girl'], spots);
// A horse-drawn vehicle. Returns the vehicle prop and a way to remove both.
function coach(g, name, at, reach, cast = 'horse:bay') {
  const p = thing(g, 'academy/' + name, at, { size: [2.4, 3, 5] }), h = g.spawn('pull' + p.id, cast, at);
  h.attach(p, [0, 0, reach], { base: 'run' });
  return { p, h, go: (pts, dur, o) => { h.pose('run'); return Q.glide(g, p, pts, dur, o).then(r => { h.pose('idle'); return r; }); }, remove: () => { h.remove(); p.remove(); } };
}
// Stool positions around the gamers' table.
const stool = i => { const a = i / 3 * Q.TAU + 0.5, lx = Math.cos(a) * 1.25, lz = Math.sin(a) * 1.25, c = Math.cos(0.3), s = Math.sin(0.3), x = 16 + lx * c + lz * s, z = 12 - lx * s + lz * c; return [x, 0, z, Q.yawTo([x, 0, z], [16, 0, 12])]; };

export default {
  id: 'worcestershire', lines, sets: ['q-academy'], cast: ['shrek', 'donkey', 'puss', 'gwen', 'tiffany', 'gary', 'xavier', 'lancelot', 'lancelot:helmet', 'artie:armour', 'artie', 'bohort', 'horse:barded', 'horse:bay', 'horse:black', 'student:cheer', 'student:boy', 'student:girl', 'student:jock', 'knight:squire'],
  props: ['haybale', 'log'],
  beats: [
    { id: 'gate', title: 'Wor-ces-ter-shire', film: [1537, 1575], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, 'start');
      const bridge = g.prop('drawbridge'); bridge.state = 1; g.world.enable('bridgegate', true);
      const winch = thing(g, 'winch', P3(5.6, 48.5), { size: [1.4, 1.1, 0.8], solid: true, cam: false });
      g.music('school');
      await Q.opening(g, 'intro.1', [-70, 34, 140], [0, 14, 0], [-12, 6, 82], { look2: [0, 10, 30] });
      g.coinLine([0, 0, 60], [0, 0, 53], 5);
      await g.reach(P3(0, 52), { text: 'Approach the academy gate', r: 2.5 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(-1, 51, Q.N), donkey: P3(1.2, 51.3, Q.N), puss: P3(-2.5, 52, Q.N) });
        await talk(g, 'gate', {
          1: { shot: [[0, 9, 54], [0, 14.8, 33.5], { fov: 40, to: [0, 11, 50] }] },
          2: { shot: [[0.5, 4.2, 46.5], [0, 1.3, 51.3], { fov: 42 }] },
          3: { cam: 'medium', front: true, anim: 'lick', zoom: 1.4 },
        });
      });
      Q.heel([donkey, puss], shrek);
      await Q.act(g, winch, 'Work the winch', { text: 'Lower the drawbridge', r: 2.4, anim: 'grab' });
      shrek.place(P3(7, 48.5, Q.W));
      shot(g, [13, 5, 58], [1, 4, 41], { fov: 52 });
      await crank(g, { text: 'Crank down the drawbridge', label: 'Crank', sfx: 'chain', onStep: (g, i) => { if (i % 4 === 1) shrek.anim('hammer', { dur: 0.4 }); }, onTick: (g, s) => { bridge.state = 1 - Q.clamp(s.v); } });
      bridge.state = 0; g.world.enable('bridgegate', false); g.sfx('drawbridge'); g.sfx('thud'); g.shake(0.4); g.fx('dust', { pos: [0, 0, 46], scale: 2 });
      Q.unfollow(g, { yaw: Q.N });
      g.coinLine([0, 0, 45], [0, 0, 28], 8);

      // The school bus comes up behind them.
      const bus = coach(g, 'bus', P3(0, 130, Q.N), 5.8);
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0, 52, Q.N), donkey: P3(1.8, 52.5, Q.N), puss: P3(-1.7, 53, Q.N) });
        await talk(g, 'bus.1', { 1: { shot: [[0.8, 1.1, 48.6], [1.2, 1.3, 52.5], { fov: 48 }], anim: 'cheer_once' } });
        g.sfx('neigh'); g.sfx('carriage'); Q.turnAll([shrek, donkey, puss], 0, true);
        shot(g, [1.5, 2.6, 47.5], [0, 1.6, 60], { fov: 50 });
        await bus.go([[0, 0, 72]], 2);
        await Q.mustQte(g, 'Jump aside!', { action: 'dodge', slow: 0.3 });
        g.leap(shrek, [-4.5, 0, 52], 0.6, { arc: 0.7, clip: 'dodge' }); g.leap(donkey, [4.2, 0, 54], 0.6, { arc: 1 }); g.leap(puss, [-4, 0, 54.5], 0.6, { arc: 1.4, clip: 'flip' });
        shot(g, [-7, 3.5, 60], [0, 1.5, 44], { fov: 55 });
        const pass = bus.go([[0, 0, 40], [0, 0, 14]], 2.4);
        await Q.pause(g, 0.5); g.say('bus.2', { wait: false }); g.sfx('scream', { vol: 0.5 }); g.shake(0.3); g.fx('dust', { pos: [0, 0, 52], scale: 2 });
        await pass; bus.remove();
        Q.arrange(g, { shrek: P3(-0.8, 51, Q.N), donkey: P3(1.3, 51.5, Q.N), puss: P3(-2.3, 52, Q.N) });
        await talk(g, 'bus.3', { 3: { cam: 'close', front: true, anim: 'disgusted' } });
      });
      Q.heel([donkey, puss], shrek);
      await g.reach(P3(0, 40), { text: 'Cross the drawbridge', r: 2.5 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0.5, 38, Q.N), donkey: P3(-1.6, 41, Q.W), puss: P3(-1.2, 42.8, -2.6) });
        await talk(g, 'donkey', { 1: { shot: [[-0.4, 1.7, 38.6], [-1.8, 1.1, 41], { fov: 48 }], pre: () => { donkey.turn(-2.9, true); shrek.place(P3(1.6, 39.5, -1.2)); } }, 2: { cam: 'medium', to: donkey, anim: 'shrug' } });
      });
    } },

    { id: 'search', title: 'Asking around', film: [1575, 1645], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(0, 31, Q.N));
      g.music('school');
      const squad = g.extras('cheer', 'student:cheer', [P3(9, 17, -1.2), P3(9.8, 18.8, -1.3), P3(10.4, 20.6, -1.4), P3(11, 18, -1.3), P3(11.6, 20, -1.4)], { base: 'cheer', held: { handR: 'pompom', handL: 'pompom' } });
      squad[1].data.voice = 'girl';
      const kids = pupils(g, [P3(-4, 17, 1), P3(4, 12, -1), P3(-5, 6, 2), P3(7, 5, -2), P3(-7, -5, 0.5), P3(7, -6, -0.5), P3(18, 2, -1.5), P3(-12, 13, 1)]);
      Q.shy(g, kids, { r: 6 });
      const gwen = g.spawn('gwen', 'gwen'), tiff = g.spawn('tiffany', Q.rel(g, gwen, 0, 1.4, Math.PI));
      const gary = Q.sit(g.spawn('gary', stool(0)), 0.45), xav = Q.sit(g.spawn('xavier', stool(1)), 0.45);
      const onGary = [[15.2, 1.9, 14.2], Q.up(gary.pos, 1.15), { fov: 40 }];
      const car = coach(g, 'coach2', P3(-19, 14, Q.N), 2.9); car.h.pose('idle');
      const teacher = g.spawn('teacher', 'townsman:old', P3(-19, 14), { name: 'Instructor', visible: false, data: { voice: 'instructor' } }); teacher.attach(car.p, [0, 0.8, 0]);

      g.secret('founder', P3(-28.3, -20));
      g.coinLine([0, 0, 24], [0, 0, 13], 6); g.coinRing([0, 0, 2], 4, 10); g.coinLine([8, 0, 0], [24, 0, 0], 7);
      Q.smashables(g, [[-26, 22], [25, 24], [24, -24], [-16, -25]], ['barrel', 'crate', 'urn', 'hay']);
      Q.extra(g, P3(8, -24), 'Read the notice board', () => Q.note(g, 'Notice board', 'Pep rally today in the gym!\nLute club seeks new members.\nLost: one newt. Answers to Sir Reginald.'));
      Q.extra(g, P3(0, 4), "Read the founder's plaque", () => Q.note(g, 'Our founder', 'Sir Aldous, first headmaster.\nEven he could not spell the name.'));
      Q.extra(g, P3(-21, 4), 'Peek into a carriage', async () => { g.sfx('kazoo'); g.toast('Fuzzy dice dangle from the reins.', 2.5); });
      Q.extra(g, P3(-18, -8), 'Toss a coin in the fountain', async () => { g.sfx('splash'); g.fx('splash', { pos: [-20, 0.6, -8] }); g.toast('You wish for a quiet life. The fountain gurgles doubtfully.', 3); });

      await g.reach('yard', { text: 'Enter the courtyard', r: 3 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0, 21, Q.N), donkey: P3(1.8, 22, Q.N), puss: P3(-1.6, 22, Q.N) });
        await talk(g, 'cheer', { 1: { all: squad, yaw: -1.3, up: 0.1, with: () => g.leap(squad[3], [...squad[3].pos], 0.8, { arc: 1.5, clip: 'flip' }) } });
        await talk(g, 'search', { 1: { cam: 'medium', to: donkey, anim: 'point', turn: true } });
      });
      Q.heel([donkey, puss], shrek);

      let n = 0;
      await g.useAll({ lot: { at: 'lot', label: 'Ask the student driver' }, gwen: { at: gwen, label: 'Ask the students' } }, { text: 'Ask around the courtyard for Arthur', count: 'Leads', r: 3, each: async k => {
        n++;
        if (k === 'lot') await scene(g, async () => {
          shrek.place(P3(-15.5, 10, Q.W)); Q.gather(g, [donkey, puss]);
          car.go([[-19, 0, 8]], 2.5);
          await talk(g, 'drive', { 1: { shot: [[-13, 2.6, 4], [-19, 1.5, 9], { fov: 48 }] } });
          g.sfx('neigh'); shrek.anim('recoil');
          shot(g, [-12, 3, 6], [-17, 1.2, -6], { fov: 50 });
          await car.go([[-18, 0, 2], [-14, 0, -8], [-12, 0, -21]], 1.6, { ease: Q.easeIn });
          g.sfx('crash'); g.sfx('wood_break'); g.shake(0.3); g.fx('leaves', { pos: [-12, 1, -22], scale: 3 }); g.fx('splinters', { pos: [-12, 1, -21], scale: 2 }); g.fx('birds_burst', { pos: [-12, 1.5, -22] });
          car.remove(); teacher.remove(); thing(g, 'debris', P3(-12, -20.5));
          await Q.pause(g, 0.8);
        });
        else {
          await scene(g, async () => {
            shrek.place(Q.rel(g, gwen, 0.4, -3.4)); Q.arrange(g, { donkey: Q.rel(g, gwen, 1.8, -5), puss: Q.rel(g, gwen, -1, -4.6) });
            await talk(g, 'gwen', { 1: { shot: [gwen.at(-3, 1.5, 1.2), gwen.at(0, 1.3, 0.7), { fov: 45 }], to: tiff, anim: 'hair_flip' }, 2: { cam: 'medium', to: gwen, anim: 'wave', side: -1, pre: () => { shrek.place(Q.rel(g, gwen, 2.6, 0.7, -Math.PI / 2)); Q.arrange(g, { donkey: Q.rel(g, gwen, 3.6, 3.4, -2), puss: Q.rel(g, gwen, 2.4, 3.6, -2.4) }); } }, 3: { cam: 'close', to: shrek, anim: 'disgusted', turn: true, pre: () => Q.turnAll([gwen, tiff], shrek, true) } });
            g.sfx('scream', { vol: 0.4 }); gwen.run(P3(-26, -26), { gait: 'panic_run' }); tiff.run(P3(-22, -26), { gait: 'panic_run' }); await Q.pause(g, 1.2);
          });
          gwen.remove(); tiff.remove();
        }
        if (n === 1) g.toast('No luck. Keep asking.', 2);
        Q.heel([donkey, puss], shrek);
      } });

      await Q.act(g, 'gamers', 'Ask the gamers', { text: 'Try the two gamers on the lawn', r: 3 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(16, 15, Q.N), donkey: P3(18.3, 15.5, -2.4), puss: P3(14, 15.6, 2.5) });
        await talk(g, ['gary.1', 'gary.2', 'gary.3'], { 1: { cam: 'medium', to: xav, anim: 'fist_pump' }, 2: { shot: onGary, to: shrek }, 3: { cam: 'low', to: gary } });
      });
      // Gary only helps winners.
      if (g.aspect < 1) shot(g, [13.8, 4.6, 9.6], [16.2, 1, 13.8], { fov: 50, tall: 1.5 }); else shot(g, [13.2, 2.6, 16.5], [16, 1, 12.3], { fov: 45 });
      g.toast('Gary demands a dice roll first.', 2.5);
      await timing(g, { text: 'Roll for directions', label: 'Roll', rounds: 2, good: 'Critical hit!', bad: 'Fumble!', sfx: 'clink', onStep: (g, i, ok) => {
        shrek.anim('throw', { dur: 0.4 });
        Q.lob(g, 'die', shrek.at(0.3, 1.6, 0.5), [16 + g.rand.range(-0.3, 0.3), 0.95, 12 + g.rand.range(-0.2, 0.2)], { dur: 0.5, arc: 0.6, keep: true }).then(d => { d.rot[0] = 0; if (ok) g.fx('sparkle', { pos: d.pos }); g.after(1, () => d.remove()); });
        if (!ok) xav.anim('laugh');
      } });
      await scene(g, async () => { await talk(g, 'gary.4', { 4: { shot: onGary, to: shrek, anim: 'point' } }); });
      Q.heel([donkey, puss], shrek);
      await g.reach('passage', { text: 'Head for the jousting field', r: 3 });
    } },

    { id: 'joust', title: 'The lists', film: [1645, 1670], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(36, 0, Q.E));
      g.music('joust'); ctl(g, { fans: 'cheer' });
      const steed = g.spawn('steed', 'horse:barded', 'foeStart'), lance = g.spawn('lancelot', 'lancelot:helmet', 'foeStart', { held: 'lance' }); mount(lance, steed);
      const nag = g.spawn('nag', 'horse:bay', 'rideStart'), squire = g.spawn('artie', 'artie:armour', 'rideStart', { held: 'lance', name: 'Squire' }); mount(squire, nag);
      const mine = g.spawn('mine', 'horse:black', 'stable');
      Q.smashables(g, [[48, 8], [49, -9], [50, -24], [50, 26]], ['hay', 'barrel', 'hay']); g.coinLine([44, 0, 0], [62, 0, 3], 8);
      Q.extra(g, P3(47, 23), 'Inspect the lances', async () => { g.sfx('clang', { vol: 0.5 }); g.toast('Regulation lances. One has "Property of Lancelot" carved on it.', 3); });
      await g.reach('lists', { text: 'Watch the joust', r: 3 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(66, 4, Q.E), donkey: P3(65.5, 6.3, Q.E), puss: P3(66.5, 2.4, Q.E) });
        shot(g, [X + 5, 1.2, -27], up(steed.pos, 2.2), { fov: 42 }); steed.anim('rear_up'); g.sfx('neigh'); await Q.pause(g, 1.3);
        g.sfx('gallop'); g.sfx('horn', { vol: 0.6 });
        Q.chaseCam(g, () => [[X - 10, 2.2, steed.pos[2] * 0.6 + 8], [X, 1.8, steed.pos[2] * 0.5], 50], { blend: 0 });
        lance.pose('ride_gallop'); squire.pose('ride_gallop');
        Q.glide(g, steed, [[X + 2.2, 0, 30]], 3.8);
        await Q.glide(g, nag, [[X - 2.2, 0, 0]], 2, { stay: true });
        g.slowmo(0.35, 0.5); g.fx('splinters', { pos: squire.chest, scale: 2 }); g.sfx('wood_break'); g.sfx('cheer'); g.shake(0.4);
        Q.free(squire); squire.hold(null); Q.glide(g, nag, [[X - 2.2, 0, -40]], 3);
        await Q.fling(g, squire, 'fallen', { dur: 1.2, arc: 4, sfx: 'clang' });
        Q.startle(g, [donkey, puss]);
        await talk(g, 'joust', { 1: { shot: [[70, 1.9, 1.5], [66, 1.6, 4], { fov: 42 }], to: puss, anim: 'thumbs_up' } });
      });
      squire.stopAnim(); Q.lie(squire); nag.remove();
      steed.place(P3(X + 4, -28, 0)); lance.pose('ride'); lance.hold(null);

      // Shrek has a go on the practice course.
      await Q.act(g, mine, 'Borrow a horse', { text: 'Borrow a horse and try the course', r: 3.5, anim: 'grab' });
      g.sfx('neigh'); mine.boing(-0.8); mount(shrek, mine); shrek.pose('ride_gallop'); shrek.hold('lance');
      const course = [[X - 26, 0, 14], [X - 24, 0, 26], [X - 14, 0, 30], [X - 10, 0, 14], [X - 14, 0, -4], [X - 10, 0, -22], [X - 18, 0, -30], [X - 26, 0, -20], [X - 25, 0, 0], [X - 20, 0, 18], [X - 12, 0, 22], [X - 4, 0, 14], [X - 4, 0, -10], [X - 4, 0, -30]];
      const r = await g.game('ride', { text: 'Ride the jousting course', path: course, vehicle: mine, speed: 13, width: 2.6, gates: 12, obstacles: 6, obstacle: 'haybale', lowObstacle: 'haybale', count: 'Rings', label: 'Jump', onStep: (g, i, ok) => { if (ok && i % 3 === 0) g.sfx('cheer', { vol: 0.3 }); } });
      g.vars.joust = r.score;

      // One clean strike on the quintain.
      const QX = X - 16, QZ = -8;
      thing(g, 'academy/quintain', P3(QX, QZ)); const arm = thing(g, 'academy/quintarm', [QX, 2.3, QZ]);
      await Q.blink(g, () => { mine.place(P3(QX - 2, 4, Q.N)); shrek.pose('ride'); });
      shot(g, [QX - 6, 3.4, 10], [QX - 1, 2, QZ + 4], { fov: 50 });
      await timing(g, { text: 'Time your strike on the quintain!', label: 'Strike', rounds: 1, speed: 1.2, good: 'Bullseye!', quiet: true, onStep: (g, i, ok) => { if (!ok) { g.sfx('neigh', { vol: 0.5 }); mine.anim('rear_up', { dur: 0.6 }); } } });
      await scene(g, async () => {
        shot(g, [QX + 4, 2.6, QZ + 7], [QX - 1.2, 2, QZ + 0.5], { fov: 50 });
        g.sfx('gallop'); shrek.pose('ride_gallop');
        Q.glide(g, mine, [[QX - 2, 0, QZ - 12]], 2);
        await Q.pause(g, 0.95);
        g.fx('hit_heavy', { pos: [QX - 1.2, 2.3, QZ] }); g.fx('splinters', { pos: [QX - 1.2, 2.3, QZ] }); g.sfx('clang'); g.sfx('cheer'); g.shake(0.4);
        await arm.to({ yaw: 14 }, 1.2, Q.easeOut);
        await Q.blink(g, () => {
          Q.free(shrek); shrek.hold(null); mine.remove();
          Q.arrange(g, { shrek: P3(68, 4.5, Q.E), donkey: P3(67, 7, Q.E), puss: P3(67.8, 2.8, Q.E) });
          steed.place(P3(X - 3.5, 4, -1.7)); lance.wear('armour');
        });
        await talk(g, 'win', { 1: { shot: [[70.5, 1.6, 1.2], [X - 3.5, 2.3, 4], { fov: 45 }], anim: 'fist_pump', with: () => g.sfx('cheer') }, 2: { cam: 'close', to: lance } });
      });
    } },

    { id: 'wrong', title: 'The wrong heir', film: [1670, 1725], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(68.3, 6, Q.E));
      const artie = Q.lie(g.spawn('artie', 'artie:armour', 'fallen', { name: 'Squire' }));
      const steed = g.spawn('steed', 'horse:barded', 'knights'), lance = g.spawn('lancelot', 'knights'); mount(lance, steed);
      const team = g.extras('jock', ['bohort', 'student:jock', 'knight:squire', 'student:jock'], [P3(89, -23, -2), P3(90.5, -20.5, -1.8), P3(87.5, -25, -2.4), P3(91, -23, -2)]);
      g.music('mischief', { level: 0.5 }); ctl(g, { fans: 'sit' });
      await scene(g, async () => {
        Q.arrange(g, { donkey: P3(67, 8, Q.E), puss: P3(68, 4, Q.E) });
        await Q.go(shrek, P3(69.3, 7, 2.2)); g.sfx('thud'); g.sfx('clang', { vol: 0.4 });
        await talk(g, 'step', {
          1: { shot: [[71.8, 2.4, 2.8], [69.5, 0.9, 6.4], { fov: 50 }], look: false },
          2: { shot: [[67.8, 1.7, 2.6], [70, 1.3, 6], { fov: 40 }], to: shrek, pre: async () => { await Q.go(shrek, P3(67.6, 5.2, Q.E)); Q.stand(artie); artie.wear('tunic'); artie.turn(shrek, true); await artie.anim('get_up', { dur: 0.9 }); } },
          3: { cam: 'close', to: artie, anim: 'shush' },
        });
        artie.walk(P3(56, 12), { speed: 1.4 });
      });
      Q.heel([donkey, puss], shrek);
      g.world.enable('tilt', false);
      await g.reach(P3(82.5, -16.5), { text: 'Go and greet "the king"', r: 4 });
      await scene(g, async () => {
        shrek.place(Q.rel(g, steed, 0, 3.4, Math.PI)); Q.arrange(g, { donkey: Q.rel(g, shrek, -2, -1.5), puss: Q.rel(g, shrek, 1.8, -1.2) });
        await talk(g, 'wrong.1', { 1: { shot: [shrek.at(4.5, 2.2, 1.5), shrek.at(0, 1.8, 1.6), { fov: 48 }], to: lance, anim: 'bow' } });
        shot(g, steed.at(6, 2, 2), steed.at(0, 1.6, 1), { fov: 48 });
        steed.anim('rear_up'); g.sfx('neigh'); await Q.pause(g, 0.6);
        const drop = Q.rel(g, shrek, 0, 1.8, Math.PI);
        Q.free(lance); steed.run(P3(112, -40), { direct: true, speed: 10 });
        await Q.fling(g, lance, drop, { arc: 1, sfx: 'clang', stars: false });
        Q.startle(g, team); await Q.pause(g, 0.5); lance.stopAnim(); lance.turn(shrek, true); await lance.anim('get_up', { dur: 0.7 });
        await talk(g, 'wrong.2', { 2: { cam: 'medium', to: shrek, anim: 'disgusted', angle: 1.0 } });
      });
      steed.remove();
      shot(g, shrek.at(4, 2.2, 1.2), shrek.at(0, 1.4, 1), { fov: 48 });
      await charge(g, { text: 'Hoist "Arthur" onto your shoulder', label: 'Hoist', good: 'Hup!', quiet: true, onStart: () => shrek.anim('grab') });
      shrek.anim('lift', { dur: 0.5 }); g.sfx('clang', { vol: 0.5 });
      lance.attach(shrek, [0.45, 1.75, 0], { base: 'carried', yaw: Math.PI });
      Q.unfollow(g, { yaw: Q.yawTo(shrek.pos, [66, 0, -30]) }); Q.heel([donkey, puss], shrek);
      chat(g, ['wrong.3', 'wrong.4'], { delay: 0.8 });
      await carry(g, { goal: P3(66, -30), text: 'Carry off the future king', label: 'Grip', r: 3, onTug: () => { lance.anim('struggle', { dur: 0.5 }); g.sfx('clang', { vol: 0.3 }); } });
      await scene(g, async () => {
        shrek.place(P3(66, -28, -0.5)); Q.arrange(g, { donkey: P3(68.5, -29.5, -0.5), puss: P3(65, -30.5, -0.5) });
        shrek.data.overhead = true; shrek.pose('carry'); lance.attach(shrek, [0, 2.25, 0.3], { base: 'carried' });
        await talk(g, 'wrong.5', { 5: { shot: [shrek.at(1.5, 1.2, 4.5), shrek.at(0, 2.2, 0), { fov: 48 }], anim: 'point' } });
        artie.place(P3(54, -8, -0.8)); artie.walk(P3(42, 0), { speed: 1.6 });
        shot(g, shrek.at(-1.5, 2.4, -2), artie, { fov: 30 }); await Q.pause(g, 1.8);
        shot(g, shrek.at(3, 2, 4), shrek.at(0, 1.2, 0), { fov: 48 });
        delete shrek.data.overhead; shrek.pose('idle'); Q.free(lance); lance.place(shrek.at(1.2, 0, 1)); lance.anim('knockdown'); g.sfx('clang'); g.sfx('body_fall'); g.fx('land_dust', { pos: [...lance.pos] });
        await talk(g, 'after', { 1: { cam: 'medium', front: true, anim: 'point' } });
      });
    } },

    { id: 'after', title: 'After that squire', film: [1725, 1743], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(64, -24, -0.7));
      const artie = g.spawn('artie', P3(56, -14, -0.7));
      g.music('chaos', { level: 0.6 }); ctl(g, { yard: 'cower' });
      g.coinLine([60, 0, -19], [42, 0, 0], 8); g.coinLine([40, 0, 0], [14, 0, 0], 9); g.coinLine([10, 0, -6], [2, 0, -20], 6);
      const kids = pupils(g, [P3(26, 3), P3(24, -3), P3(16, 3), P3(14, -4)]); Q.shy(g, kids, { r: 8 });
      await g.game('chase', { target: artie, path: [P3(44, 0), P3(30, 0), P3(14, -2), P3(6, -12), P3(0, -25)], speed: 6.5, r: 10, text: 'Chase after Arthur!' });
      artie.remove(); g.sfx('door_slam', { at: 'hallDoor' });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(2, -17, Q.N), donkey: P3(4, -15.5, Q.N), puss: P3(0.3, -15.5, Q.N) });
        const gwen = g.spawn('gwen', P3(2.2, -19.4, 0), { held: 'scroll' }), tiff = g.spawn('tiffany', P3(0.9, -20.2, 0.4));
        g.music('mischief', { level: 0.4 });
        await talk(g, 'petition', { 1: { cam: 'medium', to: shrek, anim: 'give', angle: 0.9 }, 2: { cam: 'close', to: gwen, push: 0.15, react: [[tiff, 'laugh']] } });
        g.sfx('pop'); gwen.anim('shrug'); await Q.pause(g, 0.8); await Q.outro(g, 0.6);
      });
    } },
  ],
};
