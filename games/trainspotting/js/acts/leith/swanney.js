// Mother Superior: the red room, a hundred worries, everybody's advice and a decision that doesn't hold.
import { chapter, scene } from '../../core/script.js';
import { Play } from '../../play/base.js';
import lines from './lines/swanney.js';
import { N, PI, ask, round, over, cuts, cover, camAt, camOn, ots, fr, end, cast, clamp, lerp, damp, label, dispose, headOf, Parley, roam, single } from './kit.js';

const ROOM = { set: 'swanney', look: 'overcast', inside: 'squalid', amb: 'flat', grade: { haze: 0.25, grain: 0.2 } };
const MAT = { dy: 0.13 };

const WORRIES = ['RENT', 'LECCY', 'BILLS', 'MUM', 'DAD', 'HIBS', 'WORK', 'THE DOLE', 'OVERDRAWN', 'FINAL NOTICE', 'FUTURE', 'DENTIST', 'COUNCIL TAX', 'MONDAY', 'TV LICENCE', 'GAS BILL', 'NO MATES', 'HANGOVER', 'THE GIRO', 'POLIS'];

// A hundred worries crowd in from either side. Bat them off until there are simply too many.
class Worries extends Play {
  static id = 'worries';
  static seated = true;
  start() {
    const g = this.g, me = this.mine();
    this.controls = { move: 'x', moveLabel: 'Bat away', act: 'Bat away' }; this.help = 'Bat the worries away as they close in.';
    this.c = headOf(g, me); this.list = []; this.next = 0.6; this.cool = 0; this.got = 0; this.miss = 0; this.k = 0; this.sec = N.worrySec; this.px = 0; this.pulse = 0; this.shut = 0;
    this.own({ remove: () => { if (!this.result) g.hush(); } });
    g.over(this.o.lines, { now: true });
    this.view(() => { const u = this.t / this.sec, s = this.pulse * 0.04; return { pos: [this.c.x + Math.sin(this.t * 40) * s, this.c.y + lerp(2.9, 2.5, u), this.c.z + 0.55], at: [this.c.x, this.c.y, this.c.z + 0.25], fov: 62 + this.pulse * 4, roll: Math.sin(this.t * 0.7) * 0.08 }; });
  }
  tick(dt, inp) {
    const g = this.g, u = clamp(this.t / this.sec, 0, 1);
    if (this.shut > 0 || this.t >= this.sec) {
      // all hundred fall into one
      if (!this.shut) { g.show(null); g.timer(null); g.sfx('whoosh', 1, 0.5); this.prompt = ''; }
      this.shut += dt / N.worryShutSec;
      if (this.shut >= 1) { g.sfx('thud', 0.8, 0.6); this.finish(clamp(0.5 + this.got / Math.max(1, this.got + this.miss) * 0.5, 0.4, 1), {}, 0.5); }
      return;
    }
    this.pulse = damp(this.pulse, 0, 8, dt); this.cool -= dt;
    if ((this.next -= dt) <= 0) {
      this.next = lerp(N.worryEverySec, N.worryEverySec * 0.28, u * u);
      const side = this.k < 2 ? (this.k ? 1 : -1) : this.rand() < 0.5 ? -1 : 1;
      this.list.push({ text: WORRIES[this.k++ % WORRIES.length], side, d: 1, y: this.r(-0.75, 0.75), v: N.worrySpeed * lerp(0.8, 1.5, u), st: 0, t: 0, spin: this.r(-0.3, 0.3) });
      g.sfx('paper', 0.5, this.r(0.8, 1.3));
    }
    const sx = Math.abs(inp.x || 0) > 0.5 ? Math.sign(inp.x) : 0;
    let hit = sx && sx !== this.px ? sx : 0; this.px = sx;
    const live = this.list.filter(w => !w.st).sort((a, b) => a.d - b.d);
    if (!hit && this.pressed()) hit = live[0]?.side || 0;
    if (hit && this.cool <= 0) {
      this.cool = N.worryCoolSec;
      const w = live.find(w => w.side === hit);
      if (w) { w.st = 1; w.t = 0; this.got++; g.sfx('slap', 0.5, 1 + (this.got % 6) * 0.06); g.burst('paper', this.at(w), 6, 0.6); }
      else g.sfx('whoosh', 0.3, 1.4);
    }
    for (const w of this.list) {
      w.t += dt;
      if (!w.st) { w.d -= w.v * dt; if (w.d <= N.worryZone) { w.st = -1; w.t = 0; this.miss++; this.pulse = 1; g.sfx('thud', 0.5); g.shake(0.2); if (u > 0.75 || !g.voice) this.bark(this.o.barks); } }
      else if (w.st > 0) { w.d += dt * 2.5; w.y -= dt * 0.8; }
    }
    this.list = this.list.filter(w => w.st === 0 || (w.st > 0 ? w.d < 1.6 : w.t < 0.4));
    if (u > 0.7 && (this.bt = (this.bt ?? 0) - dt) <= 0) { this.bt = 1.6; if (!g.voiceQ.length) g.over(g.lines(this.o.barks)[(this.bi = (this.bi ?? -1) + 1) % 6], { now: true }); }
    g.grade({ warp: u * 0.5, drain: 0.3 + u * 0.3, hurt: this.pulse * 0.5 }, 6); g.intensity = 0.4 + u * 0.6;
    g.meter('w', 'Worries', clamp(0.1 + u * 0.9, 0, 1), { kind: u > 0.6 ? 'bad' : 'warn', text: String(Math.round(lerp(3, 100, u * u))) });
    this.prompt = live[0] && live[0].d < 0.6 ? (live[0].side < 0 ? 'Bat left' : 'Bat right') : '';
  }
  // Camera looks down with +X to the right.
  at(w) { const k = 1 - this.shut; return { x: this.c.x + w.side * (0.15 + w.d * 1.6) * k, y: this.c.y + 0.7, z: this.c.z + 0.25 + w.y * w.d * 1.1 * k }; }
  auto() { const w = this.list.find(w => !w.st && w.d < 0.55); return w && this.t < this.sec * 0.8 ? { act: true } : {}; }
  draw(kit) {
    const made = new Map(), pool = {};
    const get = t => { const L = pool[t] ||= []; return L.pop() || label(kit, t, { w: 1.0, h: 0.26, fg: '#f4ecd8', bg: 'rgba(150,20,14,0.92)' }); };
    return {
      update: () => {
        for (const w of this.list) {
          let s = made.get(w); if (!s) { s = get(w.text); s.mesh.visible = true; s.mesh.material.depthTest = false; made.set(w, s); }
          const p = this.at(w); s.mesh.position.set(p.x, p.y, p.z); s.mesh.quaternion.copy(kit.camera.quaternion); s.mesh.rotateZ(w.spin + (w.st > 0 ? w.t * 8 : Math.sin(w.t * 9) * 0.05));
          const k = (w.st < 0 ? 1 + w.t * 3 : 1) * (1 - this.shut * 0.9); s.mesh.scale.setScalar(k); s.mesh.material.opacity = w.st < 0 ? Math.max(0, 1 - w.t * 2.5) : 1;
        }
        for (const [w, s] of made) if (!this.list.includes(w)) { s.mesh.visible = false; pool[w.text].push(s); made.delete(w); }
      },
      dispose: () => dispose(kit),
    };
  }
}

