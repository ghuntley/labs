// Exports what a scene's layout holds, for rebuilding or relighting it offline.
//   node tests/the-dark-forest/tools/layout.mjs 7.1 > hall.json      (or a set name, for its first scene)
//   node tests/the-dark-forest/tools/layout.mjs --list
import { BEATS } from '../../../games/the-dark-forest/js/campaign.js';
import { Game } from '../../../games/the-dark-forest/js/sim.js';
import { dress } from '../../../games/the-dark-forest/js/cast.js';
const id = b => `${b.ch.n}.${b.bi}`, q = process.argv[2];
if (!q || q === '--list') { for (const b of BEATS) console.log(id(b).padEnd(6), b.mode.padEnd(8), b.set.padEnd(11), JSON.stringify(b.o), '|', b.goal, '|', b.tasks.map(t => t.id).join(',')); process.exit(); }
const b = BEATS.find(b => id(b) === q || b.set === q), g = new Game(b), L = g.m.L, B = L.bounds;
const N = 64, heights = [];
if (L.terrain) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) heights.push(+L.height(B.x0 + (B.x1 - B.x0) * i / N, B.z0 + (B.z1 - B.z0) * j / N).toFixed(3));
const plain = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'C' || k === 'road' || k === 'grid' || k === 'r' && typeof v === 'function' ? undefined : v)));
const cast = [...(g.m.hero ? [g.m.hero] : []), ...g.m.cast].map(a => ({ id: a.id, body: dress(a.id, b).body, x: a.x, y: a.y, z: a.z, yaw: a.yaw, pose: a.pose, seat: a.seat, me: !!a.me }));
console.log(JSON.stringify({ scene: id(b), mode: b.mode, o: b.o, goal: b.goal, tasks: g.tasks.map(t => ({ id: t.id, label: t.label, x: t.x, y: t.y, z: t.z })), player: g.m.p, cast, heights: heights.length ? { n: N, h: heights } : null, ...plain(L) }));
