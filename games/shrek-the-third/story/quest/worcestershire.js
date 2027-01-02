// 8. Worcestershire Academy
import lines from './lines/worcestershire.js';
import * as Q from './play/lib.js';
import { crank, carry, timing, charge } from './play/games.js';
import { FIELD } from './sets/academy.js';
const { ctl, talk, scene, shot, chat, span, thing, up } = Q;

const P3 = (x, z, yaw = 0) => [x, 0, z, yaw];
function trio(g, at) { const shrek = g.hero('shrek', at, { cam: { dist: 6.5 } }); return { shrek, ...Q.party(g, shrek) }; }
const mount = (g, rider, horse) => rider.attach(horse, [0, 1.25, -0.1], { base: 'ride', socket: 'seat' });
const pupils = (g, spots) => g.extras('kid', ['student:boy', 'student:girl', 'student:jock', 'student:girl'], spots);

export default {
  id: 'worcestershire', lines, sets: ['q-academy'], cast: ['shrek', 'donkey', 'puss', 'gwen', 'tiffany', 'gary', 'xavier', 'lancelot', 'lancelot:helmet', 'artie:armour', 'artie', 'bohort', 'horse:barded', 'horse:bay', 'student:cheer', 'student:boy', 'student:girl', 'student:jock'],
  beats: [
    { id: 'gate', title: 'Wor-ces-ter-shire', film: [1537, 1575], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, 'start');
      const bridge = g.prop('drawbridge'); bridge.state = 1;
      g.music('school');
      await Q.opening(g, 'intro.1', [-60, 30, 130], [0, 14, 0], [-14, 8, 84], { look2: [0, 10, 30] });
      g.coinLine([0, 0, 60], [0, 0, 50], 5);
      await g.reach(P3(0, 50), { text: 'Approach the academy gate', r: 2.5 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(-0.8, 50, Q.N), donkey: P3(1.2, 50.5, Q.N), puss: P3(-2.4, 51, Q.N) });
        await talk(g, 'gate', { 1: { shot: [[0, 6, 50], [0, 11.5, 33.5], { fov: 40, to: [0, 8, 46] }] }, 2: { cam: 'medium', to: donkey }, 3: { cam: 'close', to: shrek, anim: 'lick' } });
      });
      const winch = thing(g, 'lever', P3(3.5, 48));
      await Q.act(g, P3(2.6, 48.5), 'Work the winch', { text: 'Lower the drawbridge', r: 2.5 });
      shot(g, [9, 5, 56], [0, 4, 40], { fov: 50 });
      await crank(g, { text: 'Crank down the drawbridge', label: 'Crank', sfx: 'chain', onTick: (g, s) => { bridge.state = 1 - Q.clamp(s.v); } });
      bridge.state = 0; winch.remove(); g.sfx('drawbridge'); g.sfx('thud'); g.shake(0.4); g.fx('dust', { pos: [0, 0, 46], scale: 2 }); Q.unfollow(g);
      await g.reach(P3(0, 41), { text: 'Cross the drawbridge', r: 2.5 });

      const bus = thing(g, 'academy/bus', P3(0, 80, Q.N));
      const horse = g.spawn('draught', 'horse:bay', P3(0, 74, Q.N)); horse.attach(bus, [0, 0, 5.6], { base: 'run' });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0, 41, Q.N), donkey: P3(1.5, 42, Q.N), puss: P3(-1.5, 42, Q.N) });
        g.sfx('neigh'); g.sfx('carriage'); Q.turnAll([shrek, donkey, puss], 0);
        Q.glide(g, bus, [[0, 0, 56]], 3);
        await talk(g, 'bus.1', { 1: { shot: [[2, 2.5, 36], [0, 1.5, 50], { fov: 50 }], anim: 'cheer_once' } });
        await Q.mustQte(g, 'Jump aside!', { action: 'dodge', slow: 0.3 });
        g.all(g.leap(shrek, [-2.6, 0, 40], 0.5, { arc: 0.6, clip: 'dodge' }), g.leap(donkey, [2.7, 0, 42], 0.5, { arc: 0.8 }), g.leap(puss, [-2.6, 0, 43], 0.5, { arc: 1.2, clip: 'flip' }));
        shot(g, [-8, 4, 50], [0, 1.5, 38], { fov: 50 });
        const pass = Q.glide(g, bus, [[0, 0, 30], [0, 0, 14]], 2.6);
        await Q.pause(g, 0.8); g.say('bus.2', { wait: false }); g.sfx('scream', { vol: 0.5 }); g.shake(0.3);
        await pass; bus.remove(); horse.remove();
        await talk(g, 'bus.3', { 3: { cam: 'close', front: true, anim: 'disgusted' } });
      });
    } },

    { id: 'search', title: 'Asking around', film: [1575, 1645], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(0, 26, Q.N));
      g.music('school');
      const squad = g.extras('cheer', 'student:cheer', [P3(11, 18, -1.4), P3(12, 20, -1.5), P3(11.5, 22, -1.6), P3(13, 19, -1.5)], { base: 'cheer', held: { handR: 'pompom', handL: 'pompom' } });
      squad[0].data.voice = 'girl';
      const kids = pupils(g, [P3(-5, 16, 1), P3(5, 12, -1), P3(-4, 6, 2), P3(6, 4, -2), P3(-8, -4, 0.5), P3(8, -4, -0.5), P3(18, 2, -1.5), P3(-14, 14, 1)]);
      Q.shy(g, kids, { r: 6 });
      const gwen = g.spawn('gwen', 'gwen'), tiff = g.spawn('tiffany', Q.rel(g, gwen, 0, 1.4, Math.PI));
      const gary = Q.sit(g.spawn('gary', P3(17.1, 12.6, Q.yawTo([17.1, 0, 12.6], [16, 0, 12]))), 0.45), xav = Q.sit(g.spawn('xavier', P3(14.8, 0 + 12.4, Q.yawTo([14.8, 0, 12.4], [16, 0, 12]))), 0.45);
      const coach = thing(g, 'academy/coach2', P3(-16, 18, Q.N), { size: [2, 2, 3] });
      const teacher = g.spawn('teacher', 'townsman:old', P3(-16, 18), { name: 'Instructor' }); teacher.attach(coach, [0.3, 1.3, 1.2], { base: 'sit' });
      const learner = g.spawn('learner', 'student:boy', P3(-16, 18)); learner.attach(coach, [-0.3, 1.3, 1.2], { base: 'sit' });

      g.secret('founder', P3(-27, -25));
      g.coinLine([0, 0, 22], [0, 0, 13], 5); g.coinRing([0, 0, 2], 4, 10); g.coinLine([6, 0, 0], [24, 0, 0], 8);
      Q.smashables(g, [[-26, 22], [26, 24], [24, -24], [-12, 24]], ['barrel', 'crate', 'urn', 'hay']);
      Q.extra(g, P3(8, -24), 'Read the notice board', async () => Q.note(g, 'Notice board', 'Pep rally today!\nLute club seeks members. Any members.\nLost: one newt.'));
      Q.extra(g, P3(0, 4), "Read the founder's plaque", async () => Q.note(g, 'Our founder', 'Sir Reginald Worcestershire.\nHe pronounced it differently too.'));
      Q.extra(g, P3(-21.5, 9), 'Peek into a carriage', async () => { g.sfx('honk' in g ? 'honk' : 'kazoo'); g.toast('A fuzzy pair of dice hangs from the reins.', 2.5); });

      await g.reach('yard', { text: 'Enter the courtyard', r: 3 });
      await scene(g, async () => {
        await talk(g, 'cheer', { 1: { all: squad, yaw: -1.5, up: 0.1 } });
        await talk(g, 'search', { 1: { cam: 'medium', to: donkey, anim: 'point', turn: true } });
      });

      const leads = { lot: { at: 'lot', label: 'Ask the student driver' }, gwen: { at: gwen, label: 'Ask the students' }, gary: { at: 'gamers', label: 'Ask the gamers' } };
      let found = false;
      while (!found) {
        g.counter('Leads', 3 - Object.keys(leads).length, 3);
        const k = await g.useAny(leads, { text: 'Ask around the courtyard for Arthur', r: 3, auto: Object.keys(leads)[0] });
        delete leads[k];
        if (k === 'lot') {
          await scene(g, async () => {
            await talk(g, 'drive', { 1: { shot: [[-11, 2.5, 12], [-16, 1.8, 18], { fov: 45 }] } });
            g.sfx('neigh'); await Q.glide(g, coach, [[-15, 0, 8], [-19, 0, -2], [-22, 0, -14]], g.dur(2.2, 0.2), { ease: Q.easeIn });
            g.sfx('crash'); g.sfx('wood_break'); g.shake(0.3); g.fx('splinters', { pos: [-22, 1, -14], scale: 2 }); coach.remove(); teacher.remove(); learner.remove();
            Q.arrange(g, { donkey: 'moatside', puss: Q.rel(g, 'moatside', 1.4, 0.2, -1), shrek: Q.rel(g, 'moatside', -1, -2.5) });
            await talk(g, 'donkey', { 1: { cam: 'medium', front: true }, 2: { cam: 'close', to: donkey, anim: 'shrug' } });
          });
          Q.heel([donkey, puss], shrek);
        } else if (k === 'gwen') {
          await scene(g, async () => {
            shrek.place(Q.rel(g, gwen, 2.6, 0.7, -Math.PI / 2));
            await talk(g, 'gwen', { 1: { cam: 'two', from: tiff, to: tiff, anim: 'hair_flip' }, 2: { cam: 'medium', to: gwen, anim: 'wave' }, 3: { cam: 'close', to: gwen, anim: 'disgusted', turn: true } });
            g.sfx('scream', { vol: 0.4 }); gwen.run(P3(-24, -24), { gait: 'panic_run' }); tiff.run(P3(-20, -26), { gait: 'panic_run' }); await Q.pause(g, 1.2);
          });
          gwen.remove(); tiff.remove();
        } else {
          await scene(g, async () => {
            shrek.place(P3(16, 15.5, Q.N));
            await talk(g, 'gary', { 1: { cam: 'medium', to: xav, anim: 'fist_pump' }, 2: { cam: 'high', to: shrek }, 3: { cam: 'low', to: gary }, 4: { cam: 'medium', to: shrek, anim: 'point' } });
          });
          // Gary wants a demonstration of ogre strength first? Keep it light: a dice roll for directions.
          found = true;
        }
      }
      g.counter(null);
      if (leads.lot) { coach.remove(); teacher.remove(); learner.remove(); }
      await g.reach('passage', { text: 'Head for the jousting field', r: 3 });
    } },

    { id: 'joust', title: 'The lists', film: [1645, 1668], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, 'fieldGate');
      g.music('joust'); ctl(g, { fans: 'cheer' });
      const steed = g.spawn('steed', 'horse:barded', 'foeStart'), lance = g.spawn('lancelot', 'lancelot:helmet', 'foeStart', { held: 'lance' }); mount(g, lance, steed);
      const nag = g.spawn('nag', 'horse:bay', 'rideStart'), squire = g.spawn('artie', 'artie:armour', 'rideStart', { held: 'lance', name: 'Squire' }); mount(g, squire, nag);
      const mine = g.spawn('mine', 'horse:black', 'stable');
      Q.smashables(g, [[52, 8], [54, -8], [60, 20]], ['hay', 'barrel', 'hay']); g.coinLine([46, 0, 0], [62, 0, 3], 7);
      await g.reach('lists', { text: 'Watch the joust', r: 3 });
      await scene(g, async () => {
        Q.gather(g, [donkey, puss]);
        shot(g, [FIELD[0] + 6, 1.5, -26], up(steed.pos, 2), { fov: 40 }); steed.anim('rear_up'); g.sfx('neigh'); await Q.pause(g, 1.2);
        g.sfx('gallop'); g.sfx('horn', { vol: 0.6 });
        Q.chaseCam(g, () => [[FIELD[0] - 12, 2.5, steed.pos[2] * 0.5 + 6], [FIELD[0], 1.8, 0], 50], { blend: 0 });
        lance.pose('ride_gallop'); squire.pose('ride_gallop');
        Q.glide(g, steed, [[FIELD[0] + 2.2, 0, 20]], 3.6); await Q.glide(g, nag, [[FIELD[0] - 2.2, 0, 1]], 1.9, { stay: true });
        g.slowmo(0.3, 0.5); g.fx('splinters', { pos: squire.chest, scale: 2 }); g.fx('hit_heavy', { pos: squire.chest }); g.sfx('wood_break'); g.sfx('clang'); g.sfx('cheer');
        Q.free(squire); squire.hold(null); Q.glide(g, nag, [[FIELD[0] - 2.2, 0, -36]], 3);
        await Q.fling(g, squire, 'fallen', { dur: 1.2, arc: 4, sfx: 'clang' });
        await talk(g, 'joust', { 1: { cam: 'medium', to: puss, anim: 'thumbs_up' } });
      });
      Q.lie(squire); squire.stopAnim();
      // Shrek has a go on the practice course.
      await Q.act(g, mine, 'Borrow a horse', { text: 'Borrow a horse and try the course', r: 3.5, anim: 'grab' });
      g.sfx('neigh'); mount(g, shrek, mine); shrek.hold('lance');
      const X = FIELD[0];
      const course = [[X - 14, 0, 30], [X - 16, 0, 0], [X - 14, 0, -30], [X - 4, 0, -36], [X - 2.5, 0, -20], [X - 2.5, 0, 20], [X - 6, 0, 36], [X - 20, 0, 24], [X - 22, 0, -10], [X - 14, 0, -32]];
      const r = await g.game('ride', { text: 'Ride the jousting course', path: course, vehicle: mine, speed: 13, width: 2.2, gates: 10, obstacles: 5, obstacle: 'haybale', count: 'Rings', label: 'Jump' });
      g.vars.joust = r.score;
      // One clean strike on the quintain.
      await Q.blink(g, () => { mine.place(P3(X - 14, 10, Q.N)); });
      thing(g, 'academy/quintain', P3(X - 12.6, -6)); const arm = thing(g, 'academy/quintarm', [X - 12.6, 2.3, -6]);
      shot(g, [X - 20, 3, -2], [X - 13.5, 2, -5], { fov: 50 });
      Q.glide(g, mine, [[X - 14, 0, -4]], g.dur(3, 0.5));
      await timing(g, { text: 'Strike the quintain!', label: 'Strike', rounds: 1, speed: 1.2, good: 'Bullseye!', onStep: (g, i, ok) => { if (!ok) { g.sfx('whoosh'); } } });
      mine.place(P3(X - 14, -5, Q.N)); g.fx('hit_heavy', { pos: [X - 13.8, 2.3, -6] }); g.sfx('clang'); g.sfx('cheer'); g.shake(0.4); arm.to({ yaw: 12 }, 1.5, Q.easeOut);
      await Q.pause(g, 1);
      await scene(g, async () => {
        await Q.blink(g, () => { Q.free(shrek); shrek.hold(null); mine.remove(); Q.arrange(g, { shrek: P3(68, 4, Q.E), donkey: P3(67, 6, Q.E), puss: P3(67.5, 2.5, Q.E), steed: P3(X + 2.2, 4, -Q.E) }); lance.pose('ride'); lance.wear('armour'); });
        await talk(g, 'win', { 1: { cam: 'low', front: true, anim: 'fist_pump', with: () => g.sfx('cheer') }, 2: { cam: 'close', to: puss } });
      });
    } },

    { id: 'wrong', title: 'The wrong heir', film: [1668, 1722], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(68.5, 6, Q.E));
      const artie = Q.lie(g.spawn('artie', 'artie:armour', 'fallen', { name: 'Squire' }));
      const steed = g.spawn('steed', 'horse:barded', 'knights'), lance = g.spawn('lancelot', 'knights'); mount(g, lance, steed);
      const team = g.extras('jock', ['bohort', 'student:jock', 'knight:squire', 'student:jock'], [P3(89, -22, -2), P3(90, -19, -1.8), P3(88, -24, -2.4), P3(91, -21, -2)]);
      g.music('mischief', { level: 0.5 });
      await scene(g, async () => {
        Q.gather(g, [donkey, puss]);
        await Q.go(shrek, P3(69.6, 6, Q.E)); g.sfx('thud'); g.sfx('clang', { vol: 0.4 });
        await talk(g, 'step', { 1: { shot: [[70, 10, 6.5], [70, 0, 6], { fov: 40 }] }, 2: { cam: 'high', to: shrek, pre: async () => { await Q.go(shrek, P3(68.3, 5.5, Q.E)); Q.stand(artie); await artie.anim('get_up', { dur: 0.8 }); artie.wear('tunic'); } }, 3: { cam: 'close', to: artie, anim: 'shush' } });
        Q.go(artie, P3(56, 10), { speed: 1.5 });
      });
      g.world.enable('tilt', false);
      await g.reach(P3(83, -17), { text: 'Go and greet "the king"', r: 4 });
      await scene(g, async () => {
        shrek.place(P3(83.5, -18, Q.yawTo([83.5, 0, -18], [86, 0, -20]))); Q.gather(g, [donkey, puss]);
        await talk(g, 'wrong.1', { 1: { cam: 'two', from: lance, to: lance, anim: 'bow' } });
        steed.anim('rear_up'); g.sfx('neigh'); await Q.pause(g, 0.5);
        Q.free(lance); await Q.fling(g, lance, P3(85.5, -19), { arc: 1, sfx: 'clang', stars: false }); steed.run(P3(110, -40), { direct: true });
        Q.startle(g, team); await Q.pause(g, 0.6); lance.stopAnim(); lance.anim('get_up', { dur: 0.6 });
        await talk(g, 'wrong.2', { 2: { cam: 'medium', to: lance, turn: true, anim: 'disgusted' } });
      });
      steed.remove();
      await charge(g, { text: 'Hoist "Arthur" over your shoulder', label: 'Hoist', good: 'Hup!' });
      lance.attach(shrek, [0.5, 1.7, 0], { base: 'carried', yaw: Math.PI });
      chat(g, ['wrong.3', 'wrong.4']);
      await carry(g, { goal: P3(64, 0), text: 'Carry off the future king', label: 'Grip', r: 3, onTug: () => { lance.anim('struggle', { dur: 0.5 }); g.sfx('clang', { vol: 0.3 }); } });
      await scene(g, async () => {
        await talk(g, 'wrong.5', { 5: { cam: 'medium', front: true, on: shrek, zoom: 1.3 } });
        artie.place(P3(50, 2, -Q.E)); artie.walk(P3(36, 0), { speed: 1.6 });
        shot(g, shrek.at(1, 2.6, -2), artie, { fov: 35 }); await Q.pause(g, 1.8);
        Q.free(lance); lance.place(Q.rel(g, shrek, 1.2, 0.5)); lance.anim('knockdown'); g.sfx('clang'); g.sfx('body_fall'); g.fx('land_dust', { pos: [...lance.pos] });
        shrek.turn(artie);
        await talk(g, 'after', { 1: { cam: 'medium', front: true, anim: 'point' } });
      });
    } },

    { id: 'after', title: 'After that squire', film: [1722, 1743], set: 'q-academy', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(58, 0, -Q.E));
      const artie = g.spawn('artie', P3(46, 0, -Q.E));
      g.music('chaos', { level: 0.6 });
      g.coinLine([54, 0, 0], [10, 0, 0], 14);
      const kids = pupils(g, [P3(26, 3), P3(24, -3), P3(14, 4), P3(12, -5)]); Q.shy(g, kids, { r: 7 });
      await g.game('chase', { target: artie, path: [P3(30, 0), P3(14, -2), P3(6, -12), P3(0, -24)], speed: 6.5, r: 14, text: 'Chase after Arthur!' });
      artie.remove(); g.sfx('door_slam', { at: 'hallDoor' });
      const gwen = g.spawn('gwen', Q.rel(g, shrek, 0, 2.5, Math.PI), { held: 'scroll' }), tiff = g.spawn('tiffany', Q.rel(g, shrek, 1.5, 3.5, Math.PI));
      await scene(g, async () => {
        Q.gather(g, [donkey, puss]);
        await talk(g, 'petition', { 1: { cam: 'ots', to: shrek, anim: 'give' }, 2: { cam: 'close', to: gwen, push: 0.15, react: [[tiff, 'laugh']] } });
        g.sfx('pop'); await Q.pause(g, 0.6); await Q.outro(g, 0.6);
      });
    } },
  ],
};
