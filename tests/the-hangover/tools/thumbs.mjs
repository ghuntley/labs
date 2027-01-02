// Renders the chapter thumbnails and the title backdrop from the game itself.
//   node tests/the-hangover/tools/thumbs.mjs [chapter,chapter|backdrop|all] [tier] [outDir]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { launch } from './chrome.mjs';

// { scene, at, line | game | fx | clip, face: [who, angle, dist, fov], pan, zoom, hide: [who] }
// `at` counts seconds after the trigger. `pan` turns the view left by that share of its width.
const SHOTS = {
  "cold-open": {"scene": 0, "at": 2.5},
  "fitting": {"scene": 3, "line": "keys.1"},
  "pickup": {"scene": 4, "line": "worry.1"},
  "road-trip": {"scene": 0, "game": "drive", "at": 6},
  "check-in": {"scene": 0, "line": "arrive.1"},
  "rooftop": {"scene": 1, "line": "view.1", "at": 1.5},
  "wake-up": {"scene": 1, "clip": "roar", "at": 0.5},
  "clues": {"scene": 2, "line": "five.1"},
  "cruiser": {"scene": 4, "game": "drive", "at": 6},
  "hospital": {"scene": 0, "line": "exam.1"},
  "chapel": {"scene": 0, "at": 2.5},
  "jade": {"scene": 3, "line": "back.2"},
  "lockup": {"scene": 3, "line": "news.2"},
  "trunk": {"scene": 3, "game": "scuffle", "at": 2},
  "champ": {"scene": 1, "line": "hush.3", "face": ["champ", 0.4, 1.8, 24]},
  "tiger": {"scene": 3, "game": "haul", "at": 4},
  "footage": {"scene": 2, "line": "serenade.1", "at": 1.5},
  "ransom": {"scene": 1, "fx": "glass", "at": 0.25},
  "blackjack": {"scene": 0, "line": "walk.2"},
  "exchange": {"scene": 1, "line": "polite.r"},
  "found": {"scene": 2, "line": "tact.r"},
  "race-home": {"scene": 1, "line": "toss.1"},
  "wedding": {"scene": 0, "at": 2.5},
  "backdrop": {"ch": "check-in", "scene": 0, "line": "arrive.1", "big": true, "pan": 0.2, "zoom": 1.3, "hide": ["valet"]},
};

async function stage({ id, s }) {
  const c = window.__capture, V = c.view;
  c.camera(null); c.frozen = false; V.faults.length = 0;
  await c.open(s.ch || id, { scene: s.scene, hud: false, seed: 7 });
  const g = c.g, seen = new Set(), held = [], prev = g.spy;
  g.spy = e => { prev?.(e); if (e.type === 'line') seen.add(e.line.id); if (e.type === 'effect') { seen.add('!' + e.name); held.push(e); } };
  const f = s.line ? () => g.line?.id === s.line || seen.has(s.line)
    : s.game ? () => g.ui.game?.kind === s.game
    : s.fx ? () => seen.has('!' + s.fx)
    : s.clip ? () => [...g.actors.values()].some(a => a.act?.clip === s.clip) : null;
  const gone = () => g.index !== s.scene || g.state !== 'play';
  if (f && !f()) { let hit = false; await c.skipTo(400, () => (hit = f()) || gone()); if (!hit) throw new Error(`${id}: trigger never reached`); }
  const at = s.at ?? (f ? 0.8 : 3), live = Math.min(at, s.fx ? 2 : 1);
  if (at > live) await c.skipTo(at - live, gone);
  if (s.face) {
    const [who, ang = 0.35, d = 1.5, fov = 20] = s.face, b = g.find(who, true) || [...g.actors.values()].find(a => a.who === who);
    const e = b.eye, h = b.heading + ang, look = [e[0], e[1] - 0.06, e[2]];
    c.camera([e[0] + Math.sin(h) * d, e[1] + 0.02, e[2] + Math.cos(h) * d], look, fov, 0.5);
    g.cam.direct?.({ subject: b });
  }
  if (s.fx) g.events.push(...held.filter(e => !g.events.includes(e)));
  c.frozen = true; await c.warm(0.1); await c.settle(); await c.warm(0.5); await c.settle();
  c.frozen = false; await c.warm(live); await c.settle(); c.frozen = true;
  g.fx.fade = 0; g.fx.flash = 0;
  for (const a of g.actors.values()) if (s.hide?.includes(a.who)) a.visible = false;
  if (s.pan || s.zoom) {
    const { pos, look, blur } = g.cam, fov = g.cam.fov * (s.zoom || 1), a = (s.pan || 0) * 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 16 / 9);
    const dx = look[0] - pos[0], dz = look[2] - pos[2];
    c.camera([...pos], [pos[0] + dx * Math.cos(a) + dz * Math.sin(a), look[1], pos[2] - dx * Math.sin(a) + dz * Math.cos(a)], fov, blur);
  }
  await c.still(4);
  const src = document.getElementById('game'), out = document.createElement('canvas');
  [out.width, out.height] = s.big ? [1600, 900] : [480, 270];
  const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, out.width, out.height);
  return { url: out.toDataURL('image/webp', s.big ? 0.8 : 0.78), faults: V.faults.splice(0) };
}

const [what = 'all', tier = 'high', dir] = process.argv.slice(2);
const ids = what === 'all' ? Object.keys(SHOTS) : what.split(',');
const root = dir || fileURLToPath(new URL('../../../games/the-hangover/assets/ui/', import.meta.url));
mkdirSync(root + '/thumbs', { recursive: true });
const server = await serve(0), browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('error:', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${tier}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  for (const id of ids) {
    const s = SHOTS[id], [w, h] = s.big ? [1600, 900] : [960, 540];
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([w, h]) => window.__capture.view.R.resize(w, h), [w, h]);
    try {
      const r = await page.evaluate(stage, { id, s });
      writeFileSync(s.big ? `${root}/backdrop.webp` : `${root}/thumbs/${id}.webp`, Buffer.from(r.url.split(',')[1], 'base64'));
      console.log(id, r.faults.join('; '));
    } catch (e) { console.log('kept the old', id, String(e.message).slice(0, 200)); process.exitCode = 1; }
  }
} finally { await browser.close(); server.close(); }
process.exit(process.exitCode || 0);
