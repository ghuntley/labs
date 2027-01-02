// Custom drawing for the relapse montage. Everything here runs only inside g.gfx().
import { halo } from '../../play/base.js';
import { asset } from '../../core/rev.js';
import { dispose } from '../leith/kit.js';
import { painted } from './fx.js';

const rng = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Shifts the light baked into a room while a scene runs. st: { k, tint: [r, g, b], exp, sat }.
// `fill` lifts the people in the room without lifting the room itself, and `rim` edges them.
export function dimmer(g, st) {
  return g.gfx(kit => {
    const { G, view } = kit, b0 = G.uBake.value.clone(), l0 = G.uBake2.value.clone(), e0 = view.grade.exp ?? 1, s0 = view.grade.sat ?? 1;
    let A = null, f0, r0, k0, gone = false;
    if (st.fill || st.rim) import('../../cast/actor.js').then(({ actorLight }) => { if (gone) return; A = actorLight; f0 = A.uFill.value.clone(); r0 = A.uRim.value.clone(); k0 = A.uFillK.value; });
    return {
      update() {
        const k = st.k ?? 1, t = st.tint || [1, 1, 1];
        G.uBake.value.setRGB(b0.r * k * t[0], b0.g * k * t[1], b0.b * k * t[2]); G.uBake2.value.setRGB(l0.r * k * t[0], l0.g * k * t[1], l0.b * k * t[2]);
        view.grade.exp = e0 * (st.exp ?? 1); view.grade.sat = s0 * (st.sat ?? 1);
        if (A) { const f = st.fill || [0, 0, 0], r = st.rim || [0, 0, 0]; A.uFill.value.setRGB(f0.r + f[0], f0.g + f[1], f0.b + f[2]); A.uRim.value.setRGB(r0.r + r[0], r0.g + r[1], r0.b + r[2]); A.uFillK.value = k0 * (st.fillK ?? 1); }
      },
      dispose() { gone = true; G.uBake.value.copy(b0); G.uBake2.value.copy(l0); view.grade.exp = e0; view.grade.sat = s0; if (A) { A.uFill.value.copy(f0); A.uRim.value.copy(r0); A.uFillK.value = k0; } },
    };
  });
}

// Three oranges kept in the air in front of someone. st.on.
export function juggle(g, who, st) {
  return g.gfx(kit => {
    const { THREE } = kit, geo = new THREE.SphereGeometry(0.045, 12, 8), mat = kit.mat({ color: 0xf08010, roughness: 0.5 });
    const balls = [0, 1, 2].map(() => kit.add(new THREE.Mesh(geo, mat))); let t = 0;
    return { update(dt) {
      t += dt; const p = g.who(who), fx = Math.sin(p.ry), fz = Math.cos(p.ry);
      balls.forEach((b, i) => {
        b.visible = !!st.on && !p.hidden; if (!b.visible) return;
        const u = (t * 0.9 + i / 3) % 1, k = u < 0.5 ? u * 2 : 2 - u * 2, s = (k - 0.5) * 0.45, y = 1.15 + 4 * k * (1 - k) * 0.75;
        b.position.set(p.x + fx * 0.4 + fz * s, p.y + y, p.z + fz * 0.4 - fx * s);
      });
    }, dispose: () => dispose(kit) };
  });
}

// A bar gripped across the right fist, its +Y running out past the thumb. It rides on the hand bone itself,
// so it stays in the fist whatever the arm is doing. st: { off, tilt, slide }.
export function fist(g, who, prop, st = {}) {
  return g.gfx(kit => {
    const { THREE } = kit, m = kit.prop(prop, false); let on = null;
    // in the T-pose the right fingers run along -X, the palm faces -Y and the thumb points +Z
    const d = new THREE.Vector3(-1, 0, 0), n = new THREE.Vector3(0, -1, 0), a = new THREE.Vector3(0, 0, 1).lerp(d, st.tilt ?? 0.15).normalize();
    const z = d.clone().addScaledVector(a, -d.dot(a)).normalize(), x = new THREE.Vector3().crossVectors(a, z);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, a, z));
    m.position.copy(d).multiplyScalar(0.1).addScaledVector(n, 0.026).addScaledVector(a, st.slide ?? 0.14);
    m.removeFromParent();
    return { update() {
      const f = kit.figure(who); if (!f?.hold) return;
      if (on !== f) { on = f; f.bones.find(b => b.name === 'handR').add(m); }
      m.visible = !st.off; f.clasp = st.off ? 0 : 1.5;
    }, dispose() { m.removeFromParent(); if (on) on.clasp = 0; } };
  });
}

