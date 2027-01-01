// The fingerboard: four strings running away into the stage, a bow across them.
import { T, STRINGS, FEEL } from './tuning.js';
import { TAU, clamp, lerp, damp, rgba, mix, lin, rad, glow, canvas, rrect, poly, circle, ell, star } from './paint.js';

const GOLD = '#ffd45e';
export const FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif';

function shapePath(g, shape, x, y, r) {
  g.beginPath();
  if (shape === 'circle') g.arc(x, y, r, 0, TAU);
  else if (shape === 'diamond') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.2, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r * 1.2, y); g.closePath(); }
  else if (shape === 'triangle') { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.15, y + r * 0.85); g.lineTo(x - r * 1.15, y + r * 0.85); g.closePath(); }
  else g.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
}
function chevron(g, x, y, r, dir, lw, col) {
  g.beginPath(); g.moveTo(x - dir * r * 0.45, y - r); g.lineTo(x + dir * r * 0.55, y); g.lineTo(x - dir * r * 0.45, y + r);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = col; g.stroke();
}

// Pre-rendered gems. kind: tap | bowL | bowR | bowAny | slur | pizz
const gems = new Map();
function gem(lane, kind, gold) {
  const key = lane + kind + gold;
  let c = gems.get(key); if (c) return c;
  const S = STRINGS[lane], col = gold ? GOLD : S.color, deep = gold ? '#9a5a00' : S.deep, hi = gold ? '#fff6cf' : S.glow;
  c = canvas(160, 120); const g = c.getContext('2d'); g.translate(80, 56);
  const bowed = kind.startsWith('bow');
  if (kind === 'slur' || kind === 'pizz') {
    const r = kind === 'pizz' ? 30 : 34;
    ell(g, 0, 8, r + 4, r * 0.62 + 4, 'rgba(0,0,0,.5)');
    if (kind === 'pizz') { g.save(); g.scale(1, 0.68); circle(g, 0, 6, r + 6, deep); circle(g, 0, 0, r + 4, '#fff8ec'); circle(g, 0, 0, r - 6, col); circle(g, 0, 0, r * 0.4, '#fff8ec'); g.restore(); }
    else {
      g.save(); g.scale(1, 0.66);
      circle(g, 0, 8, r + 8, deep); circle(g, 0, 0, r + 8, rad(g, -10, -14, 2, r + 12, '#ffffff', hi, col));
      circle(g, 0, 0, r - 8, 'rgba(20,10,30,.78)'); g.restore();
      g.save(); g.translate(0, 0); g.scale(1, 0.7); shapePath(g, S.shape, 0, 0, 11); g.fillStyle = hi; g.fill(); g.restore();
    }
    gems.set(key, c); return c;
  }
  const w = bowed ? 62 : 50, h = bowed ? 30 : 30;
  const body = (dy, grow = 0) => {
    const W = w + grow, H = h + grow * 0.7;
    g.beginPath();
    if (kind === 'bowR' || kind === 'bowL') {
      const d = kind === 'bowR' ? 1 : -1, X = v => v * d;
      g.moveTo(X(-W + 12), dy - H); g.lineTo(X(W - 26), dy - H); g.quadraticCurveTo(X(W - 18), dy - H, X(W - 12), dy - H + 6); g.lineTo(X(W + 8), dy - 4); g.quadraticCurveTo(X(W + 11), dy, X(W + 8), dy + 4);
      g.lineTo(X(W - 12), dy + H - 6); g.quadraticCurveTo(X(W - 18), dy + H, X(W - 26), dy + H); g.lineTo(X(-W + 12), dy + H);
      g.quadraticCurveTo(X(-W), dy + H, X(-W + 4), dy + H - 10); g.lineTo(X(-W + 14), dy); g.lineTo(X(-W + 4), dy - H + 10); g.quadraticCurveTo(X(-W), dy - H, X(-W + 12), dy - H); g.closePath();
    } else if (kind === 'bowAny') {
      g.moveTo(-W + 18, dy - H); g.lineTo(W - 18, dy - H); g.lineTo(W + 8, dy); g.lineTo(W - 18, dy + H); g.lineTo(-W + 18, dy + H); g.lineTo(-W - 8, dy); g.closePath();
    } else g.ellipse(0, dy, W, H, 0, 0, TAU);
  };
  g.lineJoin = 'round';
  body(12, 2); g.fillStyle = 'rgba(0,0,0,.55)'; g.fill();
  body(9); g.fillStyle = mix(deep, '#000000', 0.35); g.fill(); g.lineWidth = 6; g.strokeStyle = g.fillStyle; g.stroke();
  body(0); g.lineWidth = 7; g.strokeStyle = gold ? '#fff3c4' : '#f6f1ff'; g.stroke();
  g.fillStyle = lin(g, 0, -h, 0, h, hi, col, deep); g.fill();
  body(1, -9); g.fillStyle = lin(g, 0, -h, 0, h, mix(deep, '#000000', 0.5), mix(deep, col, 0.35)); g.fill();
  if (kind === 'bowR' || kind === 'bowL') { const d = kind === 'bowR' ? 1 : -1; chevron(g, -d * 12, 0, 13, d, 8, hi); chevron(g, d * 12, 0, 13, d, 8, '#ffffff'); }
  else if (kind === 'bowAny') { chevron(g, -24, 0, 11, -1, 7, '#ffffff'); chevron(g, 24, 0, 11, 1, 7, '#ffffff'); g.fillStyle = hi; g.fillRect(-22, -3.5, 44, 7); }
  else { g.save(); g.scale(1, 0.72); if (gold) { star(g, 0, 0, 24, 5, 0.5); } else shapePath(g, S.shape, 0, 2, 15); g.fillStyle = '#ffffff'; g.fill(); g.restore(); }
  g.save(); body(0); g.clip(); ell(g, -8, -h + 6, w * 0.7, 7, 'rgba(255,255,255,.35)'); g.restore();
  gems.set(key, c); return c;
}

