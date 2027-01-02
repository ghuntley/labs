// Per-character bearing: which idle, gait and gestures each cast member uses.
// gesture scales conversational hand motion, keepArms holds the arms in their idle pose, breath scales breathing.
// gaze scales how often a speaker looks away, sway how far weight shifts while standing,
// explain is the chance that a long line is presented with the broad gestures of someone addressing a room.

const S = (idle, o = {}) => ({ idle, gesture: 1, breath: 1, fidget: 1, talk: null, walk: null, fight: 'fight_idle', ...o });

export const STYLES = {
  neo: S('idle_guarded', { gesture: 0.45, fidget: 0.5, talk: 'calm', gaze: 1.3 }),
  trinity: S('idle_alert', { gesture: 0.45, fidget: 0.4, talk: 'sure', walk: 'walk_f_cool', gaze: 0.6 }),
  morpheus: S('idle_poised', { gesture: 0.5, fidget: 0, talk: 'sure', breath: 0.8, fight: 'fight_idle_b', keepArms: 0.6, gaze: 0.4, sway: 0.4 }),
  smith: S('idle_agent', { gesture: 0.15, fidget: 0, talk: 'calm', breath: 0.4, fight: 'fight_idle_agent', keepArms: 0.85, blink: 0.3, gaze: 0.15, sway: 0.15 }),
  brown: S('idle_agent2', { gesture: 0.1, fidget: 0, talk: 'calm', breath: 0.4, fight: 'fight_idle_agent', keepArms: 0.9, blink: 0.3, gaze: 0.1, sway: 0.1 }),
  jones: S('idle_agent2', { gesture: 0.1, fidget: 0, talk: 'calm', breath: 0.4, fight: 'fight_idle_agent', keepArms: 0.9, blink: 0.3, gaze: 0.1, sway: 0.1 }),
  cypher: S('idle_loose', { gesture: 1.1, talk: 'cool', walk: 'walk_cool', fidget: 1.3, sit: 'sit_2' }),
  tank: S('idle_eager', { gesture: 1.1 }),
  dozer: S('idle_heavy', { gesture: 0.7 }),
  mouse: S('idle_eager', { gesture: 1.2, talk: 'intense', fidget: 1.4 }),
  apoc: S('idle_5', { gesture: 0.6 }),
  switch: S('idle_alert', { gesture: 0.5, talk: 'sure' }),
  oracle: S('idle_homely', { gesture: 1.0, talk: 'calm', walk: 'walk_f_slow', keepArms: 0.3 }),
  priestess: S('idle_f', { gesture: 0.5, talk: 'calm', fidget: 0.3 }),
  spoonboy: S('idle', { gesture: 0.4, talk: 'calm', fidget: 0.3 }),
  child: S('idle_eager', { gesture: 0.8 }),
  choi: S('idle_loose', { gesture: 1.1, talk: 'cool', walk: 'walk_cool', sit: 'sit_2' }),
  dujour: S('idle_f2', { gesture: 0.8 }),
  rhineheart: S('idle_poised', { gesture: 0.6, talk: 'sure', keepArms: 0.5 }),
  courier: S('idle_2', { gesture: 0.9 }),
  reddress: S('idle_f2', { gesture: 0.5, walk: 'walk_model' }),
  lieutenant: S('idle_heavy', { gesture: 0.9, talk: 'sure' }),
  cop: S('idle_3', { gesture: 0.8 }),
  bigcop: S('idle_heavy', { gesture: 0.8 }),
  guard: S('idle_agent2', { gesture: 0.7, keepArms: 0.4 }),
  soldier: S('idle_3', { gesture: 0.7 }),
  pilot: S('idle_2', { gesture: 0.8 }),
};
const CIV_M = ['idle', 'idle_2', 'idle_3', 'idle_guarded', 'idle_loose', 'idle_4', 'idle_5', 'idle_6'], CIV_F = ['idle_f', 'idle_f2', 'idle_alert', 'idle_f3', 'idle_f4', 'idle_f5'];

export function styleFor(cast, costume, build, seed = 0) {
  if (cast === 'neo' && (costume === 'coat' || costume === 'black')) return { ...STYLES.neo, idle: 'idle_cool', gesture: 0.35, fidget: 0.2 };
  if (STYLES[cast]) return STYLES[cast];
  if (costume === 'old') return S('idle_old', { gesture: 0.7, walk: build === 'f' ? 'walk_f_slow' : 'walk_slow' });
  const list = build === 'f' ? CIV_F : CIV_M;
  return S(list[Math.abs(seed | 0) % list.length], { gesture: 0.9 });
}

// Emotion -> conversational gesture family.
export const EMO_TALK = {
  neutral: '', calm: 'calm', warm: 'calm', tender: 'calm', reverent: 'calm', whisper: 'calm', awed: 'calm',
  amused: '', joking: 'cool', smug: 'cool', sarcastic: 'cool', cold: 'calm', menacing: 'sure',
  angry: 'angry', furious: 'angry', shouting: 'angry', disgusted: 'angry',
  afraid: 'nervous', panicked: 'intense', anxious: 'nervous', desperate: 'intense', pleading: 'intense',
  sad: 'sad', grieving: 'sad', weary: 'sad', pained: 'sad',
  surprised: '', confused: 'nervous', determined: 'sure', commanding: 'sure', urgent: 'intense', triumphant: 'intense',
};
