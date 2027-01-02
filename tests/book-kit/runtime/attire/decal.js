// Decals on garments: images, lettering and simple emblems, projected in bind space.
import * as THREE from '../three.js';
import { BONE } from '../core/rig.js';
import { colorOf } from './recipe.js';

export const EMBLEMS = ['circle', 'ring', 'star', 'shield', 'chevron', 'diamond', 'cross', 'triangle', 'barcode', 'stripes'];
// Named places: [bone, x offset, y offset from the bone, facing, default width] in metres on a 1.8 m body.
// 'mid' is the centre line at the height of the shoulders.
const PLACES = {
  chest: ['mid', 0, -0.14, 'front', 0.2], chestL: ['mid', 0.1, -0.11, 'front', 0.08], chestR: ['mid', -0.1, -0.11, 'front', 0.08],
  back: ['mid', 0, -0.2, 'back', 0.26], belly: ['mid', 0, -0.33, 'front', 0.18],
  armL: ['uaL', 0.13, 0, 'top', 0.07], armR: ['uaR', -0.13, 0, 'top', 0.07],
  thighL: ['thL', 0.01, -0.2, 'front', 0.1], thighR: ['thR', -0.01, -0.2, 'front', 0.1],
  hipL: ['thL', 0.08, -0.15, 'left', 0.09], hipR: ['thR', -0.08, -0.15, 'right', 0.09],
};
const ALIAS = { shoulderL: 'armL', shoulderR: 'armR', sleeveL: 'armL', sleeveR: 'armR', front: 'chest', breast: 'chestL', left: 'chestL', right: 'chestR' };

const css = c => { const k = new THREE.Color(...colorOf(c)); return '#' + k.getHexString(); };
const canvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

export function normDecal(d) {
  if (!d) return null;
  if (typeof d === 'string') d = EMBLEMS.includes(d) ? { shape: d } : /[./:]/.test(d) && !/\s/.test(d) ? { image: d } : { text: d };
  if (d.isTexture || d.getContext || d.width) d = { image: d };
  return d;
}

function draw(d) {
  const col = css(d.color ?? d.hex ?? '#d8d4c8'), bg = d.bg ? css(d.bg) : null;
  if (d.text != null) {
    const lines = String(d.text).split('\n'), px = 96, font = `${d.weight || 700} ${px}px ${d.font || 'Arial, Helvetica, sans-serif'}`;
    const m = canvas(8, 8).getContext('2d'); m.font = font;
    const w = Math.min(2048, Math.ceil(Math.max(...lines.map(l => m.measureText(l).width)) + px * 0.5)), h = Math.ceil(lines.length * px * 1.15 + px * 0.4);
    const c = canvas(w, h), x = c.getContext('2d');
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
    x.font = font; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
    lines.forEach((l, i) => x.fillText(l, w / 2, px * 0.2 + (i + 0.5) * px * 1.15, w - px * 0.3));
    return c;
  }
  const S = 256, shape = d.shape || 'circle', wide = shape === 'barcode' || shape === 'stripes';
  const c = canvas(S, wide ? S / 2 : S), x = c.getContext('2d'), W = c.width, H = c.height;
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
  x.fillStyle = x.strokeStyle = col; x.lineWidth = S * 0.08; x.lineJoin = 'miter';
  const poly = pts => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a * W, b * H) : x.moveTo(a * W, b * H))); x.closePath(); x.fill(); };
  const star = (n, r0, r1) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * Math.PI - Math.PI / 2, r = i % 2 ? r1 : r0; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]; });
  switch (shape) {
    case 'ring': x.beginPath(); x.arc(S / 2, S / 2, S * 0.4, 0, 7); x.stroke(); break;
    case 'star': poly(star(5, 0.47, 0.19)); break;
    case 'shield': poly([[0.12, 0.08], [0.88, 0.08], [0.88, 0.5], [0.5, 0.95], [0.12, 0.5]]); break;
    case 'chevron': for (const o of [0, 0.3]) poly([[0.1, 0.4 + o], [0.5, 0.12 + o], [0.9, 0.4 + o], [0.9, 0.58 + o], [0.5, 0.3 + o], [0.1, 0.58 + o]]); break;
    case 'diamond': poly([[0.5, 0.05], [0.95, 0.5], [0.5, 0.95], [0.05, 0.5]]); break;
    case 'cross': x.fillRect(S * 0.38, S * 0.08, S * 0.24, S * 0.84); x.fillRect(S * 0.08, S * 0.38, S * 0.84, S * 0.24); break;
    case 'triangle': poly([[0.5, 0.08], [0.95, 0.88], [0.05, 0.88]]); break;
    case 'barcode': { let s = (+d.seed || 7) * 9301, p = 12; while (p < W - 16) { s = (s * 9301 + 49297) % 233280; const b = 2 + (s % 7); x.fillRect(p, 10, b, H - 20); p += b + 2 + ((s >> 4) % 6); } break; }
    case 'stripes': for (let i = 0; i < 3; i++) x.fillRect(0, (i * 0.36) * H, W, H * 0.26); break;
    default: x.beginPath(); x.arc(S / 2, S / 2, S * 0.46, 0, 7); x.fill();
  }
  return c;
}

