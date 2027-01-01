// Crisp 2D annotations over the 3D scene.
import { place } from './physics.js';

const FONT = "'EH Sans', system-ui, sans-serif";

function pill(g, x, y, str, { fg = '#fff', bg = 'rgba(14,10,28,.72)', size = 13, dot, weight = 600 } = {}) {
  g.font = `${weight} ${size}px ${FONT}`;
  const w = g.measureText(str).width + (dot ? 26 : 16), h = size + 10;
  const x0 = Math.round(x - w / 2), y0 = Math.round(y - h / 2);
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x0, y0, w, h, h / 2) : g.rect(x0, y0, w, h); g.fill();
  if (dot) { g.fillStyle = dot; g.beginPath(); g.arc(x0 + 11, y, 4, 0, 7); g.fill(); }
  g.fillStyle = fg; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(str, x0 + (dot ? 19 : 8), y + 1);
}

export function drawOverlay(g, R, stage, G, aim, o) {
  const k = g.canvas.width / R.cw;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(k, 0, 0, k, 0, 0);
  if (!stage.c || G.phase === 'intro' || G.screen === 'done' || G.screen === 'final') return;

  // drag leash
  const d = aim.drag;
  if (d && aim.active) {
    const L = Math.hypot(d.vx, d.vy), cl = Math.min(L, o.full), ux = d.vx / L, uy = d.vy / L;
    const x1 = d.x0 + ux * cl, y1 = d.y0 + uy * cl, p = aim.p / 1000;
    const col = `hsl(${150 - p * 140} 95% 65%)`;
    g.lineCap = 'round';
    const an = Math.atan2(uy, ux);
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3;
    g.beginPath(); g.arc(d.x0, d.y0, o.full, an - 0.35, an + 0.35); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.5; g.beginPath(); g.arc(d.x0, d.y0, o.dead, 0, 7); g.stroke();
    const gr = g.createLinearGradient(d.x0, d.y0, x1, y1); gr.addColorStop(0, 'rgba(255,255,255,.1)'); gr.addColorStop(1, col);
    g.strokeStyle = gr; g.lineWidth = 3; g.setLineDash([2, 7]); g.beginPath(); g.moveTo(d.x0, d.y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
    g.globalAlpha = 0.25; g.fillStyle = col; g.beginPath(); g.arc(x1, y1, 16, 0, 7); g.fill(); g.globalAlpha = 0.95;
    g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(x1, y1, 10, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x1, y1, 3.5, 0, 7); g.fill();
    g.beginPath(); g.arc(d.x0, d.y0, 3, 0, 7); g.fill(); g.globalAlpha = 1;
  } else if (d && d.moved) pill(g, d.x0, d.y0 - 34, 'Release to cancel');

  // names
  const placed = [];
  for (const a of stage.actors) {
    if ((a.mode === 'hidden' || a.crowdTarget) && !a.emote) continue;
    if (!a.rival && !a.emote) continue;
    const s = R.project(a.x, a.y, a.z + (a.mode === 'rest' ? 70 * (a.scale || 1) : 30));
    if (s.w <= 0) continue;
    let y = s.y - 8;
    for (const q of placed) if (Math.abs(q.x - s.x) < 80 && Math.abs(q.y - y) < 20) y = q.y - 21;
    placed.push({ x: s.x, y });
    if (a.rival && a.mode !== 'hidden' && !a.crowdTarget) { g.globalAlpha = 0.9; pill(g, s.x, y, a.name.slice(0, 14), { size: 12, dot: o.colorCss(a.ci) }); g.globalAlpha = 1; }
    if (a.emote) {
      const t = a.emote.t, sc = Math.min(1, t * 6) * (1 + Math.sin(Math.min(1, t * 3) * Math.PI) * 0.3);
      g.globalAlpha = Math.min(1, (2.5 - t) * 3); g.font = `${Math.round(30 * sc)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(o.emotes[a.emote.k] || '', s.x, y - 30 - t * 6); g.globalAlpha = 1;
    }
  }

  // pin distance when far, and an edge marker when off screen
  const c = stage.c, pin = R.project(c.cup.x, c.cup.y, 0);
  const m = 40;
  if (G.play && !G.play.done && G.phase !== 'wait') {
    const from = stage.me, dist = Math.round((G.phase === 'aim' && G.routeK ? G.routeK : Math.hypot(from.x - c.cup.x, from.y - c.cup.y)) / 4);
    const off = pin.x < 8 || pin.y < 8 || pin.x > R.cw - 8 || pin.y > R.ch - 8;
    if (off) {
      const cx = R.cw / 2, cy = R.ch / 2, dx = pin.x - cx, dy = pin.y - cy;
      const t = Math.min((cx - m) / Math.abs(dx || 1e-6), (cy - m - 50) / Math.abs(dy || 1e-6));
      const x = cx + dx * t, y = cy + dy * t, an = Math.atan2(dy, dx);
      g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = '#ff6a50'; g.beginPath(); g.moveTo(22, 0); g.lineTo(10, -9); g.lineTo(10, 9); g.fill(); g.restore();
      pill(g, x - Math.cos(an) * 22, y - Math.sin(an) * 16, `⚑ ${dist} m`, { bg: 'rgba(120,30,20,.85)' });
    }
  }

  // caddie timing ring
  if (G.hintAt && aim.set && G.phase === 'aim') {
    const left = (G.hintAt - stage.tick) / 120, s = R.project(stage.me.x, stage.me.y, 0);
    if (left > 0 && left < 4) { g.strokeStyle = '#ffc56b'; g.lineWidth = 3; g.beginPath(); g.arc(s.x, s.y, 18 + left * 30, 0, 7); g.stroke(); }
  }

  for (const l of stage.labels) {
    const s = R.project(l.x, l.y, l.z), u = l.t / l.life;
    const pop = u < 0.12 ? 0.6 + (u / 0.12) * 0.5 : u < 0.2 ? 1.1 - ((u - 0.12) / 0.08) * 0.1 : 1;
    g.globalAlpha = Math.min(1, (1 - u) * 4);
    g.font = `italic ${Math.round((l.cls === 'hot' ? 26 : 21) * pop)}px 'EH Serif', Georgia, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 4; g.strokeStyle = 'rgba(10,6,20,.8)';
    const y = s.y - 20 - u * 40;
    g.strokeText(l.text, s.x, y);
    g.fillStyle = l.cls === 'mote' ? '#9ff0ff' : l.cls === 'hot' ? '#ffc56b' : l.cls === 'bad' ? '#ff9a85' : '#fff';
    g.fillText(l.text, s.x, y);
    g.globalAlpha = 1;
  }
}

const hexA = (h, a = 1) => `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a})`;
const rgb = (c, a = 1) => `rgba(${c.map(v => Math.round(Math.min(1, v) * 255)).join(',')},${a})`;

export function drawThumb(cv, c, T) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  place(c, 0);
  const s = Math.min(W / c.w, H / c.h) * 1.02;
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, hexA(T.sky[1])); bg.addColorStop(0.6, hexA(T.sky[0])); bg.addColorStop(1, hexA(T.sky[2], 0.6));
  g.fillStyle = '#07060f'; g.fillRect(0, 0, W, H); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let seed = Math.abs(c.w + c.tee.x) + 7; const r = () => ((seed = (seed * 16807 + 11) % 2147483647) & 0xffff) / 65536;
  g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 50; i++) g.fillRect(r() * W, r() * H, 1.2, 1.2);
  g.setTransform(s, 0, 0, -s, W / 2, H / 2);
  const shape = (sh, fill) => { g.fillStyle = g.strokeStyle = fill; g.lineCap = 'round'; for (const q of sh) { g.lineWidth = q[4] * 2; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2] + 0.01, q[3]); g.stroke(); } };
  const union = (sh, fill, a) => {
    const t = document.createElement('canvas'); t.width = W; t.height = H; const q = t.getContext('2d');
    q.setTransform(s, 0, 0, -s, W / 2, H / 2); q.strokeStyle = fill; q.lineCap = 'round';
    for (const k of sh) { q.lineWidth = k[4] * 2; q.beginPath(); q.moveTo(k[0], k[1]); q.lineTo(k[2] + 0.01, k[3]); q.stroke(); }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = a; g.drawImage(t, 0, 0); g.restore();
  };
  const disc = (x, y, rr, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); };
  if (c.drift) union(c.drift, rgb(T.grid), 0.13);
  for (const d of c.dust) union(d.shape, 'rgb(200,140,220)', 0.3);
  for (const b of c.bodies) {
    const col = b.kind === 'hole' ? (b.look === 1 ? [0.3, 0.6, 1] : T.disk) : b.kind === 'moon' ? [0.7, 0.6, 0.6] : [0.7, 0.8, 1];
    if (b.kind !== 'moon') { const gr = g.createRadialGradient(b.x, b.y, b.r * 0.8, b.x, b.y, b.r * 3.4); gr.addColorStop(0, rgb([1, 0.95, 0.85])); gr.addColorStop(0.25, rgb(col, 0.8)); gr.addColorStop(1, rgb(col, 0)); disc(b.x, b.y, b.r * 3.4, gr); }
    if (b.grip) { g.strokeStyle = rgb(col, 0.5); g.lineWidth = 8; g.setLineDash([30, 30]); g.beginPath(); g.arc(b.x, b.y, b.grip, 0, 7); g.stroke(); g.setLineDash([]); }
    disc(b.x, b.y, b.r, b.kind === 'hole' ? '#000' : rgb(col));
  }
  const sc = { tee: T.turf2, fairway: T.turf, green: T.green, sand: T.sand, ice: T.ice };
  for (const i of c.islands) { shape(i.shape, hexA(sc[i.surface])); for (const p of i.patches) shape(p.shape, hexA(sc[p.surface])); }
  for (const w of c.walls) shape([w.c], w.kind === 'rock' ? '#8a7f88' : w.kind === 'bumper' ? '#ff4fd8' : '#d9d2c4');
  for (const k of c.rocks) disc(k.x, k.y, k.r, k.kind === 'bumper' ? '#ff4fd8' : '#9a8f98');
  for (const p of c.portals) { disc(p.ax, p.ay, p.r, '#ff9a2a'); disc(p.bx, p.by, p.r, '#3aa8ff'); }
  for (const q of c.gates) { g.strokeStyle = '#40ffc0'; g.lineWidth = 14; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.stroke(); }
  for (const j of c.jets) { g.strokeStyle = 'rgba(170,150,255,.8)'; g.lineWidth = 16; g.beginPath(); g.moveTo(j.x - j.len * 0.7, j.y - j.len * 0.7); g.lineTo(j.x + j.len * 0.7, j.y + j.len * 0.7); g.stroke(); }
  disc(c.tee.x, c.tee.y, 22, '#fff');
  g.setTransform(1, 0, 0, 1, 0, 0);
  const x = W / 2 + c.cup.x * s, y = H / 2 - c.cup.y * s;
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 18); g.stroke();
  g.fillStyle = '#ff4a3a'; g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x + 12, y - 14); g.lineTo(x, y - 10); g.fill();
}
