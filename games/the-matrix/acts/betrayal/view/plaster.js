// The lath wall between shaft and bathroom: bullet holes, light shafts, shadows of troopers, and the breach.
import { THREE, mesh, beamTex, glowTex, puffTex, canvasTex, isFallback, sprite } from './core.js';
import { surface } from './surface.js';
import { rng } from '../../../core/util.js';

const W = 4, H = 3.6, MAX = 96, TILE = 1.6, ROWS = 32;   // matches the `lath` material of the set

// A helmeted trooper with a carbine, drawn into a w x h box.
function trooper(c, w, h) {
  const P = pts => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h))); c.closePath(); c.fill(); };
  c.beginPath(); c.ellipse(w * 0.5, h * 0.15, w * 0.17, h * 0.1, 0, Math.PI, 0); c.lineTo(w * 0.7, h * 0.18); c.lineTo(w * 0.3, h * 0.18); c.fill();
  c.beginPath(); c.ellipse(w * 0.5, h * 0.2, w * 0.12, h * 0.08, 0, 0, 7); c.fill();
  P([[0.44, 0.25], [0.56, 0.25], [0.58, 0.3], [0.42, 0.3]]);
  P([[0.22, 0.31], [0.4, 0.28], [0.6, 0.28], [0.78, 0.31], [0.86, 0.38], [0.88, 0.6], [0.78, 0.64], [0.74, 0.5], [0.73, 1], [0.27, 1], [0.26, 0.5], [0.22, 0.64], [0.12, 0.6], [0.14, 0.38]]);
  P([[0.14, 0.56], [0.5, 0.44], [0.56, 0.5], [0.22, 0.66]]);
  P([[0.86, 0.56], [0.62, 0.48], [0.6, 0.55], [0.8, 0.66]]);
  P([[0.3, 0.5], [0.98, 0.36], [1, 0.4], [0.34, 0.57]]);
  P([[0.6, 0.48], [0.68, 0.46], [0.72, 0.58], [0.65, 0.6]]);
}

/** Light leaking through the gaps in the lath around a trooper, cut by his silhouette. */
function leakTex() {
  return canvasTex(256, 384, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, h * 0.55);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    // gaps between strips: the plane is 1.1 x 1.65 m with a strip every 5 cm
    const pitch = h / (1.65 / (TILE / ROWS)), r = rng(8);
    c.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < h; y += pitch) { c.fillStyle = `rgba(0,0,0,${0.5 + r() * 0.3})`; c.fillRect(0, y, w, pitch * 0.55); }
    c.globalCompositeOperation = 'source-over';
    c.save(); c.translate(w * 0.14, h * 0.08); c.shadowColor = '#000'; c.shadowBlur = 5; c.fillStyle = '#000'; trooper(c, w * 0.72, h * 0.95); c.restore();
    c.globalCompositeOperation = 'destination-in';
    const m = c.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h * 0.45, h * 0.54); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.translate(w / 2, 0); c.scale(0.62, 1); c.translate(-w / 2, 0); c.fillStyle = m; c.fillRect(-w, 0, w * 3, h); c.restore();
  }, { flip: true });
}

let lathMaps = null;
/** Fetch the wall's surface maps ahead of `plasterWall`, so its material is complete when first drawn. */
export async function loadPlaster(V) {
  lathMaps = null;
  if (!(V.q?.detail > 0) || !V.assets) return;
  const S = surface('lath.m');
  try { lathMaps = (await Promise.all([S.normal, S.orm].map(n => V.assets.texture(`assets/betrayal/tex/${n}.webp`, { repeat: true, flipY: false })))).map(t => t.image); } catch { lathMaps = null; }
}
export const dropPlaster = () => { lathMaps = null; };

