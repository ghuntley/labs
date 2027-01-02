// Loose rigid pieces and the breaking of objects.
import * as THREE from '../vendor/three.js';
import { World } from './physics.js';
import { Soup, prism, strip, chamferBox, lump, glassPattern, stonePattern, brickPattern, woodPattern, centroid, voronoi } from './fracture.js';
import { MATTER } from './tuning.js';
import { vec, dirOf, norm, num, clamp, makeRng, objOf, NONE } from './util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// Guess what a thing is made of from its names and material.
export function guessKind(o) {
  let kind = null, score = 0;
  o.traverse(c => {
    if (!c.isMesh) return;
    const m = [].concat(c.material)[0] || {};
    const s = `${c.userData.kind || ''} ${c.userData.mat || ''} ${c.userData.material || ''} ${m.userData?.id || ''} ${m.userData?.lib || ''} ${m.userData?.kind || ''} ${m.name || ''} ${c.name || ''} ${o.name || ''} ${o.userData.id || ''} ${o.userData.kind || ''}`.toLowerCase();
    let k = null;
    if (/glass|mirror|window|bottle|vial|fishbowl|bulb|crystal/.test(s) || m.transmission > 0.3 || (m.transparent && m.opacity < 0.7)) k = 'glass';
    else if (/brick/.test(s)) k = 'brick';
    else if (/wood|plank|board|parquet|panel|crate|door|bark|chair|table|fence/.test(s)) k = 'wood';
    else if (/iron|steel|metal|brass|copper|chrome|rust|corrugated|pipe/.test(s) || m.metalness > 0.6) k = 'metal';
    else if (/stone|concrete|plaster|marble|rock|tile|porcelain|terrazzo|asphalt/.test(s)) k = 'stone';
    if (!k) return;
    const w = (c.geometry?.attributes.position?.count || 1) * (k === 'glass' ? 3 : 1);
    if (w > score) { score = w; kind = k; }
  });
  return kind || 'stone';
}

export class Debris {
  constructor(fx) {
    this.fx = fx; const { R, T, surf } = fx; this.T = T; this.surf = surf;
    const budget = Math.max(4, Math.round(num(R.q?.debris, 48)));
    this.budget = budget;
    // light fragments (glass, splinters) get an allowance of their own on top of the heavy pieces
    this.world = new World(Math.round(budget * 1.5) + 8, T);
    this.world.ground = (x, y, z) => fx.groundAt(x, y, z);
    this.world.onHit = (b, v) => this.hit(b, v);
    this.world.onSplash = (b, w, v) => fx.splashAt(b.x, w.y, b.z, clamp(b.rad * 4 + v * 0.05, 0.2, 1.5));
    this.world.water = (x, z) => fx.waterAt(x, z);
    this.world.onEvict = b => this.evict(b);
    this.group = new THREE.Group(); this.group.name = 'fxDebris';
    this.kinds = {}; this.frames = []; this.batches = []; this.chunks = []; this.hitBudget = 0;
    this.level = fx.level;
  }

