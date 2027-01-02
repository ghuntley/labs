// Bends the doctor's figure to the part: stooped and heaving, drawing out his watch, hurrying through the doors.
// Works on the skeleton after the figure has posed itself. A figure without one is left as it is.
import * as THREE from '../../vendor/three.js';
import { smooth } from '../../core/util.js';
import { doctor, live } from './reel.js';
import { T } from './tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function puppet(D, watch) {
  const { stage, game: g } = D;
  let fig = null, mounted = false;
  const q = new THREE.Quaternion(), qc = new THREE.Quaternion(), e = new THREE.Euler(), a = V(), b = V(), c = V(), f = V(), n = V(), head = V(), m = new THREE.Matrix4();
  const rot = (bone, x, y = 0, z = 0) => fig.bones[fig.B[bone]].quaternion.multiply(q.setFromEuler(e.set(x, y, z, 'YXZ')));

  const shape = (t) => {
    const d = doctor(t), B = fig.B, k = fig.hip / 0.98;
    const br = Math.sin(t * T.breathHz * 6.283) * T.breathRad * d.breath;
    const s = d.stoop * T.stoopRad;
    rot('spine', s * 0.3); rot('chest', s * 0.35 + br); rot('upperChest', s * 0.35 + br);
    rot('neck', s * 0.15); rot('head', s * 0.2 - br);
    for (const [sd, sg] of [['L', 1], ['R', -1]]) { rot('shoulder' + sd, 0, 0, sg * (br * 1.5 + s * 0.12)); rot('upperArm' + sd, 0, sg * s * 0.9, 0); }
    // hunched, his arms hang close before him
    const hang = smooth((d.stoop - 0.4) / 0.5);
    if (hang > 0.01) for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      fig.chain(B['upperArm' + sd], qc, a); a.x -= sg * 0.04 * k; a.y -= 0.56 * k; a.z += 0.1 * k + Math.sin(t * 5 + sg) * 0.03 * Math.min(1, d.speed);
      fig.reachTo(sd, a, hang * 0.85, f.set(0, -1, 0.2).normalize(), n.set(-sg, 0, -0.3).normalize());
    }
    // the watch comes up out of the pocket and lies in his left palm
    fig.chain(B.upperChest, qc, c);
    const pocket = b.set(0.1 * k, -0.2 * k, 0.16 * k).applyQuaternion(qc).add(c);
    const w = smooth(d.hold * 2.5);
    if (w > 0.01) {
      const lift = smooth((d.hold - 0.25) / 0.75);
      a.set(0.04 * k, 0.04, 0.36 * k).applyQuaternion(qc).add(c);
      a.lerpVectors(pocket, a, lift); a.z += Math.sin(lift * Math.PI) * 0.06;
      fig.chain(B.head, qc, head); head.add(n.copy(fig.faceOff).applyQuaternion(qc));
      n.subVectors(head, a).normalize();
      f.set(-0.75, 0, 0.65).normalize(); f.addScaledVector(n, -f.dot(n)).normalize();
      fig.reachTo('L', a, w, f, n);
      // the other hand steadies it
      if (lift > 0.3) fig.reachTo('R', b.copy(a).add(c.set(-0.1 * k, -0.03, -0.03)), smooth((lift - 0.3) / 0.7) * 0.8, f.set(0.7, -0.2, 0.7).normalize(), n.set(0.6, 0.3, -0.5).normalize());
      // fingers curl round the case
      const bn = fig.bones, cu = 0.22 * w;
      bn[B.indexL].quaternion.setFromAxisAngle(c.set(0, 0, 1), -cu * 1.2); bn[B.index2L].quaternion.setFromAxisAngle(c, -cu * 1.5);
      bn[B.fingersL].quaternion.setFromAxisAngle(c, -cu * 1.4); bn[B.fingers2L].quaternion.setFromAxisAngle(c, -cu * 1.6);
      if (B.thumbL !== undefined) bn[B.thumbL].quaternion.setFromEuler(e.set(0.3 * w, 0.3 * w, -0.3 * w));
    }
  };
  const after = t => {
    const d = doctor(t);
    fig.root.updateMatrixWorld(true);
    fig.bone('head', head); live.head = [head.x, head.y, head.z];
    watch.visible = d.watch && d.show;
    if (watch.visible && !mounted) {
      fig.bone('handL', a);
      n.subVectors(head, a).normalize();
      watch.position.copy(a).addScaledVector(n, 0.01);
      m.lookAt(watch.position, b.copy(watch.position).sub(n), c.set(0, 1, 0));
      watch.quaternion.setFromRotationMatrix(m);
    }
  };

  const hook = () => {
    const r = stage.figs.get('schreber'), F = r?.fig;
    if (!F || F === fig) return;
    fig = F;
    if (!(F.bones && F.B && F.reachTo && F.chain && F.faceOff && F.B.indexL !== undefined)) { fig = null; return; }
    F.hero = true; // full detail, and posed every frame
    if (F.clip?.('nervous')) F.idleClip = 'nervous';
    // laid in the palm: fingers run along +X, the palm faces -Y and the thumb lies toward +Z
    if (F.gripPoint && F.bones[F.B.handL]) {
      F.gripPoint('handL', watch.position); watch.position.x -= 0.01; watch.position.z -= 0.012;
      // the crown points to the fingers and twelve o'clock toward the thumb
      m.makeBasis(a.set(1, 0, 0), b.set(0, 0, 1), c.set(0, -1, 0)); watch.quaternion.setFromRotationMatrix(m);
      watch.scale.setScalar(1 / (F.scale || 1));
      F.bones[F.B.handL].add(watch); mounted = true;
      D.end(() => watch.removeFromParent());
    }
    // posed between the figure's own motion and the swing of its coat
    const inner = typeof F.fingers === 'function';
    if (inner) { const fg = F.fingers.bind(F); F.fingers = (dt, fresh) => { fg(dt, fresh); if (g.reel) shape(g.reel.t); }; }
    const up = F.update.bind(F);
    F.update = (dt, s) => { up(dt, { ...s, tremble: 0.12, wind: 0.3 }); if (g.reel) { if (!inner) shape(g.reel.t); after(g.reel.t); } };
  };
  return {
    update() {
      hook();
      const r = stage.figs.get('schreber');
      if (!r?.fig?.root.visible) { watch.visible = false; live.head = null; }
      else if (!fig) { r.fig.bone?.('handL', a); watch.position.copy(a); watch.visible = !!g.reel && doctor(g.reel.t).watch; }
    },
  };
}

