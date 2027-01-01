// Pooled particles, beams, lightning, shockwaves and ground telegraphs.
import * as THREE from 'three';
import { shared } from './kit.js';

const _c = new THREE.Color(), _o = new THREE.Object3D(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

class Particles {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.d = [];
    for (let i = 0; i < max; i++) this.d.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 0, r: 1, g: 1, b: 1, drag: 0, grav: 0, a: 1 });
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 500 } },
      vertexShader: 'attribute vec4 col; attribute float size; varying vec4 vC; uniform float scale; void main(){ vC=col; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=min(400., size*scale/-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: additive
        ? 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-d); a=a*a; gl_FragColor=vec4(vC.rgb*a*vC.a*(1.+a), 1.); }'
        : 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,d); gl_FragColor=vec4(vC.rgb, a*vC.a); }',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 6 : 5;
    this.cursor = 0;
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, color, k = 1, drag = 2, grav = 0, a = 1) {
    const p = this.d[this.cursor]; this.cursor = (this.cursor + 1) % this.max; if (this.n < this.max) this.n++;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.t = 0; p.life = life; p.s0 = s0; p.s1 = s1; p.drag = drag; p.grav = grav; p.a = a;
    _c.set(color); p.r = _c.r * k; p.g = _c.g * k; p.b = _c.b * k;
  }
  update(dt) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const p = this.d[i]; if (p.t >= p.life) continue;
      p.t += dt; if (p.t >= p.life) continue;
      const q = Math.exp(-p.drag * dt); p.vx *= q; p.vy = p.vy * q - p.grav * dt; p.vz *= q;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.grav > 0) { p.y = 0.05; p.vy *= -0.4; }
      const u = p.t / p.life;
      this.pos[j * 3] = p.x; this.pos[j * 3 + 1] = p.y; this.pos[j * 3 + 2] = p.z;
      this.col[j * 4] = p.r; this.col[j * 4 + 1] = p.g; this.col[j * 4 + 2] = p.b; this.col[j * 4 + 3] = p.a * (1 - u * u);
      this.size[j] = p.s0 + (p.s1 - p.s0) * u; j++;
    }
    const g = this.points.geometry; g.setDrawRange(0, j);
    for (const k of ['position', 'col', 'size']) { const at = g.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, j * at.itemSize); at.needsUpdate = true; }
  }
  clear() { for (const p of this.d) p.t = p.life = 0; this.n = 0; this.cursor = 0; }
}

