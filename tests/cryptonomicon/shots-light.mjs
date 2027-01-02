// Fixed views for judging light: one wide look into each kind of interior and a few exteriors.
const wide = `T => { const S = T.W.set, B = S.bounds, y = S.height(0, 0), h = S.indoor ? Math.min(2.2, (S.ceil || 4) * 0.6) : 2.4;
  return { from: [B.x0 + (B.x1 - B.x0) * 0.72, y + h, B.z1 - 0.3], at: [B.x0 + (B.x1 - B.x0) * 0.35, y + 1.2, B.z0 + (B.z1 - B.z0) * 0.3], fov: 62 }; }`;
const L = [['study', {}, 40], ['hut', {}, 40], ['hotel', { kind: 'lobby' }, 90], ['hotel', {}, 90], ['house', { kind: 'hack' }, 90], ['office', {}, 90], ['hospital', {}, 40], ['hall', { kind: 'palace' }, 90],
  ['church', {}, 40], ['bar', { kind: 'pub' }, 40], ['sub', {}, 40], ['lab', {}, 40], ['jail', {}, 90], ['hold', { kind: 'locker' }, 40], ['vault', {}, 40], ['crypt', {}, 90], ['castle', {}, 40], ['plane', { kind: 'air' }, 90],
  ['shanghai', {}, 40], ['jungle', {}, 40], ['london', {}, 40], ['manila', { night: true }, 40], ['forest', { kind: 'autumn' }, 40], ['estate', { look: 'day' }, 40]];
export const SHOTS = L.map(([set, v, era], i) => [`${String(i + 1).padStart(2, '0')}-${set}`, { set, v, era }, null, 0, wide]);
