// Heads-up display, captions and banners, drawn in screen space.
import { T } from './tuning.js';
import { clamp, easeOut, easeBack, fmt, roman, damp } from './util.js';
import { INK, SERIF, SANS, text, measure, wrap, rrect, lin, rgba, glow, circle, poly, star, goldFill, meander, keraunos, laurel } from './paint.js';
import { SPEAKERS, CHAPTERS, FORMS } from './content.js';
import { icon } from './beasts.js';

const panel = (c, x, y, w, h, a = 0.62) => { rrect(c, x, y, w, h, 10); c.fillStyle = `rgba(16,10,24,${a})`; c.fill(); c.strokeStyle = 'rgba(232,184,90,0.45)'; c.lineWidth = 1.5; c.stroke(); };

function pip(c, x, y, s, full) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20);
  c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(7, -3, 10, 1, 9, 5); c.arc(0, 4, 9, 0.1, Math.PI - 0.1); c.bezierCurveTo(-10, 1, -7, -3, 0, -12); c.closePath();
  c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
  c.fillStyle = full ? lin(c, 0, -12, 0, 13, ['#fff2b0', '#ffc23a', '#e07a1a']) : 'rgba(255,255,255,0.14)'; c.fill();
  if (full) { c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(-3.5, 3, 2, 3.5, 0.3, 0, 7); c.fill(); }
  else { c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,220,160,0.4)'; c.stroke(); }
  c.restore();
}
function bar(c, x, y, w, h, k, col, back = 'rgba(10,6,16,0.75)', ghost = 0) {
  rrect(c, x - 2, y - 2, w + 4, h + 4, h / 2 + 2); c.fillStyle = back; c.fill(); c.strokeStyle = 'rgba(232,184,90,0.6)'; c.lineWidth = 1.5; c.stroke();
  if (ghost > k) { rrect(c, x, y, Math.max(h, w * ghost), h, h / 2); c.fillStyle = 'rgba(255,240,220,0.75)'; c.fill(); }
  if (k > 0.005) { rrect(c, x, y, Math.max(Math.min(h, w), w * clamp(k, 0, 1)), h, h / 2); c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + h / 2, y + 1.5, Math.max(0, w * clamp(k, 0, 1) - h), h * 0.28); }
}

export function keyCap(c, label, x, y, s, touch) {
  const tw = Math.max(s * 1.5, measure(c, label, s * 0.8) + s * 0.8), h = s * 1.5;
  rrect(c, x, y - h / 2, tw, h, touch ? h / 2 : 6); c.fillStyle = '#f6e7c1'; c.fill(); c.strokeStyle = '#8a5a20'; c.lineWidth = 2; c.stroke();
  c.fillStyle = 'rgba(138,90,32,0.35)'; c.fillRect(x + 4, y + h / 2 - 4, tw - 8, 2.5);
  text(c, label, x + tw / 2, y + s * 0.28, { size: s * 0.8, col: '#2a1608', weight: 900 });
  return tw;
}

