// Background people: reduced outfits skinned on the GPU from baked motion capture, one draw per outfit.
import * as THREE from '../gfx/three.js';
import { Fn, float, ivec2, vec2, vec3, vec4, texture, uv, attribute, varying, mix, max, min, abs, dot, floor, fract, exp2, step, normalize, sin, cos,
  positionGeometry, normalGeometry, positionPrevious, normalLocal, normalWorldGeometry, faceDirection } from '../vendor/three.tsl.js';
import { INV_PI, ggx } from '../gfx/common.js';
import { unpack } from './pack.js';
import { attr, lodIndex, useLod, freeShared } from './base.js';
import { kitJoints } from './skeleton.js';
import { params } from './shade.js';
import { CROWD as T, ACT } from './tuning.js';
import { rng, clamp, hash } from './kit/core/util.js';
import { Pose, Skel, B, MASKS } from './kit/anim/skeleton.js';
import { wrap, qaxis, qmul } from './kit/anim/math.js';

// colour regions, as in lib/crowd.py
const R = { main: 0, legs: 1, shirt: 2, tie: 3, btn: 4, belt: 5, trim: 6, acc: 7, skin: 8, face: 9, hair: 10, shoe: 11, hat: 12, band: 13, bag: 14, eye: 15 };
const ROUGH = [0.85, 0.85, 0.8, 0.6, 0.4, 0.5, 0.7, 0.85, 0.55, 0.55, 0.5, 0.4, 0.85, 0.6, 0.5, 0.3];

const L = s => s.split(' ');
const SKINS = L('#c49a86 #b88c76 #c8a08c #a87c66 #bc9078 #9c705a');
const HAIRS = L('#1c1510 #2a1e16 #3e2c1e #5a4028 #7a5c38 #a08458 #6a3a20 #8a8680 #4a3a2e');
const SHOES = L('#1a1614 #2e2018 #3e2a1c #141414');
const BAGS = L('#3a2618 #5a3a22 #1e1a18 #6a5034 #2a2420');
const SHIRTS = L('#b8b4aa #b0aca2 #a4a8ac #b4aa94');
const TIES = L('#5a2c2a #2e3646 #3e463a #5e5440 #2e2c2c #6a5a40');
const SCARVES = L('#6a3a34 #4a4e58 #5a5644 #7a6a54 #3a3a3c #6e5e5a');
const KHAKI = L('#6a5c3e #62563a #706244 #5e5440');

// What each kind of crowd wears. v: outfits, repeated for weight. Colours by role.
const KINDS = {
  london: { v: L('coat coat trench trench suit suit2 heavy soldier soldier officer fsuit fcoat fcoat ats dress2'), hats: 0.85, bags: 0.5, stand: 0.2, pace: 1.05,
    suit: L('#2c2e32 #3a3a3c #4a443c #34383e #5a5044'), coat: L('#3a3836 #5a5044 #2a2c30 #6e6450 #7a6c54 #46443e'), dress: L('#4a3a3c #34404a #5a4a3a #3e4a3c #6a5a50'),
    hat: L('#2e2c2a #4a443c #5e564a #3a3430 #6a6258') },
  riviera: { v: L('suit suit2 heavy summer summer vest officer soldier dress dress dress2 blouse fsuit'), hats: 0.6, bags: 0.35, stand: 0.45, pace: 0.8,
    suit: L('#b8ae98 #a89c84 #8a8478 #c4bca8 #6a6e74 #9a8a70'), coat: L('#8a8070 #a09684'), dress: L('#8a4a40 #4a6a7a #b09a60 #6a7a5a #c0b4a0 #7a5a6a #3e5a6a'),
    shirt: L('#d4cec0 #b8c4cc #c8b898 #a8b4a8'), legs: L('#a89c84 #c0b8a4 #6a6a68 #8a7c68'), hat: L('#c0b088 #b0a080 #8a8070 #d0c8b0'), army: L('#8a7c5c #7e7254') },
  zurich: { v: L('suit suit suit2 heavy heavy coat trench vest fsuit fsuit fcoat dress2'), hats: 0.8, bags: 0.6, stand: 0.25, pace: 1.0,
    suit: L('#3a3c40 #4a4c50 #5e5c58 #2e3238 #6a6054 #54504a'), coat: L('#5a544a #7a6e5a #3e4044 #8a7a60 #4a4640'), dress: L('#3e4650 #5a4a44 #6a6458 #44504a'),
    hat: L('#3a3a3c #5a5650 #6e665a #2a2a2c') },
  berlin: { v: L('knit knit coat trench suit2 work overalls soldier greatcoat greatcoat officer fcoat dress2 dress2 blouse blouse'), hats: 0.6, bags: 0.6, stand: 0.35, pace: 0.85, worn: 1,
    suit: L('#3e3c38 #4e4a42 #5a5246 #44464a #6a6050'), coat: L('#4a463e #5e564a #3a3a38 #6a604e'), dress: L('#4e4a44 #5a4a40 #46504e #6a5e4e #5a4040'),
    hat: L('#3e3a34 #5a5246 #6a5e50'), army: L('#5e5a48 #56584a #6a6048') },
  theatre: { v: L('suit suit suit2 heavy heavy vest knit fsuit fsuit dress2 dress2 blouse'), hats: 0.08, bags: 0, stand: 1, pace: 0.9,
    suit: L('#5a4a36 #3e4a5a #6a3a2a #4a5a40 #7a6a50 #3a3a40 #8a6a3a'), coat: L('#5a4a3a #6a5a48'), dress: L('#7a3a30 #3a5a6a #8a6a30 #5a6a40 #6a4a6a #a08a70'),
    shirt: L('#c8b890 #a8b0b8 #c0a080 #b8c0a0'), hat: L('#4a4038 #6a5a48') },
  workers: { v: L('work work work overalls overalls overalls knit vest blouse dress2'), hats: 0.7, bags: 0.5, stand: 0.7, pace: 0.9, worn: 1, work: true,
    suit: L('#3e4a5a #4a5460 #5a5448 #6a604c #4e5040 #7a7060'), coat: L('#4a463e'), dress: L('#6a6458 #5a6068 #7a6c58 #8a8070'), shirt: L('#a8a090 #8a9098 #b0a48c'),
    legs: L('#3e3c38 #4a443a #3a4250 #5a5244'), hat: L('#4a4640 #5e564a #3a3c40 #6a6050') },
};
const ALIAS = { street: 'london', city: 'london', beach: 'riviera', casino: 'riviera', zone: 'berlin', audience: 'theatre', cinema: 'theatre', work: 'workers', tunnels: 'workers' };
export const CROWD_KINDS = Object.keys(KINDS);

