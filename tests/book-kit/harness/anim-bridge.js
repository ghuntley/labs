// The host bridge beside a live game character.
// harness/index.html?scene=./anim-bridge.js[&host=red-rising][&who=cassius][&body=m1][&mix=1]
import { install } from '../runtime/anim/index.js';
import { body } from './anim-body.js';
import { stage } from './anim-stage.js';
import { HOSTS } from './anim-hosts.js';

const SCRIPT = [[0, 'idle'], [1, 'walk'], [3, 'run'], [4.5, 'talk'], [6, 'fight'], [7, 'strike'], [8, 'kneel'], [9.5, 'cheer'], [11, 'lie']];
const SEGS = [['uaL', 'faL'], ['faL', 'handL'], ['uaR', 'faR'], ['faR', 'handR'], ['thL', 'shL'], ['shL', 'ftL'], ['thR', 'shR'], ['shR', 'ftR']];

export default async (engine, P, { THREE }) => {
  const st = stage(engine);
  const anim = await install(engine, { packs: [P.get('pack') || 'anim/clips.bin'] });
  const slug = P.get('host') || 'red-rising';
  const H = await HOSTS[slug](P.get('who') || undefined);
  engine.scene.add(H.root);
  // some hosts' custom shaders target an older three.js
  if (H.plain) H.root.traverse(o => { if (!o.isMesh) return; const fix = m => new THREE.MeshStandardMaterial({ map: m.map || null, color: m.map ? 0xffffff : m.color || 0x888888, roughness: 0.7, alphaTest: m.alphaTest || 0, side: m.side, vertexColors: !!m.vertexColors }); o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material); });
  H.drive(0, { move: 'idle', t: 0 });
  const f = await body(P.get('body') || 'm1'); engine.scene.add(f.root);
  const a = anim.animator(f, { seed: 2, fidget: false, lod: 0, autoMove: true });
  const gap = 1.5;
  const b = anim.follow(f, H.actor, { preset: P.get('preset') || 'auto', offset: [gap, 0, 0], props: 'carry', fit: P.get('fit') || 'scale' });
  // a second copy of the prop stays on the host so both can be compared
  if (H.prop) { const c = H.prop.clone(); H.prop.userData.twin = c; c.userData.keepOnHost = true; b.carried.find(([o]) => o === H.prop)?.[1].add(c); }
  const cam = engine.camera; cam.fov = 34; cam.near = 0.1; cam.updateProjectionMatrix();
  const V = () => new THREE.Vector3();
  const dir = (get, [u, l]) => get(l).sub(get(u)).normalize();
  const hostPos = n => b.h.bones[b.idx[n]].getWorldPosition(V());
  const measure = () => {
    f.root.updateMatrixWorld(true); H.root.updateMatrixWorld(true);
    let worst = 0; for (const s of SEGS) worst = Math.max(worst, dir(hostPos, s).angleTo(dir(n => f.bone(n).getWorldPosition(V()), s)));
    return { worstDeg: worst * 180 / Math.PI, hostHip: hostPos('thL').y, kitHip: f.bone('thL').getWorldPosition(V()).y,
      hostFoot: Math.min(hostPos('ftL').y, hostPos('ftR').y), kitFoot: Math.min(f.bone('ftL').getWorldPosition(V()).y, f.bone('ftR').getWorldPosition(V()).y) };
  };
  let t = 0, z = 0, label = slug, mixed = 0;
  function update(dt) {
    t += dt;
    let cur = SCRIPT[0]; for (const s of SCRIPT) if (t >= s[0]) cur = s;
    const move = cur[1], speed = move === 'walk' ? 1.4 : move === 'run' ? 4 : 0;
    z += speed * dt;
    H.drive(dt, { x: -gap / 2, z, yaw: 0, speed, move, t: t - cur[0] });
    if (H.prop) H.prop.userData.twin.visible = H.prop.visible;
    label = `${slug} (left), kit (right): ${move}`;
    if (P.get('mix')) {
      // hand the upper body to the kit for a while, then the whole body
      if (mixed === 0 && t > 2) { mixed = 1; b.set({ upper: 0 }, 0.3); a.act('wave', { mask: 'upper' }); }
      if (mixed === 1 && t > 4.5) { mixed = 2; b.set(0, 0.4); f.intent = { speaking: true, mood: 'angry', energy: 0.9 }; }
      if (mixed === 2 && t > 7.8) { mixed = 3; b.set(1, 0.4); f.intent = {}; }
      label += mixed === 1 ? ' | kit upper body' : mixed === 2 ? ' | kit body' : ' | host pose';
    }
    f.update(dt);
    cam.position.set(1.6, 1.5, z + 5.2); cam.lookAt(0, 0.95, z); st.follow(new THREE.Vector3(0, 0, z));
  }
  return { update, total: 13, anim, bridge: b, host: H, fig: f, a, measure, get label() { return label; },
    skip(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) { update(dt); engine.update(dt); } } };
}
