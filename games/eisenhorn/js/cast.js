// Who wears what. Pure data: the view turns a look into an Actor or a Beast.
import { hash, rng } from '../core/util.js';

const M = (body, coat, garb = [], o = {}) => ({ body, dye: { coat, legs: o.legs ?? shade(coat, 0.7), hair: o.hair, gloves: o.gloves, shirt: o.shirt, eyes: o.eyes, boots: o.boots }, garb, ...o });
function shade(c, k) { const f = s => Math.min(255, Math.round(((c >> s) & 255) * k)); return (f(16) << 16) | (f(8) << 8) | f(0); }

const DARK = 0x2a2018, GREY = 0x9a9894, WHITE = 0xd8d4cc, BLOND = 0xb89a60, RED = 0x8a3a18, BLACK = 0x15110e;
const inq = (body, coat, o = {}) => M(body, coat, [['coat', coat], ['inquisitor', o.plate ?? 0x8a8070], ...(o.more || [])], { weapon: 'sword', gun: 'bolter', glow: 0x66bbff, ...o });
const robed = (body, coat, o = {}) => M(body, coat, [['robe', coat], ...(o.more || [])], o);
const trooper = (body, coat, o = {}) => M(body, coat, [['carapace', o.plate ?? shade(coat, 1.2)], ...(o.more || [])], { weapon: 'rifle', gloves: 0x1a1a1a, ...o });
const noble = (body, coat, o = {}) => M(body, coat, [['coat', coat], ['epaulettes', o.sash ?? 0x7a1a1a], ...(o.more || [])], o);
const officer = (body, coat, o = {}) => noble(body, coat, { weapon: 'pistol', ...o, more: [['cap', coat], ...(o.more || [])] });
const lady = (body, coat, o = {}) => M(body, coat, [['gown', coat], ...(o.more || [])], { shirt: coat, ...o });
const marine = (coat, o = {}) => M('m7', coat, [['astartes', coat, o.glow ?? 0xff3020]], { scale: 1.35, bulk: 1.12, weapon: 'heavy', ...o });
const traitor = (coat, o = {}) => M('m7', coat, [['traitor', coat, o.glow ?? 0xff60ff]], { scale: 1.4, bulk: 1.1, weapon: 'greatsword', gun: 'bolter', glow: 0xff50d0, ...o });
const daemon = (o = {}) => M('m2', 0x2a1c1c, ['horns', ['host', o.robe ?? 0x4a1c18], ...(o.more || [])], { form: 'host', skin: 0xb09c94, hair: 0x201810, eyes: 0xffffff, eyeGlow: 1, float: 0.5, scale: 1.12, glow: 0xffc060, aura: [1, 0.75, 0.35, 0.4], moves: ['claw', 'cross'], ...o });

