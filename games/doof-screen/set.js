// Fixed-step solo simulation. Beat, cues, weather, input and scoring all use
// the same clock; no audio context, DOM or wall time is needed to play.
export const HZ = 120, BEAT = HZ / 2, BAR = 4 * BEAT, CALLS = 30, END = BAR * CALLS;
export const SWEET = .28, RED = 1, CRASH = 1.28;
export const phases = ['Warmup', 'First drop', 'Crowd surge', 'Laser peak', 'Midnight'];
export const deck = [
  { name: 'Pokies', calls: ['Drop', 'Hype'], color: '#ffb544' },
  { name: 'Crying', calls: ['Breakdown', 'Fakeout'], color: '#42edff' },
  { name: 'Floss dog', calls: ['Groove', 'Bounce'], color: '#ff68c9' },
  { name: 'Toast', calls: ['Laser peak', 'Camera pan'], color: '#b3ff54' },
];
export const parts = [
  ['pole', 'Telescoping pole', '+12% reach & hype'],
  ['panels', 'LED panels', 'Brighter dots, +15% hype'],
  ['tape', 'Duct tape stabilizer', 'Steadier pole, easier stops'],
  ['bank', 'Power bank', '+15 battery capacity'],
];
export const price = level => [30, 100, 240][level];
export function buy(save, id) {
  const level = save.upgrades[id], cost = price(level);
  if (!Object.hasOwn(save.upgrades, id) || cost === undefined || cost > save.credits) return save;
  return { ...save, credits: save.credits - cost, upgrades: { ...save.upgrades, [id]: level + 1 } };
}
export function reward(save, s) {
  if (!s.end) return save;
  return { ...save, best: Math.max(save.best, s.score), streak: Math.max(save.streak, s.longest),
    credits: Math.min(1_000_000, save.credits + s.earned) };
}
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const sweet = s => Math.abs(s.tilt) <= SWEET;
export const multiplier = s => (sweet(s) ? 2 : 1) * (1 + Math.min(3, Math.floor(s.streak / 3)));
export const beatPhase = s => s.tick % BEAT / BEAT;
export const onBeat = s => Math.min(beatPhase(s), 1 - beatPhase(s)) <= .2;
export const battery = s => Math.ceil(s.juice * 100 / s.capacity);

// Cycle all four visuals, but vary ordering, calls and wind across sets.
function festival(seed) {
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const bars = [], bag = [3, 1, 0, 2];
  let side = 1;
  for (let i = 0; i < CALLS; i++) {
    if (!bag.length) {
      for (let k = 0; k < 4; k++) bag.splice(Math.floor(rand() * (k + 1)), 0, k);
      if (bag[3] === bars[i - 1].id) bag.reverse();
    }
    const id = bag.pop(), phase = Math.floor(i / 6);
    if (i && (i % 3 === 0 || rand() < .25)) side *= -1;
    bars.push({ id, call: deck[id].calls[i && rand() < .5 ? 1 : 0], phase, side,
      event: i < 2 ? '' : i % 3 === 0 ? 'Bass drop' : i % 3 === 1 ? 'Surge' : 'Gust',
      bank: i % 5 === 4 ? (rand() < .5 ? -.53 : .53) : null });
  }
  return bars;
}
export function startSet(upgrades, seed = Math.random() * 2 ** 32) {
  const bars = festival(seed), capacity = 100 + 15 * upgrades.bank;
  return {
    tick: 0, bars, cue: bars[0], bank: null, catches: 0, live: 0, hit: '',
    tilt: 0, speed: 0, recovery: 0, bonks: 0, capacity, juice: capacity,
    hype: 0, score: 0, streak: 0, longest: 0, mates: 0, hits: 0, perfect: 0,
    upgrades: { ...upgrades }, gain: (1 + .12 * upgrades.pole) * (1 + .15 * upgrades.panels),
    lastHit: -HZ * 10, lastMate: -HZ * 10, lastBonk: -HZ * 10, victim: 0, pop: null, end: '', earned: 0,
  };
}
function add(s, amount) {
  s.hype += amount * s.gain * multiplier(s);
  s.score = Math.floor(s.hype);
}
function feedback(s, type, label, detail) {
  s.pop = { type, label, detail, tick: s.tick };
}
function charge(s, amount) { s.juice = Math.min(s.capacity, s.juice + amount); }
const mates = ['Damo', 'Shazza', 'Big Kev', 'Macca', 'Tash', 'Gaz', 'Bec', 'Nanna', 'The DJ', 'Mum'];
export function switchMeme(s, id) {
  if (s.end || !Number.isInteger(id) || !deck[id]) return;
  s.live = id;
  if (s.hit) return;
  if (s.cue.id !== id) {
    s.streak = 0;
    feedback(s, 'miss', 'Wrong vibe!', `Go ${deck[s.cue.id].name}`);
    return;
  }
  const before = s.score, perfect = onBeat(s);
  s.hit = perfect ? 'Perfect' : 'Good';
  s.hits++;
  s.streak++;
  s.longest = Math.max(s.longest, s.streak);
  s.lastHit = s.tick;
  if (perfect) { s.perfect++; charge(s, 3); }
  add(s, perfect ? 150 : 90);
  let detail = perfect ? '+3 juice' : 'On the board!';
  // Every other hit leads another lost mate to the pole, including the first.
  if (s.hits % 2 === 1) {
    detail = `${mates[s.mates % mates.length]} found you!`;
    s.mates++;
    s.lastMate = s.tick;
    add(s, 30);
  }
  feedback(s, perfect ? 'perfect' : 'good', `${s.hit} +${s.score - before}`, detail);
}
function finish(s, reason) {
  s.end = reason;
  if (reason === 'sunrise') s.score += 1000;
  s.earned = 30 + Math.floor(s.score / 300) + 3 * s.mates + (reason === 'sunrise' ? 35 : 0);
}

