// Solomon's temple, the hub. Court at +z, the oracle at -z.
import { Sim, inp, walk, steer, collide, orbit, jumper, jumpStep, goTo, dress } from './sim.js';
import { T } from './tuning.js';
import { clamp, damp, dist, yawTo, wrap, fbm, smooth } from './util.js';
import { CATS, byId } from './catalog.js';

const PI = Math.PI;
export const HALL = { w: 9, front: 14, veil: -22, back: -40, h: 13 };
export const CAT_COLORS = { action: '#ff5a40', speed: '#40c0ff', explore: '#60e080', arcade: '#ffc040', physics: '#b080ff', board: '#ff80c0', apps: '#e0e0e0', egypt: '#ffa040' };

// where each station stands: [target, x, z, facing]
const GATES = [['action', -24, 26, PI / 2], ['speed', -24, 36, PI / 2], ['explore', -24, 46, PI / 2], ['arcade', -24, 56, PI / 2], ['physics', 24, 26, -PI / 2], ['board', 24, 36, -PI / 2], ['apps', 24, 46, -PI / 2], ['egypt', 24, 56, -PI / 2]];

export class Hub extends Sim {
  constructor(o = {}) {
    super(o); const { w, front, veil, back, h } = HALL;
    const ground = (x, z) => { const d = Math.max(Math.abs(x) - 60, Math.abs(z - 10) - 90); return d < 0 ? -.05 : -.05 + smooth(d / 300) * (fbm(x * .004, z * .004, 4, 11) * 160 - 20) - smooth(d / 40) * 6; };
    this.world = { env: 'golden', set: 'temple', people: true, shadow: 45, weather: 'motes', ground: { h: ground, kind: 'dry', size: 1600 }, envOver: { az: 125, el: 16, look: { fog: [.0016, .02, 0, 2000], exp: 1.05, shaft: .4 } }, lamps: [], minLamps: 3 };
    this.obs = []; this.walls = []; this.stations = [];
    const stone = { o: { color: 0xfff0d8, gain: 1.2, macro: true } }, cedar = { o: { color: 0xc8a080, desat: .35 } }, gold = { metal: 1, rough: .32 };
    const wall = (x, y, z, W, H, D, mat = 'ashlar', opt = stone, solid = true) => { this.box(x, y, z, W, H, D, mat, opt); if (solid) this.walls.push([x - W / 2, x + W / 2, z - D / 2, z + D / 2]); };
    const put = (m, x, z, r = 0, opt = {}) => { this.prop(m, x, z, { y: 0, ...opt }); if (r) this.obs.push({ x, z, r }); };
    const lamp = (x, y, z, I = 40, d = 22, c = 0xffb060) => this.world.lamps.push({ x, y, z, I, d, c });

    // ---- floors
    this.box(0, -.5, 10, 64, 1, 116, 'cobble', { o: { color: 0xfff0dc, gain: 1.25, macro: true }, noShadow: true });
    this.box(0, .01, (front + back) / 2, w * 2, .04, front - back, 'marble', { o: { color: 0xc8b098, rough: .3 }, noShadow: true });
    for (const s of [-1, 1]) this.box(s * 1.55, .04, (front + veil) / 2, .1, .02, front - veil, '#d8a840', { ...gold, noShadow: true });

    // ---- shell of the house
    const len = front - back, mid = (front + back) / 2;
    for (const s of [-1, 1]) {
      wall(s * (w + 1), h / 2 + 1, mid, 2, h + 2, len + 4);
      this.box(s * (w - .05), h / 2, mid, .1, h, len, 'cedar', cedar);
      wall(s * (w + 4), 4, mid - 2, 4, 8, len - 6); // side chambers
      this.box(s * (w + 4), 8.2, mid - 2, 4.6, .4, len - 5.4, 'ashlar', stone);
    }
    wall(0, h / 2 + 1, back - 1, w * 2 + 4, h + 2, 2); this.box(0, h / 2, back + .05, w * 2, h, .1, '#b8862e', { metal: 1, rough: .4 });
    this.box(0, h + .5, mid, w * 2 + 4, 1, len + 4, 'cedar', { o: { color: 0x8a6038 } });
    for (let z = back + 3; z < front; z += 4) this.box(0, h - .3, z, w * 2, .6, .5, '#c8963a', gold);
    // porch and facade
    for (const s of [-1, 1]) { wall(s * 6.5, 11, front + 1, 7, 22, 3); this.box(s * 6.5, 6.5, front - .55, 5, 13, .1, 'cedar', cedar); wall(s * 9.5, 11, front + 5, 2.5, 22, 8); }
    this.box(0, 16, front + 1, 6, 12, 3, 'ashlar', stone); this.box(0, 20, front + 5, 21.5, 4, 8, 'ashlar', stone);
    this.box(0, 22.4, front + 4.5, 23, .8, 10, '#c8963a', gold); this.box(0, 18, front + 9.05, 21.5, .5, .3, '#c8963a', gold);
    this.box(0, 10.3, front + 2.6, 7, .6, .4, '#c8963a', gold);
    for (let i = 0; i < 3; i++) this.box(0, .06 - i * .02, front + 10 + i, 22 + i * 2, .1, 1, 'marble', { noShadow: true });
    this.prop('door', -3, front + .2, { y: 0, ry: 1.35, sy: 1.6 }); this.prop('door', 3, front + .2, { y: 0, ry: PI - 1.35, sy: 1.6 });
    put('pillar', -6, front + 12, 1.6, { s: 1.15 }); put('pillar', 6, front + 12, 1.6, { s: 1.15 });
    this.add({ m: 'scales', x: 0, y: 15, z: front + 4, s: 1.8, spin: 1 });

    // ---- interior
    for (const s of [-1, 1]) {
      for (let z = back + 2.5; z < front - 1; z += 3.9) this.prop('panel', s * (w - .15), z, { y: .6, ry: -s * PI / 2, noShadow: true });
      for (let z = veil + 3; z < front; z += 7.8) put('column', s * (w - 1), z, .7);
      this.box(s * (w - .2), 4.9, mid, .3, .35, len, '#c8963a', gold);
    }
    for (let x = -6; x <= 6; x += 4) this.prop('panel', x, back + .15, { y: 5.5, noShadow: true });
    // partition before the oracle
    for (const s of [-1, 1]) { wall(s * 6.75, h / 2, veil, 4.5, h, .6, '#a87a2a', { metal: 1, rough: .45 }); this.prop('veil', s > 0 ? 2.9 : -4.6, veil + .5, { y: 0, sx: .42, sy: 1.1 }); }
    this.box(0, 11, veil, 9, 4, .6, '#a87a2a', { metal: 1, rough: .45 });
    this.prop('chain', -2.2, veil + .8, { y: 8.6, s: .75 }); this.prop('chain', 2.2, veil + .8, { y: 8.6, s: .75 });
    // the oracle
    this.box(0, .2, -33, 8, .4, 5, 'marble'); this.box(0, .5, -33, 6, .2, 3.6, '#c8963a', gold);
    put('ark', 0, -33, 0, { y: .6, s: 1.2 }); this.obs.push({ x: -1, z: -33, r: 1.6 }, { x: 1, z: -33, r: 1.6 });
    put('cherub', -4.3, -36.5, 1.2, { s: 1.05, ry: .12 }); put('cherub', 4.3, -36.5, 1.2, { s: 1.05, ry: -.12 });
    this.glory = this.add({ x: 0, y: 3.6, z: -33, halo: { c: '#ffd890', s: 7, k: .6 }, emit: { k: 'magic', s: 3, rate: 14, y: -2 } });
    lamp(0, 7, -28, 45, 26, 0xffc070);
    this.station('oracle', 0, -29.5, { label: 'The Oracle', y: 5.2, lz: -33 });

    // the computer
    put('desk', 0, -6, 0, { s: 1.25 }); this.obs.push({ x: -.6, z: -6, r: 1 }, { x: .6, z: -6, r: 1 });
    this.prop('crt', 0, -6.2, { y: 1.125, s: 1.5 }); this.prop('keyboard', 0, -5.55, { y: 1.125, s: 1.4 });
    this.screen = { x: 0, y: 1.125 + .42 * 1.5, z: -6.2 + .14 * 1.5 + .01, w: .96, h: .72 };
    put('pc', 3.2, -6.6, 1.1, { s: 1.2, ry: -.5 });
    lamp(0, 5, -3, 60, 22, 0xffd8a0);
    this.station('shell', 0, -4.2, { label: 'HolyC Shell', y: 3.2, lz: -6 });

    // furnishings of the holy place
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { if (i === 1) continue; const z = -15.5 + i * 10.5; put('menorah', s * 5.6, z, .6, { s: 1.5, ry: PI / 2 }); this.add({ x: s * 5.6, y: 2.95, z, halo: { c: '#ffb050', s: 3.2, k: .8 } }); }
    lamp(-4, 4, -14, 45, 20); lamp(4, 4, 7, 45, 20);
    put('incense', -4.4, -20.3, .5, { s: 1.3 }); this.add({ x: -4.4, y: 1.8, z: -20.3, emit: { k: 'smoke', s: .25, rate: 5, dark: .5 } });
    put('table', 4.6, -20.3, .8, { s: 1.3 });

    const side = (id, s, z, build, label) => { const x = s * 6.3; build(x, z, -s * PI / 2); this.station(id, x - s * 2, z, { label: label || byId[id].title, y: 3.3, lx: x }); };
    side('library', -1, -10, (x, z, r) => { put('lectern', x, z, .7, { s: 1.5, ry: r }); put('tablets', x + .2, z - 1.8, .5, { s: 1.6, ry: r }); });
    side('jukebox', 1, -11, (x, z, r) => { put('plinth', x, z, .8); put('harp', x, z, 0, { y: 1.1, s: 1.2, ry: r + .6 }); });
    side('psalmody', 1, 1, (x, z, r) => { put('plinth', x, z, .8); for (let i = 0; i < 7; i++) this.add({ m: 'pkey', x: x - .1, y: 1.1, z: z - .6 + i * .2, sx: .18, sy: .3, sz: .2, ry: r, tint: '#f0e8d0', key: i }); });
    side('demos', -1, 1, (x, z) => { put('plinth', x, z, .8); this.demoCube = this.add({ m: 'cube', x, y: 1.8, z, s: .7, tint: '#4080ff' }); this.add({ x, y: 2.1, z, halo: { c: '#4080ff', s: 2.5, k: .8 } }); });
    side('files', -1, 10, (x, z, r) => { put('desk', x + .6, z, 1, { ry: r }); for (let i = 0; i < 4; i++) this.prop('scroll', x + .6, z - .7 + i * .45, { y: .93 + (i % 2) * .05, ry: r + i * .3 }); });

    // ---- court
    for (const s of [-1, 1]) { wall(s * 30, 3, 12, 2, 6, 112); this.box(s * 30, 6.2, 12, 2.6, .4, 112, 'ashlar', stone); for (let z = -40; z <= 66; z += 8) this.box(s * 28.8, 3, z, .8, 6, 1.2, 'ashlar', stone); }
    wall(0, 3, -44, 62, 6, 2); for (const s of [-1, 1]) wall(s * 18, 3, 68, 24, 6, 2);
    this.box(0, 7, 68, 14, 2, 2.5, 'ashlar', stone); this.walls.push([-6, 6, 67.5, 70]);
    put('altar', -11, 44, 0); this.walls.push([-14, -8, 41, 47]);
    this.fire = this.add({ x: -11, y: 3.3, z: 44, emit: { k: 'burn', s: 1.8, rate: 22, wisp: .15 }, halo: { c: '#ff8030', s: 7, k: .5, y: 1 } });
    lamp(-11, 6, 44, 120, 30, 0xff9040);
    this.station('offering', -11, 39.6, { label: 'Altar of Offerings', y: 6.5, lz: 44, r: 4.5 });
    put('sea', 12, 44, 4); this.station('sea', 12, 39, { label: 'The Molten Sea', y: 5.6, lz: 44, r: 3.5, lore: 'sea' });
    for (const s of [-1, 1]) { put('laver', s * 15, 30, 1.2); put('brazier', s * 4, 34, .5); put('brazier', s * 4, 56, .5); for (const z of [34, 56]) this.add({ x: s * 4, y: 1.25, z, emit: { k: 'fire', s: .6, rate: 14 } }); }
    this.station('pillars', -6, front + 14.2, { label: 'Jachin & Boaz', y: 4, lz: front + 12, r: 2.2, lore: 'pillars', quiet: true });

    this.gates = [];
    for (const [id, x, z, r] of GATES) {
      const c = CAT_COLORS[id], cat = CATS.find(q => q[0] === id);
      this.prop('portal', x, z, { y: 0, ry: r, tint: c }); this.obs.push({ x, z: z - 1.8, r: .7 }, { x, z: z + 1.8, r: .7 });
      this.gates.push({ id, x, z, r, c });
      this.add({ x, y: .5, z, emit: { k: 'magic', s: 2.5, rate: 6, c, ps: 1.5 } });
      const emblem = { action: 'tank', speed: 'racer', explore: 'horse', arcade: 'basketball', physics: 'rocket', board: 'kingpiece', apps: 'tablets', egypt: 'calf' }[id];
      const sc = { tank: .28, racer: .5, horse: .8, basketball: 5, rocket: .28, kingpiece: 1.3, tablets: 1.6, calf: .8 }[emblem];
      this.add({ m: emblem, x: x - Math.sign(x) * .2, y: id === 'arcade' ? 2.2 : 1.2, z, s: sc, emblem: true, ey: id === 'arcade' ? 2.2 : 1.2, amp: 0 });
      this.station(id === 'egypt' ? 'egypt' : 'cat:' + id, x - Math.sign(x) * 2.2, z, { label: cat[1], y: 6.8, lx: x, r: 3 });
    }
    for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = -36 + (i >> 1) * 12; put(i % 3 ? 'palm' : 'olive', s * 22, z, .6, { ry: i * 2, s: 1.1 }); }
    for (const [x, z] of [[-18, 63], [18, 63], [-9, 62], [9, 62], [-19, 20], [19, 20]]) put('olive', x, z, .5, { ry: x, s: 1.2 });
    dress(this, ['olive', 'palm', 'pine', 'pinefar', 'bush'], 200, 75, 260, { cz: 10, s0: 1.2, s1: 2.2, avoid: (x, z) => Math.abs(x) < 36 && z > -50 && z < 75 });
    for (const p of this.props) if (p.lod) p.noShadow = true;

