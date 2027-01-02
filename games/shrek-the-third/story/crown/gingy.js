import lines from './lines/gingy.js';
import { chapter, sit, stand, pin, react, lookAll, idle, prop, breakables, toss, pop, wobble, chat, hush, shutUp, shot, move, line, fix, beat, mustQte, go, extra, trail, end, take, exit, local, yawTo, mix3, damp, lerp, dist2, linear, easeOut, N, S, E, W } from './lib/kit.js';
import { course, charge, timing, micro, calls, hit, roam, walkTo } from './lib/games.js';
import { freezeTag, stride } from './lib/games2.js';
import { TEA } from './sets/library.js';
import { MEM, K, at, ROAD, roadX, roadH, fieldH, CHAPEL_Y, SLAB_Y } from './sets/memories.js';

const WHITE = [1, 0.97, 0.9], CAM = { scale: K, cam: { dist: 4.6, height: 1.3 } };
const ORDER = ['Fresh from the Oven', 'School Days', 'Graduation', 'Road Trip', 'Date Night', 'Wedding Bells', 'Hard Times', 'Recovery', 'Sugar and Spice'];

// ---------------------------------------------------------------- moving between memories
function enter(g, name, n, title) {
  const [look, over] = MEM[name].look; g.look(look, over);
  g.grade({ vignette: 0.25, glow: 0.15 }, true);
  if (title !== false) g.banner(ORDER[n], `Memory ${n + 1} of ${ORDER.length}`, 2.2);
  return (x, y, z, yaw) => at(name, x, y, z, yaw);
}
// White flash into the next memory. Everything from the last one goes except Gingy.
async function next(g, name, n, where, costume = 'plain') {
  await hush(g, 6); g.sfx('whoosh_cine', { vol: 0.6 }); await g.fadeOut(0.3, WHITE);
  clear(g);
  const gi = g.player; gi.attach(null, null, { base: 'idle' }); stand(gi); gi.pitch = gi.roll = 0; gi.emote('neutral'); gi.look(null); gi.turn(null); gi.fx = {}; delete gi.data.tread; gi.wear(costume); gi.place(where);
  const L = enter(g, name, n); g.cam.follow({ ...CAM.cam, snap: true }); g.fadeIn(0.4);
  return L;
}
function clear(g) {
  shutUp(g);
  for (const a of [...g.actors.values()]) if (a !== g.player) a.remove();
  for (const p of [...g.props.values()]) if (p.temp) p.remove();
  for (const e of [...g.emitters.values()]) e.stop();
  g.pickups.clear();
}
function hero(g, where, costume = 'plain') { return g.hero('gingy:' + costume, where, CAM); }
const pal = (g, id, where, o = {}) => g.spawn(id, 'gingerbread:kid', where, { scale: K, ...o });
const bride = (g, where, o = {}) => g.spawn('bride', 'gingerbread:bride', where, { scale: K, name: 'Gingerbread Bride', ...o });
const crowd = (g, id, where, d = {}) => prop(g, id, 'c-cookies', where, { data: { n: 8, w: 6, ...d } });
const flat = (a, p) => { pin(a); a.place(p); a.pitch = -Math.PI / 2; return a; };
const cam = (g, pos, look, o = {}) => fix(g, pos, look, { blend: 0, tall: 1.1, ...o });
const close = (g, a, d = 2.6, ang = 0.3, o = {}) => { const e = a.eye, p = local(e, a.yaw + ang, 0, o.up ?? 0.1, d); return move(g, p, mix3(p, e, 0.1), [e[0], e[1] - (o.down ?? 0.15), e[2]], o.dur || 4, { fov: o.fov || 40 }); };
async function leave(g) { await hush(g, 6); g.sfx('whoosh_cine', { vol: 0.6 }); await g.fadeOut(0.35, WHITE); }
const cheer = (g, a) => { a.anim('cheer_once'); g.sfx('tada', { vol: 0.6 }); };

// ---------------------------------------------------------------- the interrogation
const SIEGE = { variant: 'tea' };
// Offsets from the tea table. The pigs sit behind it (+z) and face the room (-z).
const Q = (x, y, z, yaw) => (yaw === undefined ? [TEA[0] + x, y, TEA[2] + z] : [TEA[0] + x, y, TEA[2] + z, yaw]);
function table(g) {
  const T = {};
  T.pig1 = sit(g.spawn('pig1', 'pig:horst', Q(0, 0, 1.05, N), { name: 'Horst' }), 0.52);
  T.pig2 = sit(g.spawn('pig2', 'pig:dieter', Q(-1.1, 0, 1.05, N)), 0.52);
  T.pig3 = sit(g.spawn('pig3', 'pig:heimie', Q(1.1, 0, 1.05, N)), 0.52);
  T.pigs = [T.pig1, T.pig2, T.pig3];
  prop(g, 'hc', 'c-nurserychair', Q(-2.3, 0, 0.1, 2.6));
  T.gi = g.spawn('gingy', Q(-2.3, 0.84, 0.1, 2.6), { mode: 'fixed', base: 'sit_floor', data: { seat: 0 } });
  T.wolf = g.spawn('wolf', Q(2.5, 0, 0.5, -2.3), { base: 'arms_crossed' });
  T.pin = g.spawn('pinocchio', Q(0.2, 0, -1.6, N));
  T.ch = g.spawn('charming', Q(0.9, 0, -3.1, S));
  T.hk = g.spawn('hook', Q(-3.2, 0, -2.6, 1.6));
  T.cyc = g.spawn('cyclops', Q(-4.3, 0, -3.6, 1.4));
  T.mob = g.extras('mob', ['pirate', 'knight:evil', 'dwarf:evil'], [Q(4.5, 0, -2.2, -1.6), Q(5.5, 0, -3.4, -1.6), Q(4.2, 0, -1.0, -1.8)]);
  g.prop('doors').set({ state: 1 });
  T.pin.turn(T.ch, true); T.ch.turn(T.pin, true);
  // Coverage modelled on the film: low past Pinocchio's hat onto Charming, and back onto Pinocchio with the table behind.
  T.pinCam = (d = 1.7) => local(T.pin.eye, T.pin.yaw - 0.6, 0, 0.3, d);
  T.onPin = (d = 1.7) => { const e = T.pin.eye, c = T.pinCam(d); move(g, c, mix3(c, e, 0.08), [e[0], e[1] - 0.08, e[2]], 5, { fov: 40 }); };
  T.onCh = (d = 1.6) => { const e = T.ch.eye, c = local(e, T.ch.yaw - 0.55, 0, -0.4, d); move(g, c, mix3(c, e, 0.08), [e[0], e[1] - 0.1, e[2]], 5, { fov: 40 }); };
  T.two = () => shot(g, Q(2.8, 1.5, -3.0), Q(0, 1.1, -2.4), { fov: 48 });
  T.onPigs = () => shot(g, Q(0, 1.6, -1.7), Q(0, 0.95, 1.0), { fov: 45 });
  T.onGi = () => shot(g, T.gi.at(0.12, 0.22, 0.75), T.gi.at(0, 0.13, 0), { fov: 40 });
  T.profile = () => shot(g, local(T.pin.pos, T.pin.yaw + 1.15, 0, 1.0, 1.8), T.pin.at(0, 0.82, 0.3), { fov: 42 });
  return T;
}
async function growNose(g, p, to, dur = 0.6) { const from = p.fx.nose || 0; g.sfx(to > from ? 'nose_grow' : 'slide_down', { vol: to > from ? 1 : 0.4 }); p.boing(0.4); await g.tween(dur, u => p.effect('nose', lerp(from, to, u)), easeOut); }

