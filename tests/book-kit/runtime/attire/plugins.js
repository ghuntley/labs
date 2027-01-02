import { Motion } from './motion.js';
import * as hair from './hair.js';
import { wearer, fitWear, coverMask, cageOf, itemVerts, shorten } from './wearer.js';
export default function (api) {
  api._motion = (look, part, M, bones, inv, fit) => new Motion(api, look, M.sims, M.colliders, bones, inv, fit?.map, fit?.radius);
  api._wearer = wearer; api._cage = cageOf; api._verts = itemVerts; api._shorten = shorten;
  api._fit = (look, a) => fitWear(look.figure, a, look.wearer, look.pad || 0);
  api._cover = look => coverMask(look.wearer, look.parts.filter(p => p.kind === 'wear'));
  hair.install(api);
}
