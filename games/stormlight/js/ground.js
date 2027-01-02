// Natural ground underfoot. Up to three scanned surfaces share one pair of texture arrays: the ground itself, a second
// surface painted over it, and loose stuff settled in hollows. Each lies at about its true size in turned patches that
// meet along their own relief, over a broader lay of swells and weathering. surface.js splices these chunks in.
import * as THREE from './three.js';
import { image } from './assets.js';

// name: [metres per repeat, relief in metres, lay, loose stuff, how much of it, bump, turn (radians either way), close grain]
export const LAY = {
  ground: [5.5, 0.04, 'rock', 'grit', 0.22, 1.0, 3.2, 1], cracked: [3.6, 0.03, 'rock', 'grit', 0.22, 1.0, 3.2, 0.5], dirt: [4.4, 0.045, 'earth', 'scree', 0.2, 1.0, 3.2, 0.4],
  ash: [2.8, 0.035, 'earth', null, 0, 1.1, 3.2], mud: [2.6, 0.035, 'earth', null, 0, 1.0, 3.2], moss: [3.4, 0.035, 'earth', null, 0, 1.0, 3.2],
  grit: [3, 0.03, 'earth', null, 0, 1, 3.2], scree: [3, 0.035, 'earth', null, 0, 1, 3.2],
  // scans the outdoor builders bring themselves, where they meet one of these
  turf: [2.6, 0.02, 'earth', null, 0, 1, 3.2], sward: [2.4, 0.025, 'earth', null, 0, 1, 3.2], trail: [3.2, 0.025, 'earth', null, 0, 1, 3.2],
  bedrock: [2.6, 0.04, 'rock', null, 0, 1, 3.2], litter: [3.2, 0.03, 'earth', null, 0, 1, 3.2],
};
const OWN = new Set(['ground', 'cracked', 'dirt', 'ash', 'mud', 'moss', 'grit', 'scree', 'detail']);

/** Tuning of the shared look. */
export const GROUND = { bedM: 24, swell: 1.0, tone: 0.45, expo: 0.5, patch: 0.9, fine: 0.8, seam: 0.12, farM: [12, 60], sat: 0.95 };

const short = n => (n || '').split('/').pop();
const own = n => !n.includes('/') && OWN.has(n);

let cv = null;
function pixels(img, S) {
  if (!cv || cv.width !== S) { cv = document.createElement('canvas'); cv.width = cv.height = S; }
  const x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, S, S);
  return x.getImageData(0, 0, S, S).data;
}
function stack(data, S, n, srgb, aniso) {
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}
const sets = new Map(), beds = new Map();
const flat = (name, aniso) => {
  if (!beds.has(name)) beds.set(name, image('ground/' + name).then(img => { const t = new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.needsUpdate = true; t.flipY = false; return t; }, e => { beds.delete(name); throw e; }));
  return beds.get(name);
};
const src = n => { const p = own(n) ? 'ground/' + n : 'tex/' + n; return Promise.all([image(p), image(p + '_n'), n === 'detail' ? null : image(p + '_h')]); };

/** Stacks the layers' scans. A set nobody uses any more is kept only until another replaces it. */
async function layers(names, S, aniso) {
  const key = names.join() + S; let e = sets.get(key);
  if (!e) {
    e = { n: 0, p: Promise.all(names.map(src)).then(all => {
      const N = S * S * 4, col = new Uint8Array(N * all.length), dat = new Uint8Array(N * all.length), mean = [];
      all.forEach(([c, n, h], i) => {
        const C = pixels(c, S); col.set(C, i * N);
        let r = 0, g = 0, b = 0, k = 0; for (let j = 0; j < N; j += 4 * 61) { r += C[j]; g += C[j + 1]; b += C[j + 2]; k += 255; } mean.push([r / k, g / k, b / k]);
        dat.set(pixels(n, S), i * N); if (h) { const H = pixels(h, S); for (let j = 0; j < N; j += 4) dat[i * N + j + 3] = H[j]; }
      });
      cv = null;
      return { col: stack(col, S, all.length, true, aniso), dat: stack(dat, S, all.length, false, aniso), mean };
    }) };
    sets.set(key, e);
  }
  e.n++;
  let L; try { L = await e.p; } catch (err) { sets.delete(key); throw err; }
  let done = false;
  const release = () => {
    if (done) return; done = true; e.n--;
    const idle = [...sets].filter(([, o]) => !o.n);
    for (const [k, o] of idle.slice(0, Math.max(0, idle.length - 1))) { sets.delete(k); o.p.then(x => { x.col.dispose(); x.dat.dispose(); }); }
  };
  return { L, release };
}
const lin = c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

