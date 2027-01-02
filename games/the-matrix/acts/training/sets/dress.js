// Limits on the shared dressing (dress/) laid over these sets. Each set already carries its own
// clutter and decals, so the shared layer mostly adds wear and stays off the ground the builders
// keep clear for staging (see the keep_* calls in tests/the-matrix/training/build_*.py).
const solid = box => ({ box, what: 'solid' });
const lane = (path, r) => ({ path, r, what: 'solid' });
// Stencils, hazard stripes and seams are authored in the models.
const MARKS = ['stencil_ship', 'stencil_ind', 'hazard', 'sign', 'plate', 'seam', 'weld', 'panel'];

export const DRESS = {
  // Loose gear lines the hull. Nothing lands above the ceiling, in the ring around the chairs or before a hatch.
  'neb-core': { area: [-8.2, -0.5, -8.2, 8.2, 5.9, 8.2], clutter: 0.6, decals: 0.7, avoid: MARKS, layers: { base: 0.5, corner: false, wall: false, runs: false },
    keepOut: [{ at: [0, 0, 0], r: 6.2, what: 'solid' }, [1.5, 7.0, 2.9, 8.2], [7.2, -1.5, 8.2, 0.1], { box: [-2.2, 1.0, -8.2, 2.2, 3.2, -6.4], what: 'all' }, { box: [-8.2, 1.0, -0.7, -7.5, 2.1, 0.7], what: 'all' }] },
  // The bunk room is furnished and staged tightly; the corridor has its own gear along the walls.
  'neb-quarters': { clutter: 0.5, decals: 0.6, avoid: MARKS, layers: { base: false, corner: 0.5, litter: 0.5 }, keepOut: [[-2.1, -2.1, 2.1, 2.3]] },
  // The cabin is cramped and fully fitted.
  'neb-cockpit': { clutter: false, decals: 0.7 },
  'neb-mess': { clutter: false, decals: 0.6, avoid: MARKS, keepOut: [{ box: [-2.3, 0.6, -0.7, 2.3, 1.0, 0.7], what: 'all' }] },
  'tr-infirmary': { clutter: 0.4, decals: 0.6, avoid: [...MARKS, 'gas_cylinder', 'cargo_cases'], layers: { base: 0.5, litter: false, runs: false },
    keepOut: [[-2.4, -2.6, 2.4, 2.5], [0.7, 2.2, 2.3, 3.6], { at: [10, 0, 0], r: 3 }, [11.5, 2, 13.2, 3.6]] },
  // Rubble already covers the ledge. The chairs, the walk to the edge and the side paths stay open.
  'tr-desert': { clutter: 0.4, decals: 0.7, avoid: ['brick'], layers: { open: 0.4, litter: 0.5 },
    keepOut: [{ at: [0, 0, 0], r: 3.2 }, solid([-4.5, -5, 4.5, 13]), lane([[-2, 0, 1], [-10, 0, 2]], 1.3), lane([[0, 0, 5], [5, 0, 9.5]], 1.3), lane([[0, 0, 5], [-6, 0, 9]], 1.3)] },
  // The roof has its own plant. Nothing stands in the open, on the run-up or where Morpheus lands.
  'tr-jump': { area: [-16, -1, -31, 16, 8, 71], clutter: 0.5, decals: 0.6, avoid: ['puddle'], layers: { open: false, base: 0.6, litter: false, runs: false },
    keepOut: [solid([-6, -31, 6, 2]), solid([-7, 39, 7, 52])] },
  // The crowd fills the plaza and gathers along its edges; planters and litter are already there.
  'tr-street': { clutter: false, decals: 0.8, layers: { 'decals.fixtures': false } },
  // A formal dining room with its own planting and pictures.
  'tr-restaurant': false,
};
