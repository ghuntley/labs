// Lists every voiced line in story order for the recorder: node tests/player-of-games/voice/lines.mjs
import { CHAPTERS } from '../../../games/player-of-games/js/story/index.js';
import { tableLines, lineKey, IN_PLAY, spokenChoice } from '../../../games/player-of-games/core/voice.js';
import { walk } from '../../../games/player-of-games/core/script.js';
import { MATCHES, ENCOUNTERS } from '../../../games/player-of-games/core/campaign.js';
const out = [], seen = new Set();
const add = (ch, who, text, kind = '') => { const key = lineKey(who, text); if (seen.has(key)) return; seen.add(key); out.push({ i: out.length, ch, who, text, key, kind }); };
for (const c of CHAPTERS) for (const b of walk(c.beats)) {
  if (b.k === 'say') add(c.id, b.who || 'read', b.text);
  else if (b.k === 'play' && b.kind === 'azad') for (const s of MATCHES[b.id].script || []) { if (s.say) add(c.id, IN_PLAY[s.who], s.say, 'play'); }
  else if (b.k === 'play' && b.kind === 'tac') for (const [w, t] of Object.values(ENCOUNTERS[b.id]?.lines || {})) add(c.id, IN_PLAY[w], t, 'play');
  else if (b.k === 'choice') { add(c.id, 'read', b.text, 'ask'); for (const o of b.opts) { const t = spokenChoice(o); if (t) add(c.id, 'gurgeh', t, 'choice'); } }
}
for (const [w, t] of tableLines()) add('table', w, t, 'play');
console.log(JSON.stringify(out));
