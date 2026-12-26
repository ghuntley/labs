import { T, paint, boxMesh, Batch } from './gfx.js';
import { DECK, random, clamp, track, LAUNCH } from './physics.js';
import { BELLY, RADIUS, EDGE, HEAD, WALL, ENTRY, POCKET, pocketWidth } from './pins.js';

const up = new T.Vector3(0, 1, 0), axis = new T.Vector3();
function boards(scene) {
  const maple = paint(768, 3072, (c, w, h) => {
    const rand = random(91);
    for (let x = 0; x < w; x += 32) {
      for (let y = -rand() * 420; y < h; y += 420) {
        c.fillStyle = ['#eba45c', '#ffc678', '#efb969', '#ffd287', '#f9b760'][Math.floor(rand() * 5)];
        c.fillRect(x, y, 32, 421); c.fillStyle = '#8a412980'; c.fillRect(x, y, 1.5, 420); c.fillRect(x, y, 32, 1);
        for (let i = 0; i < 150; i++) {
          c.fillStyle = i % 2 ? '#893a1315' : '#ffffff2f';
          c.fillRect(x + 32 * rand(), y + rand() * 360, rand() * 2, 64 * rand());
        }
      }
    }
    const shine = c.createLinearGradient(0, 0, w, 0);
    for (const [u, color] of [[0, '#58230066'], [.2, '#ffffff70'], [.4, '#ffffff11'], [.78, '#ffffff77'], [1, '#73390077']]) shine.addColorStop(u, color);
    c.fillStyle = shine; c.fillRect(0, 0, w, h);
    c.fillStyle = '#522511';
    for (let i = -3; i <= 3; i++) {
      const x = w / 2 + i * 92;
      for (const y of [1170, 1690, 2250]) {
        c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      }
      const y = 950 + Math.abs(i) * 47;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - 18, y + 63); c.lineTo(x + 18, y + 63); c.fill();
    }
  });
  const center = (54 + WALL) / 2;
  boxMesh(scene, new T.PlaneGeometry(EDGE * 2, WALL - 54, 18, 80),
    new T.MeshPhongMaterial({ map: maple, color: 0xe0d6ce, shininess: 24, specular: 0x878383 }), 0, DECK, center).rotation.x = -Math.PI / 2;
  const wall = paint(1536, 768, (c, w, h) => {
    c.fillStyle = '#071334'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) {
      c.fillStyle = i % 2 ? '#102151' : '#132965'; c.fillRect(0, i * 28, w, 25);
    }
    c.save(); c.translate(w / 2, 0);
    c.font = 'italic 1000 196px sans-serif'; c.textAlign = 'center';
    c.shadowBlur = 28; c.shadowColor = '#008bff'; c.fillStyle = '#eafcff'; c.fillText('TENPIN', 0, 215);
    c.fillStyle = '#ffe01b'; c.shadowColor = '#ff7c00'; c.fillRect(-430, 244, 850, 9);
    c.restore();
    for (const side of [-1, 1]) {
      c.save(); c.translate(w / 2, 0); c.scale(side, 1);
      c.fillStyle = c.shadowColor = side > 0 ? '#00cfff' : '#ff4711'; c.shadowBlur = 17;
      for (let i = 0; i < 3; i++) {
        c.translate(60, 0); c.beginPath();
        for (const [x, y] of [[390, 148], [438, 81], [477, 81], [430, 148], [477, 215], [438, 215]]) c.lineTo(x, y);
        c.fill();
      }
      c.fillRect(540, 290, 10, 478); c.fillRect(564, 290, 4, 478); c.restore();
    }
  });
  boxMesh(scene, new T.PlaneGeometry(22, 11, 30, 15), new T.MeshBasicMaterial({ map: wall }), 0, DECK + 5.5, WALL);
  const truss = new Batch(scene);
  for (const x of [-11, 11]) {
    truss.add(x, 9, WALL + .45, 1.2, 19, 1.4, 0x13254d);
    truss.add(x, DECK + 5.5, WALL - .31, .28, 11, .34, x < 0 ? 0xff4508 : 0x0085ff);
  }
  truss.add(0, DECK + 11, WALL, 23.2, .46, 1.35, 0x15213b);
  for (let i = -9; i <= 9; i++) truss.add(i * 1.15, DECK + 11, WALL - .7, .96, .16, .1, 0xf4ffff);
  truss.finish();
}

