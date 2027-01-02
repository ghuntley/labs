import { stage, THREE } from './kit.js';
import { tvScreen } from './tv.js';

// Prop `tv` state selects the channel: 0 off, 1 city, 2 ruins, 3 static, 4 power plant.
export async function build(ctx) {
  const S = await stage(ctx, ctx.variant ? 'construct' : null, { rt: { tv: tvScreen } });
  S.ambient({ sky: 0xffffff, ground: 0xd8d8d8, hemi: 1.6, env: 0.9, bg: 0xf2f2f2, sun: { dir: [0.3, 1, 0.4], i: 1.2, shadow: false } });
  if (S.fb) { R_fix(S); }
  else { const f = new THREE.Mesh(S.keep(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2)), S.R.material('void_floor')); f.receiveShadow = true; S.root.add(f); }
  // Contact shadows under actors keep them grounded in the void.
  const blobs = [], soft = !S.fb && S.q.shadows;
  for (let i = 0; i < (soft ? 0 : 12); i++) { const b = S.blob([0, 0, 0], 1.1, 1.1, 0.35); b.visible = false; blobs.push(b); }
  if (S.model) {
    S.bind('armchair', 'armchair', c => { if (!soft) S.blob([0, 0, 0], 1.7, 1.7, 0.6, c); });
    S.bind('tv', 'tv', c => { if (!soft) S.blob([0, 0, 0], 1.8, 1.3, 0.6, c); });
    const rack = S.node('rack'); rack.removeFromParent();
    if (S.def.props?.racks) {
      const g = new THREE.Group();
      rack.updateMatrixWorld(true);
      const n = S.q.detail ? 16 : 8, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      rack.traverse(o => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, n * 2);
        for (let i = 0; i < n * 2; i++) { const s = i % 2 ? 1 : -1; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -s * Math.PI / 2); m4.compose(new THREE.Vector3(s * 3.4, 0, ((i >> 1) - n / 2) * 2.5), q, one).multiply(o.matrixWorld); im.setMatrixAt(i, m4); }
        im.castShadow = true; im.receiveShadow = true; g.add(im); S.keep(im);
      });
      S.root.add(g); S.props.racks = g;
    }
  }
  if (S.def.props?.tv && S.mats.tv) { await S.mats.tv.userData.load(); S.onReset(() => S.mats.tv.userData.reset()); }
  S.on((dt, rdt, g, c) => {
    let i = 0;
    for (const a of g.actors.values()) { if (i >= blobs.length) break; if (!a.visible || a.pos[1] > 1.5) continue; const b = blobs[i++]; b.visible = true; b.position.set(a.pos[0], 0.02, a.pos[2]); }
    for (; i < blobs.length; i++) blobs[i].visible = false;
    const tv = g.props.get('tv');
    if (tv && S.mats.tv) S.mats.tv.userData.draw(Math.round(c.tv ?? tv.state), S.t, dt, { shot: c.tvShot, age: c.tvAt === undefined ? undefined : Math.max(0, g.time - c.tvAt) });
    // furniture materialises
    for (const id of ['chair_a', 'chair_b', 'tv']) { const o = S.props[id]; if (o) { const k = c.appear ?? 1; o.scale.setScalar(Math.max(0.001, k)); } }
  });
  return S.done();
}
function R_fix(S) { S.on(() => { S.R.scene.background = S.white ||= new THREE.Color(4, 4, 4); }); }
