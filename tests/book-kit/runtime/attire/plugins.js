import { Motion } from './motion.js';
export default function (api) {
  api._motion = (look, part, M, bones, inv, map) => new Motion(api, look, M.sims, M.colliders, bones, inv, map);
}