// Chips of ice and frozen meat knocked loose by a blow. They skitter across the table and stay there.
// Call st.hit(x, y, z, n).
export function chips(g, st, { floor = 0, box = null, under = 0 } = {}) {
  const q = []; st.hit = (x, y, z, n = 14, k = 1) => { q.push([x, y, z, n, k]); };
  return g.gfx(kit => {
    const { THREE } = kit, max = kit.q.mat < 2 ? 60 : 120, R = rng(17);
    const geo = new THREE.TetrahedronGeometry(1, 0); geo.scale(1.3, 0.5, 0.8);
    const mesh = kit.add(new THREE.InstancedMesh(geo, kit.mat({ color: 0xffffff, roughness: 0.25 }), max)); mesh.frustumCulled = false; mesh.count = 0;
    const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    const bits = []; let next = 0;
    const pal = [0xb8ccda, 0xd0dce4, 0x9fb4c4, 0x6a1c22, 0x8a2a2c, 0xc8b0a0];
    return { update(dt) {
      while (q.length) {
        const [x, y, z, n, k] = q.shift();
        for (let i = 0; i < n; i++) {
          const a = R() * 6.283, s = (0.5 + R() * 1.3) * k, j = next++ % max;
          bits[j] = { x: x + Math.cos(a) * 0.05, y, z: z + Math.sin(a) * 0.04, vx: Math.cos(a) * s, vy: (0.8 + R() * 1.6) * k, vz: Math.sin(a) * s, r: 0.004 + R() * R() * 0.011, rx: R() * 6, ry: R() * 6, sp: 10 + R() * 15, still: false };
          mesh.setColorAt(j, C.set(pal[Math.floor(R() * pal.length)]));
        }
        mesh.count = Math.min(next, max); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      bits.forEach((b, i) => {
        if (!b.still) {
          b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sp * dt; b.ry += b.sp * 0.7 * dt;
          const top = !box || b.x > box[0] && b.x < box[2] && b.z > box[1] && b.z < box[3] ? floor : under;
          if (b.y < top + b.r * 0.4 && b.vy < 0) {
            b.y = top + b.r * 0.4;
            if (b.vy < -1) { b.vy *= -0.3; b.vx *= 0.5; b.vz *= 0.5; } else { b.still = true; b.rx = 0; }
          }
        }
        mesh.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.rx, b.ry, 0)), S.setScalar(b.r)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }, dispose: () => { mesh.dispose(); dispose(kit); } };
  });
}

// Tenements, parked cars and oncoming traffic going by the windows of a cab that faces -Z.
export const STREET = ['n_street', 'n_street2', 'hatch', 'hatch2', 'saloon', 'estate', 'saloon2', 'hatch3', 'whitevan'];
export function street(g, { speed = 8, left = -8, right = 12, ground = -0.42, light = 0.55, sweep = 0.35 } = {}) {
  const st = { speed, z: 0 }, L = g.light([-2, 2.4, -3], '#c8d4e8', sweep, 7);
  g.every(dt => { st.z += st.speed * dt; const u = (st.z % 20) / 20; L.p = [-2.2, 2.4, -5 + u * 10]; L.i = sweep * (0.4 + 0.6 * Math.sin(u * Math.PI) ** 2); });
  g.gfx(kit => {
    const { THREE } = kit, made = new Map(), LEN = 40, N = kit.q.mat < 2 ? 3 : 4, span = LEN * N, R = rng(5);
    // outside the cabin there is no baked light, so these carry their own daylight
    const day = o => { o.traverse(c => {
      if (!c.isMesh || !c.geometry.attributes.bake) return;
      c.castShadow = false; c.receiveShadow = false;
      let geo = made.get(c.geometry);
      if (!geo) {
        geo = new THREE.BufferGeometry(); for (const k in c.geometry.attributes) geo.setAttribute(k, c.geometry.attributes[k]); geo.setIndex(c.geometry.index);
        const B = c.geometry.attributes.bake, Nn = c.geometry.attributes.normal, a = new Float32Array(B.count * 4);
        for (let i = 0; i < B.count; i++) { const ao = B.getX(i); a[i * 4] = ao; a[i * 4 + 1] = Math.max(0.01, Math.min(1, light * ao * (0.72 + 0.28 * Nn.getY(i) + 0.1 * Nn.getZ(i)))); a[i * 4 + 3] = B.getW(i); }
        geo.setAttribute('bake', new THREE.BufferAttribute(a, 4)); geo.computeBoundingSphere(); made.set(c.geometry, geo);
      }
      c.geometry = geo;
    }); return o; };
    const items = [], add = (name, x, y, z, ry, v = 1) => { const o = day(kit.prop(name, false)); o.position.set(x, y, z); o.rotation.y = ry; items.push({ o, z, v }); return o; };
    for (let i = 0; i < N; i++) {
      const z = i * LEN;
      add(i % 2 ? 'n_street2' : 'n_street', left, ground + 0.14, z, Math.PI / 2);
      add(i % 2 ? 'n_street' : 'n_street2', right, ground + 0.14, z + 13, -Math.PI / 2);
      const cars = STREET.slice(2);
      for (let k = 0; k < 4; k++) if (R() < 0.75) add(cars[Math.floor(R() * cars.length)], left + 4.4, ground, z + k * 10 + R() * 3, Math.PI);
      for (let k = 0; k < 3; k++) if (R() < 0.7) add(cars[Math.floor(R() * cars.length)], right - 4.4, ground, z + k * 13 + R() * 4, 0);
      if (i % 2 === 0) add(cars[(i * 3 + 1) % cars.length], 3.4, ground, z + 7, 0, 2.1);
    }
    // lane markings
    const dash = new THREE.PlaneGeometry(0.12, 3).rotateX(-Math.PI / 2), dm = new THREE.MeshBasicMaterial({ color: 0x8a8a84 });
    for (let i = 0; i < span / 9; i++) { const o = kit.add(new THREE.Mesh(dash, dm)); o.position.set(1.7, ground + 0.01, 0); items.push({ o, z: i * 9, v: 1 }); }
    return { update() { for (const it of items) it.o.position.z = (((it.z + st.z * it.v) % span) + span) % span - span / 2; },
      dispose() { for (const geo of made.values()) geo.dispose(); dash.dispose(); dm.dispose(); } };
  });
  return st;
}

// A car alarm: four amber lamps and their glow. st.on.
export function hazards(g, car, { w = 0.72, l = 1.95, y = 0.68 } = {}) {
  const L = g.light([car.x, 1.2, car.z], '#ff9020', 0, 7); let t = 0, was = false, n = 0;
  const beat = () => st.on && (t % 0.8) < 0.4, st = { on: false };
  g.every(dt => { t += dt; const b = beat(); L.i = b ? 1.6 : 0; if (b && !was) { if (n % 4 === 0) g.sfx('alarm', n ? 0.3 : 0.5); n++; } was = b; });
  g.gfx(kit => {
    const fx = Math.sin(car.ry), fz = Math.cos(car.ry);
    const H = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => { const h = halo(kit, [3, 1.3, 0.2], 0.9); h.position.set(car.x + fx * l * b + fz * w * a, y, car.z + fz * l * b - fx * w * a); return h; });
    return { update() { const b = beat(); if (kit.view.flashK < 0.5) for (const h of H) h.material.uniforms.uC.value.set(1.2, 0.5, 0.08); for (const h of H) h.visible = b || !!st.on && kit.view.flashK < 0.5; }, dispose: () => dispose(kit) };
  });
  return st;
}

