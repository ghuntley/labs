// The performed layer over the clip library. Each entry replaces one first-release clip (its guide)
// with captured or generated motion fitted to the same timing, or adds a new clip.
import * as L from './motion.mjs';
import * as F from './fit.mjs';
import { guide, genTake, hasTake, FROZEN } from './store.mjs';
import { DEFS, def } from './registry.mjs';
export * from './motion.mjs';
export * from './fit.mjs';
export * from './gait.mjs';
export * from './family.mjs';
import * as Fam from './family.mjs';
import { capTake } from './store.mjs';
export { edit, hq, solve, P, life, texture } from './key.mjs';
export { guide, genTake, hasTake, FROZEN, capTake };

export const PERF = {};   // clip -> { gen, build, o }
export const EXTRA = {};  // new clip -> group

// Replace a clip. spec: { gen: {...} | [{...}], fit: {...} | (G, src, m) => Seq, cap: 'mocap' | [..], pick, score }
export function perf(name, spec) {
  if (PERF[name]) throw new Error('replaced twice: ' + name);
  PERF[name] = { name, ...spec };
}
// A new clip. `like` borrows another clip's guide and metadata.
export function add2(name, group, meta, spec) {
  if (DEFS[name]) throw new Error('exists: ' + name);
  def(name, () => { throw new Error('unbuilt ' + name); }, { hidden: !spec.listed, ...meta });
  DEFS[name].group = group; EXTRA[name] = group;
  perf(name, { ...spec, extra: true, meta });
}

// ---------------------------------------------------------------- generation jobs
const r3 = v => Math.round(v * 1000) / 1000;
export const say = p => [].concat(p).map(s => (/^(A|An|The|Someone)\b/.test(s) ? s : 'A person ' + s).replace(/([^.])$/, '$1.'));

// Build the jobs for one entry.
export function jobsFor(name) {
  const E = PERF[name]; if (!E?.gen) return [];
  return [].concat(E.gen).map((o, k) => makeJob(name, o, k));
}
export function guideFor(name) {
  const E = PERF[name];
  if (!E?.extra) return guide(name);
  const base = E.like ? guide(E.like) : null, d = DEFS[name];
  const meta = { ...(base ? base.meta : {}), ...d.m, info: {} };
  if (base && E.inherit) { Object.assign(meta, base.meta, E.meta, { hidden: !E.listed, info: {} }); delete meta.alt; }
  else if (base) for (const k of Object.keys(base.meta)) if (!(k in E.meta) && !['dur', 'loop', 'hold', 'upper', 'root', 'hits', 'hit', 'hidden', 'info'].includes(k)) delete meta[k];
  const info = { ...(E.inherit && base ? base.info : {}), ...(E.info || {}) };
  let seq = base ? base.seq : null;
  if (E.shape) seq = E.shape(base, meta);
  else if (seq && Math.abs(seq.dur - meta.dur) > 1e-3) seq = seq.retime(meta.dur, Math.min(60, Math.max(15, Math.round(seq.fps))));
  if (seq) seq.loop = !!meta.loop;
  return { seq, info, meta };
}

