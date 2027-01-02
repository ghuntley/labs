// Turns a level into a lit three.js scene.
import * as THREE from './three.js';
import { model, instance, Batch } from './kit.js';
import { U, setZones } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { buildGeo } from './build.js';
import { lookFor } from '../looks.js';
import { dress, isBlock } from '../dress.js';
import { decalMesh, Contacts } from './decals.js';
import { vista } from './vista.js';

// The height of the broadest upward face near the top of a building.
function roofOf(md) {
  if (md.roof !== undefined) return md.roof;
  const bins = new Map(), top = md.box.max.y;
  for (const { geo } of md.parts) {
    const P = geo.attributes.position.array, I = geo.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, y = P[a + 1];
      if (y < top * 0.6 || Math.abs(P[b + 1] - y) > 0.01 || Math.abs(P[c + 1] - y) > 0.01) continue;
      const ar = ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2])) / 2;
      if (ar > 0) { const k = Math.round(y * 10); bins.set(k, (bins.get(k) || 0) + ar); }
    }
  }
  let best = 0, at = 0; for (const [k, v] of bins) if (v > best) { best = v; at = k / 10; }
  return (md.roof = best > 12 ? at : 0);
}
const GROUND = { desert: [0.5, 0.32, 0.2], gravel: [0.45, 0.36, 0.28], sand: [0.6, 0.52, 0.4], grass: [0.22, 0.3, 0.12], lawn: [0.22, 0.3, 0.12], stubble: [0.4, 0.34, 0.2] };

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
const WILD = /tuft|Grass|reeds|fern|scrub|bush|sage|blooms|stones|agave|cactus|farTree/;

export const matrixOf = (it, out = new THREE.Matrix4()) => out.compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')), Array.isArray(it.s) ? S.set(...it.s) : S.setScalar(it.s ?? 1));

