// The directions a line can carry. Each names how the line is acted, and here
// how it shows on the face (smile, sad, angry, fear, brow) and in the body.
// [face, weight, talking clip, more of the face, how widely the mouth moves]
export const MOODS = {
  calm: [null, 0, 'talk'],
  warm: ['smile', 0.65, 'talk2', { brow: 0.15 }],
  tender: ['smile', 0.5, 'talk', { sad: 0.15 }, 0.8],
  joy: ['smile', 1, 'laugh', { brow: 0.4 }, 1.1],
  amused: ['smile', 0.85, 'talk2', { brow: 0.2 }],
  wry: ['smile', 0.45, 'talk2', { brow: 0.35 }, 0.9],
  smug: ['smile', 0.6, 'proud', { angry: 0.15 }],
  playful: ['smile', 0.8, 'talk2', { brow: 0.4 }, 1.1],
  hopeful: ['smile', 0.5, 'talk2', { brow: 0.3, sad: 0.1 }],
  relieved: ['smile', 0.55, 'talk', { sad: 0.2 }],
  awe: ['brow', 0.7, 'talk', { fear: 0.2 }, 0.85],
  surprise: ['brow', 1, 'shrug', { fear: 0.35 }],
  curious: ['brow', 0.5, 'talk'],
  earnest: ['sad', 0.25, 'talk2', { brow: 0.25 }],
  firm: ['angry', 0.35, 'talk'],
  stern: ['angry', 0.55, 'talk'],
  defiant: ['angry', 0.6, 'talkAngry', { brow: 0.15 }, 1.1],
  proud: ['smile', 0.35, 'proud', { brow: 0.2 }],
  cold: ['angry', 0.25, 'talk', {}, 0.8],
  menace: ['angry', 0.5, 'talk', { smile: 0.12 }, 0.85],
  contempt: ['angry', 0.6, 'talkAngry', { smile: 0.15 }],
  bitter: ['angry', 0.4, 'talkSad', { sad: 0.3 }],
  irritated: ['angry', 0.6, 'talkAngry'],
  angry: ['angry', 0.9, 'talkAngry', {}, 1.15],
  furious: ['angry', 1.1, 'talkAngry', {}, 1.25],
  urgent: ['fear', 0.35, 'talkNervous', { sad: 0.3, brow: 0.15 }, 1.1],
  anxious: ['fear', 0.28, 'talkNervous', { sad: 0.45 }],
  fear: ['fear', 0.85, 'talkNervous', { sad: 0.2 }],
  panic: ['fear', 1.05, 'talkNervous', { sad: 0.2 }, 1.2],
  pleading: ['sad', 0.7, 'talkSad', { brow: 0.2 }],
  sad: ['sad', 0.8, 'talkSad', {}, 0.85],
  grief: ['sad', 1.05, 'talkSad', { angry: 0.1 }],
  weary: ['sad', 0.45, 'talkSad', {}, 0.8],
  wistful: ['sad', 0.3, 'talk', { smile: 0.2 }, 0.85],
  guilty: ['sad', 0.65, 'talkSad', {}, 0.85],
  pain: ['sad', 0.6, 'talkSad', { angry: 0.5, fear: 0.2 }],
  solemn: ['sad', 0.2, 'talk', {}, 0.9],
  tense: ['fear', 0.3, 'talk', { angry: 0.2 }, 0.9],
  whisper: ['fear', 0.3, 'talk', {}, 0.65],
  flat: [null, 0, 'talk', {}, 0.75],
  smile: ['smile', 1, 'talk2'],
};
export const FACES = ['smile', 'sad', 'angry', 'fear', 'brow'];
export function faceOf(name) {
  const M = MOODS[name]; if (!M) return FACES.includes(name) ? { [name]: 0.7 } : {};
  return M[0] ? { ...M[3], [M[0]]: M[1] } : { ...M[3] };
}
