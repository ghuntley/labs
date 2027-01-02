// Skinned cast, driven by motion capture and authored poses.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, settings, U, SCATTER_GLSL, BOUNCE_GLSL, loadShared } from './materials.js';
import { RIG } from './light.js';
import { Mover, loadClips, clipLength } from './motion.js';
import { Face, EXPR, loadLips } from './face.js';

export { loadClips, clipLength, loadLips };

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, sun: { value: new THREE.Color(1, 1, 1) } };
// roughness, metalness per surface kind
const SURF = [[0.5, 0], [0.85, 0], [0.48, 0], [0.08, 0], [0.32, 0], [0.4, 0], [0.95, 0], [0.3, 1], [0.38, 0.1], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.32, 0],
  [0.82, 0], [0.6, 0], [0.7, 0], [0.36, 0.15], [0.4, 0]];
// The conversation rig, for shading that answers to it.
export const rig = RIG;

const bodies = new Map(); let weave = null;
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk, map] = await Promise.all([pack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false, flip: false }), loadClips(), loadShared(), settings.detail && !weave ? tex('tex/knit_n.webp', { srgb: false }).then(t => { weave = t; }) : null]);
      const v = pk.v, n = v.kind.length, g = new THREE.BufferGeometry();
      const col = new Float32Array(n * 4), rm = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) col[i * 4 + c] = lin[v.col[i * 4 + c]];
        col[i * 4 + 3] = v.col[i * 4 + 3] / 255;
        const k = v.kind[i] & 31; rm[i * 3] = SURF[k][0]; rm[i * 3 + 1] = SURF[k][1]; rm[i * 3 + 2] = v.kind[i];
      }
      g.setAttribute('position', new THREE.BufferAttribute(v.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(v.nrm, 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(v.uv, 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      g.setAttribute('rm', new THREE.BufferAttribute(rm, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(v.si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(v.sw, 4, true));
      const solid = [], cut = [];
      for (let i = 0; i < v.tri.length; i += 3) { const k = v.kind[v.tri[i]]; (k === 2 || k === 9 ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]); }
      g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
      const expr = pk.expr.length > 0;
      if (expr) {
        g.morphAttributes.position = EXPR.map(e => { const d = new Float32Array(n * 3), s = v['e.' + e]; if (s) v.emask.forEach((m, i) => d.set(s.subarray(i * 3, i * 3 + 3), m * 3)); return new THREE.BufferAttribute(d, 3); });
        g.morphTargetsRelative = true;
      }
      const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
      return { name, g, map, J: v.joints, bones: pk.bones, par: pk.parents, bi, expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

function skin(def, u, cut) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
  const M = def.marks || {};
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, uGrime: U.uGrime, uBounce: U.uBounce, uSunV: U.uSunV, uSunL: look.sun, uKeyD: RIG.keyDir, uKeyC: RIG.keyCol, uRimD: RIG.rimDir, uRimC: RIG.rimCol, uRigAt: RIG.at,
      uBody: { value: new THREE.Vector3(...(M.body || [0.15, 1.1, 0.55])) }, uLegs: { value: new THREE.Vector3(...(M.legs || [0.08, 0.8, 0.4])) }, uH: { value: def.height / 1.7 } });
    if (weave) sh.uniforms.tWeave = { value: weave };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${weave ? 'uniform sampler2D tWeave;' : ''}
      varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise, uGrime;
      uniform vec3 uDye, uTrim, uLampC, uBody, uLegs, uBounce, uSunV, uSunL; uniform float uH; uniform vec2 uIce; uniform vec3 uKeyD, uKeyC, uRimD, uRimC; uniform vec4 uRigAt;
      vec3 gSSS = vec3(0.);
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }
      float band(float x, float c, float w){ float e = fwidth(x)+1e-4; return 1.-smoothstep(w-e, w+e, abs(x-c)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float nz = texture2D(uNoise, vRest.xy*1.3+vRest.z*.7).r;
        if (uFx2.y > 0. && nz < uFx2.y*1.1-.05) discard; // dissolving
        vec3 an = abs(vRN); vec2 q = an.x > an.z ? vRest.zy : vRest.xy;
        float ax = abs(vRest.x), rough = vRM.x, metal = vRM.y, lamp = 0.;
        bool arm = ax > uBody.x && vRest.y > uLegs.y;
        float along = (ax - uBody.x) / max(uBody.z - uBody.x, .01);
        vec3 gr = texture2D(uGrime, q*2.1).rgb;
        // uniforms and flash suits take their army's colours
        if (K(15.)) {
          float tr = arm ? max(band(along, .3, .035), band(along, .93, .03)) : max(band(vRest.y, uBody.y - .02*uH, .022*uH) * step(.0, vRest.y), band(ax, uLegs.x + .075*uH, .012*uH) * step(vRest.y, uLegs.y));
          tr = max(tr, arm ? 0. : band(vRest.y - ax*.5, uBody.y - .16*uH, .012*uH) * step(0., vRN.z));
          diffuseColor.rgb *= mix(uDye, uTrim, tr) * 1.25;
          if (!arm) diffuseColor.rgb *= 1. - .5*band(vRest.x, 0., .004*uH)*step(uLegs.y, vRest.y)*step(0., vRN.z);
        }
        if (K(16.)) diffuseColor.rgb *= uTrim;
        if (K(17.)) {
          diffuseColor.rgb *= mix(uDye*.55, vec3(.08), .35) * 1.6;
          float rib = arm ? ax : vRest.y; float quilt = smoothstep(.0, .25, abs(fract(rib*28./uH)-.5));
          diffuseColor.rgb *= .7 + .3*quilt;
        }
        if (K(18.)) {
          float tr = arm ? band(along, .12, .03) : max(band(vRest.y, uBody.y - .1*uH, .018*uH), band(ax, .0, .015*uH)*step(uLegs.y + .6*uH, vRest.y));
          vec3 pc = mix(mix(uDye, vec3(.75), .18), uTrim, tr);
          float chip = smoothstep(.55, .8, gr.g + (1.-vAO)*.3 + texture2D(uNoise, q*6.).b*.5);
          diffuseColor.rgb *= mix(pc, vec3(.6), chip*.6); rough = mix(rough + (gr.r-.4)*.25, .3, chip); metal = mix(metal, .8, chip*.6);
        }
        if (K(19.)) { diffuseColor.rgb = uLampC; lamp = 1.; }
        if (K(4.)) rough += (gr.r-.4)*.2;
        vec2 wv = vec2(0.);
        if (vRM.z > 31.) { // plain cloth: folds and a fine weave
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .78 + .44*fold; wv = vec2(fold-.5, 0.)*.4;
          ${weave ? `vec2 wq = q*(K(6.) ? 7. : 11.); float near = 1.-smoothstep(.02, .08, length(fwidth(wq)));
          vec2 w2 = (texture2D(tWeave, wq).xy*2.-1.)*near*(K(6.) ? 1.6 : .8); wv += w2; diffuseColor.rgb *= 1.+w2.x*.5;` : ''}
        }
        if (K(0.)) { float pore = texture2D(uNoise, q*9.).b; rough += (pore-.5)*.2 + (nz-.5)*.1; wv = (vec2(pore, texture2D(uNoise, q*9.+.5).g)-.5)*.12; }
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;
        // a frozen suit glazes over, legs first
        float ice = uIce.x * (vRest.y < uLegs.y && !arm ? 1. : 0.); ice = max(ice, uIce.y);
        float frostN = texture2D(uNoise, q*5.).g;
        ice = smoothstep(.0, .5, ice*1.5 - frostN*.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.75,1.)*(.6+.6*frostN), ice*.7); rough = mix(rough, .2, ice);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER_GLSL)
      .replace('#include <lights_fragment_begin>', `if (K(0.)) gSSS = vec3(1., .32, .18); else if (K(2.) || K(9.)) gSSS = vec3(.5,.4,.3); else if (K(1.) || K(6.) || K(15.)) gSSS = vec3(.15);
        #include <lights_fragment_begin>
        ${BOUNCE_GLSL}
        if (uRigAt.w > 0.) {
          vec3 wp = ((vec4(geometryPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
          float rk = 1. - smoothstep(uRigAt.w*.5, uRigAt.w, distance(wp, uRigAt.xyz));
          if (rk > 0.) {
            directLight.visible = true;
            directLight.direction = normalize(mat3(viewMatrix)*uKeyD); directLight.color = uKeyC*rk;
            RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            directLight.direction = normalize(mat3(viewMatrix)*uRimD); directLight.color = uRimC*rk;
            RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
        }`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        if (K(0.)) reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.06,.02,.012)*(1.-vAO+.3);`)
      .replace('#include <opaque_fragment>', `{
        vec3 Vd = normalize(vViewPosition);
        float nv = saturate(dot(normal, Vd));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        // rim light from behind and above, stronger on the side of the key light
        float side = .45 + .55*saturate(dot(normal, normalize(vec3(uSunV.x, .6, -.5)))*.5+.5);
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * side * 1.3;
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (lamp > 0.) outgoingLight = mix(uLampC, vec3(.6,.85,1.), ice) * (2.2 + 3.*uFx2.z);
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.06+.4*pow(1.-nv,2.));
        outgoingLight += vec3(.3,.6,1.)*ice*(.12 + .9*pow(1.-nv, 2.))*(.6+.8*frostN);
        outgoingLight += uAura * uFx.z * (.25 + 2.*pow(1.-nv, 2.)) * (.7+.6*nz);
        if (uFx.x > 0.) { // half-materialised
          float sh = .6+.4*sin(vRest.y*40.-uFx.w*5.+nz*8.);
          outgoingLight = mix(outgoingLight, uAura*(.15+1.8*pow(1.-nv,2.)+dot(diffuseColor.rgb,vec3(.33))*2.)*sh, uFx.x);
        }
        if (uFx2.y > 0.) outgoingLight += uAura*4.*(1.-smoothstep(0.,.12,nz-(uFx2.y*1.1-.05)));
        outgoingLight += vec3(1.,.9,.8)*uFx2.x;
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'cast' + (weave ? 'w' : '') + (cut ? 'c' : '');
  return mat;
}
export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk, colors: [name, suit, trim, light] }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) },
      uDye: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() }, uLampC: { value: new THREE.Color() }, uIce: { value: new THREE.Vector2() } };
    this.dress(o.colors || ['', 0x8a94a0, 0xd8b040, 0xffd060]);
    const J = def.J;
    this.bones = def.bones.map((n, i) => {
      const b = new THREE.Bone(), p = def.par[i]; b.name = n;
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (def.par[i] >= 0) this.bones[def.par[i]].add(b); });
    this.mats = [skin(def, this.u, false)]; if (def.cut) this.mats.push(skin(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.cut ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.height = def.height * this.scale; this.eyeH = def.eye[1] * this.scale; this.hip = J[1];
    this.t = o.seed ?? Math.random() * 10;
    {
      const mz = def.marks?.muzzle;
      if (mz) { const i = def.bi.handR; this.tip = new THREE.Vector3(mz[0] - J[i * 3], mz[1] - J[i * 3 + 1], mz[2] - J[i * 3 + 2]); }
    }
    this.mover = new Mover(this); this.face = new Face(this);
  }
  get init() { return this.mover.init; }
  bone(n) { return this.bones[this.def.bi[n]]; }
  dress(c) { this.u.uDye.value.set(c[1]); this.u.uTrim.value.set(c[2]); this.u.uLampC.value.set(c[3]); }
  ice(legs, all) { this.u.uIce.value.set(legs, all); }
  muzzle(out) { return this.tip ? this.bone('handR').localToWorld(out.copy(this.tip)) : this.bone('handR').getWorldPosition(out); }
  set ghost(v) { this.u.uFx.value.x = v; }
  set flash(v) { this.u.uFx2.value.x = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  act(clip) { this.mover.act(clip); }
  headPos(out) { const b = this.bone('head') || this.bone('core'); return b.getWorldPosition(out); }

  // s: { speed, pose, talk, mouth, face, look, lookUp, seat, still }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    this.mover.update(dt, s);
    this.face.update(dt, s);
  }

  dispose() { this.mover.dispose(); this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
