// The living stage behind the fingerboard: venue, band, soloists, crowd, pyro.
import { VENUES, venueArt, VW, VH, FLOOR } from './venues.js';
import { Player, drawDrummer, drawBandmate } from './cast.js';
import { Fx } from './fx.js';
import { T, FEEL } from './tuning.js';
import { clamp, damp, rgba, glow, beam, circle, rng, mix, canvas } from './paint.js';

// Where soloists stand, in venue space. Slot 0 is the local player.
const MARKS = {
  solo: [[250, 830, 1.2]],
  wide: [[200, 850, 1.08], [1330, 850, 1.0], [420, 730, 0.74], [1180, 720, 0.72]],
  line: [[800, 800, 1.05], [480, 770, 0.9], [1130, 770, 0.9], [190, 740, 0.78]],
  hero: [[1080, 850, 1.45]],
  tall: [[800, 800, 1.2], [560, 760, 0.9], [1040, 760, 0.9], [330, 740, 0.8]],
};

// Drum riser first, then two bandmates.
const BAND = {
  solo: [[1290, 700, 0.8], [1080, 690, 0.56], [1500, 730, 0.62]],
  hero: [[520, 690, 0.72], [250, 730, 0.66], [1440, 720, 0.62]],
  line: [[800, 668, 0.55]],
  tall: [[800, 668, 0.6], [470, 690, 0.55], [1130, 690, 0.55]],
};

export class Stage {
  constructor(seed = 3) {
    this.fx = new Fx(seed); this.r = rng(seed + 11);
    this.S = { t: 0, beat: 0, pulse: 0, energy: 0.3, bolt: 0, boltId: 0, spin: 0 };
    this.venue = 0; this.cast = []; this.marks = 'solo'; this.hype = 0.5; this.hypeS = 0.5; this.power = 0; this.powerS = 0;
    this.cam = { x: 800, y: 450, z: 1 }; this.camT = { x: 800, y: 450, z: 1 }; this.camLock = null;
    this.trauma = 0; this.shake = 1; this.flashAmt = 1; this.motion = 1; this.quality = 1;
    this.wash = 0; this.washCol = '#ffffff'; this.lastBolt = -9; this.pyro = []; this.dark = 0; this.darkS = 0;
    const r = rng(5);
    this.crowd = [0, 1, 2].map(row => Array.from({ length: 34 - row * 6 }, (_, i) => ({ x: (i + r() * 0.8) / (34 - row * 6) * (VW + 200) - 100, h: r(), p: r() * 6.28, arm: r(), w: 0.85 + r() * 0.3, stick: r() < 0.18 })));
    this.energyT = 0.3; this.bump = 0;
  }
  setVenue(i) { this.venue = ((i % VENUES.length) + VENUES.length) % VENUES.length; this.fx.clear(); this.pyro = []; this.art = venueArt(this.venue, this.quality < 1 ? 0.6 : 1); }
  get V() { return VENUES[this.venue]; }
  setCast(looks, marks = 'solo') {
    this.marks = marks;
    this.cast = looks.map((l, i) => { const old = this.cast[i]; const p = old && old.lookI === l ? old : new Player(l, i * 1.3 + 0.5); p.lookI = l; return p; });
  }
  mark(i) { const m = MARKS[this.marks] || MARKS.solo; return m[i % m.length]; }

