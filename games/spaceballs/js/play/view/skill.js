// Dressing and overlays for the skill games.
import { THREE, V3, staged, addMat, shellMat, flowMat, clamp } from './kit.js';
import { LANES, overlay, ink, shape, vignette, proj } from './hud.js';

const LANE_HEX = [0xffc93c, 0x6cc8ff, 0xff7ab0];

// ------------------------------------------------------------ rhythm
export const rhythmView = staged((S, s, g) => {
  const a = s.who;
  // tapping a side of the screen plays that lane
  const cv = S.V.R.canvas;
  // a mouse click plays whichever note is due
  const down = e => { if (s.lanes < 2 || e.button === 2) return; const r = cv.getBoundingClientRect(); s.tapLane = e.pointerType === 'touch' ? clamp(Math.floor((e.clientX - r.left) / r.width * s.lanes), 0, s.lanes - 1) : -1; s.tapAt = performance.now(); };
  cv?.addEventListener('pointerdown', down, true);
  S.cleanup = () => cv?.removeEventListener('pointerdown', down, true);
  if (!a || s.o.dressing === false) return;
  const sc = clamp(a.h / 1.8, 0.4, 1.2);
  S.on.beat = e => {
    const col = LANE_HEX[e.lane], at = { x: a.x, y: a.y + 0.06, z: a.z };
    S.wave(at, col, (e.r === 'perfect' ? 1.8 : 1.2) * sc, 0.45);
    if (e.r !== 'ok') S.burst({ x: a.x, y: a.y + a.h * 0.8, z: a.z }, { c: [col, 0xffffff], n: e.r === 'perfect' ? 12 : 6, speed: 3 * sc, scale: sc, grav: 2, up: 2 });
    if (s.style === 'dance' || s.style === 'dinks') S.light({ x: a.x, y: a.y + 2 * sc, z: a.z }, col, 12, 7, 0.25);
    for (const b of s.crew.slice(0, 6)) S.wave({ x: b.x, y: b.y + 0.06, z: b.z }, col, 0.9 * sc, 0.35);
  };
  S.on.combo = () => { S.burst(a.head, { c: [0xff4060, 0xffd040, 0x40c0ff, 0x60ff80], n: 40, speed: 5, up: 3, life: 1.1, size: 0.1, st: 0, scale: sc }); };
  S.on.flub = () => S.smoke({ x: a.x, y: a.y + 0.2, z: a.z }, { n: 3, c: 0x888888, scale: 0.7 * sc });
  const stagey = s.o.lights ?? (s.style === 'dance');
  S.ticks.push(dt => {
    if (s.tapLane !== undefined && performance.now() - s.tapAt > 250) s.tapLane = undefined;
    const ph = (((s.t - s.t0) / s.beat) % 1 + 1) % 1, hot = clamp(s.combo / 10, 0, 1);
    if (!s.out) S.floor(a, (0.7 + (1 - ph) * 0.25) * sc, hot > 0.7 ? 0xffc040 : 0xffffff, 0, 3, 0.35 + hot * 0.5);
    if (stagey && !S.min) {
      // footlights fanned out behind the performer, as the camera sees it
      const e = S.V.R.cam.position, dx = a.x - e.x, dz = a.z - e.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, w = Math.min(sc * 1.5, d * 0.28), back = Math.min(1.6 * sc, d * 0.4);
      for (let i = 0; i < 3; i++) { const t = S.t * 0.8 + i * 2.1, o = (i - 1) * w + Math.sin(t) * w * 0.15; S.pillar({ x: a.x + fx * back - fz * o, y: a.y, z: a.z + fz * back + fx * o }, LANE_HEX[i], w * 0.18, w * 3.4, (0.1 + hot * 0.2 + s.flash[i] * 0.4) * S.lum); }
    }
    if (s.style === 'aisle' && Math.random() < 0.25 * S.k) S.emit({ x: a.x + (Math.random() - 0.5) * 4, y: a.y + 4, z: a.z + (Math.random() - 0.5) * 4 }, { sys: 'soft', c: 0xffc0d0, vy: -1, vx: 0.3, s0: 0.12, s1: 0.1, life: 4, a: 0.9, drag: 0 });
    // footfalls marked ahead on the route
    if (s.route && !s.out) { const D = g.activity?.def; let n = 0; for (const q of s.notes) { if (q.done || q.rest) continue; if (n++ > 5) break; const p = D.along(s, Math.min(s.route.L, s.route.per * (q.i + 1))); p.y = g.world.ground(p.x, p.z, p.y + 0.6); S.floor(p, 0.28 * sc + 0.05, LANE_HEX[q.lane], n === 1 ? 1 - clamp((q.t - s.t) / s.lead, 0, 1) : 0, 0, 0.8 - n * 0.1); } }
  });
});
export const rhythmDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out) return;
  const touch = (s.I?.device === 'touch');
  // lane guides along the bottom for touch play
  if (touch && s.lanes > 1) for (let i = 0; i < s.lanes; i++) {
    const x = w * (i + 0.5) / s.lanes; c.globalAlpha = 0.10 + s.flash[i] * 0.2; const gr = c.createLinearGradient(0, h * 0.55, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, LANES[i]); c.fillStyle = gr; c.fillRect(w * i / s.lanes + 3, h * 0.55, w / s.lanes - 6, h * 0.45); c.globalAlpha = 0.8;
    ink(c, () => shape(c, i, x, h * 0.62, 14 * u), LANES[i], 3); c.globalAlpha = 1;
  }
  // a wordless pulse beside the performer
  const a = s.who; if (a && s.o.pulse !== false) {
    const n = s.notes.find(q => !q.done && !q.rest); const q = n && proj(V, a, a.h + 0.45);
    if (q && n.t - s.t < s.beat * 1.5) { const k = 1 - clamp((n.t - s.t) / (s.beat * 1.5), 0, 1); c.globalAlpha = 0.85; const y = Math.max(60, q.y); ink(c, () => shape(c, n.lane, q.x, y, 11 * u), LANES[n.lane], 3); ink(c, () => shape(c, n.lane, q.x, y, 11 * u * (1 + (1 - k) * 2)), '#fff', 2); c.globalAlpha = 1; }
  }
  if (s.combo >= 8) { const ph = (((s.t - s.t0) / s.beat) % 1 + 1) % 1; vignette(c, w, h, 'rgba(255,190,60,.35)', (1 - ph) * 0.8 * (V.opts.flash ?? 1)); }
});

