// Boot, menus and the main loop.
import { T, FEEL, PACE } from '../core/tuning.js';
import { PARTS, CHAPTERS } from '../core/story.js';
import { NCH, TURN, MAIN } from '../core/deck.js';
import { BOARDS, MAX_SCORE } from '../core/net.js';
import * as Save from '../core/save.js';
import { FACTIONS } from '../core/powers.js';
import { NOTE, CHRONOLOGY, GLOSSARY, TENDENCIES } from '../core/codex.js';
import { CAST, nameOf } from '../core/cast.js';
import { actOf } from '../core/acts.js';
import { Chapter } from '../core/chapter.js';
import { Match } from '../core/match.js';
import { emptyInput } from '../core/move.js';
import { clamp } from '../core/util.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link, EMOTES } from './live.js';
import { Sound } from './audio.js';
import { ambienceOf } from './cues.js';
import { Voice } from './voice.js';
import { opening, linesFor, packsFor } from '../core/script.js';
import { Governor, lower, isHandheld } from '../core/device.js';
import { Hud, el, fmt, gradeEl, partName, factionCard, setLayout } from './hud.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot plays shortened chapters for automated tests. Nothing is recorded.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'anathem.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const handheld = isHandheld({ ua: navigator.userAgent, platform: navigator.platform, touchPoints: navigator.maxTouchPoints, coarse });
function clone(o) { return JSON.parse(JSON.stringify(o)); }
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.7, sfx: 0.9, voice: 1, subs: true, carry: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, dof: 1, rumble: true, invert: false, sens: 1, toggleSprint: false, autoCam: true, pace: 'steady', hints: true, text: 1, online: true, keys: clone(DEFAULT_KEYS) };
const saved = TRAILER || QUICK ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k]) && saved.keys[k].length) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto'; if (!PACE[prefs.pace]) prefs.pace = 'steady';
const savePrefs = () => { if (!TRAILER && !QUICK) store.set(PREF, prefs); };

let progress = { data: Save.blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
let view, hud, input, sound, voice, link, game = null, screen = 'loading', online = true, acc = 0, last = 0, runId = 0, walkTo = null, titleT = 0;
const perf = new Governor();

// A phone that runs out of memory drops the page without warning. If the last
// visit ended that way mid-play, start one step lighter.
const ALIVE = 'anathem.alive', EASE = 'anathem.ease';
let ease = TRAILER || QUICK ? 0 : clamp(store.get(EASE) | 0, 0, 3);
if (handheld && !TRAILER && !QUICK && store.get(ALIVE)) { ease = Math.min(3, ease + 1); store.set(EASE, ease); }
const alive = on => { if (handheld && !TRAILER && !QUICK) store.set(ALIVE, on ? 1 : 0); };
alive(false);

function loading(on, text, kicker) {
  const l = $('loading');
  if (on) { $('loadtext').textContent = text || ''; $('loadkicker').textContent = kicker || 'Anathem'; l.hidden = false; l.classList.remove('done'); document.body.dataset.loading = '1'; }
  else { delete document.body.dataset.loading; l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 400); }
}
function fail(msg) { alive(false); $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; screen = 'error'; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
const paint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('hud').hidden = !(name === 'play' || name === 'paused');
  input.enabled = name === 'play'; input.clear(); syncTouch(); alive(name === 'play' || name === 'loading');
}
function syncTouch() {
  const t = input.device === 'touch'; document.body.classList.toggle('touch', t);
  const on = t && screen === 'play' && !!game?.moving; if ($('touch').hidden === on) { $('touch').hidden = !on; if (!on) input.resetTouch?.(); }
}

// ---------------------------------------------------------------- flow
async function toTitle() {
  const id = ++runId; link.leave(); voice.reset(); if (game) keepLore(); game = null; progress.menu(); walkTo = null;
  if (view.key !== 'meadow|title') { show('loading'); loading(true, 'Saunt Edhar'); await paint(); try { await view.load('meadow', 'title'); } catch (e) { console.warn(e); return fail('The world failed to load. Check your connection and try again.'); } if (id !== runId) return; }
  view.clear(); view.trim(); view.fade = 1; refresh(); show('title'); loading(false); sound.music('theme', 0.6); sound.setAmb('wind'); document.body.dataset.f = 0;
  if (!coarse) $('play').focus({ preventScroll: true });
}
// Progress inside a chapter is kept automatically at every step worth keeping.
function keepLore() {
  const g = game; if (g?.mode !== 'chapter' || AUTO || g.result || g.dropped) return;
  let d = g.loreMask ? Save.withLore(progress.data, g.id, g.loreMask) : progress.data;
  const c = g.snapshot(), elsewhere = d.c.length && d.c[0] !== g.id;
  // Merely stepping into another chapter leaves an unfinished one in place.
  if (c.length && !(elsewhere && g.ph === 'study' && !g.score)) d = Save.withSnap(d, c); else if (!d.c.length && d.at !== g.id) d = { ...d, at: g.id };
  if (d !== progress.data) progress.checkpoint(d);
  markSaved();
}
function markSaved() { const s = Save.snapOf(progress.data); document.body.dataset.saved = s ? `${s.ch}:${Save.bits(s.read)}` : ''; }

