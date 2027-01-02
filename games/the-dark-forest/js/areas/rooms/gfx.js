// rooms: drawing hooks. See tests/the-dark-forest/tools/README.md.
import { viewFor, loadView, useView, flashView, windowMaterial } from './views.js';
import { surfaces as finishes, CLOTH } from './surfaces.js';
import { cabin } from './cabin.js';
import { dome, hallScreen } from './fittings.js';
import { panel, holo, screen, loadHolo } from './holo.js';

export const build = { cabin, panel, holo, rooms_dome: dome };
export const models = {};
export const surfaces = { pane: windowMaterial, screen, rooms_hallscreen: hallScreen, ...finishes };
export const modes = {};
export const ground = {};
export async function fetch(v, g) { const s = viewFor(g.m.L, g.beat.o); await Promise.all([s && loadView(s), loadHolo(g.m.L)]); }
export function setup(v, g) { const s = viewFor(v.L, g.beat.o); useView(v, s); CLOTH.uBack.value = s ? Math.min(1.5, s[1]) : 0; }
export function update(v) { flashView(v); }
