// The lobby coming apart: cratered cladding, fields of broken stone and brass, and the dust that hangs
// in the air afterwards. Everything persistent follows prop state, so it survives cuts and cold starts.
import { THREE, load, take, batch, rng, Chips, Decals, Puffs, cached, canvasTex, surface, bare, rich, damp, texture } from './kit.js';
import { LOBBY as L } from '../layout.js';
import { TUNE as T } from '../tuning.js';
import { SCAR, stageOf, facing, worn, scars, wallScars, floorField, footField } from '../ruin.js';

// A flake of stone: a squat, uneven wedge.
export function flakeGeo(seed = 5) {
  const r = rng(seed), g = new THREE.OctahedronGeometry(1, 0), p = g.attributes.position, m = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    if (!m.has(k)) m.set(k, [p.getX(i) * r.range(0.8, 1.4) + r.range(-0.2, 0.2), p.getY(i) * r.range(0.35, 0.6), p.getZ(i) * r.range(0.6, 1.1) + r.range(-0.2, 0.2)]);
    p.setXYZ(i, ...m.get(k));
  }
  g.computeVertexNormals(); return g;
}

// Wisps of dust: soft fractal cloud with no hard body.
const wisp = () => cached('wisp', () => canvasTex(256, 256, (x, n) => {
  const r = rng(12), im = x.createImageData(n, n), oct = [4, 8, 16, 32].map(k => ({ k, v: Float32Array.from({ length: (k + 1) * (k + 1) }, () => r()) }));
  const at = (o, u, v) => { const fx = u * o.k, fy = v * o.k, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, w = o.k + 1, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = o.v;
    return (q[j * w + i] * (1 - s) + q[j * w + i + 1] * s) * (1 - t) + (q[(j + 1) * w + i] * (1 - s) + q[(j + 1) * w + i + 1] * s) * t; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n, v = j / n; let f = 0, amp = 0.5;
    for (const o of oct) { f += at(o, u, v) * amp; amp *= 0.5; }
    const d = Math.hypot(u - 0.5, v - 0.5) * 2, e = Math.max(0, 1 - d * d);
    const o = (j * n + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255;
    im.data[o + 3] = 255 * Math.min(1, Math.max(0, (f - 0.25) * 2.2) * e * e);
  }
  x.putImageData(im, 0, 0);
}));

// Fine grit hanging and slowly settling around the lens.
function motes(n, box) {
  const r = rng(21), g = new THREE.BufferGeometry(), a = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) a[i] = r() * box;
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 0 }, box: { value: box }, px: { value: 500 }, color: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `uniform float t, box, px; varying float vA;
      void main(){ float s = fract(position.x*13.7+position.z*7.1);
        vec3 p = position + vec3(sin(t*0.3+s*40.)*0.3 + t*0.08, -t*(0.05+0.12*s), cos(t*0.25+s*30.)*0.3);
        p = cameraPosition + mod(p - cameraPosition + box*0.5, box) - box*0.5;
        vec4 mv = viewMatrix*vec4(p,1.); float d = -mv.z;
        vA = smoothstep(0.4,1.2,d)*(1.-smoothstep(box*0.3,box*0.5,d))*step(0.,p.y)*step(p.y,5.)*(0.4+0.6*s);
        gl_PointSize = clamp(px*(0.006+0.012*s*s)/max(d,0.3), 1., 9.); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: 'uniform vec3 color; uniform float k; varying float vA; void main(){ float d = length(gl_PointCoord-0.5)*2.; gl_FragColor = vec4(color, (1.-smoothstep(0.3,1.,d))*vA*k); }',
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; pts.userData.noAO = true; pts.userData.noReflect = true;
  return pts;
}

// A bank of lit, billowing dust placed behind the subject of one staged shot: a few layered cards that
// face the lens and slowly churn. Driven by the `cloud` prop: state is its strength, data {size, glow, spread}.
async function cloud(R) {
  const map = await texture(R, 'billow_c', false, true), n = 9, r = rng(8);
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
  const c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) c.set([r.range(-1, 1), r.range(-0.8, 0.8), r.range(-1, 1), i], i * 4);
  g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, at: { value: new THREE.Vector3() }, size: { value: 3 }, spread: { value: new THREE.Vector3(1, 1, 1) }, k: { value: 0 }, t: { value: 0 }, color: { value: new THREE.Color() }, lean: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 c; uniform vec3 at, spread, lean; varying float vL; uniform float size, t; varying vec2 vU; varying vec2 vC; varying float vA;
      void main(){ float i = c.w, s = size*(0.7+0.5*fract(i*0.618));
        vec3 p = at + c.xyz*spread*size*0.5 + vec3(sin(t*0.2+i)*0.15, t*0.03, cos(t*0.17+i*2.)*0.15);
        vL = clamp(1. + dot(c.xyz, lean), 0., 2.);
        vec4 mv = viewMatrix*vec4(p,1.);
        float a = (fract(i*0.37)-0.5)*0.8 + sin(t*0.1+i)*0.08; vec2 q = mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;
        mv.xy += q*s; vU = uv;
        float cell = mod(i,4.); vC = vec2(mod(cell,2.), floor(cell/2.))*0.5;
        vA = smoothstep(s*0.3, s*1.0, -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float k, t; varying vec2 vU; varying vec2 vC; varying float vA; varying float vL;
      void main(){ vec2 u = vec2(vU.x, 1.-vU.y);
        float w = texture2D(map, vC + 0.25 + (u-0.5)*0.3 + vec2(t*0.01, 0.)).b;
        vec3 s = texture2D(map, vC + clamp(u + (w-0.5)*0.06, 0.01, 0.99)*0.5).rgb;
        gl_FragColor = vec4(color*(0.12+1.1*s.r*s.r)*vL, min(1., s.g*1.15)*k*vA*min(1., vL));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; mesh.userData.noAO = true; mesh.userData.noReflect = true;
  return mesh;
}

export async function ruin(ctx, o = {}) {
  const { R, root, q, g, V } = ctx, M = await load(R, 'ruin');
  const full = !bare(R), hi = rich(R), sfx = hi ? '' : 'lo', D = Math.max(0.25, q.debris), r = rng(31);
  const real = !!o.real, newer = typeof V.fx?.craters === 'function';
  const group = new THREE.Group(); group.name = 'ruin'; root.add(group);

  // ---- cladding
  const skins = [], batches = [];
  const build = (kind, names, slot) => {
    const list = Object.entries(g.setDef.props).filter(([, p]) => p.kind === kind);
    const parts = s => Object.fromEntries(names.map(n => [n, take(M, n + s)]));
    const slots = list.map(([id, p], i) => slot(p, i, id));
    const B = batch(parts(sfx), slots, { cast: false, coarse: hi ? parts('lo') : null, mirror: hi && !!q.refl });
    group.add(B.group); batches.push(B);
    list.forEach(([id, p], i) => { B.set(i, names[0]); skins.push({ B, i, k: 0, kind, id, pos: p.pos, yaw: slots[i].yaw, v: i % 2 ? 'b' : 'a', marks: scars(id, kind, p.pos, slots[i].yaw), shown: 0 }); });
    return B;
  };
  build('pillar', ['skin0', 'skin1a', 'skin1b', 'skin2a', 'skin2b', 'skirt1a', 'skirt1b', 'skirt2a', 'skirt2b'], (p, i) => ({ pos: p.pos, yaw: facing(p.pos[0], i >> 1) }));
  build('panel', ['panel0', 'panel1', 'panel2'], p => ({ pos: p.pos, yaw: p.yaw, dz: 0.07 }));

  // ---- what lies on the floor
  const field = floorField(hi ? 1 : D * 0.6), walls = wallScars(hi ? 90 : 50);
  const drifts = field.filter(f => f.kind === 'drift');
  const DR = batch(Object.fromEntries([0, 1, 2].map(k => ['d' + k, take(M, `drift${k}${sfx}`)])), drifts.map(f => ({ pos: [f.x, 0, f.z], yaw: f.rot })), { cast: false });
  drifts.forEach((f, i) => { f.i = i; }); group.add(DR.group);

  const stone = await surface(R, 'rubble', { color: 0xd8dad2, pom: null }); stone.flatShading = true;
  const chips = new Chips(flakeGeo(5), stone, Math.round(1400 * D));
  const bg = q.detail < 2 ? new THREE.BoxGeometry(0.03, 0.011, 0.011) : new THREE.CylinderGeometry(0.0055, 0.006, 0.032, 6, 1, false).rotateZ(Math.PI / 2);
  const brass = new Chips(bg, new THREE.MeshStandardMaterial({ color: 0xc89a50, roughness: 0.3, metalness: 1 }), Math.round(2200 * D), { bounce: 0.4 });
  const marks = await Decals.make(R, 520, { color: 0xd8dcd6 }, 'ruin'), floor = await Decals.make(R, 300, {}, 'ruin');
  group.add(chips.mesh, brass.mesh, marks.mesh, floor.mesh);
  for (const m of [chips.mesh, brass.mesh, marks.mesh, floor.mesh, DR.group, batches[1].group]) m.userData.noReflect = true;

  // ---- dust in the air
  const P = Math.max(0.3, q.particles);
  const dust = new Puffs(Math.round(220 * P), { drag: 1.6, grav: -0.04 }); dust.mat.uniforms.map.value = wisp();
  const grit = new Puffs(Math.round(500 * P), { kind: 'glow', drag: 0.6, grav: 5, gain: 3 });
  const air = motes(Math.round(900 * P), 12);
  const bank = await cloud(R); let bankT = 0, bankKey = '';
  group.add(dust.mesh, grit.mesh, air, bank);
  for (const m of [dust.mesh, grit.mesh]) m.userData.noReflect = true;
  const tone = new THREE.Color(0.8, 0.95, 0.95), pale = new THREE.Color(1.6, 1.7, 1.65);
  const vols = full && R.addVolume ? [
    { d: T.lobbyHaze, v: R.addVolume({ type: 'fog', box: [-8.5, -1.5, -24, 8.5, 5, 9], density: 0, color: '#c4d4d4', noise: 0.75, noiseScale: 0.35, soft: 0.35, falloff: 0.55, lit: 0.6, wind: [0.12, 0.02, 0.2], emit: '#9fb4b4', emitK: T.lobbyHazeGlow, intensity: 0 }) },
    { d: T.lobbyHaze * 0.7, v: R.addVolume({ type: 'fog', box: [-2.5, -1, -38, 2.5, 4.2, -22], density: 0, color: '#c4d4d4', noise: 0.7, soft: 0.4, falloff: 0.4, lit: 0.6, emit: '#9fb4b4', emitK: T.lobbyHazeGlow, intensity: 0 }) },
  ].filter(v => v.v) : [];
  // Banks of thicker dust beside the worst-hit pillars.
  const banks = [];
  if (full && R.addVolume && q.detail >= 2) for (let i = 0; i < (hi ? 4 : 2); i++) {
    const v = R.addVolume({ type: 'sphere', pos: [0, 1.5, 0], radius: 3.2, density: 0, color: '#c8d8d8', noise: 0.8, noiseScale: 0.8, soft: 1, lit: 0.8, wind: [0.1, 0.05, 0.15], emit: '#a8bcbc', emitK: T.lobbyHazeGlow * 1.3, intensity: 0 });
    if (v) banks.push({ v, k: 0, want: 0, id: null });
  }

  const lay = (f, y = 0.004) => floor.add(f.cell, [f.x, y, f.z], [0, 1, 0], f.size, f.rot);
  // Once the cladding is carved open, flat marks would hang in the air over the holes.
  const keeps = (m, k) => k < 2 || (!m.front && m.p[1] > 2.3) || m.p[1] < 0.75;
  const mark = m => marks.add(m.cell, m.p, m.n, m.size, m.rot, m.aspect || 1);
  let laid = 0, walled = 0, level = 0, hazeNow = 0, live = false, stir = 0;

  function burst(p, d, s = 1, quiet = false) {
    const n = Math.round((6 + 10 * s) * D) + 2;
    chips.burst(p, n, { dir: [d[0], d[1] + 0.35, d[2]], speed: 2.6 + s * 1.6, size: 0.012 + s * 0.012, spread: 0.7, radius: 0.2 });
    grit.burst(p, Math.round(14 * s * P) + 3, { dir: [d[0], d[1] + 0.3, d[2]], speed: 3.5, spread: 0.6, size: 0.022, grow: 0.8, color: pale, alpha: 0.9, life: 1.1, radius: 0.25 });
    dust.burst([p[0] + d[0] * 0.3, p[1], p[2] + d[2] * 0.3], Math.max(1, Math.round(2 * s * P)), { dir: d, speed: 1.3, spread: 0.6, size: 0.7 + s * 0.6, grow: 3, color: tone, alpha: quiet ? 0.08 : 0.16, life: quiet ? 2.5 : 5, radius: 0.5 });
    stir = Math.min(1, stir + 0.08 * s);
  }

  function reset() {
    brass.clear(); chips.clear(); floor.clear(); marks.clear(); laid = walled = 0;
    for (const f of drifts) DR.set(f.i, null);
    for (const s of skins) { s.shown = 0; s.k = -1; }
    for (const b of banks) { b.id = null; b.k = b.want = 0; }
  }

  function show(s, k) {
    const pillar = s.kind === 'pillar';
    s.B.set(s.i, pillar ? (k ? `skin${k}${s.v}` : 'skin0') : `panel${k}`);
    if (pillar) {
      s.B.set(s.i, k ? `skirt${k}${s.v}` : null, 1);
      if (k) for (const f of footField(s.pos, s.yaw, k)) lay(f, 0.003 + k * 0.001);
      if (k === 2) { const b = banks.find(b => !b.id); if (b) { const [wx, wz] = worn(s.yaw); b.id = s.id; b.want = 1; b.v.set({ pos: [s.pos[0] + wx * 2.2, 1.8, s.pos[2] + wz * 1.8] }); if (!live) b.k = 1; } }
    } else if (k) lay({ cell: k > 1 ? SCAR.field : SCAR.scatter, x: s.pos[0] - Math.sign(s.pos[0]) * 0.7, z: s.pos[2], size: 1.6 + k * 0.6, rot: s.i }, 0.004);
    if (live && k > s.k && s.k >= 0) {
      const [wx, wz] = pillar ? worn(s.yaw) : [-Math.sign(s.pos[0]), 0];
      for (let i = 0; i < 3; i++) {
        const p = [s.pos[0] + wx * (pillar ? 0.85 : 0.1), 1 + i * 0.6, s.pos[2] + wz * 0.85 + (pillar ? 0 : i - 1)];
        burst(p, [wx, 0.1, wz], 1.6);
        if (real) V.fx.spawn('dust', { pos: p, dir: [wx, 0, wz], surface: 'concrete', scale: 1.4, count: 3, dur: 4, opacity: 0.16 });
      }
    }
    s.k = k;
  }

  function update(dt, G) {
    const v = G.props.get('wreck')?.state || 0;
    let back = (laid && field[laid - 1].key > v) || (walled && walls[walled - 1].key > v);
    for (const s of skins) { const pr = G.props.get(s.id); if (pr && Math.floor(pr.state * s.marks.length) < s.shown) back = true; }
    if (back) { reset(); live = false; }
    for (; laid < field.length && field[laid].key <= v; laid++) {
      const f = field[laid];
      if (f.kind === 'decal') lay(f, 0.002 + (laid % 7) * 0.0004);
      else if (f.kind === 'drift') DR.set(f.i, 'd' + f.v);
      else if (f.kind === 'brass') brass.add([f.x, 0.008, f.z], [0, 0, 0], 1.0 + f.s * 0.4, { rest: true });
      else chips.add([f.x, 0.012, f.z], [0, 0, 0], 0.01 + f.s * f.s * 0.03, { rest: true });
    }
    for (; walled < walls.length && walls[walled].key <= v; walled++) mark(walls[walled]);
    let stale = false;
    const eye = R.camera.position, lens = Math.min(1.6, Math.max(0.3, Math.tan((R.camera.fov * Math.PI) / 360) / 0.466));
    for (const s of skins) {
      const pr = G.props.get(s.id); if (!pr) continue;
      if (hi) s.B.far(s.i, Math.hypot(s.pos[0] - eye.x, s.pos[2] - eye.z) * lens > T.crowdHighSkinM + (s.B.isFar(s.i) ? -1 : 1));
      const want = Math.floor(pr.state * s.marks.length);
      const k = stageOf(pr.state);
      if (k === 2 && s.k !== 2 && s.shown) stale = true;
      for (; s.shown < want; s.shown++) if (keeps(s.marks[s.shown], k)) mark(s.marks[s.shown]);
      if (k !== s.k) show(s, k);
    }
    if (stale) { marks.clear(); for (let i = 0; i < walled; i++) mark(walls[i]); for (const s of skins) for (let i = 0; i < s.shown; i++) if (keeps(s.marks[i], s.k)) mark(s.marks[i]); }
    marks.mesh.visible = marks.n > 0; floor.mesh.visible = floor.n > 0;

    level = v; stir = Math.max(0, stir - dt * 0.05);
    const want = Math.min(1, Math.pow(v, 0.8) + stir * 0.25) * (o.dim?.() ?? 1);
    hazeNow = live && dt > 0 ? damp(hazeNow, want, 1.5, dt) : want;
    const ex = full ? 1 / Math.max(0.3, R.steadyExposure || 1) : 1;
    const share = newer ? 0.5 : 1;
    for (const h of vols) {
      const d = Math.round(hazeNow * 50) / 50 * h.d * share;
      if (d !== h.now) { h.now = d; h.v.set({ density: d, emitK: T.lobbyHazeGlow * ex }); h.v.intensity = d > 0 ? 1 : 0; }
    }
    for (const b of banks) {
      b.k = live && dt > 0 ? damp(b.k, b.want, 1, dt) : b.want;
      const d = Math.round(b.k * Math.min(1, 0.4 + hazeNow) * (o.dim?.() ?? 1) * 30) / 30 * T.lobbyBankHaze * share;
      if (d !== b.now) { b.now = d; b.v.set({ density: d, emitK: T.lobbyHazeGlow * 1.3 * ex }); b.v.intensity = d > 0 ? 1 : 0; }
    }
    dust.mat.uniforms.tint.value.setScalar(full ? ex * T.lobbyDustGlow : 0.6); grit.mat.uniforms.tint.value.setScalar(full ? ex * T.lobbyDustGlow : 0.6);
    const u = air.material.uniforms; u.t.value += dt; u.k.value = hazeNow * 0.7; u.color.value.setRGB(0.9, 1, 1).multiplyScalar(ex * T.lobbyDustGlow * 1.5);
    air.visible = hazeNow > 0.03 && eye.z < L.gate + 4;
    const cl = G.props.get('cloud'), ck = cl?.state || 0;
    bank.visible = ck > 0.01;
    if (bank.visible) {
      const B = bank.material.uniforms, d = cl.data || {}, key = cl.pos.join();
      if (key !== bankKey) { bankKey = key; bankT = 0; }
      bankT += dt; B.t.value = bankT; B.at.value.fromArray(cl.pos); B.size.value = d.size || 3; B.spread.value.fromArray(d.spread || [1, 1, 1]); B.lean.value.fromArray(d.lean || [0, 0, 0]);
      B.k.value = ck * (d.alpha ?? 0.5);
      // held at its brightness in the picture whatever the exposure does
      B.color.value.setRGB(0.62, 1, 1).multiplyScalar((full ? 1 / Math.max(0.2, R.exposure || 1) : 1) * (d.glow ?? T.lobbyCloudGlow));
    }
    chips.update(dt); brass.update(dt); dust.update(dt); grit.update(dt);
    live = true;
  }

  return {
    group, model: M, update, burst,
    get level() { return level; },
    resume() { live = false; stir = 0; },
    mirror(on) { batches[0].mirror(on); },
    onFx(name, e) {
      if (name === 'debris' && (e.surface === 'stone' || e.surface === 'concrete' || !e.surface)) {
        const d = e.dir || e.normal || [0, 1, 0], s = e.scale || 1;
        burst(e.pos, d, s, e.quiet);
        // Fine chips and a thin veil in place of the library's heavy lumps.
        if (real && !newer) { if (!e.quiet && r() < 0.6) V.fx.spawn('debris', { ...e, surface: 'concrete', chunks: false, scale: s * 0.8 }); return true; }
        return !real;
      }
      if (name === 'dust' && e.surface === 'stone' && real && !newer) { V.fx.spawn('dust', { ...e, surface: 'concrete', count: 2, dur: 4, opacity: e.opacity ?? 0.14, scale: (e.scale || 1) * 1.5 }); return true; }
      if (name === 'brass_rain') { for (let i = 0; i < 8 * D + 2; i++) brass.add([e.pos[0] + (r() - 0.5) * 0.6, Math.max(0.8, e.pos[1]), e.pos[2] + (r() - 0.5) * 0.6], [(r() - 0.5) * 3, 1 + r() * 2, (r() - 0.5) * 3], 1.4, { flat: true }); return !real; }
      if (name === 'impact' && e.surface === 'stone' && !real && r() < 0.3) dust.burst(e.pos, 1, { dir: e.normal || [0, 1, 0], speed: 0.8, size: 0.3, color: tone, alpha: 0.3, life: 1.2 });
      return false;
    },
    dispose() { dust.dispose(); grit.dispose(); bank.geometry.dispose(); bank.material.dispose(); },
  };
}
