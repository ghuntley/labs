// What shows inside an open mouth. Every head in the cast lays its teeth, tongue and throat out the same way
// in the lower left corner of its texture, so they can be told apart and set right as the head loads.

// Upper teeth show a little below the lip and lower teeth a little above it once the jaw drops.
const UPPER_DROP_M = 0.0035, LOWER_HOLD = 0.16, TONGUE_HOLD = 0.1;

// Sorts the vertices inside the mouth: 1 upper teeth, 2 lower teeth, 3 tongue, 4 the walls of the mouth.
export function mouthParts(uv, idx, hollow) {
  const n = hollow.length, up = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (hollow[i] > 0) up[i] = i;
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (up[a] < 0 || up[b] < 0 || up[c] < 0) continue;
    up[find(b)] = find(a); up[find(c)] = find(a);
  }
  const sum = new Map();
  for (let i = 0; i < n; i++) if (up[i] >= 0) {
    const r = find(i), s = sum.get(r) || sum.set(r, [0, 0, 0]).get(r); s[0] += uv[i * 2]; s[1] += uv[i * 2 + 1]; s[2]++;
  }
  const kind = new Map(); let teeth = 0;
  for (const [r, [u, v, c]] of sum) {
    const x = u / c, y = v / c, mid = Math.abs(y - 0.188) < 0.03;
    const k = x > 0.25 || y > 0.45 ? 0 : mid && x < 0.05 ? 2 : mid && x > 0.1 ? 1 : mid ? 3 : 4;
    if (k === 1 || k === 2) teeth |= k;
    kind.set(r, k);
  }
  if (teeth !== 3) return null; // some other layout: leave it be
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (up[i] >= 0) out[i] = kind.get(find(i));
  return out;
}

// How much light reaches each point inside the mouth, 0..1, falling off toward the throat and the corners.
export function mouthLight(pos, part) {
  const n = part.length, out = new Float32Array(n);
  let front = -9; for (let i = 0; i < n; i++) if (part[i] === 1) front = Math.max(front, pos[i * 3 + 2]);
  for (let i = 0; i < n; i++) {
    if (!part[i]) continue;
    const back = Math.min(1, Math.max(0, (front - pos[i * 3 + 2]) / 0.035)), side = Math.min(1, Math.max(0, (Math.abs(pos[i * 3]) - 0.012) / 0.016));
    const k = Math.max(0, 1 - back * 0.85 - side * 0.35);
    out[i] = Math.max(0.04, part[i] <= 2 ? 0.15 + 0.8 * k : part[i] === 3 ? 0.3 + 0.7 * k : 0.25 + 0.6 * k);
  }
  return out;
}

// Brings the teeth into view in a shape that opens the mouth. `d` holds the offsets of that shape.
export function showTeeth(d, part) {
  let drop = 0; for (let i = 0; i < part.length; i++) if (part[i] === 2) drop = Math.min(drop, d[i * 3 + 1]);
  if (drop > -0.003) return;
  const k = Math.min(1, -drop / 0.018);
  for (let i = 0; i < part.length; i++) {
    const p = part[i]; if (!p) continue;
    if (p === 1) d[i * 3 + 1] -= UPPER_DROP_M * k;
    else if (p === 2) d[i * 3 + 1] -= drop * LOWER_HOLD;
    else if (p === 3) d[i * 3 + 1] -= drop * TONGUE_HOLD;
  }
}
