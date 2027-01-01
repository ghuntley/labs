// Assembles a skinned character from the shared body kit and a `look` description.
// Garments are cut from the body surface along scalar fields in canonical
// (reference T-pose) coordinates, so one outfit fits every body shape.
import { SkinBuilder, computeNormals } from './mesh.js';
import { hex } from './math.js';
import { smooth, clamp, lerp } from './noise.js';
import { addParts, addHair } from './parts.js';

export const MAT = { skin: 0, hide: 1, cloth: 2, armor: 3, hair: 4, eye: 5, leather: 6, glow: 7, gem: 8, metal: 9, flat: 10, suit: 11 };

export class BodyKit {
  constructor(pack) {
    this.pack = pack; const v = pack.v;
    this.n = pack.nverts; this.bones = pack.bones; this.parents = pack.parents;
    this.bi = Object.fromEntries(pack.bones.map((b, i) => [b, i]));
    this.base = pack.f('pos.hero'); this.src = v.src; this.uv = v.uv; this.wtri = v.wtri;
    this.lods = [v.tri0, v.tri1, v.tri2];
    this.joints = v.joints; this.weights = v.weights; this.ao = v.ao;
    this.regions = pack.regions; this.region = v.region; this.nr = pack.regions.length;
    this.cache = {};
    // welded adjacency for smoothing
    const nb = Array.from({ length: this.n }, () => new Set());
    for (let i = 0; i < this.wtri.length; i += 3) for (let k = 0; k < 3; k++) { const a = this.wtri[i + k], b = this.wtri[i + (k + 1) % 3]; nb[a].add(b); nb[b].add(a); }
    this.adjStart = new Uint32Array(this.n + 1); let tot = 0; nb.forEach((s, i) => { this.adjStart[i] = tot; tot += s.size; }); this.adjStart[this.n] = tot;
    this.adj = new Uint32Array(tot); nb.forEach((s, i) => this.adj.set([...s], this.adjStart[i]));
    this.baseN = computeNormals(this.base, this.wtri);
    // welded lods
    this.wlods = this.lods.map((l, i) => i === 0 ? this.wtri : Uint16Array.from(l, r => this.src[r]));
    this.expr = {};
    for (const e of pack.expressions) { const d = pack.f('e.' + e), full = new Float32Array(this.n * 3); v.emask.forEach((m, i) => full.set(d.subarray(i * 3, i * 3 + 3), m * 3)); this.expr[e] = full; }
    this.firstRender = new Int32Array(this.n).fill(-1); for (let r = this.src.length - 1; r >= 0; r--) this.firstRender[this.src[r]] = r;
  }
  delta(name) { return this.cache[name] ??= (name === 'hero' ? null : this.pack.f('d.' + name)); }
  reg(i, r) { return this.region[i * this.nr + r] / 255; }
  J(name) { const j = this.pack.v['j.hero'], i = this.bi[name] * 3; return [j[i], j[i + 1], j[i + 2]]; }

  /** Blend named shapes: { hero: 1 } or { bulk: 0.6, hero: 0.4 }. */
  shape(mix) {
    if (typeof mix === 'string') mix = { [mix]: 1 };
    mix = mix || { hero: 1 };
    const ent = Object.entries(mix).filter(([k, w]) => this.pack.shapes.includes(k) && w > 0);
    if (!ent.length) ent.push(['hero', 1]);
    const tot = ent.reduce((s, e) => s + e[1], 0);
    const pos = Float32Array.from(this.base), J = new Float32Array(this.bones.length * 3), teeth = new Float32Array(this.pack.v['teeth.hero'].length);
    const lm = { eyeL: [0, 0, 0], eyeR: [0, 0, 0], eyeR_: 0, mouth: [0, 0, 0], jaw: [0, 0, 0], top: [0, 0, 0] };
    for (const [k, w0] of ent) {
      const w = w0 / tot, d = this.delta(k), j = this.pack.v['j.' + k], t = this.pack.v['teeth.' + k], L = this.pack.landmarks[k];
      if (d) for (let i = 0; i < pos.length; i++) pos[i] += d[i] * w;
      for (let i = 0; i < J.length; i++) J[i] += j[i] * w;
      for (let i = 0; i < t.length; i++) teeth[i] += t[i] * w;
      for (const key in lm) if (key === 'eyeR_') lm[key] += L[key] * w; else for (let a = 0; a < 3; a++) lm[key][a] += L[key][a] * w;
    }
    return { pos, J, teeth, lm };
  }
  smoothField(a, stride, it, k = 0.5, mask) {
    let cur = Float32Array.from(a), nxt = new Float32Array(a.length);
    for (let s = 0; s < it; s++) {
      for (let i = 0; i < this.n; i++) {
        const s0 = this.adjStart[i], s1 = this.adjStart[i + 1], m = mask ? mask[i] * k : k;
        for (let c = 0; c < stride; c++) {
          if (m <= 0 || s1 === s0) { nxt[i * stride + c] = cur[i * stride + c]; continue; }
          let acc = 0; for (let q = s0; q < s1; q++) acc += cur[this.adj[q] * stride + c];
          nxt[i * stride + c] = cur[i * stride + c] + (acc / (s1 - s0) - cur[i * stride + c]) * m;
        }
      }
      [cur, nxt] = [nxt, cur];
    }
    return cur;
  }
}

