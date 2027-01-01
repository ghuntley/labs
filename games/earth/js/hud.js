// Formatting and the 2D overlay: labels, markers and the altitude tape.
import { clamp, smooth, latLonDeg, sub, dot, len, rayEllipsoid } from './geo.js';
import { project } from './camera.js';

export function fmtDist(m) {
  const a = Math.abs(m);
  if (a < 1000) return [String(Math.round(m)), 'm'];
  if (a < 10000) return [(m / 1000).toFixed(2), 'km'];
  if (a < 100000) return [(m / 1000).toFixed(1), 'km'];
  return [Math.round(m / 1000).toLocaleString('en-US'), 'km'];
}
export const distText = (m) => fmtDist(m).join(' ');
export function fmtSpeed(v) {
  if (v < 1) return '0 m/s';
  if (v < 1000) return `${Math.round(v * 3.6).toLocaleString('en-US')} km/h`;
  if (v < 1e6) return `${(v / 1000).toFixed(v < 1e5 ? 1 : 0)} km/s`;
  return `${Math.round(v / 1000).toLocaleString('en-US')} km/s`;
}
export function fmtCoord(n, range = 1e6) {
  const [la, lo] = latLonDeg(n), d = range > 1e6 ? 2 : range > 2e4 ? 3 : 4;
  return `${Math.abs(la).toFixed(d)}° ${la < 0 ? 'S' : 'N'}  ${Math.abs(lo).toFixed(d)}° ${lo < 0 ? 'W' : 'E'}`;
}
export function layerName(alt, agl) {
  if (alt > 3e7) return 'High orbit';
  if (alt > 2e6) return 'Medium orbit';
  if (alt > 1.6e5) return 'Low orbit';
  if (alt > 1e5) return 'Edge of space';
  if (alt > 5e4) return 'Mesosphere';
  if (alt > 1.2e4) return 'Stratosphere';
  if (agl > 3000) return 'Troposphere';
  if (agl > 300) return 'Low flight';
  return 'Surface';
}
export const fmtClock = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const css = (c, a = 1) => `rgba(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0},${a})`;

const MARKS = [[35786000, 'Geostationary'], [20200000, 'GPS orbit'], [408000, 'Space station'], [100000, 'Edge of space'], [11000, 'Airliners'], [330, 'Eiffel Tower']];