async function imageOf(engine, d, path) {
  const im = d.image || d.src || d.url;
  if (!im) return draw(d);
  if (typeof im === 'string') return engine.assets.image(path(im), 1024);
  if (im.isTexture) return im.image;
  return im;
}

/** Finds where a decal lands on the vertices of one item. */
function place(d, fig, pos, nrm, verts) {
  const k = (fig.height || 1.8) / 1.8, P = PLACES[ALIAS[d.at] || d.at] || PLACES.chestL;
  const mid = P[0] === 'mid', b = BONE[mid ? 'uaL' : P[0]] * 3, J = fig.joints;
  let c = d.pos ? [...d.pos] : [(mid ? 0 : J[b]) + P[1] * k, J[b + 1] + P[2] * k, J[b + 2]];
  if (d.offset) { c[0] += (d.offset[0] || 0) * k; c[1] += (d.offset[1] || 0) * k; }
  const face = d.face || P[3];
  const n = new THREE.Vector3(...({ front: [0, 0, 1], back: [0, 0, -1], top: [0, 1, 0], left: [1, 0, 0], right: [-1, 0, 0] }[face] || [0, 0, 1]));
  if (d.normal) n.set(...d.normal).normalize();
  // on a sleeve in the T-pose, "up" of the picture points to the shoulder
  const up = new THREE.Vector3(...(face === 'top' ? [-Math.sign(c[0]) || -1, 0, 0] : [0, 1, 0]));
  const right = new THREE.Vector3().crossVectors(up, n).normalize(); up.crossVectors(n, right);
  const C = new THREE.Vector3(...c), v = new THREE.Vector3();
  if (!d.pos) {
    // move onto the outermost surface there
    let best = -Infinity; const r = 0.04 * k;
    for (const i of verts) {
      v.fromArray(pos, i * 3).sub(C); const t = v.dot(n);
      if (v.addScaledVector(n, -t).lengthSq() < r * r && nrm[i * 3] * n.x + nrm[i * 3 + 1] * n.y + nrm[i * 3 + 2] * n.z > 0.2 && t > best) best = t;
    }
    if (best === -Infinity) return null;
    C.addScaledVector(n, best);
  }
  if (d.angle) { const a = d.angle * Math.PI / 180; right.applyAxisAngle(n, a); up.applyAxisAngle(n, a); }
  return { C, right, up, w: (d.size || P[4]) * k };
}

/** list: [{ d, item (index or -1), verts }]. Returns { texture, u } for the shader, or null. */
export async function makeDecals(engine, fig, pos, nrm, list, path) {
  list = list.slice(0, 4);
  const imgs = await Promise.all(list.map(e => imageOf(engine, e.d, path).catch(err => { console.warn('attire: decal', err.message); return null; })));
  const cell = 512, cols = list.length > 1 ? 2 : 1, rows = list.length > 2 ? 2 : 1;
  const cv = canvas(cell * cols, cell * rows), x = cv.getContext('2d');
  const u = Array.from({ length: 16 }, (_, i) => new THREE.Vector4(0, 0, 0, i % 4 ? 0 : -2));
  let n = 0;
  list.forEach((e, i) => {
    const im = imgs[i]; if (!im) return;
    const p = place(e.d, fig, pos, nrm, e.verts); if (!p) return;
    const iw = im.width || im.videoWidth, ih = im.height || im.videoHeight; if (!iw || !ih) return;
    const s = (cell - 4) / Math.max(iw, ih), w = Math.floor(iw * s), h = Math.floor(ih * s), ox = (n % cols) * cell + 2, oy = Math.floor(n / cols) * cell + 2;
    x.drawImage(im, ox, oy, w, h);
    const hw = p.w / 2, hh = e.d.height ? e.d.height / 2 : hw * ih / iw;
    const glow = e.d.glow === true ? 1.5 : +e.d.glow || +e.d.emissive || 0;
    u[n * 4].set(p.C.x, p.C.y, p.C.z, e.item);
    u[n * 4 + 1].set(p.right.x * hw, p.right.y * hw, p.right.z * hw, glow);
    u[n * 4 + 2].set(p.up.x * hh, p.up.y * hh, p.up.z * hh, e.d.depth || 0.08);
    u[n * 4 + 3].set(ox / cv.width, oy / cv.height, w / cv.width, h / cv.height);
    n++;
  });
  if (!n) return null;
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return { texture: t, u };
}
