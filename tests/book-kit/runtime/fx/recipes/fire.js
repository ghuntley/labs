import { smoke, wisp, sparks, embers, glow, light, SOOT, DUST } from './common.js';
import { card, arr, add, mul } from '../draw.js';

const R = {};

R.campfire = {
  loop: true, size: 0.5, set: 'fire', prewarm: true, fadeIn: 0.8, fadeOut: 1.5,
  books: ['fire_loop', 'fire_small', 'smoke_wisp'],
  build(e) {
    const L = [
      { id: 'body', book: 'fire_loop', hold: true, size: 0.4, offset: [0, 0.06, 0], heat: 1.0, fps: 1, bias: 0.3 },
      { id: 'back', book: 'fire_loop', hold: true, size: 0.32, offset: [0.1, 0.06, -0.12], heat: 0.85, fps: 0.85, min: 1, aspect: 1.2 },
      { id: 'front', book: 'fire_small', hold: true, size: 0.34, offset: [-0.08, 0.1, 0.1], heat: 1.0, fps: 1.1, min: 2, bias: 0.4 },
      { id: 'licks', book: 'fire_small', rate: 3, shape: 'disc', radius: 0.25, life: [0.5, 0.9], size: [0.16, 0.26], rise: [0.3, 0.7], heat: 1, fadeIn: 0.25, fadeOut: 0.6, min: 1 },
      { id: 'halo', book: 'halo', hold: true, size: 1.3, offset: [0, 0.45, 0], color: [1, 0.4, 0.1], gain: 0.35, hot: 0, opacity: 0.8 },
      embers({ id: 'embers', rate: 10, shape: 'disc', radius: 0.25, offset: [0, 0.3, 0] }),
      sparks({ id: 'pops', group: 'embers', rate: 1.5, gust: 1.5, offset: [0, 0.2, 0], speed: [2, 4.5], spread: 0.6, life: [0.5, 1.2], size: [0.016, 0.008] }),
      wisp({ id: 'smoke', group: 'smoke', rate: 3.5, offset: [0, 0.9, 0], radius: 0.15, life: [3, 4.5], size: [0.3, 1.3], speed: [0.8, 1.2], spread: 0.2, drag: 0.5, gravity: -0.45, wind: 0.8, turb: 0.4, color: [0.2, 0.19, 0.18], opacity: 0.25, fadeIn: 0.25 }),
      light({ id: 'light', offset: [0, 0.9, 0], intensity: 7, range: 12, flicker: 0.22, radius: 0.4 }),
      { type: 'distort', kind: 'haze', offset: [0, 1.4, 0], size: 0.8, strength: 0.6, aspect: 1.4 },
    ];
    return { layers: L };
  },
  draw(e, fx) {
    const k = e.k('bed'); if (!k) return;
    const c = e.tinted && e.color ? e.color : [1, 0.25, 0.04], s = 0.6 * e.scale;
    card(fx, 'scorchglow', add(arr(e.pos), [0, 0.03, 0]), [0, 1, 0], s, s, mul(c, 3 * e.intensity * k), e.env * e.opacity, e.age, 1, [e.seed % 10], undefined, fx.decals);
  },
};

