// Canvas cues for challenges and fights. Words stay in the edge slots; the middle gets shapes only.
import { layout, dock, label, project } from '../core/layout.js';

const INK = '#3a220e', CREAM = '#fff4d6', GOLD = '#f4c24f', LEAF = '#9cc93c', RED = '#ff6a4a', PLATE = 'rgba(38,24,10,0.74)';
const LANE = ['#f4c24f', '#7fd0ff', '#ff8ac0', '#a8e05a'];
const key = (g, a) => g.input.label(a);
const fill = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (_, a) => `[${key(g, a)}]`);
const rr = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); else c.rect(x, y, w, h); };
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 6.2832); };
const clamp = v => Math.max(0, Math.min(1, v));

function panel(c, L, h, w = 460, side = 'bottom') { const r = L.slot(side, h, w); c.fillStyle = PLATE; rr(c, r.x, r.y, r.w, r.h, 14); c.fill(); c.strokeStyle = 'rgba(244,214,150,0.35)'; c.lineWidth = 2; c.stroke(); return r; }
function bar(c, x, y, w, h, v, col = LEAF) { c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, x, y, w, h, h / 2); c.fill(); if (v > 0.01) { c.fillStyle = col; rr(c, x, y, Math.max(h, w * clamp(v)), h, h / 2); c.fill(); } c.strokeStyle = 'rgba(255,240,210,0.7)'; c.lineWidth = 1.5; rr(c, x, y, w, h, h / 2); c.stroke(); }
const say = (c, L, s, x, y, o = {}) => label(c, s, x, y, { size: L.px * 0.95, plate: false, ...o });
const title = (c, L, g, s) => { if (s) dock(c, L, 'top', fill(g, s)); };
const short = (g, a, s) => (g.input.device === 'touch' ? (s.labels?.[a] || key(g, a)) : key(g, a));
const how = (g, a, verb = 'Tap') => (g.input.device === 'touch' ? `${verb} ${key(g, a)}` : `${verb} [${key(g, a)}]`);
const GRADE = { perfect: ['Perfect!', GOLD], good: ['Good', LEAF], miss: ['Miss', RED] };

function glyph(c, n, x, y, r) { // a shape per lane, so colour is never the only cue
  c.beginPath();
  if (n % 4 === 0) c.arc(x, y, r, 0, 6.2832);
  else if (n % 4 === 1) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
  else if (n % 4 === 2) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.15, y + r * 0.9); c.lineTo(x - r * 1.15, y + r * 0.9); c.closePath(); }
  else c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
}

export function ride(c, w, h, s, g) {
  const L = layout(w, h, g), r = panel(c, L, 54, 380, 'top');
  bar(c, r.x + 16, r.y + 14, r.w - 32, 10, s.p, GOLD);
  c.fillStyle = CREAM; disc(c, r.x + 16 + (r.w - 32) * s.p, r.y + 19, 8); c.fill();
  bar(c, r.x + 16, r.y + 34, r.w - 32, 7, s.stamina, s.boost ? '#ffb040' : '#7fd0ff');
}

