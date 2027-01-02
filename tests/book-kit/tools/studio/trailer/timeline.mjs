// Turns a trailer description into a frame-exact timeline on a beat grid. Pure.
import { makeSpeed, timeMap } from '../shared/camera.mjs';

export class PlanError extends Error {}
const bad = m => { throw new PlanError(m); };

export const TRANSITIONS = ['cut', 'dissolve', 'dip', 'dipwhite', 'flash', 'whip', 'wipe', 'zoom', 'blur'];
// Fields that belong to the edit rather than the rendered shot.
const EDIT_ONLY = ['grade', 'vf', 'fadeIn', 'fadeOut', 'flash', 'sfxGain', 'mute', 'only', 'skip', 'tail', 'note', 'text', 'zoom', 'hold', 'color', 'flip', 'gameVoice'];
export const CUT_KEYS = ['shot', 'in', 'beats', 'bars', 'len', 'transition', 'tr', 'rate', 'id', 'card', 'file', 'image', 'fill', ...EDIT_ONLY];

// "2.5" seconds, "4b" beats, "2bar"/"2m" bars, "1:02.5", "@name+0.5", "name-1b".
export function makeClock({ bpm = 120, offset = 0, meter = 4 } = {}) {
  const beat = 60 / bpm;
  const marks = new Map();
  const span = v => {
    if (typeof v === 'number') return v;
    if (v && typeof v === 'object') return v.beats !== undefined ? v.beats * beat : v.bars !== undefined ? v.bars * beat * meter : v.dur ?? v.len ?? 0;
    const s = String(v).trim();
    let m;
    if ((m = /^(-?[\d.]+)\s*(b|beats?)$/i.exec(s))) return +m[1] * beat;
    if ((m = /^(-?[\d.]+)\s*(bars?|m)$/i.exec(s))) return +m[1] * beat * meter;
    if ((m = /^(-?[\d.]+)\s*(s|sec)?$/i.exec(s))) return +m[1];
    if ((m = /^(-?[\d.]+)f$/i.exec(s))) return +m[1] / 60;
    if ((m = /^(\d+):([\d.]+)$/.exec(s))) return +m[1] * 60 + +m[2];
    return bad(`cannot read duration "${v}"`);
  };
  const at = v => {
    if (v === undefined || v === null) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'object') { if (v.beat !== undefined) return offset + v.beat * beat; if (v.bar !== undefined) return offset + v.bar * beat * meter; return at(v.cut ?? v.mark ?? 0) + span(v.offset ?? 0); }
    const s = String(v).trim();
    if (/^-?[\d.]+\s*(b|beats?|bars?|m)$/i.test(s)) return offset + span(s);
    if (/^-?[\d.]+\s*(s|sec|f)?$/i.test(s) || /^\d+:[\d.]+$/.test(s)) return span(s);
    if (marks.has(s)) return marks.get(s);
    const m = /^@?(.+?)(\.end)?\s*(?:([+-])\s*([\d.]+\s*[a-z]*))?$/i.exec(s);
    const key = m && m[1] + (m[2] || '');
    if (!m || !marks.has(key)) return bad(`cannot read time "${v}"${marks.size ? ` (marks: ${[...marks.keys()].filter(k => !k.endsWith('.end')).slice(0, 30).join(', ')})` : ''}`);
    return marks.get(key) + (m[3] ? (m[3] === '-' ? -1 : 1) * span(m[4]) : 0);
  };
  const snap = (t, div = 1) => offset + Math.round((t - offset) / (beat / div)) * (beat / div);
  return { bpm, beat, offset, meter, span, at, snap, marks };
}

export function transition(t, clock) {
  if (!t || t === 'cut') return { type: 'cut', dur: 0 };
  if (typeof t === 'number') t = { type: 'dissolve', dur: t };
  if (typeof t === 'string') { const [type, d] = t.split(/[: ]/); t = { type, dur: d }; }
  let type = { crossfade: 'dissolve', fade: 'dissolve', xfade: 'dissolve', black: 'dip', dipblack: 'dip', white: 'dipwhite', fadewhite: 'dipwhite' }[t.type] || t.type || 'dissolve';
  if (!TRANSITIONS.includes(type)) bad(`unknown transition "${t.type}" (${TRANSITIONS.join(', ')})`);
  const def = { dissolve: 0.5, dip: 0.6, dipwhite: 0.5, flash: 0.25, whip: 0.3, wipe: 0.4, zoom: 0.35, blur: 0.4 }[type];
  return { ...t, type, dur: t.dur !== undefined ? clock.span(t.dur) : def };
}
// Transitions that show both shots at once need extra frames on each side.
export const overlaps = t => ['dissolve', 'whip', 'wipe', 'zoom', 'blur'].includes(t.type);

