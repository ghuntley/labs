// Dressing and overlays for gunnery, fights and duels.
import { THREE, V3, vec, staged, prop, sprite, glowMat, shellMat, starTex, clamp, damp } from './kit.js';
import { C, overlay, circle, arc, ink, shape, brackets, timing, vignette, proj, pxr, miniBar, recent, sx, sy, TAU } from './hud.js';
import { fly as FLY } from '../fly.js';
import { FEEL } from '../tuning.js';
import * as cast from '../../cast/index.js';

const lerp3 = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });

// ------------------------------------------------------------ fly overlay
export const flyDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out || s.cutT !== null) return;
  const W = (d, x, y) => FLY.world(s, d, x, y);
  // where the nose is headed
  if (!s.canFire) { const q = proj(V, W(s.d + 60 * s.k, s.x, s.y)); if (q) { c.globalAlpha = 0.7; ink(c, () => { c.beginPath(); c.moveTo(q.x - 14 * u, q.y); c.lineTo(q.x - 5 * u, q.y); c.moveTo(q.x + 5 * u, q.y); c.lineTo(q.x + 14 * u, q.y); c.moveTo(q.x, q.y - 4 * u); c.lineTo(q.x, q.y + 4 * u); }, '#fff', 2); c.globalAlpha = 1; } }
  if (s.lock?.p) { const q = proj(V, s.lock.p); if (q) { const r = Math.max(22 * u, pxr(V, s.lock.p, s.lock.r * 1.3)); c.save(); c.translate(q.x, q.y); c.rotate(s.t * 3); ink(c, () => brackets(c, 0, 0, r), C.red, 2.5); c.restore(); } }
  // collision warnings
  for (const it of s.items) {
    if (it.done || it.kind !== 'rock' || !it.p) continue; const t = (it.d - s.d) / s.vel; if (t > 1.6 || t < 0) continue;
    const m = it.tall ? Math.abs(it.x - s.x) : Math.hypot(it.x - s.x, it.y - s.y); if (m > it.r + 3 * s.k) continue;
    const at = W(it.d, it.x, it.tall ? s.y : it.y), q = proj(V, at); if (!q) continue;
    const r = clamp(pxr(V, at, it.r * 1.15), 14, 120 * u); c.globalAlpha = 0.5 + 0.5 * Math.sin(s.t * 25);
    ink(c, () => shape(c, 'diamond', q.x, q.y, r), C.red, 3); c.globalAlpha = 1;
  }
  for (const b of s.bolts) if (!b.mine && !b.ally && !b.passed) {
    const k = b.t / b.T, at = W(s.d + (s.cockpit ? 20 : 0) * s.k, b.tx, b.ty), q = proj(V, at); if (!q) continue;
    timing(c, q.x, q.y, 16 * u, k, C.red, 'diamond');
  }
  if (s.chaser) { const y = h - 70 * u, x = w / 2, k = 1 - s.chaser.gap; c.globalAlpha = 0.4 + k * 0.6; for (let i = 0; i < 3; i++) if (k * 3 > i - 0.5) ink(c, () => { c.beginPath(); c.moveTo(x - 30 * u, y - i * 10 * u + 40 * u); c.lineTo(x, y - i * 10 * u + 28 * u); c.lineTo(x + 30 * u, y - i * 10 * u + 40 * u); }, C.red, 4); c.globalAlpha = 1; }
  for (const e of recent(s, 'ring', 0.35)) if (e.perfect) vignette(c, w, h, 'rgba(255,200,80,.5)', (1 - (s.t - e.t) / 0.35) * 0.6 * (V.opts.flash ?? 1));
  if (s.kick > 0.2 && (V.opts.motion ?? 1) > 0) { // speed lines at the edges
    c.strokeStyle = `rgba(255,255,255,${0.18 * s.kick})`; c.lineWidth = 1.5; c.beginPath(); const R = Math.hypot(w, h) / 2;
    for (let i = 0; i < 28; i++) { const a = i * 2.39996 + Math.floor(s.t * 20) * 0.7, r0 = R * (0.72 + ((i * 0.37) % 0.2)); c.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0); c.lineTo(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); } c.stroke();
  }
  if (s.cockpit && s.cabin) vignette(c, w, h, 'rgba(0,0,0,.6)', 0.5);
});

