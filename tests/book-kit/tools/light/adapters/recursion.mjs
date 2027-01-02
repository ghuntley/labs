// Capture adapter for games/recursion.
//   node tools/light/capture.mjs '/games/recursion/?trailer=1&q=high' tools/light/adapters/recursion.mjs \
//        --query 'set=home&look=morning' --bake --shots /tmp/shots
const CAMS = {
  home: { living: { pos: [1.5, 1.6, 2.6], target: [-4, 0.9, -2.2], fov: 55 }, kitchen: { pos: [-1.5, 1.6, 3.2], target: [3.5, 1.0, -3], fov: 55 } },
  flat: { back: { pos: [-2.5, 1.6, -2.2], target: [2.5, 1.0, 2], fov: 55 } },
  suite: { hearth: { pos: [3, 1.6, -2.5], target: [-5, 0.9, 1], fov: 55 } },
  bar: { side: { pos: [5, 1.7, 0.5], target: [-3, 1.1, -2.5], fov: 55 } },
};

export default async ({ params }) => {
  while (!window.__TRAILER__) await new Promise(r => setTimeout(r, 50));
  const T = window.__TRAILER__, view = T.view, R = view.R, THREE = T.THREE;
  const base = location.origin + '/games/recursion/js/gfx/';
  const { Kit } = await import(base + 'kit.js'), { U } = await import(base + 'materials.js'), { SU } = await import(base + 'surface.js');
  const set = params.get('set') || 'home', look = params.get('look') ?? 'morning';
  const num = (k, d) => params.has(k) ? +params.get(k) : d;

  // Note which fitting each lamp belongs to while the set is built.
  const note = (name, f) => {
    const orig = Kit.prototype[name];
    Kit.prototype[name] = function (...a) { const n = this.lamps.length, r = orig.apply(this, a); for (const l of this.lamps.slice(n)) l.fit = f(...a); return r; };
  };
  note('view', (kind, x, y, z, w, h, ry, o = {}) => ({ kind: 'window', view: kind, x, y, z, w, h, ry, cols: o.cols ?? 2 }));
  note('panelLight', (x, y, z, w = 1.2, d = 0.4) => ({ kind: 'panel', x, y, z, w, h: d }));
  note('hangLamp', (x, y, z) => ({ kind: 'hang', x, y, z }));
  note('tlamp', (x, y, z) => ({ kind: 'shade', x, y: y + 0.4, z }));
  note('flamp', (x, z) => ({ kind: 'shade', x, y: 1.45, z }));
  note('sconce', (x, y, z, ry) => ({ kind: 'sconce', x: x + Math.sin(ry) * 0.2, y, z: z + Math.cos(ry) * 0.2 }));
  note('neon', (t, c, x, y, z, h, ry = 0) => ({ kind: 'neon', x: x + Math.sin(ry) * 0.15, y, z: z + Math.cos(ry) * 0.15, ry, w: Math.min(3, t.length * h * 0.6) }));
  note('station', (x, z) => ({ kind: 'small', x, y: 1.3, z }));
  const glazed = [];
  const glazing = Kit.prototype.glazing;
  Kit.prototype.glazing = function (x0, z0, x1, z1, h = this.h, o = {}) { glazed.push({ x0, z0, x1, z1, h, sill: o.sill || 0 }); return glazing.call(this, x0, z0, x1, z1, h, o); };
  const models = [];
  const model = Kit.prototype.m;
  Kit.prototype.m = function (name, x, y, z, ...a) { if (/lamp|lantern|candle|fire|chandelier/.test(name)) models.push({ name, x, y, z }); return model.call(this, name, x, y, z, ...a); };
  await T.vista({ set, look });
  const K = view.K, L = K.look, bake = L.bake ?? 3, day = (L.envI ?? 0.25) >= 0.4;

  const pad = K.pad ?? 0.3, A = K.L.areas, h = K.h || K.L.ceil || 3;
  const bounds = [Math.min(...A.map(a => a[0])) - pad, 0, Math.min(...A.map(a => a[1])) - pad, Math.max(...A.map(a => a[2])) + pad, h, Math.max(...A.map(a => a[3])) + pad];

  // The host falls off as i/(1+d2*f). Keep its level a couple of metres out, with a tighter, more natural falloff.
  const gain = num('gain', 1), fill = num('fill', day ? 0.3 : 0.5), win = num('win', day ? 2.2 : 1.5), lamps = num('lamps', day ? 0.25 : 1), beam = num('beam', day ? 1 : 0);
  const lights = [];
  const cx = (bounds[0] + bounds[3]) / 2, cz = (bounds[2] + bounds[5]) / 2;
  for (const G of glazed) {
    G.x = (G.x0 + G.x1) / 2; G.z = (G.z0 + G.z1) / 2; G.w = Math.hypot(G.x1 - G.x0, G.z1 - G.z0);
    let nx = -(G.z1 - G.z0) / G.w, nz = (G.x1 - G.x0) / G.w; if (nx * (cx - G.x) + nz * (cz - G.z) < 0) { nx = -nx; nz = -nz; }
    G.n = [nx, 0, nz]; G.E = 0; G.c = [0, 0, 0];
  }
  for (const l of K.lamps) {
    if (l.fit) continue;
    const fl = K.flames.find(q => Math.hypot(q[0] - l.x, q[2] - l.z) < 1.5);
    if (fl) { l.fit = { kind: 'fire', x: fl[0] + (l.x - fl[0]) * 0.4, y: fl[1] + 0.35, z: fl[2] + (l.z - fl[2]) * 0.4 }; continue; }
    const G = glazed.find(G => { const d = (l.x - G.x) * G.n[0] + (l.z - G.z) * G.n[2]; return d > -0.5 && d < 2.2; });
    if (G) { const E = l.i * bake * gain / (1 + 9 * (l.f ?? 0.35)); G.E += E; G.c = G.c.map((v, k) => v + l.c[k] * E); l.fit = { kind: 'glazed' }; continue; }
    // a loose lamp right under a pendant belongs to that pendant
    const hang = K.lamps.find(q => q.fit?.kind === 'hang' && Math.hypot(q.fit.x - l.x, q.fit.z - l.z) < 0.6);
    if (hang) { hang.extra = (hang.extra || 0) + l.i; l.fit = { kind: 'glazed' }; continue; }
    const M = models.find(q => Math.hypot(q.x - l.x, q.z - l.z) < 0.4);
    if (M) l.fit = { kind: 'small', x: l.x, y: l.y, z: l.z };
  }
  glazed.forEach((G, i) => {
    if (!G.E) return;
    const hh = G.h - G.sill, area = G.w * hh, color = G.c.map(v => v / G.E);
    lights.push({ id: 'g' + i, type: 'area', pos: [G.x + G.n[0] * 0.15, G.sill + hh / 2, G.z + G.n[2] * 0.15], dir: G.n, size: [G.w, hh], color, intensity: G.E * win * 0.8 * (9 + area * 0.3) / area, daylight: 1, range: 20, group: 'window' });
  });
  K.lamps.forEach((l, i) => {
    const f = l.f ?? 0.35, F = l.fit, id = 'l' + i, color = l.c, range = l.r * 1.4;
    const at = d => l.i * bake * gain / (1 + d * d * f);          // host irradiance at d metres
    const near = 0.6, I = at(2) * (4 + near * near) * lamps;
    if (F?.kind === 'window') {
      const n = [Math.sin(F.ry), 0, Math.cos(F.ry)], area = F.w * F.h, pos = [F.x + n[0] * 0.1, F.y, F.z + n[2] * 0.1];
      const E = at(3) * win;
      lights.push({ id, type: 'area', pos, dir: n, size: [F.w, F.h], color, intensity: E * (9 + area * 0.3) / area, daylight: 1, focus: 0.15, range: 20, group: 'window' });
      if (beam > 0 && ['day', 'dawn', 'dusk', 'peaks', 'sea', 'snow'].includes(F.view)) {
        const side = [n[2], 0, -n[0]], el = F.view === 'day' ? 0.75 : 0.45;
        lights.push({ id: id + 's', type: 'beam', pos, normal: n, dir: [n[0] + side[0] * 0.45, -el, n[2] + side[2] * 0.45], size: [F.w, F.h], panes: [F.cols, 2],
          temp: F.view === 'day' ? 5200 : 3400, intensity: E * 7 * beam, range: 20, angularRadius: 0.015, group: 'window' });
      }
    } else if (F?.kind === 'glazed') {
      return;
    } else if (F?.kind === 'fire') {
      lights.push({ id, type: 'point', pos: [F.x, F.y, F.z], color, intensity: I * 1.3, near: 0.7, range, radius: 0.2, clear: 0.5, group: 'fire', flicker: 'fire' });
    } else if (F?.kind === 'neon') {
      const ax = [Math.cos(F.ry) * F.w / 2, 0, -Math.sin(F.ry) * F.w / 2];
      lights.push({ id, type: 'tube', pos: [F.x - ax[0], F.y, F.z - ax[2]], to: [F.x + ax[0], F.y, F.z + ax[2]], color, intensity: I, near: 0.4, range, radius: 0.05, group: 'lamps' });
    } else if (F?.kind === 'small') {
      lights.push({ id, type: 'point', pos: [l.x, l.y, l.z], color, intensity: I, near, range, radius: 0.12, clear: 0.4, group: 'lamps' });
    } else if (F?.kind === 'panel') {
      const area = F.w * F.h;
      lights.push({ id, type: 'area', pos: [F.x, F.y - 0.08, F.z], dir: [0, -1, 0], size: [F.w, F.h], color, intensity: I / area, range, group: 'lamps' });
      // spill around the fitting
      lights.push({ id: id + 'f', type: 'point', pos: [F.x, F.y - 0.6, F.z], color, intensity: I * 0.25, near: 1.2, range, radius: 0.4, key: false, group: 'lamps' });
    } else if (F?.kind === 'hang') {
      const J = I * (1 + 0.6 * (l.extra || 0) / l.i);
      lights.push({ id, type: 'spot', pos: [F.x, F.y - 0.1, F.z], dir: [0, -1, 0], angle: 1.3, penumbra: 0.6, color, intensity: J * 1.2, near, range, radius: 0.1, clear: 0.3, group: 'lamps' });
      lights.push({ id: id + 'f', type: 'point', pos: [F.x, F.y - 0.4, F.z], color, intensity: J * 0.25, near: 1, range, radius: 0.3, clear: 0.8, key: false, group: 'lamps' });
    } else if (F?.kind === 'shade') {
      const pos = [F.x, F.y, F.z];
      lights.push({ id, type: 'point', pos, color, intensity: I * 0.7, near, range, radius: 0.12, clear: 0.45, group: 'lamps' });
      for (const s of [-1, 1]) lights.push({ id: id + (s > 0 ? 'u' : 'd'), type: 'spot', pos, dir: [0, s, 0], angle: 1.15, penumbra: 0.6, color, intensity: I * 0.5, near, range, radius: 0.08, clear: 0.45, key: false, group: 'lamps' });
    } else if (F?.kind === 'sconce') {
      lights.push({ id, type: 'point', pos: [F.x, F.y, F.z], color, intensity: I, near, range, radius: 0.08, clear: 0.15, group: 'lamps' });
    } else if (l.dir) {
      lights.push({ id, type: 'spot', pos: [l.x, l.y, l.z], dir: l.dir, angle: Math.acos(l.cone), penumbra: 0.5, color, intensity: I, near, range, radius: 0.1 });
    } else {
      // lamps with no fitting are fill; the bounce does most of that work now
      const broad = l.r >= 6, k = broad ? fill : 0.8, nr = broad ? 1.7 : 0.8;
      if (k > 0) lights.push({ id, type: 'point', pos: [l.x, l.y, l.z], color, intensity: at(2.5) * (6.25 + nr * nr) * k, near: nr, range, radius: broad ? 0.5 : 0.15, clear: 0.3, key: !broad, group: 'fill' });
    }
  });

  const cameras = { main: { pos: K.vista.pos, target: K.vista.at, fov: 55 }, ...(CAMS[set] || {}) };
  const skip = new Set(['glass', 'add', 'decal', 'water']);
  const amb = new THREE.Color(L.amb || '#a0a0b0').multiplyScalar((L.ambI ?? 0.6) * num('amb', 0.12));
  let cur = K.vista.at;
  const keep = { bake: U.uBake.value, bounce: SU.uBounce.value.clone(), gi: L.gi };

  return {
    root: K.static, renderer: R.r, scene: R.scene, camera: R.cam, three: THREE, cameras,
    capture: {
      id: `rc-${set}${look ? '-' + look : ''}`, bounds, indoor: true, hostLights: false, lights, sky: false,
      sun: L.sun && L.sun[1] > 0 ? { dir: R.sunDir.toArray(), color: R.sun.color.toArray(), intensity: L.sun[1] } : false,
      filter: o => skip.has(o.name) ? 'skip' : o.name === 'glow' ? { lit: 'none', emit: false } : ['hero', 'prop', 'propCut'].includes(o.name) ? { lit: 'vertex' } : undefined,
      material: (m, o) => o.name === 'glow' ? { kind: 'emissive', avg: [0.5, 0.5, 0.5], cast: false } : o.name === 'sign' || o.name === 'prop' ? { atlas: true } : o.name === 'hero' ? { metalness: 0, roughness: 0.6 } : undefined,
      emissiveAttr: { attr: 'aMat', channel: 0, scale: 1.5, min: 0.6, when: o => o.name === 'sign' || o.name === 'hero' || o.name === 'plain' },
      hostLight: { attr: 'aBake', scale: bake, add: (L.envI ?? 0.25) * 2.5 },
      bake: { density: 20, maxSize: 2048, cell: 0.15, bounces: 5, exposure: 'match', exposureBias: num('ev', 0), ambient: amb.toArray(), balance: 0.25, bounce: 1.5, knee: 10, volumeCell: 0.5 },
    },
    relight: {
      early: true, localSpec: 0.25, specular: 0.5,
      filter: o => !skip.has(o.name),
    },
    look(c) { cur = c.target; T.camera({ from: c.pos, at: c.target, fov: c.fov }); },
    render(n) { for (let i = 0; i < n; i++) { view.update(0); R.focus(new THREE.Vector3(...cur)); view.render(0); } },
    applied() { U.uBake.value = 0; SU.uBounce.value.set(0, 0, 0); L.gi = 0.1; },
    removed() { U.uBake.value = keep.bake; SU.uBounce.value.copy(keep.bounce); L.gi = keep.gi; },
  };
};
