// Ranks props and held items by how much of the picture they fill over the whole game.
//   node tests/dark-city/props/survey.mjs [placed.json] [--q medium]
// The first run builds every set in a browser and records where props stand; later runs reuse that file.
// The autopilot then plays every scene without drawing, and each half second the props in view are weighed
// by their share of the frame, how near they are to its centre and whether they are in focus.
import fs from 'node:fs';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { story, sets } from '../../../games/dark-city/js/story/content.js';
import { parsePack } from '../../../games/dark-city/js/app/voice.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { thingPos } from '../../../games/dark-city/js/core/kit.js';

const av = process.argv.slice(2), file = av.find(a => a.endsWith('.json')) || '/tmp/props-placed.json';
const q = av.includes('--q') ? av[av.indexOf('--q') + 1] : 'medium';
const IMPLIED = { holdPhone: 'phone', read: 'papers', smoke: 'cigarette', drink: 'cup', sweep: 'broom' };
const SIZE = { suitcase: 0.6, doctorBag: 0.4, briefcase: 0.45, accordion: 0.45, cane: 0.5, shotgun: 0.7, crowbar: 0.5, pipe: 0.5, broom: 0.8, oar: 1, umbrella: 0.9, map: 0.4, papers: 0.3, clipboard: 0.3, teddy: 0.3, book: 0.22, bottle: 0.25, knife: 0.25, revolver: 0.2, phone: 0.22, key: 0.07, card: 0.09, cigarette: 0.07 };

const scenes = [];
for (const [ch, C] of Object.entries(story)) C.scenes.forEach((s, si) => scenes.push({ ch, C, s, si, key: `${s.set}|${JSON.stringify(s.opts || {})}` }));

async function collect() {
  const { launch, serve, open } = await import('../tools/browser.mjs');
  const srv = await serve(), b = await launch(), out = {};
  let page, n = 0;
  for (const S of scenes) {
    if (out[S.key]) continue;
    if (n++ % 20 === 0) {
      await page?.close();
      page = await open(b, `${srv.base}/games/dark-city/?trailer=1&q=${q}`, { w: 320, h: 180 });
      page.setDefaultTimeout(300000);
      await page.waitForFunction(() => window.__TRAILER__);
      await page.evaluate(() => {
        const A = window.__TRAILER__, P = A.stage.props, R = A.R;
        window.made = []; window.lit = [];
        const get = P.get, held = P.held, clutter = P.clutter;
        P.get = async (id, o = {}) => { const m = await get(id, o); window.made.push({ m, id: m.userData.id || id, o }); return m; };
        P.held = async (id, o = {}) => { const m = await held(id, o); window.made.push({ m, id: 'h:' + id, o }); return m; };
        P.clutter = async (t, a, o = {}) => { const m = await clutter(t, a, o); window.lit.push({ m, t, a }); return m; };
        R.batch = () => ({ merged: 0, meshes: 0 }); R.endSet = async () => {}; R.ready = async () => {};
        A.stage.cast.create = async () => null; A.stage.cast.preload = async () => {}; A.stage.cast.crowd = async () => null;
      });
    }
    try {
      out[S.key] = await page.evaluate(async ([ch, si]) => {
        const A = window.__TRAILER__, T = A.R.THREE; window.made = []; window.lit = [];
        await A.scene(ch, si, { mute: true, idle: true });
        await new Promise(r => setTimeout(r, 100));
        const root = A.stage.root; root.updateMatrixWorld(true);
        const owner = new Map(); for (const [name, r] of A.stage.things) owner.set(r.g, name);
        const r3 = v => +v.toFixed(3), list = [];
        for (const { m, id, o } of window.made) {
          let thing = null, p = m, shown = true;
          for (; p && p !== root; p = p.parent) { if (owner.has(p)) { thing = owner.get(p); break; } if (!p.visible) shown = false; }
          if (!p || !shown) continue;
          const b = m.userData.bounds; if (!b) continue;
          const box = new T.Box3(new T.Vector3(b[0], b[1], b[2]), new T.Vector3(b[3], b[4], b[5])).applyMatrix4(m.matrixWorld);
          const c = box.getCenter(new T.Vector3()).toArray(), s = box.getSize(new T.Vector3()).toArray();
          if (thing) { const e = owner.has(p) && p.position; c[0] -= e.x; c[1] -= e.y; c[2] -= e.z; }
          list.push({ id, v: m.userData.variant, c: c.map(r3), s: s.map(r3), thing, color: o.color });
        }
        return { set: A.game.setId, list, clutter: window.lit.map(({ m, t, a }) => ({ t, a, n: m.userData.items?.length || 0 })) };
      }, [S.ch, S.si]);
      console.error(S.key, out[S.key].list.length);
    } catch (e) { console.error('FAIL', S.key, e.message.slice(0, 200)); n = 0; }
  }
  await b.close(); srv.stop();
  fs.writeFileSync(file, JSON.stringify(out));
  return out;
}

