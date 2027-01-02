import lines from './lines/white-rabbit.js';
import { begin, hold, q, hero, scene, seat, stand, npc, shot, shotOn, cover, reply, explore, chatter, follow, reveal } from './lib.js';
import { overlay, possessed, holdFill, lookAround, steady } from './play.js';

const MSG = ['Rise and shine, Neo...', 'You belong to the Matrix...', 'Go after the white rabbit.', 'Someone at the door, Neo.'];
const extras = () => ({
  clips: { at: 'bench', label: 'Read the clippings', line: 'examine', r: 1.3 },
  bed: { at: 'bedside', label: 'Look at the bed', line: 'examine2', r: 1.2 },
  modem: { at: [-0.6, 0, -0.9], label: 'Check the modem', line: 'examine3', r: 0.9, fn: g => g.sfx('modem', { vol: 0.4 }) },
});
const screenCam = (g, d = 0.75, o = {}) => { const s = g.setDef.layout.screen; return shot(g, [s[0] + 0.12, s[1] + 0.05, s[2] + d], s, { fov: 35, ...o }); };
function visitors(g) {
  return [npc(g, 'choi', 'choi', 'door_out'), npc(g, 'dujour', 'dujour', 'dujour'), npc(g, 'f1', 'civilian:club', 'friend1', { seed: 11, base: 'arms_crossed' }), npc(g, 'f2', 'civilianf:club', 'friend2', { seed: 12 })];
}
// A few full characters among the instanced crowd, near the paths the camera takes.
function dancers(g, n = 8) {
  [[8.2, -1.6], [9.5, 3.8], [2.6, -3.2], [-1.2, 4.6], [-6.5, 1.5], [5.5, 4.5]].slice(0, n).forEach(([x, z], i) => npc(g, 'dancer' + i, i % 2 ? 'civilianf:club' : 'civilian:club', [x, 0, z, i * 2.1], { base: i % 3 ? 'dance' : 'dance2', seed: 90 + i, solid: false, data: { lod: 1 } }));
}
const doorCover = g => ({ neo: (a, o, i, d) => shot(g, [1.45, 1.7, 4.3], [1.8, 1.65, 2.2], { fov: 32, dur: d, to: { pos: [1.5, 1.7, 4.15] } }), choi: (a, o, i, d) => shot(g, [2.2, 1.75, 1.5], [1.85, 1.6, 3.6], { fov: 34, dur: d, to: { pos: [2.15, 1.75, 1.65] } }), dujour: (a, o, i, d) => shot(g, [1.6, 1.65, 2.0], [2.55, 1.5, 3.75], { fov: 30, dur: d }) });

