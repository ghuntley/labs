// Renders the factory. World units are tiles; +y is down the screen.
import { F, R } from './tuning.js';
import { ITEMS, I, B, RECIPES, ERAS, T } from './data.js';
import { N, hash2 } from './map.js';
import { DT } from './sim.js';
import { K, mk, clamp, lerp, ease, backOut, rgba, mix, spr, glow, smokeTex, nebula } from './gfx.js';
import { bakeTerrain, bakeTraces, tint, scatter, MARGIN } from './terrain.js';
import { bakeBelts, drawBelt, drawBeltShadow, drawBridge, lanePos, FRAMES } from './belts.js';
import { itemSprite } from './icons.js';

const TAU = Math.PI * 2;
export const ACCENT = { core: '#ffb02e', miner: '#ffb02e', smelter: '#ff7a2e', fab: '#4fe08a', burner: '#ff9a3a', pylon: '#7fd8ff', lab: '#38d6ff',
  splitter: '#ffb02e', solar: '#8fa8ff', depot: '#b48cff', forge: '#ff5fd2', fusion: '#8fb8ff', gate: '#c9a2ff', yard: '#7dffb0' };
// Height of each building's crown, for labels and icons.
export const TALL = { core: 3, miner: 1.5, smelter: 1.5, fab: 1.1, burner: 1.7, pylon: 1.7, lab: 1.3, splitter: 0.4, solar: 0.6, depot: 1.4, forge: 1.5, fusion: 1.8, gate: 1, yard: 1.6 };
const P = { x: 0, y: 0 };

