// Gameplay cues in the world: attack warnings, hazard rings, projectiles.
import * as THREE from '../vendor/three.module.min.js';

function paint(n, draw) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d'), n / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const radial = (x, m, stops) => { const g = x.createRadialGradient(m, m, 0, m, m, m); for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, m * 2, m * 2); };

// An exclamation mark with a dark rim and a warm halo.
function drawMark(x, m) {
  const shape = () => {
    x.beginPath(); x.moveTo(m - 16, 22); x.quadraticCurveTo(m, 8, m + 16, 22); x.lineTo(m + 6, 80); x.quadraticCurveTo(m, 86, m - 6, 80); x.closePath();
    x.moveTo(m + 11, 104); x.arc(m, 104, 11, 0, Math.PI * 2);
  };
  const halo = x.createRadialGradient(m, m, 4, m, m, m); halo.addColorStop(0, 'rgba(255,170,60,0.5)'); halo.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = halo; x.fillRect(0, 0, m * 2, m * 2);
  x.lineJoin = 'round'; shape(); x.lineWidth = 10; x.strokeStyle = 'rgba(60,18,6,0.9)'; x.stroke();
  const g = x.createLinearGradient(0, 12, 0, 118); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.5, '#ffc23a'); g.addColorStop(1, '#ff7a22'); x.fillStyle = g; shape(); x.fill();
}
function drawGlint(x, m) {
  radial(x, m, [[0, 1], [0.15, 0.6], [0.5, 0.12], [1, 0]]);
  x.fillStyle = '#fff';
  for (const [r, l] of [[0, 1], [Math.PI / 2, 1], [Math.PI / 4, 0.5], [-Math.PI / 4, 0.5]]) {
    x.save(); x.translate(m, m); x.rotate(r); x.beginPath(); x.moveTo(-m * l, 0); x.quadraticCurveTo(0, -m * 0.1, m * l, 0); x.quadraticCurveTo(0, m * 0.1, -m * l, 0); x.fill(); x.restore();
  }
}
// A broken ring that closes in as a blow gathers.
function drawGather(x, m) {
  radial(x, m, [[0, 0], [0.7, 0], [0.87, 0.3], [0.92, 1], [0.96, 0.4], [1, 0]]);
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.moveTo(m, m); x.arc(m, m, m, a, a + 0.16); x.fill(); }
  x.globalCompositeOperation = 'source-over';
}
const drawFan = cone => (x, m) => {
  const fan = r => { x.beginPath(); x.moveTo(m, m); x.arc(m, m, r, -Math.PI / 2 - cone, -Math.PI / 2 + cone); x.closePath(); };
  x.save(); fan(m); x.clip();
  radial(x, m, [[0, 0.6], [0.15, 0.8], [0.7, 0.5], [0.95, 0.35], [1, 0]]);
  x.strokeStyle = '#fff'; x.lineWidth = m * 0.05; fan(m * 0.97); x.stroke();
  x.restore();
};

