// Hand props. Geometry and maps come from the packs built by tests/shrek-2/beasts/props.py.
import * as THREE from '../vendor/three.module.min.js';
import { HAND_PROPS, CHARACTERS, who } from '../core/ids.js';
import { standInProp } from '../app/standin.js';
import { readPack, tangents } from './runtime/pack.js';
import { castMaterial, figureUniforms, LIGHT } from './runtime/shade.js';
import { PROPS } from './proplist.js';
import { TUNE } from './runtime/tuning.js';

// Props that look different in particular hands.
const VARIANTS = { sword: { charming: 'sword_royal' }, axe: { harold: 'axe_toy' } };
// Long props run along +Z.
export const LONG = new Set('wand rapier sword spear halberd pitchfork torch club axe knife hammer rose flower quill spoon fork drumstick match key broom cane bow'.split(' '));

let haloTex = null;
function halo() {
  if (haloTex) return haloTex;
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const x = ((i % n) + 0.5) / n * 2 - 1, y = (((i / n) | 0) + 0.5) / n * 2 - 1, a = Math.max(0, 1 - Math.hypot(x, y)); d.set([255, 255, 255, 255 * a * a * a], i * 4); }
  haloTex = new THREE.DataTexture(d, n, n); haloTex.magFilter = haloTex.minFilter = THREE.LinearFilter; haloTex.needsUpdate = true; return haloTex;
}

/** Scale of a prop sized for a holder `ref` metres tall when held by one `height` tall. */
export function propScale(ex, height) {
  if (!height) return 1;
  const k = Math.pow(height / (ex.ref || 1.8), ex.fit ?? TUNE.propFit);
  return Math.min(TUNE.propMax, Math.max(ex.min ?? TUNE.propMin, k));
}

export function createProps(R, lib) {
  const packs = new Map(), pending = new Set(), level = lib.level; let count = 0;
  const U = figureUniforms({ height: 1 });

  function load(name) {
    let e = packs.get(name); if (e) return e.p;
    e = { parts: null };
    e.p = (async () => {
      const [pack] = await Promise.all([R.assets.buffer(lib.base + name + '.glb').then(readPack), lib.common?.()]);
      const [map, surf, mask] = await Promise.all([lib.tex(pack.tex + '_c.webp', true), lib.tex(pack.tex + '_s.webp', false), pack.mask ? lib.tex(pack.tex + '_m.webp', false) : null]);
      let mat = castMaterial({ map, surf, mask, U, low: level === 0 });
      if (lib.hook) mat = lib.hook(mat);
      const parts = {};
      for (const k in pack.parts) {
        const p = pack.parts[k], uv = new Float32Array(p.n * 2), duv = new Float32Array(p.n * 2);
        for (let i = 0; i < uv.length; i++) { uv[i] = p.uv[i] / 65535; duv[i] = p.duv ? p.duv[i] / 2048 : uv[i] * (pack.uvm || 1); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aDuv', new THREE.BufferAttribute(duv, 2));
        g.setAttribute('aTan', new THREE.BufferAttribute(tangents(p.pos, p.nrm, uv, p.index, p.n), 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(p.surf, 4, true));
        g.setIndex(new THREE.BufferAttribute(level <= 1 && p.lods[0]?.length ? p.lods[0] : p.index, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
        parts[k] = { geo: g, mat, ex: p.ex };
      }
      e.parts = parts; e.maps = [map, surf, mask];
    })();
    const q = e.p.catch(err => console.warn('beasts props ' + name, err)).finally(() => pending.delete(q)); pending.add(q);
    packs.set(name, e); return e.p;
  }

  function fill(root, part, id, o) {
    const ex = part.ex, inner = new THREE.Group(), mesh = new THREE.Mesh(part.geo, part.mat);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = id; inner.add(mesh);
    const def = CHARACTERS[o.char], height = o.height || (def ? who(o.look ? `${o.char}:${o.look}` : o.char).height : 0);
    const quad = def?.rig === 'quad', mouth = o.socket === 'mouth' || (quad && /^hand/.test(o.socket || ''));
    let s = propScale(ex, quad ? height * 0.9 : height);
    const [x0, y0, z0, x1, y1, z1] = ex.box, mid = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    if (mouth) {
      // carried crosswise in the teeth
      if (LONG.has(id)) { mesh.rotation.y = Math.PI / 2; mesh.position.set(-mid[2] * (id === 'rose' ? 1 : 0.6), 0, 0.01); }
      else { mesh.rotation.z = Math.PI / 2; mesh.position.set(mid[1], 0, 0.02); }
    } else if (o.socket === 'head' && ex.worn) {
      s = (height || ex.ref) / ex.ref; mesh.position.fromArray(ex.worn);
    } else if (def?.rig === 'custom' && ex.carry) {
      // small fliers carry it in front of them, facing outward
      mesh.rotation.y = Math.PI; mesh.position.fromArray(ex.carry);
    }
    inner.scale.setScalar(s); root.add(inner);
    root.userData.prop = id; root.userData.scale = s; root.userData.long = LONG.has(id);
    root.userData.length = (LONG.has(id) ? z1 - z0 : y1 - y0) * s;
    if (ex.tip) {
      const tip = new THREE.Object3D(); tip.name = 'tip'; tip.position.fromArray(ex.tip); mesh.add(tip); root.userData.tip = tip;
      if (ex.glow && level > 0 && !o.noHalo) {
        const m = new THREE.SpriteMaterial({ map: halo(), color: new THREE.Color(ex.glow), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false });
        const sp = new THREE.Sprite(m), h = ex.halo || 0.2, ph = (count++ * 1.7) % 10; sp.scale.setScalar(h); sp.userData.noShadow = true; sp.raycast = () => {}; tip.add(sp);
        sp.onBeforeRender = () => {
          const t = (LIGHT.uTime.value || performance.now() / 1000) + ph, f = ex.flicker ? 0.85 + 0.1 * Math.sin(t * 13) + 0.07 * Math.sin(t * 23.7) : 0.92 + 0.08 * Math.sin(t * 3);
          sp.scale.setScalar(h * f); sp.updateMatrix(); if (sp.parent) sp.matrixWorld.multiplyMatrices(sp.parent.matrixWorld, sp.matrix);
        };
      }
    }
    root.userData.loaded = true;
  }

  return {
    load() { return Promise.allSettled([...new Set(Object.values(PROPS))].map(load)); },
    async ready() { while (pending.size) await Promise.allSettled([...pending]); },
    trim() {},
    has: id => !!PROPS[id],
    make(id, o = {}) {
      if (!HAND_PROPS.includes(id)) return null;
      const v = VARIANTS[id]?.[o.char], key = v && PROPS[v] ? v : id, pk = PROPS[key];
      if (!pk) return standInProp(id);
      const root = new THREE.Group(); root.name = 'prop_' + id; root.userData.prop = id;
      const p = load(pk), e = packs.get(pk);
      if (e.parts?.[key]) fill(root, e.parts[key], id, o);
      else p.then(() => { if (e.parts?.[key]) fill(root, e.parts[key], id, o); }, () => root.add(standInProp(id)));
      return root;
    },
  };
}
