// Light and grade laid over a place for the scenes of chapters 12–23. Pure data.
// Keys are 'place/variant', 'place' or 'chapter/scene'; later, narrower keys win.
// `ev` shifts exposure in stops through g.grade, so it rides on top of whatever the place and renderer settle on.
// `over` goes to g.look() and `light` to g.shotLight.

const DAY_HARD = { ambient: 0.6, contrast: 1.2, charFill: 0.06, rim: { power: 0.35 }, shadows: [-0.006, 0.002, 0.008] };

export const MOODS = {
  // The flat sits inside an outdoor set: the walkway is cool and bright, the rooms dimmer and warmer.
  'aft-apartment': { over: { exposure: -0.6, tint: [0.92, 1.0, 1.05], sat: 0.85 }, light: { preset: 'side', from: [-3.1, 1.8, -7.4], fill: 0.25, soft: 1.3 } },
  'jade/walkway': { over: { exposure: -0.1, tint: [0.88, 1.0, 1.1], sat: 0.78 }, light: { preset: 'natural', from: [0, 3, 12] } },
  'jade/door': { over: { exposure: -0.15, tint: [0.88, 1.0, 1.1], sat: 0.85 }, light: { preset: 'side', from: [0, 3, 12], fill: 0.3 } },

  // Shared places.
  'villa/wrecked': { ev: -0.45, over: { sat: 1.08, tint: [1.01, 1.0, 0.98], contrast: 1.2, charFill: 0.1, rim: { power: 0.3 }, vignette: 0.55 }, light: { preset: 'side', fill: 0.22 } },
  'villa/night': { ev: -0.2, light: { preset: 'lowkey' } },
  corridor: { ev: 0.35, over: { tint: [0.86, 1.0, 1.14], sat: 0.7, ambientTint: [0.9, 1.0, 1.1], lamps: { color: '#fff0e0' }, charFill: 0.1 } },
  elevator: { over: { tint: [0.95, 1.0, 1.05], sat: 0.85 } },
  roof: { ev: -0.45, over: { ...DAY_HARD, ambient: 0.5, sat: 1.15, tint: [0.93, 1.0, 1.03], sun: { power: 4.2, soft: 0.7 }, autoExposure: 0.35 }, light: { preset: 'hard', fill: 0.3 } },
  forecourt: { ev: -0.2, over: { ...DAY_HARD, sat: 1.05, tint: [1.03, 1.0, 0.95] }, light: { preset: 'side', fill: 0.3 } },
  lobby: { over: { tint: [0.98, 1.0, 1.02], contrast: 1.18, charFill: 0.1 } },
  'tiger/comet': { over: { tint: [1.08, 1.0, 0.95], exposure: 0.05, sat: 0.85 } },
  'ransom/truth': { over: { tint: [1.06, 1.0, 0.96], exposure: 0.0, sat: 0.85 } },
  'highway/dawn': { over: { contrast: 1.14, charFill: 0.08 } },
};

const join = (a, b) => {
  if (!a) return b; if (!b) return a;
  const o = { ...a };
  for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? { ...a[k], ...b[k] } : b[k];
  return o;
};
export function moodOf(g) {
  return join(join(MOODS[g.placeId], MOODS[`${g.placeId}/${g.variant}`]), MOODS[`${g.chapter?.id}/${g.scene?.id}`]);
}
const TREATED = /^(flashback|cctv|snapshot)$/;

// Called as each scene starts and whenever it moves.
export function setMood(g) {
  if (!g.moodLook) {
    const raw = g.look.bind(g);
    g.moodLook = raw;
    g.look = (id, over = {}, sec = 0) => { const m = TREATED.test(id) ? null : moodOf(g); return raw(id, m?.over ? join(m.over, over) : over, sec); };
  }
  const m = moodOf(g);
  g.fx.exposure = m?.ev || 0; delete g.fxTo.exposure;
  g.shotLight = m?.light;
  if (TREATED.test(g.lookId)) return;
  const over = m?.over || {};
  if (JSON.stringify(over) !== JSON.stringify(g.lookOver || {})) g.moodLook(g.lookId, over, 0);
}
