// Mixes music, game effects, accents and voice with ducking, then masters.
import path from 'node:path';
import { log, mkdir, writeJSON, ffmpeg, fail, run } from '../lib/util.mjs';
import { writeWav, rawIn, rawBuf, decodeAudio } from '../lib/audio.mjs';
import * as D from './dsp.mjs';
import { synth, SYNTHS, ENDS_ON, CENTRED } from './synth.mjs';
import { placeVoices, asList } from './project.mjs';

export const detectTempo = D.detectTempo;
const { SR } = D;

// Reference levels before mastering, as active RMS in dBFS.
export const LEVELS = { music: -20, sfx: -23, hit: -19, voice: -17, amb: -30 };
export const DUCK = { music: 7, sfx: 6, hit: 3, amb: 5 };
const UI = /^(ui[_.:-]|ui$|click|hover|menu|tick_ui|notify|objective|checkpoint|toast|select$)/i;

// Gain may be linear (0.5) or a string in dB ("-6dB").
export const G = v => (v === undefined || v === null ? 1 : typeof v === 'string' ? D.lin(parseFloat(v)) : v);
const matcher = m => (!m ? null : m instanceof RegExp ? s => m.test(s) : Array.isArray(m) ? s => m.some(k => matcher(k)(s)) : (re => s => re.test(s))(new RegExp(m, 'i')));

