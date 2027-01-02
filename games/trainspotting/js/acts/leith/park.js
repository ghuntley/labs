// Having It: Sick Boy's examination, his theory of life, and a spot of community service with an air rifle.
import { chapter, scene } from '../../core/script.js';
import { Play, dampAngle } from '../../play/base.js';
import lines from './lines/park.js';
import { N, PI, ask, over, cuts, cover, camAt, camOn, ride, end, cast, clamp, damp, wrap, dist2, dispose, Parley, quiet, shape, raised, up, pair, twoShot, single, group } from './kit.js';
import { forms } from './forms.js';
import { binoculars, tether, onBone } from './fx.js';
import { STOCK } from './method.js';

const PARK = { set: 'park', look: 'summer', amb: 'park', sun: [38, 150], lookMod: { sat: 1.15, con: 1.1 } };
const ME = [0.5, 40, PI], SB = [-0.5, 40.1, PI];
const FOLK = ['man', 'woman', 'man2', 'woman2', 'oldman', 'woman3', 'oldwoman', 'man3'];

// Sweep the park through binoculars. Resting on something worth a remark earns one.
class Scan extends Play {
  static id = 'scan';
  static seated = true;
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, moveLabel: 'Look around', act: 'Look closer', look: true, aim: true, click: true };
    this.help = 'Sweep the park. Rest on anything Sick Boy might have an opinion about.';
    this.eye = o.eye; this.list = o.spots.map(s => ({ ...s })); this.need = o.need || N.scanNeed; this.got = 0; this.lock = 0; this.on = null; this.wait = 0; this.said = null;
    this.yaw = PI; this.pitch = -0.03; this.fov = N.scanFovDeg; this.mask = { k: 1 };
    this.own(binoculars(g, this.mask)); me.hidden = true;
    this.view(() => { const c = Math.cos(this.pitch), sw = Math.sin(this.t * 1.1) * 0.003; return { pos: this.eye, at: [this.eye[0] + Math.sin(this.yaw + sw) * c * 20, this.eye[1] + Math.sin(this.pitch + sw) * 20, this.eye[2] + Math.cos(this.yaw + sw) * c * 20], fov: this.fov }; });
    this.hud();
  }
  at(s) { const p = typeof s.at === 'function' ? s.at() : s.at; return { x: p.x, y: p.y + (s.h ?? 1), z: p.z }; }
  ang(s) { const p = this.at(s), e = this.eye; return [Math.atan2(p.x - e[0], p.z - e[2]), Math.atan2(p.y - e[1], Math.hypot(p.x - e[0], p.z - e[2]))]; }
  err(s) { const [y, p] = this.ang(s); return Math.hypot(wrap(y - this.yaw), p - this.pitch); }
  hud() { const g = this.g; g.count(this.got, this.need, 'observed'); const n = this.next(); g.mark(n ? [{ p: { ...this.at(n), y: this.at(n).y - 1 }, small: true, h: 2.2 }] : []); }
  next() { return this.list.filter(s => !s.done && !s.opt).sort((a, b) => this.err(a) - this.err(b))[0]; }
  tick(dt, inp) {
    const g = this.g;
    if (this.said) { // hold on the subject while Sick Boy holds forth
      const [y, p] = this.ang(this.on); this.yaw = dampAngle(this.yaw, y, 4, dt); this.pitch = damp(this.pitch, p, 4, dt); this.fov = damp(this.fov, this.on.fov || 10, 3, dt);
      this.wait += dt;
      if (this.said.done || this.wait > 1 && this.pressed()) {
        if (!this.said.done) g.hush(); this.said = null; this.on = null; this.hud();
        if (this.got >= this.need) { g.mark([]); this.finish(clamp(1.2 - this.t / 60, 0.5, 1), {}, 0.3); }
      }
      return;
    }
    this.fov = damp(this.fov, N.scanFovDeg, 3, dt);
    const k = this.fov / 55;
    if (inp.yaw !== undefined) { this.yaw = dampAngle(this.yaw, inp.yaw, 4, dt); this.pitch = damp(this.pitch, inp.pitch, 4, dt); }
    else { this.yaw -= (inp.dx || 0) * k * 1.5 + (inp.x || 0) * N.scanTurnRadPerSec * dt; this.pitch -= (inp.dy || 0) * k * 1.5 - (inp.y || 0) * N.scanTurnRadPerSec * 0.6 * dt; }
    this.yaw = PI + clamp(wrap(this.yaw - PI), -0.95, 0.95); this.pitch = clamp(this.pitch, -0.25, 0.3);
    const s = this.list.filter(s => !s.done).sort((a, b) => this.err(a) - this.err(b)).find(s => this.err(s) < N.scanLockRad * (s.r || 1) * (inp.touch ? 1.4 : 1));
    if (s !== this.on) { this.on = s || null; this.lock = 0; if (s) g.sfx('tick', 0.5); }
    this.prompt = s ? s.label : '';
    if (s) {
      this.lock += dt / N.scanLockSec;
      if (inp.touch) { const [y, p] = this.ang(s); this.yaw = dampAngle(this.yaw, y, 2, dt); this.pitch = damp(this.pitch, p, 2, dt); }
      if (this.lock >= 1 || this.pressed()) {
        s.done = true; if (!s.opt) this.got++; this.prompt = ''; this.wait = 0; g.sfx('shutter', 0.6); g.count(this.got, this.need, 'observed'); g.mark([]);
        this.said = g.over(s.say, { now: true }); s.fn?.();
      }
    }
    g.meter('l', 'Focus', this.said ? 1 : this.lock);
    if ((this.t | 0) !== this.sec) { this.sec = this.t | 0; if (!this.said) this.hud(); }
  }
  stop() { super.stop(); this.me.hidden = false; }
  auto() { if (this.said) return {}; const s = this.next(); if (!s) return {}; const [yaw, pitch] = this.ang(s); return { yaw, pitch }; }
  draw(kit) {
    const { THREE } = kit, mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.6, 0.6), transparent: true, opacity: 0.35, depthTest: false, depthWrite: false });
    const geo = new THREE.RingGeometry(0.95, 1, 40);
    const ms = this.list.filter(s => !s.opt).map(s => { const m = kit.add(new THREE.Mesh(geo, mat)); m.renderOrder = 9; return { s, m }; });
    return { update: () => { for (const { s, m } of ms) { const p = this.at(s); m.visible = !s.done && !this.said; m.position.set(p.x, p.y, p.z); m.lookAt(kit.camera.position); m.scale.setScalar(dist2(p, kit.camera.position) * N.scanLockRad * 0.7 * (1 + Math.sin(this.t * 4) * 0.05)); } }, dispose: () => dispose(kit) };
  }
}