// ---------- garment fields in canonical space ----------
// Reference landmarks (metres): shoulder x .25, elbow .515, wrist .78, arm axis y 1.424;
// hip y .96, knee .52, ankle .07, leg axis x .112; neck base ~1.50; eyes 1.672.
const R = { head: 0, neck: 1, torso: 2, arm: 3, hand: 4, leg: 5, foot: 6 };
const armT = x => (Math.abs(x) - 0.25) / 0.53;          // 0 shoulder .. 1 wrist
const smin = (a, b, k = 0.02) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };

function neckline(g, x, y, z) {
  const ax = Math.abs(x), style = g.neck ?? 'crew', w = g.neckWidth ?? 0.09;
  if (style === 'high') return Math.min(1.565 - y - (z - 0.03) * 0.3, Math.max(1.5 - y, 0.1 - Math.hypot(x, z - 0.03)));
  // Everything below a tilted plane, minus an elliptical opening around the neck.
  const collar = (Math.hypot(x / w, (z - 0.035) / (w * 1.1)) - 1) * w;
  let f = smin(Math.max(collar, 1.44 - (g.neckDrop ?? 0) - y), 1.56 - y, 0.01);
  const frontOnly = cut => Math.max(cut, (0.0 - z) * 2);   // negative inside the opening, front side only
  if (style === 'v' || style === 'wrap') {
    const depth = g.vDepth ?? 0.2, top = 1.5, bot = top - depth, slope = (g.vWidth ?? 0.1) / depth;
    const cx = style === 'wrap' ? x - (g.vShift ?? 0.03) * (1 - (y - bot) / depth) : x;
    f = Math.min(f, frontOnly((Math.abs(cx) - slope * (y - bot)) / Math.hypot(1, slope)));
  } else if (style === 'scoop') {
    const rx = g.vWidth ?? 0.11, ry = g.vDepth ?? 0.12;
    f = Math.min(f, frontOnly((Math.hypot(x / rx, Math.min(0, y - 1.52) / ry) - 1) * Math.min(rx, ry)));
  } else if (style === 'open') f = Math.min(f, frontOnly(ax - (g.vWidth ?? 0.06)));
  return f;
}

