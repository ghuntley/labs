import lines from './lines/mob.js';
import { NIGHT } from './sets/home.js';
import { SWAMP, clearAway, lens, on, tall, tmp, tool } from './common.js';
import { turn } from '../../engine/math.js';
import { ahead, award, back, beat, burst, chapter, choose, clamp, creep, crowd, draw, during, each, face, film, follow, follow3, frameAll, frameOn, gag, gasp, go, grip, ground, heading, heard, here, hold, idle, lamp, makeWay, mash, mix3, near, offset, open, press, quip, scene, staged, talk, talkLen, tick, timing, toy, track } from './kit/index.js';

// The mob huddles in front of the house facing north (-Z). Shrek comes up behind them from the south.
const [CX, CZ] = NIGHT.at, PI = Math.PI;
const W = (x, y, z) => [CX + x, y, CZ + z];
const at = (g, x, z, yaw = PI) => [...ground(g, CX + x, CZ + z, 0), yaw];

const TORCH = { preset: 'side', angle: 68, elevation: 0, color: '#ffc458' };
const UNDER = { preset: 'under', angle: 62, elevation: -20, color: '#ffc050' };
const MOON = { preset: 'side', angle: 62, elevation: 40, color: '#8aa8e8', rimColor: '#b8ccf0' };
const MOONLIT = { sun: { elevation: 55, azimuth: 150, intensity: 1.7, color: '#90a8d8' }, ambient: { sky: '#3e4e6c', ground: '#161a20', intensity: 0.5 }, sat: 0.8, grade: { gain: [0.9, 1, 1.14] } };

// [x, z, who, held] as they gather.
const MOB = [
  [0, 0, 'villager', 'torch'], [-0.85, 0.3, 'villager:farmer', 'pitchfork'], [0.9, 0.35, 'villager:old', 'axe'],
  [-0.4, 1.15, 'villager:townsman', 'torch'], [0.5, 1.25, 'villager', 'axe'], [-1.6, 1.0, 'villagerf', 'torch'], [1.7, 1.15, 'villager:farmer', 'torch'],
  [-1.2, 2.0, 'villager', 'pitchfork'], [1.3, 2.1, 'villager:old', null], [0.05, 2.15, 'villager:farmer', 'torch'],
  [-2.3, 1.9, 'villager:old', 'pitchfork'], [2.4, 2.0, 'villager', 'pitchfork'], [-0.7, 3.0, 'villager', null], [0.9, 3.0, 'villager:townsman', 'torch'],
];
// Where Shrek stands once he has joined them, and the crowd pressed together in front of him.
const STAND = [0, 3.9];
const FACING = [[-0.15, 1.75], [-1.0, 1.95], [0.75, 1.9], [-0.55, 1.0], [0.35, 1.05], [-1.8, 1.4], [1.6, 1.35], [-1.35, 0.5], [1.2, 0.45], [-0.1, 0.2], [-2.3, 0.5], [2.3, 0.6], [-0.8, -0.4], [0.7, -0.4]];

function gather(g, facing = false) {
  const spots = MOB.map((m, i) => (facing ? at(g, ...FACING[i], 0) : at(g, m[0], m[1], PI + ((i * 7) % 5 - 2) * 0.12)));
  const mob = crowd(g, MOB.map(m => m[2]), spots, { ids: MOB.map((_, i) => 'v' + i), held: MOB.map(m => m[3]), seed: 23 });
  const fires = new Map();
  const light = a => fires.set(a, g.emit('torch', { actor: a, socket: 'handR', up: 1.7, scale: SWAMP.torchScale, light: false }));
  mob.forEach(a => { a.data.calm = true; a.data.lit = false; if (a.held.handR === 'torch') light(a); });
  // Two warm pools stand in for the light of all the torches.
  const glows = [lamp(g, { at: W(-1.2, 2.3, 0.6), color: '#ffb050', intensity: SWAMP.mobGlow, range: 9, flicker: 0.7, halo: 0.15 }), lamp(g, { at: W(1.6, 2.1, 1.8), color: '#ffa848', intensity: SWAMP.mobGlow * 0.8, range: 8, flicker: 0.7, halo: 0.15 })];
  const snuff = (a, quiet) => { const f = fires.get(a); if (!f) return; f.stop(); fires.delete(a); if (!quiet) g.fx('snuff', { pos: a.at(0.27, 1.75, 0.3), scale: 0.7 }); };
  const douse = quiet => {
    let i = 0;
    for (const a of [...fires.keys()].sort((p, q) => q.pos[2] - p.pos[2])) { if (quiet) snuff(a, true); else g.after(SWAMP.douseStepSec * i++, () => snuff(a)); }
    for (const l of glows) l.to(0, quiet ? 0 : 0.35);
    g.cue('shotLight', { mood: 'moon' }); g.cam.light(MOON, undefined, true);
    g.light('swamp_night', MOONLIT, quiet ? 0 : 0.5);
  };
  const form = (list, face) => each(mob, (a, i) => { if (!list[i]) return; a.place(at(g, list[i][0], list[i][1], list[i][2] ?? PI)); if (face) { a.turn(face, true); a.look(face); } });
  g.cam.light(TORCH, undefined, true);
  return { mob, fires, glows, light, snuff, douse, form };
}

