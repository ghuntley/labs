// The gorge below Golgotha: sculpted cliffs and the falls at its head.
import * as THREE from './three.js';
import { Batch } from './build.js';
import { grove, density } from './nature.js';
import { U, quality } from './materials.js';
import { rng, hash, noise2, smooth, clamp } from '../../core/util.js';

const wall = z => 13 + Math.sin(z * 0.07) * 3;
// A rounded path around the foot of the cliffs. Returns [x, z, nx, nz] with n pointing outward.
const RC = 7, SIDE = 80, END = -30, CZ = END + RC, CX = wall(CZ) - RC;
const LEN = SIDE * 2 + Math.PI * RC + CX * 2;
function path(s) {
  const q = Math.PI * RC / 2;
  if (s < SIDE) { const z = CZ + SIDE - s; return [-wall(z), z, -1, 0]; }
  s -= SIDE;
  if (s < q) { const a = s / RC, c = Math.cos(a), n = Math.sin(a); return [-CX - c * RC, CZ - n * RC, -c, -n]; }
  s -= q;
  if (s < CX * 2) return [-CX + s, END, 0, -1];
  s -= CX * 2;
  if (s < q) { const a = s / RC, c = Math.cos(a), n = Math.sin(a); return [CX + n * RC, CZ - c * RC, n, -c]; }
  s -= q; const z = CZ + s; return [wall(z), z, 1, 0];
}
const MID = LEN / 2;

// How far the terrain must stay back so that the sculpted face covers it.
export const gorgeBack = 5; // metres