/** Each returns f(x,y,z,reg) > 0 inside the garment. */
export const GARMENTS = {
  shirt: g => (x, y, z, r) => {
    const ax = Math.abs(x), sleeve = g.sleeve ?? 0.25;
    let f = Math.min(y - (g.hem ?? 1.0), neckline(g, x, y, z));
    const lim = sleeve <= 0 ? 0.2 + (g.armhole ?? 0) + (1.42 - y) * 0.25 - Math.max(0, y - 1.47) * 0.5 : 0.25 + sleeve * 0.53;
    f = smin(f, lim - ax + (sleeve <= 0 ? Math.max(0, 1.25 - y) : 0), 0.015);
    return f - r[R.hand] * 0.2;
  },
  pants: g => (x, y, z, r) => Math.min((g.waist ?? 1.06) - y, y - (g.cuff ?? 0.12)) - r[R.arm] - r[R.hand],
  suit: g => (x, y, z, r) => {
    const ax = Math.abs(x);
    let f = Math.min(y - (g.cuff ?? 0.1), neckline(g, x, y, z));
    const sleeve = g.sleeve ?? 1; f = Math.min(f, 0.25 + sleeve * 0.53 - ax + (sleeve <= 0 ? Math.max(0, 1.25 - y) : 0));
    return f - r[R.hand] * 0.2;
  },
  boots: g => (x, y, z, r) => (g.top ?? 0.3) - y - r[R.arm] - r[R.hand],
  gloves: g => (x, y, z, r) => Math.abs(x) - (0.25 + (g.from ?? 0.93) * 0.53) - (y < 1.2 ? 1 : 0),
  band: g => (x, y, z, r) => {
    const w = (g.width ?? 0.06) / 2;
    if (g.on === 'arm') { const c = 0.25 + (g.at ?? 0.9) * 0.53; return w - Math.abs(Math.abs(x) - c) - (y < 1.2 ? 1 : 0); }
    if (g.on === 'leg') return w - Math.abs(y - (g.at ?? 0.5)) - r[R.arm] - r[R.hand];
    return w - Math.abs(y - (g.at ?? 1.06) - (g.tilt ?? 0) * z) - r[R.arm] - r[R.hand] - (Math.abs(x) > 0.3 ? 1 : 0);
  },
  vest: g => (x, y, z, r) => { // torso armor shell
    const ax = Math.abs(x);
    let f = Math.min(y - (g.hem ?? 1.08) + (g.point ?? 0) * Math.max(0, 1 - ax / 0.12), neckline({ neck: 'scoop', vDepth: 0.1, vWidth: 0.1, ...g }, x, y, z));
    const lim = (g.width ?? 0.175) + Math.max(0, y - 1.44) * (g.strap ?? 0.3) + Math.max(0, 1.36 - y) * 1.2;
    f = smin(f, Math.min(0.3, lim) - ax, 0.02);
    return f;
  },
  briefs: g => (x, y, z, r) => Math.min((g.waist ?? 1.04) - y, y - ((g.low ?? 0.84) + Math.abs(x) * (g.rise ?? 0.6))) - r[R.arm] - r[R.hand],
  blob: g => (x, y, z) => { // ellipsoid patch, mirrored by default
    const [cx, cy, cz] = g.center, [rx, ry, rz] = g.size, px = g.mirror === false ? x : Math.abs(x);
    let dx = px - cx, dy = y - cy; const dz = z - cz;
    if (g.diamond) { if (g.rot) { const c = Math.cos(g.rot), s = Math.sin(g.rot); [dx, dy] = [dx * c - dy * s, dx * s + dy * c]; } return (1 - (Math.abs(dx / rx) ** 1.3 + Math.abs(dy / ry) ** 1.3) ** 0.77 - Math.max(0, Math.abs(dz / rz) - 0.6)) * Math.min(rx, ry); }
    if (g.rot) { const c = Math.cos(g.rot), s = Math.sin(g.rot); [dx, dy] = [dx * c - dy * s, dx * s + dy * c]; }
    return (1 - Math.hypot(dx / rx, dy / ry, dz / rz)) * Math.min(rx, ry, rz);
  },
  cap: g => (x, y, z, r) => { // skull cap / dome
    const c = g.center ?? [0, 1.70, 0.05], tilt = g.tilt ?? 0.5;
    const h = (y - c[1]) - (z - c[2]) * tilt - (g.lift ?? 0.0);
    let f = h; if (g.width) f = smin(f, g.width * (0.6 + 0.4 * smooth(0, 0.05, h)) - Math.abs(x), 0.01);
    return f - (1 - r[R.head]) * 0.2;
  },
  region: g => (x, y, z, r) => {
    let f = 1;
    if (g.y) f = Math.min(f, y - g.y[0], g.y[1] - y);
    if (g.x) f = Math.min(f, Math.abs(x) - g.x[0], g.x[1] - Math.abs(x));
    if (g.z) f = Math.min(f, z - g.z[0], g.z[1] - z);
    if (g.only) f = Math.min(f, (g.only.reduce((s, k) => s + r[R[k]], 0) - 0.5) * 0.1);
    return f;
  },
  all: g => { const fs = g.of.map(field); return (x, y, z, r) => Math.min(...fs.map(f => f(x, y, z, r))); },
  any: g => { const fs = g.of.map(field); return (x, y, z, r) => Math.max(...fs.map(f => f(x, y, z, r))); },
  not: g => { const a = field(g.of[0]), b = field(g.of[1]); return (x, y, z, r) => Math.min(a(x, y, z, r), -b(x, y, z, r)); },
};
export function field(g) { const f = GARMENTS[g.type]; if (!f) throw new Error(`Unknown garment "${g.type}"`); return f(g); }

const DEFAULT_MAT = { shirt: 'cloth', pants: 'cloth', suit: 'suit', boots: 'leather', gloves: 'cloth', band: 'cloth', vest: 'armor', briefs: 'suit', blob: 'gem', cap: 'gem' };

