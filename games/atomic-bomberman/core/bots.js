// Computer bombers. Each one reads a time-stamped danger map, plans a short
// path and then drives the same inputs a person would.
import { T, BOT_LEVELS } from './tuning.js';
import { W, H, N, DX, DY, idx, SPIRAL, SPIRAL_AT, SOLID, BRICK, ARROW, BELT, WARP } from './arenas.js';
import { cellOf, cx, cy, step, pcell, grounded, passable, rivals, blastCells, flameRange, fuseOf, speedOf,
  activeBombs, canKick, playerAt, extraAt, isCurse, itemName, ghostTarget, rimPoint, rimNearest,
  PERIM, wallStep, ALIVE, GHOST, REST, SLIDE, FLY, HELD, TRIGGER, JELLY, SICK } from './sim.js';

const INF = 1e9;
const VALUE = { bomb: 10, flame: 9, gold: 16, skate: 8, kick: 9, punch: 11, glove: 10, line: 9, jelly: 6, trigger: 15, random: 7 };

function landing(g, b) {
  if (b.mode === FLY) {
    let x = b.fly.x1, y = b.fly.y1, t = b.fly.dur - b.fly.t;
    for (let i = 0; i < 12; i++) {
      const c = idx(((x % W) + W) % W, ((y % H) + H) % H);
      if (passable(g, c) && !g.items[c] && extraAt(g, c) !== WARP && !playerAt(g, c)) return { c, t };
      x += DX[b.dir]; y += DY[b.dir]; t += T.hopSec;
    }
    return { c: -1, t };
  }
  if (b.mode === SLIDE) {
    let c = cellOf(b.x, b.y), d = b.dir, t = 0;
    for (let i = 0; i < 16; i++) {
      if (g.extra[c] === ARROW) d = g.extraArg[c];
      const n = step(c, d);
      if (n < 0 || !passable(g, n) || playerAt(g, n) || t >= b.fuse || g.flame[n] > 0) break;
      c = n; t += 1 / T.kickCellsPerSec;
    }
    return { c, t: 0 };
  }
  return { c: cellOf(b.x, b.y), t: 0 };
}

// Build danger windows. `extra` is a hypothetical bomb {c, range, t}.
export function dangerMap(g, me, lvl, extra) {
  const start = new Float32Array(N).fill(INF), end = new Float32Array(N).fill(-INF);
  const mark = (c, t0, t1) => {
    if (t0 < start[c]) start[c] = t0;
    if (t1 > end[c]) end[c] = t1;
  };
  for (let c = 0; c < N; c++) if (g.flame[c] > 0) mark(c, 0, g.flame[c]);
  const list = [];
  for (const b of g.bombs) {
    if (b.mode === HELD) continue;
    // Rookies take a moment to notice someone else's bomb.
    if (b.owner !== me.id && b.age < lvl.reactSec && b.chain < 0 && !extra?.alert) continue;
    const { c, t } = landing(g, b);
    if (c < 0) continue;
    let when = b.chain >= 0 ? b.chain : b.fuse + t;
    if (b.kind === TRIGGER && b.chain < 0) when = b.owner === me.id ? 3 : t + 0.25;
    list.push({ c, range: b.range, when, cells: [], hits: [] });
  }
  if (extra && extra.c >= 0) list.push({ c: extra.c, range: extra.range, when: extra.t, cells: [], hits: [] });
  const at = new Map();
  list.forEach((e, i) => at.set(e.c, i));
  for (const e of list) {
    blastCells(g, e.c, e.range, (c, d, kind) => {
      if (kind === 0) { e.cells.push(c); if (c !== e.c && at.has(c)) e.hits.push(at.get(c)); }
      else if (kind === 2 && at.has(c)) e.hits.push(at.get(c));
    }, -1, true); // items get picked up, so never hide behind one
  }
  if (lvl.chainAware) {
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const e of list) for (const h of e.hits) {
        const o = list[h];
        if (o.when > e.when + T.chainDelaySec + 1e-4) { o.when = e.when + T.chainDelaySec; changed = true; }
      }
      if (!changed) break;
    }
  }
  for (const e of list) for (const c of e.cells) mark(c, e.when, e.when + T.flameSec);
  // A ricocheting jelly bomb or one riding a belt can go off anywhere along its run.
  for (const b of g.bombs) {
    if (b.mode > SLIDE) continue;
    const c0 = cellOf(b.x, b.y);
    const rolling = b.mode === SLIDE && (b.kind === JELLY || b.fuse < 1.2);
    if (!rolling && !(b.mode === REST && g.extra[c0] === BELT)) continue;
    for (const d0 of b.mode === SLIDE ? [b.dir, (b.dir + 2) % 4] : [g.extraArg[c0]]) {
      let c = c0;
      for (let i = 0; i < (b.mode === SLIDE ? 4 : 2); i++) {
        c = step(c, d0);
        if (!passable(g, c)) break;
        if (i % 2 === 0) continue;
        blastCells(g, c, b.range, (n, d, kind) => { if (kind === 0) mark(n, Math.max(0, b.fuse - 0.2), b.fuse + T.flameSec); }, -1, true);
      }
    }
  }
  if (g.hurry && g.walls < g.wallMax) {
    // Only imminent walls count as danger; later ones just weigh on choices.
    let t = g.wallT < 0 ? -g.wallT : wallStep(g.walls) - g.wallT;
    for (let k = g.walls; k < g.wallMax && t < 3.2; k++) {
      const c = SPIRAL[k];
      if (g.tiles[c] === SOLID) continue;
      mark(c, Math.max(0, t - 0.3), INF);
      t += wallStep(k);
    }
  }
  return { start, end, list };
}