// ------------------------------------------------------------ aim
export const aimView = staged((S, s, g) => {
  const sc = s.scale, big = (s.S.big || 1) * Math.max(sc, s.depth / 60);
  const face = o => { o.lookAt(S.V.R.cam.position); };
  S.makers['*'] = p => {
    const it = p.data.it, kind = p.o.dress, size = Math.max(...p.size) * (p.scale || 1), o = new THREE.Group();
    const r = kind === 'target' ? Math.max(size, s.depth * 0.035) : size / 2;
    let m;
    if (kind === 'beacon') { m = new THREE.Group(); }
    else { m = prop(kind, { s: kind === 'target' ? r * 1.1 : r }); o.add(m); }
    const halo = sprite(kind === 'beacon' ? 0x60ff80 : p.color ?? 0xff5030, r * 4, 0.5); if (kind !== 'dish') o.add(halo);
    let born = 0;
    return { o, manual: true, end: () => halo.material.dispose(), up(dt) {
      born = Math.min(1, born + dt * 4); o.position.set(p.x, p.y + (kind === 'target' ? Math.sin(S.t * 3 + it.ph) * r * 0.08 : 0), p.z); face(o);
      const e = 1 + 2.7 * (born - 1) ** 3 + 1.7 * (born - 1) ** 2; o.scale.setScalar(Math.max(0.01, e) * (1 + it.flinch * 0.25));
      m.rotation.z = Math.sin(S.t * 40) * it.flinch * 0.3; if (kind === 'dish') { m.rotation.y = Math.sin(S.t * 0.7) * 0.5; }
      if (it.life !== undefined && it.life < 1.2) o.visible = Math.floor(it.life * 10) % 2 === 0;
    } };
  };
  for (const k of ['jam', 'pie']) S.makers[k] = p => { const b = p.data.shot, o = new THREE.Group(); o.add(prop(k, { s: b.size, shadow: false })); const hl = sprite(s.color, b.size * 3, 0.25); o.add(hl); return { o, end: () => hl.material.dispose(), up() { S.emit(p, { c: s.color, s0: b.size * 0.9, life: 0.3, i: 0.8 }); if (Math.random() < 0.5) S.smoke(p, { n: 1, scale: b.size * 1.5, c: 0xcccccc, life: 0.5, a: 0.3 }); } }; };
  S.on.shot = e => { if (!s.S.lob) { S.glow(e.from, s.color, 1.2 * big, 0.08); S.light(e.from, s.color, 15, 8, 0.08); } S.fovKick = -FEEL.aim.kickDeg * (s.S.big || 1) * 0.6; };
  S.on.hit = e => { S.burst(e.at, { c: [s.color, 0xffffff, 0xffc060], n: 16, scale: big, speed: 6 }); S.glow(e.at, 0xffffff, 2 * big, 0.12); if (e.it.th.isActor) S.bodyHit(e.it.th); };
  S.on.kill = e => { const z = Math.max(big, (e.size || 1) * 0.8, s.depth / 40); if (s.S.lob) { S.burst(e.at, { c: [s.color, 0xff6080, 0x800020], n: 40, scale: z, speed: 7, size: 0.18, st: 0.01, grav: 3, life: 0.9, i: 1 }); splat(e.at, z); } else { S.burst(e.at, { c: [0xffc040, 0xff6020, 0xffffff], n: 30, scale: z, speed: 8, life: 0.6 }); S.wave(e.at, 0xffc060, 2.5 * z, 0.4, false); } };
  S.on.near = e => { S.burst(e.at, { c: [0xffc040, 0xff7030], n: 24, scale: big * 1.5, speed: 7, grav: 0, life: 0.6 }); S.glow(e.at, 0xffa040, 3 * big, 0.25); };
  S.on.oops = e => { S.burst(e.at, { c: 0xffe060, n: 10, scale: big, sys: 'star', size: 0.3, st: 0, speed: 4 }); };
  S.on.whiff = e => { if (!S.space) S.burst(e.at, { c: 0xffc080, n: 6, scale: big, speed: 4 }); };
  function splat(at, z) {
    // a glob that clings where the jar burst
    const grp = S.put(new THREE.Group()); grp.position.copy(vec(at)); face(grp);
    const mat = S.own(new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.15, metalness: 0.1, emissive: s.color, emissiveIntensity: 0.15 })), geo = S.own(new THREE.IcosahedronGeometry(1, 2));
    for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(geo, mat), a = i * 2.4, d = i ? z * (0.3 + (i % 5) * 0.22) : 0, r = z * (i ? 0.12 + (i % 3) * 0.1 : 0.6); b.position.set(Math.cos(a) * d, Math.sin(a) * d, 0); b.scale.set(r, r * (i % 4 === 0 ? 1.8 : 1), r * 0.4); grp.add(b); }
    S.anim(0.25, u => grp.scale.setScalar(0.2 + u * 0.8 + Math.sin(u * 3.14) * 0.3));
  }
  S.ticks.push(() => {
    for (const b of s.lobs) if (!b.lob && !b.beam) { const u = b.t / b.T; S.bolts.put(lerp3(b.from, b.to, Math.max(0, u - 0.45)), b.p, s.color, 0.09 * big, 1.3); }
  });
});

