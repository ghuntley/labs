// Turns a building of the simulation into pieces of architecture.
// plan() settles every choice once; emit() realises the plan at one of three levels of detail.
import { rng, clamp, hash } from '../core/util.js';
import { STYLES, PAL, WORDS, roomFor } from './styles.js';
import { Builder, mixc, shadec } from './builder.js';
import * as L from './layout.js';
import { formOf, planForm, emitForm } from './forms.js';

const { V_SHAFT, V_BASE, V_TOP, V_SPAN, V_SPANB, F_SX, F_SZ, F_RIGID, F_SLIDE, F_SPROUT, F_CORE, F_ATTACH, F_SPIN, F_PUSH, F_LOOSE, F_BIG } = L;
const PI = Math.PI;

export const CROWNS = ['none', 'flat', 'clutter', 'tank', 'billboard', 'deco', 'spire', 'lantern', 'gothic', 'pinnacles', 'mansard', 'gable', 'turret', 'roofsign', 'cupola', 'mast', 'penthouse', 'chimneys', 'balustrade', 'hip', 'theatre', 'falsefront', 'works', 'sawtooth', 'dome', 'clock', 'pyramid', 'antenna'];
const ALIAS = { antenna: 'mast', dome: 'cupola', needle: 'spire', water: 'tank', waterTower: 'tank', sign: 'roofsign', stepped: 'deco', garden: 'balustrade' };

export function styleOf(s) { return STYLES[s] ? s : 'tenement'; }

// Chooses storey height so that a whole number fills `len`.
export function fit(len, S0, slack = 0.2) {
  if (len < S0 * 0.5) return { n: 0, S: S0, rest: Math.max(0, len) };
  const n = Math.max(1, Math.round(len / S0)), S = clamp(len / n, S0 * (1 - slack), S0 * (1 + slack));
  return { n, S, rest: len - n * S };
}

export function plan(b, style, o = {}) {
  style = styleOf(style);
  const st = STYLES[style], seed = (hash(String(b.seed ?? b.id ?? 1)) ^ (o.salt || 0)) >>> 0;
  const r = rng(seed + (o.salt ? hash(style) : 0));
  const W = Math.max(1, o.w ?? b.w), D = Math.max(1, o.d ?? b.d);
  const H0 = Math.max(b.home?.h ?? b.h, 0), walk = !!(b.tunable || b.walk);
  // a tower that begins as a stump is planned for the height it will reach
  const A = (o.salt && b.arch2) || b.arch || {}; // choices a set makes for this building
  const dormant = !walk && !o.salt && !o.replanned && !A.planH && b.solid !== false && H0 < 8 && (b.max || 0) >= 30 && (!!b.fixed || H0 < 3);
  const H = A.planH || (dormant ? Math.max(b.h, Math.min(b.max, 70)) : Math.max(H0 > 3 ? H0 : Math.max(b.h, b.max ? Math.min(b.max, 40) : 24), 3));
  const P = { style, st, seed, W, D, H, walk, r: seed % 997, back: b.solid === false, lit: b.lit ?? 0.35, sign: b.sign || '' };
  let [surf, pal] = r.pick(st.walls);
  if (A.surf) surf = A.surf; if (A.pal) pal = A.pal;
  P.surf = surf; P.col = shadec(r.pick(PAL[pal]), r.range(0.88, 1.08));
  if (A.col !== undefined) P.col = A.col;
  P.trim = r.pick(PAL.trim); if (pal === 'brown') P.trim = shadec(P.col, 1.25); if (pal === 'grey' || pal === 'pale') P.trim = shadec(P.col, 1.12);
  P.trimS = r() < 0.5 ? 'trim' : 'limestone';
  P.frame = r.pick(PAL.frame); P.grime = (st.grime ?? 1) * r.range(0.8, 1.2);
  P.flood = st.flood ? st.flood * (r() < 0.75 ? r.range(0.6, 1.1) : 0) : 0;
  P.floodC = r.pick([[1, 0.72, 0.42], [1, 0.82, 0.6], [0.75, 0.85, 1.0], [1, 0.6, 0.35]]);
  for (const k of ['trim', 'frame', 'grime', 'flood', 'floodC']) if (A[k] !== undefined) P[k] = A[k];
  // expressionist unease: nothing quite plumb
  const unease = walk ? 0 : (A.skew ?? o.skew ?? 1) * (b.fixed ? 0.5 : 1);
  P.skew = [r.range(-1, 1) * 0.012 * unease, r.range(-1, 1) * 0.012 * unease];
  P.taper = r() < 0.4 ? r.range(-0.03, 0.06) * unease : 0;
  P.twistStep = st.twistStep ?? r.range(0.6, 1.4);
  if (A.twistStep !== undefined) P.twistStep = A.twistStep;
  P.exposed = o.exposed || [true, true, true, true];
  P.front = o.front ?? 0;

  const form = formOf(b, W, D);
  if (form) return planForm(P, form, b);
  if (dormant) P.dormant = 7;
  if (st.special) { P.special = st.special; P.G = 0; P.S0 = st.storey; P.top = 0; P.variant = r.int(0, 2); if (A.variant !== undefined) P.variant = A.variant; P.clock = A.clock ?? 1; P.tiers = [{ k0: 0, k1: 1e9, x: 0, z: 0, w: W, d: D }]; P.crown = b.crown || ''; return P; }

  // vertical rhythm
  let G = st.ground * r.range(0.95, 1.08);
  if (H < G + st.storey * 0.8) G = Math.min(G, Math.max(2.8, H < 5.5 ? H : H - st.storey * 0.85));
  if (Math.min(W, D) < 5) G = Math.min(G, 3.6);
  P.top = Math.min(st.top ?? 0.8, H * 0.08);
  let S0 = st.storey * r.range(0.96, 1.06);
  const len = H - G - P.top;
  if (A.ground) { G = A.ground; const l2 = Math.max(1, H - G - P.top); P.n0 = Math.max(1, Math.round(l2 / S0)); S0 = l2 / P.n0; }
  else if (len > S0 * 0.6) { const f = fit(len, S0, 0.3); S0 = f.S; G += f.rest; P.n0 = f.n; } else { P.n0 = 0; G = Math.max(2.6, H - P.top); if (H - P.top < 2.6) { P.top = 0; } G = Math.min(G, st.ground * 1.3); }
  P.G = G; P.S0 = S0;

  // windows
  let wi = r.int(0, st.win.length - 1); if (A.win !== undefined) wi = A.win % st.win.length;
  const wd = { ...st.win[wi] };
  P.bay = r.range(st.bay[0], st.bay[1]); P.margin = Math.min(st.margin, W * 0.1);
  const altC = st.alt ? r.pick(PAL[st.alt]) : wd.alt === 8 ? shadec(P.col, 0.55) : wd.alt === 1 ? r.pick([shadec(P.col, 0.6), 0x3a4a40, 0x5a4a34, shadec(P.col, 0.75)]) : wd.alt === 3 || wd.alt === 2 ? P.trim : shadec(P.col, 0.82);
  P.win = { frame: P.frame, trimC: wd.trim === 6 ? r.pick(PAL.shop) : P.trim, trimS: P.trimS, altC, altS: st.alt && wd.alt === 1 ? 'bronze' : wd.alt === 2 || wd.alt === 3 ? P.trimS : surf, lit: st.lit ?? 1, ...wd };
  if (P.win.altS === 'bronze') P.win.altS = 'brass';
  if (wd.type === 3) P.win.frame = 0x24282a;
  if (wd.type === 1) P.win.frame = r.pick([0x2a2620, 0x3a3428, 0x4a4030, 0x23282a]);
  P.cell = st.cell[wi];
  P.cornice = r.pick(st.cornice); P.base = r.pick(st.base); if (A.base) P.base = A.base;
  P.word = P.sign || st.word || '';
  P.neon = r.pick(PAL.neon); P.neon2 = r.pick(PAL.neon);
  P.font = r.pick(['deco', 'cond', 'cond', 'slab', 'sans', 'fat']);
  if (style === 'deco' || style === 'theatre') P.font = r.pick(['deco', 'cond']);

  // massing, from the roof down
  P.tiers = tiers(P, A.tiers ? { ...st, tiers: A.tiers } : st, r, walk);
  for (const t of P.tiers) { t.cols = Math.max(1, Math.round((t.w - 2 * P.margin) / P.bay)); t.colz = Math.max(1, Math.round((t.d - 2 * P.margin) / P.bay)); }

  const want = A.crown || b.crown;
  let crown = want ? (ALIAS[want] || want) : r.pick(st.crown);
  if (!CROWNS.includes(crown)) crown = r.pick(st.crown);
  if (walk && !want) crown = 'flat';
  if (want === 'none' || b.crown === false) crown = 'none';
  P.crown = crown;
  if (crown === 'roofsign' && !P.word) P.word = st.word || r.pick(WORDS);
  P.escape = r() < (st.escape || 0); P.oriel = r() < (st.oriel || 0); P.balcony = r() < (st.balcony || 0);
  P.quoins = r() < (+st.quoins || 0); P.bands = r() < (st.bands || 0); P.ghost = r() < (st.ghost || 0);
  P.blade = !!P.sign ? (r() < 0.6 || !!st.blade || P.sign.length <= 6 && H > 14 && r() < 0.7) : !!st.blade && r() < 0.9 || r() < (st.signs || 0) * 0.4;
  if (A.blade !== undefined) P.blade = A.blade;
  if (P.blade && !P.word) P.word = r.pick(['ROOMS', 'HOTEL', 'BAR', 'CAFE', 'LOANS', 'DRUGS', 'EATS', 'PARK']);
  P.roofC = r.pick(style === 'gothic' || style === 'mansion' ? [...PAL.copper, ...PAL.slate] : PAL.slate);
  P.metalC = r.pick(PAL.bronze);
  for (const k of ['escape', 'oriel', 'balcony', 'quoins', 'bands', 'ghost', 'roofC', 'neon', 'font', 'clock']) if (A[k] !== undefined) P[k] = A[k];
  return P;
}

function tiers(P, st, r, walk) {
  const { W, D, n0 } = P, full = { k0: 0, k1: 1e9, x: 0, z: 0, w: W, d: D };
  const m = Math.min(W, D);
  if (walk || m < 12 || n0 < 7 || st.tiers === 'none') return [full];
  const out = [];
  if (st.tiers === 'ziggurat') {
    const steps = n0 > 16 ? 3 : n0 > 10 ? 2 : 1; let k = 0; const ins = [];
    let acc = 0; for (let i = 0; i < steps; i++) { acc += clamp(m * r.range(0.07, 0.11), 1.5, 4); ins.push(acc); }
    const asym = r() < 0.3;
    for (let i = steps - 1; i >= 0; i--) {
      const n = i === steps - 1 ? Math.max(2, Math.round(n0 * r.range(0.25, 0.45))) : r.int(2, 4), s = ins[i];
      out.push({ k0: k, k1: k + n, x: 0, z: asym ? -s * 0.5 : 0, w: W - 2 * s, d: D - 2 * s * (asym ? 0.75 : 1) }); k += n;
    }
    out.push({ ...full, k0: k });
  } else if (st.tiers === 'tower') {
    const s = clamp(m * r.range(0.16, 0.24), 2.5, 7), n = Math.max(3, Math.round(n0 * r.range(0.35, 0.6)));
    const tw = Math.max(7, W - 2 * s), td = Math.max(7, D - 2 * s);
    if (r() < 0.5 && n0 > 12) { out.push({ k0: 0, k1: 3, x: 0, z: 0, w: tw * 0.72, d: td * 0.72 }); out.push({ k0: 3, k1: n + 2, x: 0, z: 0, w: tw, d: td }); out.push({ ...full, k0: n + 2 }); }
    else { out.push({ k0: 0, k1: n, x: 0, z: r() < 0.5 ? (D - td) / 2 : 0, w: tw, d: td }); out.push({ ...full, k0: n }); }
  } else if (st.tiers === 'shoulder') {
    if (r() < 0.45) return [full];
    const s = clamp(m * 0.1, 1.8, 3.5), n = r.int(2, 4);
    out.push({ k0: 0, k1: n, x: 0, z: r() < 0.5 ? -s / 2 : 0, w: W - 2 * s, d: D - (r() < 0.5 ? 2 * s : s) });
    out[0].z = out[0].d > D - 2 * s + 0.01 ? -s / 2 : 0;
    out.push({ ...full, k0: n });
  }
  return out.length ? out : [full];
}

// ------------------------------------------------------------------ emit
// ctx: { lod, facades, signs, storeys (how many to provide), live (building is in motion) }
export function emit(P, ctx) {
  const B = new Builder({ ...ctx, r: rng(P.seed ^ 0x9e37) });
  B.P = P; B.use({ s: P.surf, c: P.col, s2: P.trimS, c2: P.trim });
  B.sub = k => rng((P.seed + k * 7919) >>> 0);
  B.maxK = Math.max(1, ctx.storeys ?? P.n0 + 2);
  B.live = !!ctx.live;
  if (P.special === 'spire') spire(B, P); else if (P.special === 'chimney') chimney(B, P);
  else if (P.special) emitForm(B, P);
  else { shaft(B, P); base(B, P); crown(B, P); extras(B, P); }
  if (P.dormant) cradle(B, P);
  if (ctx.damage) wreck(B, P);
  const out = B.done(); out.lights = B.lights; out.smoke = B.smoke || [];
  return out;
}

