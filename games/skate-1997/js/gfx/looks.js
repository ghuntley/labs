// Wardrobe. Index 0 is the look from the 1997 footage.
export const LOOKS = [
  { id: 'arvo', name: 'No Shirt Dazza', skin: '#b9765a', burn: '#a8402e', hair: '#1e1510', hairStyle: 'short', top: 'none', chestHair: true, bulk: 1.1,
    hat: 'bucket', hatA: '#2c3658', hatB: '#8a2034', legCol: '#12131f', baggy: 1, cargo: true, shoe: '#7d7262', shoeAcc: '#34342f', sole: '#a39b8c', stubble: 0.7, brow: 0.7, wide: 1.2, can: true, muscle: 1.2 },
  { id: 'kel', name: 'Kel', fem: true, skin: '#e0ac8c', burn: '#d0705a', hair: '#c9a060', hairStyle: 'pony', top: 'tee', topCol: '#2f7f78', print: 'NO RULES', print2: 'SINCE 97', loose: 0.12,
    hat: 'backcap', hatA: '#e8e0d0', hatB: '#d0402e', legCol: '#6b6448', baggy: 1, cargo: true, shoe: '#2b2b30', shoeAcc: '#e8e0d0', scale: 0.95, smile: 0.6 },
  { id: 'mo', name: 'Big Mo', skin: '#8a5a3c', burn: '#7a3a28', hair: '#151010', hairStyle: 'curly', top: 'flannel', topCol: '#a8322c', legCol: '#3d5478', baggy: 0.9,
    hat: 'beanie', hatA: '#d9a020', hatB: '#b07c10', shoe: '#30343c', shoeAcc: '#d9a020', bulk: 1.1, beard: true, smile: 0.5 },
  { id: 'shaz', name: 'Shazza', fem: true, skin: '#b07a58', burn: '#a04a38', hair: '#3a1a2a', hairStyle: 'bob', top: 'singlet', topCol: '#e9e4da', legCol: '#2a2a2e', legStripe: '#e8e8e8', baggy: 0.7,
    hat: 'phones', hatA: '#222', hatB: '#e04a8a', shoe: '#e04a8a', shoeAcc: '#fff', scale: 0.96, lips: '#7a2a3a' },
  { id: 'trent', name: 'Trent', skin: '#e6b496', burn: '#e0604a', hair: '#d8c080', hairStyle: 'mullet', top: 'tee', topCol: '#e0b020', stripe: '#1f4fa0', stripe2: '#c8202c', loose: 0.14,
    legCol: '#4a5a3a', camo: ['#2f3a24', '#6b6a48', '#3a3020'], legs: 'shorts', baggy: 1, socks: '#f0f0f0', shoe: '#6a6e78', shoeAcc: '#1f4fa0', shades: true },
  { id: 'vinnie', name: 'Vinnie', skin: '#6e4630', burn: '#5a2a20', hair: '#120e0c', hairStyle: 'crop', top: 'hoodie', topCol: '#5b3a8a', print: 'GROM', printCol: '#ffcf3a',
    legCol: '#8a8478', baggy: 1, cargo: true, shoe: '#1e1e22', shoeAcc: '#ffcf3a', pack: '#c8402a' },
  { id: 'jet', name: 'Jet', skin: '#d8a47c', burn: '#c06048', hair: '#101014', hairStyle: 'long', top: 'tee', topCol: '#1c1c20', print: 'STATIC', print2: 'WORLD TOUR', printCol: '#e8e8e8', loose: 0.1,
    legCol: '#26324a', baggy: 0.8, shoe: '#e8e8e8', shoeAcc: '#1c1c20', tattoo: true, hat: 'cap', hatA: '#1c1c20', hatB: '#c8202c' },
  { id: 'gold', name: 'Prime Time', skin: '#c98a68', burn: '#c2503a', hair: '#1e1510', hairStyle: 'short', top: 'tee', topCol: '#2433c9', print: 'LIVE AT 6', printCol: '#ffd23a', backPrint: 'MENACE', loose: 0.1,
    hat: 'bucket', hatA: '#e0b020', hatB: '#2433c9', legCol: '#e8e2d4', baggy: 1, shoe: '#e0b020', shoeAcc: '#2433c9', shades: true, can: true },
];

