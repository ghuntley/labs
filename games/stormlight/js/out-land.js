// Land for outdoor places: painted ground underfoot, eroded country beyond it, and the rock that grows out of both.
import * as THREE from './three.js';
import { lib, loadTex, groundMat } from './models.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE } from './light.js';
import { SURF_STATE } from './surface.js';
import { tex as own, groundOpts } from './out-ground.js';
import { vn, gn, fb, fb3, n3, ss, clamp, lerp, col, hash1, rng } from './out-kit.js';

const f = v => (+v).toFixed(4);
const lin = name => new THREE.Color().setRGB(...(lib.avg[own(name)] || [0.5, 0.45, 0.4]), THREE.SRGBColorSpace);
/** Multiplier that turns a texture's average into the wanted colour. */
export const toward = (name, c) => { if (!c) return new THREE.Color(1, 1, 1); if (Array.isArray(c)) return new THREE.Color(...c); const a = lin(name), b = col(c); return new THREE.Color(b.r / a.r, b.g / a.g, b.b / a.b); };

// ------------------------------------------------------------------ painted ground
/** A top-down map over the play area. r: second surface, g: stain, b: standing water, a: shade or glow. */
export class Paint {
  constructor(size = 128, N = 256) { this.size = size; this.N = N; this.d = new Float32Array(N * N * 4); this.px = size / N; }
  fill(fn) { const N = this.N, o = [0, 0, 0, 0]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { o[0] = o[1] = o[2] = o[3] = 0; fn((i + 0.5) * this.px - this.size / 2, (j + 0.5) * this.px - this.size / 2, o); this.d.set(o, (j * N + i) * 4); } return this; }
  /** Soft blot in channel `ch`. */
  blot(ch, x, z, r, v = 1, { sx = 1, sz = 1, ry = 0, hard = 0.3, rough = 0.35, set = false } = {}) {
    const N = this.N, R = r * Math.max(sx, sz) * 1.4, c = Math.cos(ry), s = Math.sin(ry), to = q => (q / this.size + 0.5) * N;
    for (let j = Math.max(0, Math.floor(to(z - R))); j < Math.min(N, to(z + R)); j++) for (let i = Math.max(0, Math.floor(to(x - R))); i < Math.min(N, to(x + R)); i++) {
      const wx = (i + 0.5) * this.px - this.size / 2, wz = (j + 0.5) * this.px - this.size / 2, dx = wx - x, dz = wz - z;
      const d = Math.hypot((dx * c - dz * s) / sx, (dx * s + dz * c) / sz) / r + (vn(wx * 0.9, wz * 0.9) - 0.5) * rough * 2; if (d > 1) continue;
      const k = ss(1, hard, d), o = (j * N + i) * 4 + ch; this.d[o] = set ? lerp(this.d[o], v, k) : Math.max(this.d[o], v * k);
    }
    return this;
  }
  /** A worn track along points. */
  track(ch, pts, w, v = 1, o = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (w * 0.5));
      for (let k = 0; k <= n; k++) { const t = k / n; this.blot(ch, lerp(ax, bx, t), lerp(az, bz, t), w, v, { hard: 0.4, rough: 0.3, ...o }); }
    }
    return this;
  }
  at(ch, x, z) { const N = this.N, i = clamp(Math.floor((x / this.size + 0.5) * N), 0, N - 1), j = clamp(Math.floor((z / this.size + 0.5) * N), 0, N - 1); return this.d[(j * N + i) * 4 + ch]; }
  tex() {
    const t = (this.t = new THREE.DataTexture(new Uint8Array(this.d.length), this.N, this.N)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; this.flush(); return t;
  }
  /** Sends later painting to the screen. */
  flush() { if (!this.t) return; const u = this.t.image.data; for (let i = 0; i < u.length; i++) u[i] = clamp(this.d[i], 0, 1) * 255; this.t.needsUpdate = true; }
}

/**
 * Ground for the play area: the shared relief surface, steered by a painted map.
 * o: tile, ca, cb (colours), stain (colour), glow (ember colour), rough.
 */
