// anim crowds on either backend: blocky figures on the real rig, cross-fades, props and two material groups.
export default async (engine, P, { THREE }) => {
  const { install } = await import('../runtime/anim/index.js');
  const { mannequin } = await import('../runtime/core/figure.js');
  const { BONES, PARENTS, BONE, TRACKED } = await import('../runtime/core/rig.js');
  engine.setEnvironment({ preset: 'day', gi: false }); engine.setLook('reference');
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30), engine.material('standard', { color: [0.3, 0.3, 0.3] })); floor.position.y = -0.1; floor.receiveShadow = true; engine.scene.add(floor);
  const anim = await install(engine), J = mannequin(1.75).joints, at = i => new THREE.Vector3().fromArray(J, i * 3);
  const pos = [], nrm = [], uv = [], si = [], sw = [], idx = [];
  const limb = (bone, a, b, r) => {
    const d = b.clone().sub(a), g = new THREE.BoxGeometry(r, d.length(), r), base = pos.length / 3;
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5); g.translate(c.x, c.y, c.z);
    pos.push(...g.attributes.position.array); nrm.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (let i = 0; i < g.attributes.position.count; i++) { si.push(bone, Math.max(0, PARENTS[bone]), 0, 0); sw.push(0.9, 0.1, 0, 0); }
    for (const i of g.index.array) idx.push(base + i);
  };
  for (let i = 1; i < TRACKED; i++) { const p = PARENTS[i]; if (/^fing/.test(BONES[i])) continue; limb(p, at(p), at(i), /hips|spine|chest/.test(BONES[p]) && !/clav/.test(BONES[i]) ? 0.24 : 0.09); }
  const body = idx.length; limb(BONE.head, at(BONE.head), at(BONE.head).add(new THREE.Vector3(0, 0.22, 0)), 0.2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.addGroup(0, body, 0); g.addGroup(body, idx.length - body, 1);
  const bake = anim.bakeCrowd(['walk', 'sword_idle', 'talk'], { joints: J, fps: 15 });
  const crowds = [];
  for (let k = 0; k < 2; k++) {
    const c = anim.crowd(bake, { geometry: g, count: 12, auto: false, material: [new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), engine.material('standard', { color: [0.6, 0.4, 0.3] })],
      props: k ? [{ geometry: new THREE.BoxGeometry(0.04, 0.9, 0.02).translate(0, 0.4, 0), kind: 'sword' }] : [] });
    for (let i = 0; i < 12; i++) {
      c.set(i, { pos: [(i % 4 - 1.5) * 1.1 + (k ? 2.4 : -2.4), 0, -Math.floor(i / 4) * 1.5], yaw: i * 0.5 - 1, phase: i / 12, scale: 0.9 + (i % 3) * 0.1, tint: k ? [0.3, 0.4, 0.8] : [0.8, 0.35, 0.25], clip: k ? 'sword_idle' : 'walk' });
      if (i % 3 === 0) c.play(i, 'talk', 1);
    }
    c.update(0.4); engine.scene.add(c.object); crowds.push(c);
  }
  await Promise.all(crowds.map(c => c.ready));
  if (P.get('debug')) engine.impl.debug(P.get('debug'));
  engine.camera.position.set(0, 3, 8); engine.camera.lookAt(0, 0.8, -1.5);
  return { crowds, update: dt => { if (P.has('move')) for (const c of crowds) c.update(dt); } };
};