const ARMY = new Set(['soldier', 'officer', 'greatcoat', 'ats']);
const HANDHELD = { case: 'R', suitcase: 'R', handbag: 'R', umbrella: 'R', bucket: 'R', basket: 'L' };

// motion: name -> [clip, frames, arm held still]
const MOVES = {
  walk: ['walk', 24], stroll: ['walk_slow', 24], brisk: ['walk_fast', 20], old: ['walk_old', 24],
  walkR: ['walk', 24, 'R'], walkL: ['walk', 24, 'L'], strollR: ['walk_slow', 24, 'R'], strollL: ['walk_slow', 24, 'L'],
  idle: ['idle', 48], idle2: ['idle_2', 48], wait: ['idle_wait', 40], talk: ['talk_calm', 48], talk2: ['talk', 48], listen: ['listen', 40],
  idleR: ['idle', 40, 'R'], idleL: ['idle', 40, 'L'],
  work: ['work_mid', 48], work2: ['work_bench', 48],
  sit: ['sit', 40], sit2: ['sit_2', 40],
};
const ROWS = 2048, PEOPLE = 512;

function dealer(r, list) {
  let deck = [], last;
  return () => {
    if (!deck.length) {
      deck = list.slice();
      for (let j = deck.length - 1; j > 0; j--) { const q = Math.floor(r() * (j + 1)); [deck[j], deck[q]] = [deck[q], deck[j]]; }
      if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop());
    }
    return (last = deck.pop());
  };
}
const dataTex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };

export class Crowds {
  constructor(C) { this.C = C; this.live = new Set(); this.job = null; this.D = null; }

