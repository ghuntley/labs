// Light, air and grade for each mood, outdoors and in.
const OUT = {
  day: { sky: 'day', el: 0.62, az: -0.9, sun: 0xfff0dc, sunI: 3.4, envI: 0.9, fog: 0.0016, fogH: 0.012, fogCol: 0xa8b8cc, fogI: 0.75, fogSun: 0xffd8a0, fogSunI: 0.5, exp: 0.95, ground: 0x4a4436 },
  noon: { sky: 'day', el: 1.0, az: -0.6, sun: 0xfff6ea, sunI: 3.6, envI: 0.9, fog: 0.0012, fogH: 0.012, fogCol: 0xa8b8cc, fogI: 0.75, exp: 0.9, ground: 0x4a4436 },
  dusk: { sky: 'gold', el: 0.2, az: -1.9, sun: 0xffa860, sunI: 4.2, envI: 0.75, skyI: 0.9, fog: 0.0026, fogH: 0.015, fogCol: 0x8a8098, fogI: 0.6, fogSun: 0xff9040, fogSunI: 1.3, exp: 1.05, rays: 0.4, sat: 1.1, gain: [1.05, 1, 0.95], ground: 0x3a3028, lit: 1.2 },
  dawn: { sky: 'dawn', el: 0.24, az: -0.7, sun: 0xffc890, sunI: 3.4, envI: 0.8, skyI: 0.8, fog: 0.003, fogH: 0.03, fogCol: 0xa8a8c0, fogI: 0.55, fogSun: 0xffb070, fogSunI: 0.6, exp: 1.05, rays: 0.45, ground: 0x3a3430 },
  night: { sky: 'night', el: 0.75, az: -0.8, sun: 0x8aa8ff, sunI: 1.4, skyI: 0.12, skyTint: 0x8090ff, envI: 2.4, stars: 1, fog: 0.004, fogH: 0.03, fogCol: 0x283c64, fogI: 0.7, exp: 2.1, rays: 0, bake: 1.6, glow: 1.3, lit: 1.3, ground: 0x101018, amb: 0x3a4c80, ambI: 0.6, vig: 0.38 },
  moon: { sky: 'night', el: 0.6, az: -2.2, sun: 0xa0b8ff, sunI: 1.1, skyI: 0.12, skyTint: 0x90a0ff, envI: 2.2, stars: 0.8, fog: 0.004, fogH: 0.03, fogCol: 0x283858, fogI: 0.6, fogSun: 0x6080c0, fogSunI: 0.3, exp: 1.5, rays: 0.1, sat: 0.8, bake: 1.3, ground: 0x101018, amb: 0x30406a, ambI: 0.3 },
  winter: { sky: 'grey', el: 0.4, az: -1, sun: 0xfff0e0, sunI: 2.4, envI: 0.8, skyI: 1.1, snow: 1, fog: 0.005, fogH: 0.02, fogCol: 0xb8c0cc, fogI: 0.6, exp: 0.9, sat: 0.85, rays: 0, weather: 'snow', ground: 0x808890, gain: [0.97, 1, 1.05] },
  fire: { sky: 'night', el: 0.7, az: -0.8, sun: 0x8098e0, sunI: 1.3, skyI: 0.12, skyTint: 0x8090ff, envI: 2.5, stars: 1, fog: 0.006, fogH: 0.04, fogCol: 0x30304a, fogI: 0.9, exp: 2.3, rays: 0, bake: 2.4, ground: 0x100c0c, amb: 0x4a5080, ambI: 0.8, vig: 0.38 },
  storm: { sky: 'grey', el: 0.6, az: 0, sun: 0xd0d8e8, sunI: 0.9, envI: 1.0, skyI: 0.9, snow: 1, fog: 0.03, fogH: 0.01, fogCol: 0xc0c8d4, fogI: 0.55, haze: 1, exp: 1.05, sat: 0.7, rays: 0, weather: 'blizzard', wind: 3, ground: 0x808890 },
  rain: { sky: 'grey', el: 0.7, az: 0.5, sun: 0xc8d0e0, sunI: 1.0, envI: 1.1, skyI: 0.7, skyTint: 0xb0b8c8, wet: 1, fog: 0.007, fogH: 0.02, fogCol: 0x70788a, fogI: 0.5, haze: 1, exp: 1.5, sat: 0.8, rays: 0, weather: 'rain', wind: 2, bake: 1.6, lit: 1.4 },
  eruption: { sky: 'dusk', el: 0.5, az: -1.4, sun: 0xffa868, sunI: 3.2, envI: 0.9, env: 'grey', envTint: 0xffb088, skyI: 0.6, skyTint: 0xffb090, fog: 0.003, fogH: 0.01, fogCol: 0x5a4038, fogI: 0.7, fogSun: 0xff7030, fogSunI: 0.8, cloud: 0.9, haze: 1, exp: 1.25, sat: 0.95, con: 1.08, rays: 0.3, weather: 'ash', amb: 0x806860, ambI: 0.25, vig: 0.45 },
  space: { space: true, env: 'night', envTint: 0x90a8e0, el: 0.35, az: -0.5, sun: 0xfff8f0, sunI: 4.5, envI: 1.6, fog: 0, exp: 1.0, rays: 0.15, amb: 0x6080c0, ambI: 0.12, planet: [1.5, -7.6, -3.2], bloom: 0.09, shadowR: 30 },
  inner: { sky: 'dawn', el: 0.9, az: -1, sun: 0xfff0e0, sunI: 2.6, envI: 1.0, fog: 0.0015, fogH: 0.004, fogCol: 0x90a8c0, fogI: 0.6, exp: 1.0, rays: 0 },
};
OUT.title = { ...OUT.dusk, el: 0.3, az: 2.2, sunI: 4.5, envI: 1.0, exp: 1.25, fog: 0.0018, shadowR: 40 };
OUT.dark = OUT.night; OUT.alarm = { ...OUT.night, amb: 0x802020 }; OUT.stage = OUT.dusk;

