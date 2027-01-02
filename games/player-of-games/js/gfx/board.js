// The Azad board in three dimensions: terrain, pieces and the animation of events.
import * as THREE from 'three';
import { K, G, C, PIECES, geo, byId, create } from '../../core/azad.js';
import { T, FEEL } from '../../core/tuning.js';
import { HexField, surfaceArray, HL } from './hexfield.js';
import { model, scatter, loadModels } from './models.js';
import { Kit, loadSurfaces } from './kit.js';
import { COL } from './fx.js';
import { Actor, blob } from './actors.js';
import { dress, loadDecals, meanCol } from './dress.js';
import { damp, ease, easeOut, easeBack, angDiff, rnd, R } from '../util.js';

export const TEAM_COLS = ['#3d8bff', '#ff4a3a', '#f2b632', '#3fcf7a', '#b56cff', '#ff7fc0'];
export const TEAM_MARKS = ['◆', '▲', '●', '■', '✚', '★'];
export const EL_COLS = ['#ff7a2a', '#3aa0ff', '#c89a50', '#d8f0ff', '#60e070'];
const LAYERS = ['grass', 'forest', 'rock', 'sand', 'mosaic', 'marble', 'mud', 'ash', 'blocks', 'desert'];
// per terrain: height, layer, steps
const LOOK = [[0, 0], [0.06, 1], [0.25, 2, 2], [-0.5, 3], [0.1, 4], [0.06, 5], [-0.14, 6], [0, 7]];
const THEMES = [
  { tints: [[0.95, 1.0, 0.8], [0.7, 0.85, 0.65], [1.0, 0.98, 0.95], [0.3, 0.42, 0.42], [1.5, 1.35, 1.2], [0.6, 0.8, 0.95], [0.9, 1.0, 0.7], [1, 1, 1], [0.9, 0.85, 0.8]], pal: ['#c8a050', '#5a8a60', '#b06848'], mosaic: 0.5, groves: ['grove_b', 'grove_a', 'grove_b'], water: '#12485a', mood: 'board', over: { bg: ['#1c2a30', '#06090b'], fog: '#18242a' }, frame: '#2a2420' },
  { tints: [[1.0, 0.95, 0.85], [1.0, 0.85, 0.7], [1.0, 0.92, 0.88], [0.4, 0.45, 0.5], [1.5, 1.25, 1.1], [0.6, 0.8, 0.95], [0.9, 0.95, 0.7], [1, 1, 1], [0.85, 0.75, 0.7], [1.25, 1.1, 0.95]], pal: ['#a85038', '#c8a058', '#50607a'], mosaic: 0.5, groves: ['grove_c', 'grove_a', 'grove_c'], water: '#1a4050', mood: 'board', over: { bg: ['#2c1e1a', '#0a0606'], fog: '#261a16', sunC: '#ffd8b0' }, frame: '#2a1c18', plain: 9 },
  { tints: [[0.75, 0.8, 1.5], [0.75, 0.75, 1.2], [0.85, 0.85, 1.15], [0.35, 0.4, 0.7], [1.4, 1.25, 1.7], [0.6, 0.85, 1.0], [0.8, 0.95, 0.9], [1, 1, 1], [0.75, 0.75, 0.95]], pal: ['#6a58a8', '#3a88a0', '#a86088'], mosaic: 0.6, groves: ['grove_d', 'grove_d', 'grove_a'], water: '#1e3470', mood: 'board', over: { bg: ['#1e1636', '#06050c'], fog: '#1a1430', sunC: '#e0e0ff', glow: '#8060ff', glowK: 0.2 }, frame: '#1c1a2a' },
  { tints: [[1.1, 1.0, 0.85], [0.85, 0.9, 0.7], [1, 1, 1], [0.4, 0.5, 0.5], [1.4, 1.3, 1.3], [0.6, 0.8, 0.95], [0.9, 1.0, 0.7], [1, 1, 1], [0.9, 0.9, 0.9]], pal: ['#b08a50', '#607a50', '#806050'], mosaic: 0.5, groves: ['grove_a', 'grove_b', 'grove_a'], water: '#1d5a6a', mood: 'board', over: {}, frame: '#2a2622' },
];
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export async function loadBoard() { await Promise.all([loadModels('pieces'), loadSurfaces(['walnut', 'blocks']), surfaceArray(LAYERS), loadDecals()]); }

export class BoardView {
  constructor(stage, s, o = {}) {
    this.st = stage; this.o = o; this.s = s; this.g = geo(s.R);
    this.theme = { ...THEMES[s.board], ...(o.theme || {}) };
    this.cols = (o.cols || TEAM_COLS).map(c => new THREE.Color(c));
    this.root = new THREE.Group(); stage.world.add(this.root);
    this.pieces = new Map(); this.anims = []; this.queue = []; this.busy = false; this.speed = 1; this.stop = 0; this.slow = 0;
    this.sel = -1; this.time = 0; this.fires = new Map(); this.traps = new Map(); this.me = o.me ?? 0;
    this.radius = (s.R + 0.6) * 1.732;
    this.onSound = o.sound || (() => {}); this.onFloat = o.float || (() => {});
  }

