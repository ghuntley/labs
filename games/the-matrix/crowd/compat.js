// Adapters for sets written against the first release's crowd. They apply only to crowds made
// through V.cast.crowd() without the newer options, and read nothing but public game state.
import { LEGACY, roster } from './kinds.js';

/** Kinds each known set uses, for preloading. Sets may also declare env.crowd or def.crowds. */
export const SET_KINDS = { 'tr-street': ['business'], 'fin-street': ['market', 'city'], 'fin-city': ['business'], 'awk-club': ['club'], 'awk-street': ['business'], 'awk-office': ['office'], 'btr-drive': ['city'] };

const fin = g => (g?.fin && g.fin.gen === g.gen ? g.fin : null);
const tv = g => (g?.tv && g.tv.gen === g.gen ? g.tv.v : null);

const mixed = o => o.variants?.length === 1 && !!LEGACY[o.variants[0]];
// A wall of dark tailoring with a few greys and the odd camel coat. Red is kept for one person.
const STREET = ['#25272c', '#282b31', '#2b303a', '#26292f', '#2f3542', '#343840', '#2c364a', '#3a3e46', '#474b52', '#292b30', '#383633', '#56595e', '#2d3036', '#7a6c54'];
const CHAT = { talk: 5, listen: 4, idle: 1, laugh: 0.5 };

export function adapter(setId, sys) {
  switch (setId) {
    case 'tr-street': return {
      space: true,
      // Twelve single-figure crowds are filled in slot order, so the walkers nearest the player would
      // all come from the first few. Each crowd therefore draws on the whole wardrobe.
      cast(o) { return mixed(o) ? roster('business', sys.tier.bodies) : null; },
      opts(o) {
        if (!mixed(o)) return o;
        const { colors, ...rest } = o;
        return { ...rest, shadow: sys.tier.detail >= 2, coat: false, colors: STREET, idle: CHAT, light: { direct: 1.1, ambient: 1.5 }, props: { briefcase: 0.25, handbag: 0.25, phone: 0.05, cup: 0.02, folder: 0.03, newspaper: 0.02 } };
      },
      // chatting groups stand in threes at the plaza's edges, turned inward
      moving(C, p) { const off = Math.abs(Math.sin(p.face)); return !(Math.abs(p.x) > 6.7 && off > 0.45); },
      frame(C, g) { const c = tv(g); C.hold = !!c?.crowd?.frozen; },
    };
    case 'fin-street': return {
      space: true,
      opts: o => ({ ...o, light: o.kind === 'market' ? { direct: 1.05, ambient: 1.25 } : undefined }),
      frame(C, g) { const F = fin(g); C.alarm = F?.panic || 0; },
    };
    case 'fin-city': return {
      space: true,
      opts: o => ({ ...o, lens: 1.1, far: Math.max(sys.tier.far, sys.tier.detail > 1 ? 230 : 90) }),
      frame(C, g) {
        const F = fin(g), at = F?.gawk;
        if (at && g.player) { C.watch ||= { pos: [0, 0, 0], r: 45, stop: true, turn: false, clip: 'lookup', share: 1, w: 1 }; const q = g.player.pos; C.watch.pos[0] = q[0]; C.watch.pos[1] = Math.max(q[1] + 1.5, at[1] + 6); C.watch.pos[2] = q[2]; }
        else C.watch = null;
      },
    };
    case 'awk-club': return { opts: o => ({ ...o, lens: 0.5, backlight: o.backlight || { dir: [0, 0.45, -1], color: '#50d8c8', strength: 1 } }) };
    case 'awk-street': return { opts: o => (sys.tier.fill && o.lanes ? { ...o, density: 1 + sys.tier.fill * 1.5 } : o) };
    case 'awk-office': return { opts: o => ({ ...o, kind: 'office' }) };
    case 'btr-drive': return { scroll: true, opts: o => ({ ...o, glance: false }) };
  }
  return null;
}
