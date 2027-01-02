// Atmosphere pieces: drifting mist, water, waterfalls, lightning.
import * as THREE from '../../../vendor/three.module.min.js';
import { sprite, A } from './kit.js';
import { rng } from '../../../core/util.js';

// Soft mist cards scattered through a box. They fade near the camera.
export function mist(box, n, o = {}) {
  const r = rng(o.seed || 5), [x0, y0, z0, x1, y1, z1] = box;
  const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) c.set([r.range(x0, x1), r.range(y0, y1), r.range(z0, z1), r.range(...(o.size || [10, 20]))], i * 4);
  g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: sprite('fog') }, color: { value: new THREE.Color(o.color ?? 0x8090a0) }, k: { value: o.k ?? 0.5 }, t: { value: 0 }, drift: { value: new THREE.Vector3(...(o.drift || [0.5, 0, 0.2])) }, span: { value: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) }, lo: { value: new THREE.Vector3(x0, y0, z0) }, flat_: { value: o.flat ?? 0.6 } },
    vertexShader: `attribute vec4 c; uniform float t; uniform vec3 drift, span, lo; uniform float flat_; varying vec2 vU; varying float vA;
      void main(){ vec3 p = lo + mod(c.xyz - lo + drift*t*(0.6+fract(c.w*7.13)), span);
        vec3 e = min(p-lo, lo+span-p)/span; float edge = smoothstep(0.,0.12,min(e.x,e.z));
        vec4 mv = viewMatrix*vec4(p,1.); float d = -mv.z;
        vA = edge*smoothstep(c.w*0.15, c.w*0.9, d);
        float a = c.w*3.1 + t*0.02; vec2 q = mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;
        mv.xy += position.xy*c.w*vec2(1.,flat_); vU = q+0.5; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float k; varying vec2 vU; varying float vA;
      void main(){ float a = texture2D(map,vU).a*vA*k; gl_FragColor = vec4(color, a); }`,
    transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.userData.noAO = true;
  mesh.userData.update = dt => { m.uniforms.t.value += dt; };
  return mesh;
}

export async function water(R, w, d, o = {}) {
  const n = (await R.assets.texture(A + 'tex/water_n.webp', { repeat: true })).clone(); n.needsUpdate = true; n.repeat.set(w / (o.tile || 20), d / (o.tile || 20));
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0x0a1014, roughness: o.rough ?? 0.12, metalness: o.metal ?? 0.6, normalMap: n, normalScale: new THREE.Vector2(o.bump ?? 0.5, o.bump ?? 0.5) });
  if (o.env) { m.envMap = o.env; m.envMapIntensity = o.envK ?? 0.4; }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true;
  mesh.userData.update = dt => { n.offset.x += dt * 0.01; n.offset.y += dt * 0.03; };
  return mesh;
}

let streakTex = null;
function streaks() {
  if (streakTex) return streakTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), r = rng(11);
  for (let i = 0; i < 160; i++) { const px = r() * 128, py = r() * 256, l = 20 + r() * 90; x.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.25})`; for (const o of [0, -256]) x.fillRect(px, py + o, 1 + r() * 3, l); }
  streakTex = new THREE.CanvasTexture(c); streakTex.wrapS = streakTex.wrapT = THREE.RepeatWrapping; return streakTex;
}

// A falling sheet of water leaving `from` along horizontal dir.
export function fall(from, dir, drop, width, o = {}) {
  const P = [], U = [], I = [], n = 10, sx = -dir[2], sz = dir[0], out = o.out ?? drop * 0.25;
  for (let i = 0; i <= n; i++) {
    const t = i / n, f = out * Math.sqrt(t), y = from[1] - drop * t, w = width * (0.5 + t * 0.3);
    for (const s of [-1, 1]) { P.push(from[0] + dir[0] * f + sx * w * s, y, from[2] + dir[2] * f + sz * w * s); U.push(s * 0.5 + 0.5, t * drop / width); }
    if (i < n) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: streaks() }, t: { value: 0 }, color: { value: new THREE.Color(o.color ?? 0x8098b0) }, k: { value: o.k ?? 0.6 }, len: { value: drop / width } },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float t,k,len; uniform vec3 color; varying vec2 vU; void main(){ float a=texture2D(map,vec2(vU.x,vU.y-t*1.6)).a+texture2D(map,vec2(vU.x*1.7+0.3,vU.y*0.7-t*1.1)).a; float e=smoothstep(0.,0.3,vU.x)*smoothstep(1.,0.7,vU.x)*smoothstep(0.,0.3,vU.y); gl_FragColor=vec4(color*(a+0.08)*e*k,1.); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 4; mesh.userData.noAO = true; mesh.userData.update = dt => { m.uniforms.t.value += dt; }; return mesh;
}

// Jagged electric arcs between points, rebuilt a few times a second.
export function arcs(n = 12, o = {}) {
  const SEG = 10, pos = new Float32Array(n * SEG * 6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: new THREE.Color(o.color ?? 0x88bbff).multiplyScalar(o.k ?? 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.visible = false; l.userData.noAO = true;
  let acc = 0;
  // gen(i) -> [a, b] or null
  l.userData.update = (dt, gen, jit = 1) => {
    l.visible = !!gen; if (!gen) return; acc -= dt; if (acc > 0) return; acc = 0.05;
    for (let i = 0; i < n; i++) {
      const s = gen(i); let p = s ? s[0] : [0, 0, 0];
      for (let j = 1; j <= SEG; j++) {
        let q = p; if (s) { const t = j / SEG, e = j === SEG ? 0 : jit; q = [0, 1, 2].map(c => s[0][c] + (s[1][c] - s[0][c]) * t + (Math.random() - 0.5) * e); }
        pos.set([...p, ...q], (i * SEG + j - 1) * 6); p = q;
      }
    }
    g.attributes.position.needsUpdate = true;
  };
  return l;
}

// Expanding shell for shockwaves and the EMP.
export function shell(color = 0x88bbff) {
  const m = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, k: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 color; uniform float k,t; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float c=n(vP*5.+t)*0.6+n(vP*13.-t*2.)*0.4; float fil=1.-abs(n(vP*7.+t*1.5)*2.-1.); float v=(pow(f,3.)*1.2*(0.4+c) + pow(fil,24.)*0.7*smoothstep(0.3,0.7,c) + smoothstep(0.5,0.9,c)*0.25)*smoothstep(1.,0.8,f); gl_FragColor=vec4(color*v*k,1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); s.visible = false; s.renderOrder = 7; s.userData.noAO = true; s.frustumCulled = false; return s;
}
