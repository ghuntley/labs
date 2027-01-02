// Materials for everything built by the props kit. One shader serves most surfaces: each vertex carries
// colour, occlusion, roughness, metalness, a detail layer, a wear style and a lamp channel.
import * as THREE from '../../vendor/three.js';

const U = v => ({ value: v });
// metres per repeat of each detail layer
const TILE = [1, 0.12, 0.22, 0.16, 0.3, 0.6, 0.5, 0.25, 0.25, 0.5, 0.08, 1.2, 0.4, 0.2, 0.15, 0.3];
export const LAMP = { head: 1, tail: 2, reverse: 3, amber: 4, sirenA: 5, sirenB: 6, sirenC: 7, sirenD: 8, always: 9, screen: 10, a: 11, b: 12, c: 13, d: 14, e: 15 };

const VHEAD = `attribute vec4 _col; attribute vec4 _srf; varying vec4 vCol; varying vec4 vSrf; flat varying vec2 vKind; varying vec3 vRest; uniform mat4 uRest; uniform float uRestOn;`;
// vRest: position in the space of the whole object, so that grime runs on across moving parts
const VREST = `vRest = uRestOn > 0.5 ? (uRest * modelMatrix * vec4(transformed, 1.0)).xyz : transformed;`;
const VMAIN = VREST + `vCol = vec4(pow(_col.rgb, vec3(2.2)), _col.a); vSrf = _srf; float kb = floor(_srf.z * 255.0 + 0.5); vKind = vec2(mod(kb, 16.0), floor(kb / 16.0));`;
const FHEAD = `varying vec3 vRest; varying vec4 vCol; varying vec4 vSrf; flat varying vec2 vKind; uniform float uLamp[16]; uniform vec4 uKit; uniform vec3 uTint;`;

// Picks the projection plane from the object-space normal.
const PROJ = `
vec3 kN = normalize(vHgON); vec3 kA = abs(kN);
vec3 kT = kA.x > kA.y && kA.x > kA.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
vec3 kB = kA.y >= kA.x && kA.y >= kA.z ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
vec2 kUv = vec2(dot(vRest, kT), dot(vRest, kB));
vec2 kGx = dFdx(kUv), kGy = dFdy(kUv);
vec2 kBump = vec2(0.0);`;

const KIT = `
diffuseColor.rgb *= vCol.rgb * uTint; sRough = vSrf.x; sMetal = vSrf.y; sOcc = vCol.a;
${PROJ}
#ifdef KIT_DETAIL
if (vKind.x > 0.5) {
  float ks = 1.0 / uTile[int(vKind.x)];
  vec2 tuv = kUv * ks;
  if (vKind.x > 14.5) tuv = vec2(atan(vHgO.z, vHgO.y) * 1.9, vHgO.x * 5.0); // tread runs round the wheel
  vec3 dt = vKind.x > 14.5 ? texture(tDetail, vec3(tuv, vKind.x)).rgb : textureGrad(tDetail, vec3(tuv, vKind.x), kGx * ks, kGy * ks).rgb;
  float tone = dt.b - 0.5;
  diffuseColor.rgb *= 1.0 + tone * (vKind.x > 10.5 && vKind.x < 11.5 ? 1.6 : 1.1);
  sRough = clamp(sRough - tone * 0.35, 0.04, 1.0); sCrest = dt.b;
  vec2 dn = dt.rg * 2.0 - 1.0;
  kBump = dn * uKit.x;
}
#endif
diffuseColor.rgb *= mix(1.0, vCol.a, 0.35);`;

const NORMAL = `
#ifdef KIT_DETAIL
{ vec3 gu = (sR1 * kGx.x + sR2 * kGy.x) / sDet, gv = (sR1 * kGx.y + sR2 * kGy.y) / sDet;
  float gl = max(dot(gu, gu), dot(gv, gv));
  if (gl > 1e-12) normal = normalize(normal + (gu * kBump.x + gv * kBump.y) * inversesqrt(gl)); }
#endif`;

const EMIT = `{ int ch = int(vSrf.w * 255.0 + 0.5); if (ch > 0) totalEmissiveRadiance += (ch < 9 ? vCol.rgb / max(max(vCol.r, max(vCol.g, vCol.b)), 0.05) : vCol.rgb) * uLamp[ch]; }`;