/** Prepares the ground for `groundMat`, or returns null where the plain surface should be used. */
export async function groundSet(a, b, o, q, aniso) {
  const A = LAY[short(a)], B = b ? LAY[short(b)] : A;
  if (!A || !B || !(own(a) || (b && own(b))) || !q.bake || o.far || o.keep || o.form || o.chasm || o.ground === false || o.bed === false) return null;
  const loose = A[3], names = [a, b || a, ...(loose ? [loose] : [])], S = q.detail > 1 ? 1024 : 512;
  const fine = q.detail > 1 && (A[7] || B[7]) ? names.push('detail') - 1 : -1;
  const [bed, bed2] = await Promise.all([flat('bed_' + A[2], aniso), flat('bed_' + A[2] + '2', aniso)]), { L, release } = await layers(names, S, aniso);
  const C = loose ? LAY[loose] : A, all = [A, B, C], D = Math.max(A[1], B[1], C[1]);
  // loose stuff takes on some of the colour of the ground around it
  let tint = [1, 1, 1];
  if (loose) { const m = lin(L.mean[0]), c = lin(L.mean[2]); tint = [m.r / c.r, m.g / c.g, m.b / c.b].map(v => 1 + (v - 1) * 0.6); }
  return { L, release, bed, bed2, S, all, D, loose: !!loose, fill: A[4], tint, two: !!b, fine };
}

export function groundUniforms(G) {
  const v4 = f => ({ value: new THREE.Vector4(f(G.all[0]), f(G.all[1]), f(G.all[2]), 0) });
  return {
    tCol: { value: G.L.col }, tDat: { value: G.L.dat }, tBed: { value: G.bed }, tBed2: { value: G.bed2 },
    uSc: v4(l => 1 / l[0]), uDp: v4(l => l[1] / G.D), uBp: v4(l => l[5]), uTn: v4(l => l[6]), uFn: v4(l => l[7] || 0),
    uBed: { value: new THREE.Vector4(1 / GROUND.bedM, GROUND.swell, GROUND.tone, GROUND.expo) },
    uMix: { value: new THREE.Vector4(G.fill, GROUND.seam, GROUND.fine, GROUND.sat) },
    uLoose: { value: new THREE.Vector3(...G.tint) },
  };
}

const f = v => (+v).toFixed(4);

