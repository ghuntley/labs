// The cast list: who appears, for how long, how they look and what they wear.
//   node tests/snow-crash/v2/cast.mjs [--out dir]     (after sets.mjs and voice.mjs)
// Writes cast.json, ranked by time on screen, and cast-recipes.json, a draft
// input for the kit's cast builder.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, GAME, OUT, game, args, write, packMeta, r2 } from './common.mjs';
import { script } from './voice.mjs';
import { NOTES, OFFSCREEN } from './cast-notes.mjs';

const { opt } = args(), dir = opt.out || OUT;
const read = f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const { CAST } = await game('js/world/cast.js');
const { CHAPTERS } = await game('story/chapters.js');
const voices = script().cast;
const lines = fs.readFileSync(path.join(OUT, 'voice.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

// ---------------------------------------------------------------- evidence from the script
const all = CHAPTERS.flatMap(c => c.beats.flatMap((b, bi) => b.lines.map(([page, who, text], i) => ({ id: `${c.n}.${bi}.${i}`, page, who, text }))));
function evidence(n) {
  const out = [];
  for (const t of n.cards || []) { const hit = all.filter(l => l.who === '~' + t); if (!hit.length) throw new Error('no card ' + t); for (const l of hit) out.push({ id: l.id, page: l.page, card: t, text: l.text }); }
  for (const q of n.lines || []) { const l = all.find(l => l.text.includes(q)); if (!l) throw new Error('no line ' + q); out.push({ id: l.id, page: l.page, speaker: l.who, text: l.text }); }
  return out;
}

// ---------------------------------------------------------------- the bodies used today
const art = fs.readFileSync(path.join(HERE, '../art/cast.py'), 'utf8');
const artOf = {};
for (const m of art.matchAll(/@who\ndef (\w+)\(\):\n([\s\S]*?)(?=\n@who|\ndef build)/g)) {
  const body = m[2].includes('hiro_base') ? art.slice(art.indexOf('def hiro_base'), art.indexOf('@who')) + m[2] : m[2];
  const fig = /Fig\('(\w+)'(?:, '(\w+)')?([^)]*)\)/.exec(body);
  artOf[m[1]] = { source: [fig[1], fig[2]].filter(Boolean), scale: +(/scale=([\d.]+)/.exec(fig[3])?.[1] || 1), note: /"""(.*?)"""/.exec(body)?.[1],
    colors: [...new Set(body.match(/#[0-9a-f]{6}/g) || [])], features: [...new Set([...body.matchAll(/f\.(goggles|glasses|beard|mustache|tattoo|mane|spikes|skirt|sleeves|antenna|grime|label|bulk|collar|pad|box)\(/g)].map(x => x[1]))] };
}
const bodies = fs.readdirSync(path.join(GAME, 'assets/cast')).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4));
const legacy = b => { const m = packMeta(`cast/${b}.bin`); return { body: b, height: r2(m.top), hip: r2(m.J[1]), vertices: m.nv, ...artOf[b] }; };

// ---------------------------------------------------------------- time on screen
const seen = {};
const see = (id, sec, scene, o = {}) => {
  const s = seen[id] ||= { seconds: 0, scenes: [], bodies: new Set(), poses: new Set(), props: new Set(), states: new Set(), crowd: 0 };
  if (o.crowd) { s.crowd += sec; return; }
  if (s.scenes.includes(scene)) return;
  s.seconds += sec; s.scenes.push(scene);
  if (o.body) s.bodies.add(o.body); if (o.pose) s.poses.add(o.pose); if (o.prop) s.props.add(o.prop); if (o.state) s.states.add(o.state);
};
const extraId = (b, meta) => (b === 'guard' ? (meta ? 'daemon' : 'sentry') : b);
for (const row of read('sets/index.json')) {
  const D = read('sets/' + row.file);
  if (D.kind === 'route') {
    for (const r of D.rides) {
      if (r.craft === 'plank') see(r.pov, r.seconds, r.id, { body: 'yt', pose: 'skate' });
      if (r.craft === 'bike') see('hiro', r.seconds, r.id, { body: 'hiro', pose: 'ride' });
      if (r.craft === 'metabike') see('hiro', r.seconds, r.id, { body: 'hirok', pose: 'ride' });
      if (r.craft === 'zodiac') see('hiro', r.seconds, r.id, { body: 'hiro', pose: 'crouch' });
      if (r.spawns.rival === 'chopper') see('raven', r.seconds, r.id, { body: 'raven', pose: 'ride' });
      if (r.params.poon) see('yt', r.seconds, r.id, { body: 'yt', pose: 'skate' });
      if (r.params.swarm) see('kourier', r.seconds, r.id, { body: 'kourier', pose: 'skate' });
    }
    continue;
  }
  for (const s of D.scenes) {
    if (D.use === 'shoot') continue;
    const body = id => (id === 'hiro' && D.metaverse ? 'hirok' : CAST[id]?.[0] || id);
    for (const [k, m] of Object.entries(s.marks)) {
      if (m.who === 'fido' || (D.use === 'stage' && s.params.kind === 'hack')) continue;
      const id = m.who || (k.startsWith('daemon') ? 'daemon' : null); if (!id) continue;
      see(CAST[id] ? id : extraId(id, D.metaverse), s.seconds, s.id, { body: m.body || body(id), pose: m.pose || (D.use === 'duel' ? 'guard' : 'walk'), prop: m.prop, state: m.bw || (id === 'yt' && D.metaverse) ? 'bw' : id === 'juanita' && s.params.cast === 'juanitaw' ? 'wired' : null });
    }
    for (const f of s.spawns || []) if (bodies.includes(D.use === 'duel' ? body(f.who) : f.who)) see(D.use === 'duel' && CAST[f.who] ? f.who : extraId(f.who, D.metaverse), s.seconds, s.id, { body: D.use === 'duel' ? body(f.who) : f.who, pose: D.use === 'duel' ? 'guard' : 'walk', prop: f.prop });
    for (const b of new Set(D.crowd.map(c => c.body))) see(extraId(b, D.metaverse), s.seconds, s.id, { crowd: true });
  }
}

// ---------------------------------------------------------------- voices
const talk = {};
for (const l of lines) { const t = talk[l.speaker] ||= { seconds: 0, lines: 0, fam: {}, scenes: new Set() }; t.seconds += l.duration; t.lines++; t.fam[l.family] = (t.fam[l.family] || 0) + 1; t.scenes.add(l.scene); }
const voiceOf = names => {
  const T = names.map(n => talk[n]).filter(Boolean); if (!T.length) return null;
  const fam = {}; for (const t of T) for (const [f, n] of Object.entries(t.fam)) fam[f] = (fam[f] || 0) + n;
  const v = voices[names[0]];
  return { speakers: names, seconds: Math.round(T.reduce((a, t) => a + t.seconds, 0)), lines: T.reduce((a, t) => a + t.lines, 0), manner: v.manner, description: v.voice,
    moods: Object.entries(fam).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]) };
};

// ---------------------------------------------------------------- assemble
const HEROES = ['hiro', 'yt', 'librarian', 'juanita', 'raven', 'fisheye', 'ng', 'enzo', 'rife'];
const SUPPORT = ['da5id', 'squeaky', 'lagos', 'jason', 'mom', 'eliot', 'chuck', 'vitaly', 'swordsman', 'sushik', 'lee', 'falabala'];
for (const id in CAST) if (!NOTES[id]) throw new Error('no notes for ' + id);
for (const b of bodies) if (!NOTES[b] && b !== 'hirok' && b !== 'guard') throw new Error('no notes for body ' + b);

const cast = [], recipes = {}, used = new Set();
for (const [id, n] of Object.entries(NOTES)) {
  const speakers = (CAST[id]?.[1] || []).filter(s => s !== 'Ky'); // Ky is a separate voice that borrows the lieutenant's body
  speakers.forEach(s => used.add(s));
  const v = voices[speakers[0]], s = seen[id] || { seconds: 0, scenes: [], bodies: new Set(), poses: new Set(), props: new Set(), states: new Set(), crowd: 0 };
  const body = n.body || CAST[id]?.[0] || id, voice = voiceOf(speakers);
  const tier = HEROES.includes(id) ? 'hero' : SUPPORT.includes(id) ? 'support' : 'extra';
  const age = n.age ?? v?.age, sex = n.sex ?? v?.sex;
  const { cards, lines: quoted, kit, body: shared, ...rest } = n;
  cast.push({ id, ...rest, ...(n.extra ? {} : { sex, age }), tier, seconds: Math.round(s.seconds), crowdSeconds: Math.round(s.crowd) || undefined, scenes: s.scenes,
    poses: [...s.poses], props: [...new Set([...(n.props || []), ...s.props])], states: [...s.states], voice, evidence: evidence(n),
    legacy: { ...legacy(body), ...(s.bodies.size > 1 ? { also: [...s.bodies].filter(b => b !== body).map(legacy) } : {}), ...(CAST[id]?.[2] ? { options: CAST[id][2] } : {}) } });
  recipes[id] = { ...(n.extra ? {} : { sex, age }), tier, ...kit };
}
cast.sort((a, b) => b.seconds - a.seconds || (b.crowdSeconds || 0) - (a.crowdSeconds || 0));
cast.forEach((c, i) => { c.rank = i + 1; });

const offscreen = Object.keys(voices).filter(n => !used.has(n) && talk[n]).map(n => {
  const { cards, ...rest } = OFFSCREEN[n] || {};
  return { speaker: n, ...rest, sex: voices[n].sex, age: voices[n].age, scenes: [...talk[n].scenes], voice: voiceOf([n]), evidence: evidence({ cards }) };
}).sort((a, b) => b.voice.seconds - a.voice.seconds);

write(path.join(dir, 'cast.json'), { note: 'seconds: time on screen in scenes where the figure is present. Descriptions paraphrase the novel; `guess` lists traits it leaves open.', cast, offscreen });
write(path.join(dir, 'cast-recipes.json'), { defaults: { tier: 'extra' }, cast: recipes });
console.log(`${cast.length} on screen, ${offscreen.length} voices off screen`);
console.log(cast.slice(0, 24).map(c => `${c.id} ${(c.seconds / 60).toFixed(1)}m`).join(', '));
