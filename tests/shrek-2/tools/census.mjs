// What the chapters actually use: node tests/shrek-2/tools/census.mjs [chapter|act|all] > census.md
// Plays every chapter headless and tallies characters, moves, hand props, effects and shared models.
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { Game } from '../../../games/shrek-2/core/game.js';
import { Actor } from '../../../games/shrek-2/core/actor.js';
import * as I from '../../../games/shrek-2/core/ids.js';

const sel = process.argv[2] || 'all';
const T = {};
const add = (kind, id, g, n = 1, note) => {
  const t = (T[kind] ||= {}), e = (t[id] ||= { n: 0, ch: new Set(), notes: new Set() });
  e.n += n; if (g?.chapter) e.ch.add(g.chapter.id); if (note && e.notes.size < 8) e.notes.add(note);
};
const val = v => (Array.isArray(v) ? `[${v.map(x => (typeof x === 'number' ? +x.toFixed(1) : x)).join(',')}]` : typeof v === 'number' ? +v.toFixed(2) : v && typeof v === 'object' ? (v.char || '{…}') : v);
const opts = o => Object.entries(o || {}).filter(([k, v]) => v !== undefined && !['pos', 'at', 'fx'].includes(k)).map(([k, v]) => (['to', 'dir', 'normal'].includes(k) ? k : `${k}=${val(v)}`)).join(' ');

const emit = Game.prototype.emitEvent;
Game.prototype.emitEvent = function (type, d = {}) {
  if (type === 'fx') add('Effects (calls)', d.name, this, 1, opts(d.o));
  if (type === 'emit') add('Emitters (starts)', d.name, this, 1, opts(d.o));
  if (type === 'smash') add('Smashed props', d.prop.surface, this, 1, d.prop.model || d.prop.kind);
  if (type === 'line' && d.line.body) add('Lines spoken on screen', d.line.body.char, this);
  return emit.call(this, type, d);
};
const play = Actor.prototype.play;
Actor.prototype.play = function (name, o = {}) {
  add(this.rig === 'biped' ? 'One-shot moves, bipeds' : `One-shot moves, ${this.rig === 'quad' ? 'quadrupeds' : 'custom rigs'}`, name, this.g, 1, this.char);
  return play.call(this, name, o);
};

const dt = 1 / 20;
for (const c of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel)) {
  const seen = new Set();
  await autoplay(c.id, { dt, each: g => {
    for (const a of g.actors.values()) {
      if (!a.visible) continue;
      const ref = `${a.char}:${a.look}`;
      add({ folk: 'Folk on screen (seconds)', beasts: 'Beasts on screen (seconds)' }[I.CHARACTERS[a.char].owner] || 'Leads on screen (seconds)', ref, g, dt, a === g.player ? 'playable' : a.size !== 1 ? `size=${+a.size.toFixed(1)}` : undefined);
      if (a.pose !== 'idle') add(a.rig === 'biped' ? 'Poses, bipeds (seconds)' : `Poses, ${a.rig === 'quad' ? 'quadrupeds' : 'custom rigs'} (seconds)`, a.pose, g, dt, a.char);
      for (const k in a.held) add('Hand props (seconds)', a.held[k], g, dt, `${k}@${a.char}`);
      for (const k in a.fx) add('Body effects (seconds)', k, g, dt, a.char);
      if (a.mount) add('Riding (seconds)', `${a.char} on ${a.mount.on.char || a.mount.on.model || a.mount.on.kind}`, g, dt, `${Array.isArray(a.mount.seat) ? '[offset]' : a.mount.seat} ${a.pose}`);
      for (const k in a.data) add('actor.data keys (seconds)', k, g, dt, `${a.char}=${val(a.data[k])}`);
      if (a.pitch || a.roll) add('Tilted actors (seconds)', a.char, g, dt, `pitch=${Math.round(a.pitch * 2) / 2} roll=${Math.round(a.roll * 2) / 2} ${a.pose}`);
      if (a.mode !== 'ground' && !a.mount) add('Actors off the ground (seconds)', `${a.char} ${a.mode}`, g, dt, a.pose);
    }
    for (const p of g.props.values()) {
      const key = g.stageId + '/' + p.id + '/' + (p.temp ? g.gen : 0);
      if (seen.has(key)) continue; seen.add(key);
      if (p.model && I.MODELS.includes(p.model)) add('Shared models (placements)', p.model, g, 1, `size=${val(p.size3)}${p.scale !== 1 ? ' scale=' + p.scale : ''} ${opts(p.data)}`.trim());
      if (p.physics) add('Physics props', p.model || p.kind, g);
    }
  } });
}

const ALL = { 'Effects (calls)': I.EFFECTS, 'Emitters (starts)': I.EMITTERS, 'Shared models (placements)': I.MODELS, 'Hand props (seconds)': I.HAND_PROPS };
console.log(`# Usage census (${sel})\n\nFrom one headless autoplay. Optional extras and browser-only view code are not counted.\n`);
for (const kind of Object.keys(ALL)) T[kind] ||= {};
for (const kind of Object.keys(T).sort()) {
  console.log(`## ${kind}\n\n| id | amount | chapters | notes |\n| --- | --- | --- | --- |`);
  for (const [id, e] of Object.entries(T[kind]).sort((a, b) => b[1].n - a[1].n)) {
    const ch = [...e.ch]; console.log(`| ${id} | ${Math.round(e.n)} | ${ch.length > 6 ? ch.length + ': ' + ch.slice(0, 5).join(' ') + ' …' : ch.join(' ')} | ${[...e.notes].join('; ').replace(/\|/g, '/')} |`);
  }
  const miss = (ALL[kind] || []).filter(id => !T[kind][id]);
  console.log(miss.length ? `\nNot seen: ${miss.join(' ')}\n` : '');
}
const used = new Set(Object.keys(T).filter(k => /moves|Poses/.test(k)).flatMap(k => Object.keys(T[k])));
console.log(`## Moves not seen\n\n${Object.keys(I.MOVES).filter(m => !used.has(m)).join(' ')}`);
