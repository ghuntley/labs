// The island: a flat building plateau ringed by cliffs, sea, mesas and scrub.
import * as THREE from 'three';
import { Kit, rng, surfaceMaterial, shared } from './geo.js';
import { SIZE } from './data.js';
import { C } from './models.js';

export const HALF = SIZE / 2;
export const SEA = -7;

function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 9) * 0.15;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Signed distance outside the build square.
const outside = (x, z) => {
  const dx = Math.abs(x) - HALF, dz = Math.abs(z) - HALF;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
};
export function height(x, z) {
  const o = outside(x, z);
  if (o <= 0.5) return 0;
  const n = fbm(x * 0.06 + 3, z * 0.06);
  // Wider hinterland to the north, beaches elsewhere. The coast follows a
  // noisy rounded outline so the square plot never reads from the air.
  const north = sstep(10, -45, z);
  const ang = Math.atan2(z, x), rad = Math.hypot(x, z * 0.92);
  const coast = 47 + 9 * Math.sin(ang * 3 + 1) + 5 * Math.sin(ang * 5 + 2) + (fbm(x * 0.03 + 9, z * 0.03) - 0.5) * 30 + north * 22;
  const inland = Math.max(coast - rad, 12 - o);
  let h = sstep(0.5, 8, o) * (0.3 + n * 2.2);
  const rise = sstep(10, 34, o) * north;
  const ridge = fbm(x * 0.035 + 4, z * 0.035 + 7);
  const raw = rise * Math.max(0, ridge * 46 - 8);
  const st = raw / 7, fl = Math.floor(st);
  const terr = (fl + sstep(0.35, 0.95, st - fl)) * 7;
  h += (raw * 0.55 + terr * 0.45) * sstep(0, 22, inland);
  const fall = 1 - sstep(-6, 6, inland);
  const edge = sstep(2, 9, o);
  const f = fall * edge;
  return h * (1 - f) + (SEA - 5) * f - (1 - f) * edge * (1 - sstep(4, 16, inland)) * 4.5;
}

// A weathered sea stack: one eroded column with strata and a green cap.
function spire(seed, ratio) {
  const k = new Kit().matte(), r = rng(seed * 31 + 5), prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push([(1.25 - t * 0.6) * (0.85 + r() * 0.3) + (i === 0 ? 0.4 : 0), t * ratio]); }
  prof.push([0.3, ratio * 1.04], [0, ratio * 1.05]);
  const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 11).toNonIndexed();
  const p = g.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = 0.75 + noise(x * 2 + seed * 7 + y, z * 2 + y * 0.7) * 0.5;
    p.setXYZ(i, x * w + y * 0.06, y, z * w);
  }
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / ratio;
    if (y > 0.93 || g.attributes.normal.getY(i) > 0.75 && y > 0.5) c.set('#7d8f4a'); else c.set('#a9674a').lerp(new THREE.Color('#d0a074'), 0.5 + 0.5 * Math.sin(y * 19));
    for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return k.add(g, '#ffffff').build();
}
// Layered mountain silhouettes around the horizon.
function horizonRing() {
  const grp = new THREE.Group();
  [[420, 46, '#8f9aa6', 3], [620, 95, '#a9a9b4', 11]].forEach(([R, H, color, sd], layer) => {
    const P = [], Cc = [], idx = [], n = 360, base = new THREE.Color(color), haze = new THREE.Color('#ecd6bc');
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, u = Math.cos(a) * 3 + sd, v = Math.sin(a) * 3;
      const mask = sstep(0.42, 0.62, fbm(u * 0.8, v * 0.8));
      const h = (fbm(u * 4, v * 4) * 0.8 + (1 - Math.abs(noise(u * 9, v * 9) - 0.5) * 2) * 0.25) * H * mask * 1.5 - 4;
      P.push(Math.cos(a) * R, SEA - 5, Math.sin(a) * R, Math.cos(a) * R, SEA + h, Math.sin(a) * R);
      const top = base.clone().lerp(haze, 0.35 + layer * 0.25);
      Cc.push(haze.r, haze.g, haze.b, top.r, top.g, top.b);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false }));
    m.renderOrder = -5 + (1 - layer);
    grp.add(m);
  });
  return grp;
}