/**
 * Build geometry for a look. Returns plain arrays plus the skeleton.
 * lod 0 = full, 1 = medium, 2 = low.
 */
export function buildCharacter(kit, look, lod = 0) {
  const S = kit.shape(look.body);
  const n = kit.n, C = kit.base;
  let pos = S.pos;
  const J = S.J;
  // Proportional tweaks that need no extra morph: bulk scales girth around bones.
  if (look.girth && look.girth !== 1) pos = girth(kit, pos, J, look.girth);
  if (look.headScale && look.headScale !== 1) pos = scaleHead(kit, pos, J, S, look.headScale);
  const N = computeNormals(pos, kit.wtri);
  const B = new SkinBuilder();
  const bones = kit.bones.map((name, i) => ({ name, parent: kit.parents[i], pos: [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]] }));
  const ctx = { kit, B, S, pos, N, C, bones, bi: { ...kit.bi }, look, lod, lm: S.lm,
    addBone(name, parent, p, extra = {}) { const i = bones.length; bones.push({ name, parent: typeof parent === 'string' ? ctx.bi[parent] : parent, pos: p, ...extra }); ctx.bi[name] = i; return i; },
    jp: name => bones[ctx.bi[name]].pos };

  // Measure the shaped head so attachments sit on the skull.
  ctx.head = measureHead(kit, pos, S.lm);
  ctx.surf = makeSurface(kit, pos, N);

  const skin = look.skin ?? {};
  const human = skin.human ?? !skin.color;
  const skinCol = hex(skin.color ?? '#ffffff');
  const skinMat = human ? MAT.skin : MAT.hide;
  const eA = kit.expr[look.exprA ?? 'shout'], eB = kit.expr[look.exprB ?? 'grit'];
  const ex = look.expressiveness ?? 1;
  const rest = look.face ? Object.entries(look.face).filter(([k]) => kit.expr[k]) : [];
  if (rest.length) { pos = Float32Array.from(pos); for (const [k, w] of rest) { const e = kit.expr[k]; for (let i = 0; i < pos.length; i++) pos[i] += e[i] * w; } ctx.pos = pos; }

  // Evaluate garments.
  const regs = new Float32Array(n * kit.nr); for (let i = 0; i < regs.length; i++) regs[i] = kit.region[i] / 255;
  const garments = (look.outfit ?? []).map((g, gi) => {
    const fn = field(g), f = new Float32Array(n), r = new Array(kit.nr);
    for (let i = 0; i < n; i++) { for (let k = 0; k < kit.nr; k++) r[k] = regs[i * kit.nr + k]; f[i] = fn(C[i * 3], C[i * 3 + 1], C[i * 3 + 2], r); }
    return { g, f, gi, thick: g.thick ?? (g.type === 'blob' || g.type === 'cap' ? 0.004 : g.type === 'vest' ? 0.022 : g.paint ? 0.0015 : 0.008) };
  });
  const covered = new Uint8Array(n), margin = [0.025, 0.04, 0.07][lod] ?? 0.03;
  for (const G of garments) if (G.g.hide !== false && !G.g.paint) for (let i = 0; i < n; i++) if (G.f[i] > (G.g.margin ?? margin)) covered[i] = 1;
  // Inner layers are dropped wherever a later layer fully covers them.
  garments.forEach((G, k) => { G.under = new Uint8Array(n); for (let m = k + 1; m < garments.length; m++) { const O = garments[m]; if (O.g.paint || O.g.hide === false) continue; for (let i = 0; i < n; i++) if (O.f[i] > margin * 1.2) G.under[i] = 1; } });

  const jw = i => [[kit.joints[i * 4], kit.joints[i * 4 + 1], kit.joints[i * 4 + 2], kit.joints[i * 4 + 3]], [kit.weights[i * 4] / 255, kit.weights[i * 4 + 1] / 255, kit.weights[i * 4 + 2] / 255, kit.weights[i * 4 + 3] / 255]];
  ctx.jw = jw;
  const P3 = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  const E6 = i => [eA[i * 3] * ex, eA[i * 3 + 1] * ex, eA[i * 3 + 2] * ex, eB[i * 3] * ex, eB[i * 3 + 1] * ex, eB[i * 3 + 2] * ex];

  // ---- body ----
  {
    const tri = kit.lods[lod], map = new Int32Array(kit.src.length).fill(-1);
    const o = { mat: skinMat, rough: skin.rough ?? (human ? 0.5 : 0.42), col: skinCol, aux: skin.pattern ?? 0 };
    const get = r => {
      if (map[r] >= 0) return map[r];
      const i = kit.src[r]; [o.j, o.w] = jw(i);
      o.uv = [kit.uv[r * 2] / 65535, kit.uv[r * 2 + 1] / 65535]; o.c = P3(C, i); o.ao = kit.ao[i] / 255; o.e = E6(i);
      return (map[r] = B.vert(P3(pos, i), P3(N, i), o));
    };
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2];
      if (covered[kit.src[a]] && covered[kit.src[b]] && covered[kit.src[c]]) continue;
      B.tri(get(a), get(b), get(c));
    }
  }

  // ---- eyes and teeth ----
  const eyes = look.eyes ?? {};
  if (eyes.none !== true) for (const s of ['eyeL', 'eyeR']) {
    const c = S.lm[s], r = S.lm.eyeR_ * (eyes.size ?? 1.0) * 1.02, seg = lod ? 10 : 18;
    B.grid(seg, seg >> 1, (u, v) => {
      const th = v * Math.PI, ph = u * Math.PI * 2;
      // pole faces forward so the iris is round
      const d = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
      return { p: [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], n: d, c: d };
    }, { wrap: true, flip: true, mat: MAT.eye, bone: ctx.bi.head, col: hex(eyes.color ?? '#3a2416'), rough: 0.08, aux: eyes.glow ?? 0, ao: 1 });
  }
  if (lod === 0 && look.teeth !== false) {
    const tv = S.teeth, tt = kit.pack.v.teethTri, split = kit.pack.teethSplit, tn = computeNormals(tv, tt);
    const ta = kit.pack.v['et.' + (look.exprA ?? 'shout')], tb = kit.pack.v['et.' + (look.exprB ?? 'grit')];
    const base = B.count;
    for (let i = 0; i < tv.length / 3; i++) { const k = i < split ? 0 : 3; B.vert(P3(tv, i), P3(tn, i), { mat: MAT.flat, col: [0.75, 0.7, 0.62], rough: 0.3, ao: 0.35, bone: ctx.bi.head, e: [ta[k] * ex, ta[k + 1] * ex, ta[k + 2] * ex, tb[k] * ex, tb[k + 1] * ex, tb[k + 2] * ex] }); }
    for (let i = 0; i < tt.length; i += 3) B.tri(base + tt[i], base + tt[i + 1], base + tt[i + 2]);
  }

  // ---- garments ----
  const layer = new Float32Array(n); // accumulated thickness so later layers sit on top
  ctx.outer = Float32Array.from(pos);
  for (const G of garments) emitGarment(ctx, G, layer, kit.wlods[lod], E6);

  if (look.hair) addHair(ctx, look.hair);
  if (look.parts) addParts(ctx, look.parts);

  const geo = B.build();
  let top = 0; for (let i = 1; i < pos.length; i += 3) if (pos[i] > top) top = pos[i];
  return { geo, bones, bi: ctx.bi, height: top, look, chains: ctx.chains ?? [], skin: { human, col: skinCol, brow: hex(skin.brow ?? look.hair?.color ?? '#1a1410'), brows: skin.brows ?? (human ? 1 : 0), scalp: skin.scalp ?? (look.hair && !['risen', 'flame', 'mohawk'].includes(look.hair.style) ? 1 : 0), lips: skin.lips ? hex(skin.lips) : null, col2: hex(skin.color2 ?? '#202020'), muscle: skin.muscle ?? (human ? 0.8 : 0.7) } };
}

