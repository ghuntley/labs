// Chapter 16: postcards, a tie, and the most respectable racket in town.
import { chapter, scene, Play, K, cam, move, fnCam, angle, ots, track, cover, cycle, ask, round, parley, press, errand, drive, quiet, out, group, street, traffic, walkers, orbit, handheld, lug, clamp, damp, lerp, TRAFFIC, HEAVY, FOLK, PI, N, S, E, W } from './kit.js';
import { veil, scrap } from '../fall/fx.js';
import lines from './lines/london.js';

// ------------------------------------------------------------ the viewfinder
// Frame the subject and press the shutter. shots: [{ pos, at, fov, name, before, after }]
class Snap extends Play {
  static seated = true;
  start() {
    this.controls = { move: true, act: 'Snap' }; this.help = 'Steer the viewfinder onto the subject and take the picture.';
    this.list = this.o.shots; this.i = -1; this.q = 0; this.card = 0; this.next();
  }
  next() {
    this.i++; const s = this.list[this.i];
    if (!s) return this.finish(this.q / this.list.length, {}, 0.1);
    this.s = s; this.age = 0; this.hold = 0; this.ox = (this.i % 2 ? -1 : 1) * K.snapDriftRad; this.oy = -K.snapDriftRad * 0.5;
    const d = [s.at[0] - s.pos[0], s.at[1] - s.pos[1], s.at[2] - s.pos[2]]; this.L = Math.hypot(...d);
    this.yaw = Math.atan2(d[0], d[2]); this.pitch = Math.asin(d[1] / this.L);
    s.before?.(this.g);
    if (this.list.length > 1) this.g.count(this.i, this.list.length, 'snaps');
    this.g.goal(s.goal || `Photograph ${s.name}`);
    this.g.cam(fnCam(() => {
      const k = this.hold > 0 ? 0 : 1, y = this.yaw + this.ox * k, p = this.pitch + this.oy * k, P = s.pos;
      return { pos: P, at: [P[0] + Math.sin(y) * Math.cos(p) * this.L, P[1] + Math.sin(p) * this.L, P[2] + Math.cos(y) * Math.cos(p) * this.L], fov: s.fov || 45, roll: this.ox * 0.3 * k };
    }));
  }
  get err() { return Math.hypot(this.ox, this.oy); }
  get zone() { return this.easier(K.snapZoneRad) * (1 + this.age * K.snapSettlePerSec); }
  tick(dt, inp) {
    const g = this.g;
    if (this.hold > 0) { this.hold -= dt; this.card = clamp(this.hold / 0.3, 0, 1); if (this.hold <= 0) { this.card = 0; this.buf.clear(); this.next(); } return; }
    this.age += dt; const t = this.age * K.snapDriftPerSec + this.i * 3, w = K.snapDriftRad * 0.35 * this.harder(1, 0.5);
    this.ox = clamp(this.ox + (-(inp.x || 0) * K.snapSteerPerSec + Math.sin(t) * w) * dt, -0.4, 0.4);
    this.oy = clamp(this.oy + ((inp.y || 0) * K.snapSteerPerSec + Math.cos(t * 0.8) * w * 0.7) * dt, -0.3, 0.3);
    const good = this.err < this.zone; this.prompt = good ? 'Snap' : '';
    g.meter('frame', good ? 'In frame' : 'Framing', 1 - clamp((this.err - this.zone * 0.5) / 0.3, 0, 1), { kind: good ? 'good' : 'warn' });
    if (this.pressed() && this.age > 0.3 || this.age > K.snapLimitSec) {
      const q = good ? 1 : clamp(1 - (this.err - this.zone) / 0.25, 0.3, 0.8); this.q += q;
      g.sfx('shutter'); g.flash(0.5); g.toast(good ? `${this.s.name}: a keeper` : `${this.s.name}: it'll do`, good ? 'good' : '');
      if (this.list.length > 1) g.count(this.i + 1, this.list.length, 'snaps');
      this.hold = K.snapHoldSec; this.card = 1; this.prompt = ''; g.meter('frame', null); this.s.after?.(g, q);
    }
  }
  auto() { return this.hold > 0 ? {} : { x: clamp(this.ox * 12, -1, 1), y: clamp(-this.oy * 12, -1, 1), act: this.err < this.zone * 0.6 && this.age > 0.8 }; }
  draw(kit) {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); vec2 a = abs(p);
      vec2 b = vec2(0.36 * uA, 0.36); vec2 e = b - a;
      float corner = step(0.0, min(e.x, e.y)) * step(min(e.x, e.y), 0.006) * step(max(e.x, e.y), 0.08);
      float ring = smoothstep(0.006, 0.002, abs(length(p) - 0.07));
      vec3 ink = mix(vec3(1.0), vec3(0.4, 1.6, 0.5), uG);
      float edge = smoothstep(0.35, 0.75, length(p * vec2(0.7, 1.0))) * 0.6;
      c = vec4(0.0, 0.0, 0.0, edge); float m = max(corner, ring * 0.8); c = mix(c, vec4(ink, 1.0), m);
      vec2 f = abs(vUv - .5) * 2.0; float border = step(0.93, max(f.x, f.y * 1.0 + step(vUv.y, 0.5) * 0.12));
      c = mix(c, vec4(vec3(1.6, 1.55, 1.45), border), uC);`, { uG: { value: 0 }, uC: { value: 0 } });
    return { update: () => { u.uG.value = this.err < this.zone ? 1 : 0; u.uC.value = this.card; }, dispose: () => scrap(kit) };
  }
}
Snap.id = 'snap';

// A flock that lifts off when startled.
function flock(g, x, z, n = 10) {
  const B = Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = 0.5 + (i % 5) * 0.4; return { P: g.prop('s_pigeon', [x + Math.cos(a) * r, z + Math.sin(a) * r, a], { s: 1.25 }), a, up: 0, v: 2 + g.rand() * 2 }; });
  let go = false;
  g.every(dt => { for (const b of B) { if (!go) { b.P.rx = Math.max(0, Math.sin(g.time * 5 + b.a)) * 0.5; continue; } b.up += dt; b.P.x += Math.cos(b.a) * b.v * dt; b.P.z += Math.sin(b.a) * b.v * dt; b.P.y += (3 - b.up * 0.3) * dt; b.P.ry = Math.atan2(Math.cos(b.a), Math.sin(b.a)); b.P.rz = Math.sin(b.up * 30) * 0.5; if (b.up > 6) b.P.hidden = true; } });
  return () => { go = true; g.burst('feathers', [x, 0.6, z], 24, 1.5); g.sfx('whoosh', 0.8, 0.7); };
}

const BEN = [16, 40, -179], BRIDGE = [-95, 14, -123];
const CITY = { set: 'london', look: 'day', lookMod: { sat: 1.25, con: 1.08, tint: [1.05, 1.0, 0.93], fog: 0.0015 }, sun: [48, 40], amb: 'street' };

const sights = scene({
  id: 'sights', title: 'Boom town', place: 'London', ...CITY, music: 'boom', need: [...TRAFFIC, 'tourbus'], extra: FOLK,
  me: ['renton', [-8, -14, N], 'look'], cast: { tourist: ['tourist', [3, -79.5, 0.1], 'idle'], pal: ['woman3', [3.8, -79.6, -0.1], 'idle', { extra: true }] },
  props: { g1: ['s_guard', 'sentry'], g2: ['s_guard', 'sentry2'] },
  *run(g) {
    const me = g.me, tour = g.who('tourist'), pal = g.who('pal');
    const T = traffic(g, [{ x: -4.8, dir: -1, n: 3, speed: 7, models: ['redbus', 'cab', 'tourbus'] }, { x: 1.6, dir: 1, n: 4, speed: 9 }, { x: 4.8, dir: 1, n: 4, speed: 8, models: ['tourbus', 'cab', 'redbus', 'hatch'] }]);
    const bag = lug(g, me, 's_case', { u: 0.36 });
    g.crowd(8, [-26, -60, -10, -36], { models: ['tourist', 'woman3', 'man', 'woman', 'londoner2'], anims: ['look', 'idle', 'talk'], wander: true, gap: 2 });
    walkers(g, 5, 8.3, -55, -5);
    const bus = g.prop('tourbus', [-3.2, 4, N]); drive(g, bus, [[-3.2, 4], [-3.2, -62]], 7, { gone: true });
    g.sfx('bus');
    yield cover(g, 'open', { '*': cam([-7.2, 0.5, -8], [0, 3, 6], 60, { to: [-7.4, 1.2, -10], atTo: [10, 22, -150], dur: 7, dof: 0 }) });
    me.walk([-8, -40], { speed: 1.5 });
    yield cover(g, 'postcard', { 0: track(g, me, [0.8, 1.5, 3.2], [0, 1.45, 0], 45), 1: cam([-6, 2, -20], [60, 30, 20], 60, { to: [-6, 2.5, -24], atTo: [70, 80, 40], dur: 7, dof: 0 }) });
    bag.remove();
    const lift = flock(g, -14, -51);
    g.beat = 'sights';
    const stand = (a, f) => () => { me.place(a, 'idle'); me.face(f, true); };
    yield g.play(Snap, { goal: 'Do the sights', shots: [
      { name: 'Big Ben', pos: [-6, 1.7, -77], at: BEN, fov: 55, before: stand([-6, -76], [16, -179]), after: () => g.over('sights.0', { now: true }) },
      { name: 'Tower Bridge', pos: [-18, 2.2, -80.5], at: BRIDGE, fov: 40, before: stand([-17, -79.5], [-95, -123]), after: () => g.over('sights.1', { now: true }) },
      { name: 'the pigeons', goal: 'Photograph the pigeons', pos: [-11.5, 0.9, -48.5], at: [-14.5, 0.3, -51.5], fov: 50, before: stand([-11, -48], [-15, -52]), after: () => { lift(); g.over('sights.2', { now: true }); } },
      { name: 'the guardsman', goal: 'Photograph the guardsman', pos: [-39.3, 1.6, -47.6], at: [-42.9, 1.5, -48.5], fov: 45, before: stand([-38.8, -47.5], [-43, -48.5]), after: () => g.over('sights.3', { now: true }) },
    ] });
    yield quiet(g, 5);
    yield g.cut(() => { me.place([3.2, -76.2, N], 'idle'); tour.face(me, true); pal.face(me, true); }, 0.25);
    const G = group(g, ['renton', 'tourist']);
    tour.act('wave', 1); yield G.say('tourist');
    g.cam(G.shot(me)); const pick = yield ask(g, '', [{ say: 'touristA', reply: false }, { say: 'touristB', reply: false }], { cam: false });
    yield g.play(Snap, { goal: 'Take their picture', weight: 0.5, shots: [{ name: 'The tourists', goal: 'Get the tourists and the clock in', pos: [2.6, 1.5, -75.6], at: [3.6, 2.3, -80], fov: 62,
      before: () => { me.hide(); tour.face([2.6, -75.6], true); pal.face([2.6, -75.6], true); tour.pose('cheer'); pal.overlay = 'raise'; } }] });
    me.show(); tour.pose('idle'); pal.overlay = null;
    yield G.say(pick ? 'touristBr' : 'touristAr');
    yield g.cut(() => { me.wear('renton_work'); me.place([-8.6, 30, S], 'proud'); g.cam(angle(g, me, 0.4, 2.6, -0.2, 40)); }, 0.3);
    g.beat = 'suit';
    yield g.freeze('RENTON', 'Respectable. Allegedly.', { sec: 1.8 });
    me.gait = 'swagger'; me.walk([-8.6, 41], { speed: 1.4 });
    yield cover(g, 'arrive', { '*': cam([-7.0, 1.4, 45.5], [-9.3, 1.8, 38], 50) });
    T.stop(); yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the agency
const OFFICE = { set: 'agency', place: 'Capital Lets', look: 'day', inside: 'day', ins: { lampI: 0.6, exp: 1.05 }, amb: 'office' };
const PHONES = { ph1: ['s_officephone', 'ph1', { dy: 0.75, ry: W }], ph2: ['s_officephone', 'ph2', { dy: 0.75, ry: E }], ph3: ['s_officephone', 'ph3', { dy: 0.75, ry: N }] };
const onDesk = cam([-1.3, 1.35, 0.75], [-3.25, 1.2, 0.4], 36, { dof: 0.7, push: 0.06 });
const onBoss = cam([1.0, 1.4, -1.7], [1.2, 1.25, -3.7], 38, { dof: 0.6, push: 0.06 });

const office = scene({
  id: 'office', title: 'Capital Lets', ...OFFICE, music: 'swagger', props: PHONES,
  me: ['renton_work', 'start'], cast: { boss: ['boss', 'bossstand', 'proud'], sue: ['woman2', 'col2', 'sitTable', { extra: true, fixed: true }], dave: ['man', 'col1', 'sit', { extra: true, fixed: true }] },
  *run(g) {
    const me = g.me, boss = g.who('boss'); g.intensity = 0.3;
    g.sfx('ring'); g.after(1.5, () => g.sfx('ring', 0.6));
    me.walk([1.2, -1.6], { speed: 1.6 });
    const b = () => angle(g, boss, 0, 2.2, 0, 40, { abs: -0.5 });
    yield cover(g, 'boss', { 0: move([0, 1.8, 3.5], [0.4, 1.7, 1.5], [1.5, 1.3, -3.5], 5, 55), 1: b }, { 0: () => boss.act('wave', 1) });
    yield errand(g, 'Answer line two at your desk', [
      { at: [-1.7, 1.6], label: 'Take the call', sfx: 'phone', r: 1.6 },
      { at: [-0.5, -2.2], label: 'Study the map', opt: true, over: 'map', h: 1.8 },
      { at: [2.4, -2.0], label: 'Ask the boss for advice', opt: true, over: 'bossTip', h: 1.9 },
    ]);
    yield quiet(g, 8);
    if (!g.used.has('bossTip.0')) yield cover(g, 'bossTip', { '*': b() });
    yield g.cut(() => { me.place('desk', 'sit'); me.fixed = true; boss.place('boss', 'sit'); boss.fixed = true; g.cam(onDesk); }, 0.25);
    g.beat = 'call';
    yield cover(g, 'script', { 0: onDesk, 1: cam([-2.2, 1.0, -0.9], [-3.2, 1.2, 0.4], 40, { dof: 0.7, push: 0.1 }) });
    yield cover(g, 'caller_phone', { '*': onDesk });
    yield press(g, 'Book the viewing', { goal: 'Book them in' });
    yield cover(g, 'script2', { '*': cam([-1.9, 1.3, 0.5], [-3.25, 1.25, 0.4], 30, { dof: 0.8 }) });
    g.sfx('hangup');
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the viewing
const road = scene({
  id: 'road', title: 'A peaceful, leafy road', place: 'Archway Road', set: 'london', look: 'overcast', lookMod: { sat: 0.9 }, amb: 'traffic', music: null, need: HEAVY,
  me: ['renton_work', [11.2, 40.4, W], 'proud'], cast: { him: ['londoner', [9.6, 39.4, 2.2], 'arms'], her: ['londoner2', [9.4, 40.6, 1.6], 'nervous'] },
  *run(g) {
    const me = g.me, him = g.who('him'), her = g.who('her');
    let n = 0;
    street(g, { n: 5, speed: 17, models: HEAVY, at: 40, z0: -30, z1: 120, far: 70, pass: P => { if (P.x > 3 && n++ % 2 === 0) { g.sfx(P.model === 's_lorry' ? 'engine' : 'whoosh', 0.7, 0.8); if (P.model === 's_lorry') g.shake(0.15); } } });
    g.after(2, () => g.sfx('horn', 0.6));
    yield cover(g, 'road', { '*': cam([-7.3, 2.2, 35], [14, 5, 42], 58, { to: [-7.3, 2.4, 38], dur: 6, dof: 0 }) });
    him.face(me, true); her.face(me, true); me.face(him, true);
    yield cover(g, 'meet', { londoner: handheld(g, [11.6, 1.7, 42.3], [9.6, 1.6, 39.6], 45, 0.04), renton: handheld(g, [8.2, 1.7, 42.5], [11.2, 1.6, 40.4], 45, 0.04) });
    me.walk([12.4, 40], { direct: true }); him.walk([11.8, 39.8]); her.walk([11.6, 40.4]);
    yield 0.8; g.sfx('keys'); yield out(g, 0.4);
  },
});

// Lorries going past the front windows of the A1 flat.
export function rumble(g) {
  const st = { k: 1 };
  st.T = traffic(g, [{ x: -8.4, dir: -1, z0: -90, z1: 90, n: 4, speed: 16, y: -1.2 }, { x: -11.8, dir: -1, z0: -90, z1: 90, n: 3, speed: 18, y: -1.2 }, { x: -15.4, dir: 1, z0: -90, z1: 90, n: 3, speed: 17, y: -1.2 }], HEAVY,
    { at: 1.5, far: 50, focus: 0, pass: P => { if (P.model === 's_lorry' && st.k) { g.sfx('engine', 0.5 * st.k, 0.7); g.sfx('rattle', 0.4 * st.k); g.shake(0.12 * st.k); } } });
  st.big = () => { const P = g.prop('s_lorry', { x: -8.2, y: -1.2, z: 30, ry: N }); g.tween(3.5, u => { P.z = 30 - u * 60; }, 'linear'); g.after(3.5, () => P.remove()); g.after(1.2, () => { g.sfx('engine', 1, 0.6); g.sfx('horn', 0.6); g.sfx('rattle'); g.shake(0.5); }); };
  return st;
}

const viewing = scene({
  id: 'viewing', title: 'Deceptively spacious', place: 'The Archway flat', set: 'a1flat', look: 'overcast', inside: 'day', ins: { bakeI: 1.3, exp: 1.1 }, amb: 'traffic', music: 'comic', need: HEAVY, also: [rumble],
  me: ['renton_work', 'agent', 'proud'], cast: { him: ['londoner', 'c1', 'arms'], her: ['londoner2', 'c2', 'look'] },
  *run(g) {
    const me = g.me, him = g.who('him'), her = g.who('her'), R = rumble(g); g.intensity = 0.3;
    const wide = cam([2.6, 1.8, 3.9], [-0.6, 1.2, 1.0], 60);
    const G = group(g, ['renton', 'him', 'her'], { wide, dist: 1.6 });
    const face = () => { him.face(me, true); her.face(me, true); me.face(him, true); };
    face();
    yield G.say('inside', { 0: wide });
    const sell = (id, vs, o = {}) => parley(g, { goal: 'Sell them the flat', meter: 'Interest', rounds: [round(g, id, vs)], start: g.flags.int ?? 0.4, need: 0, limit: 12, quiet: true, weight: 0.5,
      cover: { ...G.cams, ask: () => G.shot(me), ...(o.cover || {}) }, onPick: (i, c, T) => { g.flags.int = T.v; } });
    const visit = (at, label, spots) => errand(g, label, [{ at, label, run: function* () { yield g.cut(() => { me.place(spots[0], 'idle'); him.place(spots[1], 'idle'); her.place(spots[2], 'idle'); face(); }, 0.2); } }]);
    him.follow('me', 1.6); her.follow('me', 2.2);
    yield visit('stain', 'Show them the living room', [[-0.4, 0.3], [0.2, 2.2], [1.0, 1.9]]);
    him.unfollow(); her.unfollow();
    her.look([0.3, 2.7, 1.4]);
    yield sell('s1', [0.18, -0.15, -0.1], { cover: { 's1.0': cam([-1.6, 1.0, 3.4], [0.4, 2.2, 1.3], 62) } });
    her.look(null);
    him.follow('me', 1.4); her.follow('me', 2);
    yield visit('boxroom', 'Show them the second bedroom', [[-2.5, -0.4], [-1.5, 0.5], [-0.8, 0.0]]);
    him.unfollow(); her.unfollow(); him.face([-2.8, -3.5], true);
    yield sell('s2', [0.18, -0.12, -0.08], { cover: { 's2.0': cam([-1.7, 1.7, -2.3], [-2.9, 0.7, -3.8], 68) } });
    him.face(me, true);
    him.follow('me', 1.4); her.follow('me', 2);
    yield visit('window', 'Show them the view', [[-2.4, 0.6], [-2.2, 2.6], [-1.5, 2.0]]);
    him.unfollow(); her.unfollow();
    g.beat = 'lorry';
    g.cam(cam([-0.6, 1.5, 1.2], [-8, 0.8, 2.2], 60)); R.big(); yield 2.2;
    yield sell('s3', [0.18, -0.12, -0.1], { cover: { 's3.0': handheld(g, [-2.9, 1.7, 1.2], [-1.6, 1.6, 2.1], 45, 0.05) } });
    yield g.cut(() => { me.place('agent', 'idle'); him.place('c1', 'arms'); her.place('c2', 'idle'); face(); }, 0.2);
    yield sell('s4', [0.2, -0.15, -0.1]);
    const sold = g.flags.int >= 0.6; g.flags.sold = sold;
    if (sold) {
      g.sfx('cash'); yield G.say('sold'); me.act('shake', 1); him.act('shake', 1); g.award(100);
      yield cover(g, 'soldVo', { '*': move([2.6, 1.8, 3.9], [2.2, 2.2, 3.6], [-0.6, 1.2, 1.0], 6, 60) });
    } else yield cover(g, 'unsold', { 0: G.shot(him), 1: wide }, { 1: () => { him.walk('door'); her.walk('door'); } });
    yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ the Monday rush
const rush = scene({
  id: 'rush', title: 'Monday rush', ...OFFICE, music: 'boom', props: PHONES,
  me: ['renton_work', 'desk', 'sit'], cast: { boss: ['boss', 'bossstand', 'talk'], sue: ['woman2', 'col2', 'sitTable', { extra: true, fixed: true }] },
  *run(g) {
    const me = g.me, boss = g.who('boss'); g.intensity = 0.2;
    yield cover(g, 'settled', { 0: move([1.5, 1.8, 3.5], [0.5, 1.6, 2.5], [-3, 1.1, 0.4], 6, 50), 1: { ...onDesk, push: 0.15 } });
    if (!g.used.has('map.0')) yield cover(g, 'map', { '*': cam([-2.5, 1.6, -1.2], [-2.5, 1.5, -4.7], 55, { to: [2.0, 1.6, -1.2], atTo: [2.0, 1.5, -4.7], dur: 6 }) });
    g.intensity = 0.7;
    yield cover(g, 'rush', { '*': angle(g, boss, 0, 2.2, 0, 40, { abs: -0.5 }) }, { 0: () => boss.act('wave', 1) });
    yield g.cut(() => { me.place([0, 1.0, N], 'idle'); for (const k in PHONES) g.props[k].remove(); }, 0.2);
    let said = 0;
    const phone = (k, label, call) => ({ at: k, prop: 's_officephone', dy: 0.75, label, sfx: 'ring', okSfx: 'phone', call, over: 'jug', every: 4 });
    yield g.play('juggle', { goal: 'Keep up with the Monday rush', sec: 40, strikes: 4, patience: 9, soft: true, missBarks: 'bossBark.0',
      cam: fnCam(() => ({ pos: [me.x * 0.4, 2.65, 4.4], at: [me.x * 0.6, 0.6, me.z * 0.6 - 0.8], fov: 68 }), { yaw: N }),
      demands: [phone('ph1', 'Answer line one', 'jug_phone.0'), phone('ph2', 'Answer line two', 'jug_phone.1'), phone('ph3', 'Answer line three', 'jug_phone.2'),
        { at: 'keys', label: 'Find the Crouch End keys', sfx: 'keys', okSfx: 'keys', call: 'keys', every: 6 },
        { at: 'copier', label: 'Run off the particulars', sfx: 'ding', okSfx: 'paper', every: 6 },
        { at: 'fax', label: 'Fax the contract', sfx: 'dial', okSfx: 'stamp', every: 6 }],
      onServe: (it, n) => { if (n === 3 && said < 1) { said = 1; g.over('boom.0', { now: true }); } if (n === 7) g.bark('bossBark.1'); if (n === 5) g.bark('bossBark.2'); if (n === 9 && said < 2) { said = 2; g.over('boom.1', { now: true }); } } });
    for (const k in PHONES) g.prop('s_officephone', k, PHONES[k][2]);
    yield quiet(g, 6);
    if (said < 2) yield cover(g, said ? 'boom.1' : 'boom', { '*': orbit(g, [0, 1.2, 0], 3, 0.6, 0.3, 0.15, 55) });
    g.beat = 'boom';
    yield g.cut(() => { me.place([-0.4, -1.6, 0.4], 'proud'); boss.place([0.6, -1.4, -0.8], 'idle'); me.face(boss, true); boss.face(me, true); }, 0.25);
    yield cover(g, 'boom2', { 0: cam([0, 1.5, -2.2], [0, 1.5, -4.7], 50, { to: [0, 1.5, -0.2], dur: 7, dof: 0 }), 1: angle(g, me, 0.5, 1.4, 0, 34, { push: 0.15 }) });
    const G = group(g, ['renton', 'boss']);
    boss.hold('s_envelope'); boss.overlay = 'offer';
    yield G.say('paid', {}, { 1: () => { boss.hold(null); boss.overlay = null; me.hold('s_envelope'); g.sfx('cash'); } });
    yield out(g, 0.6);
  },
});

const content = scene({
  id: 'content', title: 'Very nearly happy', place: 'London', set: 'london', look: 'golden', lookMod: { sat: 1.15 }, amb: 'street', music: 'boom', card: false, need: TRAFFIC, extra: FOLK,
  me: ['renton_work', [7.6, -40, N]],
  *run(g) {
    const me = g.me; street(g); walkers(g, 4, -8.4, -60, -10); g.intensity = 0.4;
    me.walk([7.6, -62], { speed: 1.4 });
    g.cam(track(g, me, [-0.8, 1.5, 3.0], [0, 1.55, 0], 42, { ry: N }));
    yield 1.5; yield g.say('content', { cam: false });
    g.cam(move([6.8, 1.8, -44], [6.0, 7, -40], [12, 25, -170], 6, 55, { dof: 0 }));
    yield 3.5; yield out(g, 1.2);
  },
});

export default chapter({ id: 'london', lines, scenes: [sights, office, road, viewing, rush, content] });
