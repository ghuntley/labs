// Crisp 2D labels pinned to the 3D world: cores, shells, programs, callouts.
import { valueText, isEquation, FRAC, SUM } from './math.js';
import { isOpen, ST, PH } from './world.js';
import { SHELL, PROGRAMS } from './content.js';
import { CORE_Y } from './models.js';

export const SHELL_INFO = {
  [SHELL.N]: { tag: 'N', name: 'North shell', tip: 'Opposite poles attract: hit N with South', col: '#ff4d5e', how: 'Use South' },
  [SHELL.S]: { tag: 'S', name: 'South shell', tip: 'Opposite poles attract: hit S with North', col: '#4d94ff', how: 'Use North' },
  [SHELL.iron]: { tag: 'Fe', name: 'Iron shell', tip: 'Iron is attracted to either pole', col: '#c3cde0', how: 'Any pole' },
  [SHELL.volt]: { tag: 'ϟ', name: 'Live casing', tip: 'Surge while you share its copper, or get close', col: '#ffb347', how: 'Surge it' },
  [SHELL.ice]: { tag: '❄', name: 'Ice armour', tip: 'Add thermal energy: Heat melts ice', col: '#9fe6ff', how: 'Heat it' },
  [SHELL.water]: { tag: '≈', name: 'Water shield', tip: 'Remove thermal energy: Cool freezes water', col: '#5aa2ff', how: 'Cool it' },
  [SHELL.gloom]: { tag: '☾', name: 'Gloom', tip: 'Light travels straight: hit it with your Beam', col: '#c79bff', how: 'Beam it' },
  [SHELL.firewall]: { tag: '</>', name: 'Firewall', tip: "Bit's hack() breaks firewalls, or stand close to hack by hand", col: '#4dffa0', how: 'hack() it' },
};
export const HOW_TEXT = {
  attract: ['Opposite poles attract!', '#8fc0ff'], iron: ['Iron is attracted to both poles', '#dfe6f5'], shock: ['Current flows!', '#9fe0ff'],
  melt: ['Melted! Solid → liquid', '#ffb070'], freeze: ['Frozen! Liquid → solid', '#a8e4ff'], light: ['Light beats gloom!', '#ffe2a0'], reflect: ['Bank shot! Angle in = angle out', '#ffe2a0'],
  hack: ['Firewall hacked!', '#4dffa0'], relay: ['Shell overloaded', '#6dffc4'], vent: ['It overheated! Core exposed', '#ffd23f'], ally: ['Wingmate assist!', '#ffd23f'],
};
const KCOL = ['#ffd23f', '#4dffc3', '#ff9be0', '#8fd8ff'];
const DISPLAY = '"Unbounded", "Lexend", system-ui, sans-serif', BODY = '"Lexend", system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';

