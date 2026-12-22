import { clamp } from './art.js';

export const parts = {
  straight: { name: 'Straight Pipe', length: 40, cost: 40, multiplier: 1, note: 'Easy balance' },
  curve: { name: 'Sweeping Curve', length: 50, cost: 60, multiplier: 1.75, note: '1.75× Pipe' },
  bend: { name: 'Tight S-Bend', length: 60, cost: 85, multiplier: 2.5, note: '2.5× Pipe + sparks' },
  runway: { name: 'Plywood Runway', cost: 50, note: 'Higher entry speed' },
  wax: { name: 'Rail Wax', cost: 70, note: 'Less friction • carry speed' },
};
const key = 'grind-the-rail:v1';
export function load() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(key));
  } catch {
    /* private browsing */
  }
  const count = (n, fallback) => (Number.isSafeInteger(n) && n >= 0 ? n : fallback);
  return {
    pipe: count(data?.pipe, 40),
    best: count(data?.best, 0),
    extensions: Array.isArray(data?.extensions) ? data.extensions.filter((id) => parts[id]?.length) : [],
    wax: !!data?.wax,
    runway: !!data?.runway,
    muted: !!data?.muted,
  };
}
export function save(data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* still playable in memory */
  }
}

// Heading is a smooth step along each turn. Its derivative drives the lateral
// acceleration; the camera, steel, scenery and blueprint use the same centreline.
export class Rail {
  constructor(extensions) {
    this.segments = [];
    this.length = 0;
    let x = 0,
      heading = 0,
      sign = 1;
    this.coords = [0];
    for (const id of ['starter', ...extensions]) {
      const { length, multiplier } = parts[id] || { length: 120, multiplier: 1 };
      const start = this.length;
      this.length += length;
      const turn = id === 'curve' ? sign * 0.69 : id === 'bend' ? sign * 0.61 : 0;
      this.segments.push({ id, start, end: this.length, length, multiplier, turn });
      for (let j = 1; j <= length; j++) {
        const t = (j - 0.5) / length;
        const swing = 0.5 - 0.5 * Math.cos(t * Math.PI * (id === 'bend' ? 2 : 1));
        x += heading + turn * swing;
        this.coords.push(x);
      }
      if (id === 'curve') {
        heading += turn;
        sign *= -1;
      }
    }
    this.exit = heading;
  }
  x(z) {
    if (z <= 0) return 0;
    if (z >= this.length) return this.coords[this.length] + this.exit * (z - this.length);
    const i = Math.floor(z);
    return this.coords[i] + (this.coords[i + 1] - this.coords[i]) * (z - i);
  }
  slope(z) {
    return (this.x(z + 4) - this.x(z - 4)) / 8;
  }
  curve(z) {
    return (this.slope(z + 2) - this.slope(z - 2)) / 4;
  }
  rewards(ft, clear) {
    let extra = 0;
    for (const seg of this.segments) {
      extra += clamp(ft - seg.start, 0, seg.length) * (seg.multiplier - 1);
    }
    const base = Math.floor(ft / 4),
      curves = Math.round(extra / 4),
      length = Math.floor(ft / 100) * 5;
    const bonus = clear ? 15 + Math.floor(ft / 80) * 2 : 0;
    return { base, curves, length, bonus, total: base + curves + length + bonus };
  }
}
