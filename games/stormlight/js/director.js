// Blocks conversations and films them. Bodies on stage are moved for the scene
// only; the simulation keeps its own positions.
import * as THREE from './three.js';
import { Sight, SOLID, LEAF } from '../core/sight.js';
import { gather, spacing, addressees, coverage, SHOTS, BLOCK, isSelf } from '../core/stage.js';
import { guessMood, isThought } from '../core/mood.js';
import { clamp, angDiff, dist, hash } from '../core/util.js';

export const CAM = {
  clearM: 0.35, faceM: 0.16, pushPerSec: 0.012, pushMax: 0.1, driftRad: 0.012, driftMaxRad: 0.1, swayM: 0.006,
  turnRate: 3.2, longLineSec: 6.5, cutInAt: 0.5, followPadM: 0.3, followMinM: 1.0, minShotM: 0.9,
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------ sight lines
/** The occupancy of a built world, gathered the first time it is needed. */
export function sightOf(W) {
  if (!W) return null; if (W.sight !== undefined) return W.sight;
  const L = W.L; if (L.def?.sky && !W.blocks) return (W.sight = null);
  const S = (W.sight = new Sight(Math.min(L.hx, 60) + 10, Math.min(L.hz, 60) + 10)), m4 = new THREE.Matrix4(), mm = new THREE.Matrix4();
  W.root.updateMatrixWorld(true);
  W.root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !o.visible) return;
    const mat = o.material, g = o.geometry, P = g?.attributes?.position; if (!mat || !P || Array.isArray(mat)) return;
    if (mat.transparent || mat.isShaderMaterial || mat.isMeshBasicMaterial || mat.userData.o?.far || mat.visible === false) return;
    const kind = mat.userData.o?.cards || mat.alphaTest > 0 ? LEAF : SOLID;
    if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox;
    const pos = P.array.length === P.count * 3 && !P.isInterleavedBufferAttribute ? P.array : Float32Array.from({ length: P.count * 3 }, (_, i) => P.getComponent(i / 3 | 0, i % 3)), idx = g.index?.array;
    if (o.isInstancedMesh) {
      const tall = bb.max.y - bb.min.y, rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); mm.multiplyMatrices(o.matrixWorld, m4); const e = mm.elements, s = Math.hypot(e[4], e[5], e[6]);
        if (tall * s < 0.9 || Math.abs(e[12]) > -S.x0 + rad * s || Math.abs(e[14]) > -S.z0 + rad * s) continue;
        S.add(pos, idx, Float32Array.from(e), kind);
      }
    } else {
      const e = o.matrixWorld.elements, id = e[0] === 1 && e[5] === 1 && e[10] === 1 && !e[12] && !e[13] && !e[14];
      if (id && bb.max.y < 0.5) return;
      S.add(pos, idx, id ? null : Float32Array.from(e), kind);
    }
  });
  return S;
}

/** How far the follow camera may go before scenery hides the hero. */
export function followRoom(W, o, dir, d) {
  const S = sightOf(W); if (!S) return d;
  // thin poles slipping past are let through; walls and trunks pull the camera in
  const rx = -dir.z, rz = dir.x, l = Math.hypot(rx, rz) || 1, q = { x: 0, y: o.y, z: 0 };
  const c = S.cast(o, dir, d, SOLID, 0.4); if (c >= d) return d;
  let hits = 0;
  for (const s of [-0.45, 0.45]) { q.x = o.x + (rx / l) * s; q.z = o.z + (rz / l) * s; if (S.cast(q, dir, Math.min(d, c + 1), SOLID, 0.4) < Math.min(d, c + 1)) hits++; }
  if (hits === 0) { const e = { x: o.x + dir.x * d, y: o.y + dir.y * d, z: o.z + dir.z * d }; if (!S.crowd(e.x, e.y, e.z, 0.3, SOLID)) return d; }
  return Math.max(CAM.followMinM, c - CAM.followPadM);
}

// ------------------------------------------------------------ blocking
const nameOf = b => b.guest || (b.a?.hero ? b.a.pov : b.a?.name);
const person = b => b && b.fig && !b.small && !b.hover && b.height < 2.6;

