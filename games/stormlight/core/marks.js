// Bookmarks: where the player stopped on each path. Kept on this device.
const MAX_LOG = 60;

export function readMarks(raw, C, arcs) {
  const out = { last: null, at: {} };
  if (!raw || typeof raw !== 'object') return out;
  const src = raw.at && typeof raw.at === 'object' ? raw.at : raw.id ? { [raw.arc]: raw } : {};
  for (const a of arcs) {
    const m = src[a];
    if (m && typeof m === 'object' && typeof m.id === 'string' && Object.hasOwn(C.at, m.id)) out.at[a] = { ...m, arc: a, beat: Number.isInteger(m.beat) && m.beat > 0 ? m.beat : 0 };
  }
  out.last = out.at[raw.last] ? raw.last : out.at[raw.arc] ? raw.arc : Object.keys(out.at)[0] || null;
  return out;
}
export function setMark(M, arc, id, snap, log = []) {
  M.at[arc] = { ...(snap || { beat: 0 }), id, arc, log: log.slice(-MAX_LOG) }; M.last = arc; return M;
}
export function dropMark(M, arc, id) {
  if (M.at[arc] && (!id || M.at[arc].id === id)) delete M.at[arc];
  if (!M.at[M.last]) M.last = null;
  return M;
}
export const cleanLog = l => (Array.isArray(l) ? l.filter(x => Array.isArray(x) && typeof x[1] === 'string').map(x => [typeof x[0] === 'string' ? x[0] : '', x[1]]) : []);
