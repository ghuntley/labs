// Chapter 19: the handover, the night coach, four abreast across a London road, and the haggle that ends at sixteen.
import { chapter, scene, Play, K, cam, move, fnCam, angle, ots, eyes, track, cover, cycle, ask, round, parley, press, errand, seatAll, drive, quiet, out, black, group, orbit, handheld, arrange, allLook, walkers, traffic, clamp, damp, lerp, wrap, FOLK, PI, N, S, E, W } from './kit.js';
import { Cross } from '../../play/brawl.js';
import { passing, mood, veil, scrap } from '../fall/fx.js';
import { motorway, headlights, rush, nets } from './fx.js';
import lines from './lines/deal.js';

const GANG = ['renton', 'sickboy', 'begbie', 'spud'];
const BAG = 'holdall';

// ------------------------------------------------------------ the handover
const handover = scene({
  id: 'handover', title: 'The handover', place: "Mikey's place, Leith", set: 'handover', look: 'overcast', inside: 'dim', ins: { bakeI: 1.5, exp: 1.25, lampI: 0.9 }, amb: 'flat', music: 'tense',
  me: ['renton', 'start', 'idle', { hold: 'cash' }],
  cast: { mikey: ['mikey', 'mikey', 'sitGround', { fixed: true }], spud: ['spud', 't0', 'nervous'], begbie: ['begbie', 't1', 'arms'], sickboy: ['sickboy', 't2', 'proud'] },
  props: { bag: [BAG, [1.3, 0.2, -2.75, -0.4]] },
  *run(g) {
    const me = g.me, mk = g.who('mikey'), sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), bag = g.props.bag;
    g.intensity = 0.2;
    const low = cam([0.3, 0.3, 1.3], [0.3, 0.6, -2.2], 60, { dof: 0.5, push: 0.08 });       // through their legs
    const up = cam([0.3, 0.7, -1.95], [0.28, 1.35, -0.5], 80, { dof: 0.3 });                    // Mikey's view of the four
    const onM = cam([0.45, 1.2, -0.8], [0.3, 0.75, -2.1], 40, { dof: 0.7, push: 0.08 });
    const single = p => { const h = eyes(g, p), k = h[0] < 0.3 ? -1 : 1; return cam([h[0] + k * 0.3, h[1] - 0.1, h[2] - 1.15], [h[0], h[1] - 0.08, h[2]], 32, { dof: 0.8, push: 0.06 }); };
    const C = { mikey: onM, begbie: () => single(beg), sickboy: () => single(sb), spud: () => single(spud), renton: () => single(me), '*': low };
    const G = group(g, ['renton', 'mikey', 'begbie', 'sickboy', 'spud'], { wide: low, cams: C });

    me.place([1.9, 1.6, N]);
    yield cover(g, 'open', { 0: move([-0.9, 0.25, -0.75], [-0.4, 0.22, -0.85], [-0.4, 0.1, -1.4], 6, 40, { dof: 0.9 }), 1: () => angle(g, me, 0.5, 1.5, 0, 34, { push: 0.15 }) });
    yield errand(g, 'Hand over your savings', [{ at: [1.2, -1.2], label: 'Hand over the money', act: 'reach', sfx: 'cash' }]);
    me.hold(null);
    yield g.cut(() => { me.place('t3', 'idle'); g.prop('cash', [0.55, 0, -1.6, 0.3]); g.prop('cash', [0.4, 0, -1.7, -0.2]); g.cam(low); }, 0.2);
    yield G.say('mikey', { 0: low });
    g.cam(cam([1.6, 0.9, -0.9], [1.2, 0.3, -2.2], 45, { dof: 0.6 }));
    me.place([1.9, -0.2, N + 0.5]);
    g.sfx('zip', 0.6, 0.7); yield g.glide(bag, { x: 1.2, y: 0, z: -1.55, ry: 0.2 }, 0.7, { arc: 0.25 }); g.sfx('thud', 0.7);
    yield G.say('handover');
    me.place('t3', 'idle');
    g.music(null); g.intensity = 0.5;
    yield G.say('check');
    yield cover(g, 'who', { '*': cam([0.6, 0.75, -0.75], [1.2, 0.2, -1.55], 42, { dof: 0.8, push: 0.2 }) });
    yield G.say('who2', { 1: up }); yield G.say('who3');
    // three pairs of eyes
    g.beat = 'eyes'; g.music('dread'); g.sfx('sting', 0.5);
    for (const p of [beg, sb, spud]) { p.face(me); p.look(me); p.pose('idle'); }
    mk.look(me);
    yield cover(g, 'who4', { '*': cam([2.7, 1.8, -1.3], [0.0, 1.45, -0.3], 55, { push: 0.1 }) });
    me.face(beg, true);
    // Giving in earns nothing.
    yield G.choose(['whoA', 'whoB'], { reply: 'whoR', onPick: () => g.cam(onM) });
    for (const p of [beg, sb, spud, mk]) p.look(null);
    me.place([1.7, -0.9, -2.2], 'idle'); me.act('pick', 0.7); yield 0.4; bag.remove(); me.hold(BAG);
    yield errand(g, 'Go through to the back room', [{ at: 'back', label: 'Go through', sfx: 'door' }], { speed: 1.6, gait: 'walkSlow' });
    black(g); g.sfx('slam', 0.6); g.music(null); g.amb('quiet'); me.hold(null);
    yield 1.2; g.sfx('heartbeat', 0.7); yield 0.9; g.sfx('heartbeat', 0.5);
    yield g.say('cost', { cam: false }); yield 1.2;

    me.place([2.2, -0.6, W], 'idle'); me.mood('dazed'); me.gait = 'walkSlow';
    beg.place([0.9, -0.4, E], 'idle'); sb.place([1.0, 1.0, 2.4], 'arms'); spud.place([0.3, 1.6, 2.4], 'nervous');
    const bag2 = g.prop(BAG, [1.9, 0, -1.1, 1.2]);
    g.grade({ haze: 0.5, drain: 0.35 }, 0); g.amb('flat'); g.sfx('door', 0.5);
    const G2 = group(g, ['renton', 'begbie', 'mikey'], { cams: { mikey: onM, renton: cam([1.0, 1.6, -0.05], [2.2, 1.58, -0.6], 34, { dof: 0.8, push: 0.12 }), begbie: cam([2.0, 1.65, 0.2], [0.9, 1.55, -0.4], 36, { dof: 0.7 }) } });
    g.cam(G2.shot(beg)); g.fade(0, 1.2); yield 1.2;
    yield G2.say('verdict');
    yield G2.say('verdict2');
    bag2.remove(); beg.hold(BAG);
    g.grade({ haze: 0.25 }, 1);
    yield cover(g, 'verdictVo', { '*': cam([1.2, 1.62, -0.3], [2.2, 1.6, -0.6], 32, { dof: 0.9, push: 0.25 }) });
    yield out(g, 1);
  },
});

