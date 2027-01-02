// Contact sheet of act 2's props. node tests/shrek-2/potion/gallery.mjs [id,id...] [--out /tmp/look/props]
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, args } from '../tools/browser.mjs';
import { MODEL_IDS } from '../../../games/shrek-2/acts/potion/lib/models.js';
const A = args(), out = A.out || '/tmp/look/props'; mkdirSync(out, { recursive: true });
const ids = A._[0] ? A._[0].split(',') : MODEL_IDS;
const B = await open({ w: 400, h: 300, query: 'trailer=1&q=medium' });
await B.page.evaluate(() => window.__TRAILER__.sandbox('pot-garden', { cast: '' }));
const files = [];
for (const id of ids) {
  await B.page.evaluate(async id => {
    const T = window.__TRAILER__, g = T.app.g, V = T.V, at = [-2, 0, -8];
    g.thing('x')?.remove();
    const data = { potion: { color: '#40a0ff', glow: 1.5, label: 1 }, rugroll: { color: '#b0102a' }, pane: { cut: 0.6 } }[id] || {};
    const p = g.addProp('x', { model: 'pot_' + id, pos: id === 'poster' ? [-2, 2, -8] : at, data, state: ['musicbox', 'cart', 'pail', 'wardrobe', 'dresser'].includes(id) ? 1 : id === 'clock' ? 2 : 0, scale: id === 'flood' ? 3 : 1 });
    await T.step(0.05, 1); await T.settle(); await T.step(0.05, 1);
    const o = V.props.get('x')?.obj, b = new V.THREE.Box3().setFromObject(o), c = b.getCenter(new V.THREE.Vector3()), s = b.getSize(new V.THREE.Vector3());
    const r = Math.min(6, Math.max(s.x, s.y, s.z)) * 1.5 + 0.1; if (s.y > 8) c.y = 2;
    const dir = id === 'poster' ? [0, -1, 0.05] : id === 'pail' ? [0, 1, 0.05] : [0.5, 0.4, 1];
    T.lens(() => ({ pos: [c.x + dir[0] * r, c.y + dir[1] * r, c.z + dir[2] * r], look: [c.x, c.y, c.z], fov: 40, roll: 0, blur: 0 }));
    await T.step(0.1, 1); await T.step(1 / 30, 1);
  }, id);
  const f = `${out}/${id}.jpg`; await B.page.screenshot({ path: f, type: 'jpeg', quality: 85 }); files.push(f);
}
execFileSync('python3', ['-c', `
import sys; sys.path.append('/tmp/py')
from PIL import Image, ImageDraw
import os
fs=sys.argv[2:]; n=6; S=Image.new('RGB',(n*300,225*((len(fs)+n-1)//n))); d=ImageDraw.Draw(S)
for i,f in enumerate(fs):
    x,y=(i%n)*300,(i//n)*225; S.paste(Image.open(f).resize((300,225)),(x,y)); d.text((x+4,y+4),os.path.basename(f)[:-4],fill=(255,255,0),stroke_width=2,stroke_fill=(0,0,0))
S.save(sys.argv[1],quality=85)`, out + '.jpg', ...files]);
console.log(out + '.jpg', B.errors.join('\n'));
await B.close(); process.exit(B.errors.length ? 1 : 0);
