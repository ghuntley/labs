// Mother Superior: the red room, a hundred worries, everybody's advice and a decision that doesn't hold.
import { chapter, scene } from '../../core/script.js';
import { Play } from '../../play/base.js';
import lines from './lines/swanney.js';
import { N, PI, ask, round, over, cuts, cover, camAt, camOn, end, cast, clamp, lerp, damp, dispose, headOf, Parley, roam, single } from './kit.js';
import { shot, shoulder, together, reverses, creep } from './look.js';
import { DEN, DEN_RED, DAYKEY, REDKEY, REDRIM, den } from './den.js';

const MAT = { dy: 0.13 };
const RX = -1.95; // the red window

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
    const get = t => { const L = pool[t] ||= []; return L.pop() || notice(kit, t); };
    return {
      update: () => {
        for (const w of this.list) {
          let s = made.get(w); if (!s) { s = get(w.text); s.mesh.visible = true; made.set(w, s); }
          const p = this.at(w), m = s.mesh; m.position.set(p.x, p.y, p.z); m.quaternion.copy(kit.camera.quaternion);
          // paper tumbling in on a draught
          m.rotateZ(w.spin + (w.st > 0 ? w.t * 8 : Math.sin(w.t * 5 + w.y * 9) * 0.08)); m.rotateX(Math.sin(w.t * 7 + w.spin * 20) * (w.st > 0 ? 1.2 : 0.35)); m.rotateY(Math.sin(w.t * 4 + w.y) * 0.3);
          const k = (w.st < 0 ? 1 + w.t * 3 : 1) * (1 - this.shut * 0.9); m.scale.setScalar(k); m.material.opacity = w.st < 0 ? Math.max(0, 1 - w.t * 2.5) : 1;
        }
        for (const [w, s] of made) if (!this.list.includes(w)) { s.mesh.visible = false; pool[w.text].push(s); made.delete(w); }
      },
      dispose: () => dispose(kit),
    };
  }
}