export async function floorMat(a, b, P, o = {}) {
  const sc = toward(b, o.cb), m = await groundMat(own(a), own(b), { rough: o.rough ?? 1.2, tile: o.tile || 5, splatC: [sc.r, sc.g, sc.b], ...groundOpts(a), ...(o.mat || {}) });
  m.color.copy(toward(a, o.ca));
  const t = P.tex(), u = { tPaint: { value: t }, uPaintS: { value: 1 / P.size }, uStain: { value: col(o.stain || [0.6, 0.55, 0.5]).clone() }, uEmber: { value: col(o.glow || [0, 0, 0]).clone() } };
  P.ember = u.uEmber.value;
  const was = m.onBeforeCompile, key = m.customProgramCacheKey, glow = !!o.glow;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r); Object.assign(sh.uniforms, u);
    let fs = sh.fragmentShader;
    if (!fs.includes('vSplat') || !fs.includes('float spl = gSpl;') || !fs.includes('float pool =') || !fs.includes('float ao = vao')) return;
    fs = fs.replace('varying float vSplat;', `varying float vSplat; uniform sampler2D tPaint; uniform float uPaintS; uniform vec3 uStain, uEmber;`)
            .replace(/(vec3 wP = vW; float camD = length\(vViewPosition\);)/, '$1 vec4 pnt = texture2D(tPaint, vW.xz*uPaintS + 0.5);');
    fs = fs.replace(/gSpl = smoothstep\(([^;]*)vSplat([^;]*);/, 'gSpl = smoothstep($1pnt.r$2;');
    fs = fs.replace(/(float pool = [^;]*;)/, `$1
      float pN = texture2D(uMacro, vW.xz*0.23).b - 0.5;
      ${o.lush ? `{ // drifts of fresher and drier growth
        vec3 dr = texture2D(uMacro, vW.xz*0.031 + 0.4).rgb, dr2 = texture2D(uMacro, vW.xz*0.13).rgb;
        float gk = ${o.lush === 2 ? 'spl' : '1.0 - spl'};
        vec3 hue = mix(vec3(0.86, 1.02, 0.9), vec3(1.22, 1.04, 0.86), smoothstep(0.38, 0.62, dr.r))*(0.82 + 0.36*dr2.g);
        diffuseColor.rgb *= mix(vec3(1.0), hue, gk); }` : ''}
      float stain = smoothstep(0.1, 0.9, pnt.g + pN*0.5*(pnt.g*4.0 > 1.0 ? 1.0 : pnt.g*4.0) + (dep - 0.4)*0.25*step(0.02, pnt.g));
      diffuseColor.rgb *= mix(vec3(1.0), uStain, stain);
      float pud = pnt.b + pN*0.25 + (dep - 0.5)*0.12;
      float damp_ = smoothstep(0.15, 0.45, pud)*step(0.03, pnt.b), stand = smoothstep(0.5, 0.56, pud)*step(0.03, pnt.b);
      diffuseColor.rgb *= 1.0 - damp_*0.3 - stand*0.25; wet = max(wet, damp_*0.5); pool = max(pool, stand*0.8);`);
    fs = fs.replace('reflectedLight.indirectSpecular *= 1.0 - uShut*0.6;', 'reflectedLight.indirectSpecular *= (1.0 - uShut*0.6)*mix(1.0, 0.45, stand);');
    if (glow && o.seam) fs = fs.replace('pool = max(pool, stand*0.8);', `pool = max(pool, stand*0.8);
      // light seeping up through fissures
      vec2 jag = (texture2D(uMacro, vW.xz*0.21).rg - 0.5)*0.012 + (texture2D(uMacro, vW.xz*0.9).gb - 0.5)*0.004;
      vec2 sq = vW.xz*0.035 + jag;
      float fis = 1.0 - abs(texture2D(uMacro, sq).r*2.0 - 1.0), fis2 = 1.0 - abs(texture2D(uMacro, sq*1.9 + 0.5).g*2.0 - 1.0);
      float gap = smoothstep(0.42, 0.58, texture2D(uMacro, vW.xz*0.07 + 0.3).b);
      float emberK = pnt.a*gap*(smoothstep(0.988, 1.0, fis) + smoothstep(0.992, 1.0, fis2)*0.6 + smoothstep(0.93, 1.0, fis)*0.06 + smoothstep(0.6, 0.9, dep)*0.03)*(0.75 + 0.25*sin(uTime*0.8 + vW.x*0.4));`).replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance += uEmber*emberK;\n#include <lights_physical_fragment>');
    else if (glow) fs = fs.replace('pool = max(pool, stand*0.8);', `pool = max(pool, stand*0.8);
      float emb = pnt.a*smoothstep(0.62, 0.8, texture2D(uMacro, vW.xz*1.7).g*0.6 + texture2D(uMacro, vW.xz*0.43 + 0.2).r*0.5 + dep*0.15)*(0.7 + 0.3*sin(uTime*2.0 + pN*30.0));
      float emberK = emb;`).replace('#include <lights_physical_fragment>', 'totalEmissiveRadiance += uEmber*emberK;\n#include <lights_physical_fragment>');
    else fs = fs.replace('float ao = vao', 'float ao = (1.0 - pnt.a*0.6)*vao');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => key.call(m) + '|paint' + glow + (o.lush || 0) + (o.seam ? 's' : '');
  m.addEventListener('dispose', () => t.dispose());
  return m;
}

// ------------------------------------------------------------------ country and rock
/**
 * Surface for land beyond the play area and for bare rock. Textures are laid on in world space from three sides.
 * Vertex colour tints, its alpha shades; uv.x is how much of the second surface shows, uv.y how much bare rock is forced.
 * o: a, b, rock (textures), ca, cb, cr (colours), tile, rtile, slope [lo, hi], strata, snow [y, k], top (cover colour on ledges), fog, deep [top, depth].
 */
