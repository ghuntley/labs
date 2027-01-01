import { T, KIND } from './tuning.js';

const PAL = {
  grass: ['#d7b15a', '#c9a24a', '#e0c06a'],
  bush: ['#3f6a32', '#2f5428', '#4d7a3a'],
  trail: '#8a5a32',
  trailGood: '#c49258',
  brk: '#efe2b8',
  water: '#2f7f8a',
  rock: '#7a6a58',
  town: '#c45a32',
  depot: '#d9c27a',
  fire: '#ff6a1a',
  core: '#ffe27a',
  burned: '#2a2420',
};

function hash(x, y, s = 1) {
  const n = Math.imul(x + 19, 374761393) ^ Math.imul(y + 7, 668265263) ^ s;
  return ((n >>> 0) % 1000) / 1000;
}

export function layout(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 960;
  const h = canvas.clientHeight || 640;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const padX = 12;
  const padTop = 78;
  const padBot = 78;
  const scale = Math.min((w - padX * 2) / (T.cols * T.cellPx), (h - padTop - padBot) / (T.rows * T.cellPx));
  const ox = (w - T.cols * T.cellPx * scale) / 2;
  const oy = padTop + (h - padTop - padBot - T.rows * T.cellPx * scale) / 2;
  return { dpr, w, h, scale, ox, oy, cell: T.cellPx * scale };
}

export function cellAt(view, px, py) {
  const x = Math.floor((px - view.ox) / view.cell);
  const y = Math.floor((py - view.oy) / view.cell);
  if (x < 0 || y < 0 || x >= T.cols || y >= T.rows) return null;
  return { x, y };
}