export const CAST = {
  // the retinue
  Fischig: trooper('m3', 0x1c1e24, { plate: 0x2c3038, hair: BLOND, weapon: 'heavy', scale: 1.08, bulk: 1.1, more: ['bandolier'] }),
  Aemos: robed('m4', 0x5a5040, { hair: WHITE, more: ['goggles'], hunch: 0.22, scale: 0.94 }),
  Bequin: M('f2', 0x1e2a36, [['coat', 0x22303e], ['scarf', 0x6a2a3a]], { hair: 0x3a2418, weapon: 'pistol' }),
  Betancore: M('m8', 0x7a1c32, [['coat', 0x801c36]], { legs: 0x1a1a1a, shirt: 0xd8d0c0, weapon: 'pistol', off: 'pistol', glow: 0xff6040 }),
  Medea: M('f5', 0x7a1c32, [['coat', 0x801c36]], { legs: 0x1a1a1a, hair: BLACK, weapon: 'pistol', off: 'pistol', glow: 0xff6040 }),
  Nayl: M('m5', 0x2a2420, ['bandolier', ['pauldrons', 0x5a5048]], { gloves: 0x151515, weapon: 'rifle', scale: 1.1, bulk: 1.18 }),
  Ravenor: inq('m2', 0x2a3440, { hair: DARK, weapon: 'sabre' }),
  Kara: M('f1', 0x6a2018, ['bandolier'], { hair: RED, legs: 0x2a1a14, weapon: 'knife', gun: 'pistol', scale: 0.96 }),
  Eleena: M('f3', 0x3a4048, [['coat', 0x3a4048]], { hair: 0x6a4a30, weapon: 'pistol' }),
  Crezia: M('f4', 0x3c4a40, [['coat', 0x4a5a4c]], { hair: 0x5a3a28, shirt: 0xc8c0b0 }),
  Inshabel: M('m2', 0x4a4034, [['coat', 0x4a4034], ['inquisitor', 0x707070]], { hair: 0x6a5030, weapon: 'pistol' }),
  Vibben: M('f1', 0x30282a, ['bandolier'], { hair: 0x2a1a14, weapon: 'pistol' }),
  Lowink: robed('m5', 0x2e4a34, { more: [['hood', 0x2e4a34]], hunch: 0.1 }),
  Arianrhod: M('f2', 0x3a2418, [['cape', 0x5a4030], ['scarf', 0x8a2020]], { hair: 0xb8b8b8, scale: 1.15, weapon: 'barbarisater', carry: true }),
  Husmaan: M('m7', 0x4a3a28, ['mantle', 'bandolier'], { weapon: 'rifle' }),
  Haar: trooper('m3', 0x3a4030),
  Begundi: M('m7', 0x5a4030, [['coat', 0x5a4030]], { weapon: 'pistol', off: 'pistol' }),
  Kircher: M('m3', 0x2a2a2a, [['coat', 0x2a2a2a]], { hair: DARK, weapon: 'pistol' }),
  Jarat: lady('f3', 0x3a3038, { hair: GREY }),
  Qus: trooper('m7', 0x3a342c),
  Sastre: trooper('m8', 0x2c2c30, { weapon: 'rifle' }),
  Psullus: robed('m4', 0x3a3a44),
  Gustine: trooper('m2', 0x3a3a30, { more: [['helmet', 0x4a4a40]] }),
  // peers and rivals
  Maxilla: noble('m4', 0x4a1a5a, { sash: 0xc8a040, hair: WHITE, more: [['cape', 0x2a0e34]], weapon: 'pistol' }),
  Voke: robed('m4', 0x1e1c1c, { more: [['inquisitor', 0x6a6050], ['cape', 0x3a0e0e]], hunch: 0.25, scale: 0.9, weapon: 'staff' }),
  Heldane: M('m5', 0x2a2626, [['carapace', 0x3a3434], ['pauldrons', 0x6a6060]], { weapon: 'club', gun: 'pistol', scale: 1.14, bulk: 1.15 }),
  Endor: inq('m1', 0x3a2a20, { hair: 0x6a4a2a, plate: 0xa08a60 }),
  Rorken: robed('m4', 0x5a1010, { more: [['inquisitor', 0xc0a060], 'halo', ['cape', 0x1a1414]], weapon: 'staff' }),
  Osma: M('m5', 0x3a3a40, [['warplate', 0x6a6a70], 'halo', ['cape', 0x6a1010]], { weapon: 'hammer', gun: 'bolter', glow: 0xffb040, scale: 1.15, bulk: 1.12 }),
  Molitor: robed('m2', 0x8a7a20, { more: [['inquisitor', 0x8a8a90], ['cape', 0x2a2a10]], hair: BLACK, weapon: 'pistol' }),
  Schongard: inq('m5', 0x1a1a1a, { more: [['visorhelm', 0x2a2a2a, 0xff3020]] }),
  Lyko: inq('m7', 0x4a3a2a, { more: ['bandolier'], weapon: 'heavy' }),
  Neve: inq('f4', 0x2a3028, { hair: GREY, more: [['cape', 0x1e241c]] }),
  Grumman: inq('m3', 0x3a4034, { hair: BLOND }),
  Ricci: inq('m5', 0x5a1414, { more: [['visorhelm', 0x8a7a60, 0xffb040]] }),
  Roban: inq('m1', 0x30303a),
  Lucius: trooper('m4', 0x1c1e24, { plate: 0x2c3038, weapon: 'pistol' }),
  Verveuk: inq('m2', 0x6a6458, { hair: BLOND, plate: 0xc0b080 }),
  Rassi: inq('m4', 0x2e3a4a),
  Koth: inq('m5', 0x404040),
  Menderef: inq('m3', 0x5a2a1a, { hair: RED }),
  Hapshant: inq('m4', 0x2a2a2a, { more: [['cape', 0x202020]] }),
  Lugenbrau: robed('m1', 0x3a3028, { more: [['inquisitor', 0x8a8070]], weapon: 'hammer', gun: 'bolter', glow: 0x80c0ff }),
  Thysser: inq('m3', 0x2a2a30, { weapon: 'sword' }),
  Maneesha: M('f2', 0x1a2a5a, [], { skin: 0x6080e0, hair: 0x2040a0, weapon: 'sword' }),
  Veteran: trooper('m7', 0x4a4a40, { weapon: 'heavy' }),
  Moyag: robed('m5', 0x2a2020, { more: [['inquisitor', 0x707070]] }),
  Riggre: trooper('m3', 0x2a2a2a),
  // soldiers and officials
  Madorthene: officer('m1', 0x1a2440, { sash: 0xc8c8c8, hair: DARK }),
  Jeruss: trooper('m3', 0x4a5038, { more: [['helmet', 0x4a5038]] }),
  Twane: trooper('m2', 0x4a5038, { more: [['helmet', 0x4a5038]] }),
  Rinton: officer('m2', 0x4a5038, { hair: 0x6a4a2a }),
  Echbar: trooper('m3', 0x4a4a38, { plate: 0x5a5a40, more: [['visorhelm', 0x5a5a40, 0x80ff80]] }),
  Guilar: marine(0x1c1c1e, { weapon: 'sword', gun: 'bolter', glow: 0x80ff80 }),
  Cynewolf: marine(0x1c1c1e, { weapon: 'greatsword', gun: 'bolter', glow: 0xff3020 }),
  Brytnoth: marine(0x1e3a7a, { weapon: 'staff', scale: 1.35 }),
  Kurvel: marine(0xd8d8d0, { glow: 0x4080ff }),
  Marine: marine(0x8a8e96, { weapon: 'greatsword', gun: 'bolter', glow: 0x60c0ff }),
  Boarder: trooper('m6', 0x2a3040, { more: [['visorhelm', 0x2a3040]] }),
  Wrex: officer('f4', 0x20242c, { sash: 0x8a2020 }),
  Hansaard: M('m4', 0x3a3a3a, [['coat', 0x3a3a3a]]),
  Carpel: robed('m4', 0x6a5a40, { more: ['mantle'] }),
  Custodian: robed('m5', 0x8a8070, { more: [['hood', 0x8a8070]] }),
  Maypell: noble('m2', 0x2a4a6a, { hair: BLOND, more: ['mantle'] }),
  Tutrone: M('f4', 0xb0b0a8, [['coat', 0xb8b8b0], 'augmetic'], { hair: GREY }),
  Antribus: M('m4', 0xb0b0a8, [['coat', 0xb8b8b0], 'goggles']),
  Ibbet: officer('m4', 0x4a4a38),
  Suko: officer('m4', 0x2a3a5a),
  Gabon: M('m3', 0x3a3430, [['coat', 0x3a3430]], { weapon: 'pistol' }),
  Provost: robed('m4', 0xc8c0a8, { more: ['mitre'] }),
  Dronicus: robed('m4', 0x4a4038, { hunch: 0.2 }),
  // Glaw and company
  Oberon: noble('m4', 0x1e3a2a, { sash: 0xc0a040, more: [['cape', 0x142a1e]] }),
  Urisel: noble('m7', 0x2a4a30, { sash: 0xc0a040, bulk: 1.3, scale: 1.05, weapon: 'sabre', gun: 'pistol' }),
  Fabrina: lady('f1', 0x1e5a3a, { more: ['crown'] }),
  Locke: M('m5', 0x1a1a1a, [['coat', 0x1a1a1a], 'augmetic'], { weapon: 'knife', gun: 'pistol', scale: 1.1, bulk: 1.1 }),
  Dazzo: robed('m4', 0x5a4a20, { more: ['mitre', ['cape', 0x3a2a10]] }),
  Malahite: M('m4', 0x6a5a40, [['coat', 0x6a5a40], 'goggles']),
  Kowitz: noble('m7', 0x5a3a5a, { bulk: 1.2, weapon: 'pistol' }),
  Macheles: M('m2', 0x4a5a6a, [['coat', 0x4a5a6a]], { hair: DARK }),
  Tanokbrey: M('m7', 0x4a3a2a, ['bandolier']),
  Crotes: M('m3', 0x5a5048, [], { hair: DARK }),
  Bonz: M('m7', 0x4a4440, ['bandolier'], { hair: DARK }),
  Rhizor: M('m7', 0x6a5a44, [['scarf', 0x8a7a60], 'mantle']),
  Mandragore: traitor(0x6a2a6e, { scale: 1.55 }),
  Acolyte: robed('m5', 0x8a7a20, { more: [['hood', 0x8a7a20]] }),
  // others
  Cherubael: daemon(),
  Glaw: M('m1', 0x888888, ['khanjar'], { form: 'gild', skin: 0xd8a850, eyes: 0x60ff90, eyeGlow: 0.6, scale: 1.35, bulk: 1.1, weapon: 'greatsword', glow: 0x60ff90, carry: true }),
  Quixos: M('m4', 0x2a1a2a, [['quixos', 0x4a4048]], { weapon: 'greatsword', glow: 0xff3050, scale: 1.15, bulk: 1.05, form: 'stone', skin: 0x5e5c60, bald: true, eyes: 0xff2010, eyeGlow: 1, aura: [0.8, 0.15, 0.5, 0.25] }),
  Prophaniti: daemon({ body: 'm1', hair: WHITE, robe: 0x24402e, skin: 0xb4c4b8, more: ['bighorns', 'spikes'], aura: [0.5, 0.9, 0.6, 0.35], glow: 0x80ffa0 }),
  Bure: robed('m5', 0x7a1410, { more: [['hood', 0x7a1410], 'magos', 'goggles'], scale: 1.15, weapon: 'staff' }),
  Stalker: M('m6', 0x7a1410, [['carapace', 0x6a6a6a], ['visorhelm', 0x6a6a6a, 0x40c0ff], 'servitor'], { weapon: 'heavy' }),
  Ungish: robed('f4', 0x3a4a3a, { hair: GREY, more: ['augmetic'], hunch: 0.15 }),
  Cielo: robed('m4', 0x2e4a34, { more: [['hood', 0x2e4a34]] }),
  Kenzer: robed('m4', 0x4a4438, { more: ['goggles'] }),
  Lund: M('f4', 0x4a4a38, ['bandolier'], { hair: 0x5a4030, weapon: 'rifle' }),
  Traves: M('m4', 0x4a4a38, ['bandolier']),
  Spake: trooper('m7', 0x4a4a38),
  Phant: M('m7', 0x5a4a3a, ['mask', 'spikes'], { bulk: 1.35, scale: 1.1, skin: 0xa0a090 }),
  Fybes: M('m3', 0xc06020, ['augmetic'], { hair: DARK }),
  Kaleil: M('m7', 0x5a4a30, ['bandolier', 'mask']),
  Bandelbi: M('m4', 0x6a5a30, [['helmet', 0xa08020]]),
  Freyl: lady('f4', 0x1a1a1e, { hair: GREY }),
  Bakunin: M('m4', 0x4a4034, [['coat', 0x4a4034], 'goggles']),
  Pridde: M('m4', 0x5a4a38, [['scarf', 0x6a5a44]], { hair: DARK }),
  Tarl: trooper('m3', 0x8a7a50, { plate: 0xa08a50 }),
  Tarray: lady('f2', 0x1a4a3a, { hair: BLACK, eyes: 0x40ff90, eyeGlow: 0.6 }),
  Farseer: robed('m2', 0x2a3a6a, { more: [['eldar', 0xc0a040], ['cape', 0x1a2448]], scale: 1.15, bulk: 0.9, weapon: 'staff' }),
};