const IN = { env: 'hall', sun: 0xffe2b8, sunI: 3.2, el: 0.6, az: -1.3, envI: 0.55, fog: 0.006, fogH: 0.001, fogCol: 0x403428, fogI: 0.5, fogMax: 0.5, exp: 1.25, rays: 0, amb: 0xffe0c0, ambI: 0.06, bake: 1.0, lit: 1.6, vig: 0.42, shadowR: 24, shaft: 1 };
const INSIDE = {
  day: {}, noon: { sunI: 4, el: 1.1 },
  dusk: { sun: 0xffa060, sunI: 3.0, el: 0.4, envI: 0.45, lit: 1.0, bake: 1.3, exp: 1.35 },
  dawn: { sun: 0xffc090, el: 0.35 },
  night: { sun: 0x7090ff, sunI: 0.5, envI: 0.22, envTint: 0x8090c0, lit: 0.25, bake: 1.7, exp: 1.6, shaft: 0.15, amb: 0x8090c0, ambI: 0.05, fogCol: 0x201810 },
  winter: { sun: 0xd0e0ff, sunI: 1.6, lit: 1.2, envTint: 0xc0d0ff },
  dark: { sunI: 0, shadow: false, envI: 0.5, envTint: 0xa09080, bake: 1.9, exp: 1.9, shaft: 0, amb: 0x9080b0, ambI: 0.28, fog: 0.012, fogCol: 0x18120e, vig: 0.5 },
  stage: { sun: 0xfff0d0, sunI: 4.5, el: 1.25, envI: 0.35, bake: 1.5, exp: 1.3, lit: 0.8 },
  alarm: { sun: 0xff3020, sunI: 1.5, envI: 0.3, envTint: 0xff4030, lit: 0.6, bake: 1.2, exp: 1.5, shaft: 0.2, amb: 0xff2010, ambI: 0.12, fogCol: 0x400808, fogI: 1, alarm: true },
  inner: { env: 'day', sun: 0xc0d8ff, sunI: 1.2, el: 1.2, envI: 0.5, envTint: 0xa0b8e0, bake: 1.6, exp: 1.3, shaft: 0, fog: 0.012, fogCol: 0x18243a, fogI: 1, amb: 0x6080c0, ambI: 0.08, lit: 1 },
};
INSIDE.space = INSIDE.inner;