// Coloured daylight from leaded glass lying across the floor.
export function glassLight(g, list) {
  return g.gfx(kit => {
    const { THREE } = kit;
    for (const { x, z, w, d, c, skew = 0.3 } of list) {
      const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + (P.getZ(i) / d + 0.5) * skew);
      const m = kit.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(...c) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform vec3 uC; varying vec2 vUv; void main(){ vec2 u=vUv; vec2 b=abs(fract(u*vec2(2.,3.))-.5); float bars=1.-smoothstep(.42,.5,max(b.x,b.y));
          vec2 q=vec2(u.x+u.y*.8,u.x-u.y*.8)*9.; vec2 e=abs(fract(q)-.5); float lead=1.-.35*smoothstep(.4,.5,max(e.x,e.y));
          float edge=smoothstep(0.,.12,u.x)*smoothstep(1.,.88,u.x)*smoothstep(0.,.25,u.y)*smoothstep(1.,.9,u.y); gl_FragColor=vec4(uC*bars*lead*edge,1.); }` })));
      m.position.set(x, 0.03, z); m.renderOrder = 3;
    }
    return { dispose: () => dispose(kit) };
  });
}

// Bunting and flyers for the first day of the Festival.
export function festival(g, lines, flyers = []) {
  return g.gfx(kit => {
    const { THREE } = kit, R = rng(8), pos = [], col = [], pal = [[0.8, 0.1, 0.1], [0.9, 0.7, 0.1], [0.1, 0.3, 0.8], [0.1, 0.6, 0.3], [0.9, 0.9, 0.85], [0.8, 0.3, 0.6]];
    for (const [a, b, sag = 0.3] of lines) {
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.floor(len / 0.28), at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
      for (let i = 0; i < n; i++) {
        const p = at(i / n), q = at((i + 0.85) / n), c = pal[i % pal.length];
        pos.push(...p, ...q, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.3, (p[2] + q[2]) / 2); col.push(...c, ...c, ...c);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    kit.add(new THREE.Mesh(geo, kit.mat({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })));
    const shows = [['HAMLET', 'ON ICE', '#f0d020', '#111'], ['FREE', 'COMEDY', '#e03060', '#fff'], ['MIME', 'HOUR', '#30a0d0', '#fff'], ['THE', 'FRINGE', '#111', '#f0d020'], ['SOLD', 'OUT', '#f4f0e0', '#c01818']];
    flyers.forEach((f, i) => {
      const [A, B, bg, fg] = shows[i % shows.length];
      const s = painted(kit, { w: 0.42, h: 0.58, ...f }, (c, W, H) => {
        c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `900 ${H * 0.15}px "Arial Black", Arial`; c.fillText(A, W / 2, H * 0.25, W * 0.9); c.fillText(B, W / 2, H * 0.45, W * 0.9);
        c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? H * 0.06 : H * 0.14, a = k * Math.PI / 5 - Math.PI / 2; c.lineTo(W / 2 + Math.cos(a) * r, H * 0.72 + Math.sin(a) * r); } c.fill();
        c.fillRect(W * 0.15, H * 0.9, W * 0.7, H * 0.03);
      }, { px: 128, lit: true });
      s.mesh.rotateZ((R() - 0.5) * 0.16);
    });
    return { dispose: () => dispose(kit) };
  });
}

// A ledger of everything taken, chalked up line by line. st.n is how many lines show.
// at.hand names a mask of the same rows handwritten in chalk (art/north/rooms.py), laid out as below.
export function ledger(g, at, rows, st) {
  return g.gfx(kit => {
    const s = kit.screen(at.w, at.h, 1024), c = s.ctx, W = s.canvas.width, H = s.canvas.height;
    s.mesh.position.set(at.x, at.y, at.z); s.mesh.rotation.y = at.ry || 0;
    s.mesh.material.dispose();
    const m = s.mesh.material = kit.mat({ map: s.tex, transparent: true, depthWrite: false, roughness: 0.95, ...(kit.q.mat ? { emissive: 0xffffff, emissiveMap: s.tex, emissiveIntensity: at.gain ?? 0.15 } : {}) });
    m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; s.mesh.renderOrder = 2;
    // the ground the chalk is written on, and the tooth that breaks up every stroke
    const layer = () => { const k = document.createElement('canvas'); k.width = W; k.height = H; return [k, k.getContext('2d')]; };
    const [ground, gc] = layer(), [ink, ic] = layer(), [tooth, tc] = layer(), R = rng(4);
    for (let i = 0; i < 90; i++) {
      const x = W * (0.1 + R() * 0.8), y = H * (0.1 + R() * 0.8), r = 90 + R() * 120, gr = gc.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(14,30,24,.5)'); gr.addColorStop(1, 'rgba(14,30,24,0)'); gc.fillStyle = gr; gc.fillRect(x - r, y - r, r * 2, r * 2);
    }
    gc.fillStyle = 'rgb(16,34,27)'; gc.fillRect(0, 0, W, H);
    gc.globalCompositeOperation = 'destination-in';
    const fade = (x0, y0, x1, y1, e) => { const gr = gc.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(e * 0.4, 'rgba(0,0,0,.4)'); gr.addColorStop(e, '#000'); gr.addColorStop(1 - e, '#000'); gr.addColorStop(1 - e * 0.4, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); gc.fillStyle = gr; gc.fillRect(0, 0, W, H); };
    fade(0, 0, W, 0, 0.03); fade(0, 0, 0, H, 0.14); gc.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 60; i++) { gc.strokeStyle = `rgba(220,230,220,${0.01 + R() * 0.025})`; gc.lineWidth = 20 + R() * 50; gc.lineCap = 'round'; const x = W * (0.1 + R() * 0.7), y = H * (0.1 + R() * 0.8); gc.beginPath(); gc.moveTo(x, y); gc.quadraticCurveTo(x + 80, y - 40 + R() * 80, x + 60 + R() * 160, y + (R() - 0.5) * 60); gc.stroke(); }
    const im = tc.createImageData(W, H);
    for (let i = 0; i < W * H; i++) im.data[i * 4 + 3] = R() < 0.45 ? R() * 200 : 0;
    tc.putImageData(im, 0, 0);
    const hand = px => `${px}px "Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive`;
    const write = (t, x, y, px, align, max) => {
      ic.font = hand(px); ic.textAlign = align; ic.textBaseline = 'middle';
      for (let k = 0; k < 3; k++) { ic.fillStyle = `rgba(232,232,222,${0.45 - k * 0.1})`; ic.fillText(t, x + k * 1.3, y + (k % 2) * 1.2, max); }
    };
    const rule = (x0, y0, x1, y1) => { ic.strokeStyle = 'rgba(232,232,222,.7)'; ic.lineWidth = 5; ic.lineCap = 'round'; ic.beginPath(); ic.moveTo(x0, y0); ic.quadraticCurveTo((x0 + x1) / 2, y0 + 6, x1, y1); ic.stroke(); };
    let shown = -1, chalk = null, gone = false;
    if (at.hand) {
      const img = new Image();
      img.onload = () => {
        if (gone) return;
        const [k, kc] = layer(); kc.drawImage(img, 0, 0, W, H); const d = kc.getImageData(0, 0, W, H), q = d.data;
        for (let i = 0; i < q.length; i += 4) { q[i + 3] = q[i] * 0.92; q[i] = 232; q[i + 1] = 232; q[i + 2] = 222; }
        kc.putImageData(d, 0, 0); chalk = k; shown = -1;
      };
      img.src = asset(`tex/${at.hand}.webp`);
    }
    const draw = n => {
      if (chalk) {
        const y = Math.round(H * (0.29 + (n - 0.5) * (0.64 / rows.length)));
        c.clearRect(0, 0, W, H); c.drawImage(ground, 0, 0); c.drawImage(chalk, 0, 0, W, y, 0, 0, W, y);
        s.tex.needsUpdate = true; return;
      }
      const J = rng(9); ic.globalCompositeOperation = 'source-over'; ic.clearRect(0, 0, W, H);
      write('Takings', W * 0.1, H * 0.13, H * 0.1, 'left', W * 0.6); rule(W * 0.1, H * 0.2, W * 0.5, H * 0.195);
      rows.forEach(([what, price], i) => {
        const x = W * 0.11 + J() * 10, y = H * (0.29 + i * (0.64 / rows.length)), j = (J() - 0.5) * 6, a = (J() - 0.5) * 0.04;
        if (i >= n) return;
        ic.save(); ic.translate(x, y + j); ic.rotate(a); write(what, 0, 0, H * 0.068, 'left', W * 0.58); write(price, W * 0.78, 0, H * 0.068, 'right', W * 0.18); ic.restore();
      });
      ic.globalCompositeOperation = 'destination-out'; ic.drawImage(tooth, 0, 0);
      c.clearRect(0, 0, W, H); c.drawImage(ground, 0, 0); c.drawImage(ink, 0, 0);
      s.tex.needsUpdate = true;
    };
    return { update() { if (st.n !== shown) { shown = st.n; draw(shown); } }, dispose: () => { gone = true; dispose(kit); } };
  });
}