const CIV = [0x4a4038, 0x3a4048, 0x5a4a3a, 0x40383e, 0x38443c, 0x5a5048];
export function extra(seed, env = '') {
  const R = rng(seed), f = R.chance(0.4), body = f ? R.pick(['f1', 'f2', 'f3', 'f4', 'f5']) : R.pick(['m1', 'm2', 'm3', 'm4', 'm5', 'm7', 'm8']);
  const c = R.pick(CIV), hair = R.pick([DARK, BLACK, 0x6a4a2a, BLOND, GREY]);
  if (env === 'cathedral') return robed(body, R.pick([0x5a4a3a, 0x6a1a1a, 0x8a8070]), { hair, more: R.chance(0.5) ? [['hood', 0x5a4a3a]] : [] });
  if (env === 'ship' || env === 'battle') return trooper(body, 0x2a3040, { hair });
  if (env === 'manor' || env === 'study') return f ? lady(body, R.pick([0x5a1a2a, 0x1a3a5a, 0x3a2a4a]), { hair }) : noble(body, c, { hair });
  if (env === 'industry' || env === 'cavern') return M(body, R.pick([0x6a4a2a, 0x4a4a40]), R.chance(0.5) ? [['helmet', 0x8a7020]] : ['bandolier'], { hair });
  if (env === 'ice') return M(body, c, [['coat', c], 'mantle'], { hair });
  return M(body, c, R.chance(0.5) ? [['coat', c]] : [], { hair });
}

