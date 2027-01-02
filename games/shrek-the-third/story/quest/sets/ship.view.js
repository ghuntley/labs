import { Scene, THREE, loadModels, model, damp } from '../kit/scene.js';
import { hull, rig, sail, sailTexture } from '../kit/ship.js';
import { P } from '../kit/props.js';
import { island, crag, farCastle, range } from '../kit/land.js';
import { REEF } from './ship.js';

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 21, kit: { grime: 0.45 } }), v = S.variant, g = S.geo;
  await loadModels(ctx.R, 'ship');
  const night = v === 'night', storm = v === 'storm', port = v === 'harbour' || v === 'docked';
  hull(g, { lamp: night || storm ? 12 : 6 }); rig(g);

  if (night) { // bedrolls where the bunks are
    for (const [k, c] of [['bunk1', '#6a7a4a'], ['bunk2', '#8a4a5a'], ['bunk3', '#4a5a8a']]) { const m = S.def.marks[k]; g.at(m[0], 0, m[2], m[3], () => P.bedroll(g, { col: c })); }
    g.at(0.9, 0, 8.6, () => P.lantern(g, { light: 10, range: 10 }));
  }
  // helm
  const wheel = new THREE.Group(), post = S.object(model('helm_post')), spin = S.object(model('wheel'));
  spin.position.set(0, 1.1, -0.05); wheel.add(post, spin); S.prop('wheel', wheel);

  const tex = sailTexture(S.R); S.trash.push(tex);
  const main = sail(S, tex, 15.6, 15.2, 9, port && v === 'docked' ? 0.5 : 2.4); main.position.set(0, 13.5, 2.75); S.root.add(main);
  const topsail = sail(S, tex, 8.6, 10.5, 3.6, 1); topsail.position.set(0, 19.5, 2.5); S.root.add(topsail);
  if (v === 'docked') { main.scale.y = 0.12; topsail.scale.y = 0.15; }

  const sea = S.R.addWater({ kind: 'sea', y: -3, flow: v === 'docked' ? [0.02, 0.02] : [0, -0.6], ...(storm ? { waves: 2.2 } : v === 'docked' ? { waves: 0.4 } : {}) });

  // The world outside turns and slides when a chapter steers the ship.
  const out = new THREE.Group(); S.root.add(out);
  const far = S.make(f => {
    if (port) harbour(f, v);
    else {
      island(f, -260, -520, 160, 60, { seed: 2, mesa: true }); farCastle(f, -260, 48, -520, 1.3, { wall: '#b8a890', roof: '#6a5a6a' });
      island(f, 420, -300, 220, 70, { seed: 5, sx: 1.6 }); island(f, 600, 250, 180, 90, { seed: 8 }); island(f, -520, 300, 200, 50, { seed: 4, sx: 1.5 });
      if (storm || v === 'dusk') { island(f, 60, 620, 260, 150, { seed: 11, col: '#8a6a3a', col2: '#7a6a60', sx: 1.4 }); }
      if (storm) for (let i = 0; i < 14; i++) { const a = (i / 14 - 0.5) * 2.4; crag(f, Math.sin(a) * (160 + (i % 3) * 50), -6, Math.cos(a) * (160 + (i % 3) * 50) + 60, 8 + (i % 4) * 4, 25 + (i * 7) % 30, { col: '#6a6460' }); }
    }
  }, { shadow: false, name: 'far' });
  out.add(far);

  // Reef for the steering run, shown only while a chapter asks for it.
  let reef = null;
  if (v !== 'docked') S.emit('wake', { pos: [0, -2.9, -15], scale: 2, size: [8, 1, 20] });
  if (storm) S.emit('rain', { pos: [0, 8, 0], size: [30, 16, 40] });

  let roll = 0, head = 0;
  S.wear(['scuff', 'stain', 'wet', 'scuff'], [-3, -8, 3, 10], 12, { y: 0, size: [0.8, 1.8], opacity: 0.55, ok: (x, z) => Math.hypot(x, z - 2) > 1.5 });
  return S.done({
    ao: { cell: 0.35, reach: 1.4, k: 0.5, maxOcc: 0.4, bounds: [-9, -6, -17, 9, 8, 20] },
    update(dt) {
      const c = S.ctl, w = S.get('wheel');
      if (w) { spin.rotation.z = w.state; const off = w.data.off || 0; spin.position.set(w.data.dx || 0, 1.1 + (w.data.dy || 0), -0.05 - off); spin.rotation.x = w.data.tilt || 0; spin.visible = !w.data.gone; }
      if (c.reef && !reef) { reef = S.make(f => { for (const [x, z, r, h] of REEF) crag(f, x, -6, z, r, h, { col: '#77706a', seed: x * 3 + z }); crag(f, 0, -8, 560, 60, 90, { col: '#6e665e', seg: 20, taper: 3 }); island(f, 0, 700, 300, 160, { seed: 11, col: '#8a6a3a', col2: '#7a6a60', sx: 1.5 }); }, { name: 'reef' }); out.add(reef); }
      if (reef) reef.visible = !!c.reef; far.visible = !c.reef;
      // virtual pose of the ship in the outside world
      head = c.snap ? c.head || 0 : damp(head, c.head || 0, 3, dt || 1); roll = damp(roll, c.roll || 0, 4, dt || 1);
      const bob = v === 'docked' ? 0 : (storm ? 0.035 : 0.008) * (S.V.settings?.motion ?? 1);
      out.rotation.set(Math.sin(S.t * 0.7) * bob * 0.5, 0, roll + Math.sin(S.t * 0.9) * bob, 'ZXY');
      for (const ch of out.children) { ch.rotation.y = -head; const px = c.x || 0, pz = c.z || 0, cs = Math.cos(-head), sn = Math.sin(-head); ch.position.set(-(px * cs + pz * sn), 0, -(-px * sn + pz * cs)); }
      if (sea?.object && c.roll !== undefined) sea.object.position.y = -3 + (c.heave || 0);
    },
  });
}

