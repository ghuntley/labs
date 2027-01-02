// What shows through a window: views rendered from the game's own outdoor sets
// (tests/cryptonomicon/art/vistas.mjs), projected so that they stay at a distance as the viewer moves.
import * as THREE from './three.js';
import { loadImage } from './assets.js';
import { imageTex, quality, track } from './materials.js';

export const NAMES = ['city', 'city90', 'trees', 'pine', 'garden', 'sea', 'tropic', 'suburb', 'night', 'night40', 'nighttrees', 'air', 'dusk', 'moor', 'jungle', 'fields'];
// by set, or set:kind
const BY_SET = { study: ['garden', 'city', 'fields'], 'study:lib': ['fields'], 'study:meet': ['city'], hut: ['garden', 'fields'], 'hut:bureau': ['jungle'], 'hut:pages': ['moor'],
  hotel: ['sea', 'tropic'], 'hotel:lobby': ['tropic'], house: ['fields'], 'house:rich': ['sea'], 'house:care': ['suburb'], cabinwood: ['pine'], office: ['city90', 'tropic'],
  hospital: ['sea'], 'hospital:clinic': ['pine'], hall: ['tropic'], 'hall:palace': ['sea'], church: ['fields'], 'church:grand': ['tropic'], castle: ['moor'], bar: ['garden'], jail: ['tropic'] };
const sheet = { value: new THREE.DataTexture(new Uint8Array([150, 170, 190, 255]), 1, 1) }; sheet.value.needsUpdate = true;
let job; const cache = new Map();
export function loadVistas() { return job ||= track(loadImage('vistas.webp', quality().lite ? 1024 : 0).then(img => { sheet.value = imageTex(img, { repeat: false }); }).catch(e => { job = null; throw e; })); }

export function vistaFor(S, kind, dark) {
  const k = S.v.kind, old = S.era === 40;
  if (dark) return kind === 'trees' ? 'nighttrees' : old ? 'night40' : 'night';
  if (kind === 'air') return S.v.dusk ? 'dusk' : 'air';
  if (S.v.castle) return 'moor';
  if (S.name === 'hospital' && !old) return 'suburb';
  if (S.name === 'hotel' && old) return 'city';
  const l = BY_SET[`${S.name}:${k}`] || BY_SET[S.name] || [old ? 'city' : 'city90'];
  return l[Math.abs(S.seed | 0) % l.length];
}

export function vista(S, color, glow, kind) {
  const col = new THREE.Color(color), dark = col.r + col.g + col.b < 0.4, name = vistaFor(S, kind, dark), i = NAMES.indexOf(name);
  const lite = !!quality().lite, key = [name, color, glow, lite].join();
  if (cache.has(key)) return cache.get(key);
  // keep a little of the tint each room asked for
  const m0 = Math.max(col.r, col.g, col.b, 1e-3), tint = new THREE.Color(col.r / m0, col.g / m0, col.b / m0).lerp(new THREE.Color(1, 1, 1), 0.6);
  const gain = lite ? (dark ? 1.4 : 1.15) : dark ? glow * 2.6 : Math.max(glow, 1.8) * 1.15;
  const m = new THREE.ShaderMaterial({
    uniforms: { tSheet: sheet, uCell: { value: new THREE.Vector2((i % 4) / 4, Math.floor(i / 4) / 4) }, uTint: { value: tint.multiplyScalar(gain) } },
    vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tSheet; uniform vec2 uCell; uniform vec3 uTint; varying vec3 vW; varying vec3 vN;
    void main(){
      vec3 d = normalize(vW - cameraPosition), n = -normalize(vN), t = vec3(-n.z, 0.0, n.x);
      float f = max(dot(d, n), 0.15), side = dot(d, t) / f + dot(vW, t) * 0.02;
      vec2 uv = vec2(0.5 + side * 0.5, 0.5 - d.y / f * 0.89);
      uv.x = 1.0 - abs(1.0 - mod(uv.x, 2.0)); uv = clamp(uv, 0.01, 0.99);
      gl_FragColor = vec4(texture2D(tSheet, uCell + uv * 0.25).rgb * uTint, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  cache.set(key, m); return m;
}