export async function landMat(o = {}) {
  const a = own(o.a || 'ground'), b = own(o.b || o.a || 'ground'), r = own(o.rock || 'cliff');
  const [ta, na, tb, nb, tr, nr] = await Promise.all([loadTex(a, true), loadTex(a + '_n'), loadTex(b, true), loadTex(b + '_n'), loadTex(r, true), loadTex(r + '_n')]);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  const avg = lin(r), lum = avg.r * 0.3 + avg.g * 0.6 + avg.b * 0.1, grey = new THREE.Color(lum, lum, lum).lerp(avg, 0.55);
  const cr = !o.cr ? new THREE.Color(1, 1, 1) : Array.isArray(o.cr) ? col(o.cr).clone() : new THREE.Color(col(o.cr).r / grey.r, col(o.cr).g / grey.g, col(o.cr).b / grey.b);
  const tile = o.tile || 6, rtile = o.rtile || 12, hi = SURF_STATE.q.detail > 1;
  const u = {
    tA: { value: ta }, tAN: { value: na }, tB: { value: tb }, tBN: { value: nb }, tR: { value: tr }, tRN: { value: nr }, tNz: { value: lib.noise }, uWet: lib.wet,
    uCA: { value: toward(a, o.ca) }, uCB: { value: toward(b, o.cb) }, uCR: { value: cr }, uRA: { value: new THREE.Vector3(avg.r, avg.g, avg.b) },
    uS1: { value: col(o.s1 || [1.15, 1.02, 0.9]).clone() }, uS2: { value: col(o.s2 || [0.78, 0.8, 0.86]).clone() },
    uTop: { value: col(o.top || [0.1, 0.12, 0.05]).clone() }, uTopK: { value: o.top ? o.topK ?? 0.8 : 0 },
    uP: { value: new THREE.Vector4(1 / tile, 1 / rtile, (o.slope || [0.62, 0.8])[0], (o.slope || [0.62, 0.8])[1]) },
    uQ: { value: new THREE.Vector4(o.strata ?? 1, o.fog ?? 1, o.snow ? o.snow[0] : 1e5, o.snow ? o.snow[1] : 0) },
    uD: { value: new THREE.Vector4(o.deep ? o.deep[0] : 0, o.deep ? o.deep[1] : 0, o.deep ? o.deep[2] ?? 12 : 0, o.bump ?? 1) },
    uHaze: { value: new THREE.Vector4(o.haze?.[0] ?? 0, o.haze?.[1] ?? 60, o.haze?.[2] ?? 0, o.sat ?? 1) },
    uFields: { value: o.fields || 0 }, tCr: { value: o.woods || lib.noise },
  };
  m.userData.raw = true; m.userData.u = u; m.userData.tile = 1;
  m.userData.albedo = (o.solid ? grey.clone().multiply(cr) : lin(a).multiply(u.uCA.value)).toArray().map(v => clamp(v, 0.03, 0.8));
  const solid = !!o.solid, fields = !!o.fields, air = !!o.air;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLW; varying vec3 vLN; varying vec2 vLM;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 mm = modelMatrix;
      #ifdef USE_INSTANCING
      mm = modelMatrix*instanceMatrix;
      #endif
      vLW = (mm*vec4(transformed, 1.0)).xyz; vLN = normalize(mat3(mm)*objectNormal); vLM = uv; }`);
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vLW; varying vec3 vLN; varying vec2 vLM;
      uniform sampler2D tA, tAN, tB, tBN, tR, tRN, tNz, tCr; ${o.woods ? o.woodsGlsl : ''} uniform float uWet, uTopK, uFields; uniform vec3 uCA, uCB, uCR, uRA, uS1, uS2, uTop; uniform vec4 uP, uQ, uD, uHaze;
      ${LIGHT_PARS}
      vec3 lnz(vec2 p){ return texture2D(tNz, p).rgb; }
      float lh(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }`);
    fs = fs.replace('#include <map_fragment>', `
      vec3 wP = vLW; vec3 gW = normalize(vLN); ${o.side ? 'gW *= gl_FrontFacing ? 1.0 : -1.0;' : ''}
      float camD = length(vViewPosition); float farK = smoothstep(40.0, 400.0, camD);
      vec3 n1 = lnz(wP.xz*0.0021 + wP.y*0.0013), n2 = lnz(wP.xz*0.017 + wP.y*0.011), n3_ = lnz(wP.xz*0.11 + wP.y*0.07);
      // bare rock on steep faces
      float steep = 1.0 - smoothstep(uP.z, uP.w, gW.y + (n2.r - 0.5)*0.25 + (n3_.g - 0.5)*0.12);
      float rk = ${solid ? 'max(steep, vLM.y)' : 'max(steep, smoothstep(0.3, 0.7, max(vLM.y, 0.0) + (n2.g - 0.5)*0.5))'};
      vec3 bw = pow(abs(gW), vec3(5.0)); bw /= (bw.x + bw.y + bw.z);
      vec3 rc = vec3(0.0), rn = vec3(0.0); float rr = 0.9;
      if (rk > 0.01) {
        float sc = uP.y;
        vec2 ux = vec2(wP.z, -wP.y)*sc, uz = vec2(wP.x, -wP.y)*sc + 0.37, uy = wP.xz*sc;
        vec3 cx = texture2D(tR, ux).rgb, cz = texture2D(tR, uz).rgb, cy = texture2D(tR, uy).rgb;
        vec3 nx_ = texture2D(tRN, ux).rgb, nz_ = texture2D(tRN, uz).rgb, ny_ = texture2D(tRN, uy).rgb;
        rc = cx*bw.x + cz*bw.z + cy*bw.y; rr = nx_.b*bw.x + nz_.b*bw.z + ny_.b*bw.y;
        vec2 ax = nx_.xy*2.0 - 1.0, az = nz_.xy*2.0 - 1.0, ay = ny_.xy*2.0 - 1.0;
        rn = vec3(0.0, ax.y, ax.x)*bw.x + vec3(az.x, az.y, 0.0)*bw.z + vec3(ay.x, 0.0, -ay.y)*bw.y;
        ${hi || o.big ? `vec2 ux2 = ux*0.17 + 0.5, uz2 = uz*0.17 + 0.1; float side = bw.x + bw.z + 1e-3, wx = bw.x/side;
        vec3 c2 = mix(texture2D(tR, uz2).rgb, texture2D(tR, ux2).rgb, wx);
        rc = mix(rc, c2, (0.3 + 0.5*farK)*(1.0 - bw.y)); vec2 a2x = texture2D(tRN, ux2).xy*2.0 - 1.0, a2z = texture2D(tRN, uz2).xy*2.0 - 1.0;
        rn += (vec3(0.0, a2x.y, a2x.x)*bw.x + vec3(a2z.x, a2z.y, 0.0)*bw.z)*(0.8 + farK);` : ''}
        // strata run level through the whole country
        float along = wP.x*0.6 + wP.z*0.8, wy = wP.y + wP.x*0.06 + (n1.r - 0.5)*30.0 + (n2.g - 0.5)*3.0;
        float s1 = lnz(vec2(along*0.0004, wy*0.009)).g, s2 = lnz(vec2(along*0.0013 + 0.3, wy*0.05)).r, s3 = lnz(vec2(along*0.004, wy*0.21)).b;
        vec3 band = mix(uS2, uS1, smoothstep(0.38, 0.62, s1))*(0.82 + 0.36*s2)*(0.9 + 0.2*s3);
        float lum = dot(rc, vec3(0.3, 0.6, 0.1))/max(dot(uRA, vec3(0.3, 0.6, 0.1)), 0.01);
        rc = mix(vec3(dot(uRA, vec3(0.3, 0.6, 0.1)))*lum, rc, 0.55)*uCR;
        rc *= mix(vec3(1.0), band, uQ.x*(1.0 - 0.6*farK)*(0.5 + n1.b));
        float drip = lnz(vec2(along*0.045, wP.y*0.004)).b; rc *= 0.84 + 0.32*drip;
      }
      vec3 gc = vec3(0.0), gnm = vec3(0.0); float gr = 0.95;
      if (rk < 0.99) {
        vec2 uv = wP.xz*uP.x; mat2 turn = mat2(0.8, 0.6, -0.6, 0.8)*0.19;
        float sp = smoothstep(0.38, 0.62, vLM.x*${fields ? '1.25' : '1.0'} + (n2.r - 0.5)*0.8 + (n3_.r - 0.5)*0.4);
        vec3 ca = texture2D(tA, uv).rgb, cb = texture2D(tB, uv*0.8).rgb;
        vec3 na_ = texture2D(tAN, uv).rgb, nb_ = texture2D(tBN, uv*0.8).rgb;
        float fk = smoothstep(25.0, 140.0, camD);
        if (fk > 0.0) { ca = mix(ca, texture2D(tA, turn*uv + 0.37).rgb, 0.65*fk); cb = mix(cb, texture2D(tB, turn*uv*1.3).rgb, 0.6*fk); }
        gc = mix(ca*uCA, cb*uCB, sp)*(0.76 + 0.48*lnz(wP.xz*0.013).r);
        gc *= mix(vec3(1.0), mix(vec3(0.8, 0.78, 0.8), vec3(1.15, 1.1, 1.04), smoothstep(0.3, 0.7, n1.g)), 0.4 + 0.6*fk);
        vec3 nn = mix(na_, nb_, sp); gr = nn.b; vec2 an = nn.xy*2.0 - 1.0; gnm = vec3(an.x, 0.0, -an.y);
        ${fields ? `// strips of worked land, each with its own crop and furrows, hedged in
        vec2 fq = mat2(0.94, 0.34, -0.34, 0.94)*wP.xz + (n1.rg - 0.5)*18.0 + (n2.rg - 0.5)*2.0; vec2 big = floor(fq/vec2(110.0, 80.0)); float hb = lh(big);
        vec2 cs = hb < 0.5 ? vec2(22.0 + hb*30.0, 40.0) : vec2(40.0, 16.0 + (hb - 0.5)*30.0); vec2 cell = floor(fq/cs) + hb*17.0; float hsh = lh(cell);
        vec2 in_ = fract(fq/cs); vec2 ed2 = min(in_, 1.0 - in_)*cs; float edge = min(ed2.x, ed2.y);
        float along = hb < 0.5 ? fq.x : fq.y, rows = 0.5 + 0.5*sin(along*3.0); rows = mix(rows, 0.5, smoothstep(60.0, 200.0, camD));
        hsh = mix(hsh, hb, 0.3);
        vec3 crop = hsh < 0.25 ? vec3(0.08, 0.10, 0.04) : hsh < 0.45 ? vec3(0.14, 0.13, 0.06) : hsh < 0.65 ? vec3(0.22, 0.17, 0.09) : hsh < 0.85 ? vec3(0.15, 0.105, 0.07) : vec3(0.065, 0.085, 0.04);
        crop = mix(crop, gc, 0.2);
        float fm = smoothstep(0.6, 0.8, vLM.x)*uFields*step(0.25, hb*0.6 + lh(cell + 7.0)*0.4);
        float streak = lnz(vec2(along*0.08, (hb < 0.5 ? fq.y : fq.x)*0.01)).g;
        vec3 fc = crop*(0.9 + 0.2*rows)*(0.85 + 0.3*streak)*(0.85 + 0.3*n3_.r)*(0.85 + 0.3*n2.r);
        float hedge = (1.0 - smoothstep(0.5, 1.6 + camD*0.004, edge + (n3_.g - 0.5)*1.5))*step(0.5, lh(cell + 3.0));
        fc = mix(fc*mix(0.8, 1.0, smoothstep(0.0, 2.5, edge)), vec3(0.035, 0.045, 0.02)*(0.6 + 0.8*n3_.b), hedge*0.7);
        gc = mix(gc, fc, fm*0.85); gnm *= 1.0 - fm*0.6;` : ''}
      }
      ${air ? `// seen from the air: mottling at every scale, and relief too fine for the mesh
      { vec3 m1 = lnz(wP.xz*0.0061 + 0.3), m2 = lnz(wP.xz*0.043 + 0.7);
        gc *= (0.72 + 0.56*m1.r)*(0.85 + 0.3*m2.g); gc *= mix(vec3(1.08, 1.0, 0.9), vec3(0.9, 1.0, 1.0), smoothstep(0.35, 0.65, m1.g));
        vec2 e = vec2(0.004, 0.0), q = wP.xz*0.011; float h0 = lnz(q).r; gnm += vec3(h0 - lnz(q + e.xy).r, 0.0, h0 - lnz(q + e.yx).r)*${f(o.air)}; }` : ''}
      ${o.woods ? `// woodland: packed crowns, carried in negative uv.y
      { float wk = -vLM.y; if (wk > 0.02) {
        vec4 c1 = texture2D(tCr, wP.xz/70.0), c2 = texture2D(tCr, mat2(0.8, 0.6, -0.6, 0.8)*wP.xz/23.0);
        float hh = c1.b*0.7 + c2.b*0.3, cov = smoothstep(0.35, 0.6, wk + (c1.b - 0.5)*0.5 + (n2.r - 0.5)*0.4)*(1.0 - rk);
        vec3 wc = crownC(c1.a, hh, smoothstep(0.35, 0.65, lnz(wP.xz*0.004).r));
        gc = mix(gc, wc, cov); gnm = mix(gnm, vec3(c1.r - 0.5 + (c2.r - 0.5)*0.5, 0.0, c1.g - 0.5 + (c2.g - 0.5)*0.5)*1.8, cov); } }` : ''}
      vec3 alb = mix(gc, rc, rk)*vColor.rgb; vec3 pert = mix(gnm, rn, rk)*uD.w; float rgh = ${o.gloss ? `clamp(mix(gr, rr, rk)*${f(o.gloss)}, 0.12, 1.0)` : 'clamp(mix(gr, rr, rk)*1.15, 0.5, 1.0)'};
      // growth or dust settled on ledges
      float ledge = smoothstep(0.55, 0.85, gW.y + pert.y*0.3 + (n2.b - 0.5)*0.5 + (n3_.g - 0.5)*0.3)*uTopK;
      alb = mix(alb, uTop*(0.6 + 0.8*n3_.r)*(0.7 + 0.6*n2.r), ledge);
      // snow lies on the gentler high ground
      float snw = uQ.w*smoothstep(uQ.z - 40.0, uQ.z + 60.0, wP.y + (n1.b - 0.5)*120.0 + (n2.r - 0.5)*50.0)*smoothstep(${f(0.35 - (o.snow?.[2] || 0))}, ${f(0.7 - (o.snow?.[2] || 0))}, gW.y + (n2.g - 0.5)*0.5 + pert.y*0.4);
      alb = mix(alb, vec3(0.72, 0.76, 0.84)*(0.9 + 0.15*n3_.r), snw); pert *= 1.0 - snw*0.6; rgh = mix(rgh, 0.6, snw);
      float l0 = dot(alb, vec3(0.3, 0.6, 0.1)); alb = mix(vec3(l0), alb, uHaze.w);
      float wetK = uWet*(0.5 + 0.4*smoothstep(0.5, 0.9, gW.y)); alb *= 1.0 - wetK*0.35; rgh = mix(rgh, 0.35, wetK);
      diffuseColor.rgb = alb;
      float lao = vColor.a; vec4 fld = fieldAt(wP);
      if (uD.y > 0.0) { float below = max(uD.x - wP.y, 0.0); float reach = uD.z*uSunW.y/max(length(uSunW.xz), 0.05)*1.3 + 1.0 + (n2.r - 0.5)*5.0;
        gSunVis *= 1.0 - smoothstep(reach*0.75, reach*1.25, below); float dp = 1.0 - smoothstep(0.0, uD.y, below); lao *= 0.06 + 0.94*dp*dp; gSunVis *= dp; }
      vec3 wN = normalize(gW + pert);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wN, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', (o.gloss ? '#include <lights_physical_fragment>' : '#include <lights_physical_fragment>\nmaterial.specularF90 = mix(0.35, 1.0, wetK); material.specularColor *= 0.7; material.specularColorBlended = material.specularColor;'));
    fs = litShader(fs, false).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${BOUNCE}`)
      .replace('#include <aomap_fragment>', `{ float ao = lao*(1.0 - fld.a*0.7); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*(1.0 - uShut*0.6)*0.7; reflectedLight.directDiffuse *= mix(1.0, ao, 0.5); reflectedLight.directSpecular *= ao; }`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
      { float fd = fogDensity*uQ.y; float ff = 1.0 - exp(-fd*fd*vFogDepth*vFogDepth);
        // haze pools in the low ground between ridges
        float low = uHaze.z*(1.0 - smoothstep(uHaze.x, uHaze.x + uHaze.y, wP.y))*smoothstep(60.0, 700.0, vFogDepth);
        ff = 1.0 - (1.0 - ff)*(1.0 - low);
        vec3 vd = normalize(wP - cameraPosition); float sunw = pow(max(dot(vd, uSunW), 0.0), 6.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*(1.0 + sunw*0.5*uQ.y), ff); }
      #endif`);
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => ['land', solid, fields, hi, !!o.big, !!o.side, o.air || 0, o.snow?.[2] || 0, o.gloss || 0, !!o.woods].join();
  return m;
}

