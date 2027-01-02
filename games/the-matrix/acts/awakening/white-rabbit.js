import lines from './lines/white-rabbit.js';
import { frame, cov, ots, begin, hold, q, hero, scene, seat, npc, shot, cover, reply, explore, follow, reveal, local, bend, still, unbend, softLens } from './lib.js';
import { overlay, possessed, lookAround, swipe, spots, rhythm, focus, attend } from './play.js';

const MSG = ['Wake up, Neo...', 'You belong to the Matrix...', 'Go after the white rabbit.', 'Knock, knock, Neo.'];
const HOME = { key: 0.6, rim: 1.0, ang: 65, el: 35, color: '#d8dcc0', rimColor: '#80c8a0', faces: { level: 0.8, balance: 0.5, lift: 0.7, tint: [0.9, 1.03, 1.0] } };
// Lit by the monitors alone, from low in front of him.
const GLOW = { key: 0.5, rim: 0.6, color: '#c8f0c0', rimColor: '#60c890', from: [-2.3, 1.1, -2.2], spec: 0.2, 
  lamps: [{ from: [-1.2, 2.4, 0.8], at: [-2.2, 1.6, 2.7], k: 2.2, angle: 0.55, soft: 1, color: '#70d098', only: 'world' }] };
const CLUB = { key: 0.4, rim: 1.1, ang: 65, el: 30, color: '#d8dcc0', rimColor: '#60d8b8', reach: 1.2, faces: { level: 0.6, balance: 0.35, lift: 0.5, tint: [0.92, 1.04, 0.98] } };
const extras = () => ({
  clips: { at: 'bench', label: 'Read the clippings', line: 'examine', r: 1.3 },
  bed: { at: 'bedside', label: 'Look at the bed', line: 'examine2', r: 1.2 },
  modem: { at: [-0.8, 0, -0.9], label: 'Check the modem', line: 'examine3', r: 0.9, fn: g => g.sfx('modem', { vol: 0.4 }) },
});
// Inside the bezel, with the line of type riding high in the frame.
const screenCam = (g, d = 0.6, o = {}) => { const s = g.setDef.layout.screen; return shot(g, [s[0] + 0.03, s[1] + 0.04, s[2] + d], [s[0], s[1] + 0.03, s[2]], { fov: 26, aperture: 0.15, span: 0.4, ...o }); };
function visitors(g, o = {}) {
  return [npc(g, 'choi', 'choi', 'door_out'), npc(g, 'dujour', 'dujour', 'dujour', o), npc(g, 'f1', 'civilian:club', 'friend1', { seed: 11, base: 'arms_crossed' }), npc(g, 'f2', 'civilianf:club', 'friend2', { seed: 12 })];
}
// A few full characters among the instanced crowd, near the paths the camera takes.
function dancers(g, n = 6) {
  [[6.6, 5.9], [7.2, 3.6], [-1.9, 3.6], [-2.6, 1.8], [-5.5, 1.8], [5.6, 1.9]].slice(0, n).forEach(([x, z], i) => npc(g, 'dancer' + i, i % 2 ? 'civilianf:club' : 'civilian:club', [x, 0, z, i * 2.1], { base: i % 3 ? 'dance' : 'dance2', seed: 90 + i, solid: false, data: { lod: 2 } }));
}
// Coverage across the threshold. Neo is seen past Choi's shoulder; the visitors are grouped in the doorway.
const doorCover = (g, neo, choi, dj) => ({
  neo: [cov('mcu', { ang: -18, x: -0.2, h: 0.5, light: THRESHOLD }), (a, o, i, d) => frame(g, neo, 'ms', { over: choi, side: 1, h: 0.85, back: 0.4, edge: 0.85, lift: -0.15, x: -0.3, y: 0.35, dur: d + 1, light: THRESHOLD })],
  choi: [(a, o, i, d) => frame(g, choi, 'mcu', { from: neo, ang: -12, h: 0.75, x: -0.15, dur: d + 1 }), (a, o, i, d) => frame(g, choi, 'mcu', { over: neo, side: -1, h: 0.8, back: 0.5, edge: 0.85, dur: d + 1 })],
  dujour: (a, o, i, d) => frame(g, dj, 'mcu', { from: neo, ang: 12, h: 0.5, x: 0.15, hide: [choi], dur: d + 1 }),
});
// Hall light from high on one side, and a cold wash on the far wall behind him.
const THRESHOLD = { key: 0.7, rim: 1.3, ang: 65, el: 40, side: 1, color: '#c0dcc0', lamps: [{ from: [1.2, 2.7, 0.2], at: [2.6, 1.8, -2.6], k: 3.5, angle: 0.5, color: '#60c0a0', only: 'world' }] };
const tattooAt = dj => dj.at(-0.2, 1.25, -0.14);

