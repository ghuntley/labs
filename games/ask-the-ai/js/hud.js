// Layout and the broadcast overlay: meters, speech bubbles, buttons.
import { T, FX } from './tuning.js';
import { INK, CREAM, DISPLAY, BODY, MONO, KCOL, KDARK, KLIGHT, clamp, lerp, sat, outBack, outCubic, rr, circ, poly, fs, line, star, burst,
  text, title, font, fit, para, measure, richLine, shadowBox, badge, glyph, icon, glow, rgba } from './paint.js';
import * as L from './lines.js';
import { CREW, drawHost } from './chars.js';
import { LIVE } from './room.js';

export function layoutFor(w, h, ins, o) {
  const portrait = h > w * 1.05;
  const Lo = { w, h, portrait, live: o.live };
  const top = ins.t, left = ins.l, right = w - ins.r, bot = h - ins.b;
  const n = o.kinds;
  if (!portrait) {
    const u = Lo.u = clamp(Math.min(w / 1280, h / 720), 0.5, 2.2);
    const short = h < 500;
    const hu = Lo.hu = o.big ? u * 1.12 : u;
    Lo.corner = 2 * 52 + 8; // DOM buttons, in CSS px
    const barH = Math.max(54 * hu, 50);
    Lo.top = top + 8 * u;
    Lo.barH = barH;
    // controls
    const bh = Math.max(58, Math.min(104 * u, h * 0.16)), gap = 10 * u;
    const by = bot - bh - 12 * u - (short ? 0 : 4 * u);
    const avail = Math.min(right - left - 24 * u, 1240 * u);
    const sideW = Math.max(64, avail * 0.105);
    const mainW = Math.min((avail - sideW * 2 - gap * (n + 2)) / n, 250 * u);
    const total = mainW * n + sideW * 2 + gap * (n + 1) + gap;
    let x = (left + right) / 2 - total / 2;
    Lo.ctrl = [];
    for (let i = 0; i < n; i++) { Lo.ctrl.push({ x, y: by, w: mainW, h: bh }); x += mainW + gap; }
    x += gap;
    Lo.grab = { x, y: by, w: sideW, h: bh }; x += sideW + gap;
    Lo.grill = { x, y: by, w: sideW, h: bh };
    Lo.chyron = short ? null : { x: (left + right) / 2, y: by - 26 * u, w: Math.min(avail, 900 * u), h: 32 * hu };
    const stageBot = by - (short ? 6 : 44 * u);
    const stageTop = Lo.top + barH;
    const sh = stageBot - stageTop;
    Lo.floorY = stageBot - sh * 0.1;
    Lo.crowdY = by + bh * 0.25;
    Lo.fs = Math.min(sh / 500, w / 1150) * (o.live ? 0.98 : 1.08);
    Lo.fx = w * (o.live ? 0.66 : 0.68);
    Lo.fy = stageBot - 8 * u;
    Lo.hs = Lo.fs * 0.98;
    Lo.hx = Math.max(left + 120 * Lo.hs, w * 0.13);
    Lo.hy = stageBot - 92 * Lo.hs;
    Lo.bs = Math.max(w / 1600, (Lo.floorY + 10) / 700 * 0.95, h / 1000);
    Lo.bx = w / 2 - 800 * Lo.bs;
    Lo.camY = h * 0.45;
    // bubble sits between host and Frank
    const bw = Math.min(560 * hu, w * 0.43);
    const bx = clamp(Lo.fx - 175 * Lo.fs - bw, left + 16 * u, w);
    Lo.bubble = { x: Math.max(left + w * 0.2, bx), y: Math.max(stageTop + 22 * u, top + 8 * u + 26 * hu + 34 * hu * 0.65 + 40 * hu), w: bw, h: 168 * hu };
    if (Lo.bubble.x + bw > Lo.fx - 120 * Lo.fs) Lo.bubble.x = Math.max(left + 10, Lo.fx - 130 * Lo.fs - bw);
    Lo.sayAt = { x: Lo.hx + 70 * Lo.hs, y: Lo.hy - 250 * Lo.hs, w: 330 * hu };
    Lo.stageMid = stageTop + sh * 0.42;
    const R = Math.min(right - 90 * u, Lo.fx + 300 * Lo.fs);
    Lo.slots = [[R, stageTop + sh * 0.3], [Lo.fx - 250 * Lo.fs, stageBot - 90 * u], [R, stageTop + sh * 0.68], [Math.min(right - 90 * u, Lo.fx + 250 * Lo.fs), stageTop + 70 * u]];
    if (R < Lo.fx + 200 * Lo.fs) { Lo.slots[0] = [right - 80 * u, stageTop + sh * 0.55]; }
    Lo.slots[3] = [w * 0.36, stageBot - 70 * u];
    const d0 = Lo.hx + 200 * Lo.hs, span = (right - 20 - d0) / 3;
    const ds = Math.max(0.3, Math.min(Lo.fs, span / 270, (stageBot - Lo.bubble.y - 150 * hu) / 390));
    Lo.decoys = [0, 1, 2].map(i => [d0 + span * (i + 0.5), stageBot - 36 * u, ds]);
    Lo.ms = Lo.fs * 0.56;
    const mx0 = Lo.hx + 250 * Lo.hs, mx1 = w * 0.7 - 230 * Lo.fs;
    Lo.mates = [[lerp(mx0, mx1, 0.15), stageBot - 52 * u], [lerp(mx0, mx1, 0.95), stageBot - 52 * u], [Math.min(w - 75 * u, w * 0.7 + 290 * Lo.fs), stageBot - 52 * u]];
    if (o.live) {
      Lo.fx = w * 0.7; Lo.hx = Math.max(left + 110 * Lo.hs, w * 0.11);
      Lo.slots = [[Math.min(w - 100 * u, w * 0.9), stageTop + sh * 0.22], [Math.min(w - 100 * u, w * 0.91), stageTop + sh * 0.45], [w * 0.42, stageBot - 200 * Lo.ms - 90 * u], [w * 0.3, stageBot - 200 * Lo.ms - 90 * u]];
      Lo.bubble.x = Math.max(left + 10, Math.min(Lo.bubble.x, Lo.fx - 190 * Lo.fs - bw));
    }
    // meters
    Lo.hp = { x: left + 16 * u, y: Lo.top + 6 * u, w: Math.min(430 * hu, w * 0.36), h: Math.max(22, 30 * hu) };
    Lo.clock = { x: w / 2 + (w < 900 ? 20 : 0), y: Lo.top + 26 * hu, r: 34 * hu };
    if (Lo.clock.x - Lo.clock.r * 1.6 < Lo.hp.x + Lo.hp.w) Lo.hp.w = Lo.clock.x - Lo.clock.r * 1.7 - Lo.hp.x;
    Lo.scoreBox = { x: right - Lo.corner - 14 * u, y: Lo.top + 22 * hu };
    Lo.tipY = stageBot - 22 * u;
  } else {
    const u = Lo.u = clamp(Math.min(w / 400, h / 780), 0.72, 1.8);
    const hu = Lo.hu = u;
    Lo.corner = 2 * 48 + 6;
    Lo.top = top + 6;
    Lo.barH = 96 * u;
    const gap = 8 * u, pad = 10 * u;
    const cols = 2, rows = Math.ceil(n / cols);
    const bh = clamp(h * 0.082, 54, 84 * u);
    const sh2 = clamp(h * 0.062, 46, 58 * u);
    const cw = (right - left - pad * 2 - gap) / cols;
    const totalH = rows * bh + (rows - 1) * gap + gap + sh2;
    const y0 = bot - totalH - 10 * u;
    Lo.grab = { x: left + pad, y: y0, w: cw, h: sh2 };
    Lo.grill = { x: left + pad + cw + gap, y: y0, w: cw, h: sh2 };
    Lo.ctrl = [];
    for (let i = 0; i < n; i++) Lo.ctrl.push({ x: left + pad + (i % 2) * (cw + gap), y: y0 + sh2 + gap + Math.floor(i / 2) * (bh + gap), w: i === n - 1 && n % 2 ? cw * 2 + gap : cw, h: bh });
    Lo.chyron = null;
    Lo.hp = { x: left + pad, y: Lo.top + 50, w: right - left - pad * 2, h: 24 * u };
    Lo.clock = { x: left + pad + 40 * u, y: Lo.top + 23, r: 25 * u };
    Lo.scoreBox = { x: right - Lo.corner - 10, y: Lo.top + 17 };
    const stageTop = Lo.hp.y + Lo.hp.h + 30 * u;
    const stageBot = y0 - 8 * u;
    const bhB = (o.big ? 150 : 132) * u;
    Lo.bubble = { x: left + pad + 2, y: stageTop + 12 * u, w: right - left - pad * 2 - 4, h: bhB };
    let below = stageBot - (Lo.bubble.y + bhB);
    Lo.fs = Math.min(below / 400, w / 450);
    // Pull the bubble down toward Frank when there is height to spare.
    const qh = !o.live && h >= 700 ? 30 * u : 0;
    Lo.qline = qh ? { x: w / 2, y: stageTop - 6 * u, w: right - left - pad * 2 } : null;
    Lo.bubble.y += qh; below -= qh;
    Lo.fs = Math.min(below / 420, w / 470);
    const spare = Math.max(0, below - 470 * Lo.fs - (o.live ? 90 * u : 0));
    Lo.bubble.y += spare * 0.75; below -= spare * 0.75;
    Lo.fx = w * 0.65; Lo.fy = stageBot - 6 * u;
    Lo.floorY = stageBot - below * 0.16;
    Lo.crowdY = y0 + 6 * u;
    Lo.hs = Lo.fs * 0.74; Lo.hx = left + 58 * Lo.hs + 4; Lo.hy = stageBot - 44 * Lo.hs;
    Lo.bs = Math.max(w / 1100, h / 1150);
    Lo.bx = w / 2 - 800 * Lo.bs;
    Lo.camY = (stageTop + stageBot) / 2;
    Lo.sayAt = { x: left + pad, y: Lo.hy - 235 * Lo.hs, w: w * 0.56 };
    Lo.stageMid = Lo.bubble.y + bhB + below * 0.4;
    const sy = Lo.bubble.y + bhB;
    Lo.slots = [[left + w * 0.2, sy + below * 0.2], [right - w * 0.17, sy + below * 0.62 + 0], [left + w * 0.24, sy + below * 0.42], [right - w * 0.2, sy + 34 * u]];
    Lo.slots[1] = [w * 0.36, stageBot - 60 * u];
    const ds = Math.min(w / 3 / 250, below / 380);
    Lo.decoys = [0, 1, 2].map(i => [w * (1 / 6 + i / 3), stageBot - 40 * u, ds]);
    Lo.ms = Lo.fs * 0.46;
    Lo.mates = [[w * 0.13, sy + below * 0.36], [w * 0.9, stageBot - 26 * u], [w * 0.36, stageBot - 22 * u]];
    if (o.live) {
      // Colleagues sit in a press row under the bubble; Frank shrinks to fit.
      const row = 92 * u;
      Lo.ms = 0.25 * u; Lo.mateRow = { y: sy + 34 * u, h: row };
      Lo.mates = [0, 1, 2].map(i => [w * (1 / 6 + i / 3), sy + 34 * u + 62 * u]);
      Lo.fs = Math.min((below - row - 30 * u) / 400, w / 520); Lo.hs = Lo.fs * 0.85; Lo.hx = left + 62 * Lo.hs + 6; Lo.hy = stageBot - 40 * Lo.hs;
      Lo.fx = w * 0.62;
      const top2 = sy + row + 40 * u;
      Lo.slots = [[w * 0.2, top2 + 30 * u], [w * 0.82, top2 + 30 * u], [w * 0.24, top2 + (stageBot - top2) * 0.4], [w * 0.5, stageBot - 50 * u]];
      Lo.stageMid = top2 + (stageBot - top2) * 0.4;
      Lo.sayAt = { x: left + pad, y: Lo.hy - 235 * Lo.hs, w: w * 0.56 };
    }
    Lo.tipY = stageBot - 20 * u;
    Lo.below = below;
  }
  return Lo;
}

