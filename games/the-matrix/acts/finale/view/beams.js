// Shafts of light where it enters through windows, openings and lamps. The renderer draws them as
// volumes; where it cannot (the minimal tier) the principal ones fall back to crossed cards.
import * as THREE from '../../../vendor/three.module.min.js';
import { shaft, bare } from './kit.js';

// How many volumes a set may keep lit at once on each tier, and the share of that on phones.
export const BEAM_BUDGET = [0, 3, 6, 10, 14];
export const beamBudget = q => (q.vol > 0 ? Math.max(1, Math.round((BEAM_BUDGET[q.detail] ?? 6) * (q.handheld ? 0.6 : 1))) : 0);

// Card strength that stands in for a volume of intensity 1.
const CARD = 0.05;

// Draws nothing; carries the visibility other code looks for on a shaft.
let stand = null;
function standIn(at, L) {
  if (!stand) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setDrawRange(0, 0);
    stand = { g, m: new THREE.MeshBasicMaterial({ visible: false }) }; stand.m.userData.noMx = true;
  }
  const o = new THREE.Mesh(stand.g, stand.m); o.position.fromArray(at); o.userData.L = L; o.userData.noAO = true; o.userData.noGI = true; o.name = 'beam';
  return o;
}

// Where a shaft falling along the sunlight from `from` meets height y.
export function sunfall(from, sun, y = 0) { const k = (from[1] - y) / sun[1]; return [from[0] - sun[0] * k, y, from[2] - sun[2] * k]; }

// beams(ctx) -> { add(desc), update(dt), dispose() }
// desc is an R.addVolume description plus:
//   rank   lower is kept first when the tier allows fewer (default: order added)
//   card   strength of the fallback cards, 0 for none (default from intensity for the first few)
//   near   metres beyond which it is switched off
// Cones scatter more evenly than the renderer's default, so lamplight reads from the side.
// Each beam is { object, set(k), on }. Hiding `object` hides the beam, which other acts rely on.
export function beams(ctx, parent = ctx.root) {
  const { R } = ctx, q = ctx.q || R.q, list = [];
  const live = !bare(R) && !!R.addVolume && q.vol > 0, most = beamBudget(q);
  let t = 1, dirty = true;
  const mid = new THREE.Vector3(), last = new THREE.Vector3();

  function add(desc) {
    const { rank = list.length, card, near = 0, ...d } = desc;
    const base = d.intensity ?? 0.5, L = Math.hypot(d.target[0] - d.pos[0], d.target[1] - d.pos[1], d.target[2] - d.pos[2]);
    const host = d.follow || parent, b = { d, base, rank, near, k: 1, v: null, object: null, lit: false };
    b.at = new THREE.Vector3(...d.pos).lerp(mid.fromArray(d.target), 0.5);
    if (live) { b.object = standIn(d.pos, L); }
    else {
      const ck = card ?? (rank < 3 ? base * CARD : 0);
      if (ck > 0) {
        const w = d.size ? d.size[0] : (d.r0 ?? 0.3) * 2, w1 = d.size ? w * (d.spread ?? 1.4) : (d.radius ?? 2) * 2;
        b.object = shaft(d.pos, d.target, w, w1, d.color ?? 0xffffff, ck); b.ck = ck; b.col = new THREE.Color(d.color ?? 0xffffff);
      } else b.object = standIn(d.pos, L);
    }
    host.add(b.object);
    b.set = k => { if (k === b.k) return; b.k = k; apply(b); };
    b.show = on => { if (b.object.visible !== on) { b.object.visible = on; dirty = true; apply(b); } };
    list.push(b); dirty = true; return b;
  }
  function apply(b) {
    if (b.v) { b.v.intensity = b.base * b.k; b.v.enabled = b.lit && b.object.visible && b.k > 0.01; }
    else if (b.col) b.object.material.color.copy(b.col).multiplyScalar(b.ck * b.k);
  }
  function choose() {
    const cam = R.camera.position, want = []; last.copy(cam);
    for (const b of list) {
      b.was = b.object.visible; b.lit = false;
      if (!b.was) continue;
      const p = b.d.follow ? b.d.follow.getWorldPosition(mid) : b.at, dist = p.distanceTo(cam);
      if (b.near && dist > b.near) continue;
      want.push([b, b.rank * 1000 + dist]);
    }
    want.sort((x, y) => x[1] - y[1]);
    for (let i = 0; i < Math.min(most, want.length); i++) { const b = want[i][0]; b.lit = true; b.v ||= R.addVolume({ type: 'shaft', ...(b.d.type === 'cone' ? { aniso: 0.2 } : null), ...b.d }); }
    for (const b of list) apply(b);
  }
  return {
    list, live, add,
    update(dt) {
      if (!live) return;
      t += dt;
      if (!dirty) for (const b of list) if (b.was !== b.object.visible) { dirty = true; break; }
      if (!dirty && t < 0.4 && last.distanceToSquared(R.camera.position) < 9) return;
      t = 0; dirty = false; choose();
    },
    dispose() { for (const b of list) { b.v?.remove(); if (b.col) { b.object.geometry.dispose(); b.object.material.dispose(); } } list.length = 0; },
  };
}
