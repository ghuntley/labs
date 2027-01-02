import lines from './lines/courtship.js';
import { P, act, approach, around, back, balanceOn, beat, camWork, carryProp, chapter, chat, choose, crank, dip, during, face, film, fixed, follow3, gag, go, hands, here, impact, offset, open, press, prop, quip, rel, reveal, roundUp, scene, swat, talk, unface, walkTalk, warp } from '../swamp/kit/index.js';

const FALLEN = [-Math.PI / 2 + 0.02, 0, 0];
function felled(g) { g.prop('fir').set({ rot: FALLEN, pos: [0, 0.3, 31] }); g.world.toggle('log', true); g.world.toggle('gap', false); }
// A balloon bobbing on a string beside its owner.
function balloon(g, id, model, a, side = 0.7) {
  const b = prop(g, id, model, a.at(side, a.h * 0.95, 0.5), [0.6, 0.6, 0.6], { scale: 0.9 });
  let t = side * 3;
  b.stop = g.every(dt => { t += dt; b.pos = follow3(b.pos, a.at(side * 1.3, a.h * 1.05 + Math.sin(t * 2) * 0.06, 0.1), 5, dt); b.rot[1] = a.yaw + Math.sin(t) * 0.3; });
  return b;
}
// Blow up a critter held in front of the hero.
async function puff(g, kind, o = {}) {
  const p = g.player, c = offset(p.eye, p.yaw, 0, -p.h * 0.3, p.h * 0.3 + 0.35);
  const a = fixed(g, 'critter:' + kind, [...c, p.yaw + Math.PI / 2], { size: 1.4, id: 'puff' });
  p.reach = { handL: offset(c, p.yaw, -0.15, 0, 0), handR: offset(c, p.yaw, 0.15, 0, 0) };
  camWork(g, p, { on: c, ang: 1.2, zoom: 1.0, blend: 0 });
  let base = 0;
  await g.games.charge({ rounds: 3, fit: false, text: o.text, label: 'Air', button: 'Blow', sound: 'squeak',
    onUpdate: st => { a.fx('inflate', Math.max(0.01, (base + st.v) * 0.6)); a.size = 1.4 + (base + st.v) * 0.25; },
    onRound: (g, i) => { base = i + 1; p.play('blow', { dur: 0.6 }); g.sound(kind === 'toad' ? 'croak' : 'squeak', { rate: 1 + i * 0.2 }); } });
  p.reach = {}; a.remove();
}
const critters = (g, kind, c, n = 3) => around(g, c, 4, n, 0.5).map((q, i) => g.add('critter:' + kind, q, { id: kind + i, size: 2.5, solid: false }));
const GIFTS = [
  { label: 'Pick a daisy for Fiona', model: 'k_flowers', anim: 'pluck', sound: 'pop', fx: 'petals' },
  { label: 'Snatch a passing bug', model: 'k_bugs', up: 1.6, anim: 'grab', sound: 'chomp', fx: 'puff' },
];