// How weathered and overgrown each place is.
const AGE = { library: [0.6], refectory: [0.9], chalkhall: [0.7], cell: [0.9], cellar: [1.4], belfry: [1.1], messal: [0.6], chancel: [0.6], rotunda: [0.5], foundry: [1.5], hedron: [0.6],
  cloister: [0.8, 0.6], meadow: [1, 0.8], grove: [1.1, 1], gate: [1, 0.7], starhenge: [1, 0.3], town: [1.3, 0.3], desert: [1.1, 0], wilds: [1.3, 1], ice: [0.8, 0], harbor: [1.4, 0.6],
  orithena: [1.2, 0.2], tredegarh: [0.8, 0.6], elkhazg: [0.7, 0], orbit: [0.5, 0], hull: [0.6, 0], orb: [0.4, 0.3], crater: [1.2, 0.8], periklyne: [0.6, 0.2] };
export function lookFor(L, mood) {
  const l = lightFor(L, mood), [age, moss] = AGE[L.id] || [1, 0.3];
  const items = L.items || [], slab = items.find(i => i.floor) || items.find(i => i.mat && i.y <= 0.1 && i.y + (i.h || 0) < 0.2);
  return Object.assign(l, { indoor: !!L.indoor, age, moss: L.indoor || l.snow ? 0 : moss || 0, floorMat: L.ground && !L.high && !slab ? L.ground.a : slab?.mat, floorY: L.ground && !L.high ? L.ground.y || 0 : 0 });
}
function lightFor(L, mood) {
  const o = OUT[mood] || OUT.day;
  if (L.indoor) {
    const l = { sky: o.sky || 'day', skyI: o.skyI ?? 1, skyTint: o.skyTint, ...IN, ...(INSIDE[mood] || {}) };
    if (L.id === 'chancel') Object.assign(l, { shadowR: 30, fog: 0.004, el: Math.max(l.el, 1.05), envI: l.envI * 1.3 });
    if (L.id === 'foundry') Object.assign(l, { env: 'grey', fog: 0.012, fogCol: 0x302c28, envTint: 0xc0c8d0 });
    if (L.id === 'belfry') Object.assign(l, { shaft: 1, envI: 0.45, exp: 1.9, ambI: 0.16 });
    return l;
  }
  const l = { ...o };
  if (L.space) { Object.assign(l, OUT.space); if (L.id === 'hull') Object.assign(l, { el: 0.6, az: 2.2, ambI: 0.35, amb: 0x8090b0, exp: 1.3 }); if (mood === 'night') Object.assign(l, { sun: 0x90a8ff, sunI: 1.3, el: 0.15, exp: 1.5, amb: 0x4060c0, ambI: 0.3, planet: [3, -7.4, -4.5] }); delete l.sky; return l; }
  if (L.high) Object.assign(l, { fogBase: -130, fog: l.fog * 0.8, fogH: 0.006 });
  if (L.id === 'ice' && mood === 'day') Object.assign(l, { sky: 'day', el: 0.35, sunI: 3, exp: 0.85, fogCol: 0xc0d0e8, fog: 0.003, snow: 1 });
  if (L.id === 'ice') l.snow = 1;
  if (L.id === 'desert') Object.assign(l, { fogCol: mood === 'dusk' ? 0xa08070 : 0xd0b8a0, ground: 0x806040 });
  if (L.id === 'cloister' || L.id === 'elkhazg') l.el = Math.max(l.el, 0.55);
  if (L.id === 'orb') { Object.assign(l, OUT.inner, { shadowR: 26 }); if (mood === 'dusk') Object.assign(l, { sun: 0xffb080, sunI: 2.2, el: 0.5, fogCol: 0x806878, envI: 0.7, bake: 1.8, exp: 1.2, envTint: 0xffc0a0 }); l.bake ??= 0.6; }
  if (L.id === 'periklyne') Object.assign(l, OUT.dusk, { el: 0.32, az: -2.3, shadowR: 30 });
  if (mood === 'day' || mood === 'noon' || mood === 'winter') l.bake ??= 0.5;
  return l;
}
