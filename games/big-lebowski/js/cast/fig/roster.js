// Who wears what. Each person has a body and head from kit.bin, skin, hair and one outfit per costume.
// Outfit pieces are listed inside out as [garment, ...materials]; a material is 'preset:#colour[:#second]',
// 'preset/pattern:#c:#c2:#c3' or an object.

const flat = l => l.flatMap(p => (Array.isArray(p) && Array.isArray(p[0]) ? flat(p) : [p]));
const W = (...l) => flat(l).filter(Boolean).map(p => (typeof p === 'string' ? { g: p } : Array.isArray(p) ? { g: p[0], m: p.slice(1) } : p));
const BTN = 'plastic:#d8d0c0', DARKBTN = 'plastic:#1c1a18', BELT = ['leather:#3a2618', 'metal'];
const pants = (g, c) => [g, c, ...BELT];
const bowl = (a, b) => ['bowlshoes', `leather:${a}:${b}`, 'cotton:#c8c4b8'];

const shoe = (c = '#2a1e16', g = 'shoes', sock = '#2a2a2a') => [g, 'leather:' + c, 'cotton:' + sock];
const sneaker = (c = '#c8c4bc', g = 'sneakers') => [g, 'canvas:' + c, 'cotton:#d0ccc4'];
const suit = (c, shirt = '#d8dcd8', tie = '#6a1c1c', g = 'suit', t = 'suiting') => [g, `${t}:${c}`, `${t.split('/')[0]}:${c}`, 'shirt:' + shirt, tie.includes(':') ? tie : 'silk:' + tie, DARKBTN];
const jellies = ['sandals', { t: 'jelly', c: '#c8b898', ao: 0.4 }, { t: 'jelly', c: '#a89878', ao: 0.4 }];
const dShorts = ['d_shorts', 'cotton/plaid:#7a6a58:#4a3a30:#a89880'];
const dHoodie = W(jellies, dShorts, ['d_inner', 'jersey:#d6d2c8'], ['d_hoodie', 'fleece:#8e9084', 'rib:#80827a', 'cotton:#b8b4a8']);
const dFinal = W(jellies, ['d_shorts', 'cotton/madras:#8a8478:#5a6a78:#b0a890'], ['d_bowl', 'poly:#d6c070:#7a5a34', 'plastic:#6a4a2c', 'poly:#6a4a2c']);
const red = W(['bodysuit', 'lycra:#a01818'], ['cowl', 'lycra:#a01818'], ['ankleboots', 'leather:#8a1414']);
const cop = (shirt = 'unishirt', belt = 'dutybelt', legs = 'slacks') => W(shoe('#121212', 'oxfords', '#121212'), pants(legs, 'suiting:#1c2230'), [shirt, 'poly:#1e2434:#8a7a50', 'gold', 'gold'], [belt, 'leather:#141414', 'metal']);
const fshoe = (c = '#2a201c') => ['f_shoes', 'leather:' + c, 'nylon:#b89a88'];
const mk = (lip = '#8a3a3a', k = 0.5) => ({ lip, lipK: k, eye: '#1a1210', eyeK: 0.35 });
const NAVY = '#1e2434';

