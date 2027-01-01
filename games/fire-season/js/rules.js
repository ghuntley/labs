import { T, KIND, JOB, clamp, idx, inb, rng } from './tuning.js';

export const TOWNS = [
  { name: 'Bindawarra', x: 8, y: 7 },
  { name: 'Wattle Bend', x: 26, y: 6 },
  { name: 'Kooka Flat', x: 10, y: 19 },
  { name: 'Tinpot Gully', x: 27, y: 18 },
];

export const CREW = [
  { name: 'Dazza McLeod', job: 'tanker' },
  { name: 'Shazza Nguyen', job: 'lookout' },
  { name: 'Bluey Hart', job: 'trails' },
  { name: 'Kez O’Brien', job: 'breaks' },
  { name: 'Nugget Singh', job: 'idle' },
  { name: 'Macca Doyle', job: 'burns' },
];

const HR = [
  {
    id: 'wedding',
    who: 0,
    text: 'Dazza wants Saturday off for his niece’s wedding. The speeches start at the bowls club.',
    choices: [
      { label: 'Give him the day', morale: 16, fatigue: -18, budget: 0, note: 'Dazza is glowing. Tanker roster is thinner.' },
      { label: 'Roster him anyway', morale: -14, fatigue: 8, budget: 0, note: 'He showed up. He also brought the wedding cake to the depot.' },
    ],
  },
  {
    id: 'ute',
    who: 1,
    text: 'Shazza’s ute died on the Tinpot road. She needs a lift and a sausage sandwich.',
    choices: [
      { label: 'Send Nugget with the spare', morale: 12, fatigue: 4, budget: -40, note: 'Lookout is back. The spare now smells like onions.' },
      { label: 'Tell her to walk it off', morale: -18, fatigue: 10, budget: 0, note: 'She walked. morale did not.' },
    ],
  },
  {
    id: 'selfie',
    who: 5,
    text: 'Macca posted a depot selfie captioned “Total Fire Ban who?”. Council saw it.',
    choices: [
      { label: 'Make him delete it', morale: -6, fatigue: 0, budget: 0, note: 'The post is gone. The comments are not.' },
      { label: 'Own it with a PSA', morale: 8, fatigue: 2, budget: -60, note: 'Council funded a fridge magnet. Macca is briefly useful.' },
    ],
  },
  {
    id: 'roster',
    who: 2,
    text: 'Bluey says the trail crew is running on servo pies and spite.',
    choices: [
      { label: 'Shout a proper smoko', morale: 14, fatigue: -10, budget: -T.caterCost, note: 'Pies arrived. Trails look less tragic.' },
      { label: 'Tell them to hydrate', morale: -10, fatigue: 6, budget: 0, note: 'They hydrated. They also unionised the pie warmer.' },
    ],
  },
];

const cell = (k, fuel, trail = 0) => ({
  k,
  fuel,
  fire: 0,
  burned: 0,
  trail,
  brk: 0,
  moist: k === KIND.WATER ? 100 : 20,
});

function paintRoad(cells, x0, y0, x1, y1, q) {
  let x = x0,
    y = y0;
  while (x !== x1 || y !== y1) {
    if (inb(x, y)) {
      const c = cells[idx(x, y)];
      if (c.k !== KIND.TOWN && c.k !== KIND.DEPOT) c.k = KIND.TRAIL;
      c.trail = Math.max(c.trail, q);
      c.fuel = 0;
    }
    if (x !== x1) x += Math.sign(x1 - x);
    else y += Math.sign(y1 - y);
  }
}

