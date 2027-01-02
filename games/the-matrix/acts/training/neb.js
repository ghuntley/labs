import lines from './lines/neb.js';
import { cover, reply, ch, A, W, D, TUNE, npc, hero, posed, seat, stand, sit, shot, cut, talk, topics, chatter, finish, explore, go, use, to, black, jackIn, face, crew, blur, eyeOf, aimAt, clipOr, mix3, orbit, single } from './lib.js';
import { steady } from './play.js';

const NEO = 'neo:ship', MOR = 'morpheus:ship';
// The crew wait in a loose arc east of the core, leaving the floor around (4.5, 3.5) open for cameras.
const CREW = [['trinity', [2.9, 0, 6.0, 1.9]], ['apoc', [6.6, 0, 0.6, -0.6], 'arms_crossed'], ['switch', [6.2, 0, -0.6, -0.2], 'arms_crossed'], ['cypher', [6.3, 0, -2.0, -0.1]],
  ['tank', [3.4, 0, -4.6, 0.6]], ['dozer', [4.5, 0, -3.9, 0.4], 'arms_crossed'], ['mouse', [6.9, 0, 5.2, -2.2]]];
// A hand-placed shot that keeps an actor's head in frame.
const on = (g, a, pos, dur, to, fov, o = {}, dy = -0.08) => { const e = eyeOf(a), p = shot(g, pos, [e[0], e[1] + dy, e[2]], dur, to, fov, o); aimAt(g, a); return p; };
// A single from a world point, `h` metres tall in frame.
const at = (g, a, pos, h, o) => single(g, a, pos, h, { world: true, ...o });
const deckCrew = g => crew(g, CREW);

