// Moving through a place one cell at a time.
import * as THREE from 'three';
import * as P from '../../core/play/path.js';
import { View, V3 } from './view.js';
import { cosmos, ping, put, rod, drift, field } from './backdrops.js';
import { thing, marker, build, specimen } from '../gfx/props.js';
import { model } from '../gfx/models.js';
import { halo, planet, rockGeo, pipes, screen } from '../gfx/scenery.js';
import { Decals } from '../gfx/dress.js';
import { COL } from '../gfx/fx.js';
import { h, btn, icon } from '../ui.js';
import { rng, damp, hash } from '../util.js';
import { T } from '../../core/tuning.js';

const C = 1.3; // metres per cell
const THEMES = {
  cabin: { floor: 'rubber', wall: '#c8cacc:plastic', block: ['stowage', 'supplybin', 'stowage'], mood: 'cabin', dress: 'ship', amb: 'air', light: '#e0ecff' },
  float: { floor: '#5e646c:hull', wall: '#c0c4c8:plastic', block: ['autoclave', 'chamber', 'printer', 'supplybin'], mood: 'lab', dress: 'ship', amb: 'air', light: '#c0d8ff', air: 1 },
  rescue: { floor: 'deck', wall: '#8a8480:hull', block: ['console', 'locker'], mood: 'alert', dress: 'wreck', amb: 'fire', light: '#ff4030', haz: 'fire', weather: 'embers' },
  wreck: { floor: 'deck', wall: '#a8a49c:plastic', block: ['console', 'supplybin', 'stowage'], mood: 'alert', dress: 'wreck', amb: 'engine', light: '#ff6040', haz: 'junk', weather: 'sparks' },
  dark: { floor: 'rubber', wall: '#8a9098:hull', block: ['supplybin', 'autoclave', 'stowage'], mood: 'dark', dress: 'ship', amb: 'hum', light: '#6080ff', haz: 'spark' },
  hull: { floor: '#c8c6c0:hull', mood: 'space', sky: 'blip', amb: 'air', air: 1, eva: 1, haz: 'gap' },
  hullgreen: { floor: '#c8c6c0:hull', mood: 'space', sky: 'adrian', amb: 'air', air: 1, eva: 1, haz: 'gap' },
  hullfire: { floor: '#a89a92:hull', mood: 'space', sky: 'atmo', amb: 'engine', eva: 1, haz: 'hot', weather: 'embers' },
  bays: { floor: 'deck', mood: 'space', sky: 'blip', amb: 'air', air: 1, eva: 1, haz: 'gap', bays: 1 },
  void: { mood: 'space', sky: 'blip', amb: 'air', air: 1, eva: 1, haz: 'spin', open: 1 },
  stars: { mood: 'void', sky: 'dark', amb: 'hum', open: 1, token: 'probe', haz: 'gap' },
  lattice: { mood: 'micro', amb: 'thrum', open: 1, token: 'amoeba' },
  garden: { floor: 'gravel:#b0a090', mood: 'erid', dress: 'erid', amb: 'thrum', weather: 'motes', garden: 1 },
};
const DIRN = { up: 0, right: 1, down: 2, left: 3 };
const STAYS = new Set(['bed', 'shroud', 'arms', 'scope', 'printer', 'sick', 'ring', 'anchor', 'green', 'gems', 'bench', 'sludge', 'mount']);
const LOOK = { explore: 'toga', carry: 'hurt', drift: 'yaosuit', garden: 'old' };
const TALL = { sem: 0.6, mill: 0.6, printer: 0.75, chamber: 0.75, console: 0.7, locker: 0.65, autoclave: 1.3 };

