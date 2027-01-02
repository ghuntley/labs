// Screen-space combat cues drawn on a canvas inside the HUD: telegraphs, target bars, reticle,
// hit and damage markers, contextual prompts and callouts. Every colour code also has its own shape.
// Icons, bars and reticles sit on their targets. Words go to the edge docks of core/layout.js, each
// beside the same icon that marks its target.
import { WEAPONS } from '../core/vocab.js';
import { clamp, damp, easeOut } from '../core/util.js';
import { layout, project, viewFov, inClear, thumbH } from '../core/layout.js';
import { TUNE, GUNS } from './tuning.js';
import { currentSpread, assistTarget, nearestPickup } from './guns.js';
import { eyeFrom } from './cover.js';
import { touchFor, asked } from './touch.js';

const W = TUNE.view;
const C = { green: '#5dffa0', ink: '#e6f5ec', dim: '#a9c4b5', red: '#ff5a55', amber: '#ffc65c', blue: '#8fd3ff', violet: '#d59bff', dark: 'rgba(0,0,0,.72)', plate: 'rgba(0,10,5,.8)' };
const KIND = { good: C.green, perfect: '#ffffff', break: C.amber, slam: C.amber, warn: C.red, info: C.blue };
const FONT = '"MX Cond", "Arial Narrow", sans-serif', MONO = '"MX Mono", monospace';
const TAU = Math.PI * 2;
// Shell HUD that docked words keep clear of. The centre stacks are as wide as their column, so their contents count one by one.
const SHELL = ['tl', 'tr', 'bl', 'br', 'vitals', 'ammo', 'keys', 'combo', 'timer', 'boss', 'banner', 'toast', 'sub', 'hint', 'caption', 'prompt', 'qte', 'choices'];

const box = (x, y, w, h) => ({ x, y, w, h, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 });
const hits = (a, b, m = 0) => a.x < b.r + m && a.r > b.x - m && a.y < b.b + m && a.b > b.y - m;

// Hands out slots in the edge docks. Unlike a bare claim it never overlaps an earlier slot or the shell's HUD,
// and returns null when nothing fits.
export function docks(L, avoid = []) {
  const taken = [...avoid], at = { top: L.top.y, bottom: L.bottom.b, left: L.left?.y || 0, right: L.right?.y || 0 };
  const ok = r => r.x >= L.safe.l - 0.5 && r.r <= L.w - L.safe.r + 0.5 && r.y >= L.safe.t - 0.5 && r.b <= L.h - L.safe.b + 0.5 && !inClear(L.w, L.h, r.x, r.y, r.w, r.h, L.thumbs, 0);
  const thumbed = r => L.thumbs && r.b > L.h - L.safe.b - thumbH(L.h) && (L.tall || r.x < Math.min(250, L.w * 0.3) - 1 || r.r > L.w - Math.min(250, L.w * 0.3) + 1);
  function find(d, w, h, align) {
    const D = L[d]; if (!D || D.h < h || D.w < Math.min(w, 60)) return null;
    w = Math.min(w, D.w);
    const x = align === 'left' || (!align && d === 'left') ? D.x : align === 'right' || (!align && d === 'right') ? D.r - w : D.cx - w / 2;
    const up = d === 'bottom'; let y = up ? at[d] - h : at[d];
    for (let i = 0; i < 12; i++) {
      if (y < D.y - 0.5 || y + h > D.b + 0.5) return null;
      const r = box(x, y, w, h), o = taken.find(t => hits(r, t, 2));
      if (!o) return ok(r) ? r : null;
      y = up ? o.y - L.gap - h : o.b + L.gap;
    }
    return null;
  }
  const Q = {
    L, at,
    width: d => L[d]?.w || 0,
    // Take the first free slot among `order`.
    take(order, w, h, align) {
      for (const d of order) {
        const r = find(d, w, h, align); if (!r) continue;
        if (d === 'bottom') at[d] = r.y - L.gap; else at[d] = r.b + L.gap;
        taken.push(r); r.dock = d; return r;
      }
      return null;
    },
    // Use a chosen spot if it is free.
    put(x, y, w, h) {
      const r = box(x, y, w, h); if (!ok(r) || thumbed(r) || taken.some(t => hits(r, t, 2))) return null;
      taken.push(r); return r;
    },
    // The first free spot in a column, moving from y in direction dir (-1 up, 1 down).
    seek(x, y, w, h, dir, reach = L.h) {
      const y0 = y;
      for (let i = 0; i < 10 && Math.abs(y - y0) <= reach; i++) {
        const r = box(x, dir < 0 ? y - h : y, w, h);
        if (r.y < L.safe.t || r.b > L.h - L.safe.b) return null;
        const o = taken.find(t => hits(r, t, 2));
        if (!o) { if (!ok(r) || thumbed(r)) return null; taken.push(r); return r; }
        y = dir < 0 ? o.y - L.gap : o.b + L.gap;
      }
      return null;
    },
    // For words that must be seen: any free spot along the edges, and failing that the inner edge of the bottom dock.
    force(order, w, h) {
      const r = Q.take(order, w, h); if (r) return r;
      w = Math.min(w, L.w - 2 * L.pad);
      const cx = (L.w - w) / 2, xs = [cx, L.safe.l + L.pad, L.w - L.safe.r - L.pad - w];
      for (const x of xs) { const q = Q.seek(x, L.clear.b + 1, w, h, 1) || Q.seek(x, L.clear.y - 1, w, h, -1); if (q) return q; }
      const q = box(cx, L.clear.b + 1, w, h); taken.push(q); return q;
    },
    hold(r) { taken.push(r); },
  };
  return Q;
}

