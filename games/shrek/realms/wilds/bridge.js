import lines from './lines/bridge.js';
import { G, P, approach, beat, bounce, bridge, chapter, chat, choose, coax, converse, during, film, gag, go, here, hop, open, persuade, rel, reveal, scene, steadyOn, steps, talk, track, unface, walkTalk } from '../swamp/kit/index.js';
import { ASH, planks, sideCam } from './common.js';

const PI = Math.PI;

export default chapter('bridge', lines, 'shrek donkey', [
  scene('climb', 'Brimstone', [1752, 1790], 'wilds-crater', async g => {
    const s = g.hero('shrek', 't0'), d = g.add('donkey', rel(g, s, 1.8, -0.5));
    open(g, 'dread');
    await film(g, async () => {
      s.walk('t1'); d.walk(rel(g, 't1', 1.8, -0.5));
      await reveal(g, P(g, 't0', 10, 5, 14), P(g, 't0', 5, 3, 10), P(g, 't1', 0, 6, 0), 3, { fov: 50 });
    });
    s.stop(); d.stop();
    g.secret('cinder', 'secret1', 'A lump of pure brimstone');
    gag(g, [7, 142], 'Read the sign', () => { s.play('scoff'); d.play('whimper'); }, { toast: '"Turn back. Dragon ahead." Someone has added "Seriously."' });
    const vent = P(g, [18, 138], 0, 1, 0);
    await g.reach(G(g, 't0', 2, -8), { text: 'Climb the smoking slope', r: 4 });
    g.fx('stink', { pos: vent, scale: 3 }); g.fx('smoke_puff', { pos: d.eye, scale: 1.5 }); g.sound('bubble'); d.play('recoil'); d.emote('disgust');
    const plug = (u, label) => ({ u, label, model: 'k_rock', size: [0.6, 0.5, 0.6], data: { color: '#b09840' }, anim: 'stomp_once', sound: 'snuff', fx: 'stink', fxScale: 2, gone: 'smash' });
    await walkTalk(g, ['t1', 't2', 't3'], ['fumes', 'climb'], { with: [d], text: 'Climb through the brimstone fumes', spread: 3,
      stops: [plug(0.3, 'Plug the fuming vent'), { ...ASH[0], u: 0.7 }], on: { 'fumes.2': () => d.emote('neutral') } });
    await walkTalk(g, ['t4', 't5'], null, { with: [d], text: 'Scramble up to the crater rim', walk: false });
  }),

  scene('lip', 'The Keep', [1790, 1852], 'wilds-crater', async g => {
    const s = g.hero('shrek', 't5'), d = g.add('donkey', rel(g, s, 1.8, -1));
    g.music('dread', { energy: 0.6 });
    d.follow(s, { gap: 1.5, side: 1.8 });
    await g.reach('t7', { text: 'Look over the rim', r: 3 });
    d.follow(null);
    await film(g, async () => {
      g.music('dragon_theme', { energy: 0.5 });
      s.walk('lip'); d.walk('lipSide');
      await reveal(g, [3, 2, 36], [14, 26, 40], [0, 0, -40], 4.5, { at2: [2, 14, -60], fov: 60 });
      await g.cam.shot({ from: [16, 50, -50], at: [8, 63, -82], fov: 40, dur: 2, to: { from: [14, 56, -58] } });
      await go(g, s, 'lip', { max: 1 }); await go(g, d, 'lipSide', { max: 1 });
      g.cam.shot({ from: [1, 1.4, 25.5], at: [1, 1.5, 30.5], fov: 40 });
      await g.say('reveal.1');
    });
    gag(g, 'bones', 'Inspect the bones', () => { s.play('shrug'); d.play('whimper'); }, { sound: 'wood_crack', toast: 'An earlier rescuer. He packed light.' });

    // Test the crossing while Donkey confesses.
    d.pose('shiver'); d.emote('worried'); d.turn(s);
    await steps(g, [
      { at: [1.8, 0, 25.5], label: 'Tug the hand rope', lines: 'fear.1', r: 2.5, anim: 'yank', sound: 'creak', fx: 'dust', do: () => { bridge(g, 'sway', 1.5); g.shake(0.15); } },
      { at: [-1.8, 0, 25.5], label: 'Thump the post', lines: 'fear.2', r: 2.5, anim: 'punch', sound: 'thud', fx: 'chips', do: () => bridge(g, 'sway', 1) },
      { at: [0, 0, 25], label: 'Stamp on the first plank', lines: 'fear.3', r: 2.5, anim: 'stomp_once', sound: 'wood_crack', fx: 'splinters', do: () => { bridge(g, 'sway', 2); d.play('startle'); } },
    ], { text: 'Check that the bridge will hold', todo: ASH, spots: [[4, 0, 29], [-4, 0, 30], [5, 0, 34]] });

    await approach(g, s, d, 2.8);
    await film(g, () => g.cam.frame(d, 'two', { with: s }));
    await persuade(g, 'How do you get Donkey onto the bridge?', [
      { text: 'Give him a shove', me: 'annoyed shove', them: 'fear cower', sound: 'boing', toast: 'He digs in all four hooves.' },
      { text: 'Promise to stay beside him', line: 'fear.4', then: 'fear.5', right: true, me: 'smile hands_out', them: 'worried nod' },
      { text: 'Tell him to look down', me: 'smirk point', them: 'fear faint', sound: 'sting_comic', toast: 'That made it worse.', do: () => g.after(1.2, () => d.halt()) },
    ], { with: d });
    d.halt();
    await chat(g, 'fear:6-7', { turn: true, on: { 'fear.7': () => { d.pose(null); d.emote('neutral'); } } });
    unface(s, d);
  }),

  scene('cross', 'One Step at a Time', [1852, 1873], 'wilds-crater', async g => {
    const B = planks(g), s = g.hero('shrek', [...B(0.08), PI]), d = g.add('donkey', [...B(0.03), PI]);
    g.music('peril', { energy: 0.4 });
    d.emote('worried');
    await during(g, 'cross', () => coax(g, d, B.path(0.06, 0.44), { text: 'Coax Donkey across the bridge', label: 'Encourage Donkey', meter: 'Across', every: 9,
      onStop: () => { bridge(g, 'sway', 1.5); g.fx('embers_burst', { pos: P(g, d, 0, -3, 0), scale: 2 }); },
      onGo: () => g.sound('creak', { rate: 1.3 }) }));
    await go(g, s, B(0.56, 0.3), { max: 3, direct: true });
    s.turn(d, true);
    await here(g, async () => {
      const tr = track(g, d, B.path(B.u(d.pos), 0.5));
      await steadyOn(g, { actor: d, dur: 5, text: 'Talk Donkey forward. Hold {use} to keep him calm.', label: 'Nerve', button: 'Calm him', good: 'worried', bad: 'fear',
        onUpdate: (st, g, dt) => { tr(st.p, dt); if (Math.floor(st.t * 1.2) !== st.k) { st.k = Math.floor(st.t * 1.2); bridge(g, 'sway', st.inside ? 0.4 : 1.4); g.sound('creak', { vol: 0.5 }); } } });
      tr(1); tr.end();
    }, { face: d, cam: () => sideCam(g, s, d, { d: 4.5, up: 4.5, z: 3 }) });
    await film(g, async () => {
      const plank = g.prop('plank'), p0 = [...plank.pos];
      g.cam.shot({ from: [1.5, p0[1] + 5, p0[2] + 3], at: p0, fov: 50 });
      g.sound('wood_crack'); g.fx('splinters', { pos: p0 }); bridge(g, 'sway', 2);
      plank.to({ pos: [p0[0] + 1, -26, p0[2]], rot: [4, 1, 3] }, 1.8, 'in').then(() => { plank.show(false); g.fx('fire_burst', { pos: [p0[0] + 1, -26, p0[2]], scale: 2 }); g.sound('sizzle'); });
      d.emote('fear'); d.look([0, -26, p0[2] - 3]);
      await g.wait(1.6);
      d.look(null); d.pose('shiver');
      await talk(g, 'plank');
    });
  }),

  scene('bounce', 'A Little Dance', [1873, 1925], 'wilds-crater', async g => {
    const B = planks(g), d = g.add('donkey', [...B(0.53), 0]), s = g.hero('shrek', [...B(0.6), 0]);
    g.prop('plank').show(false);
    g.music('peril', { energy: 0.5 });
    d.emote('fear'); d.pose('shiver');
    await chat(g, 'bounce.1', { after: async () => { await hop(g, s, B(0.47), { dur: 0.9, h: 1.6, clip: 'leap', land: 'wood_crack' }); bridge(g, 'sway', 2.5); s.turn(d, true); d.turn(s, true); } });
    await choose(g, 'Donkey won\'t budge.', [
      { text: 'Invite him to dance', line: 'bounce.2', me: 'sly spin', them: 'fear recoil', sound: 'creak' },
      { text: 'Test the bounce first', line: 'bounce.2', me: 'grin hop', them: 'shock startle', sound: 'boing', do: () => bridge(g, 'sway', 2) },
    ], { with: d });
    g.music('romp', { energy: 0.8 });
    await during(g, 'bounce:3-7', () => bounce(g, [...B.path(0.47, 1), [0, 0, -31]], d, { lead: 0.1, label: 'Bounce', text: 'Bounce Donkey across! Press {use} as the bridge dips',
      cam: () => sideCam(g, s, d, { d: 5, up: 5, z: 4 }),
      onBounce: (g, st) => { bridge(g, 'sway', 2.5); d.play('rear', { dur: 0.7 }); if (st.p > 0.5) g.fx('splinters', { pos: s.pos, scale: 0.6 }); } }));
    await film(g, async () => {
      d.emote('confused'); d.pose(null); g.cam.frame(d, 'medium'); d.play('look_around'); await beat(g, 1.2); d.emote('neutral');
    });
    g.music('dread', { energy: 0.3 });
    g.secret('favour', 'secret2', 'A singed knight\'s favour');
    gag(g, [-3.5, 0, -36], 'Poke the abandoned armour', () => { d.play('startle'); }, { anim: 'kick', sound: 'clang', fx: 'clang', toast: 'Empty. Mostly.' });
    await walkTalk(g, [[-3, 0, -33], [3, 0, -36], [0, 0, -38]], 'gate:1-2', { with: [d], text: 'Head for the castle gate', r: 2 });
    await converse(g, d, 'gate.3', { shots: ['close'] });
    await g.reach('gate', { text: 'Enter the keep', r: 2 });
  }),
]);
