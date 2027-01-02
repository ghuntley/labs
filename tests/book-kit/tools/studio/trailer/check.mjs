// Delivery checks: container, streams, loudness, black and frozen frames, intelligible speech.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { run, ffprobe, exists, readJSON, writeJSON, mkdir, HOME, KIT, log, sh, has } from '../lib/util.mjs';
import { measureLoudness } from './mix.mjs';
import { sidecar } from './edit.mjs';

export function atoms(file) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, out = [], h = Buffer.alloc(16); let at = 0;
  try {
    while (at + 8 <= size) {
      fs.readSync(fd, h, 0, 16, at); let n = h.readUInt32BE(0); out.push(h.toString('latin1', 4, 8));
      if (n === 1) n = Number(h.readBigUInt64BE(8)); else if (n === 0) break;
      if (n < 8) break; at += n;
    }
  } finally { fs.closeSync(fd); }
  return out;
}

// Per-frame brightness and change, from a small grey decode.
export function scan(file, { w = 160, h = 90, crop = 0 } = {}) {
  return new Promise((ok, no) => {
    const vf = `${crop ? `crop=iw:ih*${1 - 2 * crop},` : ''}scale=${w}:${h}:flags=area,format=gray`;
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-an', '-vf', vf, '-f', 'rawvideo', 'pipe:1']);
    const N = w * h, mean = [], diff = [], dark = []; let buf = Buffer.alloc(0), prev = null;
    p.stdout.on('data', d => {
      buf = buf.length ? Buffer.concat([buf, d]) : d;
      while (buf.length >= N) {
        const f = buf.subarray(0, N); let s = 0, k = 0, df = 0;
        for (let i = 0; i < N; i++) { s += f[i]; if (f[i] < 20) k++; if (prev) df += Math.abs(f[i] - prev[i]); }
        mean.push(s / N); dark.push(k / N); diff.push(prev ? df / N : 0);
        prev = Buffer.from(f); buf = buf.subarray(N);
      }
    });
    p.on('error', no); p.on('close', c => (c ? no(new Error('could not decode ' + file)) : ok({ mean, diff, dark })));
  });
}

const spans = (flags, min) => { const out = []; let a = -1; for (let i = 0; i <= flags.length; i++) { if (flags[i] && a < 0) a = i; else if (!flags[i] && a >= 0) { if (i - a >= min) out.push([a, i]); a = -1; } } return out; };

