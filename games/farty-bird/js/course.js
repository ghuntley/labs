// Seeded, endless course. Everything derives from (seed, options), so every
// bird in a flock flies the same gates.
import { T, clamp, lerp } from './tuning.js';

export const BIOMES = 4;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(...ns) {
  let h = 2166136261;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

// Scroll speed ramps linearly, so distance is a pure function of time.
export function speedAt(t) {
  return lerp(T.speedStartU, T.speedMaxU, clamp(t / T.speedRampSec));
}
export function xAt(t) {
  if (t <= 0) return t * T.speedStartU;
  const r = T.speedRampSec, a = (T.speedMaxU - T.speedStartU) / r;
  if (t < r) return T.speedStartU * t + 0.5 * a * t * t;
  return T.speedStartU * r + 0.5 * a * r * r + T.speedMaxU * (t - r);
}

export function gateShift(g, t) {
  return g.amp ? g.amp * Math.sin((t / T.movePeriodSec) * Math.PI * 2 + g.phase) : 0;
}

export class Course {
  constructor(seed, { battle = false, biome0 = 0, perBiome = T.biomeGates, teach = true, length = Infinity } = {}) {
    this.seed = seed >>> 0;
    this.r = rng(hash(this.seed, 77));
    this.battle = battle;
    this.biome0 = biome0;
    this.perBiome = perBiome;
    this.teach = teach;
    this.length = length;
    this.gates = [];
    this.items = [];
    this.pests = [];
    this.golds = [];
    this.nextT = T.firstGateSec;
    this.cy = T.skyU / 2 - 10;
    this.lastKind = 'plain';
    this.sinceChili = 0;
    this.sinceFizz = 0;
    this.ensure(0);
  }

  biomeOf(i) {
    return (this.biome0 + Math.floor(Math.max(0, i) / this.perBiome)) % BIOMES;
  }

  ensure(x) {
    while (xAt(this.nextT) < x + 2600 && this.nextT < this.length) this.add();
  }

  // Index of the first gate whose right edge is beyond x.
  indexAt(x) {
    this.ensure(x);
    let lo = 0, hi = this.gates.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.gates[m].x + this.gates[m].w < x) lo = m + 1; else hi = m;
    }
    return lo;
  }

  item(kind, x, y, extra) {
    const it = { id: this.items.length, kind, x, y, ...extra };
    this.items.push(it);
    return it;
  }

  trail(x0, y0, x1, y1, n, arc = 0) {
    for (let k = 0; k < n; k++) {
      const u = n === 1 ? 0.5 : k / (n - 1);
      this.item('bean', lerp(x0, x1, u), clamp(lerp(y0, y1, u) - Math.sin(u * Math.PI) * arc, 60, T.skyU - 60));
    }
  }

  pickKind(i, slot) {
    const r = this.r;
    if (this.teach && !this.battle) {
      if (i < 3) return 'plain';
      if (i === 3) return 'plug';
      if (i === 4) return 'plain';
      if (i === 5) return 'plug';
      if (i === 7) return 'fuse';
      if (i < 9) return 'plain';
      if (i === 9) return 'tunnel';
    }
    if (i < 2) return 'plain';
    if (!this.battle && i === 2 && !this.teach) return 'plug';
    if (slot === 0) return 'plain';
    if (this.lastKind !== 'plain') return 'plain';
    const level = Math.floor(i / this.perBiome);
    const roll = r();
    const special = this.battle ? 0.5 : Math.min(0.55, 0.36 + i * 0.004);
    if (roll > special) return 'plain';
    const bag = ['plug', 'plug', 'fuse', 'tunnel'];
    if (level >= 1 || this.battle) bag.push('move', 'move');
    if (level >= 2 || (this.battle && i > 8)) bag.push('fork');
    if (level >= 1) bag.push('fork');
    let kind = bag[Math.floor(r() * bag.length)];
    if (kind === this.lastSpecial) kind = bag[(bag.indexOf(kind) + 2) % bag.length];
    return kind;
  }

  add() {
    const r = this.r, i = this.gates.length, slot = i % this.perBiome;
    const prev = this.gates[i - 1];
    const d = clamp(i / (this.battle ? 40 : T.gapRampGates));
    const ease = d * d * (3 - 2 * d) * 0.4 + d * 0.6;
    let gap = lerp(this.battle ? 222 : T.gapStartU, this.battle ? 186 : T.gapMinU, ease);
    const kind = this.pickKind(i, slot);
    let w = T.gateWidthU, amp = 0, plug = null;

    let shiftMax = lerp(T.shiftStartU, T.shiftMaxU, ease);
    if (kind === 'tunnel' || this.lastKind === 'tunnel') shiftMax *= 0.6;
    if (kind === 'fork' || this.lastKind === 'fork') shiftMax *= 0.6;
    let open = gap;
    if (kind === 'plug' || kind === 'fuse') {
      // Free slit stays passable without gas; the brittle slab hides a feast.
      gap = Math.max(gap - 22, 168);
      open = gap + T.plugU * 0.85;
    } else if (kind === 'fork') {
      gap = 158;
      open = gap * 2 + 70;
    } else if (kind === 'tunnel') {
      gap = open = T.tunnelGapU + 14 - d * 14;
      w = T.tunnelWidthU;
    } else if (kind === 'move') {
      amp = T.moveAmpU * (0.7 + 0.5 * d);
      gap = open = gap + 14;
    }

    let delta = (r() * 2 - 1) * shiftMax;
    if (Math.abs(delta) < shiftMax * 0.3) delta = (delta < 0 ? -1 : 1) * shiftMax * (0.3 + r() * 0.4);
    // Favour alternating climbs and dives.
    if (prev && Math.sign(delta) === this.lastSign && r() < 0.55) delta = -delta;
    // Falling takes longer than climbing, so dives are shorter.
    const maxDown = shiftMax * 0.8, maxUp = shiftMax;
    delta = clamp(delta, -maxUp, maxDown);

    let side = 0, slab = open - gap;
    if (kind === 'plug' || kind === 'fuse') {
      side = kind === 'fuse' || (this.teach && i === 3 && !this.battle) || r() < 0.6 ? 1 : -1;
    } else if (kind === 'fork') {
      slab = 70;
      side = 0;
    }
    // Choose the free lane first, then hang the slab off it.
    let freeCy = i === 0 ? T.startYU + 10 : this.cy + delta;
    let above = gap / 2, below = gap / 2;
    if (side === 1) below += slab;
    if (side === -1) above += slab;
    let forkDown = false;
    if (kind === 'fork') {
      forkDown = freeCy < T.skyU / 2; // second lane lies toward the middle
      if (forkDown) below += slab + gap; else above += slab + gap;
    }
    const lo = T.edgeMarginU + above + amp, hi = T.skyU - T.edgeMarginU - below - amp;
    if (freeCy < lo) freeCy = Math.min(lo + (lo - freeCy) * 0.5, this.cy + maxDown);
    if (freeCy > hi) freeCy = Math.max(hi - (freeCy - hi) * 0.5, this.cy - maxUp);
    if ((freeCy < lo || freeCy > hi) && side !== 0 && kind === 'plug') {
      // Flip the slab rather than demand an unfair swerve.
      side = -side;
      [above, below] = [below, above];
    }
    freeCy = clamp(freeCy, T.edgeMarginU + above + amp, T.skyU - T.edgeMarginU - below - amp);
    const top = freeCy - above, bottom = freeCy + below;
    const freeTop = freeCy - gap / 2, freeBottom = freeCy + gap / 2;
    if (kind === 'fork') plug = forkDown ? { y0: freeBottom, y1: freeBottom + slab, side: 0 } : { y0: freeTop - slab, y1: freeTop, side: 0 };
    else if (side === 1) plug = { y0: freeBottom, y1: bottom, side: 1 };
    else if (side === -1) plug = { y0: top, y1: freeTop, side: -1 };
    this.lastSign = Math.sign(freeCy - this.cy) || 1;

    const t = this.nextT, x = xAt(t);
    const g = {
      i, t, x, w, kind, top, bottom, freeTop, freeBottom, cy: freeCy, gap, amp,
      phase: r() * Math.PI * 2, plug, biome: this.biomeOf(i), slot,
      look: Math.floor(r() * 3), seed: Math.floor(r() * 1e6), snob: null, fuse: null,
    };
    if (kind === 'fuse') g.fuse = { x: x + w * 0.5, y: plug.y0 + 6 };

    // A spectator heckles from a balcony under the lower lip.
    const snobChance = i === 0 ? 0 : i === 1 || i === 2 ? 1 : 0.5;
    if (kind !== 'tunnel' && kind !== 'fuse' && bottom < T.skyU - 118 - amp && r() < snobChance + (kind === 'plain' ? 0 : -0.3)) {
      g.snob = { x: x + w * 0.5, y: bottom + 40, look: Math.floor(r() * 3), line: Math.floor(r() * 1000) };
    }

    this.dress(g, prev);
    this.gates.push(g);
    this.cy = freeCy;
    if (kind !== 'plain') this.lastSpecial = kind;
    this.lastKind = kind;

    let every = lerp(T.gateEverySec, T.gateEveryMinSec, ease) + (w - T.gateWidthU) / speedAt(t);
    if (kind === 'tunnel') every += 0.25;
    if (slot === this.perBiome - 1) {
      every += T.breatherSec;
      // Breather between venues: a lazy arc of beans and a power-up.
      const from = this.items.length;
      const bx = x + w + 90, ex = xAt(t + every) - 110;
      const nth = Math.floor(i / this.perBiome);
      const power = nth % 2 === 0 ? 'chili' : nth % 4 === 1 ? 'fizz' : 'cake';
      if (power === 'chili') this.sinceChili = 0; else this.sinceFizz = 0;
      const midY = clamp(lerp(freeCy, T.skyU / 2, 0.6), 200, 440);
      this.trail(bx, lerp(freeCy, midY, 0.4), lerp(bx, ex, 0.4), midY, 4, 30);
      this.item(power, lerp(bx, ex, 0.55), midY);
      this.trail(lerp(bx, ex, 0.7), midY, ex, midY, 4, 30);
      this.cy = midY;
      g.breather = true;
      g.midY = midY;
      g.items.push(...this.items.slice(from));
    }
    this.nextT = t + every;
  }

  dress(g, prev) {
    this.sinceChili++;
    this.sinceFizz++;

    const from = this.items.length;
    this.approach(g, prev);
    if (g.plug) this.item(g.kind === 'fork' ? 'cake' : 'feast', g.x + g.w / 2, (g.plug.y0 + g.plug.y1) / 2, { inside: g.i });
    g.items = this.items.slice(from);
  }

  approach(g, prev) {
    const r = this.r, i = g.i;
    const x0 = prev ? prev.x + prev.w : g.x - 420, x1 = g.x;
    const y0 = prev ? (prev.breather ? prev.midY : prev.cy) : T.startYU + 20, y1 = g.cy;
    const span = x1 - x0;
    const at = (u, off = 0) => [x0 + span * u, clamp(lerp(y0, y1, u) + off, 70, T.skyU - 70)];
    if (i === 0) {
      this.trail(g.x - 330, T.startYU + 30, g.x - 110, g.cy + 10, 5, 26);
      return;
    }
    if (prev.breather) return;

    // Beans lead into anything that wants gas.
    if ((g.kind === 'plug' || g.kind === 'tunnel') && (i <= 9 || g.kind === 'tunnel' || r() < 0.6)) {
      const target = g.plug ? (g.plug.y0 + g.plug.y1) / 2 : g.cy;
      if ((i === 3 && !this.battle) || (g.kind === 'tunnel' && r() < 0.6) || r() < 0.12) this.item('feast', ...at(0.5));
      else this.trail(x0 + span * 0.3, lerp(y0, target, 0.4), x0 + span * 0.75, lerp(y0, target, 0.85), 4);
      if (g.kind === 'tunnel') for (let k = 0; k < 4; k++) this.item('bean', g.x + 50 + k * 50, g.cy + 8);
      return;
    }
    if (g.kind === 'tunnel') {
      for (let k = 0; k < 4; k++) this.item('bean', g.x + 50 + k * 50, g.cy + 8);
      return;
    }

    if (this.battle && i % 4 === 2) {
      const [gx, gy] = at(0.5, (r() < 0.5 ? -1 : 1) * 70);
      const it = this.item('gold', gx, clamp(gy, 110, T.skyU - 110), { gold: this.golds.length });
      this.golds.push(it);
      return;
    }
    if (!this.battle && i > 14 && this.sinceFizz > 22 && r() < 0.2) {
      this.sinceFizz = 0;
      this.item('fizz', ...at(0.5, (r() < 0.5 ? -1 : 1) * 80));
      return;
    }
    if (this.battle && i > 6 && this.sinceFizz > 9 && r() < 0.25) {
      this.sinceFizz = 0;
      this.item('fizz', ...at(0.5, -60));
      return;
    }

    const pestFrom = this.battle ? 6 : 13;
    if (i >= pestFrom && prev.kind === 'plain' && g.kind === 'plain' && r() < (this.battle ? 0.3 : Math.min(0.5, 0.34 + i * 0.003))) {
      // Hover below the racing line so a well-timed toot lands on them.
      // Measured from the lowest point of the hop between the two gates.
      const px = x0 + span * 0.5, line = Math.max(lerp(y0, y1, 0.5), Math.max(y0, y1) - 30);
      const py = line + 112 + r() * 24;
      if (py < T.skyU - 50) {
        this.pests.push({ id: this.pests.length, x: px, y: py, phase: r() * 6.28, amp: 10 + r() * 8 });
        this.trail(px - 50, py - 92, px + 40, py - 92, 3, 6);
        return;
      }
    }
    const roll = r();
    if (roll < 0.5) {
      const off = roll < 0.18 ? (r() < 0.5 ? -85 : 85) : 10;
      const [ax, ay] = at(0.28, off), [bx, by] = at(0.74, off);
      this.trail(ax, ay, bx, by, 4, 22);
    } else if (roll < 0.54) {
      this.item('feast', ...at(0.5, r() < 0.5 ? -100 : 100));
    }
  }
}

export function pestY(p, t) {
  return p.y + Math.sin(t * 2.4 + p.phase) * p.amp;
}