/** Sets the scene for the conversation now open. Called after guests arrive. */
export function block(view) {
  const m = view.m, u = m.ui, p = m.w.p, hb = view.bodies.get(p), D = view.scene;
  if (m.phase !== 'talk' || !u || u.clue || m.isArena || !hb || p.mode !== 'ground' || !['lines', 'choice', 'debate'].includes(u.kind)) { if (D && (m.phase !== 'talk' || u?.kind === 'game' || u?.kind === 'hold')) release(view); return; }
  if (D && D.u === u && D.hb === hb) return;
  const lines = u.kind === 'lines' ? u.lines : [[u.who || m.beat?.npc || '', '']];
  const from = u.kind === 'lines' && m.g?.stage !== 'after' ? u.lead || 0 : 0;
  const canon = n => (n && isSelf(n, p.pov) ? p.pov : n);
  const L = lines.map(([w, t], i) => [i < from ? '' : canon(w), t]);
  const cast = new Map([[p.pov, hb]]), count = {};
  for (const [w] of L) { if (!w || w === p.pov) continue; count[w] = (count[w] || 0) + 1; if (!cast.has(w)) { const b = view.bodyOf(w); if (b && b !== view.comp && b !== hb) cast.set(w, b); } }
  for (const a of [m.g?.host, m.g?.npc, m.g?.runner, m.g?.ward]) { const b = a && !a.extra && !a.dead && !a.hidden && dist(a, p) < 9 && view.bodies.get(a); if (b && b.look && a.look !== 'ward' && !cast.has(a.name)) { cast.set(a.name, b); count[a.name] ||= 0.5; } }
  if (view.guests) for (const [n, b] of view.guests) if (!cast.has(n)) { cast.set(n, b); count[n] ||= 0.1; }
  const keep = D && D.beat === m.i && D.hb === hb && [...cast.values()].every(b => D.marks.has(b) || !person(b));
  const S = sightOf(view.W), seed = hash(`${m.ch?.id}:${m.i}`);
  const scene = { u, hb, beat: m.i, cast, lines: L, seed, marks: keep ? D.marks : new Map(), prev: keep ? D.prev : [], seen: keep ? D.seen : new Set(), side: keep ? D.side : 0, axis: keep ? D.axis : null, c: D?.c, open: D?.open, fresh: !keep };
  scene.to = addressees(L, p.pov, n => cast.has(n));
  if (!keep) {
    const who = [...cast.entries()].filter(([n, b]) => b !== hb && person(b) && !b.a?.pose && !b.a?.dead && !(b.a?.y > 0.3) && (b.guest || (b.a?.npc && Math.hypot(b.a.vx, b.a.vz) < 0.5))).sort((a, b) => count[b[0]] - count[a[0]]).slice(0, 5).map(e => e[1]);
    const moving = new Set(who), taken = [...view.bodies.values()].filter(b => b !== hb && !moving.has(b) && !b.small && !b.a.dead && dist(b.a, p) < 6).map(b => b.a);
    const lead = who.find(b => !b.guest), yaw = lead ? Math.atan2(lead.a.x - p.x, lead.a.z - p.z) : p.yaw;
    const G = gather(m.w.L, p, who.length, { yaw, gap: spacing(L), seed, taken, ok: (x, z) => !S || (S.open(x, z) && S.cast({ x: p.x, y: 1.4, z: p.z }, dirTo(p, x, z), Math.hypot(x - p.x, z - p.z)) >= Math.hypot(x - p.x, z - p.z)) });
    scene.c = G.c; scene.open = G.open;
    who.forEach((b, i) => { const q = G.at[i]; scene.marks.set(b, { x: q.x, z: q.z, yaw: q.yaw, home: q.yaw }); });
    if (who.length) { const q = G.at[0], y = Math.atan2(q.x - p.x, q.z - p.z), yc = Math.atan2(G.c.x - p.x, G.c.z - p.z), h = y + angDiff(y, yc) * 0.5; scene.marks.set(hb, { x: p.x, z: p.z, yaw: h + clamp(angDiff(h, G.open), -1.6, 1.6) * 0.15, home: h }); }
    // small folk hover beside the group
    for (const b of cast.values()) if (b.guest && !scene.marks.has(b) && b.small) { const a = G.open + 2.2; b.pos.set(p.x + Math.sin(a) * 1.3, 0, p.z + Math.cos(a) * 1.3); }
    for (const [b, q] of scene.marks) {
      b.mark = q; b.yaw = q.yaw; b.pos.x = q.x; b.pos.z = q.z; if (b.a) b.markOf = { x: b.a.x, z: b.a.z };
      b.root.position.set(q.x, (b.a?.y || 0) + (view.W?.floor(q.x, q.z) || 0), q.z); b.root.rotation.y = q.yaw;
    }
    if (who.length) { const q = G.at[0]; scene.axis = Math.atan2(q.x - p.x, q.z - p.z); scene.side = angDiff(scene.axis, G.open) >= 0 ? 1 : -1; }
  }
  view.scene = scene;
}
const dirTo = (p, x, z) => { const d = Math.hypot(x - p.x, z - p.z) || 1; return { x: (x - p.x) / d, y: 0, z: (z - p.z) / d }; };

