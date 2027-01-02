// How each place has aged: weathering, moss, wetness and settled dust, and what colour the ground throws back.
import * as THREE from 'three';
import { env } from './relief.js';
import { albedo } from './materials.js';

// weathering, moss, wetness, dust, [dust colour]
const AGE = {
  ludus: [0.35, 0.25, 0, 0], forest: [0.7, 0.8, 0.1, 0], autumn: [0.5, 0.2, 0, 0], stacks: [1, 0, 0.35, 0.25, [0.16, 0.13, 0.1]], burn: [1, 0, 0, 0.5, [0.05, 0.045, 0.04]],
  gygax: [0.6, 0.45, 0, 0], frobozz: [0.8, 0.8, 0.3, 0], chthonia: [0.8, 0, 0, 0.2, [0.1, 0.09, 0.08]], crimson: [0.8, 0, 0, 0.2, [0.1, 0.08, 0.07]], crater: [1, 0, 0, 0.45, [0.2, 0.19, 0.18]],
  syrinx: [0.9, 0.2, 0.15, 0.2, [0.2, 0.2, 0.2]], winter: [0.7, 0, 0.3, 0.75, [0.7, 0.74, 0.8]], oregon: [0.4, 0.45, 0, 0], moonlit: [0.6, 0.4, 0.2, 0], fog: [0.8, 0.8, 0.6, 0],
  neon: [0.7, 0, 1, 0], blade: [0.9, 0, 0.6, 0.15, [0.2, 0.14, 0.09]], space: [0.4, 0, 0, 0.2, [0.2, 0.2, 0.2]], holodeck: [0.6, 0, 0, 0.35, [0.4, 0.32, 0.22]], ioi: [0.1, 0, 0, 0], vector: [0, 0, 0, 0],
  hub: [0.25, 0, 0, 0], kaiju: [0.6, 0, 0, 0.1], room: [0.35, 0, 0, 0], cold: [0.3, 0, 0, 0], tomb: [1, 0.35, 0.3, 0.15, [0.2, 0.18, 0.15]], cave: [0.9, 0.4, 0.7, 0],
  arcade: [0.4, 0, 0, 0], club: [0.15, 0, 0, 0], abyss: [0.8, 0, 0, 0], gilded: [0.2, 0, 0, 0], hangar: [0.5, 0, 0, 0], void: [0.3, 0, 0, 0], dream: [0.8, 0, 0, 0.3, [0.1, 0.08, 0.07]],
};
const ZONE = { apt: [0.7, 0, 0, 0], hideout: [0.9, 0, 0, 0.1], tyrell: [0.4, 0, 0, 0.1], goonies: [0.7, 0.5, 0.3, 0] };

export function ageOf(L) { return ZONE[L.id] || AGE[L.look] || [0.5, 0, 0, 0]; }

/** The colour of whatever lies underfoot. */
export function groundColour(L) {
  const t = L.terrain;
  if (t && t.ground !== 'vector') { const a = albedo(t.ground), b = albedo(t.alt), k = t.tint || [1, 1, 1]; return a.map((v, i) => (v * 0.7 + b[i] * 0.3) * k[i]); }
  const r = L.rooms[0];
  if (r) { const a = albedo(r.floor), k = r.fc || [1, 1, 1]; return a.map((v, i) => v * k[i]); }
  return null;
}

export function setAge(L, stage) {
  const [w, m, wet, dust, dc] = ageOf(L);
  env.uAge.value.set(w, m, wet, dust);
  env.uDust.value.setRGB(...(dc || [0.3, 0.27, 0.23]));
  env.uGrime.value.setRGB(...(L.indoor ? [0.08, 0.07, 0.06] : [0.1, 0.085, 0.065]));
  env.uReach.value = L.giant ? 6 : 1;
  const g = groundColour(L);
  stage.ground = g ? new THREE.Color(...g) : null; stage.indoor = !!L.indoor; stage.reach = L.giant ? 8 : 1;
  stage.applyBounce?.();
}