export class Highway {
  constructor() {
    this.press = [0, 0, 0, 0]; this.flash = [0, 0, 0, 0]; this.missF = [0, 0, 0, 0]; this.ring = [0, 0, 0, 0];
    this.bowPos = 0; this.bowTarget = 0; this.bowTilt = 0; this.bowKick = 0; this.bowGlow = 0; this.bowDir = 1; this.travel = 0; this.travelLeft = 0;
    this.power = 0; this.time = 0; this.vib = 0; this.alpha = 1; this.side = [0, 0]; this.wrong = 0;
    this.speed = 1; this.tiltS = 0;
  }
  // Geometry in screen pixels.
  layout({ cx, top, hit, width, bottom }) {
    Object.assign(this, { cx, top, hitY: hit, W: width, bottom });
    this.laneW = width / 4; this.k = 2.6; // perspective strength
    this.board = null;
  }
  // z: 0 at the hit line, 1 at the horizon.
  depth(z) { return 1 / (1 + this.k * z); }
  yAt(z) { const s = this.depth(z), s1 = this.depth(1); return this.top + (this.hitY - this.top) * (s - s1) / (1 - s1); }
  xAt(lane, z) { return this.cx + (lane - 1.5) * this.laneW * this.depth(z); }
  zAtY(y) { const s1 = this.depth(1), s = (y - this.top) / (this.hitY - this.top) * (1 - s1) + s1; return (1 / s - 1) / this.k; }
  laneAt(x, y) { const z = clamp(this.zAtY(Math.max(y, this.top + 1)), -0.2, 1); return (x - this.cx) / (this.laneW * this.depth(z)) + 2; }

  reset() { this.press.fill(0); this.flash.fill(0); this.missF.fill(0); this.ring.fill(0); this.power = 0; this.travelLeft = 0; this.bowGlow = 0; this.vib = 0; }

  onHit(n, dir, dur) {
    const lanes = n.kind === 'open' ? [0, 1, 2, 3] : n.lane2 >= 0 ? [n.lane, n.lane2] : [n.lane];
    for (const l of lanes) { this.flash[l] = 1; this.ring[l] = 1; }
    if (n.kind === 'pizz') return;
    this.bowTilt = n.kind === 'open' ? 0 : ((n.lane2 >= 0 ? n.lane - 0.5 : n.lane) - 1.5);
    if (n.kind === 'slur') { if (this.travelLeft <= 0.05) { this.travel = this.bowDir * 0.5; this.travelLeft = 0.15; } return; }
    this.bowDir = dir; this.bowKick = 1; this.bowGlow = 1; this.side[dir > 0 ? 1 : 0] = 1;
    const d = Math.max(T.bowMinSec, dur), use = clamp(0.35 + dur * 0.9, 0.4, 1.7);
    let from = this.bowPos, to = from + dir * use;
    if (Math.abs(to) > 1) { to = dir; if (Math.abs(to - from) < use * 0.6) { from = clamp(to - dir * use, -1, 1); this.bowPos = lerp(this.bowPos, from, 0.7); } }
    this.travel = (to - this.bowPos) / d; this.travelLeft = d;
  }
  onMiss(n) { if (n.kind === 'open') this.missF.fill(0.8); else { this.missF[n.lane] = 1; if (n.lane2 >= 0) this.missF[n.lane2] = 1; } this.travelLeft = 0; }