  async init() {
    const arr = await surfaceArray(LAYERS);
    this.field = new HexField(this.g, { layers: LAYERS, side: 8, tints: this.theme.tints, mosaic: this.theme.mosaic, pal: this.theme.pal, base: -1.0, tex: 0.28, calm: 0.35 }, arr);
    this.root.add(this.field.group);
    this.buildTerrain();
    this.field.water(-0.16, this.theme.water);
    await this.buildFrame();
    this.sync(this.s);
    const th = this.theme;
    await this.st.setMood(this.o.mood || th.mood, { ...th.over, ...(this.o.over || {}) });
    if (this.o.spots) this.st.setExtent(this.radius + 2, { shadow: this.radius + 8, fog0: this.radius + 8, fog1: this.radius + 34, depth: -6, dens: 0.05, bounds: this.radius * 0.8, place: this.place, haze: 0.6, airK: 0.6 });
    else this.st.setExtent(this.radius + 2, { fog0: this.radius + 6, fog1: this.radius + 40, depth: -2.5, dens: 0.12, bounds: this.radius * 0.8, place: this.place, haze: 0.5, airK: 0.5 });
    this.st.setLamps(this.kit.lamps);
    for (const f of this.kit.fires) this.st.fx.flame(f.x, f.y, f.z, f.s);
    this.watchers = [];
    (this.o.spots || []).forEach((w, i) => {
      if (w.lo && i / 10 > this.st.q.crowd + 0.3) return;
      const a = new Actor(w.key, { lo: w.lo, clip: w.lo ? ['idle2', 'fold', 'chat', 'behind', 'clasp'][i % 5] : ['ponder', 'fold', 'behind', 'fold'][i % 4] }); a.place(w.x, w.z, w.ry, w.y); a.root.scale.setScalar(1.5); a.seat = w.i;
      this.root.add(a.root); this.watchers.push(a);
    });
    this.st.weather(this.o.weather || (this.s.board === 2 ? 'spores' : this.s.board === 1 ? 'embers' : 'motes'), this.o.weather ? 1 : 0.6);
    return this;
  }

