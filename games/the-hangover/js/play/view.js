// 3D extras for set pieces: the knack pulse, trails to clues and thrown objects.
export async function createPlayView(V) {
  const { THREE, R } = V, root = new THREE.Group(); root.name = 'play'; V.root.add(root);
  const live = [];
  const ringGeo = new THREE.RingGeometry(0.92, 1, 64); ringGeo.rotateX(-Math.PI / 2);
  const dotGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const glow = (color, o = 0.8) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const add = (obj, sec, fn) => { root.add(obj); live.push({ obj, t: 0, sec, fn }); };
  let held = null, heldId = '';

  const api = {
    event(e, g) {
      if (e.type === 'knock') V.knock?.(e.thing, e.vel, { smash: e.smash, spin: [e.spin, e.spin * 0.4, e.spin * 0.7] });
      else if (e.type === 'pulse') {
        for (let i = 0; i < 2; i++) {
          const m = new THREE.Mesh(ringGeo, glow(e.color)); m.position.set(e.pos[0], e.pos[1] + 0.06, e.pos[2]);
          add(m, 1.1 + i * 0.25, (u, o) => { const k = Math.max(0, u * (1 + i * 0.25) - i * 0.25); o.scale.setScalar(0.3 + (1 - (1 - k) ** 3) * Math.min(e.r, 14)); o.material.opacity = 0.7 * (1 - k); });
        }
      } else if (e.type === 'trail') {
        let path; try { const to = g.where(e.to).pos; path = [[...e.from.pos], ...g.world.route(e.from.pos, to, 0.25)]; } catch { return; }
        const grp = new THREE.Group(), mat = glow(e.color, 0.9); let n = 0;
        for (let i = 1; i < path.length && n < 60; i++) {
          const a = path[i - 1], b = path[i], d = Math.hypot(b[0] - a[0], b[2] - a[2]);
          for (let s = 0.6; s < d && n < 60; s += 0.7, n++) { const m = new THREE.Mesh(dotGeo, mat); m.position.set(a[0] + (b[0] - a[0]) * s / d, a[1] + 0.12, a[2] + (b[2] - a[2]) * s / d); m.userData.i = n; grp.add(m); }
        }
        grp.material = mat;
        add(grp, 3.5, (u, o, t) => { mat.opacity = Math.min(1, (1 - u) * 3) * 0.8; for (const m of o.children) m.scale.setScalar(0.7 + 0.6 * Math.max(0, Math.sin(t * 6 - m.userData.i * 0.6))); });
      }
    },
    update(g, dt) {
      for (let i = live.length - 1; i >= 0; i--) { const l = live[i]; l.t += dt; const u = l.t / l.sec; if (u >= 1) { drop(l); live.splice(i, 1); } else l.fn(u, l.obj, l.t); }
      const s = g.ui.game;
      if (s?.kind === 'toss' && s.obj) {
        if (!held || heldId !== s.item) { held?.removeFromParent(); heldId = s.item; held = new THREE.Group(); held.add(V.item(s.item) || new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshStandardMaterial({ color: 0xaa6644 }))); root.add(held); }
        held.visible = true; held.position.set(...s.obj); held.rotation.x += dt * 12;
      } else if (held) held.visible = false;
    },
    clear() { for (const l of live.splice(0)) drop(l); if (held) { held.removeFromParent(); held = null; } },
  };
  function drop(l) { l.obj.removeFromParent(); l.obj.material?.dispose(); }
  return api;
}
