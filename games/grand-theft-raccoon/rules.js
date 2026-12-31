// Identical reducer for offline play, local prediction and the live hub. No Three,
// browser globals, random rolls or client-provided scores, clocks or identities.
import { T, clamp, dist } from './tuning.js';

export function hash(seed, i, j) {
  let n = seed ^ Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x1b873593);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
export const KEY = { honk: -1, exit: -2, busted: -3, deliver: -4, recover: -5 };
export const VENUES = ['Moon Donuts', 'Fry Tide', 'Big Dipper', 'Lucky Pizza'];
export const JOBS = ['The Glaze Job', 'The Big Catch', 'Dumpster Royale', 'Slice of Crime'];
export function plan(seed, i, j) {
  const h = hash(seed, i, j),
    start = !i && !j;
  const rotation = start ? 0 : h & 3,
    venue = start ? 0 : (h >> 3) & 3;
  function point(u, v) {
    const s = T.blockM;
    const x = [u, s - v, s - u, v][rotation],
      z = [v, u, s - v, s - u][rotation];
    return { x: i * s + x, z: j * s + z };
  }
  const values = [
    ['vault', 8, venue === 2 ? 29 : 15 + venue],
    ['bin', 8, 26],
    ['bin', 7.8, 39],
    ['bin', 8, 46],
    ['dumpster', 21, 25.5],
    ['picnic', 44, 38],
    ['bin', 37, 8],
    ['bin', 56, 25],
    ['picnic', 50, 49],
    ['dumpster', 38, 27],
    ['bin', 32, 56],
    ['cooler', 27, 45],
    ['hedge', 12, 36],
    ['hedge', 12, 50],
    ['hedge', 44, 54],
    ['hedge', 48, 54],
    ['cone', 5, 35],
    ['cone', 5, 37],
    ['box', 24, 26],
    ['box', 25, 26],
    ['ride', 8, 10],
    ['ride', 5, 26.8],
    ['ride', 11, 42],
    ['ride', 4.4, 48],
  ];
  const objects = values.map(([kind, u, v], k) => ({
    ...point(u, v),
    i,
    j,
    k,
    kind,
    id: `${i}:${j}:${k}`,
    yaw: (rotation * Math.PI) / 2,
    ride: Math.max(0, k - 19),
  }));
  const vault = objects[0];
  vault.drop = start ? point(8, -10) : [point(56, 55), point(57, 8), point(8, -26), point(50, 32)][(h >> 6) & 3];
  vault.venue = venue;
  vault.prize = 500 + (h % 6) * 100;
  return { i, j, h, rotation, point, objects, vault };
}