async function enter(g, text, kicker, env, mood, live) {
  const id = ++runId; if (game) keepLore();
  const carry = game?.mode === 'chapter' && g.mode === 'chapter' && live; if (!carry) link.leave();
  game = null; voice.reset(); show('loading'); loading(true, text, kicker); await paint();
  const heard = voice.wanted ? Promise.race([Promise.all(packsFor(g).map(p => voice.load(p))), new Promise(r => setTimeout(r, T.voiceWaitMs))]) : null;
  try { const q = wantQuality() || view.R.auto; if (q !== view.R.level) { perf.reset(); await view.setQuality(q, true); } await view.load(env, mood); if (id !== runId) return; await view.populate(g); } catch (e) { console.warn(e); return fail('This place failed to load. Check your connection and try again.'); }
  await heard; if (id !== runId) return;
  game = g; online = live; markSaved(); walkTo = null; acc = 0; view.fade = 1; view.cine = null;
  hud.reset(g); progress.start(g.mode === 'arena' ? BOARDS.arena : BOARDS.chapter);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  show('play'); loading(false); sound.setAmb(ambienceOf(view.L, view.look));
  if (live) link.attach(g); netLabel(); last = performance.now(); voiceFor(g, opening(g)); if (g.resumed) { hud.shown = g.score; hud.rshown = g.rscore; if (g.ph !== 'study') hud.feed('Resumed where you left off'); } else keepLore();
}
// ?ch=N opens that chapter (1-based) from the title.
const startAt = () => (params.has('ch') && !document.body.dataset.runs ? (+params.get('ch') || 1) - 1 : progress.data.at);
const seed = () => (QUICK ? 5 : (Math.random() * 1e9) >>> 0);
function play(i, fresh = false) {
  i = clamp(i | 0, 0, NCH - 1); const ch = CHAPTERS[i], d = progress.data;
  for (const dl of document.querySelectorAll('dialog[open]')) dl.close();
  let snap = AUTO || fresh === true ? null : Save.snapOf(d); if (snap && snap.ch !== i) snap = null;
  if (fresh === true && d.c.length) progress.checkpoint(Save.withSnap(d, []));
  return enter(new Chapter(i, { f: d.f, pace: prefs.pace, seed: seed(), quick: QUICK, lore: Save.loreMask(d, i), snap }), ch.title, partName(ch.part), ch.env, ch.mood, prefs.online);
}
function arena(f, live = true) {
  for (const dl of document.querySelectorAll('dialog[open]')) dl.close();
  return enter(new Match({ f, seed: seed(), quick: QUICK }), 'The Periklyne', 'Rhetors against Incanters', 'periklyne', 'dusk', live);
}
function pause() {
  if (screen !== 'play' || !game) return;
  const A = game.mode === 'arena';
  $('pausenote').textContent = A ? (game.net ? 'Leaving pauses your seat. The Periklyne goes on without you.' : 'Practice in the Periklyne.') : `${game.ch.title}. ${game.ch.intro}` + (game.ph === 'done' || AUTO ? '' : ' Your place is saved automatically.');
  $('skip').hidden = !(game.ph === 'praxis' && !game.P.done); $('restart').hidden = A;
  link.leave(); voice.hold(true);
  keepLore(); show('paused'); $('resume').focus({ preventScroll: true });
}
function resume() { if (screen !== 'paused') return; show('play'); voice.hold(false); last = performance.now(); acc = 0; if (online) link.attach(game); }

