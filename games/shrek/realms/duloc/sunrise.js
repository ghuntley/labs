import lines from './lines/sunrise.js';
import { G, P, approach, back, beat, camThing, carryProp, chapter, chat, during, errands, face, film, go, heading, heard, here, hop, lie, mix3, mount, offset, open, petals, prop, pursue, quip, rel, reveal, scene, stand, steadyOn, talk, transform } from '../swamp/kit/index.js';
import { cam } from './common.js';

const LEAN = [-3.6, -5.2], MEET = [-1.2, -4.6], GROOM = [1.2, -6.4];
const ROAD = [[28, -6], [18, -9]];

// Farquaad's mounted escort.
function escort(g, c, n = 4) {
  const yaw = heading([c[0], 0, c[1]], [MEET[0], 0, MEET[1]]);
  return Array.from({ length: n }, (_, i) => {
    const o = [(i % 2 ? 1.6 : -1.6) * (1 + (i >> 1) * 0.8), -3 - (i >> 1) * 3.5];
    const w = offset([c[0], 0, c[1]], yaw, o[0], 0, o[1]), p = g.ground([w[0], w[2]]);
    const h = g.add(i % 2 ? 'horse:brown' : 'horse', [...p, yaw], { id: 'horse' + i });
    const r = g.add(i === 0 ? 'captain' : 'knight', p, { id: i === 0 ? 'captain' : 'rider' + i, held: { handR: 'spear' } });
    mount(r, h); h.off = o; return h;
  });
}
function ride(g, list, c, o = {}) {
  const yaw = o.yaw ?? heading([c[0], 0, c[1]], [MEET[0], 0, MEET[1]]);
  return Promise.all(list.map(h => { const p = offset([c[0], 0, c[1]], yaw, h.off[0], 0, h.off[1]); return h.go([p[0], p[2]], { speed: o.speed || 6, yaw, direct: true }); }));
}
function steed(g, where) { const h = g.add('horse', where, { id: 'steed' }), q = g.add('farquaad', where); mount(q, h); return { h, q }; }
const deed = (g, a) => { const p = prop(g, 'deed', 'dl_deed', a.pos, [0.4, 0.1, 0.1], { scale: 1.4 }); p.off = carryProp(g, p, a, [0.45, a.h * 0.55, a.h * 0.3 + (a.who === 'shrek' ? 0.25 : 0.1)]); return p; };
function court(g) {
  const f = g.hero('fiona', MEET), s = g.add('shrek', [-2.5, -1.5]), d = g.add('donkey', [5, 4]);
  const { h, q } = steed(g, [5, -8]); const E = escort(g, [9, -9]);
  return { f, s, d, h, q, E };
}

