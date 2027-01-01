// Pooled billboard particles: soft smoke (alpha) and sparks/glows (additive).
import * as THREE from 'three';

const vert = `attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSize; varying vec4 vC; varying vec2 vU; varying vec2 vQ; varying float vSeed;
#include <fog_pars_vertex>
void main(){ vC=iCol; vQ=position.xy; vSeed=iSize.y; float a=iSize.y*6.283; float s=sin(a),c=cos(a);
  vec2 q=position.xy*iSize.x; vU=mat2(c,-s,s,c)*position.xy; vec4 mvPosition=viewMatrix*vec4(iPos,1.); mvPosition.xy+=q; gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const smokeFrag = `varying vec4 vC; varying vec2 vU; varying vec2 vQ; varying float vSeed; uniform vec3 uLit; uniform sampler2D uTex;
#include <fog_pars_fragment>
void main(){ vec4 t=texture2D(uTex,vU*.5+.5);
  float al=t.a*vC.a; if(al<.004) discard;
  // Fake spherical lighting, perturbed by the billow texture.
  vec3 n=normalize(vec3(vQ*.9+(t.rg-.5)*1.6,.75));
  float d=clamp(dot(n,normalize(vec3(-.5,.75,.45)))*.5+.5,0.,1.);
  vec3 l=mix(vec3(.36,.38,.48),vec3(1.15,1.07,.97),smoothstep(.15,.95,d))*(.75+.5*t.b);
  gl_FragColor=vec4(vC.rgb*l*uLit,al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const glowFrag = `varying vec4 vC; varying vec2 vU; varying vec2 vQ; varying float vSeed;
void main(){ float r=max(1.-length(vU),0.); gl_FragColor=vec4(vC.rgb*vC.a*r*r,1.); }`;

let puffTex;
function puff() {
  if (puffTex) return puffTex;
  const N = 128, h = new Float32Array(N * N), data = new Uint8Array(N * N * 4);
  let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const blobs = [[0, 0, 0.62]];
  for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = 0.2 + r() * 0.36; blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.2 + r() * 0.24]); }
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = r() * 0.7; blobs.push([Math.cos(a) * d, Math.sin(a) * d, 0.08 + r() * 0.1]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / (N - 1)) * 2 - 1, v = (y / (N - 1)) * 2 - 1; let acc = 0;
    for (const [bx, by, br] of blobs) { const d = Math.hypot(u - bx, v - by) / br; if (d < 1) acc += (1 - d * d) ** 2 * br; }
    h[y * N + x] = acc * Math.max(0, 1 - Math.max(0, Math.hypot(u, v) - 0.75) * 4);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, H = (a, b) => h[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))];
    data[i * 4] = 128 + Math.max(-127, Math.min(127, (H(x - 2, y) - H(x + 2, y)) * 900));
    data[i * 4 + 1] = 128 + Math.max(-127, Math.min(127, (H(x, y - 2) - H(x, y + 2)) * 900));
    data[i * 4 + 2] = Math.min(255, h[i] * 260);
    const e = Math.min(1, h[i] / 0.45); data[i * 4 + 3] = e * e * (3 - 2 * e) * 255;
  }
  puffTex = new THREE.DataTexture(data, N, N); puffTex.magFilter = THREE.LinearFilter; puffTex.minFilter = THREE.LinearMipmapLinearFilter; puffTex.generateMipmaps = true; puffTex.needsUpdate = true;
  return puffTex;
}

export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.setAttribute('iSize', this.size);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: additive ? glowFrag : smokeFrag, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !additive,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLit: { value: new THREE.Color(1, 1, 1) } }]),
    });
    if (!additive) this.mat.uniforms.uTex = { value: puff() };
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 5;
    scene.add(this.mesh);
    this.extra = [];
  }
  // o: {x,y,z,vx,vy,vz,life,s0,s1,r,g,b,a,drag,grav,r1,g1,b1}
  add(o) {
    if (this.list.length >= this.max) return;
    o.t = 0; o.seed = Math.random(); o.vx ||= 0; o.vy ||= 0; o.vz ||= 0; o.a ??= 1; o.s1 ??= o.s0;
    this.list.push(o);
  }
  clear() { this.list.length = 0; }
  // Immediate one-frame sprite.
  glow(x, y, z, s, r, g, b, a = 1) { this.extra.push(x, y, z, s, r, g, b, a); }
  update(dt) {
    const P = this.pos.array, Cc = this.col.array, S = this.size.array;
    let n = 0, w = 0;
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const o = L[i];
      o.t += dt;
      if (o.t >= o.life) continue;
      L[w++] = o;
      const u = o.t / o.life;
      if (o.drag) { const d = Math.exp(-o.drag * dt); o.vx *= d; o.vy *= d; o.vz *= d; }
      if (o.grav) o.vy -= o.grav * dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.floor !== undefined && o.y < o.floor) { o.y = o.floor; o.vy *= -0.3; }
      const fade = Math.min(1, u * (o.fin || 8)) * (1 - u) * (o.hold ? Math.min(1, (1 - u) * 3) / Math.max(0.001, 1 - u) : 1);
      P[n * 3] = o.x; P[n * 3 + 1] = o.y; P[n * 3 + 2] = o.z;
      const m = o.r1 === undefined ? 0 : Math.min(1, u * (o.ck || 1.5));
      Cc[n * 4] = o.r + ((o.r1 ?? o.r) - o.r) * m; Cc[n * 4 + 1] = o.g + ((o.g1 ?? o.g) - o.g) * m; Cc[n * 4 + 2] = o.b + ((o.b1 ?? o.b) - o.b) * m;
      Cc[n * 4 + 3] = o.a * fade;
      S[n * 2] = o.s0 + (o.s1 - o.s0) * (1 - (1 - u) * (1 - u)); S[n * 2 + 1] = o.seed + u * 0.1;
      n++;
    }
    L.length = w;
    const E = this.extra;
    for (let i = 0; i < E.length && n < this.max; i += 8, n++) {
      P[n * 3] = E[i]; P[n * 3 + 1] = E[i + 1]; P[n * 3 + 2] = E[i + 2]; S[n * 2] = E[i + 3]; S[n * 2 + 1] = 0;
      Cc[n * 4] = E[i + 4]; Cc[n * 4 + 1] = E[i + 5]; Cc[n * 4 + 2] = E[i + 6]; Cc[n * 4 + 3] = E[i + 7];
    }
    E.length = 0;
    this.mesh.geometry.instanceCount = n;
    for (const a of [this.pos, this.col, this.size]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