const yOf = (P, k) => -(P.top + (k + 1) * P.S0); // foot of storey k

function shaft(B, P) {
  const { st, S0 } = P, lod = B.lod, fd = B.fac(P.win);
  P.tiers.forEach((t, ti) => {
    const k1 = Math.min(t.k1, B.maxK); if (k1 <= t.k0) return;
    const last = t.k1 > 1e8, yTop = ti === 0 ? 0 : -(P.top + t.k0 * S0), yBot = -(P.top + k1 * S0);
    const blank = st.blankSides ? 0b1110 & ~(1 << P.front) : 0;
    const mo = { cols: t.cols, colz: t.colz, margin: P.margin, top: P.top, id: ti * 64, m: blank };
    const faces = [0, 1, 2, 3].map(i => B.face(t, i));

    if (lod === 2 || (lod === 1 && !B.live)) {
      // one mass for the whole tier
      const tpl = B.live || B.ctx.bent ? 'tower' : 'shell';
      if (last) { B.mode(V_SPAN); B.mass(tpl, t.x, Math.max(0, P.G - (P.base === 'none' ? 0 : 0.5)), t.z, t.w, yTop, t.d, fd, { ...mo, f: F_BIG, bot: 0.3 }); }
      else { B.mode(V_SPANB); B.mass(tpl, t.x, yBot, t.z, t.w, yTop, t.d, fd, { ...mo, f: F_BIG }); }
    } else {
      // storey by storey
      B.mode(V_SHAFT);
      if (ti === 0 && P.top > 0.01) B.put('box', t.x, -P.top, t.z, t.w, P.top, t.d, { fit: true, f: F_CORE, m: L.M_ROOFED });
      for (let k = t.k0; k < k1; k++) {
        const y = yOf(P, k), f = fd, cap = k === t.k0;
        const near = lod === 0;
        if (near) {
          // heart of the storey, seen only through gaps
          B.put('box', t.x, y + 0.02, t.z, t.w - 0.9, S0 - 0.04, t.d - 0.9, { fit: true, f: F_CORE, k: B.live ? L.K_MACHINE : 0, c: 0x1a1614, s: 'concrete', q: [1] });
          if (cap) B.put('box', t.x, y + S0 - 0.05, t.z, t.w, 0.05, t.d, { fit: true, k: L.K_ROOF, s: 'roof', c: 0x4a4846, f: F_CORE });
          if (B.live) B.put('slab', t.x, y, t.z, t.w - 0.02, 0.25, t.d - 0.02, { fit: true, f: F_CORE, c: shadec(P.col, 0.6) });
          for (const F of faces) nearFace(B, P, t, F, k, y, f, (blank >> F.i) & 1, mo.id);
        } else {
          B.mass(cap ? 'box' : 'slab', t.x, y, t.z, t.w, S0, t.d, f, { ...mo, key: k });
        }
      }
    }
    // dressing that belongs to the tier
    B.mode(V_SHAFT);
    if (lod < 2) dress(B, P, t, ti, faces, k1, yTop);
    else if (P.cornice.startsWith('cornice')) B.put('ledge', t.x, yTop - 0.9, t.z, t.w, 0.9, t.d, { fit: true, s: P.trimS, c: P.trim });
    // roof edge
    if (lod < 2 || ti === 0) edge(B, P, t, ti, yTop);
  });
}

function nearFace(B, P, t, F, k, y, fd, blank, idb) {
  const { S0 } = P, cols = F.i % 2 ? t.colz : t.cols, span = F.width - 2 * P.margin, cw = span / cols;
  const hidden = !P.exposed[F.i] && t.w >= P.W - 0.01 && !B.live;
  const w = P.win;
  // grouped and skipped windows, ribbon glazing and party walls keep their openings in the shader
  const flat = blank || hidden || (w.n || 1) > 1 || w.skip || w.alt === 8 || w.alt === 4;
  const idc = idb % 64, idr = Math.floor(idb / 64);
  if (flat) {
    F.put('quad', 0, y, 0, F.width, S0, 0.1, { k: L.K_FACADE, f: F_SX | (B.live ? F_SLIDE : 0), q: [fd, blank ? 0 : cols, 0, idb], r: [P.margin, 0, P.top, 0], key: k * 4 + F.i, m: 0 });
    if (B.live) F.put('wbox', 0, y, -0.5, F.width - 0.05, S0, 0.49, { f: F_SX | F_SLIDE, key: k * 4 + F.i });
    return;
  }
  const hw = cw * w.w / 2, sill = S0 * w.sill, h = S0 * w.h, depth = Math.max(0.18, w.depth ?? 0.22);
  // end piers
  for (const s of [-1, 1]) F.put('quad', s * (F.width / 2 - P.margin / 2), y, 0, P.margin, S0, 0.1, { f: F_SX });
  const tpl = P.cell;
  for (let c = 0; c < cols; c++) {
    const u = -span / 2 + (c + 0.5) * cw;
    const slide = B.live && ((c + k) % 3 === 0);
    F.put(tpl, u, y, 0, cw, S0, depth, { k: L.K_PANE, f: F_SX | (slide ? F_SLIDE : 0) | (B.live && !slide ? F_PUSH : 0), order: ((c * 7 + k * 3) % 5) / 5,
      q: [hw, sill, sill + h, fd], r: [c + idc + F.i * 64, k + idr * 64, cw, S0], key: k * 131 + c + F.i * 37 });
    if (B.live) F.put('wbox', u, y + 0.01, -depth - 0.3, cw - 0.02, S0 - 0.02, 0.28, { f: F_SX | (slide ? F_SLIDE : F_PUSH), order: ((c * 7 + k * 3) % 5) / 5, key: k * 131 + c + F.i * 37, c: shadec(P.col, 0.7) });
    // spandrel and other dressing in relief
    const mv = { f: F_SX | (B.live ? (slide ? F_SLIDE : F_PUSH) : 0), order: ((c * 7 + k * 3) % 5) / 5, key: k * 131 + c + F.i * 37 };
    if (w.alt === 1) {
      F.put('wbox', u, y + 0.08, 0, hw * 2, Math.max(0.2, sill - 0.16), 0.04, { ...mv, s: w.altS, c: w.altC, k: L.K_PANEL, q: [P.r % 2 ? 0.25 : hw * 2, sill, P.r % 2 ? 2 : 4, 0] });
      F.put('wbox', u, y + sill + h + 0.08, 0, hw * 2, Math.max(0.1, S0 - sill - h - 0.08), 0.04, { ...mv, s: w.altS, c: w.altC });
    } else if (w.alt === 7) {
      F.put('wbox', u, y + 0.25, 0, hw * 2 + 0.3, sill - 0.5, 0.04, { ...mv, c: w.altC });
    }
    if (w.trim === 6) for (const s of [-1, 1]) F.put('wbox', u + s * (hw * 1.5 + 0.05), y + sill, 0, hw, h, 0.05, { ...mv, s: 'paint', c: w.trimC, k: L.K_PANEL, q: [1, 0.08, 3, 0] });
    if (w.trim === 4 && tpl === 'cellF') F.put('pediment', u, y + sill + h + 0.3, 0, hw * 2 + 0.5, 0.4, 0.18, { ...mv, s: P.trimS, c: P.trim });
  }
}

// A vertical member running the height of a tier on face F.
function riser(B, P, t, k1, F, u, out, w, d, o = {}, tpl = 'wbox') {
  const yTop = -(P.top + t.k0 * P.S0) + (o.over || 0), last = t.k1 > 1e8;
  if (B.live) {
    for (let k = t.k0; k < k1; k++) F.put(tpl, u, yOf(P, k), out, w, P.S0 + (k === t.k0 ? (o.over || 0) : 0), d, { ...o, vm: V_SHAFT });
    return;
  }
  if (last) F.put(tpl, u, P.G - 0.2, out, w, yTop, d, { ...o, vm: V_SPAN });
  else F.put(tpl, u, -(P.top + k1 * P.S0), out, w, yTop, d, { ...o, vm: V_SPANB });
}