// Edinburgh at play.
function natives(g) {
  const jog = ['man3', 'woman3', 'clubber'].map((m, i) => { const p = g.add('jog' + i, m, [-30 - i * 1.3, -0.8 + i * 0.8, PI / 2], { extra: true, gait: 'jog' }); return p; });
  g.every(dt => { for (const p of jog) { p.b.move(g.w, 1, 0, 3.2, dt, true); if (p.x > 34) p.b.x -= 68; } });
  const a = g.add('love1', 'man', [-14.5, 14.1, 0.6], { anim: 'recline', extra: true }); g.add('love2', 'woman', [-13.6, 13.9, -0.2], { anim: 'sitGround', extra: true });
  const gent = g.add('gent', 'oldman', [20, 14.05, 0], { anim: 'recline', dy: 0.22, extra: true }); gent.form = 'loungeRead';
  onBone(g, 'gent', 'head', [{ prop: 'n_bowler', off: [0, 0.17, -0.01] }]);
  onBone(g, 'gent', ['handL', 'handR'], [{ prop: 'n_broadsheet', off: [0, -0.02, 0.06], s: 0.85 }]);
  const birds = [0, 1, 2].map(i => g.prop('n_pigeon', [-1.5 + i * 0.7, 24 + (i % 2) * 0.6, i * 2], { s: 1.6 }));
  let t = 0; g.every(dt => { t += dt; birds.forEach((p, i) => { p.rx = Math.max(0, Math.sin(t * 3 + i * 2)) * 0.6; p.ry += Math.sin(t * 0.7 + i) * dt; }); });
  g.add('b1', 'oldwoman', 'bench2', { anim: 'sit', extra: true }); g.add('b2', 'woman2', [8.6, -2.8, 0], { anim: 'sitTalk', extra: true });
  for (let i = 0; i < 4; i++) { const x = -40 + i * 22; const p = g.add('wk' + i, FOLK[(i * 3) % 8], [x, 1.2 - (i % 2) * 2.4, PI / 2], { extra: true }); p.patrol([[x + 18, p.z], [x - 6, p.z]], 1.2); }
  g.add('l1', 'woman3', [-20, 20, 0.5], { anim: 'lie', extra: true }); g.add('l2', 'man2', [-4, 9, 2], { anim: 'recline', extra: true });
  return { jog, a, gent, birds };
}