// ------------------------------------------------------------------ height fields
/** Eroded uplands in 0..1: sharp crests, gullies running off them, and softer ground between. */
export function upland(x, z, seed = 0, o = 5) {
  const wx = x + gn(x * 0.7 + seed, z * 0.7) * 0.35, wz = z + gn(x * 0.7, z * 0.7 + seed + 9) * 0.35;
  let s = 0, a = 0.55, w = 1, px = wx + seed, pz = wz, dx = 0, dz = 0, tot = 0;
  for (let i = 0; i < o; i++) {
    const e = 0.05, n = gn(px, pz), gx = (gn(px + e, pz) - n) / e, gz = (gn(px, pz + e) - n) / e;
    dx += gx * 0.35; dz += gz * 0.35;
    let r = 1 - Math.min(1, Math.abs(n) * 1.3); r = r * r * w; w = clamp(r * 1.7, 0.15, 1);
    s += (r * a) / (1 + (dx * dx + dz * dz) * 0.12); tot += a; a *= 0.5;
    const t = px * 1.6 - pz * 1.2; pz = px * 1.2 + pz * 1.6 + 4.1; px = t + 2.3;
  }
  return clamp((s / tot) * 1.5, 0, 1.3);
}

/**
 * Lays ground over the whole view: a fine inner sheet on the shared surface and coarser country out to the horizon.
 * o: h(x, z), floor {a, b, ...}, paint, land {...}, cover(x, z, y, ny) second surface, rock(x, z, y, ny), tint(c, x, z, y, ny), inner, reach.
 */
