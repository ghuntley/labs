import { T, paint, boxMesh } from './gfx.js';
import { track, LAUNCH, clamp } from './physics.js';

export const colors = [0x167aff, 0xff4b11, 0x00dbbb, 0xed42b7, 0xffdc0d, 0x942aff, 0x70ef35, 0xff193c];
const dark = 0x101629, armor = 0x263146, trim = 0xfafcff;
const capsule = new T.SphereGeometry(1, 12, 8), cube = new T.BoxGeometry(1, 1, 1);
const joint = new T.Object3D(), up = new T.Vector3(0, 1, 0), dir = new T.Vector3();
const pigment = new T.Color();
export class Skater {
  constructor(scene, color) {
    this.root = new T.Group(); scene.add(this.root);
    this.parts = new T.InstancedMesh(capsule, new T.MeshPhongMaterial({ shininess: 43 }), 40);
    this.blocks = new T.InstancedMesh(cube, new T.MeshLambertMaterial(), 26);
    this.blocks.frustumCulled = this.parts.frustumCulled = false;
    this.root.add(this.parts, this.blocks);
    this.color = color;
  }
  pose(r, offset = 0) {
    const { parts, blocks, root, color } = this;
    root.visible = r.phase !== 'result' && r.slam < 1.48;
    if (!root.visible) return;
    parts.count = blocks.count = 0;
    function part(x, y, z, w, h, l, col, mesh = parts, axis) {
      joint.position.set(x, y, z); joint.scale.set(w, h, l);
      if (axis) joint.quaternion.setFromUnitVectors(up, axis);
      else joint.rotation.set(0, 0, 0);
      joint.updateMatrix(); mesh.setMatrixAt(mesh.count, joint.matrix);
      mesh.setColorAt(mesh.count++, pigment.set(col));
    }
    function bone(a, b, size, col) {
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const half = dir.length() / 2;
      part((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, size, half + .045, size, col, parts, dir.normalize());
    }
    const fly = r.phase === 'air' || r.phase === 'impact', grab = Math.sin(Math.PI * r.grab);
    const tuck = fly ? .42 + grab * .5 : r.tuck;
    const lift = .96 - tuck * .32, lean = r.lean * .24;
    // Deck, nose, tail, laminated edge, trucks and four urethane wheels.
    part(0, .12, 0, .29, .055, .96, color, blocks);
    part(0, .156, 0, .29, .018, .96, dark, blocks);
    for (const sign of [-1, 1]) {
      part(0, .146, sign * .475, .145, .043, .131, color);
      part(0, .089, sign * .39, .33, .05, .065, trim, blocks);
      for (const x of [-.16, .16]) part(x, .063, sign * .39, .043, .063, .063, 0xffb52f);
      const shoe = [0, .245, sign * .312], knee = [.16 + lean, lift * .55 + .15, sign * .22 - .11];
      part(...shoe, .32, .137, .14, dark, blocks);
      part(0, .192, shoe[2], .33, .047, .15, trim, blocks);
      bone(shoe, knee, .084, dark); bone(knee, [lean, lift, .11], .118, dark);
      part(...knee, .12, .127, .123, armor);
      part(knee[0] + .095, knee[1], knee[2], .05, .032, .15, color, blocks);
    }
    const neck = [lean, lift + .46 - tuck * .18, -.1 - .28 * tuck];
    bone([lean, lift - .09, .14], neck, .241, dark);
    part(lean, lift + .14, .12 - tuck * .09, .177, .222, .108, armor);
    for (let i = 0; i < 3; i++) part(lean, lift + .08 + .051 * i, .23 - tuck * .09, .192 - i * .04, .022, .025, color, blocks);
    for (const sign of [-1, 1]) {
      const shoulder = [sign * .21 + lean, neck[1] - .055, neck[2] + .07];
      const spread = fly ? .86 : .56 - .31 * tuck;
      const elbow = [sign * (.22 + spread * .41) + lean, neck[1] - .18 + (fly ? .2 : 0), neck[2] + .19];
      const hand = [sign * (.15 + spread) + lean, neck[1] - .42 + (fly ? .55 : 0) - sign * lean, neck[2] - .18 + sign * .12];
      if (sign === 1) {
        hand[0] += (.14 - hand[0]) * grab; hand[1] += (.18 - hand[1]) * grab;
        elbow[1] -= grab * .48; elbow[0] -= grab * .26;
      }
      bone(shoulder, elbow, .095, dark); bone(elbow, hand, .079, armor);
      part(...shoulder, .115, .119, .13, color); part(...hand, .08, .091, .104, dark);
      part(...elbow, .092, .092, .092, color);
    }
    const head = [neck[0], neck[1] + .185, neck[2] - .079];
    part(...head, .197, .203, .227, color);
    part(...head, .089, .207, .231, trim);
    part(...head, .053, .209, .234, color);
    part(head[0], head[1] - .019, head[2] - .083, .199, .12, .205, 0x080e1b);
    part(head[0], head[1] + .018, head[2] - .123, .179, .039, .175, 0x4eabbf);
    for (const m of [parts, blocks]) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    const centre = fly ? .83 : 0;
    const tumble = r.busted ? -1.38 : -.76 * Math.sin(Math.min(1, r.slam * 2) * Math.PI);
    root.rotation.set(r.a + r.flip * 2 * Math.PI + tumble, r.spin * 2 * Math.PI, -.14 * r.lean + .35 * grab, 'XYZ');
    root.position.set(r.x + offset, r.y + centre + (r.busted ? .21 : 0), -r.d);
    root.translateY(-centre);
  }
}

// A moving silhouette projected onto the curved plywood, not a flat blob on
// the ground. The head, cam, elbows, mitts and board follow the rider's tuck.
export function shadow(scene) {
  const maps = [0, 1].map(tuck => paint(256, 256, c => {
    c.strokeStyle = c.fillStyle = '#192e55'; c.lineCap = 'round';
    c.lineWidth = 55; c.beginPath(); c.moveTo(124, 82); c.lineTo(124, 162); c.stroke();
    c.beginPath(); c.arc(124, 54, 24, 0, 6.29); c.fill(); c.fillRect(119, 19, 11, 19);
    for (const dir of [-1, 1]) {
      c.lineWidth = 17; c.beginPath(); c.moveTo(124, 82); c.lineTo(124 + dir * (tuck ? 32 : 60), 78);
      c.lineTo(124 + dir * (tuck ? 34 : 79), 42 + dir * 7); c.stroke();
      c.lineWidth = 21; c.beginPath(); c.moveTo(124, 145); c.lineTo(124 + 19 * dir, 179); c.lineTo(124 + dir * 10, 207); c.stroke();
    }
    c.lineWidth = 16; c.beginPath(); c.moveTo(84, 213); c.lineTo(162, 213); c.stroke();
  }));
  const geo = new T.PlaneGeometry(1, 1, 5, 14);
  const m = new T.MeshBasicMaterial({ map: maps[0], transparent: true, depthWrite: false, opacity: .68, side: T.DoubleSide });
  const mesh = boxMesh(scene, geo, m);
  mesh.frustumCulled = false; mesh.renderOrder = 2;
  return r => {
    mesh.visible = r.phase === 'plunge' && r.s < LAUNCH - 1.2;
    if (!mesh.visible) return;
    m.map = maps[r.tuck > .46 ? 1 : 0];
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const v = uv.getY(i), s = r.s - 1.32 + v * (5.75 - r.tuck * 1.12);
      const { d, y, a } = track(s, r.tier);
      const x = clamp(r.x - v * (1.57 - .47 * r.lean) + (uv.getX(i) - .5) * 3.98, -5.94, 5.94);
      p.setXYZ(i, x, y + .059 * Math.cos(a), -d + .059 * Math.sin(a));
    }
    p.needsUpdate = true;
  };
}
