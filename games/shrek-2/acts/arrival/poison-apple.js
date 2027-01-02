import lines from './lines/poison-apple.js';
import { chapter, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, pick, crowd, ids, N, S, E, W, lerp, mix, clamp, aim, fit } from './lib/kit.js';
import { sneak, charge, nerve, strike } from './lib/games.js';

const CAM = { dist: 3.6, fov: 60 };
const king = (g, where, o = {}) => g.hero('harold:cloak', where, { cam: CAM, ...o });
// A stool beside one of the round tables.
const stool = (x, z, r, a) => [x + Math.sin(a) * (r + 0.35), 0, z + Math.cos(a) * (r + 0.35), a + Math.PI];
const seated = (a, seat = 0.5) => { a.mode = 'fixed'; return sit(a, null, seat); };
function patrons(g) {
  const hook = sit(npc(g, 'hook', [-6.6, 0, 0, W], { mode: 'fixed' }), null, 0.5, 'play_piano');
  const P_ = {
    hook,
    pirate: npc(g, 'pirate', 'table1', { held: { hand_r: 'tankard' } }),
    witch: npc(g, 'witch', 'table2'),
    tree: npc(g, 'treant', 'table3'),
    pirate2: npc(g, 'pirate2', 'pirate', 'table4', { held: { hand_r: 'tankard' } }),
    witch2: npc(g, 'witch2', 'witch', [-6.5, 0, -3.5, 1.2]),
    horse: npc(g, 'horseman', 'bar3'),
    extra1: seated(npc(g, 'extra1', 'pirate', stool(-4, 2.5, 0.8, 2.2), { held: { hand_r: 'tankard' } })),
    extra2: seated(npc(g, 'extra2', 'witch', stool(4.5, 3, 0.8, 1.6))),
    extra3: npc(g, 'extra3', 'pirate', [-3.7, 0, -3, N], { held: { hand_r: 'tankard' } }),
    doris: npc(g, 'doris', [0.9, 0, -5.0, N]),
  };
  return P_;
}
const all = p => Object.values(p);