// Finds black stretches, frozen stretches, single-frame pops and repeated frames.
export function inspect({ mean, diff, dark }, fps, cuts = [], { step = 1 } = {}) {
  const n = mean.length, cutAt = new Int32Array(n).fill(-1);
  cuts.forEach((c, i) => { for (let f = c.f0; f < Math.min(n, c.f0 + c.n); f++) cutAt[f] = i; });
  const near = (f, r) => cuts.some(c => Math.abs(c.f0 - f) <= r + Math.round(((c.trDur || 0) * fps) / 2));
  const excused = f => {
    const c = cuts[cutAt[f]]; if (!c) return f < fps * 0.5 || f > n - fps;
    const nx = cuts[cutAt[f] + 1], r = Math.round(fps * 0.6);
    if (c.kind === 'color' || c.kind === 'card') return true;
    if (f - c.f0 < r && (c.fadeIn || /dip/.test(c.tr) || c.f0 === 0)) return true;
    if (c.f0 + c.n - f < r && (c.fadeOut || (nx && /dip/.test(nx.tr)) || !nx)) return true;
    return false;
  };
  const name = f => cuts[cutAt[f]]?.name;
  const T = ([a, b]) => ({ t: +(a / fps).toFixed(2), dur: +((b - a) / fps).toFixed(2), cut: name((a + b) >> 1) });
  const black = spans(mean.map((m, i) => m < 10 && dark[i] > 0.97 && !excused(i)), Math.round(fps * 0.15)).map(T);
  const moving = f => { const c = cuts[cutAt[f]]; return !c || !c.still; };
  const frozen = spans(diff.map((d, i) => i > 0 && d < 0.02 && mean[i] >= 10 && moving(i)), Math.round(fps * 0.75)).map(T);
  const pops = [], dupes = [];
  for (let i = 2; i < n - 2; i++) {
    // A frame unlike both neighbours while they resemble each other.
    if (step === 1 && diff[i] > 12 && diff[i + 1] > 12 && Math.abs(mean[i - 1] - mean[i + 1]) < Math.abs(mean[i] - mean[i - 1]) * 0.3 && !near(i, 2)) pops.push({ t: +(i / fps).toFixed(2), cut: name(i) });
  }
  for (const c of cuts) {
    if (c.still) continue;
    const d = diff.slice(c.f0 + 2, c.f0 + c.n - 1); if (d.length < 20) continue;
    const live = step > 1 ? d.filter(v => v > 0.05) : d; if (!live.length) continue;
    const med = [...live].sort((a, b) => a - b)[live.length >> 1];
    const rep = d.filter(v => v < Math.max(0.02, med * 0.05)).length;
    if (med > 0.4 && rep / d.length > 0.2) dupes.push({ cut: c.name, t: c.t, share: +(rep / d.length).toFixed(2) });
    // An unplanned hard cut inside a shot: one change far above its neighbours.
    d.forEach((v, k) => {
      if (v < 22 || v < med * 6 || near(c.f0 + 2 + k, 3)) return;
      const around = [...d.slice(Math.max(0, k - 6 * step), k), ...d.slice(k + 1, k + 1 + 6 * step)];
      if (v > Math.max(...around) * 2.5) pops.push({ t: +((c.f0 + 2 + k) / fps).toFixed(2), cut: c.name, jump: true });
    });
  }
  return { black, frozen, pops: pops.slice(0, 20), dupes };
}