export function plan(doc, o = {}) {
  const fps = o.fps || doc.fps || 60, length = o.duration || doc.duration || 30;
  const clock = makeClock({ bpm: o.bpm || (typeof doc.bpm === 'number' ? doc.bpm : 120), offset: doc.beatOffset || 0, meter: doc.meter || 4 });
  const total = Math.round(length * fps);
  const shots = new Map();
  const defs = doc.defaults || {};
  const addShot = (id, s) => {
    if (!/^[\w.-]+$/.test(id)) bad(`shot id "${id}" may only use letters, digits, dot, dash and underscore`);
    const x = { ...defs, ...s, id };
    if (defs.opts || s.opts) x.opts = { ...(defs.opts || {}), ...(s.opts || {}) };
    if (x.from) { const b = shots.get(x.from) || bad(`shot ${id}: unknown base "${x.from}"`); const { from, ...rest } = s; return addShot(id, { ...b, ...rest, opts: { ...(b.opts || {}), ...(s.opts || {}) } }); }
    if (doc.demo !== undefined) x.demo ??= doc.demo;
    if (doc.query) x.query = [doc.query, x.query].filter(Boolean).map(q => (typeof q === 'string' ? q : new URLSearchParams(q).toString())).join('&');
    x.hud = !!x.hud; x.seed ??= 7;
    shots.set(id, x); return x;
  };
  if (Array.isArray(doc.shots)) doc.shots.forEach((s, i) => addShot(String(s.id ?? `s${i + 1}`), s));
  else for (const [id, s] of Object.entries(doc.shots || {})) addShot(id, s);

  let edit = doc.edit || doc.cuts;
  if (!edit) edit = [...shots.values()].filter(s => !s.spare).map(s => ({ shot: s.id, ...(s.beats ? { beats: s.beats } : s.bars ? { bars: s.bars } : { len: s.dur ?? 2 }) }));
  if (!edit.length) bad('the trailer has no shots');

  // Pass 1: lengths.
  const cuts = edit.map((e, i) => {
    if (typeof e === 'string') e = { shot: e };
    if (Array.isArray(e)) e = { shot: e[0], ...(typeof e[1] === 'number' ? { beats: e[1] } : { len: e[1] }), in: e[2] || 0, ...(e[3] || {}) };
    const c = { i, in: e.in !== undefined ? clock.span(e.in) : 0, rate: e.rate || 1, tr: transition(e.transition ?? e.tr ?? (i ? doc.transition : null), clock) };
    for (const k of EDIT_ONLY) if (e[k] !== undefined) c[k] = e[k];
    if (e.card !== undefined) {
      c.kind = 'card';
      c.card = typeof e.card === 'string' ? { kind: e.card, ...(doc.cards?.[e.card] || {}) } : { ...(doc.cards?.[e.card.kind] || {}), ...e.card };
      for (const [k, v] of Object.entries(e)) if (!CUT_KEYS.includes(k) || k === 'text') c.card[k] = v;
      delete c.text;
      c.name = e.id || (typeof e.card === 'string' ? e.card : e.card.id || e.card.kind || 'card');
    }
    else if (e.file || e.image) { c.kind = e.file ? 'file' : 'image'; c.src = e.file || e.image; c.name = e.id || `media${i + 1}`; }
    else if (e.color && !e.shot) { c.kind = 'color'; c.name = e.id || `color${i + 1}`; }
    else {
      c.kind = 'shot';
      let id = e.shot;
      if (!id) {
        // Inline shot definition.
        const s = Object.fromEntries(Object.entries(e).filter(([k]) => !CUT_KEYS.includes(k)));
        if (s.scene === undefined && !s.opts && !s.args && !s.call) bad(`cut ${i + 1} names no shot`);
        id = String(e.id ?? `c${i + 1}`); delete s.dur; addShot(id, s);
      }
      if (!shots.has(id)) bad(`cut ${i + 1}: unknown shot "${id}"`);
      c.shot = id; c.name = e.id || id;
    }
    const sh = c.shot && shots.get(c.shot);
    if (e.len === 'fill' || e.fill || e.beats === 'fill') c.fill = true;
    else if (e.beats !== undefined) c.want = e.beats * clock.beat;
    else if (e.bars !== undefined) c.want = e.bars * clock.beat * clock.meter;
    else if (e.len !== undefined) c.want = clock.span(e.len);
    else if (e.dur !== undefined) c.want = clock.span(e.dur);
    else if (e.until !== undefined && e.shot) c.untilT = e.until;
    else if (sh?.beats) c.want = sh.beats * clock.beat;
    else if (sh?.dur) c.want = clock.span(sh.dur) - c.in;
    else c.want = 4 * clock.beat;
    if (c.want !== undefined && !(c.want > 0)) bad(`cut ${i + 1} (${c.name}) has no length`);
    return c;
  });

  // Lay out, resolving `until` and one flexible `fill` cut.
  const warnings = [];
  let t = 0;
  const fixedAfter = k => cuts.slice(k + 1).reduce((a, c) => a + (c.want || 0), 0);
  cuts.forEach((c, k) => {
    if (c.untilT !== undefined) { c.want = clock.at(c.untilT) - t; if (c.want <= 0) bad(`cut ${k + 1} (${c.name}) ends before it starts`); }
    if (c.fill) { c.want = length - t - fixedAfter(k); if (c.want < 0.2) bad(`no room left for the fill cut ${c.name}: the others already take ${(t + fixedAfter(k)).toFixed(2)}s of ${length}s`); }
    if (!clock.marks.has(c.name)) { clock.marks.set(c.name, t); clock.marks.set(c.name + '.end', t + c.want); }
    clock.marks.set(`#${k + 1}`, t); clock.marks.set(`#${k + 1}.end`, t + c.want);
    t += c.want;
  });
  const drift = length - t;
  if (Math.abs(drift) > 0.5 / fps) {
    const fit = o.fit ?? doc.fit ?? 'error';
    const msg = `the edit runs ${t.toFixed(3)}s (${(t / clock.beat).toFixed(2)} beats at ${clock.bpm} bpm) but must be ${length}s (${(length / clock.beat).toFixed(2)} beats): ${drift > 0 ? 'add' : 'remove'} ${Math.abs(drift).toFixed(3)}s / ${(Math.abs(drift) / clock.beat).toFixed(2)} beats`;
    if (fit === 'last' || Math.abs(drift) < 0.05) { const c = cuts.at(-1); c.want += drift; if (c.want < 0.1) bad(msg); if (Math.abs(drift) >= 0.05) warnings.push(msg + '; adjusted the last cut'); }
    else if (fit === 'scale') { const k = length / t; for (const c of cuts) c.want *= k; warnings.push(msg + '; scaled every cut'); }
    else if (o.lenient) warnings.push(msg);
    else bad(msg + '. Use len: "fill" on one cut, or fit: "last" | "scale".');
  }

  // Frame-exact boundaries from cumulative time, so rounding never accumulates.
  let acc = 0, f = 0;
  clock.marks.clear();
  for (const c of cuts) {
    acc += c.want; const end = Math.round(acc * fps);
    c.f0 = f; c.n = Math.max(1, end - f); f = c.f0 + c.n; c.t = c.f0 / fps; c.dur = c.n / fps;
    if (!clock.marks.has(c.name)) { clock.marks.set(c.name, c.t); clock.marks.set(c.name + '.end', c.t + c.dur); }
    clock.marks.set(`#${c.i + 1}`, c.t); clock.marks.set(`#${c.i + 1}.end`, c.t + c.dur);
  }
  if (Math.abs(drift) <= 0.5 / fps || (o.fit ?? doc.fit ?? 'error') !== 'error' || Math.abs(drift) < 0.05) { const c = cuts.at(-1); c.n = total - c.f0; c.dur = c.n / fps; f = total; }
  clock.marks.set('end', f / fps); clock.marks.set('start', 0);
  for (const [k, v] of Object.entries(doc.marks || {})) clock.marks.set(k, clock.at(v));

  // Handles for overlapping transitions, centred on the cut.
  for (const c of cuts) { c.pre = 0; c.post = 0; }
  cuts.forEach((c, k) => {
    if (!k) { if (overlaps(c.tr)) c.tr = { type: 'cut', dur: 0 }; c.tr.n = Math.round(c.tr.dur * fps); return; }
    const p = cuts[k - 1]; let n = Math.round(c.tr.dur * fps);
    n = Math.min(n, Math.floor(Math.min(c.n, p.n) * (overlaps(c.tr) ? 1 : 1.6)));
    c.tr.n = n;
    if (overlaps(c.tr) && n > 1) { const a = n >> 1; c.pre = a; p.post = n - a; c.tr.a = a; c.tr.b = n - a; }
    else if (overlaps(c.tr)) c.tr = { type: 'cut', dur: 0, n: 0 };
  });

  // Which frames of each shot are needed.
  const handle = Math.round((doc.handle ?? 0) * fps);
  const need = new Map();
  for (const c of cuts) {
    if (c.kind !== 'shot') continue;
    let a = Math.round(c.in * fps) - Math.ceil(c.pre * c.rate);
    if (a < 0) { c.padIn = Math.ceil(-a / c.rate); a = 0; } // not enough head: hold the first frame
    const b = Math.round(c.in * fps) + Math.ceil((c.n + c.post) * c.rate);
    c.srcIn = Math.round(c.in * fps);
    const r = need.get(c.shot) || { from: Infinity, to: 0 };
    r.from = Math.min(r.from, Math.max(0, a - handle)); r.to = Math.max(r.to, b + handle);
    need.set(c.shot, r);
  }
  for (const [id, sh] of shots) {
    const r = need.get(id);
    // Camera paths and ramps span the shot's own duration, or what the edit uses of it.
    const used = cuts.filter(c => c.shot === id).reduce((m, c) => Math.max(m, c.in + c.dur * c.rate), 0);
    sh.dur = sh.dur !== undefined ? clock.span(sh.dur) : sh.beats ? sh.beats * clock.beat : sh.bars ? sh.bars * clock.beat * clock.meter : used || 3;
    sh.frames = Math.max(1, Math.round(sh.dur * fps));
    if (r) sh.range = [doc.fullShots ? 0 : r.from, doc.fullShots ? Math.max(r.to, sh.frames) : r.to];
    else if (sh.spare === 'render' || o.all) sh.range = [0, sh.frames];
  }
  return { fps, length, total: f, clock, cuts, shots, warnings, need };
}