function scope(c, w, h, s, u) {
  // periscope housing around the edge of the picture
  const m = Math.min(w, h) * 0.012, r = Math.min(w, h) * 0.1;
  const path = () => { c.beginPath(); const n = w * 0.12, d = h * 0.035; c.moveTo(m + r, m); c.lineTo(w / 2 - n, m); c.lineTo(w / 2 - n * 0.7, m + d); c.lineTo(w / 2 + n * 0.7, m + d); c.lineTo(w / 2 + n, m); c.arcTo(w - m, m, w - m, m + r, r); c.arcTo(w - m, h - m, w - m - r, h - m, r); c.lineTo(w / 2 + n, h - m); c.lineTo(w / 2 + n * 0.7, h - m - d); c.lineTo(w / 2 - n * 0.7, h - m - d); c.lineTo(w / 2 - n, h - m); c.arcTo(m, h - m, m, h - m - r, r); c.arcTo(m, m, m + r, m, r); c.closePath(); };
  c.save(); path(); c.rect(0, 0, w, h); c.fillStyle = 'rgba(4,6,14,.8)'; c.fill('evenodd');
  c.shadowColor = '#4060ff'; c.shadowBlur = 10; path(); c.strokeStyle = 'rgba(122,140,255,.8)'; c.lineWidth = 2.5 * u; c.stroke(); c.shadowBlur = 0;
  for (const y of [m * 0.9 + 2, h - m * 0.9 - 2]) for (let i = -1; i <= 1; i++) { const on = i === 0 ? s.lockK >= 1 || !s.lockS : (Math.floor(s.t * 3) + i) % 2; circle(c, w / 2 + i * 22 * u, y + (y < h / 2 ? 4 : -4), 5 * u); c.fillStyle = on ? (s.lockK >= 1 ? C.green : '#60a0ff') : '#203060'; c.shadowColor = '#4080ff'; c.shadowBlur = on ? 10 : 0; c.fill(); }
  c.shadowBlur = 0;
  for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) { c.fillStyle = i < Math.round((s.lockS ? s.lockK : 1 - clamp(s.cool, 0, 1)) * 8) ? '#ff4030' : 'rgba(255,60,40,.2)'; c.fillRect(w / 2 + sd * (w * 0.16 + i * 12 * u) - 4, m + 12 * u, 8 * u, 5 * u); }
  c.restore();
}
export const aimDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.overlay === 'scope') scope(c, w, h, s, u);
  if (s.overlay === 'visor') { vignette(c, w, h, 'rgba(0,0,0,.95)', 1); }
  if (!s.reticle) return;
  const x = sx(s.reticle.x, w), y = sy(s.reticle.y, h), A = FEEL.aim, o = s.o;
  if (o.miss) for (const it of s.list) {
    if (it.done || !it.w) continue; const q = proj(V, it.w); if (!q) continue;
    const outer = (o.near || A.nearNdc) * (g.assist ? 1.25 : 1) * h / 2, sweet = Math.min(outer, ((A.sweetNdc * g.diff.window * (g.assist ? FEEL.assistWindowK : 1)) + 0.05) * h / 2);
    const inner = (it.r || A.oopsNdc), ix = inner / 0.6 * h / 2, iy = inner * h / 2;
    c.beginPath(); c.arc(q.x, q.y, sweet, 0, TAU); c.ellipse(q.x, q.y, ix, iy, 0, 0, TAU); c.fillStyle = s.zone === 'sweet' ? 'rgba(109,255,122,.22)' : 'rgba(109,255,122,.10)'; c.fill('evenodd');
    c.setLineDash([10, 8]); c.lineDashOffset = s.t * 20; ink(c, () => circle(c, q.x, q.y, outer), 'rgba(255,201,60,.8)', 2); c.setLineDash([]);
    ink(c, () => circle(c, q.x, q.y, sweet), C.green, s.zone === 'sweet' ? 3.5 : 2);
    ink(c, () => { c.beginPath(); c.ellipse(q.x, q.y, ix, iy, 0, 0, TAU); }, C.red, 2.5);
    c.beginPath(); c.ellipse(q.x, q.y, ix, iy, 0, 0, TAU); c.fillStyle = 'rgba(255,50,40,.15)'; c.fill();
  }
  for (const it of s.list) {
    if (it.done || !it.w) continue; const q = proj(V, it.w); if (!q) continue;
    if (it.max > 1) for (let i = 0; i < it.max; i++) { shape(c, 'diamond', q.x + (i - (it.max - 1) / 2) * 12, q.y + 32, 4); c.fillStyle = i < it.hp ? C.gold : 'rgba(255,255,255,.25)'; c.fill(); }
    if (it.life !== undefined && !o.miss) ink(c, () => arc(c, q.x, q.y, 28, it.life / (o.life || 5)), it.life < 1.5 ? C.red : C.white, 2.5);
    if (it.spec.avoid) ink(c, () => shape(c, 'cross', q.x, q.y - 34, 7), C.green, 3);
  }
  // reticle dressing
  const kick = s.kick * 8 * u;
  if (s.overlay === 'scope') {
    c.strokeStyle = 'rgba(90,220,255,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, y); c.lineTo(x - 40, y); c.moveTo(x + 40, y); c.lineTo(w, y); c.moveTo(x, 0); c.lineTo(x, y - 40); c.moveTo(x, y + 40); c.lineTo(x, h);
    for (let i = -12; i <= 12; i++) if (Math.abs(i) > 2) { const l = i % 4 ? 4 : 9; c.moveTo(x + i * 24 * u, y - l); c.lineTo(x + i * 24 * u, y + l); } c.stroke();
    ink(c, () => circle(c, x, y, 34 * u + kick), s.reticle.lock ? C.green : '#7ad8ff', 2);
  } else if (kick > 0.5) { c.globalAlpha = s.kick; ink(c, () => circle(c, x, y, 18 + kick * 1.5), '#fff', 2); c.globalAlpha = 1; }
  if (s.lockS) { const r = (60 - 30 * s.lockK) * u; c.save(); c.translate(x, y); c.rotate((1 - s.lockK) * 1.6); ink(c, () => brackets(c, 0, 0, r), s.lockK >= 1 ? C.green : s.best ? C.gold : 'rgba(255,255,255,.5)', 3); c.restore(); if (s.lockK > 0) ink(c, () => arc(c, x, y, 44 * u, s.lockK), s.lockK >= 1 ? C.green : C.gold, 4); }
  if (o.miss && (s.zone === 'sweet' || s.zone === 'near')) ink(c, () => circle(c, x, y, 22 + Math.sin(s.t * 10) * 2), s.zone === 'sweet' ? C.green : C.gold, 3.5);
  if (o.miss && s.zone === 'bad') ink(c, () => shape(c, 'cross', x, y, 16), C.red, 4);
  for (const e of recent(s, 'hit', 0.25).concat(recent(s, 'near', 0.25))) { const k = (s.t - e.t) / 0.25, r0 = 10 + k * 8, r1 = r0 + 9; c.globalAlpha = 1 - k; ink(c, () => { c.beginPath(); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); } }, '#fff', 3); c.globalAlpha = 1; }
});