export function release(view) {
  const D = view.scene; if (!D) return; view.scene = null;
  for (const b of D.marks.keys()) { if (b === D.hb) b.mark = null; else if (b.mark) b.mark.held = true; }
}

/** Where a body stands and faces this frame, given where the simulation has it. */
export function stand(view, b, a, dt) {
  const q = b.mark; if (!q) return false;
  if (Math.abs(a.x - b.markOf.x) + Math.abs(a.z - b.markOf.z) > 0.05 || a.dead || (q.held && a.pose)) {
    // walk off from the mark rather than jumping
    b.mark = null; if (!a.hero) { b.slip = { x: b.pos.x - a.x, z: b.pos.z - a.z }; } return false;
  }
  b.pos.x = q.x; b.pos.z = q.z; b.pos.y = a.y;
  b.yaw += angDiff(b.yaw, q.yaw) * (1 - Math.exp(-CAM.turnRate * dt));
  return true;
}

/** The body `b` is attending to in the current line. */
export function heed(view, b) {
  const D = view.scene; if (!D || !D.cast) return undefined;
  const sp = view.bodyOf(view.speaker), i = D.u.kind === 'lines' ? D.u.i : 0;
  let to = D.cast.get(D.to[i]);
  if (sp && sp !== b && [...D.cast.values()].includes(sp)) return sp;
  if (sp === b) { if (!to || to === b) to = b === D.hb ? view.partner : D.hb; return to || null; }
  return b === D.hb ? view.partner : D.hb;
}

export function turnBodies(view) {
  const D = view.scene; if (!D) return;
  for (const [b, q] of D.marks) {
    const o = heed(view, b); if (!o || o === b) { q.yaw = q.home; continue; }
    const r = o.root.position, y = Math.atan2(r.x - q.x, r.z - q.z);
    q.yaw = q.home + clamp(angDiff(q.home, y), -1.4, 1.4) * (D.marks.size > 2 ? BLOCK.turnShare : 0.8);
    // open toward the lens a little so faces read
    const S = view.cam.shot; if (S?.subj === b && S.pos && S.kind !== 'profile') q.yaw += clamp(angDiff(q.yaw, Math.atan2(S.pos.x - q.x, S.pos.z - q.z)), -1.2, 1.2) * BLOCK.cheatRad * 0.5;
  }
}

// ------------------------------------------------------------ filming
function eyeOf(view, b) {
  const r = b.root.position;
  if (!b.fig) return view.faceOf(b);
  const s = b.fig.look.scale || 1, y = b.mark ? b.mark.yaw : b.yaw ?? b.root.rotation.y;
  const base = b.hover ? (b.a?.y || 0) + b.hover : r.y;
  return V(r.x + Math.sin(y) * 0.08 * s, base + (b.fig.J[5][1] + 0.04) * s - 0.03 * s, r.z + Math.cos(y) * 0.08 * s);
}

