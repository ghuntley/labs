// One description of a set drives both its collision and its look.
// Used by the afternoon and homecoming acts. Pure data helpers.
import { room, block, post, wall, fence, mark as M, FACE } from '../../core/layout.js';

export { block, post, wall, fence, M, FACE };
export const PI = Math.PI;
export const face = f => (typeof f === 'string' ? FACE[f] : f || 0);

// plan({ rooms, props, solids, ...def })
//   rooms: [{ id, r: [x0,z0,x1,z1], h, doors: [{ side, at, w, h }], skip, ...style }]
//   props: [[kind, x, z, face, w, h, d, opts]]  w runs across the prop's front, d front to back.
//          opts: { y, pass (no collision), round, ...style }
export function plan(def) {
  const solids = [...(def.solids || [])];
  for (const R of def.rooms || []) {
    if (R.open) continue;
    const [x0, z0, x1, z1] = R.r;
    solids.push(...room(x0, z0, x1, z1, R.h || 3, { doors: R.doors, skip: R.skip, y: R.y || 0 }));
  }
  for (const p of def.props || []) { const s = solidOf(p); if (s) solids.push(s); }
  const variants = {};
  for (const [k, v] of Object.entries(def.variants || {})) {
    const extra = (v.props || []).map(solidOf).filter(Boolean);
    variants[k] = { ...v, props: [...(v.onlyProps ? [] : def.props || []), ...(v.props || [])], solids: [...(v.solids || []), ...extra] };
  }
  return { ...def, solids, variants };
}

export function solidOf([kind, x, z, f, w, h, d, o = {}]) {
  if (o.pass) return null;
  const t = face(f), extra = { tag: kind, ...(o.y ? { y: o.y } : {}), ...(o.ghost ? { ghost: true } : {}) };
  if (o.round) return post(x, z, w / 2, h, extra);
  const q = Math.abs(Math.sin(t)), c = Math.abs(Math.cos(t));
  if (q < 0.01) return block(x, z, w, h, d, extra);
  if (c < 0.01) return block(x, z, d, h, w, extra);
  return block(x, z, w, h, d, { ...extra, turn: t });
}

export const thing = (model, x, z, f = 0, o = {}) => { const { y = 0, ...rest } = o; return { model, pos: [x, y, z], heading: face(f), ...rest }; };
export const door = (x, z, f, w = 1.1, o = {}) => { const { h = 2.15, open = 0, solid = false, ...data } = o; return thing('aft-door', x, z, f, { size: [w, h, 0.08], open, solid, data }); };
// A mark at (x,z) facing (tx,tz).
export const toward = (x, z, tx, tz) => [x, 0, z, Math.atan2(tx - x, tz - z)];
