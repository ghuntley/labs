import { inflate, decodeHeights } from './field.js';

const base = new URL('../data/', import.meta.url);
async function bin(name) {
  const r = await fetch(new URL(name, base));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.arrayBuffer();
}
async function image(name) {
  const blob = new Blob([await bin(name)], { type: 'image/webp' });
  try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch {
    const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); return img;
  }
}
function pixels(img, w = img.width, h = img.height) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}

export function redChannel(img, max = 4096) {
  const width = Math.min(img.width, max), height = Math.round((img.height * width) / img.width);
  const px = pixels(img, width, height), out = new Uint8Array(px.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4];
  return { width, height, data: out };
}

export async function loadAssets(onProgress = () => {}, lite = false, maxTex = 4096) {
  const names = ['color', 'mask', 'night', 'clouds', 'sky', 'moon'];
  let done = 0;
  const tick = (v) => { onProgress(++done / (names.length + 1)); return v; };
  const [hb, ...imgs] = await Promise.all([bin('height.bin').then(tick), ...names.map((n) => image(n + '.webp').then(tick))]);
  const img = Object.fromEntries(names.map((n, i) => [n, imgs[i]]));
  const height = decodeHeights(await inflate(hb), 2048, 1024);
  const cw = lite ? 2048 : 4096, ch = cw / 2;
  const world = { hw: 2048, hh: 1024, height, cw, ch, color: pixels(img.color, cw, ch), mw: 2048, mh: 1024, mask: pixels(img.mask) };
  img.night = redChannel(img.night, maxTex); img.clouds = redChannel(img.clouds, maxTex);
  return { img, world };
}
