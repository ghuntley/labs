// Per-object hints from userData.kit, inherited down the hierarchy.
const INFO = Symbol('kitInfo');
export const OBJ = Symbol('kitObj');

export function infoOf(o) {
  let i = o[INFO];
  if (i && i.parent === o.parent) return i;
  i = { parent: o.parent, obj: null, char: !!o.isSkinnedMesh, flags: {} };
  for (let p = o; p; p = p.parent) {
    if (!i.obj && p[OBJ]) i.obj = p[OBJ];
    const u = p.userData; if (!u) continue;
    const k = u.kit;
    if (k && typeof k === 'object') for (const key in k) if (!(key in i.flags) && typeof k[key] !== 'function') i.flags[key] = k[key];
    if (u.fx) i.flags.fx = true; if (u.noShadow) i.flags.noShadow = true; if (u.noReflect) i.flags.noReflect = true;
    if (p.isBone) i.char = true;
  }
  if (i.flags.character !== undefined) i.char = !!i.flags.character;
  return (o[INFO] = i);
}
export const forget = root => root.traverse(o => { delete o[INFO]; });