export class PathView extends View {
  async init() {
    const d = this.d, G = this.G = P.gridOf(d), th = this.th = THEMES[d.theme] || THEMES.cabin;
    this.flip = this.tall && G.w > G.h; this.route = []; this.walker = this.me === this.s.lead;
    this.blind = !!d.dark && this.walker && this.g.team;
    this.amb = th.amb; this.aiGap = 0.25;
    const W = (this.flip ? G.h : G.w) * C, D = (this.flip ? G.w : G.h) * C;
    await this.stage((k, o) => Object.assign(o, this.build(k, W, D)));
    if (this.dead) return;
    this.cam = { x: 0, y: 0.3, z: 0, w: W + 0.8, h: D * 0.8 + 0.9, pitch: 0.92, yaw: 0 };
    // things on the board
    this.items = {};
    G.cells.forEach((c, i) => {
      const p = this.at(i);
      if (d.items?.[c]) {
        const it = d.items[c], t = this.add(thing(it.look, { r: 0.42 }), p.x, 0, p.z);
        t.scale.setScalar(1.35); t.userData.set(it.opt ? 'dim' : ''); this.items[i] = t;
        if (th.air && !STAYS.has(it.look) && !th.floor?.includes('hull') && !th.bays) t.userData.float = i;
      }
      if (c === 'D') { const g = this.add(build(b => { b.box('#c08a20:panel', 0, 0.6, 0, C * 0.92, 1.2, 0.4); b.box('#30343a:satin', 0, 0.6, 0, 0.05, 1.22, 0.42); b.box('!#ff4030:2', 0, 1.21, 0, 0.7, 0.03, 0.14); for (const s of [-1, 1]) { b.box('!#ff4030:2', 0, 0.9, s * 0.21, 0.6, 0.12, 0.02); b.box('#50565e:panel', s * C * 0.44, 0.65, 0, 0.14, 1.3, 0.5); } }), p.x, 0, p.z); const across = G.cells[i - 1] === '#' || G.cells[i + 1] === '#'; g.rotation.y = (across ? 0 : Math.PI / 2) + (this.flip ? Math.PI / 2 : 0); (this.doors ||= {})[i] = g; this.pickable(i, g, 0.7, { dy: 0.5, off: () => !P.isDoor(this.s, d, i) }); }
      if (c === 'H' || (c === 'S' && d.carry && !G.cells.includes('H'))) { this.add(marker(0.7, '#60b0ff', { kind: 1, a: 1.2 }), p.x, 0.04, p.z); if (th.eva) { const hm = this.add(model('hatch'), p.x, 0.02, p.z); hm.rotation.x = -Math.PI / 2; hm.scale.setScalar(0.8); } }
      if (c === '~') this.hazard(p, i);
    });
    if (this.s.goal >= 0) {
      const p = this.at(this.s.goal);
      this.goalMark = this.add(marker(0.75, '#ffc060', { kind: 1, a: 1.4 }), p.x, 0.05, p.z);
      if (d.goalLook === 'grace') { const a = await this.actor('grace', 'grace', p.x, 0.1, p.z, 1.2, { pose: 'lie', scale: 0.8 }); if (a) { const s = this.add(model('seat'), p.x + 0.5, 0.3, p.z); s.rotation.order = 'YXZ'; s.rotation.set(0, 1.2, 1.5); s.scale.setScalar(0.8); } }
      else { const look = { star: 'sun', disc: 'coin' }[d.goalLook] || d.goalLook || 'hatch'; this.goalObj = this.add(thing(look, { lamp: false }), p.x, 0, p.z); this.goalObj.scale.setScalar(1.3); }
    }
    // the one who moves
    const p = this.at(this.s.at); this.pos = p.clone();
    if (th.token) {
      this.tok = this.add(new THREE.Group(), p.x, 0.5, p.z);
      if (th.token === 'amoeba') { const a = specimen('amoeba', 3); a.scale.setScalar(1.2); a.rotation.x = -1.2; this.tok.add(a); this.tok.userData.tick = a.userData.tick; }
      else { this.tok.add(halo(1.6, '#ff5030', 2, { rays: 0.6 })); this.tok.add(build(b => b.ball('!#ff8060:3', 0, 0, 0, 0.12))); }
    } else if (this.s.lead === 1) this.me3 = await this.actor('rocky', d.theme === 'rescue' ? 'rocky' : this.g.net ? 'ball' : 'rocky', p.x, 0, p.z, 0, { scale: 0.85 });
    else this.me3 = await this.actor('grace', th.eva ? 'eva' : this.lookOf('grace', LOOK[this.g.P.id] || 'grace'), p.x, th.air ? 0.15 : 0, p.z, 0, { scale: 0.85, air: !!th.air, pose: th.air ? 'float' : 'stand' });
    if (this.dead) return;
    // company
    const id = this.g.P.id;
    if (id === 'tour' || id === 'carry') { this.pal = await this.actor('rocky', id === 'carry' ? 'burnt' : 'ball', p.x, id === 'tour' ? 0.3 : 0, p.z, 0, { scale: 0.6, air: id === 'tour', pose: id === 'carry' ? 'down' : 'stand' }); this.palAt = p.clone(); }
    if (d.tether || id === 'carry') this.line = this.add(rod(d.tether ? '#e0a020:cloth' : '#c0c0c0:cloth', 0.025));
    this.steps4 = [0, 1, 2, 3].map(() => this.add(marker(0.55, '#cfe4ff', { kind: 5, a: 0.4, w: 0.05 })));
    this.arrow = this.add(new THREE.Group()); const ch = marker(0.55, '#ffb060', { kind: 6, a: 1.8 }); this.arrow.add(ch); this.arrow.visible = false;
    this.trail = [];
    this.marks(0.65, false);
    if (this.blind) this.veil();
    if (th.token === 'probe') this.links = [];
  }
  at(i, y = 0) { const [x, z] = P.xy(this.d, i), u = (x - (this.G.w - 1) / 2) * C, v = (z - (this.G.h - 1) / 2) * C; return this.flip ? V3(-v, y, u) : V3(u, y, v); }
  cellAt(px, py) {
    const g = this.st.ground(px, py, 0); if (!g) return -1;
    const u = this.flip ? g.z : g.x, v = this.flip ? -g.x : g.z, x = Math.round(u / C + (this.G.w - 1) / 2), y = Math.round(v / C + (this.G.h - 1) / 2);
    return x < 0 || y < 0 || x >= this.G.w || y >= this.G.h ? -1 : y * this.G.w + x;
  }
  /** Screen direction to grid direction. */
  dir(a) { const k = DIRN[a]; return k === undefined ? -1 : this.flip ? (k + 3) % 4 : k; }
  screenDir(k) { return ['up', 'right', 'down', 'left'][this.flip ? (k + 1) % 4 : k]; }

