import { rules } from './tuning.js';
import { cells, groups, patch, puzzle, transform } from './sudoku.js';

// Commands are the only client-authored data. No clocks, actors, outcomes,
// charge amounts, damage, puzzle seeds or replacement boards travel upstream.
export function validCommand(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd) || Object.keys(cmd).length !== 3 ||
      !Number.isInteger(cmd.cell) || cmd.cell < 0 || cmd.cell >= 81) return false;
  if (cmd.kind === 'place') return Number.isInteger(cmd.digit) && cmd.digit >= 1 && cmd.digit <= 9;
  return (cmd.kind === 'shot' || cmd.kind === 'splash') && Number.isInteger(cmd.target) && cmd.target >= 0 && cmd.target < 8;
}

export function battle(ids, seed, variations) {
  const original = puzzle(seed);
  return {
    winner: null, reason: '', serial: 0,
    players: ids.map((id, index) => {
      const { clues, solution } = transform(original, variations[index]);
      return {
        id, index, clues, solution, grid: clues.slice(), hp: rules.hearts, charge: 0, solved: 0,
        combo: 0, best: 0, hits: 0, comboUntil: 0, shieldUntil: 0, readyAt: 0, reloadAt: 0,
        ink: [], popped: new Set(), radar: ids.map(() => cells.map(() => '?')),
        receipt: null, incoming: null,
      };
    }),
  };
}

function checkWinner(b, p) {
  if (p?.solved === rules.gaps) {
    b.winner = p.index;
    b.reason = 'solved';
  } else {
    const left = b.players.filter(q => q.hp);
    if (left.length === 1) {
      b.winner = left[0].index;
      b.reason = 'standing';
    }
  }
}

// Only explicit release (including expiry of the hub's reconnect reservation)
// forfeits a seat. A temporary loss of transport does not decide a match.
export function forfeit(b, id) {
  const p = b.players.find(q => q.id === id);
  if (p && b.winner === null) {
    p.hp = 0;
    checkWinner(b);
  }
}

function place(b, p, { cell, digit }, now) {
  if (p.grid[cell]) return { kind: 'fixed' };
  if (now < p.readyAt) return { kind: 'slow' };
  if (p.solution[cell] !== digit) {
    p.combo = p.comboUntil = 0;
    p.readyAt = now + rules.wrongMs;
    return { kind: 'wrong' };
  }
  p.grid[cell] = digit;
  p.solved++;
  p.ink = [];
  p.readyAt = now + rules.placementMs;
  p.combo = now < p.comboUntil ? p.combo + 1 : 1;
  p.best = Math.max(p.best, p.combo);
  p.comboUntil = now + rules.streakMs;
  const lines = groups[cell].filter(group => group.every(i => p.grid[i])).length;
  const gain = 1 + lines + Number(p.combo % rules.comboEvery === 0);
  p.charge = Math.min(rules.capacity, p.charge + gain);
  checkWinner(b, p);
  return { kind: 'correct', lines, gain };
}

function attack(b, p, { cell, target, kind }, now) {
  const q = b.players[target];
  if (!q?.hp || q === p) return { kind: 'unavailable' };
  if (now < q.shieldUntil) return { kind: 'shield' };
  if (now < p.reloadAt) return { kind: 'reload' };
  if (p.charge < rules[kind]) return { kind: 'empty' };
  const splash = kind === 'splash';
  const area = (splash ? patch[cell] : [cell]).filter(i => !q.popped.has(i));
  if (!area.length) return { kind: 'spent' };
  p.charge -= rules[kind];
  p.reloadAt = now + rules.reloadMs;
  const struck = area.filter(i => q.grid[i]);
  const damage = Math.min(q.hp, rules.splashDamage, struck.length);
  if (damage) {
    q.hp -= damage;
    p.hits += damage;
    q.shieldUntil = now + rules.shieldMs;
    q.ink = patch[cell];
    for (const i of struck) {
      q.popped.add(i);
      // A popped bubble is gone for everyone. Never farm a revealed clue.
      for (const player of b.players) player.radar[target][i] = 'x';
    }
    checkWinner(b);
  }
  // Only the attacker gets sonar. Readings are frozen at ping time, not a
  // covert live feed of placements. A new scan can find a formerly empty cell.
  for (const i of damage ? area : patch[cell]) {
    if (!q.popped.has(i)) p.radar[target][i] = q.grid[i] ? '!' : i === cell ? 'o' : '.';
  }
  q.incoming = { serial: b.serial, from: p.index, cell, damage, splash };
  return { kind: damage ? 'hit' : 'miss', damage, target, splash };
}

export function act(b, id, cmd, now) {
  const p = b.players.find(q => q.id === id);
  if (!p?.hp || b.winner !== null || !validCommand(cmd)) return;
  b.serial++;
  const result = cmd.kind === 'place' ? place(b, p, cmd, now) : attack(b, p, cmd, now);
  p.receipt = { serial: b.serial, cell: cmd.cell, ...result };
}

// Explicit allowlist, including in solo. Never spread a player or another
// player's last input into the view. Even shot coordinates are personal.
export function view(b, id) {
  const p = b.players.find(q => q.id === id);
  return {
    winner: b.winner, reason: b.reason, me: p.index,
    players: b.players.map(({ id, index, hp, solved, shieldUntil }) => ({
      id, index, hp, solved, shieldUntil, radar: index === p.index ? null : p.radar[index].join(''),
    })),
    clues: p.clues.join(''), grid: p.grid.join(''), ink: p.ink,
    charge: p.charge, combo: p.combo, comboUntil: p.comboUntil, best: p.best,
    hits: p.hits, readyAt: p.readyAt, reloadAt: p.reloadAt, receipt: p.receipt, incoming: p.incoming,
  };
}