export const NPC = {
  ranger: { skin: '#d9a080', hair: '#5a4030', top: 'tee', topCol: '#2c3a55', hivis: '#d8f020', backPrint: 'RANGER', uniform: false, hat: 'cap', hatA: '#2c3a55', hatB: '#2c3a55', legCol: '#2c3448', baggy: 0.15, shoe: '#1a1a1a', sole: '#222', chunky: 0.3, belly: 0.8, bulk: 1.08, angry: true, stubble: 1 },
  cop: { skin: '#c89070', hair: '#2a2018', top: 'tee', topCol: '#8fb0d8', uniform: true, hat: 'police', hatA: '#1c2440', legCol: '#1c2440', baggy: 0.1, shoe: '#111', sole: '#111', chunky: 0.2, shades: true, angry: true, loose: 0.04 },
  reporter: { fem: true, skin: '#e8b89a', hair: '#7a3a1c', hairStyle: 'bob', top: 'long', topCol: '#b3203a', legCol: '#2a2a30', legs: 'skirt', baggy: 0, shoe: '#1a1a1a', sole: '#1a1a1a', chunky: 0, lips: '#b01a30', loose: 0.05, scale: 0.96, smile: 0.4 },
  camera: { skin: '#c08a68', hair: '#3a2a20', hairStyle: 'short', beard: true, top: 'tee', topCol: '#6a6a58', legCol: '#4a4a50', baggy: 0.4, cargo: true, hat: 'backcap', hatA: '#333', hatB: '#333', shoe: '#333', chunky: 0.5 },
  mayor: { skin: '#e0a890', hair: '#b8b8b8', hairStyle: 'short', top: 'long', topCol: '#3a3a44', legCol: '#3a3a44', baggy: 0.1, belly: 1, bulk: 1.12, shoe: '#111', sole: '#111', chunky: 0, angry: true, loose: 0.08 },
};

const SKINS = ['#f0c4a8', '#e0ac8c', '#c98a68', '#a8704c', '#7a4e34', '#5a3a28'];
const HAIRS = ['#1a1410', '#3a2618', '#6a4424', '#b08a50', '#d8c8a0', '#8a8a8a', '#7a2a18'];
const TOPS = ['#c84a3a', '#3a6aa8', '#e8e4d8', '#4a8a5a', '#e0b040', '#7a4a8a', '#e88aa0', '#2a2a30', '#5ab0b0', '#d8783a'];
const LEGS = ['#34486a', '#2a2a30', '#8a7a60', '#5a5a60', '#c8c0b0', '#4a3a30'];
export function pedLook(i) {
  let s = i * 7919 + 13; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const p = a => a[Math.floor(r() * a.length)];
  const fem = r() < 0.5;
  return { fem, seed: i + 1, skin: p(SKINS), burn: '#b06050', hair: p(HAIRS), hairStyle: fem ? p(['long', 'bob', 'pony', 'bun', 'curly']) : p(['short', 'crop', 'bald', 'short', 'mullet']),
    top: p(['tee', 'tee', 'long', 'tee']), topCol: p(TOPS), stripe: r() < 0.3 ? p(TOPS) : undefined, legCol: p(LEGS), legs: fem && r() < 0.35 ? 'skirt' : r() < 0.25 ? 'shorts' : 'pants',
    baggy: 0.1 + r() * 0.3, shoe: p(['#eee', '#222', '#6a4a30', '#884']), chunky: 0.3, belly: r() < 0.3 ? r() : 0, bulk: 0.95 + r() * 0.15, scale: (fem ? 0.93 : 0.98) + r() * 0.07,
    hat: r() < 0.15 ? 'cap' : undefined, hatA: p(TOPS), hatB: '#eee', shades: r() < 0.15, loose: 0.05, pack: r() < 0.15 ? p(TOPS) : undefined };
}