// The painter. `env` supplies what the page knows: {prefs(), label(a), rect(id), project(x, y, z, out), fov(), light(action)}.
export function createPainter(ctx, env = {}) {
  const P = { x: 0, y: 0, on: false, d: 0 };
  let w = 0, h = 0, u = 1, bars = new Map(), hurts = [], seen = {}, taught = {}, spread = 8, aimAt = null, aimT = 0, lockT = 0, clock = 0, G = null, L = null, Q = null;

  const prefs = () => env.prefs?.() || {};
  const hints = g => prefs().hints !== false && g.opts?.hints !== false && TUNE.opts.hints;
  const motion = () => prefs().motion ?? 1;
  const isTouch = g => g.input.device === 'touch';
  // The button that does `a` here, or null when this device has none.
  const button = (g, a, kind) => (isTouch(g) ? touchFor(g.combat, a, kind, g.combat.hud?.touch) : a);
  const label = (g, a) => env.label?.(g, a) || g.input.namer?.(a) || g.combat.key(a);
  const rect = id => { const r = env.rect?.(id); return r && r.w > 0 && r.h > 0 ? r : null; };

  // ------------------------------------------------------------ primitives
  function proj(x, y, z) {
    if (env.project) env.project(x, y, z, P);
    else { const q = project(G, [x, y, z], w, h); P.x = q[0]; P.y = q[1]; P.d = q[2]; }
    P.on = P.d > 0.1 && P.x > -20 && P.x < w + 20 && P.y > -20 && P.y < h + 20;
    return P;
  }
  function head(a, up = W.cueAboveM) {
    const f = a.f, low = f && (f.state === 'down' || f.state === 'getup') ? 0.45 : a.crouch ? 0.72 : 1;
    return proj(a.pos[0], a.pos[1] + a.height * low + up, a.pos[2]);
  }
  const font = (size, f = FONT, weight = 600) => `${weight} ${Math.max(12, Math.round(size))}px ${f}`;
  function text(s, x, y, size, color, align = 'center', f = FONT, weight = 600, max) {
    ctx.font = font(size, f, weight); ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = C.dark;
    if (max) { ctx.strokeText(s, x, y, max); ctx.fillStyle = color; ctx.fillText(s, x, y, max); } else { ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); }
  }
  function stroke(color, lw = 2.5) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = C.dark; ctx.lineWidth = lw + 3; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
  function fill(color) { ctx.lineJoin = 'round'; ctx.strokeStyle = C.dark; ctx.lineWidth = 4; ctx.stroke(); ctx.fillStyle = color; ctx.fill(); }
  function bar(x, y, bw, bh, val, color, lag) {
    ctx.fillStyle = C.dark; ctx.fillRect(x - 1.5, y - 1.5, bw + 3, bh + 3);
    if (lag > val) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x, y, bw * lag, bh); }
    ctx.fillStyle = color; ctx.fillRect(x, y, bw * clamp(val, 0, 1), bh);
  }
  // Direction of a world point around the screen centre, as a canvas angle.
  function bearing(g, pos) {
    const p = g.player.pos, f = g.cam.forward, yaw = Math.atan2(f[0], f[2]), to = Math.atan2(pos[0] - p[0], pos[2] - p[2]);
    return (to - yaw) * -1 - Math.PI / 2;
  }
  // A point on the ellipse that carries off-screen markers.
  function rim(a, k = 1) {
    const R = Math.min(w, h) * W.edgeRadiusFrac * k, tall = h > w;
    return [w / 2 + Math.cos(a) * Math.min(R * 1.25, w / 2 - 34), (tall ? L.clear.cy : h / 2) + Math.sin(a) * R * (tall ? 1.2 : 1)];
  }

  // ------------------------------------------------------------ icons
  function glyph(kind, x, y, s, color) {
    ctx.beginPath();
    if (kind === 'light') {           // chevron: counter it
      ctx.moveTo(x - s, y - s * 0.55); ctx.lineTo(x, y + s * 0.35); ctx.lineTo(x + s, y - s * 0.55); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s * 0.9); ctx.lineTo(x - s, y); ctx.closePath(); fill(color);
    } else if (kind === 'heavy') {    // spiked burst: dodge it
      for (let i = 0; i < 16; i++) { const r = i % 2 ? s * 0.5 : s * 1.15, a = i / 16 * TAU; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      ctx.closePath(); fill(color);
      ctx.fillStyle = '#000'; ctx.fillRect(x - s * 0.1, y - s * 0.36, s * 0.2, s * 0.42); ctx.fillRect(x - s * 0.1, y + s * 0.16, s * 0.2, s * 0.18);
    } else if (kind === 'grab') {     // closing jaws
      for (const d of [-1, 1]) { ctx.moveTo(x + d * s * 0.3, y - s); ctx.lineTo(x + d * s, y - s * 0.5); ctx.lineTo(x + d * s, y + s * 0.5); ctx.lineTo(x + d * s * 0.3, y + s); }
      stroke(color, Math.max(2, s * 0.3));
    } else if (kind === 'open') {     // a guard split in two
      for (const d of [-1, 1]) { ctx.moveTo(x + d * s * 0.25, y - s * 0.8); ctx.lineTo(x + d * s, y - s * 0.5); ctx.lineTo(x + d * s * 0.8, y + s * 0.4); ctx.lineTo(x + d * s * 0.35, y + s * 0.9); ctx.lineTo(x + d * s * 0.5, y + s * 0.1); ctx.lineTo(x + d * s * 0.15, y - s * 0.3); ctx.closePath(); }
      fill(color);
    } else if (kind === 'worn') {     // sinking bars
      for (let i = 0; i < 3; i++) { const k = s * (1 - i * 0.3), yy = y + (i - 1) * s * 0.65; ctx.moveTo(x - k, yy); ctx.lineTo(x + k, yy); }
      stroke(color, Math.max(2, s * 0.3));
    } else if (kind === 'pick') {     // diamond
      ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); fill(color);
    } else if (kind === 'mark') {     // ringed diamond: this is what the prompt acts on
      ctx.moveTo(x, y - s * 0.6); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x, y + s * 0.6); ctx.lineTo(x - s * 0.6, y); ctx.closePath(); fill(color);
      ctx.beginPath(); ctx.moveTo(x, y - s * 1.15); ctx.lineTo(x + s * 1.15, y); ctx.lineTo(x, y + s * 1.15); ctx.lineTo(x - s * 1.15, y); ctx.closePath(); stroke(color, 1.8);
    } else if (kind === 'shield' || kind === 'peek' || kind === 'flanked') {   // solid when ducked, hollow when leaning out, struck through when flanked
      ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.85, y - s * 0.6); ctx.lineTo(x + s * 0.7, y + s * 0.35); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.7, y + s * 0.35); ctx.lineTo(x - s * 0.85, y - s * 0.6); ctx.closePath();
      if (kind === 'shield') fill(color); else stroke(color, 2.5);
      if (kind === 'flanked') { ctx.beginPath(); ctx.moveTo(x - s, y + s); ctx.lineTo(x + s, y - s); stroke(color, 2.5); }
    } else if (kind === 'empty') {    // barred circle
      ctx.arc(x, y, s * 0.85, 0, TAU); ctx.moveTo(x - s * 0.6, y + s * 0.6); ctx.lineTo(x + s * 0.6, y - s * 0.6); stroke(color, 2.2);
    } else if (kind === 'clash') {    // two points meeting
      for (const d of [-1, 1]) { ctx.moveTo(x + d * s * 1.1, y - s * 0.8); ctx.lineTo(x + d * s * 0.15, y); ctx.lineTo(x + d * s * 1.1, y + s * 0.8); ctx.closePath(); }
      fill(color);
    } else {                          // crosshair
      ctx.arc(x, y, s * 0.6, 0, TAU);
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4, c = Math.cos(a), n = Math.sin(a); ctx.moveTo(x + c * s * 0.35, y + n * s * 0.35); ctx.lineTo(x + c * s, y + n * s); }
      stroke(color, 2 * u);
    }
  }
  const teleColor = kind => (kind === 'light' ? C.amber : kind === 'grab' ? C.violet : C.red);
  function ring(x, y, r, p, color, lw = 3) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = lw; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p, 0.02, 1)); ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
  }

  // ------------------------------------------------------------ docked words
  // A chip: [icon] [key] WORDS, on a dark plate.
  function chip(o) {
    const fs = Math.max(13, Math.round(L.px * (o.big ? 1.05 : o.key ? 0.95 : 0.85))), ks = Math.max(12, Math.round(fs * 0.82));
    const s = String(o.text).toUpperCase(), bh = Math.round(fs * (o.big ? 2.3 : 1.85)), pad = Math.round(fs * 0.5);
    let kw = 0; if (o.key) { ctx.font = font(ks, MONO, 700); kw = Math.max(bh - 8, ctx.measureText(o.key).width + pad * 1.4); }
    ctx.font = font(fs); const tw = ctx.measureText(s).width;
    const iw = o.icon || o.p !== undefined ? bh * (o.big ? 0.95 : 0.8) : 0;
    const fixed = pad + iw + (kw ? kw + pad * 0.8 : 0) + pad * 1.2;
    return { ...o, s, fs, ks, kw, iw, tw, pad, fixed, w: Math.ceil(fixed + tw), h: bh, color: o.color || C.green };
  }
  function drawChip(c, x, y, cw = c.w) {
    const cy = y + c.h / 2; let cx = x + c.pad;
    ctx.globalAlpha = c.alpha ?? 1;
    ctx.fillStyle = C.plate; ctx.fillRect(x, y, cw, c.h);
    if (c.key || c.big) { ctx.strokeStyle = c.color; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, c.h - 1); }
    else { ctx.fillStyle = c.color; ctx.fillRect(x, y, 3, c.h); }
    if (c.iw) {
      const ix = cx + c.iw / 2 - c.pad * 0.3;
      if (c.p !== undefined) ring(ix, cy, c.h * (c.big ? 0.34 : 0.28), c.p, c.color, c.big ? 4 : 2.5);
      if (c.icon) glyph(c.icon, ix, cy, c.h * 0.24, c.color);
      cx += c.iw;
    }
    ctx.textBaseline = 'middle';
    if (c.kw) {
      const kh = Math.min(c.h - 8, c.fs * 1.4);
      ctx.fillStyle = c.color; ctx.fillRect(cx, cy - kh / 2, c.kw, kh);
      ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.font = font(c.ks, MONO, 700); ctx.fillText(c.key, cx + c.kw / 2, cy + 1);
      cx += c.kw + c.pad * 0.8;
    }
    ctx.textAlign = 'left'; ctx.fillStyle = c.key ? C.ink : c.color; ctx.font = font(c.fs);
    const room = x + cw - cx - c.pad;
    if (c.tw > room + 1) ctx.fillText(c.s, cx, cy + 1, Math.max(10, room)); else ctx.fillText(c.s, cx, cy + 1);
    ctx.globalAlpha = 1;
  }
  const promptChip = (g, q) => { const b = button(g, q.action, q.kind); return b ? chip({ ...q, key: label(g, b), text: q.label }) : null; };
  function dockChip(c, order, must) { const r = c && (must ? Q.force(order, c.w, c.h) : Q.take(order, c.w, c.h)); if (r) drawChip(c, r.x, r.y, r.w); return r; }
  // Several chips share a row while they fit.
  function dockRow(list, order) {
    const max = Q.width(order.find(d => Q.width(d) > 0) || 'bottom') || w; let row = [], rw = 0;
    const flush = () => {
      if (!row.length) return;
      const rh = Math.max(...row.map(c => c.h)), r = Q.take(order.filter(d => row.length === 1 || Q.width(d) >= rw), rw, rh);
      if (r) { let x = r.x; for (const c of row) { drawChip(c, x, r.y, Math.min(r.w, c.w)); x += c.w + L.gap; } }
      else if (row.length > 1) for (const c of row) dockChip(c, order);
      row = []; rw = 0;
    };
    for (const c of list) { if (!c) continue; if (row.length && rw + L.gap + c.w > max) flush(); rw += (row.length ? L.gap : 0) + c.w; row.push(c); }
    flush();
  }

  // ------------------------------------------------------------ telegraphs
  function telegraph(g, e, t, lift, notes) {
    const c = g.combat, p = clamp(1 - t.left / t.dur, 0, 1), one = g.can('onehand');
    const kind = t.kind === 'light' && !g.can('counter') ? 'heavy' : t.kind;
    const wm = c.diff.windowMul, perfect = kind !== 'shot' && t.left <= (kind === 'light' ? TUNE.defend.parryPerfectMs : TUNE.defend.perfectDodgeMs) / 1000 * wm;
    const color = one ? C.dim : teleColor(kind);
    head(e);
    if (!P.on) {
      if (one) return;
      const a = bearing(g, e.pos), [x, y] = rim(a), s = (12 + 6 * p) * u;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(s * 1.6, 0); ctx.lineTo(s * 0.6, -s * 0.8); ctx.lineTo(s * 0.6, s * 0.8); ctx.closePath(); fill(color); ctx.restore();
      glyph(kind, x - Math.cos(a) * 8 * u, y - Math.sin(a) * 8 * u, s * 0.7, color);
    } else {
      const scale = clamp(7 / P.d, 0.75, 1.25) * u;
      const s = W.cuePx * 0.62 * scale * (kind === 'shot' ? 0.8 : 1) * (1 + (1 - easeOut(p * 4)) * 0.6 * motion()), x = P.x, y = Math.max(s * 2, P.y - lift - s * 1.2);
      if (kind === 'shot') {
        ctx.globalAlpha = 0.55 + 0.45 * p; glyph('shot', x, y, s, color);
        ctx.beginPath(); ctx.arc(x, y, s * (2 - p * 1.3), 0, TAU); stroke(color, 1.5); ctx.globalAlpha = 1; return;
      }
      // the ring closes on the glyph as the blow arrives
      ctx.beginPath(); ctx.arc(x, y, s * 1.4 + (1 - p) * s * 1.2, 0, TAU); ctx.globalAlpha = 0.4 + 0.6 * p; stroke(perfect && !one ? '#fff' : color, perfect ? 3.5 : 2); ctx.globalAlpha = 1;
      glyph(kind, x, y, s, perfect && !one && (prefs().flash ?? 1) > 0.3 ? '#fff' : color);
    }
    if (kind === 'shot') return;
    const key = kind === 'light' ? 'counter' : 'dodge';
    if (!one && hints(g) && g.can(key) && (taught[key] || 0) < W.teachTelegraphs && g.difficulty < 2 && (!notes.teach || t.left < notes.teach.left))
      notes.teach = { action: key, kind, label: key === 'counter' ? 'Counter' : 'Dodge', icon: kind, color, left: t.left };
  }

  // ------------------------------------------------------------ targets
  function foeBar(g, e, dt, focus, notes) {
    const f = e.f, hp = clamp(e.hp / e.maxHp, 0, 1);
    let b = bars.get(e); if (!b) bars.set(e, b = { hp, lag: hp, wait: 0, show: 0 });
    if (hp < b.hp) { b.wait = W.barLagSec; b.show = W.barShowSec; } if (hp > b.lag) b.lag = hp; b.hp = hp;
    if ((b.wait -= dt) <= 0) b.lag = Math.max(hp, b.lag - W.barDrainPerSec * dt);
    b.show -= dt;
    const agent = f.arch?.bulletDodge && (f.state === 'bdodge' || f.tired > 0);
    if (g.ui.boss?.actor === e || g.ui.boss?.actor?.f === f || (!focus && b.show <= 0 && !agent && f.state !== 'broken')) return 0;
    head(e, 0.08); if (!P.on || P.d > 45) return 0;
    const bw = W.barWidthPx * u * (focus ? 1.25 : 1), x = P.x - bw / 2, y = P.y - 8 * u;
    ctx.globalAlpha = focus ? 1 : clamp(b.show * 2 + (agent || f.state === 'broken' ? 1 : 0), 0, 1);
    bar(x, y, bw, 5 * u, hp, hp < 0.35 ? C.red : '#ff7a6b', b.lag);
    let lift = 12 * u;
    if (f.guardMax > 0 && (f.guard < f.guardMax || focus)) { bar(x, y + 8 * u, bw, 3 * u, f.state === 'broken' ? 0 : f.guard / f.guardMax, C.amber); }
    if (agent) bar(x, y + 14 * u, bw, 3 * u, f.tired > 0 ? f.tired / TUNE.ai.agentTireSec : f.stam / f.stamMax, f.tired > 0 ? C.green : C.blue);
    if (f.state === 'broken' || f.tired > 0) {
      const worn = f.tired > 0, icon = worn ? 'worn' : 'open', color = worn ? C.green : C.amber;
      glyph(icon, P.x, y - 12 * u, 8 * u, color); lift += 22 * u;
      if (!notes.open || focus) notes.open = { icon, color, text: worn ? 'Worn down' : 'Open' };
    }
    ctx.globalAlpha = 1;
    return lift;
  }
  function brackets(x, y, r, color, lw = 2) {
    const l = r * 0.45; ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + sx * r, y + sy * (r - l)); ctx.lineTo(x + sx * r, y + sy * r); ctx.lineTo(x + sx * (r - l), y + sy * r); }
    stroke(color, lw);
  }
  function boss(g, H, notes) {
    // a script may clear the boss between the last simulation step and this draw
    const B = H.boss, e = g.ui.boss?.actor; if (!B || !e || e.removed) return;
    const broken = e.f?.state === 'broken', worn = e.f?.tired > 0;
    if (broken) notes.boss = { icon: 'open', color: C.amber, text: 'Guard broken' };
    else if (worn) notes.boss = { icon: 'worn', color: C.green, text: 'Worn down' };
    else if (seen.phase && (seen.phaseOf === e || (e.f && seen.phaseOf?.f === e.f)) && clock - seen.phaseAt < W.phaseShowSec) notes.boss = { color: C.ink, text: seen.phase, alpha: clamp((W.phaseShowSec - (clock - seen.phaseAt)) / 0.5, 0, 1) };
    const r = rect('boss'); if (!r) return;
    const m = rect('bossbar') || box(r.x, r.b - 8, r.w, 8);
    ctx.fillStyle = '#fff'; for (const ph of B.phases) ctx.fillRect(m.x + m.w * ph - 1, m.y - 3, 2, m.h + 6);
    let yy = r.b + 5;
    if (B.guard != null && e.f && !e.f.puppet) { const bw = m.w * 0.6; bar(m.cx - bw / 2, yy, bw, 4, broken ? (e.f.st / e.f.dur) : B.guard, broken ? '#fff' : C.amber); yy += 9; }
    if (B.stamina != null && H.armed) { const bw = m.w * 0.4; bar(m.cx - bw / 2, yy, bw, 3, B.stamina, C.blue); yy += 8; }
    if (yy > r.b + 5) Q.hold(box(m.x, r.b, m.w, yy - r.b - 3));
  }

  // ------------------------------------------------------------ reticle
  function aim(g, H, dt, notes) {
    const c = g.combat, p = g.player, f = p.f;
    if ((aimT -= dt) <= 0) {
      aimT = 0.1; const r = c.viewRay(p), dev = g.input.device, loose = dev !== 'keys' && (g.input.assist ?? g.opts.assist ?? true);
      const k = TUNE.on.aimAssist && g.opts.assist !== false ? TUNE.opts.aimAssistMul * c.diff.assistMul : 0;
      aimAt = f.lock || (TUNE.on.autoTarget && k > 0 ? assistTarget(c, p, f.aiming ? r.o : eyeFrom(p), r.d, f.aiming ? (loose ? TUNE.gun.padAssistRad : TUNE.gun.aimAssistRad) * k : (dev === 'touch' ? TUNE.gun.autoAssistRad * 1.6 : loose ? TUNE.gun.autoAssistRad : TUNE.gun.hipAssistRad) * Math.min(1.3, k)) : null);
      if (!aimAt && !f.aiming && k > 0 && dev === 'touch' && g.input.assist) aimAt = c.nearestVisible(p, 40);
    }
    if (aimAt && (!aimAt.alive || aimAt.removed)) aimAt = null;
    const fov = env.fov?.() || viewFov(g.cam.fov, w / h);
    const px = Math.tan(currentSpread(c, p)) / Math.tan(fov * Math.PI / 360) * h / 2;
    spread = damp(spread, clamp(px, W.reticleMinPx, W.reticleMaxPx) * u, W.reticleK, dt || 1);
    let x = w / 2, y = h / 2;
    const soft = aimAt && !f.aiming;
    if (soft) {
      const ch = aimAt.chest; proj(ch[0], ch[1], ch[2]);
      if (P.on) { brackets(P.x, P.y, clamp(260 / P.d, 12, 34) * u, C.red); if (isTouch(g)) { x = P.x; y = P.y; } }
    }
    const col = aimAt && f.aiming ? C.red : '#fff', pellets = WEAPONS[p.weapon]?.pellets;
    const dry = H.ammo === 0 && H.reserve <= 0 && !(H.reloading > 0), low = !dry && !(H.reloading > 0) && H.mag > 5 && H.ammo <= Math.ceil(H.mag * 0.25) && H.reserve > 0 && hints(g);
    if (!(soft && isTouch(g))) {
      ctx.beginPath();
      if (pellets) ctx.arc(x, y, spread + 4, 0, TAU);
      else for (let i = 0; i < 4; i++) { const a = i * TAU / 4, cx = Math.cos(a), cy = Math.sin(a); ctx.moveTo(x + cx * spread, y + cy * spread); ctx.lineTo(x + cx * (spread + 7 * u), y + cy * (spread + 7 * u)); }
      ctx.globalAlpha = soft ? 0.55 : 0.95; stroke(dry ? C.red : col, 2); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); fill(col);
    }
    if (H.reloading > 0) {
      ctx.beginPath(); ctx.arc(x, y, 20 * u, -Math.PI / 2, -Math.PI / 2 + TAU * H.reloading); stroke(C.green, 3);
      notes.ammo = { p: H.reloading, color: C.green, text: 'Reloading' };
    } else if (low) {
      // rounds left, as pips under the reticle
      const n = Math.min(6, H.ammo), yy = y + Math.max(22 * u, spread + 14);
      for (let i = 0; i < n; i++) { const xx = x + (i - (n - 1) / 2) * 6 * u - 1.5; ctx.fillStyle = C.dark; ctx.fillRect(xx - 1, yy - 1, 5, 9 * u + 2); ctx.fillStyle = C.amber; ctx.fillRect(xx, yy, 3, 9 * u); }
      notes.ammo = { action: 'reload', label: 'Reload', color: C.amber };
    } else if (dry) { glyph('empty', x, y + 24 * u, 7 * u, C.red); notes.ammo = { icon: 'empty', color: C.red, text: 'No ammo' }; }
    if (f.spin > 0 && f.spin < 1) { ctx.beginPath(); ctx.arc(x, y, 24 * u, -Math.PI / 2, -Math.PI / 2 + TAU * f.spin); stroke(C.amber, 3); }
    const m = H.hit;
    if (m) {
      let hx = x, hy = y; if (soft && seen.hitAt) { proj(...seen.hitAt); if (P.on) { hx = P.x; hy = P.y; } }
      const a = 7 * u, b = (m.kill ? 18 : 13) * u; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const an = TAU / 8 + i * TAU / 4; ctx.moveTo(hx + Math.cos(an) * a, hy + Math.sin(an) * a); ctx.lineTo(hx + Math.cos(an) * b, hy + Math.sin(an) * b); }
      stroke(m.kill ? C.red : m.head ? C.amber : '#fff', m.kill ? 3.5 : 2.2);
    }
  }

  // A shield beside the hero while in cover.
  function shelter(g, H, dt, notes) {
    const p = g.player, S = H.cover; seen.coverT = (seen.coverT || 0) + dt; seen.coverHit = Math.max(0, (seen.coverHit || 0) - dt * 4);
    const icon = S.flanked ? 'flanked' : S.peek ? 'peek' : 'shield', col = S.flanked ? C.amber : seen.coverHit > 0.3 ? '#fff' : C.blue;
    if (S.flanked) notes.cover = { icon, color: C.amber, text: 'Flanked' };
    else if (!S.peek && (seen.coverT < 1.6 || (taught.cover || 0) <= 2)) notes.cover = { icon, color: C.blue, text: 'In cover' };
    proj(p.pos[0], p.pos[1] + 1.0, p.pos[2]); if (!P.on) return;
    const x = clamp(P.x - 70 * u, 24, w - 24), y = P.y, s = 12 * u * (1 + seen.coverHit * 0.2 * motion());
    ctx.beginPath(); ctx.arc(x, y, 18 * u, 0, TAU); ctx.fillStyle = 'rgba(0,10,5,.6)'; ctx.fill();
    glyph(icon, x, y, s, col);
  }

  function prompts(g, H, notes) {
    const p = g.player, taken = g.ui.prompt?.action;
    let act = '';
    for (const q of H.prompts) {
      if (q.action === taken) continue;
      const b = button(g, q.action, q.kind); if (!b) continue;
      if (q.p !== undefined) {
        const key = g.input.device === 'keys' && g.can('melee') ? 'heavy' : b;
        notes.mash = { key: label(g, key), text: `${g.opts.autoMash ? 'Hold' : 'Tap fast'} · ${q.label}`, p: q.p, color: C.violet, big: true };
        // the same ring around the struggle itself
        const ch = p.chest; proj(ch[0], ch[1], ch[2]);
        if (P.on) {
          const r = clamp(420 / P.d, 30, 70) * u;
          ctx.beginPath(); ctx.arc(P.x, P.y, r, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3; ctx.stroke();
          ctx.beginPath(); ctx.arc(P.x, P.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(q.p, 0.02, 1)); stroke(C.violet, 4);
        }
        act = b; break;
      }
      if (q.urgent) {
        act ||= b;
        if (q.kind === 'shot' && hints(g) && (taught.evade || 0) < W.teachPrompts) notes.urgent = { ...q, icon: 'shot', color: C.red };
        if (q.kind === 'clash') { if (hints(g)) notes.urgent = { ...q, icon: 'clash', color: C.amber }; notes.clash = true; }
        continue;
      }
      if (q.action === 'reload') continue;
      const big = q.kind === 'finisher' || q.kind === 'absorb' || q.kind === 'stop', id = q.kind || q.action;
      const wanted = !big && asked(g.combat, q.kind === 'super' ? 'special' : id);
      if (!big && !wanted && (!hints(g) || (taught[id] || 0) >= W.teachPrompts) && q.action !== 'interact') continue;
      if (q.action === 'interact' && !hints(g)) continue;
      if (q.kind === 'cover' && !wanted && (!hints(g) || (taught.cover || 0) >= W.teachPrompts)) continue;
      act ||= b;
      const color = q.kind === 'finisher' ? C.amber : q.kind === 'absorb' ? '#fff' : C.green, pulse = 0.5 + 0.5 * Math.sin(clock * 8) * motion();
      const at = q.at || (q.action === 'interact' ? nearestPickup(g.combat, p)?.pos : null), icon = q.kind === 'cover' ? 'shield' : 'mark';
      let marked = false;
      if (at) { proj(at[0], at[1] + (q.at ? 0 : 0.45), at[2]); if (P.on) { glyph(icon, P.x, P.y, 9 * u, color); marked = true; } }
      else if (q.actor && q.kind !== 'super') {
        const ch = q.actor.chest; proj(ch[0], ch[1], ch[2]);
        if (P.on) {
          if (big) brackets(P.x, P.y, clamp(300 / P.d, 18, 44) * u * (1 + pulse * 0.12), color, 3);
          else glyph(icon, P.x + clamp(220 / P.d, 26, 60) * u, P.y, 8 * u, color);
          marked = true;
        }
      }
      notes.prompt = { ...q, must: big || wanted, color, icon: marked && !big ? icon : undefined, alpha: big ? 0.85 + 0.15 * pulse : 0.95 };
      break;
    }
    if (isTouch(g)) env.light?.(taken ? '' : act);
  }

  function pickups(g, notes) {
    const c = g.combat, p = g.player; let best = null, bd = Infinity;
    for (const q of c.pickups) {
      if (!q.auto) continue; const d = Math.hypot(q.pos[0] - p.pos[0], q.pos[2] - p.pos[2]);
      proj(q.pos[0], q.pos[1] + W.pickupHoverM + 0.55, q.pos[2]);
      if (P.on) glyph('pick', P.x, P.y, 7 * u, C.green);
      else if (q.t < 6) { const [x, y] = rim(bearing(g, q.pos), 1.1); glyph('pick', x, y, 8, C.green); }
      else continue;
      if (d < bd) { bd = d; best = q; }
    }
    if (best) notes.pick = { icon: 'pick', color: C.green, text: `${GUNS[best.weapon]?.label || best.weapon}${bd > 6 ? ` · ${Math.round(bd)} m` : ''}` };
  }

  // ------------------------------------------------------------ frame
  function draw(g, width, height, dt) {
    const c = g.combat, H = c.hud, p = g.player;
    G = g; w = width; h = height; clock += dt;
    const small = w <= 760 || h <= 520, scale = prefs().hud || 1; u = scale * (small ? 0.9 : clamp(Math.min(h, w) / 800, 1, 1.5));
    L = layout(w, h, g);
    if (!g.ui.frame && scale !== 1) L.px = Math.round(L.px * scale);
    const avoid = []; for (const id of SHELL) { const r = rect(id); if (r) avoid.push(r); }
    Q = docks(L, avoid);
    const f = p.f, insert = g.cam.mode !== 'follow' && (!!c.camera?.ins || !!c.staged || !g.free), touch = isTouch(g), notes = {};

    // damage direction
    const R = Math.min(w, h) * W.edgeRadiusFrac, tall = h > w;
    for (const d of hurts) {
      d.t += dt; const a = bearing(g, d.from), al = clamp(1 - d.t / W.hurtShowSec, 0, 1);
      ctx.globalAlpha = al * 0.9; ctx.beginPath(); ctx.ellipse(w / 2, tall ? L.clear.cy : h / 2, Math.min(R * 1.5, w / 2 - 16), R * 1.2, 0, a - 0.28, a + 0.28); stroke(C.red, 4 + Math.min(6, d.dmg * 0.3)); ctx.globalAlpha = 1;
    }
    if (hurts[0]?.t > W.hurtShowSec) hurts = hurts.filter(d => d.t <= W.hurtShowSec);

    if (!insert && p.alive) {
      const focus = f.lock || H.target?.actor;
      for (const e of c.fighters) {
        if (!e.f || !e.alive || e === p || e.team === p.team || e.team === 'neutral' || !e.visible || e.f.yielded) continue;
        const lift = foeBar(g, e, dt, e === focus && (H.locked || e.hp < e.maxHp), notes);
        if (e.f.tele?.target === p) telegraph(g, e, e.f.tele, lift, notes);
      }
      if (bars.size > 40) for (const e of bars.keys()) if (!e.alive || e.removed) bars.delete(e);
      lockT += dt;
      if (f.lock?.alive && !H.armed && f.state !== 'grabbed') {
        const ch = f.lock.chest; proj(ch[0], ch[1], ch[2]);
        if (P.on) { const s = (7 + 14 * (1 - easeOut(lockT * 5)) * motion()) * u; ctx.beginPath(); ctx.moveTo(P.x, P.y - s); ctx.lineTo(P.x + s, P.y); ctx.lineTo(P.x, P.y + s); ctx.lineTo(P.x - s, P.y); ctx.closePath(); ctx.globalAlpha = 0.85; stroke(C.green, 2); ctx.globalAlpha = 1; }
      }
      if (H.reticle && g.free) aim(g, H, dt, notes);
      if (g.can('guns')) pickups(g, notes);
      if (H.cover) shelter(g, H, dt, notes);
      prompts(g, H, notes);
      // guard left while blocking
      if (H.blocking || H.guard < 0.98) { const ch = p.chest; proj(ch[0], ch[1], ch[2]); if (P.on) bar(clamp(P.x - 70 * u, 8, w - 48), P.y, 40 * u, 4 * u, H.guard, H.guard < 0.35 ? C.red : C.blue); }
    } else env.light?.('');
    boss(g, H, notes);

    // ---- words, most urgent first
    if (g.ui.choices) return;
    const low = ['bottom', 'top', 'left', 'right'], high = ['top', 'bottom', 'right', 'left'];
    if (notes.mash) dockChip(chip(notes.mash), low, true);
    else {
      const first = notes.urgent || (!notes.clash && notes.teach) || notes.prompt;
      if (first) dockChip(promptChip(g, first), low, first.must || first === notes.urgent);
    }
    const said = notes.boss && dockChip(chip(notes.boss), high) ? String(notes.boss.text).toUpperCase() : '';
    dockRow([notes.cover, notes.open, notes.ammo, notes.pick].filter(Boolean).map(n => (n.action ? promptChip(g, n) : chip(n))), low);

    // The corner that holds ammunition and the combo counter: low on the right, or high on the right with touch.
    const cb = H.combo >= 3 ? rect('combo') : null, am = rect('ammo'), corner = rect(L.touch ? 'tr' : 'br') || am || cb;
    const upper = corner ? corner.cy < h / 2 : !!L.touch, edge = corner ? corner.r : w - L.safe.r - L.pad;
    if (cb) bar(cb.r - 80 * u, cb.b + 4, 80 * u, 2, H.comboT, C.green);
    let cy = corner ? (upper ? corner.b + (cb ? 12 : L.gap) : corner.y - L.gap) : upper ? L.top.y : h - L.safe.b - L.pad;
    const stack = (sw, sh) => {
      const r = Q.seek(edge - sw, cy, sw, sh, upper ? 1 : -1, h * 0.3); if (r) cy = upper ? r.b + 4 : r.y - 4; return r;
    };

    // spare weapons, next to the ammunition when there is room
    if (H.slots.length > 1 || (H.slots.length && !H.armed)) {
      const list = H.slots.filter(s => s !== p.weapon).map(s => GUNS[s]?.label || s), b = button(g, 'swap');
      if (list.length && b) {
        const s = `${touch ? '' : label(g, b) + '  '}${list.join(' · ')}`.toUpperCase(), fs = Math.max(12, Math.round(L.px * 0.75));
        ctx.font = font(fs); const tw = ctx.measureText(s).width + 6, th = Math.round(fs * 1.4);
        let r = null;
        if (am && !upper && (rect('keys') || cb)) r = Q.put(am.x - tw - 14, am.b - th - 2, tw, th);
        if (!r && (corner || !touch) && !(L.tall && upper && g.ui.boss)) r = stack(tw, th);
        r ||= Q.take(touch ? ['top', 'right', 'bottom'] : ['right', 'bottom', 'top'], tw, th);
        if (r) { ctx.globalAlpha = 0.9; text(s, r.cx, r.cy, fs, C.dim, 'center', FONT, 600, tw > r.w + 1 ? r.w : undefined); ctx.globalAlpha = 1; }
      }
    }

    // callouts beside the combo counter
    const calls = H.callouts.filter(q => String(q.text).toUpperCase() !== said);
    if (calls.length) {
      const list = calls.slice(L.short || L.tall ? -2 : -3).reverse(), side = !L.tall;
      if (side && !upper) cy = Math.min(cy, h * 0.62) - 6; else cy += upper ? 6 : -6;
      let beside = side;
      for (const q of list) {
        const s = String(q.text).toUpperCase(), fs = Math.max(13, Math.round(L.px * (q.kind === 'perfect' ? 1.35 : 1.1))), al = clamp((W.calloutSec - q.t) / 0.35, 0, 1), pop = (1 - easeOut(q.t / 0.15)) * motion();
        ctx.font = font(fs); const tw = ctx.measureText(s).width + 8, th = Math.round(fs * 1.3), slide = 14, cw = Math.min(tw + slide, w - L.clear.r - L.pad - L.safe.r);
        let r = beside && cw > 80 ? stack(cw, th) : null; const right = !!r;
        if (!r) { beside = false; r = Q.take(['top', 'bottom'], tw, th); if (!r) break; }
        const room = r.w - (right ? slide : 0);
        ctx.globalAlpha = al;
        text(s, right ? r.r - 4 - pop * slide : r.cx, r.cy, fs, KIND[q.kind] || C.ink, right ? 'right' : 'center', FONT, 600, tw > room + 4 ? room : undefined);
        ctx.globalAlpha = 1;
      }
    }
  }

  const learn = k => { taught[k] = (taught[k] || 0) + 1; };
  return {
    draw,
    event(e, g) {
      const me = e.actor && e.actor === g.player;
      switch (e.type) {
        case 'hit':
          if (e.target === g.player && e.src?.pos && e.kind !== 'chip' && (e.kind === 'bullet' || !g.combat.onScreen(e.src, true))) { hurts.push({ from: [...e.src.pos], t: 0, dmg: e.dmg || 5 }); if (hurts.length > 5) hurts.shift(); }
          else if (e.src === g.player && e.target?.pos) seen.hitAt = e.point ? [...e.point] : e.target.chest;
          break;
        case 'lock': lockT = 0; break;
        case 'cover': if (me && e.on) { learn('cover'); seen.coverT = 0; } break;
        case 'coverHit': if (me) seen.coverHit = 1; break;
        case 'phase': seen.phaseOf = e.actor; seen.phase = e.name; seen.phaseAt = clock; break;
        case 'counter': if (me) learn('counter'); break;
        case 'dodge': if (me) learn('dodge'); break;
        case 'bulletTime': if (e.phase === 'combat') learn('evade'); break;
        case 'throw': case 'disarm': if (me) learn(e.type); break;
        case 'special': if (me) learn('super'); break;
        case 'repel': if (me) learn('push'); break;
        case 'arm': if (me && e.weapon !== 'fists') learn('swap'); break;
      }
    },
    clear() { bars = new Map(); hurts = []; seen = {}; aimAt = null; aimT = 0; clock = 0; },
  };
}