  addTrauma(v) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + v); }
  flash(col, a = 0.5) { if (!FEEL.flash) return; if (this.S.t - (this.lastFlash ?? -9) < 1 / T.maxFlashHz) return; this.lastFlash = this.S.t; this.washCol = col; this.wash = a; }
  lightning() { if (this.S.t - this.lastBolt < 2.5 || this.flashAmt <= 0) return; this.lastBolt = this.S.t; this.S.bolt = 1; this.S.boltId++; }
  // Columns of fire or sparks along the front of the stage.
  fireworks(n = 6, kind = 'fire', power = 1) {
    if (!FEEL.particles) return;
    for (let i = 0; i < n; i++) this.pyro.push({ x: 150 + (1300 / Math.max(1, n - 1)) * i, y: FLOOR + 10, at: this.S.t + (i % 2) * 0.12 + Math.abs(i - n / 2) * 0.03, dur: 0.7 * power, kind });
  }
  confetti(n = 120) {
    if (!FEEL.particles) return;
    const cols = [this.V.key, this.V.alt, '#ffd45e', '#ffffff', '#5ad1ff'];
    for (let i = 0; i < n * this.quality; i++) this.fx.add({ x: this.r() * VW, y: -20 - this.r() * 300, vx: (this.r() - 0.5) * 100, vy: 150 + this.r() * 150, life: 4 + this.r() * 2, size: 5 + this.r() * 4, col: cols[i % 5], g: 20, drag: 0.4, kind: 'confetti', rot: this.r() * 6, vr: (this.r() - 0.5) * 8, sway: 60 });
  }
  notesFrom(i, col, n = 1) {
    const p = this.cast[i]; if (!p || p.wx === undefined || !FEEL.particles) return;
    for (let k = 0; k < n; k++) this.fx.add({ x: p.wx, y: p.wy, vx: (this.r() - 0.3) * 160, vy: -120 - this.r() * 120, life: 1.4, size: 9 + this.r() * 6, col, g: -20, drag: 1, kind: 'note', rot: this.r() * 6, vr: 0, sway: 50 });
  }

  update(dt, beat, spb) {
    const S = this.S; S.t += dt; S.beat = beat;
    S.pulse = Math.exp(-(((beat % 1) + 1) % 1) * 5);
    S.energy = damp(S.energy, clamp(this.energyT + this.powerS * 0.3), 2.5, dt);
    S.bolt = Math.max(0, S.bolt - dt * 2.5); S.spin += dt * (0.05 + this.powerS * 0.8);
    this.hypeS = damp(this.hypeS, this.hype, 2, dt); this.powerS = damp(this.powerS, this.power, 5, dt); this.darkS = damp(this.darkS, this.dark, 4, dt);
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt); this.wash = damp(this.wash, 0, 5, dt); this.bump = damp(this.bump, 0, 6, dt);
    for (const p of this.cast) { p.power = this.power || p.ownPower || 0; p.update(dt, beat, S.energy); }
    // unhurried camera drift
    if (!this.camLock) {
      const m = this.motion, c = this.camT;
      const tx = c.x + Math.sin(S.t * 0.13) * 40 * m, ty = c.y + Math.sin(S.t * 0.21) * 10 * m, tz = c.z * (1 + (0.02 * Math.sin(S.t * 0.17) + this.powerS * 0.03) * m);
      this.cam.x = damp(this.cam.x, tx, 1.5, dt); this.cam.y = damp(this.cam.y, ty, 1.5, dt); this.cam.z = damp(this.cam.z, tz, 1.5, dt);
    } else Object.assign(this.cam, this.camLock);
    for (const f of this.pyro) {
      const age = S.t - f.at; if (age < 0 || age > f.dur) continue;
      const n = Math.ceil(dt * 50 * this.quality);
      for (let i = 0; i < n; i++) {
        if (f.kind === 'fire') this.fx.add({ x: f.x + (this.r() - 0.5) * 20, y: f.y, vx: (this.r() - 0.5) * 90, vy: -700 - this.r() * 500, life: 0.45 + this.r() * 0.3, size: 34 + this.r() * 26, col: this.venue === 3 ? (f.x < 800 ? '#ff3ec8' : '#30c0ff') : '#ff5a1a', g: -200, drag: 2.2, kind: 'fire' });
        else this.fx.add({ x: f.x, y: f.y, vx: (this.r() - 0.5) * 260, vy: -600 - this.r() * 600, life: 0.6 + this.r() * 0.5, size: 3.5, col: this.r() < 0.5 ? '#ffe9a0' : '#ffb040', g: 900, drag: 0.8, kind: 'spark' });
      }
    }
    this.pyro = this.pyro.filter(f => S.t - f.at < f.dur);
    if (this.powerS > 0.5 && FEEL.particles) for (const p of this.cast) if (p.wx !== undefined && this.r() < dt * 40) this.fx.add({ x: p.wx + (this.r() - 0.5) * 80, y: p.wy + (this.r() - 0.5) * 60, vx: (this.r() - 0.5) * 120, vy: -80 - this.r() * 160, life: 0.9, size: 3 + this.r() * 4, col: '#ffd45e', g: -50, drag: 1, kind: this.r() < 0.3 ? 'star' : 'ember', rot: 0, vr: 3 });
    this.fx.update(dt);
  }

  // Transform from venue space to a w x h screen box.
  frame(w, h, focusX = 800) {
    const base = Math.max(w / VW, h / VH), z = base * this.cam.z * (1 + this.bump * 0.012 * this.motion);
    const halfW = w / 2 / z, halfH = h / 2 / z;
    let cx = this.cam.x + (this.camLock ? 0 : (focusX - 800)), cy = this.cam.y;
    cx = clamp(cx, halfW, VW - halfW); cy = clamp(cy, halfH, VH - halfH);
    const sh = this.trauma * this.trauma * this.shake * T.shakeMaxPx;
    const ox = sh ? (Math.sin(this.S.t * 61) + Math.sin(this.S.t * 37.3)) * 0.5 * sh : 0, oy = sh ? (Math.sin(this.S.t * 53.1) + Math.sin(this.S.t * 29.7)) * 0.5 * sh : 0;
    return { z, x: w / 2 - cx * z + ox, y: h / 2 - cy * z + oy };
  }

  draw(g, w, h, { focusX = 800, crowd = true, band = true } = {}) {
    if (!this.art) this.setVenue(this.venue);
    const V = this.V, S = this.S, F = this.frame(w, h, focusX); this.F = F;
    g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    // Scenery and light are soft, so they can be drawn below full resolution.
    const px = g.getTransform().a, k = Math.min(1, (this.quality < 1 ? 640 : this.soft || 1280) / (w * px)) * px;
    let L = g;
    if (k < px * 0.95 || this.quality < 1) {
      const bw = Math.ceil(w * k), bh = Math.ceil(h * k);
      if (!this.buf || this.buf.width !== bw || this.buf.height !== bh) { this.buf = canvas(bw, bh); this.bctx = this.buf.getContext('2d', { alpha: false }); }
      L = this.bctx; L.setTransform(k, 0, 0, k, 0, 0);
    } else g.save();
    L.save(); L.translate(F.x, F.y); L.scale(F.z, F.z);
    L.drawImage(this.art.img, -8, -8, VW + 16, VH + 16);
    const bolt = S.bolt; S.bolt = bolt * this.flashAmt; V.live(L, S, this.art.D); S.bolt = bolt;
    L.globalCompositeOperation = 'source-over'; L.globalAlpha = 1;

    // follow spots and haze
    L.globalCompositeOperation = 'lighter';
    const order = this.cast.map((p, i) => i).sort((a, b) => this.mark(a)[1] - this.mark(b)[1]);
    for (const i of order) { const [x, y, s] = this.mark(i); const col = this.powerS > 0.5 ? '#ffc860' : i ? V.alt : V.rim; beam(L, col, x + (x < 800 ? -120 : 120), -40, (x < 800 ? -1 : 1) * Math.atan2(120, y), y + 80, 420 * s, 0.20 + S.energy * 0.12); glow(L, col, x, y, 190 * s, 0.5, 0.22); }
    if (this.powerS > 0.02) for (let i = 0; i < 6; i++) beam(L, '#ffcf60', 130 + i * 268, FLOOR + 20, Math.PI + Math.sin(S.t * 2 + i) * 0.5, 800, 220, 0.3 * this.powerS);
    for (let i = 0; i < 4; i++) glow(L, V.fog, ((i * 520 + S.t * (12 + i * 3)) % 2200) - 300, FLOOR + 30 + (i % 2) * 40, 380, 0.10 + S.energy * 0.05, 0.25);
    for (const i of order) { const [x, y, s] = this.mark(i), a = Math.max(this.powerS, this.cast[i].powerS); if (a > 0.05) glow(L, '#ffb030', x, y - 220 * s, 300 * s, 0.45 * a); }
    L.globalCompositeOperation = 'source-over';
    L.restore();
    if (L !== g) g.drawImage(this.buf, 0, 0, w, h); else g.restore();
    g.translate(F.x, F.y); g.scale(F.z, F.z);

    const spots = BAND[this.marks];
    if (band && spots) {
      const [d, ...rest] = spots;
      rest.forEach(([x, y, s], k) => drawBandmate(g, V.band[k], x, y, s, S.beat + k * 0.3, S.energy, k ? V.alt : V.key, k ? V.rim2 : V.rim, S.t + k, x > 800));
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(d[0] - 190 * d[2], d[1] - 2, 380 * d[2], 22 * d[2] + 6);
      g.fillStyle = rgba(V.accent, 0.5); g.fillRect(d[0] - 190 * d[2], d[1] - 2, 380 * d[2], 3);
      drawDrummer(g, d[0], d[1], d[2], S.beat, S.energy, V.key, V.rim, S.t);
    }
    for (const i of order) {
      const [x, y, s] = this.mark(i), p = this.cast[i];
      if (p.hidden) continue;
      p.draw(g, x, y, s, { rim: V.rim, rim2: V.rim2 });
    }
    this.fx.draw(g);
    if (crowd) this.drawCrowd(g);
    g.restore();
    if (this.wash > 0.01 && this.flashAmt > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(this.washCol, this.wash * 0.35 * this.flashAmt); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
    if (this.darkS > 0.01) { g.fillStyle = `rgba(8,4,12,${this.darkS})`; g.fillRect(0, 0, w, h); }
  }

  drawCrowd(g) {
    const V = this.V, S = this.S, hype = clamp(this.hypeS + this.powerS * 0.4), en = S.energy;
    for (let row = 0; row < 3; row++) {
      const y0 = 835 + row * 42, sc = 0.8 + row * 0.28, col = mix(V.crowd, V.fog, 0.16 - row * 0.07);
      g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
      const list = this.crowd[row];
      g.beginPath();
      const arms = [];
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (this.quality < 1 && row === 0 && i % 2) continue;
        const jump = Math.max(0, Math.sin(S.beat * Math.PI * (c.h > 0.5 ? 1 : 2) + c.p * (1 - hype))) * 16 * hype * (0.3 + en) * sc;
        const x = c.x, y = y0 + c.h * 22 - jump + (1 - hype) * 14, hr = 17 * sc * c.w;
        g.moveTo(x + hr, y); g.arc(x, y, hr, 0, Math.PI * 2);
        g.moveTo(x + hr * 2.1, y + 130); g.lineTo(x + hr * 2.1, y + hr * 2.2); g.quadraticCurveTo(x + hr * 2, y + hr * 1.1, x, y + hr * 1.1); g.quadraticCurveTo(x - hr * 2, y + hr * 1.1, x - hr * 2.1, y + hr * 2.2); g.lineTo(x - hr * 2.1, y + 130);
        if (c.arm < hype * (0.25 + en * 0.75)) arms.push([x, y + hr, hr, c, i]);
      }
      g.fill();
      g.lineWidth = 9 * sc; g.beginPath();
      const tips = [];
      for (const [x, y, hr, c, i] of arms) {
        const sw = Math.sin(S.beat * Math.PI + c.p) * 10 * sc;
        for (const sd of c.arm < 0.3 ? [-1, 1] : [i % 2 ? 1 : -1]) { const tx = x + sd * hr * 1.9 + sw, ty = y - hr * 3.6 - (i % 3) * 5; g.moveTo(x + sd * hr * 1.5, y + hr); g.lineTo(tx, ty); tips.push([tx, ty, c]); }
      }
      g.stroke();
      for (const [tx, ty, c] of tips) { circle(g, tx, ty, 7 * sc, col); if (c.stick) { g.globalCompositeOperation = 'lighter'; glow(g, c.h > 0.5 ? V.key : V.alt, tx, ty - 14, 34, 0.9); g.fillStyle = '#fff'; g.fillRect(tx - 2, ty - 26, 4, 22); g.globalCompositeOperation = 'source-over'; } }
    }
  }
}
export { MARKS, BAND };