export function generate(seed) {
  const rand = rng(seed);
  const cells = Array.from({ length: T.cols * T.rows }, () => {
    const bush = rand() > 0.38;
    return cell(bush ? KIND.BUSH : KIND.GRASS, bush ? 70 + rand() * 30 : 28 + rand() * 22);
  });
  for (let y = 0; y < T.rows; y++) {
    const cx = 17 + Math.round(Math.sin(y * 0.45) * 3 + (rand() - 0.5));
    for (let x = cx - 1; x <= cx + 1; x++) if (inb(x, y)) cells[idx(x, y)] = cell(KIND.WATER, 0);
  }
  for (let i = 0; i < 18; i++) {
    const x = 2 + Math.floor(rand() * (T.cols - 4));
    const y = 2 + Math.floor(rand() * (T.rows - 4));
    if (cells[idx(x, y)].k !== KIND.WATER) cells[idx(x, y)] = cell(KIND.ROCK, 0);
  }
  const depot = { x: 18, y: 13 };
  for (let y = depot.y - 1; y <= depot.y + 1; y++)
    for (let x = depot.x - 1; x <= depot.x + 1; x++) cells[idx(x, y)] = cell(KIND.DEPOT, 0, 100);
  for (const town of TOWNS) {
    for (let y = town.y; y <= town.y + 1; y++)
      for (let x = town.x; x <= town.x + 1; x++) cells[idx(x, y)] = cell(KIND.TOWN, 40, 90);
    paintRoad(cells, depot.x, depot.y, town.x, town.y, 72);
  }
  paintRoad(cells, 4, 13, 32, 13, 64);
  paintRoad(cells, 18, 3, 18, 23, 58);
  paintRoad(cells, 6, 4, 30, 22, 44);
  return { cells, depot, rand };
}

function crewState() {
  return CREW.map((c, i) => ({
    id: i,
    name: c.name,
    job: c.job,
    morale: 74,
    fatigue: 12,
  }));
}

export function createGame({ seed = 2027, demo = false } = {}) {
  const { cells, depot } = generate(seed);
  const towns = TOWNS.map(t => ({ ...t, lost: false }));
  const g = {
    towns,
    seed,
    demo,
    phase: 'prep',
    time: 0,
    day: 0,
    dayTime: 0,
    budget: T.startBudget,
    fdr: 1,
    wind: 6,
    cells,
    depot,
    tankers: Array.from({ length: T.tankerCount }, (_, i) => ({
      id: i,
      x: depot.x + (i - 1) * 0.2,
      y: depot.y,
      path: [],
      water: T.tankerWater,
      busy: false,
      tx: depot.x,
      ty: depot.y,
    })),
    bombers: [],
    crew: crewState(),
    tool: 'break',
    selected: 0,
    spreadAcc: 0,
    weatherAcc: 0,
    fdrAcc: 0,
    sparkAcc: 0,
    hrAcc: 0,
    hr: null,
    hrDone: [],
    toast: 'Off-season. Cut breaks, grade trails, keep the crew sweet.',
    toastT: 4,
    log: [],
    townsLost: 0,
    hectares: 0,
    burned: 0,
    savedTowns: towns.length,
    score: 0,
    busts: 0,
    chase: null,
    chaseDone: false,
    paused: false,
    trauma: 0,
    flash: 0,
    neighbours: defaultNeighbours(),
    aidOffer: 0,
    sparksIn: 0,
    result: null,
    firstSpark: false,
  };
  score(g);
  return g;
}

function defaultNeighbours() {
  return [
    { name: 'Gidgee Shire', fire: 4, morale: 70, aid: 0, seat: 1 },
    { name: 'Possum Creek', fire: 2, morale: 66, aid: 0, seat: 2 },
    { name: 'Bottlebrush Flats', fire: 6, morale: 61, aid: 0, seat: 3 },
  ];
}

export function note(g, text) {
  g.toast = text;
  g.toastT = 3.2;
  g.log.unshift(text);
  if (g.log.length > 8) g.log.pop();
}

function spend(g, cost) {
  if (g.budget < cost) {
    note(g, 'Council says the till is empty.');
    return false;
  }
  g.budget -= cost;
  return true;
}

function at(g, x, y) {
  return g.cells[idx(x, y)];
}

export function setTool(g, tool) {
  g.tool = tool;
}

