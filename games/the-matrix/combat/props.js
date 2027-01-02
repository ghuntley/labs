// Draws the Construct arena: modelled cover pieces, volatile charges and the marked floor.
// Origin of every piece is its base centre. Layout data lives in combat/arena.js.
import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { clamp, easeOut } from '../core/util.js';
import { PIECES } from './arena.js';
import { TUNE } from './tuning.js';

const W = TUNE.view, MODEL = 'assets/combat/arena.glb', TAU = Math.PI * 2;
const full = R => !!(R.fxLight || R.uniforms);

// ------------------------------------------------------------ models
let loading = null, loadedFor = null;
export function loadArena(V) {
  const R = V.R;
  if (loading && loadedFor === R) return loading;
  loadedFor = R;
  return loading = (async () => {
    const root = full(R) ? await R.loadModel(MODEL) : await plainModel(V), out = {};
    for (const id of Object.keys(PIECES)) {
      const node = root.getObjectByName(id); if (!node) continue;
      const parts = {};
      for (const ch of node.children) {
        const part = ch.userData.part || ch.name.slice(id.length + 1); parts[part] = ch;
        ch.traverse(m => {
          if (!m.isMesh) return;
          if (m.material.name === 'arena_screen') m.material = screenMat();
          const lit = part === 'code' || part === 'drift';
          m.castShadow = !lit; m.receiveShadow = part !== 'code';
          if (lit) m.userData.noFracture = true;
        });
      }
      out[id] = { node, parts };
    }
    return out;
  })().catch(e => { console.warn('combat: arena models unavailable', e?.message || e); loading = null; return {}; });
}

// Monitors: a scrolling sheet of glyphs on a dim phosphor ground.
let screens = null;
function screenMat() {
  if (screens) return screens;
  const tex = canvas(256, 512, (x, w, h) => {
    x.fillStyle = '#12573a'; x.fillRect(0, 0, w, h); x.font = 'bold 30px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let s = 7; const n = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let c = 0; c < 8; c++) for (let k = 0; k < 2; k++) {
      const y0 = Math.floor(n() * 16), len = 5 + Math.floor(n() * 8);
      for (let i = 0; i < len; i++) { const a = 1 - i / len; x.fillStyle = i ? `rgba(90,255,160,${0.35 + a * 0.65})` : '#eafff2'; x.fillText('0123456789Z:=*+<>'[Math.floor(n() * 17)], 16 + c * 32, (((y0 - i) % 16 + 16) % 16) * 32 + 16); }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 0.5);
  return screens = new THREE.MeshBasicMaterial({ map: tex, name: 'arena_screen' });
}
let scrolled = -1;
const scroll = dt => { if (screens) screens.map.offset.y = (screens.map.offset.y + dt * 0.18) % 1; };

// Renderers without the material library get flat stand-ins in the intended colours.
async function plainModel(V) {
  const root = (await (V.assets || V.R.assets).gltf(MODEL)).scene.clone(true), made = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    const src = o.material; let m = made.get(src); if (src.name === 'arena_screen') return;
    if (!m) {
      const u = src.userData || {}, id = (src.name || '').slice(4).split('__')[0], c = new THREE.Color(u.tint || '#888888');
      if (id === 'emissive') m = new THREE.MeshBasicMaterial({ color: c });
      else if (id === 'screen') m = new THREE.MeshStandardMaterial({ color: 0x06140c, emissive: c, emissiveIntensity: 0.35, roughness: 0.3 });
      else m = new THREE.MeshStandardMaterial({ color: c, roughness: Math.max(0.35, u.rough ?? 0.65), metalness: /metal_brushed|brass|metal_dark/.test(id) ? 0.4 : 0 });
      made.set(src, m);
    }
    o.material = m;
  });
  return root;
}

function instance(T, detail) {
  const g = new THREE.Group(), parts = {};
  for (const k in T.parts) {
    if (k === 'detail' && detail < 1) continue;
    const c = T.parts[k].clone(true); g.add(c); parts[k] = c;
  }
  return { g, parts };
}