export function rhythm(c, w, h, s, g) {
  const L = layout(w, h, g), n = s.lanes.length, head = L.px * 1.6, lh = Math.max(24, Math.min(L.tall ? 52 : 40, (Math.max(L.bottom.h, 100) - head - 16) / n)), r = panel(c, L, n * lh + 16 + head, 620);
  title(c, L, g, s.text);
  const G = s.gradeT > 0 && GRADE[s.grade];
  if (G) { c.globalAlpha = clamp(s.gradeT * 3); say(c, L, G[0] + (s.streak > 2 ? `  ×${s.streak}` : ''), r.cx, r.y + head * 0.6, { size: L.px * 1.15, color: G[1], weight: 900 }); c.globalAlpha = 1; }
  else say(c, L, `${s.hits} / ${s.notes.length}`, r.cx, r.y + head * 0.6, { size: L.px * 0.9 });
  const hx = r.x + 70, span = r.r - 20 - hx, pulse = 1 - ((s.t / s.beat) % 1);
  s.lanes.forEach((a, l) => {
    const y = r.y + head + 4 + lh * (l + 0.5), R = lh * 0.32;
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(hx, y - 2, span, 4);
    c.save(); c.beginPath(); c.rect(hx - R * 2, y - lh / 2, span + R * 2, lh); c.clip();
    for (const nt of s.notes) { if (nt.lane !== l || (nt.done && nt.grade !== 'miss')) continue; const u = (nt.t - s.t) / s.lead; if (u > 1.05 || u < -0.2) continue;
      c.globalAlpha = nt.done ? 0.3 : 1; c.fillStyle = LANE[l % 4]; glyph(c, l, hx + u * span, y, R * 0.85); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); }
    c.restore();
    const f = s.flash[l]; c.strokeStyle = f > 0.05 ? '#fff' : LANE[l % 4]; c.lineWidth = 3 + f * 3; glyph(c, l, hx, y, R * (1.15 + pulse * 0.12 + f * 0.4)); c.stroke();
    if (f > 0.05) { c.globalAlpha = f * 0.6; c.fillStyle = LANE[l % 4]; c.fill(); c.globalAlpha = 1; }
    say(c, L, short(g, a, s).slice(0, 7), r.x + 28, y, { size: Math.max(12, L.px * 0.75), color: LANE[l % 4], max: 80 });
  });
}

export function tug(c, w, h, s, g) {
  const L = layout(w, h, g), r = panel(c, L, 74, 480); title(c, L, g, s.text);
  say(c, L, s.surge > 0 ? 'Hold firm!' : how(g, 'act', g.input.assist ? 'Hold' : 'Tap'), r.cx, r.y + 20, { color: s.surge > 0 ? RED : CREAM });
  const x = r.x + 24, y = r.y + 48, W = r.w - 48, j = s.kick * 3;
  bar(c, x, y - 7, W, 14, s.v, s.v > 0.7 ? LEAF : GOLD);
  c.strokeStyle = '#c8a070'; c.lineWidth = 3; c.setLineDash?.([6, 5]); c.beginPath(); c.moveTo(x, y); c.lineTo(x + W, y); c.stroke(); c.setLineDash?.([]);
  c.fillStyle = RED; c.strokeStyle = '#fff'; c.lineWidth = 2; const kx = x + W * s.v; c.beginPath(); c.moveTo(kx, y - 16 - j); c.lineTo(kx + 10, y); c.lineTo(kx, y + 16 + j); c.lineTo(kx - 10, y); c.closePath(); c.fill(); c.stroke();
}

export function aim(c, w, h, s, g) {
  const L = layout(w, h, g); title(c, L, g, `${s.text}  ${s.n}/${s.need}${Number.isFinite(s.ammo) ? `  ·  ${s.ammo} left` : ''}`);
  for (const m of s.marks) {
    const x = m.x * w, y = m.y * h, R = m.r * h * 0.7, on = s.lock?.t === m.t, a = g.clock * 2;
    c.strokeStyle = on ? '#fff' : GOLD; c.lineWidth = on ? 5 : 3; c.shadowColor = '#000'; c.shadowBlur = 6;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x, y, R * (on ? 0.85 : 1), a + i * 1.5708, a + i * 1.5708 + 1); c.stroke(); }
    c.shadowBlur = 0;
  }
  if (g.input.device === 'touch') return;
  const x = s.cx * w, y = s.cy * h; c.strokeStyle = s.lock ? LEAF : '#fff'; c.lineWidth = 3; c.shadowColor = '#000'; c.shadowBlur = 4;
  disc(c, x, y, 11); c.stroke(); c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 6, y + b * 6); c.lineTo(x + a * 19, y + b * 19); } c.stroke(); c.shadowBlur = 0;
}

