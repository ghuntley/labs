// Renders rebuilt sets in a browser, for review and as a smoke test.
//   node tests/spaceballs/stage/shoot.mjs [set ...] [--q high] [--size 960x540] [--out /tmp/stage] [--cams 'name=x,y,z,ax,ay,az,fov;...'] [--eval js] [--cast starr,helmet]
// With no sets named, every built set and variant is opened, its props are driven through their states,
// and each of its shots is drawn. WEBKIT=1 uses Playwright's WebKit. Exits 1 on any error.
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { pw, launch } from '../tools/browser.mjs';
import { BUILT } from '../../../games/spaceballs/js/stage/built.js';

const av = process.argv.slice(2), A = {}, names = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true; else names.push(av[i]);
const [w, h] = (A.size || '960x540').split('x').map(Number), out = A.out || '/tmp/stage';
mkdirSync(out, { recursive: true });
const srv = await serve(0), b = process.env.WEBKIT ? await pw().webkit.launch() : await launch();
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /^(prop |THREE)/.test(t) && !/deprecated|PCFSoft/.test(t))) { bad++; console.log(m.type().toUpperCase(), t.slice(0, 4000)); } });
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=${A.q || 'high'}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 180000 });
  for (const n of names.length ? names : [...BUILT]) {
    const [id, variant] = n.split(/[-:]/), t0 = Date.now();
    await p.evaluate(q => window.__CAP__.open({ query: q }), `set=${id}${variant ? '&variant=' + variant : ''}${A.cast ? '&cast=' + A.cast : ''}${A.at ? '&at=' + A.at : ''}`);
    await p.evaluate(() => window.__CAP__.ready());
    if (A.eval) { const r = await p.evaluate(e => window.__CAP__.eval(e), A.eval); if (r !== undefined) console.log(JSON.stringify(r)); }
    const cams = A.cams ? A.cams.split(';').map(c => { const [k, v] = c.split('='); return [k, v ? v.split(',').map(Number) : k]; }) : (await p.evaluate(() => Object.keys(window.__CAP__.g.set.shots || {}))).map(k => [k, k]);
    await p.evaluate(() => window.__CAP__.S.advance(1.2, { draw: 0.2 }));
    let info;
    for (const [k, c] of cams) {
      info = await p.evaluate(async ([c, save]) => {
        const C = window.__CAP__, V = C.V, g = C.g;
        const s = typeof c === 'string' ? g.set.shots[c] : null;
        C.cam(s ? [...s.pos, ...s.at, s.fov] : c); V.cineDof = 0;
        await C.step(1 / 30, 2);
        const i = V.R.r.info; i.autoReset = false; i.reset(); await C.step(1 / 30, 1);
        const o = { calls: i.render.calls, ktris: Math.round(i.render.triangles / 1000), err: (V.errors || 0) + g.errors.length, built: !!V.B.out.stage, mb: Math.round(V.B.out.stage?.bank.mb || 0) }; i.autoReset = true;
        if (save) { V.settle?.(); V.R.cut = false; if (V.shot) V.shot.cut = false; const src = V.R.canvas, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; if (V.R.grab) await V.R.grab(cv); else { V.R.render(0, V.focus); cv.getContext('2d').drawImage(src, 0, 0); } o.img = cv.toDataURL('image/jpeg', 0.9); }
        return o;
      }, [c, !A.quiet]);
      if (info.img) writeFileSync(`${out}/${n}-${k}.jpg`, Buffer.from(info.img.split(',')[1], 'base64'));
    }
    if (!A.cams && !A.eval) {
      // drive every state channel of every prop
      const r = await p.evaluate(async () => {
        const C = window.__CAP__, g = C.g, miss = [];
        for (const [id, d] of Object.entries(g.set.props || {})) {
          const pr = g.props.get(id); if (!C.V.objs.get(pr)?.inner && !d.model) miss.push(id);
          for (const k of Object.keys(d.st || {})) { const v = pr.st[k]; pr.set(k, v ? 0 : 1); await C.step(1 / 30, 1); pr.set(k, 0.5); await C.step(1 / 30, 1); pr.set(k, v); }
        }
        await C.step(1 / 30, 1); return { miss, err: (C.V.errors || 0) + g.errors.length };
      });
      if (r.miss.length) console.log('  no view for', r.miss.join(' '));
      info.err = r.err;
    }
    if (info.err || !info.built) bad++;
    console.log(`${n}: ${info.calls} calls, ${info.ktris}k tris, ${info.mb} MB textures, ${Date.now() - t0} ms${info.err ? ' ERRORS ' + info.err : ''}${info.built ? '' : ' NOT BUILT'}`);
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