// Car paint. _col: r two-tone mix, g shade, b scuffing.
const PAINT_V = VREST + `vCol = _col; vSrf = _srf; vKind = vec2(0.0, 3.0);`;
const PAINT_F = `varying vec3 vRest; varying vec4 vCol; varying vec4 vSrf; flat varying vec2 vKind; uniform vec3 uPaint, uPaint2; uniform vec4 uPaintK; uniform vec4 uKit;`;
const PAINT = `
diffuseColor.rgb = mix(uPaint, uPaint2, vCol.r) * vCol.g; sRough = uPaintK.x; sMetal = mix(uPaintK.y, uPaintK.z, vCol.r); sOcc = vCol.a;
${PROJ}
#ifdef KIT_DETAIL
float kGrime = uPaintK.w;
float kScuff = vCol.b * uKit.y;
if (kGrime > 0.0 || kScuff > 0.01) {
  vec3 nz = texture2D(hgNoise, kUv * 0.9).rgb; vec3 gr = texture2D(hgGrime, kUv * 1.3).rgb; vec3 we = texture2D(hgWeather, kUv * vec2(0.8, 0.5)).rgb;
  float low = 1.0 - smoothstep(0.2, 0.95, vRest.y + (nz.r - 0.5) * 0.6);
  float film = saturate(kGrime * (0.12 + 0.95 * low) * (0.35 + nz.g * 0.8 + we.r * 0.5 + gr.r * 0.3) + kGrime * smoothstep(0.6, 1.0, kN.y) * 0.4 * smoothstep(0.3, 0.8, nz.b));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.29, 0.21) * (0.75 + 0.5 * gr.r), film * 0.75);
  sRough = mix(sRough, 0.9, film); sMetal *= 1.0 - film; kCoat = 1.0 - film;
  float sc = saturate(kScuff * 1.5 - 0.45 + (gr.b - 0.5) * 0.8 + (nz.r - 0.5) * 0.8);
  float scrape = saturate(sc * (gr.g * 2.5 + smoothstep(0.6, 0.85, we.g) * 0.7 + 0.1));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.16, 0.15, 0.14), vec3(0.5, 0.5, 0.5), gr.g), scrape * 0.85);
  sRough = mix(sRough, 0.6, scrape); sMetal = mix(sMetal, 0.6, scrape); kCoat *= 1.0 - scrape;
}
#endif`;