function makeJob(name, o, k) {
  const prompt = say(o.p);
  const job = { name: `${name}~${k}`, clip: name, prompt, samples: o.n ?? Math.max(4, prompt.length * 2) };
  for (const f of ['model', 'cfg', 'noise', 'seed', 'steps', 'hist']) if (o[f] !== undefined) job[f] = o[f];
  if (o.judge) job.judge = say(o.judge)[0];
  if (o.free) { // unconstrained
    job.frames = Math.round(o.free * 30); job.free = 1;
    if (o.from) { // start from a pose
      const G = guideFor(name), p = typeof o.from === 'string' ? guide(o.from).seq.f[0] : o.from === true ? G.seq.f[0] : o.from;
      const s = new L.Seq(Array.from({ length: job.frames }, () => p.clone()), (job.frames - 1) / 30);
      job.keys = [0]; return { job, seq: s };
    }
    return { job };
  }
  const G = guideFor(name);
  let g = F.world(o.src ? o.src(G) : G.seq);
  const dur = g.dur, loop = !!G.meta.loop;
  // natural pace: short game clips are performed slower and sped up again
  let len = o.len ?? (loop ? Math.min(8, Math.max(dur, 4)) : L.clamp(dur * (o.slow ?? 1), o.min ?? 1.2, 8));
  const pre = loop ? 0 : o.pre ?? 0.2, post = loop ? 0 : o.post ?? 0.2;
  const dy = o.dy ?? (G.info.kind === 'lie' ? -(G.info.seat || 0) : 0);
  if (dy) g = g.clone().shift(0, dy, 0);
  // time map clip -> generated
  const tm = o.tm ? [[0, 0], ...o.tm.map(([a, b]) => [a, b * len]), [dur, len]] : [[0, 0], [dur, len]];
  const toGen = F.curve(tm), toClip = F.curve(tm.map(([a, b]) => [b, a]));
  const n = Math.round((pre + len + post) * 30) + 1;
  const fr = [];
  for (let i = 0; i < n; i++) { const t = i / 30 - pre; fr.push(loop ? g.at(((t / len) * dur * (o.reps || 1)) % dur) : g.at(toClip(L.clamp(t, 0, len)))); }
  const seq = new L.Seq(fr, (n - 1) / 30);
  const at = t => Math.round((pre + toGen(t)) * 30);
  const C = F.contactsOf(G);
  const T = v => (v === 'end' ? dur : v === 'hit' ? C[0]?.t ?? dur / 2 : v === 'x' ? F.extreme(g) : v === 'hold' ? G.info.holdAt ?? F.extreme(g) : v === 'thud' ? G.info.thud ?? dur * 0.6 : v < 0 ? -v * dur : v);
  const list = v => (v === true ? true : v === undefined ? undefined : [].concat(v).flatMap(x => (Array.isArray(x) ? span(T(x[0]), T(x[1]), x[2] || 0.2) : [at(T(x))])));
  const span = (a, b, st) => { const r = []; for (let t = a; t <= b + 1e-6; t += st) r.push(at(t)); return r; };
  const keys = o.keys ?? (loop ? [0] : [0, 'end']);
  job.keys = list(keys);
  if (loop && o.keys === undefined) job.keys = [0, n - 1];
  const ee = {};
  if (o.ee !== false && !loop) for (const c of C) if (c.limb >= 0 && c.limb < 4) (ee[F.LIMBS[c.limb]] ||= []).push(at(c.t));
  for (const [b, v] of Object.entries(o.ee || {})) ee[b] = [...(ee[b] || []), ...list(v)];
  if (o.feet) { ee.footL = ee.footR = list(o.feet); }
  if (Object.keys(ee).length) job.ee = ee;
  if (o.part) job.part = Object.fromEntries(Object.entries(o.part).map(([a, v]) => [a, list(v)]));
  const path = o.path ?? (G.seq.travel ? true : undefined);
  if (path) job.path = list(path);
  if (o.turn) job.turn = list(o.turn);
  if (o.height) job.height = list(o.height);
  Object.assign(job, { win: [r3(pre), r3(pre + len)], at: C.map(c => r3(pre + toGen(c.t))), dy, tm: tm.map(([a, b]) => [r3(a), r3(pre + b)]) });
  return { job, seq };
}

// ---------------------------------------------------------------- choosing
// Default fitness of a candidate: closeness to the guide where it matters, and liveliness.
export function fitness(G, src, job, score = 0.5) {
  let f = score;
  if (!G.seq) return f;
  const g = F.world(G.seq);
  if (job.free) {
    const e = F.energy(src); f += Math.min(1, Math.max(...e) / 3) * 0.15;
    return f;
  }
  const map = F.curve(job.tm), C = F.contactsOf(G);
  for (const c of C) { const p = src.at(map(c.t)); f -= Math.min(1, L.len(L.sub(L.add(L.pos(p, c.bone), [0, -(job.dy || 0), 0]), L.pos(g.at(c.t), c.bone)))) * 1.5; }
  let d = 0; const N = 8;
  for (let i = 0; i <= N; i++) { const t = (g.dur * i) / N; d += F.pdist(src.at(map(t)), g.at(t)); }
  f -= (d / (N + 1)) * (job.w ?? 1.2);
  return f;
}

// ---------------------------------------------------------------- building
export function source(name, E = PERF[name]) {
  if (E.cap) {
    const c = typeof E.cap === 'function' ? E.cap() : E.cap;
    if (c instanceof L.Seq) return c;
    let s = capTake(c); s.used = c; return s;
  }
  const s = genTake(E.take || name);
  if (s.job?.dy) s.shift(0, -s.job.dy, 0);
  s.src = s.job?.model === 'kimodo' ? 'kimodo' : 'ardy';
  return s;
}
export const ready = name => { const E = PERF[name]; return !!E && !E.off && (!!E.cap || !!E.make || hasTake(E.take || name)); };

