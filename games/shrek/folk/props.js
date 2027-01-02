// Hand props: one shared pack of models, placed in the holder's hand.
import * as THREE from '../vendor/three.module.min.js';
import { HAND_PROPS } from '../engine/vocab.js';
import { loadModel, bodyMaterial, figureUniforms } from '../heroes/shared/index.js';
import { clamp, follow } from '../engine/math.js';
import { TUNE } from './tune.js';

const FILE = 'assets/folk/props.glb';
// How each prop is carried; the animator has the same defaults, listed here so props stand on their own.
const GRIPS = {};
for (const [k, list] of Object.entries({
  upright: 'torch candle mug tankard milk_glass bouquet sunflower flower wand earwax_candle balloon_toad balloon_snake web_candy mirror_hand skewer crown tiara onion apple drumstick cookie',
  weapon: 'sword axe dagger rolling_pin stick branch spoon ladle egg_pan toothbrush arrow', pole: 'pitchfork spear broom', bow: 'bow', gun: 'crossbow',
  hang: 'lantern sack_small helmet handkerchief cane rope_end', two: 'chair accordion', shield: 'shield', read: 'book page scroll deed card',
})) for (const m of list.split(' ')) GRIPS[m] = k;
// Flame anchors known before the pack loads. The effects module lights them.
const FLAMES = { torch: [0, 0, 0.5], candle: [0, 0.06, 0.2], earwax_candle: [0, 0, 0.2], lantern: [0, 0, -0.2] };
// Props that keep close to their real size whoever holds them.
const FIXED = new Set(['coin', 'key', 'apple', 'onion', 'cookie', 'chair', 'accordion', 'crown', 'tiara']);
const SIZE = { tankard: 1.15, mug: 1.15, flower: 1.2, handkerchief: 1.2 };

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
// Where the prop's own axes point when it stands in the world.
const STAND = basis([-1, 0, 0], [0, 0, 1], [0, 1, 0]);
const STAND_BY = { gun: basis([1, 0, 0], [0, -1, 0], [0, 0, -1]), shield: basis([0, 0, -1], [1, 0, 0], [0, 1, 0]), level: basis([1, 0, 0], [0, 1, 0], [0, 0, 1]), two: new THREE.Quaternion() };
// Carried crosswise in a mouth: handle to the side, front forward.
const MOUTH = basis([0, 1, 0], [0, 0, 1], [1, 0, 0]).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.25));
const SWING = /smash|swing|chop|throw|toss|windup|thrust/;

