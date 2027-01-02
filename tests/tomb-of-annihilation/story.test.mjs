import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { compile } from './story/compile.mjs';
import { BOOK, spot, converse, campaign, walk, host } from './drive.mjs';
import { SITES, CHAPTERS } from '../../games/tomb-of-annihilation/story/index.js';
import { NAMES } from '../../games/tomb-of-annihilation/story/cast.js';
import * as R from '../../games/tomb-of-annihilation/js/rules.js';
import * as D from '../../games/tomb-of-annihilation/js/data.js';
import { makeTrial } from '../../games/tomb-of-annihilation/js/trials.js';
import { buildLayout, THEME_NAMES, PROPS, WILDS, figureFor } from '../../games/tomb-of-annihilation/js/world.js';
import { LOOKS, heroLook, folk } from '../../games/tomb-of-annihilation/js/looks.js';
import { ENVS } from '../../games/tomb-of-annihilation/js/envs.js';
import { TRACKS } from '../../games/tomb-of-annihilation/js/tracks.js';
import { rng } from '../../games/tomb-of-annihilation/js/util.js';

const game = f => new URL('../../games/tomb-of-annihilation/' + f, import.meta.url);
const dir = fileURLToPath(new URL('./story/', import.meta.url));
const SRC = compile(readdirSync(dir).filter(f => f.endsWith('.txt')).sort().map(f => dir + f));
const head = f => { const b = gunzipSync(readFileSync(game('assets/' + f))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };
const each = f => { for (const s of Object.values(BOOK)) for (const sp of s.spots) walk(sp.body, n => f(n, s, sp)); };
const hero = o => ({ ...R.defaultHero(), ...o });

test('compiled chapters match their sources', () => {
  assert.deepEqual(SRC.errors, []);
  for (const c of SRC.chapters) assert.equal(readFileSync(game(`story/${c.id}.js`), 'utf8'), 'export default ' + JSON.stringify(c) + ';\n', `${c.id} is stale: run node tests/tomb-of-annihilation/story/compile.mjs`);
  assert.equal(Object.keys(R.CHAPTER_START).length, 8);
  for (const [ch, [site]] of Object.entries(R.CHAPTER_START)) assert.equal(SITES[site].ch, ch);
});

test('every chapter of the book is covered', () => {
  const pages = new Set();
  for (const s of Object.values(BOOK)) for (const m of (s.pages || '').matchAll(/(\d+)(?:-(\d+))?/g)) for (let p = +m[1]; p <= +(m[2] || m[1]); p++) pages.add(p);
  for (const [a, b] of [[15, 27], [41, 90], [91, 110], [111, 124], [125, 189]]) {
    let n = 0; for (let p = a; p <= b; p++) if (pages.has(p)) n++;
    assert.ok(n >= (b - a) * 0.5, `pages ${a}-${b}: only ${n} covered`);
  }
  assert.equal(R.SHRINES.length, 9);
});

test('every line is directed and voiced', () => {
  for (const [ch, lines] of Object.entries(SRC.lines)) {
    const index = JSON.parse(readFileSync(game(`assets/voice/${ch}.json`), 'utf8')), size = statSync(game(`assets/voice/${ch}.bin`)).size;
    for (const l of lines) {
      assert.ok(NAMES[l.w], l.w); assert.ok(!/[{}[\]<>]/.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.3 && dur < 30 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
    }
  }
});

test('every reference in the story resolves', () => {
  const flags = new Set();
  each(n => { for (const t of (n.fx || '').split(' ')) if (t[0] === '+') flags.add(t.slice(1)); });
  const kinds = { item: D.ITEMS, charm: { ...D.CHARMS, random: 1 }, god: D.GODS, cube: { ...D.GODS, ninth: 1 }, ally: D.ALLIES, reveal: { ...SITES, random: 1 }, guide: { ...D.GUIDES, none: 1 }, gift: D.GIFTS, romance: D.COMPANIONS, friend: D.COMPANIONS };
  const cond = (c, s) => { for (let t of (c || '').split(/[|&]/).filter(Boolean)) {
    t = t.replace(/^!/, ''); let m;
    if ((m = t.match(/^done:(\w+)$/))) assert.ok(spot(s.id, m[1]), `${s.id}: ${t}`);
    else if ((m = t.match(/^has:(\w+)$/))) assert.ok(D.ITEMS[m[1]], t);
    else if ((m = t.match(/^god:(\w+)$/))) assert.ok(D.GODS[m[1]], t);
    else if (/[=]/.test(t) || ['guide', 'romance', 'late'].includes(t)) continue;
    else assert.ok(flags.has(t), `${s.id}: flag ${t} is never set`);
  } };
  each((n, s, sp) => {
    const at = `${s.id}.${sp.id}`;
    if (n.fight) for (const f of n.fight.split(' ')) assert.ok(D.FOES[f], `${at}: ${f}`);
    if (n.play) assert.ok(makeTrial(n.play), `${at}: ${n.play}`);
    if (n.go) assert.ok(SITES[n.go], `${at}: ${n.go}`);
    if (n.jump) assert.ok(spot(s.id, n.jump), `${at}: ${n.jump}`);
    if (n.ui) assert.ok(['shop', 'arcane', 'shrines', 'eve', 'moment', 'credits'].includes(n.ui), n.ui);
    if (n.vfx) assert.ok(['shake', 'shatter', 'teleport'].includes(n.vfx), n.vfx);
    if (n.ck) assert.ok(D.SKILLS[n.ck[0]], n.ck[0]);
    cond(n.if, s);
    for (const t of (n.fx || '').split(/\s+/).filter(Boolean)) {
      let m;
      if ((m = t.match(/^(bond|love):(\w+)[+-]\d+$/))) assert.ok(D.COMPANIONS[m[2]], t);
      else if ((m = t.match(/^(\w+):(\w+)$/))) assert.ok(kinds[m[1]]?.[m[2]], `${at}: ${t}`);
      else assert.ok(/^[+-]\w+$|^(xp|gold|hp|bondall|day|sup|pot|eyes|key)[+-]\d+$|^(heal|sick|clue)$/.test(t) || D.TRAITS[t], `${at}: ${t}`);
    }
  });
  for (const s of Object.values(BOOK)) for (const sp of s.spots) {
    cond(sp.if, s);
    if (s.id === 'camp' || s.id === 'wilds' || sp.id === 'enter' || sp.hidden) continue;
    assert.ok(sp.label && (PROPS[sp.look] || LOOKS[figureFor(sp.look)]), `${s.id}.${sp.id}: ${sp.look}`);
  }
  for (const c of D.PARTY) for (const k of ['1', '2', '3', '4', '_idle', '_meal', '_train', '_stars', '_gift', '_gift2', '_hit', '_hurt', '_win', '_no']) assert.ok(spot('camp', c + k), c + k);
  for (const k in D.PAIRS) assert.ok(spot('camp', 'pair_' + k));
  for (const k of ['lost', 'lowsup', 'lvlup', 'cubefound', 'defeat', 'rest', 'night', 'ambush', 'robbed']) assert.ok(spot('wilds', k), k);
});

test('every place can be built, walked and reached', () => {
  const models = new Set(['nature', 'town', 'tomb', 'arms', 'landmarks', 'wilds'].flatMap(k => Object.keys(head(`kit/${k}.bin`).models)));
  assert.deepEqual(Object.keys(head('kit/wilds.bin').models).sort(), [...WILDS].sort());
  const check = L => {
    for (const it of L.items) assert.ok(models.has(it.m), `${L.id}: no model ${it.m}`);
    assert.ok(ENVS[L.env], `${L.id}: ${L.env}`); assert.ok(TRACKS[L.music], `${L.id}: ${L.music}`);
  };
  for (const s of Object.values(BOOK)) {
    if (s.id === 'wilds') continue;
    assert.ok(THEME_NAMES.includes(s.theme), s.theme);
    const L = buildLayout(s); check(L);
    const st = L.confine({ ...L.start }); assert.ok(Math.hypot(st.x - L.start.x, st.z - L.start.z) < 0.01, `${s.id} start blocked`);
    for (const sp of Object.values(L.spots)) {
      if (sp.fig) assert.ok(LOOKS[sp.fig], sp.fig);
      const a = L.approach(sp, L.start), e = L.route(st.x, st.z, a.x, a.z).at(-1);
      assert.ok(Math.hypot(e.x - sp.x, e.z - sp.z) - sp.r < 2.4, `${s.id}.${sp.id} out of reach`);
    }
  }
  for (const k of ['race', 'run', 'cart', 'flight']) check(buildLayout({ id: 'course-' + k, theme: 'course:' + k }));
  for (const t in TRACKS) assert.ok(existsSync(game(`assets/audio/${t}.mp3`)));
});

test('everyone has a body and the clothes they wear exist', () => {
  const frames = Object.fromEntries(Object.keys(D.LOOK.frames).map(f => [f, head(`cast/${f}.bin`).parts]));
  const arms = head('kit/arms.bin').models, clips = head('anims.bin').clips;
  for (const id of [...Object.keys(D.FOES), ...Object.keys(D.ALLIES), ...Object.keys(D.GUIDES), ...D.PARTY]) assert.ok(LOOKS[id], `no look for ${id}`);
  const all = Object.entries(LOOKS);
  for (const race in D.ANCESTRY) for (const cls in D.CLASSES) for (const f in D.LOOK.frames) for (const extra in D.LOOK.extra) all.push([`${race}/${cls}`, heroLook(hero({ race, cls, look: { ...R.defaultHero().look, f, extra, beard: 'beard' } }))]);
  for (const hair in D.LOOK.hair) for (const f in D.LOOK.frames) all.push([hair, heroLook(hero({ look: { ...R.defaultHero().look, f, hair } }))]);
  for (let i = 0; i < 40; i++) all.push(['folk', folk('folk' + i)]);
  for (const [id, L] of all) {
    if (L.body) { assert.ok(existsSync(game(`assets/cast/${L.body}.bin`)), `${id}: ${L.body}`); continue; }
    for (const p of [...[].concat(L.wear), ...L.x, ...(L.hair ? ['h_' + L.hair] : [])]) assert.ok(frames[L.f][p], `${id}: ${L.f} has no ${p}`);
    for (const a of L.arm || []) if (a) assert.ok(arms[a], `${id}: ${a}`);
    for (const k of ['idle', 'walk', 'guard']) if (L[k]) assert.ok(clips[L[k]], `${id}: ${L[k]}`);
  }
  for (const a of Object.values(D.ABIL)) if (a.anim) assert.ok(clips[a.anim], a.anim);
});

test('the whole campaign can be played from start to finish', () => {
  const S = R.newGame(undefined, 5);
  const g = host(S, { quick: true, on: (e, g) => { if (e.type === 'save') assert.ok(R.validGame(JSON.parse(g.snapshot()))); } });
  for (let i = 0; i < 200000 && g.mode !== 'end'; i++) { g.step(1 / 30); g.pump(); }
  assert.equal(g.mode, 'end'); assert.equal(S.site, 'epilogue');
  assert.ok(S.flags.cured && S.flags.won); assert.equal(S.cubes.length, 9); assert.equal(S.key, 5);
  assert.ok(S.lvl >= 10 && S.day < 100, `level ${S.lvl} day ${S.day}`);
  assert.ok(g.count.fightStart > 20 && g.count.trialStart > 8);
  for (const id of ['orolunga', 'omu', 'fane', 'nursery']) assert.ok(g.seen.includes(id), id);
});

test('random choices still reach the end, and every chapter start leads there', () => {
  for (let i = 1; i <= 6; i++) { const S = R.newGame(hero({ gender: Object.keys(D.GENDERS)[i % 5] }), i); campaign(S, { r: rng(i) }); assert.ok(S.credits, `seed ${i} stuck at ${S.site}`); }
  for (const [site, lvl] of Object.values(R.CHAPTER_START)) { const S = R.startAt(site, undefined, 3); assert.equal(S.lvl, lvl); campaign(S); assert.ok(S.credits, `from ${site} stuck at ${S.site}`); }
});

test('every conversation in every place ends', () => {
  for (const s of Object.values(BOOK)) {
    if (s.id === 'camp' || s.id === 'wilds') { for (const sp of s.spots) for (let i = 1; i < 4; i++) converse(R.startAt('omu', undefined, i), s.id, sp, { r: rng(i), loose: true }); continue; }
    for (let i = 1; i < 5; i++) {
      const S = R.startAt(s.id, undefined, i); S.gold = 2000; R.arrive(S, s.id); const r = rng(i * 31);
      const e = spot(s.id, 'enter'); if (e) converse(S, s.id, e, { r });
      for (let k = 0; k < 4; k++) for (const sp of R.spotsAt(S, s)) if (!R.isExit(sp)) converse(S, s.id, sp, { r });
      if (SITES[s.id].god) assert.ok(S.cubes.includes(SITES[s.id].god), `${s.id} gave no cube`);
    }
  }
});

test('errands are remembered and earlier choices count', async () => {
  const { Battle } = await import('../../games/tomb-of-annihilation/js/battle.js');
  const flags = new Set(); each(n => { for (const t of (n.fx || '').split(' ')) if (t[0] === '+') flags.add(t.slice(1)); });
  for (const c of [...D.LEADS.flatMap(l => [l[1], l[2]]), ...D.FOREWARNED.map(f => f[0])]) for (const t of c.split('|')) {
    const [k, v] = t.split(':');
    if (k === 'done') assert.ok(spot(...v.split('.')), t); else if (k === 'has') assert.ok(D.ITEMS[v], t); else if (k === 'seen') assert.ok(SITES[v], t);
    else if (!t.includes('=')) assert.ok(flags.has(t), t);
  }
  for (const f of D.FOREWARNED) assert.ok(D.FOES[f[1]] && D.STATUS[f[2]], f[1]);
  const S = R.startAt('temple', undefined, 2); R.arrive(S, 'temple');
  assert.deepEqual(R.leads(S), []);
  converse(S, 'temple', spot('temple', 'zhanthi'));
  assert.equal(R.leads(S)[0].done, false); assert.ok(R.spotsAt(S, BOOK.temple).some(s => s.id === 'zhanthi'));
  S.flags.proof = 1; const gold = S.gold; converse(S, 'temple', spot('temple', 'zhanthi'));
  assert.ok(S.gold > gold); assert.equal(R.leads(S)[0].done, true);
  converse(S, 'temple', spot('temple', 'wakanga'));
  assert.equal(new R.Talk(S, BOOK.temple, spot('temple', 'wakanga')).step().k, 'ui', 'Wakanga keeps trading');
  S.flags.knowatropal = 1;
  const B = new Battle(S, ['atropal', 'soulmonger']); assert.ok(B.units.find(u => u.id === 'atropal').st.mark); assert.equal(B.edges.length, 1);
});

test('romance is optional and respects each companion', () => {
  for (const g in D.GENDERS) assert.ok(D.PARTY.filter(c => R.canLove({ hero: { gender: g } }, c)).length >= 3, g);
  const court = (c, gender, want) => {
    const S = R.newGame(hero({ gender }), 1); S.bond[c] = 60; S.campDay = 10;
    for (let i = 0; i < 5; i++) {
      const id = R.talkFor(S, c); if (!id) break;
      const t = new R.Talk(S, BOOK.camp, spot('camp', id), { loose: true });
      for (;;) {
        const n = t.step(); if (n.k === 'end') break;
        if (n.k === 'choice') { const love = o => o.c.heart || /romance:/.test(o.c.fx || ''); const o = ((want === true || (want === 'ask' && id !== c + '3') || (want === 'ask' && !t.jumped)) && n.opts.find(love)) || n.opts.find(o => !love(o)); t.choose(o.i); }
      }
      R.talked(S, c, id);
    }
    return S;
  };
  for (const c of D.PARTY) {
    const g = D.COMPANIONS[c].loves?.[0] || 'agender';
    assert.equal(court(c, g, true).romance, c);
    const f = court(c, g, false); assert.equal(f.romance, ''); assert.equal(f.stage[c], 3);
    const d = court(c, g, 'ask'); assert.equal(d.romance, ''); assert.ok(d.friend[c], c);
  }
  assert.equal(court('tamsin', 'man', true).romance, '');
  assert.equal(court('dengo', 'woman', true).romance, '');
});

test('each recording is cut whole from its pack', async () => {
  const { Voices } = await import('../../games/tomb-of-annihilation/js/voice.js');
  const v = new Voices(), data = Uint8Array.from([1, 1, 1, 2, 2, 3, 3, 3, 3]).buffer;
  v.live.set('port', { n: 'port', data, index: { a: [0, 3, 1, 'az'], b: [3, 2, 1, 'az'], c: [5, 4, 1, 'az'] } });
  const c = { decodeAudioData: b => Promise.resolve([...new Uint8Array(b)]) };
  assert.deepEqual(await v.decode(c, 'a'), [1, 1, 1]); assert.deepEqual(await v.decode(c, 'b'), [2, 2]); assert.deepEqual(await v.decode(c, 'c'), [3, 3, 3, 3]);
  assert.equal(v.level('a', 0.05), 1);
});

test('every beast with a jaw can open it', async () => {
  const { decode } = await import('../../games/tomb-of-annihilation/js/pack.js');
  const { freeJaw } = await import('../../games/tomb-of-annihilation/js/gfx/jaw.js');
  let jaws = 0;
  for (const f of readdirSync(game('assets/cast')).filter(f => f.endsWith('.bin') && !/^f.\.bin$/.test(f))) {
    const b = gunzipSync(readFileSync(game('assets/cast/' + f))), pk = decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const j = pk.bones.indexOf('jaw'); if (j < 0 || !['quad', 'serpent'].includes(pk.rig)) continue;
    const v = freeJaw(pk), n = v.kind.length; jaws++;
    assert.ok(v.maw, `${f}: no mouth`);
    let held = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0; for (let k = 0; k < 4; k++) { sum += v.sw[i * 4 + k]; if (v.si[i * 4 + k] === j && v.sw[i * 4 + k] > 200) held++; }
      assert.ok(Math.abs(sum - 255) <= 2, `${f}: weights of ${i}`);
    }
    assert.ok(held > 30, `${f}: jaw holds ${held}`);
    assert.ok(v.pos.every(Number.isFinite) && v.tri.every(i => i < n), f);
  }
  assert.ok(jaws > 15);
});

test('feathers and wing membranes get shape and their own coordinates', async () => {
  const { decode } = await import('../../games/tomb-of-annihilation/js/pack.js');
  const { dressPlumage, FEATHER, MEMBRANE } = await import('../../games/tomb-of-annihilation/js/gfx/plumage.js');
  const seen = {};
  for (const f of readdirSync(game('assets/cast')).filter(f => f.endsWith('.bin') && !/^f.\.bin$/.test(f))) {
    const b = gunzipSync(readFileSync(game('assets/cast/' + f))), pk = decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    const v = dressPlumage(pk.v); if (!v.plumed) continue;
    const n = v.kind.length;
    assert.ok(v.pos.every(Number.isFinite) && v.tri.every(i => i < n), f);
    for (let i = pk.v.kind.length; i < n; i++) {
      seen[f] = v.kind[i];
      assert.ok(Math.abs(v.sw[i * 4] + v.sw[i * 4 + 1] + v.sw[i * 4 + 2] + v.sw[i * 4 + 3] - 255) <= 2, `${f}: weights of ${i}`);
    }
  }
  assert.equal(seen['kingfeathers.bin'], FEATHER); assert.equal(seen['dragon.bin'], MEMBRANE);
});