// Default fitting for a generated or captured source.
export function autoFit(G, src, o = {}) {
  const job = src.job || {};
  if (o.mode && Fam[o.mode]) return Fam[o.mode](G, src, o);
  if (o.mode === 'live') return F.enliven(G, src, { win: job.win, ...o });
  if (G.meta.loop) return F.fitLoop(G, src, { win: job.win, align: !!job.free || !src.job, ...o });
  if (src.job && !job.free) {
    let map = job.tm.slice(1, -1);
    const C = F.contactsOf(G);
    if (o.snap && C.length) {
      const base = F.curve(job.tm), g = F.world(G.seq), so = o.snap === true ? {} : o.snap;
      map = F.snapMap(g.dur, base, C.map(c => ({ t: c.t, src: F.nearest(src, c.bone, L.pos(g.at(c.t), c.bone), base(c.t), so.seek ?? 0.12) })), so);
    }
    return F.fit(G, src, { win: job.win, map, root: o.drift === undefined && !o.follow ? 'keep' : undefined, ...o });
  }
  return freeFit(G, src, o);
}

// Fit an unconstrained performance: find the action, line it up and time it.
export function freeFit(G, src, o = {}) {
  let s = src.clone(); const g = G.seq, dur = g.dur, C = F.contactsOf(G);
  if (o.cut) s = s.cut(o.cut[0], o.cut[1]);
  if (o.mirror === 'auto') { const m = s.mirror(); const c = x => F.apart(x.f[0], g.f[0]) + F.apart(x.f[x.n - 1], g.f[g.n - 1]); if (c(m) < c(s)) s = m; } else if (o.mirror) s = s.mirror();
  if (o.ground !== false) s.ground(0.05);
  let win = o.win, map = o.map, al = { ...(o.align || {}) };
  const pace = o.pace ?? 1.6; // most the source may be sped up
  if (C.length && !o.nohit) {
    const c = C[0];
    const th = o.hit ?? F.reachAt(s, c.limb < 0 ? 1 : c.limb, o.from ?? 0.2, o.to ?? s.dur - 0.2, o.reach || {});
    const [a, , z] = F.action(s, { from: Math.max(0, th - 1.5), to: Math.min(s.dur, th + 1.5) });
    const before = L.clamp(th - a, c.t, c.t * pace), after = L.clamp(z - th, (dur - c.t) * 0.8, (dur - c.t) * pace);
    win ||= [Math.max(0, th - before), Math.min(s.dur, th + after)];
    map ||= [[c.t, th]];
    if (o.align === undefined) al.aim = { ...c, src: th };
  } else if (G.info.thud || o.thud) {
    const th = o.hit ?? F.thudAt(s, 0, o.h ?? 0.3), at = o.thud ?? G.info.thud;
    const [a] = F.action(s, { to: th, th: 0.25 });
    win ||= [Math.max(0, th - L.clamp(th - a, at, at * (o.pace ?? 2.2))), Math.min(s.dur, th + (dur - at) * 1.3)];
    map ||= [[at, th]];
  } else if (!win) {
    const [a, k, z] = F.action(s, { from: o.from, to: o.to, th: o.th ?? 0.2, bones: o.bones });
    const len = L.clamp(z - a, dur * 0.8, dur * pace);
    win = [Math.max(0, a - 0.03), Math.min(s.dur, a + len)];
    if (o.peak !== undefined) { const x = o.x ?? F.extreme(s, win[0], win[1]); map ||= [[o.peak < 0 ? -o.peak * dur : o.peak, x]]; }
  }
  // align on the window, keeping the mapping valid
  const w = s.cut(win[0], win[1]);
  if (al.aim) al.aim = { ...al.aim, src: al.aim.src - win[0] };
  const placed = o.align === false ? w : F.align(G, w, al);
  return F.fit(G, placed, { ...o, win: [0, placed.dur], map: map && map.map(([t, x]) => [t, x - win[0]]) });
}

export function build(name, m) {
  const E = PERF[name], G = guideFor(name);
  G.meta = { ...G.meta, info: m.info };
  const src = E.make ? null : source(name, E);
  const s = E.make ? E.make(G, m) : typeof E.fit === 'function' ? E.fit(G, src, m) : autoFit(G, src, E.fit || {});
  if (E.then) E.then(s, G, m);
  if (!m.loop && E.ease !== false && !/spasm|electro/.test(name)) {
    Fam.ease(s, E.ease || 1.0, m.hits || []);
    if (G.seq && E.exact !== false && G.meta.at !== null) for (const c of F.contactsOf(G)) if (c.limb >= 0 && c.limb < 4) Fam.exact(s, c, 0.03);
  }
  return s;
}
