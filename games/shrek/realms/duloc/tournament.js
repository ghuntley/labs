import lines from './lines/tournament.js';
import { P, angle, approach, around, award, beat, brawl, chapter, chase, chat, choose, clamp, combo, crowd, during, each, film, fixed, flat, fling, go, heading, heard, here, hop, ids, impact, mix3, offset, open, pourIn, press, prop, quip, reveal, run, scene, slim, staged, stepTo, steps, talk, tether, timing, toy, unface, walkTalk } from '../swamp/kit/index.js';
import { DULOC, at, cam, mood, shape, toss } from './common.js';

const PI = Math.PI, LOOKS = ['knight', 'knight:lean', 'knight:brute', 'knight'];
const GATE = at(0, 19);
const inside = (p, r = 17.5) => { const d = Math.hypot(p[0], p[2]); return d > r ? [p[0] / d * r, 0, p[2] / d * r] : [p[0], 0, p[2]]; };

// Farquaad and his captain in the royal box.
function box(g) {
  // His lordship stands on a discreet step.
  shape(g, 'box', [0, 7, -22], [1, 0.45, 0.8], { mat: 'wood_dark' });
  const q = fixed(g, 'farquaad', [0, 7.45, -22, 0]), cap = fixed(g, 'captain', [2, 7, -22.6, -0.3]);
  fixed(g, 'guard', [-2.2, 7, -22.8, 0.2], { id: 'boxguard', held: { handR: 'spear' } });
  return { q, cap };
}
const onBox = (g, q) => cam(g, [1.0, 8.9, -18.8], [0.1, 8.3, -22], 36, { on: q });
const downOn = (g, s) => cam(g, P(g, s, 1.2, 3.4, -3.6), P(g, s, 0, 1.7, 0), 40, { on: s });
// Coverage between the arena floor and the box high above.
function parley(g, s, q, spec, on = {}) {
  const beats = { ...on };
  for (const id of ids(g, spec)) { const f = on[id], who = g.lines[id].who; beats[id] = async () => { s.look(P(g, s, 0, 3.2, -6)); q.look(s); if (who === 'shrek') g.cam.frame(s, 'medium', { with: q, angle: 0.5 }); else if (who === 'farquaad') onBox(g, q); else cam(g, [1.5, 9, -18.5], [1, 8.5, -22.3], 40, { on: g.actor(who) }); await f?.(g); }; }
  return talk(g, spec, { on: beats, look: false });
}
const ranks = (g, n = 8) => crowd(g, LOOKS, Array.from({ length: n }, (_, i) => at(((i % 4) - 1.5) * 3 + (i % 4 > 1 ? 2 : -2), 4 - (i >> 2) * 5, PI)), { prefix: 'kn', held: ['sword', 'spear', 'axe', 'sword'], pose: 'guard_pose' });
const fallen = (g, n = 8) => each(crowd(g, LOOKS, around(g, 'center', 11, n, 0.4).map((p, i) => inside([p[0] * (0.6 + (i % 3) * 0.25), 0, p[2] * (0.6 + (i % 3) * 0.25)])), { prefix: 'ko', pose: 'knocked_out', solid: false }), (a, i) => { a.yaw = i * 2.1; a.emote('sleep'); });
const roarCrowd = (g, sound = 'cheer') => { mood(g, 'cheer'); g.sound(sound); };

// A roped wrestling ring.
function ropes(g, c, h = 4) {
  const C = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => [c[0] + x, 0, c[2] + z]);
  C.forEach((p, i) => { prop(g, 'post' + i, 'dl_post', p, [0.3, 1.8, 0.3]); for (const y of [0.7, 1.2, 1.65]) tether(g, `rope${i}_${y}`, P(g, p, 0, y, 0), P(g, C[(i + 1) % 4], 0, y, 0), { r: 0.04, sag: 0.05, color: '#3050c0' }); });
  return C;
}

