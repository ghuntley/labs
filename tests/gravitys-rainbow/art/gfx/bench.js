// Harness scene for judging the renderer.
//   ?bench=street            loads a set baked by scenes.py
//   &fx=1                    adds shots for suspect, paranoia, hurt, depth of field, figures and a dynamic light
//   ?real=london             loads a shipped set so that overrides apply before it is built
//   &debug=light|albedo|...  &look={json}  &mat={name prefix: {keys}}  &meta={json}  &cams={name: shot}  &from=shot  &fig=1
import { buildSet } from '/games/gravitys-rainbow/js/gfx/set.js';
import { debugView } from '/games/gravitys-rainbow/js/gfx/materials.js';

export default async function (H) {
  const q = new URLSearchParams(location.search), E = H.engine, T = E.THREE, shots = {};
  if (q.get('debug')) E.gfx.debug = q.get('debug');
  const J = k => (q.get(k) ? JSON.parse(q.get(k)) : null);
  const look = J('look'), mats = J('mat'), over = J('meta');
  const id = q.get('bench') || q.get('real');
  if (id) {
    const real = !q.get('bench'), dir = real ? `sets/${id}/` : (q.get('dir') || '/tmp/gr/bench/') + id + '/';
    const meta = structuredClone((await import(real ? `/games/gravitys-rainbow/js/sets/data/${id}.js` : dir + 'data.js')).default);
    if (look) meta.look = { ...meta.look, ...look };
    if (over) Object.assign(meta, over);
    if (mats) for (const d of meta.materials) for (const k in mats) if (k === '*' || (d.name || '').startsWith(k)) Object.assign(d, mats[k]);
    H.set = await buildSet(E, id, meta, dir); E.useSet(H.set); E.services.fx?.enter(H.set);
    Object.assign(H.shots, H.set.shots);
  } else {
    if (q.get('debug') && q.get('set')) H.set = await E.loadSet(q.get('set'));
    if (look && H.set) E.setLook({ ...H.set.look, ...look });
  }
  const set = H.set; if (!set) return {};
  const W = set.world;
  if (W && q.has('info')) console.log('[bench]', JSON.stringify({ st: set.probes.stats, sun: W.sunCol, sunScale: W.sunScale, exp: W.exposure, outdoor: W.outdoor, progs: W.progs.size, boxes: W.refl?.list.map(r => r.box), shadow: W.shadow && [W.shadow.n, W.shadow.whole] }));

  if (set.id === 'demo') Object.assign(shots, {
    base: { pos: [0.6, 0.9, 0.9], at: [1.8, 0.3, -0.7], fov: 55 },
    sun: { pos: [0.8, 1.7, 2.2], at: [-0.6, 0, -1.2], fov: 60 },
    close: { pos: [-3.2, 1.4, 0.5], at: [-4, 1.2, -1.5], fov: 55 },
  });
  Object.assign(shots, J('cams') || {});
  const all = { ...H.shots, ...shots }, first = all[q.get('from')] || Object.values(all)[0];

  // a stand-in figure with skin, cloth, hair and an eye-like glossy pair
  const figure = (x, z, yaw) => {
    const g = new T.Group(), add = (geo, m, px, py, pz, s) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); if (s) o.scale.set(...s); g.add(o); return o; };
    const skin = new T.MeshSSSNodeMaterial({ color: 0xc89878, roughness: 0.45 }); skin.thicknessColorNode = T.TSL.vec3(0.9, 0.3, 0.2); skin.thicknessScaleNode = T.TSL.float(2);
    const coat = new T.MeshPhysicalNodeMaterial({ color: 0x4a4a3c, roughness: 0.85, sheen: 1, sheenRoughness: 0.5, sheenColor: new T.Color(0.22, 0.22, 0.18) });
    const legs = new T.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.8 });
    const hair = new T.MeshPhysicalNodeMaterial({ color: 0x3a2616, roughness: 0.4, anisotropy: 0.8 });
    const eye = new T.MeshPhysicalNodeMaterial({ color: 0x201810, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 });
    add(new T.CapsuleGeometry(0.17, 0.45, 6, 16), coat, 0, 1.18, 0, [1.15, 1, 0.7]);
    for (const s of [-1, 1]) { add(new T.CapsuleGeometry(0.075, 0.75, 4, 12), legs, s * 0.1, 0.47, 0); add(new T.CapsuleGeometry(0.055, 0.55, 4, 12), coat, s * 0.26, 1.15, 0); add(new T.SphereGeometry(0.045, 12, 8), skin, s * 0.26, 0.8, 0); add(new T.SphereGeometry(0.014, 12, 8), eye, s * 0.033, 1.66, 0.098); }
    add(new T.CylinderGeometry(0.05, 0.055, 0.12, 12), skin, 0, 1.52, 0);
    add(new T.SphereGeometry(0.1, 32, 24), skin, 0, 1.65, 0, [0.85, 1.15, 1.02]);
    add(new T.SphereGeometry(0.018, 12, 8), skin, 0, 1.63, 0.105, [1, 1.4, 1.2]);
    add(new T.SphereGeometry(0.106, 24, 16, 0, Math.PI * 2, 0, 1.5), hair, 0, 1.665, -0.012, [0.88, 1.15, 1.05]);
    g.position.set(x, 0, z); g.rotation.y = yaw; E.scene.add(g); set.attach(g); return g;
  };
  const ahead = (s, d) => { const p = new T.Vector3(...s.pos), a = new T.Vector3(...s.at), f = a.sub(p).setY(0).normalize(); return { p: p.clone().addScaledVector(f, d).setY(0), f, yaw: Math.atan2(-f.x, -f.z) }; };

  let figs = [], light = null, extra = [];
  const reset = () => {
    for (const k of ['suspect', 'paranoia', 'hurt', 'flash', 'fade']) E.fx[k].value = 0;
    for (const f of [...figs, ...extra]) f.removeFromParent(); figs = []; extra = []; light?.stop(); light = null;
  };
  const place = (s, d = 2.6) => { const a = ahead(s, d); figs.push(figure(a.p.x, a.p.z, a.yaw + 0.5)); return a; };
  if (q.has('fig')) place(first);
  for (const k in all) { const s = all[k]; if (!s.before) s.before = reset; }
  if (q.has('fx')) {
    const with_ = (o, fn) => ({ ...first, ...o, before: () => { reset(); fn?.(); } });
    const a = ahead(first, 2.6), side = new T.Vector3(-a.f.z, 0, a.f.x);
    const cam = { pos: [first.pos[0], 1.6, first.pos[2]], at: [a.p.x, 1.45, a.p.z], fov: 40 };
    shots.fig = with_(cam, () => place(first));
    shots.dof = with_({ ...cam, aperture: 0.6, focus: 2.6 }, () => place(first));
    shots.light = with_(cam, () => { place(first); light = E.light({ pos: a.p.clone().addScaledVector(side, 1).setY(1.2), color: 0xff7a30, power: 6, range: 8 }); });
    shots.suspect = with_({}, () => {
      place(first);
      const b = ahead(first, 3.5).p.addScaledVector(side, -1).setY(1.2), c = ahead(first, 5).p.addScaledVector(side, 1.2).setY(1.8);
      const th = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(b, c), 4, 0.012, 6), new T.MeshBasicNodeMaterial({ color: new T.Color(3, 0.05, 0.03) }));
      const cl = new T.Mesh(new T.TorusGeometry(0.15, 0.02), new T.MeshBasicNodeMaterial({ color: new T.Color(0.2, 2.5, 3), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); cl.position.copy(b); cl.lookAt(...first.pos);
      E.scene.add(th, cl); extra.push(th, cl); E.fx.suspect.value = 1;
    });
    shots.paranoia = with_({}, () => { E.fx.paranoia.value = 1; });
    shots.hurt = with_({}, () => { E.fx.hurt.value = 0.8; });
  }
  let moving = null;
  if (set.scroll) {
    shots.s1 = { ...first, before: () => { reset(); moving = null; set.scroll(13); } };
    shots.s2 = { ...first, before: () => { reset(); moving = null; set.scroll(29.5); } };
    shots.run = { ...first, before: () => { reset(); place(first, 4); moving = 5; } };
    first.before = () => { reset(); moving = null; set.scroll(0); };
  }
  if (q.has('warm')) await E.warm();
  return { shots, update(dt) { if (moving !== null) { moving += dt * 15; set.scroll(moving); } } };
}
