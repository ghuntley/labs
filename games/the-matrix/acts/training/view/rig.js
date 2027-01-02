// Shot lighting for this act's cutscenes. It reads the same hints as the renderer's own rig
// (gfx/README.md, "Shot lighting"): `g.cam.subject` and `g.cam.light`, plus `ch(g, { light })` for a beat.
// Where the renderer has `R.shotLight`, each set's description is handed to it while a training
// chapter runs. Otherwise a stand-in rig lights the shot.
//
// A key from well off the lens axis, on the side of the nearest practical, and a rim from behind.
// Levels are multipliers of a normally lit face; `fill` is a share of the key; angles are degrees.
//   light: false | { key, rim, fill, gain, color, rimColor, side (±1 or 'left'/'right'), angle, elevation, from: [x,y,z], at: [x,y,z], keep }
// `keep: 1` leaves the room's lamps on characters while the shot is lit.
import * as THREE from '../../../vendor/three.module.min.js';
import { eyeOf } from '../lib.js';

const BASE = { key: 1, rim: 1, fill: 0.1, gain: 1, color: '#e8eef0', rimColor: '#90c8e0', angle: 62, elevation: 26, play: 0 };
const KEY = 0.75, RIM = 0.8, FILL = 0.6;
const desc = d => (d === false ? { off: true } : typeof d === 'number' ? { gain: d } : d && typeof d === 'object' ? d : {});
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
const lying = a => /^(lie|dead|down)/.test(a.base || '');
function unknee(k, limit) {
  if (!(limit > 0)) return k;
  const t = Math.min(k / limit, 0.85); if (t <= 0.5) return k;
  const e = t - 0.5; return (0.5 + e / (1 - 2 * e)) * limit;
}
export const sharedRig = R => typeof R.shotLight === 'function';

const ours = g => !!g.reframed && g.reframed === g.chapter;

// Hand this set's description to the renderer's rig, only for this act's chapters.
function bridge(S, o) {
  const R = S.R; let gen = null, beat, gain, mine = false;
  const drop = () => { if (mine) R.shotLight(null); mine = false; gen = null; };
  S.onReset(drop); S.keep({ dispose: drop });
  S.late = (rdt, g, c) => {
    if (!ours(g)) { drop(); return; }
    if (mine && gen === g.gen && beat === c.light && gain === c.rig) return;
    gen = g.gen; beat = c.light; gain = c.rig; mine = true;
    const b = desc(beat);
    R.shotLight(b.off ? false : { wide: [1.8, 4], ...o, ...b, gain: (b.gain ?? o.gain ?? 1) * (gain ?? 1) });
  };
  return (S.rig = { shared: true, off: drop });
}

