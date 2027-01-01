// Pooled particles, ground decals and glows. Three draw calls in all.
import * as THREE from 'three';

const vert = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iDat;
varying vec2 vUv; varying vec4 vCol; varying float vShape;
uniform float uFlat;
void main() {
  vUv = position.xy * 2.0; vCol = iCol; vShape = iDat.z;
  float c = cos(iDat.y), s = sin(iDat.y);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iDat.x;
  if (uFlat > 0.5) {
    gl_Position = projectionMatrix * viewMatrix * vec4(iPos + vec3(q.x, 0.0, q.y), 1.0);
  } else {
    vec4 mv = viewMatrix * vec4(iPos, 1.0);
    mv.xy += q;
    gl_Position = projectionMatrix * mv;
  }
}`;
const frag = `
varying vec2 vUv; varying vec4 vCol; varying float vShape;
void main() {
  float r = length(vUv); float a;
  if (vShape < 0.5) a = smoothstep(1.0, 0.55, r);                       // puff
  else if (vShape < 1.5) { a = max(0.0, 1.0 - r); a *= a; }             // glow
  else if (vShape < 2.5) a = smoothstep(0.62, 0.8, r) * smoothstep(1.0, 0.86, r); // ring
  else if (vShape < 3.5) {                                              // star
    vec2 p = abs(vUv); a = smoothstep(1.0, 0.7, (sqrt(p.x) + sqrt(p.y)) * 0.95);
  } else if (vShape < 4.5) a = step(max(abs(vUv.x), abs(vUv.y) * 1.8), 0.9); // confetti
  else if (vShape < 5.5) a = smoothstep(1.0, 0.8, length(vUv * vec2(1.0, 2.2))); // leaf
  else a = smoothstep(1.0, 0.2, r) ;                                    // soft shadow
  a *= vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, a);
  #include <colorspace_fragment>
}`;

export const SHAPE = { puff: 0, glow: 1, ring: 2, star: 3, confetti: 4, leaf: 5, soft: 6 };

export class Sprites {
  constructor(scene, max, { flat = false, add = false, order = 5, depthTest = true } = {}) {
    this.max = max;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.dat = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.setAttribute('iDat', this.dat);
    g.instanceCount = 0;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: { uFlat: { value: flat ? 1 : 0 } },
      transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
    this.n = 0;
  }
  begin() { this.n = 0; }
  put(x, y, z, size, r, g, b, a, shape = 0, rot = 0) {
    const i = this.n;
    if (i >= this.max) return;
    this.pos.array[i * 3] = x; this.pos.array[i * 3 + 1] = y; this.pos.array[i * 3 + 2] = z;
    const c = this.col.array; c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = a;
    this.dat.array[i * 3] = size; this.dat.array[i * 3 + 1] = rot; this.dat.array[i * 3 + 2] = shape;
    this.n++;
  }
  end() {
    this.geo.instanceCount = this.n;
    for (const a of [this.pos, this.col, this.dat]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, Math.max(1, this.n) * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

const C = new THREE.Color();

export class Particles {
  constructor(scene, rand = Math.random) {
    this.rand = rand;
    this.alpha = new Sprites(scene, 700, { order: 6 });
    this.glow = new Sprites(scene, 500, { add: true, order: 7 });
    this.flat = new Sprites(scene, 400, { flat: true, order: 2 });
    this.flatGlow = new Sprites(scene, 200, { flat: true, add: true, order: 3 });
    this.list = [];
    this.density = 1;
    this.enabled = true;
  }
  clear() { this.list.length = 0; }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  emit(o) {
    if (!this.enabled || this.list.length > 900) return;
    C.set(o.color ?? 0xffffff);
    this.list.push({
      x: o.x, y: o.y ?? 0, z: o.z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
      life: 0, max: o.life ?? 0.5, s0: o.size ?? 0.3, s1: o.size1 ?? 0, r: C.r, g: C.g, b: C.b, a: o.a ?? 1,
      grav: o.grav ?? 0, drag: o.drag ?? 0, shape: o.shape ?? 0, layer: o.layer ?? 'alpha',
      rot: o.rot ?? this.r(0, 6.28), vr: o.vr ?? 0, floor: o.floor ?? false, hold: o.hold ?? 0,
    });
  }
  burst(n, x, y, z, o = {}) {
    n = Math.ceil(n * this.density);
    for (let i = 0; i < n; i++) {
      const a = o.dir !== undefined ? o.dir + this.r(-1, 1) * (o.spread ?? 0.8) : this.r(0, Math.PI * 2);
      const sp = this.r(0.4, 1) * (o.speed ?? 3);
      const col = Array.isArray(o.color) ? o.color[i % o.color.length] : o.color;
      this.emit({
        ...o, x: x + Math.cos(a) * (o.radius ?? 0.1), y, z: z + Math.sin(a) * (o.radius ?? 0.1), color: col,
        vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: (o.up ?? 2) * this.r(0.5, 1.2),
        size: (o.size ?? 0.25) * this.r(0.6, 1.3), life: (o.life ?? 0.5) * this.r(0.7, 1.25),
      });
    }
  }
  dust(x, z, color, n = 6, k = 1) {
    this.burst(n, x, 0.1, z, { color, speed: 1.8 * k, up: 0.7, drag: 5, size: 0.26 * k, size1: 0.05, life: 0.38, a: 0.75, radius: 0.2 });
  }
  splash(x, y, z, k = 1, color = 0xdff8ff) {
    this.burst(16 * k, x, y, z, { color: [color, 0xffffff, 0x9adcf8], speed: 2.6 * k, up: 5 * Math.min(1.3, k), grav: 16, size: 0.2, size1: 0.08, life: 0.7 });
    this.ring(x, y + 0.03, z, 0.4, 1.8 * k, 0xffffff, 0.6);
    this.ring(x, y + 0.03, z, 0.2, 1.2 * k, 0xffffff, 0.45);
  }
  ring(x, y, z, s0, s1, color = 0xffffff, life = 0.4, a = 0.8, glow = false) {
    this.emit({ x, y, z, size: s0, size1: s1, color, life, a, shape: SHAPE.ring, layer: glow ? 'flatGlow' : 'flat', hold: 0 });
  }
  sparkle(x, y, z, color = 0xffe066, n = 8, speed = 3) {
    this.burst(n, x, y, z, { color, speed, up: 2.5, drag: 4, grav: 2, size: 0.4, size1: 0, life: 0.55, shape: SHAPE.star, layer: 'glow', vr: 4 });
  }
  confetti(x, y, z, n = 40) {
    this.burst(n, x, y, z, { color: [0xff4b6a, 0xffd21f, 0x3ad0ff, 0x7ae04a, 0xc46bff], speed: 6, up: 8, grav: 11, drag: 1.6, size: 0.24, size1: 0.2, life: 1.6, shape: SHAPE.confetti, vr: 12, hold: 0.7 });
  }
  update(dt) {
    const L = this.list;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.vr * dt;
      if (p.floor && p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      L[j++] = p;
    }
    L.length = j;
  }
  draw() {
    for (const p of this.list) {
      const u = p.life / p.max;
      const e = p.shape === SHAPE.ring ? 1 - (1 - u) * (1 - u) : u;
      const fade = u < p.hold ? 1 : 1 - (u - p.hold) / (1 - p.hold);
      this[p.layer].put(p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * e, p.r, p.g, p.b, p.a * fade, p.shape, p.rot);
    }
  }
  begin() { this.alpha.begin(); this.glow.begin(); this.flat.begin(); this.flatGlow.begin(); }
  end() { this.draw(); this.alpha.end(); this.glow.end(); this.flat.end(); this.flatGlow.end(); }
}
