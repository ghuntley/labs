// Everyone who can speak or appear. A speaker id is also a voice and, unless noted, a model.
// Models may add a costume after an underscore (renton_suit); the voice stays the same.

// id: [name shown, subtitle colour]
export const PEOPLE = {
  renton: ['Renton', '#ff8a3d'], spud: ['Spud', '#e8c547'], sickboy: ['Sick Boy', '#7fc8f8'], begbie: ['Begbie', '#ff5a5a'], tommy: ['Tommy', '#8fd694'],
  swanney: ['Swanney', '#c9a0dc'], allison: ['Allison', '#f2a7c3'], mikey: ['Mikey Forrester', '#b5c99a'], gav: ['Gav', '#9ad1d4'],
  lizzy: ['Lizzy', '#f7b267'], gail: ['Gail', '#a3b8ff'], mum: ['Mrs Renton', '#f4c2a1'], dad: ['Mr Renton', '#c8b6a6'],
  mrsmurphy: ["Spud's mum", '#d0b8d8'], mrshouston: ['Mrs Houston', '#e6c9a8'], mrhouston: ['Mr Houston', '#b8c4b0'],
  panel1: ['Interviewer', '#c0c8d0'], panel2: ['Interviewer', '#b0b8c8'], panel3: ['Interviewer', '#d0c0c8'],
  sheriff: ['The Sheriff', '#d8d0b8'], doctor: ['Doctor', '#a8d8d0'], host: ['Quiz host', '#ffd23f'], caller: ['Bingo caller', '#e0b0ff'],
  boss: ['The boss', '#c8c8a0'], andreas: ['Andreas', '#e0a890'], buyer: ['The dealer', '#d8d8e8'],
  // general voices for passers-by, punters and officials
  man: ['Man', '#c8c8c8'], man2: ['Man', '#c8c8c8'], man3: ['Man', '#c8c8c8'], woman: ['Woman', '#d8c8c8'], woman2: ['Woman', '#d8c8c8'],
  oldman: ['Old man', '#c8c8c8'], oldwoman: ['Old woman', '#d8c8c8'], londoner: ['Londoner', '#c8c8d8'], londoner2: ['Londoner', '#d8c8d8'],
  guard: ['Store detective', '#b0b8c0'], cop: ['Policeman', '#a0b0d0'], tourist: ['Tourist', '#ff9a8a'],
};

// Models the cast provides. Anyone in PEOPLE has a model of the same id except `caller`.
export const MODELS = [
  'renton', 'renton_kit', 'renton_suit', 'renton_work', 'renton_bed', 'renton_funeral', 'renton_shades',
  'spud', 'spud_kit', 'spud_suit', 'spud_con', 'spud_funeral', 'spud_morning',
  'sickboy', 'sickboy_kit', 'sickboy_shades', 'sickboy_funeral',
  'begbie', 'begbie_kit', 'begbie_vest', 'begbie_funeral',
  'tommy', 'tommy_kit', 'tommy_ill',
  'swanney', 'swanney_ill', 'allison', 'mikey', 'gav', 'gav_funeral', 'lizzy', 'lizzy_club', 'lizzy_funeral', 'gail', 'gail_club',
  'mum', 'dad', 'mrsmurphy', 'mrshouston', 'mrhouston', 'panel1', 'panel2', 'panel3', 'sheriff', 'doctor', 'host', 'hostess', 'nurse', 'porter',
  'boss', 'andreas', 'buyer',
  'man', 'man2', 'man3', 'woman', 'woman2', 'woman3', 'oldman', 'oldwoman', 'londoner', 'londoner2',
  'guard', 'cop', 'tourist', 'hardman', 'punter', 'skinhead', 'hiker', 'hiker2', 'rival', 'rival2', 'clubber', 'clubber2', 'clubber3', 'clubber4', 'vicar',
  'dog', 'kitten',
];
export const ANIMALS = new Set(['dog', 'kitten']);
export const EXTRAS = ['man', 'man2', 'man3', 'woman', 'woman2', 'woman3', 'oldman', 'oldwoman'];
export const GANG = ['renton', 'spud', 'sickboy', 'begbie', 'tommy'];

export const personOf = model => String(model).split('_')[0];
export const nameOf = who => PEOPLE[personOf(who)]?.[0] || '';
export const colorOf = who => PEOPLE[personOf(who)]?.[1] || '#dddddd';
