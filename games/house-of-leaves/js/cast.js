// Who is who: body, tint, held tool and voice colour.
const c = (name, body, o = {}) => ({ name, body, ...o });
export const CAST = {
  navy: c('Navidson', 'navy', { tool: 'h_axe', cam: true, col: '#d8c49a', pack: '#5a5040' }),
  johnny: c('Johnny', 'johnny', { tool: 'h_bar', col: '#d89a60', frame: true }),
  tom: c('Tom', 'tom', { tool: 'h_hammer', col: '#a8c088', pack: '#4a5a3a' }),
  karen: c('Karen', 'karen', { tool: 'h_stick', cam: true, col: '#e8a080' }),
  reston: c('Reston', 'reston', { tool: 'h_bar', chair: true, col: '#c8b0e0' }),
  holloway: c('Holloway', 'holloway', { tool: 'h_axe', rifle: true, col: '#e07060', pack: '#6a3020' }),
  jed: c('Jed', 'jed', { tool: 'h_hammer', col: '#80b0c8', pack: '#3a5a6a' }),
  wax: c('Wax', 'wax', { tool: 'h_axe', col: '#f0a050', pack: '#a05a20' }),
  lude: c('Lude', 'lude', { tool: 'h_bar', col: '#f0e0b0', frame: true }),
  thumper: c('Thumper', 'thumper', { col: '#90b8f0', frame: true }),
  chad: c('Chad', 'chad', { tool: 'h_stick', col: '#e09080', kid: true, s: 0.95 }),
  daisy: c('Daisy', 'daisy', { col: '#f0c060', kid: true, s: 0.8 }),
  zampano: c('Zampanò', 'old', { tool: 'h_stick', col: '#c8c0b0', dye: [0.5, 0.45, 0.4, 0.7] }),
  pelafina: c('Pelafina', 'pelafina', { col: '#d0a0e0', frame: true }),
  hillary: c('Hillary', 'dog', { col: '#c0c8d0', beast: true, wag: true }),
  mallory: c('Mallory', 'cat', { beast: true, s: 1.15, col: '#c8a070' }),
  pekinese: c('Pekinese', 'dog', { s: 0.5, beast: true, wag: true, dye: [1.3, 1.0, 0.6, 0.9], col: '#d8b080' }),
  doe: c('Doe', 'deer', { beast: true, s: 1.2 }),
  sheriff: c('Sheriff Axnard', 'sheriff', { col: '#c8b080' }),
  audrie: c('Audrie', 'woman3', { col: '#a0c0a0' }),
  alicia: c('Alicia Rosenbaum', 'woman4', { col: '#e0c0a0' }),
  flaze: c('Flaze', 'brute', { s: 1.1, col: '#b0b0b0', dye: [0.4, 0.4, 0.45, 0.6] }),
  boss: c('The Boss', 'man4', { col: '#c08080', dye: [0.3, 0.3, 0.32, 0.6] }),
  gdansk: c('Gdansk Man', 'brute', { s: 1.08, col: '#c06060' }),
  kyrie: c('Kyrie', 'woman5', { col: '#e0e0e0', dye: [0.3, 0.3, 0.35, 0.7] }),
  amber: c('Amber', 'woman6', { col: '#e0b070' }),
  ashley: c('Ashley', 'woman6', { col: '#90d090', dye: [0.4, 0.8, 0.5, 0.7] }),
  tex: c('Tex', 'man3', { col: '#d0b080' }),
  doctor: c('Doctor', 'doctor', { col: '#b0d0e0' }),
  ogeery: c("Dr. O'Geery", 'doctor', { col: '#a0e0c0', dye: [0.8, 0.9, 0.85, 0.3] }),
  ogel: c('Dr. Ogelmeyer', 'suit', { col: '#b0c0d0' }),
  fowler: c('Fowler', 'suit2', { col: '#d0c0b0' }),
  teacher: c('Mrs. Teppet Brookes', 'woman4', { col: '#c0b090', dye: [0.6, 0.55, 0.45, 0.6] }),
  guest: c('Guest', 'suit2', { col: '#aaaaaa' }),
  guest2: c('Guest', 'woman5', { col: '#aaaaaa', dye: [0.8, 0.3, 0.3, 0.7] }),
  man: c('Stranger', 'man', { col: '#b8b8b8' }),
  man2: c('Stranger', 'man2', { col: '#b8b8b8' }),
  man3: c('Stranger', 'man3', { col: '#b8b8b8' }),
  woman: c('Stranger', 'woman', { col: '#b8b8b8' }),
  woman2: c('Stranger', 'woman3', { col: '#b8b8b8', dye: [0.5, 0.6, 0.6, 0.6] }),
  old: c('Old man', 'old', { col: '#b8b0a0' }),
  suit: c('Critic', 'suit', { col: '#b0b8c8' }),
  reader: c('Reader', 'woman4', { col: '#c8c0d8', dye: [0.6, 0.6, 0.8, 0.5] }),
  reader2: c('Reader', 'woman6', { col: '#c8c0d8', dye: [0.7, 0.5, 0.5, 0.7] }),
  robe: c('Figure', 'robe', { col: '#c8c0b0' }),
  colonist: c('Colonist', 'settler', { tool: 'h_axe', col: '#c0a888' }),
  tiggs: c('Tiggs', 'settler2', { col: '#b0a080' }),
  verm: c('Verm', 'old', { col: '#b0a080', dye: [0.5, 0.42, 0.35, 0.9] }),
  donnie: c('Donnie', 'pilot', { col: '#a0b8d0' }),
  frat: c('Frat boy', 'man3', { col: '#d0d080', tool: 'h_axe', dye: [0.3, 0.4, 0.8, 0.8] }),
  biker: c('Biker', 'brute', { col: '#a0a0a0' }),
  captain: c('Captain', 'old', { col: '#90a0b0', dye: [0.3, 0.35, 0.5, 0.9] }),
  band: c('Liberty Bell', 'man4', { col: '#e0c080', dye: [0.7, 0.3, 0.3, 0.6] }),
  critic: c('Critic', 'man4', { col: '#b0b8c8' }),
  critic2: c('Scholar', 'woman5', { col: '#b0c8b8', dye: [0.3, 0.45, 0.5, 0.7] }),
  critic3: c('Writer', 'man2', { col: '#c8b8a0', dye: [0.4, 0.5, 0.35, 0.7] }),
  worker: c('Workman', 'settler2', { col: '#c0b090', dye: [0.3, 0.4, 0.6, 0.8] }),
  kid: c('Young Johnny', 'chad', { tool: 'h_stick', col: '#d89a60', kid: true, frame: true, dye: [0.5, 0.4, 0.3, 0.8] }),
  ghost: c('Apparition', 'robe', { col: '#8090c0' }),
  director: c('The Director', 'suit2', { col: '#909090', dye: [0.3, 0.3, 0.3, 0.8] }),
  mother: c('Mother', 'woman3', { col: '#e0d0c0' }),
  monster: c('Johnny', 'minotaur', { s: 0.95, col: '#d89a60', frame: true, glow: [1, 0.5, 0.25], hide: [0.16, 0.11, 0.09] }),
  husky: c('Grey husky', 'dog', { col: '#c0c8d0', beast: true, wag: true, dye: [0.6, 0.6, 0.62, 0.6] }),
  retriever: c('Retriever', 'dog', { col: '#d8b080', beast: true, wag: true, dye: [1.3, 0.95, 0.5, 0.9] }),
};