// A worry, as the final notice it would arrive on.
function notice(kit, text) {
  const { THREE } = kit, s = kit.screen(0.95, 0.36, 384), c = s.ctx, W = s.canvas.width, H = s.canvas.height;
  let h = 0; for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const R = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  c.fillStyle = ['#e6dcc4', '#e8d0c8', '#d8dcd0', '#e4d8b0'][Math.floor(R() * 4)]; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(80,60,40,${R() * 0.08})`; c.fillRect(R() * W, R() * H, 2, 2); }
  c.fillStyle = 'rgba(40,40,40,.35)'; for (let i = 0; i < 3; i++) c.fillRect(16, 10 + i * 7, 80 + R() * 90, 3); c.fillRect(W - 110, 12, 90, 14);
  for (let i = 0; i < 2; i++) c.fillRect(16, H - 20 + i * 8, W * (0.4 + R() * 0.5), 3);
  const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0.48, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.18)'); g.addColorStop(0.53, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2, H / 2 + 4); c.rotate((R() - 0.5) * 0.06);
  let f = H * 0.46; c.font = `900 ${f}px "Arial Black", Impact, Arial, sans-serif`; const mw = c.measureText(text).width; if (mw > W * 0.84) { f *= W * 0.84 / mw; c.font = `900 ${f}px "Arial Black", Impact, Arial, sans-serif`; }
  const tw = c.measureText(text).width; c.strokeStyle = c.fillStyle = '#a8160e'; c.lineWidth = 5; c.strokeRect(-tw / 2 - 10, -f * 0.62, tw + 20, f * 1.24);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 2); c.restore();
  s.tex.needsUpdate = true;
  // a creased sheet
  const geo = new THREE.PlaneGeometry(0.95, 0.36, 8, 2), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) P.setZ(i, Math.abs(P.getX(i)) * 0.18 + Math.sin(P.getX(i) * 9 + h % 7) * 0.012);
  geo.computeVertexNormals(); s.mesh.geometry.dispose(); s.mesh.geometry = geo;
  Object.assign(s.mesh.material, { transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }); s.mesh.material.color.setScalar(0.75); s.mesh.renderOrder = 8;
  return s;
}

// The one worry left: a coal of red light, and the dark closing round it.
function oneWorry(g, c) {
  const S = { k: 0, wall: 0 };
  const L = g.light([c.x, c.y + 0.6, c.z - 0.45], '#ff2010', 0, 2.5);
  const h = g.gfx(kit => {
    const { THREE } = kit, u = { uK: { value: 0 }, uW: { value: 0 }, uT: kit.G.uTime };
    const vs = 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
    const dot = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: vs,
      fragmentShader: 'uniform float uK, uT; varying vec2 vUv; void main(){ float r = length(vUv); float core = exp(-r * r * 160.), halo = exp(-r * 6.) * .5 + exp(-r * 16.) * .8; gl_FragColor = vec4((vec3(1., .05, .02) * halo + vec3(1., .35, .2) * core * 2.) * uK * (1. - smoothstep(.7, 1., r)), 1.); }' })));
    dot.position.set(c.x, c.y + 0.6, c.z - 0.45); dot.renderOrder = 6;
    const dark = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: vs,
      fragmentShader: 'uniform float uW; varying vec2 vUv; void main(){ vec2 q = vUv * 6. / vec2(mix(5., .8, uW), mix(5., 1.3, uW)); float d = length(q); gl_FragColor = vec4(.01, 0., 0., smoothstep(.6, 1.9, d) * .93 * smoothstep(0., .3, uW)); }' })));
    dark.position.set(c.x, 1.0, c.z + 0.3); dark.renderOrder = 5;
    let t = 0;
    return { update(dt) { t += dt; const b = 1 + Math.pow(Math.max(0, Math.sin(t * 5)), 8) * 0.5; u.uK.value = S.k * b; u.uW.value = S.wall; L.i = 0.5 * S.k * b; dark.visible = S.wall > 0; }, dispose: () => dispose(kit) };
  });
  S.remove = () => { h.remove(); L.remove(); }; return S;
}

const folk = () => ({
  swanney: ['swanney', 'host', 'arms'], sickboy: ['sickboy', 'f4', 'sitGround'], allison: ['allison', [-0.75, -2.35, 1.9], 'sitGround'],
  spud: ['spud', 'f0', 'lie', MAT], nod: ['man2', 'sofa', 'slump', { extra: true, eyes: true, seatY: 0.47 }], nod2: ['woman3', 'f1', 'recline', { extra: true, eyes: true }],
});

// Sit down beside someone for a word.
function squat(g, who, at, anim = 'sitGround') { const p = g.who(who); g.me.place(at, anim); g.me.face(p, true); return p; }
function rise(g) { const q = g.w.free(g.pos(g.me)); g.me.look(null); g.me.place(q, 'idle'); g.autoCam(); }

export default chapter({ id: 'swanney', lines, games: { worries: Worries, parley: Parley }, scenes: [
  scene({ id: 'room', title: 'Mother Superior', place: "Swanney's, Leith", ...DEN, music: 'drift', me: ['renton', [0.8, 0.25, 0.2], 'lie', { eyes: true }], cast: folk(),
    *run(g) {
      const air = den(g);
      const [swan, sick, ali, spud] = cast(g, 'swanney', 'sickboy', 'allison', 'spud'), me = g.me;
      sick.face(ali, true); ali.face(sick, true);
      // the whole room from across the boards, then down at his level, then straight above
      const away = [swan, sick, ali, g.who('nod2')]; away.forEach(p => p.hide());
      yield cuts(g, 'open', [
        camAt([-2.5, 1.05, 0.45], [3.8, 1.05, -0.1], 50, { to: [-2.1, 1.0, 0.4], dur: 7, dof: 0.1, rig: { on: me, ...DAYKEY, key: 1.3, spill: 0.5, side: -1, angle: 1.3 } }),
        camAt([1.75, 0.2, -0.15], [0.65, 0.27, -0.42], 40, { to: [1.6, 0.22, -0.45], atTo: [0.62, 0.3, -0.5], dur: 7, dof: 0.8, focus: me, rig: { on: me, ...DAYKEY, angle: 1.4, side: 1 } }),
        camAt([0.75, 1.4, -0.25], [0.68, 0.1, -0.4], 50, { to: [1.2, 3.0, 0.3], atTo: [1.1, 0, 0.0], dur: 8, dof: 0.1, roll: 0.3, rig: { on: me, ...DAYKEY, spill: 0.6, key: 1.2 } }),
      ], { on: { 1: () => swan.show() } });
      away.forEach(p => p.show());
      yield over(g, 'welcome', camAt([0.7, 1.15, 1.9], [-0.05, 1.45, 4.3], 44, { to: [0.45, 1.25, 2.2], dur: 5, dof: 0.2, rig: false }));
      yield g.cut(() => { me.eyes = false; me.place([1.05, -2.95, 0], 'sitGround'); spud.place('f0', 'recline'); spud.face(me, true); me.face(spud, true); });
      const wk = reverses(g, me, spud, { side: 1, size: 0.7, d: 1.5, rigA: DAYKEY, rigB: DAYKEY });
      yield cover(g, 'wake', wk, { at: { 2: together(g, [me, spud], { from: [0.9, 0.5, -1.1], min: 1.6, pad: 0.55, eye: 0.2, rig: DAYKEY }) } });
      spud.place('f0', 'lie'); me.place([0.4, -0.6, -2.6], 'idle');

      const look = (at, lab, ref, cam, h = 1.3) => ({ at, label: lab, opt: true, h, r: 1.5, run: function* () { const hid = [me, swan]; hid.forEach(p => p.hide()); air.day = 1.5; yield over(g, ref, { rig: false, ...cam }); air.day = 1; hid.forEach(p => p.show()); } });
      yield roam(g, 'See who else is awake', [
        { at: sick, label: 'Hear Sick Boy out', h: 1.35, run: function* () {
          // three heads close together on the floor
          swan.hide();
          squat(g, sick, [0.25, -1.7, 0]); sick.place([-0.4, -2.65, 0], 'sitGround'); sick.face([0.2, -1.8], true); ali.place([-1.15, -1.95, 0], 'sitGround'); ali.face([-0.3, -2.4], true);
          sick.look([0.0, 0.9, -1.4]); ali.look(sick); me.look(sick);
          // Sick Boy held against the red corner
          const S1 = shoulder(g, me, sick, { side: 1, size: 0.5, back: 0.7, rig: REDRIM }), S2 = shot(g, sick, { from: [0.75, 0.85, -1.55], size: 0.5, rig: REDRIM });
          const A1 = shoulder(g, sick, ali, { side: -1, size: 0.6, back: 0.8, rig: DAYKEY }), A2 = shot(g, ali, { a: 0.3, d: 1.6, size: 0.58, rig: DAYKEY });
          const R1 = shoulder(g, sick, me, { side: -1, size: 0.6, back: 0.8, rig: DAYKEY });
          const three = together(g, [sick, ali], { from: [0.9, 0.55, -1.2], pad: 0.45, eye: 0.2, hide: [me], rig: { ...DAYKEY, on: [sick, ali] } });
          const cv = { sickboy: [S1, S2], allison: [A1, A2], renton: R1 };
          yield cover(g, 'bond', cv, { at: { 0: S1, 1: three, 3: S2 }, on: { 1: () => sick.look(ali), 2: () => ali.react('eyeroll'), 3: () => { sick.look(me); } }, keep: true });
          sick.look(me);
          yield ask(g, 'Your verdict?', 'bond', 'ABC', { cover: cv, hold: S2, keep: true, on: [{ 1: () => sick.react('scoff') }, { 1: () => sick.react('recoil'), 2: () => ali.react('laugh') }, { 1: () => sick.react('shake') }] });
          yield cover(g, 'bond2', cv, { at: { 0: three, 2: shot(g, sick, { from: [0.7, 0.85, -1.5], size: 0.45, eye: 0.25, rig: REDRIM, push: 0.1 }) }, on: { 0: () => sick.look(ali), 2: () => { sick.look(me); g.after(0.6, () => sick.react('brow')); } } });
          swan.show(); sick.look(null); ali.look(null); sick.place('f4', 'sitGround'); ali.place([-0.75, -2.35, 1.9], 'sitGround'); sick.face(ali, true); ali.face(sick, true); rise(g);
        } },
        { at: spud, label: 'Check on Spud', h: 0.9, run: function* () {
          squat(g, spud, [1.4, -2.8, 0], 'kneelUp');
          const h = headOf(g, spud);
          yield cover(g, 'spud', { spud: [camAt([h.x - 0.25, 1.45, h.z + 0.3], [h.x - 0.1, h.y, h.z + 0.12], 40, { roll: 0.4, dof: 0.5, rig: { on: spud, ...DAYKEY } }), camAt([h.x - 0.75, 0.42, h.z + 0.75], [h.x, h.y + 0.05, h.z], 34, { dof: 0.8, rig: { on: spud, ...DAYKEY } })], renton: shot(g, me, { a: -0.5, d: 1.4, h: -0.3, size: 0.7, rig: DAYKEY }) },
            { on: { 1: () => me.react('wince') } });
          rise(g);
        } },
        { at: ali, label: 'Ask after Allison', h: 1.35, run: function* () {
          swan.hide(); squat(g, ali, [-1.05, -1.3, 0], 'sitGround'); ali.face(me, true);
          const cv = reverses(g, me, ali, { side: -1, size: 0.62, d: 1.5, rigA: DAYKEY, rigB: DAYKEY });
          yield cover(g, ['allison', 'allison2'], cv, { at: { 2: creep([-1.4, 1.1, -1.6], [-3.8, 1.2, -2.5], 38, { k: 0.25, dur: 5, rig: false }) }, on: { 1: () => me.react('sigh') } });
          swan.show(); ali.face(sick, true); rise(g);
        } },
        { at: swan, label: 'Pay your respects', r: 1.6, run: function* () {
          me.place([-1.0, -1.5, 0], 'idle'); me.face(swan, true); swan.face(me, true); swan.pose('idle');
          const cv = reverses(g, me, swan, { side: -1, size: 0.75, rigA: REDRIM, rigB: REDKEY });
          yield cover(g, 'swanneyChat', cv);
          swan.place('host', 'arms');
        } },
        look('redwin', 'The red window', 'window', camAt([-1.0, 1.3, -1.9], [RX, 1.8, -4.3], 50, { to: [-1.4, 1.5, -2.6], dur: 6, dof: 0.2 }), 1.8),
        look('chalk', 'Read the chalk', 'chalk', creep([0.4, 1.3, 2.1], [-0.05, 1.45, 4.3], 46), 1.4),
        look('mattress', 'Inspect the mattress', 'mattress', creep([-1.1, 1.1, 1.9], [-2.5, 0.1, 0.8], 48, { dof: 0.4 }), 0.6),
        look('phone', 'The dead phone', 'blower', creep([-2.05, 0.8, 3.15], [-2.6, 0.5, 3.75], 40, { dof: 0.8 }), 0.8),
        look('back', 'The back room', 'backdoor', camAt([-1.6, 1.2, -2.2], [-3.8, 1.2, -2.5], 45, { to: [-2.2, 1.25, -2.35], dur: 6, dof: 0.3 })),
      ], { unit: 'seen', gait: 'walkSlow', speed: 1.7 });

      // the cost
      yield g.cut(() => { me.place([0.2, 1.3, 0], 'lie'); me.eyes = true; ali.place([-0.9, -1.6, 1.5], 'recline'); });
      g.music('tense');
      yield cuts(g, 'cost', [camAt([1.15, 0.2, 0.35], [0.2, 0.22, 0.7], 40, { to: [0.95, 0.22, 0.45], dur: 7, dof: 0.8, focus: me, rig: { on: me, ...DAYKEY, angle: 1.5 } }), camAt([0.2, 1.8, 1.3], [0.2, 0.2, 0.95], 52, { to: [0.2, 3.1, 1.2], dur: 6, rig: { on: me, ...DAYKEY } })]);
      me.eyes = false;
      yield g.play('worries', { goal: 'Keep a hundred worries at bay', lines: 'worries', barks: 'worryBarks', weight: 0 });
      g.hush(); g.music(null); g.amb('drone');
      const c = headOf(g, me), W = oneWorry(g, c);
      g.grade({ haze: 0.4, warp: 0.15 }, 2); g.tween(1.2, u => { W.k = u; air.day = 1 - 0.6 * u; }, 'back');
      const beat = g.fork(function* () { for (;;) { g.sfx('heartbeat', 0.6); yield 1.25; } });
      yield cuts(g, 'oneWorry', [camAt([c.x, 3.0, c.z + 0.6], [c.x, 0.2, c.z + 0.3], 60, { to: [c.x, 2.4, c.z + 0.55], dur: 12, dof: 0, rig: { on: me, ...REDKEY, key: 0.6 } }), null, null],
        { on: { 2: () => g.tween(4, u => { W.wall = u; }) } });
      beat.cancel(); W.remove(); air.day = 1; g.ungrade(3); g.amb('flat');
      yield over(g, 'drawback', camAt([c.x + 0.45, 0.85, c.z + 0.3], [c.x, c.y, c.z + 0.05], 40, { to: [c.x + 0.3, 0.7, c.z + 0.2], dur: 5, dof: 0.7, rig: { on: me, ...DAYKEY } }));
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

  scene({ id: 'quit', title: 'The Sick Boy method', place: "Swanney's, Leith", ...DEN_RED, music: null, me: ['renton', [1.2, 2.6, -2.4]],
    cast: { ...folk(), allison: ['allison', 'sofa', 'sit', { seatY: 0.47 }], nod: ['man2', 'f3', 'recline', { extra: true, eyes: true }], nod2: ['woman3', 'f2', 'lie', { extra: true, eyes: true, ...MAT }], sickboy: ['sickboy', 'f4', 'recline', { eyes: true }] },
    *run(g) {
      const air = den(g, { red: 0.8, day: 0.6 });
      const [swan, sick] = cast(g, 'swanney', 'sickboy'), me = g.me;
      // boots crossing the boards toward the red corner
      me.walk([-0.9, -1.3], { speed: 1.3 });
      g.cam({ mode: 'fn', rig: false, fn: () => ({ pos: [me.x + 0.9, 0.2, me.z + 1.9], at: [me.x - 0.6, 0.6, me.z - 1.0], fov: 44, dof: 0.5, focus: 2.1, handheld: 0.3 }) });
      for (let i = 0; i < 4; i++) { g.sfx('step', 0.7); yield 0.5; }
      yield g.use(swan, 'Tell Swanney you\'re done', { r: 1.8 });
      yield g.cut(() => { swan.place([-2.45, -3.25, 0], 'idle'); me.place([-1.7, -2.75, 0], 'idle'); me.face(swan, true); swan.face(me, true); });
      // Swanney against his shelves, Renton against the red window
      const two = together(g, [swan, me], { from: [-1.75, 1.45, -1.4], pad: 0.35, min: 1.1, eye: 0.4, rig: { on: [swan, me], ...REDKEY, color: [1, 0.72, 0.64] } });
      const cv = reverses(g, me, swan, { side: -1, size: 0.7, d: 1.6, rigA: REDKEY, rigB: { ...REDKEY, color: [1, 0.75, 0.66] } });
      cv.renton[0] = shoulder(g, swan, me, { side: -1, size: 0.7, back: 0.55, rig: REDKEY, hide: [sick] });
      cv.sickboy = shot(g, sick, { a: 0.4, d: 1.5, h: -0.2, size: 0.8, rig: DAYKEY });
      yield cover(g, 'quit', cv, { at: { 0: two }, on: { 1: () => swan.react('brow'), 3: () => swan.react('shrug') }, keep: true });
      sick.eyes = false;
      yield cover(g, 'lookSick', cv, { at: { 0: shot(g, sick, { from: [1.3, 0.35, -2.2], size: 1.1, x: 0.4, eye: 0.1, rig: DAYKEY, clear: 0 }), 1: together(g, [sick, swan], { from: [1.4, 0.55, -2.1], pad: 0.4, eye: 0.1, rig: { on: swan, ...REDKEY }, hide: [me] }) },
        on: { 0: () => { me.look(sick); swan.look(sick); }, 2: () => { me.look(null); swan.look(null); }, 4: () => { sick.eyes = true; } }, keep: true });
      me.look(null); swan.look(null);
      g.music('dread'); g.intensity = 0.3;
      yield cover(g, 'tempt', cv, { at: { 0: two, 2: shot(g, swan, { a: -0.3, d: 1.5, size: 0.55, push: 0.2, dur: 6, rig: REDKEY }) }, keep: true });
      // Mother Superior, in red
      g.cam(shot(g, swan, { a: -0.3, d: 1.3, h: -0.3, size: 0.8, rig: { ...REDKEY, key: 1.0, lift: 0.15 } })); swan.mood('smug'); yield 0.2;
      yield g.freeze('SWANNEY', 'The Mother Superior.', { say: 'mother' });
      yield over(g, 'mother2', shot(g, me, { a: 0.4, d: 1.5, size: 0.6, push: 0.12, rig: REDKEY, hide: [swan] }), { keep: true });
      g.cam(cv.swanney[2]);
      // Giving in earns nothing: a plain choice, every road leading to the same place.
      yield ask(g, 'One last time?', 'tempt', 'ABC', { cover: cv, hold: cv.swanney[2], keep: true });
      yield over(g, 'gave.0', shot(g, swan, { from: [-1.6, 1.5, -1.5], size: 0.95, rig: REDKEY, hide: [me] }), { keep: true });
      g.fade(1, 0); g.music(null); g.amb('drone');
      yield 1.2;
      me.place([0.2, 1.3, 0], 'lie'); me.eyes = true; swan.place('host', 'arms'); air.lamp = 0.6; air.day = 1.3;
      g.grade({ haze: 0.5, drain: 0.4 }, 0); g.music('numb');
      g.cam(camAt([0.2, 1.3, 0.9], [0.2, 0.1, 0.75], 52, { to: [0.2, 3.2, 1.1], atTo: [0.2, 0, 1.0], dur: 8, dof: 0, rig: { on: me, ...DAYKEY } }));
      yield g.fade(0, 1.5);
      yield g.say('gave.1', { cam: false });
      yield end(g, 1.5);
    } }),
] });