// Out of doors he wears a tan overcoat and a hat. The wardrobe has no such entry, so one is put together
// from its garments while the set loads. Should that fail he keeps his suit.
const OUTDOORS = 'schreber_outdoors';
export async function dress(ctx) {
  const r = ctx.stage.figs.get('schreber'), F = r?.fig, C = F?.cast, K = C?.kit;
  if (!T.on.coat || !K?.cast?.schreber || !C.load || !C.spawn || K.cast.schreber_coat) return;
  const base = K.cast.schreber, has = w => !!K.wearInfo?.[w];
  if (!has('m_overcoat') || !has('m_fedora') || !Array.isArray(base.wear)) return;
  try {
    K.cast[OUTDOORS] = { ...base, h: F.height, wear: [['m_overcoat', ['7c7050', 'a8a490', '3a2a24', '201a14', '4e4638', '34302a', '6a6048']], ...base.wear.slice(1), ['m_fedora', ['6a6044', '2a2418']]] };
    const a = await C.load(OUTDOORS, { hero: true });
    if (ctx.stage.figs.get('schreber') !== r || r.fig !== F) return;
    const N = C.spawn('schreber', a, { hero: true, imply: false });
    N.root.visible = F.root.visible; F.root.parent.add(N.root); F.dispose(); r.fig = N;
  } catch (e) { console.warn('act6: coat', e?.message || e); }
  finally { delete K.cast[OUTDOORS]; }
}