  load() {
    return (this.job ||= (async () => {
      const C = this.C, [buf] = await Promise.all([C.read('crowd.bin'), C.tex.load('crowd.webp')]);
      if (this.dead) return null;
      const pk = await unpack(buf), bones = pk.meta.bones, width = bones.length * 3;
      const D = this.D = { bones, v: {}, width, rows: 0, moves: {}, skels: {}, anim: new Float32Array(width * ROWS * 4), pal: new Float32Array(16 * PEOPLE * 4), free: [], next: 0 };
      D.animTex = dataTex(D.anim, width, ROWS); D.palTex = dataTex(D.pal, 16, PEOPLE);
      for (const [n, d] of Object.entries(pk.meta.variants)) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', attr(pk.f32(d.pos, 1 / 8000), 3));
        const n4 = pk.view(d.nrm), nv = n4.length / 4, nor = new Float32Array(nv * 3), sk = Float32Array.from(pk.view(d.skin));
        for (let i = 0; i < nv; i++) {
          for (let k = 0; k < 3; k++) nor[i * 3 + k] = n4[i * 4 + k] / 127;
          // weight in the whole part, occlusion in the fraction
          sk[i * 4 + 2] = Math.round(sk[i * 4 + 2] / 255 * 63) + 0.1 + 0.8 * (n4[i * 4 + 3] / 127);
        }
        g.setAttribute('normal', attr(nor, 3)); g.setAttribute('aSkin', attr(sk, 4));
        g.setAttribute('uv', attr(pk.view(d.uv), 2, true));
        D.v[n] = { name: n, geo: g, L: lodIndex(d.lods.map(pk.view)), body: d.body, opts: d.opts, kinds: d.kinds, fem: d.body[0] === 'f' };
      }
      const atlas = C.tex.get('crowd.webp'); C.tex.keep.add('crowd.webp');
      C.shaders.add('crowd', (S, kit) => program(D, atlas, S, kit, C.tier.cloth));
      return D;
    })().catch(e => { console.warn('cast: no crowds', e); return null; }));
  }

  /** desc: { kind, count, area | paths, seats, seed, y } */
  create(desc) {
    const root = new THREE.Group(); root.name = 'crowd';
    const api = { root, count: 0, people: [], update(dt) { api.impl?.update(dt); }, dispose: () => {
      api.gone = true; api.impl?.dispose(); api.impl = null; root.removeFromParent(); this.live.delete(api);
      if (!this.live.size && this.D) { this.D.rows = 0; this.D.moves = {}; }
    } };
    this.C.engine.scene.add(root); this.live.add(api);
    const go = D => { if (!D || api.gone) return api; try { api.impl = new Crowd(this, root, desc); api.count = api.impl.people.length; api.people = api.impl.people; } catch (e) { console.warn('cast: crowd', e); } return api; };
    api.ready = this.D ? Promise.resolve(go(this.D)) : this.load().then(go);
    return api;
  }

  move(body, name) {
    const D = this.D, key = body + ':' + name;
    if (D.moves[key]) return D.moves[key];
    const [clip, frames, hold] = MOVES[name] || MOVES.idle, sex = body[0];
    const lib = this.C.anim.lib, r = lib.find(clip, sex) || lib.find('idle', sex);
    if (D.rows + frames > ROWS) { const any = Object.keys(D.moves).find(k => k.startsWith(body)); return (D.moves[key] = D.moves[any] || { row: 0, frames: 1, dur: 1, speed: 1 }); }
    const sk = (D.skels[body] ||= new Skel(kitJoints(this.C.K, this.C.K.bodies[body].jt, 1)));
    const c = r.clip, P = new Pose(), H = new Pose(), row = D.rows; D.rows += frames;
    if (hold) {
      // the carrying arm hangs a little away from the body
      const idle = lib.find('idle', sex).clip; idle.sample(0, H, false, true);
      const s = hold === 'R' ? 1 : -1, q = qaxis(new Float64Array(4), 0, 0, 0, 1, -0.12 * s), u = B['ua' + hold] * 4;
      qmul(H.q, u, q, 0, H.q, u);
      H.q.set([0, 0, 0, 1], B['hand' + hold] * 4);
      qaxis(H.q, B['fa' + hold] * 4, 0, 1, 0, 0.12 * s);
    }
    const m = new THREE.Matrix4(), t = new THREE.Matrix4(), q = new THREE.Quaternion(), A = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const idx = D.bones.map(b => B[b]);
    for (let f = 0; f < frames; f++) {
      c.sample((f / frames) * c.dur, P, true, true);
      if (r.mirror) P.mirror();
      if (hold) P.blend(H, 0.85, MASKS['arm' + hold]);
      const refY = P.p[1]; sk.fit(P);
      if (c.m.seat != null) P.p[1] = ACT.seatM + (refY - c.m.seat) * sk.k + (sk.m.off[1] - sk.ref.off[1] * sk.k);
      sk.fk(P);
      idx.forEach((b, i) => {
        q.fromArray(sk.wq, b * 4); if (sk.fixed) q.multiply(A.fromArray(sk.A, b * 4));
        m.compose(p.fromArray(sk.wp, b * 3), q, one).multiply(t.makeTranslation(-sk.bind[b * 3], -sk.bind[b * 3 + 1], -sk.bind[b * 3 + 2]));
        const e = m.elements, at = ((row + f) * D.width + i * 3) * 4;
        for (let k = 0; k < 3; k++) { D.anim[at + k * 4] = e[k]; D.anim[at + k * 4 + 1] = e[4 + k]; D.anim[at + k * 4 + 2] = e[8 + k]; D.anim[at + k * 4 + 3] = e[12 + k]; }
      });
    }
    D.animTex.needsUpdate = true;
    return (D.moves[key] = { row, frames, dur: c.dur, speed: (c.m.speed || 0) * sk.k, name });
  }

  slot() { const D = this.D; return D.free.length ? D.free.pop() : D.next < PEOPLE ? D.next++ : -1; }

  dispose() {
    this.dead = true;
    for (const c of [...this.live]) c.dispose();
    if (this.D) { for (const k in this.D.v) freeShared(this.D.v[k]); this.D.animTex.dispose(); this.D.palTex.dispose(); this.D = null; }
  }
}

