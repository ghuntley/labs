// Characters and their animation. The runtime is shared by beasts/ and people/; see beasts/README.md.
import { createShared } from './rt/cast.js';
export async function createCast(R) { return createShared(R, 'beasts'); }
