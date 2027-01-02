// Takes over from the per-act portrait rigs of the first release (acts/awakening/view/rig.js,
// acts/betrayal/view/rig.js, acts/finale/view/portrait.js). Those rigs keep running unseen; what
// they would have lit this frame tells the shared rig whom to light, from which side, in which
// colour and how strongly, so that each act's staging carries over.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const V3 = () => new THREE.Vector3();

// Which of the old rigs a light belongs to.
export function legacyKind(l) {
  const d = l.desc || {};
  if (d.shotRig !== undefined || l.userData?.shotRig !== undefined) return null;
  if (d.type !== 'spot' || !Array.isArray(d.pos) || d.intensity !== 0 || d.volumetric !== 0) return null;
  if (d.priority === 4 && d.pos[1] === -500 && d.only === 'chars') return 'awakening';
  if (d.priority === 8 && d.pos[1] === -50 && d.noDim && d.beam === false) return 'betrayal';
  return null;
}

// A level relative to what that rig usually gave, drawn toward 1 so that staging shows without
// undoing the shared rig's balance.
export const relative = (v, usual, most = 1.5) => (v > 0 ? clamp(Math.pow(v / usual, TUNE.handoverFollow), 1 / most, most) : 0);

// Undoes the lift those rigs gave their lamps against the limit on characters.
function knee(k, limit) {
  if (!(limit > 0) || k <= limit * 0.5) return k;
  const e = k / limit - 0.5; return (0.5 + e / (1 + 2 * e)) * limit;
}

const lamp = () => ({ at: V3(), dir: V3(), level: 0, color: [1, 1, 1], dist: 1, width: 1, spec: 0.5 });
function read(l, out, ex, kind, limit) {
  l.getWorldPosition(out.dir); l.target.getWorldPosition(out.at);
  out.dir.sub(out.at); const d = Math.max(out.dir.length(), 0.05); out.dir.divideScalar(d); out.dist = d;
  out.width = Math.tan(clamp(l.angle - 0.1, 0.05, 1.3)) * d; out.spec = l.specular ?? 0.5;
  out.color[0] = l.color.r; out.color[1] = l.color.g; out.color[2] = l.color.b;
  if (kind === 'awakening') out.level = (l.intensity * ex) / (2.2 * d * d);
  else {
    const w = (1 - (d / Math.max(l.distance, d)) ** 4) ** 2;
    const k = ((l.intensity * ex * w) / (Math.PI * Math.pow(d, l.decay))) * Math.max(0.3, lum(l.color.r, l.color.g, l.color.b));
    out.level = l.only === 'chars' ? knee(k, limit) : k;
  }
  return out;
}