function hide(g) {
  const me = g.me, sb = g.who('sickboy');
  me.place(ME, 'lieFront'); sb.place(SB, 'lieFront'); me.fixed = sb.fixed = true;
  const y = g.w.height(0, 40);
  g.prop('n_opencase', [-1.6, 39.9, 1.4]); g.prop('carrier', [1.3, 40.9, 0.6]); g.prop('can', [1.3, 39.2]); g.prop('can2', [1.45, 39.1]);
  const C = (x, h, z, ax, ah, az, fov, o) => camAt([x, y + h, z], [ax, y + ah, az], fov, o);
  // Both lie facing -Z. Renton is taken from his left, so that the rifle at his right shoulder stays clear of his face.
  const cv = {
    renton: [single(g, me, { a: 0.6, d: 1.8, h: 0.05, size: 0.85, drop: 0.12, hide: [sb] }), single(g, me, { a: 0.45, d: 1.5, h: 0.08, size: 0.68, drop: 0.1, hide: [sb] })],
    sickboy: [single(g, sb, { a: 0.3, d: 1.8, h: 0.02, size: 0.85, drop: 0.12, hide: [me] }), single(g, sb, { a: 0.15, d: 1.5, h: 0.02, size: 0.68, drop: 0.1, hide: [me] })],
  };
  const two = group(g, [me, sb], { a: PI, d: 3.2, h: 0.08, pad: 0.5, min: 1.3, drop: 0.12, dof: 0.6 });
  return { me, sb, cv, y, C, two, wide: C(0.4, 1.0, 33, 0, 0.55, 40, 34, { dof: 0.3 }), eye: [0.45, y + 0.9, 38.6] };
}
// What each of them has in his hands. The shared prone clip aims or watches to suit.
function kit(g) {
  const rest = g.prop('airrifle', [1.05, 39.7, PI + 0.2], { dy: 0.03, rz: PI / 2 });
  return {
    me(k) { g.me.hold(k === 'aim' ? 'airrifle' : k === 'look' ? 'binoculars' : null); rest.hidden = k === 'aim'; },
    sb(k) { g.who('sickboy').hold(k ? 'binoculars' : null); },
  };
}
// A held view through the scope.
function sight(g, eye, at, fov = 8, o = {}) { g.grade({ scope: 1 }, 0); g.cam(camAt(eye, at, fov, { dof: 0.2, ...o })); }
const unsight = g => g.grade({ scope: 0 }, 0);

const Q = (n, order, right, wrong, extra = {}) => ({ ask: `q${n}`, opts: [...order].map(c => ({ say: `q${n}${c}`, v: c === 'a' ? 0.25 : 0, reply: extra[c] ?? (c === 'a' ? right : wrong) })) });

