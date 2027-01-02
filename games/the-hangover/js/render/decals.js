// Decals from a shared atlas. Static ones are merged into a single draw.
import * as THREE from '../../vendor/three.js';
import { META } from './meta.js';
import { color } from './materials.js';

// kind: [width, height, default turn jitter]
const D = (w, h = w, spin = 1) => ({ w, h, spin });
export const DECALS = {
  stain: D(0.8), stain2: D(0.7), coffee: D(0.35), wine: D(0.5), water_stain: D(1.2), ring: D(0.12),
  spill: D(0.7), puddle: D(2.2), oil: D(1.2), splat: D(0.6),
  crack: D(1.5), crack2: D(2), shatter: D(0.8), scuff: D(0.6), scratches: D(0.5), claws: D(0.6, 0.6, 0),
  skid: D(0.35, 6, 0), tracks: D(0.4, 6, 0),
  line: D(0.24, 4, 0), line_yellow: D(0.24, 4, 0), double_yellow: D(0.5, 4, 0), dash: D(0.24, 6, 0), arrow: D(1.2, 3, 0), stop: D(2.4, 2.4, 0), crosswalk: D(4, 3, 0), hazard: D(1, 1, 0),
  grime: D(1.5, 2, 0), leak: D(1, 2, 0), rust_leak: D(0.8, 1.6, 0), dirt: D(1.5), dirt_edge: D(3, 0.8, 0), dust: D(1.5), soot: D(1.5), sand_drift: D(4, 3),
  manhole: D(0.8), drain: D(0.6, 0.6, 0), patch: D(2, 1.5, 0), pothole: D(1), gum: D(1.5),
  footprints: D(0.8, 1.6, 0), pawprints: D(0.8, 1.4, 0),
  confetti: D(1.5), petals: D(1.5), leaves: D(2), litter: D(2), glass_bits: D(1), chips_scatter: D(0.8),
  poster: D(0.6, 0.85, 0), poster2: D(0.6, 0.85, 0), poster3: D(0.6, 0.85, 0), poster4: D(0.6, 0.85, 0), notice: D(0.3, 0.4, 0),
  sign_exit: D(0.4, 0.25, 0), sign_parking: D(0.35, 0.45, 0), sign_keepout: D(0.5, 0.4, 0), sign_wet: D(0.3, 0.4, 0), sign_valet: D(0.6, 0.4, 0),
  graffiti: D(2, 1.4, 0), chipped: D(0.5), shadow: D(1), vent: D(0.5, 0.3, 0),
};
const ALIAS = { skidmark: 'skid', skid_mark: 'skid', tire: 'tracks', tyre: 'tracks', road_paint: 'line', paint: 'splat', wet: 'puddle', water: 'puddle', burn: 'soot', scorch: 'soot', rust: 'rust_leak', streak: 'grime', signage_grime: 'grime', sign: 'notice', cracks: 'crack', glass_crack: 'shatter', scratch: 'scratches', claw: 'claws', scuffs: 'scuff', sand: 'sand_drift', trash: 'litter', road_line: 'line' };

const G8 = 8;

export class Decals {
  constructor(R, tex, mats) { this.R = R; this.tex = tex; this.mats = mats; this.queue = []; this.batches = []; this.loose = []; this.n = 0; this.custom = []; }