export const cuesOn = g => { const c = g?.combat, H = c?.hud; return !!(H && H.prompts && g.player?.f && !g.cine && g.ui.hud !== false && g.state === 'play' && TUNE.opts.cues !== false && c.enc?.spec.cues !== false); };
// Room the extra bars under the shell's boss bar need.
const bossRoom = H => { const B = H?.boss; return B ? (B.guard != null ? 9 : 0) + (B.stamina != null && H.armed ? 8 : 0) : 0; };

// Mounts the painter on a canvas inside the page's HUD.
export function createCues(V) {
  const host = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  if (!host) return { event() {}, update() {}, clear() {}, canvas: null };
  const cv = document.createElement('canvas'); cv.id = 'combat-cues'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;visibility:hidden';
  host.prepend(cv);
  const ctx = cv.getContext('2d'), dom = id => document.getElementById(id), reticle = dom('reticle'), bossEl = dom('boss');
  const v = new V.THREE.Vector3();
  let painted = false, hot = '', lit = null, hidReticle = false, cam = null, w = 0, h = 0, rects = {}, rectT = 0, sig = '', again = 0, frame = null, room = 0;

  // Measuring the page every frame is wasteful. The shell updates its HUD after this layer draws,
  // so measure when something changes, once more on the next frame, and now and then besides.
  function measure(g, dt) {
    const u = g.ui, H = g.combat.hud, need = u.boss ? bossRoom(H) : 0;
    if (need !== room) spare(need);
    const s = [w, h, g.input.device, !!u.boss, u.sub?.text, u.hint, u.prompt?.label, !!u.qte, u.toast?.text, u.banner?.title, !!u.timer, !!u.meter, !!u.choices, u.objective, u.caption, H.armed, H.combo >= 3, H.touch?.length].join('|');
    if (s !== sig || u.frame !== frame) again = 2;
    if ((rectT -= dt) > 0 && !again) return;
    if (again) again--;
    rectT = 0.25; sig = s; frame = u.frame; rects = {};
    const o = host.getBoundingClientRect();
    const get = el => { if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? box(r.left - o.left, r.top - o.top, r.width, r.height) : null; };
    for (const id of SHELL) { const r = get(dom(id)); if (r) rects[id] = r; }
    if (rects.boss) rects.bossbar = get(bossEl.querySelector('.bar'));
  }
  // Keep banners and toasts below the bars drawn under the boss bar.
  function spare(px) { room = px; if (bossEl) bossEl.style.marginBottom = px ? px + 'px' : ''; }

  const painter = createPainter(ctx, {
    prefs: () => V.settings,
    label: (g, a) => g.input.namer?.(a) || globalThis.__MX__?.dev?.label?.(a),
    rect: id => rects[id],
    fov: () => cam.fov,
    project(x, y, z, P) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); P.d = -v.z; v.applyMatrix4(cam.projectionMatrix); P.x = (v.x * 0.5 + 0.5) * w; P.y = (0.5 - v.y * 0.5) * h; },
    light,
  });
  // Light the touch button a prompt names. The shell rebuilds buttons and resets their state now and then.
  function light(action) {
    if (lit && (action !== hot || !lit.isConnected)) { lit.classList.remove('hot'); lit = null; }
    hot = action; if (!action) return;
    if (!lit) for (const b of dom('pads')?.children || []) if (b.dataset.act === action) lit = b;
    if (lit && !lit.classList.contains('hot')) lit.classList.add('hot');
  }
  function own(on) { if (reticle && hidReticle !== on) { hidReticle = on; reticle.style.opacity = on ? '0' : ''; } }
  // Hidden outright: a canvas cleared while the HUD is off screen can keep showing its last frame.
  function wipe() { if (painted) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); cv.style.visibility = 'hidden'; painted = false; } }
  const idle = () => { wipe(); if (hot) light(''); if (room) spare(0); };

  return {
    canvas: cv, get active() { return hidReticle; },
    update(g, dt) {
      const on = cuesOn(g); own(on);
      if (!on || host.hidden) { idle(); return; }
      cam = V.camera; w = host.clientWidth || innerWidth; h = host.clientHeight || innerHeight;
      // the shell measures in window pixels
      const F = g.ui.frame; if (F && Math.abs(F.w - w) < 2 && Math.abs(F.h - h) < 2) { w = F.w; h = F.h; }
      const k = Math.min(devicePixelRatio || 1, (V.q?.detail ?? 2) < 1 ? 1 : (V.q?.detail ?? 2) < 2 ? 1.5 : 2);
      if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
      ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, w, h); if (!painted) { cv.style.visibility = ''; sig = ''; } painted = true;
      measure(g, dt);
      ctx.globalAlpha = 1; painter.draw(g, w, h, dt);
    },
    event: painter.event,
    clear() { painter.clear(); own(false); idle(); sig = ''; },
    dispose() { painter.clear(); own(false); idle(); cv.width = cv.height = 0; cv.remove(); },
  };
}
