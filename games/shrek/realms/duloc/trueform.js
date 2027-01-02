import lines from './lines/trueform.js';
import { P, angle, award, banter, beat, brawl, chapter, chase, chat, cheer, choose, clamp, crowd, during, each, face, film, fling, follow, gag, gasp, glide, go, haul, heading, heard, here, hold, hop, impact, kiss, mix, mix3, mount, offset, open, perform, persuade, prop, quip, rel, reveal, run, scene, scrub, slim, staged, stepTo, talk, tick, toy, transform, walkTalk } from '../swamp/kit/index.js';
import { DULOC, at, cam, cardShot, cue, cueCard, dragon, fly, mood, sidestep, wedding } from './common.js';

const PI = Math.PI;
// A point on the raised chancel.
const up = (x, z, yaw) => (yaw === undefined ? [x, 0.6, z] : [x, 0.6, z, yaw]);
const WINDOW = [0, 9, -29.7];
const LAIR = up(-6.5, -26, 0.6);          // where Dragon settles after breaking in
const HELD = up(4.5, -20.5);                 // where the guards keep Fiona
const KISS = up(0.8, -19.5);
const CAST = 'shrek fiona:bride fiona:ogrebride farquaad:groom farquaad:crowned bishop crier thelonius guard captain knight donkey dragon villager:townsman villagerf:townswoman villagerf:fan';

// Guards gripping someone by the arms.
function seize(g, who, n = 2, o = {}) {
  const side = who.r + 0.45, offs = [[-side, -0.1], [side, -0.1], [0, -side - 0.1], [-side * 0.8, -side]].slice(0, n);
  const G_ = crowd(g, o.who || 'guard', offs.map(([r, f]) => [...who.at(r, 0, f), who.yaw]), { prefix: 'hold_' + who.id, pose: 'push', solid: false, mode: 'fixed' });
  who.pose(o.pose || 'held_back'); who.emote('angry');
  const stop = g.every(() => G_.forEach((a, i) => { if (a.gone) return; const [r, f] = offs[i]; a.pos = who.at(r, 0, f); a.yaw = heading(a.pos, who.pos) + (i < 2 ? (i ? 0.5 : -0.5) : 0); }));
  G_.free = (to) => { stop(); who.pose(null); each(G_, (a, i) => { a.mode = 'walk'; a.pose(null); if (to) fling(g, a, to(i, a), { dur: 0.8, h: 1.5 }); }); };
  return G_;
}
const beast = (g, where = LAIR, o = {}) => { const D = dragon(g, where, { h: DULOC.dragonInChurchM, ...o }); if (!o.pose) D.data.wings = 0.15; return D; };
// The card holder and Thelonius stay on to see how it ends.
function ushers(g) {
  const cr = g.add('crier', at(6.5, -10.5, -2.2)), th = g.add('thelonius', at(7.8, -11.5, -2.2));
  return { cr, th, card: cueCard(g, cr, ['REVERENT\nSILENCE', 'APPLAUSE', 'LAUGH', 'AWW']), guests: [] };
}
// Donkey on the floor in front of Dragon, whose head hangs over him.
const PERCH = up(-2.6, -20.6, 0.7);
const riderCam = (g, D, d) => cam(g, d.at(1.6, 1.4, 3.6), d.at(-0.3, 1.6, -0.5), 48, { on: d, hold: false });
const hang = (D, d) => { D.data.head = d.at(-1.2, 3.2, -2.2); D.look(d.at(0, 1.5, 6)); };
const pairCam = (g, a, b, yaw, o = {}) => () => g.cam.cover([a, b], { yaw, body: 3.5, fov: 42, ...o });

