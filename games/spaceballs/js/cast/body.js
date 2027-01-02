// Skinned bodies and their skin, hair and cloth shading. Model space: +y up, facing +z.
import * as THREE from '../gfx/three.js';
import { pack, tex, forget } from '../app/assets.js';
import { undelta, interleave } from '../core/pack.js';
import { U, settings, scatter, BOUNCE, noiseTexture, look as face } from '../gfx/materials.js';

export const look = { ...face, weave: { value: null }, detail: true };
export const loadWeave = async () => { look.weave.value ||= await tex('gfx/tex/weave.webp', { srgb: false }); };

const bodies = new Map(), held = new Map();
let gen = 0;
// Let go of figures that have not been needed for a while. Returns their names.
export function trimBodies(keep, max) {
  gen++; const out = [];
  for (const n of keep) { const h = held.get(n); if (h) h.gen = gen; }
  for (const [n, h] of [...held].sort((a, b) => a[1].gen - b[1].gen)) {
    if (held.size <= max || h.gen === gen) break;
    const d = h.def; d.gone = true; d.g.dispose(); d.face?.tex.dispose();
    forget(`${n}.bin`, `${n}.webp`, `${n}_n.webp`);
    held.delete(n); bodies.delete(n); out.push(n);
  }
  return out;
}

export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      await loadWeave();
      const pk = await pack(`${name}.bin`), m = pk.meta;
      const [map, nmap] = m.bare ? [null, null] : await Promise.all([tex(`${name}.webp`, { repeat: false }), tex(`${name}_n.webp`, { srgb: false, repeat: false })]);
      const g = new THREE.BufferGeometry();
      const p = undelta(pk.i16(m.p), 3), pos = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] / 32767 * m.sc;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(interleave(pk.i8(m.nr), 3), 3, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
      let face = null, sways = false;
      if (m.bare) g.setAttribute('rm', new THREE.BufferAttribute(interleave(pk.u8(m.rm), 2), 2, true));
      else {
        g.setAttribute('uv', new THREE.BufferAttribute(undelta(pk.i16(m.uv), 2, Uint16Array).map(v => v * 8), 2, true));
        const mt = interleave(pk.u8(m.mt), 4); // roughness, surface class, sway, occlusion
        g.setAttribute('mt', new THREE.BufferAttribute(mt, 4, false));
        for (let i = 2; i < mt.length; i += 4) if (mt[i]) { sways = true; break; }
        if (m.shapes) face = faceShapes(pk, m, g);
      }
      const idx = undelta(pk.i16(m.i), 1, Uint16Array);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.addGroup(0, m.op, 0);
      if (idx.length > m.op) g.addGroup(m.op, idx.length - m.op, 1);
      const def = { name, g, map, nmap, face, sways, dyed: !!m.dyed, extra: m.extra || [], J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, s: m.s || 1, bare: !!m.bare, hair: idx.length > m.op, makeMaterial: m.bare ? chromeMaterial : null };
      held.set(name, { def, gen });
      return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name).then(def => { const h = held.get(name); if (h) h.gen = gen; return def; });
}

// Facial shapes live in a small table: one row per moving vertex, one texel per shape.
function faceShapes(pk, m, g) {
  const si = undelta(pk.i16(m.si), 1, Uint16Array), sd = pk.i8(m.sd), n = si.length, K = m.shapes.length;
  const data = new Uint8Array(n * K * 4), row = new Float32Array(m.n);
  for (let i = 0; i < n; i++) {
    row[si[i]] = i + 1;
    for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) data[(i * K + k) * 4 + c] = sd[(k * 3 + c) * n + i] + 128;
  }
  const t = new THREE.DataTexture(data, K, n); t.needsUpdate = true;
  g.setAttribute('frow', new THREE.BufferAttribute(row, 1));
  return { tex: t, K, at: Object.fromEntries(m.shapes.map((s, i) => [s, i])) };
}