// ------------------------------------------------------------ fights
function fightCommon(S, s, g) {
  S.makers.snack = p => { const o = new THREE.Group(), m = prop('snack', { s: 1.5 }); m.position.y = 0.7; m.rotation.x = 0.5; const hl = sprite(0x60ff90, 1.6, 0.7); hl.position.y = 0.8; o.add(m, hl); return { o, end: () => hl.material.dispose(), up() { m.rotation.y = S.t * 3; m.position.y = 0.7 + Math.sin(S.t * 4) * 0.1; S.floor(p, 0.6, 0x60ff90, 0, 3, 0.8); } }; };
  S.on.foeHit = e => S.bodyHit(e.a, 0.6 + e.k);
  S.on.heal = () => { S.burst(g.player.chest, { c: 0x60ff90, n: 18, speed: 2.5, grav: -2, up: 1 }); S.wave({ x: g.player.x, y: g.player.y + 0.1, z: g.player.z }, 0x60ff90, 1.6); };
  S.on.ko = e => { const a = e.a; S.burst(a.head, { c: [0xffe060, 0xffffff], n: e.final ? 16 : 8, sys: 'star', size: 0.28, st: 0, speed: 3.5, grav: 3, life: 0.7, i: 1.5 }); if (e.final) { S.wave({ x: a.x, y: a.y + 0.1, z: a.z }, 0xffc040, 4, 0.6); S.fovKick = -5; } };
  S.on.drop = e => {
    let m; try { m = cast.heldProp?.(e.item); } catch { m = null; } if (!m?.isObject3D) return;
    const o = S.put(new THREE.Group()); o.add(m); o.position.copy(vec(e.at));
    const dx = e.at.x - e.from.x, dz = e.at.z - e.from.z, l = Math.hypot(dx, dz) || 1, vx = dx / l * 1.5 + (Math.random() - 0.5) * 2, vz = dz / l * 1.5 + (Math.random() - 0.5) * 2; let vy = 4.5; const fl = g.world.ground(e.at.x, e.at.z, e.at.y) + 0.05; let rest = false;
    (S.litter ||= []).push(o); if (S.litter.length > 10) S.root.remove(S.litter.shift());
    const tick = dt => { if (rest) return; vy -= 14 * dt; o.position.x += vx * dt; o.position.y += vy * dt; o.position.z += vz * dt; o.rotation.x += dt * 12; o.rotation.z += dt * 7; if (o.position.y < fl) { o.position.y = fl; if (Math.abs(vy) < 2) { rest = true; o.rotation.set(Math.PI / 2, 0, o.rotation.z); } vy *= -0.35; } };
    S.ticks.push(tick);
  };
  // dizzy stars over the fallen
  S.ticks.push(() => {
    for (const f of s.foes) {
      const a = f.a; if (a.gone) continue;
      if (!a.alive && (a.loop === 'faint' || a.loop === 'lie')) {
        f.downAt ??= S.t; if (S.t - f.downAt > 4) continue;
        const b = S.V.body(a); let hp = null; try { hp = b?.worldOf?.('head', V3()); } catch { hp = null; }
        hp ||= V3(a.x, a.y + 0.4, a.z);
        for (let i = 0; i < 3; i++) { const t = S.t * 4 + i * 2.09; const st = S.imm('star', () => sprite(0xffe060, 0.2, 1.5, starTex())); st.position.set(hp.x + Math.cos(t) * 0.3, hp.y + 0.25, hp.z + Math.sin(t) * 0.3); }
      }
    }
  });
}
export const shootView = staged((S, s, g) => {
  fightCommon(S, s, g);
  const p = g.player;
  S.on.muzzle = e => { S.glow(e.at, e.c, 0.9, 0.07, 4); S.burst(e.at, { c: e.c, n: 3, speed: 3, size: 0.05, life: 0.15 }); if (Math.random() < 0.5) S.light(e.at, e.c, 8, 7, 0.07); };
  S.on.impact = e => { const back = e.dir && { x: -e.dir.x, y: 0.3, z: -e.dir.z }; S.burst(e.at, { c: [e.c, 0xffffff, 0xffc080], n: e.wall ? 10 : 12, speed: 6, dir: back, size: 0.06 }); S.glow(e.at, e.c, e.wall ? 0.8 : 1.1, 0.12); if (e.wall) { S.smoke(e.at, { n: 1, scale: 0.5, life: 0.7, a: 0.35 }); S.light(e.at, e.c, 6, 5, 0.1); } };
  S.on.deflect = e => { S.burst(e.at, { c: [0x80ff90, 0xffffff], n: 24, speed: 7 }); S.wave(e.at, 0x80ff90, e.perfect ? 2 : 1.3, 0.35, false); S.glow(e.at, 0xa0ffb0, 1.6, 0.15); S.fovKick = e.perfect ? -3 : -1.5; };
  let pipe, guard;
  if (s.pipe) { pipe = S.put(prop('pipe', { s: 1.5 })); }
  if (s.o.reflect) guard = S.mesh(new THREE.SphereGeometry(1.1, 24, 12, Math.PI * 0.5 - 1.1, 2.2, 0.7, 1.6), shellMat(0x70ffa0, 0));
  if (guard) guard.material.side = THREE.DoubleSide;
  S.ticks.push(dt => {
    for (const b of s.bolts) {
      const mine = b.mine || b.back, L = Math.min(b.len, mine ? 3.2 : 1.8), tail = { x: b.p.x - b.dir.x * L, y: b.p.y - b.dir.y * L, z: b.p.z - b.dir.z * L };
      S.bolts.put(tail, b.p, mine ? s.color : s.foeColor, mine ? 0.13 : 0.2, mine ? 1.3 : 1.6);
      if (!mine) S.halo(b.p, s.foeColor, 0.9, 1.2);
    }
    for (const f of s.foes) if (f.a.alive && f.wind > 0 && f.aimAt) {
      const u = 1 - f.wind / f.wind0, m = f.a.rel(0.25, f.a.h * 0.72, 0.6);
      S.halo(m, s.foeColor, 0.3 + u * 0.9, 1 + u * 2);
      // sighting line: thin while tracking, solid once committed
      const lockd = f.wind <= 0.25, dx = f.aimAt.x - m.x, dy = f.aimAt.y - m.y, dz = f.aimAt.z - m.z;
      S.bolts.put(m, { x: m.x + dx * 1.3, y: m.y + dy * 1.3, z: m.z + dz * 1.3 }, s.foeColor, lockd ? 0.035 : 0.018, lockd ? 0.9 : 0.25 + u * 0.3);
    }
    if (s.tgt?.a.alive && !s.out) S.floor(s.tgt.a, 0.75, s.o.reflect ? 0x70ffa0 : 0xffc040, 0, 3, 0.9);
    if (pipe) { const k = s.guarding ? 1 : 0; S.pk = damp(S.pk || 0, k, 20, dt); const q = p.rel(0.15 - S.pk * 0.15, p.h * (0.55 + S.pk * 0.15), 0.45 + S.pk * 0.15); pipe.position.set(q.x, q.y, q.z); pipe.rotation.set(-0.5 * (1 - S.pk), p.yaw, (1 - S.pk) * 0.8, 'YXZ'); pipe.visible = p.visible; }
    if (guard) { guard.visible = S.pk > 0.05 || (s.guarding && !pipe); guard.position.set(p.x, p.y + p.h * 0.6, p.z); guard.rotation.y = p.yaw; guard.material.uniforms.uA.value = (S.pk ?? 1) * 0.45; guard.material.uniforms.uTime.value = S.t; if (!pipe) S.pk = 1; }
    if (s.rampage && !s.out) { S.floor(p, 0.9 + Math.sin(S.t * 10) * 0.08, 0xff4060, 0, 3, 0.8); if (Math.random() < 0.5 * S.k) S.emit({ x: p.x + (Math.random() - 0.5) * 0.8, y: p.y + Math.random() * 1.6, z: p.z + (Math.random() - 0.5) * 0.8 }, { c: 0xff5070, vy: 1.5, s0: 0.12, life: 0.6 }); }
  });
});
function comic(c, x, y, r, k, col) { // a wordless impact burst
  c.save(); c.translate(x, y); c.rotate(k * 0.5); c.globalAlpha = 1 - k; c.beginPath(); const n = 11; for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * TAU, q = (i % 2 ? 0.55 : 1 + ((i * 7) % 3) * 0.12) * r * (0.6 + k * 0.6); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  c.closePath(); c.lineWidth = 3; c.strokeStyle = col; c.stroke(); c.restore(); c.globalAlpha = 1;
}
const fightDraw = (c, w, h, s, g, V, u) => {
  for (const f of s.foes) {
    const a = f.a; if (!a.alive) continue; const q = proj(V, a, a.h + 0.75); if (!q) continue;
    const v = a.hp / a.maxHp; f.lag = f.lag === undefined ? v : s.t - (f.hurtT ?? -9) > 0.35 ? damp(f.lag, v, 6, 1 / 60) : f.lag;
    if (v < 1 || f === s.tgt) miniBar(c, q.x, q.y - 14, (f.role === 'heavy' ? 64 : 46) * u, v, f.role === 'heavy' ? '#ff9a40' : C.red, f.lag);
    if (f.wind > 0 && s.kind === 'brawl') { const m = proj(V, a, a.h * 0.6); if (m) timing(c, m.x, m.y, 20 * u, 1 - f.wind / f.wind0, C.red, 'diamond'); }
  }
  for (const e of recent(s, 'bop', 0.22)) { const q = proj(V, e.at); if (q) comic(c, q.x, q.y, (e.big ? 60 : 36) * u, (s.t - e.t) / 0.22, e.big ? C.gold : '#fff'); }
  if (s.o.reflect && g.player) for (const b of s.bolts) if (!b.mine && !b.back) { const d = Math.hypot(b.p.x - g.player.x, b.p.z - g.player.z), t = (d - FEEL.shoot.reflectRM) / b.v; if (t < 0.9) { const q = proj(V, b.p); if (q) timing(c, q.x, q.y, 16 * u, 1 - t / 0.9, C.green); break; } }
  if (s.counter > 0 && g.player) { const q = proj(V, g.player, g.player.h + 0.4); if (q) ink(c, () => shape(c, 'star', q.x, q.y, 12 * u + Math.sin(s.t * 20) * 2), C.gold, 3); }
  if (s.rampage && !s.out) vignette(c, w, h, 'rgba(255,40,80,.45)', 0.5 + 0.2 * Math.sin(s.t * 5));
};
export const shootDraw = overlay(fightDraw);

