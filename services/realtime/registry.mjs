export const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
export const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));

// Public namespaces are opt-in. Keep old save decoders when adding schemas.
export const registry = new Map([
  ['realtime-demo', {
    modes: {
      'dash-v1': {
        min: 2, max: 4, durationMs: 10_000,
        validate: (state, previous) => exact(state, 'steps') && integer(state.steps, previous?.steps ?? 0, 100),
      },
    },
    boards: {
      'steps-v1': ({ score, stats }) => integer(score, 0, 100) && exact(stats, 'left', 'right') &&
        integer(stats.left, 0) && integer(stats.right, 0) && stats.left + stats.right === score &&
        Math.abs(stats.left - stats.right) <= 1,
    },
    slots: {
      auto: { 1: data => exact(data, 'highestUnlocked') && integer(data.highestUnlocked, 1, 5) },
    },
  }],
]);
