// Gathers the indirect light of a built place into the renderer's light field.
import { pack } from './assets.js';
import { decodeField } from './light.js';

// L.field or env.field: path of an offline bake, or { file, ...options for Field.set }. false turns the field off.
export async function lightPlace(v) {
  const R = v.R, L = v.L, env = v.sc.env, spec = env.field ?? L.field;
  if (!R.q.field || spec === false) { R.field.set(null); return; }
  const o = typeof spec === 'string' ? { file: spec } : spec || {};
  if (o.file) { R.field.set(decodeField(await pack(o.file)), o); return; }
  R.field.set(null);
}