export function draw(ctx, g, view, t, prefs) {
  const { dpr, w, h, ox, oy, cell, scale } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, g.phase === 'season' || g.phase === 'chase' ? '#f0a15a' : '#8ec4e0');
  sky.addColorStop(1, '#e8c98a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const shake = prefs.reduced ? 0 : (prefs.shake / 100) * T.shakePx * g.trauma * g.trauma;
  ctx.save();
  ctx.translate((Math.sin(t * 37) * shake) | 0, (Math.cos(t * 29) * shake) | 0);

  if (g.phase === 'chase' && g.chase) drawChase(ctx, g, view, t, prefs);
  else drawMap(ctx, g, view, t);

  ctx.restore();

  if (!prefs.reduced && prefs.flash > 0 && g.flash > 0) {
    ctx.fillStyle = `rgba(255, 230, 170, ${(prefs.flash / 100) * T.flashAlpha * g.flash})`;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawMap(ctx, g, view, t) {
  const { ox, oy, cell } = view;
  for (let y = 0; y < T.rows; y++)
    for (let x = 0; x < T.cols; x++) {
      const c = g.cells[y * T.cols + x];
      const px = ox + x * cell,
        py = oy + y * cell;
      drawCell(ctx, c, x, y, px, py, cell, t, g);
    }
  for (const town of g.towns) drawTown(ctx, town, ox, oy, cell);
  drawDepot(ctx, g.depot, ox, oy, cell);
  for (const tanker of g.tankers) drawTanker(ctx, tanker, ox, oy, cell);
  drawWind(ctx, g, view);
}

function drawCell(ctx, c, x, y, px, py, cell, t, g) {
  let fill = PAL.grass[(x + y) % 3];
  if (c.k === KIND.BUSH) fill = PAL.bush[(x * 3 + y) % 3];
  if (c.k === KIND.TRAIL) fill = c.trail >= 70 ? PAL.trailGood : PAL.trail;
  if (c.k === KIND.WATER) fill = PAL.water;
  if (c.k === KIND.ROCK) fill = PAL.rock;
  if (c.k === KIND.TOWN) fill = '#c9844a';
  if (c.k === KIND.DEPOT) fill = PAL.depot;
  if (c.burned) fill = PAL.burned;
  ctx.fillStyle = fill;
  ctx.fillRect(px, py, cell + 0.4, cell + 0.4);
  if (c.k === KIND.BUSH && !c.burned) {
    ctx.fillStyle = '#1e3a1c';
    const n = 2 + ((x + y) % 2);
    for (let i = 0; i < n; i++) {
      const hx = px + cell * (0.25 + hash(x, y, i) * 0.5);
      const hy = py + cell * (0.35 + hash(y, x, i + 3) * 0.4);
      ctx.beginPath();
      ctx.ellipse(hx, hy, cell * 0.16, cell * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (c.k === KIND.WATER) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(px + 2, py + cell * 0.5 + Math.sin(t * 2 + x) * 1.5);
    ctx.lineTo(px + cell - 2, py + cell * 0.55);
    ctx.stroke();
  }
  if (c.brk > 20) {
    ctx.fillStyle = `rgba(244, 232, 190, ${0.45 + c.brk / 220})`;
    ctx.fillRect(px + 1, py + cell * 0.32, cell - 2, cell * 0.36);
    ctx.strokeStyle = '#fff6d4';
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.strokeRect(px + 1.5, py + 1.5, cell - 3, cell - 3);
  }
  if (c.fire > 0) {
    const flick = 0.7 + Math.sin(t * 14 + x * 2 + y) * 0.3;
    const grd = ctx.createRadialGradient(px + cell / 2, py + cell * 0.55, 1, px + cell / 2, py + cell / 2, cell * 0.85);
    grd.addColorStop(0, PAL.core);
    grd.addColorStop(0.4, PAL.fire);
    grd.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = grd;
    ctx.globalAlpha = 0.7 + flick * 0.3;
    ctx.beginPath();
    ctx.moveTo(px + cell * 0.5, py + cell * 0.08);
    ctx.quadraticCurveTo(px + cell * 0.82, py + cell * 0.45, px + cell * 0.62, py + cell * 0.88);
    ctx.quadraticCurveTo(px + cell * 0.5, py + cell * 0.7, px + cell * 0.38, py + cell * 0.88);
    ctx.quadraticCurveTo(px + cell * 0.18, py + cell * 0.45, px + cell * 0.5, py + cell * 0.08);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(70,60,52,0.35)';
    ctx.beginPath();
    ctx.ellipse(px + cell * 0.58, py - cell * 0.08 - ((t * 10 + x) % 6), cell * 0.2, cell * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTown(ctx, town, ox, oy, cell) {
  const x = ox + town.x * cell,
    y = oy + town.y * cell;
  ctx.fillStyle = town.lost ? '#4a3028' : '#efe6c8';
  ctx.fillRect(x + cell * 0.15, y + cell * 0.45, cell * 0.7, cell * 0.55);
  ctx.fillStyle = town.lost ? '#2a1814' : '#b4332a';
  ctx.beginPath();
  ctx.moveTo(x + cell * 0.05, y + cell * 0.5);
  ctx.lineTo(x + cell * 0.5, y + cell * 0.12);
  ctx.lineTo(x + cell * 0.95, y + cell * 0.5);
  ctx.fill();
  ctx.fillStyle = '#f4efe0';
  ctx.font = `${Math.max(9, cell * 0.38)}px Barlow, sans-serif`;
  ctx.fillText(town.name, x, y - 3);
}

function drawDepot(ctx, depot, ox, oy, cell) {
  const x = ox + depot.x * cell,
    y = oy + depot.y * cell;
  ctx.fillStyle = '#f2d36b';
  ctx.fillRect(x - cell * 0.7, y - cell * 0.4, cell * 1.6, cell * 1.1);
  ctx.fillStyle = '#2b2118';
  ctx.font = `${Math.max(9, cell * 0.36)}px Barlow, sans-serif`;
  ctx.fillText('DEPOT', x - cell * 0.55, y + cell * 0.25);
}

function drawTanker(ctx, tanker, ox, oy, cell) {
  const x = ox + tanker.x * cell + cell / 2,
    y = oy + tanker.y * cell + cell / 2;
  ctx.fillStyle = '#d7261e';
  ctx.fillRect(x - cell * 0.28, y - cell * 0.16, cell * 0.56, cell * 0.32);
  ctx.fillStyle = '#f4efe0';
  ctx.fillRect(x + cell * 0.08, y - cell * 0.12, cell * 0.16, cell * 0.18);
}

function drawWind(ctx, g, view) {
  const x = view.ox + 22,
    y = view.oy + 22;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(36,22,14,0.72)';
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate((g.wind * Math.PI) / 4);
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(6, 8);
  ctx.lineTo(-6, 8);
  ctx.fill();
  ctx.restore();
}

function drawChase(ctx, g, view, t, prefs) {
  drawMap(ctx, g, view, t);
  const c = g.chase;
  const { ox, oy, cell } = view;
  drawUte(ctx, ox + c.px * cell, oy + c.py * cell, c.pang, cell, '#ffe14a', true);
  drawUte(ctx, ox + c.ax * cell, oy + c.ay * cell, c.aang, cell, '#d8c8a0', false);
  ctx.fillStyle = 'rgba(20, 8, 28, 0.55)';
  ctx.fillRect(view.w - 148, 12, 132, 132);
  ctx.strokeStyle = '#ff4ad8';
  ctx.strokeRect(view.w - 148, 12, 132, 132);
  for (let y = 0; y < T.rows; y += 2)
    for (let x = 0; x < T.cols; x += 2) {
      const cellC = g.cells[y * T.cols + x];
      ctx.fillStyle = cellC.fire ? '#ff6a1a' : cellC.k === KIND.WATER ? '#2f7f8a' : '#3f6a32';
      ctx.fillRect(view.w - 144 + x * 3.4, 16 + y * 4.6, 3.2, 4.4);
    }
  ctx.fillStyle = '#ffe14a';
  ctx.fillRect(view.w - 144 + c.px * 3.4, 16 + c.py * 4.6, 5, 5);
  ctx.fillStyle = '#ff4ad8';
  ctx.fillRect(view.w - 144 + c.ax * 3.4, 16 + c.ay * 4.6, 5, 5);
  ctx.fillStyle = '#fff';
  ctx.font = '700 13px Barlow, sans-serif';
  ctx.fillText('WANTED', view.w - 140, view.h - 86);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < Math.round(c.wanted) ? '#ff4ad8' : '#4a3058';
    ctx.beginPath();
    ctx.arc(view.w - 132 + i * 18, view.h - 68, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawUte(ctx, x, y, ang, cell, color, lights) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.fillRect(-cell * 0.45, -cell * 0.22, cell * 0.9, cell * 0.44);
  ctx.fillStyle = '#1a1210';
  ctx.fillRect(-cell * 0.1, -cell * 0.16, cell * 0.28, cell * 0.32);
  if (lights) {
    ctx.fillStyle = Math.sin(performance.now() / 80) > 0 ? '#4ad2ff' : '#ff3b4a';
    ctx.fillRect(-cell * 0.42, -cell * 0.26, cell * 0.16, cell * 0.1);
  }
  ctx.restore();
}
