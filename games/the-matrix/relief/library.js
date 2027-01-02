// Relief of the shared library materials. Pure data.
// depth in millimetres; lo and hi are the stored heights that map to the bottom and the top;
// shadow scales self-shadowing; cut = 0 keeps silhouettes whole.

const L = (mm, lo, hi, o = {}) => ({ depth: mm / 1000, lo, hi, shadow: 0.8, cut: mm >= 8, ...o });

export const LIB = {
  concrete: L(4, 0.25, 0.72, { shadow: 0.5 }),
  concrete_dark: L(5, 0.18, 0.76, { shadow: 0.6 }),
  concrete_rough: L(8, 0.15, 0.8),
  asphalt: L(7, 0.12, 0.92),
  asphalt_wet: L(7, 0.12, 0.92, { shadow: 0.5 }),
  pavement: L(12, 0.25, 0.86),
  brick: L(16, 0.1, 0.86),
  brick_dark: L(20, 0.08, 0.88),
  brick_painted: L(14, 0.15, 0.9),
  plaster: L(3, 0.25, 0.78, { shadow: 0.4 }),
  plaster_peeling: L(10, 0.45, 0.94),
  plaster_dirty: L(4, 0, 0.96, { shadow: 0.5 }),
  wallpaper_old: L(4, 0.28, 0.68, { shadow: 0.5 }),
  ceiling_tile: L(10, 0.24, 0.72, { shadow: 0.6 }),
  carpet: L(4, 0.22, 0.7, { shadow: 0.4 }),
  carpet_dirty: L(4, 0.24, 0.8, { shadow: 0.4 }),
  wood_floor: L(5, 0.55, 0.96, { shadow: 0.6 }),
  wood_worn: L(10, 0.4, 0.91),
  tatami: L(8, 0.2, 0.94, { shadow: 0.6 }),
  stone_tile: L(10, 0.1, 0.8),
  tile_white: L(5, 0.3, 0.93, { shadow: 0.6 }),
  tile_green: L(5, 0.13, 0.98, { shadow: 0.6 }),
  tile_dirty: L(5, 0.08, 0.8, { shadow: 0.6 }),
  tile_check: L(4, 0.55, 0.83, { shadow: 0.6 }),
  metal_dark: L(6, 0.15, 0.85),
  metal_rust: L(5, 0.12, 0.62, { shadow: 0.6 }),
  metal_grate: L(12, 0, 0.96, { cut: false }),
  metal_diamond: L(3, 0.03, 0.88),
  corrugated: L(18, 0.04, 0.93),
  roof_tar: L(12, 0.12, 0.64),
  roof_gravel: L(20, 0.24, 0.82),
  curtain: L(25, 0.03, 0.92, { shadow: 0.4, cut: false }),
  rock: L(45, 0.1, 0.9),
  dirt: L(25, 0.08, 0.74),
  scorched: L(20, 0.04, 0.9),
  organic: L(30, 0.03, 0.76),
  flesh_pod: L(10, 0.09, 0.54, { shadow: 0.3, cut: false }),
  foliage: L(25, 0.04, 0.94, { shadow: 0.6, cut: false }),
};

// Fallback range for library materials that only get relief when an author asks for it.
export const LIB_OTHER = L(0, 0.1, 0.9, { shadow: 0.6, cut: false });