  update(dt, e) {
    this.time += dt;
    for (let i = 0; i < 4; i++) {
      this.press[i] = e && e.down[i] > 0 ? 1 : damp(this.press[i], 0, 22, dt);
      this.flash[i] = Math.max(0, this.flash[i] - dt * 5); this.ring[i] = Math.max(0, this.ring[i] - dt * 3.5); this.missF[i] = Math.max(0, this.missF[i] - dt * 3);
    }
    for (const h of e ? e.holds : []) { this.flash[h.lane] = Math.max(this.flash[h.lane], 0.6 + 0.15 * Math.sin(this.time * 40)); if (h.lane2 >= 0) this.flash[h.lane2] = this.flash[h.lane]; }
    if (this.travelLeft > 0) { const s = Math.min(dt, this.travelLeft); this.bowPos = clamp(this.bowPos + this.travel * s, -1, 1); this.travelLeft -= dt; }
    this.bowKick = damp(this.bowKick, 0, 14, dt); this.bowGlow = damp(this.bowGlow, e && e.holds.length ? 0.6 : 0, 6, dt);
    this.tiltS = damp(this.tiltS, this.bowTilt, T.bowTiltRate, dt);
    this.side[0] = damp(this.side[0], 0, 8, dt); this.side[1] = damp(this.side[1], 0, 8, dt); this.wrong = damp(this.wrong, 0, 6, dt);
    this.power = damp(this.power, e && (e.cresc || e.boost > 1) ? 1 : 0, 6, dt);
    this.vib = damp(this.vib, e && e.vibrating ? 1 : 0, 12, dt);
  }

  quad(g, l0, l1, z0, z1) { // lane-space quad; l in lane units where lane centres are 0..3
    g.beginPath(); g.moveTo(this.xAt(l0, z0), this.yAt(z0)); g.lineTo(this.xAt(l1, z0), this.yAt(z0)); g.lineTo(this.xAt(l1, z1), this.yAt(z1)); g.lineTo(this.xAt(l0, z1), this.yAt(z1)); g.closePath();
  }