// ------------------------------------------------------------------ smoke
function column({ height, width, color, opacity, life, rate, book = 'smoke_billow', glowK = 0, spread = 3.4 }) {
  return e => {
    const H = (e.o.height ?? height * e.scale) / e.scale, W = width;
    const drag = 0.35, v = H / life;
    const body = { book, shape: 'disc', radius: W * 0.6, offset: [0, W * 0.5, 0], shadow: W * 0.6, shadowAxis: true, coherent: true, speed: [v * 1.2, v * 1.5], spread: 0.1,
      drag, gravity: -v * drag * 0.95, wind: 1, turb: W * 0.35, turbF: 0.25 / W, grow: 1.3, fadeIn: 0.05, fadeOut: 0.5, spin: [-0.15, 0.15], rot: [-0.6, 0.6] };
    return {
      layers: [
        smoke({ ...body, id: 'body', rate, life: [life * 0.85, life * 1.15], size: [W * 0.9, W * spread], color, color1: color.map(c => Math.min(1, c * 1.7 + 0.03)), opacity, erode: 0.2, from: [0, 0.35], till: 0.9, lod: 0.6, gust: 0.35 }),
        smoke({ ...body, id: 'core', rate: rate * 0.6, radius: W * 0.3, life: [life * 0.5, life * 0.8], size: [W * 0.7, W * spread * 0.7], color: color.map(c => c * 0.8), opacity, erode: 0.15, from: [0.1, 0.4], min: 1 }),
        smoke({ ...body, id: 'fringe', book: 'smoke_wisp', rate: rate * 0.6, radius: W, coherent: false, life: [life * 0.6, life], size: [W * 1.1, W * spread * 1.25], spread: 0.2, wind: 1.1, turb: W * 0.6, rot: undefined, color: color.map(c => c * 1.6 + 0.04), opacity: opacity * 0.4, min: 1 }),
        ...(glowK ? [smoke({ ...body, id: 'lit', rate: rate * 0.8, radius: W * 0.4, life: [1.2, 1.8], size: [W * 0.8, W * 1.4], color, opacity: 0.5, glow: glowK, cool: 1.2, fadeIn: 0.15, fadeOut: 0.8, bias: W * 0.5 })] : []),
      ],
    };
  };
}
R.smoke_column = { loop: true, size: 12, set: 'smoke', prewarm: true, fadeOut: 2, books: ['smoke_billow', 'smoke_wisp'], scaleByRadius: false,
  build: e => column({ height: 18, width: (e.o.radius ? e.o.radius / e.scale : 1.3), color: [0.07, 0.064, 0.06], opacity: 0.9, life: 10, rate: 6, glowK: e.o.glow ?? 0.35 })(e) };
R.smoke = { loop: true, size: 3, set: 'smoke', prewarm: true, fadeOut: 1.5, books: ['smoke_puff', 'smoke_wisp'], scaleByRadius: false,
  build: e => column({ height: 4, width: e.o.radius ? e.o.radius / e.scale : 0.35, color: [0.25, 0.25, 0.25], opacity: 0.55, life: 4, rate: 6, book: 'smoke_puff' })(e) };

R.smoke_puff = {
  dur: 2, size: 0.8, set: 'smoke', books: ['smoke_puff', 'smoke_wisp'],
  build(e) {
    const o = e.o, s = o.size ?? 0.6, life = o.life ?? 1.8, sp = o.speed ?? 1.2;
    return { dur: life, layers: [smoke({ count: o.count ?? 5, fixed: !!o.count, radius: s * 0.3, life: [life * 0.7, life * 1.2], size: [s * 0.5, s * 1.5], speed: [sp * 0.5, sp * 1.3], spread: o.dir ? 0.6 : 3.14, rise: o.rise ?? 0.4,
      drag: 2, gravity: -0.3, color: [0.4, 0.4, 0.4], opacity: 0.55 })] };
  },
};

R.steam_vent = {
  loop: true, size: 2.5, set: 'smoke', prewarm: true, aimed: true, localDir: [0, 1, 0], fadeIn: 0.3, books: ['steam_loop', 'smoke_wisp'],
  build(e) {
    const sp = (e.o.speed ?? 6) / e.scale * (e.o.length ? e.o.length / 2.5 / e.scale : 1), hz = e.o.pulse;
    const curve = hz ? (e => Math.max(0, Math.sin(e.age * hz * 6.283)) * 2) : undefined;
    return { layers: [
      ...(hz ? [] : [{ id: 'jet', book: 'steam_loop', hold: true, face: 'axis', size: 0.9 * sp / 6, color: [0.85, 0.87, 0.9], opacity: 0.7 }]),
      wisp({ id: 'core', rate: 14, curve, life: [0.5, 0.9], size: [0.06, 0.45], speed: [sp * 0.8, sp * 1.1], spread: 0.1, drag: 2.5, color: [0.75, 0.77, 0.8], opacity: 0.3, fadeIn: 0.1, wind: 0.5, spin: [-1.5, 1.5] }),
      wisp({ id: 'cloud', rate: 7, curve, offset: [0, sp * 0.25, 0], radius: 0.2, life: [1.4, 2.4], size: [0.35, 1.2], speed: [sp * 0.2, sp * 0.35], spread: 0.35, drag: 1.5, gravity: -0.7, wind: 1, turb: 0.8, color: [0.75, 0.77, 0.8], opacity: 0.2, erode: 0.5, fadeIn: 0.2 }),
    ] };
  },
};

