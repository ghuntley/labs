// Normalises the many shapes in which games and voice manifests describe audio.
// A file reference is { file, offset?, duration?, byteOffset?, byteLength?, ... }.
// offset and duration are seconds; byteOffset and byteLength select a self-contained
// encoded clip inside `file`, as in the face module's manifest.

const num = v => (v === undefined || v === null || v === '' || !Number.isFinite(+v) ? undefined : +v);

export function audioRef(a) {
  if (typeof a === 'string') return { file: a };
  if (!a || typeof a !== 'object') return null;
  const file = [a.file, a.url, a.audio, a.path, a.src, a.pack].find(v => typeof v === 'string' && v);
  if (!file) return null;
  const out = { ...a, file };
  let bo = num(a.byteOffset ?? a.byteStart ?? a.bytes_offset ?? a.byte_offset), bl = num(a.byteLength ?? a.byteLen ?? a.byte_length ?? a.byteSize);
  if (bl === undefined && bo !== undefined && num(a.byteEnd) !== undefined) bl = num(a.byteEnd) - bo;
  // Older spellings: { offset, bytes, unit: 'bytes' } or { offset, length, unit: 'bytes' }.
  const legacy = typeof a.bytes === 'number' || a.unit === 'bytes' || a.units === 'bytes';
  if (legacy) {
    if (bo === undefined) { bo = num(a.offset) ?? 0; delete out.offset; }
    bl ??= typeof a.bytes === 'number' ? a.bytes : num(a.length ?? a.size ?? a.len);
    for (const k of ['bytes', 'unit', 'units', 'length', 'size', 'len']) delete out[k];
  }
  for (const k of ['byteStart', 'byteEnd', 'bytes_offset', 'byte_offset', 'byteLen', 'byte_length', 'byteSize']) delete out[k];
  if (bo !== undefined || bl !== undefined) {
    if ((bo ?? 0) < 0 || (bl !== undefined && bl <= 0)) throw new Error(`bad byte range ${bo}+${bl} in ${file}`);
    out.byteOffset = bo ?? 0; if (bl !== undefined) out.byteLength = bl;
  }
  return out;
}

export const isAudioPath = s => typeof s === 'string' && s.length < 500 && /\.(mp3|ogg|oga|opus|wav|m4a|webm|weba|flac|bin|aac|pack)(\?|$)/i.test(s);

// Parses a voice manifest: JSON array, JSON Lines, { lines: [...] } or { id: {...} }.
export function parseManifest(text) {
  const t = text.trim(); if (!t) return [];
  let doc;
  try { doc = JSON.parse(t); } catch { doc = t.split(/\r?\n/).filter(l => l.trim()).map((l, i) => { try { return JSON.parse(l); } catch (e) { throw new Error(`line ${i + 1}: ${e.message}`); } }); }
  return manifestLines(doc);
}
export function manifestLines(doc) {
  if (!doc) return [];
  let L = Array.isArray(doc) ? doc : doc.lines || doc.voices || doc.voice || doc.clips || (doc.id !== undefined ? [doc] : doc);
  if (!Array.isArray(L)) L = Object.entries(L).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({ id, ...v }));
  return L.filter(l => l && typeof l === 'object').map(l => { const r = audioRef(l) || { ...l }; if (r.id !== undefined) r.id = String(r.id); return r; });
}

// Finds a line by id, then by a piece of its text.
export function findLine(lines, q) {
  if (q === undefined || q === null) return null;
  const k = String(typeof q === 'object' ? q.id ?? q.line ?? q.text ?? '' : q);
  if (!k) return null;
  const who = typeof q === 'object' ? q.speaker : undefined;
  const ok = l => !who || String(l.speaker).toLowerCase() === String(who).toLowerCase();
  const norm = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const n = norm(k);
  return lines.find(l => String(l.id) === k) || lines.find(l => ok(l) && norm(l.text) === n) || lines.find(l => ok(l) && norm(l.text).includes(n)) || null;
}

// The part of a line's text likely spoken between `from` and `to` seconds of a `len`-second clip.
export function spokenPart(text, from, to, len) {
  if (!text || (from <= 0.05 && to >= len - 0.05)) return text;
  const parts = String(text).match(/[^.!?;,…—]+(?:[.!?;,…—]+["'”’)]*\s*|$)/g) || [text];
  const weight = p => p.replace(/[^\p{L}\p{N}]/gu, '').length + (/[.!?…]/.test(p) ? 6 : 3);
  const total = parts.reduce((a, p) => a + weight(p), 0) || 1; let at = 0; const keep = [];
  for (const p of parts) { const a = (at / total) * len; at += weight(p); const b = (at / total) * len; if (Math.min(b, to) - Math.max(a, from) > (b - a) * 0.5) keep.push(p); }
  return keep.length ? keep.join('').trim() : text;
}
