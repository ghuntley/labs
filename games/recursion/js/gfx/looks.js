// Shared lighting and skies.
export const room = (o = {}) => ({ env: 'home', envI: 0.25, bg: '#080808', fog: ['#120e0c', 0.012], bake: 3, rim: ['#ffc8a0', 0.3], fill: ['#ffe0c8', 0.14], amb: '#a09080', ambI: 0.45, grade: { bloom: 0.07, contrast: 1.05, vig: 0.42, sat: 0.95 }, ...o });
export const cool = (o = {}) => room({ env: 'studio', envI: 0.2, bg: '#05070a', fog: ['#0a1018', 0.015], rim: ['#80c0ff', 0.45], fill: ['#c8d8f0', 0.15], amb: '#8090a8', ...o });
export const dayRoom = (o = {}) => room({ env: 'home', envI: 0.6, fog: ['#c8c0b8', 0.004], bake: 2, rim: ['#fff0e0', 0.25], fill: ['#ffffff', 0.16], ambI: 0.7, grade: { bloom: 0.06, contrast: 1.03, vig: 0.35 }, ...o });

const SKY = {
  day: { top: '#2c5ea8', hor: '#b0c6dc', sun: '#fff0dc', si: 3, dir: [0.5, 0.8, 0.35], env: 'day', ei: 0.8, fog: 0.003, cl: 0.35, sk: 0.7 },
  autumn: { top: '#2f62a8', hor: '#c8d0d8', sun: '#ffe0b0', si: 3, dir: [-0.6, 0.55, 0.5], env: 'day', ei: 0.75, fog: 0.003, cl: 0.3, sk: 0.6 },
  overcast: { top: '#7a828c', hor: '#b4b8bc', sun: '#e0e4e8', si: 1.3, dir: [-0.5, 0.8, 0.3], env: 'overcast', ei: 0.75, fog: 0.006, cl: 0.95, sk: 0.3 },
  storm: { top: '#2a3038', hor: '#565e68', sun: '#a0b0c8', si: 0.9, dir: [-0.5, 0.6, -0.4], env: 'overcast', ei: 0.45, fog: 0.014, cl: 1, sk: 0.1 },
  dawn: { top: '#3a4a70', hor: '#e0a888', sun: '#ffb080', si: 2, dir: [0.4, 0.14, -1], env: 'dawn', ei: 0.6, fog: 0.005, cl: 0.45, glow: 0.08 },
  dusk: { top: '#2a3058', hor: '#e08850', sun: '#ff9050', si: 2.2, dir: [-0.5, 0.12, -1], env: 'dusk', ei: 0.55, fog: 0.004, cl: 0.45, glow: 0.12 },
  morning: { top: '#4a80c0', hor: '#e8d8c0', sun: '#ffe8c8', si: 3.2, dir: [0.7, 0.45, -0.4], env: 'day', ei: 0.8, fog: 0.0022, cl: 0.15 },
  mist: { top: '#8a98a4', hor: '#c4c8c8', sun: '#f0e8e0', si: 1.2, dir: [0.3, 0.3, -1], env: 'overcast', ei: 0.8, fog: 0.012, cl: 0.8, sk: 0.5 },
  night: { top: '#04060c', hor: '#1c2030', sun: '#90a8e0', si: 0.5, dir: [-0.4, 0.6, -0.6], env: 'night', ei: 0.15, fog: 0.012, cl: 0.3, sk: 0.25, stars: 0.6, night: 1 },
  city: { top: '#0a0c16', hor: '#3a3040', sun: '#8090c0', si: 0.3, dir: [-0.4, 0.7, -0.4], env: 'night', ei: 0.15, fog: 0.012, cl: 0.6, sk: 0, night: 1 },
  snow: { top: '#2a2430', hor: '#6a5060', sun: '#a0a0c0', si: 0.4, dir: [-0.4, 0.7, -0.4], env: 'night', ei: 0.2, fog: 0.02, cl: 1, sk: 0, night: 1 },
  doom: { top: '#3a2420', hor: '#c86030', sun: '#ff8040', si: 1.6, dir: [0.2, 0.2, -1], env: 'dusk', ei: 0.5, fog: 0.008, cl: 0.7, glow: 0.2 },
  ash: { top: '#2a2220', hor: '#8a5a40', sun: '#ff9060', si: 1.0, dir: [0.2, 0.3, -1], env: 'dusk', ei: 0.45, fog: 0.022, cl: 0.9, glow: 0.1, sk: 0.5 },
};
export function outdoor(k, name, o = {}) {
  const p = { ...SKY[name], ...o.sky }, fog = o.fogC || p.hor;
  k.sky('atmos', { top: p.top, hor: p.hor, bot: p.bot || fog, sun: p.sun, sunK: p.sk ?? 1, dir: p.dir, k: p.k ?? 1, p: [p.cl, 0.25, p.glow || 0, p.stars || 0] });
  const { sky, fogC, fogD, grade, ...rest } = o;
  k.look = { env: p.env, envI: p.ei, bg: fog, fog: [fog, fogD ?? p.fog], sun: [p.sun, p.si, [p.dir[0], Math.max(0.35, p.dir[1]), p.dir[2]]], bake: p.night ? 2.6 : 1.5,
    rim: [p.sun, p.night ? 0.5 : 0.25], fill: ['#c0c8e0', p.night ? 0.16 : 0.12], amb: p.night ? '#6070a0' : '#b0b0b8', ambI: p.night ? 0.4 : 0.75, shadowR: 20, win: p.night ? 1 : 0.25,
    out: true, grade: { exposure: p.night ? 1.1 : 0.92, bloom: p.night ? 0.09 : 0.05, sat: 1, contrast: 1.05, vig: 0.35, ...grade }, ...rest };
  k.open = true; k.night = !!p.night;
  return p;
}
