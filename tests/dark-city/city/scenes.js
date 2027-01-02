// Scenes of the test bench.
const H = { tenement: 24, deco: 70, gothic: 60, victorian: 20, warehouse: 24, hotel: 44, office: 44, brownstone: 15, mansion: 14, theatre: 20, industrial: 18, spire: 60, chimney: 40 };
const Wd = { brownstone: 14, spire: 12, chimney: 7, mansion: 24 };
export default {
  async models({ R, C, City, P, look }) {
    const props = P.has('props'), list = (P.get('only') || (props ? C.STREET_PROPS : C.VEHICLES).join(',')).split(',');
    const city = new City({ buildings: [] });
    const view = await C.createCityView(R, city, { skyline: false, traffic: false, streets: { roads: [], blocks: [] } });
    if (look === 'day') view.set({ daylight: 1 });
    const objs = []; let x = 0;
    for (const k of list) {
      const [kind, variant] = k.split(':');
      const o = await (props ? C.streetProp : C.vehicle)(R, kind, { variant: variant !== undefined ? (isNaN(+variant) ? variant : +variant) : 0, beam: P.has('beam'), lod: P.has('lo') ? 1 : 0 });
      const b = new R.THREE.Box3().setFromObject(o), s = b.getSize(new R.THREE.Vector3());
      x += Math.max(s.x, s.z) / 2 + 2; o.position.x = x; x += Math.max(s.x, s.z) / 2 + 2; R.world.add(o); objs.push({ o, s, c: b.getCenter(new R.THREE.Vector3()) });
      const r = Math.max(s.x, s.y, s.z);
      if (look !== 'day') R.light({ pos: [o.position.x + r * 0.8, r * 1.1 + 1, r * 0.9], intensity: 3 * r * r + 4, range: r * 5 + 6, color: 0xffd8a8 });
      if (look !== 'day') R.light({ pos: [o.position.x - r, r * 0.8 + 1, -r * 0.6], intensity: 1.5 * r * r + 2, range: r * 5 + 6, color: 0x90b0c8 });
    }
    const show = (i, a = 0.7, e = 0.35, st, k = 1) => { const { o, s, c } = objs[i], r = (Math.max(s.x, s.y, s.z) * 1.05 + 0.4) * k; if (st) o.userData.set?.(st);
      cam([o.position.x + Math.sin(a) * r, c.y + e * r, Math.cos(a) * r], [o.position.x + c.x, c.y, c.z]); return step(1); };
    return { city, view, objs, show, tick: dt => objs.forEach(q => q.o.userData.update?.(dt, q.st || {})), cam: [5, 3, 8], at: [4, 1, 0] };
  },
  // the small and low masses the story moves
  async forms({ R, C, City, look }) {
    const L = [
      { id: 'p0', w: 6, d: 6, h: 1, style: 'industrial', tunable: true, walk: true, max: 24 },
      { id: 'p1', w: 6, d: 6, h: 5, style: 'industrial', tunable: true, walk: true, max: 24 },
      { id: 'step1', w: 8, d: 8, h: 11, style: 'industrial', fixed: true, walk: true, max: 20 },
      { id: 'lift', w: 8.2, d: 10.2, h: 24, style: 'industrial', walk: true },
      { id: 'span', w: 5, d: 12.4, h: 14, style: 'industrial', walk: true },
      { id: 'wallUp', w: 22, d: 6, h: 16, style: 'gothic', fixed: true, max: 40, walk: true },
      { id: 'lock', w: 20, d: 5, h: 14, style: 'industrial', fixed: true },
      { id: 'aveM1', w: 14, d: 14, h: 4, style: 'spire', fixed: true, max: 120 },
      { id: 'aveM2', w: 16, d: 16, h: 6, style: 'gothic', fixed: true, max: 120 },
      { id: 'aveM3', w: 12, d: 12, h: 3, style: 'deco', fixed: true, max: 120 },
      { id: 'chimney', w: 7.2, d: 6, h: 20, style: 'chimney', walk: true },
    ].map((b, i) => ({ x: i * 80, z: 0, seed: 50 + i, ...b }));
    const city = new City({ buildings: L });
    const view = await C.createCityView(R, city, { skyline: false, traffic: false, streets: false });
    if (look === 'day') view.set({ daylight: 1 });
    const show = (i, k = 1) => { const b = typeof i === 'string' ? city.get(i) : city.list[i], r = Math.max(b.w, b.d, b.h) * 0.9 * k + 5;
      cam([b.x + r * 0.6, b.h * 0.6 + r * 0.35, r], [b.x, b.h * 0.5, 0]); return step(3); };
    return { city, view, show, cam: [10, 6, 14], at: [0, 1, 0] };
  },
  async vista({ R, C, P }) {
    const kind = P.get('kind') || 'orbit';
    if (kind === 'model') { R.world.add(R.box(20, 0.2, 20, 'concrete', { pos: [0, -1.1, 0] })); const t = R.box(4.4, 1, 4.4, 'iron'); t.position.y = -0.5; R.world.add(t); R.light({ pos: [0, 4, 0], target: [0, 0, 0], intensity: 80, range: 10, angle: 0.6, color: 0xc0d8ff }); }
    const view = await C.createVista(R, kind, { stars: true, ...(P.has('init') ? JSON.parse(P.get('init')) : {}) });
    const cams = { main: [[440, 220, 450], [0, -30, 0]], low: [[360, 75, 460], [0, 0, 0]], under: [[160, -210, 320], [0, -80, 0]], drift: [[2.5, 22.5, 268], [0, 21.5, 262]], reveal: [[300, 160, 640], [0, -40, 0]], top: [[0, 900, 300], [0, 0, 0]],
      table: [[3, 3.5, 4.5], [0, 0.2, 0]], side: [[2.6, 1.0, 2.6], [0, 0.2, 0]], over: [[0, 5.5, 1.2], [0, 0, 0]] };
    const show = (c, st = {}) => { view.set(st); cam(...cams[c], 50); step(10); return step(2); };
    const c0 = cams[kind === 'model' ? 'table' : 'main'];
    return { view, show, cam: c0[0], at: c0[1], fov: 50 };
  },
  // One of each transformation, side by side. go(name) starts it; run(seconds) plays it on to that moment and draws.
  async transform({ R, C, City, P, look }) {
    let fx = null;
    if (!P.has('nofx')) try { fx = await (await import('/games/dark-city/js/fx/index.js')).createFx(R); fx.setGround?.(() => 0); await fx.preload?.(['dust', 'riseDust', 'dustFall', 'sparks', 'crumble', 'debris']); } catch (e) { console.warn(e); }
    const T = {
      rise: { b: [{ style: 'deco', w: 20, d: 20, h: 0, max: 70, crown: 'deco', seed: 21 }], to: [{ h: 50 }], dur: 6, cam: [40, 16, 70], at: [0, 30, 0] },
      twist: { b: [{ style: 'deco', w: 18, d: 18, h: 36, crown: 'spire', seed: 8 }], to: [{ h: 54, twist: 1.3 }], dur: 6, cam: [42, 20, 76], at: [0, 34, 0] },
      morph: { b: [{ style: 'tenement', w: 22, d: 18, h: 26, style2: 'gothic', morphMode: 0, seed: 14 }], to: [{ morph: 1, h: 34 }], dur: 6, cam: [30, 14, 54], at: [0, 23, 0] },
      grind: { b: [{ style: 'warehouse', x: -16, w: 16, d: 16, h: 24, seed: 4, crown: 'clutter' }, { style: 'office', x: 16, z: 6, w: 16, d: 16, h: 30, seed: 9, crown: 'clutter' }], to: [{ x: -7.2 }, { x: 7.2, z: -3, h: 36 }], dur: 5, cam: [10, 22, 54], at: [0, 18, 0] },
      sprout: { b: [{ style: 'gothic', w: 18, d: 18, h: 3, fixed: true, max: 60, crown: 'gothic', seed: 6 }], to: [{ h: 34 }], dur: 4, cam: [34, 22, 60], at: [0, 27, 0] },
      lift: { b: [{ style: 'industrial', w: 8, d: 8, h: 1, walk: true, max: 24 }], to: [{ h: 14 }], dur: 4, cam: [14, 12, 22], at: [0, 8, 0] },
    };
    R.setLook(look, { exposure: +(P.get('exposure') || 1.5) }, 0);
    const B = []; let i = 0;
    for (const [name, t] of Object.entries(T)) {
      t.x = i++ * 500;
      t.b.forEach((b, j) => B.push({ id: name + j, lit: 0.5, lod: 0, ...b, x: t.x + (b.x || 0), z: b.z || 0 }));
      for (let j = 0; j < 9; j++) B.push({ x: t.x - 160 + j * 40, z: -150 - (j % 3) * 30, w: 26, d: 26, h: 30 + ((j * 37 + i * 11) % 60), style: ['deco', 'office', 'gothic', 'hotel'][j % 4], seed: 100 + j + i * 9, solid: false, lit: 0.3 });
      R.light({ pos: [t.x + 35, 45, 55], intensity: 9000, range: 180, color: 0xffd0a0, haze: 0, vol: 0 });
      R.light({ pos: [t.x - 45, 55, 15], intensity: 6000, range: 180, color: 0x90b0e0, haze: 0, vol: 0 });
    }
    const city = new City({ buildings: B });
    const view = await C.createCityView(R, city, { fx, skyline: false, traffic: false, streets: false });
    if (look === 'day') view.set({ daylight: 1 });
    let cur = null, clock = 0;
    const tick = dt => { clock += dt; fx?.update(dt, R.camera); };
    const go = name => {
      cur = T[name]; fx?.clear?.();
      for (let j = 0; j < cur.b.length; j++) { const b = city.get(name + j); city.stop(b); Object.assign(b, b.home); }
      cam([cur.x + cur.cam[0], cur.cam[1], cur.cam[2]], [cur.x + cur.at[0], cur.at[1], cur.at[2]], 50);
      step(2, 0.05); for (let k = 0; k < 60; k++) window.tick(0.1);
      cur.b.forEach((_, j) => city.to(name + j, { ...cur.to[j], ...(cur.to[j].x !== undefined ? { x: cur.x + cur.to[j].x } : {}) }, cur.dur));
      clock = 0; return step(1);
    };
    const run = s => { while (clock < s - 1e-6) window.tick(1 / 30); return step(2); };
    return { city, view, tick, go, run, names: Object.keys(T), key: c => { const n = Object.keys(T)[+c.slice(-1) - 1]; if (n) go(n); }, help: '1-6 start a transformation', cam: [46, 22, 78], at: [0, 30, 0] };
  },
  async grid({ R, C, City, look, P }) {
    const city = new City({ seed: +(P.get('seed') || 3), grid: { cols: 6, rows: 6, high: 70 } });
    const view = await C.createCityView(R, city, {});
    if (look === 'day') view.set({ daylight: 1 });
    const car = (i = 0, a = 0.5, d = 10, h = 2) => { const c = view.traffic.cars[i], y = c.yaw + a; cam([c.x + Math.sin(y) * d, h, c.z + Math.cos(y) * d], [c.x, 0.8, c.z]); return step(2); };
    const prop = (kind, i = 0, d = 6) => { const p = view.furniture.list.filter(q => q.kind === kind)[i]; if (!p) return 'none'; const y = p.yaw + 0.5; cam([p.x + Math.sin(y) * d, 2, p.z + Math.cos(y) * d], [p.x, 1, p.z]); return step(2); };
    return { city, view, car, prop, cam: [2, 1.8, 60], at: [0, 14, 0] };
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