export async function layLand(O, o) {
  const { W } = O, hi = O.hi, inner = o.inner || 56, reach = o.reach || 1900;
  const [fm, lm] = await Promise.all([floorMat(o.floor.a, o.floor.b, o.paint, o.floor), landMat({ a: o.floor.a, b: o.floor.b, ca: o.floor.ca, cb: o.floor.cb, tile: o.floor.tile || 5, big: true, ...o.land })]);
  W.groundTex = own(o.floor.a); W.h = o.h; O.land = lm; O.paint = o.paint;
  // axis samples: even inside, widening outside
  const nIn = hi ? 72 : 44, nOut = hi ? 72 : 44, ax = [];
  const step = (inner * 2) / nIn; let g = 1.05;
  for (let it = 0; it < 40; it++) { let s = 0, d = step; for (let i = 0; i < nOut; i++) { d *= g; s += d; } g += (inner + s < reach ? 1 : -1) * 0.02 / (1 + it * 0.3); }
  const outs = []; { let s = inner, d = step; for (let i = 0; i < nOut; i++) { d *= g; s += d; outs.push(s); } }
  for (let i = nOut - 1; i >= 0; i--) ax.push(-outs[i]);
  for (let i = 0; i <= nIn; i++) ax.push(-inner + i * step);
  ax.push(...outs);
  const N = ax.length, H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = o.h(ax[i], ax[j]);
  const pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), c4 = new Float32Array(N * N * 4), uv = new Float32Array(N * N * 2), c = new THREE.Color();
  const at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = ax[i], z = ax[j], y = H[k];
    const i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(N - 1, j + 1);
    let nx = -(at(i1, j) - at(i0, j)) / (ax[i1] - ax[i0]), nz = -(at(i, j1) - at(i, j0)) / (ax[j1] - ax[j0]); const l = Math.hypot(nx, 1, nz); nx /= l; nz /= l; const ny = 1 / l;
    pos.set([x, y, z], k * 3); nor.set([nx, ny, nz], k * 3);
    // hollows gather shade
    let occ = 0; for (const s of [2, 5, 11]) { const span = (ax[Math.min(N - 1, i + s)] - ax[Math.max(0, i - s)]) * 0.5 + 1e-3; occ += clamp(((at(i + s, j) + at(i - s, j) + at(i, j + s) + at(i, j - s)) / 4 - y) / span, -0.3, 0.8); }
    const ao = clamp(1 - occ * 0.9, 0.35, 1.15);
    c.setRGB(1, 1, 1); o.tint?.(c, x, z, y, ny); if (occ < 0) c.multiplyScalar(1 - occ * 0.25);
    c4.set([c.r, c.g, c.b, Math.min(1, ao)], k * 4);
    const inside = Math.max(Math.abs(x), Math.abs(z)) < o.paint.size / 2 - 2;
    uv[k * 2] = inside && !o.coverOut ? o.paint.at(0, x, z) : o.cover ? o.cover(x, z, y, ny) : o.paint.at(0, x, z); uv[k * 2 + 1] = o.rock ? o.rock(x, z, y, ny) : 0;
  }
  const inI = [], outI = [], lo = nOut, hiI = nOut + nIn;
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const a = j * N + i, b = a + 1, d = a + N, e = d + 1, T = i >= lo && i < hiI && j >= lo && j < hiI ? inI : outI;
    if (Math.abs(H[a] - H[e]) < Math.abs(H[b] - H[d])) T.push(a, d, e, a, e, b); else T.push(a, d, b, b, d, e);
  }
  const cut = (I, four) => {
    const map = new Int32Array(N * N).fill(-1); let n = 0; const idx = new Uint32Array(I.length);
    for (let q = 0; q < I.length; q++) { if (map[I[q]] < 0) map[I[q]] = n++; idx[q] = map[I[q]]; }
    const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * (four ? 4 : 3)), U = new Float32Array(n * 2), S = new Float32Array(n), tile = o.floor.tile || 5;
    for (let k = 0; k < N * N; k++) { const m = map[k]; if (m < 0) continue; for (let q = 0; q < 3; q++) { P[m * 3 + q] = pos[k * 3 + q]; Nn[m * 3 + q] = nor[k * 3 + q]; }
      if (four) { for (let q = 0; q < 4; q++) C[m * 4 + q] = c4[k * 4 + q]; U[m * 2] = uv[k * 2]; U[m * 2 + 1] = uv[k * 2 + 1]; }
      else { for (let q = 0; q < 3; q++) C[m * 3 + q] = c4[k * 4 + q] * (0.6 + 0.4 * c4[k * 4 + 3]); U[m * 2] = P[m * 3] / tile; U[m * 2 + 1] = P[m * 3 + 2] / tile; S[m] = uv[k * 2]; } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, four ? 4 : 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (!four) G.setAttribute('splat', new THREE.BufferAttribute(S, 1)); G.setIndex(new THREE.BufferAttribute(idx, 1)); return G;
  };
  const A = new THREE.Mesh(cut(inI, false), fm); A.receiveShadow = true; W.add(A);
  const Bm = new THREE.Mesh(cut(outI, true), lm); Bm.receiveShadow = true; Bm.castShadow = !!o.cast; W.add(Bm);
  // what is drawn, so that things sit on the mesh rather than the function behind it
  const find = v => { if (Math.abs(v) <= inner) return nOut + (v + inner) / step; let a = 0, b = nOut - 1; const q = Math.abs(v); while (a < b) { const m = (a + b) >> 1; if (outs[m] < q) a = m + 1; else b = m; } const p = a ? outs[a - 1] : inner, t = a + clamp((q - p) / (outs[a] - p), 0, 1); return v > 0 ? hiI + t : lo - t; };
  O.surf = (x, z) => { const fi = find(x), fj = find(z), i = Math.min(N - 2, Math.floor(fi)), j = Math.min(N - 2, Math.floor(fj)), u = fi - i, v = fj - j; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  W.h = (x, z) => (Math.abs(x) < inner && Math.abs(z) < inner ? o.h(x, z) : O.surf(x, z));
  return lm;
}