// Swirl the magic round Fiona and carry her up into the air.
async function swirl(g, f, s, spec) {
  const base = [...f.pos], yaw0 = f.yaw, motes = [];
  let st = { p: 0 };
  const b = banter(g, spec, { gap: 1.2, hold: i => i > 0 && st.p < 0.55 });
  f.turn(null); f.look(null); f.mode = 'fixed'; f.pose('hover'); f.fx('magic', 0.4); f.emote('dreamy');
  const vortex = g.emit('magic_swirl', { actor: f, kind: 'gold', scale: 1, rate: 0.35, light: 0.3 });
  const air = g.emit('motes_gold', { pos: P(g, base, 0, 4, 0), size: [14, 8, 14], rate: 1.2 });
  for (let i = 0; i < 10; i++) motes.push(prop(g, 'mote' + i, 'k_orb', base, [0.35, 0.35, 0.35], { data: { color: i % 3 ? 0xffc860 : 0xfff0c0 } }));
  s.look(f); s.emote('surprise');
  g.sound('magic_swirl');
  const o = { text: 'Swirl the magic round Fiona! Circle with {move} or tap {use}', label: 'True love' };
  let ang = -0.5, spin = 0, h = 0;
  const r = await staged(g, () => g.cam.drive((c, dt) => {
    ang += dt * 0.1;
    const look = P(g, base, 0, 1.2 + h, 0), d = 7 + h * 0.6;
    c.pos = offset(base, ang, 0, 1.4 + h * 0.7, d); c.look = look; c.fov = 48; c.roll = 0;
  }, { blur: 0.2 }), () => toy(g, 'crank', o, {
    buttons: ['use'], labels: { use: 'Swirl' }, state: { prev: null, power: 0.3, k: 0 },
    init(S) { st = S; },
    update(S, dt, g, i) {
      let push = 0;
      if (Math.hypot(i.x, i.y) > 0.5) { const a = Math.atan2(i.y, i.x); if (S.prev !== null) push += Math.min(1.5, Math.abs(angle(a - S.prev))) * 0.25; push += dt * 0.8; S.prev = a; } else S.prev = null;
      if (i.take('use') || i.take('jump')) push += 0.35;
      if (i.held.use) push += dt * 1.2;
      S.power = clamp(S.power + push - dt * 0.5, 0.25);
      // It always rises, faster when stirred, and waits for the whispers.
      S.p = clamp(S.p + dt / DULOC.spellSec * (0.55 + S.power * 0.8));
      if (S.t > DULOC.spellMaxSec) S.p = 1;
      spin += dt * DULOC.spellSpin * (0.5 + S.power);
      h = follow(h, DULOC.spellRiseM * S.p, 3, dt);
      f.pos = P(g, base, 0, h + Math.sin(S.t * 2) * 0.1 * S.p, 0); f.yaw = yaw0 + spin * 0.25;
      motes.forEach((m, k) => { const a = spin * 1.6 + k * 0.63, u = (k / motes.length + S.t * 0.15) % 1, rr = 1.1 + S.power * 0.8 + u * 0.6; m.pos = P(g, f.pos, Math.sin(a) * rr, -0.6 + u * 3.4, Math.cos(a) * rr); });
      if (tick(S, 'k', 1.2)) { vortex.set({ rate: 0.35 + S.p * 0.4 + S.power * 0.25, scale: 1 + S.p * 0.3 }); g.fx('sparkle', { pos: f.chest, scale: 1 + S.p }); }
      if (tick(S, 'snd', 3)) g.sound('magic_swirl', { rate: 0.9 + S.p * 0.4, vol: 0.7 });
      if (S.p >= 1 && (b.done || S.t > DULOC.spellMaxSec)) return award(g, 1.3 - S.t / 40, 300);
    },
    bot(S, i) { i.x = Math.cos(S.t * 8); i.y = Math.sin(S.t * 8); },
    draw: (c, w, hh, S, g) => slim(c, w, hh, S, g, o),
  }));
  b.free(); await b.wait(10);
  f.pos = P(g, base, 0, DULOC.spellRiseM, 0);
  return { r, end() { vortex.stop(); air.stop(); for (const m of motes) g.removeProp(m); } };
}

