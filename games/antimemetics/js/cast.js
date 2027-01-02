// Who is who.
export const NAMES = {
  narr: '', file: 'Archive', marie: 'Marie Quinn', rec: 'Marie (recording)', sheridan: 'Marie Sheridan', adam: 'Adam Quinn', youngadam: 'Adam',
  lee: 'Simon Lee', mahlo: 'Mahlo', levene: 'Levene', rowland: 'Rowland', gage: 'Adrian Gage', hilton: 'Andrew Hilton', ives: 'Geoff Ives',
  morgan: 'Oli Morgan', red: 'Red', hix: 'Ed Hix', lo: 'Jason Lo', devlin: 'Devlin', fletcher: 'Fletcher', lourenco: 'Lourenço', gua: 'Gua',
  bess: 'James Bess', victim: 'A previous victim', operator: 'Automated voice', entity: 'The voice', hollow: 'Hollow voice', hollowf: 'Hollow voice',
  clerk: 'Records clerk', anthro: 'Anthropologist', cela: 'Cela', bretton: 'Dr Bretton', guard: 'Bodyguard', exec1: 'Executive', tech: 'Technician',
  newbie1: 'Oli', newbie2: 'Tom', newbie3: 'Recruit', hixyoung: 'Ed Hix', p1: 'Patient', nurse: 'Nurse',
};
export const nameOf = (w, scene) => (w === 'clerk' && scene?.id === 'museum' ? 'Researcher, 1907' : NAMES[w] ?? w);
export const COLORS = { marie: '#8fb8ff', rec: '#8fb8ff', sheridan: '#8fb8ff', adam: '#f0c890', youngadam: '#f0c890', lee: '#9ad8a8', mahlo: '#c8c8d0', red: '#ff7a6a', gage: '#d0d0d0', hix: '#e8e0a0', gua: '#f0d080', entity: '#ff6a50', file: '#a8c8b8', hilton: '#d8c0f0', ives: '#e0a090', morgan: '#e8b8d0' };

const BODY = { clerk: 'civm', anthro: 'civf', newbie1: 'morgan', newbie2: 'civm2', newbie3: 'civf', hixyoung: 'hix', p1: 'civm', cela: null };
const HIKE = new Set(['monolith', 'stair', 'summit', 'stairfoot', 'lake']);
const ROUGH = new Set(['unthinkable', 'blood', 'u3125', 'tombstone']);

export function bodyOf(id, scene) {
  if (id in BODY) return scene?.id === 'museum' && id === 'clerk' ? 'tux' : BODY[id];
  if (id === 'marie' && HIKE.has(scene?.set)) return 'mariehike';
  if (id === 'adam' && ROUGH.has(scene?.ch?.id) && !['garden', 'porch', 'hallway'].includes(scene.set)) return 'adamrough';
  if (id === 'hilton' && (scene?.set === 'seventies' || scene?.set === 'wartime')) return 'hiltonyoung';
  return id;
}
// Body language for each emotion: [clip, head pitch, head tilt]
export const EMO = {
  angry: ['angry', 0.05, 0], furious: ['angry', 0.08, 0], commanding: ['talk', -0.05, 0], determined: ['talk', 0, 0], urgent: ['talk', 0.05, 0], shouting: ['angry', -0.05, 0],
  afraid: ['nervous', 0.05, 0.05], panicked: ['nervous', 0, 0.08], anxious: ['nervous', 0.08, 0.05], desperate: ['nervous', 0.05, 0.06], pleading: ['nervous', 0.05, 0.1],
  sad: ['talk2', 0.18, 0.05], grieving: ['talk2', 0.25, 0.05], weary: ['talk2', 0.12, 0.04], hollow: ['idle', 0.1, 0], pained: ['nervous', 0.15, 0.1],
  tender: ['talk2', 0.05, 0.1], warm: ['talk', 0, 0.06], amused: ['talk', -0.04, 0.08], joking: ['talk', -0.05, 0.1], smug: ['talk', -0.1, 0.06], sarcastic: ['talk2', -0.03, 0.1], wry: ['talk2', 0, 0.07],
  cold: ['talk2', -0.04, 0], menacing: ['talk2', 0.12, 0.04], grave: ['talk2', 0.05, 0], dread: ['talk2', 0.05, 0], whisper: ['talk2', 0.06, 0.05],
  curious: ['talk', 0, 0.12], confused: ['talk2', 0, 0.14], surprised: ['talk', -0.1, 0], awed: ['talk2', -0.15, 0], reverent: ['talk2', -0.08, 0],
  excited: ['talk', -0.05, 0.05], triumphant: ['cheer', -0.1, 0], relieved: ['talk', -0.06, 0.05], impatient: ['talk', 0.03, -0.06], disgusted: ['talk2', -0.08, -0.08],
};
