// What should this player do next? Drives the objective line, the waypoint
// marker and contextual hints. Pure.
import { T, LEVELS, ROLES } from './tuning.js';
import { PH } from './sim.js';
import { roomAt } from './levels.js';

// Is this route step an unfinished obstacle?
export function pending(lv, s) {
  const L = lv.L;
  if (s.use !== undefined) { const o = L.objs[s.use]; return !lv.isDone(o.id) && o.type !== 'drop'; }
  const g = s.totem ?? s.quake;
  if (g !== undefined) return lv.on(g) === L.groups[g].init;
  if (s.boss) return lv.boss < 2;
  return false;
}

export function objective(g) {
  const W = g.W, m = g.me, h = g.hero;
  if (g.inLimbo) return { text: 'Run to the edge and leap to wake', at: { x: g.limbo.L.edge, y: 4 }, kind: 'limbo' };
  const lv = W.levels[m.lvl], L = lv.L;
  if (W.phase === PH.ESCAPE) {
    if (m.lvl < 2) return { text: `Hold ${LEVELS[m.lvl].rig}. The kick is coming`, at: L.anchor, kind: 'hold' };
    const k = L.objs[L.kick]; return { text: Math.abs(h.x - k.x) < 9 ? 'Wait for the crew' : 'Reach the cliff edge before the dream collapses', at: k, kind: 'escape' };
  }
  if (W.phase !== PH.HEIST) return { text: '', kind: 'none' };
  if (m.lvl < W.front) {
    const d = L.objs[L.drop];
    return { text: 'Guard the sleepers, or follow the crew down', at: d, kind: 'guard' };
  }
  // first unfinished thing along the route
  let step = null, gate = null;
  for (let i = 0; i < L.route.length; i++) {
    const s = L.route[i];
    if (s.roll !== undefined && L.route[i + 1]?.exit) {
      const r = L.rooms[s.room];
      if (roomAt(L, h.x, h.y) === r && lv.rooms[r.id] !== s.roll) gate = s;
    }
    if (s.opt || !pending(lv, s)) continue;
    const type = s.use !== undefined ? L.objs[s.use].type : '';
    if (type === 'whisper' && lv.whispers >= T.whisperNeed) continue;
    // an obstacle someone found another way around no longer matters
    if (!s.boss && type !== 'whisper' && type !== 'vault' && h.x > s.x + 24) continue;
    step = s; break;
  }
  // a whisper skipped earlier: fall back to any remaining, including side paths
  if (!step && m.lvl < 2 && lv.whispers < T.whisperNeed) {
    for (const sd of L.side) if (sd.kind === 'whisper') { const u = sd.steps.find(s => s.use !== undefined && L.objs[s.use].type === 'whisper' && !lv.isDone(s.use)); if (u) { step = sd.steps.find(s => pending(lv, s)) || u; break; } }
  }
  const pips = m.lvl < 2 ? lv.whispers : -1;
  const o = step?.use !== undefined ? L.objs[step.use] : null;
  let res;
  if (gate) res = { text: 'The way on is above. Have the van roll the hotel', at: { x: L.rooms[gate.room].x1, y: L.rooms[gate.room].y1 - 3 }, kind: 'roll', act: 'call' };
  else if (!step) {
    if (m.lvl < 2) { const d = L.objs[L.drop]; res = { text: `Go under to ${LEVELS[m.lvl + 1].name}`, at: d, kind: 'drop' }; }
    else res = { text: '', kind: 'none' };
  } else if (step.totem !== undefined) { const G = L.groups[step.totem]; res = { text: m.lvl < 2 ? 'Find the way through. Something here is false' : 'This wall is not what it seems', at: G, kind: 'veil', act: 'totem' }; }
  else if (step.quake !== undefined) { const G = L.groups[step.quake]; res = { text: G.kind === 'brittle' ? 'Bring down the ice with a blast from above' : 'Shake the serac loose to bridge the chasm', at: { x: G.x, y: G.y + 1 }, kind: 'quake', act: 'call' }; }
  else if (step.boss) res = lv.boss === 1 ? { text: 'Banish the Shade', kind: 'boss' } : { text: 'Reach the vault at the heart of the citadel', at: step, kind: 'travel' };
  else if (o.type === 'seam') {
    const main = m.lvl === 2 ? 'Climb into the citadel' : lv.whispers < T.whisperNeed ? 'Gather whispers from the mark’s mind' : 'Reach the way down';
    res = { text: Math.abs(o.x - h.x) < 22 ? o.label : main, at: o, kind: 'seam' };
  } else if (o.type === 'whisper') {
    const r = o.room !== undefined ? L.rooms[o.room] : null, inRoom = r && roomAt(L, h.x, h.y) === r;
    if (r && o.g !== 0 && inRoom && lv.rooms[r.id] !== o.g) res = { text: 'The whisper hangs overhead. Turn the room over', at: o, kind: 'roll', act: 'call' };
    else res = { text: 'Gather whispers from the mark’s mind', at: o, kind: 'whisper' };
  } else if (o.type === 'vault') {
    if (!lv.revealed) { const c = L.objs[L.vaults[1]]; res = { text: 'Three vaults, one truth. Your totem knows which', at: { x: c.x, y: c.y }, kind: 'vaults', act: 'totem' }; }
    else res = { text: 'Plant the idea', at: o, kind: 'plant' };
  } else res = { text: '', at: o, kind: 'none' };
  // standing in a turned room with the job elsewhere
  const here = roomAt(L, h.x, h.y);
  if (here && lv.rooms[here.id] !== 0 && res.kind !== 'roll' && res.at && roomAt(L, res.at.x, res.at.y + (res.at.g === 2 ? -1 : 1)) !== here && !here.cycle.includes(1)) res = { ...res, text: 'Turn the room upright to leave', act: 'call', upright: true };
  res.pips = pips;
  return res;
}

export const HINTS = {
  move: '{move} to move, {jump} to jump. Jump again in the air.',
  fight: '{strike} to strike. {dash} through a red wind-up to dodge it.',
  skill: r => `{skill} unleashes ${ROLES[r].skill}.`,
  seam: 'A seam in the dream. {use} folds the architecture into a path.',
  veil: 'That wall is lying. {totem} spins your totem and shows the truth.',
  whisper: '{use} draws out a whisper. Two open the way down; a third strips a decoy from the final vault.',
  roll: '{call} signals the van one level up. When it swerves, gravity here turns.',
  brawl: 'Mid-fight, {call} rolls the whole gallery and floors everyone in it.',
  quake: '{call} fires the charges in the hotel above. Down here the blast lasts three times as long.',
  shield: 'Bulwarks block from the front. {dash} through and hit them from behind.',
  drop: '{use} at the engine to sink one dream deeper. The deeper you go, the slower the sedative burns.',
  guard: 'You stayed above. Defend the sleepers and {call} to steady the crew below.',
  limbo: 'Dying under sedation drops you into Limbo. Reach the edge and jump.',
  vaults: '{totem} reveals the true vault. A wrong guess wakes its guards.',
  plant: '{use} to plant the idea. Progress holds if you step away to fight.',
  escape: 'The music has started. Run for the edge!',
  lucid: 'Something glimmers here. {totem} may reveal a hidden path.',
  sabotage: 'Optional: {use} to rig this level in your favour further down.',
};