export class Overlay {
  constructor(canvas, tape) {
    this.c = canvas; this.x = canvas.getContext('2d');
    this.tc = tape; this.tx = tape.getContext('2d');
    this.hits = [];
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = Math.min(dpr, 2);
    this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr);
    const r = this.tc.getBoundingClientRect();
    this.tw = r.width; this.th = r.height;
    this.tc.width = Math.max(1, Math.round(r.width * this.dpr)); this.tc.height = Math.max(1, Math.round(r.height * this.dpr));
  }
  begin(cam) {
    this.cam = cam; this.aspect = this.w / this.h;
    const x = this.x; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, this.w, this.h);
    this.boxes = []; this.hits = [];
  }
  toScreen(p) { const q = project(this.cam, p, this.aspect); return q && { x: (q.x * 0.5 + 0.5) * this.w, y: (0.5 - q.y * 0.5) * this.h, d: q.d }; }
  occluded(p) {
    const v = sub(p, this.cam.pos), d = len(v);
    const t = rayEllipsoid(this.cam.pos, [v[0] / d, v[1] / d, v[2] / d], -2000);
    return t > 0 && t < d - Math.max(2000, d * 0.01);
  }
  claim(x, y, w, h) {
    for (const b of this.boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false;
    this.boxes.push([x, y, w, h]); return true;
  }
  text(s, x, y, { size = 13, weight = 600, color = '#fff', align = 'left', font = 'sans', alpha = 1, spacing = 0 } = {}) {
    const c = this.x;
    c.font = `${weight} ${size}px ${font === 'serif' ? "'Instrument Serif', Georgia, serif" : "'Instrument Sans', system-ui, sans-serif"}`;
    c.textAlign = align; c.textBaseline = 'middle'; c.globalAlpha = alpha;
    if ('letterSpacing' in c) c.letterSpacing = spacing + 'px';
    c.lineJoin = 'round'; c.lineWidth = 3.5; c.strokeStyle = 'rgba(4,8,16,0.55)'; c.strokeText(s, x, y);
    c.fillStyle = color; c.fillText(s, x, y);
    c.globalAlpha = 1;
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  }
  width(s, size = 13, weight = 600) { this.x.font = `${weight} ${size}px 'Instrument Sans', system-ui, sans-serif`; return this.x.measureText(s).width; }

  // A labelled point. kind: site | done | target | city | nature | region | peer | ping
  label(p, s, o = {}) {
    const q = this.toScreen(p);
    if (!q || q.x < -50 || q.y < -20 || q.x > this.w + 50 || q.y > this.h + 20) return null;
    if (!o.through && this.occluded(p)) return null;
    const c = this.x, a = o.alpha ?? 1, kind = o.kind || 'city';
    if (a <= 0.02) return null;
    if (kind === 'region') {
      const w = s.length * 11;
      if (!this.claim(q.x - w / 2, q.y - 10, w, 20)) return null;
      this.text(s.toUpperCase(), q.x, q.y, { size: 12, weight: 500, align: 'center', alpha: a * 0.7, spacing: 3 });
      return q;
    }
    const big = kind === 'site' || kind === 'done' || kind === 'target' || kind === 'peer' || kind === 'ping';
    const size = big ? 14 : 12.5, w = this.width(s, size) + (o.sub ? 0 : 0);
    const col = o.color || (kind === 'target' ? '#ffc46b' : kind === 'done' ? '#8ff0c0' : '#fff');
    const ty = o.above ? q.y - 22 : q.y;
    const tx = o.above ? q.x - w / 2 : q.x + 12;
    const free = this.claim(tx - 14, ty - 11, w + 20, o.sub ? 36 : 22);
    if (!free && !o.force) return null;
    c.globalAlpha = a; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.8;
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 4;
    c.beginPath();
    if (kind === 'site' || kind === 'done' || kind === 'target') {
      const r = kind === 'target' ? 8 : 6;
      c.moveTo(q.x, q.y - r); c.lineTo(q.x + r, q.y); c.lineTo(q.x, q.y + r); c.lineTo(q.x - r, q.y); c.closePath();
      if (kind === 'site') c.stroke(); else { c.fill(); c.stroke(); }
      if (kind === 'target') { c.beginPath(); c.arc(q.x, q.y, 13 + 3 * Math.sin((o.t || 0) * 4), 0, 7); c.globalAlpha = a * 0.6; c.stroke(); c.globalAlpha = a; }
    } else if (kind === 'peer') { if (!o.above) { c.moveTo(q.x, q.y - 6); c.lineTo(q.x + 5, q.y + 5); c.lineTo(q.x, q.y + 2); c.lineTo(q.x - 5, q.y + 5); c.closePath(); c.fill(); } }
    else if (kind === 'ping') { c.arc(q.x, q.y, 5, 0, 7); c.fill(); }
    else if (kind === 'nature') { c.moveTo(q.x, q.y - 4); c.lineTo(q.x + 4, q.y + 3); c.lineTo(q.x - 4, q.y + 3); c.closePath(); c.stroke(); }
    else { c.arc(q.x, q.y, 2.6, 0, 7); c.fill(); }
    c.shadowBlur = 0; c.globalAlpha = 1;
    if (free || o.force) {
      this.text(s, tx, ty, { size, weight: big ? 600 : 500, color: kind === 'target' || kind === 'peer' || kind === 'ping' ? col : '#fff', alpha: a * (big ? 1 : 0.85) });
      if (o.sub) this.text(o.sub, o.above ? q.x : tx, ty + 16, { size: 12, weight: 500, color: '#d5deeb', alpha: a * 0.9, align: o.above ? 'center' : 'left' });
    }
    if (o.data) this.hits.push({ x: q.x, y: q.y, x1: tx + w, data: o.data });
    return q;
  }
  hit(px, py) {
    let best = null, bd = 30;
    for (const h of this.hits) {
      const d = px >= h.x && px <= h.x1 && Math.abs(py - h.y) < 14 ? 5 : Math.hypot(px - h.x, py - h.y);
      if (d < bd) { bd = d; best = h.data; }
    }
    return best;
  }
  // Arrow on the screen edge toward an off-screen point.
  edge(p, s, col) {
    const cam = this.cam, v = sub(p, cam.pos);
    const q = this.toScreen(p), m = 46;
    if (q && q.x > m && q.x < this.w - m && q.y > m && q.y < this.h - m) return;
    let dx = dot(v, cam.right), dy = -dot(v, cam.up);
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const k = Math.min((this.w / 2 - m) / Math.abs(dx || 1e-6), (this.h / 2 - m - 40) / Math.abs(dy || 1e-6));
    const x = this.w / 2 + dx * k, y = this.h / 2 + dy * k, c = this.x;
    c.save(); c.translate(x, y); c.rotate(Math.atan2(dy, dx));
    c.fillStyle = col; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 6;
    c.beginPath(); c.moveTo(12, 0); c.lineTo(-6, -9); c.lineTo(-2, 0); c.lineTo(-6, 9); c.closePath(); c.fill(); c.restore();
    if (s) this.text(s, x - dx * 26, y - dy * 22 + (Math.abs(dx) > 0.7 ? 20 : 0), { align: dx > 0.5 ? 'right' : dx < -0.5 ? 'left' : 'center', color: col, size: 13 });
  }
  brackets(p, r, col, a = 1) {
    const q = this.toScreen(p); if (!q) return;
    const c = this.x, k = r * 0.35;
    c.strokeStyle = col; c.lineWidth = 2; c.globalAlpha = a; c.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(q.x + sx * r, q.y + sy * (r - k)); c.lineTo(q.x + sx * r, q.y + sy * r); c.lineTo(q.x + sx * (r - k), q.y + sy * r); }
    c.stroke(); c.globalAlpha = 1;
  }

  // Logarithmic altitude tape centred on the current altitude.
  tape(alt, marks = []) {
    const c = this.tx, w = this.tw, h = this.th;
    if (!w || !h) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, w, h);
    const L = Math.log10(Math.max(alt, 1)), ppu = h / 3.2, X = w - 8;
    const Y = (l) => h / 2 - (l - L) * ppu;
    const fade = (y) => smooth(0, h * 0.22, y) * smooth(h, h * 0.78, y);
    c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 3;
    c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 1;
    c.font = "500 11px 'Instrument Sans', system-ui, sans-serif"; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let d = Math.floor(L - 2); d <= Math.ceil(L + 2); d++) for (let m = 1; m < 10; m++) {
      const y = Y(d + Math.log10(m)); if (y < 0 || y > h) continue;
      c.globalAlpha = fade(y) * (m === 1 ? 0.9 : 0.4);
      c.fillRect(X - (m === 1 ? 12 : m === 5 ? 8 : 5), y, m === 1 ? 12 : m === 5 ? 8 : 5, 1);
      if (m === 1 && Math.abs(y - h / 2) > 12 && !MARKS.some(([v]) => Math.abs(Y(Math.log10(v)) - y) < 14)) { const v = 10 ** d; c.fillText(v >= 1000 ? `${(v / 1000).toLocaleString('en-US')} km` : `${v} m`, X - 17, y); }
    }
    for (const [v, name] of MARKS) {
      if (!name) continue;
      const y = Y(Math.log10(v)); if (y < 0 || y > h) continue;
      c.globalAlpha = fade(y); c.fillStyle = '#ffc46b';
      c.fillRect(X - 14, y - 0.5, 16, 1.5);
      c.font = "italic 400 15px 'Instrument Serif', Georgia, serif";
      if (Math.abs(y - h / 2) > 9) c.fillText(name, X - 19, y);
    }
    for (const mk of marks) {
      const y = clamp(Y(Math.log10(Math.max(mk.alt, 1))), 6, h - 6);
      c.globalAlpha = 0.95; c.fillStyle = mk.color; c.beginPath(); c.arc(X - 3, y, 3.5, 0, 7); c.fill();
    }
    c.globalAlpha = 1; c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(X + 1, h / 2); c.lineTo(X + 8, h / 2 - 5); c.lineTo(X + 8, h / 2 + 5); c.closePath(); c.fill();
    c.fillRect(X - 22, h / 2 - 1, 23, 2);
  }
}
