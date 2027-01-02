// Small things characters hold while a clip plays: a newspaper, a cigarette.
import * as THREE from '../gfx/three.js';

function build(parts) {
  const P = [], N = [], C = [], UV = [], I = []; let o = 0;
  for (const [g, col, a] of parts) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, c = new THREE.Color(col);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b, a); UV.push(t.getX(i), 1 - t.getY(i)); }
    for (const i of g.index.array) I.push(i + o);
    o += p.count; g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I); g.computeBoundingSphere();
  return g;
}

const MAKE = {
  // an open newspaper, folded down the middle; +y up the page, +z toward the reader
  paper() {
    const g = new THREE.PlaneGeometry(0.30, 0.24, 12, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.abs(x) * 0.28 - 0.02 + 0.006 * Math.sin(y * 20 + x * 9) - Math.max(0, y - 0.08) * 0.2); }
    g.computeVertexNormals();
    return build([[g, '#cfc8b4', 0]]);
  },
  // held between the fingers of the right hand, in hand space (fingers -x, palm -y, thumb +z)
  cigarette() {
    const body = new THREE.CylinderGeometry(0.004, 0.004, 0.06, 8), tip = new THREE.CylinderGeometry(0.0041, 0.0035, 0.006, 8);
    body.translate(0, 0, 0); tip.translate(0, 0.033, 0);
    for (const g of [body, tip]) { g.rotateZ(-0.2); g.translate(-0.135, 0.015, 0.02); }
    return build([[body, '#d8d4cc', 0.5], [tip, '#ff5a20', 1]]);
  },
};

export function propGeometry(C, kind) { C.props ||= {}; return (C.props[kind] ||= MAKE[kind]()); }