export function applyCell(g, x, y) {
  if (!inb(x, y) || g.paused || g.phase === 'over' || g.phase === 'chase' || g.hr) return false;
  const c = at(g, x, y);
  if (g.tool === 'break') {
    if (c.k === KIND.WATER || c.k === KIND.ROCK || c.k === KIND.TOWN || c.k === KIND.DEPOT) {
      note(g, 'Can’t cut a break through that.');
      return false;
    }
    if (c.brk >= 96) {
      note(g, 'That break is already mint.');
      return false;
    }
    if (!spend(g, T.breakCost)) return false;
    c.brk = 100;
    c.fuel = Math.min(c.fuel, 8);
    note(g, 'Fire break in. Wind’s got nothing to chew.');
    return true;
  }
  if (g.tool === 'trail') {
    if (c.k !== KIND.TRAIL && c.k !== KIND.DEPOT && c.k !== KIND.TOWN) {
      note(g, 'Grade the dirt roads, not the scrub.');
      return false;
    }
    if (c.trail >= 98) {
      note(g, 'That stretch is already graded.');
      return false;
    }
    if (!spend(g, T.trailCost)) return false;
    c.trail = 100;
    note(g, 'Trail graded. Tanker can actually get through.');
    return true;
  }
  if (g.tool === 'burn') {
    if (g.phase !== 'prep') {
      note(g, 'Hazard burns are an off-season job.');
      return false;
    }
    if (c.k === KIND.WATER || c.k === KIND.TOWN || c.k === KIND.DEPOT) {
      note(g, 'Not there, legend.');
      return false;
    }
    if (!spend(g, T.burnCost)) return false;
    const risky = g.fdr >= 3 || g.wind % 2 === 0;
    for (let yy = y - 2; yy <= y + 2; yy++)
      for (let xx = x - 2; xx <= x + 2; xx++) {
        if (!inb(xx, yy)) continue;
        const n = at(g, xx, yy);
        if (n.k === KIND.WATER || n.k === KIND.ROCK) continue;
        n.fuel = Math.max(4, n.fuel * 0.35);
        n.moist = Math.min(80, n.moist + 10);
      }
    if (risky && Math.random() < 0.28) {
      ignite(g, x, y, 40);
      note(g, 'Hazard burn got cheeky. That’s why we do this in mild weather.');
    } else note(g, 'Cool burn. Fuel’s down, town can breathe.');
    return true;
  }
  if (g.tool === 'tanker') return dispatch(g, x, y);
  if (g.tool === 'bomber') return drop(g, x, y);
  return false;
}

export function leaseBomber(g) {
  if (g.bombers.length >= T.bomberMax) {
    note(g, 'Hangar’s full. Two birds is the lease.');
    return false;
  }
  if (!spend(g, T.leaseCost)) return false;
  g.bombers.push({ ready: 0, leased: true });
  note(g, 'Water bomber leased. Try not to park it in a dam.');
  return true;
}

export function assign(g, id, job) {
  const v = g.crew[id];
  if (!v || !JOB.includes(job)) return false;
  v.job = job;
  if (job === 'rest') v.fatigue = Math.max(0, v.fatigue - 6);
  note(g, `${v.name.split(' ')[0]} is on ${job}.`);
  return true;
}

export function cater(g) {
  if (!spend(g, T.caterCost)) return false;
  for (const v of g.crew) v.morale = clamp(v.morale + T.moraleCater, 0, 100);
  note(g, 'Sausage sizzle. Morale restored, cholesterol pending.');
  return true;
}

function walkable(c) {
  return (c.k === KIND.TRAIL || c.k === KIND.DEPOT || c.k === KIND.TOWN) && c.trail >= T.minTrail;
}

