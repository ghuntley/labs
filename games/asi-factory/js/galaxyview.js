// The star map: a painted spiral galaxy with live fleets and battles.
import { GALAXY, KINDS, FLEET, THRONE } from './data.js';
import { rng } from './map.js';
import { R } from './tuning.js';
import * as G from './galaxy.js';
import { mk, glow, spr, rgb, rgba, clamp, lerp, ease, nebula, fbm } from './gfx.js';

const TAU = Math.PI * 2;
const FOE = '#ff3d5e', MINE = '#7fe8ff';
const SHIPN = ['swarm', 'frigate', 'colossus'];

// A spiral galaxy computed per pixel: wound arms, dust lanes along their inner edges and a soft bulge.
function paintGalaxy(S) {
  const N = 256, n1 = fbm(42, N, 6, 4), n2 = fbm(77, N, 5, 8), n3 = fbm(91, N, 4, 16);
  const tex = (n, u, v) => {
    const x = u + 4096, y = v + 4096, i = x | 0, j = y | 0, fx = x - i, fy = y - j, a = (j & 255) * N, b = ((j + 1) & 255) * N, i0 = i & 255, i1 = (i + 1) & 255;
    return (n[a + i0] * (1 - fx) + n[a + i1] * fx) * (1 - fy) + (n[b + i0] * (1 - fx) + n[b + i1] * fx) * fy;
  };
  const R = 512, cv = mk(R, R), c = cv.getContext('2d'), im = c.createImageData(R, R), d = im.data;
  const armAt = (r, a) => a * 2 - Math.log(r + 0.06) * 5.2;
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
    const x = (i / R) * 2 - 1, y = (j / R) * 2 - 1, r = Math.hypot(x, y);
    if (r >= 1) continue;
    const a = Math.atan2(y, x), w = tex(n1, x * 90, y * 90) - 0.5, f = tex(n2, x * 160 + w * 40, y * 160);
    const ph = armAt(r, a) + w * 1.6;
    const arm = Math.pow(0.5 + 0.5 * Math.cos(ph), 2.2), sub = Math.pow(0.5 + 0.5 * Math.cos(ph * 2 + 1.3), 4) * 0.35;
    const fall = Math.exp(-r * 2.6) * clamp((1 - r) * 2.5, 0, 1);
    const clump = 0.45 + f * 1.3;
    let L = fall * (0.2 + (arm * 1.25 + sub) * clump * clamp(r * 5 - 0.2, 0, 1));
    const dust = Math.pow(0.5 + 0.5 * Math.cos(ph - 0.75), 6) * clamp((tex(n3, x * 200 + w * 60, y * 200) - 0.3) * 2.4, 0, 1) * clamp(r * 8 - 0.3, 0, 1);
    L *= 1 - dust * 0.75;
    const bulge = Math.exp(-r * r * 120) * 0.4 + Math.exp(-r * 8) * 0.28;
    const warm = clamp(1 - r * 2.6, 0, 1);
    const knot = clamp((tex(n3, x * 260 + 50, y * 260) - 0.64) * 5, 0, 1) * arm * fall * 1.2;
    const k = (j * R + i) * 4;
    d[k] = 200 * (L * (0.42 + warm * 0.5) + bulge * 1.0 + knot * 0.9);
    d[k + 1] = 200 * (L * (0.52 + warm * 0.2) + bulge * 0.75 + knot * 0.3);
    d[k + 2] = 200 * (L * (1.0 - warm * 0.35) + bulge * 0.7 + knot * 0.7);
    d[k + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const out = mk(S, S), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, S, S);
  const r = rng(42), m = S / 2;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9000; i++) {
    const rad = Math.pow(r(), 0.9) * 0.95 + 0.03, a = r() * TAU;
    const arm = 0.5 + 0.5 * Math.cos(armAt(rad, a));
    if (r() > arm * arm * 0.9 + 0.08) continue;
    const x = m + Math.cos(a) * rad * m, y = m + Math.sin(a) * rad * m, b = r() ** 4;
    g.fillStyle = rad < 0.25 ? `rgba(255,220,190,${0.2 + b * 0.6})` : `rgba(${170 + b * 80},${200 + b * 50},255,${(0.15 + b * 0.7) * clamp((1 - rad) * 3, 0, 1)})`;
    const z = b > 0.5 ? 1.8 : 1.1; g.fillRect(x, y, z, z);
    if (b > 0.8 && r() < 0.2) { glow(g, r() < 0.4 ? '#ff6fb0' : '#8fb8ff', x, y, 5 + r() * 8, 0.35); g.globalAlpha = 1; }
  }
  return out;
}

