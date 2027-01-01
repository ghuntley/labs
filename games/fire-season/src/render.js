import { T } from './tuning.js';
import { G, W, H, N, X0, X1, idx } from './map.js';
import { S } from './fire.js';
import { AIRCRAFT } from './content.js';
import { clamp, damp, rng, hash } from './rng.js';
import { C, mk, ell, circ, rr, poly, smooth, paintTerrain, homeSprite, truckSprite, dozerSprite, craftSprite, glowSprite, puffSprite, flameSprite } from './art.js';

const TAU = Math.PI * 2;
const FONT = 'Barlow, system-ui, sans-serif';
const SLAB = 'Alfa, Georgia, serif';

export class MapView {
  constructor(canvas, prefs) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.prefs = prefs;
    this.cam = { x: (W * C) / 2, y: (H * C) / 2, z: 1 };
    this.goal = { ...this.cam };
    this.inset = { l: 0, r: 0, t: 0, b: 0 };
    this.parts = [];
    this.rings = [];
    this.floats = [];
    this.splats = [];
    this.trauma = 0;
    this.time = 0;
    this.R = rng(99);
    this.field = mk(W, H);
    this.fctx = this.field.getContext('2d');
    this.fimg = this.fctx.createImageData(W, H);
    this.over = mk(W, H);
    this.octx = this.over.getContext('2d');
    this.oimg = this.octx.createImageData(W, H);
    this.raw = new Float32Array(N * 4);
    this.ghosts = []; this.held = new Set(); this.alpha = 1;
    this.fc = new Float32Array(N).fill(Infinity);
    this.fcT = 0;
    this.streaks = Array.from({ length: 46 }, () => ({ x: this.R() * W * C, y: this.R() * H * C, l: this.R() }));
    this.clouds = Array.from({ length: 5 }, () => ({ x: this.R() * W * C, y: this.R() * H * C, r: 160 + this.R() * 160 }));
    this.ui = {};
    this.dpr = 1;
  }

  setGame(game) {
    this.game = game;
    if (this.seed !== game.seed || !this.terrain) {
      const small = Math.min(screen.width, screen.height) < 600;
      this.terrain = paintTerrain(game.map, this.bakeScale || (small ? 0.75 : 1));
      this.seed = game.seed;
      this.comp = mk(this.terrain.lush.width, this.terrain.lush.height);
      this.cctx = this.comp.getContext('2d');
      this.tmp = mk(this.comp.width, this.comp.height);
      // Soft surround so the map never sits in a black void.
      this.back = mk(96, 60);
      const b = this.back.getContext('2d');
      b.drawImage(this.terrain.lush, 0, 0, 96, 60);
      b.fillStyle = 'rgba(38,24,14,.72)'; b.fillRect(0, 0, 96, 60);
      this.tctx = this.tmp.getContext('2d');
    }
    this.parts = []; this.rings = []; this.floats = []; this.splats = []; this.ghosts = []; this.held = new Set(); this.wasLit = null; this.pinkSig = 0; this.gust = 0;
    this.dirty = true; this.lastV = -1; this.compT = 0;
    this.fc.fill(Infinity); this.edge = null; this.fcT = 0;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.fit(true);
  }
  get vw() { return Math.max(100, this.w - this.inset.l - this.inset.r); }
  get vh() { return Math.max(100, this.h - this.inset.t - this.inset.b); }
  // Fill the free area, but never crop into the player's own district by default.
  baseZoom() {
    const cover = Math.max(this.vw / (W * C), (this.vh + this.inset.b * 0.6) / (H * C));
    // Keep most of each neighbour in view on wide screens. Tall phones trade the
    // flanks for a bigger map, and edge markers point at anything off screen.
    const slack = this.vh > this.vw * 0.95 ? 6 : -12;
    const keep = Math.min(this.vw / ((X1 - X0 - slack) * C), this.vh / ((H - (this.vh > this.vw * 0.95 ? 2 : -1)) * C));
    return Math.max(this.minZoom(), Math.min(cover, keep));
  }
  minZoom() { return Math.min(this.vw / (W * C), this.vh / (H * C)); }
  fit(snap) {
    this.goal = { x: (W * C) / 2, y: (H * C) / 2, z: this.baseZoom() };
    this.clampCam(this.goal);
    if (snap) this.cam = { ...this.goal };
  }
  clampCam(c) {
    c.z = clamp(c.z, this.minZoom(), this.baseZoom() * T.camMaxZoom);
    const hw = this.vw / 2 / c.z, hh = this.vh / 2 / c.z;
    c.x = hw * 2 >= W * C ? (W * C) / 2 : clamp(c.x, hw, W * C - hw);
    c.y = hh * 2 >= H * C ? (H * C) / 2 : clamp(c.y, hh, H * C - hh);
  }
  get ox() { return this.inset.l + this.vw / 2; }
  get oy() { return this.inset.t + this.vh / 2; }
  toWorld(sx, sy) { return [((sx - this.ox) / this.cam.z + this.cam.x) / C, ((sy - this.oy) / this.cam.z + this.cam.y) / C]; }
  toScreen(x, y) { return [(x * C - this.cam.x) * this.cam.z + this.ox, (y * C - this.cam.y) * this.cam.z + this.oy]; }
  zoomAt(sx, sy, f) {
    const [wx, wy] = this.toWorld(sx, sy);
    const z = clamp(this.goal.z * f, this.minZoom(), this.baseZoom() * T.camMaxZoom);
    this.goal.z = z;
    this.goal.x = wx * C - (sx - this.ox) / z; this.goal.y = wy * C - (sy - this.oy) / z;
    this.clampCam(this.goal);
  }
  panBy(dx, dy) {
    this.goal.x -= dx / this.cam.z; this.goal.y -= dy / this.cam.z;
    this.clampCam(this.goal);
    this.cam.x = this.goal.x; this.cam.y = this.goal.y;
  }
  lookAt(x, y, z) { this.goal.x = x * C; this.goal.y = y * C; if (z) this.goal.z = z; this.clampCam(this.goal); }

  // ---------- effects ----------
  shake(a) { if (T.feel.shake) this.trauma = Math.min(1, this.trauma + a); }
  burst(x, y, n, o = {}) {
    if (!T.feel.particles) return;
    if (this.prefs.reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + (this.R() - 0.5) * (o.spread ?? 1) : this.R() * TAU;
      const sp = (o.speed ?? 80) * (0.4 + this.R() * 0.8);
      this.parts.push({ x: x * C + (this.R() - 0.5) * (o.jit ?? 8), y: y * C + (this.R() - 0.5) * (o.jit ?? 8), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up ?? 0),
        t: 0, life: (o.life ?? 0.6) * (0.6 + this.R() * 0.7), r: (o.r ?? 4) * (0.6 + this.R() * 0.8), col: o.col ?? '#fff', kind: o.kind ?? 'dot', drag: o.drag ?? 3, grav: o.grav ?? 0, grow: o.grow ?? 0 });
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }
  ring(x, y, col = '#fff', r = 40, life = 0.6) { this.rings.push({ x: x * C, y: y * C, col, r, t: 0, life }); }
  float(x, y, text, col = '#fff', size = 18) {
    // Stack callouts that land close together on screen.
    const [sx, sy] = this.toScreen(x, y);
    let base = sy;
    const taken = this.floats.filter(f => f.t < 1.3).map(f => { const [fx, fy] = this.toScreen(f.x / C, f.y / C); return [fx, fy - f.lift - (f.t / f.life) * 40]; })
      .filter(([fx]) => Math.abs(fx - sx) < 260).map(q => q[1]).sort((p, q) => q - p);
    for (const ty of taken) if (Math.abs(ty - base) < 34) base = ty - 34;
    this.floats.push({ x: x * C, y: y * C, lift: sy - base, text, col, size, t: 0, life: 1.8 });
  }

  onEvent(e) {
    const g = this.game;
    switch (e.type) {
      case 'ground': this.dirty = true; break;
      case 'cut':
        e.cells.forEach((i, k) => { if (k % 2 === 0) this.burst((i % W) + 0.5, ((i / W) | 0) + 0.5, 3, { col: '#c98d55', speed: 60, up: 30, grav: 120, r: 3.5 }); });
        { const m = e.cells[e.cells.length >> 1]; this.float((m % W) + 0.5, (m / W) | 0, `-$${e.cost}`, '#ffe08a', 16); }
        break;
      case 'dug': this.burst(e.x, e.y, 5, { col: '#c98d55', speed: 60, up: 30, grav: 120, r: 3 }); break;
      case 'graded': {
        const t = g.map.trails[e.id];
        t.cells.forEach((i, k) => { if (k % 3 === 0) this.burst((i % W) + 0.5, ((i / W) | 0) + 0.5, 2, { kind: 'puff', col: 'dust', speed: 20, r: 14, grow: 20, life: 0.9 }); });
        this.float(t.x, t.y, `-$${e.cost}`, '#ffe08a', 16);
        break;
      }
      case 'burnoff':
        this.splats.push({ kind: 'burnoff', cells: e.cells, x: e.x, y: e.y, t: 0, life: 2.6 });
        this.ring(e.x, e.y, '#ffb35c', T.burnRadiusCells * C, 0.7);
        this.float(e.x, e.y - 2, e.escaped ? 'It got away! -$500' : `-$${e.cost}`, e.escaped ? '#ff8a70' : '#ffe08a', 16);
        break;
      case 'ignite':
        if (e.inc.kind !== 'ai') { this.ring(e.inc.x, e.inc.y, '#ffcf4a', 90, 1); this.ring(e.inc.x, e.inc.y, '#ff5a2a', 60, 0.8); this.burst(e.inc.x, e.inc.y, 16, { col: '#ffb02e', speed: 120, up: 40, r: 3, life: 0.7 }); }
        break;
      case 'spot': this.ring(e.x, e.y, '#ffb02e', 36, 0.6); break;
      case 'dispatch': this.ring(e.x, e.y, e.ok ? '#7fe3ff' : '#ffb02e', 34, 0.5); break;
      case 'queued': this.ring(e.x, e.y, '#cfd8dc', 28, 0.5); break;
      case 'drop': {
        const s = AIRCRAFT[e.kind], f = g.fire;
        this.splats.push({ kind: s.retard ? 'retard' : 'water', x: e.x, y: e.y, ang: e.ang, len: s.len, wid: s.wid, t: 0, life: 1.6, a: s.scoop ? null : e.a });
        if (s.scoop) {
          for (let k = 0; k < 26; k++) {
            const an = this.R() * TAU, r = Math.sqrt(this.R()) * s.len * 0.45;
            const x = e.x + Math.cos(an) * r, y = e.y + Math.sin(an) * r;
            this.burst(x, y, 1, { col: '#bfeaff', speed: 110, dir: an, r: 3.5, life: 0.7, up: 30, grav: 120 });
            if (k % 4 === 0) this.burst(x, y, 1, { kind: 'puff', col: 'mist', speed: 50, dir: an, r: 18, grow: 36, life: 1.3, up: 15 });
          }
        } else {
          // The sim settles the whole run at once; show it landing behind the craft.
          const c = Math.cos(e.ang), n = Math.sin(e.ang), at = runPos(e.a) - 1.5;
          for (const i of e.cells) {
            const u = (((i % W) + 0.5 - e.x) * c + (((i / W) | 0) + 0.5 - e.y) * n);
            if (u <= at) continue;
            this.held.add(i);
            this.ghosts.push({ i, u, a: e.a, lit: f.state[i] === S.OUT && !!this.wasLit?.has(i) });
          }
        }
        this.ovT = 0;
        this.shake(s.retard ? T.heavyDropTrauma : T.dropTrauma);
        if (e.out > 2) this.float(e.x, e.y - 1.5, e.out > 14 ? 'DIRECT HIT!' : 'Splash!', s.retard ? '#ffb3c6' : '#bfeaff', e.out > 14 ? 22 : 17);
        this.dirty = true;
        break;
      }
      case 'points': this.float(e.x, e.y, `${e.label ? e.label + ' ' : ''}+${e.n}`, '#ffe14d', 20); break;
      case 'contained':
        this.ring(e.inc.mx, e.inc.my, '#8ff0b0', 80, 0.9);
        this.burst(e.inc.mx, e.inc.my, 8, { kind: 'puff', col: 'steam', speed: 40, r: 20, grow: 30, life: 1.3, up: 20 });
        break;
      case 'lost':
        this.burst(e.h.x, e.h.y, 10, { kind: 'puff', col: 'smoke', speed: 30, r: 24, grow: 40, life: 2, up: 30 });
        this.float(e.h.x, e.h.y - 1, 'Property lost', '#ff9d8a', 17);
        this.shake(0.3);
        break;
      case 'windChange': this.gust = 1; this.fcT = 0; break;
      case 'joint': this.ring(e.side.k ? X1 : X0, e.y, e.side.color, 120, 1.4); break;
    }
  }

  // ---------- compositing ----------
  composite() {
    const f = this.game.fire, map = this.game.map, d = this.fimg.data;
    let any = false;
    for (let i = 0; i < N; i++) {
      let a = f.scar[i];
      if (f.state[i] === S.BURN) a = Math.max(a, 0.45 + 0.55 * (1 - f.life[i] / f.span[i]));
      else if (f.state[i] === S.BURNT) a = 1;
      if (f.reduced[i] && a < 0.42) a = 0.42;
      if (map.ground[i] === G.BREAK) a = 0;
      if (a > 0) any = true;
      d[i * 4 + 3] = a * 235;
    }
    const c = this.cctx, w = this.comp.width, h = this.comp.height, k = this.terrain.scale;
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.terrain.lush, 0, 0);
    if (any) {
      this.fctx.putImageData(this.fimg, 0, 0);
      const t = this.tctx;
      t.globalCompositeOperation = 'copy';
      t.imageSmoothingEnabled = true;
      t.drawImage(this.field, 0, 0, w, h);
      t.globalCompositeOperation = 'source-in';
      t.drawImage(this.terrain.burnt, 0, 0);
      c.drawImage(this.tmp, 0, 0);
    }
    c.save(); c.scale(k, k); c.lineCap = c.lineJoin = 'round';
    // fire breaks, drawn along the line the player traced
    const runs = [];
    const isCut = (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y);
      if (X < 0 || Y < 0 || X >= W || Y >= H) return false;
      const gr = map.ground[idx(X, Y)];
      return gr === G.BREAK;
    };
    const nearCut = (x, y) => isCut(x, y) || ((isCut(x + 0.5, y) || isCut(x - 0.5, y) || isCut(x, y + 0.5) || isCut(x, y - 0.5)) && (() => {
      const X = clamp(Math.floor(x), 0, W - 1), Y = clamp(Math.floor(y), 0, H - 1), gr = map.ground[idx(X, Y)];
      return gr === G.ROAD || gr === G.TRAIL;
    })());
    for (const cut of this.game.cuts) {
      let run = [];
      for (const p of cut) {
        if (nearCut(p[0], p[1])) run.push(p);
        else { if (run.length) runs.push(run); run = []; }
      }
      if (run.length) runs.push(run);
    }
    if (runs.length) {
      const path = () => {
        c.beginPath();
        for (const r of runs) {
          c.moveTo(r[0][0] * C, r[0][1] * C);
          if (r.length === 1) c.lineTo(r[0][0] * C + 0.1, r[0][1] * C);
          for (let k = 1; k < r.length; k++) c.lineTo(r[k][0] * C, r[k][1] * C);
        }
      };
      path(); c.strokeStyle = 'rgba(110,60,30,.5)'; c.lineWidth = C * 1.2; c.stroke();
      path(); c.strokeStyle = '#c47a48'; c.lineWidth = C * 1.0; c.stroke();
      path(); c.strokeStyle = '#d99260'; c.lineWidth = C * 0.62; c.stroke();
      path(); c.strokeStyle = 'rgba(150,85,45,.35)'; c.lineWidth = C * 0.12; c.setLineDash([6, 7]); c.stroke(); c.setLineDash([]);
    }
    // trails
    for (const t of map.trails) {
      const st = (wd, col, dash) => { smooth(c, t.path); c.lineWidth = wd; c.strokeStyle = col; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
      if (t.cond === 2) { st(C * 0.72, 'rgba(120,70,35,.5)'); st(C * 0.58, '#e2b27c'); st(C * 0.3, '#ebc493'); }
      else if (t.cond === 1) { st(C * 0.55, 'rgba(120,80,40,.35)'); st(C * 0.42, '#c99a68'); st(C * 0.12, 'rgba(120,80,40,.6)', [5, 9]); }
      else {
        st(C * 0.4, 'rgba(150,110,70,.45)', [8, 8]);
        for (let q = 2; q < t.path.length; q += 5) {
          const [x, y] = t.path[q];
          circ(c, x * C + (hash(q, t.id) - 0.5) * 8, y * C, 5, '#5f7040'); circ(c, x * C - 1, y * C - 1.5, 3, '#86944f');
        }
      }
    }
    // Timber crossings follow the trail over the water.
    for (const span of crossings(map)) {
      const st = (wd, col, dash) => { smooth(c, span); c.lineCap = 'butt'; c.lineWidth = wd; c.strokeStyle = col; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
      st(C * 0.86, 'rgba(30,20,10,.35)'); st(C * 0.74, '#5e3b26'); st(C * 0.56, '#a8744c'); st(C * 0.56, 'rgba(70,40,20,.6)', [1.5, 4]);
      c.lineCap = 'round';
    }
    c.restore();
    this.dirty = false; this.lastV = f.version;
  }

  overlay() {
    const f = this.game.fire, d = this.oimg.data, raw = this.raw;
    const showF = T.feel.forecast && this.prefs.forecast !== false && this.game.phase === 'fire';
    let any = false, x0 = W, y0 = H, x1 = 0, y1 = 0, pink = 0, pinkLeft = 0, sig = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      let r = 0, g = 0, b = 0, a = 0;
      if (this.held.size && this.held.has(i)) { /* still falling */ }
      else if (f.retard[i] > 0) { pink++; if (f.retard[i] > pinkLeft) pinkLeft = f.retard[i]; sig = (sig + i * 31) | 0; }
      else if (f.state[i] === S.BURN) { const l = f.life[i] / f.span[i]; r = 255; g = 60 + 100 * l; b = 15 + 25 * l; a = 100 + 130 * l; }
      else if (f.wet[i] > 0 && f.state[i] !== S.BURNT) { r = 70; g = 170; b = 255; a = (f.state[i] === S.OUT ? 80 : 140) * Math.min(1, f.wet[i] / 5); }
      else if (showF && this.fc[i] < T.forecastSec && f.state[i] === S.CLEAR) {
        const u = 1 - this.fc[i] / T.forecastSec;
        r = 255; g = 214 - u * 110; b = 60 - u * 30; a = 50 + u * 70;
      }
      if (a) { any = true; const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      raw[o] = r * a; raw[o + 1] = g * a; raw[o + 2] = b * a; raw[o + 3] = a;
    }
    this.hasOver = any;
    this.pinkA = pink ? Math.min(1, pinkLeft / 8) : 0;
    if (pink && sig !== this.pinkSig) this.paintRetardant();
    this.pinkSig = pink ? sig : 0;
    if (!any) return;
    // Feather the cell grid so patches read as soft shapes at any zoom.
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(W - 1, x1 + 2); y1 = Math.min(H - 1, y1 + 2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let r = 0, g = 0, b = 0, a = 0, wt = 0;
      for (let j = -1; j <= 1; j++) {
        const Y = y + j; if (Y < 0 || Y >= H) continue;
        for (let k = -1; k <= 1; k++) {
          const X = x + k; if (X < 0 || X >= W) continue;
          const w = (k ? 1 : 2) * (j ? 1 : 2), o = (Y * W + X) * 4;
          wt += w;
          if (raw[o + 3]) { r += raw[o] * w; g += raw[o + 1] * w; b += raw[o + 2] * w; a += raw[o + 3] * w; }
        }
      }
      const o = (y * W + x) * 4;
      if (a) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; d[o + 3] = a / wt; } else d[o + 3] = 0;
    }
    this.octx.putImageData(this.oimg, 0, 0);
    this.ob = [x0, y0, x1 + 1, y1 + 1];
  }

  // Retardant lies on the ground as a splattered coat, one blob per cell.
  paintRetardant() {
    const f = this.game.fire, k = 8;
    if (!this.pink) { this.pink = mk(W * k, H * k); this.pctx = this.pink.getContext('2d'); }
    const g = this.pctx;
    g.clearRect(0, 0, W * k, H * k);
    const cells = [];
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) if (f.retard[i] > 0 && !this.held.has(i)) {
      cells.push(i); const x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const coat = (col, rad, off) => {
      g.fillStyle = col; g.beginPath();
      for (const i of cells) for (let q = 0; q < 2; q++) {
        const x = ((i % W) + 0.5 + (hash(i, 20 + q) - 0.5) * off) * k, y = (((i / W) | 0) + 0.5 + (hash(i, 30 + q) - 0.5) * off) * k, r = rad * k * (0.8 + hash(i, 40 + q) * 0.4);
        g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
      }
      g.fill();
    };
    coat('#d8326a', 0.62, 0.5);
    coat('#ee4f7d', 0.5, 0.4);
    coat('rgba(255,150,180,.35)', 0.22, 0.9);
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2);
    this.pinkBox = [x0, y0, Math.min(W, x1 + 3) - x0, Math.min(H, y1 + 3) - y0];
  }

  // Load streaming out of a fixed-wing craft as it crosses the footprint.
  release(dt) {
    const game = this.game;
    if (game.phase === 'fire' && T.feel.particles && dt > 0) for (const a of [...game.fleet, ...(game.visitors || [])]) {
      const s = AIRCRAFT[a.kind];
      if (a.state !== 'drop' || s.scoop) continue;
      // Emit by distance travelled so the trail is even at any speed.
      const at = Math.min(s.len / 2, this.seenPos(a)), from = Math.max(-s.len / 2, laid.get(a.target) ?? at);
      laid.set(a.target, at);
      if (at <= from) continue;
      const c = Math.cos(a.target.ang), n = Math.sin(a.target.ang), lift = a.alt * 46;
      const count = Math.floor((at - from) * (this.prefs.reduced || this.low ? 2.5 : s.retard ? 6 : 8) + this.R());
      for (let k = 0; k < count; k++) {
        const u = from + this.R() * (at - from), v = (this.R() - 0.5) * s.wid * 0.8;
        const x = (a.target.x + c * u - n * v) * C, y = (a.target.y + n * u + c * v) * C;
        const fall = 0.22 + this.R() * 0.1;
        this.parts.push({ x: x - n * -v * C * 0.6 + c * 20, y: y + c * -v * C * 0.6 - lift + n * 20, vx: (n * -v * C * 0.6 - c * 20) / fall, vy: (lift - c * -v * C * 0.6 - n * 20) / fall,
          t: 0, life: fall + 0.4 + this.R() * 0.6, fall, r: 7 + this.R() * 5, grow: 22 + s.wid * 4, kind: 'puff', col: s.retard ? 'pink' : 'mist', drag: 0, grav: 0 });
        if (k % 4 === 0) this.burst(x / C - c * 1.5, y / C - n * 1.5, 1, { col: s.retard ? '#ff6f91' : '#bfeaff', speed: 70, r: 2.5, life: 0.6, up: 20, grav: 90 });
      }
    }
    if (this.ghosts.length) {
      const before = this.ghosts.length;
      this.ghosts = this.ghosts.filter(q => {
        if (q.a.state === 'drop' && this.seenPos(q.a) < q.u) return true;
        this.held.delete(q.i); return false;
      });
      if (this.ghosts.length !== before) this.ovT = 0;
    }
  }
  seenPos(a) {
    const at = runPos(a);
    if (a.px === undefined) return at;
    return at - ((a.x - a.px) * Math.cos(a.target.ang) + (a.y - a.py) * Math.sin(a.target.ang)) * (1 - this.alpha);
  }

  // ---------- frame ----------
  update(dt) {
    this.time += dt;
    const k = damp(T.camLerp, dt);
    if (!this.freeCam) {
      this.cam.x += (this.goal.x - this.cam.x) * k; this.cam.y += (this.goal.y - this.cam.y) * k; this.cam.z += (this.goal.z - this.cam.z) * k;
    }
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    this.gust = Math.max(0, (this.gust || 0) - dt / 3);
    const game = this.game, f = game.fire, wind = f.wind;
    this.compT -= dt;
    if (this.dirty || (f.version !== this.lastV && this.compT <= 0)) { this.compT = this.dirty ? 0.1 : this.low ? 1 : 0.5; this.composite(); }
    this.fcT -= dt;
    if (this.fcT <= 0) {
      this.fcT = 0.5;
      if (game.phase === 'fire' && f.burning.length) { f.forecast(T.forecastSec, this.fc); this.edge = contour(this.fc, T.forecastSec * 0.7); }
      else { this.fc.fill(Infinity); this.edge = null; }
    }
    this.release(dt);
    this.ovT = (this.ovT || 0) - dt;
    if (this.ovT <= 0) { this.ovT = 0.1; this.overlay(); }

    // ambient emission
    const ws = 30 + wind.str * 70;
    if (game.phase === 'fire' && T.feel.particles) {
      const n = f.burning.length;
      this.emitAcc = (this.emitAcc || 0) + dt * Math.min(this.prefs.reduced || this.low ? 7 : 22, 3 + n * 0.5);
      while (this.emitAcc > 1 && n) {
        this.emitAcc--;
        const i = f.burning[(this.R() * n) | 0];
        if (f.state[i] !== S.BURN) continue;
        const x = ((i % W) + this.R()) * C, y = (((i / W) | 0) + this.R()) * C;
        this.parts.push({ x, y: y - 10, vx: wind.x * ws + (this.R() - 0.5) * 14, vy: wind.y * ws - 22, t: 0, life: 2.4 + this.R() * 1.4, r: 16 + this.R() * 10, grow: 22, kind: 'puff', col: f.power[i] > 1 ? 'smoke' : 'haze', drag: 0.1, grav: 0 });
        if (this.R() < 0.5) this.parts.push({ x, y, vx: wind.x * ws * 1.6 + (this.R() - 0.5) * 40, vy: wind.y * ws * 1.6 - 30, t: 0, life: 0.8 + this.R(), r: 1.8, kind: 'spark', col: '#ffc04a', drag: 0.5, grav: 0, grow: 0 });
      }
      for (const t of game.tankers) if ((t.state === 'drive' || t.state === 'return' || t.state === 'toWater') && this.R() < dt * 10)
        this.parts.push({ x: t.x * C, y: t.y * C, vx: 0, vy: -6, t: 0, life: 0.8, r: 6, grow: 12, kind: 'puff', col: 'dust', drag: 1, grav: 0 });
    }
    for (const s of this.splats) {
      s.t += dt;
      if (s.kind === 'burnoff' && s.t < 1.6 && this.R() < dt * 30) {
        const i = s.cells[(this.R() * s.cells.length) | 0];
        this.parts.push({ x: ((i % W) + 0.5) * C, y: ((i / W) | 0) * C, vx: wind.x * 30, vy: wind.y * 30 - 20, t: 0, life: 1.8, r: 10, grow: 22, kind: 'puff', col: 'haze', drag: 0.2, grav: 0 });
      }
    }
    this.splats = this.splats.filter(s => s.t < s.life);
    let m = 0;
    for (const p of this.parts) {
      p.t += dt;
      if (p.t >= p.life) continue;
      if (p.fall && p.t > p.fall) { p.fall = 0; p.vx = wind.x * 14 + (this.R() - 0.5) * 30; p.vy = wind.y * 14 - 10 + (this.R() - 0.5) * 30; p.drag = 1.5; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.grow * dt;
      this.parts[m++] = p;
    }
    this.parts.length = m;
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < r.life);
    for (const r of this.floats) r.t += dt;
    this.floats = this.floats.filter(r => r.t < r.life);
    for (const s of this.streaks) {
      const v = (120 + wind.str * 260) * (1 + this.gust) * dt;
      s.x += wind.x * v; s.y += wind.y * v; s.l += dt * (0.5 + this.gust);
      if (s.l > 1 || s.x < -50 || s.y < -50 || s.x > W * C + 50 || s.y > H * C + 50) { s.x = this.R() * W * C; s.y = this.R() * H * C; s.l = 0; }
    }
    for (const c of this.clouds) {
      c.x += wind.x * 12 * dt; c.y += wind.y * 12 * dt;
      if (c.x < -300) c.x = W * C + 300; if (c.x > W * C + 300) c.x = -300;
      if (c.y < -300) c.y = H * C + 300; if (c.y > H * C + 300) c.y = -300;
    }
  }

  // Draw between fixed simulation steps so vehicles glide at any frame rate.
  draw(alpha = 1) {
    const moved = [];
    this.alpha = alpha;
    if (alpha < 1 && this.game.phase === 'fire') for (const m of this.game.movers()) {
      if (m.px === undefined || Math.abs(m.px - m.x) + Math.abs(m.py - m.y) > 6) continue;
      moved.push([m, m.x, m.y, m.face]);
      let da = (m.face - m.pf) % TAU; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
      m.x = m.px + (m.x - m.px) * alpha; m.y = m.py + (m.y - m.py) * alpha; m.face = m.pf + da * alpha;
    }
    try { this.paint(); } finally { for (const [m, x, y, f] of moved) { m.x = x; m.y = y; m.face = f; } }
  }
  paint() {
    const g = this.g, game = this.game, f = game.fire, map = game.map, ui = this.ui;
    if (this.lastV === -1) { this.composite(); this.overlay(); }
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#2b2118'; g.fillRect(0, 0, this.w, this.h);
    const sh = this.trauma * this.trauma * (this.prefs.shake ?? 0.6) * T.shakeMaxFrac * this.w * 1.6;
    const sx = sh ? Math.sin(this.time * 71) * sh : 0, sy = sh ? Math.cos(this.time * 53) * sh : 0;
    const z = this.cam.z * this.dpr;
    g.setTransform(z, 0, 0, z, (this.ox + sx) * this.dpr - this.cam.x * z, (this.oy + sy) * this.dpr - this.cam.y * z);
    g.imageSmoothingEnabled = true;
    const [l, t] = this.toWorld(0, 0), [r, bt] = this.toWorld(this.w, this.h);
    if (l < 0 || t < 0 || r > W || bt > H) {
      const ext = 60 * C;
      g.drawImage(this.back, -ext, -ext, W * C + ext * 2, H * C + ext * 2);
      g.fillStyle = 'rgba(20,10,5,.35)'; g.fillRect(-6, -2, W * C + 16, H * C + 16);
      g.fillStyle = '#2b1a12'; g.fillRect(-4, -4, W * C + 8, H * C + 8);
    }
    g.drawImage(this.comp, 0, 0, W * C, H * C);
    // px = one screen pixel in world units, for legible overlays
    const px = 1 / this.cam.z;
    this.px = px;
    const us = clamp(px * 0.9, 0.75, 1.7); // unit scale so sprites stay readable when zoomed out
    this.us = us;
    this.small = this.w < 600;
    this.ls = clamp(px, 0.6, 3.2) * (this.labelScale || (this.small ? 0.78 : 1));

    // water shimmer
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
    g.beginPath();
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4, rr_ = (k % 5) / 5;
      const x = (map.dam.x + Math.cos(a) * map.dam.rx * 0.7 * rr_) * C + Math.sin(this.time + k) * 4, y = (map.dam.y + Math.sin(a) * map.dam.ry * 0.6 * rr_) * C;
      const l = 4 + 4 * Math.sin(this.time * 1.5 + k * 1.7);
      if (l > 1) { g.moveTo(x - l, y); g.lineTo(x + l, y); }
    }
    g.stroke();

    if (this.pinkA > 0) { const [a, b, c, d] = this.pinkBox; g.globalAlpha = 0.66 * this.pinkA; g.drawImage(this.pink, a * 8, b * 8, c * 8, d * 8, a * C, b * C, c * C, d * C); g.globalAlpha = 1; }
    if (this.hasOver) { const [a, b, c, d] = this.ob; g.drawImage(this.over, a, b, c - a, d - b, a * C, b * C, (c - a) * C, (d - b) * C); }
    this.drawForecastEdge(g);

    // neighbour tint and borders
    for (const s of game.sides) {
      const x0 = s.k ? X1 * C : 0, bx = s.k ? X1 * C : X0 * C;
      const gr = g.createLinearGradient(s.k ? W * C : 0, 0, bx, 0);
      gr.addColorStop(0, 'rgba(30,22,40,.42)'); gr.addColorStop(1, 'rgba(30,22,40,.12)');
      g.fillStyle = gr; g.fillRect(x0, 0, T.flankCols * C, H * C);
      g.fillStyle = s.color; g.globalAlpha = 0.1; g.fillRect(x0, 0, T.flankCols * C, H * C); g.globalAlpha = 1;
      g.lineWidth = 3 * Math.max(1, px * 0.8); g.strokeStyle = 'rgba(0,0,0,.35)'; g.setLineDash([14, 10]);
      g.beginPath(); g.moveTo(bx + 2, 0); g.lineTo(bx + 2, H * C); g.stroke();
      g.strokeStyle = s.color; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx, H * C); g.stroke(); g.setLineDash([]);
    }

    this.drawGroundUi(g);

    // splats under units
    for (const s of this.splats) {
      const u = s.t / s.life;
      if (s.kind === 'burnoff') {
        // A ring of low flame creeping outward.
        const front = s.t / 1.1, gr = (0.4 + Math.min(1, front)) * T.burnRadiusCells * C * 1.2;
        g.globalAlpha = (1 - u) * 0.8; g.globalCompositeOperation = 'lighter';
        g.drawImage(glowSprite('rgba(255,120,30,.55)', 'fire').c, s.x * C - gr, s.y * C - gr, gr * 2, gr * 2);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        for (const i of s.cells) for (let q = 0; q < 3; q++) {
          const x = (i % W) + 0.15 + hash(i, 60 + q) * 0.7, y = (((i / W) | 0) + 0.2 + q * 0.3), d = Math.hypot(x - s.x, y - s.y) / T.burnRadiusCells;
          const l = (s.t - d * 1.1) / 0.9;
          if (l > 0 && l < 1) this.flame(g, x * C, y * C + 8, (17 + hash(i, 70 + q) * 9) * Math.sin(l * Math.PI), i * 3 + q);
        }
      } else {
        g.save(); g.translate(s.x * C, s.y * C); g.rotate(s.ang);
        const grow = 0.4 + 0.6 * (1 - (1 - Math.min(1, s.t * 3)) ** 3);
        let L = (s.len / 2) * C * 1.25 * grow;
        const Wd = (s.wid / 2) * C * 1.5 * grow;
        if (s.a && s.a.state === 'drop') {
          const reach = clamp(runPos(s.a), -s.len / 2 + 1, s.len / 2);
          g.translate(((reach - s.len / 2) / 2) * C, 0); L = ((reach + s.len / 2) / 2) * C * 1.25;
        }
        g.globalAlpha = (1 - u) ** 1.5 * (s.kind === 'retard' ? 0.7 : 0.55);
        g.drawImage(glowSprite(s.kind === 'retard' ? 'rgba(255,70,125,1)' : 'rgba(150,220,255,1)').c, -L, -Wd, L * 2, Wd * 2);
        g.globalAlpha *= 0.7;
        g.drawImage(glowSprite(s.kind === 'retard' ? 'rgba(255,170,195,1)' : 'rgba(240,250,255,1)').c, -L * 0.7, -Wd * 0.6, L * 1.4, Wd * 1.2);
        g.restore(); g.globalAlpha = 1;
      }
    }

    // buildings sorted by y, with flames interleaved cheaply: flames behind then in front
    const items = this.items || (this.items = []);
    items.length = 0;
    for (const h of game.homes) items.push(h);
    items.sort((a, b) => a.y - b.y);
    let shedDone = false;
    const bscale = 0.95 * clamp(us, 0.9, 1.35);
    for (const h of items) {
      if (!shedDone && h.y > map.shed.y) { this.drawShed(g, bscale); shedDone = true; }
      const sp = homeSprite(h.kind, h.v, h.lost);
      const w = sp.w * bscale, hh = sp.h * bscale;
      g.drawImage(sp.c, h.x * C - w / 2, h.y * C - hh * 0.62, w, hh);
    }
    if (!shedDone) this.drawShed(g, bscale);

    // standpipes
    for (const w of game.water) if (w.town !== undefined) {
      const x = w.x * C + 14, y = w.y * C - 6;
      circ(g, x, y, 7 * us, '#1f6fa8'); g.strokeStyle = '#fff'; g.lineWidth = 2 * us; g.stroke();
      this.dropIcon(g, x, y, 4 * us, '#fff');
    }

    this.drawFire(g);

    // home status
    for (const h of game.homes) {
      if (h.lost || h.side >= 0) continue;
      if (h.hp < 0.999 || h.threat > 0) {
        const x = h.x * C, y = h.y * C - 30 * bscale, w = 34 * us;
        g.fillStyle = 'rgba(20,10,5,.75)'; rr(g, x - w / 2 - 2, y - 2, w + 4, 8 * us, 3); g.fill();
        g.fillStyle = h.hp > 0.6 ? '#7ee08a' : h.hp > 0.3 ? '#ffc93c' : '#ff5a45';
        g.fillRect(x - w / 2, y, w * h.hp, 8 * us - 4);
        if (h.threat > 0 && Math.sin(this.time * 10) > -0.3) this.badge(g, x, y - 12 * us, '!', '#ff4b2b', us);
      }
    }

    this.drawUnits(g);

    // particles: smoke
    for (const p of this.parts) {
      const u = p.t / p.life;
      if (p.kind === 'puff') {
        const tone = PUFFS[p.col] || PUFFS.haze;
        g.globalAlpha = Math.min(1, u * 6) * (1 - u) * tone[1];
        const sp = puffSprite(tone[0]);
        g.drawImage(sp.c, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      } else {
        g.globalAlpha = 1 - u;
        g.fillStyle = p.col;
        const r = p.r * (1 - u * 0.6);
        if (r * this.cam.z > 2.5) { circ(g, p.x, p.y, r); g.fill(); }
        else g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
    }
    g.globalAlpha = 1;

    // embers
    for (const e of game.embers) {
      const u = e.t / T.emberFlightSec;
      const x = (e.x0 + (e.x1 - e.x0) * u) * C, y = (e.y0 + (e.y1 - e.y0) * u) * C - Math.sin(u * Math.PI) * 50;
      g.drawImage(glowSprite('rgba(255,170,60,.9)').c, x - 14, y - 14, 28, 28);
      circ(g, x, y, 3, '#fff2b0');
      g.strokeStyle = 'rgba(255,200,80,.8)'; g.lineWidth = 2; g.setLineDash([4, 4]);
      circ(g, e.x1 * C, e.y1 * C, 10 + (1 - u) * 10); g.stroke(); g.setLineDash([]);
    }

    // cloud shadows and wind
    if (!this.prefs.reduced && !this.low) {
      const cs = glowSprite('rgba(40,30,20,.5)', 'cloud');
      g.globalAlpha = 0.22;
      for (const c of this.clouds) g.drawImage(cs.c, c.x - c.r * 1.5, c.y - c.r, c.r * 3, c.r * 2);
      g.globalAlpha = 1;
      const wind = f.wind, L = (30 + wind.str * 50) * (1 + this.gust * 1.5);
      g.lineWidth = (1.6 + this.gust * 1.5) * Math.max(1, px); g.lineCap = 'round';
      for (const s of this.streaks) {
        g.strokeStyle = `rgba(255,255,255,${Math.sin(s.l * Math.PI) * Math.min(0.9, 0.18 + wind.str * 0.2 + this.gust * 0.5)})`;
        g.beginPath(); g.moveTo(s.x, s.y);
        g.quadraticCurveTo(s.x - wind.x * L * 0.5 - wind.y * 6, s.y - wind.y * L * 0.5 + wind.x * 6, s.x - wind.x * L, s.y - wind.y * L); g.stroke();
      }
    }

    this.drawAir(g);
    this.drawLabels(g);

    for (const r of this.rings) {
      const u = r.t / r.life, e = 1 - (1 - u) ** 3;
      g.globalAlpha = 1 - u; g.strokeStyle = r.col; g.lineWidth = 4 * (1 - u) * us + 1;
      circ(g, r.x, r.y, r.r * e * us + 2); g.stroke();
    }
    g.globalAlpha = 1;
    this.drawCursor(g);

    // screen-space grade
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const heat = game.phase === 'fire' ? f.rating / 3 : 0;
    this.heatV = (this.heatV || 0) + (heat - (this.heatV || 0)) * 0.03;
    if (this.freeCam) this.heatV = heat;
    if (this.heatV > 0.02) { g.fillStyle = `rgba(255,110,20,${this.heatV * 0.1})`; g.fillRect(0, 0, this.w, this.h); }
    if (!this.vig || this.vigW !== this.w || this.vigH !== this.h) {
      this.vig = g.createRadialGradient(this.w / 2, this.h / 2, Math.min(this.w, this.h) * 0.45, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      this.vig.addColorStop(0, 'rgba(40,15,0,0)'); this.vig.addColorStop(1, 'rgba(40,15,0,.38)');
      this.vigW = this.w; this.vigH = this.h;
    }
    g.fillStyle = this.vig; g.fillRect(0, 0, this.w, this.h);

    // Markers for fires burning outside the view.
    if (game.phase === 'fire' && !ui.hideLabels) for (const inc of game.liveIncidents()) {
      const [x, y] = this.toScreen(inc.mx, inc.my), i = this.inset;
      const x0 = i.l + 22, x1 = this.w - i.r - 22, y0 = i.t + 22, y1 = this.h - i.b - 22;
      if (x > x0 - 22 && x < x1 + 22 && y > y0 - 22 && y < y1 + 22) continue;
      const mx = clamp(x, x0, x1), my = clamp(y, y0, y1), r = 15 + Math.sin(this.time * 8) * 2;
      circ(g, mx, my, r, 'rgba(60,15,5,.85)'); g.strokeStyle = '#ffb02e'; g.lineWidth = 2.5; g.stroke();
      g.drawImage(flameSprite(((this.time * 9) | 0) % 6).c, mx - 8, my - 11, 16, 22);
    }
    // floating text in screen space
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const fl of this.floats) {
      const u = fl.t / fl.life;
      const [x, y] = this.toScreen(fl.x / C, fl.y / C);
      const pop = u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : u < 0.2 ? 1.15 - ((u - 0.12) / 0.08) * 0.15 : 1;
      const size = fl.size * pop * clamp(this.w / 1300, 0.75, 1.3);
      g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      g.font = `${size}px ${SLAB}`;
      const yy = y - 20 - u * 40 - fl.lift;
      const tw = g.measureText(fl.text).width / 2 + 6;
      const xx = clamp(x, tw, Math.max(tw, this.w - tw));
      g.strokeStyle = 'rgba(40,18,8,.9)'; g.lineWidth = 5; g.strokeText(fl.text, xx, yy);
      g.fillStyle = fl.col; g.fillText(fl.text, xx, yy);
    }
    g.globalAlpha = 1;
  }

  drawShed(g, s) {
    const m = this.game.map.shed, sp = homeSprite('shed', 0, false);
    const w = sp.w * s, h = sp.h * s, x = m.x * C - w / 2, y = m.y * C - h * 0.7;
    g.drawImage(sp.c, x, y, w, h);
    // flag shows the wind
    const fx = x + 81 * s, fy = y + 2, wind = this.game.fire.wind, dir = wind.x >= 0 ? 1 : -1;
    g.fillStyle = '#ffcf33'; g.beginPath(); g.moveTo(fx, fy);
    for (let k = 0; k <= 4; k++) g.lineTo(fx + dir * k * 4 * s, fy + Math.sin(this.time * 9 - k) * 1.5 * k * 0.5);
    for (let k = 4; k >= 0; k--) g.lineTo(fx + dir * k * 4 * s, fy + 9 * s + Math.sin(this.time * 9 - k) * 1.5 * k * 0.5);
    g.fill();
  }
  dropIcon(g, x, y, r, col) {
    g.fillStyle = col; g.beginPath(); g.moveTo(x, y - r * 1.3);
    g.quadraticCurveTo(x + r * 1.2, y, x + r * 0.8, y + r * 0.5); g.arc(x, y + r * 0.2, r * 0.85, 0.3, Math.PI - 0.3);
    g.quadraticCurveTo(x - r * 1.2, y, x, y - r * 1.3); g.fill();
  }
  badge(g, x, y, txt, col, s = 1) {
    circ(g, x, y, 9 * s, col); g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.stroke();
    g.fillStyle = '#fff'; g.font = `800 ${13 * s}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + 0.5 * s);
  }
  flame(g, x, y, size, i) {
    if (size < 1) return;
    const k = ((this.time * 10 + hash(i, 3) * 8) | 0) % 6;
    const sp = flameSprite(k);
    const w = size, h = size * 1.375 * (0.9 + 0.15 * Math.sin(this.time * 13 + i));
    g.drawImage(sp.c, x - w / 2, y - h * 0.9, w, h);
  }
  drawFire(g) {
    const f = this.game.fire;
    if (!f.burning.length && !this.ghosts.length) { this.wasLit = null; return; }
    const list = f.burning.filter(i => f.state[i] === S.BURN);
    this.wasLit = new Set(list);
    for (const q of this.ghosts) if (q.lit && f.state[q.i] === S.OUT) list.push(q.i);
    list.sort((a, b) => a - b);
    const glow = glowSprite('rgba(255,120,30,.55)', 'fire');
    const fl = 0.35 + 0.65 * (this.prefs.flash ?? 0.7);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.4 * fl;
    for (let k = 0; k < list.length; k += list.length > 200 ? 4 : 2) {
      const i = list[k], x = ((i % W) + 0.5) * C, y = (((i / W) | 0) + 0.5) * C, r = 46 + f.power[i] * 20;
      g.drawImage(glow.c, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const lean = f.wind.x * f.wind.str * 0.3;
    const m = g.getTransform();
    const dense = list.length > 220 || this.low ? 1 : this.cam.z > 1.6 && list.length < 160 ? 3 : 2;
    for (const i of list) {
      const life = f.life[i] / f.span[i];
      const weak = clamp(f.hp[i] / (0.55 + f.power[i] * 0.75), 0.35, 1);
      // Front-line cells blaze; the burnt-out interior just smoulders.
      const front = life > 0.55;
      if (!front && hash(i, 9) < 0.45) continue;
      const crowd = list.length > 150 ? 0.82 : 1;
      const base = (14 + f.power[i] * 11) * crowd * (front ? 1.1 : 0.45 + life) * (0.6 + 0.4 * weak);
      for (let q = 0; q < (front ? dense : 1); q++) {
        const x = ((i % W) + 0.15 + hash(i, 1 + q * 7) * 0.7) * C, y = (((i / W) | 0) + 0.4 + (q / dense) * 0.8 + hash(i, 5 + q) * 0.3) * C;
        const size = base * (0.75 + hash(i, 2 + q * 3) * 0.5) * (q ? 0.8 : 1.1);
        const sp = flameSprite(((this.time * 9 + hash(i, 3 + q) * 8) | 0) % 6);
        const h = size * 1.35 * (0.9 + 0.14 * Math.sin(this.time * 11 + i * 1.3 + q * 2));
        g.setTransform(m.a, m.b, m.c - lean * m.a, m.d, m.e + x * m.a, m.f + y * m.d);
        g.drawImage(sp.c, -size * 0.6, -h * 0.92, size * 1.2, h);
      }
    }
    g.setTransform(m);
  }
  drawForecastEdge(g) {
    const game = this.game, f = game.fire;
    if (game.phase !== 'fire' || !T.feel.forecast || this.prefs.forecast === false) return;
    // Outline of where the front will be in a few seconds.
    if (this.edge) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(90,30,0,.45)'; g.lineWidth = 5; g.stroke(this.edge);
      g.strokeStyle = `rgba(255,226,120,${0.75 + Math.sin(this.time * 5) * 0.2})`; g.lineWidth = 2.5; g.setLineDash([8, 8]); g.lineDashOffset = -this.time * 8; g.stroke(this.edge); g.setLineDash([]); g.lineDashOffset = 0;
    }
    // Chevrons marching downwind from each head fire.
    for (const inc of game.liveIncidents()) {
      if (inc.mine < 4) continue;
      let head = -1, hv = -1e9;
      for (const i of f.burning) if (f.owner[i] === inc.id && f.state[i] === S.BURN) {
        const v = (i % W) * f.wind.x + ((i / W) | 0) * f.wind.y;
        if (v > hv) { hv = v; head = i; }
      }
      if (head < 0) continue;
      const hx = ((head % W) + 0.5) * C, hy = (((head / W) | 0) + 0.5) * C;
      g.save(); g.translate(hx, hy); g.rotate(f.wind.angle); g.scale(this.us, this.us);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let k = 0; k < 3; k++) {
        const u = (this.time * 0.9 + k / 3) % 1, x = 22 + u * 60;
        g.globalAlpha = Math.sin(u * Math.PI) * 0.95;
        g.beginPath(); g.moveTo(x - 7, -10); g.lineTo(x + 3, 0); g.lineTo(x - 7, 10);
        g.strokeStyle = 'rgba(80,20,0,.6)'; g.lineWidth = 7; g.stroke();
        g.strokeStyle = '#ffd34d'; g.lineWidth = 3.5; g.stroke();
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  drawGroundUi(g) {
    const game = this.game, ui = this.ui, map = game.map, us = this.us;
    // dozer queue
    if (game.dozer.queue.length) {
      g.fillStyle = 'rgba(255,210,80,.5)'; g.beginPath();
      for (const i of game.dozer.queue) { const x = ((i % W) + 0.5) * C, y = (((i / W) | 0) + 0.5) * C; g.moveTo(x + C * 0.6, y); g.arc(x, y, C * 0.6, 0, TAU); }
      g.fill();
    }
    if (game.phase === 'prep') {
      // forecast hotspots
      const p = game.plan;
      p.spots.forEach((s, k) => {
        const h = map.hotspots[s], x = h.x * C, y = h.y * C;
        const pulse = (this.time * 0.7 + k * 0.3) % 1;
        g.fillStyle = 'rgba(255,90,40,.16)'; circ(g, x, y, 3.4 * C); g.fill();
        g.strokeStyle = 'rgba(255,240,220,.9)'; g.lineWidth = 2.5 * us; g.setLineDash([8 * us, 7 * us]); g.lineDashOffset = -this.time * 10;
        circ(g, x, y, 3.4 * C); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
        g.globalAlpha = 1 - pulse; g.strokeStyle = '#ff6a3a'; circ(g, x, y, (1 + pulse * 2.4) * C); g.stroke(); g.globalAlpha = 1;
        // projected run
        g.save(); g.translate(x, y); g.rotate(p.wind.angle);
        g.fillStyle = 'rgba(255,120,40,.22)';
        g.beginPath(); g.ellipse(4 * C, 0, 5.5 * C, 2.2 * C, 0, 0, TAU); g.fill();
        g.restore();
      });
      if (ui.tool === 'trail' || ui.access) {
        if (ui.accessField) {
          g.globalAlpha = 0.55; g.drawImage(ui.accessField, 0, 0, W * C, H * C); g.globalAlpha = 1;
        }
      }
      if (ui.tool === 'trail') for (const t of map.trails) {
        const col = ['#ff5a45', '#ffc93c', '#6fe08a'][t.cond];
        const hov = ui.hoverTrail === t.id;
        smooth(g, t.path); g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = 'rgba(30,15,5,.55)'; g.lineWidth = (hov ? 15 : 11) * us; g.stroke();
        g.strokeStyle = col; g.lineWidth = (hov ? 9 : 6) * us;
        g.setLineDash(t.cond === 0 ? [3 * us, 11 * us] : t.cond === 1 ? [14 * us, 10 * us] : []);
        g.stroke(); g.setLineDash([]);
      }
    }
    // routes
    if (game.phase === 'fire') for (const t of game.tankers) {
      if (!t.path.length || t.state === 'away') continue;
      g.beginPath(); g.moveTo(t.x * C, t.y * C);
      for (const c of t.path) g.lineTo(((c % W) + 0.5) * C, (((c / W) | 0) + 0.5) * C);
      g.lineJoin = 'round';
      g.strokeStyle = t.state === 'drive' ? 'rgba(140,230,255,.85)' : 'rgba(255,255,255,.35)';
      g.lineWidth = 3 * us; g.setLineDash([2 * us, 8 * us]); g.lineCap = 'round'; g.lineDashOffset = -this.time * 30; g.stroke();
      g.setLineDash([]); g.lineDashOffset = 0;
      if (t.state === 'drive' && t.goal) {
        g.strokeStyle = 'rgba(140,230,255,.9)'; g.lineWidth = 2.5 * us;
        circ(g, t.goal.x * C, t.goal.y * C, 9 * us); g.stroke();
        circ(g, t.goal.x * C, t.goal.y * C, 3 * us, '#8ce6ff');
      }
    }
    for (const a of [...game.fleet, ...(game.visitors || [])]) {
      if (a.state !== 'inbound' || !a.target || ui.hideLabels) continue;
      this.drawFootprint(g, a.kind, a.target.x, a.target.y, a.target.ang, 0.8);
    }
  }
  drawFootprint(g, kind, x, y, ang, alpha = 1) {
    const s = AIRCRAFT[kind];
    g.save(); g.translate(x * C, y * C); g.rotate(ang); g.globalAlpha = alpha;
    if (s.retard) rr(g, (-s.len / 2) * C, (-s.wid / 2) * C, s.len * C, s.wid * C, (s.wid / 2) * C * 0.8);
    else ell(g, 0, 0, (s.len / 2) * C, (s.wid / 2) * C);
    g.fillStyle = s.retard ? 'rgba(255,80,130,.28)' : 'rgba(90,190,255,.3)'; g.fill();
    g.strokeStyle = s.retard ? '#ffc2d2' : '#d5f1ff'; g.lineWidth = 2.5 * this.us; g.setLineDash([9, 7]); g.lineDashOffset = -this.time * 25; g.stroke();
    g.setLineDash([]); g.restore();
  }

  drawUnits(g) {
    const game = this.game, us = this.us, ui = this.ui;
    // Neighbours' crews at work in their own strip.
    if (game.phase === 'fire') for (const s of game.sides) {
      if (!(s.hoseT > 0) || s.hose === undefined) { s.vis = null; continue; }
      const tx = ((s.hose % W) + 0.5) * C, ty = (((s.hose / W) | 0) + 0.5) * C;
      const hx = tx + (s.k ? 1 : -1) * 2.6 * C, hy = ty + 1.2 * C;
      if (!s.vis) s.vis = [hx, hy];
      s.vis[0] += (hx - s.vis[0]) * 0.08; s.vis[1] += (hy - s.vis[1]) * 0.08;
      const [x, y] = s.vis;
      g.strokeStyle = 'rgba(150,215,255,.7)'; g.lineWidth = 4 * us; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + tx) / 2, Math.min(y, ty) - 24, tx, ty); g.stroke();
      this.vehicle(g, truckSprite(s.color), x / C, y / C, s.k ? Math.PI : 0, 0.8 * us);
    }
    const d = game.dozer;
    if (d.queue.length) this.vehicle(g, dozerSprite(), d.x, d.y, d.face, 0.85 * us);
    for (const t of game.tankers) {
      if (t.state === 'away' || t.state === 'off') continue;
      if (game.phase !== 'fire' && !t.vol) continue;
      const x = t.x * C, y = t.y * C;
      // hoses
      for (const i of t.spray) {
        const tx = ((i % W) + 0.5) * C, ty = (((i / W) | 0) + 0.5) * C;
        const mx = (x + tx) / 2, my = (y + ty) / 2 - 26;
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(120,200,255,.55)'; g.lineWidth = 6 * us;
        g.beginPath(); g.moveTo(x, y - 4); g.quadraticCurveTo(mx, my, tx, ty); g.stroke();
        g.strokeStyle = '#f0fbff'; g.lineWidth = 2.5 * us; g.setLineDash([7, 9]); g.lineDashOffset = -this.time * 90;
        g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
        circ(g, tx, ty, (5 + Math.sin(this.time * 20 + i) * 2) * us, 'rgba(220,245,255,.7)');
      }
      if (ui.pick === t.id) {
        g.fillStyle = 'rgba(140,230,255,.13)'; circ(g, x, y, T.hoseCells * game.skill(t).reach * C); g.fill();
        g.strokeStyle = '#8ce6ff'; g.lineWidth = 3 * us; circ(g, x, y, 22 * us); g.stroke();
      }
      const sc = (game.phase === 'fire' ? 0.95 : 0.7) * us;
      this.vehicle(g, truckSprite(t.guest ? t.guest.color : '#d9302a'), t.x, t.y, t.face, sc);
      if (game.phase === 'fire' && t.state !== 'idle') {
        const on = Math.sin(this.time * 16 + t.id) > 0;
        const fl = this.prefs.flash ?? 0.7;
        if (fl > 0) {
          g.globalAlpha = 0.8 * fl;
          g.drawImage(glowSprite(on ? 'rgba(255,40,40,.9)' : 'rgba(50,120,255,.9)').c, x - 22 * us, y - 22 * us, 44 * us, 44 * us);
          g.globalAlpha = 1;
        }
        circ(g, x, y, 3.5 * us, on ? '#ff5040' : '#4d8dff');
        // water gauge
        const w = 30 * us, by = y - 22 * us;
        g.fillStyle = 'rgba(10,20,30,.75)'; rr(g, x - w / 2 - 1.5, by - 1.5, w + 3, 7 * us, 3); g.fill();
        g.fillStyle = t.water < 0.25 ? '#ffb02e' : '#5cc8ff'; g.fillRect(x - w / 2, by, w * t.water, 7 * us - 3);
      }
    }
  }
  vehicle(g, sp, x, y, face, s) {
    g.save(); g.translate(x * C, y * C); g.rotate(face); g.scale(s, s);
    g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h); g.restore();
  }
  drawAir(g) {
    const game = this.game, us = clamp(this.us, 0.9, 1.4);
    for (const a of [...game.fleet, ...(game.visitors || [])]) {
      const sp = craftSprite(a.kind, a.visitor?.color);
      const base = (a.kind === 'herc' ? 0.95 : 0.85) * us * (a.alt > 0 ? 1 + a.alt * 0.35 : 0.8);
      const lift = a.alt * 46;
      const x = a.x * C, y = a.y * C;
      if (a.state === 'drop') {
        // The stream leaving the belly; particles carry the rest to the ground.
        const s = AIRCRAFT[a.kind], u = a.t / a.dur;
        const on = s.scoop ? Math.sin(clamp(u, 0, 1) * Math.PI) : clamp((s.len / 2 + 1 - Math.abs(runPos(a))) / 1.5, 0, 1);
        if (on > 0) {
          const puff = puffSprite(s.retard ? PUFFS.pink[0] : PUFFS.mist[0]);
          const bx = s.scoop ? 0 : -Math.cos(a.face), by = s.scoop ? 0 : -Math.sin(a.face);
          g.globalAlpha = 0.9 * Math.min(1, on * 1.6);
          for (let k = 0; k < 8; k++) {
            const q = k / 7, r = (10 + q * s.wid * C * 0.4) * (0.6 + on * 0.5);
            const wob = Math.sin(this.time * 30 + k * 2) * 2.5;
            g.drawImage(puff.c, x + bx * (8 + q * 40) + wob - r, y - lift * (1 - q) + by * (8 + q * 40) - r, r * 2, r * 2);
          }
          g.globalAlpha = 1;
        }
      }
      if (a.alt > 0.02) {
        g.save(); g.translate(x + lift * 0.5, y + lift * 0.35); g.rotate(a.face); g.scale(base * 0.8, base * 0.8);
        g.drawImage(shadowOf(sp, a.kind).c, -sp.w / 2, -sp.h / 2, sp.w, sp.h); g.restore();
      }
      g.save(); g.translate(x, y - lift); g.rotate(a.face); g.scale(base, base);
      g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
      if (a.kind === 'heli') {
        const spin = a.state === 'ready' && a.alt === 0 ? 0.5 : this.time * 30;
        if (a.alt > 0) circ(g, 3, 0, 28, 'rgba(255,255,255,.18)');
        g.strokeStyle = '#333'; g.lineWidth = 3;
        g.beginPath();
        for (let k = 0; k < 2; k++) { const an = spin + k * Math.PI / 2; g.moveTo(3 - Math.cos(an) * 28, -Math.sin(an) * 28); g.lineTo(3 + Math.cos(an) * 28, Math.sin(an) * 28); }
        g.stroke();
      }
      g.restore();
      if (a.visitor && a.state !== 'out') this.tag(g, x, y - lift - 50 * us, a.visitor.name, a.visitor.color);
    }
  }
  tag(g, x, y, text, bg = 'rgba(35,22,14,.82)', fg = '#fff', size = 13) {
    const s = this.ls;
    g.font = `800 ${size * s}px ${FONT}`;
    const w = g.measureText(text).width + 14 * s, h = (size + 8) * s;
    g.fillStyle = bg; rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fill();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5 * s);
    return w;
  }
  drawLabels(g) {
    const game = this.game, map = game.map, ui = this.ui;
    if (ui.hideLabels) return;
    const s = this.ls;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const t of map.towns) {
      const y = (t.id === 0 ? t.y + t.ry + 1.3 : t.y + t.ry + 1.1) * C;
      g.font = `${15 * s}px ${SLAB}`;
      g.strokeStyle = 'rgba(45,25,10,.75)'; g.lineWidth = 4 * s; g.strokeText(t.name, t.x * C, y);
      g.fillStyle = '#fff6df'; g.fillText(t.name, t.x * C, y);
    }
    g.font = `italic 700 ${12 * s}px ${FONT}`; g.fillStyle = 'rgba(235,250,255,.9)';
    g.fillText('Pelican Dam', map.dam.x * C, map.dam.y * C);

    for (const sd of game.sides) {
      const x = (sd.k ? X1 + T.flankCols / 2 : T.flankCols / 2) * C;
      // keep the label on screen when zoomed
      const [l] = this.toWorld(this.inset.l, 0), [r] = this.toWorld(this.w - this.inset.r, 0);
      let lx = x, y = 19 * C;
      if (this.small || (sd.k ? r < X1 + 6 : l > X0 - 6)) {
        // Flank mostly off screen: pin the name inside the top corners instead.
        if (!sd.live && !(sd.ask > 0) && this.small) continue;
        lx = sd.k ? Math.min(r, X1 + 4) * C - 75 * s : Math.max(l, X0 - 4) * C + 75 * s;
        y = Math.max(this.toWorld(0, this.inset.t)[1], 0) * C + (this.small ? 80 : 90) * s + 20;
      } else {
        if (!sd.k) lx = Math.max(x, l * C + 70 * s); else lx = Math.min(x, r * C - 70 * s);
      }
      this.tag(g, lx, y, (sd.live ? '\u25cf ' : '') + sd.name, sd.color, '#1b1420', 14);
      const sub = sd.live ? sd.short || 'Live neighbour' : sd.boss;
      g.font = `700 ${12 * s}px ${FONT}`; g.strokeStyle = 'rgba(20,10,20,.8)'; g.lineWidth = 3.5 * s;
      g.strokeText(sub, lx, y + 20 * s); g.fillStyle = '#fff'; g.fillText(sub, lx, y + 20 * s);
      if (sd.ask > 0 && game.phase === 'fire') {
        const b = Math.sin(this.time * 8) * 3 * s;
        this.tag(g, lx, y + (y === 19 * C ? -28 : 44) * s + b, 'Needs a hand!', '#ffcf33', '#3a1c00', 14);
      }
    }
    if (game.phase === 'prep') {
      if (ui.tool === 'trail') {
        for (const t of map.trails) {
          const price = game.trailPrice(t);
          const [mx, my] = t.path[Math.floor(t.path.length * (t.id === 3 ? 0.35 : t.id === 1 ? 0.4 : 0.5))];
          this.tag(g, mx * C, my * C, price ? `${t.cond ? '\u25b2' : '\u2716'} $${price}` : '\u2714 Graded', ['#c8321f', '#e0a100', '#2f8a4a'][t.cond], t.cond === 1 ? '#2a1a00' : '#fff', 12);
        }
      } else {
        for (const sp of game.plan.spots) {
          const h = map.hotspots[sp];
          this.flame(g, h.x * C, h.y * C + 10 * s, 20 * s, sp);
          if (this.small) continue;
          g.font = `800 ${12 * s}px ${FONT}`; g.textAlign = 'center';
          g.strokeStyle = 'rgba(60,20,5,.85)'; g.lineWidth = 3.5 * s; g.strokeText(h.name, h.x * C, h.y * C + 22 * s);
          g.fillStyle = '#ffe2b8'; g.fillText(h.name, h.x * C, h.y * C + 22 * s);
        }
      }
    }
    if (game.phase === 'fire') {
      for (const t of game.tankers) {
        if (t.state === 'idle' || t.state === 'off' || t.state === 'away' || t.state === 'return') continue;
        const v = game.vol(t.vol);
        const name = t.guest ? t.guest.name : v ? game.info(v).call : '';
        this.tag(g, t.x * C, t.y * C + 24 * this.us, t.state === 'toWater' || t.state === 'refill' ? `${name} \u00b7 refill` : name, t.guest ? t.guest.color : 'rgba(120,20,15,.85)', t.guest ? '#1b1420' : '#fff', 11);
      }
      if (game.alert && !game.alert.active) {
        const a = game.alert, b = 1 + Math.sin(this.time * 10) * 0.08;
        g.save(); g.translate(a.x * C, a.y * C); g.scale(s * b, s * b);
        circ(g, 0, 0, 20, '#ff2e93'); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
        g.fillStyle = '#fff'; g.font = `22px ${SLAB}`; g.fillText('?', 0, 1);
        g.restore();
        this.tag(g, a.x * C, a.y * C + 34 * s, `Suspect! ${Math.ceil(a.t)}s`, '#ff2e93', '#fff', 13);
      }
    }
  }
  drawCursor(g) {
    const ui = this.ui, game = this.game, us = this.us;
    if (ui.stroke && ui.stroke.length) {
      const ok = ui.strokeOk !== false;
      smooth(g, ui.stroke); g.lineCap = g.lineJoin = 'round';
      if (ui.strokeCells?.length) { g.strokeStyle = ok ? 'rgba(214,130,70,.75)' : 'rgba(255,60,40,.6)'; g.lineWidth = C; g.stroke(); }
      g.strokeStyle = ok ? '#fff3d6' : '#ffb0a0'; g.lineWidth = 3 * us; g.setLineDash([8 * us, 6 * us]); g.stroke(); g.setLineDash([]);
      const e = ui.stroke[ui.stroke.length - 1];
      if (ui.strokeLabel) this.tag(g, e[0] * C, e[1] * C - 44 * this.ls, ui.strokeLabel, ok ? '#3a2414' : '#b3221c', '#fff', 14);
    }
    const c = ui.cursor;
    if (!c) return;
    const [x, y] = c;
    if (ui.tool === 'burn' && ui.preview) {
      g.fillStyle = 'rgba(255,150,50,.35)'; g.beginPath();
      for (const i of ui.preview.cells) { const qx = ((i % W) + 0.5) * C, qy = (((i / W) | 0) + 0.5) * C; g.moveTo(qx + C * 0.72, qy); g.arc(qx, qy, C * 0.72, 0, TAU); }
      g.fill();
      g.strokeStyle = '#ffd9a0'; g.lineWidth = 2.5 * us; g.setLineDash([6 * us, 5 * us]); circ(g, x * C, y * C, T.burnRadiusCells * C); g.stroke(); g.setLineDash([]);
      if (ui.previewLabel) this.tag(g, x * C, (y - T.burnRadiusCells) * C - 14 * us, ui.previewLabel, '#3a2414', '#fff', 13);
    } else if (ui.tool === 'air' && ui.dropKind) {
      const p = ui.dropAt || c;
      this.drawFootprint(g, ui.dropKind, p[0], p[1], ui.dropAng ?? game.dropAngle());
      g.strokeStyle = '#fff'; g.lineWidth = 2 * us; g.beginPath();
      g.moveTo(p[0] * C - 8 * us, p[1] * C); g.lineTo(p[0] * C + 8 * us, p[1] * C); g.moveTo(p[0] * C, p[1] * C - 8 * us); g.lineTo(p[0] * C, p[1] * C + 8 * us); g.stroke();
    } else if (ui.tool === 'crew' && game.phase === 'fire') {
      const snapped = ui.snap;
      const [qx, qy] = snapped || c;
      g.strokeStyle = snapped ? '#8ce6ff' : 'rgba(255,255,255,.7)'; g.lineWidth = 2.5 * us;
      circ(g, qx * C, qy * C, (snapped ? 16 : 10) * us); g.stroke();
      if (snapped) { g.fillStyle = 'rgba(140,230,255,.10)'; circ(g, qx * C, qy * C, T.hoseCells * C); g.fill(); }
    }
    if (ui.kbd) {
      g.strokeStyle = '#000'; g.lineWidth = 5 * us; circ(g, x * C, y * C, 12 * us); g.stroke();
      g.strokeStyle = '#ffe14d'; g.lineWidth = 2.5 * us; circ(g, x * C, y * C, 12 * us); g.stroke();
    }
  }
}

const laid = new WeakMap();
const spans = new WeakMap();
function crossings(map) {
  if (spans.has(map)) return spans.get(map);
  const out = [];
  const wet = ([x, y]) => { const X = Math.floor(x), Y = Math.floor(y); return X >= 0 && Y >= 0 && X < W && Y < H && map.orig[Y * W + X] === G.WATER; };
  for (const t of map.trails) {
    const P = t.path, on = P.map(wet);
    for (let i = 0; i < P.length; i++) {
      if (!on[i]) continue;
      let j = i; while (j + 1 < P.length && (on[j + 1] || on[j + 2] || on[j + 3])) j++;
      let a = i, b = j;
      while (a > 0 && Math.hypot(P[a][0] - P[i][0], P[a][1] - P[i][1]) < 0.6) a--;
      while (b < P.length - 1 && Math.hypot(P[b][0] - P[j][0], P[b][1] - P[j][1]) < 0.6) b++;
      if (b > a) out.push(P.slice(a, b + 1));
      i = j;
    }
  }
  spans.set(map, out);
  return out;
}
// Signed distance of a craft along its drop run, in cells.
const runPos = a => (a.x - a.target.x) * Math.cos(a.target.ang) + (a.y - a.target.y) * Math.sin(a.target.ang);
const PUFFS = {
  smoke: ['rgba(70,60,58,.9)', 0.6], haze: ['rgba(150,140,130,.8)', 0.5], steam: ['rgba(245,250,255,.9)', 0.8], mist: ['rgba(190,230,255,.9)', 0.6],
  dust: ['rgba(205,160,110,.8)', 0.6], pink: ['rgba(255,110,155,.9)', 0.6],
};
const shadows = {};
function shadowOf(sp, kind) {
  if (!shadows[kind]) {
    const c = mk(sp.c.width, sp.c.height), g = c.getContext('2d');
    g.drawImage(sp.c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(20,10,0,.28)'; g.fillRect(0, 0, c.width, c.height);
    shadows[kind] = { c };
  }
  return shadows[kind];
}

// Marching-squares isoline of the arrival-time field.
function contour(fc, iso) {
  const p = new Path2D(), segs = [];
  // Blur the inside/outside mask so the outline reads as one smooth front.
  const m = new Float32Array(N), cap = iso * 1.6;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += Math.min(fc[(y + j) * W + x + i], cap) * (i || j ? 1 : 2);
    m[y * W + x] = s / 10;
  }
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (!x || !y || x === W - 1 || y === H - 1) m[i] = Math.min(fc[i], cap); }
  const v = (x, y) => m[y * W + x];
  const at = (x0, y0, x1, y1) => { const a = v(x0, y0), b = v(x1, y1), t = clamp((iso - a) / (b - a || 1), 0, 1); return [(x0 + (x1 - x0) * t + 0.5) * C, (y0 + (y1 - y0) * t + 0.5) * C]; };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const k = (v(x, y) < iso ? 8 : 0) | (v(x + 1, y) < iso ? 4 : 0) | (v(x + 1, y + 1) < iso ? 2 : 0) | (v(x, y + 1) < iso ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const key = e => e === 't' ? (y * W + x) * 2 : e === 'b' ? ((y + 1) * W + x) * 2 : e === 'l' ? (y * W + x) * 2 + 1 : (y * W + x + 1) * 2 + 1;
    const E = { t: () => at(x, y, x + 1, y), r: () => at(x + 1, y, x + 1, y + 1), b: () => at(x, y + 1, x + 1, y + 1), l: () => at(x, y, x, y + 1) };
    for (const [m, n] of SEGS[k]) segs.push([key(m), key(n), E[m](), E[n]()]);
  }
  // Chain segments into runs so the dash pattern flows along the outline.
  const ends = new Map();
  segs.forEach((s, i) => { for (const e of [s[0], s[1]]) { const l = ends.get(e); if (l) l.push(i); else ends.set(e, [i]); } });
  const used = new Uint8Array(segs.length);
  const walk = (e) => {
    for (;;) {
      const i = ends.get(e).find(j => !used[j]);
      if (i === undefined) return;
      used[i] = 1;
      const s = segs[i], fwd = s[0] === e;
      p.lineTo(...(fwd ? s[3] : s[2])); e = fwd ? s[1] : s[0];
    }
  };
  const start = (i, rev) => { used[i] = 1; const s = segs[i]; p.moveTo(...s[rev ? 3 : 2]); p.lineTo(...s[rev ? 2 : 3]); walk(s[rev ? 0 : 1]); };
  segs.forEach((s, i) => { if (used[i]) return; if (ends.get(s[0]).length === 1) start(i, false); else if (ends.get(s[1]).length === 1) start(i, true); });
  segs.forEach((s, i) => { if (!used[i]) start(i, false); });
  return p;
}
const SEGS = { 1: ['lb'], 2: ['br'], 3: ['lr'], 4: ['tr'], 5: ['tl', 'br'], 6: ['tb'], 7: ['tl'], 8: ['tl'], 9: ['tb'], 10: ['tr', 'lb'], 11: ['tr'], 12: ['lr'], 13: ['br'], 14: ['lb'] };