// A thin line of light under a shut door. st.k.
export function underDoor(g, { x, z, w, ry }, st) {
  return g.gfx(kit => {
    const { THREE } = kit, grp = kit.add(new THREE.Group()); grp.position.set(x, 0, z); grp.rotation.y = ry;
    const u = { uK: { value: 0 }, uT: kit.G.uTime };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, 1.4).rotateX(-Math.PI / 2).translate(0, 0.025, 0.7), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uK, uT; varying vec2 vUv; void main(){ float d=1.-vUv.y; float x=abs(vUv.x-.5)*2./(.66+d*.34); float sh=.75+.25*smoothstep(.1,.4,abs(vUv.x-.5-sin(uT*.4)*.2));
        gl_FragColor=vec4(vec3(.4,.5,.7)*pow(1.-d,3.5)*(1.-smoothstep(.5,1.,x))*sh*uK*.6,1.); }` }));
    m.renderOrder = 3; grp.add(m);
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.018).translate(0, 0.012, 0.03), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); grp.add(slit);
    return { update() { u.uK.value = st.k; slit.material.color.setRGB(0.5 * st.k, 0.6 * st.k, 0.8 * st.k); }, dispose: () => dispose(kit) };
  });
}

// Something held in one hand or between two, with a point on it (`st.at`) that cameras can find.
export function inHand(g, who, prop, st, { bone = 'handR', off = [0, 0, 0], s = 1, ry = 0, rx = 0, rz = 0, along = 0.1 } = {}) {
  st.at = { x: 0, y: 1, z: 0 };
  const guess = () => { const p = g.who(who); if (st.seen || !p) return; const fx = Math.sin(p.ry), fz = Math.cos(p.ry); Object.assign(st.at, { x: p.x + fx * 0.5, y: p.y + (/sit|recline/.test(p.anim) ? 0.9 : 1.2), z: p.z + fz * 0.5 }); };
  g.every(guess); guess();
  return g.gfx(kit => {
    const { THREE } = kit, v = new THREE.Vector3(), w = new THREE.Vector3(), m = kit.prop(prop, false); m.scale.setScalar(s);
    const tip = (f, b, o) => { f.bonePos(b, o); f.bonePos('fingers' + b.slice(4), w); return o.addScaledVector(w.sub(o).normalize(), along); };
    const v2 = new THREE.Vector3();
    return { update() {
      const f = kit.figure(who), p = g.who(who); m.visible = !!f?.bonePos && !p.hidden && !st.off; if (!m.visible) return;
      if (Array.isArray(bone)) tip(f, bone[0], v).lerp(tip(f, bone[1], v2), 0.5); else tip(f, bone, v);
      const a = p.ry, c = Math.cos(a), n = Math.sin(a), [x, y, z] = off;
      m.position.set(v.x + x * c + z * n, v.y + y, v.z - x * n + z * c); m.rotation.set(rx, a + ry, rz, 'YXZ');
      Object.assign(st.at, { x: m.position.x, y: m.position.y, z: m.position.z }); st.seen = true;
    } };
  });
}

// The open pages of a visitor's passport, lying on the `n_passport` prop.
export function passport(g, P) {
  return g.gfx(kit => {
    const s = painted(kit, { x: 0, y: 0, z: 0, w: 0.25, h: 0.088 }, (c, W, H, R) => {
      const half = W / 2;
      c.fillStyle = '#dfe6e4'; c.fillRect(0, 0, W, H);
      // guilloche
      c.lineWidth = 1.2;
      for (let k = 0; k < 26; k++) { c.strokeStyle = k % 2 ? 'rgba(70,110,170,.22)' : 'rgba(190,80,90,.18)'; c.beginPath(); for (let x = 0; x <= W; x += 6) c.lineTo(x, H * (k / 25) + Math.sin(x * 0.03 + k * 0.7) * 9 + Math.sin(x * 0.011 + k) * 12); c.stroke(); }
      const sh = c.createLinearGradient(half - 40, 0, half + 40, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.5, 'rgba(0,0,0,.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = sh; c.fillRect(half - 40, 0, 80, H);
      // left page: stamps from the trip
      const stamp = (x, y, r, col, a, b, rot, round) => {
        c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = c.fillStyle = col; c.globalAlpha = 0.75; c.lineWidth = 5;
        if (round) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r - 10, 0, 7); c.stroke(); } else { c.strokeRect(-r * 1.2, -r * 0.7, r * 2.4, r * 1.4); }
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${r * 0.34}px Arial`; c.fillText(a, 0, -r * 0.2, r * 1.6); c.font = `${r * 0.28}px "Courier New", monospace`; c.fillText(b, 0, r * 0.25, r * 1.6); c.restore();
      };
      stamp(half * 0.3, H * 0.33, 70, '#5a2a8a', 'ARRIVED', '12 AUG', -0.2, false);
      stamp(half * 0.68, H * 0.62, 78, '#1a5a8a', 'HEATHROW', '09 AUG', 0.25, true);
      stamp(half * 0.27, H * 0.76, 48, '#a02a2a', 'PARIS', '02 AUG', 0.1, true);
      // right page: the bearer
      c.fillStyle = '#1c2c5a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold ${H * 0.075}px Georgia, serif`; c.fillText('PASSPORT', half * 1.5, H * 0.08);
      const px = half + 24, py = H * 0.16, pw = H * 0.46, ph = H * 0.58;
      c.save(); c.beginPath(); c.rect(px, py, pw, ph); c.clip();
      c.fillStyle = '#b8c8d8'; c.fillRect(px, py, pw, ph);
      const cx = px + pw / 2, cy = py + ph * 0.45, E = (x, y, a, b, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(cx + x * pw, cy + y * pw, a * pw, b * pw, 0, 0, 7); c.fill(); };
      E(0, 0.78, 0.55, 0.35, '#c01e1e'); E(0, 0.62, 0.16, 0.14, '#3a6ab0'); E(0, 0.36, 0.11, 0.14, '#d8a888');
      E(0, 0, 0.24, 0.31, '#e8bc9c');
      for (let i = 0; i < 26; i++) { const a = Math.PI * (1 + i / 25); E(Math.cos(a) * 0.23, Math.sin(a) * 0.28 - 0.03 + (R() - 0.5) * 0.04, 0.08, 0.07, i % 2 ? '#d8a040' : '#c88a30'); }
      E(-0.09, -0.02, 0.025, 0.02, '#3a2a20'); E(0.09, -0.02, 0.025, 0.02, '#3a2a20');
      c.strokeStyle = '#6a4a2a'; c.lineWidth = 3; for (const k of [-1, 1]) { c.beginPath(); c.arc(cx + k * 0.1 * pw, cy - 0.02 * pw, 0.075 * pw, 0, 7); c.stroke(); }
      c.beginPath(); c.moveTo(cx - 0.025 * pw, cy - 0.03 * pw); c.lineTo(cx + 0.025 * pw, cy - 0.03 * pw); c.stroke();
      c.strokeStyle = '#8a4a3a'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy + 0.1 * pw, 0.1 * pw, 0.3, Math.PI - 0.3); c.stroke();
      c.restore();
      const rows = [['Surname', 'MILLER'], ['Given names', 'KEVIN'], ['Place of birth', 'OHIO, U.S.A.']];
      rows.forEach(([k, v], i) => { const x = px + pw + 18, y = py + 14 + i * H * 0.2; c.textAlign = 'left'; c.fillStyle = '#4a5a7a'; c.font = `${H * 0.045}px Arial`; c.fillText(k, x, y); c.fillStyle = '#111'; c.font = `bold ${H * (i === 2 ? 0.085 : 0.07)}px "Courier New", monospace`; c.fillText(v, x, y + H * 0.08, W - x - 12); });
      c.fillStyle = '#222'; c.textAlign = 'left'; c.font = `${H * 0.06}px "Courier New", monospace`;
      c.fillText('P<USAMILLER<<KEVIN<<<<<<<<<<<<<<<<', half + 20, H * 0.84, half - 40); c.fillText('0482917366USA7104125M9903012<<<<<<', half + 20, H * 0.93, half - 40);
    }, { px: 1024, gain: 0.75 });
    s.mesh.rotation.order = 'YXZ';
    const o = new kit.THREE.Object3D(), v = new kit.THREE.Vector3();
    return { update() {
      s.mesh.visible = !P.hidden && !!g.props[P.id]; if (!s.mesh.visible) return;
      o.position.set(P.x, P.y, P.z); o.rotation.set(P.rx, P.ry, P.rz, 'YXZ'); o.scale.setScalar(P.s); o.updateMatrixWorld(true);
      s.mesh.position.copy(o.localToWorld(v.set(0, 0.0125, 0))); s.mesh.quaternion.copy(o.quaternion); s.mesh.rotateX(-Math.PI / 2); s.mesh.scale.setScalar(P.s);
    }, dispose: () => dispose(kit) };
  });
}