// ------------------------------------------------------------------ shading
function program(D, atlas, S, kit, q) {
  const { ss } = kit;
  const prog = { kind: 'crowd', params: { side: THREE.DoubleSide } };
  // aSkin: two bones, weight of the first + occlusion, region + 16 * optional part.
  // iPos: position, yaw. iAnim: first row, second row, blend, scale. iLook: seed, width, parts worn, palette row. iVel: moved since the last frame.
  const skin = attribute('aSkin', 'vec4'), iPos = attribute('iPos', 'vec4'), iAnim = attribute('iAnim', 'vec4'), iLook = attribute('iLook', 'vec4');
  const code = skin.w.add(0.5), part = floor(code.div(16)), region = floor(code.sub(part.mul(16)));
  const fetch = (b, row, k) => texture(D.animTex).load(ivec2(b.mul(3).add(k).toInt(), row.toInt()));
  const bone = (b, k) => (q > 0 ? mix(fetch(b, iAnim.x, k), fetch(b, iAnim.y, k), iAnim.z) : fetch(b, iAnim.x, k));
  const w = floor(skin.z).div(63);
  const rows = [0, 1, 2].map(k => mix(bone(skin.y, k), bone(skin.x, k), w));
  const turn = v => { const c = cos(iPos.w), s = sin(iPos.w); return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); };
  const worn = max(step(part, 0.5), step(0.25, fract(floor(iLook.z.add(0.5).div(exp2(max(part.sub(1), 0)))).mul(0.5))));
  prog.position = Fn(b => {
    const P = vec4(positionGeometry, 1), n = vec4(normalGeometry, 0);
    normalLocal.assign(turn(vec3(dot(rows[0], n), dot(rows[1], n), dot(rows[2], n))));
    const p = vec3(dot(rows[0], P), dot(rows[1], P), dot(rows[2], P)).mul(vec3(iLook.y, 1, iLook.y)).mul(iAnim.w);
    const out = iPos.xyz.add(turn(p).mul(worn)).toVar();
    if (b.needsPreviousData?.()) positionPrevious.assign(out.sub(attribute('iVel', 'vec4').xyz));
    return out;
  })();
  prog.surface = s => {
    const col = varying(texture(D.palTex).load(ivec2(region.toInt(), iLook.w.add(0.5).toInt()))).toVar();
    const info = varying(vec4(fract(skin.z).sub(0.1).div(0.8), step(abs(region.sub(R.face)), 0.5), positionGeometry.y, iLook.x)).toVar();
    const gp = varying(positionGeometry);
    const tx = texture(atlas, uv()).rgb.toVar();
    const face = info.y;
    // cloth tiles hold shading and a second colour; face tiles hold skin relative to its tone
    const second = mix(col.rgb.mul(0.7), min(col.rgb.mul(1.4).add(0.03), vec3(0.6)), step(0.5, fract(info.w.mul(7.31))));
    const cloth = mix(col.rgb, second, tx.g).mul(tx.r.mul(1.6));
    const alb = mix(cloth, tx.rgb.mul(tx.rgb).mul(col.rgb).mul(2.07), face).toVar();
    if (q > 0) {
      const mk = texture(S.tex.marks, vec2(gp.x.add(gp.z.mul(0.7)), gp.y.add(gp.z.mul(0.3))).mul(1.7).add(info.w.mul(7))).toVar();
      const soft = step(0.75, col.a);
      alb.mulAssign(mk.r.mul(0.16).add(0.92));
      alb.assign(mix(alb, alb.mul(vec3(0.8, 0.75, 0.68)).add(0.012), soft.mul(mk.a).mul(ss(0.7, 0.1, info.z)).mul(0.7)));
    }
    s.alb = alb; s.rough = col.a; s.N = normalize(normalWorldGeometry.mul(faceDirection)).toVar();
    s.ao = info.x.mul(0.6).add(0.4).mul(mix(float(0.7), float(1), ss(0, 1.2, info.z))).toVar();
    s.soft = step(0.75, col.a);
  };
  prog.direct = (s, l) => {
    const nl = dot(s.N, l.L);
    s.D.addAssign(l.c.mul(nl.mul(0.85).add(0.15).saturate()).mul(INV_PI));
    if (q > 0) s.S.addAssign(min(ggx(s.N, s.V, l.L, max(s.rough, 0.35), vec3(0.035)).mul(l.c), vec3(2)).mul(s.soft.mul(-0.6).add(1)));
  };
  prog.finish = (s, E) => {
    const d = E.mul(s.ao).add(s.D.mul(mix(float(1), s.ao, 0.4))).mul(s.alb);
    if (q === 0) return { d, s: vec3(0) };
    const rim = dot(s.N, s.V).saturate().oneMinus().pow(3);
    return { d: d.add(s.alb.mul(2).add(0.02).mul(E).mul(rim).mul(s.soft).mul(0.5).mul(s.ao)), s: s.S.mul(s.ao).add(E.mul(rim).mul(s.soft.oneMinus()).mul(0.12)) };
  };
  return prog;
}