function groundTexture(site, size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d'), s = size / SIZE, r = rng(11);
  g.fillStyle = '#b99a72'; g.fillRect(0, 0, size, size);
  // broad mottling
  const blot = (x, y, rad, col, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, col); gr.addColorStop(1, col + '00');
    g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (let i = 0; i < 260; i++) blot(r() * size, r() * size, (2 + r() * 6) * s, ['#c9ad84', '#a5845e', '#b48c62', '#cdb894'][i % 4], 0.55);
  // grass creeping in from the rim
  for (let i = 0; i < 5000; i++) {
    const x = r() * SIZE, y = r() * SIZE;
    const qx = Math.max(0, Math.abs(x - SIZE / 2) - SIZE / 2 + 9), qy = Math.max(0, Math.abs(y - SIZE / 2) - SIZE / 2 + 9);
    const edge = Math.min(Math.min(x, y, SIZE - x, SIZE - y), 9 - Math.hypot(qx, qy) + 1);
    const n = fbm(x * 0.15, y * 0.15);
    const patch = fbm(x * 0.09 + 40, y * 0.09);
    const inner = sstep(0.5, 0.75, patch);
    if (edge < 1.2) { blot(x * s, y * s, (1 + r()) * s, ['#7f8f4a', '#8d9650', '#a09c58'][i % 3], 0.8); continue; }
    if (edge + (n - 0.5) * 12 > 5) { if (inner > 0.05) blot(x * s, y * s, (1.5 + r() * 2.5) * s, ['#9a9458', '#a39a62', '#8f8c55'][i % 3], 0.07 * inner); continue; }
    blot(x * s, y * s, (0.8 + r() * 1.8) * s, ['#8a9450', '#7f8a4c', '#a09c58'][i % 3], 0.4);
  }
  for (let i = 0; i < 5000; i++) {
    const x = r() * SIZE, y = r() * SIZE;
    if (fbm(x * 0.09 + 40, y * 0.09) < 0.58) continue;
    g.globalAlpha = 0.22; g.fillStyle = r() < 0.5 ? '#77753f' : '#b0a468';
    g.fillRect(x * s, y * s, s * 0.06, s * 0.16);
  }
  for (let i = 0; i < 700; i++) { // pebbles
    const x = r() * size, y = r() * size, q = (0.03 + r() * 0.07) * s;
    g.globalAlpha = 0.35; g.fillStyle = '#5e4630'; g.beginPath(); g.arc(x + q * 0.4, y + q * 0.4, q, 0, 7); g.fill();
    g.globalAlpha = 0.6; g.fillStyle = '#d6c2a2'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < size * 9; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(90,60,30,.10)' : 'rgba(255,240,210,.12)';
    g.fillRect(r() * size, r() * size, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  // packed earth and survey pad around the hub
  const { hub } = site;
  blot((hub.x + 5) * s, (hub.z + 5) * s, 12 * s, '#cdbb9c', 0.7);
  // stains under deposits and rocks
  const stain = ['#6a6466', '#94603e', '#3e3a3a', '#a898a4', '#4a3e40'];
  for (const n of site.nodes) blot((n.x + 1) * s, (n.z + 1) * s, 2.6 * s, stain[n.ore], 0.75);
  for (const k of site.rocks) blot((k.x + k.w / 2) * s, (k.z + k.h / 2) * s, 3.2 * s, '#8a6a4c', 0.7);
  g.globalAlpha = 1;
  // survey grid
  g.lineWidth = Math.max(1, s / 22);
  for (let i = 0; i <= SIZE; i++) {
    g.strokeStyle = i % 4 ? 'rgba(80,55,30,.07)' : 'rgba(80,55,30,.16)';
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, size); g.moveTo(0, i * s); g.lineTo(size, i * s); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function treeGeo(kind) {
  const k = new Kit().matte();
  if (kind === 0) { // umbrella acacia
    k.beam([0, 0, 0], [0.2, 1.6, 0], 0.22, '#6b4a35', true).beam([0.2, 1.5, 0], [0.9, 2.4, 0.2], 0.14, '#6b4a35', true).beam([0.2, 1.5, 0], [-0.6, 2.3, -0.2], 0.14, '#6b4a35', true);
    k.rock(1.3, 0.7, 2.6, 0.2, '#6f8f3e', 1.2, 0.42, 1.1, 1, 1).rock(1.1, -0.7, 2.45, -0.2, '#86a046', 1.2, 0.42, 1.1, 2, 1).rock(0.8, 0.1, 2.95, 0, '#9bb04e', 1.2, 0.45, 1.1, 3, 1);
  } else if (kind === 1) { // cypress / pine
    k.cyl(0.12, 0.18, 0.8, 0, 0, 0, '#5e4030', 6);
    k.rock(0.8, 0, 1.5, 0, '#3f6e48', 1, 1.5, 1, 2, 1).rock(0.6, 0, 2.5, 0, '#4c7d4c', 1, 1.5, 1, 4, 1).rock(0.35, 0, 3.3, 0, '#5d8c50', 1, 1.6, 1, 5, 0);
  } else if (kind === 2) { // palm
    let p = [0, 0, 0];
    for (let i = 1; i <= 5; i++) { const q = [i * i * 0.03, i * 0.65, 0]; k.beam(p, q, 0.24 - i * 0.02, i % 2 ? '#8a6a4a' : '#7a5c40', true); p = q; }
    for (let i = 0; i < 7; i++) {
      k.push(p[0], p[1], p[2], i * 0.9, 0, 0.25 - (i % 2) * 0.4);
      k.cbox(0.9, 0.04, 0.4, 0.45, 0, 0, '#5f9a40', 0, 0, 0.2).cbox(0.9, 0.04, 0.3, 1.25, -0.12, 0, '#78ad48', 0, 0, -0.5);
      k.pop();
    }
  } else { // bush
    k.rock(0.6, 0, 0.3, 0, '#7c9444', 1.2, 0.8, 1, 1, 1).rock(0.45, 0.5, 0.25, 0.2, '#93a64c', 1, 0.8, 1, 3, 0).rock(0.4, -0.4, 0.2, -0.2, '#6c8a40', 1, 0.8, 1, 4, 0);
  }
  return k.build();
}

export function buildWorld(scene, site, q) {
  const root = new THREE.Group();
  scene.add(root);
  const r = rng(5);

  // Build plateau with an in-shader placement grid.
  const grid = { value: 0 }, cursor = { value: new THREE.Vector3() };
  const gm = new THREE.MeshStandardMaterial({ map: groundTexture(site, q.tex), roughness: 0.95, metalness: 0 });
  gm.onBeforeCompile = (sh) => {
    sh.uniforms.uGrid = grid; sh.uniforms.uCursor = cursor;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uGrid; uniform vec3 uCursor;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 c = vW.xz; vec2 w = fwidth(c); vec2 g = abs(fract(c-.5)-.5)/w;
        float l = 1.-min(min(g.x,g.y),1.);
        float near = 1.-smoothstep(3.,11.,distance(c,uCursor.xz));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.,.97,.9), l*uGrid*(.05+.28*near)); }`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), gm);
  ground.receiveShadow = true;
  root.add(ground);

  // Surrounding terrain.
  const ext = 230, seg = q.terrainSeg;
  const tg = new THREE.PlaneGeometry(ext, ext, seg, seg).rotateX(-Math.PI / 2).toNonIndexed();
  const p = tg.attributes.position, cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, outside(x, z) < 0 ? -0.05 : height(x, z));
  }
  tg.computeVertexNormals();
  const nrm = tg.attributes.normal, col = new THREE.Color();
  const grass = new THREE.Color('#7d8f4a'), grass2 = new THREE.Color('#a39c5a'), sand = new THREE.Color('#dcc59a'), dirt = new THREE.Color('#b99a72');
  const rockA = new THREE.Color('#b5704a'), rockB = new THREE.Color('#d39a68'), wet = new THREE.Color('#b89c70');
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const ny = nrm.getY(i), n = fbm(x * 0.12, z * 0.12), o = outside(x, z);
    col.copy(grass).lerp(grass2, sstep(0.35, 0.7, n));
    if (o < 5) col.lerp(dirt, 0.5 * (1 - sstep(0, 4, o + (n - 0.5) * 5)));
    if (y > 9) col.lerp(rockB, 0.35 * sstep(9, 20, y));
    const steep = sstep(0.86, 0.7, ny);
    const band = new THREE.Color().copy(rockA).lerp(rockB, 0.5 + 0.5 * Math.sin(y * 1.3 + n * 3));
    col.lerp(band, steep);
    if (y < -3.2) col.lerp(sand, sstep(-3.2, -5.2, y) * (1 - steep * 0.6));
    if (y < SEA + 0.4) col.lerp(wet, 0.7);
    col.multiplyScalar(0.94 + hash(x, z) * 0.1);
    for (let j = 0; j < 3; j++) col.toArray(cols, (i + j) * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  terrain.receiveShadow = true;
  root.add(terrain);

  // Sea with depth tint baked from the height field.
  const N = 128, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N - 0.5) * ext, z = ((j + 0.5) / N - 0.5) * ext;
    data[(j * N + i) * 4] = Math.max(0, Math.min(255, ((SEA - height(x, z)) / 5) * 255));
    data[(j * N + i) * 4 + 3] = 255;
  }
  const depthTex = new THREE.DataTexture(data, N, N);
  depthTex.magFilter = depthTex.minFilter = THREE.LinearFilter;
  depthTex.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uDepth: { value: null }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0.3) }, uSky: { value: new THREE.Color('#f3d2a8') }, uDim: { value: 1 } }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uDepth; uniform float uTime; uniform vec3 uSun; uniform vec3 uSky; uniform float uDim; varying vec3 vW;
      #include <fog_pars_fragment>
      float wv(vec2 p){ return sin(p.x*1.1+uTime*1.2+sin(p.y*.7)*1.5)*.5+sin(p.y*1.7-uTime*.9+p.x*.6)*.3+sin((p.x-p.y)*3.1+uTime*1.7)*.2; }
      void main(){
        vec2 uv = vW.xz/${ext}.+.5;
        float d = (uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?1.:texture2D(uDepth,uv).r;
        vec2 p=vW.xz*.55; p+=vec2(sin(p.y*.31+p.x*.17),sin(p.x*.27-p.y*.23))*2.5; float e=.35;
        float h=wv(p); vec3 n=normalize(vec3((h-wv(p+vec2(e,0.)))*.35,1.,(h-wv(p+vec2(0.,e)))*.35));
        float far=length(vW-cameraPosition); n=normalize(mix(n,vec3(0,1,0),.35+.65*smoothstep(40.,220.,far)));
        vec3 v=normalize(cameraPosition-vW);
        vec3 c=mix(vec3(.10,.62,.58),vec3(.02,.30,.42),smoothstep(.0,.6,d));
        c=mix(c,vec3(.015,.13,.27),smoothstep(.55,1.,d));
        float f=.04+.6*pow(1.-max(dot(n,v),0.),4.);
        c=mix(c,uSky,f*.7);
        c+=vec3(1.,.85,.6)*pow(max(dot(reflect(-v,n),uSun),0.),220.)*1.6;
        float foam=smoothstep(.16,.0,d+h*.04)*.8 + smoothstep(.03,.0,abs(d-.22-sin(uTime*.8+vW.x*.2)*.05))*.25;
        c=mix(c,vec3(1.),clamp(foam,0.,1.)*.75);
        gl_FragColor=vec4(c*uDim,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  sea.material.uniforms.uDepth.value = depthTex;
  sea.material.uniforms.uTime = shared.uTime;
  sea.position.y = SEA;
  root.add(sea);

  // Vegetation and boulders.
  const mat = surfaceMaterial(), swayMat = surfaceMaterial({ sway: true });
  const spotsFor = [[], [], [], []];
  const want = q.trees;
  for (let i = 0, tries = 0; i < want && tries < want * 12; tries++) {
    const x = (r() - 0.5) * 150, z = (r() - 0.5) * 150 - 10, o = outside(x, z);
    if (o < 2.5) continue;
    const y = height(x, z);
    if (y < SEA + 1.2) continue;
    const slope = Math.abs(height(x + 1, z) - y) + Math.abs(height(x, z + 1) - y);
    if (slope > 0.9) continue;
    if (fbm(x * 0.08 + 20, z * 0.08) < 0.42 && r() < 0.8) continue;
    // keep the southern foreground low so it never hides the factory
    let kind = y < -3 ? 2 : z < -HALF ? (r() < 0.6 ? 1 : 0) : r() < 0.5 ? 0 : 3;
    if (z > HALF - 4 && kind !== 2) kind = 3;
    if (r() < 0.25) kind = 3;
    spotsFor[kind].push([x, y - 0.1, z, 0.7 + r() * 0.7, r() * 6.28]);
    i++;
  }
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  spotsFor.forEach((list, kind) => {
    const im = new THREE.InstancedMesh(treeGeo(kind), swayMat, list.length);
    list.forEach(([x, y, z, s, a], i) => {
      im.setMatrixAt(i, m4.compose(ps.set(x, y, z), qt.setFromAxisAngle(up, a), sc.set(s, s, s)));
      im.setColorAt(i, col.setHSL(0.1 + r() * 0.1, 0.3, 0.75 + r() * 0.2).lerp(new THREE.Color(1, 1, 1), 0.6));
    });
    im.castShadow = q.shadows; im.receiveShadow = true;
    root.add(im);
  });

  const k = new Kit().matte();
  // Rock outcrops on the plateau.
  for (const b of site.rocks) {
    const X = b.x + b.w / 2 - HALF, Z = b.z + b.h / 2 - HALF;
    k.ao = 1.2;
    const n = 5 + b.w * b.h;
    for (let i = 0; i < n; i++) {
      const u = (r() - 0.5) * (b.w - 0.8), v = (r() - 0.5) * (b.h - 0.8), c = 1 - Math.min(1, Math.hypot(u / b.w, v / b.h) * 1.6);
      const s = 0.45 + c * 0.6 + r() * 0.2;
      k.rock(s, X + u, s * 0.5, Z + v, ['#b9784e', '#c98d5e', '#a86a48'][i % 3], 1.1, 0.9 + c * 1.1, 1, i, 1);
    }
    k.rock(0.5, X + b.w * 0.3, 0.3, Z + b.h * 0.35, '#7f9a48', 1.2, 0.7, 1, 2, 1);
  }
  k.ao = 0;
  // Sea stacks and rim boulders.
  for (let i = 0; i < 70; i++) {
    const x = (r() - 0.5) * 150, z = (r() - 0.5) * 150, o = outside(x, z);
    if (o < 2) continue;
    const y = height(x, z);
    if (y < SEA - 3) continue;
    const s = 0.5 + r() * 1.6;
    k.rock(s, x, y, z, r() < 0.5 ? '#b9784e' : '#c49272', 1.2, 0.8, 1, i, 1);
  }
  let i0 = 0;
  for (const [x, z, s, h] of [[-88, 24, 7, 18], [-96, 40, 4, 10], [92, -8, 8, 22], [80, 52, 5, 11], [100, 10, 4, 12], [-84, -40, 9, 24]]) {
    k.add(spire(i0++, h / s), '#ffffff', x, SEA - 2, z, s, s, s, 0, x);
  }
  // Survey fence posts around the plateau.
  for (let i = 0; i <= SIZE; i += 4) for (const [x, z] of [[i, 0], [i, SIZE], [0, i], [SIZE, i]]) {
    const corner = (i === 0 || i === SIZE);
    k.paint().box(0.14, corner ? 1.4 : 0.6, 0.14, x - HALF, 0, z - HALF, C.cream, 0);
    k.box(0.16, 0.18, 0.16, x - HALF, corner ? 1.1 : 0.36, z - HALF, C.orange, 0);
    if (corner) k.glow(2).ball(0.14, x - HALF, 1.5, z - HALF, '#ffb040', 1, 1, 1, 0);
    k.matte();
  }
  const deco = new THREE.Mesh(k.build(), mat);
  deco.castShadow = q.shadows; deco.receiveShadow = true;
  root.add(deco);

  // Distant islands.
  const ring = horizonRing();
  root.add(ring);

  return { root, grid, cursor, sea, ground, ring };
}

export function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: new THREE.Vector3(0.4, 0.4, 0.3).normalize() }, uTop: { value: new THREE.Color('#2f6fb8') },
      uMid: { value: new THREE.Color('#8cc0e0') }, uHor: { value: new THREE.Color('#f6d7ae') }, uSpace: { value: 0 }, uTime: shared.uTime },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform vec3 uSun,uTop,uMid,uHor; uniform float uSpace,uTime; varying vec3 vD;
      float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=h3(vec3(i,1.)),b=h3(vec3(i+vec2(1,0),1.)),c=h3(vec3(i+vec2(0,1),1.)),d=h3(vec3(i+vec2(1,1),1.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){
        vec3 d=normalize(vD); float y=max(d.y,0.);
        vec3 c=mix(uHor,uMid,smoothstep(0.,.22,y)); c=mix(c,uTop,smoothstep(.15,.75,y));
        float s=max(dot(d,uSun),0.);
        c+=vec3(1.,.7,.4)*(pow(s,8.)*.35+pow(s,64.)*.5)*(1.-uSpace*.7);
        if(uSpace<.99 && d.y>0.){
          vec2 uv=d.xz/(d.y+.12)*1.4+vec2(uTime*.01,0.);
          float n=n2(uv)*.5+n2(uv*2.3)*.3+n2(uv*5.1)*.2;
          float cl=smoothstep(.52,.8,n)*smoothstep(.02,.2,d.y);
          c=mix(c,mix(vec3(1.,.93,.85),vec3(1.),n),cl*.75*(1.-uSpace));
        }
        if(d.y<0.) c=mix(uHor,uHor*.8,smoothstep(0.,-.3,d.y));
        vec3 sp=vec3(.004,.006,.016);
        vec3 g=floor(d*260.); float st=h3(g);
        vec3 f=fract(d*260.)-.5;
        sp+=vec3(.9,.95,1.)*step(.9965,st)*smoothstep(.5,.0,length(f))*(1.+3.*h3(g+3.));
        float neb=n2(d.xy*3.+d.z*2.)*.6+n2(d.yz*7.)*.4;
        float band=exp(-pow(abs(d.y+d.x*.5-.25+(n2(d.xz*4.)-.5)*.3)*4.,2.));
        float fine=n2(d.xy*23.+d.z*11.)*.5+n2(d.zy*51.)*.5; sp+=vec3(.020,.024,.045)*band*(.3+neb)*(.5+fine);
        c=mix(c,sp,uSpace);
        c+=vec3(1.,.92,.8)*smoothstep(.9993,.9996,s)*6.;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