export function trailPath(g, sx, sy, tx, ty) {
  const start = nearestTrail(g, sx, sy);
  const goal = nearestTrail(g, tx, ty);
  if (!start || !goal) return null;
  const key = (x, y) => y * T.cols + x;
  const q = [start];
  const prev = new Map([[key(start.x, start.y), null]]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (q.length) {
    const cur = q.shift();
    if (cur.x === goal.x && cur.y === goal.y) break;
    for (const [dx, dy] of dirs) {
      const x = cur.x + dx,
        y = cur.y + dy;
      if (!inb(x, y) || prev.has(key(x, y)) || !walkable(at(g, x, y))) continue;
      prev.set(key(x, y), cur);
      q.push({ x, y });
    }
  }
  if (!prev.has(key(goal.x, goal.y))) return null;
  const path = [];
  let cur = goal;
  while (cur) {
    path.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path.reverse();
}

function nearestTrail(g, x, y) {
  let best = null,
    dist = 99;
  const ix = Math.round(x),
    iy = Math.round(y);
  for (let r = 0; r < 8; r++) {
    for (let yy = iy - r; yy <= iy + r; yy++)
      for (let xx = ix - r; xx <= ix + r; xx++) {
        if (!inb(xx, yy) || !walkable(at(g, xx, yy))) continue;
        const d = Math.hypot(xx - x, yy - y);
        if (d < dist) {
          dist = d;
          best = { x: xx, y: yy };
        }
      }
    if (best) return best;
  }
  return best;
}

export function dispatch(g, x, y) {
  if (g.phase === 'prep') {
    note(g, 'Season hasn’t started. Tankers are getting a wash.');
    return false;
  }
  const tanker = g.tankers.find(t => !t.busy && t.water > 8);
  if (!tanker) {
    note(g, 'All tankers are out or dry.');
    return false;
  }
  const path = trailPath(g, tanker.x, tanker.y, x, y);
  if (!path) {
    note(g, 'Trail’s cactus. Grade it or the tanker stays put.');
    return false;
  }
  tanker.path = path;
  tanker.busy = true;
  tanker.tx = x;
  tanker.ty = y;
  note(g, 'Tanker rolling.');
  return true;
}

export function drop(g, x, y) {
  const bird = g.bombers.find(b => b.ready <= 0);
  if (!bird) {
    note(g, g.bombers.length ? 'Bomber still filling at the dam.' : 'No bomber on lease.');
    return false;
  }
  bird.ready = T.bomberReloadSec;
  wet(g, x, y, T.bomberRadius, 70);
  g.trauma = Math.min(1, g.trauma + 0.28);
  note(g, 'Bomber drop. Beautiful, expensive rain.');
  return true;
}

function wet(g, x, y, radius, amount) {
  for (let yy = Math.floor(y - radius); yy <= Math.ceil(y + radius); yy++)
    for (let xx = Math.floor(x - radius); xx <= Math.ceil(x + radius); xx++) {
      if (!inb(xx, yy) || Math.hypot(xx - x, yy - y) > radius) continue;
      const c = at(g, xx, yy);
      c.fire = Math.max(0, c.fire - amount);
      c.moist = Math.min(100, c.moist + 30);
      if (c.fire < 8) c.fire = 0;
    }
}

export function ignite(g, x, y, heat = 70) {
  if (!inb(x, y)) return false;
  const c = at(g, x, y);
  if (c.k === KIND.WATER || c.k === KIND.ROCK || c.brk >= 50 || c.burned) return false;
  c.fire = Math.max(c.fire, heat);
  return true;
}

export function startSeason(g) {
  if (g.phase !== 'prep') return false;
  g.phase = 'season';
  g.day = 1;
  g.dayTime = 0;
  g.fdr = 2;
  note(g, 'Fire season. Total Fire Ban. Try not to panic on channel 7.');
  return true;
}

export function resolveHr(g, choice) {
  if (!g.hr) return false;
  const pick = g.hr.choices[choice];
  if (!pick) return false;
  const v = g.crew[g.hr.who];
  v.morale = clamp(v.morale + pick.morale, 0, 100);
  v.fatigue = clamp(v.fatigue + pick.fatigue, 0, 100);
  g.budget = Math.max(0, g.budget + pick.budget);
  g.hrDone.push(g.hr.id);
  note(g, pick.note);
  g.hr = null;
  return true;
}

function maybeHr(g) {
  if (g.hr || g.phase === 'over' || g.phase === 'chase') return;
  const next = HR.find(h => !g.hrDone.includes(h.id));
  if (!next) return;
  g.hr = next;
}

function crewTick(g, dt) {
  const busy = g.phase === 'season' ? 1.25 : 0.7;
  for (const v of g.crew) {
    if (v.job === 'rest') v.fatigue = clamp(v.fatigue - T.fatigueRestPerSec * dt, 0, 100);
    else if (v.job !== 'idle') v.fatigue = clamp(v.fatigue + T.fatigueWorkPerSec * busy * dt, 0, 100);
    if (v.fatigue > T.moraleFatigue) v.morale = clamp(v.morale - T.moraleDropPerSec * dt, 0, 100);
    if (v.job === 'breaks') maintain(g, 'brk', 10 * dt * (v.fatigue < 70 ? 1 : 0.4));
    if (v.job === 'trails') maintain(g, 'trail', 9 * dt * (v.fatigue < 70 ? 1 : 0.4));
  }
}

function maintain(g, key, amount) {
  for (const c of g.cells) {
    if (key === 'brk' && c.brk > 0) c.brk = clamp(c.brk + amount, 0, 100);
    if (key === 'trail' && (c.k === KIND.TRAIL || c.k === KIND.TOWN || c.k === KIND.DEPOT))
      c.trail = clamp(c.trail + amount * 0.35, 0, 100);
  }
}

function decayWorks(g, dt) {
  if (g.phase !== 'season') return;
  for (const c of g.cells) {
    if (c.brk > 0) c.brk = clamp(c.brk - T.breakDecayPerSec * dt * (g.fdr + 1), 0, 100);
    if (c.k === KIND.TRAIL) c.trail = clamp(c.trail - T.trailDecayPerSec * dt, 0, 100);
  }
}

function tankerTick(g, dt) {
  for (const t of g.tankers) {
    if (!t.busy) {
      if (Math.hypot(t.x - g.depot.x, t.y - g.depot.y) < 1.2 && t.water < T.tankerWater)
        t.water = Math.min(T.tankerWater, t.water + (T.tankerWater / T.refillSec) * dt);
      continue;
    }
    if (!t.path.length) {
      wet(g, t.tx, t.ty, T.sprayRadius, 55);
      t.water = Math.max(0, t.water - T.sprayCost);
      g.flash = Math.min(1, g.flash + 0.25);
      const home = trailPath(g, t.x, t.y, g.depot.x, g.depot.y) || [];
      t.path = home;
      t.tx = g.depot.x;
      t.ty = g.depot.y;
      if (!home.length) t.busy = false;
      continue;
    }
    const dest = t.path[0];
    const cell = at(g, dest.x, dest.y);
    const speed = cell.trail >= 70 ? T.tankerSpeed : T.tankerSlow;
    const dx = dest.x - t.x,
      dy = dest.y - t.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = speed * dt;
    if (d <= step) {
      t.x = dest.x;
      t.y = dest.y;
      t.path.shift();
      if (!t.path.length && t.tx === g.depot.x && t.ty === g.depot.y && t.water < T.tankerWater) t.busy = false;
    } else {
      t.x += (dx / d) * step;
      t.y += (dy / d) * step;
    }
  }
  for (const b of g.bombers) b.ready = Math.max(0, b.ready - dt);
}

function windAlign(g, dx, dy) {
  const wx = T.windDx[g.wind],
    wy = T.windDy[g.wind];
  const dot = dx * wx + dy * wy;
  return dot > 0 ? 1 + T.windIgnite : dot < 0 ? 0.45 : 0.8;
}

export function spread(g) {
  const next = g.cells.map(c => c.fire);
  const fdr = T.fdrIgnite[g.fdr];
  const look = g.crew.some(v => v.job === 'lookout' && v.fatigue < 80) ? 1 - T.lookoutBonus : 1;
  for (let y = 0; y < T.rows; y++)
    for (let x = 0; x < T.cols; x++) {
      const i = idx(x, y);
      const c = g.cells[i];
      if (c.fire <= 0) continue;
      c.fire = Math.max(0, c.fire - (c.k === KIND.TOWN ? T.townEatPerTick : T.fireEatPerTick) * 0.15);
      c.fuel = Math.max(0, c.fuel - T.fireEatPerTick * 0.2);
      if (c.fuel <= 0 || c.fire <= 0) {
        c.fire = 0;
        if (c.k !== KIND.WATER && c.k !== KIND.ROCK) c.burned = 1;
        if (c.k === KIND.TOWN) markTown(g, x, y);
        continue;
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx,
            ny = y + dy;
          if (!inb(nx, ny)) continue;
          const n = g.cells[idx(nx, ny)];
          if (n.k === KIND.WATER || n.k === KIND.ROCK || n.burned || n.brk >= 50) continue;
          const chance =
            T.baseIgnite *
            fdr *
            look *
            windAlign(g, dx, dy) *
            (n.fuel / 100) *
            (1 - n.moist / 160) *
            (dx && dy ? 0.72 : 1);
          if (hash(g.seed, g.time, x, y, nx, ny) < chance) next[idx(nx, ny)] = Math.max(next[idx(nx, ny)], 48 + n.fuel * 0.3);
        }
    }
  for (let i = 0; i < g.cells.length; i++) g.cells[i].fire = Math.max(g.cells[i].fire, next[i]);
}

function hash(seed, time, x, y, nx, ny) {
  let n = (seed + Math.floor(time * 20) * 374761 + x * 668265263 + y * 144269 + nx * 31 + ny * 17) >>> 0;
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function markTown(g, x, y) {
  const town = g.towns.find(t => x >= t.x && x <= t.x + 1 && y >= t.y && y <= t.y + 1);
  if (!town || town.lost) return;
  const lost = [0, 1].some(dy => [0, 1].some(dx => at(g, town.x + dx, town.y + dy).burned));
  if (lost) {
    town.lost = true;
    g.townsLost++;
    note(g, `${town.name} took a hit. Rebuild the bakery later.`);
  }
}

function weather(g, dt) {
  g.weatherAcc += dt;
  g.fdrAcc += dt;
  if (g.weatherAcc >= T.windChangeSec) {
    g.weatherAcc = 0;
    g.wind = (g.wind + 1 + (Math.floor(g.time) % 3)) % 8;
    note(g, `Wind swung ${T.windNames[g.wind]}. Re-check the eastern breaks.`);
  }
  if (g.phase === 'season' && g.fdrAcc >= T.fdrRiseSec) {
    g.fdrAcc = 0;
    g.fdr = Math.min(5, g.fdr + 1);
  }
}

function sparks(g, dt) {
  if (g.phase !== 'season') return;
  if (!g.firstSpark && g.dayTime + (g.day - 1) * T.daySec >= T.firstSparkSec) {
    g.firstSpark = true;
    ignite(g, 14, 10, 80);
    ignite(g, 22, 16, 76);
    note(g, 'Smoke on the ridge. First job of the season.');
  }
  g.sparkAcc += dt;
  if (g.sparkAcc >= T.sparkEverySec) {
    g.sparkAcc = 0;
    const rand = rng((g.seed + Math.floor(g.time * 10)) >>> 0);
    ignite(g, 3 + Math.floor(rand() * (T.cols - 6)), 3 + Math.floor(rand() * (T.rows - 6)), 64);
  }
  if (!g.chaseDone && g.day === T.arsonDay && g.dayTime >= T.arsonAtSec) startChase(g);
}

export function startChase(g) {
  if (g.chase || g.chaseDone) return false;
  g.phase = 'chase';
  g.chase = {
    px: 6,
    py: 13,
    pang: 0,
    pvx: 0,
    pvy: 0,
    ax: 28,
    ay: 12,
    aang: Math.PI,
    avx: -4,
    avy: 0,
    wanted: 1,
    hold: 0,
    time: 0,
    done: false,
    passed: false,
    throttle: 0,
    steer: 0,
  };
  note(g, 'Arsonist spotted in a beige hatch. Light it up — the lights, not the hatch.');
  return true;
}

export function chaseInput(g, throttle, steer) {
  if (!g.chase) return;
  g.chase.throttle = clamp(throttle, -1, 1);
  g.chase.steer = clamp(steer, -1, 1);
}

function drive(body, throttle, steer, max, turn, dt) {
  body.ang += steer * turn * dt * (0.35 + Math.min(1, Math.hypot(body.vx, body.vy) / 4));
  const ax = Math.cos(body.ang) * throttle * (throttle >= 0 ? T.chaseAccel : T.chaseBrake);
  const ay = Math.sin(body.ang) * throttle * (throttle >= 0 ? T.chaseAccel : T.chaseBrake);
  body.vx += ax * dt;
  body.vy += ay * dt;
  body.vx -= body.vx * T.chaseDrag * dt;
  body.vy -= body.vy * T.chaseDrag * dt;
  const sp = Math.hypot(body.vx, body.vy);
  if (sp > max) {
    body.vx *= max / sp;
    body.vy *= max / sp;
  }
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.x = clamp(body.x, 0.6, T.cols - 1.6);
  body.y = clamp(body.y, 0.6, T.rows - 1.6);
}

function chaseTick(g, dt) {
  const c = g.chase;
  if (!c || c.done) return;
  c.time += dt;
  c.wanted = Math.min(T.wantedMax, c.wanted + T.wantedRisePerSec * dt);
  drive({ get x() { return c.px; }, set x(v) { c.px = v; }, get y() { return c.py; }, set y(v) { c.py = v; }, get ang() { return c.pang; }, set ang(v) { c.pang = v; }, get vx() { return c.pvx; }, set vx(v) { c.pvx = v; }, get vy() { return c.pvy; }, set vy(v) { c.pvy = v; } }, c.throttle, c.steer, T.chaseMax, T.chaseTurn, dt);
  const dx = c.px - c.ax,
    dy = c.py - c.ay;
  const flee = Math.atan2(c.ay - c.py + Math.sin(c.time) * 4, c.ax - c.px + Math.cos(c.time * 0.7) * 4);
  let diff = flee - c.aang;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  drive({ get x() { return c.ax; }, set x(v) { c.ax = v; }, get y() { return c.ay; }, set y(v) { c.ay = v; }, get ang() { return c.aang; }, set ang(v) { c.aang = v; }, get vx() { return c.avx; }, set vx(v) { c.avx = v; }, get vy() { return c.avy; }, set vy(v) { c.avy = v; } }, 0.92, clamp(diff, -1, 1), T.arsonMax, T.arsonTurn, dt);
  if (Math.hypot(dx, dy) < T.bustRange) c.hold += dt;
  else c.hold = Math.max(0, c.hold - dt * 0.6);
  if (c.hold >= T.bustHoldSec) finishChase(g, true);
  else if (c.time >= T.chaseLimitSec) finishChase(g, false);
}

function finishChase(g, passed) {
  const c = g.chase;
  c.done = true;
  c.passed = passed;
  g.chaseDone = true;
  g.phase = 'season';
  if (passed) {
    g.busts++;
    note(g, 'MISSION PASSED. Beige hatch impounded. Paperwork starts Monday.');
  } else {
    ignite(g, Math.round(c.ax), Math.round(c.ay), 90);
    ignite(g, Math.round(c.ax) + 1, Math.round(c.ay), 80);
    note(g, 'They slipped the cordon and lit another ridge. Rude.');
  }
}

function neighbourTick(g, dt) {
  for (const n of g.neighbours) {
    n.fire = clamp(n.fire + (g.phase === 'season' ? 0.08 : -0.02) * dt * (g.fdr + 1) - n.aid * 0.2 * dt, 0, 80);
    n.morale = clamp(n.morale + (n.aid ? 0.4 : -0.05) * dt, 0, 100);
  }
  if (g.sparksIn) {
    const edge = [
      [Math.floor(T.cols / 2), 1],
      [T.cols - 2, Math.floor(T.rows / 2)],
      [Math.floor(T.cols / 2), T.rows - 2],
      [1, Math.floor(T.rows / 2)],
    ][g.sparksIn - 1];
    if (edge) ignite(g, edge[0], edge[1], 70);
    g.sparksIn = 0;
    note(g, 'Fire jumped the shire boundary. Neighbours need a hand, and so do you.');
  }
}

export function offerAid(g) {
  if (!g.bombers.length) {
    note(g, 'Lease a bomber before you play hero next door.');
    return false;
  }
  g.aidOffer = 1;
  for (const n of g.neighbours) n.aid = 1;
  note(g, 'Mutual aid: your spare bird is on loan. Don’t tell Treasury.');
  return true;
}

export function applyRemote(g, members, mySeat) {
  const others = members.filter(m => m.online && m.seatId !== mySeat && m.state);
  g.liveNeighbours = others.map(m => ({
    name: m.name,
    fire: m.state.hx,
    morale: m.state.mo,
    aid: m.state.ad,
    seat: m.seatId,
    border: m.state.br,
  }));
  if (g.liveNeighbours.length) g.neighbours = g.liveNeighbours;
  const incoming = others.reduce((mask, m) => mask | (m.state.br || 0), 0);
  if (incoming && g.phase === 'season') g.sparksIn = (incoming & 1 && 1) || (incoming & 2 && 2) || (incoming & 4 && 3) || 4;
}

export function receiveAid(g) {
  wet(g, 18, 13, 3.2, 40);
  note(g, 'Neighbour bomber just did a lap of your worst paddock.');
}

export function borderMask(g) {
  let br = 0;
  for (let x = 0; x < T.cols; x++) {
    if (g.cells[idx(x, 0)].fire || g.cells[idx(x, 1)].fire) br |= 1;
    if (g.cells[idx(x, T.rows - 1)].fire || g.cells[idx(x, T.rows - 2)].fire) br |= 4;
  }
  for (let y = 0; y < T.rows; y++) {
    if (g.cells[idx(T.cols - 1, y)].fire || g.cells[idx(T.cols - 2, y)].fire) br |= 2;
    if (g.cells[idx(0, y)].fire || g.cells[idx(1, y)].fire) br |= 8;
  }
  return br;
}

export function packet(g) {
  score(g);
  const morale = Math.round(g.crew.reduce((s, v) => s + v.morale, 0) / g.crew.length);
  return {
    hx: clamp(g.hectares, 0, 800),
    sv: clamp(g.score, 0, 20000),
    br: borderMask(g),
    tk: g.tankers.filter(t => !t.busy).length,
    pl: g.bombers.length,
    mo: morale,
    sc: clamp(g.score, 0, 2_000_000),
    ad: g.aidOffer,
    ph: g.phase === 'prep' ? 0 : g.phase === 'season' ? 1 : g.phase === 'chase' ? 2 : 3,
    dy: g.day,
    n: Math.floor(g.time * 10),
  };
}

export function hectaresBurning(g) {
  return g.cells.reduce((n, c) => n + (c.fire > 0 ? 1 : 0), 0);
}

export function score(g) {
  g.hectares = hectaresBurning(g);
  g.burned = g.cells.reduce((n, c) => n + (c.burned ? 1 : 0), 0);
  g.savedTowns = g.towns.length - g.townsLost;
  const morale = g.crew.reduce((s, v) => s + v.morale, 0);
  g.score = Math.max(
    0,
    Math.round(g.savedTowns * 800 + (g.cells.length - g.burned) * 3 + g.busts * 350 + morale * 2 + g.budget * 0.05)
  );
  return g.score;
}

function finish(g) {
  g.phase = 'over';
  score(g);
  g.result = {
    score: g.score,
    towns: g.savedTowns,
    burned: g.burned,
    busts: g.busts,
    budget: g.budget,
  };
  note(g, 'Season wrap. Council wants a one-page report and a quieter summer.');
}

export function step(g, dt) {
  if (g.paused || g.phase === 'over') return g;
  dt = clamp(dt, 0, T.maxDtSec);
  g.time += dt;
  if (g.toastT > 0) g.toastT -= dt;
  g.trauma = Math.max(0, g.trauma - T.traumaDecay * dt);
  g.flash = Math.max(0, g.flash - dt * 2.2);
  if (g.hr) return g;
  if (g.phase === 'chase') {
    chaseTick(g, dt);
    score(g);
    return g;
  }
  crewTick(g, dt);
  decayWorks(g, dt);
  tankerTick(g, dt);
  weather(g, dt);
  neighbourTick(g, dt);
  g.hrAcc += dt;
  if (g.hrAcc >= T.hrEverySec) {
    g.hrAcc = 0;
    maybeHr(g);
  }
  if (g.phase === 'season') {
    g.dayTime += dt;
    g.spreadAcc += dt;
    sparks(g, dt);
    if (g.spreadAcc >= T.spreadTickSec) {
      g.spreadAcc = 0;
      spread(g);
    }
    if (g.hectares > 8) g.trauma = Math.min(1, g.trauma + dt * 0.15);
    if (g.dayTime >= T.daySec) {
      g.dayTime = 0;
      g.day++;
      if (g.day > T.seasonDays) finish(g);
    }
  }
  score(g);
  return g;
}

export function snapshot(g) {
  return {
    phase: g.phase,
    budget: g.budget,
    score: g.score,
    hectares: g.hectares,
    day: g.day,
    fdr: g.fdr,
    wind: g.wind,
    towns: g.savedTowns,
    tool: g.tool,
    hr: !!g.hr,
    chase: g.phase === 'chase',
    bombers: g.bombers.length,
  };
}
