// Physically based surfaces: every solid surface in the world is one of these.
// Each has a colour map and a packed map of normal and roughness in assets/tex/.
import { ALBEDO } from './gfx/baked.js';

// Scanned and built surfaces: roughness scale, metalness, normal strength.
export const SURF = {
  marble: [0.5, 0, 0.6], tiles: [0.7, 0, 1], wood: [0.8, 0, 0.8], panelwood: [0.8, 0, 1], deck: [1, 0.6, 1], hull: [1, 0.45, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1], rust: [1, 0.3, 1],
  floor: [0.8, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.9, 0, 1], snow: [0.9, 0, 0.6], onyx: [1.25, 0, 0.5], granite: [0.7, 0, 0.8], white: [0.6, 0, 0.8], container: [0.9, 0.4, 1],
  facade: [1, 0.3, 1],
};

// Finishes that take their colour from the model's tint: maps, roughness scale, metalness, normal strength, metres per repeat.
export const FINISH = {
  steel: ['steel', 0.95, 1, 0.8, 1.2], chrome: ['chrome', 0.95, 1, 0.5, 1], gloss: ['gloss', 1, 0.1, 0.6, 1.2],
  plain: ['plain', 1, 0, 0.7, 1.2], flesh: ['flesh', 1, 0, 1, 5], crystal: ['chrome', 0.8, 0.3, 0.6, 1],
};

// Surfaces with maps of their own choosing, and those that need none.
export const OTHER = { sail: 'cloth', cloth2: 'cloth', leaf: 'foliage', glass: null, fluid: null, glow: null };

// The maps a surface loads, or undefined for a surface nobody has defined.
export function mapsOf(name) {
  if (name in ALBEDO) return [`tex/${name}.webp`, `tex/${name}_n.webp`, ...(RELIEF[name] ? [`tex/${name}_h.webp`] : [])];
  if (name in FINISH) return [`tex/${FINISH[name][0]}.webp`, `tex/${FINISH[name][0]}_n.webp`, ...(RELIEF[name] ? [`tex/${name}_h.webp`] : [])];
  if (!(name in OTHER)) return undefined;
  const m = OTHER[name];
  return !m ? [] : m === 'foliage' ? ['tex/foliage.webp'] : [`tex/${m}.webp`, `tex/${m}_n.webp`];
}

// Relief carved by parallax occlusion mapping, in metres at the usual scale of each surface.
export const RELIEF = {
  old: 0.09, castle: 0.08, cobble: 0.06, flag: 0.045, rock: 0.1, cliff: 0.2, bark: 0.05, gravel: 0.04, dirt: 0.03, grass: 0.025, sand: 0.02,
  hull: 0.025, deck: 0.018, metal: 0.008, iron: 0.04, container: 0.05, rust: 0.008, concrete: 0.008, asphalt: 0.012,
  panelwood: 0.025, wood: 0.004, tiles: 0.008, granite: 0.01, marble: 0.005, white: 0.006, onyx: 0.006, velvet: 0.006, leather: 0.006,
  facade: 0.3, flesh: 0.08,
};
// Rough masonry and corrugated sheet: their outer edges are left crisp so that relief can carve the outline.
export const CARVED = new Set(['old', 'castle', 'cobble', 'flag', 'rock', 'cliff', 'bark', 'gravel', 'iron', 'container', 'hull', 'deck', 'panelwood']);

// How each surface ages: [wear on edges, grime, imperfections in the finish, kind of wear].
// Kinds: 0 stone and plaster chip pale, 1 painted metal chips to bare steel, 2 bare metal polishes, 3 wood and cloth scuff.
const AGE = {
  metal: [0.8, 0.8, 0.8, 2], steel: [0.9, 0.6, 1, 2], chrome: [0.2, 0.2, 0.8, 2], hull: [0.8, 0.8, 0.8, 1], deck: [0.5, 0.9, 0.8, 1], container: [0.8, 1, 0.6, 1],
  iron: [0.5, 1, 0.6, 1], rust: [0.3, 1, 0.4, 1], plain: [0.7, 0.6, 0.7, 1], gloss: [0.5, 0.3, 1, 0],
  wood: [0.7, 0.5, 0.7, 3], panelwood: [0.6, 0.4, 0.7, 3], leather: [0.7, 0.4, 0.6, 3], cloth: [0, 0.4, 0.3, 3], velvet: [0, 0.3, 0.3, 3],
  marble: [0.4, 0.35, 0.8, 0], onyx: [0.35, 0.25, 0.9, 0], granite: [0.6, 0.6, 0.7, 0], tiles: [0.4, 0.6, 0.8, 0], white: [0.4, 0.6, 0.7, 0],
  bark: [0, 0.5, 0.2, 3], rock: [0.3, 0.7, 0.3, 0], cliff: [0.2, 0.6, 0.2, 0], facade: [0, 0.3, 0.3, 0],
};
export const ageOf = name => AGE[name] || [0.7, 0.8, 0.5, 0];
// Light that passes into the surface and out again nearby.
export const SCATTER = { flesh: [1, 0.35, 0.3], marble: [0.5, 0.42, 0.36], cloth: [0.3, 0.28, 0.26], velvet: [0.25, 0.2, 0.2], sail: [0.6, 0.55, 0.5], crystal: [0.5, 0.7, 1] };

// Broad plain faces are divided into panels: [width, height in metres, kind].
// Kinds: 1 bolted plating, 2 cast or dressed slabs in staggered courses.
export const SEAMS = {
  steel: [1.2, 0.8, 1], plain: [1.2, 0.8, 1], gloss: [1.6, 1.0, 1], metal: [1.5, 1.0, 1], rust: [1.5, 1.0, 1],
  concrete: [3, 1.5, 2], floor: [4, 4, 2], plaster: [3, 3, 2], granite: [3, 1.5, 2],
};
// Of those, the ones that are divided on modelled things as well as on plain blocks.
export const KIT_SEAMS = new Set(['metal', 'concrete', 'floor', 'granite']);
// How many panels fit along a face `len` metres long; none if it is too small to divide.
export const panelsAlong = (len, size) => (len < size * 1.5 ? 0 : Math.round(len / size));

export const SOLIDLESS = new Set(['glow', 'leaf', 'glass', 'sail', 'cloth2', 'fluid']);
// Surfaces whose meshes are read for edges and curvature.
export const shaped = name => name in ALBEDO || (name in FINISH && name !== 'crystal');
