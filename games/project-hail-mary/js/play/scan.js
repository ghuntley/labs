// Searching a field for the things that matter.
import * as THREE from 'three';
import * as S from '../../core/play/scan.js';
import { View, V3, ROLE_COL } from './view.js';
import { cosmos, field, ping, put, rod } from './backdrops.js';
import { specimen, marker, scrap, build } from '../gfx/props.js';
import { Decals } from '../gfx/dress.js';
import { sun, stream, halo } from '../gfx/scenery.js';
import { COL } from '../gfx/fx.js';
import { h, icon } from '../ui.js';
import { rng, damp, easeOut } from '../util.js';
import { T } from '../../core/tuning.js';
import { gloss } from '../../core/eridian.js';

const K = 0.01; // field units to metres: 10 x 6
const KEEP = new Set(['gap', 'hatchp', 'clearslide', 'hex0', 'spot', 'arc', 'cut', 'green', 'linked', 'breach', 'twitch']);
const BIG = { spot: 1.3, arc: 1, cut: 1, breach: 1.6, green: 1.2, rock: 1, feeding: 1.2, dot: 0.8, mote: 1.3 };

export class ScanView extends View {
  async init() {
    const d = this.d, th = this.theme = d.theme || 'scope';
    this.flip = this.tall; // stand the field on end for portrait screens
    const W = this.flip ? 6 : 10, H = this.flip ? 10 : 6; this.W = W; this.H = H;
    this.layer2 = new THREE.Group();
    await this.stage((k, o) => Object.assign(o, this.backdrop(k, th, W, H)));
    if (this.dead) return;
    this.add(this.layer2);
    this.cam = { x: 0, y: 0, z: 0, w: W + 0.4, h: H + 0.4, pitch: 0, yaw: 0 };
    this.marks(0.6, true);
    this.amb = { scope: 'hum', ir: 'hum', sky: 'hum', stars: 'hum', sun: 'hum', hex: 'hum', shield: 'thrum', hullcam: 'engine', blind: 'engine', panels: 'air', benchrow: 'air' }[th];
    if (th === 'shield') await this.actor('rocky', 'rocky', 0, -0.5, -0.4, 0, { scale: 1.5, blob: false });
    if (this.dead) return;
    this.populate();
  }
  backdrop(k, th, W, H) {
    const F = (o, z = -2.5) => put(k, field(Math.max(W, H) * 4, Math.max(W, H) * 3, { view: [W * 1.1, H * 1.1], ...o }), 0, 0, z);
    const base = { mood: 'bench', r: 7, fog: [60, 200], dofK: 3, keyAt: [2, 3, 8], keyI: 20, over: { dof: 0.3 }, airK: 0.3 };
    const frame = (key = '#30343a:hull', z = -0.6) => { for (const s of [-1, 1]) { k.box(key, 0, s * (H / 2 + 0.35) - 0.2, z, W + 1.1, 0.4, 0.6, { ao: false }); k.box(key, s * (W / 2 + 0.35), -H / 2 - 0.55, z, 0.4, H + 1.1, 0.6, { ao: false }); } };
    const wall = (key, z) => k.box(key, 0, -20, z, 50, 40, 0.4, { ao: false });
    const r = rng(9);
    switch (th) {
      case 'scope': {
        F({ a: '#3f8a80', b: '#123c44', c: '#a0e8c8', flow: 0.012, vig: 0.9, scale: 0.22, grain: 0.18, bokeh: 0.22, k: 1.15 });
        k.fx = fx => fx.stream(10, () => fx.add.add((Math.random() - 0.5) * W * 1.6, (Math.random() - 0.5) * H * 1.6, -1, 0.05, 0.05, 0, 6, 0.05, 0.03, 0.5, 1.2, 1.0, 0.4, 0));
        return { ...base, mood: 'micro', airK: 0, over: { sun: [30, 30], dof: 0.4, bloom: 0.5 } };
      }
      case 'ir':
        F({ a: '#2a0a08', b: '#0a0303', c: '#c03020', grid: 1, flow: 0.006, scan: 0.18, vig: 0.8, grain: 0.08, scale: 0.3 });
        frame('#1c1e22:hull');
        return { ...base, mood: 'dark', keyI: 6, key: '#ff8060', airK: 0 };
      case 'sky': {
        F({ a: '#b06a40', b: '#4a2020', c: '#ffc080', flow: 0.04, vig: 0.8, k: 1.1, scale: 0.18, grain: 0.25 }, -4);
        put(k, stream([[-16, 6, -3], [-4, 2, -3], [5, -1, -3], [16, -6, -3]], 3.5, 2.5, '#ff3020', { a: 0.35, flow: 0.2 }), 0, 0, 0);
        return { ...base, mood: 'bench', airK: 0, over: { sun: [40, 30], rim: [1, 0.6, 0.4] } };
      }
      case 'stars': {
        const o = cosmos(k, 'space', { far: 0.5, r: 8, over: { stars: 0.35 } });
        if (this.d.layout === 'row') { const p = this.at(-120, 300); put(k, sun(1.3, '#ffb060', { k: 1.6, halo: 6 }), p.x, p.y, -1); }
        return o;
      }
      case 'sun': {
        put(k, sun(this.flip ? 9 : 8, '#ff9a40', { k: 1.15, halo: 3, glow: 0.6, spots: 0, rays: 0 }), 0, 0, this.flip ? -9.3 : -8.3);
        return { ...cosmos(k, 'dark', { r: 8 }), over: { bloom: 0.4 } };
      }
      case 'hex': {
        wall('#2a241e:xeno', -1.2);
        for (let j = -9; j <= 9; j++) for (let i = -12; i <= 12; i++) { const x = (i + (j & 1) * 0.5) * 1.18, y = j * 1.02; if (Math.abs(x) < W / 2 + 0.3 && Math.abs(y) < H / 2 + 0.3) continue; k.add(r.pick(['#5a4a3a:xeno', '#4e443a:xeno', '#665848:xeno']), new THREE.CylinderGeometry(0.6, 0.66, 0.3, 6).rotateX(Math.PI / 2), { x, y, z: -0.9, ao: false }); }
        k.lamp(-3, 2, 4, '#ffe0c0', 14, 16); k.lamp(4, -2, 4, '#ff9040', 10, 14);
        return { ...base, mood: 'tunnel', over: { sun: [30, 30] } };
      }
      case 'shield': {
        F({ a: '#101a30', b: '#03050a', c: '#4080ff', flow: 0.01, vig: 0.6, grain: 0.1 }, -4);
        const disc = put(k, build(b => { b.cyl('#5a4a3a:stone', 0, 0, 0, 1, 0.3, 1, 10, { r: [Math.PI / 2] }); b.cyl('#3a3028:rock', 0, 0, 0.16, 0.8, 0.05, 0.8, 10, { r: [Math.PI / 2] }); }), 0, 0, -0.6);
        disc.scale.set(W * 0.4, H * 0.4, 1);
        k.lamp(0, 1, 3, '#ffa860', 12, 12);
        k.fx = fx => fx.stream(5, () => { const a = Math.random() * 6.28, p = V3(Math.cos(a) * 14, Math.sin(a) * 11, -1), q = V3(Math.cos(a) * W * 0.42, Math.sin(a) * H * 0.42, -0.3); fx.dart(p, q, COL.storm, 0.05, 0.5); });
        return { ...base, mood: 'tunnel', over: { sun: [30, 40], sunI: 2.4 } };
      }
      case 'hullcam': {
        wall('#a8a8a4:hull', -0.8);
        for (let x = -15; x <= 15; x += 2.5) k.box('#70767c:hull', x, -20, -0.55, 0.15, 40, 0.15, { ao: false });
        for (let y = -12; y <= 12; y += 2) k.box('#8c9298:steel', 0, y, -0.57, 50, 0.08, 0.1, { ao: false });
        const D = new Decals(); for (let i = 0; i < 10; i++) D.wall(r.pick(['scorch', 'streak', 'scuff']), r.r(-W, W), r.r(-H, H), -0.6, 0, 1, r.r(2, 4), r.r(2, 4), { a: 0.5 }); D.build(k);
        return { ...base, mood: 'space', open: true, over: { sun: [-50, 30], sunI: 3, gnd: '#2a5a40', fill: 0.6 } };
      }
      case 'blind':
        wall('metal:#70767c', -0.5); frame('#8c9298:steel', -0.2);
        for (let i = 0; i < 4; i++) k.pic('hazard', -W / 2 + (i + 0.5) * W / 4, H / 2 + 0.7, -0.28, W / 4, 0.3);
        k.lamp(0, 3, 4, '#ffc890', 14, 14);
        return { ...base, mood: 'dim', over: { sun: [30, 35], sunI: 1.8 } };
      case 'panels':
        wall('#4a5058:hull', -0.5);
        for (let x = -15; x <= 15; x += 3) k.box('#3a3e44:hull', x, -20, -0.25, 0.2, 40, 0.2, { ao: false });
        k.lamp(-3, 3, 5, '#ffd0a0', 12, 16);
        return { ...base, mood: 'dim', over: { sun: [30, 35], sunI: 1.6, envI: 0.6 } };
      case 'benchrow':
        wall('#2c3036:top', -0.4); frame('#8c9298:steel', -0.2);
        return { ...base, mood: 'lab', over: { sun: [30, 40] } };
    }
    F({}); return base;
  }
  at(x, y, z = 0) { const u = (x - 500) * K, v = (300 - y) * K; return this.flip ? V3(v, -u, z) : V3(u, v, z); }

