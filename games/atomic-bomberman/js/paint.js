import { T } from './tuning.js';
import { POWER, TILE } from './maps.js';
import { tileOf } from './sim.js';

const SUITS = [
  ['#f4f1ea', '#c9c2b4', '#2b2a28'],
  ['#3a3d48', '#1c1e26', '#f0c14a'],
  ['#e24b3b', '#8e241c', '#ffe1a8'],
  ['#3d7dff', '#1b3f99', '#d6ecff'],
  ['#3cbf62', '#1c6b34', '#e5ffd0'],
  ['#f0c431', '#a67a10', '#fff4c2'],
  ['#ef6fb0', '#9a2d68', '#ffe0f1'],
  ['#3ed0d8', '#1a7d86', '#ddffff'],
  ['#f08a2a', '#9a4a0c', '#ffe2c0'],
  ['#9b6bff', '#5430a8', '#efe4ff'],
];

const THEME = {
  garden: { floor: '#6fbf57', floor2: '#5aa646', grout: '#3e7a32', sky: '#87c5ff' },
  factory: { floor: '#8b909c', floor2: '#6f7582', grout: '#3d424c', sky: '#2c3140' },
  bounce: { floor: '#f2a0c4', floor2: '#e07eab', grout: '#9a3d6c', sky: '#ffd6ea' },
  warp: { floor: '#6d5ad6', floor2: '#5343b0', grout: '#2c2468', sky: '#1a1440' },
  arrows: { floor: '#e2c15a', floor2: '#c9a33a', grout: '#7a5c14', sky: '#ffe9a3' },
  chaos: { floor: '#d4653a', floor2: '#b04828', grout: '#6a2414', sky: '#3a120c' },
};

function shade(ctx, x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function layout(canvas, trailer) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = trailer ? 1920 : window.innerWidth;
  const h = trailer ? 1080 : window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const padX = trailer ? 80 : 16;
  const padY = trailer ? 90 : 72;
  const tile = Math.floor(Math.min((w - padX * 2) / T.cols, (h - padY * 2) / T.rows));
  return {
    dpr, w, h, tile,
    ox: Math.floor((w - tile * T.cols) / 2),
    oy: Math.floor((h - tile * T.rows) / 2) + (trailer ? 10 : 8),
  };
}

