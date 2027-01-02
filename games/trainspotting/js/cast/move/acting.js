// How each mood in core/moods.js is worn on the face, and how it moves through a line.
//
// Shapes are channels from ../channels.js, shortened. A name with no side moves both; `L` and `R` pick one
// (mirrored for people who favour the other side).
// Then how the face behaves:
//   on     seconds to arrive          off    seconds to leave
//   arc    change through a line: + builds, - spends itself
//   av     how often the eyes leave the listener      dir  where to: u up, d down, s aside
//   bl     blink rate                 beat   which brow answers a stressed word: u up, d down, i inner
//   tilt   head roll, chin (+ down), in radians       tr   trembling of the lips
//   kin    the family a listener answers

const SHORT = { jaw: 'jawOpen', fun: 'mouthFunnel', puc: 'mouthPucker', roll: 'mouthRollLower', rollU: 'mouthRollUpper', in: 'browInnerUp', lid: 'eyeBlink', wide: 'eyeWide', sq: 'eyeSquint',
  dn: 'browDown', up: 'browOuterUp', ck: 'cheekSquint', sn: 'noseSneer', sm: 'mouthSmile', fr: 'mouthFrown', st: 'mouthStretch', pr: 'mouthPress', lip: 'mouthUpperUp', low: 'mouthLowerDown',
  dim: 'mouthDimple', fwd: 'jawForward', left: 'mouthLeft', right: 'mouthRight', chin: 'mouthShrugLower', chinU: 'mouthShrugUpper', puff: 'cheekPuff', nos: 'nostrilDilate', jawL: 'jawLeft' };
const SINGLE = new Set(['jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthRollLower', 'mouthRollUpper', 'browInnerUp', 'jawForward', 'mouthLeft', 'mouthRight', 'mouthShrugLower', 'mouthShrugUpper', 'cheekPuff', 'nostrilDilate', 'jawLeft']);

export function shapes(src) {
  const out = {}, w = src.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < w.length; i += 2) {
    const k = w[i], v = +w[i + 1], side = SHORT[k] ? '' : k.slice(-1), n = SHORT[k] || SHORT[k.slice(0, -1)];
    if (!n || !Number.isFinite(v)) throw new Error(`Bad shape ${k}`);
    if (SINGLE.has(n)) out[n] = v; else if (side) out[n + side] = v; else { out[n + 'L'] = v; out[n + 'R'] = v; }
  }
  return out;
}

const E = (src, o = {}) => ({ w: shapes(src), on: 0.35, off: 1.1, arc: 0, av: 0.25, dir: 's', bl: 1, beat: 'u', tilt: 0, chin: 0, tr: 0, kin: 'calm', ...o });

