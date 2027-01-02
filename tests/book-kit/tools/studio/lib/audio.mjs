// Resolving and decoding audio: files, time slices, byte ranges inside packs, and what
// adapters return. Decoded audio is interleaved stereo Float32 at 48 kHz.
import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, exists, mkdir, WORK, hash, fail, walk } from './util.mjs';
import { audioRef, parseManifest, manifestLines, findLine } from '../shared/audio.mjs';

export const SR = 48000;
export const seconds = x => x.length / 2 / SR;

// Finds the file a reference names. Game-relative, repo-relative and list-relative paths all work.
export function locate(file, { root, slug, dirs = [] } = {}) {
  let f = String(file).split('?')[0];
  if (/^file:/.test(f)) f = decodeURIComponent(new URL(f).pathname);
  else if (/^https?:/.test(f)) f = decodeURIComponent(new URL(f).pathname);
  const game = root && slug ? path.join(root, 'games', slug) : null;
  const cands = [];
  if (path.isAbsolute(f)) { cands.push(f); if (root) cands.push(path.join(root, f)); if (game) cands.push(path.join(game, f)); }
  else for (const d of [...dirs, game, root, root && slug && path.join(root, 'tests', slug)]) if (d) cands.push(path.resolve(d, f));
  for (const c of cands) { try { if (fs.statSync(c).isFile()) return c; } catch {} }
  return fail(`audio file not found: ${file} (looked in ${[...new Set(cands.map(c => path.dirname(c)))].slice(0, 4).join(', ')})`);
}

const toF32 = b => { const a = new Float32Array(b.length >> 2); new Uint8Array(a.buffer).set(b.subarray(0, a.length * 4)); return a; };

// The bytes of a self-contained clip stored inside a pack, written out so ffmpeg can seek in it.
export function sliceBytes(file, byteOffset = 0, byteLength) {
  const st = fs.statSync(file);
  const len = byteLength ?? st.size - byteOffset;
  if (!Number.isInteger(byteOffset) || !Number.isInteger(len) || byteOffset < 0 || len <= 0 || byteOffset + len > st.size) fail(`byte range ${byteOffset}+${byteLength} is outside ${file} (${st.size} bytes)`);
  const out = path.join(mkdir(path.join(WORK, 'audio')), hash(file, st.size, st.mtimeMs, byteOffset, len) + '.clip');
  if (!exists(out)) {
    const fd = fs.openSync(file, 'r'), b = Buffer.alloc(len);
    try { fs.readSync(fd, b, 0, len, byteOffset); } finally { fs.closeSync(fd); }
    const tmp = `${out}.${process.pid}.${Math.random().toString(36).slice(2)}`; fs.writeFileSync(tmp, b); fs.renameSync(tmp, out);
  }
  return out;
}

// decodeAudio(ref, where) -> Float32Array stereo 48 kHz
export async function decodeAudio(ref, where = {}, { whole = false } = {}) {
  const r = audioRef(ref) || fail(`not an audio reference: ${JSON.stringify(ref)}`);
  let file = locate(r.file, where);
  const ranged = r.byteOffset !== undefined || r.byteLength !== undefined;
  if (ranged) file = sliceBytes(file, r.byteOffset || 0, r.byteLength);
  const off = +r.offset || 0, dur = whole ? 0 : +r.duration || 0;
  // For a whole clip inside a pack, `duration` is usually the nominal length; keep the tail unless asked.
  const trim = dur > 0 && (!ranged || off > 0 || r.trim);
  const pre = off > 0 ? ['-ss', String(off)] : [];
  let res;
  try { res = await ffmpeg([...pre, '-i', file, ...(trim ? ['-t', String(dur)] : []), '-vn', '-f', 'f32le', '-ac', '2', '-ar', String(SR), 'pipe:1']); }
  catch (e) { throw new Error(`cannot decode ${r.file}${ranged ? ` bytes ${r.byteOffset}+${r.byteLength}` : ''}: ${e.message.split('\n').slice(-3).join(' ')}`); }
  const x = toF32(res.stdout);
  if (!x.length) throw new Error(`${r.file}${off ? ` at ${off}s` : ''} decoded to nothing`);
  return x;
}

export async function decodeBytes(buf) {
  const f = path.join(mkdir(path.join(WORK, 'audio')), hash(buf) + '.clip');
  if (!exists(f)) fs.writeFileSync(f, buf);
  return decodeAudio({ file: f });
}