function dress(B, P, t, ti, faces, k1, yTop) {
  const { st, S0 } = P, lod = B.lod, r = B.sub(10 + ti);
  const trim = { s: P.trimS, c: P.trim };
  const outer = t.w >= P.W - 0.01;
  // cornice
  const ch = P.cornice === 'corniceL' ? 1.3 : P.cornice === 'cornice' ? 1.0 : P.cornice === 'band' ? 0.5 : 0.7;
  const heavy = P.cornice.startsWith('cornice');
  const cc = heavy && (P.style === 'tenement' || P.style === 'brownstone') && P.r % 3 ? { s: 'paint', c: [0x3a3a34, 0x4a3a2c, 0x2e3a34][P.r % 3] } : trim;
  B.put(ti > 0 && heavy ? 'corniceS' : P.cornice, t.x, yTop - ch * (ti ? 0.6 : 1), t.z, t.w, ch * (ti ? 0.6 : 1), t.d, { fit: true, ...cc });
  if (ti === 0 && heavy && P.top > 0.7) B.put('band', t.x, yTop - ch - 0.5, t.z, t.w, 0.25, t.d, { fit: true, ...trim });

  for (const F of faces) {
    const cols = F.i % 2 ? t.colz : t.cols, span = F.width - 2 * P.margin, cw = span / cols;
    const open = !outer || P.exposed[F.i];
    const main = F.i === P.front;
    if (!open && !B.live) continue;
    if (lod === 0 && ti === 0 && st.brackets && heavy) {
      const n = Math.floor(F.width / 1.1);
      for (let i = 0; i < n; i++) F.put('bracket', -F.width / 2 + (i + 0.5) * F.width / n, yTop - ch - 0.25, 0, 0.22, 0.75, P.cornice === 'corniceL' ? 0.85 : 0.5, cc);
      if (P.cornice !== 'corniceS') for (let u = -F.width / 2; u < F.width / 2 - 1; u += 4) { const w = Math.min(4, F.width / 2 - u); F.put('dentils', u + w / 2, yTop - ch * 0.62, 0.12, w, 0.22, 0.25, { ...cc, f: F_SX }); }
    }
    // piers between bays
    if (st.piers && !(st.blankSides && !main)) {
      const [pw, pd] = st.piers, every = P.style === 'deco' ? (P.r % 2 ? 1 : 2) : P.style === 'warehouse' || P.style === 'industrial' ? 1 : (st.piers[1] > 0.4 ? 2 : 1);
      if (lod === 0 || every > 1 || pd >= 0.4) for (let c = 0; c <= cols; c++) {
        if (c % every && c !== cols) continue;
        const u = -span / 2 + c * cw, end = c === 0 || c === cols;
        const over = P.style === 'deco' ? P.top + (c % 2 ? 0.8 : 1.8) + (ti === 0 ? 0.6 : 0) : P.style === 'gothic' ? P.top + 1.2 : 0;
        const w = Math.min(end ? pw * 1.5 : pw, cw * (1 - P.win.w) + 0.1 + (end ? 1 : 0));
        const uu = end ? Math.sign(u) * (F.width / 2 - Math.max(w, P.margin) / 2) : u;
        riser(B, P, t, k1, F, uu, -0.05, end ? Math.max(w, P.margin) : w, pd + (end ? 0.15 : 0) + 0.05, { over: P.walk ? Math.min(over, P.top) : over, c: P.style === 'deco' && c % 2 ? shadec(P.col, 1.08) : P.col }, lod === 0 ? 'wbevel' : 'wbox');
        if (P.style === 'gothic' && lod === 0 && !P.walk && (ti === 0 || c % 4 === 0)) F.prop('pinnacle', uu, yTop - (ti === 0 ? P.top : 0) + over, 0.2, { sc: [0.7, r.range(0.5, 0.8), 0.7], f: F_SPROUT, order: r() });
        if (P.style === 'deco' && !P.walk && lod === 0 && c % 2 === 0) F.put('wbox', uu, yTop - (ti === 0 ? P.top : 0) + over, 0.0, w * 0.5, 0.7, pd * 0.7, { ...trim });
      }
    }
    if (P.bands && lod === 0) for (let k = t.k0 + 1; k < k1; k++) if (st.bands >= 1 || k % 3 === 0) F.put('wband', 0, yOf(P, k) + S0 - 0.12, 0, F.width, 0.26, 0.14, { ...trim, f: F_SX });
    if (st.bands >= 1 && lod === 1) for (let k = t.k0 + 2; k < k1; k += 2) F.put('wbox', 0, yOf(P, k) + S0 - 0.1, 0, F.width, 0.22, 0.12, { ...trim, f: F_SX });

    const kEnd = Math.min(k1, Math.max(P.n0, 1) + (B.live ? 3 : 0));
    // fire escapes
    if (P.escape && (main ? P.r % 3 !== 0 || !P.exposed[(F.i + 1) % 4] : (F.i + P.r) % 2 === 0) && cols >= 2 && t.k1 - t.k0 > 1) {
      const nEsc = F.width > 26 ? 2 : 1;
      for (let e = 0; e < nEsc; e++) {
        const c = clamp(Math.round(cols * (nEsc === 2 ? 0.25 + e * 0.5 : 0.3 + (P.r % 5) / 10)), 1, cols - 1), u = -span / 2 + c * cw;
        const sc = [Math.min(1.25, Math.max(0.8, cw * 1.7 / 4.4)), S0 / 3.4, 1];
        for (let k = t.k0; k < k1; k++) {
          const y = yOf(P, k) + 0.35;
          F.prop(lod === 0 ? (k === t.k0 ? 'escapeTop' : 'escape') : 'escapeLo', u, y, 0.02, { sc: k === t.k0 && lod === 0 ? [sc[0], (S0 - 0.35 + (ti ? 0 : P.top)) / 3.6, 1] : sc, f: F_ATTACH | F_LOOSE });
        }
        if (lod === 0 && t.k1 > 1e8 && P.n0 > 0) F.prop('ladder', u - 1.6, yOf(P, P.n0 - 1) - 2.2, 0.9, { sc: [1, 0.85, 1], f: F_ATTACH });
      }
    }
    // oriels
    if (P.oriel && (main || (P.r + F.i) % 3 === 0) && cols >= 3) {
      const picks = cols >= 6 ? [1, cols - 2] : [cols >= 4 ? (P.r % 2 ? 0 : cols - 1) : 1];
      if (P.style === 'victorian' && cols >= 7) picks.push(Math.floor(cols / 2));
      for (const c of picks) {
        const u = -span / 2 + (c + 0.5) * cw, sx = Math.min(1.3, cw * 1.05 / 3.2), kA = t.k0 + (P.n0 > 4 ? 1 : 0), kB = Math.min(kEnd, P.n0);
        if (kB - kA < 1) continue;
        const oc = P.r % 2 ? P.trim : shadec(P.col, 0.9);
        for (let k = kA; k < kB; k++) {
          const on = r() < P.lit * 1.2;
          F.prop('oriel', u, yOf(P, k), 0, { sc: [sx, S0 / 3.4, 1], k: L.K_GLASS, q: [on ? r.range(0.6, 1.2) : 0, 1, 1, 0], s: P.r % 2 ? P.trimS : P.surf, c: oc, s2: 'paint', c2: P.frame, f: F_ATTACH });
        }
        F.prop('orielCap', u, yOf(P, kA) + S0, 0, { sc: [sx, 1, 1], ...trim, s2: 'copper', c2: P.roofC, f: F_ATTACH });
        F.prop('orielFoot', u, yOf(P, kB - 1) - 0.9, 0, { sc: [sx, 0.9, 1], ...trim, f: F_ATTACH });
      }
    }
    if (P.balcony && main) for (let k = t.k0 + 1; k < Math.min(k1, lod ? 14 : k1); k++) {
      if (k % 2 && P.r % 2) continue;
      for (let c = (k + P.r) % 2; c < cols; c += P.r % 3 ? 2 : 3) F.prop(lod === 0 ? 'balcony' : 'balconyLo', -span / 2 + (c + 0.5) * cw, yOf(P, k) + S0 * P.win.sill - 0.16, 0, { sc: [Math.min(1, cw / 3.1), 0.9, 0.8], ...trim, f: F_ATTACH | F_LOOSE });
    }
    if (lod === 0) {
      for (let k = t.k0; k < k1; k++) if (['tenement', 'warehouse', 'brownstone', 'industrial', 'victorian'].includes(P.style)) F.prop('downpipe', -F.width / 2 + 0.35, yOf(P, k), 0, { sc: [1.2, S0 / 3.4, 1.2] });
      if (P.quoins) for (let k = t.k0; k < k1; k++) { const [x, z] = F.at(F.width / 2, 0); B.prop('quoins', x, yOf(P, k), z, { yaw: F.yaw, sc: [1.3, S0 / 3.4, 1.3], ...trim }); }
    }
    if (st.buttress && outer && lod < 2) for (const s of [-1, 1]) F.put('buttress', s * (F.width / 2 - 0.45), 0, -0.05, 0.9, Math.min(P.G + S0 * 1.5, P.H * 0.4), 0.8, { vm: V_BASE, c: shadec(P.col, 0.95), f: L.F_HUNG });
    if (st.pipes && !main && lod < 2) {
      const u = r.range(-0.3, 0.3) * F.width;
      for (let i = 0; i < 3; i++) riser(B, P, t, k1, F, u + i * 0.7, 0.5, 0.45 - i * 0.1, 0.45 - i * 0.1, { s: i === 1 ? 'metal' : 'iron', c: i === 1 ? 0x6a4a38 : 0x3a3c3c, over: P.walk ? 0 : 1.5 }, 'cyl8');
    }
    // faded advertisement painted on a flank
    if (P.ghost && !main && outer && F.i === ((P.front + 1 + (P.r % 2) * 2) % 4) && k1 - t.k0 >= 2 && lod < 2) {
      const word = P.sign || ['STORAGE', 'FURNITURE', 'COAL & ICE', 'MOVERS', 'BONDED', 'TEXTILES', 'PRINTING', 'SOAP', 'COFFEE', 'PIANOS'][P.r % 10];
      const w = Math.min(F.width * 0.8, 18), h = Math.min(S0 * 1.6, w / 3.2), pd = (st.piers ? st.piers[1] + 0.15 : 0) + 0.04, y = yTop - (ti ? 0 : P.top) - h - 1.2;
      F.put('wbox', 0, y, 0, w + 1, h + 0.8, pd, { f: F_SX });
      const [x, z] = F.at(0, pd + 0.02);
      B.text('decal', x, y + 0.4, z, w, h, 0.1, word, { yaw: F.yaw, style: 4, gain: 0, c: 0xb8b0a0, font: P.r % 2 ? 'slab' : 'fat', f: F_SX });
    }
  }
}

function edge(B, P, t, ti, yTop) {
  const { st } = P, lod = B.lod;
  let ph = P.walk ? 0.45 : (st.parapet ?? 0.8) * (ti ? 0.8 : 1);
  const pitched = ti === 0 && ['mansard', 'hip', 'gable', 'pyramid', 'sawtooth'].includes(P.crown);
  if (pitched) return;
  if (ti === 0 && (st.balustrade || P.crown === 'balustrade') && !P.walk) {
    if (lod === 2) { B.put('parapet', t.x, yTop, t.z, t.w, 0.9, t.d, { fit: true, s: P.trimS, c: P.trim }); return; }
    for (let i = 0; i < 4; i++) {
      const F = B.face(t, i), n = Math.max(1, Math.round(F.width / 2.4)), w = F.width / n;
      if (lod === 0) for (let j = 0; j < n; j++) F.prop('baluster', -F.width / 2 + (j + 0.5) * w, yTop, -0.2, { sc: [w / 2, 1, 1.2], s: P.trimS, c: P.trim, f: F_SX });
      else F.put('wbox', 0, yTop, -0.35, F.width, 0.95, 0.3, { s: P.trimS, c: P.trim, f: F_SX, k: L.K_PANEL, q: [0.3, 5, 2, 0] });
      for (let j = 0; j <= n; j += Math.max(1, Math.round(n / 4))) { F.put('box', -F.width / 2 + j * w + (j === 0 ? 0.25 : j >= n ? -0.25 : 0), yTop, -0.2, 0.5, 1.15, 0.5, { s: P.trimS, c: P.trim }); if (lod === 0) F.prop('urn', -F.width / 2 + clamp(j * w, 0.25, F.width - 0.25), yTop + 1.15, -0.2, { s: P.trimS, c: P.trim, f: F_SPROUT | F_LOOSE, order: j / n }); }
    }
    return;
  }
  if (ph <= 0) return;
  if (lod === 2 && ph < 0.7) return;
  B.put('parapet', t.x, yTop, t.z, t.w, ph, t.d, { fit: true });
  if (P.style === 'gothic' && !P.walk && lod === 0) for (let i = 0; i < 4; i++) { const F = B.face(t, i), n = Math.max(1, Math.round(F.width / 4)); for (let j = 0; j < n; j++) F.prop('merlons', -F.width / 2 + (j + 0.5) * F.width / n, yTop + ph, -0.15, { sc: [F.width / n / 4, 0.6, 0.7] }); }
}

