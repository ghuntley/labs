// One-shot bursts: dust, splashes, sparks, smoke, litter, glass, money, confetti and the rest.
// Each is a few layers of shaped particles. `burst` in fx.js calls these.

// Shapes drawn by SHAPES below.
export const SH = { puff: 1, streak: 2, drop: 3, foam: 4, leaf: 5, chunk: 6, paper: 7, note: 8, shard: 9, star: 10, feather: 11, bubble: 12, scrap: 13, ring: 14, wisp: 15, glow: 16, splinter: 17 };

// How a particle is turned: toward the eye, along its flight, lying on the ground, or tumbling in the air.
export const FACE = 0, FLY = 1, LIE = 2, TUMBLE = 3;

// Returns colour and cover for shape `id` at age k. `px` is the size of a pixel across the quad; `facing` how squarely it meets the eye.
export const SHAPES = `
float sh1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
float shPx = 0.05;
float edgeAA(float d){ return 1.0 - smoothstep(-shPx, shPx, d); }
float bell(float d){ return exp(-d * d); }
vec4 shaped(float id, vec2 uv, float seed, float k, vec4 C, float facing, float px){
  shPx = clamp(px, 0.01, 0.5);
  vec2 q = uv * 2.0 - 1.0; float r = length(q); vec3 col = C.rgb; float a = 0.0;
  vec2 o = vec2(seed * 7.31, seed * 3.17);
  if (id < 1.5) { // a billow, lit from above, thinning from its edges as it ages
    vec2 w = uv * 0.45 + o + vec2(k * 0.08, -k * 0.12);
    float n = texture2D(uNoise, w).r * 0.6 + texture2D(uNoise, w * 2.1 + 0.3).g * 0.4;
    float body = (1.0 - r) * 1.3 + (n - 0.5) * 1.1 - k * 0.45;
    a = smoothstep(0.05, 0.75, body) * (1.0 - smoothstep(0.75, 1.0, r));
    float up = texture2D(uNoise, w + vec2(0.0, 0.06)).r - texture2D(uNoise, w).r;
    col *= clamp(0.85 + q.y * 0.3 - up * 3.0 + (n - 0.5) * 0.5, 0.45, 1.5);
  } else if (id < 2.5) { // a spark drawn out along its flight, hottest at the head
    float across = exp(-q.x * q.x * 9.0), along = smoothstep(-1.0, 0.7, q.y) * (1.0 - smoothstep(0.75, 1.0, q.y));
    a = across * along; col *= 0.6 + 1.2 * exp(-q.x * q.x * 30.0) * smoothstep(0.0, 0.8, q.y);
  } else if (id < 3.5) { // a drop: clear in the middle, bright at the rim, with a glint
    vec2 d = vec2(q.x * (1.0 + 0.5 * max(-q.y, 0.0)), q.y); float e = length(d);
    a = (1.0 - smoothstep(0.4, 1.0, e)) * (0.6 + 0.4 * smoothstep(0.2, 0.8, e)) * (0.6 + 0.4 * smoothstep(-1.0, 0.5, q.y));
    col = col * (0.7 + 0.6 * e) + (col + 0.1) * 1.4 * (1.0 - smoothstep(0.0, 0.4, length(q - vec2(-0.25, 0.35))));
  } else if (id < 4.5) { // froth
    float n = texture2D(uNoise, uv * 0.9 + o).b, m = texture2D(uNoise, uv * 0.4 + o).r;
    a = smoothstep(0.1, 0.7, (1.0 - r) + (m - 0.5) * 0.9 - k * 0.35) * (1.0 - smoothstep(0.7, 1.0, r)) * (0.6 + 0.4 * n);
    col *= 0.7 + 0.4 * smoothstep(0.3, 0.7, n) + q.y * 0.15;
  } else if (id < 5.5) { // a leaf with a midrib
    float y = q.y, wdt = 0.62 * pow(max(1.0 - y * y, 0.0), 0.8) * (1.0 + 0.12 * sin(y * 14.0 + seed * 9.0));
    a = edgeAA(abs(q.x + 0.1 * y * y) - wdt);
    col *= (0.75 + 0.35 * (0.5 + 0.5 * q.x)) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.07, abs(q.x + 0.1 * y * y))));
  } else if (id < 6.5) { // a clod or a chip, faceted
    float an = atan(q.y, q.x), sides = 5.0 + floor(sh1(seed) * 3.0), seg = 6.2832 / sides;
    float f = floor((an + 3.1416) / seg), l = mod(an + 3.1416, seg) - seg * 0.5;
    float rad = (0.55 + 0.3 * sh1(f + seed * 13.0)) / cos(l);
    a = edgeAA(r - min(rad, 0.95));
    col *= 0.6 + 0.7 * sh1(f * 3.1 + seed) * (0.6 + 0.4 * (q.y * 0.5 + 0.5));
  } else if (id < 7.5) { // a torn sheet of print
    vec2 e = abs(q) - vec2(0.72, 0.95);
    float torn = (texture2D(uNoise, uv * 0.7 + o).g - 0.5) * 0.25;
    a = edgeAA(max(e.x, e.y) + torn * step(0.5, sh1(seed * 3.0)) + 0.03);
    float row = floor(uv.y * 16.0), len = 0.3 + 0.6 * sh1(row + seed * 50.0);
    float ink = step(0.55, fract(uv.y * 16.0)) * step(abs(q.x), 0.55) * step(abs(q.y), 0.75) * step((q.x + 0.55) / 1.1, len);
    ink *= 1.0 - smoothstep(0.04, 0.12, px);
    col *= (1.0 - 0.45 * ink) * (0.85 + 0.2 * sin(q.x * 2.5 + seed * 6.0));
  } else if (id < 8.5) { // a banknote: border, portrait oval and a watermark
    vec2 e = abs(q) - vec2(0.97, 0.5); a = edgeAA(max(e.x, e.y));
    float fr = max(abs(q.x) / 0.97, abs(q.y) / 0.5);
    float border = smoothstep(0.8, 0.84, fr) * (1.0 - smoothstep(0.9, 0.93, fr));
    float face = 1.0 - smoothstep(0.26, 0.3, length((q - vec2(0.45, 0.0)) * vec2(1.2, 0.85)));
    float mark = 1.0 - smoothstep(0.18, 0.22, length(q - vec2(-0.5, 0.0)));
    float guil = 0.5 + 0.5 * sin(length(q - vec2(0.0, 0.0)) * 40.0);
    col = mix(col, col * 0.45, max(border, face * 0.8) * 0.8); col = mix(col, col * 1.5 + 0.05, mark * 0.6); col *= 1.0 + 0.08 * (guil - 0.5) * (1.0 - smoothstep(0.03, 0.08, px));
  } else if (id < 9.5) { // a shard of glass
    float s1 = sh1(seed), s2 = sh1(seed + 1.7);
    float d = max(max(dot(q, normalize(vec2(1.0, 0.3 + s1))) - 0.35, dot(q, normalize(vec2(-0.8, 0.6 * s2 + 0.1))) - 0.4), dot(q, normalize(vec2(0.1 - s2 * 0.4, -1.0))) - 0.5);
    a = edgeAA(d);
    col *= 0.5 + 1.5 * smoothstep(-0.15, 0.0, d) + 3.0 * pow(facing, 12.0);
  } else if (id < 10.5) { // a four-pointed glint
    vec2 b = abs(q);
    float rays = (exp(-b.x * 34.0) * pow(max(1.0 - b.y, 0.0), 2.0) + exp(-b.y * 34.0) * pow(max(1.0 - b.x, 0.0), 2.0)) * 0.8;
    vec2 dg = abs(vec2(q.x + q.y, q.x - q.y) * 0.7071);
    rays += 0.35 * (exp(-dg.x * 30.0) * max(1.0 - dg.y * 1.8, 0.0) + exp(-dg.y * 30.0) * max(1.0 - dg.x * 1.8, 0.0));
    a = min(1.0, rays + exp(-r * r * 30.0) + 0.25 * exp(-r * r * 6.0)) * (1.0 - smoothstep(0.85, 1.0, r));
  } else if (id < 11.5) { // a feather, curved along its quill
    float y = q.y, x = q.x - 0.2 * (y * y - 0.3);
    float wdt = 0.5 * sin(clamp((y + 0.7) / 1.7, 0.0, 1.0) * 3.1416) * (x > 0.0 ? 1.0 : 0.75);
    float barb = 0.85 + 0.15 * sin((y - abs(x) * 0.8) * 45.0) * (1.0 - smoothstep(0.03, 0.08, px));
    float gap = step(0.2, texture2D(uNoise, vec2((y - abs(x)) * 1.5, seed)).r - abs(x) * 0.4);
    float vane = (1.0 - smoothstep(wdt * 0.6, wdt + 0.02, abs(x))) * step(0.01, wdt) * mix(1.0, gap, 0.6);
    float quill = (1.0 - smoothstep(0.02, 0.06, abs(x))) * step(abs(y), 0.95);
    a = min(1.0, max(vane * barb * 1.3, quill)); col *= 0.75 + 0.3 * barb;
  } else if (id < 12.5) { // a bubble: thin bright skin, a window of light above and a softer one below
    float e = length(q * vec2(1.0, 1.08));
    float skin = smoothstep(0.55, 0.92, e) * (1.0 - smoothstep(0.9, 1.0, e));
    float hi = 1.0 - smoothstep(0.08, 0.24, length(q - vec2(-0.35, 0.4)));
    float lo = (1.0 - smoothstep(0.1, 0.4, length(q - vec2(0.3, -0.5)))) * 0.4;
    a = (skin * skin * 0.6 + hi * 1.2 + lo * 0.7 + 0.05 * step(e, 0.9));
  } else if (id < 13.5) { // confetti
    vec2 e = abs(q) - vec2(0.9, 0.55); a = edgeAA(max(e.x, e.y));
    col *= 1.0 + 1.5 * pow(facing, 16.0) * step(0.6, sh1(seed));
  } else if (id < 14.5) { // a ring spreading
    float w = mix(0.14, 0.06, k), at = 0.85 - w;
    float br = 0.4 + 0.8 * texture2D(uNoise, uv * 0.8 + o).g;
    a = bell((r - at) / w) * br * (1.0 - smoothstep(0.92, 1.0, r));
    a += 0.4 * bell((r - at * 0.7) / (w * 0.9)) * br + 0.2 * bell((r - at * 0.45) / w);
  } else if (id < 15.5) { // a wisp, curling as it goes
    vec2 w = vec2(uv.x * 0.5, uv.y * 0.3 - k * 0.35) + o;
    float n = texture2D(uNoise, w).g, m = texture2D(uNoise, w * 1.9 + n * 0.3).r;
    float curl = q.x + (n - 0.5) * 1.4 * (0.4 + k);
    float body = exp(-curl * curl * 5.0) * (1.0 - smoothstep(0.3, 1.0, abs(q.y)));
    float ridge = 1.0 - abs(m * 2.0 - 1.0);
    a = body * (0.35 + 0.9 * ridge * ridge) * (1.0 - smoothstep(0.7, 1.0, r));
  } else if (id < 16.5) { // a soft glow
    a = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r));
  } else { // a splinter
    float wdt = 0.3 * (1.0 - abs(q.y)) + 0.05 * sin(q.y * 9.0 + seed * 20.0);
    a = edgeAA(abs(q.x) - wdt * 1.4) * step(abs(q.y), 0.98);
    col *= 0.7 + 0.5 * step(0.0, q.x) + 0.15 * sin(q.x * 30.0);
  }
  return vec4(col, clamp(a, 0.0, 1.5) * C.a);
}
`;