const beamVS = 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec3 n=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }';
function beamMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 1 }, uTime: shared.uTime, len: { value: 1 } },
    vertexShader: beamVS,
    fragmentShader: 'uniform vec3 c; uniform float a,uTime,len; varying vec2 vU; varying float vF; void main(){ float core=pow(vF,6.); float fl=.85+.15*sin(vU.y*len*3.-uTime*40.); gl_FragColor=vec4((c*vF*vF*1.6+vec3(1.)*core*1.5)*a*fl,1.); }',
  });
}
function ringMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, a: { value: 1 }, w: { value: 0.15 }, fill: { value: 0.2 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 c; uniform float a,w,fill; varying vec2 vP; void main(){ float r=length(vP); float e=smoothstep(1.-w,1.-w*.3,r)*smoothstep(1.,.97,r); float f=fill*r*r*step(r,1.); gl_FragColor=vec4(c*(e*1.8+f)*a,1.); }',
  });
}
export function zoneMat(kind) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { c: { value: new THREE.Color(1, 0.12, 0.3) }, u: { value: 0 }, uTime: shared.uTime, asp: { value: 1 }, hit: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 c; uniform float u,uTime,asp,hit; varying vec2 vP;
    void main(){ ${kind === 1
      ? `float x=vP.x*.5+.5; float edge=min((1.-abs(vP.y)), min(x,1.-x)*asp); float rim=smoothstep(.16,.08,edge); float fill=step(x,u); float ch=step(.5,fract(x*asp*.5-abs(vP.y)*.5-uTime*2.5));
         float a=rim*.95+fill*.32+ch*.14*fill+.12; if(hit>0.) a=.5+hit; gl_FragColor=vec4(c*(1.3+hit*2.+rim),min(a,1.));`
      : `float r=length(vP); if(r>1.) discard; float rim=smoothstep(.9,.93,r); float fill=step(r,u); float lead=smoothstep(.06,0.,abs(r-u));
         float st=step(.5,fract((vP.x+vP.y)*4.+uTime*.8)); float a=rim*.95+.16+fill*(.22+.12*st)+lead*.6; gl_FragColor=vec4(c*(1.25+rim*.6+hit*3.),min(1.,a+hit*.6));`} }`,
  });
}

export class FX {
  constructor(scene, quality) {
    this.scene = scene; this.q = quality;
    const n = [500, 1500, 3000][quality] || 1500;
    this.add = new Particles(n, true); this.smoke = new Particles(Math.floor(n / 4), false);
    scene.add(this.add.points, this.smoke.points);
    this.mul = [0.4, 0.8, 1.2][quality] || 1;
    this.items = [];
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); this.beamGeo.translate(0, 0.5, 0);
    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.pool = { beam: [], ring: [], bolt: [] };
    // debris chunks
    this.chunks = []; this.maxChunks = quality ? 160 : 50;
    this.chunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2, emissive: 0x111111 }), this.maxChunks);
    this.chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.chunkMesh.count = 0; this.chunkMesh.frustumCulled = false; this.chunkMesh.castShadow = quality > 1;
    this.chunkMesh.setColorAt(0, _c.set(1, 1, 1));
    scene.add(this.chunkMesh);
    this.seed = 1;
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  rr(a, b) { return a + (b - a) * this.r(); }
  setScale(h, fov) { const s = h / (2 * Math.tan((fov * Math.PI) / 360)); this.add.mat.uniforms.scale.value = s; this.smoke.mat.uniforms.scale.value = s; }

  burst(x, y, z, color, n = 12, { sp = 8, life = 0.5, size = 0.5, k = 2.5, grav = 6, drag = 3, up = 0.5, dir = null, spread = 0.6, end = 0 } = {}) {
    n = Math.max(1, Math.round(n * this.mul));
    for (let i = 0; i < n; i++) {
      let dx, dy, dz;
      if (dir) { const a = dir + this.rr(-spread, spread); dx = Math.cos(a); dz = Math.sin(a); dy = this.rr(-0.1, up); }
      else { const a = this.r() * 6.283, e = this.rr(-0.2, 1); dx = Math.cos(a) * Math.sqrt(1 - e * e * 0.8); dz = Math.sin(a) * Math.sqrt(1 - e * e * 0.8); dy = e * up + 0.1; }
      const s = sp * this.rr(0.35, 1.1);
      this.add.spawn(x, y, z, dx * s, dy * s, dz * s, life * this.rr(0.6, 1.3), size * this.rr(0.6, 1.3), end, color, k, drag, grav);
    }
  }
  glow(x, y, z, color, size = 3, life = 0.25, k = 2) { this.add.spawn(x, y, z, 0, 0, 0, life, size, size * 0.3, color, k, 0, 0); }
  puff(x, y, z, color, n = 6, { sp = 2, life = 0.8, size = 1.2, a = 0.5, rise = 1 } = {}) {
    n = Math.max(1, Math.round(n * this.mul));
    for (let i = 0; i < n; i++) { const an = this.r() * 6.283, s = sp * this.rr(0.4, 1); this.smoke.spawn(x + this.rr(-0.3, 0.3), y, z + this.rr(-0.3, 0.3), Math.cos(an) * s, rise * this.rr(0.5, 1.5), Math.sin(an) * s, life * this.rr(0.7, 1.3), size * 0.6, size * 1.6, color, 1, 2.5, 0, a); }
  }
  debris(x, y, z, colors, n = 8, sp = 7, size = 0.22) {
    n = Math.round(n * this.mul);
    for (let i = 0; i < n; i++) {
      if (this.chunks.length >= this.maxChunks) this.chunks.shift();
      const a = this.r() * 6.283, s = sp * this.rr(0.3, 1);
      this.chunks.push({ x, y, z, vx: Math.cos(a) * s, vy: this.rr(3, 9), vz: Math.sin(a) * s, rx: this.r() * 3, ry: this.r() * 3, w: this.rr(-12, 12), s: size * this.rr(0.5, 1.4), t: 0, life: this.rr(0.7, 1.3), c: new THREE.Color(colors[i % colors.length]) });
    }
  }
  take(kind) {
    let m = this.pool[kind].pop();
    if (!m) {
      if (kind === 'beam') m = new THREE.Mesh(this.beamGeo, beamMat());
      else if (kind === 'ring') { m = new THREE.Mesh(this.ringGeo, ringMat()); m.rotation.x = -Math.PI / 2; }
      else { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 6 * 3), 3)); m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); }
      m.frustumCulled = false; m.renderOrder = 7;
    }
    this.scene.add(m); return m;
  }
  placeBeam(m, x1, y1, z1, x2, y2, z2, w) {
    _v.set(x2 - x1, y2 - y1, z2 - z1); const L = _v.length() || 0.01;
    m.position.set(x1, y1, z1); m.quaternion.setFromUnitVectors(_w.set(0, 1, 0), _v.normalize()); m.scale.set(w, L, w); m.material.uniforms.len.value = L;
  }
  beam(x1, y1, z1, x2, y2, z2, color, w = 0.3, life = 0.3, k = 2) {
    const m = this.take('beam'); this.placeBeam(m, x1, y1, z1, x2, y2, z2, w); m.material.uniforms.c.value.set(color).multiplyScalar(k);
    this.items.push({ kind: 'beam', m, t: 0, life, w });
  }
  ring(x, y, z, color, r0, r1, life = 0.4, { w = 0.15, fill = 0.25, k = 2 } = {}) {
    const m = this.take('ring'); m.position.set(x, y, z); const u = m.material.uniforms; u.c.value.set(color).multiplyScalar(k); u.w.value = w; u.fill.value = fill; u.a.value = 1; m.scale.setScalar(r0);
    this.items.push({ kind: 'ring', m, t: 0, life, r0, r1 });
  }
  bolt(x1, y1, z1, x2, y2, z2, color = 0x9fe8ff, life = 0.3, w = 0.09) {
    const m = this.take('bolt'); m.material.color.set(color).multiplyScalar(3);
    const it = { kind: 'bolt', m, t: 0, life, p: [x1, y1, z1, x2, y2, z2], w, re: 0 }; this.zig(it); this.items.push(it);
  }
  zig(it) {
    const [x1, y1, z1, x2, y2, z2] = it.p, L = Math.hypot(x2 - x1, y2 - y1, z2 - z1), n = Math.min(38, Math.max(4, Math.ceil(L * 1.5))), arr = it.m.geometry.attributes.position.array;
    const amp = Math.min(0.7, L * 0.12); let px = x1, py = y1, pz = z1, o = 0;
    const sx = -(z2 - z1) / (L || 1), sz = (x2 - x1) / (L || 1);
    for (let i = 1; i <= n; i++) {
      const u = i / n, e = i === n ? 0 : Math.sin(u * Math.PI) * amp + 0.05;
      const j = i === n ? 0 : this.rr(-1, 1) * e, x = x1 + (x2 - x1) * u + sx * j, y = y1 + (y2 - y1) * u + (i === n ? 0 : this.rr(-1, 1) * e), z = z1 + (z2 - z1) * u + sz * j, w = it.w;
      arr.set([px, py - w, pz, px, py + w, pz, x, y + w, z, px, py - w, pz, x, y + w, z, x, y - w, z], o); o += 18;
      if (n < 19) { arr.set([px - sx * w, py, pz - sz * w, px + sx * w, py, pz + sz * w, x + sx * w, y, z + sz * w, px - sx * w, py, pz - sz * w, x + sx * w, y, z + sz * w, x - sx * w, y, z - sz * w], o); o += 18; }
      px = x; py = y; pz = z;
    }
    it.m.geometry.setDrawRange(0, o / 3); it.m.geometry.attributes.position.needsUpdate = true;
  }
  update(dt) {
    this.add.update(dt); this.smoke.update(dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; const u = it.t / it.life;
      if (u >= 1) { this.scene.remove(it.m); this.pool[it.kind].push(it.m); this.items.splice(i, 1); continue; }
      if (it.kind === 'beam') { it.m.material.uniforms.a.value = 1 - u * u; const w = it.w * (1 - u * 0.7) * (u < 0.1 ? 1.3 : 1); it.m.scale.x = it.m.scale.z = w; }
      else if (it.kind === 'ring') { const e = 1 - (1 - u) ** 3; it.m.scale.setScalar(it.r0 + (it.r1 - it.r0) * e); it.m.material.uniforms.a.value = 1 - u; }
      else { it.m.material.opacity = 1 - u; if ((it.re -= dt) < 0) { it.re = 0.05; this.zig(it); } }
    }
    let j = 0;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i]; c.t += dt; if (c.t > c.life) continue;
      c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < c.s / 2) { c.y = c.s / 2; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; c.w *= 0.5; }
      c.rx += c.w * dt; c.ry += c.w * 0.7 * dt;
      _o.position.set(c.x, c.y, c.z); _o.rotation.set(c.rx, c.ry, 0); _o.scale.setScalar(c.s * Math.min(1, (c.life - c.t) * 4)); _o.updateMatrix();
      this.chunkMesh.setMatrixAt(j, _o.matrix); this.chunkMesh.setColorAt(j, c.c); this.chunks[j++] = c;
    }
    this.chunks.length = j;
    this.chunkMesh.count = j;
    if (j) { this.chunkMesh.instanceMatrix.needsUpdate = true; this.chunkMesh.instanceColor.needsUpdate = true; }
  }
  clear() {
    this.add.clear(); this.smoke.clear(); this.chunks = []; this.chunkMesh.count = 0;
    for (const it of this.items) { this.scene.remove(it.m); this.pool[it.kind].push(it.m); }
    this.items = [];
  }
}
