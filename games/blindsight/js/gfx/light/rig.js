// A baked place at runtime: binds its light to materials, lights what moves through it, and animates its groups.
import * as THREE from '../three.js';
import { pack, tex, image, release } from '../assets.js';
import { makeSample } from '../core/lighting.js';
import { hub } from '../core/hub.js';
import { G, bind, MAX_PROBES, MAX_LAMPS } from './shade.js';
import { Volume, probeTexture, undelta, decode, lum } from './field.js';
import { LIGHT as T } from './tuning.js';

const _i = new Float32Array(12), _d = new Float32Array(12), _v = new THREE.Vector3();
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

// How an animated group breathes. flicker and pulse take true or a number (depth 0..1, or { depth, hz }).
export function groupLevel(g, t, i, comfort = 1) {
  let k = 1;
  if (g.flicker) {
    const depth = (typeof g.flicker === 'number' ? g.flicker : g.flicker.depth ?? 0.5) * comfort, hz = Math.min(3, g.flicker.hz ?? 2.5);
    const s = t * hz + i * 7.3, a = Math.floor(s), f = s - a, n = hash(a) + (hash(a + 1) - hash(a)) * f * f * (3 - 2 * f);
    const hum = 0.5 + 0.5 * Math.sin(t * T.flickerHz * 0.37 + i) * Math.sin(t * 1.3 + i * 2);
    k *= 1 - depth * (Math.max(0, 0.45 - n) * 2.2 * 0.8 + hum * 0.15);
  }
  if (g.pulse) {
    const depth = (typeof g.pulse === 'number' ? g.pulse : g.pulse.depth ?? 1 - T.pulseLow) * (0.3 + 0.7 * comfort), hz = Math.min(2, g.pulse.hz ?? 0.6);
    k *= 1 - depth * (0.5 - 0.5 * Math.cos(t * hz * Math.PI * 2 + i));
  }
  return Math.max(0, k);
}