// ------------------------------------------------------------ shared dressing
let shared = null;
function canvas(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const decal = (map, o = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
const dressing = m => { m.userData.noAO = m.userData.noGI = m.userData.noFracture = m.userData.noShadow = true; m.castShadow = m.receiveShadow = false; return m; };

function kit() {
  if (shared) return shared;
  const soft = canvas(128, 128, (x, w) => {
    const img = x.createImageData(w, w);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const u = Math.max(0, Math.abs(i / (w - 1) * 2 - 1) - 0.4) / 0.6, v = Math.max(0, Math.abs(j / (w - 1) * 2 - 1) - 0.4) / 0.6;
      img.data[(j * w + i) * 4 + 3] = 255 * clamp(1 - Math.hypot(u, v), 0, 1) ** 2;
    }
    x.putImageData(img, 0, 0);
  });
  const warn = canvas(128, 128, x => {
    x.translate(64, 64); x.strokeStyle = 'rgba(220,50,20,.8)'; x.lineWidth = 6;
    for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(0, 0, 56, i / 8 * TAU, (i + 0.6) / 8 * TAU); x.stroke(); }
    const gr = x.createRadialGradient(0, 0, 10, 0, 0, 54); gr.addColorStop(0, 'rgba(255,80,30,.4)'); gr.addColorStop(1, 'rgba(255,80,30,0)'); x.fillStyle = gr; x.fillRect(-64, -64, 128, 128);
  });
  const scan = canvas(4, 64, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(30,210,110,1)'); gr.addColorStop(0.1, 'rgba(30,210,110,.5)'); gr.addColorStop(1, 'rgba(30,210,110,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  const band = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, -0.5, 0);
  shared = {
    shadow: decal(soft, { opacity: 0.45 }), contact: decal(soft, { opacity: 0.22 }), warn: decal(warn),
    scan: new THREE.MeshBasicMaterial({ map: scan, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    ghost: new THREE.LineBasicMaterial({ color: 0x18b862, transparent: true, opacity: 0.8, depthWrite: false }),
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), band, edges: new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
    body: new THREE.MeshStandardMaterial({ color: 0x8a948f, roughness: 0.6 }), crate: new THREE.MeshStandardMaterial({ color: 0xc8321e, roughness: 0.5 }),
    geos: new Map(),
  };
  return shared;
}

// Callers that ask for a plain block of any size get the nearest modelled piece, stretched to fit.
function nearest([sx, sy, sz], crate) {
  if (crate) return 'charge';
  const L = Math.max(sx, sz);
  return sy < 1.6 ? (L < 2.7 ? 'console' : 'counter') : L > 3.5 ? 'wall' : sy > 3.4 ? 'column' : 'booth';
}

export async function block(V, pr = {}) {
  const K = kit(), size = pr.size || [1, 1, 1], [sx, sy, sz] = size, crate = !!pr.data?.crate, detail = V.q?.detail ?? 2;
  const exact = !!PIECES[pr.data?.piece], id = exact ? pr.data.piece : nearest(size, crate), T = (await loadArena(V))[id];
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  let parts = {};
  if (T) {
    const I = instance(T, detail); parts = I.parts; inner.add(I.g);
    if (!exact) {
      const [mx, my, mz] = PIECES[id].size;
      if (sz > sx) { I.g.rotation.y = Math.PI / 2; I.g.scale.set(sz / mx, sy / my, sx / mz); } else I.g.scale.set(sx / mx, sy / my, sz / mz);
    }
  } else {
    const key = size.join(); let geo = K.geos.get(key); if (!geo) K.geos.set(key, geo = new RoundedBoxGeometry(sx, sy, sz, 2, 0.05).translate(0, sy / 2, 0));
    const m = new THREE.Mesh(geo, crate ? K.crate : K.body); m.castShadow = m.receiveShadow = true; inner.add(m);
  }
  const sh = dressing(new THREE.Mesh(K.plane, V.q?.shadows ? K.contact : K.shadow)); sh.scale.set(sx * 1.3 + 1.6, 1, sz * 1.3 + 1.6); sh.position.y = 0.014; sh.renderOrder = 1; g.add(sh);
  let ring = null;
  if (crate) { ring = dressing(new THREE.Mesh(K.plane, K.warn)); ring.scale.setScalar(2.2); ring.position.y = 0.02; ring.renderOrder = 2; g.add(ring); }

  // Arrival: a wire ghost marks the spot, then the piece rises through a scanning band.
  const delay = pr.data?.delay || 0, dur = W.loadSec * (sy > 2 ? 1.3 : 1);
  let age = delay < 0 ? dur + 1 : -delay - 0.25, ghost = null, band = null, t = (pr.pos?.[0] || 0) * 1.7 + (pr.pos?.[2] || 0);
  if (age < dur) {
    ghost = dressing(new THREE.LineSegments(K.edges, K.ghost)); ghost.scale.set(sx, sy, sz);
    band = dressing(new THREE.Mesh(K.band, K.scan)); band.scale.set(sx + 0.14, Math.min(0.9, sy), sz + 0.14);
    g.add(ghost, band); inner.visible = sh.visible = ghost.visible = band.visible = false; if (ring) ring.visible = false;
  }
  g.userData.fx = crate ? { surface: 'metal', round: true, color: '#c8321e' } : { surface: pr.mat || 'concrete' };
  g.userData.piece = id;
  g.userData.update = (dt, data, p) => {
    t += dt;
    const motion = V.settings?.motion ?? 1;
    if (id === 'console' || id === 'booth' || id === 'wall') { const now = p?.g?.time; if (now !== scrolled) { scrolled = now; scroll(dt * motion); } }
    if (ghost) {
      age += dt; const u = clamp(age / dur, 0, 1), e = easeOut(u);
      ghost.visible = age > -0.3; band.visible = inner.visible = u > 0;
      inner.position.y = -(1 - e) * (sy + 0.05); if (parts.drift) parts.drift.visible = u > 0.6; band.position.y = Math.max(0.05, e * sy);
      if (u >= 1) { inner.position.y = 0; if (parts.drift) parts.drift.visible = true; g.remove(ghost, band); ghost = band = null; sh.visible = true; if (ring) ring.visible = true; }
    }
    if (parts.drift) { parts.drift.position.y = Math.sin(t * 0.9) * 0.08 * motion; if (id === 'column') parts.drift.rotation.y = t * 0.15 * motion; }
    if (ring) {
      const hurt = !!p?.g?.combat?.propHp?.has(p);
      ring.rotation.y = t * (hurt ? 2.5 : 0.4) * motion; ring.scale.setScalar(2.2 + Math.sin(t * (hurt ? 12 : 3)) * 0.1 * motion);
    }
  };
  return g;
}

// ------------------------------------------------------------ floor and boundary
function floorTexture(r, px) {
  return canvas(px, px, (x, w) => {
    const k = w / 2 / (r + 1), c = w / 2, ink = a => `rgba(20,72,50,${a})`;
    x.translate(c, c);
    const circle = (rad, lw, a, dash) => { x.beginPath(); x.setLineDash(dash ? dash.map(d => d * k) : []); x.arc(0, 0, rad * k, 0, TAU); x.lineWidth = lw * k; x.strokeStyle = ink(a); x.stroke(); x.setLineDash([]); };
    // a faint survey grid gives the void a sense of speed and distance
    x.save(); x.beginPath(); x.arc(0, 0, r * k, 0, TAU); x.clip();
    x.strokeStyle = ink(0.13); x.lineWidth = Math.max(2, 0.05 * k); x.beginPath();
    for (let i = -Math.floor(r / 2) * 2; i <= r; i += 2) { x.moveTo(i * k, -c); x.lineTo(i * k, c); x.moveTo(-c, i * k); x.lineTo(c, i * k); }
    x.stroke(); x.restore();
    circle(r - 0.5, 0.06, 0.55); circle(r * 0.5, 0.06, 0.25, [1.2, 0.6]); circle(3.2, 0.1, 0.45); circle(2.8, 0.04, 0.35);
    for (let i = 0; i < 120; i++) {
      const a = i / 120 * TAU, L = i % 10 === 0 ? 1.4 : i % 5 === 0 ? 0.8 : 0.4;
      x.beginPath(); x.moveTo(Math.cos(a) * (r - 0.5) * k, Math.sin(a) * (r - 0.5) * k); x.lineTo(Math.cos(a) * (r - 0.5 - L) * k, Math.sin(a) * (r - 0.5 - L) * k);
      x.lineWidth = (i % 10 ? 0.05 : 0.12) * k; x.strokeStyle = ink(i % 10 ? 0.35 : 0.6); x.stroke();
    }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      x.save(); x.rotate(i * Math.PI / 2);
      x.fillStyle = ink(0.5); x.beginPath(); x.moveTo(0, -4.2 * k); x.lineTo(0.4 * k, -3.5 * k); x.lineTo(-0.4 * k, -3.5 * k); x.fill();
      x.font = `700 ${Math.round(1.1 * k)}px monospace`; x.fillText('0' + (i + 1), 0, -(r - 2.8) * k);
      x.restore();
    }
    x.font = `600 ${Math.round(0.45 * k)}px monospace`; x.fillStyle = ink(0.45);
    x.fillText('LOADING PROGRAM', 0, -0.32 * k); x.fillText('COMBAT SIMULATION', 0, 0.36 * k);
  });
}

// A curtain of falling glyphs marks the edge, drawn dark so that it reads against white.
function curtain(r, h) {
  const glyphs = canvas(512, 256, (x, w, hh) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, hh); x.fillStyle = '#fff'; x.font = '900 28px monospace'; x.lineWidth = 2; x.strokeStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const set = '0123456789Z:.=*+-<>|¦#%&';
    for (let i = 0; i < 128; i++) {
      x.save(); x.translate((i % 16) * 32 + 16, (i >> 4) * 32 + 16); x.scale(-1, 1);
      if (i % 3) { x.fillText(set[(i * 7) % set.length], 0, 0); x.strokeText(set[(i * 7) % set.length], 0, 0); }
      else { x.lineWidth = 3; x.strokeStyle = '#fff'; x.beginPath(); let s = i * 9301 + 49297; const n = () => ((s = (s * 9301 + 49297) % 233280) / 233280); for (let j = 0; j < 4; j++) { const a = Math.floor(n() * 3) * 8 - 8, b = Math.floor(n() * 4) * 7 - 10; x.moveTo(a, b); if (n() < 0.5) x.lineTo(Math.floor(n() * 3) * 8 - 8, b); else x.lineTo(a, Math.floor(n() * 4) * 7 - 10); } x.stroke(); }
      x.restore();
    }
  });
  glyphs.colorSpace = THREE.NoColorSpace;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: glyphs }, time: { value: 0 }, cols: { value: Math.round(TAU * r / 0.45) }, rows: { value: Math.round(h / 0.45) }, eye: { value: new THREE.Vector3() }, strength: { value: W.curtainAlpha } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D map; uniform float time, cols, rows, strength; uniform vec3 eye; varying vec2 vUv; varying vec3 vW;
      float h1(float n){ vec3 q = fract(vec3(mod(n, 4096.0)) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 g = vUv * vec2(cols, rows), c = floor(g), f = fract(g);
        float s = h1(c.x), len = 6.0 + 8.0 * h1(c.x + 7.0), span = len + 3.0 + 6.0 * h1(c.x + 11.0);
        float d = mod(c.y + time * (2.0 + 4.0 * s) + s * 97.0, span);
        float trail = clamp(1.0 - d / len, 0.0, 1.0);
        float gi = floor(h1(c.x * 13.0 + c.y * 71.0 + floor(time * (1.0 + 3.0 * s)) * step(0.7, h1(c.y + c.x * 3.0))) * 128.0);
        float a = min(1.0, 1.6 * texture2D(map, (vec2(mod(gi, 16.0), floor(gi / 16.0)) + f) / vec2(16.0, 8.0)).r);
        float near = 1.0 - smoothstep(4.0, 18.0, distance(vW.xz, eye.xz));
        float top = 0.35 + 0.65 * h1(c.x + 5.0);
        float fade = (1.0 - smoothstep(top * 0.4, top, vUv.y)) * step(0.45, h1(c.x + 3.0) + near * 0.45);
        float base = (1.0 - smoothstep(0.0, 0.16, vUv.y)) * 0.5;
        vec3 col = mix(vec3(0.02, 0.3, 0.14), vec3(0.0, 0.08, 0.04), step(d, 1.0));
        // the void behind is brighter than white, so coverage is pushed toward opaque
        float k = clamp((a * sqrt(trail) * fade * (0.75 + 0.25 * near) + base * (0.7 + 0.3 * near)) * strength, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0 - (1.0 - k) * (1.0 - k));
      }`,
  });
  const m = dressing(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64, 1, true).translate(0, h / 2, 0), mat));
  m.renderOrder = 3; return m;
}

const arenas = new Set();
// Release arenas that have left the scene. The shell drops props without telling them.
export function sweepArenas(scene) {
  for (const g of arenas) {
    let o = g; while (o.parent) o = o.parent;
    if (o === scene) { g.userData.seen = true; continue; }
    if (g.userData.seen) { g.userData.dispose(); arenas.delete(g); }
  }
}

export async function arena(V, pr = {}) {
  const r = pr.data?.r || 20, n = pr.data?.pylons ?? 8, detail = V.q?.detail ?? 2, g = new THREE.Group();
  const own = [];   // made for this arena alone
  const floor = dressing(new THREE.Mesh(new THREE.PlaneGeometry(2 * r + 2, 2 * r + 2).rotateX(-Math.PI / 2).rotateY(Math.PI), decal(floorTexture(r, detail < 2 ? 1024 : 2048))));
  floor.position.y = 0.008; g.add(floor);
  const wall = curtain(r + 0.3, W.curtainM); g.add(wall);
  own.push(floor.geometry, floor.material, floor.material.map, wall.geometry, wall.material, wall.material.uniforms.map.value);
  // solid markings hold up at grazing angles where a texture thins out
  const ink = (geo, color) => { const m = dressing(new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); m.position.y = 0.01; g.add(m); own.push(m.geometry, m.material); return m; };
  ink(new THREE.RingGeometry(r - 0.05, r + 0.3, 96), 0x1f6b48);
  ink(mergeGeometries(Array.from({ length: 48 }, (_, i) => new THREE.RingGeometry(r - 0.75, r - 0.6, 4, 1, i / 48 * TAU, TAU / 48 * 0.6))), 0x3fae78);
  const T = (await loadArena(V)).pylon, drifts = [];
  if (T) {
    // pylons never move, so their fixed parts merge into one mesh per material
    const byMat = new Map();
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU, I = instance(T, detail);
      I.g.position.set(Math.sin(a) * (r + 1.8), 0, Math.cos(a) * (r + 1.8)); I.g.rotation.y = a; I.g.updateMatrixWorld(true);
      for (const k of ['body', 'code', 'detail']) I.parts[k]?.traverse(m => { if (!m.isMesh) return; let e = byMat.get(m.material); if (!e) byMat.set(m.material, e = []); e.push(m.geometry.clone().applyMatrix4(m.matrixWorld)); });
      if (I.parts.drift) { const d = new THREE.Group(); d.position.copy(I.g.position); d.add(I.parts.drift); g.add(d); drifts.push(d); }
    }
    for (const [mat, list] of byMat) { const geo = mergeGeometries(list); if (!geo) continue; own.push(geo); const m = new THREE.Mesh(geo, mat); m.castShadow = detail >= 2; m.receiveShadow = true; g.add(m); }
  }
  let t = 0;
  // Frees GPU memory. three.js uploads it again should the arena come back.
  g.userData.dispose = () => { for (const o of own) o.dispose(); };
  arenas.add(g);
  g.userData.update = (dt, data, p) => {
    const motion = V.settings?.motion ?? 1; t += dt * motion;
    wall.material.uniforms.time.value = t;
    const pl = p?.g?.player; if (pl) wall.material.uniforms.eye.value.fromArray(pl.pos);
    drifts.forEach((d, i) => { d.children[0].position.y = Math.sin(t + i) * 0.15 * motion; d.rotation.y = t * 0.3 + i; });
  };
  return g;
}
