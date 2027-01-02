// Screen-space combat cues drawn on a canvas inside the HUD: telegraphs, target bars, reticle,
// hit and damage markers, contextual prompts and callouts. Every colour code also has its own shape.
import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS } from '../core/vocab.js';
import { clamp, damp, easeOut } from '../core/util.js';
import { TUNE, GUNS } from './tuning.js';
import { currentSpread, assistTarget, nearestPickup } from './guns.js';
import { eyeFrom } from './cover.js';

const W = TUNE.view;
const C = { green: '#5dffa0', ink: '#e6f5ec', dim: '#93b3a1', red: '#ff4d4d', amber: '#ffc65c', blue: '#8fd3ff', violet: '#d59bff', dark: 'rgba(0,0,0,.72)' };
const KIND = { good: C.green, perfect: '#ffffff', break: C.amber, slam: C.amber, warn: C.red, info: C.blue };
const FONT = '"MX Cond", "Arial Narrow", sans-serif', MONO = '"MX Mono", monospace';
const TAU = Math.PI * 2;

export function createCues(V) {
  const host = typeof document !== 'undefined' ? document.getElementById('hud') : null;
  if (!host) return { event() {}, update() {}, clear() {}, canvas: null };
  const cv = document.createElement('canvas'); cv.id = 'combat-cues'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;visibility:hidden';
  host.prepend(cv);
  const ctx = cv.getContext('2d'), dom = id => document.getElementById(id);
  const reticle = dom('reticle');
  const v = new THREE.Vector3(), P = { x: 0, y: 0, on: false, d: 0 };
  let w = 0, h = 0, k = 1, u = 1, painted = false, bars = new Map(), hurts = [], seen = {}, taught = {}, spread = 8, aimAt = null, aimT = 0, lockT = 0, clock = 0, hot = '', cam = null, hidReticle = false;

  const prefs = () => V.settings || {};
  const hints = g => prefs().hints !== false && g.opts?.hints !== false && TUNE.opts.hints;
  function label(g, a) {
    const dev = window.__MX__?.dev;
    if (g.input.device === 'touch' && a === 'interact') a = 'swap';
    return (g.input.namer?.(a) || dev?.label?.(a)) || g.combat.key(a);
  }

  // ------------------------------------------------------------ primitives
  function proj(x, y, z) {
    v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); P.d = -v.z;
    v.applyMatrix4(cam.projectionMatrix);
    P.x = (v.x * 0.5 + 0.5) * w; P.y = (0.5 - v.y * 0.5) * h; P.on = P.d > 0.1 && P.x > -20 && P.x < w + 20 && P.y > -20 && P.y < h + 20;
    return P;
  }
  function head(a, up = W.cueAboveM) {
    const f = a.f, low = f && (f.state === 'down' || f.state === 'getup') ? 0.45 : a.crouch ? 0.72 : 1;
    return proj(a.pos[0], a.pos[1] + a.height * low + up, a.pos[2]);
  }
  function text(s, x, y, size, color, align = 'center', font = FONT, weight = 600) {
    ctx.font = `${weight} ${Math.round(size * u)}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = C.dark; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function stroke(color, lw = 2.5) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = C.dark; ctx.lineWidth = lw + 3; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
  function fill(color) { ctx.lineJoin = 'round'; ctx.strokeStyle = C.dark; ctx.lineWidth = 4; ctx.stroke(); ctx.fillStyle = color; ctx.fill(); }
  function bar(x, y, bw, bh, val, color, lag) {
    ctx.fillStyle = C.dark; ctx.fillRect(x - 1.5, y - 1.5, bw + 3, bh + 3);
    if (lag > val) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x, y, bw * lag, bh); }
    ctx.fillStyle = color; ctx.fillRect(x, y, bw * clamp(val, 0, 1), bh);
  }
  function prompt(g, action, s, x, y, color = C.green, alpha = 1) {
    const key = label(g, action), fs = Math.round(15 * u);
    ctx.font = `700 ${Math.round(13 * u)}px ${MONO}`; const kw = Math.max(22 * u, ctx.measureText(key).width + 10 * u);
    ctx.font = `600 ${fs}px ${FONT}`; s = s.toUpperCase(); const tw = ctx.measureText(s).width, bw = kw + tw + 20 * u, bh = 26 * u;
    x = clamp(x, bw / 2 + 6, w - bw / 2 - 6); y = clamp(y, bh, h - bh);
    const x0 = x - bw / 2, y0 = y - bh / 2;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,10,5,.78)'; ctx.fillRect(x0, y0, bw, bh); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = color; ctx.fillRect(x0 + 4 * u, y0 + 4 * u, kw, bh - 8 * u);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.font = `700 ${Math.round(13 * u)}px ${MONO}`; ctx.fillText(key, x0 + 4 * u + kw / 2, y + 1);
    ctx.textAlign = 'left'; ctx.fillStyle = C.ink; ctx.font = `600 ${fs}px ${FONT}`; ctx.fillText(s, x0 + kw + 12 * u, y + 1);
    ctx.globalAlpha = 1;
  }
  // Direction of a world point around the screen centre, as a canvas angle.
  function bearing(g, pos) {
    const p = g.player.pos, f = g.cam.forward, yaw = Math.atan2(f[0], f[2]), to = Math.atan2(pos[0] - p[0], pos[2] - p[2]);
    return (to - yaw) * -1 - Math.PI / 2;
  }

  // ------------------------------------------------------------ telegraphs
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
      stroke(color, 4 * u);
    } else {                          // crosshair
      ctx.arc(x, y, s * 0.6, 0, TAU);
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4, c = Math.cos(a), n = Math.sin(a); ctx.moveTo(x + c * s * 0.35, y + n * s * 0.35); ctx.lineTo(x + c * s, y + n * s); }
      stroke(color, 2 * u);
    }
  }
  const teleColor = kind => (kind === 'light' ? C.amber : kind === 'grab' ? C.violet : C.red);

  function telegraph(g, e, t, lift) {
    const c = g.combat, p = clamp(1 - t.left / t.dur, 0, 1), one = g.can('onehand');
    const kind = t.kind === 'light' && !g.can('counter') ? 'heavy' : t.kind;
    const wm = c.diff.windowMul, perfect = kind !== 'shot' && t.left <= (kind === 'light' ? TUNE.defend.parryPerfectMs : TUNE.defend.perfectDodgeMs) / 1000 * wm;
    const color = one ? C.dim : teleColor(kind);
    head(e);
    const R = Math.min(w, h) * W.edgeRadiusFrac;
    if (!P.on) {
      if (one) return;
      const a = bearing(g, e.pos), x = w / 2 + Math.cos(a) * R * 1.25, y = h / 2 + Math.sin(a) * R, s = (12 + 6 * p) * u;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(s * 1.6, 0); ctx.lineTo(s * 0.6, -s * 0.8); ctx.lineTo(s * 0.6, s * 0.8); ctx.closePath(); fill(color); ctx.restore();
      glyph(kind, x - Math.cos(a) * 8 * u, y - Math.sin(a) * 8 * u, s * 0.7, color);
      return;
    }
    const scale = clamp(7 / P.d, 0.75, 1.25) * u, motion = prefs().motion ?? 1;
    const s = W.cuePx * 0.62 * scale * (kind === 'shot' ? 0.8 : 1) * (1 + (1 - easeOut(p * 4)) * 0.6 * motion), x = P.x, y = Math.max(s * 2, P.y - lift - s * 1.2);
    if (kind === 'shot') {
      ctx.globalAlpha = 0.55 + 0.45 * p; glyph('shot', x, y, s, color);
      ctx.beginPath(); ctx.arc(x, y, s * (2 - p * 1.3), 0, TAU); stroke(color, 1.5); ctx.globalAlpha = 1; return;
    }
    // the ring closes on the glyph as the blow arrives
    ctx.beginPath(); ctx.arc(x, y, s * 1.4 + (1 - p) * s * 1.2, 0, TAU); ctx.globalAlpha = 0.4 + 0.6 * p; stroke(perfect && !one ? '#fff' : color, perfect ? 3.5 : 2); ctx.globalAlpha = 1;
    glyph(kind, x, y, s, perfect && !one && (prefs().flash ?? 1) > 0.3 ? '#fff' : color);
    const key = kind === 'light' ? 'counter' : 'dodge';
    if (!one && hints(g) && g.can(key) && (taught[key] || 0) < W.teachTelegraphs && g.difficulty < 2) text(`${label(g, key)}  ${key === 'counter' ? 'COUNTER' : 'DODGE'}`, x, y - s * 2.3 - 6, 15, color);
  }

  // ------------------------------------------------------------ targets
  function foeBar(g, e, dt, focus) {
    const f = e.f, hp = clamp(e.hp / e.maxHp, 0, 1);
    let b = bars.get(e); if (!b) bars.set(e, b = { hp, lag: hp, wait: 0, show: 0 });
    if (hp < b.hp) { b.wait = W.barLagSec; b.show = W.barShowSec; } if (hp > b.lag) b.lag = hp; b.hp = hp;
    if ((b.wait -= dt) <= 0) b.lag = Math.max(hp, b.lag - W.barDrainPerSec * dt);
    b.show -= dt;
    const agent = f.arch?.bulletDodge && (f.state === 'bdodge' || f.tired > 0);
    if (g.ui.boss?.actor === e || (!focus && b.show <= 0 && !agent && f.state !== 'broken')) return 0;
    head(e, 0.08); if (!P.on || P.d > 45) return 0;
    const bw = W.barWidthPx * u * (focus ? 1.25 : 1), x = P.x - bw / 2, y = P.y - 8 * u;
    ctx.globalAlpha = focus ? 1 : clamp(b.show * 2 + (agent || f.state === 'broken' ? 1 : 0), 0, 1);
    bar(x, y, bw, 5 * u, hp, hp < 0.35 ? C.red : '#ff7a6b', b.lag);
    let lift = 12 * u;
    if (f.guardMax > 0 && (f.guard < f.guardMax || focus)) { bar(x, y + 8 * u, bw, 3 * u, f.state === 'broken' ? 0 : f.guard / f.guardMax, C.amber); }
    if (agent) bar(x, y + 14 * u, bw, 3 * u, f.tired > 0 ? f.tired / TUNE.ai.agentTireSec : f.stam / f.stamMax, f.tired > 0 ? C.green : C.blue);
    if (f.state === 'broken' || f.tired > 0) { text(f.state === 'broken' ? 'OPEN' : 'WORN DOWN', P.x, y - 10 * u, 14, f.tired > 0 ? C.green : C.amber); lift += 16 * u; }
    ctx.globalAlpha = 1;
    return lift;
  }
  function brackets(x, y, r, color, lw = 2) {
    const l = r * 0.45; ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + sx * r, y + sy * (r - l)); ctx.lineTo(x + sx * r, y + sy * r); ctx.lineTo(x + sx * (r - l), y + sy * r); }
    stroke(color, lw);
  }
  function boss(g, H) {
    // a script may clear the boss between the last simulation step and this draw
    const B = H.boss, e = g.ui.boss?.actor, el = dom('boss'); if (!B || !e || e.removed || !el || el.hidden) return;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const y = r.bottom - 8;
    ctx.fillStyle = '#fff'; for (const ph of B.phases) ctx.fillRect(r.left + r.width * ph - 1, y - 4, 2, 16);
    let yy = r.bottom + 5;
    if (B.guard != null && e.f && !e.f.puppet) { const bw = r.width * 0.6; bar(r.left + (r.width - bw) / 2, yy, bw, 4, e.f.state === 'broken' ? (e.f.st / e.f.dur) : B.guard, e.f.state === 'broken' ? '#fff' : C.amber); yy += 9; }
    if (B.stamina != null && H.armed) { const bw = r.width * 0.4; bar(r.left + (r.width - bw) / 2, yy, bw, 3, B.stamina, C.blue); yy += 8; }
    const name = e.f?.state === 'broken' ? 'GUARD BROKEN' : seen.phaseOf === e ? seen.phase : '';
    if (name) text(name.toUpperCase(), w / 2, yy + 9 * u, 14, e.f?.state === 'broken' ? C.amber : C.dim);
  }

  // ------------------------------------------------------------ reticle
  function aim(g, H, dt) {
    const c = g.combat, p = g.player, f = p.f;
    if ((aimT -= dt) <= 0) {
      aimT = 0.1; const r = c.viewRay(p), dev = g.input.device, loose = dev !== 'keys' && (g.input.assist ?? g.opts.assist ?? true);
      const k = TUNE.on.aimAssist && g.opts.assist !== false ? TUNE.opts.aimAssistMul * c.diff.assistMul : 0;
      aimAt = f.lock || (TUNE.on.autoTarget && k > 0 ? assistTarget(c, p, f.aiming ? r.o : eyeFrom(p), r.d, f.aiming ? (loose ? TUNE.gun.padAssistRad : TUNE.gun.aimAssistRad) * k : (dev === 'touch' ? TUNE.gun.autoAssistRad * 1.6 : loose ? TUNE.gun.autoAssistRad : TUNE.gun.hipAssistRad) * Math.min(1.3, k)) : null);
      if (!aimAt && !f.aiming && k > 0 && dev === 'touch' && g.input.assist) aimAt = c.nearestVisible(p, 40);
    }
    if (aimAt && (!aimAt.alive || aimAt.removed)) aimAt = null;
    const px = Math.tan(currentSpread(c, p)) / Math.tan(cam.fov * Math.PI / 360) * h / 2;
    spread = damp(spread, clamp(px, W.reticleMinPx, W.reticleMaxPx) * u, W.reticleK, dt || 1);
    let x = w / 2, y = h / 2;
    const soft = aimAt && !f.aiming;
    if (soft) {
      const ch = aimAt.chest; proj(ch[0], ch[1], ch[2]);
      if (P.on) { brackets(P.x, P.y, clamp(260 / P.d, 12, 34) * u, C.red); if (g.input.device === 'touch') { x = P.x; y = P.y; } }
    }
    const col = aimAt && f.aiming ? C.red : '#fff', pellets = WEAPONS[p.weapon]?.pellets;
    if (!(soft && g.input.device === 'touch')) {
      ctx.beginPath();
      if (pellets) ctx.arc(x, y, spread + 4, 0, TAU);
      else for (let i = 0; i < 4; i++) { const a = i * TAU / 4, cx = Math.cos(a), cy = Math.sin(a); ctx.moveTo(x + cx * spread, y + cy * spread); ctx.lineTo(x + cx * (spread + 7 * u), y + cy * (spread + 7 * u)); }
      ctx.globalAlpha = soft ? 0.55 : 0.95; stroke(col, 2); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); fill(col);
    }
    if (H.reloading > 0) {
      ctx.beginPath(); ctx.arc(x, y, 20 * u, -Math.PI / 2, -Math.PI / 2 + TAU * H.reloading); stroke(C.green, 3);
      text('RELOADING', x, y + 34 * u, 13, C.ink);
    } else if (H.mag > 5 && H.ammo <= Math.ceil(H.mag * 0.25) && H.reserve > 0 && hints(g)) text(`${label(g, 'reload')}  RELOAD`, x, y + Math.max(34 * u, spread + 22), 13, C.amber);
    else if (H.ammo === 0 && H.reserve <= 0) text('NO AMMO', x, y + 34 * u, 13, C.red);
    if (f.spin > 0 && f.spin < 1) { ctx.beginPath(); ctx.arc(x, y, 24 * u, -Math.PI / 2, -Math.PI / 2 + TAU * f.spin); stroke(C.amber, 3); }
    const m = H.hit;
    if (m) {
      let hx = x, hy = y; if (soft && seen.hitAt) { proj(...seen.hitAt); if (P.on) { hx = P.x; hy = P.y; } }
      const a = 7 * u, b = (m.kill ? 18 : 13) * u; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const an = TAU / 8 + i * TAU / 4; ctx.moveTo(hx + Math.cos(an) * a, hy + Math.sin(an) * a); ctx.lineTo(hx + Math.cos(an) * b, hy + Math.sin(an) * b); }
      stroke(m.kill ? C.red : m.head ? C.amber : '#fff', m.kill ? 3.5 : 2.2);
    }
  }

  // ------------------------------------------------------------ frame
  function own(on) { if (reticle && hidReticle !== on) { hidReticle = on; reticle.style.opacity = on ? '0' : ''; } }
  function light(action) {
    if (action === hot) return;
    const pads = dom('pads'); if (!pads) return;
    for (const b of pads.children) { if (b.dataset.act === hot) b.classList.remove('hot'); if (b.dataset.act === action) b.classList.add('hot'); }
    hot = action;
  }
  // Hidden outright: a canvas cleared while the HUD is off screen can keep showing its last frame.
  function wipe() { if (painted) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); cv.style.visibility = 'hidden'; painted = false; } }

  function update(g, dt) {
    const c = g.combat, H = c?.hud, p = g?.player;
    const on = !!(H && H.prompts && p?.f && !g.cine && g.ui.hud !== false && g.state === 'play' && TUNE.opts.cues !== false && c.enc?.spec.cues !== false);
    own(on);
    if (!on || host.hidden) { wipe(); light(''); return; }
    clock += dt; cam = V.camera;
    w = host.clientWidth || innerWidth; h = host.clientHeight || innerHeight; k = Math.min(devicePixelRatio || 1, (V.q?.detail ?? 2) < 1 ? 1 : 1.5);
    if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    const small = w <= 760 || h <= 520; u = (prefs().hud || 1) * (small ? 0.85 : clamp(h / 800, 1, 1.5));
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, w, h); if (!painted) cv.style.visibility = ''; painted = true;
    const f = p.f, insert = g.cam.mode !== 'follow' && (!!c.camera?.ins || !!c.staged || !g.free);

    // damage direction
    const R = Math.min(w, h) * W.edgeRadiusFrac;
    for (const d of hurts) {
      d.t += dt; const a = bearing(g, d.from), al = clamp(1 - d.t / W.hurtShowSec, 0, 1);
      ctx.globalAlpha = al * 0.9; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, R * 1.5, R * 1.2, 0, a - 0.28, a + 0.28); stroke(C.red, 4 + Math.min(6, d.dmg * 0.3)); ctx.globalAlpha = 1;
    }
    if (hurts[0]?.t > W.hurtShowSec) hurts = hurts.filter(d => d.t <= W.hurtShowSec);

    if (!insert && p.alive) {
      const focus = f.lock || H.target?.actor;
      for (const e of c.fighters) {
        if (!e.f || !e.alive || e === p || e.team === p.team || e.team === 'neutral' || !e.visible || e.f.yielded) continue;
        const lift = foeBar(g, e, dt, e === focus && (H.locked || e.hp < e.maxHp));
        if (e.f.tele?.target === p) telegraph(g, e, e.f.tele, lift);
      }
      if (bars.size > 40) for (const e of bars.keys()) if (!e.alive || e.removed) bars.delete(e);
      lockT += dt;
      if (f.lock?.alive && !H.armed && f.state !== 'grabbed') {
        const ch = f.lock.chest; proj(ch[0], ch[1], ch[2]);
        if (P.on) { const s = (7 + 14 * (1 - easeOut(lockT * 5)) * (prefs().motion ?? 1)) * u; ctx.beginPath(); ctx.moveTo(P.x, P.y - s); ctx.lineTo(P.x + s, P.y); ctx.lineTo(P.x, P.y + s); ctx.lineTo(P.x - s, P.y); ctx.closePath(); ctx.globalAlpha = 0.85; stroke(C.green, 2); ctx.globalAlpha = 1; }
      }
      if (H.reticle && g.free) aim(g, H, dt);
      if (g.can('guns')) for (const q of c.pickups) {
        if (!q.auto) continue; const d = Math.hypot(q.pos[0] - p.pos[0], q.pos[2] - p.pos[2]);
        proj(q.pos[0], q.pos[1] + W.pickupHoverM + 0.55, q.pos[2]);
        if (P.on) text(`${GUNS[q.weapon]?.label || q.weapon}`.toUpperCase() + (d > 6 ? `  ${Math.round(d)} M` : ''), P.x, P.y, 14, C.green);
        else if (q.t < 6) { const a = bearing(g, q.pos); ctx.save(); ctx.translate(w / 2 + Math.cos(a) * R * 1.4, h / 2 + Math.sin(a) * R * 1.1); ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.rect(-6, -6, 12, 12); fill(C.green); ctx.restore(); }
      }
      if (H.cover) shelter(g, H, dt);
      prompts(g, H);
      // guard left while blocking
      if (H.blocking || H.guard < 0.98) { const ch = p.chest; proj(ch[0], ch[1], ch[2]); if (P.on) bar(P.x - 70 * u, P.y, 40 * u, 4 * u, H.guard, H.guard < 0.35 ? C.red : C.blue); }
    } else light('');
    boss(g, H);

    // callouts beside the combo counter
    const cb = dom('combo'), touch = g.input.device === 'touch';
    let cy = h * (touch ? 0.34 : 0.42) + (small ? 78 : 112) * (prefs().hud || 1), cx = w - (small ? 22 : 32);
    if (cb && !cb.hidden && H.combo >= 3) { const r = cb.getBoundingClientRect(); if (r.width) { cx = r.right; cy = r.bottom + 26 * u; bar(cx - 80 * u, r.bottom + 6, 80 * u, 2, H.comboT, C.green); } }
    for (let i = H.callouts.length - 1; i >= 0; i--) {
      const q = H.callouts[i], al = clamp((W.calloutSec - q.t) / 0.35, 0, 1), pop = (1 - easeOut(q.t / 0.15)) * (prefs().motion ?? 1);
      ctx.globalAlpha = al; text(q.text.toUpperCase(), cx + pop * 18, cy, (q.kind === 'perfect' ? 24 : 19) * (1 + pop * 0.25), KIND[q.kind] || C.ink, 'right'); ctx.globalAlpha = 1;
      cy += 26 * u;
    }
    // spare weapons
    if (H.slots.length > 1 || (H.slots.length && !H.armed)) {
      const am = dom('ammo'); let x = w - (small ? 12 : 22), y = h - (small ? 12 : 22) - 8;
      if (am && !am.hidden) { const r = am.getBoundingClientRect(); x = r.right; y = touch ? r.bottom + 14 : r.top - 12; if (!touch && dom('keys')?.children.length && !small) { x = r.left - 16; y = r.bottom - 10; } }
      else if (touch) y = 160;
      const list = H.slots.filter(s => s !== p.weapon).map(s => GUNS[s]?.label || s);
      if (list.length) text(`${touch ? '' : label(g, 'swap') + '  '}${list.join(' · ')}`.toUpperCase(), x, y, 13, C.dim, 'right');
    }
  }

  // A shield beside the hero while in cover: solid when ducked, hollow when leaning out, broken when flanked.
  function shelter(g, H, dt) {
    const p = g.player, S = H.cover; seen.coverT = (seen.coverT || 0) + dt; seen.coverHit = Math.max(0, (seen.coverHit || 0) - dt * 4);
    proj(p.pos[0], p.pos[1] + 1.0, p.pos[2]); if (!P.on) return;
    const x = P.x - 90 * u, y = P.y, s = 12 * u * (1 + seen.coverHit * 0.2 * (prefs().motion ?? 1)), col = S.flanked ? C.amber : seen.coverHit > 0.3 ? '#fff' : C.blue;
    const say = S.flanked ? 'FLANKED' : seen.coverT < 1.6 || (taught.cover || 0) <= 2 ? (S.peek ? '' : 'IN COVER') : '';
    ctx.font = `600 ${Math.round(15 * u)}px ${FONT}`; const tw = say ? ctx.measureText(say).width + 10 * u : 0;
    ctx.fillStyle = 'rgba(0,10,5,.72)'; ctx.fillRect(x - 18 * u - tw, y - 18 * u, 36 * u + tw, 36 * u);
    if (say) text(say, x - 18 * u, y + 1, 15, col, 'right');
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.85, y - s * 0.6); ctx.lineTo(x + s * 0.7, y + s * 0.35); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.7, y + s * 0.35); ctx.lineTo(x - s * 0.85, y - s * 0.6); ctx.closePath();
    if (S.peek || S.flanked) stroke(col, 2.5); else fill(col);
    if (S.flanked) { ctx.beginPath(); ctx.moveTo(x - s, y + s); ctx.lineTo(x + s, y - s); stroke(col, 2.5); }
  }

  function prompts(g, H) {
    const p = g.player, taken = g.ui.prompt?.action, touch = g.input.device === 'touch';
    let act = '';
    for (const q of H.prompts) {
      if (q.action === taken) continue;
      if (q.p !== undefined) {
        const x = w / 2, y = h * (touch ? 0.6 : 0.76), r = 26 * u, key = g.input.device === 'keys' && g.can('melee') ? 'heavy' : q.action;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); stroke('rgba(255,255,255,.25)', 3);
        ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(q.p, 0.02, 1)); stroke(C.violet, 5);
        text(label(g, key), x, y, 18, '#fff', 'center', MONO, 700);
        text(`${g.opts.autoMash ? 'HOLD' : 'TAP FAST'} · ${q.label.toUpperCase()}`, x, y + r + 18 * u, 17, '#fff');
        act = q.action; break;
      }
      if (q.urgent) {
        act ||= q.action;
        if (q.kind === 'shot' && hints(g) && (taught.evade || 0) < W.teachPrompts) prompt(g, q.action, q.label, w / 2, h * 0.64, C.red);
        if (q.kind === 'clash' && hints(g)) prompt(g, q.action, q.label, w / 2, h * 0.64, C.amber);
        continue;
      }
      if (q.action === 'reload') continue;
      const big = q.kind === 'finisher' || q.kind === 'absorb' || q.kind === 'stop', id = q.kind || q.action;
      if (!big && (!hints(g) || (taught[id] || 0) >= W.teachPrompts) && q.action !== 'interact') continue;
      if (q.action === 'interact' && !hints(g)) continue;
      if (q.kind === 'cover' && (!hints(g) || (taught.cover || 0) >= W.teachPrompts)) continue;
      act ||= touch && q.action === 'interact' ? 'swap' : q.action;
      let x = w / 2, y = h * 0.66;
      const at = q.at || (q.action === 'interact' ? nearestPickup(g.combat, p)?.pos : null);
      if (at) { proj(at[0], at[1] + (q.at ? 0 : 0.5), at[2]); if (P.on) { x = P.x; y = P.y; if (q.at) { x = Math.max(x, w / 2 + 110 * u); y = Math.max(y, h * 0.58); } } }
      else if (q.actor) { const ch = q.actor.chest; proj(ch[0], ch[1], ch[2]); if (P.on) { x = P.x + (big ? 0 : 90 * u); y = P.y + (big ? 34 * u : 0); } }
      const pulse = big ? 0.8 + 0.2 * Math.sin(clock * 10) : 0.9;
      prompt(g, q.action, q.label, x, y, q.kind === 'finisher' ? C.amber : q.kind === 'absorb' ? '#fff' : C.green, pulse);
      break;
    }
    if (touch) light(taken ? '' : act);
  }

  const learn = k => { taught[k] = (taught[k] || 0) + 1; };
  return {
    canvas: cv, update, get active() { return hidReticle; },
    event(e, g) {
      const me = e.actor && e.actor === g.player;
      switch (e.type) {
        case 'hit':
          if (e.target === g.player && e.src?.pos && e.kind !== 'chip' && (e.kind === 'bullet' || !g.combat.onScreen(e.src))) { hurts.push({ from: [...e.src.pos], t: 0, dmg: e.dmg || 5 }); if (hurts.length > 5) hurts.shift(); }
          else if (e.src === g.player && e.target?.pos) seen.hitAt = e.point ? [...e.point] : e.target.chest;
          break;
        case 'lock': lockT = 0; break;
        case 'cover': if (me && e.on) { learn('cover'); seen.coverT = 0; } break;
        case 'coverHit': if (me) seen.coverHit = 1; break;
        case 'phase': seen.phaseOf = e.actor; seen.phase = e.name; break;
        case 'counter': if (me) learn('counter'); break;
        case 'dodge': if (me) learn('dodge'); break;
        case 'bulletTime': if (e.phase === 'combat') learn('evade'); break;
        case 'throw': case 'disarm': if (me) learn(e.type); break;
        case 'special': if (me) learn('super'); break;
        case 'repel': if (me) learn('push'); break;
        case 'arm': if (me && e.weapon !== 'fists') learn('swap'); break;
      }
    },
    clear() { bars = new Map(); hurts = []; seen = {}; aimAt = null; aimT = 0; clock = 0; wipe(); own(false); light(''); },
  };
}