export const brawlView = staged((S, s, g) => {
  fightCommon(S, s, g);
  S.on.bop = e => { S.burst(e.at, { c: [0xffe080, 0xffffff], n: e.big ? 18 : 9, speed: e.big ? 7 : 5, dir: e.dir, size: 0.07 }); S.glow(e.at, 0xffe0a0, e.big ? 1.8 : 1, 0.1); if (e.big) { S.wave(e.at, 0xffd060, 1.4, 0.3, false); S.fovKick = -2.5; } };
  S.on.quake = e => { S.wave({ ...e.at, y: e.at.y + 0.1 }, 0xffc040, FEEL.brawl.specialRM * 1.2, 0.5); S.burst({ ...e.at, y: e.at.y + 1 }, { c: 0xffc040, n: 40, speed: 9 }); for (let i = 0; i < 8; i++) S.smoke({ x: e.at.x + Math.cos(i) * 1.5, y: e.at.y + 0.3, z: e.at.z + Math.sin(i) * 1.5 }, { n: 1, c: 0xb0a090, scale: 1.2 }); };
  S.ticks.push(() => {
    for (const f of s.foes) if (f.a.alive) {
      if (f.wind > 0) { const u = 1 - f.wind / f.wind0; S.floor(f.a.rel(0, 0, 0.9), 1.2, 0xff3020, u, 0, 0.7); S.halo(S.hand(f.a), 0xff4020, 0.5 + u * 0.6, 1.5); }
      else if (f.open > 0) S.floor(f.a, 0.7, 0xffc040, 0, 3, 1);
    }
    if (s.meter >= FEEL.brawl.specialNeed && g.player && !s.out) S.floor(g.player, 0.8, 0xffc040, 0, 3, 0.9);
  });
});

