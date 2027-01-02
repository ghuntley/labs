// Fixed views of gunfire, blows and blasts, held at the instant they happen.
const stage = body => `async T => { const { G, W } = T, V = G.view, m = G.m, p = m.p; G.pilot = false; m.foes.length = 0; m.waveT = 99; m.blastT = 99; m.blasts.length = 0; m.allies.forEach(a => { a.x += 60; });
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), at = (d, s = 0) => ({ x: p.x + fx * d - fz * s, z: p.z + fz * d + fx * s }), y = W.h(p.x, p.z);
  const cam = (d, s, h, td, ts, th, fov = 50) => { const a = at(d, s), b = at(td, ts); return { from: [a.x, y + h, a.z], at: [b.x, y + th, b.z], fov, hold: 0, still: true }; };
  const foe = async (d, s, kind = 'rifle') => { const q = at(d, s), f = m.spawnFoe(q, kind); f.cd = 99; f.st = 'stun'; f.t = 99; f.yaw = p.yaw + Math.PI; V.foe(f); V.frame(0.016); await V.foes.get(f.id).a.loaded; f.st = 'wind'; f.t = f.wind = 99; return f; };
  const fire = (t, hit = false) => { p.aim = 0.6; p.faceA = Math.atan2(t.x - p.x, t.z - p.z); p.yaw = p.faceA; V.event({ type: 'shot', x: p.x, z: p.z, tx: t.x, tz: t.z, mine: true, hit }); };
  const back = (f, t, hit = false) => V.event({ type: 'shot', id: f.id, x: f.x, z: f.z, tx: t.x, tz: t.z, hit });
  T.skip(0.3); ${body} }`;
export const SHOTS = [
  ['c1-muzzle', { op: 20, pilot: false }, null, 0, stage(`const t = at(30, 2); fire(t); T.skip(0.3); fire(t); T.skip(0.1); fire(t); T.skip(0.017); return cam(-1.2, 2.6, 1.7, 3, 0, 1.3);`)],
  ['c2-sand', { op: 31, pilot: false }, null, 0, stage(`const f = await foe(16, 0); for (let i = 0; i < 4; i++) { back(f, at(4 + i * 0.7, -1 + i * 0.7)); T.skip(0.08); } return cam(0.5, 3, 1.8, 6, 0, 0.5, 60);`)],
  ['c3-stone', { op: 117, pilot: false }, null, 0, stage(`const f = await foe(14, 0); for (let i = 0; i < 4; i++) { back(f, at(4 + i * 0.7, -1 + i * 0.7)); T.skip(0.06); } return cam(0.5, 3, 1.8, 6, 0, 0.5, 60);`)],
  ['c4-duel', { op: 85, pilot: false }, null, 0, stage(`const f = await foe(12, 1), g = await foe(14, -3); T.skip(0.3); fire(f, true); V.event({ type: 'hit', id: f.id, x: f.x, z: f.z, n: 20, mine: true }); T.skip(0.05); back(g, at(1, 1.5)); T.skip(0.03); fire(f, true); T.skip(0.017); return cam(-3, 2.5, 2, 7, 0, 1.2, 55);`)],
  ['c5-blow', { op: 6, pilot: false }, null, 0, stage(`const f = await foe(1.1, 0, 'brawler'); T.skip(0.2); V.event({ type: 'strike', n: 2, hit: true }); V.event({ type: 'hit', id: f.id, x: f.x, z: f.z, n: 40, mine: true }); T.skip(0.1); return cam(0.5, 3.5, 1.5, 0.6, 0, 1.1);`)],
  ['c6-fall', { op: 49, pilot: false }, null, 0, stage(`const f = await foe(5, 0); T.skip(0.2); f.hp = 0; f.st = 'down'; V.event({ type: 'kill', id: f.id, x: f.x, z: f.z }); T.skip(0.75); return cam(3, 3.5, 1.4, 5.5, 0, 0.4);`)],
  ['c7-lob', { op: 31, pilot: false }, null, 0, stage(`const t = at(12); m.nades.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, t: 0 }); V.event({ type: 'lob' }); T.skip(0.35); return cam(5, 5, 3, 5.5, 0, 4.6, 50);`)],
  ['c8-incoming', { op: 31, pilot: false }, null, 0, stage(`const t = at(9); const b = { x: t.x, z: t.z, r: 3.2, t: 1.3, T: 1.3, id: 999 }; m.blasts.push(b); V.event({ type: 'warn', ...b }); T.skip(1.2); return cam(-4, 6, 2, 9, 0, 5, 65);`)],
  ['c9-blast', { op: 31, pilot: false }, null, 0, stage(`const t = at(10); V.event({ type: 'blast', x: t.x, z: t.z, r: 3.2 }); T.skip(0.25); return cam(-1, 5, 2, 10, 0, 2.5, 60);`)],
  ['c10-after', { op: 49, pilot: false }, null, 0, stage(`const t = at(10); V.event({ type: 'blast', x: t.x, z: t.z, r: 3.2 }); T.skip(1.6); return cam(-1, 5, 2, 10, 0, 2.5, 60);`)],
  ['c11-snow', { op: 50, pilot: false }, null, 0, stage(`const t = at(10); V.event({ type: 'blast', x: t.x, z: t.z, r: 3.2 }); T.skip(0.5); return cam(-1, 5, 2, 10, 0, 2.5, 60);`)],
  ['c12-steam', { op: 53, pilot: false }, null, 0, stage(`const t = at(5); const b = { x: t.x, z: t.z, r: 1.9, t: 1.3, T: 1.3, id: 999 }; m.blasts.push(b); V.event({ type: 'warn', ...b }); T.skip(1.6); return cam(-0.5, 0, 1.7, 5, 0, 1, 65);`)],
  ['c13-roll', { op: 17, pilot: false }, null, 0, stage(`V.event({ type: 'roll' }); T.skip(0.25); return cam(0, 4, 1.3, 0, 0, 0.6);`)],
];
