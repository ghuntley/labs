import lines from './lines/objection.js';
import { P, approach, award, banter, beat, chapter, chat, clamp, during, face, film, follow, gag, gasp, go, heading, heard, here, hop, impact, mix, mix3, mount, open, perform, pluck, press, prop, quip, reveal, scene, stepTo, talk, toy, walkTalk } from '../swamp/kit/index.js';
import { DULOC, at, cam, cardShot, cue, dragon, fly, mood, wedding } from './common.js';

const PI = Math.PI;
// The window east of the cathedral doors. Shrek stands side-on to it so the camera sees both.
const WIN = [6.5, 5, -61.8], UNDER = at(8.8, -58.6, -PI / 2), HELD = [7.4, 0.7, -58.6];
const riders = (g, D) => { const s = g.hero('shrek', D.pos, { control: 'none' }), d = g.add('donkey', D.pos); mount(s, D); mount(d, D, { socket: 'seat2' }); return { s, d }; };
// Side-on to the wall, rising with Donkey, so he shows against the stone beside the window.
function tossCam(g, d) {
  let y = d.pos[1];
  return g.cam.drive((c, dt) => {
    y = follow(y, d.pos[1], 5, dt); const u = clamp((y - HELD[1]) / (DULOC.tossHeightM - HELD[1]));
    c.pos = [3.6, 1.8 + u * 1.4, -54.6]; c.look = [mix(7.9, 7.2, u), mix(1.7, 3.3, u), -59.2]; c.fov = 48; c.roll = 0;
  }, { blur: 0.2 });
}
const rideCam = (g, D) => g.cam.drive(c => { c.pos = D.at(3.5, 7.4, 3.5); c.look = D.at(0, 6, -0.2); c.fov = 45; c.roll = 0; }, { blur: 0.2 });

// Keep tossing Donkey up to the window. He reports only while he is high enough to see in.
function juggle(g, s, d, spec) {
  const top = DULOC.tossHeightM, G_ = DULOC.tossGravity, lift = Math.sqrt(2 * G_ * (top - HELD[1]));
  let seen = 0;
  const b = banter(g, spec, { gap: 0.2, hold: (i, id) => g.lines[id].who === 'donkey' && seen <= 0 });
  const o = { text: 'Toss Donkey up to the window! Hold {use} and let go', label: 'Toss' };
  const r = toy(g, 'charge', o, {
    buttons: ['use'], labels: { use: 'Toss' }, state: { v: 0, y: HELD[1], vy: 0, air: false, wait: 0, n: 0 },
    update(st, dt, g, i) {
      seen -= dt;
      if (st.air) {
        // He hangs at the top long enough to report.
        const hang = g.line?.by === d && st.vy < 1 && st.y > top - 1.3;
        st.vy = hang ? Math.max(st.vy - G_ * DULOC.tossHang * dt, -0.4) : st.vy - G_ * dt; st.y += st.vy * dt;
        if (st.y > top - 1.2) seen = 1.2;
        if (st.y <= HELD[1]) { st.air = false; st.y = HELD[1]; st.v = 0; d.pose(null); g.sound('thud', { vol: 0.6 }); }
      } else {
        st.wait += dt;
        const on = i.held.use || i.y > 0.3;
        if (on) st.v = Math.min(1, st.v + DULOC.tossChargePerSec * dt);
        const auto = st.wait > DULOC.tossWaitSec * (st.n ? 0.6 : 1.5);
        if ((!on && st.v > 0.05) || st.v >= 1 || auto) {
          // Even a feeble toss gets him most of the way; later ones need less wind-up.
          const k = auto ? 0.9 : clamp(0.55 + st.v * 0.7);
          if (k < 0.95) st.misses++;
          st.vy = lift * Math.max(k, 0.85); st.air = true; st.wait = 0; st.n++;
          s.play('toss', { dur: 0.6 }); d.pose('fall'); g.sound('whoosh');
          st.text = 'Keep him up there! Hold {use} and let go';
        }
      }
      const u = clamp((st.y - HELD[1]) / (top - HELD[1]));
      d.pos = [mix(HELD[0], WIN[0], u), st.y + (st.air ? 0 : st.v * -0.3), mix(HELD[2], WIN[2] + 2.2, u)];
      d.yaw = mix(1.0, -1.9, u); d.pitch = st.air ? -st.vy * 0.03 : 0;
      s.reach = st.air ? {} : { handL: d.at(0.3, 0.5, 0.2), handR: d.at(-0.3, 0.5, 0.2) };
      st.p = b.p;
      st.bars = [{ label: 'Toss', v: st.air ? u : st.v, lo: 0.6, hi: 1 }, { label: 'Peeking', v: b.p }];
      if (b.done && !st.air) return award(g, 1 - st.misses * 0.15);
    },
    bot(st, i) { if (!st.air && st.v < 0.7) i.press('use'); else i.release('use'); },
  });
  return r.then(async v => { b.free(); d.pitch = 0; d.pose(null); s.reach = {}; await b.wait(10); return v; });
}