export function balance(c, w, h, s, g) {
  const L = layout(w, h, g), r = panel(c, L, 92, 460); title(c, L, g, s.text);
  say(c, L, g.input.device === 'touch' ? `${s.label}: steer left and right` : `${s.label}: steer with [${key(g, "left")}] [${key(g, "right")}]`, r.cx, r.y + 18, { max: r.w });
  const x = r.x + 24, W = r.w - 48, y = r.y + 46, bw = W * s.band * 2;
  c.fillStyle = 'rgba(255,90,60,0.35)'; rr(c, x, y - 9, W, 18, 9); c.fill();
  c.fillStyle = 'rgba(150,220,80,0.75)'; rr(c, r.cx - bw / 2, y - 9, bw, 18, 6); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  const kx = r.cx + (s.v * W) / 2; c.fillStyle = s.ok ? '#fff' : RED; c.strokeStyle = INK; c.lineWidth = 3; glyph(c, s.ok ? 0 : 2, kx, y, 11); c.fill(); c.stroke();
  bar(c, x, r.y + 70, W, 10, s.p, GOLD);
}

export function crank(c, w, h, s, g) {
  const L = layout(w, h, g), r = panel(c, L, 96, 400); title(c, L, g, s.text);
  const cx = r.x + 52, cy = r.cy; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 8; disc(c, cx, cy, 30); c.stroke();
  c.strokeStyle = GOLD; c.beginPath(); c.arc(cx, cy, 30, -1.5708, -1.5708 + 6.2832 * s.p); c.stroke();
  c.strokeStyle = CREAM; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(s.a) * 22, cy + Math.sin(s.a) * 22); c.stroke();
  c.fillStyle = RED; disc(c, cx + Math.cos(s.a) * 22, cy + Math.sin(s.a) * 22, 8); c.fill();
  const tx = r.x + 100 + (r.w - 110) / 2;
  say(c, L, `${s.label}  ${Math.round(s.p * 100)}%`, tx, cy - 14, { size: L.px * 1.1, color: GOLD, max: r.w - 110 });
  say(c, L, g.input.device === 'touch' ? `Circle the stick or tap ${key(g, 'act')}` : `Circle [${key(g, 'move')}] or tap [${key(g, 'act')}]`, tx, cy + 16, { size: L.px * 0.8, max: r.w - 110 });
}

export function mixup(c, w, h, s, g) {
  const L = layout(w, h, g), st = s.steps[Math.min(s.i, s.steps.length - 1)], r = panel(c, L, 96, 460); title(c, L, g, s.text);
  const G = GRADE[s.grade];
  say(c, L, G ? (s.grade === 'miss' ? 'Oops!' : G[0]) : `${st.label}  (${s.i + 1}/${s.steps.length})${g.input.device === 'touch' ? '' : `  [${key(g, 'act')}]`}`, r.cx, r.y + 22, { color: G ? G[1] : CREAM, size: L.px * 1.1, max: r.w });
  const x = r.x + 24, W = r.w - 48, y = r.y + 48;
  bar(c, x, y, W, 22, s.v, st.color);
  c.fillStyle = 'rgba(255,255,255,0.25)'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.fillRect(x + W * (st.at - s.band), y - 5, W * s.band * 2, 32); c.strokeRect(x + W * (st.at - s.band), y - 5, W * s.band * 2, 32);
  c.fillStyle = '#fff'; c.fillRect(x + W * st.at - 1.5, y - 8, 3, 38);
}
export { mixup as mix };