// Cues of every cut, moved onto the timeline and thinned out.
export function gatherCues(P, cuesOf) {
  const { tl, doc } = P, cfg = typeof doc.gameSfx === 'object' ? doc.gameSfx : {};
  if (doc.gameSfx === false) return [];
  const skip = matcher(cfg.skip), only = matcher(cfg.only), gap = cfg.gap ?? 0.08, out = [];
  for (const c of tl.cuts) {
    if (c.kind !== 'shot' || c.mute || c.sfxGain === 0) continue;
    const cs = matcher(c.skip), co = matcher(c.only), last = {};
    for (const q of cuesOf(c.shot) || []) {
      if (q.voice !== undefined || q.score !== undefined) continue;
      if (q.t < c.in - 0.03 || q.t >= c.in + c.dur * c.rate) continue;
      const n = String(q.name);
      if ((cfg.ui !== true && UI.test(n)) || skip?.(n) || cs?.(n) || (only && !only(n)) || (co && !co(n))) continue;
      if (q.t - (last[n] ?? -9) < gap) continue; last[n] = q.t;
      const g = G(c.sfxGain) * (q.gain ?? 1);
      const cue = { ...q, t: +(c.t + Math.max(0, q.t - c.in) / c.rate).toFixed(4), gain: g };
      for (const k of ['v', 'g', 'vol', 'volume']) if (typeof cue[k] === 'number') cue[k] = g;
      out.push(cue);
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

async function stretch(x, tempo) {
  const f = []; let t = tempo; while (t > 2) { f.push('atempo=2'); t /= 2; } while (t < 0.5) { f.push('atempo=0.5'); t /= 0.5; } f.push(`atempo=${t}`);
  const r = await ffmpeg([...rawIn, '-i', 'pipe:0', '-af', f.join(','), '-f', 'f32le', 'pipe:1'], { input: rawBuf(x) });
  const o = new Float32Array(r.stdout.length / 4); new Uint8Array(o.buffer).set(r.stdout); return o;
}

function treat(x, s) {
  if (s.reverse) x = D.reverse(x);
  if (s.rate && s.rate !== 1) x = D.resample(x, s.rate);
  if (s.lowpass) D.lp(x, s.lowpass, 2);
  if (s.highpass) D.hp(x, s.highpass, 2);
  if (s.radio) { x = D.band(x, 350, 3400); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 4) / 3; }
  if (s.pan) D.pan(x, s.pan);
  return x;
}
const level = (x, target, lo = 0.1, hi = 12) => { const r = D.activeRms(x); return r > 1e-5 ? Math.max(lo, Math.min(hi, D.lin(target) / r)) : 1; };

export async function mixdown(P, { cuesOf = () => [], out = P.path('mix'), stems = false, quiet = false } = {}) {
  const { tl, doc, bank } = P, C = tl.clock, len = tl.total / tl.fps, M = doc.mix || {};
  const say = (...a) => { if (!quiet) log(...a); };
  const L = { ...LEVELS, ...(M.levels || {}) };
  const bus = Object.fromEntries(Object.keys(LEVELS).map(k => [k, D.silence(len)]));
  const warnings = [], report = { music: [], voice: [], sfx: 0, accents: 0 };
  const keys = k => k?.map(([t, g]) => [C.at(t), G(g)]);
  const span = (s, t, def) => (s.dur !== undefined ? C.span(s.dur) : s.until !== undefined ? C.at(s.until) - t : s.end !== undefined ? C.at(s.end) - t : def);

  // ---- music
  const music = asList(doc.music).map(m => (typeof m === 'string' ? { track: m } : m));
  const starts = music.map(m => C.at(m.t ?? m.at ?? 0));
  for (let i = 0; i < music.length; i++) {
    const m = music[i], t = starts[i], next = starts.slice(i + 1).find(s => s > t);
    const dur = Math.min(len - t, span(m, t, (next ?? len) - t + (next !== undefined && m.crossfade ? C.span(m.crossfade) : 0)));
    const from = C.span(m.from ?? 0);
    const a = await bank.music(m.file ? { file: m.file, offset: m.offset, duration: m.duration, byteOffset: m.byteOffset, byteLength: m.byteLength } : m.track ?? m.id, Math.ceil(Math.max(32, from + dur + 1)));
    let src = a.pcm;
    const tempo = m.tempo ?? (m.sync && (m.bpm || a.meta.bpm) ? C.bpm / (m.bpm || a.meta.bpm) : 1);
    if (Math.abs(tempo - 1) > 0.002) src = await stretch(src, tempo);
    const have = D.frames(src) / SR, looping = m.loop ?? a.meta.loop ?? false;
    const short = !looping && from + dur > have + 0.5;
    if (short) warnings.push(`music ${m.track || m.file} is ${(from + dur - have).toFixed(1)}s short; ${m.loop === false ? 'silence follows' : 'looping it (set loop to choose)'}`);
    let x = looping || (short && m.loop !== false) ? D.loop(src, from, dur) : D.slice(src, from, dur);
    const g = (m.normalize === false ? 1 : level(x, L.music, 0.1, 8)) * G(m.gain);
    x = treat(D.gain(x, g), m);
    D.fade(x, C.span(m.fadeIn ?? (t > 0 ? 0.05 : 0.01)), C.span(m.fadeOut ?? (next !== undefined ? 0.3 : 0.8)), 1.5);
    D.automate(x, keys(m.env), t);
    if (m.ring) { const tail = D.slice(x, Math.max(0, dur - 0.5)); D.mixInto(bus.music, D.gain(D.reverb(tail, { size: 0.95, tail: 3 }), m.ring === true ? 0.8 : m.ring), t + Math.max(0, dur - 0.5)); }
    D.mixInto(bus.music, x, t);
    report.music.push({ track: m.track || m.id || m.file, t, dur, from });
  }

  // ---- ambience beds
  for (const m of asList(doc.ambience)) {
    const t = C.at(m.t ?? 0), dur = Math.min(len - t, span(m, t, len - t));
    const src = await source(m, dur);
    const x = treat(D.loop(src, C.span(m.from ?? 0), dur), m);
    D.gain(x, level(x, L.amb) * G(m.gain)); D.fade(x, C.span(m.fadeIn ?? 0.3), C.span(m.fadeOut ?? 0.4)); D.automate(x, keys(m.env), t);
    D.mixInto(bus.amb, x, t);
  }

  // ---- game effects
  const cues = gatherCues(P, cuesOf);
  if (cues.length) {
    try {
      const x = await bank.sfx(cues, len);
      if (x) {
        const y = x.slice(0, bus.sfx.length);
        // One gain for the whole bed keeps the game's own balance; cap it so a lone tick is not blown up.
        const r = D.activeRms(y, 0.05), g = r > 1e-5 ? Math.min(6, Math.max(0.2, D.lin(L.sfx) / r), 1.5 / (D.peak(y) || 1)) : 1;
        D.mixInto(bus.sfx, y, 0, g * G(doc.gameSfx?.gain));
        report.sfx = cues.length;
      } else warnings.push('the game logged sound cues but offers no way to render them; add audio.sfx to the adapter');
    } catch (e) { warnings.push(`game effects failed: ${e.message.split('\n')[0]}`); }
  }

  // ---- accents and placed effects
  async function source(s, dur) {
    const id = s.sound ?? s.id ?? s.name;
    if (s.file) return decodeAudio({ file: s.file, offset: s.offset, duration: s.duration, byteOffset: s.byteOffset, byteLength: s.byteLength }, bank.where);
    if (typeof id === 'string' && id.startsWith('synth:')) return synth(id.slice(6), dur);
    if (s.track) return (await bank.music(s.track, 32)).pcm;
    const x = await bank.sfx([{ ...(s.cue || {}), t: 0, name: id, gain: 1 }], Math.min(12, (dur || 4) + 0.5));
    if (x && D.peak(x) > 1e-4) return x;
    if (SYNTHS[id]) return synth(id, dur);
    return fail(`no sound "${id}"${x ? ' in the game' : ''}; use a file, a game cue name, or synth:${Object.keys(SYNTHS).join('|')}`);
  }
  const accents = [...asList(doc.sfx)];
  if (doc.accents) accents.push(...autoAccents(tl, doc.accents === true ? {} : doc.accents));
  const gameAccents = [];
  for (const s0 of accents) {
    const s = typeof s0 === 'string' ? { sound: s0 } : Array.isArray(s0) ? { t: s0[0], sound: s0[1], ...(s0[2] || {}) } : s0;
    const id = String(s.sound ?? s.id ?? s.name ?? ''), syn = id.startsWith('synth:') ? id.slice(6) : null;
    let t = C.at(s.t ?? s.at ?? 0);
    const dur = s.dur !== undefined ? C.span(s.dur) : undefined;
    if (!s.file && !syn && !s.track && s.bus !== 'hit' && !s.reverb && !s.reverse && !s.lowpass) { gameAccents.push({ ...(s.cue || {}), t: Math.max(0, t), name: id, gain: G(s.gain), ...(s.rate ? { rate: s.rate, r: s.rate } : {}) }); continue; }
    let x = (await source(s, dur)).slice();
    if (!syn) { x = D.slice(x, C.span(s.from ?? 0), dur ?? Infinity); D.gain(x, Math.min(level(x, L.hit), 1 / (D.peak(x) || 1))); }
    else D.gain(x, 0.45);
    x = treat(x, s);
    const d = D.frames(x) / SR;
    const align = s.align ?? (syn && ENDS_ON.has(syn) ? 'end' : syn && CENTRED.has(syn) ? 'mid' : 'start');
    if (align === 'end') t -= d; else if (align === 'mid') t -= d / 2;
    D.fade(x, C.span(s.fadeIn ?? 0.002), C.span(s.fadeOut ?? 0.03));
    D.gain(x, G(s.gain));
    if (s.reverb) x = D.withReverb(x, s.reverb);
    D.mixInto(bus[s.bus] || bus.hit, x, t);
    report.accents++;
  }
  if (gameAccents.length) {
    const x = await bank.sfx(gameAccents, len);
    if (!x) fail(`cannot play "${gameAccents[0].name}": the game has no effects renderer. Use synth:${Object.keys(SYNTHS).join('|')} or a file.`);
    const r = D.activeRms(x, 0.05);
    if (r < 1e-5) warnings.push(`none of the placed effects made a sound: ${[...new Set(gameAccents.map(a => a.name))].join(', ')}`);
    else D.mixInto(bus.hit, x, 0, Math.min(8, D.lin(L.hit) / r, 1.2 / (D.peak(x) || 1)));
    report.accents += gameAccents.length;
  }

  // ---- voice
  const voices = (await placeVoices(P)).filter(v => !v.silent && v.t !== null);
  const spans = [];
  let prevEnd = -1;
  for (const v of voices) {
    const s = v.spec; let x = v.pcm.slice();
    D.hp(x, 85, 1);
    D.filter(x, D.biquad('peak', 3000, 0.8, M.presence ?? 2.5));
    D.filter(x, D.biquad('peak', 250, 1, -1.5));
    D.gain(x, level(x, L.voice, 0.25, 10));
    D.compress(x, { threshold: L.voice + 2, ratio: 3, attack: 0.004, release: 0.08 });
    D.gain(x, level(x, L.voice, 0.5, 2));
    x = treat(x, s);
    D.fade(x, C.span(s.fadeIn ?? 0.01), C.span(s.fadeOut ?? (s.dur !== undefined || s.to !== undefined ? 0.08 : 0.03)));
    D.gain(x, G(s.gain));
    if (s.reverb) x = D.withReverb(x, s.reverb);
    D.mixInto(bus.voice, x, v.t);
    const text = String(v.meta.text || v.meta.id || '');
    if (v.t < prevEnd - 0.05) warnings.push(`voice at ${v.t.toFixed(2)}s overlaps the line before: "${text.slice(0, 50)}"`);
    if (v.t + v.dur > len + 0.05) warnings.push(`voice at ${v.t.toFixed(2)}s runs ${(v.t + v.dur - len).toFixed(2)}s past the end: "${text.slice(0, 50)}"`);
    prevEnd = v.t + v.dur;
    spans.push({ a: v.t, b: Math.min(len, v.t + v.dur), clear: s.clear || 0, duck: s.duck });
    report.voice.push({ id: v.meta.id, speaker: v.meta.speaker, text, t: +v.t.toFixed(3), dur: +v.dur.toFixed(3), trimmed: s.dur !== undefined || s.to !== undefined || !!s.from || undefined });
  }
  await P.releaseAudio();

  // ---- bus processing
  const BG = { music: 1, sfx: 1, hit: 1, voice: 1, amb: 1, ...(M.bus || {}) };
  for (const k in bus) D.gain(bus[k], G(BG[k]));
  D.compress(bus.sfx, { threshold: L.sfx + 6, ratio: 3, attack: 0.003, release: 0.1 });
  D.compress(bus.hit, { threshold: L.hit + 8, ratio: 2.5, attack: 0.005, release: 0.15 });

  // ---- ducking, on a 100 Hz control curve
  const CR = 100, nc = Math.ceil(len * CR) + 1, duck = { ...DUCK, ...(typeof M.duck === 'number' ? { music: M.duck } : M.duck === false ? { music: 0, sfx: 0, hit: 0, amb: 0 } : M.duck || {}) };
  const curve = new Float32Array(nc), clear = new Float32Array(nc);
  for (const s of spans) for (let i = Math.max(0, Math.floor((s.a - 0.12) * CR)); i < Math.min(nc, Math.ceil((s.b + 0.15) * CR)); i++) { curve[i] = Math.max(curve[i], s.duck ?? 1); clear[i] = Math.max(clear[i], s.clear); }
  const smooth = (c, att, rel) => { const o = new Float32Array(nc); let v = 0; for (let i = 0; i < nc; i++) { const k = 1 - Math.exp(-1 / ((c[i] > v ? att : rel) * CR)); v += (c[i] - v) * k; o[i] = v; } return o; };
  const dc = smooth(curve, 0.06, 0.25), cc = smooth(clear, 0.04, 0.15);
  const apply = (x, depth, extra) => {
    const n = D.frames(x);
    for (let i = 0; i < n; i++) {
      const p = (i / SR) * CR, k = p | 0, f = p - k, k2 = Math.min(nc - 1, k + 1);
      const d = dc[k] + (dc[k2] - dc[k]) * f, c = cc[k] + (cc[k2] - cc[k]) * f;
      if (d < 1e-4 && c < 1e-4 && !extra) continue;
      const g = Math.exp(-depth * d * 0.115129) * (1 - c) * (extra ? extra[k] + (extra[k2] - extra[k]) * f : 1);
      x[2 * i] *= g; x[2 * i + 1] *= g;
    }
  };
  // Carve the speech band out of the music while someone talks.
  if (spans.length && M.carve !== false) {
    const mid = D.band(bus.music, 500, 3500), amt = M.carve ?? 0.6;
    for (let i = 0; i < mid.length; i++) bus.music[i] -= mid[i] * amt * Math.min(1, dc[Math.min(nc - 1, ((i >> 1) / SR) * CR | 0)]);
  }
  for (const k of ['music', 'sfx', 'hit', 'amb']) if (spans.length) apply(bus[k], duck[k] || 0);

  // Keep every line intelligible: where the bed still crowds the voice, push it further down.
  const bed = D.silence(len);
  for (const k of ['music', 'sfx', 'hit', 'amb']) D.mixInto(bed, bus[k], 0);
  const want = M.margin ?? 8;
  const margins = () => { const vb = D.band(bus.voice, 300, 4000), bb = D.band(bed, 300, 4000); return spans.map(s => { const a = Math.round(s.a * SR) * 2, b = Math.round(s.b * SR) * 2; const vr = D.activeRms(vb.subarray(a, b), 0.15); return vr ? D.db(vr) - D.db(D.rms(bb, a, b)) : 99; }); };
  let mg = spans.length ? margins() : [];
  if (want !== false && mg.some(m => m < want)) {
    const ex = new Float32Array(nc);
    spans.forEach((s, j) => { const need = Math.min(12, Math.max(0, want - mg[j])); if (need > 0 && s.duck !== 0) for (let i = Math.max(0, Math.floor((s.a - 0.15) * CR)); i < Math.min(nc, Math.ceil((s.b + 0.1) * CR)); i++) ex[i] = Math.max(ex[i], need + 0.5); });
    const g = smooth(ex, 0.05, 0.25).map(v => D.lin(-v));
    for (const k of ['music', 'sfx', 'hit', 'amb']) apply(bus[k], 0, g);
    bed.fill(0); for (const k of ['music', 'sfx', 'hit', 'amb']) D.mixInto(bed, bus[k], 0);
    mg = margins();
  }
  report.voice.forEach((v, i) => (v.margin = +Math.min(60, mg[i]).toFixed(1)));

  const mix = D.mixInto(bed.slice(), bus.voice, 0);
  // Silence gaps on purpose: mix.mute = [[from, to]]
  for (const [a, b] of M.mute || []) { const t0 = C.at(a), t1 = C.at(b); D.automate(mix, [[t0 - 0.02, 1], [t0, 0], [t1 - 0.005, 0], [t1, 1]]); }
  if (M.env) D.automate(mix, keys(M.env));
  if (M.glue !== false) { const I = D.loudness(mix); if (Number.isFinite(I)) D.compress(mix, { threshold: I + 3, ratio: 1.8, attack: 0.02, release: 0.25 }); }
  D.fade(mix, 0.005, C.span(M.endFade ?? 0.4));

  mkdir(out);
  const target = M.lufs ?? -14;
  let ceiling = M.ceiling ?? -1.8, R = D.master(mix, { target, ceiling });
  const wav = path.join(out, 'mix.wav'), m4a = path.join(out, 'mix.m4a');
  // AAC adds overshoot, so judge the encoded result.
  for (let i = 0; i < 4; i++) {
    await writeWav(R.pcm, wav);
    await ffmpeg(['-i', wav, '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', m4a]);
    if (R.silent) break;
    const e = await measureLoudness(m4a);
    R.encoded = e;
    if (e.peak <= -1.1) break;
    ceiling -= e.peak + 1.3; R = D.master(mix, { target, ceiling });
  }
  if (R.silent) warnings.push('the mix is silent: add music, voice or sfx');
  if (stems) for (const k in bus) if (D.peak(bus[k]) > 0) await writeWav(bus[k], path.join(out, `stem-${k}.wav`));
  Object.assign(report, { lufs: R.encoded?.lufs ?? R.lufs, peak: R.encoded?.peak ?? R.peak, gain: +(R.gain || 0).toFixed(1), warnings, perSecond: Array.from({ length: Math.ceil(len) }, (_, i) => Math.round(D.db(D.rms(R.pcm, i * SR * 2, (i + 1) * SR * 2)))),
    buses: Object.fromEntries(Object.entries(bus).map(([k, x]) => [k, Math.round(D.db(D.activeRms(x)))])) });
  writeJSON(path.join(out, 'mix.json'), report);
  for (const v of report.voice) say(`  voice ${v.t.toFixed(2).padStart(6)}–${(v.t + v.dur).toFixed(2).padEnd(6)} +${v.margin} dB  ${v.speaker ? v.speaker + ': ' : ''}${v.text.slice(0, 70)}`);
  say(`  mix: ${report.music.length} music, ${report.sfx} game cues, ${report.accents} accents, ${report.voice.length} lines → ${R.silent ? 'silent' : `${report.lufs} LUFS, ${report.peak} dBTP`}`);
  for (const w of warnings) say('  warning: ' + w);
  return { wav, m4a, report };
}

// A restrained default layer of hits and swells derived from the edit.
export function autoAccents(tl, o = {}) {
  const out = [], g = G(o.gain), cuts = tl.cuts;
  const last = cuts.at(-1);
  out.push({ t: 0, sound: 'synth:hit', gain: 0.6 * g });
  cuts.forEach((c, i) => {
    if (!i) return;
    if (c.tr.type === 'whip' || c.tr.type === 'zoom') out.push({ t: c.t, sound: 'synth:whoosh', dur: 0.6, gain: 0.5 * g });
    else if (c.tr.type === 'flash' || c.flash) out.push({ t: c.t, sound: 'synth:hit', gain: 0.7 * g });
    else if (c.kind === 'card' && c !== last) out.push({ t: c.t, sound: 'synth:impact', gain: 0.6 * g });
  });
  if (last.kind === 'card' && last.t > 2) { out.push({ t: last.t, sound: 'synth:riser', dur: Math.min(2, last.t), gain: 0.5 * g }); out.push({ t: last.t, sound: 'synth:impact', gain: 0.9 * g }); }
  return out;
}

export async function measureLoudness(file) {
  const r = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const s = r.stderr.slice(r.stderr.lastIndexOf('Summary'));
  const n = re => { const m = re.exec(s); return m ? (m[1].includes('inf') ? -Infinity : +m[1]) : NaN; };
  return { lufs: n(/I:\s+(-?[\d.]+|-inf)/), lra: n(/LRA:\s+(-?[\d.]+)/), peak: n(/Peak:\s+(-?[\d.]+|-inf)/) };
}