// ------------------------------------------------------------------ dust
R.dust_burst = {
  dur: 3, size: 2, set: 'combat', books: ['dust_burst', 'dust_kick', 'smoke_puff', 'smoke_wisp'],
  layers: [
    { book: 'dust_burst', count: 1, fixed: true, life: 2.6, size: [1.6, 2.3], color: DUST, opacity: 0.8, fadeIn: 0.02, fadeOut: 0.6, erode: 0.3 },
    { book: 'dust_kick', count: 1, fixed: true, life: 2.0, size: [1.3, 1.8], color: DUST.map(c => c * 0.8), opacity: 0.8, fadeIn: 0.02, fadeOut: 0.6, erode: 0.2 },
    smoke({ count: 8, shape: 'hemi', radius: 0.5, shadow: 0.5, radial: true, speed: [2, 5], rise: [0.5, 1.5], drag: 3, gravity: 0.1, life: [1.6, 2.8], size: [0.4, 1.2], color: DUST, opacity: 0.6, fadeIn: 0.05, erode: 0.35, collide: 'slide', vary: 0.15, from: [0.3, 0.6] }),
    smoke({ count: 12, shape: 'ring', radius: 0.6, even: true, offset: [0, 0.3, 0], shadow: 0.6, shadowAxis: true, radial: true, speed: [4, 7], rise: [0.2, 0.8], drag: 2.6, gravity: -0.1, life: [1.8, 3], size: [0.4, 1.2], color: DUST.map(c => c * 1.1), opacity: 0.5, fadeIn: 0.05, erode: 0.35, collide: 'slide', from: [0.3, 0.6] }),
    wisp({ count: 6, radius: 1.2, offset: [0, 0.8, 0], delay: 0.3, life: [2.5, 3.5], size: [1, 2.4], speed: [0.3, 1], spread: 1.4, color: DUST, opacity: 0.3, fadeIn: 0.25 }),
    { type: 'streaks', count: 6, offset: [0, 0.2, 0], speed: [6, 10], spread: 1.0, life: [0.3, 0.6], width: 0.14, grow: 3, linger: 0.7, drag: 2, color: DUST.map(c => c * 0.6), opacity: 0.5 },
    { book: 'grit', count: 8, lit: true, color: [0.2, 0.16, 0.12], life: [0.6, 1.1], size: [0.3, 0.7], speed: [3, 7], spread: 0.8, gravity: 9.8, drag: 0.5, opacity: 0.8, spin: [-2, 2] },
    { type: 'debris', count: 16, size: [0.015, 0.045], speed: [3, 8], spread: 0.9, color: [0.22, 0.18, 0.14], life: [2, 3.5] },
  ],
};