// The dead found while investigating.
export function fallenLook(c, ctx = {}, k = 0) {
  const body = ['m2', 'm5', 'm7'][k % 3];
  if (/custodian/i.test(c.t)) return M(body, 0x7a7060, [['scarf', 0x8a7a50]], { hair: DARK });
  if (/mariner/i.test(c.t)) return M(body, 0x2a3444, [], { hair: DARK });
  if (/Kircher/i.test(c.d)) return M(body, 0x2a2a2a, ['bandolier'], { hair: DARK });
  if (/fallen/i.test(c.t)) return trooper(body, 0x4a4a38, { weapon: undefined, more: [['helmet', 0x4a4a38]] });
  return M(body, 0x4a4038, [], { hair: DARK });
}

// era: 0 Xenos, 1 Malleus, 2 Hereticus
export function eisenhorn(ctx = {}) {
  const era = ctx.era || 0, g = ctx.gifts || {};
  const look = { body: 'm1', hero: true, dye: { coat: 0x1a1816, legs: 0x151515, gloves: 0x111111, shirt: 0x2a2622, hair: era === 0 ? 0x2a2018 : era === 1 ? 0x5a5652 : 0x8a8680 },
    garb: ['greatcoat', ['inquisitor', 0x6a5a40]], weapon: g.staff ? 'barbarisater' : 'sword', gun: 'bolter', glow: 0x66bbff, scale: 1.04 };
  if (ctx.env === 'ice' || ctx.env === 'mountain' || era > 0) look.garb.push('mantle');
  if (g.staff) look.off = 'staff';
  if (ctx.limp) look.garb.push('braces');
  if ((ctx.rad || 0) > 62) { look.dye.eyes = 0xc080ff; look.eyeGlow = 0.5; look.glow = 0xc080ff; }
  else if ((ctx.rad ?? 50) < 20 && era > 0) look.garb.push('halo');
  return look;
}

