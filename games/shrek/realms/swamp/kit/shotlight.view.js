// Stand-in lighting for staged shots, for sets that ask for it with look.shotLight.
// A key and a rim light are placed round the subject of each shot, taking their side and colour from the
// nearest lamp of the set. It reads the same `light` description as the renderer and steps aside once the
// renderer lights shots itself.
import * as THREE from '../../../vendor/three.module.min.js';

// [angle off the lens, elevation, key, rim] in degrees and shares of the set's level.
export const PRESETS = {
  auto: [62, 25, 1, 0.8], three: [50, 28, 1, 0.9], side: [85, 15, 1.15, 0.7], back: [140, 30, 1.3, 1.2], front: [12, 15, 0.8, 0.4],
  top: [40, 72, 1.2, 0.5], under: [40, -35, 1.2, 0.6], soft: [40, 25, 0.85, 0.5], hard: [70, 30, 1.35, 1], silhouette: [165, 20, 1.6, 1.4],
  natural: [55, 25, 0.4, 0.4], candle: [60, -12, 1.1, 0.6],
};
const WARM = { candle: '#ffa048', under: '#ff8a40' };

// Whether the renderer handles per-shot light on its own.
export const native = R => !!(R.shotLight || R.shotLights || R.tune?.on?.shotLight !== undefined || R.look?.shotLight !== undefined || /\bshot\b/.test(String(R.render)));