export default {
  id: 'neb', lines, sets: ['tr-infirmary', 'neb-quarters', 'neb-core'], cast: [NEO, 'neo:shirtless', MOR, ...CREW.map(c => c[0] + ':ship')],
  beats: [
    { id: 'infirmary', title: 'Rebuilt', film: [2121, 2199], set: 'tr-infirmary', async run(g) {
      const neo = posed(g, 'neo:shirtless', 'table', 'lie'); neo.emote('sleep');
      const mor = npc(g, MOR, [0.85, 0, -0.55, -1.75]), trin = npc(g, 'trinity:ship', [-0.85, 0, -0.45, 1.9]);
      const pov = [0, 1.22, -0.72], head = eyeOf(neo);
      // Looking up from the table, canted as in the film.
      const up = (a, roll, dur = 4) => { neo.show(false); a.look(head); return on(g, a, pov, dur, mix3(pov, eyeOf(a), 0.08), 30, { roll, aperture: 0.5 }, -0.04); };
      const down = (dur = 3) => { neo.show(true); return on(g, neo, [0.05, 2.15, -0.55], dur, [0.05, 2.0, -0.6], 26, { aperture: 0.5 }, 0); };
      black(g); g.music('mystery', { level: 0.3 });
      await cut(g, async () => {
        await talk(g, 'found.1', { cam: false });
        // Eyes begin to open under Trinity's answer.
        g.grade({ blur: blur(0.8), exposure: 0.3, vignette: 0.7 }, true);
        up(trin, 0.35, 7); g.fadeIn(D(g, 2.2));
        g.tween(D(g, 3.5), u => g.grade({ blur: blur(0.8 - u * 0.5), exposure: 0.3 - u * 0.2 }, true));
        await talk(g, ['found.2', 'found.3'], { cam: false, look: false });
      }, { keepCamera: true });
      g.grade({ blur: blur(0.3), exposure: 0.1 });
      await g.qte({ kind: 'hold', label: 'Force your eyes open', holdSec: 0.8 });
      neo.emote('fear'); g.grade({ blur: 0, exposure: 0, vignette: 0.3 });
      await cut(g, async () => {
        down(); await g.say('dead.1');
        up(mor, -0.3); await g.say('dead.2');
        await g.fadeOut(0.6);
        neo.show(true); mor.look(null); mor.place(A(g, 'doc'));
        trin.remove(); ch(g, { needles: 1 });
        const doz = npc(g, 'dozer:ship', [-0.85, 0, 0.1, Math.PI / 2], { base: 'operate' });
        g.grade({ blur: 0, exposure: 0, vignette: 0 }, true);
        const p = shot(g, [0.9, 1.9, 1.6], [0, 1.1, 0.5], D(g, 4), { pos: [0.9, 1.8, 0.3], look: [0, 1.12, -0.7] }, 42, { linear: true, aperture: 0.4, tall: false });
        g.fadeIn(0.8); g.sfx('monitor_beep'); await p;
        shot(g, [1.3, 1.75, 2.6], [0, 1.2, -0.3], 5, [1.15, 1.7, 2.3], 36, { aperture: 0.4 });
        await talk(g, 'work.1', { cam: false, with: 'morpheus' });
        doz.pose(null);
      }, { keepCamera: true });
      const over = () => shot(g, [0.9, 2.3, 1.3], [0.2, 1.1, -0.4], 0, null, 48, { tall: { keep: [neo, mor], swing: 0.8 } });
      over();
      const ask = (q, a) => ({ text: g.lines[q].text, value: q, fn: () => cut(g, async () => {
        down(); await g.say(q);
        up(mor, -0.2); await g.say(a);
        neo.show(true); mor.look(null); over();
      }, { keepCamera: true }) });
      await topics(g, [ask('ask.1', 'ask.2'), ask('eyes.1', 'eyes.2')], { prompt: 'Ask', keepCamera: true });
      // Muscle rebuild: ride the current through the needles.
      shot(g, [0.5, 2.4, 1.9], [0, 1.1, -0.2], 0, null, 50, { tall: { keep: [neo], pull: 0 } });
      await steady(g, { title: 'Breathe through the current', label: 'Breath', goal: 'Muscles responding', sec: 5,
        update: s => { ch(g, { charge: s.in ? 1 : 0.2, healed: s.p }); neo.emote(s.in ? 'focus' : 'pain'); } });
      ch(g, { charge: 0 });
      await cut(g, async () => {
        up(mor, -0.2); await talk(g, 'rest.1', { cam: false, look: false });
        neo.show(true); mor.look(null); mor.anim('reach'); neo.emote('sleep');
        shot(g, [0.4, 2.0, 3.0], [0, 1.1, -0.2], 4, [0.4, 2.0, 3.0], 52, { aperture: 0.2 });
        for (let i = 0; i < 3; i++) { await g.fadeOut(0.3); ch(g, { needles: 1 - (i + 1) / 3, days: i + 1 }); mor.place(i % 2 ? A(g, 'doc') : A(g, 'head')); await g.fadeIn(0.3); await W(g, 0.4); }
        await g.fadeOut(0.8);
      }, { keepCamera: true });
    } },

    { id: 'bunk', title: 'The cell', film: [2199, 2243], set: 'neb-quarters', async run(g) {
      g.prop('door').set({ state: 1 });
      const neo = posed(g, NEO, 'bed', 'lie'); g.music('ship', { level: 0.3 });
      shot(g, [1.6, 1.45, 0.6], [-1.1, 1.05, -0.5], 0, null, 40, { aperture: 0.4 });
      await g.interact(null, 'Sit up');
      seat(neo, A(g, 'bed_edge'), 'sit', 0.5); g.sfx('cloth');
      await g.say('wake.1');
      await g.interact(null, 'Pull the line from your arm');
      neo.anim(clipOr(g, 'pull_plug_self', 'pull_plug')); g.sfx('cable_snap', { vol: 0.5 });
      await cut(g, async () => { single(g, neo, [0.9, 1.35, 2.2], 0.75, { dur: 3, eyes: 0.22, x: -0.25 }); await g.say('jack.1'); }, { keepCamera: true });
      await g.interact(null, 'Touch the back of your neck');
      await cut(g, async () => { neo.anim('reach'); single(g, neo, [1.3, 1.5, 0.5], 0.6, { dur: 3, eyes: 0.18, x: 0.2 }); await g.say('neck.1'); });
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
        shot(g, [-1.5, 1.5, -1.6], [0.8, 1.4, 2], 3, [-1.3, 1.5, -1.4], 38, { tall: { pos: [-0.6, 1.7, -1.75], look: [0.8, 1.4, 1.6], fov: 46 } });
        g.sfx('door_open'); await door.to({ state: 0 }, 1);
        await mor.walk([0.7, 0, 0.7]); face(neo, mor);
        await talk(g, ['when.1', 'when.2'], { kinds: ['close', 'mcu'] });
      }, { keepCamera: true });
      await reply(g, [['when.3', []]], { keepCamera: true, kind: 'close' });
      await cut(g, async () => { await talk(g, ['when.4', 'follow.1'], { kinds: ['ecu', 'low'] }); });
      mor.walk([[0.8, 0, 3.2], [-6.5, 0, 3.2]], { speed: 1.5 });
      const c = chatter(g, 'ship.1', { look: false });
      await go(g, [-5.5, 0, 3.2], 'Follow Morpheus', 2);
      await finish(g, c);
      await use(g, [-7, 0, 3.2], 'Climb to the main deck', 'Climb to the main deck', { r: 2.5 });
      await g.fadeOut(0.4);
    } },

    { id: 'deck', title: 'The main deck', film: [2279, 2302], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, [6.6, 0, 6.4, -2.4], { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [4.2, 0, 4.6, 1.2]);
      const C = deckCrew(g); C.mouse.place([6.8, 0, 2.2, -1.2]);
      g.music('ship', { level: 0.6 });
      await cut(g, async () => {
        // Neo steps off the ladder; the camera waits in the open floor ahead of him.
        shot(g, [4.9, 1.3, 1.6], [6.0, 1.45, 5.6], 3, [4.9, 1.45, 1.9], 36, { aperture: 0.5, tall: { keep: [neo], pull: 0 } });
        await neo.walk([5.7, 0, 5.2], { speed: 1.3 }); face(neo, mor);
        at(g, mor, [6.3, 1.68, 4.3], 0.38, { dur: 3, x: -0.3, eyes: 0.1 }); mor.look(neo);
        await talk(g, 'deck.1', { cam: false, with: 'neo' });
        // Sweep around the empty western half of the deck, low past the chairs.
        const p = orbit(g, [0, 0, 0], { from: -0.6, to: -1.5, radius: 6.2, radiusTo: 5.6, height: 1.3, heightTo: 1.7, up: 2.0, dur: D(g, 6), fov: 38, aperture: 0.4, abs: true, tall: false, light: false });
        await talk(g, 'deck.2', { cam: false }); await p;
        neo.place([5.4, 0, 4.0, -2.6]);
      }, { blend: 0 });
      mor.walk([-5.6, 0, -1.2, -1.2]);
      await explore(g, {
        plaque: { at: 'plaque', label: "Read the builder's plaque", need: true, fn: () => cut(g, async () => { neo.place([-6.6, 0, 0.9, -1.9]); shot(g, [-6.6, 1.58, -0.12], [-7.75, 1.56, 0], 3, [-6.8, 1.57, -0.08], 32, { aperture: 0.5, light: false }); await g.say('plaque.1'); }) },
        bench: { at: [-0.5, 0, 6.8], label: 'Inspect the workbench', fn: () => g.toast('Salvaged circuit boards, each one patched by hand.', 3) },
        emp: { at: 'emp', label: 'Examine the red switch', fn: () => g.toast('A guarded switch marked EMP. Best left alone.', 3) },
        core: { at: 'core_front', label: 'Study the core', fn: () => { g.sfx('modem', { vol: 0.4 }); g.toast('A pirate transmitter, warm and humming.', 3); } },
      }, { text: 'Explore the main deck' });
    } },

    { id: 'crew', title: 'The crew', film: [2302, 2321], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, [5.6, 0, 3.9, -2.9], { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [4.3, 0, 3.3, 1.6]);
      const C = deckCrew(g);
      for (const a of Object.values(C)) a.turn(neo, true);
      const pan = (a, b, from, to, dur) => { const e = x => { const v = eyeOf(x); return [v[0], v[1] - 0.2, v[2]]; }; return shot(g, from, e(a), dur, { pos: to, look: e(b) }, 26, { tall: false, aperture: 0.6 }); };
      await cut(g, async () => {
        at(g, mor, [6.4, 1.68, 3.0], 0.4, { x: -0.3, eyes: 0.1 });
        await talk(g, 'crew.1', { cam: false, with: 'neo' });
        let p = pan(C.apoc, C.cypher, [4.6, 1.6, 2.2], [4.3, 1.6, 0.9], D(g, 3.5));
        await talk(g, 'crew.2', { cam: false, look: false }); await p;
        C.cypher.anim('wave'); at(g, C.cypher, [5.5, 1.62, 0.4], 0.5, { dur: 2, x: 0.25 });
        await talk(g, 'crew.3', { cam: false, with: 'neo' });
        const pairMid = mix3(eyeOf(C.tank), eyeOf(C.dozer), 0.5); pairMid[1] -= 0.12;
        shot(g, [4.9, 1.66, -1.0], pairMid, 4, [4.82, 1.66, -1.3], 25, { tall: [C.tank, C.dozer], aperture: 0.6, subject: C.dozer, light: { with: 'tank', second: 0.9, key: 1.35, fill: 0.2, angle: 45, side: 'left' } });
        let said = false;
        g.after(g.lineDur(g.lines['crew.4']) * 0.6, () => { if (!said && g.cine) { at(g, C.mouse, [5.0, 1.55, 4.9], 0.5, { dur: 2, x: 0.25 }); C.mouse.anim('wave'); } });
        await talk(g, 'crew.4', { cam: false, look: false }); said = true;
      }, { blend: 0 });
      const spots = {};
      for (const [id, a] of Object.entries(C)) spots[id] = { at: a, label: `Greet ${a.name}`, r: 1.8, fn: async () => { a.turn(neo); neo.turn(a); await talk(g, (id === 'trinity' ? 'trin' : id) + '.1', { cam: false }); a.turn(null); } };
      spots.go = { at: mor, label: 'Tell Morpheus you are ready', exit: true, r: 1.8 };
      g.vars.met = await explore(g, spots, { text: n => `Meet the crew (${n}/7)`, min: 2, bot: 2 });
    } },

    { id: 'jack', title: 'Jacking in', film: [2321, 2366], set: 'neb-core', async run(g) {
      const neo = hero(g, NEO, [5.4, 0, 4.2, -2.4], { walkOnly: true, cam: TUNE.deckCam });
      const mor = npc(g, MOR, [4.6, 0, 3.4]); const C = deckCrew(g); face(neo, mor); C.mouse.place([6.8, 0, 2.2, -1.2]);
      C.trinity.place([3.6, 0, 5.0, 1.9]);
      await cut(g, async () => { await talk(g, 'ready.1', { kind: 'close' }); mor.anim('nod'); await talk(g, 'ready.2', { kind: 'two', with: 'trinity' }); });
      C.trinity.walk(A(g, 'head0')); mor.walk([0.9, 0, 5.2, 2.2]);
      await use(g, 'beside0', 'Sit in the chair', 'Take your seat', { r: 2 });
      g.control('none'); seat(neo, A(g, 'chair0'), 'lie_chair'); g.sfx('cloth');
      mor.place(A(g, 'beside0')); C.trinity.place(A(g, 'head0')); mor.turn(neo, true); C.trinity.turn(neo, true);
      await cut(g, async () => {
        single(g, neo, [0.3, 1.9, 1.8], 0.9, { dur: 2, eyes: 0.15 }); await W(g, 1.2);
        // Over Neo's shoulder up at Morpheus, then in close.
        single(g, mor, neo.at(0.5, 1.25, 0.3), 0.6, { world: true, dur: 3, x: 0.25, eyes: 0.15 });
        await talk(g, 'seat.1', { cam: false, with: 'neo' });
        single(g, mor, neo.at(0.3, 1.35, -0.2), 0.4, { world: true, dur: 4, x: 0.2 });
        await talk(g, 'seat.2', { cam: false, with: 'neo' });
      }, { keepCamera: true });
      cover(g, neo, null, 'mcu', { side: 1, dur: 6 });
      await steady(g, { title: 'Relax as the probe slides in', label: 'Calm', goal: 'Link', sec: 3.5, band: 0.32, update: s => neo.emote(s.in ? 'focus' : 'pain', 0.7) });
      await cut(g, async () => { single(g, neo, [0.9, 1.5, 0.6], 0.36, { dur: 1.5, eyes: 0.08, push: 0.15 }); await jackIn(g, neo); }, { keepCamera: true });
    } },
  ],
};