export function lookFor(name, ctx = {}) {
  if (!name || name === 'Eisenhorn') return eisenhorn(ctx);
  if (name === 'Ravenor' && (ctx.era || 0) >= 2) return { beast: 'forcechair', glow: 0x60c0ff };
  if (name === 'Pontius') return { prop: 'casket', glow: 0xc080ff };
  if (name === 'Cherubael' && ctx.gifts?.daemon) return daemon({ robe: 0x3a2a24, more: [['chains', 0xffffff, 0xffc060]] });
  if (name === 'Heldane' && (ctx.era || 0) >= 1) return { ...CAST.Heldane, garb: [...CAST.Heldane.garb, ['inquisitor', 0x6a6060], 'augmetic'] };
  if (name === 'Fischig' && (ctx.era || 0) >= 1) return { ...CAST.Fischig, garb: [...CAST.Fischig.garb, 'augmetic'], dye: { ...CAST.Fischig.dye, hair: GREY } };
  if (CAST[name]) return ctx.hero ? { ...CAST[name], hero: true, gun: CAST[name].gun || 'pistol' } : CAST[name];
  return extra(name, ctx.env);
}

// Livery of hostile troops by chapter.
function livery(id = '') {
  if (/^x(0[78])/.test(id)) return [0x2a3040, 0xff4020];
  if (/^x1[0-5]/.test(id)) return [0x2a4a30, 0xffc040];
  if (/^x/.test(id)) return [0x222226, 0xff3020];
  if (/^h0[89]|^h1/.test(id)) return [0x8a7440, 0xffd060];
  if (/^h0/.test(id)) return [0x5a1a14, 0xff5020];
  if (/^h/.test(id)) return [0x3a3a40, 0x60ff90];
  if (/^m/.test(id)) return [0x3a2a44, 0xc060ff];
  return [0x4a4034, 0xff4020];
}

