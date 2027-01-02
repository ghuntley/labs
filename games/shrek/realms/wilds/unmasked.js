import lines from './lines/unmasked.js';
import { G, act, beat, camGroup, chapter, chat, choose, during, film, fling, gag, go, here, hop, hush, open, pursue, rel, scene, scrub, shoulder, sit, stand, steadyOn, talk, walkTalk } from '../swamp/kit/index.js';
import { convoy } from './common.js';

const trio = (g, hero, look = 'shrek:helmet') => {
  const A = {};
  for (const [id, who] of [['shrek', look], ['fiona', 'fiona'], ['donkey', 'donkey']]) A[id] = id === hero ? g.hero(who, id) : g.add(who, id);
  A.donkey.turn(A.fiona, true);
  return A;
};
const DUST = [
  { label: 'Shake out the gravel', model: 'k_dust', data: { color: '#b0a898' }, anim: 'shake_off', sound: 'cloth', fx: 'dust' },
  { label: 'Kick a pebble away', model: 'k_rock', size: [0.5, 0.4, 0.5], data: { color: '#a09890' }, anim: 'kick', sound: 'thud', fx: 'dust', gone: 'fly' },
];

export default chapter('unmasked', lines, 'shrek:helmet shrek fiona donkey', [
  scene('tumble', 'Down the Slope', [2450, 2462], 'wilds-slope', async g => {
    const s = g.hero('shrek:helmet', 'top'), f = g.add('fiona', rel(g, 'top', 1.5, -2)), d = g.add('donkey', rel(g, 'top', -1.5, -3));
    open(g, 'romp');
    const way = ['top', ...g.set.layout.chute.slice(1), 'land'];
    const stop = convoy(g, [...way, 'r1'], [f, d], { ahead: true, gap: 3.5 });
    f.pose('slide'); d.pose('slide');
    await g.games.course({ path: way, mode: 'slide', speed: 12, width: 3.5, every: 11, obstacle: 'k_rock', pickup: 'k_orb', text: 'Slide down the scree! Steer with {move}', label: 'Down', cam: { back: 7, up: 3.5 } });
    stop(); f.pose(null); d.pose(null);
    await film(g, async () => {
      g.cam.shot({ from: [7, 2, 4], at: [0, 1, -4], fov: 48 });
      await Promise.all([fling(g, s, 'shrek', { dur: 0.9, h: 1, clip: 'tumble' }), fling(g, d, 'donkey', { dur: 1, h: 1.2, clip: 'tumble' }), hop(g, f, 'fiona', { dur: 0.9 })]);
      f.turn(s, true); f.play('brush_off');
      await talk(g, 'praise.1', { on: { 'praise.1': () => g.after(2.5, () => { s.play('get_up'); d.play('get_up'); }) } });
      s.halt(); d.halt();
    });
  }),

  scene('praise', 'Noble Steed', [2462, 2482], 'wilds-slope', async g => {
    const { shrek: s, fiona: f, donkey: d } = trio(g, 'fiona');
    g.music('fairytale', { energy: 0.4 });
    g.secret('tiara', 'secret', 'A bent tiara from some other princess');
    await here(g, () => during(g, 'praise.2', () => scrub(g, { strokes: 8, text: 'Brush the ash off your gown with {move}', label: 'Dust off', button: 'Brush', sound: 'cloth', body: false, world: true,
      onStroke: (g, n) => { g.fx('dust', { pos: f.chest, scale: 0.5 }); if (n % 3 === 1) f.play('brush_off', { dur: 0.6 }); } })), { face: s, with: s });
    await chat(g, 'praise.3', { turn: true });
    await act(g, d, 'Pet the noble steed', () => during(g, 'praise:4-5', () => scrub(g, { strokes: 10, text: 'Stroke the noble steed with {move}', label: 'Pets', button: 'Pet', sound: 'cloth', body: false, world: true, reach: d.eye,
      onStroke: (g, n) => { d.emote('grin'); if (n % 4 === 0) { d.play('nuzzle', { dur: 0.8 }); g.fx('sparkle', { pos: d.eye, scale: 0.5 }); } } })), { text: 'Thank the noble steed', with: d, r: 2.5 });
    d.emote('neutral');
  }),

  scene('helmet', 'Lift Your Helmet', [2482, 2522], 'wilds-slope', async g => {
    const { shrek: s, fiona: f, donkey: d } = trio(g, 'shrek');
    g.music('romance_comic', { energy: 0.4 });
    await chat(g, 'ask', { turn: true });
    await choose(g, 'Why keep the helmet on?', [
      { text: 'Blame your hair', line: 'excuse.1', me: 'sheepish fix_hair', them: 'confused', flag: ['excuse', 'hair'] },
      { text: 'Claim it\'s rusted on', line: 'excuse.2', me: 'sly yank', them: 'brow', sound: 'clang', flag: ['excuse', 'rust'] },
      { text: 'Play mysterious', line: 'excuse.3', me: 'smug dismiss', them: 'dreamy', sound: 'twinkle', flag: ['excuse', 'mystery'] },
    ], { with: f });
    await here(g, () => during(g, 'kiss:1-2', () => g.games.tug({ text: 'Keep the helmet on! Tap {use} to hold it down', label: 'Helmet', button: 'Hold on', sound: 'clang', start: 0.5, pull: 0.1,
      onUpdate: st => { if (!f.act && Math.floor(st.t / 2) !== st.k) { st.k = Math.floor(st.t / 2); f.play('grab', { dur: 0.8 }); s.play('recoil', { dur: 0.6 }); } } })), { with: f });
    await chat(g, 'kiss:3-5', { turn: true });
    // Back off while she recites the fairy tale.
    await pursue(g, f, [[-4, 5], [3, 8], [6, 2], [-3, -3]], 'kiss.6', { text: 'Hear out Fiona\'s fairy tale', speed: 1.8, r: 4, rest: 2.5 });
  }),

  scene('reveal', 'Take It Off', [2522, 2587], 'wilds-slope', async g => {
    const { shrek: s, fiona: f, donkey: d } = trio(g, 'shrek');
    g.music('mischief', { energy: 0.4 });
    await here(g, async () => {
      d.pose('laugh_loop'); d.emote('laugh'); f.emote('confused');
      await during(g, 'laugh:1-2', () => hush(g, { dur: 6, text: 'Try not to laugh! Hold {use} to keep it in', label: 'Giggles', button: 'Hold it in', body: 'shiver', world: true, spikeSound: 'squeak', burstSound: 'sting_comic',
        onSpike: () => { s.play('laugh', { dur: 0.6 }); f.turn(s); }, onBurst: () => { s.play('laugh'); d.play('laugh'); } }));
      d.pose(null); d.emote('neutral');
    }, { with: f, cam: () => camGroup(g, [s, f, d], { yaw: 0.6 }) });
    await chat(g, ['laugh:3-4', 'demand:1-3'], { turn: true });
    await choose(g, 'She isn\'t going to let this go.', [
      { text: 'Give in with a bow', line: 'demand.4', me: 'annoyed sigh', them: 'smug nod' },
      { text: 'Throw up your hands', line: 'demand.4', me: 'annoyed hands_out', them: 'determined', sound: 'clang' },
    ], { with: f });
    await here(g, () => g.games.tug({ text: 'Wrestle the helmet off. Tap {use}', label: 'Helmet', button: 'Twist', sound: 'creak', pull: 0.08, onUpdate: st => { if (!s.act) s.play('yank', { dur: 0.7 }); } }), { face: f, cam: () => g.cam.frame(s, 'medium', { with: f }) });
    await film(g, async () => {
      g.music('none');
      g.cam.frame(s, 'close', { with: f });
      s.play('helmet_off'); await beat(g, 0.8); s.wear('vest'); s.hold('helmet'); g.sound('clang', { vol: 0.5 });
      await beat(g, 1.2);
      g.music('suspense', { energy: 0.3 }); g.sound('sting_shock');
      await talk(g, 'ogre', { turn: true });
      s.hold(null);
    });
  }),

  scene('explain', 'The Wrong Rescuer', [2587, 2622], 'wilds-slope', async g => {
    const { shrek: s, fiona: f, donkey: d } = trio(g, 'shrek', 'shrek');
    g.music('mischief', { energy: 0.3 });
    gag(g, [7, 11], 'Poke the old armour', () => d.play('buck'), { anim: 'kick', sound: 'clang', fx: 'clang', toast: 'Another knight who didn\'t make it home.' });
    d.follow(s, { gap: 2.5, side: 2 });
    await pursue(g, f, [[-5, 4], [-2, 10], [4, 12], [-3, 12]], 'explain:1-4', { text: 'Follow Fiona and explain the deal', speed: 2.2, r: 4.5, rest: 2 });
    d.follow(null);
    await chat(g, 'explain.5', { shots: ['close'] });
    f.walk('sulk', { speed: 2.5 });
    await during(g, 'carry.1', () => g.reach(G(g, 'sulk', 2.5, -1), { text: 'Go after the princess', r: 3 }));
    await go(g, f, 'sulk', { max: 3 });
    await here(g, () => during(g, 'carry.2', () => steadyOn(g, { dur: 6, text: 'Keep your patience. Hold {use} to stay calm', label: 'Patience', button: 'Breathe', good: 'bored', bad: 'angry',
      onUpdate: st => { if (!st.inside && !s.act && Math.random() < 0.02) s.play('sigh'); } }), { on: { 'carry.2': () => { f.turn(s); g.after(3, () => sit(f, null, 0, 'sit_ground')); } } }), { with: f });
    if (f.stance !== 'sit_ground') sit(f, null, 0, 'sit_ground');
    f.emote('annoyed');
  }),

  scene('carry', 'Deliveries', [2622, 2642], 'wilds-slope', async g => {
    const f = sit(g.add('fiona', 'sulk'), 'sulk', 0, 'sit_ground'), s = g.hero('shrek', G(g, 'sulk', 2.4, -1)), d = g.add('donkey', G(g, 'sulk', 4.5, -3));
    s.turn(f, true); f.turn(s, true); d.turn(s, true);
    g.music('mischief');
    await chat(g, 'carry.3');
    await g.use(f, 'Hoist the princess', { text: 'Pick up the princess', r: 3 });
    stand(f); s.play('lift'); await beat(g, 0.4); shoulder(s, f); f.emote('angry'); g.sound('whoosh');
    g.music('romp');
    await during(g, 'carry:4-7', () => walkTalk(g, ['r1', 'r2', 'r3'], null, { with: [d], text: 'Carry the princess off toward DuLoc', side: 2.2,
      stops: [{ u: 0.5, label: 'Hitch her up', anim: 'hop', sound: 'cloth', fx: 'dust', do: () => f.play('struggle', { dur: 1 }) }] }), { todo: DUST.map(j => ({ ...j, anim: 'stomp_once' })), on: { 'carry.7': () => f.play('struggle', { dur: 2 }) } });
    await g.fadeOut(0.6);
  }),
]);