// ------------------------------------------------------------ the coach
// Turn your head from your seat and size up each of the others. targets: [{ who, label, run }]
class Glance extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o; this.controls = { move: 'x', moveLabel: 'Look round', act: 'Size up' }; this.help = 'Look round the coach and size up the others.';
    this.eye = o.eye; this.yaw = o.yaw ?? N; this.list = o.targets.map(t => { const h = t.at || eyes(g, t.who); return { ...t, h, yaw: Math.atan2(h[0] - this.eye[0], h[2] - this.eye[2]), pitch: Math.atan2(h[1] - this.eye[1], Math.hypot(h[0] - this.eye[0], h[2] - this.eye[2])) }; });
    this.pitch = -0.1; this.k = 0; this.got = 0; this.me.hide();
    this.view = fnCam(() => { const e = this.eye, c = Math.cos(this.pitch), b = Math.sin(g.time * 9) * 0.004; return { pos: [e[0], e[1] + b, e[2]], at: [e[0] + Math.sin(this.yaw) * c, e[1] + Math.sin(this.pitch), e[2] + Math.cos(this.yaw) * c], fov: 62 - this.k * 14 }; });
    g.cam(this.view); this.hud();
  }
  hud() { this.g.count(this.got, this.list.length, 'sized up'); this.g.mark(this.list.filter(t => !t.done).map(t => ({ p: { x: t.h[0], y: t.h[1] - 1, z: t.h[2] }, small: true, h: 1.3 }))); }
  tick(dt, inp) {
    const g = this.g; this.yaw = wrap(this.yaw - (inp.x || 0) * K.glanceTurnPerSec * dt);
    let best = null, bd = 9; for (const t of this.list) { if (t.done) continue; const d = Math.abs(wrap(t.yaw - this.yaw)); if (d < bd) { bd = d; best = t; } }
    const on = best && bd < K.glanceZoneRad ? best : null;
    if (on && Math.abs(inp.x || 0) < 0.2) this.yaw += wrap(on.yaw - this.yaw) * Math.min(1, dt * 4);
    this.pitch = damp(this.pitch, best && bd < 0.6 ? best.pitch - 0.06 : -0.1, 5, dt);
    this.k = on && inp.held ? this.k + dt / K.glanceHoldSec : Math.max(0, this.k - dt * 3);
    if (inp.act && !on) g.sfx('deny', 0.3);
    if (on && on !== this.was) g.sfx('tick', 0.4); this.was = on;
    this.prompt = on ? on.label : '';
    g.meter('look', on ? on.label : 'Looking round', on ? 0.15 + this.k * 0.85 : clamp(1 - bd / 2, 0, 0.5), { kind: on ? 'good' : 'warn' });
    if (on && this.k >= 1) {
      on.done = true; this.got++; this.k = 0; this.prompt = ''; g.sfx('good', 0.4); g.meter('look', null); g.mark([]); g.count(null); this.me.show();
      const self = this;
      this.call(function* () { yield on.run(g); self.me.hide(); self.hud(); g.cam(self.view); if (self.got >= self.list.length) self.finish(1, {}, 0.1); });
    }
  }
  auto() { const t = this.list.find(t => !t.done); if (!t || this.t < 1.5) return {}; const d = wrap(t.yaw - this.yaw); return Math.abs(d) < 0.1 ? { held: true } : { x: clamp(-d * 4, -1, 1) }; }
  end_() { this.me.show(); }
}
Glance.id = 'glance';