export async function createPlayView(V) {
  const root = new THREE.Group(); V.scene.add(root);
  const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const T = { mark: paint(128, drawMark), glint: paint(128, drawGlint), gather: paint(128, drawGather),
    edge: paint(256, (x, m) => radial(x, m, [[0, 0.1], [0.7, 0.2], [0.91, 0.6], [0.94, 1], [0.975, 1], [1, 0]])),
    fill: paint(128, (x, m) => radial(x, m, [[0, 0.35], [0.8, 0.6], [0.97, 1], [1, 0]])),
    shade: paint(128, (x, m) => radial(x, m, [[0, 0.5], [0.9, 0.8], [1, 0]])) };
  const fans = new Map();
  const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6).rotateX(Math.PI / 2), tipGeo = new THREE.ConeGeometry(0.05, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const fletchGeo = new THREE.BoxGeometry(0.14, 0.01, 0.2).translate(0, 0, -0.36), trailGeo = new THREE.CylinderGeometry(0.05, 0.005, 1.6, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -1.2);
  const flatMat = (color, opacity, add, map = null) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const decal = (map, color, opacity, order = 2) => { const m = new THREE.Mesh(quad, flatMat(color, opacity, false, map)); m.renderOrder = order; return m; };
  const sprite = (map, color, add) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); s.renderOrder = 10; return s; };
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.7 }), tipMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.8, roughness: 0.35 });
  const fletchMat = new THREE.MeshStandardMaterial({ color: 0xc83a2a, roughness: 0.8 }), trailMat = flatMat(0xffb070, 0.35, true);
  const marks = new Map(), rings = new Map(), arrows = new Map(), cones = new Map(), veiled = new Map();
  const makeCone = w => { const k = w.cone.toFixed(2); if (!fans.has(k)) fans.set(k, paint(256, drawFan(w.cone))); return decal(fans.get(k), 0xffe9a0, 0.3); };
  const sweep = (map, keep) => { for (const [k, o] of map) if (!keep.has(k)) { o.removeFromParent(); if (map !== arrows) o.traverse(c => c.material?.dispose()); map.delete(k); } };
  const get = (map, k, make) => { let o = map.get(k); if (!o) { map.set(k, o = make()); root.add(o); } return o; };
  const group = (...kids) => { const o = new THREE.Group(); o.add(...kids); return o; };
  const makeMark = () => group(sprite(T.mark, 0xffffff), decal(T.gather, 0xffb030, 0.9), sprite(T.glint, 0xffe0a0, true));
  const makeArrow = () => { const f2 = new THREE.Mesh(fletchGeo, fletchMat); f2.rotation.z = Math.PI / 2; return group(new THREE.Mesh(shaftGeo, shaftMat), new THREE.Mesh(tipGeo, tipMat), new THREE.Mesh(fletchGeo, fletchMat), f2, new THREE.Mesh(trailGeo, trailMat)); };
  const at = new THREE.Vector3(), warm = new THREE.Color(0xffb030), hot = new THREE.Color(0xff4a20);

  // Fighters who stray between the lens and the hero turn see-through.
  const unveil = f => { veiled.delete(f); V.figure(f)?.setFx('fade', f.effects.fade || 0); };
  function fade(f, want, dt) {
    const fig = V.figure(f); if (!fig) { veiled.delete(f); return; }
    let v = veiled.get(f) || 0; v += (want - v) * Math.min(1, dt * 10);
    if (want <= 0.02 && v < 0.03) return unveil(f);
    veiled.set(f, v); fig.setFx('fade', Math.max(v, f.effects.fade || 0));
  }
  function veil(g, S, dt) {
    const p = g.player, c = g.cam, on = !!p && !!S.fight && c.mode === 'follow' && !g.cine;
    if (!on && !veiled.size) return;
    const seen = new Set();
    if (on) {
      const cx = c.pos[0], cz = c.pos[2], dx = p.pos[0] - cx, dz = p.pos[2] - cz, L = Math.hypot(dx, dz) || 1;
      for (const f of S.fighters) {
        if (f.gone || f.mount || f === p) continue;
        const ex = f.pos[0] - cx, ez = f.pos[2] - cz, u = (ex * dx + ez * dz) / L, side = Math.abs(ex * dz - ez * dx) / L;
        const near = Math.max(0, 1 - (Math.hypot(ex, ez) - 0.8) / 1.6);
        const block = f.up && u > 0 && u < L - 1.8 ? Math.max(0, Math.min(1, 1.5 - side / (0.3 + f.r))) : 0;
        const want = Math.min(0.6, Math.max(near, block) * 0.7);
        if (want > 0.02 || veiled.has(f)) { seen.add(f); fade(f, want, dt); }
      }
    }
    for (const f of [...veiled.keys()]) if (!seen.has(f)) fade(f, 0, dt);
  }

  return {
    event() {},
    update(g, dt, rdt = dt) {
      const S = g.sys; if (!S) return;
      veil(g, S, rdt || 1);
      const warn = new Set(S.fighters.filter(f => f.up && f.side === 'foe' && f.f?.st === 'windup'));
      sweep(marks, warn);
      for (const f of warn) {
        const o = get(marks, f, makeMark), [m, r, s] = o.children, u = Math.min(1, f.f.t / (f.f.dur || 0.6)), pop = u < 0.2 ? 1 + Math.sin(u / 0.2 * Math.PI) * 0.35 : 1;
        o.position.fromArray(f.pos);
        const k = (0.55 + 0.15 * u) * pop * Math.max(0.8, f.h / 1.8);
        m.position.y = f.h * f.size + 0.45; m.scale.set(k, k, 1); m.material.opacity = Math.min(1, u * 8);
        r.position.y = 0.06; r.scale.setScalar((f.r + 0.35) * (1.6 - 0.6 * u)); r.rotation.y = u * 1.5; r.material.color.lerpColors(warm, hot, u); r.material.opacity = 0.45 + 0.4 * u;
        // A glint on the weapon before it falls.
        const fig = V.figure(f), hand = fig && (f.held.handR ? 'handR' : f.held.handL ? 'handL' : null), gl = Math.max(0, 1 - Math.abs(u - 0.45) / 0.3);
        s.visible = !!hand && gl > 0 && (V.settings.flash ?? 1) > 0;
        if (s.visible) { fig.socket(hand).getWorldPosition(at); s.position.set(at.x - f.pos[0], at.y - f.pos[1] + 0.25, at.z - f.pos[2]); s.scale.setScalar(0.9 * gl); s.material.rotation = u * 3; }
      }
      sweep(rings, new Set(S.hazards));
      for (const h of S.hazards) {
        const r = get(rings, h, () => group(decal(T.shade, 0x401008, 0.35, 1), decal(T.fill, 0xff7a28, 0.55, 2), decal(T.edge, 0xff5a28, 0.95, 3))), u = Math.min(1, h.t / h.dur);
        r.position.set(h.pos[0], h.pos[1] + 0.08, h.pos[2]);
        r.children[0].scale.setScalar(h.r); r.children[1].scale.setScalar(Math.max(0.01, h.r * u)); r.children[2].scale.setScalar(h.r);
        r.children[2].material.opacity = 0.8 + 0.2 * Math.sin(h.t * 18);
      }
      sweep(cones, new Set(S.watchers || []));
      for (const w of S.watchers || []) {
        const m = get(cones, w, () => makeCone(w));
        // The fan in the texture points along -Z once laid flat.
        m.position.set(w.a.pos[0], w.a.pos[1] + 0.12, w.a.pos[2]); m.rotation.y = w.a.yaw + Math.PI; m.scale.setScalar(w.range);
        m.material.color.setRGB(1, 0.85 - w.alarm * 0.6, 0.55 - w.alarm * 0.45); m.material.opacity = 0.3 + w.alarm * 0.3;
      }
      sweep(arrows, new Set(S.shots));
      for (const s of S.shots) { const m = get(arrows, s, makeArrow); m.position.fromArray(s.pos); m.lookAt(s.pos[0] + s.vel[0], s.pos[1] + s.vel[1], s.pos[2] + s.vel[2]); }
    },
    clear() { for (const m of [marks, rings, arrows, cones]) sweep(m, new Set()); for (const f of [...veiled.keys()]) unveil(f); },
  };
}
