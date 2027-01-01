// Scopes, errands, owners and shifts. All people and apps are invented.

export const FAMILIES = [
  { id: 'photos', name: 'Photos', vault: 'Photo Vault', color: '#ff6b5e', dark: '#b8323a', light: '#ffc2b0', icon: 'photo' },
  { id: 'mail', name: 'Mail', vault: 'Post Vault', color: '#3d9bff', dark: '#1f56b8', light: '#b5dcff', icon: 'mail' },
  { id: 'calendar', name: 'Calendar', vault: 'Date Vault', color: '#2fc48d', dark: '#13805f', light: '#b4f2d6', icon: 'cal' },
  { id: 'music', name: 'Music', vault: 'Sound Vault', color: '#b07cff', dark: '#6a3cc0', light: '#e0ccff', icon: 'music' },
];

// weight: how alarming an unneeded request for it feels to an owner.
export const SCOPES = {
  'photos:read': { fam: 0, write: false, label: 'See your photos', short: 'See photos', weight: 2 },
  'photos:write': { fam: 0, write: true, label: 'Add & edit photos', short: 'Add photos', weight: 3 },
  'mail:read': { fam: 1, write: false, label: 'Read your email', short: 'Read mail', weight: 3 },
  'mail:send': { fam: 1, write: true, label: 'Send email as you', short: 'Send mail', weight: 3 },
  'calendar:read': { fam: 2, write: false, label: 'See your calendar', short: 'See calendar', weight: 1 },
  'calendar:write': { fam: 2, write: true, label: 'Add calendar events', short: 'Add events', weight: 2 },
  'music:read': { fam: 3, write: false, label: 'See your playlists', short: 'See playlists', weight: 1 },
  'music:write': { fam: 3, write: true, label: 'Edit your playlists', short: 'Edit playlists', weight: 2 },
  'account:admin': { fam: -1, write: true, label: 'Control your whole account', short: 'Full control', weight: 9, wild: true },
  'billing:write': { fam: -1, write: true, label: 'Spend your money', short: 'Spend money', weight: 9, wild: true },
  'contacts:export': { fam: -1, write: false, label: 'Copy all your contacts', short: 'All contacts', weight: 9, wild: true },
};
export const SCOPE_IDS = Object.keys(SCOPES);
export const WORK_SCOPES = SCOPE_IDS.filter(s => !SCOPES[s].wild);
export const WILD_SCOPES = SCOPE_IDS.filter(s => SCOPES[s].wild);
export const scopeMask = list => list.reduce((m, s) => m | (1 << SCOPE_IDS.indexOf(s)), 0);
export const maskScopes = m => SCOPE_IDS.filter((_, i) => m & (1 << i));
export const sibling = s => WORK_SCOPES.find(o => o !== s && SCOPES[o].fam === SCOPES[s].fam);

const E = (text, ...scopes) => ({ text, scopes });
export const ERRANDS = [
  E('Print my beach photos', 'photos:read'),
  E('Find every photo of my cat', 'photos:read'),
  E('Make a slideshow of the wedding', 'photos:read'),
  E('Save these scans to my album', 'photos:write'),
  E('Upload today’s snapshots', 'photos:write'),
  E('Find my flight receipt in my inbox', 'mail:read'),
  E('Which newsletters do I never open?', 'mail:read'),
  E('Email the party invitations', 'mail:send'),
  E('Send thank-you notes for me', 'mail:send'),
  E('When am I free this week?', 'calendar:read'),
  E('How many meetings did I have?', 'calendar:read'),
  E('Book the dentist into my week', 'calendar:write'),
  E('Put bin night on my calendar', 'calendar:write'),
  E('What did I listen to most?', 'music:read'),
  E('Guess my mood from my playlists', 'music:read'),
  E('Build me a running playlist', 'music:write'),
  E('Add this song to my favourites', 'music:write'),

  E('Email Grandma my holiday photos', 'photos:read', 'mail:send'),
  E('Save concert tickets from my inbox to my calendar', 'mail:read', 'calendar:write'),
  E('File emailed photos into my album', 'mail:read', 'photos:write'),
  E('Soundtrack my week: match songs to events', 'calendar:read', 'music:write'),
  E('Send the band our rehearsal dates', 'calendar:read', 'mail:send'),
  E('Add gigs from my inbox to a playlist', 'mail:read', 'music:write'),
  E('Email me my top ten songs', 'music:read', 'mail:send'),
  E('Frame a photo for each anniversary', 'calendar:read', 'photos:read'),
  E('Put my race photos in and log race day', 'photos:write', 'calendar:write'),
  E('Score my slideshow with my own music', 'photos:read', 'music:read'),
  E('Send invites and queue the party mix', 'mail:send', 'music:write'),
  E('Turn photographed flyers into events', 'photos:read', 'calendar:write'),
  E('Back up my album and tidy duplicates', 'photos:read', 'photos:write'),
  E('Read the RSVPs and reply to each', 'mail:read', 'mail:send'),
  E('Move my clashing meetings', 'calendar:read', 'calendar:write'),
  E('Remix my old playlists into a new one', 'music:read', 'music:write'),
  E('Plan the reunion: photos, dates, invites', 'photos:read', 'calendar:write', 'mail:send'),
  E('Tour kit: tickets from mail, dates, setlist', 'mail:read', 'calendar:write', 'music:write'),
];
export const errandTier = e => e.scopes.length;