// ------------------------------------------------------------------ one crowd
const _c = new THREE.Color();
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

function makePath(pts, y) {
  const P = pts.filter(p => p && p.length >= 2).map(p => (p.length >= 3 ? [num(p[0]), num(p[1]), num(p[2])] : [num(p[0]), y, num(p[1])]));
  if (P.length < 2) return null;
  const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
  const len = acc[acc.length - 1]; if (len < 0.5) return null;
  const a = P[0], b = P[P.length - 1];
  return { P, acc, len, loop: P.length > 2 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.5 };
}
function along(path, s, out) {
  const { P, acc } = path; let i = 1; while (i < P.length - 1 && acc[i] < s) i++;
  const a = P[i - 1], b = P[i], l = acc[i] - acc[i - 1] || 1, u = clamp((s - acc[i - 1]) / l);
  out.x = a[0] + (b[0] - a[0]) * u; out.y = a[1] + (b[1] - a[1]) * u; out.z = a[2] + (b[2] - a[2]) * u;
  out.dx = (b[0] - a[0]) / l; out.dz = (b[2] - a[2]) / l;
  return out;
}

class Crowd {
  constructor(M, root, desc) {
    const C = M.C, D = this.D = M.D, E = this.E = C.engine; this.M = M; this.root = root;
    const kind = Object.hasOwn(KINDS, desc.kind) ? desc.kind : Object.hasOwn(ALIAS, desc.kind) ? ALIAS[desc.kind] : 'london', K = this.K = KINDS[kind];
    const seats = Array.isArray(desc.seats) ? desc.seats.filter(s => s && s.length >= 3) : [];
    const y = num(desc.y, 0);
    const paths = (Array.isArray(desc.paths) ? desc.paths : []).map(p => Array.isArray(p) && makePath(p, y)).filter(Boolean);
    let area = Array.isArray(desc.area) && desc.area.length >= 4 ? desc.area.map(v => num(v)) : null;
    if (area) area = [Math.min(area[0], area[2]), Math.min(area[1], area[3]), Math.max(area[0], area[2]), Math.max(area[1], area[3])];
    this.area = area; this.y = y;
    let n = Math.max(0, Math.floor(num(desc.count, seats.length || 10)));
    n = Math.min(n, C.tier.crowd);
    if (seats.length) n = Math.min(n, seats.length);
    else if (!paths.length && !area) n = 0;
    if (area && !paths.length && !seats.length) n = Math.min(n, Math.max(1, Math.floor(((area[2] - area[0]) * (area[3] - area[1])) / 1.5)));
    const r = this.r = rng(typeof desc.seed === 'string' ? hash(desc.seed) : (num(desc.seed, 1) * 2654435761 + n) >>> 0);
    this.people = []; this.groups = []; this.t = 0;
    if (!n) return;

    // every outfit is a draw call, so small crowds and low tiers use fewer
    let vars = (Array.isArray(desc.variants) ? desc.variants : K.v).filter(v => D.v[v] && !(seats.length && (v === 'greatcoat')));
    const most = desc.variants ? 99 : Math.min([3, 4, 6, 8, 10][E.q?.level ?? 3] ?? 10, Math.max(3, Math.ceil(n / 2)));
    const uniq = [...new Set(vars)];
    if (uniq.length > most) { const d = dealer(r, uniq), keep = new Set(Array.from({ length: most }, d)); vars = vars.filter(v => keep.has(v)); }
    const deal = dealer(r, vars), decks = new Map();
    this.next = l => { if (!decks.has(l)) decks.set(l, dealer(r, l)); return decks.get(l)(); };
    const groups = new Map();
    const order = seats.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

    let pair = null;
    for (let i = 0; i < n; i++) {
      const slot = M.slot(); if (slot < 0) break;
      const v = D.v[deal()];
      if (!groups.has(v.name)) groups.set(v.name, { v, list: [] });
      const g = groups.get(v.name);
      const p = { v, g, slot, x: 0, y, z: 0, yaw: 0, s: 0.95 + r() * 0.09, w: 0.96 + r() * 0.1, t: r() * 10, rate: 0.9 + r() * 0.2, seed: r(), mask: 0, hold: null, mode: 'stand' };
      this.dress(p, seats.length > 0);
      g.list.push(p); this.people.push(p);
      const mv = name => M.move(v.body, name);
      if (seats.length) {
        const s = seats[order[i]];
        p.mode = 'sit'; p.x = num(s[0]); p.y = num(s[1]); p.z = num(s[2]); p.yaw = num(s[3]) + (r() - 0.5) * 0.12;
        p.mv = mv(['sit', 'sit2', 'sit', 'sit2'][Math.floor(r() * 4)]);
        continue;
      }
      const old = !v.fem && !ARMY.has(v.name) && r() < 0.12 && !p.hold;
      const [lo, hi] = T.walkMps;
      p.speed = (lo + (hi - lo) * r()) * K.pace * (old ? 0.8 : 1) * num(desc.speed, 1);
      const gait = old ? 'old' : p.speed < 1.15 ? 'stroll' : p.speed > 1.5 && !p.hold ? 'brisk' : 'walk';
      p.gait = () => mv(p.hold ? (gait === 'stroll' ? 'stroll' : 'walk') + p.hold : gait);
      p.rest = () => mv(p.hold ? 'idle' + p.hold : K.work && r() < 0.6 ? (r() < 0.5 ? 'work' : 'work2') : ['idle', 'idle', 'wait'][Math.floor(r() * 3)]);
      if (paths.length && (!area || r() < 0.6)) {
        p.mode = 'path'; p.path = paths[i % paths.length];
        const per = Math.ceil(n / paths.length);
        p.at = ((Math.floor(i / paths.length) + r() * 0.8) / per) * p.path.len;
        p.dir = desc.oneway || p.path.loop ? 1 : r() < 0.5 ? 1 : -1;
        p.off = (r() - 0.5) * num(desc.width, 1.2);
        p.mv = p.gait(); this.onPath(p); p.yaw = p.want;
        continue;
      }
      // in an area: some walk about, some stand, some talk in pairs
      const stand = desc.stand ?? K.stand ?? T.standShare;
      if (pair) {
        p.mode = 'stand'; p.x = pair.x + Math.sin(pair.yaw) * 1.0; p.z = pair.z + Math.cos(pair.yaw) * 1.0; p.yaw = pair.yaw + Math.PI;
        p.mv = mv(p.hold ? 'idle' + p.hold : 'listen'); pair = null; continue;
      }
      this.spot(p);
      p.yaw = desc.face ? Math.atan2(desc.face[0] - p.x, desc.face[desc.face.length - 1] - p.z) + (r() - 0.5) * 0.6 : r() * Math.PI * 2;
      if (r() < stand) {
        p.mode = 'stand';
        const tx = p.x + Math.sin(p.yaw), tz = p.z + Math.cos(p.yaw);
        if (!K.work && !p.hold && i < n - 1 && r() < 0.5 && tx > area[0] && tx < area[2] && tz > area[1] && tz < area[3]) { p.mv = mv(r() < 0.5 ? 'talk' : 'talk2'); pair = p; }
        else p.mv = p.rest();
      } else { p.mode = 'roam'; p.mv = p.gait(); p.goal = this.goal(p); p.wait = 0; p.yaw = Math.atan2(p.goal[0] - p.x, p.goal[1] - p.z); }
    }
    D.palTex.needsUpdate = true;

    const mat = C.shaders.get('crowd'), cp = params();
    for (const g of groups.values()) {
      g.meshes = [0, 1].map(l => {
        if (l === 0 && C.tier.crowdTris > 0) return null;
        const geo = new THREE.InstancedBufferGeometry(), m = g.list.length;
        for (const k in g.v.geo.attributes) geo.setAttribute(k, g.v.geo.attributes[k]);
        useLod(geo, g.v.L, l); (g.v.users ||= []).push(geo);
        const inst = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(m * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
        const o = { pos: inst('iPos'), anim: inst('iAnim'), look: inst('iLook'), vel: inst('iVel'), n: 0 };
        geo.instanceCount = 0;
        const mesh = o.mesh = new THREE.Mesh(geo, mat); mesh._cp = cp; mesh.name = 'crowd:' + g.v.name; mesh.frustumCulled = false; mesh.visible = false;
        mesh.userData.castShadow = l === 0 && (E.q?.level ?? 3) >= 2;
        root.add(mesh); return o;
      });
      this.groups.push(g);
    }
    this.lit = E.set?.attach?.(root, { crowd: true });
    this.write();
  }

  dress(p, seated) {
    const r = this.r, K = this.K, v = p.v, n = v.name, nx = this.next, army = ARMY.has(n);
    const pick = (kind, chance) => { const c = v.opts.map((o, i) => i).filter(i => v.kinds[i] === kind); if (!c.length || r() >= chance) return -1; const i = c[Math.floor(r() * c.length)]; p.mask |= 1 << i; return i; };
    const hat = pick('hat', army && !seated ? 0.95 : K.hats);
    if (!(hat >= 0 && v.opts[hat] === 'scarf')) pick('hair', 1);
    if (!seated) { const b = pick('bag', K.bags); if (b >= 0) p.hold = HANDHELD[v.opts[b]] || null; }

    const pal = this.D.pal, o = p.slot * 64;
    const set = (i, c, k = 1, rough = ROUGH[i]) => {
      _c.set(c).multiplyScalar(k);
      if (i < R.skin || i === R.hat) { const l = 0.2126 * _c.r + 0.7152 * _c.g + 0.0722 * _c.b; _c.setRGB(l + (_c.r - l) * T.saturation, l + (_c.g - l) * T.saturation, l + (_c.b - l) * T.saturation); } pal[o + i * 4] = _c.r; pal[o + i * 4 + 1] = _c.g; pal[o + i * 4 + 2] = _c.b; pal[o + i * 4 + 3] = rough; };
    const jit = () => 0.88 + r() * 0.24;
    const skin = nx(SKINS), hair = nx(HAIRS);
    set(R.skin, skin); set(R.face, skin); set(R.hair, hair); set(R.eye, '#3a302a');
    set(R.shoe, nx(SHOES)); set(R.bag, nx(BAGS)); set(R.btn, '#1e1a16'); set(R.belt, '#3a2618');
    const legs = K.legs || K.suit, shirts = K.shirt || SHIRTS;
    let main, low;
    if (army) {
      main = low = nx(K.army || KHAKI);
      set(R.shirt, '#a8946c'); set(R.tie, '#6a5a3a'); set(R.belt, n === 'soldier' ? '#7a7058' : '#4a2c18'); set(R.trim, n === 'ats' ? '#8a7460' : n === 'soldier' ? '#6e6650' : main, 0.95);
      set(R.acc, '#7a2a30'); set(R.hat, main); set(R.band, main, 0.7); set(R.bag, '#6e6650', 1, 0.9);
      if (n === 'officer' && r() < 0.5) low = '#8a7868';
    } else {
      const coat = n === 'coat' || n === 'trench' || n === 'fcoat';
      if (v.fem) main = nx(coat ? K.coat : n === 'blouse' ? shirts : K.dress);
      else if (coat) main = nx(K.coat);
      else if (n === 'summer' || n === 'work') main = nx(shirts);
      else main = nx(K.suit);
      low = (n === 'suit' || n === 'suit2' || n === 'heavy' || n === 'fsuit' || n === 'vest') && r() < 0.7 ? main : nx(legs);
      if (n === 'work' || n === 'summer') low = nx(legs);
      set(R.shirt, nx(SHIRTS)); set(R.tie, nx(TIES));
      set(R.trim, v.fem ? (K.worn && r() < 0.5 ? '#4a4440' : '#8a7460') : main, v.fem ? 1 : 0.85);
      set(R.acc, n === 'work' ? '#3a2c22' : nx(SCARVES));
      const hc = hat >= 0 && v.opts[hat] === 'scarf' ? nx(K.dress) : hat >= 0 && v.opts[hat] === 'tin' ? '#3a3c3a' : v.fem && r() < 0.5 ? main : nx(K.hat);
      set(R.hat, hc, jit()); set(R.band, '#1e1c1c');
      if (n === 'work' && r() < 0.5) main = nx(K.suit);
    }
    const j = jit(); set(R.main, main, j); set(R.legs, low, low === main ? j * 0.95 : jit());
    if (K.worn) for (const i of [R.main, R.legs, R.hat]) { const q = o + i * 4, l = (pal[q] + pal[q + 1] + pal[q + 2]) / 3; for (let c = 0; c < 3; c++) pal[q + c] += (l - pal[q + c]) * 0.3; }
  }

  spot(p) {
    const [x0, z0, x1, z1] = this.area, r = this.r;
    for (let k = 0; k < 12; k++) {
      p.x = x0 + r() * (x1 - x0); p.z = z0 + r() * (z1 - z0);
      if (!this.people.some(o => o !== p && Math.hypot(o.x - p.x, o.z - p.z) < T.spacingM * 1.6)) break;
    }
  }
  goal(p) {
    const [x0, z0, x1, z1] = this.area, r = this.r; let g;
    for (let k = 0; k < 6; k++) { g = [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)]; if (Math.hypot(g[0] - p.x, g[1] - p.z) > 4) break; }
    return g;
  }
  onPath(p) {
    const o = along(p.path, p.at, this._o ||= {});
    p.x = o.x - o.dz * p.off; p.y = o.y; p.z = o.z + o.dx * p.off; p.want = Math.atan2(o.dx * p.dir, o.dz * p.dir);
  }

