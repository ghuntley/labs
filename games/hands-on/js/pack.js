import * as THREE from '../../skyspine/vendor/three.module.min.js';

const TYPES = { '<u2': Uint16Array, '<u4': Uint32Array, '<f4': Float32Array, u1: Uint8Array, i1: Int8Array };

export function parsePack(buffer) {
  const len = new DataView(buffer).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, len)));
  const base = 4 + len;
  const get = name => {
    const b = meta.bufs[name];
    if (!b) return null;
    const [type, off, n] = b;
    return new TYPES[type](buffer, base + off, n);
  };
  return { meta, get, geometry: name => geometry(meta, get, name) };
}

function geometry(meta, get, name) {
  const { lo, hi, n } = meta.meshes[name];
  const p = get(name + '.p'), nr = get(name + '.n'), uv = get(name + '.uv');
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tex = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i++) {
    const k = i % 3;
    pos[i] = lo[k] + (p[i] / 65535) * (hi[k] - lo[k]);
    nor[i] = nr[i] / 127;
  }
  for (let i = 0; i < n * 2; i++) tex[i] = uv[i] / 65535;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  const si = get(name + '.si');
  if (si) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(get(name + '.sw'), 4, true));
  }
  const m = get(name + '.m');
  if (m) g.setAttribute('tint', new THREE.BufferAttribute(m, 1, true));
  g.setIndex(new THREE.BufferAttribute(get(name + '.i'), 1));
  g.computeBoundingSphere();
  return g;
}

export async function loadPack(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return parsePack(await r.arrayBuffer());
}