export default chapter({ id: 'park', lines, games: { scan: Scan, parley: Parley }, scenes: [
  scene({ id: 'quiz', title: 'Having it', place: "Renton's room, a week later", set: 'squat', look: 'day', inside: 'day', amb: 'flat', music: null, tags: [...STOCK, 'mess'],
    me: ['renton', 'bed', 'lie', { dy: 0.14 }], cast: { sickboy: ['sickboy', [1.2, 2.3, PI], 'proud', { hidden: true, hold: 'n_guncase' }] },
    *run(g) {
      const me = g.me, sb = g.who('sickboy'); forms(g); me.form = 'lounge';
      yield cuts(g, 'open', [camAt([-1.9, 2.9, -1.3], [-1.9, 0.2, -1.6], 60, { to: [-1.6, 2.6, -0.9], dur: 6, dof: 0.1 }), camAt([-0.4, 0.5, 0.6], [-1.0, 0.2, -1.9], 50, { to: [-0.6, 0.6, 0.2], dur: 6 })]);
      g.cam(camAt([-0.6, 1.3, 0.4], [1.2, 1.3, 2.8], 50));
      g.sfx('knock'); yield 0.5; g.sfx('knock');
      yield cuts(g, 'knock', [camAt([-0.6, 1.3, 0.4], [1.2, 1.3, 2.8], 50), camAt([-1.0, 1.2, -1.6], [-1.9, 0.4, -2.1], 45)]);
      g.sfx('door'); sb.show(); sb.walk([0.7, 0.9], { face: me });
      yield g.cut(() => { me.form = null; me.dy = 0; me.place([-1.2, 0.2, 1.2], 'idle'); }, 0.25);
      yield g.use([0.2, 0.9], 'See what Sick Boy wants', { goal: 'See what Sick Boy wants', quiet: true });
      yield g.cut(() => { me.place([-0.7, 0.9, PI / 2], 'idle'); sb.place([0.7, 0.9, -PI / 2], 'proud'); }, 0.2);
      const cv = pair(g, me, sb, { side: -1 }), two = twoShot(g, me, sb, { side: -1, d: 2.6 });
      g.music('gameshow'); g.intensity = 0.3;
      yield cover(g, 'quizIntro', cv, { at: { 0: two }, keep: true });
      const r = yield g.play('parley', { goal: "Pass Sick Boy's Bond examination", meter: 'Standards', start: 0, need: 0.5, soft: true, limit: 12, cover: cv, hold: cv.sickboy[0], q: 'Your answer?',
        rounds: [Q(1, 'bac', 'right.0', 'wrong.0'), Q(2, 'cab', 'right.1', 'wrong.1'), Q(3, 'acb', 'right.0', 'wrong.1'), Q(4, 'bca', 'dahl.0', 'wrong.0', { b: 'fleming' })] });
      if (g.heard.some(l => l.id === 'q4a.0')) yield cover(g, 'dahl.2', cv, { keep: true }); else yield cover(g, 'dahl', cv, { keep: true });
      yield cover(g, r.won ? 'quizWon' : 'quizLost', cv, { keep: true });
      g.music('swagger');
      yield cover(g, 'invite', cv, { at: { 5: camAt([-0.3, 0.8, -0.9], [0.7, 0.7, 0.65], 45) }, keep: true });
      sb.walk('door'); yield 0.8;
    } }),

  scene({ id: 'theory', title: 'The theory of life', place: 'Princes Street Gardens', ...PARK, music: 'swagger', me: ['renton', [27, 23, -PI / 2], 'idle', { hold: 'carrier' }],
    cast: { sickboy: ['sickboy', [25.5, 22, -PI / 2], 'idle', { hold: 'n_guncase', gait: 'swagger' }] }, extra: [...FOLK, 'clubber', 'renton_shades', 'sickboy_shades'], need: ['n_bowler', 'n_broadsheet', 'n_pigeon', 'n_opencase', 'can', 'can2', 'airrifle', 'binoculars'],
    *run(g) {
      const me = g.me, sb = g.who('sickboy'); forms(g); natives(g);
      // a long lens across the grass
      me.walk([-30, 27], { speed: 1.3, direct: true }); sb.walk([-31, 26], { speed: 1.3, direct: true });
      const tele = (d, fov, h = 1.2) => g.cam({ mode: 'fn', fn: () => ({ pos: [me.x - 0.7, me.y + h, me.z + d], at: [me.x - 0.7, me.y + 1.1, me.z - 0.5], fov }) });
      yield cuts(g, 'spite', [() => tele(13, 34, 2.2), () => tele(12, 18), () => ride(g, sb, { a: -0.8, d: 2.6, h: 1.5, ly: 1.5, fov: 36, sway: 0.01 }), () => ride(g, me, { a: 0.5, d: 2.4, h: 1.6, ly: 1.5, fov: 36, sway: 0.01 })]);
      me.halt(); sb.halt(); me.face(sb); sb.face(me);
      yield g.say('walk', { on: { 2: () => { g.after(1, () => { me.wear('renton_shades'); sb.wear('sickboy_shades'); g.sfx('click'); }); } } });
      me.wear('renton_shades'); sb.wear('sickboy_shades');
      yield g.say('bag');
      const lead = g.fork(function* () { for (const p of [[4, 33], [0, 37.5]]) { yield sb.walk(p, { speed: 1.8 }); yield () => me.dist(sb) < 6; } sb.face(me); });
      yield g.goto([0, 37.5], 'Follow Sick Boy into the bushes', { r: 3 });
      lead.cancel();
      let H, K;
      yield g.cut(() => { me.hold(null); sb.hold(null); H = hide(g); K = kit(g); K.me(); g.music(null); });
      const { cv, two, wide, C } = H;
      yield over(g, 'theoryIntro', C(0.4, 1.0, 33, 0, 0.55, 40, 34, { to: [0.2, H.y + 0.8, 35], dur: 6, dof: 0.3 }), { keep: true });
      K.me('look');
      yield cover(g, 'theory', cv, { at: { 0: two }, keep: true });
      K.me();
      yield ask(g, 'Lou Reed?', 'lou', 'ABC', { cover: cv, hold: cv.sickboy[0], keep: true });
      yield cover(g, 'more', cv, { at: { 1: two }, keep: true });
      yield cover(g, 'point', cv, { keep: true });
      yield ask(g, 'And Connery?', 'point', 'ABC', { cover: cv, hold: cv.sickboy[1], keep: true });
      yield cover(g, 'summary', cv, { at: { 2: two, 3: wide }, on: { 3: () => K.sb(true) } });
    } }),

  scene({ id: 'scope', title: 'Community service', place: 'Princes Street Gardens', ...PARK, music: 'sneaky', card: false, me: ['renton_shades', ME, 'lieFront'],
    cast: { sickboy: ['sickboy_shades', SB, 'lieFront'], man3: ['skinhead', [6, 14, 0.3], 'recline', { hidden: true, voice: 'man3' }], rex: ['dog', [7.6, 14.6, -0.5], 'idle', { hidden: true, scale: 1.3 }] },
    extra: [...FOLK, 'clubber'], need: ['n_bowler', 'n_broadsheet', 'n_pigeon', 'n_opencase', 'can', 'can2', 'can3', 'airrifle', 'binoculars', 'g_can'],
    *run(g) {
      forms(g); const W = natives(g), { cv, two, C, eye } = hide(g), K = kit(g); K.me();
      const [skin, rex] = cast(g, 'man3', 'rex');
      g.intensity = 0.3;
      yield cover(g, 'scope', cv, { at: { 0: two }, on: { 0: () => K.me('look') } });
      yield g.play('scan', { goal: 'Observe the natives', eye, weight: 0.5, spots: [
        { at: () => W.jog[1], label: 'Joggers', say: 'spotJoggers', r: 1.4, fov: 9 },
        { at: W.a, h: 0.6, label: 'Young love', say: 'spotCouple' },
        { at: W.gent, h: 0.9, label: 'Bowler hat', say: 'spotGent', fov: 8 },
        { at: W.birds[1], h: 0.2, label: 'Pigeons', say: 'spotPigeon', fov: 10 },
        { at: g.pos('bench1'), h: 0.6, label: 'Empty bench', say: 'spotBench', opt: true },
      ] });
      K.me(); K.sb(true);
      yield cover(g, 'practice', cv, { at: { 2: two }, on: { 2: () => { K.me('aim'); g.sfx('click'); } } });
      const cans = ['can', 'can2', 'can3', 'g_can'].map((prop, i) => ({ at: raised(g, `can${i}`), prop, s: 2.2, h: 0, r: 0.4 }));
      cans.push({ at: raised(g, 'stump'), prop: 'can', s: 2.2, h: 0, r: 0.45 });
      yield g.play('aim', { goal: 'Tidy up the litter. Shoot the cans', from: [eye[0], eye[2]], h: eye[1] - g.w.height(eye[0], eye[2]), targets: cans, n: 4, misses: 6, unit: 'cans', zoom: 4.5,
        onHit: (t, n) => { g.over(`hitBarks.${(n - 1) % 3}`, { now: true }); }, barks: 'missBarks', why: 'Out of pellets' });
      yield quiet(g, 3);

      // two o'clock
      skin.show(); rex.show();
      const can = g.prop('can', [4.7, 14.8], { s: 2.2 });
      const hand = () => skin.form === 'dragged' ? { x: skin.x + Math.sin(skin.ry) * 1.1, y: skin.y + 0.3, z: skin.z + Math.cos(skin.ry) * 1.1 } : { x: skin.x + 0.25, y: skin.y + 0.35, z: skin.z + 0.1 };
      const collar = () => ({ x: rex.x + Math.sin(rex.ry) * 0.25 * rex.scale, y: rex.y + 0.42 * rex.scale, z: rex.z + Math.cos(rex.ry) * 0.25 * rex.scale });
      const rope = tether(g, hand, collar, { sag: 0.25, r: 0.008, hand: 'man3' });
      let t = 0; const pace = g.every(dt => { t += dt; const a = Math.sin(t * 0.5); rex.b.toward(g.w, { x: 7.6 + a * 0.6, z: 15 + Math.cos(t * 0.5) * 0.4 }, 0.9, dt, { ghost: true }); });
      const S = (dx, h, fov, o) => () => sight(g, eye, up(g, 6.6 + dx, h, 14.5), fov, o);
      yield cuts(g, 'beast', [cv.sickboy[0], S(0.3, 0.6, 10, { fovTo: 8, to: eye, dur: 3 }), () => { g.grade({ scope: 1 }, 0); g.cam({ mode: 'fn', fn: () => ({ pos: eye, at: [rex.x, rex.y + 0.4, rex.z], fov: 5 }) }); }], { on: { 1: () => g.sfx('bark', 0.4) }, keep: true });
      unsight(g);
      yield cover(g, 'beast2', cv, { at: { 1: S(-1.6, 0.3, 6) }, keep: true });
      unsight(g);
      yield ask(g, 'The plan?', 'plan', 'AB', { cover: cv, hold: cv.sickboy[1], keep: true });
      g.music('heist');
      yield cover(g, 'bondVoice', { sickboy: cv.sickboy[1], renton: single(g, g.me, { a: 0.8, d: 1.7, h: 0.05, size: 0.8, drop: 0.12, push: 0.15, hide: ['sickboy'] }) });
      yield g.play('aim', { goal: 'Hit the lager. Only the lager', from: [eye[0], eye[2]], h: eye[1] - g.w.height(eye[0], eye[2]), zoom: 6, sway: 0.009, misses: 4, unit: 'lager', why: 'Rex is getting suspicious',
        targets: [{ at: { x: can.x, y: can.y, z: can.z }, prop: 'can', s: 2.2, h: 0, r: 0.35, fx: 'beer' }, { id: 'man3', avoid: true, r: 0.8, label: 'The can, Mark. The can.' }, { id: 'rex', avoid: true, r: 0.7, label: 'Not the dog!' }],
        barks: 'missBarks', onHit: () => { can.hidden = true; } });
      can.remove(); unsight(g); pace.remove();

      // Rex bolts, and takes his owner with him
      g.sfx('bark'); g.sfx('bark', 1, 1.2); g.music('comic'); g.intensity = 0.9;
      g.cam(camAt(up(g, 7, 1.0, 19.5), up(g, 7, 0.5, 14.5), 40));
      skin.place([6, 14, PI / 2], 'sitGround');
      yield 0.5;
      const route = [[13, 11], [18, 7], [25, 6], [31, 10], [28, 21], [16, 27], [2, 28], [-12, 26], [-22, 16], [-25, 6], [-40, 4], [-50, 10]];
      shape(skin, 'dragged', null, 'drag'); skin.lockPose = true; rex.walk(route, { speed: N.boltMps });
      const tow = g.every(dt => {
        const d = dist2(skin, rex); if (d < 0.01) return;
        const ux = (rex.x - skin.x) / d, uz = (rex.z - skin.z) / d, gap = N.leadM + 0.6;
        if (d > gap) { skin.b.x = rex.x - ux * gap; skin.b.z = rex.z - uz * gap; skin.b.y = g.w.height(skin.b.x, skin.b.z); }
        skin.b.ry = dampAngle(skin.ry, Math.atan2(ux, uz), 8, dt);
        if (g.rand() < 0.25) g.burst(Math.abs(skin.z - 6) < 2.5 && Math.abs(Math.abs(skin.x) - 24) < 5 ? 'leaves' : 'earth', { x: skin.x, y: skin.y + 0.2, z: skin.z }, 4, 0.8);
      });
      rope.remove(); const taut = tether(g, hand, collar, { sag: 0.03, r: 0.008, hand: 'man3' });
      const chase = (a, d, h, fov) => () => { unsight(g); ride(g, rex, { a, d, h, ly: 0.4, fov, ahead: -1.2, sway: 0.04 }); };
      yield cuts(g, ['fire', 'dragged'], [chase(1.2, 4.2, 1.0, 45), () => { g.grade({ scope: 1 }, 0); g.cam({ mode: 'fn', fn: () => ({ pos: eye, at: [skin.x, skin.y + 0.4, skin.z], fov: 9, k: 6 }) }); }, () => { unsight(g); K.sb(); g.cam(two); }], { keep: true });
      unsight(g); K.sb(); tow.remove(); rex.hide(); skin.hide();
      taut.remove();
      K.me(); g.music('swagger'); g.intensity = 0.5;
      yield cover(g, 'after', cv, { at: { 2: two }, keep: true });
      yield over(g, 'citizen', C(0, 0.7, 36.5, 0, 0.5, 39.5, 34, { to: [0, 6, 28], atTo: [0, 1.5, 42], dur: 7, dof: 0.1 }), { keep: true });
      yield end(g, 0.6);
    } }),
] });