/** Picks and places the shot for the line now showing. Returns null to leave framing to the view. */
export function direct(view, key0) {
  const D = view.scene, C = view.cam, m = view.m, u = m.ui; if (!D || D.u !== u) return null;
  const i = u.kind === 'lines' ? u.i : u.round ?? 0, [who, text] = u.kind === 'lines' ? u.lines[i] || ['', ''] : [view.speaker || u.who, view.line || ''];
  const sp = view.bodyOf(view.speaker), hb = D.hb;
  let subj = sp && sp !== view.comp ? sp : sp === view.comp && sp ? null : !view.speaker && D.marks.has(hb) ? hb : view.partner || hb;
  if (!subj) return null;
  if (subj.look.big || subj.height > 3 || subj.a?.pose === 'down' || subj.a?.pose === 'crouch') return null;
  let other = sp ? heed(view, subj) : subj === hb ? view.partner : hb; if (other === subj || other === view.comp) other = null;
  const narr = !view.speaker;
  // a long line is covered in two shots
  const say = view.saying, part = say && say.track.dur > CAM.longLineSec && say.t > say.track.dur * CAM.cutInAt && say.text === text ? 1 : 0;
  const k0 = `${key0}:${i}:${nameOf(subj)}:`, key = k0 + part;
  if (C.shot?.dkey === key || (part && C.shot?.dkey === k0 + 0 && !C.shot.cutIn)) return C.shot;

  const mood = view.mood || guessMood(text), pair = !!(other && person(other) && person(subj) && dist(other.root.position, subj.root.position) < 4.5);
  // short replies inside one exchange may stay on the two-shot
  const last = C.shot;
  if (!part && last?.dkey && last.scene === D && (last.kind === 'two' || last.kind === 'wide') && last.held < 1 && text.length < 28 && (last.with === subj || last.subj === subj || last.kind === 'wide') && !narr === !last.narr) {
    last.dkey = key; last.held++; last.cutIn = false; return last;
  }
  let kinds = coverage({ i, n: u.lines?.length || 3, text, mood, group: D.marks.size, first: !D.seen.has(subj), prev: D.prev, narr, pair, seed: D.seed + part, thought: isThought(mood) || isSelf(who, m.w.p.pov) });
  if (part) kinds = ['close', 'medium', 'ots', 'profile'].filter(k => k !== last?.kind && (pair || k !== 'ots'));
  if (u.kind !== 'lines') kinds = (i % 2 ? ['medium', 'ots', 'close'] : ['ots', 'medium', 'two']).filter(k => pair || (k !== 'ots' && k !== 'two'));
  if (!person(subj)) kinds = ['medium', 'full'];
  const S = sightOf(view.W), cam = view.g.cam, cv = view.cover || { x: 0, y: 0 };
  const bodies = [...view.bodies.values(), ...(view.guests?.values() || [])].filter(b => !b.a?.dead && !b.look.big);
  let best = null;
  for (let k = 0; k < kinds.length && k < 5; k++) {
    const s = compose(view, D, S, kinds[k], subj, other, bodies, cam.aspect, cv, hash(key));
    if (!s) continue; s.score -= k * 0.35;
    if (!best || s.score > best.score) best = s;
    if (s.score > 0.6 - k * 0.35) break;
  }
  if (!best) return null;
  D.prev.push(best.kind); D.seen.add(subj);
  return Object.assign(best, { key, dkey: key, scene: D, t: 0, held: 0, narr, part, cutIn: !part && ['wide', 'two', 'full', 'medium', 'ots'].includes(best.kind) });
}

