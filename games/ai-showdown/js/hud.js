// Heads-up display, drawn on the same canvas as the arena.
import { T, clamp } from './tuning.js';
import { tierOf } from './rules.js';
import { INK, TAU, BODY, rr, circ, poly, fs, line, text, wrap, lin, glow, star, easeOut, easeBack, sparkle } from './paint.js';
import { elonHead, darioHead, TEAM, CREW, emblem, crewMark } from './chars.js';
import { MOVE_TEXT, VENUE_TEXT } from './content.js';

export function icon(c, k, x, y, s, col = '#fff') {
  c.save(); c.translate(x, y); c.scale(s / 24, s / 24);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const F = (f = col) => fs(c, f, 2.6);
  switch (k) {
    case 'boost': case 'fire':
      if (k === 'boost') { poly(c, [4, -12, -8, 2, -1, 2, -4, 12, 8, -3, 1, -3]); F(); }
      else { c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(10, -4, 11, 4, 7, 9); c.quadraticCurveTo(0, 14, -7, 9); c.bezierCurveTo(-11, 4, -8, -2, -5, -5); c.quadraticCurveTo(-3, -1, -2, -2); c.quadraticCurveTo(-2, -8, 0, -12); F(); }
      break;
    case 'post': rr(c, -11, -10, 22, 16, 5); F(); poly(c, [-5, 5, -6, 12, 2, 5]); F(); c.fillStyle = col; c.fillRect(-5, 2, 7, 4); line(c, -6, -4, 6, -4, INK, 2.4); line(c, -6, 1, 2, 1, INK, 2.4); break;
    case 'thread': for (const [a, b] of [[-6, 5], [6, 5], [0, -6]]) { rr(c, a - 6, b - 5, 12, 10, 3); F(); } break;
    case 'magnet': c.beginPath(); c.arc(0, 0, 8, 0, Math.PI); c.lineTo(-8, -9); c.moveTo(8, 0); c.lineTo(8, -9); fs(c, null, 10); fs(c, null, 5.5, col); line(c, -8, -9, -8, -6, '#fff', 5.5); line(c, 8, -9, 8, -6, '#fff', 5.5); break;
    case 'chart': poly(c, [-11, 10, -4, 2, 1, 5, 10, -8], false); fs(c, null, 7); fs(c, null, 3.5, col); poly(c, [3, -11, 12, -11, 12, -2]); F(); break;
    case 'rocket': c.rotate(0.7); c.beginPath(); c.moveTo(0, -13); c.quadraticCurveTo(8, -6, 6, 7); c.lineTo(-6, 7); c.quadraticCurveTo(-8, -6, 0, -13); F(); circ(c, 0, -3, 3); fs(c, INK, 0); poly(c, [-4, 9, 0, 15, 4, 9]); fs(c, '#ffb02e', 2); break;
    case 'shield': c.beginPath(); c.moveTo(0, -12); c.lineTo(10, -8); c.quadraticCurveTo(10, 6, 0, 12); c.quadraticCurveTo(-10, 6, -10, -8); c.closePath(); F(); break;
    case 'hand': case 'clover': star(c, 0, 0, 13, k === 'hand' ? 7 : 5, k === 'hand' ? 8 : 4); F(); break;
    case 'clock': circ(c, 0, 0, 11); F(); poly(c, [0, -6, 0, 0, 5, 3], false); fs(c, null, 2.8); break;
    case 'truck': rr(c, -12, -8, 15, 14, 2); F(); rr(c, 3, -3, 9, 9, 2); F(); circ(c, -6, 8, 3.5); fs(c, INK, 0); circ(c, 7, 8, 3.5); fs(c, INK, 0); break;
    case 'wind': for (const [a, l] of [[-6, 8], [0, 12], [6, 6]]) { line(c, -11, a, l, a, INK, 6.5); line(c, -11, a, l, a, col, 3); } break;
  }
  c.restore();
}