const placed = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : await collect();
const packs = {};
const pack = ch => packs[ch] ||= (() => { try { const b = fs.readFileSync(new URL(`../../../games/dark-city/assets/voice/${ch}.bin`, import.meta.url)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).index; } catch { return {}; } })();
const rank = {}, bySet = {}, shots = {};
const row = k => rank[k] ||= { score: 0, seen: 0, close: 0, near: 99, n: 0, sets: {}, vs: {} };

for (const P of Object.values(placed)) for (const p of P.list) row(p.id).n++;

for (const S of scenes) {
  const ix = pack(S.ch), g = new Game({ sets, lines, voice: { dur: l => (ix[l.key]?.[2] || 0) / 100, say() {}, stop() {} }, seed: 7, deft: true });
  g.botPick = 0; g.start(S.C, { scene: S.si, beat: 0 });
  const rig = new Rig(), dt = 1 / 15, list = placed[S.key]?.list || [];
  let beat = -1, bt = 0;
  for (let i = 0, t = 0; t < 600 && !g.leaving; i++, t += dt) {
    const k = botInput(g); k.next = false; k.skip = false; g.update(dt, k); g.events.length = 0; rig.update(g, dt, null, 16 / 9);
    if (g.bi !== beat) { beat = g.bi; bt = 0; } else if ((bt += dt) > 150) break;
    if (i % 8 || g.vision || g.fade > 0.6) continue;
    const w = dt * 8, c = rig.pos, f = rig.at.map((v, j) => v - c[j]), L = Math.hypot(...f) || 1; for (let j = 0; j < 3; j++) f[j] /= L;
    let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], tn = Math.tan(rig.fov * Math.PI / 360);
    const see = (id, v, p, s, bonus = 1) => {
      const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
      if (!(z > 0.15 && z < 40)) return;
      const H = 2 * z * tn, W = H * 16 / 9, x = (d[0] * r[0] + d[2] * r[2]) / (W / 2), y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (H / 2);
      const sw = Math.max(s[0], s[2], 0.03) / W, sh = Math.max(s[1], 0.03) / H;
      const ox = Math.min(1, x + sw) - Math.max(-1, x - sw), oy = Math.min(1, y + sh) - Math.max(-1, y - sh);
      if (ox <= 0 || oy <= 0) return;
      const area = ox * oy / 4; if (area < 0.0004) return;
      const dist = Math.hypot(...d), rad = Math.hypot(...s) / 2;
      if (dist > rad && g.world.ray(c, d.map(e => e / dist), dist, 'see') < dist - rad - 0.1) return;
      const off = Math.min(1.5, Math.hypot(x, y)), blur = rig.aperture > 0.2 ? 1 / (1 + 2 * rig.aperture * Math.abs(z - rig.focus) / Math.max(rig.focus, 0.5)) : 1;
      // square root of area: a small thing held up to the lens counts for more than its pixels
      const sc = w * Math.sqrt(area) * (1.3 - 0.6 * off) * blur * bonus * Math.min(1.5, 2.5 / H + 0.3);
      if (!Number.isFinite(sc)) return;
      const R = row(id); R.score += sc; R.seen += w; if (H < 1.6) R.close += w; R.near = Math.min(R.near, H);
      R.sets[g.setId] = (R.sets[g.setId] || 0) + sc; R.vs[v] = (R.vs[v] || 0) + sc;
      const B = bySet[g.setId] ||= {}; B[id] = (B[id] || 0) + sc;
      const key = `${g.setId}/${id}`;
      if (!shots[key] || shots[key].sc < sc / w) shots[key] = { sc: sc / w, ch: S.ch, scene: S.s.id, beat: g.bi, at: +bt.toFixed(1), cam: { pos: c.map(e => +e.toFixed(2)), at: rig.at.map(e => +e.toFixed(2)), fov: +rig.fov.toFixed(1) } };
    };
    for (const p of list) {
      if (!p.thing) { see(p.id, p.v, p.c, p.s); continue; }
      const th = g.things[p.thing]; if (!th?.show) continue;
      const o = thingPos(th); see(p.id, p.v, [o[0] + p.c[0], o[1] + p.c[1], o[2] + p.c[2]], p.s, 1.5);
    }
    for (const a of g.actors.values()) {
      if (!a.show) continue;
      const id = a.held || (!a.asleep && !a.alien && IMPLIED[a.overlay || a.pose]); if (!id) continue;
      const e = a.face(), s = SIZE[id] || 0.15, up = /phone|cigarette|cup/.test(id);
      see('held:' + id, a.model, [e[0] + Math.sin(a.yaw) * 0.25, e[1] - (up ? 0.1 : 0.5), e[2] + Math.cos(a.yaw) * 0.25], [s, s, s], 2);
    }
  }
}