const FEAR = ['shiver', 'nervous', 'shiver', 'idle', 'nervous', 'shiver'];
const cower = (list, s) => each(list, (a, i) => { a.turn(s, true); a.look(s); a.emote(i % 3 === 1 ? 'shock' : 'fear'); a.pose(i === 3 || i === 8 ? 'cower' : FEAR[i % FEAR.length]); });

// A shot of Shrek from among the mob. `fore` puts one villager's head and shoulder in the near corner (side 1: right).
function onShrek(g, M, s, size, o = {}) {
  const { ang = 0.4, fore, side = 1, ...rest } = o;
  frameOn(g, s, size, { ang, fixed: true, ...(fore !== undefined ? { lift: -0.5, zoom: 1.12 } : {}), ...rest });
  const c = g.cam.pos, l = g.cam.look, yaw = heading(c, l);
  const f = fore !== undefined && !tall(g) ? M.mob[fore] : null;
  if (f) {
    const d = Math.hypot(l[0] - c[0], l[2] - c[2]), z = d * 0.62, half = z * Math.tan(g.cam.fov / 114.6) * 1.78;
    const p = offset(c, yaw, side * (half - 0.02), 0, z);
    f.place(ground(g, p[0], p[2], f.pos[1])); f.turn(s, true); f.pose(null); f.halt();
  }
  makeWay(g, M.mob, { keep: [s, f], face: s, width: 0.6 });
}
// The mob seen past Shrek's shoulder. side 1 keeps Shrek on the left edge of the frame.
function pastShrek(g, M, s, o = {}) {
  const side = o.side ?? 1, fov = o.fov ?? 30, back = o.back ?? 2.0, far = o.far ?? 2.6, aim = -side * (o.aim ?? 0.2);
  const look = s.at(aim, o.look ?? 1.5, far);
  // Stand off to the side far enough that only his near shoulder cuts into the frame.
  const half = Math.atan(Math.tan(fov / 114.6) * 1.78), L = back + far;
  let off = 1.2;
  for (let i = 0; i < 24; i++) { off = 0.6 + i * 0.08; const axis = Math.atan2(off - aim * side, L), edge = Math.atan2(off, back) - Math.asin(Math.min(1, 0.5 / Math.hypot(off, back))); if (edge - axis > half * (o.edge ?? 0.62)) break; }
  const from = tall(g) ? s.at(side * 0.9, 2.5, -back) : s.at(side * off, o.up ?? 1.95, -back);
  return lens(g, from, look, fov, { on: o.on || M.mob[0], hold: false, subject: o.who || M.mob.slice(0, 3), wide: 2.4, back: 1.3, blur: 0.4, push: o.push, dur: o.dur, light: o.light, kind: 'over' });
}
// A composed shot in the clearing's own frame.
const view = (g, from, look, fov, o = {}) => lens(g, W(...from), W(...look), fov, { hold: false, ...o });