  bake(accent) {
    const pad = this.W * 0.3, x0 = Math.floor(this.cx - this.W / 2 - pad), w = Math.ceil(this.W + pad * 2), y0 = Math.floor(this.top), h = Math.ceil(this.bottom - this.top);
    const c = canvas(w, h), g = c.getContext('2d'); g.translate(-x0, -y0);
    const zn = this.zAtY(this.bottom);
    // body of the instrument peeking out beneath the board
    this.quad(g, -0.72, 3.72, zn, 1); g.fillStyle = lin(g, 0, this.top, 0, this.bottom, 'rgba(60,20,10,0)', 'rgba(90,30,12,.9)', 'rgba(40,12,8,.95)'); g.fill();
    this.quad(g, -0.56, 3.56, zn, 1); g.fillStyle = lin(g, 0, this.top, 0, this.bottom, [0, 'rgba(14,10,20,0)'], [0.25, 'rgba(16,11,22,.86)'], [1, 'rgba(10,8,14,.95)']); g.fill();
    // ebony grain
    g.save(); this.quad(g, -0.56, 3.56, zn, 1); g.clip();
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) { const l = -0.56 + r() * 4.12; g.strokeStyle = `rgba(255,220,200,${0.012 + r() * 0.025})`; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(this.xAt(l, zn), this.yAt(zn)); g.lineTo(this.xAt(l + (r() - 0.5) * 0.1, 1), this.yAt(1)); g.stroke(); }
    for (let i = 0; i < 4; i++) { this.quad(g, i - 0.5, i + 0.5, zn, 1); g.fillStyle = lin(g, 0, this.top, 0, this.hitY, rgba(STRINGS[i].color, 0), rgba(STRINGS[i].color, 0.07)); g.fill(); }
    g.restore();
    // fade the far end
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = lin(g, 0, this.top, 0, this.top + (this.hitY - this.top) * 0.3, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)'); g.fillRect(x0, y0, w, h); g.globalCompositeOperation = 'source-over';
    this.board = { c, x: x0, y: y0, accent };
  }

  draw(g, e, t, sc, opts = {}) {
    if (!this.board) this.bake(opts.accent);
    this.anyWay = e.chart.L.anyWay;
    const L = e.chart.L, look = L.approachSec / this.speed, zn = this.zAtY(this.bottom);
    const Z = time => (time - t) / look;
    const lw = this.laneW, u = lw / 100;
    g.save(); g.globalAlpha = this.alpha;
    g.drawImage(this.board.c, this.board.x, this.board.y);
    const pw = this.power, railCol = pw > 0.5 ? GOLD : (opts.accent || '#e8c27a');

    // crescendo wash
    if (pw > 0.02) {
      g.globalCompositeOperation = 'lighter';
      this.quad(g, -0.56, 3.56, zn, 1); g.fillStyle = lin(g, 0, this.top, 0, this.hitY, 'rgba(255,170,40,0)', `rgba(255,150,40,${0.22 * pw})`); g.fill();
      for (let i = 0; i < 10; i++) { const z = 1 - ((this.time * 0.9 + i * 0.1) % 1), l = -0.4 + ((i * 0.618) % 1) * 3.8; g.strokeStyle = `rgba(255,220,130,${0.35 * pw * (1 - z)})`; g.lineWidth = 2 * u * this.depth(z) + 0.5; g.beginPath(); g.moveTo(this.xAt(l, z), this.yAt(z)); g.lineTo(this.xAt(l, z + 0.12), this.yAt(z + 0.12)); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
    }
    // rails
    for (const l of [-0.58, 3.58]) {
      g.strokeStyle = lin(g, 0, this.top, 0, this.hitY, rgba(railCol, 0), rgba(railCol, 0.9)); g.lineWidth = 4 * u + 1;
      g.beginPath(); g.moveTo(this.xAt(l, zn), this.yAt(zn)); g.lineTo(this.xAt(l, 1), this.yAt(1)); g.stroke();
      const o = l < 1 ? -0.1 : 0.1; g.lineWidth = 1.5 * u + 0.5; g.globalAlpha = this.alpha * 0.5;
      g.beginPath(); g.moveTo(this.xAt(l + o, zn), this.yAt(zn)); g.lineTo(this.xAt(l + o, 1), this.yAt(1)); g.stroke(); g.globalAlpha = this.alpha;
    }
    // beat lines
    const spb = sc.spb, b0 = Math.max(0, Math.ceil(t / spb - 0.3));
    for (let b = b0; b * spb < t + look && b <= sc.beats; b++) {
      const z = Z(b * spb); if (z < zn) continue;
      const bar = b % sc.metre === 0, a = clamp((1 - z) * 3);
      g.strokeStyle = bar ? `rgba(255,235,210,${0.26 * a})` : `rgba(255,235,210,${0.09 * a})`; g.lineWidth = (bar ? 3 : 1.5) * this.depth(z) * u + 0.5;
      const y = this.yAt(z); g.beginPath(); g.moveTo(this.xAt(-0.56, z), y); g.lineTo(this.xAt(3.56, z), y); g.stroke();
      const zz = z + spb * 2 / look;
      if (bar && zz < 1) ell(g, this.cx, this.yAt(zz), 9 * u * this.depth(zz), 4 * u * this.depth(zz), `rgba(255,240,220,${0.10 * a})`);
    }
    // strings
    const held = [0, 0, 0, 0]; for (const h of e.holds) { held[h.lane] = 1; if (h.lane2 >= 0) held[h.lane2] = 1; }
    for (let i = 0; i < 4; i++) {
      const S = STRINGS[i], act = Math.max(this.flash[i], held[i] * 0.8, this.press[i] * 0.25);
      if (this.press[i] > 0.02 || this.flash[i] > 0.02) {
        g.globalCompositeOperation = 'lighter'; this.quad(g, i - 0.46, i + 0.46, 0, 0.55);
        g.fillStyle = lin(g, 0, this.yAt(0.55), 0, this.hitY, rgba(S.color, 0), rgba(S.color, 0.10 * this.press[i] + 0.22 * this.flash[i])); g.fill(); g.globalCompositeOperation = 'source-over';
      }
      const wdt = S.gauge * u * 1.15;
      const xa = this.xAt(i, zn), ya = this.yAt(zn), xb = this.xAt(i, 1), yb = this.yAt(1), wb = wdt * this.depth(1);
      g.beginPath(); g.moveTo(xa - wdt, ya); g.lineTo(xa + wdt, ya); g.lineTo(xb + wb, yb); g.lineTo(xb - wb, yb); g.closePath();
      g.fillStyle = lin(g, 0, yb, 0, ya, rgba(S.color, 0), act > 0.3 ? mix(S.color, '#ffffff', 0.3) : rgba(mix(S.color, '#8a8494', 0.45), 0.75)); g.fill();
      if (act > 0.3) { // standing wave
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(S.glow, 0.7 * act); g.lineWidth = 1.5 + u;
        for (const ph of [0, 2.1, 4.2]) {
          g.beginPath();
          for (let k = 0; k <= 24; k++) { const z = k / 24 * 0.8, amp = Math.sin(k / 24 * Math.PI) * Math.sin(this.time * 70 + ph + k * 0.8) * (5 + this.vib * 5) * u * act * this.depth(z); const X = this.xAt(i, z) + amp, Y = this.yAt(z); k ? g.lineTo(X, Y) : g.moveTo(X, Y); }
          g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
      }
    }

    // ---- notes in view
    const ns = e.notes; let i0 = Math.min(e.next, ns.length);
    while (i0 > 0 && ns[i0 - 1].t > t - 6) i0--;
    let i1 = i0; while (i1 < ns.length && ns[i1].t < t + look) i1++;
    const isGold = n => n.phrase >= 0 && !e.broken.has(n.phrase) && !e.cresc;

    // tails and slurs
    for (let i = i0; i < i1; i++) {
      const n = ns[i]; if (n.st === 3) continue;
      const col = isGold(n) ? GOLD : STRINGS[n.lane].color;
      if (n.kind === 'slur' && n.st !== 1 && n.t - ns[n.from].t < 0.4) {
        const p = ns[n.from], za = Math.max(Z(p.t), p.st === 1 ? 0 : zn), zb = Math.min(1, Z(n.t));
        if (zb > za) {
          g.strokeStyle = n.st === 2 ? 'rgba(120,110,130,.3)' : rgba(mix(col, '#ffffff', 0.5), 0.55 * clamp((1 - zb) * 4 + 0.2)); g.lineWidth = 7 * u * this.depth((za + zb) / 2); g.lineCap = 'round';
          const xa = this.xAt(p.lane, za), ya = this.yAt(za), xb = this.xAt(n.lane, zb), yb = this.yAt(zb);
          g.beginPath(); g.moveTo(xa, ya); g.bezierCurveTo(xa, lerp(ya, yb, 0.6), xb, lerp(ya, yb, 0.4), xb, yb); g.stroke();
        }
      }
      if (!n.len || n.hold === 2) continue;
      const za = Math.max(n.hold === 1 ? 0 : Math.max(zn, n.st === 1 ? 0 : -0.05), Z(n.t)), zb = Math.min(1, Z(n.t + n.len));
      if (zb <= za) continue;
      for (const l of n.lane2 >= 0 ? [n.lane, n.lane2] : [n.lane]) this.tail(g, n, l, za, zb, n.lane2 >= 0 && !isGold(n) ? STRINGS[l].color : col, t, look);
    }

    // receptors
    this.receptors(g, e, u);

    // heads, far to near
    for (let i = i1 - 1; i >= i0; i--) {
      const n = ns[i];
      if (n.st === 1 || n.st === 3) continue;
      const z = Z(n.t); if (z < zn - 0.02 || z > 1) continue;
      const s = this.depth(z), y = this.yAt(z), a = clamp((1 - z) * 5) * (n.st === 2 ? 0.35 : 1);
      g.globalAlpha = this.alpha * a;
      const gold = isGold(n) && n.st === 0, manual = e.needsBow(n);
      const kind = n.kind === 'pizz' ? 'pizz' : manual ? (L.anyWay ? 'bowAny' : n.dir > 0 ? 'bowR' : 'bowL') : n.kind === 'slur' && !e.auto ? 'slur' : 'tap';
      const gw = lw * (kind === 'tap' || kind === 'slur' || kind === 'pizz' ? 1.3 : 1.16) * s, gh = gw * 0.86;
      if (n.kind === 'open') { this.openBar(g, n, z, s, gold, manual); continue; }
      if (gold) { g.globalCompositeOperation = 'lighter'; glow(g, GOLD, this.xAt(n.lane, z), y, gw * 0.75, 0.55 + 0.25 * Math.sin(this.time * 10)); g.globalCompositeOperation = 'source-over'; }
      if (n.lane2 >= 0) {
        const xa = this.xAt(n.lane2, z), xb = this.xAt(n.lane, z);
        g.fillStyle = gold ? GOLD : '#f6f1ff'; g.fillRect(xa, y - 5 * u * s, xb - xa, 10 * u * s);
        g.drawImage(gem(n.lane2, kind, gold), xa - gw / 2, y - gh * 56 / 120, gw, gh);
      }
      const x = this.xAt(n.lane, z);
      if (n.kind === 'turn') {
        const r = lw * 0.36 * s;
        g.save(); g.translate(x, y); g.scale(1, 0.7); circle(g, 0, 0, r * 1.15, '#17101c'); g.lineWidth = r * 0.22; g.strokeStyle = gold ? GOLD : STRINGS[n.lane].glow; g.stroke(); g.restore();
        const d = n.dir; g.save(); g.translate(x, y); g.scale(1, 0.8);
        if (manual && L.anyWay) { chevron(g, -r * 0.4, 0, r * 0.42, -1, r * 0.26, '#fff'); chevron(g, r * 0.4, 0, r * 0.42, 1, r * 0.26, '#fff'); }
        else if (manual) { chevron(g, -d * r * 0.25, 0, r * 0.5, d, r * 0.28, STRINGS[n.lane].glow); chevron(g, d * r * 0.3, 0, r * 0.5, d, r * 0.28, '#fff'); }
        else { circle(g, 0, 0, r * 0.5, '#fff'); }
        g.restore();
        continue;
      }
      g.drawImage(gem(n.lane, kind, gold), x - gw / 2, y - gh * 56 / 120, gw, gh);
    }
    g.globalAlpha = this.alpha;

    // flames over receptors
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const f = this.flash[i]; if (f < 0.02) continue;
      const x = this.xAt(i, 0), col = pw > 0.5 ? GOLD : STRINGS[i].color, fl = FEEL.flash ? (opts.flash ?? 1) : 0;
      glow(g, col, x, this.hitY, lw * (0.9 + f * 0.5), f * (0.35 + 0.5 * fl));
      const hgt = lw * (0.5 + 1.1 * f) * (held[i] ? 0.9 + Math.sin(this.time * 31 + i) * 0.12 : 1);
      g.fillStyle = lin(g, 0, this.hitY - hgt, 0, this.hitY, rgba(col, 0), rgba(col, 0.75 * f));
      g.beginPath(); g.moveTo(x - lw * 0.36, this.hitY); g.quadraticCurveTo(x - lw * 0.3, this.hitY - hgt * 0.5, x + Math.sin(this.time * 20 + i * 3) * lw * 0.06, this.hitY - hgt); g.quadraticCurveTo(x + lw * 0.3, this.hitY - hgt * 0.5, x + lw * 0.36, this.hitY); g.fill();
      glow(g, '#ffffff', x, this.hitY, lw * 0.5, f * 0.7 * fl, 0.6);
      if (this.ring[i] > 0) { const q = 1 - this.ring[i]; g.strokeStyle = rgba(STRINGS[i].glow, this.ring[i]); g.lineWidth = 5 * u * this.ring[i] + 1; g.beginPath(); g.ellipse(x, this.hitY, lw * (0.4 + q * 0.35), lw * (0.4 + q * 0.35) * 0.55, 0, 0, TAU); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    this.drawBow(g, e, u, opts);
    g.restore();
  }

  tail(g, n, l, za, zb, col, t, look) {
    const live = n.hold === 1, dead = n.st === 2 || n.hold === 3;
    const c = dead ? '#5a5464' : col, w = live ? 0.2 : 0.16;
    const steps = n.vib || (live && this.vib > 0.05) ? 28 : 1;
    const amp = n.vib ? 0.07 : 0, wob = live ? this.vib * 0.09 : 0;
    const L = [], R = [];
    for (let k = 0; k <= steps; k++) {
      const z = lerp(za, zb, k / steps), tt = t + z * look;
      const off = (amp + wob) ? Math.sin(tt * 34 - (live ? this.time * 20 * this.vib : 0)) * (amp + wob) * clamp((tt - n.t) * 5 + (n.kind === 'turn' ? 1 : 0)) : 0;
      const endTaper = zb < 1 && !n.tied ? clamp((zb - z) * 30 + 0.35) : 1;
      L.push(this.xAt(l + off - w * endTaper, z), this.yAt(z)); R.push(this.xAt(l + off + w * endTaper, z), this.yAt(z));
    }
    g.beginPath(); g.moveTo(L[0], L[1]); for (let k = 2; k < L.length; k += 2) g.lineTo(L[k], L[k + 1]); for (let k = R.length - 2; k >= 0; k -= 2) g.lineTo(R[k], R[k + 1]); g.closePath();
    if (live) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(this.vib > 0.3 && n.vib ? GOLD : c, 0.75); g.fill(); }
    else { g.fillStyle = rgba(c, dead ? 0.5 : 0.62); g.fill(); }
    g.strokeStyle = dead ? 'rgba(255,255,255,.1)' : live ? '#ffffff' : rgba(mix(c, '#ffffff', 0.55), 0.9); g.lineWidth = Math.max(1, this.laneW * 0.035);
    g.beginPath(); for (let k = 0; k < L.length; k += 2) { const x = (L[k] + R[k]) / 2; k ? g.lineTo(x, L[k + 1]) : g.moveTo(x, L[k + 1]); } g.stroke();
    g.globalCompositeOperation = 'source-over';
  }

  openBar(g, n, z, s, gold, manual) {
    const y = this.yAt(z), xa = this.xAt(-0.5, z), xb = this.xAt(3.5, z), h = this.laneW * 0.2 * s, u = this.laneW / 100 * s;
    const c1 = gold ? GOLD : '#c58bff', c2 = gold ? '#a85a00' : '#5a1fb0';
    g.globalCompositeOperation = 'lighter'; glow(g, c1, (xa + xb) / 2, y, (xb - xa) * 0.6, 0.35, 0.3); g.globalCompositeOperation = 'source-over';
    rrect(g, xa, y - h + 6 * u, xb - xa, h * 2, h); g.fillStyle = 'rgba(20,0,40,.8)'; g.fill();
    rrect(g, xa, y - h, xb - xa, h * 2, h); g.fillStyle = lin(g, 0, y - h, 0, y + h, '#ffffff', c1, c2); g.fill(); g.lineWidth = 3 * u + 1; g.strokeStyle = '#fff'; g.stroke();
    for (let k = 0; k < 7; k++) {
      const q = ((k / 7 + this.time * 0.8 * (manual ? n.dir : 1)) % 1 + 1) % 1, x = lerp(xa + h, xb - h, q);
      if (manual) chevron(g, x, y, h * 0.55, this.anyWay ? (k % 2 ? 1 : -1) : n.dir, 5 * u + 1, 'rgba(40,10,70,.85)');
      else circle(g, lerp(xa + h * 1.5, xb - h * 1.5, k / 6), y, h * 0.3, 'rgba(40,10,70,.7)');
    }
  }

  receptors(g, e, u) {
    const y = this.hitY, lw = this.laneW;
    const xa = this.xAt(-0.6, 0), xb = this.xAt(3.6, 0);
    g.fillStyle = lin(g, xa, 0, xb, 0, 'rgba(255,230,190,0)', 'rgba(255,230,190,.55)', 'rgba(255,230,190,0)'); g.fillRect(xa, y - 1.5 * u, xb - xa, 3 * u);
    for (let i = 0; i < 4; i++) {
      const S = STRINGS[i], x = this.xAt(i, 0), p = this.press[i], r = lw * 0.4 * (1 - p * 0.08);
      g.save(); g.translate(x, y + p * 3 * u); g.scale(1, 0.56);
      circle(g, 0, 10, r * 1.08, 'rgba(0,0,0,.6)');
      circle(g, 0, 0, r, p > 0.5 ? mix(S.deep, S.color, 0.5) : '#17121c');
      g.lineWidth = r * 0.2; g.strokeStyle = this.missF[i] > 0.1 ? mix(S.color, '#ff2020', this.missF[i]) : mix(S.color, '#ffffff', p * 0.6); g.stroke();
      g.lineWidth = r * 0.06; g.strokeStyle = 'rgba(255,255,255,.5)'; circle(g, 0, 0, r * 0.72); g.stroke();
      shapePath(g, S.shape, 0, 0, r * 0.3); g.fillStyle = rgba(S.glow, 0.35 + p * 0.65); g.fill();
      g.restore();
      if (this.missF[i] > 0.05) { g.strokeStyle = `rgba(255,70,70,${this.missF[i]})`; g.lineWidth = 4 * u; const d = r * 0.35; g.beginPath(); g.moveTo(x - d, y - d * 0.6); g.lineTo(x + d, y + d * 0.6); g.moveTo(x + d, y - d * 0.6); g.lineTo(x - d, y + d * 0.6); g.stroke(); }
    }
  }

  drawBow(g, e, u, opts) {
    const lw = this.laneW, len = this.W * (opts.bowLen || 1.1), y = this.hitY + Math.min(lw * 0.4, 46) + this.bowKick * 3 * u;
    const x = this.cx + this.bowPos * this.W * (opts.bowTravel || 0.16), manual = !e.auto;
    // frog on the right, so drawing right (+) is a down-bow
    g.save(); g.translate(x, y); g.rotate(this.tiltS * 0.018 + this.bowDir * this.bowKick * 0.006);
    const x0 = -len / 2, x1 = len / 2, th = clamp(8 * u, 4, 11);
    if (!opts.noBow) {
      g.globalAlpha = this.alpha * (manual ? 1 : 0.85);
      if (this.bowGlow > 0.03 || this.power > 0.1) { g.globalCompositeOperation = 'lighter'; const c = this.power > 0.5 ? GOLD : '#ffe8c0'; g.strokeStyle = rgba(c, 0.25 * Math.max(this.bowGlow, this.power * 0.7)); g.lineWidth = th * 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0); g.stroke(); g.globalCompositeOperation = 'source-over'; }
      // hair
      g.fillStyle = this.wrong > 0.1 ? '#ff8080' : '#fff6e2'; g.fillRect(x0 + th, -th * 1.5, len - th * 9, th * 0.95);
      g.fillStyle = 'rgba(160,130,100,.5)'; g.fillRect(x0 + th, -th * 1.05, len - th * 9, Math.max(1, th * 0.15));
      // stick
      g.strokeStyle = lin(g, 0, 0, 0, th * 1.4, '#d07a44', '#7a2e14', '#3a1208'); g.lineWidth = th * 1.15; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, th * 0.2); g.quadraticCurveTo(0, th * 0.1, x1, th * 0.9); g.stroke();
      // tip
      poly(g, [x0 - th * 0.6, th * 0.9, x0 + th * 2.4, th * 0.6, x0 + th * 1.6, -th * 1.7, x0 - th * 0.2, -th * 1.7], '#f4ead6');
      // frog
      const fx = x1 - th * 11;
      poly(g, [fx, th * 0.6, fx + th * 8, th * 0.8, fx + th * 8, -th * 2.2, fx + th * 1.5, -th * 2.2, fx, -th * 1.4], '#15100f', 'rgba(255,255,255,.35)', 1);
      circle(g, fx + th * 4.6, -th * 0.7, th * 0.75, '#e8f4ff'); g.fillStyle = '#d8d8e0'; g.fillRect(fx - th * 0.2, -th * 1.8, th * 1.3, th * 1.6);
      g.fillStyle = '#c9c9d6'; g.fillRect(fx - th * 9, th * 0.05, th * 6, th * 1.1); g.fillStyle = '#e0c070'; g.fillRect(x1, th * 0.2, th * 2.4, th * 1.4);
      // motion streaks
      if (this.bowKick > 0.05) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,240,220,${this.bowKick * 0.5})`; g.lineWidth = 2 * u + 1; const tx = this.bowDir > 0 ? x0 : x1; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(tx, (k - 1) * th * 1.6); g.lineTo(tx - this.bowDir * lw * (0.6 + k * 0.3) * this.bowKick, (k - 1) * th * 1.6); g.stroke(); } g.globalCompositeOperation = 'source-over'; }
      g.globalAlpha = this.alpha;
    }
    g.restore();
  }
}
export { chevron, shapePath, gem };