export default {
  id: 'white-rabbit', lines, sets: ['awk-apartment', 'awk-club'], cast: ['neo:casual', 'choi', 'dujour', 'trinity:club', 'civilian:club', 'civilianf:club'],
  clips: ['dance', 'dance2', 'lean_wall'], fx: ['strobe', 'fog'],
  beats: [
    { id: 'wake', title: 'Rise and shine', film: [402, 482], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: 'search' }); g.music('mystery', { level: 0.3 });
      const neo = seat(hero(g, 'neo:casual', 'desk', { control: 'none' }), 'desk', 'sit_slump'); neo.emote('sleep');
      await scene(g, async () => {
        overlay(g, 'search'); g.sfx('typing', { vol: 0.4 }); await hold(g, 3); g.screen(null);
        await shot(g, [-0.1, 1.45, -1.75], [-1.3, 1.0, -1.85], { fov: 40, dur: q(g, 2.5), to: { pos: [-0.25, 1.4, -1.8] } });
        await shot(g, [-1.3, 2.8, -1.2], [-1.3, 0, -1.6], { fov: 70, dur: q(g, 2.5), to: { roll: 0.4 } });
        st.screen = ''; g.sfx('click'); screenCam(g); await hold(g, 0.8);
        st.screen = MSG[0]; g.sfx('typing'); await hold(g, 1.8);
      }, { keep: true });
      shot(g, [-0.35, 1.35, -2.2], [-1.3, 1.05, -1.85], { fov: 40 });
      await holdFill(g, { label: 'Hold {interact} to open your eyes', sec: 0.8, sfx: 'breath', onStep: v => g.grade({ blur: 1 - v }) });
      g.grade({ blur: 0 }); neo.emote('surprise', 0.6); neo.pose('sit');
      await scene(g, async () => { await g.say('wake.1'); screenCam(g, 0.9); await hold(g, 1); }, { keep: true });
      neo.pose('sit_type');
      await possessed(g, MSG[1]); st.screen = MSG[1];
      await scene(g, async () => { shot(g, [-0.75, 1.4, -2.55], [-1.3, 1.22, -1.7], { fov: 38 }); await g.say('wake.2'); }, { keep: true });
      await possessed(g, MSG[2], 'Try to cancel it'); st.screen = MSG[2];
      await scene(g, async () => {
        await g.say('wake.3'); neo.pose('sit'); await g.say('wake.4');
        st.screen = MSG[3]; screenCam(g, 0.6); g.sfx('typing'); await hold(g, 1.5);
        g.sfx('knock', { pos: [1.8, 1.2, 2.9] }); g.sfx('sting'); neo.anim('startle', { upper: true }); neo.look([1.8, 1.5, 2.9]);
        shot(g, [-2, 1.6, -1.9], [1.8, 1.3, 2.9], { fov: 40 }); await hold(g, 1); st.screen = '';
        await g.talk('knock', { cam: false });
      }, { keep: true });
      neo.look(null); neo.emote('neutral');
    } },

    { id: 'door', title: 'Visitors', film: [482, 514], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '' }); g.music('mystery', { level: 0.2 });
      const neo = hero(g, 'neo:casual', 'desk_out'); neo.turn(0.8, true); follow(g, { snap: true });
      const [choi] = visitors(g), door = g.prop('door');
      const knock = g.every(dt => { st.k = (st.k || 0) - dt; if (st.k <= 0) { st.k = 6; g.sfx('knock', { pos: [1.8, 1.2, 2.9] }); } });
      await explore(g, { at: 'door_in', label: 'Answer the door', text: 'Answer the door', r: 1.3 }, extras()); knock();
      await scene(g, async () => {
        neo.place([1.5, 0, 2.1, 0.1]); choi.place([1.5, 0, 3.4, Math.PI]); g.sfx('lock'); await door.to({ state: 0.3 }, 0.5);
        // Through the gap on the chain.
        const gap = { neo: (a, o, i, d) => shot(g, [1.36, 1.68, 3.15], [1.5, 1.66, 2.1], { fov: 30, dur: d, to: { fov: 28 } }), '*': (a, o, i, d) => shot(g, [1.3, 1.68, 2.35], [1.55, 1.62, 3.4], { fov: 34, dur: d, to: { fov: 31 } }) };
        await cover(g, ['door.1', 'door.2', 'door.3', 'door.4'], gap, { pair: [neo, choi] });
        choi.anim('give'); neo.anim('take'); await hold(g, 0.8); await g.say('door.5'); g.sfx('door_close'); await door.to({ state: 0 }, 0.3);
      });
      neo.look(null); neo.turn(Math.PI, true); follow(g, { snap: true });
      await g.interact('shelf', 'Take down the green book', { text: 'Fetch the merchandise from its hiding place', r: 1.4 });
      const book = g.prop('book');
      await scene(g, async () => {
        neo.place('shelf'); neo.anim('pickup'); book.set({ pos: [2.2, 1.15, -2.2] });
        shot(g, [2.45, 1.75, -1.95], [2.2, 1.15, -2.2], { fov: 35 }); await hold(g, 0.4);
      }, { keep: true });
      neo.show(false);
      await holdFill(g, { label: 'Hold {interact} to open the hollowed book', sec: 0.8, sfx: 'cloth', onStep: v => { book.state = v; } });
      book.set({ state: 1 }); st.stash = 1; g.sfx('click'); await g.say('book.1'); await hold(g, 0.4);
      book.set({ state: 0, pos: book.home.pos }); neo.show(); neo.hold('disk');
    } },

    { id: 'rabbit', title: 'The white rabbit', film: [514, 583], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '' }); g.music('mystery', { level: 0.2 });
      const neo = hero(g, 'neo:casual', 'shelf'); neo.hold('disk'); neo.turn(0, true); follow(g, { snap: true });
      const [choi, dj] = visitors(g), door = g.prop('door');
      await g.interact('door_in', 'Hand over the disc', { text: 'Take the disc to Choi', r: 1.4 });
      const map = doorCover(g), o = { pair: [neo, choi] };
      await scene(g, async () => {
        neo.place('door_in'); g.sfx('door_open'); await door.to({ state: 1 }, 0.6);
        map.choi(choi, neo, 0, 2); neo.anim('give'); choi.anim('take'); await g.wait(0.6); neo.hold(null); choi.hold('disk');
        await cover(g, 'deal', map, o);
      }, { keep: true });
      map.neo(neo, choi, 0, 3);
      await reply(g, [['feel.1', 0], ['feel2.1', 1]]);
      await scene(g, () => cover(g, 'invite', map, o), { keep: true });
      await reply(g, [['refuse.1', 0], ['refuse2.1', 1]]);
      await scene(g, async () => { await cover(g, ['rabbit.1'], map, o); dj.turn(0.6); await hold(g, 0.6); }, { keep: true });
      st.tattoo = 1; neo.show(false);
      await lookAround(g, [1.8, 1.7, 2.3], 0.1, [{ at: dj.at(-0.17, 1.36, -0.08), label: 'A white rabbit', r: 0.12 }], { label: 'Something catches your eye', limit: 0.9, dwell: 0.5, fov: 50 });
      neo.show();
      await scene(g, async () => {
        g.sfx('sting'); g.music('wonder', { level: 0.5 });
        const t = dj.at(-0.17, 1.36, -0.08); await shot(g, [t[0] - 0.2, t[1] + 0.1, t[2] - 0.7], t, { fov: 30, dur: q(g, 1.6), to: { fov: 16 } });
        shot(g, [2.2, 1.72, 3.3], [1.8, 1.7, 2.2], { fov: 32, dur: 3, roll: 0.12, to: { pos: [2.1, 1.72, 3.0], roll: 0.18 } });
        await g.say('rabbit.2'); await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },

    { id: 'club', title: 'Underground', film: [583, 605], set: 'awk-club', async run(g) {
      const st = begin(g, { energy: 1 }); g.music('club', { level: 0.9 });
      const neo = hero(g, 'neo:casual', 'start', { cam: { dist: 3 } });
      const choi = npc(g, 'choi', 'choi', 'choi', { held: { handR: 'bottle' } }), dj = npc(g, 'dujour', 'dujour', 'dujour', { base: 'dance2' });
      npc(g, 'bartender', 'civilian:club', 'bartender', { seed: 5, name: 'Bartender' });
      [[-2.5, -6.5], [3, -6.5], [8.5, -5]].forEach(([x, z], i) => npc(g, 'd' + i, 'civilianf:club', [x, 0.5, z, i], { base: 'dance', mode: 'fixed', seed: 20 + i, solid: false }));
      dancers(g);
      await scene(g, async () => { reveal(g, 0.5); await shot(g, [-6, 1.5, 6], [0, 1.6, -4], { path: [[-6, 1.5, 6], [-2, 1.7, 3], [2, 1.6, 0], [4, 1.8, -2]], to: { look: [8, 1.6, -5] }, fov: 55, dur: q(g, 4.5) }); });
      g.banner('The club', 'Find Choi');
      await explore(g, { at: [-7.6, 0, -1.4], label: 'Talk to Choi', text: 'Find Choi by the bar', r: 1.8 }, {
        bar: { at: 'bar', label: 'Order a drink', line: 'club3', r: 1.4, fn: () => { neo.hold('bottle'); g.sfx('glass_clink'); } },
        cage: { at: 'cage', label: 'Watch the dancers', text: 'Nobody here looks at anybody for long.', r: 1.6 },
      });
      await scene(g, async () => { neo.turn(choi, true); await cover(g, ['club.1', 'club2.1'], {}, { pair: [neo, choi] }); });
      choi.look(null);
      await g.reach([12.6, 0, 1], { text: 'Find a quiet corner across the floor', r: 1.5 });
      await scene(g, async () => {
        neo.place('alcove'); neo.pose('lean_wall'); neo.mode = 'fixed';
        const tr = npc(g, 'trinity', 'trinity:club', 'arrive');
        tr.walk('meet', { speed: 1.5, direct: true });
        g.cam.drive(c => { c.pos = [tr.pos[0] + 1.8, 0.45, tr.pos[2] + 1.1]; c.look = [tr.pos[0], 0.6, tr.pos[2]]; c.fov = 40; c.roll = 0; });
        await hold(g, 2.6); shot(g, [11, 1.7, 3.2], [13.5, 1.5, 1], { fov: 45 });
        await g.until(() => !tr.goal, 4); tr.place('meet');
      }, { keep: true });
    } },

    { id: 'meet', title: 'Trinity', film: [605, 659], set: 'awk-club', async run(g) {
      begin(g, { energy: 0.7 }); g.music('club', { level: 0.4 }); dancers(g, 8);
      const neo = seat(hero(g, 'neo:casual', 'alcove', { control: 'none' }), 'alcove', 'idle'), tr = npc(g, 'trinity', 'trinity:club', 'meet');
      const map = { trinity: (a, o, i, d) => shot(g, [14.0, 1.62, 1.45], [13.1, 1.58, 1.05], { fov: 34, dur: d, to: { pos: [13.95, 1.62, 1.42] } }), neo: (a, o, i, d) => shot(g, [12.5, 1.7, 0.55], [14.05, 1.68, 1], { fov: 30, dur: d, to: { pos: [12.6, 1.7, 0.6] } }) };
      const o = { pair: [neo, tr] };
      await scene(g, () => cover(g, 'meet', map, o), { keep: true });
      map.neo(neo, tr, 0, 3); await reply(g, [['who.1', 0], ['who2.1', 1]]);
      await scene(g, () => cover(g, 'name', map, o), { keep: true });
      await reply(g, [['how.1', 0], ['how2.1', 1]]);
      await scene(g, () => cover(g, ['warn.1', 'warn.2'], map, o), { keep: true });
      neo.show(false); tr.show(false);
      const w = npc(g, 'watcher', 'civilian:suit', [3, 0, 3, 1.9], { seed: 3, base: 'arms_crossed' });
      await lookAround(g, [13.6, 1.7, 1], -Math.PI / 2, [{ at: w.eye, label: 'A man in a suit, standing perfectly still', r: 0.13 }], { label: 'Who is watching? Scan the crowd', limit: 0.8, dwell: 0.7, timeout: 14 });
      w.remove(); neo.show(); tr.show();
      await scene(g, () => cover(g, ['warn.3', 'warn.4'], map, o), { keep: true });
    } },

    { id: 'question', title: 'The question', film: [659, 717], set: 'awk-club', async run(g) {
      const st = begin(g, { energy: 0.5 }); g.music('club', { level: 0.25 }); dancers(g, 7);
      const neo = seat(hero(g, 'neo:casual', 'alcove', { control: 'none' }), [13.95, 0, 1, -Math.PI / 2], 'idle'), tr = npc(g, 'trinity', 'trinity:club', [13.6, 0, 1.2, Math.PI / 2 + 0.5], { mode: 'fixed' });
      const side = k => (a, o, i, d) => shot(g, [13.5, 1.66, 1.1 + k * 0.85], [13.8, 1.64, 1.1], { fov: 30, dur: d, aperture: 0.8, to: { pos: [13.55, 1.66, 1.1 + k * 0.75] } });
      await scene(g, () => cover(g, ['search.1', 'search.2'], { '*': [side(1), side(-1)] }, { look: false }), { keep: true });
      await steady(g, { label: 'Left and right: tune out the noise and listen', sec: 3.5, width: 0.18, onStep: (p, on) => { st.energy = 0.5 - p * 0.4; g.intensity(0.3 - p * 0.25); g.grade({ vignette: p * 0.6 }); } });
      await scene(g, () => cover(g, ['search.3', 'search.4'], { '*': [side(-1), side(1)] }, { look: false }), { keep: true });
      for (;;) { const v = await reply(g, [['ask.1', 'ask'], ['ask2.1', 'other']]); if (v === 'ask') break; await g.say('ask2.2'); }
      await scene(g, async () => {
        side(1)(tr, neo, 0, 5); await g.say('answer.1');
        tr.mode = 'ground'; tr.walk([8, 0, 0], { direct: true }); shot(g, [14.2, 1.8, 0.2], [10, 1.5, 1], { fov: 40 });
        g.sfx('riser'); g.intensity(1); st.energy = 1; await hold(g, 2.5); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },
  ],
};
