#!/usr/bin/env node
// Names the game uses today for materials, clips, poses, props, creatures, effects and looks,
// with how much each is used and a suggested kit counterpart: inventory/names.json.
//   node tests/red-rising/v2/names.mjs
import fs from 'node:fs';
import path from 'node:path';
import { HERE, asset, source, pack, list, model, write, survey, scenes, steps, sceneLines, round, plain, isMain } from './lib.mjs';
import * as MAP from './mapping.mjs';
import { MOODS } from './voices.mjs';
import { ALBEDO, SKIES } from '../../../games/red-rising/js/gfx/baked.js';
import { DEPTH } from '../../../games/red-rising/js/gfx/relief.js';
import { LOOKS, lookFor } from '../../../games/red-rising/js/looks.js';
import { SOLID } from '../../../games/red-rising/js/world.js';
import { CROWDS } from '../../../games/red-rising/js/cast.js';
import { T, SURFACES } from '../../../games/red-rising/js/tuning.js';

const art = f => fs.readFileSync(path.join(HERE, '../art', f), 'utf8');
// A literal table read out of a source file that cannot be imported here.
const literal = (src, re) => { const m = src.match(re); if (!m) throw new Error(`not found: ${re}`); return new Function(`return (${m[1]})`)(); };
const block = (src, head) => { const i = src.indexOf(head); if (i < 0) throw new Error(`not found: ${head}`); return src.slice(i, src.indexOf('\n};', i) + 3); };
const kb = f => Math.round(fs.statSync(asset(f)).size / 1024);
const byUse = (o, k = 'screenS') => Object.fromEntries(Object.entries(o).sort((a, b) => (b[1][k] || 0) - (a[1][k] || 0) || a[0].localeCompare(b[0])));

const SPECIAL = {
  glow: ['emissive', 'Unlit glow from vertex colour, scaled by the mood'], thrust: ['emissive', 'Same as glow'], pane: ['emissive', 'Lit window glass'],
  holo: ['hologram', 'Animated holographic display'], vista: ['unlit', 'Painted view through a window'], facade: ['surface', 'Tower curtain wall with lit windows'],
  grid: ['emissive', 'Glowing simulation grid'], lava: ['emissive', 'Flowing molten rock'], glass: ['glass', 'Dark reflective glass'], gloss: ['standard', 'Glossy paint or ceramic'],
  steel: ['standard', 'Bare metal tinted by vertex colour; gold trim uses it too'], leaf: ['foliage', 'Alpha-tested foliage with wind'], banner: ['cloth', 'Waving banner'],
  tent: ['cloth', 'Canvas'], fur: ['cloth', 'Fur'], pool: ['water', 'Still water'], skin: ['creature', 'Hide with warm scatter'], ice: ['surface', 'Ice'], peak: ['rock', 'Distant snow-capped rock'], plain: ['standard', 'Matte paint'],
};
const kindOf = n => (/metal|iron|rust/.test(n) ? 'metal' : /concrete|marble|floor|plaster/.test(n) ? 'slab' : /wood|panel|planks|timber|boards|raw/.test(n) ? 'wood' : /wool|fleece|leather|brocade|carpet/.test(n) ? 'soft'
  : /snow|drift|trodden|firn|mud|forest|grass|stubble|needles|meadow|turf|mars|dirt|scree|chips/.test(n) ? 'ground' : /rock|cliff|cave|basalt|bark|scan|cragface/.test(n) ? 'wild' : 'stone');

// Game events that draw an effect, and the kit effect suggested for each.
const EVENTS = {
  hit: 'hit', kill: 'hit_heavy', clash: 'block_sparks', block: 'block_sparks', break: 'shield_break', perfect: 'energy_ring', slam: 'dust_ring', bolt: 'lightning', fury: 'shockwave',
  furyReady: 'buff', aid: 'heal', pick: 'pickup', gate: 'energy_burst', jump: 'dust_puff', land: 'land_dust', burst: 'dust_burst', heave: 'dust_puff', hurt: 'dust_burst',
  'impact:bolt': 'lightning', 'impact:rock': 'rock_fall', 'impact:arrow': 'impact_dirt', task: 'pickup', 'task:burn': 'fire_burst', lure: 'energy_ring',
  'sfx:blast': 'explosion_dirt', 'sfx:zap': 'shock_impact', 'sfx:crack': 'ground_crack', 'sfx:sizzle': 'sparks', 'sfx:clang': 'block_sparks', 'sfx:chime': 'pickup', 'sfx:howl': 'energy_ring', 'sfx:fire': 'burning_building',
  'rite:dig': 'impact_dirt', 'rite:cut': 'sparks', 'rite:fire': 'fire_burst', 'rite:dirge': 'energy_ring', 'rite:other': 'buff',
};
const AMBIENT = {
  hoofDust: 'footstep', vehicleDust: 'vehicle_dust', footDust: 'footstep', gravBoots: 'thrust_ion', surge: 'trail', gust: 'spindrift', speedMotes: 'speed_lines',
  drillSparks: 'sparks', lightning: 'lightning', pickupMotes: 'sparkles', checkpointRing: 'portal', firefly: 'glow', nerve: 'embers', wadeRipple: 'ripple', breath: 'breath',
};

