// 9. The New Mascot
import lines from './lines/pep-rally.js';
import * as Q from './play/lib.js';
import { scan, timing, dodge } from './play/games.js';
import { RIM } from './sets/school.js';
const { ctl, talk, scene, shot, chat, span, thing } = Q;

const P3 = (x, z, yaw = 0) => [x, 0, z, yaw];
const GYM = { ambience: 'gym' };
const HANG = [RIM[0], RIM[1] - 2.05, RIM[2] + 0.3, 0];
function trio(g, at, who = ['donkey', 'puss']) { const shrek = g.hero('shrek', at, { cam: { dist: 5.5 } }); return { shrek, ...Q.party(g, shrek, { who }) }; }
const openGym = g => { g.world.enable('gymdoor', false); g.prop('gymdoor').state = 1; g.prop('lockerdoor').state = 1; };
const crowd = (g, a, sfx, vol = 0.6) => { ctl(g, { crowd: a }); if (sfx) g.sfx(sfx, { vol }); };
const seat = (g, id, cast, at) => { const a = Q.sit(g.spawn(id, cast, at), 0.5); a.mode = 'fixed'; return a; };
// Everyone in the gym.
function rally(g, o = {}) {
  openGym(g);
  const c = {
    principal: g.spawn('principal', 'principal', { held: o.mega === false ? undefined : 'megaphone' }),
    lance: seat(g, 'lancelot', 'lancelot:tunic', 'jocks'), bohort: seat(g, 'bohort', 'bohort:tunic', 'jocks2'),
    gary: seat(g, 'gary', 'gary', 'nerds'), xav: seat(g, 'xavier', 'xavier', 'nerds2'),
    gwen: seat(g, 'gwen', 'gwen', 'gwen'), tiff: seat(g, 'tiffany', 'tiffany', 'tiff'),
  };
  c.mascots = g.extras('mascot', ['student:mascot', 'student:mascot2'], [P3(6.5, -14, -0.5), P3(7.8, -13, -0.7)]);
  c.band = ['horn', 'tuba', 'drum', 'flute'].map((h, i) => g.spawn('band' + i, 'student:band', P3(-7.5 + i * 1.3, -19.5 + (i % 2) * 1.2, 0.4), { held: h, base: h === 'drum' ? 'play_drum' : 'play_horn' }));
  c.artie = g.spawn('artie', o.artie || HANG);
  if (!o.artie) Q.hold(c.artie, HANG, 'hang');
  c.front = [c.lance, c.bohort, c.gary, c.xav, c.gwen, c.tiff];
  return c;
}
const band = (c, on) => c.band.forEach((b, i) => b.pose(on ? (i === 2 ? 'play_drum' : 'play_horn') : 'idle'));

