// Balance report from simulated players.
//   node tests/the-matrix/combat/balance.mjs [ladder|survival|duels|siege|story[:<act|id>]|ch:<id>[:beat]] [--who a,b] [--diff 0,1,2] [--seeds 4] [--pick 0..3|mix|all] [--moves 1] [--aspect 0.46] [--json]
import { fork } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';

const A = { who: 'novice,average,cautious,aggressive,guns,melee,expert', diff: '0,1,2', seeds: '4', waves: '20' };
let what = 'ladder';
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i] === '--json') A.json = 1; else if (av[i].startsWith('--')) A[av[i].slice(2)] = av[++i]; else what = av[i];

const DUELS = {
  thugs: [{ type: 'thug', n: 4, at: [[-3, 0, 6], [3, 0, 6], [0, 0, 8], [0, 0, 10]] }],
  cops: [{ type: 'cop', n: 3, at: [[-4, 0, 10], [4, 0, 10], [0, 0, 12]] }, { type: 'cop_melee', at: [0, 0, 6] }],
  soldiers: [{ type: 'soldier', n: 3, at: [[-5, 0, 12], [5, 0, 12], [0, 0, 14]] }, { type: 'swat', n: 2, at: [[-3, 0, 10], [3, 0, 10]] }],
  squad: [{ type: 'soldier', n: 4, hp: 220, at: [[-5, 0, 12], [5, 0, 12], [0, 0, 15], [-8, 0, 9]] }, { type: 'swat', n: 3, hp: 220, at: [[-3, 0, 10], [3, 0, 10], [8, 0, 9]] }],
  heavy: [{ type: 'heavy', at: [0, 0, 8] }, { type: 'guard', n: 2, at: [[-4, 0, 10], [4, 0, 10]] }],
  sparring: [{ type: 'sparring', at: [0, 0, 5] }], master: [{ type: 'master', at: [0, 0, 5] }],
  agent: [{ type: 'agent', at: [0, 0, 8] }], agent_boss: [{ type: 'agent_boss', at: [0, 0, 8] }], boss_smith: [{ type: 'boss_smith', at: [0, 0, 6] }],
};

async function job(j) {
  const { play, PERSONAS } = await import('./players.mjs');
  const o = { difficulty: j.diff, seed: j.seed, aspect: A.aspect ? +A.aspect : undefined };
  const slim = r => ({ ...j, won: r.won, time: r.time, state: r.state, failed: r.failed, cleared: r.g.vars.cleared, fights: r.fights, moves: r.moves, hurt: r.hurt, missed: r.missed });
  if (j.kind === 'ladder') return slim(await play('ladder', j.who, { ...o, beat: j.beat, single: true, limit: 300, pick: j.pick ?? j.seed % 4, vars: j.beat ? { fighter: ['neo', 'trinity', 'morpheus', 'switch'][j.pick ?? j.seed % 4] } : undefined }));
  if (j.kind === 'survival') return slim(await play('survival', j.who, { ...o, waves: +A.waves, limit: 2400, pick: j.pick }));
  if (j.kind === 'ch') return slim(await play(j.id, j.who, { ...o, beat: j.beat, single: j.beat !== undefined, limit: 600, story: true }));
  if (j.kind === 'scan') {
    const { autoplay } = await import('../../../games/the-matrix/core/headless.js'), seen = new Map();
    await autoplay(j.id, { quick: true, limit: 120, each: g => { if (g.combat?.enc) seen.set(g.beat, g.chapter.beats[g.beat].id); } });
    return { ...j, beats: [...seen] };
  }
  const AR = await import('../../../games/the-matrix/combat/arena.js');
  const armed = PERSONAS[j.who].arms !== 'melee' && !['sparring', 'master', 'boss_smith', 'thugs'].includes(j.name);
  if (j.kind === 'duel') {
    const ch = { id: 'bal', lines: {}, beats: [{ id: j.name, set: 'construct', async run(g) {
      AR.placeBounds(g, 19, { draw: false }); if (armed) AR.placeCover(g, AR.LAYOUTS[0]);
      g.hero('neo', [0, 0, -3, 0], { kit: 'hero', weapon: armed ? 'dual_pistol' : undefined });
      await g.fight({ foes: DUELS[j.name], until: (g, e) => e.t > 240 || (!e.alive().length && !e.pending.length) });
    } }] };
    const r = slim(await play(ch, j.who, { ...o, limit: 300 })); if (r.fights[0]?.t >= 240) r.won = false; return r;
  }
  if (j.kind === 'siege') {
    // the real co-op session, played alone
    const SG = await import('../../../games/the-matrix/combat/siege.js'), { SiegeSession } = await import('../../../games/the-matrix/core/arena.js');
    const s = new SiegeSession({}, { who: 0, help: A.raw ? null : SG }); s.hub.w.seed = j.seed * 31;
    const fights = []; let cur = null, bound = false;
    const r = await play(s.chapter('construct'), j.who, { ...o, limit: 2400,
      onEvent(ev, g) { if (cur && ev.type === 'hit' && ev.target === g.player && ev.dmg > 0) cur.taken += ev.dmg; },
      each(g) { if (!bound) { bound = true; const t = g.tap; s.bind(g); g.tap = e => { t(e); s.note(e); }; } s.update(1 / 30); },
      until(g) {
        if (s.phase === 1 && !cur) cur = { t: 0, taken: 0, won: false, counts: {} };
        if (cur) cur.t += 1 / 30;
        if (cur && s.phase !== 1) { cur.won = s.phase === 2; fights.push(cur); cur = null; }
        return s.phase === 3 || s.best >= +A.waves || cur?.t > 240;
      } });
    if (cur) fights.push(cur);
    return { ...slim(r), cleared: s.best, fights };
  }
}

