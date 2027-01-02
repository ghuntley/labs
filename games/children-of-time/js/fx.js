// Pooled particles, rings, beams and decals.
import * as THREE from '../../skyspine/vendor/three.module.min.js';

const V = `attribute vec4 aCol; attribute vec3 aSR; varying vec4 vC; varying float vR, vT; uniform float scale;
void main(){ vC = aCol; vR = aSR.y; vT = aSR.z; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(aSR.x * scale / max(-mv.z, 0.1), 600.); gl_Position = projectionMatrix * mv; }`;
const F = `uniform sampler2D map; uniform float soft; varying vec4 vC; varying float vR, vT;
void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = mat2(c, -s, s, c) * p;
  float a = soft > 0.5 ? texture2D(map, p + 0.5).a : smoothstep(0.5, 0., length(p)); vec3 col = vC.rgb;
  if (soft > 1.5) { // flame: tongues burn away from the edge inward, and the core runs hottest
    float n = texture2D(map, p * 1.7 + vec2(0.5, 0.5 + vT * 0.12)).a, m = a * (0.55 + 0.9 * n);
    float cut = 0.12 + vT * 0.6; a = smoothstep(cut, cut + 0.4, m);
    col *= mix(vec3(0.8, 0.45, 0.35), vec3(1.1, 1.3, 1.6), smoothstep(0.35, 1.1, m) * (1. - vT));
  } else a *= a;
  if (a * vC.a < 0.004) discard; gl_FragColor = vec4(col, vC.a * a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Pool {
  constructor(n, map, add, burn = false) {
    this.n = n; this.i = 0; this.P = Array.from({ length: n }, () => ({ life: 0 }));
    const g = this.g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.sr = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSR', new THREE.BufferAttribute(this.sr, 3).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: { map: { value: map }, soft: { value: burn ? 2 : map ? 1 : 0 }, scale: { value: 500 } }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.pts = new THREE.Points(g, this.m); this.pts.frustumCulled = false; this.pts.renderOrder = add ? 6 : 5;
  }
  emit(o) {
    const p = this.P[this.i = (this.i + 1) % this.n];
    Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, s0: 0.3, s1: 0, r: 1, g: 1, b: 1, a: 1, drag: 0, grav: 0, rot: Math.random() * 6, vr: 0, fin: 0, cool: 0 }, o); p.max = p.life; return p;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const p = this.P[i];
      if (p.life <= 0) { this.sr[i * 3] = 0; this.col[i * 4 + 3] = 0; continue; }
      p.life -= dt; const t = 1 - Math.max(0, p.life) / p.max, k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      const hot = 1 - t * p.cool;
      this.col[i * 4] = p.r * (0.4 + 0.6 * hot); this.col[i * 4 + 1] = p.g * hot; this.col[i * 4 + 2] = p.b * hot * hot;
      this.col[i * 4 + 3] = p.a * (p.cool ? 1 - t * t : 1 - t) * (p.fin ? Math.min(1, t / p.fin) : 1);
      this.sr[i * 3] = p.s0 + (p.s1 - p.s0) * t; this.sr[i * 3 + 1] = p.rot; this.sr[i * 3 + 2] = t;
    }
    for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true;
  }
  clear() { for (const p of this.P) p.life = 0; }
}

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

export function ringTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.03)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.06)'); gr.addColorStop(0.86, 'rgba(255,255,255,0.14)'); gr.addColorStop(0.93, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
export function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

// A continuous jet of engine light, streaming along +z from its origin.
export function plume(r, len, c = [0.5, 1.1, 2.6]) {
  const pts = [[0.75, 0], [1, 0.08], [0.95, 0.25], [0.7, 0.5], [0.35, 0.78], [0.02, 1]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(pts, 20).rotateX(Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(...c) }, time: { value: 0 }, k: { value: 1 } },
    vertexShader: `varying vec3 vN, vV; varying float vH; void main(){ vH = position.z; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float time, k; varying vec3 vN, vV; varying float vH;
      void main(){ float h = clamp(vH, 0., 1.), f = abs(dot(normalize(vN), normalize(vV))); f *= f;
        float wave = 0.85 + 0.15 * sin(h * 26. - time * 60.) * sin(h * 11. - time * 37.);
        float fall = (1. - h) * (1. - h) * smoothstep(0., 0.06, h);
        gl_FragColor = vec4((col * f + vec3(1.2) * f * f * f * (1. - h)) * fall * wave * k, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Mesh(g, m); o.scale.set(r, r, len); o.renderOrder = 6; o.userData = { r, len };
  return o;
}

export class Fx {
  constructor(scene, puff, k = 1) {
    this.k = k; this.root = new THREE.Group(); scene.add(this.root);
    this.add = new Pool(Math.round(1500 * k), null, true); this.smoke = new Pool(Math.round(500 * k), puff, false); this.fire = new Pool(Math.round(700 * k), puff, true, true);
    this.pools = [this.add, this.smoke, this.fire]; for (const p of this.pools) this.root.add(p.pts);
    this.ring = ringTex(); this.blob = blobTex();
    this.flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    this.items = [];
    this.light = new THREE.PointLight(0xffaa66, 0, 20, 1.5); this.root.add(this.light); this.lightT = 0;
  }
  n(c) { return Math.max(1, Math.round(c * this.k)); }
  setScale(h, fov) { const s = h / (2 * Math.tan(fov * Math.PI / 360)); for (const p of this.pools) p.m.uniforms.scale.value = s; }
  burst(x, y, z, { n = 12, c = [3, 2, 1], sp = 5, life = 0.4, size = 0.15, grav = 9, dir = null, drag = 2, up = 0.5 } = {}) {
    for (let i = this.n(n); i--;) {
      let vx = rnd(sp), vy = Math.random() * sp * up + rnd(sp * 0.3), vz = rnd(sp);
      if (dir) { vx = vx * 0.5 + Math.sin(dir) * sp; vz = vz * 0.5 + Math.cos(dir) * sp; }
      this.add.emit({ x, y, z, vx, vy, vz, life: life * (0.5 + Math.random()), s0: size * (0.5 + Math.random() * 0.6), s1: 0, r: c[0] * 0.7, g: c[1] * 0.7, b: c[2] * 0.7, grav, drag });
    }
  }
  puff(x, y, z, { n = 5, c = [0.5, 0.45, 0.4], sp = 1.5, life = 1, size = 1, a = 0.5, rise = 0.5, grow = 2.5 } = {}) {
    for (let i = this.n(n); i--;) this.smoke.emit({ x: x + rnd(size * 0.3), y: y + rnd(size * 0.2), z: z + rnd(size * 0.3), vx: rnd(sp), vy: rise + Math.random() * sp * 0.5, vz: rnd(sp), life: life * (0.6 + Math.random() * 0.6), s0: size, s1: size * grow, r: c[0], g: c[1], b: c[2], a, drag: 2, vr: rnd(1), fin: 0.1 });
  }
  flame(x, y, z, { n = 6, sp = 2, life = 0.6, size = 1, c = [4, 1.6, 0.4], vx = 0, vy = 1.5, vz = 0, grow = 1.6 } = {}) {
    for (let i = this.n(n); i--;) this.fire.emit({ x: x + rnd(size * 0.3), y: y + rnd(size * 0.3), z: z + rnd(size * 0.3), vx: vx + rnd(sp), vy: vy + rnd(sp), vz: vz + rnd(sp), life: life * (0.6 + Math.random() * 0.6), s0: size, s1: size * grow, r: c[0], g: c[1], b: c[2], a: 0.7, drag: 2.5, vr: rnd(2), cool: 0.85 });
  }
  explode(x, y, z, s = 1, c) {
    this.flame(x, y, z, { n: 18, sp: 6 * s, size: 1.1 * s, life: 0.75, grow: 2, c: c ?? [2.2, 0.75, 0.16] });
    this.burst(x, y, z, { n: 30, sp: 12 * s, life: 0.8, size: 0.2 * s, c: c ?? [5, 2.5, 0.8] });
    this.puff(x, y, z, { n: 6, c: [0.12, 0.11, 0.1], size: 1.8 * s, life: 2, sp: 2 * s, rise: 1.2 * s, a: 0.6 });
    this.flash(x, y + 1.8 * s, z, 0xff8a40, 30 * s);
  }
  flash(x, y, z, c = 0xffaa66, i = 30) { this.light.position.set(x, y, z); this.light.color.set(c); this.light.intensity = i; this.light.distance = 10 + i * 0.5; }
  decal(x, y, z, r, c, { life = 0.5, grow = 1, map = this.ring, add = true, a = 1, face = false, geo = this.flat } = {}) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(...c).multiplyScalar(add ? 0.5 : 1), transparent: true, opacity: a, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x, y, z); m.scale.setScalar(r); if (face) m.rotation.x = Math.PI / 2; else if (geo !== this.flat) m.rotation.y = Math.random() * 6.28; m.renderOrder = 4; this.root.add(m);
    this.items.push({ m, t: 0, life, r, grow, a }); return m;
  }
  beam(a, b, r, c, life = 0.15) {
    r *= 1.4;
    // light that thins toward the edges of the beam
    const m = new THREE.Mesh(this.cyl, new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(...c).multiplyScalar(1.3) }, a: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 col; uniform float a; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(col * f * f * a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    m.position.copy(a); m.lookAt(b); m.scale.set(r, r, a.distanceTo(b)); this.root.add(m);
    this.items.push({ m, t: 0, life, a: 1, beam: r }); return m;
  }
  update(dt) {
    for (const p of this.pools) p.update(dt);
    this.light.intensity *= Math.exp(-14 * dt);
    for (const it of this.items) {
      it.t += dt; const t = Math.min(1, it.t / it.life);
      if (it.beam) it.m.scale.x = it.m.scale.y = it.beam * (1 - t * 0.8); else it.m.scale.setScalar(it.r * (1 + (it.grow - 1) * (1 - (1 - t) ** 3)));
      if (it.beam) it.m.material.uniforms.a.value = it.a * (1 - t); else it.m.material.opacity = it.a * (1 - t);
      if (t >= 1) { this.root.remove(it.m); it.m.material.dispose(); }
    }
    this.items = this.items.filter(i => i.t < i.life);
  }
  clear() { for (const p of this.pools) p.clear(); for (const i of this.items) { this.root.remove(i.m); i.m.material.dispose(); } this.items = []; this.light.intensity = 0; }
}
