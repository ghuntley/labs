// Interior sets.
import { THREE, plain, smooth, water } from './setkit.js';
import { shafts, frame } from './outdoor.js';
import { U, quality } from './materials.js';
import { pic, lay } from './rooms/art.js';
import * as A from './rooms/pictures.js';
import { M as K, F, cloth, velvet, hide, paint } from './rooms/kit.js';
import * as Fu from './rooms/furniture.js';

const PI = Math.PI, H = PI / 2;
const WOOD = K.oak, DARKWOOD = K.walnut;
const STEEL = K.steel;
const CONC = K.conc, FLOORC = F('screed', { color: 0xc8c4bc, alb: 0.13, macro: 0.15, grime: 0.1, age: 0.6 });
const PLATE = F('deckplate', { alb: 0.1, grime: 0.1, age: 0.7 });
const ROCK = ['cliff', { color: 0xc8b8a8, desat: 0.6, alb: 0.16 }], GOLD = K.gilt;
const bright = (c = 0xffffff, g = 1.6) => paint(c, +(0.24 * g).toFixed(3));
const CARPET = (c, g = 5) => F('carpet', { color: c, alb: +(0.025 * g).toFixed(3) });
const MARBLE = K.marble;
const STONE = ['stone', { desat: 0.6, alb: 0.17 }];
const FLAGS = ['church', { desat: 0.6, alb: 0.13 }];
const PARQ = F('parquet', { alb: 0.15 }), BOARDS = F('oldfloor', { alb: 0.13 });
const CLOTH = (c, a = 0.2) => cloth(c, a);

function desk(S, x, z, ry, items = ['papers', 'desklamp'], o = {}) {
  const modern = S.era === 90 && !o.old, d = modern ? 'desk' : 'desk40', top = 0.79;
  S.put(d, x, z, ry);
  items.forEach((n, i) => S.on(n, top, x, z, ry, (i - (items.length - 1) / 2) * 0.55, i % 2 ? -0.15 : 0.08, { ry: (i - 1) * 0.15, s: n === 'laptop' ? 0.65 : 1 }));
  if (o.chair !== false) S.put(modern ? 'chair' : 'chair40', x + Math.sin(ry) * 1.0, z + Math.cos(ry) * 1.0, ry + PI + 0.2);
  if (items.includes('desklamp')) S.lamp(x, 1.5, z, 0xffc080, 3, 5);
  if (items.includes('crt') || items.includes('laptop')) S.lamp(x + Math.sin(ry) * 0.6, 1.3, z + Math.cos(ry) * 0.6, 0x80b0ff, 2.5, 4);
}
const sconce = (S, x, y, z, ry, power = 5) => { S.b.put('sconce', x, y, z, ry); S.lamp(x + Math.sin(ry) * 0.6, y + 0.2, z + Math.cos(ry) * 0.6, 0xffb870, power, 7); };
const hearth = (S, x, z, ry = 0) => { S.put('fireplace', x, z, ry); S.emit('hearth', x + Math.sin(ry) * 0.1, 0.12, z + Math.cos(ry) * 0.1, 0.3); S.lamp(x + Math.sin(ry) * 0.8, 0.6, z + Math.cos(ry) * 0.8, 0xff8030, 9, 8, { flicker: 0.2 }); };
const door = (S, x, z, ry) => S.b.put('door', x, 0, z, ry);
const art = (S, x, y, z, ry, s = 1) => S.b.put('painting', x, y, z, ry, s);
const strip = (S, x, z, w, d, c = 0xf0f4ff, power = 10) => { S.far.box(plain(c, 0.5, 0, 1.5), w, 0.05, d, x, S.ceil - 0.06, z); if (S.ornate) S.b.box(plain(0x8a8c8c, 0.5, 0.5), w + 0.12, 0.03, d + 0.12, x, S.ceil - 0.03, z); if (power) S.lamp(x, S.ceil - 1.0, z, c, power * 0.85, 12); };
const night = { outside: 0x1c2c50, glow: 0.7 };

// A vaulted shell along z, seen from inside.
function vault(S, mat, w, h, len, o = {}) {
  const seg = o.seg || 20, rows = o.rows || Math.max(1, Math.ceil(len / 1.2)), y0 = o.y || 0, z0 = o.z || 0;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const a = (o.a0 ?? 0) + (i / seg) * ((o.a1 ?? PI) - (o.a0 ?? 0)), z = z0 - len / 2 + (j / rows) * len;
    let x = Math.cos(a) * w / 2, y = Math.sin(a) * h;
    if (o.drop) { const s = Math.max(0, Math.sin(a)); x = Math.sign(x) * Math.pow(Math.abs(Math.cos(a)), 0.6) * w / 2; y = Math.pow(s, 0.8) * (h + y0 + 0.5) - y0 - 0.5; }
    if (o.rough) { const n = 1 + (S.n.fbm(Math.cos(a) * 2.5 + z * 0.3, Math.sin(a) * 2.5 + z * 0.17, 3) - 0.5) * o.rough; x *= n; y = (y + y0) * n - y0; }
    pos.push(x + (o.x || 0), y + y0, z); uv.push(a * w / 2 / (o.sc || 3), z / (o.sc || 3));
    if (i < seg && j < rows) { const k = j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const rep = mat.room ? (o.sc || 3) / mat.room.scale : 1;
  S.b.add(g, mat, { uv: 'keep', rep: [rep, rep], k: o.k ?? 1, color: o.color, shade: o.shade });
}
// end wall for a vaulted space
function endWall(S, mat, w, y0, h, z, ry, o = {}) {
  const pts = [[-w / 2, -0.5], [w / 2, -0.5]];
  for (let i = 0; i <= 16; i++) { const a = i / 16 * PI; pts.push([Math.cos(a) * w / 2, y0 + Math.sin(a) * h]); }
  S.b.prism(mat, pts, 0.4, 0, 0, z, { ry, ...o });
}
function shell(S, mat, w, y0, h, len, o = {}) {
  const vs = S.vaultScheme || {}; if (vs.wall) mat = vs.wall; if (vs.floor) o = { ...o, floor: vs.floor };
  S.indoor = true; S.b.age = 0.4; S.camMax = o.cam || 4; S.ceil = y0 + h; S.W = w / 2; S.D = len / 2;
  S.shellOf = { floor: o.floor || FLOORC, wall: mat, w, d: len, h: y0 + h, y0, rough: !!o.rough };
  const shade = o.shade || (p => (0.6 + 0.4 * smooth(Math.min(p.y + 0.3, len / 2 - Math.abs(p.z) + 0.3) / 2)) * (o.rough ? 0.7 + 0.6 * S.n(p.z * 0.4 + p.x * 0.3, p.y * 0.5) : 1));
  S.b.box(o.floor || FLOORC, w + 2, 0.2, len, 0, -0.2, 0, { seg: 8, color: o.floorC, k: o.floorK, shell: true });
  if (y0 > 0 && !o.rough) for (const s of [-1, 1]) S.b.box(mat, 0.4, y0, len, s * (w / 2 + 0.2), 0, 0, { k: o.k, color: o.color, shade, seg: 8, shell: true });
  vault(S, mat, w, h, len, { ...o, y: y0, shade, drop: !!o.rough });
  if (y0 > 0 && !o.rough) S.b.shut = (p, s) => s.P?.o.shell && p[1] > y0 - 0.05; // the vault carries on above the walls
  const e = o.rough ? 1.5 : 1;
  endWall(S, mat, w * e, y0, h * e, -len / 2, 0, { k: (o.k ?? 1) * 0.8, color: o.color }); endWall(S, mat, w * e, y0, h * e, len / 2, PI, { k: (o.k ?? 1) * 0.8, color: o.color });
  const m = o.margin ?? 0.5;
  S.area(-w / 2 + m, w / 2 - m, -len / 2 + 0.5, len / 2 - 0.5); S.spawn = { x: 0, z: len / 2 - 2, yaw: PI };
}
function chandelier(S, x, y, z, power = 30, range = 18) {
  if (S.b.raw && Fu.chandelier(S.b, x, y, z, S.ceil > 8 ? 3.2 : 2.5, S.ceil)) return S.lamp(x, y - 0.5, z, 0xffc890, power, range);
  const g = plain(0xffd8a0, 0.5, 0, 3);
  S.b.cyl(GOLD, 0.03, S.ceil - y, x, y, z, { n: 6 });
  for (const [r, dy, n] of [[1.1, 0, 12], [0.6, 0.6, 8]]) {
    const t = new THREE.TorusGeometry(r, 0.04, 6, 24); t.rotateX(H); t.translate(x, y + dy, z); S.b.add(t, GOLD);
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; S.far.box(g, 0.08, 0.2, 0.08, x + Math.cos(a) * r, y + dy, z + Math.sin(a) * r); }
  }
  S.far.add(new THREE.SphereGeometry(0.3, 10, 8).translate(x, y + 0.1, z), g);
  S.lamp(x, y - 0.5, z, 0xffc890, power, range);
}
function column(S, mat, x, z, h, r = 0.4, o = {}) {
  S.b.cyl(mat, r, h, x, 0, z, { n: S.ornate ? 24 : 16, ...o }); S.b.box(mat, r * 2.8, 0.5, r * 2.8, x, 0, z, o); S.b.box(mat, r * 2.8, 0.4, r * 2.8, x, h - 0.4, z, o); S.post(x, z, r * 1.3);
  if (S.ornate) { // moulded base and capital
    const q = { n: 20, ...o };
    S.b.cyl(mat, r * 1.3, 0.12, x, 0.5, z, q); S.b.cyl(mat, r * 1.25, 0.15, x, 0.62, z, { ...q, r2: r * 1.05 });
    S.b.cyl(mat, r * 1.08, 0.08, x, h - 0.85, z, q); S.b.cyl(mat, r, 0.3, x, h - 0.7, z, { ...q, r2: r * 1.35 });
  }
}
function table(S, x, z, ry, items, n = 3, chair = 'chair40') {
  S.put('longtable', x, z, ry);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const dz = (i - (n - 1) / 2) * (4.4 / n), dx = side * 1.15;
    if (chair) S.put(chair, x + dx * c + dz * s, z - dx * s + dz * c, ry - side * H);
    if (items.length) S.on(items[(i + (side > 0 ? 1 : 0)) % items.length], 0.795, x, z, ry, side * 0.35, dz, { ry: -side * H, s: items[0] === 'laptop' ? 0.6 : 1 });
  }
}
function stained(S, x, y, z, ry, w, h, i = 0) {
  const n = w > 2 ? 3 : 2, names = ['glass2', 'glass', 'glass3'];
  S.b.at(x, y, z, ry, b => {
    b.quad(plain(0x0c0c0c, 1), w, h, 0, 0, -0.01);
    for (let j = 0; j < n; j++) pic(b, names[(i + (j === 1 && n === 3 ? 1 : 0)) % 3], w / n - 0.06, h, -w / 2 + (j + 0.5) * w / n, 0, 0.01, { mode: 'glow', k: 0.9, flip: j % 2 === 1 });
  });
}
// a runner of carpet down the room
function runner(S, w, len, x, z, name = 'runner') {
  const n = Math.max(1, Math.round(len / (w * (name === 'aisle' ? 2 : 3))));
  for (let i = 0; i < n; i++) lay(S.b, name, w, len / n, x, 0.012, z - len / 2 + (i + 0.5) * len / n, { k: 0.75, color: name === 'aisle' ? 0xb8d8d8 : 0xffffff, turn: i % 2 ? 2 : 0 });
}
// a hanging curtain
const drape = (S, mat, w, h, d, x, y, z) => { if (!S.ornate) return S.b.box(mat, w, h, d, x, y, z); const turn = d > w; S.b.drape(mat, turn ? d : w, h, Math.max(0.08, Math.min(w, d)), x, y, z, { ry: turn ? H : 0 }); };
const crates = (S, x, z, n = 4, name = 'crate') => { for (let i = 0; i < n; i++) S.put(name, x + (i % 2) * 1.1, z + (i >> 1) % 2 * 0.7, S.r() * 0.3, { s: 1.3 }); for (let i = 0; i < n / 2; i++) S.put(name, x + 0.4 + i * 0.6, z + 0.2, 0.3 * i, { s: 1.3, y: name === 'crate' ? 0.52 : 0.4 }); };

