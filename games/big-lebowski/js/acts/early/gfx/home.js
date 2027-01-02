// Life in the Dude's bungalow: the ceiling fan turns, the front door swings outward for callers,
// the room keeps its everyday clutter unless a scene asks for the wreck, and the `bubbles` tag fills the tub with foam.
// g.vars.door = 0..1 holds the door at that opening; leave it unset and the door minds itself. g.vars.foam 0..1 churns the foam.
import { foam } from './foam.js';

export default function (S, g) {
  const { THREE, pbr, lit, mesh, dispose } = S.kit;
  const X = g.x; let fan, door, suds, open = 0, auto = !g.tags.has('tidy') && !g.tags.has('wreck');
  return {
    async load() {
      if (X.fan) {
        fan = new THREE.Group(); fan.position.set(...X.fan);
        for (let i = 0; i < 5; i++) {
          const arm = new THREE.Group(); arm.rotation.y = i * Math.PI * 2 / 5;
          const b = await pbr(new THREE.BoxGeometry(0.55, 0.012, 0.14), 'wood', '#6a4a30'); b.position.x = 0.42; b.rotation.x = 0.18; arm.add(b);
          arm.add(mesh(new THREE.BoxGeometry(0.12, 0.015, 0.04), lit('#8a7040', { metalness: 0.8, roughness: 0.4 }), 0.14, 0, 0)); fan.add(arm);
        }
        S.add(fan);
      }
      if (X.door) {
        const { hinge, w, h } = X.door; door = new THREE.Group(); door.position.set(...hinge);
        const part = async (x0, y0, x1, y1, t = 0.045, c = '#cfc4a8') => { const m = await pbr(new THREE.BoxGeometry(x1 - x0, y1 - y0, t), 'paint', c); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); door.add(m); };
        const g0 = 1.25, g1 = h - 0.15;
        await part(0, 0, w, g0); await part(0, g1, w, h); await part(0, g0, 0.14, g1); await part(w - 0.14, g0, w, g1);
        await part(0.16, 0.2, w - 0.16, g0 - 0.15, 0.065, '#c4b898');
        for (const i of [1, 2]) await part(0.14 + (w - 0.28) * i / 3 - 0.015, g0, 0.14 + (w - 0.28) * i / 3 + 0.015, g1, 0.03);
        await part(0.14, (g0 + g1) / 2 - 0.015, w - 0.14, (g0 + g1) / 2 + 0.015, 0.03);
        door.add(mesh(new THREE.PlaneGeometry(w - 0.28, g1 - g0), S.kit.clearGlass(0x101418, 0.1), w / 2, (g0 + g1) / 2, 0));
        for (const s of [-1, 1]) door.add(mesh(new THREE.SphereGeometry(0.032, 10, 8), lit('#b89850', { metalness: 1, roughness: 0.3 }), w - 0.08, 1.0, s * 0.06));
        S.add(door); open = want();
      }
      this.update(0);
    },
    update(dt) {
      if (auto) { if (g.tags.has('wreck')) { g.tags.delete('tidy'); auto = false; } else g.tags.add('tidy'); }
      if (X.tub && !suds && g.tags.has('bubbles')) suds = S.add(foam(S.v, X.tub));
      if (suds) { suds.visible = g.tags.has('bubbles'); if (suds.visible) suds.userData.update(dt, g.vars.foam || 0); }
      if (fan) fan.rotation.y += dt * 2.2 * (g.vars.fan ?? 1);
      if (door) {
        const w = want(); open += Math.sign(w - open) * Math.min(Math.abs(w - open), dt * (g.vars.doorRate || 1.8));
        const e = open * open * (3 - 2 * open); door.rotation.y = -e * 1.75;
      }
    },
    dispose() { suds?.userData.dispose(); if (fan) dispose(fan); if (door) dispose(door); },
  };
  function want() {
    if (g.vars.door !== undefined && g.vars.door !== null) return +g.vars.door;
    const [hx, , hz] = X.door.hinge, cx = hx + X.door.w / 2;
    for (const id in g.cast) { const a = g.cast[id]; if (!a.hidden && a.z > hz - 0.35 && Math.abs(a.x - cx) < 2) return 1; }
    return 0;
  }
}