export function main() {
  const S = survey(), view = source('view.js'), actors = source('gfx/actors.js'), mats = source('gfx/materials.js'), fxs = source('gfx/fx.js'), modes = source('modes.js');
  const layouts = [...S.layouts.values()].filter(e => e.uses.some(u => u.scene !== 'cross'));

  // ---- props
  const docs = {};
  for (const f of fs.readdirSync(path.join(HERE, '../art')).filter(f => f.endsWith('.py')))
    for (const m of art(f).matchAll(/^def (\w+)\(m\):\s*(?:"""([^"]*)""")?/gm)) docs[m[1]] = { src: f, about: m[2]?.replace(/\s+/g, ' ').trim() };
  const use = {}, matUse = {};
  const M = n => (matUse[n] ||= { models: new Set(), area: 0, screenS: 0, ground: 0 });
  const info = {};
  for (const n of list('kit')) {
    const md = model(n), area = {}; let tris = 0;
    for (const p of md.parts) {
      tris += p.idx.length / 3; let a = 0; const P = p.pos;
      for (let i = 0; i < p.idx.length; i += 3) {
        const [i0, i1, i2] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3];
        const ux = P[i1] - P[i0], uy = P[i1 + 1] - P[i0 + 1], uz = P[i1 + 2] - P[i0 + 2], vx = P[i2] - P[i0], vy = P[i2 + 1] - P[i0 + 1], vz = P[i2 + 2] - P[i0 + 2];
        a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      }
      area[p.mat] = (area[p.mat] || 0) + a; M(p.mat).models.add(n); M(p.mat).area += a;
    }
    info[n] = { md, area, tris };
  }
  for (const e of layouts) {
    const seen = new Set(), mseen = new Set();
    for (const it of e.L.items) {
      if (it.prim) { mseen.add(it.m); continue; }
      const u = (use[it.m] ||= { count: 0, screenS: 0, sets: new Set() }); u.count++;
      if (!seen.has(it.m)) { seen.add(it.m); u.screenS += e.time; u.sets.add(e.base); for (const m in info[it.m].area) mseen.add(m); }
    }
    for (const t of e.L.traffic || []) if (!seen.has(t[0])) { seen.add(t[0]); const u = (use[t[0]] ||= { count: 0, screenS: 0, sets: new Set() }); u.count++; u.screenS += e.time; u.sets.add(e.base); }
    if (e.L.ground) for (const m of [e.L.ground.a || 'snow', e.L.ground.b || 'drift', e.L.ground.rock || 'cliff']) { M(m).ground += e.time; mseen.add(m); }
    for (const x of e.L.extras) if (x.mat) mseen.add(x.mat);
    for (const m of mseen) M(m).screenS += e.time;
  }
  const props = {};
  for (const [n, { md, area, tris }] of Object.entries(info)) {
    const u = use[n], b = md.bounds, held = S.gear[n] || 0;
    props[n] = { category: MAP.category(n), about: docs[n]?.about, src: docs[n]?.src, size: plain([0, 1, 2].map(k => b[k + 3] - b[k])), bounds: plain(b), tris, kb: kb(`kit/${n}.bin`),
      materials: Object.keys(area).sort((x, y) => area[y] - area[x]), solid: SOLID[n], placed: u?.count || 0, sets: u ? [...u.sets] : [],
      screenS: round((u?.screenS || 0) + held, 1), heldS: held ? round(held, 1) : undefined, kit: MAP.NATURE[n], hold: MAP.HOLD[n],
      sockets: !n.startsWith('r_') && Object.keys(md.meta.marks || {}).length ? md.meta.marks : undefined };
  }

  // ---- materials
  const tex = art('textures.py'), srcOf = Object.fromEntries([...tex.matchAll(/'(\w+)': \('([\w:]+)'/g), ...tex.match(/ROOM = \{(.*)\}/)[1].matchAll(/'(\w+)': '(\w+)'/g)].map(m => [m[1], m[2]]));
  const SURF = literal(mats, /const SURF = (\{[\s\S]*?\n\});/), materials = {};
  for (const n of new Set([...Object.keys(ALBEDO), ...Object.keys(SPECIAL), ...Object.keys(matUse)])) {
    const u = M(n), sp = SPECIAL[n], [rough, metal, normal] = SURF[n] || [1, 0, 1], kind = ALBEDO[n] ? kindOf(n) : 'special';
    materials[n] = { kind, about: sp?.[1], source: srcOf[n], albedo: ALBEDO[n], ...(ALBEDO[n] ? { rough, metal, normal, relief: DEPTH[n] } : {}),
      models: u.models.size, areaM2: Math.round(u.area), groundS: u.ground ? round(u.ground, 1) : undefined, screenS: round(u.screenS, 1),
      kit: sp?.[0] || (kind === 'ground' ? 'terrain' : n.startsWith('scan') ? 'rock' : kind === 'soft' ? 'cloth' : 'surface'), surface: MAP.SURFACE[n] };
  }

  // ---- motion
  const anim = pack('anim.bin').meta, FACES = literal(block(actors, 'export const FACES'), /= (\{[\s\S]*\});/);
  const MOVES = literal(modes, /const MOVES = (\{.*\});/), HEAVY = literal(modes, /const HEAVY = (\{.*\});/), BOSS = literal(modes, /const BOSS = (\{[\s\S]*?\n\});/);
  const RITE = literal(source('sim.js'), /const RITE_POSE = (\{.*\});/);
  const emoS = {}; for (const s of scenes(false)) for (const [l] of sceneLines(s.scene.steps)) if (!l.n) emoS[l.e] = (emoS[l.e] || 0) + 1;
  const clipUse = {};
  const add = (c, v) => { clipUse[c] = (clipUse[c] || 0) + v; };
  for (const [c, v] of Object.entries({ ...S.poses })) if (anim.clips[c]) add(c, v);
  for (const [c, v] of Object.entries(S.moves)) add(c, v);
  for (const [c, v] of Object.entries({ hurt: 'hit', down: 'knock', roll: 'roll', block: 'shield', use: 'reach', crouch: 'hunker', jump: 'jump' })) add(v, S.acts[c] || 0);
  for (const [k, v] of Object.entries(S.crowds)) for (const c of CROWDS[k].clips) add(c, v / CROWDS[k].clips.length);
  const clips = Object.fromEntries(Object.entries(anim.clips).map(([n, c]) => [n, { dur: round(c.d, 3), frames: c.n, loop: !!c.l, speed: c.v, hit: c.h, useS: round(clipUse[n] || 0, 1),
    speaks: Object.keys(FACES).filter(e => FACES[e][1] === n).join(' ') || undefined, kit: MAP.CLIPS[n] ?? null }]));
  const poseSrc = block(actors, 'export const POSES'), over = literal(actors, /const OVER = new Set\((\[.*?\])\)/);
  const poses = {};
  for (const m of poseSrc.matchAll(/(?:^  \/\/ (.*)\n)?^  (\w+)\(P([^)]*)\)/gm)) poses[m[2]] = { kind: over.includes(m[2]) ? 'upper' : 'full', about: m[1], phase: /ph/.test(m[3]) || undefined, screenS: round(S.poses[m[2]] || 0, 1), kit: MAP.POSES[m[2]] ?? null };
  for (const [n, v] of Object.entries(S.poses)) poses[n] ||= { kind: 'clip', screenS: round(v, 1), kit: MAP.CLIPS[n] ?? null };
  const acts = Object.fromEntries(Object.entries(S.acts).map(([n, v]) => [n, { screenS: round(v, 1), kit: MAP.ACTS[n] ?? null }]));

  // ---- creatures
  const bsrc = Object.fromEntries([...art('beasts.py').matchAll(/'(\w+)': \((?:'(\w+)'|None), ([\d.]+), (?:'(\w+)'|None)\)/g)].map(m => [m[1], { source: m[2] || 'procedural', coat: m[4] }]));
  const beasts = Object.fromEntries(list('beast').map(n => {
    const m = pack(`beast/${n}.bin`).meta, u = S.beasts[n] || { present: 0, ridden: 0, scenes: new Set() };
    return [n, { ...bsrc[n], look: MAP.BEASTS[n]?.look, height: round(m.h), seat: plain(m.seat), tris: m.i[1] / 6, kb: kb(`beast/${n}.bin`) + kb(`beast/${n}.webp`), screenS: round(u.present, 1), riddenS: round(u.ridden, 1), scenes: [...u.scenes], kit: MAP.BEASTS[n]?.kit ?? null }];
  }));

  // ---- effects
  const rates = literal(fxs, /const rate = (\{[^}]*\})/), weather = literal(fxs, /const W = (\{[\s\S]*?\})\[kind\]/);
  const emitters = Object.fromEntries(Object.keys(rates).map(k => [k, { count: 0, screenS: 0, scales: [], kit: MAP.EMITTERS[k] }]));
  const skies = {};
  for (const e of layouts) {
    const seen = new Set();
    for (const f of e.L.fx) { const o = emitters[f.kind]; o.count++; o.scales.push(f.s); if (!seen.has(f.kind)) { seen.add(f.kind); o.screenS += e.time; } }
    for (const mood of e.moods) { const o = lookFor(mood, e.L), w = o.weather || (e.L.o.snow && !e.L.indoor ? 'snow' : null); if (w) skies[w] = (skies[w] || 0) + (e.looks[o.key] || 0); }
  }
  for (const o of Object.values(emitters)) { o.screenS = round(o.screenS, 1); o.scales = o.scales.length ? plain([Math.min(...o.scales), Math.max(...o.scales)]) : undefined; }
  const calls = {}; for (const m of (view + source('main.js') + source('gfx/stage.js')).matchAll(/fx\.(\w+)\(/g)) calls[m[1]] = (calls[m[1]] || 0) + 1;
  const sfx = {}, rites = {};
  for (const s of scenes(false)) for (const x of steps(s.scene.steps)) { if (x.c === 'sfx') sfx[x.a[0]] = (sfx[x.a[0]] || 0) + 1; if (x.t === 'play' && x.k === 'rite') rites[x.skin] = (rites[x.skin] || 0) + 1; }
  const dress = source('gfx/dressing.js');

  const looks = Object.fromEntries(Object.entries(LOOKS).map(([k, o]) => [k, { sky: o.sky, ibl: o.ibl, weather: o.weather || undefined, screenS: round(S.looks[k] || 0, 1), kit: MAP.SKIES[k] ? { sky: MAP.SKIES[k][0], nature: MAP.SKIES[k][1], time: MAP.SKIES[k][2] } : { env: 'interior' } }]));

  write('names.json', {
    about: 'Existing names with usage. screenS is seconds a layout or actor showing the thing is on screen. `kit` is a first suggestion; null means keep or author our own.',
    materials: byUse(materials),
    rig: { bones: anim.bones, parents: anim.par, hips: 'absolute position divided by leg length', shapes: pack('cast/darrow.bin').meta.shapes },
    clips, poses: byUse(poses), acts: byUse(acts),
    combat: { combos: MOVES, heavy: HEAVY, enemy: { strike: 'slash', flurry: 'slash2', slam: 'heavy', charge: 'lunge', volley: 'raise' }, bosses: BOSS,
      timing: Object.fromEntries(['strikeLeadS', 'comboS', 'heavyLeadS', 'heavyS', 'windS', 'bossWindS', 'slamWindS', 'chargeWindS', 'chargeM', 'dodgeS', 'dodgeMps', 'staggerS', 'hitStopMs', 'heavyStopMs', 'killStopMs', 'slowMoScale', 'slowMoS', 'fightMps', 'foeMps', 'reachM'].map(k => [k, T[k]])) },
    speeds: Object.fromEntries(Object.entries(T).filter(([k]) => /Mps$|^jump|^rideJump/.test(k))),
    rites: Object.fromEntries(Object.entries(RITE).map(([k, [pose, gear]]) => [k, { pose, gear, count: rites[k] || 0 }])),
    emotions: Object.fromEntries(Object.entries(FACES).map(([k, [shapes, clip]]) => [k, { shapes, clip, lines: emoS[k] || 0, kit: MOODS[k] }])),
    props: byUse(props), beasts: byUse(beasts),
    effects: {
      emitters: byUse(emitters),
      weather: Object.fromEntries(Object.keys(weather).map(k => [k, { screenS: round(skies[k] || 0, 1), kit: MAP.WEATHER[k] }])),
      calls: Object.fromEntries(Object.entries(MAP.CALLS).map(([k, v]) => [k, { uses: calls[k] || 0, kit: v }])),
      telegraphs: { 0: { about: 'filled circle', kit: 'circle' }, 1: { about: 'lane', kit: 'rect' }, 2: { about: 'marker ring', kit: 'ring' } },
      events: EVENTS, ambient: AMBIENT, sfx,
      screen: { fade: 'fade', flash: 'flash', hurt: 'vignette', speed: 'blur', slowMotion: 'desaturate', dof: 'setFocus' },
    },
    dressing: { decals: [...literal(dress, /const DARK = (\[.*?\]);/), ...literal(dress, /const PAINT = (\[.*?\]);/)], themes: Object.keys(literal(dress, /const THEMES = (\{[\s\S]*?\n\});/)) },
    surfaces: Object.fromEntries(Object.entries(SURFACES).map(([k, v]) => [k, v.name])),
    looks: byUse(looks), skies: Object.fromEntries(Object.entries(SKIES).map(([k, v]) => [k, { source: srcOf[k], ...v }])),
  });
}
if (isMain(import.meta.url)) main();