// tolerance: extra weight an owner accepts before refusing.
export const MOODS = [
  { id: 'easy', name: 'Easygoing', tolerance: 3, blurb: 'Shrugs at a small extra' },
  { id: 'careful', name: 'Careful', tolerance: 1, blurb: 'Allows one small extra' },
  { id: 'strict', name: 'Strict', tolerance: 0, blurb: 'Refuses any extra' },
];

export const OWNERS = [
  'Ada', 'Basil', 'Cleo', 'Dev', 'Esme', 'Fitz', 'Greta', 'Hugo', 'Ines', 'Jules', 'Kofi', 'Lena',
  'Milo', 'Nell', 'Otto', 'Pia', 'Quinn', 'Rosa', 'Sol', 'Tess', 'Uma', 'Vik', 'Wren', 'Yuki', 'Zed', 'Mo',
];

// Decide like a person reading a consent screen.
export function judge(errand, asked, mood) {
  const need = errand.scopes;
  const extra = asked.filter(s => !need.includes(s));
  const missing = need.filter(s => !asked.includes(s));
  const weight = extra.reduce((n, s) => n + SCOPES[s].weight, 0);
  const tol = MOODS[mood].tolerance;
  const allow = asked.length > 0 && weight <= tol;
  return { allow, extra, missing, weight, tol, exact: !extra.length && !missing.length };
}

export const VALETS = [
  { app: 'Pip & Post', host: 'pip.example', color: '#ffb21e', dark: '#c46a00', sigil: 0 },
  { app: 'Larkspur', host: 'larkspur.example', color: '#19c2c9', dark: '#0b7c8c', sigil: 1 },
  { app: 'Figment', host: 'figment.example', color: '#ff5fa2', dark: '#b32468', sigil: 2 },
  { app: 'Olio', host: 'olio.example', color: '#8fd12f', dark: '#4c8a10', sigil: 3 },
  { app: 'Nimbus', host: 'nimbus.example', color: '#ff7f3f', dark: '#b8431a', sigil: 4 },
  { app: 'Tandem', host: 'tandem.example', color: '#7d8cff', dark: '#4350c0', sigil: 5 },
];
export const BOT_NAMES = ['Jeeves', 'Hobbs', 'Mabel', 'Rook', 'Sunny', 'Dot', 'Clive', 'Bex'];
// Shifts switch mechanics on one at a time. Lifetimes are in seconds; real
// ones run from minutes (codes) to an hour (access tokens).
const base = { draft: true, hints: 0, pkce: true, state: true, refresh: true, foes: {}, tiers: [1, 2], tokenTtl: 14, codeTtl: 15, units: 5, chain: 0 };
const calm = { ...base, pkce: false, state: false, refresh: false, tokenTtl: 900, codeTtl: 600 };
export const SHIFTS = [
  { ...calm, id: 'errand', name: 'First Errand', sub: 'Roles & the code flow', sky: 0, goal: 3, time: 0, par: [0, 0, 0],
    draft: false, tiers: [1], units: 3, script: [0, 9, 13],
    lesson: 'You play the client: an app that wants to help. People never hand you their password. They approve a request, and you get a limited token.' },
  { ...calm, id: 'scopes', name: 'Ask Nicely', sub: 'Scopes & consent', sky: 1, goal: 4, time: 150, par: [0, 3600, 5000],
    tiers: [1, 1, 2, 2], hints: 1, units: 4,
    lesson: 'Each scope opens one kind of access. Ask for exactly what the errand needs. Ask for too much and people refuse.' },
  { ...calm, id: 'state', name: 'Return to Sender', sub: 'Redirects & state', sky: 2, goal: 4, time: 160, par: [0, 3800, 5200],
    state: true, stateLesson: true, tiers: [1, 2], units: 4, codeTtl: 20, foes: { forger: 1 },
    lesson: 'Codes come home through the browser, where anyone can meddle. Stamp each request with a random state and reject any reply that doesn’t match.' },
  { ...calm, id: 'pkce', name: 'Proof Key', sub: 'PKCE', sky: 3, goal: 4, time: 170, par: [0, 4000, 5600],
    state: true, pkce: true, pkceLesson: true, tiers: [1, 2], units: 4, codeTtl: 15, foes: { snoop: 2 },
    lesson: 'Keep a secret code_verifier at home and send only its SHA-256 hash. Whoever steals the code can’t spend it without the verifier.' },
  { ...base, id: 'refresh', name: 'Short Leash', sub: 'Expiry & refresh tokens', sky: 4, goal: 4, time: 180, par: [0, 4600, 6200],
    tiers: [1, 2, 2], tokenTtl: 8, units: 6, chain: 1, foes: { snoop: 1 },
    lesson: 'Access tokens expire quickly. When one runs out, trade in your refresh token for a fresh pair. No need to bother the owner again.' },
  { ...base, id: 'bearer', name: 'Bearer Beware', sub: 'Token theft & revocation', sky: 5, goal: 5, time: 200, par: [0, 5000, 7000],
    tiers: [1, 2, 2, 3], tokenTtl: 13, units: 5, chain: 0.5, foes: { bandit: 2, snoop: 1 },
    lesson: 'An access token works for whoever bears it. Dash through thieves, and if one gets your token, revoke it at once.' },
];

export const RUSH = { ...base, id: 'rush', name: 'Grand Rush', sub: 'The live plaza', sky: 3, goal: 0, time: 180, rush: true,
  tiers: [1, 1, 2, 2, 3], tokenTtl: 14, codeTtl: 15, units: 5, chain: 0.3, foes: { bandit: 1, snoop: 1 } };