// Cues over a fight: health pips, incoming blows, the current target.
export function cues(c, w, h, _s, g) {
  const p = g.play, hero = g.player; if (!p || !hero || g.cine || g.state !== 'play') return;
  const S = Math.max(0.7, Math.min(1.4, h / 720));
  if (p.fight) {
    for (const f of p.fighters) {
      if (!f.alive || f.team !== 'foe' || f.gone || !f.f || f.f.hidden) continue;
      const [x, y, z] = project(g, [f.pos[0], f.pos[1] + f.height + 0.35 * Math.max(0.6, f.k), f.pos[2]], w, h);
      const threat = f.f.wind > 0 && f.f.tgt === hero, on = z > 0 && x > 0 && x < w && y > 0 && y < h;
      if (!on) {
        if (!threat) continue; // an arrow at the edge for blows from behind
        const dx = f.pos[0] - hero.pos[0], dz = f.pos[2] - hero.pos[2], an = Math.atan2(dx, dz) - g.cam.yaw, ex = w / 2 - Math.sin(an) * w * 0.42, ey = h / 2 - Math.cos(an) * h * 0.4;
        c.save(); c.translate(ex, ey); c.rotate(-an); c.fillStyle = RED; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -18 * S); c.lineTo(14 * S, 8 * S); c.lineTo(-14 * S, 8 * S); c.closePath(); c.fill(); c.stroke(); c.restore(); continue;
      }
      if (f.hp < f.maxHp && g.ui.boss?.actor !== f && z < 40) {
        const bw = 54 * S; c.fillStyle = 'rgba(0,0,0,0.6)'; rr(c, x - bw / 2 - 2, y - 2, bw + 4, 9 * S, 4); c.fill(); c.fillStyle = '#ff7a50'; rr(c, x - bw / 2, y, Math.max(3, (bw * f.hp) / f.maxHp), 5 * S, 3); c.fill();
      }
      if (threat) {
        const u = 1 - f.f.wind / f.f.windMax, R = (9 + 5 * u) * S, yy = y - 22 * S;
        c.fillStyle = f.f.atk?.heavy ? '#ff3a2a' : '#ffb030'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; glyph(c, f.f.atk?.heavy ? 2 : 1, x, yy, R); c.fill(); c.stroke();
        c.fillStyle = INK; c.fillRect(x - 1.8 * S, yy - R * 0.55, 3.6 * S, R * 0.7); c.fillRect(x - 1.8 * S, yy + R * 0.3, 3.6 * S, 3.4 * S);
      } else if (f === p.target && z < 30) { c.fillStyle = 'rgba(255,244,214,0.9)'; c.beginPath(); c.moveTo(x - 7 * S, y - 16 * S); c.lineTo(x + 7 * S, y - 16 * S); c.lineTo(x, y - 7 * S); c.closePath(); c.fill(); }
      if (f.f.stagger > 0) { c.strokeStyle = GOLD; c.lineWidth = 3; disc(c, x, y - 18 * S, 10 * S + Math.sin(g.clock * 12) * 3); c.stroke(); }
    }
    if (p.counterT > 0) { const [x, y, z] = project(g, hero.chest, w, h); if (z > 0) { c.strokeStyle = GOLD; c.lineWidth = 4; c.globalAlpha = clamp(p.counterT * 2); disc(c, x, y, 60 * S * (0.8 + p.counterT * 0.3)); c.stroke(); c.globalAlpha = 1; } }
  }
  if (p.watch) for (const wt of p.watch.watchers) {
    if (wt.alert < 0.05 || wt.a.gone) continue; const [x, y, z] = project(g, [wt.a.pos[0], wt.a.pos[1] + wt.a.height + 0.5, wt.a.pos[2]], w, h); if (z <= 0) continue;
    c.fillStyle = 'rgba(0,0,0,0.6)'; disc(c, x, y, 15 * S); c.fill(); c.fillStyle = p.watch.alarm > 0.6 ? RED : GOLD; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 13 * S, -1.5708, -1.5708 + 6.2832 * Math.max(0.1, p.watch.alarm)); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.fillRect(x - 2 * S, y - 8 * S, 4 * S, 10 * S); c.fillRect(x - 2 * S, y + 4 * S, 4 * S, 4 * S);
  }
}