// ------------------------------------------------------------------ street storey
function base(B, P) {
  const { G, W, D, st } = P, lod = B.lod, r = B.sub(100);
  if (G < 0.5) return;
  if (P.base === 'none') { if (lod < 2) { B.mode(V_BASE); B.put('bandW', 0, G - 0.1, 0, W, 0.4, D, { fit: true, s: P.trimS, c: P.trim }); } return; }
  B.mode(V_BASE);
  const m = { x: 0, z: 0, w: W, d: D };
  const stone = st.stoneBase || ['lobby', 'portal', 'grand'].includes(P.base);
  const bc = stone ? { s: P.r % 2 ? 'granite' : 'ashlar', c: P.r % 2 ? shadec(r.pick(PAL.grey), 0.8) : shadec(P.trim, 0.85) } : { s: P.surf, c: shadec(P.col, 0.92) };
  if (P.style === 'deco') { bc.s = 'granite'; bc.c = r.pick([0x3a3a3c, 0x4a2e2a, 0x2e3a36, 0x6a645a]); }
  const kind = P.base;
  const trim = { s: P.trimS, c: P.trim };

  let gd;
  if (kind === 'shops') gd = { w: 0.86, h: 0.6, sill: 0.1, type: 2, set: 3, px: 2, py: 1, fw: 0.08, frame: r.pick(PAL.shop), depth: 0.3, room: 6, dress: 0, alt: 0 };
  else if (kind === 'lobby' || kind === 'portal') gd = { w: 0.6, h: 0.62, sill: 0.14, type: 5, set: 24, shape: kind === 'portal' || P.r % 2 ? 1 : 0, px: 3, py: 3, frame: 0x4a3a24, depth: 0.45, room: 7, dress: 0, trim: 3, trimC: P.trim, alt: 4, k: 0.7 };
  else if (kind === 'grand') gd = { w: 0.4, h: 0.6, sill: 0.2, type: 0, set: 4, shape: 1, px: 2, py: 4, frame: P.frame, depth: 0.35, trim: 3, trimC: P.trim, alt: 4, lit: 1.5 };
  else if (kind === 'dock') gd = { w: 0.7, h: 0.72, sill: 0.0, type: 6, frame: r.pick([0x2e322e, 0x3a2620, 0x262a30, 0x3c3830]), depth: 0.3, skip: 0.35, alt: 2, altC: shadec(P.col, 0.8), altS: P.surf };
  else if (kind === 'marquee') gd = { w: 0.7, h: 0.5, sill: 0.02, type: 5, set: 24, px: 4, py: 1, frame: 0x6a5030, depth: 0.5, room: 6, dress: 0 };
  else gd = { ...P.win, w: Math.min(P.win.w, 0.5), h: 0.5, sill: kind === 'stoop' ? 0.36 : 0.25, bars: kind === 'entry' ? 1 : 0, n: 1, alt: kind === 'stoop' ? 4 : 0, lit: 1.2 };
  const bayG = kind === 'shops' ? r.range(4.5, 6.5) : kind === 'dock' ? 6 : kind === 'lobby' || kind === 'portal' ? Math.max(3.6, P.bay * 1.6) : kind === 'marquee' ? 5 : P.bay;
  const fd = B.fac(gd), mg = 0.5;
  const cols = Math.max(1, Math.round((W - 2 * mg) / bayG)), colz = Math.max(1, Math.round((D - 2 * mg) / bayG));
  let blank = 0; for (let i = 0; i < 4; i++) if (!P.exposed[i] || ((kind === 'marquee' || kind === 'stoop') && i !== P.front)) blank |= 1 << i;
  const capH = 0.5;

  if (lod > 0 || kind === 'dock' || kind === 'entry' || kind === 'stoop' || kind === 'grand') {
    B.mass('box', 0, 0, 0, W, G, D, fd, { ...bc, cols, colz, margin: mg, rows: 1, top: capH, bot: 0, m: blank, id: 64 * 20, f: F_BIG });
  } else {
    // real depth at arm's length
    const rec = kind === 'shops' ? 0.35 : 0.6;
    B.put('box', 0, 0, 0, W - rec * 2 - 0.1, G, D - rec * 2 - 0.1, { ...bc, fit: true, f: F_CORE });
    B.put('box', 0, G - capH, 0, W, capH, D, { ...bc, fit: true, f: F_CORE, m: L.M_ROOFED });
    for (let i = 0; i < 4; i++) {
      const F = B.face(m, i), n = i % 2 ? colz : cols, span = F.width - 2 * mg, cw = span / n, ch = G - capH;
      if ((blank >> i) & 1) { F.put('wbox', 0, 0, -rec - 0.06, F.width, ch, rec + 0.06, { ...bc, f: F_SX }); continue; }
      for (const s of [-1, 1]) F.put('wbox', s * (F.width / 2 - mg / 2), 0, -rec - 0.06, mg, ch, rec + 0.06, { ...bc, f: F_SX });
      for (let c = 0; c < n; c++) {
        const u = -span / 2 + (c + 0.5) * cw, mid = c === Math.floor(n / 2) && i === P.front;
        if (kind === 'shops') shop(B, P, F, u, cw, ch, rec, r, c === Math.floor(n / 2) && i === P.front && n > 2, mid);
        else {
          const d2 = mid ? B.fac({ ...gd, type: 5, w: 0.7, h: 0.78, sill: 0, px: 4, py: 2, set: 24, k: 1 }) : fd, g2 = mid ? { w: 0.7, h: 0.78, sill: 0 } : gd;
          F.put(mid ? 'cellF' : 'cell', u, 0, 0, cw, ch, rec, { ...bc, k: L.K_PANE, f: F_SX, q: [cw * g2.w / 2, ch * g2.sill, ch * (g2.sill + g2.h), d2], r: [c + i * 64, 200 + 160, cw, ch] });
          if (!mid && P.style !== 'theatre') F.box(u - cw / 2, 0, 0.5, ch, 0.18, { s: bc.s, c: shadec(bc.c, 1.15) });
        }
      }
    }
  }
  // masonry that fills whatever a whole number of storeys leaves over
  B.put('walls', 0, G - 0.05, 0, W - 0.04, 0.02, D - 0.04, { ...bc, vm: L.V_FILL, fit: true, f: F_BIG, ...(lod < 2 ? { k: L.K_PANEL, q: [2.4, 0.6, 0, 0] } : {}) });
  // the course that caps the street storey hides the joint where storeys come through
  const course = lod === 2 ? 'band' : stone || kind !== 'shops' ? 'corniceS' : 'bandW';
  B.put(course, 0, G - (course === 'corniceS' ? 0.6 : 0.45), 0, W, 0.6, D, { fit: true, ...trim });
  if (lod === 2) { if (kind === 'marquee' || kind === 'lobby') marquee(B, P, B.face(m, P.front), r, kind); return; }
  if ((kind === 'grand' || kind === 'stoop' || kind === 'entry') && lod === 0) B.put('plinth', 0, 0, 0, W, 0.5, D, { fit: true, s: 'granite', c: 0x4a4846 });

  const F = B.face(m, P.front);
  if (lod > 0 && kind === 'shops') for (let i = 0; i < 4; i++) {
    if ((blank >> i) & 1) continue; const Fi = B.face(m, i), n = i % 2 ? colz : cols, cw = (Fi.width - 2 * mg) / n, rr = B.sub(200 + i);
    for (let c = 0; c < n; c++) shopDress(B, P, Fi, -(Fi.width - 2 * mg) / 2 + (c + 0.5) * cw, cw, G - capH, rr, c === Math.floor(n / 2) && i === P.front);
  }
  if (kind === 'lobby' || kind === 'marquee') marquee(B, P, F, r, kind);
  if (kind === 'portal' || kind === 'grand') portal(B, P, F, r, kind);
  if (kind === 'entry') {
    const u = (r.int(0, 2) - 1) * Math.min(3, W * 0.25) * (cols > 2 ? 1 : 0);
    doorway(B, P, F, u, 0.3, 1.5, 2.7, r);
    F.put('steps', u, 0, 0, 2.4, 0.3, 0.7, { s: 'concrete', c: 0x77736c });
  }
  if (kind === 'stoop') {
    const houses = Math.max(1, Math.round(F.width / (st.row || 7))), hw = F.width / houses;
    for (let h = 0; h < houses; h++) {
      const u0 = -F.width / 2 + h * hw, s = (h + P.r) % 2 ? 1 : -1, u = u0 + hw / 2 + s * (hw / 2 - 1.6);
      if (hw < 4) continue;
      const lift = Math.min(1.4, G * 0.3);
      if (lod === 0) F.prop('stoop', u, 0, 0, { sc: [0.9, lift / 1.4, 0.85], c: shadec(P.col, 1.05) }); else F.put('wedge', u, 0, 0, 2, lift, 2.5, {});
      doorway(B, P, F, u, lift, 1.3, Math.min(2.7, G - lift - 0.7), r, true);
      if (h > 0) F.box(u0, 0, 0.3, G, 0.12, { c: shadec(P.col, 0.8) });
      if (lod === 0) { const a = s > 0 ? u0 + 0.3 : u + 1.4, len = hw - 3.4; if (len > 1) F.prop('rail', a + len / 2, 0, 1.6, { sc: [len / 3, 1, 1] }); }
    }
  }
  if (kind === 'dock') {
    const n = Math.max(1, Math.floor(F.width / 9));
    for (let i = 0; i < n; i++) {
      const u = -F.width / 2 + (i + 0.5) * F.width / n;
      F.put('wbox', u, G - 1.1, 0, 5, 0.15, 1.8, { s: 'corrugated', c: 0x55585a, tilt: 0.12 });
      if (lod === 0) { F.prop('wallamp', u + 3, 2.6, 0, { c2: 0xffc880, r: [0, 0, 0, 2] }); F.box(u, 0, 4.6, 1.0, 1.4, { s: 'concrete', c: 0x66635e }); }
    }
    if (P.sign || r() < 0.5) { const [x, z] = F.at(0, 0.32); B.text('signwall', x, G + 0.25, z, Math.min(F.width * 0.7, 12), 1.3, 0.1, P.sign || r.pick(['STORAGE', 'FREIGHT', 'WAREHOUSE', 'COAL', 'IRON WORKS', 'MILL', 'FOUNDRY', 'ICE']), { yaw: F.yaw, style: 1, gain: 0.5, c: 0x1c1a18, c2: 0xa89c80, font: 'slab' }); }
  }
  // a painted name over the door for anyone who asked for one and has no other place for it
  if (P.sign && (kind === 'entry' || kind === 'stoop')) { const [x, z] = F.at(F.width * 0.22, 0.05); B.text('signwall', x, G - 1.25, z, Math.min(5, F.width * 0.4), 0.75, 0.12, P.sign, { yaw: F.yaw, style: P.r % 2 ? 0 : 1, c: P.r % 2 ? P.neon : 0xd8c8a0, c2: 0x1a1c1a, font: P.font }); }
}

function doorway(B, P, F, u, y, w, h, r, fancy) {
  const fd = B.fac({ type: 4, frame: r.pick([0x3a1c14, 0x1c2a22, 0x2a2018, 0x1a1a1e]), w: 0.8, h: 0.9, sill: 0, bars: r() < 0.5 ? 1 : 0, depth: 0.3 });
  const trim = { s: P.trimS, c: P.trim };
  if (B.lod === 0) F.put('cellF', u, y, 0.32, w + 0.5, h + 0.45, 0.3, { ...trim, k: L.K_PANE, q: [w / 2, 0.001, h, fd], r: [u, 300, w + 0.5, h + 0.45] });
  else F.put('quad', u, y, 0.04, w + 0.4, h + 0.3, 0.1, { ...trim, k: L.K_FACADE, q: [fd, 1, 0, 5], r: [0, 1, 0, 0] });
  if (B.lod === 0) {
    for (const s of [-1, 1]) F.put('box', u + s * (w / 2 + 0.25), y, 0.16, 0.12, h + 0.45, 0.32, trim);
    F.put('box', u, y + h + 0.45, 0.25, w + 1.1, 0.25, 0.6, trim);
    if (fancy) F.put(P.r % 2 ? 'pediment' : 'hood', u, y + h + 0.7, 0, w + 1.0, 0.6, 0.4, trim);
    F.prop('wallamp', u + w / 2 + 0.75, y + 1.9, 0, { c2: 0xffc070, r: [0, 0, 0, 2.2], sc: 0.8 });
  }
  const [x, z] = F.at(u, 1.2); B.lights.push({ x, y: y + 2.4, z, c: 0xffb868, k: 0.5 });
}

// One shop: stall riser, plate glass, recessed door, fascia with its name.
function shop(B, P, F, u, cw, ch, rec, r, isDoor, named) {
  const col = r.pick(PAL.shop), paint = { s: 'paint', c: col };
  if (isDoor) {
    F.put('wbox', u, 0, -rec - 0.06, cw, ch, rec + 0.06, { f: F_SX, s: P.surf, c: P.col });
    doorway(B, P, F, u, 0, 1.6, Math.min(2.9, ch - 0.6), r, true); return;
  }
  const word = named && P.word ? P.word : r.pick(WORDS);
  const fascia = clamp(ch * 0.2, 0.6, 0.95), gh = ch - fascia, pier = 0.22;
  const open = r() < 0.72 || named;
  const fd = B.fac({ type: open ? 2 : (r() < 0.5 ? 6 : 2), set: 10 + roomFor(word, r), frame: open ? col : 0x34383a, px: cw > 5 ? 3 : 2, py: 1, fw: 0.07, room: 6, lit: open ? 3 : 0, k: r() < 0.5 ? 1.1 : 0.8, dress: 0 });
  const w = cw - pier * 2;
  F.put('cell', u, 0, 0, cw, gh, rec, { ...paint, k: L.K_PANE, f: F_SX, q: [w / 2 - 0.05, 0.55, gh - 0.12, fd], r: [Math.round(u * 3) + 50, 400 + F.i, cw, gh + 0.4] });
  F.box(u, gh, cw, fascia, 0.12, { ...paint, f: F_SX });
  F.box(u, ch - 0.14, cw + 0.02, 0.16, 0.3, { s: P.trimS, c: P.trim, f: F_SX });
  for (const s of [-1, 1]) { F.box(u + s * (cw / 2 - pier / 2), 0, pier, ch, 0.16, paint); F.put('bracket', u + s * (cw / 2 - pier / 2), gh - 0.1, 0.1, pier, fascia * 0.9, 0.22, paint); }
  F.box(u, 0.5, w, 0.08, 0.1, { s: 'trim', c: P.trim, f: F_SX });
  // door frame drawn over the glass
  const du = u + (r() < 0.5 ? -1 : 1) * (w / 2 - 0.75);
  F.box(du, 0, 1.15, 2.35, 0.04, { ...paint, out: -rec + 0.01, t: 'wbox', k: L.K_PANEL, q: [1.15, 2.35, 5, 0] });
  F.box(du, 0.9, 0.8, 1.25, 0.02, { out: -rec + 0.05, t: 'wbox', k: L.K_GLASS, c: 0xffd9a0, q: [open ? 0.5 : 0, 2, 0, 0] });
  shopDress(B, P, F, u, cw, ch, r, named, { word, col, open, fascia });
}

function shopDress(B, P, F, u, cw, ch, r, named, s) {
  const word = s?.word || (named && P.word ? P.word : r.pick(WORDS)), col = s?.col || r.pick(PAL.shop), open = s ? s.open : r() < 0.75;
  const fascia = s?.fascia || clamp(ch * 0.2, 0.6, 0.95), gh = ch - fascia;
  const style = r.pick([0, 1, 1, 2, 1, 0]), neon = r.pick(PAL.neon), font = r.pick(['cond', 'slab', 'sans', 'fat', 'deco']);
  const [x, z] = F.at(u, s ? 0.12 : 0.0);
  const sw = Math.min(cw - 0.6, Math.max(2.2, word.length * 0.62 + 0.8));
  if (B.lod === 0 || named || r() < 0.6) B.text('signwall', x, gh + 0.06, z, sw, fascia - 0.24, 0.08, word, { yaw: F.yaw, style, font, gain: open ? (style === 1 ? 0.8 : 0.75) : 0.05,
    c: style === 1 ? r.pick([0xd8c088, 0xc8a050, 0xe0d8c8]) : style === 2 ? r.pick([0xffe8c0, 0xfff0d8, 0xffd0a0]) : neon, c2: style === 1 ? col : 0x141414, flicker: style === 0 && r() < 0.15 ? r.range(1, 50) : 0 });
  if (r() < 0.4) { const [a, b] = r.pick(PAL.awning); F.prop('awning', u, gh - 1.05, 0.1, { sc: [(cw - 0.5) / 3, 0.85, r.range(0.8, 1.1)], k: L.K_CLOTH, c: a, c2: b, q: [a === b ? 0 : 0.3, open ? 0.5 : 0.1]}); }
  else if (open && B.lod === 0 && r() < 0.35) { const [x2, z2] = F.at(u + cw * 0.15, -0.3); B.text('quad', x2, 1.5, z2, 1.1, 0.45, 0.1, r.pick(['OPEN', 'EAT', 'BAR', 'OPEN']), { yaw: F.yaw, style: 0, c: r.pick(PAL.neon), c2: 0x000000, gain: 0.8, font: 'deco' }); }
  if (open) { const [lx, lz] = F.at(u, 1.5); B.lights.push({ x: lx, y: 2.2, z: lz, c: style === 0 ? mixc(neon, 0xffd0a0, 0.5) : 0xffcf90, k: 0.8 }); }
}