const PEOPLE = {
  // ------------------------------------------------------------ leads
  dude: { hero: 1, body: 'm_dude', head: 'dude', height: 1.84, skin: { tex: 'dude', muscle: 0.3, pores: 0.35 }, eyes: '#5a4a2c', hairColor: '#6a5034', hair: 'h_dude', strands: 'dude',
    beard: 'h_fullbeard', groom: { brow: -1, beardColor: '#705a44', browColor: '#5a4632' }, lid: 0, rest: { mellow: 0.4, smile: 0.1 }, temper: 'easy', narrow: 0.14, manner: { life: 0.9, avert: 1.2, blink: 0.85, listen: 1.2 }, aged: 0.35, lashes: 1.0,
    wear: {
      '': dHoodie,
      shades: { glasses: 'wayfarer', wear: dHoodie },
      robe: W(jellies, ['d_trunks', 'cotton:#6a645c'], ['d_tank', 'jersey:#d8d4c8'], ['d_robe', 'terry:#7e6668', 'terry:#725a5c']),
      bath: { fx: { wet: 0.6 }, wear: W(['d_trunks', 'terry:#d8d4c8']) },
      raglan: W(jellies, dShorts, ['d_raglan', 'jersey:#b8a888:#5a3e2a', 'rib:#5a3e2a']),
      jacket: W(jellies, dShorts, ['d_inner', 'jersey:#8a8a86'], ['d_field', 'canvas:#6e7058', DARKBTN]),
      yellow: { glasses: 'wayfarer', wear: W(jellies, dShorts, ['d_inner', 'jersey:#d6d2c8'], ['d_yellow', 'nylon:#b8942c:#8a6c20', 'metal']) },
      cardigan: { aged: 0.1, wear: W(jellies, ['d_shorts', 'cotton/madras:#8a8490:#5a5468:#b0a8a0'], ['d_inner', 'jersey:#6a4a5e'], ['d_cardigan', { t: 'chunky', c: '#ffffff', sh: 0.35 }, { t: 'chunky', c: '#c8b492', sh: 0.4 }]) },
      bowl: { aged: 0.05, wear: W(bowl('#d8d4cc', '#a01818'), ['d_onesie', 'cotton:#dcdad4', 'leather:#1c1c1c', 'metal']) },
      stripe: W(jellies, dShorts, ['d_shirt', 'cotton/awning:#a89878:#5a4a38:#6a6a48', BTN]),
      final: dFinal,
      ash: { fx: { ash: 0.45 }, wear: dFinal },
    } },
  walter: { hero: 1, body: 'm_walter', head: 'walter', height: 1.88, skin: { tex: 'walter', flush: 0.1, muscle: 0.4, pores: 0.35 }, eyes: '#4a3a28', hairColor: '#5a4634', hair: 'h_crew', strands: 'walter', beard: 'h_goatee',
    groom: { brow: -1 }, glasses: 'aviator', narrow: 0.14, manner: { life: 1.2, avert: 0.6, blink: 0.9, listen: 1.1 }, aged: 0.3, lashes: 1.0,
    wear: {
      '': W(bowl('#6a4a30', '#b8a888'), ['w_shorts', 'canvas:#8a7c5c'], ['w_polo', 'jersey:#1e2e26', DARKBTN], ['w_vest', 'canvas:#a89870', 'canvas:#9a8a64', 'gunmetal']),
      camo: W(['boots', 'leather:#1c1a18'], pants('w_camo', 'canvas/camo:#4a4a34:#2e3022:#5a4a34'), ['w_field', 'canvas/camo:#3e4230:#262a1e:#4e4030', DARKBTN]),
      suit: { aged: 0.1, wear: W(shoe('#3a2416', 'oxfords'), suit('#5a4634', '#d8d0c0', 'silk/diag:#7a5a2a:#4a2a1a:#a88a50', 'w_suit')) },
    } },
  donny: { hero: 1, body: 'm_slight', head: 'donny', height: 1.74, skin: { tex: 'm_fair2', age: 0.15 }, eyes: '#5a6a78', hairColor: '#5a3e2a', hair: 'h_feathered',
    groom: { brow: 4 }, rest: { browUp: 0.15 }, aged: 0.15, lashes: 1.1,
    wear: { '': W(bowl('#7a2a20', '#c8b8a0'), pants('n_slacks', 'cotton:#8a8478'), ['n_shirt', 'poly:#a84a30', 'plastic:#a84a30']) } },
  stranger: { hero: 1, body: 'm_lean', head: 'stranger', height: 1.9, skin: { tex: 'm_old', tint: '#ecd8c4', age: 0.6 }, eyes: '#5a6a70', hairColor: '#8a847c', hair: 'h_underhat',
    beard: 'h_walrus', groom: { brow: 6, tache: 1, beard: 0.2, beardColor: '#a8a298', browColor: '#7a746c' }, rest: { squint: 0.25 }, aged: 0.35,
    wear: { '': W(['boots', 'leather:#5a3a22'], ['s_jeans', 'denim:#3a4a64', 'leather:#4a2e1a', 'gold'], ['s_shirt', 'denim/vstripe:#5e7284:#54687a:#7a8c9c', BTN], ['bolo', 'leather:#2a1a10', 'metal'],
      ['s_vest', 'leather:#4e3224', 'suede:#5a3a28'], ['cowboy', 'felt:#cfc4aa', 'leather:#5a4030']) } },
  lebowski: { hero: 1, body: 'm_heavy', head: 'lebowski', height: 1.74, skin: { tex: 'm_old', age: 0.8, flush: 0.3 }, eyes: '#5a6a78', hairColor: '#d0ccc4', hair: 'h_silver',
    groom: { brow: 6, browColor: '#b8b4ac' }, glasses: 'wire', rest: { frown: 0.3 }, aged: 0.05,
    wear: {
      '': W(shoe('#141414', 'oxfords'), suit(NAVY, '#dcdcd8', 'silk/motif:#8a1c1c:#c8a050:#1c2a50', 'suit_h')),
      coat: W(shoe('#141414', 'oxfords'), pants('slacks_h', 'suiting:#2a2c30'), ['inner_h', 'knit:#2a2c34'], ['l_coat', 'heavywool:#8c8070', DARKBTN], ['scarf', 'knit:#3a3440'], ['fedora', 'felt:#3e342c', 'cotton:#1c1a18']),
      robe: W(shoe('#3a1418'), pants('slacks_h', 'suiting:#1c1c22'), ['l_shirt', 'shirt:#d8d4cc', BTN], ['l_smoking', 'velvet:#3a1a2c', 'satin:#1a1016']),
    } },
  brandt: { hero: 1, body: 'm_avg', head: 'brandt', height: 1.76, skin: { tex: 'm_fair', flush: 0.3 }, eyes: '#5a6a78', hairColor: '#a88858', hair: 'h_neat',
    groom: { brow: 4, browColor: '#8a6c44' }, glasses: 'big', rest: { smile: 0.3, browUp: 0.2 }, aged: 0.03,
    wear: { '': W(shoe('#1a1412', 'oxfords'), suit('#2c3038', '#dcdcd8', 'silk/motif:#7a2a24:#c8a060:#2a3a5a')) } },
  maude: { hero: 1, body: 'f_lean', head: 'maude', height: 1.7, skin: { tex: 'f_fair', tint: '#fbf0ec' }, eyes: '#4a6a70', hairColor: '#7a3a20', hair: 'h_maude', hairP: { rough: 0.45, shine: 1.0 },
    groom: { brow: 1, browColor: '#6a2e18' }, makeup: mk('#8a2a24', 0.7), lashes: 1.4, aged: 0.05,
    wear: {
      '': W(['f_ankle', 'leather:#1c1a18'], ['m_dress', 'wool:#2a2420'], ['m_coat', 'heavywool:#6e5c38', DARKBTN]),
      art: { aged: 0.3, wear: W(['f_ankle', 'leather:#3a3430'], ['m_work', 'canvas:#d8d4c8'], ['harness', 'nylon:#5a4a34', 'metal']) },
      robe: W(['f_flats', 'velvet:#4a4424'], ['m_robe', 'velvet:#5e5a2c', 'satin:#4a4622']),
      day: W(fshoe('#1c1a18'), ['m_dress', 'wool:#1e1e22'], ['m_coat', 'velvet:#2c4e2a', 'gold']),
      valkyrie: { aged: 0.02, wear: W(['f_boots', 'gold'], ['f_tights', 'lycra:#4a2a1c'], ['m_valkyrie', 'gold', 'leather:#5a2a18', 'satin:#7a1a1c:#c8a040'], ['m_cape', 'velvet:#8a1418'], ['horned', 'gold', 'metal', 'plastic:#e8e0cc']) },
      night: W(['f_flats', 'cotton:#4a4a50'], ['f_slacks', 'jersey:#4a4c54'], ['m_tee', 'jersey/stripe:#d8d4cc:#6a7a90:#d8d4cc']),
    } },
  bunny: { hero: 1, body: 'f_lean', head: 'bunny', height: 1.68, skin: { tex: 'f_fair', tint: '#f6e2d0' }, eyes: '#4a6a80', hairColor: '#b89458', hair: 'h_bunny',
    groom: { brow: 1, browColor: '#8a6a40' }, makeup: { ...mk('#c04a5a', 0.7), blush: 0.4 }, lashes: 1.5, rest: { smile: 0.3 }, aged: 0.02,
    wear: {
      '': { glasses: 'oval', glassesOn: false, wear: W(['f_sandals', 'leather:#e0e0d8', 'rubber:#c8c8c0'], ['b_swim', 'lycra/aloha:#78b83a:#e8d040:#2a7a3a'], ['b_sarong', 'silk/floral:#e0d8c0:#5a9a4a:#d89a30']) },
      dress: W(['f_sandals', 'leather:#c8a070', 'rubber:#a08050'], ['b_dress', 'cotton/floral:#e8dcc0:#d0604a:#5a8a4a'], ['sunhat', 'straw:#d8c498', 'cotton:#c04a3a']),
    } },
  uli: { hero: 1, body: 'm_lean', head: 'uli', height: 1.86, skin: { tex: 'm_fair2', tint: '#f4ecec' }, eyes: '#5a6a78', hairColor: '#a08a68', hair: 'h_uli', hairP: { rough: 0.5, shine: 0.8 },
    groom: { brow: 3, browColor: '#7a6a50', beard: 0.15 }, rest: { focus: 0.3 }, aged: 0.3,
    wear: {
      '': W(['boots', 'leather:#141414'], pants('slacks', 'leather:#1a1a1c'), ['inner', 'jersey:#1a1a1c'], ['longcoat', 'leather:#18181a', 'metal']),
      pool: { glasses: 'round', wear: W(['trunks', 'nylon:#1c2a4a'], ['openshirt_s', 'cotton:#c8c4b8']) },
      cable: W(shoe('#d0ccc4'), ['u_coverall', 'cotton:#dcdad4:#2a4a8a', 'leather:#2a2a2a', 'metal']),
      red: { hair: null, aged: 0.05, wear: red },
    } },
  kiefer: { body: 'm_slight', head: 'kiefer', height: 1.8, skin: { tex: 'm_fair', tint: '#f4ecec' }, eyes: '#5a6a60', hairColor: '#6a5038', hair: 'h_lank', glasses: 'horn', groom: { brow: 2, beard: 0.3 }, aged: 0.35,
    wear: { '': W(['boots', 'leather:#141414'], ['jeans', 'denim:#1e1e22'], ['inner', 'jersey/buffalo:#6a1c1c:#1a1a1a:#1a1a1a'], ['leather', 'leather:#1a1a1c']), red: { hair: null, glasses: null, aged: 0.05, wear: red } } },
  franz: { body: 'm_avg', head: 'franz', height: 1.84, skin: { tex: 'm_fair2', tint: '#f4ecec' }, eyes: '#4a5a60', hairColor: '#4a3a2c', hair: 'h_crop', groom: { brow: 2, beard: 0.3 }, aged: 0.35,
    wear: { '': W(['boots', 'leather:#141414'], pants('slacks', 'denim:#22222a'), ['sweater', 'knit/stripe:#2a2a2c:#4a4a40:#2a2a2c'], ['vest', 'leather:#1a1a1c']), red: { hair: null, aged: 0.05, wear: red } } },
  quintana: { hero: 1, body: 'm_lean', head: 'quintana', height: 1.8, skin: { tex: 'm_tan' }, eyes: '#2e1c12', hairColor: '#141010', hair: 'h_slick', hairP: { rough: 0.3, shine: 1.3 },
    beard: 'h_pencil', groom: { brow: 3, goatee: 0.5 }, rest: { smirk: 0.4 }, aged: 0.05,
    wear: {
      '': W(bowl('#1a1a1c', '#6a3a9a'), ['q_suit', 'poly:#6a3aa0:#5a2e8c', 'leather:#1a1a1c', 'metal'], ['glove', 'leather:#141414'], ['hairnet', 'nylon:#1c1816', 'cotton:#1c1816']),
      jacket: W(bowl('#1a1a1c', '#6a3a9a'), ['q_suit', 'poly:#6a3aa0:#5a2e8c', 'leather:#1a1a1c', 'metal'], ['q_jacket', 'nylon:#5e3490:#4a2874', 'metal'], ['hairnet', 'nylon:#1c1816', 'cotton:#1c1816']),
      blue: W(bowl('#1a2a5a', '#c8c8c8'), ['q_suit', 'poly:#2a4aa0:#1e3a84', 'leather:#1a1a1c', 'metal'], ['glove', 'leather:#141414'], ['hairnet', 'nylon:#1c1816', 'cotton:#1c1816']),
    } },
  treehorn: { hero: 1, body: 'm_avg', head: 'treehorn', height: 1.8, skin: { tex: 'm_mid', tint: '#e8c8a8', age: 0.4, oil: 0.3 }, eyes: '#4a5a60', hairColor: '#a8a098', hair: 'h_swept', hairP: { rough: 0.35, shine: 1.2 },
    groom: { brow: 0, browColor: '#6a6058' }, rest: { smirk: 0.3, smile: 0.2 }, aged: 0.02,
    wear: { '': W(shoe('#d8d4c8', 'oxfords', '#d8d4c8'), ['slacks', 'suiting:#dcd8cc', 'leather:#d0ccc0', 'gold'], ['t_shirt', 'silk:#b01c1c', 'gold'], ['chain', 'gold'], ['blazer', 'suiting:#dcd8cc', 'suiting:#dcd8cc', 'gold']) } },

  // ------------------------------------------------------------ supporting
  blond: { body: 'm_bulk', head: 'blond', height: 1.9, skin: { tex: 'm_fair', muscle: 1 }, eyes: '#5a6a78', hairColor: '#c0a060', hair: 'h_crop', groom: { brow: 2, browColor: '#8a7040' },
    wear: { '': W(sneaker('#3a3a3a'), pants('slacks', 'cotton:#6a6458'), ['shirt', 'cotton/aloha:#c0a8a0:#8a6a6a:#7a8070', BTN]) } },
  woo: { body: 'm_lean', head: 'woo', height: 1.78, skin: { tex: 'm_olive' }, eyes: '#24160e', hairColor: '#121010', hair: 'h_swept2', groom: { brow: 3 }, rest: { smirk: 0.3 },
    wear: { '': W(shoe('#141414'), ['jeans', 'denim:#2a3040'], ['inner', 'jersey:#6a6a70'], ['leather', 'leather:#3a2a20']) } },
  smokey: { body: 'm_slight', head: 'smokey', height: 1.82, skin: { tex: 'm_mid', age: 0.2 }, eyes: '#5a5a50', hairColor: '#6a645c', hair: 'h_smokey', hairP: { rough: 0.6, shine: 0.6 }, groom: { brow: 2, beard: 0.15 }, rest: { browSad: 0.3 },
    wear: { '': W(bowl('#2a2a2a', '#8a8a80'), pants('slacks', 'cotton:#4a4640'), ['bowlshirt', 'poly:#3a1c24:#8a8070', BTN, 'poly:#8a8070']) } },
  marty: { body: 'm_slight', head: 'marty', height: 1.7, skin: { tex: 'm_mid', age: 0.4 }, eyes: '#5a6a70', hairColor: '#6a5a4a', hair: 'h_balding', groom: { brow: 4 },
    wear: { '': W(sneaker(), pants('slacks', 'cotton:#7a7468'), ['tee', 'jersey:#5a74a8']),
      dance: W(['f_flats', 'cotton:#c8c0b0'], ['dance_pants', 'linen:#c8c0a8'], ['dance_top', 'linen:#d0c8b0'], ['garland', 'satin:#4a7a2a', 'satin:#6a8a30']) } },
  knox: { body: 'm_slight', head: 'knox', height: 1.8, skin: { tex: 'm_fair' }, eyes: '#5a6a78', hairColor: '#8a7458', hair: 'h_buzz', groom: { brow: 4, browColor: '#6a5a48' }, rest: { smirk: 0.4 },
    wear: { '': W(shoe('#141414'), pants('slacks', 'suiting:#2a2c28'), ['k_jacket', 'nylon:#2e3a2e:#b8b8a8']) } },
  dafino: { body: 'm_heavy', head: 'dafino', height: 1.7, skin: { tex: 'm_mid', age: 0.3 }, eyes: '#3a2a1c', hairColor: '#2a2420', hair: 'h_balding', groom: { brow: 2 },
    wear: { '': W(shoe('#2a1e16'), pants('slacks_h', 'suiting:#4a4a50'), ['dressshirt_h', 'shirt:#c8c4b8', BTN], ['tie_h', 'silk/diag:#7a6a3a:#4a3a2a:#a89870'], ['blazer_h', 'wool/tweed:#5a6274:#4a5060:#7a8090', 'wool:#5a6274', DARKBTN]) } },
  chief: { body: 'm_avg', head: 'chief', height: 1.82, skin: { tex: 'm_mid', age: 0.5, flush: 0.2 }, eyes: '#4a5a68', hairColor: '#8a847c', hair: 'h_receding', groom: { brow: 3 }, rest: { angry: 0.3 },
    wear: { '': W(shoe('#2a1e16', 'oxfords'), pants('slacks', 'suiting:#5a5040'), ['unishirt_s', 'cotton:#a8a08c:#5a5040', 'gold', 'gold'], ['dutybelt', 'leather:#3a2618', 'gold']) } },
  tony: { body: 'm_avg', head: 'tony', height: 1.76, skin: { tex: 'm_tan', age: 0.3 }, eyes: '#3a2a1c', hairColor: '#2a2420', hair: 'h_underhat', groom: { brow: 2 },
    wear: { '': W(shoe('#121212', 'oxfords'), suit('#1c1c20', '#dcdcd8', '#121212'), ['peaked', 'wool:#1c1c20', 'patent:#0e0e0e', 'patent:#0e0e0e', 'gold']) } },
  gary: { body: 'm_avg', head: 'gary', height: 1.78, skin: { tex: 'm_old', age: 0.4 }, eyes: '#5a5a50', hairColor: '#7a746c', hair: 'h_receding', groom: { brow: 0, tache: 0.8 }, beard: 'h_tache',
    wear: { '': W(shoe(), pants('slacks', 'suiting:#2a2a2e'), ['dressshirt', 'shirt:#c8c8c0', BTN], ['waistcoat', 'wool:#4a1c20', 'gold']) } },
  waitress: { body: 'f_heavy', head: 'waitress', height: 1.64, skin: { tex: 'f_mid', age: 0.4 }, eyes: '#5a6a70', hairColor: '#9a948c', hair: 'h_wavybob', groom: { brow: 7, browColor: '#6a6058' }, makeup: mk('#9a4a4a', 0.5),
    wear: { '': W(sneaker('#d8d8d4', 'f_sneakers'), ['f_dress', 'poly/floral:#c8a0a0:#e8d8d0:#8aa08a', 'cotton:#e0dcd4'], ['f_apron', 'cotton:#e0dcd4']) } },
  cop: { body: 'm_avg', head: 'cop', height: 1.8, skin: { tex: 'm_fair' }, eyes: '#5a6a78', hairColor: '#5a4030', hair: 'h_crop', groom: { brow: 0 }, wear: { '': cop() } },
  cop2: { body: 'm_heavy', head: 'cop2', height: 1.8, skin: { tex: 'm_mid', age: 0.5 }, eyes: '#4a4a40', hairColor: '#5a544e', hair: 'h_receding', beard: 'h_tache', groom: { brow: 2, tache: 0.8 }, wear: { '': cop('unishirt_h', 'dutybelt_h', 'slacks_h') } },
  lotcop: { body: 'm_avg', head: 'lotcop', height: 1.78, skin: { tex: 'm_tan', age: 0.2 }, eyes: '#2e1c12', hairColor: '#141010', hair: 'h_parted', groom: { brow: 2 }, rest: { smile: 0.3 }, wear: { '': cop('unishirt_s') } },
  pilar: { body: 'f_heavy', head: 'pilar', height: 1.58, skin: { tex: 'f_tan', age: 0.5 }, eyes: '#2a1a10', hairColor: '#1e1a18', hair: 'h_bun', groom: { brow: 4 },
    wear: { '': W(['f_flats', 'leather:#2a2420'], ['f_dress', 'knit:#5a6a84', 'knit:#5a6a84'], ['f_apron', 'cotton/floral:#c8c0b0:#6a5a7a:#7a8a6a']) } },
  neighbor: { body: 'm_heavy', head: 'neighbor', height: 1.8, skin: { tex: 'm_tan', age: 0.2, flush: 0.4 }, eyes: '#2e1c12', hairColor: '#1c1612', hair: 'h_crop', beard: 'h_goatee', groom: { brow: 2, goatee: 0.6 },
    wear: { '': W(shoe('#1a1412'), pants('slacks_h', 'suiting:#2a2a30'), ['dressshirt_h', 'shirt:#d8d8d4', BTN], ['tie_h', 'silk/diag:#8a7040:#5a4a2a:#a89060']) } },
  cabbie: { body: 'm_bulk', head: 'cabbie', height: 1.84, skin: { tex: 'm_dark2', age: 0.3 }, eyes: '#24160e', hairColor: '#100d0c', hair: 'h_coils', groom: { brow: 2, beard: 0.4 },
    wear: { '': W(shoe(), ['jeans', 'denim:#2e3a50'], ['inner', 'jersey:#8a8a84'], ['blouson', 'leather:#4a3020:#2a1c14', 'metal']) } },
  doctor: { body: 'm_avg', head: 'doctor', height: 1.78, skin: { tex: 'm_mid', age: 0.5 }, eyes: '#5a6a70', hairColor: '#8a8680', hair: 'h_parted', groom: { brow: 0 }, glasses: 'clear',
    wear: { '': W(shoe('#1a1614', 'oxfords'), pants('slacks', 'suiting:#4a4c54'), ['t_shirt', 'shirt:#b8c8d8', BTN], ['tie', 'silk/diag:#2a3a6a:#8a2a2a:#c8c8c8'], ['labcoat', 'cotton:#e0e0dc', BTN]) } },
  donnelly: { body: 'm_slight', head: 'donnelly', height: 1.8, skin: { tex: 'm_old', age: 0.5 }, eyes: '#5a6a70', hairColor: '#6a645c', hair: 'h_slickback', groom: { brow: 0 }, glasses: 'horn', aged: 0.03,
    wear: { '': W(shoe('#0e0e0e', 'oxfords'), suit('#1a1a1e', '#e0e0e0', '#2a2a30', 'suit2')) } },
  chauffeur: { body: 'm_bulk', head: 'chauffeur', height: 1.88, skin: { tex: 'm_mid', age: 0.2 }, eyes: '#4a4a40', hairColor: '#2a2018', hair: 'h_buzz', groom: { brow: 3 }, glasses: 'wayfarer',
    wear: { '': W(shoe('#0e0e0e', 'oxfords'), suit('#18181a', '#d8d8d8', '#121212')) } },
  larry: { body: 'm_teen', head: 'larry', height: 1.66, skin: { tex: 'm_fair2', pores: 0.25, muscle: 0.2, define: 0.7 }, eyes: '#4a3a28', hairColor: '#3a2a1e', hair: 'h_mop', groom: { brow: 4 }, rest: { frown: 0.2 },
    wear: { '': W(sneaker('#3a3a40'), ['teen_jeans', 'denim:#3a4a66'], ['teen_shirt', 'cotton/plaid:#3a4a3a:#1e2420:#6a6a50', DARKBTN]) } },
  franziska: { body: 'f_lean', head: 'franziska', height: 1.72, skin: { tex: 'f_fair', tint: '#f6eeee' }, eyes: '#5a6a78', hairColor: '#d0c0a0', hair: 'h_long', groom: { brow: 5, browColor: '#9a8a70' }, makeup: { lip: '#6a2a30', lipK: 0.6, eye: '#0a0808', eyeK: 0.7 },
    wear: { '': W(['f_ankle', 'leather:#141414'], ['f_jeans', 'denim:#1c1c20'], ['f_tank', 'cotton/leopard:#b08a50:#2a1c10:#7a5428']) } },

  // ------------------------------------------------------------ silent parts
  liam: { body: 'm_heavy', head: 'liam', height: 1.78, skin: { tex: 'm_mid', age: 0.4, flush: 0.4 }, eyes: '#5a6a78', hairColor: '#8a7a68', hair: 'h_receding', beard: 'h_tache', groom: { brow: 6, tache: 0.8 },
    wear: { '': W(bowl('#2a2a2a', '#8a8a8a'), pants('slacks_h', 'poly:#1c1c20'), ['bowlshirt_h', 'poly:#6a3aa0:#5a2e8c', DARKBTN, 'poly:#5a2e8c']),
      blue: W(bowl('#1a2a5a', '#c8c8c8'), pants('slacks_h', 'poly:#1e3a84'), ['bowlshirt_h', 'poly:#2a4aa0:#c8c8c8', BTN, 'poly:#1e3a84']) } },
  helga: { body: 'f_avg', head: 'civ_f6', height: 1.72, skin: { tex: 'f_fair' }, eyes: '#4a6a80', hairColor: '#c8a868', hair: 'h_pony', groom: { brow: 1 }, makeup: mk(),
    wear: { '': W(sneaker('#d8d8d4', 'f_sneakers'), ['f_jeans', 'denim:#4a5a7a'], ['f_blouse', 'cotton/buffalo:#a82a24:#1e1e1e:#1e1e1e', BTN]) } },
  digby: { body: 'm_slight', head: 'digby', height: 1.72, skin: { tex: 'm_old', age: 1 }, eyes: '#6a7078', hairColor: '#c8c4bc', hair: 'h_balding', groom: { brow: 7, browColor: '#a8a49c' }, lid: 0.2,
    wear: { '': W(['f_flats', 'wool:#5a5048'], pants('slacks', 'cotton/vstripe:#8a9aac:#6a7a90:#a8b4c4'), ['longtee', 'cotton/vstripe:#8a9aac:#6a7a90:#a8b4c4']) } },
  clerk: { body: 'f_avg', head: 'civ_f1', height: 1.66, skin: { tex: 'f_fair' }, eyes: '#4a6070', hairColor: '#b09060', hair: 'h_wavybob', groom: { brow: 1 }, makeup: mk(),
    wear: { '': W(sneaker('#d8d8d4', 'f_sneakers'), ['f_slacks', 'poly:#3a3a44'], ['f_blouse', 'cotton:#a8b8d0', BTN], ['f_vest', 'poly:#a82424']) } },
  houseman: { body: 'm_avg', head: 'civ_m4', height: 1.78, skin: { tex: 'm_tan' }, eyes: '#2e1c12', hairColor: '#141010', hair: 'h_slick', groom: { brow: 0 }, aged: 0.03,
    wear: { '': W(shoe('#0e0e0e', 'oxfords'), pants('slacks', 'suiting:#18181a'), ['dressshirt', 'shirt:#e0e0e0', BTN], ['tie', 'silk:#121212'], ['waistcoat', 'suiting:#18181a', DARKBTN]) } },
  helper: { body: 'm_lean', head: 'civ_m1', height: 1.82, skin: { tex: 'm_fair2' }, eyes: '#3a4a5a', hairColor: '#2a1e16', hair: 'h_curly', beard: 'h_shortbeard', groom: { brow: 2, beard: 0.7 }, aged: 0.4,
    wear: { '': W(['boots', 'leather:#2a2420'], ['coverall', 'denim:#4a6490:#c8c8c0', 'leather:#2a2a2a', 'metal']) } },
  helper2: { body: 'm_avg', head: 'civ_m3', height: 1.84, skin: { tex: 'm_dark' }, eyes: '#24160e', hairColor: '#100d0c', hair: null, groom: { brow: 2, scalp: 0.2, beard: 0.3 }, aged: 0.4,
    wear: { '': W(['boots', 'leather:#2a2420'], ['coverall', 'denim:#405a84:#c8c8c0', 'leather:#2a2a2a', 'metal']) } },
  shoeman: { body: 'm_heavy', head: 'shoeman', height: 1.8, skin: { tex: 'm_tan', age: 0.4 }, eyes: '#2a1a10', hairColor: '#1a1614', hair: 'h_underhat', beard: 'h_tache', groom: { brow: 2, tache: 1 },
    wear: { '': W(['boots', 'leather:#141414'], pants('slacks_h', 'poly:#2a2a30'), ['bowlshirt_h', 'poly:#d8d4cc:#2a2a30', DARKBTN, 'poly:#2a2a30'], ['beret', 'felt:#1c1c1e', 'leather:#141414']) } },

  // ------------------------------------------------------------ extras
  man: { body: 'm_avg', head: 'civ_m2', height: 1.78, skin: { tex: 'm_mid', age: 0.3 }, eyes: '#4a5a48', hairColor: '#4a3a2c', hair: 'h_parted', groom: { brow: 0 },
    wear: { '': W(shoe(), pants('slacks', 'cotton:#8a7c64'), ['polo', 'jersey:#3a5a6a', BTN]) } },
  man2: { body: 'm_lean', head: 'civ_m1', height: 1.8, skin: { tex: 'm_fair' }, eyes: '#4a5a48', hairColor: '#5a4028', hair: 'h_messy', groom: { brow: 0 },
    wear: { '': W(sneaker('#8a2a24'), ['jeans', 'denim:#4a5a78'], ['tee', 'jersey:#c8a040']) } },
  woman: { body: 'f_avg', head: 'civ_f2', height: 1.66, skin: { tex: 'f_mid', age: 0.3 }, eyes: '#4a5a48', hairColor: '#5a4030', hair: 'h_shoulder', groom: { brow: 4 }, makeup: mk(),
    wear: { '': W(fshoe('#5a3a28'), ['f_skirt', 'wool:#5a4a5a'], ['f_top', 'knit:#a88a6a']) } },
  woman2: { body: 'f_avg', head: 'civ_f4', height: 1.66, skin: { tex: 'f_tan' }, eyes: '#3a2414', hairColor: '#1e1612', hair: 'h_pony', groom: { brow: 1 }, makeup: mk(),
    wear: { '': W(sneaker('#d8d8d4', 'f_sneakers'), ['f_jeans', 'denim:#5a6a8a'], ['f_tee', 'jersey:#3a8a8a']) } },
  bowler: { extra: 1, body: 'm_heavy', head: 'civ_m2', height: 1.76, skin: { tex: 'm_mid', age: 0.4 }, eyes: '#4a5a48', hairColor: '#6a6058', hair: 'h_receding', groom: { brow: 2 },
    wear: { '': W(bowl('#2a4a3a', '#c8c0a8'), pants('slacks_h', 'poly:#5a5044'), ['bowlshirt_h', 'poly:#2e6a5a:#d8ccb0', BTN, 'poly:#d8ccb0']) } },
  bowler2: { extra: 1, body: 'f_heavy', head: 'civ_f2', height: 1.64, skin: { tex: 'f_mid', age: 0.3 }, eyes: '#4a5a48', hairColor: '#7a4a2a', hair: 'h_perm', groom: { brow: 4 }, makeup: mk(),
    wear: { '': W(bowl('#7a2a5a', '#d8d0c0'), ['f_slacks', 'poly:#3a3a48'], ['f_bowlshirt', 'poly:#a83a6a:#e0d0c0', BTN, 'poly:#e0d0c0']) } },
  bowler3: { extra: 1, body: 'm_avg', head: 'civ_m5', height: 1.74, skin: { tex: 'm_mid2', age: 0.2 }, eyes: '#24160e', hairColor: '#141210', hair: 'h_crop', groom: { brow: 0 }, glasses: 'clear',
    wear: { '': W(bowl('#1e2a50', '#c8c8c8'), pants('slacks', 'poly:#3a3c44'), ['bowlshirt', 'poly:#d8d4c8:#1e3a7a', DARKBTN, 'poly:#1e3a7a']) } },
  bowler4: { extra: 1, body: 'f_avg', head: 'civ_f3', height: 1.7, skin: { tex: 'f_dark' }, eyes: '#24160e', hairColor: '#100d0c', hair: 'h_bun', groom: { brow: 1 }, makeup: mk('#7a3a30'),
    wear: { '': W(bowl('#c87a20', '#e0d8c8'), ['f_jeans', 'denim:#2e3a54'], ['f_bowlshirt', 'poly:#d88a2a:#2a2a30', DARKBTN, 'poly:#2a2a30']) } },
  patron: { extra: 1, body: 'm_avg', head: 'civ_m4', height: 1.76, skin: { tex: 'm_tan', age: 0.3 }, eyes: '#2e1c12', hairColor: '#1c1612', hair: 'h_slickback', beard: 'h_tache', groom: { brow: 2, tache: 0.8 },
    wear: { '': W(shoe('#4a3020'), ['jeans', 'denim:#3a4660'], ['shirt', 'cotton/surf:#2a6a8a:#e0c060:#e06a4a', BTN]) } },
  patron2: { extra: 1, body: 'f_avg', head: 'civ_f5', height: 1.62, skin: { tex: 'f_olive' }, eyes: '#2a1a10', hairColor: '#121010', hair: 'h_bob', groom: { brow: 4 }, makeup: mk(),
    wear: { '': W(['f_flats', 'leather:#3a2a24'], ['f_slacks', 'cotton:#a89878'], ['f_inner', 'cotton:#e0dcd0'], ['f_jacket', 'linen:#8a5a4a', 'linen:#8a5a4a', BTN]) } },
  dancer: { extra: 1, body: 'f_lean', head: 'civ_f1', height: 1.72, skin: { tex: 'f_fair' }, eyes: '#4a6070', hairColor: '#c8a868', hair: 'h_pony', groom: { brow: 1 }, makeup: mk('#b01c24', 0.9), aged: 0.02,
    wear: { '': W(['f_ankle', 'patent:#e0e0e0'], ['f_bodysuit', 'satin:#e0ded8:#a81c24'], ['f_tutu', 'satin:#e4e2dc'], ['pincrown', 'metal', 'gloss:#ecece8', 'gloss:#c01818']) } },
  dancer2: { extra: 1, body: 'f_lean', head: 'civ_f4', height: 1.7, skin: { tex: 'f_tan' }, eyes: '#3a2414', hairColor: '#1e1612', hair: 'h_pony', groom: { brow: 1 }, makeup: mk('#8a1020', 0.9), aged: 0.02,
    wear: { '': W(['f_ankle', 'patent:#5a0c18'], ['f_bodysuit', 'satin:#6a1024:#c8a040'], ['f_tutu', 'satin:#6a1024'], ['pincrown', 'gold', 'gloss:#ecece8', 'gloss:#c01818']) } },
  guest: { extra: 1, body: 'm_lean', head: 'civ_m1', height: 1.82, skin: { tex: 'm_tan' }, eyes: '#4a5a48', hairColor: '#8a6a40', hair: 'h_tousle', groom: { brow: 0 }, glasses: 'wayfarer',
    wear: { '': W(['sandals', 'leather:#6a4a30', 'rubber:#3a2a20'], ['shorts', 'linen:#c8bca0', ...BELT], ['openshirt_s', 'silk/aloha:#1e3a5a:#e8a040:#4a9a7a']) } },
  guest2: { extra: 1, body: 'f_lean', head: 'civ_f6', height: 1.7, skin: { tex: 'f_fair', tint: '#f0dcc8' }, eyes: '#4a5a48', hairColor: '#6a3420', hair: 'h_eighties', groom: { brow: 1 }, makeup: mk('#b0304a', 0.8),
    wear: { '': W(['f_sandals', 'gold', 'rubber:#a08050'], ['b_dress', 'silk/swirl:#c83a6a:#f0a040:#6a2a8a']) } },
  attendant: { extra: 1, body: 'm_avg', head: 'civ_m3', height: 1.8, skin: { tex: 'm_dark2', age: 0.3 }, eyes: '#24160e', hairColor: '#100d0c', hair: 'h_underhat', groom: { brow: 2 }, aged: 0.4,
    wear: { '': W(['boots', 'leather:#3a2a20'], ['coverall', 'canvas:#6a6a5a:#c86a20', 'leather:#2a2a2a', 'metal'], ['cap', 'cotton:#a83020', 'cotton:#a83020']) } },
};

// model id -> recipe
export const ROSTER = {};
for (const id in PEOPLE) {
  const { wear, ...base } = PEOPLE[id];
  for (const c in wear) {
    const w = Array.isArray(wear[c]) ? { wear: wear[c] } : wear[c], key = c ? `${id}_${c}` : id;
    const out = { ...base, ...w, id: key, role: base.role || id, costume: c || 'default', key, lead: !base.extra, aged: w.aged ?? base.aged ?? 0.15 };
    if (w.groom) out.groom = { ...base.groom, ...w.groom };
    if (w.skin) out.skin = { ...base.skin, ...w.skin };
    out.hair ||= null;
    ROSTER[key] = out;
  }
}
export const resolve = id => ROSTER[id];