function portrait(c, v, team, x, y, r) {
  const m = v.m, col = TEAM[team];
  const b = team ? m.boss : v.speaker();
  const a = b ? v.actor(b) : {};
  circ(c, x, y + r * 0.08, r + 3); fs(c, INK, 0);
  circ(c, x, y, r); c.fillStyle = lin(c, x, y - r, x, y + r, col.main, col.dark); c.fill();
  c.save(); circ(c, x, y, r - 1); c.clip();
  c.fillStyle = 'rgba(255,255,255,.14)';
  for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + v.t * 0.3; poly(c, [x, y, x + Math.cos(an) * r * 1.5, y + Math.sin(an) * r * 1.5, x + Math.cos(an + 0.4) * r * 1.5, y + Math.sin(an + 0.4) * r * 1.5]); c.fill(); }
  const lead = m.score[team] - m.score[1 - team];
  let mood = a.mood || (team ? 'calm' : 'grin');
  if (!a.mood && !m.over) mood = lead < -m.target * 0.2 ? (team ? 'worry' : 'focus') : lead > m.target * 0.2 ? 'smug' : mood;
  if (m.over) mood = m.winner === team ? 'cheer' : team ? 'shock' : 'sad';
  if (team && b?.mood === 1) mood = 'shock';
  const bob = Math.sin(v.t * 3 + team) * r * 0.03 - v.pop[team] * r * 0.06;
  c.translate(x + (team ? r * 0.08 : -r * 0.08), y + r * 0.2 + bob);
  const s = r / 50; c.scale(team ? -s : s, s);
  const o = { mood, talk: a.talk > 0 ? v.t : 0, look: b?.look ?? 0, turn: 0.5, blink: (v.t + team * 1.7) % 4 < 0.12 };
  if (team) darioHead(c, o); else elonHead(c, o);
  c.restore();
  circ(c, x, y, r); fs(c, null, Math.max(3, r * 0.1));
  circ(c, x, y, r - r * 0.09); fs(c, null, Math.max(1.5, r * 0.05), col.light);
}

function bar(c, v, team, x, y, w, h, ltr = false) {
  const m = v.m, col = TEAM[team], f = clamp(v.shown[team] / m.target, 0, 1), rev = team && !ltr, dir = rev ? -1 : 1;
  // pending (carried) preview
  let carry = 0;
  if (!m.over) for (const b of team ? m.rivals : m.players) if (b.load) carry += b.haul * (team ? 1 : m.bankMul(b));
  const X = q => (rev ? x + w - q : x);
  rr(c, x - 3, y - 3 + 4, w + 6, h + 6, h / 2 + 3); fs(c, 'rgba(10,5,30,.5)', 0);
  rr(c, x, y, w, h, h / 2); fs(c, '#1d1838', 0);
  c.save(); rr(c, x, y, w, h, h / 2); c.clip();
  const cf = clamp((v.shown[team] + carry) / m.target, 0, 1);
  if (cf > f) { c.fillStyle = col.main + '55'; c.fillRect(X(cf * w), y, cf * w, h); }
  if (f > 0) {
    c.fillStyle = lin(c, 0, y, 0, y + h, col.light, col.main, col.dark); c.fillRect(X(f * w), y, f * w, h);
    c.fillStyle = 'rgba(255,255,255,.18)';
    const off = (v.t * 40 * dir) % (h * 1.5);
    c.save(); c.beginPath(); c.rect(X(f * w), y, f * w, h); c.clip();
    for (let i = -h * 2; i < w + h * 2; i += h * 1.5) { poly(c, [x + i + off, y + h, x + i + off + h * 0.6, y, x + i + off + h * 1.2, y, x + i + off + h * 0.6, y + h]); c.fill(); }
    c.restore();
    if (v.pop[team] > 0) { c.fillStyle = `rgba(255,255,255,${v.pop[team] * 0.5 * v.flashAmt})`; c.fillRect(X(f * w), y, f * w, h); }
  }
  c.fillStyle = 'rgba(10,5,30,.35)';
  for (let i = 1; i < 10; i++) c.fillRect(x + w * i / 10 - 1, y + h * 0.65, 2, h * 0.35);
  c.restore();
  rr(c, x, y, w, h, h / 2); fs(c, null, Math.max(3, h * 0.14));
  const z = h * 0.68 * (1 + v.pop[team] * 0.12);
  const label = Math.round(v.shown[team]).toLocaleString('en-US');
  const ex = rev ? x + w - h * 0.62 : x + h * 0.62;
  circ(c, ex, y + h / 2, h * 0.36); fs(c, INK, 0); emblem(c, team, ex, y + h / 2, h * 0.22, col.main);
  if (!ltr && f < 0.62) text(c, '/ ' + m.target.toLocaleString('en-US'), rev ? x + h * 0.5 : x + w - h * 0.5, y + h / 2 + h * 0.04, h * 0.5, { align: rev ? 'left' : 'right', font: BODY, weight: 800, fill: 'rgba(255,255,255,.6)' });
  else if (!ltr) { star(c, rev ? x + h * 0.6 : x + w - h * 0.6, y + h / 2, h * 0.36, h * 0.16); fs(c, '#ffe14d', 2); }
  text(c, label, rev ? x + w - h * 1.15 : x + h * 1.15, y + h / 2 + h * 0.04, z, { align: rev ? 'right' : 'left', fill: '#fff', stroke: INK, lw: h * 0.2 });
}