export const ACTS = {
  calm: E('smL .06 smR .04 in .04', { on: 0.5 }),
  warm: E('smL .62 smR .54 ckL .45 ckR .4 sq .2 in .16 upL .12 dim .15', { on: 0.4, off: 1.4, av: 0.15, tilt: 0.06, kin: 'warm' }),
  tender: E('smL .4 smR .36 ck .28 in .4 lid .12 sq .15 up .06', { on: 0.6, off: 1.6, av: 0.15, bl: 0.8, tilt: 0.09, chin: 0.04, beat: 'i', kin: 'warm' }),
  joy: E('smL .95 smR .88 ck .75 sq .4 in .2 upL .4 upR .34 lip .3 low .2 jaw .1 dim .2', { on: 0.2, off: 1.4, arc: 0.15, av: 0.2, chin: -0.05, kin: 'joy' }),
  amused: E('smL .78 smR .62 ckL .6 ckR .5 sqL .35 sqR .28 upL .3 upR .14 dimL .3 dimR .15 prR .1', { on: 0.3, arc: 0.2, av: 0.28, tilt: 0.05, kin: 'joy' }),
  wry: E('smL .5 smR .14 dimL .45 prR .2 upL .5 dnR .12 lid .1 sqL .2 chin .15 left .1', { on: 0.4, arc: 0.25, av: 0.3, dir: 'u', bl: 0.8, tilt: 0.05, chin: 0.03, kin: 'wry' }),
  smug: E('smL .62 smR .22 dimL .5 prR .25 left .12 upR .5 dnL .2 lid .16 sqL .22 ckL .3 chin .15', { on: 0.45, off: 1.4, arc: 0.15, av: 0.15, bl: 0.7, chin: -0.08, tilt: -0.04, kin: 'smug' }),
  playful: E('smL .8 smR .68 ck .55 sqL .3 sqR .2 upL .5 upR .35 in .15 dim .25 lip .15', { on: 0.25, arc: 0.1, av: 0.25, tilt: 0.1, kin: 'joy' }),
  hopeful: E('smL .45 smR .4 in .45 up .3 wide .15 ck .2', { on: 0.45, arc: 0.3, av: 0.25, dir: 'u', beat: 'i', chin: -0.04, kin: 'warm' }),
  relieved: E('sm .5 in .45 up .15 lid .2 ck .3 jaw .05', { on: 0.35, off: 1.6, arc: -0.3, av: 0.35, dir: 'd', bl: 0.8, beat: 'i', chin: -0.04, kin: 'warm' }),
  awe: E('in .55 upL .55 upR .5 wide .5 jaw .12 sm .15 fun .1', { on: 0.5, off: 1.6, av: 0.3, dir: 'u', bl: 0.5, chin: -0.08, kin: 'awe' }),
  surprise: E('in .7 upL .9 upR .82 wide .8 jaw .2 fun .2 low .12', { on: 0.1, off: 1, arc: -0.5, av: 0.05, bl: 0.6, chin: -0.06, kin: 'awe' }),
  curious: E('upL .55 upR .35 in .25 wide .22 smL .12 jaw .03', { on: 0.3, arc: 0.2, av: 0.12, tilt: 0.1, chin: 0.03, kin: 'calm' }),
  earnest: E('in .5 up .25 dn .12 wide .15 sm .08', { on: 0.35, arc: 0.2, av: 0.1, beat: 'i', tilt: 0.05, chin: 0.03, kin: 'warm' }),
  firm: E('dnL .42 dnR .38 sq .25 pr .4 chin .2 fwd .12 fr .12', { on: 0.3, av: 0.08, bl: 0.7, beat: 'd', chin: 0.05, kin: 'firm' }),
  stern: E('dnL .62 dnR .56 sq .3 fr .3 pr .45 chin .25 fwd .1 sn .08', { on: 0.3, av: 0.06, bl: 0.6, beat: 'd', chin: 0.07, kin: 'firm' }),
  defiant: E('dnL .65 dnR .58 wide .25 sq .15 fwd .3 chin .3 pr .3 smL .15 nos .4 upR .15', { on: 0.2, arc: 0.25, av: 0.04, bl: 0.6, beat: 'd', chin: -0.1, kin: 'firm' }),
  proud: E('smL .4 smR .34 pr .2 chin .25 up .28 lid .1 ck .22', { on: 0.45, off: 1.4, arc: 0.15, av: 0.15, bl: 0.8, chin: -0.1, kin: 'warm' }),
  cold: E('dnL .32 dnR .28 sq .3 lid .12 prL .4 prR .35 fr .15 roll .12 st .08', { on: 0.6, off: 1.4, av: 0.05, bl: 0.5, beat: 'd', kin: 'cold' }),
  menace: E('dnL .6 dnR .52 wide .3 sq .25 smL .22 lipL .15 snL .15 pr .3 fwd .2 nos .4', { on: 0.5, off: 1.5, arc: 0.3, av: 0.02, bl: 0.35, beat: 'd', chin: 0.1, kin: 'anger' }),
  contempt: E('smL .32 dimL .55 snL .4 lipL .3 frR .25 dnL .4 dnR .25 upR .25 lid .16 sqL .3 chin .2', { on: 0.3, off: 1.3, av: 0.35, dir: 'u', bl: 0.7, beat: 'd', chin: -0.08, kin: 'anger' }),
  bitter: E('dn .45 in .3 frL .45 frR .38 chin .3 pr .3 sq .25 snL .15 lid .1', { on: 0.4, off: 1.5, av: 0.45, dir: 'd', beat: 'd', chin: 0.05, kin: 'cold' }),
  irritated: E('dnL .65 dnR .55 sq .35 fr .25 pr .4 snL .2 lipL .12 nos .3', { on: 0.2, arc: 0.2, av: 0.3, dir: 'u', beat: 'd', kin: 'anger' }),
  angry: E('dnL .92 dnR .85 wide .3 sq .3 snL .4 snR .32 lipL .32 lipR .24 fr .3 pr .35 low .2 fwd .18 nos .6', { on: 0.15, off: 1.4, arc: 0.2, av: 0.06, bl: 0.7, beat: 'd', chin: 0.08, kin: 'anger' }),
  furious: E('dn 1 wide .45 sq .35 snL .7 snR .6 lip .55 low .5 st .35 ck .35 fr .2 jaw .15 fwd .25 nos .9', { on: 0.1, off: 1.6, arc: 0.15, av: 0.03, bl: 0.6, beat: 'd', chin: 0.1, tr: 0.3, kin: 'anger' }),
  urgent: E('in .45 dnL .35 dnR .3 wide .45 up .15 st .22 jaw .05 nos .3', { on: 0.15, arc: 0.2, av: 0.2, bl: 1.3, chin: 0.03, kin: 'fear' }),
  anxious: E('in .65 dn .22 fr .28 pr .25 st .2 wide .25 chin .15 roll .1', { on: 0.35, off: 1.4, av: 0.5, dir: 'd', bl: 1.6, beat: 'i', chin: 0.05, tr: 0.15, kin: 'fear' }),
  fear: E('in .85 dn .25 up .3 wideL .8 wideR .74 stL .5 stR .44 fr .2 low .2 jaw .1 nos .4', { on: 0.15, off: 1.5, av: 0.4, bl: 1.4, beat: 'i', chin: 0.06, tr: 0.3, kin: 'fear' }),
  panic: E('in 1 up .5 dn .2 wide 1 st .65 fr .25 low .35 jaw .18 nos .6', { on: 0.1, off: 1.5, arc: 0.1, av: 0.6, bl: 1.8, beat: 'i', tr: 0.4, kin: 'fear' }),
  pleading: E('in .9 dn .18 up .2 wide .3 fr .4 chin .3 st .2', { on: 0.3, off: 1.3, arc: 0.25, av: 0.08, beat: 'i', tilt: 0.08, chin: 0.05, kin: 'sad' }),
  sad: E('in .8 dnL .2 dnR .16 frL .55 frR .5 chin .38 lid .18 sq .1 pr .1', { on: 0.6, off: 1.8, av: 0.55, dir: 'd', bl: 0.8, beat: 'i', chin: 0.1, kin: 'sad' }),
  grief: E('in 1 dnL .42 dnR .38 frL .75 frR .7 chin .55 chinU .2 lid .25 sq .45 ck .4 st .35 low .15 sn .15 jaw .05', { on: 0.5, off: 2.2, arc: 0.2, av: 0.6, dir: 'd', bl: 1.2, beat: 'i', chin: 0.14, tr: 0.6, kin: 'sad' }),
  weary: E('lidL .32 lidR .3 in .25 dn .1 fr .25 jaw .04 sq .1', { on: 0.8, off: 1.6, arc: -0.1, av: 0.45, dir: 'd', bl: 0.7, beat: 'i', chin: 0.08, kin: 'sad' }),
  wistful: E('in .4 smL .25 smR .2 lid .14 fr .1 ck .1', { on: 0.7, off: 1.8, av: 0.6, dir: 'u', bl: 0.7, beat: 'i', tilt: 0.06, kin: 'sad' }),
  guilty: E('in .65 dn .2 fr .4 chin .3 pr .35 lid .15 roll .15', { on: 0.5, off: 1.6, av: 0.75, dir: 'd', bl: 1.3, beat: 'i', chin: 0.12, kin: 'sad' }),
  pain: E('dnL .65 dnR .55 in .5 sqL .8 sqR .7 lidL .3 lidR .24 ck .55 snL .45 snR .35 st .5 lip .4 low .4 fr .25 jaw .06', { on: 0.1, av: 0.5, dir: 'd', beat: 'd', chin: 0.08, tilt: 0.08, tr: 0.4, kin: 'pain' }),
  solemn: E('dn .22 in .25 fr .24 pr .22 lid .1 chin .15', { on: 0.7, off: 1.6, av: 0.2, dir: 'd', bl: 0.7, beat: 'i', chin: 0.05, kin: 'calm' }),
  tense: E('dn .35 in .25 sq .2 wide .25 pr .4 st .22 nos .3', { on: 0.3, off: 1.3, av: 0.35, bl: 1.2, beat: 'd', kin: 'fear' }),
  whisper: E('in .3 wide .3 dn .15 up .1', { on: 0.3, av: 0.4, chin: 0.05, tilt: 0.05, kin: 'calm' }),
  flat: E('lid .16 fr .08 pr .1', { on: 0.6, av: 0.3, bl: 0.6, beat: 'i', kin: 'cold' }),
  manic: E('smL .9 smR .8 upL .8 upR .7 in .3 wide .55 ck .5 lip .3 low .25 jaw .08 nos .4', { on: 0.12, arc: 0.2, av: 0.45, bl: 0.6, tilt: 0.08, tr: 0.3, kin: 'joy' }),
  bored: E('lidL .3 lidR .28 fr .15 pr .15 upR .12 left .1 chin .1', { on: 0.7, off: 1.2, av: 0.6, dir: 'u', bl: 0.7, tilt: 0.07, kin: 'cold' }),
  disgust: E('snL .8 snR .65 lipL .55 lipR .4 dn .5 sqL .45 sqR .38 ck .4 fr .35 chin .3 chinU .2', { on: 0.2, arc: -0.1, av: 0.45, dir: 'd', beat: 'd', chin: -0.05, kin: 'disgust' }),
  drunk: E('smL .6 smR .45 lidL .3 lidR .24 in .25 upL .2 ck .3 jaw .06', { on: 0.6, off: 1.6, av: 0.4, bl: 0.6, tilt: 0.12, kin: 'joy' }),
  dazed: E('lid .28 in .25 up .2 jaw .08 fr .08', { on: 0.8, off: 1.8, av: 0.6, bl: 0.5, beat: 'i', tilt: 0.06, kin: 'sad' }),
  shout: E('dn .6 up .35 wide .45 lip .45 low .5 st .3 sn .3 jaw .15 nos .7 fwd .15', { on: 0.1, off: 0.9, arc: -0.1, av: 0.08, beat: 'd', chin: -0.06, kin: 'anger' }),
  sly: E('smL .55 smR .3 dimL .4 sqL .45 sqR .38 lid .12 dnL .35 dnR .15 upR .3 ckL .3 ckR .15 pr .15', { on: 0.45, arc: 0.2, av: 0.35, bl: 0.7, chin: 0.06, tilt: 0.05, kin: 'smug' }),
  deadpan: E('lid .14 upL .12 pr .12', { on: 0.5, av: 0.1, bl: 0.5, kin: 'wry' }),
  showman: E('smL .9 smR .85 upL .6 upR .55 in .2 ck .6 wide .2 lip .3 low .2 jaw .08', { on: 0.2, arc: 0.15, av: 0.3, chin: -0.08, tilt: 0.06, kin: 'joy' }),
  breathless: E('in .4 up .35 wide .35 jaw .16 st .25 low .25 nos .8', { on: 0.2, off: 1.8, arc: -0.3, av: 0.3, dir: 'd', bl: 1.3, chin: -0.04, kin: 'fear' }),
  embarrassed: E('smL .35 smR .28 in .5 pr .3 ck .25 lid .12 fr .1 roll .12', { on: 0.3, off: 1.4, av: 0.75, dir: 'd', bl: 1.5, beat: 'i', chin: 0.1, tilt: 0.06, kin: 'wry' }),
  confused: E('in .45 dnL .5 dnR .15 upR .5 sqL .35 fr .2 left .15 jaw .06 stR .15', { on: 0.3, av: 0.45, dir: 'u', tilt: 0.12, kin: 'awe' }),
  desperate: E('in .95 dn .3 wide .55 fr .5 st .45 chin .35 low .25 jaw .08 nos .4', { on: 0.15, off: 1.6, arc: 0.3, av: 0.15, bl: 1.5, beat: 'i', tr: 0.5, kin: 'fear' }),
  smile: E('smL .9 smR .85 ck .65 sq .35', { on: 0.3, off: 1.3, kin: 'warm' }),
  // an older mixed name that is not a mood
  brow: E('up .8 in .5 wide .4'),
};