  material() {
    if (this.mat) return this.mat;
    const m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.name = 'decals'; m.visible = false;
    const max = this.R.q.detail < 2 ? 1024 : 0;
    this.ready = Promise.all([this.tex.load('assets/render/decals.webp', { srgb: true, repeat: false, max, pin: true }), this.tex.load('assets/render/decals_n.webp', { repeat: false, max: max / 2, pin: true })]).then(([c, n]) => {
      m.map = c; m.normalMap = n; m.visible = true; m.needsUpdate = true;
    }).catch(e => console.warn('render: decals', e.message));
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <color_fragment>', 'diffuseColor *= vColor;')
        .replace('#include <roughnessmap_fragment>', 'vec3 dn = texture2D(normalMap, vNormalMapUv).xyz; float roughnessFactor = dn.b;')
        .replace('#include <normal_fragment_maps>', '{ vec3 mapN = vec3(dn.xy * 2.0 - 1.0, 1.0); normal = normalize(tbn * mapN); }');
    };
    m.customProgramCacheKey = () => 'hg-decals';
    return m;
  }

  basis(normal, turn) {
    const n = new THREE.Vector3(...(normal?.isVector3 ? normal.toArray() : normal || [0, 1, 0])).normalize();
    // v runs up walls; on floors it runs north (-Z)
    const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const t = new THREE.Vector3().crossVectors(up, n).normalize(), b = new THREE.Vector3().crossVectors(n, t);
    if (turn) { t.applyAxisAngle(n, turn); b.applyAxisAngle(n, turn); }
    return { n, t, b };
  }

  // p: { size: w | [w, h], turn, opacity, color, parent, onto (mesh to project on), depth, map | text | paint, dynamic }
  add(kind, pos, normal, p = {}) {
    if (!pos) return null;
    if (normal && !Array.isArray(normal) && !normal.isVector3) { p = normal; normal = p.normal; }
    const R = this.R, at = new THREE.Vector3(...(pos.isVector3 ? pos.toArray() : pos.length === 2 ? [pos[0], 0, pos[1]] : pos));
    if (p.map || p.text || p.paint || p.canvas || (typeof kind === 'string' && kind.includes('/'))) return this.picture(kind, at, normal, p);
    kind = DECALS[kind] ? kind : ALIAS[kind] || 'stain';
    if (!R.q.tex) return { obj: null, remove() {}, set() {} };
    const d = DECALS[kind], i = META.decals?.[kind] ?? 0;
    let [w, h] = Array.isArray(p.size) ? p.size : p.size ? [p.size, p.size * d.h / d.w] : [d.w, d.h];
    if (p.length) h = p.length; if (p.width) w = p.width;
    const seed = (Math.sin(at.x * 12.9898 + at.z * 78.233 + at.y * 3.1 + this.n++) * 43758.5453) % 1;
    const { n, t, b } = this.basis(normal, p.turn ?? p.rot ?? (d.spin ? seed * Math.PI * 2 : 0));
    const c = color(p.color, 0xffffff), a = p.opacity ?? 1;
    const u0 = (i % G8) / G8, v0 = 1 - (Math.floor(i / G8) + 1) / G8, e = 0.5 / 2048;
    const rect = [u0 + e, v0 + e, u0 + 1 / G8 - e, v0 + 1 / G8 - e];
    this.material();
    const rec = { at, n, t, b, w, h, rect, c: [c.r, c.g, c.b, a], alive: true };
    if (p.onto) rec.geo = this.project(p.onto, rec, p.depth ?? 0.3);
    const handle = { obj: null, kind, remove: () => this.drop(rec), set: o => { if (o.opacity !== undefined) { rec.c[3] = o.opacity; this.repaint(rec); } if (o.color !== undefined) { const k = color(o.color); rec.c.splice(0, 3, k.r, k.g, k.b); this.repaint(rec); } } };
    if (p.parent || p.dynamic) {
      const g = this.geometry([rec]); const m = new THREE.Mesh(g, this.mat); m.renderOrder = 2; m.receiveShadow = true; m.name = 'decal:' + kind;
      rec.batch = { mesh: m, list: [rec] }; (p.parent || R.root || R.scene).add(m); this.loose.push(rec); handle.obj = m;
    } else this.queue.push(rec);
    return handle;
  }

  project(mesh, rec, depth) {
    let target = mesh.isMesh ? mesh : null; if (!target) mesh.traverse(o => { if (!target && o.isMesh) target = o; });
    if (!target) return null;
    const m = new THREE.Matrix4().makeBasis(rec.t, rec.b, rec.n), e = new THREE.Euler().setFromRotationMatrix(m);
    target.updateWorldMatrix(true, false);
    const g = new THREE.DecalGeometry(target, rec.at, e, new THREE.Vector3(rec.w, rec.h, depth));
    return g.attributes.position.count ? g : null;
  }

  geometry(list) {
    const P = [], N = [], T = [], C = [], I = [];
    for (const r of list) {
      const base = P.length / 3, [u0, v0, u1, v1] = r.rect; r.from = base;
      if (r.geo) {
        const gp = r.geo.attributes.position, gn = r.geo.attributes.normal, gu = r.geo.attributes.uv;
        for (let i = 0; i < gp.count; i++) { P.push(gp.getX(i), gp.getY(i), gp.getZ(i)); N.push(gn.getX(i), gn.getY(i), gn.getZ(i)); T.push(u0 + (u1 - u0) * gu.getX(i), v0 + (v1 - v0) * gu.getY(i)); C.push(...r.c); I.push(base + i); }
        r.geo.dispose(); r.geo = null;
      } else {
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const q = r.at.clone().addScaledVector(r.t, sx * r.w / 2).addScaledVector(r.b, sy * r.h / 2).addScaledVector(r.n, 0.004);
          P.push(q.x, q.y, q.z); N.push(r.n.x, r.n.y, r.n.z); T.push(sx < 0 ? u0 : u1, sy < 0 ? v0 : v1); C.push(...r.c);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      r.to = P.length / 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    return g;
  }
  repaint(r) { const a = r.batch?.mesh.geometry.attributes.color; if (!a) return; for (let i = r.from; i < r.to; i++) a.setXYZW(i, r.c[0], r.c[1], r.c[2], r.alive ? r.c[3] : 0); a.needsUpdate = true; }
  drop(r) {
    r.alive = false;
    const i = this.queue.indexOf(r); if (i >= 0) { this.queue.splice(i, 1); return; }
    const j = this.loose.indexOf(r); if (j >= 0) { this.loose.splice(j, 1); r.batch.mesh.removeFromParent(); r.batch.mesh.geometry.dispose(); return; }
    this.repaint(r);
  }
  flush() {
    if (!this.queue.length) return;
    const list = this.queue.splice(0), mesh = new THREE.Mesh(this.geometry(list), this.mat);
    mesh.name = 'decals'; mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.userData.hgIgnore = true;
    const batch = { mesh, list }; for (const r of list) r.batch = batch;
    (this.R.root || this.R.scene).add(mesh); this.batches.push(batch);
  }

  // A decal of the caller's own: an image, a canvas painter or lines of text.
  picture(kind, at, normal, p) {
    const [w, h] = Array.isArray(p.size) ? p.size : [p.size || 1, (p.size || 1) * (p.aspect ? 1 / p.aspect : p.text ? 0.4 : 1)];
    const { n, t, b } = this.basis(normal, p.turn ?? p.rot ?? 0);
    const m = new THREE.MeshStandardMaterial({ transparent: true, opacity: p.opacity ?? 1, roughness: p.rough ?? 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (p.color !== undefined && !p.text) m.color.copy(color(p.color));
    const own = [];
    const use = tx => { m.map = tx; if (p.glow) { m.emissive.set(0xffffff); m.emissiveMap = tx; m.emissiveIntensity = p.glow === true ? 2 : p.glow; } m.visible = true; m.needsUpdate = true; };
    const src = p.map || (typeof kind === 'string' && kind.includes('/') ? kind : null);
    if (src?.isTexture) use(src);
    else if (typeof src === 'string') { m.visible = false; this.tex.load(src, { srgb: true, repeat: false, max: this.R.q.tex || 256 }).then(use).catch(e => console.warn('render: decal', e.message)); }
    else {
      let cv = p.canvas;
      if (!cv) {
        cv = document.createElement('canvas'); const k = Math.min(1024, 512 * Math.max(1, w)) / Math.max(w, h); cv.width = Math.max(16, Math.round(w * k)); cv.height = Math.max(16, Math.round(h * k));
        const x = cv.getContext('2d');
        if (p.paint) p.paint(x, cv.width, cv.height); else lettering(x, cv.width, cv.height, p);
      }
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; own.push(tx); use(tx);
    }
    const g = new THREE.PlaneGeometry(w, h), mesh = new THREE.Mesh(g, m);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, n)); mesh.position.copy(at).addScaledVector(n, 0.004);
    mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.name = 'decal';
    (p.parent || this.R.root || this.R.scene).add(mesh);
    const h2 = { obj: mesh, remove: () => { mesh.removeFromParent(); g.dispose(); m.dispose(); own.forEach(o => o.dispose()); const i = this.custom.indexOf(h2); if (i >= 0) this.custom.splice(i, 1); }, set: o => { if (o.opacity !== undefined) m.opacity = o.opacity; } };
    this.custom.push(h2); return h2;
  }

  clear() {
    this.queue = [];
    for (const b of this.batches) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); }
    this.batches = []; for (const r of [...this.loose]) this.drop(r); for (const c of [...this.custom]) c.remove();
  }
  dispose() { this.clear(); this.mat?.dispose(); }
}

function lettering(x, w, h, p) {
  const css = (c, d) => (c === undefined ? d : '#' + color(c).getHexString());
  if (p.bg !== undefined) { x.fillStyle = css(p.bg); x.fillRect(0, 0, w, h); if (p.border) { x.strokeStyle = css(p.border === true ? p.color : p.border, '#fff'); x.lineWidth = h * 0.04; x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88); } }
  const lines = String(p.text).split('\n'); let size = (h * 0.8) / lines.length / 1.15;
  const font = s => `${p.weight || 'bold'} ${s}px ${p.font || 'Georgia, "Times New Roman", serif'}`;
  x.font = font(size); const wide = Math.max(...lines.map(l => x.measureText(l).width)); if (wide > w * 0.9) size *= (w * 0.9) / wide;
  x.font = font(size); x.fillStyle = css(p.color, '#f4ecd8'); x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15));
}
