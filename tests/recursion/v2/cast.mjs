// The cast list: one entry per person, with every look the game uses.
//   node tests/recursion/v2/cast.mjs [--out dir]
// Joins core/cast.js, the old build table (art/cast_build.py), the voice casting (voice/cast.json),
// the art notes in cast-notes.mjs and measured screen time. Also writes cast-recipe.json for the kit.
import fs from 'node:fs';
import path from 'node:path';
import { CAST, CROWD } from '../../../games/recursion/core/cast.js';
import { hashStr } from '../../../games/recursion/core/util.js';
import { walk } from '../../../games/recursion/core/game.js';
import { HERE, chapters, packMeta, write, isMain, r2 } from './lib.mjs';
import { PEOPLE, UNUSED } from './cast-notes.mjs';
import { measure } from './screentime.mjs';
import { voiceLines } from './voices.mjs';

// The CAST table of art/cast_build.py, read without running Python.
export function oldBuild() {
  const src = fs.readFileSync(path.join(HERE, '../art/cast_build.py'), 'utf8'), out = {};
  for (const [, id, body] of src.matchAll(/^ {4}'(\w+)': dict\((.*)\),\s*$/gm)) {
    const json = '{' + body.replace(/(\w+)=/g, '"$1":').replace(/'/g, '"').replace(/\(/g, '[').replace(/\)/g, ']') + '}';
    out[id] = JSON.parse(json);
  }
  return out;
}

// Hero quality costs about 1.2 MB a look, so only the looks seen longest keep it.
const HERO_SEC = 240, SUPPORT_SPEAK_SEC = 8;
const MB = { hero: 1.2, support: 0.5, extra: 0.15 };
const tierFor = (p, look, t) => (p.tier === 'hero' ? ((t.est || 0) >= HERO_SEC || look === Object.keys(p.looks)[0] ? 'hero' : 'support') : p.tier === 'support' && (t.speak || 0) < SUPPORT_SPEAK_SEC ? 'extra' : p.tier);

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(a[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k]; return o; };

export async function castList(time) {
  time ||= await measure();
  const build = oldBuild(), voices = JSON.parse(fs.readFileSync(path.join(HERE, '../voice/cast.json'), 'utf8')), lines = voiceLines();
  const use = {};
  const note = (look, f) => f(use[look] ||= { scenes: new Set(), poses: new Set(), sets: new Set(), dates: new Set() });
  for (const ch of await chapters()) for (const sc of ch.scenes) {
    const at = {};
    const put = (who, look, pose) => { at[who] = look; note(look, u => { u.scenes.add(`${ch.n}.${sc.id}`); u.sets.add(sc.set); u.dates.add(sc.date); u.poses.add(pose || 'idle'); }); };
    for (const c of [sc.play, ...sc.cast]) put(c.who, c.look, c.pose);
    for (const st of sc.steps) {
      for (const b of [...walk(st.body), ...walk(st.pre), ...(st.spots || []).flatMap(s => [...walk(s.body)])]) {
        if (b.c === 'enter') { const [w, l] = b.a[0].split('/'); put(w, l || w); }
        if (b.c === 'pose' && at[b.a[0]]) note(at[b.a[0]], u => u.poses.add(b.a[1]));
      }
      if (st.engine === 'sneak') { put('sec', 'sec', 'patrol'); note(sc.play.look, u => u.poses.add('sneak')); }
      if (st.engine === 'run' && ['foot', 'kayak'].includes(st.cfg.mode)) { note(sc.play.look, u => u.poses.add(st.cfg.mode === 'foot' ? 'run' : 'kayak')); if (st.cfg.chase) put(st.cfg.chase, st.cfg.chase, 'run'); }
    }
  }
  const old = look => {
    const c = CAST[look]; if (!c) return undefined;
    const b = build[c.body] || {}, m = packMeta(`cast/${b.mesh || c.body}.bin`);
    return { body: c.body, mesh: b.mesh || c.body, avatar: b.src, eyeHeight: r2(m.eye[1] * (c.h || 1)), top: c.dye || b.top?.[0], legs: c.dye2 || b.legs?.[0], hair: b.hair, beard: b.beard, scale: c.h, hunch: c.hunch, wear: c.wear };
  };
  const people = [], recipe = { defaults: { tier: 'support' }, cast: {} }, covered = new Set();
  for (const [id, p] of Object.entries(PEOPLE)) {
    const speakers = p.speakers || [id], v = voices[speakers[0]], mine = lines.filter(l => speakers.includes(l.speaker));
    const looks = Object.entries(p.looks).map(([look, l]) => {
      covered.add(look); const t = time.looks[look] || {}, u = use[look];
      return { look, kit: look === Object.keys(p.looks)[0] ? id : `${id}:${look}`, tier: tierFor(p, look, t), age: l.age ?? p.age, ...(l.minor ? { minor: true } : {}), when: l.when, wear: l.wear, pages: l.pages, tattoos: l.tattoos, style: l.style, note: l.note, ...(l.extra ? { proposed: true } : {}),
        sec: t.est || 0, speakSec: t.speak || 0, lines: lines.filter(x => x.look === look).length,
        scenes: [...(u?.scenes || [])], sets: [...(u?.sets || [])], poses: [...(u?.poses || [])], old: old(look) };
    });
    const sum = k => r2(looks.reduce((s, l) => s + l[k], 0));
    people.push({ id, name: p.name, role: p.role, tier: p.tier, sex: p.sex, age: p.age, height: p.height, about: p.about, pages: p.pages || [], rest: p.rest, style: p.style,
      speakers, voice: v ? v.design.replace(/^(Fe)?[Mm]ale voice\. /, '').replace(/ (Clean studio|Calm, grounded).*$/, '') : undefined,
      sec: sum('sec'), speakSec: sum('speakSec'), lines: mine.length, voiceSec: r2(mine.reduce((s, l) => s + l.duration, 0)), looks });
    // first look is the default costume
    const [[first, f], ...rest] = Object.entries(p.looks);
    const base = merge({ seed: hashStr(id) % 100000, sex: p.sex, age: f.age ?? p.age, height: p.height, tier: p.tier }, merge(p.kit, f.kit));
    base.tags = [first]; base.tier = looks[0].tier;
    if (rest.length) base.costumes = Object.fromEntries(rest.map(([k, l]) => [k, { age: l.age ?? p.age, ...l.kit, tier: looks.find(q => q.look === k).tier, tags: [k] }]));
    // Under 18 the kit keeps a fixed cover under the clothes; colour it to match.
    for (const c of [base, ...Object.values(base.costumes || {})]) if (c.age < 18) {
      const [top, bottom] = c.attire.items.map(i => i.hex || i.color);
      Object.assign(c, { minor: true, cover: { top, bottom } });
    }
    recipe.cast[id] = base;
  }
  for (const look of Object.keys(CAST)) if (!covered.has(look) && !UNUSED[look] && !CROWD.includes(look)) throw new Error('no notes for look ' + look);
  people.sort((a, b) => b.sec - a.sec);
  recipe.cast.crowd = { count: 8, tier: 'extra', sex: ['m', 'f'], age: [20, 65] };
  const heard = [...new Set(lines.map(l => l.speaker))].filter(s => !people.some(p => p.speakers.includes(s)));
  const budget = {}; for (const p of people) for (const l of p.looks) budget[l.tier] = (budget[l.tier] || 0) + 1;
  budget.crowd = recipe.cast.crowd.count; budget.estMB = r2(Object.entries(MB).reduce((s, [k, m]) => s + m * (budget[k] || 0), 0) + budget.crowd * 0.1);
  return { list: { note: 'Generated by tests/recursion/v2/cast.mjs. sec and speakSec are estimated seconds on screen. `kit` on each look is its id in cast-recipe.json. estMB assumes every costume costs a full figure.',
    budget, people, crowd: CROWD.map(c => ({ look: c, old: old(c) })), unused: UNUSED, voiceOnly: heard }, recipe };
}

if (isMain(import.meta.url)) {
  const { list, recipe } = await castList();
  write('cast.json', list); write('cast-recipe.json', recipe);
}