// Prowl along the front of the mob and put the frighteners on one villager after another.
async function prowl(g, M, s, marks, talk) {
  const need = marks.length, half = SWAMP.prowlHalfM, z0 = STAND[1];
  const targets = marks.map(([i, x]) => ({ a: M.mob[i], x, done: false }));
  for (const t of targets) { t.a.place(at(g, t.x, z0 - 1.75, 0)); t.a.turn(s, true); }
  s.mode = 'fixed'; s.turn(null); s.place(at(g, 0, z0)); s.data.still = true;
  const moves = [
    () => { s.reach = { handR: s.at(0.5, 1.85, 0.55), handL: s.at(-0.5, 1.85, 0.55) }; s.emote('grin'); },
    () => { s.reach = {}; s.play('taunt', { upper: true, dur: 1.2 }); },
    () => { s.reach = { handR: s.at(0.4, 1.6, 0.85), handL: s.at(-0.4, 1.6, 0.85) }; s.emote('sly'); },
    () => { s.reach = {}; s.play('stomp_once', { dur: 0.7 }); g.shake(0.2); },
  ];
  let look = s.eye, n = 0, hold = 0;
  const cam = () => g.cam.drive((c, dt, rdt) => {
    const want = [s.pos[0], s.pos[1] + 1.72, s.pos[2] - 0.5];
    look = rdt ? follow3(look, want, 5, rdt) : want;
    const k = tall(g) ? 1.5 : 1;
    c.pos = [look[0] + 2.3 * k, look[1] + 0.05, look[2] - 2.9 * k]; c.look = look; c.fov = 34; c.roll = 0;
  }, { subject: s, light: { ...UNDER, side: 'left' }, blur: 0.3, kind: 'medium' });
  const next = st => targets.filter(t => !t.done).sort((p, q) => Math.abs(p.x - st.x) - Math.abs(q.x - st.x))[0];
  await staged(g, cam, () => toy(g, 'prowl', { body: false }, {
    buttons: ['use'], labels: { use: 'Menace' }, text: 'Prowl with {move} and press {use} to frighten each villager',
    state: { x: 0, v: 0, cool: 0 },
    init() { g.counter('Terrified', 0, need); },
    update(st, dt, g, i) {
      // screen right runs toward -X from this side
      st.v = follow(st.v, -i.x * SWAMP.prowlMps, 8, dt); st.x = clamp(st.x + st.v * dt, -half, half);
      st.cool -= dt; if ((hold -= dt) < 0 && hold > -1) { s.reach = {}; hold = -2; }
      const p = at(g, st.x, z0); s.pos = p.slice(0, 3); s.speed = Math.abs(st.v);
      const t = next(st), near = t && Math.abs(t.x - st.x) < SWAMP.prowlReachM;
      s.yaw = turn(s.yaw, PI + (t ? clamp((s.pos[0] - t.a.pos[0]) * 0.4, -0.5, 0.5) : 0) - 0.25, 4 * dt);
      g.ui.mark = t ? { at: t.a } : null;
      const auto = st.t > SWAMP.prowlAssistSec + n * 1.5;
      if (t && st.cool <= 0 && ((near && (i.take('use') || i.take('hit') || i.take('roar'))) || auto)) {
        t.done = true; n++; st.cool = Math.max(SWAMP.prowlCoolSec, n < need && !g.quick ? (talk.left - 1.5) / (need - n) : 0); st.p = n / need; hold = 1.1;
        moves[(n - 1) % moves.length]();
        g.sound(n % 2 ? 'growl' : 'step_heavy', { vol: 0.7 }); g.sound('gasp_crowd', { vol: 0.4, rate: 0.9 + n * 0.08 }); g.score(40);
        g.counter('Terrified', n, need);
        t.a.emote('shock'); t.a.play('startle');
        const from = [...t.a.pos], back = at(g, t.x * 1.1, z0 - 2.6).slice(0, 3);
        g.tween(0.5, u => { t.a.pos = mix3(from, back, u); }, 'out').then(() => { t.a.pose('cower'); t.a.emote('fear'); });
        each(M.mob, (a, j) => { if (j % 4 === n % 4 && a !== t.a) a.play('recoil'); });
      } else if (!near && i.take('use') && st.cool <= 0) { st.cool = 0.5; g.sound('growl', { vol: 0.4 }); s.play('hands_out', { upper: true, dur: 0.8 }); }
      each(M.mob, a => a.turn(s));
      if (n >= need && st.cool < -0.6 && (talk.done || g.quick)) { g.sound('prompt_hit'); return award(g, 1.5 - st.t / 12); }
    },
    bot(st, i) { const t = next(st); if (!t) { i.x = 0; return; } const d = t.x - st.x; i.x = Math.abs(d) > 0.3 ? -Math.sign(d) : 0; if (Math.abs(d) < 0.5 && st.cool <= 0 && tick(st, 'b', 0.3)) i.tap('use'); },
    draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, [{ label: 'Terror', v: st.p }]),
    end() { g.counter(null); g.ui.mark = null; s.reach = {}; s.speed = 0; delete s.data.still; },
  }));
}

