// Canvas drawing for minigames and combat cues. Pure 2D canvas, importable in node. Words stay at the edges.
import { layout, plate, project, FONT } from '../core/layout.js';

const GOLD = '#f2b632', PALE = '#ffe08a', GREEN = '#8cd246', RED = '#ff6a4a', CREAM = '#fff4dc', INK = 'rgba(38,24,12,0.78)';
const LANE = [GOLD, GREEN, '#6ac0f0', '#e88ad0', '#ff9a50', '#c0a0ff'];
const cl = v => Math.max(0, Math.min(1, v));

// Distinct shapes per lane so colour is never the only cue.
function glyph(c, i, x, y, r, fill, stroke) {
  c.beginPath();
  const k = i % 4;
  if (k === 0) c.arc(x, y, r, 0, 7);
  else if (k === 1) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
  else if (k === 2) { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.1, y + r * 0.85); c.lineTo(x - r * 1.1, y + r * 0.85); c.closePath(); }
  else c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.stroke(); }
}
const txt = (c, t, x, y, size, color = CREAM, align = 'center') => { c.font = `800 ${Math.round(size)}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineWidth = Math.max(3, size / 5); c.strokeStyle = 'rgba(30,16,4,0.9)'; c.lineJoin = 'round'; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y); };
function word(c, L, s, r) { if (s.flash > 0 && s.word) { c.globalAlpha = cl(s.flash * 2); txt(c, s.word, r.cx, r.y - L.px * 0.8 - (1 - s.flash) * 8, L.px * (1.1 + s.flash * 0.25), s.flashOk ? PALE : '#ff9a80'); c.globalAlpha = 1; } }
function panel(c, L, h, w = 520) { const r = L.claim('bottom', h + L.px * 1.6, w); const b = { x: r.x, y: r.y + L.px * 1.6, w: r.w, h, cx: r.cx, cy: r.y + L.px * 1.6 + h / 2, r: r.r, b: r.b }; plate(c, b.x, b.y, b.w, b.h, Math.min(18, h / 2), INK); return b; }
function meter(c, x, y, w, h, v, col = GOLD) { plate(c, x, y, w, h, h / 2, 'rgba(0,0,0,0.55)'); if (v > 0.01) plate(c, x, y, Math.max(h, w * cl(v)), h, h / 2, col); }
function only(c, w, h, s, g) { if (s.flash > 0 && s.word) { const L = layout(w, h, g), r = L.claim('bottom', L.px * 1.8, 300); word(c, L, s, { cx: r.cx, y: r.b }); } }
function ring(c, x, y, r, col, lw = 3, a0 = 0, a1 = Math.PI * 2) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); }

const course = (c, w, h, s, g) => {
  const L = layout(w, h, g), b = panel(c, L, 30, 360);
  meter(c, b.x + 14, b.cy - 5, b.w - 28, 10, s.u, s.boost > 0 ? '#8ad0ff' : GOLD);
  for (const m of s.marks) if (!m.bad && !m.coin) { c.fillStyle = m.done ? (m.took ? '#fff' : 'rgba(255,100,80,0.9)') : 'rgba(255,255,255,0.35)'; c.fillRect(b.x + 14 + (b.w - 28) * m.u - 1, b.cy - 7, 2, 14); }
  word(c, L, s, b);
};

export const DRAW = {
  rhythm(c, w, h, s, g) {
    const L = layout(w, h, g), lh = s.lanes > 1 ? 30 : 40, b = panel(c, L, lh * s.lanes + 12, 560), x0 = b.x + 36, pxs = (b.w - 50) / 1.8;
    const pulse = 1 - ((s.t / s.gap) % 1);
    for (let l = 0; l < s.lanes; l++) {
      const y = b.y + 6 + lh * (l + 0.5), r = lh * 0.3;
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x0, y - 1, b.w - 50, 2);
      c.lineWidth = 4; glyph(c, l, x0, y, r * (1.35 + pulse * 0.2), s.flash > 0.5 && s.flashOk ? 'rgba(255,224,138,0.5)' : null, PALE);
      for (const n of s.notes) { if (n.lane !== l || n.hit === 1) continue; const x = x0 + (n.t - s.t) * pxs; if (x > b.r - 12 || x < b.x + 8) continue; c.lineWidth = 2; glyph(c, l, x, y, r, n.hit < 0 ? '#6a5a50' : LANE[l], '#3a2410'); }
      if (s.lanes > 1 && g.input.device !== 'touch') txt(c, g.input.label(s.acts[l]), b.r - 10, y, 12, CREAM, 'right');
    }
    if (s.streak > 2) txt(c, `×${s.streak}`, b.r - 24, b.y - L.px * 0.8, L.px, PALE);
    word(c, L, s, b);
  },
  balance(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 62, 460), x = b.x + 20, W = b.w - 40, y = b.y + 32;
    txt(c, s.label, b.cx, b.y + 15, L.px * 0.9);
    plate(c, x, y, W, 14, 7, 'rgba(0,0,0,0.55)');
    const z0 = cl(s.c - s.half), z1 = cl(s.c + s.half); plate(c, x + W * z0, y - 2, W * (z1 - z0), 18, 6, s.ok ? GREEN : 'rgba(140,210,70,0.55)');
    c.lineWidth = 3; glyph(c, 1, x + W * s.v, y + 7, 10, s.ok ? '#fff' : RED, '#2a1808');
    meter(c, x, y + 20, W, 4, s.prog, PALE);
    word(c, L, s, b);
  },
  aim(c, w, h, s, g) {
    for (const m of s.targets) { if (m.hit) continue; const [x, y, z] = project(g, s.posOf(m), w, h); if (z <= 0) continue; const on = s.lock === m, r = (m.r && m.r < 1 ? m.r : 0.06) * h * (on ? 0.8 : 1); ring(c, x, y, r, 'rgba(0,0,0,0.5)', 6); ring(c, x, y, r, on ? GREEN : GOLD, 3, on ? 0 : s.t * 2, on ? 7 : s.t * 2 + 5.2); }
    const x = s.cursor.x * w, y = s.cursor.y * h, col = s.lock ? GREEN : '#fff';
    for (const [k, lw] of [['rgba(0,0,0,0.6)', 6], [col, 3]]) { ring(c, x, y, 11, k, lw); c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 6, y + b * 6); c.lineTo(x + a * 20, y + b * 20); } c.stroke(); }
    if (s.ammo) { const L = layout(w, h, g), b = panel(c, L, 30, Math.min(400, 30 + s.ammo * 18)); for (let i = 0; i < s.ammo; i++) glyph(c, 0, b.x + 22 + i * ((b.w - 44) / Math.max(1, s.ammo - 1)), b.cy, 6, i < s.ammo - s.shots ? GOLD : 'rgba(255,255,255,0.2)'); word(c, L, s, b); }
    else only(c, w, h, s, g);
  },
  steer: course, ride: course, fly: course,
  tug(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 64, 480), x = b.x + 24, W = b.w - 48, y = b.y + 40, hot = s.surge > 0 || s.warn > 0;
    txt(c, s.surge > 0 ? 'Hold on!' : s.warn > 0 ? 'Here it comes…' : s.label, b.cx, b.y + 16, L.px, hot ? '#ff9a80' : CREAM);
    plate(c, x, y - 8, W, 16, 8, 'rgba(200,60,40,0.7)'); plate(c, x, y - 8, Math.max(16, W * s.v), 16, 8, GREEN);
    c.fillStyle = '#fff'; c.fillRect(x + W / 2 - 1, y - 12, 2, 24);
    c.lineWidth = 3; glyph(c, 1, x + W * s.v + (hot ? Math.sin(s.t * 60) * 2 : 0), y, 12, PALE, '#2a1808');
    word(c, L, s, b);
  },
  mash(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 60, 420);
    txt(c, s.label, b.cx, b.y + 17, L.px * (1 + s.kick * 0.2), PALE);
    meter(c, b.x + 20, b.y + 34, b.w - 40, 16, s.v, s.v > 0.75 ? GREEN : GOLD);
  },
  sequence(c, w, h, s, g) {
    const L = layout(w, h, g), n = s.steps.length, b = panel(c, L, 84, Math.max(300, Math.min(640, n * 70 + 40))), cw = Math.min(84, (b.w - 20) / n), x0 = b.cx - cw * n / 2;
    const showing = s.show !== null && s.show !== undefined, cur = showing ? s.lit : s.k;
    txt(c, showing ? 'Watch…' : s.blind ? 'Repeat it' : `${s.label ? s.label + ': ' : ''}${s.names[s.steps[s.k]] || ''}`, b.cx, b.y + 16, L.px, PALE);
    s.steps.forEach((a, i) => {
      const k = s.acts.indexOf(a), x = x0 + cw * (i + 0.5), y = b.y + 46, on = i === cur, past = i < s.k, hide = s.blind && !showing && !past, r = Math.min(13, cw * 0.28) * (on ? 1.3 : 1);
      c.lineWidth = on ? 4 : 2;
      if (hide) { ring(c, x, y, r * 0.8, on ? PALE : 'rgba(255,255,255,0.4)', on ? 4 : 2); return; }
      glyph(c, k, x, y, r, past ? 'rgba(140,210,70,0.5)' : LANE[k % 6], on ? '#fff' : '#2a1808');
      if (on || (!s.blind && cw > 44)) txt(c, g.input.device === 'touch' ? s.names[a] : g.input.label(a), x, b.y + 72, Math.min(13, L.px * 0.75), on ? '#fff' : 'rgba(255,244,220,0.7)');
    });
    if (s.fuse != null) meter(c, b.x + 16, b.b - 5, b.w - 32, 4, s.fuse, RED);
    word(c, L, s, b);
  },
  juggle(c, w, h, s, g) {
    for (const m of s.spots) { const p = g.where(m.at).pos, [x, y, z] = project(g, [p[0], p[1] + 2.3, p[2]], w, h); if (z <= 0) continue; const r = 13 + (m.v > 0.75 ? Math.sin(s.t * 20) * 2 : 0); c.fillStyle = INK; c.beginPath(); c.arc(x, y, r + 3, 0, 7); c.fill(); ring(c, x, y, r - 2, m.v > 0.75 ? RED : m.v > 0.5 ? GOLD : GREEN, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cl(m.v)); if (m.v > 0.75) { c.fillStyle = RED; c.fillRect(x - 2, y - 7, 4, 9); c.fillRect(x - 2, y + 4, 4, 4); } }
    only(c, w, h, s, g);
  },
  sneak(c, w, h, s, g) {
    for (const q of s.guards) { if (s.alert < 0.05 || q.see <= 0) continue; const t = q.a.top, [x, y, z] = project(g, [t[0], t[1] + 0.6, t[2]], w, h); if (z <= 0) continue; c.fillStyle = INK; c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); ring(c, x, y, 12, s.alert > 0.6 ? RED : GOLD, 5, -Math.PI / 2, -Math.PI / 2 + 6.283 * s.alert); }
    only(c, w, h, s, g);
  },
  collect: only, catch: only, smash: only, escape: only, chase: only,
};

// Combat cues: small health pips over hurt foes and arrows for threats outside the view.
export function drawFight(c, w, h, g) {
  const P = g.play; if (!P?.enc || g.cine) return;
  for (const f of P.enemies) {
    const t = f.top, [x, y, z] = project(g, [t[0], t[1] + 0.35, t[2]], w, h), tele = f.f?.tele;
    const inside = z > 0 && x > 0 && x < w && y > 0 && y < h;
    if (!inside) {
      if (!tele && P.enemies.length > 3) continue;
      let dx = x - w / 2, dy = y - h / 2; if (z <= 0) { dx = -dx; dy = Math.abs(dy) + h * 0.3; }
      const a = Math.atan2(dy, dx), R = Math.min(w, h) * 0.42, px = w / 2 + Math.cos(a) * R, py = h / 2 + Math.sin(a) * R, k = tele ? 16 : 10;
      c.beginPath(); c.moveTo(px + Math.cos(a) * k, py + Math.sin(a) * k); c.lineTo(px + Math.cos(a + 2.4) * k, py + Math.sin(a + 2.4) * k); c.lineTo(px + Math.cos(a - 2.4) * k, py + Math.sin(a - 2.4) * k); c.closePath();
      c.fillStyle = tele ? RED : 'rgba(255,224,138,0.7)'; c.fill(); c.strokeStyle = '#2a1808'; c.lineWidth = 2; c.stroke(); continue;
    }
    if (tele && tele.u < 1) { c.lineWidth = 3; glyph(c, 1, x, y - 16, 7 + tele.u * 5, tele.heavy ? RED : GOLD, '#2a1808'); }
    if (f.hp < f.maxHp && g.ui.boss?.actor !== f) { const bw = 54; plate(c, x - bw / 2 - 2, y - 2, bw + 4, 10, 5, INK); plate(c, x - bw / 2, y, Math.max(4, bw * cl(f.hp / f.maxHp)), 6, 3, '#e8604a'); }
  }
}
export const wantsFight = g => !!g.play?.enc && !g.cine;
