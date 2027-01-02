// Draws the sparse night traffic: instanced cars, the pools their headlamps throw, and cars left at the kerb.
import * as THREE from '../vendor/three.js';
import { clamp } from '../core/util.js';
import { Models } from './models.js';
import { livery } from './vehicles.js';
import { buildNetwork, Traffic, parking } from './roads.js';
import { isBare } from './host.js';
import { TUNE } from './tuning.js';

const none = { update() {}, set() {}, dispose() {}, count: 0, lights: [] };
// kind, model, weight, pace
const MIX = [['sedan', 'sedan', 3, 1], ['sedan', 'sedan30', 2, 0.9], ['sedan', 'sedan50', 2.5, 1.05], ['cab', 'cab', 3, 1.05], ['police', 'police', 0.5, 1.1], ['bus', 'bus', 0.7, 0.8], ['truck', 'truck', 0.8, 0.85], ['truck', 'truckFlat', 0.6, 0.85]];
const FEW = [['sedan', 'sedan50', 'cab'], ['sedan', 'sedan50', 'cab', 'truck'], ['sedan', 'sedan30', 'sedan50', 'cab', 'bus', 'truck']];

// One quad per car on the road: shadow beneath, headlamp light ahead, a red wash behind.
function decals(max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  const data = new Float32Array(max * 8), buf = new THREE.InstancedInterleavedBuffer(data, 8, 1); buf.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('dA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('dB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uK: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `attribute vec4 dA; attribute vec4 dB; varying vec4 vD; varying vec4 vE;
void main(){
  float hw = dB.x, hl = dB.y, reach = dB.z > 0.0 ? 16.0 : 0.6;
  vec2 q = vec2(position.x * (dB.z > 0.0 ? 4.5 : hw + 0.8), mix(-hl - (dB.z > 0.0 ? 3.5 : 0.6), hl + reach, position.z));
  float c = cos(dA.w), s = sin(dA.w);
  vec3 p = dA.xyz + vec3(q.x * c + q.y * s, 0.03, q.y * c - q.x * s);
  vD = vec4(q, hw, hl); vE = vec4(dB.zw, 0.0, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0); vE.z = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `uniform vec2 uK; varying vec4 vD; varying vec4 vE;
void main(){
  vec2 q = vD.xy; float hw = vD.z, hl = vD.w;
  vec2 b = abs(q) - vec2(hw * 0.85, hl * 0.9);
  float sh = (1.0 - smoothstep(-0.3, 0.55, length(max(b, 0.0)) + min(max(b.x, b.y), 0.0))) * 0.75 * uK.y;
  vec3 col = vec3(0.0);
  if (vE.x > 0.0) {
    float z = q.y - hl;
    if (z > 0.0) {
      float w = 0.5 + z * 0.2, x = abs(q.x) - 0.6 - z * 0.04;
      float beam = exp(-x * x / (w * w)) * smoothstep(0.0, 3.0, z) * (1.0 - smoothstep(5.0, 16.0, z)) / (1.0 + z * 0.15);
      col += vec3(1.0, 0.78, 0.5) * beam * vE.x * uK.x;
    }
    float t = -q.y - hl;
    if (t > -0.5) { vec2 e = vec2((abs(q.x) - hw * 0.7) * 0.9, t * 0.6); col += vec3(1.0, 0.08, 0.04) * exp(-dot(e, e) * 1.6) * vE.x * (0.25 + vE.y * 0.9) * uK.x * 0.5; }
  }
  float fade = 1.0 - smoothstep(120.0, 220.0, vE.z);
  gl_FragColor = vec4(col * fade, sh * fade);
}`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'city:carlight'; mesh.matrixAutoUpdate = false; mesh.raycast = () => {};
  return { mesh, mat, data, commit(n) { g.instanceCount = n; mesh.visible = n > 0; if (n) { buf.clearUpdateRanges(); buf.addUpdateRange(0, n * 8); buf.needsUpdate = true; } }, dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); } };
}

// o: { density, count, speed, kinds, avoid, obstacles, parked, clear, seed, range, yield, escort }
export async function createTraffic(ctx, o = {}) {
  const { R, city, root, plan, ground, level } = ctx;
  const sopt = typeof ctx.o?.streets === 'object' && ctx.o.streets ? ctx.o.streets : {};
  const net = buildNetwork(plan, { avoid: o.avoid, park: o.parked !== false && o.parked !== 0, signals: o.signals ?? sopt.signals ?? sopt.props?.signals, signalShare: sopt.signalShare ?? sopt.props?.signalShare });
  if (!net.links.length) return none;
  const lib = await Models.use(R);
  let P; try { P = await lib.load('vehicles'); } catch (e) { Models.release(R); console.warn('city: vehicles unavailable', e); return none; }

  const few = o.kinds || FEW[level];
  const kinds = MIX.filter(([k, m]) => P.models[m] && (!few || few.includes(k) || few.includes(m))).map(([kind, model, weight, speed]) => ({ kind, model, weight, speed, len: P.models[model].size[2], wid: P.models[model].size[0] }));
  if (!kinds.length) { Models.release(R); return none; }
  const seed = o.seed ?? (city.def?.seed ?? 7) + 101;
  const sim = new Traffic(net, { kinds, seed, range: o.range, escort: o.escort });
  sim.speedK = o.speed ?? 1;
  const cap = o.count ?? TUNE.trafficMax[level] ?? 10;
  const area = Math.min(net.length, (sim.range * 2) ** 2 / 30);
  const countFor = d => (d <= 0 ? 0 : o.count !== undefined ? Math.round(o.count * d) : Math.min(Math.round(cap * clamp(d, 1, 2)), Math.max(2, Math.round(area / 1000 * TUNE.trafficPerKm * d))));
  let density = o.density ?? 1;

  const group = new THREE.Group(); group.name = 'city:traffic'; root.add(group);
  const max = Math.max(1, Math.ceil(cap * 2));
  let parked = o.parked === false ? [] : parking(net, { seed, density: typeof o.parked === 'number' ? o.parked : 0.3, clear: o.clear });
  const maxParked = [0, 12, 24, 48, 64][level] ?? 24;
  if (parked.length > maxParked) { const st = parked.length / maxParked; parked = maxParked ? Array.from({ length: maxParked }, (_, i) => parked[Math.floor(i * st)]) : []; }
  const small = kinds.filter(k => k.kind === 'sedan' || k.kind === 'cab');
  parked = small.length ? parked.map((p, i) => { const K = small[Math.floor(p.seed * small.length)]; const lv = livery(K.kind, { seed: seed + i * 13, variant: K.model }); return { ...p, K, tint: lv.tint, tint2: lv.tint2, lights: 0, len: K.len, wid: K.wid }; }) : [];

  const nearM = TUNE.trafficNearM[level] ?? 28, maxNear = [0, 1, 2, 4, 6][level] ?? 2;
  const farMats = lib.batchMaterials({ map: ctx.mapLight });
  for (const K of kinds) {
    const n = max + parked.filter(p => p.K === K).length;
    K.lo = lib.instances(P, P.models[K.model + '_lo'] ? K.model + '_lo' : K.model, n, { mats: farMats, cast: false }); group.add(K.lo.mesh);
    K.hi = maxNear ? lib.instances(P, K.model, maxNear, { map: ctx.mapLight }) : null; if (K.hi) group.add(K.hi.mesh);
    K.meta = P.models[K.model];
  }
  const D = level > 0 ? decals(max + parked.length) : null; if (D) group.add(D.mesh);

  const beams = [], nBeams = isBare(R) || ctx.o?.lights === false ? 0 : TUNE.trafficBeams[level] ?? 0;
  const lights = [], pool = Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0, rgb: [1, 1, 1], g: 0, size: 0.3 }));
  const rec = { tint: 0, tint2: 0, seed: 0, roll: 0, state: 7, lights: 1, pitch: 0, bank: 0, extra: 0 };
  let extraObs = o.obstacles || [], scan = 0, started = false, shown = true, wasFrozen = !!city.frozen;
  const focus = [0, 0], order = [], known = new Set(city.list); let lx = 0, lz = 0;

  const dress = c => { if (c.look) return c.look; const lv = livery(c.kind.kind, { seed: seed + c.id * 31, variant: c.kind.model }); return (c.look = lv); };

  const api = {
    sim, net, root: group, lights, parked,
    get count() { return shown ? sim.count : 0; },
    get cars() { return sim.cars; },
    update(dt, cam, st = {}) {
      if (!shown) return;
      // gather the traffic a little ahead of the eye
      const E = sim.escort, ex = E ? E.x : cam.x, ez = E ? E.z : cam.z;
      if (E) { focus[0] = E.x + Math.sin(E.yaw || 0) * 30; focus[1] = E.z + Math.cos(E.yaw || 0) * 30; }
      else { focus[0] = cam.x + (st.fwd ? st.fwd.x * 30 : 0); focus[1] = cam.z + (st.fwd ? st.fwd.z * 30 : 0); }
      sim.focus = focus;
      const frozen = !!st.frozen;
      scan -= dt;
      if (scan <= 0) {
        scan = 0.4;
        // buildings that have left their lots may stand in the road
        sim.blockers = city.list.filter(b => b.h > 0.3 && (b.y || 0) < ground + 3 && b.solid !== false && (!b.home || Math.abs(b.x - b.home.x) + Math.abs(b.z - b.home.z) + Math.abs(b.w - b.home.w) + Math.abs(b.d - b.home.d) > 0.5 || Math.abs((b.yaw || 0) - (b.home.yaw || 0)) > 0.05 || b.home.h < 0.5 || !known.has(b)));
      }
      sim.obstacles = extraObs;
      if (o.yield !== false && !E && cam.y - ground < 4) sim.obstacles = [...extraObs, [cam.x, cam.z, 0.8]];
      if (!started) { started = true; sim.populate(Math.min(max, countFor(density)), focus); sim.snap(frozen); }
      else if (Math.hypot(ex - lx, ez - lz) > 60) { sim.cars = sim.cars.filter(c => Math.hypot(c.x - ex, c.z - ez) < sim.range && (!E || sim.roomy(c.L, c.dir, c.x, c.z))); sim.populate(Math.min(max, countFor(density)), focus); sim.snap(frozen); }
      lx = ex; lz = ez;
      if (dt === 0 && frozen !== wasFrozen) sim.snap(frozen);
      wasFrozen = frozen;
      sim.update(dt, frozen);

      const night = st.night ?? 1, lit = clamp(night * 1.5, 0, 1), mo = R.settings?.motion ?? 1;
      for (const K of kinds) { K.a = 0; K.b = 0; }
      order.length = 0;
      for (const c of sim.cars) { c.d = Math.hypot(c.x - cam.x, c.z - cam.z, cam.y - ground); order.push(c); }
      for (const p of parked) { p.d = Math.hypot(p.x - cam.x, p.z - cam.z, cam.y - ground); if (p.d < 260) order.push(p); }
      order.sort((a, b) => a.d - b.d);
      let nd = 0, nn = 0; lights.length = 0;
      for (const c of order) {
        const moving = !!c.kind, K = c.kind || c.K, lv = moving ? dress(c) : c;
        rec.tint = lv.tint; rec.tint2 = lv.tint2; rec.seed = c.seed; rec.lights = moving ? 0.25 + 0.75 * lit : 0;
        rec.roll = moving ? c.dist : 0; rec.extra = moving ? c.brake * 1.3 : 0; rec.state = K.kind === 'police' ? 0 : 7;
        rec.pitch = moving ? clamp(-c.acc * 0.004, -0.02, 0.02) * mo : 0; rec.bank = moving ? clamp(c.steer * c.v * 0.006, -0.03, 0.03) * mo : 0;
        if (K.hi && c.d < nearM && nn < maxNear) { K.hi.set(K.a++, c.x, ground, c.z, c.yaw, rec); nn++; } else K.lo.set(K.b++, c.x, ground, c.z, c.yaw, rec);
        if (D) { const j = nd++ * 8, a = D.data; a[j] = c.x; a[j + 1] = ground; a[j + 2] = c.z; a[j + 3] = c.yaw; a[j + 4] = c.wid / 2; a[j + 5] = c.len / 2; a[j + 6] = moving && lit > 0.05 ? lit : 0; a[j + 7] = c.brake || 0; }
        if (moving && lights.length < pool.length && c.d < 120 && lit > 0.05) {
          const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), toward = (cam.x - c.x) * fx + (cam.z - c.z) * fz > 0, g = pool[lights.length], e = (toward ? 1 : -1) * c.len / 2;
          g.x = c.x + fx * e; g.z = c.z + fz * e; g.y = ground + 0.8;
          if (toward) { g.rgb[0] = 1; g.rgb[1] = 0.75; g.rgb[2] = 0.45; g.g = TUNE.glintK * 1.2; } else { g.rgb[0] = 1; g.rgb[1] = 0.06; g.rgb[2] = 0.03; g.g = TUNE.glintK * (0.5 + c.brake); }
          lights.push(g);
        }
      }
      for (const K of kinds) { K.hi?.commit(K.a); K.lo.commit(K.b); }
      if (D) { D.mat.uniforms.uK.value.x = TUNE.beamK; D.commit(nd); }

      // real headlamps for the nearest few
      let nb = 0;
      if (lit > 0.05) for (const c of order) {
        if (nb >= nBeams || c.d > 60) break; if (!c.kind) continue;
        const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), h = c.len / 2 + 0.3, pos = [c.x + fx * h, ground + 0.9, c.z + fz * h], target = [c.x + fx * (h + 14), ground, c.z + fz * (h + 14)];
        const intensity = TUNE.headK * 0.6 * lit;
        try {
          if (!beams[nb]) beams[nb] = R.light({ type: 'spot', pos, target, color: 0xffe2b0, range: 30, angle: 0.45, penumbra: 0.7, intensity, parent: group, bounce: false });
          else beams[nb].set({ pos, target, intensity });
        } catch {}
        nb++;
      }
      while (beams.length > nb) beams.pop()?.remove();
    },
    // set(false | density | { density, speed, obstacles, visible })
    set(p) {
      if (typeof p !== 'object' || p === null) p = { density: p === true ? 1 : +p || 0 };
      if (p.density !== undefined) { density = Math.max(0, +p.density); if (started) { sim.populate(Math.min(max, countFor(density)), focus); if (wasFrozen) sim.snap(true); } }
      if (p.speed !== undefined) sim.speedK = +p.speed;
      if (p.obstacles) extraObs = p.obstacles;
      if (p.escort !== undefined) sim.escort = p.escort;
      if (p.visible !== undefined) { shown = group.visible = !!p.visible; if (!shown) { lights.length = 0; while (beams.length) beams.pop()?.remove(); } }
    },
    dispose() { while (beams.length) beams.pop()?.remove(); for (const K of kinds) { K.hi?.dispose(); K.lo.dispose(); } farMats.dispose(); D?.dispose(); group.removeFromParent(); Models.release(R); },
  };
  return api;
}
