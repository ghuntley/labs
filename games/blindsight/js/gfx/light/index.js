// Baked light for authored sets. Owned by `light`. See tests/blindsight/CONTRACT.md, "Light".
import * as THREE from '../three.js';
import { field, makeSample, lightAt } from '../core/lighting.js';
import { addSystem, addSet, hub } from '../core/hub.js';
import { clone } from '../core/material.js';
import { G, bind, custom } from './shade.js';
import { Rig } from './rig.js';
import { LIGHT } from './tuning.js';
import { look } from '../actors.js';
import { PLACES } from './places.js';
import { pbr, prepare } from './pbr.js';

// Finds the bake that belongs to a set.
function bakeFile(h, o) {
  if (typeof o.lit === 'string') return o.lit;
  const b = h.pk.baked; if (!b) return null;
  return b[h.variant.name] || b.default || Object.values(b)[0] || null;
}

let active = null;
function use(rig) { if (active === rig) return; active?.deactivate(); active = rig; if (rig) { rig.activate(hub.R); field.provider = rig.provider; } }

// The flat fill and rim of the first cast give way to the baked light.
const quiet = () => { look.fill.value.multiplyScalar(0.3); look.rim.value.multiplyScalar(0.35); };

// The first cast has no setLight of its own.
function adopt(f) {
  if (f?.meshes && !f.bsSeen) {
    // hair cards would throw solid shadows across the face
    f.bsSeen = true; for (const m of f.meshes) if (/hair/i.test(m.name) && !m.customDepthMaterial) m.castShadow = false;
  }
  if (!f || f.setLight || !f.mats || f.o?.ghost) return;
  let h = null;
  for (const m of f.mats) h = bind(m, { mode: 'object', kind: f.def?.rig === 'human' ? 'cloth' : 'creature', share: h });
  f.mesh.receiveShadow = true;
  f.setLight = s => h.set(s);
}
const _p = new THREE.Vector3(), _f = new THREE.Vector3();
function figures(view) { return [...view.figs.values(), ...view.crowd.map(e => e.f), ...(view.extra || [])]; }

export async function apply(h, o = {}) {
  if (hub.level > 0) for (const pc of h.pieces || []) prepare(pc.mesh);
  const file = bakeFile(h, o); if (!file || hub.level === 0) return null;
  let rig;
  try { rig = await Rig.load(file); } catch (e) { console.error('[light] bake', file, e?.stack || e); hub.errors = (hub.errors || 0) + 1; return null; }
  if (rig.pk.ver !== 2) { rig.dispose(); return null; }
  rig.bindSet(h, o.clone || clone);
  // baked lights leave the live pool
  const live = new Set(rig.pk.live || []);
  rig.lights = h.lights;
  h.lights = h.lights.filter(l => live.has(l.id) || l.mode === 'dynamic' || l.mode === 'mixed').map(l => {
    const a = l.type === 'area' ? (Array.isArray(l.size) ? l.size[0] * l.size[1] : (l.size || 1) ** 2) * 0.6 : 1;
    return { ...l, i: Math.min(LIGHT.liveMax, l.i * a * (rig.pk.exposure || 1)), decay: 2 };
  });
  rig.set = h;
  const d = rig.dispose.bind(rig); rig.dispose = () => { if (active === rig) use(null); d(); };
  return rig;
}

// Lights a loose object (a prop carried through the place) from the field around it.
export function attach(obj, kind = 'prop') {
  let h = null; const own = [];
  obj.traverse(m => { if (!m.isMesh) return; const one = x => { if (!x.isMeshStandardMaterial) return x; const c = clone(x); h = bind(c, { mode: 'object', kind, share: h }); own.push(c); return c; }; m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
  const s = makeSample();
  return { update() { if (h) h.set(lightAt(obj.getWorldPosition(_p), s)); }, dispose() { own.forEach(m => m.dispose()); } };
}

export async function install(hub, reg) {
  if (reg) reg.materials.pbr = pbr;
  const demo = hub.params.get('lightdemo');
  if (demo) addSet('light', L => !hub.params.get('lightat') || L.id === hub.params.get('lightat'), async L => (await import('../core/set.js')).loadSet(demo, { variant: hub.params.get('lightv') || L.lookName }));
  addSystem({
    async built(S, L) {
      let rig = S.set?.bake instanceof Rig ? S.set.bake : null;
      const gen = !S.set && hub.level > 0 && !hub.params.has('norelight') && PLACES[`${L.id}.${L.lookName}`];
      if (gen) {
        rig = await Rig.load(`light/${gen}.lit.bin`); rig.generated = true;
        const d = rig.dispose.bind(rig); rig.dispose = () => { if (active === rig) use(null); d(); };
        S.lights.length = 0;
      }
      use(rig);
      // the helmet lamp casts shadows from everything in the passages
      if (S.R.torch.castShadow) { S.R.sun.castShadow = false; S.root.traverse(m => { if (m.isMesh && !m.material?.transparent && !m.material?.isShaderMaterial && !m.material?.isMeshBasicMaterial) m.castShadow = true; }); }
      else if (S.R.q.shadow) S.R.sun.castShadow = true;
      if (!rig) return;
      rig.S = S; rig.bindTree(S.root, clone, S.set?.root);
      rig.look(S.R, S.env); S.base.sun = S.R.sun.intensity; quiet();
    },
    look(R, o) { if (active) { active.look(R, o); quiet(); } },
    setup(view) {
      if (!active) return;
      if (view.lamp) view.lamp.off = true;
      for (const f of figures(view)) adopt(f);
      view.place(0);
    },
    update(dt, t, view) {
      if (!active) return;
      // the subject: whoever is nearest the middle of the view
      let best = null, bd = 1e9; const cam = view.R.cam.position; view.R.cam.getWorldDirection(_f);
      for (const f of view.figs.values()) {
        if (!f.setLight || (f.meshes && !f.bsSeen)) adopt(f); if (!f.root.visible) continue;
        _p.subVectors(f.root.position, cam); _p.y += 1.3; const d = _p.length(); if (d > 20 || d < 1e-3) continue;
        const c = _p.dot(_f) / d, s = d * (1 + 6 * (1 - c)) * (f === active.subject ? 0.8 : 1); if (s < bd) { bd = s; best = f; }
      }
      for (const f of view.extra || []) if (!f.setLight) adopt(f);
      active.subject = best;
      for (const g of active.groups) if (g.tag && active.S?.tagged[g.tag]) g.off = !active.S.tagged[g.tag].visible;
    },
    beforeRender(R, dt, focus) { active?.update(dt, R, focus); },
    clear() { if (active?.generated) active.dispose(); use(null); },
  });
  return {
    apply, bind, custom, attach, prepare, G, tuning: LIGHT,
    get rig() { return active; },
    setGain: k => active?.setGain(k),
    setGroup: (n, k) => active?.setGroup(n, k) ?? false,
    groupLevel: n => active?.groups.find(g => g.name === n)?.k ?? 1,
  };
}