export function drawHud(V, c) {
  const w = V.world, me = w.me, W = V.w, H = V.h; if (!me) return;
  const narrow = W < 700, short = H < 500;
  const u = clamp(Math.min(W / 1280, H / 720), narrow ? 0.78 : 0.72, 1.5) * V.opts.text * (short ? 0.95 : 1);
  const L = 18 * u + V.inset.left, Tp = 16 * u + V.inset.top, R = W - 18 * u - V.inset.right;
  const id = w.dir?.phase.id, cine = ['spark', 'cut', 'theend'].includes(id) || w.vars.closed;
  const calm = w.dir?.phase.era != null;
  let leftBottom = Tp;

  if (V.opts.hud && !cine) {
    // ---- vitals
    if (!calm) {
      const n = me.maxHp, ps = (n > 8 ? 19 : 23) * u, per = Math.min(n, narrow ? 8 : 12);
      for (let i = 0; i < n; i++) { const low = me.hp <= 2 && i < me.hp ? 1 + Math.sin(V.time * 10) * 0.12 : 1; pip(c, L + ps * 0.5 + (i % per) * ps * 1.02, Tp + ps * 0.6 + Math.floor(i / per) * ps * 1.25, ps * low, i < me.hp); }
      leftBottom = Tp + Math.ceil(n / per) * ps * 1.25 + 6 * u;
      if (w.canSmite(me)) {
        const bw = Math.max(150 * u, per * ps * 1.02 - 30 * u), seg = bw / 3, col = V.colFor(me);
        icon(c, FORMS[me.form].smite ? 'bolt' : 'clap', L + 10 * u, leftBottom + 8 * u, 20 * u, col);
        const deny = clamp(1 - (V.time - (V.denyT ?? -9)) / 0.35, 0, 1), jig = Math.sin(deny * 28) * 5 * u * deny;
        for (let i = 0; i < 3; i++) {
          const k = clamp((me.storm - i * T.smiteCost) / T.smiteCost, 0, 1), full = k >= 0.999;
          const bx = L + 26 * u + i * seg + jig;
          if (full) glow(c, bx + seg / 2, leftBottom + 8 * u, seg * 0.6, col, 0.35, 0.5);
          bar(c, bx, leftBottom + 3 * u, seg - 6 * u, 10 * u, full ? 1 : k, full ? col : rgba(col, 0.5), deny > 0 ? 'rgba(150,30,40,0.85)' : undefined);
        }
        if (!V.touch && me.storm >= T.smiteCost) keyCap(c, V.keys.smite, L + 30 * u + bw, leftBottom + 8 * u, 13 * u);
        leftBottom += 26 * u;
      }
    }
    // ---- score
    const sy = Tp + (V.barH ?? 0);
    const sc = fmt(V.shown);
    text(c, sc, R, sy + 26 * u, { size: 30 * u, font: SERIF, weight: 800, align: 'right', col: '#ffe9a8', stroke: 'rgba(20,10,16,0.85)', sw: 5 * u });
    text(c, 'GLORY', R, sy + 44 * u, { size: 13 * u, font: SERIF, align: 'right', col: '#d8c098', stroke: 'rgba(20,10,16,0.85)', sw: 3.5 * u, spacing: 2 });
    const m = w.mult(me);
    if (me.combo >= 3 && !w.coop) {
      const pop = 1 + (V.multPop || 0) * 0.5, k = clamp(me.comboT / T.comboWindowSec, 0, 1), mc = m > 1 ? '#8fd4ff' : '#ffffff';
      if (narrow) {
        text(c, `×${m}`, L, leftBottom + 26 * u, { size: 28 * u * pop, font: SERIF, weight: 900, align: 'left', col: mc, stroke: INK, sw: 5 * u });
        text(c, `${me.combo} hits`, L + 58 * u, leftBottom + 22 * u, { size: 17 * u, align: 'left', col: '#fff', stroke: INK, sw: 4 * u });
        c.fillStyle = '#8fd4ff'; c.fillRect(L + 58 * u, leftBottom + 28 * u, 80 * u * k, 3 * u);
      } else {
        text(c, `×${m}`, R, sy + 82 * u, { size: 32 * u * pop, font: SERIF, weight: 900, align: 'right', col: mc, stroke: INK, sw: 5 * u });
        text(c, `${me.combo} hits`, R - 62 * u * pop, sy + 78 * u, { size: 17 * u, align: 'right', col: '#fff', stroke: INK, sw: 4 * u });
        c.fillStyle = '#8fd4ff'; c.fillRect(R - 110 * u * k, sy + 90 * u, 110 * u * k, 3 * u);
      }
    }
    if (narrow && !calm) leftBottom = Math.max(leftBottom, Tp + 60 * u) + (w.coop ? 0 : 34 * u);

    // ---- objective / boss
    const topY = narrow ? Math.max(leftBottom, sy + 56 * u) + 8 * u : Tp;
    const cx = W / 2, maxW = narrow ? W - 40 : Math.min(560 * u, W - 560 * u);
    let objY = topY;
    if (w.coop) objY = coopHud(V, c, u, cx, topY, Math.max(220, Math.min(maxW - 30, 520 * u)), narrow, sy);
    const b = w.boss;
    if (b && (!b.dead || b.deadT < 1.5)) {
      const bw = clamp(maxW, 240, 620 * u), k = clamp(b.hp / b.maxHp, 0, 1);
      if (V.bossRef !== b) { V.bossRef = b; V.hpGhost = k; V.hpLag = k; }
      if (k < V.hpLag) { V.hpGhostT = T.hpGhostDelaySec; } V.hpLag = k;
      V.hpGhostT -= 1 / 60; if (V.hpGhostT <= 0) V.hpGhost = damp(V.hpGhost, k, 6, 1 / 60);
      const by = (w.coop ? objY + 6 * u : topY) + 26 * u;
      c.globalAlpha = b.dead ? clamp(1.5 - b.deadT, 0, 1) : 1;
      text(c, b.D.name.toUpperCase(), cx, by - 8 * u, { size: 22 * u, font: SERIF, weight: 800, col: '#ffe0c8', stroke: INK, sw: 5 * u, spacing: 3 * u });
      const shielded = b.inert || b.armor === 'all';
      bar(c, cx - bw / 2, by, bw, 14 * u, k, shielded ? lin(c, 0, by, 0, by + 14 * u, ['#b8b0c0', '#6a6078']) : lin(c, 0, by, 0, by + 14 * u, ['#ff8a6a', '#c8202e']), undefined, V.hpGhost);
      c.fillStyle = 'rgba(20,8,16,0.8)'; c.fillRect(cx - 1, by, 2, 14 * u);
      for (const s of [-1, 1]) { c.save(); c.translate(cx + s * (bw / 2 + 4), by + 7 * u); c.rotate(Math.PI / 4); c.fillStyle = '#e8b85a'; c.fillRect(-6 * u, -6 * u, 12 * u, 12 * u); c.restore(); }
      if (shielded && !b.dead) icon(c, 'shield', cx - bw / 2 - 22 * u, by + 7 * u, 20 * u, '#d8d0e0');
      c.globalAlpha = 1; objY = by + 30 * u;
    } else if (w.goal) {
      const g = w.goal, fs = 20 * u, cnt = g.of ? (g.pct ? `${g.n}%` : `${g.n}/${g.of}`) : '';
      const cw = cnt ? measure(c, cnt, fs) + 14 * u : 0;
      const lines = wrap(c, g.text, Math.max(160, maxW - cw - 30 * u), fs, SANS, 800);
      const tw = Math.max(...lines.map(l => measure(c, l, fs))) + cw + 36 * u, th = lines.length * fs * 1.2 + 16 * u + (g.of ? 10 * u : 0);
      panel(c, cx - tw / 2, topY, tw, th);
      lines.forEach((l, i) => text(c, l, cx - tw / 2 + 18 * u, topY + 8 * u + fs * (0.95 + i * 1.2), { size: fs, align: 'left', col: '#fff4dc' }));
      if (cnt) text(c, cnt, cx + tw / 2 - 16 * u, topY + 8 * u + fs * 0.95, { size: fs, align: 'right', col: '#ffd060' });
      if (g.of) { const k = clamp(g.n / g.of, 0, 1); rrect(c, cx - tw / 2 + 16 * u, topY + th - 12 * u, tw - 32 * u, 5 * u, 3); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fill(); if (k > 0) { rrect(c, cx - tw / 2 + 16 * u, topY + th - 12 * u, (tw - 32 * u) * k, 5 * u, 3); c.fillStyle = '#ffc84a'; c.fill(); } }
      objY = topY + th + 8 * u;
    }
    if (id === 'war') { const s = 1 + (V.yearPop || 0) * 0.4; text(c, `Year ${roman(w.vars.year)} of the war`, cx, objY + 20 * u, { size: 20 * u * s, font: SERIF, col: '#ffd8b0', stroke: INK, sw: 5 * u }); objY += 30 * u; }
    if (w.vars.gaze) { const g = w.vars.gaze; text(c, me.hidden ? 'Hidden' : g.on ? 'You are exposed!' : 'Cronus is looking. Hide!', cx, objY + 24 * u, { size: 24 * u, font: SERIF, col: me.hidden ? '#8af0a0' : '#ffb08a', stroke: INK, sw: 6 * u }); }
    // off-screen objective pointer
    const tgt = w.mark || (w.vars.exit && { x: w.vars.exit.x, y: 120 });
    if (tgt && V.cur) {
      const sx = W / 2 + (tgt.x - V.cur.x) * V.cur.z;
      if (sx < 0 || sx > W) { const d = sx < 0 ? -1 : 1, ax = d < 0 ? 26 * u + V.inset.left : W - 26 * u - V.inset.right, ay = clamp(V.cur.y - tgt.y * V.cur.z, 120, H - 160); c.save(); c.translate(ax + Math.sin(V.time * 8) * 4, ay); c.scale(d * u, u); poly(c, [16, 0, -10, -16, -4, 0, -10, 16]); c.fillStyle = '#ffd860'; c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); c.fill(); c.restore(); }
    }
    V.objY = objY;
  }

  // ---- bottom stack: prompt above caption
  const side = V.touch && W > H ? 400 : 0; // keep clear of thumbs in landscape
  let by = H - (V.bottomPad ?? 0) - (short ? 10 : 22) * u - V.inset.bottom;
  const ln = w.line;
  if (ln && V.opts.captions) {
    const S = SPEAKERS[ln.who] || SPEAKERS.muse, fs = (narrow ? 21 : 23) * u, maxW = Math.min(W - 48 - side, 760 * u);
    const lines = wrap(c, ln.text, maxW - 40 * u, fs, SANS, 600);
    const tw = Math.min(maxW, Math.max(measure(c, ln.name || S.name, fs * 0.8, SERIF) + 20, ...lines.map(l => measure(c, l, fs, SANS, 600))) + 44 * u);
    const th = lines.length * fs * 1.25 + fs * 1.1 + 20 * u;
    const a = clamp(Math.min(ln.t / 0.18, (ln.dur - ln.t) / 0.25 + 0.2), 0, 1);
    let y = by - th + (1 - easeOut(ln.t / 0.25)) * 10;
    if (V.capY) y = V.capY * H;
    c.globalAlpha = a;
    rrect(c, W / 2 - tw / 2, y, tw, th, 12); c.fillStyle = 'rgba(14,9,22,0.8)'; c.fill(); c.strokeStyle = rgba(S.col, 0.55); c.lineWidth = 1.5; c.stroke();
    text(c, (ln.name || S.name).toUpperCase(), W / 2, y + 10 * u + fs * 0.8, { size: fs * 0.72, font: SERIF, col: S.col, spacing: 1.5 });
    lines.forEach((l, i) => text(c, l, W / 2, y + 12 * u + fs * 1.1 + fs * (0.95 + i * 1.25), { size: fs, weight: 600, col: ln.who === 'muse' ? '#f4e6c8' : '#ffffff' }));
    c.globalAlpha = 1; by = y - 14 * u;
  }
  const pr = w.prompt || V.hint;
  if (pr && V.opts.hud && (V.opts.hints || cine || w.prompt)) {
    const fs = 21 * u, label = V.touch ? { strike: V.touchLabel?.strike || 'STRIKE', jump: 'JUMP', dash: 'DASH', smite: V.touchLabel?.smite || 'SMITE', move: '◀ ▶' }[pr.act] : V.keys[pr.act];
    const kw = Math.max(fs * 1.5, measure(c, label, fs * 0.8) + fs * 0.8);
    const lines = wrap(c, pr.text, Math.min(W - 60 - kw - side, 560 * u), fs, SANS, 800);
    const tw = kw + 12 * u + Math.max(...lines.map(l => measure(c, l, fs))) + 32 * u, th = Math.max(fs * 1.5, lines.length * fs * 1.2) + 16 * u;
    const y = cine ? (id === 'theend' ? H - th - (V.bottomPad ?? 0) * 0.6 - 30 * u : Math.min(H * 0.7, by - th)) : narrow ? Math.max((V.objY || 0) + (w.coop ? 70 : 40) * u, H * 0.24) : by - th;
    const x = W / 2 - tw / 2, bob = 1 + Math.sin(V.time * 6) * 0.015;
    c.save(); c.translate(W / 2, y + th / 2); c.scale(bob, bob); c.translate(-W / 2, -(y + th / 2));
    panel(c, x, y, tw, th, 0.78);
    keyCap(c, label, x + 14 * u, y + th / 2, fs, V.touch);
    lines.forEach((l, i) => text(c, l, x + 26 * u + kw, y + th / 2 + (i - (lines.length - 1) / 2) * fs * 1.2 + fs * 0.34, { size: fs, align: 'left', col: '#fff4dc' }));
    c.restore();
  }

  // ---- banner
  const B = V.banner;
  if (B && (V.opts.hud || V.opts.banners)) {
    const a = clamp(Math.min(B.t / 0.3, (B.dur - B.t) / 0.5), 0, 1), e = easeOut(B.t / 0.6);
    const y = H * (B.small ? 0.3 : narrow ? 0.34 : 0.36);
    let fs = (B.small ? 54 : 76) * Math.max(u, 0.8) * (narrow ? 0.8 : 1);
    const mw = measure(c, B.title, fs, SERIF, 800); if (mw > W * 0.86) fs *= (W * 0.86) / mw;
    c.save(); c.globalAlpha = a;
    const bh = fs * 1.9;
    c.fillStyle = lin(c, 0, 0, W, 0, ['rgba(10,5,14,0)', B.boss ? 'rgba(50,6,10,0.78)' : 'rgba(14,8,22,0.72)', B.boss ? 'rgba(50,6,10,0.78)' : 'rgba(14,8,22,0.72)', 'rgba(10,5,14,0)']);
    c.fillRect(0, y - bh * 0.62, W, bh);
    const lw = Math.min(W * 0.45, 420 * u) * e;
    c.fillStyle = lin(c, W / 2 - lw, 0, W / 2 + lw, 0, [rgba(B.col, 0), B.col, rgba(B.col, 0)]);
    c.fillRect(W / 2 - lw, y - bh * 0.62, lw * 2, 2); c.fillRect(W / 2 - lw, y + bh * 0.38, lw * 2, 2);
    if (B.kicker) text(c, B.kicker, W / 2, y - fs * 0.82, { size: Math.max(13, fs * 0.26), font: SERIF, col: B.col, spacing: 4 });
    text(c, B.title, W / 2, y, { size: fs, font: SERIF, weight: 800, col: B.boss ? lin(c, 0, y - fs * 0.8, 0, y, ['#fff0e0', '#ff9a7a', '#e04a3a']) : goldFill(c, y, fs), stroke: 'rgba(20,8,10,0.9)', sw: fs * 0.1, spacing: (1 - e) * 12 + 2 });
    if (B.sub) { let ss = Math.max(15, fs * 0.36); const sw = measure(c, B.sub, ss, SANS, 600); if (sw > W * 0.9) ss *= (W * 0.9) / sw; text(c, B.sub, W / 2, y + fs * 0.5, { size: ss, weight: 600, col: '#f4e6d0' }); }
    c.restore();
  }
}

