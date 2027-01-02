// Who is who: the name shown in subtitles and the body each part wears.
export const NAMES = {
  titus: 'Titus', violet: 'Violet', link: 'Link', marty: 'Marty', calista: 'Calista', loga: 'Loga', quendy: 'Quendy',
  dad: 'Dad', mom: 'Mom', bro: 'Little brother', durn: "Violet's father", hacker: 'The old man', cop: 'Officer', cop2: 'Officer', guard: 'Guard',
  doc: 'Doctor', nurse: 'Nurse', woman: "Link's mother", clerk: 'Salesman', clerkf: 'Saleswoman', man: 'Desk clerk', teacher: 'Teacher',
  nina: 'Nina', adm: 'Ad', adf: 'Ad', news: 'News', prez: 'The President', toon: 'Cartoon', old: 'Documentary', nudge: 'Unknown',
};
export const ALIASES = {
  guard: 'Guard', bouncer: 'Doorman', system: 'Feed system', tech: 'Technician', beetle: 'Beetle Bob', protester: 'Protester', actor: 'Soap opera',
  guest: 'Party guest', local: 'Cocoa seller', spokes: 'Press secretary', jingle: 'Jingle', singer: 'Pop song', nav: 'Navigation', puppet: 'Puppet show',
  detective: 'TV detective', suspect: 'TV suspect', official: 'Official', lawyer: 'Lawyer ad', stranger: 'Stranger',
};
const BODIES = new Set(['titus', 'violet', 'link', 'marty', 'calista', 'loga', 'quendy', 'dad', 'mom', 'bro', 'durn', 'hacker', 'cop', 'cop2', 'guard', 'doc', 'nurse', 'woman', 'clerk', 'clerkf', 'man', 'teacher']);
const GOWN = new Set(['titus', 'violet', 'link', 'marty', 'calista', 'quendy']), SLAM = new Set(['titus', 'link', 'marty', 'loga']);
export const CROWD = ['kid1', 'kid2', 'kid3', 'kid4', 'kid5', 'kid6'];
export const DYES = [0x8a2050, 0x20608a, 0x8a6a10, 0x2a7a40, 0x5a2a8a, 0x8a3a14, 0x707070, 0x1a6a6a];
const PEER_DYES = [0xa83a2a, 0x2a6a9a, 0x3a8a4a, 0xc0902a, 0x7a3a9a, 0x2a8a8a, 0xc0602a, 0x9a2a6a];
const PEER_SIGNS = ['#ff8a78', '#80c0ff', '#8ae0a0', '#ffd070', '#d0a0ff', '#80e8e8', '#ffa868', '#ff98d0'];
export function peerLook(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const i = h % PEER_DYES.length; return { dye: PEER_DYES[i], sign: PEER_SIGNS[i], body: CROWD[i % 6] }; }

export const nameOf = w => NAMES[w] || (w ? w[0].toUpperCase() + w.slice(1) : '');
export function speakerName(l) {
  const n = ALIASES[l.as] || nameOf(l.w);
  if (l.fx === 'chat') return `${n} · m-chat`;
  if (l.fx === 'mem') return `${n} · message`;
  if (l.fx === 'feed') return l.as || ['nina', 'news', 'prez', 'nudge'].includes(l.w) ? `${n} · feed` : `Feed · ${n}`;
  return n;
}
// The body an alias speaks through, when it is on stage.
export const bodyOf = l => (l.as === 'guard' ? 'guard' : l.as === 'tech' ? 'doc' : l.as === 'stranger' ? 'woman' : l.as ? null : l.w);

// What each part wears in a given scene.
export function dress(w, scene = {}, ch = 0) {
  const set = scene.set;
  if (!BODIES.has(w)) return { body: CROWD[w.length % 6], dye: DYES[w.length % DYES.length] };
  let body = w;
  if ((set === 'ward' || set === 'garden') && GOWN.has(w)) body = w + 'Gown';
  else if (set === 'lounge' && SLAM.has(w)) body = w + 'Slam';
  else if (set === 'shore' && (w === 'titus' || w === 'violet')) body = w + 'Suit';
  else if (w === 'violet' && set === 'vroom') body = 'violetBed';
  else if (w === 'titus' && set === 'vroom' && scene.mood === 'day') body = 'titusNeat';
  else if (w === 'quendy' && ch >= 12) body = 'quendyLaced';
  return w === 'teacher' ? { body, holo: true } : { body };
}
