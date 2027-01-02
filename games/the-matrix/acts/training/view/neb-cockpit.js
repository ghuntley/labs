import { stage, THREE } from './kit.js';

// Channels: power 0..1, contact 0..1 (hostile blip on the hologram), emp 0..1, outside (hide vista with false),
// track [x,y,z] (light up something passing outside).
export async function build(ctx) {
  const S = await stage(ctx, 'neb-cockpit');
  const v = S.variant, base = v === 'dark' ? 0.08 : 1, alarm = v === 'alarm';
  S.bind('seat', 'seat'); S.bind('radar', 'radar');
  if (alarm) { S.tintGlow('tube', 0xff4030); }
  S.ambient({ sky: 0x6a90b0, ground: 0x101820, hemi: 0.8, env: 0.4, bg: 0x0a141c, fog: [0x0c1820, 0.012] });
  S.light([0, 1.5, 1.2], 0x50b8ff, 5, 5);
  S.light([0, 2.2, -1.3], alarm ? 0xff4030 : 0xa8c8ff, 5, 6);
  const out = v === 'dark' && !S.fb ? 0.6 : 1;
  // With the power cut, cold light spills in through the glass and the EMP switch glows red.
  const spill = S.light([0, 1.9, 1.5], 0x6aa8e8, 7, 6, { fixed: true, noDim: true, volumetric: 0.3 });
  const ember = S.light([0.1, 1.0, 1.2], 0xff3020, 2.5, 3.5, { fixed: true, noDim: true });
  const back = S.light([0, 2.1, -2.0], 0x5080c0, 2.5, 5, { fixed: true, noDim: true, only: 'chars' });
  S.light([0, 6, 30], 0x6aa0c8, 400 * out, 120, { fixed: true });
  S.light([0, 10, 110], 0x5a90b8, 600 * out, 140, { fixed: true });
  const vista = S.node('vista');
  const haze = S.haze([[0, 4, 40, 50], [-10, 0, 80, 70], [10, 10, 130, 90]], 0x4a6a80, 0.25);
  // hologram
  const holo = new THREE.Group(); holo.position.set(0, 1.3, 1.5); S.root.add(holo);
  const hm = S.keep(new THREE.MeshBasicMaterial({ color: 0x40c0ff, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  const tube = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 10, 6, true).rotateX(Math.PI / 2)), hm); holo.add(tube);
  const ship = new THREE.Mesh(S.keep(new THREE.OctahedronGeometry(0.025)), S.keep(new THREE.MeshBasicMaterial({ color: 0x80ffc0 }))); ship.scale.z = 2; holo.add(ship);
  const blip = new THREE.Mesh(S.keep(new THREE.SphereGeometry(0.025, 8, 6)), S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.2) }))); holo.add(blip);
  blip.userData.idle = true; // pulses on its own
  const hg = S.sprite([0, 1.3, 1.5], 0x40b0ff, 0.9, 0.35);
  const em = S.sprite([0.1, 0.8, 1.3], 0xff2010, 0.3, 0);
  if (S.emis.red) S.emis.red.userData.fixed = true;
  // Lights that follow whatever passes outside the glass (channel `track`).
  const trk = S.light([0, 8, 20], 0xff5040, 90, 30, { fixed: true, force: true, noDim: true }), rim = S.light([0, 8, 20], 0x80b0e0, 260, 40, { fixed: true, force: true, noDim: true });
  const halo = S.sprite([0, 0, 0], 0xff3020, 9, 0);
  let cur = base;
  S.onReset(() => { cur = base; S.setPower(cur); trk?.move(0, 8, 20); rim?.move(0, 8, 20); });
  S.on((dt, rdt, g, c) => {
    const w = c.power ?? base; cur = dt ? cur + (w - cur) * Math.min(1, dt * 5) : w; S.setPower(cur);
    const on = cur > 0.3; holo.visible = on; hg.visible = on;
    holo.rotation.y = Math.sin(S.t * 0.5) * 0.4; tube.rotation.z = S.t * 0.3;
    const ct = c.contact ?? (alarm ? 0.7 : 0); blip.visible = ct > 0; blip.position.set(0.04, 0.03, 0.25 - ct * 0.22); blip.scale.setScalar(1 + 0.4 * Math.sin(S.t * 10));
    S.mats.screen?.color.setScalar(1.3 * Math.max(0.05, cur));
    const e = c.emp ?? (v === 'dark' ? 1 : 0); em.material.opacity = e * 0.8;
    const low = Math.max(0, 1 - cur * 2.5); spill?.set(low); back?.set(low); ember?.set(e * low); S.glow('red', e ? 1.5 : cur);
    const t = c.track; trk?.set(t ? 1 : 0); rim?.set(t ? 1 : 0); halo.visible = !!t;
    if (t) { trk?.move(t[0], t[1], t[2] - 3); rim?.move(t[0] + 5, t[1] + 6, t[2] - 2); halo.position.set(t[0], t[1], t[2] - 1.5); halo.material.opacity = 0.35; }
    if (vista) vista.visible = c.outside !== false; for (const h of haze) h.visible = c.outside !== false;
  });
  S.setPower(base);
  return S.done();
}
