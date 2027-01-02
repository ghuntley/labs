// Deals across a table, an auction floor and a craze spreading through a station.
import { Scene, V3, THREE } from '../view.js';
import { Props, pbrSets, mesh, shader, holo, Troy, TEAL, COLD } from '../gfx/kit.js';
import { tex } from '../gfx/lib.js';
import { face } from '../faces.js';
import { lathe, cut } from '../gfx/shapes.js';
import { room, roomCam, clutter, traffic, drawTraffic } from './common.js';
import { clamp, damp, rng } from '../util.js';

const UP = { x: 0, y: 1, z: 0 }, GOLD = [3, 2, 0.6], GREEN = [0.5, 2.6, 1.1];
const MOOD = { calm: [0.5, 0.65, 0.9], eager: [0.3, 1, 0.5], greedy: [1, 0.7, 0.15], wary: [0.4, 0.6, 1], proud: [0.8, 0.4, 1], pressed: [1, 0.4, 0.2] };

// A portrait standing in the scene.
export async function portrait(S, who, size) {
  const f = face(who); if (!f?.img) return null;
  const t = await tex(`f/${f.img}.webp`);
  const m = mesh(S, new THREE.PlaneGeometry(size, size), shader(S, /* glsl */`
uniform sampler2D tF; uniform vec4 uF; uniform vec3 uGlow; // mouth, dim, flash, alpha
void main(){ vec2 uv=vec2(vUv.x*.5, vUv.y); vec4 a=texture2D(tF,uv), b=texture2D(tF,uv+vec2(.5,0.)); vec4 c=mix(a,b,uF.x);
  // a rim of the mood colour along the silhouette
  float e=textureLod(tF,uv,3.).a; float rim=sat((1.-e)*2.2)*c.a;
  vec3 col=c.rgb*c.rgb; col=col*1.5*(1.+col*.6);
  col=col*(1.-uF.y*.65)+uGlow*(uF.z*.4+rim*.3*(1.-uF.y*.7));
  float r=length(vUv-vec2(.5,.55)); float halo=exp(-r*r*9.)*.16*(1.-uF.y)*smoothstep(.5,.3,r);
  gl_FragColor=vec4(col*c.a*uF.w+uGlow*halo*(1.-c.a)*uF.w, c.a*uF.w); }`,
  { tF: { value: t }, uF: { value: new THREE.Vector4(0, 0, 0, 1) }, uGlow: { value: new THREE.Color(0.5, 0.6, 1) } },
  { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  m.renderOrder = 12; m.u = m.material.uniforms; return m;
}

const GOODS = { miracon: 'comic', deal1: 'syrup', deal2: 'chip', deal3: 'barrel', deal4: 'barrel', deal5: 'troy', deal6: 'fleet', hearing: 'troy' };

export class DealScene extends Scene {
  async load() {
    const S = this.S, m = this.m, set = m.def.set; this.goods = GOODS[m.id] || 'chip'; this.alien = set === 'hold' || set === 'bar' || set === 'lounge';
    await room(this, set, { blur: 2, gain: 0.8, sun: [-0.4, 0.8, 0.5], sunCol: [2.4, 2.3, 2.2], key: [0.14, 0.14, 0.16, 0.8] });
    const X = await pbrSets('wood', 'steel', 'plate', 'timber'); await S.need(['troyfit', 'door', 'kagongwe', 'constitution', 'crate']);
    this.top = new Props(S, 'box', { set: this.alien ? X.plate : X.wood, col: this.alien ? [0.3, 0.33, 0.37] : [0.55, 0.38, 0.28], metal: this.alien ? 0.55 : 0, rough: this.alien ? 0.5 : 0.3, k: this.alien ? 0.4 : 0.4, ...(this.alien ? { texK: 0.7, nstr: 0.6, depth: 0.02 } : {}), bevel: 0.04, seams: this.alien ? 1 : 0, wear: 0.4 }, 4);
    this.box = new Props(S, 'box', { col: [1, 1, 1], rough: 0.5, wear: 0.2 }, 80);
    this.cyl = new Props(S, 'cyl', { col: [1, 1, 1], rough: 0.35, metal: 0.5, wear: 0.3 }, 80);
    const syrup = { col: [0.28, 0.08, 0.01], rough: 0.06, sss: [1, 0.4, 0.06], sssK: 2, wear: 0 };
    this.bottle = new Props(S, lathe('bottle', [[0, 0], [0.14, 0], [0.16, 0.03], [0.16, 0.36], [0.14, 0.44], [0.07, 0.52], [0.06, 0.64], [0.07, 0.65], [0.07, 0.68], [0, 0.68]]), syrup, 6);
    this.tumbler = new Props(S, lathe('tumbler', [[0, 0], [0.08, 0], [0.09, 0.01], [0.11, 0.24], [0.1, 0.24], [0.1, 0.2], [0, 0.2]]), syrup, 6);
    this.keg = new Props(S, lathe('keg', [[0, 0.02], [0.24, 0.02], [0.25, 0], [0.27, 0], [0.31, 0.15], [0.34, 0.4], [0.31, 0.65], [0.27, 0.8], [0.25, 0.8], [0.24, 0.77], [0, 0.77]]), { set: X.timber, col: [1.6, 1.15, 0.8], rough: 0.6, k: 3, uv: true }, 6);
    this.hoop = new Props(S, lathe('hoop', [[0.3, -0.03], [0.315, -0.03], [0.315, 0.03], [0.3, 0.03]]), { set: X.steel, col: [0.6, 0.6, 0.62], metal: 0.9, rough: 0.4, k: 3 }, 16);
    this.ingot = new Props(S, cut('ingot', [[-0.1, 0], [0.1, 0], [0.07, 0.06], [-0.07, 0.06]], 0.1, 0.008), { col: [0.2, 0.75, 0.7], metal: 0.9, rough: 0.25, wear: 0.1 }, 40);
    this.mug = new Props(S, lathe('mug', [[0, 0], [0.08, 0], [0.09, 0.01], [0.09, 0.2], [0.08, 0.2], [0.08, 0.17], [0, 0.17]]), { col: [0.8, 0.78, 0.74], rough: 0.25, wear: 0.1 }, 6);
    this.coin = new Props(S, 'cyl', { col: [1, 0.75, 0.35], rough: 0.25, metal: 1, wear: 0.1 }, 120);
    this.gem = new Props(S, 'gem', { col: [0.3, 0.8, 1], rough: 0.1, metal: 0.3, sss: [0.3, 0.8, 1], sssK: 1.5, wear: 0 }, 20);
    const n = m.parties.length; this.n = n; this.gap = n > 1 ? 2.6 : 0;
    this.fs = n > 1 ? 2.7 : 3.4; this.faces = await Promise.all(m.parties.map(p => portrait(S, p.who, this.fs)));
    this.st = m.parties.map(p => ({ v: p.offer, fl: 0, sh: 0, dim: 0, a: 1 }));
    if (this.goods === 'troy') { this.troy = new Troy(S); this.halo = holo(S, new THREE.SphereGeometry(0.62, 32, 20), [0.3, 0.6, 1], 0.6); }
    this.bits = clutter(10, 5, -4, 4, -0.8, 1.2, 0.1, 0.25);
    this.focus = V3(); this.focusR = 5; this.dof = 0.3; this.cx = 0;
  }
  px(i) { return (i - (this.n - 1) / 2) * this.gap; }
  update(dt) {
    const m = this.m; this.cx = damp(this.cx, this.px(m.sel) * 0.25, 3, dt);
    const w = this.n > 1 ? (this.tall ? 5 : 8.4) : this.tall ? 5.4 : 6.4; if (this.tall && this.n > 1) this.cx = damp(this.cx, this.px(m.sel) * 0.6, 3, dt); roomCam(this, w, 4, 0.3, Math.sin(this.t * 0.2) * 0.04 * this.v.opts.motion, this.n > 1 ? 1.0 : 1.2, -0.3);
    this.v.c.pos.x += this.cx; this.v.c.look.x += this.cx;
    m.parties.forEach((p, i) => { const s = this.st[i]; s.v = damp(s.v, p.offer, 6, dt); s.fl = damp(s.fl, 0, 3, dt); s.sh = damp(s.sh, 0, 6, dt); s.dim = damp(s.dim, i === m.sel ? 0 : 0.7, 6, dt); s.a = damp(s.a, p.gone ? 0 : 1, 3, dt); });
  }
  handle(e) {
    const fx = this.fx;
    if (e.type === 'move') {
      const s = this.st[e.who], x = this.n > 1 ? this.px(e.who) : 1.1, c = e.fit === true ? GREEN : e.fit === false ? [3, 0.4, 0.3] : COLD;
      s.fl = 1; s.c = c; if (e.fit === false) { s.sh = 1; this.v.shake(0.15); }
      fx.ring(x, 0.05, 0.3, 0.3, e.id === 'card' || e.id === 'walk' ? 3 : 1.8, 0.6, c[0], c[1], c[2], UP);
      if (e.fit === true) fx.sparks(x, 0.6, 0.3, 10 + e.streak * 6, 3, 4, 3, 1, 0, 2, 0, 0.7, 0.04);
      if (e.id === 'walk') this.v.shake(0.3);
    }
    if (e.type === 'won') { fx.ring(0, 0.05, 0.3, 0.5, 5, 1.2, ...GOLD, UP); fx.sparks(0, 1, 0.3, 80, 5, 4, 3, 1, 0, 3, 0, 1.2, 0.05); this.v.flash(0.2); }
  }
  draw() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t, W = this.n > 1 ? 10 : 8;
    this.top.put(0, -0.1, 0, W, 0.2, 3.4); this.top.put(0, -1.2, 0, W - 1, 2, 2.6, 0, 0, 0, [0.4, 0.4, 0.4]);
    for (const b of this.bits) if (Math.abs(b.x) > (this.n > 1 ? 3.6 : 2.8) && Math.abs(b.x) < W / 2 - 0.3) {
      if (this.alien) this.cyl.put(b.x, b.s * b.h / 2, b.z, b.s * 0.5, b.s * b.h, b.s * 0.5, 0, 0, 0, [0.5, 0.6, 0.6]);
      else if (b.k < 0.6) this.box.put(b.x, 0.005, b.z, 0.42, 0.01, 0.56, b.a, 0, 0, [0.7, 0.7, 0.66]); else this.mug.put(b.x, 0, b.z, 1.2);
    }
    m.parties.forEach((p, i) => {
      const s = this.st[i], x0 = this.px(i), x = this.n > 1 ? x0 : 1.1, F = this.faces[i], c = MOOD[p.stance] || MOOD.calm;
      if (F) {
        const size = this.fs; F.position.set(x0 + (this.n > 1 ? 0 : -1.5) + Math.sin(t * 50) * 0.06 * s.sh, size / 2 + (this.n > 1 ? -0.15 : -0.1) + Math.sin(t * 1.3 + i) * 0.015, -1.8); F.rotation.x = -0.15;
        F.u.uF.value.set(i === m.sel ? this.v.mouth : 0, s.dim, s.fl * 0.4, s.a);
        const g = s.fl > 0.2 && s.c ? s.c.map(v => v / 3) : c; F.u.uGlow.value.setRGB(g[0], g[1], g[2]);
      }
      if (s.a < 0.05) return;
      // offer gauge laid on the table in front of each party
      const N = 20, R = this.n > 1 ? 0.95 : 1.35, cz = 0.35;
      for (let k = 0; k < N; k++) {
        const u = (k + 0.5) / N, a = Math.PI * (0.05 + 0.9 * (1 - u)), on = u <= s.v, goal = Math.abs(u - m.target) < 0.5 / N, lim = p.known && Math.abs(u - p.limit) < 0.5 / N;
        const col = on ? (s.v >= m.target ? [0.2, 1, 0.4] : [0.9, 0.5, 0.1]) : lim ? [0.3, 0.6, 1] : goal ? [0.9, 0.9, 0.9] : [0.12, 0.12, 0.14];
        this.box.put(x + Math.cos(a) * R, 0.03, cz + Math.sin(a) * R * 0.8 - 0.3, R * 0.1, goal || lim ? 0.12 : 0.05, R * 0.2, -a + Math.PI / 2, 0, 0, col, on ? 0.7 : goal || lim ? 0.5 : 0.05);
      }
      fx.addLight(x, 1.2, 0.6, c[0] * 2.5, c[1] * 2.5, c[2] * 2.5, 4);
      this.ware(x, 0.1, this.n > 1 ? 0.7 : 1.3, s.v, i);
    });
    // leverage tokens
    for (let i = 0; i < m.lev; i++) { const x = (this.n > 1 ? -4.3 : -1.2) + (i % 3) * 0.3, z = 1.1 - Math.floor(i / 3) * 0.35; this.gem.put(x, 0.2 + Math.sin(t * 2 + i) * 0.04, z, 0.12, 0.18, 0.12, t + i, 0, 0, [1, 1, 1], 0.8); }
  }
  ware(x, z, k, v, i) {
    const S = this.S, t = this.t;
    switch (this.goods) {
      case 'comic': for (let j = 0; j < 5; j++) { const y = 0.015 + j * 0.03, r = j * 0.15 - 0.3, c = [[0.6, 0.1, 0.08], [0.08, 0.22, 0.6], [0.7, 0.5, 0.08], [0.15, 0.45, 0.2], [0.4, 0.15, 0.5]][j]; this.box.put(x, y, z, 0.6, 0.028, 0.8, r, 0, 0, c); this.box.put(x + 0.005, y, z, 0.6, 0.018, 0.78, r, 0, 0, [0.75, 0.72, 0.65]); }
        this.box.put(x - 0.06, 0.152, z - 0.25, 0.45, 0.004, 0.12, 0.3, 0, 0, [0.9, 0.8, 0.3]); this.cyl.put(x + 0.03, 0.152, z + 0.08, 0.16, 0.004, 0.16, 0, 0, 0, [0.9, 0.6, 0.2]);
        this.tumbler.put(x + 0.7, 0, z, 1.3, 1.3, 1.3, 0, 0, 0, [1, 1, 1], 0.5); break;
      case 'syrup': this.bottle.put(x - 0.3, 0, z, 1.1, 1.1, 1.1, 0, 0, 0, [1, 1, 1], 0.5); this.cyl.put(x - 0.3, 0.22, z, 0.179, 0.16, 0.179, 0, 0, 0, [0.6, 0.52, 0.38]); this.cyl.put(x - 0.3, 0.77, z, 0.085, 0.07, 0.085, 0, 0, 0, [0.6, 0.1, 0.06]);
        for (let j = 0; j < 2 + v * 12; j++) this.ingot.put(x + 0.35 + (j % 3) * 0.22 - 0.22, Math.floor(j / 6) * 0.07, z + (Math.floor(j / 3) % 2) * 0.16 - 0.08, 1, 1, 1, 0.2, 0, 0, [1, 1, 1], 0.35); break;
      case 'chip': { const y = 0.35 + Math.sin(t * 2) * 0.03; this.box.put(x - 0.4, y, z, 0.34, 0.04, 0.34, t, 0.6, 0, [0.05, 0.12, 0.1]); this.box.put(x - 0.4, y, z, 0.2, 0.07, 0.2, t, 0.6, 0, [0.1, 0.8, 0.7], 1.5); this.box.put(x - 0.4, y, z, 0.42, 0.015, 0.26, t, 0.6, 0, [0.9, 0.7, 0.3]); this.box.put(x - 0.4, y, z, 0.26, 0.015, 0.42, t, 0.6, 0, [0.9, 0.7, 0.3]); }
        this.cyl.put(x - 0.4, 0.03, z, 0.25, 0.06, 0.25, 0, 0, 0, [0.3, 0.3, 0.35]); this.fx.sprite(x - 0.4, 0.35, z, 0.6, 0.1, 0.6, 0.5);
        for (let j = 0; j < 3 + v * 30; j++) this.coin.put(x + 0.2 + (j % 3) * 0.28, 0.025 + Math.floor(j / 3) * 0.05, z, 0.12, 0.045, 0.12); break;
      case 'barrel': { const s = k * 1.1; this.keg.put(x, 0, z, s, s, s, i); for (const [y, r] of [[0.12, 0.98], [0.27, 1.07], [0.53, 1.07], [0.68, 0.98]]) this.hoop.put(x, y * s, z, s * r, s, s * r); this.tumbler.put(x + 0.55 * k, 0, z + 0.2, 1.3 * k, 1.3 * k, 1.3 * k, 0, 0, 0, [1, 1, 1], 0.5); break; }
      case 'troy':
        this.cyl.put(x, 0.05, z, 0.4 * k, 0.1, 0.4 * k, 0, 0, 0, [0.3, 0.3, 0.35]);
        if (this.n > 1) { this.gem.put(x, 0.5, z, 0.28, 0.28, 0.28, t * 0.5 + i, 0, 0, [1, 1, 1], 0.6); this.fx.sprite(x, 0.5, z, 0.7, 0.2, 0.4, 1); }
        else { this.troy.draw(x, 0.95, z, 0.65, t * 0.3, { door: 1 }); this.halo.position.set(x, 0.95, z); this.halo.scale.setScalar(1.3); S.ship('constitution', x + 0.9, 0.95, z + 0.5, 0.1, 1); }
        break;
      case 'fleet': this.cyl.put(x, 0.05, z, 0.5, 0.1, 0.5, 0, 0, 0, [0.3, 0.3, 0.35]); S.ship('kagongwe', x - 0.45, 0.6 + Math.sin(t) * 0.03, z, 0.5, -1.3 + Math.sin(t * 0.4) * 0.2); S.ship('constitution', x + 0.5, 0.6 + Math.cos(t) * 0.03, z, 0.45, 1.3 - Math.sin(t * 0.4) * 0.2); this.fx.sprite(x, 0.15, z, 0.8, 0.1, 0.5, 0.6); break;
    }
  }
}

const BIDDERS = ['suit', 'cody', 'lyle', 'gnad', 'woman2', 'man'];
export class AuctionScene extends Scene {
  async load() {
    const S = this.S, m = this.m; await room(this, 'office', { blur: 2.5, gain: 0.7, sun: [-0.4, 0.8, 0.5], sunCol: [2.2, 2.1, 2], key: [0.14, 0.14, 0.16, 0.8] });
    const X = await pbrSets('wood', 'steel');
    this.wood = new Props(S, 'box', { set: X.wood, col: [0.5, 0.32, 0.22], rough: 0.35, k: 0.6, bevel: 0.04 }, 20);
    this.floor = new Props(S, 'disc', { set: X.wood, col: [0.3, 0.22, 0.18], rough: 0.4, k: 6 }, 1);
    this.dais = new Props(S, 'cyl', { set: X.steel, col: [0.6, 0.6, 0.65], metal: 0.8, rough: 0.35 }, 10);
    this.box = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, metal: 0.4 }, 120);
    this.unit = new Props(S, cut('unit', [[-0.3, -0.2], [0.3, -0.2], [0.34, -0.14], [0.34, 0.14], [0.3, 0.2], [-0.3, 0.2], [-0.34, 0.14], [-0.34, -0.14]], 0.44, 0.03), { set: X.steel, col: [0.9, 0.95, 1], metal: 0.7, rough: 0.35, k: 1.5 }, 100);
    this.trim = new Props(S, 'box', { col: [0.8, 0.6, 0.3], rough: 0.3, metal: 1, wear: 0.2 }, 60);
    this.faces = await Promise.all(m.bidders.map((b, i) => portrait(S, BIDDERS[i % 6], 3.2)));
    this.focus = V3(0, 0, 0); this.focusR = 14; this.dof = 0.25; this.lvl = 0;
  }
  place(k) { return { x: k.x, y: 4.6, z: k.z }; }
  update(dt) { roomCam(this, 21, 11, 0.32, 0, 1.5, 0); const L = this.m.lot; this.lvl = damp(this.lvl, L ? clamp(L.price / (this.m.def.unit * L.n) / 2, 0, 1) : 0, 8, dt); }
  handle(e) {
    const fx = this.fx;
    if (e.type === 'bid') { const p = this.m.spot(e.i); fx.ring(p.x, 1.7, p.z, 0.5, 2.2, 0.4, ...GOLD, UP); }
    if (e.type === 'sold') { const p = this.m.spot(e.i); fx.ring(0, 1.5, 3, 1, 8, 0.8, ...GOLD, UP); fx.sparks(p.x, 2.5, p.z, 40, 8, 4, 3, 1, 0, 4, 0, 1, 0.1); this.v.shake(0.2); }
    if (e.type === 'open') fx.ring(0, 1.5, 3, 0.5, 5, 0.6, 0.3, 2, 1.8, UP);
  }
  good(x, y, z, s, a, em, pitch = 0) { this.unit.put(x, y, z, s, s, s, a, pitch); this.box.put(x, y, z, 0.72 * s, 0.08 * s, 0.3 * s, a, pitch, 0, [0.1, 0.7, 0.6], em); this.box.put(x, y, z, 0.4 * s, 0.1 * s, 0.53 * s, a, pitch, 0, [0.1, 0.7, 0.6], em); }
  draw() {
    const m = this.m, fx = this.fx, t = this.t, L = m.lot;
    this.floor.put(0, -0.2, 0, 14, 0.4, 11);
    m.bidders.forEach((b, i) => {
      const p = m.spot(i), a = Math.atan2(-p.x, 4 - p.z), lead = L?.lead === i, out = L && b.out, F = this.faces[i];
      this.wood.put(p.x, 0.8, p.z, 2.6, 1.6, 1.2, a); this.wood.put(p.x, 1.62, p.z, 2.8, 0.12, 1.4, a, 0, 0, [1.3, 1.2, 1.1]); this.trim.put(p.x, 0.08, p.z, 2.7, 0.16, 1.3, a); this.trim.put(p.x, 1.5, p.z, 2.64, 0.05, 1.24, a);
      this.box.put(p.x + Math.sin(a) * 0.62, 1.2, p.z + Math.cos(a) * 0.62, 2 * clamp(b.cash / m.def.bidders[i][1], 0.02, 1), 0.15, 0.05, a, 0, 0, lead ? [1, 0.7, 0.2] : [0.3, 0.6, 1], out ? 0.1 : 1.2);
      F.position.set(p.x - Math.sin(a) * 0.5, 2.9 + b.flash * 0.15, p.z - Math.cos(a) * 0.5); F.rotation.y = a * 0.5;
      F.u.uF.value.set(b.flash > 0.5 ? 1 : 0, out ? 0.8 : 0, b.flash * 0.5, 1); F.u.uGlow.value.setRGB(...(lead ? [1, 0.7, 0.2] : [0.3, 0.4, 0.6]));
      for (let j = 0; j < Math.min(12, b.got); j++) { const o = ((j % 4) - 1.5) * 0.5; this.good(p.x + Math.cos(a) * o + Math.sin(a) * 0.3, 1.82 + Math.floor(j / 4) * 0.28, p.z - Math.sin(a) * o + Math.cos(a) * 0.3, 0.6, a, 0.8); }
      if (lead) { fx.beam(p.x, 1.7, p.z, 0, 1.6, 3, 0.15, GOLD, 0.6); fx.addLight(p.x, 3, p.z + 2, 5, 3.5, 1, 7); }
    });
    this.dais.put(0, 0.15, 3, 2.2, 0.3, 2.2); this.dais.put(0, 0.7, 3, 1.5, 1, 1.5); this.dais.put(0, 1.25, 3, 1.9, 0.15, 1.9); fx.plume(0, 1.3, 3, 0, 1, 0, 2.5, 1.4, 0.1, 0.5, 0.45, 1);
    const n = L ? L.n : Math.min(m.size, m.stock);
    for (let j = 0; j < n; j++) { const a = j / n * 6.28 + t * 0.5, r = n > 1 ? 0.9 : 0; this.good(Math.cos(a) * r, 2.1 + Math.sin(t * 2 + j) * 0.1, 3 + Math.sin(a) * r, 1.1, a, 1.2 + this.lvl, 0.2); }
    fx.addLight(0, 3, 3, 1, 5, 4.5, 10); fx.flat(0, 0.05, 3, 3.2 + this.lvl * 1.5, 2, 1.4, 0.4, 0.2 + this.lvl * 0.6, 10, 0.02);
    for (let j = 0; j < 24; j++) { const a = j / 24 * 6.28, on = j / 24 < this.lvl; this.box.put(Math.cos(a) * 2.6, 0.1, 3 + Math.sin(a) * 2.6, 0.3, 0.15, 0.5, -a, 0, 0, on ? [1, 0.65, 0.15] : [0.15, 0.15, 0.17], on ? 0.8 : 0.1); }
    // stock waiting at the side
    for (let j = 0; j < Math.max(0, m.stock - n); j++) this.good(-6.4 + (j % 5) * 0.8, 0.24 + Math.floor(j / 10) * 0.47, 5 + (Math.floor(j / 5) % 2) * 0.6, 1, 0, 0.5);
  }
}

