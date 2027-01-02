// The glade and the old barn in the countryside.
import { stage } from './kit.js';
import { ground, cover, Scatter, TREE, FAR, GRASS, PLANT, BUSH, SMALL, hills } from './land.js';
import { beam, halo } from './fx.js';
import { TREES, TRACK, BARN, ROCKS, SLAB, LOG, MUSHROOM, terrain as H } from '../stages/farm.js';
import { lineDist } from '../stages/util.js';
import { fbm, smooth } from '../../../core/math.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'farm', glow: 1 });
  const nature = await S.kit('nature');
  const far = (x, z) => H(x, z) + smooth(Math.max(Math.abs(x) - 70, z - 60, -z - 110, 0) / 150) * (12 + 35 * fbm(x / 80, z / 80, 3, 8));
  const track = (x, z) => lineDist(x, z, TRACK), yard = (x, z) => Math.hypot(x - BARN.x, (z - BARN.z - 6) * 1.1);
  const onPath = (x, z) => Math.max((1 - smooth((track(x, z) - 0.9 - 0.9 * fbm(x / 4, z / 4, 2, 3)) / 1 + 0.5)) * (z > -6 ? 0.75 : 1), 1 - smooth((yard(x, z) - 9 - 3 * fbm(x / 5, z / 5, 2, 6)) / 3));
  ground(S, {
    bounds: [-60, -100, 60, 50], height: far, extend: 300, cell: 1,
    layers: [
      { material: 'grass', tint: '#5f7e28' },
      { material: 'grass_dry', tint: '#8a8a40', mask: (x, z) => smooth((fbm(x / 12, z / 12, 3, 21) - 0.5) * 5) * 0.6 },
      { material: 'forest_floor', tint: '#6a5a34', mask: (x, z) => smooth((Math.min(Math.hypot(x, z) - 14, track(x, z) - 8, yard(x, z) - 14)) / 10) * 0.7 },
      { material: 'dirt', tint: '#8e7454', mask: onPath },
    ],
  });
  hills(S, { r0: 300, r1: 800, h: 120, y: 15, color: '#3a5428', color2: '#56684a' });

  const F = new Scatter(S, nature, 2886), r = F.r;
  for (const [x, z, rad, k] of TREES) {
    const close = Math.min(Math.hypot(x, z) - 10, track(x, z), yard(x, z) - 8) < (S.level > 1 ? 14 : 8);
    F.add(close ? 'oak' + k : r.pick(['oak_lo', 'oak_lo2']), x, H(x, z), z, 0.85 + rad * 0.6, { ...(close ? TREE : FAR), c: F.tint() });
  }
  F.spread(220, [-240, -280, 240, 220], (x, z) => { if (Math.abs(x) > 60 || z > 50 || z < -100) F.add(r.chance(0.25) ? 'fir_lo' : r.pick(['oak_lo', 'oak_lo2']), x, far(x, z) - 1, z, r.range(1.2, 2), { ...FAR, c: F.tint() }); });
  const box = [-36, -80, 36, 34];
  const solid = (x, z) => ROCKS.some(([a, b, c]) => Math.hypot(x - a, z - b) < c) || Math.hypot(x - SLAB[0], z - SLAB[1]) < SLAB[2] + 0.3 || Math.hypot(x - LOG[0], z - LOG[1]) < 1.5 || Math.hypot(x - MUSHROOM[0] - 0.6, z - MUSHROOM[1] - 0.7) < 2;
  const free = (x, z) => onPath(x, z) < 0.2 && !solid(x, z);
  const edge = (x, z) => Math.min(Math.hypot(x, z) - 12, track(x, z) - 5, yard(x, z) - 13);
  F.spread(180, box, (x, z) => { if (edge(x, z) > 0 && free(x, z)) F.add(r.pick(['bush0', 'bush1', 'bush3', 'bush2']), x, H(x, z) - 0.1, z, r.range(0.7, 1.6), { ...BUSH, c: F.tint() }); });
  F.spread(450, box, (x, z) => { if (edge(x, z) > -2 && free(x, z) && fbm(x / 8, z / 8, 2, 31) > 0.45) F.add(r.pick(['fern0', 'fern1', 'broad']), x, H(x, z), z, r.range(0.7, 1.4), { ...PLANT, c: F.tint() }); });
  F.spread(500, [-20, -50, 20, 22], (x, z) => { if (free(x, z) && Math.hypot(x, z - 1) > 4 && fbm(x / 6, z / 6, 2, 51) > 0.52) F.add(r.chance(0.6) ? 'daisy' : 'lupin', x, H(x, z), z, r.range(0.6, 1.1), GRASS); });
  for (const [x, z, rad] of ROCKS) for (let i = 0; i < 4; i++) { const a = r() * 6.28, px = x + Math.cos(a) * (rad + 0.4), pz = z + Math.sin(a) * (rad + 0.4); F.add(r.pick(['fern1', 'grass0', 'broad']), px, H(px, pz), pz, r.range(0.7, 1.1), PLANT); }
  F.spread(25, box, (x, z) => { if (edge(x, z) > 3) F.add(r.pick(['log', 'stump', 'rock3']), x, H(x, z) - 0.1, z, r.range(0.6, 1.2), { group: 'r' }); });
  F.spread(20, box, (x, z) => { if (edge(x, z) > 0) F.add(r.pick(['shrooms', 'shrooms2']), x, H(x, z), z, r.range(1, 1.6), SMALL); });
  await F.flush();
  cover(S, { kind: 'grass', area: [-24, -56, 24, 26], mask: (x, z) => (free(x, z) && edge(x, z) < 6 ? 0.5 + 0.5 * fbm(x / 6, z / 6, 2, 41) : 0), density: 0.9, scale: [0.5, 1] });
  cover(S, { kind: 'flowers', area: [-16, -16, 16, 18], mask: (x, z) => (free(x, z) && Math.hypot(x, z - 1) > 3.5 ? 1 : 0), colors: ['#f4f0e0', '#f0c840', '#a080e0'], density: 0.8 });

  // The mushroom.
  const M = S.props.mushroom, { shroom, rose } = M.userData.sub;
  const aura = halo(S.R, '#b080ff', 0.8, 0); aura.position.y = 0.3; M.add(aura); S.onEnd(() => aura.material.dispose());
  M.userData.update = (dt, d, p) => {
    const k = p.state, isRose = k > 0.75; shroom.visible = !isRose; rose.visible = isRose;
    const s = 1 + Math.sin(Math.min(1, k * 2) * 1.57) * 0.3 * (isRose ? 0 : 1); shroom.scale.set(1 / s, s * s, 1 / s);
    aura.userData.k.value = k > 0 && k < 0.75 ? k * 4 : isRose ? 0.25 : 0; aura.visible = k > 0;
  };

  // Light bursting from the barn.
  const panes = S.add(S.part('glowpanes', { shadow: false })); panes.position.set(BARN.x, 0, BARN.z); panes.visible = false;
  const front = BARN.z + BARN.d / 2, beams = [];
  const up = new S.THREE.Vector3(0, 1, 0);
  for (const [x, y, z, dx, dy, dz, w] of [[0, 2, front, 0.3, 0.25, 1, 7], [-4.2, 2.2, front, -0.3, 0.3, 1, 3], [4.2, 2.2, front, 0.5, 0.3, 1, 3], [0, 7.2, front, 0, 0.6, 1, 4], [6, 2.8, BARN.z + 3, 1, 0.3, 0.3, 3], [6, 2.8, BARN.z - 3, 1, 0.3, -0.2, 3], [0, 10, BARN.z, 0, 1, 0, 4]]) {
    const b = S.add(beam(S.R, '#b090ff', 0, 0.25)); b.position.set(x, y, z); b.quaternion.setFromUnitVectors(up, new S.THREE.Vector3(dx, dy, dz).normalize()); b.scale.set(w, 40, w); b.visible = false; beams.push(b);
  }
  const big = S.add(halo(S.R, '#a080ff', 16, 0)); big.position.set(0, 5, front + 2); big.visible = false; S.onEnd(() => big.material.dispose());
  const lamp = S.light({ pos: [0, 4, front + 5], color: '#b090ff', intensity: 0.001, range: 45, kind: 'magic', priority: 5, always: true });
  let want = 0, cur = 0;
  const apply = () => {
    const on = cur > 0.01; panes.visible = big.visible = on;
    for (const b of beams) { b.visible = on; b.userData.k.value = cur * 0.9; }
    big.userData.k.value = cur * 0.6; lamp.intensity = Math.max(0.001, cur * 150);
  };
  S.hooks.glow = v => { want = v ?? 1; };
  S.tick((dt, t) => { if (cur === want && !cur) return; cur += Math.max(-dt, Math.min(dt * 0.8, want - cur)); apply(); if (cur > 0) lamp.intensity *= 0.85 + 0.15 * Math.sin(t * 9); });
  S.onLight = id => S.gain(1.5, 1, id === 'storm' ? 1.6 : 1);
  return S.done({ cache: true, resume: () => { want = cur = 0; apply(); } });
}
