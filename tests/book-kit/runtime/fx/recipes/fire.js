import { smoke, wisp, sparks, embers, glow, light, SOOT, DUST } from './common.js';
import { card, arr, add, mul } from '../draw.js';

const R = {};

R.campfire = {
  loop: true, size: 0.5, set: 'fire', prewarm: true, fadeIn: 0.8, fadeOut: 1.5,
  books: ['fire_loop', 'fire_small', 'smoke_wisp'],
  build(e) {
    const L = [
      { id: 'body', book: 'fire_loop', hold: true, size: 0.42, offset: [0, 0.02, 0], heat: 1.05, fps: 1 },
      { id: 'back', book: 'fire_loop', hold: true, size: 0.34, offset: [0.12, 0.02, -0.14], heat: 0.9, fps: 0.85, min: 1, aspect: 1.15 },
      { id: 'front', book: 'fire_small', hold: true, size: 0.36, offset: [-0.1, 0.05, 0.12], heat: 1.1, fps: 1.1, min: 2 },
      { id: 'licks', book: 'fire_small', rate: 3, shape: 'disc', radius: 0.25, life: [0.5, 0.9], size: [0.16, 0.26], rise: [0.3, 0.7], heat: 1, fadeIn: 0.25, fadeOut: 0.6, min: 1 },
      { id: 'halo', book: 'halo', hold: true, size: 1.3, offset: [0, 0.45, 0], color: [1, 0.4, 0.1], gain: 0.35, hot: 0, opacity: 0.8 },
      embers({ id: 'embers', rate: 10, shape: 'disc', radius: 0.25, offset: [0, 0.3, 0] }),
      sparks({ id: 'pops', group: 'embers', rate: 1.5, gust: 1.5, offset: [0, 0.2, 0], speed: [2, 4.5], spread: 0.6, life: [0.5, 1.2], size: [0.016, 0.008] }),
      wisp({ id: 'smoke', group: 'smoke', rate: 3.5, offset: [0, 0.9, 0], radius: 0.15, life: [3, 4.5], size: [0.3, 1.3], speed: [0.8, 1.2], spread: 0.2, drag: 0.5, gravity: -0.45, wind: 0.8, turb: 0.4, color: [0.22, 0.21, 0.2], opacity: 0.28, fadeIn: 0.25 }),
      light({ id: 'light', offset: [0, 0.7, 0], intensity: 14, range: 12, flicker: 0.22, radius: 0.4 }),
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
function column({ height, width, color, opacity, life, rate, book = 'smoke_puff', glowK = 0 }) {
  return e => {
    const H = (e.o.height ?? height * e.scale) / e.scale, W = width;
    const drag = 0.4, v = H / life;
    return {
      layers: [
        smoke({ id: 'body', book, rate, shape: 'disc', radius: W * 0.5, offset: [0, W * 0.4, 0], life: [life * 0.8, life * 1.2], size: [W * 0.8, W * 3.2], grow: 1.2, speed: [v * 1.1, v * 1.5], spread: 0.12,
          drag, gravity: -v * drag * 0.9, wind: 1, turb: W * 0.5, turbF: 0.6 / W, color, color1: color.map(c => Math.min(1, c * 1.8 + 0.04)), opacity, fadeIn: 0.06, fadeOut: 0.55, erode: 0.3, spin: [-0.25, 0.25], lod: 0.6 }),
        smoke({ id: 'fringe', book: 'smoke_wisp', rate: rate * 0.5, shape: 'disc', radius: W * 0.7, offset: [0, W, 0], life: [life * 0.6, life], size: [W, W * 3.6], grow: 1, speed: [v, v * 1.3], spread: 0.2,
          drag, gravity: -v * drag * 0.9, wind: 1.1, turb: W * 0.7, turbF: 0.5 / W, color: color.map(c => c * 1.5 + 0.03), opacity: opacity * 0.45, min: 1 }),
        ...(glowK ? [smoke({ id: 'lit', rate: rate * 0.8, shape: 'disc', radius: W * 0.4, offset: [0, W * 0.5, 0], life: [1, 1.6], size: [W * 0.7, W * 1.3], speed: v * 1.3, spread: 0.15, drag, gravity: -v * drag, color, opacity: 0.5, glow: glowK, cool: 1, fadeOut: 0.8 })] : []),
      ],
    };
  };
}
R.smoke_column = { loop: true, size: 12, set: 'smoke', prewarm: true, fadeOut: 2, books: ['smoke_puff', 'smoke_wisp'], scaleByRadius: false,
  build: e => column({ height: 16, width: (e.o.radius ? e.o.radius / e.scale : 1.1), color: [0.06, 0.057, 0.055], opacity: 0.85, life: 9, rate: 5, glowK: e.o.glow ?? 0.5 })(e) };
R.smoke = { loop: true, size: 3, set: 'smoke', prewarm: true, fadeOut: 1.5, books: ['smoke_puff', 'smoke_wisp'], scaleByRadius: false,
  build: e => column({ height: 4, width: e.o.radius ? e.o.radius / e.scale : 0.35, color: [0.25, 0.25, 0.25], opacity: 0.55, life: 4, rate: 5 })(e) };

R.smoke_puff = {
  dur: 2, size: 0.8, set: 'smoke', books: ['smoke_puff', 'smoke_wisp'],
  build(e) {
    const o = e.o, s = o.size ?? 0.6, life = o.life ?? 1.8, sp = o.speed ?? 1.2;
    return { dur: life, layers: [smoke({ count: o.count ?? 5, fixed: !!o.count, radius: s * 0.3, life: [life * 0.7, life * 1.2], size: [s * 0.5, s * 1.5], speed: [sp * 0.5, sp * 1.3], spread: o.dir ? 0.6 : 3.14, rise: o.rise ?? 0.4,
      drag: 2, gravity: -0.3, color: [0.4, 0.4, 0.4], opacity: 0.55 })] };
  },
};

R.steam_vent = {
  loop: true, size: 2.5, set: 'smoke', prewarm: true, aimed: true, localDir: [0, 1, 0], fadeIn: 0.3, books: ['steam_loop', 'smoke_wisp', 'smoke_puff'],
  build(e) {
    const sp = (e.o.speed ?? 6) / e.scale * (e.o.length ? e.o.length / 2.5 / e.scale : 1), hz = e.o.pulse;
    const curve = hz ? (e => Math.max(0, Math.sin(e.age * hz * 6.283)) * 2) : undefined;
    return { layers: [
      ...(hz ? [] : [{ id: 'jet', book: 'steam_loop', hold: true, face: 'axis', size: 0.9 * sp / 6, color: [0.85, 0.87, 0.9], opacity: 0.7 }]),
      wisp({ id: 'core', book: 'smoke_puff', rate: 16, curve, life: [0.5, 0.9], size: [0.08, 0.55], speed: [sp * 0.8, sp * 1.1], spread: 0.12, drag: 2.5, color: [0.85, 0.87, 0.9], opacity: 0.5, fadeIn: 0.1, wind: 0.5, spin: [-1.5, 1.5] }),
      wisp({ id: 'cloud', rate: 8, curve, offset: [0, sp * 0.2, 0], radius: 0.2, life: [1.5, 2.6], size: [0.4, 1.4], speed: [sp * 0.2, sp * 0.35], spread: 0.4, drag: 1.5, gravity: -0.8, wind: 1, turb: 0.8, color: [0.85, 0.87, 0.9], opacity: 0.35, fadeIn: 0.2 }),
    ] };
  },
};

// ------------------------------------------------------------------ dust
R.dust_burst = {
  dur: 3, size: 2, set: 'combat', books: ['dust_burst', 'dust_kick', 'smoke_puff', 'smoke_wisp'],
  layers: [
    { book: 'dust_burst', count: 2, fixed: true, life: [2.4, 3], size: [1.6, 2.3], color: DUST, opacity: 0.9, fadeIn: 0.02, fadeOut: 0.5, radius: 0.4, shape: 'disc', erode: 0.2 },
    { book: 'dust_kick', count: 1, fixed: true, life: 2.2, size: [1.3, 1.8], color: DUST.map(c => c * 0.8), opacity: 0.8, fadeIn: 0.02, fadeOut: 0.6 },
    smoke({ count: 12, shape: 'ring', radius: 0.6, even: true, offset: [0, 0.3, 0], radial: true, speed: [3, 6], rise: [0.2, 1], drag: 2.2, gravity: -0.15, life: [1.8, 3], size: [0.5, 1.5], color: DUST, opacity: 0.5, collide: 'slide' }),
    wisp({ count: 5, radius: 1, offset: [0, 0.8, 0], delay: 0.2, life: [2.5, 3.5], size: [1, 2.4], speed: [0.3, 1], spread: 1.4, color: DUST, opacity: 0.3, fadeIn: 0.25 }),
    { book: 'grit', count: 8, lit: true, color: [0.2, 0.16, 0.12], life: [0.6, 1.1], size: [0.3, 0.7], speed: [3, 7], spread: 0.8, gravity: 9.8, drag: 0.5, opacity: 0.8, spin: [-2, 2] },
    { type: 'debris', count: 14, size: [0.02, 0.06], speed: [3, 8], spread: 0.9, color: [0.25, 0.2, 0.15], life: [2, 3.5] },
  ],
};

// ------------------------------------------------------------------ explosions
function blast({ r = 4, air = false, power = 1 }) {
  return {
    dur: 6, size: r, set: 'combat', books: ['explosion', 'explosion_air', 'fireball', 'smoke_puff', 'smoke_wisp', 'dust_burst'],
    build(e) {
      const g = e.fx.groundFn(e.pos.x, e.pos.z), k = r / 4;
      const grounded = !air && e.pos.y - g < r * 0.5 * e.scale;
      const lift = grounded ? (g - e.pos.y) / e.scale : 0;
      const S = v => v * k;
      const trail = smoke({ count: 1, life: [0.8, 1.5], size: [S(0.12), S(0.5)], color: [0.12, 0.11, 0.1], opacity: 0.5, drag: 1, speed: 0, lod: 1.5 });
      const L = [
        glow({ size: [S(3), S(6)], life: 0.22, color: [1, 0.6, 0.25], gain: 5, offset: [0, grounded ? S(1.2) : 0, 0], bias: S(2) }),
        glow({ book: 'burst', size: [S(3), S(5)], life: 0.12, color: [1, 0.7, 0.4], gain: 4, offset: [0, grounded ? S(1) : 0, 0], bias: S(2) }),
        glow({ book: 'halo', size: [S(8), S(10)], life: 0.9, color: [1, 0.4, 0.12], gain: 0.5, hot: 0, offset: [0, grounded ? S(1.5) : 0, 0] }),
        light({ offset: [0, grounded ? S(2.5) : 0, 0], intensity: 500 * k * k * power, range: 30 * k, life: 1.4, curve: 2.5, color: [1, 0.5, 0.18], prio: 3, radius: S(1.5) }),
        light({ offset: [0, grounded ? S(2) : 0, 0], intensity: 1500 * k * k * power, range: 40 * k, life: 0.18, color: [1, 0.75, 0.5], prio: 4 }),
      ];
      if (grounded) {
        L.push({ id: 'main', book: 'explosion', count: 1, fixed: true, life: 5.5, size: [S(3.6), S(4.2)], offset: [0, lift - S(0.1), 0], warp: 1.25, heat: 1.15, color: SOOT, fadeIn: 0.01, fadeOut: 0.35, erode: 0.15, wind: 0.15, soft: S(0.6) });
        L.push({ id: 'lobes', book: 'explosion_air', count: 3, shape: 'disc', radius: S(1.6), offset: [0, lift + S(1.3), 0], life: [3, 4], size: [S(1.5), S(2.2)], radial: true, speed: [S(2), S(4)], rise: [S(1), S(2.5)], drag: 2.5, stagger: 0.15, heat: 1.1, color: SOOT, fadeIn: 0.02, fadeOut: 0.4, warp: 1.2, rot: [-0.5, 0.5], spin: 0, min: 1 });
        L.push({ book: 'dust_burst', group: 'smoke', count: 2, fixed: true, life: [3.5, 4.5], size: [S(4), S(6)], offset: [0, lift, 0], color: [0.3, 0.26, 0.22], opacity: 0.7, delay: 0.05, fadeIn: 0.05 });
        L.push(smoke({ id: 'skirt', group: 'smoke', count: 16, shape: 'ring', radius: S(1.5), even: true, offset: [0, lift + S(0.4), 0], radial: true, speed: [S(8), S(14)], rise: [0.3, 1.5], drag: 2.6, life: [2.5, 4], size: [S(0.9), S(2.6)], color: [0.28, 0.25, 0.21], opacity: 0.55, collide: 'slide', delay: 0.04 }));
        L.push({ type: 'mark', kind: 'scorch', ground: true, size: S(8), heat: 1, cool: 4, reach: 3 });
      } else {
        L.push({ id: 'main', book: 'explosion_air', count: 1, fixed: true, life: 4.5, size: [S(3.2), S(3.8)], warp: 1.2, heat: 1.15, color: SOOT, fadeIn: 0.01, fadeOut: 0.4, rot: [-0.4, 0.4], spin: 0 });
        L.push({ id: 'lobes', book: 'explosion_air', count: 3, radius: S(1.5), life: [3, 4], size: [S(1.6), S(2.4)], radial: true, speed: [S(2), S(4)], drag: 2.5, stagger: 0.12, color: SOOT, fadeIn: 0.02, fadeOut: 0.4, min: 1 });
      }
      const c = [0, grounded ? lift + S(1) : 0, 0];
      L.push({ id: 'fire', book: 'fireball', count: 4, radius: S(1), offset: c, life: [0.7, 1.2], size: [S(1.4), S(2.4)], speed: [S(3), S(7)], spread: grounded ? 1.3 : 3.14, drag: 3, heat: 1.2, stagger: 0.1, fadeIn: 0.03, bias: S(1) });
      L.push(smoke({ id: 'after', group: 'smoke', count: 8, radius: S(1.8), offset: [0, c[1] + S(1.5), 0], delay: 0.5, stagger: 0.8, life: [3.5, 5.5], size: [S(1.6), S(3.6)], speed: [S(0.8), S(2)], spread: 1.2, drag: 0.8, gravity: -S(0.7), wind: 0.8, color: SOOT, color1: [0.16, 0.15, 0.15], opacity: 0.6, fadeIn: 0.2, glow: 0.5, cool: 3 }));
      L.push(sparks({ id: 'sparks', count: 70, offset: c, speed: [S(8), S(26)], spread: grounded ? 1.4 : 3.14, life: [0.4, 1.4], size: [S(0.07), S(0.03)], stretch: 0.04, drag: 1.2, gain: 3 }));
      L.push(embers({ id: 'embers', rate: 0, count: 40, offset: c, radius: S(1.5), speed: [S(2), S(8)], spread: grounded ? 1.5 : 3.14, life: [1.5, 3.5], size: [S(0.03), S(0.012)], drag: 1.5, gravity: 0.5, delay: 0.1 }));
      // burning fragments that draw smoke trails
      L.push({ id: 'frags', book: 'ember', count: 10, offset: c, speed: [S(12), S(22)], spread: grounded ? 1.1 : 3.14, life: [0.8, 1.6], size: [S(0.06), S(0.03)], gravity: 9.8, drag: 0.6, temp: 0.9, temp1: 0.4, gain: 4, stretch: 0.03, collide: 'die', min: 1,
        sub: { trail: 30, emit: trail } });
      L.push({ type: 'debris', group: 'debris', count: 36, offset: c, radius: S(1), size: [S(0.05), S(0.16)], speed: [6 * Math.sqrt(k), 16 * Math.sqrt(k)], spread: grounded ? 1.1 : 3.14, color: [0.12, 0.11, 0.1], hot: 0.35, cool: 0.4, life: [4, 7], gravity: Number.isFinite(g) ? 9.8 : 0 });
      L.push({ type: 'wave', group: 'wave', offset: c, facing: true, glow: false, distort: 1.2, r0: S(1), r1: S(11), life: 0.55, width: 0.15 });
      L.push({ type: 'screen', kind: 'exposure', amount: 0.6 * power, life: 0.5, reach: S(40) });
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
    light({ offset: [0, 0.35, 0], intensity: 6, range: 9, flicker: 0.25 }),
  ],
};

export default R;