export class Stage {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = new THREE.Group(); R.scene.add(this.root); this.tagged = {}; this.gen = 0; this.movers = []; this.scroll = 0; this.contacts = new Contacts(); R.scene.add(this.contacts.mesh); }

  clear() {
    this.gen++;
    for (const o of [...this.root.children]) {
      o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); c.userData.tex?.dispose(); if (c.isInstancedMesh) c.dispose(); });
      this.root.remove(o);
    }
    this.tagged = {}; this.movers = []; this.water = null; this.contacts.reset(); this.lampX = 1e9; this.shafts = []; this.R.volLights = null; U.uPit.value.set(0, 0, 0, 0); this.fx.clear(); this.R.setLights([]); setZones([]); this.L = null; this.zones = [];
  }

  async setLook(mood) {
    const L = this.L, gen = this.gen, look = lookFor(mood, L);
    await this.R.setEnv(look);
    if (gen !== this.gen) return;
    this.look = look;
    const amb = U.uAmb.value, lum = Math.min(1.2, 0.3 + (amb.r + amb.g + amb.b) * 0.6 + this.R.sun.intensity * 0.15);
    this.fx.setWeather(look.weather, { light: look.wlight ?? lum, box: 40, k: 0.8 });
    U.uPaneSky.value.setRGB(...look.pane[0]); U.uPaneLow.value.setRGB(...look.pane[1]);
    U.uPane.value.set(L.view, L.speed ? L.speed * 0.02 : 0, look.night || 0, 1.3 / Math.sqrt(look.exp));
    const ex = 1 / Math.sqrt(look.exp || 1);
    this.zones = L.zones.map(z => {
      const c = new THREE.Color(z.c), f = new THREE.Color(z.fill ?? 0xc8c0b8).lerp(c, 0.4);
      return { x0: z.x0, x1: z.x1, y0: z.y0, y1: z.y1, lx: z.lx, ly: z.ly, lz: -0.8, reach: 2.6 + (z.y1 - z.y0) * 0.4, span: z.span,
        c: c.multiplyScalar(1.5 * look.lampK * z.i * ex), f: f.multiplyScalar(look.room * (z.k ?? 1) * Math.min(1.3, 0.5 + z.i * 0.5) * ex), day: z.day ?? look.day };
    });
    setZones(this.zones);
    const k = 0.4 + (look.night || 0) * 1.2;
    this.R.setLights(L.lights.filter(l => !l.night || look.night > 0.2).map(l => ({ pos: new THREE.Vector3(l.x, l.y, l.z), color: l.c, i: l.i * k, range: l.range, flicker: l.flicker })));
    this.lamps = [...this.R.lights, ...this.zones.map(z => ({ pos: new THREE.Vector3(z.lx, z.ly, z.lz), color: z.c, i: 10, range: 5 }))];
    this.R.volLights = this.lamps;
    for (const t of this.shafts || []) { this.fx.drop(t); this.fx.temp.splice(this.fx.temp.indexOf(t), 1); }
    this.shafts = [];
    if (this.R.q.vol) this.beams(L, look);
  }
  // Shafts of daylight through windows, and cones under street lamps after dark.
  beams(L, look) {
    const add = (...a) => { this.fx.shaft(...a); this.shafts.push(this.fx.temp.at(-1)); };
    const V = (x, y, z) => new THREE.Vector3(x, y, z), ex = 1 / Math.sqrt(look.exp || 1);
    if (!L.sealed && (look.night || 0) < 0.5 && !look.weather && look.day > 0.15) {
      const c = new THREE.Color().setRGB(...look.pane[1]);
      for (const g of L.geo.filter(g => g.t === 'quad' && g.m === 'pane').slice(0, 10)) {
        const q = (L.rooms || []).find(q => g.x > q.x0 && g.x < q.x1 && g.y >= q.y && g.y < q.y + q.h); if (!q) continue;
        const y = g.y + g.h / 2; add(V(g.x, y, g.z + 0.1), V(g.x + 1.2, q.y, Math.min(1, g.z + (y - q.y) * 1.3)), Math.min(1.4, g.w * 0.6), c, 0.07 * ex);
      }
    }
    if ((look.night || 0) > 0.5) for (const l of L.lights.filter(l => l.night && !l.soft).slice(0, 14)) add(V(l.x, l.y + 0.2, l.z), V(l.x, Math.max(0, l.y - 4.2), l.z), 2.0, l.c, 0.03 * ex);
  }

  async build(L, mood) {
    this.clear(); const gen = this.gen; this.L = L; this.scroll = 0; this.shafts = [];
    const q = this.R.q, names = [...new Set([...L.props, ...L.movers].map(i => i.m))];
    const g0 = GROUND[L.ground?.a]; this.R.groundTint = g0 ? new THREE.Color(...g0) : L.water ? new THREE.Color(0.15, 0.25, 0.3) : new THREE.Color(0.3, 0.28, 0.26);
    const blocks = names.filter(isBlock), roofs = Object.fromEntries(await Promise.all(blocks.map(async n => [n, roofOf(await model(n))])));
    if (gen !== this.gen) return false;
    const extra = dress(L, q.dress ?? 0, p => roofs[p.m] && p.y + roofs[p.m] * (typeof p.s === 'number' ? p.s : 1));
    for (const p of extra.props) if (!names.includes(p.m)) names.push(p.m);
    const [models, geo, , dec] = await Promise.all([Promise.all(names.map(n => model(n))), buildGeo([...L.geo, ...extra.geo]), this.setLook(mood), decalMesh(extra.decals)]);
    if (dec) geo.push(dec);
    const drop = list => { for (const m of list) if (m) { m.geometry.dispose(); if (m.userData.ownMat) m.material.dispose(); } };
    if (gen !== this.gen) { drop(geo); return false; }
    const lib = Object.fromEntries(names.map((n, i) => [n, models[i]]));
    const jobs = [];
    if (L.clip) U.uPit.value.set(...L.clip);
    if (L.ground) jobs.push(terrain({ ...L.ground, height: L.height, sun: this.R.sun.intensity > 1.2 ? this.R.sunDir.clone() : null }));
    for (const m of geo) this.root.add(m);
    if (L.vista) this.root.add(vista(q.density, L.vista === 'fall'));
    if (L.grass && q.grass) { const m = grass({ cx: L.ground.cx, cz: 0, span: 200, spanZ: 80, radius: 34, ...L.grass, density: q.grass * (L.grass.k ?? 0.8), height: L.height }); if (m) this.root.add(m); }
    if (L.water) { this.water = water({ ...L.water, R: this.R }); this.root.add(this.water); }
    const batch = new Batch(); let n = 0;
    for (const it of [...L.props, ...extra.props]) {
      const md = lib[it.m];
      if (!it.many && !it.tag && !it.rx && !it.rz && Math.abs(it.z) < 14 && !WILD.test(it.m) && !/[tT]ree|elm|pine|palm|autumn|mesquite|cactus|yucca|ocotillo|fence|Fence|rail|Rail|Lights|hedge/.test(it.m)) {
        const b = md.box, sc = typeof it.s === 'number' ? it.s : 1, w = (b.max.x - b.min.x) * sc, d = (b.max.z - b.min.z) * sc, h = (b.max.y - b.min.y) * sc;
        if (b.min.y * sc > -0.1 && b.min.y * sc < 0.1 && h > 0.15 && w < 8 && d < 8 && w > 0.2) {
          const c = Math.abs(Math.cos(it.ry || 0)), sn = Math.abs(Math.sin(it.ry || 0));
          this.contacts.add(it.x, it.y, it.z, (w * c + d * sn) * 1.35 + 0.2, (d * c + w * sn) * 1.35 + 0.2, 0.4);
        }
      }
      if (it.tag) { const o = instance(md); o.position.set(it.x, it.y, it.z); o.rotation.set(it.rx || 0, it.ry, it.rz || 0, 'YXZ'); o.scale.setScalar(it.s); this.root.add(o); this.tagged[it.tag] = o; continue; }
      if (it.many && q.density < 1 && WILD.test(it.m) && (n++ * 0.618) % 1 > q.density) continue;
      const tint = it.c !== undefined ? new THREE.Color(it.c) : undefined;
      matrixOf(it, M4);
      if (it.many) batch.many(md, M4.clone(), tint, !/tuft|Grass|reeds|farTree/.test(it.m));
      else batch.add(md, M4.clone(), tint);
    }
    batch.build(this.root, 60); this.contacts.keep();
    for (const mv of L.movers) {
      const o = instance(lib[mv.m], { shadow: !mv.far }); o.rotation.order = 'YXZ';
      o.position.set(mv.x || 0, mv.y || 0, mv.z || 0); o.rotation.y = mv.ry ?? ((mv.v || 0) < 0 ? Math.PI : 0); o.scale.setScalar(mv.s || 1);
      this.root.add(o); this.movers.push({ o, ...mv, ph: Math.random() * 6 });
    }
    for (const e of L.fx) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.c);
    const done = await Promise.all(jobs);
    if (gen !== this.gen) { drop(done); return false; }
    for (const m of done) this.root.add(m);
    const h = L.marks[L.home] || L.marks.start;
    this.R.cam.position.set(h.x, h.y + 2, 10);
    for (let i = 0; i < 10; i++) this.fx.update(0.15);
    return true;
  }

  update(dt, t, focus) {
    if (this.water?.userData.follow) { this.water.position.x = this.R.cam.position.x; this.water.position.z = this.R.cam.position.z; }
    for (const m of this.movers) {
      const o = m.o;
      if (m.v) { const span = m.span || 200; let x = ((m.x || 0) + m.v * t + span / 2) % span; if (x < 0) x += span; o.position.x = (m.cx || 0) + x - span / 2; }
      if (m.bob) { o.position.y = (m.y || 0) + Math.sin(t * 1.1 + m.ph) * m.bob; o.rotation.z = Math.sin(t * 0.8 + m.ph) * m.bob * 0.08; }
      if (m.spin) o.rotation.y = t * m.spin;
      if (m.sway) { o.position.x = m.x + Math.sin(t * 0.5 + m.ph) * m.sway; o.position.y = m.y + Math.sin(t * 0.7 + m.ph) * m.sway * 0.5; o.rotation.z = Math.sin(t + m.ph) * 0.2; }
      if (m.follow && focus) o.position.x = focus.x + (m.x || 0);
    }
    if (focus && this.lamps?.length > 8 && Math.abs(focus.x - (this.lampX ?? 1e9)) > 4) { this.lampX = focus.x; this.lamps.sort((a, b) => Math.abs(a.pos.x - focus.x) - Math.abs(b.pos.x - focus.x)); }
    // keep the zones nearest the action
    if (this.zones.length > 10 && focus) setZones(this.zones.slice().sort((a, b) => Math.hypot((a.x0 + a.x1) / 2 - focus.x, a.y0 - focus.y) - Math.hypot((b.x0 + b.x1) / 2 - focus.x, b.y0 - focus.y)));
    if (this.look?.lightning) {
      this.bolt = (this.bolt ?? 4) - dt;
      if (this.bolt < 0) { this.bolt = 5 + Math.random() * 7; this.flashT = 0.5; this.onThunder?.(); }
      if (this.flashT > 0) { this.flashT -= dt; const k = Math.max(0, this.flashT) * (Math.sin(this.flashT * 40) > 0 ? 1 : 0.4) * (this.flashK ?? 1); this.R.sky.u.uFlash.value = k; this.R.sun.intensity = this.R.sunBase + k * 4; }
      else if (this.R.sky.u.uFlash.value) { this.R.sky.u.uFlash.value = 0; this.R.sun.intensity = this.R.sunBase; }
    }
  }
}
