// Runs chapters without a browser.
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
export const root = new URL('../../games/trainspotting/', import.meta.url);
export const mod = p => import(new URL('js/' + p, root).href);
const { Director, autopilot } = await mod('core/director.js');
const { setReader, layoutsFor } = await mod('core/layouts.js');
const { GAMES } = await mod('play/index.js');
setReader(async n => JSON.parse(readFileSync(new URL(`assets/layouts/${n}.json`, root), 'utf8')));
export { Director, autopilot, layoutsFor, GAMES };

export function packHead(f) {
  const u = new URL('assets/' + f, root); if (!existsSync(u)) return null;
  const b = gunzipSync(readFileSync(u)); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString());
}

// Plays a chapter with the autopilot. Returns what happened.
export async function play(ch, { from = 0, only = false, limit = 900, dt = 1 / 30, talk = false, games = GAMES } = {}) {
  const layouts = await layoutsFor(ch), log = { scenes: [], events: {}, sfx: new Set(), music: new Set(), models: new Set(), props: new Set(), anims: new Set(), games: [], fails: [], looks: new Set() };
  let t0 = 0, t = 0;
  const d = new Director(ch, { on(e, x) {
    log.events[e] = (log.events[e] || 0) + 1;
    if (e === 'sfx') log.sfx.add(x.name);
    if (e === 'game') log.games.push(x.name);
    if (e === 'fail') log.fails.push(`${d.sc.id}/${d.game?.name}: ${x}`);
    if (e === 'cleared') { log.scenes.push({ id: d.sc.id, sec: t - t0 }); t0 = t; }
  } }, { games, layouts });
  d.start(from);
  while (d.mode !== 'end') {
    if (only && d.si !== from) break;
    if (d.mode === 'fail') { d.fails > 2 ? d.pass() : d.retry(); continue; }
    try { d.update(dt, autopilot(d, { talk })); } catch (e) { e.message = `${ch.id}/${d.sc.id}: ${e.message}`; throw e; }
    t += dt;
    if (Math.round(t / dt) % 10 === 0 && d.mode !== 'end') {
      if (d.musicName) log.music.add(d.musicName); log.looks.add(d.lookName);
      for (const id in d.cast) { const a = d.cast[id]; log.models.add(a.model); log.anims.add(a.anim); if (a.once) log.anims.add(a.once); if (a.held) log.props.add(a.held); if (!Number.isFinite(a.x + a.y + a.z + a.ry)) throw new Error(`${ch.id}/${d.sc.id}: ${id} has a bad position`); }
      for (const id in d.props) log.props.add(d.props[id].model);
    }
    if (t - t0 > limit) throw new Error(`${ch.id}/${d.sc.id} did not finish in ${limit}s (goal "${d.goalText}", game ${d.game?.name}, at ${d.me.x.toFixed(1)},${d.me.z.toFixed(1)})`);
  }
  log.d = d; log.sec = t; return log;
}
