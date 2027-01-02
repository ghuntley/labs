// Rope bridge: loose planks on simulated ropes that sag and sway under load, burn and collapse.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, random } from '../engine/math.js';
import { span, heaveK } from './span.js';
import { Verlet, Tube } from './soft.js';
import { flame, fire, ember, plume, v } from './kit.js';
import { TUNE } from './tune.js';

function plankGeometry() {
  // bevelled board, 1 x 1 x 1, grain along X
  const s = new THREE.Shape(), b = .12;
  s.moveTo(-.5 + b, -.5); s.lineTo(.5 - b, -.5); s.lineTo(.5, -.5 + b * 2); s.lineTo(.5, .5 - b * 2); s.lineTo(.5 - b, .5); s.lineTo(-.5 + b, .5); s.lineTo(-.5, .5 - b * 2); s.lineTo(-.5, -.5 + b * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5).rotateY(Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2, y = p.getY(i) * .08, z = p.getZ(i) * .3;
    if (Math.abs(n.getX(i)) > .7) uv.setXY(i, z, y); else uv.setXY(i, (Math.abs(n.getY(i)) > .5 ? z : y) + .4, x);
  }
  return g;
}

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();

export function createBridge(R, F, K, o = {}) {
  const S = span({ from: o.from || [0, 0, -10], to: o.to || [0, 0, 10], sag: o.sag, width: o.width });
  const { len, width } = S, half = width / 2, r = random(o.seed ?? 17), lvl = R.q.level;
  const rail = o.rail ?? 1.1, maxDip = o.dip ?? TUNE.bridgeMaxDipM, maxSway = o.maxSway ?? .35;
  const root = new THREE.Group(); root.name = 'bridge'; F.root.add(root);

  // simulation nodes along the centre line
  const M = clamp(Math.round(len / 1), 8, 48) + 1, V = new Verlet(M); V.drag = .01;
  const dip = new Float32Array(M), dipV = new Float32Array(M), roll = new Float32Array(M), rollV = new Float32Array(M), goal = new Float32Array(M), goalR = new Float32Array(M);
  let sway = 0, swayV = 0, bob = 0, bobV = 0, t = 0, loads = [], dropped = false, cut = -1, acc = 0;
  const fl = +o.flimsy || 0, heave = { u: .5, y: 0, x: 0, roll: 0, w: 8 }; let wall = null;
  const reset = () => { for (let i = 0; i < M; i++) V.put(i, ...S.pointAt(i / (M - 1))); V.w.fill(1); V.w[0] = V.w[M - 1] = 0; V.links = []; for (let i = 0; i < M - 1; i++) V.link(i, i + 1); dip.fill(0); dipV.fill(0); roll.fill(0); rollV.fill(0); sway = swayV = bob = bobV = 0; dropped = false; cut = -1; wall = null; heave.y = heave.x = heave.roll = 0; };
  reset();

  // planks
  const pitch = o.pitch || (lvl < 1 ? .6 : .36 + fl * .06), NP = Math.max(2, Math.floor(len / pitch));
  const planks = [];
  const gaps = o.gaps || [];
  for (let i = 0; i < NP; i++) {
    const u = (i + .5) / NP, miss = gaps.some(g => (Array.isArray(g) ? u >= g[0] && u <= g[1] : Math.abs(u - g) < .5 / NP)) || (o.missing && r() < o.missing);
    const j = 1 + fl * 1.2, stub = fl && r() < .08 * fl ? .7 : 1;
    planks.push({ u, miss, w: width * (1 + r() * .12 * j) * stub, d: pitch * (.72 - fl * .16 + r() * .16), th: (.06 + r() * .03) * (1 - fl * .3), off: (r() - .5) * .08 * j + (1 - stub) * width * .5, tw: new THREE.Quaternion().setFromEuler(E.set((r() - .5) * .08 * j, (r() - .5) * .1 * j, (r() - .5) * .05 * j)), tone: .7 + r() * .45, fire: -1, char: 0, fall: null, p: new THREE.Vector3(), q: new THREE.Quaternion() });
  }
  const burnAttr = new THREE.InstancedBufferAttribute(new Float32Array(NP * 2), 2); burnAttr.setUsage(THREE.DynamicDrawUsage);
  const pg = plankGeometry(); pg.setAttribute('aBurn', burnAttr);
  const wood = R.material(o.wood || 'wood_rough', { color: o.color || [1.15, 1.05, .95], pom: .5, _fx: 'bridge' });
  if (R.shade && !wood.userData.fxBurn) {
    wood.userData.fxBurn = true;
    R.shade(wood, 'fxburn', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBurn; varying vec2 vBurn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurn = aBurn;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBurn;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (vBurn.x > 0.) { float n = texture2D(gNoise, vSUv * vec2(3., .8) + vBurn.y).g; float c = smoothstep(n - .2, n + .2, vBurn.x * 1.3);
            diffuseColor.rgb *= 1. - c * .85;
            float hot = c * (1. - smoothstep(.8, 1.4, vBurn.x)) * smoothstep(.35, .7, n + .15 * sin(gSun.w * 6. + vBurn.y * 40.));
            totalEmissiveRadiance += vec3(1., .12, 0.) * hot * 2.; }`);
    });
  }
  const deck = new THREE.InstancedMesh(pg, wood, NP); deck.frustumCulled = false; deck.castShadow = lvl >= 1; deck.receiveShadow = true; deck.userData.noGi = true;
  planks.forEach((p, i) => { deck.setColorAt(i, _c.setScalar(p.tone)); burnAttr.setY(i, r()); });
  root.add(deck);

  // ropes: two under the deck, two handrails, optional middle ropes
  const ropeMat = R.material('rope', { scale: 1.5, pom: 0, color: o.ropeColor || '#d8c0a0' });
  const sides = lvl >= 2 ? 6 : 4, rr = o.rope || .045;
  const lines = [];
  const line = (side, up, rad) => { for (const part of [0, 1]) { const tb = new Tube(M, sides, ropeMat); tb.mesh.castShadow = lvl >= 2; root.add(tb.mesh); lines.push({ tb, side, up, rad, part, pts: new Float32Array(M * 3) }); } };
  for (const s of [-1, 1]) { line(s * (half - .12), -.1, rr * 1.3); if (rail) { line(s * (half + .08), rail, rr); if (lvl >= 1 && !fl) line(s * (half + .02), rail * .5, rr * .6); } }
  // hangers between rail and deck
  const NH = rail ? Math.max(2, Math.floor(len / (fl ? 1.3 : lvl >= 2 ? .9 : 1.8))) : 0;
  const hg = new THREE.CylinderGeometry(rr * .6, rr * .6, 1, 5, 1, true);
  const hangers = NH ? new THREE.InstancedMesh(hg, ropeMat, NH * 4) : null;
  if (hangers) { hangers.frustumCulled = false; hangers.userData.noGi = true; root.add(hangers); }
  // posts
  const owned = [pg, hg];
  if (o.posts !== false) {
    const post = new THREE.CylinderGeometry(.11, .15, 2.2, 8).translate(0, .5, 0), pm = R.material('wood_beam', { color: [1.2, 1.1, 1] });
    const lash = new THREE.TorusGeometry(.14, .035, 6, 12).rotateX(Math.PI / 2); owned.push(post, lash);
    for (const u of [0, 1]) for (const s of [-1, 1]) {
      const at = S.pointAt(u, s * (half + .15)), m = new THREE.Mesh(post, pm); m.position.fromArray(at); m.rotation.set((r() - .5) * .08, r() * 3, (r() - .5) * .08); m.castShadow = m.receiveShadow = true; root.add(m);
      for (const y of [rail, rail - .08, 0]) { const l = new THREE.Mesh(lash, ropeMat); l.position.y = y; m.add(l); }
    }
  }

  // ---- sampling the simulated centre line
  const node = (u, out) => { const f = clamp(u) * (M - 1), i = Math.min(M - 2, Math.floor(f)), k = f - i, p = V.p, a = i * 3; return out.set(p[a] + (p[a + 3] - p[a]) * k, p[a + 1] + (p[a + 4] - p[a + 1]) * k, p[a + 2] + (p[a + 5] - p[a + 2]) * k); };
  const rollAt = u => { const f = clamp(u) * (M - 1), i = Math.min(M - 2, Math.floor(f)); return roll[i] + (roll[i + 1] - roll[i]) * (f - i); };
  const left = new THREE.Vector3(...S.left), A = new THREE.Vector3(), B = new THREE.Vector3();
  function frameAt(u, X, Y, Z) {
    let u0 = u - .5 / (M - 1), u1 = u + .5 / (M - 1);
    if (cut >= 0) { const c0 = cut / (M - 1), c1 = (cut + 1) / (M - 1); if (u <= (c0 + c1) / 2) { u1 = Math.min(u1, c0); u0 = Math.min(u0, u1 - .5 / (M - 1)); } else { u0 = Math.max(u0, c1); u1 = Math.max(u1, u0 + .5 / (M - 1)); } }
    node(u0, A); node(u1, B); Z.subVectors(B, A).normalize();
    X.crossVectors(UP, Z); if (X.lengthSq() < .02) X.copy(left); X.normalize();
    if (dropped) { X.lerp(left, .7); X.addScaledVector(Z, -X.dot(Z)).normalize(); }
    Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z);
    const ro = rollAt(u); if (ro) { X.applyAxisAngle(Z, ro); Y.applyAxisAngle(Z, ro); }
  }

  const fires = []; let lamps = [], facc = 0;
  const H = {
    object: root, span: S, length: len, persist: !!o.persist,
    get dropped() { return dropped; },
    heightAt: u => (dropped ? node(u, _p).y : S.heightAt(clamp(u)) + offsetY(u)),
    restAt: S.heightAt,
    pointAt(u, side = 0) { node(u, _p); frameAt(u, _x, _y, _z); return _p.addScaledVector(_x, side).toArray(); },
    project: S.project,
    sway(amount = 1) { swayV += amount * (r() < .5 ? -1 : 1); bobV -= amount * .8; return H; },
    // Hold the deck displaced around u: { y, x (sideways), roll, w (reach in metres) }. Scenes drive it in step with whoever bounces.
    heave(u = .5, q = {}) { heave.u = u; heave.y = q.y || 0; heave.x = q.x || 0; heave.roll = q.roll || 0; heave.w = q.w || 8; return H; },
    // set({ loads: [[x,y,z] | { pos, weight } | { u, weight }], sway, burn, drop })
    set(q = {}) {
      if (Array.isArray(q)) q = { loads: q };
      if (q.loads) loads = q.loads;
      if (q.sway) H.sway(+q.sway);
      if (q.burn !== undefined && q.burn !== false) H.burn(q.burn === true ? .5 : q.burn);
      if (q.drop) H.drop(q.drop === true ? undefined : q.drop);
      if (q.reset) H.reset();
      return H;
    },
    burn(u = .5, opt = {}) {
      if (Array.isArray(u)) u = S.project(u).u;
      fires.push({ u: clamp(u), r: opt.r ?? 1, speed: opt.speed ?? TUNE.bridgeBurnMps, max: opt.max ?? Infinity, t: 0 });
      if (opt.collapse) H.collapseAt = t + (opt.collapse === true ? TUNE.bridgeBurnSec : opt.collapse);
      return H;
    },
    burning: u => { const p = planks[clamp(Math.floor(u * NP), 0, NP - 1)]; return p.fire >= 0 && !p.fall; },
    // Collapse. u is where the ropes part (default: the first fire, else the middle).
    // opt: { shed: share of planks lost, wall: metres out from the near anchor that the falling half stops at, now: hang at once }
    drop(u, opt = {}) {
      if (dropped) return H;
      if (Array.isArray(u)) u = S.project(u).u;
      u ??= fires[0]?.u ?? .5;
      dropped = true; cut = clamp(Math.floor(u * (M - 1)), 0, M - 2);
      V.links = V.links.filter(l => l.a !== cut); V.o.set(V.p);
      for (const p of planks) if (!p.fall && !p.miss && (Math.abs(p.u - u) * len < 4 || r() < (opt.shed ?? .35))) release(p, 2);
      wall = opt.wall ?? null;
      if (opt.now) for (let i = 1; i < M - 1; i++) { const near = i <= cut, a = near ? S.from : S.to, k = near ? 1 : -1, d = (near ? i : M - 1 - i) / (M - 1) * len, out = Math.min(d, wall ?? 1); V.put(i, a[0] + S.dir[0] * out * k, a[1] - d, a[2] + S.dir[2] * out * k); }
      const at = node(u, _p).toArray();
      F.spawn('splinters', { pos: at, scale: 2 }); if (fires.length) F.spawn('embers_burst', { pos: at, scale: 2 });
      return H;
    },
    reset() { reset(); fires.length = 0; H.collapseAt = 0; for (const p of planks) { p.fire = -1; p.char = 0; p.fall = null; } for (let i = 0; i < NP; i++) burnAttr.setX(i, 0); burnAttr.needsUpdate = true; lamps.forEach(l => l.remove()); lamps = []; draw(); return H; },
    update(dt) {
      if (dt <= 0) return;
      t += dt;
      if (H.collapseAt && t >= H.collapseAt) { H.collapseAt = 0; H.drop(); }
      gather();
      acc = Math.min(acc + dt, .1);
      while (acc >= 1 / 60 - 1e-6) { step(1 / 60); acc -= 1 / 60; }
      if (fires.length) burnStep(dt);
      for (const p of planks) if (p.fall && !p.fall.gone) {
        const f = p.fall; f.v.y -= TUNE.gravity * dt; p.p.addScaledVector(f.v, dt); p.q.premultiply(_q.setFromAxisAngle(f.ax, f.sp * dt));
        if (p.p.y < f.floor) { if (f.lava) F.lavaBurst?.(p.p.toArray(), .5); else if (f.water) F.spawn('splash', { pos: p.p.toArray() }); f.gone = true; }
      }
      draw();
    },
    remove() { if (!root.parent) return; root.removeFromParent(); lamps.forEach(l => l.remove()); deck.dispose(); hangers?.dispose(); owned.forEach(g => g.dispose()); lines.forEach(l => l.tb.g.dispose()); F.drop(H); },
  };

  function offsetY(u) { const f = clamp(u) * (M - 1), i = Math.min(M - 2, Math.floor(f)), k = f - i; return -(dip[i] + (dip[i + 1] - dip[i]) * k) + bob * 4 * u * (1 - u) + heave.y * heaveAt(u); }
  function heaveAt(u) { return heaveK(u, heave.u, heave.w / len); }

  function gather() {
    goal.fill(0); goalR.fill(0);
    const add = (u, side, w, speed) => {
      if (u < 0 || u > 1) return;
      const amt = Math.min(maxDip, w * TUNE.bridgeSagPerLoad * len * .5 + w * .03), sig = Math.max(1.5, len * .08);
      for (let i = 1; i < M - 1; i++) { const d = (i / (M - 1) - u) * len, k = Math.exp(-d * d / (sig * sig)); goal[i] = Math.min(maxDip * 1.5, goal[i] + amt * k); goalR[i] -= clamp(side / half, -1, 1) * .08 * w * k; }
      if (speed > .5) { const ph = Math.sin(t * 9); bobV -= Math.max(0, ph) * speed * w * .004; swayV += Math.sin(t * 4.5) * speed * w * .003; }
    };
    for (const l of loads) {
      if (l.u !== undefined) { add(l.u, l.side || 0, l.weight ?? 1, l.speed || 0); continue; }
      const p = l.pos || l, pr = S.project(p); add(pr.u, pr.side, l.weight ?? 1, l.speed || 0);
    }
    if (o.actors !== false && F.actors) for (const a of F.actors()) {
      if (!a.visible || a.gone || a.mount) continue;
      const pr = S.project(a.pos); if (pr.u < 0 || pr.u > 1 || Math.abs(pr.side) > half + .3 || Math.abs(a.pos[1] - S.heightAt(pr.u)) > 1) continue;
      add(pr.u, pr.side, clamp((a.r || .3) * (a.size || 1) / .35, .3, 3), a.speed || 0);
    }
  }

  function step(dt) {
    if (dropped) {
      V.integrate(dt, 0, -TUNE.gravity, 0); V.solve(12);
      if (wall !== null) for (let i = 1; i <= cut; i++) {
        const d = (V.p[i * 3] - S.from[0]) * S.dir[0] + (V.p[i * 3 + 2] - S.from[2]) * S.dir[2], lim = Math.min(wall, i / (M - 1) * len);
        if (d < lim) { V.p[i * 3] += S.dir[0] * (lim - d); V.p[i * 3 + 2] += S.dir[2] * (lim - d); V.o[i * 3] = V.p[i * 3]; V.o[i * 3 + 2] = V.p[i * 3 + 2]; }
      }
      for (let i = 0; i < M; i++) roll[i] *= .98;
      return;
    }
    const w0 = TUNE.bridgeSwayHz * 6.283;
    swayV += (-w0 * w0 * sway - TUNE.bridgeSwayDamp * swayV + (R.wind.x * S.left[0] + R.wind.y * S.left[2]) * .15 * Math.sin(t * .8)) * dt;
    sway = clamp(sway + swayV * dt, -maxSway, maxSway);
    bobV += (-60 * bob - 4 * bobV) * dt; bob = clamp(bob + bobV * dt, -maxDip, maxDip);
    for (let i = 0; i < M; i++) {
      const u = i / (M - 1), k = 4 * u * (1 - u);
      dipV[i] += ((goal[i] * Math.min(1, k * 3) - dip[i]) * 50 - dipV[i] * 7) * dt; dip[i] += dipV[i] * dt;
      rollV[i] += ((clamp(goalR[i], -.12, .12) + sway * .25 * k - roll[i]) * 30 - rollV[i] * 5) * dt; roll[i] += rollV[i] * dt;
      const hv = heave.y || heave.x || heave.roll ? heaveAt(u) : 0, s = sway * k + heave.x * hv;
      if (hv) roll[i] += (heave.roll * hv - roll[i]) * .2;
      V.p[i * 3] = S.from[0] + S.dir[0] * len * u + S.left[0] * s; V.p[i * 3 + 1] = S.heightAt(u) - dip[i] + bob * k + heave.y * hv; V.p[i * 3 + 2] = S.from[2] + S.dir[2] * len * u + S.left[2] * s;
    }
  }

  function release(p, k = 1) {
    const lv = F.lavaAt?.(p.p.x, p.p.z), wv = F.waterAt?.(p.p.x, p.p.z), g = F.world?.base?.(p.p.x, p.p.z) ?? -1e3;
    p.fall = { v: new THREE.Vector3((r() - .5) * 2 * k, r() * k, (r() - .5) * 2 * k), ax: new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), sp: 2 + r() * 5, floor: Math.max(lv ?? -1e3, wv ?? -1e3, g, p.p.y - 80), lava: lv != null, water: wv != null };
  }

  function burnStep(dt) {
    let lo = 1, hi = 0, n = 0;
    for (const f of fires) { f.t += dt; f.r = Math.min(f.max, f.r + f.speed * dt); }
    for (let i = 0; i < NP; i++) {
      const p = planks[i]; if (p.miss) continue;
      if (p.fire < 0) for (const f of fires) if (Math.abs(p.u - f.u) * len < f.r + (p.tone - .9)) { p.fire = 0; break; }
      if (p.fire < 0) continue;
      p.fire += dt; burnAttr.setX(i, Math.min(1.6, p.fire / TUNE.bridgeBurnSec * 1.4));
      if (!p.fall) { n++; lo = Math.min(lo, p.u); hi = Math.max(hi, p.u); if (o.crumble !== false && p.fire > TUNE.bridgeBurnSec * (1 + p.tone * .6)) release(p, .5); }
    }
    burnAttr.needsUpdate = true;
    const want = n && TUNE.on.lights ? Math.min(3, 1 + Math.floor((hi - lo) * len / 8)) : 0;
    while (lamps.length < want) lamps.push(R.addLight({ pos: [0, 0, 0], color: '#ff7a28', intensity: 40, range: 18, flicker: 1, dynamic: true }));
    while (lamps.length > want) lamps.pop().remove();
    lamps.forEach((l, i) => { node(lo + (hi - lo) * (i + .5) / want, l.position); l.position.y += 1.2; });
    if (!n) return;
    facc += dt * Math.min(70, 12 + n * 2.5) * Math.max(.35, K.q);
    for (let tries = 0; facc >= 1 && tries < 200; tries++) {
      const p = planks[Math.floor(r() * NP)]; if (p.fire < 0 || p.fall || p.miss) continue; facc--;
      const s = (r() - .5) * width, x = p.p.x + S.left[0] * s, y = p.p.y, z = p.p.z + S.left[2] * s, k = Math.min(1, p.fire * 1.5);
      if (r() < .6) { const f = flame(K, x, y - .1, z, .5 + r() * .4, (.6 + r() * .7) * k, 1.5); v(f, 0, 1, 0); }
      else { const f = fire(K, x, y + .2, z, .6 + r() * .4, .6 * k, .9 * k, 1.1); v(f, 0, 2.2, 0); f.turb = 3; }
      if (r() < .15) ember(K, x, y + .5, z, 2, 2.5, 2);
      if (r() < .06) plume(K, x, y + 1.5, z, 1.5, '#2e2a28', .4, 2, 3.5);
    }
    facc = Math.min(facc, 5);
  }

  function draw() {
    for (let i = 0; i < NP; i++) {
      const p = planks[i];
      if (p.miss || p.fall?.gone) { deck.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      if (!p.fall) { frameAt(p.u, _x, _y, _z); node(p.u, p.p).addScaledVector(_x, p.off).addScaledVector(_y, -p.th / 2); p.q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).multiply(p.tw); }
      deck.setMatrixAt(i, _m.compose(p.p, p.q, _s.set(p.w, p.th, p.d)));
    }
    deck.instanceMatrix.needsUpdate = true;
    for (const L of lines) {
      const i0 = L.part ? cut + 1 : 0, i1 = L.part ? M - 1 : cut >= 0 ? cut : M - 1;
      if ((L.part && cut < 0) || i1 - i0 < 1) { L.tb.mesh.visible = false; continue; }
      L.tb.mesh.visible = true;
      for (let i = i0; i <= i1; i++) {
        const u = i / (M - 1); frameAt(u, _x, _y, _z);
        const sagR = L.up > 0 ? -Math.sin(u * Math.PI) * .1 : 0;
        node(u, _p).addScaledVector(_x, L.side).addScaledVector(_y, L.up + sagR).toArray(L.pts, (i - i0) * 3);
      }
      L.tb.write(L.pts, L.rad, i1 - i0 + 1);
    }
    if (hangers) {
      let k = 0; const a = new THREE.Vector3(), b = new THREE.Vector3();
      const at = (u, s, up, out) => { frameAt(u, _x, _y, _z); return node(u, out).addScaledVector(_x, s * (up ? half + .08 : half - .12)).addScaledVector(_y, up ? rail - Math.sin(u * Math.PI) * .1 : -.1); };
      for (let i = 0; i < NH; i++) for (const s of [-1, 1]) {
        const u0 = i / NH, u1 = (i + 1) / NH, gone = cut >= 0 && u0 * (M - 1) < cut + 1 && u1 * (M - 1) > cut;
        if (fl) {
          // one slack diagonal per bay, zig-zagging, with the odd one snapped
          if (gone || (i * 7 + (s > 0 ? 3 : 0)) % 11 === 5) { hangers.setMatrixAt(k++, _m.makeScale(0, 0, 0)); continue; }
          const odd = (i + (s > 0 ? 1 : 0)) % 2;
          at(odd ? u1 : u0, s, 0, a); at(odd ? u0 : u1, s, 1, b);
          _y.subVectors(b, a); const l = _y.length(); _q2.setFromUnitVectors(UP, _y.divideScalar(l || 1));
          hangers.setMatrixAt(k++, _m.compose(_p.addVectors(a, b).multiplyScalar(.5), _q2, _s.set(1, l, 1)));
          continue;
        }
        for (const flip of lvl >= 2 ? [0, 1] : [0]) {
          if (gone) { hangers.setMatrixAt(k++, _m.makeScale(0, 0, 0)); continue; }
          at(flip ? u1 : u0, s, 0, a); at(lvl >= 2 ? (flip ? u0 : u1) : u0, s, 1, b);
          _y.subVectors(b, a); const l = _y.length(); _q2.setFromUnitVectors(UP, _y.divideScalar(l || 1));
          hangers.setMatrixAt(k++, _m.compose(_p.addVectors(a, b).multiplyScalar(.5), _q2, _s.set(1, l, 1)));
        }
      }
      hangers.count = k; hangers.instanceMatrix.needsUpdate = true;
    }
  }
  draw();
  return H;
}
