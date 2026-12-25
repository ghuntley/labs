import { T, paint, boxMesh, Batch } from './gfx.js';
import { track, courses, WIDTH, WALL, BASE, DECK, LAUNCH, PUMP, random, clamp, BOX, ROWS, COLS, struck, boxPosition, target } from './physics.js';

function plywood() {
  const rand = random(105);
  return paint(1536, 1536, (c, w, h) => {
    for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) {
      const x = i * 192, y = j * h / 5;
      c.fillStyle = ['#f5f5f1', '#f5f6f7', '#f0f2f5', '#f8f8f7'][Math.floor(rand() * 4)];
      c.fillRect(x, y, 193, h / 5 + 1);
      c.fillStyle = '#73809899'; c.fillRect(x, y, 1.45, h / 5); c.fillRect(x, y, 192, 2.5);
      c.fillStyle = '#ffffff'; c.fillRect(x, y + 3, 192, 2);
      for (const dx of [7, 185]) for (let k = 0; k < 5; k++) {
        c.fillStyle = '#4153719e'; c.beginPath(); c.arc(x + dx, y + k * 73 + 9, 1.55, 0, 6.29); c.fill();
      }
    }
    for (let i = 0; i < 25500; i++) {
      c.fillStyle = i % 2 ? '#66717a0d' : '#9c82760a';
      c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, rand() ** 2 * 160);
    }
    for (let i = 0; i < 155; i++) {
      const x = w * (.5 + (rand() - .5) * (rand() * .8)), y = rand() * h;
      c.fillStyle = '#5c59600b'; c.fillRect(x, y, rand() * 19, rand() * 280);
      c.strokeStyle = '#25283718'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - rand() * 9, y + rand() * 113); c.stroke();
    }
    for (const left of [true, false]) {
      c.save(); if (!left) { c.translate(w, 0); c.scale(-1, 1); }
      c.fillStyle = left ? '#ff4812' : '#0764fa'; c.fillRect(15, 0, 104, h); c.fillRect(130, 0, 7, h);
      c.fillStyle = '#1a2349'; c.fillRect(0, 0, 14, h);
      for (let j = 0; j < 5; j++) {
        c.fillStyle = '#ffffffcc'; c.fillRect(16, j * h / 5, 23, 7);
        c.fillStyle = '#151f3f92'; c.fillRect(126, j * h / 5, 29, 3.5);
      }
      c.restore();
    }
  });
}
function branding() {
  return paint(1536, 128, (c, w, h) => {
    c.fillStyle = '#14214d'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#32478b'; c.fillRect(0, 0, w, 9);
    c.fillStyle = '#ffda09'; c.fillRect(0, 11, w, 3);
    c.font = 'italic 1000 71px sans-serif';
    c.fillStyle = '#ffffff'; c.fillText('MEGA', 55, 93); c.fillText('APEX', 830, 93);
    c.fillStyle = '#ffdf16'; c.fillText('DROP', 294, 93);
    c.font = 'italic bold 53px sans-serif'; c.fillStyle = '#ffffff'; c.fillText('MOTION', 1053, 91);
    c.transform(1, 0, -.42, 1, 0, 0);
    for (const start of [636, 1390]) for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? '#ffa21b' : '#ffe312'; c.fillRect(start + i * 31, 35, 18, 63);
    }
  });
}