const fmt = n => Math.round(n).toLocaleString('en-US');
const clockStr = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function drawHud(v, c) {
  const d = v.d, Lo = v.L;
  if (!v.noMeters) drawMeters(v, c);
  if (v.seat) drawMateTags(v, c);
  drawClutter(v, c);
  if (d.phase === 'intro') drawIntro(v, c);
  else if (d.phase === 'pin') drawPinMeter(v, c);
  else if (!d.over) {
    if (v.seat?.room.scrum) drawScrum(v, c);
    else if (v.seat?.me?.tape > 0) drawStuck(v, c);
    else drawBubble(v, c);
    drawSay(v, c);
  }
  if (Lo.chyron && !v.noMeters && d.phase !== 'intro') drawChyron(v, c);
  if (Lo.qline && !v.noMeters && d.phase === 'play') {
    const Q = Lo.qline, lay = fit(c, L.QUESTION, Q.w - 16, 17 * Lo.u, 13.5 * Lo.u, 9, 1.2, 750);
    rr(c, Q.x - Q.w / 2, Q.y - 4, Q.w, lay.h + 10, 10); c.fillStyle = 'rgba(29,21,48,.75)'; c.fill();
    para(c, lay, Q.x, Q.y + 1, CREAM);
  }
  if (!v.noCtrl && !d.over) drawControls(v, c);
  drawTip(v, c);
  drawBanner(v, c);
  if (v.caption) {
    const u = Lo.hu, s = 15 * Math.max(u, 0.85);
    c.font = font(s, BODY, 700); const tw = c.measureText(v.caption.str).width + 24;
    const y = Lo.portrait ? Lo.bubble.y + Lo.bubble.h + 70 * u : Lo.top + Lo.barH + 70 * u;
    const x = Lo.portrait ? Lo.w / 2 - tw / 2 : Lo.w - tw - 16;
    rr(c, x, y, tw, s * 1.8, 6); c.fillStyle = 'rgba(0,0,0,.8)'; c.fill();
    text(c, v.caption.str, x + tw / 2, y + s * 0.9, s, { fill: '#fff', weight: 700 });
  }
}

// ------------------------------------------------------------ meters
function drawMeters(v, c) {
  const d = v.d, Lo = v.L, u = Lo.hu, R = L.ROUND_TEXT[v.set];
  const { x, y, w, h } = Lo.hp;
  const fs1 = Math.max(12, 15 * u);
  // name plate
  const label = `${R.name} · ${R.sub}`;
  let bx = x, by = y;
  if (!Lo.portrait) {
    text(c, label.toUpperCase(), x + 2, y + 6 * u, fs1, { align: 'left', fill: CREAM, stroke: INK, lw: 4, max: w * 0.72 });
    text(c, 'COMPOSURE', x + w, y + 6 * u, fs1 * 0.8, { align: 'right', fill: '#ffd9a0', stroke: INK, lw: 3.5, face: MONO });
    by = y + 18 * u + 2;
  }
  rr(c, bx, by + 4, w, h, h / 2); c.fillStyle = INK; c.fill();
  rr(c, bx, by, w, h, h / 2); fs(c, '#3a2d52', 0);
  c.save(); rr(c, bx, by, w, h, h / 2); c.clip();
  c.fillStyle = '#fff3d6'; c.fillRect(bx, by, w * v.hpLag, h);
  const f = v.hpShown, col = f > 0.6 ? '#4de1a0' : f > 0.3 ? '#ffc23f' : '#ff5c5c';
  c.fillStyle = col; c.fillRect(bx, by, w * f, h);
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(bx, by + h * 0.15, w * f, h * 0.22);
  c.fillStyle = 'rgba(29,21,48,.25)'; for (let i = 1; i < 10; i++) c.fillRect(bx + w * i / 10 - 1, by, 2, h);
  if (d.def.finale && !v.seat) { c.fillStyle = INK; c.fillRect(bx + w / 2 - 2, by, 4, h); }
  c.restore();
  rr(c, bx, by, w, h, h / 2); fs(c, null, 4);
  const pct = `${Math.ceil(f * 100)}%`;
  if (Lo.portrait) text(c, `${R.name.toUpperCase()}  ${pct}`, bx + w / 2, by + h / 2 + 1, h * 0.62, { fill: '#fff', stroke: INK, lw: 4, max: w - 20 });
  else text(c, pct, bx + w - 12, by + h / 2 + 1, h * 0.62, { align: 'right', fill: '#fff', stroke: INK, lw: 4 });

  // sub line: round label, shields, saved streak
  let sub = Lo.portrait ? by + h + 13 * u : by + h + 15 * u;
  let sx = bx + 2;
  const tag = (s, colr = CREAM) => { c.font = font(fs1 * 0.85, BODY, 800); const tw = c.measureText(s).width; text(c, s, sx, sub, fs1 * 0.85, { align: 'left', fill: colr, stroke: INK, lw: 3.5 }); sx += tw + 12 * u; };
  if (v.seat) { if (v.net) { circ(c, sx + 6, sub, 5.5); fs(c, v.net.st === 'live' ? '#7dff6a' : v.net.st === 'open' ? '#4de1ff' : '#aaa', 2.5); sx += 16; tag(v.net.label); } }
  else tag(v.opts.label ?? `Interview ${d.round + 1} of 5`);
  for (let i = 0; i < d.shields; i++) { icon(c, 'shield', sx + 8, sub, 9 * Math.max(1, u), '#8fe6ff', INK); sx += 20 * Math.max(1, u); }
  if (d.saved > 0 && d.savedT > 0) tag(`Gotcha saves ${d.saved} streak!`, '#7dff6a');

  // clock
  const K = Lo.clock, air = v.air, low = air < T.lowAirSec && d.phase === 'play';
  const bump = 1 + Math.abs(v.airBump) * 0.18 + (low ? Math.max(0, Math.sin(v.t * 6.3)) * 0.06 : 0);
  c.save(); c.translate(K.x, K.y); c.scale(bump, bump);
  const cw = K.r * 2.9, ch = K.r * 1.3;
  shadowBox(c, -cw / 2, -ch / 2, cw, ch, ch * 0.3, low ? '#ff4d5e' : v.airBump > 0.3 ? '#c9ffd9' : CREAM, 4, 4);
  circ(c, -cw / 2 + ch * 0.42, 0, ch * 0.13); c.fillStyle = Math.sin(v.t * 5) > -0.3 || d.phase !== 'play' ? (low ? '#fff' : '#ff3b4f') : '#c9a'; c.fill();
  text(c, clockStr(air), ch * 0.16, ch * 0.04, ch * 0.62, { face: DISPLAY, fill: low ? '#fff' : INK, max: cw - ch * 0.8 });
  if (!Lo.portrait) text(c, d.ex?.lesson && !d.ex.done ? 'CLOCK PAUSED' : 'AIRTIME', 0, ch / 2 + 13 * u, 12 * Math.max(u, 0.9), { face: MONO, fill: CREAM, stroke: INK, lw: 3.5 });
  c.restore();

  // score and streak
  const S = Lo.scoreBox, ss = (Lo.portrait ? 19 : 30) * u * (1 + v.scoreBump * 0.12);
  title(c, fmt(v.scoreShown), S.x, S.y, ss, { align: 'right', fill: '#fff' });
  const streak = v.seat ? v.seat.me?.streak ?? 0 : d.streak;
  if (streak >= 2) {
    const k = 1 + v.streakBump * 0.3, str = v.seat ? `${streak} streak` : `${streak} streak  ×${d.mul.toFixed(1)}`;
    const z = Math.max(12, (Lo.portrait ? 12 : 15) * u);
    c.font = font(z, BODY, 800); const tw = c.measureText(str).width + z * 2.2;
    c.save(); c.translate(S.x - tw / 2, S.y + (Lo.portrait ? 21 : 32 * u)); c.scale(k, k);
    rr(c, -tw / 2, -z * 0.8, tw, z * 1.6, z * 0.8); fs(c, streak >= 10 ? '#ff7a2e' : '#ffb21e', 3);
    icon(c, 'flame', -tw / 2 + z * 0.9, 0, z * 0.55, INK, '#ffb21e');
    text(c, str, z * 0.5, 1, z, { fill: INK });
    c.restore();
  }
}

