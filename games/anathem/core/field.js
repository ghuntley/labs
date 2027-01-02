// Geometry of the Periklyne, shared by the layout, the simulation and the hub.
const TAU = Math.PI * 2, at = (a, r) => [+(Math.sin(a) * r).toFixed(2), +(Math.cos(a) * r).toFixed(2)];
export const ARENA_R = 24;
export const ARENA = Array.from({ length: 8 }, (_, i) => at(i / 8 * TAU, i % 2 ? 19 : 13.5));
export const PILLARS = Array.from({ length: 6 }, (_, i) => at((i + 0.5) / 6 * TAU, 11));
export const BLOCKS = [[0, 0, 2.6], ...PILLARS.map(([x, z]) => [x, z, 0.8])];