export function plasterWall(V, p) {
  const lo = (V.q?.detail ?? 2) < 2, g = new THREE.Group(), cw = lo ? 768 : 1024, ch = Math.round(cw * H / W), px = cw / 512;
  const tex = canvasTex(cw, ch, () => {}, { flip: true }), c = tex.image.getContext('2d');
  const base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const b = base.getContext('2d');
  { // Stand-in until the lath texture arrives.
    const r = rng(3), pitch = ch / (H / (TILE / ROWS)); b.fillStyle = '#16120e'; b.fillRect(0, 0, cw, ch);
    for (let y = 0; y < ch; y += pitch) { const v = r() * 26; b.fillStyle = `rgb(${70 + v | 0},${58 + v | 0},${44 + v * 0.7 | 0})`; b.fillRect(0, y, cw, pitch * 0.72); }
  }
  const X = z => (0.5 + z / W) * cw, Y = y => (1 - y / H) * ch;
  // With the prop yawed +90°, local +X points to world -Z and local -Z into the shaft.
  const lx = z => -z;
  const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0x9a9284, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  const geo = new THREE.PlaneGeometry(W, H).rotateY(Math.PI);   // face the shaft (-Z local); u runs with world +Z
  const wall = mesh(geo, mat, 0, H / 2, 0, g); wall.receiveShadow = true; wall.userData.damp = true;
  // Tile placement that lines up with the lath above and below (u = world z, v = world y).
  const y0 = p.pos?.[1] ?? 14, tw = cw * TILE / W, th = ch * TILE / H, fr = v => v - Math.floor(v);
  const ox = fr(-W / 2 / TILE) * tw, oy = fr(-(y0 + H) / TILE) * th;
  const tile = (ctx, img) => { for (let x = -ox; x < cw; x += tw) for (let y = -oy; y < ch; y += th) ctx.drawImage(img, x, y, tw + 0.5, th + 0.5); };
  let drawn = -1;
  V.assets?.texture('assets/betrayal/tex/lath.webp', { srgb: true, repeat: true, flipY: false }).then(t => {
    if (!t?.image) return; tile(b, t.image);
    const r = rng(5); for (let i = 0; i < 26; i++) { const x = r() * cw, y = r() * ch, R = 60 + r() * 160, gr = b.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(20,16,10,.35)'); gr.addColorStop(1, 'rgba(20,16,10,0)'); b.fillStyle = gr; b.fillRect(x - R, y - R, R * 2, R * 2); }
    drawn = -1;
  }).catch(() => {});
  // All three maps share one layout, as parallax mapping requires. The wall is a single sheet, so its outline stays whole.
  const S = surface('lath.m'); mat.name = 'lath.wall'; mat.userData.finish = { ...S.finish };
  if (lathMaps) {
    const tiled = img => { const n = canvasTex(cw, ch, ctx => tile(ctx, img), { flip: true }); n.colorSpace = THREE.NoColorSpace; return n; };
    mat.normalMap = tiled(lathMaps[0]); mat.normalScale.set(0.8, 0.8); mat.roughnessMap = mat.aoMap = tiled(lathMaps[1]); mat.roughness = 1;
    if (!isFallback(V.R)) mat.userData.pom = { ...S.pom, silhouette: false };
  }

  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(1.6, 1.5, 1.3), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-0.015, 0, 0, 0.015, 0, 0, 0.07, 0, -1.5, -0.07, 0, -1.5, 0, -0.015, 0, 0, 0.015, 0, 0, 0.07, -1.5, 0, -0.07, -1.5], 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0], 2)); sg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const shafts = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: beamTex(), color: 0xfff0d0, opacity: 0.22, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), MAX);
  const back = mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 1.1), side: THREE.DoubleSide }), 0, H / 2, 0.06, g);
  // Troopers behind the wall, seen as silhouettes in the light that leaks through.
  const leak = leakTex(), gain = isFallback(V.R) ? 0.9 : 0.6;
  const shadows = [0, 1, 2].map(() => {
    const s = mesh(new THREE.PlaneGeometry(1.1, 1.65).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: leak, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }), 0, 0, -0.1, g);
    const f = mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffe0b0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }), -0.36, 0.1, -0.02, s);
    s.userData.f = f; s.visible = false; s.renderOrder = 2; return s;
  });
  // Small puffs of plaster dust for the first-person fight.
  const puffs = Array.from({ length: 8 }, () => { const s = sprite(g, [0, 0, 0], 0x8a8070, 0.2, 0, puffTex(), false); s.visible = false; s.userData.t = 9; return s; });
  let pi = 0;
  for (const o of [glow, shafts]) { o.count = 0; o.frustumCulled = false; g.add(o); }
  wall.userData.noGI = back.userData.noGI = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let stage = -1, ref = null, t = 0;
  const ragged = (cx, cy, rx, ry, seed) => { const r = rng(seed); c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, k = 0.8 + r() * 0.3; c.lineTo(X(cx) + Math.cos(a) * rx / W * cw * k, Y(cy) + Math.sin(a) * ry / H * ch * k); } c.fill(); };
  function redraw(holes, st) {
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cw, ch); c.drawImage(base, 0, 0);
    c.fillStyle = 'rgba(150,140,120,.45)'; for (const [z, y] of holes) { c.beginPath(); c.ellipse(X(z), Y(y), 8 * px, 5 * px, 0, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(20,15,10,.6)'; for (const [z, y] of holes) { c.beginPath(); c.arc(X(z), Y(y), 4.5 * px, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    for (const [z, y] of holes) { c.beginPath(); c.arc(X(z), Y(y), 2.8 * px, 0, 7); c.fill(); }
    if (st === 1) ragged(0, 1.5, 0.3, 0.32, 1); if (st === 2) ragged(0.1, 1.5, 1.9, 1.75, 2);
    tex.needsUpdate = true;
    const n = st === 2 ? 0 : Math.min(MAX, holes.length);
    for (let i = 0; i < n; i++) { const [z, y] = holes[i]; v.set(lx(z), y, -0.01); m4.compose(v, q.identity(), one.setScalar(0.12)); glow.setMatrixAt(i, m4); q.setFromEuler(e.set(-0.25 - (i % 5) * 0.05, ((i * 7) % 9 - 4) * 0.06, 0)); m4.compose(v, q, one.setScalar(1)); shafts.setMatrixAt(i, m4); }
    glow.count = shafts.count = n; glow.instanceMatrix.needsUpdate = shafts.instanceMatrix.needsUpdate = true;
    back.visible = st === 0 && n > 0;
  }
  g.userData.update = (dt, d, p) => {
    t += dt; const holes = d.holes || [], st = p.state > 0.8 ? 2 : p.state > 0.2 ? 1 : 0;
    const rev = holes.length + (d.rev || 0) * 1000;
    if (rev !== drawn || st !== stage || holes !== ref) { redraw(holes, st); drawn = rev; stage = st; ref = holes; }
    const S = d.shadows || [];
    shadows.forEach((s, i) => {
      const o = S[i]; s.visible = !!o; if (!o) return;
      // The chest of the silhouette sits on the target point.
      const sz = o.size || 1; s.position.set(lx(o.z), o.y - 0.08 * sz, -0.1); s.scale.set(o.flip ? -sz : sz, sz, 1);
      const k = o.k, hit = o.hit || 0;
      s.material.opacity = 0.92 * Math.min(1, (o.t ?? 1) * 3); s.material.color.setRGB(gain * (1 + k * 0.6 + hit), gain * (0.92 - k * 0.45 + hit), gain * (0.72 - k * 0.5 + hit));
      const f = s.userData.f; f.scale.setScalar(0.7 + k * 2.2 + Math.sin(t * 30) * 0.05); f.material.color.setRGB(1.5, 1.3 - k, 1 - k);
    });
    if (d.puffs?.length) for (const [z, y] of d.puffs.splice(0)) { const s = puffs[pi++ % puffs.length]; s.userData.t = 0; s.position.set(lx(z), y, -0.05); s.material.rotation = t * 3; }
    for (const s of puffs) { const u = (s.userData.t += dt) / 0.7; s.visible = u < 1; if (u < 1) { s.scale.setScalar(0.08 + u * 0.3); s.position.z = -0.05 - u * 0.15; s.position.y -= dt * 0.1; s.material.opacity = 0.45 * (1 - u); } }
    // Seen end-on in first person the shafts only smear the view.
    shafts.visible = !d.gun; shafts.material.opacity = (shafts.count > 20 ? 0.1 : 0.16) + 0.02 * Math.sin(t * 3);
    glow.visible = !d.gun; mat.color.setHex(d.gun ? 0x847c70 : 0x9a9284);
  };
  g.userData.dispose = () => { for (const t of [tex, leak, mat.normalMap, mat.roughnessMap]) if (t) { t.dispose(); t.image.width = t.image.height = 1; } base.width = base.height = 1; glow.dispose(); shafts.dispose(); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); };
  return g;
}