export class Rig {
  static async load(file) {
    const pk = await pack(file), files = [file];
    const L = f => { if (!f) return null; files.push(f); return tex(f, { srgb: false, repeat: false, flip: false }); };
    const [maps, pimg] = await Promise.all([
      Promise.all((pk.lightmaps || []).map(async m => { const [map, dir, grp] = await Promise.all([L(m.map), L(m.dir), L(m.grp)]); for (const t of [map, dir, grp]) if (t) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; } return { ...m, map, dir, grp }; })),
      pk.probes ? image(pk.probes.map) : null]);
    return new Rig(pk, maps, pimg && probeTexture(pimg, pk.probes), files);
  }
  constructor(pk, maps, probes, files) {
    Object.assign(this, { pk, maps, probes, files, own: [], cache: new Map(), gain: pk.gain ?? 1, live: 1, spec: pk.spec ?? 1, t: 0, since: 0 });
    this.o = { ...T, ...(pk.runtime || {}) };
    this.vol = pk.volume ? new Volume(pk) : null;
    this.level = Math.max(0.02, pk.level || 0.5);
    this.groups = (pk.groups || []).map(g => ({ ...g, user: 1, k: 1, mats: [] }));
    this.tint = new THREE.Color(1, 1, 1);
    this.keyDir = new THREE.Vector3(0, 1, 0); this.keyOn = 0; this.mem = new WeakMap();
    this.provider = this.vol && { sample: (pos, out = makeSample(), o) => this.sample(pos, out, o), rig: this };
    if (pk.vertex) this.vl = undelta(pk.v.vl, pk.vertex.n, pk.vertex.w);
  }
  get total() { return this.gain * this.live; }

  // ---- binding
  material(m, mode, clone) {
    if (!m?.isMeshStandardMaterial || m.userData.bs || m.userData.noBake) return m;
    const k = m.uuid + mode.mode + (mode.id ?? '');
    if (!this.cache.has(k)) { const c = clone(m); bind(c, { sun: !!this.pk.sun, lean: hub.level < 2, ...mode }); this.cache.set(k, c); this.own.push(c); }
    return this.cache.get(k);
  }
  bindSet(h, clone) {
    const pk = this.pk, V = pk.vertex;
    let top = 1, enc = null;
    if (V) { top = decode(255, V.scale); enc = Uint8Array.from({ length: 256 }, (_, i) => Math.round(Math.sqrt(Math.sqrt(decode(i, V.scale) / top)) * 255)); }
    const gnames = this.groups.map(g => g.name);
    for (const { mesh, p, i, desc, descs } of h.pieces) {
      const b = pk.bind?.[i], geo = mesh.geometry; let mode = null;
      if (b?.map !== undefined && geo.attributes.uv1 && this.maps[b.map]) mode = { mode: 'map', id: b.map, ...this.maps[b.map] };
      else if (b?.v && V) {
        const [a, n] = b.v, cnt = geo.attributes.position.count, map = geo.attributes.bsv;
        if (map || cnt === n) {
          const w = V.w, E = new Uint8Array(cnt * 4), D = new Int8Array(cnt * 3), Gr = w > 7 ? new Uint8Array(cnt * 3) : null, s = this.vl;
          for (let j = 0; j < cnt; j++) {
            const o = (a + (map ? Math.min(n - 1, Math.round(map.getX(j))) : j)) * w;
            E[j * 4] = enc[s[o]]; E[j * 4 + 1] = enc[s[o + 1]]; E[j * 4 + 2] = enc[s[o + 2]]; E[j * 4 + 3] = s[o + 3];
            for (let c = 0; c < 3; c++) { D[j * 3 + c] = Math.max(-127, s[o + 4 + c] - 128); if (Gr) Gr[j * 3 + c] = s[o + 7 + c]; }
          }
          geo.setAttribute('bakeE', new THREE.BufferAttribute(E, 4, true)); geo.setAttribute('bakeD', new THREE.BufferAttribute(D, 3, true));
          if (Gr) geo.setAttribute('bakeG', new THREE.BufferAttribute(Gr, 3, true));
          mode = { mode: 'vertex', scale: top, groups: !!Gr };
        }
      }
      if (!mode && this.vol && p.lit !== 'none') mode = { mode: 'volume' };
      const one = (m, d) => {
        const gi = gnames.indexOf(p.group ?? d?.group);
        if (gi >= 0 && (m.isMeshBasicMaterial || m.emissive)) { // glowing parts follow their group
          const k = m.uuid + 'g' + gi;
          if (!this.cache.has(k)) {
            const c = clone(m); if (mode && c.isMeshStandardMaterial) bind(c, { sun: !!pk.sun, lean: hub.level < 2, ...mode });
            this.groups[gi].mats.push({ m: c, base: c.isMeshBasicMaterial ? c.color.clone() : c.emissiveIntensity }); this.cache.set(k, c); this.own.push(c);
          }
          return this.cache.get(k);
        }
        return mode ? this.material(m, mode, clone) : m;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m, j) => one(m, descs?.[j])) : one(mesh.material, desc);
      // indoors the set's own shadows are baked; only what moves casts live ones
      if (!pk.sun) mesh.castShadow = false;
    }
    this.vl = null;
  }
  // Lights anything else standing in the place from the volume.
  bindTree(root, clone, skip) {
    if (!this.vol) return;
    const walk = o => {
      if (o === skip || o.userData.noBake) return;
      const mode = { mode: this.pk.hybrid ? 'hybrid' : 'volume' };
      if (o.isMesh && !o.isSkinnedMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(m => this.material(m, mode, clone)) : this.material(o.material, mode, clone);
      if (!this.pk.sun && o.isMesh) o.castShadow = false;
      for (const c of o.children) walk(c);
    };
    walk(root);
  }

  // ---- taking over the shared uniforms
  activate(R) {
    this.R = R; const V = this.vol;
    if (V) {
      const { min, step, dims } = V.V; G.tBsVol.value = V.texture();
      G.uBsVolMin.value.set(min[0] - step[0] / 2, min[1] - step[1] / 2, min[2] - step[2] / 2);
      G.uBsVolInv.value.set(1 / (dims[0] * step[0]), 1 / (dims[1] * step[1]), 1 / (dims[2] * step[2]));
      G.uBsVolZ.value.set(0.5 / dims[2], 1 / V.slabs); G.uBsVol.value = 1;
    }
    G.uBsPA.value.w = 0;
    if (this.probes) {
      const P = this.probes, list = this.pk.probes.list.slice(0, MAX_PROBES); G.tBsProbe.value = P.t;
      P.rects.forEach((r, i) => G.uBsPL.value[i].fromArray(r)); G.uBsPA.value.set(1 / P.w, 1 / P.h, P.band, list.length);
      list.forEach((p, i) => {
        G.uBsPP.value[i].set(p.pos[0], p.pos[1], p.pos[2], p.ref);
        const b = p.box || [p.pos[0] - 1e3, p.pos[1] - 1e3, p.pos[2] - 1e3, p.pos[0] + 1e3, p.pos[1] + 1e3, p.pos[2] + 1e3];
        G.uBsPLo.value[i].set(b[0], b[1], b[2], p.box ? Math.cbrt((b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2])) * 0.05 : 50); G.uBsPHi.value[i].set(b[3], b[4], b[5], p.box ? 1 : 0);
      });
    }
    this.glows = []; R.glows = this.glows;
    this.push();
  }
  deactivate() {
    if (this.R) this.R.glows = null; G.uBsVol.value = 0; G.uBsPA.value.w = 0; G.tBsVol.value = G.tBsProbe.value = null; G.uBsGain.value.set(1, 1, 1, 0); G.uBsKey.value.w = 0; G.uBsSunC.value.setRGB(0, 0, 0); G.uBsGrp.value.set(0, 0, 0); }
  push() {
    const o = this.o, s = this.pk.sun;
    G.uBsGain.value.set(this.total, this.spec, 1, s ? 0 : 1); G.uBsTint.value.copy(this.tint);
    G.uBsMisc.value.set(o.bakedSpec, this.level, (this.vol?.cell || 0.5) * o.volOffsetCells, o.charSelfShadow);
    if (s) G.uBsSunC.value.setRGB(...s.color); else G.uBsSunC.value.setRGB(0, 0, 0);
    const g = i => (this.groups[i] ? this.groups[i].k - 1 : 0); G.uBsGrp.value.set(g(0), g(1), g(2));
  }
  // Takes over the scene's directional light after a look is applied.
  look(R, env) {
    const s = this.pk.sun;
    if (s) {
      R.sunDir.fromArray(s.dir).normalize(); const m = Math.max(...s.color, 1e-4);
      R.sun.color.setRGB(s.color[0] / m, s.color[1] / m, s.color[2] / m); R.sun.intensity = R.sunBase = m * (env.sunK ?? 1); R.sun.shadow.intensity = env.shadowK ?? 1;
      if (this.pk.indoor) R.sun.shadow.intensity = 1;
    } else {
      R.sun.color.setRGB(1, 1, 1); R.sun.intensity = 1; R.sunBase = 1; R.sun.shadow.intensity = 1; R.shadowR = this.o.charShadowRadiusM; R.sunDir.copy(this.keyDir);
    }
    if (env.bakeGain !== undefined) this.gain = (this.pk.gain ?? 1) * env.bakeGain;
    if (env.bakeTint) this.tint.set(env.bakeTint);
    this.push();
  }

  // ---- live control
  setGain(k) { this.live = k; this.push(); }
  setGroup(name, k) { const g = this.groups.find(q => q.name === name); if (g) g.user = k; return !!g; }

  update(dt, R, focus) {
    this.t += dt; this.dt = dt;
    if (this.groups.length) {
      const c = hub.comfort?.flash ?? 1; let moved = false;
      this.groups.forEach((g, i) => {
        g.k = g.user * (g.off ? 0 : groupLevel(g, this.t, i, c));
        if (this.vol) { if (Math.abs(this.vol.gains[i] - g.k) > 0.04) moved = true; this.vol.gains[i] = g.k; }
        for (const q of g.mats) { if (q.m.isMeshBasicMaterial) q.m.color.copy(q.base).multiplyScalar(g.k); else q.m.emissiveIntensity = q.base * g.k; }
      });
      this.dirty ||= moved; this.since += dt;
      if (this.dirty && this.vol?.tex && this.since > this.o.groupRefreshS) { this.vol.fill(); this.since = 0; this.dirty = false; }
    }
    if (this.pk.lamps) {
      const c = R.cam.position, n = Math.min(MAX_LAMPS, [0, 3, 5, 8, 8][hub.level]);
      const list = this.pk.lamps.map(l => { const d = Math.hypot(l.p[0] - c.x, l.p[1] - c.y, l.p[2] - c.z); return { l, s: d > l.r + 12 ? 0 : lum(...l.c) / (4 + d * d) }; }).filter(q => q.s > 0).sort((a, b) => b.s - a.s);
      const cut = list[n]?.s || 0; G.uBsLN.value.x = Math.min(n, list.length);
      for (let i = 0; i < Math.min(n, list.length); i++) {
        const { l, s } = list[i], k = (l.g !== undefined ? this.groups[l.g].k : 1) * (cut ? Math.min(1, (s - cut) / (cut * 0.6)) : 1);
        G.uBsLP.value[i].set(l.p[0], l.p[1], l.p[2], l.r); G.uBsLC.value[i].set(l.c[0] * k, l.c[1] * k, l.c[2] * k, l.n);
        const d = l.d || [0, -1, 0]; G.uBsLD.value[i].set(d[0], d[1], d[2], l.ch + Math.min(0.99, l.f || 0) / 2);
      }
    }
    this.push(); G.uBsGain.value.x = R.hazeK = this.total * (R.dim ?? 1);
    // the nearest lamps, for the haze and contact shadows drawn over the frame
    const c = R.cam.position, src = this.pk.keys || [];
    this.near = src.map(l => { const d = Math.hypot(l.p[0] - c.x, l.p[1] - c.y, l.p[2] - c.z); return { l, s: (l.vol ?? 1) * lum(...l.c) / (4 + d * d) }; }).filter(q => q.s > 0).sort((a, b) => b.s - a.s).slice(0, 6);
    this.glows.length = 0; this.gpool ||= [];
    this.near.forEach(({ l }, i) => {
      const g = this.gpool[i] ||= { position: new THREE.Vector3(), color: new THREE.Color(), userData: {} }, m = Math.max(...l.c, 1e-4);
      g.position.fromArray(l.p); g.color.setRGB(l.c[0] / m, l.c[1] / m, l.c[2] / m); g.distance = l.r;
      g.intensity = Math.min(m * 0.6, 14) * this.total * (l.g !== undefined ? this.groups[l.g].k : 1); g.vol = l.vol ?? (l.t === 2 ? 0.3 : l.id === undefined ? 0 : 1); g.src = l; g.cone = l.t === 1 ? [...l.d, l.k[0]] : l.t === 2 ? [...l.d, 0.2] : l.f ? [...l.d, 0.1] : null; this.glows.push(g);
    });
    if (!this.pk.sun && this.vol && R.q.shadow) {
      // the dominant key near the focus casts the shadows of characters
      const at = this.focus || focus; this.vol.locate(at.x, at.y + 1.2, at.z);
      const ks = this.vol.keysAt(at.x, at.y + 1.2, at.z, 1), k = ks[0];
      if (k) {
        _v.fromArray(k.dir); _v.y = Math.max(_v.y, 0.55); _v.normalize();
        if (!this.keyOn || R.cuts !== this.cuts) this.keyDir.copy(_v); else this.keyDir.lerp(_v, 1 - Math.exp(-this.o.charShadowTurnPerS * dt)).normalize();
      }
      const want = k ? Math.min(1, k.l / (this.level * 1.5)) : 0;
      this.keyOn = R.cuts !== this.cuts || !this.seen ? want : this.keyOn + (want - this.keyOn) * (1 - Math.exp(-4 * dt));
      this.seen = true; this.cuts = R.cuts;
      R.sunDir.copy(this.keyDir); R.aimSun?.(at);
      G.uBsKey.value.set(this.keyDir.x, this.keyDir.y, this.keyDir.z, this.keyOn * this.o.charShadow);
    } else G.uBsKey.value.w = 0;
  }

  // ---- light on one moving thing
  sample(pos, out, o) {
    const V = this.vol, O = this.o, g = this.total * (this.R?.dim ?? 1), sh = out.sh;
    out.sun = V.at(pos.x, pos.y, pos.z, _i, _d); out.on = true; out.rim = null;
    let keys = V.keysAt(pos.x, pos.y, pos.z, 4);
    const used = [0, 0, 0];
    for (const k of keys) { const f = k.fade ?? 1; for (let c = 0; c < 3; c++) { k.col[c] *= f; used[c] += k.col[c] * 0.25; } }
    // keep the sum of the keys honest against what the bake measured
    let fix = 1; const ul = lum(...used), dl = lum(_d[0], _d[1], _d[2]);
    if (ul > dl * 1.3 && ul > 1e-6) fix = dl * 1.3 / ul;
    for (let c = 0; c < 3; c++) { const rest = _d[c] > 1e-6 ? Math.max(0, 1 - used[c] * fix / _d[c]) : 0; for (let j = 0; j < 4; j++) sh[j * 3 + c] = (_i[j * 3 + c] + _d[j * 3 + c] * rest) * g; }
    for (const k of keys) for (let c = 0; c < 3; c++) k.col[c] *= fix * g;
    let lv = lum(sh[0], sh[1], sh[2]); for (const k of keys) lv += lum(...k.col) * 0.25;
    out.spec = 1; out.level = lv;
    keys = keys.filter(k => lum(...k.col) > this.level * O.keyMinRel);
    out.keys = keys.map(k => ({ dir: k.dir, col: k.col, id: k.i, soft: Math.min(0.5, 0.15 + k.size / Math.max(k.d, 0.5)), shadow: !this.pk.sun && this.keyOn > 0 ? Math.max(0, (k.dir[0] * this.keyDir.x + k.dir[1] * this.keyDir.y + k.dir[2] * this.keyDir.z - 0.6) / 0.4) : 0 }));
    if (o?.character) { this.shape(out, o.figure); if (o.figure) this.ease(o.figure, out); }
    return out;
  }

  // Gentle shaping so that faces read, keeping the colour and contrast of the place.
  shape(s, f) {
    const O = this.o, sh = s.sh, ref = this.level * this.total; let lv = s.level;
    if (this.pk.sun) lv += lum(...this.pk.sun.color) * s.sun * 0.25;
    let k = O.faceGain;
    const lo = ref * O.faceFloorRel, hi = ref * O.faceCeilRel;
    if (lv < lo) k *= Math.min(O.faceLiftMax, (lv + (lo - lv) * 0.7) / Math.max(lv, 1e-4));
    else if (lv > hi) k *= (hi + (lv - hi) * O.faceCeilSlope) / lv;
    const ease = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.max(0, Math.min(r, g, b)); return O.faceDesat + (mx > 1e-6 ? Math.max(0, (1 - mn / mx) - 0.5) * 2 * O.faceDesatStrong : 0); };
    const e0 = ease(sh[0], sh[1], sh[2]);
    for (let b = 0; b < 12; b += 3) { const m = lum(sh[b], sh[b + 1], sh[b + 2]); for (let c = 0; c < 3; c++) sh[b + c] = (sh[b + c] + (m - sh[b + c]) * e0) * k; }
    const amb = Math.max(lum(sh[0], sh[1], sh[2]), ref * 0.15);
    for (const q of s.keys) {
      const m = lum(...q.col), e = ease(...q.col); let kk = k;
      if (m * k > amb * O.faceKeyRatio) kk = (amb * O.faceKeyRatio + (m * k - amb * O.faceKeyRatio) * 0.4) / m;
      for (let c = 0; c < 3; c++) q.col[c] = (q.col[c] + (m - q.col[c]) * e) * kk;
      const d = q.dir;
      if (d[1] > O.faceKeyMaxElev) { // overhead light is tipped a little toward where it leans
        const h = Math.hypot(d[0], d[2]);
        if (h > 0.05) { const r = Math.sqrt(1 - O.faceKeyMaxElev ** 2) / h; q.dir = [d[0] * r, O.faceKeyMaxElev, d[2] * r]; }
      }
    }
    if (lv < 1e-3) for (let c = 0; c < 3; c++) { sh[c] += lo * 0.3; sh[6 + c] += lo * 0.15; }
    // when little reaches the side a figure faces, borrow some of the room's light for it, from off to one side
    if (f?.root && O.faceFrontMax > 0 && !this.pk.sun) {
      const yaw = f.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      let got = Math.max(0, lum(sh[0], sh[1], sh[2]) + lum(sh[3], sh[4], sh[5]) * fx + lum(sh[9], sh[10], sh[11]) * fz);
      for (const q of s.keys) got += lum(...q.col) * Math.max(0, q.dir[0] * fx + q.dir[2] * fz);
      const add = Math.min(O.faceFrontMax * ref, Math.max(0, O.faceFrontRel * ref - got));
      if (add > 0.01 * ref) {
        const k0 = s.keys[0], side = k0 && (k0.dir[0] * fz - k0.dir[2] * fx) < 0 ? -1 : 1, a = yaw + side * O.faceFrontYaw, h = Math.sqrt(1 - O.faceFrontElev ** 2);
        const src = [0, 1, 2].map(c => sh[c] + (k0 ? k0.col[c] * 0.25 : 0)), sl = lum(...src);
        const hue = sl > 1e-5 ? src.map(v => 0.4 + 0.6 * Math.min(2.5, v / sl)) : [1, 1, 1];
        const key = { dir: [Math.sin(a) * h, O.faceFrontElev, Math.cos(a) * h], col: hue.map(v => v * add), id: -1, soft: 0.4, shadow: 0 };
        if (s.keys.length >= 4) s.keys[3] = key; else s.keys.push(key);
      }
    }
    // a rim in the colour of the strongest light, or of the room
    const src = s.keys[0] ? s.keys[0].col.map(v => v * 0.25) : [sh[0], sh[1], sh[2]], rl = Math.max(lum(...src), 1e-5), rk = Math.min(rl, ref * 1.5) / rl * O.faceRim;
    s.rim = src.map((v, c) => v * rk + sh[c] * O.faceRim * 0.5);
  }
  // Keys change places as a figure walks; fade them by identity so that nothing pops.
  ease(f, s) {
    let m = this.mem.get(f); const dt = this.dt || 0;
    if (!m || !f.init) { m = new Map(); this.mem.set(f, m); for (const k of s.keys) m.set(k.id, { ...k, col: [...k.col], dir: [...k.dir] }); return; }
    const a = 1 - Math.exp(-this.o.keyBlendPerS * dt), seen = new Set();
    for (const k of s.keys) {
      seen.add(k.id); let q = m.get(k.id);
      if (!q) m.set(k.id, q = { ...k, col: [0, 0, 0], dir: [...k.dir] });
      for (let c = 0; c < 3; c++) { q.col[c] += (k.col[c] - q.col[c]) * a; q.dir[c] += (k.dir[c] - q.dir[c]) * a; }
      const l = Math.hypot(...q.dir) || 1; q.dir = q.dir.map(v => v / l); q.shadow = k.shadow; q.soft = k.soft;
    }
    for (const [id, q] of m) if (!seen.has(id)) { for (let c = 0; c < 3; c++) q.col[c] *= 1 - a; if (lum(...q.col) < 1e-3) m.delete(id); }
    s.keys = [...m.values()].sort((x, y) => lum(...y.col) - lum(...x.col)).slice(0, 4);
  }

  dispose() { this.vol?.dispose(); this.probes?.t.dispose(); this.own.forEach(m => m.dispose()); this.files.forEach(release); }
}