// ------------------------------------------------------------ duel
// A crescent swept in front of a fighter.
function crescent(S) {
  const geo = S.own(new THREE.RingGeometry(0.7, 1.5, 32, 1, -1.3, 2.6));
  return (a, i, col) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col) }, uU: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 uC; uniform float uU; varying vec2 vP; void main(){ float a=(atan(vP.y,vP.x)+1.3)/2.6; float r=(length(vP)-.7)/.8; float head=uU*1.6; float t=clamp(1.-(head-a)/.7,0.,1.)*step(a,head); float body=smoothstep(1.-t,1.,r)*smoothstep(1.,.93,r); gl_FragColor=vec4(mix(uC,vec3(1.),smoothstep(.8,1.,r)*t*.7)*body*t*2.5*(1.-uU*.6),1.); }' });
    const piv = S.put(new THREE.Group()), mesh = new THREE.Mesh(geo, m); piv.add(mesh);
    piv.position.set(a.x, a.y + a.h * 0.62, a.z); piv.rotation.set(0, a.yaw - Math.PI / 2, 0, 'YXZ');
    mesh.rotation.x = -Math.PI / 2 + [0.35, -0.5, 1.35][i % 3]; if (i % 2) mesh.scale.y = -1;
    S.anim(0.24, u => { m.uniforms.uU.value = u; piv.position.x = a.x; piv.position.z = a.z; }, () => { S.root.remove(piv); m.dispose(); });
  };
}
function knot(S, c1, c2) {
  const grp = S.put(new THREE.Group());
  [c1, c2].forEach((c, i) => { const pts = []; for (let j = 0; j <= 60; j++) { const t = j / 60, a = t * TAU * 3 + i * Math.PI, r = 0.09 * Math.sin(t * Math.PI) + 0.02; pts.push(V3(Math.cos(a) * r, (t - 0.5) * 1.1, Math.sin(a) * r)); } S.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.028, 6), glowMat(c, 4), grp); });
  const hl = S.put(sprite(0xffffff, 1.0, 0.3), grp); S.own(hl.material); return grp;
}
export const duelView = staged((S, s, g) => {
  const p = g.player, f = s.f, sweepArc = crescent(S);
  const clash = (at, k = 1) => { S.burst(at, { c: [s.pc, s.fc, 0xffffff], n: 18 * k, speed: 6 * k, size: 0.06, floor: p.y }); S.glow(at, 0xffffff, 1.6 * k, 0.14); S.light(at, s.pc, 10 * k, 8, 0.12); };
  S.on.swing = e => { if (/^saber/.test(e.a.held.R || '')) sweepArc(e.a, e.i + (e.a === f ? 1 : 0), e.c); };
  S.on.clash = e => clash(e.at, 0.8);
  S.on.hit = e => { S.bodyHit(e.a, 1); S.burst(e.at, { c: [s.pc, 0xffffff], n: e.big ? 26 : 12, speed: e.big ? 7 : 5 }); S.glow(e.at, s.pc, e.big ? 2.2 : 1.3, 0.15); if (e.big) { S.wave(e.at, s.pc, 1.8, 0.35, false); S.fovKick = -3; } };
  S.on.parry = e => { clash(e.at, e.perfect ? 2 : 1.4); S.wave(e.at, 0xffffff, e.perfect ? 3 : 2, 0.4, false); S.wave({ x: e.at.x, y: p.y + 0.08, z: e.at.z }, s.pc, 3.5, 0.5); S.fovKick = -5; };
  S.on.final = e => { clash(e.at, 2.5); S.wave({ x: e.at.x, y: p.y + 0.08, z: e.at.z }, s.pc, 6, 0.8); S.fovKick = -7; };
  S.on.zap = e => { S.burst(e.at, { c: [0x60ff70, 0xffffff], n: 24, speed: 6 }); S.light(e.at, 0x40ff60, 30, 10, 0.3); S.wave({ x: e.at.x, y: e.at.y - 0.9, z: e.at.z }, 0x40ff60, 2.2, 0.4); };
  S.on.open = e => S.burst(e.a.head, { c: 0xffe060, n: 8, sys: 'star', size: 0.25, st: 0, speed: 2.5, i: 1.5 });
  const blades = s.blades ? [p, f].map((a, i) => ({ a, pos: V3(), color: i ? s.fc : s.pc, i: 2.5, range: 5 })) : [];
  const base = S.V.R.lights; if (blades.length && !S.low) { S.V.R.setLights([...blades, ...base]); S.cleanup = () => { if (S.V.R.lights[0] === blades[0]) S.V.R.setLights(base); }; }
  S.ticks.push(() => {
    for (const b of blades) S.hand(b.a, b.pos).y += 0.4;
    if (s.out) return;
    if (s.wind > 0) {
      const u = 1 - s.wind / s.wind0, hd = S.hand(f);
      S.halo(hd, s.mc, 0.5 + u * 1.1, 1.2 + u * 1.5);
      if (s.move === 'zap' && s.zapAt) { S.floor(s.zapAt, 1.3, s.mc, u); if (Math.random() < 0.6) S.emit({ x: hd.x + (Math.random() - 0.5), y: hd.y + (Math.random() - 0.5), z: hd.z + (Math.random() - 0.5) }, { c: s.mc, s0: 0.12, life: 0.25 }); }
      else if (s.move === 'charge') S.lane(f, f.rel(0, 0, Math.min(9, Math.hypot(p.x - f.x, p.z - f.z) + 2.5)), 0.8, s.mc, u);
      else if (s.move === 'heavy') S.floor(f.rel(0, 0, 1.5), 1.6, s.mc, u);
      else S.floor(f, 0.9, s.mc, u, 0, 0.55);
    }
    if (s.open > 0) { S.floor(f, 0.95, 0xffc040, 0, 3, 1); for (let i = 0; i < 3; i++) { const t = S.t * 5 + i * 2.09; S.halo({ x: f.x + Math.cos(t) * 0.35, y: f.y + f.h + 0.15, z: f.z + Math.sin(t) * 0.35 }, 0xffd040, 0.3, 2); } }
    if (s.parry > 0) S.halo(p.rel(0, p.h * 0.65, 0.5), 0x80c0ff, 1.4, 0.6);
    if (s.lock) { const m = lerp3(p.chest, f.chest, 0.35 + s.lock.v * 0.3); S.halo(m, 0xffffff, 0.7 + Math.random() * 0.3, 1.2); S.halo(m, s.pc, 1.8, 0.5); if (Math.random() < 0.7) S.burst(m, { c: [s.pc, s.fc], n: 3, speed: 5, floor: p.y }); }
  });
});
export const duelDraw = overlay((c, w, h, s, g, V, u) => {
  const f = s.f; if (s.out || !f) return;
  if (s.wind > 0) {
    const q = proj(V, f, f.h * 0.62); if (q) { const k = 1 - s.wind / s.wind0, parry = s.answer === 'parry'; timing(c, q.x, q.y, 24 * u, k, parry ? C.gold : s.move === 'zap' ? C.green : C.red, parry ? 0 : s.move === 'zap' ? 'tri' : 'diamond'); }
  }
  if (s.open > 0) { const q = proj(V, f, f.h + 0.55); if (q) { ink(c, () => arc(c, q.x, q.y, 16 * u, s.open / s.open0), C.gold, 4); shape(c, 'star', q.x, q.y, 9 * u); c.fillStyle = C.gold; c.fill(); } }
  for (const e of recent(s, 'parry', 0.3)) if (e.perfect) vignette(c, w, h, 'rgba(255,230,160,.5)', (1 - (s.t - e.t) / 0.3) * (V.opts.flash ?? 1));
});