// The one worry left: a red point, and walls closing round it.
function oneWorry(g, c) {
  const S = { k: 0, wall: 0 };
  const h = g.gfx(kit => {
    const { THREE } = kit;
    const dot = kit.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.03, 0.02) })));
    dot.position.set(c.x, c.y + 0.6, c.z - 0.45);
    const box = kit.add(new THREE.Group()); box.position.set(c.x, 0, c.z + 0.3);
    const m = new THREE.MeshBasicMaterial({ color: 0x050202, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    const walls = [0, 1, 2, 3].map(i => { const w = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-PI / 2), m); w.renderOrder = 5; w.userData.i = i; box.add(w); return w; });
    let t = 0;
    return { update(dt) { t += dt; dot.scale.setScalar(Math.max(0.001, S.k * (1 + Math.pow(Math.max(0, Math.sin(t * 5)), 8) * 0.5))); box.visible = S.wall > 0; const r = lerp(4, 0.95, S.wall) + 4;
      for (const w of walls) { const i = w.userData.i, a = i * PI / 2; w.position.set(Math.sin(a) * r * (i % 2 ? 0.985 : 1), 1.3, Math.cos(a) * r * (i % 2 ? 1 : 1.01)); } }, dispose: () => dispose(kit) };
  });
  S.remove = () => h.remove(); return S;
}

