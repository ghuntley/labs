// Shapes laid over the clips people play: a trunk bent further, hands and feet put where the moment needs them,
// or a whole pose set by hand. person.shape = (K, p, t, k) => { ... } once shape(g) has run in the scene.
// Positions are in the body's frame, in metres: +X to the person's left, +Y up, +Z ahead. `person.shapeK` is passed as k.

import * as IK from '../../cast/move/ik.js';

const SKIRT = /^(skirt|jaw|eye)/;

function tools(THREE, f, g) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), v = a => (a.isVector3 ? a : V(a[0], a[1], a[2]));
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), e = new THREE.Euler(), p0 = V();
  const names = f.bones.map(b => b.name);
  const K = {
    f, g, V, k: f.hip / 0.92,
    at: b => IK.at(f, b, V()),
    // Clears the clip so that a whole pose can be set: hips at (x, y, z), tipped back by `back` (PI/2 lies face up) and rolled.
    whole(x, y, z, back = 0, roll = 0, yaw = 0) {
      for (let i = 0; i < f.bones.length; i++) if (!SKIRT.test(names[i]) && IK.B[names[i]] !== undefined) f.bones[i].quaternion.identity();
      const h = f.bones[0]; h.position.set(x, y, z);
      h.quaternion.setFromAxisAngle(Y, yaw).multiply(q.setFromAxisAngle(X, -back)).multiply(q.setFromAxisAngle(Y, roll));
      IK.grip(f, 'L', 0.5); IK.grip(f, 'R', 0.5);
    },
    // Bends one bone about the axes of the body: pitch forward, yaw to the left, roll to the right.
    bend: (b, p, y = 0, r = 0) => IK.bend(f, b, p, y, r),
    // Bends one bone about its own axes, as it would bend standing.
    flex(b, p, y = 0, r = 0) { f.bones[IK.B[b]].quaternion.multiply(q.setFromEuler(e.set(p, y, r, 'YZX'))); },
    lean: (p, y = 0, r = 0) => { IK.bend(f, 'spine', p * 0.4, y * 0.3, r * 0.4); IK.bend(f, 'chest', p * 0.35, y * 0.4, r * 0.35); IK.bend(f, 'upperChest', p * 0.25, y * 0.3, r * 0.25); },
    curl: (p, y = 0, r = 0) => { K.flex('spine', p * 0.4, y * 0.3, r * 0.4); K.flex('chest', p * 0.35, y * 0.4, r * 0.35); K.flex('upperChest', p * 0.25, y * 0.3, r * 0.25); },
    head: (p, y = 0, r = 0) => { K.flex('neck', p * 0.4, y * 0.4, r * 0.4); K.flex('head', p * 0.6, y * 0.6, r * 0.6); },
    // Moves the hips; the feet stay planted unless `free`.
    hips(x, y, z, free) { const l = K.at('footL'), r = K.at('footR'); f.bones[0].position.add(V(x, y, z)); if (!free) { IK.leg(f, 'L', l); IK.leg(f, 'R', r); } },
    // Tips the whole body about a point, about the left-right axis.
    tip(a, about) { const h = f.bones[0], c = v(about); q.setFromAxisAngle(X, a); h.position.sub(c).applyQuaternion(q).add(c); h.quaternion.premultiply(q); },
    // A point given from a bone in that bone's own frame (x left, y up the body, z out of the chest).
    on(b, x, y, z) { IK.fk(f, b, p0, q2); return V(x * K.k, y * K.k, z * K.k).applyQuaternion(q2).add(p0); },
    dir(b, x, y, z) { IK.fk(f, b, p0, q2); return V(x, y, z).applyQuaternion(q2); },
    // Puts an ankle at `to`. `sole`: [pitch, yaw, roll] turns the foot in the body's frame (0 stands flat).
    foot(s, to, pole, sole) {
      IK.leg(f, s, v(to), 1, pole && v(pole));
      if (sole) IK.setRot(f, 'foot' + s, q.setFromEuler(e.set(sole[0], sole[1] || 0, sole[2] || 0, 'YXZ')));
    },
    // Lays a palm on a point.
    hand(s, to, { palm, fingers, elbow, curl = 0.5, w = 1 } = {}) {
      const sg = s === 'L' ? 1 : -1, t = v(to), sh = K.at('upperArm' + s);
      const fi = fingers ? v(fingers) : t.clone().sub(sh).normalize(), pa = palm ? v(palm) : V(-sg, 0, 0);
      IK.palmTo(f, s, t, pa, fi, elbow ? v(elbow) : V(sg * 0.8, -1, -0.3), w, curl);
    },
    palm: s => IK.palmAt(f, s, V()),
    reach: s => IK.armLen(f, s),
    // A bone of someone else, in this body's frame.
    of(who, b) { const o = f.stage?.figs?.[g.who(who)?.id]?.f; if (!o?.bones) return null; IK.frame(o); IK.frame(f); return IK.toBody(f, b.startsWith('palm') ? IK.toWorld(o, IK.palmAt(o, b[4], V()), V()) : IK.worldAt(o, b, V()), V()); },
    world: p => { IK.frame(f); return IK.toBody(f, v(p), V()); },
    out: p => { IK.frame(f); return IK.toWorld(f, v(p), V()); },
    shrug: k => IK.shrug(f, k),
    // Folds the skirts of a coat along the thighs after the legs have been set.
    coat() {
      if (!f.hasCloth) return;
      const sw = b => { p0.set(0, -1, 0).applyQuaternion(f.bones[IK.B[b]].quaternion); return Math.atan2(-p0.z, -p0.y); };
      const l = sw('thighL'), r = sw('thighR'), B = n => f.bones[IK.B[n]];
      B('skirtF').rotation.set(Math.min(l, r), 0, 0); B('skirtB').rotation.set(Math.max(Math.max(l, r) * 0.5, (l + r) * 0.5), 0, 0);
      B('skirtL').rotation.set(l, 0, 0); B('skirtR').rotation.set(r, 0, 0);
    },
  };
  return K;
}

export function shape(g) {
  if (g.draws.includes(g.shaping)) return;
  g.shaping = g.gfx(kit => {
    const hooked = new Map();
    const hook = (f, id) => {
      const base = f.update, own = Object.hasOwn(f, 'update'), K = tools(kit.THREE, f, g);
      f.update = dt => {
        base.call(f, dt);
        const p = g.cast[id]; if (!p?.shape) return;
        try { p.shape(K, p, f.time, p.shapeK ?? 1); } catch (e) { console.error(e); p.shape = null; }
      };
      hooked.set(f, own ? base : null);
    };
    return {
      update() {
        for (const id in g.cast) {
          const p = g.cast[id]; if (!p.shape || p.animal) continue; const f = kit.figure(id);
          if (f?.bones && !hooked.has(f)) { hook(f, id); f.update(0); const G = f.stage?.figs?.[id]; if (G) f.stage.readHead(G); }
        }
      },
      dispose() { for (const [f, b] of hooked) if (b) f.update = b; else delete f.update; hooked.clear(); },
    };
  });
}
