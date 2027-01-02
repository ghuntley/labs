// Where named surfaces and props come from. The game's own loaders register themselves here,
// and another source may answer first for any name: `surfaces.use(name => ...)`.
import { overrides } from './seams.js';

const none = name => { throw new Error('nothing provides ' + name); };
let makeSurface = none, makeProp = none;

// surfaces(name, { cut }) -> Promise<Material>. props(name) -> Promise<handle>.
export const surfaces = overrides((name, o) => makeSurface(name, o));
export const props = overrides(name => makeProp(name));
export const provideSurfaces = f => { makeSurface = f; };
export const provideProps = f => { makeProp = f; };
