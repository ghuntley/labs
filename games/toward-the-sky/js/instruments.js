const $ = id => document.getElementById(id);
const cyan = '#55dfff', gold = '#ffd365', ink = '#0a1b2c';
const tau = 2 * Math.PI;

export function fmtAlt(m) {
  return Math.abs(m) >= 10000 ? `${(m / 1000).toFixed(1)} km` : `${m.toFixed(1)} m`;
}

function surface(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const width = Math.round(w * dpr), height = Math.round(h * dpr);
  if (width !== canvas.width || height !== canvas.height) {
    canvas.width = width;
    canvas.height = height;
  }
  const c = canvas.getContext('2d');
  c.setTransform(width / w, 0, 0, height / h, 0, 0);
  c.clearRect(0, 0, w, h);
  c.lineCap = c.lineJoin = 'round';
  return { c, w, h };
}

function line(c, color, width, x, y, x2, y2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

function disc(c, x, y, r, fill, stroke, thickness = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.lineWidth = thickness;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function drawMap(f) {
  const map = $('trajectory');
  const { c, w, h } = surface(map);
  const { path, apX, maxAlt, impactX } = f.prediction;
  map.setAttribute('aria-label', `Apoapsis ${fmtAlt(maxAlt)}, impact ${fmtAlt(impactX)} downrange`);
  // Scale axes separately so both a lofted shot and a low skimmer are legible.
  // Include the entire history: steering can reverse the direction of travel.
  let min = Math.min(0, f.x, apX), max = Math.max(0, f.x, apX);
  for (const trace of [f.trail, path]) {
    for (const p of trace) {
      min = Math.min(min, p.x);
      max = Math.max(max, p.x);
    }
  }
  const compact = w < 245;
  const floor = h - 23, top = 23, pad = 15;
  const sx = (w - 2 * pad) / Math.max(1, max - min);
  const sy = (floor - top) / Math.max(1, maxAlt);
  const x = m => pad + (m - min) * sx;
  const y = m => floor - m * sy;
  const px = x(f.x), py = y(f.y), ax = x(apX), ix = x(impactX);
  for (let i = 0; i <= 6; i++) {
    const u = pad + (w - pad * 2) * i / 6;
    line(c, '#b3e6ff15', 1, u, top, u, floor);
  }
  for (let i = 0; i < 3; i++) {
    const v = top + (floor - top) * i / 3;
    line(c, '#b3e6ff15', 1, pad, v, w - pad, v);
  }
  line(c, '#aacadd80', 1, pad - 5, floor, w - pad + 5, floor);
  c.setLineDash([2, 4]);
  line(c, '#55dfff96', 1, ax, top, ax, floor);
  c.setLineDash([]);

  c.beginPath();
  for (const p of f.trail) c.lineTo(x(p.x), y(p.y));
  c.lineTo(px, py);
  c.strokeStyle = gold;
  c.lineWidth = 2.25;
  c.stroke();
  c.beginPath();
  c.moveTo(px, py);
  // The predictor runs less frequently than the instruments. Don't double back.
  for (const p of path) if (p.time > f.time) c.lineTo(x(p.x), y(p.y));
  c.strokeStyle = cyan;
  c.shadowColor = '#20afffa8';
  c.shadowBlur = 6;
  c.stroke();
  c.shadowBlur = 0;

  c.font = `700 ${compact ? 11 : 13}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.fillStyle = cyan;
  const label = `Ap ${fmtAlt(maxAlt)}`;
  const inset = c.measureText(label).width / 2 + 7;
  c.fillText(label, Math.max(inset, Math.min(w - inset, ax)), 13);
  disc(c, ax, y(maxAlt), 3.5, ink, cyan, 2);
  line(c, '#fff', 3, x(0) - 4, floor, x(0) + 4, floor);
  line(c, '#fff', 2, x(0), floor, x(0), floor - 5);
  disc(c, ix, floor, 4.5, ink, '#ff9668', 1.8);
  disc(c, ix, floor, 1.6, '#ff9668');
  c.textAlign = impactX < 0 ? 'right' : 'left';
  c.fillStyle = '#d3e1ed';
  c.fillText('Pad', impactX < 0 ? w - 10 : 10, h - 5);
  c.textAlign = impactX < 0 ? 'left' : 'right';
  c.fillStyle = '#ffb288';
  c.fillText(`${f.landed ? 'Landed' : 'Impact'} ${fmtAlt(impactX)}`, impactX < 0 ? 10 : w - 10, h - 5);

  // White ship points along the tangent in *map* coordinates.
  c.save();
  c.translate(px, py);
  c.rotate(Math.atan2(f.vx * sx, f.vy * sy));
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(5, 6);
  c.lineTo(0, 4);
  c.lineTo(-5, 6);
  c.closePath();
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = 'white';
  c.fill();
  c.restore();
}

function drawNavball(f) {
  const { c, w } = surface($('navball'));
  c.translate(w / 2, w / 2);
  c.scale(w / 120, w / 120);
  disc(c, 0, 0, 59, '#0c1a29', '#899da9', 1.5);
  for (let i = 0; i < 36; i++) {
    line(c, i % 3 ? '#7293aa' : '#fff', i % 3 ? 1 : 2, 0, -56, 0, i % 3 ? -55 : -53);
    c.rotate(tau / 36);
  }
  const r = 50;
  c.save();
  disc(c, 0, 0, r, '#198bc6');
  c.clip();
  // Orthographic projection of the local horizon on a pitching sphere.
  // Straight up is all sky, horizontal is half sky, nose down is all earth.
  const elevation = Math.asin(Math.cos(f.pitch));
  c.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = i * Math.PI / 60;
    c.lineTo(-r * Math.cos(t), r * Math.sin(t) * Math.sin(elevation));
  }
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  c.stroke();
  c.lineTo(r, r);
  c.lineTo(-r, r);
  c.fillStyle = '#bb612d';
  c.fill();
  for (let lat = -75; lat <= 75; lat += 15) {
    const angle = elevation - lat * Math.PI / 180;
    if (!lat || Math.abs(angle) > 1.32) continue;
    const y = r * Math.sin(angle), len = lat % 30 ? 8 : 16;
    line(c, '#ffffffa0', 1.3, -len, y, len, y);
  }
  const shade = c.createRadialGradient(-9, -14, 5, 0, 0, r);
  shade.addColorStop(0, '#ffffff26');
  shade.addColorStop(0.65, '#09182c0f');
  shade.addColorStop(1, '#00142ba8');
  disc(c, 0, 0, r, shade);
  c.restore();

  // Fixed nose index. Velocity cues ahead of the ship move across its centre;
  // the opposite (rear hemisphere) cue rides the lower limb instead of vanishing.
  for (const sign of [-1, 1]) {
    line(c, ink, 5, sign * 11, 0, sign * 26, 0);
    line(c, gold, 2.6, sign * 11, 0, sign * 26, 0);
  }
  disc(c, 0, 0, 2, gold, ink);
  if (f.speed < 0.01) return;
  const relative = Math.atan2(f.vx, f.vy) - f.pitch;
  for (const sign of [1, -1]) {
    const x = 39 * sign * Math.sin(relative), y = 39 * Math.max(0, -sign * Math.cos(relative));
    const color = sign > 0 ? '#c2ff43' : '#ffea4a';
    disc(c, x, y, 6.3, '#12202c70', ink, 4);
    disc(c, x, y, 6.3, 'transparent', color, 2.2);
    if (sign > 0) {
      line(c, color, 2, x, y - 6, x, y - 10);
      for (const s of [-1, 1]) line(c, color, 2, x + s * 6, y, x + s * 10, y);
    } else {
      for (const s of [-1, 1]) line(c, color, 1.9, x - 4 * s, y - 4, x + 4 * s, y + 4);
    }
  }
}

export function drawInstruments(f, zone) {
  $('f-alt').textContent = fmtAlt(f.y);
  $('f-ap').textContent = fmtAlt(f.prediction.maxAlt);
  $('f-range').textContent = fmtAlt(f.x);
  $('f-vel').textContent = `${f.speed.toFixed(1)} m/s`;
  $('f-pitch').textContent = `${Math.round(f.pitch * 360 / tau) % 360}°`;
  $('f-wind').textContent = `${Math.abs(f.airWind).toFixed(1)} m/s ${f.wind >= 0 ? '→' : '←'}`;
  $('f-zone').textContent = zone;
  $('f-phase').textContent = f.landed ? 'Landed' : f.chuteOpen ? 'Chute' : f.fuelLeft ? 'Boost' : f.vy > 0 ? 'Coast' : 'Descent';
  $('f-score').textContent = f.score.toLocaleString();
  $('f-fuel-fill').style.width = `${100 * f.fuelLeft / f.fuelMax}%`;
  drawMap(f);
  drawNavball(f);
}