export async function decodePCM(buf, { format = 's16', channels = 1, rate = SR } = {}) {
  const fmt = { f32: 'f32le', s16: 's16le', s32: 's32le', u8: 'u8' }[format] || format;
  if (fmt === 'f32le' && channels === 2 && rate === SR) return toF32(buf);
  const r = await ffmpeg(['-f', fmt, '-ar', String(rate), '-ac', String(channels), '-i', 'pipe:0', '-f', 'f32le', '-ac', '2', '-ar', String(SR), 'pipe:1'], { input: buf });
  return toF32(r.stdout);
}

export const rawBuf = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
export const rawIn = ['-f', 'f32le', '-ar', String(SR), '-ac', '2'];
export async function writeWav(x, file, codec = 'pcm_s24le') {
  mkdir(path.dirname(path.resolve(file)));
  await ffmpeg([...rawIn, '-i', 'pipe:0', '-c:a', codec, file], { input: rawBuf(x) });
  return file;
}

// Loudness envelope 0..1, 50 values a second, for lip sync.
export function envelope(x, hz = 50) {
  const n = Math.floor(SR / hz), out = [];
  for (let i = 0; i + n * 2 <= x.length; i += n * 2) { let s = 0; for (let j = 0; j < n * 2; j += 2) s += x[i + j] * x[i + j]; out.push(Math.sqrt(s / n)); }
  const top = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.95)] || 1;
  return out.map(v => +Math.min(1, v / top).toFixed(2));
}

// Calls adapter.audio[kind] in the page and decodes the result.
// -> { pcm, meta } | { each: true } | null
export async function pageAudio(session, kind, args, where = {}) {
  let body = null;
  const sink = session.stage.server.sink(b => { body = b; });
  let r;
  try { r = await session.call('audio', kind, args, sink.url); } finally { sink.close(); }
  if (!r) return null;
  if (r.each) return r;
  const { kind: k, ...meta } = r;
  const pcm = k === 'pcm' ? await decodePCM(body, meta) : k === 'bytes' ? await decodeBytes(body) : await decodeAudio(meta, where);
  return { pcm, meta };
}

// ------------------------------------------------------------------ voice manifests
const MANIFESTS = ['voices.jsonl', 'voice.jsonl', 'voice.face.jsonl', 'lines.jsonl', 'voice-lines.jsonl', 'voice_lines.jsonl', 'dialogue.jsonl', 'voices.json', 'voice.json', 'lines.json'];
// Only files that look like the agreed manifest count; many games keep unrelated voices.json files.
const isManifest = f => { try { const L = parseManifest(fs.readFileSync(f, 'utf8')); const ok = L.filter(l => l.id !== undefined && l.file && (l.text !== undefined || l.duration !== undefined)); return ok.length > 0 && ok.length >= L.length / 2; } catch { return false; } };
export function findManifest(repo, slug) {
  if (!repo || !slug) return null;
  const base = path.join(repo, 'tests', slug);
  for (const d of ['v2/inventory', 'v2', 'v2/studio', 'inventory', 'studio', '']) for (const n of MANIFESTS) { const f = path.join(base, d, n); if (exists(f) && isManifest(f)) return f; }
  return null;
}
export function loadManifest(file) {
  const lines = parseManifest(fs.readFileSync(file, 'utf8'));
  return { file, dir: path.dirname(path.resolve(file)), lines };
}

// One place to get voice lines, music and effects, from files or from the game page.
export class AudioBank {
  constructor({ root, repo, slug, dirs = [], manifest, session } = {}) {
    Object.assign(this, { root, repo: repo || root, slug, dirs, getSession: session, cache: new Map() });
    const mf = manifest === false ? null : manifest ? locate(manifest, { root: this.repo, slug, dirs }) : findManifest(this.repo, slug);
    this.manifest = mf ? loadManifest(mf) : null;
    this.where = { root, slug, dirs: [...dirs, ...(this.manifest ? [this.manifest.dir] : [])] };
    this.gameWhere = { root, slug, dirs: [] };
  }
  async has() { if (!this.getSession) return { generic: [] }; return (this._has ||= await (await this.getSession()).call('hasAudio')); }
  memo(key, fn) { if (!this.cache.has(key)) { const p = fn(); p.catch(() => this.cache.delete(key)); this.cache.set(key, p); } return this.cache.get(key); }
  async fromPage(kind, ...args) { return this.getSession ? pageAudio(await this.getSession(), kind, args, this.gameWhere) : null; }