const safeForever = (dm, c) => dm.start[c] >= INF;

// Time-aware breadth-first search from the bot's cell.
function search(g, p, dm, lvl, { limit = 30, block = -1, flee = false, avoidExtras = true } = {}) {
  const from = pcell(p);
  const per = 1.08 / speedOf(p);
  const dist = new Int16Array(N).fill(-1), prev = new Int16Array(N).fill(-1);
  const q = [from];
  dist[from] = 0;
  const margin = lvl.marginSec;
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    if (dist[c] >= limit) continue;
    if (c !== from && extraAt(g, c) >= WARP) continue;
    for (let k = 0; k < 4; k++) {
      const d = (k + p.brain.bias) & 3;
      const n = step(c, d);
      if (n < 0 || dist[n] >= 0 || n === block || !passable(g, n)) continue;
      if (avoidExtras && extraAt(g, n) >= WARP) continue;
      const arrive = (dist[c] + 0.5) * per, leave = (dist[c] + 1.5) * per;
      const s = dm.start[n], e = dm.end[n];
      if (s < INF) {
        const before = leave + margin < s;
        // Waiting out a flame only makes sense a few steps ahead.
        const after = dist[c] >= 3 && arrive > e + 0.4;
        if (!before && !after) {
          // When fleeing, accept any cell that isn't burning on arrival.
          if (!flee || (s <= arrive + 0.05 && e + 0.05 >= arrive)) continue;
          if (e >= INF && s < leave) continue;
        }
      }
      dist[n] = dist[c] + 1; prev[n] = c; q.push(n);
    }
  }
  return { dist, prev, q, from };
}
function pathTo(res, c) {
  const path = [];
  while (c !== res.from && c >= 0) { path.push(c); c = res.prev[c]; }
  return path.reverse();
}
function refuge(g, res, dm, p) {
  let best = -1, bestScore = -INF;
  for (const c of res.q) {
    if (!safeForever(dm, c) || extraAt(g, c) >= WARP) continue;
    let exits = 0;
    for (let d = 0; d < 4; d++) { const n = step(c, d); if (passable(g, n) && safeForever(dm, n)) exits++; }
    let score = -res.dist[c] * 3 + exits * 1.2;
    if (isCurse(g.items[c])) score -= 4;
    if (g.extra[c] === BELT) score -= 1.5;
    if (g.hurry) score += Math.min(60, SPIRAL_AT[c] - g.walls) * 0.08;
    if (c === p.brain.goal) score += 1;
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function makeBrain(g, p) {
  const lvl = BOT_LEVELS[p.r.level] ?? BOT_LEVELS[1];
  p.speedFactor = lvl.speedFactor;
  return {
    lvl, wait: g.rand() * lvl.thinkSec, path: [], goal: -1, bias: g.rand.int(4), cool: 0.3 + g.rand() * 0.8,
    holdT: 0, wander: -1, stuck: 0, lastX: p.x, lastY: p.y, seen: -1, panic: 0, idle: 0, ghostAim: -1, ghostT: 0,
    temper: 0.7 + g.rand() * 0.6, daze: 0,
  };
}

function foes(g, p) { return g.players.filter(q => q.state === ALIVE && rivals(g, p, q)); }

function value(g, p, item) {
  const k = itemName(item);
  if (isCurse(item)) return -20;
  if ((k === 'bomb' && p.bombs >= T.maxBombs) || (k === 'flame' && (p.gold || p.flame >= T.maxFlame)) ||
      (k === 'skate' && p.skates >= T.maxSkates) || p[k] === true) return 1;
  return VALUE[k] ?? 5;
}

// What would a bomb here achieve?
function bombWorth(g, p, c, enemies) {
  let bricks = 0, hits = 0, waste = 0, friends = 0;
  const cells = new Set();
  blastCells(g, c, flameRange(p), (n, d, kind) => {
    if (kind === 1) bricks++;
    else if (kind === 3 && !isCurse(g.items[n])) waste++;
    else if (kind === 0) cells.add(n);
  });
  for (const q of enemies) {
    if (q.air) continue;
    const qc = pcell(q);
    if (cells.has(qc)) hits += 1;
    else if (Math.abs(cx(qc) - cx(c)) + Math.abs(cy(qc) - cy(c)) <= 2) hits += 0.6;
  }
  if (g.rules.teams) for (const q of g.players) if (q !== p && grounded(q) && !rivals(g, p, q) && cells.has(pcell(q))) friends++;
  return { bricks, hits, waste, friends };
}

function canEscape(g, p, lvl, c) {
  const t = p.trigger > 0 ? 3 : fuseOf(p);
  const dm = dangerMap(g, p, { ...lvl, chainAware: true }, { c, range: flameRange(p), t, alert: true });
  const careful = { ...lvl, marginSec: lvl.marginSec + 0.1 + lvl.thinkSec };
  const res = search(g, p, dm, careful, { limit: 7, block: c });
  const near = g.players.filter(q => q !== p && grounded(q) && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 6);
  let safe = 0, clear = 0;
  for (const n of res.q) {
    if (n === c || !safeForever(dm, n) || extraAt(g, n) >= WARP) continue;
    safe++;
    // A bolt-hole a rival is standing in, or can reach first, is a gamble.
    if (!near.some(q => Math.abs(q.x - cx(n)) + Math.abs(q.y - cy(n)) <= res.dist[n] + 0.5)) clear++;
  }
  if (!safe) return false;
  if (!near.length) return true;
  if (clear >= 1 && safe >= (lvl.trap ? 2 : 1)) return true;
  // Nerve grows as the round wears on, so duels don't stall.
  const nerve = 0.15 + Math.min(0.4, g.t / 120) + (g.hurry ? 0.25 : 0);
  return g.rand() < nerve * (0.5 + lvl.aggression * 0.6);
}

function lineSafe(g, p, lvl, c, d) {
  const placed = [];
  let n = c;
  for (let i = 0; i < p.bombs - activeBombs(g, p); i++) {
    if (!passable(g, n) || (i && playerAt(g, n))) break;
    const b = { id: -1, owner: p.id, x: cx(n), y: cy(n), kind: 0, range: flameRange(p), fuse: fuseOf(p), mode: REST, chain: -1, age: 9 };
    g.bombs.push(b); g.bombAt[n] = b; placed.push(n);
    n = step(n, d);
    if (n < 0) break;
  }
  const dm = dangerMap(g, p, BOT_LEVELS[2], { c: -1, alert: true });
  const res = search(g, p, dm, { ...lvl, marginSec: 0.5 }, { limit: 6 });
  const ok = res.q.filter(k => safeForever(dm, k)).length >= 2;
  for (const k of placed) { g.bombAt[k] = null; g.bombs.pop(); }
  return ok;
}

// Would a bomb here leave a foe with nowhere to go?
function traps(g, p, c, q) {
  if (!q.brain) q.brain = { bias: 0, goal: -1, temp: true };
  const lvl = BOT_LEVELS[2];
  const dm = dangerMap(g, p, lvl, { c, range: flameRange(p), t: fuseOf(p), alert: true });
  const qc = pcell(q);
  let trapped = false;
  if (!safeForever(dm, qc)) {
    const res = search(g, q, dm, lvl, { limit: 10, block: c });
    trapped = !res.q.some(n => safeForever(dm, n));
  }
  if (q.brain.temp) delete q.brain;
  return trapped;
}

function face(p, d) { p.face = d; }
function dirTo(a, b) {
  if (cx(a) === cx(b)) return cy(b) < cy(a) ? 0 : 2;
  if (cy(a) === cy(b)) return cx(b) < cx(a) ? 3 : 1;
  return -1;
}

function tricks(g, p, br, dm, enemies, here) {
  const lvl = br.lvl, inp = p.input;
  // Remote trigger.
  const trig = g.bombs.find(b => b.owner === p.id && b.kind === TRIGGER && b.mode <= SLIDE);
  if (trig) {
    const cells = new Set();
    const tc = cellOf(trig.x, trig.y);
    const full = dangerMap(g, p, BOT_LEVELS[2], { c: tc, range: trig.range, t: 0, alert: true });
    for (let c = 0; c < N; c++) if (full.start[c] < 0.4 && full.end[c] < INF) cells.add(c);
    const near = [here, ...[0, 1, 2, 3].map(d => step(here, d))];
    const mine = cells.has(here) || (Math.abs(p.x - cx(here)) + Math.abs(p.y - cy(here)) > 0.3 && near.some(n => cells.has(n)));
    if (!mine && !p.held) {
      const hit = enemies.some(q => grounded(q) && cells.has(pcell(q)));
      const w = bombWorth(g, p, tc, []);
      if (hit || (trig.age > 1.2 && w.bricks > 0) || trig.age > 6) { inp.act = true; return true; }
    }
    return false;
  }
  if (g.rand() > lvl.tricks) return false;
  // Punch a bomb away when cornered, or toward a foe.
  if (p.punch && !p.held) {
    for (let d = 0; d < 4; d++) {
      const n = step(here, d), b = n >= 0 && g.bombAt[n];
      if (!b || b.chain >= 0) continue;
      const tx = cx(n) + DX[d] * T.throwCells, ty = cy(n) + DY[d] * T.throwCells;
      const threatened = !safeForever(dm, here) && br.panic > 0;
      const aimed = enemies.some(q => Math.abs(q.x - tx) + Math.abs(q.y - ty) <= 2);
      const selfHit = (tx === cx(here) || ty === cy(here)) && Math.abs(tx - cx(here)) + Math.abs(ty - cy(here)) <= b.range;
      if (threatened || (aimed && !selfHit && b.owner === p.id)) { face(p, d); inp.act = true; inp.dir = -1; return true; }
    }
  }
  // Kick toward a foe down the lane.
  if (p.kick && !p.held) {
    for (let d = 0; d < 4; d++) {
      const b = canKick(g, p, d);
      if (!b) continue;
      if (br.panic > 0) { inp.dir = d; br.kickT = 0.1; br.kickD = d; return true; }
      let c = cellOf(b.x, b.y);
      for (let i = 0; i < 10; i++) {
        c = step(c, d);
        if (c < 0 || !passable(g, c)) break;
        const q = playerAt(g, c);
        if (q) {
          if (rivals(g, p, q) && i > b.range - 1 && i >= 2 && b.kind !== JELLY) { inp.dir = d; br.kickT = 0.1; br.kickD = d; return true; }
          break;
        }
      }
    }
  }
  return false;
}

function plan(g, p, br) {
  const lvl = br.lvl, inp = p.input, here = pcell(p);
  const enemies = foes(g, p);
  const dm = dangerMap(g, p, lvl);
  br.dm = dm;
  const inDanger = !safeForever(dm, here) && dm.end[here] > 0;
  const off = Math.abs(p.x - cx(here)) + Math.abs(p.y - cy(here));
  // Just escaped: settle in the refuge instead of dithering on its edge.
  if (!inDanger && br.fled) {
    if (off > 0.15 && br.path.length <= 1) { br.path = []; br.goal = here; return; }
    br.fled = false;
  }

  if (p.held) {
    br.holdT -= lvl.thinkSec;
    let target = null, bd = INF;
    for (const q of enemies) { const dd = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); if (dd < bd) { bd = dd; target = q; } }
    if (target && (br.holdT <= 0 || bd <= 4)) {
      const dx = target.x - p.x, dy = target.y - p.y;
      face(p, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
      inp.hold = false; inp.dir = -1; br.path = []; br.cool = 1;
      return;
    }
    if (!target) { inp.hold = false; return; }
  }

  if (inDanger) {
    let res = search(g, p, dm, lvl, { limit: 14 });
    let goal = refuge(g, res, dm, p);
    if (goal < 0) { res = search(g, p, dm, lvl, { limit: 14, flee: true, avoidExtras: false }); goal = refuge(g, res, dm, p); }
    if (goal < 0) {
      br.panic += lvl.thinkSec;
      if (tricks(g, p, br, dm, enemies, here)) return;
      const own = g.bombAt[here];
      if (p.glove && own && own.owner === p.id && own.mode === REST && !p.held) { inp.bomb = true; inp.hold = true; br.holdT = 0; return; }
      // Head for whichever cell blows up last, or an exit through a warp.
      let best = here, bt = dm.start[here];
      for (const c of res.q) {
        const t = extraAt(g, c) >= WARP ? INF : dm.start[c];
        if (t > bt) { bt = t; best = c; }
      }
      br.goal = best; br.path = pathTo(res, best);
      return;
    }
    br.panic = 0;
    if (tricks(g, p, br, dm, enemies, here)) return;
    // Greedy bombers lay another charge on the way out.
    if (lvl.aggression > 0.5 && br.cool <= 0 && !g.bombAt[here] && activeBombs(g, p) < Math.min(p.bombs, lvl.trap ? 3 : 2) && dm.start[here] > 1.4 &&
        res.dist[goal] <= 2 && !p.held && p.trigger === 0 && !p.gold && g.rand() < 0.3 * lvl.aggression) {
      const w = bombWorth(g, p, here, enemies);
      if ((w.hits >= 1 || w.bricks >= 2) && !w.friends && canEscape(g, p, lvl, here)) { inp.bomb = true; br.cool = 0.5; br.wait = 0; }
    }
    br.goal = goal; br.path = pathTo(res, goal); br.fled = true;
    return;
  }
  br.panic = 0;
  if (tricks(g, p, br, dm, enemies, here)) return;

  // Bomb right here?
  const canBomb = !(p.sick & SICK.blocked) && activeBombs(g, p) < p.bombs && !g.bombAt[here] && extraAt(g, here) !== WARP && !p.held;
  if (canBomb && br.cool <= 0 && off > 0.3 && g.t < 40) {
    // Line up with the cell centre before dropping.
    const w = bombWorth(g, p, here, enemies);
    if ((w.hits >= 1 || w.bricks > 0) && br.align !== here) { br.align = here; br.path = []; br.goal = here; br.wait = 0.08; return; }
  }
  if (canBomb && br.cool <= 0 && (off <= 0.3 || g.t >= 40)) {
    const w = bombWorth(g, p, here, enemies);
    let want = (w.hits >= 1 || (w.hits > 0 && lvl.aggression > 0.5) || (w.bricks > w.waste) || (w.bricks > 0 && br.idle > 2)) && !w.friends;
    if (g.hurry && w.hits > 0 && !w.friends) want = true;
    if (want && w.hits === 0 && g.rand() > lvl.bombChance) { want = false; br.cool = 0.6; }
    if (want && w.hits > 0 && w.bricks === 0 && g.rand() > lvl.aggression + 0.3) { want = false; br.cool = 0.5; }
    if (!want && (lvl.trap || (lvl.aggression > 0.5 && g.t > 30)) && !w.friends) {
      for (const q of enemies) if (grounded(q) && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) <= 4 && traps(g, p, here, q)) { want = true; break; }
    }
    if (want) {
      if (canEscape(g, p, lvl, here)) {
        inp.bomb = true; br.cool = 0.25 + (1 - lvl.aggression) * 0.8; br.wait = 0.02; br.path = [];
        // Follow-ups on the same cell.
        if (p.line && w.hits > 0 && !p.gold && p.bombs - activeBombs(g, p) > 2) {
          const q = enemies.find(e => dirTo(here, pcell(e)) >= 0);
          if (q && lineSafe(g, p, lvl, here, dirTo(here, pcell(q)))) { br.follow = dirTo(here, pcell(q)); br.followKind = 'line'; }
        } else if (p.glove && w.hits === 0 && w.bricks <= 1 && g.rand() < lvl.tricks * 0.5) {
          br.follow = p.face; br.followKind = 'glove';
        }
        return;
      }
      br.cool = 0.4;
    }
  }

  // Pick somewhere to go.
  const res = search(g, p, dm, lvl, { limit: lvl.sight + 6, avoidExtras: g.t < 8 || g.rand() < 0.7 });
  let best = -1, bestScore = -INF;
  const spare = !(p.sick & SICK.blocked);
  const consider = (c, s) => {
    if (isCurse(g.items[c])) s -= 30;
    if (c === br.goal) s += 2.5;
    s += ((c * 31 + p.id * 17 + ((g.t / 6) | 0) * 7) % 7) * 0.5;
    s -= res.dist[c];
    if (g.hurry) s += Math.min(80, SPIRAL_AT[c] - g.walls) * 0.06;
    if (s > bestScore) { bestScore = s; best = c; }
  };
  let evals = 0;
  for (const c of res.q) {
    const dd = res.dist[c];
    if (dd > lvl.sight + 4) break;
    if (!safeForever(dm, c)) continue;
    const item = g.items[c];
    if (item && !isCurse(item)) consider(c, value(g, p, item) + 6);
    if (extraAt(g, c) >= WARP) { consider(c, 1 + br.idle); continue; }
    if (!spare || p.held) continue;
    let near = INF;
    for (const q of enemies) near = Math.min(near, Math.abs(cx(c) - q.x) + Math.abs(cy(c) - q.y));
    if (near <= Math.min(flameRange(p), 5)) {
      if (evals++ < 24) {
        const w = bombWorth(g, p, c, enemies);
        if (w.hits > 0 && !w.friends) consider(c, (6 + w.hits * 8) * (0.4 + lvl.aggression * br.temper) + Math.min(8, g.t / 10) + (near >= 1 && near <= 2.5 ? 3 : 0));
      }
    } else if (c !== here && evals < 60) {
      let bricks = 0;
      for (let d = 0; d < 4; d++) { const n = step(c, d); if (n >= 0 && g.tiles[n] === BRICK) bricks++; }
      if (bricks) { evals++; consider(c, 5 + bricks * 1.5 + ((c * 7 + p.id * 13) % 5) * 0.4); }
    }
  }
  if (best < 0 || best === here) {
    // Chase the nearest foe, or mill about.
    let target = null, bd = INF;
    for (const q of enemies) { const dd = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); if (dd < bd) { bd = dd; target = q; } }
    if (br.wander < 0 || br.wander === here || res.dist[br.wander] < 0 || !safeForever(dm, br.wander)) {
      const opts = res.q.filter(c => safeForever(dm, c) && !isCurse(g.items[c]) && res.dist[c] > 0);
      if (target && opts.length && g.rand() < lvl.aggression + 0.2) {
        opts.sort((a, b) => (Math.abs(cx(a) - target.x) + Math.abs(cy(a) - target.y)) - (Math.abs(cx(b) - target.x) + Math.abs(cy(b) - target.y)));
        br.wander = opts[g.rand.int(Math.min(3, opts.length))];
      } else br.wander = opts.length ? g.rand.pick(opts) : -1;
    }
    if (best < 0 || (best === here && br.idle > 1.5)) best = br.wander;
  }
  br.goal = best;
  br.path = best >= 0 ? pathTo(res, best) : [];
  // Don't stroll through a curse.
  if (br.path.some(c => isCurse(g.items[c])) && lvl.aggression > 0.3 && g.rand() < 0.8) {
    const i = br.path.findIndex(c => isCurse(g.items[c]));
    if (br.idle < 3) br.path = br.path.slice(0, i);
  }
}

