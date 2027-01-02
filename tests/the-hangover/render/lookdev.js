// Look-development sets for checking the renderer. Loaded by lookdev.mjs inside the capture page.
//   await __dev.open('room' | 'desert' | 'street' | 'swatches' | 'relief', { look, env, cast })
const { block, room, post, wall } = await import('/games/the-hangover/js/core/layout.js');

const SETS = {
  // A hotel suite: windows north, marble and carpet, panelling, practicals.
  room: {
    def: { indoor: true, look: 'villa_day', ground: 'carpet', bounds: [-6, -1, -5, 6, 5, 5],
      solids: [...room(-5, -4, 5, 4, 3.4), block(-3.6, 0.5, 1, 0.8, 2.6), block(-2, 0.5, 0.9, 0.42, 1.4), block(4.4, 1, 0.6, 1.1, 3), post(2.5, -1.5, 0.3, 3.4), block(0.5, 3.6, 2, 0.9, 0.5)],
      marks: { start: [0.5, 0, 0.5, 0.4], center: [0, 0, 0, 0] }, env: { ceiling: 3.4 } },
    build({ R, THREE, root }) {
      const g = R.geo, S = R.surface, K = g.kit();
      const floor = new THREE.Mesh(g.box(10, 0.1, 8, 0), S('marble_floor')); floor.position.y = -0.05; floor.receiveShadow = true; root.add(floor); R.mirror(floor);
      K.box(S('plaster', { color: '#d9cbb4' }), 10.4, 0.2, 8.4, 0, 3.4, 0);
      const wallM = S('plaster', { color: '#cdbb9c' }), panel = S('wood_panel');
      K.box(wallM, 0.2, 3.4, 8.4, -5.1, 0, 0); K.box(S('damask', { color: '#8a6a48' }), 0.2, 3.4, 8.4, 5.1, 0, 0); K.box(wallM, 10.4, 3.4, 0.2, 0, 0, 4.1);
      // north wall with three tall windows
      K.box(wallM, 10.4, 0.5, 0.3, 0, 0, -4.15); K.box(wallM, 10.4, 0.5, 0.3, 0, 2.9, -4.15);
      for (const x of [-4.6, -1.6, 1.6, 4.6]) K.box(wallM, x * x > 10 ? 1.2 : 0.8, 2.4, 0.3, x, 0.5, -4.15);
      for (const x of [-3, 0, 3]) { for (const d of [-0.6, 0, 0.6]) K.box(S('brass'), 0.04, 2.4, 0.05, x + d * 1.3, 0.5, -4.1); K.box(S('brass'), 2.4, 0.04, 0.05, x, 2.2, -4.1); }
      for (const x of [-4.3, -1.6, 1.6, 4.3]) K.add(g.drape(0.9, 3.1, { amp: 0.06 }), S('curtain', { color: '#b89a70', double: true }), [x, 3.3, -3.9]);
      K.add(g.moulding([[-5, 3.2, 4], [-5, 3.2, -4], [5, 3.2, -4], [5, 3.2, 4]], 'crown', { w: 0.18, h: 0.2, closed: true }), S('plaster', { color: '#e8e0d0' }));
      K.add(g.panel(7.6, 1.1, { cols: 8 }), panel, [-4.99, 0.6, 0], Math.PI / 2);
      K.add(g.panel(9.6, 1.1, { cols: 10 }), panel, [0, 0.6, 3.99], Math.PI);
      K.add(g.column(0.28, 3.4), S('marble'), [2.5, 0, -1.5]);
      // sofa, table, rug, bar
      const rug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.015, 2.6), S('rug')); rug.position.set(-2.2, 0.008, 0.5); rug.receiveShadow = true; root.add(rug);
      const up = S('velvet', { color: '#5a4a6a' });
      K.box(up, 1, 0.42, 2.6, -3.6, 0, 0.5, { bevel: 0.06 }); K.box(up, 0.25, 0.85, 2.6, -4, 0, 0.5, { bevel: 0.08 });
      for (const z of [-0.75, 1.75]) K.box(up, 1, 0.62, 0.22, -3.6, 0, z, { bevel: 0.08 });
      K.box(S('wood_dark'), 0.9, 0.05, 1.4, -2, 0.37, 0.5); for (const [x, z] of [[-0.4, -0.6], [0.4, -0.6], [-0.4, 0.6], [0.4, 0.6]]) K.box(S('gold'), 0.04, 0.37, 0.04, -2 + x, 0, 0.5 + z);
      K.box(S('wood_dark'), 0.6, 1.05, 3, 4.4, 0, 1); K.box(S('marble_dark'), 0.7, 0.05, 3.1, 4.4, 1.05, 1);
      K.box(S('wood_light'), 2, 0.9, 0.5, 0.5, 0, 3.6);
      for (const x of [-0.2, 1.2]) { K.add(g.lathe([[0, 0], [0.08, 0], [0.1, 0.1], [0.04, 0.3], [0.02, 0.4], [0, 0.4]]), S('gold'), [x, 0.9, 3.6]); K.add(g.cyl(0.2, 0.28, { top: 0.14, open: true }), S('lampshade', { double: true }), [x, 1.28, 3.6]); R.light({ pos: [x, 1.42, 3.45], color: '#ffb870', power: 3, range: 6 }); }
      for (const [x, z] of [[-2.5, 0], [0.5, 1.5], [3, 1.5], [0, -2]]) R.light({ type: 'spot', pos: [x, 3.3, z], at: [x, 0, z], angle: 0.9, penumbra: 0.8, color: '#ffd2a0', power: 14, range: 8 });
      R.light({ type: 'spot', pos: [3.2, 3.2, 1], at: [4.4, 1, 1], angle: 0.7, color: '#ffc890', power: 16, range: 8, shadow: true });
      // outside
      K.box(S('concrete'), 200, 1, 200, 0, -30, -100);
      for (let i = 0; i < 12; i++) K.box(S(i % 2 ? 'stucco' : 'limestone'), 20, 40 + (i * 37) % 50, 20, -150 + i * 28, -30, -120 - (i % 3) * 40);
      root.add(K.build());
      R.clutter('hotel', [-2.4, -0.1, -1.6, 1.1], { y: 0.42, count: 4 });
      R.clutter('bar', [4.2, -0.3, 4.6, 2.3], { y: 1.1, count: 14 });
      if (R.env.mess) { R.clutter('party_mess', [-4.5, -3.5, 4, 3.5], { density: 1.2, avoid: [[0.5, 0.5, 0.6]] }); R.decal('wine', [1, 0, -1]); }
      R.shaft({ from: [0, 2.6, -4], to: [0.6, 0, -0.5], size: [2, 1.6], power: 0.3 });
    },
  },
  desert: {
    def: { look: 'desert_day', ground: 'dirt', bounds: [-200, -2, -200, 200, 50, 200], solids: [block(-8, -10, 6, 3.5, 5), block(9, -14, 3, 1.2, 1)], marks: { start: [0, 0, 0, 0.5] } },
    build({ R, THREE, root }) {
      const g = R.geo, S = R.surface, K = g.kit();
      K.add(g.plane(1600, 1600, { flat: true }), S(R.env.ground || 'dry_lake'));
      K.add(g.plane(9, 1600, { flat: true }), S('asphalt_worn'), [16, 0.01, 0]);
      for (let z = -200; z < 100; z += 12) R.decal('line_yellow', [16, 0.012, z], [0, 1, 0], { size: [0.24, 5] });
      K.box(S('stucco'), 6, 3.5, 5, -8, 0, -10, { bevel: 0 }); K.box(S('roof_tile'), 6.6, 0.3, 5.6, -8, 3.5, -10, { bevel: 0 });
      K.box(S('wood_dark'), 1, 2.1, 0.1, -8, 0, -7.48); K.box(S('brick'), 3, 1.2, 1, 9, 0, -14, { bevel: 0 });
      const m = new THREE.IcosahedronGeometry(1, 4), P = m.attributes.position, nz = new THREE.SimplexNoise({ random: (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })() });
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.25 * nz.noise3d(x * 1.5, y * 1.5, z * 1.5) + 0.08 * nz.noise3d(x * 5, y * 5, z * 5); P.setXYZ(i, x * k, y * k, z * k); }
      m.computeVertexNormals(); g.metreUV(m, 30);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = 500 + (i % 3) * 80; K.add(m, S('rock', { scale: 6, relief: false }), [Math.cos(a) * d, -10, Math.sin(a) * d], a, [160, 50 + (i * 29) % 60, 90]); }
      K.add(m, S('rock', { scale: 0.3 }), [-40, 0, -60], 1, [14, 16, 12]);
      root.add(K.build());
      R.clutter('desert', [-60, -80, 10, 30], { density: 0.6, avoid: [[0, 0, 4], [0, -5, 11, 12]] });
      R.decal('tracks', [3, 0, -6], [0, 1, 0], { size: [0.4, 14], turn: 0.4 }); R.decal('tracks', [4.6, 0, -5.3], [0, 1, 0], { size: [0.4, 14], turn: 0.4 });
    },
  },
  street: {
    def: { look: 'vegas_night', bounds: [-30, -2, -60, 30, 30, 30], solids: [block(-14, -15, 8, 14, 80), block(14, -15, 8, 14, 80)], marks: { start: [0, 0, 0, 0.3] } },
    build({ R, THREE, root }) {
      const g = R.geo, S = R.surface, K = g.kit();
      K.add(g.plane(14, 200, { flat: true }), S('asphalt'), [0, 0, -40]);
      for (const s of [-1, 1]) {
        K.box(S('sidewalk'), 3, 0.15, 200, s * 8.5, 0, -40, { bevel: 0.02 });
        for (let i = 0; i < 8; i++) {
          const z = 20 - i * 16, mat = ['brick', 'stucco', 'limestone', 'concrete'][(i + (s > 0 ? 1 : 0)) % 4];
          K.box(S(mat), 8, 10 + (i * 7) % 12, 15.5, s * 14, 0, z, { bevel: 0 });
          K.add(g.trim(15.5, 'cornice', { w: 0.4, h: 0.5 }), S('limestone'), [s * 10, 4, z], -s * Math.PI / 2);
          const c = ['#ff3070', '#30c0ff', '#ffb030', '#a050ff', '#30ffa0'][(i * 3 + (s > 0 ? 2 : 0)) % 5];
          K.box(S('neon', { color: c }), 0.1, 0.12, 8, s * 9.9, 3.4, z); K.box(S('emissive', { color: '#ffd8a0', glowK: 1.2 }), 0.05, 2, 6, s * 9.98, 0.6, z);
          R.light({ pos: [s * 8, 3.2, z], color: c, power: 12, range: 14 });
          R.decal('poster' + (i % 3 ? (i % 3) + 1 : ''), [s * 9.99, 1.6, z + 5], [-s, 0, 0]);
        }
        R.clutter('street', [s > 0 ? 7.2 : -9.8, -40, s > 0 ? 9.8 : -7.2, 15], { y: 0.15, density: 1.5 });
      }
      for (let z = -100; z < 30; z += 4) R.decal('double_yellow', [0, 0, z]);
      R.decal('crosswalk', [0, 0, -12], [0, 1, 0], { size: [12, 3] }); R.decal('manhole', [3, 0, -4]); R.decal('oil', [-3, 0, -2]);
      root.add(K.build());
    },
  },
  swatches: {
    def: { look: 'neutral', bounds: [-20, -2, -20, 20, 20, 20], solids: [], marks: { start: [0, 0, 8, 0] } },
    build({ R, THREE, root }) {
      const g = R.geo, ids = R.env.ids || R.surfaces, cols = 12;
      const f = new THREE.Mesh(g.plane(80, 80, { flat: true }), R.surface('concrete')); f.receiveShadow = true; f.position.y = -0.01; root.add(f);
      ids.forEach((id, i) => {
        const x = (i % cols - (cols - 1) / 2) * 1.3, y = Math.floor(i / cols) * 1.3 + 0.6, m = R.surface(id);
        const b = new THREE.Mesh(id === 'foliage' || id === 'rug' || id === 'screen' ? g.plane(1, 1, { fit: true }) : g.box(1.1, 1.1, 0.2, 0.02), m); b.position.set(x, y, 0); b.castShadow = b.receiveShadow = true; root.add(b);
        if (R.env.balls !== false && !['foliage', 'rug', 'screen'].includes(id)) { const s = new THREE.Mesh(g.sphere(0.3, 32), m); s.position.set(x, y, 0.35); s.castShadow = true; root.add(s); }
      });
    },
  },
  relief: {
    def: { look: 'golden', bounds: [-20, -2, -20, 20, 20, 20], solids: [], marks: { start: [0, 0, 6, 0] }, env: { sun: { az: 120, el: 22 } } },
    build({ R, THREE, root }) {
      const g = R.geo, S = R.surface;
      const add = (geom, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; root.add(o); return o; };
      add(g.plane(60, 60, { flat: true }), S('pavers'), 0, 0, 0);
      add(g.box(1.5, 1.5, 1.5, 0), S('brick'), 0, 0.75, 0, 0.5);
      add(g.box(1.2, 1, 1.2, 0), S('sandstone'), -2.2, 0.5, -0.5, 0.2);
      add(new THREE.CylinderGeometry(0.4, 0.4, 2.4, 32), S('bark'), 2, 1.2, -0.5);
      add(g.box(1, 1, 1, 0.03), S('painted_metal', { color: '#a02a20', wear: 1.5, dirt: 1.5 }), 3.6, 0.5, 0.5, 0.4);
      add(g.box(2, 1.2, 0.8, 0), S('hedge'), -4.5, 0.6, -2);
      add(g.box(1.8, 1.8, 0.1, 0), S('wood_panel'), 0.5, 0.9, -3);
      // a custom material with its own height map and hook
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(16 + i * 32, 16 + j * 32, 12, 0, 7); x.fill(); }
      const h = new THREE.CanvasTexture(c); h.wrapS = h.wrapT = THREE.RepeatWrapping;
      const cm = new THREE.MeshStandardMaterial({ color: 0x6688aa, roughness: 0.6 });
      cm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.9;'); };
      R.treat(cm, { relief: 0.04, height: h, kind: 'stone', wear: 1 });
      add(g.box(1, 1, 1, 0), cm, -1.2, 0.5, 1.8, 0.6);
    },
  },
};

window.__dev = {
  SETS,
  async open(name, o = {}) {
    const c = window.__capture, set = SETS[name], id = 'dev-' + name;
    c.PLACES[id] = { ...set.def, id, env: { ...set.def.env, ...o.env }, view: async () => ({ build: set.build }) };
    const q = { place: id, cast: o.cast ?? 'phil:day', props: o.props || '' }; if (o.look) q.look = o.look; if (o.pose) q.pose = o.pose;
    return c.sandbox(q);
  },
};
