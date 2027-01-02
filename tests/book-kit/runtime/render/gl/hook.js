// Sits in front of renderer.renderBufferDirect: adopts materials on first sight, supplies per-draw
// values, swaps in depth materials for animated families and filters shadow and reflection passes.
import { STATE, litWith, fogWith, depthFor, rewrap } from './lighting.js';

const INFO = Symbol('kitInfo');
export const OBJ = Symbol('kitObj');

function infoOf(o) {
  let i = o[INFO];
  if (i && i.parent === o.parent) return i;
  i = { parent: o.parent, slot: 0, char: !!o.isSkinnedMesh, flags: {} };
  for (let p = o; p; p = p.parent) {
    if (!i.slot && p[OBJ]) i.slot = p[OBJ].slot;
    const k = p.userData?.kit;
    if (k && typeof k === 'object') for (const key in k) if (!(key in i.flags) && typeof k[key] !== 'function') i.flags[key] = k[key];
    const u = p.userData; if (u) { if (u.fx) i.flags.fx = true; if (u.noShadow) i.flags.noShadow = true; if (u.noReflect) i.flags.noReflect = true; }
    if (p.isBone) i.char = true;
  }
  if (i.flags.character !== undefined) i.char = !!i.flags.character;
  return (o[INFO] = i);
}
export const forget = root => root.traverse(o => { delete o[INFO]; });

const isLit = m => m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial;
const isUnlit = m => m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial;

export function adopt(ctx, m) {
  if (!m || m[STATE] || m.userData?.kitSkip || m.isShaderMaterial || m.isNodeMaterial) return m;
  if (isLit(m)) { if (ctx.mode === 'kit' || m.isMeshStandardMaterial) litWith(ctx, m, { auto: true }); }
  else if (isUnlit(m) && ctx.mode === 'kit') fogWith(ctx, m);
  return m;
}

export function installHook(renderer, ctx, { auto = true, scene = () => ctx.engine.scene } = {}) {
  const gl = renderer.getContext();
  const H = { pass: 'main', auto, onScene: null, want: null, calls: 0 };
  let locs = new WeakMap();
  function wrapState() {
    const st = renderer.state; if (st.__kit) return;
    const use = st.useProgram; st.__kit = use;
    st.useProgram = function (prog) {
      const changed = use.call(this, prog), w = H.want;
      if (w && prog) {
        let s = locs.get(prog); if (s === undefined) locs.set(prog, (s = { loc: gl.getUniformLocation(prog, 'kitObj'), a: -1, b: -1 }));
        if (s.loc !== null && (s.a !== w[0] || s.b !== w[1])) { gl.uniform4f(s.loc, w[0], w[1], 0, 0); s.a = w[0]; s.b = w[1]; }
      }
      return changed;
    };
  }
  wrapState();
  const draw = renderer.renderBufferDirect, want = [0, 0];
  const hooked = function (camera, sc, geometry, material, object, group) {
    if (sc === null || ctx.inShadow) {
      // shadow draw: `material` is three's depth material
      if (!ctx.inShadow && ctx.mode !== 'host') return draw.call(this, camera, sc, geometry, material, object, group);
      const src = Array.isArray(object.material) ? object.material[group?.materialIndex ?? 0] : object.material;
      const st = src?.[STATE];
      if (ctx.inShadow) { const i = infoOf(object); if (i.flags.noShadow || i.flags.fx || st?.hooks.castShadow === false) return; }
      if (st && st.ctx === ctx && !st.custom && !object.customDepthMaterial) {
        const d = depthFor(src);
        if (d) { d.side = material.side; d.map = material.map; d.alphaMap = material.alphaMap; d.alphaTest = material.alphaTest; d.displacementMap = material.displacementMap; d.displacementScale = material.displacementScale; d.displacementBias = material.displacementBias; d.visible = material.visible; material = d; }
      }
      return draw.call(this, camera, sc, geometry, material, object, group);
    }
    let st = material[STATE];
    if (!st) {
      if (!H.auto || sc !== scene() || sc.overrideMaterial) return draw.call(this, camera, sc, geometry, material, object, group);
      adopt(ctx, material); st = material[STATE];
      if (!st) return draw.call(this, camera, sc, geometry, material, object, group);
    } else if (st.ctx !== ctx) return draw.call(this, camera, sc, geometry, material, object, group);
    if (st.fn && material.onBeforeCompile !== st.fn) rewrap(material);
    const i = infoOf(object), fl = i.flags;
    if (H.pass === 'main') { if (fl.shadowOnly) return; }
    else if (H.pass === 'view') { if (fl.shadowOnly || st.hooks.scene) return; }
    else if (H.pass === 'reflect') { if (fl.noReflect || fl.shadowOnly || st.hooks.scene) return; }
    else if (H.pass === 'probe') { if (fl.noProbe || fl.dynamic || fl.shadowOnly || i.char || st.hooks.scene) return; }
    if (st.hooks.scene && H.pass === 'main' && H.onScene) { const f = H.onScene; H.onScene = null; f(); }
    let bits = (i.char ? 1 : 0) | st.flags | (fl.receiveShadow === false ? 2 : 0);
    if (ctx.cutaway) { const c = fl.cutaway ?? ((bits & 4) !== 0 || (ctx.cutAll && !(bits & 9) && !fl.dynamic && H.pass === 'main')); bits = c && H.pass === 'main' ? bits | 4 : bits & ~4; }
    want[0] = st.slot || i.slot; want[1] = bits;
    H.want = want; H.calls++;
    try { draw.call(this, camera, sc, geometry, material, object, group); } finally { H.want = null; }
  };
  renderer.renderBufferDirect = hooked;
  H.prewarm = root => { if (H.auto) root.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => adopt(ctx, m)); }); };
  H.reset = () => { locs = new WeakMap(); wrapState(); };
  H.dispose = () => { if (renderer.renderBufferDirect === hooked) renderer.renderBufferDirect = draw; const st = renderer.state; if (st.__kit) { st.useProgram = st.__kit; delete st.__kit; } };
  H.draw = draw;
  return H;
}