const folk = () => ({
  swanney: ['swanney', 'host', 'arms'], sickboy: ['sickboy', 'f4', 'sitGround'], allison: ['allison', [-0.9, -2.3, 1.9], 'sitGround'],
  spud: ['spud', 'f0', 'lie', MAT], nod: ['man2', 'sofa', 'slump', { extra: true, eyes: true }], nod2: ['woman3', 'f1', 'recline', { extra: true, eyes: true }],
});

// Eases the glare of the red window while people talk in front of it.
function soften(g, k) {
  return g.gfx(({ view }) => {
    const set = view.set; if (!set) return {};
    const was = set.lights; set.lights = was.map(l => l.i >= 2 ? { ...l, i: l.i * k } : l);
    return { dispose() { set.lights = was; } };
  });
}

// Sit down beside someone for a word.
function squat(g, who, at, anim = 'sitGround') { const p = g.who(who); g.me.place(at, anim); g.me.face(p, true); return p; }
function rise(g) { const q = g.w.free(g.pos(g.me)); g.me.place(q, 'idle'); g.autoCam(); }

export default chapter({ id: 'swanney', lines, games: { worries: Worries, parley: Parley }, scenes: [
  scene({ id: 'room', title: 'Mother Superior', place: "Swanney's, Leith", ...ROOM, music: 'drift', me: ['renton', [0.2, 1.3, 0], 'lie'], cast: folk(),
    *run(g) {
      const [swan, sick, ali, spud] = cast(g, 'swanney', 'sickboy', 'allison', 'spud'), me = g.me;
      sick.face(ali, true); ali.face(sick, true);
      // straight down onto the carpet, then out across the room
      yield cuts(g, 'open', [
        camAt([0.2, 1.3, 0.8], [0.2, 0.1, 0.65], 50, { to: [0.2, 3.1, 1.0], atTo: [0.2, 0, 0.9], dur: 5, dof: 0.2 }),
        camAt([-0.6, 0.45, 1.9], [1.2, 0.6, -2.4], 55, { to: [-0.4, 0.5, 1.5], dur: 6 }),
        camAt([2.6, 2.3, 3.6], [-0.8, 0.8, -2.4], 60, { to: [1.8, 2.0, 3.0], dur: 8, dof: 0.15 }),
      ]);
      yield over(g, 'welcome', camAt([0.3, 1.4, 1.6], [0, 1.3, 4.3], 48, { to: [0.1, 1.35, 2.3], dur: 5 }));
      yield g.cut(() => { me.place([0.95, -3.0, 0], 'sitGround'); spud.place('f0', 'recline'); spud.face(me, true); me.face(spud, true); });
      yield cover(g, 'wake', { spud: camOn(g, spud, { a: 0.5, d: 1.3, h: 0.1, fov: 40 }), renton: camOn(g, me, { a: -0.5, d: 1.3, h: 0.1, fov: 40 }) }, { at: { 2: camAt([1.2, 1.25, -1.5], [1.75, 0.75, -2.75], 62) } });
      spud.place('f0', 'lie'); me.place([0.4, -0.6, -2.6], 'idle');

      const look = (at, lab, ref, cam, h = 1.3) => ({ at, label: lab, opt: true, h, r: 1.5, run: function* () { const hid = [me, swan]; hid.forEach(p => p.hide()); const L = g.light([cam.pos[0], cam.pos[1] + 0.6, cam.pos[2]], '#ffc8a0', 0.8, 4); yield over(g, ref, cam); L.remove(); hid.forEach(p => p.show()); } });
      yield roam(g, 'See who else is awake', [
        { at: sick, label: 'Hear Sick Boy out', h: 1.35, run: function* () {
          squat(g, sick, [0.1, -1.6, 0]); sick.face([-0.6, -2.0], true); ali.face([0.2, -2.3], true);
          const cv = { sickboy: [camOn(g, sick, { a: 0.1, d: 1.3, fov: 38 }), camOn(g, sick, { a: 0.3, d: 1.05, h: -0.1, fov: 36 })], allison: camOn(g, ali, { a: 0.1, d: 1.3, fov: 38 }), renton: camOn(g, me, { a: -0.5, d: 1.3, fov: 38 }) };
          yield cover(g, 'bond', cv, { at: { 0: camAt([1.3, 1.0, -1.9], [-0.4, 0.7, -2.4], 55) }, keep: true });
          yield ask(g, 'Your verdict?', 'bond', 'ABC', { cover: cv, hold: cv.sickboy[0], keep: true });
          yield cover(g, 'bond2', cv, { at: { 2: camOn(g, sick, { a: 0.2, d: 0.9, fov: 30 }) } });
          sick.face(ali, true); ali.face(sick, true); rise(g);
        } },
        { at: spud, label: 'Check on Spud', h: 0.9, run: function* () {
          squat(g, spud, [1.4, -2.8, 0], 'kneelUp');
          const h = headOf(g, spud);
          yield cover(g, 'spud', { spud: [camAt([h.x - 0.1, 1.5, h.z + 0.25], [h.x, h.y, h.z], 45), camAt([h.x - 0.6, 0.5, h.z + 0.9], [h.x, h.y, h.z], 40)], renton: fr(me, 'close', 0.5) });
          rise(g);
        } },
        { at: ali, label: 'Ask after Allison', h: 1.35, run: function* () {
          swan.hide(); squat(g, ali, [-1.2, -1.1, 0], 'kneelUp'); ali.face(me, true);
          const cv = { allison: [camOn(g, ali, { a: 0.45, d: 1.2, fov: 36 }), camOn(g, ali, { a: 0.25, d: 1.0, fov: 32 })], renton: fr(me, 'close', -0.5) };
          yield cover(g, ['allison', 'allison2'], cv, { at: { 2: camAt([-1.4, 1.2, -1.6], [-3.8, 1.2, -2.5], 40, { to: [-1.9, 1.2, -1.8], dur: 4 }) } });
          swan.show(); ali.face(sick, true); rise(g);
        } },
        { at: swan, label: 'Pay your respects', r: 1.6, run: function* () {
          me.place([-1.0, -1.5, 0], 'idle'); me.face(swan, true); swan.face(me, true); swan.pose('idle');
          yield cover(g, 'swanneyChat', { swanney: [ots(g, me, swan, { side: 1 }), camOn(g, swan, { a: 0.3, d: 1.1, fov: 34 })], renton: ots(g, swan, me, { side: -1, back: 0.6 }) });
          swan.place('host', 'arms');
        } },
        look('redwin', 'The red window', 'window', camAt([-1.3, 1.5, -1.9], [-2.2, 1.8, -4.3], 50, { to: [-1.6, 1.6, -2.5], dur: 6 }), 1.8),
        look('chalk', 'Read the chalk', 'chalk', camAt([0.5, 1.3, 2.2], [0, 1.25, 4.3], 50)),
        look('mattress', 'Inspect the mattress', 'mattress', camAt([-1.2, 1.5, 1.9], [-2.5, 0.1, 0.8], 50), 0.6),
        look('phone', 'The dead phone', 'blower', camAt([-2.0, 0.9, 3.1], [-2.6, 0.38, 3.75], 45), 0.8),
        look('back', 'The back room', 'backdoor', camAt([-1.6, 1.3, -2.3], [-3.8, 1.2, -2.5], 45, { to: [-2.2, 1.3, -2.4], dur: 6 })),
      ], { unit: 'seen', gait: 'walkSlow', speed: 1.7 });

      // the cost
      yield g.cut(() => { me.place([0.2, 1.3, 0], 'lie'); ali.place([-0.9, -1.6, 1.5], 'recline'); });
      g.music('tense');
      yield cuts(g, 'cost', [camAt([1.1, 0.3, 0.2], [0.2, 0.2, 0.65], 45, { to: [0.9, 0.3, 0.3], dur: 6 }), camAt([0.2, 2.0, 1.4], [0.2, 0.2, 0.9], 55, { to: [0.2, 3.1, 1.2], dur: 5 })]);
      yield g.play('worries', { goal: 'Keep a hundred worries at bay', lines: 'worries', barks: 'worryBarks', weight: 0 });
      g.hush(); g.music(null); g.amb('drone');
      const c = headOf(g, me), W = oneWorry(g, c);
      g.grade({ haze: 0.5, warp: 0.2 }, 2); g.tween(1.2, u => { W.k = u; }, 'back');
      const beat = g.fork(function* () { for (;;) { g.sfx('heartbeat', 0.6); yield 1.25; } });
      yield cuts(g, 'oneWorry', [camAt([c.x, 3.0, c.z + 0.6], [c.x, 0.2, c.z + 0.3], 60, { to: [c.x, 2.4, c.z + 0.55], dur: 12, dof: 0 }), null, null],
        { on: { 2: () => g.tween(4, u => { W.wall = u; }) } });
      beat.cancel(); W.remove(); g.ungrade(3); g.amb('flat');
      yield over(g, 'drawback', camAt([c.x + 0.5, 0.9, c.z + 0.3], [c.x, c.y, c.z], 45, { to: [c.x + 0.3, 0.75, c.z + 0.2], dur: 5 }));
    } }),

  scene({ id: 'lectures', title: 'Everybody has an opinion', place: 'The Volley', set: 'volley', look: 'overcast', inside: 'pub', music: 'comic', amb: 'pub', grade: { grain: 0.2 },
    me: ['renton', 'start'], cast: { begbie: ['begbie', [2.5, -0.6, 0], 'angry'], tommy: ['tommy', 't3', 'sit'], lizzy: ['lizzy', 't4', 'sit'], gav: ['gav', 'bar2', 'idle'],
      keeper: ['man', 'keeper', 'work', { extra: true }], p1: ['oldman', 'bench2', 'sit', { extra: true }], p2: ['man2', 'o2', 'sit', { extra: true }], p3: ['woman2', 'o3', 'sitTalk', { extra: true }] },
    need: ['g_pint'],
    *run(g) {
      const [beg, tom, liz, gav] = cast(g, 'begbie', 'tommy', 'lizzy', 'gav'), me = g.me;
      // a forest of empties on the rail of the table
      for (let i = 0; i < 5; i++) g.prop('g_pint', [2.02 + i * 0.11 + (i > 2 ? 0.55 : 0), 0.83, -0.1 + (i % 2) * 0.02, i]);
      g.shot([3.6, 1.8, 5.4], [0.5, 1.0, -1], { fov: 60, to: [3.2, 1.7, 4.6], dur: 3, dof: 0.1 }); me.walk([3.6, 3.4], { face: beg }); yield 2.2;
      yield roam(g, 'Take your medicine', [
        { at: beg, label: 'Hear Begbie out', r: 2.2, run: function* () {
          me.place([2.5, 2.75, PI], 'idle'); beg.place([2.5, -0.65, 0], 'angry');
          const wide = camAt([2.5, 1.25, 2.45], [2.5, 1.35, -0.65], 36), tight = camAt([2.75, 1.5, 0.6], [2.5, 1.6, -0.65], 34), back = camAt([2.2, 1.5, 1.4], [2.5, 1.6, 2.75], 36);
          yield g.play('parley', { goal: 'Get through Begbie\'s lecture', meter: 'Keeping the peace', start: 0.5, need: 0.2, soft: true, weight: 0.5, limit: 10,
            cover: { begbie: [wide, tight], renton: back }, hold: tight, rounds: [round(g, 'begbie', 'beg', [-0.3, 0.3, 0.2], { q: 'Franco is waiting' })],
            onPick: (i, c) => { if (c.v < 0) { g.shake(0.4); g.sfx('thud'); } } });
          yield over(g, 'begEnd', camAt([2.5, 1.15, 2.45], [2.5, 1.45, -0.65], 34, { to: [2.5, 1.3, 1.6], dur: 5 }));
          beg.pose('arms');
        } },
        { at: [-1.0, 1.4], label: 'Sit with Tommy', r: 1.8, h: 1.6, run: function* () {
          me.place('t1', 'sit');
          const cv = { tommy: [camOn(g, tom, { a: -0.6, d: 1.3, fov: 38 }), camOn(g, tom, { a: -0.4, d: 1.05, fov: 34 })], lizzy: camOn(g, liz, { a: -0.3, d: 1.4, fov: 38 }), renton: camOn(g, me, { a: 0.5, d: 1.3, fov: 38 }) };
          const r = { ...round(g, 'tommy', 'tom', [0.1, -0.2, 0.3], { q: 'What do you tell Tommy?' }), at: { 0: camAt([-0.6, 1.5, 0.6], [-2.5, 1.0, 2.0], 50) } };
          yield g.play('parley', { goal: 'Hear Tommy out', meter: 'Goodwill', start: 0.5, need: 0.2, soft: true, weight: 0.5, seated: true, cover: cv, hold: cv.tommy[0], rounds: [r] });
          me.place([-0.9, 2.6, PI / 2], 'idle');
        } },
        { at: gav, label: 'Say hello to Gav', opt: true, run: function* () {
          me.place([-0.9, -3.1, 0], 'idle'); me.face(gav, true); gav.face(me, true);
          yield cover(g, 'gav', { gav: [camOn(g, gav, { a: -0.6, d: 1.3, fov: 38 }), camOn(g, gav, { a: -0.5, d: 1.1, fov: 34 })], renton: camOn(g, me, { a: 0.6, d: 1.2, fov: 36 }) });
        } },
      ], { unit: 'lectures' });
      yield end(g, 0.4);
    } }),

  scene({ id: 'dinner', title: 'Sunday dinner', place: "Mum and Dad's", set: 'home', look: 'overcast', inside: 'warm', music: null, amb: 'room',
    me: ['renton', 'son', 'sitTable'], cast: { mum: ['mum', 'mum', 'sitTable'], dad: ['dad', 'dad', 'sitTable'] },
    *run(g) {
      const [mum, dad] = cast(g, 'mum', 'dad'), me = g.me;
      const wide = camAt([-2.0, 1.55, 2.3], [-2.0, 1.0, 0.8], 72, { dof: 0.1 });
      const cv = { dad: [camOn(g, dad, { a: -0.55, d: 1.25, fov: 38 }), camOn(g, dad, { a: -0.35, d: 1.05, fov: 34 })], mum: [camOn(g, mum, { a: 0.55, d: 1.25, fov: 38 }), camOn(g, mum, { a: 0.35, d: 1.05, fov: 34 })],
        renton: [camOn(g, me, { a: 0.4, d: 1.3, fov: 38 }), camOn(g, me, { a: -0.4, d: 1.15, fov: 36 })] };
      g.sfx('clink', 0.6); g.cam(wide); yield 1.5;
      yield g.play('parley', { goal: 'Survive Sunday dinner', meter: 'Peace at the table', start: 0.4, need: 0.3, soft: true, weight: 0.6, seated: true, cover: cv, hold: cv.dad[0],
        rounds: [{ ...round(g, 'dinner', 'dad', [-0.15, 0.2, -0.1], { q: 'Say something' }), at: { 0: wide } }, round(g, 'dinner2', 'dad2', [0.2, -0.1, 0.3], { q: 'And now?' })],
        onPick: (i, c, G, k) => { if (i === 0 && k === 0) { g.shake(0.5); g.sfx('thud'); g.sfx('clink'); } } });
      yield over(g, 'decide', camAt([-2.0, 1.3, 1.5], [-2.0, 1.2, 0.15], 36, { to: [-2.0, 1.25, 1.1], dur: 6 }));
      yield end(g, 0.5);
    } }),

  scene({ id: 'quit', title: 'The Sick Boy method', place: "Swanney's, Leith", ...ROOM, ins: { exp: 1.02, key: 0.15, rim2: [0.08, 0.04, 0.02] }, music: null, me: ['renton', [1.2, 2.6, -2.4]],
    cast: { ...folk(), allison: ['allison', 'sofa', 'sit'], nod: ['man2', 'f3', 'recline', { extra: true, eyes: true }], nod2: ['woman3', 'f2', 'lie', { extra: true, eyes: true, ...MAT }], sickboy: ['sickboy', 'f4', 'recline', { eyes: true }] },
    *run(g) {
      const [swan, sick] = cast(g, 'swanney', 'sickboy'), me = g.me;
      soften(g, N.redGlareK);
      // boots crossing the boards
      me.walk([-0.9, -1.3], { speed: 1.3 });
      g.cam({ mode: 'fn', fn: () => ({ pos: [me.x - 1.2, 0.25, me.z - 1.3], at: [me.x, 0.35, me.z], fov: 50 }) });
      for (let i = 0; i < 4; i++) { g.sfx('step', 0.7); yield 0.5; }
      yield g.use(swan, 'Tell Swanney you\'re done', { r: 1.8 });
      yield g.cut(() => { swan.place([-2.0, -3.1, 0.55], 'idle'); me.place([-1.3, -1.95, 0], 'idle'); me.face(swan, true); swan.face(me, true); });
      const two = camAt([-0.1, 1.5, -3.3], [-1.7, 1.45, -2.5], 48);
      const cv = { swanney: [ots(g, me, swan, { side: -1, fov: 38 }), camOn(g, swan, { a: -0.35, d: 1.1, fov: 34 })], renton: [single(g, me, { a: 0.55, d: 1.4, size: 0.95, hide: [swan] }), single(g, me, { a: 0.4, d: 1.2, size: 0.75, drop: 0.12, hide: [swan] })], sickboy: camOn(g, sick, { a: 0.5, d: 1.4, h: 0.2, fov: 42 }) };
      yield cover(g, 'quit', cv, { at: { 0: two }, keep: true });
      sick.eyes = false;
      yield cover(g, 'lookSick', cv, { at: { 0: camAt([-1.0, 1.6, -2.6], [0.2, 0.7, -3.0], 45), 1: camAt([-0.9, 0.6, -2.2], [0.15, 0.8, -3.05], 45) }, on: { 4: () => { sick.eyes = true; } }, keep: true });
      g.music('dread'); g.intensity = 0.3;
      yield cover(g, 'tempt', cv, { at: { 0: two, 2: camOn(g, swan, { a: -0.2, d: 1.2, fov: 34, push: 0.25 }) }, keep: true });
      // Mother Superior, in red
      const red = g.light([-1.5, 2.1, -3.3], '#ff2010', 0.6, 3);
      g.cam(camOn(g, swan, { a: 0.25, d: 1.4, h: -0.35, fov: 42 })); swan.mood('smug'); yield 0.2;
      yield g.freeze('SWANNEY', 'The Mother Superior.', { say: 'mother' });
      red.remove();
      yield over(g, 'mother2', single(g, me, { a: 0.35, d: 1.3, size: 0.8, drop: 0.12, push: 0.15, hide: [swan] }), { keep: true });
      g.cam(camOn(g, swan, { a: -0.2, d: 1.0, fov: 32 }));
      // Giving in earns nothing: a plain choice, every road leading to the same place.
      yield ask(g, 'One last time?', 'tempt', 'ABC', { cover: cv, hold: camOn(g, swan, { a: -0.2, d: 1.0, fov: 32 }), keep: true });
      yield over(g, 'gave.0', camOn(g, swan, { a: 0.2, d: 1.2, fov: 36 }), { keep: true });
      g.fade(1, 0); g.music(null); g.amb('drone');
      yield 1.2;
      me.place([0.2, 1.3, 0], 'lie'); me.eyes = true; swan.place('host', 'arms');
      g.grade({ haze: 0.6, drain: 0.4 }, 0); g.music('numb');
      g.cam(camAt([0.2, 1.4, 0.9], [0.2, 0.1, 0.75], 55, { to: [0.2, 3.2, 1.1], atTo: [0.2, 0, 1.0], dur: 8, dof: 0 }));
      yield g.fade(0, 1.5);
      yield g.say('gave.1', { cam: false });
      yield end(g, 1.5);
    } }),
] });