export function foeLook(kind, ctx = {}, v = 0) {
  const R = rng(hash((ctx.id || '') + kind) + (v % 3)), [liv, eye] = livery(ctx.id);
  const body = R.pick(['m2', 'm3', 'm5', 'm6', 'm7', 'm8']);
  switch (kind) {
    case 'thug': return M(body, R.pick([0x3a2e26, 0x2e2e30, 0x4a3a2a]), R.chance(0.5) ? ['bandolier'] : ['mask'], { weapon: R.pick(['club', 'axe', 'knife']), hair: DARK });
    case 'cultist': { const c = /^m0[12]/.test(ctx.id) ? 0x1a1a1e : /^m2/.test(ctx.id) ? 0x4a1a4a : 0x5a1414; return robed(R.chance(0.3) ? 'f2' : body, c, { more: [['hood', c]], weapon: 'knife' }); }
    case 'gunman': return M(body, R.pick([0x3a3028, 0x2a2e34]), ['bandolier'], { weapon: R.pick(['pistol', 'rifle']), hair: DARK });
    case 'soldier': return trooper(body, shade(liv, 0.8), { plate: liv, more: [[/^h(0[89]|1)/.test(ctx.id) || R.chance(0.6) ? 'visorhelm' : 'helmet', liv, eye]] });
    case 'veteran': return trooper(R.pick(['m4', 'm7', 'm3']), 0x4a4a38, { more: ['bandolier'], hair: GREY });
    case 'sniper': return M(body, 0x3a3a30, [['hood', 0x3a3a30], ['cape', 0x3a3a30]], { weapon: 'rifle' });
    case 'heavy': return trooper('m6', liv, { plate: liv, more: [['visorhelm', liv, eye], ['pauldrons', 0x555555]], weapon: 'heavy', scale: 1.12, bulk: 1.2 });
    case 'brute': return M('m7', 0x3a2a24, [['pauldrons', 0x5a5048], 'bandolier'], { weapon: 'hammer', glow: 0xff6020, scale: 1.25, bulk: 1.3, moves: ['chop', 'cut3'] });
    case 'psyker': return robed(R.pick(['m5', 'f2', 'm2']), 0x2a1a3a, { more: [['hood', 0x2a1a3a]], eyes: 0xc080ff, eyeGlow: 1, aura: [0.6, 0.3, 1, 0.25], guard: 'castHold' });
    case 'servitor': return M('m5', 0x4a4a48, ['servitor', 'augmetic', ['carapace', 0x6a6a66]], { skin: 0xc8c0c0, scale: 1.15, bulk: 1.25, moves: ['heavy', 'cross'], gait: 'zwalk' });
    case 'mutant': return M(R.pick(['m5', 'm7']), 0x3a3428, ['spikes', R.pick(['horns', 'bighorns'])], { skin: R.pick([0x90a070, 0xa080a0, 0xc09080]), bulk: 1.2, hunch: 0.3, moves: ['claw'], guard: 'zidle' });
    case 'assassin': return M(R.chance(0.5) ? 'f2' : 'm2', 0x141418, [['hood', 0x141418], ['scarf', 0x5a0e0e]], { weapon: 'knife', gloves: 0x111111 });
    case 'flagellant': return M('m5', 0x8a6a5a, [['visorhelm', 0x8a7a60, 0xff2010], 'servitor'], { legs: 0x3a2a20, weapon: 'knife', off: 'knife', scale: 1.1, bulk: 1.15, moves: ['claw', 'cut1', 'cut2'] });
    case 'zombie': return M(body, 0x4a463e, [], { skin: 0x90a088, idle: 'zidle', gait: 'zwalk', guard: 'zidle', moves: ['claw'], eyes: 0x80ff60, eyeGlow: 0.6 });
    case 'ghost': return M(R.pick(['m1', 'f3', 'm4']), 0x8a7a60, [['coat', 0x8a7a60]], { ghost: true, aura: [0.9, 0.7, 0.4, 0.5], moves: ['claw'], float: 0.15 });
    case 'beast': return { beast: 'hound', scale: 1.3 };
    case 'carnodon': return { beast: 'carnodon', scale: 1.1 };
    case 'spawn': return { beast: 'spawn', scale: 1.2, aura: [0.7, 0.2, 0.8, 0.2] };
    case 'xeno': return { beast: 'saruthi' };
    case 'drone': return { beast: 'drone', tint: 0x6a6a70, glow: 0xff3020, scale: 1.2 };
    case 'marine': return traitor(0x6a2a6e);
    case 'daemon': return daemon();
  }
  return M(body, 0x333333, [], { weapon: 'club' });
}