export default chapter({ id: 'poison-apple', lines, stages: ['tavern'], cast: ['harold:cloak', 'cyclops', 'hook', 'pirate', 'witch', 'treant', 'horseman', 'doris', 'frog:lady', 'puss'], moves: ['sneak', 'play_piano', 'knock'], fx: ['claw_marks', 'coins'],
  scenes: [
    { id: 'approach', title: 'The Wrong Side of Town', film: [1637, 1664], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, 'road'); shut(g, 'frontdoor'); g.music('noir'); g.light('moonlit', { sun: { intensity: 1.2 }, ambient: { intensity: 0.28 }, fog: { color: '#1c2638', density: 0.006 }, grade: { target: 36, chroma: 0.45, exposure: 0.85 } }); g.ambience('forest_dark');
      await g.cinema(async () => {
        await g.cam.shot({ pos: [10, 16, 48], look: [0, 4, 5], fov: 45, dur: 4, to: { pos: [4, 4, 46], look: [0, 3, 10] } });
        await line(g, 'approach.1', 'medium');
      });
      g.coinLine([0, 0, 36], [0, 0, 14], 10);
      await g.use('porch', 'Knock', { text: 'Cross the bridge to the Poison Apple', r: 1.6 });
      const cy = npc(g, 'cyclops', [0, 0, 6.4, S]);
      await g.cinema(async () => {
        k.place([0.2, 0, 7.85, N]); g.cam.shot({ pos: [1.3, 1.9, 10.8], look: [0, 1.6, 7.4], fov: 44 });
        k.play('knock'); g.sound('knock'); await g.wait(1.2);
        g.prop('frontdoor').data.hatch = 1; g.prop('frontdoor').sync(); g.sound('click');
        k.place([0.2, 0, 9.4, N]);
        await g.cam.shot({ pos: [0, 1.9, 8.5], look: [0, 1.9, 7.1], fov: 30, dur: 1 });
        g.cam.shot({ pos: [1.3, 1.9, 11.2], look: [0, 1.6, 7.4], fov: 46 });
        await door(g, 'frontdoor'); cy.place([0, 0, 7.2, S]); k.turn(cy, true);
        aim(g, cy, [1.3, 1.7, 9.3], { fov: 40, dur: 3 }); await say(g, 'door.1');
        k.play('shush'); aim(g, k, [-1.1, 1.8, 7.9], { fov: 40, dur: 2 }); await say(g, 'door.2');
        await g.fadeOut(0.4);
      });
    } },

    { id: 'sneak', title: 'Den of Villains', film: [1664, 1681], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, 'door'); shut(g, 'frontdoor'); shut(g, 'backdoor'); const p = patrons(g); g.music('tavern', { level: 0.6 });
      npc(g, 'cyclops', [2.6, 0, 5.8, W - 0.4]);
      await g.cinema(async () => {
        await g.cam.shot({ pos: [1.2, 2.3, 6.7], look: [-2, 1.3, -3], fov: 60, dur: 2.5, to: { pos: [0.8, 2.7, 6] } });
        aim(g, p.hook, [-7.6, 1.7, 1.9], { fov: 38, roll: 0.08, dur: 4, drop: 0.16 }); await say(g, 'tavern.1');
        aim(g, k, [0.9, 1.75, 4.4], { fov: 40, dur: 3 }); await say(g, 'tavern.2');
      });
      p.pirate.place([-2.4, 0, 3.6, E]); p.extra3.place([6.8, 0, -1.8, W]); p.witch.place([2.8, 0, 1.2, W]); p.pirate2.place([-2, 0, -0.5, E]);
      secret(g, [-5.5, 0, 5], 'Eavesdrop on the pirates', 'Three-headed tall tale', 'secret.1');
      secret(g, 'corner', 'Inspect the soup pot', 'Soup with eyes', 'secret.2');
      g.coins([[-5, 0, 5.5], [6.5, 0, 5.5], [-7, 0, 2.5], [7, 0, -2.5]]);
      const B = banter(g);
      await sneak(g, { to: [[1.5, 0, 3], [-1, 0, -2.4]], text: 'Slip through to the bar unnoticed', r: 1.4,
        watchers: [{ a: p.pirate, range: 4.5, sweep: 0.9 }, { a: p.witch, range: 4.5, sweep: 1, rate: 0.8 }, { a: p.pirate2, range: 4, sweep: 0.7, rate: 0.5 }, { a: p.witch2, range: 4, path: [[-6, 0, -2.5], [-3.5, 0, -1.5]] }],
        onCaught: (a, n) => { B(a.char === 'witch' ? 'spotted.2' : 'spotted.1'); k.play('cower', { dur: 0.8 }); g.toast('Keep your hood down!', 1.5); } });
      g.abilities('walk');
    } },

    { id: 'bar', title: 'Asking for Doris', film: [1681, 1724], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, [0, 0, -1, N]); shut(g, 'frontdoor'); shut(g, 'backdoor'); const p = patrons(g); g.music('tavern', { level: 0.4 });
      const frog = npc(g, 'frog:lady', [-0.3, 1.1, -3.85, 1.1], { mode: 'fixed', name: 'Lady Frog', size: 1.6 });
      p.horse.place([3.8, 0, -3, N]);
      await g.use('bar2', 'Get the bartender\'s attention', { text: 'Step up to the bar', r: 1.5 });
      k.place([0.9, 0, -3.05, N]);
      const F = { from: { harold: 'doris', doris: 'harold' } };
      const A = { harold: [{ pos: [0.1, 1.8, -5.2], on: k, fov: 38 }, { pos: [0.3, 1.75, -4.7], on: k, fov: 34 }], doris: [{ pos: [1.9, 1.85, -2.7], on: p.doris, fov: 38 }, { pos: [1.6, 1.8, -3.3], on: p.doris, fov: 34 }] };
      const on = (s, dur = 3) => aim(g, s.on, s.pos, { fov: s.fov, dur });
      await g.cinema(async () => {
        on(A.harold[0]); k.play('wave'); await say(g, 'bar.1');
        g.sound('ribbit'); k.lookAt(frog); g.cam.shot({ pos: [0.45, 1.45, -3.45], look: up(frog.pos, 0.16), fov: 36 }); await say(g, 'bar.2');
        k.turn(frog, true); aim(g, k, [-0.7, 1.8, -4.8], { fov: 38 });
        await pick(g, 'pick', { prompt: 'Deny everything', frame: false });
        k.turn(N, true); k.lookAt(p.doris);
        aim(g, [k, p.doris], [3.3, 2.0, -3.4], { fov: 48, dur: 3 }); await say(g, 'doris.1');
        on(A.doris[0]); p.doris.turn(S); p.doris.lookAt(k); await g.wait(0.8); g.sound('sting_comic');
        aim(g, k, A.harold[0].pos, { fov: 46, drop: 0.06 }); k.play('startle'); await g.wait(0.7); await converse(g, ['doris.2'], { harold: A.harold[1] }, F);
        await converse(g, ['doris.3', 'doris.4'], { harold: A.harold[0], doris: A.doris[0] }, F);
      });
      on(A.harold[0]);
      await g.timing({ kind: 'hold', action: 'act', label: 'Work up the nerve to say it', hold: 1, window: 4 });
      await g.cinema(async () => {
        await converse(g, ['doris.5'], { harold: A.harold[1] }, F);
        g.music('none', { fade: 0.05 }); g.ambience('none'); g.sound('record_scratch'); g.sound('glass_break', { vol: 0.5 });
        for (const a of all(p)) if (a !== p.doris) { if (a.data.seat) a.idle('sit'); else { a.idle('idle'); a.turn(k); } a.lookAt(k); }
        await g.cam.shot({ pos: [-0.6, 2.8, -6], look: [0.5, 1, 3], fov: 60, dur: 2.5, to: { pos: [-0.6, 2.7, -5.6] } });
        g.music('mystery', { level: 0.4 });
        await converse(g, 'tip', { doris: [A.doris[1], A.doris[0]], harold: A.harold[0] }, F);
        p.doris.turn(1.0); p.doris.play('point'); on(A.doris[0]); await g.wait(0.7);
        g.cam.shot({ pos: [2, 2.1, -2.9], look: [9, 1.5, -1], fov: 40, dur: 1.5, to: { pos: [3.2, 2.0, -2.6] } }); await g.wait(1.5);
      });
    } },

    { id: 'hire', title: 'The Specialist', film: [1724, 1762], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, [6.5, 0, -2.5, E]); shut(g, 'backdoor'); g.music('mystery', { level: 0.4 });
      const puss = npc(g, 'puss', [14.2, 0.62, -1, W], { fx: { shadow: 1 }, name: 'Stranger', mode: 'fixed' });
      const eyes = prop(g, 'eyes', 'eyes', [14.15, 1.23, -1, W], { size: [0.2, 0.05, 0.05], visible: false, data: { actor: 'puss' } });
      await g.use('backdoor', 'Peek inside', { text: 'Enter the back room', r: 1.5 });
      g.sound('door_creak'); await door(g, 'backdoor', 1, 1.2);
      await g.reach('back1', { text: 'Step into the dark', r: 1 });
      const K = { pos: [13.2, 1.7, 0.2], on: k, fov: 38 }, D = { pos: [12, 1.5, -2.4], on: puss, fov: 36, drop: 0.1 };
      const both = () => g.cam.shot({ pos: [12.4, 1.9, 2.5], look: [12.6, 1.15, -1], fov: fit(g, 54, 4.4, 3.5) });
      await g.cinema(async () => {
        k.place('back1'); door(g, 'backdoor', 0); g.hook('dark', true); g.grade({ exposure: -0.8, vignette: 0.7 }); g.ambience('none');
        aim(g, k, K.pos, { fov: 42, dur: 2 }); k.play('look_around'); await say(g, 'back.1');
        aim(g, puss, D.pos, D);
        eyes.show(true); g.sound('purr'); await g.wait(0.8);
        await converse(g, ['back.2', 'back.3', 'back.4'], { puss: D, harold: K }, { look: false });
      });
      both(); k.hold('coins');
      await charge(g, { text: 'Toss the purse onto the table: hold {act} and release', label: 'Toss', gauge: 'Toss', sound: 'cloth' });
      await g.cinema(async () => {
        await say(g, 'back.5'); k.play('throw', { dur: 0.6 }); await g.wait(0.3); k.hold(null);
        const purse = prop(g, 'purse', 'purse', k.at(0.1, 1.1, 0.7), { size: [0.3, 0.3, 0.3] });
        await g.arc(purse, [12.5, 0.9, -1], 0.6, { height: 0.5 }); g.sound('coin'); g.sound('thud', { vol: 0.5 });
        g.cam.shot({ pos: [11.7, 1.45, -0.1], look: [13.3, 1.12, -1.0], fov: fit(g, 46, 2.2, 1.8) }); await g.wait(0.8);
        puss.play('claw'); g.sound('claw'); g.fx('claw_marks', { pos: up(purse.pos, 0.15), scale: 0.5 }); purse.set({ state: 1 }); g.fx('coins', { pos: up(purse.pos, 0.15), scale: 0.6 }); g.sound('cash');
        await say(g, 'back.6');
        g.cam.shot({ pos: [13, 1.23, -1], look: [14.15, 1.23, -1], fov: 30, dur: 3, to: { pos: [13.5, 1.23, -1] } });
        await say(g, 'back.7'); g.sound('sting_drama'); await g.wait(0.8);
        await g.fadeOut(0.8); g.hook('dark', false);
      });
    } },
  ] });
