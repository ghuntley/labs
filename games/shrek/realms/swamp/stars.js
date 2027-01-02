import lines from './lines/stars.js';
import { G, act, approach, beat, burst, carryProp, chapter, chat, choose, cut, dip, drop, during, film, fixed, freeSpot, go, hold, impact, lie, mash, meet, open, pal, prop, rel, scene, shoulder, sit, stand, talk, trace, walkTalk } from './kit/index.js';

const SHAPES = [
  [[-0.4, -0.3], [-0.3, 0.1], [-0.45, 0.35], [-0.15, 0.25], [0.1, 0.3], [0.3, 0.4], [0.2, 0.1], [0.3, -0.3]],
  [[-0.5, 0], [-0.25, 0.3], [0.05, 0.35], [0.3, 0.15], [0.25, -0.2], [-0.1, -0.3], [-0.5, 0]],
  [[-0.3, -0.3], [-0.2, 0.1], [-0.25, 0.5], [-0.05, 0.2], [0.1, 0.5], [0.1, 0.1], [0.4, -0.1], [0.4, -0.35]],
];
// Trace a constellation in the sky above the camp.
async function stargaze(g, k, text) {
  const c = [2.6, 7.5, -2], pts = SHAPES[k].map(([x, y]) => [x * 90, y * 60, 0]);
  const con = prop(g, 'con' + k, 'k_stars', [2.6, 70, -90], [1, 1, 1], { data: { pts, s: 7 } });
  g.cam.shot({ from: c, at: [2.6, 70, -90], fov: 50, blend: 0.8, blur: 0 });
  await trace(g, { text, world: pts.map(p => [2.6 + p[0], 70 + p[1], -90]), color: '#a8c8ff', sound: 'twinkle', onPoint: (g, i) => con.set({ state: i + 1 }) });
  con.set({ state: pts.length }); await beat(g, 0.8);
}
function campers(g, hero = 'shrek') {
  const s = g[hero === 'shrek' ? 'hero' : 'add']('shrek', 'lieA', { control: 'none' }), d = g[hero === 'donkey' ? 'hero' : 'add']('donkey', 'lieB', { control: 'none' });
  lie(s, 'lieA', 0, 'stargaze'); lie(d, 'lieB', 0, 'lie'); g.control = 'none';
  g.cam.shot({ from: [2.6, 13, 2], at: [2.6, 6, -3], fov: 45 });
  return { s, d };
}
const door = (g, on = true) => prop(g, 'barkdoor', 'sw_barkdoor', [-7.6, 6, -1.75, 1.4], [2.6, 3.2, 0.4], { visible: on, scale: 1.25 });