// Each kind of system gets its own silhouette.
function paintPlanet(kind, seed, S = 128) {
  const cv = mk(S, S), c = cv.getContext('2d'), col = KINDS[kind].color, r = rng(seed), m = S / 2;
  const R = S * (kind === 'throne' ? 0.22 : kind === 'home' ? 0.24 : 0.28);
  const N = 128, n = fbm(seed, N, 5, 4), n2 = fbm(seed + 3, N, 4, 8);
  const body = mk(N, N), bc = body.getContext('2d'), id = bc.createImageData(N, N);
  const [cr, cg, cb] = rgb(col);
  const band = r() * 9 + 5, star = kind === 'dynamo' || kind === 'well';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x - 63.5) / 64, v = (y - 63.5) / 64, d = u * u + v * v; if (d > 1) continue;
    const z = Math.sqrt(1 - d), k = (y * N + x) * 4;
    const tx = ((Math.asin(clamp(u / Math.sqrt(1 - v * v + 1e-6), -1, 1)) * 30 + 256) | 0) & 127, ty = ((Math.asin(v) * 40 + 256) | 0) & 127;
    const t = n[ty * N + tx], t2 = n2[ty * N + tx];
    let R_, G_, B_;
    if (kind === 'throne') { // a black sun with a burning rim
      const rim = Math.pow(1 - z, 2.5), vein = clamp(1 - Math.abs(t - 0.5) * 22, 0, 1) * 0.5;
      R_ = 14 + 255 * (rim + vein * 0.6); G_ = 6 + 70 * rim + vein * 40; B_ = 20 + 120 * rim + vein * 60;
    } else if (star) {
      const L = 0.5 + z * 0.5 + (t - 0.5) * 0.8 + (t2 - 0.5) * 0.5;
      R_ = cr * L + 60 * z * z; G_ = cg * L + 50 * z * z; B_ = cb * L + 40 * z * z;
    } else {
      const l = clamp(-u * 0.62 - v * 0.48 + z * 0.6, 0, 1), L = 0.07 + l * 1.15;
      let s = 0.8, em = 0;
      if (kind === 'forge') { s = 0.25 + t * 0.5; em = clamp(1 - Math.abs(t2 - 0.5) * 16, 0, 1) * 1.1 + clamp((t - 0.6) * 5, 0, 0.7); }
      else if (kind === 'home') { s = t > 0.52 ? 0.55 + t2 * 0.5 : 0.3; em = t > 0.52 ? clamp((t2 - 0.55) * 8, 0, 1) * (1 - l) * 1.4 : 0; }
      else if (kind === 'nursery') { s = 0.3 + t * 0.9; em = clamp((t2 - 0.6) * 6, 0, 0.8); }
      else if (kind === 'bastion') { s = 0.35 + ((tx >> 3) + (ty >> 3)) % 2 * 0.12 + t * 0.3; em = (tx % 16 === 0 || ty % 16 === 0) ? 0.5 : 0; }
      else s = 0.55 + 0.3 * Math.sin(v * band + t * 7) + (t2 - 0.5) * 0.6;
      const base = kind === 'home' ? (t > 0.52 ? [150, 140, 190] : [70, 110, 200]) : kind === 'forge' ? [150, 110, 100] : kind === 'bastion' ? [170, 140, 150] : [cr, cg, cb];
      const rimL = Math.pow(1 - z, 3) * (0.3 + l);
      const E = kind === 'home' ? [255, 190, 90] : [cr, cg, cb];
      R_ = base[0] * s * L + E[0] * em + cr * rimL * 0.6; G_ = base[1] * s * L + E[1] * em + cg * rimL * 0.6; B_ = base[2] * s * L + 12 + E[2] * em + cb * rimL * 0.7;
    }
    id.data[k] = R_; id.data[k + 1] = G_; id.data[k + 2] = B_; id.data[k + 3] = 255;
  }
  bc.putImageData(id, 0, 0);
  const tilt = -0.4 + r() * 0.5;
  const ell = (rx, ry, rot, front, w, style, dash) => {
    c.strokeStyle = style; c.lineWidth = w; c.setLineDash(dash || []);
    c.beginPath(); c.ellipse(m, m, rx, ry, rot, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke(); c.setLineDash([]);
  };
  const deco = front => {
    if (kind === 'mine') { ell(R * 1.6, R * 0.45, tilt, front, S * 0.05, rgba(col, 0.35)); ell(R * 1.6, R * 0.45, tilt, front, S * 0.025, rgba('#ffffff', 0.7), [S * 0.02, S * 0.03, S * 0.01, S * 0.05]); ell(R * 1.38, R * 0.38, tilt, front, S * 0.012, rgba(col, 0.5)); }
    if (kind === 'archive') { ell(R * 1.5, R * 0.5, 0.5, front, S * 0.014, rgba(col, 0.9)); ell(R * 1.5, R * 0.5, -0.5, front, S * 0.014, rgba(col, 0.6), [S * 0.06, S * 0.03]); }
    if (kind === 'dynamo') for (let i = 0; i < 3; i++) ell(R * 1.22, R * (0.35 + i * 0.12), i * 1.05 + 0.2, front, S * 0.03, front ? 'rgba(48,34,30,.85)' : 'rgba(90,70,50,.5)', [S * 0.05, S * 0.025]);
    if (kind === 'home') { ell(R * 1.6, R * 0.5, -0.3, front, S * 0.016, 'rgba(255,210,130,.9)'); ell(R * 1.35, R * 0.42, 0.6, front, S * 0.012, 'rgba(160,230,255,.8)'); }
    if (kind === 'throne') { ell(R * 1.9, R * 0.42, -0.2, front, S * 0.05, 'rgba(255,60,100,.35)'); ell(R * 1.75, R * 0.36, -0.2, front, S * 0.016, 'rgba(255,170,190,.95)'); ell(R * 1.45, R * 0.28, -0.2, front, S * 0.02, 'rgba(255,90,130,.7)'); }
    if (kind === 'well') { ell(R * 1.45, R * 0.4, 0.25, front, S * 0.04, 'rgba(255,230,150,.35)'); ell(R * 1.3, R * 0.34, 0.25, front, S * 0.012, 'rgba(255,250,220,.9)'); }
  };
  if (kind === 'throne') { // crown of blades
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, L = R * (i % 2 ? 1.55 : 2.1);
      c.beginPath(); c.moveTo(m + Math.cos(a - 0.16) * R * 0.9, m + Math.sin(a - 0.16) * R * 0.9); c.lineTo(m + Math.cos(a) * L, m + Math.sin(a) * L); c.lineTo(m + Math.cos(a + 0.16) * R * 0.9, m + Math.sin(a + 0.16) * R * 0.9); c.closePath();
      c.fillStyle = '#1c0c20'; c.fill(); c.strokeStyle = 'rgba(255,80,120,.85)'; c.lineWidth = S * 0.008; c.stroke();
    }
  }
  if (kind === 'nursery') for (let i = 0; i < 7; i++) { const a = r() * TAU, d = R * (1.2 + r() * 0.35), s = R * (0.08 + r() * 0.1); c.fillStyle = rgba(col, 0.75); c.beginPath(); c.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, s, 0, TAU); c.fill(); }
  deco(false);
  c.save(); c.beginPath(); c.arc(m, m, R, 0, TAU); c.clip(); c.drawImage(body, m - R, m - R, R * 2, R * 2); c.restore();
  c.strokeStyle = kind === 'throne' ? 'rgba(255,120,150,.9)' : rgba(col, 0.35); c.lineWidth = Math.max(1, S * 0.01); c.beginPath(); c.arc(m, m, R, 0, TAU); c.stroke();
  deco(true);
  if (kind === 'bastion') { // armoured hex bastions
    c.strokeStyle = rgba(col, 0.85); c.lineWidth = S * 0.035; c.lineCap = 'butt';
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.moveTo(m + Math.cos(a + 0.12) * R * 1.4, m + Math.sin(a + 0.12) * R * 1.4); c.lineTo(m + Math.cos(a + 0.92) * R * 1.4, m + Math.sin(a + 0.92) * R * 1.4); c.stroke(); }
  }
  if (kind === 'throne') { c.fillStyle = '#ffd0dc'; c.beginPath(); c.ellipse(m, m, R * 0.1, R * 0.5, 0, 0, TAU); c.fill(); }
  return cv;
}

