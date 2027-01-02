// Scenes of the test bench.
const H = { tenement: 24, deco: 70, gothic: 60, victorian: 20, warehouse: 24, hotel: 44, office: 44, brownstone: 15, mansion: 14, theatre: 20, industrial: 18, spire: 60, chimney: 40 };
const Wd = { brownstone: 14, spire: 12, chimney: 7, mansion: 24 };
export default {
  async grid({ R, C, City, look, P }) {
    const city = new City({ seed: +(P.get('seed') || 3), grid: { cols: 6, rows: 6, high: 70 } });
    const view = await C.createCityView(R, city, {});
    if (look === 'day') view.set({ daylight: 1 });
    return { city, view, cam: [2, 1.8, 60], at: [0, 14, 0] };
  },
  async styles({ R, C, City, STYLES, P, look }) {
    const list = P.get('only') ? P.get('only').split(',') : STYLES;
    const buildings = list.map((s, i) => ({ id: s, style: s, x: i * 400, z: 0, w: +(P.get('w') || Wd[s] || 22), d: +(P.get('w') || Wd[s] || 20), h: +(P.get('h') || H[s]), seed: +(P.get('seed') || 11) + i, lit: 0.45, sign: P.get('sign') || '', crown: P.get('crown') || '' }));
    const city = new City({ buildings });
    const view = await C.createCityView(R, city, { skyline: false, traffic: false, streets: false });
    if (look === 'day') view.set({ daylight: 1 });
    const show = (i, mode = 0) => {
      const b = city.list[typeof i === 'string' ? list.indexOf(i) : i], h = b.h, k = Math.max(h, b.w);
      if (mode === 0) cam([b.x + k * 0.55 + 6, h * 0.4 + 3, k * 1.05 + 14], [b.x, h * 0.55, 0]);
      else if (mode === 1) cam([b.x + 7, 2.2, b.d / 2 + 13], [b.x - 1, 4.5, b.d / 2]);
      else if (mode === 2) cam([b.x + 5, h * 0.6, b.d / 2 + 9], [b.x, h * 0.6, b.d / 2]);
      else if (mode === 3) cam([b.x + k * 0.5, h + k * 0.5, k * 0.7 + 8], [b.x, h, 0]);
      else cam([b.x + 60, h * 0.6 + 20, 110 + (mode - 4) * 120], [b.x, h * 0.5, 0]);
      return step(2);
    };
    return { city, view, show, cam: [20, 12, 50], at: [0, 12, 0] };
  },
};