  build(k, W, D) {
    const th = this.th, G = this.G, r = rng(hash(this.g.P.id || this.d.title || 'p')), R = Math.max(W, D) / 2 + 1;
    const walls = G.cells.map((c, i) => (c === '#' ? i : -1)).filter(i => i >= 0);
    const nx = this.flip ? G.h : G.w, nz = this.flip ? G.w : G.h;
    if (this.d.theme === 'lattice') {
      const f = put(k, field(80, 80, { a: '#4a3020', b: '#120a06', c: '#c08040', flow: 0.01, vig: 0.8, view: [W * 1.3, D * 1.6], scale: 0.2, grain: 0.2, bokeh: 0.15 }), 0, -3, 0); f.rotation.x = -Math.PI / 2;
      const knots = {};
      for (const i of walls) {
        const p = this.at(i), top = [p.x + r.r(-0.15, 0.15), r.r(0.45, 0.75), p.z + r.r(-0.15, 0.15)]; knots[i] = top;
        k.add(r.pick(['#c8a070:xeno', '#b08858:xeno', '#a89880:xeno']), new THREE.IcosahedronGeometry(0.42, 1), { x: top[0], y: top[1], z: top[2], ry: r() * 3, rx: r(), ao: false });
        k.beam('#6a5840:xeno', [p.x, -3, p.z], top, 0.12, { seg: 6 });
        for (let j = 0; j < 3; j++) { const a = j * 2.1 + r(), q = [p.x + Math.cos(a) * 0.45, top[1] + r.r(-0.3, 0.4), p.z + Math.sin(a) * 0.45]; k.ball('#d8b888:xeno', ...q, 0.16, { seg: 10, rings: 8 }); k.beam('#8a7458:xeno', top, q, 0.05, { seg: 5 }); }
      }
      for (const i of walls) { const [x] = P.xy(this.d, i); for (const j of [x < G.w - 1 ? i + 1 : -1, i + G.w]) if (knots[j]) k.beam('#a08a6a:xeno', knots[i], knots[j], 0.11, { seg: 6 }); }
      G.cells.forEach((c, i) => { if (c !== '#') { const p = this.at(i); k.torus('glow:#c08040:0.5', p.x, 0, p.z, 0.22, 0.015, { seg: 16 }); } });
      k.fx = fx => fx.stream(16, () => fx.add.add((Math.random() - 0.5) * W, Math.random() * 2, (Math.random() - 0.5) * D, 0.1, 0.1, 0, 5, 0.08, 0.04, 1.6, 1.1, 0.6, 0.6, 0));
      return { mood: 'micro', r: R, over: { bg: ['#3a2414', '#0a0604'], fog: '#2a1a10', glow: '#c08040', rim: [1, 0.7, 0.4] }, fog: [40, 100], keyI: 30, airK: 0.3 };
    }
    if (th.sky) {
      const green = th.sky === 'adrian' || th.sky === 'atmo';
      const o = cosmos(k, green ? 'dark' : th.sky, { far: 0.6, r: R });
      if (green) {
        o.mood = 'space'; o.over = { sun: [-50, 40], sunI: 3.4, gnd: '#2a5a40', fill: 0.8, rim: [0.4, 0.8, 0.55] };
        const p = put(k, planet(120, 'adrian', V3(-0.7, 0.6, 0.2), { hot: th.sky === 'atmo' ? 0.2 : 0 }), 40, -150, -110); k.tick(dt => { p.userData.spin.rotation.y += dt * 0.01; });
        if (th.sky === 'atmo') { o.over = { sun: [-60, 30], sunI: 3, sunC: '#ffb090', gnd: '#a03020', fill: 0.9, rim: [1, 0.4, 0.25] }; put(k, halo(120, '#ff4020', 0.4, { core: 0 }), -30, -40, -40); }
      } else if (th.sky === 'blip') { k.root.children[0].position.set(70, -220, -260); o.over.sunI = 3.6; }
      o.weather = th.weather;
      if (th.open) {
        G.cells.forEach((c, i) => {
          if (c === '#') return; const p = this.at(i), [x] = P.xy(this.d, i);
          if (th.token) { k.ball('glow:#8098d0:1.4', p.x, 0.4, p.z, 0.06, { seg: 8, rings: 6 }); for (const j of [x < G.w - 1 ? i + 1 : -1, i + G.w]) if (G.cells[j] && G.cells[j] !== '#') { const q = this.at(j); k.beam('glow:#3a5488:1', [p.x, 0.4, p.z], [q.x, 0.4, q.z], 0.015, { seg: 4 }); } }
          else if (c !== '~') k.torus('glow:#6080b0:0.9', p.x, 0, p.z, 0.3, 0.015, { seg: 20 });
        });
        if (!th.token) { put(k, model('hm_tail', { glow: 0.1 }), this.flip ? 6 : -W / 2 - 9.5, -3, this.flip ? -D / 2 - 9.5 : 6, this.flip ? -Math.PI / 2 : Math.PI); }
        else for (let i = 0; i < 40; i++) put(k, halo(r.r(0.5, 1.5), r.pick(['#c0d0ff', '#ffd0b0']), 0.7), r.r(-24, 24), r.r(-14, -4), r.r(-24, 10));
        return o;
      }
      // a stretch of hull plating along the crown of the ship; gaps are left open
      const along = !this.flip, L = (along ? W : D) + 30, rad = (along ? D : W) / 2 + 3.5;
      const body = new THREE.CylinderGeometry(rad, rad, L, 48, 1, true); if (along) body.rotateZ(Math.PI / 2); else body.rotateX(Math.PI / 2);
      k.add(th.bays ? '#5a6068:hull' : '#a8a8a4:hull', body, { y: -rad - 0.9, ao: false, shape: { kind: 'shell', max: 0.3 } });
      for (let t = -L / 2; t <= L / 2; t += 3.2) k.torus('#70767c:hull', along ? t : 0, -rad - 0.9, along ? 0 : t, rad + 0.02, 0.08, { upright: true, ry: along ? Math.PI / 2 : 0, seg: 48 });
      G.cells.forEach((c, i) => {
        const p = this.at(i);
        if (c === '~') { k.box('#15171a:smooth', p.x, -0.95, p.z, C, 0.1, C, { ao: false }); if (th.haz !== 'hot') for (let j = 0; j < 3; j++) k.bit('#3a3e44:steel', p.x - 0.4 + j * 0.4, -0.85, p.z, 0.06, 0.5, C); return; }
        k.box(th.floor, p.x, -1.2, p.z, C - 0.04, 1.2, C - 0.04, { ao: false, seam: false });
        if (c !== '#' && !th.bays && r() < 0.5) k.box('#c89a18:smooth', p.x + 0.42, 0, p.z - 0.42, 0.26, 0.07, 0.05);
      });
      // plating continues fore and aft
      for (const s of [-1, 1]) {
        const off = s * ((along ? W : D) / 2 + 6), w2 = along ? 12 : W, d2 = along ? D : 12;
        k.box(th.bays ? '#6a7078:hull' : '#b4b2ac:hull', along ? off : 0, -1.3, along ? 0 : off, w2, 1.25, d2, { ao: false });
        for (let i = 0; i < 7; i++) { const u = s * ((along ? W : D) / 2 + r.r(0.8, 8)), v = r.r(-0.45, 0.45) * (along ? D : W); k.box(r.pick(['#b08a40:gold', '#9aa0a6:steel', '#7c8288:hull', '#30343a:smooth']), along ? u : v, -0.05, along ? v : u, r.r(0.4, 1.2), r.r(0.08, 0.35), r.r(0.4, 1)); }
      }
      for (const s of [-1, 1]) { const e = s * ((along ? D : W) / 2 + 0.15); k.beam('#c89a18:smooth', along ? [-L / 2, 0.12, e] : [e, 0.12, -L / 2], along ? [L / 2, 0.12, e] : [e, 0.12, L / 2], 0.03, { seg: 6 }); }
      if (k.detail) { const Dc = new Decals(); G.cells.forEach((c, i) => { if (c === '.' && r() < 0.3) { const p = this.at(i); Dc.ground(th.haz === 'hot' ? 'scorch' : r.pick(['scuff', 'stain']), p.x, 0, p.z, 1.1, r() * 6, { a: th.haz === 'hot' ? 0.6 : 0.35 }); } }); Dc.build(k); }
      for (const i of walls) {
        const p = this.at(i);
        if (th.bays) { k.cyl('#b8bcc0:hull', p.x, 0, p.z, 0.5, 1.0, { seg: 20 }); k.ball('#b8bcc0:hull', p.x, 1.0, p.z, 0.5, { half: true, sy: 0.5, seg: 20 }); k.torus('#8c9298:steel', p.x, 0.7, p.z, 0.52, 0.04); k.cyl('#a03020:smooth', p.x, 0.4, p.z, 0.51, 0.12, { seg: 20 }); }
        else {
          const kind = r.i(3);
          k.box('#3a3e44:smooth', p.x, 0, p.z, C * 0.9, 0.1, C * 0.9);
          if (kind === 0) { k.box('#c8a040:gold', p.x, 0.1, p.z, C * 0.75, 0.7, C * 0.75, { bev: 0.08 }); for (const q of [-0.25, 0.25]) k.box('#30343a:smooth', p.x + q, 0.1, p.z, 0.05, 0.72, C * 0.77); }
          else if (kind === 1) { k.box('#9aa0a6:hull', p.x, 0.1, p.z, C * 0.8, 0.55, C * 0.8); k.mat('vent', p.x, p.z, C * 0.6, C * 0.6, 0.66); }
          else { k.cyl('#b0b4b8:steel', p.x, 0.1, p.z, 0.42, 0.6, { seg: 20 }); k.ball('#8c9298:hull', p.x, 0.7, p.z, 0.42, { half: true, sy: 0.6 }); k.cyl('#30343a:smooth', p.x, 1.0, p.z, 0.03, 0.5, { seg: 6 }); }
        }
      }
      if (th.bays) for (let t = -L / 2; t <= L / 2; t += C * 2) k.box('#5a6068:hull', along ? t : -W / 2 - 0.4, -0.5, along ? -D / 2 - 0.4 : t, 0.25, 1.8, 0.25);
      return o;
    }
    if (th.garden) {
      k.terrain('gravel:#b8a898', 90, 90, 48, (x, z) => { const e = Math.max(0, Math.max(Math.abs(x) - W / 2 - 1, Math.abs(z) - D / 2 - 1)); return Math.min(4, e * 0.2) * (0.6 + 0.4 * Math.sin(x * 0.3 + z * 0.2)); });
      G.cells.forEach((c, i) => { const p = this.at(i); if (c !== '#') k.cyl('basalt:#d0c0b0', p.x, -0.1, p.z, C * 0.5, 0.14, { seg: 8, ry: r() * 3 }); });
      const gems = ['#4a7a6a:gloss', '#8a4a5a:gloss', '#b08a40:gloss', '#4a6080:gloss'];
      for (const i of walls) { const p = this.at(i); k.add(r.pick(['tiger', 'rock', 'basalt']), rockGeo(0.62, i, r.r(0.7, 1.1), 2), { x: p.x, y: 0.3, z: p.z, ry: r() * 6, ao: false }); if (r() < 0.45) k.add(r.pick(gems), rockGeo(0.22, i + 50, 1.1, 1), { x: p.x + 0.35, y: 0.15, z: p.z + 0.4, ao: false }); }
      for (let i = 0; i < 40; i++) { const a = r() * 6.28, dd = R + r.r(1.5, 14), x = Math.cos(a) * dd * 1.2, z = Math.sin(a) * dd; if (Math.abs(x) < W / 2 + 1.2 && Math.abs(z) < D / 2 + 1.2) continue; if (z > D / 2 && Math.abs(x) < W / 2 + 2) { k.add(r.pick(gems), rockGeo(0.3, i, 0.8, 1), { x, y: 0.1, z, ao: false }); continue; } k.put(r.pick(['boulder', 'boulder2', 'boulder3']), x, -0.2, z, r() * 6, r.r(0.8, 2.2)); }
      for (let i = 0; i < 7; i++) { const x = -W / 2 - 2 + i * (W + 4) / 6; k.put('epylon', x, 0, -D / 2 - 2.5 - (i % 2), i); }
      k.lamp(-3, 4, 0, '#ffc890', 20, 16); k.lamp(4, 4, -2, '#ffb080', 16, 16);
      return { mood: 'erid', r: R, theme: 'erid', clear: R, fog: [30, 80], weather: 'motes', keyI: 15 };
    }
    // indoors, seen from above with the near wall cut away
    const dark = this.d.theme === 'dark', wreck = th.dress === 'wreck', trim = '#7c8288:hull', m = 0.5;
    k.box(th.floor, 0, -0.4, 0, W + m * 2, 0.4, D + m * 2, { ao: false });
    k.box('#3a3e44:hull', 0, -1.6, 0, W + m * 2 + 0.8, 1.2, D + m * 2 + 0.8, { ao: false });
    for (let x = 0; x <= nx; x++) k.bit('#1a1d22:smooth', -W / 2 + x * C, 0, 0, 0.025, 0.006, D);
    for (let z = 0; z <= nz; z++) k.bit('#1a1d22:smooth', 0, 0, -D / 2 + z * C, W, 0.006, 0.025);
    const wh = 2.0, bz = -D / 2 - m;
    k.box(th.wall, 0, 0, bz - 0.15, W + m * 2 + 0.6, wh, 0.3);
    k.box(trim, 0, wh, bz - 0.15, W + m * 2 + 0.7, 0.12, 0.4);
    k.box(trim, 0, 0, bz + 0.03, W + m * 2, 0.2, 0.06);
    for (const s of [-1, 1]) {
      // side walls step down toward the camera
      for (let j = 0; j < 4; j++) { const seg = (D + m * 2) / 4, z = bz + seg * (j + 0.5), hh = wh * (1 - j * 0.22); k.box(th.wall, s * (W / 2 + m + 0.15), 0, z, 0.3, hh, seg); k.box(trim, s * (W / 2 + m + 0.15), hh, z, 0.4, 0.1, seg); }
    }
    k.box(trim, 0, 0, D / 2 + m + 0.1, W + m * 2 + 0.6, 0.2, 0.25);
    for (let x = -W / 2; x <= W / 2 + 0.01; x += C * 2) k.box(trim, x, 0, bz + 0.05, 0.14, wh, 0.12);
    pipes(k, [-W / 2, wh - 0.55, bz + 0.1], [W / 2, wh - 0.55, bz + 0.1], 2);
    if (!dark) { k.box(`glow:${th.light}:2`, 0, wh - 0.2, bz + 0.06, W, 0.07, 0.06); for (let x = -W / 2 + C; x < W / 2 - 0.5; x += C * 2) { if (wreck) screen(k, 'alert', x, 0.85, bz + 0.06, 1.3, 0, { k: 1 }); else if (r() < 0.5) screen(k, r.pick(['status', 'nav', 'cells']), x, 0.85, bz + 0.06, 1.3, 0, { k: 1 }); else k.pic(r.pick(['panelwall', 'vent', 'switches']), x, 0.5, bz + 0.02, 1.3, 0.7); } }
    for (const i of walls) {
      const p = this.at(i), name = r.pick(th.block);
      if (wreck && r() < 0.6) { for (let j = 0; j < 4; j++) k.box(r.pick(['#b8b4ac:plastic', '#8c9298:hull', '#30343a:smooth']), p.x + r.r(-0.2, 0.2), j * 0.2, p.z + r.r(-0.2, 0.2), r.r(0.7, 1.1), 0.25, r.r(0.5, 1), { ry: r() * 3, rx: r.r(-0.3, 0.3) }); }
      else { k.box(trim, p.x, 0, p.z, C * 0.9, 0.12, C * 0.9); k.put(name, p.x, 0.12, p.z, r.r(-0.15, 0.15), TALL[name] || 1); }
    }
    // the rest of the deck beyond the cutaway
    k.box('#1c2026:hull', 0, -2, 0, 80, 0.3, 80, { ao: false });
    for (let i = -4; i <= 4; i++) k.box('#2a2e34:hull', i * 4, -1.7, 0, 0.3, 0.3, 80, { ao: false });
    if (th.air) drift(k, ['clip', 'wrench', 'mug', 'tape', 'hammer'], 6, [-W / 2, W / 2, 1.8, 2.6, -D / 2 - 0.3, -D / 2 + 0.3], 3);
    if (!dark) { k.lamp(-W / 4, 3, 0, th.light, 8, 12, wreck); k.lamp(W / 4, 3, 0, th.light, 8, 12, wreck); }
    const keep = []; for (let x = -W / 2; x <= W / 2; x += 1) for (let z = -D / 2; z <= D / 2; z += 1) keep.push([x, z, 0.6]);
    const over = dark ? (this.blind ? {} : { sunI: 1.3, envI: 0.4, fill: 0.8 }) : wreck ? { sunC: '#ffb0a0', sunI: 1.8, envI: 0.5, sky: '#a07068' } : {};
    return { mood: th.mood, over, r: R, theme: th.dress, clear: 0, dress: { keep }, fog: [R + 6, R + 30], weather: th.weather || 'motes', keyI: dark ? 6 : 10, keyAt: [1, 6, 5], dofK: 3, airK: 0.5 };
  }
  hazard(p, i) {
    const kind = this.th.haz || 'junk', r = rng(i + 3), fx = this.st.fx;
    const m = this.add(marker(0.62, '#ff4030', { kind: 7, a: 0.45, w: 0.05 }), p.x, 0.04, p.z); (this.haz ||= []).push(m);
    if (kind === 'fire') { this.add(build(b => { for (let j = 0; j < 4; j++) b.box(j % 2 ? '#2a2624:panel' : '#5a5650:metal', r.r(-0.3, 0.3), 0.2, r.r(-0.3, 0.3), 0.7, 0.3, 0.45, { r: [r() * 0.6, r() * 3, r() * 0.6] }); }), p.x, 0, p.z); fx.stream(5, () => fx.fire(p.x, p.y + 0.4, p.z, 0.7, 1)); }
    else if (kind === 'junk') this.add(build(b => { for (let j = 0; j < 6; j++) b.box(j % 3 ? '#8a8e94:metal' : '#b8b4ac:satin', r.r(-0.35, 0.35), 0.2, r.r(-0.35, 0.35), 0.6, 0.04, 0.35, { r: [r.r(-1, 1), r() * 3, r.r(-1, 1)] }); b.tube('#a03020:rubber', [[-0.5, 0.05, -0.3], [0, 0.3, 0], [0.5, 0.05, 0.3]], 0.03); }), p.x, 0, p.z);
    else if (kind === 'spark') { this.add(build(b => { b.tube('#c08020:rubber', [[-0.5, 0.05, -0.2], [0, 0.1, 0.2], [0.5, 0.05, -0.1]], 0.04); b.box('!#80c0ff:2', 0, 0.12, 0.1, 0.12, 0.12, 0.12); }), p.x, 0, p.z); if (!this.blind) fx.stream(1.5, () => fx.sparks(p.x, 0.2, p.z, COL.storm, 6, 2, 0.3, 0.02)); }
    else if (kind === 'hot') { this.add(build(b => { b.box('!#e03008:1.1', 0, -0.25, 0, C, 0.1, C); for (let j = 0; j < 4; j++) b.box('#2a1a14:metal', r.r(-0.4, 0.4), -0.19, r.r(-0.4, 0.4), r.r(0.2, 0.5), 0.03, r.r(0.1, 0.3), { r: [0, r() * 3] }); }), p.x, 0, p.z); fx.stream(6, () => fx.add.add(p.x + (Math.random() - 0.5), 0, p.z + (Math.random() - 0.5), 0, 1.5, 0, 1, 0.06, 0.02, 5, 1.5, 0.3, 1, 0)); }
    else if (kind === 'spin') { const g = this.add(marker(0.55, '#ff6040', { kind: 1, a: 0.9 }), p.x, 0.05, p.z); this.haz.push(g); const d = this.add(build(b => b.rock('#6a5c50:stone', 0, 0, 0, 0.22, i % 5, 0.8)), p.x, 0.4, p.z); this.tick(dt => { d.rotation.x += dt * 2; d.rotation.y += dt; }); }
  }
  /** Darkness over everything the walker has not touched. */
  veil() {
    const G = this.G, pad = 3, w = G.w + pad * 2, h = G.h + pad * 2;
    this.fogData = new Uint8Array(w * h * 4).fill(255); this.fogK = new Float32Array(G.cells.length).fill(1); this.fogPad = pad;
    const tex = this.fogTex = new THREE.DataTexture(this.fogData, w, h); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(w * C, h * C); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    geo.rotateX(-Math.PI / 2); if (this.flip) geo.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { tF: { value: tex } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tF; varying vec2 vU; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.01, texture2D(tF, vU).r * 0.97); }' }));
    m.position.y = 0.5; m.renderOrder = 8; m.userData.ownGeo = m.userData.ownMat = true; this.fog = this.add(m);
    this.lamp = { x: this.pos.x, y: 2, z: this.pos.z, c: '#ffc890', i: 8, d: 6, pin: true }; this.st.setLamps([this.lamp]);
  }
  cleanup() { this.fogTex?.dispose(); }

  say(e) { return e.i !== undefined && e.i < 4 ? this.screenDir(e.i) : null; }

  // ---- acting
  go(k) {
    if (k < 0 || this.s.over || this.me < 0) return;
    if (this.walker) { if (this.g.busy > T.queueStepS && !this.g.quick) { this.queued = k; return; } this.send([P.OP.MOVE, k, 0]); }
    else if (this.g.team) this.send([P.OP.CALL, k, 0]);
  }
  swipe(a) { this.route = []; this.go(this.dir(a)); }
  use() {
    const s = this.s, d = this.d;
    if (!this.walker) { const door = this.nextDoor(); if (door >= 0) this.send([P.OP.DOOR, door, 0]); else if (this.g.team) this.send([P.OP.CALL, 4, 0]); return; }
    if (P.usable(s, d)) return this.send([P.OP.USE, 0, 0]);
    if (!this.g.team) { const door = this.nextDoor(); if (door >= 0) return this.send([P.OP.DOOR, door, 0]); }
    if (d.tether && s.slack > 0) return this.send([P.OP.CLIP, 0, 0]);
    if (P.itemAt(s, d, s.at)) return this.send([P.OP.USE, 0, 0]);
  }
  nextDoor() {
    const L = Object.keys(this.doors || {}).map(Number).filter(i => P.isDoor(this.s, this.d, i)); if (!L.length) return -1;
    const on = P.planOf(this.s, this.d)?.path.find(i => L.includes(i));
    return on ?? L[0];
  }
  act(a) {
    if (a in DIRN) { this.route = []; this.go(this.dir(a)); return true; }
    if (a === 'confirm' || a === 'use') { this.use(); return true; }
    return false;
  }
  choose(i) { if (!this.walker || !this.g.team) this.send([P.OP.DOOR, i, 0]); else this.g.note(this.d.shut || `Ask ${this.g.names()[1 - this.me]} to open it.`); }
  tap(x, y, touch) {
    if (super.tap(x, y, touch)) return true;
    const i = this.cellAt(x, y), s = this.s; if (i < 0 || !this.walker) return false;
    if (i === s.at) { this.use(); return true; }
    for (let k = 0; k < 4; k++) if (P.step(this.d, s.at, k) === i) { this.route = []; this.go(k); return true; }
    if (this.blind) { const a = this.st.project(this.at(s.at)); const dx = x - a.x, dy = y - a.y; this.swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'); return true; }
    const r = P.routeTo(s, this.d, i);
    if (!r) { this.sfx('deny', 0.4); return false; }
    this.route = r; this.sfx('select', 0.4); return true;
  }
  hint(a) {
    const [op, k] = a;
    if (op === P.OP.MOVE || op === P.OP.CALL) { if (k < 4) { this.tipDir = k; this.tipDirT = 4; } return this.point2(`[data-d="${k}"]`); }
    return this.point2('#use');
  }
  // a guided walker moves as soon as it is told
  aiAfter([op]) { return op === P.OP.CALL ? 0.3 : op === P.OP.MOVE ? T.stepS + 0.25 : 0.8; }

  // ---- reacting
  event(ev) {
    const fx = this.st.fx;
    for (const e of ev) {
      if (e.e === 'move') {
        const from = this.pos.clone(); this.pos = this.at(e.i); this.g.hold(T.stepS * 0.8);
        this.sfx(this.th.air || this.th.token ? 'float' : 'step', 0.5);
        if (this.me3) { if (e.back) { this.me3.stop(); this.me3.place(this.pos.x, this.me3.pos.y, this.pos.z); } else this.me3.go(this.pos.x, this.me3.pos.y, this.pos.z, C / (T.stepS * 1.1)); }
        if (this.pal) this.palAt = from;
        if (this.links) { const l = this.add(rod('!#ff4020:2', 0.04)); l.userData.set(from.setY(0.45), this.pos.clone().setY(0.45)); this.links.push(l); }
        if (this.route[0] === e.i) this.route.shift(); else this.route = [];
      }
      if (e.e === 'bump') { this.route = []; this.sfx('bump', 0.6); this.bump = { k: e.dir, t: 1 }; }
      if ((e.e === 'good' || e.e === 'bonus') && e.i !== undefined) {
        const p = this.at(e.i, 0.6), it = this.d.items?.[this.G.cells[e.i]];
        ping(this, this.at(e.i, 0.05), '#60e0a0', 1); fx.burst(p.x, p.y, p.z, e.e === 'bonus' ? COL.gold : COL.life, 16, 2.5, 0.12, 0.7);
        if (it) { this.sfx(STAYS.has(it.look) ? 'look' : 'pickup', 0.7); this.items[e.i]?.userData.use(); this.me3?.act(this.me3.r ? 'work' : 'reach', 0.7); if (it.skill || it.cue) this.route = []; }
      }
      if (e.e === 'clip') { this.sfx('clip', 0.8); ping(this, this.at(e.i, 0.05), '#ffc040', 0.8); }
      if (e.e === 'drop') { this.sfx('place', 0.8); ping(this, this.at(e.i, 0.05), '#60b0ff', 1.1); }
      if (e.e === 'door') { this.sfx('door', 0.8); this.route = []; }
      if (e.e === 'info') this.route = [];
      if (e.e === 'sig') { this.sfx('ping', 0.3); if (!this.walker && this.d.dark) this.g.aiT = Math.min(this.g.aiT, 0.15); }
    }
    if (this.d.tether && this.s.slack >= this.d.tether && this.route.length) { this.route = []; }
    this.tipSel = null; this.tipDirT = 0;
  }
  sync() {
    const s = this.s, d = this.d;
    if (!this.at(s.at).equals(this.pos)) { this.pos = this.at(s.at); this.me3?.place(this.pos.x, this.me3.pos.y, this.pos.z); }
    for (const [i, t] of Object.entries(this.items)) {
      const it = d.items[this.G.cells[i]], got = s.took.includes(+i);
      const want = got ? (it.becomes || STAYS.has(it.look) ? 'on' : 'gone') : d.order && !it.opt && d.order[s.took.filter(j => s.items.includes(j)).length] === this.G.cells[i] ? 'dim' : it.opt ? 'dim' : '';
      if (got && it.becomes && !t.userData.became) { t.userData.became = 1; const n = thing(it.becomes, { lamp: false }); n.scale.setScalar(1.0); t.add(n); n.userData.set('on'); }
      if (t.userData.state !== want) t.userData.set(want);
    }
    const ready = s.items.every(i => s.took.includes(i)) && !s.hand.length;
    if (this.goalMark) { this.goalMark.userData.U.uC.value.set(ready ? '#50e0a0' : '#ffc060'); this.goalMark.userData.U.uA.value = ready ? 1.6 : 0.6; }
    if (this.blind) { if (this.goalMark) this.goalMark.visible = !!s.over; for (const m of this.haz || []) m.visible = !!s.over; for (const i in this.items) this.items[i].visible = !!s.over || s.seen.includes(+i); }
    this.steps4.forEach((m, k) => { const j = P.step(d, s.at, k); m.visible = this.walker && !this.blind && !s.over && j >= 0 && this.G.cells[j] !== '~' && !P.isDoor(s, d, j); if (j >= 0) m.position.copy(this.at(j, 0.04)); });
  }
  frame(dt, t) {
    const s = this.s, d = this.d;
    if (this.g.busy <= 0 && !this.g.net?.pending && !s.over) {
      if (this.queued !== undefined) { const k = this.queued; this.queued = undefined; this.send([P.OP.MOVE, k, 0]); }
      else if (this.route.length && !this.g.check) { const k = [0, 1, 2, 3].find(k => P.step(d, s.at, k) === this.route[0]); if (k === undefined) this.route = []; else this.send([P.OP.MOVE, k, 0]); }
    }
    let off = V3();
    if (this.bump?.t > 0) { this.bump.t -= dt * 4; const [dx, dy] = P.DIRS[this.bump.k], a = Math.sin(Math.max(0, this.bump.t) * Math.PI) * 0.25; off = this.flip ? V3(-dy * a, 0, dx * a) : V3(dx * a, 0, dy * a); }
    let here = this.pos;
    if (this.tok) { this.tok.position.x = damp(this.tok.position.x, this.pos.x + off.x, T.easePerS, dt); this.tok.position.z = damp(this.tok.position.z, this.pos.z + off.z, T.easePerS, dt); this.tok.userData.tick?.(t); here = this.tok.position; }
    if (this.me3) { here = this.me3.pos; const inner = this.me3.root.children[0]; if (inner) { inner.position.x = off.x * Math.cos(this.me3.yaw) - off.z * Math.sin(this.me3.yaw); inner.position.z = off.x * Math.sin(this.me3.yaw) + off.z * Math.cos(this.me3.yaw); } }
    if (this.pal) { this.pal.pos.x = damp(this.pal.pos.x, this.palAt.x, 6, dt); this.pal.pos.z = damp(this.pal.pos.z, this.palAt.z, 6, dt); this.pal.face(here.x, here.z); }
    if (this.line) this.line.userData.set(this.pal ? this.pal.pos.clone().setY(0.3) : this.at(s.anchor, 0.1), here.clone().setY(0.8));
    for (const i in this.items) { const o = this.items[i], u = o.userData; u.tick(dt, t); if (u.float !== undefined && !u.gone) { u.inner.position.y = 0.4 + Math.sin(t * 1.3 + u.float) * 0.08; u.inner.rotation.y = t * 0.5 + u.float; } }
    this.goalObj?.userData.tick(dt, t);
    for (const i in this.doors || {}) { const g = this.doors[i]; g.position.y = damp(g.position.y, P.isDoor(s, d, +i) ? 0 : -1.3, 5, dt); g.visible = g.position.y > -1.25; }
    // the guide's arrow
    this.tipDirT = (this.tipDirT || 0) - dt;
    const k = this.tipDirT > 0 ? this.tipDir : s.call >= 0 && s.call < 4 ? s.call : -1;
    this.arrow.visible = k >= 0 && !s.over;
    if (this.arrow.visible) { const [dx, dy] = P.DIRS[k], v = this.flip ? V3(-dy, 0, dx) : V3(dx, 0, dy); this.arrow.position.copy(this.pos).addScaledVector(v, C * (0.85 + Math.sin(t * 6) * 0.08)).setY(0.3); this.arrow.rotation.y = Math.atan2(-v.x, -v.z); }
    if (this.fog) {
      this.lamp.x = here.x; this.lamp.z = here.z;
      const [ax, ay] = P.xy(d, s.at), w = this.G.w + this.fogPad * 2;
      for (let i = 0; i < this.fogK.length; i++) {
        const [x, y] = P.xy(d, i), near = Math.abs(x - ax) + Math.abs(y - ay), goal = s.over ? 0 : near === 0 ? 0 : s.seen.includes(i) ? 0.5 : near === 1 && this.G.cells[i] !== '#' ? 0.75 : 1;
        this.fogK[i] = damp(this.fogK[i], goal, 6, dt); this.fogData[((y + this.fogPad) * w + x + this.fogPad) * 4] = this.fogK[i] * 255;
      }
      if (s.over) for (let i = 0; i < this.fogData.length; i += 4) this.fogData[i] *= 0.9;
      this.fogTex.needsUpdate = true;
    }
  }
  end(won) { if (won && this.me3) this.me3.act(this.me3.r ? 'jazz' : 'thumbs', 1.2); }

  draw() {
    const s = this.s, d = this.d, other = this.g.names()[1 - this.me] || 'your partner';
    if (s.over) { this.ctl(h('div.prompt.solo', 'Arrived.')); return; }
    if (this.me < 0) { this.ctl(h('div.prompt.solo', 'Watching.')); return; }
    const pad = h('div.pad', { 'data-game-controls': '' }, ['up', 'left', 'down', 'right'].map(a => { const k = this.dir(a), j = P.step(d, s.at, k), shut = this.walker && !this.blind && (j < 0); return btn(null, () => { this.route = []; this.go(k); }, { icon: a, aria: (this.walker ? 'Move ' : 'Call ') + a, cls: 'd-' + a + (shut ? ' shut' : '') + (s.call === k ? ' called' : ''), data: { d: k }, snd: 'none' }); }));
    const it = P.itemAt(s, d, s.at), acts = [], info = [];
    let text;
    if (this.walker) {
      if (it && P.usable(s, d)) acts.push(btn(it.name, () => this.use(), { id: 'use', cls: 'primary', icon: 'hand', snd: 'none' }));
      else if (d.tether) acts.push(btn('Clip on', () => this.use(), { id: 'use', cls: s.slack >= d.tether ? 'primary nudge' : '', icon: 'clip', disabled: !s.slack, snd: 'none' }));
      else if (!this.g.team && this.nextDoor() >= 0) acts.push(btn('Open door', () => this.use(), { id: 'use', icon: 'door', snd: 'none' }));
      if (d.tether) info.push(h('span.chip', { cls: s.slack >= d.tether ? 'warn' : '' }, icon('clip'), h('span.pips', Array.from({ length: d.tether }, (_, i) => h('i', { cls: i < d.tether - s.slack ? 'now' : '' }))), `Tether ${d.tether - s.slack}/${d.tether}`));
      if (d.carry) info.push(h('span.chip', icon('box'), `Carrying ${s.hand.length}/${d.carry}`));
      if (d.air) info.push(h('span.chip', icon('time'), `${d.air - s.steps} steps left`));
      const left = s.items.filter(i => !s.took.includes(i));
      if (this.blind) text = s.call >= 0 && s.call < 4 ? `${other} calls: ${this.screenDir(s.call)}.` : s.call === 4 ? `${other} calls: stop.` : `Listen for ${other}.`;
      else if (d.tether && s.slack >= d.tether && !(it && P.usable(s, d))) text = 'End of the tether. Clip on.';
      else if (it && P.usable(s, d)) text = `${it.name} is within reach.`;
      else if (d.carry && (s.hand.length >= d.carry || (!left.length && s.hand.length))) text = 'Carry your load back to the blue ring.';
      else if (left.length) { const nx = d.order ? d.items[d.order[s.took.filter(j => s.items.includes(j)).length]] : left.length === 1 ? d.items[this.G.cells[left[0]]] : null; text = nx ? `Next: ${nx.name}` : `${left.length} places to reach.`; }
      else text = `Head for: ${d.goalName || 'the exit'}`;
    } else {
      const door = this.nextDoor();
      if (door >= 0) acts.push(btn('Open door', () => this.use(), { id: 'use', cls: 'primary', icon: 'door', snd: 'none' }));
      if (d.dark) acts.push(btn('Stop', () => this.send([P.OP.CALL, 4, 0]), { id: door >= 0 ? 'halt' : 'use', icon: 'stop', data: { d: 4 }, snd: 'none' }));
      text = d.dark ? `You can see the way. Call each step for ${other}.` : door >= 0 ? `Open the doors for ${other}.` : `Guide ${other} onward.`;
    }
    this.ctl(h('div.walk', pad, h('div.wside', h('div.prompt', text), info.length ? h('div.chips', info) : null, acts.length ? h('div.row', acts) : null)));
    if (this.tipSel) this.markTip();
  }
}
