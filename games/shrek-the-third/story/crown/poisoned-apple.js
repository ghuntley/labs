import lines from './lines/poisoned-apple.js';
import { chapter, sit, lie, stand, pin, react, turnAll, idle, prop, breakables, toss, bonk, thud, shot, move, frame, line, intro, fix, unfix, beat, mustQte, go, act, extra, trail, end, say, pick, mount, drop, facing, N, S, E, W } from './lib/kit.js';
import { lanes, timing, calls } from './lib/games.js';
import { ROAD } from './sets/woods.js';

function patrons(g, o = {}) {
  const P = {
    singer: g.spawn('singer', 'witch:singer', 'singer', { base: 'sing', name: 'Lounge Witch' }),
    hook: sit(g.spawn('hook', 'hook'), 0.53, 'play_piano'),
    tree: g.spawn('tree', 'tree:ed', 'tree', { name: 'Evil Tree', scale: 0.85 }),
    queen: g.spawn('evilqueen', 'queen', { held: 'stick' }),
    witch: g.spawn('witch2', 'witch:hag', 'witch', { held: 'stick' }),
    horseman: g.spawn('horseman', 'horseman'),
    strom: g.spawn('stromboli', 'stromboli', { held: 'tankard' }),
    rumple: g.spawn('rumple', 'rumple'),
    red: g.spawn('redhood', 'redhood', { base: 'arms_crossed', face: 'angry' }),
    cyc: g.spawn('cyclops', [6.2, 0, 2.2, W]),
    mabel: pin(g.spawn('mabel', 'mabel', { held: 'mug' })),
    p1: g.spawn('p1', 'pirate:deckhand', 'pirate1', { held: 'tankard' }), p2: g.spawn('p2', 'pirate:pegleg', 'pirate2', { held: 'tankard' }),
    d1: g.spawn('d1', 'dwarf:evil', 'dwarf1', { face: 'angry' }), d2: g.spawn('d2', 'dwarf:evil', 'dwarf2', { face: 'angry' }),
  };
  P.mob = [P.hook, P.queen, P.witch, P.horseman, P.strom, P.rumple, P.cyc, P.p1, P.p2, P.d1, P.d2];
  return P;
}
// Villains crowding around the bar.
function surround(g, P, r = 3.2) {
  stand(P.hook); P.hook.place([-1.3, 0, -3.9, 2.6]);
  const list = P.mob.slice(1);
  list.forEach((a, i) => { const an = -1.35 + 2.7 * i / (list.length - 1), d = r + (i % 2) * 1.1 + (a === P.cyc ? 1 : 0); a.place(facing([Math.sin(an) * d, 0, -5.2 + Math.cos(an) * d], [0, 0, -5.4])); a.pose(i % 3 ? 'idle_angry' : 'arms_crossed'); a.emote('angry'); });
}
const won = (g, a) => { a.pose('idle_happy'); a.emote('grin'); a.anim('fist_pump'); g.fx('sparkle', { pos: a.top }); g.sfx('cheer', { vol: 0.3 }); };