function marquee(B, P, F, r, kind) {
  const big = kind === 'marquee', w = big ? Math.min(F.width * 0.7, 14) : Math.min(F.width * 0.4, 6), d = big ? 3.4 : 2.8, y = Math.min(3.3, P.G - 1.6), h = big ? 1.5 : 0.6;
  const word = P.word || (big ? 'THEATRE' : '');
  const body = { s: 'paint', c: big ? r.pick([0x5a1a18, 0x1e2a3a, 0x2a2a2a]) : r.pick([0x1e2a24, 0x3a1a1a, 0x22242a]) };
  if (B.lod === 2) { F.put('wbox', 0, y, 0, w, h, d, { k: L.K_GLOW, c: 0xffd8a0, q: [0.5] }); return; }
  F.put('wbox', 0, y, 0, w, h, d, body);
  F.put('box', 0, y - 0.04, d / 2, w - 0.3, 0.05, d - 0.3, { k: L.K_BULBS, c: 0xffd9a0, c2: 0x2a2018, q: [big ? 0.45 : 0.6, 1.1, 0, 0] });
  for (const yy of [y - 0.02, y + h - 0.14]) {
    F.put('wbox', 0, yy, d, w + 0.1, 0.16, 0.06, { k: L.K_BULBS, c: 0xffc880, c2: 0x201810, q: [0.16, 1.3, big ? 6 : 0, 0] });
  }
  const [x, z] = F.at(0, d + 0.01);
  if (big) {
    const lines = r.pick(['NOW SHOWING\nLATE SHOW', 'TONIGHT ONLY\nDOUBLE BILL', 'MATINEE DAILY\nNEWSREEL', 'CONTINUOUS\nPERFORMANCES', 'ALL SEATS 25c\nLAST WEEK']);
    B.text('quad', x, y + 0.16, z, w - 0.3, h - 0.32, 0.1, word && word !== 'THEATRE' && P.sign ? word : lines, { yaw: F.yaw, style: 2, c: 0xfff0d0, gain: 1.1, font: 'cond' });
    for (const s of [-1, 1]) { const [sx, sz] = F.at(s * (w / 2 + 0.01), d / 2); B.text('quad', sx, y + 0.16, sz, d - 0.3, h - 0.32, 0.1, s > 0 ? 'NOW\nPLAYING' : 'COMING\nSOON', { yaw: F.yaw + s * PI / 2, style: 2, c: 0xfff0d0, gain: 1.1 }); }
    if (B.lod === 0) {
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const u = s * (w / 2 + 1.0 + i * 1.5); if (Math.abs(u) < F.width / 2 - 0.8) { F.box(u, 0.9, 1.1, 1.7, 0.12, { s: 'brass', c: 0x8a6a38 }); F.put('quad', u, 1.0, 0.13, 0.9, 1.5, 0.1, { k: L.K_POSTER, c: 0xc8a060, c2: 0x401818, q: [1 + ((i + P.r) % 3), 0.8], seed: i * 3 + s + 10 }); } }
      F.put('cyl8', 0, 0, 1.2, 1.6, 2.6, 1.6, { s: 'brass', c: 0x6a5030 }); F.put('cyl8', 0, 1.1, 1.2, 1.64, 1.0, 1.64, { k: L.K_GLOW, c: 0xffc880, q: [0.5] });
    }
  } else {
    if (word) B.text('quad', x, y + 0.13, z, w - 0.4, h - 0.26, 0.1, word, { yaw: F.yaw, style: 0, c: 0xffd8a0, c2: body.c, gain: 0.8, font: 'deco' });
    if (B.lod === 0) for (const s of [-1, 1]) { F.put('cyl8', s * (w / 2 - 0.2), 0, d - 0.2, 0.1, y, 0.1, { s: 'brass', c: 0x8a6a38 }); }
  }
  if (B.lod === 0 && !big) for (const s of [-1, 1]) F.prop('wallamp', s * (w / 2 + 0.8), 2.3, 0, { c2: 0xffc880, r: [0, 0, 0, 2.5], sc: 1.3 });
  const [lx, lz] = F.at(0, d * 0.7); B.lights.push({ x: lx, y: y - 0.5, z: lz, c: 0xffc888, k: big ? 2 : 1.2 });
}

function portal(B, P, F, r, kind) {
  const trim = { s: P.trimS, c: P.trim }, G = P.G, lod = B.lod;
  if (kind === 'grand' || P.st.portico) {
    const n = F.width > 16 ? 6 : 4, w = Math.min(F.width * 0.5, n * 2.6), d = 2.4;
    const hh = P.st.portico && P.n0 >= 2 ? Math.min(G + P.S0 - 0.8, 8.5) : G - 0.5;
    F.put('steps', 0, 0, d, w + 1, 0.6, 1.2, trim); F.put('wbox', 0, 0, 0, w + 1, 0.6, d, trim);
    for (let i = 0; i < n; i++) F.prop(lod === 0 ? 'column' : 'columnS', -w / 2 + 0.5 + i * (w - 1) / (n - 1), 0.6, d - 0.5, { sc: [0.8, (hh - 0.6) / 6, 0.8], ...trim });
    F.put('wbox', 0, hh, 0, w + 0.6, 0.9, d + 0.2, trim);
    F.put('gableZ', 0, hh + 0.9, d / 2 + 0.1, w + 1.0, w * 0.2, d + 0.5, { s: 'slate', c: P.roofC, s2: P.trimS, c2: P.trim });
    if (P.sign) { const [x, z] = F.at(0, d + 0.22); B.text('quad', x, hh + 0.1, z, w * 0.8, 0.7, 0.1, P.sign, { yaw: F.yaw, style: 1, c: 0x2a2620, c2: P.trim, gain: 0.6, font: 'fat' }); }
    doorway(B, P, F, 0, 0.6, 2.0, 3.2, r, false);
  } else {
    const w = Math.min(5, F.width * 0.4), h = G + Math.min(P.S0, 3) * (P.n0 > 1 ? 0.8 : 0) - 0.3, goth = P.style === 'gothic';
    F.put(goth ? 'archP' : 'arch', 0, 0, 0.5, w, h, 1.0, { ...trim, c: shadec(P.trim, 0.95) });
    const fd = B.fac({ type: 5, set: 24, w: 0.74, h: 0.9, sill: 0, shape: goth ? 2 : 1, px: 4, py: 4, frame: 0x5a4428, depth: 0.05, room: 8, k: 1.1, lit: 3 });
    F.put('quad', 0, 0, 0.03, w, h, 0.1, { s: 'granite', c: 0x2a2826, k: L.K_FACADE, q: [fd, 1, 0, 9], r: [0, 1, 0, 0] });
    if (goth) { F.put('gableZ', 0, h, 0.5, w, w * 0.7, 1.0, { ...trim }); for (const s of [-1, 1]) F.prop('pinnacle', s * w / 2, h - 0.5, 0.6, { sc: 0.8, ...trim }); }
    else { F.put('ziggurat', 0, h, 0, w, 2.2, 0.8, trim); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.box(s * (w / 2 + 0.2 + i * 0.4), 0, 0.4, h - i * 0.8, 0.9 - i * 0.25, { s: i === 1 ? 'brass' : P.trimS, c: i === 1 ? P.metalC : P.trim }); }
    if (P.sign) { const [x, z] = F.at(0, 1.02); B.text('signwall', x, h - 0.05 - Math.max(0.5, h * 0.09), z, w * 0.9, Math.max(0.5, h * 0.09), 0.08, P.sign, { yaw: F.yaw, style: 1, c: 0xd8b060, c2: 0x1a1816, gain: 0.9, font: 'deco' }); }
  }
  const [lx, lz] = F.at(0, 2.5); B.lights.push({ x: lx, y: 3.5, z: lz, c: 0xffc080, k: 1.3 });
}

