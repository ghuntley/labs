// Loading of shipped assets. Paths are relative to games/gravitys-rainbow/assets/.
import * as THREE from './three.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';

const REV = '1b5609cd'; // set by tests/gravitys-rainbow/stamp.mjs
export const url = p => (/^(https?:|blob:|\/)/.test(p) ? p : new URL(`../../assets/${p}?v=${REV}`, import.meta.url).href);

export async function bytes(p) {
  const r = await fetch(url(p));
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  return r.arrayBuffer();
}

let loader;
export async function gltf(p) {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  return loader.parseAsync(await bytes(p), '');
}

const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const canvas2d = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

export async function bitmap(p, max = 0) {
  const r = await fetch(url(p));
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  const blob = await r.blob();
  let b;
  try { b = await createImageBitmap(blob, RAW); } catch { b = await createImageBitmap(blob); }
  if (max && Math.max(b.width, b.height) > max) {
    const k = max / Math.max(b.width, b.height), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k));
    let s;
    try { s = await createImageBitmap(b, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', ...RAW }); } catch { s = null; }
    if (!s || s.width !== w) { // older WebKit ignores or rejects resize options
      const c = canvas2d(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h);
      s?.close(); s = await createImageBitmap(c);
    }
    b.close(); b = s;
  }
  return b;
}

// Decoded RGBA bytes of an image: { data, w, h }.
export async function pixels(p, max = 0) {
  const b = await bitmap(p, max), w = b.width, h = b.height;
  const g = canvas2d(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); b.close();
  return { data: g.getImageData(0, 0, w, h).data, w, h };
}

export async function texture(p, { srgb = false, repeat = true, max = 0, aniso = 4, mips = true } = {}) {
  const t = new THREE.Texture(await bitmap(p, max));
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

const DEC = Float32Array.from({ length: 256 }, (_, i) => (2 ** (14 * i / 255) - 1) / 256);
export const decodeHdr = e => (2 ** (14 * e) - 1) / 256;

// An equirectangular image in the pipeline's log encoding -> linear floats, top row first: { data (rgb), w, h }.
export async function hdrData(p, max = 0) {
  const { data: src, w, h } = await pixels(p, max), out = new Float32Array(w * h * 3);
  for (let i = 0, n = w * h; i < n; i++) { out[i * 3] = DEC[src[i * 4]]; out[i * 3 + 1] = DEC[src[i * 4 + 1]]; out[i * 3 + 2] = DEC[src[i * 4 + 2]]; }
  return { data: out, w, h };
}

// Linear floats (top row first) -> half-float texture usable as environment or background.
export function hdrTexture({ data, w, h }) {
  const out = new Uint16Array(w * h * 4), H = THREE.DataUtils.toHalfFloat, one = H(1);
  let sum = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, o = ((h - 1 - y) * w + x) * 4;
    out[o] = H(data[i]); out[o + 1] = H(data[i + 1]); out[o + 2] = H(data[i + 2]); out[o + 3] = one;
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
  t.userData.mean = sum / (w * h);
  return t;
}

// An equirectangular image in the pipeline's log encoding -> half-float texture usable as environment or background.
export async function hdr(p, max = 0) {
  const { data: src, w, h } = await pixels(p, max), out = new Uint16Array(w * h * 4);
  const H = Uint16Array.from(DEC, v => THREE.DataUtils.toHalfFloat(v)), one = THREE.DataUtils.toHalfFloat(1);
  let sum = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4;
    out[o] = H[src[i]]; out[o + 1] = H[src[i + 1]]; out[o + 2] = H[src[i + 2]]; out[o + 3] = one;
    sum += 0.2126 * DEC[src[i]] + 0.7152 * DEC[src[i + 1]] + 0.0722 * DEC[src[i + 2]];
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
  t.userData.mean = sum / (w * h);
  return t;
}