export default chapter('mob', lines, 'shrek villager villager:farmer villager:old villager:townsman villagerf', [
  scene('creep', 'Behind You', [233, 252], 'swamp-home/night', async g => {
    const s = g.hero('shrek', [...NIGHT.start], { kit: 'sneak' }); s.sneaking = true;
    const M = gather(g), { mob } = M, [v0, v1, v2] = mob;
    s.turn(v0, true);
    open(g, 'sneaky');
    g.secret('turnip', [-10.5, 3.5], 'The mob\'s sack of reward turnips');
    // they shuffle up toward the house
    each(mob, (a, i) => { a.place(at(g, MOB[i][0], MOB[i][1] + 3.2)); a.emote('worried', 0.7); });
    for (const l of M.glows) l.pos = [l.pos[0], l.pos[1], l.pos[2] + 3.2];
    await film(g, async () => {
      each(mob, (a, i) => a.walk(at(g, MOB[i][0], MOB[i][1], a.yaw), { speed: 0.85, direct: true }));
      for (const l of M.glows) { const z = l.pos[2]; g.tween(3.8, u => { l.pos = [l.pos[0], l.pos[1], z - 3.2 * u]; }, 'linear'); }
      // low, through the stakes on the east side
      view(g, [4.2, 1.4, -2.2], [0.2, 1.45, 2.6], 26, { subject: [v0, v2, mob[6]], wide: 4, push: 0.1, dur: 5, blur: 0.35, kind: 'full' });
      await g.say('gather.1');
    });
    each(mob, (a, i) => { if (a.goal) a.place(at(g, MOB[i][0], MOB[i][1], PI)); });
    for (const [i, l] of M.glows.entries()) l.pos = i ? W(1.6, 2.1, 1.8) : W(-1.2, 2.3, 0.6);
    const stop = idle(g, mob.slice(3), ['look_around', 'scratch', 'shrug', 'nod']);
    v1.turn(v0); v0.turn(v1);
    // slip round the side while they dither
    g.cam.watch(v0, { side: 1, dist: 4.2 });
    await g.reach(NIGHT.hide, { text: 'Slip round behind the mob', r: 2.2 });
    g.cam.watch(null);
    await go(g, s, NIGHT.creep[0], { max: 2.5 });

    // creep the rest of the way, covered from among the mob
    const tr = track(g, s, NIGHT.creep); s.pose('sneak');
    const watcher = mob[10];
    let leg = -1, look = s.chest;
    const legs = [
      // close on the front of the mob
      { cam: () => [-1.5, 1.65, -2.6], aim: () => W(-0.35, 1.55, 0.6), fov: 30, who: [v1, v0], light: { ...TORCH, side: 'right' } },
      // ahead of Shrek as he comes round, torches beyond the reeds
      { cam: () => { const q = offset(s.pos, s.yaw, 1.5, 0, 2.6); return [q[0] - CX, 1.8, q[2] - CZ]; }, aim: () => [s.eye[0], s.eye[1] - 0.2, s.eye[2]], fov: 32, who: [s], light: { ...MOON, ev: 0.3 } },
      // from in front of the mob, Shrek looming up behind
      { cam: () => [1.4, 2.1, -3.6], aim: () => mix3(W(-0.2, 1.6, 1.5), s.eye, 0.5), fov: 30, who: [v0, s], light: TORCH },
    ];
    const shoot = k => {
      leg = k; const L = legs[k]; look = L.aim(); let pos = W(...L.cam());
      g.cam.drive((c, dt, rdt) => {
        look = rdt ? follow3(look, L.aim(), 3, rdt) : L.aim(); pos = rdt ? follow3(pos, W(...L.cam()), 3, rdt) : W(...L.cam());
        c.pos = tall(g) ? mix3(look, pos, 1.3) : pos; c.look = look; c.fov = L.fov; c.roll = 0;
      }, { subject: L.who, light: L.light, blur: 0.3, kind: 'medium' });
    };
    await staged(g, () => shoot(0), () => during(g, ['gather.2', 'creep.1', 'plot:1-2'], (g, b) => creep(g, {
      text: 'Hold {use} to creep closer. Freeze when they look back!', dur: SWAMP.creepSec, body: 'sneak',
      onUpdate: (st, g, dt) => {
        // he can't arrive before they have finished plotting
        if (!b.done && !g.quick) st.p = Math.min(st.p, 0.2 + b.p * 0.85);
        tr(st.p, dt); const id = g.line?.id, k = id ? (id === 'gather.2' ? 0 : id === 'creep.1' ? 1 : 2) : b.done ? 2 : leg; if (k > leg) shoot(k);
      },
      onPhase: (g, ph) => { if (ph === 'free') { watcher.turn(PI); watcher.look(null); } else { watcher.look(s); if (ph === 'watch') { watcher.turn(s); watcher.play('look_around', { dur: 1.5 }); } } },
      onSeen: () => s.play('startle', { dur: 0.6 }),
    }), { on: { 'plot.1': () => { v0.turn(PI); v0.look(W(0, 2, -10)); }, 'plot.2': () => v1.turn(v0) }, tail: 12 }));
    tr(1); tr.end(); s.pose(null); s.sneaking = false; stop();
    watcher.turn(PI); watcher.look(null);

    await film(g, async () => {
      // Shrek slips in among them unnoticed
      s.place(at(g, 0.05, 1.75)); s.data.rest = 'fold'; s.emote('smirk'); s.look(v0);
      M.form([[0.5, 0.0, -3.0], [-0.4, 0.25, 2.75], [1.3, 0.8, -2.6], [-1.9, 2.3, 2.8], [1.05, 1.9, -2.8], [-1.5, 3.0], [1.9, 1.6, -2.7], [-1.3, 1.15, 2.9], [1.3, 3.1], [2.4, 3.4], [-2.2, 1.3], [2.2, 2.6], [-1.9, 3.0], [-2.0, 0.3, 2.2]]);
      // the leader holds his torch clear of his face and grabs his friend's arm
      v0.data.still = true; v0.reach = { handR: v0.at(0.42, 1.2, 0.15) }; v0.touch('handL', v1, 'arm', { grip: 0.6 });
      await talk(g, 'plot:3-', { cams: {
        'plot.3': () => view(g, [0.0, 1.68, -2.0], [0.0, 1.7, 0.6], 30, { on: v0, subject: [v0, v1], wide: 1.9, push: 0.1, dur: 5, light: { ...TORCH, side: 'left' }, kind: 'two' }),
        'plot.4': () => { v0.reach = {}; delete v0.data.still; v2.turn(-2.75, true); frameOn(g, v2, 'close', { abs: PI + 0.15, x: -0.3, fixed: true, zoom: 1.1, push: 0.08, dur: 4, light: { ...TORCH, side: 'left' } }); },
      } });
    });
  }),

  scene('worse', 'Worse Than Giants', [252, 278], 'swamp-home/night', async g => {
    const M = gather(g, true), { mob } = M, [v0, v1, v2] = mob;
    const s = g.hero('shrek', at(g, ...STAND), { kit: 'stroll' });
    g.music('mischief', { energy: 0.3 });
    each(mob, a => a.turn(PI, true));
    await film(g, async () => {
      s.look(v0); s.data.rest = 'fold';
      onShrek(g, M, s, 'bust', { ang: -0.45, fore: 8, side: -1, x: 0.25, light: { ...TORCH, side: 'right' }, push: 0.06, dur: 4 });
      g.after(1.3, () => gasp(g, mob, s));
      await g.say('worse.1');
      delete s.data.rest;
      M.form(FACING); cower(mob, s);
      // close and low, lit from beneath
      onShrek(g, M, s, 'bust', { ang: 0.3, lift: -0.4, x: -0.3, zoom: 1.15, fore: 12, side: 1, push: 0.1, dur: 4, light: { ...UNDER, side: 'left', ev: -0.5 } });
      // a torch burning between them
      if (!tall(g)) { const t = mob[3], c = g.cam.pos, l = g.cam.look, yaw = heading(c, l), q = offset(c, yaw, 0.8, 0, 1.9); t.place(ground(g, q[0], q[2], 0)); t.turn(s, true); t.pose(null); }
      const said = g.say('worse.2');
      await beat(g, talkLen(g, 'worse.2') * 0.62);
      M.form(FACING, s); pastShrek(g, M, s, { side: 1, push: 0.08, dur: 3 });
      each(mob, (a, i) => { if (i % 3 === 0) a.play('gasp'); });
      await said;
    });
    g.control = 'none';
    const style = await choose(g, 'Put the fear into them', [
      { text: 'Loom over the leader', value: 'loom', flag: ['mobStyle', 'loom'] },
      { text: 'Sniff one hungrily', value: 'sniff', flag: ['mobStyle', 'sniff'] },
      { text: 'Lick your lips', value: 'lick', flag: ['mobStyle', 'lick'] },
    ], { with: v0 });
    // right up against one of them
    const victim = style === 'sniff' ? v1 : v0, held = victim.held.handR;
    M.snuff(victim, true); victim.hold(null);
    victim.place(at(g, 0, STAND[1] - s.reachGap(victim), 0)); victim.pose('nervous'); victim.look(s); victim.data.still = true;
    s.turn(victim, true); s.look(victim); s.data.still = true;
    frameAll(g, [s, victim], { yaw: 2.05, size: 'bust', fixed: true, light: { ...TORCH, side: 'left' } });
    makeWay(g, mob, { keep: [s, victim], face: s, width: 0.7 });
    await press(g, { loom: 'Lay a heavy hand on him', sniff: 'Take a good sniff', lick: 'Lick your lips' }[style], { window: 4 });
    if (style === 'loom') { s.emote('sly'); s.touch('handL', victim, 'shoulder', { grip: 0.7 }); g.sound('growl'); }
    else if (style === 'sniff') { s.emote('smirk'); s.touch('handL', victim, 'head', { grip: 0.3 }); g.sound('sniff'); g.after(0.6, () => g.sound('sniff', { rate: 1.1 })); }
    else { s.emote('grin'); s.play('eat', { dur: 1.3 }); g.sound('slurp'); }
    victim.emote('shock'); await beat(g, 1.2);
    s.touch('both', null); s.halt(); delete s.data.still; delete victim.data.still;
    victim.hold(held); if (held === 'torch') M.light(victim);
    s.turn(PI, true); s.look(v0);
    M.form(FACING); cower(mob, s);
    pastShrek(g, M, s, { side: -1 });
    each(mob, (a, i) => { if (i % 2 === 0) a.play('gasp'); });
    await g.say('worse.3');

    // prowl along the front rank while boasting
    await during(g, 'worse:4-', async (g, b) => {
      M.form(FACING.map(([x, z], i) => [x * 1.25, z - 1.3 - (i < 3 ? 0.6 : 0)]), s);
      // keep the near corner open for the lens
      for (const i of [2, 6, 8, 11]) mob[i].place(at(g, FACING[i][0] - 1.2, FACING[i][1] - 2.6, 0));
      await prowl(g, M, s, [[1, -1.5], [4, 0.5], [5, -0.6], [9, 1.1]], b);
    }, { finish: false });
    g.control = 'none';
    await film(g, async () => {
      s.mode = 'walk'; s.place(at(g, ...STAND)); s.emote('neutral'); s.look(v0);
      // the leader thrusts his torch out
      M.form(FACING.map(([x, z]) => [x, z - 0.7])); cower(mob, s);
      v0.place(at(g, 0, STAND[1] - 1.8, 0)); v0.pose(null); v0.emote('fear'); v0.look(s);
      pastShrek(g, M, s, { side: 1, back: 1.8, up: 1.85, aim: 0, look: 1.55, far: 1.9, fov: 26, who: [v0], light: { ...TORCH, shadow: false }, push: 0.08, dur: 3.5 });
      await g.say('torch.1');
    });
    g.control = 'walk';

    // pinch the flame out between finger and thumb
    const hand = W(0.0, 1.22, STAND[1] - 1.0), dir = [0.05, 1, 0.25], dl = Math.hypot(...dir), tip = hand.map((v, i) => v + dir[i] / dl * 0.5);
    await here(g, async () => {
      s.place(at(g, ...STAND)); v0.place(at(g, -0.2, STAND[1] - 1.45, 0)); v0.halt(); v0.data.still = true; s.data.still = true;
      M.snuff(v0, true); v0.hold(null);
      const G0 = grip(g, v0, hand, { hand: 'handR', grip: 0.9, lean: false });
      const torch = tool(g, 'hp_torch', on(v0, 'handR'), tip, { len: 0.5, dir, flame: SWAMP.torchScale }); torch.state = 1;
      const glow = lamp(g, { at: [tip[0] + 0.35, tip[1] + 0.1, tip[2]], color: '#ffc060', intensity: 2.5, range: 4, flicker: 0.8, halo: 0 });
      const rest = s.at(0.4, 1.4, 0.6);
      s.reach = { handR: rest };
      s.look(tip); s.emote('bored');
      await timing(g, 'Pinch out the torch', { action: 'grab' });
      const grab = [tip[0] - 0.03, tip[1] + 0.02, tip[2] + 0.1];
      await g.tween(0.3, u => { s.reach = { handR: mix3(rest, grab, u) }; }, 'out');
      torch.state = 0; glow.to(0, 0.15); burst(g, 'snuff', tip, 'snuff', { up: 0.05 });
      v0.emote('shock'); await beat(g, 0.7);
      s.reach = {}; G0.off(); s.look(v0);
      clearAway(g, torch); v0.hold('torch'); delete v0.data.still; delete s.data.still; v0.pose('shiver');
      M.form(FACING, s);
      onShrek(g, M, s, 'bust', { ang: 0.5, fore: 12, side: 1, x: -0.25, light: { ...TORCH, side: 'left', ev: -0.2 } });
      await g.say('torch.2');
    }, { face: v0, cam: () => { view(g, [2.3, 1.8, STAND[1] - 1.5], [-0.05, 1.7, STAND[1] - 0.75], 30, { on: [s, v0], subject: [s, v0], wide: 2.1, light: { ...TORCH, side: 'left', angle: 50 }, kind: 'two' }); makeWay(g, mob, { keep: [s, v0], face: s }); } });
  }),

  scene('roar', 'The Roar', [278, 323], 'swamp-home/night', async g => {
    const M = gather(g, true), { mob } = M, [v0, v1, v2] = mob;
    const s = g.hero('shrek', at(g, ...STAND), { kit: 'stroll' });
    M.snuff(v0, true); cower(mob, s); s.look(v0);
    g.music('suspense');
    await here(g, async () => {
      // draw breath while the mob shrinks back
      s.data.still = true;
      const c0 = [...g.cam.pos], l0 = [...g.cam.look]; let fill = 0;
      g.cam.drive((c, dt, rdt) => { c.pos = mix3(c0, l0, fill * 0.18); c.look = l0; c.fov = 30; c.roll = 0; }, { subject: s, light: { ...UNDER, side: 'left' }, blur: 0.5, kind: 'close' });
      let k = 0;
      await mash(g, 'Fill your lungs and ROAR!', { action: 'roar', count: SWAMP.roarTaps, during: v => {
        fill = Math.max(fill, v); s.emote('angry', v); s.fx('inflate', v * 0.6);
        s.reach = { handR: s.at(0.45 + v * 0.2, 1.2 + v * 0.2, 0.6 - v * 0.3), handL: s.at(-0.45 - v * 0.2, 1.2 + v * 0.2, 0.6 - v * 0.3) };
        const n = Math.floor(fill * 3); if (n > k) { k = n; g.sound('growl', { vol: 0.4 + n * 0.2, rate: 1.1 - n * 0.12 }); g.shake(0.1 * n); each(mob, (a, i) => { if (i % 3 === n % 3) a.play('recoil'); }); }
      } });
      s.fx('inflate', 0); s.reach = {};
      // right in his face. His head drops and thrusts forward as he roars.
      const dur = SWAMP.roarSec, eye = s.at(0, 1.84, 0.55), yaw = s.yaw + 0.35, d = tall(g) ? 1.7 : 1.05;
      const mid = [eye[0], eye[1] - 0.1, eye[2]], from = offset(mid, yaw, 0, -0.25, d);
      lens(g, from, offset(mid, yaw, tall(g) ? 0 : -0.08, 0, 0), 32, { on: s, hold: false, roll: 0.12, push: 0.12, dur: 1.5, ease: 'out', blur: 0.5, light: { ...UNDER, side: 'right', angle: 70, elevation: -12, ev: -0.1 }, kind: 'extreme' });
      makeWay(g, mob, { keep: [s], width: 1 });
      s.emote('roar'); const roared = s.play('roar', { dur });
      await g.wait(0.45);
      g.sound('roar', { at: s }); g.shake(0.7); g.music('none');
      each(mob, a => { a.pose(null); a.play('recoil'); });
      await beat(g, SWAMP.roarHoldSec);
      // the blast hits the mob and every flame goes out
      M.form(FACING, s);
      pastShrek(g, M, s, { side: 1, fov: 34, light: { ...TORCH, ev: -0.2 } });
      g.fx('roar_wave', { pos: s.at(0, 1.7, 1.0), dir: ahead(s.yaw), actor: s, scale: 0.5 });
      g.fx('leaves', { pos: W(0, 2.2, 1.5), scale: 2.5 }); g.sound('whoosh_big'); g.shake(0.5);
      each(mob, (a, i) => { a.emote('shock'); a.play(i % 3 === 2 ? 'cover_ears' : 'stagger', { dur: 1.2 }); const p = [...a.pos], q = offset(p, heading(s.pos, p), 0, 0, 0.35 + (i % 3) * 0.15); g.tween(0.6, u => { a.pos = mix3(p, q, u); }, 'out'); });
      await beat(g, 0.35); M.douse();
      await roared; s.emote('neutral'); delete s.data.still;
    }, { cam: () => onShrek(g, M, s, 'bust', { ang: 0.4, lift: -0.5, light: { ...UNDER, side: 'left' } }) });
    M.douse(true);
    await film(g, async () => {
      each(mob, (a, i) => { a.halt(); a.pose(i % 4 === 1 ? 'cower' : 'shiver'); a.emote('shock'); a.turn(s, true); });
      s.turn(PI, true);
      view(g, [0.4, 1.62, STAND[1] - 0.2], [-0.1, 1.58, 1.0], 30, { subject: [v0, v1, v2], wide: 2.4, push: 0.06, dur: 2, kind: 'medium' });
      await beat(g, 1.4);
      // a helpful whisper
      s.data.still = true; s.reach = { handL: s.at(-0.7, 1.5, 0.55) };
      onShrek(g, M, s, 'bust', { ang: 0.45, x: -0.3, zoom: 1.25, fore: 12, side: 1, light: { ...MOON, side: 'left', angle: 75, ev: -0.6 }, push: 0.06, dur: 3 });
      await g.say('run.1');
      s.reach = {}; delete s.data.still;
      // they bolt for the gap in the trees
      M.form(FACING, s);
      view(g, [4.8, 1.6, 4.6], [0.8, 1.5, 1.8], 30, { subject: mob.slice(0, 3), wide: 3.5, blur: 0.25, kind: 'medium' });
      quip(g, 'run.2', { now: true }); g.sound('gasp_crowd');
      each(mob, (a, i) => {
        a.turn(null); a.look(null); a.halt(); a.pose(null); a.emote('fear');
        if (i % 4 === 1) { const t = tmp(g, a.held.handR, a.at(0.3, 0.6, 0.3), [0.2, 1.5, 0.2]); a.hold(null); const q = ground(g, a.pos[0] + 0.4, a.pos[2] + 0.3, 0); g.arc(t, [q[0], q[1] + 0.05, q[2]], 0.45, { height: 0.3 }); t.to({ rot: [1.5, i * 1.3, 0] }, 0.45); }
        const to = offset(a.pos, NIGHT.flee + ((i % 5) - 2) * 0.07, 0, 0, 34);
        g.after(0.25 + 0.04 * ((i * 5) % 14), () => { if (!a.gone) a.run(to, { speed: 6.2 * (0.9 + (i % 4) * 0.07), direct: true }).then(() => a.remove()); });
      });
      await heard(g); await beat(g, 0.5);
      g.music('triumph'); s.turn(NIGHT.flee, true); s.look(null);
      frameOn(g, s, 'medium', { ang: -0.5, lift: -0.6, fixed: true, light: { ...MOON, side: 'right' } });
      await g.say('run.3');
      s.play('laugh'); await beat(g, 0.8);
    });
    g.abilities('roam');
    const spot = at(g, 1.2, 0.6);
    const poster = g.addProp('poster', { model: 'sv_sheet', pos: [spot[0], spot[1] + 0.04, spot[2]], rot: [-PI / 2, 0.6, 0], size: [0.5, 0.66, 0.02], data: { tex: 'notice', tint: '#b8c4d8' } });
    const glint = g.emit('sparkles', { pos: [spot[0], spot[1] + 0.3, spot[2]], scale: 0.4 });
    g.addProp('boot', { model: 'hp_boot', at: at(g, -2.6, 0.2, 2.2), size: [0.3, 0.4, 0.4], scale: 1.4 });
    const fork = at(g, -3.2, 0.9); tmp(g, 'pitchfork', [fork[0], fork[1] + 0.05, fork[2]], [0.2, 1.5, 0.2], { rot: [1.52, 0.8, 0] });
    gag(g, 'boot', 'Inspect the boot', 'gag.1', { anim: 'pick_up' });
    g.secret('torch', [9, 9], 'A soggy torch');
    await g.use(poster, 'Pick up the notice', { text: 'See what the mob dropped', anim: 'pick_up' });
    glint.stop();
    await film(g, async () => {
      s.halt(); s.place(at(g, 1.0, 1.6, PI - 0.3)); s.data.still = true;
      s.reach = { handR: s.at(0.345, 1.48, 0.87), handL: s.at(-0.345, 1.48, 0.87) };
      poster.data.held = { on: s.id, at: [0, 1.58, 1.0], tilt: 0.9 };
      const page = s.at(0, 1.58, 1.0); s.look(page);
      const lampUp = lamp(g, { at: s.at(0.6, 2.6, 0.6), color: '#90b0f0', intensity: 2.2, range: 3, halo: 0, motive: false });
      // over his hands, reading along
      lens(g, tall(g) ? s.at(0.03, 2.4, 0.55) : s.at(0.03, 2.36, 0.36), page, tall(g) ? 50 : 44, { subject: s, light: false, focus: 0.95, blur: 0.3, push: 0.08, dur: 3.5, kind: 'close' });
      await g.say('poster.1');
      lampUp.off(); s.look(null);
      frameOn(g, s, 'bust', { ang: 0.55, x: -0.2, fixed: true, light: { ...MOON, side: 'left', ev: 0.2 } });
      await g.say('poster.2');
      s.reach = {}; delete s.data.still; poster.data.held = null;
      poster.set({ pos: page, rot: [-1, s.yaw, 0] });
      s.play('toss'); g.sound('page');
      const drop = s.at(1.6, 0.04, -1.2); poster.to({ rot: [-PI / 2, 2, 0] }, 0.8);
      g.arc(poster, drop, 0.8, { height: 0.8 });
      await beat(g, 0.9);
    });
  }),
]);