// ------------------------------------------------------------ focus
export const focusView = staged((S, s, g) => {
  const col = s.hex, a = s.who;
  const target = () => { const t = s.aimPt || s.target; if (!t) return null; if (t.isActor) return t.chest; if (t.isProp && !s.aimPt) return { x: t.x, y: t.y + (t.def?.ground ? t.size[1] * t.scale * 0.5 : 0), z: t.z }; return t; };
  const T0 = s.target, small = !!T0?.isProp && !s.lift && (!!T0.o?.item || Math.max(...T0.size) * (T0.scale || 1) < 0.6), size = T0?.isProp ? clamp(Math.max(...T0.size) * (T0.scale || 1) * 0.6, small ? 0.12 : 0.4, 400) : T0?.isActor ? 1.1 : 0.8;
  const styled = !!(s.o.style || s.o.preset || s.o.lift || s.o.target);
  // hand-held things get a glow, not a cage
  const shell = T0 && styled && !small ? S.mesh(new THREE.SphereGeometry(1, 32, 20), shellMat(col, 0)) : null;
  const rings = T0 && styled ? [0, 1, 2].map(i => S.mesh(new THREE.TorusGeometry(1, 0.015, 6, 64), addMat(col, 2, 0.8))) : [];
  let core;
  if (s.em && s.beamTo) { core = S.mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0), flowMat(col, 1, 3)); }
  const up = V3(0, 1, 0), A = V3(), B = V3();
  S.on.stage = () => { const t = target() || a?.chest; if (t) { S.wave(t, col, size * 2.2, 0.5, false); S.burst(t, { c: [col, 0xffffff], n: 24, speed: 4, scale: size, grav: 0 }); } };
  S.on.slip = () => { const t = target() || a?.chest; if (t) S.burst(t, { c: 0xff6040, n: 14, speed: 3, scale: size }); };
  S.on.done = e => { if (!e.at) return; S.wave(e.at, col, size * 4, 0.7, false); S.wave(e.at, 0xffffff, size * 2.5, 0.5, false); S.burst(e.at, { c: [col, 0xffffff], n: 50, speed: 6, scale: size, grav: 0, life: 0.9 }); S.glow(e.at, col, size * 5, 0.4); S.fovKick = -4; };
  S.ticks.push(dt => {
    const t = target(), k = s.glow * (s.out ? 0.5 : 1);
    if (small && styled && t) {
      S.halo(t, col, size * (3 + k * 2), 0.3 + k * 0.7);
      if (Math.random() < k * 0.6 * S.k + 0.05) S.emit({ x: t.x + (Math.random() - 0.5) * size * 2, y: t.y + (Math.random() - 0.5) * size * 2, z: t.z + (Math.random() - 0.5) * size * 2 }, { c: col, vy: 0.2, s0: 0.05, life: 0.5 });
    }
    if (shell && t) {
      const r = size * (1.05 + Math.sin(S.t * 5) * 0.03);
      shell.position.set(t.x, t.y, t.z); if (T0.isActor) shell.scale.set(0.8, 1.25, 0.8); else if (s.style === 'dock') shell.scale.setScalar(r); else shell.scale.set(r, T0.isProp ? Math.max(r, T0.size[1] * T0.scale * 0.62) : r, r);
      shell.material.uniforms.uA.value = (0.1 + k * 0.55) * S.lum; shell.material.uniforms.uTime.value = S.t;
      rings.forEach((m, i) => {
        m.position.set(t.x, t.y, t.z); const on = s.k * 3 > i || s.stages === 1;
        if (s.style === 'lift' || s.style === 'beam') { const u = ((S.t * 0.5 + i / 3) % 1); m.rotation.set(Math.PI / 2, 0, 0); m.position.y = (T0.y ?? t.y) + u * (T0.isActor ? 2.2 : size * 1.8); m.scale.setScalar(size * (T0.isActor ? 0.8 : 1.1)); m.material.opacity = k * Math.sin(u * Math.PI); }
        else if (s.style === 'dock') { m.lookAt(S.V.R.cam.position); m.scale.setScalar(size * (2.2 - i * 0.4 - s.k * 0.8)); m.material.opacity = 0.3 + k * 0.6; }
        else { m.rotation.set(S.t * (0.7 + i * 0.3) + i, S.t * 0.5 + i * 2, 0); m.scale.setScalar(r * (1.15 + i * 0.12)); m.material.opacity = (on ? 0.9 : 0.25) * (0.3 + k * 0.7); }
      });
      if (Math.random() < k * 0.8 * S.k + 0.05) { const d = V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(size * 1.8); S.emit({ x: t.x + d.x, y: t.y + d.y, z: t.z + d.z }, { c: col, vx: -d.x * 1.5, vy: -d.y * 1.5 + (s.style === 'lift' ? size : 0), vz: -d.z * 1.5, s0: 0.12 * size, life: 0.6, drag: 0, st: 0.05 }); }
    }
    if (s.lift && s.lift.cur > 0.02) { S.floor({ x: s.lift.th.x, y: s.lift.y, z: s.lift.th.z }, size * 1.2, col, s.k, 0, 0.5); }
    if (core) {
      const src = s.beamFrom; if (src?.isActor) S.hand(src, A); else A.set(s.em.x, s.em.y, s.em.z);
      const to = g.cam.P(s.beamTo); B.set(to.x, to.y, to.z); const L = A.distanceTo(B) || 1;
      core.position.copy(A); core.quaternion.setFromUnitVectors(up, B.clone().sub(A).normalize());
      // keep long beams from flooding a close camera
      const eye = S.V.R.cam.position, dA = eye.distanceTo(A), dB = eye.distanceTo(B);
      const w = Math.min(clamp(L * 0.012, 0.03, 6) * (s.em.scale || 1), Math.max(0.03, dB * 0.012)) * (0.4 + k) * (s.surge > 0 ? 1 + Math.random() : 1);
      core.scale.set(w, L, w); core.material.uniforms.uA.value = k * 1.1; core.material.uniforms.uTime.value = S.t; core.visible = k > 0.05;
      S.halo(A, col, Math.min(w * 14, dA * 0.3), 0.5 + k); S.halo(B, col, Math.min(w * 22, dB * 0.35), 0.4 + k);
    } else if (a && styled && s.posed) S.halo(S.hand(a), col, 0.4 + k * 0.6, 0.5 + k);
  });
});
export const focusDraw = overlay((c, w, h, s, g, V, u) => {
  if (s.out) return;
  if (s.glow > 0.3) vignette(c, w, h, s.style === 'beam' || s.style === 'dock' ? 'rgba(80,160,255,.35)' : s.style === 'dark' || s.style === 'tractor' ? 'rgba(60,255,110,.3)' : s.style === 'romance' ? 'rgba(255,110,170,.35)' : 'rgba(255,190,60,.35)', s.glow * (0.4 + s.k * 0.6));
  if (s.warn) vignette(c, w, h, 'rgba(255,50,30,.4)', 0.4 + 0.4 * Math.sin(s.t * 25));
});
