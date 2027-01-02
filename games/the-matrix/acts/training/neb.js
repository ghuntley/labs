import lines from './lines/neb.js';
import { cover, reply, ch, A, W, D, TUNE, npc, hero, posed, seat, stand, sit, shot, rshot, cut, talk, topics, chatter, finish, explore, go, use, to, black, jackIn, face, crew } from './lib.js';
import { steady } from './play.js';

const NEO = 'neo:ship', MOR = 'morpheus:ship';
const CREW = [['trinity', [4.3, 0, 4.6, 1.6]], ['apoc', [5.6, 0, 1.6, 0.6], 'arms_crossed'], ['switch', [6.4, 0, 0.4, 0.2], 'arms_crossed'], ['cypher', [5.4, 0, -1.8, 0.3]],
  ['tank', [2.6, 0, -4.9, 0.9]], ['dozer', [3.9, 0, -4.4, 0.6], 'arms_crossed'], ['mouse', [6.6, 0, 2.6, -0.4]]];
const deckCrew = g => crew(g, CREW);

export default {
  id: 'neb', lines, sets: ['tr-infirmary', 'neb-quarters', 'neb-core'], cast: [NEO, 'neo:shirtless', MOR, ...CREW.map(c => c[0] + ':ship')],
  beats: [
    { id: 'infirmary', title: 'Rebuilt', film: [2121, 2199], set: 'tr-infirmary', async run(g) {
      const neo = posed(g, 'neo:shirtless', 'table', 'lie'); neo.emote('sleep');
      const mor = npc(g, MOR, 'doc'), trin = npc(g, 'trinity:ship', 'doc2');
      black(g); g.music('mystery', { level: 0.3 });
      await cut(g, async () => {
        await talk(g, ['found.1', 'found.2'], { cam: false });
        g.grade({ blur: 0.4, exposure: 0.6 }, true); g.fadeIn(1.5);
        shot(g, [0, 1.35, -0.7], trin.eye, 4, null, 55, { roll: 0.3 }); trin.look(neo);
        await g.say('found.3');
      }, { keepCamera: true });
      await g.qte({ kind: 'hold', label: 'Force your eyes open', holdSec: 0.8 });
      neo.emote('fear'); g.grade({ blur: 0.08, exposure: 0.1 });
      await cut(g, async () => {
        shot(g, [0, 2.5, -0.2], neo.eye, 3, [0, 2.2, -0.4], 45); await g.say('dead.1');
        shot(g, [0, 1.35, -0.7], mor.eye, 3, null, 50, { roll: -0.2 }); mor.look(neo); await g.say('dead.2');
        await g.fadeOut(0.6);
        trin.remove(); ch(g, { needles: 1 });
        const doz = npc(g, 'dozer:ship', 'doc2', { base: 'operate' });
        g.grade({ blur: 0, exposure: 0 }, true);
        const p = shot(g, [0.3, 2.5, 1.6], [0, 1.1, 0.8], D(g, 4), { pos: [0.3, 2.4, -0.2], look: [0, 1.1, -0.6] }, 45, { linear: true });
        g.fadeIn(0.8); g.sfx('monitor_beep'); await p;
        shot(g, [3.2, 1.8, 2.8], [0, 1.2, 0], 5, [2.8, 1.7, 2.4], 50);
        await talk(g, 'work.1', { cam: false, with: 'morpheus' });
        doz.pose(null);
      }, { keepCamera: true });
      shot(g, [1.8, 2.6, 1.2], [0, 1.1, 0], 0, null, 45);
      await topics(g, [{ line: 'ask.1', then: ['ask.2'] }, { line: 'eyes.1', then: ['eyes.2'] }], { prompt: 'Ask', keepCamera: true, kinds: ['low', 'close'] });
      // Muscle rebuild: ride the current through the needles.
      shot(g, [-1.3, 2.2, 2.2], [0, 1.0, -0.1], 0, null, 45);
      await steady(g, { title: 'Breathe through the current', label: 'Breath', goal: 'Muscles responding', sec: 5,
        update: s => { ch(g, { charge: s.in ? 1 : 0.2, healed: s.p }); neo.emote(s.in ? 'focus' : 'pain'); } });
      ch(g, { charge: 0 });
      await cut(g, async () => {
        await talk(g, 'rest.1', { kind: 'low', with: 'neo' });
        mor.anim('reach'); neo.emote('sleep');
        shot(g, [3.4, 2.2, 3], [0, 1, 0], 4, [3.4, 2.2, 3], 50);
        for (let i = 0; i < 3; i++) { await g.fadeOut(0.3); ch(g, { needles: 1 - (i + 1) / 3, days: i + 1 }); mor.place(i % 2 ? A(g, 'doc') : A(g, 'head')); await g.fadeIn(0.3); await W(g, 0.4); }
        await g.fadeOut(0.8);
      }, { keepCamera: true });
    } },

    { id: 'bunk', title: 'The cell', film: [2199, 2243], set: 'neb-quarters', async run(g) {
      g.prop('door').set({ state: 1 });
      const neo = posed(g, NEO, 'bed', 'lie'); g.music('ship', { level: 0.3 });
      shot(g, [1.6, 1.3, -0.4], [-1.3, 0.9, -0.5], 0, null, 60);
      await g.interact(null, 'Sit up');
      seat(neo, A(g, 'bed_edge'), 'sit', 0.5); g.sfx('cloth');
      await g.say('wake.1');
      await g.interact(null, 'Pull the line from your arm');
      neo.anim('pull_plug'); g.sfx('cable_snap', { vol: 0.5 });
      await cut(g, async () => { rshot(g, neo, [0.7, 1.3, 1.5], [0, 1.0, 0.2], 3, [0.6, 1.25, 1.3], 40); await g.say('jack.1'); }, { keepCamera: true });
      await g.interact(null, 'Touch the back of your neck');
      await cut(g, async () => { neo.anim('reach'); rshot(g, neo, [1.1, 1.6, -0.3], [0, 1.2, 0], 3, [0.95, 1.55, -0.25], 40); await g.say('neck.1'); });
      stand(neo, [-0.2, 0, -0.4, Math.PI / 2]); g.control('walk'); g.combat.walkOnly = true; g.cam.follow({ ...TUNE.tightCam, snap: true });
      await explore(g, {
        shelf: { at: 'shelf', label: 'Examine the shelf', r: 1.2, fn: () => g.toast('Hand-mended clothes. Nothing here was made this century.', 3.5) },
        iv: { at: [-0.6, 0, -1.3], label: 'Check the drip', r: 1.1, fn: () => g.toast('The line ends in a plug, not a needle.', 3) },
        mirror: { at: [-0.4, 0, 1.5], label: 'Look in the steel mirror', r: 1.1, fn: () => g.toast('Gaunt, shorn, and older than you remember.', 3) },
        door: { at: 'door', label: 'Try the hatch', r: 1.2, exit: true },
      }, { text: 'Get your bearings in the cell', min: 1, bot: 1 });
      g.sfx('knock');
    } },

    { id: 'when', title: 'When', film: [2243, 2279], set: 'neb-quarters', async run(g) {
      const door = g.prop('door'); door.set({ state: 1 });
      const neo = hero(g, NEO, [-0.3, 0, -0.6, 0.5], { walkOnly: true, cam: TUNE.tightCam });
      const mor = npc(g, MOR, 'outside');
      await cut(g, async () => {
        shot(g, [-1.5, 1.6, -1.6], [0.8, 1.3, 2], 3, [-1.3, 1.6, -1.4], 45);
        g.sfx('door_open'); await door.to({ state: 0 }, 1);
        await mor.walk([0.7, 0, 0.7]); face(neo, mor);
        await talk(g, ['when.1', 'when.2']);
      }, { keepCamera: true });
      await reply(g, [['when.3', []]], { keepCamera: true, kind: 'close' });
      await cut(g, async () => { await talk(g, ['when.4', 'follow.1'], { kinds: ['low', 'medium'] }); });
      mor.walk([[0.8, 0, 3.2], [-6.5, 0, 3.2]], { speed: 1.5 });
      const c = chatter(g, 'ship.1', { look: false });
      await go(g, [-5.5, 0, 3.2], 'Follow Morpheus', 2);
      await finish(g, c);
      await use(g, [-7, 0, 3.2], 'Climb to the main deck', 'Climb to the main deck', { r: 2.5 });
      await g.fadeOut(0.4);
    } },

    { id: 'deck', title: 'The main deck', film: [2279, 2302], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, 'start', { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [5.2, 0, 3.6, 2.2]);
      deckCrew(g);
      g.music('ship', { level: 0.6 });
      await cut(g, async () => {
        shot(g, [7, 0.6, 6.8], [6, 1.5, 5], 2, [6.8, 1.8, 6.2], 50); await W(g, 1);
        await talk(g, 'deck.1', { kind: 'medium' });
        const p = g.cam.orbit([0, 0, 0], { from: 0.9, to: 1.9, radius: 6.5, height: 1.2, heightTo: 3.2, up: 2.2, dur: D(g, 6), fov: 55, abs: true });
        await talk(g, 'deck.2', { cam: false }); await p;
      });
      mor.walk([-5.6, 0, -1.2, -1.2]);
      await explore(g, {
        plaque: { at: 'plaque', label: "Read the builder's plaque", need: true, fn: () => cut(g, async () => { neo.place([-6.6, 0, 0.7, -1.9]); shot(g, [-6.9, 1.55, 0], [-8, 1.55, 0], 3, [-7.2, 1.55, 0], 40); await g.say('plaque.1'); }) },
        bench: { at: [-0.5, 0, 6.8], label: 'Inspect the workbench', fn: () => g.toast('Salvaged circuit boards, each one patched by hand.', 3) },
        emp: { at: 'emp', label: 'Examine the red switch', fn: () => g.toast('A guarded switch marked EMP. Best left alone.', 3) },
        core: { at: 'core_front', label: 'Study the core', fn: () => { g.sfx('modem', { vol: 0.4 }); g.toast('A pirate transmitter, warm and humming.', 3); } },
      }, { text: 'Explore the main deck' });
    } },

    { id: 'crew', title: 'The crew', film: [2302, 2321], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, [6.3, 0, 4.2, -2.6], { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [5.0, 0, 3.2, 2.4]);
      const C = deckCrew(g);
      for (const a of Object.values(C)) a.turn(neo, true);
      await cut(g, async () => {
        await talk(g, 'crew.1', { kind: 'medium' });
        const p = shot(g, [3.2, 1.6, 3.5], C.apoc.eye, D(g, 4), { pos: [3.6, 1.6, 0.5], look: C.cypher.eye }, 40);
        await talk(g, 'crew.2', { cam: false }); await p;
        C.cypher.anim('wave'); await talk(g, 'crew.3', { kind: 'medium' });
        shot(g, [4.5, 1.7, -1.5], C.tank.eye, 5, { pos: [5.2, 1.7, -2.2], look: C.dozer.eye }, 45);
        await talk(g, 'crew.4', { cam: false });
      });
      const spots = {};
      for (const [id, a] of Object.entries(C)) spots[id] = { at: a, label: `Greet ${a.name}`, r: 1.8, fn: async () => { a.turn(neo); neo.turn(a); await talk(g, (id === 'trinity' ? 'trin' : id) + '.1', { cam: false }); a.turn(null); } };
      spots.go = { at: mor, label: 'Tell Morpheus you are ready', exit: true, r: 1.8 };
      g.vars.met = await explore(g, spots, { text: n => `Meet the crew (${n}/7)`, min: 2, bot: 2 });
    } },

    { id: 'jack', title: 'Jacking in', film: [2321, 2366], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, [4.6, 0, 4.4, -2.4], { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [4.0, 0, 3.7]); const C = deckCrew(g); face(neo, mor);
      C.trinity.place([3.4, 0, 5.0, 1.8]);
      await cut(g, async () => { mor.anim('give'); await talk(g, 'ready', { kinds: ['close', 'two'] }); });
      C.trinity.walk(A(g, 'head0')); mor.walk([0.9, 0, 5.2, 2.2]);
      await use(g, 'beside0', 'Sit in the chair', 'Take your seat', { r: 2 });
      g.control('none'); seat(neo, A(g, 'chair0'), 'lie_chair'); g.sfx('cloth');
      mor.place(A(g, 'beside0')); C.trinity.place(A(g, 'head0')); mor.turn(neo, true); C.trinity.turn(neo, true);
      await cut(g, async () => {
        rshot(g, neo, [0.6, 0.9, 1.8], [0, 0.45, 0.8], 2, [0.5, 0.8, 1.5], 40); await W(g, 1.2);
        await talk(g, 'seat', { kinds: ['low', 'close'], with: 'neo' });
      }, { keepCamera: true });
      cover(g, neo, null, 'medium', { side: 1, dur: 6 });
      await steady(g, { title: 'Relax as the probe slides in', label: 'Calm', goal: 'Link', sec: 3.5, band: 0.32, update: s => neo.emote(s.in ? 'focus' : 'pain', 0.7) });
      await cut(g, async () => { rshot(g, neo, [0.4, 1.3, 0.4], [0, 1.02, -0.55], 1.5, [0.25, 1.2, 0.1], 35); await jackIn(g, neo); }, { keepCamera: true });
    } },
  ],
};
