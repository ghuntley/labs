import { THREE, asset, take, halo, pool, beam, state, damp } from './kit.js';

// Dressing for the shared hotel set on the night of the opening. Bound to a temporary prop, so it leaves with the beat.
export async function dress(V) {
  const g = V.g, R = V.R, st = state(g), root = new THREE.Group(); root.userData.fixed = true;
  const M = await R.loadModel(asset('hotel303.glb'));
  const B = st.room, real = !!g.setDef.anchors.room_back;
  const put = (n, x, y, z, yaw = 0) => { const o = take(M, n); o.position.set(x, y, z); o.rotation.y = yaw; root.add(o); return o; };
  if (B) {
    const bags = put('bags', B.e - 0.6, 0, B.n + 0.6, 0.4); bags.scale.setScalar(0.8); const b2 = bags.clone(); b2.position.set(B.w + 1.5, 0, B.n + 0.45); b2.rotation.y = 2; b2.scale.setScalar(0.65); root.add(b2);
    put('stencil', (B.w + B.e) / 2 + 0.6, 1.9, B.n + (real ? 0.04 : 0.02));
    const tb = g.props.get('table'); if (tb) put('rig', tb.pos[0] - 0.1, tb.pos[1] + 0.75, tb.pos[2] - 0.05, real ? Math.PI : 0);
  }
  const src = take(M, 'torch'), col = 0xc8fff0;
  const mk = () => { const o = new THREE.Group(), b = beam(col, 9, 0.04, 1.5, 0.7), h = halo(col, 1.6, 1); o.add(b, h); o.visible = false; root.add(o); return { o, b, h, spot: pool(col, 2.2, 2.2, 0.35, [0, 0, 0]) }; };
  const T = [0, 1, 2, 3].map(mk); for (const t of T) { t.spot.visible = false; root.add(t.spot); }
  const D = [0, 1, 2, 3].map(() => { const t = mk(); const m = src.clone(); t.o.add(m); t.b.scale.set(0.8, 0.8, 0.6); return t; });

  // One real light follows the lead torch; a second fills the room.
  const lights = [];
  const add = d => { if ((V.q.lights || 0) < 2) return null; let l; try { l = R.fxAddLight ? R.fxAddLight({ ...d, temp: true }) : null; } catch (e) { l = null; } if (!l) { l = new THREE.PointLight(d.color, d.intensity, d.range, 2); l.position.fromArray(d.pos); root.add(l); } lights.push(l); return { set(p, i) { if (l.position?.set && 'intensity' in l) { l.position.set(p[0], p[1], p[2]); l.intensity = i; } else l.set?.({ pos: p, intensity: i }); } }; };
  const key = add({ type: 'point', pos: [0, 2, 0], color: col, intensity: 0, range: 9 });
  const fill = B ? add({ type: 'point', pos: [(B.w + B.e) / 2, 2.6, (B.n + B.s) / 2], color: 0x70c0b0, intensity: 0, range: 12 }) : null;

  const v = new THREE.Vector3(), to = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1); let t = 0, fk = 0;
  const cleanup = () => { for (const l of lights) if (l.parent !== root) l.remove?.(); };
  root.addEventListener('removed', cleanup);
  root.userData.update = dt => {
    t += dt; const tr = g.player; let lit = false;
    T.forEach((o, i) => {
      const a = g.actor(st.torches?.[i]); o.o.visible = o.spot.visible = !!(a && a.visible && a.alive && a.held.handL);
      if (!o.o.visible) return;
      const f = V.figure(a), hb = f?.bones?.handL;
      if (hb) { hb.getWorldPosition(v); v.x += Math.sin(a.yaw) * 0.12; v.z += Math.cos(a.yaw) * 0.12; } else v.fromArray(a.at(-0.2, 1.35, 0.5));
      o.o.position.copy(v);
      const near = tr && Math.hypot(tr.pos[0] - a.pos[0], tr.pos[2] - a.pos[2]) < 9 && a.pos[0] > 1.6;
      if (near) to.set(tr.pos[0] + Math.sin(t * 1.3 + i) * 0.15, tr.pos[1] + 1.2 + Math.sin(t + i * 2) * 0.1, tr.pos[2]);
      else to.set(v.x + Math.sin(a.yaw + Math.sin(t * 0.8 + i * 2) * 0.25) * 8, 0.6 + Math.sin(t * 1.1 + i) * 0.4, v.z + Math.cos(a.yaw + Math.sin(t * 0.8 + i * 2) * 0.25) * 8);
      o.o.lookAt(to);
      const d = to.clone().sub(v).normalize(), hit = g.world.raycast(v.toArray(), d.toArray(), 12, 'shot'), len = hit ? hit.t : 9;
      o.b.scale.set(1, 1, Math.max(0.2, (near ? Math.min(len, v.distanceTo(to) + 0.5) : len) / 8)); o.b.material.uniforms.opacity.value = near ? 0.35 : 0.7; if (near) { o.spot.visible = false; }
      o.spot.visible = !!hit && !near; if (hit && !near) { o.spot.position.set(hit.pos[0] + hit.normal[0] * 0.03, hit.pos[1] + hit.normal[1] * 0.03, hit.pos[2] + hit.normal[2] * 0.03); o.spot.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...hit.normal)); }
      if (!lit) { lit = true; key?.set([v.x + d.x * Math.min(len, 3) * 0.8, v.y + d.y, v.z + d.z * Math.min(len, 3) * 0.8], 2.5); }
    });
    D.forEach((o, i) => {
      const p = st.dropped?.[i]; o.o.visible = !!p; o.spot.visible = false; if (!p) return;
      const yaw = i * 2.4 + 0.6; o.o.position.set(p[0], 0.04, p[2]); o.o.rotation.set(-0.03, yaw, 0, 'YXZ');
      if (!lit) { lit = true; key?.set([p[0] + Math.sin(yaw) * 1.5, 0.5, p[2] + Math.cos(yaw) * 1.5], 1.5); }
    });
    if (!lit) key?.set([0, 0, 0], 0);
    fk = damp(fk, st.bulb ?? 1, 4, dt || 0.1);
    if (fill) fill.set([(B.w + B.e) / 2, 2.6, (B.n + B.s) / 2], 3 * fk);
  };
  return root;
}