// Tessellate in both directions: even the straightaways need enough vertices
// for the helmet lens. U runs across the sheet, V along the direction of travel.
function strip(group, tier, lo, hi, width, map, repeat, off = 0, wall = 0, center = 0) {
  const rows = Math.ceil((hi - lo) * 2), cols = wall ? 1 : 26;
  const pts = [], uv = [], ix = [];
  for (let i = 0; i <= rows; i++) {
    const s = lo + (hi - lo) * (i / rows), { y, d, a } = track(s, tier);
    for (let j = 0; j <= cols; j++) {
      const t = j / cols, up = off + wall * t;
      pts.push(center + (t - .5) * width, y + up * Math.cos(a), -d + up * Math.sin(a));
      if (wall) uv.push(-s / repeat * Math.sign(center), t);
      else uv.push(t, repeat ? s / repeat : i / rows);
      if (i * j) {
        const b = i * (cols + 1) + j;
        ix.push(b - cols - 2, b - cols - 1, b, b - cols - 2, b, b - 1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return boxMesh(group, g, new T.MeshBasicMaterial({ map, side: T.DoubleSide, transparent: off > .001, depthWrite: off <= .001 }));
}

function chevron(c, x, y, w, h, color) {
  c.fillStyle = color; c.beginPath();
  c.moveTo(x, y); c.lineTo(x + w / 2, y + h * .57); c.lineTo(x + w / 2, y + h);
  c.lineTo(x, y + h * .43); c.lineTo(x - w / 2, y + h); c.lineTo(x - w / 2, y + h * .57); c.fill();
}
export function ramp(scene) {
  const floor = plywood(), banner = branding();
  const deck = paint(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#003ccd'); g.addColorStop(.48, '#0774ff'); g.addColorStop(1, '#032d94');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fcfbff'; c.fillRect(0, 12, w, 21); c.fillRect(0, 49, w, 4);
    for (let i = 0; i < 22; i++) {
      c.fillStyle = '#ffffff88'; c.fillRect(7 + 48 * i, 2, 23, 6);
      c.fillStyle = '#04175b'; c.fillRect(i * 128, 0, 2, h);
    }
    for (const x of [33, 982]) { c.fillStyle = '#d2ebff'; c.fillRect(x, 0, 9, h); }
    for (const x of [166, 858]) for (const y of [78, 173, 268]) chevron(c, x, y, 113, 112, '#e8f8ff');
    for (const x of [72, 937]) { c.fillStyle = '#51acff'; c.fillRect(x, 0, 15, h); }
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.font = 'italic 1000 110px sans-serif'; c.fillText('DROP', 512, 200);
  });
  const marks = paint(1024, 1024, c => {
    for (const y of [60, 360, 660]) {
      chevron(c, 512, y, 790, 232, '#121e42'); chevron(c, 512, y + 22, 726, 187, '#ffdf00');
    }
  });
  const glass = paint(512, 1024, (c, w, h) => {
    c.fillStyle = '#194365'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 11; i++) for (let j = 0; j < 24; j++) {
      c.fillStyle = (i + j) % 3 ? '#417192' : '#6695aa'; c.fillRect(i * 47, j * 43, 43, 37);
    }
  });
  const group = new T.Group(); scene.add(group);
  return tier => {
    group.traverse(o => {
      if (!o.isMesh) return;
      if (!o.isInstancedMesh) { o.geometry.dispose(); o.material.dispose(); }
      else { o.material.dispose(); o.dispose(); }
    });
    group.clear();
    const { start, topD, height } = courses[tier];
    strip(group, tier, start - 6, LAUNCH, WIDTH, floor, 12);
    strip(group, tier, start - 2, start + 15, 6.85, deck, 0, .039);
    strip(group, tier, PUMP - 7, PUMP + 6, 8, marks, 0, .017);
    boxMesh(group, new T.BoxGeometry(25, height + 2.7, 23, 10, 28, 10), new T.MeshLambertMaterial({ map: glass }), 0, (height + 2.7) / 2, topD - 12.2);
    const frame = new Batch(group);
    for (const side of [-1, 1]) {
      strip(group, tier, -21, LAUNCH, 0, banner, 15, 0, 1.24, side * 5.99);
      for (let s = start; s < LAUNCH; s += 1.5) {
        const p = track(s, tier), q = track(s + 1.5, tier);
        frame.beam(side * 5.87, p.y - .25, p.d, side * 5.87, q.y - .25, q.d, .38, 0x393c53);
        if (s >= -21) frame.add(side * 6.06, p.y + .44, p.d - .44 * Math.sin(p.a), .13, 1.56, .14, 0x203265, p.a);
      }
      for (let s = start; s < LAUNCH; s += 6) {
        const p = track(s, tier);
        for (let y = p.y - .47; y > 0; y -= 3) frame.add(side * 5.44, y - 1.5, p.d - .3, .49, 3, .54, 0x394257);
        const q = track(Math.min(s + 6, LAUNCH), tier);
        frame.beam(side * 5.32, p.y - .56, p.d - .25, side * 5.32, Math.max(0, q.y - 9), q.d, .25, 0x9194a3);
      }
    }
    // Recessed landing mats make the launch gap readable from the lip.
    for (let i = 0; i < 11; i++) {
      frame.add(0, BASE - .08, WALL - 31 + i * 3, 15, .9, 2.94, i % 2 === 0 ? 0x203368 : 0x233b7d);
      for (const side of [-1, 1]) frame.add(7.65 * side, BASE + .18, WALL - 31 + i * 3, .52, 1.7, 3, i % 2 ? 0xff671b : 0x122153);
    }
    frame.add(0, DECK - 4.36, WALL + 7, 26, .7, 25, 0x445884);
    for (const x of [-11, 11]) {
      frame.add(x, 15, WALL + 4, 1.35, 30, 2, 0x17234d);
      frame.add(x, 17, WALL + 3, .63, 25, .22, 0xff5b21);
    }
    frame.add(0, 30, WALL + 4, 25, 2.4, 3, 0x17234d);
    frame.add(0, 31.35, WALL + 4, 25, .4, 3, 0xff5b21);
    boxMesh(group, new T.PlaneGeometry(24, 2, 12), new T.MeshBasicMaterial({ map: banner }), 0, 30, WALL + 2.4);
    frame.finish();
  };
}

function cartons(tier) {
  const mark = target(tier), tile = 96;
  return paint(COLS * tile, ROWS * tile, (c, w, h) => {
    const rand = random(75);
    for (let i = 0; i < COLS * ROWS; i++) {
      const x = i % COLS * tile, y = h - (Math.floor(i / COLS) + 1) * tile;
      c.fillStyle = ['#f0c18a', '#f8d29e', '#d99e66', '#e3b278'][Math.floor(rand() * 4)]; c.fillRect(x, y, tile, tile);
      c.fillStyle = '#ffeac96a'; c.fillRect(x + 38, y, 20, tile);
      c.fillStyle = '#7d491e5e'; c.fillRect(x + 47, y, 1, tile);
      c.strokeStyle = '#70421d'; c.lineWidth = 1.8; c.strokeRect(x, y, tile, tile);
      c.strokeStyle = '#fff2cf'; c.lineWidth = 1; c.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
      c.fillStyle = '#68462b'; c.font = 'bold 16px sans-serif'; c.fillText('↑↑', x + 6, y + 23);
      c.fillStyle = '#fff2d9'; c.fillRect(x + 66, y + 65, 22, 20);
      for (let k = 0; k < 8; k++) { c.fillStyle = '#403036'; c.fillRect(x + 68 + 2.4 * k, y + 68, 1 + rand(), 10); }
    }
    for (const [size, col] of [[3.75, '#f13a12'], [3.08, '#fffdf5'], [2.37, '#ff3410'], [1.7, '#fffdf5'], [1.23, '#ff3300'], [.44, '#ffde00']]) {
      c.fillStyle = col; c.globalAlpha = .91;
      c.beginPath(); c.arc(w / 2 + mark.x * tile / BOX, h - (mark.y - DECK + 4) * tile / BOX, size * tile / BOX, 0, Math.PI * 2); c.fill();
    }
  });
}

export class Wall {
  constructor(scene) {
    const count = COLS * ROWS;
    const geo = new T.BoxGeometry(1, 1, 1);
    const uv = [];
    this.obj = new T.Object3D();
    this.boxes = Array.from({ length: count }, (_, i) => {
      uv.push(i % COLS, Math.floor(i / COLS));
      return { ...boxPosition(i), z: -WALL - (i + Math.floor(i / COLS) % 2) % 3 * .21 };
    });
    geo.setAttribute('tile', new T.InstancedBufferAttribute(new Float32Array(uv), 2));
    const mat = new T.MeshLambertMaterial();
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 tile;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vMapUv = (tile + 0.012 + 0.976 * uv) / vec2(${COLS}.0, ${ROWS}.0);`);
    };
    mat.customProgramCacheKey = () => 'carton';
    this.mesh = new T.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 160);
    this.bits.frustumCulled = false;
    for (let i = 0; i < 160; i++) this.bits.setColorAt(i, new T.Color([0xffdf98, 0xc38245, 0xfff3de, 0xe39c53][i % 4]));
    scene.add(this.bits);
  }
  reset(tier) {
    if (tier !== this.tier) {
      this.mesh.material.map?.dispose();
      this.mesh.material.map = cartons(tier);
      this.tier = tier;
    }
    this.boxes.forEach((b, i) => {
      this.obj.position.set(b.x, b.y, b.z); this.obj.scale.setScalar(BOX * .984); this.obj.rotation.set(0, 0, 0);
      this.obj.updateMatrix(); this.mesh.setMatrixAt(i, this.obj.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.bits.visible = false;
    this.debris = [];
    this.dust = null;
    this.hit = false;
  }
  burst(r, clock, own) {
    if (own) this.hit = true;
    const rand = random(315 + r.run);
    const hits = struck(r.x, r.y, r.v);
    const falling = new Set();
    for (const i of hits) {
      for (let j = i + COLS; j < this.boxes.length && !hits.includes(j); j += COLS) falling.add(j);
    }
    for (const i of [...hits, ...falling]) {
      const { x, y, z } = this.boxes[i];
      const dx = x - r.x, dy = y - r.y, dist = Math.hypot(dx, dy), fall = falling.has(i);
      const impulse = fall ? 1 : r.v / (2.5 + dist);
      this.debris[i] = { x, y, z, vx: dx * impulse * .52 + (rand() - .5) * 8, vy: (dy * .45 + rand()) * impulse + 3,
        vz: fall ? 2 : (rand() - .74) * 2 * impulse, spin: rand() * 14 - 7, crush: clamp(1 - dist * .21) * .62,
        start: clock + Math.min(.44, dist * .013 + (fall ? .19 : 0)), own };
    }
    this.dust = { x: r.x, y: r.y, clock };
  }
  update(clock) {
    const obj = this.obj;
    this.debris.forEach((b, i) => {
      const t = clock - b.start;
      if (t < 0) return;
      const restore = !b.own && !this.hit && t >= 1.42;
      const u = restore ? 0 : t, floor = DECK - 3.45;
      const y = b.y + u * (b.vy - 10.5 * u);
      const bounce = Math.max(0, floor - y);
      obj.position.set(b.x + u * b.vx, Math.max(floor, y) + Math.abs(Math.sin(bounce * .28)) * Math.exp(-.11 * bounce), b.z + u * b.vz);
      obj.rotation.set(b.spin * u, b.vx * u, (b.vy + 1) * u);
      const squash = b.crush * clamp(u * 17);
      obj.scale.set(BOX * (.984 + squash * .18), BOX * (.984 - squash * .56), BOX * (.984 - squash));
      obj.updateMatrix(); this.mesh.setMatrixAt(i, obj.matrix);
      this.mesh.instanceMatrix.needsUpdate = true;
      if (restore) delete this.debris[i];
    });
    if (!this.dust) return;
    const t = clock - this.dust.clock;
    this.bits.visible = t >= 0 && t < 1.48;
    if (!this.bits.visible) return;
    for (let i = 0; i < 160; i++) {
      const a = i * 7.3, v = 6 + i % 19;
      obj.position.set(this.dust.x + t * Math.cos(a) * v, this.dust.y + t * (Math.sin(a) * v + 6 - 12 * t), -WALL + t * (i % 17 - 5));
      obj.scale.set(.11, .028, .28); obj.rotation.set(a, 17 * t, a + t * 19);
      obj.updateMatrix(); this.bits.setMatrixAt(i, obj.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }
}