const RIDERS = ['oldman', 'woman2', 'man2', 'oldwoman'];
const coach = scene({
  id: 'coach', title: 'The night coach', place: 'Somewhere on the A1', set: 'coach', look: 'night', inside: 'night', ins: { exp: 1.5, lampI: 1.5, bakeI: 0.8, lamp: [1.0, 0.62, 0.42] }, amb: 'coach', music: 'heist', extra: RIDERS,
  me: ['renton', 't1', 'sit', { fixed: true }],
  cast: { spud: ['spud', [1.02, 0.25, N], 'sit', { fixed: true }], begbie: ['begbie', 't0', 'sit', { fixed: true, hold: 'cigarette' }], sickboy: ['sickboy', 'f0', 'sit', { fixed: true }],
    driver: ['man2', 'driver', 'drive', { extra: true, fixed: true }] },
  props: { bag: [BAG, [-1.02, 0.48, 0.25, 1.4], { s: 0.75 }] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'); g.intensity = 0.25;
    seatAll(g, ['p0', 'p1', 'p2', 'p5', 'p4'], RIDERS, ['sit', 'slump', 'sit']);
    // from outside: the coach bearing down out of the dark
    const X = 90, bus = g.prop('coach', { x: X, y: -1.3, z: 0, ry: N }); bus.v = 26;
    const road = motorway(g, { cx: X, lanes: [-1.8, 1.8], oncoming: 10 }), lamps = headlights(g, bus, { half: 1.0, up: 0.9, fwd: 6.4, s: 2.2 });
    const fill = g.light([X - 4, 4, -11], '#ff9a40', 2.5, 18);
    g.sfx('bus', 0.8, 0.8);
    yield cover(g, 'coach', { '*': cam([X - 2.5, 0.0, -30], [X, 0.6, 0], 32, { to: [X - 4.5, -0.3, -14], dur: 7, dof: 0 }) });
    yield g.cut(() => { road.on = false; road.h.remove(); lamps.remove(); fill.remove(); bus.remove(); }, 0.25);

    passing(g, { speed: 26, night: true, kind: 'motorway', left: -8, right: 14, ground: -1.3, sweep: 1.4, glass: 0.2, cabin: [1.32, 1.35, 12] });
    motorway(g, { cx: 0, lanes: [-1.8, 1.8, 5.4], oncoming: 12, cars: 3 });
    g.light([0.1, 1.8, -0.5], '#ffb080', 0.4, 4); g.light([0.1, 1.7, 1.2], '#8090ff', 0.25, 4);
    const one = (p, dx, dz, fov = 42) => { const h = eyes(g, p); return cam([h[0] + dx, h[1] + 0.08, h[2] + dz], [h[0], h[1] - 0.08, h[2]], fov, { dof: 0.7, push: 0.06 }); };
    const aisle = cam([0.05, 1.6, -2.6], [0, 1.15, 0.3], 55, { push: 0.06 });
    const C = { begbie: one(beg, 0.6, -0.75), sickboy: one(sb, 0.62, 0.75), renton: one(me, -0.55, -0.75), spud: one(spud, -0.05, -0.9, 38), '*': aisle };
    const both = cam([0.45, 1.6, -0.38], [-0.6, 1.2, -0.38], 80, { dof: 0.3 });
    const G = group(g, GANG, { wide: aisle, cams: C });

    g.cam(move([0, 1.6, -4], [0.05, 1.6, -2.6], [0, 1.1, 0.3], 4, 55)); yield 1.5;
    yield g.play(Glance, { goal: 'Size up your travelling companions', weight: 0.3, quiet: true, eye: [0.45, 1.45, 0.2], yaw: N,
      targets: [
        { who: 'begbie', label: 'Read Franco', *run() {
          yield cover(g, 'dread', { 0: C.begbie, 1: cam([0.1, 1.6, -0.75], [-0.75, 1.0, 0.3], 55, { push: 0.1 }) });
          yield cover(g, 'dread2', { 0: one(beg, 0.45, -0.65, 36), 1: cam([-1.0, 1.6, -0.5], [-1.02, 0.65, 0.25], 50, { dof: 0.7, push: 0.15 }), 2: C.begbie }, { 1: () => beg.look(me), 2: () => beg.look(null) });
        } },
        { who: 'sickboy', label: 'Have a word with Sick Boy', *run() {
          sb.look(me); me.look(sb);
          yield G.say('sickCoach', { sickboy: one(sb, 0.75, 0.6) }); sb.look(null); me.look(null);
        } },
        { who: 'spud', label: 'Check on Spud', *run() { spud.look(me); me.look(spud); yield G.say('spudCoach'); yield G.choose(['spudA', 'spudB']); spud.look(null); me.look(null); } },
      ] });

    // alone at the back of the coach. Nothing is shown.
    g.cam(C.renton);
    yield press(g, 'Slip to the back', { goal: 'Get away from the others for a minute' });
    yield g.cut(() => { me.fixed = false; me.place('loo', 'sit'); g.music(null); g.grade({ haze: 0.35, drain: 0.3 }, 0); }, 0.4);
    g.sfx('lock', 0.6);
    yield cover(g, 'last', { 0: cam([-0.2, 1.45, 5.45], [0.9, 1.3, 5.45], 50, { dof: 0.6, push: 0.1 }), 1: cam([0.1, 1.38, 5.4], [0.9, 1.3, 5.45], 40, { dof: 0.8, push: 0.2 }) }, {}, { gap: 0.6 });
    yield g.cut(() => { me.place('t1', 'sit'); me.fixed = true; g.ungrade(0); g.music('comic'); g.intensity = 0.2; }, 0.4);

    beg.look(sb); sb.look(beg);
    yield G.say('cards', { 0: both }); yield G.say('cards2');
    yield G.say('cards3', { 2: both }, { 2: () => { g.shake(0.25); beg.act('no', 0.8); } });
    yield G.choose(['cardsA', 'cardsB']);
    beg.look(null); sb.look(null);
    yield out(g, 0.8);
  },
});

// ------------------------------------------------------------ across the road
// The shared crossing, walked four abreast with swagger. Traffic on each carriageway runs one way in bunches,
// near misses slow time, drivers lean on their horns, and the lanes light up while a car bears down.
class Strut extends Cross {
  start() {
    super.start(); const o = this.o, g = this.g;
    this.help = 'Strut across together. Wait for a gap, then go. Dash to clear a lane.';
    this.chat = 1.5; this.st = { k: 0, warm: 0.2 }; this.own(rush(g, this.st)); this.slow = -9; this.said = 0;
    // one-way traffic, arriving in bunches with a gap behind each
    for (const l of this.lanes) {
      for (const c of l.cars) c.p.remove(); l.cars = []; l.dir = o.dir || l.dir; l.bunch = 0; l.v *= 0.9 + this.lanes.indexOf(l) * 0.08;
      for (let x = -this.span + this.r(0, 12); x < this.span;) { const n = 1 + Math.floor(this.r(0, 2.2)); for (let i = 0; i < n; i++) { this.car(l, x); x += 9; } x += l.v * l.gap; }
      l.next = this.r(0.2, 1.5);
    }
    const me = this.me, side = o.side || 1;
    this.view(() => { const s = this.along(me), f = this.side(me) * 0.7, c = this.at(Math.min(s - 6, -1.5 + Math.max(0, s - 7) * 0.9), f + 2.0 * side), t = this.at(s + 4, f); return { pos: [c.x, me.y + 4.2, c.z], at: [t.x, me.y + 0.5, t.z], fov: 55 + this.st.k * 6, k: 5 }; }, { yaw: Math.atan2(this.fx, this.fz) });
  }
  tick(dt, inp) {
    const g = this.g, close = this.close, hits = this.hits;
    // feed each lane ourselves
    for (const l of this.lanes) {
      l.next -= dt; const last = l.cars[l.cars.length - 1];
      if (l.next <= 0 && (!last || last.x > -this.span + 10)) { this.car(l, -this.span); if (l.bunch > 0) { l.bunch--; l.next = 0.9; } else { l.bunch = Math.floor(this.r(0, 2)); l.next = l.gap * this.r(0.9, 1.4); } }
      l.keep = l.next; l.next = 1e9;
    }
    super.tick(dt, inp);
    for (const l of this.lanes) l.next = l.keep;
    if (this.over) return;
    if (this.close > close && this.t - this.slow > 2.5) { this.slow = this.t; g.slowmo(K.strutSlowScale, K.strutSlowSec); g.toast('Close one', 'good'); g.sfx('perfect', 0.4); }
    if (this.hits > hits) g.over(`horn.${this.said++ % 2}`, { now: true });
    this.st.k = damp(this.st.k, this.hop > 0 ? 1 : 0, this.hop > 0 ? 12 : 3, dt);
    if ((this.chat -= dt) <= 0) { this.chat = K.strutChatEverySec; this.bark(this.o.chat); }
    const ry = Math.atan2(this.fx, this.fz); if (this.me.b.speed < 0.3) this.me.b.ry = ry;
    for (const f of this.group) if (f.p.b.speed < 0.3) f.p.b.ry = ry;
    g.intensity = 0.6 + 0.4 * clamp(this.along(this.me) / this.len, 0, 1);
  }
  draw(kit) {
    const { THREE } = kit;
    const strips = this.lanes.map(l => {
      // a strip 14 m long whose +V runs the way the traffic goes
      const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(l.w * 0.8, 14).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: kit.G.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: `uniform float uK, uT; varying vec2 vUv; void main(){ vec2 p = vUv - .5;
          float f = fract(p.y * 7.0 + abs(p.x) * 1.2 - uT * 2.5); float chev = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.14, 0.2, f)) * (1.0 - smoothstep(0.22, 0.3, abs(p.x)));
          float edge = smoothstep(0.5, 0.15, abs(p.y)) * smoothstep(0.5, 0.3, abs(p.x));
          gl_FragColor = vec4(vec3(1.4, 0.3, 0.1) * (0.06 + chev * 0.3) * edge * uK, 1.0); }` })));
      m.renderOrder = 5; m.rotation.y = Math.atan2(-this.fz * l.dir, this.fx * l.dir) + Math.PI; return m;
    });
    return {
      update: dt => {
        const off = this.side(this.me);
        this.lanes.forEach((l, i) => {
          let near = 99; for (const c of l.cars) { const rel = off * l.dir - c.x; if (rel > -c.L) near = Math.min(near, rel / c.v); }
          const q = this.at(l.s, off), m = strips[i]; m.position.set(q.x, 0.05, q.z);
          m.material.uniforms.uK.value = damp(m.material.uniforms.uK.value, clamp(1.8 - near, 0, 1), 8, dt || 0.016);
        });
      },
      dispose: () => scrap(kit),
    };
  }
}
Strut.id = 'cross';