function pinGeometry() {
  const profile = [[0, 0], [.44, 0], [.49, .035], [.53, .21], [.69, .61], [.8, 1.02], [RADIUS, BELLY],
    [.81, 1.8], [.73, 2.14], [.52, 2.62], [.39, 3.04], [.35, 3.42], [.36, 3.79], [.41, 4.07],
    [.54, 4.4], [.56, 4.62], [.52, 4.83], [.43, 5], [.28, 5.12], [.12, 5.17], [0, 5.18]];
  const geometry = new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y - BELLY)), 40);
  const { uv, position } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (position.getY(i) + BELLY) / 5.18);
  return geometry.rotateY(Math.PI);
}
function glaze(number) {
  const map = paint(512, 512, (c, w, h) => {
    c.fillStyle = '#fffefa'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f60826'; c.fillRect(0, 120, w, 22); c.fillRect(0, 157, w, 22);
    c.fillStyle = '#091e4e'; c.fillRect(0, h - 8, w, 8);
    c.textAlign = 'center'; c.font = 'bold 63px sans-serif'; c.fillText(number, w / 2, 362);
    c.lineWidth = 5; c.strokeStyle = '#ea0821'; c.beginPath(); c.arc(256, 340, 53, 0, 2 * Math.PI); c.stroke();
  });
  return new T.MeshPhongMaterial({ map, shininess: 65, color: 0xebe8e4, specular: 0xdaf3ff });
}
function target(scene, side) {
  const map = paint(256, 512, (c, w, h) => {
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = '#00ffac'; c.shadowColor = '#00ff9d'; c.shadowBlur = 24;
    c.lineWidth = 18; c.beginPath(); c.arc(128, 120, 94, 0, 2 * Math.PI); c.stroke(); c.stroke();
    c.strokeStyle = '#032d3c'; c.fillStyle = '#faff97'; c.font = 'bold 68px sans-serif'; c.textAlign = 'center';
    const label = side < 0 ? '1-2' : '1-3'; c.strokeText(label, 128, 141); c.fillText(label, 128, 141);
    for (let y = 255; y < h; y += 92) {
      c.beginPath(); c.moveTo(51, y + 52); c.lineTo(128, y); c.lineTo(205, y + 52);
      c.lineWidth = 34; c.strokeStyle = '#025460'; c.stroke(); c.lineWidth = 20; c.strokeStyle = '#54ffbc'; c.stroke();
    }
  });
  const plane = boxMesh(scene, new T.PlaneGeometry(1.63, 4.2, 4, 12),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), side * POCKET, DECK + .035, ENTRY - 1.07);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}
function instances(scene, count, options) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(options), count);
  mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
export class Deck {
  constructor(scene) {
    boards(scene);
    this.obj = new T.Object3D();
    const pin = pinGeometry(), shade = paint(128, 128, c => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#331a19d0'); g.addColorStop(.48, '#461d126b'); g.addColorStop(1, '#40201400');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    this.pins = Array.from({ length: 10 }, (_, i) => {
      const mesh = boxMesh(scene, pin, glaze(i + 1));
      const shadow = boxMesh(scene, new T.PlaneGeometry(2.9, 3.7), new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      return { mesh, shadow };
    });
    this.targets = [-1, 1].map(side => target(scene, side));
    this.streaks = instances(scene, 42, { transparent: true, depthWrite: false });
    this.bits = instances(scene, 210);
    for (let i = 0; i < this.bits.count; i++) {
      this.bits.setColorAt(i, new T.Color([0xffda05, 0x05ffbf, 0xff581b, 0x18aaff, 0xffffff, 0xff1077][i % 6]));
    }
  }
  burst(r, clock, own = true) {
    if (!own && this.dust?.own) return;
    const big = r.result?.mark === 'X' || r.result?.mark === '/';
    this.dust = { x: r.x, clock, big, own };
  }
  particles(clock) {
    const obj = this.obj, t = clock - (this.dust?.clock ?? -2);
    this.bits.visible = t >= 0 && t < 1.4;
    if (!this.bits.visible) return;
    const { x, big } = this.dust;
    this.bits.count = big ? 210 : 42;
    for (let i = 0; i < this.bits.count; i++) {
      const a = i * 7.31, v = 2 + i % 13;
      obj.position.set(x + t * Math.cos(a) * v, DECK + 1.3 + t * (5 + i % 11 - 10 * t), -HEAD - (i % 6) + t * Math.sin(a) * v);
      obj.scale.set(big ? .12 : .045, .029, .29); obj.rotation.set(a, 17 * t, a + t * 19);
      obj.updateMatrix(); this.bits.setMatrixAt(i, obj.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }
  gusts(r, clock) {
    const mesh = this.streaks, obj = this.obj;
    mesh.visible = ['plunge', 'lane', 'air'].includes(r.phase) && Math.abs(r.wind) > .38;
    if (!mesh.visible) return;
    mesh.material.opacity = clamp(Math.abs(r.wind) * .22, .08, .69);
    for (let i = 0; i < mesh.count; i++) {
      const ahead = 3 + i % 17, along = r.s + ahead;
      const p = along < LAUNCH ? track(along, r.tier) : { d: r.d + ahead, y: r.y };
      const progress = clock * Math.sign(r.wind) * .86 + i * .618;
      obj.position.set((progress - Math.floor(progress) - .5) * 23, p.y + 1 + i % 8 * .67, -p.d);
      obj.scale.set(.54 + Math.abs(r.wind) * .62, .019, .028); obj.rotation.set(0, -.08, .05);
      obj.updateMatrix(); mesh.setMatrixAt(i, obj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  update(r, clock, steady) {
    for (const { mesh, shadow } of this.pins) mesh.visible = shadow.visible = false;
    for (const p of r.pins) {
      const { mesh, shadow } = this.pins[p.id - 1];
      mesh.visible = shadow.visible = true;
      mesh.position.set(p.x, DECK + p.y, -p.d);
      axis.set(Math.sin(p.axis) * Math.sin(p.tilt), Math.cos(p.tilt), -Math.cos(p.axis) * Math.sin(p.tilt));
      mesh.quaternion.setFromUnitVectors(up, axis); mesh.rotateY(p.spin);
      shadow.position.set(p.x - .2, DECK + .012, -p.d - .2);
      shadow.material.opacity = clamp(1.38 - .28 * p.y);
    }
    for (const marker of this.targets) {
      marker.visible = !r.gutter && !r.slam && r.pins.length === 10;
      marker.scale.x = .66 + pocketWidth(r.tier, r.frame);
      marker.material.opacity = steady ? 1 : .91 + .09 * Math.sin(clock * 9);
    }
    if (steady) {
      this.streaks.visible = this.bits.visible = false;
      return;
    }
    this.gusts(r, clock); this.particles(clock);
  }
}