function girth(kit, pos, J, k) {
  const out = Float32Array.from(pos), N = computeNormals(pos, kit.wtri);
  for (let i = 0; i < kit.n; i++) {
    const w = kit.reg(i, R.torso) + kit.reg(i, R.arm) + kit.reg(i, R.leg) * 0.8;
    const d = (k - 1) * 0.06 * w;
    for (let a = 0; a < 3; a++) out[i * 3 + a] += N[i * 3 + a] * d;
  }
  return out;
}
function scaleHead(kit, pos, J, S, k) {
  const out = Float32Array.from(pos), h = kit.bi.head * 3, c = [J[h], J[h + 1], J[h + 2]];
  for (let i = 0; i < kit.n; i++) { const w = kit.reg(i, R.head); if (w <= 0) continue; const s = 1 + (k - 1) * w; for (let a = 0; a < 3; a++) out[i * 3 + a] = c[a] + (pos[i * 3 + a] - c[a]) * s; }
  for (const key of ['eyeL', 'eyeR', 'mouth', 'jaw', 'top']) S.lm[key] = S.lm[key].map((v, a) => c[a] + (v - c[a]) * k);
  S.lm.eyeR_ *= k; S.teeth = S.teeth.map((v, i) => c[i % 3] + (v - c[i % 3]) * k);
  return out;
}