function panel(c, x, y, w, h, r, fill = 'rgba(24,16,52,.82)') { rr(c, x, y, w, h, r); fs(c, fill, 3); }

export function drawHud(c, v) {
  const L = v.L, m = v.m, u = L.hu, W = L.w, ins = L.ins, me = v.me;
  const left = Math.ceil(Math.max(0, m.length - Math.max(0, m.t)));
  const clock = m.t >= m.length && !m.over ? 'OT!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const urgent = m.surged && !m.over;
  const vt = VENUE_TEXT[m.vi];
  const names = [m.coop ? 'TEAM ELON' : 'ELON', 'DARIO'];
  const net = m.coop && v.net ? v.net : null, netCol = net && ({ live: '#5df08a', open: '#7fdcff', joining: '#ffd23f' }[net.st] ?? '#c8c8d8');
  let below;

  // soft scrim keeps the scoreboard legible on bright skies
  c.fillStyle = lin(c, 0, 0, 0, (L.portrait ? 150 : 130) * u, 'rgba(14,8,36,.72)', 'rgba(14,8,36,0)');
  c.fillRect(0, 0, W, (L.portrait ? 150 : 130) * u);
  if (!L.portrait) {
    const r = 38 * u, top = ins.t + 8 * u, cx = W / 2, cy = top + r + 4 * u;
    const edge = Math.max(150 * u, (v.cornerW ?? 110) + 10);
    const span = Math.min(cx - edge - r, 520 * u);
    const gap = 58 * u, bh = 30 * u, bw = span - gap - r - 8 * u, by = cy - bh / 2 + 2 * u;
    for (const t of [0, 1]) {
      const d = t ? 1 : -1, px = cx + d * span;
      const bx = t ? cx + gap : cx - gap - bw;
      bar(c, v, t, bx, by, bw, bh);
      text(c, names[t], t ? bx + bw - 4 * u : bx + 4 * u, by - 13 * u, 19 * u, { align: t ? 'right' : 'left', fill: TEAM[t].light, stroke: INK, lw: 5 * u });
      portrait(c, v, t, px, cy, r);
    }
    v.kitAnchor = { x: cx - gap - bw, y: by + bh + 9 * u, w: bw };
    if (net) text(c, '● ' + net.label.toUpperCase(), cx - gap - 4 * u, by - 12 * u, 14 * u, { align: 'right', font: BODY, weight: 900, fill: netCol, stroke: INK, lw: 4 * u, max: bw - 150 * u });
    text(c, (v.roundLabel ?? vt.bench).toUpperCase(), cx + gap + 4 * u, by - 12 * u, 14 * u, { align: 'left', font: BODY, weight: 800, fill: '#fff', stroke: INK, lw: 4 * u, max: bw - 100 * u });
    if (urgent) text(c, `FINAL STRETCH · HAULS ×${T.surgeMul}`, cx + gap + 4 * u, by + bh + 17 * u, 15 * u, { align: 'left', font: BODY, weight: 900, fill: '#ffe14d', stroke: INK, lw: 4.5 * u });
    else if (me && v.runScore !== undefined && !m.coop) text(c, `SCORE ${(v.runScore + me.pts).toLocaleString('en-US')}`, cx + gap + 4 * u, by + bh + 17 * u, 15 * u, { align: 'left', font: BODY, weight: 900, fill: '#ffe14d', stroke: INK, lw: 4.5 * u });
    const pz = urgent ? 1 + Math.max(0, Math.sin(v.t * 6.28)) * 0.05 : 1;
    c.save(); c.translate(cx, cy + 2 * u); c.scale(pz, pz);
    rr(c, -50 * u, -27 * u, 100 * u, 54 * u, 14 * u); fs(c, urgent ? '#ffcf33' : '#2a2160', 4 * u);
    text(c, clock, 0, 2 * u, 27 * u, { fill: urgent ? INK : '#fff', max: 86 * u });
    c.restore();
    below = cy + r + 14 * u;
  } else {
    const top = ins.t + 8 * u, r = 24 * u, bh = 23 * u, x0 = 10 * u + r * 2 + 6 * u, bw = W - x0 - Math.max(112 * u, 116);
    for (const t of [0, 1]) {
      const y = top + r + t * (r * 2 + 6 * u) - (t ? 4 * u : 0);
      bar(c, v, t, x0, y - bh / 2 + 7 * u, bw, bh, true);
      text(c, names[t], x0 + 4 * u, y - bh / 2 - 4 * u, 13 * u, { align: 'left', fill: TEAM[t].light, stroke: INK, lw: 4 * u });
      portrait(c, v, t, 10 * u + r, y, r * 0.92);
    }
    text(c, urgent ? `×${T.surgeMul} SURGE` : `GOAL ${m.target}`, x0 + bw, top + r * 3 + 2 * u - bh / 2 - 4 * u, 12 * u, { align: 'right', font: BODY, weight: 900, fill: urgent ? '#ffe14d' : '#fff', stroke: INK, lw: 4 * u });
    if (net) text(c, '● ' + net.label.toUpperCase(), x0 + bw, top + r - bh / 2 - 4 * u, 11 * u, { align: 'right', font: BODY, weight: 900, fill: netCol, stroke: INK, lw: 3.5 * u, max: bw - 100 * u });
    const kx = W - 58 * u, ky = top + 82 * u;
    rr(c, kx - 44 * u, ky - 18 * u, 88 * u, 36 * u, 11 * u); fs(c, urgent ? '#ffcf33' : '#2a2160', 3.5 * u);
    text(c, clock, kx, ky + 1, 21 * u, { fill: urgent ? INK : '#fff', max: 76 * u });
    below = top + 108 * u;
  }

  v.hudBottom = below;
  // crew list
  if (m.coop && v.crewList !== false) {
    const rows = [...m.players].sort((a, b) => b.banked - a.banked);
    const z = (L.portrait ? 12 : 15) * u;
    if (!L.portrait) {
      const A = v.kitAnchor, w = Math.min(120 * u, (A.w + 40 * u) / Math.max(1, rows.length));
      if (!urgent) rows.forEach((p, i) => {
        const x = W / 2 + 58 * u + i * w, y = A.y - 2 * u;
        panel(c, x + 1, y, w - 4 * u, z * 1.5, 7 * u, p === me ? 'rgba(40,60,120,.95)' : 'rgba(24,16,52,.8)');
        crewMark(c, p.slot, x + 12 * u, y + z * 0.75, 5.5 * u);
        text(c, `${p === me ? 'You' : (p.name || '').split(' ').pop()} ${p.banked}`, x + 23 * u, y + z * 0.8, z * 0.92, { align: 'left', font: BODY, weight: 800, fill: CREW[p.slot % 4], max: w - 30 * u });
      });
    } else if (rows.length) {
      const w = (W - 16 * u) / rows.length;
      rows.forEach((p, i) => {
        const x = 8 * u + i * w, y = below - 4 * u;
        panel(c, x + 2, y, w - 4, z * 1.7, 7 * u, p === me ? 'rgba(40,60,120,.92)' : 'rgba(24,16,52,.78)');
        crewMark(c, p.slot, x + 12 * u, y + z * 0.85, 4.5 * u);
        text(c, `${p === me ? 'You' : p.name.split(' ').pop()} ${p.banked}`, x + 21 * u, y + z * 0.9, z, { align: 'left', font: BODY, weight: 800, max: w - 28 * u });
      });
      below += z * 1.9;
    }
  }
  v.hudBottom = below;

  if (me && !m.over) drawKit(c, v, me);

  // Dario's move callout
  if (v.callout && !m.over) {
    const o = v.callout, k = easeOut(clamp((o.max - o.life) / 0.2, 0, 1));
    const s = MOVE_TEXT[o.k].name.toUpperCase(), z = (L.portrait ? 14 : 17) * u;
    below = v.hudBottom;
    c.font = `400 ${z}px "Bungee", Impact, sans-serif`;
    const w = c.measureText(s).width + z * 3.2, h = z * 1.9;
    const x = W - w - 12 * u - ins.r + (1 - k) * (w + 20), y = below + 2 * u;
    c.globalAlpha = clamp(o.life / 0.25, 0, 1);
    rr(c, x, y, w, h, 8 * u); fs(c, '#ff7a45', 3.5 * u);
    emblem(c, 1, x + z * 1.1, y + h / 2, z * 0.55, '#fff');
    text(c, s, x + z * 2.1, y + h / 2 + 1, z, { align: 'left', fill: '#fff', stroke: '#7a2410', lw: z * 0.25 });
    c.globalAlpha = 1;
  }

  // countdown
  if (m.t < 0 && !v.noCount) {
    const n = Math.ceil(-m.t / 0.8), f = 1 - ((-m.t / 0.8) % 1 || 1);
    const F = L.floor, cx = W / 2, cy = F.y + F.h * 0.45;
    const intro = clamp((m.t + (v.countTotal ?? T.countdownSec)) / 0.3, 0, 1);
    c.save(); c.globalAlpha = intro;
    const pw = Math.min(W - 24, 620 * u), ph = 118 * u, py = cy - 150 * u * (L.portrait ? 1.1 : 0.9);
    panel(c, cx - pw / 2, py - ph / 2, pw, ph, 18 * u, 'rgba(24,16,52,.9)');
    text(c, v.roundLabel ?? (m.coop ? 'LIVE CO-OP' : `ROUND ${m.vi + 1} OF 5`), cx, py - 34 * u, 16 * u, { fill: '#8fe6ff' });
    text(c, vt.bench.toUpperCase(), cx, py - 4 * u, 32 * u, { fill: '#ffe14d', stroke: INK, lw: 7 * u, max: pw - 30 * u });
    text(c, m.coop ? `${vt.name} · Fill the bar together!` : `${vt.name} · ${vt.twist}`, cx, py + 32 * u, 17 * u, { font: BODY, weight: 700, max: pw - 30 * u });
    c.restore();
    if (n <= 3) {
      const sc = 1 + (1 - easeOut(clamp(f * 3, 0, 1))) * 0.8;
      text(c, n, cx, cy + 40 * u, 110 * u * sc, { fill: '#fff', stroke: INK, lw: 16 * u, drop: 8 * u });
    }
  }

  // banner
  if (v.banner) {
    const b = v.banner, age = b.max - b.life, k = easeBack(clamp(age / 0.28, 0, 1)), out = clamp(b.life / 0.25, 0, 1);
    const F = L.floor, y = b.y ?? F.y + F.h * (b.low ? 0.42 : 0.24);
    const z = Math.min((b.big ? 68 : 48) * u * (L.portrait ? 1 : 1.1), (W - 30) / (b.s.length * 0.78));
    c.save(); c.globalAlpha = out; c.translate(W / 2, y); c.rotate(-0.04); c.scale(k, k);
    if (b.sub || !b.big) {
      const g = c.createLinearGradient(-W / 2, 0, W / 2, 0);
      g.addColorStop(0, 'rgba(20,10,45,0)'); g.addColorStop(0.3, 'rgba(20,10,45,.6)'); g.addColorStop(0.7, 'rgba(20,10,45,.6)'); g.addColorStop(1, 'rgba(20,10,45,0)');
      c.fillStyle = g; c.fillRect(-W / 2, -z * 0.7, W, b.sub ? z * 1.32 + Math.max(16, 22 * u) * 1.5 : z * 1.4);
    }
    text(c, b.s, 0, 0, z, { fill: b.col, stroke: INK, lw: z * 0.2, drop: z * 0.1 });
    if (b.sub) text(c, b.sub, 0, z * 0.62 + Math.max(16, 22 * u) * 0.6, Math.max(16, 22 * u), { font: BODY, weight: 800, fill: '#fff', stroke: INK, lw: 5, max: W - 40 });
    c.restore();
  }

  // hint
  if (v.hint && !m.over) {
    const h = v.hint, z = (L.portrait ? 15 : 19) * u;
    c.font = `700 ${z}px ${BODY}`;
    const lines = wrap(c, h.s, Math.min(W - 60, 640 * u));
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + z * 1.8, hh = lines.length * z * 1.3 + z * 0.7;
    const yy = L.portrait ? v.hudBottom + 40 * u : Math.min(L.h - hh - 10 * u - ins.b, L.floor.y + L.floor.h - hh * 0.6);
    c.globalAlpha = clamp(Math.min(h.life, (h.max - h.life) * 1.5) / 0.25, 0, 1);
    rr(c, W / 2 - w / 2, yy, w, hh, 12 * u); fs(c, 'rgba(20,14,48,.88)', 3, '#8fe6ff');
    lines.forEach((l, i) => text(c, l, W / 2, yy + z * 0.35 + z * 0.68 + i * z * 1.3, z, { font: BODY, weight: 700 }));
    c.globalAlpha = 1;
  }
  v.caps.forEach((cp, i) => {
    const z = Math.max(16, L.h * 0.026), y = L.h * (L.portrait ? 0.62 : 0.74) + i * z * 1.6;
    c.font = `700 ${z}px ${BODY}`;
    const s = `[${cp.s}]`, w = c.measureText(s).width + z;
    rr(c, W / 2 - w / 2, y - z * 0.75, w, z * 1.5, 6); fs(c, 'rgba(0,0,0,.8)', 0);
    text(c, s, W / 2, y, z, { font: BODY, weight: 700 });
  });
}

