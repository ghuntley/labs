// Who speaks with which body, and how each body is dressed.
import { ARMIES } from './battle.js';

export const BODY = { think: 'ender', vthink: 'val', old: 'mazer' };
export const bodyOf = w => BODY[w] || w;
export const INNER = new Set(['think', 'vthink']);
export const isRadio = w => w === 'radio' || (w[0] === 'r' && w !== 'rose');

ARMIES.cmd = ['Command', 0x2c3a52, 0xc8b070, 0x80b0ff];
ARMIES.other = ['Other', 0x5a4a6a, 0x90b0c0, 0xa0c0ff];

// Script names for a body in a particular army's colours.
const DRESS = {
  launchy: ['enderkid', 'launch'], launchy2: ['bernard', 'launch'], launchy3: ['shen', 'launch'], launchy4: ['alai', 'launch'],
  endersal: ['enderkid', 'sal'], enderrat: ['enderkid', 'rat'], enderphx: ['ender', 'phoenix'], ender: ['ender', 'dragon'], endercmd: ['ender', 'cmd'],
  petra: ['petra', 'sal'], bonzo: ['bonzo', 'sal'], rose: ['rose', 'rat'], dink: ['dink', 'rat'], tom: ['tom', 'dragon'], bean: ['bean', 'dragon'],
  carby: ['carby', 'rabbit'], alai: ['alai', 'other'], shen: ['shen', 'other'], bernard: ['bernard', 'sal'],
  kid1: ['kid1', 'dragon'], kid2: ['kid2', 'sal'], kid3: ['kid3', 'sal'], kid4: ['kid4', 'other'],
  alaicmd: ['alai', 'cmd'], beancmd: ['bean', 'cmd'], petracmd: ['petra', 'cmd'], dinkcmd: ['dink', 'cmd'],
};
const SUIT = { ender: 'flashender', alai: 'flasha', carby: 'flasha', petra: 'flashc', shen: 'flashd', soup: 'flashd', fly: 'flashd', dink: 'flashb', bonzo: 'flashb', rose: 'flashb', tom: 'flashb', bean: 'flashb', bernard: 'flashb', kid: 'flashb' };
const SCALE = { bean: 0.8, alai: 0.95, shen: 0.95, bernard: 0.92, bonzo: 1.05, dink: 1.04, carby: 1.06 };

// Resolves a script model for a speaker into { body, army, scale, ... }.
export function dress(who, model, set) {
  if (model.startsWith('flash')) {
    const army = model.slice(5) || 'launch', body = SUIT[who] || 'soldier';
    return { body, army, scale: SCALE[who] || 1, suit: true };
  }
  if (set === 'schoolhall' && model.startsWith('kid')) return { body: model === 'kid1' ? 'pupil' : 'pupil2' };
  if (model === 'kid2' && who === 'shen') return { body: 'shen', army: 'other' };
  if (model === 'kid4' && who === 'alai') return { body: 'alai', army: 'other' };
  if (model === 'kid2' && who === 'bernard') return { body: 'bernard', army: 'sal', scale: 1.08 };
  if (model === 'launchy3' && who === 'kid') return { body: 'kid1', army: 'launch', scale: 0.9 };
  if (model === 'kid3' && who === 'mick') return { body: 'kid3', army: 'condor' };
  if (model === 'kid3' && who === 'kid' && set === 'gameroom') return { body: 'kid3', army: 'leopard' };
  const d = DRESS[model];
  const o = d ? { body: d[0], army: d[1] } : { body: model };
  if (o.body === 'giant') Object.assign(o, { scale: 7 });
  if (o.body === 'peter' && set === 'tower') Object.assign(o, { ghost: 0.55, aura: 0x80a0ff });
  if (o.body === 'val' && set === 'tower') Object.assign(o, { aura: 0xffe0a0, glow: 0.15 });
  if (o.body === 'val' && set === 'dock') o.scale = 1.1;
  if (who === 'bonzo' || who === 'officer' || who === 'pace') o.idle = 'fold';
  return o;
}
export const colorsOf = army => ARMIES[army] || ARMIES.launch;

export const HEIGHT = { enderhome: 1.18, enderkid: 1.2, ender: 1.38, enderciv: 1.38, flashender: 1.32, bean: 1.12, alai: 1.36, petra: 1.46, dink: 1.54, bonzo: 1.56, bernard: 1.3, shen: 1.3, rose: 1.5, tom: 1.42, carby: 1.52,
  kid1: 1.38, kid2: 1.48, kid3: 1.5, kid4: 1.44, flasha: 1.4, flashb: 1.48, flashc: 1.46, flashd: 1.4, soldier: 1.4, stilson: 1.28, pupil: 1.22, pupil2: 1.2, abra: 1.45, val: 1.4, peter: 1.52, mouse: 1.2, giant: 1.9,
  mom: 1.66, nurse: 1.66, teacher: 1.64, analyst: 1.68, vala: 1.68 };
export const RADIUS = { giant: 3 };
export const heightOf = (who, model, set) => { const d = dress(who, model, set); return (HEIGHT[d.body] || 1.78) * (d.scale || 1); };

// Subtitle colours.
export const TINT = {
  ender: '#ffb070', think: '#ffb070', andrew: '#ffb070', val: '#ff9aa8', vthink: '#ff9aa8', vala: '#ff9aa8', peter: '#c0a0ff', hegemon: '#c0a0ff',
  graff: '#b8c890', anderson: '#90b8d8', mazer: '#e0c890', old: '#e0c890', alai: '#70c0ff', bean: '#70f0c8', petra: '#ffc060', dink: '#b0b0ff', bonzo: '#ff8070',
  bernard: '#e0a0e0', shen: '#d8b0ff', tom: '#ff9080', queen: '#f0e8c0', giant: '#e0a060', game: '#a0e0a0', dap: '#a8c0a0', mom: '#a8d8a0', dad: '#d8c8a0',
};
for (const k of ['alai', 'bean', 'petra', 'dink', 'tom', 'shen']) TINT['r' + k] = TINT[k];

export const FACE = {
  warm: 'smile', joy: 'smile', joke: 'smile', tease: 'smile', awe: 'smile', hope: 'smile', proud: 'smile', sly: 'smile', smug: 'smile', wry: 'smile', triumph: 'smile',
  tender: 'worry', urgent: 'worry', fear: 'worry', dread: 'worry', sad: 'worry', grief: 'worry', weary: 'worry', whisper: 'worry', plead: 'worry', shy: 'worry', shock: 'worry', pain: 'worry', tense: 'worry',
  firm: 'frown', angry: 'frown', cross: 'frown', scorn: 'frown', bitter: 'frown', cold: 'frown', menace: 'frown', stern: 'frown', defy: 'frown', cmd: 'frown', shout: 'frown', grave: 'frown',
};

export const subtitle = l => l.t;

// Captions for sounds that matter to the story.
export const CAPTION = { zap: 'electric snap', bell: 'school bell', thud: 'thud', chime: 'chime', crash: 'crash', freeze: 'suits freezing', pop: 'pop', smash: 'glass shatters', boom: 'deep boom', deny: 'access denied', growl: 'low growl', alarm: 'alarm', hit: 'a blow', sting: 'sudden chill', slide: 'door slides open', shimmer: 'soft shimmer' };