/** A ring of country for places whose middle is built some other way. */
export function ringLand(O, mat, h, { r0 = 200, r1 = 2000, seg = 192, rings = 48, tint, cover, rock } = {}) {
  if (!O.hi) { seg = Math.round(seg * 0.6); rings = Math.round(rings * 0.6); }
  const pos = [], c4 = [], uv = [], idx = [], c = new THREE.Color(), W = seg + 1, H = [];
  for (let j = 0; j <= rings; j++) { const r = r0 * (r1 / r0) ** (j / rings); for (let i = 0; i <= seg; i++) { const a = ((i % seg) / seg) * 6.2832, x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z, r); H.push(y); pos.push(x, y, z); } }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
  const Nn = G.attributes.normal;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const k = j * W + i, x = pos[k * 3], y = H[k], z = pos[k * 3 + 2], ny = Nn.getY(k);
    let occ = 0; for (const s of [2, 5]) { const A = H[j * W + ((i + s) % seg)], B = H[j * W + ((i - s + seg) % seg)], C = H[Math.min(rings, j + s) * W + i], D = H[Math.max(0, j - s) * W + i]; const span = (Math.hypot(x, z) * 6.28 * s) / seg; occ += clamp(((A + B + C + D) / 4 - y) / span, -0.3, 0.8); }
    c.setRGB(1, 1, 1); tint?.(c, x, z, y, ny); c4.push(c.r, c.g, c.b, clamp(1 - occ, 0.4, 1)); uv.push(cover ? cover(x, z, y, ny) : 0.3, rock ? rock(x, z, y, ny) : 0);
  }
  G.setAttribute('color', new THREE.Float32BufferAttribute(c4, 4)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.Mesh(G, mat); O.W.add(m); return m;
}

