// Boards and tables for the lesser games.
import * as THREE from 'three';
import { geo } from '../../core/azad.js';
import { T } from '../../core/tuning.js';
import { HexField, surfaceArray, HL } from './hexfield.js';
import { model } from './models.js';
import { Kit, litMat } from './kit.js';
import { arcWall, hanging, glowPool, cliff } from './scenery.js';
import { COL, hdr } from './fx.js';
import { blob } from './actors.js';
import { dress, loadDecals } from './dress.js';
import { TEAM_COLS } from './board.js';
import { ease, easeBack, damp, TAU } from '../util.js';

const HLC = { [HL.MOVE]: '#40c8ff', [HL.ATTACK]: '#ff5030', [HL.TARGET]: '#c080ff', [HL.SELECT]: '#ffd060', [HL.PATH]: '#ffffff', [HL.ALLY]: '#50e0a0', [HL.GOAL]: '#60ff90' };
const THEME = {
  fourcolours: { a: 'marble:#d8d0c0', b: 'marble:#8a8078', mood: 'hall', over: { sunI: 2.6, envI: 0.9, sunC: '#ffe0c0' }, weather: 'motes', room: 'salon' },
  possession: { a: 'planks:#e8d0b0', b: 'walnut:#c0a090', mood: 'room', over: { sunI: 2.8, envI: 0.9 }, room: 'carriage' },
  deploy: { mood: 'room', over: { sunI: 2.8, envI: 0.9 }, room: 'study' },
  stricken: { mood: 'night', over: { sunI: 2.4, envI: 0.9 }, weather: 'fireflies', room: 'terrace' },
  bluff: { mood: 'room', over: { sunI: 2.6 }, felt: '#1e4a36:cloth', room: 'study' }, stratagem: { mood: 'hall', over: { sunI: 2.6 }, felt: 'velvet:#a08080', room: 'court' },
  elements: { mood: 'club', over: { sunI: 2.2, sunC: '#ffc0e0' }, felt: '#3a1e4a:cloth', room: 'club' }, cups: { mood: 'night', over: { sunI: 2.6, envI: 0.9, sunC: '#ffd8b0' }, felt: '#1e3050:cloth', room: 'terrace' },
};
// The room around each table, drawn large so the board still fills the view.
const ROOMS = {
  salon: { floor: 'oak:#b0a090', wall: 'plaster:#c8b8a0', wains: 'oak:#a08870', rug: 'rug', hang: 'tapestry', glass: 'glow:#5a70a0:0.6' },
  carriage: { floor: 'parquet:#a08878', wall: 'panel', wains: 'walnut', rug: 'rug', glass: 'glow:#a8c8e0:0.9', drape: true },
  study: { floor: 'parquet:#a08878', wall: 'plaster:#a89880', wains: 'panel', rug: 'rug', books: true, glass: 'glow:#c8d8e8:0.8', drape: true },
  court: { floor: 'flag:#a09890', wall: 'castle:#a09890', wains: 'blocks:#807870', rug: 'rug3', hang: 'battle', glass: 'glow:#f0b060:0.9' },
  club: { floor: 'slatefloor:#a080a0', wall: 'jacquard:#a070a0', wains: '#1a1018:gloss', neon: true },
  terrace: { floor: 'flag:#a8a098', open: true },
};
const SCALE = { pyramid: 0.95, deploy: 1.25, deploy_block: 1.2, stone: 1.05, heart: 1.15, globe: 1.5, mine: 0.9, wafer: 1 };
const glow = (c, k = 1.6, o = 0.8) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });

export class TableView {
  constructor(stage, G, s, o = {}) {
    this.st = stage; this.G = G; this.s = s; this.o = o; this.th = THEME[G.id] || THEME.bluff;
    this.root = new THREE.Group(); stage.world.add(this.root);
    this.cols = (o.cols || TEAM_COLS).map(c => new THREE.Color(c));
    this.pieces = new Map(); this.marks = new Map(); this.tiles = []; this.anims = []; this.speed = 1; this.time = 0; this.busy = false; this.cells = []; this.own = []; this.sel = -1; this.layer = -1;
    this.sound = o.sound || (() => {}); this.float = o.float || (() => {});
  }
  keep(x) { this.own.push(x); return x; }

