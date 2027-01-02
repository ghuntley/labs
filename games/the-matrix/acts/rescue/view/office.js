// The interrogation office, shared by gov-office and gov-air.
import { THREE, load, take, group, glass, canvasTex, rng, light, Puffs, Chips, Decals, shardGeo, rockGeo, cable, texture } from './kit.js';
import { OFFICE as O, bayPanes } from '../layout.js';

let screenTex = null;
function screens() {
  if (screenTex) return screenTex;
  const r = rng(12);
  screenTex = canvasTex(1024, 1024, (x) => {
    for (let i = 0; i < 4; i++) {
      x.save(); x.translate((i % 2) * 512, (i >> 1) * 512);
      x.fillStyle = '#021a14'; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = i === 1 ? '#50e0e0' : '#40f090'; x.lineWidth = 2;
      x.strokeRect(20, 20, 472, 472); x.font = '16px monospace';
      x.fillText(['NEURAL ACTIVITY', 'CORTEX SCAN', 'SERUM UPTAKE', 'ACCESS'][i], 36, 50);
      if (i === 0 || i === 3) for (let k = 0; k < 7; k++) { x.beginPath(); for (let t = 0; t <= 300; t += 4) x.lineTo(170 + t, 100 + k * 52 + Math.sin(t * 0.1 + k) * 8 * r() + (r() - 0.5) * 14); x.stroke(); x.fillRect(36, 94 + k * 52, 60 + r() * 60, 8); }
      if (i === 1) for (const cx of [140, 370]) { for (let k = 0; k < 500; k++) { const a = r() * 6.28, d = Math.sqrt(r()); x.globalAlpha = 0.3 + r() * 0.6; x.fillRect(cx + Math.cos(a) * d * 95, 220 + Math.sin(a) * d * 120, 5, 5); } x.globalAlpha = 1; }
      if (i === 1) for (let k = 0; k < 40; k++) { const h = r() * 80; x.fillRect(40 + k * 11, 470 - h, 7, h); }
      if (i === 2) { for (let k = 0; k < 12; k++) { x.globalAlpha = 0.25; x.fillRect(40, 80 + k * 32, 430, 1); } x.globalAlpha = 1; x.lineWidth = 4; x.beginPath(); for (let t = 0; t <= 420; t += 10) x.lineTo(45 + t, 420 - 300 / (1 + Math.exp(-(t - 200) / 50)) + r() * 10); x.stroke(); x.font = 'bold 54px monospace'; x.fillText('87%', 50, 140); }
      x.restore();
    }
  });
  screenTex.flipY = false; return screenTex;
}