function compose(view, D, S, kind, subj, other, bodies, aspect, cv, h) {
  const K = SHOTS[kind], E = eyeOf(view, subj), O = other ? eyeOf(view, other) : null, r = subj.root.position;
  const size = subj.fig ? (subj.small ? 0.55 : clamp(subj.height / 1.8, 0.72, 1.3)) : clamp(subj.height / 1.6, 0.6, 1.6);
  const tall = aspect < 1, free = 1 - (cv.y || 0) * (kind === 'two' || kind === 'wide' ? 0.8 : 0.35), freeX = 1 - (cv.x || 0);
  const fov = K.fov * (tall ? 1.25 : 1), tanV = Math.tan(((tall ? Math.min(80, fov * 1.3) : fov) * Math.PI) / 360);
  const axis = O ? Math.atan2(O.x - E.x, O.z - E.z) : subj.yaw ?? subj.root.rotation.y;
  // keep every camera on one side of the line through the scene
  let side = D.side || 1;
  if (O && D.axis !== null && D.axis !== undefined) side = Math.cos(axis - D.axis) >= 0 ? D.side : -D.side;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; const jit = ((h % 100) / 100 - 0.5) * 0.16;
  let fh = K.h * size, look = E.clone(), cands = [], focus = null;
  const group = [...D.marks.keys()];

  if (kind === 'two' || kind === 'wide') {
    const pts = kind === 'wide' && group.length > 1 ? group.map(b => eyeOf(view, b)) : O ? [E, O] : [E];
    const c = pts.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / pts.length);
    const spread = Math.max(0.8, ...pts.map(p => Math.hypot(p.x - c.x, p.z - c.z)));
    const top = Math.max(...pts.map(p => p.y));
    fh = Math.max(K.h * size, ((spread * 2 + (kind === 'two' ? 1.1 : 1.4)) / (aspect * freeX)) * free);
    look.set(c.x, Math.max(r.y + 0.8, top - fh * (kind === 'wide' ? 0.2 : K.eye)), c.z);
    const base = kind === 'wide' && group.length > 2 ? D.open : axis + side * K.ang;
    for (const d of [0, 0.3, -0.3, 0.6, -0.6, 1.0, -1.0, 1.6, -1.6, 2.4, 3.14]) cands.push({ a: base + d, pen: Math.abs(d) * 0.5, up: K.up });
    if (kind === 'two') cands = [1.3, 1.45, 1.15, 1.57].flatMap(g => [{ a: axis + side * g, pen: Math.abs(g - 1.35) * 0.5, up: K.up }, { a: axis - side * g, pen: 0.8, up: K.up }]);
    focus = pts;
  } else if (kind === 'ots') {
    // behind the listener's shoulder
    const gap = Math.hypot(O.x - E.x, O.z - E.z);
    if (tall || O.y - E.y > 0.3) return null;
    const ux = (O.x - E.x) / gap, uz = (O.z - E.z) / gap, osz = clamp(other.height / 1.8, 0.8, 1.3);
    for (const [edge, back, pen] of [[1.08, 1.4, 0], [1.15, 1.7, 0.1], [1.2, 1.1, 0.2], [1.0, 2.0, 0.3]]) for (const sd of [side, -side]) {
      // `side` > 0 means a larger angle, which turns +z toward +x. Slide out until the listener's head sits at the frame's edge.
      const px = uz * sd, pz = -ux * sd, y = Math.max(E.y - 0.1, Math.min(E.y + 0.15, O.y)) + 0.03; let off = 0.5, pos, miss = 0;
      for (let it = 0; it < 6; it++) {
        pos = V(O.x + ux * back + px * off, y, O.z + uz * back + pz * off);
        const d = Math.hypot(pos.x - E.x, pos.z - E.z), fx = (E.x - pos.x) / d, fz = (E.z - pos.z) / d, tw = (fh / free / 2 / d) * aspect * freeX;
        const ox = O.x - pos.x, oz = O.z - pos.z, z = ox * fx + oz * fz, x = Math.abs(ox * fz - oz * fx);
        miss = (edge + K.side * 2) * tw * z + 0.6 * Math.max(0, osz - 1) + 0.5 * Math.max(0, (other.fig.look.bulk || 1) - 1) - x; if (it < 5) off = clamp(off + miss * (d / gap), 0.3, 1.8);
      }
      if (miss > 0.12) continue;
      cands.push({ pos, pen: pen + (sd === side ? 0 : 0.9), sd });
    }
  } else {
    // a face turned away from its partner is followed round
    const body = subj.mark ? subj.mark.home : axis, base = O ? axis + clamp(angDiff(axis, body), -0.5, 0.5) * 0.5 : axis;
    for (const [d, pen] of [[0, 0], [0.2, 0.1], [-0.15, 0.12], [0.4, 0.25], [0.65, 0.45]]) for (const sd of [side, -side]) cands.push({ a: base + sd * Math.max(0.15, K.ang + d + jit), pen: pen + (sd === side ? 0 : 0.7), up: K.up, sd });
    cands.push({ a: axis + side * K.ang, pen: 0.6, up: K.up + 0.3, sd: side });
  }
  const dist0 = fh / free / (2 * tanV);
  let best = null;
  for (const c of cands) {
    for (const pull of c.pos ? [1] : [1, 0.75]) {
      let pos, f = fov;
      const aim = focus ? look : E;
      if (c.pos) { pos = c.pos; const d = pos.distanceTo(E); f = clamp((2 * Math.atan(fh / free / 2 / d) * 180) / Math.PI / (tall ? 1.3 : 1), 16, 50); }
      else { const d = Math.max(CAM.minShotM, dist0 * pull); pos = aim.clone().add(V(Math.sin(c.a), c.up, Math.cos(c.a)).normalize().multiplyScalar(d)); if (pull < 1) f = fov * 1.25; }
      if (pos.y < 0.35) pos.y = 0.35;
      let score = 1 - c.pen - (pull < 1 ? 0.5 : 0);
      if (best && score <= best.score) continue;
      score -= blocked(view, S, pos, focus || [E]);
      if (score < -1) continue;
      // people in the way
      const hide = [];
      for (const b of bodies) {
        if (b === subj || (focus && D.marks.has(b) && (kind === 'wide' || b === other))) continue;
        const q = b.root.position, rad = b.small ? 0.25 : 0.38;
        if (kind === 'ots' && b === other) continue;
        if (Math.hypot(q.x - pos.x, q.z - pos.z) < rad + 0.35 || crosses(pos, aim, q, rad)) { hide.push(b); score -= D.marks.has(b) ? 0.7 : 0.25; }
        else if (!focus && !b.small && crosses(aim, V(aim.x + (aim.x - pos.x) * 3, aim.y, aim.z + (aim.z - pos.z) * 3), q, 0.55)) { score -= 0.3; if (kind === 'close') hide.push(b); }
      }
      if (focus) {
        // favour the side that sees faces, above all the speaker's
        const toCam = Math.atan2(pos.x - aim.x, pos.z - aim.z), facing = b => Math.cos(angDiff(b === subj && O ? axis : b.mark?.home ?? b.yaw ?? 0, toCam));
        score -= (1 - facing(subj)) * (view.speaker ? 0.5 : 0.2);
        if (kind === 'wide') for (const b of group) if (b !== subj) { const f_ = facing(b), near = Math.hypot(b.root.position.x - pos.x, b.root.position.z - pos.z) < pos.distanceTo(aim); score -= (1 - f_) * (near ? 0.45 : 0.1); }
        if (kind === 'two') for (const b of group) if (b !== subj && b !== other && inFrame(pos, aim, b.root.position, (fh / free) * aspect * 0.5)) { hide.push(b); score -= 0.3; }
      } else {
        // nor crowding the edges of a single
        const half = (pos.distanceTo(E) * Math.tan((f * Math.PI) / 360) * aspect);
        for (const b of bodies) if (b !== subj && !hide.includes(b) && !(kind === 'ots' && b === other) && !b.small && inFrame(pos, E, b.root.position, half)) { hide.push(b); score -= D.marks.has(b) ? 0.2 : 0.05; }
      }
      if (!best || score > best.score) best = { score, pos, fov: f, sd: c.sd, hide, a: c.a };
      if (score > 0.5) break;
    }
    if (best && best.score > 0.85) break;
  }
  if (!best) return null;
  const { pos } = best, d = pos.distanceTo(focus ? look : E), tv = Math.tan(((tall ? Math.min(80, best.fov * 1.3) : best.fov) * Math.PI) / 360), halfH = d * tv, halfW = halfH * aspect;
  const fwd = (focus ? look : E).clone().sub(pos).normalize(), right = V().crossVectors(fwd, V(0, 1, 0)).normalize(), up = V().crossVectors(right, fwd);
  const at = (focus ? look : E).clone();
  if (!focus) {
    // eyes on the upper third, with room on the side the face looks toward
    const face = O ? V().subVectors(O, E) : V(Math.sin(axis), 0, Math.cos(axis)), sx = Math.sign(face.dot(right)) || 1;
    at.addScaledVector(up, -K.eye * 2 * halfH * (1 - (cv.y || 0)) * (tall ? 0.8 : 1));
    if (!tall) at.addScaledVector(right, sx * K.side * 2 * halfW * freeX * (kind === 'ots' ? 1 : 0.8));
  }
  const move = (h >>> 8) % 4;
  return { kind, pos, look: at, fov: best.fov, subj, with: other, score: best.score, hide: new Set(best.hide), group: !!focus, side: best.sd,
    push: kind === 'close' || kind === 'low' ? 1.4 : move === 0 ? -0.6 : 1, drift: kind === 'ots' ? 0 : (move === 1 ? 1 : move === 2 ? -1 : 0.3) * (focus ? 1.5 : 1), seedA: (h % 628) / 100 };
}