export const initial = (seed = 0) => ({
  seed,
  cash: 0,
  snacks: 0,
  hot: 0,
  heat: 0,
  cool: 0,
  combo: 0,
  chain: 0,
  jobs: 0,
  lastPay: 0,
  job: null,
  bag: null,
  tips: [],
  cars: [],
  decoy: null,
  lureAt: 0,
});
export const carOf = (w, seat) => w.cars.find((c) => c.owner === seat);
export function park(w, seat, now) {
  const car = carOf(w, seat);
  if (car) {
    car.owner = 0;
    car.expiry = now + T.refillMs;
  }
  if (w.job?.carrier === seat) {
    w.job.stage = 2;
    w.job.carrier = 0;
  }
}
export function tick(w, now) {
  let changed = false;
  if (w.heat && now >= w.cool) {
    w.heat--;
    w.cool = now + T.starCoolMs;
    changed = true;
    if (!w.heat) {
      w.cash += w.hot;
      w.hot = 0;
    }
  }
  if (w.combo && now >= w.chain) {
    w.combo = 0;
    changed = true;
  }
  if (w.decoy && now >= w.decoy.until) {
    w.decoy = null;
    changed = true;
  }
  if (w.job && now >= w.job.expiry) {
    w.job = null;
    changed = true;
  }
  if (w.job?.stage === 1 && !w.heat) {
    w.job.stage = 2;
    changed = true;
  }
  if (w.tips.length && w.tips[0][1] <= now) {
    while (w.tips.length && w.tips[0][1] <= now) w.tips.shift();
    changed = true;
  }
  for (let i = w.cars.length - 1; i >= 0; i--) {
    if (!w.cars[i].owner && w.cars[i].expiry <= now) {
      w.cars.splice(i, 1);
      changed = true;
    }
  }
  return changed;
}
function tip(w, id, now) {
  w.tips.push([id, now + T.refillMs]);
  if (w.tips.length > 96) w.tips.shift();
}
function alert(w, level, now) {
  w.heat = clamp(level, 1, 5);
  w.cool = now + T.firstCoolMs;
}
export function act(w, seat, p, [k, i, j], now) {
  const job = w.job,
    car = carOf(w, seat);
  if (k === KEY.busted) {
    if (w.hot) w.bag = { x: p.x, z: p.z, amount: w.hot + (w.bag?.amount || 0) };
    park(w, seat, now);
    w.hot = w.heat = w.combo = 0;
    return;
  }
  if (k === KEY.exit) {
    if (car) {
      car.owner = 0;
      car.expiry = now + T.refillMs;
    }
    return;
  }
  if (k === KEY.honk) {
    const distraction = job?.stage === 1 && dist(p, job) < T.distractionM;
    if (distraction || now >= w.lureAt) {
      w.decoy = { x: p.x, z: p.z, until: now + T.distractionSec * 1000 };
      w.lureAt = now + T.decoyCooldownSec * 1000;
    }
    if (distraction) {
      job.stage = 2;
      job.lookout = seat;
    }
    return;
  }
  if (k === KEY.recover) {
    if (w.bag && dist(p, w.bag) < T.grabRadiusM + 1) {
      w.cash += w.bag.amount;
      w.bag = null;
    }
    return;
  }
  if (k === KEY.deliver) {
    if (job?.carrier !== seat || dist(p, job.drop) > T.dropRadiusM + 1) return;
    const assist = job.lookout && job.lookout !== seat ? T.deliveryBonusRatio : 0;
    tip(w, job.id, now);
    w.jobs++;
    w.lastPay = Math.round(job.prize * (1 + assist)) + w.hot;
    w.cash += w.lastPay;
    w.hot = w.heat = 0;
    w.job = null;
    return;
  }
  const o = plan(w.seed, i, j).objects[k];
  if (o.ride) {
    const parked = w.cars.find((c) => c.id === o.id);
    if (car || parked?.owner || dist(p, parked || o) > T.rideRadiusM + 1.5) return;
    if (parked) parked.owner = seat;
    else {
      if (w.cars.length >= 24)
        w.cars.splice(
          w.cars.findIndex((c) => !c.owner),
          1
        );
      w.cars.push({ id: o.id, i, j, k, x: o.x, z: o.z, yaw: o.yaw, owner: seat });
    }
    return;
  }
  if (dist(p, o) > T.grabRadiusM + 1.5 || w.tips.some(([id]) => id === o.id)) return;
  if (o.kind === 'vault') {
    if (!job) {
      w.job = { ...o, stage: 1, carrier: 0, expiry: now + T.jobTimeoutMs };
      alert(w, Math.max(2, w.heat), now);
    } else if (o.id === job.id && job.stage === 2) {
      job.stage = 3;
      job.carrier = seat;
      alert(w, Math.max(3, w.heat + 1), now);
    }
    return;
  }
  tip(w, o.id, now);
  const food = { bin: 3, picnic: 6, cooler: 12, dumpster: 8, box: 2 }[o.kind] ?? 0;
  w.combo = Math.min(T.comboCapCount, w.combo + 1);
  w.chain = now + T.comboMs;
  w.snacks += food;
  w.cash += 5 * w.combo;
  w.hot += food * 5 * w.combo;
  alert(w, w.heat + 1, now);
}

// n is the last serial in a bounded suffix of unacknowledged interactions.
// A delayed copy may overlap another seat's actions; fold only the new suffix.
export function reduce(w, s, previous, { seatId, now }) {
  const p = { x: s.x / 100, z: s.z / 100 };
  const car = carOf(w, seatId);
  if (car) Object.assign(car, p, { yaw: s.a / 1000 });
  if (w.heat && s.f & 1) w.cool = Math.max(w.cool, now + T.firstCoolMs);
  for (let n = (previous?.n ?? 0) - s.n + s.q.length; n < s.q.length; n++) act(w, seatId, p, s.q[n], now);
  return w;
}
export function presence(w, seats, now) {
  const exists = (id) => seats.some((s) => s.seatId === id);
  for (const c of w.cars) if (c.owner && !exists(c.owner)) park(w, c.owner, now);
  if (w.job?.carrier && !exists(w.job.carrier)) park(w, w.job.carrier, now);
}