export function createHandover(R, lights) {
  const G = { kind: null, on: false, off: false, owns: false, strength: 1, key: lamp(), rim: lamp(), second: lamp(), pool: lamp(), hasRim: false, hasSecond: false, hasPool: false, keyK: 1, rimK: 1, subject: null, part: null, fixedSide: false, fixedAngle: false, keep: undefined, reach: undefined, fill: 0, play: false, tone: true, group: false, spec: undefined, skin: undefined, gain: 1, playK: 0, width: 0, exact: false };
  const fresh = { on: false, off: false, strength: 1, hasRim: false, hasSecond: false, hasPool: false, keyK: 1, rimK: 1, subject: null, part: null, fixedSide: false, fixedAngle: false, keep: undefined, reach: undefined, fill: 0, tone: false, group: false, spec: undefined, skin: undefined, gain: 1, playK: 0, width: 0, exact: false };
  const list = [];
  let U = null, Ufor = null;

  function finaleU(cands) {
    if (U && !Ufor?.disposed) return U;
    U = null;
    for (const c of cands) {
      for (const m of c.fig.mats || []) {
        const u = m.userData?.kind && R.renderer?.properties?.get(m)?.uniforms;
        if (u?.finP0) { U = u; Ufor = c.fig; return U; }
      }
    }
    return null;
  }

  // Returns the guide for this frame, or null when no old rig is about.
  function guide(g, cands) {
    list.length = 0; let kind = null;
    for (const l of lights.list) {
      const k = l.legacyKind === undefined ? (l.legacyKind = legacyKind(l)) : l.legacyKind; if (!k) continue;
      // a rig that roams yields to one that belongs to the set
      if (kind && k !== kind) { if (k !== 'betrayal') continue; list.length = 0; }
      kind = k; list.push(l);
    }
    const F = g?.fin && g.fin.gen === g.gen && g.finLit ? g.fin : null;
    if (F) kind = 'finale';
    if (!kind) return null;
    Object.assign(G, fresh, { kind, owns: kind !== 'awakening', play: g?.cam?.mode === 'follow' });
    const ex = Math.max(0.05, R.exposure || 1), limit = R.charLimits?.light || 0, T = TUNE;

    if (kind === 'finale') {
      const over = F.lit && F.lit.s === g.cam.s ? F.lit : null;
      if (F.light === false || over?.off === true) { G.off = true; return G; }
      const u = finaleU(cands); if (!u) { G.owns = false; return G; }
      const p0 = u.finP0.value, p1 = u.finP1.value, p2 = u.finP2.value, p3 = u.finP3.value, p4 = u.finP4.value;
      if (!(p0.w > 0.01)) return G;
      const o = { ...(F.light || {}), ...(over || {}) };
      const steady = R.steadyExposure > 0 ? R.steadyExposure : ex, e = ex * 0.75 + steady * 0.25;
      G.on = true; G.strength = clamp(p0.w, 0, 1); G.subject = over?.on || null;
      G.key.at.set(p0.x, p0.y, p0.z); G.key.dir.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z).normalize(); G.key.dist = p1.w;
      G.key.color[0] = p2.x; G.key.color[1] = p2.y; G.key.color[2] = p2.z; G.key.level = lum(p2.x, p2.y, p2.z) * e;
      G.rim.dir.set(p3.x, p3.y, p3.z); G.rim.color[0] = p4.x; G.rim.color[1] = p4.y; G.rim.color[2] = p4.z; G.rim.level = lum(p4.x, p4.y, p4.z) * e; G.hasRim = G.rim.level > 0;
      G.keyK = relative(G.key.level, T.handoverFinale[0]) * T.handoverFinaleGain; G.rimK = relative(G.rim.level, T.handoverFinale[1]);
      G.fixedSide = o.side !== undefined; G.fixedAngle = o.angle !== undefined || o.up !== undefined;
      if (o.keep !== undefined) G.keep = o.keep;
      if (o.reach !== undefined) G.reach = o.reach;
      return G;
    }

    const [K, M] = list;
    const lit = l => l && l.visible && l.intensity > 0;
    if (kind === 'awakening') {
      const s = g?.cam?.mode === 'custom' ? g.cam.custom?.cine : null, A = g?.awk && g.awk.gen === g.gen ? g.awk : null;
      const one = s ? s.light : A?.lit, o = { ...(A?.mood || {}), ...(one || {}) };
      if (one === false || o.off) { G.off = true; return G; }
      if (!lit(K) && !lit(M)) return G;
      // light thrown on the set as well stays with its owner
      if (K && !K.only) { G.owns = true; G.off = 'defer'; return G; }
      G.subject = s ? s.a : one?.who ? g.actor?.(one.who) : null;
      const part = s ? s.part : one?.part;
      if (part && part !== 'eyes' && part !== 'mouth') G.part = part;
      G.fixedSide = o.side !== undefined || !!o.from; G.fixedAngle = o.ang !== undefined || o.el !== undefined || !!o.from;
      if (o.spec !== undefined) G.spec = clamp(o.spec * 2, 0.4, 1.3);
      // how that act seated faces in the room's light
      const fc = o.faces || A?.faces;
      if (fc) {
        if (fc.level > 0) G.gain = clamp(fc.level, 0.6, 1.5);
        if (fc.balance !== undefined) G.skin = { color: clamp(T.shotSkinColor + (1 - fc.balance) * 0.6, 0, 1) };
      }
      if (lit(K)) read(K, G.key, ex, kind); else { read(M, G.key, ex, kind); G.key.level = 0; }
      if (lit(M)) { read(M, G.rim, ex, kind); G.hasRim = true; }
      G.keyK = G.key.level > 0 ? relative(G.key.level, T.handoverAwakening[0]) : 0.5;
      G.rimK = G.hasRim ? relative(G.rim.level, T.handoverAwakening[1]) : 0.3;
      // that rig only added to the scene's light; a weak key meant the scene carried the shot
      G.strength = clamp(0.55 + Math.max(G.key.level, G.hasRim ? G.rim.level * 0.5 : 0) * 0.9, 0.6, 1);
      G.on = true;
      return G;
    }

    // betrayal
    const B = g?.btr, one = B?.shot && B.shot.cut === g.cam.cuts ? B.shot.o : null;
    if (B?.rig === false || B?.light === false || one === false) { G.off = true; return G; }
    if (!lit(K)) return G;
    const o = { ...(B?.light || {}), ...(one || {}) };
    G.subject = o.who ? g.actor?.(o.who) : null;
    // that rig was tuned shot by shot and already follows the face, so its placement is kept
    G.fixedSide = true; G.fixedAngle = true; G.exact = !G.play; G.tone = true;
    read(K, G.key, ex, kind, limit);
    // that rig lit a group with a flatter falloff and a wider cone
    G.group = K.decay === 1;
    G.key.at.y += G.group ? 0.12 + Math.max(0, G.key.width - 0.8) * 0.2 : 0.12;
    if (!G.group) { G.width = G.key.width; G.spec = clamp(G.key.spec * 1.6, 0.4, 1.4); }
    if (o.own === false) G.keep = 1;
    if (typeof o.play === 'number') G.playK = clamp(o.play * 1.25, 0, 1);
    if (lit(M)) { read(M, G.rim, ex, kind, limit); G.hasRim = true; }
    for (let i = 2; i < list.length; i++) {
      const l = list[i]; if (!lit(l)) continue;
      if (l.only === 'world') { read(l, G.pool, ex, kind, limit); G.hasPool = true; }
      else if (l.desc.radius >= 0.5) G.fill = read(l, lamp(), ex, kind, limit).level / Math.max(G.key.level, 1e-3);
      else { read(l, G.second, ex, kind, limit); G.second.at.y += 0.12; G.hasSecond = true; }
    }
    G.keyK = relative(G.key.level, T.handoverBetrayal[0], 1.8); G.rimK = G.hasRim ? relative(G.rim.level, T.handoverBetrayal[1], 1.8) : 0;
    G.on = true;
    return G;
  }
  function silence() { if (U?.finP0?.value) U.finP0.value.w = 0; }
  return { guide, silence, clear() { U = Ufor = null; } };
}
