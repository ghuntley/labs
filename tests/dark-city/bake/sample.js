// Reads what each triangle of a mesh really looks like by drawing it with its own material into
// a private cell of an offscreen sheet. Whatever the shader does to colour, emission, cut-outs and
// vertex positions is captured, so no material has to be understood by hand.

const MAIN = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
export const SHEET = 2048;

const VHEAD = `
attribute vec4 capSlot;   // cell, corner x, corner y, cells per instance
uniform vec2 uCap;        // cell size, mode
varying vec3 vCapW;
`;
const VTAIL = `
{
  vec4 cw = vec4(transformed, 1.0);
  float cell = capSlot.x, cs = uCap.x;
  #ifdef USE_INSTANCING
  cw = instanceMatrix * cw; cell += float(gl_InstanceID) * capSlot.w;
  #endif
  cw = modelMatrix * cw;
  vCapW = cw.xyz;
  float per = floor(${SHEET}.0 / cs);
  vec2 o = vec2(mod(cell, per), floor(cell / per)) * cs;
  gl_Position = vec4((o + capSlot.yz * cs) / ${SHEET}.0 * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const isLit = m => !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);

function depth(s) {
  s = s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  let d = 0; for (const c of s) { if (c === '{') d++; else if (c === '}') d--; } return d;
}

// Rewrites a finished shader so that it reports surface values.
function patch(sh, m, U, solid) {
  Object.assign(sh.uniforms, U);
  let v = sh.vertexShader, f = sh.fragmentShader;
  if (!(/#include <begin_vertex>/.test(v) || /vec3\s+transformed\s*=/.test(v)) || !MAIN.test(v) || !MAIN.test(f)) return false;
  const end = v.lastIndexOf('}');
  v = (v.slice(0, end) + VTAIL + v.slice(end)).replace(MAIN, s => VHEAD + s);
  const head = 'varying vec3 vCapW; uniform vec2 uCap;\n';
  let cut = -1, alb, emi, met = '0.0';
  if (isLit(m)) {
    for (const re of [/IncidentLight\s+directLight\s*;/, /#include <lights_fragment_begin>/, /vec3\s+totalDiffuse\s*=/, /vec3\s+outgoingLight\s*=/]) { const r = re.exec(f); if (r) { cut = r.index; break; } }
    alb = 'diffuseColor.rgb'; emi = 'totalEmissiveRadiance'; if (m.isMeshStandardMaterial) met = 'metalnessFactor';
  } else if (m.isMeshBasicMaterial) {
    const r = /vec3\s+outgoingLight\s*=[^;]*;/.exec(f); if (r) cut = r.index + r[0].length;
    alb = 'vec3(0.0)'; emi = 'outgoingLight';
  }
  if (cut < 0) return false;
  let body = f.slice(0, cut); const open = depth(body.slice(body.search(MAIN)));
  // relief that clips silhouettes would eat whole triangles seen this way
  body = body.replace(/(exits[^;{}]*|room\.w\)\)[^;{}]*)\) discard;/g, '$1);');
  if (solid) body = body.replace(/\bdiscard\s*;/g, ';');
  f = body + `
    gl_FragColor = uCap.y < 0.5 ? vec4(max(${alb}, 0.0), 1.0 + clamp(diffuseColor.a, 0.0, 1.0)) : vec4(max(${emi}, 0.0), ${met});
    return;
  ` + '}'.repeat(Math.max(1, open));
  f = f.replace(MAIN, s => `${head}${s}\nif (uCap.y > 1.5) { gl_FragColor = vec4(vCapW, 1.0); return; }\n`);
  sh.vertexShader = v; sh.fragmentShader = f;
  return true;
}

// Copies of every attribute as plain floats.
function attrs(g) {
  const out = [];
  for (const k in g.attributes) {
    const a = g.attributes[k]; if (a.isInstancedBufferAttribute || k === 'capSlot') continue;
    const n = a.itemSize, d = new Float32Array(a.count * n);
    if (!a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array) d.set(a.array.subarray(0, d.length));
    else for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) d[i * n + c] = a.getComponent(i, c);
    out.push({ k, n, d });
  }
  return out;
}

// Splits triangles until no edge is longer than `maxEdge`. Returns non-indexed attributes and world positions.
export function soup(g, M, maxEdge, limit = 60000, group = null) {
  const A = attrs(g), P = A.find(a => a.k === 'position').d, e = M.elements;
  const I = g.index ? g.index.array : null, total = I ? I.length : P.length / 3;
  let s0 = Math.max(g.drawRange.start, group ? group.start : 0), s1 = Math.min(total, g.drawRange.start + g.drawRange.count, group ? group.start + group.count : total);
  const stride = A.reduce((s, a) => s + a.n, 0); let off = 0, po = 0;
  for (const a of A) { a.o = off; if (a.k === 'position') po = off; off += a.n; }
  const sc = M.getMaxScaleOnAxis();
  let cap = Math.max(1024, (s1 - s0) * 1.5 | 0), buf = new Float32Array(cap * stride), nv = 0;
  const vert = i => { const v = new Float32Array(stride); for (const a of A) for (let c = 0; c < a.n; c++) v[a.o + c] = a.d[i * a.n + c]; return v; };
  const mid = (a, b) => { const v = new Float32Array(stride); for (let c = 0; c < stride; c++) v[c] = (a[c] + b[c]) * 0.5; return v; };
  const d2 = (a, b) => (a[po] - b[po]) ** 2 + (a[po + 1] - b[po + 1]) ** 2 + (a[po + 2] - b[po + 2]) ** 2;
  const lim = (maxEdge / sc) ** 2;
  const emit = (a, b, c) => {
    if (nv + 3 > cap) { cap *= 2; const nb = new Float32Array(cap * stride); nb.set(buf); buf = nb; }
    buf.set(a, nv * stride); buf.set(b, (nv + 1) * stride); buf.set(c, (nv + 2) * stride); nv += 3;
  };
  const split = (a, b, c, lvl) => {
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), m = Math.max(ab, bc, ca);
    if (m <= lim || lvl > 14 || nv / 3 > limit) return emit(a, b, c);
    if (m === ab) { const q = mid(a, b); split(a, q, c, lvl + 1); split(q, b, c, lvl + 1); }
    else if (m === bc) { const q = mid(b, c); split(a, b, q, lvl + 1); split(a, q, c, lvl + 1); }
    else { const q = mid(c, a); split(a, b, q, lvl + 1); split(q, b, c, lvl + 1); }
  };
  // fast path for the many small triangles
  const raw = i => { for (const a of A) for (let c = 0; c < a.n; c++) buf[nv * stride + a.o + c] = a.d[i * a.n + c]; nv++; };
  const r2 = (i, j) => (P[i * 3] - P[j * 3]) ** 2 + (P[i * 3 + 1] - P[j * 3 + 1]) ** 2 + (P[i * 3 + 2] - P[j * 3 + 2]) ** 2;
  for (let t = s0; t + 2 < s1; t += 3) {
    const i = I ? I[t] : t, j = I ? I[t + 1] : t + 1, k = I ? I[t + 2] : t + 2;
    if (Math.max(r2(i, j), r2(j, k), r2(k, i)) > lim) { split(vert(i), vert(j), vert(k), 0); continue; }
    if (nv + 3 > cap) { cap *= 2; const nb = new Float32Array(cap * stride); nb.set(buf); buf = nb; }
    raw(i); raw(j); raw(k);
  }
  const W = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = buf[i * stride + po], y = buf[i * stride + po + 1], z = buf[i * stride + po + 2];
    W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  return { A, buf, stride, nv, W, po };
}

export class Sampler {
  constructor(R) {
    const T = this.T = R.THREE; this.R = R;
    this.rt = new T.WebGLRenderTarget(SHEET, SHEET, { type: T.FloatType, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.buf = [0, 1, 2].map(() => new Float32Array(SHEET * SHEET * 4));
    this.U = { uCap: { value: new T.Vector2(4, 0) } };
    this.cam = new T.PerspectiveCamera(90, 1, 0.1, 2000); this.scene = new T.Scene();
    this.patched = new Map(); this.turns = new WeakMap();
  }
  hook(m, solid) {
    let rec = this.patched.get(m); if (rec) return rec;
    rec = { ok: true, desc: Object.getOwnPropertyDescriptor(m, 'onBeforeCompile'), key: Object.getOwnPropertyDescriptor(m, 'customProgramCacheKey'),
      keep: { side: m.side, transparent: m.transparent, blending: m.blending, depthTest: m.depthTest, depthWrite: m.depthWrite, alphaToCoverage: m.alphaToCoverage, colorWrite: m.colorWrite, wireframe: m.wireframe } };
    const U = this.U, orig = m.onBeforeCompile, k0 = m.customProgramCacheKey();
    // a program three remembers for this material would come back without our uniforms
    const n = (this.turns.get(m) || 0) + 1; this.turns.set(m, n);
    const key = `cap${solid ? 's' : 'c'}${n}|${k0}`;
    Object.defineProperty(m, 'onBeforeCompile', { configurable: true, writable: true, enumerable: true, value: function (sh, r) { orig.call(this, sh, r); rec.ok = patch(sh, m, U, solid); } });
    Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, writable: true, value: () => key });
    Object.assign(m, { side: this.T.DoubleSide, transparent: false, blending: this.T.NoBlending, depthTest: false, depthWrite: false, alphaToCoverage: false, colorWrite: true, wireframe: false });
    m.needsUpdate = true; this.patched.set(m, rec);
    return rec;
  }
  release() {
    for (const [m, rec] of this.patched) {
      if (rec.desc) Object.defineProperty(m, 'onBeforeCompile', rec.desc); else delete m.onBeforeCompile;
      if (rec.key) Object.defineProperty(m, 'customProgramCacheKey', rec.key); else delete m.customProgramCacheKey;
      Object.assign(m, rec.keep); m.needsUpdate = true;
    }
    this.patched.clear();
  }
  // Geometry for triangles [t0, t1) of a soup.
  geometry(S, t0, t1, src, at) {
    const T = this.T, g = new T.BufferGeometry(), n = (t1 - t0) * 3;
    for (const a of S.A) {
      const d = new Float32Array(n * a.n);
      for (let i = 0; i < n; i++) for (let c = 0; c < a.n; c++) d[i * a.n + c] = S.buf[(t0 * 3 + i) * S.stride + a.o + c];
      g.setAttribute(a.k, new T.BufferAttribute(d, a.n));
    }
    if (src) for (const k in src.attributes) if (src.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, src.attributes[k]);
    const s = new Float32Array(n * 4), k = n / 3;
    for (let i = 0; i < k; i++) s.set([at + i, 0, 0, k, at + i, 1, 0, k, at + i, 0, 1, k], i * 12);
    g.setAttribute('capSlot', new T.BufferAttribute(s, 4));
    return g;
  }

  // items: [{ obj, mat, S, inst, wantPos }]. Fills item.out: 8 floats per triangle (alb rgb, cover, em rgb, metal), and item.P when wantPos.
  run(items, cell, eye) {
    const r = this.R.renderer, T = this.T, per = Math.floor(SHEET / cell), cap = per * per, G = this.R.shared || {};
    const jobs = [];
    for (const it of items) {
      const nt = it.S.nv / 3, inst = it.inst || 1; it.out = new Float32Array(nt * inst * 8); it.ok = true;
      if (it.wantPos) it.P = new Float32Array(nt * inst * 9);
      const step = Math.max(1, Math.floor(cap / inst));
      for (let t = 0; t < nt; t += step) jobs.push({ it, t0: t, cells: Math.min(step, nt - t), inst, mat: it.mat });
    }
    const on = G.uOn?.value.x; if (G.uOn) G.uOn.value.x = 0;
    const prevT = r.getRenderTarget(), prevC = r.getClearColor(new T.Color()), prevA = r.getClearAlpha(), auto = r.autoClear, sm = r.shadowMap.enabled, tm = r.toneMapping;
    const scene = this.scene; this.cam.position.set(eye[0], eye[1], eye[2]); this.cam.updateMatrixWorld(true);
    r.shadowMap.enabled = false; r.toneMapping = T.NoToneMapping; r.autoClear = false; r.setClearColor(0x000000, 0);
    const px = []; for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (x + y + 1 < cell) px.push([x, y]);
    try {
      let i = 0;
      while (i < jobs.length) {
        const batch = []; let used = 0;
        while (i < jobs.length) {
          const j = jobs[i], n = j.cells * j.inst; if (batch.length && used + n > cap) break;
          j.at = used; used += n; batch.push(j); i++;
          j.geo = this.geometry(j.it.S, j.t0, j.t0 + j.cells, j.it.obj.geometry, j.at);
          const src = j.it.obj;
          if (src.isInstancedMesh) { j.obj = new T.InstancedMesh(j.geo, j.mat, j.inst); j.obj.instanceMatrix = src.instanceMatrix; j.obj.instanceColor = src.instanceColor; }
          else j.obj = new T.Mesh(j.geo, j.mat);
          j.obj.matrixAutoUpdate = false; j.obj.matrixWorldAutoUpdate = false; j.obj.matrixWorld.copy(src.matrixWorld); j.obj.frustumCulled = false; scene.add(j.obj);
          this.hook(j.mat, !j.it.cut && !j.mat.userData?.ext);
        }
        const rows = Math.min(SHEET, Math.ceil(used / per) * cell), wantPos = batch.some(j => j.it.wantPos);
        for (let mode = 0; mode < (wantPos ? 3 : 2); mode++) {
          r.setRenderTarget(this.rt); r.clear(true, false, false);
          this.U.uCap.value.set(cell, mode);
          for (const j of batch) j.obj.visible = mode < 2 || !!j.it.wantPos;
          r.render(scene, this.cam);
          r.readRenderTargetPixels(this.rt, 0, 0, SHEET, rows, this.buf[mode]);
        }
        const [A, B, C] = this.buf;
        for (const j of batch) {
          const it = j.it, nt = it.S.nv / 3;
          if (!this.patched.get(j.mat).ok) it.ok = false;
          for (let k = 0; k < j.inst; k++) for (let c = 0; c < j.cells; c++) {
            const q = j.at + k * j.cells + c, x0 = (q % per) * cell, y0 = Math.floor(q / per) * cell, o = (k * nt + j.t0 + c) * 8, O = it.out;
            let hit = 0, cov = 0;
            for (const [x, y] of px) {
              const p = ((y0 + y) * SHEET + x0 + x) * 4; if (A[p + 3] < 0.5) continue;
              hit++; cov += A[p + 3] - 1;
              O[o] += A[p]; O[o + 1] += A[p + 1]; O[o + 2] += A[p + 2]; O[o + 4] += B[p]; O[o + 5] += B[p + 1]; O[o + 6] += B[p + 2]; O[o + 7] += B[p + 3];
            }
            if (hit) { for (const z of [0, 1, 2, 4, 5, 6, 7]) O[o + z] /= hit; O[o + 3] = cov / px.length; }
            if (it.wantPos) { // recover the corners from three samples inside
              const far = cell - 2, at = (x, y) => ((y0 + y) * SHEET + x0 + x) * 4, a = at(0, 0), b = at(far, 0), d = at(0, far), w = (k * nt + j.t0 + c) * 9;
              for (let z = 0; z < 3; z++) {
                const du = (C[b + z] - C[a + z]) / far * cell, dv = (C[d + z] - C[a + z]) / far * cell, p0 = C[a + z] - (du + dv) * 0.5 / cell;
                it.P[w + z] = p0; it.P[w + 3 + z] = p0 + du; it.P[w + 6 + z] = p0 + dv;
              }
            }
          }
          j.geo.dispose(); scene.remove(j.obj);
        }
      }
    } finally {
      this.release(); scene.clear();
      r.setRenderTarget(prevT); r.setClearColor(prevC, prevA); r.autoClear = auto; r.shadowMap.enabled = sm; r.toneMapping = tm;
      if (G.uOn) G.uOn.value.x = on;
    }
  }
}