function voiceFor(g, list) { let any = false; for (const l of list) { if (l.stop) voice.stop(); else any = voice.say(l.keys, l) || any; } return any; }
function onEvents(g, evs) {
  for (const e of evs) {
    view.handle(g, e); hud.handle(g, e);
    if (e.type === 'aphase' && g.v.ph === 0 && voice.wanted) for (const p of packsFor(g)) voice.load(p);
    if (voiceFor(g, linesFor(g, e, { carry: prefs.carry })) && e.type === 'ask' && !AUTO) g.D.hold = Math.min(T.voiceHoldMaxS, voice.left || 1);
    switch (e.type) {
      case 'end': {
        const d = progress.data, next = Save.withResult(d, g.id, e);
        const info = { best: e.score > d.b && d.b > 0, rankUp: Save.rank(next.xp).i > Save.rank(d.xp).i };
        if (!AUTO) progress.finish(prefs.pace === 'calm' ? null : Math.min(MAX_SCORE, e.score), next); else if (QUICK) progress.finish(null, next);
        markSaved(); hud.result(g, e, next, info); break; }
      case 'chosen': if (!AUTO) progress.checkpoint({ ...progress.data, f: e.f }); input.rumble(0.8, 250); break;
      case 'aend': { const next = Save.withArena(progress.data, Math.max(0, e.score | 0), e.won); if (!AUTO) { progress.finish(e.score > 0 ? Math.min(MAX_SCORE, e.score) : null, next); progress.start(BOARDS.arena); } break; }
      case 'read': input.rumble(0.3, 40); walkTo = null; break;
      case 'aread': input.rumble(0.3, 40); walkTo = null; break;
      case 'hurt': input.rumble(0.7, 150); break;
      case 'power': input.rumble(0.4, 80); break;
      case 'vlor': input.rumble(e.res === 'perfect' ? 0.7 : 0.4, 80); break;
      case 'phase': walkTo = null; break;
    }
  }
  if (evs.some(e => KEEPS.has(e.type))) keepLore();
}
const KEEPS = new Set(['read', 'closed', 'lore', 'rivalClaim', 'phase', 'answer', 'chosen', 'power']);
function netLabel() {
  const n = $('net'), s = link.status; let t;
  if (s === 'live') { const k = game?.mode === 'arena' ? game.v.players.filter(p => !p.bot && p.on).length : link.peers.size + 1; t = k > 1 ? `Live · ${k} ${game?.mode === 'arena' ? 'players' : 'travellers'}` : 'Live'; }
  else t = { off: online ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
}

// ---------------------------------------------------------------- loop
function readInput(dt) {
  const g = game;
  if (AUTO) { view.auto = true; view.fwd = 1; return g.auto(dt); }
  const s = input.read(), inp = emptyInput();
  Object.assign(inp, { sprint: s.sprint, act: s.act, dash: s.dash, p1: s.p1, p2: s.p2 });
  if (g.ph === 'praxis' && !g.P.world) { inp.x = s.x; inp.z = -s.y; return inp; }
  const yaw = view.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  inp.x = fx * s.y - fz * s.x; inp.z = fz * s.y + fx * s.x; view.fwd = s.y; view.auto = false;
  if (walkTo) {
    if (Math.hypot(s.x, s.y) > 0.2 || !g.moving) walkTo = null;
    else {
      const near = g.mode === 'chapter' ? g.near && Math.hypot(g.near.x - walkTo.x, g.near.z - walkTo.z) < 0.1 : g.near >= 0;
      const d = Math.hypot(walkTo.x - g.p.x, walkTo.z - g.p.z);
      if (near || d < 1) { inp.act = !!near; walkTo = null; }
      else { while (walkTo.path.length > 1 && Math.hypot(walkTo.path[0].x - g.p.x, walkTo.path[0].z - g.p.z) < 0.6) walkTo.path.shift(); const t = walkTo.path[0] || walkTo, l = Math.hypot(t.x - g.p.x, t.z - g.p.z) || 1; inp.x = (t.x - g.p.x) / l; inp.z = (t.z - g.p.z) / l; view.fwd = 1; view.auto = true; if ((walkTo.t -= dt) < 0) walkTo = null; }
    }
  }
  return inp;
}
function adapt(dt) {
  if (TRAILER || params.has('q')) return;
  const R = view.R;
  if (perf.sample(dt)) R.strain(perf.scale);
  // Still struggling at the lowest resolution: the next place loads one tier lighter.
  if (perf.strained) { perf.strained = false; if (!wantQuality() && R.auto !== 'min' && R.auto !== 'low') { R.auto = lower(R.auto); ease = Math.min(3, ease + 1); if (!QUICK) store.set(EASE, ease); } }
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, QUICK ? 0.25 : 0.1);
  input.pollPad(dt);
  if (screen === 'title') { titleT += dt; view.scenic(dt, titleT); adapt(raw); return; }
  if (screen !== 'play' || !game) return;
  if ($('dlg-codex').open) { voice.hold(true); link.update(dt); return; } // reading the journal
  voice.hold(false);
  const g = game, h = 1 / T.simHz, mul = QUICK ? 3 : 1;
  const [lx, ly] = input.takeLook(dt); if (g.moving) view.orbitBy(lx, ly);
  if (input.zoom) { view.zoom = clamp(view.zoom + input.zoom, 0.6, 1.6); input.zoom = 0; }
  acc += dt * mul; let n = 0; const max = QUICK ? 60 : T.maxCatchUpSteps;
  while (acc >= h && n++ < max) { g.update(h, readInput(h)); acc -= h; }
  if (n >= max) acc = 0;
  link.update(dt); netLabel();
  const evs = g.ev.splice(0); onEvents(g, evs); sound.update(g, evs);
  if (g.D?.hold > 0 && !voice.busy) g.D.hold = 0;
  syncTouch();
  view.update(g, dt, link.here); hud.update(g, dt, link);
  adapt(raw);
}

