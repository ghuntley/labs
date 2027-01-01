// Batched glows, particles, light trails and ground decals.
import { THREE } from './kit.js';

const bb = `attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDat;`;

// Camera-facing (or ground-aligned) sprites, rebuilt every frame.
export class Sprites {
  constructor(scene, max, { additive = true, shared } = {}) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.dat = new Float32Array(max * 4); this.vel = new Float32Array(max * 3);
    const A = (a, n) => new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', A(this.pos, 3)); g.setAttribute('iCol', A(this.col, 4)); g.setAttribute('iDat', A(this.dat, 4)); g.setAttribute('iVel', A(this.vel, 3));
    this.g = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: additive ? { ADD: 1 } : {},
      uniforms: { uFog: shared.uFog, uFogCol: shared.uFogCol, uTime: shared.uTime },
      vertexShader: `${bb} attribute vec3 iVel; varying vec2 vQ; varying vec4 vC; varying vec2 vK; varying float vF; uniform vec2 uFog;
      void main(){
        vQ = position.xy; vC = iCol; vK = iDat.zw;
        vec4 mv;
        float sz = iDat.x;
        if ((iDat.z > 3.5 && iDat.z < 5.5) || (iDat.z > 7.5 && iDat.z < 9.5)) { // flat on the ground (4 disc, 5 ring) ; iDat.y rotation, iVel.x stretch
          float c=cos(iDat.y), s=sin(iDat.y); vec2 q = position.xy*sz;
          if (iVel.x>0.) q.y = position.y*iVel.x;
          vec3 o = vec3(q.x*c - q.y*s, 0., -(q.x*s + q.y*c)); o.y = o.x*iVel.y + o.z*iVel.z; vec3 w = iPos + o;
          mv = viewMatrix*vec4(w,1.);
        } else if ((iDat.z > 5.5 && iDat.z < 6.5) || iDat.z > 10.5) { // upright card facing along iVel
          vec3 rt = normalize(cross(vec3(0,1,0), iVel));
          mv = viewMatrix*vec4(iPos + rt*position.x*sz + vec3(0,position.y*iDat.y,0),1.);
        } else {
          mv = viewMatrix*vec4(iPos,1.);
          vec3 vv = mat3(viewMatrix)*iVel;
          float L = length(vv.xy);
          if (L > 1e-3) { vec2 d = vv.xy/L; vec2 nn = vec2(-d.y,d.x); mv.xy += d*position.x*(sz+L) + nn*position.y*sz; }
          else { float c=cos(iDat.y), s=sin(iDat.y); vec2 q=position.xy; if (iDat.z>2.5&&iDat.z<3.5) q.x*=5.; mv.xy += vec2(q.x*c-q.y*s, q.x*s+q.y*c)*sz; }
          mv.xyz -= normalize(mv.xyz)*min(min(sz*.5, 1.5), max(0., -mv.z-1.)); // pull toward the eye to avoid clipping into the emitter
          vC.a *= smoothstep(.6, 3., -mv.z);
        }
        vF = exp(-max(0., -mv.z-20.)*uFog.x*.6);
        gl_Position = projectionMatrix*mv;
      }`,
      fragmentShader: `varying vec2 vQ; varying vec4 vC; varying vec2 vK; varying float vF; uniform vec3 uFogCol; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float r = length(vQ); float k = vK.x; float a;
        vec3 c = vC.rgb;
        if (k < .5) { a = max(0.,1.-r); a = a*a*.6 + pow(max(0.,1.-r*2.2),2.)*1.5; }           // glow
        else if (k < 1.5) { float n = n2(vQ*2.5+vK.y*17.)*.6+n2(vQ*5.+vK.y*9.)*.4; a = smoothstep(1.,.2,r+(n-.5)*.7); } // smoke
        else if (k < 2.5) { a = smoothstep(1.,.3,r); a*=a; }                                      // spark
        else if (k < 3.5) { a = pow(max(0.,1.-abs(vQ.y)),3.)*pow(max(0.,1.-abs(vQ.x)),2.); }       // anamorphic streak
        else if (k < 4.5) { a = max(0.,1.-r); a*=a; }                                             // ground pool
        else if (k < 5.5) { float w = vK.y < 0. ? -vK.y : .08+vK.y*.3; a = smoothstep(w,0.,abs(r-(1.-w))) ; a += smoothstep(1.,.0,r)*.25*step(.01,vK.y); } // ring
        else if (k < 6.5) { // rift / gate
          float an = atan(vQ.y,vQ.x); float sw = n2(vec2(an*3.+uTime*2.+r*6., r*4.-uTime*3.));
          float body = smoothstep(1.,.6, length(vec2(vQ.x*1.0, vQ.y)) + (sw-.5)*.35);
          float rim = smoothstep(.35,.0,abs(r+(sw-.5)*.3-.78));
          a = body*(.25+sw*.6) + rim*1.6; c = mix(c, vec3(1.), rim*.5+smoothstep(.4,0.,r)*.6);
        }
        else if (k < 7.5) { // chevron on ground handled as card fallback: diamond
          float d = abs(vQ.x)+abs(vQ.y); a = smoothstep(1.,.7,d)*(.5+smoothstep(.5,.9,d)) + max(0.,1.-r)*.5; }
        else if (k < 8.5) { // hazard stripes on ground
          vec2 q=vQ;
          float ch = abs(q.x)*.8 + q.y*vK.y; float st = smoothstep(.4,.5,fract(ch-uTime*2.5))*smoothstep(1.,.9,fract(ch-uTime*2.5));
          float edge = smoothstep(.85,.95,abs(q.x));
          a = (st*.55+edge*.9+.12)*smoothstep(1.,.7,abs(q.y)); }
        else if (k < 9.5) { vec2 q=abs(vQ); a = smoothstep(1.,.55,max(q.x,q.y*.98))*smoothstep(1.25,.6,length(q)); } // soft box shadow
        else if (k < 10.5) { a = smoothstep(1.,.85,r); }
        else { // energy wall
          vec2 q = vec2(vQ.x*4.4, vQ.y); float n = n2(vec2(q.x*3., q.y*3.-uTime*4.));
          float bars = smoothstep(.38,.5,abs(fract(q.x*1.5)-.5))*.5 + smoothstep(.35,.5,abs(fract(q.y*2.-uTime)-.5))*.4;
          a = (.25+n*.6+bars)*smoothstep(1.,-.2,vQ.y)*smoothstep(1.,.9,abs(vQ.x)); }
        #ifdef ADD
        gl_FragColor = vec4(c*a*vC.a*vF, 1.);
        #else
        gl_FragColor = vec4(mix(uFogCol, c, vF), clamp(a*vC.a,0.,1.));
        #endif
      }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 20 : 15;
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, size, r, g, b, a = 1, kind = 0, rot = 0, seed = 0, vx = 0, vy = 0, vz = 0) {
    if (this.n >= this.max || a <= 0.002) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.dat[i * 4] = size; this.dat[i * 4 + 1] = rot; this.dat[i * 4 + 2] = kind; this.dat[i * 4 + 3] = seed;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
  }
  end() {
    this.g.instanceCount = this.n;
    for (const k of ['iPos', 'iCol', 'iDat', 'iVel']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    this.mesh.visible = this.n > 0;
  }
}

// Particles live in road space (s, x, y) so they stay valid across rebases.
export class Particles {
  constructor(max, rand = Math.random) { this.max = max; this.list = []; this.rand = rand; }
  clear() { this.list.length = 0; }
  emit(o) {
    if (this.list.length >= this.max) this.list.shift();
    const p = { s: 0, x: 0, y: 0, vs: 0, vx: 0, vy: 0, life: 1, t: 0, size: 0.2, grow: 0, r: 1, g: 1, b: 1, a: 1, kind: 2, drag: 0, grav: 0, stretch: 0, smoke: false, rot: this.rand() * 6.28, seed: this.rand(), ...o };
    this.list.push(p); return p;
  }
  burst(n, s, x, y, o = {}) {
    const R = this.rand, { speed = 10, vs = 0, up = 4, spread = 1, ...rest } = o;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, m = speed * (0.3 + R() * 0.7);
      this.emit({ ...rest, s: s + (R() - 0.5) * spread, x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * spread * 0.5,
        vs: vs + Math.cos(a) * m, vx: Math.sin(a) * m, vy: up * (0.3 + R()), life: (rest.life || 0.6) * (0.5 + R() * 0.8), size: (rest.size || 0.1) * (0.6 + R() * 0.8) });
    }
  }
  update(dt) {
    let j = 0;
    for (const p of this.list) {
      p.t += dt; if (p.t >= p.life) continue;
      const d = p.drag ? Math.exp(-p.drag * dt) : 1;
      if (p.carry !== undefined) { p.vs = p.carry + (p.vs - p.carry) * d; } else p.vs *= d;
      p.vx *= d; p.vy = p.vy * d - p.grav * dt;
      p.s += p.vs * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y < 0.03 && p.grav) { p.y = 0.03; p.vy *= -0.4; }
      p.size += p.grow * dt;
      this.list[j++] = p;
    }
    this.list.length = j;
  }
}

// Ribbon trails behind lights.
export class Trails {
  constructor(scene, max = 24, len = 40) {
    this.max = max; this.len = len; this.map = new Map(); this.near = 3;
    const nv = max * len * 2;
    this.pos = new Float32Array(nv * 3); this.col = new Float32Array(nv * 4);
    const idx = [];
    for (let t = 0; t < max; t++) for (let i = 0; i < len - 1; i++) { const a = (t * len + i) * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx); this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 col; varying vec4 vC; void main(){ vC=col; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec4 vC; void main(){ float e = 1.-abs(vC.a); gl_FragColor=vec4(vC.rgb*e*e,1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 19; scene.add(this.mesh);
  }
  clear() { this.map.clear(); }
  // pts stored in road space
  push(key, s, x, y, r, g, b, w, life = 0.5) {
    let t = this.map.get(key);
    if (!t) { if (this.map.size >= this.max) return; t = { pts: [], w }; this.map.set(key, t); }
    t.live = true; t.w = w; t.life = life; t.c = [r, g, b];
    const h = t.pts[0];
    if (h && Math.abs(h.s - s) > 60) t.pts.length = 0;
    if (t.pts.length > 1 && t.pts[1].age < life / (this.len - 2)) { Object.assign(t.pts[0], { s, x, y, k: 1 }); t.pts[0].c = t.c; }
    else t.pts.unshift({ s, x, y, age: 0, c: t.c });
    if (t.pts.length > this.len) t.pts.length = this.len;
  }
  draw(dt, world, camPos, v, v2) {
    let n = 0;
    for (const [key, t] of this.map) {
      for (const p of t.pts) p.age += dt;
      while (t.pts.length && t.pts[t.pts.length - 1].age > t.life) t.pts.pop();
      if (!t.pts.length || (!t.live && t.pts.length < 2)) { this.map.delete(key); continue; }
      t.live = false;
      const base = n * this.len * 2;
      for (let i = 0; i < this.len; i++) {
        const p = t.pts[Math.min(i, t.pts.length - 1)], q = t.pts[Math.min(i + 1, t.pts.length - 1)], o = t.pts[Math.max(0, Math.min(i, t.pts.length - 1) - 1)];
        world.toWorld(p.s, p.x, p.y, v);
        const a = i < t.pts.length - 1 ? q : p, b = i < t.pts.length - 1 ? p : o;
        world.toWorld(a.s, a.x, a.y, v2); const ax = v2.x, ay = v2.y, az = v2.z;
        world.toWorld(b.s, b.x, b.y, v2);
        let dx = v2.x - ax, dy = v2.y - ay, dz = v2.z - az;
        const ex = camPos.x - v.x, ey = camPos.y - v.y, ez = camPos.z - v.z;
        let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const l = Math.hypot(sx, sy, sz) || 1;
        const f = i < t.pts.length ? Math.max(0, 1 - p.age / t.life) * (1 - i / this.len) : 0;
        const w = t.w * (0.35 + 0.65 * f) / l;
        for (let e = 0; e < 2; e++) {
          const sg = e ? 1 : -1, j = base + i * 2 + e;
          this.pos[j * 3] = v.x + sx * w * sg; this.pos[j * 3 + 1] = v.y + sy * w * sg; this.pos[j * 3 + 2] = v.z + sz * w * sg;
          const near = Math.min(1, Math.max(0, Math.hypot(ex, ey, ez) - this.near) / 5);
          this.col[j * 4] = p.c[0] * f * near; this.col[j * 4 + 1] = p.c[1] * f * near; this.col[j * 4 + 2] = p.c[2] * f * near; this.col[j * 4 + 3] = sg;
        }
      }
      n++;
    }
    this.g.setDrawRange(0, n * (this.len - 1) * 6);
    this.g.attributes.position.needsUpdate = true; this.g.attributes.col.needsUpdate = true;
    this.mesh.visible = n > 0;
  }
}
