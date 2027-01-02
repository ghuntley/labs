import lines from './lines/poison-apple.js';
import { chapter, npc, P, at, up, prop, say, chat, bark, banter, line, converse, sit, stand, face, glide, cut, door, shut, opened, secret, pick, crowd, ids, N, S, E, W, lerp, mix, clamp } from './lib/kit.js';
import { sneak, charge, nerve, strike } from './lib/games.js';

const CAM = { dist: 3.6, fov: 60 };
const king = (g, where, o = {}) => g.hero('harold:cloak', where, { cam: CAM, ...o });
function patrons(g) {
  const hook = sit(npc(g, 'hook', 'piano'), null, 0.5, 'play_piano');
  const P_ = {
    hook,
    pirate: npc(g, 'pirate', 'table1'),
    witch: npc(g, 'witch', 'table2'),
    tree: npc(g, 'treant', 'table3'),
    pirate2: npc(g, 'pirate2', 'pirate', 'table4', { held: { hand_r: 'tankard' } }),
    witch2: npc(g, 'witch2', 'witch', [-6.5, 0, -3.5, 1.2]),
    horse: npc(g, 'horseman', 'bar3'),
    extra1: npc(g, 'extra1', 'pirate', [-7, 0, 4.6, E]),
    extra2: npc(g, 'extra2', 'witch', [6.2, 0, 3.2, W]),
    extra3: npc(g, 'extra3', 'pirate', 'bar5', { held: { hand_r: 'tankard' } }),
    doris: npc(g, 'doris', [0, 0, -5.3, N]),
  };
  return P_;
}
const all = p => Object.values(p);

