// Materials for crown sets.
//   'planks'            shared library material (R.material)
//   'planks|#a08060'    library material, tinted
//   'planks|~old'       library material with a named preset of wear options
//   'bark*#6a5040'      library material coloured per vertex (many colours, one draw call)
//   'w#8a5a30'          crown detail material, vertex coloured: p plaster, w wood, c cloth, m metal, s stone,
//                       l leaf, r rock, d damask, h shingle, g gloss, f flat matte, k skin/food (subsurface), e glow, E strong glow, t glass
import * as THREE from '../../../vendor/three.module.min.js';

const FAM = {
  p: { tex: 'plaster', rough: 0.85, kind: 'stone', uv: 0.5, ns: 0.6, lib: 'plaster', o: { scale: 0.7 } },
  w: { tex: 'wood', rough: 0.7, kind: 'wood', uv: 1, ns: 0.8, lib: 'wood_fine', o: { rough: 0.55 } },
  c: { tex: 'cloth', rough: 0.95, kind: 'cloth', uv: 3, ns: 0.5, lib: 'linen', o: { scale: 1.6, rough: 0.85, sheen: 0.8 } },
  m: { tex: 'metal', rough: 0.38, metal: 0.85, kind: 'metal', uv: 1.5, ns: 0.5, lib: 'steel', o: { metal: 0.85, rough: 0.36 } },
  s: { tex: 'stone', rough: 0.9, kind: 'stone', uv: 0.4, ns: 1.2, lib: 'castle_stone' },
  l: { tex: 'leaf', rough: 0.8, kind: 'foliage', uv: 0.7, ns: 1.2, sss: 0.4, lib: 'leaves' },
  r: { tex: 'rock', rough: 0.92, kind: 'stone', uv: 0.12, ns: 1.2, lib: 'rock', o: { scale: 1.5 } },
  d: { tex: 'damask', rough: 0.8, kind: 'cloth', uv: 0.6, ns: 0.5, lib: 'wallpaper', o: { scale: 1.3 } },
  h: { tex: 'shingle', rough: 0.8, kind: 'stone', uv: 0.5, ns: 1.2, lib: 'roof_slate', o: { scale: 0.8 } },
  b: { tex: 'wood', rough: 0.9, kind: 'wood', uv: 1, ns: 1, lib: 'bark' },
  g: { rough: 0.28, kind: 'food', lib: 'ceramic', o: { rough: 0.25 } },
  f: { rough: 0.75, kind: 'stone', lib: 'plaster', o: { normal: 0.4, pom: false, rough: 0.75 } },
  k: { rough: 0.55, kind: 'food', sss: 0.6, lib: 'icing', o: { rough: 0.5 } },
  v: { rough: 0.6, kind: 'skin', sss: 0.5, lib: 'wax' },
};
// UV scales baked into GLB meshes by tests/shrek-the-third/crown/blend/kit.py.
const GLB_UV = { p: 0.5, w: 1, c: 3, m: 1.5, s: 0.4, l: 0.7, r: 0.3, d: 0.6, h: 0.5 };
const PRESET = {
  old: { wear: 0.7, grime: 0.6 }, worn: { wear: 0.5, grime: 0.3 }, mossy: { moss: 0.6, grime: 0.4 }, wet: { wet: 0.7 }, deep: { pom: 0.06 },
  shiny: { rough: 0.3 }, rough: { rough: 0.95 }, big: { scale: 2 }, small: { scale: 0.5 }, two: { double: true },
  huge: { scale: 4 }, clean: { grime: 0.1, wear: 0.2 }, flat: { carve: false }, dim: { emitK: 0.4 }, bright: { emitK: 1.6 }, off: { emit: false },
};
// Rough stand-in colours, used only while the shared library is the flat placeholder.
const STANDIN = { ceramic: '#e8e4dc', wallpaper: '#8a7aa0', gingerbread: '#a8682c', icing: '#f4f0f4', wax: '#f0e0c0', glass: '#a8c8e0', stained_glass: '#c08060', mirror: '#c0c8d0', emissive: '#ffd890', chainmail: '#80848a', roof_slate: '#4a5068', shingles: '#6a5040', moss: '#5a7a30', forest_floor: '#4a4030', carpet_royal: '#8a1c28', tapestry: '#6a4a6a', brocade: '#a08040', leather: '#5a3a24', wicker: '#b08a50', parchment: '#e0d0a8', wood_painted: '#6a8a9a', wood_carved: '#6a4428', marble_check: '#b0aaa0', castle_stone: '#c8b898', castle_stone_mossy: '#a0a080', stucco: '#e0d0b0', sail: '#e8e0c8', canvas: '#c8b898', linen: '#e0d8c8', wood_fine: '#6a4028', wood_light: '#b08858', wood_panel: '#5a3420', stone_trim: '#d0c4a8', terracotta: '#a85a38', books: '#5a3a2a', window: '#a89870', ash: '#4a4440', snow: '#f0f0f4', gingham: '#d88080' };

