// Minimap and the full city map, both drawn from one pre-rendered plan.
import { city, CHOWK, SEA_X, DISTRICTS, XS, ZS } from './city.js';
import { GARAGES, KITES, CHAI } from './places.js';

const X0 = -420, SPAN = 860, PX = 1.5;
const GROUND = { sea: '#c9b79a', film: '#b99aa8', tech: '#9aa6b8', colony: '#bcae98', bazaar: '#c7a583', station: '#b8a08c', maidan: '#7fa35e', transport: '#a89c8a' };
let plan = null;

function buildPlan() {
  const c = document.createElement('canvas'); c.width = c.height = SPAN * PX;
  const g = c.getContext('2d');
  g.scale(PX, PX); g.translate(-X0, -X0);
  g.fillStyle = '#8f8478'; g.fillRect(X0, X0, SPAN, SPAN);
  const sea = g.createLinearGradient(X0, 0, SEA_X + 8, 0); sea.addColorStop(0, '#2a7fa8'); sea.addColorStop(1, '#48b0c8');
  g.fillStyle = sea; g.fillRect(X0, X0, SEA_X + 8 - X0, SPAN);
  g.fillStyle = '#d9c3a0'; g.fillRect(SEA_X + 8, X0, XS[0] - SEA_X - 8, SPAN);
  g.fillStyle = '#3b3a44'; g.fillRect(XS[0] - 9, ZS[0] - 8, XS[6] - XS[0] + 17, ZS[6] - ZS[0] + 16);
  for (const b of city.blocks) {
    g.fillStyle = '#d8d0c4'; g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    g.fillStyle = b.green ? '#79a85a' : b.dirt ? '#b08a60' : GROUND[b.district]; g.fillRect(b.ix0, b.iz0, b.ix1 - b.ix0, b.iz1 - b.iz0);
  }
  for (const q of city.galis) if (!q.open) { g.fillStyle = '#6d6870'; g.fillRect(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0); }
  g.fillStyle = '#3b3a44'; g.beginPath(); g.arc(0, 0, CHOWK.ring, 0, 7); g.fill();
  // lane tint so roads read at a glance
  g.fillStyle = '#55535f';
  for (const e of city.edges) { const w = e.w - 2.5; if (e.axis === 'x') g.fillRect(e.a.x - w, e.a.z - w, e.len + 2 * w, 2 * w); else g.fillRect(e.a.x - w, e.a.z - w, 2 * w, e.len + 2 * w); }
  g.beginPath(); g.arc(0, 0, CHOWK.ring - 2.5, 0, 7); g.fill();
  g.fillStyle = '#79a85a'; g.beginPath(); g.arc(0, 0, CHOWK.island, 0, 7); g.fill();
  g.fillStyle = '#b5503a'; g.fillRect(-3.5, -3.5, 7, 7);
  for (const s of city.solids) {
    if (s.kind === 'parked' || s.kind === 'limit' || s.kind === 'island' || s.kind === 'tower' || s.kind === 'metroPier') continue;
    if (s.round) { g.fillStyle = s.kind === 'tree' ? 'rgba(40,90,40,.45)' : '#7a5a48'; g.beginPath(); g.arc(s.x, s.z, s.kind === 'tree' ? 2.2 : s.round, 0, 7); g.fill(); continue; }
    g.fillStyle = s.kind === 'building' ? (s.style === 'tech' ? '#5f7f9f' : `hsl(${(s.seed % 40) + 5},32%,${48 + (s.seed % 14)}%)`) : s.kind === 'stall' ? '#e08a2a' : s.kind === 'station' || s.kind === 'haveli' ? '#c0603e' : s.kind === 'kund' ? '#3aa0a0' : '#6e5a55';
    g.fillRect(s.x0, s.z0, s.w, s.d);
    if (s.w > 4 && s.d > 4) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(s.x0, s.z1 - 1.5, s.w, 1.5); g.fillRect(s.x1 - 1.5, s.z0, 1.5, s.d); }
  }
  g.strokeStyle = 'rgba(40,120,255,.75)'; g.lineWidth = 2.5; g.setLineDash([8, 5]); g.beginPath(); g.moveTo(city.metro.x, X0); g.lineTo(city.metro.x, X0 + SPAN); g.stroke();
  return c;
}

const css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);

