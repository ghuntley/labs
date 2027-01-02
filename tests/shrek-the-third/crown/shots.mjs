// Batch review screenshots in one browser.
//   node shots.mjs set <id> [--variant v] [--cams "x,y,z,lx,ly,lz;..."] [--cast shrek]
//   node shots.mjs ch <chapter> [--beats 0,2] [--every 8] [--max 6] [--size 390x844] [--q low] [--out dir]
//   node shots.mjs tour <chapter[,chapter]> [--beats 0,2] [--lines 2] [--only act|cine] [--match regex] [--out dir]
//     one frame per activity and task, and one for every nth spoken line
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), [mode, id] = a._, out = a.out || `/tmp/shots/${id}${a.variant ? '-' + a.variant : ''}`;
mkdirSync(out, { recursive: true });
const srv = await serve(0), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'medium'}`, { size: a.size || '960x540', touch: !!a.touch, verbose: !!a.v });
await p.waitForFunction(() => window.capture?.ready || document.body.dataset.screen === 'error');
const snap = async name => { await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80 }); };
let bad = 0;
const check = async () => { const i = await p.evaluate(() => window.capture.info()); if (i.error || i.faults.length || i.warnings.length) { bad++; console.log('PROBLEM', JSON.stringify(i)); } return i; };

if (mode === 'set') {
  // id may be a list: c-hall,c-hall:ball
  for (const one of id.split(',')) {
    const [sid, v] = one.split(':'), variant = v || a.variant;
    const cams = await p.evaluate(async a => {
      const C = window.capture, cast = a.cast ? String(a.cast).split(',') : ['shrek'];
      await C.stage({ set: a.id, stage: { variant: a.variant, look: a.look }, cast, run(g) {
        const M = g.setDef.marks, keys = ['start', 'center', ...Object.keys(M)].filter((k, i, l) => M[k] && l.indexOf(k) === i);
        cast.forEach((c, i) => g.spawn('c' + i, c, keys[i % keys.length]));
      } });
      if (a.cams) return String(a.cams).split(';').map(s => s.split(',').map(Number));
      const g = C.g, d = g.setDef; if (d.cams) return d.cams;
      const M = d.marks, o = g.where(M.center ? 'center' : 'start').pos, s = g.mark('start');
      return [[s[0] - Math.sin(s[3]) * 4, s[1] + 3, s[2] - Math.cos(s[3]) * 4, o[0], o[1] + 1.5, o[2]]];
    }, { ...a, id: sid, variant });
    for (const [i, c] of cams.slice(0, +a.max || 99).entries()) {
      await p.evaluate(async c => { const C = window.capture; C.g.cam.shot({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6] || 55, aperture: 0 }); await C.seek(0.5, 0.2); await C.step(1 / 30, 2); }, c);
      await snap(id.includes(',') ? `${sid.replace('c-', '')}${v ? '_' + v : ''}-${i}` : String(i));
    }
    console.log(one, JSON.stringify((await check()).stats));
  }
} else if (mode === 'tour') {
  for (const ch of id.split(',')) {
    const dir = `${a.out || '/tmp/tours'}/${ch}`; mkdirSync(dir, { recursive: true });
    const info = await p.evaluate(id => window.capture.load(id, { hud: 'full' }), ch);
    const beats = a.beats !== undefined ? String(a.beats).split(',').map(Number) : info.beats.map((_, i) => i);
    for (const bi of beats) {
      await p.evaluate(([id, bi, hud, o]) => window.capture.load(id, { beat: bi, hud }).then(() => { window.tour = { ...o, seen: new Set(), n: 0, k: 0 }; }), [ch, bi, a.hud || 'full', { every: +a.lines || 2, only: a.only || '', match: a.match || '' }]);
      for (let k = 0; k < (+a.max || 40); k++) {
        const r = await p.evaluate(async bi => {
          const C = window.capture, T = window.tour; let hit = null;
          await C.until(g => {
            if (g.beat !== bi) return true;
            if (g.post.fade > 0.3) return false;
            const s = g.ui.activity, L = g.line;
            let key = null, wait = 0;
            if (s && s.t > 1.3) key = 'a:' + s.kind + ':' + g.ui.objective;
            else if (!s && g.cine && L && L.t > Math.min(0.7, L.dur * 0.5)) key = 'l:' + L.id;
            else if (!s && !g.cine && g.ui.choices) key = 'c:' + g.ui.choices.prompt;
            else if (!s && !g.cine && g.ui.objective) { if (T.obj !== g.ui.objective) { T.obj = g.ui.objective; T.since = g.realTime; } if (g.realTime - T.since > 1.5) key = 't:' + g.ui.objective; }
            if (!key || T.seen.has(key)) return false;
            T.seen.add(key);
            const kind = key[0];
            if (T.match) { if (!new RegExp(T.match).test(key)) return false; }
            else if (T.only === 'act' && kind === 'l') return false;
            else if (T.only === 'cine' && kind !== 'l') return false;
            else if (kind === 'l' && T.n++ % T.every) return false;
            else if (kind === 'c' && T.c) return false;
            if (kind === 'c') T.c = 1;
            hit = key; return true;
          }, 120);
          if (!hit) return null;
          await C.seek(0.25, 0.25); await C.step(1 / 30); return { key: hit, ...C.info() };
        }, bi);
        if (!r) break;
        const name = `${bi}-${info.beats[bi]}-${String(k).padStart(2, '0')}-${r.key.replace(/[^a-z0-9.]+/gi, '_').slice(0, 28)}`;
        await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 80 });
        if (r.error || r.faults.length || r.warnings.length) { await check(); break; }
      }
      await check();
    }
    console.log('toured', ch);
  }
} else {
  const info = await p.evaluate(id => window.capture.load(id, { hud: 'full' }), id);
  const beats = a.beats !== undefined ? String(a.beats).split(',').map(Number) : info.beats.map((_, i) => i);
  const every = +a.every || 10, max = +a.max || 5, log = [];
  for (const bi of beats) {
    await p.evaluate(([id, bi, hud]) => window.capture.load(id, { beat: bi, hud }), [id, bi, a.hud || 'full']);
    for (let k = 0; k < max; k++) {
      const r = await p.evaluate(async ([t, bi]) => { const C = window.capture; await C.seek(t, 0.4); if (C.g.beat !== bi || C.g.state !== 'play') return null; await C.step(1 / 30); return C.info(); }, [k === 0 ? +a.first || 2.5 : every, bi]);
      if (!r) break;
      const name = `${bi}-${info.beats[bi]}-${k}`; await snap(name); log.push(`${name} ${r.cine ? 'cine' : r.act || r.task.join('+')} ${r.line || ''}`);
      if (r.error || r.faults.length || r.warnings.length) { await check(); break; }
    }
    await check();
  }
  writeFileSync(`${out}/log.txt`, log.join('\n')); console.log(log.join('\n'));
}
await b.close(); srv.close(); process.exit(bad || p.errors.length ? 1 : 0);