const is = (c, k) => `(1. - step(.5, abs(${c} - ${k}.)))`;
export function skinMaterial(def, u, hair) {
  const rich = settings.maps, fine = settings.detail && !hair; noiseTexture();
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: rich && !hair ? def.nmap : null, roughness: 1, metalness: 1 });
  if (hair) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.alphaToCoverage = !!settings.msaa; }
  const K = def.face?.K || 0, sway = def.sways && !hair;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uKey: look.key, uKeyD: look.keyDir, uBounce: U.uBounce, uSunV: U.uSunV, uNoise: U.uNoise, tWeave: look.weave, tAux: { value: def.nmap } });
    if (K) sh.uniforms.tFace = { value: def.face.tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 mt; varying vec4 vM; varying vec3 vBind; varying vec3 vBN;
      ${K ? `attribute float frow; uniform sampler2D tFace; uniform float uFace[${K}];` : ''}
      ${sway ? 'uniform vec4 uSway;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vM = vec4(mt.x / 255., mt.y, mt.z / 255., mt.w / 255.); vBind = position; vBN = normal;
      ${K ? `if (frow > .5) { int r = int(frow) - 1; for (int k = 0; k < ${K}; k++) if (uFace[k] != 0.) transformed += (texelFetch(tFace, ivec2(k, r), 0).xyz * 255. - 128.) * (uFace[k] * ${(0.04 / 127).toFixed(7)}); }` : ''}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      ${sway ? `if (vM.z > 0.) { // loose cloth trails behind and stirs in the air
        float ph = uSway.w * 2.3 + position.x * 9. + position.z * 7.;
        vec3 air = vec3(sin(ph), 0., cos(ph * 1.3 + position.y * 5.)) * (.012 + length(uSway.xz) * .25);
        transformed += (uSway.xyz + air) * vM.z;
      }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vM; varying vec3 vBind; varying vec3 vBN;
      uniform vec4 uDye; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uSunV; uniform vec3 uKey; uniform vec3 uKeyD;
      uniform sampler2D uNoise; uniform sampler2D tWeave; uniform sampler2D tAux;
      ${fine ? '#define FINE' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 aux = texture2D(tAux, vMapUv).xyz;
        float cls = floor(vM.y + .5);
        // at the neck, cloth covers skin by a mask per texel
        float isDyed = ${is('cls', 11)}, neck = isDyed + ${is('cls', 12)}, cover = neck * smoothstep(.04, .96, aux.b);
        float rough0 = mix(vM.x, mix(.52, .88, cover), neck);
        float isSkin = ${is('cls', 6)} + neck - cover, isHair = ${is('cls', 7)}, isEye = ${is('cls', 8)} + ${is('cls', 10)}, isMetal = ${is('cls', 4)};
        float isLeath = ${is('cls', 2)}, isFur = ${is('cls', 3)}, isSilk = ${is('cls', 5)}, isCord = ${is('cls', 9)};
        float isWool = ${is('cls', 1)} + cover, isCloth = isWool + isCord + isFur;
        float onHead = step(vMapUv.x, .5) * step(.3334, vMapUv.y);
        float dyeM = ${def.dyed ? '(1. - onHead)' : '0.'};
        float gloss = mix(mix(aux.b, .4, dyeM), mix(vM.x, .3, cover), neck);
        float chrome = uFx.y, flesh = isSkin * (1. - chrome) * (1. - uFx.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, max(aux.b * dyeM, isDyed * cover) * uDye.a) * uTint;
        float wv = .5, nearK = 1. - smoothstep(2.5, 9., length(vViewPosition));
        #ifdef FINE
        vec3 bw = pow(abs(normalize(vBN)), vec3(4.)); bw /= bw.x + bw.y + bw.z;
        float wsc = mix(mix(14., 8., isLeath), 6., isCord);
        vec3 w3 = texture2D(tWeave, vBind.zy * wsc).rgb * bw.x + texture2D(tWeave, vBind.xz * wsc).rgb * bw.y + texture2D(tWeave, vBind.xy * wsc).rgb * bw.z;
        wv = mix(mix(w3.r, w3.g, isLeath + isMetal + isFur), w3.b, isCord);
        float woven = (isWool * .6 + isCord * .8 + isLeath * .6 + isFur) * nearK;
        diffuseColor.rgb *= 1. + (wv - .5) * woven * .45;
        // dust gathers toward the feet
        float dust = (1. - smoothstep(.05, .5, vBind.y)) * (isCloth + isLeath) * smoothstep(.3, .7, texture2D(uNoise, vBind.xy * 3. + vBind.z).r);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.2, .17, .13), diffuseColor.rgb * 2.5 + .02), dust * .3);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.82,.86), chrome);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(rough0 + (.45 - gloss) * mix(.3, .4, isSkin) + (wv - .5) * .25 * (isLeath + isMetal), .16, chrome), .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(isMetal * .95, 1., chrome);')
      .replace('#include <normal_fragment_begin>', hair ? '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>' + (sway ? `
      { // cloth pulled taut between the legs is lit as it now lies, not as it hung
        vec3 gn = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float gl2 = dot(gn, gn);
        if (vM.z > 0. && gl2 > 0.) { gn *= inversesqrt(gl2); if (dot(gn, vViewPosition) < 0.) gn = -gn;
          normal = normalize(mix(normal, gn, smoothstep(.85, .5, dot(normal, gn)) * smoothstep(0., .1, vM.z))); nonPerturbedNormal = normal; }
      }` : ''))
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3(aux.xy*2.-1., 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif
        #ifdef FINE
        { // relief of the weave, from its slope across the screen
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float hx = dFdx(wv), hy = dFdy(wv);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - grad * woven * .0006);
        }
        #endif
        ${rich ? 'sssMask = flesh + isHair * .5;' : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        { // cloth and hair throw back little sharp light
          float sp = mix(1. - isCloth * .6 - isHair * .65 - isSkin * .25, 1., chrome);
          material.specularColor *= sp; material.specularF90 *= mix(1. - isHair * .8 - isCloth * .7, 1., chrome);
        }`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (rich ? (hair ? scatter('1.,.8,.6', 0.5, 0.5) : scatter('1.,.32,.18', 0.55, 0.35)) : ''))
      .replace('#include <aomap_fragment>', `${rich ? BOUNCE : ''}
        { float occ = vM.w;
          reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ;
          reflectedLight.directDiffuse *= mix(1., occ, .5); reflectedLight.directSpecular *= mix(1., occ, .6);
          float sv = 1. - saturate(dot(normalize(normal + nonPerturbedNormal), normalize(vViewPosition)));
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          // the soft sheen of fibres at grazing angles, fainter on dark cloth
          vec3 fibre = mix(vec3(1.), min(material.diffuseColor * 3. + .25, vec3(1.)), isWool);
          reflectedLight.indirectDiffuse += (lit * 1.4 + uFill * .5 * fibre) * sv * sv * sv * (isCloth * .6 + isFur * .6 + isSilk * .8 + isHair * .5) * (1. - chrome);
        }`)
      .replace('#include <opaque_fragment>', `{
        vec3 V = normalize(vViewPosition);
        float nv = saturate(dot(normal, V)), occ = vM.w;
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * occ;
        float kl = saturate(dot(normal, uKeyD) * .65 + .35);
        outgoingLight += diffuseColor.rgb * uKey * kl * kl * (1. - metalnessFactor * .6) * occ * mix(vec3(1.), vec3(1.06, .98, .94), isSkin);
        outgoingLight += uKey * isEye * 6. * pow(saturate(dot(reflect(-uKeyD, normal), V)), 60.);
        float edgeL = pow(1. - saturate(dot(nonPerturbedNormal, V)), 3.) * (1. - isHair * .6) * occ;
        outgoingLight += uRim * edgeL * (.5 + .5*normal.y) * .8;
        ${rich ? 'outgoingLight += uRim * edgeL * saturate(dot(normal, uSunV) + .3) * (.3 + diffuseColor.rgb);' : ''}
        outgoingLight += vec3(1.,.85,.7) * uFx.x * (.4 + 1.2 * (1. - nv));
        if (uFx.z > 0.) { // hologram
          float scan = .65 + .35*sin(gl_FragCoord.y*1.3 + uFx.w*6.);
          vec3 h = vec3(.25,.6,1.) * (.25 + 1.6*pow(1.-nv,2.) + dot(diffuseColor.rgb, vec3(.33))*1.5) * scan;
          outgoingLight = mix(outgoingLight, h, uFx.z);
        }
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `skin${hair ? 'h' : ''}${rich ? 'r' : ''}${fine ? 'f' : ''}${K}${sway ? 's' : ''}${def.dyed ? 'd' : ''}`;
  return mat;
}

export function chromeMaterial(u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 1, metalness: 1, envMapIntensity: 1.8 });
  mat.onBeforeCompile = sh => {
    noiseTexture();
    Object.assign(sh.uniforms, u, { uRim: look.rim, uNoise: U.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vO; uniform vec4 uFx; uniform vec3 uRim; uniform sampler2D uNoise;')
      .replace('#include <roughnessmap_fragment>', 'float smudge = texture2D(uNoise, vO.xy * 1.7 + vO.z).r; float roughnessFactor = max(vRM.x + (smudge - .4) * .14, .08); if (vRM.x > .4) diffuseColor.rgb *= .12;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <opaque_fragment>', `{ float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += (uRim*2. + .04) * pow(1.-nv, 3.) + vec3(1.) * uFx.x;
        if (vRM.y < .1) outgoingLight = vec3(5., .12, .04) * (.8 + .2*sin(uFx.w*3.)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'shrike';
  return mat;
}

