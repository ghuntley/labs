// Who speaks with which body, and how each body is dressed.
export const BODY = { think: 'arthur', tricia: 'trillian', captain: 'jeltz', youngz: 'zaphod' };
export const bodyOf = w => BODY[w] || w;
export const ALSO = { slarti: 'oldman' }; // the same person before he gives his name

// How each model carries itself.
const HEAVY = { spread: 0.32, walk: 'walk' };
export const BUILD = {
  marvin: { droop: 0.22, still: true, walk: 'shamble' },
  jeltz: { ...HEAVY, spread: 0.38 }, vogon: HEAVY, dentrassi: { spread: 0.22 },
  penguin: { spread: 0.35, still: true }, mouse: { scale: 0.24, spread: 0.2 },
  zaphod: { face: 'smile' }, whale: { tint: 0xb8bcc4 }, cop: { still: true, spread: 0.12 },
};
// Per-role variations of shared models.
export const LOOK = {
  frankie: { scale: 0.22, tint: 0xfff0e0 }, benji: { scale: 0.25 },
  cop2: { scale: 0.95, tint: 0xc8d8e8 },
  driver: { idle: 'fold' }, host: { idle: 'fold', still: true },
};
export const lookOf = (who, model) => ({ ...BUILD[model], ...LOOK[who] });

export const HEIGHT = { jeltz: 2.15, vogon: 1.95, dentrassi: 2.05, marvin: 1.8, cop: 1.95, slarti: 1.86, zaphod: 1.86, penguin: 1.45, mouse: 1.1, woman: 1.66, dog: 0.85, whale: 3.5, dolphin: 0.5 };
export const RADIUS = { jeltz: 0.6, vogon: 0.55, dentrassi: 0.5, cop: 0.4, mouse: 0.06, dog: 0.35 };
export const heightOf = (who, model) => (HEIGHT[model] || 1.78) * (LOOK[who]?.scale || BUILD[model]?.scale || 1);

// Subtitle colours.
export const TINT = {
  arthur: '#9fe08a', think: '#9fe08a', ford: '#ffae5c', zaphod: '#e08cff', youngz: '#e08cff', trillian: '#7cc4ff', tricia: '#7cc4ff', marvin: '#6ff0b0',
  guide: '#ffe066', eddie: '#ffd23c', mother: '#ffd23c', door: '#ffc0e0', slarti: '#d0d4dc', oldman: '#d0d4dc', prosser: '#d8b890', barman: '#e0a0a0', punter: '#d0b080', driver: '#f0d040',
  jeltz: '#b8d050', captain: '#b8d050', guard: '#a0b870', vogon: '#a0b870', deep: '#ffc860', whale: '#a8d8f0', petunia: '#e890ff',
  benji: '#f4f0f0', frankie: '#ffc8c8', cop1: '#80d0ff', cop2: '#a0b8ff', tape: '#e8d0a0', news: '#ff9070', lunkwill: '#90a8ff', fook: '#80d0d0',
  majik: '#ff9070', vroom: '#f0c060', loon: '#f0e6c8', phouchg: '#c0d0f0', compere: '#ffb0f0', alarm: '#ff6050', girl: '#ffb080', student: '#b0e0ff',
};

const faces = (f, list) => Object.fromEntries(list.split(' ').map(m => [m, f]));
export const FACE = {
  ...faces('smile', 'warm joke wry smug proud joy excited relief hope awe breezy cheery polite sly manic'),
  ...faces('worry', 'sincere tender sad grief weary dread tense urgent panic nervous pain plead doubt sheepish gloom flustered whisper'),
  ...faces('frown', 'angry annoyed disgust firm resolve cold sarcastic indignant pompous menace scorn grim focus bluff'),
  ...faces('shock', 'surprise shock baffled hysterical awe'),
};

export const subtitle = l => l.t;

// Break a long line into n parts of similar length, preferring the ends of sentences and clauses.
export function pages(t, n) {
  if (n <= 1) return [t];
  const words = t.split(' '), out = []; let rest = t.length, cur = [];
  for (let i = 0; i < words.length; i++) {
    const left = n - out.length;
    if (left === 1) { cur.push(...words.slice(i)); break; }
    const goal = rest / left; let len = 0, best = i, score = 1e9;
    for (let j = i; j < words.length - (left - 1); j++) {
      len += words[j].length + 1; const w = words[j];
      const s = Math.abs(len - goal) / goal - (/[.!?…]["'’”)]?$/.test(w) ? 0.45 : /[,;:—]["'’”]?$/.test(w) ? 0.2 : 0);
      if (s < score) { score = s; best = j; }
      if (len > goal * 1.6) break;
    }
    const part = words.slice(i, best + 1).join(' '); out.push(part); rest -= part.length + 1; i = best;
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}

// Captions for sounds that matter to the story.
export const CAPTION = {
  rumble: 'low rumble', chime: 'chime', engine: 'engine revving', squelch: 'squelch', pour: 'pouring', beep: 'beeping', crash: 'crash', flyby: 'something roars overhead',
  static: 'static', boom: 'explosion', cheer: 'crowd cheering', zap: 'energy blast', whoosh: 'whoosh', creak: 'creaking', click: 'click', gargle: 'gargling',
  march: 'heavy footsteps', knock: 'knocking', fifth: 'da da da dum', hiss: 'hissing', pop: 'pop', chatter: 'chattering', kettle: 'kettle boiling', clank: 'clank',
  slide: 'door slides', fanfare: 'fanfare', alarm: 'alarm', gust: 'gust of wind', hum: 'deep hum', bark: 'dog barks', clink: 'glass clinks', whine: 'rising whine',
  barrage: 'barrage of blasts', slam: 'slam', thud: 'thud',
};

export const GIFTS = {
  peanuts: ['From the Horse and Groom', 'Six packets of peanuts', 'Salt and protein for the journey.'],
  guide: ['From Ford’s satchel', 'The Hitchhiker’s Guide to the Galaxy', 'DON’T PANIC, in large friendly letters.'],
  fish: ['Now in your ear', 'A Babel fish', 'Small, yellow, and translating everything.'],
};