// ------------------------------------------------------------------ roofs
function crown(B, P) {
  const t = P.tiers[0], lod = B.lod, r = B.sub(300), { w, d } = t, m = Math.min(w, d);
  B.mode(V_TOP, F_SPROUT);
  const trim = { s: P.trimS, c: P.trim }, roofM = { s: PAL.copper.includes(P.roofC) ? 'copper' : 'slate', c: P.roofC };
  const at = (fx, fz) => [t.x + fx * w / 2, t.z + fz * d / 2];
  const sp = (k = r()) => { B.order = k; return B; };
  const F = B.face(t, P.front);
  let c = P.crown;
  if (c === 'none') return;
  const clutter = (n, avoid = 0) => {
    if (lod === 2) { if (n > 3 && m > 8) { const [x, z] = at(r.range(-0.4, 0.4), r.range(-0.4, 0.4)); B.put('shell', x, 0, z, 3, 3, 3.4, { c: shadec(P.col, 0.8) }); } return; }
    const spots = [];
    const spot = (rad, edgeK = 0) => { for (let i = 0; i < 8; i++) { const lim = [w / 2 - rad - 0.8, d / 2 - rad - 0.8]; if (lim[0] < 0 || lim[1] < 0) return null;
      let x = r.range(-1, 1) * lim[0], z = r.range(-1, 1) * lim[1];
      if (edgeK > 0.9) { if (r() < 0.5) x = Math.sign(x || 1) * lim[0]; else z = Math.sign(z || 1) * lim[1]; }
      if (edgeK > 1.5) { x = Math.sign(x || 1) * lim[0]; z = Math.sign(z || 1) * lim[1]; } // corners only: the middles of the edges are crossings
      if (avoid && Math.hypot(x, z) < avoid + rad) continue;
      if (spots.some(s => Math.hypot(s[0] - x, s[1] - z) < s[2] + rad)) continue; spots.push([x, z, rad]); return [t.x + x, t.z + z]; } return null; };
    return { spot };
  };
  const scatter = (n, o = {}) => {
    const C = clutter(n, o.avoid || 0); if (!C) return;
    const ek = o.corners ? 2 : o.edge ? 1 : 0; let s;
    const yaw4 = () => r.int(0, 3) * PI / 2;
    if (!o.edge && (s = C.spot(2.2))) sp(0.1).prop('hut', s[0], 0, s[1], { yaw: yaw4(), c: shadec(P.col, 0.85), s2: 'tar', c2: 0xffb060, r: [0, 0, 0, 1.5] });
    if (o.tank && (s = C.spot(2.4))) { const k = r.range(0.9, 1.35); sp(0.3).prop(lod === 0 ? 'wtank' : 'wtankLo', s[0], 0, s[1], { sc: k, yaw: r() * 6, s: 'wood', c: r.pick([0x6a5444, 0x5a4a40, 0x74604c]), s2: 'tar', c2: 0x3a3634, f: F_LOOSE }); }
    for (let i = 0; i < n; i++) {
      const pick = r(); B.order = r();
      if (pick < 0.25) { if ((s = C.spot(1, ek))) B.prop(lod === 0 ? 'chimney' : 'chimneyLo', s[0], 0, s[1], { yaw: yaw4(), s: 'brick', c: shadec(P.col, 0.9), sc: r.range(0.8, 1.3), f: F_LOOSE }); }
      else if (pick < 0.45) { if ((s = C.spot(1.8, ek))) B.prop('skylight', s[0], 0, s[1], { yaw: yaw4(), s: 'concrete', c: 0x555350, c2: r() < 0.5 ? 0xffb868 : 0x403830, r: [0, 0, 0, ek > 1 ? 0.22 : 0.4], sc: r.range(0.8, ek > 1 ? 1 : 1.3) }); }
      else if (lod > 0) { if (pick < 0.6 && (s = C.spot(1, ek))) B.put('shell', s[0], 0, s[1], 1.6, 1.1, 1.2, { s: 'metal', c: 0x5a5c5c }); }
      else if (pick < 0.6) { if ((s = C.spot(1.1, ek))) B.prop('ventbox', s[0], 0, s[1], { yaw: yaw4(), s: 'metal', c: 0x6a6c6a, s2: 'iron', c2: 0x333333 }); }
      else if (pick < 0.72) { if ((s = C.spot(0.5, ek))) for (let j = 0; j < 3; j++) B.prop(j ? 'vent' : 'turbine', s[0] + j * 0.7 - 0.7, 0, s[1], { s: 'steel', c: 0x77777a, sc: r.range(0.7, 1.2) }); }
      else if (pick < 0.8) { if (!o.edge && (s = C.spot(3))) B.prop(r() < 0.5 ? 'pipes' : 'duct', s[0], 0, s[1], { yaw: yaw4(), s: 'metal', c: 0x666058, s2: 'iron', c2: 0x333333 }); }
      else if (pick < 0.88) { if ((s = C.spot(0.8, ek))) B.prop('antenna', s[0], 0, s[1], { yaw: r() * 6, f: F_LOOSE }); }
      else if (pick < 0.94 && (P.style === 'tenement' || P.style === 'brownstone')) { if (!o.edge && (s = C.spot(3))) B.prop('laundry', s[0], 0, s[1], { yaw: r() * 3, c: 0x6a707a, c2: 0x7a6a50 }); }
    }
  };
  const area = clamp(Math.round(w * d / 40), 2, 12);
  const tank = r() < (P.st.tank || 0.15);

  switch (c) {
    case 'flat': if (m >= 12) scatter(Math.min(P.walk ? 3 : 4, area), { edge: true, corners: P.walk }); break;
    case 'clutter': scatter(area, { tank }); if (lod === 2 && tank) farTank(B, at(0.3, -0.3)); break;
    case 'tank': scatter(area, { tank: true }); if (lod === 2) farTank(B, at(-0.3, 0.2)); break;
    case 'chimneys': {
      const n = Math.max(2, Math.round(w / 6));
      for (let i = 0; i < n; i++) { const x = t.x - w / 2 + 0.8 + i * (w - 1.6) / (n - 1); for (const s of [-1, 1]) if (r() < 0.7) sp().prop(lod === 0 ? 'chimney' : 'chimneyLo', x, 0, t.z + s * d * 0.22, { yaw: PI / 2, sc: [1.3, r.range(0.9, 1.4), 1.2], f: F_LOOSE }); }
      if (lod === 0) scatter(3); break;
    }
    case 'billboard': case 'roofsign': {
      const bw = Math.min(F.width * 0.8, c === 'billboard' ? 16 : 18), k = bw / 10;
      if (bw < 5) { scatter(area); break; }
      const out = -Math.min(3, (F.i % 2 ? w : d) * 0.25);
      if (c === 'billboard') {
        const kh = clamp(k, 0.8, 1.3);
        if (lod < 2) sp(0.2).prop('billframe', ...xz(F, 0, out, 0), { yaw: F.yaw, sc: [k, kh, 1], c2: 0xffe0b0 }); else sp(0.2);
        sp(0.2); F.put('frontbox', 0, 2.4 * kh, out + 0.55, bw, 4.6 * kh, 0.2, { k: L.K_POSTER, m: 16, s: 'wood', c: 0x4a3c30, c2: r.pick([0x6a1a14, 0x1a3a4a, 0x2a4a2a]), q: [P.sign ? 1 : r.int(0, 3), 0.9], seed: r() * 50 });
        if (P.sign) { const [x, z] = F.at(0, out + 0.67); B.text('quad', x, 2.4 * kh + 1.5 * kh, z, bw * 0.9, 1.6 * kh, 0.1, P.sign, { yaw: F.yaw, style: 1, c: 0xf0e0c0, c2: 0x5a1410, font: 'fat', gain: 1 }); }
      } else {
        const g = B.sign(P.word, { font: P.font === 'sans' ? 'cond' : P.font }); if (!g) break;
        const lh = Math.min(4.5, bw / g.aspect), lw = lh * g.aspect, y0 = 1.6, hh = y0 + lh * 0.8;
        sp(0.4);
        if (lod < 2) { F.put('card', 0, 0, out - 0.1, lw, hh, 0.1, { k: L.K_GRILLE, c: 0x2a2a2a, q: [1, 0.05, 4, 0] }); for (let i = 0; i <= 4; i++) F.put('box', -lw / 2 + i * lw / 4, 0, out - 2.1, 0.12, Math.hypot(2, hh), 0.12, { s: 'iron', c: 0x2a2a2a, tilt: Math.atan2(2, hh) }); }
        const [x, z] = F.at(0, out);
        if (lod === 2) B.text('signbox', x, y0, z, lw, lh, 0.3, P.word, { yaw: F.yaw, style: 0, font: P.font === 'sans' ? 'cond' : P.font, c: P.neon, gain: 1.3 });
        else B.text('card', x, y0, z, lw, lh, 0.1, P.word, { yaw: F.yaw, style: 3, font: P.font === 'sans' ? 'cond' : P.font, c: P.neon, gain: 1.5 });
      }
      scatter(Math.ceil(area / 2), { tank: tank && m > 14 }); break;
    }
    case 'deco': case 'spire': case 'lantern': case 'pyramid': {
      let cw = w * 0.78, cd = d * 0.78, y = 0; const n = c === 'deco' ? r.int(3, 5) : 2;
      const fdN = B.fac({ w: 0.4, h: 0.7, sill: 0.15, px: 1, py: 3, type: 1, set: 1, lit: 2.5, k: 1.3, dress: 0, alt: 5, altC: shadec(P.col, 1.1) });
      for (let i = 0; i < n && cw > 3; i++) {
        const h = r.range(2.6, 4.2) * (1 - i * 0.08); sp(0.3);
        B.mass('shell', t.x, y, t.z, cw, h, cd, fdN, { bay: 1.8, rows: 1, margin: 0.5, id: 64 * (30 + i), fit: true });
        if (lod < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.put('box', t.x + sx * cw / 2, y, t.z + sz * cd / 2, 0.7, h + 1.4, 0.7, { c: shadec(P.col, 1.1) });
        if (lod === 0) for (let f = 0; f < 4; f++) { const G = B.face({ x: t.x, z: t.z, w: cw, d: cd }, f); G.put('wbox', 0, 0, 0, 0.5, h + 2.2 - i * 0.3, 0.5, { s: 'brass', c: P.metalC }); for (const s of [-1, 1]) G.put('wbox', s * G.width * 0.25, 0, 0, 0.35, h + 1, 0.35, trim); }
        y += h; cw *= 0.74; cd *= 0.74;
      }
      const s = Math.max(2.5, Math.min(cw, cd));
      if (c === 'spire') B.prop('spireDeco', t.x, y, t.z, { sc: [s / 9, s / 9 * r.range(0.9, 1.4), s / 9], s2: 'steel', c2: 0xc8b890, r: [0, 0, 0, 0.8] });
      else if (c === 'lantern') B.prop('lantern', t.x, y, t.z, { sc: s / 4.5, c2: 0xffc070, s2: 'copper', r: [0, 0, 0, 1.6] });
      else if (c === 'pyramid') B.put('pyr', t.x, y, t.z, cw / 0.74, s * 1.3, cd / 0.74, { s: 'copper', c: r.pick(PAL.copper), fit: true });
      else { B.put('frustum', t.x, y, t.z, cw, 2.5, cd, { ...trim, fit: true }); B.prop('mast', t.x, y + 2.5, t.z, { sc: [0.6, r.range(0.5, 1), 0.6], c2: 0xff3020, r: [0, 0, 0, 3] }); if (lod < 2) for (let f = 0; f < 4; f++) B.face({ x: t.x, z: t.z, w: cw, d: cd }, f).put('fan', 0, y, -0.3, Math.min(cw, cd) * 0.9, 3, 0.3, { s: 'brass', c: 0x9a7a40, s2: P.trimS, c2: P.trim }); }
      scatter(3, { avoid: m * 0.42 }); break;
    }
    case 'gothic': case 'pinnacles': {
      const corners = (hh, k) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) { sp(); const x = t.x + sx * (w / 2 - 0.7), z = t.z + sz * (d / 2 - 0.7);
        if (lod === 2) B.put('pyr', x, 0, z, 1.6 * k, hh, 1.6 * k, {}); else { B.put('box', x, 0, z, 1.5 * k, hh * 0.4, 1.5 * k, {}); B.prop('pinnacle', x, hh * 0.4, z, { sc: [1.4 * k, hh * 0.6 / 5, 1.4 * k], ...trim }); } } };
      corners(clamp(m * 0.5, 5, 11), clamp(m / 12, 0.8, 1.6));
      if (c === 'gothic') {
        const s = m * 0.62; sp(0.4);
        B.put('oct', t.x, 0, t.z, s * 1.05, 3, s * 1.05, {});
        B.prop('spireGoth', t.x, 3, t.z, { sc: [s / 8, s / 8 * r.range(0.8, 1.25), s / 8], s: P.r % 2 ? 'copper' : P.surf, c: P.r % 2 ? r.pick(PAL.copper) : P.col, s2: P.trimS, c2: P.trim });
        if (lod === 0) for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, R0 = s * 0.42, len = Math.max(1, m * 0.62 - R0); B.put('flyer', t.x + Math.sin(a) * R0, 0.5, t.z + Math.cos(a) * R0, 0.5, 4, len, { yaw: a, ...trim }); }
      } else { sp(0.5); B.put('frustum', t.x, 0, t.z, w * 0.6, 5, d * 0.6, { ...roofM, fit: true }); if (lod < 2) for (let f = 0; f < 4; f++) { const G = B.face(t, f); G.prop('pinnacle', 0, 0, -0.6, { sc: [1.2, 1.4, 1.2], ...trim }); } }
      break;
    }
    case 'mansard': case 'hip': case 'gable': case 'turret': {
      B.flags = 0; // roofs this broad stay rooted; only their ornaments sprout
      const h = c === 'mansard' ? clamp(m * 0.3, 3, 5) : clamp(m * 0.32, 2.5, 7);
      if (c === 'mansard' || c === 'turret') {
        B.put('mansard', t.x, 0, t.z, w + 0.3, h, d + 0.3, { ...roofM, fit: true });
        if (lod < 2) {
          B.put('band', t.x, h - 0.1, t.z, w * 0.76, 0.3, d * 0.76, { fit: true, s: 'iron', c: 0x2a2a2a });
          for (let f = 0; f < 4; f++) { if (!P.exposed[f] && f !== P.front) continue; const G = B.face(t, f), n = Math.max(1, Math.floor(G.width * 0.8 / 3.4));
            for (let i = 0; i < n; i++) { const on = r() < P.lit; G.prop('dormer', (i - (n - 1) / 2) * 3.4, 0.3, -Math.min(w, d) * 0.06 - 0.5, { ...trim, s2: 'paint', c2: on ? 0xffb060 : 0x15171a, r: [0, 0, 0, on ? 0.9 : 0.05], sc: [1.1, Math.min(1.2, h / 2.8), 1.2] }); } }
          if (lod === 0) for (let f = 0; f < 4; f++) { const G = B.face({ x: t.x, z: t.z, w: w * 0.74, d: d * 0.74 }, f); G.put('card', 0, h + 0.2, 0, G.width, 0.5, 0.1, { k: L.K_GRILLE, c: 0x222222, q: [0.25, 0.015, 3, 0], f: F_SX }); }
        }
      } else if (c === 'hip') {
        const alongX = w >= d; B.put('hip', t.x, 0, t.z, (alongX ? w : d) + 0.8, h, (alongX ? d : w) + 0.8, { ...roofM, yaw: alongX ? 0 : PI / 2, fit: true });
      } else {
        const n = Math.max(1, Math.round(F.width / 9)), gw = F.width / n, dep = F.i % 2 ? w : d;
        for (let i = 0; i < n; i++) { const u = -F.width / 2 + (i + 0.5) * gw, gh = Math.min(gw * 0.75, 8);
          F.put('gableZ', u, 0, -dep / 2, gw + 0.3, gh, dep, { ...roofM, s2: P.surf, c2: P.col, f: F_SX | F_SZ });
          if (P.r % 2 && lod < 2) F.put('stepgable', u, 0, -0.1, gw, gh * 1.12, 0.5, { f: F_SX });
          if (lod < 2) { const fd = B.fac({ ...P.win, w: 0.5, h: 0.7, sill: 0.1, n: 1, shape: 3, alt: 0, trim: 3 }); F.put('quad', u, gh * 0.12, P.r % 2 ? 0.17 : 0.03, gw * 0.3, gw * 0.3, 0.1, { k: L.K_FACADE, q: [fd, 1, 0, i], r: [0, 1, 0, 0] }); } }
      }
      B.flags = F_SPROUT;
      for (const s of [-1, 1]) sp().prop(lod === 0 ? 'chimney' : 'chimneyLo', t.x + s * w * 0.3, h * 0.4, t.z - d * 0.15, { sc: [1.3, h / 2.4 * 0.75 + 0.4, 1.3], s: 'brick', c: 0x6a4438 });
      if (c === 'turret' || (c === 'mansard' && P.style === 'mansion' && m > 14)) {
        const R0 = clamp(m * 0.16, 1.8, 3.2), [x, z] = c === 'turret' ? F.at(F.width / 2 - R0 * 0.6, -R0 * 0.6) : [t.x, t.z];
        B.flags = 0;
        if (c === 'turret') { // corner tower carried down the front
          B.mode(V_SPAN); const fd = B.fac({ ...P.win, w: 0.5, n: 1, shape: 1, alt: 0 });
          B.mass('box', x, P.G, z, R0 * 1.7, h * 0.6, R0 * 1.7, fd, { cols: 1, colz: 1, margin: 0.3, top: -h * 0.6 + 0.3, yaw: PI / 4, fit: false, id: 64 * 40 });
          B.mode(V_TOP);
        }
        sp(0.5); B.flags = F_SPROUT;
        if (c === 'turret') { B.put('cone8', x, h * 0.6, z, R0 * 2.9, R0 * 4, R0 * 2.9, { ...roofM, f: F_RIGID }); B.prop('finial', x, h * 0.6 + R0 * 3.8, z, { sc: [0.5, 2, 0.5], s: 'iron', c: 0x222222 }); }
        else B.prop('cupola', x, h, z, { sc: R0 / 3.5, ...trim, s2: 'copper', c2: 0xffc070, r: [0, 0, 0, 0.8] });
      }
      break;
    }
    case 'cupola': case 'balustrade': {
      if (c === 'cupola') { const s = clamp(m / 16, 0.6, 1.8); sp(0.2); B.put('shell', t.x, 0, t.z, 9 * s, 2.5, 9 * s, { ...trim }); B.prop('cupola', t.x, 2.5, t.z, { sc: s, ...trim, s2: 'copper', c2: r() < 0.5 ? 0x5a8a70 : 0xc8a060, r: [0, 0, 0, 0.7] }); scatter(3, { avoid: 6 * s }); }
      else { scatter(4); if (lod < 2) { sp(0.4); B.prop('hut', t.x, 0, t.z, { sc: 1.6, ...trim, c2: 0xffc070 }); } }
      break;
    }
    case 'clock': {
      const s = clamp(m * 0.4, 4, 9); sp(0.2); B.put('shell', t.x, 0, t.z, s, s * 1.5 + 0.2, s, { ...trim });
      for (let f = 0; f < 4; f++) B.face({ x: t.x, z: t.z, w: s, d: s }, f).put('quad', 0, s * 0.45, 0.03, s * 0.8, s * 0.8, 0.1, { k: L.K_CLOCK, c: 0xe8dcc0, c2: P.trim, q: [1.2 * (P.clock ?? 1)] });
      B.put('cornice', t.x, s * 1.5 - 0.6, t.z, s, 0.8, s, trim); B.put('pyr', t.x, s * 1.5 + 0.2, t.z, s, s, s, { s: 'copper', c: 0x4e7a68 }); break;
    }
    case 'mast': case 'penthouse': {
      const pw = w * r.range(0.35, 0.55), pd = d * r.range(0.35, 0.55), ph = r.range(3.5, 7), [x, z] = at(r.range(-0.2, 0.2), r.range(-0.3, 0));
      sp(0.2); B.mass('shell', x, 0, z, pw, ph, pd, B.fac({ w: 0.7, h: 0.5, sill: 0.25, type: 6, frame: 0x4a4c4c, alt: 0 }), { bay: 3, rows: 1, c: shadec(P.col, 0.9) });
      if (lod < 2) B.put('band', x, ph - 0.3, z, pw, 0.4, pd, { ...trim, fit: true });
      if (c === 'mast') B.prop('mast', x, ph, z, { sc: [1.3, r.range(0.8, 1.6), 1.3], c2: 0xff2a18, r: [0, 0, 0, 4] });
      else B.prop(lod === 0 ? 'wtank' : 'wtankLo', x, ph, z, { s: 'wood', c: 0x6a5444, s2: 'tar', c2: 0x3a3634 });
      scatter(Math.ceil(area * 0.7), { avoid: Math.max(pw, pd) * 0.6 }); break;
    }
    case 'theatre': case 'falsefront': {
      const fw = F.width * (c === 'theatre' ? 0.6 : 0.9), fh = clamp(fw * 0.4, 3, 8); sp(0.3);
      F.put('wbox', 0, -0.5, -0.6, fw, fh, 0.7, { f: F_SX });
      F.put('ziggurat', 0, fh - 0.5, -0.6, fw, fh * 0.6, 0.7, { ...trim, f: F_SX });
      if (c === 'theatre') { F.put('fan', 0, fh - 0.4, -0.2, fw * 0.6, fh * 0.9, 0.4, { s: 'brass', c: 0xa07a40, s2: 'paint', c2: 0x6a1a18 });
        if (lod < 2) for (const s of [-1, 1]) F.put('wbox', s * fw * 0.42, 0, 0.1, 0.3, fh - 0.6, 0.1, { k: L.K_BULBS, c: 0xffc880, c2: 0x201810, q: [0.3, 1.2, 5, 0] }); }
      if (P.word && lod < 2) { const [x, z] = F.at(0, 0.12); B.text('quad', x, fh * 0.25, z, fw * 0.7, fh * 0.45, 0.1, P.word, { yaw: F.yaw, style: 5, c: P.neon, c2: shadec(P.col, 0.5), font: 'deco', gain: 1 }); }
      // fly tower at the back
      const dep = F.i % 2 ? w : d; sp(0.1); if (dep > 14) F.put('shell', 0, 0, -dep + dep * 0.2, F.width * 0.8, clamp(dep * 0.3, 5, 10), dep * 0.36, { s: 'brickDark', c: 0x54443a, f: F_SX | F_SZ });
      break;
    }
    case 'works': case 'sawtooth': {
      B.smoke = [];
      if (c === 'sawtooth') { B.flags = 0; const n = Math.max(2, Math.floor(d / 5)), sd = d / n;
        for (let i = 0; i < n; i++) B.put('sawtooth', t.x, 0, t.z - d / 2 + (i + 0.5) * sd, w, 2.6, sd, { s: 'corrugated', c: 0x55585a, k: L.K_GLASS, m: 16, q: [r() < 0.6 ? 0.5 : 0.03, 1.2], fit: true });
        B.flags = F_SPROUT; }
      const ns = c === 'works' ? r.int(1, 3) : 1;
      for (let i = 0; i < ns; i++) { const [x, z] = at(-0.6 + i * 0.45 + r.range(0, 0.1), -0.55), k = r.range(0.7, 1.2), hh = r.range(0.6, 1.2);
        if (lod === 2) sp(0.2 + i * 0.25).put('cyl8', x, 0, z, 3.4 * k, 30 * hh, 3.4 * k, { s: 'brickDark', c: 0x5a4038, f: F_RIGID }); else sp(0.2 + i * 0.25).prop('stack', x, 0, z, { sc: [k, hh, k], s: 'brickDark', c: 0x5a4038 }); B.smoke.push([x, 30 * hh, z]); }
      if (c === 'works') {
        const [x, z] = at(0.4, 0.35); sp(0.5);
        if (r() < 0.5) { for (let i = 0; i < 2; i++) { B.put('cyl', x - i * 5, 0, z, 4.2, 6, 4.2, { s: 'metal', c: 0x6a5a50, f: F_RIGID }); B.put('dome', x - i * 5, 6, z, 4.2, 1.2, 4.2, { s: 'metal', c: 0x5a4a40, f: F_RIGID }); } }
        else B.prop(lod === 0 ? 'wtank' : 'wtankLo', x, 0, z, { sc: 1.5, s: 'metal', c: 0x5a5450, s2: 'iron', c2: 0x333333 });
        if (lod < 2) { const [gx, gz] = at(-0.3, 0.4); B.put('gable', gx, 0, gz, w * 0.4, 2.5, d * 0.3, { s: 'corrugated', c: 0x5a5c5c, s2: P.surf, c2: P.col }); for (let i = 0; i < 4; i++) B.prop('turbine', gx - w * 0.15 + i * w * 0.1, 2.3, gz, { s: 'steel', c: 0x777777, sc: 1.6 }); }
        scatter(4);
      }
      break;
    }
  }
  // lower terraces get a little life too
  if (lod === 0 && !P.walk) for (let i = 1; i < P.tiers.length; i++) {
    const a = P.tiers[i - 1], b = P.tiers[i]; if (b.k0 >= B.maxK) continue;
    B.mode(V_SHAFT); const y = -(P.top + b.k0 * P.S0);
    if (P.style === 'gothic' || P.style === 'deco') for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (P.style === 'gothic') B.prop('pinnacle', b.x + sx * (b.w / 2 - 0.6), y, b.z + sz * (b.d / 2 - 0.6), { sc: [1.1, 1.1, 1.1], ...trim});
      else { B.put('box', b.x + sx * (b.w / 2 - 0.5), y, b.z + sz * (b.d / 2 - 0.5), 1, 2.6, 1, trim); B.put('box', b.x + sx * (b.w / 2 - 0.5), y + 2.6, b.z + sz * (b.d / 2 - 0.5), 0.5, 1.2, 0.5, { s: 'brass', c: P.metalC }); }
    } else if (b.d - a.d > 2) B.prop('ventbox', b.x + b.w * 0.3, y, b.z + b.d / 2 - 1.2, { s: 'metal', c: 0x666666 });
  }
  B.mode(V_SHAFT);
}
const xz = (F, u, out, y) => { const [x, z] = F.at(u, out); return [x, y, z]; };
function farTank(B, [x, z]) { B.order = 0.3; B.prop('wtankLo', x, 0, z, { sc: 1.2, s: 'wood', c: 0x5a4a40, s2: 'tar', c2: 0x3a3634 }); }