const MOTORS = ['cab', 'cab', 'redbus', 'hatch', 'saloon', 'saloon2', 'hatch3', 'whitevan', 'cab'];
const cross = scene({
  id: 'cross', title: 'Four businessmen', place: 'Belgrave Road, London', set: 'terrace', look: 'day', lookMod: { sat: 1.15, con: 1.1, tint: [1.05, 1.0, 0.94], fog: 0.002 }, sun: [38, -60], amb: 'traffic', music: 'swagger', extra: FOLK,
  me: ['renton', [-17.5, 0, E], 'idle'],
  cast: { sickboy: ['sickboy', [-17.5, -1.15, E], 'proud'], begbie: ['begbie', [-17.5, 1.15, E], 'arms', { hold: BAG }], spud: ['spud', [-17.5, 2.25, E], 'look'] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), four = [sb, me, beg, spud], OFF = [-1.15, 0, 1.15, 2.25];
    const line = x => four.forEach((p, i) => p.place([x, OFF[i], E], 'idle').show());
    walkers(g, 5, 18.5, -38, -12); walkers(g, 4, 18.5, 14, 38);
    // the coach pulls in
    const bus = g.prop('coach', [-14.3, 60, N]);
    for (const p of four) p.hide();
    g.cam(cam([-17.5, 0.8, 2], [-14.3, 1.8, 30], 45, { atTo: [-14.3, 1.8, 14], dur: 3, dof: 0 }));
    g.sfx('bus'); drive(g, bus, [[-14.3, 45], [-14.3, 15]], 16, { stop: true });
    yield 2.4; g.sfx('brakes', 0.5, 0.7);
    // up the pavement, four abreast
    yield g.cut(() => {
      bus.z = 26; bus.v = 0;
      four.forEach((p, i) => { p.place([-20.2 + i * 1.05, 16, N], 'idle').show(); p.gait = 'swagger'; p.walk([-20.2 + i * 1.05, 2], { speed: 1.5, direct: true }); });
    }, 0.25);
    g.intensity = 0.8;
    g.cam(track(g, me, [0.5, 1.0, 6.5], [0.5, 1.3, 0], 50, { ry: N }));
    const vo = g.over('arrive');
    yield 2.4;
    g.cam(track(g, me, [0.2, 0.3, 3.4], [0.5, 0.45, 0], 55, { ry: N }));
    yield 1.5;
    g.cam(track(g, me, [0.5, 0.8, 5], [0.5, 1.3, 0], 50, { ry: N })); yield 0.3;
    yield g.freeze('BUSINESSMEN', 'Allegedly', { sec: 1.8 });
    yield g.any(vo, 4);
    yield g.cut(() => { bus.remove(); line(-17.5); }, 0.2);
    yield cover(g, 'cross', { '*': cam([-14.6, 1.3, 0.5], [-17.5, 1.5, 0.55], 60, { push: 0.08 }) });
    const leg = (to, dir, o) => g.play('cross', { to, dir, kerb: 1.5, group: ['sickboy', 'begbie', 'spud'], lanes: 3, speed: K.strutMps, gait: 'swagger', width: 4.5, hits: 4, weight: 0.7, span: 34,
      traffic: { models: MOTORS, speed: 10, gap: 2.4 }, chat: 'crossBark', ...o });
    // the far carriageway keeps moving meanwhile
    const other = traffic(g, [{ x: 6, dir: 1, z0: -60, z1: 60, n: 2, speed: 10 }, { x: 14, dir: 1, z0: -60, z1: 60, n: 2, speed: 9 }], MOTORS, { focus: 0, far: 60 });
    yield leg([-2.5, 0], -1, { goal: 'Cross to the middle like you own the place' });
    other.stop(); g.hush();
    const back = traffic(g, [{ x: -10, dir: -1, z0: -60, z1: 60, n: 2, speed: 11 }], MOTORS, { focus: 0, far: 60 });
    yield g.cut(() => line(2.5), 0.15);
    g.over('crossBark.2', { now: true });
    yield leg([17.5, 0], 1, { goal: 'Now the far side, to the hotel', side: -1, traffic: { models: MOTORS, speed: 11.5, gap: 2.1 } });
    back.stop(); g.hush();
    // the last few yards in slow motion, seen from the hotel steps
    yield g.cut(() => { four.forEach((p, i) => { p.place([11, -1.65 + i * 1.1, E], 'idle'); p.gait = 'swagger'; p.walk([18.5, -1.65 + i * 1.1], { speed: 1.4, direct: true }); }); }, 0.15);
    g.beat = 'strut';
    const cab = g.prop('cab', [14, -18, S]); drive(g, cab, [[14, -18], [14, -5.5]], 12, { stop: true });
    const st = { k: 0.3, warm: 0.25 }; const fx = rush(g, st);
    g.cam(cam([19.5, 0.9, 0.8], [12, 1.3, 0], 45, { to: [20.5, 1.2, 0.5], dur: 4, dof: 0.5 }));
    g.slowmo(0.5, 2.5); g.after(0.6, () => { g.sfx('brakes', 0.6); g.sfx('horn', 0.7); beg.act('wave', 1); });
    g.over('horn.0', { now: true });
    yield 3.4; fx.remove();
    yield g.cut(() => { cab.remove(); arrange(g, { renton: [17.6, -0.5, E], sickboy: [18.2, -1.6, E], begbie: [17.0, 0.7, E], spud: [17.8, 1.6, E] }); for (const p of four) p.gait = 'walk'; }, 0.2);
    yield quiet(g, 2);
    yield cover(g, 'hotelIn', { 0: cam([14.5, 1.0, 4.5], [23, 3.6, 0], 58, { to: [15.2, 1.2, 4.2], dur: 5, dof: 0.2 }), 1: cam([19.4, 1.75, -1.0], [18.2, 1.7, -1.6], 38, { dof: 0.6 }) });
    sb.walk([20.2, -0.6], { speed: 1.4, direct: true }); beg.follow(me, 1.5); spud.follow(me, 2);
    yield g.goto([19.6, 0], 'Into the hotel', { r: 1.3, cam: { yaw: E } });
    g.sfx('door'); yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ the hotel
const SUITE = { set: 'suite', place: 'Room 214', look: 'day', inside: 'dim', ins: { bakeI: 1.35, exp: 1.2, lampI: 0.7, sun: 0.8, bake: [0.85, 0.9, 1.0] }, amb: 'room' };
const NETS = [-1.8, 1.7].flatMap(z => [-1, 1].map(k => ({ x: 3.2, y: 1.8, z: z + k * 0.52, w: 0.28, h: 2.4, ry: -PI / 2 })));
function door(g, open) {
  const D = g.prop('s_hoteldoor', { x: -1.8, y: 0, z: 3.62, ry: open ? 1.45 : 0 });
  D.swing = (to, sec = 0.8) => { const a = D.ry; g.sfx(to ? 'creak' : 'door', 0.6); if (!to) g.after(sec, () => g.sfx('slam', 0.4, 1.2)); return g.tween(sec, u => { D.ry = lerp(a, to ? 1.45 : 0, u); }); };
  return D;
}

const andreas = scene({
  id: 'andreas', title: 'Andreas', ...SUITE, place: 'Upstairs at the Grand', music: 'tense',
  me: ['renton', [-6.5, 5.1, E]], cast: { sickboy: ['sickboy', [-5.6, 4.6, E]], begbie: ['begbie', [-6.6, 4.4, E], 'idle', { hold: BAG }], spud: ['spud', [-7.5, 4.9, E]], andreas: ['andreas', [5.6, 4.85, W], 'arms'] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), an = g.who('andreas'); g.intensity = 0.3;
    const D = door(g, false); const M = { k: 0.8, day: 0.8 }; mood(g, M);
    g.light([8.2, 2.0, 4.85], '#dfe8ff', 1.6, 9, { k: 'window' });
    sb.follow(me, 1.2); beg.follow(me, 1.8); spud.follow(me, 2.4);
    g.cam(cam([-4.5, 1.7, 4.85], [9, 1.5, 4.85], 40, { to: [-3.5, 1.7, 4.85], dur: 3 })); yield 2;
    yield g.goto([2.6, 4.85], 'Go and meet Sick Boy\'s contact', { r: 1.2, speed: 2, cam: { yaw: E, dist: 2.4, shoulder: 0.3 } });
    yield g.cut(() => {
      for (const p of [sb, beg, spud]) p.unfollow();
      arrange(g, { andreas: [5.6, 4.85, W], sickboy: [4.4, 4.35, E], renton: [3.3, 4.6, E], begbie: [4.3, 5.4, E], spud: [3.0, 5.3, E] });
      an.face(sb, true); sb.face(an, true); beg.face(an, true);
      M.k = 0.3; M.day = 0.5;
    }, 0.2);
    const key = g.light([5.0, 2.4, 4.85], '#ffd8b0', 0.3, 5);
    // silhouettes against the frosted glass
    const sil = cam([1.2, 1.75, 4.95], [5.6, 1.5, 4.85], 45, { push: 0.1, dof: 0.5 });
    const onA = cam([4.3, 1.68, 4.9], [5.6, 1.6, 4.85], 36, { dof: 0.7, push: 0.08 });
    const onS = cam([5.5, 1.68, 4.4], [4.4, 1.6, 4.35], 36, { dof: 0.7, push: 0.06 });
    const onB = cam([5.4, 1.68, 5.35], [4.3, 1.6, 5.4], 36, { dof: 0.7, push: 0.06 });
    const C = { andreas: onA, sickboy: onS, begbie: onB, '*': sil };
    sb.act('shake', 1); an.act('shake', 1);
    g.cam(sil); yield 1;
    yield g.freeze('ANDREAS', 'Knows a man', { sec: 1.6 });
    yield cover(g, 'andreas', { ...C, 0: sil });
    yield cover(g, 'andreas2', C);
    yield cover(g, 'andreas3', { '*': sil });
    yield g.cut(() => { M.k = 0.9; M.day = 0.9; key.p = [-0.5, 2.4, 4.85]; key.i = 0.8; key.r = 7; arrange(g, { andreas: [-0.4, 4.9, W], renton: [1.2, 4.9, W], sickboy: [1.8, 4.5, W], begbie: [2.4, 5.3, W], spud: [3.0, 4.7, W] }); }, 0.25);
    an.walk([-1.3, 4.4], { speed: 1.4, face: N });
    yield 0.8; an.act('knock', 1); g.sfx('knock'); yield 0.8;
    yield D.swing(1);
    an.walk([[-1.3, 2.8], [-0.4, 2.2]], { speed: 1.6 });
    for (const p of [sb, beg, spud]) p.follow(me, 1.3);
    yield g.goto([-1.3, 2.8], 'Go in', { r: 1.0 });
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ keeping your nerve
// Hold your gaze steady on the buyer while the room tugs at it.
class Nerve extends Play {
  static seated = true;
  start() {
    const g = this.g, o = this.o; this.controls = { move: 'x', moveLabel: 'Steady', act: 'Breathe' }; this.help = 'Keep your eyes front. Hold to breathe slowly; let go before you run out of air.';
    this.v = 0.1; this.vel = 0; this.fill = 0; this.outT = 0; this.air = 1; this.spent = false; this.next = 1.4; this.warn = 0; this.dir = 1; this.n = 0; this.beat = 0; this.sec = o.sec || K.nerveSec;
    const [P, A] = o.view, yaw = Math.atan2(A[0] - P[0], A[2] - P[2]), L = Math.hypot(A[0] - P[0], A[2] - P[2]);
    g.cam(fnCam(() => { const y = yaw - this.v * 0.75; return { pos: P, at: [P[0] + Math.sin(y) * L, A[1] + Math.sin(g.time * 1.3) * 0.03, P[2] + Math.cos(y) * L], fov: 55 - this.fill * 8, roll: this.v * 0.05 }; }));
    this.me.hide();
  }
  tick(dt, inp) {
    const g = this.g, o = this.o, z = this.easier(K.nerveZone);
    this.next -= dt;
    if (this.next <= 0 && !this.warn) { this.warn = K.nerveWarnSec; this.dir = this.n % 2 ? -1 : 1; const j = o.jolts[this.n++ % o.jolts.length]; g.sfx(j.sfx || 'creak', 0.6); g.toast(j.text, 'bad'); if (j.say) g.over(j.say, { now: true }); j.fn?.(); }
    if (this.warn > 0 && (this.warn -= dt) <= 0) { this.warn = 0; this.vel += this.dir * this.harder(K.nerveJolt, 0.5); this.next = K.nerveJoltEverySec * this.r(0.8, 1.2); }
    const breathe = inp.held && !this.spent;
    this.air = clamp(this.air + (breathe ? -0.3 : 0.35) * dt, 0, 1); if (this.air <= 0) { this.spent = true; g.sfx('gasp', 0.5); } if (this.spent && this.air > 0.4) this.spent = false;
    if (inp.act && breathe) g.sfx('breath', 0.5);
    const calm = breathe ? 0.35 : 1;
    this.vel += ((Math.sin(this.t * 1.1) + Math.sin(this.t * 2.3 + 1) * 0.6) * this.harder(K.nerveDriftPerSec) * calm + (inp.x || 0) * K.nervePushPerSec) * dt;
    this.vel *= Math.exp(-(breathe ? 3 : 1.4) * dt); this.v = clamp(this.v + this.vel * dt, -1, 1);
    const ok = Math.abs(this.v) < z; if (ok) this.fill += dt / this.sec; else this.outT += dt;
    if ((this.beat -= dt) <= 0) { this.beat = ok ? 1.0 : 0.5; g.sfx('heartbeat', ok ? 0.35 : 0.7); }
    g.show({ k: 'balance', v: this.v, zone: z, label: this.warn ? 'Steady…' : 'Eyes front', left: o.left, right: o.right });
    g.meter('wait', 'Waiting', this.fill); g.meter('air', this.spent ? 'Catch your breath' : 'Breath', this.air, { kind: this.spent ? 'bad' : 'warn' });
    g.grade({ drain: ok ? 0.1 : 0.4, hurt: clamp(this.outT / K.nerveOutSec, 0, 1) * 0.4 }, 3); g.intensity = ok ? 0.4 : 0.8;
    if (this.fill >= 1) { g.sfx('breath', 0.6, 0.8); this.finish(clamp(1 - this.outT / K.nerveOutSec, 0.3, 1), {}, 0.3); }
    else if (this.outT > this.easier(K.nerveOutSec)) this.fail('You lost your nerve');
  }
  auto() { return { x: clamp(-(this.v * 4 + this.vel * 2), -1, 1), held: this.air > 0.5 && Math.abs(this.v) > 0.15 }; }
  draw(kit) {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); float e = smoothstep(0.75 - uK * 0.35, 1.15 - uK * 0.3, length(p)); c = vec4(0.02, 0.0, 0.0, e * (0.35 + 0.5 * uK));`, { uK: { value: 0 } });
    return { update: () => { u.uK.value = clamp(Math.abs(this.v) * 1.2, 0, 1); }, dispose: () => scrap(kit) };
  }
  end_() { this.me.show(); }
}
Nerve.id = 'nerve';

const TOP = cam([-2.6, 3.5, 3.2], [0.4, 0.4, -1.0], 72, { dof: 0 });
const deal = scene({
  id: 'deal', title: 'Sixteen grand', ...SUITE, music: 'tense', extra: ['londoner', 'londoner2', 'man', 'woman', 'man3'],
  me: ['renton', [-1.2, 2.6, N]],
  cast: { buyer: ['buyer', 'buyer', 'sit', { fixed: true }], minder: ['hardman', 'minder', 'sit', { fixed: true, extra: true }], andreas: ['andreas', [-0.6, 1.8, N]],
    sickboy: ['sickboy', [-1.3, 4.3, N]], begbie: ['begbie', [-0.6, 4.9, N], 'idle', { hold: BAG }], spud: ['spud', [0.2, 5.1, N]] },
  *run(g) {
    const me = g.me, by = g.who('buyer'), sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), an = g.who('andreas'); g.intensity = 0.3;
    nets(g, NETS); const D = door(g, true);
    g.light([1.2, 2.2, -0.6], '#e8eeff', 0.4, 6, { k: 'window' });
    // the room from above, as in the film
    g.cam(cam([-2.6, 3.5, 3.2], [0.4, 0.4, -1.0], 72, { to: [-2.3, 3.45, 2.9], dur: 5, dof: 0 }));
    sb.walk([0.4, 0.2], { speed: 1.5, face: by }); beg.walk([0.6, 1.4], { speed: 1.5, face: by }); spud.walk([-0.9, 1.3], { speed: 1.4, face: by });
    yield 3;
    yield g.goto([1.0, 0.9], 'Step inside', { r: 1.2 });
    const SPOT = { sickboy: [0.7, -0.9], renton: [1.3, 0.1], begbie: [2.0, 0.9], spud: [0.0, 0.3] };
    const stand = () => { for (const id in SPOT) { const p = g.who(id); p.place([...SPOT[id], 0], 'idle'); p.face(by, true); } };
    yield g.cut(() => { stand(); an.place([-1.3, 3.0, S]); }, 0.2);
    an.walk([-1.3, 4.8], { speed: 1.6, direct: true }); g.after(1.2, () => { an.hide(); D.swing(0, 0.6); });

    const bh = eyes(g, by);
    const onB = cam([bh[0] - 1.5, bh[1] + 0.15, bh[2] + 0.75], [bh[0], bh[1] - 0.1, bh[2]], 36, { dof: 0.7, push: 0.06 });
    const onB2 = cam([bh[0] - 1.9, bh[1] + 0.35, bh[2] - 0.6], [bh[0], bh[1] - 0.2, bh[2]], 40, { dof: 0.6, push: 0.06 });
    const fromB = p => { const h = eyes(g, p), dx = bh[0] - h[0], dz = bh[2] - h[2], l = Math.hypot(dx, dz); return cam([h[0] + dx / l * 1.15 - dz / l * 0.2, h[1] - 0.12, h[2] + dz / l * 1.15 + dx / l * 0.2], [h[0], h[1] - 0.08, h[2]], 32, { dof: 0.7, push: 0.06 }); };
    const wide = cam([-2.2, 1.7, 2.6], [1.4, 1.2, -1.0], 55, { push: 0.05 });
    const rev = cam([2.3, 1.75, -1.6], [0.6, 1.4, 0.5], 62, { push: 0.05 });
    const C = { buyer: cycle(onB, onB2), renton: () => fromB(me), sickboy: () => fromB(sb), begbie: () => fromB(beg), spud: () => fromB(spud), '*': wide };
    const G = group(g, [...GANG, 'buyer'], { wide, cams: C });

    yield G.say('hello', { 0: onB });
    yield g.freeze('THE BUYER', 'Has all day', { sec: 1.6 });
    yield cover(g, 'clocked', { '*': rev });
    // the bag goes onto the bed
    beg.walk([0.75, -1.5], { speed: 1.3, face: W }); yield 1.6;
    beg.hold(null); const bag = g.prop(BAG, [-0.2, 0.6, -1.9, 0.3]); g.sfx('thud', 0.6);
    yield G.say('inspect', { 0: onB });
    yield g.cut(() => { by.place([0.65, -2.2, W], 'lean'); beg.place([2.2, 1.2, 0], 'arms'); beg.face(by, true); me.place([0.9, 0.6, N], 'nervous'); sb.place([1.5, -0.2, N + 0.3], 'arms'); spud.place([-0.6, 0.6, N - 0.3], 'nervous'); }, 0.25);
    g.sfx('zip', 0.5);
    yield cover(g, 'nerve', { 0: cam([2.2, 1.6, 2.6], [0.3, 1.2, -1.6], 55, { push: 0.1 }), 1: cam([1.2, 1.65, -0.5], [0.9, 1.6, 0.6], 34, { dof: 0.8, push: 0.15 }) });
    yield g.play(Nerve, { goal: 'Keep your nerve while he takes his time', view: [[0.9, 1.62, 0.5], [0.4, 1.2, -2.2]], left: 'The door', right: 'Franco', soft: true, quiet: true,
      jolts: [{ text: 'Spud is fidgeting', say: 'nerveBark.0', sfx: 'creak' }, { text: 'Franco shifts his weight', say: 'nerveBark.1', sfx: 'step' }, { text: 'A siren outside', sfx: 'siren', say: 'nerveBark.2' }, { text: 'Footsteps in the corridor', sfx: 'step' }] });
    g.hush();
    // ordinary people on their way to work, down in the street
    const WALKERS = ['londoner', 'londoner2', 'man', 'woman', 'man3', 'londoner2', 'londoner', 'woman'];
    const below = WALKERS.map((m, i) => { const far = i > 5, x = far ? 17.5 + (i - 6) * 1.2 : 5.2 + (i % 3) * 0.9, d = i % 2 ? 1 : -1, z = 1.0 + (i % 6) * 0.5 - 1.2 - d * (2.5 + (i % 3) * 1.3), p = g.add('b' + i, m, { x, y: -4.88, z, ry: d > 0 ? S : N }, { extra: true, fixed: true, free: true, hold: i % 3 === 0 ? 'briefcase' : undefined }); const v = 1.2 + (i % 3) * 0.15; g.every(dt => { p.b.z += d * v * dt; p.b.speed = v; }); return p; });
    const cab = g.prop('cab', { x: 10.2, y: -5, z: 14, ry: N }); g.tween(6, u => { cab.z = 14 - u * 40; cab.v = 6.6; }, 'linear'); g.after(5.5, () => { cab.hidden = true; });
    const day = g.light([8, 0, 1], '#e8eeff', 2.5, 16, { k: 'fill' });
    // leaning out past the nets
    yield cover(g, 'window', { '*': cam([3.7, 1.7, 2.0], [7.4, -4.6, 0.8], 55, { to: [3.9, 1.6, 1.8], dur: 7, dof: 0 }) });
    for (const p of below) p.remove(); cab.remove(); day.remove();

    // the haggle. It always ends at sixteen; what is at stake is your composure.
    yield g.cut(() => { by.place('buyer', 'sit'); stand(); }, 0.25);
    g.beat = 'haggle'; g.intensity = 0.5;
    const price = v => g.meter('price', 'Asking price', v / 20, { text: `£${v},000`, kind: 'warn' });
    const talk = (rounds, o = {}) => parley(g, { goal: 'Haggle without losing your composure', meter: 'Composure', start: g.flags.cool ?? 0.6, need: 0, limit: 10, weight: 0.5, quiet: true, cover: { ...C, ask: () => fromB(me) }, rounds, onPick: (i, c, T) => { g.flags.cool = T.v; o.pick?.(c); }, ...o });
    yield G.say('ask', { 0: onB });
    yield talk([round(g, 'twenty', [0.15, 0.05], { keys: ['A', 'B'], ask: false, q: 'Name your price' })]);
    yield G.say('twenty', {}, { 0: () => beg.act('yes', 0.8) });
    price(20);
    yield G.say('fifteen', { 0: onB }, { 0: () => price(15) });
    yield cover(g, 'drag', { 0: onB2, 1: fromB(me) });
    const r19 = round(g, 'nineteen', [0.1, 0.0], { keys: ['A', 'B'], q: 'Counter-offer' }); for (const c of r19.opts) c.reply = 'nineteenR';
    yield talk([r19, round(g, 'eighteen', [0.05, -0.2, 0.15], { keys: ['A', 'B', 'C'], q: 'He is not budging' })], { pick: c => price(c.say.startsWith('nineteen') ? 19 : 18) });
    sb.look(me);
    yield G.say('push'); sb.look(null);
    yield G.say('sixteen', { 0: fromB(beg), 1: onB }, { 0: () => { price(16); g.shake(0.2); } });
    yield G.say('sixteen2');
    g.meter('price', null);

    // counting it out
    yield g.cut(() => {
      bag.x = 0.9; bag.y = 0; bag.z = -3.2; by.place([0.6, -2.5, W], 'lean');
      arrange(g, { renton: [-1.5, -1.8, E], sickboy: [-1.5, -2.7, E], begbie: [0.5, -1.0, N + 0.8], spud: [-1.3, -0.9, 2.4] });
    }, 0.3);
    const kase = g.prop('s_cashcase', { x: -0.4, y: 0.6, z: -2.55, ry: S }); g.sfx('click'); g.music('heist'); g.intensity = 0.3;
    const over = cam([-0.4, 2.4, -1.0], [-0.4, 0.6, -2.2], 50, { dof: 0.5, push: 0.1 });
    let n = 0; const lay = k => { for (let i = 0; i < k; i++) { const j = n++; g.after(i * 0.45, () => { const P = g.prop('s_bundle', { x: -0.4, y: 0.78, z: -2.55, ry: 0 }); g.glide(P, { x: -0.7 + (j % 4) * 0.2, y: 0.6, z: -2.05 + Math.floor(j / 4) * 0.14, ry: (j * 0.7) % 0.3 }, 0.35, { arc: 0.15 }); g.after(0.35, () => { g.sfx('cash', 0.6, 1 + j * 0.05); g.meter('paid', 'Counted out', (j + 1) / 8, { text: `£${(j + 1) * 2},000` }); }); }); } };
    yield cover(g, 'count', { 0: cam([-0.9, 1.6, -1.9], [0.35, 1.4, -2.5], 40, { dof: 0.6 }), 1: over, 2: over }, { 1: () => lay(2), 2: () => lay(2) });
    yield cover(g, 'countVo', { '*': cam([-0.4, 1.5, -1.75], [-0.4, 0.72, -2.55], 45, { dof: 0.8, push: 0.2 }) });
    yield cover(g, 'count2', { '*': over }, { 0: () => lay(4) });
    yield 1.2; g.meter('paid', null);
    yield g.cut(() => {
      for (const id in g.props) if (g.props[id].model === 's_bundle') g.props[id].remove();
      kase.remove(); bag.remove(); by.place([-0.9, 2.3, 2.6], 'idle'); by.hold(BAG); by.fixed = false;
      arrange(g, { renton: [0.6, 0.6, -0.7], sickboy: [1.2, -0.2, -0.8], begbie: [-0.4, 0.6, -0.3], spud: [0.9, 1.6, -1.2] }); for (const id of GANG) g.who(id).face(by, true);
      beg.hold('cashbag');
    }, 0.3);
    const G2 = group(g, ['buyer', 'begbie'], { dist: 1.6, cams: { begbie: cam([-0.9, 1.65, 1.7], [-0.4, 1.55, 0.6], 34, { dof: 0.7, push: 0.06 }) } });
    yield G2.say('bye'); yield G2.say('bye2');
    g.cam(cam([1.8, 1.8, -1.0], [-1.2, 1.3, 3.2], 50));
    D.swing(1, 0.5); yield by.walk([-1.3, 4.6], { speed: 1.8, direct: true }); by.hide(); yield D.swing(0, 0.5);
    g.music(null); yield 0.6;
  },
});

// ------------------------------------------------------------ one moment
const moment = scene({
  id: 'moment', title: 'For one moment', ...SUITE, look: 'golden', inside: 'warm', ins: { exp: 1.2, bakeI: 1.4, sun: 1.2 }, music: null, card: false,
  me: ['renton', [1.1, 0.6, -2.4]], cast: { sickboy: ['sickboy', [-0.6, -0.2, 0.8]], begbie: ['begbie', [0.8, -0.6, -0.8]], spud: ['spud', [-0.5, 1.1, 2.4]] },
  props: { bag: ['cashbag', [0.3, 0, 0.3, 0.6]] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), four = [me, sb, beg, spud], c = [0.2, 1.3, 0.3];
    nets(g, NETS, 2.2); door(g, false);
    for (const p of four) p.face([c[0], c[2]], true);
    g.cam(cam([-2.4, 1.7, 2.8], c, 55)); yield 0.8;
    g.music('spree'); g.intensity = 1; g.sfx('cheer'); g.burst('notes', c, 30, 1.2);
    const st = { warm: 0.25, k: 0 }; rush(g, st);
    const G = group(g, GANG, { wide: TOP, cams: { spud: cam([0.5, 1.5, 0.4], [-0.5, 1.55, 1.1], 50), begbie: cam([0.5, 1.55, 0.6], [0.8, 1.6, -0.6], 50), sickboy: cam([0.5, 1.5, 0.1], [-0.6, 1.55, -0.2], 50) } });
    yield G.say('cheer', {}, { 0: () => { spud.pose('cheer'); me.pose('cheer2'); }, 1: () => { beg.pose('cheer2'); me.place([1.5, 0.9, -2.4], 'cheer2'); g.burst('notes', c, 20); }, 2: () => { sb.pose('cheer'); g.sfx('laugh'); } });
    g.beat = 'moment';
    g.cam(orbit(g, c, 2.7, 0.9, -1.2, 0.3, 58));
    // the celebration plays out by itself and earns nothing
    for (const p of four) p.pose(p === me || p === beg ? 'cheer2' : 'cheer');
    g.sfx('cheer', 0.7); yield g.tween(2.4, u => { st.warm = 0.25 + u * 0.25; });
    g.burst('notes', c, 30, 1.2); g.sfx('cheer');
    g.cam(TOP); yield 0.5;
    yield g.freeze('FRIENDS', 'For one moment', { say: 'moment' });
    g.music('numb'); g.intensity = 0.3;
    g.tween(5, u => { st.warm = 0.5 * (1 - u); });
    g.grade({ drain: 0.6 }, 0.5);
    yield cover(g, 'moment2', { 0: orbit(g, c, 2.7, 1.0, 0.4, -0.15, 55), 1: () => angle(g, me, 0.35, 1.3, 0, 32, { push: 0.25 }) }, { 1: () => { me.pose('idle'); me.mood('cold'); } });
    yield out(g, 1);
  },
});

export default chapter({ id: 'deal', lines, games: { cross: Strut }, scenes: [handover, coach, cross, andreas, deal, moment] });