  update(dt) {
    dt = clamp(+dt || 0, 0, 0.25);
    if (!this.people.length) return;
    this.t += dt;
    const turn = (p, want) => { p.yaw += clamp(wrap(want - p.yaw), -T.turnPerSec * dt, T.turnPerSec * dt); };
    for (const p of this.people) {
      let moved = 0; p.px = p.x; p.pz = p.z;
      if (p.mode === 'path') {
        moved = p.speed * dt; p.at += moved * p.dir;
        if (p.at > p.path.len || p.at < 0) {
          if (p.path.loop) p.at = (p.at + p.path.len) % p.path.len;
          else { p.dir = -p.dir; p.at = clamp(p.at, 0, p.path.len); }
        }
        this.onPath(p); turn(p, p.want);
      } else if (p.mode === 'roam') {
        if (p.wait > 0) { if ((p.wait -= dt) <= 0) { p.goal = this.goal(p); p.mv = p.gait(); } }
        else {
          const dx = p.goal[0] - p.x, dz = p.goal[1] - p.z, d = Math.hypot(dx, dz);
          if (d < 0.3) { if (this.r() < 0.35) { p.wait = 3 + this.r() * 8; p.mv = p.rest(); } else p.goal = this.goal(p); }
          else { turn(p, Math.atan2(dx, dz)); moved = p.speed * dt; p.x += Math.sin(p.yaw) * moved; p.z += Math.cos(p.yaw) * moved; }
        }
      }
      // steps keep pace with the ground covered
      p.t += p.mv.speed > 0 ? moved / (p.mv.speed * p.s) : dt * p.rate;
    }
    this.write();
  }