  async lines() {
    return this.memo('lines', async () => {
      const man = this.manifest?.lines || [];
      if (man.length) return man;
      const h = await this.has();
      return h.lines ? manifestLines(await (await this.getSession()).call('audio', 'lines', [], '')) : [];
    });
  }
  // q: id, text fragment, or { id | line | text | file, ... }
  voice(q) {
    const key = 'v' + hash(typeof q === 'object' ? { id: q.id, line: q.line, text: q.text, file: q.file, offset: q.offset, duration: q.duration, byteOffset: q.byteOffset, byteLength: q.byteLength, speaker: q.speaker } : q);
    return this.memo(key, async () => {
      const direct = typeof q === 'object' && audioRef(q);
      if (direct) { const known = direct.id !== undefined && this.manifest ? findLine(this.manifest.lines, String(direct.id)) : null; const meta = { ...(known || {}), ...direct }; return { pcm: await decodeAudio(meta, this.where), meta }; }
      const want = typeof q === 'object' ? { id: q.id, line: q.line, text: q.text, speaker: q.speaker } : q;
      const m = this.manifest && findLine(this.manifest.lines, want);
      if (m?.file) {
        try { return { pcm: await decodeAudio(m, this.where), meta: m }; } catch (e) { if (!(await this.has()).voice) throw e; }
      }
      const h = await this.has();
      if (h.voice || h.generic?.includes('voice')) {
        const arg = m ? (m.id ?? want) : typeof want === 'object' ? (want.id ?? want.line ?? (want.speaker ? want : want.text)) : want;
        const r = await this.fromPage('voice', arg);
        if (r?.pcm) return { pcm: r.pcm, meta: { ...(m || {}), ...r.meta } };
      }
      if (h.lines && !this.manifest) { const l = findLine(await this.lines(), want); if (l?.file) return { pcm: await decodeAudio(l, this.gameWhere), meta: l }; }
      if (typeof q === 'string' && /\.(mp3|wav|ogg|opus|m4a|flac)$/i.test(q)) return { pcm: await decodeAudio(q, this.where), meta: { file: q } };
      throw new Error(`no voice line "${typeof q === 'object' ? JSON.stringify(want) : q}"${this.manifest ? ` in ${this.manifest.file}` : ' (add audio.voice to the adapter or a voices.jsonl manifest)'}`);
    });
  }
  async tracks() {
    const h = await this.has();
    if (h.tracks) return (await (await this.getSession()).call('audio', 'tracks', [], '')) || [];
    return guessTracks(this.root, this.slug);
  }
  music(q, sec = 32) {
    return this.memo('m' + hash(q, sec), async () => {
      const ref = typeof q === 'object' ? audioRef(q) : null;
      if (ref) return { pcm: await decodeAudio(ref, this.where), meta: ref };
      const id = typeof q === 'object' ? q.track ?? q.id ?? q.name : q;
      const h = await this.has();
      if (h.music || h.generic?.includes('music')) { const r = await this.fromPage('music', id, sec); if (r?.pcm) return r; }
      const t = guessTracks(this.root, this.slug).find(t => t.id === id);
      if (t) return { pcm: await decodeAudio(t.file, this.where), meta: t };
      return { pcm: await decodeAudio(id, this.where), meta: { file: id } };
    });
  }
  // Mixes timed cues [{ t, name, gain }] into one stereo buffer of `sec` seconds.
  async sfx(cues, sec) {
    if (!cues.length) return null;
    const h = await this.has();
    if (!h.sfx && !h.generic?.some(g => ['mix', 'audio', 'sfx'].includes(g))) return null;
    const r = await this.fromPage('sfx', cues, sec);
    if (!r) return null;
    if (!r.each) return r.pcm;
    const out = new Float32Array(Math.ceil(sec * SR) * 2);
    for (const c of cues) {
      const one = await this.memo('s' + c.name, () => this.fromPage('one', c.name).catch(() => null));
      if (!one?.pcm) continue;
      const at = Math.round(c.t * SR) * 2, g = c.gain ?? 1;
      for (let i = 0; i < one.pcm.length && at + i < out.length; i++) out[at + i] += one.pcm[i] * g;
    }
    return out;
  }
}

export function guessTracks(root, slug) {
  if (!root || !slug) return [];
  const g = path.join(root, 'games', slug);
  return walk(g).filter(f => /\.(mp3|ogg|opus|m4a|wav|flac)$/i.test(f) && !/voice|vo\/|sfx|dialog/i.test(path.relative(g, f)) && fs.statSync(f).size > 150000)
    .map(f => ({ id: path.basename(f).replace(/\.\w+$/, ''), file: path.relative(g, f) }));
}
