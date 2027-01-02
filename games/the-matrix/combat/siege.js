// Arena and tuning for live co-op Siege. Pure and deterministic: every client derives the same
// cover, spawns and foe strength from the same arguments. Waves are 0-based, as in core/net.js.
//
//   setupSiege(g);
//   g.combat.spawnFoe({ ...d, ...siegeFoe(d.type, wave), at: siegeSpot(g, i, wave), id, floor: 0.001 }, i);
// or hand the whole module to the session: new SiegeSession(hooks, { who, help }).
import { TUNE, ARCH } from './tuning.js';
import { SIEGE_LAYOUT, placeCover, placeBounds, clearArena, openSpot } from './arena.js';
import { clearSpot } from './body.js';

const S = TUNE.siege;
const built = new WeakMap();
const r3 = v => Math.round(v * 1000) / 1000;

// Only the open void takes the full layout. Other sets keep their own geometry.
const open = g => g.setId === 'construct' || (g.world.floor === 0 && !g.world.cols.some(c => !c.off && c.tag !== 'arena-edge' && !String(c.id).startsWith('prop:siege')));

// Place cover and bounds. Safe to call again. o: {instant, radius}. Returns {radius, center, cover, spawns, home}.
export function setupSiege(g, o = {}) {
  const had = built.get(g.world); if (had) return had;
  let info;
  if (open(g)) {
    const radius = o.radius || S.radiusM;
    placeBounds(g, radius, { pylons: 12 });
    const cover = placeCover(g, SIEGE_LAYOUT, { prefix: 'siege', instant: o.instant });
    info = { radius, center: [0, 0, 0], cover, layout: SIEGE_LAYOUT, spawnM: S.spawnM, full: true };
  } else {
    const c = g.setDef?.anchors?.center || [0, 0, 0], b = g.world.bounds;
    const radius = o.radius || Math.max(4, Math.min(S.radiusM, c[0] - b[0], b[3] - c[0], c[2] - b[2], b[5] - c[2]));
    info = { radius, center: [c[0], c[1], c[2]], cover: [], layout: [], spawnM: Math.min(S.spawnM, radius * 0.6), full: false };
  }
  info.home = i => siegeHome(g, i);
  info.spawns = wave => Array.from({ length: 12 }, (_, i) => siegeSpot(g, i, wave));
  built.set(g.world, info);
  return info;
}
export function clearSiege(g) {
  clearArena(g, 'siege');
  const f = g.props.get('arena-floor'); if (f) { f.show(false); g.props.delete(f.id); }
  for (const c of g.world.cols.filter(c => c.tag === 'arena-edge')) g.world.remove(c);
  built.delete(g.world);
}

// Where foe i of a wave arrives: [x, y, z, yaw], facing the centre.
// Foes come in squads of three from alternating sides, so a crew has to split its attention.
export function siegeSpot(g, i = 0, wave = 0) {
  const A = (g?.world && built.get(g.world)) || { center: [0, 0, 0], layout: SIEGE_LAYOUT, spawnM: S.spawnM, full: true };
  i = Math.max(0, i | 0); wave = Math.max(0, wave | 0);
  const boss = wave % 5 === 4;
  const squad = boss ? (i === 0 ? 0 : 1 + Math.floor((i - 1) / 3)) : Math.floor(i / 3), k = boss ? (i === 0 ? 1 : (i - 1) % 3) : i % 3;
  const base = wave * 2.39996 + squad * 2.4;
  const a = base + (k - 1) * (S.spreadM / A.spawnM) * (boss && i === 0 ? 0 : 1);
  const r = boss && i === 0 ? A.spawnM * 0.62 : A.spawnM + (k === 1 ? 0.8 : 0);
  let p;
  if (A.full) p = openSpot(A.layout, a, r, 1.0);
  else {
    const c = A.center; p = clearSpot(g, [c[0] + Math.sin(a) * r, c[1], c[2] + Math.cos(a) * r]);
    if (!g.world.walkable(c, p, 0.3) && g.world.path(c, p, 0.3).length > 6) p = clearSpot(g, [c[0] + Math.sin(a) * r * 0.6, c[1], c[2] + Math.cos(a) * r * 0.6]);
  }
  return [r3(p[0]), r3(p[1]), r3(p[2]), r3(Math.atan2(A.center[0] - p[0], A.center[2] - p[2]))];
}