const stores = new WeakMap();
export const isPlaceholder = R => !R.handlesFade;

export async function loadMats(R) {
  let S = stores.get(R); if (S) return S.ready;
  S = { fam: {}, lib: {}, tex: {} }; stores.set(R, S);
  S.ready = (async () => {
    const names = isPlaceholder(R) ? [...new Set(Object.values(FAM).map(f => f.tex).filter(Boolean))] : [];
    if (!isPlaceholder(R)) await R.loadMaterials?.(['plaster', 'wood_fine', 'linen', 'steel', 'castle_stone', 'ceramic']);
    await Promise.all(names.map(async n => {
      const [a, nm] = await Promise.all([R.assets.texture(`assets/crown/tex/${n}.webp`, { srgb: true, repeat: true }), R.assets.texture(`assets/crown/tex/${n}_n.webp`, { repeat: true })]);
      S.tex[n] = { a, nm };
    }));
    return make(R, S);
  })();
  R.assets.onTrim?.(() => { for (const m of Object.values(S.fam)) if (!m.userData.lib) m.dispose(); stores.delete(R); });
  return S.ready;
}

function make(R, S) {
  const ph = isPlaceholder(R);
  function fam(k) {
    if (S.fam[k]) return S.fam[k];
    const F = FAM[k] || FAM.f, t = F.tex && S.tex[F.tex];
    if (!ph) return (S.fam[k] = R.material(F.lib, { tint: '#ffffff', vcol: true, ...F.o }));
    let m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: F.rough, metalness: F.metal || 0, map: t?.a || null, normalMap: t && R.q.detail > 0 ? t.nm : null });
    if (m.normalMap) m.normalScale.set(F.ns, F.ns);
    m.name = 'crown_' + k;
    const o = { kind: F.kind, wear: 0.3, grime: 0.25 }; if (F.sss) o.sss = F.sss;
    m = R.shade?.(m, o) || m; m.vertexColors = true;
    return (S.fam[k] = m);
  }
  function glow(k, col) {
    const key = k + col; if (S.fam[key]) return S.fam[key];
    let m;
    if (k === 't') m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    else m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: col, emissiveIntensity: k === 'E' ? 3.2 : k === 'o' ? 0.6 : 1.6, roughness: 1 });
    m.name = 'crown_' + key; return (S.fam[key] = m);
  }
  function lib(id, o = {}) {
    if (ph && !o.tint && STANDIN[id]) o = { ...o, tint: STANDIN[id] };
    return R.material(id, o);
  }
  const resolve = spec => {
    const i = spec.indexOf('#');
    if (i === 1 || i === 0) {
      const k = i === 0 ? 'f' : spec[0], col = spec.slice(i);
      if (k === 'e' || k === 'E' || k === 'o' || k === 't') return { mat: glow(k, col), shadow: false };
      return ph ? { mat: fam(k), vc: true, color: col, uv: (FAM[k] || FAM.f).uv || 1 } : { mat: fam(k), vc: true, color: col, uv: 1, glb: 1 / (GLB_UV[k] || 1) };
    }
    if (S.lib[spec]) return S.lib[spec];
    const star = spec.indexOf('*');
    if (star > 0) {
      const [id, ...rest] = spec.slice(0, star).split('|'), o = {};
      for (const r of rest) if (r[0] === '~') Object.assign(o, PRESET[r.slice(1)]);
      return (S.lib[spec] = { mat: ph ? fam('p') : R.material(id, { tint: '#ffffff', vcol: true, ...o }), vc: true, color: spec.slice(star + 1), uv: 1 });
    }
    const [id, ...rest] = spec.split('|'), o = {};
    for (const r of rest) { if (r[0] === '#') o.tint = r; else if (r[0] === '~') Object.assign(o, PRESET[r.slice(1)]); }
    return (S.lib[spec] = { mat: lib(id, o), uv: 1 });
  };
  resolve.lib = lib;
  resolve.custom = (o, shade = {}) => { const m = new THREE.MeshStandardMaterial(o); return R.shade?.(m, shade) || m; };
  resolve.placeholder = ph;
  return resolve;
}
