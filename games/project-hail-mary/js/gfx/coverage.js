// Coverage for conversations: which setup to use for a line, and where to put the camera for it.
import * as THREE from 'three';
import { clamp, angDiff } from '../util.js';
import { info } from './models.js';

export const COVER = {
  singleM: 0.55,      // half-height of a medium shot on one speaker
  closeM: 0.4,       // and of a close shot on an emotional line
  soloM: 0.75,        // a lone speaker, now and then
  rockyK: 1.3,       // Rocky is wider than he is tall
  swingRad: 0.75,     // furthest the camera leaves the set's usual side
  offRad: 0.45,       // how far off the speaker's eyeline a single sits
  leadFrac: 0.28,     // room left in front of the face
  holdLines: 2,       // lines before the setup may change
  pushFrac: 0.06,     // slow push in during a held single
  clearM: 0.35,
};
const STRONG = new Set(['despair', 'grief', 'sad', 'fear', 'panic', 'shock', 'fury', 'angry', 'guilt', 'plead', 'pain', 'realize', 'awe', 'fond', 'bitter', 'command', 'wistful']);
// the order setups are tried in over a conversation
const ORDER = ['two', 'single', 'single', 'two', 'single', 'over', 'single', 'two'];

/** Choose a setup for the next line. */
export function choose(d, s, feel) {
  const k = d.kit, c = d.cover ||= { n: 0, held: 0, kind: 'two', on: null };
  if (!s && !k.noClose) {
    // narration may linger on the last speaker, or find Grace while he thinks
    if (c.on && c.held < COVER.holdLines) { c.held++; return c; }
    const g = d.actors.get('grace');
    if (!c.on && g && (c.mused = (c.mused || 0) + 1) % 3 === 0) s = g;
  }
  if (!s || k.noClose || s.moving || s.kind === 'kids' || s.poseName === 'lie') { c.kind = 'two'; c.on = null; c.held = 0; return c; }
  const strong = STRONG.has(feel), n = d.actors.size;
  if (c.on === s && c.held < COVER.holdLines && !strong) { c.held++; return c; }
  if (c.kind === 'two' && c.held < COVER.holdLines - 1 && !strong && n < 4) { c.held++; return c; }
  c.n++; c.held = 0;
  let kind = ORDER[c.n % ORDER.length];
  if (strong && c.kind === 'two') kind = 'single';
  else if (strong && c.on !== s) kind = 'single';
  if (n > 3 && kind === 'two' && c.n % 3) kind = 'single'; // big groups read better one at a time
  if (n === 1) kind = c.n % 3 === 1 || strong ? 'single' : 'two';
  c.kind = kind; c.on = kind === 'two' ? null : s; c.strong = strong;
  return c;
}

const _ray = new THREE.Ray(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hit = new THREE.Vector3();
/** Bulky models standing in the set. */
function blockers(d) {
  return d.blockers ||= d.kit.placed.flatMap(p => {
    const e = info(p.name); if (!e || !p.obj.visible) return [];
    const b = new THREE.Box3(new THREE.Vector3(...e.lo), new THREE.Vector3(...e.hi)), s = b.getSize(new THREE.Vector3()).multiplyScalar(p.s);
    if (s.y < 0.9 || Math.max(s.x, s.z) < 0.5) return [];
    p.obj.updateMatrixWorld(true); b.applyMatrix4(p.obj.matrixWorld); b.expandByScalar(-0.12); return [b];
  });
}
const solid = s => !s.tag?.flat && s.tag?.shape !== 'mesh';
/** Is the way from the subject to the camera clear? */
export function clear(d, from, to, skip) {
  const S = d.kit.solids, len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), n = Math.ceil(len / 0.2);
  for (let i = 3; i <= n; i++) {
    const t = i / n, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
    if (S?.hit(x, y, z, null, solid)) return false;
    for (const a of d.actors.values()) if (!skip.includes(a) && Math.hypot(a.pos.x - x, a.pos.z - z) < COVER.clearM + t * len * 0.3 && y < a.pos.y + a.height + 0.2) return false;
  }
  _a.set(from.x, from.y, from.z); _b.set(to.x, to.y, to.z); _ray.set(_a, _b.sub(_a).normalize());
  for (const b of blockers(d)) if (!b.containsPoint(_a) && _ray.intersectBox(b, _hit) && _hit.distanceTo(_a) < len) return false;
  return true;
}

/** A shot on one speaker, or null when no clear angle exists. */
export function single(d, s, c) {
  const k = d.kit, st = d.st, b = d.partner(s), h = s.head(), asp = st.w / st.h;
  const rocky = s.kind === 'rocky';
  let size = (!b ? (c.strong ? COVER.singleM : COVER.soloM) : c.strong ? COVER.closeM : COVER.singleM) * (k.shotK || 1);
  if (rocky) size = Math.max(size, 0.6) * COVER.rockyK * (s.spot?.scale || 1) * (s.key === 'ball' ? 1.3 : 1);
  if (s.kind === 'person' && s.height < 1.5) size *= 0.85;
  if (asp < 1) size = Math.max(size, (rocky ? 0.7 * (s.spot?.scale || 1) : 0.36) / asp);
  const face = b ? Math.atan2(b.pos.x - s.pos.x, b.pos.z - s.pos.z) : s.goalYaw;
  // which side of the frame the speaker looks toward
  const rel = angDiff(d.yaw, face), side = Math.sin(rel) >= 0 ? 1 : -1;
  const swing = COVER.swingRad * (k.swing ?? 1);
  const want = b ? clamp(rel - side * COVER.offRad * (c.kind === 'over' ? 0.7 : 1), -swing, swing) : clamp(rel * 0.6 + (c.n % 2 ? 0.3 : -0.3), -swing, swing);
  const fov = st.camera.fov * Math.PI / 360, dist = size / Math.tan(fov);
  const pitch = rocky ? 0.12 : s.poseName === 'sit' ? 0.1 : 0.05;
  for (const off of [want, want * 0.6, want * 0.25, 0, -want * 0.4, -swing * 0.6]) {
    const yaw = d.yaw + off, rx = Math.cos(yaw), rz = -Math.sin(yaw);
    // set the face off centre, looking into the open side
    const lead = b && asp > 1 ? side * size * asp * COVER.leadFrac * (c.kind === 'over' ? 1.3 : 1) : 0;
    const x = h.x + rx * lead, z = h.z + rz * lead, y = h.y - size * (rocky ? 0.4 : 0.48);
    const cp = Math.cos(pitch), cam = { x: x + Math.sin(yaw) * cp * dist, y: y + Math.sin(pitch) * dist, z: z + Math.cos(yaw) * cp * dist };
    if (c.kind === 'over' && b) {
      // the listener's shoulder may edge the frame, but must not crowd the lens or hide the speaker
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), depth = (b.pos.x - cam.x) * fx + (b.pos.z - cam.z) * fz;
      const gap = Math.abs(((b.pos.x - cam.x) * rx + (b.pos.z - cam.z) * rz) / Math.max(depth, 0.1) + lead / dist);
      if (depth > dist || depth < dist * 0.5 || gap < 0.4 / depth) continue;
    }
    if (clear(d, h, cam, c.kind === 'over' && b ? [s, b] : [s])) return { x, y, z, size, yaw, pitch };
  }
  return c.kind === 'over' ? single(d, s, { ...c, kind: 'single' }) : null;
}