export default chapter('sunrise', lines, 'fiona fiona:ogre shrek donkey farquaad captain knight horse horse:brown', [
  scene('petals', 'I\'ll Tell Him', [3941, 3990], 'duloc-mill/dawn', async g => {
    const f = g.hero('fiona:ogre', [-3.4, -6.5]); f.turn([5, -8], true);
    const d = lie(g.add('donkey', 'nap'), 'nap', 0, 'sleep');
    const s = g.add('shrek', [-15, 4]); s.turn([-20, 10], true); s.pose('arms_crossed');
    g.light('moonlit', { sun: { elevation: 35, azimuth: 60, intensity: 1.1 }, ambient: 1.0 });
    open(g, 'longing');
    if (g.memory.flower) g.toast({ a: 'The bright sunflower Shrek picked last night.', b: 'The little sunflower Shrek picked last night.', c: 'The tall sunflower Shrek picked last night.' }[g.memory.flower], 3.5);
    await here(g, async () => {
      quip(g, 'petals.1');
      await petals(g, null, { n: 9, size: { b: 0.32, c: 0.5 }[g.memory.flower] || 0.4, text: 'Pluck the petals. Press {use}', label: 'Tell him, tell him not', every: 0.8,
        onPluck: (g, k) => g.toast(k % 2 ? 'I\'ll tell him.' : 'I won\'t tell him.', 0.8) });
      await heard(g);
    }, { cam: false });
    back(g);
    await film(g, async () => {
      g.cam.frame(f, 'close'); f.emote('smile'); await g.say('petals.2');
      g.light('sunrise', g.set.env, 2.5);
      g.cam.frame(f, 'full');
      await transform(g, f, 'gown', { kind: 'sunrise' });
      f.emote('determined');
    });
    g.music('morning', { energy: 0.4 });
    g.secret('dew', 'secret1', 'A drop of morning dew on a clover');
    quip(g, 'petals.3');
    await g.reach([0, 3], { text: 'Run and find Shrek', r: 3 });
    await heard(g);
    await errands(g, [], [
      { at: [4.5, 4.5], label: 'Check on Donkey', anim: 'look_around', sound: 'snore', fx: null, toast: 'Fast asleep. No sign of Shrek.' },
      { at: [8, -10], label: 'Look down the road to DuLoc', anim: 'look_around', sound: 'cloth', fx: null, toast: 'The road is empty.' },
    ], { text: 'Where has Shrek gone?', walk: false });
    await g.reach(G(g, s, 3, 1), { text: 'There he is, behind the mill', r: 2.5 });
  }),

  scene('bitter', 'Never Better', [3990, 4022], 'duloc-mill/dawn', async g => {
    const s = g.add('shrek', [-15, 4]), f = g.hero('fiona', [-12.2, 5]);
    lie(g.add('donkey', 'nap'), 'nap', 0, 'sleep');
    face(s, f); s.pose('arms_crossed'); s.emote('annoyed');
    g.music('sorrow', { energy: 0.3 });
    await chat(g, 'bitter:1-2', { turn: true });
    s.pose(null);
    await pursue(g, s, [[-8, 6], [-1, 2], LEAN], 'bitter:3-4', { text: 'Follow Shrek and try to explain', speed: 1.8, r: 4, rest: 2.5 });
    await approach(g, s, f, 2.6);
    await chat(g, 'bitter:5-9', { turn: true, shots: ['medium', 'medium', 'close', 'medium', 'close'] });
  }),

  scene('arrive', 'Right on Time', [4022, 4054], 'duloc-mill/dawn', async g => {
    const s = g.hero('shrek', LEAN), f = g.add('fiona', MEET), d = lie(g.add('donkey', 'nap'), 'nap', 0, 'sleep');
    face(s, f);
    const { h, q } = steed(g, ROAD[0]), E = escort(g, ROAD[0]);
    g.music('fanfare', { energy: 0.7 }); g.sound('trumpet');
    await film(g, async () => {
      s.turn(ROAD[0]); f.turn(ROAD[0]);
      cam(g, [-1.5, 14.8, -8.5], [20, 13, -10], 45);
      h.go(ROAD[1], { speed: 6 }); ride(g, E, ROAD[1]); g.sound('hoof');
      await beat(g, 1.5);
      await talk(g, 'arrive.1');
      h.go([5, -8], { speed: 5 }); ride(g, E, [9, -9], { speed: 5 });
      stand(d); d.turn(h, true); g.cam.frame(d, 'medium'); d.play('startle');
      await g.say('arrive.2');
      d.emote('worried'); d.play('look_around'); await g.say('arrive.3');
    });
    await g.reach([2.5, -7], { text: 'Meet Lord Farquaad', r: 2.5 });
    await g.until(() => !h.goal, 4);
    face(s, q, false);
    const paper = deed(g, q);
    await chat(g, 'deed:1-2', { on: { 'deed.1': () => { q.look(f); } } });
    await here(g, async () => {
      await during(g, 'deed.3', () => g.games.charge({ text: 'Reach up and take the deed. Hold {use} and let go', label: 'Reach', button: 'Take', sound: 'page', rate: 0.5,
        onUpdate: st => { s.reach = { handR: mix3(s.at(0.4, 1.3, 0.6), paper.pos, st.v) }; } }));
      s.play('take'); paper.off(); g.removeProp(paper); deed(g, s); g.score(100);
    }, { face: q, cam: () => g.cam.cover([s, q], { yaw: heading(s.pos, q.pos) + 1.6, body: 3 }) });
    await film(g, async () => {
      const scroll = prop(g, 'scroll', 'dl_scroll', s.at(0, 1.3, 1.1), [0.36, 0.5, 0.01], { yaw: s.yaw + Math.PI, scale: 1.3 });
      camThing(g, P(g, scroll, 0, 0.33, 0), { d: 1.4, yaw: s.yaw + Math.PI, el: 0.1, blend: 0 }); g.sound('page_turn'); await beat(g, 1.6);
      g.removeProp(scroll);
    });
  }),

  scene('short', 'A Brief Farewell', [4054, 4089], 'duloc-mill/dawn', async g => {
    const { f, s, h, q } = court(g);
    h.place([...g.ground([2.5, -6]), heading([2.5, 0, -6], g.pos(MEET))]);
    face(f, q); s.turn(f, true); s.pose('arms_crossed'); deed(g, s);
    g.music('romance_comic', { energy: 0.3 });
    await during(g, 'short.1', async () => {
      await g.reach([0.3, -5.2], { text: 'Greet the lord on horseback', r: 1.5 });
      await here(g, () => steadyOn(g, { dur: 5, text: 'Keep a polite smile. Hold {use} to hold it', label: 'Smile', goalLabel: 'Courtesy', button: 'Smile', good: 'smile', bad: 'worried' }), { cam: () => g.cam.cover([f, q], { yaw: heading(f.pos, q.pos) + 2.0, body: 3 }) });
    }, { parts: 1.3 });
    await film(g, async () => {
      q.attach(null); q.pose(null);
      cam(g, [1, 13.6, -1.5], [0.5, 13.2, -5.5], 48);
      await hop(g, q, GROOM, { h: 0.8, dur: 0.8 });
      await go(g, q, rel(g, f, 0, 1.6), { max: 2 }); face(f, q);
      g.sound('sting_comic');
      await talk(g, 'short.2', { shots: ['close'] });
    });
    await chat(g, 'short.3', { turn: true, before: () => { f.play('curtsy'); } });
    await pursue(g, q, [[1.5, -3], [-0.5, -7.5]], 'short.4', { text: 'Walk with Lord Farquaad', speed: 1.6, r: 2.5, pose: 'strut' });
    await approach(g, f, q, 1.8);
    await chat(g, 'short.5', { on: { 'short.5': () => { f.turn(s); g.music('sorrow', { energy: 0.3 }); } } });
  }),

  scene('propose', 'A Perfect Groom', [4089, 4137], 'duloc-mill/dawn', async g => {
    const { f, s, h, q, E } = court(g);
    q.attach(null); q.pose(null); q.mode = 'walk'; q.place([0.4, -5.2]); face(f, q);
    s.turn(f, true); s.pose('arms_crossed'); deed(g, s);
    g.music('romance_comic', { energy: 0.4 });
    q.play('propose', { hold: true });
    await here(g, () => during(g, 'propose.1', () => g.games.balance({ dur: 6, text: 'Don\'t look back at Shrek. Keep your composure with {move}', label: 'Composure', goalLabel: 'Resolve',
      onUpdate: st => { f.look(Math.abs(st.x) > 0.5 ? s : q); f.emote(Math.abs(st.x) > 0.5 ? 'sad' : 'determined'); } })),
      { cam: () => g.cam.cover([f, q], { yaw: heading(f.pos, q.pos) + 1.9, body: 4 }) });
    f.look(null); f.emote('neutral');
    await chat(g, 'propose:2-4', { on: { 'propose.3': () => { q.halt(); q.play('fist_pump'); } } });
    const cap = g.actor('captain');
    await pursue(g, q, [[2, -3], [3.5, -6.5], [1, -7]], 'propose.5', { text: 'Keep up with your impatient groom', speed: 2.2, r: 3, rest: 1.2 });
    cap.play('nod'); g.sound('trumpet');
    await g.use(h, 'Mount up', { text: 'Leave with Lord Farquaad', r: 3 });
    await film(g, async () => {
      cam(g, [-1, 14.5, 1], [3, 13.5, -7], 50);
      mount(q, h); mount(f, h, { socket: 'seat2', at: [0, 1.6, -0.6] });
      h.turn(s, true); f.look(s); g.cam.frame(f, 'close', { angle: 0.4 }); await g.say('propose.6');
      g.music('sorrow');
      h.go(ROAD[0], { speed: 5 }); ride(g, E, ROAD[0], { speed: 5, yaw: 1.8 });
      cam(g, [-1, 15, -12], [15, 13, -8], 45); await beat(g, 3);
    });
  }),

  scene('parting', 'Nobody Else', [4137, 4181], 'duloc-mill/dawn', async g => {
    const d = g.hero('donkey', [5, 2]), s = g.add('shrek', [1, -2]);
    deed(g, s); g.music('sorrow', { energy: 0.4 });
    g.secret('ribbon', 'secret2', 'A ribbon from Fiona\'s braid');
    await g.reach(s, { text: 'Stop Shrek!', r: 3 });
    await chat(g, 'parting:1-2', { turn: true });
    s.turn(null); s.walk([[6, 14], [10, 24], [8, 32]], { speed: 1.3 });
    await during(g, 'parting:3-6', async (g, b) => {
      g.goal('Follow Shrek and make him listen', s);
      await g.job(() => b.done || g.quick || (!s.goal && b.left < 6), { kind: 'pursue', bot: (i, j) => { if (d.distTo(s) > 3) g.botGo(s, j, false); }, end: () => { g.ui.goal = ''; g.ui.mark = null; } });
    }, { hold: () => d.distTo(s) > 10 });
    s.stop(); await approach(g, s, d, 2.6);
    g.music('sorrow', { energy: 0.7 });
    await chat(g, 'parting:7-9', { turn: true, shots: ['close'], on: { 'parting.7': () => { d.fx('droop', 1); d.emote('sad'); } } });
    await film(g, async () => {
      s.turn(null); s.walk([5, 50], { speed: 1.8, direct: true });
      g.cam.frame(d, 'close'); await g.say('parting.10');
      await reveal(g, P(g, d, 3, 2, -5), P(g, d, 6, 6, -12), P(g, d, 0, 1, 4), 3.5, { fov: 50 });
      await g.fadeOut(1);
    });
  }),
]);