export function createProps(R) {
  let pack = null, mat = null, ready = null;
  const waiting = [];
  const lvl = R.q?.level ?? 3;

  function load() {
    if (ready) return ready;
    const e = loadModel(R, FILE); e.refs++;
    ready = e.ready.then(m => {
      pack = Object.fromEntries(m.parts.map(p => [p.name, p]));
      if (lvl < 2) for (const p of m.parts) { const r = p.lods[p.lods.length - 1]; p.geo.setDrawRange(r[0], r[1]); }
      mat = bodyMaterial(R, figureUniforms({ height: 1, rim: 0.15 }), { classes: m.meta.classes });
      for (const f of waiting.splice(0)) f();
    }, () => { waiting.length = 0; });
    return ready;
  }

  function make(id) {
    if (!HAND_PROPS.includes(id)) return null;
    load();
    const root = new THREE.Group(), body = new THREE.Group(); root.name = 'prop_' + id; root.add(body);
    const U = root.userData; U.prop = id; U.grip = GRIPS[id] || 'small';
    let flame = null;
    if (FLAMES[id]) { flame = new THREE.Object3D(); flame.name = 'flame'; flame.position.fromArray(FLAMES[id]); body.add(flame); U.flame = flame; }
    const S = { part: null, fig: null, side: 'R', k: 1, w: 0, slide: 0, fresh: true };

    const fill = () => {
      const p = S.part = pack[id]; if (!p) return;
      const mesh = new THREE.Mesh(p.geo, mat); mesh.castShadow = lvl > 0; mesh.receiveShadow = lvl > 1; body.add(mesh);
      if (flame && p.flame) flame.position.fromArray(p.flame);
      place();
    };
    const fit = fig => {
      const r = fig.height / TUNE.propRefHeightM;
      if (!S.hand) return clamp(Math.pow(r, 0.7), 0.3, 3.5);
      let k = FIXED.has(id) ? clamp(r, 0.6, 1.3) : clamp(Math.pow(r, TUNE.propScaleExp), TUNE.propScaleMin, TUNE.propScaleMax);
      if (id === 'helmet') k = clamp((fig.headR || 0.12) / 0.13, 0.5, 2.2);
      if (id === 'chair') k = clamp(r * (1 + (fig.girth || 0) * 0.15), 0.6, 1.45);
      return k * (SIZE[id] || 1);
    };
    // Called by Figure.attach.
    U.hold = (fig, socket) => {
      S.fig = fig; S.side = socket === 'handL' ? 'L' : 'R'; S.socket = socket; S.hand = /^hand/.test(socket) && fig.info.rig === 'biped';
      S.fresh = true; S.w = 0; S.slide = 0;
      place();
      (fig.heldProps ||= new Set()).add(root);
    };
    U.release = () => { S.fig?.heldProps?.delete(root); S.fig = null; place(); };
    root.addEventListener('removed', () => U.release());

    function place() {
      const p = S.part; S.k = S.fig ? fit(S.fig) : 1;
      body.position.set(0, 0, 0); body.quaternion.identity(); body.scale.setScalar(S.k);
      if (!p) return;
      if (!S.fig) {
        // standing in the world on its base, centred
        body.quaternion.copy(STAND_BY[p.mode] || STAND);
        const b = new THREE.Box3().setFromBufferAttribute(p.geo.attributes.position).applyMatrix4(m4.makeRotationFromQuaternion(body.quaternion));
        body.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
        return;
      }
      if (p.mode === 'shield' && S.side === 'R') body.scale.x = -S.k;
      if (!S.hand) {
        // undo any frame the socket borrowed from the hand convention
        q1.copy(root.parent?.quaternion || q1.identity()).invert();
        body.quaternion.copy(q1); if (p.mode !== 'two' && p.mode !== 'gun') body.quaternion.multiply(MOUTH);
        body.position.set(0, 0, -0.02 * S.k).applyQuaternion(q1);
      }
    }
    const ease = (cur, goal, dt) => (S.fresh ? goal : follow(cur, goal, TUNE.propSettleRate, dt));
    const frame = () => q1.setFromRotationMatrix(m4.makeBasis(X, Y, Z));

    // Per-frame placement for props that do not simply follow the fist.
    U.follow = (dt = 0, ctx = {}) => {
      const p = S.part, fig = S.fig; if (!p || !fig || !root.parent) return;
      if (S.fresh) place();
      if (!S.hand) { S.fresh = false; return; }
      const mode = p.mode; if (!mode || mode === 'shield' || mode === 'gun') { S.fresh = false; return; }
      const sock = root.parent, clip = fig.motion?.clip || ctx.actor?.act?.clip || ctx.actor?.stance || '';
      sock.updateWorldMatrix(true, false); sock.matrixWorld.decompose(v1, q3, sc); fig.root.getWorldQuaternion(q2);
      const k = S.k * sc.y, other = () => fig.socket(S.side === 'R' ? 'handL' : 'handR').getWorldPosition(v2);
      const mouth = () => { const h = fig.bones.head; v2.fromArray(fig.body?.mouth || [0, 0.02 * fig.scale, 0.12 * fig.scale]); return h.localToWorld(v2); };
      v3.copy(v1); q1.copy(q3);
      if (mode === 'pole') {
        // slide through the fist so the foot of the pole rests on the ground
        Z.set(0, 0, 1).applyQuaternion(q3);
        const ground = ctx.actor?.mount || fig.motion?.air ? -1e9 : ctx.world?.ground ? ctx.world.ground(v1.x, v1.y, v1.z)?.y ?? -1e9 : fig.root.position.y;
        const low = v1.y + Z.y * p.lo[2] * k - ground;
        S.slide = ease(S.slide, Z.y > 0.6 && low < 0 ? Math.min(-low / Z.y, 0.45 * k) : 0, dt);
        body.position.set(0, 0, S.slide / sc.y); S.fresh = false; return;
      } else if (mode === 'two') {
        other();
        // between the hands while they are together; otherwise it swings with the one hand
        const gap = v1.distanceTo(v2), reach = TUNE.propReachMaxM * Math.max(k, fig.height / 1.75 * sc.y), w = clamp(1 - (gap - reach) / 0.4);
        X.subVectors(S.side === 'R' ? v2 : v1, S.side === 'R' ? v1 : v2); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).applyQuaternion(q2); X.normalize();
        v3.addVectors(v1, v2).multiplyScalar(0.5).lerp(v1, 1 - w);
        Y.copy(UP).applyQuaternion(q2);
        if (id === 'chair') {
          // held by the back rail, legs out along the arms, when swung
          S.w = ease(S.w, SWING.test(clip) ? 1 : 0, dt);
          if (S.w > 0.01) {
            fig.bones.chest2.getWorldPosition(v4); v4.subVectors(v3, v4); v4.y = Math.max(v4.y, -0.5 * Math.hypot(v4.x, v4.z)); v4.normalize().negate();
            Y.lerp(v4, S.w).normalize();
          }
        } else body.scale.x = S.k * clamp(gap / (0.44 * k), 0.75, 1.5);
        Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); frame();
        if (id === 'chair') v3.addScaledVector(Y, -0.4 * k * S.w + 0.05 * k).addScaledVector(Z, 0.2 * k * S.w + 0.06 * k);
      } else if (mode === 'hang') {
        Z.copy(UP); Y.set(0, 0, 1).applyQuaternion(q2); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); frame();
        if (id === 'helmet' || id === 'sack_small') v3.addScaledVector(v4.set(S.side === 'R' ? -1 : 1, 0, 0).applyQuaternion(q2), 0.1 * k);
      } else if (mode === 'level') {
        Z.set(0, 0, 1).applyQuaternion(q3); Z.y *= 0.3; if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1).applyQuaternion(q2); Z.normalize();
        X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); frame();
      } else if (mode === 'food' || mode === 'pipe') {
        const on = mode === 'food' ? clip === 'eat' : clip === 'play_music';
        S.w = ease(S.w, on ? 1 : 0, dt);
        if (S.w < 0.01) { body.position.set(0, 0, 0); body.quaternion.identity(); S.fresh = false; return; }
        mouth();
        // the bitten end meets the lips; a pipe runs from the lips out through the hand
        if (mode === 'food') Z.subVectors(v2, v1); else Z.subVectors(v1, v2);
        const d = Z.length(); if (d < 1e-4) return; Z.divideScalar(d);
        Y.set(0, 0, 1).applyQuaternion(q2); X.crossVectors(Y, Z); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X); frame();
        const end = mode === 'food' ? -(p.bite + (p.hi[0] - p.lo[0]) * 0.4 + 0.04) * k : -p.lo[2] * k;
        v4.copy(v2).addScaledVector(Z, end);
        v3.lerp(v4, S.w * (mode === 'food' ? clamp(1 - (d - p.bite * k) / (0.35 * k)) : 1));
        q1.copy(q3.slerp(q1, S.w));
      } else {
        // page faces the reader's eyes (or the audience for a sign), held by its lower corner
        fig.bones.head.getWorldPosition(v2); v2.y += 0.1 * fig.scale;
        if (mode === 'sign') { Y.set(0, 0.1, 1).applyQuaternion(q2).normalize(); Z.copy(UP); }
        else {
          Y.subVectors(v2, v1).normalize(); Y.y *= 1 - TUNE.propReadTilt; Y.normalize();
          Z.copy(UP).addScaledVector(Y, -UP.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(0, 0, 1).applyQuaternion(q2); Z.normalize();
        }
        X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); frame();
        // X points to the reader's left when reading
        const half = (p.hi[0] - p.lo[0]) / 2 * k, inward = (S.side === 'R' ? 1 : -1) * (mode === 'sign' ? -1 : 1);
        v3.addScaledVector(X, inward * half * 0.8).addScaledVector(Y, 0.03 * k).addScaledVector(Z, (mode === 'sign' ? -0.12 : -0.03) * k);
      }
      S.fresh = false;
      m4.copy(sock.matrixWorld).invert();
      body.position.copy(v3).applyMatrix4(m4);
      sock.getWorldQuaternion(body.quaternion).invert().multiply(q1);
    };

    if (pack) fill(); else waiting.push(fill);
    return root;
  }
  return { make, load, ready: () => ready };
}
