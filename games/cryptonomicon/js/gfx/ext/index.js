// Extensions to the engine, one module per area of the picture. Each may supply:
//   models, props      extra asset packs (see build.js loadLibrary)
//   load()             load shared assets; return a promise or wrap it in track()
//   prepare(S, spec)   start loading what this set needs, before it is built
//   build(S)           add to S.b, S.far, S.lamps, S.fx, S.cols before batching
//   built(S)           add meshes to S.root after batching
//   stage(world, S)    called once the set is on stage and its look applied
//   clear(world)       called before the stage goes
//   tick(world, dt)    called every frame before drawing
import rooms from './rooms.js';
import land from './land.js';
import cast from './cast.js';
import light from './light.js';

export const EXT = [rooms, land, cast, light];
export const ext = (hook, ...a) => { for (const e of EXT) e[hook]?.(...a); };
export const extAll = (hook, ...a) => Promise.all(EXT.map(e => e[hook]?.(...a)));
export const extList = k => EXT.flatMap(e => e[k] || []);