export class Overlay {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.pops = []; this.pt = {}; this.scale = 1; this.boxes = []; }
  setSize(w, h, dpr) { this.w = w; this.h = h; this.dpr = Math.min(2, dpr); this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr); this.u = Math.max(0.72, Math.min(1.5, Math.min(w, h * 1.6) / 1100)) * this.scale; }
  clear() { this.pops = []; this.lastCrash = 0; this.lastIns = -9; }
  pop(x, y, z, text, { col = '#fff', size = 20, life = 1.1, rise = 40, font = DISPLAY, weight = 800, delay = 0, sub = '' } = {}) {
    // stack pops born at the same spot
    let stack = 0; for (const p of this.pops) if (p.t < 0.5 && Math.hypot(p.x - x, p.z - z) < 2.5) stack++;
    if (this.pops.length > 28) this.pops.shift();
    this.pops.push({ x, y, z, text, col, size, life, rise, font, weight, t: -delay, off: stack * 30, sub });
  }
  handle(e, g, view) {
    const mine = e.by === g.host.me, v = view.foes.get(e.id), y = v?.core ? v.core.position.y + 1.6 : 3;
    const small = { font: BODY, weight: 700, size: 17 };
    switch (e.type) {
      case 'step': if (mine || !g.w.squad) this.pop(e.x, y, e.z, e.work, { col: KCOL[e.k], size: 21, life: 1.3 }); if (e.prime && mine) this.pop(e.x, y, e.z, `${e.to} is prime!`, { ...small, col: '#4dffc3', delay: 0.25, life: 1.3 }); break;
      case 'solve':
        this.pop(e.x, y, e.z, e.work, { col: '#fff', size: mine ? 24 : 16, life: 1.5 });
        if (mine) this.pop(e.x, y, e.z, e.tag ? `TAG TEAM +${e.pts}` : e.perfect && e.k !== 3 ? `PERFECT +${e.pts}` : `+${e.pts}`, { col: e.tag ? '#6dffc4' : '#ffd23f', size: 18, delay: 0.12, life: 1.3 });
        break;
      case 'miss': if (mine) this.pop(e.x, y, e.z, '✕', { col: '#ff5a6e', size: 30, life: 0.7 }); break;
      case 'bust': if (mine) { this.pop(e.x, y, e.z, e.work, { col: '#ff8a9a', size: 20, life: 1.4 }); this.pop(e.x, y, e.z, 'Overload! Core reset', { ...small, col: '#ff8a9a', delay: 0.1, life: 1.4 }); } break;
      case 'strip': { const h = HOW_TEXT[e.how]; if (h && (mine || !e.by || e.how === 'ally')) this.pop(e.x, y, e.z, h[0], { ...small, size: 18, col: h[1], life: 1.5 }); break; }
      case 'repel': if (mine) this.pop(v?.x ?? 0, y, v?.z ?? 0, 'Like poles repel! Try the other pole', { ...small, col: '#ffb0b8', life: 1.5 }); break;
      case 'crash': if (mine && (!this.lastCrash || g.time - this.lastCrash > 1.2)) { this.lastCrash = g.time; this.pop(e.x, 2, e.z, 'Smash!', { col: '#ffe0a0', size: 18, life: 0.8 }); } break;
      case 'surge':
        if (!mine) break;
        if (e.insul?.length && g.time - (this.lastIns || -9) > 5) { const f = view.foes.get(e.insul[0]); if (f) { this.lastIns = g.time; this.pop(f.x, 2.6, f.z, 'Rubber insulates!', { ...small, col: '#c8ccd8' }); } }
        if (e.sci === 'circuit' && e.hits.length >= 3) this.pop(e.x, 3, e.z, `Chain ×${e.hits.length}`, { col: '#9fe0ff', size: 20 });
        else if (e.hits.length >= 4) this.pop(e.x, 3, e.z, `×${e.hits.length} hit!`, { col: '#fff', size: 18, life: 0.9 });
        break;
      case 'dodge': this.pop(e.x, 2.6, e.z, 'Close call!', { col: '#bff4ff', size: 16, life: 0.8 }); break;
      case 'relay': this.pop(e.x, 4, e.z, `Relay freed +${e.pts}`, { col: '#6dffc4', size: 20, life: 1.6 }); break;
      case 'bridge': { const gp = g.arena.gaps[e.gap]; this.pop(gp.x, 2.5, gp.z, 'Gap bridged: now current can flow across', { ...small, size: 18, col: '#ffd080', life: 1.8 }); break; }
      case 'rest': if (v && (v.f.type === 'brute')) this.pop(v.x, y + 0.5, v.z, 'rest(): core open!', { col: '#6dffc4', size: 16, font: MONO, weight: 700, life: 1.4 }); break;
      case 'revive': { const q = g.w.players.get(e.id); if (q && e.by) this.pop(q.x, 3, q.z, 'Revived!', { col: '#6dffc4', size: 20 }); break; }
      case 'mark': if (v) this.pop(v.x, y, v.z, 'Tagged by wingmate', { ...small, size: 14, col: '#6dffc4' }); break;
      case 'pickup': if (e.kind === 'heal') this.pop(g.p.x, 2.5, g.p.z, '+20', { col: '#5dffa0', size: 18, life: 0.8 }); break;
    }
  }

  rr(x, y, w, h, r) { const c = this.x; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
  text(s, x, y, size, col, { font = DISPLAY, weight = 800, align = 'center', stroke = 0.28, alpha = 1 } = {}) {
    const c = this.x; c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle'; c.globalAlpha = alpha;
    if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * stroke; c.strokeStyle = 'rgba(14,10,32,.92)'; c.strokeText(s, x, y); }
    c.fillStyle = col; c.fillText(s, x, y); c.globalAlpha = 1;
  }
  // Draw text with stacked fractions for any a/b token. Returns width when measure=true.
  rich(s, x, y, size, col, measure = false, stroke = 0) {
    const c = this.x, parts = s.split(/(\d+\/\d+)/).filter(Boolean);
    const fMain = `800 ${size}px ${DISPLAY}`, fSm = `800 ${size * 0.68}px ${DISPLAY}`;
    const ws = parts.map(p => { if (/^\d+\/\d+$/.test(p)) { c.font = fSm; const [a, b] = p.split('/'); return Math.max(c.measureText(a).width, c.measureText(b).width) + size * 0.3; } c.font = fMain; return c.measureText(p).width; });
    const W = ws.reduce((a, b) => a + b, 0);
    if (measure) return W;
    let cx = x - W / 2;
    parts.forEach((p, i) => {
      const m = /^(\d+)\/(\d+)$/.exec(p);
      if (m) {
        const mx = cx + ws[i] / 2, o = { stroke, weight: 800 };
        this.text(m[1], mx, y - size * 0.36, size * 0.68, col, o); this.text(m[2], mx, y + size * 0.42, size * 0.68, col, o);
        c.fillStyle = col; c.fillRect(cx + size * 0.08, y - size * 0.04, ws[i] - size * 0.16, Math.max(2, size * 0.09));
      } else this.text(p, cx, y + size * 0.04, size, col, { align: 'left', stroke });
      cx += ws[i];
    });
    return W;
  }

  draw(g, view, dt, { labels = true, progs = true } = {}) {
    const c = this.x, u = this.u;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.c.width, this.c.height);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.boxes = [];
    if (!g) return;
    const pt = this.pt;
    if (labels) {
      const list = [...view.foes.values()].filter(v => v.f.core && v.f.st !== ST.SPAWN).sort((a, b) => (a.f.id === g.lock) - (b.f.id === g.lock) || a.z - b.z);
      const placed = [];
      // lay out the locked label first so others avoid it
      const lay = list.slice().reverse().map(v => this.layoutCore(v, g, view, placed));
      // letters on pests so poles never rely on colour alone
      if (g.world.sci === 'magnet') for (const v of view.foes.values()) {
        if (v.f.core || v.f.st === ST.SPAWN) continue;
        view.project(v.x, { mite: 1.9, spitter: 3.2, charger: 2.9, mortar: 2.9 }[v.f.type] || 2, v.z, pt); if (!pt.vis) continue;
        if (this.boxes.some(b => pt.x > b.x - 10 && pt.x < b.x + b.w + 10 && pt.y > b.y - 30 && pt.y < b.y + b.h + 10)) continue;
        const m = v.f.mat; this.text(m === 1 ? 'N' : m === 2 ? 'S' : 'Fe', pt.x, pt.y, 11 * u + 2, m === 1 ? '#ffb3bb' : m === 2 ? '#b3d1ff' : '#fff', { stroke: 0.4 });
      }
      // peers
      for (const [id, v] of view.peers) {
        const q = g.w.players.get(id); if (!q) continue;
        view.project(v.x, 2.9, v.z, pt); if (!pt.vis) continue;
        this.text(q.down ? '✚ Revive me!' : q.name || (q.bot ? 'Wingmate' : 'Teammate'), pt.x, pt.y, 13 * u + 1, q.down ? '#6dffc4' : '#' + v.col.toString(16).padStart(6, '0'), { font: BODY, weight: 700 });
      }
      for (const r of g.w.relays) {
        if (r.done || g.w.phase !== PH.FIGHT) continue;
        view.project(r.x, 4.2, r.z, pt); if (!pt.vis) continue;
        const near = Math.hypot(r.x - g.p.x, r.z - g.p.z) < 9 || r.v > 0;
        if (!near) { this.text('</>', pt.x, pt.y, 13 * u, '#ff8af5', { font: MONO }); continue; }
        this.pill(pt.x, pt.y, r.v > 0 ? `Hacking ${Math.round(r.v)}%` : '</> Relay: hack()', '#ff8af5', 13 * u, MONO);
        if (r.v > 0) this.bar(pt.x - 40 * u, pt.y + 15 * u, 80 * u, 6 * u, r.v / 100, '#6dffc4');
      }
      if (g.arena.gaps.length && g.fighting()) g.arena.gaps.forEach((gp, i) => {
        if (g.w.closed & (1 << i) || Math.hypot(gp.x - g.p.x, gp.z - g.p.z) > 6) return;
        view.project(gp.x, 2, gp.z, pt); this.pill(pt.x, pt.y, 'Dash into coupler', '#ffd080', 13 * u);
      });
      // reflection angles on the preview path
      if (g.beam?.hit && g.world.sci === 'light' && g.cd.surge <= 0.3 && g.beam.pts.length > 2 && !view.cine) this.angles(g, view);

      for (let i = lay.length - 1; i >= 0; i--) if (lay[i]) this.drawCore(lay[i], g, progs);
      // offscreen arrows
      for (const v of view.foes.values()) {
        if (v.f.st === ST.SPAWN && !v.f.core) continue;
        view.project(v.x, 1, v.z, pt);
        const m = 26;
        if (pt.x > -10 && pt.x < this.w + 10 && pt.y > -10 && pt.y < this.h + 10) continue;
        if (!v.f.core && Math.hypot(v.x - g.p.x, v.z - g.p.z) > 16) continue;
        const cx = this.w / 2, cy = this.h / 2, dx = pt.x - cx, dy = pt.y - cy, k = Math.min((cx - m) / Math.abs(dx || 1e-6), (cy - m) / Math.abs(dy || 1e-6));
        c.save(); c.translate(cx + dx * k, cy + dy * k); c.rotate(Math.atan2(dy, dx)); const s = (v.f.core ? 13 : 8) * u;
        c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * 0.7, -s * 0.8); c.lineTo(-s * 0.3, 0); c.lineTo(-s * 0.7, s * 0.8); c.closePath();
        c.fillStyle = v.f.core ? '#ffd23f' : '#ff4fa8'; c.strokeStyle = '#120c28'; c.lineWidth = 3; c.stroke(); c.fill(); c.restore();
      }
      // player health sliver under the rover
      if (!g.p.down && (g.p.hp < 100 || g.p.shield > 0) && !view.cine) {
        view.project(g.p.x, 0, g.p.z + 1.5, pt);
        this.bar(pt.x - 26 * u, pt.y + 6, 52 * u, 6 * u, g.p.hp / 100, g.p.hp < 35 ? '#ff5a6e' : '#5dffa0');
        if (g.p.shield > 0) this.bar(pt.x - 26 * u, pt.y + 6 + 8 * u, 52 * u, 4 * u, g.p.shield / 30, '#7ff6ff');
      }
    }
    for (const p of this.pops) {
      p.t += dt; if (p.t < 0 || p.t > p.life) continue;
      const k = p.t / p.life; view.project(p.x, p.y, p.z, pt); if (!pt.vis) continue;
      const s = p.t < 0.12 ? 0.6 + (p.t / 0.12) * 0.6 : p.t < 0.22 ? 1.2 - (p.t - 0.12) * 2 : 1;
      const size = p.size * u * s, a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      c.font = `${p.weight} ${size}px ${p.font}`; const tw = c.measureText(p.text).width;
      const x = Math.max(tw / 2 + 8, Math.min(this.w - tw / 2 - 8, pt.x)), y = Math.max(size, pt.y - (p.off + p.rise * (1 - (1 - k) ** 2)) * u - 20 * u);
      this.text(p.text, x, y, size, p.col, { font: p.font, weight: p.weight, alpha: a, stroke: 0.3 });
    }
    this.pops = this.pops.filter(p => p.t <= p.life);
  }
  bar(x, y, w, h, f, col) { const c = this.x; c.fillStyle = 'rgba(14,10,32,.8)'; this.rr(x - 2, y - 2, w + 4, h + 4, h); c.fill(); c.fillStyle = col; if (f > 0) { this.rr(x, y, Math.max(h, w * Math.min(1, f)), h, h / 2); c.fill(); } }
  pill(x, y, s, col, size, font = BODY) {
    const c = this.x; c.font = `700 ${size}px ${font}`; const w = c.measureText(s).width + size * 1.1, h = size * 1.7;
    x = Math.max(w / 2 + 4, Math.min(this.w - w / 2 - 4, x));
    c.fillStyle = 'rgba(16,12,38,.82)'; this.rr(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
    this.text(s, x, y + 1, size, col, { font, weight: 700, stroke: 0 });
  }
  angles(g, view) {
    const [a, b, d] = g.beam.pts, c = this.x;
    // normal of the mirror that was hit
    let best = null, bd = 1e9;
    for (const w of g.arena.walls) { if (w.kind !== 'mirror') continue; const mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2, L = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), nx = -(w.z2 - w.z1) / L, nz = (w.x2 - w.x1) / L, dist = Math.abs((b[0] - mx) * nx + (b[1] - mz) * nz) + Math.max(0, Math.hypot(b[0] - mx, b[1] - mz) - L / 2); if (dist < bd) { bd = dist; best = [nx, nz]; } }
    if (!best) return;
    let ix = a[0] - b[0], iz = a[1] - b[1]; const il = Math.hypot(ix, iz); ix /= il; iz /= il;
    let [nx, nz] = best; if (nx * ix + nz * iz < 0) { nx = -nx; nz = -nz; }
    const deg = Math.round((Math.acos(Math.max(-1, Math.min(1, nx * ix + nz * iz))) * 180) / Math.PI);
    const P = view.project(b[0], 1.2, b[1]), N = view.project(b[0] + nx * 3, 1.2, b[1] + nz * 3);
    c.save(); c.setLineDash([5, 5]); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(P.x, P.y); c.lineTo(N.x, N.y); c.stroke(); c.restore();
    let ox = d[0] - b[0], oz = d[1] - b[1]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
    const A1 = view.project(b[0] + (ix + nx) * 1.9, 1.2, b[1] + (iz + nz) * 1.9), A2 = view.project(b[0] + (ox + nx) * 1.9, 1.2, b[1] + (oz + nz) * 1.9);
    this.text(`${deg}°`, A1.x, A1.y, 14 * this.u, '#ffe2a0', { font: BODY, weight: 700 }); this.text(`${deg}°`, A2.x, A2.y, 14 * this.u, '#9fe8ff', { font: BODY, weight: 700 });
  }

  layoutCore(v, g, view, placed) {
    const f = v.f, lock = f.id === g.lock, u = this.u * (lock ? 1.12 : 0.86) * (1 + v.pop * 0.25);
    const boss = f.type === 'boss', pt = boss ? view.project(v.x + 4.2, 4.5, v.z) : view.project(v.x, CORE_Y[f.type] + 1.1, v.z); if (!pt.vis) return null;
    if (pt.x < -60 || pt.x > this.w + 60 || pt.y < -40 || pt.y > this.h + 80) return null;
    const core = f.core, open = isOpen(f);
    let label = valueText(core); if (core.k === SUM && core.s) label += '°';
    const size = (label.length > 9 ? 19 : label.length > 5 ? 22 : 27) * u * (lock ? 1 : 0.95);
    const pie = core.k === FRAC ? size * 1.6 : 0;
    const tw = this.rich(label, 0, 0, size, '#fff', true);
    const w = Math.max(tw + pie + size * 1.1, 64 * u), h = size * (core.k === FRAC || /\d\/\d/.test(label) ? 1.9 : 1.55) + (core.p0 > 1 ? 10 * u : 0);
    if (boss) { pt.x += w / 2; if (pt.x + w / 2 > this.w - 6) pt.x = view.project(v.x - 4.2, 4.5, v.z).x - w / 2; pt.y += h / 2; }
    let x = Math.max(w / 2 + 6, Math.min(this.w - w / 2 - 6, pt.x)), y = Math.max(h / 2 + (this.safeTop || 8), pt.y - h / 2);
    for (let i = 0; i < 4; i++) { const hit = placed.find(b => Math.abs(b.x - x) < (b.w + w) / 2 + 4 && Math.abs(b.y - y) < (b.h + h) / 2 + 4); if (!hit) break; y = hit.y - (hit.h + h) / 2 - 6; if (y < h) { y = hit.y; x = hit.x + (x < hit.x ? -1 : 1) * ((hit.w + w) / 2 + 6); } }
    const L = { v, f, core, lock, open, label, size, pie, tw, w, h, x: x + Math.sin(v.nope * 20) * (v.nope || 0) * 8, y, u, ax: pt.x, ay: pt.y };
    placed.push(L); this.boxes.push({ id: f.id, x: L.x - w / 2, y: y - h / 2, w, h });
    return L;
  }
  drawCore(L, g, progs) {
    const c = this.x, { f, core, lock, open, x, y, w, h, u, size } = L, col = KCOL[core.k];
    const sh = SHELL_INFO[f.shell];
    c.globalAlpha = lock ? 1 : 0.88;
    // pointer
    c.fillStyle = lock ? col : 'rgba(20,14,44,.9)';
    if (f.type !== 'boss') { c.beginPath(); c.moveTo(x - 9 * u, y + h / 2 - 1); c.lineTo(x + 9 * u, y + h / 2 - 1); c.lineTo(Math.max(x - w / 2, Math.min(x + w / 2, L.ax)), y + h / 2 + 10 * u); c.fill(); }
    this.rr(x - w / 2, y - h / 2, w, h, 12 * u);
    c.fillStyle = lock ? 'rgba(24,16,56,.94)' : 'rgba(20,14,44,.82)'; c.fill();
    c.lineWidth = (lock ? 3.5 : 2) * u; c.strokeStyle = L.v.nope > 0.2 ? '#ff5a6e' : open ? col : sh ? sh.col : '#8a86a8';
    if (!open) c.setLineDash([7 * u, 5 * u]); c.stroke(); c.setLineDash([]);
    const ty = y - (core.p0 > 1 ? 5 * u : 0);
    const tc = open ? '#ffffff' : '#b9b4d6';
    if (L.pie) {
      // one pie; a paler full disc underneath stands for a whole beyond 1
      const px = x - (L.tw + L.pie) / 2 + L.pie * 0.42, r = size * 0.62, n = core.d, val = core.v;
      {
        c.beginPath(); c.arc(px, ty, r, 0, 6.2832); c.fillStyle = 'rgba(255,255,255,.14)'; c.fill();
        const fill = val > n ? val - n : val;
        if (val > n) { c.beginPath(); c.arc(px, ty, r, 0, 6.2832); c.fillStyle = 'rgba(255,155,224,.45)'; c.fill(); }
        c.beginPath(); c.moveTo(px, ty); c.arc(px, ty, r, -Math.PI / 2, -Math.PI / 2 + (fill / n) * 6.2832); c.fillStyle = col; c.fill();
        c.strokeStyle = '#1a1238'; c.lineWidth = 1.5; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * 6.2832; c.beginPath(); c.moveTo(px, ty); c.lineTo(px + Math.cos(a) * r, ty + Math.sin(a) * r); c.stroke(); }
      }
      this.rich(L.label, x + L.pie / 2, ty, size, tc);
    } else this.rich(L.label, x, ty, size, tc);
    if (core.p0 > 1) for (let i = 0; i < core.p0; i++) { const px = x + (i - (core.p0 - 1) / 2) * 14 * u, py = y + h / 2 - 9 * u; c.beginPath(); c.arc(px, py, 4.2 * u, 0, 6.2832); c.fillStyle = i < core.p ? col : 'rgba(255,255,255,.2)'; c.fill(); }
    // status chip above
    let chip = null, cc = '#fff';
    if (sh) { chip = `${sh.tag}  ${lock ? (f.type === 'vault' ? 'Needs reflected light' : sh.how) : sh.name}`; cc = sh.col; }
    else if (f.armor) { chip = lock ? '🛡 Armoured: wait for rest()' : '🛡 Armoured'; cc = '#c9c3ea'; }
    else if (core.e && isEquation(core.e) && lock) { chip = 'Solve for x'; cc = col; }
    c.globalAlpha = 1;
    let cy = y - h / 2 - 13 * u;
    if (chip) { this.chip(x, cy, chip, cc, 13.5 * Math.max(0.85, this.u)); cy -= 24 * u; }
    // the program a heavy is running
    if (progs && f.type === 'brute' && lock) this.program(PROGRAMS[f.prog], f.line, x + w / 2 + 12 * u, y - h / 2, x - w / 2 - 12 * u);
  }
  chip(x, y, s, col, size) {
    const c = this.x; c.font = `700 ${size}px ${BODY}`; const w = c.measureText(s).width + size * 1.2, h = size * 1.65;
    x = Math.max(w / 2 + 4, Math.min(this.w - w / 2 - 4, x));
    this.rr(x - w / 2, y - h / 2, w, h, h / 2); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(16,10,36,.9)'; c.stroke();
    this.text(s, x, y + 1, size, '#160e30', { font: BODY, weight: 700, stroke: 0 });
  }
  program(P, line, x, y, altX) {
    const c = this.x, u = Math.max(0.8, this.u), fs = 13 * u, lh = fs * 1.4;
    c.font = `600 ${fs}px ${MONO}`;
    const w = Math.max(...P.lines.map(l => c.measureText(l).width)) + fs * 2.2, h = P.lines.length * lh + fs;
    if (x + w > this.w - 6) x = altX - w;
    y = Math.max(6, Math.min(this.h - h - 6, y));
    this.rr(x, y, w, h, 8 * u); c.fillStyle = 'rgba(10,14,28,.88)'; c.fill(); c.strokeStyle = 'rgba(109,255,196,.5)'; c.lineWidth = 1.5; c.stroke();
    P.lines.forEach((l, i) => {
      const ly = y + fs / 2 + lh * (i + 0.5);
      if (i === line) { c.fillStyle = 'rgba(109,255,196,.28)'; c.fillRect(x + 3, ly - lh / 2, w - 6, lh); this.text('▶', x + fs * 0.7, ly, fs * 0.8, '#6dffc4', { font: BODY, stroke: 0 }); }
      this.text(l, x + fs * 1.5, ly, fs, i === line ? '#fff' : /rest/.test(l) ? '#6dffc4' : /^\s*(repeat|if|else)/.test(l) ? '#ff9be0' : '#aab4d8', { font: MONO, weight: 600, align: 'left', stroke: 0 });
    });
  }
}
