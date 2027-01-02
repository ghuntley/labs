// The great hall of the potion works.
import { stage, instances, xform, swap } from './kit.js';
import { flowMat } from './mats.js';
import { CONVEYOR, BELT, BELT_Y } from '../stages/factory.js';
import { roundel } from './paint.js';
import { T as TUNING } from '../lib/tuning.js';

const COLS = ['#ff40c8', '#40e070', '#4088ff', '#ffc030', '#a860ff', '#30d8e0'];

// A stream of instances sliding along Z and wrapping.
function belt(S, node, n, x, y, z0, z1, speed, tinted) {
  const len = z1 - z0, list = [];
  for (let i = 0; i < n; i++) list.push({ m: xform(x, y, z0 + (i / n) * len), c: tinted ? COLS[(i * 7 + (i >> 2)) % COLS.length] : undefined });
  const g = S.add(instances(node, list, { mats: S.mats, shadow: false, tintOnly: ['potion'] }));
  for (const im of g.children) im.frustumCulled = false;
  let off = 0; const M = new S.THREE.Matrix4();
  S.tick(dt => {
    off = (((off + dt * speed * (S.spin ?? 1)) % len) + len) % len;
    for (let i = 0; i < n; i++) { M.makeTranslation(x, y, z0 + ((i / n) * len + off) % len); for (const im of g.children) im.setMatrixAt(i, M); }
    for (const im of g.children) im.instanceMatrix.needsUpdate = true;
  });
}

export async function build(ctx) {
  const alarm = ctx.variant === 'alarm', wrecked = ctx.variant === 'wrecked';
  const S = await stage(ctx, { kit: 'factory', glow: 0.9, lamp: 0.8, mats: { potion: { glow: 0.8 } } });
  if (wrecked) S.spin = 0.15;
  S.add(S.R.decal({ map: roundel(), pos: [0, 0.01, -15], size: 19, rot: 0, opacity: 0.55 }));
  const [x0, z0, x1, z1] = CONVEYOR, n = S.level > 1 ? 30 : 14;
  for (let k = 0; k < 2; k++) belt(S, S.K.nodes['part_vial' + k], n, (x0 + x1) / 2, 1.05, z0 + k, z1 - 1 + k, -1.2, true);
  belt(S, S.K.nodes.part_slat, 40, (BELT.x0 + BELT.x1) / 2, BELT_Y, BELT.z0, BELT.z1, TUNING.beltMps * 0.8);

  // The great vat.
  const C = S.props.cauldron, { pot, brew, pour } = C.userData.sub;
  const fm = flowMat({ vc: true, side: true, edge: 0.25, speed: 6, scale: 0.35, glow: 1.8 });
  swap(pour, 'flow', fm); S.onEnd(() => fm.dispose());
  const glow = S.lights.find(l => l.tag === 'brew');
  let held = 0;
  C.userData.update = (dt, d, p) => {
    const k = Math.min(1, Math.max(0, p.state));
    pot.rotation.x = k * 1.75; brew.rotation.x = k * 1.75;
    brew.visible = k < 0.75;
    held = k >= 0.99 ? held + dt : 0;
    const flowing = !wrecked && k > 0.45 && held < 9;
    pour.visible = flowing;
    if (flowing) { const w = Math.min(1, (k - 0.45) * 3) * Math.min(1, (9 - held) / 2); pour.scale.set(Math.max(0.05, w), 1, 1); }
    if (glow) glow.intensity = glow.base * (wrecked ? 0.4 : flowing ? 1.8 : 1);
  };

  if (alarm) {
    for (const l of S.lights) if (l.tag === 'hall') l.color.set('#ff9070');
    for (const v of S.vols) v.set({ color: '#ff6040', intensity: 0.7 });
    const beacons = [-28, 0, 26].map((z, i) => ({ z, i, l: S.light({ pos: [0, 8, z], color: '#ff2010', intensity: 90, range: 28, priority: 2 }) }));
    S.tick((dt, t) => { for (const b of beacons) b.l.position.set(Math.cos(t * 4 + b.i) * 6, 8, b.z + Math.sin(t * 4 + b.i) * 6); });
  }
  return S.done({ cache: true });
}