export default chapter({ id: 'poison-apple', lines, stages: ['tavern'], cast: ['harold:cloak', 'cyclops', 'hook', 'pirate', 'witch', 'treant', 'horseman', 'doris', 'frog:lady', 'puss'], moves: ['sneak', 'play_piano', 'knock'], fx: ['claw_marks', 'coins'],
  scenes: [
    { id: 'approach', title: 'The Wrong Side of Town', film: [1637, 1664], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, 'road'); shut(g, 'frontdoor'); g.music('noir'); g.light('moonlit'); g.ambience('forest_dark');
      await g.cinema(async () => {
        await g.cam.shot({ pos: [10, 16, 48], look: [0, 4, 5], fov: 45, dur: 4, to: { pos: [4, 4, 46], look: [0, 3, 10] } });
        await line(g, 'approach.1', 'medium');
      });
      g.coinLine([0, 0, 36], [0, 0, 14], 10);
      await g.use('porch', 'Knock', { text: 'Cross the bridge to the Poison Apple', r: 1.6 });
      const cy = npc(g, 'cyclops', [0, 0, 6.4, S]);
      await g.cinema(async () => {
        k.place([0, 0, 8.6, N]); g.cam.shot({ pos: [1.8, 1.9, 10.5], look: [0, 1.7, 7.2], fov: 42 });
        k.play('knock'); g.sound('knock'); await g.wait(1.2);
        g.prop('frontdoor').data.hatch = 1; g.prop('frontdoor').sync(); g.sound('click');
        await g.cam.shot({ pos: [0, 1.9, 8.4], look: [0, 1.9, 7.1], fov: 30, dur: 1 });
        await door(g, 'frontdoor'); cy.place([0, 0, 6.8, S]);
        await line(g, 'door.1', 'low', { from: k }); k.play('shush'); await line(g, 'door.2', 'close', { from: cy, angle: 0.7 });
        await g.fadeOut(0.4);
      });
    } },

    { id: 'sneak', title: 'Den of Villains', film: [1664, 1681], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, 'door'); shut(g, 'frontdoor'); shut(g, 'backdoor'); const p = patrons(g); g.music('tavern', { level: 0.6 });
      npc(g, 'cyclops', 'doorman');
      await g.cinema(async () => {
        await g.cam.shot({ pos: [1.5, 2.2, 6.6], look: [-2, 1.3, -3], fov: 60, dur: 2.5, to: { pos: [1, 2.6, 6] } });
        g.cam.shot({ pos: [-4.6, 1.6, 1.6], look: p.hook, fov: 42, roll: 0.15 }); await say(g, 'tavern.1');
        await line(g, 'tavern.2', 'close', { angle: 0.5 });
      });
      p.pirate.place([-2.4, 0, 3.6, E]); p.extra3.place([6.5, 0, -1.5, W]); p.witch.place([2.8, 0, 1.2, W]); p.pirate2.place([-2, 0, -0.5, E]);
      secret(g, [-6.5, 0, 5], 'Eavesdrop on the pirates', 'Three-headed tall tale', 'secret.1');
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
      const frog = npc(g, 'frog:lady', [-1.2, 1.1, -3.9, 0.8], { mode: 'fixed', name: 'Lady Frog', size: 1.6 });
      await g.use('bar2', 'Get the bartender\'s attention', { text: 'Step up to the bar', r: 1.5 });
      k.place('bar2');
      const F = { from: { harold: 'doris', doris: 'harold' } };
      await g.cinema(async () => {
        g.cam.shot({ pos: [0.5, 1.9, -5.2], look: [0, 1.5, -3], fov: 50 }); await say(g, 'bar.1');
        g.sound('ribbit'); g.cam.shot({ pos: [-0.6, 1.4, -3.3], look: up(frog.pos, 0.15), fov: 35 }); await say(g, 'bar.2');
        await pick(g, 'pick', { prompt: 'Deny everything', from: frog });
        g.cam.shot({ pos: [1, 1.9, -1.6], look: [0, 1.6, -5.3], fov: 42 }); await say(g, 'doris.1');
        p.doris.turn(S); await g.wait(0.8); g.sound('sting_comic');
        await line(g, 'doris.2', 'close', { from: p.doris });
        await converse(g, ['doris.3', 'doris.4'], { '*': 'ots' }, F);
      });
      g.cam.frame(k, 'close', { from: p.doris });
      await g.timing({ kind: 'hold', action: 'act', label: 'Work up the nerve to say it', hold: 1, window: 4 });
      await g.cinema(async () => {
        await line(g, 'doris.5', 'close', { from: p.doris });
        g.music('none', { fade: 0.05 }); g.ambience('none'); g.sound('record_scratch'); g.sound('glass_break', { vol: 0.5 });
        for (const a of all(p)) if (a !== p.doris) { a.idle('idle'); a.turn(k); a.lookAt(k); }
        await g.cam.shot({ pos: [-1, 3.2, -6], look: [0, 1, 3], fov: 60, dur: 2.5, to: { pos: [-1, 3, -5.6] } });
        g.music('mystery', { level: 0.4 });
        await converse(g, 'tip', { doris: ['close', 'ots'], harold: 'ots' }, F);
        p.doris.play('point'); g.cam.shot({ pos: [2, 2, -2.5], look: [9, 1.5, -1], fov: 40, dur: 1.5 }); await g.wait(1.5);
      });
    } },

    { id: 'hire', title: 'The Specialist', film: [1724, 1762], stage: 'tavern', variant: 'night', async run(g) {
      const k = king(g, [6.5, 0, -2.5, E]); shut(g, 'backdoor'); g.music('mystery', { level: 0.4 });
      const puss = npc(g, 'puss', [14.2, 0, -1, W], { fx: { shadow: 1 }, name: 'Stranger', mode: 'fixed' }); puss.pos[1] = 0.6;
      const eyes = prop(g, 'eyes', 'eyes', [14.08, 1.23, -1, W], { size: [0.2, 0.05, 0.05], visible: false, data: { actor: 'puss' } });
      await g.use('backdoor', 'Peek inside', { text: 'Enter the back room', r: 1.5 });
      g.sound('door_creak'); await door(g, 'backdoor', 1, 1.2);
      await g.reach('back1', { text: 'Step into the dark', r: 1 });
      const K = { pos: [13.4, 1.6, 0.2], look: [11, 1.5, -1], fov: 40 }, D = { pos: [12, 1.5, -2.4], look: [14.1, 1.15, -1], fov: 40 };
      await g.cinema(async () => {
        k.place('back1'); door(g, 'backdoor', 0); g.hook('dark', true); g.grade({ exposure: -0.8, vignette: 0.7 }); g.ambience('none');
        g.cam.shot(D); await say(g, 'back.1');
        eyes.show(true); g.sound('purr'); await g.wait(0.8);
        await converse(g, ['back.2', 'back.3', 'back.4'], { puss: D, harold: K }, { look: false });
      });
      g.cam.shot({ pos: [11.2, 2.1, 1.8], look: [12.5, 1, -1], fov: 50, blend: 0.4 });
      await charge(g, { text: 'Toss the purse onto the table: hold {act} and release', label: 'Toss', gauge: 'Toss', sound: 'cloth' });
      await g.cinema(async () => {
        await say(g, 'back.5'); k.play('throw');
        const purse = prop(g, 'purse', 'purse', k.chest, { size: [0.3, 0.3, 0.3] });
        await g.arc(purse, [12.4, 0.9, -1], 0.6, { height: 0.5 }); g.sound('coin'); g.sound('thud', { vol: 0.5 });
        g.cam.shot({ pos: [11.7, 1.25, -0.6], look: [12.8, 1.05, -1.05], fov: 40 }); await g.wait(0.8);
        g.sound('claw'); g.fx('claw_marks', { pos: up(purse.pos, 0.15) }); purse.set({ state: 1 }); g.fx('coins', { pos: up(purse.pos, 0.15) }); g.sound('cash');
        await say(g, 'back.6');
        g.cam.shot({ pos: [13, 1.23, -1], look: [14.05, 1.23, -1], fov: 30, dur: 3, to: { pos: [13.5, 1.23, -1] } });
        await say(g, 'back.7'); g.sound('sting_drama'); await g.wait(0.8);
        await g.fadeOut(0.8); g.hook('dark', false);
      });
    } },
  ] });