function blip(g, x, y, r, col, shape = 'dot', label) {
  g.fillStyle = col; g.strokeStyle = '#150a10'; g.lineWidth = Math.max(1.5, r * 0.4);
  g.beginPath();
  if (shape === 'diamond') { g.moveTo(x, y - r * 1.3); g.lineTo(x + r * 1.3, y); g.lineTo(x, y + r * 1.3); g.lineTo(x - r * 1.3, y); g.closePath(); }
  else if (shape === 'square') g.rect(x - r, y - r, r * 2, r * 2);
  else if (shape === 'tri') { g.moveTo(x, y - r * 1.3); g.lineTo(x + r * 1.2, y + r); g.lineTo(x - r * 1.2, y + r); g.closePath(); }
  else g.arc(x, y, r, 0, 7);
  g.stroke(); g.fill();
  if (label) { g.fillStyle = '#150a10'; g.font = `bold ${r * 1.5}px Baloo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y + r * 0.1); }
}
function arrow(g, x, y, a, r, col = '#fff') {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(0, r * 0.45); g.lineTo(-r, r); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = r * 0.5; g.strokeStyle = '#150a10'; g.stroke(); g.fillStyle = col; g.fill(); g.restore();
}

export class MapView {
  constructor(canvas) { plan ||= buildPlan(); this.c = canvas; this.g = canvas.getContext('2d'); this.zoom = 1.5; }

  icons(game, markers, full) {
    const out = [];
    for (const G of GARAGES) out.push({ ...G, col: '#40ffb0', shape: 'square', label: 'G', r: 1.25 });
    if (full) {
      for (const r of city.ramps) out.push({ x: r.x, z: r.z, col: game.save.jumps & (1 << r.id) ? '#888' : '#ff8a3d', shape: 'tri', r: 0.9 });
      for (const c of CHAI) out.push({ ...c, col: '#c68642', r: 0.6 });
    } else {
      for (const k of KITES) if (!(game.save.kites & (1 << k.id)) && Math.hypot(k.x - game.player.x, k.z - game.player.z) < 70) out.push({ x: k.x, z: k.z, col: '#ff4fa0', shape: 'diamond', r: 0.7 });
      for (const c of CHAI) out.push({ ...c, col: '#c68642', r: 0.55 });
    }
    for (const m of markers) {
      if (m.faint) continue;
      const big = m.gps || m.main || m.kind === 'giver' || m.kind === 'gate';
      out.push({ x: m.x, z: m.z, col: m.color, r: m.kind === 'giver' ? 1.7 : big ? 1.35 : m.kind === 'foe' ? 0.75 : 0.7, shape: m.kind === 'giver' ? 'dot' : m.kind === 'foe' ? 'dot' : m.kind === 'gate' ? 'square' : m.chase ? 'tri' : big ? 'diamond' : 'dot', label: m.kind === 'giver' ? m.tag : null, edge: big });
    }
    if (game.waypoint) out.push({ ...game.waypoint, col: '#e040fb', shape: 'diamond', r: 1.4, edge: true });
    return out;
  }

  drawMini(game, heading, markers, path, pathCol, dt) {
    const g = this.g, W = this.c.width, R = W / 2, p = game.player;
    const sp = p.car ? Math.abs(p.car.v) : 0;
    this.zoom += ((p.car ? 1.55 - Math.min(0.6, sp / 50) : 2.3) - this.zoom) * Math.min(1, dt * 2);
    const z = this.zoom, rot = heading + Math.PI; // heading up
    // world (x east, z south) -> screen; rotate so that forward (sin h, cos h) points up
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const tf = (x, zz) => { const dx = (x - p.x) * z, dz = (zz - p.z) * z; return [R + dx * cs - dz * sn, R + dx * sn + dz * cs]; };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#2a7fa8'; g.fillRect(0, 0, W, W);
    g.save(); g.translate(R, R); g.rotate(rot); g.scale(z, z); g.translate(-p.x, -p.z);
    g.fillStyle = '#8f8478'; g.fillRect(X0 + SPAN - 1, X0 - 500, 600, SPAN + 1000); g.fillRect(SEA_X, X0 - 500, SPAN, 501); g.fillRect(SEA_X, X0 + SPAN - 1, SPAN, 500);
    const view = (R * 1.5) / z;
    const sx = Math.max(X0, p.x - view), sz = Math.max(X0, p.z - view), ex = Math.min(X0 + SPAN, p.x + view), ez = Math.min(X0 + SPAN, p.z + view);
    if (ex > sx && ez > sz) g.drawImage(plan, (sx - X0) * PX, (sz - X0) * PX, (ex - sx) * PX, (ez - sz) * PX, sx, sz, ex - sx, ez - sz);
    if (game.police.stars && !game.police.seen) { g.fillStyle = 'rgba(255,60,60,.18)'; g.strokeStyle = 'rgba(255,80,80,.7)'; g.lineWidth = 2 / z; g.beginPath(); g.arc(game.police.last.x, game.police.last.z, 60, 0, 7); g.fill(); g.stroke(); }
    if (path?.length) this.line(g, p, path, pathCol, 7 / z);
    // nearby traffic
    g.fillStyle = 'rgba(255,255,255,.4)';
    for (const c of game.traffic.cars) if (c !== p.car && !c.cop && !c.crew && Math.abs(c.x - p.x) < view && Math.abs(c.z - p.z) < view && c.mode !== 'ghost') g.fillRect(c.x - 1.3, c.z - 1.3, 2.6, 2.6);
    g.restore();

    const u = W / 360, clampE = (x, y, m = 16 * u) => { const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), L = R - m; return d > L ? [R + (dx / d) * L, R + (dy / d) * L, true] : [x, y, false]; };
    for (const i of this.icons(game, markers, false)) {
      const [x, y, out] = clampE(...tf(i.x, i.z));
      if (out && !i.edge) continue;
      blip(g, x, y, 8 * u * i.r * (out ? 0.85 : 1), i.col, i.shape, i.label);
    }
    const flash = Math.floor(game.time * 5) % 2;
    for (const c of game.police.units) { const [x, y] = clampE(...tf(c.x, c.z), 10 * u); blip(g, x, y, 7 * u, flash ? '#ff3030' : '#3070ff', 'tri'); }
    for (const f of game.foes) if (f.type === 'cop' && f.hp > 0) { const [x, y, o] = clampE(...tf(f.x, f.z)); if (!o) blip(g, x, y, 5 * u, '#3070ff'); }
    for (const o of game.street.others()) { const [x, y] = clampE(...tf(o.x, o.z), 12 * u); blip(g, x, y, 8 * u, css(o.color)); g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(x, y, 8 * u, 0, 7); g.stroke(); }
    arrow(g, R, R, rot + Math.PI - p.a, 13 * u);
    const [nx, ny] = clampE(...tf(p.x, p.z - 1000), 15 * u);
    blip(g, nx, ny, 12 * u, '#fff4dc', 'dot', 'N');
  }
  line(g, p, path, col, w) {
    g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.z); for (const q of path) g.lineTo(q.x, q.z);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = w * 1.7; g.stroke(); g.strokeStyle = col || '#ffc928'; g.lineWidth = w; g.stroke();
  }

  drawFull(game, markers, path, pathCol) {
    const g = this.g, W = this.c.width, k = W / 800, tf = (x, z) => [(x + 400) * k, (z + 400) * k], u = W / 640;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(plan, 20 * PX, 20 * PX, 800 * PX, 800 * PX, 0, 0, W, W);
    g.save(); g.translate(400 * k, 400 * k); g.scale(k, k);
    if (path?.length) this.line(g, game.player, path, pathCol, 5 / k * u);
    g.restore();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${15 * u}px Shrikhand, serif`; g.lineJoin = 'round';
    const L = { sea: [-300, -160], film: [-165, -265], tech: [170, -265], colony: [-165, 160], bazaar: [-55, 20], station: [225, -60], maidan: [-167, 54], transport: [225, 268] };
    for (const [id, [x, z]] of Object.entries(L)) { const [a, b] = tf(x, z); g.save(); if (id === 'sea') { g.translate(a - 50 * u, b); g.rotate(-Math.PI / 2); g.translate(-a, -b); } g.strokeStyle = 'rgba(20,8,14,.85)'; g.lineWidth = 4 * u; g.strokeText(DISTRICTS[id].name, a, b); g.fillStyle = '#fff4dc'; g.fillText(DISTRICTS[id].name, a, b); g.restore(); }
    for (const i of this.icons(game, markers, true)) blip(g, ...tf(i.x, i.z), 6.5 * u * i.r, i.col, i.shape, i.label);
    for (const c of game.police.units) blip(g, ...tf(c.x, c.z), 6 * u, '#ff3030', 'tri');
    for (const o of game.street.others()) { const [x, y] = tf(o.x, o.z); blip(g, x, y, 7 * u, css(o.color)); g.font = `bold ${12 * u}px Baloo, sans-serif`; g.lineWidth = 3 * u; g.strokeStyle = '#000'; g.strokeText(o.name, x, y - 14 * u); g.fillStyle = '#fff'; g.fillText(o.name, x, y - 14 * u); }
    arrow(g, ...tf(game.player.x, game.player.z), Math.PI - game.player.a, 10 * u, '#fff');
  }
  static toWorld(fx, fy) { return { x: fx * 800 - 400, z: fy * 800 - 400 }; }
}