function haunt(g, p, br, dt) {
  br.ghostT -= dt;
  const inp = p.input;
  if (br.ghostT <= 0) {
    br.ghostT = 1 + g.rand() * 2;
    const enemies = foes(g, p);
    if (!enemies.length) return;
    const q = g.rand.pick(enemies);
    br.ghostAim = rimNearest(Math.round(q.x), Math.round(q.y));
    br.ghostFoe = q;
  }
  if (br.ghostAim < 0) return;
  const delta = ((br.ghostAim - p.rim) % PERIM + PERIM * 1.5) % PERIM - PERIM / 2;
  if (Math.abs(delta) > 0.3) {
    const h = Math.sign(delta);
    const r = rimPoint(p.rim);
    const fwd = { 2: 1, 3: 2, 0: 3, 1: 0 }[r.d];
    inp.dir = h > 0 ? fwd : (fwd + 2) % 4;
    p.ghostKey = inp.dir; p.ghostH = h;
  } else {
    inp.dir = -1;
    if (p.ghostCd <= 0) {
      const t = ghostTarget(g, p.rim);
      const close = foes(g, p).some(q => Math.abs(q.x - t.x) + Math.abs(q.y - t.y) <= 4);
      if (close && g.rand() < dt * (0.5 + br.lvl.aggression * 2)) inp.bomb = true;
      else if (!close && g.rand() < dt * 0.15) inp.bomb = true;
    }
  }
}