// ------------------------------------------------------------------ rock formations
/**
 * A weathered rock mass standing in the current frame: fractured sides, ledged strata and a broken top.
 * o: r, h, sx, sz, top (0..1 taper), seed, lean [x, z], rough, beds (ledge height), seg, rings, c, skirt, cap.
 */
export function crag(g, o) {
  const { r = 4, h = 10, sx = 1, sz = 1, top = 0.6, seed = 1, lean = [0, 0], rough = 0.3, beds = 2.2, skirt = 0.35, sink = 1.5 } = o;
  const seg = o.seg || clamp(Math.round(r * 5), 10, 36), rings = o.rings || clamp(Math.round(h / (beds * 0.45)), 6, 30), R = rng(seed * 977 + 13);
  // fracture planes give each mass its own angular plan
  const cuts = Array.from({ length: o.cuts || 7 }, () => [R() * 6.283, R.range(0.62, 0.95)]);
  const plan = a => { let k = 1.25; for (const [ca, d] of cuts) { const cs = Math.cos(a - ca); if (cs > 0.2) k = Math.min(k, d / cs); } return k * (1 + gn(Math.cos(a) * 1.3 + seed * 3.1, Math.sin(a) * 1.3) * rough); };
  const nb = Math.ceil(h / beds) + 2, ledge = Array.from({ length: nb }, () => R.range(-1, 1)), tilt = [R.range(-0.12, 0.12), R.range(-0.12, 0.12)];
  const P = [], AO = [], pl = Array.from({ length: seg }, (_, i) => plan((i / seg) * 6.2832));
  const prof = o.prof || (t => lerp(1, top, t ** (o.pow || 1.2)));
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y0 = -sink + t * (h + sink), row = [], ar = [];
    for (let i = 0; i < seg; i++) {
      const a = (-i / seg) * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
      const yy = y0 + (ca * tilt[0] + sa * tilt[1]) * r, bt = (yy + 20) / beds, bi = Math.floor(bt), bf = bt - bi;
      const L0 = ledge[((bi % nb) + nb) % nb], L1 = ledge[(((bi + 1) % nb) + nb) % nb];
      const step = lerp(L0, L1, ss(0.75, 1, bf)) * (o.ledge ?? 0.06);
      const flute = fb3(ca * 2.6 + seed, (t * h * 0.05) / Math.max(1, r * 0.3), sa * 2.6, 3), chip = n3(ca * r * 0.5 + seed, y0 * 0.5, sa * r * 0.5);
      const k = prof(t) * (pl[i] + step + flute * rough * 0.6 + chip * 0.05) + skirt * (1 - ss(0, 0.22, t)) ** 2;
      const rr = Math.max(0.02, r * k);
      row.push([ca * rr * sx + lean[0] * t * t * h, y0 + (j === rings ? chip * r * 0.12 : 0), sa * rr * sz + lean[1] * t * t * h]);
      ar.push(clamp(0.72 + flute * 0.7 + step * 2.5 - (bf > 0.7 && L1 > L0 ? 0.2 : 0), 0.4, 1) * (0.6 + 0.4 * ss(0, 0.15, t)));
    }
    P.push(row); AO.push(ar);
  }
  // broken crown
  const last = P[rings], cx = lean[0] * h, cz = lean[1] * h, crown = o.crown ?? r * top * 0.35;
  for (const [q, up] of [[0.62, 0.7], [0.25, 1], [0, 1.05]]) { P.push(last.map((p, i) => [lerp(cx, p[0], q), p[1] + crown * up * (0.6 + 0.8 * vn(i * 0.7 + seed, q * 9)) * (q ? 1 : 1), lerp(cz, p[2], q)])); AO.push(last.map(() => 1)); }
  const C = col(o.c);
  g.grid('crag', P, C, { close: true, flat: !!o.flat, ao: (i, j) => AO[j][i], uv: () => [0, o.rockK ?? 1] });
  return g;
}

/** A boulder split along fracture planes, for stamping. */
export function boulder(g, seed, { s = [1, 0.7, 0.85], detail = 2, cuts = 9, rough = 0.18, c, strata = 0.04 } = {}) {
  const R = rng(seed * 31 + 7), geo = new THREE.IcosahedronGeometry(1, detail), P = geo.attributes.position;
  const planes = Array.from({ length: cuts }, () => { const v = new THREE.Vector3(R.range(-1, 1), R.range(-0.6, 1), R.range(-1, 1)).normalize(); return [v, R.range(0.62, 0.9)]; });
  const b = g.buf('crag'), C = col(c), map = new Map(), verts = [], tris = [];
  for (let i = 0; i < P.count; i++) {
    const key = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; let id = map.get(key);
    if (id === undefined) {
      const v = new THREE.Vector3(P.getX(i), P.getY(i), P.getZ(i)).normalize(); v.multiplyScalar(1.15 + fb3(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3) * rough * 1.5);
      for (const [n, d] of planes) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * 0.95); }
      const band = 1 + Math.sin(v.y * 11 + seed) * strata; v.x *= s[0] * band; v.z *= s[2] * band; v.y = Math.max(v.y * s[1], -s[1] * 0.45) + s[1] * 0.3;
      id = verts.length; verts.push(v); map.set(key, id);
    }
    tris.push(id);
  }
  geo.dispose();
  const fn = [], acc = verts.map(() => []);
  for (let t = 0; t < tris.length; t += 3) { const [a, bb, cc] = [verts[tris[t]], verts[tris[t + 1]], verts[tris[t + 2]]]; const n = new THREE.Vector3().subVectors(bb, a).cross(new THREE.Vector3().subVectors(cc, a)).normalize(); fn.push(n); for (let q = 0; q < 3; q++) acc[tris[t + q]].push(n); }
  for (let t = 0; t < tris.length; t += 3) for (let q = 0; q < 3; q++) {
    const id = tris[t + q], v = verts[id], n0 = fn[t / 3], n = new THREE.Vector3(); for (const m of acc[id]) if (m.dot(n0) > 0.72) n.add(m); n.normalize();
    b.idx.push(g.v(b, v.x, v.y, v.z, n.x, n.y, n.z, C, 0.5 + 0.5 * ss(-0.1, s[1] * 0.8, v.y), 0, 1));
  }
  return g;
}

