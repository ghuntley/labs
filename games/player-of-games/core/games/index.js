import { fourColours, deploy, possession, stricken } from './boards.js';
import { bluff, stratagem, elements, cups } from './tables.js';
export const GAMES = Object.fromEntries([fourColours, deploy, bluff, possession, stricken, cups, stratagem, elements].map(g => [g.id, g]));
export const GAME_IDS = Object.keys(GAMES);
/** Play a whole game with the AI in every seat. */
export function autoplay(id, o = {}, skills = []) {
  const G = GAMES[id], s = G.create(o); let n = 0;
  while (!s.over && n++ < 2000) { const k = s.skill; if (skills[s.turn] !== undefined) s.skill = skills[s.turn]; const a = G.ai(s); s.skill = k; G.act(s, a); s.ev.length = 0; }
  return s;
}