// Donkey rides a runaway barrel round the arena, bowling knights over.
async function barrelRide(g, d, knights) {
  const b = prop(g, 'roller', 'dl_rollbarrel', d.pos, [1.4, 1.2, 1.2], { scale: 1.3 });
  const need = Math.min(knights.length, DULOC.barrelHits + 2), down = new Set();
  d.mode = 'fixed'; d.pose('gallop');
  const S = { pos: [...d.pos], yaw: d.yaw, spin: 0 };
  const put = () => { b.pos = [S.pos[0], 0, S.pos[2]]; b.rot = [0, S.yaw, 0]; d.pos = [S.pos[0], 1.25 + Math.abs(Math.sin(S.spin * 2)) * 0.08, S.pos[2]]; d.yaw = S.yaw; d.speed = 8; };
  put();
  const r = await staged(g, () => chase(g, d, { back: 6.5, up: 3, ahead: 6, look: 0.5, fov: 58 }), () => toy(g, 'course', { text: 'Steer the runaway barrel into the knights with {move}!', label: 'Bowled over' }, {
    buttons: ['use'], labels: { use: 'Faster' }, state: { n: 0 },
    update(s, dt, g, i) {
      S.yaw -= i.x * 2.4 * dt;
      const v = DULOC.barrelMps * (i.held.use || i.y > 0.3 ? 1.3 : 0.85);
      // The arena wall turns the barrel back inward.
      if (Math.hypot(S.pos[0], S.pos[2]) > 15) { const home = heading(S.pos, [0, 0, 0]); S.yaw += clamp(angle(home - S.yaw), -4 * dt, 4 * dt); }
      S.pos = inside(offset(S.pos, S.yaw, 0, 0, v * dt), 16.5); S.spin += v * dt; put();
      for (const k of knights) {
        if (down.has(k)) continue;
        if (flat(k.pos, S.pos) < 2.2) {
          down.add(k); s.n++; g.score(50); g.sound('clang', { at: k }); g.shake(0.3); g.fx('hit_big', { pos: k.chest });
          fling(g, k, inside(offset(k.pos, S.yaw + (s.n % 2 ? 0.6 : -0.6), 0, 0, 6)), { dur: 0.8, h: 2.5, spin: 1 });
          if (s.n % 2) g.sound('cheer', { vol: 0.6 });
        } else if (flat(k.pos, S.pos) < 7 && !k.goal) { k.emote('fear'); k.run(inside(offset(k.pos, heading(S.pos, k.pos) + 1.2, 0, 0, 3), 14), { speed: 2.5 }); }
      }
      s.p = clamp(s.n / need);
      if (s.n >= need || s.t > 35) { g.sound('prompt_hit'); return award(g, 1.2 - s.t / 40, 300); }
    },
    bot(s, i) { const k = knights.filter(k => !down.has(k)).sort((a, c) => flat(a.pos, S.pos) - flat(c.pos, S.pos))[0]; if (k) i.x = clamp(-angle(heading(S.pos, k.pos) - S.yaw) * 3, -1, 1); },
    draw: (c, w, h, s, g) => slim(c, w, h, s, g, { label: 'Bowled over' }),
  }));
  b.smash(); d.pose(null); d.speed = 0;
  await hop(g, d, inside(offset(S.pos, S.yaw, 0, 0, 3)), { h: 1.5 });
  return r;
}