// ------------------------------------------------------------------ explosions
function blast({ r = 4, air = false, power = 1 }) {
  return {
    dur: 6, size: r, set: 'combat', books: ['explosion', 'explosion_air', 'fireball', 'smoke_billow', 'smoke_puff', 'smoke_wisp', 'dust_burst'],
    build(e) {
      const g = e.fx.groundFn(e.pos.x, e.pos.z), k = r / 4;
      const grounded = !air && e.pos.y - g < r * 0.5 * e.scale;
      const lift = grounded ? (g - e.pos.y) / e.scale : 0;
      const S = v => v * k;
      const mid = [0, grounded ? S(1.5) : 0, 0];
      const L = [
        glow({ size: [S(4), S(7)], life: 0.16, color: [1, 0.55, 0.22], gain: 3, hot: 0.7, offset: mid, bias: S(3) }),
        glow({ book: 'halo', size: [S(9), S(12)], life: 1.0, color: [1, 0.35, 0.08], gain: 0.45, hot: 0, offset: mid, bias: S(3) }),
        light({ offset: [0, grounded ? S(3) : 0, 0], intensity: 260 * k * k * power, range: 30 * k, life: 1.6, curve: 2, color: [1, 0.45, 0.15], prio: 3, radius: S(2), smoke: 0.5 }),
        light({ offset: [0, grounded ? S(3) : 0, 0], intensity: 400 * k * k * power, range: 40 * k, life: 0.2, color: [1, 0.7, 0.4], prio: 4, smoke: 0.5 }),
      ];
      if (grounded) {
        L.push({ id: 'main', book: 'explosion', count: 1, fixed: true, life: 6, size: [S(5.6), S(5.8)], from: 0.02, offset: [0, lift - S(0.15), 0], heat: 1.35, gain: 1.5, color: SOOT, fadeIn: 0.005, fadeOut: 0.35, erode: 0.12, wind: 0.2, soft: S(0.8) });
        L.push({ id: 'lobes', book: 'explosion_air', count: 3, shape: 'ring', radius: S(1.6), even: true, offset: [0, lift + S(1.8), 0], life: [3, 4], size: [S(2.2), S(2.8)], from: 0.02, radial: true, speed: [S(3), S(5)], rise: [S(1), S(3)], drag: 3, stagger: 0.1, heat: 1.3, gain: 1.2, color: SOOT, fadeIn: 0.01, fadeOut: 0.6, erode: 0.2, rot: [-0.5, 0.5], spin: 0, min: 1 });
        L.push({ book: 'dust_burst', group: 'smoke', count: 2, fixed: true, life: [3.5, 4.5], size: [S(4.5), S(6.5)], offset: [0, lift, 0], color: [0.26, 0.22, 0.18], opacity: 0.6, erode: 0.25, delay: 0.03, fadeIn: 0.03, bias: -S(1) });
        L.push(smoke({ id: 'skirt', book: ['smoke_puff', 'smoke_wisp'], shadow: S(2), shadowAxis: true, group: 'smoke', count: 14, shape: 'ring', radius: S(2), even: true, offset: [0, lift + S(0.5), 0], radial: true, speed: [S(10), S(16)], rise: [0.3, 1.5], drag: 2.8, life: [2.5, 4], size: [S(1), S(2.8)], color: [0.2, 0.165, 0.135], opacity: 0.4, erode: 0.45, collide: 'slide', delay: 0.04, from: [0.4, 0.7] }));
        L.push({ type: 'mark', kind: 'scorch', ground: true, size: S(10), heat: 1, cool: 4, reach: 3 });
      } else {
        L.push({ id: 'main', book: 'explosion_air', count: 1, fixed: true, life: 4.5, size: [S(4.4), S(4.6)], from: 0.02, heat: 1.3, gain: 1.3, color: SOOT, fadeIn: 0.005, fadeOut: 0.4, rot: [-0.4, 0.4], spin: 0 });
        L.push({ id: 'lobes', book: 'explosion_air', count: 3, radius: S(1.5), life: [3, 4], size: [S(1.8), S(2.6)], radial: true, speed: [S(3), S(5)], drag: 3, stagger: 0.1, color: SOOT, fadeIn: 0.01, fadeOut: 0.4, min: 1 });
      }
      const c = [0, grounded ? lift + S(1.2) : 0, 0];
      L.push({ id: 'fire', book: 'fireball', count: 3, radius: S(1.2), offset: c, life: [0.5, 0.9], size: [S(1.6), S(2.8)], grow: 4, speed: [S(4), S(8)], spread: grounded ? 1.2 : 3.14, drag: 4, heat: 1.4, gain: 1.4, stagger: 0.08, fadeIn: 0.02, bias: S(1.5), cover: 0.5 });
      L.push(smoke({ id: 'after', book: 'smoke_billow', shadow: S(2), shadowAt: [0, c[1] + S(2.5), 0], group: 'smoke', count: 8, radius: S(2), offset: [0, c[1] + S(2.5), 0], delay: 0.8, stagger: 1, life: [3.5, 5.5], size: [S(2), S(4)], speed: [S(0.8), S(2)], spread: 1.2, drag: 0.8, gravity: -S(0.7), wind: 0.8, color: SOOT, color1: [0.14, 0.135, 0.13], opacity: 0.55, fadeIn: 0.25, glow: 0.4, cool: 3, from: [0.3, 0.6], erode: 0.4 }));
      L.push(sparks({ id: 'sparks', count: 80, offset: c, speed: [S(10), S(32)], spread: grounded ? 1.4 : 3.14, life: [0.3, 1.2], size: [S(0.06), S(0.025)], stretch: 0.035, drag: 1.4, gain: 4 }));
      L.push(embers({ id: 'embers', rate: 0, count: 40, offset: c, radius: S(2), speed: [S(2), S(8)], spread: grounded ? 1.5 : 3.14, life: [1.5, 3.5], size: [S(0.035), S(0.015)], drag: 1.5, gravity: 0.3, delay: 0.15 }));
      // burning fragments that draw smoke trails
      L.push({ type: 'streaks', group: 'debris', count: 8, offset: c, speed: [S(20), S(36)], spread: grounded ? 1.25 : 3.14, life: [0.4, 1.0], width: S(0.35), grow: 3.5, linger: 1.3, drag: 1.8, gravity: 14, color: [0.08, 0.072, 0.065], opacity: 0.7, glow: [1, 0.4, 0.1], gain: 5, glowLife: 0.12, stagger: 0.08 });
      L.push({ type: 'debris', group: 'debris', count: 40, offset: c, radius: S(1.2), size: [S(0.03), S(0.1)], speed: [7 * Math.sqrt(k), 18 * Math.sqrt(k)], spread: grounded ? 1.15 : 3.14, color: [0.1, 0.09, 0.08], hot: 0.3, cool: 0.5, life: [4, 7], gravity: Number.isFinite(g) ? 9.8 : 0, stretchBy: [1.3, 0.6, 1] });
      L.push({ type: 'wave', group: 'wave', offset: c, facing: true, glow: false, distort: 1.4, r0: S(1), r1: S(13), life: 0.5, width: 0.15 });
      L.push({ type: 'screen', kind: 'exposure', amount: 0.5 * power, life: 0.4, reach: S(40) });
      L.push({ type: 'screen', kind: 'shake', amount: 0.6 * power, life: 0.6, reach: S(30) });
      return { layers: L };
    },
  };
}
R.explosion = blast({});
R.explosion_small = blast({ r: 1.5, power: 0.6 });
R.explosion_large = blast({ r: 12, power: 1.3 });
R.explosion_air = blast({ air: true });

