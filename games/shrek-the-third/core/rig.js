// Shared skeleton conventions, so the two character owners can exchange rigs and motion.
// Rest pose faces +Z, the character's left is +X, Y up. Every bone has an identity rest rotation.
// Bipeds rest in T-pose, palms down, thumbs toward +Z. Quadrupeds rest standing.
const make = () => { const r = { bones: [], parent: {}, rest: {} }; r.b = (n, p, x, y, z) => { r.bones.push(n); r.parent[n] = p; r.rest[n] = [x, y, z]; }; return r; };

// Reference 1.8 m biped.
export const BIPED = make();
{
  const b = BIPED.b;
  b('hips', null, 0, 0.95, 0); b('spine', 'hips', 0, 1.07, 0); b('chest', 'spine', 0, 1.25, 0); b('neck', 'chest', 0, 1.5, 0); b('head', 'neck', 0, 1.6, 0); b('jaw', 'head', 0, 1.63, 0.03);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    b('eye' + s, 'head', 0.035 * k, 1.69, 0.08);
    b('shoulder' + s, 'chest', 0.04 * k, 1.45, 0); b('upperArm' + s, 'shoulder' + s, 0.19 * k, 1.45, 0); b('foreArm' + s, 'upperArm' + s, 0.47 * k, 1.45, 0); b('hand' + s, 'foreArm' + s, 0.72 * k, 1.45, 0);
    b('fingers' + s, 'hand' + s, 0.81 * k, 1.45, 0); b('thumb' + s, 'hand' + s, 0.75 * k, 1.44, 0.03);
    b('thigh' + s, 'hips', 0.1 * k, 0.92, 0); b('shin' + s, 'thigh' + s, 0.1 * k, 0.5, 0.01); b('foot' + s, 'shin' + s, 0.1 * k, 0.09, -0.02); b('toe' + s, 'foot' + s, 0.1 * k, 0.02, 0.11);
  }
}
// Reference quadruped, 1.45 m to the top of the head.
export const QUAD = make();
{
  const b = QUAD.b;
  b('hips', null, 0, 0.9, -0.4); b('spine', 'hips', 0, 0.92, -0.1); b('chest', 'spine', 0, 0.92, 0.3); b('neck', 'chest', 0, 1.0, 0.45); b('neck2', 'neck', 0, 1.15, 0.58); b('head', 'neck2', 0, 1.3, 0.68); b('jaw', 'head', 0, 1.22, 0.78);
  b('tail1', 'hips', 0, 0.95, -0.55); b('tail2', 'tail1', 0, 0.75, -0.62); b('tail3', 'tail2', 0, 0.55, -0.64);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    b('ear' + s, 'head', 0.08 * k, 1.42, 0.64); b('eye' + s, 'head', 0.1 * k, 1.32, 0.78);
    b('frontUpper' + s, 'chest', 0.14 * k, 0.8, 0.35); b('frontLower' + s, 'frontUpper' + s, 0.14 * k, 0.45, 0.35); b('frontFoot' + s, 'frontLower' + s, 0.14 * k, 0.1, 0.35);
    b('backUpper' + s, 'hips', 0.15 * k, 0.85, -0.4); b('backLower' + s, 'backUpper' + s, 0.15 * k, 0.48, -0.45); b('backFoot' + s, 'backLower' + s, 0.15 * k, 0.1, -0.42);
    b('wing1' + s, 'chest', 0.2 * k, 1.1, 0.2); b('wing2' + s, 'wing1' + s, 0.9 * k, 1.2, 0.1); b('wing3' + s, 'wing2' + s, 1.6 * k, 1.1, -0.1);
  }
}
// Attachment points every figure offers through fig.socket(name).
// A held object's origin is its grip, +Z runs along the blade or handle, +Y is the thumb side.
export const SOCKETS = ['handR', 'handL', 'head', 'mouth', 'back', 'chest', 'seat', 'carry'];