export default chapter('objection', lines, 'shrek donkey dragon fiona:bride farquaad:groom bishop crier thelonius villager:townsman villagerf:townswoman villagerf:fan', [
  scene('fly', 'Now This Is Travelling', [4496, 4525], 'duloc-sky', async g => {
    const R = g.set.layout.route, D = dragon(g, [...R[0], PI], { pose: 'fly' });
    const { s, d } = riders(g, D);
    open(g, 'flight');
    for (let i = 0; i < 10; i++) prop(g, 'cloud' + i, 'dl_cloud', [(i % 2 ? 1 : -1) * (60 + (i * 37) % 80), 70 + (i * 13) % 40, 280 - i * 65], [20, 8, 12], { scale: 2 + (i % 3) });
    await film(g, async () => {
      fly(g, D, mix3(R[0], R[1], 0.4), { dur: 4, ease: 'linear' });
      rideCam(g, D); g.sound('wings');
      await g.say('fly.1');
    });
    const path = [[...D.pos], ...R.slice(1)];
    const obstacles = [], pickups = [];
    for (let i = 1; i < 12; i++) {
      const x = [0.6, -0.6, 0, 0.7, -0.5][i % 5], y = [-0.3, 0.4, 0.1][i % 3];
      obstacles.push({ at: i / 12.5, x, y, model: i % 3 ? 'dl_balloon' : 'dl_spire' });
      pickups.push({ at: i / 12.5 + 0.04, x: -x, y: -y * 0.5 });
    }
    await g.games.course({ path, mode: 'fly', rail: true, stay: true, speed: DULOC.flightMps, width: 14, height: 8, obstacles, pickups, pickup: 'k_ring', ow: 3.5,
      text: 'Fly to DuLoc! Steer with {move}, {roar} to speed up', label: 'DuLoc', cam: { back: 24, up: 11, fov: 60 },
      events: [{ at: 0.45, do: () => quip(g, 'fly.2') }, { at: 0.1, do: () => g.sound('wings') }, { at: 0.8, do: () => { g.sound('dragon_roar'); D.play('roar'); } }],
      onHit: () => { d.play('startle'); s.play('hit'); } });
    await heard(g);
    D.pose('glide');
    await film(g, () => reveal(g, P(g, D, 22, 12, 34), P(g, D, 14, 14, 18), [0, 70, -560], 2.5, { fov: 50 }));
  }),

  scene('altar', 'Skip to the Vows', [4525, 4544], 'duloc-church', async g => {
    const W = wedding(g, { hero: 'fiona', f: [-0.8, 0.6, -18.6], bouquet: true }), { f, q, b } = W;
    f.turn(b, true); q.turn(b, true); f.emote('worried');
    g.music('wedding', { energy: 0.4 });
    await film(g, async () => { cardShot(g, W); cue(g, W, 0); g.sound('cloth'); await beat(g, 1.5); });
    // Fiona hurries the bishop through his book.
    await here(g, () => during(g, 'altar.1', () => pluck(g, { n: 6, every: 1.0, world: b.at(0.2, 1.2, 0.4), body: false, sound: 'page_turn', text: 'Flip ahead in the bishop\'s book! Press {use}', label: 'Pages skipped', button: 'Flip',
      onPluck: (g, k) => { f.play('use', { dur: 0.5, upper: true }); g.fx('paper', { pos: b.at(0.2, 1.3, 0.45), scale: 0.4 }); b.emote('surprise'); if (k === 3) { f.look([-12, 8, -16]); g.after(0.8, () => f.look(b)); } if (k === 5) q.look(f); } })),
      { face: b, cam: () => g.cam.cover([f, b], { yaw: -1.2, body: 3.5 }) });
    f.look(null);
    await g.use(b, 'Interrupt the bishop', { text: 'Hurry the ceremony along', r: 4 });
    await chat(g, 'altar:2-3', { turn: true });
  }),

  scene('land', 'Wait for Your Cue', [4544, 4582], 'duloc-town/dusk', async g => {
    g.prop('gate').set({ state: 1 });
    const D = dragon(g, [0, 16, 0, PI], { pose: 'fly' });
    const { s, d } = riders(g, D);
    g.music('flight', { energy: 0.8 });
    await film(g, async () => {
      cam(g, [9, 4, -46], [0, 8, -22], 60);
      g.sound('wings'); g.sound('dragon_roar');
      await fly(g, D, [0, 0, -24], { dur: 2.4, ease: 'out' });
      D.pose(null); D.play('touchdown'); impact(g, D, { sound: 'land_heavy', fx: 'dust', scale: 5, shake: 0.7 });
      await Promise.all([hop(g, s, at(-4, -34), { h: 1.5, dur: 0.9 }), hop(g, d, at(4, -35), { h: 1.5, dur: 1 })]);
      s.pose(null); d.pose(null); d.turn(D, true); D.look(d);
      g.cam.frame(d, 'two', { with: D });
      await g.say('land.1');
      D.look(null); D.play('takeoff'); g.sound('wings');
      cam(g, [8, 2, -46], D, 60);
      await fly(g, D, [-40, 50, -90], { dur: 2.2, ease: 'in' }); D.remove();
    });
    g.control = 'walk'; g.music('suspense', { energy: 0.5 });
    g.secret('invite', at(-12, -40), 'A gilded wedding invitation');
    gag(g, at(10, -40), 'Admire the wedding bunting', () => s.play('scoff'), { sound: 'cloth', toast: 'Every flag has his face on it.' });
    // Donkey plants himself in the way each time Shrek tries to get past.
    await walkTalk(g, [at(-2, -42)], 'wait.1', { with: [d], text: 'Head for the cathedral', r: 2 });
    await during(g, 'wait.2', async (g, b) => {
      g.sys.walkOnly = true;
      for (const [i, side] of [1, -1].entries()) {
        const block = [clamp(s.pos[0], -6, 6), 0, Math.max(-50, s.pos[2] - 2.6)];
        d.turn(null); d.run(block, { speed: 6 }).then(() => { d.turn(s); d.play(i ? 'rear' : 'hop'); });
        await g.until(() => b.p > 0.15 + i * 0.4 || b.done, 4);
        await g.reach([block[0] + side * 5, 0, block[2] - 2], { text: i ? 'Try going round the other way' : 'Get past Donkey', r: 1.8 });
        if (b.done) break;
      }
      g.sys.walkOnly = false;
    }, { tail: 8 });
    await approach(g, s, d, 2.6, { now: true });
    await chat(g, 'wait.3', { turn: true, shots: ['medium'] });
    await here(g, async () => {
      const asked = id => g.until(() => g.line?.id === id && g.line.t > g.line.dur * 0.6, 6);
      quip(g, 'pep.1'); await asked('pep.1');
      await press(g, '"Aye."'); await heard(g); quip(g, 'pep.2'); quip(g, 'pep.3');
      await asked('pep.3');
      await press(g, '"Aye!"'); s.play('fist_pump'); await heard(g); await g.say('pep.4');
    }, { with: d });
    d.pose('dance');
    await here(g, () => perform(g, 'pep:5-6', { actor: d, music: 'romance_comic', actions: ['use', 'hit'], labels: { use: 'Nod', hit: 'Groan' }, moves: ['hop', 'bray', 'rear'], text: 'Put up with Donkey\'s serenade',
      onBeat: (g, i, hit) => { if (hit && i % 4 === 2) s.play('facepalm', { dur: 0.8 }); } }), { with: d, cam: () => g.cam.cover([s, d], { yaw: heading(s.pos, d.pos) + 1.4, body: 4, fov: 42 }) });
    d.pose(null); g.music('suspense', { energy: 0.6 });
    await chat(g, 'pep.7', { turn: true, shots: ['medium'] });
  }),

  scene('toss', 'What Can You See?', [4582, 4599], 'duloc-town/dusk', async g => {
    g.prop('gate').set({ state: 1 });
    const s = g.hero('shrek', at(4, -52, 2.6)), d = g.add('donkey', at(6, -53, 2.6));
    // The bishop's voice carries out through the glass.
    g.add('bishop', [0, 0, -70], { mode: 'fixed', visible: false, solid: false });
    g.music('suspense', { energy: 0.7 });
    quip(g, 'toss.1');
    d.run(at(7.2, -58.6), { speed: 5 });
    await g.use(UNDER, 'Lift Donkey', { text: 'Find a window to peek through', r: 3 });
    await Promise.all([stepTo(g, UNDER), go(g, d, at(7.2, -58.6), { max: 2, run: true })]);
    d.mode = 'fixed'; d.turn(null); d.pos = [...HELD]; s.pose('carry');
    await here(g, async () => { await juggle(g, s, d, 'toss:2-6'); }, { face: at(0, -58.6), cam: () => tossCam(g, d) });
    s.pose(null); d.mode = 'walk'; d.place(at(6.8, -58)); d.turn(s, true);
    await chat(g, 'toss.7', { shots: ['close'] });
    await g.reach('church', { text: 'Storm the cathedral!', r: 3 });
  }),

  scene('aisle', 'I Object!', [4599, 4631], 'duloc-church', async g => {
    const s = g.hero('shrek', 'doors', { cam: { stroll: true } }), W = wedding(g), { f, q, b } = W;
    g.music('none');
    await film(g, async () => {
      g.sound('door_burst'); g.shake(0.5); g.fx('dust', { pos: [0, 3, 30], scale: 4 });
      cam(g, [1.2, 1.4, 22.5], [0, 1.8, 28], 45, { on: s });
      await g.say('object.1');
      gasp(g, W.guests, s); mood(g, 'idle', 'guests');
      f.turn(s, true); q.turn(s, true); b.turn(s, true);
      await talk(g, 'object:2-3', { shots: ['close', 'medium'] });
    });
    g.music('mischief', { energy: 0.3 });
    await walkTalk(g, [at(0, 14)], 'aisle.1', { text: 'Walk down the aisle' });
    await walkTalk(g, [at(-0.8, -11.5)], 'aisle:2-3', { text: 'Walk up to the altar', r: 2, on: { 'aisle.3': () => { f.turn(null); f.walk(at(0.6, -14), { speed: 1.6 }); } } });
    await film(g, async () => {
      await Promise.all([go(g, f, at(0.6, -14), { max: 3, speed: 3 }), go(g, s, at(-0.8, -12.4), { max: 3, speed: 3 })]); face(s, f);
      await talk(g, 'talk:1-2', { turn: true, shots: ['over', 'medium'] });
    });
    f.turn(null); f.walk([-2.5, 0.6, -18.5], { speed: 1.2 });
    await during(g, 'talk.3', () => g.reach(f, { text: 'Don\'t let her walk away', r: 1.5 }), { tail: 8 });
    await film(g, async () => { f.stop(); f.turn(q); g.cam.frame(s, 'close'); await beat(g, 1); });
  }),
]);