  async buildFrame() {
    const k = this.kit = new Kit(), R = this.radius;
    k.detail = this.st.q.detail; k.q = this.st.q; k.reach = R + 30;
    const hex = r => Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3) * r, Math.sin(i * Math.PI / 3) * r]);
    const fr = this.theme.frame;
    const inner = (this.s.R) * 1.732 + 0.2;
    k.prism(fr + ':gloss', hex(R + 0.3), -1.7, 1.1);
    k.prism(fr + ':gloss', hex(R + 0.4), -0.7, 0.62, { holes: [hex(inner)] });
    k.prism('walnut:#b0a0a0', hex(R + 1.1), -1.6, 1.62, { holes: [hex(R + 0.2)] });
    k.prism('#c9a04e:gold', hex(R + 1.16), -0.06, 0.12, { holes: [hex(R + 1.0)] });
    k.prism('#c9a04e:gold', hex(R + 1.22), -0.9, 0.12, { holes: [hex(R + 0.9)] });
    k.prism('#c9a04e:gold', hex(R + 0.42), -0.1, 0.2, { holes: [hex(R + 0.28)] });
    // tapering underside
    for (let i = 0; i < 4; i++) k.prism(i % 2 ? '#8a6a3a:metal' : 'blocks:#6a6a70', hex(R - i * R * 0.2), -2.4 - i * 0.8, 0.8, { bev: 0.1 });
    k.prism('glow:#ffcf80:1.6', hex(R + 1.18), -1.35, 0.05, { holes: [hex(R + 1.0)] });
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, x = Math.cos(a) * (R + 0.8), z = Math.sin(a) * (R + 0.8);
      const p = k.put('pylon', x, -0.3, z, -a, 0.9);
      k.tick((dt, t) => { const g = p.userData.parts[1]; g.rotation.y = t * 0.6 + i; g.position.y = 2.1 + Math.sin(t * 1.3 + i) * 0.08; });
      if (i % 2 === 0) k.lamp(x * 0.95, 2.5, z * 0.95, '#ffc880', 14, 12);
    }
    // inlay studs along each edge
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, b = a + Math.PI / 3, n = this.s.R * 2;
      for (let j = 1; j < n; j++) { const t = j / n, r = R + 0.75; k.box('#c9a04e:gold', (Math.cos(a) * (1 - t) + Math.cos(b) * t) * r, 0.05, (Math.sin(a) * (1 - t) + Math.sin(b) * t) * r, 0.14, 0.05, 0.14, { ry: Math.PI / 4 }); }
    }
    this.o.dress?.(k, R);
    const theme = this.o.look;
    if (theme) k.beforeBuild = () => { k.unit = 1.5; this.place = dress(k, { name: 'venue' + theme, theme, y: -1.6, r: R + 12, ring: [R + 5.5, R + 11], clear: R + 5, open: true, amount: (this.st.q.clutter ?? 1) * 0.8, fire: this.o.mood === 'fire',
      items: { tech: ['cases'], court: ['pot', 'petals', 'petals'], garden: ['leaves', 'petals', 'pot'], civic: ['cases'], keep: ['rubble', 'candles', 'pot'] }[theme], itemK: 0.6, keep: this.o.spots.map(p => [p.x, p.z, 0.8]) }); };
    this.root.add(await k.build());
    this.place ||= { y: -1.6, age: 0.35 };
    this.place.ground = meanCol(this.theme.plain ? 'desert' : 'grass').lerp(this.place.ground || new THREE.Color(0.3, 0.3, 0.3), 0.5); this.place.age = Math.min(this.place.age, 0.5);
  }

  buildTerrain() {
    const s = this.s, th = this.theme;
    this.tkey = s.t.join('');
    const cells = s.t.map((t, c) => {
      const [h, layer, steps] = LOOK[t], j = ((c * 7919) % 13) / 13;
      const cell = { h: h + (t === G.PLAIN || t === G.FOREST ? j * 0.06 : 0), layer: t === G.PLAIN && th.plain ? th.plain : layer, steps, stepH: 0.17, mosaic: t === G.WATER || t === G.ASH || t === G.SWAMP ? 0.1 : t === G.CRUX ? 1.8 : t === G.FOREST ? 0.4 : 1 };
      if (t === G.WATER) cell.top = -0.16;
      return cell;
    });
    this.field.build(cells);
    if (this.deco) { this.deco.traverse(o => o.isInstancedMesh && o.dispose()); this.root.remove(this.deco); }
    this.deco = new THREE.Group(); this.root.add(this.deco);
    const lists = {};
    const add = (n, c, s2 = 1) => { const p = this.field.pos(c); (lists[n] ||= []).push({ x: p.x, y: p.y, z: p.z, ry: (c * 2.4) % 6.28, s: s2 }); };
    s.t.forEach((t, c) => {
      const j = (c * 2654435761) >>> 0;
      if (t === G.FOREST) add(th.groves[j % th.groves.length], c);
      else if (t === G.HIGH) { const p = this.field.pos(c); (lists.crags ||= []).push({ x: p.x, y: cells[c].h, z: p.z, ry: j % 6, s: 1.15, sy: 2.0 }); }
      else if (t === G.CRUX) add('crux', c);
      else if (t === G.WELL) add('well', c);
      else if (t === G.SWAMP) add('reeds', c);
      else if (t === G.ASH) add('stumps', c);
      else if (t === G.WATER && j % 3 === 0) add('lilies', c);
      else if (t === G.PLAIN && j % 3 === 0) add('tufts', c);
    });
    for (const n in lists) this.deco.add(scatter(n, lists[n]));
  }

  // ------------------------------------------------------------------ pieces
  makePiece(p) {
    const col = this.cols[p.o];
    const m = model(PIECES[p.k].id, { tint: col, own: true, scale: 2.2, rim: 0.8, age: 0.5 });
    const holder = new THREE.Group(), shade = blob(1.5); shade.position.y = 0.025; holder.add(shade, m); this.root.add(holder);
    const pc = { id: p.id, k: p.k, o: p.o, c: p.c, m: p.m, el: p.el, holder, shade, m3: m, U: m.userData.U, lift: 0, flash: 0, squash: 0, yaw: 0, seed: p.id * 1.7, vis: true, scale: 1, big: p.k === K.PREMISE || p.k === K.HEAVY ? 1.08 : 1.2 };
    this.field.pos(p.c, holder.position);
    pc.yaw = Math.atan2(-holder.position.x, -holder.position.z); holder.rotation.y = pc.yaw;
    if (this.s.board === 2) { // element ring
      const ring = new THREE.Mesh(RING ||= new THREE.RingGeometry(0.6, 0.68, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(EL_COLS[p.el]).multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false }));
      ring.position.y = 0.04; holder.add(ring); pc.ring = ring;
    }
    this.pieces.set(p.id, pc); return pc;
  }
  dropPiece(pc) { this.root.remove(pc.holder); pc.m3.userData.mat?.dispose(); pc.ring?.material.dispose(); this.pieces.delete(pc.id); }

  /** Bring the view in line with state s at once. */
  sync(s = this.s) {
    this.s = s;
    if (s.t.join('') !== this.tkey) this.buildTerrain();
    this.field.paint(s.own, this.cols);
    const seen = new Set();
    for (const p of s.pc) {
      seen.add(p.id);
      let pc = this.pieces.get(p.id);
      if (pc && pc.k !== p.k) { const yaw = pc.yaw; this.dropPiece(pc); pc = this.makePiece(p); pc.yaw = yaw; }
      if (!pc) pc = this.makePiece(p);
      if (pc.o !== p.o) { pc.o = p.o; pc.U.uTintC.value.copy(this.cols[p.o]); }
      pc.c = p.c; pc.m = p.m; pc.done = p.done; pc.el = p.el; pc.anim = false;
      this.field.pos(p.c, pc.holder.position);
    }
    for (const pc of [...this.pieces.values()]) if (!seen.has(pc.id)) this.dropPiece(pc);
    this.burn(s);
    const want = new Set((s.traps || []).filter(t => t.o === this.me || this.o.reveal).map(t => t.c + ':' + t.o));
    for (const [k, m] of this.traps) if (!want.has(k)) { this.root.remove(m); this.traps.delete(k); }
    for (const k of want) if (!this.traps.has(k)) { const [c, o] = k.split(':').map(Number); const m = model('trap', { tint: this.cols[o] }); this.field.pos(c, m.position); this.root.add(m); this.traps.set(k, m); }
  }

  burn(s) {
    for (let c = 0; c < this.g.n; c++) {
      this.field.setBurn(c, s.burn[c] ? 1 : 0);
      if (s.burn[c] && !this.fires.has(c)) { const p = this.field.pos(c); this.fires.set(c, this.st.fx.flame(p.x, p.y, p.z, 0.7)); }
      if (!s.burn[c] && this.fires.has(c)) { this.fires.get(c)(); this.fires.delete(c); }
    }
  }

  // ------------------------------------------------------------------ animation
  anim(dur, fn, done) { return new Promise(res => this.anims.push({ t: 0, dur: Math.max(0.001, dur), fn, done: () => { done?.(); res(); } })); }
  wait(t) { return this.anim(t, () => {}); }

  /** Play a batch of events, then settle on state s. */
  play(evs, s) {
    const job = (this.chain || Promise.resolve()).then(async () => {
      if (this.dead) return;
      this.busy = true; this.s = s;
      // 'move' is emitted after the traps and burns it triggered; show the walk first
      const list = evs.slice();
      for (let i = 0; i < list.length; i++) if (list[i].e === 'move' && !list[i].fly) {
        let j = i; while (j > 0 && ['trap', 'take', 'convert', 'fall', 'out', 'over'].includes(list[j - 1].e)) j--;
        if (j < i) list.splice(j, 0, list.splice(i, 1)[0]);
      }
      for (const e of list) { if (this.dead) return; await this.event(e, s); }
      if (!this.dead) this.sync(s);
    }).catch(err => { console.error(err); if (!this.dead) this.sync(s); });
    this.pending = (this.pending || 0) + 1; this.busy = true;
    this.chain = job.then(() => { if (--this.pending === 0) this.busy = false; });
    return this.chain;
  }

  hitStop(t) { if (FEEL.hitStop) this.stop = Math.max(this.stop, t); }
  col(o, k = 2.5) { const c = this.cols[o] || this.cols[0]; return [c.r * k, c.g * k, c.b * k]; }

  async walk(pc, path, fly) {
    const from = pc.holder.position.clone();
    if (fly) {
      const to = this.field.pos(path[0]); pc.yaw = Math.atan2(to.x - from.x, to.z - from.z);
      this.onSound('air');
      await this.anim(0.7, k => { pc.holder.position.lerpVectors(from, to, ease(k)); pc.holder.position.y += pc.air = Math.sin(k * Math.PI) * 2.2; if (R() < 0.6) this.st.fx.burst(pc.holder.position.x, pc.holder.position.y + 0.4, pc.holder.position.z, COL.air, 1, 0.6, 0.15, 0.5); });
    } else {
      for (const c of path) {
        const a = pc.holder.position.clone(), b = this.field.pos(c);
        pc.yaw = Math.atan2(b.x - a.x, b.z - a.z);
        this.onSound('step', pc.k);
        await this.anim(T.hexStepS * (pc.k === K.HEAVY ? 1.5 : 1), k => { pc.holder.position.lerpVectors(a, b, ease(k)); pc.holder.position.y += pc.air = Math.sin(k * Math.PI) * T.hopHeightM; pc.lean = Math.sin(k * Math.PI) * 0.12; });
        pc.squash = 0.5; pc.c = c;
        if (this.s.t[c] === G.WATER) this.st.fx.wave(b.x, b.y, b.z, 0.9, [0.5, 0.8, 1], 0.5); else this.st.fx.smoke(b.x, b.y, b.z, 2, { size: 0.35, sp: 0.8, a: 0.3, life: 0.6 });
      }
    }
    pc.lean = 0; pc.air = 0; if (path.length) pc.c = path[path.length - 1];
  }

  async event(e, s) {
    const fx = this.st.fx, pc = this.pieces.get(e.id), at = c => this.field.pos(c, new THREE.Vector3());
    switch (e.e) {
      case 'move': if (pc && e.path.length) await this.walk(pc, e.path, e.fly); break;
      case 'fight': {
        const d = this.pieces.get(e.tid); if (!pc || !d) break;
        const a = pc.holder.position.clone(), b = d.holder.position.clone(), dir = b.clone().sub(a).setY(0).normalize();
        pc.yaw = Math.atan2(dir.x, dir.z); d.yaw = pc.yaw + Math.PI;
        this.onSound('attack', pc.k);
        await this.anim(T.lungeS * 0.4, k => { pc.holder.position.copy(a).addScaledVector(dir, -0.25 * ease(k)); pc.lean = -0.15 * k; });
        await this.anim(T.lungeS * 0.3, k => { pc.holder.position.lerpVectors(a, b, 0.55 * k * k); pc.lean = 0.25; });
        const mid = a.clone().lerp(b, 0.8); mid.y += 0.6;
        const won = e.diff > 0, col = won ? this.col(e.o, 3) : COL.white;
        fx.sparks(mid.x, mid.y, mid.z, won ? COL.gold : COL.white, won ? 22 : 12, 6);
        fx.glow(mid.x, mid.y, mid.z, col, 1.3, 0.25, 0.7 * fx.flashK, 5); fx.light(mid.x, mid.y + 0.5, mid.z, col, 18, 0.3);
        fx.wave(b.x, b.y, b.z, 1.4, col, 0.45);
        (won || e.diff === 0 ? d : pc).flash = 1; if (e.diff === 0) pc.flash = 1;
        d.knock = dir.clone(); d.knockT = 1;
        this.hitStop(won ? T.hitStopHeavyS : T.hitStopS); this.st.shake(won ? T.shakeTake : T.shakeHit);
        this.onSound(won ? 'hit' : 'block', pc.k);
        this.onFloat(b, `${PIECES[pc.k].name} ${e.atk} : ${e.def} ${PIECES[d.k].name}`, won ? 'win' : e.diff === 0 ? 'tie' : 'lose', e.o);
        const back = pc.holder.position.clone();
        if (won) { this.advancing = { pc, to: e.c }; await this.anim(0.12, k => { pc.holder.position.lerpVectors(back, a, 0.4 * k); pc.lean = 0.25 * (1 - k); }); }
        else await this.anim(T.lungeS * 0.6, k => { pc.holder.position.lerpVectors(back, a, easeOut(k)); pc.lean = 0.25 * (1 - k); });
        break;
      }
      case 'take': {
        if (!pc) break;
        const p = pc.holder.position.clone(), big = e.k === K.PREMISE;
        const conv = byId(s, e.id);
        if (big && FEEL.slowMo && this.speed < 2) this.slow = T.slowMoS;
        fx.burst(p.x, p.y + 0.6, p.z, this.col(e.o, 3), big ? 60 : 24, big ? 6 : 3.5, 0.22, 0.8, 2);
        fx.debris(p.x, p.y + 0.5, p.z, big ? 24 : 10, 4, [0.3, 0.27, 0.24]);
        fx.smoke(p.x, p.y, p.z, 5, { size: 0.6 });
        if (big) { fx.pillar(p.x, p.y, p.z, this.col(e.o, 3), 10, 1, 1.2); fx.wave(p.x, p.y, p.z, 6, this.col(e.o, 2), 1); this.st.shake(T.shakePremise); this.st.flash.set(0.25, 0.2, 0.15); }
        this.onSound(big ? 'premise' : 'take');
        if (!conv) {
          await this.anim(T.dieS * 0.7, k => { pc.scale = 1 - ease(k) * 0.999; pc.m3.rotation.z = k * 0.8; pc.flash = 1 - k; });
          if (this.pieces.get(pc.id) === pc) this.dropPiece(pc);
        }
        if (this.advancing && this.advancing.pc !== pc && this.advancing.to === e.c) {
          const { pc: w, to } = this.advancing; this.advancing = null;
          const a = w.holder.position.clone(), b = at(to);
          await this.anim(0.2, k => { w.holder.position.lerpVectors(a, b, easeOut(k)); w.holder.position.y += Math.sin(k * Math.PI) * 0.15; });
          w.c = to; w.squash = 0.6;
        }
        break;
      }
      case 'convert': {
        if (!pc) break;
        const a = pc.holder.position.clone(), b = at(e.c); pc.o = e.o; pc.U.uTintC.value.copy(this.cols[e.o]); pc.c = e.c;
        fx.motes(b.x, b.y, b.z, this.col(e.o, 3), 24, 0.6, 2); fx.wave(b.x, b.y, b.z, 1.5, this.col(e.o, 2), 0.6);
        this.onSound('convert'); this.onFloat(b, `${PIECES[pc.k].name} won over`, 'good', e.o);
        await this.anim(0.3, k => { pc.holder.position.lerpVectors(a, b, ease(k)); pc.holder.position.y += Math.sin(k * Math.PI) * 0.5; });
        break;
      }
      case 'fall': if (pc) { const p = pc.holder.position; fx.burst(p.x, p.y + 0.5, p.z, this.col(e.o, 2), 12, 2.5, 0.18); this.anim(0.4, k => { pc.scale = 1 - k * 0.999; }, () => this.pieces.get(pc.id) === pc && this.dropPiece(pc)); } break;
      case 'out': this.onEvent?.(e); await this.wait(0.5); break;
      case 'spawn': case 'grow': {
        const p = byId(s, e.id); if (!p) break;
        if (pc) this.dropPiece(pc);
        const n = this.makePiece({ ...p, c: e.c }); const q = n.holder.position;
        fx.motes(q.x, q.y, q.z, e.e === 'grow' ? COL.life : this.col(p.o, 3), 20, 0.6, 1.8); fx.wave(q.x, q.y, q.z, 1.3, e.e === 'grow' ? COL.life : this.col(p.o, 2), 0.5);
        this.onSound(e.e === 'grow' ? 'grow' : 'spawn');
        if (e.e === 'grow') this.onFloat(q, `Grown into ${PIECES[e.k].name}`, 'good', p.o);
        await this.anim(T.spawnS, k => { n.scale = Math.max(0.01, easeBack(k)); });
        break;
      }
      case 'trap': { const p = at(e.c); fx.burst(p.x, p.y + 0.4, p.z, COL.violet, 30, 4, 0.2); fx.wave(p.x, p.y, p.z, 1.8, COL.violet, 0.6); if (pc) pc.flash = 1; this.st.shake(0.35); this.onSound('trap'); this.onFloat(p.clone().setY(p.y + 1.6), 'Ambush!', 'lose'); await this.wait(0.35); break; }
      case 'uncover': { const p = at(e.c); fx.motes(p.x, p.y, p.z, COL.cyan, 16); this.onSound('reveal'); this.onFloat(p.clone().setY(p.y + 1), 'Ambush uncovered', 'good'); break; }
      case 'card': await this.cardFx(e, s); break;
      case 'turn': case 'betray': case 'over': this.onEvent?.(e); break;
    }
  }

  async cardFx(e, s) {
    const fx = this.st.fx, p = e.c >= 0 && e.card !== C.SURGE && e.card !== C.STRIDE ? this.field.pos(e.c, new THREE.Vector3()) : null;
    this.onEvent?.(e); this.onSound('card');
    const around = () => [e.c, ...this.g.nb[e.c]].map(c => this.field.pos(c, new THREE.Vector3()));
    const mine = [...this.pieces.values()].filter(q => q.o === e.o);
    switch (e.card) {
      case C.SURGE: for (const q of mine) { const v = q.holder.position; fx.motes(v.x, v.y, v.z, COL.red, 10, 0.5, 2.5, 0.8); q.flash = 0.6; } this.onSound('surge'); break;
      case C.STRIDE: for (const q of mine) { const v = q.holder.position; fx.wave(v.x, v.y, v.z, 1, COL.air, 0.5); } this.onSound('air'); break;
      case C.AMBUSH: this.onSound('seal'); break;
      case C.SWAY: fx.pillar(p.x, p.y, p.z, COL.gold, 5, 0.5); break;
      case C.DREAD: fx.pillar(p.x, p.y, p.z, COL.violet, 5, 0.6); fx.smoke(p.x, p.y, p.z, 8, { col: [0.1, 0.05, 0.15], size: 0.8 }); this.onSound('dread'); break;
      case C.FIRE:
        this.onSound('fire'); this.st.shake(0.4); fx.explode(p.x, p.y, p.z, 1.9); fx.wave(p.x, p.y, p.z, 3.2, COL.fire, 0.7);
        around().forEach((q, i) => { for (let k = 0; k < 3; k++) fx.after(i * 0.05 + k * 0.15, () => fx.fire(q.x, q.y, q.z, 1.25, 4)); fx.after(i * 0.05, () => fx.burst(q.x, q.y + 0.3, q.z, COL.ember, 8, 3, 0.12, 0.8, -1)); });
        break;
      case C.WATER:
        this.onSound('water'); fx.wave(p.x, p.y, p.z, 3.2, COL.water, 0.8); fx.wave(p.x, p.y, p.z, 2, COL.water, 0.6);
        around().forEach(q => { fx.burst(q.x, q.y + 0.3, q.z, COL.water, 12, 3, 0.14, 0.8, 8); fx.smoke(q.x, q.y, q.z, 2, { col: [0.7, 0.8, 0.9], size: 0.7, a: 0.35 }); });
        break;
      case C.EARTH: this.onSound('earth'); this.st.shake(0.45); fx.debris(p.x, p.y, p.z, 20, 5); fx.smoke(p.x, p.y, p.z, 10, { size: 0.9, sp: 2 }); break;
      case C.LIFE: this.onSound('grow'); around().forEach(q => fx.motes(q.x, q.y, q.z, COL.life, 8, 0.7, 1.5)); fx.wave(p.x, p.y, p.z, 2.6, COL.life, 0.7); break;
      case C.AIR: fx.burst(p.x, p.y + 0.5, p.z, COL.air, 20, 3, 0.15); break;
    }
    if (s.t.join('') !== this.tkey) { await this.wait(0.2); if (!this.dead) this.buildTerrain(); }
    if (!this.dead && (e.card === C.FIRE || e.card === C.WATER || e.card === C.EARTH)) this.burn(s);
    await this.wait(0.35);
  }

  // ------------------------------------------------------------------ interaction
  highlight(map) { this.field.clearHL(); if (map) for (const [c, k] of map) this.field.setHL(c, k); }
  hover(c) { if (c !== this.field.hov) this.field.setHover(c); }
  select(id) { this.sel = id; }

  /** Cell under a screen point; pieces get a generous pick radius. */
  pick(px, py, prefer) {
    const ray = this.st.ray(px, py);
    let best = -1, bd = 1e9;
    for (const pc of this.pieces.values()) {
      if (prefer && !prefer(pc)) continue;
      const h = pc.k === K.PREMISE ? 1.6 : 1.0;
      for (const f of [0.3, 0.7]) {
        _v.copy(pc.holder.position); _v.y += h * f;
        const d = ray.distanceToPoint(_v);
        if (d < 0.3 + T.pickSlopM * 0.5 && d < bd) { bd = d; best = pc.c; }
      }
    }
    const c = this.field.pick(ray);
    return best >= 0 && (prefer || c < 0 || !this.noSnap?.(c)) ? best : c;
  }
  screen(c, dy = 0) { return this.st.project(this.field.pos(c, _w, dy), {}); }

  update(dt) {
    this.time += dt;
    let k = this.speed * (this.pending > 2 ? 1.8 : 1);
    if (this.slow > 0) { this.slow -= dt; k *= T.slowMoScale; }
    let adt = dt * k;
    if (this.stop > 0) { this.stop -= dt; adt = 0; }
    const list = this.anims; this.anims = [];
    for (const a of list) { a.t += adt; const u = Math.min(1, a.t / a.dur); a.fn(u); if (u >= 1) a.done(); else this.anims.push(a); }
    for (const f of this.kit?.ticks || []) f(dt, this.time);
    this.wt = (this.wt || 0) + 1; this.watchers?.forEach((a, i) => { if ((i + this.wt) % 3 === 0) a.update(dt * 3); });
    const s = this.s;
    for (const pc of this.pieces.values()) {
      const sel = pc.id === this.sel;
      pc.lift = damp(pc.lift, sel ? T.selectLiftM : 0, T.selectEasePerS, dt);
      pc.holder.rotation.y += angDiff(pc.holder.rotation.y, pc.yaw) * (1 - Math.exp(-12 * dt));
      pc.squash = Math.max(0, pc.squash - dt * 5); pc.flash = Math.max(0, pc.flash - dt / (T.hitFlashS * 2));
      const m = pc.m3, sq = Math.sin(pc.squash * Math.PI) * 0.1;
      m.position.set(0, pc.lift + (sel ? Math.sin(this.time * 4) * 0.03 : 0), 0); m.rotation.x = pc.lean || 0;
      const S = pc.scale * pc.big; m.scale.set(S * (1 + sq), S * (1 - sq), S * (1 + sq));
      const up = pc.air || 0; pc.shade.position.y = 0.025 - up; pc.shade.scale.setScalar(1.3 * S * Math.max(0, 1 - pc.lift * 1.5 - up * 0.8)); pc.shade.visible = m.visible && S > 0.05 && up < 1.2;
      if (pc.knockT > 0) { pc.knockT = Math.max(0, pc.knockT - dt * 4); const a = Math.sin(pc.knockT * Math.PI) * 0.2; m.position.z -= a; }
      const part = m.userData.parts[1];
      if (part && FEEL.idle) {
        const t = this.time + pc.seed, base = m.userData.info.parts.find(p => p.id === 1).pivot;
        if (pc.k === K.PREMISE) { part.rotation.y = t * 0.8; part.position.y = base.y + Math.sin(t * 1.5) * 0.05; }
        else if (pc.k === K.RAIDER) { part.position.y = base.y + Math.sin(t * 2.2) * 0.05; part.rotation.z = Math.sin(t * 1.3) * 0.12; }
        else if (pc.k === K.SCOUT) part.rotation.y = Math.sin(t * 0.7) * 1.2;
        else if (pc.k === K.SEED) { const b = 1 + Math.sin(t * 2.5) * 0.05; part.scale.set(b, 2 - b, b); }
      }
      const spent = pc.done && pc.o === s.turn && !s.over && !this.busy;
      pc.U.uDim.value = damp(pc.U.uDim.value, spent ? 0.55 : 1, 10, dt);
      const c = this.cols[pc.o], fl = pc.flash * (0.3 + 0.7 * this.st.opts.flash);
      if (fl > 0.01) pc.U.uFx.value.set(1.5, 1.3, 1.1, fl * 1.5);
      else if (sel) pc.U.uFx.value.set(c.r + 0.3, c.g + 0.3, c.b + 0.3, 0.35 + 0.15 * Math.sin(this.time * 5));
      else pc.U.uFx.value.set(c.r, c.g, c.b, pc.hover ? 0.3 : 0.08);
    }
  }

  dispose() {
    this.dead = true;
    for (const a of this.anims) a.done(); this.anims = [];
    for (const pc of [...this.pieces.values()]) this.dropPiece(pc);
    for (const f of this.fires.values()) f();
    for (const a of this.watchers || []) a.dispose();
    this.deco?.traverse(o => o.isInstancedMesh && o.dispose());
    this.field?.dispose(); this.kit?.dispose(); this.root.removeFromParent();
  }
}
let RING = null;
export { HL };