export default chapter('courtship', lines, 'shrek fiona donkey critter:toad critter:snake critter:butterfly', [
  scene('tree', 'Allow Me', [3355, 3386], 'wilds-meadow', async g => {
    const s = g.hero('shrek', 't1'), f = g.add('fiona', rel(g, s, 1.8, 0)), d = g.add('donkey', rel(g, s, -1.8, -2));
    open(g, 'courtship');
    await film(g, () => reveal(g, [30, 18, 70], [18, 10, 62], [0, 2, 30], 3, { fov: 50 }));
    await walkTalk(g, [[0, 36]], 'tree:1-2', { with: [f, d], text: 'Stroll down to the stream', stops: [{ ...GIFTS[0], u: 0.5 }] });
    f.walk('bank'); d.walk([-3, 0, 35]);
    const fir = g.prop('fir');
    await act(g, 'push', 'Push over the tree', () => g.games.tug({ text: 'Push the tree over! Tap {use}', label: 'Heave', button: 'Push', sound: 'creak', start: 0.2,
      onUpdate: st => { fir.rot[0] = -st.p * 0.25 + Math.sin(st.t * 20) * 0.01; } }), { text: 'Make a bridge for Fiona', stand: 'push', cam: { from: [8, 3, 38], at: [0, 4, 30], fov: 50 }, pose: 'push' });
    await film(g, async () => {
      g.cam.shot({ from: [16, 5, 26], at: [0, 3, 25], fov: 55 });
      g.sound('wood_crack');
      await fir.to({ rot: FALLEN, pos: [0, 0.3, 31] }, 1.4, 'in');
      felled(g); impact(g, [0, 0, 18], { sound: 'crash_body', fx: 'leaves', scale: 4, shake: 0.6 }); g.fx('splash', { pos: [0, -0.8, 25], scale: 3 }); g.sound('splash_big');
      await beat(g, 0.6);
      await talk(g, 'tree.3', { turn: true });
    });
    await balanceOn(g, ['logA', 'logB'], { dur: 6, text: 'Cross the log. Keep steady with {move}', label: 'Balance', goalLabel: 'Across', pose: 'balance' });
    await go(g, s, [1.5, 0, 16], { max: 2 });
    await film(g, async () => {
      warp(g, f, [-1, 0, 16.5]); g.cam.shot({ from: [12, 4, 24], at: [0, 1.5, 24], fov: 50 });
      warp(g, d, [0, 0.7, 28]); await go(g, d, [0, 0.7, 23], { max: 3, direct: true });
      d.turn(s); await g.say('tree.4');
    });
    await here(g, async () => {
      await press(g, 'Give the log a little bounce', { action: 'jump' });
      s.play('stomp_once'); g.sound('boing'); g.sound('wood_crack');
      fir.to({ rot: [FALLEN[0] + 0.25, 0, 0] }, 0.2, 'out').then(() => fir.to({ rot: FALLEN }, 0.8, 'out'));
      g.say('tree.5'); d.play('launched', { dur: 2 });
      g.cam.shot({ from: [-7, 3, 26], at: d, fov: 50, track: d });
      await g.arc(d, [-3, 0, 6], 2.2, { height: 9, spin: 2, walk: true });
      impact(g, d, { sound: 'crash_body', fx: 'leaves', scale: 2, shake: 0.3 }); d.play('knockdown', { hold: true }); g.fx('stars', { pos: d.eye });
      f.play('laugh'); s.play('laugh'); await beat(g, 1.2);
    }, { face: d, cam: { from: [8, 3, 14], at: [0, 1.5, 20], fov: 50 } });
  }),

  scene('web', 'Freshly Spun', [3386, 3406], 'wilds-meadow', async g => {
    felled(g);
    const s = g.hero('shrek', [0, 0, 8, Math.PI]), f = g.add('fiona', [2, 0, 8, Math.PI]), d = g.add('donkey', [-2, 0, 10, Math.PI]);
    g.music('courtship');
    g.secret('stone', 'secret', 'A heart-shaped river stone');
    await walkTalk(g, ['t4', [0, -8]], null, { with: [f, d], text: 'Wander through the flower field', stops: [{ ...GIFTS[1], u: 0.5 }] });
    const swarm = prop(g, 'swarm', 'k_bugs', s.at(0, 2, 0.8), [1, 1, 1], { data: { n: 14, r: 0.7 } });
    g.emit('gnats', { actor: s, up: 2 }); g.sound('buzz');
    await here(g, () => during(g, 'bugs.1', () => swat(g, { targets: [0, 1, 2, 3].map(i => ({ at: s.at((i - 1.5) * 0.5, 1.8 + (i % 2) * 0.4, 1), move: (t, b, k) => [b[0] + Math.sin(t * 2 + k * 2) * 0.4, b[1] + Math.cos(t * 2.6 + k) * 0.3, b[2]] })),
      need: 4, text: 'Swat the midges with {hit}!', button: 'Swat', anim: 'swat', hitSound: 'slap', fx: 'puff', cool: 0.4 })), { cam: () => g.cam.shot({ from: s.at(1.6, 2.6, -3), at: s.at(0, 2, 1), fov: 50 }) });
    await approach(g, s, f, 2.6);
    await chat(g, 'bugs.2', { turn: true });
    g.removeProp(swarm); g.clearEmitters();
    // Fiona takes over.
    await dip(g, () => { g.become(f); f.place([0, 0, -34, Math.PI]); s.place([3, 0, -36, Math.PI]); d.place([5, 0, -33, Math.PI]); g.cam.follow({ snap: true }); });
    await g.use('web', 'Take the spider web', { text: 'Find a spider web', r: 2.5, anim: 'pluck' });
    g.prop('web').show(false);
    const net = prop(g, 'net', 'wd_webcandy', f.at(0.3, 1.0, 0.6), [0.4, 0.6, 0.4], { scale: 0.6 });
    const off = carryProp(g, net, f, [0.3, 1.0, 0.6]);
    const clouds = [[-4, -38], [0, -44], [-5, -48], [2, -38], [-1, -50]].map(([x, z], i) => prop(g, 'cloud' + i, 'k_bugs', [x, 1.3, z], [1, 1, 1], { data: { n: 12, r: 0.6 } }));
    let n = 0; g.counter('Bugs', 0, clouds.length);
    await g.tasks(Object.fromEntries(clouds.map((c, i) => ['c' + i, { at: [c.pos[0], 0, c.pos[2]], label: 'Sweep up the bugs', anim: 'swing_prop', r: 2, do: () => { g.removeProp(c); net.scale += 0.08; g.sound('whoosh'); g.fx('puff', { pos: c.pos }); g.counter('Bugs', ++n, clouds.length); } }])), { text: 'Catch bugs in the web', count: false });
    g.counter(null);
    await here(g, () => crank(g, { turns: 3, text: 'Spin it into candy floss! Circle with {move}', label: 'Spin', button: 'Spin', sound: 'whoosh', world: true, onUpdate: st => { net.rot[1] = st.shown; net.scale = 1 + st.p * 0.2; } }), { on: P(g, net, 0, 0.4, 0) });
    off(); g.removeProp(net); f.hold('web_candy');
    await g.use(s, 'Offer it to Shrek', { text: 'Offer Shrek a treat', r: 3 });
    await approach(g, s, f, 2.4);
    await chat(g, 'web', { turn: true, on: { 'web.1+': () => { f.hold(null); s.hold('web_candy'); }, 'web.2': () => { s.play('eat'); g.sound('chomp'); }, 'web.3': () => { f.play('eat'); g.sound('chomp'); } } });
  }),

  scene('toad', 'Slightly Warty', [3406, 3416], 'wilds-meadow', async g => {
    felled(g); g.prop('web').show(false);
    const s = g.hero('shrek', 'grove'), f = g.add('fiona', rel(g, s, 2.2, 0)), d = g.add('donkey', rel(g, s, -3, -3));
    g.music('courtship');
    gag(g, [10, -56], 'Do a cartwheel', () => { s.play('roll'); f.play('laugh'); }, { sound: 'thud', fx: 'leaves', toast: 'More of a barrel roll.' });
    await roundUp(g, critters(g, 'toad', [4, 0, -60]), { need: 1, text: 'Catch a toad for Fiona', label: 'Toad', around: [4, 0, -58], range: 9, sound: 'croak', anim: 'pick_up', speed: 2.6 });
    await here(g, () => puff(g, 'toad', { text: 'Blow up the toad! Hold {use} and release' }), { cam: false });
    back(g);
    const b = balloon(g, 'toadball', 'wd_toad', s);
    await g.use(f, 'Give Fiona the balloon', { text: 'Give Fiona her balloon', r: 3 });
    await approach(g, s, f, 2.4);
    await chat(g, 'toad', { turn: true, shots: ['full', 'two'], on: { 'toad.1+': () => { b.stop(); g.removeProp(b); balloon(g, 'toadball', 'wd_toad', f); }, 'toad.2': () => g.sound('croak') } });
  }),

  scene('snake', 'A Noble Steed', [3416, 3440], 'wilds-meadow', async g => {
    felled(g); g.prop('web').show(false);
    const f = g.hero('fiona', 'grove'), s = g.add('shrek', rel(g, f, 2.4, 0)), d = g.add('donkey', rel(g, f, -3, -3));
    const tb = balloon(g, 'toadball', 'wd_toad', f, -0.6);
    const snakes = critters(g, 'snake', [2, 0, -62]);
    face(s, f); g.music('courtship', { energy: 0.8 });
    await chat(g, 'snake.1', { turn: true });
    await roundUp(g, snakes, { need: 1, text: 'Catch a snake to top that', label: 'Snake', around: [2, 0, -62], range: 9, sound: 'squeak', anim: 'pick_up', speed: 2.8 });
    await here(g, async () => {
      await puff(g, 'snake', { text: 'Blow up the snake! Hold {use} and release' });
      const c = hands(f, 0.3, 0.7), m = prop(g, 'twist', 'k_balloon', offset(c, f.yaw, 0.3, 0, 0), [0.45, 0.45, 0.45], { state: 1, yaw: f.yaw + 1.57, data: { kind: 'snake', color: '#a08850' } });
      await crank(g, { turns: 3, text: 'Twist it into shape! Circle with {move}', label: 'Twist', button: 'Twist', sound: 'squeak', world: true, onUpdate: st => { m.data.twist = st.p; } });
      g.removeProp(m);
    }, { cam: false });
    back(g);
    const sb = balloon(g, 'snakeball', 'wd_snake', f, 0.7);
    await g.use(s, 'Show off your masterpiece', { text: 'Show Shrek your balloon animal', r: 3 });
    await approach(g, s, f, 2.4);
    await chat(g, 'snake:2-3', { turn: true, shots: ['two', 'full'] });
    await choose(g, 'What now?', [
      { text: 'Let the balloons go', me: 'grin laugh', them: 'laugh', sound: 'whoosh' },
      { text: 'Boop his nose and run', me: 'wink tag', them: 'surprise startle', sound: 'boing' },
    ], { with: s });
    for (const b of [tb, sb]) { b.stop(); b.to({ pos: P(g, b, 3, 25, -6) }, 8, 'in'); }
    // A chase through the meadow.
    g.become(s); unface(s, f);
    const route = [[-6, -66], [6, -74], [-4, -82], [2, -90]];
    quip(g, 'chase.1');
    f.turn(null); f.emote('grin');
    for (const [i, q] of route.entries()) {
      f.run(q, { speed: 5.5 }).then(() => { f.turn(s); f.play('laugh'); });
      await g.reach(i === route.length - 1 ? f : q, { text: 'Catch Fiona!', r: 3, keep: i < route.length - 1 });
      g.score(30);
    }
    await film(g, async () => {
      face(s, f); s.play('laugh'); f.play('laugh'); g.light('golden', {}, 3);
      await g.cam.orbit(s, { from: 0.5, to: 1.5, radius: 5, radiusTo: 9, height: 2, heightTo: 5, dur: 3.5 });
    });
  }),
]);
