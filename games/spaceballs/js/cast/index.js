// The cast: bodies, costumes, faces and the things they hold.
// This baseline borrows stand-in bodies; the cast owner replaces it.
import * as THREE from '../gfx/three.js';
import { loadBody, trimBodies, skinMaterial } from './body.js';
import { CAST } from '../core/vocab.js';
import { T } from '../core/tuning.js';

const STAND = { starr: ['melio'], barf: ['goonda'], vespa: ['rachel', 0xa02030], dot: ['brawne', null, { chrome: true }], helmet: ['gent', 0x18181c], sandurz: ['gent', 0x50555c], skroob: ['billy'],
  yogurt: ['elder', 0xc8a040], roland: ['billy', 0x6030a0], trooper: ['trooper', 0x40444a], trooper2: ['trooper', 0x40444a], minister: ['elder', 0xe0d8c0], schlotkin: ['doctor'], valium: ['theo'] };
const stand = kind => STAND[kind] || (CAST[kind]?.f ? ['woman', CAST[kind].tint] : ['man', CAST[kind]?.tint]);
const path = kind => '../../hyperion/assets/cast/' + stand(kind)[0];
const ready = new Map();
const split = id => { const [kind, costume = ''] = id.split(':'); return { kind, costume }; };

// Load bodies ahead of need. ids are 'kind' or 'kind:costume'.
export async function preload(ids, V) {
  const names = [...new Set(ids.map(i => path(split(i).kind)))];
  await Promise.all(names.map(n => loadBody(n).then(d => ready.set(n, d)).catch(e => console.warn(e.message))));
  for (const n of trimBodies(names, V?.R.q.detail ? T.bodiesKept : T.bodiesKeptLow)) ready.delete(n);
}

// Build a body for an actor, or return null and keep loading.
// A Body is { root, height, def, bones, extra, bone(name), socket(name), worldOf(name, v3), setFace(shape, v), hit(k), update(dt, actor, V), dispose() }.
export function create(actor, V) {
  const n = path(actor.kind), def = ready.get(n);
  if (!def || def.gone) { loadBody(n).then(d => ready.set(n, d)).catch(() => {}); return null; }
  const [, dye, o = {}] = stand(actor.kind);
  return new Body(def, actor, { dye, ...o });
}

class Body {
  constructor(def, actor, o) {
    this.def = def; this.actor = actor; this.o = o; this.kind = actor.kind; this.costume = actor.costume;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, o.chrome ? 1 : 0, actor.costume === 'spirit' ? 1 : 0, 0) }, uTint: { value: new THREE.Color(0xffffff) }, uSway: { value: new THREE.Vector4() } };
    if (o.dye !== undefined && o.dye !== null) { const c = new THREE.Color(o.dye).multiplyScalar(3.2); this.u.uDye.value.set(c.r, c.g, c.b, 1); }
    if (def.face) this.u.uFace = { value: new Float32Array(def.face.K) };
    this.mats = [skinMaterial(def, this.u, false)]; if (def.hair) this.mats.push(skinMaterial(def, this.u, true));
    this.root = new THREE.Group(); this.mesh = new THREE.SkinnedMesh(def.g, def.hair ? this.mats : this.mats[0]);
    this.scale = actor.h / (def.eye[1] + 0.12); this.height = actor.h;
    const w = Math.sqrt(actor.def.wide || 1);
    this.mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.root.add(this.mesh); this.held = {}; this.flash = 0; this.t = 0;
  }
  // The animator supplies the skeleton layout.
  rig(names, par) {
    const J = this.def.J; this.B = {};
    this.bones = names.map((n, i) => { const b = new THREE.Bone(); b.name = n; this.B[n] = b; const p = par[i]; b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2])); return b; });
    this.bones.forEach((b, i) => { if (par[i] >= 0) this.bones[par[i]].add(b); });
    this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.sockets = {};
    for (const [s, g] of [['R', -1], ['L', 1]]) { const k = new THREE.Group(); k.position.set(g * 0.08, -0.03, 0); k.rotation.set(0, 0, Math.PI / 2); this.bone('hand' + s).add(k); this.sockets['hand' + s] = k; }
    const h = new THREE.Group(); h.position.set(0, 0.25, 0); this.bone('head').add(h); this.sockets.head = h;
    if (this.kind === 'helmet') { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, 1.9), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.2, metalness: 0.5 })); m.position.set(0, 0.1, -0.04); this.bone('head').add(m); }
  }
  bone(n) { return this.B[n]; }
  // Attachment points: handR, handL, head, back, chest, mouth.
  socket(n) { return this.sockets[n] || this.B[n] || this.B.chest2 || this.root; }
  worldOf(n, out) { return (this.sockets?.[n] || this.B[n] || this.root).getWorldPosition(out); }
  setFace(shape, v) { const i = this.def.face?.at[shape]; if (i !== undefined) this.u.uFace.value[i] = v; }
  hit(k = 1) { this.flash = k; }
  update(dt, a) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 8);
    this.u.uFx.value.x = this.flash * 0.16 + (a.fx.flash || 0) * 0.2; this.u.uFx.value.w = this.t; this.u.uFx.value.z = a.fx.holo || a.costume === 'spirit' ? 1 : 0;
    for (const s of ['R', 'L']) {
      const want = a.held[s] || null, cur = this.held[s];
      if ((cur?.id || null) === want) continue;
      cur?.o.removeFromParent(); this.held[s] = want ? { id: want, o: heldProp(want) } : null;
      if (want) this.socket('hand' + s).add(this.held[s].o);
    }
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton?.dispose(); }
}

const grey = new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.5, metalness: 0.4 });
// A stand-in for a held object. Grip at the origin, pointing along +y.
export function heldProp(id) {
  const g = new THREE.Group();
  if (id.startsWith('saber')) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8).translate(0, 0.55, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(id === 'saber' ? 0x40ff60 : 0xffc040).multiplyScalar(5) })); g.add(m); }
  else { const long = ['rifle', 'cane', 'parasol', 'boom', 'flamer', 'comb'].includes(id); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, long ? 0.8 : 0.2, id === 'suitcase' ? 0.4 : 0.1).translate(0, long ? 0.3 : 0.08, 0), grey)); }
  return g;
}
