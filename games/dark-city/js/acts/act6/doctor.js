// Bends the doctor's figure to the part: stooped and heaving, drawing out his watch, shoving through the doors.
// Works on the skeleton after the figure has posed itself. A figure without one is left as it is.
import * as THREE from '../../vendor/three.js';
import { smooth } from '../../core/util.js';
import { doctor, live } from './reel.js';
import { T } from './tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function puppet(D, watch) {
  const { stage, game: g } = D;
  let fig = null;
  const q = new THREE.Quaternion(), qc = new THREE.Quaternion(), e = new THREE.Euler(), a = V(), b = V(), c = V(), f = V(), n = V(), head = V(), m = new THREE.Matrix4();
  const rot = (bone, x, y = 0, z = 0) => fig.bones[fig.B[bone]].quaternion.multiply(q.setFromEuler(e.set(x, y, z, 'YXZ')));

  const shape = (t) => {
    const d = doctor(t), B = fig.B, k = fig.hip / 0.98;
    const br = Math.sin(t * T.breathHz * 6.283) * T.breathRad * d.breath;
    const s = d.stoop * T.stoopRad;
    if (s > 0.001 || br) {
      rot('spine', s * 0.45); rot('chest', s * 0.35 + br); rot('upperChest', s * 0.25 + br);
      rot('neck', -s * 0.25); rot('head', s * 0.1 - br);
      for (const [sd, sg] of [['L', 1], ['R', -1]]) { rot('shoulder' + sd, 0, 0, sg * br * 1.5); rot('upperArm' + sd, 0, sg * s * 0.9, 0); }
    }
    // hands on the knees while he gets his breath
    const rest = smooth((d.stoop - 0.4) / 0.5);
    if (rest > 0.01) for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      fig.chain(B['shin' + sd], qc, a); a.y += 0.12 * k; a.z += 0.1 * k; a.x += sg * 0.02;
      fig.reachTo(sd, a, rest, f.set(-sg * 0.3, -0.8, 0.5).normalize(), n.set(-sg * 0.2, -0.5, -0.8).normalize());
    }
    // the watch comes up out of the pocket and lies in the palm
    fig.chain(B.upperChest, qc, c);
    const pocket = b.set(-0.13 * k, -0.22 * k, 0.14 * k).applyQuaternion(qc).add(c);
    const w = smooth(d.hold * 2.5);
    if (w > 0.01) {
      const lift = smooth((d.hold - 0.25) / 0.75);
      a.set(-0.04 * k, -0.06 * k, 0.36 * k).applyQuaternion(qc).add(c);
      a.lerpVectors(pocket, a, lift); a.z += Math.sin(lift * Math.PI) * 0.06;
      fig.chain(B.head, qc, head); head.add(n.copy(fig.faceOff).applyQuaternion(qc));
      n.subVectors(head, a).normalize();
      f.set(0.75, 0, 0.65).normalize(); f.addScaledVector(n, -f.dot(n)).normalize();
      fig.reachTo('R', a, w, f, n);
      // the other hand steadies it
      if (lift > 0.3) fig.reachTo('L', b.copy(a).add(c.set(0.07 * k, -0.02, -0.01)), smooth((lift - 0.3) / 0.7) * 0.9, f.set(-0.8, 0, 0.6).normalize(), n.set(-0.5, 0.8, 0).normalize());
    }
    if (d.push > 0.01) for (const [sd, sg] of [['L', 1], ['R', -1]]) fig.reachTo(sd, a.set(sg * 0.2 * k, 1.2 * k, 0.55 * k), d.push, f.set(0, 1, 0.2).normalize(), n.set(0, -0.2, 1).normalize());
    // curl the fingers round it
    if (w > 0.01) {
      const curl = 0.35 * w;
      fig.bones[B.indexR].quaternion.setFromAxisAngle(c.set(0, 0, 1), curl * 1.3); fig.bones[B.index2R].quaternion.setFromAxisAngle(c, curl * 1.5);
      fig.bones[B.fingersR].quaternion.setFromAxisAngle(c, curl * 1.4); fig.bones[B.fingers2R].quaternion.setFromAxisAngle(c, curl * 1.6);
    }
    fig.root.updateMatrixWorld(true);
    fig.bone('head', head); live.head = [head.x, head.y, head.z];
    watch.visible = d.watch && d.show;
    if (watch.visible) {
      fig.bone('handR', a);
      n.subVectors(head, a).normalize();
      watch.position.copy(a).addScaledVector(n, 0.012);
      m.lookAt(watch.position, b.copy(watch.position).sub(n), c.set(0, 1, 0));
      watch.quaternion.setFromRotationMatrix(m);
    }
  };

  const hook = () => {
    const r = stage.figs.get('schreber'), F = r?.fig;
    if (!F || F === fig) return;
    fig = F;
    if (!(F.bones && F.B && F.reachTo && F.chain && F.faceOff)) { fig = null; return; }
    F.hero = true; // full detail, and posed every frame
    const up = F.update.bind(F);
    F.update = (dt, s) => { up(dt, { ...s, tremble: 0.15, wind: 0.4 }); if (g.reel) shape(g.reel.t); };
  };
  return {
    update() {
      hook();
      const r = stage.figs.get('schreber');
      if (!r?.fig?.root.visible) { watch.visible = false; live.head = null; }
      else if (!fig) { r.fig.bone?.('handR', a); watch.position.copy(a); watch.visible = !!g.reel && doctor(g.reel.t).watch; }
    },
  };
}