const top = (o, n = 4) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k).join(' ');
const all = Object.entries(rank).sort((a, b) => b[1].score - a[1].score);
const line = ([k, r], i) => `${String(i + 1).padStart(3)} ${k.padEnd(18)} ${r.score.toFixed(0).padStart(6)} ${(r.seen / 60).toFixed(1).padStart(6)} ${(r.close / 60).toFixed(1).padStart(6)} ${(r.near > 90 ? 0 : r.near).toFixed(2).padStart(6)} ${String(r.n).padStart(4)}  ${top(r.sets)}  [${top(r.vs, 3)}]`;
const head = '  # id                  score   seen  close   span    n  sets  [variants]';
const out = ['Props ranked by screen presence. seen: minutes in view (summed over copies). close: minutes where the frame is under 1.6 m tall at the prop.',
  'span: least frame height in metres. n: copies placed.', '', '## Props', head, ...all.filter(([k]) => !k.includes(':')).map(line),
  '', '## Held in a hand', head, ...all.filter(([k]) => k.startsWith('held:')).map(line),
  '', '## Held items lying about', head, ...all.filter(([k]) => k.startsWith('h:')).map(line),
  '', '## Clutter placed singly', head, ...all.filter(([k]) => k.startsWith('c:')).slice(0, 25).map(line),
  '', '## By set', ...Object.entries(bySet).sort((a, b) => Object.values(b[1]).reduce((x, y) => x + y) - Object.values(a[1]).reduce((x, y) => x + y)).map(([s, o]) => `${s.padEnd(12)} ${top(o, 14)}`),
  '', '## Clutter themes', ...Object.entries(Object.values(placed).flatMap(P => P.clutter.map(c => [c.t, P.set])).reduce((m, [t, s]) => ((m[t] ||= new Set()).add(s), m), {})).map(([t, s]) => `${t.padEnd(12)} ${[...s].join(' ')}`)];
console.log(out.join('\n'));
fs.writeFileSync(file.replace('.json', '-shots.json'), JSON.stringify(shots));
