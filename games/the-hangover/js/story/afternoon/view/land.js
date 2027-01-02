// Scanned ground, photographic horizons and scattered planting for the outdoor sets.
import { THREE, PI, TAU, geo } from './kit.js';

const f = v => Number(v).toFixed(4);
const col = c => { const k = new THREE.Color(c); return `vec3(${f(k.r)}, ${f(k.g)}, ${f(k.b)})`; };

// Ground made of two scanned layers written by art.layer().
// o: { a, b (paths), ta, tb (metres per repeat), macro (rgb noise), layout, box: [x0, z0, size], outside (share of b beyond the box),
//      mix (share of b from noise), vary, bump, rough, scuff (darkening), bloom (colour for layout b), far (colour), farAt, tint }
export async function land(k, o) {
  const hi = k.detail >= 3, max = o.max || 1024;
  const [ac, an, bc, bn, mac, lay] = await Promise.all([
    k.tex(o.a + '_c.webp', { max }), k.tex(o.a + '_n.webp', { srgb: false, max }),
    o.b ? k.tex(o.b + '_c.webp', { max }) : null, o.b ? k.tex(o.b + '_n.webp', { srgb: false, max }) : null,
    k.tex(o.macro, { srgb: false }), o.layout ? k.tex(o.layout, { srgb: false, repeat: false }) : null]);
  if (!ac || !an || !mac) return null;
  const two = !!(bc && bn), [x0, z0, size] = o.box || [0, 0, 1], U = v => ({ value: v });
  const uniforms = { lA: U(ac), lAn: U(an), lM: U(mac), ...(two ? { lB: U(bc), lBn: U(bn) } : {}), ...(lay ? { lL: U(lay) } : {}) };
  const layer = (T, t, out) => `
  { vec2 p = w / ${f(t)}; vec2 gx = dFdx(p), gy = dFdy(p);
    ${hi ? `float kk = m1.r * 7.0; float i0 = floor(kk), fr = fract(kk);
    vec2 oa = sin(vec2(3.0, 7.0) * i0), ob = sin(vec2(3.0, 7.0) * (i0 + 1.0));
    vec3 ca = textureGrad(${T}, p + oa, gx, gy).rgb, cb = textureGrad(${T}, p + ob, gx, gy).rgb;
    vec3 na = textureGrad(${T}n, p + oa, gx, gy).rgb, nb = textureGrad(${T}n, p + ob, gx, gy).rgb;
    float bl = smoothstep(0.3, 0.7, fr + (nb.b - na.b) * 0.4);
    ${out}c = mix(ca, cb, bl); ${out}n = mix(na, nb, bl);` : `${out}c = textureGrad(${T}, p, gx, gy).rgb; ${out}n = textureGrad(${T}n, p, gx, gy).rgb;`}
    ${k.detail >= 2 ? `vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p * 0.23; vec3 wide = texture2D(${T}, q).rgb; vec3 avg = textureLod(${T}, vec2(0.5), 12.0).rgb;
    ${out}c *= mix(vec3(1.0), clamp(wide / max(avg, vec3(0.02)), 0.6, 1.5), ${f(o.wide ?? 0.6)});` : ''}
  }`;
  const hook = {
    key: 'land' + (o.key || o.a), uniforms,
    fhead: `uniform sampler2D lA, lAn, lM${two ? ', lB, lBn' : ''}${lay ? ', lL' : ''}; vec3 lNrm;`,
    sample: `{
  vec2 w = vec2(vHgW.x, -vHgW.z);
  vec3 m1 = texture2D(lM, w / ${f(o.tm || 90)}).rgb, m2 = texture2D(lM, w / ${f((o.tm || 90) * 4.3)} + 0.37).rgb, m3 = texture2D(lM, w / ${f((o.tm || 90) * 0.21)} + 0.61).rgb;
  vec3 L = vec3(${f(o.outside ?? 0)}, 0.0, 0.0);
  ${lay ? `{ vec2 lu = (vHgW.xz - vec2(${f(x0)}, ${f(z0)})) / ${f(size)}; vec2 e = abs(lu - 0.5) * 2.0; float inside = 1.0 - smoothstep(0.9, 1.0, max(e.x, e.y));
    L = mix(L, texture2D(lL, vec2(lu.x, 1.0 - lu.y)).rgb, inside); }` : ''}
  vec3 Ac, An; ${layer('lA', o.ta || 4, 'A')}
  vec3 c = Ac, n = An;
  ${two ? `vec3 Bc, Bn; ${layer('lB', o.tb || 4, 'B')}
  float share = clamp(L.r + (m1.b - 0.5) * ${f(o.mix ?? 0.5)} + (m3.r - 0.5) * 0.5, 0.0, 1.0);
  float t = smoothstep(0.35, 0.65, share + (Bn.b - An.b) * 0.35);
  c = mix(Ac, Bc, t); n = mix(An, Bn, t);` : ''}
  float v = (m1.g - 0.5) * 0.7 + (m2.g - 0.5) * 0.8 + (m3.g - 0.5) * 0.4 + (m2.r - 0.5) * 0.6;
  c *= 1.0 + v * ${f(o.vary ?? 0.3)};
  c *= 1.0 - L.g * ${f(o.scuff ?? 0.15)} * (0.6 + m3.g * 0.8);
  ${o.bloom ? `c = mix(c, ${col(o.bloom)} * (0.8 + 0.4 * n.b), L.b * ${f(o.bloomK ?? 0.4)});` : ''}
  ${o.far ? `c = mix(c, ${col(o.far)} * (1.0 + v * 0.5), smoothstep(${f(o.farAt || 150)}, ${f((o.farAt || 150) * 3)}, sDist) * ${f(o.farK ?? 0.6)});` : ''}
  ${o.extra || ''}
  diffuseColor.rgb = c * diffuse;
  float near = 1.0 - smoothstep(${f(o.fade || 40)}, ${f((o.fade || 40) * 3)}, sDist);
  vec2 d = (n.xy * 2.0 - 1.0) * ${f(o.bump ?? 1)} * near;
  lNrm = normalize((viewMatrix * vec4(normalize(vec3(d.x, 1.0, -d.y) + (sN * mat3(viewMatrix) - vec3(0.0, 1.0, 0.0))), 0.0)).xyz);
  sOcc = mix(1.0, 0.7 + 0.3 * smoothstep(0.0, 0.6, n.b), near);
  sRough = ${f(o.rough ?? 0.92)} - (n.b - 0.5) * 0.1;
}`,
    normal: 'normal = lNrm;',
  };
  const m = k.custom({ color: new THREE.Color(o.tint || '#ffffff'), roughness: o.rough ?? 0.92 }, { kind: 'none', hook });
  m.userData.noShadow = true;
  return m;
}