export class Mats {
  constructor(R) {
    this.R = R; this.cache = new Map(); this.full = !!R.tune; this.detail = null;
    this.q = R.q || { detail: 2 };
    this.rich = this.full && this.q.detail >= 1;
    const blank = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); blank.needsUpdate = true;
    this.tDetail = U(blank); this.uTile = U(TILE); this.noRest = { uRest: U(new THREE.Matrix4()), uRestOn: U(0) };
    this.lamps = U(Object.assign(new Array(16).fill(0), { 9: 3, 10: 1.2 }));
    if (this.rich) this.ready = this.loadDetail(); else this.ready = Promise.resolve();
  }

  async loadDetail() {
    try {
      const buf = await this.R.assets.buffer('assets/props/detail.webp');
      this.R.assets.forget?.(k => k === 'assets/props/detail.webp');
      const url = URL.createObjectURL(new Blob([buf], { type: 'image/webp' })), img = new Image(); img.src = url; await img.decode(); URL.revokeObjectURL(url);
      const S = this.q.detail < 2 ? 128 : 256, c = document.createElement('canvas'); c.width = c.height = S * 4;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S * 4, S * 4);
      const data = new Uint8Array(S * S * 4 * 16);
      for (let i = 0; i < 16; i++) data.set(x.getImageData((i % 4) * S, Math.floor(i / 4) * S, S, S).data, i * S * S * 4);
      const t = new THREE.DataArrayTexture(data, S, S, 16); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
      this.tDetail.value.dispose(); this.tDetail.value = t;
    } catch (e) { console.warn('props: detail', e.message); }
  }

  rest() { return { uRest: U(new THREE.Matrix4()), uRestOn: U(1) }; }
  treat(m, o) { if (this.full) this.R.treat(m, o); return m; }
  get(key, make) { let m = this.cache.get(key); if (!m) { m = make(); m.name = key; m.userData.shared = true; this.cache.set(key, m); } return m; }

  // o: { lamps: uniform, wear, dirt, tint, gain, bump, double, scatter }
  kit(o = {}) {
    const make = () => {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
      if (!this.full) { m.vertexColors = true; return m; }
      const def = this.rich ? '#define KIT_DETAIL\n' : '';
      const tint = new THREE.Color(o.tint ?? 0xffffff);
      return this.treat(m, { ...(o.scatter ? { scatter: o.scatter, trans: 0.1, scatterColor: '#ffe8d0' } : {}), ...(o.held ? { held: o.held } : {}), kind: 'plain', local: true, wear: o.wear ?? 0.5, dirt: o.dirt ?? 0.3, dust: o.dust ?? 0.05, grimeScale: o.grime ?? 3, imperfections: 0.8, edges: false,
        hook: { key: 'kit' + (this.rich ? 1 : 0), uniforms: { ...(o.rest || this.noRest), tDetail: this.tDetail, uTile: this.uTile, uLamp: o.lamps || this.lamps, uKit: U(new THREE.Vector4(o.bump ?? 1, 0, o.gain ?? 1, 0)), uTint: U(new THREE.Vector3(tint.r, tint.g, tint.b)) },
          vhead: VHEAD, vmain: VMAIN, fhead: def + FHEAD + (this.rich ? 'uniform mediump sampler2DArray tDetail; uniform float uTile[16];' : ''),
          sample: KIT, style: 'vKind.y < 0.5 ? 5.0 : vKind.y - 1.0', age: 'wear *= vKind.y < 0.5 ? 0.0 : 1.6; cav = (1.0 - sOcc) * 0.8; foot = 0.0;',
          after: 'diffuseColor.rgb *= uKit.z;', // gain lifts white linen past the usual albedo ceiling
          normal: NORMAL, emit: EMIT } });
    };
    return o.lamps || o.own ? make() : this.get(`kit|${o.wear}|${o.dirt}|${o.tint}|${o.double}|${o.bump}|${o.grime}|${o.dust}|${o.scatter}|${o.gain}`, make);
  }

  // o: { color, color2, metal, metal2, rough, grime }
  paint(o = {}) {
    const key = `paint|${o.color}|${o.color2}|${o.metal}|${o.rough}|${o.grime}`;
    const make = () => {
      const c = new THREE.Color(o.color ?? '#a0a4a8'), c2 = new THREE.Color(o.color2 ?? '#e8e8e4'), metal = o.metal ?? 0.5, rough = o.rough ?? 0.38;
      const m = this.q.detail >= 2 && this.full ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: rough, metalness: metal, clearcoat: 0.8, clearcoatRoughness: 0.1 })
        : new THREE.MeshStandardMaterial({ color: this.full ? 0xffffff : c, roughness: this.full ? rough * 0.7 : rough, metalness: metal });
      if (!this.full) return m;
      const u = { uPaint: U(new THREE.Vector3(c.r, c.g, c.b)), uPaint2: U(new THREE.Vector3(c2.r, c2.g, c2.b)), uPaintK: U(new THREE.Vector4(this.q.detail >= 2 ? rough : rough * 0.6, metal, o.metal2 ?? 0.1, o.grime || 0)), uKit: U(new THREE.Vector4()), ...(o.rest || this.noRest) };
      m.userData.u = u;
      return this.treat(m, { kind: 'car', local: true, wear: 0, dirt: 0.12, dust: 0, imperfections: 0.25, flakes: metal > 0.3 ? 0.5 : 0, edges: false, grimeScale: 1.2,
        hook: { key: 'paint' + (this.rich ? 1 : 0), uniforms: u, vhead: VHEAD, vmain: PAINT_V, fhead: (this.rich ? '#define KIT_DETAIL\n' : '') + PAINT_F,
          sample: 'float kCoat = 1.0;' + PAINT, aged: 'sCoat *= kCoat;', age: 'foot *= 0.4;' } });
    };
    return o.own ? make() : this.get(key, make);
  }

  glass(o = {}) {
    return this.get(`glass|${o.color}|${o.opacity}|${o.solid}`, () => {
      const col = new THREE.Color(o.color ?? '#1c2428'), op = o.opacity ?? 0.3;
      if (o.solid) return this.treat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.06, metalness: 0.6 }), { kind: 'none' });
      const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.04, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
      m.forceSinglePass = true; m.userData.noShadow = true;
      return this.treat(m, { kind: 'glass' });
    });
  }

  // Textured sheets: lettering, gauges, labels.
  decal(name, tex, o = {}) {
    return this.get('decal|' + name, () => {
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: o.rough ?? 0.5, metalness: 0, alphaTest: o.cut ?? 0.4, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      if (o.glow) { m.emissive.set(0xffffff); m.emissiveMap = tex; m.emissiveIntensity = o.glow; }
      if (!this.full) return m;
      return this.treat(m, { ...(o.scatter ? { scatter: o.scatter, trans: 0.1, scatterColor: '#ffe8d0' } : {}), kind: 'plain', local: true, wear: 0, dirt: o.dirt ?? 0.15, dust: 0, edges: false, grimeScale: 3, imperfections: 0.6,
        hook: { key: 'decal', uniforms: { ...this.noRest, uLamp: this.lamps, uKit: U(new THREE.Vector4()), uTint: U(new THREE.Vector3(1, 1, 1)) }, vhead: VHEAD, vmain: VMAIN, fhead: FHEAD,
          sample: 'diffuseColor.rgb *= vCol.rgb; sRough = vSrf.x; sMetal = vSrf.y; sOcc = vCol.a; diffuseColor.rgb *= mix(1.0, vCol.a, 0.35);',
          emit: `{ int ch = int(vSrf.w * 255.0 + 0.5); if (ch > 0) totalEmissiveRadiance += diffuseColor.rgb * uLamp[ch]; }` } });
    });
  }

  // Without the full renderer, colours move into a plain vertex colour attribute.
  fallback(g, group) {
    if (this.full || g.attributes.color || !g.attributes._col || group === 'paint') return;
    const a = g.attributes._col, out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { const k = 0.5 + 0.5 * a.getW(i); out[i * 3] = a.getX(i) ** 2.2 * k; out[i * 3 + 1] = a.getY(i) ** 2.2 * k; out[i * 3 + 2] = a.getZ(i) ** 2.2 * k; }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  }
}