// Sky seen through cabin windows, with cloud drifting past.
const skies = new Map();
function cabinSky(air, fire) {
  const k = quality().lite ? 0.8 : air ? 1.1 : 0.5, key = `${k}${fire}`;
  if (skies.has(key)) return skies.get(key);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vW;
    void main(){ vec2 q = vU * 2.0 - 1.0; float r = length(q);
      vec3 d = normalize(vW - cameraPosition); float hz = d.y * 1.5 + q.y * 0.6;
      vec2 p = vec2(vW.z * 0.08 + d.z * 0.6 - uTime * 0.12, hz * 0.5 + sign(vW.x) * 0.3);
      float n = texture2D(uNoise, p).r * 0.65 + texture2D(uNoise, p * 3.1 + vec2(-uTime * 0.1, 0.0)).g * 0.35;
      vec3 sky = mix(vec3(0.55, 0.7, 0.9), vec3(0.1, 0.26, 0.7), smoothstep(-0.1, 0.7, hz));
      float cl = smoothstep(0.5, 0.72, n + (1.0 - smoothstep(-0.6, -0.1, hz)) * 0.3);
      vec3 c = mix(sky, mix(vec3(0.55, 0.6, 0.7), vec3(1.0), smoothstep(0.55, 0.85, n)), cl);
      ${fire ? 'c *= vec3(1.0, 0.55, 0.35) * (0.8 + 0.3 * sin(uTime * 9.0 + vW.z));' : ''}
      c *= mix(1.0, 0.45, smoothstep(0.6, 1.0, r));
      gl_FragColor = vec4(c * ${k.toFixed(2)}, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  skies.set(key, m);
  return m;
}

export const IN = {
  study(S) {
    const k = S.v.kind, lib = k === 'lib', meet = k === 'meet';
    S.look = 'room'; S.amb = 'room';
    S.room(13, 11, 4.2, { floor: PARQ, wall: lib ? WOOD : bright(0xc8c8b0, 1.3), ceil: bright(), wains: DARKWOOD, trim: DARKWOOD, win: ['w'], every: 5, beams: 3.2 });
    S.b.put('rug', 0, 0.005, 0.5, H, 1.3);
    for (const x of [-5, -3.2, 3.2, 5]) S.put('shelfbooks', x, -5.25);
    hearth(S, 0, -5.15); art(S, 0, 2.75, -5.42, 0, 1.3);
    if (meet) table(S, 0, -0.5, H, ['papers', 'note', 'papers'], 3);
    else desk(S, -2.6, -2, 0.25, S.v.items || ['papers', 'desklamp', 'phone'], { old: true });
    S.put('mapboard', 6.2, -2.2, -H); S.put('globe', 5.6, 0.6);
    if (!meet) { S.put('armchair40', 3.6, 2.6, -2.3); S.put('armchair40', 1.6, 3.6, -2.9); S.put('rtable', 3.8, 4.2, 0, { s: 0.7 }); }
    S.put('clock', -6.1, 0, H); S.put('filecab', -5.9, 4.8, H); S.put('safe', 5.9, 4.9, -H);
    door(S, 6.45, 2.6, -H); art(S, -6.49, 2.95, 0, H, 0.7);
    S.hang(-2.5, 0.5, 0xffc890, 12, 12); S.hang(2.5, 0.5, 0xffc890, 12, 12);
    S.weather = 'motes';
  },
  hut(S) {
    const k = S.v.kind, hypo = k === 'hypo' || k === 'bureau', pages = k === 'pages';
    S.look = 'room'; S.lookX = { light: 0.65 }; S.amb = 'office';
    S.room(10, 20, 3.4, { floor: hypo ? FLOORC : BOARDS, wall: hypo ? CONC : ['planks', { desat: 0.6, alb: 0.2, color: 0xd8d0b8 }], ceil: ['planks', { desat: 0.6, alb: 0.14 }], wains: null, trim: DARKWOOD, win: hypo ? [] : ['w', 'e'], every: 5, winH: 1.2, sill: 1.3, beams: 2.5, vista: 'trees' });
    const sets = hypo ? [['typewriter', 'cards', 'papers'], ['papers', 'desklamp', 'cards']] : [['enigma', 'papers', 'desklamp'], ['typewriter', 'papers'], ['papers', 'morsekey', 'desklamp']];
    if (pages) {
      for (let i = 0; i < 4; i++) {
        const z = -7 + i * 3.5; S.b.box(plain(0x222222), 9, 0.02, 0.02, 0, 2.5, z);
        for (let x = -4; x <= 4; x += 0.45) { const c = S.r.pick([0.8, 0.65, 0.95]); A.pinned(S.b, S.rr() < 0.8 ? 'codebook' : 'cipher', x, 2.32, z, S.r() * 0.6 - 0.3, 0.28, { k: c, off: 0 }); }
      }
      S.put('trunk', -3.5, -6, 0.3); S.put('trunk', -3.6, -4.8, -0.2); table(S, 3.2, 0, 0, ['papers', 'note'], 3, null); S.put('tripod', -3, 3, 2);
    } else {
      for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -5.5 + (i >> 1) * 5; desk(S, s * 4.3, z, -s * H, sets[i % sets.length]); }
      if (hypo) { S.put('tabulator', -2.2, -9.4); S.put('tabulator', 0, -9.4); S.put('tabulator', 2.2, -9.4); }
      else { S.put('bombe', -1.4, -9.5); S.put('bombe', 1.4, -9.5); }
      S.put('mapboard', -4.8, -8, H); S.put('filecab', 4.6, -8, -H); S.put('filecab', 4.6, -8.6, -H); S.put('filecab', 4.6, 8.5, -H);
      S.extras = hypo ? ['sailor', 'wren'] : ['wren', 'civ40', 'wren'];
    }
    for (const z of [-6, 0, 6]) S.hang(0, z, 0xffd8a0, 12, 11);
    door(S, 0, 9.95, PI);
  },
  lab(S) {
    const k = S.v.kind; S.look = 'dim'; S.lookX = { light: 0.45, hemi: 0.2 }; S.amb = 'machine';
    S.room(14, 14, 4, { floor: FLOORC, wall: CONC, ceil: CONC, wains: null, win: [], trim: null });
    if (k === 'x') {
      for (let i = 0; i < 6; i++) S.put('turntable', -5 + i * 2, -6.4, 0, { s: 1.6 });
      S.b.put('gauges', -6.9, 0.3, -2, H); S.b.put('gauges', -6.9, 0.3, 0.5, H); S.put('switchbox', 6.4, -1, -H); S.cols.pop(); S.solid(6.4, -1, 0.6, 1);
      desk(S, 6.3, 3, -H, ['papers', 'morsekey', 'desklamp']);
      S.lamp(0, 2, -5, 0xffa060, 14, 10);
    } else if (k === 'base') { // rows of human computers
      for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { const x = s * 4, z = -4.5 + r * 4; S.put('longtable', x, z, H, { s: 0.8 }); for (let i = -1; i <= 1; i++) { S.on('abacus', 0.64, x, z, H, 0, i * 1.2, { ry: H, s: 1.6 }); S.on('papers', 0.64, x, z, H, 0.1, i * 1.2 + 0.5); S.put('chair40', x + i * 1.2, z + 1, PI); } }
      S.put('mapboard', 0, -6.8); S.extras = ['local', 'filipina', 'local'];
    } else {
      S.put('computer', -1.4, -6.1); S.put('computer', 1.4, -6.1); S.put('tabulator', -5, -6.4); S.put('tabulator', 5, -6.4); S.put('computer', -6.1, -1, H);
      S.lamp(0, 1.6, -4.6, 0xff9040, 16, 10); S.lamp(-4.8, 1.6, -1, 0xff9040, 10, 8);
      desk(S, 6.3, -1, -H, ['cards', 'abacus', 'desklamp']);
      S.put('longtable', 0.5, 0.5, H, { s: 0.9 }); S.on('cards', 0.72, 0.5, 0.5, H, 0, -1.2); S.on('papers', 0.72, 0.5, 0.5, H, 0, 0); S.on('abacus', 0.72, 0.5, 0.5, H, 0, 1.2);
    }
    for (let i = 0; i < 3; i++) S.b.cyl(STEEL, 0.1, 14, -7, 3.6, 3 + i * 0.4, { rz: -H });
    S.hang(-3, 2.5, 0xffe0b0, 12, 12); S.hang(3, -2.5, 0xffe0b0, 12, 12); S.hang(3, 4, 0xffe0b0, 8, 10);
  },
  hotel(S) {
    const k = S.v.kind, dark = k === 'night' || k === 'phreak';
    S.look = dark ? 'dim' : 'room'; S.amb = 'room'; if (dark) S.lookX = { light: 0.4, hemi: 0.15 };
    if (k === 'lobby') {
      S.look = 'hall'; S.room(20, 18, 7, { floor: MARBLE, wall: bright(0xf0e0c8), ceil: bright(), wains: DARKWOOD, trim: GOLD, win: ['w', 'e'], winH: 3.5, winW: 2.4, every: 6, sill: 1.2 });
      S.put('barcounter', 0, -7); S.put('barcounter', 4.2, -7); S.put('barcounter', -4.2, -7); art(S, 0, 4, -8.95, 0, 2.5);
      for (const x of [-5, 5]) for (const z of [-3, 4]) column(S, MARBLE, x, z, 7, 0.45);
      runner(S, 3, 14, 0, 1.5);
      for (const s of [-1, 1]) { S.put('sofa40', s * 8.5, 0.5, -s * H); S.put('rtable', s * 7, 0.5); S.put('armchair40', s * 7.5, 6, -s * 2.4); S.put('case', s * 2.2 + 0.2, -5.5, 0.3); }
      chandelier(S, 0, 5, -2); chandelier(S, 0, 5, 4);
      S.extras = ['suit', 'woman90', 'hacker']; return;
    }
    S.room(12, 10, 3.4, { floor: CARPET(0xc0a090, 5), wall: bright(0xe0d0b8, 1.5), ceil: bright(), wains: null, trim: DARKWOOD, win: ['n'], every: 6, winW: 2.6, winH: 2, sill: 0.8, ...(dark ? night : {}) });
    S.put('bed40', -4.8, -0.5, H, { s: 1.15 }); S.b.put('rug', -1.5, 0.005, -0.5);
    for (const z of [-2.1, 1.1]) { if (Fu.scans()) { S.b.raw('r_nightstand', -5.7, 0, z, H, 1); S.solid(-5.7, z, 0.5, 0.6, 0, true); } else S.box(DARKWOOD, 0.5, 0.6, 0.6, -5.7, 0, z); sconce(S, -5.98, 1.6, z, H, 4); }
    desk(S, 5.4, -1.5, -H, k === 'phreak' ? ['crt', 'tv', 'papers'] : ['laptop', 'papers', 'phone']);
    if (k === 'maps') { S.put('mapboard', -4.6, -4.8); S.put('mapboard', 4.6, -4.8); S.put('mapboard', 5.8, 2.5, -H); for (let i = 0; i < 6; i++) S.on('papers', 0.72, -4.8, -0.5, H, (i % 3 - 1) * 0.5, (i >> 1) * 0.6 - 0.3, { ry: i }); }
    else { S.put('sofa', 3.5, 4.4, PI); S.put('rtable', 3.5, 3, 0, { s: 0.8 }); art(S, -5.95, 2.2, -0.5, H, 1.2); }
    if (k === 'phreak') { S.put('servers', 5.3, -4.2, -H); S.put('rack', 5.5, 1.5, -H); S.lamp(4.5, 1.5, -1.5, 0x60ff90, 5, 6); }
    S.put('case', -5.5, 3.5, H); S.put('armchair', -3.5, 4, 2.6);
    if (!S.fit?.curtain) for (const x of [-4.6, -1.4, 1.4, 4.6]) drape(S, CLOTH(0x8a4a40), 0.6, 3.1, 0.12, x, 0.1, -4.85);
    door(S, -1.5, 4.95, PI); S.hang(0.5, 0, 0xffd0a0, dark ? 6 : 12, 12);
  },
  house(S) {
    const k = S.v.kind, old = S.era === 40, hack = k === 'hack', care = k === 'care', rich = k === 'rich';
    S.look = hack ? 'dim' : 'room'; S.amb = 'room'; if (hack) S.lookX = { light: 0.5, hemi: 0.2 };
    const w = rich ? 18 : 13, d = rich ? 14 : 11, h = rich ? 6 : 3.4, W = w / 2, D = d / 2;
    S.room(w, d, h, { floor: care ? CARPET(0xa0b0c0, 6) : rich ? MARBLE : BOARDS, wall: bright(old ? 0xd8d8b8 : care ? 0xc8d8d0 : 0xd8d0c4, 1.6), ceil: bright(), wains: old ? WOOD : null, trim: WOOD, win: ['n', 'w'], every: 5, winW: rich ? 3.5 : 2, winH: rich ? 4.2 : 1.8, sill: rich ? 0.6 : 0.9, ...(hack ? night : {}), vista: 'trees' });
    S.b.put('rug', 0, 0.005, 0, H, rich ? 1.8 : 1.2);
    S.put(old ? 'sofa40' : 'sofa', 0, -D + 0.7); S.put('rtable', 0, -D + 2.4, 0, { s: 0.8 });
    S.put(old ? 'armchair40' : 'armchair', -2.4, -D + 2.4, 1.2); S.put(old ? 'armchair40' : 'armchair', 2.4, -D + 2.4, -1.2);
    hearth(S, W - 0.35, 0, -H); art(S, W - 0.05, 2.4, 0, -H);
    S.put('shelfbooks', W - 0.3, -3, -H); S.put('shelfbooks', W - 0.3, 3, -H);
    if (hack) {
      desk(S, -W + 0.6, 2.5, H, ['crt', 'laptop', 'crt']); S.put('servers', -W + 0.7, -4.5, H); S.put('servers', -W + 0.7, -3.7, H); S.put('rack', -W + 0.5, 4.6, H);
      table(S, 2.5, 2.5, H, ['laptop', 'papers'], 2, 'chair'); S.lamp(2.5, 1.6, 2.5, 0x70a0ff, 6, 7);
    } else if (old) { S.put('clock', -W + 0.4, 0, H); S.put('table', -W + 0.5, 3.8, H); S.on('roses', 'table', -W + 0.5, 3.8, H); S.put('cabinet', -4.5, D - 0.4, PI); }
    else if (care) { S.put('bed40', -W + 1.2, 3, H, { tint: 0xc0c8d0 }); S.box(WOOD, 0.5, 0.6, 0.6, -W + 0.4, 0, 1.4); S.on('roses', 0.6, -W + 0.4, 1.4); }
    else { S.put('cabinet', -W + 0.4, 0, H); S.on('roses', 'cabinet', -W + 0.4, 0, H); desk(S, -W + 0.6, 3.6, H, ['laptop', 'papers']); }
    if (rich) {
      S.put('computer', -6, D - 1, PI); S.put('bombe', -2.5, D - 0.6, PI); S.put('tabulator', 4, D - 0.7, PI); S.box(MARBLE, 1, 1, 1, 6.5, 0, 3); S.b.put('enigma', 6.5, 1, 3, -2, 1.6);
      for (const x of [-5, 5]) column(S, MARBLE, x, 1, h, 0.35); chandelier(S, 0, 4.3, 0, 40, 20);
    } else { door(S, -2, D - 0.05, PI); S.hang(0, 0.5, 0xffd0a0, 12, 12); S.hang(3, 2.5, 0xffd0a0, 6, 9); }
  },
  cabinwood(S) {
    S.look = 'dim'; S.lookX = { light: 0.45, hemi: 0.2 }; S.amb = 'room';
    const log = ['planks', { desat: 0.4, alb: 0.14 }];
    S.room(11, 9, 3.2, { floor: BOARDS, wall: log, ceil: log, wains: null, trim: DARKWOOD, win: ['w'], winW: 1.2, winH: 1.1, sill: 1.2, beams: 1.8, outside: 0x8098b0, glow: 1.2, vista: 'trees' });
    hearth(S, 0, -4.15); S.b.box(STONE, 2.4, 1.8, 0.5, 0, 1.4, -4.25);
    S.put('cot', -4.8, 2.8, 0); S.put('cot', 4.8, -3, 0); S.put('trunk', 4.8, -1.2, H);
    S.put('table', 2.5, 1.5, 0.2, { s: 1.2 }); S.on('lantern', 0.99, 2.5, 1.5, 0.2, 0.3); S.on('deck', 0.99, 2.5, 1.5, 0.2, -0.2); S.on('papers', 0.99, 2.5, 1.5, 0.2, -0.4, 0.1);
    S.lamp(2.8, 1.6, 1.5, 0xffa050, 8, 9, { flicker: 0.1 }); S.put('chair40', 2.5, 2.6, PI); S.put('chair40', 3.8, 1.3, -H);
    S.put('wbarrel', -4.8, -3.8); S.put('shelf', -3, -4.1); S.put('radiopost', 5.1, 3.5, -H);
    S.b.put('rug', -1, 0.005, -1.5, H, 0.9); door(S, -2, 4.45, PI); S.hang(-1.5, 1, 0xffb870, 8, 10);
  },
  office(S) {
    const k = S.v.kind; S.look = 'office'; S.amb = 'office';
    if (k === 'flat') {
      S.look = 'dim'; S.lookX = { light: 0.5, hemi: 0.2 };
      S.room(11, 10, 3.2, { floor: 'tiles', wall: bright(0xd8d8d0), ceil: bright(), wains: null, trim: plain(0x888888), win: ['n'], winW: 3, every: 5.5, ...night });
      desk(S, -4.9, -1, H, ['crt', 'laptop', 'papers']); S.put('bed40', 4.2, -2, -H, { tint: 0x8090a0 }); S.put('case', 4.8, 1, H);
      S.put('table', 1, 1.5, 0, { s: 1.1 }); S.on('bowl', 0.91, 1, 1.5, 0, 0, 0, { s: 1.3 }); S.b.box(plain(0xd8b020, 0.6), 0.2, 0.3, 0.08, 1.4, 0.91, 1.4); S.put('monobloc', 1, 2.5, PI);
      S.box(plain(0xd0d0c8, 0.4), 0.8, 1.8, 0.8, -5, 0, 4); S.box(K.oak, 0.7, 0.9, 2.5, -5.1, 0, 2.2); S.b.box(K.darkmarble, 0.74, 0.05, 2.54, -5.1, 0.9, 2.2);
      S.hang(0, 0, 0xffe0c0, 10, 11); return;
    }
    S.room(16, 13, 3.4, { floor: CARPET(0x8090a8, 6), wall: bright(0xe0e0d8, 1.8), ceil: bright(0xffffff, 1.8), wains: null, trim: plain(0x606060), win: ['n', 'w'], winW: 3, winH: 2.2, sill: 0.7, every: 4, frame: 0x505860, glow: 1.8 });
    for (let i = 0; i < 4; i++) desk(S, i % 2 ? 4.5 : -4.5, -2.5 + (i >> 1) * 4.5, i % 2 ? -H : H, ['crt', 'papers', 'phone']);
    for (let i = 0; i < 4; i++) S.put(k === 'gov' ? 'filecab' : 'servers', 7.4, -5 + i * 0.9, -H);
    S.put('mapboard', 7.8, 1.5, -H); S.put('rack', 7.5, 5, -H); S.put('cabinet', -6, 6.1, PI);
    for (const x of [-4, 0, 4]) for (const z of [-3, 3]) strip(S, x, z, 0.4, 1.6, 0xf0f4ff, x ? 8 : 0);
    S.extras = k === 'gov' ? ['suit', 'woman90'] : ['hacker', 'hacker'];
  },
  hospital(S) {
    const clinic = S.v.kind === 'clinic'; S.look = 'office'; S.lookX = { gain: [0.97, 1.02, 1.0] }; S.amb = 'room';
    S.room(clinic ? 10 : 11, clinic ? 9 : 18, 3.6, { floor: 'tiles', wall: bright(0xc8e0d0, 1.7), ceil: bright(), wains: ['tiles', { color: 0xa0c0b0, desat: 0.8, alb: 0.3 }], trim: plain(0xd0d0c8), win: ['w', 'e'], every: 4.5, winH: 2 });
    if (clinic) {
      S.put('cot', -2.5, -1.5, 0.3, { s: 1.2, tint: 0x90b0c0 }); desk(S, 4.3, -1, -H, ['papers', 'desklamp', 'phone']);
      S.put('cabinet', -4.6, 2.5, H); S.put('filecab', 4.5, 2.5, -H); S.put('filecab', 4.5, 3.1, -H); strip(S, -2, -1.5, 1, 1, 0xffffff, 14); strip(S, 2, 1, 1, 1, 0xffffff, 8);
      S.b.put('sconce', 0, 2, -4.48); return;
    }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const z = -7 + i * 3.4; S.put('cot', s * 4.2, z, H, { s: 1.15, tint: 0xd8e0e0 }); S.b.box(CLOTH(0xffffff, 0.5), 0.6, 0.15, 0.9, s * 5, 0.55, z);
      if (i < 4) drape(S, CLOTH(0xa8c8c0), 2.4, 2.2, 0.04, s * 4.2, 0.4, z + 1.7);
      S.box(plain(0xd8d8d0, 0.5), 0.5, 0.8, 0.5, s * 5.1, 0, z + 1.1);
    }
    for (const z of [-5, 0, 5]) S.hang(0, z, 0xf0f8ff, 10, 11);
    door(S, 0, -8.95, 0); S.extras = ['nurse', 'nurse'];
  },
  hall(S) {
    const k = S.v.kind, palace = k === 'palace', air = k === 'air', dusk = S.v.dusk;
    S.look = air ? 'office' : 'hall'; S.amb = air ? 'crowd' : 'room';
    if (air) {
      S.room(26, 30, 8, { floor: ['marble', { color: 0xd0d4d8, desat: 1, alb: 0.35, rough: 0.3 }], wall: bright(0xd8dce0, 1.8), ceil: bright(0xffffff, 1.6), wains: null, trim: null, win: ['n'], winW: 5.5, winH: 6, sill: 0.5, every: 6.5, frame: 0x707880, outside: dusk ? 0xff9060 : 0xa8c8f0, glow: 2, vista: 'air' });
      for (let z = -12; z <= 12; z += 6) { S.b.box(STEEL, 26, 0.5, 0.4, 0, 7.4, z); for (const x of [-8, 8]) column(S, STEEL, x, z, 7.5, 0.35); }
      for (let r = 0; r < 3; r++) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) S.put('seat', s * (3.5 + i * 1.6) + s * 1, -6 + r * 6, PI, { tint: 0x909090 });
      for (let i = 0; i < 4; i++) { const z = -9 + i * 6; S.box(K.oak, 1, 1.05, 3.5, -12, 0, z); S.b.box(K.darkmarble, 1.1, 0.06, 3.6, -12, 1.05, z); A.screenbox(S.b, ['ad1', 'ad2', 'ad3', 'ad1'][i], 3.2, 2.3, -12.9, 3.6, z, H); A.screenbox(S.b, 'flights', 4, 2, 12.9, 3.8, z, -H); }
      S.put('case', 3, -4, 0.4); S.put('case', -4, 8, 1.2); S.put('case', 6, 2, 2);
      if (S.v.customs) for (let i = -2; i <= 2; i++) { S.box(K.walnut, 1.4, 1.2, 1.6, i * 4, 0, -11); S.b.box(plain(0x8090a0, 0.1, 0.6), 1.4, 1, 0.05, i * 4, 1.2, -10.3); }
      for (const z of [-9, 0, 9]) { strip(S, 0, z, 14, 0.4, 0xf4f8ff, 40); }
      S.lamps.forEach(l => l.range = 22); S.extras = ['suit', 'woman90', 'hacker', 'local90']; S.camMax = 6; return;
    }
    const w = 22, d = 28, h = 9;
    S.room(w, d, h, { floor: palace ? MARBLE : PARQ, wall: palace ? MARBLE : bright(0xf0e0c0, 1.6), ceil: bright(0xf0e8d8, 1.5), wains: palace ? null : DARKWOOD, trim: GOLD, win: ['w', 'e'], winW: 2.6, winH: 5, sill: 1.5, every: 7, frame: 0x8a6a30, ...(palace ? {} : night) });
    for (let z = -10.5; z <= 10.5; z += 7) for (const s of [-1, 1]) column(S, MARBLE, s * 8.5, z, h, 0.5);
    for (const z of [-8, 0, 8]) chandelier(S, 0, 6.2, z, 60, 24);
    S.camMax = 6;
    if (palace) {
      A.rug(S, 'swan', 0, -1, 0, 9, 13, { k: 0.75 });
      table(S, 0, -3.5, 0, ['papers', 'laptop', 'papers'], 3, 'armchair40'); table(S, 0, 1.5, 0, ['papers', 'note', 'papers'], 3, 'armchair40');
      S.box(MARBLE, 6, 0.5, 3, 0, 0, -12); S.b.put('armchair40', 0, 0.5, -12, 0, 1.8, { tint: 0xffc040 });
      for (const x of [-6, -3, 3, 6]) A.hanging(S.b, Math.abs(x) > 4 ? 'banner' : 'banner2', x, 5.4, -13.98, 0, 1.8, { rod: GOLD, r: 0.05, wave: 0.03 });
      S.extras = ['suit', 'suit', 'suit'];
    } else {
      S.box(DARKWOOD, 12, 0.8, 4, 0, 0, -12); drape(S, velvet(0x805048, 0.09), 14, 7, 0.2, 0, 0.8, -13.8);
      S.lamp(0, 4, -9, 0xff9060, 40, 14); S.lamp(-4, 4, -10, 0x8080ff, 30, 12);
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = -7 + (i >> 1) * 5.5; S.put('roundtable', s * 6.2, z); S.put('chair40', s * 6.2, z + 1.3, PI); S.put('chair40', s * 7.5, z, -s * H); }
      S.put('barcounter', -5, 12.5, PI); S.put('bottles', -5, 13.8, PI);
      S.extras = S.era === 40 ? ['soldier', 'woman40', 'marine', 'woman40'] : ['suit', 'woman90', 'suit', 'woman90'];
    }
  },
  tokyo(S) {
    S.look = 'dim'; S.lookX = { light: 0.5, hemi: 0.25 }; S.amb = 'room';
    S.room(16, 12, 4, { floor: ['tatami', { desat: 0.4, alb: 0.14 }], wall: DARKWOOD, ceil: DARKWOOD, wains: null, trim: null, win: ['n', 'w'], winW: 3.8, winH: 3.2, sill: 0.4, every: 4, frame: 0x111111, outside: 0x182040, glow: 0.9 });
    S.put('longtable', 0, -1, H); for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) { S.on('bowl', 0.795, 0, -1, H, s * 0.4, i * 1.4); S.put('chair40', i * 1.4, -1 + s * 1.15, s > 0 ? PI : 0); }
    for (const x of [-5, 0, 5]) { S.far.box(plain(0xffc080, 0.5, 0, 1.2), 0.4, 0.7, 0.4, x, 2.7, x ? 2 : -1); S.lamp(x, 2.4, x ? 2 : -1, 0xffb070, 12, 11); }
    for (let i = 0; i < 4; i++) { S.far.box(plain(0xffd8a0, 0.5, 0, 0.3), 0.04, 2.6, 2, 7.96, 0.4, -4 + i * 2.6); for (let j = 0; j <= 5; j++) S.b.box(DARKWOOD, 0.04, 2.6, 0.04, 7.92, 0.4, -5 + i * 2.6 + j * 0.4); for (let j = 0; j <= 7; j++) S.b.box(DARKWOOD, 0.04, 0.04, 2, 7.92, 0.4 + j * 2.56 / 7, -4 + i * 2.6); }
    S.put('cabinet', 3, 5.6, PI); S.on('buddha', 'cabinet', 3, 5.6, PI, 0, 0, { s: 0.4 });
  },
  church(S) {
    const k = S.v.kind, grand = k === 'grand', castle = !!S.v.castle;
    S.look = 'hall'; S.lookX = { light: 0.6, fog: 0.015, fogCol: [0.25, 0.2, 0.15], exposure: 1.3 }; S.amb = 'church'; S.weather = 'motes';
    const w = grand ? 16 : 12, d = grand ? 32 : 22, h = grand ? 13 : 8, wall = grand || castle ? STONE : bright(0xe0d8c8, 1.4);
    S.room(w, d, h, { floor: grand || castle ? FLAGS : BOARDS, wall, ceil: grand || castle ? STONE : WOOD, wains: null, trim: grand || castle ? null : DARKWOOD, win: ['w'], winW: 1.8, winH: h * 0.45, sill: h * 0.3, every: 5.5, beams: grand || castle ? 0 : 3, glow: 3, outside: 0xffe8c0 });
    S.camMax = 6;
    S.windows.forEach((wn, i) => { stained(S, -w / 2 - 0.25, h * 0.3, wn.z, H, 1.8, h * 0.45, i); stained(S, w / 2 - 0.03, h * 0.3, wn.z, -H, 1.8, h * 0.45, i + 1); });
    shafts(S, S.windows.length, 0xffd8a0, { h: h * 0.9, r0: 0.8, r1: 1.8, tilt: 0.85, k: 0.08, at: S.windows.map(wn => [-w / 2 + h * 0.33, h * 0.33, wn.z]) });
    for (let z = -d / 2 + 2.75; z < d / 2; z += 5.5) for (const s of [-1, 1]) if (grand || castle) column(S, STONE, s * (w / 2 - 0.4), z, h, 0.45);
    if (grand) for (let z = -d / 2 + 4; z < d / 2; z += 6) vault(S, STONE, w, 3, 0.8, { y: h - 3.2, z, k: 0.8 });
    S.box(grand || castle ? STONE : WOOD, w - 2, 0.3, 5, 0, 0, -d / 2 + 2.5, { solid: false }); S.area(-w / 2 + 0.8, w / 2 - 0.8, -d / 2 + 5.2, d / 2 - 0.5);
    if (k === 'organ') S.b.put('organ', 0, 0.3, -d / 2 + 1.6, 0, 1.15);
    else {
      S.b.put('altar', 0, 0.3, -d / 2 + 3);
      if (grand) { S.b.box(GOLD, 9, 10, 0.5, 0, 0.3, -d / 2 + 0.3); for (let i = -1; i <= 1; i++) for (let j = 0; j < 3; j++) { S.b.box(plain(0x2a1810, 0.8), 1.8, 2.4, 0.1, i * 2.8, 1.4 + j * 3, -d / 2 + 0.55); S.b.at(i * 2.8, 1.5 + j * 3, -d / 2 + 0.61, 0, b => pic(b, ['madonna', 'throne', 'virgin', 'nativity', 'adoration'][(i + 1 + j * 2) % 5], 1.6, 2.2, 0, 0, 0, { k: 1.3 })); } S.b.put('organ', w / 2 - 1.5, 0, d / 2 - 6, -H); S.solid(w / 2 - 1.5, d / 2 - 6, 2.8, 4.4); }
      else { stained(S, 0, 3, -d / 2 + 0.03, 0, 2.4, 4); S.b.put('organ', -w / 2 + 2.6, 0.3, -d / 2 + 1.2, 0.3, 0.7); }
    }
    if (k === 'safe') { S.put('safe', 2.5, -d / 2 + 6.5, -0.4, { s: 1.3 }); S.put('switchbox', -3, -d / 2 + 6.5, 0.4); S.cols.pop(); S.solid(-3, -d / 2 + 6.5, 1, 0.8); }
    if (k === 'huff') { S.put('radiopost', 3, -d / 2 + 6, -0.4); desk(S, -3, -d / 2 + 6.2, 0.3, ['papers', 'morsekey', 'desklamp']); }
    runner(S, 2, d - 6, 0, 2.5, 'aisle');
    for (let z = -d / 2 + 10; z < d / 2 - 4; z += 1.8) for (const s of [-1, 1]) { if (grand && s > 0 && z > d / 2 - 9) continue; S.put('pew', s * (grand ? 3.4 : 3), z, PI); if (grand) S.put('pew', s * 6.4, z, PI, { s: 0.9 }); }
    S.lamp(0, 3, -d / 2 + 5, 0xffb060, 25, 14, { flicker: 0.08 });
    for (let z = -d / 2 + 12; z < d / 2; z += 8) chandelier(S, 0, h * 0.55, z, 20, 16);
    if (S.v.smoke) { S.emit('smoke', 3, 0, -4, 1.5); S.emit('embers', -4, 0, 4, 2); S.lamp(-4, 2, 4, 0xff6020, 30, 14, { flicker: 0.3 }); }
  },
  castle(S) {
    S.look = 'dim'; S.lookX = { light: 0.5, hemi: 0.25 }; S.amb = 'church';
    S.room(14, 16, 6, { floor: FLAGS, wall: STONE, ceil: DARKWOOD, wains: null, trim: DARKWOOD, win: ['w'], winW: 1, winH: 2.6, sill: 2, every: 8, beams: 2.5, outside: 0x8090a0, glow: 1.2 });
    S.b.put('fireplace', 0, 0, -7.4, 0, 2); S.solid(0, -7.4, 4.4, 1.4); S.emit('hearth', 0, 0.2, -7.3, 0.45); S.lamp(0, 1, -6, 0xff8030, 30, 14, { flicker: 0.2 }); S.b.box(STONE, 4, 3.2, 0.8, 0, 2.8, -7.6);
    table(S, 0, 0, 0, ['bowl', 'papers', 'bowl'], 3); S.on('lantern', 0.795, 0, 0); S.lamp(0, 1.6, 0, 0xffa050, 8, 8);
    for (const z of [-4, 0, 4]) { A.hanging(S.b, z ? 'hunt' : 'verdure', 6.98, 3.4, z, -H, z ? 2.4 : 3.4); sconce(S, 6.97, 2.2, z + 2, -H, 10); sconce(S, -6.97, 2.2, z + 2, H, 10); }
    S.put('trunk', -6.3, 5, H); S.put('radiopost', 6.4, -6.5, -H); S.put('armchair40', -3.5, -5.5, 0.8); S.put('armchair40', 3.5, -5.5, -0.8); S.put('mapboard', 5.5, -7.8);
    S.b.put('rug', 0, 0.005, 0, 0, 1.6);
  },
  bar(S) {
    const k = S.v.kind;
    if (k === 'japan') {
      S.look = 'dim'; S.lookX = { light: 0.55, hemi: 0.25 }; S.amb = 'crowd';
      S.room(13, 11, 3.4, { floor: 'tatami', wall: bright(0xd8c8a8, 1.4), ceil: WOOD, wains: null, trim: DARKWOOD, win: [], beams: 2 });
      for (let i = 0; i < 6; i++) { const x = -5 + i * 2; S.far.box(plain(0xffd8a0, 0.5, 0, 0.5), 1.8, 2.4, 0.04, x, 0.2, -5.47); for (let j = 0; j < 4; j++) S.b.box(DARKWOOD, 0.04, 2.4, 0.06, x - 0.9 + j * 0.6, 0.2, -5.44); for (let j = 0; j < 6; j++) S.b.box(DARKWOOD, 1.8, 0.04, 0.06, x, 0.2 + j * 0.48, -5.44); }
      for (const [x, z] of [[-3.5, -2], [3.5, -2], [-3.5, 2.5], [3.5, 2.5]]) {
        S.box(DARKWOOD, 2, 0.06, 1.1, x, 0.4, z, { solid: false }); S.solid(x, z, 2, 1.1); for (const a of [-0.9, 0.9]) S.b.box(DARKWOOD, 0.08, 0.4, 0.9, x + a, 0, z);
        for (const a of [-0.5, 0.5]) for (const b of [-1, 1]) { S.b.box(CLOTH(0x404a80), 0.6, 0.08, 0.6, x + a, 0, z + b); S.on('bowl', 0.46, x, z, 0, a, b * 0.25); }
        S.far.cyl(plain(0xff7040, 0.5, 0, 2.5), 0.25, 0.6, x, 2.3, z); S.lamp(x, 2.1, z, 0xff9050, 9, 9);
      }
      S.put('barcounter', 5.9, 0.2, -H, { s: 0.8 }); return;
    }
    const pub = k === 'pub', modern = S.era === 90;
    S.look = 'dim'; S.lookX = { light: 0.55, hemi: 0.25 }; S.amb = 'crowd';
    S.room(14, 12, 3.6, { floor: BOARDS, wall: pub ? bright(0xd0c0a0, 1.2) : WOOD, ceil: DARKWOOD, wains: DARKWOOD, trim: DARKWOOD, win: ['w'], every: 6, winH: 1.6, sill: 1.2, beams: 2.4, ...(pub ? {} : night) });
    S.put('barcounter', -1, -4); S.put('barcounter', 3.2, -4); S.put('bottles', -1.5, -5.8); S.put('bottles', 1.6, -5.8); S.put('bottles', 4.7, -5.8);
    S.lamp(1, 2.4, -4.6, 0xffa050, 14, 10);
    for (let i = 0; i < 6; i++) { if (Fu.scans()) { S.b.raw('r_stool', -2.5 + i * 1.3, 0, -3.1, i, 1.05); continue; } S.b.cyl(DARKWOOD, 0.05, 0.75, -2.5 + i * 1.3, 0, -3.1, { n: 6 }); S.b.cyl(hide(0x8a2a20, 0.08), 0.2, 0.08, -2.5 + i * 1.3, 0.75, -3.1); }
    S.solid(0.8, -3.1, 7, 0.4);
    for (const [x, z] of [[-4.5, 0.5], [4.8, 1], [-4, 4], [4.5, 4.3]]) { S.put('rtable', x, z, 0, { s: 0.85 }); for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; S.put(modern ? 'chair' : 'chair40', x + Math.sin(a) * 1.05, z + Math.cos(a) * 1.05, a + PI); } S.on(modern && x > 0 ? 'laptop' : 'lantern', 0.85, x, z, x, 0, 0, { s: modern && x > 0 ? 0.6 : 1 }); S.hang(x, z, 0xffb870, 8, 8); }
    if (pub) { hearth(S, 6.65, -1.2, -H); S.put('wbarrel', -6.3, -5.2); S.put('wbarrel', -5.4, -5.4); }
    else { hearth(S, 6.65, -1.5, -H); art(S, 6.95, 2.5, -1.5, -H); art(S, -4.5, 2.2, -5.95, 0); }
    S.extras = modern ? ['hacker', 'woman90', 'suit'] : ['civ40', 'soldier', 'woman40'];
  },
  sub(S) {
    const k = S.v.kind, len = S.arena ? 30 : 20, wreck = k === 'wreck';
    S.look = 'sub'; S.amb = 'sub'; S.lookX = { hemi: 0.35, light: 0.6 };
    const hull = wreck ? ['rust', { color: 0x8a9080, desat: 0.5, alb: 0.12 }] : ['concrete', { color: 0xb8c0b0, desat: 1, alb: 0.2, seam: 1.2 }];
    shell(S, hull, 5.4, 1.3, 2.2, len, { floor: PLATE, margin: 0.7, cam: 3.4 });
    const rib = plain(0x5a605a, 0.5, 0.5);
    for (let z = -len / 2 + 1; z < len / 2; z += 1.5) vault(S, rib, 5.3, 2.15, 0.12, { y: 1.3, z, seg: 14 });
    for (const [x, y, r, c] of [[-1.6, 2.75, 0.08, 0x8a7a50], [-1.2, 3.0, 0.06, 0x7a3030], [1.5, 2.8, 0.1, 0x6a7a80], [1.1, 3.05, 0.05, 0x202020], [0.6, 3.2, 0.05, 0x202020]]) S.b.cyl(plain(c, 0.5, 0.5), r, len, x, y, -len / 2, { rx: H, n: 8 });
    S.b.put('hatch', 0, 0, -len / 2 + 0.3); S.b.put('hatch', 0, 0, len / 2 - 0.3, PI);
    for (let z = -len / 2 + 3, i = 0; z < len / 2 - 3; z += 3.2, i++) {
      const s = i % 2 ? 1 : -1, x = s * 2.25;
      if (i % 3 === 0) S.b.put('gauges', x + s * 0.3, 0, z, -s * H);
      else if (i % 3 === 1) { S.put('bunk', x - s * 0.1, z, 0); }
      else { S.put('valve', x + s * 0.1, z, -s * H); S.put('valve', x + s * 0.1, z + 0.8, -s * H); }
      S.b.put('valve', -x - s * 0.2, 0, z + 1.2, s * H);
      const c = wreck ? 0x80c0a0 : k === 'red' ? 0xff4030 : 0xffc080;
      S.far.box(plain(c, 0.5, 0, 3), 0.2, 0.15, 0.2, 0, 3.3, z); S.lamp(0, 2.8, z, c, 7, 8, wreck ? { flicker: 0.3 } : {});
    }
    S.put('periscope', 0.9, -1, 0); S.cols.pop(); S.post(0.9, -1, 0.4);
    if (wreck) { S.flooded = true; S.add(water({ w: 6, d: len, y: 0.25, color: 0x1a2a24, amp: 0.02, chop: 0.3, opacity: 0.8 })); S.put('safe', -1.6, -len / 2 + 1.5, 0.5); S.put('goldcrate', 1.5, -len / 2 + 1.4, 0.3); S.emit('steam', 1.5, 1.5, 3, 0.5); }
    else { S.put('table', -1.9, 1.5, H); S.b.at(-1.9, 0.835, 1.4, H, b => lay(b, k === 'red' ? 'luzon' : 'atlantic', 0.75, 0.5)); S.on('enigma', 'table', -1.9, 1.5, H, 0.4); }
    if (S.arena) for (let z = -10; z < 10; z += 6) S.emit('steam', (z % 4 ? 1 : -1) * 2, 1.5, z, 0.6);
  },
  plane(S) {
    const k = S.v.kind, air = k === 'air' || k === 'first', train = k === 'train', tube = k === 'tube';
    S.amb = air ? 'cabin' : train || tube ? 'train' : 'plane';
    if (train) {
      S.look = 'dim'; S.lookX = { light: 0.6, hemi: 0.3 };
      S.room(5, 18, 3.2, { floor: CARPET(0xff6050, 6), wall: WOOD, ceil: bright(0xe0d0b0), wains: DARKWOOD, trim: GOLD, win: ['w', 'e'], winW: 2, winH: 1.2, sill: 1.2, every: 3.6, ...night });
      table(S, 0, -3, 0, ['bowl', 'papers'], 2); S.put('sofa40', -1.9, 3, H); S.put('armchair40', 1.8, 3, -H); S.put('armchair40', 1.8, 5, -H);
      for (const z of [-6, 0, 5]) { S.hang(0, z, 0xffc080, 10, 9); sconce(S, 2.48, 1.9, z + 1.2 - 0.4 * 0, -H, 3); }
      S.camMax = 3.4; return;
    }
    const len = 20, w = air ? 6.4 : 4.6;
    S.look = air ? 'office' : tube ? 'works' : 'dim'; S.lookX = { light: air ? 0.9 : 0.6, hemi: air ? 0.3 : 0.35, fog: 0.01 };
    const skin = air ? ['plaster', { ...bright(0xe8e4dc, 1.8)[1], seam: 1.1, age: 0.15, macro: 0.02, grime: 0 }] : tube ? ['concrete', { color: 0xc8c0a0, desat: 1, alb: 0.2 }] : ['concrete', { color: 0x9aa080, desat: 1, alb: 0.16, metal: 0.3, rough: 0.8, seam: 1.2 }];
    shell(S, skin, w, 1.2, air ? 1.7 : 1.6, len, { floor: air ? CARPET(0x7080a0, 6) : tube ? BOARDS : PLATE, margin: 0.4, cam: 3.2 });
    const sky = S.ornate && !tube ? cabinSky(air, k === 'fire') : null, bay = sky && !air; // between the frames
    for (let z = bay ? -8.4 : -len / 2 + 1.5; z < len / 2 - 1; z += air ? 1.1 : bay ? 2.4 : 2) for (const s of [-1, 1]) {
      const gm = plain(air ? 0xc8e0ff : tube ? 0x302820 : 0x90b0d0, 0.5, 0, air ? 1.2 : tube ? 0.8 : 0.4), wh = air ? 0.4 : S.ornate && !tube ? 0.5 : 0.6, ww = air ? 0.28 : tube ? 1.3 : S.ornate ? 0.42 : 0.5, wy = S.ornate && !tube ? 0.95 : air ? 1.05 : 1.1;
      if (S.ornate && !tube) { // rounded panes in a moulded surround
        const pane = (g, m, off, o) => { g.scale(1, wh / ww, 1); g.rotateY(-s * H); g.translate(s * (w / 2 - off), wy + wh / 2, z); (m === sky ? S.far : S.b).add(g, m, o); };
        const rim = plain(air ? 0xc8c4bc : 0x4a5044, 0.55, air ? 0 : 0.5);
        pane(new THREE.CircleGeometry(ww * 0.52, 20), sky, 0.05, { uv: 'keep' });
        pane(new THREE.TorusGeometry(ww * 0.56, ww * 0.09, 6, 20), rim, 0.06);
        pane(new THREE.CylinderGeometry(ww * 0.62, ww * 0.66, 0.12, 20, 1, true).rotateX(H), rim, 0.0);
      } else S.far.box(gm, 0.05, wh, ww, s * (w / 2 - 0.03), wy, z);
    }
    if (air) {
      for (const s of [-1, 1]) { S.b.box(F('lining', { alb: 0.4 }), 1.3, 0.6, len - 4, s * 2.45, 1.95, 0); S.far.box(plain(0xfff0d8, 0.5, 0, 1.2), 0.06, 0.04, len - 4, s * 1.78, 2.2, 0); }
      const gap = k === 'first' ? 2.2 : 1.25;
      for (let z = -7; z < 6; z += gap) for (const s of [-1, 1]) S.put('seat', s * 2.1, z, PI, { solid: false, tint: k === 'first' ? 0xd0a080 : undefined });
      for (const s of [-1, 1]) S.solid(s * 2.1, -0.5, 1.6, 13.6);
      drape(S, velvet(0x30406a, 0.1), 2, 2.4, 0.05, 0, 0, -9.6);
      for (const z of [-6, 0, 6]) S.lamp(0, 2.5, z, 0xfff0e0, 6, 9);
    } else if (tube) {
      for (let z = -7; z <= 7; z += 3.5) for (const s of [-1, 1]) { S.box(velvet(0x805048, 0.1), 0.6, 0.5, 2.6, s * 1.9, 0, z); S.b.box(velvet(0x805048, 0.1), 0.15, 0.8, 2.6, s * 2.2, 0.5, z); S.b.cyl(GOLD, 0.03, 2.6, s * 1.5, 0, z + 1.6, { n: 6 }); }
      for (const z of [-6, -2, 2, 6]) { S.far.box(plain(0xffe0a0, 0.5, 0, 3), 0.3, 0.1, 0.3, 0, 2.65, z); S.lamp(0, 2.3, z, 0xffd090, 6, 8, { flicker: 0.05 }); }
      S.extras = ['civ40', 'woman40'];
    } else {
      for (let z = -9; z <= 9; z += 1.2) vault(S, plain(0x4a5040, 0.6, 0.4), w - 0.08, 1.56, 0.1, { y: 1.2, z, seg: 12 });
      for (const s of [-1, 1]) { S.box(CLOTH(0x6a6a48), 0.5, 0.06, 14, s * 1.95, 0.5, 0, { solid: false }); S.solid(s * 1.95, 0, 0.5, 14);
        if (S.ornate) { const al = plain(0x6a6e66, 0.5, 0.6);
          S.b.cyl(al, 0.03, 14, s * 1.7, 0.52, -7, { rx: H, n: 6 }); S.b.cyl(plain(0x202020, 0.7), 0.02, 18, s * 0.9, 2.55, -9, { rx: H, n: 5 });
          for (let z = -7; z <= 7; z += 1.75) { S.b.cyl(al, 0.025, 0.52, s * 1.72, 0, z, { n: 5 }); S.b.box(CLOTH(0x8a8060, 0.15), 0.03, 0.5, 0.06, s * 2.24, 0.56, z + 0.8); S.b.box(CLOTH(0x8a8060, 0.15), 0.4, 0.012, 0.05, s * 2.0, 0.56, z + 0.8); } } }
      crates(S, -1.4, -9.2, 3, 'mcrate');
      for (const z of [-6, 0, 6]) { const c = k === 'fire' ? 0xff5030 : 0xffc080; S.far.box(plain(c, 0.5, 0, 3), 0.2, 0.1, 0.2, 0, 2.65, z); S.lamp(0, 2.15, z, c, 7, 8, k === 'fire' ? { flicker: 0.4 } : {}); }
      if (k === 'fire') S.emit('smoke', 1.5, 0.5, -5, 0.5);
      S.extras = ['marine', 'marine'];
    }
  },
  tunnel(S) {
    const burnt = S.v.kind === 'burnt', len = 30, w = 7;
    S.look = 'cave'; S.lookX = { hemi: 0.4, light: 0.5 }; S.amb = 'cave'; S.weather = 'dust';
    const mat = burnt ? ['concrete', { color: 0x8a8078, desat: 1, alb: 0.1 }] : ROCK;
    shell(S, mat, w, 1.8, 2.4, len, { floor: burnt ? 'burnt' : 'gravel', rough: burnt ? 0 : 0.35, margin: 1.1, seg: 18 });
    if (burnt) {
      for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = -12 + i * 2.5; S.put('table', s * 2.6, z, H + S.r() * 0.4, { tint: 0x403830 }); S.on('abacus', 'table', s * 2.6, z, H, 0, 0, { s: 1.5 }); }
      for (let i = 0; i < 4; i++) S.put('rubblepile', (i % 2 ? 1 : -1) * 2.4, -10 + i * 6.5, i, { s: 0.6 });
      S.emit('smoke', 0, 0, -12, 1);
    } else {
      for (const x of [-0.5, 0.5]) S.b.box(STEEL, 0.08, 0.1, len, x, 0.05, 0);
      for (let z = -len / 2; z < len / 2; z += 0.8) S.b.box('pine', 1.6, 0.08, 0.2, 0, 0, z);
      for (let z = -len / 2 + 2; z < len / 2; z += 4) { for (const s of [-1, 1]) S.b.box('pine', 0.25, 3, 0.25, s * 2.8, 0, z); S.b.box('pine', 6, 0.28, 0.28, 0, 3, z); }
      S.put('minecart', 0, -6); S.put('minecart', 0, 5); S.put('drill', -1.8, -12, 0.3, { s: 1.3 }); S.put('compressor', 2, 0, 0.1); crates(S, -2.6, 1, 2, 'mcrate'); S.put('generator', 2.1, 9);
      S.extras = ['worker', 'worker', 'jsoldier'];
    }
    for (let z = -12; z <= 12; z += 6) { const c = burnt ? 0xffd0a0 : 0xffb060; S.far.box(plain(c, 0.5, 0, 2.5), 0.12, 0.16, 0.12, 1.5, 2.75, z); S.lamp(1.2, 2.5, z, c, 14, 12, { flicker: 0.06 }); }
  },
  vault(S) {
    const k = S.v.kind, w = 22, len = 32;
    S.look = 'cave'; S.lookX = { hemi: 0.5, light: 0.9, fog: 0.015, fogCol: [0.08, 0.06, 0.03], shadowR: 22 }; S.amb = 'cave'; S.weather = 'dust'; S.camMax = 6;
    shell(S, ROCK, w, 3, 8, len, { floor: ['gravel', { desat: 0.7, alb: 0.12 }], rough: 0.25, margin: 2.5, seg: 24, cam: 6, sc: 5 });
    const piles = [[0, -9, 2.6], [-5.5, -7, 1.8], [5.5, -8, 1.9], [-6, 2, 1.5], [6, 3, 1.6], [0, -12.5, 3], [-3, -11, 2], [3.5, -11, 2]];
    for (const [x, z, s] of piles) { S.put('goldpile', x, z, x, { s }); S.cols.pop(); S.post(x, z, 1.1 * s); }
    S.box(STONE, 3, 1.2, 3, 0, 0, -3); S.b.put('buddha', 0, 1.2, -3, 0, 2.6);
    S.lamp(0, 5, 0.5, 0xffd090, 60, 18, { pri: 100 });
    for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1, x = s * 8, z = -11 + (i >> 1); S.put(i % 5 ? 'goldstack' : 'goldcrate', x, z, 0.1 * (i % 3), { s: 1.5, solid: false }); if (i % 5 && i % 3) S.put('goldstack', x, z, 0.2, { s: 1.5, y: 0.72 }); }
    for (const s of [-1, 1]) S.solid(s * 8.5, 0, 2, 23);
    for (const [x, z] of [[-5, -8], [5, -8], [-5, 4], [5, 4], [0, 10]]) { S.lamp(x, 4, z, 0xffb050, 40, 16, { flicker: 0.05 }); if (z < 9) S.b.put('lantern', x * 1.3, 0, z + 2, 0, 1.5); }
    shafts(S, 2, 0xffe0a0, { h: 11, r0: 0.8, r1: 3, tilt: 0.1, k: 0.1, at: [[0.5, 5.5, -3], [-4, 5.5, -8]] });
    if (k === 'flood') { S.flooded = true; S.add(water({ w: 24, d: 34, y: 0.35, color: 0x1a2420, amp: 0.03, chop: 0.6, opacity: 0.75 })); S.emit('spray', 0, 0, -13, 1.2); }
    else { S.put('minecart', -3, 8, 0.4); for (const x of [-0.5, 0.5]) S.b.box(STEEL, 0.08, 0.1, 14, x + 3, 0.02, 8); }
  },
  crypt(S) {
    const w = 26, len = 36;
    S.look = 'crypt'; S.lookX = { hemi: 0.35, light: 0.8 }; S.amb = 'machine';
    shell(S, ['cliff', { color: 0xa0a8b8, desat: 0.8, alb: 0.16 }], w, 4, 9, len, { floor: ['concrete', { color: 0xb0c0d0, desat: 1, alb: 0.14, rough: 0.5 }], rough: 0.2, margin: 3, seg: 24, cam: 6, sc: 6 });
    const built = S.v.kind === 'built';
    for (const x of [-7, -3.5, 3.5, 7]) for (let r = 0; r < 2; r++) {
      const z0 = -12 + r * 13;
      if (!built && (x > 0 || r)) { S.b.box(plain(0x6a5a28, 0.8), 1.2, 0.02, 8, x, 0, z0 + 3.5); if (x === 3.5 && !r) crates(S, x - 0.5, z0 + 2, 4); continue; }
      for (let i = 0; i < 10; i++) S.b.put('servers', x, 0, z0 + i * 0.75, x < 0 ? H : -H, 1.05);
      S.solid(x, z0 + 3.4, 1.1, 7.6);
      S.b.box(STEEL, 0.6, 0.1, 8, x, 3, z0 + 3.4); S.far.box(plain(0x40a0ff, 0.5, 0, 3), 0.08, 0.05, 8, x, 2.93, z0 + 3.4);
      S.lamp(x + (x < 0 ? 1.6 : -1.6), 2.4, z0 + 3.5, 0x50a0ff, 22, 12);
    }
    for (let z = -14; z <= 14; z += 7) { S.far.box(plain(0xd0e8ff, 0.5, 0, 3), 6, 0.1, 0.3, 0, 8, z); S.lamp(0, 6, z, 0xc0d8ff, 50, 20); }
    S.b.cyl(STEEL, 0.8, len, -8, 7, -len / 2, { rx: H }); S.b.cyl(STEEL, 0.8, len, 8, 7, -len / 2, { rx: H });
    desk(S, 0, -14, 0, ['crt', 'laptop', 'crt']);
    if (!built) { S.put('generator', 7, 4, 0.4, { s: 2 }); S.put('compressor', -3, 5, 1); S.put('drill', 6, -6, 2, { s: 1.5 }); S.lamp(5, 4, 0, 0xffc080, 40, 16); }
    S.extras = ['worker', 'hacker', 'worker'];
  },
  jail(S) {
    const k = S.v.kind; S.amb = 'jail';
    if (k === 'room' || k === 'visit') {
      S.look = 'works'; S.lookX = { light: 0.8, hemi: 0.2 };
      S.room(10, 9, 3.2, { floor: FLOORC, wall: bright(0xb8c0b0, 1.3), ceil: bright(), wains: null, trim: null, win: [] });
      if (k === 'visit') { S.box(F('block', { color: 0x80908a, alb: 0.18, grime: 0.1, age: 0.6 }), 10, 0.9, 0.8, 0, 0, -2); for (let x = -4; x <= 4; x += 2) { S.b.box(plain(0x505850, 0.6), 0.06, 1.2, 0.8, x, 0.9, -2); S.put('chair', x + 1, -1.1, PI); } S.b.box(plain(0x182028, 0.1, 0.8), 10, 1.2, 0.04, 0, 0.9, -2.2); S.area(-4.7, 4.7, -1.5, 4.2); }
      else { S.put('table', 0, -0.5, 0, { s: 1.2 }); S.on('papers', 0.99, 0, -0.5); S.put('chair', 0, -1.6, 0); S.put('chair', 0, 0.6, PI); S.b.box(plain(0x101820, 0.05, 0.9), 4, 1.4, 0.05, 0, 1, -4.47); }
      S.b.box(STEEL, 1.2, 2.3, 0.1, 3.5, 0, 4.45); strip(S, 0, 0, 1.6, 0.4, 0xe0ffe8, 14); strip(S, -3, 2, 1.2, 0.3, 0xe0ffe8, 6); return;
    }
    S.look = 'dim'; S.lookX = { light: 0.5, hemi: 0.3, gain: [0.98, 1.02, 0.98] };
    S.room(12, 20, 5, { floor: FLOORC, wall: ['concrete', { color: 0xb0b8a8, desat: 1, alb: 0.2 }], ceil: CONC, wains: null, trim: null, win: ['w'], winW: 1, winH: 1, sill: 3.4, every: 5, glow: 2.5 });
    const bar = plain(0x2a2c2c, 0.5, 0.7);
    for (let i = 0; i < 5; i++) {
      const z = -8 + i * 4;
      S.box(S.scheme?.wall || CONC, 3.5, 3, 0.2, 4.25, 0, z - 2, { solid: false });
      for (let j = 0; j < 20; j++) if (!(i === 2 && j > 6 && j < 13)) S.b.box(bar, 0.04, 3, 0.04, 2.5, 0, z - 1.9 + j * 0.2);
      for (const y of [0.1, 1.2, 2.95]) S.b.box(bar, 0.06, 0.06, 4, 2.5, y, z);
      S.b.put('bunk', 5.4, 0, z); S.b.put('cot', 4, 0, z - 0.8, H * 0);
    }
    S.b.box(S.scheme?.ceil || CONC, 3.6, 0.3, 20, 4.2, 3, 0);
    S.area(-5.7, 2.3, -9.7, 9.7); S.spawn = { x: -1.5, z: 8, yaw: PI };
    for (const wn of S.windows) for (let j = -2; j <= 2; j++) S.b.box(bar, 0.04, 1, 0.04, -6.1, 3.4, wn.z + j * 0.2);
    shafts(S, 4, 0xfff0d0, { h: 6, r0: 0.5, r1: 1.2, tilt: 0.8, k: 0.08, at: S.windows.map(wn => [-3.9, 2, wn.z]) });
    S.put('cot', -5.3, 2, 0); S.put('table', -5.5, -3, H); S.on('laptop', 'table', -5.5, -3, H, 0, 0, { s: 0.65 }); S.on('deck', 'table', -5.5, -3, H, 0.45); S.lamp(-4.8, 1.4, -3, 0x80b0ff, 3, 5);
    for (const z of [-6, 0, 6]) { S.b.put('bulb', -1.5, 5, z); S.lamp(-1.5, 3.6, z, 0xffe0b0, 16, 12); }
    S.weather = 'dust';
  },
  hold(S) {
    const k = S.v.kind, len = S.arena ? 34 : 22, w = S.arena ? 16 : 12;
    if (k === 'locker') {
      S.look = 'works'; S.lookX = { gain: [0.92, 1.0, 1.1], light: 0.9, hemi: 0.2 }; S.amb = 'machine';
      S.room(11, 12, 3.6, { floor: FLOORC, wall: ['concrete', { color: 0xc0d0e0, desat: 1, alb: 0.35, metal: 0.3, rough: 0.4 }], ceil: ['concrete', { color: 0xc0d0e0, desat: 1, alb: 0.35, metal: 0.3, rough: 0.4 }], wains: null, trim: null, win: [] });
      for (const x of [-3.5, 3.5]) { S.b.box(STEEL, 0.08, 0.08, 11, x, 3.1, 0); for (let z = -4.5; z <= 4.5; z += 1.5) { S.b.box(STEEL, 0.03, 0.5, 0.03, x, 2.6, z); S.b.add(new THREE.CapsuleGeometry(0.28, 0.9, 4, 10).scale(1, 1, 0.7).translate(x, 1.85, z), CLOTH(0xd8d0c8)); } S.solid(x, 0, 0.8, 10); }
      S.put('longtable', 0, -1, 0, { s: 0.8, tint: 0xa0a0a0 }); S.b.put('coffin', 0, 0.64, -1, 0, 1, { tint: 0x8a6a50 });
      S.put('trunk', -1.5, -5.4); crates(S, 1, -5.5, 2, 'mcrate');
      for (const z of [-3, 3]) strip(S, 0, z, 0.4, 1.6, 0xd0e8ff, 12);
      return;
    }
    if (k === 'cellar') {
      S.look = 'dim'; S.lookX = { light: 0.45, hemi: 0.25 }; S.amb = 'church';
      shell(S, STONE, 10, 1.6, 2.6, 16, { floor: FLAGS, margin: 0.8 });
      for (let z = -6; z <= 6; z += 4) vault(S, 'brick', 9.8, 2.5, 0.5, { y: 1.6, z });
      table(S, 0, -1, 0, ['papers', 'deck', 'bowl'], 3); for (const z of [-2.5, 0.5]) { S.on('lantern', 0.795, 0, z); S.lamp(0, 1.8, z, 0xffa050, 12, 10, { flicker: 0.1 }); }
      S.put('mapboard', 0, -7.6); for (let i = 0; i < 4; i++) S.put('wbarrel', -4, -5 + i * 1.1); crates(S, 3, 4, 3); S.put('altar', 3.8, -4, -H, { s: 0.8 });
      S.lamp(0, 2.5, 5, 0xffb070, 10, 10); return;
    }
    S.look = 'works'; S.lookX = { light: 0.6, hemi: 0.3, fog: 0.02 }; S.amb = 'sub';
    const hull = ['rust', { color: 0x9a8a80, desat: 0.5, alb: 0.12 }];
    S.room(w, len, 7, { floor: ['planks', { desat: 0.5, alb: 0.12 }], wall: hull, ceil: hull, wains: null, trim: null, win: [] });
    for (let z = -len / 2 + 2; z < len / 2; z += 3) { for (const s of [-1, 1]) S.b.box(hull, 0.4, 7, 0.3, s * (w / 2 - 0.2), 0, z); S.b.box(hull, w, 0.5, 0.3, 0, 6.5, z); }
    S.far.box(plain(0xc0d0e0, 0.5, 0, 1), 5, 0.05, 6, 0, 6.45, -2); shafts(S, 1, 0xc0d0e0, { h: 7, r0: 2.5, r1: 4, tilt: 0.05, k: 0.12, at: [[0, 3.2, -2]] });
    S.lamp(0, 5, -2, 0xc0d0f0, 50, 18);
    for (let i = 0; i < (S.arena ? 26 : 18); i++) {
      const s = i % 2 ? 1 : -1, x = S.arena ? S.r.range(-w / 2 + 1.5, w / 2 - 2.5) : s * (w / 2 - 2.2) - 0.5, z = S.r.range(-len / 2 + 2, len / 2 - 5);
      if (!S.free(x + 0.5, z, S.arena ? 1.8 : 1.3)) continue;
      if (i % 3 === 0) { for (let j = 0; j < 3; j++) S.put('wbarrel', x + j * 0.8, z + (j % 2) * 0.5, j, { s: 1.2 }); }
      else if (i % 3 === 1) crates(S, x, z, 4, i % 2 ? 'crate' : 'mcrate');
      else { const hh = S.r.range(1.2, 2.4), ry = S.r() * 0.5; S.box('planks', 2, hh, 2, x, 0, z, { ry }); frame(S, x, 0, z, 2, hh, ry); }
    }
    for (const z of [-len / 3, len / 3]) { S.far.box(plain(0xffc080, 0.5, 0, 4), 0.3, 0.3, 0.3, 0, 5.5, z); S.lamp(0, 5, z, 0xffb870, 30, 16); }
    S.camMax = 5; S.weather = 'dust';
  },
};