// ---------------------------------------------------------------- menus
function refresh() {
  const d = progress.data, n = Save.cleared(d), at = clamp(d.at, 0, NCH - 1);
  const snap = Save.snapOf(d), C = CHAPTERS[at];
  $('play').firstChild.textContent = n || snap ? 'Continue' : 'Begin'; $('playsub').textContent = snap && snap.ch === at ? `${C.title} · ${stageName(snap, C)}` : `${partName(C.part)} · ${C.title}`;
  $('record').textContent = n || d.ar || d.xp ? Save.describe(d) : 'A journey through all thirteen parts of the story, in ' + MAIN + ' chapters.';
  document.body.dataset.cleared = n; markSaved();
}
const stageName = (s, c) => (s.stage === 0 ? `${Save.bits(s.read)} of ${c.src.length} studied` : ['', 'Praxis', 'The choice', actOf(c).kind !== 'duel' && s.k >= c.qs.length ? 'Closing' : `Dialog, question ${s.k + 1}`, 'Closing'][s.stage]);
function openDlg(id) { sound.play('open'); $(id).showModal(); }

function buildChapters() {
  const d = progress.data, box = $('chlist'); box.replaceChildren();
  for (const P of PARTS) {
    const sec = el('section', 'part'), grid = el('div', 'chs');
    sec.append(el('h3', '', partName(P.n)), el('p', '', P.blurb), grid);
    for (const c of CHAPTERS.filter(c => c.part === P.n)) {
      const b = el('button', c.id === d.at ? 'cur' : ''), t = el('span', 't', c.title), lm = Save.loreMask(d, c.id), here = Save.snapOf(d)?.ch === c.id;
      b.dataset.ch = c.id; t.append(el('small', '', (here ? 'In progress · ' : '') + (c.id === TURN ? '◆▲ Choose a tendency' : actOf(c).title) + (c.lore.length ? ` · lore ${Save.bits(lm)}/${c.lore.length}` : '')));
      b.append(el('span', 'n', String(c.id + 1)), t, gradeEl(Save.grade(d, c.id))); b.onclick = () => play(c.id); grid.append(b);
    }
    box.append(sec);
  }
}
function openChapters() { buildChapters(); openDlg('dlg-chapters'); $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' }); }

function buildSides() {
  const off = $('offline'), solo = on => { off.setAttribute('aria-pressed', String(on)); off.textContent = on ? 'Practising offline · scholars only' : 'Playing live · press to practise offline'; };
  const go = f => arena(f, off.getAttribute('aria-pressed') !== 'true');
  const any = el('button', 'any', 'Either side · join where needed'); any.id = 'side-any'; any.onclick = () => go(0);
  $('sides').className = 'sides three'; $('sides').replaceChildren(factionCard(1, go, { full: false, arena: true }), factionCard(2, go, { full: false, arena: true }), any);
  solo(!prefs.online); off.onclick = () => { sound.play('ui'); solo(off.getAttribute('aria-pressed') !== 'true'); };
}

const TABS = [['journal', 'Journal'], ['sides', 'Two tendencies'], ['lore', 'Lore'], ['dict', 'Dictionary'], ['time', 'Chronology'], ['people', 'People']];
function codex(tab) {
  const d = progress.data, body = $('codexbody'), g = game?.mode === 'chapter' ? game : null;
  const reached = i => Save.grade(d, i) > 0 || (g && g.id === i);
  let far = -1; for (let i = 0; i < MAIN; i++) if (reached(i)) far = i;
  $('tabs').replaceChildren(...TABS.filter(t => t[0] !== 'journal' || g).map(([k, n]) => { const b = el('button', '', n); b.setAttribute('role', 'tab'); b.dataset.tab = k; b.setAttribute('aria-selected', String(k === tab)); b.onclick = () => { sound.play('page', 0.6); codex(k); }; return b; }));
  body.replaceChildren(); body.scrollTop = 0;
  const dl = (rows, cls = '') => { const l = el('dl', 'cx ' + cls); for (const [a, b, c] of rows) l.append(el('dt', c, a), el('dd', c, b)); return l; };
  if (tab === 'journal') {
    body.append(el('h3', '', g.ch.title), el('p', '', g.ch.intro));
    const rows = g.src.filter(s => s.read).map(s => [`${s.title} · ${nameOf(s.who, g.id)}`, s.text]).concat(g.lore.filter(l => l.got).map(l => ['✦ ' + l.title, l.text]));
    body.append(rows.length ? dl(rows) : el('p', 'note', 'Nothing studied yet in this chapter.'));
  } else if (tab === 'sides') {
    for (const f of [1, 2]) { const F = FACTIONS[f], h = el('h3', f === 1 ? 'rh' : 'in', `${F.glyph} ${F.plural} · ${F.school}`); h.style.color = F.color; body.append(h, el('p', '', F.lore), dl(F.powers.map(p => [p.name, `${p.world} In Dialog: ${p.dialog}`]))); }
    body.append(el('h3', '', 'What is known'), dl(TENDENCIES.map(([c, t, x]) => (c <= far ? [t, x] : ['· · ·', `Revealed in “${CHAPTERS[c].title}”`, 'locked']))));
  } else if (tab === 'lore') {
    const total = CHAPTERS.reduce((n, c) => n + c.lore.length, 0); body.append(el('p', 'note', `${Save.loreCount(d)} of ${total} found. Studied passages from finished chapters are kept here too.`));
    for (const c of CHAPTERS) {
      const m = Save.loreMask(d, c.id), done = Save.grade(d, c.id) > 0; if (!m && !done) continue;
      const det = el('details', 'cx'); det.append(el('summary', '', `${c.id + 1}. ${c.title}`));
      det.ontoggle = () => { if (det.open && det.children.length === 1) det.append(dl([...(done && c.epi ? [c.epi] : []), ...c.lore.filter((_, i) => (m >> i) & 1).map(l => ['✦ ' + l[0], l[1]]), ...(done ? c.src.map(s => [s[1], s[2]]) : [])])); };
      body.append(det);
    }
  } else if (tab === 'dict') {
    const q = el('input'); q.type = 'search'; q.placeholder = 'Search the Dictionary'; q.setAttribute('aria-label', 'Search the Dictionary');
    const all = new Map(GLOSSARY.map(([a, b]) => [a.toLowerCase(), [a, b]])); for (const c of CHAPTERS) if (c.epi && !all.has(c.epi[0].toLowerCase())) all.set(c.epi[0].toLowerCase(), c.epi);
    const rows = [...all.values()].sort((a, b) => a[0].localeCompare(b[0])), host = el('div');
    const f = () => { const s = q.value.trim().toLowerCase(), r = rows.filter(r => !s || (r[0] + ' ' + r[1]).toLowerCase().includes(s)); host.replaceChildren(r.length ? dl(r) : el('p', 'note', 'No such entry.')); };
    q.oninput = f; f(); body.append(q, host);
  } else if (tab === 'time') { for (const n of NOTE) body.append(el('p', '', n)); body.append(dl(CHRONOLOGY, 'time')); }
  else if (tab === 'people') {
    const met = new Set(['erasmas']); for (const c of CHAPTERS) if (reached(c.id)) { met.add(c.rival); for (const s of c.src) met.add(s[0]); }
    body.append(dl(Object.entries(CAST).filter(([k, v]) => met.has(k) && !v[2].stone).map(([, v]) => v.slice(0, 2))));
    if (met.size < 3) body.append(el('p', 'note', 'Others appear here as you meet them.'));
  }
}
function openCodex(tab) { codex(tab); openDlg('dlg-codex'); input.clear(); }

function applyPrefs() {
  if (view) Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof, autoCam: prefs.autoCam });
  if (sound) { sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx); sound.setVolume('voice', prefs.voice); }
  if (voice && !voice.wanted && voice.busy) voice.stop();
  document.documentElement.style.setProperty('--ts', clamp(prefs.text, 0.8, 1.4));
  if (game?.mode === 'chapter') game.pace = PACE[prefs.pace];
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };
async function setQuality() {
  const q = wantQuality() || view.R.auto; if (q === view.R.level) return;
  loading(true, 'Adjusting the light'); await paint();
  perf.reset();
  try { await view.setQuality(q); if (game) { await view.populate(game); if (game.mode === 'chapter') { if (game.ph === 'praxis') view.onPhase(game, 'praxis'); else if (game.D) view.onPhase(game, 'dialog'); } view.update(game, 0.016); } } catch (e) { console.warn(e); }
  loading(false);
}

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', '', t));
  const row = (label, ctl, note) => { const r = el('div', 'opt'), l = el('label', '', label), c = el('div', 'ctl'); if (note) l.append(el('small', '', note)); c.append(...ctl); r.append(l, c); box.append(r); ctl[0].setAttribute('aria-label', label); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note) => { const i = el('input'), o = el('output'); Object.assign(i, { type: 'range', min: lo, max: hi, step: 0.05, value: prefs[k], id: 'o-' + k }); const f = () => { o.textContent = Math.round(i.value * 100) + '%'; }; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button'); b.id = 'o-' + k; const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = el('select'); s.id = 'o-' + k; for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, s.value); after?.(); }; row(label, [s], note); };
  head('Play');
  select('pace', 'Pace', Object.entries(PACE).map(([k, p]) => [k, p.name]), 'Unhurried removes timers and slows rivals. Its scores stay off the leaderboard.');
  toggle('online', 'Play online', 'Meet other travellers in the campaign. Applies from the next chapter.');
  toggle('hints', 'Hints');
  if (progress.data.f) { const s = el('select'); s.id = 'o-side'; s.add(new Option('Rhetors', 1)); s.add(new Option('Incanters', 2)); s.value = progress.data.f; s.onchange = () => { progress.checkpoint({ ...progress.data, f: +s.value }); refresh(); }; row('Tendency', [s], 'Applies from the next chapter.'); }
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[view.R.auto]})` : names[l]]), 'Lower this if the frame rate drops.', () => { if (prefs.quality === 'auto' && ease) { ease = 0; store.set(EASE, 0); view.R.auto = view.R.best; } setQuality(); });
  if (document.fullscreenEnabled && handheld) { const b = el('button', '', document.fullscreenElement ? 'Leave' : 'Enter'); b.id = 'o-full'; b.onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' }))?.catch?.(() => {}); setTimeout(() => { b.textContent = document.fullscreenElement ? 'Leave' : 'Enter'; }, 400); }; row('Full screen', [b]); }
  slider('dof', 'Depth of field', 0, 1, 'Softens the distance. Medium quality and above.'); slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion', 0, 1, 'Speed zoom, distortion and drifting shots'); slider('text', 'Text size', 0.8, 1.4);
  head('Audio'); toggle('muted', 'Mute all'); slider('voice', 'Voices'); toggle('subs', 'Subtitles', 'Shown when a voice speaks outside a page.'); toggle('carry', 'Keep speaking as you walk', 'Closing a page early lets the voice finish.'); slider('music', 'Music'); slider('sfx', 'Effects');
  head('Controls'); slider('sens', 'Look sensitivity', 0.4, 2); toggle('invert', 'Invert vertical look'); toggle('autoCam', 'Camera follows movement'); toggle('toggleSprint', 'Toggle sprint', 'Press once instead of holding'); toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', '', prefs.keys[a].map(keyName).join(' / ')); b.id = 'k-' + a;
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => {
        if (code !== 'Escape') { const old = prefs.keys[a][0]; for (const k in prefs.keys) { const i = prefs.keys[k].indexOf(code); if (i >= 0 && k !== a) { prefs.keys[k][i] = old; } } prefs.keys[a] = [code, ...prefs.keys[a].slice(1).filter(c => c !== code)]; savePrefs(); }
        const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    const r = el('button', '', 'Restore default keys'); r.onclick = () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); }; box.append(r);
  }
}

function buildHelp() {
  const t = $('helptable'); t.replaceChildren();
  const add = (a, b) => { const r = el('tr'); r.append(el('td', '', a), el('td', '', b)); t.append(r); };
  if (input.device === 'touch') { add('Move', 'Left thumb'); add('Look', 'Drag on the right'); add('Study, dash, powers', 'Buttons on the right'); }
  else { add('Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ')); for (const [a, l] of ACTIONS.slice(4)) add(l, prefs.keys[a].map(keyName).join(' / ')); add('Answer in Dialog', '1 2 3'); }
  $('helppowers').replaceChildren(...FACTIONS.map(F => { const d = el('div'), h = el('p'); const b = el('b', '', `${F.glyph} ${F.plural}. `); b.style.color = F.color; h.append(b, F.powers.map(p => `${p.name}: ${p.world} In Dialog: ${p.dialog}`).join(' ')); d.append(h); return d; }));
  const c = $('credits'); if (c.childNodes.length) return;
  const p = (...k) => { const e = el('p'); e.append(...k); c.append(e); };
  const a = (t, h) => { const e = el('a', '', t); e.href = h; e.target = '_blank'; e.rel = 'noopener'; return e; };
  p('An unofficial, non-commercial fan adaptation inspired by Neal Stephenson\'s novel Anathem (2008). All text here is condensed paraphrase. Stephenson credits the Long Now Foundation\'s Millennium Clock, a philosophical line from Thales through Plato, Leibniz, Kant, Gödel and Husserl, and Project Orion.');
  p('Architecture, landmarks, props and foliage were modelled in Blender for this game. Music and sound are synthesized live.');
  p('Scanned textures, skies, rocks and some props: ', a('Poly Haven', 'https://polyhaven.com'), ' (CC0). Bodies, skins, hair and clothing: ', a('MakeHuman', 'https://www.makehumancommunity.org'), ' and MPFB (CC0), with beards by grinsegold and wdg and face units by Mika Suominen (CC0). Animation: ', a('Quaternius', 'https://quaternius.com'), ' Universal Animation Library (CC0).');
  p('Voices: ', a('Built with Fish Audio', 'https://fish.audio'), '. Performed by Fish Audio Drama 3 (Fish Audio Community License) with original voices designed by ', a('Qwen3-TTS', 'https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'), ' (Apache 2.0).');
  p('Fonts: EB Garamond and Marcellus (', a('SIL Open Font License', 'assets/OFL.txt'), '). Rendering: three.js (MIT).');
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = () => { sound.play('ui'); f(); }; };
  on('play', () => play(startAt())); on('chapters', openChapters); on('arena', () => { buildSides(); openDlg('dlg-side'); }); on('codex', () => openCodex('sides'));
  for (const s of ['', '2']) { on('settings' + s, () => { buildOptions(); openDlg('dlg-settings'); }); on('help' + s, () => { buildHelp(); openDlg('dlg-help'); }); }
  on('pause', pause); on('resume', resume); on('restart', () => { game.dropped = true; play(game.id, true); }); on('quit', toTitle); on('skip', () => { resume(); game.skipPraxis(); });
  on('b-journal', () => openCodex('journal')); $('b-voice').onclick = () => { voice.toggle(); $('b-voice').blur(); }; on('b-emote', () => { $('emotes').hidden = !$('emotes').hidden; });
  $('emotes').replaceChildren(...EMOTES.map((t, i) => { const b = el('button', '', `${i + 1} ${t}`); b.onclick = () => { link.emote(i); $('emotes').hidden = true; }; return b; }));
  for (const d of document.querySelectorAll('#game dialog')) {
    d.querySelector('[data-close]').onclick = () => d.close();
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { input.capture = null; if (screen === 'play') { input.clear(); last = performance.now(); } });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  input.onPause = () => { if (!$('emotes').hidden) $('emotes').hidden = true; else setTimeout(pause, 0); };
  input.onUi = a => { if (a === 'voice') voice.toggle(); else if (a === 'journal') { if (!$('b-journal').hidden) setTimeout(() => openCodex('journal'), 0); } else if (!$('b-emote').hidden) $('emotes').hidden = !$('emotes').hidden; };
  input.onKey = (code, a) => hud.key(code, a);
  input.blocked = () => !!document.querySelector('dialog[open]');
  input.swallow = (code, a) => !!game && !game.moving && a !== 'pause';
  input.onDevice = syncTouch;
  input.onTap = (x, y) => { if (!game?.moving) return; const t = hud.pick(x, y); if (t) { walkTo = { x: t.x, z: t.z, path: game.L.nav.path(game.p.x, game.p.z, t.x, t.z), t: 20 }; view.fx.wave(t.x, t.z, 0xffffff, 2.5, 0.5); sound.play('ui'); } };
  input.onPad = i => {
    const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return true; }
    if (screen === 'title') { if (i === 0 || i === 9) play(progress.data.at); else if (i === 3) arena(0, prefs.online); return true; }
    if (screen === 'paused') { if (i === 0 || i === 9 || i === 1) resume(); return true; }
    return screen === 'play' && hud.pad(i);
  };
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) { if ($('dlg-codex').open && prefs.keys.journal.includes(e.code) && e.code !== 'Tab' && !(e.target instanceof HTMLInputElement) && screen === 'play') $('dlg-codex').close(); return; }
    if (screen === 'paused' && prefs.keys.pause.includes(e.code)) { e.preventDefault(); resume(); }
  });
  const hide = () => { if (screen === 'play') { for (const d of document.querySelectorAll('#game dialog[open]')) d.close(); pause(); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', () => { hide(); keepLore(); alive(false); });
  addEventListener('pageshow', e => { if (e.persisted) { last = performance.now(); resize(); } });
  // iOS may leave the page shifted after the keyboard closes.
  document.addEventListener('focusout', () => setTimeout(() => { if (scrollX || scrollY) scrollTo(0, 0); }, 50));
}
// Measure the frame itself: mobile browsers disagree about innerHeight while their bars move.
const frameSize = () => { const g = $('game'); return [g.clientWidth || innerWidth, g.clientHeight || innerHeight]; };
function resize() {
  const [w, h] = frameSize(); if (w === hud.w && h === hud.h && hud.dpr === Math.min(devicePixelRatio || 1, 2)) return;
  view.R.resize(w, h, devicePixelRatio || 1); hud.resize(w, h); input.resetTouch?.();
  if (screen === 'paused' && game) view.update(game, 0);
}

async function boot() {
  setLayout(...frameSize());
  try {
    const { View } = await import('./view.js');
    try { view = new View($('scene'), wantQuality(), ease); } catch (e) { console.warn(e); return fail('Anathem needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); keepLore(); if (handheld && !TRAILER && !QUICK) store.set(EASE, Math.min(3, ease + 1)); fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = TRAILER ? { play() {}, music() {}, setAmb() {}, update() {}, setMuted() {}, setVolume() {} } : new Sound(prefs);
  link = new Link(() => netLabel());
  voice = new Voice(sound, prefs); view.voice = voice;
  hud = new Hud(view, input, { next: play, quit: toTitle, hints: () => prefs.hints && !AUTO, voice, subs: () => prefs.subs });
  voice.onLine = c => { hud.speak(c); document.body.dataset.voiced = voice.played; if (c) document.body.dataset.voice = c.key; else delete document.body.dataset.voice; };
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => { resize(); setTimeout(resize, 300); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('game'));
  try { await view.init(); } catch (e) { console.warn(e); return fail('Game data failed to load. Check your connection and try again.'); }
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); $('loading').hidden = true; document.body.dataset.screen = 'trailer'; await installTrailer({ view, hud, input }); return; }
  bindUi();
  if (!QUICK) try { const mod = await import('../../progress.js'); progress = mod.createProgress('anathem', { initial: Save.blank(), valid: Save.validSave, legacy: () => null, describe: Save.describe }); } catch { /* memory only */ }
  await toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  const hooks = { hosts: [$('host')], boards: { [BOARDS.chapter]: 'Best chapter', [BOARDS.arena]: 'Best Periklyne round' }, describe: Save.describe, apply: refresh, formatScore: fmt, ready: c => link.setClient(c) };
  if (QUICK) import('/sdk/labs.js').then(m => link.setClient(m.createLabs({ game: 'anathem' }))).catch(() => { link.unavailable = true; });
  else progress.mount?.(hooks);
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount && !QUICK) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || AUTO) window.AN = { get game() { return game; }, get screen() { return screen; }, get progress() { return progress; }, view, hud, input, link, prefs, sound, voice, play, arena, pause, resume, toTitle, T, FEEL };
}
boot();