export default chapter('trueform', lines, CAST, [
  scene('reason', 'Why Shouldn\'t I?', [4631, 4662], 'duloc-church', async g => {
    const s = g.hero('shrek', at(-1.5, -10.5), { kit: 'stroll', cam: { stroll: true } });
    const W = wedding(g, { f: at(-1.8, -13.5), q: up(1.6, -17.2), bouquet: true }), { f, q } = W;
    face(s, f); q.turn(s, true); q.pose('arms_crossed'); f.emote('annoyed');
    open(g, 'longing');
    g.secret('hymn', at(-8.5, -10), 'A hymn sheet with Farquaad\'s name pencilled in');
    gag(g, at(3.6, -10.4), 'Nod to the front pew', () => { each(W.guests, a => a.play('gasp')); }, { sound: 'gasp_crowd', anim: 'wave', toast: 'Nobody nods back.' });

    // One move: she heads back up the steps and he follows.
    f.turn(null); f.walk(up(-2, -18.6), { speed: 1.8 }).then(() => f.turn(s));
    await during(g, 'reason:1-2', async () => { await beat(g, 0.8); await g.reach(up(-3.4, -17.2), { text: 'Follow Fiona up the steps', r: 1.2 }); await g.until(() => !f.goal, 3); }, { delay: 0.3 });
    await go(g, s, up(-3.6, -17), { max: 1.5 }); face(s, f);
    await film(g, async () => { g.cam.frame(s, 'two', { with: f }); await beat(g, 0.2); });
    await persuade(g, 'Why can\'t she marry him?', [
      { text: 'His haircut', me: 'sheepish shrug', them: 'annoyed shake_head', sound: 'cricket', toast: 'Not your strongest argument.' },
      { text: 'He only wants the crown', right: true, line: 'reason.3', me: 'determined' },
      { text: 'The cake looked stale', me: 'sheepish scratch', them: 'brow', sound: 'sting_comic', toast: 'Even the bishop rolls his eyes.', do: () => { W.b.play('facepalm'); } },
    ], { with: f });
    q.pose(null); q.turn(null); q.walk(up(-0.6, -18.4), { speed: 2.5 }).then(() => q.turn(s));
    await chat(g, 'reason.4', { shots: ['medium'], on: { 'reason.4': () => { q.play('dismiss'); } } });
    await g.use(f, 'Tell her he isn\'t her true love', { text: 'Step closer to Fiona', r: 3 });
    await chat(g, 'reason:5-6', { turn: true, shots: ['over', 'close'], on: { 'reason.5': () => { s.play('hands_out'); } } });

    await film(g, async () => {
      await go(g, q, up(-0.4, -17.8), { max: 1.5, speed: 3 }); q.turn(s, true);
      g.music('none'); f.hold(null, 'handL');
      await talk(g, 'laugh.1', { shots: ['close'] });
      q.turn(at(q.pos[0] + 2, 0), true); g.music('romance_comic', { energy: 0.4 });
      g.cam.frame(q, 'medium', { angle: 0.3 }); await g.say('laugh.2');
      cardShot(g, W); cue(g, W, 2); await beat(g, 1.4);
    });
    each(W.guests, a => { a.turn(s); a.pose('laugh_loop'); }); mood(g, 'cheer', 'guests');
    q.turn(s, true); q.pose('laugh_loop'); s.emote('sad');
    await chat(g, 'laugh.3', { shots: ['medium'], on: { 'laugh.3': () => { q.pose(null); } } });
    q.pose('laugh_loop');
    await here(g, async () => {
      await choose(g, 'The whole cathedral is laughing at you.', [
        { text: 'Keep your eyes on Fiona', me: 'sad', them: 'sad clutch', flag: ['mocked', 'steady'], sound: 'heartbeat', toast: 'Fiona is the only one not laughing.' },
        { text: 'Glare the front pew into silence', me: 'angry flex', them: 'surprise', flag: ['mocked', 'glare'], sound: 'growl', do: () => { each(W.guests, a => { a.pose('cower'); a.emote('fear'); }); mood(g, 'sit', 'guests'); } },
      ], { with: f, id: 'mocked' });
    }, { with: f, cam: pairCam(g, s, f, heading(s.pos, f.pos) + 1.5, { body: 3.5 }) });
    each([...W.guests, q], a => a.pose(null)); mood(g, 'sit', 'guests'); s.emote('sad');
  }),

  scene('sunset', 'I Meant to Show You', [4662, 4716], 'duloc-church', async g => {
    const W = wedding(g, { hero: 'fiona', f: up(1, -18.5), q: up(2.2, -19.8) }), { f, q, b } = W;
    const s = g.add('shrek', up(-2.2, -17)); face(s, f); q.turn(f, true); s.emote('sheepish');
    b.place(up(3.5, -21.5)); b.turn(f, true);
    g.abilities('stroll'); g.music('longing', { energy: 0.3 });
    await chat(g, 'true.1', { turn: true, after: () => { g.cam.frame(s, 'close'); s.play('nod'); return beat(g, 0.9); } });

    // Farquaad puckers up.
    await go(g, q, up(1, -20.6, 0), { max: 1, speed: 3 });
    b.walk(up(5, -22), { speed: 2 }); s.walk(up(-3.5, -17.5), { speed: 2 }).then(() => s.turn(f));
    q.mode = 'fixed'; q.turn(null); q.yaw = 0; q.emote('pucker'); g.music('mischief', { energy: 0.5 });
    let qx = 1, qz = -20.6, want = [1, -20.6];
    await during(g, 'true.2', () => sidestep(g, { at: up(1, -18.5), yaw: PI, lane: 1.3, count: 5, gap: 1.1, warn: 1.0, text: 'Dodge Farquaad\'s pucker with {move}!', label: 'Unkissed', color: '#ff70a0', warnSound: 'kiss', hitSound: 'squeak', missSound: 'whoosh',
      cam: () => cam(g, [3.2, 2.7, -15.8], [1, 1.5, -19.6], 48),
      onWarn: (g, { pos }) => { want = [pos[0], pos[2] - 1.3]; q.play('blow_kiss', { dur: 0.9 }); },
      strike: (g, pos) => { want = [pos[0], pos[2] - 0.6]; q.play('kiss', { dur: 0.7 }); g.after(0.4, () => { want = [want[0], -20.8]; }); },
      onHit: () => { f.emote('disgust'); g.fx('hearts', { pos: f.eye }); }, onDodge: () => f.emote('annoyed'),
      onUpdate: (st, g, dt) => { qx = follow(qx, want[0], 7, dt); qz = follow(qz, want[1], 9, dt); q.pos = [qx, 0.6, qz]; } }), { tail: 8 });
    q.mode = 'walk'; q.emote('annoyed'); q.turn(f); f.emote('neutral');

    // The last of the sun.
    const LIGHT = up(-8, -23.5);
    g.music('longing', { energy: 0.5 });
    g.light('cathedral_dusk', { ambient: { sky: '#9a9cc8', ground: '#5a4858', intensity: 0.95 }, fog: { color: '#504c68', density: 0.005 }, vol: 0.8, bloom: 1.1 }, 5);
    const glow = g.emit('motes_gold', { pos: P(g, LIGHT, 0, 2, 0), size: [3, 4, 3], rate: 2 });
    s.walk(up(-3.8, -19.5), { speed: 2 }).then(() => s.turn(LIGHT));
    await walkTalk(g, [LIGHT], 'true.3', { text: 'Step into the last light of the sun', r: 1.2, on: { 'true.3': () => { f.look([-13, 5, -24]); } } });
    f.look(null);
    await stepTo(g, LIGHT, { face: s });
    await chat(g, 'true.4', { turn: true, shots: ['close'] });

    g.music('resolve', { energy: 0.7 });
    // Back to the tall window, facing the nave.
    const YAW = 1.2; f.turn(null); f.yaw = YAW;
    s.walk(up(-6.5, -19), { speed: 2.5 }).then(() => s.turn(f));
    const back = (d, h = 1.3, look = 1.3) => ({ from: f.at(0.3, h, d), at: f.at(0, look, 0) });
    // Draw the sun down behind the window.
    const top = [-12.3, 6, -25], low = [-12.3, 2.6, -24.6];
    const sun = prop(g, 'sun', 'k_orb', top, [2.6, 2.6, 2.6], { data: { color: 0xff7020 } });
    const o = { text: 'Draw the sun down. Hold {use} or pull down with {move}', label: 'Sunset' };
    await here(g, () => toy(g, 'steady', o, {
      buttons: ['use'], labels: { use: 'Lower' }, state: {},
      update(st, dt, g, i) {
        const on = i.held.use || i.y < -0.3;
        st.p = clamp(st.p + dt / DULOC.sundownSec * (on ? 1 : st.t > DULOC.sundownSec ? 0.6 : 0.08));
        sun.pos = mix3(top, low, st.p); f.fx('magic', 0.1 + st.p * 0.7); f.emote(on ? 'effort' : 'determined');
        if (tick(st, 'k', 0.8) && on) { g.sound('magic_chime', { rate: 1.2 - st.p * 0.5, vol: 0.6 }); g.fx('sparkle', { pos: f.chest, scale: 0.6 + st.p }); }
        if (st.p >= 1) return award(g, 1.5 - st.t / (DULOC.sundownSec * 2));
      },
      bot(st, i) { i.press('use'); },
      draw: (c, w, h, st, g) => slim(c, w, h, st, g, o),
    }), { cam: () => cam(g, [-3.5, 2.2, -21.5], [-11, 3.3, -24.2], 52, { focus: 5, blur: 0.1, fixed: true }) });
    g.removeProp(sun);
    await film(g, async () => {
      cam(g, back(6, 1.2, 1.6).from, back(6, 1.2, 1.6).at, 46, { to: back(5, 1.3, 1.6), dur: 3.4, on: f });
      g.sound('magic_swirl');
      await transform(g, f, 'ogrebride', { kind: 'sunset', dur: 3.4, scale: 1.1 });
      glow.stop(); f.emote('worried');
      gasp(g, W.guests, f); q.emote('shock'); q.play('recoil'); b.play('faint');
      g.cam.cover(W.guests.filter(a => a.pos[0] > 0), { yaw: -2.3, body: 3, fov: 42 }); await beat(g, 1.2);
      s.place(rel(g, f, 0, 2.6, 'back')); face(s, f); s.emote('surprise');
      await talk(g, 'seen.1', { shots: ['medium'] });
      f.emote('smile'); g.cam.frame(f, 'close'); await beat(g, 1);
    });
  }),

  scene('seize', 'Seize Them Both!', [4716, 4744], 'duloc-church/dusk', async g => {
    const s = g.hero('shrek', at(-1, -11.5), { kit: 'ogre' });
    const W = wedding(g, { bride: 'fiona:ogrebride', f: up(-2.5, -17.5), q: up(2, -18), guests: false }), { f, q, b } = W;
    b.remove(); W.cr.place(at(8.6, -9)); W.th.place(at(8.8, -10.4));
    face(s, f); q.turn(f, true); q.emote('disgust');
    g.music('villain', { energy: 0.6 });
    const first = crowd(g, ['guard', 'guard', 'knight'], [at(-11.5, -9), at(11.5, -14), at(0, 2)], { prefix: 'gd', held: 'spear', face: s });
    const takers = crowd(g, 'guard', [up(-11, -22), up(-11, -24)], { prefix: 'tk' });
    await film(g, async () => {
      g.cam.frame(q, 'medium'); await g.say('seize.1');
      g.sound('sword_draw'); g.sound('gasp_crowd'); mood(g, 'idle', 'guests');
      cam(g, [3, 2.4, -16.5], [-1, 1.4, -10], 55);
      each(takers, (a, i) => a.run(rel(g, f, i ? 1 : -1, 0), { speed: 7 }));
      await Promise.all(first.map((a, i) => run(g, a, [at(-4.5, -11), at(2.5, -12.5), at(-0.5, -7.5)][i], { max: 1.8, speed: 8 })));
    });
    each(takers, a => a.remove());
    f.turn(null); f.yaw = 0.3; f.mode = 'fixed';
    seize(g, f, 2, { pose: 'struggle' });
    glide(g, f, [f.pos, up(1, -20.5), HELD], 9, { turn: false, stay: true, ease: 'linear' });
    q.walk(up(2.5, -21), { speed: 2.5 }).then(() => q.turn(s));
    const crown = () => { q.wear('crowned'); g.sound('trumpet'); g.fx('glint', { pos: q.eye }); q.play('fist_pump'); };
    quip(g, 'seize.2'); g.after(2.5, crown);
    const cowed = g.memory.mocked === 'glare';
    if (cowed) g.toast('The guards saw that glare. They come at you warily.', 3);
    await brawl(g, 'Fight your way to Fiona!', at(0, -11), [
      { foes: first.map(a => ({ type: a.who === 'knight' ? 'knight' : 'guard', actor: a, dmgMul: cowed ? 0.7 : 1 })), start: () => { quip(g, 'seize.3'); } },
      { text: 'More guards! Clear the way!', foes: [{ type: 'guard', n: 3 }, { type: 'lancer', n: 1 }], start: () => { quip(g, 'seize.4'); g.sound('trumpet'); } },
    ], { from: [at(0, 6), at(-11.5, -9), at(11.5, -14)], music: 'peril', max: 4, failText: 'The guards overwhelmed you.' });
    await heard(g, 14);
  }),

  scene('gulp', 'I Shall Have...', [4744, 4787], 'duloc-church/dusk', async g => {
    const s = g.hero('shrek', at(-1.5, -9.5, PI), { kit: 'stroll' });
    const f = g.add('fiona:ogrebride', [...HELD, -0.9], { mode: 'fixed' }), q = g.add('farquaad:crowned', up(1.5, -16.6));
    const W = ushers(g); W.cr.place(at(8.6, -9, -1.6)); W.th.place(at(8.8, -10.6, -1.6));
    each(crowd(g, ['guard', 'knight'], [at(-6, -10), at(5.5, -11), at(-5, -13.5), at(1, -3)], { prefix: 'ko', pose: 'knocked_out', solid: false }), (a, i) => { a.yaw = i * 1.9; a.emote('sleep'); });
    seize(g, f, 2, { pose: 'struggle' });
    q.turn(s, true); q.emote('angry');
    g.music('villain', { energy: 0.7 });
    const captor = g.add('captain', s.at(0, 0, -1.4), { id: 'captain' });
    const other = g.add('guard', s.at(1.2, 0, -0.8), { id: 'grip', mode: 'fixed', solid: false, pose: 'push' });
    const grip = g.every(() => { other.pos = s.at(-1.15, 0, -0.5); other.yaw = s.yaw + 0.9; });
    await film(g, async () => { g.cam.cover([s, captor], { yaw: 2.5, body: 4, fov: 45 }); s.emote('angry'); impact(g, s.chest, { sound: 'thud' }); s.pose('held_back'); await beat(g, 0.8); });
    // Over Shrek's shoulder, so the one gloating stays in view.
    const over = (side = 1.8) => () => chase(g, s, { yaw: heading(s.pos, q.pos), side, back: 2.8, up: 2.3, ahead: 4.5, look: 1.6, fov: 42 });
    await during(g, 'threat.1', () => haul(g, captor, [at(-0.8, -12.8)], { text: 'Drag yourself toward Fiona! Tap {use}', label: 'Struggle', button: 'Struggle', pose: 'held_back', other: 'pull', sound: 'clang', gap: 1.3, cam: over() }), { spill: true });
    s.pose('held_back'); s.mode = 'fixed';
    q.turn(null); q.walk(up(2.8, -19), { speed: 2.5 }).then(() => q.turn(f));
    await here(g, () => during(g, 'threat.2', () => scrub(g, { strokes: 20, text: 'Shake off the guards! Shake with {move}', label: 'Break free', button: 'Shake', sound: 'clang', world: true, body: false,
      onStroke: (g, n) => { if (n % 3 === 0) { g.fx('hit', { pos: other.chest }); other.play('hit', { dur: 0.3 }); } } }), { tail: 8 }),
      { face: f, cam: () => chase(g, s, { yaw: heading(s.pos, f.pos), side: 1.6, back: 2.8, up: 2.4, ahead: 6, look: 1.7, fov: 40 }) });
    grip(); other.mode = 'walk';
    await film(g, async () => {
      cam(g, [3, 2.2, -15], [-0.8, 1.5, -12.8], 50);
      s.pose(null); s.play('shake_off'); g.sound('roar_small');
      fling(g, other, at(-5.5, -11.5), { dur: 0.8, h: 1.5 }); await fling(g, captor, at(2.5, -9), { dur: 0.8, h: 1.5 });
      other.solid = captor.solid = false;
    });

    // Remember the whistle.
    await go(g, q, up(0.8, -16.8), { max: 1.5, speed: 3.5 });
    q.turn(s, true); s.turn(q, true);
    await here(g, () => during(g, 'threat.3', () => g.games.charge({ rounds: 3, rate: 0.6, fit: false, text: 'Fill your lungs and whistle for Dragon! Hold {use} and let go', label: 'Whistle', button: 'Whistle', sound: 'whistle',
      onUpdate: st => { s.emote(st.v > 0.2 ? 'pucker' : 'determined'); if (st.v > 0.2 && !s.act) s.play('whistle', { dur: 1.5 }); } }), { tail: 8 }),
      { with: q, cam: () => g.cam.cover([s, q], { yaw: heading(s.pos, q.pos) + 1.9, body: 3.5, fov: 44 }) });
    s.play('whistle', { dur: 1.5 });

    const D = beast(g, [0, 5, -34, 0], { pose: 'fly', visible: false });
    const d = g.add('donkey', D.pos); mount(d, D);
    await film(g, async () => {
      g.music('none'); g.sound('dragon_roar'); g.shake(0.4);
      q.turn(WINDOW); q.emote('shock'); g.cam.frame(q, 'close'); await beat(g, 0.7);
      // Farquaad's end happens out of focus, behind Shrek's shoulder.
      s.place(at(2.6, -12.4, 0.2)); s.emote('smug');
      q.place(up(-1, -18, PI));
      cam(g, [2.6, 2.0, -9.4], [0.4, 3.6, -20], 55, { focus: 3, blur: 1.6, fixed: true });
      D.show(true); g.prop('glass').smash({ dir: [0, 0.2, 1], force: 2, life: 2.5, pieces: 40 });
      g.fx('glass_break', { pos: WINDOW, scale: 4, dir: [0, 0, 1] }); g.fx('debris', { pos: WINDOW, scale: 3 }); g.shake(0.8); g.sound('wings');
      await fly(g, D, up(-3.5, -23.5), { dur: 1.1, ease: 'out', yaw: 0.4 });
      D.pose(null); D.play('touchdown', { dur: 0.8 }); impact(g, D, { sound: 'land_heavy', fx: 'dust', scale: 4, shake: 0.6 });
      D.look(q); D.data.gap = 1; D.play('snatch', { dur: 0.9 }); q.play('startle');
      await beat(g, 0.45);
      q.show(false); g.sound('chomp'); s.emote('pain'); s.play('recoil', { dur: 0.6 });
      D.look(null); delete D.data.gap; D.play('gulp', { dur: 1.4 }); g.after(0.5, () => g.sound('gulp'));
      await beat(g, 1.2);
      g.sound('gasp_crowd');
      // Everyone else remembers somewhere they ought to be.
      g.cue('crowd', { id: 'guests', show: false });
      for (const a of [...g.actors.values()]) if (/^(ko|grip|captain)/.test(a.id)) a.remove();
      for (const a of [...g.actors.values()]) if (/^hold_/.test(a.id)) a.remove();
      q.remove(); f.pose(null); f.mode = 'walk'; f.place(up(5, -19)); f.turn(D, true); f.emote('shock');
      D.place(LAIR); D.data.wings = 0.3; s.place(up(2.5, -16.8)); s.turn(D, true); s.emote('grin');
      g.music('triumph', { energy: 0.6 });
      D.play('roar'); g.sound('dragon_roar');
      cam(g, [5, 2.4, -12], [-4.5, 4.5, -23], 52);
      await hop(g, d, PERCH, { h: 1.5, dur: 0.9 }); d.pose(null); d.turn(PERCH[3], true);
      D.data.wings = 0.15; hang(D, d);
      riderCam(g, D, d);
    });
    s.mode = 'walk';
    // Donkey takes the floor.
    g.become(d, { control: 'none' }); riderCam(g, D, d);
    await perform(g, 'gulp.1', { actor: d, bpm: 116, actions: ['use', 'hit'], labels: { use: 'Bray', hit: 'Snarl' }, moves: ['bray', 'rear'], sound: 'drum', text: 'Nobody move! Put on a show on the beat',
      onBeat: (g, i, hit) => { if (hit && i % 4 === 1) { D.play(i % 8 === 1 ? 'roar' : 'wing_gust', { dur: 1.2 }); g.sound(i % 8 === 1 ? 'dragon_growl' : 'wings'); g.shake(0.2); } } });
    await film(g, async () => {
      delete D.data.head; D.look(null);
      cam(g, [3.5, 2.5, -15], [-3.5, 3.2, -21.5], 50);
      D.play('cough', { dur: 1.2 }); await beat(g, 0.6); g.sound('burp', { rate: 0.6 }); g.sound('spit');
      const from = D.muzzle.tip, to = up(-1.8, -17.6);
      const c = prop(g, 'crown', 'dl_crown', from, [0.4, 0.3, 0.4], { scale: 1.8 });
      c.to({ rot: [6, 3, 0] }, 0.9);
      await g.arc(c, to, 0.9, { height: 2 });
      c.rot = [0.2, 1, 0.3]; g.sound('clang'); g.fx('sparks', { pos: to });
      cam(g, [-0.4, 1.4, -16.4], [-1.6, 0.8, -17.4], 40, { focus: 1.8, fixed: true });
      await g.arc(c, up(-1.5, -17.2), 0.35, { height: 0.3 }); g.sound('coins'); await beat(g, 0.6);
      hang(D, d); riderCam(g, D, d); await g.say('gulp.2');
      g.music('tender', { energy: 0.3 });
      d.play('nod'); await g.say('gulp.3');
    });
  }),

  scene('love', 'Three Words', [4787, 4814], 'duloc-church/after', async g => {
    g.prop('glass').show(false);
    const s = g.hero('shrek', at(-1.5, -11, 2.6), { kit: 'stroll', cam: { stroll: true } });
    const f = g.add('fiona:ogrebride', up(2, -19.5)); f.turn(s, true); f.emote('smile');
    const D = beast(g, up(-8, -26.5, 0.6)), d = g.add('donkey', up(-5.5, -19.5)); d.turn(f, true); D.data.lean = 0; D.look(f);
    const W = ushers(g);
    const crown = prop(g, 'crown', 'dl_crown', up(-1.5, -17.2), [0.4, 0.3, 0.4], { scale: 1.8 }); crown.rot = [0.2, 1, 0.3];
    g.music('tender', { energy: 0.4 });
    gag(g, up(-1.5, -17.2), 'Kick the crown away', () => { g.arc(crown, up(-9, -27), 1, { height: 2.5 }).then(() => { g.sound('clang'); g.removeProp(crown); }); }, { anim: 'kick', sound: 'clang', r: 1.6, toast: 'Long live nobody in particular.' });
    g.secret('veil', at(-8, -12), 'A scrap of lace from Fiona\'s veil');

    await during(g, 'love:1-2', async () => { g.sys.speedMul = 0.8; await g.reach(f, { text: 'Go to Fiona', r: 1.6 }); g.sys.speedMul = 1; });
    await Promise.all([go(g, s, up(-0.8, -19.5), { max: 2.5, avoid: false }), go(g, f, KISS, { max: 2.5 })]);
    face(s, f);
    if (g.memory.supper === 'shared') { f.emote('love'); g.toast('Fiona reaches for your hand first. She remembers that last skewer.', 3); }
    else if (g.memory.mocked === 'steady') { f.emote('love'); g.toast('You never looked away while they laughed. Fiona noticed.', 3); }
    await here(g, () => hold(g, 'Take Fiona\'s hand', { hold: g.memory.supper === 'shared' ? 0.6 : 1.1, during: v => {
      const m = mix3(s.at(0.3, 1.1, 0.5), f.at(-0.3, 1.1, 0.4), 0.5);
      s.reach = { handR: mix3(s.at(0.5, 1, 0.3), m, v) }; f.reach = { handL: mix3(f.at(-0.4, 0.9, 0.2), m, v) }; s.emote(v > 0.5 ? 'love' : 'sheepish');
    } }), { with: f, cam: pairCam(g, s, f, 0.4, { body: 4 }) });
    s.reach = f.reach = {}; g.sound('heartbeat');
    await film(g, async () => {
      await talk(g, 'love:3-6', { shots: ['close', 'close', 'medium', 'close'] });
      f.fx('blush', 0.6); W.th.fx('tears', 1); W.th.emote('cry');
      cardShot(g, W); cue(g, W, 3); W.th.play('wipe_face');
      await g.say('love.7');
      g.cam.frame(s, 'two', { with: f });
    });
    await here(g, () => hold(g, 'Lean in for the kiss', { hold: 1.2, during: v => { s.emote(v > 0.5 ? 'pucker' : 'love'); f.emote(v > 0.5 ? 'pucker' : 'love'); } }), { with: f, cam: pairCam(g, s, f, 0, { body: 3 }) });
    await film(g, async () => {
      cam(g, [-0.8, 2.3, -16.4], [0.2, 2.3, -19.5], 40, { to: { from: [1.2, 2.3, -16.6] }, dur: 3.5, on: [s, f] });
      await kiss(g, s, f, { gap: 1.15, hold: 0.8 });
      g.sound('magic_chime'); g.fx('magic_burst', { pos: mix3(s.eye, f.eye, 0.5), scale: 1.5 }); f.fx('magic', 0.6);
      await beat(g, 0.8);
    });
  }),

  scene('spell', 'What Love Holds True', [4814, 4885], 'duloc-church/after', async g => {
    g.prop('glass').show(false);
    const C = up(1, -19.5);
    const s = g.hero('shrek', up(-1.2, -19.5), { control: 'none' }), f = g.add('fiona:ogrebride', C); face(s, f);
    const D = beast(g, up(-8, -26.5, 0.6)), d = g.add('donkey', up(-5.5, -20.5)); d.turn(f, true); D.data.lean = 0; D.look(f);
    const W = ushers(g);
    g.music('resolve', { energy: 0.8 }); g.ambience('magic');
    g.light('magic', { bloom: 0.8, glow: 0.8, vol: 0.5, fog: { density: 0.005 }, ambient: 0.8, exposure: 0.9 }, 3);
    s.walk(up(-3.5, -21), { speed: 2.5 }).then(() => s.turn(C, true));
    const M = await swirl(g, f, s, 'spell');
    await film(g, async () => {
      cam(g, [4.5, 2, -11.5], P(g, C, 0, 3.4, 0), 52);
      f.play('transform', { dur: 1.6 }); g.sound('transform'); await beat(g, 0.8);
      g.flash(0.9); g.fx('magic_burst', { pos: f.chest, scale: 3 }); g.fx('shockwave', { pos: C, scale: 5 }); g.shake(0.4);
      M.end(); g.grade({ glow: 0 });
      g.emit('motes_gold', { pos: P(g, C, 0, 3, 0), size: [12, 6, 12], rate: 1.5 });
      g.light('cathedral_dusk', g.set.env, 3); g.music('none');
      const y0 = f.pos[1];
      await g.tween(1.6, u => { f.pos = [C[0], mix(y0, C[1], u), C[2]]; }, 'inOut');
      f.fx('magic', 0); f.yaw = -PI / 2; f.pose('kneel'); f.emote('sleep');
      g.fx('sparkle', { pos: f.chest, scale: 2 });
      await beat(g, 0.8);
    });
    g.control = 'walk'; g.abilities('stroll');
    await g.use(f, 'Help Fiona up', { text: 'Go to Fiona', r: 2.2 });
    await film(g, async () => {
      await go(g, s, up(-1.1, -19.5), { max: 2 }); face(s, f);
      g.music('tender', { energy: 0.4 });
      g.cam.cover([s, f], { yaw: 0.3, body: 5, fov: 42 }); await g.say('form.1');
      f.pose(null); f.mode = 'walk'; f.play('get_up', { dur: 1 }); f.emote('confused'); await beat(g, 0.8);
      await talk(g, 'form:2-3', { shots: ['close', 'close'], on: { 'form.3+': () => { f.emote('love'); g.cam.frame(f, 'close'); return beat(g, 1.2); } } });
      g.music('triumph', { energy: 0.6 });
      D.emote('love'); D.play('purr'); g.sound('dragon_purr');
      g.cam.frame(d, 'two', { with: D }); await g.say('form.4');
      cheer(g, [W.cr, W.th]); W.card.say(1);
      g.fx('confetti', { pos: P(g, C, 0, 4, 0), scale: 3 }); g.emit('falling_petals', { pos: P(g, C, 0, 4, 0), size: [10, 6, 10] });
      kiss(g, s, f, { gap: 1.15, hold: 0.4 });
      await reveal(g, [3, 2.5, -13], [2, 6, 4], [0, 3, -20], 3.5, { fov: 50 });
      await g.fadeOut(1);
    });
  }),
]);