const R = Math.random, rr = (a, b) => a + (b - a) * R(), rnd = (a = 1) => (R() - 0.5) * 2 * a, pick = l => l[(R() * l.length) | 0];
const TAU = Math.PI * 2;
const vary = (c, k) => { const o = c.map(q => q * k); if (c.alb) { o.alb = c.alb.map(q => q * k); o.alb.least = c.alb.least; } return o; };

const CONFETTI = [[0.9, 0.08, 0.1], [1.0, 0.65, 0.05], [0.1, 0.7, 0.2], [0.08, 0.35, 1.0], [0.9, 0.15, 0.7], [0.95, 0.95, 0.9], [0.1, 0.8, 0.9]];
const NOTES = [[0.85, 0.55, 0.32], [0.65, 0.45, 0.7], [0.45, 0.7, 0.62], [0.8, 0.42, 0.4], [0.5, 0.6, 0.82]];
const LEAVES = [[0.55, 0.25, 0.05], [0.6, 0.4, 0.06], [0.4, 0.14, 0.04], [0.3, 0.32, 0.07], [0.32, 0.2, 0.08]];
const RUBBLE = [[0.42, 0.38, 0.33], [0.3, 0.2, 0.12], [0.5, 0.48, 0.44], [0.2, 0.19, 0.18], [0.45, 0.2, 0.12]];

