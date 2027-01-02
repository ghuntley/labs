// Sets and shared models from the nature owner. Pure data at import time.
// Models in PROPS (engine/vocab.js) are served by nature.prop(); list extra factories here.
const marks = { start: { at: [0, -1], yaw: Math.PI }, a: { at: [1.8, 0], yaw: Math.PI + .4 }, b: { at: [-1.8, 0], yaw: Math.PI - .4 } };

export const sets = {
  'look-stage': { id: 'look-stage', light: 'meadow_day', bounds: [-20, -2, -20, 20, 12, 20], floor: 0, surface: 'stone', marks, nature: false,
    variants: { room: { light: 'cathedral', bounds: [-7, 0, -7, 7, 6, 7], env: { interior: true, sun: { dir: [1, .45, .05] } } } },
    view: () => import('../gfx/lookdev.js') },
};
export const models = {};