function harbour(f, v) {
  // Rocky coast with the castle above, off the port side and astern.
  range(f, { r: 260, depth: 200, h: 120, from: 0.6, to: 3.6, seed: 6, col: '#6a7a48', col2: '#b09a80', sharp: 0.8, y: -8 });
  island(f, 150, -120, 90, 55, { seed: 3, mesa: true, col2: '#b8a488' }); farCastle(f, 150, 46, -120, 1.6, { wall: '#e8dcc8', roof: '#4a6ab0' });
  for (let i = 0; i < 9; i++) crag(f, 90 + i * 22, -6, 60 - i * 30, 14, 30 + (i % 3) * 14, { col: '#a89880', mat: 'cliff' });
  // lighthouse
  f.at(70, -4, -70, () => { crag(f, 0, 0, 0, 12, 10, { col: '#a89880', taper: 4 }); f.use('stone', '#c8b8a0').lathe([[5, 6], [3.6, 26], [4.6, 27], [4.6, 28]], 0, 0, 0, { seg: 14 }); f.use('lamp').cyl(2.6, 4, 0, 28, 0); f.use('tile').cone(4, 6, 0, 32, 0); });
  // stone quay
  const qx = v === 'docked' ? 9.5 : 60, qz = v === 'docked' ? 0 : -90;
  f.use('stone', '#b0a088').box(10, 8, 70, qx, -9.6, qz, { bev: 0 }); f.use('cobble').box(10, 0.1, 70, qx, -1.65, qz, { bev: 0 });
  for (let i = -3; i <= 3; i++) { f.use('wood').cyl(0.25, 1.2, qx - 4.4, -1.6, qz + i * 9); if (i % 2) f.at(qx - 3, -1.6, qz + i * 9 + 3, -Math.PI / 2, () => P.lamppost(f, { light: false })); else f.at(qx, -1.6, qz + i * 9, () => P.clutter(f)); }
}