// A photographic panorama wrapped around the viewer. h: height in metres at radius r; reps around the circle.
// mask(a) scales the height along the way.
export function horizon(k, mat, { r = 1500, h = 200, y = -10, reps = 6, x = 0, z = 0, turn = 0, mask, n = 96, skirt = 0 } = {}) {
  const P = [], N = [], U = [], I = [];
  for (let i = 0; i <= n; i++) {
    const a = turn + i / n * TAU, s = Math.sin(a), c = Math.cos(a), hh = h * (mask ? mask(a) : 1);
    P.push(x + s * r, y - skirt, z + c * r, x + s * r, y, z + c * r, x + s * r, y + hh, z + c * r);
    for (let j = 0; j < 3; j++) N.push(-s, 0, -c);
    const u = -i / n * reps; U.push(u, 0.01, u, 0.01, u, 0.995);
    if (i) { const q = i * 3; I.push(q - 3, q, q - 2, q, q + 1, q - 2, q - 2, q + 1, q - 1, q + 1, q + 2, q - 1); }
  }
  k.flat(() => k.add(geo(P, N, U, I), mat));
}
// One photographic cut-out standing at (x, z) and facing (tx, tz).
export function standee(k, mat, x, y, z, w, h, tx = 0, tz = 0, cell) {
  k.flat(() => k.quad(mat, x, y, z, w, h, { ry: Math.atan2(tx - x, tz - z), cell }));
}
// A material for distant cut-outs that keeps its own light.
export async function vista(k, path, gain = 1, o = {}) {
  const t = await k.tex(path, { repeat: false, max: o.max || 2048 }); if (!t) return null;
  let map = t;
  if (o.repeat !== false) { map = t.clone(); map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.ClampToEdgeWrapping; map.needsUpdate = true; k.own.push(map); }
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(o.color || '#ffffff').multiplyScalar(gain), alphaTest: o.cut ?? 0.5, side: THREE.DoubleSide, fog: !!o.fog });
  if (o.soft) { m.transparent = true; m.alphaTest = 0.05; m.depthWrite = false; }
  m.userData.noShadow = true; k.own.push(m); return m;
}
// Many cheap crossed cards in one mesh. list: [[x, y, z, w, h, cell, turn]]
export function cards(k, mat, list, o = {}) {
  const P = [], N = [], U = [], I = [], C = [], n = o.n || 2;
  for (const [x, y, z, w, h, cell, a = 0, shade = 1] of list) for (let j = 0; j < n; j++) {
    const t = a + j * PI / n, dx = Math.cos(t) * w / 2, dz = Math.sin(t) * w / 2, b = P.length / 3, [u0, v0, u1, v1] = cell;
    P.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, y + h, z + dz, x - dx, y + h, z - dz);
    const l = Math.hypot(0.5, 1);
    N.push(-Math.cos(t) * 0.5 / l, 1 / l, -Math.sin(t) * 0.5 / l, Math.cos(t) * 0.5 / l, 1 / l, Math.sin(t) * 0.5 / l, Math.cos(t) * 0.5 / l, 1 / l, Math.sin(t) * 0.5 / l, -Math.cos(t) * 0.5 / l, 1 / l, -Math.sin(t) * 0.5 / l);
    U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    const lo = shade * (o.foot ?? 0.7); C.push(lo, lo, lo, lo, lo, lo, shade, shade, shade, shade, shade, shade);
  }
  if (!P.length) return;
  const g = geo(P, N, U, I); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  if (o.cast) k.add(g, mat); else k.flat(() => k.add(g, mat));
}
// A ribbon lying on the ground along a smooth path, for tracks and paths.
export function ribbon(k, mat, paths, o = {}) {
  const P = [], N = [], U = [], I = [];
  for (const [pts, w = 0.4, sides = [0]] of paths) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), L = curve.getLength(), n = Math.max(2, Math.ceil(L / (o.step || 3))), S = curve.getSpacedPoints(n);
    for (const side of sides) {
      const base = P.length / 3;
      S.forEach((p, i) => {
        const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        const hw = Math.min(1, i / 5, (n - i) / 5) * w / 2, cx = p.x + nx * side, cz = p.z + nz * side, v = i * L / n / (w * (o.aspect || 4)), y = (o.y ? o.y(cx, cz) : 0) + 0.015;
        P.push(cx - nx * hw, y, cz - nz * hw, cx + nx * hw, y, cz + nz * hw); N.push(0, 1, 0, 0, 1, 0); U.push(0, v, 1, v);
        if (i) { const q = base + i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      });
    }
  }
  k.flat(() => k.add(geo(P, N, U, I), mat));
}