export function shotRig(S, o = {}) {
  const R = S.R;
  if (S.fb || S.tier < 1) return null;
  if (sharedRig(R)) return bridge(S, o);
  const mk = radius => R.addLight({ type: 'spot', pos: [0, -60, 0], target: [0, -61, 0], intensity: 0, range: 4, angle: 0.6, penumbra: 0.85, radius, only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, priority: 8, noDim: true, parent: S.root, beam: false, contact: false, userData: { trRig: true, shotRig: true, dynamic: true } });
  const K = mk(0.2), M = mk(0.12), F = mk(0.5), all = [K, M, F];
  const V3 = () => new THREE.Vector3(), at = V3(), f = V3(), rt = V3(), d = V3(), t = V3(), u = V3(), face = V3(), UP = new THREE.Vector3(0, 1, 0);
  let speaker = null, cuts = -1, shotS, mode, hint, beat, subj = null, group = [], spread = 0, side = 1, cfg = BASE, age = 0, ex = 0, turn = 0, on = false, held = [];
  const head = (a, out) => { const B = S.V.figure(a)?.bones; if (B?.eyeL && B.eyeR) return B.eyeL.getWorldPosition(out).lerp(B.eyeR.getWorldPosition(u), 0.5); if (B?.head) return B.head.getWorldPosition(out); return out.fromArray(eyeOf(a)); };
  const facing = (a, out) => { const B = S.V.figure(a)?.bones; return B?.head ? out.set(0, 0, 1).transformDirection(B.head.matrixWorld) : out.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); };
  const tone = a => { const c = S.V.figure(a)?.tone; return c ? clamp(Math.pow(0.32 / Math.max(0.05, lum(c)), 0.7), 0.85, 2.6) : 1; };
  const release = () => { for (const [l, was] of held) { if (was === 'twin') l.visible = true; else if (l.only === 'world') l.only = null; } held = []; };
  const claim = () => { if (held.length) return; for (const e of S.lights) { const l = e.l; if (l.userData.keep) continue; if (l.userData.twin && l.visible) { l.visible = false; held.push([l, 'twin']); } else if (!l.only) { l.only = 'world'; held.push([l, '']); } } };
  const off = () => { for (const l of all) l.intensity = 0; release(); on = false; speaker = null; };
  const centre = () => { if (cfg.at) return at.fromArray(cfg.at); if (!group.length) return head(subj, at); at.set(0, 0, 0); for (const a of group) at.add(head(a, t)); return at.multiplyScalar(1 / group.length); };
  const axes = () => { f.subVectors(at, R.camera.position).setY(0); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize(); rt.crossVectors(f, UP); };
  const measure = () => { if (subj) { facing(subj, face); turn = Math.atan2(face.dot(rt) * side, -face.dot(f)) / RAD; } };

  function choose(g) {
    const C = g.cam, cam = R.camera; subj = null; group = []; spread = 0; age = 0; on = false;
    cfg = { ...BASE, ...o, ...desc(o.zone?.(C.look, g)), ...desc(beat), ...desc(hint) };
    if (C.mode === 'follow') { if (!(cfg.play > 0) || !g.player?.visible) return; subj = g.player; }
    else if (!cfg.at) {
      const aim = V3().fromArray(C.look), dist = cam.position.distanceTo(aim), half = Math.tan(cam.fov * RAD / 2), near = [];
      let best = 1e9; subj = C.subject?.visible ? C.subject : C.s?.subject?.a || null; const named = subj;
      for (const a of g.actors.values()) {
        if (!a.visible || a.removed) continue;
        head(a, t); const depth = t.distanceTo(cam.position); if (depth > 10 || depth < 0.2) continue;
        u.copy(t).project(cam); if (u.z > 1 || Math.abs(u.x) > 1.05 || Math.abs(u.y) > 1.3) continue;
        const gap = t.distanceTo(aim), s = gap / Math.max(0.6, dist * half) - (a.speaking ? 0.5 : 0) + (lying(a) ? 0.5 : 0) + (depth < dist * 0.6 ? 0.8 : 0);
        near.push({ a, p: t.clone(), depth });
        if (!named && s < best && (gap < 1.8 || s < 1.1)) { best = s; subj = a; }
      }
      if (!subj) return;
      const me = near.find(n => n.a === subj);
      if (me && dist * half > 0.7) {
        const G = near.filter(n => n === me || (!lying(n.a) && Math.abs(n.depth - me.depth) < 2.5));
        if (G.length > 1) { t.set(0, 0, 0); for (const n of G) t.add(n.p); t.multiplyScalar(1 / G.length); spread = Math.max(...G.map(n => n.p.distanceTo(t))); if (spread > 0.4) group = G.map(n => n.a); else spread = 0; }
      }
    }
    on = true; centre(); axes();
    if (subj) facing(subj, face); else face.copy(f).negate();
    let s = cfg.side === 'left' ? -1 : cfg.side === 'right' ? 1 : typeof cfg.side === 'number' ? cfg.side : 0;
    if ((cfg.side === 'short' || cfg.side === 'broad') && Math.abs(face.dot(rt)) > 0.08) s = face.dot(rt) * (cfg.side === 'short' ? 1 : -1);
    if (!s) {
      // Take the side of the strongest nearby practical, else the side the face turns toward.
      let from = cfg.from;
      if (!from) { let w = 0; for (const e of S.lights) { if (e.only === 'chars' || !(e.l.intensity > 0) || e.l.userData.twin) continue; const q = e.l.intensity / (1 + e.l.position.distanceToSquared(at)); if (q > w) { w = q; from = e.l.position.toArray(); } } }
      if (from) { s = d.fromArray(from).sub(at).setY(0).normalize().dot(rt); if (Math.abs(s) < 0.3) s = 0; }
      if (!s) { s = face.dot(rt); if (Math.abs(s) < 0.12) s = t.copy(at).project(cam).x > 0.05 ? -1 : 1; }
    }
    side = s >= 0 ? 1 : -1; measure();
  }
  const toward = (a, e, s) => { a *= RAD; e *= RAD; return d.copy(f).multiplyScalar(-Math.cos(a)).addScaledVector(rt, Math.sin(a) * s).multiplyScalar(Math.cos(e)).setY(Math.sin(e)); };
  const put = (l, dir, dist, k, col, cone, spec, decay) => {
    if (!(k > 0)) { l.intensity = 0; return; }
    l.position.copy(at).addScaledVector(dir, dist); l.target.position.copy(at); l.target.position.y -= 0.12 + spread * 0.2;
    const range = dist + 1.6 + spread * 1.5, w = (1 - (dist / range) ** 4) ** 2;
    l.color.set(col); l.distance = range; l.angle = Math.min(1.3, cone); l.decay = decay; l.specular = spec;
    l.intensity = unknee(k, R.charLimits?.light) * Math.PI * dist ** decay / ex / w / Math.max(0.3, lum(l.color)); l.fade = 1;
  };
  S.onReset(() => { off(); cuts = -1; });
  S.late = (rdt, g, c) => {
    const C = g.cam;
    if (!ours(g) || C.light === false || C.light?.off || (c.light === false && !C.light)) { if (on || held.length) off(); cuts = -1; return; }
    // Someone who walks into a held shot and speaks joins it.
    const voice = g.line?.actorRef || null, joins = voice && voice !== speaker && !C.subject && voice !== subj && !group.includes(voice) && voice.visible;
    if (voice) speaker = voice;
    const fresh = joins || C.cuts !== cuts || C.s !== shotS || C.mode !== mode || C.light !== hint || c.light !== beat || (subj && (subj.removed || !subj.visible));
    age += rdt;
    if (fresh || (!on && age > 0.3)) { cuts = C.cuts; shotS = C.s; mode = C.mode; hint = C.light; beat = c.light; choose(g); }
    if (!on) { off(); return; }
    centre(); axes();
    const play = C.mode === 'follow';
    if (!(cfg.keep >= 1) && !play) claim(); else release();
    if (age < 0.5) measure();
    const steady = Math.max(0.05, R.steadyExposure || 1), live = clamp(R.exposure || steady, steady / 6, steady * 6), want = steady * Math.pow(live / steady, 0.9);
    ex = fresh || !ex || !rdt || R.capture ? want : ex + (want - ex) * Math.min(1, rdt * 5);
    const fl = cfg.flicker === 'candle' ? 1 - 0.05 * (S.V.settings?.flash ?? 1) * (0.5 + 0.5 * Math.sin(S.t * 9.1) * Math.sin(S.t * 5.3 + 1)) : 1;
    const gain = (play ? cfg.play : 1) * (c.rig ?? 1) * cfg.gain * fl, tk = !subj ? 1 : group.length ? Math.max(group.reduce((s, a) => s + tone(a), 0) / group.length, 0.85 * Math.max(...group.map(tone))) : tone(subj);
    const dist = 1.6 + Math.min(spread, 1.5) * 1.2, cone = Math.atan((0.8 + spread) / dist) + 0.1, decay = group.length ? 1 : 1.5, flat = subj && !group.length && lying(subj);
    let ang = cfg.angle, el = cfg.elevation;
    if (group.length) { ang = Math.min(ang, 50); el = Math.min(el, 24); }
    else if (subj && !flat && Math.abs(turn) < 120) ang = clamp(ang + turn * 0.5, 38, 110);
    let dir = toward(ang, el, side);
    // Someone lying down is keyed from above and across the face, on the side away from the lens.
    if (flat) { facing(subj, face); dir = d.copy(face).setY(0).normalize().multiplyScalar(0.7).addScaledVector(f, 0.15).addScaledVector(UP, 0.8).normalize(); }
    const k = cfg.key * KEY * gain * (flat ? 0.9 : 1);
    put(K, dir, dist, k * tk, cfg.color, cone, 0.45, decay);
    put(M, toward(148, 32, -side), dist, cfg.rim * RIM * gain * Math.sqrt(tk), cfg.rimColor, cone, 0.8, decay);
    put(F, toward(40, 5, -side), dist, play ? 0 : cfg.fill * FILL * k * tk, cfg.rimColor, cone + 0.2, 0, decay);
  };
  return (S.rig = { get subj() { return subj; }, off });
}