// One round of questioning. Only the answer that is neither a lie nor the truth gets through.
async function evade(g, T, prompt, good, lie, truth, n) {
  const opts = [{ k: 'good', text: g.lineDef(good).text }, { k: 'lie', text: lie }, { k: 'truth', text: truth }];
  opts.push(...opts.splice(0, [1, 2, 1][n % 3]));
  let left = opts, tries = 0;
  g.meter("Charming's confusion", n / 3);
  for (;;) {
    T.onPin(2.3); T.pin.pose('think');
    const k = await g.choose(left.map(o => ({ text: o.text, value: o.k })), { prompt, auto: left.findIndex(o => o.k === 'good') });
    T.pin.pose('idle');
    if (k === 'good') {
      g.score(Math.max(40, 150 - tries * 50), 'choice'); g.meter("Charming's confusion", (n + 1) / 3);
      T.onPin(); await line(g, good, null, { to: T.ch, anim: n ? 'present' : 'shrug' });
      T.ch.emote('confused'); g.fx('ko_stars', { pos: T.ch.top, scale: 0.6 });
      return tries;
    }
    tries++; g.sfx('prompt_miss');
    if (k === 'lie') {
      T.onPin(2.2); const p = line(g, 'lie.1', null, { anim: 'shake_head' }); await growNose(g, T.pin, 0.5, 0.5); await p;
      react(T.pigs, 'gasp'); T.ch.emote('smirk'); g.toast('That was a lie! Your nose gave you away.');
      await beat(g, 0.8); await growNose(g, T.pin, 0, 0.4);
    } else {
      T.onPin(2.2); g.after(g.dur(1.2, 0.05), () => { react(T.pigs, 'gasp'); g.sfx('oink'); });
      await line(g, 'truth.1', null, { anim: 'gasp' }); g.toast('Too honest! The pigs nearly fainted.');
      shot(g, Q(-1.8, 2.0, -1.6), Q(0.3, 1.0, 1.0), { fov: 45 }); react(T.pigs, 'shake_head', 'fear'); await beat(g, 1); T.pigs.forEach(p => p.emote('neutral'));
    }
    left = left.filter(o => o.k !== k);
  }
}