  write() {
    const cam = this.E.camera.position, near = T.nearM * T.nearM;
    for (const g of this.groups) {
      for (const m of g.meshes) if (m) m.n = 0;
      for (const p of g.list) {
        const dx = p.x - cam.x, dz = p.z - cam.z, m = g.meshes[0] && dx * dx + dz * dz < near ? g.meshes[0] : g.meshes[1], i = m.n++ * 4;
        const mv = p.mv, f = ((p.t / mv.dur) % 1) * mv.frames, f0 = Math.floor(f) % mv.frames;
        m.pos.array[i] = p.x; m.pos.array[i + 1] = p.y; m.pos.array[i + 2] = p.z; m.pos.array[i + 3] = p.yaw;
        m.anim.array[i] = mv.row + f0; m.anim.array[i + 1] = mv.row + ((f0 + 1) % mv.frames); m.anim.array[i + 2] = f - Math.floor(f); m.anim.array[i + 3] = p.s;
        m.vel.array[i] = p.px === undefined ? 0 : p.x - p.px; m.vel.array[i + 2] = p.pz === undefined ? 0 : p.z - p.pz;
        m.look.array[i] = p.seed; m.look.array[i + 1] = p.w; m.look.array[i + 2] = p.mask; m.look.array[i + 3] = p.slot;
      }
      for (const m of g.meshes) {
        if (!m) continue;
        m.mesh.visible = m.n > 0; m.mesh.geometry.instanceCount = m.n;
        if (m.n) { m.pos.needsUpdate = m.anim.needsUpdate = m.look.needsUpdate = m.vel.needsUpdate = true; }
      }
    }
  }

  dispose() {
    for (const p of this.people) this.D.free.push(p.slot);
    for (const g of this.groups) for (const m of g.meshes) if (m) {
      const geo = m.mesh.geometry; for (const k in g.v.geo.attributes) geo.deleteAttribute(k); geo.setIndex(null); geo.dispose(); m.mesh.removeFromParent();
    }
    this.lit?.detach?.(); this.people = []; this.groups = [];
  }
}
