// The great hall of the potion works.
import { stage, instances, xform, swap } from './kit.js';
import { flowMat } from './mats.js';
import { CONVEYOR, BELT, BELT_Y, DECK, DECK_Y, WALK_Y, HALL } from '../stages/factory.js';
import { T as TUNING } from '../lib/tuning.js';
import { fbm, smooth, clamp } from '../../../core/math.js';

const COLS = ['#ff40c8', '#40e070', '#4088ff', '#ffc030', '#a860ff', '#30d8e0'];

// A stream of instances sliding along Z and wrapping.
function belt(S, node, n, x, y, z0, z1, speed, tinted, k = 0) {
  const len = z1 - z0, list = [];
  for (let i = 0; i < n; i++) list.push({ m: xform(x, y, z0 + (i / n) * len), c: tinted ? COLS[(Math.floor(i / 3) * 2 + k * 3 + (i % 3 === 2 ? 1 : 0)) % COLS.length] : undefined });
  const g = S.add(instances(node, list, { mats: S.mats, shadow: false, tintOnly: ['potion'] }));
  for (const im of g.children) im.frustumCulled = false;
  let off = 0; const M = new S.THREE.Matrix4();
  S.tick(dt => {
    off = (((off + dt * speed * (S.spin ?? 1)) % len) + len) % len;
    for (let i = 0; i < n; i++) { M.makeTranslation(x, y, z0 + ((i / n) * len + off) % len); for (const im of g.children) im.setMatrixAt(i, M); }
    for (const im of g.children) im.instanceMatrix.needsUpdate = true;
  });
}

// Pools of key light down the working floor; the walls and the roof space fall away into gloom.
const POOLS = [[1.5, -17, 11, 1], [0, 8, 9, 0.8], [0, 28, 8, 0.7], [-11, 14, 7, 0.6], [-11, -4, 7, 0.6], [10, 6, 7, 0.7], [10, -12, 6, 0.6], [16, 2, 8, 0.7], [16, -31, 10, 0.9], [16, 35, 6, 0.6], [0, -36, 7, 0.7]];
function field(alarm) {
  const edge = (x, z) => Math.min(HALL.x - Math.abs(x), HALL.z - Math.abs(z));
  const under = (x, y, z) => (y < WALK_Y - 0.6 && (x < -21.5 || (z < -39.5 && x < -8)) ? 1 : 0);
  return {
    box: [-27, -0.5, -45, 27, 30, 45], cell: 1.5, gain: alarm ? 1.0 : 1.25, tint: alarm ? '#ffc8b8' : '#ffffff',
    blocks: [[DECK[0] + 0.8, 0, DECK[1] + 0.8, DECK[2] - 0.8, DECK_Y - 0.4, DECK[3] - 0.8]],
    key(x, y, z) {
      let p = 0; for (const [px, pz, r, k] of POOLS) p = Math.max(p, k * (1 - smooth((Math.hypot(x - px, z - pz) - r * 0.4) / (r * 0.9))));
      const walk = x < -21 && y > WALK_Y - 0.5 && y < WALK_Y + 5 ? 0.75 : 0;
      const n = 0.85 + 0.3 * fbm(x / 7, z / 7, 2, 5);
      return clamp((0.42 + 0.85 * Math.max(p, walk)) * n * (1 - 0.6 * smooth((y - 12) / 12)) * (under(x, y, z) ? 0.45 : 1), 0, 2);
    },
    amb(x, y, z) {
      const deck = x > DECK[0] && z < DECK[3] && y < DECK_Y - 0.5 ? 0.6 : 1;
      return (0.6 + 0.4 * smooth(edge(x, z) / 6)) * (1 - 0.55 * smooth((y - 11) / 14)) * (under(x, y, z) ? 0.7 : 1) * deck;
    },
  };
}

export async function build(ctx) {
  const alarm = ctx.variant === 'alarm', wrecked = ctx.variant === 'wrecked';
  const S = await stage(ctx, { kit: 'factory', quietSpinners: true, glow: 0.9, lamp: 0.8, mats: { potion: { glow: 0.85, glass: true }, brew: { glow: 1.0 } }, field: field(alarm), air: { gain: 1 }, thin: 2 });
  if (wrecked) S.spin = 0.15;
  const [x0, z0, x1, z1] = CONVEYOR, n = S.level > 1 ? 20 : 10, kinds = S.level > 1 ? 3 : 2;
  for (let k = 0; k < kinds; k++) belt(S, S.K.nodes['part_vial' + k], n, (x0 + x1) / 2, 1.05, z0 + k * 0.8, z1 - 1.6 + k * 0.8, -1.2, true, k);
  belt(S, S.K.nodes.part_slat, 40, (BELT.x0 + BELT.x1) / 2, BELT_Y, BELT.z0, BELT.z1, TUNING.beltMps * 0.8);
  S.field?.apply(S.root);

  // The great vat.
  const C = S.props.cauldron, { pot, brew, pour } = C.userData.sub;
  const fm = flowMat({ vc: true, side: true, edge: 0.3, speed: 6, scale: 0.35, glow: 0.7, color2: '#e080ff' });
  swap(pour, 'flow', fm);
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
    for (const l of S.lights) if (l.tag === 'hall') l.color.set('#ffb090');
    for (const v of S.vols) v.set({ color: '#ff6040', intensity: 0.6 });
    const beacons = [-28, 0, 26].map((z, i) => ({ z, i, l: S.light({ pos: [0, 8, z], color: '#ff2010', intensity: 80, range: 26, priority: 2 }) }));
    S.tick((dt, t) => { for (const b of beacons) b.l.position.set(Math.cos(t * 4 + b.i) * 6, 8, b.z + Math.sin(t * 4 + b.i) * 6); });
  }
  return S.done({ cache: true });
}