export const dodgeView = staged((S, s, g) => {
  S.makers.zone = p => ({ o: null, up() { const z = p.data.z, u = 1 - z.t / z.T; S.floor(z, z.r, p.color, u, 0, 0.6 + 0.4 * u); if (u > 0.6 && Math.random() < 0.3 * S.k) S.emit({ x: z.x + (Math.random() - 0.5) * z.r, y: z.y, z: z.z + (Math.random() - 0.5) * z.r }, { c: s.color, vy: 3, s0: 0.1, life: 0.4 }); } });
  S.on.blast = e => { S.burst(e.at, { c: [s.color, 0xffffff], n: 16, speed: 6, up: 3 }); S.glow(e.at, s.color, e.r * 2.5, 0.25); S.wave({ x: e.at.x, y: e.at.y - 0.2, z: e.at.z }, s.color, e.r * 1.5, 0.4); S.smoke(e.at, { n: 2, scale: 1 }); S.light(e.at, s.color, 25, 9, 0.25); if (!s.src) S.anims.push({ t: 0, life: 0.2, fn: u => S.bolts.put({ x: e.at.x, y: e.at.y + 20, z: e.at.z }, e.at, s.color, 0.5 * (1 - u), 1.5) }); };
  S.ticks.push(() => { if (s.src?.isActor && s.zones.length) { const z = s.zones[0]; S.halo(S.hand(s.src), s.color, 0.6 + (1 - z.t / z.T), 2); } });
});