// o: { level, color, rimColor, rim, play, flicker, reach, dist, shadow, moods: { name: { level, color, ... } } }
// g.cue('shotLight', { mood } | { ...o }) changes it mid-scene.
export function shotLight(K, o = {}) {
  const { R, q } = K;
  if (q.level < 1 || !R.beforeRender || native(R)) return null;
  const home = { ...o }; o = { ...o };
  const mk = (x = {}) => K.keep(R.addLight({ type: 'point', pos: [0, -50, 0], intensity: 0, range: 6, dynamic: true, priority: 50, halo: 0, flicker: o.flicker || 0, shot: true, ...x }));
  // On high the key can be a spotlight that casts shadows.
  const key = mk(o.shadow && q.level >= 3 ? { type: 'spot', target: [0, -51, 0], angle: 0.75, penumbra: 0.6, shadow: true } : {}), rim = q.level >= 2 ? mk() : null;
  const C = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), col = new THREE.Color(), rcol = new THREE.Color();
  let take = -1, side = 1, w = 0, src = null;
  const base = new THREE.Color(o.color || '#ffb070'), edge = new THREE.Color(o.rimColor || o.color || '#ffb070');
  const tune = (x = {}) => {
    Object.assign(o, home, x.mood ? home.moods?.[x.mood] : x);
    base.set(o.color || '#ffb070'); edge.set(o.rimColor || o.color || '#ffb070'); take = -1;
  };
  let gen = K.g?.gen;
  const fresh = () => { const n = K.g?.gen; if (n !== gen) { gen = n; tune(); } };
  if (K.hooks) K.hooks.shotLight = x => { fresh(); tune(x); };
  K.tick?.(fresh);
  const flick = (l, v) => { const e = l.userData.gfx; if (e) e.flicker = v; };

  // The lamp that most plausibly lights this spot.
  const motive = at => {
    let best = null, bs = 0;
    for (const e of R.lights?.list || []) {
      if (e.d.shot || !e.l.visible || e.l.intensity <= 0 || e.d.motive === false) continue;
      e.l.getWorldPosition(P); const d2 = P.distanceToSquared(at); if (d2 > (o.reach || 12) ** 2 || d2 < 0.04) continue;
      const s = e.l.intensity / (1 + d2); if (s > bs) { bs = s; best = { p: P.clone(), c: e.l.color.clone() }; }
    }
    return best;
  };
  const place = (l, ang, el, d, power, c) => {
    const a = ang * Math.PI / 180, e = el * Math.PI / 180;
    D.copy(F).multiplyScalar(Math.cos(a)).addScaledVector(S, Math.sin(a)).multiplyScalar(Math.cos(e)); D.y = Math.sin(e);
    l.position.copy(C).addScaledVector(D, d); l.distance = d * 2.6; l.intensity = power * d * d; l.color.copy(c);
    if (l.isSpotLight) { l.target.position.copy(C); l.target.updateMatrixWorld(); }
  };
  const off = R.beforeRender(f => {
    const sh = f.shot, L = sh?.light, who = sh?.subjects || [];
    const staged = sh && (sh.mode === 'shot' || sh.mode === 'drive' || sh.mode === 'stroll' || (sh.mode === 'lens' && L !== undefined) || (sh.mode === 'follow' && o.play));
    const on = staged && L !== false && who.length && who[0].headSize < 2;
    const dt = f.rdt ?? f.dt ?? 0;
    w = f.cut || !dt ? (on ? 1 : 0) : Math.min(1, Math.max(0, w + (on ? 3 : -3) * dt));
    if (!on && w <= 0) { key.intensity = 0; if (rim) rim.intensity = 0; return; }
    if (!on) { key.intensity *= 0.8; if (rim) rim.intensity *= 0.8; return; }
    const desc = typeof L === 'string' ? { preset: L } : L || {}, [a0, e0, k0, r0] = PRESETS[desc.preset] || PRESETS.auto;
    const A = who.slice(0, 3); C.set(0, 0, 0); let hs = 0;
    for (const a of A) { C.x += a.eye[0] / A.length; C.y += a.eye[1] / A.length; C.z += a.eye[2] / A.length; hs = Math.max(hs, a.headSize); }
    let spread = 0; for (const a of A) spread = Math.max(spread, Math.hypot(a.eye[0] - C.x, a.eye[2] - C.z));
    C.y -= hs * 0.4;
    F.subVectors(R.camera.position, C); F.y = 0; if (F.lengthSq() < 1e-6) F.set(0, 0, 1); F.normalize();
    S.set(F.z, 0, -F.x);   // screen right
    const from = desc.from ? P.fromArray(desc.from).clone() : null;
    if (sh.take !== take || f.cut) {
      take = sh.take; src = motive(C);
      const m = from || src?.p; side = m ? (D.subVectors(m, C).dot(S) >= 0 ? 1 : -1) : -1;
    }
    if (desc.side) side = desc.side === 'right' ? 1 : -1;
    let ang = desc.angle ?? a0, el = desc.elevation ?? e0;
    if (from && desc.angle === undefined) { D.subVectors(from, C); const h = Math.hypot(D.x, D.z) || 1; ang = Math.min(110, Math.max(30, Math.acos(Math.max(-1, Math.min(1, (D.x * F.x + D.z * F.z) / h))) * 57.3)); if (desc.elevation === undefined) el = Math.max(-35, Math.min(50, Math.atan2(D.y, h) * 57.3)); }
    const d = Math.max(1.2, hs * 4.5 + spread * 1.2) * (o.dist || 1);
    const wide = /wide|full/.test(sh.kind) ? 0.7 : 1, play = sh.mode === 'follow' ? o.play : 1;
    const lvl = (o.level ?? 1.6) * 2 ** (desc.ev || 0) * (desc.strength ?? 1) * w * wide * play;
    if (desc.color !== undefined) col.set(desc.color); else if (WARM[desc.preset]) col.set(WARM[desc.preset]); else { col.copy(base); if (src) col.lerp(src.c, 0.5); }
    place(key, ang * side, el, d, lvl * k0 * (desc.key ?? 1), col);
    // In a crowd the shadows of bystanders would black out the faces the shot is about.
    if (key.isSpotLight) key.userData.gfx.d.shadow = desc.shadow ?? spread < 0.6;
    if (home.flicker || home.moods) flick(key, desc.flicker ?? o.flicker ?? 0);
    if (rim) { rcol.copy(edge); if (desc.rimColor !== undefined) rcol.set(desc.rimColor); place(rim, -side * 135, 35, d, lvl * r0 * (desc.rim ?? 1) * (o.rim ?? 0.8), rcol); }
  });
  K.keep({ remove: off });
  return { key, rim, o };
}