const BOSS = {
  'Kharnagar\'s master': () => CAST.Quixos,
  'Murdin Eyclone': () => robed('m5', 0x2a2a34, { more: [['cape', 0x4a1a4a]], eyes: 0x80c0ff, eyeGlow: 1, aura: [0.4, 0.6, 1, 0.3], guard: 'castHold' }),
  'Captain Terronce': () => officer('m3', 0x2a4a30, { more: [['carapace', 0x3a5a40]], weapon: 'rifle' }),
  'Urisel Glaw': () => CAST.Urisel,
  'Captain Estrum': () => officer('m4', 0x1a2440, { more: [['cape', 0x1a2440]] }),
  'Mandragore Carrion': () => CAST.Mandragore,
  'Emperor\'s Children champion': () => traitor(0x7a3478, { scale: 1.5 }),
  'Gorgone Locke': () => ({ ...CAST.Locke, scale: 1.15, weapon: 'sword' }),
  'Konrad Molitor': () => CAST.Molitor,
  'Omin Lund': () => CAST.Lund,
  'Beldame Sadia': () => ({ ...robed('f4', 0x1a1418, { hair: WHITE, more: [['hood', 0x1a1418]], eyes: 0xff3020, eyeGlow: 1, scale: 1.1 }), attach: 'spiderlegs', lift: 0.2 }),
  Pye: () => M('m2', 0x141418, [['hood', 0x141418]], { weapon: 'knife' }),
  'Reanimated aurochothere': () => ({ beast: 'auroch', scale: 1.2, aura: [0.3, 1, 0.3, 0.2] }),
  'Storm psyker': () => robed('m5', 0x3a3a44, { eyes: 0x80c0ff, eyeGlow: 1, aura: [0.4, 0.7, 1, 0.5], float: 0.4, glow: 0x80c0ff }),
  'Cargo servitor': () => M('arm', 0x8a6a20, ['servitor', ['warplate', 0x8a6a20]], { scale: 1.5, bulk: 1.3, moves: ['heavy', 'cross'], aura: [0.3, 1, 0.4, 0.25] }),
  'Scaled hulk': () => M('m5', 0x3a4a2a, ['spikes', 'bighorns'], { skin: 0x70a060, scale: 1.35, bulk: 1.35, moves: ['claw', 'heavy'] }),
  'Inquisitor Frontalle': () => inq('m7', 0x5a1a1a, { weapon: 'bolter', more: [['cape', 0x1a1a1a]] }),
  'Leonid Osma': () => CAST.Osma,
  'Pontius Glaw': () => ({ ...CAST.Glaw, scale: 1.5 }),
  'Clansire Etrik': () => trooper('m3', 0x8a7440, { plate: 0xb09050, more: [['cape', 0x6a1a14], ['pauldrons', 0xc0a060]], weapon: 'sabre', scale: 1.12, bulk: 1.15 }),
  'Kara Swole': () => CAST.Kara,
  Medea: () => ({ ...CAST.Medea, weapon: 'sabre' }),
  'The green bottle': () => ({ beast: 'bottle', scale: 1.3, aura: [0.3, 1, 0.4, 0.3] }),
  'Cruor Vult': () => ({ beast: 'chaostitan', scale: 0.6 }),
  'Cherubael unbound': () => ({ beast: 'star', scale: 1.2 }),
  'Silver worm': () => ({ beast: 'worm', scale: 2 }),
  'Warp horror': () => ({ beast: 'horror', scale: 1.4, aura: [0.8, 0.3, 1, 0.25] }),
};