export default chapter('stars', lines, 'shrek donkey fiona farquaad:nightshirt mirror', [
  scene('road', 'Carried Away', [2642, 2700], 'swamp-cliff', async g => {
    const s = g.hero('shrek', 't0'), f = shoulder(s, g.add('fiona', 't0')), d = pal(g, 'donkey');
    open(g, 'travel');
    await walkTalk(g, ['t1', 't2'], 'advice', { with: [d], text: 'Carry the princess toward DuLoc', todo: [
      { label: 'Kick the branch aside', model: 'c_driftwood', anim: 'kick', sound: 'thud', fx: 'leaves', gone: 'fly' },
      { label: 'Stomp through the mushrooms', model: 'k_mushrooms', anim: 'stomp_once', sound: 'mud_squelch', fx: 'puff' },
    ] });
    await film(g, async () => { g.cam.frame(s, 'medium', { angle: 0.8 }); drop(g, s, f, freeSpot(g, s, 1.8, -1)); impact(g, f, { sound: 'body_fall' }); await talk(g, 'groom.1', { turn: true }); });
    await walkTalk(g, ['t3'], 'groom:2-3', { with: [f, d], text: 'Keep walking', lead: false });
    await choose(g, 'What is Lord Farquaad like?', [
      { text: 'Hold a hand at knee height', line: 'groom.4', me: 'smirk present', them: 'confused', sound: 'sting_comic' },
      { text: 'Choose your words carefully', line: 'groom.4', me: 'sly scratch', them: 'brow', sound: 'cricket' },
    ], { with: f });
    await walkTalk(g, ['t4'], 'groom:5-', { with: [f, d], text: 'Keep walking', on: { 'groom.5+': () => s.play('laugh') }, todo: 'ogre' });
  }),

  scene('dusk', 'Make Camp Now', [2700, 2765], 'swamp-cliff', async g => {
    const s = g.hero('shrek', 't3'), f = meet(g, s, g.add('fiona', 't3'), 2.6), d = g.add('donkey', rel(g, s, 2, 1));
    g.music('suspense', { energy: 0.3 }); g.light('sunset', {}, 40);
    g.secret('acorn', 'secret1', 'A suspiciously bandit-shaped acorn');
    await walkTalk(g, ['t4', 't5'], 'dusk:1-5', { with: [f, d], text: 'Press on before dark', todo: 'ogre' });
    await approach(g, s, f, 2.4);
    await chat(g, 'dusk.6', { turn: true, on: { 'dusk.6': () => { g.shake(0.5); g.sound('sting_shock'); d.play('startle'); } } });
    f.follow(s, { gap: 2 }); d.follow(s, { gap: 2.5, side: 1.5 });
    await g.games.search({ text: 'Look for shelter', spots: {
      edge: { at: [8, -10], label: 'Check the cliff edge', do: () => g.toast('A lovely view. Far too exposed.') },
      tree: { at: [9, 5], label: 'Check the old tree', do: () => g.toast('No room under there.') },
      cave: { at: 'cave', label: 'Check the cave', right: true },
    } });
    f.follow(null); d.follow(null); f.run(rel(g, 'cave', 1.5, -1.5)); d.run(rel(g, 'cave', -1.5, -2.5));
    const bd = door(g, false);
    await during(g, 'cave:1-4', async () => {
      await g.reach([9, 5], { text: 'Find something to make a door from', r: 3 });
      await act(g, [9, 5], 'Tear off a slab of bark', () => g.games.tug({ text: 'Rip the bark loose! Tap {use}', button: 'Rip', sound: 'wood_crack', onUpdate: st => { if (Math.floor(st.t * 3) !== st.k) { st.k = Math.floor(st.t * 3); g.fx('chips', { pos: [10, 7.5, 4.3] }); } } }), { pose: 'pull', face: [11, 4] });
    });
    g.sound('wood_break'); s.pose('carry');
    bd.set({ visible: true, scale: 0.8 }); const off = carryProp(g, bd, s, [0, 0.4, 0.9]);
    await g.use('cave', 'Hand over the door', { text: 'Bring the bark to Fiona', r: 3 });
    off(); s.pose(null); bd.set({ pos: [-7.6, 6, -1.75], yaw: 1.4, scale: 1.25, visible: false });
    await film(g, async () => {
      await dip(g, () => { s.place(rel(g, 'cave', -1, -2.5)); d.place(rel(g, 'cave', 1.2, -2)); f.place(rel(g, 'cave', 0.5, 0)); }, 0.2);
      await talk(g, 'cave.5'); await go(g, f, 'caveIn', { max: 2 }); bd.show(true); g.sound('door_slam'); f.show(false);
      await talk(g, 'cave:6-', { on: { 'cave.7': () => { g.cam.shot({ from: [-3.5, 7.8, 0.5], at: [-7.6, 7.5, -1.7], fov: 42 }); g.shake(0.3); } } });
    });
    const rock = prop(g, 'rock', 'sw_boulder', G(g, 'boulder', -0.8, -0.8), [1.2, 1, 1.2]);
    await act(g, 'boulder', 'Pick up a boulder', () => hold(g, 'Heave the boulder', { hold: 1.2, during: v => { rock.pos[1] = 6 + v * 1.6; } }), { text: 'Make sure she stays put', pose: 'pull', face: rock });
    const off2 = carryProp(g, rock, s, [0, 2.3, 0.2]); s.pose('hold_up');
    await chat(g, 'boulder', { turn: true });
    off2(); s.pose(null); rock.to({ pos: G(g, s, 1, -1) }, 0.4, 'in').then(() => impact(g, rock, { sound: 'thud' }));
  }),

  scene('stars', 'Stories in the Stars', [2765, 2812], 'swamp-cliff/night', async g => {
    const s = g.hero('shrek', 'top'), d = pal(g, 'donkey'); door(g);
    g.music('stars');
    g.secret('ember', 'secret2', 'A star-shaped pebble');
    await g.games.collect({ items: ['wood1', 'wood2', 'wood3'], model: 'sw_firewood', size: [0.7, 0.4, 0.4], text: 'Gather firewood', label: 'Firewood' });
    await act(g, G(g, 'fire', 0, 1.8), 'Feed the fire', () => g.games.charge({ text: 'Blow on the embers', label: 'Breath', button: 'Blow', onRound: () => { g.sound('ignite'); g.fx('embers_burst', { at: 'fire', scale: 2 }); } }), { text: 'Build up the campfire', face: 'fire' });
    d.follow(null);
    await dip(g, () => { lie(s, 'lieA', 0, 'stargaze'); lie(d, 'lieB', 0, 'lie'); g.control = 'none'; });
    g.control = 'none';
    await during(g, 'stars:1-2', () => stargaze(g, 0, 'Trace Grubnose the Far-Spitter'));
    await chat(g, 'stars.3');
    await during(g, 'stars:4-6', () => stargaze(g, 1, 'Trace Gutbucket the Gassy'));
    await chat(g, 'stars.7');
  }),

  scene('wall', 'Everybody', [2812, 2872], 'swamp-cliff/night', async g => {
    const { s, d } = campers(g, 'donkey'); door(g);
    g.music('stars', { energy: 0.3 });
    await chat(g, 'ours');
    const asks = [['Ask about the wall', 'push:1-2'], ['Ask what he is hiding', 'push:3-4'], ['Bring up onions', 'push:5-6']];
    for (let i = 0; i < 3; i++) {
      const k = await choose(g, 'Get Shrek to open up', asks.map(([t, l], j) => [t, null, () => chat(g, l), j]));
      asks.splice(k, 1);
    }
    await chat(g, 'push:7-12');
    await mash(g, 'Demand an answer!', { count: 8, during: () => { if (!d.act) d.play('bray', { dur: 0.8 }); } });
    await chat(g, 'push:13-', { on: { 'push.14': () => { stand(s); g.shake(0.6); g.music('none'); g.fx('embers_burst', { at: 'fire', scale: 2 }); } } });
  }),

  scene('truth', 'Before They Know Me', [2872, 2982], 'swamp-cliff/night', async g => {
    const { s, d } = campers(g, 'donkey'); const bd = door(g);
    const f = g.add('fiona:ogre', [-7.0, 6, -1.6, 1.4], { mode: 'fixed', fx: { shadow: 0.8 } }); f.show(false);
    g.music('longing');
    await chat(g, 'truth:1-4', { on: { 'truth.3': () => { bd.set({ pos: [-7.4, 6, -3.2] }); f.show(true); g.cam.shot({ from: [-1, 8, -1], at: [-7, 7.6, -1.6], fov: 40 }); } } });
    await choose(g, 'How do you comfort Shrek?', [
      { text: 'Nudge him gently', line: 'truth.5', me: 'smile nuzzle', them: 'surprise', flag: ['comfort', 'nudge'] },
      { text: 'Look him in the eye', line: 'truth.5', me: 'determined nod', them: 'sad', flag: ['comfort', 'look'] },
    ], { with: s });
    await chat(g, 'truth.6', { before: () => { f.show(false); } });
    await chat(g, 'moon.1'); await g.use(null, 'Look for a donkey in the stars');
    await stargaze(g, 2, 'Find Blabbermouth the Bothersome'); await chat(g, 'moon.2');
    await film(g, async () => {
      stand(s, 'sitA'); stand(d, 'sitB'); sit(s, 'sitA', 0, 'sit_ground'); sit(d, 'sitB', 0, 'sit');
      g.cam.shot({ from: [4, 8, -5], at: [4, 10, -30], fov: 50 });
      await talk(g, 'moon:3-', { cam: false });
      await g.cam.shot({ from: [4, 8, -5], at: [4, 10, -30], to: { from: [4, 12, 6] }, fov: 50, dur: 3 });
    });
    await cut(g, 'duloc-palace');
    const q = lie(g.hero('farquaad:nightshirt', 'bed', { control: 'none' }), 'bed', 0.95, 'lie');
    const m = fixed(g, 'mirror', 'mirror'); g.music('romance_comic', { energy: 0.3 });
    g.cam.shot({ from: [4.5, 2.6, -3], at: [0, 1.6, -8], fov: 45 });
    await g.use(null, 'Admire your future queen');
    await chat(g, 'farquaad', { on: { 'farquaad.1+': () => { m.data.picture = 'fiona'; burst(g, 'magic_burst', m, 'magic_chime', { up: 1.4 }); } } });
  }),
], { sets: ['duloc-palace'] });