// ------------------------------------------------------------------ signs on the walls, and the works that show while moving
function extras(B, P) {
  const r = B.sub(400), lod = B.lod, t = P.tiers[P.tiers.length - 1];
  const F = B.face(t, P.front);
  const avail = (Math.min(P.n0, 40) - t.k0) * P.S0;
  if (P.blade && P.word && avail > 5) {
    const word = P.word.length > 9 ? P.word.split(' ')[0].slice(0, 9) : P.word;
    const g = B.sign(word, { font: P.font === 'fat' ? 'deco' : P.font, vertical: true });
    if (g) {
      const big = P.st.blade ? 1.5 : 1;
      let h = Math.min(avail - 1, (word.length * 1.25 + 1) * big * r.range(0.9, 1.3), 22), w = clamp(h * g.aspect * 1.25, 1.0, 3.2); h = Math.min(h, w / 1.25 / g.aspect + 0.8);
      const u = (r() < 0.5 ? -1 : 1) * (F.width / 2 - Math.min(2.5, F.width * 0.2)) * (P.base === 'marquee' ? 0 : 1);
      // hung from the street storey so that it stays over the door however tall the building grows
      B.mode(V_BASE, L.F_HUNG);
      const y = P.G + (P.base === 'marquee' ? 0.2 : 0.8), out = 0.5 + w / 2, [x, z] = F.at(u, out);
      const style = P.st.blade && r() < 0.5 ? 5 : 0;
      B.text('signbox', x, y, z, w, h, 0.4, word, { yaw: F.yaw + PI / 2, vertical: true, font: P.font === 'fat' ? 'deco' : P.font, style, c: P.neon, c2: 0x18161a, gain: 1.2, flicker: r() < 0.12 ? r.range(1, 90) : 0, f: F_LOOSE });
      if (lod < 2) {
        for (const yy of [y + 0.4, y + h - 0.5]) F.put('wbox', u, yy, 0, 0.12, 0.12, 0.6, { s: 'iron', c: 0x222222 });
        B.put('pyr', x, y + h, z, w, w * 0.8, 0.4, { yaw: F.yaw + PI / 2, s: 'paint', c: 0x2a2426 });
        if (P.st.blade) for (const s of [-1, 1]) { const [bx, bz] = F.at(u, out + s * (w / 2 + 0.08)); B.put('box', bx, y, bz, 0.16, h, 0.46, { yaw: F.yaw + PI / 2, k: L.K_BULBS, c: 0xffd090, c2: 0x201810, q: [0.23, 1.2, 6, 0] }); }
      }
      const [lx, lz] = F.at(u, out + 1); B.lights.push({ x: lx, y: y + Math.min(3, h / 2), z: lz, c: P.neon, k: 1.2 * big });
    }
  }

  // a second, smaller hanging sign on busy fronts
  if (lod === 0 && P.base === 'shops' && avail > 3 && r() < 0.6) {
    B.mode(V_BASE, L.F_HUNG); const word = r.pick(['BAR', 'EAT', 'INN', 'GYM', 'TEA', 'OIL', 'FIX']), u = r.range(-0.3, 0.3) * F.width, [x, z] = F.at(u, 1.0);
    B.text('signbox', x, P.G + 0.5, z, 1.0, 2.6, 0.25, word, { yaw: F.yaw + PI / 2, vertical: true, font: 'deco', style: 0, c: P.neon2, gain: 1, flicker: r() < 0.3 ? r.range(1, 90) : 0 });
    F.put('wbox', u, P.G + 3.1, 0, 0.06, 0.06, 1.6, { s: 'iron', c: 0x222222 });
  }

  B.mode(V_SHAFT);
  if (B.live && lod < 2) works(B, P);
}

