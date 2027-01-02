// Who is who. `body` names a packed figure; the rest dresses it.
const B = (body, o = {}) => ({ body, ...o });
export const CAST = {
  barry: B('barry'), barry2: B('barry2'), barryw: B('barryw'),
  helena: B('helena'), helena2: B('helena2'), helena3: B('helena3', { h: 0.96 }), helena4: B('helena4'), helena5: B('helena5'),
  helena6: B('helena4', { dye: '#6a5a7a', dye2: '#30343c' }), helena7: B('helena7', { wear: ['specs'] }),
  marie: B('helena', { dye: '#7a2a24', dye2: '#2a2c30', wear: ['cap'] }),
  slade: B('slade'), slade2: B('slade2'), slade3: B('slade3'),
  julia: B('julia'), julia2: B('julia2'), meg: B('meg', { h: 0.95 }), megan: B('megan'),
  dad: B('dad'), dad2: B('dad2'), dorothy: B('dorothy'), dorothy2: B('dorothy2', { hunch: 0.12 }), bmom: B('bmom', { h: 0.95, hunch: 0.08 }),
  ann: B('ann'), jee: B('jee'), gwen: B('gwen', { h: 1.12 }), joe: B('joe'), franny: B('franny'),
  raj: B('raj'), raj2: B('raj2'), sergei: B('sergei'), lenore: B('lenore'), rachel: B('rachel'), reed: B('reed', { hunch: 0.08 }),
  wilson: B('wilson'), vince: B('vince'), vince2: B('vince2'), tonya: B('tonya'), amor: B('amor', { hunch: 0.1 }), man: B('man'),
  shaw: B('shaw', { h: 1.04 }), timoney: B('timoney'), albert: B('albert', { wear: ['specs'] }), jessica: B('jessica'), alonzo: B('alonzo'),
  guest: B('guest'), guard: B('guard'), cop: B('cop'), oldman: B('oldman'), chief: B('chief'), soldier: B('soldier'), sec: B('sec'), tech: B('tech'),
  civ0: B('civ0'), civ1: B('civ1'), civ2: B('civ2'), civ3: B('civ3'), civ4: B('civ4'), civ5: B('civ5'),
};
export const CROWD = ['civ0', 'civ1', 'civ2', 'civ3', 'civ4', 'civ5'];
export const COLORS = {
  barry: '#e8c48a', helena: '#f09a6a', slade: '#e07a8a', stranger: '#c8a0b0', ann: '#a8c0e8', dad: '#c8b088', jee: '#b0d0a0', julia: '#e8a8a0',
  gwen: '#8ac8c0', joe: '#b8b8c8', raj: '#d8b8f0', sergei: '#a0b8d8', meg: '#70d8d8', megan: '#70d8d8', shaw: '#c0c8a0', comp: '#80c8ff',
  vince: '#c0a0a0', reed: '#c8c0a0', albert: '#b8c8e0', timoney: '#e0c0a0', dorothy: '#e8c8b0',
};
export const colorOf = w => COLORS[w] || '#c8ccd4';