export default {
  id: 'pep-rally', lines, sets: ['q-school'], cast: ['shrek', 'donkey', 'puss', 'artie', 'monitor', 'principal', 'lancelot:tunic', 'bohort:tunic', 'gary', 'xavier', 'gwen', 'tiffany', 'student:mascot', 'student:mascot2', 'student:band', 'student:jock', 'student:boy', 'student:girl'],
  beats: [
    { id: 'hall', title: 'Locker trouble', film: [1743, 1758], set: 'q-school', async run(g) {
      const { shrek, puss } = trio(g, 'start', ['puss']);
      const donkey = Q.hold(g.spawn('donkey', [-3.05, 0.08, 38.4, Q.E]), null); donkey.show(false);
      const door = g.prop('lockerdoor');
      const kids = g.extras('kid', ['student:boy', 'student:girl'], [P3(1, 48, 0.5), P3(-1, 44, -0.4), P3(1.5, 30, 0)]);
      Q.shy(g, kids, { r: 7, to: [P3(2, 21), P3(-2, 21)] });
      g.music('mischief', { level: 0.5 });
      await Q.opening(g, 'intro.1', [1.8, 3.5, 40], [0, 1.5, 60], [1, 2.4, 50]);
      chat(g, 'hall.1', { anim: 'look_around' });
      g.coinLine([0, 0, 57], [0, 0, 49], 6);
      g.secret('armour', P3(-2.6, 61.5));
      Q.smashables(g, [[2.6, 55], [-2.6, 54], [2.6, 48]], ['crate', 'urn', 'barrel']);
      Q.extra(g, P3(2.4, 44), 'Read the notice board', () => Q.note(g, 'Notice board', 'Detention: now with extra gruel.\nBake sale: dragon-fire toasted.\nJousting tryouts: bring own teeth.'));
      Q.extra(g, P3(2, 34), 'Admire the trophies', async () => { g.sfx('chime'); g.toast('Every trophy is engraved "Lancelot". Even the one for humility.', 3); });
      Q.extra(g, P3(2, 58), 'Knock on the armour', async () => { g.sfx('clang'); g.sfx('oink', { delay: 0.4 }); g.toast('Something inside oinks.', 2); });

      // Search a few lockers before the rattling one.
      const finds = [['pompom', 'A pile of pom-poms. No Arthur.'], ['bookstack', 'Homework from three centuries ago. No Arthur.'], ['appleBig', 'A very old apple. No Arthur.']];
      let n = 0;
      await g.useAll({ a: { at: P3(-2.3, 47.5), label: 'Check locker' }, b: { at: P3(-2.3, 42.3), label: 'Check locker' }, c: { at: P3(-2.3, 44.9), label: 'Check locker' } }, { text: 'Search the lockers for Arthur', count: 'Lockers', r: 2, each: async k => {
        const z = { a: 47.5, b: 42.3, c: 44.9 }[k], [m, t] = finds[n++];
        shrek.turn(Q.W); shrek.anim('open', { dur: 0.5 }); g.sfx('door_open'); g.toast(t, 2.2);
        const p = thing(g, m, [-2.4, 1.4, z], { data: { s: m === 'bookstack' ? 1.6 : 1 } }); g.leap(p, [-1.5, 0.15, z + 0.6], 0.5, { arc: 0.5, spin: 1 });
        if (n === 2) g.sfx('knock', { at: 'locker' });
        await Q.pause(g, 0.5);
      } });
      const rattle = g.every(() => { door.state = Math.max(0, Math.sin(g.time * 30)) * 0.04 * (Math.sin(g.time * 3) > 0 ? 1 : 0); });
      let knock = true; g.bg(async () => { while (knock) { g.sfx('door_bash', { at: 'locker', vol: 0.6 }); await g.wait(2); } });
      await Q.act(g, 'lockerAt', 'Open the rattling locker', { text: 'Something is rattling in that locker', anim: 'open', r: 2.2 });
      rattle(); knock = false;
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0.8, 40.2, -2.2), puss: P3(1.2, 37, -1.2) });
        shot(g, [2.6, 2, 36], [-2, 1.2, 38.6], { fov: 50 });
        donkey.show(true); g.sfx('door_slam'); await door.to({ state: 1 }, 0.2);
        await g.leap(donkey, [-0.8, 0, 38.4], 0.5, { arc: 0.6 }); Q.free(donkey); donkey.turn(Q.N, true);
        const bullies = g.extras('bully', 'student:jock', [P3(0.5, 30, 0), P3(-0.8, 29, 0)], { base: 'laugh_loop' });
        g.sfx('laugh_crowd', { vol: 0.4 });
        for (const b of bullies) b.run(P3(b.pos[0], 21), { speed: 4 }).then(() => b.remove());
        await talk(g, 'locker', { 1: { cam: 'medium', front: true, anim: 'bray', look: false } });
      });
    } },

    { id: 'door', title: 'Mascot contest', film: [1758, 1798], set: 'q-school', async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(0, 37, Q.N));
      const door = g.prop('gymdoor'); g.prop('lockerdoor').state = 1;
      const monitor = g.spawn('monitor', 'monitor', { base: 'arms_crossed' });
      const mascots = g.extras('mascot', ['student:mascot', 'student:mascot2'], [P3(-0.6, 23.5, Q.N), P3(0.8, 24, Q.N)]);
      g.music('mischief', { level: 0.5 });
      g.coinLine([0, 0, 34], [0, 0, 29], 4);
      await g.reach(P3(0, 28), { text: 'Head for the gymnasium', r: 2 });
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0, 27.5, Q.N), donkey: P3(1.6, 28.5, Q.N), puss: P3(-1.4, 28, Q.N) });
        await talk(g, 'door.1', { 1: { shot: [[2.6, 2.2, 26.5], [0.3, 1.4, 22.5], { fov: 50 }], anim: 'cheer_once' } });
        monitor.anim('beckon'); door.to({ state: 1 }, 0.5); g.sfx('door_open'); g.sfx('cheer', { vol: 0.3 });
        for (const m of mascots) m.walk(P3(m.pos[0], 15), { direct: true, speed: 3 }).then(() => m.remove());
        await Q.pause(g, 1.6); door.to({ state: 0 }, 0.4);
        g.fx('idea', { pos: shrek.top, actor: shrek }); g.sfx('chime');
        await Q.go(shrek, P3(0.3, 23.2, Q.N), { timeout: 3 });
        Q.arrange(g, { donkey: P3(1.9, 24.6, -2.6), puss: P3(-1.2, 24.2, 2.6) });
        await talk(g, ['door.2', 'inspect.1', 'inspect.2'], {
          'door.2': { cam: 'ots', to: monitor, anim: 'thumbs_up' },
          'inspect.1': { cam: 'close', to: shrek, anim: 'reach' },
          'inspect.2': { cam: 'close', to: monitor, with: () => { g.sfx('stretch'); shrek.boing(0.6); } },
        });
      });

      // Endure the inspection.
      Q.arrange(g, { shrek: P3(0, 24, Q.N), donkey: P3(1.8, 24.8, -1.9), puss: P3(-1.5, 24.6, 1.9) }); monitor.place(P3(1.3, 22, -0.7));
      shot(g, [-1.6, 2.3, 20.6], [0.2, 1.2, 24.4], { fov: 62, tall: 1 });
      shrek.emote('effort'); shrek.effect('sweat', 1);
      const endure = (dur, text) => g.game('balance', { text, label: 'Composure', dur, drift: 0.8, quiet: true, hint: 'Keep a straight face with {move}',
        onTick: (g, s) => { shrek.squash = (s.v - 0.5) * 0.8; }, onStep: (g, i, ok) => { if (!ok) { shrek.anim('hit'); g.sfx('grunt'); monitor.anim('think_tap'); } } });
      const poke = (a, clip, sfx) => { a.anim(clip); g.after(0.25, () => { g.sfx(sfx); g.fx('hit', { pos: shrek.at(0, 1, -0.3) }); shrek.anim('hit'); shrek.boing(0.8); g.shake(0.3); }); };
      monitor.pose('tug');
      await endure(4, 'Keep a straight face while your "costume" is inspected');
      monitor.pose('arms_crossed');
      puss.effect('claws', 1); g.sfx('sword_draw', { rate: 1.6 });
      await g.say('inspect.3', { to: 'monitor' }); poke(puss, 'claw', 'swish');
      await endure(3, 'Those claws are definitely not hurting');
      puss.effect('claws', 0);
      donkey.turn(1.2, true); await g.say('inspect.4', { to: 'monitor' }); poke(donkey, 'buck', 'punch_heavy');
      await endure(3.5, 'A real ogre would flinch. Do not flinch');
      await scene(g, async () => {
        shrek.squash = 0; donkey.turn(monitor, true);
        await talk(g, span(g, 'inspect', 5), { 5: { cam: 'close', to: monitor }, 6: { shot: [[0.6, 1.5, 21], [1.8, 1.3, 24.8], { fov: 50 }], to: monitor, anim: 'rear_up' }, 7: { cam: 'medium', to: donkey, anim: 'shove', turn: true } });
        shrek.effect('sweat', 0); shrek.emote('neutral');
        monitor.anim('shrug'); monitor.pose('idle'); await Q.go(monitor, P3(2.6, 22, Q.W), { timeout: 2 });
      });
      Q.heel([donkey, puss], shrek);
      shrek.place(P3(0, 21.8, Q.N)); Q.arrange(g, { donkey: P3(1.6, 24, Q.N), puss: P3(-1.6, 23.8, Q.N) }); shot(g, [-2.4, 2.6, 26.5], [0.3, 1.8, 20.5], { fov: 55 });
      await g.game('mash', { text: 'Make a grand entrance!', label: 'Burst in', count: 10, anim: 'shove', sfx: 'door_bash', quiet: true });
      g.world.enable('gymdoor', false); g.sfx('door_slam'); g.shake(0.5); await door.to({ state: 1 }, 0.25, Q.easeOut); Q.unfollow(g); Q.heel([donkey, puss], shrek);
      await g.reach('gymIn', { text: 'March into the gym', r: 2.5 });
    } },

    { id: 'gym', title: 'The new mascot', film: [1798, 1834], set: 'q-school', stage: GYM, async run(g) {
      const { shrek, donkey, puss } = trio(g, 'gymIn');
      const c = rally(g); c.artie.show(false);
      g.music('pep', { level: 0.5 }); crowd(g, 'sit');
      await scene(g, async () => {
        Q.gather(g, [donkey, puss]);
        shot(g, [0, 6, 18], [0, 2, -10], { fov: 55, to: [0, 4, 12], dur: 3 }); await Q.pause(g, 1.5);
        await talk(g, 'gym', {
          1: { shot: [c.principal.at(1.6, 1.7, 3.2), c.principal.at(0, 1.4, 0), { fov: 40 }], anim: 'present', look: false, post: () => { g.sfx('record_scratch'); g.sfx('gasp'); band(c, false); g.music('none'); } },
          2: { cam: 'medium', front: true, anim: 'fist_pump', look: false, pre: () => { Q.arrange(g, { shrek: P3(0, 6, Q.N), donkey: P3(2, 7.5, Q.N), puss: P3(-1.8, 7.5, Q.N) }); } },
        });
      });
      // Hype the gym.
      shrek.place(P3(0, 4, 0)); donkey.place(P3(2.4, 3, 0)); puss.place(P3(-2.2, 3, 0));
      band(c, true); donkey.pose('dance'); puss.pose('dance2'); shrek.pose('dance_silly');
      let hype = 0.1; g.meter('School spirit', hype);
      g.cam.orbit(shrek, { radius: 6.5, height: 2.4, from: -0.7, to: 0.7, dur: 16, fov: 50 });
      await g.game('rhythm', { text: 'Hype up the gym!', music: 'pep', beats: 20, lanes: 2, labels: { attack: 'Cheer', jump: 'Stomp' }, anim: ['cheer_once', 'stomp', 'fist_pump'],
        onStep: (g, i, ok) => {
          hype = Q.clamp(hype + (ok ? 0.06 : -0.04)); g.meter('School spirit', hype);
          crowd(g, hype > 0.45 ? 'cheer' : hype > 0.25 ? 'clap' : 'sit');
          if (ok && i % 5 === 4) { g.sfx('cheer', { vol: 0.5 }); g.fx('confetti', { pos: [0, 5, 3] }); g.fx('music_notes', { pos: [-6, 2, -18] }); }
          if (!ok && i % 3 === 0) g.sfx('boo', { vol: 0.3 });
        } });
      g.meter(null); crowd(g, 'cheer', 'cheer'); g.fx('confetti', { pos: [0, 5, 3], scale: 2 });
      for (const a of [shrek, donkey, puss]) a.pose('idle');
      shrek.turn(Q.N, true); Q.unfollow(g); Q.heel([donkey, puss], shrek);
      g.coinLine([0, 0, 1], [3, 0, -9], 6);
      Q.smashables(g, [[-8.5, 12], [8.5, 12], [-8.5, -14]], ['barrel', 'crate', 'barrel']);
      await Q.act(g, c.principal, 'Borrow the megaphone', { text: 'Borrow the principal\'s megaphone', anim: 'take', r: 2.8 });
      c.principal.hold(null); shrek.hold('megaphone'); c.principal.anim('recoil'); band(c, false);
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(2, -10, 0), donkey: P3(0, -9, 0.4), puss: P3(3.5, -9, -0.3) });
        await talk(g, 'ask', { 1: { cam: 'medium', front: true, look: false } });
        Q.react(c.front, 'point'); Q.lookAll(c.front, RIM); g.sfx('laugh_crowd'); crowd(g, 'cheer');
        shot(g, [0, 2.5, -6], [10.5, 1.2, -5], { fov: 50 }); await Q.pause(g, 1.2);
      });
    } },

    { id: 'hoop', title: 'Hanging around', film: [1834, 1900], set: 'q-school', stage: GYM, async run(g) {
      const { shrek, donkey, puss } = trio(g, P3(1, -9, Q.N));
      const c = rally(g, { mega: false }); band(c, false); crowd(g, 'cheer'); g.music('mischief', { level: 0.5 });
      const { artie } = c;
      // Find where everyone is pointing.
      shrek.show(false); donkey.show(false); puss.show(false);
      await scan(g, { text: 'Look where everyone is pointing', from: [1, 2, -8], yaw: Q.N + 1.1, pitch: 0.05, range: 1.6, fov: 50, scope: false, cone: 0.12, count: 'Found', quiet: true,
        hint: 'Look around with {move}', targets: [{ at: artie, label: 'Arthur!' }] });
      for (const a of [shrek, donkey, puss]) a.show(true);
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(0.8, -14.5, Q.N), donkey: P3(6.5, -7, Q.E), puss: P3(-1.5, -14, Q.N) });
        shot(g, [-0.8, 2.2, -13.8], [0, 2.7, -18], { fov: 45, push: 0.1, dur: 2 }); await Q.pause(g, 1.4);
        await talk(g, 'hoop', {
          1: { cam: 'medium', front: true, anim: 'high_five', react: [[c.bohort, 'high_five', 'laugh', 0.1]] },
          2: { cam: 'medium', to: c.lance, anim: 'stomp' },
          3: { cam: 'close', to: donkey, anim: 'point', post: async () => { crowd(g, 'cheer', 'laugh_crowd'); Q.react([c.gary, c.xav], 'laugh'); g.cam.frameAll([c.gary, c.xav], { yaw: Q.E, up: 0.1 }); await Q.pause(g, 1.4); } },
        });
      });
      await Q.act(g, 'under', 'Get Artie down', { text: 'Get Artie down from the hoop', anim: 'reach', r: 2.5 });
      shrek.place(P3(0.9, -16.6, -2.6));
      shot(g, [-3.8, 2.8, -13.5], [0.3, 2, -17.3], { fov: 50 });
      await g.game('tug', { text: 'Tug Artie free of the net', label: 'Tug', pull: 0.08, pose: false, anim: 'grab', quiet: true, onTick: (g, s) => { artie.pos[1] = HANG[1] - s.v * 0.4; artie.roll = Math.sin(s.t * 20) * 0.05; } });
      g.sfx('rip'); await g.leap(artie, [0, 0.6, -17.6], 0.4, { arc: 0.1, stay: true }); artie.roll = 0; artie.pose('struggle');
      await scene(g, async () => {
        Q.arrange(g, { shrek: P3(1.3, -16.9, -2.2), donkey: P3(3, -15, -2.2), puss: P3(-2.4, -15.5, 2.4) });
        await talk(g, 'eat', {
          1: { cam: 'medium', front: true, to: shrek },
          2: { shot: [[2, 3, -12], [11, 1.8, -4], { fov: 50 }], with: () => { crowd(g, 'cheer', 'cheer'); c.principal.pose('cheer'); Q.react(c.front, 'fist_pump'); } },
        });
        artie.pos[1] = 0; Q.free(artie); artie.place(P3(-1, -16.2, 1.2)); shrek.place(P3(1, -15.6, -1.9)); crowd(g, 'sit'); c.principal.pose('idle');
        await talk(g, 'news', {
          1: { shot: [[0.4, 1.9, -11.8], [0, 1.4, -15.9], { fov: 45 }], to: artie, anim: 'present', post: () => { g.sfx('gasp'); Q.react(c.front, 'gasp'); } },
          2: { cam: 'medium', front: true, anim: 'laugh', react: [[c.bohort, 'high_five']], post: () => { g.sfx('sad_trombone'); crowd(g, 'cheer', 'laugh_crowd'); c.band[1].pose('play_horn'); } },
        });
        crowd(g, 'sit'); c.band[1].pose('idle');
        await Q.persuade(g, artie, [1, { n: 2, yesAnim: 'gasp' }], { label: 'Convincing Artie', side: -1 });
      });
    } },

    { id: 'speech', title: 'A royal farewell', film: [1900, 1960], set: 'q-school', stage: GYM, async run(g) {
      const c = rally(g, { mega: false, artie: P3(-1, -14, 0.3) }); band(c, false); crowd(g, 'sit');
      const { artie } = c;
      const shrek = g.spawn('shrek', P3(1.5, -14.5, -0.5)), donkey = g.spawn('donkey', P3(3.2, -15, -0.4)), puss = g.spawn('puss', P3(2.6, -13.5, -0.4));
      g.music('tender', { level: 0.4 });
      await Q.become(g, artie, { sub: 'Say a few words', cam: { dist: 5 } });
      await g.reach('speech', { text: 'Take centre court', r: 2 });
      artie.place('speech');
      await scene(g, async () => { await talk(g, 'speech.1', { 1: { shot: [[0, 7, -16], [0, 1, -2], { fov: 55, to: [0, 5, -12] }], anim: 'present', look: false } }); });

      // Pick out the people Artie wants to address.
      const address = async (who, line, text, after) => {
        await g.use(Q.off(g, who, who.pos[0] > 0 ? -4 : 4, 0), 'Point', { text, r: 3.5, anim: 'point' });
        artie.turn(who, true);
        shot(g, artie.at(1.6, 2.2, -2.6), who.eye, { fov: 50 });
        await timing(g, { text: 'Deliver the line with royal flair', label: 'Decree', rounds: 1, good: 'So decreed!', quiet: true, onStep: (g, i, ok) => { if (!ok) { artie.anim('stumble'); g.sfx('laugh_crowd', { vol: 0.4 }); } } });
        await scene(g, async () => {
          await talk(g, line, { [line]: { cam: 'low', to: who, anim: 'point' } });
          Q.frame(g, who, 'medium', { from: artie }); after(); await Q.pause(g, 1.3);
        });
      };
      g.music('royal', { level: 0.5 });
      await address(c.lance, 'speech.2', 'Address the jousting team', () => { Q.react([c.lance, c.bohort], 'gasp', { face: 'fear' }); g.sfx('gasp'); crowd(g, 'clap', 'aww'); });
      await address(c.gwen, 'speech.3', 'Remind Gwen about your notes', () => { c.gwen.anim('disgusted'); c.tiff.anim('laugh'); g.sfx('rimshot'); });

      // The jocks pelt him with gym gear on the way out.
      crowd(g, 'boo', 'boo'); g.music('chaos', { level: 0.6 });
      await Q.blink(g, () => { artie.place(P3(0, 4, 0)); Q.arrange(g, { shrek: P3(-2.5, -1, 0), donkey: P3(2.5, -1.5, 0), puss: P3(1, -2, 0) }); });
      chat(g, ['exit.1', 'exit.2']);
      Q.chaseCam(g, () => [[0, 3.4, artie.pos[2] - 7], [0, 1.2, artie.pos[2] + 3], 55]);
      let z = 4, brag = Q.drip(g, 'exit.3');
      await dodge(g, { text: 'Dodge the flying gym gear!', at: P3(0, 4), yaw: 0, n: 7, gap: 2.6, warn: 1.2, warnSfx: 'throw', good: 'Missed me!',
        onTick: (g, s, dt) => { z = Math.min(13, z + dt * 0.9); artie.pos[2] = z; artie.speed = 1.5; },
        spawn: (g, h) => { h.mark = Q.marker(g, [h.pos[0], 0, z + 1], 1.1); return thing(g, h.i % 2 ? 'ball' : 'pompom', [h.i % 2 ? 10 : -10, 3, z], { data: { s: 1.6, spin: 8 } }); },
        move: (g, h, u) => { const x0 = h.i % 2 ? 10 : -10; h.obj.pos = [Q.lerp(x0, h.pos[0], u), Q.lerp(3, 1, u) + Math.sin(u * Math.PI) * 2.5, z]; h.mark.pos = [h.pos[0], 0, z]; h.mark.data.u = u; },
        strike: (g, h, hit) => { h.obj.remove(); h.mark.remove(); g.fx(h.i % 2 ? 'dust' : 'feathers', { pos: [h.pos[0], 0.5, z] }); g.sfx('boing', { vol: 0.5 }); if (h.i === 3) brag(); },
        clear: (g, h) => { h.obj.remove(); h.mark.remove(); } });
      artie.speed = 0; crowd(g, 'sit'); brag();
      await scene(g, async () => {
        Q.arrange(g, { artie: P3(0, 17, Q.N), shrek: P3(0.6, 15.2, 0), donkey: P3(2.5, 15, 0), puss: P3(-1.8, 15.5, 0) });
        artie.pose('cheer');
        await talk(g, 'exit.4', { 4: { cam: 'medium', to: artie } });
        shot(g, [0, 3, 6], [0, 1.8, 19], { fov: 50 });
        shrek.anim('shove'); g.sfx('whoosh'); artie.pose('idle');
        await g.leap(artie, [0, 0, 24], 0.6, { arc: 0.8, clip: 'launched' }); g.sfx('body_fall');
        for (const a of [shrek, donkey, puss]) a.walk(P3(a.pos[0] * 0.5, 25), { direct: true, speed: 3 });
        await Q.pause(g, 1.8); await Q.outro(g, 0.8);
      });
    } },
  ],
};