export const tugView = staged((S, s, g) => {
  const at = () => g.activity?.def.at?.(g, s) || s.a?.chest;
  const pc = s.a?.held?.R === 'saber' ? 0x40ff60 : 0xffc040, fc = s.f?.held?.R === 'saber' ? 0x40ff60 : 0xff6040;
  const energy = (s.style === 'lock' || s.style === 'knot') && s.f;
  const K = energy && s.style === 'knot' ? knot(S, pc, fc) : null;
  const hide = on => { for (const a of [s.a, s.f]) { const k = S.V.body(a)?.socket?.('handR'); if (k) for (const ch of k.children) ch.visible = !on; } };
  if (energy) S.cleanup = () => hide(false);
  S.on.heave = e => { if (energy) S.burst(e.at, { c: [pc, fc, 0xffffff], n: 8, speed: 5 }); else if (s.a) S.wave({ x: s.a.x, y: s.a.y + 0.06, z: s.a.z }, 0xffc040, 1, 0.3); };
  S.on.snap = e => { S.burst(e.at, { c: [pc, fc, 0xffffff], n: 50, speed: 9, life: 0.7 }); S.wave(e.at, 0xffffff, 4, 0.5, false); S.glow(e.at, 0xffffff, 4, 0.3); S.fovKick = -6; if (K) K.visible = false; if (energy) hide(false); };
  S.ticks.push(dt => {
    if (!energy || s.out) return; const m = at(), j = () => (Math.random() - 0.5) * 0.04;
    hide(true);
    if (K) { K.position.set(m.x + j(), m.y + 0.35, m.z + j()); K.rotation.y += dt * (4 + s.kick * 10); const lo = { x: m.x, y: m.y - 0.15, z: m.z }; S.bolts.put(S.hand(s.a), lo, pc, 0.07, 1.5); S.bolts.put(S.hand(s.f), lo, fc, 0.07, 1.5); }
    else { S.bolts.put(S.hand(s.a), { x: m.x, y: m.y + 0.5, z: m.z }, pc, 0.08, 1.5); S.bolts.put(S.hand(s.f), { x: m.x, y: m.y + 0.5, z: m.z }, fc, 0.08, 1.5); }
    S.halo(m, s.surge > 0 ? 0xff4030 : 0xfff0c0, 0.8 + s.kick * 0.6 + Math.random() * 0.2, 0.8);
  });
});
export const tugDraw = overlay((c, w, h, s) => { if (s.surge > 0) vignette(c, w, h, 'rgba(255,40,30,.5)', 0.7); else if (s.warn) vignette(c, w, h, 'rgba(255,40,30,.5)', 0.3 + 0.3 * Math.sin(s.t * 25)); });