R.torch = {
  loop: true, size: 0.35, set: 'fire', prewarm: true, fadeIn: 0.4, books: ['fire_small', 'smoke_wisp'],
  layers: [
    { id: 'body', book: 'fire_small', hold: true, size: 0.2, heat: 1.05, fps: 1.2 },
    { id: 'licks', book: 'fire_small', rate: 6, face: 'camera', rot: [-0.3, 0.3], spin: 0, life: [0.25, 0.4], size: [0.14, 0.08], rise: [0.6, 1], offset: [0, 0.12, 0], heat: 0.95, fadeIn: 0.2, min: 1 },
    { book: 'halo', hold: true, size: 0.7, offset: [0, 0.2, 0], color: [1, 0.4, 0.1], gain: 0.3, hot: 0 },
    embers({ rate: 3, offset: [0, 0.25, 0], size: [0.008, 0.004], life: [0.8, 1.6] }),
    wisp({ group: 'smoke', rate: 2.5, offset: [0, 0.45, 0], life: [1.5, 2.5], size: [0.1, 0.5], speed: 0.6, spread: 0.2, drag: 0.6, gravity: -0.35, color: [0.15, 0.15, 0.15], opacity: 0.2, fadeIn: 0.25 }),
    light({ offset: [0, 0.35, 0], intensity: 4, range: 9, flicker: 0.25 }),
  ],
};

export default R;
