// Characters: bodies, faces, costumes, cloth, hand props and crowds. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { BONES, PARENT, REST, SOCKETS, REF_HEIGHT } from '../core/rig.js';
import { CAST, HAND_PROPS } from '../core/vocab.js';
import { loadKit } from './kit.js';
import { Figure, rng } from './figure.js';
import { Textures, headLayers, poreLayer } from './textures.js';
import { resolve, ROSTER } from './roster.js';
import { Wardrobe } from './wardrobe.js';
import { makeProp } from './props.js';
import { makeCrowd, loadCrowd } from './crowd.js';
import { TUNING } from './tuning.js';
import { followExposure } from './exposure.js';
import { EXPRESSIONS, ACTIONS, SIDED } from './face.js';

export { TUNING };
/** Channels setFace() takes beyond FACES. */
export const FACE_CHANNELS = { expressions: EXPRESSIONS, actions: ACTIONS, sided: SIDED, controls: ['blink', 'asym', 'jaw'] };

// How many different looks each kind of extra may take, by tier.
const VARIANTS = [2, 3, 4, 8, 8];

export function makeSkeleton(scale = 1) {
  const bones = {};
  for (const n of BONES) {
    const b = new THREE.Bone(); b.name = n; bones[n] = b; const p = PARENT[n], r = REST[n], q = p ? REST[p] : [0, 0, 0];
    b.position.set((r[0] - q[0]) * scale, (r[1] - q[1]) * scale, (r[2] - q[2]) * scale); if (p) bones[p].add(b);
  }
  return bones;
}
export function socketFrame(name, scale = 1) {
  const s = SOCKETS[name] || SOCKETS.handR, o = new THREE.Object3D(); o.name = 'socket_' + name; o.position.fromArray(s.pos).multiplyScalar(scale);
  if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up), x = new THREE.Vector3().crossVectors(y, z); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
  return o;
}

export async function createCast(R) {
  const assets = R.assets || (await import('../app/assets.js')).assets;
  const q = R.q || {}, detail = q.detail ?? 3;
  const tex = new Textures(assets, { ...q, detail }, R.renderer);
  const opt = p => assets.buffer(p).catch(e => { console.warn('cast: missing', p); return null; });
  const [kitBuf, wearBuf, crowdBuf] = await Promise.all([assets.buffer('assets/cast/kit.bin'), opt('assets/cast/wear.bin'), opt('assets/cast/crowd.bin')]);
  const K = await loadKit(kitBuf);
  assets.release?.('b:assets/cast/');
  const unfollow = followExposure(R);
  const W = await Wardrobe.load(wearBuf, K, tex, detail, q);
  const C = {
    R, K, tex, W, detail, q, assets, crowdData: await loadCrowd(crowdBuf), live: { n: 0 },
    assemble: (rec, body, head, FP, k, from) => W.assemble(rec, body, head, FP, k, from),
    dress: (fig, rec) => W.dress(fig, rec),
    release: a => W.release(a),
  };
  const recipe = (id, o = {}) => {
    let [base, costume] = String(id || 'civilian').split(':');
    if (!CAST[base] && !ROSTER[base]) base = 'civilian';
    const def = CAST[base] || [base, ROSTER[base].height || 1.78, 'm', Object.keys(ROSTER[base].wear || { default: 1 })];
    if (!costume || !(def[3].includes(costume) || ROSTER[base]?.wear?.[costume])) costume = def[3][0];
    return resolve(base, costume, def, o.seed ?? 1, rng((o.seed ?? 1) * 31 + 17), VARIANTS[Math.min(4, detail)]);
  };
  const cast = {
    K, W, ctx: C, faceChannels: FACE_CHANNELS,
    async preload(ids = []) {
      for (const id of ids) {
        const r = recipe(id); if (!r.lead && detail < 3) continue; // extras are seeded at spawn
        W.warm(r); const own = !r.skin?.shared && K.heads[r.head]?.face;
        if (own) tex.face(r.head, r.lead, !!own.hero); else tex.get(`skin/${r.skin?.tex || 'm_fair'}.webp`, r.lead);
      }
      headLayers(tex, detail); poreLayer(tex, detail);
      for (const p of ['skin/eye.webp', 'skin/body.webp']) tex.get(p);
      await tex.ready();
    },
    ready: () => tex.ready(),
    // Between chapters: release characters and textures nobody is using.
    trim() {
      const roomy = detail >= 3;
      W.trim(roomy ? 8 : 0); tex.trim(roomy ? 1 : 0);
    },
    // id 'neo' or 'neo:coat'. o: {seed, hero, lod}
    create(id, o = {}) { return new Figure(C, recipe(id, o), o); },
    // Small hand props (HAND_PROPS). Origin at the grip, +Z forward, +Y up.
    prop(id) { return makeProp(id, C); },
    // Cheap instanced background people. Returns {object, set(i, pos, yaw, phase), update(dt), dispose()}.
    crowd(n, o = {}) { return makeCrowd(n, o, C); },
    list: () => Object.fromEntries(Object.entries(CAST).map(([k, v]) => [k, v[3].slice()])),
    dispose() { unfollow(); W.dispose(); tex.dispose(); },
  };
  return cast;
}