export function bossLook(name, arch, ctx = {}) {
  if (BOSS[name]) return BOSS[name]();
  if (/Tantalid/.test(name)) return M('m5', 0x6a1010, [['warplate', 0x8a1a14], 'halo', ['cape', 0x1a1414]], { weapon: 'hammer', glow: 0xffa040, scale: 1.25, bulk: 1.2, moves: ['chop', 'cut3', 'cut1'] });
  if (CAST[name]) return CAST[name];
  if (arch === 'horror') return { beast: 'horror', scale: 1.3, aura: [0.8, 0.3, 1, 0.25] };
  if (arch === 'relic') return { beast: 'bottle' };
  if (arch === 'titan') return { beast: 'chaostitan', scale: 0.6 };
  if (arch === 'star') return { beast: 'star' };
  if (arch === 'worm') return { beast: 'worm', scale: 2 };
  if (arch === 'spider') return BOSS['Beldame Sadia']();
  if (arch === 'quixos') return CAST.Quixos;
  if (arch === 'glaw') return CAST.Glaw;
  const l = { ...foeLook(arch === 'duelist' ? 'assassin' : arch, ctx, 1) };
  if (!l.beast) { l.scale = (l.scale || 1) * 1.12; if (!l.garb.some(g => g[0] === 'cape') && arch !== 'marine' && arch !== 'daemon') l.garb = [...l.garb, ['cape', 0x4a1010]]; }
  return l;
}

// Other inquisitors in the Conclave.
export function peerLook(seat, rad = 30) {
  const cols = [0x5a1a1a, 0x1e3a5a, 0x2a4a30, 0x5a4a20, 0x4a2a5a, 0x5a5a5a];
  const c = cols[seat % cols.length], body = ['m3', 'f2', 'm8', 'f1', 'm7', 'f5'][seat % 6];
  return inq(body, c, { more: [['cape', shade(c, 0.6)], ...(rad > 62 ? ['horns'] : rad < 35 ? ['halo'] : [])], off: 'staff', glow: rad > 62 ? 0xc080ff : 0x66bbff, hair: DARK });
}
