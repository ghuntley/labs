// Small runtime models driven by prop data and state.
import * as THREE from '../../../vendor/three.module.min.js';
import { signTexture } from './view.js';
import { random } from '../../../engine/math.js';

const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
let soft;
function softTex() {
  if (soft) return soft; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return (soft = new THREE.CanvasTexture(cv));
}
const sprite = (c, s, o = 1) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); return m; };

function board(V, p, style) {
  const [w, h] = p.size, d = p.data, g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.y = h / 2; g.add(m);
  if (d.glow) mat.emissive = new THREE.Color(1, 1, 1), mat.emissiveIntensity = d.glow;
  let cur = null;
  g.userData.set = (st, pr) => { const t = d.texts ? d.texts[Math.round(st)] ?? d.texts[0] : (pr?.data?.text ?? d.text ?? ''); if (t === cur) return; cur = t; mat.map?.dispose(); mat.map = signTexture(t, w, h, d.style || style, d.colors); if (d.glow) mat.emissiveMap = mat.map; mat.needsUpdate = true; };
  g.userData.set(p.state || 0, p); return g;
}

// Painted portraits for the magic mirror's dating show.
function portrait(k) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 512; const c = cv.getContext('2d'), r = random(k + 3);
  const bg = ['#6a5ac8', '#e88aa8', '#7ab0e8', '#e8703a', '#5a8a3a'][k] || '#333'; c.fillStyle = bg; c.fillRect(0, 0, 384, 512);
  for (let i = 0; i < 26; i++) { const x = r() * 384, y = r() * 512; c.fillStyle = ['#ffd0e0', '#fff0a0', '#c0f0ff'][i % 3]; for (let j = 0; j < 6; j++) { c.beginPath(); c.ellipse(x + Math.cos(j) * 12, y + Math.sin(j) * 12, 10, 6, j, 0, 7); c.fill(); } }
  const lady = (x, y, s, hair, gown, skin = '#f4d0b0') => {
    c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 5; c.strokeStyle = '#2a1a20';
    const f = (col, fn) => { c.beginPath(); fn(); c.fillStyle = col; c.fill(); c.stroke(); };
    f(hair, () => c.ellipse(0, -150, 52, 62, 0, 0, 7)); f(gown, () => { c.moveTo(-30, -100); c.lineTo(30, -100); c.lineTo(90, 60); c.lineTo(-90, 60); c.closePath(); });
    f(skin, () => c.ellipse(0, -145, 38, 46, 0, 0, 7)); f(hair, () => { c.ellipse(0, -180, 44, 22, 0, Math.PI, 0); c.closePath(); });
    c.fillStyle = '#2a1a20'; for (const e of [-14, 14]) { c.beginPath(); c.arc(e, -148, 5, 0, 7); c.fill(); }
    c.strokeStyle = '#b02030'; c.beginPath(); c.arc(0, -132, 12, 0.2, 2.9); c.stroke();
    c.strokeStyle = '#2a1a20'; f('#f0c040', () => { c.moveTo(-26, -196); c.lineTo(-28, -226); c.lineTo(-12, -210); c.lineTo(0, -232); c.lineTo(12, -210); c.lineTo(28, -226); c.lineTo(26, -196); c.closePath(); });
    c.restore();
  };
  const L = [['#f0d060', '#6aa0e8'], ['#1a1a24', '#e8c030'], ['#c0481c', '#3a7a3a']];
  if (k === 0) L.forEach(([h, g], i) => { c.fillStyle = '#222'; c.fillRect(14 + i * 122, 150, 112, 200); lady(70 + i * 122, 320, 0.55, h, g); });
  else if (k <= 3) { if (k === 3) { c.fillStyle = '#ffb030'; c.fillRect(0, 420, 384, 92); c.fillStyle = '#5a6a8a'; c.fillRect(270, 120, 60, 300); c.beginPath(); c.moveTo(260, 120); c.lineTo(300, 40); c.lineTo(340, 120); c.fill(); } lady(192, 400, 1.5, ...L[k - 1]); }
  else lady(192, 400, 1.5, '#c0481c', '#3a7a3a');
  if (k >= 1 && k <= 3) { c.fillStyle = '#fff'; c.strokeStyle = '#402060'; c.lineWidth = 8; c.font = 'bold 90px Georgia'; c.textAlign = 'center'; c.strokeText(k, 70, 110); c.fillText(k, 70, 110); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export const make = {
  k_sign: (V, p) => board(V, p, 'wood'),
  k_card: (V, p) => board(V, p, 'card'),
  k_screen(V, p) {
    const [w, h] = p.size, g = new THREE.Group(), cache = {}, mat = new THREE.MeshBasicMaterial({ color: 0xdddddd, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), mat); m.scale.set(w, h, 1); m.position.y = h / 2; g.add(m);
    g.userData.set = st => { const k = Math.round(st); m.visible = k >= 0; if (k >= 0) { mat.map = cache[k] ||= portrait(k); mat.needsUpdate = true; } };
    return g;
  },
  k_orb(V, p) {
    const g = new THREE.Group(), s = p.size[0], c = p.data.color ?? 0xffd870;
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(s * 0.18, 1), new THREE.MeshBasicMaterial({ color: c })); g.add(core, sprite(c, s * 1.6, 0.8));
    let t = Math.random() * 5; g.userData.update = dt => { t += dt; core.rotation.y += dt * 2; g.children[1].scale.setScalar(s * (1.5 + Math.sin(t * 5) * 0.2)); }; return g;
  },
  // A glowing ring to fly or run through.
  k_ring(V, p) {
    const g = new THREE.Group(), r = p.size[0] / 2, c = p.data.color ?? 0xffd060;
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.05, 8, 48), glowMat(c, 0.9)), new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.14, 8, 48), glowMat(c, 0.25)));
    g.userData.update = dt => { g.children[0].rotation.z += dt; }; return g;
  },
  // A rope or chain from the prop origin to data.to (world) or straight up by size[1].
  k_rope(V, p) {
    const g = new THREE.Group(), chain = p.data.kind === 'chain', r = p.data.r || (chain ? 0.08 : 0.03);
    const end = pr => pr.data.to || [pr.pos[0], pr.pos[1] + pr.size[1], pr.pos[2]];
    let sim = null; try { sim = V.fx?.rope({ from: end(p), to: p.pos, kind: p.data.kind || 'rope', width: p.data.r ? p.data.r * 2 : undefined, sag: p.data.sag ?? 0.05 }); } catch {}
    if (sim?.at) {
      g.userData.noGi = true;
      let cut = false;
      g.userData.update = (dt, pr) => { if (sim.object) sim.object.visible = pr.visible; if (pr.data.cut && !cut) { cut = true; sim.cut(pr.data.cut); } if (!cut) sim.set(end(pr), pr.pos); };
      g.addEventListener('removed', () => sim.remove());
      return g;
    }
    sim?.remove?.();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6).translate(0, 0.5, 0), V.R.material(chain ? 'iron' : p.data.kind === 'vine' ? 'foliage' : 'rope')); g.add(m);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const fit = pr => { a.fromArray(pr.pos); if (pr.data.to) b.fromArray(pr.data.to); else b.set(a.x, a.y + pr.size[1], a.z); g.rotation.set(0, 0, 0); const d = b.sub(a); m.scale.y = Math.max(0.01, d.length()); m.quaternion.setFromUnitVectors(up, d.normalize()); };
    fit(p); g.userData.update = (dt, pr) => fit(pr); g.userData.noGi = true; return g;
  },
  // Simulated cloth hanging from the prop origin. state opens a curtain; data.drop lets it fall.
  k_cloth(V, p) {
    const g = new THREE.Group(), [w, h] = p.size, d = p.data; g.userData.noGi = true;
    let sim = null; try { sim = V.fx?.cloth({ kind: 'curtain', ...d, w, h, pos: p.pos, yaw: p.rot[1] }); } catch {}
    if (sim?.push) {
      let open = -1, fell = false, at = '', vis = true;
      g.userData.update = (dt, pr) => {
        const k = pr.pos.join() + pr.rot[1]; if (k !== at) { at = k; sim.set({ pos: pr.pos, yaw: pr.rot[1] }); }
        if (pr.state !== open) { open = pr.state; sim.set({ open }); }
        if (pr.visible !== vis) { vis = pr.visible; sim.set({ visible: vis }); }
        if (pr.data.drop && !fell) { fell = true; sim.release(); }
      };
      g.addEventListener('removed', () => sim.remove());
      return g;
    }
    sim?.remove?.();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, -h / 2, 0), new THREE.MeshStandardMaterial({ color: d.color || '#8a2030', side: THREE.DoubleSide, roughness: 0.9 })); g.add(m);
    g.userData.update = (dt, pr) => { m.scale.x = 1 - pr.state * 0.8; m.visible = !pr.data.drop; };
    return g;
  },
  // Constellation: data.pts [[x,y,z]] relative; state = number of points lit.
  k_stars(V, p) {
    const g = new THREE.Group(), pts = p.data.pts.map(q => new THREE.Vector3(...q)), s = p.data.s || 4;
    const stars = pts.map(q => { const o = sprite(0xcfe0ff, s); o.position.copy(q); g.add(o); return o; });
    const geo = new THREE.BufferGeometry().setFromPoints(pts), line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x9fc0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    stars.forEach(o => { o.material.fog = false; }); g.add(line); g.userData.noGi = true;
    g.userData.set = st => { geo.setDrawRange(0, Math.max(0, Math.round(st))); stars.forEach((o, i) => o.scale.setScalar(i < st ? s * 1.6 : s)); };
    return g;
  },
  // A column of light.
  k_beam(V, p) {
    const [w, h] = p.size, g = new THREE.Group(), c = p.data.color ?? 0xffd080;
    for (const [k, o] of [[1, 0.12], [0.6, 0.18], [0.3, 0.3]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 * k, w / 2 * k, h, 24, 1, true).translate(0, h / 2, 0), glowMat(c, o)); g.add(m); }
    g.userData.noGi = true; g.userData.set = st => g.children.forEach((m, i) => { m.material.opacity = [0.12, 0.18, 0.3][i] * st; }); return g;
  },
};