export default chapter({
  id: 'poisoned-apple', lines, cast: ['charming', 'charming:cloak', 'horse:chauncey', 'witch:singer', 'witch:hag', 'hook', 'tree:ed', 'evilqueen', 'horseman', 'stromboli', 'rumple', 'redhood', 'cyclops', 'mabel', 'pirate:deckhand', 'pirate:pegleg', 'dwarf:evil'],
  beats: [
    { id: 'ride', title: 'Through the Dark Wood', film: [857, 877], set: 'c-woods', async run(g) {
      const horse = g.spawn('horse', 'horse:chauncey', 'start');
      const ch = g.hero('charming:cloak', 'start'); mount(ch, horse, { base: 'ride_gallop' });
      g.music('villain', { level: 0.6 });
      await intro(g, 'intro.1', { pos: [horse.pos[0] + 6, 3, 118], look: [horse.pos[0], 2, 124], to: { pos: [horse.pos[0] + 3, 2.5, 116], look: [horse.pos[0], 2.2, 124] } }, { also: () => g.sfx('neigh') });
      await g.game('ride', { text: 'Ride through the forest to the Poisoned Apple', vehicle: horse, path: ROAD.slice(0, 14), speed: 9, width: 3.5, gates: 11, obstacles: 8, obstacle: 'c-rock', lowObstacle: 'c-log', count: 'Waymarks', camDist: 7, camHeight: 3.2 });
      await g.scene(async () => {
        horse.place([6, 0, -6, N]); ch.base = 'ride';
        move(g, [9, 4, 8], [8, 3, 0], [2, 5, -20], 4, { fov: 50 });
        await horse.walk([8.5, 0, -10, W], { speed: 3 });
        drop(g, ch, [7, 0, -11.5]); ch.walk('door', { speed: 2.5 });
        g.sfx('thunder', { vol: 0.6 }); g.flash(0.4, [0.7, 0.8, 1]); await beat(g, 1.8);
        await g.fadeOut(0.6);
      });
    } },

    { id: 'enter', title: 'The Poisoned Apple', film: [877, 913], set: 'c-tavern', async run(g) {
      const ch = g.hero('charming:cloak', 'start', { cam: { dist: 4.5 } });
      const P = patrons(g), bull = g.prop('bull');
      P.cyc.data.seat = 0.3; P.cyc.attach(bull, [0, 0.5, -0.05], { base: 'ride' }); P.d1.pose('cheer'); P.d2.pose('cheer');
      let buck = 1; const stop = g.every(() => { bull.rot[0] = Math.sin(g.time * 7) * 0.3 * buck; bull.rot[2] = Math.sin(g.time * 5) * 0.25 * buck; });
      g.music('tavern', { level: 0.5 });
      await g.scene(async () => {
        move(g, [8.6, 2.3, -3.6], [7, 2.3, -3.2], [10.8, 1.5, -8.4], 5, { look2: [9, 1.7, -7.2], fov: 45 });
        await g.say('enter.1');
        move(g, [4.6, 2.2, 3.8], [5.0, 2.2, 3.3], [8.5, 1.8, 1], 2.5, { fov: 58, keep: [P.cyc] }); P.cyc.anim('cheer_once', { upper: true }); g.sfx('cheer', { vol: 0.4 }); await beat(g, 1.8);
        g.sfx('door_open'); shot(g, [-1.5, 1.8, 4], ch, { fov: 45 });
        ch.walk([0.5, 0, 7, 2.6], { speed: 1.5 });
        await g.tween(0.6, u => { buck = 1 - u; }); g.sfx('record_scratch'); g.music('none');
        turnAll([P.d1, P.d2, P.p1, P.p2, P.strom, P.rumple, P.red], ch); react([P.d1, P.d2, P.strom, P.rumple], null, 'angry'); P.d1.pose('idle_angry'); P.d2.pose('idle_angry');
        await beat(g, 1.2);
      });
      stop(); bull.set({ rot: [0, W, 0] }); delete P.cyc.data.seat; drop(g, P.cyc, [6.2, 0, 2.2]);
      await act(g, [1.5, 0, 7.5], 'Hang up cloak', 'Hang your cloak on that convenient branch', { r: 2.5 });
      await g.scene(async () => {
        ch.place([1.2, 0, 7.6, 1.3]); ch.anim('give'); await beat(g, 0.5); ch.wear('doublet'); g.sfx('cloth');
        shot(g, [-1, 2, 4], [2.6, 2.2, 8], { fov: 50 });
        await line(g, 'enter.2', null, { to: ch });
        P.tree.anim('sweep'); toss(g, 'c-cloak', [2.5, 2, 8], [-1, 0, 8.5], 0.6, { keep: true }); ch.anim('recoil'); await beat(g, 0.8);
        g.music('tavern', { level: 0.4 });
      });
      ch.wear('doublet');
      g.secret('stash', 'secret');
      breakables(g, [[-10, 0, 8.5], [11.5, 0, 5], [-4, 0, 3.5]], 'c-barrel', { size: [0.7, 1, 0.7] });
      extra(g, P.red, 'Tip your head', async () => { P.red.anim('shake_head'); g.fx('anger', { pos: P.red.top }); g.toast('She is saving that seat for nobody.'); });
      extra(g, P.p2, 'Compliment his parrot', async () => { P.p2.anim('look_around'); g.toast('There is no parrot. Awkward.'); });
      trail(g, [[0, 0, 6], [-4, 0, 1]], 5);
      idle(g, [P.strom, P.p1, P.p2], ['drink'], 2.5);
      await go(g, [-4.5, 0, -0.5], 'Make your way through the tavern');
      await g.scene(async () => {
        P.queen.look(ch); shot(g, [-5, 2.2, 0.5], [-8, 1.2, -3], { fov: 50 });
        P.queen.anim('thrust'); await beat(g, 0.2); g.sfx('clink');
        await toss(g, 'c-cueball', [-8.5, 0.95, -3], P.horseman.at(0, 1.6, 0), 0.6, { arc: 1, scale: 1.5 });
        g.sfx('gulp'); P.horseman.boing(0.6); P.horseman.anim('stagger'); await beat(g, 0.8);
      });
      // Two dwarves bar the way.
      P.d1.run([-1.2, 0, -2.5], { speed: 6 }); P.d2.run([1.2, 0, -2.5], { speed: 6 });
      await beat(g, 1.2); P.d1.place([-1.3, 0, -2.6]); P.d2.place([1.3, 0, -2.6]); ch.place([0, 0, 0.5, N]); P.d1.turn(ch, true); P.d2.turn(ch, true);
      g.toast('Two dwarves block the way. Time for some princely footwork.');
      fix(g, [2.5, 2.4, 3.5], [0, 1.1, -1.5], { fov: 50, keep: [ch, P.d1, P.d2] });
      await calls(g, { text: 'Sidestep the dwarves with princely grace', labels: { dodge: 'Sidestep', jump: 'Leap', attack: 'Hair flip' },
        calls: [{ a: 'dodge', text: 'A dwarf charges!', clip: 'dodge_l', who: P.d1 }, { a: 'jump', text: 'The other goes for your ankles!', clip: 'flip', who: P.d2 }, { a: 'attack', text: 'Dazzle them both', clip: 'hair_flip' }],
        onCall(g, c) { c.who?.anim('windup'); },
        onStep(g, i, ok, c) { if (ok) { ch.anim(c.clip); g.sfx('whoosh'); if (c.who) { c.who.anim('trip'); g.fx('ko_stars', { pos: c.who.top }); } else g.fx('sparkle', { pos: ch.top }); } else { bonk(g, ch); } } });
      unfix(g); P.d1.run('dwarf1'); P.d2.run('dwarf2');
      await go(g, 'bar', 'Take a seat at the bar', { r: 1.5 });
    } },

    { id: 'bar', title: 'A Round for My Friends', film: [913, 968], set: 'c-tavern', async run(g) {
      const ch = g.hero('charming', 'bar', { cam: { dist: 4.5 } });
      const P = patrons(g); P.mabel.turn(N, true); P.singer.pose('idle');
      g.music('tavern', { level: 0.35 });
      prop(g, 'stool', 'c-barstool', [0, 0, -5.4]);
      fix(g, [2, 2, -3.5], [0, 1.2, -5.6]);
      await mustQte(g, 'Lay down a clean hanky');
      await g.scene(async () => {
        prop(g, 'hanky', 'c-hanky', [0, 0.76, -5.4]); g.sfx('cloth'); sit(ch, 0.76);
        shot(g, [1.6, 1.9, -3.6], [0, 1.6, -7.5], { fov: 45 });
        await line(g, 'bar.1', null, { anim: 'wave' });
        P.mabel.turn(S); await beat(g, 0.5);
        await line(g, 'bar.2', 'close', { to: P.mabel, anim: 'hair_flip' });
        P.mabel.anim('disgusted'); g.sfx('splat', { vol: 0.4 });
        await line(g, 'bar.3', 'close', { to: ch });
        stand(ch); ch.place([0.8, 0, -5.0, S]);
        shot(g, [1.5, 1.6, -1.8], ch, { fov: 45 }); await line(g, 'bar.4', null, { anim: 'present' });
        g.sfx('piano_sting'); g.music('none');
        stand(P.hook); P.hook.place([9.5, 0.4, -7.5, -1.2]);
        await line(g, 'bar.5', 'low', { to: ch });
        g.sfx('wood_break'); g.sfx('glass_break', { delay: 0.2 }); P.queen.hold(null); P.witch.hold(null); P.strom.hold(null);
        g.music('villain_comic', { level: 0.6 });
        shot(g, [0, 4.5, 4], [0, 1, -5], { fov: 55 });
        P.mob.forEach((a, i) => { const an = -1.35 + 2.7 * i / 10; a.run([Math.sin(an) * 3.4, 0, -5.2 + Math.cos(an) * 3.4], { speed: 6, timeout: 2 }); });
        await beat(g, 1.8);
        surround(g, P); g.sfx('thud'); g.shake(0.3);
        ch.place([0, 0, -6.8, E]); lie(ch, 1.15); ch.emote('fear');
        P.hook.place([-0.6, 0, -5.6, N]); P.hook.anim('point');
        await line(g, 'bar.6', 'low', { from: ch, anim: 'fist_pump' });
      });
      surround(g, P); ch.place([0, 0, -6.8, E]); lie(ch, 1.15); P.hook.place([-0.6, 0, -5.6, N]);
      fix(g, [1.4, 3.6, -4.9], [-0.2, 1.3, -6.8], { fov: 50, keep: [ch, ch.at(0, 1.3, 0.8)], swing: false });
      await g.game('mash', { text: 'Wriggle free before they smush that face', label: 'Wriggle!', count: 12, sfx: 'grunt', quiet: true, onStep() { ch.roll = g.rand.range(-0.2, 0.2); } });
      ch.roll = 0;
      await g.scene(async () => {
        stand(ch); ch.place([0, 0, -5.3, S]); P.hook.place([-1.6, 0, -4.2, 2.2]); ch.pose('hands_up');
        shot(g, [0.8, 2.0, -2.6], ch, { fov: 45 }); await line(g, 'bar.7'); ch.pose('idle');
      });
    } },

    { id: 'recruit', title: 'Working the Room', film: [968, 1017], set: 'c-tavern', async run(g) {
      const ch = g.hero('charming', [0, 0, -4.5, S], { cam: { dist: 4.5 } });
      const P = patrons(g); stand(P.hook); P.hook.place([3, 0, -3.5, -1.8]); P.singer.pose('arms_crossed'); P.queen.hold(null); P.witch.hold(null);
      P.cyc.place('wrestleC');
      for (const a of P.mob) { a.emote('angry'); a.pose('idle_angry'); }
      g.music('villain_comic', { level: 0.5 });
      const near = a => {
        let p = a.at(0, 0, 2.2), best = 1e9;
        for (let k = 0; k < 16; k++) { const an = k / 16 * 6.283, q = [a.pos[0] + Math.sin(an) * 2.1, 0, a.pos[2] + Math.cos(an) * 2.1]; if (!g.world.walkable(a.pos, q, 0.4)) continue; const sc = Math.hypot(q[0], q[2]); if (sc < best) { best = sc; p = q; } }
        ch.place(facing(p, a.pos)); a.turn(ch, true);
      };
      const tasks = {
        queen: { at: P.queen, label: 'Flatter the Evil Queen', async run() {
          await g.scene(async () => { near(P.queen); await line(g, 'queen.1', 'medium', { to: ch }); });
          frame(g, P.queen, 'medium', { from: ch });
          await pick(g, 'What do you say to the Evil Queen?', [
            { line: 'queen.2', good: true, reply: 'queen.3' },
            { text: 'Compliment her lovely wrinkles.', reply: 'miss.1' },
            { text: 'Ask if she has any spare apples.', reply: 'miss.1' }], { to: P.queen });
          won(g, P.queen);
        } },
        strom: { at: P.strom, label: 'Needle the Puppet Master', async run() {
          await g.scene(() => near(P.strom)); frame(g, P.strom, 'medium', { from: ch });
          await pick(g, 'What stings the Puppet Master most?', [
            { text: 'Offer him a discount on termites.', then: () => { P.strom.anim('shake_head'); g.fx('anger', { pos: P.strom.top }); } },
            { line: 'puppet.1', good: true, reply: 'puppet.2' },
            { text: 'Admire his impressive beard.', then: () => { P.strom.anim('shrug'); g.toast('He likes that, but it gets you nowhere.'); } }], { to: P.strom });
          won(g, P.strom);
        } },
        rumple: { at: P.rumple, label: 'Address the little man', async run() {
          await g.scene(async () => { near(P.rumple); await say(g, ['rumple.1', 'rumple.2']); });
          frame(g, P.rumple, 'medium', { from: ch });
          await pick(g, 'Try again, with the right name.', [
            { text: 'Guess again: "Rumpledumpling?"', then: () => { P.rumple.anim('tantrum'); g.fx('anger', { pos: P.rumple.top }); } },
            { line: 'rumple.3', good: true }], { to: P.rumple });
          await g.scene(async () => { const b = prop(g, 'booties', 'c-booties', P.rumple.at(0.12, 0.55, 0.3), { scale: 1.3 }); frame(g, P.rumple, 'medium', { from: ch }); await line(g, 'rumple.4'); g.fx('tears', { pos: P.rumple.eye, scale: 0.5 }); b.remove(); });
          won(g, P.rumple);
        } },
        hook: { at: P.hook, label: 'Approach Captain Hook', async run() {
          await g.scene(async () => { near(P.hook); await line(g, 'hook.1', 'medium', { to: P.hook }); shot(g, P.hook.at(-0.6, 1.2, 1.4), P.hook.at(-0.3, 1.0, 0.2), { fov: 35 }); await beat(g, 1); await line(g, 'hook.2', 'close', { to: ch }); });
          won(g, P.hook);
        } },
        cyc: { at: [9, 0, -2.1], label: 'Challenge the Cyclops', async run() {
          await g.scene(async () => { ch.place('wrestle'); P.cyc.turn(ch, true); await line(g, 'wrestle.1', 'low', { to: ch }); });
          ch.place([9, 0, -2.45, N]); P.cyc.place([9, 0, -4.6, S]);
          fix(g, g.aspect < 1 ? [7.2, 2.8, 0.8] : [5.4, 2.4, -2.2], [9, 1.4, -3.6], { fov: 52, keep: [ch, P.cyc], swing: false });
          await g.game('tug', { text: 'Arm-wrestle the Cyclops', label: 'Push!', rival: P.cyc, pull: 0.13, onTick(g, s) { ch.roll = 0; P.cyc.pitch = (s.v - 0.5) * 0.3; } });
          P.cyc.pitch = 0; thud(g, [9, 0.9, -3.5], 0.5);
          await g.scene(async () => { await line(g, 'wrestle.2', 'medium', { to: ch }); });
          won(g, P.cyc);
        } },
      };
      await g.useAll(tasks, { text: 'Win over the villains, one grudge at a time', count: 'Recruits', r: 2.6, each: async k => { await tasks[k].run(); unfix(g); } });
    } },

    { id: 'rally', title: 'Our Side of the Story', film: [1017, 1075], set: 'c-tavern', async run(g) {
      const ch = g.hero('charming', [0, 0, -5.2, N], { cam: { dist: 4.5 } });
      const P = patrons(g); surround(g, P, 4); P.mob.forEach(a => { a.pose('listen'); a.emote('neutral'); }); P.singer.pose('listen');
      g.music('villain', { level: 0.5 });
      await g.scene(async () => {
        await line(g, 'mabel.1', 'medium', { to: P.mabel });
        frame(g, P.mabel, 'close', { from: ch }); P.mabel.emote('angry'); P.mabel.anim('fist_pump'); g.fx('anger', { pos: P.mabel.top }); await beat(g, 1.2);
        await g.leap(ch, [0, 1.15, -6.8, S], 0.6, { arc: 0.6, stay: true, clip: 'jump' }); ch.turn(S, true);
        g.intensity(0.8);
        shot(g, [1.2, 2.9, -0.5], ch, { fov: 45, to: { pos: [0.6, 2.9, -2.8] }, dur: 6 });
        await line(g, 'rally.1', null, { anim: 'present' });
      });
      ch.place([0, 1.15, -6.8, S]); ch.mode = 'fixed';
      fix(g, [0, 3.4, 1.5], [0, 2.2, -6], { fov: 55 });
      await timing(g, { text: 'Whip the crowd into a frenzy', rounds: 3, label: 'Rabble-rousing', button: 'Rouse!', ramp: 0.25, onStep(g, i, ok) { ch.anim(['point', 'fist_pump', 'pose_hero'][i % 3]); if (ok) { g.sfx('cheer', { vol: 0.3 + i * 0.2 }); P.mob.forEach((a, k) => { if (k % 3 === i % 3 || i === 2) { a.anim('cheer_once'); a.emote('grin'); } }); } else { ch.anim('stumble'); g.sfx('cough'); } } });
      ch.stopAnim();
      await g.scene(async () => {
        shot(g, [0.6, 2.2, -4], ch, { fov: 42 }); await line(g, 'rally.2', null, { anim: 'fist_pump' });
        shot(g, [0, 3.6, -8.5], [0, 1.5, -1], { fov: 60 });
        P.mob.forEach(a => { a.pose('cheer'); a.emote('rage'); }); g.call('crowd', 'cheer'); g.sfx('cheer'); g.shake(0.4);
        await g.say('rally.3');
        g.music('chaos', { level: 0.8 });
      });
      // The celebration turns into a brawl.
      ch.mode = 'ground'; ch.place([0, 0, -4.8, S]);
      P.mob.forEach(a => a.pose('fight_idle'));
      const brawl = idle(g, P.mob, ['jab', 'hook', 'hit', 'throw', 'uppercut', 'stagger'], 0.25);
      let t = 0; const noise = g.every(dt => { if ((t -= dt) <= 0) { t = 0.7; g.sfx(g.rand.pick(['punch', 'bonk', 'glass_break', 'wood_break', 'crash']), { vol: 0.35 }); } });
      fix(g, [0, 3.0, 3.2], [0, 1.6, -4.6], { fov: 58, tall: 1 });
      P.mob.forEach((a, i) => { const s = i % 2 ? 1 : -1, k = (i >> 1) % 3, j = i >> 1 > 2 ? 1 : 0; a.place([s * (5.2 + k * 0.4) + (j ? s * 1.1 : 0), 0, -5 + k * 2.2 + (i > 9 ? 1 : 0), j ? -s * E : s * E]); }); P.cyc.place([-7.5, 0, 0.5, E]);
      await lanes(g, { mode: 'dodge', text: 'Dodge the flying furniture', at: [0, 0, -4.6, N], width: 3.5, count: 12, kinds: ['c-chair', 'c-mug', 'c-bottle', 'c-stool'], dropScale: 1.2, scales: { 'c-mug': 2.2, 'c-bottle': 2.2 }, height: 4.6, every: 0.9, hitSfx: 'bonk', hitFx: 'bonk', landSfx: 'crash', landFx: 'splinters' });
      await g.scene(async () => {
        ch.place([0, 0, -5.2, S]); ch.hold('cocktail');
        await toss(g, 'c-bottle', [4, 2, 0], [-0.8, 1.8, -7], 0.5, { arc: 0.5, scale: 1.5 }); ch.anim('dodge'); g.sfx('glass_break');
        shot(g, [0.8, 1.8, -2.8], ch, { fov: 42 });
        await line(g, 'rally.4'); ch.anim('drink'); await beat(g, 1.2);
        brawl(); noise(); await end(g, 0.6);
      });
    } },
  ],
});
