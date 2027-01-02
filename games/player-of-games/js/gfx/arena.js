// The tactical field: terrain, units and the animation of a turn.
import * as THREE from 'three';
import { geo } from '../../core/azad.js';
import { TT, UNITS, ABIL, U } from '../../core/tactics.js';
import { T, FEEL } from '../../core/tuning.js';
import { HexField, surfaceArray, HL } from './hexfield.js';
import { model, info } from './models.js';
import { Kit, fieldMat, litMat } from './kit.js';
import { land, spread, sm, crag, cliff, arcWall, stringLights, glowPool } from './scenery.js';
import { building, tiers } from './sets.js';
import { Actor, blob } from './actors.js';
import { dress, loadDecals, meanCol } from './dress.js';
import { COL } from './fx.js';
import { easeOut, rng, rnd, R, TAU } from '../util.js';

export const SIDE_COLS = ['#3d8bff', '#ff4a3a', '#f2b632'];
const S = 1.2;
// layers: open, cover, rough, hazard, side. props: [model, height]
const LOOKS = {
  desert: { layers: ['sand', 'desert', 'desert', 'ash', 'chalk'], tints: [[1, 1, 1], [1.4, 1.3, 1.15], [1.35, 1.25, 1.1]], mood: 'desert', weather: 'dust', amb: 'wind', crags: true,
    block: [['rock', 2.4], ['boulder', 1.9]], cover: [['sandbags', 0.9], ['boulder2', 0.8]], rough: [['drygrass', 0.8]], back: ['rock', 'boulder'], low: ['scrub', 'drygrass', 'drygrass', 'boulder'] },
  hills: { layers: ['grass', 'grass', 'forest', 'mud', 'rock'], tints: [[1, 1.05, 0.9], [0.9, 1, 0.85], [1.05, 1.2, 0.9]], mood: 'day', weather: 'petals', amb: 'wind',
    block: [['mossrock2', 2.2], ['tree', 3.6]], cover: [['bush', 1.1]], rough: [['fern', 0.8], ['grass', 0.8], ['wildflowers', 0.8]], back: ['tree', 'tree2', 'tree_autumn', 'pine'], low: ['bush', 'grass', 'wildflowers', 'bush_flower', 'grass'] },
  woods: { layers: ['forest', 'forest', 'mud', 'mud', 'rock'], tints: [[1.0, 1.1, 0.95], [0.9, 1.05, 0.85], [1.3, 1.3, 1.2]], mood: 'storm', over: { sunI: 1.9, envI: 1.2 }, weather: 'rain', amb: 'rain',
    block: [['tree_twist', 3.8], ['mossrock2', 2]], cover: [['bush', 1.1], ['stump', 0.8]], rough: [['fern', 0.8], ['fern', 0.6]], back: ['tree_twist', 'pine', 'tree2'], low: ['fern', 'bush', 'grass'] },
  sky: { layers: ['grass', 'grass', 'forest', 'mud', 'rock'], tints: [[1, 1, 1]], ground: 'grass', mood: 'day', amb: 'wind', sky: true, block: [], cover: [], rough: [], back: ['tree', 'tree2', 'tree_blossom'], low: ['tree', 'bush', 'tree_alien'] },
  hole: { layers: ['cobble', 'flag', 'dirt', 'ash', 'chalk'], tints: [[1.0, 0.95, 0.95], [1.05, 1.0, 1.0], [0.9, 0.9, 0.9]], mood: 'cave', over: { sunI: 2.4, envI: 1 }, amb: 'crowd', wall: 'chalk:#d0b8a0', tex: 0.4,
    block: [['crates', 2.2], ['cage', 2.4]], cover: [['barrel', 1.1], ['barricade', 1.0]], rough: [['trash', 0.6]], back: ['stall', 'shack', 'stall'], low: ['barrel', 'crates'], urban: true, lights: ['#ff5090', '#ffb050', '#40b0ff'], paint: ['#a04050', '#b08030', '#307080', '#608040'] },
  street: { layers: ['asphalt', 'paving', 'dirt', 'ash', 'concrete'], tints: [[1.5, 1.5, 1.5], [0.7, 0.68, 0.66], [0.6, 0.6, 0.6]], mood: 'empire', over: { sunI: 3.4, envI: 0.9 }, amb: 'crowd',
    block: [['crates', 2.2], ['stall', 2.6]], cover: [['barricade', 1.0], ['sandbags', 0.9], ['bin', 1.0]], rough: [['trash', 0.6]], back: [], low: ['lampost', 'sign', 'barrel'], urban: true, city: true },
  slum: { layers: ['dirt', 'mud', 'mud', 'ash', 'concrete'], tints: [[1.0, 1.0, 1.05], [1.5, 1.5, 1.6], [1.3, 1.3, 1.4]], mood: 'city', over: { sunI: 2.4, envI: 1.3 }, amb: 'wind',
    block: [['shack', 2.8], ['crates', 2.0]], cover: [['barrel', 1.1], ['stall', 1.6], ['trash', 0.9]], rough: [['trash', 0.6]], back: ['shack', 'shack', 'stall'], low: ['drum', 'trash', 'barrel'], urban: true, lights: ['#ff9040', '#ffb060', '#8090ff'], paint: ['#6a4a3a', '#3a4a5a', '#5a5a3a', '#6a3a3a'] },
  hunt: { layers: ['dirt', 'forest', 'desert', 'ash', 'rock'], tints: [[1.05, 1.0, 0.95], [1.2, 1.05, 0.9], [1.4, 1.3, 1.2]], mood: 'gold', over: { sunI: 3.4, envI: 0.9 }, weather: 'motes', amb: 'wind',
    block: [['deadtree', 3.6], ['rock', 2]], cover: [['fence', 1.2]], rough: [['tinder', 0.9], ['drygrass', 0.8], ['scrub', 0.8]], back: ['cinderbud', 'cinderbud2', 'cinderfar'], low: ['tinder', 'drygrass', 'scrub', 'goldbush'] },
  inferno: { layers: ['mosaic', 'flag', 'ash', 'ash', 'castle'], tints: [[1.3, 1.2, 1.2], [1.2, 1.1, 1.1], [1.3, 1.2, 1.2], [1.3, 1.1, 1.1]], ground: 'flag:#a09890', mood: 'fire', weather: 'embers', amb: 'fire', mosaic: 0.5, pal: ['#a03a2a', '#c89040', '#40506a'],
    block: [['heavy', 2.4], ['premise', 3.2], ['horn', 2.8]], cover: [['troop', 1.5], ['snare', 1.2]], rough: [['stumps', 0.6]], back: ['pillar'], low: ['brazier'], urban: true, hall: true },
};
export const arenaLook = n => LOOKS[n] || LOOKS.hills;
const DRESS = { desert: 'desert', hills: 'wild', woods: 'wood', sky: 'wild', hole: 'slum', street: 'street', slum: 'slum', hunt: 'dry', inferno: 'keep' };