// Where player i starts or returns.
export function siegeHome(g, i = 0) {
  const c = (g?.world && built.get(g.world))?.center || [0, 0, 0], a = (i % 4) * Math.PI / 2 + Math.PI / 4, r = i ? 1.8 : 0;
  return [r3(c[0] + Math.sin(a) * r), c[1], r3(c[2] + Math.cos(a) * r), 0];
}

// Health on wave 0, before growth. Tuned for twin pistols.
const HP = { thug: 80, cop_melee: 90, cop: 75, guard: 70, soldier: 90, swat: 100, heavy: 220, sparring: 180, master: 300, agent: 240, agent_boss: 800, boss_smith: 1100 };
const DMG = { thug: 1, cop_melee: 1, cop: 0.9, guard: 0.9, soldier: 0.75, swat: 0.75, heavy: 0.7, agent: 0.8, agent_boss: 0.8, boss_smith: 0.85 };
// [gun damage taken, melee damage taken, seconds between attacks]
const CHIEF = { agent: [1.1, 1.5, 1.2], agent_boss: [1.35, 1.9, 1.5], boss_smith: [1.35, 1.9, 1.45] };
// core/net.js swaps in a harder roster every second wave. These offsets spread each step over its neighbours.
const TIER = [1.1, 1.15, 1, 1.05, 0.95, 1, 0.9, 0.95, 0.85];

// Strength of one foe against armed players. Spread the result into a spawnFoe definition.
// `players` is optional: waves already grow with the crew, so it only toughens bosses.
export function siegeFoe(type, wave = 0, players = 1) {
  const A = ARCH[type] || ARCH.thug, w = Math.max(0, Math.floor(wave) || 0), boss = !!A.boss;
  // an ordinary Agent on a boss wave is that wave's boss
  const chief = boss || (type === 'agent' && w % 5 === 4), tough = chief || A.role === 'agent' || A.role === 'duelist';
  // growth eases off so that long runs stay playable, without ever flattening
  const grow = n => 1 + n * Math.min(w, S.kneeWave) + n * S.lateMul * Math.max(0, w - S.kneeWave);
  const crew = chief ? 1 + S.bossPerPlayer * (Math.max(1, players) - 1) : 1;
  const tier = chief ? 1 : TIER[Math.min(TIER.length - 1, w)] * (w > 0 && w % 5 === 0 ? S.breatherMul : 1);
  const hp = Math.round((chief && !boss ? S.chiefHp : HP[type] ?? A.hp * S.hpMul) * grow(chief ? S.bossHpPerWave : S.hpPerWave) * crew * tier);
  const dmgMul = Math.round((DMG[type] ?? 0.9) * S.dmgMul * Math.min(S.dmgMax, grow(chief ? S.dmgPerWave * 0.6 : S.dmgPerWave)) * tier * 100) / 100;
  const out = { hp, dmgMul, enter: A.role === 'agent' || boss ? 'morph' : 'code' };
  if (!chief) out.ragdoll = true;
  if (A.role === 'gunner') out.acc = Math.round(A.acc * Math.min(1.2, 0.8 + w * 0.025) * 100) / 100;
  // fists stay a real answer to Agents even though their health is sized for guns
  if (tough) out.meleeTaken = S.agentMeleeMul;
  // Callers may keep their own boss health, so bosses are shaped through what they take and how often they strike.
  if (chief) { const k = CHIEF[type] || CHIEF.agent; out.gunTaken = k[0]; out.meleeTaken = k[1]; out.gap = k[2]; }
  if (type === 'agent' && !chief) out.stamina = S.agentStamina;
  if (boss) out.boss = true;
  return out;
}
