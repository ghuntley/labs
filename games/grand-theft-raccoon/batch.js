import * as THREE from 'three';
import { vertex, fragment, decalFragment } from './shaders.js';

function fillet() {
  const g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4),
    { position, normal } = g.attributes;
  const v = new THREE.Vector3(),
    n = new THREE.Vector3(),
    core = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    for (const k of ['x', 'y', 'z']) if (Math.abs(v[k]) === 0.25) v[k] *= 1.64;
    core.copy(v).clampScalar(-0.41, 0.41);
    n.subVectors(v, core).normalize();
    v.copy(core).addScaledVector(n, 0.09);
    position.setXYZ(i, v.x, v.y, v.z);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
// A curved palm frond with a split, serrated silhouette and raised midrib.
function frond() {
  const pos = [],
    uv = [],
    faces = [];
  for (let i = 0; i <= 22; i++) {
    const u = i / 22,
      width = Math.sin(Math.PI * u) ** 0.62 * (i % 2 ? 0.52 : 0.29);
    const y = Math.sin(Math.PI * u) * 0.42 - u * u * 0.36;
    for (let k = -1; k <= 1; k++) {
      pos.push(k * width, y - Math.abs(k) * width * 0.32, u - Math.abs(k) * 0.04);
      uv.push((k + 1) / 2, u);
    }
    if (i) for (let j = i * 3; j < i * 3 + 2; j++) faces.push(j - 3, j, j + 1, j - 3, j + 1, j - 2);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
const colours = new Map(),
  transform = new THREE.Matrix4(),
  euler = new THREE.Euler(),
  scale = new THREE.Vector3();
const localMatrix = (x, y, z, w, h, d, rx, ry, rz) =>
  transform
    .makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ'))
    .scale(scale.set(w, h, d))
    .setPosition(x, y, z);

// A Kit is a pen in a local coordinate system. Static neighbourhoods record
// packets once; moving limbs, wheels, loot and guards write directly to batches.
export class Kit {
  constructor(write, matrix = new THREE.Matrix4()) {
    this.write = write;
    this.matrix = matrix;
    this.tmp = new THREE.Matrix4();
  }
  child(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    return new Kit(this.write, new THREE.Matrix4().multiplyMatrices(this.matrix, localMatrix(x, y, z, s, s, s, rx, ry, rz)));
  }
  put(shape, x, y, z, w, h, d, col, kind = 0, light = 0, rx = 0, ry = 0, rz = 0, tile = 0) {
    let tint = colours.get(col);
    if (!tint) {
      tint = new THREE.Color(col);
      colours.set(col, tint);
    }
    this.tmp.multiplyMatrices(this.matrix, localMatrix(x, y, z, w, h, d, rx, ry, rz));
    this.write(shape, this.tmp, tint, kind, light, tile);
  }
  box(...args) {
    this.put('box', ...args);
  }
  round(...args) {
    this.put('round', ...args);
  }
  ball(...args) {
    this.put('ball', ...args);
  }
  tub(...args) {
    this.put('tube', ...args);
  }
  sign(x, y, z, w, h, id, ry = 0, power = 1.65) {
    this.put('face', x, y, z, w, h, 1, 0xffffff, 9, power, 0, ry, 0, id);
  }
  disc(x, y, z, w, d, colour = 0x100c25, opacity = 0.72, ry = 0) {
    this.put('decal', x, y, z, w, d, 1, colour, 10, opacity, -Math.PI / 2, ry);
  }
  halo(x, y, z, w, h, col, alpha = 0.28, ry = 0) {
    this.put('decal', x, y, z, w, h, 1, col, 11, alpha, 0, ry);
  }
}
export function record(draw) {
  const packets = [];
  draw(new Kit((shape, m, col, k, e, t) => packets.push({ shape, m: m.clone(), col, k, e, t })));
  return packets;
}
export class Batches {
  constructor(scene, uniforms) {
    this.table = {};
    const surface = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      side: THREE.DoubleSide,
    });
    const decal = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: decalFragment,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    });
    const add = (shape, geometry, capacity) => {
      for (const name of ['paint', 'info'])
        geometry.setAttribute(
          name,
          new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage)
        );
      const m = new THREE.InstancedMesh(geometry, shape === 'decal' ? decal : surface, capacity);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.table[shape] = m;
      scene.add(m);
    };
    add('box', new THREE.BoxGeometry(), 6500);
    add('round', fillet(), 700);
    add('ball', new THREE.SphereGeometry(0.5, 18, 12), 800);
    add('leaf', new THREE.IcosahedronGeometry(0.53, 0), 1650);
    add('tube', new THREE.CylinderGeometry(0.5, 0.5, 1, 10), 1700);
    add('peak', new THREE.ConeGeometry(0.55, 1, 8), 320);
    add('ring', new THREE.TorusGeometry(0.36, 0.14, 10, 32), 96);
    add('hoop', new THREE.TorusGeometry(0.5, 0.012, 4, 44), 48);
    add('face', new THREE.PlaneGeometry(), 550);
    add('decal', new THREE.PlaneGeometry(), 1200);
    add('frond', frond(), 850);
    this.pen = new Kit((...args) => this.emit(...args));
  }
  start(x, z) {
    this.x = x;
    this.z = z;
    for (const m of Object.values(this.table)) m.count = 0;
  }
  emit(shape, matrix, col, k, e, t) {
    const m = this.table[shape],
      i = m.count;
    if (i >= m.instanceMatrix.count) return;
    m.count++;
    m.setMatrixAt(i, matrix);
    const a = m.instanceMatrix.array;
    a[i * 16 + 12] -= this.x;
    a[i * 16 + 14] -= this.z;
    m.geometry.attributes.paint.setXYZ(i, col.r, col.g, col.b);
    m.geometry.attributes.info.setXYZ(i, k, e, t);
  }
  replay(packets) {
    for (const p of packets) this.emit(p.shape, p.m, p.col, p.k, p.e, p.t);
  }
  upload() {
    for (const m of Object.values(this.table)) {
      m.visible = !!m.count;
      if (!m.count) continue;
      for (const attr of [m.instanceMatrix, m.geometry.attributes.paint, m.geometry.attributes.info]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, m.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}
