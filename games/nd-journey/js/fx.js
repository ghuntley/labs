// Pooled billboards: soft smoke, additive sparks and expanding rings.
import { THREE, canvasTex } from './kit.js';

function atlas() {
  return canvasTex(256, 64, (g) => {
    // 0 soft dot, 1 smoke puff, 2 sparkle, 3 ring
    let r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    for (const [x, y, s] of [[96, 34, 22], [84, 36, 15], [108, 37, 15], [92, 24, 15], [104, 26, 13]]) {
      r = g.createRadialGradient(x, y, 0, x, y, s); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.6, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(64, 0, 64, 64);
    }
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? 6 : 30; g.lineTo(160 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
    g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(224, 32, 26, 0, 7); g.stroke();
  });
}

export class Particles {
  constructor(max, additive, tex) {
    this.max = max; this.n = 0; this.list = [];
    for (let i = 0; i < max; i++) this.list.push({ c: new THREE.Color(), c2: new THREE.Color() });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.d = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.a); g.setAttribute('iCol', this.b); g.setAttribute('iMisc', this.d);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: tex } },
      vertexShader: `attribute vec4 iPos; attribute vec4 iCol; attribute vec2 iMisc; varying vec2 vUv; varying vec4 vC;
        void main(){ vC=iCol; float s=sin(iMisc.x), c=cos(iMisc.x); vec2 q=mat2(c,s,-s,c)*position.xy;
          vUv=vec2((position.x*.5+.5+iMisc.y)*.25, position.y*.5+.5);
          vec4 mv=viewMatrix*vec4(iPos.xyz,1.); mv.xy+=q*iPos.w; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC;
        void main(){ vec4 t=texture2D(map,vUv); gl_FragColor=vec4(vC.rgb, vC.a*t.a); if(gl_FragColor.a<.004) discard;
        #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 15;
    this.cursor = 0;
  }
  spawn(x, y, z, o) {
    let p;
    if (this.n < this.max) p = this.list[this.n++]; else { p = this.list[this.cursor]; this.cursor = (this.cursor + 1) % this.max; }
    p.x = x; p.y = y; p.z = z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.t = 0; p.life = o.life ?? 1; p.s0 = o.s0 ?? 0.3; p.s1 = o.s1 ?? 0; p.a = o.a ?? 1;
    p.drag = o.drag ?? 0; p.g = o.g ?? 0; p.rot = o.rot ?? Math.random() * 6.28; p.vr = o.vr ?? 0; p.tex = o.tex ?? 0; p.fin = o.fin ?? 0.05;
    p.curl = o.curl ?? 0;
    p.c.set(o.c ?? '#ffffff'); p.c2.set(o.c2 ?? o.c ?? '#ffffff');
    return p;
  }
  clear() { this.n = 0; this.mesh.geometry.instanceCount = 0; }
  update(dt) {
    const A = this.a.array, B = this.b.array, D = this.d.array;
    let i = 0;
    while (i < this.n) {
      const p = this.list[i];
      p.t += dt;
      if (p.t >= p.life) { this.n--; this.list[i] = this.list[this.n]; this.list[this.n] = p; continue; }
      const k = p.t / p.life, dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr;
      if (p.curl) { p.vx += Math.sin(p.t * 3 + p.rot * 5) * p.curl * dt; p.vz += Math.cos(p.t * 2.6 + p.rot * 3) * p.curl * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      const e = 1 - (1 - k) * (1 - k);
      A[i * 4] = p.x; A[i * 4 + 1] = p.y; A[i * 4 + 2] = p.z; A[i * 4 + 3] = p.s0 + (p.s1 - p.s0) * e;
      B[i * 4] = p.c.r + (p.c2.r - p.c.r) * k; B[i * 4 + 1] = p.c.g + (p.c2.g - p.c.g) * k; B[i * 4 + 2] = p.c.b + (p.c2.b - p.c.b) * k;
      B[i * 4 + 3] = p.a * Math.min(1, k / p.fin) * (1 - k * k);
      D[i * 2] = p.rot; D[i * 2 + 1] = p.tex;
      i++;
    }
    this.mesh.geometry.instanceCount = this.n;
    for (const [at, s] of [[this.a, 4], [this.b, 4], [this.d, 2]]) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, this.n) * s); at.needsUpdate = true; }
  }
}

export function makeFx(scene, scale = 1) {
  const tex = atlas();
  const smoke = new Particles(Math.round(500 * scale), false, tex), glow = new Particles(Math.round(900 * scale), true, tex);
  scene.add(smoke.mesh, glow.mesh);
  // flat shock rings on the floor
  const rings = [], rg = new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 12; scene.add(m); rings.push({ m, t: 1, life: 1 });
  }
  let ri = 0;
  return {
    smoke, glow, scale,
    ring(x, y, z, color, r0 = 0.5, r1 = 4, life = 0.5, upright = false) {
      const r = rings[ri++ % rings.length];
      Object.assign(r, { t: 0, life, r0, r1 }); r.m.position.set(x, y, z); r.m.material.color.set(color); r.m.visible = true;
      r.m.rotation.set(upright ? Math.PI / 2 : 0, 0, 0);
    },
    update(dt) {
      smoke.update(dt); glow.update(dt);
      for (const r of rings) if (r.m.visible) {
        r.t += dt; const k = r.t / r.life;
        if (k >= 1) { r.m.visible = false; continue; }
        const e = 1 - (1 - k) ** 3; r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e); r.m.material.opacity = (1 - k) * 0.9;
      }
    },
    clear() { smoke.clear(); glow.clear(); for (const r of rings) r.m.visible = false; },
    burst(x, y, z, n, color, o = {}) {
      n = Math.ceil(n * this.scale);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = (o.speed ?? 5) * (0.4 + Math.random() * 0.8), q = Math.sqrt(1 - u * u);
        glow.spawn(x, y, z, { vx: Math.cos(a) * q * s + (o.vx ?? 0), vy: Math.abs(u) * s * (o.up ?? 1) + (o.vy ?? 0), vz: Math.sin(a) * q * s + (o.vz ?? 0),
          life: (o.life ?? 0.6) * (0.6 + Math.random() * 0.7), s0: (o.size ?? 0.22) * (0.6 + Math.random() * 0.8), s1: 0, c: Array.isArray(color) ? color[i % color.length] : color, c2: o.c2,
          drag: o.drag ?? 3, g: o.g ?? 4, tex: o.tex ?? (i % 3 ? 0 : 2), vr: 4 });
      }
    },
    puff(x, y, z, n, o = {}) {
      n = Math.ceil(n * this.scale);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, s = (o.speed ?? 1.5) * (0.3 + Math.random());
        smoke.spawn(x + (Math.random() - 0.5) * (o.jit ?? 0.3), y + (Math.random() - 0.5) * (o.jit ?? 0.3), z + (Math.random() - 0.5) * (o.jit ?? 0.3), {
          vx: Math.cos(a) * s + (o.vx ?? 0) * (0.6 + Math.random() * 0.8), vy: (o.vy ?? 0.8) * (0.5 + Math.random()), vz: Math.sin(a) * s + (o.vz ?? 0) * (0.6 + Math.random() * 0.8),
          life: (o.life ?? 1.4) * (0.7 + Math.random() * 0.6), s0: (o.s0 ?? 0.3), s1: (o.s1 ?? 1.1) * (0.7 + Math.random() * 0.6), a: o.a ?? 0.5,
          c: o.c ?? '#f4ecff', c2: o.c2 ?? o.c ?? '#c8b8ff', drag: o.drag ?? 2.2, tex: 1, vr: (Math.random() - 0.5) * 1.5, fin: 0.12, curl: o.curl ?? 1.2, g: o.g ?? -0.3 });
      }
    },
  };
}