/** GLSL pieces for surface(). `uv` throughout is in metres. */
export function groundChunks(o, q) {
  const G = o.bed, hi = q.detail > 1, n = G.loose ? 3 : 2, each = fn => Array.from({ length: n }, (_, i) => fn(i, 'xyz'[i])).join('\n');
  const pars = `
uniform highp sampler2DArray tCol, tDat; uniform sampler2D tBed, tBed2; uniform vec4 uSc, uDp, uBp, uTn, uFn, uBed, uMix; uniform vec3 uLoose;
mat2 gR[${n}]; mat2 gS[${n}]; vec2 gO[${n}]; vec2 gP[${n}]; float gW[${n}]; float gM[${n}]; float gL[${n}];
mat2 layR(float i, float k){ float a = (fract(sin(i*12.9898 + 4.1)*437.585) - 0.5)*2.0*k; float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float cellId(vec2 c){ c = mod(c, 289.0); return fract(sin(dot(c, vec2(12.9898, 78.233)))*43758.5453)*97.0; }
// The two nearest cells of a triangular grid and how far the second reaches in. Dropping the third leaves no seam.
float cells(vec2 p, out vec2 ids){
  vec2 q = mat2(1.0, 0.0, -0.57735027, 1.15470054)*p, b = floor(q); vec3 t = vec3(fract(q), 0.0); t.z = 1.0 - t.x - t.y;
  vec3 w; vec2 c1, c2, c3;
  if (t.z > 0.0) { w = vec3(t.z, t.y, t.x); c1 = b; c2 = b + vec2(0.0, 1.0); c3 = b + vec2(1.0, 0.0); }
  else { w = vec3(-t.z, 1.0 - t.y, 1.0 - t.x); c1 = b + 1.0; c2 = b + vec2(1.0, 0.0); c3 = b + vec2(0.0, 1.0); }
  vec3 k = vec3(cellId(c1), cellId(c2), cellId(c3)); float lo = min(w.x, min(w.y, w.z)); vec3 e = w - lo;
  vec2 A, B;
  if (w.x >= w.y && w.x >= w.z) { A = vec2(k.x, e.x); B = w.y >= w.z ? vec2(k.y, e.y) : vec2(k.z, e.z); }
  else if (w.y >= w.z) { A = vec2(k.y, e.y); B = w.x >= w.z ? vec2(k.x, e.x) : vec2(k.z, e.z); }
  else { A = vec2(k.z, e.z); B = w.x >= w.y ? vec2(k.x, e.x) : vec2(k.y, e.y); }
  ids = vec2(A.x, B.x);
  return smoothstep(0.2, 0.5, B.y/max(A.y + B.y, 1e-4))*0.5;
}
vec3 at1(int i, vec2 p){ return vec3(gR[i]*p*uSc[i] + gO[i], float(i)); }
vec3 at2(int i, vec2 p){ return vec3(gS[i]*p*uSc[i] + gP[i], float(i)); }
float h1(int i, vec2 p, float l){ return textureLod(tDat, at1(i, p), gL[i] + l).a; }
float h2(int i, vec2 p, float l){ return textureLod(tDat, at2(i, p), gL[i] + l).a; }
// the higher of two surfaces shows through where they meet
float over(float k, float a, float b, float w){ return k <= 0.0 ? 0.0 : k >= 1.0 ? 1.0 : smoothstep(-w, w, (b - a) + (k*2.0 - 1.0)*1.6); }
float relief(vec2 p){
  float h = 0.0;
  ${each((i, c) => `if (gW[${i}] > 0.0) { float a = h1(${i}, p, 0.0); ${hi ? `if (gM[${i}] > 0.01) a = mix(a, h2(${i}, p, 0.0), gM[${i}]);` : ''} h += gW[${i}]*(1.0 - (1.0 - a)*uDp.${c}); }`)}
  return 1.0 - h;
}`;
  const pre = `
    vec2 mtr0 = vMapUv*uTile; uv0 = mtr0; suv = mtr0; gx *= uTile; gy *= uTile; gU /= uTile; gV /= uTile;
    float foot = max(length(gx), length(gy));
    float mac = texture2D(uMacro, vW.xz*0.013 + vW.y*0.01).r, mac2 = texture2D(uMacro, vW.xz*0.071).g;
    float farK = smoothstep(${f(GROUND.farM[0])}, ${f(GROUND.farM[1])}, camD), seamW = uMix.y + farK*0.6;
    // the broad lay, taken from two directions so that it never repeats
    mat2 bedT = mat2(0.6, 0.8, -0.8, 0.6);
    vec2 bu = mtr0*uBed.x, bu2 = bedT*bu*0.77 + 0.43, bx = gx*uBed.x, by = gy*uBed.x;
    float bk = smoothstep(0.4, 0.6, textureLod(uMacro, mtr0*0.0047 + 0.7, 0.0).r);
    vec3 bed = mix(textureGrad(tBed, bu, bx, by).rgb, textureGrad(tBed, bu2, bedT*bx*0.77, bedT*by*0.77).rgb, bk);
    vec3 bd1 = textureGrad(tBed2, bu, bx, by).rgb, bd2 = textureGrad(tBed2, bu2, bedT*bx*0.77, bedT*by*0.77).rgb;
    vec2 swell = mix(bd1.xy*2.0 - 1.0, (bd2.xy*2.0 - 1.0)*bedT, bk); float expo = mix(bd1.z, bd2.z, bk);
    float hL[${n}];
    ${each((i, c) => `{ vec2 ids; float pw = cells(mtr0*uSc.${c}*${f(1 / GROUND.patch)} + ${f(i * 3.7)}, ids); float i1 = ids.x + ${f(i * 17)}, i2 = ids.y + ${f(i * 17)};
      gR[${i}] = layR(i1, uTn.${c}); gS[${i}] = layR(i2, uTn.${c}); gO[${i}] = patchOff(i1); gP[${i}] = patchOff(i2);
      gL[${i}] = max(0.0, log2(max(foot*uSc.${c}*${f(G.S)}, 1e-4)) - 0.5); gM[${i}] = 0.0; gW[${i}] = 0.0;
      hL[${i}] = h1(${i}, mtr0, 0.5);
      ${hi ? `if (pw > 0.0) { float o2 = h2(${i}, mtr0, 0.5); gM[${i}] = over(pw, hL[${i}], o2, seamW); hL[${i}] = mix(hL[${i}], o2, gM[${i}]); }` : ''} }`)}
    ${G.two ? `gSpl = smoothstep(0.25, 0.75, vSplat + (mac2 - 0.5)*0.5 + (expo - 0.5)*uBed.w);
    gSpl = over(gSpl, hL[0], hL[1], seamW + 0.05);` : ''}
    gW[0] = 1.0 - gSpl; gW[1] = gSpl;
    ${G.loose ? `float fill = over(smoothstep(0.9 - uMix.x, 1.1 - uMix.x, bed.b), mix(hL[0], hL[1], gSpl), hL[2], seamW + 0.08);
    gW[0] *= 1.0 - fill; gW[1] *= 1.0 - fill; gW[2] = fill;` : 'float fill = 0.0;'}
  `;
  const post = `
    float spl = gSpl;
    float dep = relief(suv);
  `;
  const colour = `
    mat2 turn = mat2(0.8, 0.6, -0.6, 0.8)*0.27;
    vec3 gcol = vec3(0.0), gnr = vec3(0.0);
    ${each((i, c) => `if (gW[${i}] > 0.0) {
      vec3 u1 = at1(${i}, suv); vec2 dx = gR[${i}]*gx*uSc.${c}, dy = gR[${i}]*gy*uSc.${c};
      vec3 cc = textureGrad(tCol, u1, dx, dy).rgb, nn = textureGrad(tDat, u1, dx, dy).xyz; vec2 t = nn.xy*2.0 - 1.0; nn.xy = vec2(t.x, -t.y)*gR[${i}];
      ${hi ? `if (gM[${i}] > 0.01) { vec3 u2 = at2(${i}, suv); vec2 ex = gS[${i}]*gx*uSc.${c}, ey = gS[${i}]*gy*uSc.${c};
        vec3 n2 = textureGrad(tDat, u2, ex, ey).xyz; vec2 t2 = n2.xy*2.0 - 1.0; n2.xy = vec2(t2.x, -t2.y)*gS[${i}];
        cc = mix(cc, textureGrad(tCol, u2, ex, ey).rgb, gM[${i}]); nn = mix(nn, n2, gM[${i}]); }` : ''}
      if (farK > 0.0) { vec3 uf = vec3(turn*mtr0*uSc.${c} + 0.37, ${f(i)}); vec2 fx = turn*gx*uSc.${c}, fy = turn*gy*uSc.${c};
        cc = mix(cc, textureGrad(tCol, uf, fx, fy).rgb, 0.35*farK);
        ${hi ? `vec2 tf = textureGrad(tDat, uf, fx, fy).xy*2.0 - 1.0; nn.xy = mix(nn.xy, vec2(tf.x, -tf.y)*turn*3.7, 0.3*farK);` : ''} }
      gcol += cc*gW[${i}]${i === 1 ? '*uSplatC' : i === 2 ? '*uLoose' : ''}; gnr += vec3(nn.xy*uBp.${c}, nn.z)*gW[${i}];
    }`)}
    ${G.fine >= 0 ? `// close grain of stone over the wider scans
    float fk = (1.0 - smoothstep(4.0, 16.0, camD))*uMix.z*(gW[0]*uFn.x + gW[1]*uFn.y);
    if (fk > 0.0) { vec3 fu = vec3(suv*0.83, ${f(G.fine)}); vec2 tn = textureGrad(tDat, fu, gx*0.83, gy*0.83).xy*2.0 - 1.0;
      gnr.xy += vec2(tn.x, -tn.y)*fk; gcol *= max(0.3, 1.0 + (textureGrad(tCol, fu, gx*0.83, gy*0.83).g/0.214 - 1.0)*fk); }` : ''}
    // weathering at the scale of the land
    float tn = (bed.g - 0.5)*uBed.z*(1.0 + farK*0.5);
    gcol *= (1.0 + tn)*mix(vec3(0.95, 0.98, 1.04), vec3(1.05, 1.0, 0.95), bed.g);
    gcol *= 0.82 + 0.36*mac;
    vec3 broad = texture2D(uMacro, vW.xz*0.0045 + 0.5).rgb;
    gcol *= mix(vec3(1.0), mix(vec3(0.8, 0.78, 0.8), vec3(1.15, 1.11, 1.05), smoothstep(0.3, 0.7, broad.r))*(0.88 + 0.24*broad.g), 0.4 + 0.6*farK);
    gcol = mix(vec3(dot(gcol, vec3(0.3, 0.6, 0.1))), gcol, uMix.w);
    vec4 sampledDiffuseColor = vec4(gcol, 1.0);
    float rust = 0.0, dust = 0.0, grow = 0.0;
    diffuseColor *= sampledDiffuseColor;
    #ifdef USE_COLOR
    diffuseColor.rgb *= vColor.rgb;
    #endif
    float vao = 1.0;
    #ifdef USE_COLOR_ALPHA
    vao = vColor.a;
    #endif
    vec4 fld = fieldAt(wP);
    float hollow = clamp(dep*1.2 + (1.0 - vao)*1.3, 0.0, 1.0);
    float grime = clamp(hollow*0.55*uAge.x*uFin.y*uAge.w*1.6, 0.0, 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uGrimeC*1.6 + uGrimeC*0.08, grime);
    float wet = uWet*smoothstep(0.3, 0.7, mac2 + dep*0.35);
    float pool = uWet*smoothstep(0.55, 0.8, dep*0.5 + mac2*0.5 + (0.6 - bed.r)*0.8);
    diffuseColor.rgb *= 1.0 - max(wet, pool)*0.35;
  `;
  const rough = `
    float roughnessFactor = clamp(min(roughness, 1.1)*gnr.z + (bed.g - 0.5)*0.12, 0.05, 1.0);
    roughnessFactor = mix(roughnessFactor, 0.3, wet); roughnessFactor = mix(roughnessFactor, 0.06, pool);`;
  const normal = `{
      vec2 tilt = gnr.xy*(1.0 - 0.35*farK) + swell*uBed.y*(1.0 - fill*0.6);
      tilt *= 1.0 - pool;
      // laid out along world x and z
      vec3 up = transformDirectionByInverseViewMatrix(normal, viewMatrix);
      normal = normalize((viewMatrix*vec4(normalize(up + vec3(tilt.x, 0.0, tilt.y)), 0.0)).xyz);
    }`;
  const ao = 'ao *= mix(0.8, 1.04, smoothstep(0.1, 0.7, bed.r));';
  return { pars, pre, post, colour, rough, normal, ao };
}