export default {
  id: 'white-rabbit', lines, sets: ['awk-apartment', 'awk-club'], cast: ['neo:casual', 'choi', 'dujour', 'trinity:club', 'civilian:club', 'civilianf:club'],
  clips: ['dance', 'dance2'],
  beats: [
    { id: 'wake', title: 'Wake up, Neo', film: [402, 482], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: 'search', mood: HOME, house: 0.15 }); g.music('mystery', { level: 0.3 });
      const neo = seat(hero(g, 'neo:casual', 'desk', { control: 'none' }), 'desk', 'sit_slump'); neo.emote('sleep'); neo.data.glance = false;
      // Cheek down on his forearm, face turned toward the lens.
      neo.data.bend = { now: 1, add: { spine: [-6, 0, 0] }, head: [8, 68, 72] }; neo.ik = { handL: neo.at(-0.22, 0.78, 0.36), handR: neo.at(0.02, 0.78, 0.6) };
      const asleep = (o = {}) => frame(g, neo, 'cu', { at: [-1.95, 0.95, -1.95], h: 0.34, y: 0.08, x: 0.05, span: 0.42, light: GLOW, ...o });
      // From beside the monitor, looking back at him.
      const front = (o = {}) => frame(g, neo, 'mcu', { at: [-1.3, 1.33, -2.75], x: 0.3, y: 0.12, h: 0.6, soft: 0.5, light: GLOW, ...o });
      const side = (o = {}) => frame(g, neo, 'mcu', { at: [-2.05, 1.3, -2.3], x: -0.25, h: 0.6, light: GLOW, ...o });
      await scene(g, async () => {
        overlay(g, 'search'); g.sfx('typing', { vol: 0.4 }); await hold(g, 2.6); g.screen(null);
        asleep({ dur: 2.5, push: 0.1 }); await hold(g, 2);
        st.lit = { who: 'neo', h: 2, key: 0.9, rim: 1.2, color: '#d0f0d0', from: [-1.3, 1.8, -2.4], lamps: [{ from: [-1.3, 1.6, -2.3], at: [-1.3, 0.8, -1.9], k: 0.8, angle: 0.9, color: '#c8f0d8' }] };
        await shot(g, [-1.3, 2.82, -1.4], [-1.3, 0, -1.85], { fov: 62, roll: 0.2, dur: q(g, 2.4), to: { roll: 0.45, fov: 59 }, aperture: 'wide' }); st.lit = null;
        st.screen = ''; g.sfx('click'); neo.show(false); screenCam(g); await hold(g, 0.7);
        st.screen = MSG[0]; g.sfx('typing'); await hold(g, 1.8);
      }, { keep: true });
      neo.show(); asleep({ h: 0.34 }); g.grade({ blur: 0.8 });
      await swipe(g, { label: 'Push up to open your eyes', dir: [0, 1], sec: 0.9, sfx: 'breath', onStep: v => { g.grade({ blur: 0.8 * (1 - v) }); neo.emote(v > 0.5 ? 'surprise' : 'sleep', v > 0.5 ? 0.5 : 1); } });
      g.grade({ blur: 0 }); neo.emote('surprise', 0.6); delete neo.data.bend; neo.ik = {}; neo.place('desk'); neo.pose('sit');
      await scene(g, async () => { front({ dur: 2 }); await g.say('wake.1'); screenCam(g, 0.7, { dur: 1.2, to: { fov: 28 } }); await hold(g, 1); }, { keep: true });
      neo.pose('sit_type');
      await possessed(g, MSG[1]); st.screen = MSG[1];
      await scene(g, async () => { side({ dur: 3 }); await g.say('wake.2'); }, { keep: true });
      await possessed(g, MSG[2], 'Try to cancel it'); st.screen = MSG[2];
      await scene(g, async () => {
        const s = g.setDef.layout.screen; await shot(g, [s[0] - 0.1, s[1] + 0.055, s[2] + 0.2], [s[0] - 0.08, s[1] + 0.055, s[2]], { fov: 26, dur: q(g, 1.2), to: { pos: [s[0] + 0.06, s[1] + 0.055, s[2] + 0.2], look: [s[0] + 0.08, s[1] + 0.055, s[2]] }, linear: true });
        front({ dur: 5, h: 0.56 }); await g.say('wake.3'); neo.pose('sit'); await g.say('wake.4');
        st.screen = MSG[3]; screenCam(g, 0.55); g.sfx('typing'); await hold(g, 1.5);
        g.sfx('knock', { pos: [1.8, 1.2, 2.9] }); g.sfx('sting'); st.house = 0.7; neo.anim('startle', { upper: true }); neo.look([1.8, 1.5, 2.9]);
        frame(g, neo, 'mcu', { from: [1.8, 1.5, 2.9], ang: 20, x: -0.25, dur: 4 }); await hold(g, 0.6); st.screen = '';
        await g.say('knock.1');
        shot(g, [-0.6, 1.5, -1.2], [1.8, 1.3, 2.9], { fov: 40, dur: 2, to: { fov: 34 } }); await g.say('knock.2');
      }, { keep: true });
      neo.look(null); neo.emote('neutral'); st.house = 1;
    } },

    { id: 'door', title: 'Visitors', film: [482, 514], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '', mood: HOME }); g.music('mystery', { level: 0.2 });
      const neo = hero(g, 'neo:casual', 'desk_out', { walkOnly: true }); neo.turn(0.8, true); follow(g, { snap: true });
      const [choi, dj] = visitors(g), door = g.prop('door');
      const knock = g.every(dt => { st.k = (st.k || 0) - dt; if (st.k <= 0) { st.k = 6; g.sfx('knock', { pos: [1.8, 1.2, 2.9] }); } });
      await explore(g, { at: 'door_in', label: 'Answer the door', text: 'Answer the door', r: 1.3 }, extras()); knock();
      g.control('none');
      // The door stays on its chain; only a narrow gap opens on the west jamb.
      neo.place([1.38, 0, 2.0, 0]); choi.place([1.56, 0, 3.12, Math.PI]); dj.place([1.34, 0, 3.4, Math.PI - 0.2]); dj.emote('smile', 0.6);
      g.actor('f1').place([1.25, 0, 4.6, Math.PI]); g.actor('f2').place([1.52, 0, 4.4, 3.0]);
      // Faces crowd the narrow gap between the dark jamb and the edge of the door.
      const inGap = (a, o, i, d) => frame(g, choi, 'cu', { at: [1.42, 1.62, 1.7], h: 0.56, x: -0.22, y: 0.32, hide: [neo], dur: d + 1, light: { key: 0.75, rim: 1.2, ang: 55, el: 45, side: -1, color: '#e0dcc0', reach: 1.5, lamps: [{ from: [1.2, 2.5, 5.0], at: [1.4, 1.6, 3.3], k: 1.5, angle: 0.5, color: '#e0d8b0' }] } });
      const outGap = (a, o, i, d) => frame(g, neo, 'cu', { at: [1.3, 1.6, 3.6], h: 0.6, x: -0.5, y: 0.2, hide: [choi, dj, g.actor('f1'), g.actor('f2')], dur: d + 1, light: { key: 0.6, rim: 0.8, ang: 50, el: 30, side: 1, color: '#c8d8a8', lamps: [{ from: [2.4, 2.4, 4.2], at: [1.8, 1.6, 2.5], k: 1.1, angle: 0.4, color: '#c0c8a0', only: 'world' }] },
        tall: { x: 0, h: 0.7 } });
      await scene(g, async () => {
        shot(g, [0.9, 1.75, 1.0], [1.6, 1.5, 3.0], { fov: 40 }); g.sfx('lock'); st.chain = 1; await door.to({ state: 0.42 }, 0.5);
        await cover(g, ['door.1', 'door.2', 'door.3', 'door.4'], { neo: outGap, '*': inGap }, { pair: [neo, choi] });
      }, { keep: true });
      shot(g, [1.4, 1.45, 2.0], [1.42, 1.27, 2.8], { fov: 34 }); neo.show(false); choi.hands.R = 'grip';
      const pass = v => { choi.ik.handR = [1.42, 1.24, 2.84]; st.cash = [1.41, 1.31 - v * 0.04, 2.72 - v * 0.5]; };
      pass(0);
      await swipe(g, { label: 'Pull down to take the cash through the gap', dir: [0, -1], sec: 0.6, sfx: 'cloth', onStep: pass });
      neo.show(); choi.ik = {}; choi.hands.R = null; st.cash = null; g.score(25);
      await scene(g, async () => { outGap(0, 0, 0, 2); await g.say('door.5'); g.sfx('door_close'); await door.to({ state: 0 }, 0.3); st.chain = 0; });
      g.control('walk'); neo.look(null); neo.turn(Math.PI, true); follow(g, { snap: true });
      await g.interact('shelf', 'Take down the green book', { text: 'Fetch the merchandise from its hiding place', r: 1.4 });
      const book = g.prop('book'); g.control('none');
      neo.place('shelf'); book.set({ pos: [2.2, 1.2, -2.15] }); st.book = 1; neo.show(false);
      shot(g, [2.4, 1.56, -1.9], [2.17, 1.22, -2.15], { fov: 38, roll: -0.12, aperture: 0.3 });
      await swipe(g, { label: 'Push left to open the hollowed book', dir: [-1, 0], sec: 0.7, sfx: 'cloth', onStep: v => { book.state = v; } });
      book.set({ state: 1 }); st.stash = 1;
      await spots(g, { label: 'Stash the cash, then take a disc', sfx: 'click', spots: [
        { at: [2.166, 1.235, -2.15], r: 0.2, label: 'Stash the cash' }, { at: [2.236, 1.23, -2.15], r: 0.2, label: 'Take a disc' }] });
      await scene(g, () => g.say('book.1'), { keep: true });
      book.set({ state: 0, pos: book.home.pos }); st.book = 0; neo.show(); neo.hold('disk');
    } },

    { id: 'rabbit', title: 'The white rabbit', film: [514, 583], set: 'awk-apartment', async run(g) {
      const st = begin(g, { screen: '', mood: HOME }); g.music('mystery', { level: 0.2 });
      const neo = hero(g, 'neo:casual', [1.6, 0, -1.2, 0], { walkOnly: true, cam: { dist: 1.8, shoulder: 0.35 } }); neo.hold('disk'); follow(g, { snap: true, yaw: 0.1 });
      // Her shoulder is seen in close-up, so she gets the finest body.
      const [choi, dj] = visitors(g, { data: { lod: 0 } }), door = g.prop('door');
      await g.interact('door_in', 'Hand over the disc', { text: 'Take the disc to Choi', r: 1.4 });
      g.control('none');
      const map = doorCover(g, neo, choi, dj), o = { pair: [neo, choi] };
      await scene(g, async () => {
        neo.place([1.75, 0, 2.4, 0]); choi.place([1.75, 0, 3.4, Math.PI]); dj.place([2.3, 0, 3.75, Math.PI + 0.35]);
        // Establish the doorway before it opens.
        shot(g, [0.6, 1.75, 0.9], [1.9, 1.5, 3.3], { fov: 42 });
        g.sfx('door_open'); await door.to({ state: 1 }, 0.6);
        frame(g, choi, 'ms', { with: neo, side: 1, ang: 50, h: 1.3 }); neo.anim('give'); choi.anim('take'); await g.wait(0.6); neo.hold(null); choi.hold('disk');
        await hold(g, 0.4); choi.hold(null);
        await cover(g, 'deal', map, o);
      }, { keep: true });
      await reply(g, [['feel.1', 0], ['feel2.1', 1]], { who: neo, from: choi });
      await scene(g, () => cover(g, ['invite.1'], map, o), { keep: true });
      // Size up the crowd in the hall while Choi talks.
      neo.show(false);
      await attend(g, { eye: [1.75, 1.7, 2.45], at: choi, fov: 55, lines: ['invite.2', 'invite.3'], min: 5, label: 'Look over Choi\'s friends', spots: [
        { at: dj, label: 'Dujour', text: 'She has not stopped smiling since the door opened.', r: 0.13 },
        { at: g.actor('f1'), label: 'The one with folded arms', text: 'Dressed for somewhere that opens at midnight.' },
        { at: g.actor('f2'), label: 'The one at the back', text: 'Already dancing to music only she can hear.', fn: () => g.actor('f2').pose('dance2') },
      ] });
      neo.show();
      await reply(g, [['refuse.1', 0], ['refuse2.1', 1]], { who: neo, from: choi });
      await scene(g, async () => { await cover(g, ['rabbit.1'], map, o); choi.walk([1.0, 0, 4.0], { direct: true }); dj.place([2.05, 0, 3.6, 0.5]); still(dj); bend(dj, { head: [5, -40, 0] }); await hold(g, 0.5); }, { keep: true });
      st.tattoo = 1; neo.show(false); st.lit = { who: 'dujour', part: 'bladeL', h: 0.8, key: 0.6, rim: 0.5, ang: 40, el: 40 };
      await lookAround(g, [1.75, 1.7, 2.45], -0.25, [{ at: tattooAt(dj), label: 'A white rabbit', r: 0.13 }], { label: 'Something catches your eye', limit: 0.9, dwell: 0.5, fov: 50 });
      neo.show(); st.lit = null;
      await scene(g, async () => {
        g.sfx('sting'); g.music('wonder', { level: 0.5 });
        // Close and canted, so her arm runs across the frame and the ink sits off centre in a raking light.
        dj.place([2.4, 0, 3.8, 0.9]); bend(dj, { head: [5, -40, 0], reach: { L: { at: dj.at(-0.36, 1.0, 0.15), elbow: [-0.3, -1, -0.5] } } }); st.hush = 1;
        frame(g, dj, 'ecu', { part: 'bladeL', ang: 150, el: 12, h: 0.31, x: 0.24, y: 0.04, roll: -0.45, fov: 30, dur: 2.2, to: { h: 0.23, roll: -0.55 }, ease: 'out', clip: false, soft: 0.4, hide: [g.actor('f1'), g.actor('f2')],
          light: { key: 0.25, rim: 0.9, ang: 80, el: 50, side: 1, color: '#b8dcc8', rimColor: '#90e0c8', spec: 0.5, faces: { level: 0.7, tint: [0.8, 1.05, 1.0] } }, tall: { roll: -0.15, x: 0, y: 0, h: 0.4, span: 0.24, to: { h: 0.3, roll: -0.2 } } }); await hold(g, 2);
        st.hush = 0; unbend(dj, true);
        frame(g, neo, 'cu', { ang: -10, h: 0.5, roll: 0.1, dur: 3, to: { h: 0.34, roll: 0.18 }, ease: 'out' });
        await g.say('rabbit.2'); await g.fadeOut(q(g, 0.4));
      }, { keep: true });
    } },

    { id: 'club', title: 'Underground', film: [583, 605], set: 'awk-club', async run(g) {
      const st = begin(g, { energy: 1, mood: CLUB, part: 0.8 }); g.music('club', { level: 0.9 });
      const neo = hero(g, 'neo:casual', 'start', { cam: { dist: 2.6, shoulder: 0.4 } });
      const choi = npc(g, 'choi', 'choi', 'choi', { held: { handR: 'bottle' } }), dj = npc(g, 'dujour', 'dujour', 'dujour', { base: 'dance2' });
      npc(g, 'bartender', 'civilian:club', 'bartender', { seed: 5, name: 'Bartender' });
      [[-2.5, -6.5], [3, -6.5], [8.5, -5]].forEach(([x, z], i) => npc(g, 'd' + i, 'civilianf:club', [x, 0.5, z, i], { base: 'dance', mode: 'fixed', seed: 20 + i, solid: false, data: { lod: 2 } }));
      dancers(g);
      g.every(dt => { st.kick = Math.max(0, (st.kick || 0) - dt * 4); });
      // A long lens tracking sideways past a dark post, onto dancers cut out against the lit haze.
      await scene(g, async () => { reveal(g, 0.5); neo.show(false); await shot(g, [-4.0, 1.55, 6.2], [-3.0, 1.85, -3.4], { to: { pos: [-1.6, 1.6, 6.2], look: [-1.2, 1.85, -3.4] }, fov: 32, dur: q(g, 4.5), linear: true, aperture: 0.25, focus: 4.5 }); }); st.part = undefined;
      neo.show(); neo.place([-2, 0, 9.5, Math.PI]); follow(g, { snap: true });
      g.banner('The club', 'Find Choi');
      await explore(g, { at: [-7.6, 0, -1.4], label: 'Talk to Choi', text: 'Find Choi by the bar', r: 1.8 }, {
        bar: { at: 'bar', label: 'Order a drink', line: 'club3', r: 1.4, fn: () => { neo.hold('bottle'); g.sfx('glass_clink'); } },
        dance: { at: [1.5, 0, 1.5], label: 'Try to blend in on the dance floor', r: 1.6, fn: async () => {
          neo.pose('dance'); frame(g, neo, 'mw', { ang: 30, el: 5, h: 1.9, dur: 8, arc: 50, track: 3 });
          await rhythm(g, { label: 'Move with the beat. Press {interact} in time', n: 6, bpm: 126, color: '#50e0d0', sfx: 'click', max: 9, onBeat: hit => { if (hit) st.kick = 1; } });
          neo.pose(null); g.toast('Nobody noticed. That is the point.'); follow(g);
        } },
      });
      await scene(g, async () => { neo.place([-7.6, 0, -1.5]); neo.turn(choi, true); choi.turn(neo, true); dj.turn(neo, true); await cover(g, ['club.1', 'club2.1'], { choi: cov('mcu', { ang: 20, x: -0.2 }), dujour: cov('mcu', { ang: -20, x: 0.2 }) }, { pair: [neo, choi] }); });
      choi.look(null); dj.look(null);
      await g.reach([9.0, 0, 5.8], { text: 'Find a quiet corner across the floor', r: 1.5 });
      await scene(g, async () => {
        neo.place('alcove'); neo.pose('idle'); neo.mode = 'fixed';
        const tr = npc(g, 'trinity', 'trinity:club', 'arrive');
        tr.walk('meet', { speed: 1.6, direct: true });
        g.cam.drive(c => { c.pos = local(tr.pos, tr.yaw, -0.7, 0.5, 2.0); c.look = [tr.pos[0], 0.65, tr.pos[2]]; c.fov = 40; c.roll = 0; softLens(c, 0.3); });
        await hold(g, 2.4); frame(g, neo, 'ms', { ang: 35, x: 0.3, h: 1.3 });
        await g.until(() => !tr.goal, 4); tr.place('meet');
      }, { keep: true });
    } },

    { id: 'meet', title: 'Trinity', film: [605, 659], set: 'awk-club', async run(g) {
      begin(g, { energy: 0.7, mood: CLUB }); g.music('club', { level: 0.4 }); dancers(g, 2);
      const neo = seat(hero(g, 'neo:casual', 'alcove', { control: 'none' }), 'alcove', 'idle'), tr = npc(g, 'trinity', 'trinity:club', 'meet');
      neo.turn(tr, true); tr.turn(neo, true);
      // Frontal single on Trinity against the crowd; Neo past her shoulder.
      const onT = { key: 0.38, rim: 1.0, ang: 70, el: 30, side: -1 }, onN = { key: 0.42, rim: 1.2, ang: 70, el: 30, side: 1 };
      const map = { trinity: [cov('mcu', { ang: -12, h: 0.44, fov: 20, x: 0.25, y: 0.2, soft: 0.8, light: onT }), cov('cu', { ang: -14, h: 0.36, fov: 20, x: 0.2, soft: 0.8, light: onT })],
        neo: [cov('mcu', { ang: -18, x: -0.2, h: 0.5, fov: 22, light: onN }), cov('mcu', { at: [8.06, 1.6, 4.56], h: 0.78, x: -0.25, y: 0.3, soft: 0.6, light: { ...onN, lamps: [{ from: [9.6, 2.6, 4.6], at: [8.6, 1.4, 5.5], k: 0.8, angle: 0.4, color: '#b0d0c0', only: 'chars' }] }, tall: { at: undefined, over: tr, side: 1 } })] };
      const o = { pair: [neo, tr] };
      await scene(g, () => cover(g, 'meet', map, o), { keep: true });
      await reply(g, [['who.1', 0], ['who2.1', 1]], { who: neo, from: tr });
      await scene(g, () => cover(g, 'name', map, o), { keep: true });
      await reply(g, [['how.1', 0], ['how2.1', 1]], { who: neo, from: tr });
      const tight = { trinity: cov('cu', { ang: -12, h: 0.36, fov: 20, x: 0.2, light: onT }), neo: cov('cu', { ang: -18, x: -0.2, fov: 22, light: onN }) };
      await scene(g, () => cover(g, ['warn.1', 'warn.2'], tight, o), { keep: true });
      neo.show(false); tr.show(false);
      const w = npc(g, 'watcher', 'civilian:suit', 'watch', { seed: 3, base: 'arms_crossed' }); w.turn(neo, true);
      const eye = [9.3, 1.72, 5.95];
      const found = await lookAround(g, eye, -2.1, [{ at: w.eye, label: 'A man in a suit, standing perfectly still', r: 0.13 }], { label: 'Who is watching? Scan the crowd', limit: 0.9, dwell: 0.7, timeout: 14, fov: 45 });
      if (found !== 'none') { g.vars.sawWatcher = 1; g.toast('He was looking straight at you.'); }
      w.remove(); neo.show(); tr.show();
      await scene(g, () => cover(g, ['warn.3', 'warn.4'], tight, o), { keep: true });
    } },

    { id: 'question', title: 'The question', film: [659, 717], set: 'awk-club', async run(g) {
      const st = begin(g, { energy: 0.5, mood: CLUB }); g.music('club', { level: 0.25 }); dancers(g, 2);
      const neo = seat(hero(g, 'neo:casual', 'alcove', { control: 'none' }), 'alcove', 'idle');
      // Cheek to cheek: she stands just off his right shoulder, her mouth by his ear. Each angle cheats her
      // a little closer, as a film crew would.
      const tr = npc(g, 'trinity', 'trinity:club', [...neo.at(0.14, 0.07, 0.18), neo.yaw + Math.PI + 0.5], { mode: 'fixed', solid: false });
      neo.data.glance = tr.data.glance = false; neo.data.gestures = tr.data.gestures = false;
      const side = k => (a, o, i, d) => {
        neo.data.bend = { now: 1, head: [10, k > 0 ? -12 : -25, 0] }; tr.data.bend = { now: 1, head: [0, k > 0 ? -30 : 15, 0] };
        tr.place([...neo.at(k > 0 ? 0.12 : 0.13, 0.07, k > 0 ? 0.19 : 0.17), neo.yaw + Math.PI + 0.5]);
        return frame(g, k > 0 ? neo : tr, 'cu', { ang: k > 0 ? 36 : 24, h: 0.32, fov: 20, x: k > 0 ? 0.35 : 0.3, y: 0.15, dur: d + 1, soft: 1, light: { key: 0.5, rim: 1.1, ang: 75, el: 25, side: k > 0 ? -1 : 1, reach: 0.8 } });
      };
      await scene(g, () => cover(g, ['search.1', 'search.2'], { '*': [side(1), side(-1)] }, { look: false }), { keep: true });
      side(1)(0, 0, 0, 6);
      await focus(g, { eye: neo.at(-0.05, 1.7, 0.05), at: [3, 1.7, 1.8], pulls: [[2, 3.5, -6], [0, 1.5, 7], [4, 4, 2]], fov: 45, sec: 3.5, label: 'Tune out the club. Keep your focus steady', pullSfx: 'whoosh',
        onStep: (p, on) => { neo.show(false); tr.show(false); st.energy = 0.5 - p * 0.4; g.intensity(0.3 - p * 0.25); g.grade({ vignette: p * 0.6, blur: on ? 0 : 0.3 }); } });
      g.grade({ blur: 0 }); neo.show(); tr.show();
      await scene(g, () => cover(g, ['search.3', 'search.4'], { '*': [side(-1), side(1)] }, { look: false }), { keep: true });
      for (;;) { side(1)(0, 0, 0, 6); const v = await reply(g, [['ask.1', 'ask'], ['ask2.1', 'other']], { who: neo, cam: { ang: 25, h: 0.44 } }); if (v === 'ask') break; side(-1)(0, 0, 0, 3); await g.say('ask2.2'); }
      await scene(g, async () => {
        side(-1)(tr, neo, 0, 5); await g.say('answer.1');
        delete tr.data.bend; neo.data.bend = { head: [4, -10, 0], k: 1, w: 0, rate: 2 }; tr.place([tr.pos[0], 0, tr.pos[2]]); tr.mode = 'ground'; tr.walk([3, 0, 1.5], { direct: true }); frame(g, neo, 'cu', { ang: 20, x: 0.3, dur: 3, hide: [tr] });
        g.sfx('riser'); g.intensity(1); st.energy = 1; await hold(g, 1.2);
        shot(g, [9.9, 1.8, 6.7], [5, 1.5, 3], { fov: 40 }); await hold(g, 1.6); await g.fadeOut(q(g, 0.5));
      }, { keep: true });
    } },
  ],
};