export class View {
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.c = canvas.getContext('2d', { alpha: false });
    this.q = opts.quality || 'high';
    this.cam = { x: 32, y: 32, z: 1 };
    this.goal = { x: 32, y: 32, z: 1 };
    this.time = 0; this.trauma = 0; this.shake = 1; this.flashAmt = 1; this.motion = 1;
    this.parts = []; this.rings = []; this.flyers = []; this.beams = []; this.texts = []; this.drones = [];
    this.fx = new Map(); // per building animation state
    this.beltPhase = 0;
    this.over = {}; // overlay state set by the controller
    this.sky = nebula(5, 1280, 1280, ['#070814', '#3a1c6e', '#0c4a66', '#c060c0']);
    this.waveT = -1; this.awakenT = -1;
    this.resize();
  }
  resize(w = innerWidth, h = innerHeight) {
    const cap = this.q === 'low' ? 1 : this.q === 'medium' ? 1.5 : 2;
    this.dpr = this.fixedDpr || Math.min(devicePixelRatio || 1, cap) * (this.scale || 1);
    this.w = w; this.h = h;
    this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
    this.vig = null;
  }
  get ppu() { return F.tilePx * this.cam.z; } // css px per tile
  toScreen(x, y) { const k = this.ppu; return [(x - this.cam.x) * k + this.w / 2, (y - this.cam.y) * k + this.h / 2]; }
  toWorld(sx, sy) { const k = this.ppu; return [(sx - this.w / 2) / k + this.cam.x, (sy - this.h / 2) / k + this.cam.y]; }

  setSim(sim) {
    if (!this.terrain || this.map !== sim.map) {
      this.map = sim.map;
      this.terrain = bakeTerrain(sim.map, this.bakePpu || (this.q === 'low' ? 20 : this.q === 'medium' ? 28 : 36));
      this.props = scatter(sim.map);
      this.traces = {}; this.sheets = {};
      this.rocksFar = Array.from({ length: 26 }, (_, i) => { const a = hash2(i, 1) * TAU, d = 36 + hash2(i, 2) * 26; return { x: 32 + Math.cos(a) * d, y: 32 + Math.sin(a) * d, s: 0.3 + hash2(i, 3) * 0.9, k: i % 3, p: hash2(i, 4) * 6 }; });
    }
    this.sim = sim;
    this.parts.length = this.rings.length = this.flyers.length = this.beams.length = this.texts.length = 0;
    this.fx.clear(); this.drones = [];
    this.era = sim.era; this.waveT = -1; this.prevEra = sim.era; this.awakenT = -1; this.holdEra = false;
  }
  // The era on screen. During awakening the old look holds until the climax.
  get shownEra() { return this.holdEra ? this.era : this.sim.era; }
  revealEra() { if (!this.holdEra) return; this.holdEra = false; this.prevEra = this.era; this.era = this.sim.era; this.waveT = 0; }
  traceFor(era) {
    if (!this.traces[era]) { const t = bakeTraces(this.map, era); this.traces[era] = { cv: tint(t.cv, ERAS[era].color), paths: t.paths }; }
    return this.traces[era];
  }
  sheet() {
    const fast = this.sim.has(T.express), key = fast ? 'f' : 'n' + Math.min(this.shownEra, 3);
    return (this.sheets[key] ||= bakeBelts(fast ? '#7fe8ff' : mix(ERAS[Math.min(this.shownEra, 3)].color, '#c8c0b0', 0.35), fast));
  }

  // ------------------------------------------------------------ effects
  state(b) { let s = this.fx.get(b.id); if (!s) { s = { pop: 9, spin: hash2(b.id, 3) * 6, act: b.status === 'on' ? 1 : 0, armT: 9, seenIn: b.lastIn?.t || 0 }; this.fx.set(b.id, s); } return s; }
  addTrauma(a) { if (F.on.shake) this.trauma = Math.min(1, this.trauma + a); }
  burst(x, y, color, n = 10, o = {}) {
    if (!F.on.particles) return;
    const { speed = 3, life = 0.5, size = 0.12, up = 0, drag = 4, z = 0.3, g = 0, kind = 'spark', dir = null, spread = TAU } = o;
    if (this.q === 'low') n = Math.ceil(n / 2);
    for (let i = 0; i < n && this.parts.length < F.maxParticles; i++) {
      const a = dir === null ? Math.random() * TAU : dir + (Math.random() - 0.5) * spread, v = speed * (0.4 + Math.random() * 0.8);
      this.parts.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: up * (0.5 + Math.random()), g, drag, life: life * (0.6 + Math.random() * 0.6), t: 0, size: size * (0.6 + Math.random() * 0.8), color, kind });
    }
  }
  ring(x, y, color, r0 = 0.3, r1 = 2, life = 0.5, w = 0.12) { this.rings.push({ x, y, color, r0, r1, life, t: 0, w }); }
  text(x, y, str, color = '#fff', item = -1) { this.texts.push({ x, y, str, color, item, t: 0 }); if (this.texts.length > 24) this.texts.shift(); }
  beam(x0, y0, x1, y1, color, life = 0.5, w = 0.15) { this.beams.push({ x0, y0, x1, y1, color, life, t: 0, w }); }

  onEvent(e) {
    const s = this.sim;
    switch (e.type) {
      case 'place': {
        const b = e.b, x = b.x + b.s / 2, y = b.y + b.s / 2;
        this.state(b).pop = 0;
        this.burst(x, y + b.s * 0.3, '#b8b0c8', 6 + b.s * 4, { kind: 'dust', speed: 2.5 * b.s * 0.7, life: 0.6, size: 0.35, z: 0.1 });
        this.ring(x, y, ACCENT[b.def.id], b.s * 0.4, b.s * 0.9, 0.35, 0.08);
        break;
      }
      case 'remove': {
        const b = e.b, x = b.x + b.s / 2, y = b.y + b.s / 2;
        this.burst(x, y, '#b8b0c8', 10, { kind: 'dust', speed: 3, life: 0.5, size: 0.4 });
        this.burst(x, y, '#ffe0a0', 8, { speed: 4, up: 4, g: 12, life: 0.5 });
        this.fx.delete(b.id);
        break;
      }
      case 'belt': for (const st of e.steps) if (st.op !== 'keep' && Math.random() < 0.5) this.burst(st.x + 0.5, st.y + 0.5, '#a8a0c0', 1, { kind: 'dust', speed: 1, life: 0.4, size: 0.3, z: 0 }); break;
      case 'unbelt': this.burst(e.x + 0.5, e.y + 0.5, '#a8a0c0', 3, { kind: 'dust', speed: 1.5, life: 0.4, size: 0.3, z: 0 }); break;
      case 'hand': this.burst(e.x + 0.5, e.y + 0.5, ITEMS[e.i].color, 8, { speed: 3, up: 5, g: 14 }); this.text(e.x + 0.5, e.y, `+${R.handMineItems}`, '#fff', e.i); break;
      case 'store':
        if (e.b.k === B.depot && Math.random() < 0.3) this.flyers.push({ kind: 'mote', x0: e.b.x + 1, y0: e.b.y + 0.6, x1: 32, y1: 30.5, t: 0, life: 0.9, color: ITEMS[e.i].color });
        if (e.b.k === B.core) this.corePulse = Math.min(1, (this.corePulse || 0) + 0.15);
        break;
      case 'launchship': {
        const k = ['swarm', 'frigate', 'colossus'][e.i - I.swarm];
        if (this.flyers.length < 60) this.flyers.push({ kind: 'ship', name: 'ship_' + k, x0: e.b.x + 1.5, y0: e.b.y + 1.5, t: 0, life: 2.6, vx: (e.b.x - 32) * 0.25 + (Math.random() - 0.5) * 3, size: [0.9, 1, 0.9][e.i - I.swarm], color: ITEMS[e.i].color });
        this.burst(e.b.x + 1.5, e.b.y + 1.8, '#c8c8e0', 8, { kind: 'dust', speed: 3, life: 0.8, size: 0.5 });
        break;
      }
      case 'tech': this.ring(32, 32, ERAS[this.shownEra].color, 2, 16, 1.2, 0.35); this.ring(32, 32, '#ffffff', 2, 9, 0.7, 0.15); this.burst(32, 32, ERAS[this.shownEra].color, 40, { speed: 9, life: 1, size: 0.2, z: 2 }); this.addTrauma(F.shakeResearch); this.flare = 1; break;
      case 'era': if (this.holdEra) break; this.prevEra = this.era; this.era = e.era; this.waveT = 0; break;
      case 'awaken': this.awakenT = 0; this.holdEra = this.era < 3; break;
      case 'surge': this.ring(32, 32, '#7fe8ff', 2, 30, 1, 0.5); this.flare = 1; break;
      case 'forged': for (const b of e.made) { this.state(b).pop = -Math.random() * 0.4; this.beam(32, 30, b.x + b.s / 2, b.y + b.s / 2, ERAS[this.shownEra].color, 0.5, 0.08); } break;
    }
  }

  // ------------------------------------------------------------ frame
  update(dt, simDt = dt) {
    this.time += dt;
    const s = this.sim;
    this.trauma = Math.max(0, this.trauma - F.traumaDecayPerSec * dt);
    this.flare = Math.max(0, (this.flare || 0) - dt * 1.2);
    this.corePulse = Math.max(0, (this.corePulse || 0) - dt * 2);
    if (s) this.beltPhase = (this.beltPhase + (simDt * s.mods.belt * (s.surging ? 1.5 : 1)) / 0.5) % 1;
    if (this.waveT >= 0) { this.waveT += dt; if (this.waveT > 3) this.waveT = -1; }
    if (this.awakenT >= 0) {
      this.awakenT += dt;
      if (this.awakenT >= F.awakenClimaxSec) this.revealEra();
      if (Math.random() < 0.5) this.burst(32 + (Math.random() - 0.5) * 6, 32 + (Math.random() - 0.5) * 6, Math.random() < 0.5 ? '#c9a2ff' : '#ffffff', 2, { speed: 1, up: 8, life: 1.4, size: 0.18, drag: 0.5 });
      if (this.awakenT > F.awakenSec) this.awakenT = -1;
    }
    for (const p of this.parts) {
      p.t += dt; const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= p.g * dt; p.z += p.vz * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; }
    }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const k of ['rings', 'flyers', 'beams']) { for (const o of this[k]) o.t += dt; if (this[k].length) this[k] = this[k].filter(o => o.t < o.life); }
    for (const t of this.texts) t.t += dt;
    if (this.texts.length) this.texts = this.texts.filter(t => t.t < 1.2);
    if (s) this.updateDrones(dt);
  }
  updateDrones(dt) {
    const s = this.sim, want = [2, 4, 7, 14, 18][this.shownEra] >> (this.q === 'low' ? 1 : 0);
    while (this.drones.length < want) this.drones.push({ x: 32, y: 32, z: 3, tx: 32, ty: 32, vx: 0, vy: 0, wait: Math.random() * 2, ph: Math.random() * 6 });
    this.drones.length = Math.min(this.drones.length, want);
    for (const d of this.drones) {
      d.wait -= dt;
      if (d.wait < 0) {
        const b = s.list[(Math.random() * s.list.length) | 0];
        if (b && Math.random() < 0.8) { d.tx = b.x + Math.random() * b.s; d.ty = b.y + Math.random() * b.s; }
        else { const a = Math.random() * TAU; d.tx = 32 + Math.cos(a) * 8; d.ty = 32 + Math.sin(a) * 8; }
        d.wait = 2 + Math.random() * 4;
      }
      const ax = (d.tx - d.x) * 2.2 - d.vx * 2.4, ay = (d.ty - d.y) * 2.2 - d.vy * 2.4;
      d.vx += ax * dt; d.vy += ay * dt; d.x += d.vx * dt; d.y += d.vy * dt;
    }
  }

  draw(alpha = 0, dt = 0.016) {
    const c = this.c, s = this.sim, { w, h, dpr } = this;
    // camera shake
    const tr = this.trauma * this.trauma * this.shake, amp = tr * F.shakeMaxFrac * w;
    const ox = amp * (Math.sin(this.time * 47) + Math.sin(this.time * 31.7)) * 0.5, oy = amp * (Math.sin(this.time * 53.3) + Math.sin(this.time * 27.1)) * 0.5;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    this.drawSky(c);
    if (!s) return;
    const k = this.ppu * dpr;
    const [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(w, h);
    this.vis = { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 4 };
    c.setTransform(k, 0, 0, k, (w / 2 + ox) * dpr - this.cam.x * k, (h / 2 + oy) * dpr - this.cam.y * k);

    // drifting shards in the void
    for (const r of this.rocksFar) if (this.inView(r.x, r.y, 3)) { c.globalAlpha = 0.55; spr(c, 'rock' + r.k, r.x, r.y + Math.sin(this.time * 0.4 + r.p) * 0.3 * this.motion, r.s); }
    c.globalAlpha = 1;

    // ground
    const era = ERAS[this.shownEra];
    if (this.q !== 'low') {
      c.globalCompositeOperation = 'lighter';
      glow(c, era.color, 32, 36, 52, 0.10 + this.shownEra * 0.03);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    this.blit(c, this.terrain.cv, -MARGIN, -MARGIN, this.terrain.ppu);

    // living star wells
    if (s.awake) for (const f of this.map.fields) if (f.ore === I.star && this.inView(f.x, f.y, 4)) {
      c.globalCompositeOperation = 'lighter'; glow(c, '#ffcf5a', f.x, f.y, 4.5, 0.55 + Math.sin(this.time * 2) * 0.1); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      for (let y = Math.floor(f.y - 3); y < f.y + 3; y++) for (let x = Math.floor(f.x - 3); x < f.x + 3; x++) if (this.map.ore[y * N + x] === I.star && hash2(x, y) < 0.75) spr(c, 'ore_star' + ((hash2(x, y, 2) * 3) | 0), x + 0.5, y + 0.6, 1.1);
    }

    this.drawTraces(c);
    if (this.over.ground) this.over.ground(c, this);
    this.drawBelts(c, alpha);
    this.drawBodies(c, dt);
    this.drawAir(c, dt);
    if (this.over.top) this.over.top(c, this);

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    this.drawPost(c);
    if (this.over.screen) this.over.screen(c, this);
  }
  inView(x, y, m = 0) { const v = this.vis; return x > v.x0 - m && x < v.x1 + m && y > v.y0 - m && y < v.y1 + m; }
  blit(c, cv, x, y, ppu) {
    // only the visible window of a big baked layer
    const v = this.vis;
    const sx = clamp(Math.floor((v.x0 - x) * ppu), 0, cv.width), sy = clamp(Math.floor((v.y0 - y) * ppu), 0, cv.height);
    const ex = clamp(Math.ceil((v.x1 - x) * ppu), 0, cv.width), ey = clamp(Math.ceil((v.y1 - y) * ppu), 0, cv.height);
    if (ex > sx && ey > sy) c.drawImage(cv, sx, sy, ex - sx, ey - sy, x + sx / ppu, y + sy / ppu, (ex - sx) / ppu, (ey - sy) / ppu);
  }
  drawSky(c) {
    const { w, h } = this, S = Math.max(w, h) * 1.5;
    const px = (this.cam.x - 32) * -6, py = (this.cam.y - 32) * -6;
    c.fillStyle = '#070814'; c.fillRect(0, 0, w, h);
    c.drawImage(this.sky, w / 2 - S / 2 + px, h / 2 - S / 2 + py, S, S);
  }

  drawTraces(c) {
    const s = this.sim, a = [0.16, 0.22, 0.24, 0.36, 0.36][this.shownEra] * (0.85 + 0.15 * Math.sin(this.time * 1.7)) + this.flare * 0.4;
    c.globalCompositeOperation = 'lighter';
    const cur = this.traceFor(this.shownEra);
    if (this.waveT >= 0 && this.waveT < 3) {
      const r = ease(this.waveT / 3) * 48;
      c.globalAlpha = 0.3 * (1 - this.waveT / 3); this.blit(c, this.traceFor(this.prevEra).cv, 0, 0, 12);
      c.save(); c.beginPath(); c.arc(32, 32, Math.max(0.1, r), 0, TAU); c.clip(); c.globalAlpha = Math.min(1, a + 0.4); this.blit(c, cur.cv, 0, 0, 12); c.restore();
      c.globalAlpha = 1 - this.waveT / 3; c.strokeStyle = ERAS[this.shownEra].color; c.lineWidth = 0.5; c.beginPath(); c.arc(32, 32, Math.max(0.1, r), 0, TAU); c.stroke();
      c.lineWidth = 2.5; c.globalAlpha *= 0.25; c.stroke();
    } else { c.globalAlpha = Math.min(1, a); this.blit(c, cur.cv, 0, 0, 12); }
    // pulses running outward
    if (this.q !== 'low') {
      const col = ERAS[this.shownEra].color, n = Math.min(cur.paths.length, 10 + this.shownEra * 8);
      for (let i = 0; i < n; i++) {
        const p = cur.paths[(i * 7) % cur.paths.length], segs = p.length - 1; if (segs < 1) continue;
        const u = ((this.time * (s.surging ? 0.9 : 0.35) + hash2(i, 9)) % 1) * segs, j = u | 0, f = u - j;
        const x = lerp(p[j][0], p[j + 1][0], f), y = lerp(p[j][1], p[j + 1][1], f);
        if (this.inView(x, y)) glow(c, col, x, y, 0.9, 0.8);
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  drawBelts(c, alpha) {
    const s = this.sim, sheet = this.sheet(), fr = ((this.beltPhase * FRAMES) | 0) % FRAMES, v = this.vis;
    const vis = this.visBelts = [];
    for (const b of s.beltList) if (b.x > v.x0 - 1 && b.x < v.x1 && b.y > v.y0 - 1 && b.y < v.y1) vis.push(b);
    const adv = alpha * s.mods.belt * DT * (s.surging ? 1.5 : 1);
    const isz = 0.62, lod = this.ppu < 16;
    if (this.q !== 'low') for (const b of vis) if (!b.lanes[0].curve) drawBeltShadow(c, sheet, b.d, b.x, b.y);
    for (const b of vis) {
      drawBelt(c, sheet, b.lanes[0], b.x, b.y, fr);
    }
    const items = (b, l, lift) => {
      const its = l.items;
      for (let i = 0; i < its.length; i++) {
        const it = its[i];
        let p = it.p;
        if (adv) { const lim = i ? its[i - 1].p - R.beltGapTiles : l.next || l.sink ? 1 : 0.75; p = Math.min(p + adv, Math.max(p, lim)); }
        lanePos(l, Math.min(p, 1), P);
        let x = b.x + P.x, y = b.y + P.y - lift;
        if (lod) { c.fillStyle = ITEMS[it.i].color; c.fillRect(x - 0.22, y - 0.22, 0.44, 0.44); }
        else c.drawImage(itemSprite(it.i), x - isz / 2, y - isz / 2 - 0.06, isz, isz);
      }
    };
    for (const b of vis) items(b, b.lanes[0], 0);
    for (const b of vis) if (b.d2 >= 0) { drawBridge(c, sheet, b.d2, b.x, b.y); items(b, b.lanes[1], 0.14); }
  }

  // ------------------------------------------------------------ buildings
  drawBodies(c, dt) {
    const s = this.sim, list = [];
    for (const b of s.list) if (this.inView(b.x + b.s / 2, b.y + b.s / 2, b.s)) list.push(b);
    for (const p of this.props) {
      if (!this.inView(p.x, p.y, 2)) continue;
      if (!p.rock && (s.occ[p.cell] || s.belts[p.cell])) continue;
      list.push(p);
    }
    const key = o => (o.def ? o.y + o.s - (o.s === 1 ? 0.3 : 0.5) : o.y);
    list.sort((a, b) => key(a) - key(b));
    this.visB = [];
    // output chevrons under everything tall
    for (const o of list) {
      if (!o.def) { spr(c, o.name, o.x, o.y, o.s); continue; }
      this.visB.push(o);
      this.drawBody(c, o, dt);
    }
  }

  drawBody(c, b, dt) {
    const s = this.sim, id = b.def.id, st = this.state(b);
    const x = b.x + b.s / 2, y = b.y + b.s / 2;
    const on = b.status === 'on' ? 1 : 0;
    st.act += (on - st.act) * (1 - Math.exp(-6 * dt));
    const rate = (s.surging ? 2.2 : 1) * (b.powered ? Math.max(0.3, s.sat) : 0);
    st.spin += dt * st.act * rate * (this.frozen ? 0 : 1);
    st.pop += dt;
    let sx = 1, sy = 1;
    if (st.pop < 0) return;
    if (st.pop < 0.6 && F.on.springs) {
      const w = TAU * F.placeSpringHz, t = st.pop, e = Math.exp(-t * w * F.placeSpringDamp) * Math.cos(t * w);
      const grow = backOut(t / 0.22);
      sx = (0.5 + 0.5 * grow) * (1 + e * F.placePop * 0.5); sy = (0.5 + 0.5 * grow) * (1 - e * F.placePop * 0.6);
    }
    const name = id === 'core' ? 'core' + Math.min(3, this.shownEra) : id;
    if (sx !== 1) { c.save(); c.translate(x, y + b.s / 2); c.scale(sx, sy); c.translate(-x, -(y + b.s / 2)); }
    // front-loaded motion for working machines
    let jx = 0;
    if (id === 'miner' && st.act > 0.5 && this.motion) jx = Math.sin(this.time * 60 + b.id) * 0.012;
    spr(c, name, x + jx, y);
    if (this.ppu > 13 || id === 'core') this.animate(c, b, st, x, y, dt);
    if (!b.powered && id !== 'core') { c.globalAlpha = 0.35; c.fillStyle = '#05050c'; c.beginPath(); c.ellipse(x, y - 0.2, b.s * 0.5, b.s * 0.45, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
    if (sx !== 1) c.restore();
    // arms reaching to belts
    if (b.lastIn && b.lastIn.t !== st.seenIn) { st.seenIn = b.lastIn.t; if (st.armT > 0.25) { st.armT = 0; st.arm = b.lastIn; } }
    st.armT += dt;
    if (st.arm && st.armT < 0.3 && this.ppu > 18) this.drawArm(c, b, st.arm, st.armT / 0.3);
  }
  drawArm(c, b, a, t) {
    // a tractor flicker pulling the item off the belt
    const tx = a.x + 0.5, ty = a.y + 0.5, ex = clamp(tx, b.x + 0.3, b.x + b.s - 0.3), ey = clamp(ty, b.y + 0.3, b.y + b.s - 0.3) - 0.3;
    const k = ease(t), px = lerp(tx, ex, k), py = lerp(ty, ey, k) - Math.sin(t * Math.PI) * 0.35;
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = rgba(ITEMS[a.i].color, 0.5 * (1 - t)); c.lineWidth = 0.08;
    c.beginPath(); c.moveTo(ex, ey); c.lineTo(px, py); c.stroke(); c.globalCompositeOperation = 'source-over';
    const z = 0.5 * (1 - t * 0.5); c.globalAlpha = 1 - t * t;
    c.drawImage(itemSprite(a.i), px - z / 2, py - z / 2, z, z); c.globalAlpha = 1;
  }

  animate(c, b, st, x, y, dt) {
    const s = this.sim, id = b.def.id, A = st.act, sp = st.spin, up = z => y - z * K;
    // Blender +y is screen -y.
    switch (id) {
      case 'miner': {
        const col = ITEMS[b.ore]?.color || '#fff';
        // spinning auger
        c.fillStyle = '#1a1b28'; c.beginPath(); c.arc(x, up(0.3), 0.42, 0, TAU); c.fill();
        for (let i = 0; i < 3; i++) {
          const a = sp * 7 + (i * TAU) / 3;
          c.fillStyle = i ? '#aab2c8' : '#e8a040';
          c.beginPath(); c.moveTo(x, up(0.3)); c.arc(x, up(0.3), 0.4, a, a + 1.1); c.closePath(); c.fill();
        }
        c.fillStyle = '#596078'; c.fillRect(x - 0.09, up(1.3), 0.18, 1.0 * K);
        c.fillStyle = '#c8cede'; c.fillRect(x - 0.09, up(1.3), 0.06, 1.0 * K);
        for (let i = 0; i < 4; i++) { const q = ((sp * 3 + i / 4) % 1); c.fillStyle = '#2a2c3c'; c.fillRect(x - 0.1, up(0.35 + (1 - q) * 0.9), 0.2, 0.035); }
        spr(c, 'miner_top', x, y);
        c.fillStyle = '#3a3e54'; c.beginPath(); c.arc(x, up(1.36), 0.3, 0, TAU); c.fill();
        c.strokeStyle = '#e0a040'; c.lineWidth = 0.09; c.beginPath();
        for (let i = 0; i < 3; i++) { const a = -sp * 5 + (i * TAU) / 3; c.moveTo(x, up(1.38)); c.lineTo(x + Math.cos(a) * 0.27, up(1.38) + Math.sin(a) * 0.27); } c.stroke();
        c.fillStyle = col; c.beginPath(); c.arc(x, up(1.4), 0.1, 0, TAU); c.fill();
        if (A > 0.5 && Math.random() < dt * 5 * this.detail) this.burst(x + (Math.random() - 0.5), y + 0.3, col, 1, { speed: 1.5, up: 3, g: 10, life: 0.5, size: 0.09 });
        break;
      }
      case 'smelter': {
        const fl = 0.75 + Math.sin(this.time * 13 + b.id) * 0.1 + Math.sin(this.time * 7.3 + b.id * 2) * 0.1;
        c.fillStyle = `rgba(20,14,20,${0.75 * (1 - A)})`; c.beginPath(); c.arc(x, up(0.95) - 0.05, 0.36, 0, TAU); c.fill();
        if (A > 0.3 && Math.random() < dt * 3 * this.detail) this.parts.push({ x: x + (Math.random() < 0.5 ? -0.66 : 0.66), y: y - 0.62, z: 1.5, vx: 0.5, vy: -0.1, vz: 1.1, g: 0, drag: 0.3, life: 1.8, t: 0, size: 0.4, kind: 'smoke' });
        st.fl = fl;
        break;
      }
      case 'burner':
        if (A > 0.3 && Math.random() < dt * (2 + s.burnLoad * 5) * this.detail) this.parts.push({ x: x + 0.6, y: y - 0.55, z: 1.75, vx: 0.6, vy: -0.1, vz: 1.3, g: 0, drag: 0.3, life: 2.2, t: 0, size: 0.5, kind: 'smoke' });
        break;
      case 'fab': {
        const cy = up(0.56), q = RECIPES[b.r];
        if (q) { c.globalAlpha = 0.35 + 0.65 * (b.busy ? b.t : A * 0.5); const z = 0.5 + (b.busy ? b.t * 0.15 : 0); c.drawImage(itemSprite(q.out), x - z / 2, cy - z / 2, z, z); c.globalAlpha = 1; }
        // two robot arms working the well
        for (let i = 0; i < 2; i++) {
          const sgn = i ? 1 : -1;
          const base = i ? [x + 0.56, up(0.86) + 0.56] : [x - 0.56, up(1.0) - 0.56];
          const a = sp * 3 + i * 2, reach = 0.25 + 0.2 * Math.sin(a * 1.3) * A;
          const hx = lerp(base[0], x, 0.55 + reach) + Math.cos(a) * 0.12 * A, hy = lerp(base[1], cy - 0.1, 0.55 + reach) + Math.sin(a * 1.7) * 0.1 * A;
          const mx = (base[0] + hx) / 2 + sgn * 0.12, my = (base[1] + hy) / 2 - 0.28;
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.strokeStyle = '#14151f'; c.lineWidth = 0.15; c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(mx, my); c.lineTo(hx, hy); c.stroke();
          c.strokeStyle = '#e6e0d2'; c.lineWidth = 0.09; c.stroke();
          c.fillStyle = '#3fbf7f'; c.beginPath(); c.arc(mx, my, 0.07, 0, TAU); c.fill();
          c.fillStyle = A > 0.5 ? '#d0ffe0' : '#556'; c.beginPath(); c.arc(hx, hy, 0.05, 0, TAU); c.fill();
          if (A > 0.5 && Math.random() < dt * 4 * this.detail) this.burst(hx, hy + 0.3, '#a0ffc8', 2, { speed: 2, life: 0.25, size: 0.07, z: 0.5 });
        }
        break;
      }
      case 'lab': {
        if (A > 0.05) {
          for (let i = 0; i < 6; i++) {
            const col = i < 3 ? -1 : 1, j = i % 3, hgt = 0.3 + 0.62 + j * 0.16 + 0.05;
            const on = Math.sin(sp * 6 + i * 1.9 + b.id) > 0.2;
            if (on) { c.fillStyle = rgba('#bff4ff', 0.8 * A); c.fillRect(x + col * 0.52 - 0.13, up(hgt) - (-0.52 + j * 0.52) - 0.03, 0.26, 0.06); }
          }
          // holo above the aisle
          const hy = up(1.9) + Math.sin(this.time * 2 + b.id) * 0.06;
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = A * 0.9; c.strokeStyle = '#7fe0ff'; c.lineWidth = 0.05;
          c.beginPath(); for (let i = 0; i <= 6; i++) { const a = sp * 1.5 + (i * TAU) / 6; c.lineTo(x + Math.cos(a) * 0.32, hy + Math.sin(a) * 0.32); } c.stroke();
          c.beginPath(); c.ellipse(x, hy, 0.5, 0.14, 0, 0, TAU); c.stroke();
          c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        }
        break;
      }
      case 'splitter': {
        const act = s.tick - b.flow < 10 && b.flow ? 1 : 0; st.rot = (st.rot || 0) + dt * act * 6;
        c.strokeStyle = '#ffcf70'; c.lineWidth = 0.08; c.beginPath();
        for (let i = 0; i < 3; i++) { const a = st.rot + (i * TAU) / 3; c.moveTo(x, up(0.3)); c.lineTo(x + Math.cos(a) * 0.2, up(0.3) + Math.sin(a) * 0.2); } c.stroke();
        break;
      }
      case 'solar': {
        const g = ((this.time * 0.15 + b.x * 0.03 + b.y * 0.02) % 1.6) - 0.3;
        if (g > 0 && g < 1 && b.powered) { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(160,190,255,.13)'; const gx = x - 0.9 + g * 1.8; c.beginPath(); c.moveTo(gx - 0.2, y + 0.6); c.lineTo(gx + 0.1, y - 1.1); c.lineTo(gx + 0.35, y - 1.1); c.lineTo(gx + 0.05, y + 0.6); c.fill(); c.globalCompositeOperation = 'source-over'; }
        break;
      }
      case 'depot': {
        const act = b.flow && s.tick - b.flow < 40 ? 1 : 0.25; st.lvl = lerp(st.lvl || 0, b.powered ? act : 0, 1 - Math.exp(-4 * dt));
        c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#c9a8ff'; c.lineWidth = 0.06;
        for (let i = 0; i < 3; i++) { const q = (this.time * 0.8 + i / 3) % 1; c.globalAlpha = st.lvl * (1 - q); c.beginPath(); c.ellipse(x, up(0.45 + q * 1.6), 0.42 * (1 - q * 0.6), 0.42 * (1 - q * 0.6) * 0.8, 0, 0, TAU); c.stroke(); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        break;
      }
      case 'forge': {
        const cy = up(1.25) + Math.sin(this.time * 1.8 + b.id) * 0.06, q = RECIPES[b.r];
        c.globalCompositeOperation = 'lighter';
        const n = 7, pts = [];
        for (let i = 0; i < n; i++) { const a = sp * 0.9 + i * 2.4, r = 0.55 + 0.1 * Math.sin(i * 3 + sp); pts.push([x + Math.cos(a) * r, cy + Math.sin(a * 1.0) * r * 0.6 + Math.sin(i * 5 + sp * 2) * 0.25]); }
        c.globalAlpha = 0.25 + A * 0.6; c.strokeStyle = '#ff7fe0'; c.lineWidth = 0.04; c.beginPath();
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j += 2) { c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[j][0], pts[j][1]); } c.stroke();
        c.fillStyle = '#ffd0f4'; for (const [px, py] of pts) { c.beginPath(); c.arc(px, py, 0.07, 0, TAU); c.fill(); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        if (q) { const z = 0.55; c.globalAlpha = 0.5 + A * 0.5; c.drawImage(itemSprite(q.out), x - z / 2, cy - z / 2, z, z); c.globalAlpha = 1; }
        break;
      }
      case 'fusion': {
        if (!b.powered) break;
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) { const a = this.time * 3 + (i * TAU) / 3; c.strokeStyle = 'rgba(200,225,255,.9)'; c.lineWidth = 0.1; c.lineCap = 'round'; c.beginPath(); c.arc(x, up(1.0), 0.86, a, a + 0.9); c.stroke(); }
        c.globalCompositeOperation = 'source-over';
        break;
      }
      case 'gate': {
        const cy = up(0.75);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3 + A * 0.6; c.fillStyle = '#b48cff';
        c.beginPath(); c.ellipse(x, cy, 0.24, 0.36 + Math.sin(this.time * 5) * 0.02, 0, 0, TAU); c.fill();
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        if (b.r >= 0) c.drawImage(itemSprite(b.r), x - 0.25, cy - 0.25, 0.5, 0.5);
        break;
      }
      case 'yard': {
        const q = RECIPES[b.r];
        if (q) {
          const prog = b.busy ? b.t : 0, nm = 'ship_' + q.id, sz = [1.3, 1.05, 0.72][q.out - I.swarm];
          c.save(); c.translate(x, up(0.5)); c.rotate(-Math.PI / 2);
          c.globalAlpha = 0.18; spr(c, nm, 0, 0, sz);
          if (b.busy) { c.beginPath(); c.rect(-1.4, -1.4, 2.8 * prog, 2.8); c.clip(); c.globalAlpha = 1; spr(c, nm, 0, 0, sz); }
          c.restore(); c.globalAlpha = 1;
          // gantry sweeping the hull
          const gy = b.busy ? up(0.9) + 1.1 - ((Math.sin(sp * 1.5) + 1) / 2) * 2.2 : up(0.9) - 1.0;
          c.fillStyle = 'rgba(0,0,10,.35)'; c.fillRect(x - 1.1, gy + 0.4, 2.3, 0.16);
          c.fillStyle = '#20222f'; c.fillRect(x - 1.2, gy - 0.11, 2.4, 0.22);
          c.fillStyle = '#e0a040'; c.fillRect(x - 1.18, gy - 0.08, 2.36, 0.13);
          const hx = x + Math.sin(sp * 4) * 0.6;
          c.fillStyle = '#e6e0d2'; c.fillRect(hx - 0.16, gy - 0.16, 0.32, 0.3);
          if (b.busy && A > 0.5) { c.globalCompositeOperation = 'lighter'; glow(c, '#a0ffd0', hx, gy + 0.3, 0.7, 0.6 + Math.random() * 0.4); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
            if (Math.random() < dt * 14 * this.detail) this.burst(hx, gy + 0.6, '#c0ffd8', 2, { speed: 3, life: 0.3, size: 0.08, z: 0.5 }); }
        }
        break;
      }
      case 'core': this.drawHeart(c, x, y); break;
    }
  }
  get detail() { return this.q === 'low' ? 0.2 : this.q === 'medium' ? 0.6 : 1; }

  heartY() { const e = Math.min(3, this.shownEra); return 32 - (2.9 + e * 0.4) * K - 0.2; }
  drawHeart(c, x, y) {
    const s = this.sim, e = Math.min(3, this.shownEra), col = ERAS[this.shownEra].color, t = this.time;
    let boost = this.flare + this.corePulse * 0.3 + (s.surging ? 0.6 : 0);
    if (this.awakenT >= 0) boost += this.awakenT < 3 ? this.awakenT / 3 : 1.2 * Math.max(0, 1 - (this.awakenT - 3) / 4);
    const hy = this.heartY() + Math.sin(t * 1.4) * 0.08 * this.motion, r = 0.42 + e * 0.14 + boost * 0.06;
    // tether
    c.globalCompositeOperation = 'lighter';
    const g = c.createLinearGradient(0, hy, 0, y - 0.6);
    g.addColorStop(0, rgba(col, 0.7)); g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g; c.fillRect(x - r * 0.5, hy, r, y - 0.6 - hy);
    glow(c, col, x, hy, r * 4 + boost * 2, 0.45 + 0.15 * Math.sin(t * 2.2));
    // gyroscope rings
    const rings = 1 + e;
    const ringPath = (i, front) => {
      const rr = r * (1.55 + i * 0.42), tilt = 0.32 + 0.12 * i, rot = t * (0.5 + i * 0.23) * (i % 2 ? -1 : 1) * (0.3 + 0.7 * this.motion) + i;
      c.lineWidth = 0.13 - i * 0.015; c.strokeStyle = front ? (i % 2 ? '#f0c878' : '#f4efe6') : 'rgba(120,120,150,.8)';
      c.beginPath(); c.ellipse(x, hy, rr, rr * tilt, rot, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke();
    };
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < rings; i++) ringPath(i, false);
    // the mind itself
    const hg = c.createRadialGradient(x - r * 0.3, hy - r * 0.35, r * 0.05, x, hy, r);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.45, mix(col, '#ffffff', 0.35)); hg.addColorStop(1, mix(col, '#201040', 0.45));
    c.fillStyle = hg; c.beginPath();
    if (e === 0) { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + Math.PI / 6; c.lineTo(x + Math.cos(a) * r, hy + Math.sin(a) * r * 1.15); } c.closePath(); }
    else c.arc(x, hy, r, 0, TAU);
    c.fill();
    // inner lattice / iris that watches the cursor
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.035;
    if (e >= 1) { c.beginPath(); for (let i = 0; i < 3; i++) { const a = t * 0.7 + i * 1.05; c.moveTo(x + r, hy); c.ellipse(x, hy, r * Math.abs(Math.cos(a)) + 0.01, r, 0, 0, TAU); } c.stroke(); }
    let lx = Math.sin(t * 0.5) * 0.3, ly = Math.cos(t * 0.37) * 0.2;
    if (this.look) { const dx = this.look[0] - x, dy = this.look[1] - hy, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / 6); lx = (dx / d) * m; ly = (dy / d) * m; }
    this.lx = lerp(this.lx || 0, lx, 0.1); this.ly = lerp(this.ly || 0, ly, 0.1);
    if (e >= 2) {
      const ix = x + this.lx * r * 0.4, iy = hy + this.ly * r * 0.4, blink = (t % 5) < 0.12 ? 0.15 : 1;
      c.fillStyle = 'rgba(30,10,50,.85)'; c.beginPath(); c.ellipse(ix, iy, r * 0.42, r * 0.42 * blink, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ix, iy, r * 0.16, r * (e === 3 ? 0.3 : 0.16) * blink, 0, 0, TAU); c.fill();
    }
    for (let i = 0; i < rings; i++) ringPath(i, true);
    // orbiting shards
    if (e >= 1) for (let i = 0; i < e * 4; i++) {
      const a = t * 0.6 + (i * TAU) / (e * 4), rr = r * (2.3 + e * 0.35), px = x + Math.cos(a) * rr, py = hy + Math.sin(a) * rr * 0.4 + Math.sin(t + i) * 0.15;
      c.fillStyle = i % 2 ? '#fff' : col; c.beginPath(); c.moveTo(px, py - 0.16); c.lineTo(px + 0.08, py); c.lineTo(px, py + 0.16); c.lineTo(px - 0.08, py); c.fill();
    }
  }

  // ------------------------------------------------------------ light, air, effects
  drawAir(c, dt) {
    const s = this.sim, t = this.time, col = ERAS[this.shownEra].color;
    // smoke & dust below the light pass
    for (const p of this.parts) {
      if (p.kind === 'spark') continue;
      const u = p.t / p.life, z = p.size * (1 + u * 1.8);
      c.globalAlpha = (1 - u) * (p.kind === 'smoke' ? 0.5 * Math.min(1, u * 6) : 0.7);
      c.drawImage(smokeTex(), p.x - z, p.y - p.z * K - z, z * 2, z * 2);
    }
    c.globalAlpha = 1;
    // power lines
    const showGrid = this.over.grid;
    if (s.wires.length) {
      c.lineWidth = showGrid ? 0.09 : 0.045;
      for (const pass of [0, 1]) {
        c.strokeStyle = pass ? (s.sat < 0.98 ? 'rgba(255,120,90,.75)' : `rgba(127,216,255,${showGrid ? 0.9 : 0.4})`) : 'rgba(10,10,20,.45)';
        c.lineWidth = (showGrid ? 0.08 : 0.04) * (pass ? 1 : 2.2);
        c.beginPath();
        for (const [a, b] of s.wires) {
          if (!showGrid && a.k !== B.pylon && b.k !== B.pylon) continue; // generator clusters are wired underground
          const [ax, ay, bx, by] = this.wire(a, b);
          if (!this.inView(ax, ay, 14) && !this.inView(bx, by, 14)) continue;
          c.moveTo(ax, ay); c.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 0.7, bx, by);
        }
        c.stroke();
      }
    }
    c.globalCompositeOperation = 'lighter';
    if (F.on.glow) {
      if (this.q !== 'low') for (let i = 0; i < s.wires.length; i++) {
        const [a, b] = s.wires[i]; if (!showGrid && a.k !== B.pylon && b.k !== B.pylon) continue;
        const [ax, ay, bx, by] = this.wire(a, b);
        if (!this.inView(bx, by, 6)) continue;
        const u = (t * 0.7 + i * 0.37) % 1, v = 1 - u, mx = (ax + bx) / 2, my = (ay + by) / 2 + 0.7;
        glow(c, '#7fd8ff', v * v * ax + 2 * u * v * mx + u * u * bx, v * v * ay + 2 * u * v * my + u * u * by, 0.4, 0.5);
      }
      for (const b of this.visB) if (this.q !== 'low' || b.s > 2 || b.k === B.smelter) this.light(c, b);
      if (this.q !== 'low') for (const p of this.props) if (!p.rock && p.kind < 3 && this.inView(p.x, p.y) && !s.occ[p.cell] && !s.belts[p.cell])
        glow(c, ['#4ff0d0', '#b48cff', '#ff8ac8'][p.kind], p.x, p.y - 0.3, 1.5 * p.s, 0.22 + 0.1 * Math.sin(t * 1.3 + p.x));
    }
    // data motes on belts glow softly
    if (this.q === 'high' && this.ppu > 20) for (const b of this.visBelts) for (const it of b.lanes[0].items) if (it.i >= I.d1 || it.i === I.star || it.i === I.lattice) { lanePos(b.lanes[0], Math.min(1, it.p), P); glow(c, ITEMS[it.i].color, b.x + P.x, b.y + P.y, 0.7, 0.45); }

    for (const r of this.rings) { const u = r.t / r.life; c.globalAlpha = (1 - u) * 0.9; c.strokeStyle = r.color; c.lineWidth = r.w * (1 - u * 0.6); c.beginPath(); c.arc(r.x, r.y, lerp(r.r0, r.r1, ease(u)), 0, TAU); c.stroke(); }
    for (const b of this.beams) {
      const u = b.t / b.life; c.lineCap = 'round';
      c.globalAlpha = (1 - u) * 0.35; c.strokeStyle = b.color; c.lineWidth = b.w * 4; c.beginPath(); c.moveTo(b.x0, b.y0); c.lineTo(b.x1, b.y1); c.stroke();
      c.globalAlpha = 1 - u; c.strokeStyle = '#fff'; c.lineWidth = b.w; c.stroke();
    }
    for (const p of this.parts) if (p.kind === 'spark') { const u = p.t / p.life; glow(c, p.color, p.x, p.y - p.z * K, p.size * 3 * (1 - u * 0.7), 1 - u * 0.5); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';

    // drones
    for (const d of this.drones) {
      if (!this.inView(d.x, d.y)) continue;
      const z = d.z + Math.sin(t * 3 + d.ph) * 0.15, y = d.y - z * K;
      c.fillStyle = 'rgba(0,0,10,.25)'; c.beginPath(); c.ellipse(d.x + 0.8, d.y + 0.6, 0.2, 0.12, 0, 0, TAU); c.fill();
      c.fillStyle = '#e8e4da'; c.strokeStyle = '#15161f'; c.lineWidth = 0.05;
      c.beginPath(); c.ellipse(d.x, y, 0.2, 0.14, 0, 0, TAU); c.fill(); c.stroke();
      c.globalCompositeOperation = 'lighter'; glow(c, col, d.x, y + 0.05, 0.6, 0.9); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    for (const f of this.flyers) {
      const u = f.t / f.life;
      if (f.kind === 'mote') {
        const x = lerp(f.x0, f.x1, u), y = lerp(f.y0, f.y1, u) - Math.sin(u * Math.PI) * 4;
        c.globalCompositeOperation = 'lighter'; glow(c, f.color, x, y, 0.8, 0.9); glow(c, '#ffffff', x, y, 0.25, 1);
      } else if (f.kind === 'ship') {
        const lift = ease(u / 0.35), go = Math.max(0, u - 0.3) / 0.7, d = go * go * 40;
        const x = f.x0 + f.vx * go * go * 3, y = f.y0 - lift * 1.5 - d, sc = f.size * (1 + lift * 0.35 + go * 0.8);
        c.globalCompositeOperation = 'lighter';
        const g = c.createLinearGradient(x, y, x - f.vx * 0.1, y + 2 + go * 8); g.addColorStop(0, rgba(f.color, 0.9)); g.addColorStop(1, rgba(f.color, 0));
        c.strokeStyle = g; c.lineWidth = 0.3 * sc; c.globalAlpha = 1 - go * 0.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x - f.vx * go * 0.4, y + 1.5 + go * 8); c.stroke();
        glow(c, f.color, x, y + 0.6 * sc, 1.4, 0.8);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = clamp((1 - u) * 4, 0, 1);
        c.save(); c.translate(x, y); c.rotate(-Math.PI / 2 + f.vx * 0.02 * go); spr(c, f.name, 0, 0, sc); c.restore();
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    // awakening pillar
    if (this.awakenT >= 0) {
      const u = this.awakenT, env = u < 3 ? 0.45 * (u / 3) ** 1.5 : Math.max(0, 1 - (u - 3) / (F.awakenSec - 3)) ** 1.3, a = env * (0.3 + 0.4 * this.flashAmt), wdt = 0.6 + a * 4;
      c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(32 - wdt, 0, 32 + wdt, 0);
      g.addColorStop(0, 'rgba(160,120,255,0)'); g.addColorStop(0.5, `rgba(215,195,255,${a})`); g.addColorStop(1, 'rgba(160,120,255,0)');
      c.fillStyle = g; c.fillRect(32 - wdt, -60, wdt * 2, 60 + this.heartY());
      glow(c, '#a888ff', 32, this.heartY(), 6 + a * 16, a * 0.6);
      for (let i = 0; i < 4; i++) { const q = (this.awakenT * 0.6 + i / 4) % 1; c.globalAlpha = (1 - q) * Math.min(1, a + 0.25); c.strokeStyle = '#e0d0ff'; c.lineWidth = 0.25; c.beginPath(); c.arc(32, 32, 3 + q * 40, 0, TAU); c.stroke(); }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    // status pips and floating text
    if (!this.clean) this.drawStatus(c);
    for (const tx of this.texts) {
      const u = tx.t / 1.2, y = tx.y - ease(u) * 1.2;
      c.globalAlpha = 1 - u * u;
      const fs = Math.max(0.6, 13 / this.ppu);
      if (tx.item >= 0) c.drawImage(itemSprite(tx.item), tx.x - fs * 1.3, y - fs * 0.6, fs * 1.2, fs * 1.2);
      this.label(c, tx.str, tx.x + (tx.item >= 0 ? fs * 0.5 : 0), y, fs, tx.color);
    }
    c.globalAlpha = 1;
  }
  wire(a, b) {
    const z = o => (o.k === B.pylon ? 1.55 : o.k === B.core ? 1.2 : 1.0) * K;
    return [a.x + a.s / 2, a.y + a.s / 2 - z(a), b.x + b.s / 2, b.y + b.s / 2 - z(b)];
  }
  label(c, str, x, y, fs, color = '#fff', bg = null) {
    // text in world space, rendered at a sane font size
    const k = 1 / 32;
    c.save(); c.translate(x, y); c.scale(fs * k, fs * k);
    c.font = `700 32px Oxanium, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (bg) { const w = c.measureText(str).width + 24; c.fillStyle = bg; c.beginPath(); c.roundRect(-w / 2, -22, w, 44, 10); c.fill(); }
    else { c.lineWidth = 7; c.strokeStyle = 'rgba(8,8,18,.85)'; c.lineJoin = 'round'; c.strokeText(str, 0, 0); }
    c.fillStyle = color; c.fillText(str, 0, 0); c.restore();
  }

  light(c, b) {
    const id = b.def.id, st = this.fx.get(b.id); if (!st || !b.powered) return;
    const x = b.x + b.s / 2, y = b.y + b.s / 2, A = st.act, up = z => y - z * K, t = this.time;
    switch (id) {
      case 'core': glow(c, ERAS[this.shownEra].color, x, y, 7 + this.shownEra, 0.16 + this.flare * 0.3); break;
      case 'smelter': glow(c, '#ff7a2e', x, up(0.95), 1.9, A * (st.fl || 0.8) * 0.75); glow(c, '#ffd090', x, up(0.95), 0.6, A * 0.8); break;
      case 'burner': { const l = 0.35 + 0.65 * Math.min(1, (this.sim.burnLoad || 0) * 2 + 0.2); glow(c, '#ff8a3a', x - 0.35, up(0.7) + 0.5, 1.8, A * l * (0.6 + 0.1 * Math.sin(t * 11 + b.id))); glow(c, '#ffcf4a', x + 0.48, up(1.18) + 0.42, 0.8, A * 0.8); break; }
      case 'miner': glow(c, '#ffb02e', x, up(0.4), 1.3, A * 0.25); break;
      case 'fab': glow(c, '#4fe08a', x, up(0.56), 1.5, A * 0.35); break;
      case 'lab': glow(c, '#38d6ff', x, up(1.0), 2.3, 0.12 + A * 0.4); glow(c, '#7fe0ff', x, up(1.9), 0.9, A * 0.6); break;
      case 'pylon': glow(c, '#7fd8ff', x, up(1.55), 0.8, 0.55 + 0.2 * Math.sin(t * 3 + b.id)); break;
      case 'depot': glow(c, '#b48cff', x, up(0.6), 2.2, 0.2 + (st.lvl || 0) * 0.5); break;
      case 'forge': glow(c, '#ff5fd2', x, up(1.2), 3.2, 0.15 + A * 0.45); break;
      case 'fusion': glow(c, '#8fb8ff', x, up(1.2), 3.6, 0.45 + 0.1 * Math.sin(t * 4)); glow(c, '#ffffff', x, up(1.56), 0.8, 0.8); break;
      case 'gate': glow(c, '#c9a2ff', x, up(0.75), 1.2, 0.25 + A * 0.4); break;
      case 'yard': glow(c, '#7dffb0', x, up(0.5), 2.8, 0.1 + A * 0.25); break;
    }
    if (this.sim.surging && A > 0.5 && b.s > 1) glow(c, '#7fe8ff', x, y, b.s, 0.25 + 0.12 * this.flashAmt * Math.sin(t * 12 + b.id));
  }

  drawStatus(c) {
    if (this.ppu < 14) return;
    const s = this.sim;
    for (const b of this.visB) {
      let kind = null;
      if (b.status === 'unpowered') kind = 'power';
      else if (b.status === 'norecipe') kind = 'recipe';
      else if (b.status === 'nofuel') kind = 'fuel';
      else if (b.status === 'blocked' && !b.outlets.length && b.def.out) kind = 'noout';
      else if (b.status === 'noinput' && b.def.pick && (b.idle || 0) > F.shortageAfterSec * R.tickHz && !(s.rate[b.short] > 5 && b.idle < 30 * R.tickHz)) kind = 'short';
      if (!kind || s.tick - b.born < 30) continue;
      const x = b.x + b.s / 2, y = b.y + b.s / 2 - TALL[b.def.id] * K - 0.55 + Math.sin(this.time * 4 + b.id) * 0.06;
      const r = Math.max(0.36, 9 / this.ppu);
      c.fillStyle = 'rgba(14,14,26,.88)'; c.strokeStyle = kind === 'short' ? '#e8c070' : kind === 'power' || kind === 'fuel' ? '#ff6a5a' : '#ffd060'; c.lineWidth = r * 0.16;
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = c.strokeStyle;
      if (kind === 'power') { c.beginPath(); c.moveTo(x + r * 0.15, y - r * 0.65); c.lineTo(x - r * 0.4, y + r * 0.1); c.lineTo(x - 0.02 * r, y + r * 0.1); c.lineTo(x - r * 0.15, y + r * 0.65); c.lineTo(x + r * 0.4, y - r * 0.12); c.lineTo(x + r * 0.02, y - r * 0.12); c.fill(); }
      else if (kind === 'short' || kind === 'fuel') { const it = kind === 'fuel' ? I.carbon : b.short; if (it !== undefined && it >= 0) c.drawImage(itemSprite(it), x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5); }
      else if (kind === 'recipe') this.label(c, '?', x, y + r * 0.05, r * 1.4, '#ffd060');
      else { // no output: arrow with a bar
        c.save(); c.translate(x, y); c.rotate((b.d * Math.PI) / 2); c.lineWidth = r * 0.2; c.beginPath(); c.moveTo(-r * 0.5, 0); c.lineTo(r * 0.2, 0); c.moveTo(-r * 0.05, -r * 0.3); c.lineTo(r * 0.25, 0); c.lineTo(-r * 0.05, r * 0.3); c.moveTo(r * 0.55, -r * 0.4); c.lineTo(r * 0.55, r * 0.4); c.stroke(); c.restore();
      }
    }
  }

  drawPost(c) {
    const { w, h } = this, s = this.sim;
    if (!this.vig) {
      this.vig = mk(256, 256); const v = this.vig.getContext('2d'), g = v.createRadialGradient(128, 128, 60, 128, 128, 182);
      g.addColorStop(0, 'rgba(6,6,18,0)'); g.addColorStop(1, 'rgba(6,6,18,.62)'); v.fillStyle = g; v.fillRect(0, 0, 256, 256);
    }
    c.drawImage(this.vig, 0, 0, w, h);
    if (s.surging) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(60,160,255,${0.05 + 0.02 * Math.sin(this.time * 8)})`; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; }
    if (this.awakenT >= 0 && this.flashAmt > 0) {
      const u = this.awakenT, a = u < 2.6 ? 0 : Math.max(0, 1 - Math.abs(u - 3.0) / (u < 3 ? 0.4 : 1.6));
      if (a > 0) { c.fillStyle = `rgba(245,238,255,${a * 0.7 * this.flashAmt})`; c.fillRect(0, 0, w, h); }
    }
  }
}