function hypeBar(c, v, me, x, y, w, h) {
  const m = v.m, viral = m.viralT > 0, full = m.hype >= T.hypeMax && !viral;
  rr(c, x, y, w, h, h / 2); fs(c, '#1d1838', 0);
  const f = viral ? clamp(m.viralT / me.mods.viral, 0, 1) : clamp(m.hype / T.hypeMax, 0, 1);
  if (f > 0.01) {
    rr(c, x, y, Math.max(h, w * f), h, h / 2);
    c.fillStyle = full || viral ? lin(c, x, 0, x + w, 0, '#ff5fd2', '#ffe14d', '#5ff5e0') : lin(c, x, 0, x + w, 0, '#9b4bff', '#ff5fd2'); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x + h / 2, y + h * 0.2, Math.max(0, w * f - h), h * 0.22);
  }
  rr(c, x, y, w, h, h / 2); fs(c, null, Math.max(2.5, h * 0.18));
  if (full) glow(c, x + w * ((v.t * 1.2) % 1), y + h / 2, h * 2.4, '#ff8ae0', 0.8);
  text(c, viral ? 'VIRAL!' : full ? 'GO VIRAL!' : 'HYPE', x + w / 2, y + h / 2 + h * 0.05, h * 0.78, { fill: '#fff', stroke: INK, lw: h * 0.28 });
}

