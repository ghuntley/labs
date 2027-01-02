// The lath wall between shaft and bathroom: bullet holes, light shafts, shadows of troopers, and the breach.
import { THREE, mesh, beamTex, glowTex, canvasTex } from './core.js';
import { rng } from '../../../core/util.js';

const W = 4, H = 3.6, MAX = 96;
export function plasterWall(V, p) {
  const g = new THREE.Group(), cw = 512, ch = 460;
  const tex = canvasTex(cw, ch, () => {}, { flip: true }), c = tex.image.getContext('2d');
  const base = document.createElement('canvas'); base.width = cw; base.height = ch;
  { const b = base.getContext('2d'), r = rng(3); b.fillStyle = '#8a8272'; b.fillRect(0, 0, cw, ch);
    for (let y = 0; y < ch; y += 9) { b.fillStyle = `rgb(${110 + r() * 30 | 0},${92 + r() * 20 | 0},${70 + r() * 15 | 0})`; b.fillRect(0, y, cw, 6); for (let i = 0; i < 8; i++) { b.fillStyle = 'rgba(170,165,150,.8)'; b.beginPath(); b.ellipse(r() * cw, y + 7, 8 + r() * 30, 3 + r() * 4, 0, 0, 7); b.fill(); } }
    for (let i = 0; i < 1500; i++) { b.fillStyle = `rgba(30,25,20,${r() * .15})`; b.fillRect(r() * cw, r() * ch, 3 + r() * 20, 2 + r() * 8); } }
  const X = z => (0.5 + z / W) * cw, Y = y => (1 - y / H) * ch;
  // With the prop yawed +90°, local +X points to world -Z and local -Z into the shaft.
  const lx = z => -z;
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 });
  const geo = new THREE.PlaneGeometry(W, H).rotateY(Math.PI);   // face the shaft (-Z local); u runs with world +Z
  const wall = mesh(geo, mat, 0, H / 2, 0, g); wall.receiveShadow = true;
  // studs
  const studM = new THREE.MeshStandardMaterial({ color: 0x4a3c2c, roughness: 0.9 }), studs = [];
  for (let i = 0; i < 9; i++) { const s = mesh(new THREE.BoxGeometry(0.05, H, 0.08), studM, -1.8 + i * 0.45, H / 2, -0.05, g); studs.push(s); }

  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(2.2, 2.1, 1.8), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-0.02, 0, 0, 0.02, 0, 0, 0.09, 0, -1.5, -0.09, 0, -1.5, 0, -0.02, 0, 0, 0.02, 0, 0, 0.09, -1.5, 0, -0.09, -1.5], 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0], 2)); sg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const shafts = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: beamTex(), color: 0xfff0d0, opacity: 0.55, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), MAX);
  const back = mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.55, 1.35), side: THREE.DoubleSide }), 0, H / 2, 0.06, g);
  // shadows of troopers behind the wall, seen as soft dark shapes with a torch glare
  const blobT = canvasTex(64, 128, (x, w, h) => { x.filter = 'blur(6px)'; x.fillStyle = '#000'; x.beginPath(); x.arc(32, 26, 13, 0, 7); x.fill(); x.beginPath(); x.ellipse(32, 80, 24, 44, 0, 0, 7); x.fill(); }, { flip: true });
  const shadows = [0, 1, 2].map(() => { const s = mesh(new THREE.PlaneGeometry(0.75, 1.5), new THREE.MeshBasicMaterial({ map: blobT, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }), 0, 0, -0.1, g); const f = mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffe0b0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 0, 0.1, -0.02, s); s.userData.f = f; s.visible = false; return s; });
  for (const o of [glow, shafts]) { o.count = 0; o.frustumCulled = false; g.add(o); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let drawn = -1, stage = -1, ref = null, t = 0;
  const ragged = (cx, cy, rx, ry, seed) => { const r = rng(seed); c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, k = 0.8 + r() * 0.3; c.lineTo(X(cx) + Math.cos(a) * rx / W * cw * k, Y(cy) + Math.sin(a) * ry / H * ch * k); } c.fill(); };
  function redraw(holes, st) {
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, cw, ch); c.drawImage(base, 0, 0);
    c.fillStyle = 'rgba(20,15,10,.5)'; for (const [z, y] of holes) { c.beginPath(); c.arc(X(z), Y(y), 7, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    for (const [z, y] of holes) { c.beginPath(); c.arc(X(z), Y(y), 3.2, 0, 7); c.fill(); }
    if (st === 1) ragged(0, 1.5, 0.28, 0.3, 1); if (st === 2) ragged(0.1, 1.5, 1.9, 1.75, 2);
    tex.needsUpdate = true;
    const n = st === 2 ? 0 : Math.min(MAX, holes.length);
    for (let i = 0; i < n; i++) { const [z, y] = holes[i]; v.set(lx(z), y, -0.01); m4.compose(v, q.identity(), one.setScalar(0.16)); glow.setMatrixAt(i, m4); q.setFromEuler(e.set(-0.25 - (i % 5) * 0.05, ((i * 7) % 9 - 4) * 0.06, 0)); m4.compose(v, q, one.setScalar(1)); shafts.setMatrixAt(i, m4); }
    glow.count = shafts.count = n; glow.instanceMatrix.needsUpdate = shafts.instanceMatrix.needsUpdate = true;
    back.visible = st === 0 && n > 0; studs.forEach((s, i) => { s.visible = st < 2 && !(st === 1 && i === 4); });
  }
  g.userData.update = (dt, d, p) => {
    t += dt; const holes = d.holes || [], st = p.state > 0.8 ? 2 : p.state > 0.2 ? 1 : 0;
    if (holes.length !== drawn || st !== stage || holes !== ref) { redraw(holes, st); drawn = holes.length; stage = st; ref = holes; }
    const S = d.shadows || [];
    shadows.forEach((s, i) => { const o = S[i]; s.visible = !!o; if (!o) return; s.position.set(lx(o.z), o.y - 0.25, -0.1); const f = s.userData.f; f.scale.setScalar(0.6 + o.k * 1.6 + Math.sin(t * 30) * 0.05); f.material.color.setRGB(1.5, 1.3 - o.k, 1 - o.k); });
    shafts.material.opacity = 0.5 + 0.08 * Math.sin(t * 3);
  };
  g.userData.dispose = () => { tex.dispose(); blobT.dispose(); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); };
  return g;
}