function measureHead(kit, pos, lm) {
  let x1 = 0, y1 = -9, z0 = 9, z1 = -9;
  const ey = lm.eyeL[1];
  for (let i = 0; i < kit.n; i++) {
    if (kit.reg(i, R.head) < 0.9) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (y > y1) y1 = y;
    if (y > ey + 0.02) { if (Math.abs(x) > x1) x1 = Math.abs(x); if (z < z0) z0 = z; if (z > z1) z1 = z; }
  }
  const c = [0, ey + (y1 - ey) * 0.18, (z0 + z1) / 2];
  return { c, r: [x1, y1 - c[1], (z1 - z0) / 2], top: y1, eye: lm.eyeL, chin: lm.jaw, s: x1 / 0.078 };
}

/** Queries against the shaped surface. */
function makeSurface(kit, pos, N) {
  return {
    /** Outermost surface point near a canonical location. */
    at(cx, cy, cz) {
      let best = 0, bd = 1e9; const C = kit.base;
      for (let i = 0; i < kit.n; i++) { const d = (C[i * 3] - cx) ** 2 + (C[i * 3 + 1] - cy) ** 2 + (C[i * 3 + 2] - cz) ** 2; if (d < bd) { bd = d; best = i; } }
      return { i: best, p: [pos[best * 3], pos[best * 3 + 1], pos[best * 3 + 2]], n: [N[best * 3], N[best * 3 + 1], N[best * 3 + 2]] };
    },
    /** Cross-section of the torso at canonical height: returns radius function. */
    ring(cy, filter, axis = 'y', bins = 24) {
      const C = kit.base; let cx = 0, cz = 0, cnt = 0; const pts = [];
      for (let i = 0; i < kit.n; i++) {
        const q = [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]];
        if (Math.abs(q[axis === 'y' ? 1 : 0] - cy) > 0.03 || (filter && !filter(q, i))) continue;
        const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; pts.push(p); cx += p[axis === 'y' ? 0 : 1]; cz += p[2]; cnt++;
      }
      if (!cnt) return { c: [0, cy, 0], r: () => 0.1 };
      cx /= cnt; cz /= cnt; let along = 0; for (const p of pts) along += p[axis === 'y' ? 1 : 0]; along /= cnt;
      const rad = new Float32Array(bins);
      for (const p of pts) { const a = p[axis === 'y' ? 0 : 1] - cx, b = p[2] - cz; const k = ((Math.round(Math.atan2(a, b) / (Math.PI * 2) * bins) % bins) + bins) % bins; rad[k] = Math.max(rad[k], Math.hypot(a, b)); }
      for (let pass = 0; pass < bins; pass++) for (let k = 0; k < bins; k++) if (!rad[k]) rad[k] = rad[(k + 1) % bins] || rad[(k + bins - 1) % bins];
      const sm = rad.map((v, k) => Math.max(v, (rad[(k + 1) % bins] + rad[(k + bins - 1) % bins] + 2 * v) / 4));
      return { c: axis === 'y' ? [cx, along, cz] : [along, cx, cz], r: ang => { const f = ((ang / (Math.PI * 2) * bins) % bins + bins) % bins, k = Math.floor(f); return lerp(sm[k], sm[(k + 1) % bins], f - k); } };
    },
  };
}

