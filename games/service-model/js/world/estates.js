// The long road past the other manors to Central Services.
import { pots } from './crown.js';
import { N, S, E, Wd, PI, Q, land, forest, along, sideGate, warehouse, shutter, centralServices, manorHouse, junk, on, litter } from './parts.js';
import { pathDist, rectDist, sstep, fbm, smoothPath, mixc } from './build.js';
import { route, poles, verge, topiary, rubble, stonewall } from './roadside.js';
import { rng } from '../util.js';

export default {
  name: 'The Manor Road', look: 'day', music: 'road', amb: 'wind',
  build(W) {
    const road = smoothPath([[0, 260], [0, 200], [12, 140], [-8, 70], [10, 0], [0, -70], [0, -260]], 6);
    const rx = z => { for (let i = 0; i < road.length - 1; i++) if (z <= road[i][1] && z >= road[i + 1][1]) { const t = (z - road[i][1]) / (road[i + 1][1] - road[i][1]); return road[i][0] + (road[i + 1][0] - road[i][0]) * t; } return 0; };
    const H = land({ paths: [[road, 75]], flats: [[-90, -330, 90, -80]], amp: 22, fall: 60 });
    W.terrain(-130, -320, 130, 280, H, { step: 3, s: ['wild', '#7a7a50'], col: (x, y, z) => mixc(mixc('#6c7c4a', '#8a8058', sstep(0.35, 0.65, fbm(x * 0.025 + 4, z * 0.025))), '#6a665e', sstep(-60, -90, z)), mix: (x, z) => Math.max(sstep(-60, -90, z), (1 - sstep(4, 7, Math.abs(x - rx(z)))) * 0.7, sstep(0.55, 0.75, fbm(x * 0.04, z * 0.04)) * 0.6) });
    W.road(road.filter(p => p[1] > -104), 7, ['road', '#5c5c5a'], { wear: (x, z) => 0.15 + 0.6 * sstep(220, -80, z) });
    const R = route(road), r = rng(45);
    W.area(-70, -250, 70, 250);
    const P = (n, dx, z, yaw = N) => W.spot(n, rx(z) + dx, z, yaw);
    P('start', 5, 235);
    // the manor left behind
    W.building(-20, 285, 20, 300, 9, { s: ['ashlar', '#b8ab90'], roof: 'hip', far: true, solid: false, y: H(0, 290) });

    // estates: [z, side, kind]
    const est = [[190, -1, 'kept'], [140, 1, 'wild'], [90, -1, 'crab'], [40, 1, 'ruin'], [-10, -1, 'footman'], [-50, 1, 'ruin']];
    est.forEach(([z, s, k], i) => {
      const gx = rx(z) + s * 10, hx = gx + s * 38;
      sideGate(W, gx, z, -s, { broken: k === 'ruin' || k === 'wild', open: k === 'crab' || k === 'ruin', gone: k === 'ruin' && i === 5 });
      W.spot('g' + i, gx - s * 2.5, z, s > 0 ? E : Wd);
      W.road([[rx(z), z], [hx - s * 8, z]], 4, ['gravel', k === 'kept' ? '#9a9284' : '#6a645a'], { lift: 0.04, wear: k === 'kept' ? 0.1 : 0.7 });
      if (k === 'ruin') { W.ruin(hx - 10, z - 14, hx + 10, z + 14, 9, { s: ['mossbrick', '#9a9080'] }); W.ruin(hx - 4, z + 16, hx + 8, z + 24, 5); W.box(hx - 1, 0, z - 8, hx + 1, 14, z - 5.5, ['brick', '#7a6458'], { solid: true }); rubble(W, hx - s * 11, z - 9, 3.5, { brick: true }); rubble(W, hx - s * 11.5, z + 10, 2.5, { brick: true }); }
      else {
        W.building(hx - 9, z - 16, hx + 9, z + 16, 9, { s: ['ashlar', k === 'kept' ? '#b8ac94' : '#8a8478'], roof: 'hip', rh: 4, fh: 4.2, bay: 3.6, wh: 2.4, bands: true, lit: k === 'kept' ? 0.3 : 0, broken: k === 'wild' ? 0.5 : 0, y: 0 });
        W.door(null, hx - s * 9, z, s > 0 ? Wd : E, { w: 2.4, h: 3.4, y: 0 });
        // a porch, wings and chimneys
        const fx = hx - s * 9, st = ['ashlar', k === 'kept' ? '#b8ac94' : '#8a8478'], tr = ['trim', k === 'kept' ? '#cfc6b0' : '#9a9488'];
        for (const t of [-1, 1]) { W.column(fx - s * 2.6, z + t * 2.4, 5, 0.3, tr, { y: 0 }); W.building(Math.min(fx, fx - s * 2), z + t * 13 - 4, Math.max(fx, fx - s * 2) + 0.01, z + t * 13 + 4, 10, { s: st, trim: tr, roof: 'hip', rh: 3, fh: 4.2, bay: 3.6, wh: 2.4, y: 0, sides: s > 0 ? 'w' : 'e', broken: k === 'wild' ? 0.5 : 0, lit: k === 'kept' ? 0.3 : 0 }); W.box(hx - 0.8, 9, z + t * 9 - 1.2, hx + 0.8, 15.5, z + t * 9 + 1.2, ['brick', '#8a6a58']); W.box(hx - 1, 15.5, z + t * 9 - 1.4, hx + 1, 15.9, z + t * 9 + 1.4, tr); pots(W, hx - 0.8, z + t * 9 - 1.2, hx + 0.8, z + t * 9 + 1.2, 15.9); }
        W.box(fx, 5, z - 3.2, fx - s * 3.2, 5.8, z + 3.2, tr);
        if (k !== 'kept') for (let j = 0; j < 8; j++) W.ivy(hx - s * 9.2, 9, z - 14 + j * 4, s > 0 ? Wd : E, 4 + (j % 3) * 2);
      }
      if (k === 'kept' || k === 'footman') {
        for (const t of [-1, 1]) { W.hedge(gx + s * 4, z + t * 4, hx - s * 12, z + t * 4, 1, 0.8); along(4, 6, 24, d => topiary(W, gx + s * d, z + t * 7)); }
        if (k === 'kept') W.extra('crab', gx + s * 14, z + 12, { wander: 5 });
      } else {
        W.scatter(70, Math.min(gx, hx) + 2, z - 20, Math.max(gx, hx) - 2, z + 20, (x, zz, r) => W.bush(x, zz, r.range(0.8, 1.8), r.pick(['leaf1', 'leaf2', 'leaf3'])));
        W.grass(900, Math.min(gx, hx), z - 20, Math.max(gx, hx), z + 20, ['grass0', 'grass0', 'grass1', 'grass2', 'fern'], (x, zz) => Math.abs(zz - z) > 2.2, 1.4);
        forest(W, 6, Math.min(gx, hx) + 6, z - 20, Math.max(gx, hx) - 10, z + 20, (x, zz) => Math.abs(zz - z) > 6);
      }
      if (k === 'crab') { W.spot('crab', gx + s * 12, z + 3, E); W.spot('crabv', gx + s * 8, z + 1, Wd); }
      if (k === 'footman') W.spot('footman', gx - s * 1.5, z + 1.5, Wd);
      if (k === 'ruin') W.spot('ruin' + i, hx - s * 14, z, s > 0 ? E : Wd);
    });
    forest(W, 90, -125, -70, 125, 270, (x, z) => Math.abs(x - rx(z)) > 62);
    forest(W, 30, -60, -70, 60, 270, (x, z) => Math.abs(x - rx(z)) > 8 && Math.abs(x - rx(z)) < 9.5 || (Math.abs(x - rx(z)) > 14 && est.every(([ez, s]) => Math.sign(x - rx(z)) !== s || Math.abs(z - ez) > 24)));
    forest(W, 160, -220, -60, 220, 330, (x, z) => Math.abs(x) > 120, { far: true, min: 10, max: 16 });
    const gate = (x, z) => est.some(([ez, s]) => Math.sign(x - rx(z)) === s && Math.abs(z - ez) < 3.5);
    const open = (x, z) => est.every(([ez, s]) => Math.sign(x - rx(z)) !== s || Math.abs(z - ez) > 24);
    verge(W, R, 3.8, { to: R.near(0, -75), density: 14, depth: 7, k: ['grass0', 'grass0', 'grass1', 'grass2'], bush: 0.03, ok: (x, z) => !gate(x, z) && Math.abs(x - rx(z)) < 9.6 });
    W.grass(2500, -60, -70, 60, 260, ['grass0', 'grass1', 'grass2'], (x, z) => Math.abs(x - rx(z)) > 11 && open(x, z), 1.3);
    W.scatter(90, -60, -70, 60, 260, (x, z, q) => W.bush(x, z, q.range(0.8, 1.8), q.pick(['leaf1', 'leaf2', 'leaf3'])), (x, z) => Math.abs(x - rx(z)) > 12 && open(x, z));
    for (const s of [-1, 1]) R.each(50, (x, z, a, d) => { const [px, pz] = R.at(d + 20, s * 10); if (open(px, pz) && open(...R.at(d, s * 10)) && open(...R.at(d + 40, s * 10))) stonewall(W, R, s * 10, d, d + 40); }, 0, 300);
    poles(W, R, -7.5, { gap: 36, to: R.near(0, -85), ok: (x, z) => !gate(x, z) && est.every(([ez]) => Math.abs(z - ez) > 6) });
    W.prop('wreck', rx(115) - 5.5, 115, 0.4); W.prop('wreck', rx(15) + 6, 15, 2.8); W.prop('wreck', rx(-30) - 6, -30, 0.2); W.prop('signpost', rx(215) + 6, 215, 0.5); W.prop('mailbox', rx(190) - 8, 195, E);
    W.sign('Private|No admittance', rx(140) + 9.6, 2, 146, 1.4, 0.7, Wd, 'red');

    // warehouses
    P('works', 5, -80);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const z = -95 - i * 36, a = s * 14, b = s * 60;
      warehouse(W, Math.min(a, b), z - 30, Math.max(a, b), z, 14 + (i % 2) * 4, { y: 0, s: ['concrete', i % 2 ? '#74726e' : '#807c74'] });
      shutter(W, a, z - 15, s > 0 ? Wd : E, 7, 6, 0);
      W.sign(`STORE ${14 + i * 2 + (s > 0 ? 1 : 0)}`, a - s * 0.3, 8.6, z - 15, 8, 1.8, s > 0 ? Wd : E, 'stencil');
      const box = (i + (s > 0 ? 1 : 0)) % 2; if (!box) W.prop(i % 2 ? 'crates' : 'drum', a - s * 2, z - 6, i); if (i % 2) W.lamppost(s * 8, z - 2, -s * Q, false);
      // loading canopy, dock and the clutter left on it
      W.box(a, 6.8, z - 20, a - s * 3, 7.1, z - 10, ['corr', '#5e6062']);
      for (const u of [-19.5, -10.5]) W.beam([a, 5.5, z + u], [a - s * 2.6, 6.8, z + u], 0.12, ['iron', '#3a3c3e']);
      W.box(a, 0, z - 28, a - s * 2.5, 1.2, z - 21, ['concrete', '#6a6864'], { solid: true, lo: 0.7 });
      on(W, i % 2 ? 'drum' : 'crates', a - s * 1.3, 1.2, z - 24, i); on(W, 'pallet', a - s * 1.3, 1.2, z - 26.5, 0.2);
      W.tube([[a - s * 0.6, 10.2, z - 30], [a - s * 0.6, 10.2, z]], 0.25, ['rust', '#6e6258']);
      if (box) W.container(a - s * 2.2, z - 5, Q + 0.05 * s, r.pick(['#6a4a3a', '#4a5a60', '#6a6040']), { rusty: true });
    }
    W.yard(-70, -270, 70, -76, 0.02, ['yard', '#6e6c68'], { step: 3, mix: (x, z) => Math.max(sstep(-96, -80, z) * 1.2, sstep(0.55, 0.72, fbm(x * 0.07, z * 0.07)) * 0.8, (1 - sstep(0, 4, Math.abs(Math.abs(x) - 14))) * 0.6) });
    litter(W, 120, -13, -250, 13, -95, x => Math.abs(x) > 4.5, { stone: '#6e6a64', y: 0.02 });
    W.container(-10, -160, Q, '#5a6a70', { rusty: true }); W.prop('forklift', 10, -125, 2.5); junk(W, 11, -200, 0.8, 'junk0');
    W.extra('endo2', -11, -140, { pose: 'sitg', yaw: E, solid: false });
    P('depot', 4, -160); P('arrive', 0, -240);
    centralServices(W, 0, -270, { y: 0, far: false });
    W.fence(-70, -252, -8, -252, 3.5, 'fence', { col: '#5a463a' }); W.fence(8, -252, 70, -252, 3.5, 'fence', { col: '#5a463a' });
    for (const s of [-1, 1]) { // corroded gates standing open
      W.block(s * 8.5, -252, 1.6, 6, 1.6, ['concrete', '#66635e'], { y: 0 });
      W.local(s * 7.7, 0, -252, s > 0 ? PI - 1.2 : 1.2, (m, set) => { set(['rust', '#6a5446']); for (const v of [0.3, 2, 3.8]) m.box(0, v, -0.05, 7, v + 0.12, 0.05); for (let u = 0; u <= 7; u += 0.35) m.box(u, 0.1, -0.03, u + 0.06, 4.2, 0.03); m.beam([0, 0.4, 0], [7, 3.8, 0], 0.08); });
      W.obox(s * 7.7 - s * 1.27, -254.5 - 0.8, 7, 0.3, s > 0 ? PI - 1.2 : 1.2, 4).cam = false;
    }
    W.sign('Central Services|Diagnostics · Data Compression · Decommissioning', 9, 3, -244, 5, 1.6, 0, 'civic', { posts: true });
    for (let i = 0; i < 8; i++) { const x = (i % 2 ? 1 : -1) * (90 + i * 10); W.building(x - 20, -100 - i * 40, x + 20, -70 - i * 40, 14 + i * 2, { far: true, solid: false, y: 0, s: ['concrete', '#6a6864'] }); if (W.geo && i % 3 === 0) W.set(W.far(), ['concrete', '#5e5c58']).cyl(x, 0, -110 - i * 40, 3, 2, 60, 8); }
    W.job(rx(165) + 6, 165, 'Clear litter from the verge'); W.job(rx(60) - 6, 60, 'Right a fallen signpost'); W.job(-11, -110, 'Stack the crates'); W.job(11, -180, 'Sweep the loading bay');
  },
};