// ------------------------------------------------------------------ speech
const NUM = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' };
export const words = s => String(s || '').toLowerCase().replace(/\[[^\]]*\]|\{[^}]*\}|<[^>]*>|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/[’‘`]/g, "'").replace(/(\d+)/g, d => NUM[d] ?? d).replace(/[^a-z0-9'\u00c0-\uffff]+/g, ' ').replace(/'/g, '').split(' ').filter(Boolean);
const close = (a, b) => {
  if (a === b) return true; if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 2) return false;
  // Tolerate small misspellings of invented names.
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length] <= (a.length > 6 ? 2 : 1);
};
// Share of expected words heard in order. For trimmed lines, the share of heard words that belong.
export function match(expected, heard, trimmed = false) {
  const A = words(expected), B = words(heard);
  if (!A.length) return 1; if (!B.length) return 0;
  let prev = new Array(B.length + 1).fill(0);
  for (let i = 1; i <= A.length; i++) { const cur = [0]; for (let j = 1; j <= B.length; j++) cur[j] = close(A[i - 1], B[j - 1]) ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev = cur; }
  const l = prev[B.length];
  return +(trimmed ? l / Math.max(B.length, Math.min(A.length, 3)) : l / A.length).toFixed(2);
}

const ASR = process.env.STUDIO_ASR || path.join(KIT, 'asr');
export async function ensureAsr(install = true) {
  const env = { PYTHONPATH: [path.join(ASR, 'py'), process.env.PYTHONPATH].filter(Boolean).join(':'), HF_HOME: process.env.HF_HOME || path.join(ASR, 'hf'), HF_HUB_DISABLE_PROGRESS_BARS: '1', TOKENIZERS_PARALLELISM: 'false' };
  const ok = () => sh('python3', ['-c', 'import faster_whisper'], { env: { ...process.env, ...env } }) !== null;
  if (ok()) return env;
  if (!install || !has('python3')) return null;
  log(`installing faster-whisper into ${ASR} (once)`);
  mkdir(ASR);
  let r = await run('python3', ['-m', 'pip', 'install', '-q', '--target', path.join(ASR, 'py'), 'faster-whisper'], { allowFail: true }).catch(e => ({ code: 1, stderr: e.message }));
  if (r.code) r = await run('python3', ['-m', 'pip', 'install', '-q', '--break-system-packages', '--target', path.join(ASR, 'py'), 'faster-whisper'], { allowFail: true }).catch(e => ({ code: 1, stderr: e.message }));
  if (r.code || !ok()) { log('could not install faster-whisper: ' + r.stderr.slice(-300)); return null; }
  return env;
}
export async function transcribe(file, lines, { model, lang } = {}) {
  const env = await ensureAsr(); if (!env) return null;
  const job = path.join(mkdir(path.join(ASR, 'jobs')), `${process.pid}.json`);
  writeJSON(job, { file: path.resolve(file), lines, model: model || (lang && lang !== 'en' ? 'small' : 'small.en'), lang });
  try { const r = await run('python3', [path.join(HOME, 'trailer/asr.py'), job], { env }); return JSON.parse(r.stdout.toString().trim().split('\n').at(-1)); } finally { fs.rmSync(job, { force: true }); }
}

// ------------------------------------------------------------------ the check
export async function check(file, o = {}) {
  if (!file || !exists(file)) throw new Error(`no such file: ${file}`);
  const side = o.side || readJSON(o.sidecar || sidecar(file), null);
  // The delivery spec, unless the trailer description itself asked for another.
  const want = { w: 1920, h: 1080, fps: 60, duration: 30, maxMB: 90, lufs: -14, tol: 1, peak: -1, ...(side?.draft ? { w: side.size[0], h: side.size[1], fps: side.fps, duration: side.duration } : side?.spec || {}), ...(o.expect || {}) };
  const R = []; const add = (name, ok, detail, level = 'error') => R.push({ name, ok: !!ok, level: ok ? 'ok' : level, detail });

  const pr = await ffprobe(file), v = pr.streams.find(s => s.codec_type === 'video'), a = pr.streams.find(s => s.codec_type === 'audio');
  const size = fs.statSync(file).size, dur = +pr.format.duration;
  const [fn, fd] = (v?.avg_frame_rate || '0/1').split('/').map(Number), fps = fn / (fd || 1);
  add('video codec', v?.codec_name === 'h264' && v.pix_fmt === 'yuv420p', `${v?.codec_name} ${v?.profile} ${v?.pix_fmt}`);
  add('resolution', v?.width === want.w && v?.height === want.h, `${v?.width}x${v?.height}`);
  add('frame rate', Math.abs(fps - want.fps) < 0.01 && v?.r_frame_rate === v?.avg_frame_rate, `${fps.toFixed(3)} fps`);
  add('duration', Math.abs(dur - want.duration) < 0.0015 && Math.abs(+v?.duration - want.duration) < 0.0015, `${dur.toFixed(3)}s (video ${(+v?.duration).toFixed(3)}s)`);
  add('size', size < want.maxMB * 1e6, `${(size / 1e6).toFixed(1)} MB, ${(pr.format.bit_rate / 1e6).toFixed(1)} Mbit/s`);
  const at = atoms(file); add('faststart', at.indexOf('moov') >= 0 && at.indexOf('moov') < at.indexOf('mdat'), at.join(' '));
  add('audio codec', a?.codec_name === 'aac' && +a.sample_rate === 48000 && a.channels === 2, a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels} ch ${Math.round(a.bit_rate / 1000)} kbps` : 'no audio');

  const [L, S, sil] = await Promise.all([
    a ? measureLoudness(file) : null,
    v ? scan(file, { crop: side?.letterbox ? side.letterbox / side.size[1] : 0 }) : null,
    a ? run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'silencedetect=n=-50dB:d=0.5', '-f', 'null', '-']) : null,
  ]);
  if (L) {
    add('loudness', Math.abs(L.lufs - want.lufs) <= want.tol, `${L.lufs} LUFS (target ${want.lufs} ±${want.tol}), range ${L.lra} LU`);
    add('true peak', L.peak < want.peak, `${L.peak} dBTP (limit ${want.peak})`);
    const st = [...sil.stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => +m[1]), en = [...sil.stderr.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
    const gaps = st.map((s, i) => [Math.max(0, s), en[i] ?? dur]).filter(([s, e]) => !(side?.mix?.mute || []).some(([x, y]) => s >= x - 0.3 && e <= y + 0.3) && !(e > dur - 0.1 && dur - s < 1.2));
    add('no dead air', !gaps.length, gaps.length ? gaps.map(([s, e]) => `${s.toFixed(1)}–${e.toFixed(1)}s`).join(', ') : 'none over 0.5s', 'warn');
  }
  let I = null;
  if (S) {
    add('frame count', S.mean.length === Math.round(want.duration * want.fps), `${S.mean.length} frames`);
    I = inspect(S, fps || want.fps, side?.cuts || [], { step: side?.every || 1 });
    const fmt = l => l.map(x => `${x.t}s${x.dur ? ` for ${x.dur}s` : ''}${x.cut ? ` (${x.cut})` : ''}`).join(', ') || 'none';
    add('black frames', !I.black.length, fmt(I.black));
    add('frozen frames', !I.frozen.length, fmt(I.frozen), 'warn');
    add('pops and jumps', !I.pops.length, fmt(I.pops), 'warn');
    if (!side?.draft) add('smooth motion', !I.dupes.length, I.dupes.map(d => `${d.cut}: ${Math.round(d.share * 100)}% repeated frames`).join(', ') || 'no repeated frames', 'warn');
  }
  for (const w of side?.mix?.warnings || []) add('mix', false, w, 'warn');

  let speech = null;
  const lines = (o.lines || side?.voice || []).filter(l => l.text);
  if (a && o.asr !== false && (lines.length || o.asr === 'force')) {
    log('listening for speech…');
    try {
      const t = await transcribe(file, lines, { model: o.model, lang: o.lang });
      if (!t) add('speech', false, 'speech recognition unavailable', 'warn');
      else {
        speech = { full: t.full, lines: lines.map((l, i) => ({ t: l.t, expected: l.text, heard: t.lines[i], score: match(l.text, t.lines[i], l.trimmed) })) };
        const weak = speech.lines.filter(l => l.score < (o.minScore ?? 0.6));
        if (lines.length) add('speech', !weak.length, `${lines.length - weak.length}/${lines.length} lines intelligible`, weak.some(l => l.score < 0.3) ? 'error' : 'warn');
      }
    } catch (e) { add('speech', false, 'speech recognition failed: ' + e.message.slice(-200), 'warn'); }
  }
  const res = { file, pass: !R.some(r => r.level === 'error'), checks: R, loudness: L, video: I, speech, size, duration: dur };
  if (o.out !== false) writeJSON(o.out || sidecar(file).replace(/(\.edit)?\.json$/, '.check.json'), res);
  return res;
}

export function formatCheck(r) {
  const L = r.checks.map(c => `${{ ok: ' ok ', warn: 'warn', error: 'FAIL' }[c.level]}  ${c.name.padEnd(15)} ${c.detail}`);
  if (r.speech) {
    for (const l of r.speech.lines) L.push(`      ${l.t.toFixed(2).padStart(6)} ${String(Math.round(l.score * 100)).padStart(3)}%  heard: ${l.heard || '(nothing)'}${l.score < 0.8 ? `\n                   meant: ${l.expected}` : ''}`);
    if (!r.speech.lines.length) for (const s of r.speech.full) L.push(`      ${s.t.toFixed(2)} ${s.text}`);
  }
  L.push(r.pass ? `PASS ${r.file}` : `FAILED ${r.file}`);
  return L.join('\n');
}