if (process.env.BAL_WORKER) { process.on('message', async j => { try { process.send(await job(j)); } catch (e) { process.send({ ...j, error: String(e.stack || e) }); } }); }
else {
  const who = A.who.split(','), diffs = A.diff.split(',').map(Number), seeds = Array.from({ length: +A.seeds }, (_, i) => i + 1), jobs = [];
  const { RUNGS } = await import('../../../games/the-matrix/combat/ladder.js');
  const { PERSONAS } = await import('./players.mjs');
  const runAll = async list => { const res = []; let next = 0;
    await Promise.all(Array.from({ length: Math.min(cpus().length, list.length) }, () => new Promise(done => {
      const k = fork(fileURLToPath(import.meta.url), av, { env: { ...process.env, BAL_WORKER: '1' } });
      const feed = () => { if (next < list.length) k.send(list[next++]); else { k.kill(); done(); } };
      k.on('message', r => { if (r.error) console.error(r.error); else res.push(r); feed(); }); feed();
    })));
    return res; };
  let story = [];
  if (what.startsWith('story')) {
    const { CHAPTERS } = await import('../../../games/the-matrix/core/chapters.js'), sel = what.split(':')[1] || 'all';
    const ids = CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel).map(c => c.id);
    const found = await runAll(ids.map(id => ({ kind: 'scan', id })));
    story = ids.flatMap(id => (found.find(r => r.id === id)?.beats || []).map(([beat, b]) => ({ id, beat, name: `${id}/${b}` })));
  }
  for (const w of who) for (const diff of diffs) for (const seed of seeds) {
    for (const s of story) jobs.push({ kind: 'ch', who: w, diff, seed, ...s });
    if (what === 'ladder') { if (w === 'guns') continue; RUNGS.forEach((r, beat) => { if (!A.only || A.only.split(',').includes(r.id)) jobs.push({ kind: 'ladder', who: w, diff, seed, beat, name: r.id, pick: A.pick !== undefined ? +A.pick : undefined }); }); }
    else if (what === 'survival' && A.pick === 'all') for (const pick of [0, 1, 2, 3]) jobs.push({ kind: what, who: w, diff, seed, pick });
    else if (what === 'survival' || what === 'siege') jobs.push({ kind: what, who: w, diff, seed, pick: A.pick === 'mix' ? (PERSONAS[w].loadout || [0, 1, 3][seed % 3]) : A.pick !== undefined ? +A.pick : undefined });
    else if (what === 'duels') for (const name of Object.keys(DUELS)) { if (!A.only || A.only.split(',').includes(name)) jobs.push({ kind: 'duel', who: w, diff, seed, name }); }
    else if (what.startsWith('ch:')) { const [, id, b] = what.split(':'); jobs.push({ kind: 'ch', id, who: w, diff, seed, beat: b === undefined ? undefined : +b }); }
  }
  const res = await runAll(jobs);
  if (A.json) { console.log(JSON.stringify(res)); process.exit(0); }
  const avg = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0, pad = (s, n = 13) => String(s).padEnd(n), D = ['story', 'normal', 'hard'];
  const names = [...new Set(jobs.map(j => j.name))];
  for (const diff of diffs) {
    console.log(`\n== ${what} · ${D[diff]} ==`);
    const R = res.filter(r => r.diff === diff);
    if (what === 'survival' || what === 'siege') {
      console.log(pad('player') + pad('waves avg') + pad('min-max') + 'sec/wave  taken/wave');
      const rows = who.flatMap(w => A.pick === 'all' ? [0, 1, 2, 3].map(k => [`${w.slice(0, 10)}/${k}`, r => r.who === w && r.pick === k]) : [[w, r => r.who === w]]);
      if (A.pick === 'all') for (const k of [0, 1, 2, 3]) rows.push([`all/${k}`, r => r.pick === k]);
      for (const [w, sel] of rows) { const L = R.filter(sel), F = L.flatMap(r => r.fights), C = L.map(r => r.cleared || 0); console.log(pad(w) + pad(avg(C).toFixed(1)) + pad(`${Math.min(...C)}-${Math.max(...C)}`) + pad(avg(F.map(f => f.t)).toFixed(0), 10) + avg(F.map(f => f.taken)).toFixed(0)); }
      console.log('per wave: n  sec  taken  deaths');
      for (let i = 0; i < +A.waves; i++) { const F = R.map(r => r.fights[i]).filter(Boolean); if (F.length) console.log(pad(i + 1, 4) + pad(F.length, 5) + pad(avg(F.map(f => f.t)).toFixed(0), 6) + pad(avg(F.map(f => f.taken)).toFixed(0), 6) + F.filter(f => !f.won).length); }
    } else if (what.startsWith('story')) {
      console.log(pad('win% sec dmg low% dps', 24) + who.map(w => pad(w, 26)).join(''));
      for (const n of names) console.log(pad(n, 24) + who.map(w => {
        const L = R.filter(r => r.who === w && r.name === n), tot = (r, k) => r.fights.reduce((a, f) => a + (f[k] || 0), 0), t = avg(L.map(r => tot(r, 't')));
        const odd = L.some(r => r.fights.some(f => f.stuck)) ? ' stuck' : L.some(r => r.failed) ? ' fail' : avg(L.map(r => tot(r, 'downs'))) ? ` x${avg(L.map(r => tot(r, 'downs'))).toFixed(1)}` : '';
        return pad(`${Math.round(avg(L.map(r => +r.won)) * 100)}% ${t.toFixed(0)}s ${avg(L.map(r => tot(r, 'taken'))).toFixed(0)} ${Math.round(avg(L.map(r => Math.min(1, ...r.fights.map(f => f.low)))) * 100)}% ${(avg(L.map(r => tot(r, 'dealt'))) / (t || 1)).toFixed(0)}${odd}`, 26);
      }).join(''));
    } else if (what.startsWith('ch:')) {
      for (const w of who) { const L = R.filter(r => r.who === w); const by = {}; for (const r of L) r.fights.forEach((f, i) => (by[`${i}:${f.beat}`] ||= []).push(f)); console.log(pad(w) + `${L.filter(r => r.won).length}/${L.length}  ` + Object.entries(by).map(([k, F]) => `${k} ${avg(F.map(f => f.t)).toFixed(0)}s/${avg(F.map(f => f.taken)).toFixed(0)}hp/${Math.round(avg(F.map(f => f.hp)) * 100)}%`).join('  ')); }
    } else {
      const cols = who.filter(w => R.some(r => r.who === w));
      console.log(pad('win% sec dmg', 14) + cols.map(w => pad(w, 15)).join(''));
      for (const n of names) console.log(pad(n, 14) + cols.map(w => { const L = R.filter(r => r.who === w && r.name === n), F = L.flatMap(r => r.fights); return pad(`${Math.round(avg(L.map(r => +r.won)) * 100)}% ${avg(F.map(f => f.t)).toFixed(0)}s ${avg(F.map(f => f.taken)).toFixed(0)}`, 15); }).join(''));
    }
  }
  const sum = key => { const T = {}; for (const r of res) for (const [k, m] of Object.entries(r[key])) { const t = T[k] ||= { n: 0, dmg: 0 }; t.n += m.n; t.dmg += m.dmg; } return Object.entries(T).sort((a, b) => b[1].dmg - a[1].dmg); };
  const miss = {}; for (const r of res) for (const k in r.missed || {}) miss[k] = (miss[k] || 0) + r.missed[k];
  if (Object.keys(miss).length) console.log('\nno touch button for', JSON.stringify(miss));
  if (A.moves) {
    for (const key of ['moves', 'hurt']) { const L = sum(key), tot = L.reduce((a, [, m]) => a + m.dmg, 0); console.log(`\n${key}`); for (const [k, m] of L.slice(0, 45)) console.log(pad(k, 26) + pad(m.n, 8) + pad((m.dmg / m.n).toFixed(1), 8) + (m.dmg / tot * 100).toFixed(1) + '%'); }
    const C = {}; for (const r of res) for (const f of r.fights) for (const k in f.counts) C[k] = (C[k] || 0) + f.counts[k];
    console.log('\ncounts', JSON.stringify(C));
  }
  process.exit(0);
}