    // seals earned appear as lamps along the processional way
    this.seals = [];
    for (let i = 0; i < 50; i++) { const s = i % 2 ? 1 : -1, k = i >> 1; this.seals.push(this.add({ m: 'gloworb', x: s * 1.9, y: .12, z: 12 - k * 1.3, s: .16, tint: '#ffc860', hide: true, noShadow: true })); }

    // inhabitants
    this.folk = [];
    const looks = ['priest', 'pilgrim', 'woman', 'elder', 'woman2', 'pilgrim2', 'priest', 'woman'];
    looks.forEach((p, i) => { const inside = i < 2, x = this.r.sym(inside ? 3 : 16), z = inside ? this.r.range(-14, 8) : this.r.range(30, 62); this.folk.push(this.add({ p, x, z, ry: this.r() * 6, lo: true, inside, wait: this.r() * 4, goal: { x, z }, idle: i % 2 ? 'idle2' : 'idle3' })); });
    this.doves = Array.from({ length: 7 }, (_, i) => this.add({ m: 'dove', a: i, r: 14 + i * 2, y: 16 + i, s: 2, spin: 12, ph: i }));

    const at = o.at || { x: 0, z: 36 };
    this.me = this.add({ p: 'pilgrim', tint: '#3a6a8a', x: at.x, z: at.z, ry: at.ry ?? PI });
    this.j = jumper(); this.camYaw = at.ry ?? PI;
    this.cam = { mode: 'follow', e: this.me, yaw: this.camYaw, dist: 5.5, pitch: .2, h: 1.7, ahead: T.camLookAheadM, fov: 58, clamp: v => this.clampCam(v) };
    this.ctl = { stick: true, a: 'Enter', b: 'Jump', look: true }; this.peer = { p: 'pilgrim2' }; this.wave = 0;
  }
  station(id, x, z, o) { const s = { id, x, z, r: T.interactM, lx: x, lz: z, y: 3, ...o }; this.stations.push(s); return s; }
  inside(x, z) { return Math.abs(x) < HALL.w && z < HALL.front + 2 && z > HALL.back; }
  clampCam(v) {
    const m = this.me;
    if (this.inside(m.x, m.z)) { v.x = clamp(v.x, -HALL.w + .6, HALL.w - .6); v.y = Math.min(v.y, HALL.h - 1); v.z = Math.max(v.z, HALL.back + .6); if (v.z > HALL.front - .5 && Math.abs(v.x) > 2.6) { if (m.z < HALL.front) v.z = HALL.front - .5; } if ((m.z < HALL.veil) !== (v.z < HALL.veil) && Math.abs(v.x) > 4) v.x = clamp(v.x, -4, 4); }
    else { v.x = clamp(v.x, -28.5, 28.5); v.z = clamp(v.z, -42.5, 66.5); }
  }
  setSeals(n) { this.seals.forEach((s, i) => s.hide = i >= n); }
  setOffering(k) { this.fire.emit.s = 1.8 + k * 3; this.fire.emit.rate = 22 + k * 30; this.fire.halo.s = 7 + k * 10; }
  place(id) { const s = this.stations.find(q => q.id === id); if (!s) return; const a = Math.atan2(s.lx - s.x, s.lz - s.z); Object.assign(this.me, { x: s.x - Math.sin(a) * .5, z: s.z - Math.cos(a) * .5, ry: a, vx: 0, vz: 0 }); this.camYaw = a; this.cam.yaw = a; this.cam.cut = (this.cam.cut || 0) + 1; }
  blocked(e, r = .4) { for (const [x0, x1, z0, z1] of this.walls) { const cx = clamp(e.x, x0, x1), cz = clamp(e.z, z0, z1), dx = e.x - cx, dz = e.z - cz, d = Math.hypot(dx, dz); if (d < r) { if (d > 1e-5) { e.x = cx + dx / d * r; e.z = cz + dz / d * r; } else e.z = z1 + r; } } collide(e, this.obs, r); }
  step(dt, I) {
    const m = this.me;
    if (!this.frozen) {
      const yaw = orbit(this, I, dt);
      walk(m, dt, I, { speed: I.c ? T.runMps * 1.3 : T.runMps, camYaw: yaw }); this.blocked(m);
      if (jumpStep(this.j, m, dt, I.pb, I.b)) { this.sfx('jump', .5); this.fx('dust', m.x, 0, m.z, { n: 3, s: .5 }); }
      if (this.j.landed) { this.fx('dust', m.x, 0, m.z, { n: 4, s: .5 }); this.sfx('land', .4); }
      m.clip = this.j.ground ? undefined : 'jump'; m.ct = this.j.ground ? undefined : .35;
      this.stepT = (this.stepT || 0) + m.speed * dt; if (this.stepT > 2.2) { this.stepT = 0; this.sfx('step', .25); }
    } else { m.speed = 0; m.vx = m.vz = 0; }
    if (I.key === 'g' || I.cmd === 'wave') { this.wave = 2; this.fx('wave', 0, 0, 0); }
    this.wave -= dt; m.over = this.wave > 0 ? 'wave' : undefined;
    // nearest station
    let best = null, bd = 1e9;
    for (const s of this.stations) { const d = dist(s, m); if (d < s.r && d < bd) { bd = d; best = s; } if (!this.frozen && (d < 26 || s.id === this.goal) && (!s.quiet || d < 6)) this.tag(s.label, s.lx, s.y, s.lz, s.id === this.goal ? 'goal' : s === this.near ? 'near' : d > 14 ? 'far' : ''); }
    this.near = best; this.prompt = best && !this.frozen ? best.label : ''; this.ctl.a = best ? 'Enter' : '';
    if (I.pa && !this.frozen) { if (best) { this.sfx('confirm'); this.fx('open', 0, 0, 0, { id: best.id }); } else this.sfx('no', .4); }
    const g = this.goal && this.stations.find(s => s.id === this.goal);
    if (g && !this.frozen) { this.circle(g.x, .1, g.z, 1 + Math.sin(this.t * 3) * .15, '#ffc860', .06); const d = dist(g, m); if (d > 5) { const wp = this.route(m, g), a = yawTo(m, wp); for (let i = 0; i < 3; i++) { const k = 1.5 + ((this.t * 1.5 + i / 3) % 1) * 3, x = m.x + Math.sin(a) * k, z = m.z + Math.cos(a) * k; this.line([x - Math.cos(a) * .3 - Math.sin(a) * .3, .1, z + Math.sin(a) * .3 - Math.cos(a) * .3], [x, .1, z], '#ffc860', .05); this.line([x + Math.cos(a) * .3 - Math.sin(a) * .3, .1, z - Math.sin(a) * .3 - Math.cos(a) * .3], [x, .1, z], '#ffc860', .05); } } }
    this.animate(dt);
  }
  /** next waypoint through the doors */
  route(a, b) {
    const w = this.door(a, b);
    // step around the computer desk
    if (Math.abs(a.x) < 9 && a.z < HALL.front && (a.z + 6) * (w.z + 6) < 0 && Math.abs(a.x + (w.x - a.x) * (-6 - a.z) / (w.z - a.z)) < 2.8 && Math.abs(a.x) < 2.6) return { x: -3, z: a.z + Math.sign(w.z - a.z) * .5 };
    if (Math.abs(a.x) < 9 && a.z < HALL.front && (a.z + 6) * (w.z + 6) < 0 && Math.abs(a.z + 6) < 4 && a.x < 0) return { x: -3, z: -6 + Math.sign(w.z - a.z) * 4.5 };
    return w;
  }
  door(a, b) {
    const ia = a.z < HALL.front + 1 && Math.abs(a.x) < HALL.w, ib = b.z < HALL.front;
    if (ia !== ib) { const door = { x: 0, z: ia ? HALL.front - 1 : HALL.front + 4 }; if (Math.abs(a.x) > 1.5 && !(Math.abs(a.z - door.z) < 1)) return ia ? { x: 0, z: Math.min(a.z, HALL.front - 2) + (a.z > 8 ? 0 : 6) } : (a.z < HALL.front + 9 && Math.abs(a.x) > 8 ? { x: Math.sign(a.x) * 17, z: HALL.front + 11 } : door); return { x: 0, z: ia ? HALL.front + 6 : HALL.front - 3 }; }
    if (!ia && a.z < HALL.front + 9) return { x: Math.sign(a.x || 1) * 17, z: HALL.front + 11 };
    return b;
  }
  animate(dt) {
    const t = this.t;
    for (const e of this.ents) { if (e.emblem) { e.ry = t * .8; e.y = e.ey + Math.sin(t * 1.5 + e.z) * .15; } if (e.key !== undefined) e.y = 1.1 + Math.max(0, Math.sin(t * 4 - e.key)) * .08; }
    this.demoCube.ry = t; this.demoCube.rx = t * .7; this.glory.halo.s = 6 + Math.sin(t * 1.3) + (this.gloryK || 0) * 8; this.gloryK = damp(this.gloryK || 0, 0, 1.5, dt);
    for (const d of this.doves) { d.a += dt * .25; d.x = Math.sin(d.a) * d.r; d.z = 40 + Math.cos(d.a) * d.r; d.ry = d.a + PI / 2; d.rz = -.3; }
    for (const f of this.folk) {
      if ((f.wait -= dt) < 0) { f.wait = this.r.range(6, 14); f.goal = f.inside ? { x: this.r.sign() * this.r.range(2, 3.5), z: this.r.range(-16, 10) } : { x: this.r.sym(18), z: this.r.range(30, 62) }; }
      goTo(f, f.goal, 1.3, dt, .3); this.blocked(f);
      const d = dist(f, this.me); f.look = d < 5 ? clamp(wrap(yawTo(f, this.me) - f.ry), -1.1, 1.1) : 0;
    }
  }
  idle(dt) { this.animate(dt); }
  bot() {
    const g = this.stations.find(s => s.id === (this.goal || 'shell')); if (!g) return inp();
    if (dist(g, this.me) < g.r * .7) return inp({ pa: !this.o.noEnter });
    return inp(steer(this.me, this.route(this.me, g), this.camYaw, 0));
  }
}
