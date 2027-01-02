// The open paperback Davy is reading when the story begins. Pages face +z, the spine runs along y.
import * as THREE from './three.js';
import { patch } from './materials.js';
import { look } from './actors.js';

export const BOOK = { w: 0.13, h: 0.2, open: 0.42 };

function pageTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, '#b8ac94'); g.addColorStop(0.2, '#efe6d0'); g.addColorStop(1, '#f2ead6');
  x.fillStyle = g; x.fillRect(0, 0, 128, 192);
  x.fillStyle = 'rgba(60,52,44,.55)';
  for (let i = 0; i < 22; i++) { const end = (i * 7) % 11 === 3 ? 50 : 96; x.fillRect(18, 20 + i * 7, end, 2.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function openBook() {
  // lit like the hands that hold it
  const lit = (m, key) => patch(m, key, { uniforms: { uKey: look.key }, fhead: 'uniform vec3 uKey;', out: 'outgoingLight += diffuseColor.rgb * uKey * .7;' });
  const cover = lit(new THREE.MeshStandardMaterial({ color: 0x8a2a22, roughness: 0.6 }), 'book');
  const paper = lit(new THREE.MeshStandardMaterial({ map: pageTexture(), roughness: 0.85 }), 'bookpage');
  const edge = lit(new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 }), 'book');
  const root = new THREE.Group(), { w, h, open } = BOOK;
  const board = new THREE.BoxGeometry(w + 0.006, h + 0.008, 0.005), block = new THREE.BoxGeometry(w, h, 0.016), face = new THREE.PlaneGeometry(w, h);
  for (const s of [-1, 1]) {
    const half = new THREE.Group(); half.rotation.y = -s * open; root.add(half);
    const add = (geo, m, z) => { const o = new THREE.Mesh(geo, m); o.position.set(s * w / 2, 0, z); o.castShadow = true; half.add(o); return o; };
    add(board, cover, -0.01); add(block, edge, 0);
    add(face, paper, 0.0085).scale.x = s;
  }
  // a second pillow propped against the headboard
  const puff = new THREE.SphereGeometry(1, 20, 12), q = puff.attributes.position, sq = v => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i < q.count; i++) { const x = sq(q.getX(i)), y = sq(q.getY(i)); q.setXYZ(i, x * 0.32, y * 0.22, q.getZ(i) * 0.11 * (1 - 0.35 * x * x * y * y)); }
  puff.computeVertexNormals();
  const linen = lit(new THREE.MeshStandardMaterial({ color: 0xc8c2b8, roughness: 0.95 }), 'book');
  const pillow = root.userData.pillow = new THREE.Mesh(puff, linen); pillow.castShadow = pillow.receiveShadow = true;
  root.userData.dispose = () => { for (const o of [board, block, face, puff, paper.map, cover, paper, edge, linen]) o.dispose(); root.removeFromParent(); pillow.removeFromParent(); };
  return root;
}