/** A static board for dressing scenes. o.holo draws it as a projection. */
export function decorBoard(k, x, y, z, r, seed = 1, theme = 0, o = {}) {
  const s = create({ seed, board: theme, R: 6, players: [{}, {}, {}] }), g = geo(6), th = THEMES[theme], S = r / 11.5;
  const grp = new THREE.Group(); grp.position.set(x, y, z); k.root.add(grp);
  let dead = false, field = null, holo = null;
  k.own.push(() => { dead = true; field?.dispose(); holo?.dispose(); grp.traverse(o => o.isInstancedMesh && o.dispose()); });
  k.pending = (k.pending || []).concat(surfaceArray(LAYERS).then(arr => {
    if (dead) return;
    field = new HexField(g, { layers: LAYERS, side: 8, tints: th.tints, mosaic: th.mosaic * 1.2, pal: th.pal, base: -0.3, tex: 0.28 / S, scale: S, calm: 0.4 }, arr);
    field.build(s.t.map((t, c) => { const [h, layer, steps] = LOOK[t]; return { h: (Math.max(h, -0.2) + 0.4) * S + (t === G.PLAIN ? ((c * 7) % 5) * 0.02 * S : 0), layer: t === G.PLAIN && th.plain ? th.plain : layer, steps, stepH: 0.3 * S, mosaic: t === G.WATER ? 0 : 1 }; }));
    field.mesh.castShadow = false; grp.add(field.group);
    if (o.holo) { holo = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb060').multiplyScalar(0.9), wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }); field.mesh.material = holo; k.tick(dt => { grp.rotation.y += dt * 0.15; }); }
    const lists = {}, add = (n, c, tint) => { const p = field.pos(c); (lists[n + '|' + (tint || '')] ||= []).push({ x: p.x, y: p.y, z: p.z, ry: c * 2.4, s: S * 1.2 }); };
    if (!o.holo) s.t.forEach((t, c) => { if (t === G.FOREST) add(th.groves[c % 3], c); else if (t === G.CRUX) add('crux', c); else if (t === G.WELL) add('well', c); });
    const used = new Set();
    for (let i = 0; i < (o.holo ? 10 : 18); i++) { const c = (i * 37 + seed * 11) % g.n; if (s.t[c] !== G.WATER && s.t[c] !== G.FOREST && !used.has(c)) { used.add(c); add(PIECES[1 + (i % 6)].id, c, TEAM_COLS[(Math.atan2(g.y[c], g.x[c]) + 3.2) * 0.47 | 0]); } }
    for (const key in lists) { const [n, tint] = key.split('|'); grp.add(scatter(n, lists[key], tint ? { tint, glow: o.holo ? 3 : 1, shadow: !o.holo } : {})); }
  }));
}