  // ------------------------------------------------------------ instanced stock shapes
  kind(name) {
    if (this.kinds[name]) return this.kinds[name];
    const M = MATTER[name] || MATTER.stone, r = makeRng(name.length * 977 + name.charCodeAt(0)), S = new Soup();
    let half;
    const det = this.level === 0 ? 0 : 1;
    if (name === 'brick') { half = [0.115, 0.038, 0.055]; chamferBox(S, ...half, det ? 0.006 : 0, { chip: det ? 0.35 : 0, rand: r }); }
    else if (name === 'wood') {
      half = [0.25, 0.012, 0.04];
      const L = [[-0.25, -0.04], [-0.19, -0.02], [-0.27, 0.0], [-0.2, 0.02], [-0.23, 0.04]], Rr = [[0.2, -0.04], [0.27, -0.02], [0.21, 0.0], [0.25, 0.02], [0.18, 0.04]];
      const T = new Soup(); strip(T, L, Rr, 0.024); swapYZ(T, S);
    } else if (name === 'glass') { half = [0.04, 0.003, 0.03]; const T = new Soup(); prism(T, [[-0.05, -0.02], [0.06, -0.005], [-0.01, 0.035]], 0.006); swapYZ(T, S); }
    else if (name === 'metal') {
      half = [0.1, 0.012, 0.07]; const T = new Soup();
      prism(T, [[-0.1, -0.07], [0.08, -0.06], [0.11, 0.03], [0.02, 0.07], [-0.09, 0.05]], 0.012);
      for (let i = 0; i < T.p.length; i += 3) T.p[i + 2] += T.p[i] * T.p[i] * 3; // bent plate
      swapYZ(T, S);
    } else { half = [0.1, 0.075, 0.09]; lump(S, ...half, r, this.level >= 2 ? 2 : 1); if (this.level >= 2) half = half.map(v => v * 0.95); }
    const g = this.surf.geometry(S);
    if (name === 'glass') g.setAttribute('fxEdge', new THREE.Float32BufferAttribute(S.e.map(v => 0.3 + v * 0.7), 1));
    const mat = name === 'glass' ? this.glassMat() : this.surf.lib(M.mat, name === 'metal' ? { wear: 0.8 } : { grime: 0.4 });
    const mesh = new THREE.InstancedMesh(g, mat, this.world.max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'fxDebris:' + name; mesh.userData.fx = true;
    this.surf.adopt(mesh, { shadow: name !== 'glass' });
    this.group.add(mesh);
    return (this.kinds[name] = { mesh, half, name });
  }

  glassMat(tintc) {
    if (this._glass && !tintc) return this._glass;
    const m = this.level === 0 ? new THREE.MeshBasicMaterial({ color: 0x9fb8c0, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
      : this.surf.custom({ color: tintc || 0x8fa8a8, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 }, 'glass', sh => {
        Object.assign(sh.uniforms, { fxAmb: this.fx.env.u.fxAmb, fxGlow: this.fx.env.u.fxGlow });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fxEdge; varying float vFxEdge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxEdge = fxEdge;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFxEdge; uniform vec3 fxAmb; uniform float fxGlow;')
          .replace('#include <opaque_fragment>', `
{ float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);
  vec3 sp = totalSpecular; float l = dot(sp, vec3(0.33));
  // broken edges carry the green of thick glass and catch every light
  vec3 edgeC = vec3(0.45, 0.75, 0.68) * (fxAmb * 2.5 + 0.06 * fxGlow) + sp;
  outgoingLight = mix(outgoingLight + sp * 1.5 + fxAmb * 0.25, edgeC, vFxEdge);
  diffuseColor.a = clamp(mix(0.16 + fr * 0.6 + l, 0.85, vFxEdge), 0.0, 1.0); }
#include <opaque_fragment>`);
      });
    if (this.level === 0) this.surf.own.add(m);
    if (!tintc) this._glass = m;
    return m;
  }

  body(kind, hx, hy, hz) {
    const M = MATTER[kind] || MATTER.stone, b = this.world.take();
    this.world.shape(b, hx, hy, hz, M.density);
    b.bounce = M.bounce; b.friction = M.friction; b.drag = M.drag; b.float = kind === 'wood' ? 1.3 : 0.15; b.kind = kind;
    b.rest = this.T.debrisRestS * this.fx.rand.range(0.8, 1.2); b.fade = 0; b.owner = null; b.held = false;
    return b;
  }

  // fx.debris({ pos, count, kind, size, vel, spread })
  spawn(o = {}) {
    const { rand } = this.fx, kind = MATTER[o.kind] ? o.kind : 'stone', M = MATTER[kind], K = this.kind(kind);
    const p = vec(o.pos, [0, 0, 0], [0, 0, 0]);
    const want = num(o.count, 10);
    const count = clamp(Math.round(want * Math.min(1, 0.35 + this.budget / 90)), want > 0 ? 1 : 0, Math.ceil(this.budget * 0.75));
    const size = Array.isArray(o.size) ? Math.max(...o.size) : num(o.size, M.size);
    const spread = num(o.spread, 0.3 + size);
    let v, sp;
    if (typeof o.vel === 'number') { v = [0, o.vel * 0.6, 0]; sp = o.vel * 0.6; }
    else if (o.vel) { v = vec(o.vel, [0, 0, 0], [0, 0, 0]); sp = Math.max(1, Math.hypot(...v) * 0.35); }
    else { v = [0, this.T.debrisSpeedMs * 0.7, 0]; sp = this.T.debrisSpeedMs * 0.6; }
    const base = Math.max(...K.half) * 2, out = [];
    const tintc = o.color !== undefined ? _c.set(o.color).toArray() : [1, 1, 1];
    for (let i = 0; i < count; i++) {
      const s = (size / base) * (i === 0 ? 1 : 0.45 + rand() * 0.75);
      const sx = s * rand.range(0.7, 1.2), sy = s * rand.range(0.8, 1.2), sz = s * rand.range(0.8, 1.2);
      const b = this.body(kind, K.half[0] * sx, K.half[1] * sy, K.half[2] * sz);
      _q.setFromEuler(new THREE.Euler(rand() * 6.28, rand() * 6.28, rand() * 6.28));
      b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
      const d = rand.ball();
      this.world.place(b, p[0] + d[0] * spread * 0.5, p[1] + Math.abs(d[1]) * spread * 0.5 + b.rad, p[2] + d[2] * spread * 0.5);
      const k = rand.range(0.5, 1.2);
      b.vx = v[0] * k + d[0] * sp; b.vy = v[1] * k + (d[1] * 0.6 + 0.4) * sp; b.vz = v[2] * k + d[2] * sp;
      const w = 10 * M.spin * clamp(0.2 / size, 0.4, 2); b.wx = rand.s(w); b.wy = rand.s(w); b.wz = rand.s(w);
      if (o.gravity !== undefined) b.gscale = o.gravity;
      if (o.life) b.rest = o.life;
      const t = rand.range(0.7, 1.1);
      b.user = { K, sx, sy, sz, c: [tintc[0] * t, tintc[1] * t, tintc[2] * t] };
      out.push(b);
    }
    return out.length;
  }

  hit(b, v) {
    if (this.hitBudget <= 0) return;
    this.hitBudget--;
    this.fx.debrisHit?.(b, v);
  }
  evict(b) {
    const u = b.user; b.owner = null; if (!u) return;
    if (u.soup) u.dead = true;
    if (u.batch) { u.dead = true; u.batch.left--; u.batch.dirty = true; }
    if (u.obj) { u.obj.removeFromParent(); this.chunks.splice(this.chunks.indexOf(u), 1); }
    b.user = null;
  }

  // ------------------------------------------------------------ shatter
  shatter(target, o = {}) {
    const obj = objOf(target); if (!obj) return NONE;
    const { rand } = this.fx;
    obj.updateWorldMatrix(true, true);
    const kind = MATTER[o.kind] ? o.kind : o.kind === 'glassDust' || o.kind === 'dust' ? 'glass' : guessKind(obj);
    // frame of the object: its own rotation, measured in metres
    obj.matrixWorld.decompose(_p, _q, _s);
    const rot = _q.clone(), inv = new THREE.Matrix4().makeRotationFromQuaternion(rot.clone().invert());
    const box = new THREE.Box3(), meshes = [];
    let tris = 0;
    obj.traverseVisible(c => {
      if (!c.isMesh || !c.geometry?.attributes.position || c.userData.fx) return;
      const g = c.geometry; if (!g.boundingBox) g.computeBoundingBox();
      _m.multiplyMatrices(inv, c.matrixWorld);
      const bb = g.boundingBox.clone().applyMatrix4(_m); box.union(bb);
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n;
      meshes.push({ c, bb, m: _m.clone(), n, mat: [].concat(c.material)[0] });
    });
    const handle = { obj: null, alive: true, kind, pieces: 0, set() { return handle; }, stop: () => this.drop(handle), remove: () => this.drop(handle) };
    obj.removeFromParent();
    if (!meshes.length || box.isEmpty()) { handle.alive = false; return handle; }
    handle.bodies = [];
    const size = box.getSize(new THREE.Vector3()), cl = box.getCenter(new THREE.Vector3());
    const centre = cl.clone().applyQuaternion(rot);
    const C = [centre.x, centre.y, centre.z];
    const P = vec(o.point, [0, 0, 0], C);
    const ext = [size.x, size.y, size.z];
    const order = [0, 1, 2].sort((a, b) => ext[a] - ext[b]); // thin, mid, long
    const thin = order[0];
    const axisW = i => { const v = new THREE.Vector3().setComponent(i, 1).applyQuaternion(rot); return [v.x, v.y, v.z]; };
    let nrm = axisW(thin);
    let dir = o.dir ? dirOf(o.dir, nrm) : null;
    if (!dir) {
      const cam = this.fx.camPos; const toC = [C[0] - cam[0], C[1] - cam[1], C[2] - cam[2]];
      dir = nrm[0] * toC[0] + nrm[1] * toC[1] + nrm[2] * toC[2] < 0 ? nrm.map(v => -v) : nrm.slice();
      if (ext[thin] > ext[order[1]] * 0.5) dir = norm([toC[0], 0.2, toC[2]]);
    }
    if (nrm[0] * dir[0] + nrm[1] * dir[1] + nrm[2] * dir[2] < 0) nrm = nrm.map(v => -v);
    // force: about 1 is a firm blow; larger numbers read as a speed in m/s
    let force = num(o.force, 1); const speed = force <= 3 ? force * this.T.shatterSpeedMs : force;

    const maxDim = ext[order[2]], flat = ext[thin] < Math.max(0.35, ext[order[1]] * 0.3) || (kind === 'brick' && ext[thin] < 0.8);
    const areaM = ext[order[1]] * ext[order[2]];
    const share = clamp(this.budget * (kind === 'glass' ? 0.9 : 0.7), 6, 100);
    const perM = { glass: 40, brick: 60, wood: 14, stone: 16, metal: 8 }[kind];
    const n = Math.round(clamp(o.count ?? areaM * perM + 6, 5, o.count ? this.budget : share));
    const ctx = { kind, P, C, dir, nrm, speed, n, handle, o, R: Math.max(0.2, maxDim * 0.6), gscale: num(o.gravity, 1) };

    if (kind === 'glass' && (o.dust || o.kind === 'glassDust' || o.kind === 'dust')) {
      this.fx.glassCurtain(C, axisW(order[2]), axisW(order[1]), ext[order[2]], ext[order[1]], dir);
      handle.alive = false; return handle;
    }

    const main = meshes.slice().sort((a, b) => vol(b.bb) - vol(a.bb))[0];
    let mat = main.mat, frame = false;
    if (kind === 'glass') {
      const gl = meshes.find(isGlass);
      mat = this.glassMat();
      // a window or glazed door: only the pane breaks
      if (gl && meshes.length > 1 && o.pane !== false && meshes.some(m => m.mat && !isGlass(m))) {
        const gb = new THREE.Box3(); for (const m of meshes) if (isGlass(m)) gb.union(m.bb);
        const gs = gb.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b);
        if (gs[0] < gs[1] * 0.3 || o.pane) { box.copy(gb); frame = true; }
      }
      if (gl && frame) {
        // the frame stays standing, emptied
        for (const m of meshes) if (isGlass(m)) m.c.visible = false;
        this.group.add(obj); obj.matrix.copy(obj.matrixWorld); obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
        handle.obj = obj; this.frames.push(handle);
      }
    } else if (!mat || mat.isShaderMaterial) mat = this.surf.lib(MATTER[kind].mat);
    else if (mat.map && !this.isLib(mat) && kind !== 'brick' && !isBoxy(main) && tris < 30000 && !main.c.isSkinnedMesh && !(flat && kind === 'wood')) {
      // atlas-mapped props keep their own surface: cut the mesh itself
      this.cut(meshes, ctx, rot); this.after(ctx, ext, nrm); return handle;
    }

    const sz = box.getSize(new THREE.Vector3()), e2 = [sz.x, sz.y, sz.z], c2 = box.getCenter(new THREE.Vector3());
    const ord = [0, 1, 2].sort((a, b) => e2[a] - e2[b]);
    if (flat || kind === 'glass' && e2[ord[0]] < e2[ord[1]] * 0.3) {
      // plane axes: u horizontal where possible
      let ia = ord[2], ib = ord[1]; const ic = ord[0];
      if (ia === 1) [ia, ib] = [ib, ia];
      this.slab(ctx, { w: e2[ia], h: e2[ib], th: Math.max(e2[ic], kind === 'glass' ? 0.006 : 0.02), ia, ib, ic, c: c2, rot, mat });
    } else if (meshes.length >= 4 && kind !== 'glass' && kind !== 'brick') {
      this.parts(meshes, ctx);
    } else if (kind === 'glass' || (tris > 200 && tris < 30000 && kind !== 'brick' && !main.c.isSkinnedMesh && meshes.length < 12 && vol(main.bb) > 0 && !isBoxy(main))) {
      if (tris >= 12 && tris < 30000) this.cut(meshes, ctx, rot, kind === 'glass' ? mat : null);
      else this.block(ctx, e2, c2, rot, mat);
    } else this.block(ctx, e2, c2, rot, mat);
    this.after(ctx, ext, nrm);
    return handle;
  }
  isLib(m) { return !!(m.userData?.lib || m.userData?.id || /^lib_/.test(m.name || '')) || this.fx.isLibMat?.(m); }

  after(ctx, ext, nrm) {
    ctx.handle.pieces = ctx.handle.bodies.length;
    this.fx.shatterFx?.(ctx, Math.cbrt(Math.max(1e-4, ext[0] * ext[1] * Math.max(ext[2], 0.05))) , Math.max(...ext), nrm);
  }

  launch(b, ctx, delayK = 1) {
    const { rand } = this.fx, { P, dir, speed, R } = ctx, M = MATTER[ctx.kind];
    let dx = b.x - P[0], dy = b.y - P[1], dz = b.z - P[2]; const d = Math.hypot(dx, dy, dz) || 1e-3; dx /= d; dy /= d; dz /= d;
    const f = Math.exp(-d / (R * 0.8)), k = speed * (0.25 + 0.95 * f) * rand.range(0.6, 1.25);
    const out = speed * 0.35 * (0.3 + f);
    b.vx = dir[0] * k + dx * out + rand.s(0.4); b.vy = dir[1] * k + dy * out + rand.s(0.4) + speed * 0.12 * f; b.vz = dir[2] * k + dz * out + rand.s(0.4);
    const w = (2 + 9 * f) * M.spin * clamp(speed / 5, 0.3, 2);
    b.wx = rand.s(w); b.wy = rand.s(w); b.wz = rand.s(w);
    // pieces far from the blow let go a moment later
    b.delay = ctx.kind === 'glass' ? d * 0.03 * delayK : Math.max(0, d - R * 0.3) * 0.12 * delayK * rand.range(0.6, 1.4);
    if (speed < 0.5) b.delay = rand() * 0.3 + Math.max(0, 1 - (b.y - P[1] + R) / (2 * R)) * 0.2;
    b.gscale = ctx.gscale;
    if (ctx.o.life) b.rest = ctx.o.life;
    ctx.handle.bodies.push(b); b.owner = ctx.handle;
  }

  // Collects unique pieces into one mesh whose vertices follow their bodies.
  batch(mat, pieces, kind) {
    pieces = pieces.filter(p => !p.dead);
    let total = 0; for (const p of pieces) total += p.soup.count;
    if (!total) return;
    const g = this.surf.geometry(null, { dynamic: true, cap: total });
    const lp = new Float32Array(total * 3), ln = new Float32Array(total * 3), uv = g.attributes.uv.array, edge = new Float32Array(total);
    const B = { g, lp, ln, pieces, left: pieces.length, dirty: true, mesh: null };
    let o = 0;
    for (const p of pieces) {
      p.start = o; p.n = p.soup.count; lp.set(p.soup.p, o * 3); ln.set(p.soup.n, o * 3); uv.set(p.soup.uv, o * 2); edge.set(p.soup.e, o);
      o += p.n; p.soup = null; p.batch = B;
    }
    if (kind === 'glass') g.setAttribute('fxEdge', new THREE.BufferAttribute(edge, 1));
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'fxShards'; mesh.userData.fx = true;
    mesh.castShadow = kind !== 'glass' && this.level >= 2; mesh.receiveShadow = this.level >= 1;
    if (kind === 'glass') mesh.renderOrder = 5;
    B.mesh = mesh; this.group.add(mesh); this.batches.push(B);
    this.skin(B, 1);
  }

  slab(ctx, { w, h, th, ia, ib, ic, c, rot, mat }) {
    const { rand } = this.fx, { kind, n } = ctx;
    // basis mapping (u,v,n) -> object local
    const U = new THREE.Vector3().setComponent(ia, 1), V = new THREE.Vector3().setComponent(ib, 1), N = new THREE.Vector3().crossVectors(U, V);
    const basisM = new THREE.Matrix4().makeBasis(U, V, N), q = rot.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(basisM));
    const cw = c.clone().applyQuaternion(rot);
    const lpnt = new THREE.Vector3(...ctx.P).sub(cw).applyQuaternion(q.clone().invert());
    const pieces = [], uvo = [rand() * 4, rand() * 4];
    const add = (soup, cu, cv, hu, hv, ht, cn = 0) => {
      const b = this.body(kind, hu, hv, ht);
      b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w;
      _p.set(cu, cv, cn).applyQuaternion(q).add(cw);
      this.world.place(b, _p.x, _p.y, _p.z);
      b.user = { soup, body: b }; pieces.push(b.user);
      this.launch(b, ctx);
      return b;
    };
    const half = (poly, cc) => { let a = 0, b = 0; for (const p of poly) { a = Math.max(a, Math.abs(p[0] - cc[0])); b = Math.max(b, Math.abs(p[1] - cc[1])); } return [a * 0.8, b * 0.8]; };
    const radius = ctx.o.radius;
    const keep = (cu, cv) => radius && Math.hypot(cu - lpnt.x, cv - lpnt.y) > radius * rand.range(0.8, 1.2);
    const hold = b => { b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.sleep = true; b.delay = 0; b.ghost = true; b.keep = true; b.rest = Infinity; b.held = true; };

    if (kind === 'brick') {
      const layers = th > 0.3 && n > 30 ? 2 : 1, lt = Math.min(th / layers, 0.6);
      for (let L = 0; L < layers; L++) for (const cell of brickPattern(w, h, Math.floor(n / layers), rand)) {
        const S = new Soup();
        chamferBox(S, cell.w / 2 * 0.985, cell.h / 2 * 0.97, lt / 2, this.level ? Math.min(0.008, cell.h * 0.1) : 0, { chip: this.level && cell.w > 0.3 ? 0.25 : 0.12 * !!this.level, rand, uvo: [uvo[0] + cell.u, uvo[1] + cell.v] });
        const b = add(S, cell.u, cell.v, cell.w / 2, cell.h / 2, lt / 2, layers === 2 ? (L - 0.5) * lt : 0);
        if (keep(cell.u, cell.v)) hold(b);
      }
    } else if (kind === 'wood') {
      for (const pc of woodPattern(w, h, lpnt.x, lpnt.y, n, rand)) {
        const cc = centroid(pc.poly), S = new Soup(), t = Math.min(th, 0.12);
        strip(S, pc.left, pc.right, t, cc, uvo);
        const [hu, hv] = half(pc.poly, cc);
        const b = add(S, cc[0], cc[1], hu, hv, t / 2);
        if (keep(cc[0], cc[1])) hold(b);
      }
    } else {
      const polys = kind === 'glass' ? glassPattern(w, h, lpnt.x, lpnt.y, n, rand) : stonePattern(w, h, lpnt.x, lpnt.y, n, rand);
      const t = kind === 'glass' ? clamp(th, 0.004, 0.02) : kind === 'metal' ? Math.min(th, 0.05) : th;
      for (const poly of polys) {
        const cc = centroid(poly), S = new Soup();
        prism(S, poly, t, cc, kind === 'stone' && this.level ? { rough: 0.12, rand, uvo, inset: 0.04 } : { uvo });
        const [hu, hv] = half(poly, cc);
        const b = add(S, cc[0], cc[1], hu, hv, t / 2);
        if (keep(cc[0], cc[1])) hold(b);
      }
    }
    this.batch(mat, pieces, kind);
  }

  // A solid mass broken into a few layers of irregular chunks.
  block(ctx, e, c, rot, mat) {
    const { rand } = this.fx, { kind, n } = ctx;
    const cw = c.clone().applyQuaternion(rot), pieces = [];
    const layers = clamp(Math.round(Math.cbrt(n) * (e[1] / Math.cbrt(e[0] * e[1] * e[2] + 1e-9))), 1, 6);
    const per = Math.max(2, Math.round(n / layers)), lh = e[1] / layers;
    const q = rot.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)); // prism z -> up
    for (let L = 0; L < layers; L++) {
      const y = -e[1] / 2 + (L + 0.5) * lh;
      if (kind === 'wood') {
        for (const pc of woodPattern(e[0], e[2], 0, 0, per, rand)) {
          const cc = centroid(pc.poly), S = new Soup(), t = Math.min(lh, 0.05); strip(S, pc.left, pc.right, t, cc);
          this.chunk(pieces, ctx, S, q, _p.set(cc[0], y, -cc[1]).applyQuaternion(rot).add(cw), pc.poly, cc, t);
        }
        continue;
      }
      const seeds = Array.from({ length: per }, () => [rand.s(e[0] / 2), rand.s(e[2] / 2)]);
      for (const poly of voronoi(e[0], e[2], seeds)) {
        const cc = centroid(poly), S = new Soup();
        if (kind === 'brick') { let a = 0.05, b = 0.05; for (const p of poly) { a = Math.max(a, Math.abs(p[0] - cc[0]) * 0.7); b = Math.max(b, Math.abs(p[1] - cc[1]) * 0.7); } chamferBox(S, a, b, lh / 2, 0.01, { chip: 0.3, rand }); this.chunk(pieces, ctx, S, q, _p.set(cc[0], y, -cc[1]).applyQuaternion(rot).add(cw), [[cc[0] - a, cc[1] - b], [cc[0] + a, cc[1] + b]], cc, lh); continue; }
        prism(S, poly, lh, cc, { rough: kind === 'stone' ? 0.15 : 0.05, rand, inset: kind === 'stone' ? 0.15 : 0.03, uvo: [L * 1.7, 0] });
        this.chunk(pieces, ctx, S, q, _p.set(cc[0], y, -cc[1]).applyQuaternion(rot).add(cw), poly, cc, lh);
      }
    }
    this.batch(mat, pieces, kind);
  }
  chunk(pieces, ctx, S, q, at, poly, cc, t) {
    let a = 0.01, b = 0.01; for (const p of poly) { a = Math.max(a, Math.abs(p[0] - cc[0])); b = Math.max(b, Math.abs(p[1] - cc[1])); }
    const x = at.x, y = at.y, z = at.z;
    const body = this.body(ctx.kind, a * 0.75, b * 0.75, t / 2);
    body.qx = q.x; body.qy = q.y; body.qz = q.z; body.qw = q.w;
    this.world.place(body, x, y, z); body.user = { soup: S, body }; pieces.push(body.user); this.launch(body, ctx);
  }

  // Cut the real surface into patches, each keeping its own texture.
  cut(meshes, ctx, rot, override) {
    const { rand } = this.fx;
    const byMat = new Map();
    for (const m of meshes) { if (m.c.isInstancedMesh || m.c.isSkinnedMesh) continue; const k = override || m.mat; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(m); }
    const totalA = meshes.reduce((s, m) => s + vol(m.bb), 0) || 1;
    let groups = [...byMat.entries()].map(([mat, ms]) => ({ mat, ms, w: ms.reduce((s, m) => s + vol(m.bb), 0) / totalA })).sort((a, b) => b.w - a.w).slice(0, 6);
    for (const G of groups) {
      // gather triangles in world space
      const P = [], N = [], UV = [];
      const nm = new THREE.Matrix3(), v = new THREE.Vector3();
      for (const m of G.ms) {
        const g = m.c.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, idx = g.index;
        nm.getNormalMatrix(m.c.matrixWorld);
        const cnt = idx ? idx.count : pa.count;
        for (let i = 0; i < cnt; i++) {
          const j = idx ? idx.getX(i) : i;
          v.fromBufferAttribute(pa, j).applyMatrix4(m.c.matrixWorld); P.push(v.x, v.y, v.z);
          if (na) { v.fromBufferAttribute(na, j).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); } else N.push(0, 1, 0);
          if (ua) UV.push(ua.getX(j), ua.getY(j)); else UV.push(0, 0);
        }
      }
      let T = subdivide(P, N, UV, Math.max(0.03, ctx.R / Math.sqrt(ctx.n) * 0.9), this.level >= 2 ? 6000 : 2500);
      const nt = T.p.length / 9; if (!nt) continue;
      const k = clamp(Math.round(ctx.n * G.w), 2, Math.max(2, nt));
      const cen = i => [(T.p[i * 9] + T.p[i * 9 + 3] + T.p[i * 9 + 6]) / 3, (T.p[i * 9 + 1] + T.p[i * 9 + 4] + T.p[i * 9 + 7]) / 3, (T.p[i * 9 + 2] + T.p[i * 9 + 5] + T.p[i * 9 + 8]) / 3];
      const seeds = Array.from({ length: k }, () => cen(rand.int(nt)));
      const cells = seeds.map(() => ({ s: new Soup(), lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
      const stretch = ctx.kind === 'wood' ? [0.35, 1.5, 1.5] : [1, 1, 1];
      for (let i = 0; i < nt; i++) {
        const c = cen(i); let best = 0, bd = 1e18;
        for (let s = 0; s < k; s++) { const d = ((c[0] - seeds[s][0]) * stretch[0]) ** 2 + ((c[1] - seeds[s][1]) * stretch[1]) ** 2 + ((c[2] - seeds[s][2]) * stretch[2]) ** 2; if (d < bd) { bd = d; best = s; } }
        const C = cells[best];
        for (let j = 0; j < 9; j++) { const val = T.p[i * 9 + j], a = j % 3; C.s.p.push(val); C.s.n.push(T.n[i * 9 + j]); if (val < C.lo[a]) C.lo[a] = val; if (val > C.hi[a]) C.hi[a] = val; }
        for (let j = 0; j < 6; j++) C.s.uv.push(T.uv[i * 6 + j]);
        C.s.e.push(0, 0, 0);
      }
      const pieces = [];
      for (const C of cells) {
        if (!C.s.count) continue;
        const c = [0, 1, 2].map(a => (C.lo[a] + C.hi[a]) / 2), h = [0, 1, 2].map(a => Math.max(0.006, (C.hi[a] - C.lo[a]) / 2));
        const S = C.s; for (let i = 0; i < S.p.length; i++) S.p[i] -= c[i % 3];
        if (!override) thicken(S, clamp(Math.min(...h) * 0.5 + 0.01, 0.008, 0.05));
        else for (let i = 0; i < S.e.length; i++) S.e[i] = 0.25;
        const b = this.body(ctx.kind, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8);
        this.world.place(b, c[0], c[1], c[2]); b.user = { soup: S, body: b }; pieces.push(b.user); this.launch(b, ctx);
      }
      this.batch(G.mat, pieces, override ? 'glass' : ctx.kind === 'glass' ? 'stone' : ctx.kind);
    }
  }

  // An assembly comes apart into the parts it was built from.
  parts(meshes, ctx) {
    const list = meshes.filter(m => !m.c.isSkinnedMesh && !m.c.isInstancedMesh).sort((a, b) => vol(b.bb) - vol(a.bb));
    const keepN = Math.min(list.length, Math.max(4, Math.floor(this.budget * 0.5)));
    list.slice(0, keepN).forEach(m => {
      const c = m.c, g = c.geometry, bb = g.boundingBox;
      c.matrixWorld.decompose(_p, _q, _s);
      const ctr = bb.getCenter(new THREE.Vector3()).applyMatrix4(c.matrixWorld), hs = bb.getSize(new THREE.Vector3()).multiply(_s).multiplyScalar(0.5);
      const holder = new THREE.Group(), copy = new THREE.Mesh(g, c.material);
      copy.castShadow = c.castShadow; copy.receiveShadow = c.receiveShadow;
      copy.matrixAutoUpdate = false;
      // holder sits at the centre with the part's rotation
      const inv = new THREE.Matrix4().compose(ctr, _q, new THREE.Vector3(1, 1, 1)).invert();
      copy.matrix.multiplyMatrices(inv, c.matrixWorld);
      holder.add(copy); holder.userData.fx = true;
      const b = this.body(ctx.kind, Math.abs(hs.x) * 0.9, Math.abs(hs.y) * 0.9, Math.abs(hs.z) * 0.9);
      b.qx = _q.x; b.qy = _q.y; b.qz = _q.z; b.qw = _q.w;
      this.world.place(b, ctr.x, ctr.y, ctr.z);
      b.user = { obj: holder, body: b }; this.chunks.push(b.user); this.group.add(holder);
      holder.position.copy(ctr); holder.quaternion.copy(_q);
      this.launch(b, ctx);
    });
  }

  drop(h) {
    if (h.obj) { h.obj.removeFromParent(); h.obj = null; const i = this.frames.indexOf(h); if (i >= 0) this.frames.splice(i, 1); }
    if (!h.alive) return; h.alive = false;
    for (const b of h.bodies || []) if (b.on && b.owner === h) { this.evict(b); b.on = false; b.owner = null; }
    h.bodies = [];
  }

  // ------------------------------------------------------------ per frame
  update(dt) {
    this.hitBudget = 6;
    this.world.piling = this.T.on.piling && this.level > 0;
    if (dt > 0) this.world.update(dt);
    const a = this.world.alpha, fadeS = this.T.debrisFadeS;
    for (const k in this.kinds) this.kinds[k].mesh.count = 0;
    for (const b of this.world.bodies) {
      if (!b.on || !b.user) continue;
      if (b.age > b.rest || (b.gscale < 0.5 && b.age > 8)) {
        b.fade += dt / fadeS;
        if (b.fade >= 1) { this.evict(b); b.on = false; b.owner = null; continue; }
      }
      const u = b.user;
      if (u.batch) { if (!b.sleep || b.fade > 0 || !u.drawn) u.batch.dirty = true; continue; }
      _p.set(b.px + (b.x - b.px) * a, b.py + (b.y - b.py) * a, b.pz + (b.z - b.pz) * a);
      _q.set(b.pqx, b.pqy, b.pqz, b.pqw); _q2.set(b.qx, b.qy, b.qz, b.qw); _q.slerp(_q2, a);
      const f = 1 - b.fade * b.fade;
      if (u.obj) { u.obj.position.copy(_p); u.obj.position.y -= b.fade * b.hy * 2; u.obj.quaternion.copy(_q); u.obj.scale.setScalar(Math.max(0.01, f)); continue; }
      const mesh = u.K.mesh, i = mesh.count++;
      _m.compose(_p, _q, _s.set(u.sx * f, u.sy * f, u.sz * f));
      mesh.setMatrixAt(i, _m); mesh.instanceColor.setXYZ(i, u.c[0], u.c[1], u.c[2]);
    }
    for (const k in this.kinds) {
      const mesh = this.kinds[k].mesh; mesh.visible = mesh.count > 0;
      if (mesh.count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    }
    for (let i = this.batches.length - 1; i >= 0; i--) {
      const B = this.batches[i];
      if (B.left <= 0) { this.freeBatch(B); this.batches.splice(i, 1); continue; }
      if (B.dirty) this.skin(B, a);
    }
  }
  skin(B, a) {
    const P = B.g.attributes.position.array, N = B.g.attributes.normal.array, lp = B.lp, ln = B.ln;
    for (const p of B.pieces) {
      const s = p.start * 3, e = s + p.n * 3;
      if (p.dead) { if (!p.gone) { P.fill(0, s, e); p.gone = true; } continue; }
      const b = p.body;
      if (b.sleep && p.drawn === 2 && !b.fade) continue;
      p.drawn = b.sleep ? 2 : 1;
      _q.set(b.pqx, b.pqy, b.pqz, b.pqw); _q2.set(b.qx, b.qy, b.qz, b.qw); _q.slerp(_q2, a);
      const f = 1 - b.fade * b.fade;
      _m.makeRotationFromQuaternion(_q); const m = _m.elements;
      const x = b.px + (b.x - b.px) * a, y = b.py + (b.y - b.py) * a, z = b.pz + (b.z - b.pz) * a;
      for (let i = s; i < e; i += 3) {
        const vx = lp[i] * f, vy = lp[i + 1] * f, vz = lp[i + 2] * f;
        P[i] = m[0] * vx + m[4] * vy + m[8] * vz + x; P[i + 1] = m[1] * vx + m[5] * vy + m[9] * vz + y; P[i + 2] = m[2] * vx + m[6] * vy + m[10] * vz + z;
        const nx = ln[i], ny = ln[i + 1], nz = ln[i + 2];
        N[i] = m[0] * nx + m[4] * ny + m[8] * nz; N[i + 1] = m[1] * nx + m[5] * ny + m[9] * nz; N[i + 2] = m[2] * nx + m[6] * ny + m[10] * nz;
      }
    }
    B.g.attributes.position.needsUpdate = true; B.g.attributes.normal.needsUpdate = true; B.dirty = false;
  }
  freeBatch(B) { B.mesh.removeFromParent(); B.g.dispose(); }
  clear() {
    for (const B of this.batches) this.freeBatch(B);
    for (const u of this.chunks) u.obj.removeFromParent();
    for (const b of this.world.bodies) { if (b.owner) { b.owner.alive = false; b.owner = null; } }
    for (const h of this.frames) { h.obj?.removeFromParent(); h.obj = null; }
    this.frames.length = 0; this.batches.length = 0; this.chunks.length = 0; this.world.clear();
    for (const k in this.kinds) { this.kinds[k].mesh.count = 0; this.kinds[k].mesh.visible = false; }
  }
  dispose() { this.clear(); for (const k in this.kinds) { const m = this.kinds[k].mesh; m.geometry.dispose(); m.dispose(); } this.group.removeFromParent(); }
}

const vol = bb => { const x = bb.max.x - bb.min.x, y = bb.max.y - bb.min.y, z = bb.max.z - bb.min.z; return x * y + y * z + x * z + 1e-6; };
const isGlass = m => !!m.mat && (m.mat.transparent || m.mat.transmission > 0.3 || /glass/i.test(`${m.mat.name} ${m.c.name} ${m.mat.userData?.id || ''}`));
const isBoxy = m => m.n <= 12 || /Box/.test(m.c.geometry.type) || m.c.userData.box;

function swapYZ(T, S) { // prism plane xy -> xz, keeping the winding
  for (let i = 0; i < T.p.length; i += 3) { S.p.push(T.p[i], T.p[i + 2], -T.p[i + 1]); S.n.push(T.n[i], T.n[i + 2], -T.n[i + 1]); }
  S.uv.push(...T.uv); S.e.push(...T.e);
}

// Split long triangles so that patches have something to be cut from.
function subdivide(P, N, UV, maxLen, cap) {
  let tris = [];
  for (let i = 0; i < P.length / 9; i++) tris.push([0, 1, 2].map(k => [P[i * 9 + k * 3], P[i * 9 + k * 3 + 1], P[i * 9 + k * 3 + 2], N[i * 9 + k * 3], N[i * 9 + k * 3 + 1], N[i * 9 + k * 3 + 2], UV[i * 6 + k * 2], UV[i * 6 + k * 2 + 1]]));
  const out = [], L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  while (tris.length) {
    const t = tris.pop();
    const l = [L(t[0], t[1]), L(t[1], t[2]), L(t[2], t[0])], i = l[0] > l[1] ? (l[0] > l[2] ? 0 : 2) : (l[1] > l[2] ? 1 : 2);
    if (l[i] > maxLen && out.length + tris.length < cap) {
      const a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3], m = a.map((v, k) => (v + b[k]) / 2);
      tris.push([a, m, c], [m, b, c]);
    } else out.push(t);
  }
  const r = { p: [], n: [], uv: [] };
  for (const t of out) for (const v of t) { r.p.push(v[0], v[1], v[2]); r.n.push(v[3], v[4], v[5]); r.uv.push(v[6], v[7]); }
  return r;
}

// Give an open patch a back and a rim so that it reads as solid.
function thicken(S, t) {
  const n = S.p.length, key = i => `${Math.round(S.p[i] * 500)},${Math.round(S.p[i + 1] * 500)},${Math.round(S.p[i + 2] * 500)}`;
  const edges = new Map();
  for (let i = 0; i < n; i += 9) for (let k = 0; k < 3; k++) {
    const a = i + k * 3, b = i + ((k + 1) % 3) * 3, ka = key(a), kb = key(b);
    if (edges.has(kb + '|' + ka)) edges.delete(kb + '|' + ka); else edges.set(ka + '|' + kb, [a, b]);
  }
  if (!edges.size) return;
  const back = i => [S.p[i] - S.n[i] * t, S.p[i + 1] - S.n[i + 1] * t, S.p[i + 2] - S.n[i + 2] * t];
  const fr = i => [S.p[i], S.p[i + 1], S.p[i + 2]], uv = i => [S.uv[(i / 3) * 2], S.uv[(i / 3) * 2 + 1]];
  const rim = [...edges.values()].map(([a, b]) => [fr(a), back(a), back(b), fr(b), uv(a), uv(b)]);
  for (let i = 0; i < n; i += 9) for (const k of [0, 2, 1]) { const j = i + k * 3; S.p.push(...back(j)); S.n.push(-S.n[j], -S.n[j + 1], -S.n[j + 2]); S.uv.push(...uv(j)); S.e.push(1); }
  for (const [a, b, c, d, ua, ub] of rim) S.quad(a, b, c, d, ua, ua, ub, ub, 1);
}
