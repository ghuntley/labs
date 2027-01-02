// Loose props of act 2 (pot_<id>), built by tests/shrek-2/potion/art/props.py.
import * as THREE from '../../../vendor/three.module.min.js';
import { loadKit, model, swap, ownMat } from './kit.js';
import { G, potionMat, flowMat, glassMat, lit, material, initShade } from './mats.js';
import { halo, bubbleMat } from './fx.js';
import { label, reflection } from './paint.js';

const tints = new Map();
const tinted = (color, glow) => { const k = color + glow; if (!tints.has(k)) tints.set(k, potionMat({ vc: false, color, glow, glass: true })); return tints.get(k); };
let glass, floodMat, sphere;
const clamp = v => Math.min(1, Math.max(0, v));

// Distance travelled since the last frame.
function odometer(p) { let x = p.pos[0], z = p.pos[2]; return () => { const d = Math.hypot(p.pos[0] - x, p.pos[2] - z); x = p.pos[0]; z = p.pos[2]; return d < 5 ? d : 0; }; }

export async function make(id, V, p) {
  const R = V.R, d = p.data || {}, root = new THREE.Group(); root.name = 'pot_' + id;
  let t = Math.random() * 10, tick = null;
  root.userData.update = (dt, data, pr) => { t += dt; G.potT.value = (V.g?.time ?? t) % 3600; tick?.(dt, data || {}, pr); };

  if (id === 'bubble') {
    sphere ||= new THREE.SphereGeometry(1.3, 40, 28);
    const m = new THREE.Mesh(sphere, bubbleMat(R, '#d090ff')); m.position.y = 1.3; m.renderOrder = 10; root.add(m);
    const h = halo(R, '#c080ff', 2.2, 0.35); h.position.y = 1.3; root.add(h);
    tick = () => { m.scale.set(1 + 0.02 * Math.sin(t * 2.3), 1 + 0.02 * Math.sin(t * 2.9 + 1), 1 + 0.02 * Math.cos(t * 2.1)); m.position.y = 1.3 + 0.05 * Math.sin(t * 1.5); };
    return root;
  }
  if (id === 'flood') {
    floodMat ||= flowMat({ color: '#a040f0', speed: 0.6, scale: 0.2, glow: 0.95, color2: '#ffb0ff' });
    const g = new THREE.RingGeometry(0.001, 1, 64, 8), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), k = 1 + 0.12 * Math.sin(a * 5) + 0.07 * Math.sin(a * 11 + 1);
      P.setXYZ(i, x * k, r > 0.99 ? -0.01 : 0.012 + 0.02 * Math.max(0, (r - 0.7) / 0.25), -y * k); U.setXY(i, (a / 6.283) * 40, r * 12);
    }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, floodMat); root.add(m);
    return root;
  }

  if (id === 'quilt') {
    // A coverlet draped over someone lying on their back, feet toward +Z.
    initShade(R);
    const { w = 1.6, len = 1.75, h = 0.62, top = -0.5, color = '#8a3a5a', trim = '#e8dcc8' } = d, nx = 28, nz = 24;
    const g = new THREE.PlaneGeometry(1, 1, nx, nz), P = g.attributes.position, U = g.attributes.uv, C = new Float32Array(P.count * 3);
    const c0 = new THREE.Color(color), c1 = new THREE.Color(trim), c2 = c0.clone().lerp(c1, 0.25);
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) * 2, v = 0.5 - P.getY(i), z = top + v * len, x = u * w / 2;
      const body = Math.exp(-((Math.abs(x) / (0.52 + 0.06 * v)) ** 3)) * (1 - 0.3 * v) * Math.min(1, (1 - v) * 4 + 0.1);
      const legs = Math.exp(-(((Math.abs(x) - 0.16) / 0.14) ** 2)) * Math.max(0, v - 0.4) * 0.5 * Math.min(1, (1 - v) * 6);
      const fold = 0.018 * Math.sin(x * 11 + z * 4) * Math.sin(z * 7 + x * 3) + 0.012 * Math.sin(z * 17 + x * 9);
      const edge = Math.min(1, (1 - Math.abs(u)) * 6, (1 - v) * 8);
      const cuff = v < 0.12 ? 0.04 * Math.sin((v / 0.12) * Math.PI) : 0;
      P.setXYZ(i, x, 0.02 + (h * Math.min(1, body + legs) + fold + cuff) * Math.max(0, edge) + (v < 0.12 ? 0.02 : 0), z);
      U.setXY(i, x, z);
      const c = v < 0.12 ? c1 : (Math.floor((x + z) * 5) + Math.floor((x - z) * 5)) % 2 ? c2 : c0; C.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, await material('velvet')); m.castShadow = m.receiveShadow = true; root.add(m);
    tick = () => { m.scale.y = 1 + 0.025 * Math.sin(t * 1.4); };
    return root;
  }

  const K = await loadKit(R, 'props');
  let name = id;
  if (id === 'storybook') name += (d.hue || 0) % 4;
  if (id === 'hanging') name += (d.i || 0) % 3;
  if (id === 'potion' && d.wobble) name = 'jar';
  if (id === 'sidetable' && (p.size3?.[0] || 0) > 0.7) name = 'stand';
  const o = model(K, name), sub = o.userData.sub; root.add(o);
  if (!K.nodes[name] && !Object.keys(sub).length) console.warn('missing prop model', name);

  switch (id) {
    case 'clock':
      tick = (dt, d, p) => {
        sub.hand.rotation.z = -Math.min(1, p.state) * 1.2 + 1.2;
        const k = clamp(p.state - 1);
        for (const [s, dir] of [[sub.a, 1], [sub.b, -1]]) { s.visible = k > 0.02; s.position.x = s.userData.home.x + dir * 0.085 * k; s.position.z = 0.2 + 0.03 * k; s.rotation.y = dir * 1.3 * k; s.position.y = 0.06 + Math.abs(Math.sin(k * 12)) * 0.01; }
      };
      break;
    case 'doll': case 'squeaky':
      tick = (dt, d, p) => { const k = p.state; o.scale.set(1 + 0.25 * k, 1 - 0.25 * k, 1 + 0.25 * k); if (id === 'doll') { o.scale.set(1 - 0.2 * k, 1 + 0.1 * k, 1 - 0.2 * k); o.rotation.z = 0.15 * k; } };
      break;
    case 'creak': tick = (dt, d, p) => { o.scale.y = 1 - 0.6 * p.state; }; break;
    case 'musicbox':
      tick = (dt, d, p) => { const lift = d.lift || 0; sub.lid.rotation.x = -Math.max(p.state, lift > 0 ? 0.6 : 0) * 1.8; sub.book.position.set(0, 0.1 + lift * 0.3, lift * 0.25); sub.book.rotation.z = (d.tilt || 0) * 0.4; };
      break;
    case 'sidetable': o.scale.y = (d.h || (name === 'stand' ? 0.8 : 0.6)) / (name === 'stand' ? 0.8 : 0.6); break;
    case 'rugroll': if (d.color) ownMat(o, 'carpet')?.color.set(d.color); break;
    case 'coach': {
      const odo = odometer(p);
      tick = () => { const m = odo(); for (const [k, w] of Object.entries(sub)) w.rotation.x += m / (k < 'w2' ? 0.7 : 0.55); };
      break;
    }
    case 'pail': {
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.215, 32).rotateX(-Math.PI / 2), lit({ map: reflection(), emissive: 0xffffff, emissiveMap: reflection(), emissiveIntensity: 0.5, roughness: 0.1 }));
      face.position.y = 0.335; face.visible = false; o.add(face);
      tick = (dt, d, p) => { face.visible = p.state > 0.5; face.rotation.y = Math.sin(t * 1.3) * 0.05; };
      break;
    }
    case 'cart': {
      const odo = odometer(p); let roll = 0;
      tick = (dt, d, p) => { roll += odo(); o.position.y = Math.abs(Math.sin(roll * 9)) * 0.012; o.rotation.z = Math.sin(roll * 5) * 0.01; sub.flap.rotation.x = p.state * 1.7; sub.lid.visible = p.state < 0.5; };
      break;
    }
    case 'potion': {
      const col = d.color || '#40a0ff', glow = d.glow ?? 1;
      swap(o, 'potion', tinted(col, glow * 0.7));
      let wob = null; if (d.wobble) { o.scale.setScalar(1.05); tick = wob = () => { o.rotation.z = Math.sin(t * 14) * 0.08 * (0.5 + 0.5 * Math.sin(t * 2)); }; }
      else {
        const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.14, 20, 1, true, -1.05, 2.1), lit({ map: label(d.label || 1), roughness: 0.8 }));
        lb.position.y = 0.12; o.add(lb);
      }
      if (glow > 1) { const h = halo(R, col, 0.35, 0.15 * glow); h.position.y = 0.18; root.add(h); tick = () => { wob?.(); h.userData.k.value = 0.15 * glow * (0.85 + 0.15 * Math.sin(t * 3)); }; }
      break;
    }
    case 'gem': {
      const col = d.color || '#ffc840'; swap(o, 'potion', tinted(col, 1.5));
      const h = halo(R, col, 0.7, 0.6); h.position.y = 0.25; root.add(h);
      if (!d.color) tick = dt => { o.rotation.y += dt * 3; o.position.y = Math.sin(t * 3) * 0.1; };
      break;
    }
    case 'pane': {
      glass ||= glassMat({ vc: false, opacity: 0.12, color: '#c0e0ff' });
      const sh = new THREE.Shape([new THREE.Vector2(-0.55, 0), new THREE.Vector2(0.55, 0), new THREE.Vector2(0.55, 0.8), new THREE.Vector2(-0.55, 0.8)]);
      const hole = new THREE.Path(); hole.absarc(0, 0.4, 0.28, 0, Math.PI * 2, true); sh.holes.push(hole);
      const frame = new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), glass), disc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 32), glass);
      disc.position.y = 0.4; frame.renderOrder = disc.renderOrder = 3;
      const cutG = new THREE.RingGeometry(0.272, 0.29, 64, 1, Math.PI / 2, -Math.PI * 2);
      const cut = new THREE.Mesh(cutG, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })); cut.position.set(0, 0.4, 0.005); cut.material.userData.noshade = true;
      o.add(frame, disc, cut); let fall = 0;
      tick = (dt, d, p) => {
        const c = p.state > 0.5 ? 1 : clamp(d.cut || 0); cutG.setDrawRange(0, Math.floor(c * 64) * 6);
        if (p.state > 0.5) { fall = Math.min(1, fall + dt * 2.5); cut.visible = false; disc.visible = fall < 1; disc.position.set(0, 0.4 - fall * fall * 1.5, fall * 0.4); disc.rotation.x = fall * 2; }
      };
      break;
    }
    case 'trolley': {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5).translate(0, -0.5, 0), R.material('rope'));
      rope.position.y = -0.3; o.add(rope); const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6).rotateZ(Math.PI / 2), R.material('iron')); o.add(bar);
      tick = (dt, d) => { const l = d.lean || 0, x = -l * 1.6, y = -0.4 + Math.abs(l) * 0.4; rope.scale.y = Math.hypot(x, y); rope.rotation.z = Math.atan2(x, -y); bar.position.set(x, -0.3 + y, 0); };
      break;
    }
    case 'hanging': tick = () => { o.rotation.z = Math.sin(t * 1.2) * 0.03; }; break;
    case 'dresser': case 'armchair': case 'wardrobe': case 'lamp': {
      const odo = odometer(p); let hop = 0, hit = 0, seen = 0;
      const glow = halo(R, '#ff80e0', 1.3, 0); glow.position.y = 0.9; glow.visible = false; root.add(glow);
      tick = (dt, d, p) => {
        const k = p.state, m = odo(); hop += dt * (m > 0.001 ? 11 : 6);
        if (d.hit !== seen) { seen = d.hit; hit = 1; } hit = Math.max(0, hit - dt * 4);
        const b = Math.abs(Math.sin(hop)), amp = (m > 0.001 ? 0.22 : 0.06) * k;
        o.position.y = b * amp; o.rotation.z = Math.sin(hop) * 0.07 * k + Math.sin(t * 50) * 0.12 * hit; o.rotation.x = 0.08 * k - hit * 0.2;
        const sq = 1 + (1 - b) * 0.08 * k; o.scale.set(sq, 2 - sq, sq);
        if (id === 'dresser') sub.jaw.position.z = 0.28 + b * 0.25 * k;
        if (id === 'lamp') sub.jaw.rotation.x = 0.3 * k + Math.sin(hop * 2) * 0.15 * k;
        if (id === 'wardrobe') { sub.l.rotation.y = -(0.4 + b * 0.9) * k; sub.r.rotation.y = (0.4 + b * 0.9) * k; }
        glow.visible = k > 0.05; glow.userData.k.value = 0.3 * k + hit * 0.5;
      };
      break;
    }
  }
  tick?.(0, d, p);
  return root;
}
