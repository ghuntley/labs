// The Lafayette: stairwell, eighth floor and what act 3 adds to room 1313. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, beam, puffTex, std, mesh, box, once, own } from '../core.js';
import { grp, phone, shaft, haze } from '../kit.js';
import { shotRig, lampFor } from '../rig.js';
import { cat } from '../cat.js';

function drape(K, p) {
  const [w, h] = p.size || [3, 3.3, 0.15], g = new THREE.Group(), halves = [-1, 1].map(s => { const o = proto(K, 'k_drape'); o.position.x = s * w / 2; o.userData.s = s; g.add(o); return o; });
  box(w + 0.3, 0.04, 0.04, std(0x8a7030, 0.4, 0.8), 0, h + 0.02, 0, g);
  g.userData.update = (dt, d, p) => { for (const o of halves) o.scale.set(-o.userData.s * (w / 3) * (1 - 0.72 * p.state), h / 3.3, 1 + p.state); };
  return g;
}

/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  cat: (K, p, V) => cat(V), coats: K => proto(K, 'k_coats'),
  drape,
  wallhole: K => { const o = proto(K, 'k_wallhole'), g = grp(o); g.userData.update = (dt, d, p) => { o.visible = p.state > 0.5; }; return g; },
  rotary: (K, p, V) => phone(K, 'k_rotary', V),
  phonetable: K => proto(K, 'k_phonetable'), poster: (K, p, V) => {
    const o = proto(K, 'k_poster'), g = grp(o), k = p.data?.scale || 1; o.scale.setScalar(k);
    own(mesh(new THREE.PlaneGeometry(0.7, 1.0).rotateY(Math.PI), std(0xb8b0a0, 0.8), 0, 0.5, 0.005, o));
    // While someone reads it, the sheet hangs between their hands.
    const l = new THREE.Vector3(), r = new THREE.Vector3();
    g.userData.update = (dt, d) => {
      const a = d.by && V?.g?.actors.get(d.by), f = a && V.figure(a);
      if (!f) { o.position.set(0, 0, 0); return; }
      g.updateMatrixWorld(true); f.socket('handL').getWorldPosition(l); f.socket('handR').getWorldPosition(r);
      g.worldToLocal(l.lerp(r, 0.5));
      if (l.length() < 0.6) o.position.set(l.x, l.y - (d.grip ?? 0.4) * k, l.z + 0.01); else o.position.set(0, 0, 0);
    };
    return g;
  },
  brickfill: K => proto(K, 'k_brickfill'),
  guncase: K => { const lid = proto(K, 'k_guncaselid'), guns = proto(K, 'k_guns'), g = grp(proto(K, 'k_guncase'), guns, lid); lid.position.set(0, 0.16, -0.25); g.userData.update = (dt, d, p) => { lid.rotation.x = -Math.min(1, p.state) * 1.8; guns.visible = p.state < 1.5; }; return g; },
};