// What the direction given to a recording adds.
export const SHADES = {
  drowsy: { w: shapes('lid .3 jaw .05'), bl: 0.5, k: 0.8 },
  comic: { w: shapes('upL .2 smL .12 dimL .15'), arc: 0.2 },
  polite: { w: shapes('sm .25 pr .1 up .1'), k: 0.8 },
  mock: { w: shapes('up .25 smL .15'), k: 1.25 },
  boast: { w: shapes('smL .2 up .15 chin .1'), chin: -0.06, k: 1.1 },
  conspir: { w: shapes('sq .2 upL .15'), av: 0.3, chin: 0.05 },
  hollow: { w: shapes('lid .15 fr .1'), k: 0.75, bl: 0.6 },
  sick: { w: shapes('lid .2 in .2 st .1'), k: 0.9, tr: 0.3 },
  formal: { w: shapes('pr .12'), k: 0.8, av: -0.1 },
  sly: { w: shapes('sqL .2 smL .15 dnL .12') },
  fierce: { w: shapes('dn .2 nos .3 lip .1'), k: 1.2, beat: 'd' },
  giddy: { w: shapes('wide .25 sm .15 up .15'), k: 1.15 },
  fond: { w: shapes('sm .18 ck .12 in .1') },
  grave: { w: shapes('dn .12 fr .12 in .1'), bl: 0.7 },
  sheepish: { w: shapes('in .2 sm .1'), av: 0.3, chin: 0.05 },
  dry: { w: shapes('lid .06 prR .1'), k: 0.85 },
  tired: { w: shapes('lid .15 fr .08'), bl: 0.8, chin: 0.04 },
  cold: { w: shapes('sq .15 pr .15'), av: -0.1, bl: 0.6, beat: 'd' },
  show: { w: shapes('up .2 sm .15'), k: 1.2 },
  scorn: { w: shapes('snL .2 lipL .12 dimL .2'), chin: -0.04 },
  fret: { w: shapes('in .2'), bl: 1.3, beat: 'i' },
};