// The hatch in the street through which a buried tower rises.
function cradle(B, P) {
  const { W, D } = P, iron = { s: 'iron', c: 0x4a4642 }, brass = { s: 'brass', c: 0x8a6a3a };
  B.mode(V_BASE, L.F_NOCLIP);
  B.put('bandW', 0, -0.05, 0, W + 0.6, 0.9, D + 0.6, { ...iron, fit: true });
  if (P.special) B.put('box', 0, 0, 0, W + 0.6, 0.7, D + 0.6, { ...iron, fit: true, k: L.K_WORKS, c: 0x5c5852, c2: 0xa07a44, q: [0, 0.7] });
  if (B.lod < 2) {
    B.put('band', 0, 0.85, 0, W + 0.6, 0.2, D + 0.6, { ...brass, fit: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (W / 2 + 0.5), z = sz * (D / 2 + 0.5);
      B.put('box', x, 0, z, 1.6, 1.8, 1.6, iron);
      B.put('gear', x, 1.8, z, 2.2, 0.3, 2.2, { ...brass, s2: 'iron', c2: 0x333333, f: F_SPIN | F_RIGID, order: sx * sz > 0 ? 0.2 : 0.8 });
    }
  }
  B.mode(V_SHAFT);
}

// Machinery bared at the foot of a moving building.
function works(B, P) {
  const r = B.sub(500), { W, D, G } = P, y = Math.max(G, 0), f = L.F_WORKS;
  B.mode(V_BASE, f);
  // the throat the storeys rise out of
  B.put('box', 0, y - 0.3, 0, Math.max(0.5, W - 2.4), 0.3 + P.S0 * 1.1, Math.max(0.5, D - 2.4), { fit: true, k: L.K_MACHINE, q: [1.2] });
  B.put('bandW', 0, y - 0.15, 0, W + 0.1, 0.45, D + 0.1, { fit: true, s: 'iron', c: 0x3a3634 });
  if (B.lod === 0) for (let i = 0; i < 4; i++) {
    const F = B.face({ x: 0, z: 0, w: W, d: D }, i); if (!P.exposed[i]) continue;
    const n = clamp(Math.floor(F.width / 7), 1, 4);
    for (let j = 0; j < n; j++) F.prop('piston', -F.width / 2 + (j + 0.5) * F.width / n + 1.2, y - 2.2, 0.5, { s2: 'steel', c2: 0x9a9a98, order: r() });
    const [x, z] = F.at(F.width / 2 - 0.3, -0.3);
    B.put('gear', x, y + 0.3, z, 2.4, 0.3, 2.4, { s: 'brass', c: 0x7a5a30, s2: 'iron', c2: 0x333333, f: F_SPIN | F_RIGID, order: r() });
  }
  B.mode(V_SHAFT);
}

// ------------------------------------------------------------------ towers and stacks
function spire(B, P) {
  const lod = B.lod, m = Math.min(P.W, P.D), S0 = P.S0, v = P.crown === 'gothic' ? 1 : P.crown === 'clock' ? 2 : P.variant;
  const trim = { s: P.trimS, c: P.trim };
  const fd = B.fac(v === 1 ? { w: 0.4, h: 0.7, sill: 0.15, shape: 2, px: 2, py: 4, depth: 0.5, set: 4, trim: 3, trimC: P.trim, lit: 1.3 } : { w: 0.45, h: 0.72, sill: 0.14, px: 2, py: 4, type: 1, set: 1, alt: 1, altC: 0x4a3c28, altS: 'brass', depth: 0.4, lit: 1.4 });
  // the shaft narrows toward the top in fixed stages counted from the roof
  const stages = [[0, 3, 0.62], [3, 8, 0.8], [8, 1e9, 1.0]];
  const cols = s => Math.max(1, Math.round(m * s / 2.6));
  stages.forEach(([k0, k1, s], i) => {
    const w = P.W * s, d = P.D * s, kk = Math.min(k1, B.maxK); if (kk <= k0) return;
    const o = { cols: cols(s), colz: cols(s), margin: 0.5, id: i * 64 };
    if (B.live || lod === 0) { B.mode(V_SHAFT); for (let k = k0; k < kk; k++) { B.mass('box', 0, -(k + 1) * S0, 0, w, S0, d, fd, { ...o, key: k });
        if (lod === 0) for (let f = 0; f < 4; f++) { const F = B.face({ x: 0, z: 0, w, d }, f), n = cols(s); for (let c = 0; c <= n; c++) F.put('wbox', -(F.width - 1) / 2 + c * (F.width - 1) / n, -(k + 1) * S0, -0.05, 0.45, S0, 0.45, { c: shadec(P.col, 1.08) }); } } }
    else if (k1 > 1e8) { B.mode(V_SPAN); B.mass(B.ctx.bent ? 'tower' : 'shell', 0, 0, 0, w, -k0 * S0, d, fd, { ...o, f: F_BIG }); }
    else { B.mode(V_SPANB); B.mass(B.ctx.bent ? 'tower' : 'shell', 0, -k1 * S0, 0, w, -k0 * S0, d, fd, { ...o, f: F_BIG }); }
    B.mode(V_SHAFT);
    const y = -k0 * S0;
    if (lod < 2) { B.put('corniceS', 0, y - 0.7, 0, w, 0.7, d, { ...trim, fit: true });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (w / 2 - 0.3), z = sz * (d / 2 - 0.3);
        if (v === 1) B.prop('pinnacle', x, y, z, { sc: [1, 1 + i * 0.2, 1], ...trim }); else { B.put('obelisk', x, y, z, 0.9, 3 + i, 0.9, { s: 'brass', c: 0x8a7040 }); } } }
  });
  B.mode(V_TOP, F_SPROUT); B.order = 0.3;
  const s = m * 0.62;
  if (v === 0) B.prop('spireDeco', 0, 0, 0, { sc: [s / 9.5, clamp(P.H / 60, 0.5, 1.6) * s / 9, s / 9.5], s2: 'steel', c2: 0xd8c8a0, r: [0, 0, 0, 1.0] });
  else if (v === 1) B.prop('spireGoth', 0, 0, 0, { sc: [s / 8, s / 8 * 1.1, s / 8], s: P.r % 2 ? 'copper' : P.surf, c: P.r % 2 ? 0x4e7a68 : P.col, s2: P.trimS, c2: P.trim });
  else {
    const cwid = Math.max(s, 4); B.put('box', 0, 0, 0, cwid, cwid * 1.2 + 0.3, cwid, trim);
    for (let f = 0; f < 4; f++) B.face({ x: 0, z: 0, w: cwid, d: cwid }, f).put('quad', 0, cwid * 0.2, 0.03, cwid * 0.84, cwid * 0.84, 0.1, { k: L.K_CLOCK, c: 0xe8dcc0, c2: P.trim, q: [1.4 * P.clock] });
    B.put('cornice', 0, cwid * 1.2 - 0.5, 0, cwid, 0.8, cwid, trim);
    B.prop('lantern', 0, cwid * 1.2 + 0.3, 0, { sc: cwid / 6, ...trim, s2: 'copper', c2: 0xffc070, r: [0, 0, 0, 1.5] });
    B.put('cone8', 0, cwid * 1.2 + 0.3 + cwid, 0, cwid * 0.4, cwid * 1.5, cwid * 0.4, { s: 'copper', c: 0x4e7a68 });
  }
  if (P.sign && lod < 2) { B.mode(V_SHAFT); const F = B.face({ x: 0, z: 0, w: P.W * 0.8, d: P.D * 0.8 }, P.front), word = P.sign.slice(0, 8), g = B.sign(word, { vertical: true, font: 'deco' });
    if (g) { const h = Math.min(18, word.length * 2.4), [x, z] = F.at(0, 0.5); B.text('signwall', x, -3 * S0 - h - 1, z, h * g.aspect * 1.2, h, 0.4, word, { yaw: F.yaw, vertical: true, font: 'deco', style: 0, c: P.neon, gain: 1.4 }); } }
  if (B.live && lod < 2) { B.mode(V_BASE); B.put('collar', 0, 0, 0, Math.max(P.W, P.D) * 1.5, 1.6, Math.max(P.W, P.D) * 1.5, { s: 'iron', c: 0x3a3634, s2: 'brass', c2: 0x7a5a30, f: F_SPIN | F_RIGID | L.F_WORKS }); }
}

function chimney(B, P) {
  const r = B.sub(700), lod = B.lod, m = Math.min(P.W, P.D), S0 = P.S0, square = P.variant === 2 || P.walk;
  const rad = k => m * (P.walk ? 1 : Math.min(1, 0.62 + k * 0.035)); // tapers with distance below the lip
  const ax = P.walk ? P.W / m : 1, az = P.walk ? P.D / m : 1;
  const tpl = square ? 'box' : 'cyl';
  B.smoke = [[0, 0.5, 0]];
  if (lod === 2 && !B.live) { B.mode(V_SPAN); B.put(square ? 'shell' : 'taper', 0, 0, 0, m * ax, 0, m * az, { fit: true, f: F_BIG }); }
  else {
    B.mode(V_SHAFT);
    for (let k = 0; k < B.maxK; k++) {
      const w = rad(k), y = -(k + 1) * S0;
      B.put(tpl, 0, y, 0, w * ax, S0, w * az, { fit: true, c: k === 0 ? shadec(P.col, 0.55) : k === 1 ? shadec(P.col, 0.8) : P.col, key: k });
      B.put(square ? 'bandW' : 'cyl', 0, y + S0 - 0.35, 0, square ? w * ax : w + 0.14, 0.3, square ? w * az : w + 0.14, { fit: true, s: k % 3 ? 'iron' : P.surf, c: k % 3 ? 0x2a2828 : shadec(P.col, 1.2) });
      if (lod === 0) B.prop('ladder', 0, y, w * az / 2, { sc: [1.2, S0 / 3, 2] });
    }
  }
  const w0 = lod === 2 && !B.live ? m * (square ? 1 : 0.72) : rad(0);
  B.mode(V_TOP);
  B.put(square ? 'corniceS' : 'cyl', 0, -1.2, 0, square ? w0 * ax : w0 * 1.18, 1.0, square ? w0 * az : w0 * 1.18, { fit: true, c: shadec(P.col, 0.6) });
  B.put(square ? 'box' : 'cyl', 0, -0.2, 0, w0 * ax * (P.walk ? 1.02 : 1.08), 0.2, w0 * az * (P.walk ? 1.02 : 1.08), P.walk ? { fit: true, c: 0x3a3634, m: L.M_ROOFED } : { fit: true, c: 0x1c1a18 });
  if (!P.walk) B.put(square ? 'box' : 'cyl', 0, 0.0, 0, w0 * 0.8, 0.03, w0 * 0.8, { fit: true, k: L.K_GLOW, c: 0xff5a20, q: [r() < 0.5 ? 0.25 : 0.02, 3, 1.3, r() * 6] });
  // square foot
  B.mode(V_BASE);
  if (P.H > 12) { B.put('box', 0, 0, 0, P.W, Math.min(6, P.H * 0.2), P.D, { fit: true, f: F_BIG }); if (lod < 2) B.put('corniceS', 0, Math.min(6, P.H * 0.2) - 0.6, 0, P.W, 0.6, P.D, { fit: true, s: P.trimS, c: shadec(P.trim, 0.7) }); }
  if (P.sign && lod < 2) { B.mode(V_SHAFT); const word = P.sign.slice(0, 7), g = B.sign(word, { vertical: true, font: 'slab' }); if (g) { const h = Math.min(word.length * m * 0.5, 16); B.text('decal', 0, -S0 * 1.5 - h, rad(3) / 2 + 0.08, h * g.aspect, h, 0.1, word, { vertical: true, font: 'slab', style: 4, c: 0xc8c0b0, gain: 0.2 }); } }
}

// Broken masonry left standing after violence.
function wreck(B, P) {
  const r = B.sub(800), t = P.tiers[0]; if (B.lod === 2) return;
  B.mode(V_TOP);
  const n = P.walk ? 4 : B.lod === 0 ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const F = B.face(t, r.int(0, 3)), u = r.range(-0.45, 0.45) * F.width, h = r.range(0.8, 3.2);
    if (r() < 0.5) F.put('shard', u, -0.2, -0.2, r.range(1.5, 4), h, 0.4, { c: shadec(P.col, 0.6), yaw: r() < 0.5 ? 0 : PI, f: F_RIGID });
    else { const [x, z] = F.at(u, -r.range(0.5, 3)); B.put('girder', x, -0.5, z, 0.3, h + 1.5, 0.3, { s: 'metal', c: 0x4a3028, yaw: r() * 6, tilt: r.range(-0.6, 0.6), f: F_RIGID }); }
  }
  for (let i = 0; i < (P.walk ? 0 : n / 2); i++) B.put('rubble', t.x + r.range(-0.4, 0.4) * t.w, 0, t.z + r.range(-0.4, 0.4) * t.d, r.range(2, 4), r.range(0.8, 1.6), r.range(2, 4), { s: 'rubble', c: 0x6a5048, yaw: r() * 6, f: F_RIGID });
  { B.mode(V_BASE); for (let i = 0; i < 6; i++) { const F = B.face({ x: 0, z: 0, w: P.W, d: P.D }, r.int(0, 3)); if (!P.exposed[F.i]) continue; const [x, z] = F.at(r.range(-0.4, 0.4) * F.width, r.range(0.5, 2)); B.put('rubble', x, 0, z, r.range(2.5, 5), r.range(0.8, 1.8), r.range(2, 3.5), { s: 'rubble', c: 0x5a4840, yaw: F.yaw, f: F_RIGID }); } }
}