export class GalaxyView {
  constructor() {
    this.t = 0; this.sel = -1; this.hover = -1;
    this.fx = [];
    this.cam = null; // optional override {x,y,z} in 0..1 map space for capture
    this.rect = { x: 0, y: 0, w: 1, h: 1 };
  }
  init() {
    if (this.bg) return;
    this.bg = nebula(21, 1024, 1024, ['#04050d', '#1a1038', '#08202e', '#3a2a58']);
    this.disc = paintGalaxy(1024);
    this.planets = GALAXY.map((g, i) => paintPlanet(g.kind, 100 + i * 7, i === THRONE ? 256 : 160));
    this.flash ??= 1;
  }
  layout(w, h, inset) {
    this.w = w; this.h = h;
    const aw = w - inset.l - inset.r, ah = h - inset.t - inset.b;
    this.portrait = ah > aw * 1.15;
    // keep a pleasant aspect
    let rw = aw, rh = ah;
    const asp = this.portrait ? 0.62 : 1.75;
    if (rw / rh > asp) rw = rh * asp; else rh = rw / asp;
    if (!this.portrait) rw = Math.min(aw, rw * 1.2); else rh = Math.min(ah, rh * 1.15);
    this.rect = { x: inset.l + (aw - rw) / 2, y: inset.t + (ah - rh) / 2, w: rw, h: rh };
    this.unit = clamp(Math.min(aw, ah) / 620, 0.62, 1.5) * (this.uiScale || 1);
  }
  pos(i) { const g = GALAXY[i]; return this.proj(g.x, g.y); }
  proj(x, y) {
    if (this.portrait) [x, y] = [y, 1 - x];
    const R = this.rect, pad = 0.04;
    let sx = R.x + (pad + x * (1 - 2 * pad)) * R.w, sy = R.y + (pad + y * (1 - 2 * pad)) * R.h;
    if (this.cam) { const [cx, cy] = this.raw(this.cam.x, this.cam.y); sx = (sx - cx) * this.cam.z + this.w / 2; sy = (sy - cy) * this.cam.z + this.h / 2; }
    return [sx, sy];
  }
  raw(x, y) { const c = this.cam; this.cam = null; const p = this.proj(x, y); this.cam = c; return p; }
  pick(sx, sy, rad = 34) {
    let best = -1, bd = rad * Math.max(1, this.unit);
    GALAXY.forEach((g, i) => { const [x, y] = this.pos(i), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  onEvent(e) {
    if (e.type === 'capture') { this.fx.push({ k: 'cap', s: e.s, t: 0, life: 1.8 }); for (let i = 0; i < 26; i++) this.spark(e.s, i % 2 ? MINE : '#ffffff', 160); }
    if (e.type === 'lance') this.fx.push({ k: 'lance', s: e.s, t: 0, life: 0.9 });
    if (e.type === 'defeat') this.fx.push({ k: 'lose', s: e.s, t: 0, life: 1.2 });
  }
  spark(s, color, sp = 80, ox = 0, oy = 0) {
    if (this.fx.length > 400) return;
    const a = Math.random() * TAU, v = sp * (0.3 + Math.random());
    this.fx.push({ k: 'spark', s, x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.6, color });
  }
  update(dt, sim) {
    this.t += dt;
    const drag = Math.exp(-2.5 * dt);
    for (const f of this.fx) { f.t += dt; if (f.k === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= drag; f.vy *= drag; } }
    this.fx = this.fx.filter(f => f.t < f.life);
    if (!sim) return;
    const fights = sim.fleets.filter(f => f.state === 'fight').map(f => f.to);
    if (sim.reprisal?.state === 'fight') fights.push(sim.reprisal.at);
    for (const s of fights) {
      this.acc = (this.acc || 0) + dt * 26;
      const B_ = this.battle?.[s];
      while (this.acc > 1) {
        this.acc--;
        if (!B_ || !B_.mine.length || !B_.foe.length) continue;
        const mine = Math.random() < 0.55, A = mine ? B_.mine : B_.foe, D = mine ? B_.foe : B_.mine;
        const a = A[(Math.random() * A.length) | 0], b = D[(Math.random() * D.length) | 0];
        this.fx.push({ k: 'shot', s, mine, a, b, big: a[2], t: 0, life: a[2] === 2 ? 0.45 : 0.26 });
        if (Math.random() < 0.28 || a[2] === 2) {
          for (let i = 0; i < 5; i++) this.spark(s, mine ? '#ffb070' : '#a0e8ff', 70, b[0], b[1]);
          this.fx.push({ k: 'boom', s, x: b[0] + (Math.random() - 0.5) * 10, y: b[1] + (Math.random() - 0.5) * 10, z: 0.6 + a[2] * 0.4, t: -0.15, life: 0.55 });
        }
      }
    }
  }

  draw(c, sim, w, h) {
    this.init();
    const t = this.t, U = this.unit * (this.cam ? Math.sqrt(this.cam.z) * 1.1 : 1);
    this.U = U;
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#05060f'; c.fillRect(0, 0, w, h);
    const S = Math.max(w, h) * 1.1; c.drawImage(this.bg, (w - S) / 2, (h - S) / 2, S, S);
    // the disc turns slowly behind the map, centred between mid-map and the Throne
    const [gx, gy] = this.proj(0.58, 0.52), gs = Math.max(this.rect.w, this.rect.h) * 1.45 * (this.cam ? this.cam.z : 1);
    c.save(); c.translate(gx, gy); c.rotate(this.portrait ? Math.PI / 2 - 0.15 : -0.12); c.scale(1, 0.6); c.rotate(t * 0.008 * (this.motion ?? 1));
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1; c.drawImage(this.disc, -gs / 2, -gs / 2, gs, gs); c.restore();

    const P = GALAXY.map((_, i) => this.pos(i));
    // dominion glow
    c.globalCompositeOperation = 'lighter';
    GALAXY.forEach((g, i) => { if (G.owned(sim.mask, i)) glow(c, '#2a8cff', P[i][0], P[i][1], 150 * U, 0.2); else glow(c, '#ff2050', P[i][0], P[i][1], (i === THRONE ? 240 : 90) * U, i === THRONE ? 0.4 : 0.12); });
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';

    // lanes
    c.lineCap = 'round';
    GALAXY.forEach((g, i) => g.links.forEach(j => {
      if (j < i) return;
      const a = G.owned(sim.mask, i), b = G.owned(sim.mask, j), [x0, y0] = P[i], [x1, y1] = P[j];
      c.setLineDash([]);
      if (a && b) {
        c.strokeStyle = 'rgba(80,200,255,.18)'; c.lineWidth = 7 * U; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        c.strokeStyle = 'rgba(140,230,255,.75)'; c.lineWidth = 2 * U; c.stroke();
        const u = (t * 0.35 + i * 0.3) % 1, [fx, fy, tx, ty] = j === 0 || (G.power(GALAXY[j].guard) < G.power(g.guard)) ? [x0, y0, x1, y1] : [x1, y1, x0, y0];
        c.globalCompositeOperation = 'lighter'; glow(c, MINE, lerp(fx, tx, u), lerp(fy, ty, u), 12 * U, 0.9); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      } else if (a || b) {
        const [fx, fy, tx, ty] = a ? [x0, y0, x1, y1] : [x1, y1, x0, y0];
        const hot = this.sel === (a ? j : i);
        c.strokeStyle = hot ? 'rgba(255,255,255,.95)' : 'rgba(255,210,140,.6)'; c.lineWidth = (hot ? 3 : 2) * U;
        c.setLineDash([8 * U, 8 * U]); c.lineDashOffset = -t * 24 * U; c.beginPath(); c.moveTo(fx, fy); c.lineTo(tx, ty); c.stroke();
      } else {
        c.strokeStyle = 'rgba(255,90,120,.22)'; c.lineWidth = 1.5 * U; c.setLineDash([3 * U, 7 * U]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      }
    }));
    c.setLineDash([]);

    // systems
    GALAXY.forEach((g, i) => this.drawSystem(c, sim, i, P[i][0], P[i][1], U));
    // fleets in transit
    for (const f of sim.fleets) {
      if (f.state === 'fight') { this.drawBattle(c, P[f.to], P[f.from], G.count(f.side), G.count(sim.garrison[f.to]), U, f); continue; }
      const back = f.state === 'back', u = back ? 1 - f.t : f.t;
      this.drawFleet(c, P[f.from], P[f.to], clamp(u, 0, 1), G.count(f.side), U, false, back);
    }
    const rp = sim.reprisal;
    if (rp) {
      if (rp.state === 'warn') {
        const u = clamp(rp.t / R.reprisalWarnSec, 0, 1) * 0.8;
        c.strokeStyle = rgba(FOE, 0.5 + 0.3 * Math.sin(t * 8)); c.lineWidth = 3 * U; c.setLineDash([10 * U, 6 * U]); c.lineDashOffset = -t * 40;
        c.beginPath(); c.moveTo(...P[rp.from]); c.lineTo(...P[rp.at]); c.stroke(); c.setLineDash([]);
        this.drawFleet(c, P[rp.from], P[rp.at], u, rp.sent, U, true, false, 9);
      } else this.drawBattle(c, P[rp.at], P[G.launchFrom(sim.mask & ~(1 << rp.at), rp.at)] || P[0], G.count(rp.def), G.count(rp.side), U, rp);
    }
    // effects
    c.globalCompositeOperation = 'lighter';
    for (const f of this.fx) {
      const u = f.t / f.life, [x, y] = P[f.s], fl = 0.35 + 0.65 * this.flash;
      if (u < 0) continue;
      if (f.k === 'spark') glow(c, f.color, x + f.x * U, y + f.y * U, 7 * U * (1 - u * 0.5), 1 - u);
      else if (f.k === 'boom') { glow(c, '#ff9a50', x + f.x * U, y + f.y * U, (8 + 24 * ease(u)) * U * f.z, 1 - u); glow(c, '#ffffff', x + f.x * U, y + f.y * U, 9 * U * f.z, (1 - u * 2) * fl); }
      else if (f.k === 'shot') {
        const ax = x + f.a[0] * U, ay = y + f.a[1] * U, bx = x + f.b[0] * U, by = y + f.b[1] * U, col = f.mine ? '#8ff0ff' : '#ff5070';
        c.strokeStyle = col;
        if (f.big === 2) { // capital beam
          c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by);
          c.globalAlpha = (1 - u) * 0.35; c.lineWidth = 9 * U; c.stroke();
          c.globalAlpha = 1 - u; c.lineWidth = 2.5 * U; c.strokeStyle = '#fff'; c.stroke();
        } else {
          const h0 = clamp(u * 1.5 - 0.5, 0, 1), h1 = clamp(u * 1.5, 0, 1);
          c.globalAlpha = 1 - u * 0.5; c.lineWidth = (1.6 + f.big) * U;
          c.beginPath(); c.moveTo(lerp(ax, bx, h0), lerp(ay, by, h0)); c.lineTo(lerp(ax, bx, h1), lerp(ay, by, h1)); c.stroke();
        }
      } else if (f.k === 'cap' || f.k === 'lose') {
        const col = f.k === 'cap' ? MINE : FOE;
        for (let i = 0; i < 3; i++) { const q = clamp(u * 1.4 - i * 0.2, 0, 1); if (q <= 0) continue; c.globalAlpha = 1 - q; c.strokeStyle = col; c.lineWidth = 4 * U * (1 - q) + 1; c.beginPath(); c.arc(x, y, (20 + ease(q) * 110) * U, 0, TAU); c.stroke(); }
        glow(c, col, x, y, 160 * U, (1 - u) * 0.9 * fl);
      } else if (f.k === 'lance') {
        const [hx, hy] = P[0], a = 1 - u;
        for (const [wd, col, al] of [[26, '#c9a2ff', 0.35], [10, '#e8d8ff', 0.8], [4, '#ffffff', 1]]) { c.globalAlpha = a * al; c.strokeStyle = col; c.lineWidth = wd * U * (0.4 + a); c.beginPath(); c.moveTo(hx, hy); c.lineTo(x, y); c.stroke(); }
        glow(c, '#e0c8ff', x, y, 150 * U * (0.5 + u), a * fl); glow(c, '#ffffff', hx, hy, 80 * U, a * fl);
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (!this.clean) GALAXY.forEach((g, i) => this.drawLabel(c, sim, i, P[i][0], P[i][1], U));
  }

  drawSystem(c, sim, i, x, y, U) {
    const g = GALAXY[i], own = G.owned(sim.mask, i), can = G.reachable(sim.mask, i), t = this.t;
    const big = i === THRONE ? 2.3 : i === 0 ? 1.5 : 1.15, R = 30 * U * big, col = i === THRONE && !own ? FOE : i === 0 ? '#ffc870' : KINDS[g.kind].color;
    c.globalCompositeOperation = 'lighter'; glow(c, col, x, y, R * 2.1, own || can ? 0.42 : 0.24); c.globalCompositeOperation = 'source-over';
    c.globalAlpha = own || can || this.clean ? 1 : 0.72;
    c.drawImage(this.planets[i], x - R, y - R, R * 2, R * 2);
    c.globalAlpha = 1;
    const rr = i === THRONE ? R * 0.95 : 27 * U * (i === 0 ? 1.25 : 1);
    if (own) {
      c.strokeStyle = sim.suppressed === i ? '#ffb02e' : MINE; c.lineWidth = 2.5 * U;
      c.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6 + t * 0.3; c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); c.arc(x, y, rr, a, a + 0.7); } c.stroke();
    } else {
      // hostile chevron ring; shape differs from the owned dashed halo
      c.strokeStyle = rgba(FOE, can ? 0.95 : 0.5); c.fillStyle = c.strokeStyle; c.lineWidth = 2 * U;
      const n = i === THRONE ? 8 : 4;
      for (let k = 0; k < n; k++) { const a = (k * TAU) / n - t * (can ? 0.8 : 0.2); c.beginPath(); c.moveTo(x + Math.cos(a) * (rr + 7 * U), y + Math.sin(a) * (rr + 7 * U)); c.lineTo(x + Math.cos(a - 0.22) * rr, y + Math.sin(a - 0.22) * rr); c.lineTo(x + Math.cos(a + 0.22) * rr, y + Math.sin(a + 0.22) * rr); c.fill(); }
      if (can) { c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4); c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.globalAlpha = 1; }
      // picket ships
      if (!sim.fleets.some(f => f.to === i && f.state === 'fight')) {
        const cnt = G.count(sim.garrison[i]);
        for (let k = 2; k >= 0; k--) {
          const n2 = Math.min(cnt[k], [5, 3, 2][k]);
          for (let m = 0; m < n2; m++) { const a = t * (0.5 - k * 0.12) + (m * TAU) / n2 + k * 2 + i, d = rr + (8 + k * 5) * U; this.ship(c, 'foe_' + SHIPN[k], x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI / 2, [9, 15, 24][k] * U, can ? 0.95 : 0.6); }
        }
      }
    }
    if (i === 0) { const cnt = sim.reserve; let m = 0; for (let k = 2; k >= 0; k--) for (let q = 0; q < Math.min(cnt[k], [6, 4, 3][k]); q++, m++) { const a = t * 0.4 + m * 2.4, d = rr + (10 + (m % 3) * 8) * U; this.ship(c, 'ship_' + SHIPN[k], x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI / 2, [9, 15, 24][k] * U, 1); } }
    if (this.sel === i || this.hover === i) {
      const s = rr + 14 * U + (this.sel === i ? Math.sin(t * 5) * 2 : 4), L = 9 * U;
      c.strokeStyle = this.sel === i ? '#fff' : 'rgba(255,255,255,.5)'; c.lineWidth = 2.5 * U; c.beginPath();
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + a * s, y + b * (s - L)); c.lineTo(x + a * s, y + b * s); c.lineTo(x + a * (s - L), y + b * s); }
      c.stroke();
    }
  }
  ship(c, name, x, y, a, size, alpha = 1) {
    const base = name.endsWith('swarm') ? 1.3 : name.endsWith('frigate') ? 2.4 : 3.6;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(a); spr(c, name, 0, 0, (size * 1.25) / base); c.restore();
  }
  formation(cnt) {
    const out = [], lim = [12, 7, 3];
    for (let k = 2; k >= 0; k--) { const n = Math.min(lim[k], cnt[k]); for (let i = 0; i < n; i++) out.push(k); }
    return out;
  }
  drawFleet(c, A, B, u, cnt, U, foe, back) {
    let dx = B[0] - A[0], dy = B[1] - A[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const x = lerp(A[0], B[0], u), y = lerp(A[1], B[1], u);
    if (back) { dx = -dx; dy = -dy; }
    const a = Math.atan2(dy, dx), list = this.formation(cnt);
    c.globalCompositeOperation = 'lighter';
    const col = foe ? FOE : MINE, g = c.createLinearGradient(x, y, x - dx * 90 * U, y - dy * 90 * U);
    g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0));
    c.strokeStyle = g; c.lineWidth = 10 * U; c.beginPath(); c.moveTo(x, y); c.lineTo(x - dx * 90 * U, y - dy * 90 * U); c.stroke();
    glow(c, col, x, y, 40 * U, 0.5);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    list.forEach((k, i) => {
      const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1, b = row * 9 * U, o = (i ? sd * row * 7 : 0) * U;
      this.ship(c, (foe ? 'foe_' : 'ship_') + SHIPN[k], x - dx * b - dy * o, y - dy * b + dx * o, a, [11, 18, 30][k] * U);
    });
  }
  drawBattle(c, at, from, mine, foe, U, f) {
    let dx = at[0] - from[0], dy = at[1] - from[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const s = f.to ?? f.at, rec = ((this.battle ||= {})[s] = { mine: [], foe: [] });
    const a = Math.atan2(dy, dx), gap = s === THRONE ? 58 : 32, t = this.t, Z = this.cam ? 1 : 0.8;
    c.globalCompositeOperation = 'lighter'; glow(c, '#ff8060', at[0], at[1], 110 * U, 0.28 + 0.06 * Math.sin(t * 13)); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (const [cnt, sg, pre, list] of [[mine, -1, 'ship_', rec.mine], [foe, 1, 'foe_', rec.foe]]) {
      const lim = [12, 7, 3];
      for (let k = 2; k >= 0; k--) {
        const n = Math.min(lim[k], cnt[k]);
        for (let i = 0; i < n; i++) {
          // capital ships hold the rear, frigates the line, swarms dart through the gap
          const spread = [110, 96, 80][k], q = n === 1 ? 0 : i / (n - 1) - 0.5, ph = i * 1.7 + k * 3 + sg;
          let lane = q * spread * Z * Math.min(1, 0.4 + n * 0.15), depth = gap + ([0, 20, 40][k] + (i % 2) * [14, 12, 8][k] - Math.abs(q) * 16) * Z;
          const wob = Math.sin(t * [2.6, 1.4, 0.8][k] + ph) * [12, 4, 2][k], lunge = Math.sin(t * [1.9, 1.1, 0.7][k] + ph * 2) * [16, 5, 3][k];
          lane += wob; depth += lunge;
          const ox = dx * sg * depth - dy * lane, oy = dy * sg * depth + dx * lane;
          list.push([ox, oy, k]);
          const px = at[0] + ox * U, py = at[1] + oy * U, head = a + (sg > 0 ? Math.PI : 0) + Math.cos(t * [2.6, 1.4, 0.8][k] + ph) * [0.5, 0.12, 0.05][k];
          c.globalCompositeOperation = 'lighter'; glow(c, sg < 0 ? MINE : FOE, px - Math.cos(head) * [5, 10, 18][k] * U, py - Math.sin(head) * [5, 10, 18][k] * U, [7, 12, 20][k] * U, 0.55); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
          this.ship(c, pre + SHIPN[k], px, py, head, [13, 23, 42][k] * U * (0.5 + Z / 2));
        }
      }
    }
  }
  drawLabel(c, sim, i, x, y, U) {
    const g = GALAXY[i], own = G.owned(sim.mask, i), can = G.reachable(sim.mask, i);
    const fs = Math.round(clamp(13 * U, 11, 18)), oy = (i === THRONE ? 78 : i === 0 ? 50 : 44) * U;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${fs}px Oxanium, system-ui, sans-serif`;
    c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(5,6,15,.9)';
    const fight = sim.fleets.find(f => f.to === i && f.state === 'fight');
    if ((this.portrait || this.h < 520) && !this.cam && !can && this.sel !== i && i !== THRONE && !(own && (i === 0 || this.rect.h > 600))) return;
    c.strokeText(g.name, x, y + oy); c.fillStyle = own ? '#bff4ff' : can ? '#ffffff' : 'rgba(220,210,230,.7)'; c.fillText(g.name, x, y + oy);
    if (fight) {
      const bw = 80 * Math.max(0.8, U), by = y + oy + fs * 0.8, fr = clamp(G.hull(sim.garrison[i]) / (fight.start || 1), 0, 1), mine = G.hull(fight.side) / G.hull(G.side(fight.sent));
      c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect(x - bw / 2 - 2, by - 2, bw + 4, 15);
      c.fillStyle = MINE; c.fillRect(x - bw / 2, by, bw * clamp(mine, 0, 1), 5);
      c.fillStyle = FOE; c.fillRect(x - bw / 2, by + 6, bw * fr, 5);
    } else if (!own && (can || this.sel === i)) {
      const cnt = G.count(sim.garrison[i]); let str = cnt.map((n, k) => (n ? `${n} ${n === 1 ? FLEET[k].name : FLEET[k].plural}` : '')).filter(Boolean);
      c.font = `600 ${fs - 2}px Sora, system-ui, sans-serif`;
      const line = this.portrait || U < 0.8 ? `⚔ ${Math.round(G.power(cnt))}` : str.join(' · ');
      c.strokeText(line, x, y + oy + fs + 2); c.fillStyle = '#ff9aac'; c.fillText(line, x, y + oy + fs + 2);
    }
  }
}