export function think(g, p, dt) {
  const br = p.brain && !p.brain.temp ? p.brain : (p.brain = makeBrain(g, p));
  const inp = p.input;
  inp.alt = -1;
  if (g.decided) { inp.dir = -1; inp.hold = false; return; }
  if (p.state === GHOST) { haunt(g, p, br, dt); return; }
  if (!grounded(p)) { inp.dir = -1; br.path = []; br.wait = 0; return; }
  br.cool -= dt;
  br.wait -= dt;

  if (br.follow !== undefined && br.follow >= 0) {
    const here = pcell(p);
    if (g.bombAt[here]?.owner === p.id) {
      p.face = br.follow; inp.dir = -1; inp.bomb = true;
      if (br.followKind === 'glove') { inp.hold = true; br.holdT = 1.5; }
    }
    br.follow = -1;
    return;
  }
  if (br.kickT > 0) {
    br.kickT -= dt;
    if (canKick(g, p, br.kickD)) { inp.dir = br.kickD; return; }
    br.kickT = 0; br.wait = 0;
  }
  if (br.daze > 0) { br.daze -= dt; return; }

  // Replan at once when the board changes near us.
  const urgent = br.seen !== g.version && br.wait < br.lvl.thinkSec - 0.05;
  if (br.wait <= 0 || (urgent && br.lvl.reactSec < 0.3)) {
    br.seen = g.version;
    br.wait = br.lvl.thinkSec * (0.8 + g.rand() * 0.4);
    if (br.lvl.blunder && g.rand() < br.lvl.blunder) { br.daze = 0.3; inp.dir = -1; return; }
    plan(g, p, br);
    if (br.kickT > 0 || inp.bomb || inp.act) { if (!(br.kickT > 0)) inp.dir = -1; return; }
  }

  // Follow the path.
  const here = pcell(p);
  while (br.path.length && br.path[0] === here) br.path.shift();
  let next = br.path[0];
  if (next !== undefined) {
    const d = dirTo(here, next);
    if (d < 0 || Math.abs(cx(next) - cx(here)) + Math.abs(cy(next) - cy(here)) !== 1 || !passable(g, next) || g.flame[next] > 0) {
      br.path = []; br.wait = Math.min(br.wait, 0.05); inp.dir = -1;
      return;
    }
    inp.dir = d;
    br.idle = Math.max(0, br.idle - dt * 0.5);
  } else {
    // Settle near the centre so we don't straddle a burning edge.
    const ox = cx(here) - p.x, oy = cy(here) - p.y;
    if (br.dm && br.dm.start[here] < INF && br.wait > 0.05 && br.lvl.reactSec < 0.3) br.wait = 0.05;
    if (Math.abs(ox) > 0.12) inp.dir = ox > 0 ? 1 : 3;
    else if (Math.abs(oy) > 0.12) inp.dir = oy > 0 ? 2 : 0;
    else inp.dir = -1;
    br.idle += dt;
  }
  if (inp.dir >= 0 && Math.abs(p.x - br.lastX) + Math.abs(p.y - br.lastY) < 1e-4) {
    br.stuck += dt;
    if (br.stuck > 0.4) { br.stuck = 0; br.path = []; br.wander = -1; br.bias = g.rand.int(4); br.wait = 0; }
  } else br.stuck = 0;
  br.lastX = p.x; br.lastY = p.y;
}