// A tap gives the pole a short shove. Sustained input is torque, not a
// position override: let go a little before centre to ride out the inertia.
export function nudge(s, direction) {
  if (!s.end) s.speed = clamp(s.speed + direction * .51, -2.2, 2.2);
}
export function step(s, steer = 0) {
  if (s.end) return;
  const { phase, side, event } = s.cue;
  const tape = s.upgrades.tape, time = s.tick / HZ;
  const barTick = s.tick % BAR;
  const gust = event === 'Gust' ? Math.sin(Math.PI * barTick / BAR) * 1.38 : event ? .35 : .16;
  const force = (1 + phase * .17) * (1 - tape * .12);
  if (!barTick && event) s.speed += side * force * (event === 'Bass drop' ? 1.05 : event === 'Surge' ? .73 : .22);
  if (s.tick % BEAT === 0) s.speed += Math.cos(time * 5) * .16 * force;
  const pull = .91 * s.tilt + (side * gust + .26 * Math.sin(time * 3.1)) * force;
  s.speed += (pull + clamp(steer, -1, 1) * (5.5 + .4 * tape) - (3.1 + .6 * tape) * s.speed) / HZ;
  s.tilt += s.speed / HZ;
  if (Math.abs(s.tilt) >= CRASH) return finish(s, 'crash');
  if (s.recovery) {
    if (!--s.recovery) { s.tilt *= .47; s.speed = -Math.sign(s.tilt) * .85; }
  } else if (Math.abs(s.tilt) >= RED) {
    s.bonks++;
    s.lastBonk = s.tick;
    s.victim = Math.sign(s.tilt);
    s.streak = 0;
    s.recovery = 34;
    s.speed *= .32;
    s.juice -= 5;
    feedback(s, 'bonk', 'Bonk!', ['Sorry, mate!', 'Not the mullet!', 'Bouncer called'][s.bonks - 1]);
    if (s.bonks === 3) { s.juice = Math.max(0, s.juice); return finish(s, 'bonks'); }
  }
  s.juice -= (2.22 + phase * .08) / HZ;
  if (s.bank !== null && Math.abs(s.bank - s.tilt) <= .13) {
    charge(s, 12);
    s.catches++;
    s.bank = null;
    feedback(s, 'bank', '+12 juice', 'Borrowed forever');
  }
  if (s.juice <= 0) { s.juice = 0; return finish(s, 'battery'); }
  add(s, 14 / HZ);
  s.tick++;
  if (s.tick === END) return finish(s, 'sunrise');
  if (s.tick % BAR === 0) {
    if (!s.hit) {
      s.streak = 0;
      if (!s.pop || s.tick - s.pop.tick > HZ / 2) feedback(s, 'miss', 'Missed!', 'Tap the lit meme');
    }
    s.hit = '';
    s.cue = s.bars[s.tick / BAR];
    s.bank = s.cue.bank;
  }
}
