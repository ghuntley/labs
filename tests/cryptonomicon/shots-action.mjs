// Fixed views of fights, searches and tunnelling.
const stage = body => `T => { const { G, W } = T, V = G.view, p = G.m.p, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), at = (d, s = 0) => ({ x: p.x + fx * d - fz * s, z: p.z + fz * d + fx * s }), y = W.h(p.x, p.z); ${body} }`;
const side = `return { from: [p.x - fx * 3 - fz * 4, y + 2.2, p.z - fz * 3 + fx * 4], at: [p.x + fx * 5, y + 1, p.z + fz * 5], fov: 55, hold: 0 };`;
export const SHOTS = [
  ['01-volley', { op: 20, skip: 3 }, null, 0, stage(`G.pilot = false; const f = G.m.foes[0] || at(10); const t = at(9, 1.5); V.event({ type: 'shot', x: p.x, z: p.z, tx: t.x, tz: t.z, mine: true, hit: false }); T.skip(0.12); V.event({ type: 'shot', x: p.x, z: p.z, tx: t.x + 0.5, tz: t.z, mine: true, hit: false }); T.skip(0.02); V.event({ type: 'hit', x: t.x - 1, z: t.z, id: -1, mine: true }); ${side}`)],
  ['02-blast', { op: 31, skip: 2 }, null, 0, stage(`G.pilot = false; const t = at(9); V.event({ type: 'blast', x: t.x, z: t.z }); T.skip(0.3); ${side}`)],
  ['03-after', { op: 49, skip: 2 }, null, 0, stage(`G.pilot = false; const t = at(9); V.event({ type: 'blast', x: t.x, z: t.z }); T.skip(1.4); ${side}`)],
  ['04-fight', { op: 117, skip: 6 }],
  ['05-hold', { op: 49, skip: 6 }],
  ['06-brawl', { op: 6, skip: 4 }],
  ['07-stealth', { op: 110, skip: 3 }],
  ['08-forage', { op: 10, skip: 2 }, null, 0, stage(`const i = G.m.items[0], j = G.m.items.find(q => q.decoy); const q = i; return { from: [q.x + 2, W.h(q.x, q.z) + 1.6, q.z + 2.5], at: [q.x, W.h(q.x, q.z) + 0.3, q.z], fov: 50 };`)],
  ['09-decoy', { op: 10, skip: 2 }, null, 0, stage(`const q = G.m.items.find(q => q.decoy); return { from: [q.x + 2, W.h(q.x, q.z) + 1.6, q.z + 2.5], at: [q.x, W.h(q.x, q.z) + 0.3, q.z], fov: 50 };`)],
  ['10-warn', { op: 11, skip: 2 }, null, 0, stage(`G.pilot = false; const t = at(7); const d = W.disc(t.x, t.z, 3.2); d.userData.fill.scale.setScalar(0.7); ${side}`)],
  ['11-steam', { op: 53, skip: 1 }, null, 0, stage(`G.pilot = false; const t = at(6); V.event({ type: 'blast', x: t.x, z: t.z, steam: true }); T.skip(0.4); return { from: [p.x - fx, y + 1.8, p.z - fz], at: [t.x, y + 1, t.z], fov: 60 };`)],
  ['12-dig', { dig: true, seed: 11, skip: 2 }, null, 0, stage(`G.pilot = false; const t = at(1.5); for (let i = 0; i < 3; i++) { V.event({ type: 'dig', x: t.x, z: t.z }); T.skip(0.15); } return { from: [t.x + 3, y + 1.8, t.z + 3], at: [t.x, y + 0.5, t.z], fov: 50 };`)],
  ['13-tunnel', { op: 99, skip: 6 }],
  ['14-tunnel2', { op: 113, skip: 6 }],
  ['15-crates', { op: 37, skip: 3 }],
  ['16-glow', { op: 3, skip: 4 }],
];
