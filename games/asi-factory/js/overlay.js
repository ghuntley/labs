// World-space guides: ghosts, belt previews, grid coverage, tutorial hints, allies and the Harbinger.
import { ITEMS, I, B, BUILDINGS, RECIPES, ERAS } from './data.js';
import { R } from './tuning.js';
import { DX, DY, edge } from './sim.js';
import { K, spr, glow, rgba, mk, clamp } from './gfx.js';
import { drawBelt, FRAMES } from './belts.js';
import { itemSprite } from './icons.js';
import { TALL } from './view.js';

const TAU = Math.PI * 2;
export const SEAT_COLORS = ['#7fe8ff', '#ffb86b', '#9dff8a', '#ff8ad8', '#c3a6ff', '#fff07a'];
export const seatColor = id => SEAT_COLORS[Math.abs(id) % SEAT_COLORS.length];

function box(c, x, y, w, h, r = 0.18) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function arrow(c, x, y, d, s, col) {
  c.save(); c.translate(x, y); c.rotate((d * Math.PI) / 2); c.scale(s, s);
  c.beginPath(); c.moveTo(-0.22, -0.3); c.lineTo(0.12, 0); c.lineTo(-0.22, 0.3); c.lineTo(-0.05, 0.3); c.lineTo(0.3, 0); c.lineTo(-0.05, -0.3); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 0.12; c.strokeStyle = 'rgba(10,10,20,.8)'; c.stroke(); c.fillStyle = col; c.fill(); c.restore();
}
export function outArrows(c, x, y, s, d, t, col = '#ffd36a', k = 1) {
  const push = ((t * 1.6) % 1) * 0.25;
  for (const [ex, ey] of edge(x, y, s, d)) arrow(c, ex + 0.5 - DX[d] * (0.45 - push), ey + 0.5 - DY[d] * (0.45 - push), d, 1.15 * k, col);
}
function brackets(c, x, y, s, col, t, pad = 0.12) {
  const p = pad + Math.sin(t * 5) * 0.04, L = Math.min(0.6, s * 0.35), x0 = x - p, y0 = y - p, x1 = x + s + p, y1 = y + s + p;
  c.strokeStyle = col; c.lineWidth = 0.1; c.lineCap = 'round'; c.beginPath();
  for (const [cx, cy, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { c.moveTo(cx + a * L, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + b * L); }
  c.stroke();
}

export function installOverlay(app) {
  const v = app.view, ctl = app.ctl;
  let gridCv = null, gridKey = '';

  function coverage(c, sim) {
    const key = sim.version + ':' + sim.nodes.length;
    if (key !== gridKey || app.sim !== gridCv?.sim) {
      gridCv ||= mk(256, 256); gridCv.sim = sim; gridKey = key;
      const g = gridCv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 256, 256); g.setTransform(4, 0, 0, 4, 0, 0);
      g.fillStyle = 'rgba(90,200,255,.16)'; g.strokeStyle = 'rgba(120,220,255,.9)'; g.lineWidth = 0.3;
      for (const n of sim.nodes) { g.beginPath(); g.arc(n.x, n.y, n.r, 0, TAU); g.stroke(); }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (const n of sim.nodes) { g.beginPath(); g.arc(n.x, n.y, n.r - 0.12, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(90,200,255,.13)';
      g.beginPath(); for (const n of sim.nodes) { g.moveTo(n.x + n.r, n.y); g.arc(n.x, n.y, n.r, 0, TAU); } g.fill();
    }
    c.drawImage(gridCv, 0, 0, 64, 64);
  }

  v.over.ground = (c) => {
    if (app.screen !== 'play') return;
    const sim = app.sim, t = v.time, g = ctl.ghost;
    const building = typeof ctl.tool === 'number';
    const def = building ? BUILDINGS[ctl.tool] : null;
    v.over.grid = !!(def && (def.gen || def.node)) || !!(g && !g.power) || ctl.sel?.k === B.pylon || !!ctl.sel?.def.gen || app.gridPeek > 0;
    if (sim.nodes && (v.over.grid || def?.kw)) { c.globalAlpha = v.over.grid ? 1 : 0.4; coverage(c, sim); c.globalAlpha = 1; }
    if (building || ctl.tool === 'belt') {
      // faint lattice around the focus
      const f = g ? [g.x + g.s / 2, g.y + g.s / 2] : ctl.hover ? ctl.hover : null;
      if (f) {
        const rad = 6, gr = c.createRadialGradient(f[0], f[1], 0, f[0], f[1], rad);
        gr.addColorStop(0, 'rgba(200,210,255,.28)'); gr.addColorStop(1, 'rgba(200,210,255,0)');
        c.strokeStyle = gr; c.lineWidth = 1 / v.ppu; c.beginPath();
        const fx = Math.round(f[0]), fy = Math.round(f[1]);
        for (let i = -rad; i <= rad; i++) { c.moveTo(fx + i, fy - rad); c.lineTo(fx + i, fy + rad); c.moveTo(fx - rad, fy + i); c.lineTo(fx + rad, fy + i); }
        c.stroke();
      }
    }
    if (ctl.tool === B.miner) for (const f of sim.map.fields) {
      if (!sim.oreOpen(f.ore) || !v.inView(f.x, f.y, 5)) continue;
      c.strokeStyle = rgba(ITEMS[f.ore].color === '#6b6480' ? '#b0a8d0' : ITEMS[f.ore].color, 0.5 + 0.3 * Math.sin(t * 4)); c.lineWidth = 0.12; c.setLineDash([0.5, 0.4]); c.lineDashOffset = -t;
      c.beginPath(); c.ellipse(f.x, f.y, f.rx + 0.6, f.ry + 0.6, 0, 0, TAU); c.stroke(); c.setLineDash([]);
    }
    // belt preview
    const p = ctl.path?.res;
    if (p && p.cells.length) {
      const fr = ((v.beltPhase * FRAMES) | 0) % FRAMES, sheet = v.sheet();
      const steps = p.plan.steps;
      c.globalAlpha = 0.8;
      steps.forEach((s, i) => {
        const prev = i > 0 ? steps[i - 1].d : p.src && p.face >= 0 ? p.face : s.d;
        const curve = prev !== s.d && (prev + s.d) % 2 === 1 && s.op === 'new';
        if (s.op === 'new' || s.op === 'turn') drawBelt(c, sheet, { d: s.d, from: prev, curve }, s.x, s.y, fr);
      });
      c.globalAlpha = 1;
      c.fillStyle = p.ok ? 'rgba(110,240,170,.22)' : 'rgba(255,80,80,.4)';
      for (const [x, y] of p.cells) c.fillRect(x, y, 1, 1);
    }
    if (g) {
      c.fillStyle = g.why ? 'rgba(255,70,70,.35)' : 'rgba(110,240,170,.25)'; box(c, g.x, g.y, g.s, g.s, 0.1); c.fill();
      c.strokeStyle = g.why ? '#ff6b6b' : '#6ff0a8'; c.lineWidth = 0.07; c.stroke();
    }
    const h = app.hint;
    if (h?.cells && !ctl.path) {
      c.fillStyle = `rgba(255,220,120,${0.18 + 0.1 * Math.sin(t * 5)})`;
      for (const [x, y] of h.cells) c.fillRect(x + 0.08, y + 0.08, 0.84, 0.84);
    }
  };

  v.over.top = (c) => {
    const sim = app.sim, t = v.time;
    if (app.link && app.showSky) drawAllies(c, app, v);
    if (app.screen !== 'play' || v.clean) return;
    const fs = clamp(13 / v.ppu, 0.3, 1.1);

    // idle outputs are always marked so unconnected machines explain themselves
    for (const b of v.visB || []) if (b.def.out && !b.outlets.length && b !== ctl.sel) outArrows(c, b.x, b.y, b.s, b.d, t, '#ffd36a', 0.9);
    if (ctl.tool === B.miner || (ctl.tool === 'select' && v.ppu < 60 && sim.sec < 240) || app.labels > 0) {
      for (const f of sim.map.fields) {
        if (!v.inView(f.x, f.y, 3)) continue;
        if (ctl.tool !== B.miner && Math.hypot(f.x - 32, f.y - 32) > 20 && !(app.labels > 0)) continue;
        const open = sim.oreOpen(f.ore);
        if (sim.list.some(b => b.k === B.miner && Math.hypot(b.x + 1 - f.x, b.y + 1 - f.y) < 4) && !(app.labels > 0)) continue;
        v.label(c, open ? ITEMS[f.ore].name : f.ore === I.star ? 'Dormant well' : ITEMS[f.ore].name + ' (locked)', f.x, f.y - f.ry - 0.5, fs, open ? '#fff' : '#9a9cb8', 'rgba(12,12,28,.72)');
      }
    }

    // tutorial hint
    const h = app.hint;
    if (h) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      if (h.k !== undefined && !(ctl.ghost && ctl.ghost.x === h.x && ctl.ghost.y === h.y)) {
        c.globalAlpha = 0.35 + pulse * 0.3; spr(c, BUILDINGS[h.k].id, h.x + h.s / 2, h.y + h.s / 2); c.globalAlpha = 1;
        brackets(c, h.x, h.y, h.s, '#ffe08a', t);
        if (BUILDINGS[h.k].out) outArrows(c, h.x, h.y, h.s, h.d, t, '#ffe08a');
        pointer(c, h.x + h.s / 2, h.y - 0.9 - pulse * 0.4, fs);
      }
      if (h.cells && !ctl.path) {
        const n = h.cells.length, u = ((t * 0.7) % 1.3);
        h.cells.forEach(([x, y], i) => { const nx = h.cells[i + 1], d = nx ? (nx[0] > x ? 0 : nx[0] < x ? 2 : nx[1] > y ? 1 : 3) : h.end; c.globalAlpha = 0.4 + 0.6 * clamp(1 - Math.abs(u * n - i) / 3, 0, 1); arrow(c, x + 0.5, y + 0.5, d, 1.2, '#ffe08a'); });
        c.globalAlpha = 1;
        if (h.from) brackets(c, h.from.x, h.from.y, h.from.s, '#ffe08a', t);
        if (h.to && h.to.k !== B.core) brackets(c, h.to.x, h.to.y, h.to.s, '#7fe8ff', t);
        // a travelling hand shows the drag
        if (h.from && n) {
          const k = clamp(u, 0, 1) * n, i = Math.min(n - 1, k | 0), [x, y] = k < 0.5 ? [h.from.x + h.from.s / 2, h.from.y + h.from.s / 2] : [h.cells[i][0] + 0.5, h.cells[i][1] + 0.5];
          c.globalCompositeOperation = 'lighter'; glow(c, '#ffe08a', x, y, 1.4, 0.9); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
          c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 0.2, 0, TAU); c.fill();
        }
      }
      if (h.at) { const [x, y] = h.at; c.strokeStyle = `rgba(255,224,138,${1 - ((t * 0.8) % 1)})`; c.lineWidth = 0.15; c.beginPath(); c.arc(x, y, 1 + ((t * 0.8) % 1) * 3, 0, TAU); c.stroke(); pointer(c, x, y - 1.5 - pulse * 0.4, fs); }
    }

    // hover & selection
    if (ctl.hover && !app.touch || ctl.cursor) {
      const [x, y] = ctl.hover || [0, 0], b = sim.at(x, y);
      if (ctl.tool === 'remove') {
        c.fillStyle = 'rgba(255,70,70,.35)'; c.strokeStyle = '#ff6b6b'; c.lineWidth = 0.08;
        if (b && b.k !== B.core) box(c, b.x, b.y, b.s, b.s); else box(c, x, y, 1, 1, 0.1); c.fill(); c.stroke();
      } else if (ctl.tool === 'select' && b && b !== ctl.sel) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.06; box(c, b.x, b.y, b.s, b.s); c.stroke(); }
      else if ((ctl.tool === 'belt' && !ctl.path) || ctl.cursor) {
        if (ctl.tool !== 'select' || ctl.cursor) if (typeof ctl.tool !== 'number') { c.strokeStyle = '#fff'; c.lineWidth = 0.08; if (b) box(c, b.x, b.y, b.s, b.s); else box(c, x, y, 1, 1, 0.1); c.stroke(); }
      }
    }
    const s = ctl.sel;
    if (s && !s.dead) {
      brackets(c, s.x, s.y, s.s, '#ffffff', t);
      if (s.def.out) outArrows(c, s.x, s.y, s.s, s.d, t, '#7dffb0', 1.2);
      if (s.inv) { // intake sides
        c.fillStyle = 'rgba(127,232,255,.16)';
        for (let d = 0; d < 4; d++) if (!(s.def.out && d === s.d)) for (const [x, y] of edge(s.x, s.y, s.s, d)) { box(c, x + 0.3, y + 0.3, 0.4, 0.4, 0.2); c.fill(); }
      }
    }
    // ghost
    const g = ctl.ghost;
    if (g && typeof ctl.tool === 'number') {
      const def = BUILDINGS[g.k], cx = g.x + g.s / 2, cy = g.y + g.s / 2;
      if (g.k === B.pylon || def.gen) {
        c.strokeStyle = 'rgba(127,216,255,.7)'; c.fillStyle = 'rgba(90,200,255,.08)'; c.lineWidth = 0.07; c.setLineDash([0.4, 0.3]);
        c.beginPath(); c.arc(cx, cy, g.k === B.pylon ? R.pylonCoverTiles : R.genCoverTiles + g.s / 2 - 0.5, 0, TAU); c.fill(); c.stroke(); c.setLineDash([]);
      }
      for (const [x, y] of g.pylons) { c.globalAlpha = 0.55; spr(c, 'pylon', x + 0.5, y + 0.5); c.globalAlpha = 1; }
      if (def.pick || def.auto || g.k === B.burner) for (let d = 0; d < 4; d++) {
        if (def.out && d === g.d) continue;
        for (const [x, y] of edge(g.x, g.y, g.s, d)) {
          const live = sim.beltAt(x, y) || (sim.at(x, y)?.def.out && sim.at(x, y).d === (d + 2) % 4);
          c.globalAlpha = live ? 1 : 0.4; arrow(c, x + 0.5 + DX[d] * -0.25, y + 0.5 + DY[d] * -0.25, (d + 2) % 4, 0.7, live ? '#7fe8ff' : '#9fb0d0');
        }
      }
      c.globalAlpha = g.why ? 0.45 : 0.8; spr(c, def.id, cx, cy + Math.sin(t * 4) * 0.03);
      if (def.id === 'miner') spr(c, 'miner_top', cx, cy);
      c.globalAlpha = 1;
      if (def.out) outArrows(c, g.x, g.y, g.s, g.d, t, '#7dffb0', 1.25);
      const it = g.k === B.gate ? g.r : g.k === B.miner ? sim.oreUnder(g.x, g.y) : g.r >= 0 ? RECIPES[g.r].out : -1;
      if (it >= 0) c.drawImage(itemSprite(it), cx - 0.4, cy - TALL[def.id] * K - 1.0, 0.8, 0.8);
      if (!g.power && !g.why) v.label(c, g.pylons.length ? `+${g.pylons.length} pylon${g.pylons.length > 1 ? 's' : ''}` : 'No power here', cx, g.y + g.s + 0.9, fs, g.pylons.length ? '#9fe4ff' : '#ff8a8a');
      if (app.touch) brackets(c, g.x, g.y, g.s, g.why ? '#ff6b6b' : '#fff', t, 0.25);
    }
    // path ends
    const p = ctl.path;
    if (p) {
      const r = p.res;
      if (p.src) brackets(c, p.src.x, p.src.y, p.src.s, '#7dffb0', t);
      else if (ctl.beltFrom) brackets(c, p.a[0], p.a[1], 1, '#7dffb0', t);
      if (r?.target) brackets(c, r.target.x, r.target.y, r.target.s, r.ok ? '#7dffb0' : '#ff6b6b', t);
      if (r && r.cells.length) {
        const [x, y] = r.cells[r.cells.length - 1];
        if (r.ok) arrow(c, x + 0.5, y + 0.5, r.plan.steps[r.plan.steps.length - 1].d, 1.5, '#7dffb0');
        for (const s of r.plan.steps) if (s.op === 'split' || s.op === 'cross') v.label(c, s.op === 'split' ? 'split' : 'bridge', s.x + 0.5, s.y - 0.4, fs * 0.85, '#ffe08a');
      }
      if (r && (!r.ok || r.direct !== undefined)) v.label(c, r.ok ? 'Hand over directly' : r.why, p.b[0] + 0.5, p.b[1] - 1.2, fs, r.ok ? '#7dffb0' : '#ff9c9c', 'rgba(12,12,28,.85)');
    }
  };

  // Off-screen pointer toward the current hint.
  v.over.screen = (c) => {
    const h = app.hint; if (!h || app.screen !== 'play' || v.clean) return;
    const [x, y] = h.k !== undefined ? [h.x + 1, h.y + 1] : h.at || (h.cells ? h.cells[0] : [null]);
    if (x === null || x === undefined) return;
    const [sx, sy] = v.toScreen(x, y), m = 60;
    if (sx > 0 && sy > 0 && sx < v.w && sy < v.h) return;
    const a = Math.atan2(sy - v.h / 2, sx - v.w / 2), k = Math.min((v.w / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (v.h / 2 - m - 60) / Math.abs(Math.sin(a) || 1e-6));
    c.save(); c.translate(v.w / 2 + Math.cos(a) * k, v.h / 2 + Math.sin(a) * k); c.rotate(a + Math.PI / 2);
    c.fillStyle = 'rgba(12,12,28,.8)'; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill(); c.strokeStyle = '#ffe08a'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#ffe08a'; c.beginPath(); c.moveTo(0, -11); c.lineTo(9, 7); c.lineTo(0, 2); c.lineTo(-9, 7); c.fill(); c.restore();
  };
}

function pointer(c, x, y, fs) {
  const s = Math.max(0.5, fs * 1.3);
  c.beginPath(); c.moveTo(x, y + s * 0.6); c.lineTo(x - s * 0.6, y - s * 0.2); c.lineTo(x - s * 0.22, y - s * 0.2); c.lineTo(x - s * 0.22, y - s * 0.8); c.lineTo(x + s * 0.22, y - s * 0.8); c.lineTo(x + s * 0.22, y - s * 0.2); c.lineTo(x + s * 0.6, y - s * 0.2); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = s * 0.25; c.strokeStyle = 'rgba(20,14,0,.85)'; c.stroke(); c.fillStyle = '#ffe08a'; c.fill();
}

// ---- Concord presence in the sky around the Core
export function allyPos(app, i, n, t) {
  const a = t * 0.1 + (i / Math.max(1, n)) * TAU + 0.6, r = 4.6;
  return [32 + Math.cos(a) * r, app.view.heartY() - 0.6 + Math.sin(a) * r * 0.42];
}
// Anchored in the sky beside the siege panel unless a scene pins it in the world.
export function harbingerPos(app) {
  if (app.harbAt) return app.harbAt;
  const v = app.view, a = app.harbAnchor || [v.w - 150, 190];
  return v.toWorld(a[0], a[1]);
}

function drawAllies(c, app, v) {
  const peers = app.link.peers, t = v.time;
  app.allyAt = {};
  peers.forEach((q, i) => {
    const [x, y] = allyPos(app, i, peers.length, t), col = seatColor(q.id), bob = Math.sin(t * 2 + i) * 0.12;
    app.allyAt[q.id] = [x, y + bob];
    if (!v.inView(x, y, 2)) return;
    c.globalCompositeOperation = 'lighter'; glow(c, col, x, y + bob, 1.5, 0.7); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y + bob, 0.2, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.07; c.beginPath(); c.ellipse(x, y + bob, 0.48, 0.18, t + i, 0, TAU); c.stroke();
    c.beginPath(); c.ellipse(x, y + bob, 0.48, 0.18, -t * 0.7 + i, 0, TAU); c.stroke();
    const say = app.allySay?.[q.id], loud = app.harbAt || q.bot < 0 || (say && say > t);
    if (v.ppu > 12 && loud) v.label(c, app.link.name(q.id), x, y + bob - 0.85, clamp(12 / v.ppu, 0.42, 0.9), col);
  });
  for (const s of app.strikes || []) {
    const u = s.t / s.life, [x0, y0] = s.from === app.link.me || !app.allyAt[s.from] ? [32, v.heartY()] : app.allyAt[s.from], [x1, y1] = s.to || harbingerPos(app);
    if (s.kind === 'pod') {
      const [tx, ty] = s.dst === app.link.me ? [32, v.heartY()] : app.allyAt[s.dst] || [32, 30];
      const [fx, fy] = s.dst === app.link.me ? app.allyAt[s.from] || [20, 10] : [32, v.heartY()];
      const e = u; const px = fx + (tx - fx) * e, py = fy + (ty - fy) * e - Math.sin(e * Math.PI) * 3;
      c.globalCompositeOperation = 'lighter'; glow(c, '#ffe08a', px, py, 1.6, 1); glow(c, '#ffffff', px, py, 0.5, 1);
    } else {
      const col = s.sync ? '#ffd36a' : s.from === app.link.me ? ERAS[app.sim.era].color : seatColor(s.from), w = (s.sync ? 0.5 : 0.28) * (1 - u);
      c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      for (const [m, a, cc] of [[5, 0.25, col], [2, 0.7, col], [0.8, 1, '#ffffff']]) { c.globalAlpha = a * (1 - u * 0.7); c.strokeStyle = cc; c.lineWidth = w * m + 0.01; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
      glow(c, col, x1, y1, (5 * (1 - u) + 1) * Math.min(1, 30 / v.ppu + 0.3), 1); glow(c, col, x0, y0, 2.5, 1 - u);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  drawHarbinger(c, app, v);
}

// The Harbinger hangs in the sky above the plateau as a vast hostile eye.
function drawHarbinger(c, app, v) {
  const L = app.link; if (!L) return;
  const w = L.w, vis = app.harbVis || 0; if (vis < 0.01) return;
  const [x, y] = harbingerPos(app), t = v.time, S = (app.harbAt ? app.harbScale || 1 : (app.harbPx || 9) / v.ppu) * (0.6 + 0.4 * vis), hit = app.harbHit || 0;
  c.save(); c.translate(x, y); c.scale(S, S); c.globalAlpha = vis;
  c.globalCompositeOperation = 'lighter'; glow(c, '#ff2050', 0, 0, 9, 0.5 * vis); c.globalCompositeOperation = 'source-over'; c.globalAlpha = vis;
  // escort
  for (let i = 0; i < 10; i++) { const a = t * 0.3 + i * 0.63, r = 4.6 + (i % 3) * 0.7; c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r * 0.45); c.rotate(a + Math.PI / 2); spr(c, i % 4 ? 'foe_swarm' : 'foe_frigate', 0, 0, i % 4 ? 0.9 : 0.6); c.restore(); }
  // crown of blades
  const n = 6 + (w.kind % 3) * 2;
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * (layer ? -0.25 : 0.15) + layer * 0.3, r0 = 1.5 + layer * 0.5, r1 = (layer ? 3.0 : 4.0) + ((i + w.kind) % 2) * 0.9;
    c.save(); c.rotate(a); c.beginPath(); c.moveTo(r0, -0.42); c.lineTo(r1, 0); c.lineTo(r0, 0.42); c.lineTo(r0 + 0.4, 0); c.closePath();
    c.fillStyle = layer ? '#3a2440' : '#1e1428'; c.fill(); c.strokeStyle = hit > 0.1 ? '#fff' : '#ff3d5e'; c.lineWidth = 0.07; c.stroke(); c.restore();
  }
  c.fillStyle = '#120a18'; c.strokeStyle = '#ff3d5e'; c.lineWidth = 0.12; c.beginPath();
  for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i * TAU) / 6) * 1.9, Math.sin((i * TAU) / 6) * 1.9); c.closePath(); c.fill(); c.stroke();
  const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1.4); g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#ff6a80'); g.addColorStop(1, '#60082a');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1.3, 0, TAU); c.fill();
  c.fillStyle = '#1a0010'; c.beginPath(); c.ellipse(0, 0.25, 0.22, 0.95, 0, 0, TAU); c.fill();
  c.globalCompositeOperation = 'lighter'; glow(c, '#ff3050', 0, 0, 3.5, 0.6 * vis); if (hit > 0) glow(c, '#ffffff', 0, 0, 5, hit * vis * v.flashAmt);
  if (w.ward) { c.globalAlpha = vis * (0.6 + 0.2 * Math.sin(t * 6)); c.strokeStyle = '#8fd8ff'; c.lineWidth = 0.14; c.fillStyle = 'rgba(100,180,255,.15)'; c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + t * 0.5; c.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); } c.closePath(); c.fill(); c.stroke(); }
  c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