/** Per-set staging, run once the model, lamps and props are in place. May be async. */
export const sets = {
  stairs(S) {
    const dark = S.dim < 1;
    // Without spot shadows the renderer would hang a 30 m cone of haze on the skylight and flood the well.
    // The shaft below already carries that light in the air.
    const sky = S.lights.find(e => e.o.zone === 'sky');
    if (sky && !S.fb && !S.q.spotShadows) sky.l.volumetric = 0;
    // Lamps within a storey of the camera or of what it looks at; the deep one only for views down the well.
    S.cull((o, c, g) => {
      const y = o.pos[1] - 1.2, ly = g.cam.look[1], down = c.y > 8 && ly < 4;
      if (o.zone === 'sky') return true;
      if (o.zone === 'deep') return down || c.y < 1;
      if (o.zone === 'cat') return !down && Math.abs(c.y - 3) < 4;
      return down ? y < 6 : Math.min(Math.abs(y - c.y), Math.abs(y - ly)) < 3.2;
    });
    shotRig(S, { key: dark ? '#f0e8d0' : '#ece6c4', rim: dark ? '#a8d8c8' : '#c8dcb0', k: dark ? 0.8 : 0.85, r: dark ? 1.3 : 1.1, ang: dark ? 60 : 72, el: 36, from: [0, 12, 0] });
    if (!S.fb && S.q.vol > 0) shaft(S, [0, 14, 0], [0, -12, 0], 3.4, 5.6, 0xf4f0d0, 0.4, { side: [1, 0, 0], falloff: 1.8, soft: 0.7, noise: 0.6 });
    else beam(S.root, [0, 14, 0], [0, -12, 0], 3.5, 4.5, 0xfff4d8, 0.12 * S.dim, 4);
  },
  eighth(S) {
    // Lamps down the far end of the floor rest, so the ones in view keep their full reach.
    S.cull((o, c, g) => Math.min(Math.hypot(o.pos[0] - c.x, o.pos[2] - c.z), Math.hypot(o.pos[0] - g.cam.look[0], o.pos[2] - g.cam.look[2])) < 14);
    shotRig(S, { key: '#e4dcc0', rim: '#b0d8d0', k: 0.8, r: 1.3, ang: 64, el: 34, play: 0.5 });
    if (haze(S, { box: [-1.4, 0, -22, 1.4, 1.6, 12], density: 0.03, color: '#a8b8a0' })) { haze(S, { box: [-9.5, 0, -16, -1.7, 1.2, 12], density: 0.015, color: '#a8b8a0' }); return; }
    for (let i = 0; i < 6; i++) sprite(S.root, [0, 1.2, 10 - i * 5], 0x60705c, 4, 0.1, puffTex(), false);
  },
};

/** What act 3 adds while it visits a shared set. `room` holds that set's lamps, `kept` their original values. */
export const guests = {
  lafayette(S, { V, room, kept }) {
    // Daylight from the windows carries the room; the overhead fill steps back.
    const bricked = V.g.variant === 'bricked';
    room.forEach((l, i) => { if (l.kind !== 'spot') l.intensity = kept[i][1] * (bricked ? 0.4 : 0.35); else if (bricked) l.intensity = kept[i][1] * 1.3; });
    shotRig(S, { key: '#eef0dc', rim: '#c0e8d0', k: 1.0, r: 1.2, ang: 62, from: [0, 2.5, -8] });
    if (bricked && !S.fb && S.q.detail > 0) {
      // Cold light from the corridor pours through both doorways once the troopers break in, and gunfire
      // outside flickers through the smoke.
      const mk = (pos, target) => S.R.addLight({ type: 'spot', pos, target, color: '#b8d8e8', intensity: 0, range: 9, angle: 0.6, penumbra: 0.7, volumetric: 0.3, bounce: 0, fxShare: 0.2, priority: 4, parent: S.root, temp: true, userData: { keep: true } });
      const doors = [mk([-3, 2.2, 4.6], [-1.5, 0.6, 0]), mk([5.6, 2.2, 1], [1, 0.6, 0.5])];
      const hazeV = S.q.vol > 0 ? S.R.addVolume({ type: 'fog', box: [-5, 0, -4, 5, 3.6, 4], density: 0.015, intensity: 0, color: '#a8b4a8', noise: 0.6, temp: true }) : null;
      if (hazeV) S.onDispose(() => hazeV.remove?.());
      S.ups.push((dt, g) => {
        const u = g.btr?.siege;
        doors.forEach((l, i) => { const f = Math.max(0, Math.sin(S.t * 23 + i * 2) * Math.sin(S.t * 7.1 + i)); l.intensity = u === undefined ? 0 : lampFor(S.R, 0.35 + 0.4 * f * S.flash, 4, true); });
        if (hazeV) { hazeV.enabled = u !== undefined; hazeV.intensity = 0.15 + 0.35 * Math.min(1, (u || 0) * 2.5); }
      });
    }
  },
};