// Splits frame ranges into resumable chunks of similar cost.
export function chunkShots(list, { size = 90, min = 30 } = {}) {
  const out = [];
  for (const { id, range, whole } of list) {
    const [a, b] = range, n = b - a; if (n <= 0) continue;
    const parts = whole ? 1 : Math.max(1, Math.min(Math.round(n / size), Math.floor(n / min))), step = Math.ceil(n / parts);
    for (let i = 0; i < parts; i++) { const from = a + i * step, to = Math.min(b, from + step); if (to > from) out.push({ shot: id, index: i, of: parts, from, to }); }
  }
  return out;
}

export function describe(P) {
  const L = P.cuts.map(c => `${String(c.i + 1).padStart(3)} ${c.t.toFixed(2).padStart(6)}–${(c.t + c.dur).toFixed(2).padEnd(6)} ${c.dur.toFixed(2)}s ${(c.dur / P.clock.beat).toFixed(2).padStart(5)}b  ${c.name.padEnd(18)} ${c.kind === 'shot' ? `in ${c.in.toFixed(2)}` : c.kind}${c.tr.type !== 'cut' ? `  ${c.tr.type} ${(c.tr.n / P.fps).toFixed(2)}s` : ''}${c.rate !== 1 ? `  x${c.rate}` : ''}${c.note ? '  ' + c.note : ''}`);
  const frames = [...P.shots.values()].reduce((a, s) => a + (s.range ? s.range[1] - s.range[0] : 0), 0);
  L.push(`${P.cuts.length} cuts, ${(P.total / P.fps).toFixed(3)}s, ${P.total} frames at ${P.fps} fps, ${P.clock.bpm} bpm; ${frames} frames to render`);
  return [...L, ...P.warnings.map(w => 'warning: ' + w)].join('\n');
}

export const shotClock = (sh, fps = 60) => timeMap(makeSpeed(sh.speed, sh.dur), Math.max(sh.frames, sh.range?.[1] || 0), fps);
