// Resolves a catalogue entry and overrides into the flat parameter set both backends draw from.
import * as THREE from '../three.js';
import { kindOf } from './kinds.js';
import { TUNE } from './tuning.js';
import { hash, clamp } from '../core/util.js';

export function rgb(c, d = [1, 1, 1]) {
  if (c == null) return d;
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  if (c.isColor) return [c.r, c.g, c.b];
  if (typeof c === 'number' && c <= 1 && !Number.isInteger(c)) return [c, c, c];
  const k = new THREE.Color(c); return [k.r, k.g, k.b];
}
const num = (v, d) => (v == null ? d : v === true ? 1 : v === false ? 0 : +v);
export const MASKB = ['wet', 'moss', 'snow', 'layer', 'dust'];
export const LAYERBY = ['mask', 'up', 'cavity', 'noise', 'slope'];
// Changing these needs another program.
export const STRUCTURAL = new Set(['triplanar', 'tiling', 'layer', 'side', 'silhouette', 'depthOffset', 'bake', 'anchor', 'vertexColors', 'uv']);

export function resolveParams(info, o = {}) {
  const K = kindOf(info.kind);
  const age = o.age == null ? null : num(o.age, 0);
  const aged = (name, d, k = 1) => num(o[name], age == null ? d : clamp(age * k * (d > 0 ? 0.6 + d * 1.6 : 0.3), 0, 1.5));
  const sc = o.sizeM ? o.sizeM / info.sizeM : o.scale ?? 1;
  const [su, sv] = Array.isArray(sc) ? sc : [sc, sc];
  const tile = o.uv === 'tile' || o.uv === 'trim';
  let tint = rgb(o.tint);
  if (o.recolor != null) { const t = rgb(o.recolor); tint = tint.map((v, i) => v * t[i] / Math.max(info.avg[i], 0.01)); }
  const follow = clamp(Math.sqrt(su * sv), ...TUNE.scaleFollow);
  const nominal = Math.min(TUNE.maxDepthM, o.depth != null ? num(o.depth, 0) : info.depthM * follow), depth = nominal * num(o.relief, 1);
  let under = info.sub || K.under, style = K.style;
  if (info.sub) style = 0;
  if (o.under) { const u = Array.isArray(o.under) || typeof o.under !== 'object' ? { color: o.under } : o.under; under = [...rgb(u.color, [0.4, 0.4, 0.4]), u.rough ?? 0.5, u.metal ?? 0]; style = 0; }
  const layer = o.layer ? (typeof o.layer === 'string' ? { id: o.layer } : { ...o.layer }) : null;
  if (layer) { layer.amount = num(layer.amount, 0.5); layer.by = layer.by || 'noise'; layer.sharp = num(layer.sharp, 0.5); }
  const dirt = aged('dirt', K.dirt), moss = num(o.moss, 0);
  let emissive = [0, 0, 0];
  const ei = num(o.emissiveIntensity, 1);
  if (o.emissive != null) emissive = (typeof o.emissive === 'number' && o.emissive < 64 ? [1, 1, 1].map(v => v * o.emissive) : rgb(o.emissive)).map(v => v * ei);
  else if (info.emit) emissive = [3, 3, 3].map(v => v * ei);
  const maskB = MASKB.includes(o.maskB) ? o.maskB : layer && layer.by === 'mask' ? 'layer' : moss > 0 ? 'moss' : 'wet';
  const uvScale = tile ? [o.uv === 'trim' ? 1 / info.sizeM : 1 / su, o.uv === 'trim' ? 1 : 1 / sv] : [1 / (info.sizeM * su), 1 / (info.sizeM * sv)];
  if (o.flipV) uvScale[1] = -uvScale[1];   // the tangent frame follows the derivatives, so normals stay right
  return {
    id: info.id, kind: info.kind,
    tint, avg: info.avg.map((v, i) => Math.min(1, v * tint[i])),
    // uv units -> tiles
    uvScale,
    worldScale: 1 / (info.sizeM * su),
    rotate: num(o.rotate, 0), offset: o.offset || [0, 0],
    roughShift: o.rough != null ? o.rough - info.rough : 0, rough: o.rough ?? info.rough,
    metal: o.metal ?? -1, metalConst: info.metal, metalMap: info.aux === 'metal',
    normal: num(o.normal, 1), ao: num(o.ao, 1),
    depth, nominal, shadow: num(o.shadow, TUNE.shadow),
    silhouette: o.silhouette ?? null, depthOffset: o.depthOffset ?? null,
    wear: aged('wear', K.wear), dirt, streak: num(o.streak, dirt * (K.streak ?? 0.6)), dust: aged('dust', K.dust, 0.6), imperfect: aged('imperfect', K.imperfect, 1.2),
    style, under, chip: num(o.chip, K.chip), rust: num(o.rust, K.rust || 0), flank: num(o.flank, K.flank || 0),
    porous: num(o.porous, K.porous), mossy: K.mossy, sheen: num(o.sheen, K.sheen), scatter: num(o.scatter, K.scatter),
    wet: num(o.wet, 0), puddles: num(o.puddles, 1), rain: o.rain ?? -1, snow: num(o.snow, 0), moss, weather: o.weather ?? -1,
    maskB: MASKB.indexOf(maskB),
    dirtColor: rgb(o.dirtColor, null), dustColor: rgb(o.dustColor, null),
    emissive, macro: num(o.macro, K.macro),
    tiling: o.tiling === false ? 'none' : o.tiling === true ? (info.tile === 'courses' || info.tile === 'bays' ? info.tile : 'hex') : o.tiling || info.tile || 'none',
    bays: info.bays || null,
    courses: info.courses || null,
    triplanar: o.triplanar ? (o.triplanar === 'object' ? 'object' : 'world') : null,
    anchor: o.anchor || 'world',
    layer, groundY: o.groundY ?? null,
    side: o.side || (info.cut ? 'double' : 'front'),
    hq: info.hq || [0.2, 0.4, 0.6, 0.85], hMean: info.hMean ?? 0.5,
    seed: (hash(info.id) % 997) / 997 + num(o.seed, 0) * 0.137,
    cut: !!info.cut,
  };
}

// Distance at which relief of this depth has faded out.
export function reachOf(depth, T) {
  if (!T.steps || depth < T.minDepthM) return 0;
  const cap = T.reachM * (depth > TUNE.deepM ? Math.min(TUNE.deepReach, depth / TUNE.deepM) : 1);
  return clamp(depth * TUNE.reachPerDepth, Math.min(TUNE.minReachM, cap), cap);
}
