// Renders the game's own cast on a clear ground, as sitters for the painted portraits (paintings.py).
//   node tests/shrek-2/potion/art/sitters.mjs [name...]
import { writeFileSync, mkdirSync } from 'node:fs';
import { serve } from '../../tools/serve.mjs';
import { playwright, glArgs } from '../../tools/browser.mjs';

const out = (process.env.POT_SRC || '/tmp/src') + '/sitters/'; mkdirSync(out, { recursive: true });
// name: [ref, yaw, expression, zoom, pose]
const SITTERS = {
  fairy0: ['godmother:blue', 24, 'smile', 1.25], fairy1: ['godmother:blue', -30, 'smirk', 1.35], fairy2: ['godmother:red', 14, 'grin', 1.1],
  king: ['harold:royal', 20, 'neutral', 1.05], queen: ['lillian:royal', -20, 'smile', 1.1], prince: ['charming:royal', 25, 'smirk', 1.2],
};
const only = process.argv.slice(2);
const srv = await serve(0), b = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: glArgs() });
const page = await b.newPage({ viewport: { width: 640, height: 800 } });
page.on('pageerror', e => console.log(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/tests/shrek-2/cast/studio.html?level=3`);
await page.waitForFunction(() => window.S?.ready, null, { timeout: 90000 });
for (const [k, [ref, yaw, ex, zoom, pose]] of Object.entries(SITTERS)) {
  if (only.length && !only.includes(k)) continue;
  const urls = await page.evaluate(async ([ref, yaw, ex, zoom, pose]) => {
    await S.show(ref, { pose: pose || 'stand' }); S.floor.visible = false;
    S.face(ex); S.cam('bust', yaw, 0.02, zoom);
    S.camera.translateY(0.06 * zoom);
    S.sun.color.set(0xffe2c0); S.sun.intensity = 3.0;
    // Two grounds give an exact matte.
    return [0x000000, 0xffffff].map(c => { S.scene.background = new S.THREE.Color(c); return S.shot('image/png'); });
  }, [ref, yaw, ex, zoom, pose]);
  urls.forEach((u, i) => writeFileSync(`${out}${k}_${i}.png`, Buffer.from(u.split(',')[1], 'base64')));
  console.log(k);
}
await b.close(); srv.close();