  populate() {
    for (const c of [...this.layer2.children]) scrap(c);
    this.picks = []; this.ents = []; this.w = this.s.w; this.cursor = -1; this.hoverI = -1;
    const s = this.s, d = this.d, w = S.wave(s, d), lay = w.layout || d.layout || 'scatter';
    this.guided = S.guided(s, d); this.seeker = this.me === s.lead;
    if (w.empty) {
      const n = w.empty, cols = n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const cw = 1000 / cols, ch = 600 / rows, p = this.at((i % cols + 0.5) * cw, (Math.floor(i / cols) + 0.5) * ch);
        const m = marker(1, '#ff7050', { up: true, kind: 8, a: 0.8, w: 0.02 }); m.position.copy(p);
        const sx = cw * K / 2 * 0.95, sy = ch * K / 2 * 0.95; m.scale.set(this.flip ? sy : sx, this.flip ? sx : sy, 1);
        this.layer2.add(m); this.ents.push({ o: m, p, sweep: true });
        this.pickable(i, p, Math.min(sx, sy) * 1.3, { off: () => this.s.swept.includes(i) });
      }
      return;
    }
    const n = s.ents.length, cols = w.cols || d.cols || Math.ceil(Math.sqrt(n * 1.7)), rows = Math.ceil(n / cols);
    let size = 1;
    if (lay === 'grid') size = Math.min(10 / cols, 6 / rows) * 0.95;
    const hu = Math.min(10 / (cols + 0.5), 6.2 / (rows * 0.87));
    if (lay === 'hex') size = hu / 0.87 * 0.98;
    else if (lay === 'ring') size = Math.min(1.4, 19 / n);
    else if (lay === 'row') size = Math.min(1.3, 9 / n);
    else size = Math.min(1.1, 4.2 / Math.sqrt(n) + 0.2);
    this.size = size;
    const hideLooks = this.guided && this.seeker;
    const decoy = hideLooks && Object.values(w.kinds).find(k => !k.want);
    s.ents.forEach((e, i) => {
      const k = w.kinds[e.k], look = decoy ? decoy.look : k.look, sc = size * (k.size || 1) * (lay === 'scatter' ? BIG[look] || 1 : 1);
      const g = new THREE.Group(), o = specimen(look, i + s.w * 50); g.add(o); g.scale.setScalar(sc);
      let p = this.at(e.x, e.y);
      if (lay === 'hex') { const u = hu, c = i % cols, rw = Math.floor(i / cols); p = this.at(500 + (c - (cols - 1) / 2 + (rw % 2 ? 0.25 : -0.25)) * u * 100, 300 + (rw - (rows - 1) / 2) * u * 87); }
      g.position.copy(p); this.layer2.add(g);
      if (lay === 'hex') g.rotation.z = this.flip ? Math.PI / 6 : 0;
      if (lay === 'ring') g.rotation.z = Math.atan2(p.y, p.x);
      const E = { g, o, p, k, look, sc, ph: e.ph / 100, move: k.move, born: 0, i };
      if (this.guided && !this.seeker && k.want && look !== 'gap') { E.sense = marker(0.75, ROLE_COL[this.me] || '#ffb060', { up: true, kind: 1, a: 1.3 }); g.add(E.sense); }
      E.mark = marker(0.8, '#ffd060', { up: true, kind: 4, a: 1.8 }); E.mark.visible = false; g.add(E.mark);
      if (look === 'linked') { const c = this.at(500, 300); this.layer2.add(put({ root: new THREE.Group() }, halo(1.4, '#ffe0a0', 1.6, { rays: 0.6 }), c.x, c.y, 0)); const l = rod('!#ffc080:1.5', 0.015); l.userData.set(c, p); this.layer2.add(l); }
      if (look === 'green' && lay === 'row') { const a = this.at(-120, 300), m = this.at((e.x - 120) / 2, 20); this.layer2.add(stream([a.toArray(), m.toArray(), p.toArray()], 0.08, 0.4, '#ff2a18', { a: 1.2 })); }
      if (look === 'breach') this.breach = p;
      this.ents.push(E);
      this.pickable(i, g, 0.5 * sc, { off: () => !!this.s.ents[i]?.got, mr: Math.max(0.8, sc) });
      if (e.got) this.taken(E, true);
    });
    if (this.breach && !this.smoking) { this.smoking = true; this.st.fx.stream(20, () => this.st.fx.add.add(this.breach.x, this.breach.y, 0.3, (Math.random() - 0.3) * 2, (Math.random() - 0.2) * 2, 1, 1.2, 0.3, 0.05, 4, 1, 0.3, 0.8, 0)); }
  }
  taken(E, snap) {
    E.got = true; if (E.sense) E.sense.visible = false;
    const u = E.o.userData;
    if (u.fill) u.fill.visible = true;
    else if (u.door) { if (snap) u.door.rotation.y = -1.9; else this.tween(0.5, t => { u.door.rotation.y = -1.9 * easeOut(t); }); }
    else if (this.theme === 'scope' && E.look === 'dot') { E.o.visible = false; E.g.add(specimen('bubble', E.i)); }
    else if (!KEEP.has(E.look)) E.fade = snap ? 0 : 1;
    if (KEEP.has(E.look) && !u.fill && !u.door) E.g.add(marker(0.7, '#50e0a0', { up: true, kind: 0, a: 1 }));
  }

  choose(i) {
    const s = this.s, w = S.wave(s, this.d);
    if (this.me < 0 || s.over) return;
    if (w.empty) { if (this.seeker) this.send([S.OP.SWEEP, i, 0]); return; }
    if (this.guided && !this.seeker) { this.send([S.OP.MARK, i, 0]); return; }
    this.send([S.OP.TAKE, i, 0]);
  }
  say(e) { return this.flip && e.w?.[1] === 'see' ? gloss([{ left: 'up', right: 'down', up: 'right', down: 'left' }[e.w[0]] || e.w[0], 'see']) : null; }
  hint([, a]) { this.hintAt(a); this.g.note('Look inside the ring.'); return true; }
  aiAfter([op]) { return op === S.OP.MARK ? 0.8 : 1.0; }
  wait(r) { return this.guided && r === this.s.lead && this.time - (this.markedAt || 0) < 0.9; }

  event(ev) {
    for (const e of ev) {
      const E = this.ents[e.i];
      if (e.e === 'good' && E) {
        this.hintT = 0;
        const p = (E.g || E.o).position;
        if (E.sweep) { this.sfx('ping', 0.6); ping(this, p, '#ff6040', 1.5, true, 0.9); }
        else { this.taken(E); ping(this, p, '#60e0a0', 0.9 * E.sc, true); this.st.fx.burst(p.x, p.y, p.z + 0.2, COL.life, 14, 2, 0.12, 0.6); if (this.theme === 'panels') this.sfx('door', 0.6); }
      }
      if ((e.e === 'bad' || e.e === 'info') && E?.g) { E.wob = 1; if (e.e === 'info') { this.sfx(this.theme === 'hex' ? 'tap' : 'look', 0.6, 0.8 + (e.i % 5) * 0.1); E.seen = true; } else ping(this, E.g.position, '#ff4030', 0.7, true, 0.4); }
      if (e.e === 'sig') { this.markedAt = this.time; if (this.cast.rocky && E?.g) { this.cast.rocky.face(E.g.position.x, 1); this.cast.rocky.act('work', 1); } }
      if (e.e === 'wave') { this.g.hold(0.6); this.pending = true; this.later(0.5, () => { this.pending = false; this.populate(); this.sync(); this.draw(); }); }
    }
  }
  sync() {
    if (this.pending) return;
    if (this.w !== this.s.w) this.populate();
    this.ents.forEach((E, i) => {
      if (E.sweep) { const done = this.s.swept.includes(i); E.o.userData.U.uA.value = done ? 0.12 : 0.9; return; }
      const e = this.s.ents[i]; if (!e) return;
      if (e.got && !E.got) this.taken(E, true);
      E.mark.visible = !!e.mark && !e.got;
    });
  }
  frame(dt, t) {
    for (const E of this.ents) {
      if (!E.g) continue;
      E.born = Math.min(1, E.born + dt / T.popS);
      if (E.move && !E.got) { const a = T.driftUnits * K; E.g.position.set(E.p.x + Math.sin(t * 0.7 + E.ph) * a, E.p.y + Math.cos(t * 0.55 + E.ph * 1.7) * a, 0); }
      E.o.userData.tick?.(t);
      E.wob = Math.max(0, (E.wob || 0) - dt * 3);
      let k = easeOut(E.born) * (this.hoverI === E.i ? 1.12 : 1);
      if (E.fade !== undefined) { E.fade = Math.max(0, E.fade - dt * 3); k *= E.fade; E.g.visible = E.fade > 0.01; }
      E.k2 = damp(E.k2 ?? k, k, 16, dt);
      E.g.scale.setScalar(Math.max(0.001, E.sc * E.k2 * (E.seen ? 0.92 : 1)));
      E.o.position.x = Math.sin(E.wob * 25) * 0.08 * E.wob;
    }
  }
  draw() {
    const s = this.s, d = this.d, w = S.wave(s, d), other = this.g.names()[1 - this.me] || 'Your partner';
    let text;
    if (s.over) text = 'Search complete.';
    else if (this.me < 0) text = 'Watching.';
    else if (w.empty) text = `Sweep each sector. ${s.need - s.got} left.`;
    else if (this.guided && !this.seeker) text = s.ents.some(e => e.mark) ? `Marked. ${other} is on it.` : `Only you can sense them. Mark one for ${other}.`;
    else if (this.guided) text = s.ents.some(e => e.mark) ? `Take the one ${other} marked.` : `Wait for ${other} to mark a target.`;
    else if (w.order) text = `Find: ${w.kinds[w.order[s.got]]?.name || ''}`;
    else { const want = [...new Set(Object.values(w.kinds).filter(k => k.want).map(k => k.name))]; text = `${s.need - s.got} to find${want.length === 1 ? ': ' + want[0] : ''}`; }
    this.ctl(h('div.prompt.solo', icon(this.guided && !this.seeker ? 'live' : 'eye'), h('span', text)));
  }
}