/** Whether someone at `q` shows in the foreground of a frame `half` metres wide either side at the subject. */
function inFrame(a, b, q, half) {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / (l * l);
  if (t <= 0 || t > 1.05) return false;
  const x = Math.abs(((q.x - a.x) * dz - (q.z - a.z) * dx) / l); return t > 0.85 ? x < half + 0.3 && x > half * 0.6 : x < half * t + 0.3;
}
function crosses(a, b, q, r) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / l2;
  if (t > 0.95 || t < 0) return false; return Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) < r;
}

const tmp = V();
/** Penalty for scenery between the lens and the points it must see. */
function blocked(view, S, pos, pts) {
  const B = view.W?.box; let pen = 0;
  if (B && (Math.abs(pos.x) > B.x || Math.abs(pos.z) > B.z || pos.y > B.h)) return 5;
  if (view.W?.h && pos.y < view.W.h(pos.x, pos.z) + 0.3) return 5;
  if (!S) return 0;
  if (S.crowd(pos.x, pos.y, pos.z, CAM.clearM, SOLID)) pen += 2.5;
  else if (S.crowd(pos.x, pos.y, pos.z, 0.6, LEAF)) pen += 1.2;
  for (const p of pts) {
    tmp.subVectors(pos, p); const d = tmp.length(); tmp.divideScalar(d);
    const rx = -tmp.z, rz = tmp.x, l = Math.hypot(rx, rz) || 1, w = pts.length > 1 ? 1.5 / pts.length + 0.5 : 1;
    for (const [s, y, k] of [[0, 0, 3], [CAM.faceM, 0, 1], [-CAM.faceM, 0, 1], [0, -0.4, 0.6], [0.4, -0.1, 0.25], [-0.4, -0.1, 0.25]]) {
      const o = { x: p.x + (rx / l) * s, y: p.y + y, z: p.z + (rz / l) * s };
      if (S.cast(o, tmp, d, SOLID, 0.25) < d) pen += k * w;
      else if (k >= 1 && S.cast(o, tmp, d, LEAF, 0.3) < d) pen += 0.5 * w;
      if (pen > 4) return pen;
    }
  }
  return pen;
}

/** Moves the camera through the shot. */
export function roll(S, dt, pos, look) {
  S.t += dt; const t = S.t;
  look.copy(S.look); tmp.subVectors(S.pos, S.look);
  const k = Math.min(CAM.pushMax, t * CAM.pushPerSec) * S.push; tmp.multiplyScalar(1 - k);
  tmp.applyAxisAngle(UP, Math.min(CAM.driftMaxRad, t * CAM.driftRad) * S.drift);
  pos.copy(look).add(tmp);
  const a = S.seedA + t * 0.5; pos.x += Math.sin(a) * CAM.swayM; pos.y += Math.sin(a * 1.3 + 1) * CAM.swayM;
}
const UP = V(0, 1, 0);
