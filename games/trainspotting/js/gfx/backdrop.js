// Scenery outside the windows of an interior, lit independently of the room.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { G, avgColor, colorSize, SURF } from './materials.js';
import { buildTrees, rng } from './flora.js';
import { META } from './meta.js';

// Surface kinds understood by the shader.
const PLAIN = 0, WALL = 1, ROOF = 2, GROUND = 3, HILL = 4, SEA = 5, STONE = 6;

const FRAG = `uniform sampler2D tWall, tRoof, tGround, uNoise; uniform vec3 uHaze, uAvgW, uAvgR, uAvgG, uSun; uniform float uK, uNight, uTime;
varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec3 vU;
vec3 detail(sampler2D t, vec2 uv, vec3 avg){ vec3 c = texture2D(t, uv).rgb; vec3 w = vec3(0.3, 0.6, 0.1); return vec3(clamp(dot(c, w) / max(dot(avg, w), 0.01), 0.3, 2.2)); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float kind = floor(vU.z + 0.5); vec2 uv = vU.xy; vec3 c = vC;
  float dist = length(vW - cameraPosition);
  float n1 = texture2D(uNoise, vW.xz * 0.013 + vW.y * 0.02).r, n2 = texture2D(uNoise, uv * 0.11 + vW.zx * 0.05).g;
  vec3 glow = vec3(0.0);
  if (kind == 1.0 || kind == 7.0) {
    c *= mix(vec3(1.0), detail(tWall, uv / 3.0, uAvgW), 0.8) * (0.85 + 0.3 * n2);
    c *= 0.7 + 0.3 * smoothstep(0.0, 4.0, uv.y);
    if (kind == 1.0) {
      vec2 cell = vec2(2.6, 3.2), id = floor(uv / cell), f = fract(uv / cell);
      float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.28, f.y) * step(f.y, 0.82);
      float frame = step(0.27, f.x) * step(f.x, 0.73) * step(0.25, f.y) * step(f.y, 0.85);
      float bars = max(step(abs(f.x - 0.5), 0.012), step(abs(f.y - 0.55), 0.012));
      float r = h21(id + floor(vW.xz * 0.05));
      float fade = 1.0 - smoothstep(120.0, 320.0, dist);
      vec3 glass = mix(vec3(0.03, 0.035, 0.045), uHaze / max(uK, 0.05) * 0.25, f.y * 0.6 * r);
      c = mix(c, mix(vec3(0.75, 0.72, 0.66), glass, win * (1.0 - bars)), frame * fade);
      c = mix(c, c * 0.8, (1.0 - fade) * 0.5);
      if (uNight > 0.5 && r > 0.82) glow = vec3(1.0, 0.6, 0.28) * 0.9 * win * (1.0 - bars) * (0.4 + 0.6 * fade);
    }
  } else if (kind == 2.0) c *= mix(vec3(1.0), detail(tRoof, uv / 3.0, uAvgR), 0.8) * (0.8 + 0.4 * n2);
  else if (kind == 3.0) c *= mix(vec3(1.0), detail(tGround, vW.xz / 4.0, uAvgG), 0.7) * (0.7 + 0.6 * n1);
  else if (kind == 4.0) { float m = texture2D(uNoise, vec2(uv.x * 0.02, uv.y * 0.05)).b; c *= 0.65 + 0.7 * m * (0.6 + n1); }
  else if (kind == 5.0) { float w = texture2D(uNoise, vW.xz * vec2(0.02, 0.12) + uTime * 0.01).r; c = mix(c, uHaze / max(uK, 0.05), 0.35 + 0.3 * w); }
  float lit = 0.55 + 0.6 * max(dot(normalize(vN), uSun), 0.0);
  vec3 o = c * uK * lit + glow;
  o = mix(o, uHaze, min(0.88, 1.0 - exp(-dist / (kind == 4.0 ? 420.0 : 520.0))));
  gl_FragColor = vec4(o, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export async function buildBackdrop(view, d, opts) {
  const L = view.look, night = !!L.night || view.lookName === 'dusk';
  const info = META.sky[L.sky];
  const k = night ? 0.05 : (0.4 + L.sunI * 0.3) * 0.95;
  const haze = new THREE.Color(...(L.night ? [0.02, 0.028, 0.045] : info.hor.map(c => c * L.skyI)));
  const R = rng(d.name.length * 31);
  const season = opts.season || d.season || opts.out || (view.lookName === 'winter' ? 'winter' : 'summer');
  const v = d.view, y0 = d.viewY ?? (v === 'oxford' ? -11 : v === 'upper' ? -4 : -0.3);
  const pos = [], col = [], nor = [], uvs = [], C = new THREE.Color(), A = new THREE.Vector3(), B = new THREE.Vector3();
  const quad = (a, b, c, e, color, kind = PLAIN, w = 1, h = 1, u0 = 0) => {
    C.set(color); A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(e[0] - a[0], e[1] - a[1], e[2] - a[2]); A.cross(B).normalize();
    const P = [[a, u0, 0], [b, u0 + w, 0], [c, u0 + w, h], [e, u0, h]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i][0]); col.push(C.r, C.g, C.b); nor.push(A.x, A.y, A.z); uvs.push(P[i][1], P[i][2], kind); }
  };
  const box = (x, y, z, w, h, dd, color, kind = WALL, top = '#55524e') => {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - dd / 2, z1 = z + dd / 2, y1 = y + h, u = Math.floor(R() * 20) * 2.6;
    // whole bays per face
    const W = kind === WALL ? Math.max(1, Math.round(w / 2.6)) * 2.6 : w, D = kind === WALL ? Math.max(1, Math.round(dd / 2.6)) * 2.6 : dd, H = kind === WALL ? Math.max(1, Math.round(h / 3.2)) * 3.2 : h;
    quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], color, kind, W, H, u); quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], color, kind, W, H, u + 5.2);
    quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], color, kind, D, H, u + 13); quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], color, kind, D, H, u + 26);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, PLAIN);
  };
  const roof = (x, y, z, w, h, dd, color, wall) => {
    const x0 = x - w / 2 - 0.2, x1 = x + w / 2 + 0.2, s = Math.hypot(h, dd / 2);
    quad([x0, y, z + dd / 2 + 0.2], [x1, y, z + dd / 2 + 0.2], [x1, y + h, z], [x0, y + h, z], color, ROOF, w, s);
    quad([x1, y, z - dd / 2 - 0.2], [x0, y, z - dd / 2 - 0.2], [x0, y + h, z], [x1, y + h, z], color, ROOF, w, s);
    quad([x + w / 2, y, z + dd / 2], [x + w / 2, y, z - dd / 2], [x + w / 2, y + h, z], [x + w / 2, y + h, z], wall, STONE, dd, h);
    quad([x - w / 2, y, z - dd / 2], [x - w / 2, y, z + dd / 2], [x - w / 2, y + h, z], [x - w / 2, y + h, z], wall, STONE, dd, h);
  };
  const spire = (x, y, z, r, h, color, r1 = 0.01) => { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283, P = (t, q, yy) => [x + Math.cos(t) * q, yy, z + Math.sin(t) * q]; quad(P(b, r, y), P(a, r, y), P(a, r1, y + h), P(b, r1, y + h), color, STONE, r, h); } };
  const house = (x, z, w, h, dd, wall, top) => {
    box(x, y0, z, w, h, dd, wall); const rh = dd * 0.36; roof(x, y0 + h, z, w, rh, dd, top, wall);
    box(x + w * 0.42, y0 + h, z, 0.9, rh + 1.3, 1.6, '#7a5040', STONE);
    box(x + w * 0.42, y0 + h + rh + 1.3, z - 0.4, 0.3, 0.5, 0.3, '#a06040', STONE); box(x + w * 0.42, y0 + h + rh + 1.3, z + 0.4, 0.3, 0.5, 0.3, '#a06040', STONE);
  };
  const hills = (r, amp, color) => { const n = 96, f = t => amp * (1 + 0.6 * Math.sin(t * 3 + 1) + 0.25 * Math.sin(t * 11) + 0.08 * Math.sin(t * 37)); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, s = r * 6.2832 / n; quad([Math.cos(b) * r, y0 - 5, Math.sin(b) * r], [Math.cos(a) * r, y0 - 5, Math.sin(a) * r], [Math.cos(a) * r, y0 + f(a), Math.sin(a) * r], [Math.cos(b) * r, y0 + f(b), Math.sin(b) * r], color, HILL, s, amp, i * s); } };
  const flat = (x0, z0, x1, z1, y, color, kind = GROUND) => quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, kind);

  const trees = [], town = v === 'street' || v === 'oxford' || v === 'upper';
  const green = season === 'autumn' ? '#5e5a2c' : season === 'winter' ? '#4c5234' : '#4a5a30', wood = season === 'autumn' ? '#5a4428' : season === 'winter' ? '#4a4440' : '#34462a';
  flat(-700, -700, 700, 700, y0, v === 'sea' ? '#7a7264' : town ? '#55524c' : green);
  const stone = ['#b8a888', '#a89878', '#c0b49a', '#8a5a48', '#b0a48c'], pick = a => a[(R() * a.length) | 0];
  const tree = (kind, x, z, s = 1) => trees.push([kind, x, y0, z, s, R() * 6]);

  if (v === 'street' || v === 'upper' || v === 'suburb') {
    const sub = v === 'suburb';
    for (const sg of [-1, 1]) {
      if (v === 'upper' && sg < 0) continue;
      for (let x = -70; x < 70; x += sub ? 13 : 6.5) {
        const z = sg * (sub ? 26 : 20), h = sub ? 6.2 : 9.6 + (R() < 0.5 ? 3.2 : 0);
        house(x, z, sub ? 9 : 6.5, h, 8, sub ? pick(['#8a5444', '#b8ac98', '#94604c']) : pick(stone), sub ? '#6a4438' : '#4a4c52');
        if (sub) { tree('hedge', x - 1.5, z - sg * 7.5, 0.9); tree('hedge', x + 1.5, z - sg * 7.5, 0.9); if (R() < 0.6) tree(R() < 0.5 ? 'birch' : 'rowan', x + 6.5, z - sg * 6, 0.9); }
      }
      if (sub) flat(-200, sg * 14 - 4, 200, sg * 14 + 4, y0 + 0.03, '#4a4846');
    }
    if (v === 'upper') {
      for (let i = 0; i < 26; i++) tree(['sycamore', 'birch', 'oak', 'ash'][i % 4], (R() - 0.5) * 110, -16 - R() * 45, 0.8 + R() * 0.4);
      for (let x = -90; x < 90; x += 9) house(x, -70 - R() * 6, 9, 11, 9, pick(stone), '#4a4c52');
      flat(-200, -12, 200, -4, y0 + 0.03, green);
    }
    if (sub) for (let i = 0; i < 24; i++) tree(i % 2 ? 'oak' : 'ash', (R() - 0.5) * 160, (i % 4 < 2 ? -1 : 1) * (40 + R() * 30), 1 + R() * 0.4);
    hills(320, 18, wood);
  } else if (v === 'oxford') {
    for (let gz = -12; gz <= 12; gz++) for (let gx = -12; gx <= 12; gx++) {
      const x = gx * 20 + (R() - 0.5) * 6, z = gz * 16 + (R() - 0.5) * 4, r = Math.hypot(x, z);
      if (r < 22 || r > 230 || (Math.abs(x + 18) < 12 && Math.abs(z + 70) < 12)) continue;
      if (R() < 0.18) { tree(R() < 0.5 ? 'far' : 'sycamore', x, z, 0.8 + R() * 0.4); continue; }
      house(x, z, 12 + R() * 6, 6.5 + R() * 5, 8, pick(stone), R() < 0.6 ? '#4c5058' : '#6e4a3c');
    }
    // the campanile of St Barnabas, with Wytham Wood beyond
    box(-18, y0, -70, 5.5, 30, 5.5, '#b8a888', STONE); box(-18, y0 + 24, -70, 5.7, 4, 5.7, '#3a342c', STONE); box(-18, y0 + 30, -70, 6.2, 0.8, 6.2, '#c0b090', STONE); spire(-18, y0 + 30.8, -70, 3.8, 5, '#6a5a50');
    for (let i = 0; i < 7; i++) { const a = R() * 6.283, r = 110 + R() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r; box(x, y0, z, 7, 26, 7, '#b8a888', STONE); spire(x, y0 + 26, z, 3.8, 18, '#b0a080'); }
    box(90, y0, 120, 20, 18, 20, '#b8a888', STONE); spire(90, y0 + 18, 120, 11, 8, '#6a7078', 8); spire(90, y0 + 26, 120, 8, 8, '#6a7078', 2); spire(90, y0 + 34, 120, 2, 7, '#b8a888', 0.5);
    hills(380, 32, wood);
  } else if (v === 'sea') {
    flat(-700, -700, 700, -22, y0 + 0.05, '#4e5c62', SEA); flat(-700, 22, 700, 700, y0 + 0.05, '#4e5c62', SEA);
  } else {
    const kinds = ['oak', 'beech', 'ash', 'sycamore'], near = v === 'wood' ? 11 : v === 'park' ? 28 : 18;
    for (let i = 0; i < (v === 'wood' ? 60 : 40); i++) { const a = R() * 6.283, r = near + R() * (v === 'park' ? 90 : 45); tree(kinds[i % 4], Math.cos(a) * r, Math.sin(a) * r, 0.8 + R() * 0.5); }
    for (let i = 0; i < 50; i++) { const a = i / 50 * 6.283 + R() * 0.1, r = 110 + R() * 60; tree('far', Math.cos(a) * r, Math.sin(a) * r, 1 + R() * 0.6); }
    if (v === 'garden') for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; if (i % 5 < 3) tree(i % 2 ? 'bramble' : 'bush', Math.cos(a) * (12 + R() * 3), Math.sin(a) * (12 + R() * 3), 1.1 + R() * 0.5); }
    hills(300, 16, wood);
  }

  const gt = v === 'sea' ? 'shingle' : town ? 'asphalt' : 'grass';
  const [tW, tR, tG] = await Promise.all(['ashlar', 'slate', gt].map(t => tex(`tex/${t}.webp`, { repeat: true, max: colorSize(SURF[t]) })));
  const avg = t => ({ value: new THREE.Color(...avgColor(t)).multiplyScalar(1) });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uvs, 3));
  const sun = new THREE.Vector3(view.sunDir.x, Math.max(0.35, view.sunDir.y), view.sunDir.z).normalize();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false,
    uniforms: { tWall: { value: tW }, tRoof: { value: tR }, tGround: { value: tG }, uNoise: G.uNoise, uTime: G.uTime, uHaze: { value: haze }, uAvgW: avg('ashlar'), uAvgR: avg('slate'), uAvgG: avg(gt), uSun: { value: sun }, uK: { value: k }, uNight: { value: night ? 1 : 0 } },
    vertexShader: 'attribute vec3 color; attribute vec3 aU; varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec3 vU; void main(){ vW = position; vC = color; vN = normal; vU = aU; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAG }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; view.world.add(m);
  const haze0 = haze.clone(), leaves = [];

  if (trees.length) {
    const f = await buildTrees(view, { trees, bounds: [0, 0, 0, 0] }, { season });
    const mats = new Map();
    f.grp.traverse(o => {
      if (!o.isInstancedMesh) return;
      o.castShadow = o.receiveShadow = false; const src = o.material;
      if (!mats.has(src)) {
        const bm = new THREE.MeshBasicMaterial({ map: src.map, alphaTest: src.alphaTest, side: THREE.DoubleSide, vertexColors: true, color: new THREE.Color(k * 1.15, k * 1.1, k * 1.05), fog: false });
        bm.onBeforeCompile = s => {
          s.uniforms.uHaze = { value: haze };
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bake; varying float vD;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.45 + 0.75 * bake.x;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHaze; varying float vD;')
            .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + clamp(vD / 60.0, 0.0, 1.5);\n#include <alphatest_fragment>')
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHaze, min(0.85, 1.0 - exp(-vD / 520.0)));\n#include <opaque_fragment>');
        };
        bm.customProgramCacheKey = () => 'backdrop-tree';
        mats.set(src, bm); leaves.push(bm);
      }
      o.material = mats.get(src); o.userData.ownMat = true; o.userData.own = true; o.userData.keepGeo = true;
    });
  }
  // Scales the brightness of the view outside.
  return gain => { m.material.uniforms.uK.value = k * gain; haze.copy(haze0).multiplyScalar(gain); for (const b of leaves) b.color.setRGB(k * 1.15 * gain, k * 1.1 * gain, k * 1.05 * gain); };
}