export default chapter({
  id: 'gingy', lines, vars: { slips: 0 },
  cast: ['gingy', 'gingy:graduate', 'gingy:groom', 'gingerbread:kid', 'gingerbread:bride', 'muffinman', 'farquaad', 'pinocchio', 'charming', 'hook', 'cyclops', 'wolf', 'pig:horst', 'pig:dieter', 'pig:heimie', 'pirate', 'knight:evil', 'dwarf:evil'],
  beats: [
    // ============================================================ 1
    { id: 'born', title: 'Fresh from the Oven', film: [2239, 2243], set: 'c-memories', stage: { look: 'cottage' }, async run(g) {
      const gi = hero(g, [0, 0, 0, S]); const L = enter(g, 'bakery', 0, false);
      g.music('memory', { level: 0.5 });
      const tray = prop(g, 'tray', 'c-tray', L(-4.5, 0.02, -7.4));
      flat(gi, L(-4.5, 0.16, -6.8, S)); gi.emote('sleep');
      const papa = g.spawn('muffinman', L(4.5, -3.2, -7.2, -0.2), { scale: 3.4, mode: 'fixed', face: 'smile' });
      g.emit('embers', { pos: L(-4.5, 1, -8), size: [4, 2, 1] }); g.emit('steam', { pos: L(-4.5, 3, -5.5), scale: 1.5 });
      g.post.fade = 1; g.post.fadeColor = WHITE; g.fadeIn(1.2);
      await g.scene(async () => { move(g, L(-1, 3.5, 6), L(-4, 2.2, -1), L(-4.5, 1.2, -7), 6, { fov: 50 }); await g.say('intro.1'); });
      g.banner(ORDER[0], `Memory 1 of ${ORDER.length}`, 2.2);
      cam(g, L(-4.5, 2.6, -2.2), L(-4.5, 0.6, -7.4), { fov: 50 });
      g.sfx('sizzle');
      await charge(g, { text: 'Bake until golden brown', label: 'Golden brown', button: 'Bake', sec: 2.2, center: 0.7, hint: 'Hold {attack} to bake. Let go in the green, before you burn',
        onCharge(g, v) { g.grade({ exposure: v * 0.4 }); gi.emote(v > 0.85 ? 'pain' : 'sleep'); },
        onStep(g, i, ok, v) { g.sfx('bell'); if (!ok) { g.toast(v > 0.7 ? 'A little crispy around the edges.' : 'Still a bit doughy in the middle.'); if (v > 0.7) gi.effect('soot', 0.4); } else g.toast('Golden brown!'); } });
      g.grade({ exposure: 0 });
      await g.scene(async () => {
        shot(g, L(-1.5, 4, 3.5), L(-4, 0.5, -3), { fov: 50 }); g.sfx('clang', { vol: 0.5 });
        await g.tween(g.dur(1.2, 0.2), u => { const z = lerp(-7.4, -1.5, u); tray.pos[2] = z; gi.pos[2] = z + 0.6; });
        g.fx('smoke_puff', { pos: L(-4.5, 0.5, -1.5), scale: 1.5 });
      });
      // Papa's hand pipes on the icing.
      const hand = prop(g, 'hand', 'c-bighand', L(-3.6, 1.2, -1.2), { scale: 0.45 });
      cam(g, L(-4.7, 3.4, 0.6), L(-4.3, 0.2, -1.5), { fov: 45 });
      const parts = ['Eyebrows', 'Smile', 'Icing cuffs', 'Gumdrop buttons'];
      await timing(g, { text: 'Help Papa decorate you', rounds: 4, label: 'Steady, Papa', button: 'Decorate', center: 0.6, speed: 0.8,
        onStep(g, i, ok) { const y = [1.05, 0.9, 0.65, 0.55][i] || 0.6; hand.pos = L(-4.5, 0.9, -0.9 - y); hand.to({ pos: L(-4.5, 0.35, -0.9 - y) }, 0.15).then(() => hand.to({ pos: L(-3.6, 1.2, -1.2) }, 0.3)); g.sfx('squelch', { vol: 0.5, rate: 1.3 }); g.fx('sparkle', { pos: L(-4.5, 0.4, -0.9 - y), scale: 0.5 }); g.toast(ok ? `${parts[i]}: perfect!` : `${parts[i]}: a bit wobbly.`, 1.2); gi.boing(-0.3); } });
      hand.remove();
      await g.scene(async () => {
        shot(g, L(-4.5, 2.2, -0.9), L(-4.5, 0.2, -1.8), { fov: 40 }); gi.emote('surprise'); g.sfx('chime'); await beat(g, 0.9);
        gi.pitch = 0; stand(gi); gi.place(L(2.5, 0, -2.5, 2.6)); gi.emote('awe');
        shot(g, L(1.6, 0.9, 0.2), L(4.3, 1.9, -7), { fov: 50 }); papa.anim('present'); await line(g, 'born.1', null, { to: gi });
      });
      // First steps: scamper to Papa through the sprinkles.
      gi.place(L(-5, 0, 4, 2.2)); g.cam.follow({ ...CAM.cam, snap: true });
      trail(g, [L(-4, 0, 3.5), L(-1, 0, 3), L(1.5, 0, 0.5), L(3.5, 0, -2.5)], 4);
      breakables(g, [L(-1, 0, 5.5), L(5.5, 0, 2), L(0, 0, -2)], 'c-bigum', { size: [0.9, 0.8, 0.9], breakFx: 'crumbs', breakSfx: 'pop', data: { color: '#e84a6a' } });
      await g.game('collect', { text: 'Take your first wobbly steps and scoop up the loose gumdrops', kind: 'c-bigum', items: [L(-6, 0, 1.5), L(-1.5, 0, 1), L(1, 0, 5.5), L(6, 0, 4.5), L(5.5, 0, -0.5)], count: 'Gumdrops', quiet: true });
      await go(g, L(4, 0, -3.6), 'Run to Papa', { r: 1.6 });
      await g.scene(async () => {
        gi.place(L(4, 0, -3.8, 0.5)); papa.look(gi);
        close(g, gi, 2.4, 0.2); gi.anim('cheer_once'); await line(g, 'born.2');
        shot(g, L(0.5, 1.5, 1.5), L(4.3, 1.6, -6), { fov: 50 }); papa.anim('laugh'); g.fx('hearts', { pos: gi.top }); await beat(g, 1);
        await leave(g);
      });
    } },

    // ============================================================ 2
    { id: 'school', title: 'School Days', film: [2243, 2247], set: 'c-memories', stage: { look: 'school' }, async run(g) {
      let L = (x, y, z, yaw) => at('school', x, y, z, yaw);
      const gi = hero(g, L(1.2, 0, 1.35, N)); enter(g, 'school', 1);
      g.music('mischief', { level: 0.5 });
      sit(gi, 0.34);
      const kids = [[-3.6, -2.5], [-1.2, -2.5], [1.2, -2.5], [3.6, -2.5], [-1.2, 0.5], [3.6, 0.5], [-3.6, 0.5]].map(([x, z], i) => sit(pal(g, 'kid' + i, L(x, 0, z + 0.85, N), { seed: i + 3 }), 0.34));
      const teach = pal(g, 'teach', L(1.5, 0, -6.6, S), { scale: K * 1.5, name: 'Cookie Teacher' });
      await g.scene(async () => {
        kids.forEach(k => k.anim('laugh')); g.sfx('giggle');
        move(g, L(5, 3.2, 6), L(3.5, 2.4, 4.5), L(0.5, 1, -3), 3, { fov: 50 });
        await line(g, 'school.1', null, { anim: 'stomp' });
      });
      cam(g, L(4.6, 2.5, 3.9), L(1.2, 1.0, -2.8), { fov: 52, keep: [gi, teach] });
      await freezeTag(g, { text: 'Goof off whenever the teacher looks away', label: 'Class clown', button: 'Goof off', go: 'Goof off!', warn: "She's turning around...", stop: 'Look innocent!', n: 26, sfx: 'paper',
        onPhase(g, p) {
          if (p === 'safe') { teach.turn(N); teach.emote('neutral'); teach.anim('use', { loop: true }); g.sfx('scribble', { vol: 0.5 }); gi.emote('grin'); }
          if (p === 'warn') { teach.stopAnim(); g.fx('idea', { pos: teach.top }); teach.turn(E); }
          if (p === 'watch') { teach.turn(S); teach.emote('angry'); gi.emote('smile'); gi.stopAnim(); }
        },
        onStep(g, v) { gi.anim(g.rand.pick(['throw', 'cheer_once', 'laugh']), { dur: 0.35 }); const k = g.rand.pick(kids); k.anim('laugh', { dur: 0.6 }); toss(g, 'c-paperplane', gi.top, [k.pos[0] + g.rand.range(-1, 1), 0.7, k.pos[2] - 0.8], 0.7, { arc: 1, spin: 0, scale: 0.7 }); },
        onCaught() { teach.anim('point'); gi.emote('sheepish'); g.toast('Caught! Detention for a cookie.'); } });
      teach.stopAnim();

      // graduation on the lawn by the schoolhouse
      const gx = roadX(40) - 9, gz = 52, gy = roadH(gx, gz), G = (x, y, z, yaw) => at('road', gx + x, roadH(gx + x, gz + z) + y, gz + z, yaw);
      L = await next(g, 'road', 2, G(0, 0, 0, S), 'graduate');
      g.music('pomp', { level: 0.5 });
      const grads = [-3, -1.5, 1.5, 3].map((x, i) => pal(g, 'grad' + i, G(x, 0, -0.8 - Math.abs(x) * 0.2, S), { seed: i + 20 }));
      const caps = grads.map((a, i) => { const c = prop(g, 'cap' + i, 'c-cap', a.at(0, 1.12, 0)); return c; });
      crowd(g, 'crowd', G(0, 0, -3.5, S), { n: 12, w: 10, hat: 'cap' });
      const papa = g.spawn('muffinman', G(-7, -0.5, 3, 1.2), { scale: 2.6, mode: 'fixed', face: 'grin' });
      cam(g, G(0.8, 1.3, 4.6), G(0, 1.3, 0), { fov: 52 });
      await charge(g, { text: 'Fling your cap as high as you can', label: 'Cap toss', button: 'Toss', onCharge(g, v) { gi.emote('effort'); gi.pos[1] = gy - v * 0.1; } });
      await g.scene(async () => {
        gi.pos[1] = gy; g.sfx('cheer'); g.sfx('fanfare', { vol: 0.6 });
        shot(g, G(0, 0.4, 3.2), G(0, 5, -1), { fov: 65, aperture: 0 });
        const mine = prop(g, 'mycap', 'c-cap', gi.top);
        [...caps, mine].forEach((c, i) => g.leap(c, [c.pos[0] + (i - 2) * 0.6, c.pos[1], c.pos[2] - 1], 2.6, { arc: 6 + (i % 3), spin: 2 }));
        for (let i = 0; i < 10; i++) { const c = prop(g, 'xc' + i, 'c-cap', G(g.rand.range(-5, 5), 1.2, -4)); g.leap(c, [c.pos[0], c.pos[1], c.pos[2] + 1], g.rand.range(2.2, 3), { arc: g.rand.range(5, 8), spin: 2 }); }
        g.fx('confetti', { pos: G(0, 3, 0), scale: 2 });
        gi.anim('toss_up'); grads.forEach(a => a.anim('toss_up'));
        await beat(g, 1.3);
        gi.turn(papa, true); close(g, gi, 2.6, 0.5, { up: -0.2 }); gi.anim('cheer_once'); await line(g, 'school.2');
        await leave(g);
      });
    } },

    // ============================================================ 3
    { id: 'road', title: 'Top Down', film: [2247, 2249], set: 'c-memories', async run(g) {
      const gi = hero(g, ROAD[0]); let L = enter(g, 'road', 3);
      g.music('party', { level: 0.6 });
      const car = prop(g, 'car', 'c-roadster', [...ROAD[0], yawTo(ROAD[0], ROAD[1])], { size: [2.4, 1.6, 4.4] });
      // Gingy grows a little for the drive so he shows over the windscreen.
      const grow = k => { gi.scale = K * k; gi.height = 0.3 * K * k; };
      grow(1.5); gi.data.seat = 0.3; gi.attach(car, [0, 0.75, -0.65], { base: 'sit' }); gi.emote('grin');
      const C = (r, u, f) => local(car.pos, car.rot[1], r, u, f);
      await g.scene(async () => {
        g.cam.drive(c => { c.pos = C(2.3, 2.9, 2.6); c.look = C(0, 1.75, -0.5); c.fov = 45; });
        g.tween(3, u => { const p = mix3(ROAD[0], ROAD[1], u * 0.6); car.pos = p; }, linear);
        await line(g, 'road.1', null, { anim: 'cheer_once' });
      });
      g.sfx('carriage', { loop: true, key: 'car', vol: 0.5 });
      await course(g, { text: 'Cruise the candy road. Grab sprinkles, dodge gumdrops', hint: 'Steer with {move}. {jump} hops over the candy canes', path: [[...car.pos], ...ROAD.slice(1)], body: car, speed: 15, width: 3.4, scale: 1.1, cam: [7.5, 3.4], blend: 0,
        items: Array.from({ length: 26 }, (_, i) => { const bad = i % 4 === 3, bar = i % 8 === 7; return { u: 0.06 + 0.9 * i / 26, x: bar ? 0 : Math.sin(i * 1.3) * 2.6, bad, kind: bar ? 'c-canebar' : bad ? 'c-gumpile' : 'c-sprinkle', scale: bar ? 2 : bad ? 1.5 : 1.6, tall: bad && !bar }; }),
        lift: 0.5, count: 'Sprinkles', sfx: 'chime', hitSfx: 'boing', hitFx: 'crumbs', onHit() { gi.anim('hit'); }, onGet(g, m, n) { if (n % 5 === 0) gi.anim('fist_pump'); } });
      g.sfx('carriage', { stop: 'car' });

      // date night at the pictures
      L = await next(g, 'cinema', 4, at('cinema', -0.6, 0, 2, N));
      grow(1); delete gi.data.seat; g.music('tender', { level: 0.5 });
      sit(gi, 0.34); const date = sit(bride(g, L(0.6, 0, 2, N), { name: "Gingy's Date" }), 0.34);
      prop(g, 'pop', 'c-popcorn', L(0, 0.55, 1.75), { scale: 0.6 });
      cam(g, L(0.4, 1.5, -1.6), L(0, 0.9, 2), { fov: 45, keep: [gi, date], swing: false });
      await calls(g, { text: 'Be the smoothest cookie at the pictures', window: 2.6, gap: 0.7, labels: { attack: 'Share popcorn', jump: 'Gasp', heavy: 'Yawn and stretch' },
        calls: [{ a: 'attack', text: 'Offer her some popcorn' }, { a: 'jump', text: 'A twist on screen! Gasp along' }, { a: 'attack', text: 'More popcorn' }, { a: 'jump', text: 'Another twist!' }, { a: 'heavy', text: 'The classic yawn and stretch' }],
        onStep(g, i, ok, c) {
          if (!ok) { gi.emote('sheepish'); date.anim('shrug'); g.fx('crumbs', { pos: gi.chest }); return; }
          if (c.a === 'attack') { gi.anim('give'); date.anim('eat'); toss(g, 'c-kernel', L(0, 0.9, 1.75), date.eye, 0.5, { arc: 0.5, scale: 0.5 }); g.sfx('munch'); }
          if (c.a === 'jump') { gi.anim('gasp'); date.anim('gasp'); g.sfx('gasp', { vol: 0.5 }); }
          if (c.a === 'heavy') { gi.anim('yawn'); gi.roll = 0.15; date.emote('love'); }
        } });
      await g.scene(async () => {
        gi.roll = 0; gi.turn(date, true); date.turn(gi, true); gi.emote('love'); date.emote('love');
        shot(g, L(0, 1.2, -0.8), L(0, 0.85, 2), { fov: 38 });
        g.tween(0.6, u => { gi.pos[0] = L(-0.6 + u * 0.25)[0]; date.pos[0] = L(0.6 - u * 0.25)[0]; });
        await beat(g, 0.6); g.sfx('kiss'); g.fx('hearts', { pos: L(0, 1.4, 2) }); g.sfx('aww', { vol: 0.5 }); await beat(g, 1.2);
        await leave(g);
      });
    } },

    // ============================================================ 4
    { id: 'wedding', title: 'For Better or Worse', film: [2249, 2254], set: 'c-memories', stage: { look: 'school' }, async run(g) {
      let L = (x, y, z, yaw) => at('chapel', x, y, z, yaw);
      const gi = hero(g, L(0.7, CHAPEL_Y, -8, W), 'groom'); enter(g, 'chapel', 5);
      g.music('royal', { level: 0.5 });
      const b = bride(g, L(-0.7, CHAPEL_Y, -8, E));
      const vicar = pal(g, 'vicar', L(0, CHAPEL_Y, -9.3, S), { scale: K * 1.2 });
      for (const s of [-1, 1]) { crowd(g, 'g' + s, L(s * 4.6, 0, 1.2, N), { n: 10, w: 4.5, rows: 3, gap: 2.4, i: s + 3 }); crowd(g, 'h' + s, L(s * 4.5, 1.0, -3.4, -s * 1.2), { n: 4, w: 3, rows: 1, i: s + 7 }); }
      await g.scene(async () => {
        move(g, L(0, 3.5, 8), L(0, 3.2, 0), L(0, 2.8, -8), 3, { fov: 50 }); g.sfx('bell'); await beat(g, 1.6);
        shot(g, L(0.5, CHAPEL_Y + 1.2, -5.9), L(-0.7, CHAPEL_Y + 0.75, -8), { fov: 42, single: true }); await line(g, 'wedding.1', null, { to: gi });
      });
      cam(g, L(-1.4, CHAPEL_Y + 1.3, -5.8), L(0.4, CHAPEL_Y + 0.9, -8), { fov: 42 });
      await mustQte(g, 'Say "I do!"', { action: 'use' });
      await g.scene(async () => {
        shot(g, L(0, CHAPEL_Y + 1.2, -4.6), L(0, CHAPEL_Y + 0.8, -8), { fov: 42 });
        gi.anim('kiss'); b.anim('kiss'); g.sfx('kiss', { delay: 0.6 }); g.fx('hearts', { pos: L(0, CHAPEL_Y + 1.5, -8) }); g.sfx('cheer'); g.sfx('bell');
        await beat(g, 1.4);
      });
      g.emit('confetti_rain', { pos: L(0, 7, 2), size: [8, 1, 20] });
      // Run out together under a shower of sprinkles.
      b.mode = 'fixed'; b.pose('skip');
      const run = g.every(() => { b.pos = gi.at(-0.9, 0, 0); b.yaw = gi.yaw; b.speed = gi.speed; });
      await course(g, { text: 'Dash down the aisle with your bride', hint: 'Steer with {move} to catch the hearts. {jump} for joy', path: [L(0, CHAPEL_Y, -7.5), L(0, CHAPEL_Y, -6), L(0, 0.9, -3), L(0, 0, 0), L(0, 0, 4), L(0, 0, 8.5)], speed: 2.6, mirror: true, width: 1.2, n: 9, bad: false, good: 'c-heart', goodScale: 0.8, lift: 0.4, scale: 0.7, cam: [-4.6, 1.5], ahead: 0, lookUp: 1.3, blend: 0, anim: 'skip', count: 'Joy', sfx: 'chime', fx: 'hearts',
        onGet(g, m, n) { g.fx('confetti', { pos: gi.top, scale: 0.7 }); if (n % 3 === 0) g.sfx('cheer', { vol: 0.4 }); } });
      run();

      // hard times
      g.sfx('record_scratch');
      L = await next(g, 'jail', 6, at('jail', -4.6, 0, -2.8, S));
      g.music('sorrow', { level: 0.5 });
      pin(gi); gi.emote('sad'); gi.pose('idle_sad');
      const bars = prop(g, 'bars', 'c-bars', L(-4.6, 0, -2));
      const cup = prop(g, 'cup', 'c-tincup', L(-4.2, 0.5, -1.8), { scale: 0.7 });
      g.emit('snow', { pos: L(-4.6, 5, -4), size: [6, 1, 6] });
      cam(g, L(-4.2, 1.2, 1.2), L(-4.6, 0.9, -2.5), { fov: 45, keep: [gi], swing: false });
      await micro(g, { verb: 'Rattle!', text: 'Rattle your tin cup along the bars', label: 'Rattle left and right', kind: 'alt', n: 10, dur: 8, sfx: 'clang', hint: 'Wiggle {move} left and right',
        onStep(g, v, sd) { cup.pos[0] = L(-4.6 + sd * 0.8)[0]; wobble(g, bars, 0.01, 0.2); g.fx('sparks', { pos: cup.pos, scale: 0.5 }); } });
      cup.remove();
      const lord = g.spawn('farquaad', L(4, 0, -3.8, S), { scale: 3, mode: 'fixed', face: 'smirk' });
      await g.scene(async () => {
        await g.fadeOut(0.25); flat(gi, L(4, SLAB_Y + 0.12, 0.6, S)); gi.pose('idle'); gi.emote('fear'); g.music('villain', { level: 0.5 }); g.fadeIn(0.3);
        shot(g, L(4, SLAB_Y + 0.5, 2.6), lord, { fov: 50 }); await line(g, 'jail.1', null, { anim: 'point' });
      });
      const hands = [-1, 1].map(s => prop(g, 'glove' + s, 'c-bighand', L(4 + s * 2.2, SLAB_Y + 1.2, 0), { scale: 0.6, data: { glove: true, flip: s < 0 } }));
      const reach = v => hands.forEach((h, i) => { const s = i ? 1 : -1; h.pos = L(4 + s * lerp(0.35, 1.8, v), SLAB_Y + lerp(0.3, 0.9, v), 0.05); });
      reach(0.5);
      cam(g, L(4, SLAB_Y + 4.2, 1.6), L(4, SLAB_Y, 0), { fov: 50, fit: 3.6 });
      chat(g, 'jail.2');
      await g.game('tug', { text: 'Guard your gumdrop buttons!', label: 'Wriggle', dur: 7, pose: false, quiet: true, onTick(g, s) { reach(s.v); gi.roll = Math.sin(g.time * 30) * 0.12; }, onStep() { g.fx('crumbs', { pos: L(4, SLAB_Y + 0.3, 0), scale: 0.6 }); } });
      await hush(g, 4);
      await g.scene(async () => {
        reach(0); shot(g, L(4, SLAB_Y + 2.4, 1.4), L(4, SLAB_Y, 0), { fov: 45 }); gi.roll = 0;
        await beat(g, 0.4); g.sfx('wood_break'); g.fx('crumbs', { pos: L(4, SLAB_Y + 0.3, 0.3), scale: 2 }); g.shake(0.4);
        await g.fadeOut(0.15); g.sfx('sad_trombone', { vol: 0.6 }); await beat(g, 0.8);
      });
    } },

    // ============================================================ 5
    { id: 'recovery', title: 'One Crumb at a Time', film: [2254, 2260], set: 'c-memories', stage: { look: 'candlelit' }, async run(g) {
      let L = (x, y, z, yaw) => at('gym', x, y, z, yaw);
      const gi = hero(g, L(-0.2, 0.36, 0, E)); enter(g, 'gym', 7);
      g.music('heroic', { level: 0.6 });
      pin(gi); gi.emote('determined'); gi.effect('sweat', 0.6);
      const coach = pal(g, 'coach', L(-1.5, 0, -2.2, 0.6), { scale: K * 1.2 });
      cam(g, L(1.8, 1.9, 4.2), L(0, 1.1, 0), { fov: 48, keep: [L(-1.2, 1.2, 0), L(1.2, 1.2, 0)], swing: false });
      chat(g, 'rehab.1');
      gi.data.tread = true;
      await stride(g, { text: 'Pound that candy treadmill', goal: 'Recovery', label: 'Pace', button: 'Run', dur: 8,
        onSpeed(g, v, dt) { gi.base = v > 0.6 ? 'sprint' : v > 0.15 ? 'run' : 'idle'; gi.pos[0] = damp(gi.pos[0], L(-0.8 + v * 1.0)[0], 3, dt); },
        onStep() { if (g.rand() < 0.15) { coach.anim('cheer_once'); g.fx('crumbs', { pos: gi.pos, scale: 0.5 }); } } });
      await g.scene(async () => { gi.base = 'idle'; gi.effect('sweat', 0); gi.place(L(-0.2, 0, 1.8, 0.3)); close(g, gi, 3, 0.2); cheer(g, gi); coach.anim('clap'); await beat(g, 1.3); });

      // the meadow
      const F = (x, y, z, yaw) => at('field', x, fieldH(x, z) + y, z, yaw);
      L = await next(g, 'field', 8, F(0, 0, 14, N));
      g.music('triumph', { level: 0.5 }); gi.emote('grin');
      g.emit('butterflies', { pos: F(0, 2, 0), size: [30, 3, 30] }); g.emit('pollen', { pos: F(0, 2, 0), size: [30, 4, 30] });
      g.cam.follow({ dist: 5, height: 1.6, pitch: -0.3, snap: true });
      g.secret('meadow', F(-17, 0, -17));
      trail(g, [F(0, 0, 10), F(1, 0, 2), F(-1, 0, -6), F(0, 0, -14)], 5); trail(g, [F(-6, 0, -8), F(-11, 0, -10)], 3);
      breakables(g, [F(6, 0, 8), F(-7, 0, 4), F(8, 0, -10)], 'c-gumpile', { size: [1.4, 0.8, 1], breakFx: 'crumbs', breakSfx: 'pop' });
      const spots = [[5, 2], [-5, -2], [6, -8], [-4, -13], [3, -18], [11, -2], [-10, 6]];
      let got = 0; const need = 5;
      for (const [x, z] of spots) g.pickup(F(x, 0, z), { kind: 'c-daisy', lift: 0.8, magnet: 2.5, scale: 1.2, sfx: 'chime', onGet(g, p) { got++; g.fx('petals', { pos: p.pos, scale: 1.5 }); gi.boing(0.4); if (got === 2) chat(g, 'field.1'); } });
      extra(g, F(12, 0, 10), 'Do a victory cartwheel', () => { gi.anim('flip'); g.fx('petals', { pos: gi.chest, scale: 2 }); g.sfx('tada', { vol: 0.5 }); });
      prop(g, 'lollyx', 'c-lolly', F(12.8, 0, 10.5), { scale: 2.5 });
      await roam(g, { kind: 'meadow', text: 'Frolic through the meadow and gather flowers', hint: 'Run with {move} and leap with {jump}' }, {
        update() { g.counter('Flowers', Math.min(got, need), need); g.ui.markers = [...g.pickups.values()].filter(p => p.kind === 'c-daisy').slice(0, 4).map(p => ({ target: p.pos })); if (got >= need) return { score: 1 }; },
        bot(s, i, g, t) { const p = [...g.pickups.values()].filter(p => p.kind === 'c-daisy').sort((a, b) => dist2(a.pos, gi.pos) - dist2(b.pos, gi.pos))[0]; if (p) walkTo(g, t, p, 0.3); },
      });
      await go(g, F(0, 0, -23), 'Race for the golden hill', { r: 3 });
      await hush(g, 5);
      gi.place(F(0, 0, -22, N)); cam(g, F(2.2, 1.3, -18), F(0, 1.5, -23), { fov: 55 });
      await charge(g, { text: 'One mighty leap of joy!', label: 'Leap', button: 'Leap', onCharge(g, v) { gi.emote('grin'); } });
      await g.scene(async () => {
        gi.place(F(0, 0, -24, N)); g.sfx('boing'); gi.pose('cheer');
        const top = F(0, 7, -44);
        g.cam.drive(c => { c.pos = [top[0] + 3, top[1] - 3.5, top[2] + 13]; c.look = [top[0], top[1] - 2.5, top[2]]; c.fov = 55; });
        g.tween(g.dur(3.2, 0.3), u => { gi.mode = 'fixed'; gi.pos = [top[0], top[1] - 5 + Math.sin(u * Math.PI) * 5, top[2] + 5 - u * 8]; gi.yaw = 0.3; }, linear);
        g.fx('petals', { pos: top, scale: 3 }); await beat(g, 1.8);
        await g.fadeOut(1.2, [1, 1, 1]);
      });
    } },

    // ============================================================ 6
    { id: 'questions', title: 'Neither Yes nor No', film: [2260, 2300], set: 'c-library', stage: SIEGE, async run(g) {
      const T = table(g), { pin: p, ch, gi } = T;
      take(g, p, { cam: { dist: 3.5 } }); g.control('none');
      gi.emote('sleep'); gi.pose('sit_floor'); g.music('none'); g.ambience('room');
      g.post.fade = 1; g.post.fadeColor = [1, 1, 1]; g.fadeIn(1);
      const sway = g.every(() => { gi.roll = Math.sin(g.time * 2) * 0.12; });
      await g.scene(async () => {
        T.onGi(); g.fx('music_notes', { pos: gi.top, scale: 0.4 }); await line(g, 'wake.1');
        g.music('villain_comic', { level: 0.45 });
        T.two(); await line(g, 'wake.2', null, { to: p });
        p.anim('startle'); p.effect('sweat', 0.6);
        T.onCh(1.4); await line(g, 'wake.3', null, { to: p });
        T.onPin(1.5); p.emote('fear'); await beat(g, 0.8);
      });
      let slips = 0;
      slips += await evade(g, T, 'Where has Shrek gone? Say something neither false nor true.', 'dodge.1', "I haven't the faintest idea!", "He's sailing to Worcestershire Academy.", 0);
      p.effect('sweat', 0);
      T.onCh(); await line(g, 'dodge.2', null, { to: p, anim: 'think_tap' });
      slips += await evade(g, T, 'So you have no idea where he is?', 'dodge.3', "That's right. Not a clue.", 'Oh, I know exactly where he is.', 1);
      react(T.pigs, 'thumbs_up');
      T.onCh(1.4); await line(g, 'dodge.4', null, { to: p, anim: 'point' });
      slips += await evade(g, T, 'Then you DO know!', 'dodge.5', 'No! Never heard of any Shrek!', 'Fine, yes, I know. He went looking for...', 2);
      g.vars.slips = slips; g.meter(null);
      // Keep the babble rolling while Charming boils over.
      fix(g, Q(3.0, 1.6, -2.2), Q(0.4, 1.1, -2.4), { fov: 50, keep: [p, ch] });
      p.pose('talk_excited'); ch.emote('rage');
      await g.game('mash', { text: 'Keep babbling! Bury him in double negatives', label: 'Babble', count: 18, sfx: 'squeaky', quiet: true,
        onStep(g, i) { if (i % 4 === 0) { g.fx('anger', { pos: ch.top }); ch.boing(0.3); } if (i === 6) T.hk.anim('scratch'); if (i === 10) react(T.pigs, 'facepalm'); } });
      p.pose('idle');
      await g.scene(async () => { T.onCh(1.3); g.shake(0.4); await line(g, 'dodge.6', null, { anim: 'stomp' }); });
      sway();
    } },

    // ============================================================ 7
    { id: 'slip', title: 'Oopsie', film: [2300, 2340], set: 'c-library', stage: SIEGE, async run(g) {
      const T = table(g), { pin: p, ch, gi, hk } = T;
      take(g, p, { cam: { dist: 3.5 } }); g.control('none');
      g.music('villain_comic', { level: 0.5 }); g.ambience('room');
      ch.emote('angry'); gi.emote('sleep');
      const sway = g.every(() => { gi.roll = Math.sin(g.time * 2) * 0.12; if (Math.floor(g.time * 60) % 150 === 0) g.fx('music_notes', { pos: gi.top, scale: 0.4 }); });
      await g.scene(async () => {
        shot(g, Q(-0.8, 1.9, -1.6), Q(-3.6, 1.8, -3), { fov: 48 }); hk.anim('scratch'); hk.emote('confused'); T.cyc.anim('think_tap'); await beat(g, 1.4);
        shot(g, Q(-1.8, 2.0, -1.6), Q(0.3, 1.0, 1.0), { fov: 45 }); react(T.pigs, 'facepalm', 'angry'); await beat(g, 1.2);
      });
      fix(g, Q(3.0, 1.7, -2.6), Q(0.3, 1.1, -2.2), { fov: 52, keep: [p, ch] });
      await calls(g, { text: 'Tangle the sentence even further', window: 2.8, labels: { attack: '"Isn\'t"', jump: '"Not"', heavy: '"Unknow"' },
        calls: [{ a: 'attack', text: 'Add an "isn\'t"' }, { a: 'jump', text: 'Now a "not"' }, { a: 'jump', text: 'Another "not", for safety' }, { a: 'heavy', text: 'Finish with "unknow"' }],
        onStep(g, i, ok) { p.anim(ok ? 'present' : 'shrug', { dur: 0.5 }); if (ok) { g.fx('idea', { pos: p.top, scale: 0.6 }); ch.effect('dizzy', (i + 1) / 4); } } });
      await g.scene(async () => {
        T.onPin(); await line(g, 'dodge.7', null, { to: ch, anim: 'present' });
        ch.effect('dizzy', 0);
        T.onGi(); await beat(g, 0.9);
        p.place(Q(2.0, 0, -1.8, -2.2)); T.onPigs(); sway(); gi.roll = 0; gi.emote('surprise');
        await line(g, 'slip.1', null, { anim: 'tantrum' });
        g.music('none'); g.sfx('record_scratch');
        lookAll([p, ch, hk, T.wolf, T.pig2, T.pig3, gi], T.pig1); react([T.pig2, T.pig3], 'gasp', 'surprise');
        await beat(g, 0.7);
        shot(g, Q(0.2, 1.35, -0.4), T.pig1, { fov: 38 }); T.pig1.emote('fear'); await line(g, 'slip.2');
        g.music('villain', { level: 0.5 }); lookAll([p, ch, hk, T.wolf, gi], null); ch.turn(p, true); p.turn(ch, true);
        T.onCh(1.4); await line(g, 'slip.3', null, { to: p });
      });
      fix(g, T.pinCam(2), p.eye, { fov: 42, blend: 0, tall: 1 });
      await g.choose([{ text: 'Deny everything. Convincingly.' }, { text: 'Deny everything. Less convincingly.' }], { prompt: 'Quick, cover for Horst!' });
      await g.scene(async () => {
        T.profile();
        const l = line(g, 'slip.4'); await growNose(g, p, 0.6); await l; await beat(g, 0.6);
        ch.place(Q(0.6, 0, -3.4, 1.2)); hk.place(Q(2.3, 0, -3.0, -1.9)); T.mob.forEach((m, i) => m.place(Q(7 + i, 0, -6 + i * 1.2, -1.6))); ch.look(hk); hk.look(ch); p.place(Q(-0.8, 0, -1.8, 2.4));
        shot(g, Q(2.0, 1.7, -6.2), Q(1.4, 1.5, -3.2), { fov: 45 });
        await line(g, 'order.1', null, { to: hk });
        shot(g, Q(1.2, 1.75, -4.3), hk, { fov: 38 }); await line(g, 'order.2', null, { anim: 'nod' });
      });
      fix(g, Q(0.8, 1.7, -6.6), Q(0.8, 1.2, -2.8), { fov: 50, keep: [p, ch, hk] });
      await g.game('balance', { text: 'Hold your tongue while the villains scheme', label: 'Bite your tongue', dur: 5, quiet: true, onTick(g, s) { p.effect('sweat', s.ok ? 0.3 : 1); } });
      await g.scene(async () => {
        shot(g, Q(1.8, 1.7, -4.5), ch, { fov: 38 }); await line(g, 'order.3', null, { to: hk });
        exit(g, hk, [16, 0, 0], { speed: 4, timeout: 8 });
      });
      p.effect('sweat', 0);
      fix(g, T.pinCam(2), p.eye, { fov: 42, blend: 0, tall: 1 });
      await mustQte(g, 'Stand up for Shrek!', { action: 'attack' });
      await g.scene(async () => {
        ch.turn(p, true); p.turn(ch, true);
        T.profile();
        await line(g, 'order.4', null, { anim: 'fist_pump' });
        await growNose(g, p, 1, 0.7); p.emote('sheepish'); await beat(g, 0.8);
        T.wolf.place(Q(3.0, 0, -0.8, -2.0));
        shot(g, T.wolf.at(0.3, 1.7, 1.7), T.wolf.at(0, 1.6, 0), { fov: 38 }); T.wolf.anim('sigh'); await line(g, 'order.5');
        await beat(g, 0.5); await end(g);
      });
    } },
  ],
});