function drawTile(ctx, tile, x, y, s, theme, t) {
  const pal = THEME[theme] ?? THEME.garden;
  ctx.fillStyle = (x + y) % 2 ? pal.floor : pal.floor2;
  ctx.fillRect(x * s, y * s, s, s);
  ctx.strokeStyle = pal.grout;
  ctx.lineWidth = 1;
  ctx.strokeRect(x * s + 0.5, y * s + 0.5, s - 1, s - 1);
  if (tile === TILE.pillar || tile === TILE.wall) {
    const g = ctx.createLinearGradient(x * s, y * s, x * s + s, y * s + s);
    g.addColorStop(0, tile === TILE.wall ? '#d9dde6' : '#d8c7a4');
    g.addColorStop(0.45, tile === TILE.wall ? '#8d93a3' : '#8d7a55');
    g.addColorStop(1, tile === TILE.wall ? '#4c5160' : '#4d4330');
    ctx.fillStyle = g;
    ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.fillRect(x * s + 4, y * s + 4, s * 0.35, 4);
  } else if (tile === TILE.brick) {
    ctx.fillStyle = '#c4653a';
    ctx.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
    ctx.strokeStyle = '#7a3418';
    ctx.strokeRect(x * s + 6, y * s + 6, s - 12, s - 12);
    ctx.fillStyle = 'rgba(255,220,180,.35)';
    ctx.fillRect(x * s + 6, y * s + 6, s - 12, 4);
  } else if (tile >= TILE.conveyN && tile <= TILE.conveyW) {
    ctx.fillStyle = '#2b313c';
    ctx.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
    ctx.fillStyle = '#f0c431';
    const dir = tile - TILE.conveyN;
    ctx.save();
    ctx.translate(x * s + s / 2, y * s + s / 2);
    ctx.rotate(dir * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.22);
    ctx.lineTo(s * 0.16, s * 0.12);
    ctx.lineTo(-s * 0.16, s * 0.12);
    ctx.fill();
    ctx.restore();
  } else if (tile === TILE.trampoline) {
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.ellipse(x * s + s / 2, y * s + s * 0.62, s * 0.32, s * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4f8b';
    ctx.beginPath();
    ctx.ellipse(x * s + s / 2, y * s + s * 0.48, s * 0.34, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile === TILE.warp) {
    ctx.strokeStyle = `hsl(${(t * 80) % 360} 90% 70%)`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x * s + s / 2, y * s + s / 2, s * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tile >= TILE.arrowN && tile <= TILE.arrowW) {
    ctx.fillStyle = 'rgba(40,20,0,.35)';
    ctx.save();
    ctx.translate(x * s + s / 2, y * s + s / 2);
    ctx.rotate((tile - TILE.arrowN) * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.lineTo(s * 0.16, s * 0.14);
    ctx.lineTo(-s * 0.16, s * 0.14);
    ctx.fill();
    ctx.restore();
  }
}

function drawBomber(ctx, p, s, time) {
  const [hi, mid, eye] = SUITS[p.id % SUITS.length];
  const bounce = p.air > 0 ? Math.sin((1 - p.air / (T.trampolineAirMs / 1000)) * Math.PI) * T.trampolineLift : 0;
  const walk = p.alive && (p.wishX || p.wishY) ? Math.sin(time * 14 + p.id) * 0.08 : Math.sin(time * 3 + p.id) * 0.03;
  const x = p.x * s, y = (p.y - bounce) * s;
  ctx.save();
  ctx.translate(x, y);
  if (p.ghost) ctx.globalAlpha = 0.55;
  if (!p.alive && !p.ghost) {
    ctx.rotate(Math.min(1.2, (p.deadFor ?? 0) * 3));
    ctx.globalAlpha = 0.8;
  }
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.32, s * 0.28, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(1 + walk, 1 - walk);
  ctx.fillStyle = mid;
  ctx.beginPath();
  ctx.ellipse(-s * 0.12, s * 0.28, s * 0.09, s * 0.06, 0, 0, Math.PI * 2);
  ctx.ellipse(s * 0.12, s * 0.28, s * 0.09, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  shade(ctx, 0, s * 0.06, s * 0.30, hi, mid);
  shade(ctx, 0, -s * 0.16, s * 0.24, hi, mid);
  ctx.fillStyle = mid;
  ctx.fillRect(-s * 0.22, -s * 0.28, s * 0.44, s * 0.08);
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.ellipse(-s * 0.08, -s * 0.18, s * 0.045, s * 0.06, 0, 0, Math.PI * 2);
  ctx.ellipse(s * 0.08, -s * 0.18, s * 0.045, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-s * 0.07, -s * 0.2, s * 0.015, 0, Math.PI * 2);
  ctx.arc(s * 0.09, -s * 0.2, s * 0.015, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = mid;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.38);
  ctx.quadraticCurveTo(s * 0.12, -s * 0.5, s * 0.04, -s * 0.56);
  ctx.stroke();
  ctx.fillStyle = '#ffef8a';
  ctx.beginPath();
  ctx.arc(s * 0.04, -s * 0.56, s * 0.045, 0, Math.PI * 2);
  ctx.fill();
  if (p.invuln > 0 && Math.floor(time * 12) % 2) ctx.globalAlpha *= 0.45;
  ctx.restore();
}

function drawBomb(ctx, bomb, s, time) {
  const x = bomb.x * s, y = bomb.y * s;
  const pulse = 1 + Math.sin(time * 10 + bomb.id) * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.22, s * 0.22, s * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  shade(ctx, x, y, s * 0.26 * pulse, bomb.jelly ? '#7dffb0' : '#4a4f5c', '#12141a');
  ctx.strokeStyle = '#c9a36a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.24);
  ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.4, x + s * 0.02, y - s * 0.46);
  ctx.stroke();
  ctx.fillStyle = time * 20 % 2 > 1 ? '#fff3a0' : '#ff6a2a';
  ctx.beginPath();
  ctx.arc(x + s * 0.02, y - s * 0.46, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawBlast(ctx, blast, s) {
  const a = Math.max(0, blast.life / (T.blastLifeMs / 1000));
  const x = blast.x * s, y = blast.y * s;
  ctx.fillStyle = `rgba(255, 90, 20, ${0.35 + a * 0.5})`;
  ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
  ctx.fillStyle = `rgba(255, 240, 170, ${a})`;
  ctx.fillRect(x + s * 0.22, y + s * 0.22, s * 0.56, s * 0.56);
}

function drawPickup(ctx, item, s, time) {
  const x = item.x * s + s / 2, y = item.y * s + s / 2 + Math.sin(time * 5 + item.x) * 2;
  ctx.fillStyle = item.kind === POWER.disease ? '#7dff4a' : '#ffe27a';
  ctx.beginPath();
  ctx.roundRect(x - s * 0.22, y - s * 0.22, s * 0.44, s * 0.44, 6);
  ctx.fill();
  ctx.fillStyle = '#3a2208';
  ctx.font = `700 ${Math.floor(s * 0.28)}px Barlow, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = ['', 'B', 'F', 'G', 'S', 'K', 'P', 'H', 'L', 'J', 'R', '?', '!'][item.kind] ?? '?';
  ctx.fillText(label, x, y + 1);
}

export function draw(canvas, match, view, prefs, announce) {
  const ctx = canvas.getContext('2d');
  const { dpr, w, h, tile, ox, oy } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pal = THEME[match.arena.theme] ?? THEME.garden;
  ctx.fillStyle = pal.sky;
  ctx.fillRect(0, 0, w, h);
  const shake = (prefs.shake / 100) * (match.trauma ?? 0) ** 2 * T.shakeMaxPx;
  ctx.save();
  ctx.translate(ox + (Math.random() - 0.5) * shake, oy + (Math.random() - 0.5) * shake);
  for (let y = 0; y < T.rows; y++) {
    for (let x = 0; x < T.cols; x++) drawTile(ctx, match.tile(x, y), x, y, tile, match.arena.theme, match.time);
  }
  for (const item of match.pickups) drawPickup(ctx, item, tile, match.time);
  for (const bomb of match.bombs) drawBomb(ctx, bomb, tile, match.time);
  for (const blast of match.blasts) drawBlast(ctx, blast, tile);
  const order = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of order) drawBomber(ctx, p, tile, match.time);
  ctx.restore();
  if ((prefs.flash ?? 0) > 0 && match.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(prefs.flash / 100) * match.flash * 0.35})`;
    ctx.fillRect(0, 0, w, h);
  }
  if (announce) {
    ctx.fillStyle = 'rgba(20,10,8,.55)';
    ctx.fillRect(w * 0.18, 8, w * 0.64, 48);
    ctx.fillStyle = '#ffe27a';
    ctx.font = `800 ${Math.max(24, Math.floor(w * 0.028))}px Barlow, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(announce, w / 2, 42);
  }
}
