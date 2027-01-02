// Behaviour of the smaller props.
import { rig } from './rig.js';
import { opts, odometer } from './craft.js';
import { F, ON, bank } from './feel.js';

const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const shared = (id, p, surf) => opts(id, p, { own: false, surf });
const BAGS = { unit: 0.3, grime: 0.6, dust: 0.2 };

export async function comb(V, p) {
  const R = await rig('fleet/comb', shared('comb', p, { unit: 1, grime: 0.8, dust: 0.6, dustC: 0xc8a880 }));
  return { root: R.root, rig: R, dispose: R.dispose, update(dt, p, V) { R.lod(V, p); } };
}

// A pile of luggage mixes three matching pieces. `kind` picks one: 1 case, 2 hatbox, 3 garment bag.
const KINDS = ['case', 'case', 'hatbox', 'case', 'garment'];
export async function luggage(V, p) {
  const R = await rig('fleet/luggage', shared('luggage', p, BAGS));
  const k = p?.st?.kind, pick = k ? ['case', 'hatbox', 'garment'][(k - 1) % 3] : KINDS[hash(p?.id ?? '') % KINDS.length];
  for (const n of ['case', 'hatbox', 'garment']) R.parts[n].visible = n === pick;
  return { root: R.root, rig: R, dispose: R.dispose, update(dt, p, V) { R.lod(V, p); } };
}

export async function trunk(V, p) {
  const R = await rig('fleet/trunk', shared('trunk', p, BAGS)), S = bank({ open: [F.lidS, F.overshootK] });
  return { root: R.root, rig: R, dispose: R.dispose, update(dt, p, V) { S.step(p.st, dt); R.parts.lid.rotation.x = -S.open * F.lidOpenRad; R.lod(V, p); } };
}

export async function cart(V, p) {
  const R = await rig('fleet/cart', shared('cart', p, BAGS)), od = odometer();
  return { root: R.root, rig: R, dispose: R.dispose, update(dt, p, V) { od.step(p, dt); if (Math.abs(od.d) < F.wheelMaxM) R.parts.wheels.rotation.x += od.d / (F.wheelRM * p.scale); R.lod(V, p); } };
}

// Which trinket to show for a collectible's name.
export const MERCH = [
  [/toilet|paper/i, 'paper'], [/towel|suit|parachute/i, 'towel'], [/cassette|tape|permit/i, 'tape'], [/spray|canteen/i, 'can'], [/freshener/i, 'tree'],
  [/\bring\b/i, 'ring'], [/plate/i, 'plate'], [/jam|jar|marshmallow/i, 'jar'], [/button/i, 'button'], [/chew|bone/i, 'bone'], [/helmet/i, 'helmet'], [/swab/i, 'swab'],
  [/figure|bobble|topper|nose|finger/i, 'figure'], [/lunch|soap|comb|case/i, 'lunchbox'],
];
const ALL = ['lunchbox', 'figure', 'paper', 'towel', 'tape', 'can', 'tree', 'ring', 'plate', 'jar', 'button', 'bone', 'helmet', 'swab'];
export function merchKind(name, kind) {
  if (kind) return ALL[(kind - 1) % ALL.length];
  return MERCH.find(([re]) => re.test(name || ''))?.[1] || 'lunchbox';
}

export async function merch(V, p) {
  const R = await rig('fleet/merch', shared('merch', p, { unit: 0.3, grime: 0, dust: 0, amb: 1.3, rim: 2 }));
  const g = p?.g || V?.g, space = g?.set?.floor === null;
  const name = p?.o?.name || g?.zones?.find(z => z.p === p)?.name;
  const kind = merchKind(name, p?.st?.kind || (!name && space ? 1 + hash(g?.ch?.id || '') % ALL.length : 0));
  for (const n of ALL) R.parts[n].visible = n === kind;
  const item = R.parts[kind], halo = R.parts.halo, ph = (hash(p?.id) % 100) / 16, y0 = space ? 0 : F.merchHoverM;
  return {
    root: R.root, rig: R, dispose: R.dispose, kind,
    update(dt, p, V) {
      const t = ON.idle ? V.time + ph : ph, y = y0 + Math.sin(t * F.merchBobHz * 6.283) * F.merchBobM;
      item.position.y = halo.position.y = y;
      item.rotation.set(0.12 * Math.sin(t * 1.3), t * F.merchSpinRadS, 0);
      halo.rotation.y = -t * F.merchSpinRadS * 0.7;
      R.glow(0.8 + 0.2 * Math.sin(t * 4));
    },
  };
}