// speaker colours for voices without a body
export const VOICES = { 'Zampanò': '#c8c0b0', Editors: '#9aa4b0', Voice: '#8090c0', Critic: '#a8a8a8', Musician: '#b0b8a0', Neighbour: '#b8a8a0', Buyer: '#e0c0d0', Docent: '#a0b0d0', Interpreter: '#c8b8a8', Doc: '#a8c8d8', Bartender: '#c8a888', Interviewer: '#b0b8c0', Dealer: '#c0b090', 'Fiancée': '#d8b0a0', Reader: '#c8c0d8', Stranger: '#c0b0b8', Guest: '#b8b8b8' };
const byName = {};
for (const k in CAST) { CAST[k].id = k; byName[CAST[k].name] ||= CAST[k]; }
export function speaker(name) { return byName[name] || null; }

// A line reads  Speaker~fx: {mood: direction} Words with [sighs] and <emphasis>stress</emphasis>.
// Only the words reach the screen. fx is how the voice arrives: radio, tape, phone, far, echo, mind.
const LINE = /^([A-Z][\w .'’òé-]{0,24})(?:~(\w+))?: ([\s\S]*)$/;
const CUE = /^\{(\w+)(?::\s*([^}]*))?\}\s*/;
export const plain = t => t.replace(/\[[^\]]*\]\s*/g, '').replace(/<\/?\w+>/g, '').replace(/\s+/g, ' ').trim();
export function parseLine(l) {
  const m = LINE.exec(l);
  let body = m ? m[3] : l;
  const c = CUE.exec(body);
  if (c) body = body.slice(c[0].length);
  const o = { who: m ? m[1] : '', text: plain(body), said: body.trim(), mood: c ? c[1] : '', dir: c?.[2]?.trim() || '', fx: m?.[2] || '' };
  if (!m) return o;
  const s = speaker(m[1]);
  return Object.assign(o, { col: s?.col || VOICES[m[1]] || '#b8b8b8', id: s?.id, frame: !!s?.frame });
}
