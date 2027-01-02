// Edge-docked overlays for the quest mechanics. Pure 2D canvas; words never enter the middle.
import { layout, plate, project, FONT } from '../../../core/layout.js';

export const C = { gold: '#f2b632', pale: '#ffe08a', green: '#8cd246', red: '#ff6a4a', cream: '#fff4dc', ink: 'rgba(38,24,12,0.78)', blue: '#6ac0f0', violet: '#c0a0ff' };
const cl = v => Math.max(0, Math.min(1, v));
export function txt(c, t, x, y, size, color = C.cream, align = 'center') { c.font = `800 ${Math.round(size)}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.lineWidth = Math.max(3, size / 5); c.strokeStyle = 'rgba(30,16,4,0.9)'; c.lineJoin = 'round'; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y); }
export function word(c, L, s, r) { if (s.flash > 0 && s.word) { c.globalAlpha = cl(s.flash * 2); txt(c, s.word, r.cx, r.y - L.px * 0.8 - (1 - s.flash) * 8, L.px * (1.1 + s.flash * 0.25), s.ok ? C.pale : '#ff9a80'); c.globalAlpha = 1; } }
export function panel(c, L, h, w = 480) { const r = L.claim('bottom', h + L.px * 1.6, w), y = r.y + L.px * 1.6; plate(c, r.x, y, r.w, h, Math.min(18, h / 2), C.ink); return { x: r.x, y, w: r.w, h, cx: r.cx, cy: y + h / 2, r: r.r, b: r.b }; }
export function meter(c, x, y, w, h, v, col = C.gold) { plate(c, x, y, w, h, h / 2, 'rgba(0,0,0,0.55)'); if (v > 0.01) plate(c, x, y, Math.max(h, w * cl(v)), h, h / 2, col); }
export function ring(c, x, y, r, col, lw = 3, a0 = 0, a1 = Math.PI * 2) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, Math.max(0.1, r), a0, a1); c.stroke(); }
export function dot(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, 7); c.fill(); }
export function diamond(c, x, y, r, fill) { c.beginPath(); c.moveTo(x, y - r * 1.3); c.lineTo(x + r, y); c.lineTo(x, y + r * 1.3); c.lineTo(x - r, y); c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2a1808'; c.stroke(); }
const pips = (c, b, n, k) => { if (n < 2) return; for (let i = 0; i < n; i++) dot(c, b.r - 18 - i * 16, b.y + 15, 5, n - 1 - i < k ? C.gold : 'rgba(255,255,255,0.25)'); };
const head = (c, L, b, s, d) => txt(c, s.label || d, b.x + 18, b.y + 15, L.px * 0.85, C.cream, 'left');
const glow = (c, x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };

export const DRAW = {
  word(c, w, h, s, g) {
    const L = layout(w, h, g);
    if (s.bar !== undefined) { const b = panel(c, L, s.label ? 48 : 28, 400); if (s.label) { txt(c, s.label, b.cx, b.y + 14, L.px * 0.85); meter(c, b.x + 16, b.y + 28, b.w - 32, 10, s.bar, s.col); } else meter(c, b.x + 14, b.cy - 5, b.w - 28, 10, s.bar, s.col); word(c, L, s, b); }
    else if (s.flash > 0 && s.word) { const r = L.claim('bottom', L.px * 1.8, 300); word(c, L, s, { cx: r.cx, y: r.b }); }
  },
  timing(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 58), x = b.x + 20, W = b.w - 40, y = b.y + 32; head(c, L, b, s, 'Timing'); pips(c, b, s.n, s.hits);
    plate(c, x, y, W, 14, 7, 'rgba(0,0,0,0.55)'); plate(c, x + W * cl(s.c - s.half), y - 2, W * s.half * 2, 18, 6, C.green); plate(c, x + W * (s.c - s.half * 0.35), y - 2, W * s.half * 0.7, 18, 4, '#d8ff9a');
    diamond(c, x + W * s.v, y + 7, 9, Math.abs(s.v - s.c) < s.half ? '#fff' : C.gold); word(c, L, s, b);
  },
  charge(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 58), x = b.x + 20, W = b.w - 40, y = b.y + 32; head(c, L, b, s, 'Power'); pips(c, b, s.n, s.hits);
    const inZ = s.v >= s.lo && s.v <= s.hi; meter(c, x, y, W, 14, s.v, s.v > s.hi ? C.red : inZ ? '#fff' : C.gold);
    c.strokeStyle = C.green; c.lineWidth = 4; c.strokeRect(x + W * s.lo, y - 4, W * (s.hi - s.lo), 22); word(c, L, s, b);
  },
  trace(c, w, h, s, g) {
    const X = v => (v * 0.5 + 0.5) * w, Y = v => (0.5 - v * 0.5) * h, r = s.r * h;
    glow(c, X(s.tx), Y(s.ty), r * 1.3, s.col || 'rgba(255,220,140,0.55)');
    ring(c, X(s.tx), Y(s.ty), r, 'rgba(0,0,0,0.35)', 6); ring(c, X(s.tx), Y(s.ty), r, s.inside ? C.green : C.pale, 3);
    ring(c, X(s.tx), Y(s.ty), r + 8, C.gold, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cl(s.v));
    s.trail.forEach(([x, y], i) => { c.globalAlpha = i / s.trail.length * 0.5; dot(c, X(x), Y(y), 3 + i * 0.4, '#fff'); }); c.globalAlpha = 1;
    dot(c, X(s.x), Y(s.y), 9, s.inside ? C.green : '#fff'); ring(c, X(s.x), Y(s.y), 9, '#2a1808', 3);
    const L = layout(w, h, g), b = panel(c, L, 46, 380); txt(c, s.label || 'Follow', b.cx, b.y + 14, L.px * 0.85); meter(c, b.x + 16, b.y + 28, b.w - 32, 9, s.v);
  },
  hush(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 62, 150 * s.acts.length + 40), cw = (b.w - 20) / s.acts.length;
    s.acts.forEach((a, i) => {
      const x = b.x + 10 + cw * (i + 0.5), on = s.live === i;
      if (on) plate(c, x - cw / 2 + 4, b.y + 5, cw - 8, b.h - 10, 12, 'rgba(255,120,60,0.55)');
      txt(c, g.input.device === 'touch' ? s.names[i] : `${g.input.label(a)}  ${s.names[i]}`, x, b.y + 22, L.px * (on ? 1 : 0.85), on ? '#fff' : 'rgba(255,244,220,0.6)');
      if (on) { meter(c, x - cw / 2 + 14, b.y + 42, cw - 28, 8, s.left / s.win, C.pale); const [px, py, z] = project(g, [s.who[i].pos[0], s.who[i].top[1] + 0.35, s.who[i].pos[2]], w, h); if (z > 0) { ring(c, px, py, 20, 'rgba(0,0,0,0.5)', 8); ring(c, px, py, 20, C.red, 5, -Math.PI / 2, -Math.PI / 2 + 6.283 * cl(s.left / s.win)); c.fillStyle = '#fff'; c.fillRect(px - 3, py - 11, 6, 13); c.fillRect(px - 3, py + 5, 6, 6); } }
    });
    word(c, L, s, b);
  },
  carry(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 50, 400), x = b.x + 24, W = b.w - 48, y = b.y + 16;
    plate(c, x, y, W, 12, 6, 'rgba(255,100,70,0.6)'); plate(c, x + W * 0.25, y, W * 0.5, 12, 6, 'rgba(140,210,70,0.8)');
    diamond(c, x + W * (s.v * 0.5 + 0.5), y + 6, 9, Math.abs(s.v) > 0.5 ? C.red : '#fff'); meter(c, x, y + 22, W, 4, s.u, C.pale); word(c, L, s, b);
  },
  crank(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 60, 420), cx = b.x + 36;
    ring(c, cx, b.cy, 18, C.pale, 4); c.beginPath(); for (let i = 0; i < 4; i++) { const a = s.ang + i * 1.5708; c.moveTo(cx, b.cy); c.lineTo(cx + Math.cos(a) * 18, b.cy + Math.sin(a) * 18); } c.stroke();
    txt(c, s.label || 'Crank', b.x + 70, b.y + 18, L.px * 0.9, C.cream, 'left'); meter(c, b.x + 70, b.y + 34 - s.kick * 2, b.w - 90, 12 + s.kick * 4, s.v);
  },
  dodge(c, w, h, s, g) {
    for (const q of s.hz) { if (q.hit) continue; const [x, y, z] = project(g, q.pos, w, h); if (z <= 0) continue; const u = cl(q.t / q.warn), r = h * 0.07; c.fillStyle = `rgba(255,70,40,${0.2 + u * 0.4})`; c.beginPath(); c.ellipse(x, y, r * (0.4 + u * 0.6), r * 0.35 * (0.4 + u * 0.6), 0, 0, 7); c.fill(); c.strokeStyle = C.red; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r, r * 0.35, 0, 0, 7); c.stroke(); }
    const L = layout(w, h, g), b = panel(c, L, 40, 60 * s.L + 40);
    for (let i = 0; i < s.L; i++) { const x = b.cx + (i - (s.L - 1) / 2) * 56, bad = s.hz.some(q => !q.hit && q.lane === i); plate(c, x - 24, b.y + 8, 48, 24, 8, bad ? 'rgba(255,80,50,0.8)' : 'rgba(255,255,255,0.15)'); if (i === s.lane) dot(c, x, b.cy, 8, '#fff'); }
    word(c, L, s, b);
  },
  scan(c, w, h, s, g) {
    const R = Math.min(w, h) * 0.46;
    if (s.scope) { const gr = c.createRadialGradient(w / 2, h / 2, R * 0.8, w / 2, h / 2, R * 1.05); gr.addColorStop(0, 'rgba(20,10,0,0)'); gr.addColorStop(1, 'rgba(20,10,0,0.92)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }
    for (const t of s.list) {
      if (t.got) continue; const [x, y, z] = project(g, s.P(t), w, h), dx = x - w / 2, dy = y - h / 2, d = Math.hypot(dx, dy);
      if (z > 0 && d < R * 0.95) { c.globalAlpha = 0.5 + 0.3 * Math.sin(s.t * 5); ring(c, x, y, 26, C.pale, 2, s.t, s.t + 4.5); c.globalAlpha = 1; }
      else { const a = z > 0 ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx), ax = w / 2 + Math.cos(a) * R * 0.85, ay = h / 2 + Math.sin(a) * R * 0.85; c.save(); c.translate(ax, ay); c.rotate(a); c.fillStyle = C.gold; c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -11); c.lineTo(-8, 11); c.fill(); c.restore(); }
    }
    ring(c, w / 2, h / 2, 22, s.cur ? C.green : 'rgba(255,255,255,0.8)', 3); if (s.cur) ring(c, w / 2, h / 2, 30, C.green, 6, -Math.PI / 2, -Math.PI / 2 + 6.283 * cl(s.lock));
    DRAW.word(c, w, h, s, g);
  },
  helm(c, w, h, s, g) {
    for (const q of s.hz) { if (q.done || !q.obj || q.z - s.z > 160) continue; const [x, y, z] = project(g, [q.obj.pos[0], q.good ? 4 : (q.h || 10) - 2, q.obj.pos[2]], w, h); if (z <= 0) continue; if (q.good) ring(c, x, y, 14, C.pale, 3); else diamond(c, x, y - 10, 8, C.red); }
    DRAW.word(c, w, h, s, g);
  },
  sustain(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 62), x = b.x + 20, W = b.w - 40, y = b.y + 30; head(c, L, b, s, 'Keep it up');
    meter(c, x, y, W, 14, s.v, s.inside ? C.green : s.v > s.c ? C.red : C.gold); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(x + W * cl(s.c - s.half), y - 4, W * s.half * 2, 22);
    meter(c, x, y + 22, W, 5, s.fill, C.pale); word(c, L, s, b);
  },
  spot(c, w, h, s, g) {
    const X = v => (v * 0.5 + 0.5) * w, Y = v => (0.5 - v * 0.5) * h, r = s.r * h, x = X(s.x), y = Y(s.y);
    for (const t of s.live()) { const q = s.scr(t), px = X(q[0]), py = Y(q[1]); c.globalAlpha = 0.55 + 0.3 * Math.sin(s.t * 6); for (let k = 0; k < 4; k++) ring(c, px, py, r * 0.7, C.pale, 3, s.t + k * 1.5708, s.t + k * 1.5708 + 0.9); c.globalAlpha = 1; }
    glow(c, x, y, r * 1.5, s.col || 'rgba(255,240,200,0.45)');
    ring(c, x, y, r, 'rgba(0,0,0,0.4)', 6); ring(c, x, y, r, s.cur ? C.green : '#fff', 3);
    if (s.cur) ring(c, x, y, r + 8, C.gold, 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cl(s.cur.v));
    const L = layout(w, h, g), b = panel(c, L, 46, 380); txt(c, s.label || 'Spotlight', b.cx, b.y + 14, L.px * 0.85); meter(c, b.x + 16, b.y + 28, b.w - 32, 9, s.v); word(c, L, s, b);
  },
  parade(c, w, h, s, g) {
    for (const q of s.items) {
      if (q.state !== 'wait' || q.ahead > 18) continue; const hop = q.kind === 'hop', [x, y, z] = project(g, [q.pos[0], q.pos[1] + (q.up || (hop ? 1.8 : 3.6)), q.pos[2]], w, h); if (z <= 0) continue;
      const near = q.ahead < s.reach + 1.5, r = near ? 20 : 14;
      dot(c, x, y, r, hop ? C.blue : C.gold); ring(c, x, y, r, '#2a1808', 3); c.strokeStyle = '#2a1808'; c.lineWidth = 4; c.beginPath();
      if (hop) { c.moveTo(x - r * 0.5, y + r * 0.25); c.lineTo(x, y - r * 0.35); c.lineTo(x + r * 0.5, y + r * 0.25); } else { c.moveTo(x - r * 0.45, y + r * 0.45); c.lineTo(x + r * 0.45, y - r * 0.45); c.moveTo(x - r * 0.45, y - r * 0.05); c.lineTo(x + r * 0.05, y + r * 0.45); }
      c.stroke();
    }
    // The strip runs the same way as the scenery on screen.
    const L = layout(w, h, g), b = panel(c, L, 44, 460), W = b.w - 60, k = W / 20, x0 = s.flip ? b.r - 40 : b.x + 40, dir = s.flip ? -1 : 1, zw = (s.reach + 1) * k;
    plate(c, b.x + 20, b.cy - 3, b.w - 40, 6, 3, 'rgba(255,255,255,0.2)'); plate(c, s.flip ? x0 - zw : x0, b.cy - 12, zw, 24, 8, 'rgba(140,210,70,0.5)'); diamond(c, x0, b.cy, 9, '#fff');
    for (const q of s.items) if (q.state === 'wait' && q.ahead < 20) { const x = x0 + dir * q.ahead * k; if (q.kind === 'hop') { c.fillStyle = C.blue; c.beginPath(); c.moveTo(x, b.cy - 11); c.lineTo(x + 10, b.cy + 8); c.lineTo(x - 10, b.cy + 8); c.fill(); } else dot(c, x, b.cy, 9, C.gold); }
    word(c, L, s, b);
  },
  hops(c, w, h, s, g) {
    const q = s.pads[s.k]; if (q) { const [x, y, z] = project(g, q.base, w, h); if (z > 0) { c.strokeStyle = s.ready ? C.green : C.pale; c.lineWidth = 4; c.beginPath(); c.ellipse(x, y, h * 0.07, h * 0.025, 0, 0, 7); c.stroke(); } }
    const L = layout(w, h, g), b = panel(c, L, 58, 400), x = b.x + 20, W = b.w - 40, y = b.y + 32; head(c, L, b, s, 'Leap'); pips(c, b, s.pads.length, s.k);
    plate(c, x, y, W, 14, 7, 'rgba(0,0,0,0.55)'); const half = Math.min(0.5, s.win / 2); plate(c, x + W * (0.5 - half), y - 2, W * half * 2, 18, 6, C.green);
    diamond(c, x + W * cl(0.5 + s.off / 2), y + 7, 9, s.ready ? '#fff' : C.gold); word(c, L, s, b);
  },
  sway(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 70, 160 * s.G.length + 30), cw = (b.w - 20) / s.G.length;
    s.G.forEach((q, i) => {
      const x = b.x + 10 + cw * (i + 0.5), col = q.low ? C.red : q.v < 0.5 ? C.gold : C.green;
      txt(c, g.input.device === 'touch' ? q.name : `${g.input.label(s.acts[i])}  ${q.name}`, x, b.y + 16, L.px * 0.85, q.low ? '#ff9a80' : C.cream);
      meter(c, x - cw / 2 + 10, b.y + 32, cw - 20, 10, q.v, col);
      const [px, py, z] = project(g, [q.who.pos[0], q.who.top[1] + 0.4, q.who.pos[2]], w, h);
      if (z > 0) { ring(c, px, py, 16, 'rgba(0,0,0,0.5)', 8); ring(c, px, py, 16, col, 5, -Math.PI / 2, -Math.PI / 2 + 6.283 * cl(q.v)); if (q.low) { c.fillStyle = '#fff'; c.fillRect(px - 2.5, py - 9, 5, 11); c.fillRect(px - 2.5, py + 5, 5, 5); } else dot(c, px, py, 5, col); }
    });
    meter(c, b.x + 20, b.y + 54, b.w - 40, 6, s.fill, C.pale); word(c, L, s, b);
  },
  swing(c, w, h, s, g) {
    const L = layout(w, h, g), b = panel(c, L, 70, 300), cx = b.cx, cy = b.y + 8, r = 50;
    ring(c, cx, cy, r, 'rgba(255,255,255,0.2)', 6, Math.PI / 2 - 1.2, Math.PI / 2 + 1.2); ring(c, cx, cy, r, C.green, 6, Math.PI / 2 - 1.2, Math.PI / 2 - s.need * 0.6);
    const x = cx + Math.sin(s.a) * r, y = cy + Math.cos(s.a) * r; c.strokeStyle = C.cream; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); dot(c, x, y, 8, s.ready ? C.green : C.gold);
    word(c, L, s, b);
  },
};
