// The cast: skinned people driven by motion capture and authored poses.
// Their meshes are assembled in js/areas/cast/ from the kit built by tests/the-dark-forest/people/build.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { loadShared } from './materials.js';
import { RIG } from './light.js';
import { Mover, loadClips, clipLength } from './motion.js';
import { Face, loadLips } from './face.js';
import { unzip } from '../areas/cast/kit.js';
import { loadPerson, costume, readyCostume, dressUp, settle, undress, release } from '../areas/cast/person.js';
import { loadOld, oldSkin } from '../areas/cast/legacy.js';

export { loadClips, clipLength, loadLips };

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, sun: { value: new THREE.Color(1, 1, 1) } };
// The conversation rig, for shading that answers to it.
export const rig = RIG;

// Skin under one light: diffuse from a pre-integrated scattering table, red light bleeding past the terminator
// and through thin flesh, and two specular lobes for the broad sheen and the oil on the surface.
const SKIN = /* glsl */`
void RE_Direct_Skin(vec3 L, vec3 C, vec3 N, vec3 V, PhysicalMaterial M, inout ReflectedLight R){
  float nl = dot(N, L), ng = dot(cNg, L);
  // red travels furthest under the skin, so it follows the smoother shape
  vec3 nn = vec3(mix(nl, ng, .7), mix(nl, ng, .35), nl) * .5 + .5;
  vec3 sc = vec3(textureLod(tLut, vec2(nn.r, cCurv), 0.).r, textureLod(tLut, vec2(nn.g, cCurv), 0.).g, textureLod(tLut, vec2(nn.b, cCurv), 0.).b);
  R.directDiffuse += C * mix(vec3(saturate(nl)), sc, cSSS) * M.diffuseContribution * RECIPROCAL_PI;
  if (cThin > .01) R.directDiffuse += C * cThrough(L, V, cNg, cThin) * M.diffuseContribution * RECIPROCAL_PI;
  float sv = saturate(nl) * cSpec;
  if (sv > 0.) R.directSpecular += cCap(C * sv * (.72 * BRDF_GGX(L, V, N, M) + .28 * BRDF_GGX(L, V, N, cMat2)), 1.2);
}`;

const bodies = new Map(), loaded = new Map();
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk] = await Promise.all([pack(`cast/${name}.bin`), loadClips(), loadShared()]);
      if (!pk.cast) return loadOld(name, pk, look);
      const def = await loadPerson(name, unzip(pk)); loaded.set(name, def); return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  // a body let go earlier is dressed again
  return bodies.get(name).then(async def => { if (def.cast) await costume(def, ''); return def; });
}
// Makes sure a costume is ready before a figure asks for it.
export const prepare = async (name, c, cheap) => { const def = await loadBody(name); if (def.cast) await costume(def, c || '', !!cheap); return def; };
// Lets go of the meshes and textures of people not seen for a while.
export function trim(keep) {
  const idle = [...loaded.values()].filter(d => d.live <= 0 && d.sets.size).sort((a, b) => b.used - a.used);
  for (const d of idle.slice(keep)) release(d);
}

export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk, colors: [name, suit, trim, light], costume, crowd }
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
    this.t = o.seed ?? Math.random() * 10;
    if (def.cast) {
      this.mats = [];
      const c = readyCostume(def, o.costume || '', !!o.crowd) || readyCostume(def, o.costume || '', false) || readyCostume(def, '', false);
      dressUp(this, c, look, SKIN);
    } else {
      this.mats = [oldSkin(def, this.u, false)]; if (def.cut) this.mats.push(oldSkin(def, this.u, true));
      const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.cut ? this.mats : this.mats[0]);
      mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
      mesh.frustumCulled = false; mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = false;
    }
    const mesh = this.mesh;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.height = def.height * this.scale; this.eyeH = def.eye[1] * this.scale; this.hip = J[1];
    const mz = def.marks?.muzzle;
    if (mz) { const i = def.bi.handR; this.tip = new THREE.Vector3(mz[0] - J[i * 3], mz[1] - J[i * 3 + 1], mz[2] - J[i * 3 + 2]); }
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
    if (this.def.cast) settle(this, dt, s);
  }

  dispose() { this.mover.dispose(); this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); if (this.def.cast) undress(this); }
}
