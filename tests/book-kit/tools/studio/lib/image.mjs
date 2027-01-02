// Decoding and encoding through ffmpeg, so nothing beyond node and ffmpeg is needed.
import fs from 'node:fs';
import path from 'node:path';
import { ffmpeg, run } from './util.mjs';

export const IMAGE_RE = /\.(jpe?g|png|webp|avif|bmp)$/i;

// Dimensions straight from the header where possible.
export function headerSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const k = b.toString('ascii', 12, 16);
    if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (k === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  }
  return null;
}
export async function imageSize(src) {
  const b = Buffer.isBuffer(src) ? src : fs.readFileSync(src);
  const h = headerSize(b); if (h) return h;
  const r = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', Buffer.isBuffer(src) ? 'pipe:0' : src], { input: Buffer.isBuffer(src) ? src : undefined });
  return r.stdout.toString().trim().split(',').map(Number);
}

// decode(file|buffer, { width, height, max }) -> { width, height, data: Uint8Array rgb24 }
export async function decode(src, { width, height, max, flags = 'area' } = {}) {
  const [w0, h0] = await imageSize(src);
  let w = width || w0, h = height || h0;
  if (width && !height) h = Math.max(1, Math.round((h0 * width) / w0));
  if (height && !width) w = Math.max(1, Math.round((w0 * height) / h0));
  if (max && Math.max(w, h) > max) { const k = max / Math.max(w, h); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k)); }
  const buf = Buffer.isBuffer(src);
  const vf = w !== w0 || h !== h0 ? ['-vf', `scale=${w}:${h}:flags=${flags}`] : [];
  const r = await ffmpeg(['-i', buf ? 'pipe:0' : src, ...vf, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { input: buf ? src : undefined });
  if (r.stdout.length < w * h * 3) throw new Error(`could not decode ${buf ? 'image' : src}`);
  return { width: w, height: h, data: new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, w * h * 3), srcWidth: w0, srcHeight: h0 };
}

export async function encode(img, file, { q = 3 } = {}) {
  const args = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${img.width}x${img.height}`, '-i', 'pipe:0'];
  if (/\.jpe?g$/i.test(file)) args.push('-q:v', String(q), '-pix_fmt', 'yuvj444p');
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  await ffmpeg([...args, '-frames:v', '1', '-update', '1', file], { input: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength) });
  return file;
}

export function listImages(dir) {
  return fs.readdirSync(dir).filter(f => IMAGE_RE.test(f) && !/\.strip\./.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(f => path.join(dir, f));
}

// Runs fn over items with limited concurrency, keeping order.
export async function mapLimit(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

export function blank(width, height, [r, g, b] = [0, 0, 0]) {
  const data = new Uint8Array(width * height * 3);
  if (r || g || b) for (let i = 0; i < data.length; i += 3) { data[i] = r; data[i + 1] = g; data[i + 2] = b; }
  return { width, height, data };
}
export function blit(dst, src, x0, y0) {
  for (let y = 0; y < src.height; y++) {
    const Y = y0 + y; if (Y < 0 || Y >= dst.height) continue;
    const w = Math.min(src.width, dst.width - x0); if (w <= 0) return;
    dst.data.set(src.data.subarray(y * src.width * 3, (y * src.width + w) * 3), (Y * dst.width + x0) * 3);
  }
}
// Tiles images of equal aspect into a grid.
export async function tile(srcs, { cols = srcs.length, cell = 480, gap = 4, bg = [16, 16, 18] } = {}) {
  const [w0, h0] = await imageSize(srcs[0]);
  const cw = cell, ch = Math.round((cell * h0) / w0), rows = Math.ceil(srcs.length / cols);
  const out = blank(cols * cw + (cols - 1) * gap, rows * ch + (rows - 1) * gap, bg);
  const imgs = await mapLimit(srcs, 4, s => decode(s, { width: cw, height: ch }));
  imgs.forEach((im, i) => blit(out, im, (i % cols) * (cw + gap), Math.floor(i / cols) * (ch + gap)));
  return out;
}
