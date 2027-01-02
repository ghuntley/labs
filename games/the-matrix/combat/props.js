// Cover blocks and volatile crates for the survival arena. Origin at base centre.
import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { easeOut } from '../core/util.js';

let shared = null;
function kit() {
  if (shared) return shared;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.fillStyle = '#1b2420'; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = 'rgba(93,255,160,.16)'; x.lineWidth = 1;
  for (let i = 0; i <= 128; i += 32) { x.beginPath(); x.moveTo(i + 0.5, 0); x.lineTo(i + 0.5, 128); x.moveTo(0, i + 0.5); x.lineTo(128, i + 0.5); x.stroke(); }
  x.fillStyle = 'rgba(93,255,160,.22)';
  for (let i = 0; i < 40; i++) { const a = (i * 7919) % 16, b = (i * 104729) % 32; x.fillRect(a * 8 + 2, b * 4, 3, 2 + (i % 3)); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const sh = document.createElement('canvas'); sh.width = sh.height = 64; const y = sh.getContext('2d');
  const gr = y.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = gr; y.fillRect(0, 0, 64, 64);
  shared = {
    body: new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.55, metalness: 0.2, emissive: 0x1fbf6a, emissiveMap: tex, emissiveIntensity: 0.6 }),
    edge: new THREE.MeshBasicMaterial({ color: 0x5dffa0, toneMapped: false }),
    crate: new THREE.MeshStandardMaterial({ color: 0x8a1c14, roughness: 0.5, metalness: 0.3 }),
    hot: new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false }),
    shadow: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }),
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), geos: new Map(),
  };
  return shared;
}

export function block(V, pr = {}) {
  const K = kit(), [sx, sy, sz] = pr.size || [1, 1, 1], crate = !!pr.data?.crate, low = (V.q?.detail ?? 2) < 1;
  const key = `${sx},${sy},${sz},${low},${crate}`;
  let geo = K.geos.get(key), edges = K.geos.get(key + 'e');
  if (!geo) {
    geo = low ? new THREE.BoxGeometry(sx, sy, sz) : new RoundedBoxGeometry(sx, sy, sz, 2, 0.05);
    // keep the grid square on every face
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); uv.setXY(i, (ax > az ? p.getZ(i) : p.getX(i)) * 0.5, (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) * 0.5); }
    K.geos.set(key, geo);
  }
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const body = new THREE.Mesh(geo, crate ? K.crate : K.body); body.position.y = sy / 2; body.castShadow = body.receiveShadow = true; inner.add(body);
  if (!edges) {
  const L = [], strip = (w, h, d, px, py, pz) => L.push(new THREE.BoxGeometry(w, h, d).translate(px, py, pz));
  const t = 0.035;
  if (crate) { strip(sx + 0.02, 0.12, sz + 0.02, 0, sy * 0.5, 0); strip(sx * 0.5, 0.03, sz * 0.5, 0, sy + 0.01, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) strip(0.06, sy, 0.06, a * sx / 2, sy / 2, b * sz / 2); }
  else {
    for (const yy of [sy, 0.02]) { for (const s of [-1, 1]) { strip(sx + t, t, t, 0, yy, s * sz / 2); strip(t, t, sz + t, s * sx / 2, yy, 0); } }
    for (const a of [-1, 1]) for (const b of [-1, 1]) strip(t, sy, t, a * sx / 2, sy / 2, b * sz / 2);
  }
  edges = mergeGeometries(L); K.geos.set(key + 'e', edges);
  }
  inner.add(new THREE.Mesh(edges, crate ? K.hot : K.edge));
  const sh = new THREE.Mesh(K.plane, K.shadow); sh.scale.set(sx + 1.6, 1, sz + 1.6); sh.position.y = 0.015; g.add(sh);
  let age = -(pr.data?.delay || 0);
  inner.scale.y = 0.01;
  g.userData.fx = { surface: 'metal' };
  g.userData.update = dt => { if (age > 0.6) return; age += dt; inner.scale.y = Math.max(0.01, easeOut(age / 0.6)); };
  return g;
}
