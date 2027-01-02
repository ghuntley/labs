import { Kit } from '../../afternoon/view/kit.js';
import { KIT, FURN, shell, onWall, picture, sconce, rug, lamp } from '../../afternoon/view/parts.js';
import { KIT2 } from './common.js';

export async function build(ctx) {
  const k = new Kit(ctx, 24); await k.load(KIT, KIT2);
  const [room, h0] = ctx.def.rooms, hall = { ...h0, r: [0.5, 4.73, 4.5, 7] };
  k.env({ ceiling: 3.4, box: [-5, 0, -4.5, 5, 3.4, 7], sun: { az: 20, el: 14, color: '#ffb070', power: 3 }, sky: 'golden', ambient: 0.25, exposure: -0.3, autoLight: false, probe: { pos: [0, 1.6, 0.5], box: [-5, 0, -4.5, 5, 3.4, 4.5] }, haze: 0.015 });
  const wood = 'wood_dark', dusk = k.sign('duskwin', 1, 2, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4a5a8a'); g.addColorStop(0.55, '#e8a070'); g.addColorStop(0.7, '#3a4a2a'); g.addColorStop(1, '#1a2414'); c.fillStyle = g; c.fillRect(0, 0, W, H); }, { glow: 1.2, px: 128 });
  shell(k, room, { wall: k.m('damask', { color: '#2e4a3a', scale: 1.2 }), floor: k.m('parquet', { tint: '#a08070' }), ceil: k.m('plaster', '#8a7a60'), base: wood, crown: wood, crownH: 0.22, wainscot: wood, panels: true, wainscotH: 1.0, trim: wood, casing: wood,
    windows: [{ side: 'n', at: 2.6, w: 1.6, y0: 0.7, y1: 2.8, back: dusk, frame: wood, panes: 2, rows: 3, drape: '#5a1c1c', dw: 0.6 }] });
  const cream = k.m('plaster', '#e4d8c4');
  shell(k, hall, { wall: cream, floor: 'marble_floor', ceil: cream, base: cream, crown: cream, wainscot: cream, panels: true, skip: '', extra: [{ side: 'n', at: 2.5, w: 1.3 }], casing: wood, y: 0.002 });
  k.dress({ ...FURN, hearth() {} });
  k.model('deskchair', 2.7, 0, -3.1, -0.5);
  rug(k, -0.8, 0.6, 5.5, 4.5);
  for (let x = -3; x <= 3; x += 2) k.box(wood, x, 3.2, 0, 0.2, 0.2, 9); for (let z = -2.5; z <= 2.5; z += 2.5) k.box(wood, 0, 3.21, z, 10, 0.19, 0.2);
  k.model('chandelier', 0, 3.4, 0.5, 0, 0.8); k.light([0, 2.6, 0.6], '#ffc080', 9, 10, { priority: 2 });
  k.light([2.5, 3.1, 2.5], '#ffc890', 10, 8, { at: [1, 1, 0.8], angle: 0.7, shadow: true });
  k.shaft([2.6, 2.4, -4.4], [1.8, 0, -1.5], [1.4, 1.8], '#ffb070', 0.35);
  onWall(k, room.r, 'e', 1, () => { picture(k, 0, 2.0, 0, 1.8, 1.2, 1, { frame: 'gold', t: 0.08 }); for (const s of [-1.6, 1.6]) sconce(k, s, 1.9, 0, 3); });
  onWall(k, room.r, 'e', -2.2, () => picture(k, 0, 1.9, 0, 0.8, 1.0, 5, { frame: 'gold' }));
  onWall(k, room.r, 's', -2, () => { // fireplace
    k.box('marble', 0, 0, 0.2, 2.4, 1.3, 0.4); k.box('marble', 0, 1.3, 0.25, 2.7, 0.1, 0.55); k.box('rubber', 0, 0, 0.41, 1.3, 0.95, 0.02, { b: 0 });
    k.box(k.glow('#ff7020', 2.5), 0, 0.05, 0.43, 0.9, 0.25, 0.02, { b: 0 }); k.light([0, 0.6, 1.0], '#ff8030', 8, 7, { flicker: 0.5 });
    picture(k, 0, 2.3, 0, 1.5, 1.1, 7, { frame: 'gold', t: 0.08 });
    for (const s of [-1, 1]) { k.cyl('brass', s, 1.4, 0.25, 0.04, 0.2); k.cyl('wax', s, 1.6, 0.25, 0.02, 0.18); }
  });
  k.model('floorlamp', -4.2, 0, 2.6); k.light([-4, 1.5, 2.6], '#ffb870', 4, 6);
  k.clutter('office', [1.6, -2.1, 2.1, -1.6], { y: 0.805, count: 2, only: ['pen', 'folder'] });
  onWall(k, hall.r, 'w', 5.9, () => { picture(k, 0, 1.8, 0, 0.9, 1.1, 2, { frame: 'gold' }); });
  onWall(k, hall.r, 'e', 5.9, () => { k.model('sidetable', 0, 0, 0.35, 0, [1.2, 1.3, 1.2]); lamp(k, 0, 0.78, 0.35, 4); });
  k.light([2.5, 2.8, 6], '#ffd0a0', 8, 7);
  return k.done();
}