/** A long broken ridge of rock along a path [[x, z], ...], its face toward the left of travel or both sides. */
export function escarp(g, path, o) {
  const { h = 8, d = 6, seed = 1, base = () => 0, beds = 2, rough = 1, rows = 10, both = false } = o;
  const P = [], AO = [], n = path.length, H = typeof h === 'function' ? h : t => h * (0.75 + 0.5 * vn(t * 5 + seed, seed)) * ss(0, 0.12, t) * ss(1, 0.88, t);
  let run = 0; const S = [0]; for (let i = 1; i < n; i++) S.push((run += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])));
  const nrm = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  // cross-section from the foot of the face, over the crest and down the back
  const sec = []; for (let j = 0; j <= rows; j++) { const t = j / rows; sec.push([t * 0.12 * d - (1 - ss(0, 0.2, t)) * d * 0.25, t]); }
  sec.push([d * 0.3, 1.04], [d * 0.6, both ? 1.02 : 0.95]); if (both) for (let j = rows; j >= 0; j -= 2) sec.push([d - (j / rows) * 0.12 * d + (1 - ss(0, 0.2, j / rows)) * d * 0.25, j / rows]); else sec.push([d * 1.1, 0.6], [d * 1.8, -0.05]);
  sec.forEach(([off, t], j) => {
    const row = [], ar = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), hh = H(u), [x, z] = path[i], y0 = base(x, z), s = S[i], y = y0 - 1.5 + t * (hh + 1.5);
      const bt = (y + gn(s * 0.05, seed) * 2) / beds, bi = Math.floor(bt), st = (hash1(bi + seed) - 0.5) * 0.9 * rough;
      const fl = fb(s * 0.18 + seed * 7, y * 0.06, 3) * 2.2 * rough, big = fb(s * 0.04 + seed, 3.3, 2) * 3 * rough;
      const back = j > rows + 2 ? -1 : 1, k = j > rows && j <= rows + 2 ? 0.3 : 1;
      const q = off + (st + fl + big) * k * back * ss(0, 3, hh);
      row.push([x - nrm[i][0] * q, y + (t > 0.95 ? gn(s * 0.3, seed) * 0.5 * rough : 0), z - nrm[i][1] * q]);
      ar.push(clamp(0.85 - (fl + st) * 0.18, 0.45, 1) * (0.6 + 0.4 * ss(0, 0.25, t)));
    }
    P.push(row); AO.push(ar);
  });
  g.grid('crag', P, col(o.c), { ao: (i, j) => AO[j][i], uv: (i, j) => [0.3, j > rows ? o.topRock ?? 0.6 : 1] });
  return g;
}


/** A free-standing sheet of country for the land shader, finest at (cx, cz). */
export function sheet(O, mat, h, { size = 4000, seg = 220, warp = 1.6, cx = 0, cz = 0, tint, cover, rock, cast = false } = {}) {
  if (!O.hi) seg = Math.round(seg * 0.6);
  const N = seg + 1, ax = Array.from({ length: N }, (_, i) => { const u = (i / seg) * 2 - 1; return Math.sign(u) * (Math.abs(u) * 0.25 + Math.abs(u) ** (warp + 0.6) * 0.75) * size / 2; });
  const H = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = h(cx + ax[i], cz + ax[j]);
  const at = (i, j) => H[clamp(j, 0, seg) * N + clamp(i, 0, seg)], A = i => ax[clamp(i, 0, seg)];
  const pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), c4 = new Float32Array(N * N * 4), uv = new Float32Array(N * N * 2), idx = [], c = new THREE.Color();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = cx + ax[i], z = cz + ax[j], y = H[k];
    const dx = (at(i + 1, j) - at(i - 1, j)) / (A(i + 1) - A(i - 1)), dz = (at(i, j + 1) - at(i, j - 1)) / (A(j + 1) - A(j - 1)), l = Math.hypot(dx, 1, dz), ny = 1 / l;
    let occ = 0; for (const s of [2, 5, 10]) { const span = (A(i + s) - A(i - s)) * 0.5 + 1e-3; occ += clamp(((at(i + s, j) + at(i - s, j) + at(i, j + s) + at(i, j - s)) / 4 - y) / span, -0.3, 0.8); }
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; nor[k * 3] = -dx / l; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = -dz / l;
    c.setRGB(1, 1, 1); tint?.(c, x, z, y, ny); c4[k * 4] = c.r; c4[k * 4 + 1] = c.g; c4[k * 4 + 2] = c.b; c4[k * 4 + 3] = clamp(1 - occ * 0.9, 0.35, 1);
    uv[k * 2] = cover ? cover(x, z, y, ny) : 0; uv[k * 2 + 1] = rock ? rock(x, z, y, ny) : 0;
    if (i < seg && j < seg) idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.BufferAttribute(c4, 4)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setIndex(idx);
  const m = new THREE.Mesh(G, mat); m.castShadow = cast; O.W.add(m);
  const find = v => { let a = 0, b = seg - 1; while (a < b) { const q = (a + b + 1) >> 1; if (ax[q] <= v) a = q; else b = q - 1; } return a + clamp((v - ax[a]) / (ax[a + 1] - ax[a]), 0, 1); };
  /** Height of the drawn surface. */
  m.userData.h = (x, z) => { const fi = find(x - cx), fj = find(z - cz), i = Math.min(seg - 1, Math.floor(fi)), j = Math.min(seg - 1, Math.floor(fj)), u = fi - i, v = fj - j; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  return m;
}