// How a listener takes what is said: [mood worn, reactions that may follow].
export const ANSWERS = {
  calm: ['calm', ['nod', 'nod', 'brow']],
  warm: ['warm', ['nod', 'smile', 'tilt']],
  joy: ['amused', ['laugh', 'smile', 'nod']],
  wry: ['wry', ['smile', 'brow', 'nod']],
  smug: ['cold', ['brow', 'eyeroll', 'scoff']],
  awe: ['curious', ['brow', 'gasp']],
  firm: ['tense', ['nod', 'frown']],
  cold: ['cold', ['frown', 'glance']],
  anger: ['tense', ['recoil', 'frown', 'wince']],
  fear: ['anxious', ['frown', 'brow', 'glance']],
  sad: ['sad', ['tilt', 'nod', 'sigh']],
  pain: ['anxious', ['wince', 'frown']],
  disgust: ['disgust', ['wince', 'recoil']],
};

// The cast's own habits: strength of expression, favoured side, and what lingers on the face at rest.
export const HABITS = {
  renton: { k: 0.9, side: -1, rest: 'lid .06 upL .06 smL .04', av: 0.1 },
  spud: { k: 1.15, side: 1, rest: 'in .15 sm .08', av: 0.1, bl: 1.2 },
  sickboy: { k: 1.05, side: 1, rest: 'smL .12 upR .12 chin .05', av: -0.05, chin: -0.03 },
  begbie: { k: 1.15, side: -1, rest: 'dn .25 sq .12 pr .15', av: -0.15, bl: 0.6, chin: 0.04, hard: true },
  tommy: { k: 1.05, side: 1, rest: 'sm .1 in .06' },
  swanney: { k: 1.1, side: -1, rest: 'smL .12 lid .08' },
  allison: { k: 0.95, side: 1, rest: 'lid .08 in .08' },
  mikey: { k: 1.1, side: 1, rest: 'sq .1 smL .08' },
  lizzy: { k: 1.1, side: -1, rest: 'dn .08' },
  mum: { k: 1.05, side: 1, rest: 'in .12' },
  dad: { k: 0.9, side: -1, rest: 'dn .12 pr .1' },
};
for (const h of Object.values(HABITS)) h.w = shapes(h.rest);