// B: { x, y, z, n, s, k (sqrt of s), floor, lit(r,g,b), add(o), soft(o), many(count), flash }
export const BURSTS = {
  dust(B) { // a low rolling ring, a slower cloud over it and a few grains
    const { x, y, z, n, s, k, lit } = B, c = lit(0.36, 0.32, 0.27), low = y - B.floor < 0.6;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(0.4), v = rr(0.8, 2.0) * k;
      B.soft({ sh: SH.puff, x: x + Math.cos(a) * 0.1 * s, y: y + rr(0, 0.1) * s, z: z + Math.sin(a) * 0.1 * s, vx: Math.cos(a) * v, vy: low ? rr(0.1, 0.6) * k : rnd(0.8) * k, vz: Math.sin(a) * v,
        s: 0.3 * s, s2: rr(1.0, 1.6) * s, ease: 1, c: vary(c, rr(0.85, 1.1)), a: 0.32, drag: 3, g: -0.15, life: rr(1.2, 2.2), spin: rnd(0.8), fin: 0.06, wait: R() * 0.08 });
    }
    for (let i = 0; i < B.many(n * 0.3); i++) B.soft({ sh: SH.puff, x: x + rnd(0.2 * s), y: y + 0.2 * s, z: z + rnd(0.2 * s), vx: rnd(0.4), vy: rr(0.3, 0.7), vz: rnd(0.4), s: 0.6 * s, s2: 2.2 * s, ease: 1, c, a: 0.12, drag: 1.5, life: rr(2.2, 3.2), spin: rnd(0.4), fin: 0.2 });
    for (let i = 0; i < B.many(n * 0.8); i++) B.soft({ sh: SH.chunk, x, y, z, vx: rnd(1.6) * k, vy: rr(0.8, 2.4) * k, vz: rnd(1.6) * k, s: rr(0.015, 0.035) * k, c: lit(0.25, 0.21, 0.17), g: 9.8, life: rr(0.5, 0.9), floor: B.floor, bounce: 0.3, spin: rnd(10), hard: 1 });
  },

  splash(B) { // a crown of drops, a jet up the middle, hanging spray and rings on the water
    const { x, y, z, n, s, k, lit } = B, c = lit(0.62, 0.68, 0.74, 0.05);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const a = R() * TAU, v = rr(0.5, 1.8) * k;
      B.soft({ sh: SH.drop, turn: FLY, x: x + Math.cos(a) * 0.1 * s, y, z: z + Math.sin(a) * 0.1 * s, vx: Math.cos(a) * v, vy: rr(1.5, 4.2) * k, vz: Math.sin(a) * v,
        s: rr(0.018, 0.045) * k, len: 0.035, c, a: 0.75, g: 9.8, life: rr(0.6, 1.1) * Math.max(0.7, k), fin: 0.02, floor: Math.min(B.floor, y - 0.05), die: 1 });
    }
    for (let i = 0; i < B.many(n * 0.4); i++) B.soft({ sh: SH.puff, x: x + rnd(0.15 * s), y: y + 0.1 * k, z: z + rnd(0.15 * s), vx: rnd(0.7) * k, vy: rr(0.8, 2.2) * k, vz: rnd(0.7) * k, s: 0.18 * k, s2: 0.65 * k, ease: 1, c, a: 0.22, g: 2.5, drag: 1.5, life: rr(0.6, 1.0), spin: rnd(1) });
    if (n >= 4) {
      for (let i = 0; i < B.many(n * 0.4); i++) B.soft({ sh: SH.drop, turn: FLY, x: x + rnd(0.05), y, z: z + rnd(0.05), vx: rnd(0.3), vy: rr(3, 5) * k, vz: rnd(0.3), s: rr(0.04, 0.07) * k, len: 0.04, c, a: 0.75, g: 9.8, life: 1.1 * k, wait: rr(0.05, 0.15), fin: 0.02, floor: Math.min(B.floor, y - 0.05), die: 1 });
      for (let i = 0; i < 2; i++) B.soft({ sh: SH.ring, turn: LIE, x, y: y + 0.01, z, s: 0.2 * k, s2: (1.4 + i * 0.6) * k, ease: 1, c, a: 0.3, life: 0.9 + i * 0.3, wait: i * 0.15, fin: 0.05 });
    }
  },

  spark(B) { // white-hot streaks that bounce and cool to red, a flash and drifting embers
    const { x, y, z, n, k } = B;
    for (let i = 0; i < B.many(n * 1.5); i++) B.add({ sh: SH.streak, turn: FLY, x, y, z, vx: rnd(4) * k, vy: rr(-0.5, 4.5) * k, vz: rnd(4) * k, s: rr(0.025, 0.04) * k, len: 0.04, c: [9, 6, 2.5], c2: [4, 0.7, 0.08], g: 9, drag: 1.2, life: rr(0.35, 0.9), fin: 0.01, floor: B.floor, bounce: 0.4 });
    for (let i = 0; i < B.many(n * 0.5); i++) B.add({ sh: SH.glow, x, y, z, vx: rnd(1.2) * k, vy: rr(0, 1.5) * k, vz: rnd(1.2) * k, s: rr(0.03, 0.05) * k, s2: 0.01, c: [6, 2.2, 0.4], c2: [2, 0.3, 0.03], g: 1.5, drag: 2, sway: 0.6, life: rr(0.8, 1.6), twinkle: 30 });
    B.add({ sh: SH.glow, x, y, z, s: 0.7 * k, s2: 0.3 * k, c: [5, 2.6, 0.8], a: 0.8 * B.flash, life: 0.14, fin: 0.01 });
    B.add({ sh: SH.star, x, y, z, s: 0.6 * k, s2: 0.9 * k, c: [6, 4, 2], a: 0.8 * B.flash, life: 0.12, fin: 0.01 });
  },

  smoke(B) { // billows that swell and curl upward, with thinner wisps among them
    const { x, y, z, n, s, k, lit } = B, c = lit(0.36, 0.37, 0.4, 0.04), c2 = lit(0.5, 0.52, 0.56, 0.04);
    for (let i = 0; i < n; i++) B.soft({ sh: i % 3 === 2 ? SH.wisp : SH.puff, x: x + rnd(0.12 * s), y: y + rnd(0.08 * s), z: z + rnd(0.12 * s), vx: rnd(0.5) * k, vy: rr(0.4, 1.1) * k, vz: rnd(0.5) * k,
      s: 0.3 * s, s2: rr(1.4, 2.1) * s, ease: 1, c, c2, a: 0.32, drag: 1.4, g: -0.35, curl: 0.7, life: rr(2.2, 3.4), spin: rnd(0.7), wait: R() * 0.4, fin: 0.12, asp: i % 3 === 2 ? 1.6 : 1, rot: i % 3 === 2 ? rnd(0.4) : undefined });
  },

  leaves(B) { // kicked up, then rocking down to settle
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < B.many(n * 1.5); i++) B.soft({ sh: SH.leaf, turn: TUMBLE, x: x + rnd(0.15), y, z: z + rnd(0.15), vx: rnd(1.8) * k, vy: rr(1, 3) * k, vz: rnd(1.8) * k, s: rr(0.1, 0.16) * k, c: lit(...pick(LEAVES), 0.1), g: 3, drag: 2.4, sway: 1.6, flip: rr(4, 9), spin: rnd(5), life: rr(1.8, 2.8), floor: B.floor, hard: 1 });
  },

  earth(B) { // clods thrown in arcs, fine crumbs and a brown puff
    const { x, y, z, n, s, k, lit } = B;
    for (let i = 0; i < n; i++) {
      const big = R() < 0.25, t = rr(0.7, 1.3);
      B.soft({ sh: SH.chunk, x: x + rnd(0.08), y, z: z + rnd(0.08), vx: rnd(1.5) * k, vy: rr(1.2, 3.4) * k, vz: rnd(1.5) * k, s: (big ? rr(0.09, 0.14) : rr(0.035, 0.07)) * k, c: lit(0.2 * t, 0.13 * t, 0.08 * t, 0.1), g: 9.8, life: rr(0.9, 1.5), floor: B.floor, bounce: 0.2, spin: rnd(12), hard: 1 });
      if (i % 2 === 0) B.soft({ sh: SH.drop, turn: FLY, x, y, z, vx: rnd(2) * k, vy: rr(1, 3) * k, vz: rnd(2) * k, s: 0.018 * k, len: 0.02, c: lit(0.1, 0.07, 0.045, 0.01), a: 0.9, g: 9.8, life: 0.6, fin: 0.02 });
    }
    for (let i = 0; i < B.many(n * 0.35); i++) B.soft({ sh: SH.puff, x: x + rnd(0.1), y, z: z + rnd(0.1), vx: rnd(0.8) * k, vy: rr(0.3, 1.2) * k, vz: rnd(0.8) * k, s: 0.15 * s, s2: 0.7 * s, ease: 1, c: lit(0.3, 0.23, 0.16, 0.01), a: 0.3, drag: 2.5, life: rr(0.8, 1.4), spin: rnd(1) });
  },

  paper(B) { // sheets flung up that see-saw down
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < n; i++) { const t = rr(0.85, 1.05);
      B.soft({ sh: SH.paper, turn: TUMBLE, x: x + rnd(0.1), y, z: z + rnd(0.1), vx: rnd(2) * k, vy: rr(1.2, 3.4) * k, vz: rnd(2) * k, s: rr(0.14, 0.24) * k, c: lit(0.8 * t, 0.78 * t, 0.72 * t, 0.15), g: 2.6, drag: 3, sway: 1.8, flip: rr(3, 7), spin: rnd(4), life: rr(2, 3), floor: B.floor, hard: 1 }); }
  },

  petals(B) {
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < n; i++) B.soft({ sh: SH.leaf, turn: TUMBLE, x, y, z, vx: rnd(1.5) * k, vy: rr(0.5, 2) * k, vz: rnd(1.5) * k, s: 0.06, c: lit(0.9, 0.5, 0.55, 0.08), g: 1, drag: 2, sway: 1.2, flip: 5, spin: rnd(3), life: 3, floor: B.floor, hard: 1 });
  },

  glass(B) { // shards that flash as they turn and skitter on the floor, in a glitter of dust
    const { x, y, z, n, k, lit } = B, c = lit(0.6, 0.75, 0.8, 0.5);
    for (let i = 0; i < B.many(n * 1.5); i++) B.add({ sh: SH.shard, turn: TUMBLE, x: x + rnd(0.06), y: y + rnd(0.06), z: z + rnd(0.06), vx: rnd(3) * k, vy: rr(0.5, 3.5) * k, vz: rnd(3) * k, s: rr(0.05, 0.12) * k, c, a: 0.9, g: 9.8, flip: rr(10, 22), spin: rnd(12), life: rr(1.0, 1.8), floor: B.floor, bounce: 0.35, hard: 1 });
    for (let i = 0; i < B.many(n * (B.solid ? 1.5 : 1)); i++) B.add({ sh: B.solid ? SH.streak : SH.star, turn: B.solid ? FLY : FACE, len: 0.012, x: x + rnd(0.1), y, z: z + rnd(0.1), vx: rnd(2.4) * k, vy: rr(0, 3) * k, vz: rnd(2.4) * k, s: (B.solid ? rr(0.02, 0.04) : rr(0.05, 0.11)) * k, c: [2.6, 3, 3.4], g: 9, drag: 0.6, life: rr(0.3, 0.8), twinkle: 25 });
    B.add({ sh: SH.glow, x, y, z, s: 0.4 * k, s2: 0.7 * k, c: [1.2, 1.5, 1.8], a: 0.35 * B.flash, life: 0.12, fin: 0.01 });
  },

  glint(B) { // one bright star, a widening ring and motes spiralling up
    const { x, y, z, n, k } = B, c = [2.6, 1.9, 0.95], c2 = [2.4, 1.2, 0.4];
    B.add({ sh: SH.star, x, y, z, s: 0.15 * k, s2: 0.45 * k, ease: 1, c, a: 0.8, life: 0.45, spin: 1.5, rot: 0, fin: 0.2 });
    B.add({ sh: SH.glow, x, y, z, s: 0.3 * k, s2: 0.6 * k, ease: 1, c, a: 0.25, life: 0.35, fin: 0.1 });
    for (let i = 0; i < n; i++) { const a = i / n * TAU, v = rr(0.5, 1.3) * k;
      B.add({ sh: i % 2 ? SH.star : SH.glow, x: x + Math.cos(a) * 0.08, y: y + rnd(0.1), z: z + Math.sin(a) * 0.08, vx: Math.cos(a) * v, vy: rr(0.2, 1.4) * k, vz: Math.sin(a) * v, s: (i % 2 ? rr(0.1, 0.18) : rr(0.05, 0.09)) * k, s2: 0, c, c2, drag: 2.5, g: -0.6, life: rr(0.6, 1.2), twinkle: 18, spin: rnd(3), wait: R() * 0.12 }); }
  },

  breath(B) { // a short warm cloud that unrolls and is gone
    const { x, y, z, n, k, lit } = B, c = lit(0.7, 0.73, 0.78, 0.07);
    for (let i = 0; i < n; i++) B.soft({ sh: i % 2 ? SH.wisp : SH.puff, x: x + rnd(0.03), y: y + rnd(0.02), z: z + rnd(0.03), vx: rnd(0.25) * k, vy: rr(0, 0.2), vz: rnd(0.25) * k, s: 0.07 * k, s2: rr(0.3, 0.45) * k, ease: 1, c, a: 0.2, drag: 1.8, g: -0.12, life: rr(1.1, 1.8), spin: rnd(0.8), wait: i / n * 0.4, fin: 0.2 });
  },

  beer(B) { // amber gouts, ropes of it, and a head of froth
    const { x, y, z, n, k, lit } = B, c = lit(1.0, 0.55, 0.1, 0.2), f = lit(0.95, 0.9, 0.78, 0.2);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, v = rr(0.6, 2.2) * k, up = rr(1.2, 3.6) * k;
      for (let j = 0; j < 3; j++) { const m = 1 - j * 0.12; // each gout trails smaller drops along the same arc
        B.soft({ sh: SH.drop, turn: FLY, x, y, z, vx: Math.cos(a) * v * m + rnd(0.1), vy: up * m, vz: Math.sin(a) * v * m + rnd(0.1), s: rr(0.04, 0.07) * k * (1 - j * 0.25), len: 0.04, c, a: 1, g: 9.8, life: rr(0.7, 1.1), fin: 0.02, floor: B.floor, die: 1 }); }
      if (i % 2 === 0) B.soft({ sh: SH.foam, x, y, z, vx: Math.cos(a) * v * 0.6, vy: up * 0.8, vz: Math.sin(a) * v * 0.6, s: rr(0.05, 0.1) * k, s2: 0.13 * k, c: f, a: 0.6, g: 8, drag: 0.8, life: rr(0.5, 0.9), fin: 0.03, floor: B.floor, spin: rnd(3) });
    }
    for (let i = 0; i < B.many(n * 0.25); i++) B.soft({ sh: SH.puff, x, y, z, vx: rnd(0.8) * k, vy: rr(0.5, 1.5) * k, vz: rnd(0.8) * k, s: 0.12 * k, s2: 0.45 * k, ease: 1, c: f, a: 0.18, g: 2, drag: 2, life: 0.6 });
  },

  notes(B) { // a fountain of banknotes that hang and flutter down
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < B.many(n * 1.3); i++) B.soft({ sh: SH.note, turn: TUMBLE, x: x + rnd(0.15), y, z: z + rnd(0.15), vx: rnd(2.4) * k, vy: rr(2, 4.5) * k, vz: rnd(2.4) * k, s: rr(0.18, 0.22) * Math.min(k, 1.2), c: lit(...pick(NOTES), 0.25), g: 2.4, drag: 2.8, sway: 2, flip: rr(5, 10), spin: rnd(5), life: rr(2.4, 3.6), floor: B.floor, hard: 1, wait: R() * 0.2 });
    if (!B.solid) for (let i = 0; i < B.many(n * 0.3); i++) B.add({ sh: SH.star, x: x + rnd(0.6), y: y + rr(0, 0.8), z: z + rnd(0.6), vy: 0.2, s: 0.14, s2: 0, c: [3, 2.5, 1.3], life: 0.5, wait: rr(0.1, 1.0), fin: 0.3 });
  },

  feathers(B) { // a burst of down and longer plumes rocking slowly to the floor
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < n; i++) { const t = rr(0.8, 1);
      B.soft({ sh: SH.feather, turn: TUMBLE, x: x + rnd(0.15), y: y + rnd(0.1), z: z + rnd(0.15), vx: rnd(2.6) * k, vy: rr(0.5, 3.2) * k, vz: rnd(2.6) * k, s: rr(0.12, 0.2) * k, c: lit(0.85 * t, 0.84 * t, 0.82 * t, 0.2), g: 0.9, drag: 3.2, sway: 1.4, flip: rr(2, 5), spin: rnd(2), life: rr(3, 4.5), floor: B.floor, hard: 1 }); }
    for (let i = 0; i < B.many(n * 0.6); i++) B.soft({ sh: SH.foam, x, y, z, vx: rnd(2) * k, vy: rr(0, 2.5) * k, vz: rnd(2) * k, s: rr(0.02, 0.04) * k, c: lit(0.8, 0.8, 0.8, 0.12), a: 0.5, g: 0.4, drag: 3, sway: 0.8, life: rr(2, 3.5) });
    for (let i = 0; i < B.many(n * 0.15); i++) B.soft({ sh: SH.puff, x, y, z, vx: rnd(0.8), vy: rr(0.2, 1), vz: rnd(0.8), s: 0.3 * k, s2: 1.0 * k, ease: 1, c: lit(0.7, 0.7, 0.7, 0.1), a: 0.1, drag: 2, life: 1.2 });
  },

  debris(B) { // chunks and splinters that bounce and come to rest, and the dust of the break
    const { x, y, z, n, s, k, lit } = B;
    for (let i = 0; i < n; i++) { const wood = R() < 0.4;
      B.soft({ sh: wood ? SH.splinter : SH.chunk, x: x + rnd(0.1), y: y + rnd(0.1), z: z + rnd(0.1), vx: rnd(2.6) * k, vy: rr(1.2, 4.2) * k, vz: rnd(2.6) * k, s: (wood ? rr(0.14, 0.26) : rr(0.06, 0.15)) * k, c: lit(...(wood ? [0.4, 0.26, 0.13] : pick(RUBBLE)), 0.1), g: 9.8, life: rr(1.3, 2.2), floor: B.floor, bounce: 0.35, spin: rnd(14), hard: 1 }); }
    for (let i = 0; i < B.many(n * 0.3); i++) B.soft({ sh: SH.puff, x: x + rnd(0.2), y, z: z + rnd(0.2), vx: rnd(1.2) * k, vy: rr(0.2, 1.2) * k, vz: rnd(1.2) * k, s: 0.25 * s, s2: 1.0 * s, ease: 1, c: lit(0.36, 0.33, 0.3, 0.03), a: 0.28, drag: 2.5, life: rr(1, 1.7), spin: rnd(1) });
  },

  bubbles(B) { // big wobbling ones racing up and a cloud of fine ones behind
    const { x, y, z, n, k } = B, c = [0.55, 0.85, 1.0];
    for (let i = 0; i < n; i++) { const big = R() < 0.3, sz = (big ? rr(0.06, 0.11) : rr(0.02, 0.06)) * k;
      B.add({ sh: SH.bubble, x: x + rnd(0.15 * k), y: y + rnd(0.15 * k), z: z + rnd(0.15 * k), vx: rnd(0.8) * k, vy: rr(0.2, 1.2) * k, vz: rnd(0.8) * k, s: sz, s2: sz * 1.3, c, a: 0.9, g: -(big ? 3 : 1.8), drag: 2.2, sway: big ? 1.2 : 0.7, wob: 1, rot: 0, life: rr(1.4, 2.6), top: B.top, wait: R() * 0.2 }); }
    for (let i = 0; i < B.many(n); i++) B.add({ sh: SH.glow, x: x + rnd(0.2 * k), y: y + rnd(0.2 * k), z: z + rnd(0.2 * k), vx: rnd(1) * k, vy: rnd(0.8) * k, vz: rnd(1) * k, s: rr(0.015, 0.03) * k, c, a: 0.7, g: -1.2, drag: 2.5, sway: 0.5, life: rr(0.8, 1.8), top: B.top });
  },

  confetti(B) { // fired upward in a cone, then fluttering down in every colour
    const { x, y, z, n, k, lit } = B;
    for (let i = 0; i < B.many(n * 2.5); i++) B.soft({ sh: SH.scrap, turn: TUMBLE, x: x + rnd(0.1), y, z: z + rnd(0.1), vx: rnd(2.8) * k, vy: rr(2.5, 5.5) * k, vz: rnd(2.8) * k, s: rr(0.07, 0.1) * Math.min(k, 1.3), c: lit(...pick(CONFETTI), 0.35), g: 3, drag: 2.6, sway: 1.8, flip: rr(8, 16), spin: rnd(8), life: rr(2.4, 3.6), floor: B.floor, hard: 1 });
    if (!B.solid) for (let i = 0; i < B.many(n * 0.4); i++) B.add({ sh: SH.star, x, y, z, vx: rnd(2.5) * k, vy: rr(2, 5) * k, vz: rnd(2.5) * k, s: 0.12, s2: 0.02, c: [3, 2.6, 1.6], g: 3, drag: 2.5, life: rr(0.6, 1.3), twinkle: 20 });
  },

  spit(B) { // a fine spray of flecks
    const { x, y, z, n, k, lit } = B, c = lit(0.75, 0.77, 0.8, 0.2);
    for (let i = 0; i < B.many(n * 2.5); i++) B.soft({ sh: SH.drop, turn: FLY, x, y, z, vx: rnd(1.8) * k, vy: rr(-0.2, 1.6) * k, vz: rnd(1.8) * k, s: rr(0.016, 0.034) * k, len: 0.025, c, a: 0.75, g: 7, drag: 1.5, life: rr(0.35, 0.7), fin: 0.02 });
    B.soft({ sh: SH.puff, x, y, z, s: 0.08 * k, s2: 0.3 * k, ease: 1, c, a: 0.15, life: 0.4 });
  },

  steam(B) { // a hissing jet that billows out white and climbs away
    const { x, y, z, n, s, k, lit } = B, c = lit(0.7, 0.72, 0.75, 0.1);
    for (let i = 0; i < n; i++) { const w = i % 3 === 0;
      B.soft({ sh: w ? SH.wisp : SH.puff, x: x + rnd(0.06 * s), y, z: z + rnd(0.06 * s), vx: rnd(0.4) * k, vy: rr(1.4, 2.6) * k, vz: rnd(0.4) * k, s: 0.12 * s, s2: rr(1.0, 1.5) * s, ease: 1, c, a: w ? 0.3 : 0.28, drag: 1.8, g: -0.5, curl: 0.8, life: rr(1.4, 2.3), spin: rnd(0.8), wait: i / n * 0.5, fin: 0.08, asp: w ? 1.7 : 1, rot: w ? rnd(0.3) : undefined }); }
  },
};
