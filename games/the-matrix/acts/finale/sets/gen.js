// Turns the layout exported by a Blender build script into set fields.
// Anchors named p_<id> place props and are not exposed as anchors.
export function layout(gen) {
  const anchors = {}, at = {};
  for (const [k, a] of Object.entries(gen.anchors || {})) (k.startsWith('p_') ? at : anchors)[k.startsWith('p_') ? k.slice(2) : k] = a;
  const prop = (id, d = {}) => { const a = at[id] || [0, 0, 0, 0]; return { pos: a.slice(0, 3), yaw: a[3], ...d }; };
  return { anchors, colliders: gen.base || [], prop };
}