// Districts stacked up the spine of Glalkod station.
export class HypeScene extends Scene {
  async load() {
    const S = this.S, m = this.m;
    await Promise.all([S.setLook('station', { sun: [-0.6, 0.6, 0.55], planet: { dir: [0.7, -0.1, -1], dist: 3.5, face: [40, 10] }, key: [0.16, 0.16, 0.2, 1.2], rim: [0.15, 0.3, 0.35, 3], vol: [0, 2000, 0, 0.0012] }), S.need(['station', 'freighter', 'kagongwe', 'crate'])]);
    const X = await pbrSets('plate', 'steel');
    this.deck = new Props(S, lathe('deck', [[0, -4.5], [0.8, -4.5], [1.2, -3.6], [2.5, -3.2], [3, -2.4], [5.2, -1.6], [5.6, -1.1], [6.8, -0.7], [7.1, -0.3], [7.1, 0.3], [6.9, 0.6], [0, 0.6]], 48), { set: X.steel, col: [1.1, 1.2, 1.3], metal: 0.5, rough: 0.45, k: 0.15, seams: 2 }, 10);
    this.box = new Props(S, 'box', { set: X.steel, col: [1.1, 1.2, 1.3], metal: 0.4, rough: 0.45, seams: 4, k: 0.3, bevel: 0.1 }, 260);
    this.tower = new Props(S, lathe('tower', [[0, 0], [1, 0], [1, 0.5], [0.8, 0.55], [0.8, 0.8], [0.5, 0.86], [0.3, 1], [0, 1]], 16), { set: X.steel, col: [1.3, 1.4, 1.5], metal: 0.5, rough: 0.4 }, 80);
    this.lit = new Props(S, 'box', { col: [1, 1, 1], rough: 0.4, wear: 0, bevel: 0.04 }, 400);
    this.band = new Props(S, 'cyl', { col: [1, 1, 1], rough: 0.4, wear: 0 }, 160);
    this.rod = new Props(S, 'cyl', { set: X.steel, col: [0.8, 0.8, 0.85], metal: 0.8, rough: 0.4 }, 80);
    const r = rng(3); this.blocks = m.d.map(d => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.28 + r() * 0.3, q = i % 2 ? r.range(3.8, 5.6) : r.range(2, 3.6); return [Math.cos(a) * q, Math.sin(a) * q, r.range(0.7, 1.4), r.range(1, 3) * d.wealth * (1.4 - q / 6), a, r()]; }));
    this.traffic = traffic(10, 8, ['freighter', 'kagongwe'], 160);
    this.focus = V3(); this.focusR = 45; this.dof = 0.2; this.k = m.d.map(d => d.hype);
  }
  at(d) { return V3(d.x * 1.1, (d.z - 15) * 1.3, ((d.i % 3) - 1) * 8); }
  place(k) { const p = this.at(this.m.d[k.id]); return { x: p.x, y: p.y + 7, z: p.z }; }
  update(dt) { const D = this.fit(72, 58, 40), a = Math.sin(this.t * 0.1) * 0.12 * this.v.opts.motion; this.cam(Math.sin(a) * D, D * 0.28, Math.cos(a) * D, 0, 2, 0, 40); this.m.d.forEach((d, i) => { this.k[i] = damp(this.k[i], d.hype, 5, dt); }); }
  handle(e) {
    const d = this.m.d[e.i]; if (!d) return; const p = this.at(d);
    if (e.type === 'sample') this.fx.ring(p.x, p.y + 1, p.z, 3, 14, 0.8, 3, 1.3, 0.3, UP);
    if (e.type === 'sold') this.fx.sparks(p.x, p.y + 4, p.z, 24, 14, 4, 3, 1, 0, 8, 0, 0.9, 0.3);
  }
  draw() {
    const S = this.S, m = this.m, fx = this.fx, t = this.t;
    S.ship('station', -260, 0, -420, 130, t * 0.02, 0, 0, { tint: [0.6, 0.6, 0.65], glow: 0.4 }); drawTraffic(S, this.traffic);
    m.d.forEach((d, i) => {
      const p = this.at(d), h = this.k[i], sel = i === m.sel, c = d.glut > 0.4 ? [1, 0.25, 0.15] : [1, 0.55, 0.12];
      this.deck.put(p.x, p.y, p.z, 1); this.band.put(p.x, p.y, p.z, 7.15, 0.22, 7.15, 0, 0, 0, c, 0.3 + h * 1.5); this.band.put(p.x, p.y - 1.9, p.z, 4.5, 0.2, 4.5, 0, 0, 0, [0.3, 0.9, 0.9], 0.8);
      const spire = 3 + d.wealth * 3; this.tower.put(p.x, p.y + 0.6, p.z, 1.3, spire, 1.3); this.rod.put(p.x, p.y + 0.6 + spire + 1, p.z, 0.1, 2.5, 0.1); fx.sprite(p.x, p.y + spire + 2.9, p.z, 1.5, 0.5, 2, 2, 0.5 + 0.5 * Math.sin(t * 3 + i));
      this.band.put(p.x, p.y + 0.6 + spire * 0.52, p.z, 1.33, 0.3, 1.33, 0, 0, 0, c, 0.3 + h * 2);
      this.blocks[i].forEach(([x, z, w, H, a, q], j) => {
        const X = p.x + x, Y = p.y + 0.6, Z = p.z + z, on = (j * 0.618) % 1 < h + 0.1, wc = on ? c : [0.4, 0.8, 0.9], e = on ? 0.6 + h * 1.6 : 0.35;
        if (q < 0.3) { this.tower.put(X, Y, Z, w * 0.55, H * 1.2, w * 0.55); this.band.put(X, Y + H * 0.4, Z, w * 0.57, 0.18, w * 0.57, 0, 0, 0, wc, e); return; }
        this.box.put(X, Y + H / 2, Z, w, H, w, a); this.box.put(X, Y + H + H * 0.12, Z, w * 0.6, H * 0.25, w * 0.6, a, 0, 0, [0.8, 0.85, 0.9]);
        this.lit.put(X, Y + H * 0.55, Z, w * 1.04, Math.min(0.5, H * 0.2), w * 1.04, a, 0, 0, wc, e); this.lit.put(X, Y + H * 1.25, Z, w * 0.4, 0.12, w * 0.4, a, 0, 0, wc, e);
      });
      fx.flat(p.x, p.y + 0.8, p.z, 8.5, c[0] * 2, c[1] * 2, c[2] * 2, 0.2 + h, 10, 0.03);
      fx.sprite(p.x, p.y + 2, p.z - 8, 8 + h * 16, c[0] * 0.5 * h, c[1] * 0.5 * h, c[2] * 0.5 * h);
      if (h > 0.3) fx.addLight(p.x, p.y + 8, p.z + 3, c[0] * 5 * h, c[1] * 5 * h, c[2] * 5 * h, 22);
      if (sel) fx.flat(p.x, p.y + 1, p.z, 10 + Math.sin(t * 4) * 0.4, 0.6, 1.5, 3, 1, 10, 0.03);
      for (let j = 0; j < Math.round(h * 16); j++) { const a = j * 2.4 + t * (0.5 + (j % 3) * 0.2), r = 3 + (j % 5); fx.sprite(p.x + Math.cos(a) * r, p.y + 2 + ((t * 2 + j) % 6), p.z + Math.sin(a) * r, 0.9, 3, 1.6, 0.4); }
      for (const j of d.links) if (j > i) {
        const o = m.d[j], q = this.at(o), flow = d.hype - o.hype; fx.beam(p.x, p.y, p.z, q.x, q.y, q.z, 0.6, TEAL, 0.25, i); this.rod.span(p.x, p.y - 1, p.z, q.x, q.y - 1, q.z, 0.18);
        const [A, B] = flow > 0 ? [p, q] : [q, p]; for (let s = 0; s < Math.ceil(Math.abs(flow) * 8); s++) { const u = (t * 0.5 + s * 0.25) % 1; fx.sprite(A.x + (B.x - A.x) * u, A.y + (B.y - A.y) * u, A.z + (B.z - A.z) * u, 1.6, 3, 1.5, 0.4); }
      }
    });
    S.ship('freighter', -8, -30, 14, 9, -1.2, 0, 0, { thrust: 0.3 });
  }
}
