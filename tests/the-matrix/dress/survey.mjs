// Dresses every set (or the ones named) in the browser and reports what was placed and what it cost.
//   node tests/the-matrix/dress/survey.mjs [set|act,...] [--q medium] [--json out.json] [--why]
import { writeFileSync } from 'node:fs';
import { launch, allSets, args } from './harness.mjs';
import { SETS as TABLE } from '../../../games/the-matrix/dress/sets.js';

export function pickSets(sets, which) {
  if (!which || which === 'all') {
    // every set, plus the variants the table dresses differently
    const out = [];
    for (const s of sets) { out.push({ id: s.id, variant: '', act: s.act, def: s.def }); for (const v of Object.keys(TABLE[s.id]?.variants || {})) if (s.variants.includes(v)) out.push({ id: s.id, variant: v, act: s.act, def: s.def }); }
    return out;
  }
  const out = [];
  for (const w of String(which).split(',')) {
    const [id, variant = ''] = w.split(':');
    for (const s of sets) if (s.id === id || s.act === id) out.push({ id: s.id, variant, act: s.act, def: s.def });
  }
  return out;
}

export async function surveySet(page, id, variant = '') {
  return page.evaluate(async ([id, variant]) => {
    const T = window.__TRAILER__, V = T.V;
    const t0 = performance.now();
    await T.sandbox(id, { cast: '', variant });
    const loadMs = performance.now() - t0;
    await T.step(1 / 30, 2, true);
    T.draw();
    const D = V.dressed, s = D ? D.stats : null;
    const layers = {};
    if (D) for (const it of D.items) { const k = it.isDecal ? (it.owner ? 'contact' : 'd:' + it.d.group) : it.layer; layers[k] = (layers[k] || 0) + 1; }
    // sanity: finite transforms
    let bad = 0;
    if (D) D.root.traverse(o => { const a = o.geometry?.attributes.position?.array; if (a) for (let i = 0; i < a.length; i += 7) if (!Number.isFinite(a[i])) { bad++; break; } });
    // solid clutter standing on an anchor
    if (s) { const A = Object.values(T.app.g.setDef.anchors || {}); s.unsafe = D.items.filter(i => !i.isDecal && !i.manual && !i.flat && !i.gen && i.on === 'floor' && A.some(a => Math.abs(a[1] - i.box[1]) < 0.5 && Math.hypot(a[0] - i.c[0], a[2] - i.c[2]) < 0.3)).length; }
    // solid clutter on the floor fights use
    if (s) {
      const { TRACES } = await import('./dress/traces.js'), { decodeTrace } = await import('./dress/trace.js'), { hullDist } = await import('./dress/arena.js'), { areaBox } = await import('./dress/util.js');
      const cfg = D.config, rec = cfg.arenas === false || cfg.aftermath || cfg.traces === false ? [] : decodeTrace(TRACES[id], variant).arenas;
      const boxes = (Array.isArray(cfg.arenas) ? cfg.arenas : []).map(areaBox).filter(Boolean);
      const inside = i => rec.some(a => Math.abs(a.y - i.box[1]) < 1 && hullDist(a.hull, i.c[0], i.c[2]) === 0) || boxes.some(b => i.c[0] > b[0] && i.c[0] < b[3] && i.c[2] > b[2] && i.c[2] < b[5] && i.box[1] > b[1] - 0.3 && i.box[1] < b[4]);
      s.inArena = D.items.filter(i => !i.isDecal && !i.manual && !i.flat && !i.gen && i.on === 'floor' && inside(i)).length;
      if (cfg.aftermath) s.unsafe = 0;
    }
    return { id, variant, loadMs: Math.round(loadMs), stats: s, layers, bad, faults: V.faults.slice(), mem: V.dress.memory?.() };
  }, [id, variant]);
}

if (import.meta.filename === process.argv[1] || process.argv[1]?.endsWith('dress/survey.mjs')) {
  const A = args();
  const sets = pickSets(await allSets(), A._[0]);
  const H = await launch({ q: A.q || 'medium', size: [320, 180], args: A.args || '' });
  const out = []; let n = 0;
  for (const s of sets) {
    if (++n % 10 === 0) await H.open();
    try {
      const r = await surveySet(H.page, s.id, s.variant); out.push(r);
      const t = r.stats;
      if (!t) { console.log(`${s.id.padEnd(18)} -`); continue; }
      console.log(`${(s.id + (s.variant ? ':' + s.variant : '')).padEnd(18)} ${String(t.theme).padEnd(10)} props ${String(t.props).padStart(4)} decals ${String(t.decals).padStart(4)} tris ${String(t.tris).padStart(6)}+${String(t.decalTris).padEnd(5)} calls ${t.batches}  ms ${t.collectMs}/${t.analyseMs}/${t.safetyMs}/${t.placeMs}=${t.totalMs}  soup ${t.soupTris} cells ${t.cells}@${t.cell} walls ${t.walls} corners ${t.corners} tops ${t.tops} doors ${t.doors}${r.bad ? ' BAD' : ''}`);
      if (A.why) { console.log('   ', JSON.stringify(r.layers)); console.log('   ', JSON.stringify(t.why)); }
    } catch (e) { console.log(s.id, 'FAIL', e.message.slice(0, 300)); await H.open(); }
  }
  if (A.json) writeFileSync(A.json, JSON.stringify(out, null, 1));
  const errs = H.errors.filter(e => /dress|THREE|shader|WebGL/i.test(e));
  if (errs.length) console.log(errs.length, 'errors');
  await H.close(); process.exit(0);
}