export default chapter('tournament', lines, 'shrek donkey farquaad captain guard knight knight:lean knight:brute villagerf:fan guard:crossbow', [
  scene('speech', 'Gallant Knights', [1377, 1426], 'duloc-arena', async g => {
    const s = g.hero('shrek', at(0, 18.5, PI)), d = g.add('donkey', at(1.6, 19, PI)), { q } = box(g), K = ranks(g);
    open(g, 'fanfare'); mood(g, 'idle');
    g.secret('favour', 'secret', 'A lady\'s favour dropped from the stands');
    await film(g, async () => { g.sound('trumpet'); await reveal(g, [0, 3, 20], [6, 9, 14], [0, 5, -20], 3, { fov: 55 }); });
    await walkTalk(g, [[8, 12], [2, 9]], 'speech.1', { with: [d], text: 'Walk out into the arena' });
    await film(g, async () => { d.play('bray'); g.fx('notes', { pos: d.eye }); await talk(g, 'speech:2-3', { turn: true }); });
    unface(s, d);
    // Work through the ranks while the speech drones on.
    const nudge = (k, dx) => () => { k.pose(null); k.play('stagger'); k.walk(P(g, k, dx, 0, 0), { speed: 2 }).then(() => { k.turn(s); k.emote('angry'); }); };
    await steps(g, [
      { at: P(g, K[2], -1.4, 0, 0.8), label: 'Squeeze past a knight', lines: 'speech.4', anim: 'shove', sound: 'clang', fx: 'dust', do: nudge(K[2], 1.5) },
      { at: at(-9, 8), label: 'Size up the competition', lines: null, anim: 'look_around', sound: 'sword_draw', fx: null, do: () => { K[0].turn(s); K[0].play('taunt'); } },
      { at: P(g, K[4], -1.4, 0, 0.5), label: 'Knock on a helmet', lines: 'speech.5', anim: 'punch', sound: 'clang', fx: 'clang', do: () => { K[4].play('bonk'); K[4].turn(s); } },
      { at: P(g, K[5], -1.2, 0, -1.6), label: 'Shoulder through the front rank', lines: null, anim: 'belly_bump', sound: 'clang', fx: 'dust', do: nudge(K[5], 1.5) },
      { at: at(1, -6), label: null, lines: null, text: 'Get a look at Lord Farquaad', fx: null, sound: 'step_heavy' },
    ], { text: 'Make your way through the knights', with: [d], on: { 'speech.5+': () => each(K, k => k.play('gasp')) } });
    await film(g, async () => { onBox(g, q); await g.say('speech.6'); roarCrowd(g); g.sound('trumpet'); each(K, k => { k.pose(null); k.play('fist_pump'); }); });
  }),

  scene('keg', 'Over a Pint', [1426, 1470], 'duloc-arena', async g => {
    const s = g.hero('shrek', at(1, -6, PI)), d = g.add('donkey', at(3, -5, PI)), { q } = box(g), K = ranks(g), keg = g.prop('keg');
    keg.breakable = false;
    each(K, k => { k.turn(s, true); k.pose(null); });
    g.music('none'); mood(g, 'idle');
    await film(g, async () => { g.sound('gasp_crowd'); await parley(g, s, q, 'spotted.1'); });
    await choose(g, 'His lordship finds you grotesque.', [
      { text: 'Blame the donkey', line: 'spotted.2', me: 'smirk', them: 'shock gasp', sound: 'laugh_crowd' },
      { text: 'Take a little bow first', line: 'spotted.2', me: 'grin bow', them: 'confused', sound: 'sting_comic' },
    ], { with: d, id: 'rude', talk: { cam: false } });
    await film(g, async () => { await parley(g, s, q, 'spotted.3'); roarCrowd(g); g.music('peril'); each(K, k => k.pose('brawl_idle')); g.sound('sword_draw'); });
    // Back away toward the great keg.
    let t0 = 0;
    const close = g.every(dt => { if ((t0 -= dt) > 0 || !g.free) return; t0 = 0.6; each(K, (k, i) => { const to = offset(s.pos, heading(s.pos, [0, 0, 0]) + (i - 3.5) * 0.4, 0, 0, 5); k.walk(inside(to), { speed: 2.2 }); }); });
    d.follow(s, { gap: 1, side: 1.5 });
    await during(g, 'pint.1', () => g.reach(at(-11.5, 7.2), { text: 'Back away toward the giant keg', r: 2.5 }));
    close(); each(K, k => { k.stop(); k.turn(s); }); d.follow(null); d.run(at(-10, 13));
    await stepTo(g, at(-12.2, 7.8, 1.9));
    await here(g, () => during(g, 'pint.2', () => pourIn(g, [-12.9, 1.5, 6.7], [-12.9, 0.9, 6.7], { vessel: [0.3, 0.35], color: '#c88a20', rounds: 1, text: 'Pull a pint from the keg. Hold {use}', label: 'Ale', button: 'Pour', cam: false, sound: 'slurp' })),
      { face: keg, cam: { from: [-10.6, 2.0, 4.6], at: [-12.8, 1.4, 7], fov: 48 } });
    s.hold('tankard');
    await film(g, async () => {
      s.turn(at(0, 0), true); g.cam.frame(s, 'medium'); await beat(g, 0.3);
      cam(g, [-8, 3, 4], [10, 6, -20], 50); mood(g, 'cheer'); g.sound('boo'); await g.say('pint.3');
      s.hold(null); await talk(g, 'pint.4');
    });
    await here(g, async () => {
      await press(g, 'Burst the keg!', { action: 'hit' });
      s.play('haymaker'); await beat(g, 0.35);
    }, { face: keg, cam: { from: [-9, 2.5, 11], at: [-14, 1.8, 6.5], fov: 50 } });
    await film(g, async () => {
      cam(g, [-2, 6, 14], [-10, 1, 4], 55);
      keg.smash({ dir: [1, 0, -0.3], force: 2 }); g.music('brawl', { energy: 1 });
      impact(g, keg, { sound: 'splash_big', fx: 'ale_splash', scale: 5, shake: 0.6 });
      const gush = g.emit('ale_gush', { pos: [-14, 1.5, 6], dir: [1, 0.2, -0.3], scale: 3 });
      const flood = shape(g, 'cyl', [-13, 0.01, 5.5], [2, 0.03, 2], { color: '#b07a28', rough: 0.1, opacity: 0.8 });
      flood.to({ scale: 8 }, 1.5, 'out');
      await beat(g, 0.4);
      await Promise.all(K.map(async (k, i) => {
        await g.wait(i * 0.08); k.pose(null); k.mode = 'fixed'; k.play('slip'); g.sound('slip', { at: k, vol: 0.5 });
        const a = [...k.pos], b = inside(offset(a, heading(keg.pos, a), 0, 0, DULOC.kegSlideM));
        await g.tween(1.2, u => { k.pos = mix3(a, b, u); k.yaw += 0.1; }, 'out');
        k.play('knockdown', { hold: true }); g.fx('ale_splash', { pos: k.pos, scale: 1.5 });
      }));
      gush.stop(); g.sound('gasp_crowd'); await beat(g, 0.6);
    });
  }),

  scene('brawl', 'Have at Him', [1470, 1496], 'duloc-arena', async g => {
    g.prop('keg').show(false);
    const s = g.hero('shrek', at(-6, 3, 1.8), { kit: 'ogre' }), d = g.add('donkey', at(-9, 8, 1.8)); box(g);
    const K = crowd(g, ['knight', 'knight:lean'], around(g, s, 8, 5, 0.4, 2.6), { prefix: 'kn', face: s, pose: 'brawl_idle', held: 'sword' });
    roarCrowd(g);
    g.hint('{hit} attack · {heavy} belly bump · {grab} grab and throw · {roar} roar', 7);
    let kos = 0; const off = g.on('ko', () => { if (++kos % 2 === 0) g.sound('cheer', { vol: 0.6 }); });
    await brawl(g, 'Flatten the knights!', 'center', [
      { foes: K.map(a => ({ type: 'knight', actor: a, hp: 70 })) },
      { text: 'More knights pour in!', foes: [{ type: 'knight', n: 4, at: GATE, hp: 70 }, { type: 'lancer', n: 3, at: GATE, hp: 60 }], start: () => { quip(g, 'fight.3'); g.sound('trumpet'); } },
    ], { allies: [{ actor: d }], from: [GATE], music: 'brawl', failText: 'The knights got the better of you.' });
    off();
  }),

  scene('barrel', 'Look Out Below', [1496, 1506], 'duloc-arena', async g => {
    g.prop('keg').show(false);
    const d = g.hero('donkey', at(-12, -4, 1.8)), s = g.add('shrek', at(4, 12, PI)); box(g);
    s.pose('cheer');
    const K = crowd(g, LOOKS, [[-4, -8], [4, -6], [8, 2], [0, 3], [-6, 6], [6, 8], [10, -6]].map(([x, z]) => at(x, z)), { prefix: 'kn', face: d, held: 'sword', pose: 'brawl_idle' });
    g.music('brawl', { energy: 1 }); mood(g, 'cheer');
    quip(g, 'fight.1');
    await barrelRide(g, d, K);
    await heard(g);
    await run(g, d, at(3, 8), { max: 3 });
    d.turn(s); await chat(g, 'fight.2', { on: { 'fight.2': () => d.play('hop') } });
  }),

  scene('chair', 'The Chair!', [1506, 1526], 'duloc-arena', async g => {
    g.prop('keg').show(false);
    const s = g.hero('shrek', at(8, 6, 1.2), { kit: 'ogre' }), d = g.add('donkey', at(6, 8, 1.2)); box(g);
    const fan = fixed(g, 'villagerf:fan', 'fan', { id: 'fan', pose: 'wave_loop' });
    const brute = g.add('knight:brute', at(13, 8, -1.8), { id: 'champ', pose: 'dizzy' });
    g.music('brawl', { energy: 1 }); mood(g, 'cheer');
    await film(g, async () => {
      cam(g, [18.5, 5, 5.5], [23.3, 4.6, 4], 40, { on: fan });
      await g.say('fight.4');
      cam(g, [8, 3, 14], [14, 2, 7], 50);
      await toss(g, 'chair', fan.eye, at(10, 7), { size: [0.6, 1.1, 0.6], h: 3, dur: 0.9, keep: true }).then(c => { c.wield = 'chair'; });
      g.sound('thud');
    });
    const chair = [...g.props.values()].find(p => p.id.startsWith('toss'));
    await g.use(chair, 'Grab the chair', { text: 'Grab the chair!', r: 2.5, anim: 'pick_up' });
    g.removeProp(chair); s.hold('chair');
    await stepTo(g, offset(brute.pos, heading(brute.pos, s.pos), 0, 0, 2));
    await here(g, async () => {
      await timing(g, 'Hit him with the chair!', { action: 'hit' });
      s.play('smash_prop'); await beat(g, 0.45);
      s.hold(null); impact(g, brute.eye, { sound: 'wood_break', fx: 'splinters', scale: 2.5, shake: 0.6, stop: true });
      brute.pose(null); brute.play('flattened', { hold: true }); g.fx('stars', { pos: brute.eye }); roarCrowd(g); g.score(150);
      await beat(g, 1);
    }, { with: brute, kind: 'full' });
    g.hint('Grab chairs with {grab} and swing them!', 5);
    await brawl(g, 'Clear out the last of the knights', 'center', [
      { foes: [{ type: 'brawler', n: 4, at: GATE, hp: 60 }, { type: 'knight', n: 3, at: GATE, hp: 70 }] },
      { text: 'Take down the champion!', foes: [{ type: 'brute', at: GATE, boss: true, name: 'Champion of DuLoc', hp: 180 }, { type: 'lancer', n: 2, at: GATE }] },
    ], { allies: [{ actor: d }], from: [GATE], music: 'brawl', teach: false, failText: 'The knights got the better of you.' });
  }),

  scene('ring', 'The Main Event', [1526, 1545], 'duloc-arena', async g => {
    g.prop('keg').show(false);
    const C = ropes(g, [0, 0, 0]);
    const s = g.hero('shrek', at(0, 2, PI)), d = g.add('donkey', at(5.2, 3, -1.8)); box(g);
    fallen(g, 6).forEach(a => { if (Math.hypot(a.pos[0], a.pos[2]) < 7) a.remove(); });
    const [k1, k2, k3] = crowd(g, ['knight', 'knight:lean', 'knight:brute'], [at(-1.5, -2.5, 0), at(1.8, -2.5, 0), at(0, -3, 0)], { prefix: 'last', pose: 'brawl_idle' });
    g.music('brawl', { energy: 1 }); mood(g, 'cheer'); g.sound('bell');
    const wide = () => cam(g, [7.5, 4, 2.5], [0, 1.2, 0], 50);
    await here(g, async () => {
      k1.run(at(-0.6, 0.3), { speed: 6 });
      await combo(g, [
        ['Clothesline!', 'clothesline', async () => { impact(g, k1.chest, { sound: 'smack', fx: 'hit_big', stop: true }); await fling(g, k1, at(-3, 2.5), { dur: 0.6, h: 1, spin: 1 }); roarCrowd(g); }, { action: 'hit' }],
        ['Body slam!', 'lift', async () => {
          await run(g, k2, s.at(0, 0, 1.2), { max: 1, direct: true }); k2.attach(s, { at: [0, 2.1, 0.1], yaw: PI / 2, pose: 'hoisted' }); s.pose('hold_up'); await beat(g, 0.6);
          s.pose(null); s.play('body_slam'); k2.attach(null); await g.arc(k2, at(1.5, 0.5), 0.4, { height: 0.3, walk: true });
          k2.play('slammed', { hold: true }); impact(g, k2, { sound: 'crash_body', fx: 'shockwave', scale: 1.5, shake: 0.6, stop: true }); roarCrowd(g);
        }, { action: 'heavy' }],
      ]);
      // Tag in Donkey.
      d.play('hop'); g.sound('bray');
      await press(g, 'Tag in Donkey!');
      await go(g, s, at(3.2, 2.6), { max: 1.5, run: true });
      s.play('high_five'); g.sound('slap');
      await hop(g, d, at(2.4, 1.6), { h: 1.8 });
      await run(g, d, at(0.6, -1.8), { max: 1.5 });
      await press(g, 'Double buck!', { action: 'hit' });
      d.turn(at(2, 1), true); d.play('buck'); await beat(g, 0.35);
      impact(g, k3.chest, { sound: 'clang', fx: 'hit_big', stop: true });
      k3.pose(null); k3.play('knockdown', { hold: true }); await g.arc(k3, at(0, 0), 0.5, { height: 0.5, turn: false });
      // Off the top rope.
      await go(g, s, at(3.3, 3.3), { max: 1.5, run: true });
      s.mode = 'fixed'; await g.arc(s, [C[2][0] - 0.3, 1.6, C[2][2] - 0.3], 0.5, { height: 0.6, stay: true });
      s.turn(k3, true); s.play('flex'); roarCrowd(g);
      cam(g, [-4, 1.2, -3], [2.5, 2.4, 2.5], 55);
      await timing(g, 'Elbow drop from the top rope!', { action: 'jump' });
      s.play('elbow_drop', { dur: 1.1 }); g.sound('whoosh_big');
      await g.arc(s, at(0.8, 0.6), 0.8, { height: 2.5, walk: true });
      impact(g, k3, { sound: 'crash_body', fx: 'shockwave', scale: 2.5, shake: 0.8, stop: 0.15 });
      k3.play('flattened', { hold: true }); g.fx('stars', { pos: k3.eye }); g.sound('bell'); roarCrowd(g); g.score(300);
      await beat(g, 1);
    }, { cam: wide });
    g.music('triumph');
    await here(g, () => during(g, 'won.1', () => g.games.rhythm({ music: 'triumph', beats: 8, actions: ['use', 'hit'], labels: { use: 'Wave', hit: 'Flex' }, sound: 'cheer', text: 'Play to the crowd on the beat!',
      onBeat: (g, i, hit) => { if (hit) { s.play(i % 2 ? 'flex' : 'wave', { dur: 0.6 }); if (i % 3 === 0) { g.fx('confetti', { pos: P(g, s, 0, 4, 0) }); d.play('hop'); } } } })),
      { cam: () => g.cam.orbit(s, { from: -0.6, to: 0.6, radius: 5, height: 1.6, dur: 8 }) });
  }),

  scene('deal', 'The Bargain', [1545, 1605], 'duloc-arena', async g => {
    g.prop('keg').show(false);
    const s = g.hero('shrek', at(0, 4, PI)), d = g.add('donkey', at(2, 4.5, PI)), { q } = box(g);
    fallen(g, 8);
    const X = crowd(g, 'guard:crossbow', [0, 1, 2, 3, 4, 5].map(i => 'x' + i), { prefix: 'xb', held: 'crossbow', mode: 'fixed', pose: 'guard_pose' });
    each(X, x => x.show(false));
    g.music('none'); mood(g, 'idle');
    await film(g, async () => {
      cam(g, [0, 3, 10], [0, 5, -20], 60);
      each(X, (x, i) => g.after(i * 0.12, () => { x.show(true); x.play('windup', { hold: true }); g.sound('crank', { at: x }); }));
      g.music('suspense'); g.sound('gasp_crowd'); await beat(g, 1.5);
      s.emote('worried'); d.play('cower', { dur: 1.5 });
      await parley(g, s, q, 'deal:1-3', { 'deal.3': () => { each(X, x => x.halt()); roarCrowd(g); g.music('fanfare'); } });
      s.emote('confused'); await parley(g, s, q, 'deal.4');
    });
    s.emote('neutral');
    await walkTalk(g, [[-8, -2], [-3, -8]], 'deal:5-6', { with: [d], text: 'Go and have a word with Lord Farquaad' });
    await approach(g, s, d, 2.5, { both: false });
    s.turn(q, true);
    await film(g, () => parley(g, s, q, 'deal:7-8'));
    // Pace while he makes his offer.
    await steps(g, [
      { at: at(6, -5), label: 'Kick a helmet aside', lines: 'deal.9', model: 'c_helmet', anim: 'kick', sound: 'clang', fx: 'dust', gone: 'fly' },
      { at: at(1, -9), label: 'Hear him out', lines: null, anim: 'scratch', sound: 'cloth', fx: null },
    ], { text: 'Weigh up Farquaad\'s offer', with: [d] });
    s.turn(q, true);
    await film(g, async () => { downOn(g, s); await beat(g, 0.3); });
    const asks = [{ text: 'Exactly how it used to be?', line: 'deal.10', then: 'deal.11', me: 'brow point', them: 'smug nod' }, { text: 'And the squatters?', line: 'deal.12', then: 'deal.13', me: 'annoyed', them: 'bored' }];
    const first = await choose(g, 'Pin down the terms.', asks, { with: q, id: 'terms' });
    const rest = asks[1 - first];
    await film(g, () => parley(g, s, q, [rest.line, rest.then]));
    await film(g, async () => {
      s.look(d); d.play('shrug'); g.cam.frame(d, 'medium', { with: s }); await beat(g, 1.2);
      s.look(q); await parley(g, s, q, 'deal.14', { 'deal.14': () => g.cam.frame(s, 'close', { with: q, angle: 0.4 }) });
      onBox(g, q); q.emote('sly'); g.sound('sting_comic'); await beat(g, 1.2);
    });
  }),
]);