// Falling sprinkler water: streaks spawned in cones under each head.
function sprinklerRain(heads, n) {
  const r = rng(4), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const h = heads[i % heads.length], an = r() * 6.283, d = Math.sqrt(r()) * 2.6, sp = 0.3 + r() * 0.8; const c = h[0] > O.x1, x = THREE.MathUtils.clamp(h[0] + Math.cos(an) * d, (c ? O.corr.x0 : O.x0) + 0.1, (c ? O.corr.x1 : O.x1) - 0.1), z = THREE.MathUtils.clamp(h[2] + Math.sin(an) * d, O.z0, (c ? O.corr.z1 : O.z1) - 0.1);
    a.set([x, h[1] - d * 0.2 - r() * 0.3, z, r()], i * 4); b.set([Math.cos(an) * sp, -2 - r() * 2, Math.sin(an) * sp, 0.5 + r() * 0.8], i * 4); }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 1 }, color: { value: new THREE.Color(0.75, 1.0, 0.98) } },
    vertexShader: `attribute vec4 a, b; uniform float t; varying vec2 vU; varying float vA;
      void main(){ float life = 0.85; float age = fract(t/life*0.9 + a.w)*life; vec3 v = b.xyz + vec3(0., -9.8*age, 0.);
        vec3 p = a.xyz + b.xyz*age + vec3(0., -4.9*age*age, 0.);
        vec4 mv = viewMatrix*modelMatrix*vec4(p,1.); vec3 vv = (viewMatrix*vec4(v,0.)).xyz; vec2 d = normalize(vv.xy+1e-4);
        float wd = max(0.006, -mv.z*0.0016); mv.xy += vec2(d.y,-d.x)*position.x*wd + d*position.y*0.22*b.w; vU = uv; vA = step(0., p.y)*smoothstep(0.3,1.2,-mv.z);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: 'uniform vec3 color; uniform float k; varying vec2 vU; varying float vA; void main(){ gl_FragColor = vec4(color, sin(vU.y*3.14)*0.2*vA*k); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noAO = true; return mesh;
}

export async function buildOffice(ctx, o = {}) {
  const { R, root, q } = ctx; let G = ctx.g;
  const M = await load(R, 'office'), grp = new THREE.Group(); root.add(grp);
  // private materials so wetness and mood can change them
  const mats = new Map();
  const clone = ob => ob.traverse(c => { if (!c.isMesh) return; let m = mats.get(c.material); if (!m) { m = c.material.clone(); m.userData.base = { r: m.roughness, c: m.color.clone() }; mats.set(c.material, m); if (m.name === 'tx_screens') m.map = screens(); } c.material = m; });
  for (const n of ['static', 'floor', 'cove']) { const p = M.parts[n]; clone(p); grp.add(p); }
  let cv = null; M.parts.cove?.traverse(c => { if (c.isMesh) cv = c.material = c.material.clone(); });
  const part = n => { const p = take(M, n); clone(p); return p; };
  const props = {};
  props.chair = part('chair'); props.chair2 = part('chair'); props.tray = part('tray');
  const hinge = group(part('door')); hinge.position.set(0, 0, -O.door.w / 2); props.door = group(hinge);

  // electrode leads from the trolley to the prisoner
  const leads = new THREE.Group(); props.leads = leads; leads.userData.fixed = true;
  const cuffs = part('cuffs'); cuffs.position.set(0, 0.55, 0.3); leads.add(cuffs);
  for (let i = 0; i < 4; i++) {
    const c = cable(24, 0.004, i === 3 ? 0x6a2420 : 0x9a9c90, 4), s = i % 2 ? 1 : -1;
    const a = new THREE.Vector3(O.cart.x + 0.25, 0.45 + i * 0.02, O.cart.z + i * 0.04), b = new THREE.Vector3(s * 0.09, 1.2 - (i >> 1) * 0.1, -0.13);
    const cur = new THREE.CatmullRomCurve3([a, new THREE.Vector3(-1.3, 0.15, 0.45 + i * 0.04), new THREE.Vector3(-1.0, 0.02, 0.1 + i * 0.04), new THREE.Vector3(-0.5, 0.02, -0.3 - i * 0.03), new THREE.Vector3(s * 0.1 - 0.1, 0.45, -0.45), b], false, 'centripetal');
    c.userData.points.forEach((p, k) => { p.copy(cur.getPoint(k / 24)); p.y = Math.max(0.01, p.y); }); c.userData.commit(); leads.add(c);
  }

  // glazing
  const gm = glass({ opacity: o.outside ? 0.3 : 0.16, color: 0x88a8a0 });
  const panes = bayPanes(), B = O.bay, ph = B.top - B.sill;
  const shardMat = new THREE.MeshStandardMaterial({ color: 0x90b8b0, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.35, side: 2, depthWrite: false });
  const r = rng(21);
  panes.forEach((p, i) => {
    const g = new THREE.Group(), pane = new THREE.Mesh(new THREE.PlaneGeometry(p.w - 0.04, ph), gm); pane.position.y = ph / 2; pane.renderOrder = 2; g.add(pane);
    // jagged remains
    const pos = [], w = p.w / 2 - 0.03;
    // irregular teeth, longest in the corners
    const edge = (ax, ay, bx, by, nx, ny, n, big) => {
      let t = 0, prev = 0.02;
      const P = (t, l) => [ax + (bx - ax) * t + nx * l, ay + (by - ay) * t + ny * l, 0];
      while (t < 1) {
        const t1 = Math.min(1, t + (0.3 + r() * 1.4) / n), corner = Math.max(0, 1 - Math.min(t1, 1 - t1) * 5);
        const l = r() < 0.3 ? 0.01 : (0.02 + r() ** 3 * 0.25 + corner * r() * 0.35) * big;
        pos.push(...P(t, 0), ...P(t1, 0), ...P(t1, l), ...P(t, 0), ...P(t1, l), ...P(t, prev)); t = t1; prev = r() < 0.5 ? l : l * 0.3;
      }
    };
    edge(-w, 0, w, 0, 0, 1, 12, 1.3); edge(-w, ph, w, ph, 0, -1, 10, 1); edge(-w, 0, -w, ph, 1, 0, 22, 0.6); edge(w, 0, w, ph, -1, 0, 22, 0.6);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.computeVertexNormals();
    const rem = new THREE.Mesh(sg, shardMat); rem.visible = false; g.add(rem);
    g.userData = { pane, rem, i }; props['pane' + i] = g;
  });
  const shards = new Chips(shardGeo(), new THREE.MeshStandardMaterial({ color: 0x60807a, roughness: 0.15, metalness: 0.6, side: 2, transparent: true, opacity: 0.6 }), Math.round(500 * Math.max(0.3, q.debris)), { floor: 0.005 });
  const bits = new Chips(rockGeo(3), new THREE.MeshStandardMaterial({ color: 0x8a948c, roughness: 0.9, flatShading: true }), 200, { floor: 0 });
  const dust = new Puffs(160, { drag: 1.5, grav: -0.05 }), sparks = new Puffs(120, { kind: 'glow', add: true, grav: 9, drag: 0.5, stretch: 0.08 });
  grp.add(shards.mesh, bits.mesh, dust.mesh, sparks.mesh);
  const decals = await Decals.make(R, 260); grp.add(decals.mesh);
  const holes = await Decals.make(R, 40, { color: 0x909890 }); grp.add(holes.mesh);

  // precomputed damage layout, revealed progressively
  const dmg = [];
  for (let i = 0; i < 220; i++) {
    const k = r(), y = 0.4 + r() * 2.3, s = 0.07 + r() * 0.12, cell = r() < 0.7 ? 4 + (i % 2) : 14;
    if (k < 0.45) dmg.push([cell, [(r() - 0.5) * 9, Math.max(y, 1.0), O.z1 - 0.005], [0, 0, -1], s]);
    else if (k < 0.7) dmg.push([cell, [O.x0 + 0.005, y, -5.8 + r() * 8.8], [1, 0, 0], s]);
    else if (k < 0.92) dmg.push([cell, [O.x1 - 0.005, y, -5.8 + r() * 6.2], [-1, 0, 0], s]);
    else dmg.push([cell, [O.desk.x + 0.5, 0.2 + r() * 0.5, O.desk.z + (r() - 0.5) * 2], [1, 0, 0], s * 0.6]);
  }
  // cluster them into sweeps
  const order = dmg.map((d, i) => [Math.sin(d[1][0] * 0.9 + d[1][2]) + r() * 0.8, i]).sort((a, b) => a[0] - b[0]).map(a => dmg[a[1]]);
  let shown = 0, holesShown = 0;
  const setDamage = v => {
    const n = Math.floor(v * order.length);
    if (n < shown) { decals.clear(); bits.clear(); shown = 0; }
    for (; shown < n; shown++) { const d = order[shown]; decals.add(d[0], d[1], d[2], d[0] === 14 ? d[3] * 2.5 : d[3], shown); if (shown % 3 === 0) bits.add([d[1][0] + d[2][0] * (0.2 + r() * 1.2), 0.02, d[1][2] + d[2][2] * (0.2 + r() * 1.2)], [0, 0, 0], 0.02 + r() * 0.05, { rest: true }); }
  };
  const setHoles = v => {
    const n = Math.floor(v * 24); if (n < holesShown) { holes.clear(); holesShown = 0; }
    const hr = rng(99); for (let i = 0; i < n; i++) { const z = -0.5 - (i / 24) * 5 + hr() * 0.6, y = 0.9 + hr() * 1.0; if (i >= holesShown) { holes.add(i % 3 ? 4 : 14, [O.x1 - 0.008, y, z], [-1, 0, 0], i % 3 ? 0.22 : 0.6, i); if (i % 2) holes.add(5, [O.x0 + 0.008, y, z], [1, 0, 0], 0.16, i); } }
    holesShown = n;
  };

  // water on the floor
  const wn = (await texture(R, 'water_n', false)).clone(); wn.needsUpdate = true; wn.repeat.set(3, 3);
  const shape = new THREE.Shape([[O.x0, O.z1], [O.x1, O.z1], [O.x1, O.z0], [B.x, O.z0], [B.fx, B.z], [-B.fx, B.z], [-B.x, O.z0], [O.x0, O.z0]].map(([x, z]) => new THREE.Vector2(x, -z)));
  const wg = new THREE.ShapeGeometry(shape); wg.rotateX(-Math.PI / 2);
  const uv = wg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 9, uv.getY(i) / 9);
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x0c1c1c, roughness: 0.16, metalness: 0.3, normalMap: wn, normalScale: new THREE.Vector2(0.15, 0.15), transparent: true, opacity: 0.6, depthWrite: false, envMapIntensity: 0.5 }));
  if (o.env) water.material.envMap = o.env;
  water.position.y = 0.012; water.visible = false; water.renderOrder = 1; grp.add(water);
  const heads = O.sprinklers.map(([x, z]) => [x, (x > O.x1 ? O.corr.h : O.h + 0.12) - 0.06, z]);
  const rain = sprinklerRain(o.outside ? heads.slice(0, 4) : heads, Math.round((o.outside ? 2200 : 4000) * Math.max(0.25, q.particles))); rain.visible = false; grp.add(rain);

  // lights
  const L = {};
  if (o.lights !== false) {
    L.win = light(R, grp, { type: 'spot', pos: [0, 2.6, -6.8], target: [0, 0.6, 1], color: 0xd0e8e8, intensity: 30, range: 16, angle: 1.0, shadow: q.detail > 1 });
    L.cove = light(R, grp, { pos: [0, 2.6, -1.4], color: 0xd0f0e0, intensity: 6, range: 10 });
    L.key = light(R, grp, { type: 'spot', pos: [3.2, 2.9, -2.2], target: [0, 1.1, -0.5], color: 0xe8f4e8, intensity: 14, range: 9, angle: 0.5 });
    if (q.lights > 3) {
      L.bar = light(R, grp, { pos: [O.credenza.x, 1.5, 2.4], color: 0xffe8c8, intensity: 4, range: 5 });
      L.l1 = light(R, grp, { pos: [-3.7, 1.9, -5.1], color: 0xffe8c8, intensity: 3, range: 4.5 });
      L.l2 = light(R, grp, { pos: [3.7, 1.9, -5.1], color: 0xffe8c8, intensity: 3, range: 4.5 });
    }
    if (q.lights > 6 || (o.outside && q.lights > 4)) { L.c1 = light(R, grp, { pos: [6, 2.6, -1], color: 0xd8f0ff, intensity: 6, range: 8 }); L.c2 = light(R, grp, { pos: [6, 2.6, 7], color: 0xd8f0ff, intensity: 6, range: 8 }); }
  }
  // soft bloom around the cove
  const coveGlow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (x, w) => { x.filter = 'blur(6px)'; x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(12, 12, w - 24, w - 24); }), color: new THREE.Color(0.5, 0.62, 0.56), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  coveGlow.rotation.x = Math.PI / 2; coveGlow.position.set(0, O.cove - 0.01, -1.4); grp.add(coveGlow);

  let wetNow = -1, moodNow = -1;
  const dry = new THREE.Color(0xd0f0e0), teal = new THREE.Color(0x50d8d0), tmp = new THREE.Color();
  function apply(wet, mood) {
    if (wet === wetNow && mood === moodNow) return; wetNow = wet; moodNow = mood;
    for (const m of mats.values()) {
      if (!m.isMeshStandardMaterial) continue;
      const b = m.userData.base; m.roughness = b.r + (Math.min(b.r, 0.3) - b.r) * wet; m.color.copy(b.c).multiplyScalar(1 - 0.35 * wet);
      if (wet > 0) m.color.lerp(tmp.setRGB(0.5, 0.9, 0.9).multiply(b.c), 0.5 * wet);
    }
    water.visible = rain.visible = wet > 0.01; water.material.opacity = 0.65 * wet; rain.material.uniforms.k.value = wet;
    tmp.copy(dry).lerp(teal, wet);
    L.win?.set(1 - mood * 0.55); L.cove?.set((1 - mood * 0.7) * (1 + wet * 0.5)); L.cove?.color(tmp); L.key?.set(1 + mood * 1.2); L.key?.color(tmp.clone().lerp(new THREE.Color(0xffffff), 0.4));
    L.win?.color(new THREE.Color(0xd8ecf0).lerp(teal, wet * 0.7));
    for (const k of ['bar', 'l1', 'l2']) L[k]?.set(1 - mood * 0.6);
    if (cv) cv.color.setScalar(2.2 * (1 - mood * 0.7)).lerp(new THREE.Color(0.6, 2.2, 2.2), wet);
    coveGlow.material.color.setRGB(0.35, 0.45, 0.4).multiplyScalar(1 - mood * 0.7).lerp(new THREE.Color(0.15, 0.6, 0.6), wet);
    o.onMood?.(mood, wet);
  }

  const st = id => G.props.get(id)?.state || 0;
  const api = {
    group: grp, props, lights: L, dust, sparks,
    onProp(pr, obj) { if (pr.id === 'door') hinge.rotation.y = -pr.state * 1.6; },
    onBreak(pr, obj, how) {
      if (pr.kind !== 'pane') return false;
      const { pane, rem, i } = obj.userData; pane.visible = false; rem.visible = true;
      const p = panes[i], n = Math.round(60 * Math.max(0.3, q.debris));
      if (how) {
        for (let k = 0; k < n; k++) { const u = (r() - 0.5) * p.w; shards.add([p.x + Math.cos(p.yaw) * u, B.sill + r() * ph, p.z - Math.sin(p.yaw) * u], [(r() - 0.5) * 3, r() * 2, 1 + r() * 6], 0.02 + r() * 0.07, { flat: true }); }
        dust.burst([p.x, 1.5, p.z + 0.5], 6, { dir: [0, 0, 1], speed: 2, size: 1, color: 0x9ab8b0, alpha: 0.25, life: 2 });
        sparks.burst([p.x, 1.5, p.z], 14, { dir: [0, 0.2, 1], speed: 5, size: 0.03, grow: 1, color: new THREE.Color(1.5, 2, 2), life: 0.8, radius: 1.5 });
      } else for (let k = 0; k < n; k++) shards.add([p.x * 0.9 + (r() - 0.5) * 1.5, 0.02, p.z + 0.2 + r() * r() * 4], [0, 0, 0], 0.02 + r() * 0.06, { rest: true });
      return true;
    },
    onRestore(pr, obj) { if (pr.kind === 'pane') { obj.userData.pane.visible = true; obj.userData.rem.visible = false; shards.clear(); } },
    update(dt, rdt, g) {
      G = g;
      hinge.rotation.y = -st('door') * 1.6;
      apply(Math.round(st('wet') * 20) / 20, Math.round(st('mood') * 20) / 20);
      setDamage(st('damage')); setHoles(st('holes'));
      rain.material.uniforms.t.value += dt; wn.offset.x += dt * 0.05; wn.offset.y += dt * 0.08;
      shards.update(dt); bits.update(dt); dust.update(dt); sparks.update(dt);
    },
    impact(p) {
      if (!p.pos || Math.abs(p.pos[0]) > 5 || p.pos[2] < -8 || p.pos[2] > 4) return;
      const n = p.normal || [0, 0, -1];
      if (p.surface === 'metal') sparks.burst(p.pos, 6, { dir: n, speed: 4, size: 0.025, grow: 1, color: new THREE.Color(3, 2, 1), life: 0.5 });
      else { dust.burst(p.pos, 1, { dir: n, speed: 1.2, size: 0.35, color: 0x8aa098, alpha: 0.35, life: 1.4 }); if (r() < 0.5) bits.burst(p.pos, 2, { dir: n, speed: 2.5, size: 0.03 }); }
    },
    dispose() { dust.dispose(); sparks.dispose(); for (const m of mats.values()) m.dispose(); },
  };
  return api;
}