export function cliffs(S, gold) {
  const q = quality(), lite = !!q.lite, n = noise2(hash('gorge' + S.seed)), r = rng(hash('cliffs' + S.seed));
  const step = lite ? 2.2 : q.tex <= 256 ? 1.5 : 1.0, ns = Math.round(LEN / step), ny = lite ? 14 : q.tex <= 256 ? 22 : 32;
  const fallW = gold ? 2.6 : 5.5, lip = gold ? 14 : 25;
  const top = s => {
    const d = Math.abs(s - MID), base = 31 + (n.fbm(s * 0.06, 3.3, 3) - 0.5) * 16;
    return gold ? base : lip + (base - lip) * smooth((d - fallW + 1) / 5);
  };
  // outward distance of the face from the path
  const face = (s, y) => {
    const d = Math.abs(s - MID), near = smooth((d - fallW) / 6);
    const lean = 0.6 + y * 0.16;
    const buttress = (n.fbm(s * 0.09 + 11, y * 0.05, 3) - 0.5) * 7;
    const strata = y * 0.28 + n(s * 0.08, 7) * 3, f = strata - Math.floor(strata);
    const ledge = (smooth(f / 0.25) - f) * 1.6;
    const joint = Math.abs(n(s * 0.35, y * 0.06 + 4) - 0.5) * 3;
    const rough = (n.fbm(s * 0.4, y * 0.4, 3) - 0.5) * 1.8;
    let e = lean + (buttress + ledge + joint + rough) * (0.25 + 0.75 * near) * (0.35 + 0.65 * smooth(y / 6));
    if (gold) { // the bore the gold pours from
      const h = Math.hypot(d, Math.max(0, y - lip - 1.5) + Math.max(0, lip - 1 - y) * 1.5);
      e += (1 - smooth((h - 2.4) / 1.2)) * 6;
    }
    e += (1 - smooth(Math.min(s, LEN - s) / 12)) * 10; // tuck the open ends into the hillside
    return Math.max(e, y < 5 ? 0.4 : -1.5);
  };
  S.solidAt = (x, z) => Math.max(S.height(x, z), (Math.max(Math.abs(x) - wall(z), -z - END) - 0.5) * 5);
  const at = (s, y, e = face(s, y)) => { const [x, z, nx, nz] = path(clamp(s, 0, LEN)); return [x + nx * e, y, z + nz * e]; };

  const pos = [], uv = [], col = [], idx = [], E = new Float32Array((ns + 1) * (ny + 3)), rows = ny + 3;
  for (let i = 0; i <= ns; i++) {
    const s = i / ns * LEN, T = top(s);
    for (let j = 0; j < rows; j++) {
      let y, e;
      if (j <= ny) { y = -1.5 + (T + 1.5) * j / ny; e = face(s, y); }
      else { y = T + (j - ny) * 0.8 + 0.5; e = face(s, T) + (j - ny) * 5 + 1; }
      E[i * rows + j] = e;
      pos.push(...at(s, y, e)); uv.push(s / 7, -(y + Math.max(0, j - ny) * 5) / 7);
    }
  }
  for (let i = 0; i <= ns; i++) for (let j = 0; j < rows; j++) {
    const s = i / ns * LEN, o = i * rows + j, y = pos[o * 3 + 1];
    // crevices sit deeper than their neighbours
    let avg = 0, c = 0;
    for (const [a, b] of [[-3, 0], [3, 0], [0, -2], [0, 2], [-1, -1], [1, 1]]) { const ii = clamp(i + a, 0, ns), jj = clamp(j + b, 0, ny); avg += E[ii * rows + jj]; c++; }
    const ao = j > ny ? 1 : clamp(1 - (E[o] - avg / c) * 0.45, 0.35, 1.25);
    const up = j > 0 && j <= ny ? clamp((E[o] - E[o - 1]) / ((top(s) + 1.5) / ny), 0, 2) : j > ny ? 2 : 0;
    const d = Math.abs(s - MID), wet = 1 - smooth((d - fallW) / 7);
    const moss = clamp((up * 0.8 + (n.fbm(s * 0.12, y * 0.12, 3) - 0.45) * 3 + smooth((y - 18) / 14) * 0.5) * (1 - wet * 0.6), 0, 1) * (gold ? 0.6 : 1);
    const k = ao * (1 - wet * (gold ? 0.3 : 0.45)) * (0.7 + 0.3 * smooth(y / 4));
    const rock = gold ? [1.05, 0.95, 0.9] : [0.95, 0.98, 1], green = [0.5, 0.85, 0.32];
    const glow = gold ? (1 - smooth((d - 2) / 9)) * (1 - smooth((y - lip) / 8)) : 0;
    col.push(...rock.map((v, ch) => (v + (green[ch] - v) * moss) * k * (1 + glow * [1.6, 0.7, 0.1][ch])));
    if (i < ns && j < rows - 1) idx.push(o, o + rows, o + 1, o + 1, o + rows, o + rows + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const b = new Batch({ ground: S.height });
  b.add(g, ['cliff', { color: 0xc8c8c0, desat: 0.75, alb: 0.13, grime: 0.35 }], { uv: 'keep', rep: [1, 1] });
  for (const grp of b.groups.values()) grp.c = col;
  S.add(b.build({ shadow: !lite }));

  // growth on the ledges and along the rim
  const ferns = [], bushes = [], trees = [], rocks = [];
  const spot = () => { for (let t = 0; t < 8; t++) { const s = r.range(25, LEN - 25), y = r.range(3, top(s) - 2); if (Math.abs(s - MID) < fallW + 3) continue; if (face(s, y + 1) - face(s, y - 1) > 1.1) return at(s, y - 0.2, face(s, y) + 0.1); } return null; };
  for (let i = 0; i < density(gold ? 50 : 110); i++) { const p = spot(); if (p) (i % 3 ? ferns : bushes).push({ x: p[0], y: p[1], z: p[2], s: i % 3 ? r.range(2, 3.5) : r.range(1.2, 2.4), ry: r() * 6.28 }); }
  for (let i = 0; i < density(70); i++) {
    const s = r.range(10, LEN - 10); if (!gold && Math.abs(s - MID) < fallW + 2) continue;
    const T = top(s), p = at(s, T + 0.6, face(s, T) + r.range(1.5, 8));
    (i % 2 ? bushes : trees).push({ x: p[0], y: p[1], z: p[2], s: i % 2 ? r.range(2.5, 4.5) : r.range(0.8, 1.3), ry: r() * 6.28 });
  }
  // fallen blocks along the foot
  for (let i = 0; i < (lite ? 10 : 26); i++) {
    const s = r.range(40, LEN - 40); if (Math.abs(s - MID) < fallW + 1) continue;
    const p = at(s, 0, r.range(-1.2, 0.5)), k = r.range(1.2, 3.2);
    rocks.push({ x: p[0], y: S.height(p[0], p[2]) - 0.4 * k, z: p[2], s: k, ry: r() * 6.28 });
  }
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) rocks.push({ x: sd * (fallW + 1 + i * 1.6) , y: -0.8, z: END + r.range(0.5, 3.5), s: r.range(1.5, 2.8), ry: r() * 6.28 });
  S.add(grove('fern', ferns, { shadow: false })); S.add(grove('bush', bushes, { shadow: false })); S.add(grove('under', trees, { shadow: false }));
  for (const k of rocks) S.b.put('rock', k.x, k.y, k.z, k.ry, k.s, { tint: gold ? 0x6a6058 : 0x5c6258 });
  return { lip, z: END + face(MID, gold ? lip - 4 : lip), w: fallW * 2 };
}

// Several sheets of falling water, or of molten gold, with churn at the foot.
export function falls(S, x, z, w, h, gold, reach = 4) {
  const lite = !!quality().lite, k = lite ? 0.6 : 1;
  const mk = (layer, ww, off, alpha) => {
    const g = new THREE.PlaneGeometry(1, 1, lite ? 6 : 16, lite ? 12 : 32), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, t = 0.5 - p.getY(i), spread = gold ? 0.9 + 0.15 * t : 0.85 + 0.35 * t;
      p.setXYZ(i, x + u * ww / 2 * spread, h * (1 - t) - 0.6, z + off + Math.sqrt(t) * reach + (1 - u * u) * ww * 0.12);
    }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: gold ? { GOLD: 1 } : {},
      uniforms: { uTime: U.uTime, uNoise: U.uNoise, uF: { value: new THREE.Vector4(ww, h, layer, alpha * k) } },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uTime; uniform vec4 uF; uniform sampler2D uNoise; varying vec2 vU;
      void main(){
        float t = 1.0 - vU.y, fall = sqrt(t + 0.04) * sqrt(uF.y) * 0.5, X = vU.x * uF.x * 0.12 + uF.z * 0.37;
        float sp = ${gold ? '0.22' : '0.55'};
        float a = texture2D(uNoise, vec2(X, fall * 0.35 - uTime * sp)).r;
        float b = texture2D(uNoise, vec2(X * 2.7 + 0.3, fall * 0.8 - uTime * sp * 1.9)).g;
        float c = texture2D(uNoise, vec2(X * 5.0, fall * 1.6 - uTime * sp * 3.0)).b;
        float strand = texture2D(uNoise, vec2(X * 1.6 + 0.7, 0.3 + uTime * 0.01)).g;
        float edge = min(vU.x, 1.0 - vU.x), body = a * 0.45 + b * 0.35 + c * 0.2;
        #ifdef GOLD
        float e = smoothstep(0.08, 0.2, edge + (a - 0.5) * 0.2 + (b - 0.5) * 0.08) * smoothstep(0.0, 0.02, t);
        float core = smoothstep(0.05, 0.45, edge);
        float hot = clamp(smoothstep(0.35, 0.7, body) * 0.6 + core * 0.5 - t * 0.15, 0.0, 1.0);
        vec3 col = mix(vec3(0.9, 0.2, 0.01), vec3(3.6, 1.5, 0.25), hot * hot);
        gl_FragColor = vec4(col * uF.w, e);
        #else
        float e = smoothstep(0.0, 0.3, edge - (1.0 - a) * 0.12 - (1.0 - b) * 0.08) * smoothstep(0.0, 0.04, t);
        float dens = smoothstep(0.38, 0.68, body + (strand - 0.5) * 0.7 + t * 0.1);
        vec3 col = mix(vec3(0.16, 0.22, 0.22), vec3(0.85, 0.9, 0.9), dens) * (0.75 + 0.5 * c);
        gl_FragColor = vec4(col, e * clamp(0.2 + dens * 0.8, 0.0, 0.92) * uF.w);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const mesh = S.add(new THREE.Mesh(g, m)); mesh.userData.own = true; mesh.renderOrder = 3 + layer;
  };
  mk(0, w, 0, 1);
  if (!lite && !gold) { mk(1, w * 0.8, 0.5, 0.6); mk(2, w * 1.3, 1.1, 0.3); }
  // churn spreading over the pool
  const R = w * 1.3, g = new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2).translate(x, -0.15, z + reach + 0.5);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: gold ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vU;
    void main(){ float r = length(vU * vec2(0.8, 1.0)); vec2 d = vU / max(length(vU), 1e-3);
      float n = texture2D(uNoise, vU * 1.2 - d * uTime * 0.12).g * 0.6 + texture2D(uNoise, vU * 2.5 + vec2(0.0, uTime * 0.2)).r * 0.4;
      float f = (1.0 - smoothstep(0.1, 1.0, r + (n - 0.5) * 0.6));
      ${gold ? 'gl_FragColor = vec4(vec3(1.4, 0.5, 0.08) * f * (0.4 + n), 1.0);' : 'gl_FragColor = vec4(vec3(0.8, 0.85, 0.85), clamp(f * smoothstep(0.25, 0.6, n + f * 0.3), 0.0, 0.9));'}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = S.add(new THREE.Mesh(g, m)); mesh.userData.own = true; mesh.renderOrder = 2;
  if (gold) {
    // the glowing throat of the bore
    const glow = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNoise: U.uNoise },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; void main(){ float r=length(vU); float n=texture2D(uNoise,vU*0.6+vec2(0.,-uTime*0.1)).r;
        vec3 c=mix(vec3(3.5,1.3,0.2),vec3(0.12,0.03,0.01),smoothstep(0.0,0.85,r+(n-0.5)*0.3+vU.y*0.3)); gl_FragColor=vec4(c,1.0-smoothstep(0.75,1.0,r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` }));
    glow.position.set(x, h + 1.2, z - 3.5); glow.scale.set(1, 0.8, 1); glow.userData.own = true; glow.renderOrder = 2; S.add(glow);
  }
}