  async init() {
    const G = this.G, k = this.kit = new Kit(), b = G.board?.(this.s);
    await loadDecals(); k.detail = this.st.q.detail; k.q = this.st.q; k.reach = 60; k.unit = 3;
    this.mats = {}; for (const n in HLC) this.mats[n] = this.keep(glow(HLC[n], 1.2, 0.55));
    this.hovMat = this.keep(glow('#ffffff', 1, 0.3));
    if (G.view === 'grid') {
      const n = b.n, P = 1.25, W = n * P; this.P = P; this.n = n; this.radius = W * 0.68;
      const tile = this.keep(new THREE.PlaneGeometry(P * 0.9, P * 0.9).rotateX(-Math.PI / 2));
      for (const c of b.cells) {
        const p = new THREE.Vector3((c.x - (n - 1) / 2) * P, 0, (c.z - (n - 1) / 2) * P); this.cells.push(p);
        k.box((c.x + c.z) % 2 ? this.th.b : this.th.a, p.x, -0.2, p.z, P, 0.2, P, { ao: false });
        const m = new THREE.Mesh(tile, this.mats[1]); m.position.copy(p).setY(0.015); m.visible = false; m.renderOrder = 3; this.root.add(m); this.tiles.push(m);
      }
      k.box('walnut', 0, -0.7, 0, W + 1, 0.5, W + 1, { ao: false });
      for (const d of [-1, 1]) { k.box('walnut:#c0a090', 0, -0.7, d * (W / 2 + 0.25), W + 1, 0.85, 0.5, { ao: false }); k.box('walnut:#c0a090', d * (W / 2 + 0.25), -0.7, 0, 0.5, 0.85, W, { ao: false }); k.box('#c9a04e:gold', 0, 0.15, d * (W / 2 + 0.06), W + 0.2, 0.03, 0.06); k.box('#c9a04e:gold', d * (W / 2 + 0.06), 0.15, 0, 0.06, 0.03, W + 0.2); }
      this.hovMesh = new THREE.Mesh(tile, this.hovMat); this.hovMesh.visible = false; this.root.add(this.hovMesh);
      this.floor(k, W);
    } else if (G.view === 'hex') {
      const g = geo(b.R), layers = ['planks', 'walnut', 'walnut'];
      this.field = new HexField(g, { layers, side: 2, tints: [[0.95, 0.9, 0.85], [2.0, 1.9, 1.8], [1.5, 1.5, 1.5]], base: -0.6, tex: 0.4, gap: 0.03 }, await surfaceArray(layers));
      this.field.build(Array.from({ length: g.n }, (_, c) => ({ h: 0, layer: ((g.q[c] - g.r[c]) % 3 + 3) % 3 === 0 ? 1 : 0 })));
      this.root.add(this.field.group);
      for (let c = 0; c < g.n; c++) this.cells.push(this.field.pos(c));
      this.radius = (b.R + 0.8) * 1.732;
      const hex = r => Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]);
      k.prism('walnut', hex(this.radius + 0.5), -0.8, 0.75); k.prism('#c9a04e:gold', hex(this.radius + 0.56), -0.3, 0.1, { holes: [hex(this.radius + 0.3)] });
      this.floor(k, this.radius * 2);
    } else if (G.view === 'web') {
      const P = 2.1, PY = 2.5; this.radius = 4.6; this.P = P;
      for (const c of b.cells) this.cells.push(new THREE.Vector3((c.x - 1) * P, (c.y - 1) * PY, (c.z - 1) * P));
      for (const [i, j] of b.edges) k.beam('#b8a070:gold', this.cells[i].toArray(), this.cells[j].toArray(), 0.018, { seg: 5 });
      const fr = k.put('webframe', 0, 0, 0, 0, 1); fr.scale.set(0.95, 1.1, 0.95);
      const node = this.keep(new THREE.SphereGeometry(0.13, 12, 8)), halo = this.keep(new THREE.SphereGeometry(0.62, 16, 12));
      const bead = (c, k) => this.keep(litMat(c, k, { body: 0.8, rough: 0.25, metal: 0.7 }));
      this.nodeMats = [bead('#a0a0a0', 0.35), ...this.cols.slice(0, 2).map(c => bead(c, 1.8))];
      const prime = this.keep(new THREE.TorusGeometry(0.3, 0.025, 6, 24).rotateX(Math.PI / 2)), pm = bead('#ffd070', 1.1);
      this.nodes = this.cells.map((p, c) => {
        const m = new THREE.Mesh(node, this.nodeMats[0]); m.position.copy(p); this.root.add(m);
        const t = new THREE.Mesh(halo, this.mats[1]); t.position.copy(p); t.visible = false; this.root.add(t); this.tiles.push(t);
        if (b.prime.includes(c)) { const r = new THREE.Mesh(prime, pm); r.position.copy(p); this.root.add(r); }
        return m;
      });
      for (const n in this.mats) this.mats[n].opacity = 0.35;
      this.hovMesh = new THREE.Mesh(halo, this.hovMat); this.hovMesh.visible = false; this.root.add(this.hovMesh);
      k.cyl('blocks:#807870', 0, -8, 0, 4.5, 3.5, { seg: 8 }); k.cyl('marble:#8a8480', 0, -4.6, 0, 4.8, 0.15, { seg: 8 });
      this.surround(k, -8, 6);
    } else {
      this.radius = 6;
      k.cyl('walnut', 0, -1, 0, 6.4, 1, { seg: 48 }); k.cyl(this.th.felt || 'velvet', 0, 0, 0, 5.8, 0.03, { seg: 48 }); k.torus('#c9a04e:gold', 0, 0.02, 0, 6.1, 0.08, { seg: 64 }); k.torus('#c9a04e:gold', 0, 0.04, 0, 3.2, 0.03, { seg: 64 });
      k.cyl('walnut', 0, -7, 0, 1.5, 6, { r1: 3, seg: 16 }); k.cyl('walnut', 0, -7, 0, 3.4, 0.5, { r1: 2.4, seg: 24 }); k.torus('walnut:#c0a090', 0, -0.1, 0, 6.4, 0.25, { seg: 64 });
      this.surround(k, -7, 6.4);
      this.props = [];
      if (G.id === 'cups') for (let i = 0; i < 3; i++) {
        const cup = new THREE.Group(), body = new THREE.Mesh(this.cupGeo ||= this.keep(new THREE.LatheGeometry([[0.9, 0], [0.95, 0.1], [0.8, 0.3], [0.55, 1.7], [0.4, 1.9], [0.15, 2], [0.25, 2.2], [0, 2.35]].map(([r, y]) => new THREE.Vector2(r, y)), 32)), this.cupMat ||= this.keep(new THREE.MeshStandardMaterial({ color: '#c9a04e', metalness: 1, roughness: 0.3, side: THREE.DoubleSide })));
        body.castShadow = true; cup.add(body); cup.position.set((i - 1) * 2.6, 0.03, 0); this.root.add(cup); this.props.push(cup);
      }
      else if (G.id === 'elements') for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2, m = model('die', { tint: ['#c0c8d0', '#e0d0a0', '#a08060', '#40a0ff', '#ff6020'][i] }); m.position.set(Math.cos(a) * 3.2, 0.8, Math.sin(a) * 3.2); m.scale.setScalar(2); this.root.add(m); this.props.push(m); }
      else {
        for (let i = 0; i < 8; i++) k.put('card', -1.5, 0.04 + i * 0.05, 0, 0.3 + (i % 2) * 0.05, 1, { tint: '#7a1a24' });
        for (let i = 0; i < 5; i++) { const a = i * 1.3; const m = model('card', { tint: TEAM_COLS[i % 3] }); m.position.set(Math.cos(a) * 2 + 1, 0.05 + i * 0.02, Math.sin(a) * 1.5); m.rotation.y = a; this.root.add(m); this.props.push(m); }
        for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * TAU / 3; k.put('token', Math.cos(a) * 4.6, 0.03, Math.sin(a) * 4.6, 0, 1.3, { tint: TEAM_COLS[i] }); }
      }
      k.lamp(0, 6, 0, '#ffd8a0', 30, 20);
    }
    const [fy, fR] = this.around;
    k.beforeBuild = () => {
      k.unit = 5;
      this.place = dress(k, { name: 'table' + this.th.room, theme: { salon: 'home', carriage: 'home', study: 'home', court: 'keep', club: 'den', terrace: 'garden' }[this.th.room], y: fy, r: fR + 14, ring: [fR + 3, fR + 14], clear: fR + 2, open: true, amount: (this.st.q.clutter ?? 1) * 0.6 });
      this.place.age = Math.min(this.place.age, 0.4); this.place.unit = 3; this.place.dust = 0;
    };
    this.root.add(await k.build());
    if (this.dead) { k.dispose(); return this; }
    const open = ROOMS[this.th.room].open;
    await this.st.setMood(this.o.mood || this.th.mood, { ...(this.th.over || {}), dof: 0.5, ...(open ? { open: true, arc: 0.8, ridge: 1.6, sunAt: [215, 8] } : {}) });
    this.st.setExtent(this.radius + 2, { shadow: this.radius + 8, fog0: this.radius + 14, fog1: this.radius + (open ? 120 : 50), depth: -30, dens: 0.03, bounds: this.radius * 0.6, reach: 200, dofK: 3, place: this.place, haze: 0.6, airK: 0.6 });
    this.st.setLamps(k.lamps);
    for (const f of k.fires) this.st.fx.flame(f.x, f.y, f.z, f.s);
    if (this.th.weather) this.st.weather(this.th.weather, 0.6);
    if (b) this.sync(this.s);
    return this;
  }
  floor(k, W) {
    const R = W * 0.95, y = -W * 0.7;
    k.cyl('walnut:#908070', 0, -1.5, 0, R, 0.75, { seg: 64 }); k.torus('walnut:#b09888', 0, -0.95, 0, R, 0.25, { seg: 64 });
    k.cyl('walnut:#706050', 0, y, 0, R * 0.2, -y - 1.4, { r1: R * 0.4, seg: 16 });
    k.lamp(-W * 0.5, 6, -W * 0.4, '#ffc890', 25, 20);
    // a few things left on the table
    const at = (a, d = 0.84) => [Math.cos(a) * R * d, Math.sin(a) * R * d];
    let [x, z] = at(-2.5); k.put('goblets', x, -0.75, z, 0.5, W * 0.55);
    [x, z] = at(-0.7); k.put('books', x, -0.75, z, 0.4, W * 0.6);
    [x, z] = at(-1.6, 0.9); k.put('vase2', x, -0.75, z, 0, W * 0.5);
    this.surround(k, y, R);
  }
  surround(k, y, R) { this.around = [y, R]; k.unlit(() => this.room(k, y, R)); }
  room(k, y, R) {
    const D = ROOMS[this.th.room], PI = Math.PI, W = R + 16, s = 6, a0 = -PI * 1.04, a1 = PI * 0.04; // kept behind the table so nothing stands before the camera
    const on = (a, d, fn) => fn(Math.cos(a) * d, Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)));
    k.disc(D.floor, 0, 0, W + (D.open ? 10 : 30), y, { ao: false, uvs: 2.5 });
    if (D.open) {
      arcWall(k, 'blocks:#a09890', W, 4.5, { a0, a1, y, trim: 'marble:#a09890' });
      for (let i = 0; i < 7; i++) on(a0 + (a1 - a0) * i / 6, W, (x, z, ry) => { k.box('blocks:#a09890', x, y, z, 2.4, 26, 2.4, { ry }); k.box('blocks:#b0a898', x, y + 26, z, 3, 1, 3, { ry }); });
      for (let i = 0; i < 4; i++) on(-PI * 0.85 + i * 0.6, W - 4, (x, z, ry) => { k.put(i % 2 ? 'topiary' : 'bush_flower', x, y, z, ry, 4); });
      for (let i = 0; i < 3; i++) for (let j = 0; j <= 16; j++) { const t = j / 16; k.many('paperlamp', -W + t * 2 * W, y + 20 - Math.sin(t * PI) * 4, -W * 0.3 - i * 6 - t * 6, 0, 3, { tint: ['#ffb060', '#ff7050', '#ffd890'][j % 3], shadow: false }); }
      cliff(k, 'rock:#707888', 0, -90, 260, 120, 0, 4, 20, { rough: 2 });
      on(-2.9, R + 7, (x, z) => { k.put('firepit', x, y, z, 0, 3); k.fire(x, y + 0.8, z, 1.4, false); k.lamp(x, y + 6, z, '#ff9040', 60, 30, true); });
      k.lamp(R + 6, 8, -R, '#ffb070', 40, 30);
      return;
    }
    if (D.rug) k.mat(D.rug + ':#b0a8a0', 0, 0, R * 3.6, R * 2.6, y + 0.05);
    arcWall(k, D.wall, W, 34, { a0, a1, y, ...(D.glass ? { win: true, winY: 12, winH: 14, bays: 6, gap: 0.45, glass: D.glass } : {}) });
    arcWall(k, D.wains, W - 0.2, 8, { a0, a1, y, trim: '#3a2a20:satin' });
    for (let i = 1; i < 6; i++) on(a0 + (a1 - a0) * i / 6, W - 0.6, (x, z, ry) => {
      k.box(D.neon ? '#1a1018:gloss' : 'walnut', x, y, z, 1.6, 34, 1.2, { ry, cast: false });
      if (D.drape) for (const d of [-1, 1]) k.box('jacquard:#b09090', x + Math.cos(ry) * d * 2.6, y + 9, z - Math.sin(ry) * d * 2.6, 2.2, 19, 0.8, { ry, cast: false });
    });
    if (D.neon) for (let i = 0; i < 3; i++) arcWall(k, `glow:${i % 2 ? '#30c0ff' : '#ff3090'}:1.4`, W - 0.4, 0.35, { a0, a1, y: y + 14 + i * 3 });
    if (D.books) for (const a of [-2.7, -2.3, -0.84, -0.44]) on(a, W - 2, (x, z, ry) => k.put('bookcase', x, y, z, ry, s));
    if (D.hang) for (const a of [-2.75, -0.39]) on(a, W - 1.6, (x, z, ry) => hanging(k, D.hang, x, y + 10, z, 14, 10.5, ry));
    for (const a of [-2.3, -0.85]) on(a, R + 9, (x, z, ry) => k.put(D.neon ? 'couch' : 'armchair', x, y, z, ry, D.neon ? 4.5 : s * 0.9, D.neon ? { tint: '#701030' } : {}));
    on(-1.57, W - 5, (x, z, ry) => { if (D.neon) k.put('bar', x, y, z, ry, 4, { tint: '#ff3090' }); else if (D.books) { k.put('hearth', x, y, z, ry, 5); k.fire(x, y + 1.5, z + 1, 1.8, false); k.lamp(x, y + 6, z + 8, '#ff9040', 60, 30, true); } else { k.put('candelabra', x, y, z, ry, 6); } });
    if (D.neon) { k.lamp(-R - 6, 4, -R, '#ff3090', 50, 30); k.lamp(R + 6, 4, -R, '#9040ff', 50, 30); }
    else { on(2.9, R + 10, (x, z) => k.put('floorlamp', x, y, z, 0, s)); glowPool(k, 0, y + 0.1, 0, R * 2.6, R * 2.6, '#000', 0.5, { dark: true }); }
  }
  pos(c, dy = 0) { return this.cells[c].clone().setY(this.cells[c].y + dy); }
  colOf(p) { return p.col ? new THREE.Color(p.col) : this.cols[p.o]; }

  make(p) {
    const m = model(p.model, { tint: this.colOf(p), own: true, rim: 0.8, age: 0.4 }), holder = new THREE.Group(); holder.add(m); this.root.add(holder);
    if (this.G.view !== 'web') { const sh = blob(1.3 * (SCALE[p.model] || 1)); sh.position.y = 0.02; holder.add(sh); }
    holder.position.copy(this.cells[p.c]); if (p.o === 1) holder.rotation.y = Math.PI;
    const v = { id: p.id, c: p.c, m, holder, U: m.userData.U, s: SCALE[p.model] || 1, k: 1, lift: 0, col: p.col, o: p.o, model: p.model, pin: new THREE.Vector3() };
    m.scale.setScalar(v.s); this.pieces.set(p.id, v); return v;
  }
  drop(v) { v.holder.removeFromParent(); v.m.userData.mat?.dispose(); this.pieces.delete(v.id); }
  sync(s = this.s) {
    this.s = s; if (!this.G.board) return;
    const b = this.b = this.G.board(s), seen = new Set();
    for (const p of b.pieces) {
      seen.add(p.id); const v = this.pieces.get(p.id) || this.make(p);
      v.c = p.c; v.label = p.label; v.k = 1; v.holder.position.copy(this.cells[p.c]); v.m.rotation.set(0, 0, 0);
      if (p.col !== v.col) { v.col = p.col; v.U.uTintC.value.set(p.col); }
    }
    for (const v of [...this.pieces.values()]) if (!seen.has(v.id)) this.drop(v);
    if (this.field) this.field.paint(b.own, this.cols);
    if (this.nodes) b.own.forEach((o, c) => { this.nodes[c].material = this.nodeMats[o + 1]; this.nodes[c].scale.setScalar(o >= 0 ? 1.3 : 1); });
    const want = new Set((b.marks || []).map(m => m.c + m.model));
    for (const [key, m] of this.marks) if (!want.has(key)) { m.removeFromParent(); this.marks.delete(key); }
    for (const mk of b.marks || []) {
      let m = this.marks.get(mk.c + mk.model);
      if (!m) { m = model(mk.model); m.position.copy(this.cells[mk.c]); this.root.add(m); this.marks.set(mk.c + mk.model, m); }
      const under = b.pieces.some(p => p.c === mk.c); m.scale.setScalar(under ? 1.3 : SCALE[mk.model]); m.scale.y = under ? 0.2 : 1;
    }
  }

  anim(dur, fn) { return new Promise(res => { if (this.dead) return res(); this.anims.push({ t: 0, dur: Math.max(0.001, dur), fn, res }); }); }
  wait(t) { return this.anim(t, () => {}); }
  col(o, k = 2.5) { const c = this.cols[o] || this.cols[0]; return [c.r * k, c.g * k, c.b * k]; }

  async play(evs, s) {
    this.busy = true; this.s = s; const fx = this.st.fx;
    try {
      if (!this.G.board) {
        for (const e of evs) if (e.e === 'clash' || e.e === 'trick' || e.e === 'reveal') { const w = e.e === 'reveal' ? (e.loser === 0 ? 1 : 0) : e.w; fx.wave(0, 0.05, 0, 5, w >= 0 ? this.col(w) : COL.white, 0.7); if (w >= 0) fx.motes(0, 0, 0, this.col(w, 3), 30, 2.5, 3); }
        if (this.G.id === 'cups' && s.lastC) { const cup = this.props[s.lastC.pick]; await this.anim(0.5, k => { cup.position.y = Math.sin(k * Math.PI) * 1.2; }); }
        this.busy = false; return;
      }
      const b = this.G.board(s), next = new Map(b.pieces.map(p => [p.id, p])), jobs = [];
      const up = c => this.pos(c, this.G.view === 'web' ? 0.9 : 1.6);
      let delay = 0;
      for (const e of evs) {
        if (e.e === 'flip') {
          const from = this.cells[e.from];
          e.cells.forEach((c, i) => {
            const v = this.pieces.get(c), p = next.get(c), d = this.cells[c].clone().sub(from).normalize();
            jobs.push(this.wait(i * T.flipGapS).then(() => { this.sound('flip', 0.8, 1 + i * 0.12); let done = false; return this.anim(0.3, k => {
              const a = Math.sin(k * Math.PI); v.m.rotation.set(d.z * a * 0.9, k * Math.PI / 2, -d.x * a * 0.9); v.holder.position.y = a * 0.4;
              if (!done && k > 0.4) { done = true; v.col = p.col; v.U.uTintC.value.set(p.col); const q = this.cells[c]; fx.burst(q.x, 0.8, q.z, hdr(p.col, 2), 8, 2, 0.12, 0.5); }
            }); }));
          });
          delay = e.cells.length * T.flipGapS + 0.3;
        } else if (e.e === 'clash') { const q = this.cells[e.c]; fx.sparks(q.x, q.y, q.z, COL.gold, 20, 5); fx.glow(q.x, q.y, q.z, COL.white, 1.5, 0.25, 0.6 * fx.flashK, 5); this.sound('hit', 0.7); this.float(up(e.c), `Strike ${e.text}`, 'tie'); this.st.shake(0.2); await this.wait(0.35); }
        else if (e.e === 'boom') { const q = this.cells[e.c]; fx.explode(q.x, q.y, q.z, 1); this.sound('boom', 0.6); this.st.shake(0.35); this.float(up(e.c), e.text, 'lose'); }
        else if (e.e === 'note') { await this.wait(delay); const q = this.cells[e.c]; fx.motes(q.x, q.y, q.z, COL.gold, 20); this.sound('pickup', 0.7); this.float(up(e.c), e.text, 'good'); }
        else if (e.e === 'place' && e.text) this.float(up(e.c), e.text, 'good');
        else if (e.e === 'move') this.sound('step');
        else if (e.e === 'place') this.sound('place');
        else if (e.e === 'take') this.sound('take', 0.6);
      }
      for (const v of [...this.pieces.values()]) {
        const p = next.get(v.id);
        if (!p) { const q = v.holder.position; fx.burst(q.x, q.y + 0.4, q.z, this.col(v.o, 3), 20, 3, 0.16, 0.6); jobs.push(this.anim(0.3, k => { v.k = 1 - k * 0.99; }).then(() => this.drop(v))); }
        else if (p.c !== v.c) { const a = v.holder.position.clone(), z = this.cells[p.c], hop = this.G.view === 'web' ? 0 : 0.5; jobs.push(this.anim(T.lesserMoveS, k => { v.holder.position.lerpVectors(a, z, ease(k)); v.holder.position.y += Math.sin(k * Math.PI) * hop; })); }
      }
      for (const p of b.pieces) if (!this.pieces.has(p.id)) { const v = this.make(p), q = v.holder.position; v.k = 0.01; if (this.G.view !== 'web') fx.wave(q.x, q.y, q.z, 1, this.col(p.o), 0.4); else fx.burst(q.x, q.y, q.z, this.col(p.o), 10, 1.5, 0.12, 0.5); jobs.push(this.anim(0.3, k => { v.k = Math.max(0.01, easeBack(k)); })); }
      await Promise.all(jobs);
    } catch (err) { console.error(err); }
    if (!this.dead) this.sync(s);
    this.busy = false;
  }

  highlight(map) {
    if (this.field) { this.field.clearHL(); for (const [c, k] of map) this.field.setHL(c, k); return; }
    this.tiles.forEach((t, c) => { const k = map.get(c); t.visible = !!k; if (k) t.material = this.mats[k] || this.mats[1]; });
    this.hl = map;
  }
  hover(c) { if (this.field) return this.field.setHover(c); if (this.hovMesh) { this.hovMesh.visible = c >= 0; if (c >= 0) this.hovMesh.position.copy(this.cells[c]).setY(this.cells[c].y + 0.02); } }
  visible(c) { return this.layer < 0 || this.b.cells[c].y === this.layer; }
  pick(x, y, prefer) {
    if (this.G.view === 'web') {
      let best = -1, bd = 46;
      this.cells.forEach((p, c) => { if (!this.visible(c)) return; const q = this.st.project(p); const d = Math.hypot(q.x - x, q.y - y) - (prefer?.(c) ? 14 : 0); if (d < bd) { bd = d; best = c; } });
      return best;
    }
    const ray = this.st.ray(x, y);
    let flat;
    if (this.field) flat = this.field.pick(ray);
    else { const g = this.st.ground(x, y, 0); if (!g) return -1; const i = Math.round(g.x / this.P + (this.n - 1) / 2), j = Math.round(g.z / this.P + (this.n - 1) / 2); flat = i >= 0 && j >= 0 && i < this.n && j < this.n ? j * this.n + i : -1; }
    if (flat >= 0 && prefer?.(flat)) return flat;
    for (const v of this.pieces.values()) if (prefer?.(v.c) && ray.distanceToPoint(this.pos(v.c, 0.5)) < 0.4) return v.c;
    return flat;
  }
  screen(c, dy = 0) { return this.st.project(this.pos(c, dy), {}); }

  update(dt) {
    this.time += dt; const adt = dt * this.speed, list = this.anims; this.anims = [];
    for (const a of list) { a.t += adt; const u = Math.min(1, a.t / a.dur); a.fn(u); if (u >= 1) a.res(); else this.anims.push(a); }
    for (const v of this.pieces.values()) {
      const sel = v.c === this.sel; v.lift = damp(v.lift, sel ? 0.2 : 0, T.selectEasePerS, dt);
      v.m.position.y = v.lift + (v.model === 'globe' ? Math.sin(this.time * 1.5 + v.id) * 0.04 : 0); v.m.scale.setScalar(v.s * v.k);
      const c = this.cols[v.o] || this.cols[0];
      v.U.uFx.value.set(c.r + 0.4, c.g + 0.4, c.b + 0.4, sel ? 0.5 + Math.sin(this.time * 5) * 0.15 : 0);
      if (v.model === 'heart' && v.m.userData.parts[1]) v.m.userData.parts[1].rotation.y = this.time;
      if (v.model === 'globe') { v.m.rotation.y = this.time * 0.5 + v.id; v.U.uDim.value = this.visible(v.c) ? 1 : 0.25; }
      v.pin.copy(v.holder.position); v.pin.y += 0.75;
    }
    if (this.nodes) this.nodes.forEach((n, c) => { n.visible = this.visible(c); });
    if (this.G.id === 'elements') this.props?.forEach((m, i) => { m.rotation.y = this.time * 0.6 + i; m.position.y = 0.9 + Math.sin(this.time + i) * 0.15; });
  }
  dispose() {
    this.dead = true; for (const a of this.anims) a.res(); this.anims = [];
    for (const v of [...this.pieces.values()]) this.drop(v);
    for (const o of this.own) o.dispose();
    this.field?.dispose(); this.kit?.dispose(); this.root.removeFromParent();
  }
}
export { HL };