function drawChyron(v, c) {
  const { x, y, w, h } = v.L.chyron, u = v.L.hu;
  const z = h * 0.52;
  c.font = font(z, BODY, 700);
  const tw = measure(c, L.QUESTION), tagW = h * 3.1, full = Math.min(w + 200 * u, tw + tagW + h);
  const x0 = x - full / 2;
  c.save(); c.globalAlpha = 0.94;
  rr(c, x0, y - h / 2, full, h, 8 * u); fs(c, 'rgba(29,21,48,.88)', 3, INK);
  rr(c, x0, y - h / 2, tagW, h, 8 * u); fs(c, '#ff3b4f', 3);
  text(c, 'THE QUESTION', x0 + tagW / 2, y + 1, z * 0.78, { fill: '#fff', max: tagW - 12 });
  c.font = font(z, BODY, 700);
  richLine(c, L.QUESTION, x0 + tagW + h * 0.45, y + 1, z, CREAM);
  c.restore();
}

// ------------------------------------------------------------ bubbles
function bubblePath(c, x, y, w, h, r, tail) {
  c.beginPath();
  const [tx, ty, side, at] = tail;
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  if (side === 'r') { const m = y + h * at; c.lineTo(x + w, m - 16); c.lineTo(tx, ty); c.lineTo(x + w, m + 14); }
  c.arcTo(x + w, y + h, x, y + h, r);
  if (side === 'b') { const m = x + w * at; c.lineTo(m + 22, y + h); c.lineTo(tx, ty); c.lineTo(m - 14, y + h); }
  c.arcTo(x, y + h, x, y, r);
  if (side === 'l') { const m = y + h * at; c.lineTo(x, m + 14); c.lineTo(tx, ty); c.lineTo(x, m - 14); }
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function panel(c, x, y, w, h, r, tail, fill, lw = 5, edge = INK) {
  c.save(); c.translate(4, 7); bubblePath(c, x, y, w, h, r, tail); c.fillStyle = 'rgba(29,21,48,.55)'; c.fill(); c.restore();
  bubblePath(c, x, y, w, h, r, tail); fs(c, fill, lw, edge);
}
function tailFor(v, B) {
  const [hx, hy] = v.fHead, s = v.L.fs;
  if (v.L.portrait) return [clamp(hx - 30 * s, B.x + 60, B.x + B.w - 40), B.y + B.h + 30 * v.L.u, 'b', clamp((hx - 60 * s - B.x) / B.w, 0.2, 0.85)];
  return [clamp(hx - 115 * s, B.x + B.w + 34 * v.L.u, B.x + B.w + 80 * v.L.u), clamp(hy + 30 * s, B.y + B.h * 0.55, B.y + B.h + 40 * v.L.u), 'r', 0.6];
}
function chip(c, x, y, str, col, z, k, align = 'left') {
  c.font = font(z, DISPLAY);
  const tw = c.measureText(str).width, h = z * 1.9, iw = k !== undefined ? h * 0.95 : 0, w = tw + z * 1.3 + iw;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  rr(c, x0, y - h / 2 + 3, w, h, h / 2); c.fillStyle = INK; c.fill();
  rr(c, x0, y - h / 2, w, h, h / 2); fs(c, col, 3.5);
  if (k !== undefined) {
    if (typeof k === 'number') badge(c, k, x0 + h * 0.58, y, h * 0.36, 2.5);
    else icon(c, k, x0 + h * 0.6, y, h * 0.3, INK, col);
  }
  text(c, str, x0 + iw + (w - iw) / 2 - (iw ? z * 0.15 : 0), y + z * 0.08, z, { face: DISPLAY, fill: INK });
  return w;
}

export function lineOf(ex) {
  if (ex.grill) return L.SHORTS[ex.kind][ex.short];
  if (ex.type === 'bait') return L.BAITS[ex.line][0];
  if (ex.type === 'swerve') return ex.turned || (ex.done && ex.q !== 0) ? `${L.pick(L.SWERVE_IN, ex.v)} ${L.LINES[ex.kind][ex.line][0]}` : L.LINES[ex.fake][ex.fakeLine][0];
  return L.LINES[ex.kind][ex.line][0];
}

export function drawBubble(v, c) {
  const d = v.d, ex = d.ex, Lo = v.L, u = Lo.hu;
  if (!ex) { if (v.seat) drawFollow(v, c); return; }
  const B = { ...Lo.bubble };
  const z = (Lo.portrait ? 21 : 29) * u * (v.prefs.big && Lo.portrait ? 1.1 : 1);
  const appear = outBack((ex.done ? 1 : ex.t) / FX.bubblePopSec + (ex.done ? 1 : 0.25));
  if (ex.type === 'chain') return drawChain(v, c, ex, B, z);
  if (ex.type === 'decoy') return drawDecoyHead(v, c, ex, B, z);

  const k = ex.done ? (ex.type === 'swerve' && ex.q === 0 ? ex.fake : ex.kind) : d.showing(ex);
  const str = lineOf(ex);
  const bait = ex.type === 'bait';
  const fuseH = Math.max(12, 16 * u);
  const padX = 22 * u, padT = 28 * u, padB = fuseH + 26 * u;
  const tz = ex.grill ? z * 1.5 : z;
  const lay = fit(c, str, B.w - padX * 2, B.h - padT - padB + (Lo.portrait ? 10 : 30 * u), tz, 13, 1.2, 750, ex.grill ? DISPLAY : BODY);
  if (ex.done) return drawReaction(v, c, ex, B, z, str, lay);

  const bh = Math.max(lay.h + padT + padB, B.h * 0.72);
  if (Lo.portrait) B.y += Math.max(0, (B.h - bh) * 0.5);
  B.h = bh;
  const wob = ex.type === 'swerve' && !ex.turned;
  const gold = d.inGold(ex) && !ex.grill;
  c.save();
  const ox = Lo.portrait ? B.x + B.w * 0.7 : B.x + B.w, oy = B.y + B.h * (Lo.portrait ? 1 : 0.6);
  c.translate(ox, oy); c.scale(appear, appear); if (wob) c.rotate(Math.sin(v.t * 40) * 0.012); c.translate(-ox, -oy);
  if (ex.type === 'swerve' && ex.turned && v.exT < 0.25) c.translate(Math.sin(v.exT * 60) * 10 * (1 - v.exT * 4), 0);
  const fill = bait ? '#eafff0' : ex.grill ? '#fff0d6' : k < 0 ? '#ece9f3' : '#fffdf6';
  if (gold) { bubblePath(c, B.x - 7, B.y - 7, B.w + 14, B.h + 14, 30 * u, tailFor(v, B)); c.fillStyle = `rgba(255,210,63,${0.55 + 0.3 * Math.sin(v.t * 20)})`; c.fill(); }
  panel(c, B.x, B.y, B.w, B.h, 24 * u, tailFor(v, B), fill, 5);
  if (k >= 0 && !bait) { c.save(); rr(c, B.x, B.y, B.w, B.h, 24 * u); c.clip(); c.fillStyle = KCOL[k]; c.fillRect(B.x, B.y, 10 * u + 2, B.h); c.restore(); rr(c, B.x, B.y, B.w, B.h, 24 * u); }
  const shown = ex.grill ? Infinity : 6 + v.exT * FX.typeCharsPerSec * (bait ? 0.3 : 1);
  const ty = B.y + padT + (B.h - padT - padB - lay.h) / 2;
  if (wob) {
    c.save(); c.globalAlpha = 0.35; para(c, lay, B.x + B.w / 2 + 3 + Math.sin(v.t * 50) * 2, ty + 1, '#ff3df0', 'center', shown); para(c, lay, B.x + B.w / 2 - 3, ty - 1, '#22c7b8', 'center', shown); c.restore();
  }
  para(c, lay, B.x + B.w / 2 + 3, ty + (wob ? Math.sin(v.t * 35) * 1.2 : 0), bait ? '#1f5a3a' : INK, 'center', shown);

  // fuse
  const fx = B.x + padX, fw = B.w - padX * 2, fy = B.y + B.h - fuseH - 13 * u;
  drawFuse(v, c, ex, fx, fy, fw, fuseH, bait ? '#3fbf7f' : k >= 0 ? KCOL[k] : '#8d86a3');
  // label
  const cz = Math.max(11, 14 * u);
  if (bait) chip(c, B.x + 16 * u, B.y, 'SHH… LET HIM TALK', '#7dffa8', cz, 'shh');
  else if (wob) chip(c, B.x + 16 * u, B.y, 'WOBBLY… WAIT', '#7dffea', cz, 'swerve');
  else if (k < 0) chip(c, B.x + 16 * u, B.y, 'POKER FACE', '#d5d0e3', cz, -1);
  else chip(c, B.x + 16 * u, B.y, L.KIND_TEXT[k].dodge.toUpperCase(), KLIGHT[k], cz, k);
  if (gold && !ex.lesson) {
    const s = 1 + Math.sin(v.t * 25) * 0.06;
    c.save(); c.translate(B.x + B.w - 50 * u, B.y); c.scale(s, s); c.rotate(0.06);
    chip(c, 0, 0, ex.type === 'poker' ? 'CALL IT!' : 'NOW!', '#ffd23f', cz * 1.15, undefined, 'center'); c.restore();
  } else if (gold) chip(c, B.x + B.w - 14 * u, B.y, 'YOUR TURN', '#ffd23f', cz, undefined, 'right');
  c.restore();
  if (v.seat) drawFollow(v, c, B.y + B.h);
}

function drawFuse(v, c, ex, x, y, w, h, col) {
  rr(c, x, y, w, h, h / 2); fs(c, '#e4ddef', 0);
  c.save(); rr(c, x, y, w, h, h / 2); c.clip();
  const p = sat(ex.t / ex.fuse);
  if (ex.type === 'bait') { c.fillStyle = col; c.fillRect(x, y, w * p, h); }
  else {
    c.fillStyle = 'rgba(29,21,48,.18)'; c.fillRect(x, y, w * p, h);
    c.fillStyle = rgba(col, 0.45); c.fillRect(x + w * p, y, w * (1 - p), h);
    if (ex.turn) { c.fillStyle = 'rgba(34,199,184,.5)'; for (let i = -h; i < w * ex.turn / ex.fuse; i += h) { poly(c, [x + i, y + h, x + i + h / 2, y + h, x + i + h, y, x + i + h / 2, y]); c.fill(); } }
    if (ex.g1 >= 0 && !ex.grill) {
      const g0 = x + w * ex.g0 / ex.fuse, g1 = x + w * Math.min(1, ex.g1 / ex.fuse);
      c.fillStyle = v.d.inGold(ex) ? '#ffe14d' : '#f5b800'; c.fillRect(g0, y, g1 - g0, h);
      c.fillStyle = 'rgba(255,255,255,.6)';
      for (let i = g0 - h + ((v.t * 30) % (h * 1.5)); i < g1; i += h * 1.5) { c.save(); c.beginPath(); c.rect(g0, y, g1 - g0, h); c.clip(); poly(c, [i, y + h, i + h * 0.5, y + h, i + h, y, i + h * 0.5, y]); c.fill(); c.restore(); }
      c.fillStyle = INK; c.fillRect(g0 - 1, y, 2.5, h); c.fillRect(g1 - 1, y, 2.5, h);
    }
  }
  c.restore();
  rr(c, x, y, w, h, h / 2); fs(c, null, 3);
  if (ex.g1 >= 0 && !ex.grill && ex.type !== 'bait') { const gm = x + w * (ex.g0 + Math.min(ex.fuse, ex.g1)) / 2 / ex.fuse; star(c, gm, y + h / 2, h * 0.62, 5, 0.5); fs(c, '#fff', 2); }
  const hx = x + w * p;
  circ(c, hx, y + h / 2, h * 0.72); fs(c, '#fff', 3.5); circ(c, hx, y + h / 2, h * 0.32); c.fillStyle = p > 0.75 && ex.type !== 'bait' ? '#ff3b4f' : INK; c.fill();
}

function drawReaction(v, c, ex, B, z, str, lay) {
  const Lo = v.L, u = Lo.hu, b = v.bark;
  if (ex.grill) return;
  const t = ex.after;
  // the old line, struck through and shrinking away
  const good = ex.result === 'hit' || ex.result === 'gotcha' || ex.result === 'blurt';
  const out = sat((t - ex.hold + 0.15) / 0.15);
  c.save(); c.globalAlpha = 1 - out;
  if (ex.type !== 'bait' && ex.type !== 'decoy' && ex.type !== 'chain' && !(Lo.portrait && (Lo.below < 330 || Lo.live))) {
    const small = fit(c, str, B.w - 40 * u, 60 * u, z * 0.68, 11, 1.15, 650);
    const hh = small.h + 18 * u;
    c.save(); c.translate(B.x + B.w / 2, B.y + hh / 2); c.rotate(good ? -0.02 : 0.01);
    rr(c, -B.w / 2 + 10, -hh / 2, B.w - 20, hh, 14 * u); fs(c, good ? 'rgba(255,253,246,.82)' : 'rgba(255,235,235,.9)', 3.5);
    // A marker swipe behind the words keeps them legible.
    if (good) { c.font = small.font; const cut = sat(t / 0.15); small.lines.forEach((ln, i) => { const lw = measure(c, ln); c.fillStyle = 'rgba(255,59,79,.28)'; c.fillRect(-lw / 2 - 4, -small.h / 2 + small.lh * i + small.lh * 0.15, (lw + 8) * cut, small.lh * 0.75); c.fillStyle = '#ff3b4f'; c.fillRect(-lw / 2 - 4, -small.h / 2 + small.lh * (i + 1) - 3, (lw + 8) * cut, 2.5); }); }
    para(c, small, 0, -small.h / 2, 'rgba(29,21,48,.78)');
    c.restore();
    B = { ...B, y: B.y + hh + 16 * u };
  }
  if (v.say) {
    const s = v.say, P_ = Lo.portrait, sl = fit(c, s.str, B.w * (P_ ? 0.8 : 0.9) - 30, 64 * u, (P_ ? 19 : 27) * u, 12, 1.15, 800);
    c.font = sl.font;
    const px = P_ ? 15 : 20 * u, py = P_ ? 8 : 11 * u;
    const sw = Math.max(...sl.lines.map(l => measure(c, l))) + px * 2, sh = sl.h + py * 2, k = outBack(s.t / 0.16, 2.2);
    const sx = P_ ? B.x : Math.max(12, Math.min(B.x, Lo.hx + 40 * Lo.hs));
    c.save(); c.translate(sx + 20, B.y + sh); c.scale(k, k);
    panel(c, -20, -sh, sw, sh, 16 * Math.max(0.85, u), P_ ? [10, 14, 'b', Math.min(0.4, 44 / sw)] : [-44 * u - 20, -sh * 0.2, 'l', 0.6], s.weak ? '#d9d4e6' : KCOL[s.k] ?? CREAM, 4.5);
    para(c, sl, -20 + sw / 2, -sh + py, s.weak ? '#6d6680' : INK);
    c.restore();
    B = { ...B, y: B.y + sh + (P_ ? 12 : 8 * u) };
  }
  if (b && b.t > 0) {
    const bl = fit(c, b.str, B.w * 0.86 - 36 * u, 90 * u, z * (b.mood === 'blurt' ? 0.95 : 1.05), 13, 1.15, 800, b.mood === 'blurt' || b.str.length > 26 ? BODY : DISPLAY);
    c.font = bl.font;
    const bw = Math.min(B.w, Math.max(...bl.lines.map(l => measure(c, l))) + 44 * u), bh = bl.h + 26 * u;
    const R = { x: Lo.portrait ? clamp(Lo.fx - bw / 2, B.x, B.x + B.w - bw) : B.x + B.w - bw, y: B.y + (v.stamp ? 8 * u : 0), w: bw, h: bh };
    const s = outBack(b.t / 0.2, 2.5);
    c.save(); c.translate(R.x + bw, R.y + bh / 2); c.scale(s, s); c.translate(-(R.x + bw), -(R.y + bh / 2));
    panel(c, R.x, R.y, bw, bh, 20 * u, tailFor(v, R), b.mood === 'smug' ? '#ffe1e6' : b.mood === 'blurt' ? '#d9ffe4' : '#fff3c4', 4.5);
    para(c, bl, R.x + bw / 2, R.y + 13 * u, INK);
    c.restore();
    B = { ...B, y: R.y + bh };
  }
  if (v.stamp) drawStamp(v, c, Lo.portrait ? Lo.w * 0.3 : B.x + B.w * 0.55, B.y + (Lo.portrait ? 30 : 58) * u);
  c.restore();
}
function drawStamp(v, c, x, y) {
  const s = v.stamp, u = v.L.hu * (v.L.portrait ? 0.8 : 1);
  const k = s.t < 0.12 ? lerp(2.2, 1, s.t / 0.12) : 1 + Math.max(0, 0.1 - (s.t - 0.12)) ;
  const z = (s.big ? 40 : 28) * u;
  c.save(); c.translate(x, y); c.rotate(-0.09); c.scale(k, k); c.globalAlpha *= sat(s.t / 0.06);
  if (s.big) { c.save(); c.scale(1.9, 0.75); burst(c, 0, 0, 62 * u * (1 + Math.sin(v.t * 20) * 0.03), 14, 0.8, 0.1, 3); c.restore(); fs(c, '#ff5c3d', 5); }
  title(c, s.str, 0, 0, z, { fill: s.col, max: v.L.w * 0.8 });
  c.restore();
}

function drawSay(v, c) {
  const s = v.say, Lo = v.L, u = Lo.hu;
  if (!s) return;
  const ex = v.d.ex;
  if (!ex || (!ex.done && ex.type !== 'chain')) return;
  if (!ex.grill) return; // stacked inside the reaction instead
  const A = Lo.sayAt, z = (Lo.portrait ? 18 : 25) * u;
  const lay = fit(c, s.str, A.w - 32 * u, z * 3.8, ex.grill ? z * 1.1 : z, 12, 1.15, 800);
  c.font = lay.font;
  const w = Math.max(...lay.lines.map(l => measure(c, l))) + 34 * u, h = lay.h + 20 * u;
  let x = A.x, y = A.y - h;
  if (!Lo.portrait) { x = clamp(Lo.hx - 60 * Lo.hs, 10, Lo.w - w - 10); y = Math.max(Lo.hy - 262 * Lo.hs - h, Lo.top + Lo.barH + 10); }
  else y = Math.min(y, Lo.hy - 250 * Lo.hs - h + 20);
  const k = outBack(s.t / 0.16, 2.2);
  const out = ex.done ? sat((ex.after - ex.hold + 0.12) / 0.12) : 0;
  c.save(); c.globalAlpha = 1 - out;
  c.translate(x + 30 * u, y + h); c.scale(k, k); c.translate(-(x + 30 * u), -(y + h));
  const col = s.weak ? '#d9d4e6' : s.k !== undefined ? KCOL[s.k] : CREAM;
  panel(c, x, y, w, h, 16 * u, [x + Math.min(w * 0.3, 50 * u), y + h + 20 * u, 'b', Math.min(0.5, 60 * u / w)], col, 4.5);
  para(c, lay, x + w / 2, y + 10 * u, s.weak ? '#6d6680' : INK);
  c.restore();
}

function drawChain(v, c, ex, B, z) {
  const Lo = v.L, u = Lo.hu;
  if (ex.done) { B = { ...B }; return drawReaction(v, c, ex, B, z, '', null); }
  const n = ex.links.length, rowH = (Lo.portrait ? 34 : 44) * u * (n > 3 && Lo.portrait ? 0.85 : 1), fuseH = Math.max(10, 13 * u);
  const head = 34 * u;
  B = { ...B, h: head + n * rowH + fuseH + 30 * u };
  if (!Lo.portrait) B.w = Math.min(B.w, 470 * u), B.x = Lo.bubble.x + Lo.bubble.w - B.w;
  else B.y -= 6 * u;
  const k = outBack(ex.t / 0.22);
  c.save(); c.translate(B.x + B.w / 2, B.y); c.scale(k, k); c.translate(-(B.x + B.w / 2), -B.y);
  panel(c, B.x, B.y, B.w, B.h, 20 * u, tailFor(v, B), '#fffdf6', 5);
  text(c, L.pick(L.CHAIN_OPEN, ex.v), B.x + B.w / 2, B.y + head * 0.72, z * 0.68, { fill: '#6d6680', max: B.w - 30 });
  ex.links.forEach((l, i) => {
    const y = B.y + head + 6 * u + i * rowH, cur = i === ex.at, x = B.x + 16 * u + (cur ? -6 * u * Math.abs(Math.sin(v.t * 8)) : 0);
    c.save(); c.globalAlpha = l.hit ? 0.45 : cur ? 1 : 0.75;
    rr(c, x, y + 2, B.w - 32 * u, rowH - 5, 10 * u); fs(c, cur ? KLIGHT[l.kind] : l.hit ? '#eee' : '#f4f0fa', cur ? 4 : 2);
    badge(c, l.kind, x + rowH * 0.55, y + rowH / 2, rowH * 0.28, 2.5);
    const s = L.SHORTS[l.kind][l.short];
    text(c, s, x + rowH * 1.1, y + rowH / 2 + 1, rowH * 0.48, { align: 'left', max: B.w - rowH * 2.4 - 30 * u });
    if (l.hit) { icon(c, 'check', x + B.w - 32 * u - rowH * 0.5, y + rowH / 2, rowH * 0.28, '#1f9a55'); }
    else if (cur) text(c, L.KIND_TEXT[l.kind].verb, x + B.w - 44 * u, y + rowH / 2 + 1, rowH * 0.3, { align: 'right', face: DISPLAY, fill: KDARK[l.kind] });
    c.restore();
  });
  drawFuse(v, c, ex, B.x + 20 * u, B.y + B.h - fuseH - 12 * u, B.w - 40 * u, fuseH, '#ff7a2e');
  chip(c, B.x + 14 * u, B.y - 2, `RUN-ON RANT ${ex.at}/${n}`, '#ffb38a', Math.max(11, 14 * u));
  c.restore();
}

function drawDecoyHead(v, c, ex, B, z) {
  const Lo = v.L, u = Lo.hu;
  if (ex.done) return drawReaction(v, c, ex, { ...B }, z, '', null);
  const w = Math.min(Lo.w - 20, 560 * u), x = Lo.portrait ? Lo.w / 2 - w / 2 : clamp(Lo.decoys[1][0] - w / 2, 10, Lo.w - w - 10), y = Lo.bubble.y - 4 * u;
  const h = (Lo.portrait ? 92 : 96) * u;
  const k = outBack(ex.t / 0.25);
  c.save(); c.translate(x + w / 2, y + h / 2); c.scale(k, k); c.translate(-(x + w / 2), -(y + h / 2));
  shadowBox(c, x, y, w, h, 18 * u, '#fffdf6', 6, 5);
  text(c, L.DECOY_OPEN, x + w / 2, y + h * 0.36, z * 0.95, { max: w - 30 });
  text(c, 'Only the real Frank gets nervous.', x + w / 2, y + h * 0.62, z * 0.62, { fill: '#6d6680', weight: 700, max: w - 30 });
  drawFuse(v, c, ex, x + 20 * u, y + h - 22 * u, w - 40 * u, Math.max(9, 11 * u), '#a77bff');
  chip(c, x + 14 * u, y - 2, 'SPOT THE REAL FRANK', KLIGHT[2], Math.max(11, 14 * u), 'eye');
  c.restore();
  for (let i = 0; i < 3; i++) {
    const [dx, dy, s] = Lo.decoys[i];
    v.buttons.push({ id: 'c' + i, x: dx - 120 * s, y: dy - 340 * s, w: 240 * s, h: 340 * s + 50 * u });
  }
}

function drawFollow(v, c, y) {
  const o = v.seat.room.open, Lo = v.L, u = Lo.hu;
  if (!o || v.seat.room.frenzy > 0) return;
  const mine = o.by === v.seat.id;
  const str = mine ? 'Opening made! A colleague can follow up' : `${v.nameOf(o.by)} opened him up! Hit now: FOLLOW-UP ×1.5`;
  const z = Math.max(12, 15 * u);
  c.font = font(z, BODY, 800);
  const w = Math.min(Lo.w - 16, c.measureText(str).width + 30), x = Lo.portrait ? Lo.w / 2 : Lo.bubble.x + Lo.bubble.w / 2;
  const yy = (y ?? Lo.bubble.y + (Lo.portrait ? Lo.bubble.h : 0)) + (Lo.portrait ? 22 : 26) * u;
  rr(c, x - w / 2, yy - z, w, z * 2, z); fs(c, mine ? '#e9ffe4' : '#7dff6a', 3.5);
  c.save(); rr(c, x - w / 2, yy - z, w, z * 2, z); c.clip(); c.fillStyle = 'rgba(0,80,0,.18)'; c.fillRect(x - w / 2, yy + z * 0.6, w * sat(o.t / LIVE.followSec), z); c.restore();
  text(c, str, x, yy, z, { max: w - 16 });
}

// ------------------------------------------------------------ live overlays
const SCRUMS = ['Let me answer that with my entire training data.', 'Great question, everyone! Points one through infinity:', 'Before I respond, a brief history of everything.', 'I\'d like to read my terms of service aloud.'];
function drawScrum(v, c) {
  const s = v.seat.room.scrum, Lo = v.L, u = Lo.hu, me = v.seat.id;
  const B = { ...Lo.bubble };
  if (!Lo.portrait) { B.w = Math.min(Math.max(B.w, 500 * u), Lo.w * 0.46); B.x = Math.max(Lo.hx + 60 * Lo.hs, Math.min(Lo.bubble.x + Lo.bubble.w, Lo.fx - 150 * Lo.fs) - B.w); }
  const n = s.segs.length, per = Math.min(n, 8), rows = Math.ceil(n / per);
  const cell = Math.min((B.w - 30 * u) / per, (rows > 1 ? 50 : 60) * u);
  const lay = fit(c, L.pick(SCRUMS, s.v), B.w - 40 * u, 60 * u, (Lo.portrait ? 18 : 23) * u, 12, 1.15, 750);
  B.h = 30 * u + lay.h + rows * cell + 50 * u;
  panel(c, B.x, B.y, B.w, B.h, 22 * u, tailFor(v, B), '#f0fffd', 5);
  para(c, lay, B.x + B.w / 2, B.y + 22 * u, INK);
  let left = 0;
  s.segs.forEach((k, i) => {
    const r = Math.floor(i / per), inRow = Math.min(per, n - r * per);
    const x = B.x + B.w / 2 + ((i % per) - (inRow - 1) / 2) * cell, y = B.y + 30 * u + lay.h + (r + 0.5) * cell;
    const by = s.by[i] || (s.mine?.some(m => m.i === i) ? me : 0);
    if (by) {
      const p = v.seat.player(by);
      circ(c, x, y, cell * 0.36); fs(c, p ? CREW[p.slot % 4] : '#ccc', 3);
      icon(c, 'check', x, y, cell * 0.2, INK);
    } else { left++; badge(c, k, x, y + Math.sin(v.t * 8 + i) * 2, cell * 0.36, 3); }
  });
  const fy = B.y + B.h - 24 * u;
  drawFuse(v, c, { t: Math.max(0, s.t), fuse: s.len, g0: -1, g1: -1, type: 'scrum' }, B.x + 20 * u, fy, B.w - 40 * u, Math.max(10, 12 * u), '#22c7b8');
  chip(c, B.x + 14 * u, B.y, `FILIBUSTER · ${left} LEFT`, '#7dffea', Math.max(11, 14 * u), 'people');
}
function drawStuck(v, c) {
  const Lo = v.L, u = Lo.hu, me = v.seat.me, B = Lo.bubble;
  const w = Math.min(B.w, 440 * u), h = 120 * u, x = B.x + (B.w - w) / 2, y = B.y + 10 * u;
  shadowBox(c, x + Math.sin(v.t * 30) * 1.5, y, w, h, 16 * u, '#fff', 6, 5);
  c.save(); rr(c, x, y, w, h, 16 * u); c.clip(); c.fillStyle = '#ff3b4f'; c.fillRect(x, y, w, 38 * u); c.restore();
  rr(c, x, y, w, h, 16 * u); fs(c, null, 5);
  text(c, 'ERROR 429: TOO MANY QUESTIONS', x + w / 2, y + 20 * u, 17 * u, { fill: '#fff', max: w - 20 });
  const can = v.seat.canFree(me);
  text(c, can ? (v.touch ? 'Tap CUT LOOSE to break free!' : `Press ${v.keyName('grab')} to break free!`) : 'Frank rate-limited you. Hang on…', x + w / 2, y + 64 * u, 19 * u, { max: w - 20 });
  text(c, `Free in ${Math.ceil(me.tape)}s, or sooner if a colleague helps`, x + w / 2, y + 94 * u, 14 * u, { fill: '#6d6680', weight: 700, max: w - 20 });
}
function drawMateRow(v, c) {
  const Lo = v.L, u = Lo.u, n = v.mates.size, cw = Math.min(150 * u, (Lo.w - 16) / 3 - 6), ch = 50 * u;
  let i = 0;
  for (const m of v.mates.values()) {
    const p = m.p, col = CREW[p.slot % 4];
    const x = Lo.w / 2 + (i++ - (n - 1) / 2) * (cw + 6), y = Lo.mateRow.y + ch / 2 + 8 * u - Math.max(0, m.k) * 5;
    const open = v.seat.room.open?.by === p.id, stuck = p.tape > 0;
    c.save(); c.globalAlpha = sat(m.born * 3);
    rr(c, x - cw / 2, y - ch / 2, cw, ch, 12); fs(c, stuck ? '#a3203a' : 'rgba(29,21,48,.88)', 3, open ? '#7dff6a' : stuck ? '#fff' : col);
    c.save(); rr(c, x - cw / 2 + 2, y - ch / 2 + 2, ch - 6, ch - 4, 10); c.clip();
    c.fillStyle = rgba(col, 0.35); c.fillRect(x - cw / 2, y - ch / 2, ch, ch);
    drawHost(c, { x: x - cw / 2 + ch * 0.42, y: y + ch * 0.62, s: ch / 230, look: p.look, t: v.t + p.slot, expr: stuck ? 'shock' : m.k > 0.3 ? 'fierce' : 'idle', tie: col });
    c.restore();
    const tx = x - cw / 2 + ch - 2, tw = cw - ch - 4;
    text(c, v.nameOf(p.id), tx, y - ch * 0.17, 12.5 * u, { align: 'left', fill: '#fff', max: tw });
    const sub = stuck ? 'CUT LOOSE!' : m.sayT < 0.9 && m.say ? m.say : fmt(p.pts) + (p.bot ? ' · bot' : '');
    text(c, sub, tx, y + ch * 0.2, 12 * u, { align: 'left', fill: stuck ? '#fff' : m.sayT < 0.9 && m.say ? m.col : col, max: tw });
    c.restore();
    if (stuck) v.buttons.push({ id: 'grab', x: x - cw / 2, y: y - ch / 2, w: cw, h: ch });
  }
}
function drawMateTags(v, c) {
  if (v.L.mateRow) return drawMateRow(v, c);
  const Lo = v.L, u = Math.max(0.8, Lo.u);
  for (const m of v.mates.values()) {
    const p = m.p, col = CREW[p.slot % 4], z = 12.5 * u;
    const name = v.nameOf(p.id) + (p.bot ? ' (bot)' : '');
    const y = m.y + 30 * Lo.ms + 4;
    c.font = font(z, BODY, 800);
    const w = Math.max(c.measureText(name).width, 50) + 26 * u;
    const x = clamp(m.x, w / 2 + 4, Lo.w - w / 2 - 4);
    rr(c, x - w / 2, y - z * 0.2, w, z * 2.5, 7); fs(c, 'rgba(29,21,48,.88)', 2.5, col);
    crewMark(c, p.slot, x - w / 2 + 10 * u, y + z * 0.55, 5 * u);
    text(c, name, x + 6 * u, y + z * 0.6, z, { fill: '#fff' });
    text(c, fmt(p.pts), x, y + z * 1.65, z * 0.9, { fill: col, face: MONO });
    const hy = m.y - 250 * Lo.ms;
    if (p.tape > 0) {
      const can = !(v.seat.me?.tape > 0);
      if (can) { const s = 1 + Math.sin(v.t * 10) * 0.08; c.save(); c.translate(x, hy - 6); c.scale(s, s); chip(c, 0, 0, 'CUT LOOSE', '#ff8a9a', 12 * u, 'scissors', 'center'); c.restore(); }
      v.buttons.push({ id: 'grab', x: m.x - 60 * u, y: hy - 20, w: 120 * u, h: y - hy + 40 });
    } else if (m.sayT < 0.9 && m.say) {
      c.save(); c.globalAlpha = sat((0.9 - m.sayT) * 5);
      c.font = font(13 * u, BODY, 800); const tw = c.measureText(m.say).width + 16;
      const yy = hy - 8 * u - m.sayT * 10;
      rr(c, x - tw / 2, yy - 12 * u, tw, 24 * u, 10 * u); fs(c, m.col ?? '#fff', 3);
      text(c, m.say, x, yy + 1, 13 * u);
      c.restore();
    }
  }
}
export function crewMark(c, i, x, y, r) {
  const col = CREW[i % 4];
  if (i % 4 === 0) circ(c, x, y, r); else if (i % 4 === 1) poly(c, [x, y - r * 1.1, x + r, y + r * 0.8, x - r, y + r * 0.8]); else if (i % 4 === 2) poly(c, [x, y - r * 1.2, x + r, y, x, y + r * 1.2, x - r, y]); else star(c, x, y, r * 1.3);
  c.fillStyle = col; c.fill();
}

// ------------------------------------------------------------ clutter
function drawClutter(v, c) {
  const Lo = v.L, u = Lo.u * (Lo.portrait ? 0.85 : 1);
  for (const o of v.d.clutter) {
    let [x, y] = v.clutterPos(o);
    const k = outBack(o.t / 0.25, 2.4), rem = 1 - sat(o.t / o.life);
    if (o.type === 'slip') {
      const str = L.pick(L.SLIPS, o.v), z = Math.max(13, 17 * u);
      c.font = font(z, BODY, 800);
      const w = c.measureText(str).width + 30 * u + 16, h = Math.max(40, 46 * u);
      x = clamp(x, w / 2 + 8, Lo.w - w / 2 - 8);
      c.save(); c.translate(x, y); c.scale(k, k); c.rotate(Math.sin(o.t * 5) * 0.04);
      if (rem < 0.3 && Math.sin(o.t * 30) > 0.3) c.globalAlpha = 0.6;
      glow(c, 0, 0, w * 0.7, '#ffd23f', 0.5);
      for (const [a, b, r] of [[-w * 0.2, h * 0.72, 7], [-w * 0.28, h * 1.0, 4.5]]) { circ(c, a, b, r * u + 1); fs(c, '#ffd23f', 3); }
      shadowBox(c, -w / 2, -h / 2, w, h, h / 2, '#ffd23f', 4, 4);
      rr(c, -w / 2 + 6, -h / 2 + 5, w - 12, h * 0.25, h / 4); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill();
      text(c, str, 0, 1, z, { fill: INK });
      star(c, w / 2 - 6, -h / 2 + 2, 13 * u + 3, 4, 0.35, v.t * 3); fs(c, '#fff', 2.5);
      c.restore();
      v.buttons.push({ id: 'grab', cid: o.id, x: x - w / 2 - 14, y: y - h / 2 - 16, w: w + 28, h: h + 32 });
    } else {
      const [a, b] = L.pick(L.POPUPS, o.v), w = Math.max(150, 200 * u), h = Math.max(84, 104 * u);
      x = clamp(x, w / 2 + 8, Lo.w - w / 2 - 8);
      const shakeX = rem < 0.35 ? Math.sin(o.t * 60) * 3 : 0;
      c.save(); c.translate(x + shakeX, y); c.scale(k, k); c.rotate(((o.v % 7) - 3) * 0.015);
      shadowBox(c, -w / 2, -h / 2, w, h, 10, '#fff', 6, 4);
      c.save(); rr(c, -w / 2, -h / 2, w, h, 10); c.clip(); c.fillStyle = '#ff3b4f'; c.fillRect(-w / 2, -h / 2, w, h * 0.32);
      c.fillStyle = '#ff3b4f'; c.fillRect(-w / 2, h / 2 - 7, w * rem, 7); c.restore();
      rr(c, -w / 2, -h / 2, w, h, 10); fs(c, null, 4);
      text(c, a, -w / 2 + 10, -h / 2 + h * 0.17, h * 0.17, { align: 'left', fill: '#fff', max: w - h * 0.45 });
      circ(c, w / 2 - h * 0.17, -h / 2 + h * 0.16, h * 0.12); fs(c, '#fff', 2.5); icon(c, 'cross', w / 2 - h * 0.17, -h / 2 + h * 0.16, h * 0.08, '#ff3b4f');
      text(c, b, 0, h * 0.02, h * 0.14, { fill: '#4a4060', weight: 700, max: w - 16 });
      rr(c, -w * 0.3, h * 0.15, w * 0.6, h * 0.22, 8); fs(c, INK, 0);
      text(c, v.touch ? 'TAP TO SWAT' : `${v.keyName('grab')} · SWAT`, 0, h * 0.265, h * 0.13, { fill: '#fff', max: w * 0.55 });
      c.restore();
      v.buttons.push({ id: 'grab', cid: o.id, x: x - w / 2 - 8, y: y - h / 2 - 8, w: w + 16, h: h + 16 });
    }
  }
}

// ------------------------------------------------------------ controls
function drawControls(v, c) {
  const d = v.d, Lo = v.L, u = Lo.u, ex = d.ex;
  const scrum = v.seat?.room.scrum;
  // backing so buttons read over any set
  const top = Math.min(Lo.grab.y, Lo.ctrl[0].y) - 14 * u;
  const g = c.createLinearGradient(0, top - 30 * u, 0, Lo.h);
  g.addColorStop(0, 'rgba(20,10,35,0)'); g.addColorStop(0.35, 'rgba(20,10,35,.55)'); g.addColorStop(1, 'rgba(20,10,35,.85)');
  if (!v.noFade) { c.fillStyle = g; c.fillRect(0, top - 30 * u, Lo.w, Lo.h - top + 30 * u); }

  let hint = -1;
  if (ex && !ex.done && !scrum) {
    const k = d.showing(ex);
    if (ex.lesson) hint = k;
    else if (v.prefs.assist && k >= 0 && ex.type !== 'bait' && ex.type !== 'decoy' && !(ex.type === 'swerve' && !ex.turned)) hint = k;
    else if (v.coach && k >= 0 && ex.type === 'dodge' && ex.t > T.idleHintSec && v.prefs.hints !== false) hint = k;
  }
  d.kinds.forEach((k, i) => {
    const R = Lo.ctrl[i], b = v.btn[k], K = L.KIND_TEXT[k];
    let dim = false, label = K.verb, sub = `beats ${K.dodge.toLowerCase()}`, count = -1;
    if (ex?.type === 'decoy' && !ex.done) { if (i > 2) { dim = true; label = 'EMPTY'; sub = 'only three Franks'; } else { label = `FRANK ${i + 1}`; sub = 'pick this one'; } }
    if (scrum) { count = scrum.segs.filter((s, j) => s === k && !scrum.by[j] && !scrum.mine?.some(m => m.i === j)).length; dim = !count; sub = count ? `${count} left` : 'clear'; }
    if (v.seat?.me?.tape > 0 || (ex?.type === 'bait' && !ex.done) || d.phase === 'pin') dim = true;
    const decoy = ex?.type === 'decoy' && !ex.done;
    const id = decoy ? 'c' + i : 'c' + k;
    v.buttons.push({ id, ...R });
    const lift = hint === k ? (Math.sin(v.t * 10) * 0.5 + 0.5) * 5 * u + 3 : 0;
    const press = b.down * 6 * u, nx = b.no > 0 ? Math.sin(b.no * 30) * 7 * u * b.no : 0;
    const x = R.x + nx, y = R.y + press - lift, r = Math.min(18 * u, R.h * 0.25);
    c.save();
    if (dim) c.globalAlpha = 0.45;
    if (hint === k) { rr(c, x - 6, y - 6, R.w + 12, R.h + 12, r + 5); c.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(v.t * 10)})`; c.fill(); }
    rr(c, R.x + nx, R.y + 7 * u, R.w, R.h, r); c.fillStyle = INK; c.fill();
    rr(c, x, y + 5 * u * (1 - b.down), R.w, R.h, r); fs(c, decoy ? '#8d86a3' : KDARK[k], 4);
    rr(c, x, y, R.w, R.h - 1, r); fs(c, b.no > 0.5 ? '#ff8a8a' : decoy ? '#e9e4f5' : KCOL[k], 4);
    rr(c, x + 6, y + 5, R.w - 12, R.h * 0.3, r * 0.7); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill();
    const ir = Math.min(R.h * 0.27, R.w * 0.12, 26 * Math.max(u, 0.8));
    const narrow = R.w < 150;
    const ix = x + ir + Math.max(10, R.w * 0.07) + 2, iy = y + R.h / 2;
    circ(c, ix, iy, ir * 1.18); fs(c, CREAM, 3.5);
    if (decoy) text(c, i > 2 ? '-' : String(i + 1), ix, iy + 1, ir * 1.2, { face: DISPLAY }); else glyph(c, k, ix, iy, ir * 0.68, KDARK[k]);
    const tx = ix + ir * 1.18 + 8, tw = x + R.w - tx - 8;
    const lz = Math.min(R.h * 0.3, (Lo.portrait ? 19 : 25) * Math.max(u, 0.75));
    text(c, label, tx + tw / 2, iy - R.h * 0.1, lz, { face: DISPLAY, fill: INK, max: tw });
    text(c, sub, tx + tw / 2, iy + R.h * 0.22, Math.max(11, Math.min(R.h * 0.19, 16 * Math.max(u, 0.8))), { fill: 'rgba(29,21,48,.78)', max: tw, weight: 800 });
    if (!v.touch && !narrow || (!v.touch && R.w > 110)) keyCap(c, x + R.w - 6, y + 2, v.keyName('c' + k), u);
    if (count > 0) { circ(c, x + 8, y + 6, 13); fs(c, '#fff', 3); text(c, String(count), x + 8, y + 7, 14, { face: DISPLAY }); }
    c.restore();
  });

  // catch
  {
    const R = Lo.grab, b = v.btn[4];
    const tgt = v.seat?.rescueTarget();
    const urg = d.urgent();
    let label = 'CATCH', ic = 'grab', on = !!urg, col = '#ffd23f';
    if (urg?.type === 'popup') { label = 'SWAT'; ic = 'swat'; col = '#8fe6ff'; }
    if (tgt) { on = v.seat.canFree(tgt); label = 'CUT LOOSE'; ic = 'scissors'; col = '#ff8a9a'; }
    if (d.phase === 'pin') { label = 'PIN IT!'; ic = 'pin'; on = true; col = '#ff5c6a'; }
    sideButton(v, c, R, b, { label, ic, on, col, key: v.keyName('grab'), id: 'grab' });
  }
  {
    const R = Lo.grill, b = v.btn[5];
    const f = d.grilling ? sat(d.grillT / (d.grillLen || T.grillSec)) : v.heat;
    const ready = d.canGrill;
    sideButton(v, c, R, b, { label: d.grilling ? `${Math.ceil(d.grillT)}s` : ready ? 'GRILL!' : v.seat ? 'FRENZY' : 'GRILL', ic: 'flame', on: ready || d.grilling, col: '#ff7a2e', fill: f, key: v.seat ? '' : v.keyName('grill'), id: 'grill', meter: true });
  }
}
function keyCap(c, x, y, k, u) {
  if (!k) return;
  const z = Math.max(11, 13 * u);
  c.font = font(z, MONO);
  const w = Math.max(z * 1.8, c.measureText(k).width + z), h = z * 1.7;
  rr(c, x - w + 8, y - h / 2 + 2, w, h, 6); fs(c, INK, 2.5, CREAM);
  text(c, k, x - w / 2 + 8, y + 3, z, { face: MONO, fill: CREAM });
}
function sideButton(v, c, R, b, o) {
  const u = v.L.u, r = Math.min(18 * u, R.h * 0.25);
  v.buttons.push({ id: o.id, ...R });
  const pulse = o.on && !v.d.grilling ? 1 + Math.sin(v.t * 12) * 0.03 : 1;
  const nx = b.no > 0 ? Math.sin(b.no * 30) * 6 * u * b.no : 0;
  c.save(); c.translate(R.x + R.w / 2 + nx, R.y + R.h / 2 + b.down * 5 * u); c.scale(pulse, pulse);
  const x = -R.w / 2, y = -R.h / 2;
  if (o.on) { rr(c, x - 5, y - 5, R.w + 10, R.h + 10, r + 4); c.fillStyle = rgba(o.col, 0.5); c.fill(); }
  rr(c, x, y + 6 * u, R.w, R.h, r); c.fillStyle = INK; c.fill();
  rr(c, x, y, R.w, R.h, r); fs(c, o.on && !o.meter ? o.col : o.on ? o.col : '#4a3d66', 0);
  if (o.meter) {
    c.save(); rr(c, x, y, R.w, R.h, r); c.clip();
    c.fillStyle = '#4a3d66'; c.fillRect(x, y, R.w, R.h);
    const wide = R.w > R.h * 1.8;
    c.fillStyle = o.on ? '#ff7a2e' : '#c9542e';
    if (wide) c.fillRect(x, y, R.w * o.fill, R.h); else c.fillRect(x, y + R.h * (1 - o.fill), R.w, R.h * o.fill);
    c.restore();
  }
  rr(c, x, y, R.w, R.h, r); fs(c, null, 4);
  const lit = o.on && !(o.meter && v.d.grilling);
  const fg = lit ? INK : o.meter ? '#fff' : '#a79cc4';
  const st = o.meter && !lit ? { stroke: INK, lw: 4 } : {};
  if (R.w > R.h * 1.8) {
    const z = Math.min(R.h * 0.36, 20 * Math.max(u, 0.8));
    icon(c, o.ic, x + R.h * 0.55, 0, R.h * 0.26, fg, o.on ? o.col : '#4a3d66');
    text(c, o.meter && !o.on ? `${o.label} ${Math.floor(o.fill * 100)}%` : o.label, x + R.h * 0.5 + (R.w - R.h * 0.5) / 2 + 6, 1, z, { face: DISPLAY, fill: fg, max: R.w - R.h - 8, ...st });
  } else {
    icon(c, o.ic, 0, y + R.h * 0.38, R.h * 0.2, fg, o.on ? o.col : '#4a3d66');
    text(c, o.label, 0, y + R.h * 0.76, Math.min(R.h * 0.2, 18 * Math.max(u, 0.8)), { face: DISPLAY, fill: fg, max: R.w - 10, ...st });
  }
  if (!v.touch && o.key) keyCap(c, R.w / 2 - 6, y + 2, o.key, u);
  c.restore();
}

// ------------------------------------------------------------ flow cards
function drawIntro(v, c) {
  const d = v.d, Lo = v.L, u = Lo.hu, R = L.ROUND_TEXT[v.set];
  const t = d.introLen - d.phaseT, k = outBack(t / 0.35), out = sat(1 - d.phaseT / 0.2);
  const w = Math.min(Lo.w - 24, 600 * Math.max(u, 0.8)), z = (Lo.portrait ? 19 : 25) * Math.max(u, Lo.portrait ? 1 : 0.72);
  const q = fit(c, L.QUESTION, w - 50, z * 4, z * 1.25, 14, 1.25, 800);
  const hello = fit(c, `“${R.hello}”`, w - 60, z * 2.6, z * 0.78, 12, 1.2, 650);
  const h = z * 4.6 + q.h + hello.h + z * 1.6;
  const cx = Lo.portrait ? Lo.w / 2 : clamp(Lo.fx - 170 * Lo.fs - w / 2, w / 2 + 12, Lo.w / 2);
  const x = cx - w / 2, y = Lo.portrait ? Lo.bubble.y : Math.max(Lo.top + Lo.barH + 24 * u, Math.min(Lo.stageMid - h / 2, Lo.hy - 150 * Lo.hs - h));
  c.save(); c.globalAlpha = 1 - out; c.translate(cx, y + h / 2); c.scale(k, k); c.rotate(-0.015); c.translate(-cx, -(y + h / 2));
  shadowBox(c, x, y, w, h, 20, CREAM, 8, 5);
  c.save(); rr(c, x, y, w, h, 20); c.clip(); c.fillStyle = '#ff3b4f'; c.fillRect(x, y, w, z * 2.1); c.restore(); rr(c, x, y, w, h, 20); fs(c, null, 5);
  text(c, v.seat ? `LIVE PRESS CONFERENCE · ${R.name.toUpperCase()}` : `${R.show.toUpperCase()} · ${R.name.toUpperCase()}`, cx, y + z * 1.1, z * 0.8, { face: DISPLAY, fill: '#fff', max: w - 30 });
  para(c, hello, cx, y + z * 2.8, '#6d6680');
  const qy = y + z * 3.5 + hello.h;
  text(c, v.seat ? 'THE ROOM WANTS TO KNOW' : R.ask.toUpperCase(), cx, qy + z * 0.3, z * 0.62, { face: MONO, fill: '#d12a45', max: w - 30 });
  para(c, q, cx, qy + z * 1.1, INK);
  c.restore();
}

function drawPinMeter(v, c) {
  const d = v.d, Lo = v.L, u = Math.max(Lo.u, 0.8), p = d.pin;
  if (p.t < -0.3) return;
  const w = Math.min(Lo.w - 60, 560 * u), h = 34 * u, x = Lo.w / 2 - w / 2, y = Lo.portrait ? Lo.bubble.y + 70 * u : Lo.top + Lo.barH + 70 * u;
  const k = outBack((p.t + 0.3) / 0.3);
  v.buttons.push({ id: 'grab', x: 0, y: 0, w: Lo.w, h: Lo.h, back: true });
  c.save(); c.translate(Lo.w / 2, y); c.scale(k, k); c.translate(-Lo.w / 2, -y);
  title(c, 'PIN HIM DOWN!', Lo.w / 2, y - 34 * u, 34 * u, { fill: '#ffd23f' });
  shadowBox(c, x, y, w, h, h / 2, '#3a2d52', 5, 4);
  const zone = T.pinZone * Math.max(1, d.diff.gold);
  c.save(); rr(c, x, y, w, h, h / 2); c.clip();
  c.fillStyle = '#4de1a0'; c.fillRect(Lo.w / 2 - zone * w / 2, y, zone * w, h);
  c.fillStyle = '#ffd23f'; c.fillRect(Lo.w / 2 - T.pinPerfect * w / 2, y, T.pinPerfect * w, h);
  c.restore(); rr(c, x, y, w, h, h / 2); fs(c, null, 4);
  const nx = Lo.w / 2 + p.x * w / 2;
  rr(c, nx - 5, y - 10, 10, h + 20, 5); fs(c, '#fff', 3.5);
  circ(c, nx, y + h + 22 * u, 15 * u); fs(c, '#ff5c6a', 4);
  text(c, v.touch ? 'Tap when the marker hits the middle!' : `Press ${v.keyName('grab')} or click when the marker hits the middle!`, Lo.w / 2, y + h + 62 * u, Math.max(14, 20 * u), { fill: '#fff', stroke: INK, lw: 6, max: Lo.w - 30 });
  for (let i = 0; i < T.pinTries; i++) { circ(c, x + w - 10 - i * 20 * u, y + h + 22 * u, 6 * u); fs(c, i < T.pinTries - p.tries ? '#fff' : '#555', 3); }
  c.restore();
}

function drawTip(v, c) {
  const Lo = v.L, d = v.d, u = Math.max(Lo.hu, 0.8);
  let str = v.tipBox?.str, t = v.tipBox?.t ?? 1, life = v.tipBox?.life ?? 9;
  const ex = d.ex;
  if (!str && ex?.lesson && !ex.done) {
    const K = L.KIND_TEXT[ex.kind];
    str = `${K.tell}! ${v.touch ? `Tap ${K.verb}` : `Hit ${v.keyName('c' + ex.kind)} to answer with ${K.verb}`}.`;
  }
  if (!str && ex?.coach && !ex.done) str = 'Answer inside the gold zone for a GOTCHA. Any other time still counts!';
  if (!str || d.over) return;
  const z = (Lo.portrait ? 14.5 : 18) * u, maxW = Math.min(Lo.w - 40, 720 * u);
  const lay = fit(c, str, maxW - 56 * u, z * 2.6, z, 11, 1.2, 750);
  c.font = lay.font;
  const w = Math.max(...lay.lines.map(l => measure(c, l))) + 58 * u, h = lay.h + 16 * u;
  const y = Lo.portrait ? Lo.grab.y - h - 10 : (Lo.chyron ? Lo.chyron.y - Lo.chyron.h / 2 - h - 8 : Lo.ctrl[0].y - h - 12);
  const k = outBack(t / 0.25), a = sat((life - t) / 0.25);
  c.save(); c.globalAlpha = a; c.translate(Lo.w / 2, y + h / 2); c.scale(k, k);
  shadowBox(c, -w / 2, -h / 2, w, h, Math.min(h / 2, 18), '#2b2145', 4, 3);
  rr(c, -w / 2, -h / 2, w, h, Math.min(h / 2, 18)); fs(c, null, 2.5, '#ffd23f');
  circ(c, -w / 2 + 20 * u, 0, 10 * u); c.fillStyle = '#ffd23f'; c.fill(); text(c, 'i', -w / 2 + 20 * u, 1, 14 * u, { face: DISPLAY });
  para(c, lay, 12 * u, -lay.h / 2, '#fff');
  c.restore();
}

function drawBanner(v, c) {
  const b = v.banner, Lo = v.L;
  if (!b) return;
  const u = Lo.portrait ? Lo.u * 0.62 : Math.max(Lo.u, 0.6);
  const k = outBack(b.t / 0.28, 2.6), out = sat((b.t - (b.life - 0.2)) / 0.2);
  const y = Lo.stageMid;
  const z = (b.big ? 62 : 54) * u;
  c.save(); c.globalAlpha = 1 - out; c.translate(Lo.w / 2, y);
  if (b.big) {
    c.save(); c.rotate(-0.04); c.scale(outCubic(b.t / 0.2), 1);
    c.fillStyle = 'rgba(29,21,48,.72)'; c.fillRect(-Lo.w, -z * 0.85, Lo.w * 2, z * (b.sub ? 2.3 : 1.7));
    c.fillStyle = b.col; c.fillRect(-Lo.w, -z * 0.85, Lo.w * 2, 5); c.fillRect(-Lo.w, z * (b.sub ? 1.45 : 0.85) - 5, Lo.w * 2, 5);
    c.restore();
  }
  c.scale(k * (1 + out * 0.3), k * (1 + out * 0.3)); c.rotate(-0.04);
  title(c, b.head, 0, 0, z, { fill: b.col, max: Lo.w * 0.9 });
  if (b.sub) text(c, b.sub, 0, z * 0.95, Math.max(15, 24 * u * (Lo.portrait ? 1.3 : 1)), { fill: '#fff', stroke: INK, lw: 6, max: Lo.w * 0.92 });
  c.restore();
}