function coopHud(V, c, u, cx, y, bw, narrow, sy) {
  const m = V.world.script, ref = m.ref; if (!ref) return y;
  const now = m.now();
  // hearth and wrath
  icon(c, 'flame', cx - bw / 2 - 16 * u, y + 10 * u, 22 * u, '#ffb050');
  bar(c, cx - bw / 2, y + 1 * u, bw, 19 * u, ref.hearth / 100, lin(c, 0, y, 0, y + 17 * u, ['#ffd070', '#f07a20']));
  text(c, `Hearth ${ref.hearth}`, cx, y + 16 * u, { size: 16 * u, weight: 900, col: '#fff', stroke: '#4a1a08', sw: 4 * u });
  icon(c, 'bolt', cx - bw / 2 - 16 * u, y + 34 * u, 18 * u, '#c8b0ff');
  bar(c, cx - bw / 2, y + 30 * u, bw, 8 * u, ref.wrath / ref.goal, '#b89aff');
  const left = Math.max(0, Math.ceil((ref.end - now) / 1000));
  const label = ref.done ? '' : now < ref.start ? `Ready… ${Math.ceil((ref.start - now) / 1000)}` : ref.wave > 3 ? `Titan · ${left}s` : `Wave ${roman(Math.max(1, ref.wave))} of III · Wrath ${Math.floor((ref.wrath / ref.goal) * 100)}%`;
  text(c, label, cx, y + 58 * u, { size: 17 * u, col: '#fff0dc', stroke: INK, sw: 4 * u });
  let extra = 0;
  if (V.net) {
    const [s, st] = V.net, fs = 14 * u, tw = measure(c, s, fs, SANS, 600) + 30 * u, ny = y + 68 * u;
    rrect(c, cx - tw / 2, ny, tw, 22 * u, 11 * u); c.fillStyle = 'rgba(14,10,30,0.7)'; c.fill();
    circle(c, cx - tw / 2 + 11 * u, ny + 11 * u, 4.5 * u, { live: '#5af08a', open: '#8fd4ff', joining: '#ffc850' }[st] || '#999999');
    text(c, s, cx + 6 * u, ny + 16 * u, { size: fs, weight: 600, col: '#e8e4f4' }); extra = 26 * u;
  }
  // standings
  const rows = V.world.heroes.map(h => ({ h, s: h.score })).sort((a, b) => b.s - a.s).slice(0, narrow ? 3 : 6);
  const R = V.w - 18 * u - V.inset.right; let ry = narrow ? y + 92 * u + extra : sy + 74 * u;
  if (!narrow || !V.world.boss) for (const { h, s } of rows) {
    const mine = h === V.world.me;
    text(c, `${mine ? 'You' : h.name}  ${fmt(s)}`, R, ry, { size: (narrow ? 15 : 17) * u, align: 'right', col: h.col, stroke: INK, sw: 4 * u, weight: mine ? 900 : 600 });
    if (h.down) text(c, '✕', R - measure(c, `${mine ? 'You' : h.name}  ${fmt(s)}`, 17 * u) - 12 * u, ry, { size: 15 * u, col: '#ff7a6a', stroke: INK, sw: 3 });
    ry += 22 * u;
  }
  if (V.world.me.down) {
    text(c, 'Cast down!', cx, V.h * 0.42, { size: 44 * u, font: SERIF, col: '#ffb0a0', stroke: INK, sw: 7 });
    text(c, 'An ally can raise you. Or wait for immortality to kick in.', cx, V.h * 0.42 + 36 * u, { size: (narrow ? 16 : 21) * u, col: '#fff', stroke: INK, sw: 5 });
  }
  return y + 66 * u + extra;
}
