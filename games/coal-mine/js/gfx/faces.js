// The working faces: a skin of coal with sockets, the lumps seated in them,
// spreading cracks and the glint of the cleat.
import * as THREE from 'three';
import * as M from '../mine.js';
import { SHAPES, decode, rng } from '../coal.js';
import { berth } from '../sim.js';
import { slotWork } from '../pit.js';
import { L } from './build.js';
import { lumpGeometry, shapeField } from './lumps.js';
import { noise3, fbm3 } from './noise.js';

const fields = new Map();
const fieldOf = (s) => { if (!fields.has(s)) fields.set(s, shapeField(s)); return fields.get(s); };

export class Faces {
  constructor(engine) {
    this.e = engine;
    this.detail = engine.q.cheap ? 0.12 : engine.q.maxL >= 5 ? 0.06 : 0.085;
    this.list = M.FACES.map((f) => {
      const g = new THREE.Group();
      g.position.set(f.x, f.y, f.z); g.rotation.y = Math.atan2(f.nx, f.nz);
      const d = engine.addDynamic(g, { r: 2.5, bakeK: 1.2 });
      const skin = new THREE.Mesh(new THREE.BufferGeometry(), d.mat());
      g.add(skin);
      const slots = M.SLOTS.filter((s) => s.face === f.id).map((s) => {
        const m = new THREE.Mesh(new THREE.BufferGeometry(), d.mat({ crack: true }));
        m.visible = false; g.add(m);
        return { s, m, code: -1, gen: -1, shake: 0, out: 0 };
      });
      return { f, g, d, skin, slots, key: '' };
    });
    // the glint of the cleat and the pick reticle
    this.glintU = { t: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Color(1, 0.8, 0.5) } };
    this.glint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: this.glintU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float t, a; uniform vec3 c; varying vec2 vUv;
        void main(){ float r = length(vUv); float ring = smoothstep(.05,.0,abs(r-(.62+.05*sin(t*5.))));
        float ang = atan(vUv.y,vUv.x); float dash = step(.0, sin(ang*4.+t*1.5));
        float core = exp(-r*r*30.)*.9; float star = max(exp(-abs(vUv.x)*40.)*exp(-abs(vUv.y)*4.), exp(-abs(vUv.y)*40.)*exp(-abs(vUv.x)*4.));
        gl_FragColor = vec4(c*(ring*(.3+.7*dash)*.9 + core*.5 + star*.5)*a, 1.); }`,
    }));
    this.glint.visible = false; this.glint.renderOrder = 5;
    this.reticle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(1, 1, 1) } }, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv*2.-1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 c; varying vec2 vUv; void main(){ vec2 p=abs(vUv); float r=length(vUv);
        float tick = (min(p.x,p.y)<.07 && max(p.x,p.y)>.45 && max(p.x,p.y)<.95) ? 1. : 0.; float dt = smoothstep(.16,.1,r);
        float sh = (min(p.x,p.y)<.14 && max(p.x,p.y)>.38) || r<.24 ? .5 : 0.;
        float a=max(tick,dt); gl_FragColor = vec4(mix(vec3(0),c*1.5,a), max(a,sh)); }`,
    }));
    this.reticle.visible = false; this.reticle.renderOrder = 6; this.reticle.scale.setScalar(0.11);
  }

  buildSkin(F, world) {
    const f = F.f, hw = M.FACE_W / 2 + 0.5, top = f.h + 0.45, st = this.detail;
    const socks = F.slots.map((sl) => {
      const code = world.slots[sl.s.id][0];
      return { b: berth(sl.s.id, code), fl: fieldOf(decode(code).shape) };
    });
    const nu = Math.ceil((hw * 2) / st), nv = Math.ceil((top + 0.2) / st), W = nu + 1;
    const seed = f.id * 7.3, r = rng(f.id + 100);
    // Beds of differing hardness, each broken into blocks along the cleat.
    const beds = []; let y = -0.3;
    while (y < top + 0.3) {
      const th = 0.12 + r() * 0.3, cuts = []; let x = -hw - r();
      while (x < hw + 0.5) { cuts.push({ x, z: r() * 0.09, tilt: (r() - 0.5) * 0.25, tone: 0.7 + r() * 0.6, dull: r() }); x += 0.25 + r() * 0.6; }
      beds.push({ y, th, z: r() * 0.08, cuts, dip: (r() - 0.5) * 0.3 }); y += th;
    }
    const pos = new Float32Array(W * (nv + 1) * 3), col = new Float32Array(W * (nv + 1) * 3), rgh = new Float32Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = -hw + (i / nu) * hw * 2, v = -0.2 + (j / nv) * (top + 0.2), k = j * W + i;
      const wv = v + noise3(u * 0.8 + seed, 0.5, 2) * 0.12 + u * 0.03;
      let bi = 0; while (bi < beds.length - 1 && beds[bi + 1].y < wv) bi++;
      const B = beds[bi], bt = (wv - B.y) / B.th;
      const wu = u + noise3(v * 3, seed, 1) * 0.05;
      let ci = 0; while (ci < B.cuts.length - 1 && B.cuts[ci + 1].x < wu) ci++;
      const C = B.cuts[ci], cw = (B.cuts[ci + 1] ? B.cuts[ci + 1].x : C.x + 0.5) - C.x, ct = (wu - C.x) / cw;
      const lipE = Math.min(bt, 1 - bt) * B.th, cutE = Math.min(ct, 1 - ct) * cw;
      const groove = Math.min(1, lipE / 0.035) * 0.6 + Math.min(1, cutE / 0.03) * 0.4;
      let z = 0.06 + B.z + C.z + (ct - 0.5) * C.tilt * cw + (bt - 0.5) * B.dip * B.th - (1 - groove) * 0.05;
      z += fbm3(u * 1.2 + seed, v * 1.2, 1, 2) * 0.10 + noise3(u * 7, v * 7, seed) * 0.012;
      const edge = Math.max(0, Math.abs(u) - hw + 0.8);
      z += edge * edge * 1.5;
      let sk = 0, halo = 0;
      for (const { b, fl } of socks) {
        const lx = (u - b.u) / b.k + fl.w / 2, ly = (v - b.v) / b.k + fl.h / 2;
        if (lx < -2.5 || ly < -2.5 || lx > fl.w + 2.5 || ly > fl.h + 2.5) continue;
        const d = fl.f(lx, ly) * b.k + noise3(u * 8, v * 8, seed) * 0.025;
        const near = 1 - Math.min(1, Math.max(0, d / 0.35));
        z += (0.13 - z) * near * 0.75;
        sk = Math.max(sk, 1 - Math.min(1, Math.max(0, (d - 0.0) / 0.07)));
        halo = Math.max(halo, 1 - Math.min(1, Math.max(0, d / 0.2)));
      }
      z = z * (1 - sk) + 0.01 * sk;
      if (v > top - 0.35) z -= (v - (top - 0.35)) * 1.6;
      pos[k * 3] = u; pos[k * 3 + 1] = v; pos[k * 3 + 2] = Math.max(0.01, z);
      // dusty matrix, so the bright coal stands out of it
      const dust = (0.55 + 0.45 * groove) * C.tone * (1 - 0.8 * halo) * (1 - 0.7 * sk) * (0.5 + 0.5 * Math.min(1, (v + 0.2) / 0.7));
      col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = dust;
      rgh[k] = C.dull;
    }
    const idx = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const n = W * (nv + 1), uv = new Float32Array(n * 2), surf = new Float32Array(n * 4);
    const deep = f.district === 4, wet = f.district === 2;
    for (let k = 0; k < n; k++) {
      // Unwrap along the curled sides and the top so the grain keeps its scale there.
      const u = pos[k * 3], v = pos[k * 3 + 1], e = Math.max(0, Math.abs(u) - hw + 0.8), curl = e * e * 1.5;
      const arc = e > 0 ? (e * Math.sqrt(1 + 9 * e * e) + Math.asinh(3 * e) / 3) / 2 - e : 0;
      uv[k * 2] = (u + Math.sign(u) * arc) * 0.7 + (pos[k * 3 + 2] - curl) * 0.4 + seed;
      uv[k * 2 + 1] = (v + Math.max(0, v - (top - 0.35)) * 0.9) * 0.7;
      const t = 1.5 * col[k * 3];
      col[k * 3] = t * (deep ? 0.9 : 1.0); col[k * 3 + 1] = t; col[k * 3 + 2] = t * (deep ? 1.15 : 1.05);
      surf[k * 4] = L.coal; surf[k * 4 + 1] = (wet ? 0.75 : 1.05) + rgh[k] * 0.3 - (deep ? 0.2 : 0);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
    g.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    F.skin.geometry.dispose();
    F.skin.geometry = g;
  }

  sync(world, camPos, dt, focus) {
    for (const F of this.list) {
      const near = Math.hypot(F.f.x - camPos.x, F.f.z - camPos.z) < 32;
      F.g.visible = near;
      if (!near) continue;
      const key = F.slots.map((sl) => world.slots[sl.s.id][0] + '/' + world.slots[sl.s.id][2]).join();
      if (key !== F.key) { F.key = key; this.buildSkin(F, world); }
      for (const sl of F.slots) {
        const [code, left, gen] = world.slots[sl.s.id];
        if (sl.code !== code || sl.gen !== gen) {
          const fresh = sl.gen >= 0 && sl.gen !== gen;
          sl.code = code; sl.gen = gen;
          sl.m.geometry = lumpGeometry(code, this.e.q.cheap ? 3 : 6);
          sl.b = berth(sl.s.id, code);
          sl.m.scale.set(sl.b.k, sl.b.k, sl.b.k * 1.25);
          sl.grow = fresh ? 0 : 1;
        }
        sl.m.visible = left > 0;
        if (left <= 0) continue;
        const frac = 1 - left / slotWork(sl.s.id, code);
        sl.grow = Math.min(1, (sl.grow ?? 1) + dt * 0.8);
        sl.shake = Math.max(0, sl.shake - dt * 5);
        const hang = left <= 1 ? 1 : 0;
        const lev = focus && focus.slot === sl.s.id ? focus.lever || 0 : 0;
        sl.out += ((frac * 0.05 + hang * 0.03 + lev * 0.08) - sl.out) * Math.min(1, dt * 10);
        const jit = sl.shake * 0.012 + lev * 0.006;
        const t = this.e.time * 60;
        sl.m.position.set(sl.b.u + Math.sin(t * 1.3) * jit, sl.b.v + Math.cos(t * 1.7) * jit - lev * 0.02, 0.18 + sl.out - (1 - sl.grow) * 0.25);
        // a faint rim so the workable coal reads against the seam
        const rim = (focus && focus.reticle !== false && focus.face === F.f.id ? (focus.slot === sl.s.id ? 0.1 : 0.04) : 0.025) * (0.85 + 0.15 * Math.sin(this.e.time * 2.2 + sl.s.id));
        sl.m.material.uniforms.uGlow.value.setRGB(rim, rim * 0.72, rim * 0.45);
        const shp = SHAPES[decode(code).shape];
        sl.m.material.uniforms.uCrack.value.set(frac, sl.hitU ?? 0, sl.hitV ?? 0, 1.2 + Math.max(shp.w, shp.h) * 0.9);
        sl.m.material.uniforms.uFlash.value.set(1.0, 0.7, 0.4, Math.min(1, sl.shake) * 0.07 * (this.flashK ?? 1) + hang * (0.05 + 0.04 * Math.sin(this.e.time * 6)));
        sl.m.rotation.set(lev * 0.25 + hang * 0.05, 0, hang ? Math.sin(sl.s.id) * 0.04 + lev * 0.05 : 0);
      }
    }
  }
  strike(id, u, v, k = 1) {
    const sl = this.slot(id);
    sl.shake = k;
    if (sl.b && sl.hitU === undefined || sl.hitGen !== sl.gen) { if (sl.b) { sl.hitU = (u - sl.b.u) / sl.b.k * 0.5; sl.hitV = (v - sl.b.v) / sl.b.k * 0.5; sl.hitGen = sl.gen; } }
  }
  slot(id) { const s = M.SLOTS[id]; return this.list[s.face].slots[s.i]; }

  // focus: {face, slot, u, v, cleat:{u,v}, r, frac, onCleat}
  aim(focus, world) {
    if (!focus) { this.glint.visible = this.reticle.visible = false; return; }
    const F = this.list[focus.face];
    if (this.reticle.parent !== F.g) F.g.add(this.glint, this.reticle);
    this.reticle.visible = focus.reticle !== false;
    this.reticle.position.set(focus.u, focus.v, 0.32);
    this.reticle.material.uniforms.c.value.setRGB(...(focus.onCleat ? [1, 0.75, 0.3] : focus.valid ? [1, 1, 1] : [1, 0.3, 0.25]));
    const sl = focus.slot >= 0 ? this.slot(focus.slot) : null;
    const on = sl && sl.b && world.slots[focus.slot][1] > 0;
    this.glint.visible = !!on && !!focus.cleat;
    if (!on) return;
    const z = sl.m.position.z + sl.m.geometry.userData.thick * sl.b.k * 1.25;
    this.reticle.position.z = z + 0.02;
    if (focus.cleat) {
      this.glint.position.set(focus.cleat.u, focus.cleat.v, z + 0.02);
      this.glint.scale.setScalar(focus.r * 2.6);
      this.glintU.t.value = this.e.time;
    }
  }
}
