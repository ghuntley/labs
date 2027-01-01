// Palette and mood for every region. Ramps run dark → light.
export const THEMES = {
  snow: {
    ground: ['#8e9cc4', '#aab8da', '#c6d2ea', '#dfe8f6', '#f4f8ff'], g2: ['#7f8db8', '#9aa9cf', '#b4c2e0', '#cdd8ee', '#e6edf9'],
    path: ['#6e6480', '#8a7f96', '#a398aa', '#b9afbd', '#cfc6d0'], pave: ['#5d5a72', '#77748c', '#918ea4', '#aaa7ba', '#c4c2d0'],
    cliff: ['#2e2c48', '#433f60', '#5a5678', '#736f90', '#8f8aa8'], water: ['#1e3a6a', '#2a5088', '#3a6aa4', '#5a8cc0', '#a8d0f0'],
    kind: 'snow', tree: 'pine', edge: '#f4f8ff',
  },
  night: { base: 'snow' },
  vale: {
    ground: ['#2f6a3a', '#3f8440', '#55a046', '#74b850', '#9ad062'], g2: ['#2a5e3a', '#367a40', '#468f44', '#5ea64c', '#80bc58'],
    path: ['#7a5a40', '#98744e', '#b48e60', '#c8a674', '#dcc090'], pave: ['#6a6470', '#847e88', '#9e98a0', '#b6b0b4', '#cec8c8'],
    cliff: ['#4a3438', '#64483f', '#80604a', '#9a7a5a', '#b49470'], water: ['#1c4a7a', '#26649a', '#3484b8', '#58a8d0', '#b0e4f4'],
    kind: 'grass', tree: 'oak', flowers: ['#fff4f0', '#ffd84a', '#ff7a8a', '#b89aff'],
  },
  ash: {
    ground: ['#3e3436', '#51453f', '#66574c', '#7a6a5c', '#8e7e6e'], g2: ['#38302f', '#4a3f3a', '#5c4f46', '#6e6054', '#807262'],
    path: ['#4a4040', '#5e5250', '#72645e', '#86786e', '#9a8c80'], pave: ['#3a3a44', '#4c4c58', '#60606c', '#767682', '#8c8c96'],
    cliff: ['#221c22', '#322a30', '#443a40', '#584c50', '#6e6062'], water: ['#2a3a24', '#3a5228', '#4e6e2c', '#6e9034', '#b0d860'],
    kind: 'ash', tree: 'dead', toxic: true,
  },
  ruin: {
    ground: ['#4a3a34', '#5e4a3c', '#74604a', '#8a7458', '#a08a68'], g2: ['#4a4030', '#5e5438', '#726a40', '#887e4c', '#9c925a'],
    path: ['#54443e', '#6a574c', '#806a5a', '#94806c', '#a89480'], pave: ['#4e4650', '#645a64', '#7a7078', '#90868a', '#a69c9c'],
    cliff: ['#2a2028', '#3c2e34', '#50403f', '#66544c', '#7e6a5c'], water: ['#3a2a3a', '#4e3a4a', '#664c5a', '#84646c', '#b08a84'],
    kind: 'ash', tree: 'dead',
  },
  still: {
    ground: ['#3a3450', '#4c4666', '#625c7e', '#7a7496', '#948eae'], g2: ['#3a3450', '#4c4666', '#625c7e', '#7a7496', '#948eae'],
    path: ['#5a4a50', '#72606a', '#8a7880', '#a29098', '#baa8ae'], pave: ['#4a4460', '#5e5876', '#746e8c', '#8c86a2', '#a8a2ba'],
    cliff: ['#1e1a30', '#2c2642', '#3c3456', '#4e466c', '#645a82'], water: ['#101030', '#181848', '#202060', '#303080', '#6060c0'],
    kind: 'stone', tree: 'none',
  },
  sky: {
    ground: ['#5a8a8a', '#6ea49a', '#88bcaa', '#a6d2bc', '#c8e8d4'], g2: ['#6a7aa8', '#8094bc', '#9aacd0', '#b6c6e2', '#d4e0f4'],
    path: ['#a8a0c0', '#c0b8d4', '#d6d0e6', '#e8e4f2', '#faf8ff'], pave: ['#9a94b8', '#b4aecc', '#ccc6de', '#e2dcee', '#f6f2fc'],
    cliff: ['#3e3460', '#54487a', '#6e6094', '#8a7cae', '#a89ac6'], water: ['#3a5ab0', '#4a78c8', '#64a0e0', '#90c8f0', '#e0f4ff'],
    kind: 'grass', tree: 'crystal', flowers: ['#ffffff', '#ffc0f0', '#c0b0ff', '#a0f0ff'],
  },
  opera: {
    ground: ['#4a2a24', '#62382a', '#7a4832', '#92583c', '#a86a48'], g2: ['#4a2a24', '#62382a', '#7a4832', '#92583c', '#a86a48'],
    path: ['#5a1424', '#7a1c2e', '#962838', '#ae3644', '#c44a54'], pave: ['#8a7a78', '#a8988e', '#c4b4a4', '#dccdb8', '#f0e4d0'],
    cliff: ['#2a1420', '#401c2c', '#5a2838', '#743848', '#8e4c58'], water: ['#1c4a7a', '#26649a', '#3484b8', '#58a8d0', '#b0e4f4'],
    kind: 'wood', tree: 'none', indoor: true,
  },
  spire: {
    ground: ['#2a2236', '#382e48', '#483c5a', '#5a4c6e', '#6e5e84'], g2: ['#30243a', '#40304c', '#523e60', '#664e76', '#7c608c'],
    path: ['#4a1830', '#641e3c', '#80284a', '#9a3458', '#b4486a'], pave: ['#3a3048', '#4a3e5a', '#5c4e6e', '#706084', '#86749a'],
    cliff: ['#140e1e', '#20162e', '#2e2240', '#3e3054', '#52406a'], water: ['#5a1030', '#8a1a3a', '#c02a40', '#f05a40', '#ffb060'],
    kind: 'stone', tree: 'none', lava: true,
  },
};
