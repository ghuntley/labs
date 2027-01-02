// Views of the shared sets. Each is async (B, def) => ({ update?(dt, g), hooks?, props?, dispose?() }) or nothing.
import { greybox } from '../gfx/greybox.js';

const G = o => (B, def) => greybox(B, def, o);
const mon = (B, name, x, y, z, w, h, yaw) => B.monitor(name, x, y, z, w, h, { yaw });

export const sets = {
  space: async () => {},
  bridge: async (B, def) => {
    await greybox(B, def, { room: { open: ['n'], wt: 0x707880, ft: 0x808890 }, wall: 'metal', wt: 0x9098a0, light: 0xa0c0ff });
    B.box('metal', 0, 0, 14.3, 18.6, 1.2, 0.4, 0x707880, { shell: true }); B.box('metal', 0, 6.5, 14.3, 18.6, 1, 0.4, 0x707880, { shell: true });
    for (let x = -9; x <= 9; x += 4.5) B.box('steel', x, 0, 14.3, 0.3, 7, 0.4, 0x404448, { shell: true });
    mon(B, 'main', 5.5, 2.6, 11.4, 2.6, 1.6, Math.PI);
  },
  rv: async (B, def) => {
    await greybox(B, { ...def, bounds: [-1.6, -5, 1.6, 5.2] }, { room: { open: ['n'], floor: 'cloth', wall: 'wood', ceil: 'plaster', ft: 0x806040 }, wall: 'wood', i: 5 });
    B.box('leather', 0, 0, 4.6, 3.2, 1, 1, 0x403028); mon(B, 'main', 0, 2.05, 4.3, 0.8, 0.5, Math.PI);
  },
  car: async (B) => { B.box('leather', 0, -0.1, 0, 2.2, 0.1, 3.6, 0x806050); B.box('leather', 0, 0.5, 1.3, 2.2, 0.4, 0.6, 0x403028); B.light(0, 1.6, 0.5, 0xfff0e0, 4, 6); },
  office: async (B, def) => { await greybox(B, def, { room: { wall: 'wood', floor: 'marble' }, wall: 'wood' }); mon(B, 'main', -6.95, 2.2, -1.5, 4, 2.4, Math.PI / 2); },
  control: async (B, def) => { await greybox(B, def, { wall: 'metal', light: 0x90b0ff }); mon(B, 'main', 0, 3.5, 8.95, 8, 4.5, Math.PI); },
  chapel: G({ room: { wall: 'marble', floor: 'marble', ceil: 'plaster' }, wall: 'wood', i: 20 }),
  grounds: async (B, def) => { await greybox(B, def, { wall: 'marble' }); B.box('cobble', 0, 0, 0, 6, 0.02, 60); B.sign(def.variant === 'again' ? ['ROYAL WEDDING', 'TAKE TWO'] : ['ROYAL WEDDING TODAY', 'BINGO TOMORROW'], -7, 1.6, 18.8, 3, 1.4, { yaw: Math.PI, bg: '#f4f0e6', fg: '#201810', lit: true }); },
  desert: G({ terrain: { a: 'sand', b: 'sand', rock: 'cliff', tintB: [1.1, 0.95, 0.85] } }),
  throne: G({ room: { wall: 'marble', floor: 'marble', ceil: 'plaster' }, wall: 'marble', i: 20 }),
  lair: G({ room: { wall: 'brick', floor: 'tiles' }, light: 0xff9060 }),
  royal: G({ room: { wall: 'marble', floor: 'marble' } }),
  comms: G({ light: 0x90b0ff }),
  news: G({ room: { wall: 'gloss', wt: 0x203060 }, light: 0xc0d0ff }),
};
