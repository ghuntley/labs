// Installs the overhaul modules once, after the renderer exists.
import { hub, reg, setTier } from './hub.js';
import * as light from '../light/index.js';
import * as cast from '../cast/index.js';
import * as act from '../act/index.js';
import * as ship from '../ship/index.js';
import * as earth from '../earth/index.js';
import * as alien from '../alien/index.js';
import * as craft from '../craft/index.js';
import * as vfx from '../vfx/index.js';

export const MODULES = { light, cast, act, ship, earth, alien, craft, vfx };
let done = null;
export function installAll(R, view) {
  hub.R = R; hub.view = view; hub.comfort = view.opts; setTier(R.level);
  return done ||= (async () => {
    for (const [name, m] of Object.entries(MODULES)) {
      if (!hub.on(name)) continue;
      try { hub.services[name] = (await m.install(hub, reg)) || {}; } catch (e) { console.error(`[${name}] failed to install`, e?.stack || e); hub.errors = (hub.errors || 0) + 1; }
    }
  })();
}
export function lookOver(L, env) {
  const a = reg.looks[L.id], b = reg.looks[`${L.id}.${L.lookName}`];
  if (hub.level === 0 || (!a && !b)) return env;
  return { ...env, ...a, ...b };
}