const fitScale = (n, hgt, maxW = 2.6) => { const e = info(n); if (!e) return 1; const w = Math.max(e.hi[0] - e.lo[0], e.hi[2] - e.lo[2]); return Math.min(hgt / (e.hi[1] - e.lo[1]), maxW / w); };
function prop(k, n, x, y, z, hgt, ry, o, maxW) {
  const e = info(n); if (!e) return; const s = fitScale(n, hgt, maxW), cx = (e.lo[0] + e.hi[0]) / 2 * s, cz = (e.lo[2] + e.hi[2]) / 2 * s;
  k.many(n, x - (cx * Math.cos(ry) + cz * Math.sin(ry)), y, z - (-cx * Math.sin(ry) + cz * Math.cos(ry)), ry, s, o);
}
let RING, DISC, GATE, GEM, BUBBLE;

export class ArenaView {
  constructor(stage, s, o = {}) {
    this.st = stage; this.s = s; this.o = o; this.g = geo(s.R); this.L = arenaLook(s.def.set);
    this.root = new THREE.Group(); stage.world.add(this.root);
    this.units = new Map(); this.items = new Map(); this.fires = new Map(); this.anims = []; this.speed = 1; this.time = 0; this.stop = 0; this.busy = false;
    this.radius = (s.R + 0.6) * 1.732 * S; this.hex = 1.732 * S;
    this.sound = o.sound || (() => {}); this.float = o.float || (() => {});
  }
  async init() {
    const L = this.L, s = this.s, r = rng(s.def.seed || 3);
    const [arr] = await Promise.all([surfaceArray(L.layers), loadDecals()]);
    const soft = !L.sky && !L.hall;
    this.field = new HexField(this.g, soft ? { layers: L.layers, tints: L.tints, tex: L.tex || 0.26, scale: S, soft: 1, grid: 0.8, apron: this.radius + 60 }
      : { layers: L.layers, side: 4, tints: L.tints, mosaic: L.mosaic || 0, pal: L.pal, base: -0.8, tex: 0.22, scale: S, gap: 0.02 }, arr);
    const cells = s.t.map((t, c) => {
      const j = ((c * 7919) % 11) / 11;
      if (L.sky) return { h: -9 + Math.sin(c) * 0.3, layer: j > 0.7 ? 2 : 0, top: 0 };
      const layer = t === TT.COVER ? 1 : t === TT.ROUGH ? 2 : t === TT.HAZARD || t === TT.FIRE ? 3 : t === TT.BLOCK ? 2 : 0;
      return { h: soft ? 0 : (t === TT.BLOCK ? 0.25 : t === TT.ROUGH ? -0.06 : t === TT.HAZARD ? -0.1 : 0), layer };
    });
    this.field.build(cells); this.root.add(this.field.group);
    if (L.sky) this.buildSky();
    const k = this.kit = new Kit(), R0 = this.radius;
    k.detail = this.st.q.detail; k.q = this.st.q; k.mood = L.mood; k.dark = L.mood === 'city';
    const pickP = l => l[r.i(l.length)];
    s.t.forEach((t, c) => {
      const p = this.field.pos(c);
      if (t === TT.BLOCK) {
        if (L.wall && (this.g.r[c] === 1 || this.g.r[c] === -3)) {
          const same = d => { const o = this.g.find(this.g.q[c] + d, this.g.r[c]); return o >= 0 && s.t[o] === TT.BLOCK; }, w = 1.732 * S;
          k.box(L.wall, p.x, 0, p.z, w, 1.6, 1.1); k.box('blocks:#807870', p.x, 1.6, p.z, w, 0.18, 1.3);
          for (const d of [-1, 1]) if (!same(d)) k.box('blocks:#908880', p.x + d * (w / 2 - 0.3), 0, p.z, 0.6, 2.1, 1.5);
        } else { const [n, hh] = pickP(L.block); prop(k, n, p.x, p.y, p.z, hh * r.r(0.85, 1.1), r() * TAU, L.hall ? { tint: '#8a1a24' } : L.urban ? { tint: r.pick(['#8a4a3a', '#3a5a6a', '#7a6a3a']) } : undefined); }
      } else if (t === TT.COVER) { const [n, hh] = pickP(L.cover); prop(k, n, p.x + 0.2, p.y, p.z - 0.75, hh, r.r(-0.4, 0.4), L.hall ? { tint: '#3a5a8a' } : undefined, 1.8); }
      else if (t === TT.ROUGH) for (let i = 0; i < 3; i++) { const [n, hh] = pickP(L.rough), a = r() * TAU; prop(k, n, p.x + Math.cos(a) * 0.6, p.y, p.z + Math.sin(a) * 0.6, hh, a, undefined, 1.2); }
      else if (t === TT.OPEN && soft && !L.urban && r() < 0.3) { const a = r() * TAU; prop(k, s.def.set === 'hills' || s.def.set === 'woods' ? 'grass' : 'drygrass', p.x + Math.cos(a) * 0.85, p.y, p.z + Math.sin(a) * 0.85, 0.35, a, { shadow: false }, 0.8); }
    });
    // surroundings
    const gy = L.sky ? -9.6 : soft ? 0 : -0.5, PI = Math.PI;
    if (L.urban) {
      if (!soft) k.disc(L.ground, 0, 0, R0 + 40, gy, { ao: false });
      if (L.hall) {
        tiers(k, R0 + 5, 5, -PI * 1.15, PI * 0.15, { wall: 'castle:#807468', y: gy, step: 1.3, rise: 0.7 });
        arcWall(k, 'castle:#807468', R0 + 11.6, 16, { a0: -PI * 1.2, a1: PI * 0.2, y: gy, win: true, winY: 5, winH: 8, bays: 12, gap: 0.5, glass: 'glow:#ff6010:2.2' });
      }
      if (L.wall) for (let i = 0; i < 7; i++) { const a = -PI * 1.1 + i / 6 * PI * 1.2; cliff(k, 'chalk', Math.cos(a) * (R0 + 16), Math.sin(a) * (R0 + 16), 20, 30, Math.atan2(-Math.cos(a), -Math.sin(a)), i, 26); }
      if (L.city) {
        for (let i = -5; i <= 5; i++) building(k, i * 6.2, -R0 - 7, 6, 6, 7 + r() * 8, { wall: ['brick', 'grime', 'sandstone:#c0b098', 'brick:#c0b0a0'][(i + 8) % 4], flat: true, glow: 1.1, lit: 1 });
        for (const d of [-1, 1]) for (let i = 0; i < 3; i++) building(k, d * (R0 + 10), -R0 + 2 + i * 6.2, 6, 6, 6 + r() * 5, { wall: i % 2 ? 'brick' : 'grime', flat: true, glow: 1.1, lit: 1, ry: -d * PI / 2 });
        k.box('paving:#a09890', 0, 0, -R0 - 2.5, 80, 0.15, 3.5);
        for (let i = -40; i < 40; i += 4) if (Math.abs(i) > R0 + 1) k.box('#b8a880', i, 0, 0, 2, 0.01, 0.15);
        for (let i = -2; i <= 2; i++) { k.put('lampost', i * 8 + 3, 0.15, -R0 - 1.2); if (i % 2) k.lamp(i * 8 + 3, 3.5, -R0, '#ffc890', 30, 16); }
        k.put('groundcar', -R0 - 3.5, 0, 2, 0.2, 1, { tint: '#406080' }); k.put('groundcar', R0 + 3.5, 0, -1, -0.3, 1, { tint: '#904030' });
        k.pic('protest', -4, 3.6, -R0 - 3.9, 6, 1);
      }
      for (let i = 0; i < 16; i++) {
        const a = -PI / 2 + (i / 15 - 0.5) * 3.6, d = R0 + (L.hall || L.city ? r.r(4, 9) : r.r(4, 6) + (i % 2) * 4), x = Math.cos(a) * d, z = Math.sin(a) * d, ry = Math.atan2(-x, -z);
        if (L.hall) { k.column('castle:#908478', Math.cos(a) * (R0 + 10.8), Math.sin(a) * (R0 + 10.8), 16, 0.8, { y: gy }); if (i % 2) k.fire(Math.cos(a) * (R0 + 6.5), gy + 1.4, Math.sin(a) * (R0 + 6.5), 2.2, i % 4 === 1); }
        else if (!L.city) { const n = r.pick(L.back); k.put(n, x, gy, z, ry + r.r(-0.3, 0.3), 1.3, { tint: r.pick(L.paint) }); if (!L.wall && i % 2) k.put('shack', x * 1.35, gy, z * 1.35, ry, 1.5, { tint: r.pick(L.paint), shadow: false }); }
        if (L.lights && i % 4 === 1) { k.lamp(Math.cos(a) * (R0 - 4), 7, Math.sin(a) * (R0 - 3), L.lights[(i >> 2) % 3], 40, 18); if (L.wall) k.put('neon', Math.cos(a) * (R0 + 2), gy + 1, Math.sin(a) * (R0 + 2), ry, 1.3, { tint: L.lights[(i >> 2) % 3] }); }
      }
      if (L.lights) for (let i = 0; i < 2; i++) stringLights(k, [-R0 - 3, 5, -R0 * 0.8 + i * 3], [R0 + 3, 5.5, -R0 * 0.95 + i * 3], 16, L.wall ? ['#ff4080', '#ffb040', '#40c0ff'] : ['#ff9040', '#ffc080']);
      for (let i = 0; i < 14; i++) {
        const a = r() * TAU, d = R0 + r.r(1.5, 3.5); if (Math.sin(a) > 0.5 || (L.city && Math.sin(a) < -0.6)) continue;
        const n = r.pick(L.low), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (n === 'drum') { k.cyl('rust', x, 0, z, 0.35, 1.05, { seg: 12 }); if (i % 3 === 0) k.fire(x, 1.1, z, 0.6, i % 2 === 0); continue; }
        k.put(n, x, gy, z, r() * TAU, n === 'crates' ? 0.7 : 1.2); if (n === 'brazier') k.fire(x, gy + 1.3, z, 0.7, i % 2 === 0);
      }
    } else if (L.sky) {
      const pond = (x, z) => Math.hypot(x - 5, (z + 3) * 1.3);
      land(k, L.ground, R0 + 30, { amp: 2, flat: 4, yaw: 0.25, hills: 6, shape: (x, z, y) => gy + y * sm(5, 9, pond(x, z)) - 1.5 * sm(7, 4, pond(x, z)) });
      k.disc('water:#2a6a80', 5, -3, 7, gy - 0.5);
      spread(k, L.back, 50, { r0: R0 + 2, r1: R0 + 28, s0: 0.9, s1: 1.5, ok: (x, z) => z < R0 * 0.6 });
      for (let i = 0; i < 50; i++) { const a = r() * TAU, d = r() * (R0 + 2), x = Math.cos(a) * d, z = Math.sin(a) * d; if (pond(x, z) > 8) k.many(r.pick(['tree', 'tree2', 'tree_blossom', 'bush', 'tree_alien']), x, k.height(x, z) - 0.1, z, a, r.r(0.4, 0.7)); }
      k.put('pavilion', -7, k.height(-7, 4), 4, 0, 0.5);
    } else {
      k.height = () => 0;
      const big = s.def.set === 'hunt';
      if (L.crags) for (let i = 0; i < 9; i++) { const a = -PI / 2 + (i / 8 - 0.5) * 3.4, d = R0 + r.r(9, 16); crag(k, 'rock:#e0b890', Math.cos(a) * d, 0, Math.sin(a) * d, r.r(2, 4), r.r(3, 7), { top: r.r(0.5, 0.8), seg: 18, rows: 10 }); }
      spread(k, L.back, L.crags ? 14 : big ? 40 : 60, { r0: R0 + (big ? 4 : 3), r1: R0 + 24, s0: big ? 0.45 : 0.9, s1: big ? 0.75 : 1.5, ok: (x, z) => z < (big ? -R0 * 0.2 : R0 * 0.3) });
      spread(k, L.low, 130, { r0: R0 + 0.5, r1: R0 + 16, s0: 0.6, s1: big ? 1.0 : 1.3, clump: 0.35 });
      if (big) { k.put('stand', R0 + 4, gy, -6, -1.2, 1.1, { tint: '#7a1020' }); k.put('palanquin', -R0 - 4, gy, -4, 1.2, 1, { tint: '#7a1020' }); for (let i = 0; i < 9; i++) { const a = -PI * 0.95 + i * 0.35; k.put('fence', Math.cos(a) * (R0 + 1.5), 0, Math.sin(a) * (R0 + 1.5), -a - PI / 2, 1.1); } }
      if (s.def.set === 'woods') { k.put('house', 2, 0, -R0 - 9, 0.2, 1); k.lamp(2, 3, -R0 - 5, '#ffb060', 40, 14); glowPool(k, 2, 0.05, -R0 - 4, 8, 6, '#ffa050', 0.3); }
    }
    k.beforeBuild = () => {
      this.place = dress(k, { name: 'arena' + s.def.set, theme: DRESS[s.def.set] || 'wild', y: gy, r: R0 + 6, ring: [R0 + 0.5, R0 + 7], decalFrom: soft ? 0 : R0 + 0.5, clear: R0 + 0.5, open: true, decalK: 0.75,
        ground: soft ? () => 0 : null, groundKey: L.layers[0], wet: L.weather === 'rain', fire: !!L.hall, amount: L.sky ? 0 : this.st.q.clutter ?? 1 });
      this.place.ground = meanCol(L.layers[0]);
    };
    this.root.add(await k.build());
    if (this.dead) { k.dispose(); return this; }
    await this.st.setMood(L.mood, { ...(L.over || {}), dof: 0.45 });
    this.st.setExtent(R0 + 2, { shadow: R0 + 6, fog0: R0 + 6, fog1: R0 + (L.sky ? 60 : 34), depth: L.sky ? -20 : -4, dens: 0.08, bounds: R0 * 0.8, place: this.place, haze: 0.6, airK: 0.7 });
    this.st.setLamps(k.lamps);
    for (const f of k.fires) this.st.fx.flame(f.x, f.y, f.z, f.s);
    if (L.weather) this.st.weather(L.weather, 0.7);
    this.sync(s);
    return this;
  }
  buildSky() {
    // a faint lattice in the air marks the flight grid
    const P = [];
    for (let c = 0; c < this.g.n; c++) for (let i = 0; i < 6; i++) for (const j of [i, i + 1]) { const a = Math.PI / 6 + j * Math.PI / 3; P.push((this.g.x[c] + Math.cos(a)) * S, 0, (this.g.y[c] + Math.sin(a)) * S); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.lattice = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false })); this.root.add(this.lattice);
    this.tiles = new THREE.Group(); this.root.add(this.tiles);
    this.tileGeo = new THREE.CircleGeometry(S * 0.92, 6).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);
    this.tileMats = {};
  }
  pos(c, dy = 0) { return this.field.pos(c, new THREE.Vector3(), dy); }

  makeUnit(u) {
    const K = UNITS[u.kind], col = SIDE_COLS[u.side];
    let a, hgt = 2;
    const hold = u.kind === 'nicosar' ? 'sword' : (K.ab?.includes('shoot') || K.ab?.includes('wide') || K.ai === 'shoot') ? 'gun' : null;
    if (K.look) { a = new Actor(u.look || K.look, { hold, clip: u.kind === 'nicosar' || K.ai === 'chase' ? 'guard' : 'ready' }); a.root.scale.setScalar(1.15); hgt = a.height * 1.15; }
    else if (K.model === 'flere_case') { a = new Actor('flerecase'); hgt = 2.1; }
    else if (K.model === 'missile') {
      a = new Actor('missile', { hover: 1.6, s: 2.4, tint: col }); hgt = 2.3;
      if (u.kind === 'swarm') for (const d of [-1, 1]) { const m = model('missile', { tint: col }); m.position.set(d * 0.4, -0.1, -0.4); a.body.add(m); }
    } else if (K.model === 'plane') { a = new Actor('plane', { hover: 0.6, s: 0.3, tint: col }); hgt = 1.4; }
    else if (K.model === 'troshae') { a = new Actor('troshae', { s: 0.62 }); hgt = 1.6; }
    else { a = new Actor(K.model, { s: 1.4, tint: col }); hgt = a.height; }
    const p = this.pos(u.c); a.place(p.x, p.z, u.side === 0 ? Math.PI : Math.atan2(-p.x, -p.z), p.y);
    RING ||= new THREE.RingGeometry(0.72, 0.86, 40).rotateX(-Math.PI / 2); DISC ||= new THREE.CircleGeometry(0.8, 32).rotateX(-Math.PI / 2);
    const base = new THREE.Group(); base.position.copy(p);
    const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.8), transparent: true, opacity: 0.9, depthWrite: false }));
    const disc = new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ color: 0x000000, map: blob().material.map, transparent: true, opacity: 0.95, depthWrite: false }));
    ring.position.y = 0.05; disc.position.y = 0.04; ring.renderOrder = disc.renderOrder = 3; base.add(disc, ring);
    this.root.add(a.root, base);
    const v = { id: u.id, kind: u.kind, side: u.side, a, base, ring, disc, hgt, c: u.c, hp: u.hp, max: u.max, flash: 0, pin: new THREE.Vector3() };
    this.units.set(u.id, v); return v;
  }
  dropUnit(v) { v.a.dispose(); v.base.removeFromParent(); v.ring.material.dispose(); v.disc.material.dispose(); v.bubble?.material.dispose(); this.units.delete(v.id); }

  sync(s = this.s) {
    this.s = s; const seen = new Set();
    for (const u of s.u) {
      if (UNITS[u.kind].hidden || u.hp <= 0 || u.out) continue;
      seen.add(u.id);
      const v = this.units.get(u.id) || this.makeUnit(u), p = this.pos(u.c);
      v.c = u.c; v.hp = u.hp; v.a.stop(); v.a.place(p.x, p.z, v.a.yaw, p.y); v.a.root.visible = true; v.a.root.scale.setScalar(v.a.p ? 1.15 : 1);
      if (u.shield && !v.bubble) { BUBBLE ||= new THREE.SphereGeometry(1, 20, 14); v.bubble = new THREE.Mesh(BUBBLE, fieldMat('#60c0ff', 0.8)); v.bubble.scale.set(0.9, 1.2, 0.9); v.bubble.position.y = 1.1; v.base.add(v.bubble); }
      if (v.bubble) v.bubble.visible = !!u.shield;
    }
    for (const v of [...this.units.values()]) if (!seen.has(v.id)) this.dropUnit(v);
    const next = s.items.findIndex(i => !i.got);
    s.items.forEach((it, i) => {
      let m = this.items.get(i);
      if (it.got) { if (m) { m.removeFromParent(); m.material.dispose(); this.items.delete(i); } return; }
      if (!m) {
        GATE ||= new THREE.TorusGeometry(1.3, 0.1, 12, 48); GEM ||= new THREE.OctahedronGeometry(0.34).scale(1, 1.35, 1);
        // gilded gates and glowing crystal, solid enough to catch the light
        m = new THREE.Mesh(this.L.sky ? GATE : GEM, litMat('#ffd060', 1.2, { body: 1, rough: 0.22, metal: 0.8 }));
        m.material.transparent = !!this.L.sky; m.castShadow = !this.L.sky;
        this.field.pos(it.c, m.position, this.L.sky ? 0.7 : 1.1); this.root.add(m); this.items.set(i, m);
        if (this.L.sky) { const prev = s.items[i - 1] || { c: s.u[0].c }, q = this.pos(prev.c); m.rotation.y = Math.atan2(m.position.x - q.x, m.position.z - q.z); }
      }
      const on = !s.def.ordered || i === next; m.userData.on = on;
      m.material.color.set(on ? '#ffc850' : '#8090a0'); m.material.emissive.copy(m.material.color); m.material.emissiveIntensity = on ? 1.7 : 0.25; m.material.opacity = on ? 1 : 0.45;
    });
    for (let c = 0; c < this.g.n; c++) {
      const hot = s.t[c] === TT.FIRE || s.t[c] === TT.HAZARD;
      if (hot && !this.fires.has(c)) { const p = this.pos(c); this.fires.set(c, this.st.fx.flame(p.x, p.y, p.z, 0.6)); this.field.setBurn(c, 1); }
      if (!hot && this.fires.has(c)) { this.fires.get(c)(); this.fires.delete(c); this.field.setBurn(c, 0); }
    }
  }

  highlight(map) {
    if (this.tiles) {
      this.tiles.clear();
      for (const [c, k] of map) {
        const mat = this.tileMats[k] ||= new THREE.MeshBasicMaterial({ color: { [HL.MOVE]: 0x40c0ff, [HL.SELECT]: 0xffd060, [HL.PATH]: 0xffffff, [HL.GOAL]: 0x60ff90 }[k] || 0xff6040, transparent: true, opacity: k === HL.MOVE ? 0.3 : 0.55, depthWrite: false });
        const m = new THREE.Mesh(this.tileGeo, mat); this.field.pos(c, m.position, 0.02); this.tiles.add(m);
      }
      return;
    }
    this.field.clearHL(); for (const [c, k] of map) this.field.setHL(c, k);
  }
  hover(c) { if (!this.tiles && c !== this.field.hov) this.field.setHover(c); }
  pick(x, y) {
    const ray = this.st.ray(x, y); let best = -1, bd = 0.75;
    for (const v of this.units.values()) for (const f of [0.35, 0.7]) { const q = v.a.pos.clone(); q.y += v.hgt * f; const d = ray.distanceToPoint(q); if (d < bd) { bd = d; best = v.c; } }
    return best >= 0 ? best : this.field.pick(ray);
  }
  screen(c, dy = 0) { return this.st.project(this.pos(c, dy), {}); }

  // ------------------------------------------------------------------ animation
  anim(dur, fn) { return new Promise(res => { if (this.dead) return res(); this.anims.push({ t: 0, dur: Math.max(0.001, dur), fn, res }); }); }
  wait(t) { return this.anim(t, () => {}); }
  async play(evs, s) {
    this.busy = true; this.s = s;
    try {
      // items are announced before the walk that reached them
      const list = evs.slice();
      for (let i = 0; i < list.length; i++) if (list[i].e === 'move') { let j = i; while (j > 0 && list[j - 1].e === 'item') j--; if (j < i) list.splice(j, 0, list.splice(i, 1)[0]); }
      let group = [];
      const join = async () => { if (group.length) { await Promise.all(group); group = []; } };
      for (const e of list) {
        if (this.dead) return;
        if (e.e === 'strike' && e.miss) { group.push(this.event(e, s)); continue; }
        const v = this.units.get(e.id);
        if (e.e === 'move' && v && v.side !== 0 && !e.push) { group.push(this.event(e, s)); continue; }
        await join(); await this.event(e, s);
      }
      await join();
    } catch (err) { console.error(err); }
    if (!this.dead) this.sync(s);
    this.busy = false;
  }
  async walk(v, path, push) {
    const a = v.a, pts = path.map(c => this.pos(c));
    let len = 0, prev = a.pos; for (const p of pts) { len += prev.distanceTo(p); prev = p; }
    const dur = push ? 0.25 : Math.max(0.15, path.length * T.tacStepS * (a.p ? 1.3 : 0.8));
    if (a.p && !push) { a.p.play('run', 0.12); a.p.speed = 1.5; }
    const from = a.pos.clone(), seg = [from, ...pts], acc = [0];
    for (let i = 1; i < seg.length; i++) acc.push(acc[i - 1] + seg[i].distanceTo(seg[i - 1]));
    let lastStep = 0;
    await this.anim(dur, k => {
      const d = (push ? easeOut(k) : k) * len; let i = 1; while (i < seg.length - 1 && acc[i] < d) i++;
      const A0 = seg[i - 1], B = seg[i], u = (d - acc[i - 1]) / Math.max(1e-4, acc[i] - acc[i - 1]);
      a.pos.lerpVectors(A0, B, Math.min(1, u)); if (!push) a.face(a.pos.x + B.x - A0.x, a.pos.z + B.z - A0.z);
      v.moving = true;
      if (i !== lastStep) { lastStep = i; if (a.p) this.sound('foot', 0.8, a.pos); }
      if (v.kind === 'missile' || v.kind === 'swarm') this.st.fx.add.add(a.pos.x, a.pos.y + 1.6, a.pos.z, 0, 0, 0, 0.4, 0.25, 0.05, 4, 1.5, 0.4, 0.8, 0);
    });
    v.moving = false; v.c = path[path.length - 1];
    if (a.p && !push) { a.p.speed = 1; a.p.play(a.idle, 0.2); }
  }
  mid(v) { return v.a.pos.clone().setY(v.a.pos.y + (v.a.hover || v.hgt * 0.6)); }
  async event(e, s) {
    const fx = this.st.fx, v = this.units.get(e.id), up = (c, y = 2.4) => this.pos(c, y), who = q => { const u = q && U(s, q.id); return q ? u?.name || UNITS[q.kind].name : ''; };
    switch (e.e) {
      case 'move': if (v && e.path.length) await this.walk(v, e.path, e.push); break;
      case 'spawn': { const u = U(s, e.id); if (u && !this.units.has(u.id)) { const n = this.makeUnit(u), p = n.a.pos; fx.wave(p.x, p.y, p.z, 2, COL.red, 0.6); fx.smoke(p.x, p.y, p.z, 6, { size: 0.8 }); this.sound('warn', 0.4); } break; }
      case 'use': {
        if (!v) break; const A = ABIL[e.ab], to = this.pos(e.c, 1.2), tv = [...this.units.values()].find(q => q.c === e.c && q !== v);
        if (tv) { to.copy(this.mid(tv)); v.a.face(to.x, to.z); }
        const from = this.mid(v);
        if (e.ab === 'shoot' || e.ab === 'wide') {
          v.a.act('shoot'); await this.wait(0.1);
          const energy = v.kind === 'suited' || v.kind === 'yay', aim = e.ab === 'wide' ? this.pos(e.c).add(new THREE.Vector3(rnd(-1.5, 1.5), 0, rnd(1, 1.8))) : to;
          fx.glow(from.x, from.y + 0.2, from.z, energy ? COL.red : COL.gold, 0.8, 0.12, 0.8 * fx.flashK, 5);
          if (energy) fx.streak(from, aim, COL.red, 0.12, 0.25); else fx.dart(from, aim, COL.gold, 0.08, 0.15);
          this.sound(energy ? 'shoot' : 'gun', 0.8, from);
          if (e.ab === 'wide') { fx.smoke(aim.x, aim.y, aim.z, 8, { size: 0.7 }); fx.debris(aim.x, aim.y, aim.z, 10); }
          await this.wait(0.18);
        } else if (e.ab === 'zap') { v.a.act(); fx.bolt(from, to, COL.cyan, { life: 0.4, w: 0.08 }); this.sound('zap'); this.float(up(e.c), `${who(tv) || 'Target'} stunned`, 'good'); await this.wait(0.3); }
        else if (e.ab === 'shove') { v.a.act('punch'); this.sound('attack'); await this.wait(0.2); fx.sparks(to.x, to.y, to.z, COL.white, 10, 4); this.sound('hit', 0.7); }
        else if (e.ab === 'topple') { v.a.act('punch'); fx.dart(from, to, COL.gold, 0.2, 0.3, 1.5); this.sound('attack'); await this.wait(0.3); fx.debris(to.x, to.y, to.z, 14); this.sound('take', 0.7); this.float(up(e.c), `${who(tv) || 'Target'} staggered`, 'good'); }
        else {
          const p = v.a.pos, col = e.ab === 'shield' || e.ab === 'focus' ? COL.cyan : e.ab === 'forage' ? COL.life : COL.air, q = tv ? tv.a.pos : p;
          fx.wave(q.x, q.y, q.z, 1.8, col, 0.5); fx.motes(q.x, q.y, q.z, col, 18, 0.7, 2.2, 0.8);
          this.sound(A.cd && (e.ab === 'dash' || e.ab === 'boost' || e.ab === 'roll') ? 'dash' : 'shield', 0.8);
          if (e.ab === 'roll') this.anim(0.6, k => { v.a.body.rotation.z = k * TAU; });
          if (e.ab === 'focus' || e.ab === 'forage') { v.hp = Math.min(v.max, v.hp + 2); this.float(up(e.c), `${who(v)} recovers 2`, 'good'); }
          await this.wait(0.2);
        }
        break;
      }
      case 'miss': this.float(up(e.c, 2.2), 'A clean miss', 'good'); this.sound('pickup', 0.6); if (v) v.a.act(); await this.wait(0.3); break;
      case 'strike': {
        const K = UNITS[e.kind], to = this.pos(e.c, 0.2);
        if (K.ai === 'storm') {
          if (K.burn) { fx.fire(to.x, to.y, to.z, 1.4, 8); fx.burst(to.x, to.y + 0.4, to.z, COL.ember, 6, 3, 0.12, 0.8, -1); this.sound('fire', 0.35); }
          else if (this.s.def.set === 'woods') { if (!e.miss || R() < 0.25) { fx.bolt(to.clone().setY(14), to, COL.storm, { life: 0.3, w: 0.12, j: 1 }); this.sound('thunder', 0.4); } fx.debris(to.x, to.y, to.z, 8, 4, [0.3, 0.22, 0.15], 0.1); fx.smoke(to.x, to.y, to.z, 3, { size: 0.8 }); this.sound('earth', 0.25); }
          else { fx.smoke(to.x, to.y, to.z, 4, { size: 1, sp: 3, col: [0.6, 0.65, 0.7], a: 0.3 }); fx.burst(to.x, to.y + 0.5, to.z, COL.air, 4, 3, 0.1); this.sound('air', 0.3); }
          await this.wait(e.miss ? 0.25 : 0.2); break;
        }
        if (!v) break;
        const from = this.mid(v); v.a.face(to.x, to.z);
        if (e.miss && K.ai !== 'strike') { if (K.ai === 'shoot' && R() < 0.5) fx.dart(from, to, COL.fire, 0.06, 0.15); break; }
        if (K.ai === 'strike') { fx.dart(from, to, COL.red, 0.14, 0.2, 0.8); await this.wait(0.2); fx.explode(to.x, to.y, to.z, e.miss ? 0.7 : 1.2); this.sound('boom', e.miss ? 0.3 : 0.7, to); if (!e.miss) this.st.shake(0.35); }
        else if (K.ai === 'shoot' || K.ai === 'patrol') { v.a.act(K.ai === 'shoot' ? 'shoot' : 'call'); fx.glow(from.x, from.y, from.z, COL.gold, 0.7, 0.1, 0.7 * fx.flashK, 5); fx.dart(from, to.clone().setY(to.y + 1.1), K.ai === 'patrol' ? COL.gold : COL.fire, 0.08, 0.15); this.sound(K.ai === 'patrol' ? 'warn' : 'gun', 0.6, from); await this.wait(0.18); }
        else {
          v.a.act(e.kind === 'nicosar' ? 'slash' : 'punch'); this.sound(e.kind === 'nicosar' ? 'sword' : 'attack', 0.8);
          const a0 = v.a.pos.clone(), dir = to.clone().sub(a0).setY(0); const far = dir.length() > 3;
          await this.anim(0.16, k => v.a.pos.lerpVectors(a0, to, (far ? 0.7 : 0.4) * k).setY(a0.y));
          if (!e.graze) { fx.wave(to.x, to.y - 0.2, to.z, 2, COL.red, 0.4); this.st.shake(0.35); }
          this.anim(0.2, k => v.a.pos.lerpVectors(a0, to, (far ? 0.7 : 0.4) * (1 - k)).setY(a0.y));
        }
        break;
      }
      case 'hurt': if (v) {
        v.hp = Math.max(0, v.hp - e.n); v.flash = 1; const m = this.mid(v);
        fx.sparks(m.x, m.y, m.z, v.side ? COL.gold : COL.red, 12, 5); v.a.act('hit'); this.sound(v.side ? 'hit' : 'hurt', 0.8, m);
        this.float(up(e.c), `${who(v)} −${e.n}`, v.side ? 'win' : 'lose');
        if (FEEL.hitStop) this.stop = T.hitStopS; if (!v.side) this.st.shake(T.shakeHit);
        await this.wait(T.tacGapS + 0.1);
      } break;
      case 'block': if (v) { const m = this.mid(v); fx.wave(m.x, v.a.pos.y, m.z, 1.5, COL.cyan, 0.4); fx.sparks(m.x, m.y, m.z, COL.cyan, 10, 4); this.sound('block', 0.7); this.float(up(e.c), `${who(v)} blocks`, 'tie'); if (v.bubble) v.bubble.visible = false; await this.wait(0.15); } break;
      case 'down': if (v) {
        const m = this.mid(v); v.base.visible = false;
        if (v.a.p) { v.a.act('die', true); this.sound('hurt'); await this.wait(0.6); if (v.side) { const p = v.a.pos; fx.smoke(p.x, p.y, p.z, 6, { size: 0.8 }); this.dropUnit(v); } }
        else { fx.explode(m.x, m.y - 0.5, m.z, 1.3); fx.debris(m.x, m.y, m.z, 16, 5, [0.5, 0.5, 0.5], 0.1); this.sound('boom', 0.7, m); this.st.shake(0.3); this.dropUnit(v); await this.wait(0.25); }
      } break;
      case 'item': { const p = this.pos(e.c); fx.motes(p.x, p.y, p.z, COL.gold, 30, 0.8, 2.5); fx.wave(p.x, p.y, p.z, 2.2, COL.gold, 0.6); this.sound('pickup', 0.8, p, 1 + e.n * 0.06); this.float(up(e.c), e.label, 'good'); this.o.onItem?.(e); for (const [i, m] of this.items) if (s.items[i].c === e.c && s.items[i].got) { m.visible = false; } await this.wait(0.15); break; }
      case 'exit': if (v) { const p = v.a.pos; fx.pillar(p.x, p.y, p.z, COL.life, 6, 0.8, 0.8); this.sound('convert', 0.7); await this.wait(0.3); this.dropUnit(v); } break;
      case 'note': this.float(up(e.c), e.text, 'lose'); break;
    }
  }

  update(dt) {
    this.time += dt; let adt = dt * this.speed;
    if (this.stop > 0) { this.stop -= dt; adt = 0; }
    const list = this.anims; this.anims = [];
    for (const a of list) { a.t += adt; const u = Math.min(1, a.t / a.dur); a.fn(u); if (u >= 1) a.res(); else this.anims.push(a); }
    for (const v of this.units.values()) {
      if (v.moving && !v.a.p) { // drive the gait without the actor's own pathing
        v.a.gait = (v.a.gait || 0) + adt * 14;
        for (let i = 1; i <= (v.a.legs || 0); i++) { const p = v.a.parts[i]; if (p) p.rotation.x = Math.sin(v.a.gait + ((i + ((i - 1) >> 1)) % 2) * Math.PI) * 0.5; }
        const legs = v.a.legs; v.a.legs = 0; v.a.update(adt); v.a.legs = legs;
      } else v.a.update(this.busy ? adt : dt);
      v.base.position.copy(v.a.pos);
      v.pin.copy(v.a.pos); v.pin.y += v.hgt + 0.35;
      const sel = v.id === this.sel; v.ring.scale.setScalar(sel ? 1.15 + Math.sin(this.time * 5) * 0.06 : 1); v.ring.material.opacity = v.spent ? 0.35 : 0.95;
      if (v.flash > 0) { v.flash = Math.max(0, v.flash - dt * 4); v.a.flash(v.flash * (0.3 + 0.7 * this.st.opts.flash)); }
      if (this.L.sky && v.a.body && !this.busy) v.a.body.rotation.z = Math.sin(this.time * 1.5 + v.id) * 0.08;
    }
    for (const [i, m] of this.items) { if (!this.L.sky) { m.rotation.y = this.time * 1.5 + i; m.position.y = this.field.cells[this.s.items[i].c].top + 1.1 + Math.sin(this.time * 2 + i) * 0.12; } else m.scale.setScalar(m.userData.on ? 1 + Math.sin(this.time * 4) * 0.06 : 0.8); }
  }
  dispose() {
    this.dead = true; for (const a of this.anims) a.res(); this.anims = [];
    for (const v of [...this.units.values()]) this.dropUnit(v);
    for (const m of this.items.values()) m.material.dispose();
    for (const f of this.fires.values()) f();
    if (this.lattice) { this.lattice.geometry.dispose(); this.lattice.material.dispose(); this.tileGeo.dispose(); for (const k in this.tileMats) this.tileMats[k].dispose(); }
    this.field?.dispose(); this.kit?.dispose(); this.root.removeFromParent();
  }
}
export { HL };