function drawKit(c, v, me) {
  const L = v.L, m = v.m, u = L.hu, hp = v.hudPop;
  const viral = m.viralT > 0, full = m.hype >= T.hypeMax && !viral;
  const tier = tierOf(me.load, me.mods.tierShift);
  const worth = Math.round(me.haul * m.bankMul(me));
  const tierCol = ['#e8f6ff', '#7dffcf', '#ffe14d', '#ff8ae0'][tier];
  const haul = (x, y, w, h) => {
    rr(c, x, y, w, h, h / 2); fs(c, '#1d1838', 0);
    c.save(); rr(c, x, y, w, h, h / 2); c.clip();
    const maxL = me.mods.maxLoad;
    c.fillStyle = viral ? '#ff5fd2' : tier ? tierCol : '#5fc8ff';
    c.globalAlpha = 0.85; c.fillRect(x, y, viral ? w : w * Math.min(1, me.load / maxL), h); c.globalAlpha = 1;
    c.fillStyle = 'rgba(10,5,30,.6)';
    for (let j = 1; j < T.tiers.length; j++) c.fillRect(x + w * (T.tiers[j][0] - me.mods.tierShift) / maxL - 1, y, 2.5, h);
    c.restore();
    rr(c, x, y, w, h, h / 2); fs(c, null, Math.max(2.5, h * 0.18));
    const s = viral ? 'AUTO-SHIP ×' + T.viralMul : me.load ? `HAUL ${worth}` : 'HAUL';
    text(c, s, x + w / 2, y + h / 2 + h * 0.05, h * 0.74 * (1 + hp.load * 0.1), { fill: '#fff', stroke: INK, lw: h * 0.28, max: w - 8 });
  };
  if (L.portrait) {
    const y = v.hudBottom - 2 * u, h = 17 * u, w = (L.w - 30 * u) / 2;
    haul(10 * u, y, w, h); hypeBar(c, v, me, 20 * u + w, y, w, h);
    v.hudBottom = y + h + 6 * u;
    if (v.touch) return;
  }
  let bx, qx, by, r;
  if (L.portrait) {
    r = 26 * u; by = L.h - r - 14 * u - L.ins.b; bx = L.w / 2 - 44 * u; qx = L.w / 2 + 44 * u;
  } else {
    const A = v.kitAnchor, h = 18 * u;
    if (v.touch) { const w = (A.w - 8 * u) / 2; haul(A.x, A.y, w, h); hypeBar(c, v, me, A.x + w + 8 * u, A.y, w, h); return; }
    const w = (A.w - 8 * u) / 2;
    haul(A.x, A.y, w, h); hypeBar(c, v, me, A.x + w + 8 * u, A.y, w, h);
    // ability buttons live in the free top-left corner
    r = 23 * u; by = L.ins.t + 44 * u; bx = L.ins.l + 16 * u + r; qx = bx + r * 2 + 16 * u;
  }
  bx += Math.sin(hp.nope * 30) * 5 * u * hp.nope; qx += Math.sin(hp.nopePost * 30) * 5 * u * hp.nopePost;
  ability(c, bx, by, r * (1 + hp.boost * 0.1), 'boost', me.charges > 0 || viral, me.charges >= me.mods.charges || viral ? 1 : me.recharge / T.boostRechargeSec, '#22c8ff', v.keyName?.('boost') ?? 'SPACE', u);
  for (let i = 0; i < me.mods.charges; i++) {
    const n = me.mods.charges, px = bx + (i - (n - 1) / 2) * 13 * u;
    circ(c, px, by - r - 9 * u, 4.5 * u); fs(c, i < me.charges || viral ? '#5fe0ff' : '#3a3460', 2.2 * u);
  }
  const cdMax = T.postCooldownSec * me.mods.postCd;
  if (full) {
    glow(c, qx, by, 60 * u, '#ff5fd2', 0.7 + Math.sin(v.t * 10) * 0.3);
    ability(c, qx, by, r * (1.12 + Math.sin(v.t * 10) * 0.06), 'fire', true, 1, '#ff5fd2', v.keyName?.('post') ?? 'E', u);
    for (let i = 0; i < 3; i++) { const a = v.t * 3 + i * 2.1; sparkle(c, qx + Math.cos(a) * r * 1.4, by + Math.sin(a) * r * 1.4, 6 * u); }
  } else ability(c, qx, by, r * (1 + hp.post * 0.12), 'post', me.postCd <= 0, 1 - me.postCd / cdMax, '#f4f6ff', v.keyName?.('post') ?? 'E', u);
}

function ability(c, x, y, r, ic, ready, f, col, key, u) {
  circ(c, x, y, r); fs(c, ready ? col : '#3a3460', 3.5 * u);
  if (f < 1) { c.beginPath(); c.arc(x, y, r - 2 * u, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f, 0, 1)); fs(c, null, 4 * u, '#ffe14d'); }
  c.globalAlpha = ready ? 1 : 0.45;
  icon(c, ic, x, y - 1, r * 1.05, ic === 'post' ? '#8fe6ff' : ic === 'fire' ? '#ffe14d' : '#fff');
  c.globalAlpha = 1;
  const z = 11 * u; c.font = `900 ${z}px ${BODY}`;
  const w = Math.max(z * 1.7, c.measureText(key).width + z * 0.8);
  rr(c, x - w / 2, y + r - z * 0.9, w, z * 1.45, 4 * u); fs(c, '#fff', 2.5 * u);
  text(c, key, x, y + r - z * 0.15, z, { font: BODY, weight: 900, fill: INK });
}