// A graduated filter laid over the sky: deeper overhead, paler at the horizon and toward the sun.
// o: { low, high (colours), k (strength), reach (sine of the elevation where `high` is reached), gain, sun: [azimuth, colour, strength], deep: [azimuth, strength] (where the deep colour comes down lower) }
export function skyGrade(k, o) {
  const c = h => new THREE.Color(h).multiplyScalar(o.gain ?? 1), [az, sc, sk] = o.sun || [0, '#ffffff', 0];
  const m = new THREE.ShaderMaterial({
    uniforms: { lo: { value: c(o.low) }, hi: { value: c(o.high) }, sc: { value: c(sc) }, sd: { value: new THREE.Vector2(Math.sin(az * PI / 180), -Math.cos(az * PI / 180)) }, P: { value: new THREE.Vector4(o.k ?? 0.6, o.reach ?? 0.4, sk, o.kLow ?? o.k ?? 0.6) }, dd: { value: new THREE.Vector3(Math.sin((o.deep?.[0] || 0) * PI / 180), -Math.cos((o.deep?.[0] || 0) * PI / 180), o.deep?.[1] || 0) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 lo, hi, sc; uniform vec2 sd; uniform vec4 P; uniform vec3 dd;
void main(){ vec3 d = normalize(vD); vec2 h = normalize(d.xz + 1e-5);
  float reach = P.y * mix(1.0, 0.5, dd.z * smoothstep(0.6, 1.0, dot(h, dd.xy)));
  float t = pow(clamp(d.y / reach, 0.0, 1.0), 0.7);
  float w = pow(max(dot(h, sd), 0.0), 2.0) * P.z * (1.0 - t * 0.6);
  gl_FragColor = vec4(mix(mix(lo, hi, t), sc, min(w, 1.0)), clamp(mix(P.w, P.x, t) + w * 0.3, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false });
  const g = new THREE.SphereGeometry(10, 24, 12), mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.userData.hgIgnore = true; mesh.userData.bake = false;
  k.root.add(mesh); k.own.push(g, m); return mesh;
}