function emitGarment(ctx, G, layer, tri, E6) {
  const { kit, B, pos, N, C } = ctx, { g, f } = G, n = kit.n;
  const matName = g.mat ?? DEFAULT_MAT[g.type] ?? 'cloth', mat = MAT[matName] ?? MAT.cloth;
  const col = hex(g.color ?? '#808080'), col2 = g.color2 ? hex(g.color2) : null;
  const rough = g.rough ?? { cloth: 0.85, suit: 0.55, leather: 0.45, armor: 0.32, gem: 0.18, metal: 0.3, hide: 0.45, glow: 0.5 }[matName] ?? 0.6;
  const loose = g.loose ?? 0, thick = G.thick;

  // Offset surface over the welded body.
  const off = new Float32Array(n), mask = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (f[i] < -0.06) continue;
    mask[i] = 1;
    const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2];
    let t = thick;
    if (g.dome) t = thick * (0.25 + 0.75 * smooth(0, g.dome, f[i]));
    else if (g.bevel) t = thick * (0.35 + 0.65 * smooth(0, g.bevel, f[i]));
    if (loose) {
      let l = loose;
      if (g.type === 'pants') { const cuff = g.cuff ?? 0.12; l *= (0.35 + 0.65 * smooth(0.95, 0.6, y)) * (g.taper === false ? 1 : 0.25 + 0.75 * smooth(cuff, cuff + 0.12, y)) * (0.4 + 0.6 * smooth(g.waist ?? 1.06, (g.waist ?? 1.06) - 0.12, y)); if (Math.abs(x) < 0.11 && y > 0.5) l *= 0.55 + 0.45 * smooth(0.0, 0.11, Math.abs(x)) ; }
      else if (g.type === 'shirt') { l *= 0.3 + 0.7 * smooth(0, 0.08, f[i]); if (g.blouse) l *= 1 + g.blouse * smooth(1.25, 1.08, y); }
      else l *= 0.4 + 0.6 * smooth(0, 0.05, f[i]);
      t += l;
    }
    if (g.flare) t += g.flare * (1 - smooth(0, 0.1, f[i]));
    off[i] = t + layer[i];
  }
  let P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) P[i * 3 + a] = pos[i * 3 + a] + N[i * 3 + a] * off[i];
  const sm = g.smooth ?? (loose ? 6 : matName === 'armor' ? 8 : g.type === 'boots' ? 10 : 0);
  if (sm) {
    const Q = kit.smoothField(P, 3, sm, 0.6, mask);
    // never sink below the minimum thickness
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      const k = i * 3; let d = 0; for (let a = 0; a < 3; a++) d += (Q[k + a] - pos[k + a]) * N[k + a];
      const min = layer[i] + Math.min(thick, off[i] - layer[i]) * (g.type === 'briefs' ? 1.2 : 0.8);
      const push = g.type === 'boots' && C[k + 1] < 0.1 ? Math.max(0, min * 0.3 - d) : Math.max(0, min - d);
      for (let a = 0; a < 3; a++) P[k + a] = Q[k + a] + N[k + a] * push;
      if (g.type === 'boots' && P[k + 1] < 0.004) P[k + 1] = Math.max(-0.004, P[k + 1] * 0.2);
      // keep the hem line where the field put it
      const keep = 1 - smooth(0, 0.04, f[i]);
      if (keep > 0 && g.type !== 'boots') for (let a = 0; a < 3; a++) P[k + a] = lerp(P[k + a], pos[k + a] + N[k + a] * off[i], keep);
    }
  }
  if (g.folds) { // geometric folds
    for (let i = 0; i < n; i++) {
      if (!mask[i]) continue;
      const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2];
      const w = Math.sin(y * 55 + Math.sin(x * 30 + z * 20) * 2.5) * 0.5 + Math.sin(y * 23 + x * 40) * 0.5;
      const k = g.folds * w * smooth(0, 0.05, f[i]);
      for (let a = 0; a < 3; a++) P[i * 3 + a] += N[i * 3 + a] * k;
    }
  }
  const GN = sm || loose || g.dome ? computeNormals(P, kit.wtri) : N;
  for (let i = 0; i < n; i++) if (f[i] > -0.05 && f[i] <= 0 && !g.paint) layer[i] = Math.max(layer[i], off[i] * smooth(-0.05, 0, f[i]));
  for (let i = 0; i < n; i++) if (f[i] > 0) { const k = i * 3; const d = (P[k] - pos[k]) * N[k] + (P[k + 1] - pos[k + 1]) * N[k + 1] + (P[k + 2] - pos[k + 2]) * N[k + 2]; if (!g.paint) { layer[i] = Math.max(layer[i], d); ctx.outer[k] = P[k]; ctx.outer[k + 1] = P[k + 1]; ctx.outer[k + 2] = P[k + 2]; } }

  const colorAt = g.zones ? (x, y, z) => { for (const zn of g.zones) { zn._f ??= field(zn); if (zn._f(x, y, z, ONES) > 0) return (zn._c ??= hex(zn.color)); } return col; } : null;
  const o = { mat, rough, col, aux: g.pattern ?? 0, ao: 1 };
  const vmap = new Map();
  const isHead = g.type === 'cap' || g.face;
  const emit = (i, j, t) => {
    const key = t === 0 ? i : n + (Math.min(i, j) * n + Math.max(i, j));
    let id = vmap.get(key); if (id !== undefined) return id;
    const L = (a, s = 3) => { const r = []; for (let c = 0; c < s; c++) r.push(a[i * s + c] + (a[j * s + c] - a[i * s + c]) * t); return r; };
    const p = L(P), nn = L(GN), c = L(C); const l = Math.hypot(...nn) || 1; nn[0] /= l; nn[1] /= l; nn[2] /= l;
    const near = t < 0.5 ? i : j;
    [o.j, o.w] = t === 0 ? ctx.jw(i) : mixWeights(ctx.jw(i), ctx.jw(j), t);
    if (g.rigid) { o.j = [ctx.bi[g.rigid], 0, 0, 0]; o.w = [1, 0, 0, 0]; }
    o.c = c; o.ao = lerp(kit.ao[near] / 255, 1, 0.5);
    o.col = colorAt ? colorAt(c[0], c[1], c[2]) : col;
    if (col2 && g.grad) { const k = smooth(g.grad[0], g.grad[1], c[1]); o.col = [lerp(col[0], col2[0], k), lerp(col[1], col2[1], k), lerp(col[2], col2[2], k)]; }
    o.e = isHead ? E6(near) : undefined;
    const r0 = kit.firstRender[near]; o.uv = [kit.uv[r0 * 2] / 65535, kit.uv[r0 * 2 + 1] / 65535];
    id = B.vert(p, nn, o); vmap.set(key, id);
    if (t > 0) edgeInfo.set(id, { inner: L(pos), o: { ...o } });
    return id;
  };
  const edgeInfo = new Map(), rim = [];
  for (let t = 0; t < tri.length; t += 3) {
    const v = [tri[t], tri[t + 1], tri[t + 2]], s = [f[v[0]], f[v[1]], f[v[2]]];
    const ins = (s[0] > 0) + (s[1] > 0) + (s[2] > 0);
    if (ins === 0) continue;
    if (ins === 3) { if (G.under[v[0]] && G.under[v[1]] && G.under[v[2]]) continue; B.tri(emit(v[0], v[0], 0), emit(v[1], v[1], 0), emit(v[2], v[2], 0)); continue; }
    const poly = []; let enter = -1, leave = -1;
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], fa = s[k], fb = s[(k + 1) % 3];
      if (fa > 0) poly.push(emit(a, a, 0));
      if ((fa > 0) !== (fb > 0)) {
        const tt = clamp(fa / (fa - fb), 0.02, 0.98), id = emit(a, b, tt); poly.push(id);
        if (fa > 0) leave = id; else enter = id;
      }
    }
    for (let k = 1; k + 1 < poly.length; k++) B.tri(poly[0], poly[k], poly[k + 1]);
    if (enter >= 0 && leave >= 0) rim.push([leave, enter]);
  }
  // Fold the hem back to the body so cloth has visible thickness.
  if (thick + loose > 0.003 && g.rim !== false && !g.paint) {
    const inner = new Map();
    const get = id => {
      let r = inner.get(id); if (r !== undefined) return r;
      const e = edgeInfo.get(id); const p = [B.p[id * 3], B.p[id * 3 + 1], B.p[id * 3 + 2]], nn = [B.n[id * 3], B.n[id * 3 + 1], B.n[id * 3 + 2]];
      const d = Math.min(0.03, Math.hypot(p[0] - e.inner[0], p[1] - e.inner[1], p[2] - e.inner[2]));
      r = B.vert([p[0] - nn[0] * d, p[1] - nn[1] * d, p[2] - nn[2] * d], nn, { ...e.o, ao: 0.45, col: g.trim ? hex(g.trim) : e.o.col });
      inner.set(id, r); return r;
    };
    for (const [a, b] of rim) B.quad(b, a, get(a), get(b));
  }
}
const ONES = [1, 1, 1, 1, 1, 1, 1];
function mixWeights([ja, wa], [jb, wb], t) {
  const m = new Map();
  for (let k = 0; k < 4; k++) { if (wa[k]) m.set(ja[k], (m.get(ja[k]) ?? 0) + wa[k] * (1 - t)); if (wb[k]) m.set(jb[k], (m.get(jb[k]) ?? 0) + wb[k] * t); }
  const e = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), tot = e.reduce((s, x) => s + x[1], 0) || 1;
  while (e.length < 4) e.push([0, 0]);
  return [e.map(x => x[0]), e.map(x => x[1] / tot)];
}
