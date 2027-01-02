// Boot, menus, the chapter lifecycle and the frame loop.
import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { Gfx, autoTier, QUALITY, TIERS } from './gfx.js';
import { Pace, lowerTier } from '../core/pace.js';
import { loadModels } from './models.js';
import { loadKit } from './chars.js';
import { json } from './assets.js';
import { View, Body } from './view.js';
import { Hud, $, el, chLabel, bookName, CARE } from './hud.js';
import { Panels, kitList, gearText } from './panels.js';
import { Input, TouchUi, DEFAULT_KEYS } from './input.js';
import { Audio, scoreFor, ambFor, CAPTION } from './audio.js';
import { Hub } from './net.js';
import { Voice, speaking } from './voice.js';
import { T, DIFFICULTY } from '../core/tuning.js';
import { HEROES, HERO, BOOKS, ABILITIES, arcOf } from '../core/data.js';
import * as R from '../core/rpg.js';
import { readMarks, setMark, dropMark, cleanLog } from '../core/marks.js';
import { Mission } from '../core/mission.js';
import { Arena, ARENA_LOOK, pack } from '../core/arena.js';
import { makeLayout, ENV_IDS, ENVS } from '../core/layout.js';
import { lookFor, lookCtx } from '../core/looks.js';
import { botInput, botUi, fightInput } from '../core/bot.js';
import { NET, OP, ROSTER, zoneOf } from '../core/shared.js';
import { noInput } from '../core/sim.js';
import { clamp, damp } from '../core/util.js';

const Q = new URLSearchParams(location.search), TEST = Q.has('quick'), AUTO = Q.has('auto'), TRAILER = Q.has('trailer');
const ARCS = [...HEROES.map(h => h.id), 'all'];
const ALL = { id: 'all', name: 'The Whole Chronicle', title: 'Every viewpoint in reading order', order: 'Six books', surges: 'All paths', spren: '', color: '#d9bd82', blurb: 'Play every chapter of every book in the order it was written, changing viewpoint as the story does.', ideals: [] };
const arcDef = id => HERO[id] || ALL;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = { diff: 1, speed: 1, god: false, tapHold: false, autoGame: false, textSpeed: 1, autoText: false, hints: true, numbers: true, online: true, intro: true, quality: 'auto', scale: 1, shake: reduced ? 0 : 1, flash: reduced ? 0.3 : 1, fov: reduced ? 0 : 1, dof: 1, muted: false, music: 0.7, sfx: 0.8, voice: 0.9, subs: true, autoVoice: true, voiceChoices: true, captions: false, haptics: true, sens: 1, invert: false, autoCam: true, toggleSprint: false, toggleBlock: false, holdAttack: false, keys: {}, seen: {} };
const prefs = { ...DEF, ...(read('stormlight.prefs') || {}) }; prefs.keys = { ...DEFAULT_KEYS, ...prefs.keys }; prefs.seen = { ...prefs.seen };
if (TEST) Object.assign(prefs, { textSpeed: 3, seen: {}, autoVoice: Q.has('voice'), voiceChoices: Q.has('voice') });

const app = window.stormlight = { prefs, screen: 'loading', m: null, arc: 'kaladin', runs: 0, test: TEST };
const body = document.body;
app.sfx = (n, g, p) => app.audio?.play(n, g, p);
const load = (k, msg) => { $('load-fill').style.transform = `scaleX(${k})`; if (msg) $('load-msg').textContent = msg; };
function fatal(e) { console.error(e); body.dataset.screen = app.screen = 'error'; $('loading').hidden = true; $('fatal').hidden = false; if (e?.user) $('fatal-msg').textContent = e.user; }
$('fatal-retry').onclick = () => location.reload();

const books = {};
app.book = id => (books[id] ||= json(`data/${id}.json`).catch(e => { delete books[id]; throw e; }));
app.codex = () => json('data/codex.json');
const chapter = async i => { const c = app.C.index[i]; return (await app.book(c.book)).find(x => x.id === c.id); };
app.chapter = chapter;

// ------------------------------------------------------------ screens
const SCREENS = ['title', 'select', 'chapters', 'intro', 'pause', 'failed', 'results'];
function show(s) {
  app.screen = body.dataset.screen = s;
  for (const id of SCREENS) $(id).hidden = id !== s;
  const playing = s === 'play'; app.input?.enable(playing); app.voice?.pause(s === 'pause');
  $('touch').hidden = !(playing && app.input?.device === 'touch');
  $('hud').hidden = !app.m || !app.ready || s === 'intro'; $('dlg').style.visibility = playing ? '' : 'hidden';
  if (s !== 'play' && s !== 'select') setTimeout(() => $(s)?.querySelector('button.primary:not([hidden]), button')?.focus({ preventScroll: true }), 0);
}
const on = (id, f, snd = 'ui') => { $(id).onclick = e => { if (app.busy) return; app.sfx(snd); f(e); }; };

// ------------------------------------------------------------ saving
const describe = d => `${R.countDone(d)} chapters · ${arcDef(ARCS[d.arc] || 'kaladin').name} · best Oathgate ${d.best}`;
app.commit = () => { if (!TEST && R.validSave(app.save)) app.progress.checkpoint(app.save); };
const heroOf = arc => (HERO[arc] ? arc : arcOf(app.C.index[nextFor('all')]?.pov || 'Kaladin'));
function nextFor(arc) { const L = app.C.arcs[arc], r = marks.at[arc]; return r ? app.C.at[r.id] : L.find(i => !R.isDone(app.save, i)) ?? L[0]; }
const doneIn = arc => app.C.arcs[arc].filter(i => R.isDone(app.save, i)).length;
let marks = { last: null, at: {} }, markKey = '';
const resumePoint = () => marks.at[marks.last] || null;
const keepMarks = () => { if (!TEST) storage.set('stormlight.at', JSON.stringify(marks)); };
/** Saves the player's place inside a chapter whenever it moves on. */
function remember(force) {
  const m = app.m; if (!m || m.isArena || TEST || AUTO || !app.ready || m.phase === 'done') return;
  const g = m.g || {}, u = m.ui, key = `${app.runs}|${m.i}|${g.stage}|${u?.kind}|${u?.i}|${g.pick}|${g.round}|${g.stepN}|${g.left}|${m.found.size}`;
  if (key === markKey && !force) return; markKey = key;
  const s = m.snapshot(); if (s) { setMark(marks, app.arc, m.ch.id, s, app.hud.log || []); keepMarks(); }
}
const carryOn = r => startChapter(app.C.at[r.id], r.arc, r.beat, r.stats ? r : null);

// ------------------------------------------------------------ showcase behind menus
const show3 = { body: null, t: 0, want: null };
async function backdrop() {
  const L = makeLayout('plains', 1); L.solids = L.solids.filter(s => Math.hypot(s.x, s.z - 8) > 9);
  app.view.m = null; if (!(await app.view.load(L, 'dusk')) || app.m) return;
  app.view.fixedCam = t => { const sel = app.screen === 'select', narrow = innerWidth < 820 && innerHeight > 520, a = 0.5 + Math.sin(t * 0.08) * 0.35;
    const k = (show3.k = damp(show3.k || 0, sel ? 1 : 0, 4, 1 / 60)); const d = 9 - k * 4.6, cx = Math.sin(a * (1 - k * 0.6)), cz = Math.cos(a * (1 - k * 0.6));
    const off = narrow ? 0 : -1.6 * (1 - k), lift = narrow ? 0.9 * k + 1.6 * (1 - k) : 0;
    return { pos: [cx * d + off, 2.2 - k * 0.9, 8 + cz * d], look: [off, 2.6 - k * 1.55 - lift, 8], fov: 50 - k * 12, focus: Math.hypot(cx * d + off, 1 - k * 0.9, cz * d), dof: 0.8 + k * 0.6 }; };
}
function showcase(arc) {
  const hero = HERO[arc] ? arc : 'kaladin'; if (show3.want === hero && show3.body) return; show3.want = hero;
  show3.body?.dispose(); const b = show3.body = new Body(lookFor(ARENA_LOOK[hero], '', '', lookCtx(app.C, app.C.at['ob-060'] ?? 300, { ideal: 2 })));
  b.root.position.set(0, 0, 8); b.root.rotation.y = 0.35; b.fig?.play(b.weapon && /spear/.test(b.weapon) ? 'spearGuard' : 'idle', 0); if (b.weapon && !/spear|shardblade/.test(b.weapon)) b.showWeapon(false);
  if (b.fig) b.fig.u.uGlow.value.set(HERO[hero].color).multiplyScalar(0.08);
  app.view.layer.add(b.root);
}
function dropShowcase() { show3.body?.dispose(); show3.body = null; show3.want = null; app.view.fixedCam = null; }
function menuFrame(dt) {
  show3.t += dt; const b = show3.body;
  if (b) { b.update(dt, app.gfx.cam); if (Math.random() < dt * 10) app.view.fx.wisp((Math.random() - 0.5) * 0.6, Math.random() * 1.8, 8 + (Math.random() - 0.5) * 0.6, HERO[show3.want].color, 0.4); }
  if (app.view.fixedCam) { const r = app.view.fixedCam(show3.t); const c = app.gfx.cam; c.position.set(...r.pos); c.lookAt(...r.look); if (c.fov !== r.fov) { c.fov = r.fov; c.updateProjectionMatrix(); } app.view.cam.focus.set(0, 0, 8); }
  app.view.frame(dt);
}

// ------------------------------------------------------------ title & select
function refreshTitle() {
  const n = R.countDone(app.save), r = resumePoint(), has = n > 0 || r;
  $('m-continue').hidden = !has; $('m-play').classList.toggle('primary', !has);
  if (has) {
    const arc = r?.arc || ARCS[app.save.arc] || 'kaladin', i = r ? app.C.at[r.id] : nextFor(arc), c = app.C.index[i], sub = `${arcDef(arc).name} · ${chLabel(c)}: ${c.t}`;
    $('m-continue-sub').textContent = sub;
    // Fetch the book ahead of time and remind the player what they were doing.
    if (r?.stats) chapter(i).then(ch => { const b = R.beatsFor(ch, arc)[r.beat]; if (b && resumePoint() === r) $('m-continue-sub').textContent = `${sub} — ${b.obj}`; }).catch(() => {});
  }
  $('m-progress').textContent = `${n} of ${app.C.arcs.all.length} chapters walked`;
}
function toTitle() {
  starting++; endRun(); app.progress?.menu(); refreshTitle(); show('title'); app.audio?.score('title'); app.audio?.ambience('out');
  if (!app.view.fixedCam) { const tok = starting; fade(true); backdrop().then(() => { if (tok !== starting) return; showcase(app.arc); fade(false); }); } else { showcase(app.arc); fade(false); }
}
const fade = v => { $('fade').classList.toggle('on', v); body.dataset.loading = v ? '1' : ''; app.busy = v; };

function openSelect(mode = 'story') {
  app.selMode = mode; $('s-title').textContent = mode === 'arena' ? 'Choose your champion' : 'Choose your path'; $('s-chapters').hidden = mode === 'arena';
  const ids = mode === 'arena' ? ARCS.slice(0, -1) : ARCS; if (!ids.includes(app.arc)) app.arc = 'kaladin';
  $('s-list').replaceChildren(...ids.map(id => { const h = arcDef(id); return el('button', { id: 'h-' + id, role: 'radio', style: `--c:${h.color}`, onclick: () => { app.sfx('ui'); pick(id); }, ondblclick: () => $('s-go').click() }, el('b', { text: h.name }), el('small', { text: h.order }), el('em', { text: mode === 'arena' ? '' : `${doneIn(id)}/${app.C.arcs[id].length}` })); }));
  show('select'); pick(app.arc); $('h-' + app.arc)?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function pick(id) {
  app.arc = id; const h = arcDef(id), arena = app.selMode === 'arena'; body.style.setProperty('--accent', h.color);
  for (const b of $('s-list').children) b.setAttribute('aria-checked', b.id === 'h-' + id);
  $('s-order').textContent = h.order; $('s-name').textContent = h.name; $('s-sub').textContent = h.title; $('s-blurb').textContent = h.blurb;
  const L = app.C.arcs[id], at = arena ? app.C.index.length - 1 : nextFor(id), c = app.C.index[at], facts = [];
  if (id !== 'all') facts.push(['Powers', h.surges]); if (h.spren) facts.push(['Companion', h.spren]);
  if (!arena) { facts.push(['Chapters', `${doneIn(id)} of ${L.length}`], ['Next', `${bookName(c.book)} · ${chLabel(c)}`]); } else facts.push(['Best', `${app.save.best.toLocaleString()} · wave ${app.save.waves}`]);
  $('s-facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
  $('s-kit').replaceWith(Object.assign(id === 'all' ? el('ul', { class: 'kit' }) : kitList(R.kitFor(id, arena ? Math.max(3, ...h.ideals.map(i => i[1])) : app.C.idealAt(id, at), arena ? ARENA_LOOK[id] : c.pov, app.C, at)), { id: 's-kit' }));
  $('s-go').textContent = arena ? 'Defend' : doneIn(id) || marks.at[id] ? 'Continue' : 'Begin';
  if (app.view.fixedCam) showcase(id);
}

// ------------------------------------------------------------ chronicle browser
const cb = { arc: 'all', book: 'wok', sel: 0, back: 'title' };
function openChapters(arc = app.arc, back = app.screen) {
  cb.arc = arc; cb.back = back; cb.sel = app.m && !app.m.isArena ? app.m.at : nextFor(arc); cb.book = app.C.index[cb.sel].book; $('c-find').value = ''; $('c-arc').value = arc;
  show('chapters'); listChapters(true); info(cb.sel);
}
function listChapters(scroll) {
  const L = app.C.arcs[cb.arc], q = $('c-find').value.trim().toLowerCase(), I = app.C.index;
  const has = new Set(L.map(i => I[i].book)); if (!has.has(cb.book)) cb.book = I[L[0]].book;
  $('c-books').replaceChildren(...BOOKS.filter(b => has.has(b.id)).map(b => { const inb = L.filter(i => I[i].book === b.id); return el('button', { role: 'tab', id: 'b-' + b.id, 'aria-selected': String(b.id === cb.book && !q), onclick: () => { app.sfx('ui'); cb.book = b.id; $('c-find').value = ''; listChapters(); $('c-list').scrollTop = 0; info(inb[0]); } }, `${b.name} `, el('small', { class: 'dim', text: `${inb.filter(i => R.isDone(app.save, i)).length}/${inb.length}` })); }));
  const out = []; let part;
  for (const i of L) {
    const c = I[i]; if (q ? !(`${c.t} ${c.pov} ${c.n} ${c.id}`.toLowerCase().includes(q)) : c.book !== cb.book) continue;
    const head = q ? bookName(c.book) : c.part; if (head && head !== part) { part = head; out.push(el('h3', { text: head })); }
    const guest = cb.arc !== 'all' && !c.arcs.includes(cb.arc);
    out.push(el('button', { class: 'ch' + (R.isDone(app.save, i) ? ' done' : ''), 'data-i': i, 'aria-current': String(i === cb.sel), onclick: () => { app.sfx('ui'); info(i); }, ondblclick: () => { if (!app.busy) startChapter(i, cb.arc); } },
      el('span', { class: 'n', text: chLabel(c).replace('Chapter ', 'Ch. ').replace('Interlude ', '') }), el('span', {}, c.t, el('small', { text: `${c.pov}${guest ? ' (shared scene)' : ''}${c.era ? ' · ' + c.era : ''}` })), el('span', { class: 'ic', text: c.fight ? '⚔' : '', title: c.fight ? 'Combat' : '' })));
  }
  $('c-list').replaceChildren(...(out.length ? out : [el('p', { class: 'dim', text: 'No chapter matches.' })]));
  if (scroll) $('c-list').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
}
async function info(i) {
  cb.sel = i; const c = app.C.index[i], done = R.isDone(app.save, i), box = $('c-info');
  for (const b of $('c-list').querySelectorAll('.ch')) b.setAttribute('aria-current', String(+b.dataset.i === i));
  const more = el('div', { class: 'dim', text: '…' }), guest = cb.arc !== 'all' && !c.arcs.includes(cb.arc), mark = marks.at[cb.arc]?.id === c.id ? marks.at[cb.arc] : null;
  box.replaceChildren(el('p', { class: 'eyebrow', text: `${bookName(c.book)} · ${chLabel(c)}` }), el('h2', { text: c.t }), el('p', { class: 'tagline', text: `${ENVS[c.env]?.name || ''}${c.era ? ' · ' + c.era : ''}${done ? ' · Completed' : ''}` }),
    guest ? el('p', { class: 'tagline', text: `${HERO[cb.arc].name} takes part in this chapter. You play it through ${c.pov}’s eyes.` }) : '', more,
    el('div', { class: 'actions' }, mark?.stats ? el('button', { id: 'c-resume', class: 'primary', text: 'Resume', onclick: () => { if (app.busy) return; app.sfx('confirm'); carryOn(mark); } }) : '',
      el('button', { id: 'c-go', class: mark?.stats ? '' : 'primary', text: mark?.stats ? 'Start over' : done ? 'Play again' : 'Play chapter', onclick: () => { if (app.busy) return; app.sfx('confirm'); startChapter(i, cb.arc); } })));
  try {
    const ch = await chapter(i); if (cb.sel !== i) return; const beats = R.beatsFor(ch, cb.arc);
    const kinds = [...new Set(beats.map(b => KIND[b.type] || b.type))];
    more.className = ''; more.replaceChildren(el('p', { style: 'color:var(--light)', text: ch.place }),
      el('dl', {}, el('dt', { text: 'Viewpoint' }), el('dd', { text: [...new Set(beats.map(b => b.pov))].join(', ') }), el('dt', { text: 'Objectives' }), el('dd', { text: `${beats.length} · ${kinds.join(', ')}` }), el('dt', { text: 'Lore' }), el('dd', { text: `${ch.details.length} details` }), c.rw ? el('dt', { text: 'Reward' }) : '', c.rw ? el('dd', { text: c.rw[0] }) : ''),
      done ? el('p', {}, el('i', { text: ch.summary })) : '', ch.care ? el('p', { class: 'dim', text: 'Touches on despair and thoughts of suicide.' }) : '');
  } catch { more.textContent = 'Could not load this book. Check your connection.'; }
}
const KIND = { talk: 'Conversation', debate: 'Debate', explore: 'Travel', search: 'Investigation', gather: 'Gathering', fight: 'Battle', duel: 'Duel', boss: 'Boss', defend: 'Defence', survive: 'Survival', escape: 'Escape', chase: 'Pursuit', stealth: 'Stealth', escort: 'Escort', fly: 'Flight', bridge: 'Bridge run', command: 'Command', craft: 'Craft', oath: 'Oath', resolve: 'Resolve' };

// ------------------------------------------------------------ running a chapter
let starting = 0;
async function startChapter(i, arc = app.arc, from = 0, back = null) {
  const tok = ++starting; app.quickPanel = false; app.panels.close(); fade(true);
  const vid = app.C.index[i]?.id; if (vid && (!TEST || Q.has('voice')) && !AUTO) app.voice.load(vid);
  let ch; try { ch = await chapter(i); } catch { if (tok === starting) fade(false); return; }
  if (tok !== starting) return;
  endRun(true, true); app.arc = arc; app.save.arc = ARCS.indexOf(arc); app.save.ch = i;
  const o = { arc, diff: prefs.diff, quick: TEST && Q.get('quick') !== 'full', from, owed: AUTO ? null : m => { if (app.hud.m === m) for (const e of m.events) if (e.type === 'bark') { app.hud.event(e); e.type = 'barked'; } const L = app.hud.owed(); app.carried = (app.carried || 0) + L.length; return L; } };
  let m; try { m = new Mission(ch, app.C, app.save, { ...o, resume: back }); } catch (e) { if (!back) throw e; console.warn(e); back = null; m = new Mission(ch, app.C, app.save, o); }
  app.progress?.hold(); app.commit();
  await begin(m, tok); if (tok !== starting) return;
  if (back) app.hud.log = cleanLog(back.log);
  const c = app.C.index[i];
  if ((prefs.intro || (ch.care && !back)) && !from && !back && !AUTO) {
    $('i-book').textContent = `${bookName(c.book)}${c.part ? ' · ' + c.part : ''}`; $('i-num').textContent = chLabel(c) + (ch.era ? ` · ${ch.era}` : ''); $('i-title').textContent = ch.title;
    $('i-place').textContent = `${ch.place} — ${m.who}`; $('i-epi').hidden = !ch.epigraph; $('i-epi').children[0].textContent = ch.epigraph || ''; $('i-epi').children[1].textContent = ch.source || '';
    $('i-care').hidden = !ch.care; $('i-care').replaceChildren(...(ch.care ? [...CARE(), el('button', { id: 'i-skip', text: 'Skip this chapter', onclick: () => { const n = after(i); n === undefined ? toTitle() : startChapter(n, arc); } })] : []));
    show('intro');
    const epi = $('i-epi'); epi.classList.remove('voiced');
    if (ch.epigraph) app.voice.loading?.then(() => { if (app.m === m && app.screen === 'intro' && app.voice.has('', ch.epigraph)) { epi.classList.add('voiced'); app.voice.say('', ch.epigraph); } });
  } else enter();
  fade(false);
}
const after = i => { const L = app.C.arcs[app.arc]; return L.find(j => j > i); };
function enter() { const m = app.m; if (!m) return; app.voice.stop(); app.held = false; show('play'); if (!m.isArena) app.hud.banner(chLabel(app.C.index[m.at]), m.ch.title, m.ch.place); else app.hud.banner('Endless defence', 'Hold the Oathgate', 'Keep the gate standing'); connect(); remember(true); }
async function startArena(hero = heroOf(app.arc)) {
  const tok = ++starting; app.quickPanel = false; app.panels.close(); fade(true); endRun(true); app.arc = hero;
  const m = new Arena(app.C, app.save, hero, { diff: prefs.diff, hub: app.hub });
  app.progress?.start('oathgate-v1'); await begin(m, tok); if (tok !== starting) return; fade(false); enter();
}
async function begin(m, tok) {
  try { await stage(m, tok); } catch (e) { console.warn(e); if (tok === starting) { toTitle(); $('m-progress').textContent = 'That chapter could not be loaded. Check your connection and try again.'; } }
}
async function stage(m, tok) {
  dropShowcase(); app.held = true; app.ready = false; app.switching = false; app.m = m; app.view.attach(m); app.view.fighting = undefined; app.view.compName = null; app.acc = 0; app.over = false; app.runs++; body.dataset.runs = app.runs;
  body.style.setProperty('--accent', HERO[m.hero].color); app.hud.lastPov = null; app.hud.curSub = null;
  retier(); await app.view.load(m.w.L, m.mood); if (tok !== starting) return;
  m.events = m.events.filter(e => e.type !== 'scene' && e.type !== 'mood'); app.sceneOf = m.w;
  app.hud.mount(m); tune(); app.ready = true;
}
function tune() { const m = app.m; if (!m) return; m.w.god = (prefs.god && !m.isArena) || AUTO || (TEST && Q.get('quick') === 'full'); app.audio?.score(scoreFor(m)); app.audio?.ambience(ambFor(m)); }
function endRun(keepNet, keepVoice) {
  if (!keepVoice) app.voice?.unload();
  if (!app.m) return; app.voice?.stop(); remember(true); if (app.m.isArena) bankArena();
  app.m = null; app.ready = false; app.view.m = null; app.view.clearActors(); app.hud.unmount(); if (!keepNet) app.hub.stop();
  for (const k of Object.keys($('hud').dataset)) delete $('hud').dataset[k];
}
function pause() { if (app.screen !== 'play') return; const m = app.m; $('p-goal').textContent = m.isArena ? m.status() : m.beat?.obj || ''; for (const id of ['p-skip', 'p-restart', 'p-journal']) $(id).hidden = !!m.isArena; remember(true); if (!m.isArena || !app.hub.online) app.hub.stop(); show('pause'); }
function resume() { if (app.screen !== 'pause') return; show('play'); connect(); }
app.pause = pause; app.resume = resume; app.startChapter = startChapter; app.startArena = startArena; app.toTitle = toTitle;

function sheet() { const m = app.m; if (m) { app.panels.sheet(m.hero, m.isArena ? app.C.index.length - 1 : m.at); } else { const h = heroOf(app.arc); app.panels.sheet(h, nextFor(h)); } }
app.respec = () => app.m?.refresh();

function complete() {
  const m = app.m, s = m.stats, d = app.save, i = m.at, first = !R.isDone(d, i), heroes = [...new Set(m.beats.map(b => arcOf(b.pov)))];
  let ups = 0; for (const h of heroes) { const u = R.gainXp(d, app.C, h, i, first ? s.xp : s.xp / 3); if (h === m.hero) ups = u; }
  R.add(d, 'spheres', first ? s.coins : s.coins / 3); R.add(d, 'kills', s.kills); R.add(d, 'lore', s.found.length); R.add(d, 'perfects', s.perfects);
  if (first) for (const t of s.tones) R.virtue(d, t);
  R.setDone(d, i); d.tonics = clamp(Math.max(2, m.w.p.tonics), 0, 9);
  const g = R.gearOf(app.C, i); let equipped = false;
  if (g && first) { if (g.slot < 0) d.tonics = Math.min(9, d.tonics + 1); else { const r = d.h[HERO[m.hero].index], cur = r[6 + g.slot] && R.gearOf(app.C, r[6 + g.slot] - 1); if (!cur || cur.tier <= g.tier) equipped = R.equip(d, app.C, m.hero, i); } }
  const n = after(i); if (n !== undefined) d.ch = n;
  dropMark(marks, app.arc); if (n !== undefined && !TEST && !AUTO) setMark(marks, app.arc, app.C.index[n].id, null); keepMarks(); app.commit();
  const hs = R.heroState(d, app.C, m.hero, n ?? i), c = app.C.index[i];
  const tally = [['Experience', first ? s.xp : Math.floor(s.xp / 3)], ['Spheres', first ? s.coins : Math.floor(s.coins / 3)], ['Lore found', `${s.found.length}/${m.ch.details.length}`]]; if (s.kills) tally.push(['Foes felled', s.kills]); if (s.perfects) tally.push(['Perfect', s.perfects]);
  $('r-body').replaceChildren(el('p', { class: 'eyebrow', text: `${bookName(c.book)} · ${chLabel(c)} complete` }), el('h2', { text: m.ch.title }), el('p', {}, el('i', { text: m.ch.summary })),
    el('div', { class: 'tally' }, tally.map(([k, v]) => el('div', {}, el('b', { 'data-n': typeof v === 'number' ? v : null, text: typeof v === 'number' ? 0 : v }), el('span', { text: k })))),
    ups > 0 ? el('p', { style: 'color:var(--light);font-weight:700', text: `▲ ${HERO[m.hero].name} reached level ${R.heroState(d, app.C, m.hero, i).level}` }) : '',
    g ? el('div', { class: 'reward' }, el('p', { class: 'eyebrow', text: first ? (equipped ? 'Reward · equipped' : 'Reward') : 'Already earned' }), el('b', { text: g.name }), el('span', { style: 'color:#9fe0b0;margin-left:10px', text: gearText(g) }), el('p', { text: m.ch.reward.text })) : '',
    n === undefined ? el('div', { class: 'reward' }, el('b', { text: 'The end of this path' }), el('p', { text: `${arcDef(app.arc).name}’s story is told, for now. ${doneIn(app.arc)} of ${app.C.arcs[app.arc].length} chapters walked.` })) : '',
    el('details', {}, el('summary', { style: 'cursor:pointer;min-height:44px;line-height:44px;color:var(--gold)', text: `All ${m.ch.details.length} details of this chapter` }), m.ch.details.map(x => el('div', { class: 'entry' }, el('b', { text: x.title }), el('p', { text: x.text })))));
  $('r-next').hidden = n === undefined; $('r-next').textContent = n !== undefined ? `Next: ${chLabel(app.C.index[n])}` : ''; $('r-next').dataset.i = n ?? '';
  $('r-sheet').textContent = hs.points || hs.tPoints ? 'Character ✦' : 'Character'; $('results').dataset.ch = m.ch.id;
  if (!speaking(app.hud.carry)) app.voice.stop(); app.audio?.sting('done'); if (ups > 0) setTimeout(() => app.sfx('level'), 900);
  show('results'); countUp();
}
function countUp() { const t0 = performance.now(), els = [...$('r-body').querySelectorAll('[data-n]')]; const f = () => { const k = TEST ? 1 : Math.min(1, (performance.now() - t0) / 900); for (const e of els) e.textContent = Math.round(e.dataset.n * (1 - (1 - k) ** 3)).toLocaleString(); if (k < 1) requestAnimationFrame(f); }; f(); }
function bankArena() {
  const m = app.m; if (!m?.isArena || m.banked === m.run || !m.score) return; m.banked = m.run; const d = app.save, best = m.score > d.best;
  d.best = Math.max(d.best, Math.min(9e6, Math.floor(m.score))); d.waves = Math.max(d.waves, Math.min(9999, m.wave)); R.add(d, 'kills', m.kills); R.add(d, 'spheres', m.wave * 10);
  if (!TEST) { app.progress.finish(Math.min(9e6, Math.floor(m.score)), R.clone(d)); app.progress.start('oathgate-v1'); }
  return best;
}
const TIPS = { stealth: 'Watch the cones of sight and wait for a gap, keep cover between you, or distract them. Sprinting makes you easier to notice.', bridge: 'Hold block as soon as the volley is called.', survive: 'Keep moving and dodge out of marked ground just before it strikes.', defend: 'Stay near what you protect. Some foes go straight for it.', escape: 'Keep sprinting for the exit and sidestep the marked ground.' };
function failed(why) {
  const m = app.m; $('f-why').textContent = why; $('f-tip').textContent = (TIPS[m.beat.type] || 'Dodge out of red ground, block just before a blow lands to parry and then strike back, and drink a tonic before it is too late.') + (m.fails > 1 ? ' Your foes will press a little less hard.' : '');
  app.voice.stop(); app.hud.curSub = null; app.hud.subs = []; $('h-subs').replaceChildren(); app.audio?.sting('fail'); show('failed');
}

// ------------------------------------------------------------ live
app.hub = new Hub({
  swap: () => { if (app.m?.isArena) { bankArena(); app.m.setHub(app.hub); app.m.banked = -1; } },
  log: ([, k, id, v]) => {
    const m = app.m, h = app.hub; if (!m) return; const mine = id === h.id;
    if (k === 1) { if (mine) { app.hud.feed('You lend your Light'); return; } const p = m.w.p; if (!p.dead) { m.w.heal(p, p.maxHp * 0.3); m.w.gain(40); app.view.fx.aura(p, '#ffe9a0'); } app.hud.feed(`${h.nameOf(id)} lends you Light`); app.sfx('heal'); }
    if (k === 2) { app.hud.banner('Unity', 'We are Radiant', 'Power surges through every traveller for 30 seconds', 3.5); app.sfx('oath', 0.7); app.view.fx.aura(m.w.p, '#ffe9a0'); }
    if (k === 3) app.hud.feed(`${h.nameOf(id)} felled a ${ROSTER[v]?.[0]} at the Oathgate`);
    if (k === 4 && !m.isArena && v % 5 === 0) app.hud.feed(`The Oathgate held through wave ${v}`);
  },
  event: (e, seat) => {
    const b = app.view.peers.get(seat); if (e.k === 1) { const c = app.C.index[e.v]; if (c) app.hud.feed(`${app.hub.nameOf(seat)} finished ${chLabel(c)}`); return; }
    if (e.k === 2) { app.hud.feed(`${app.hub.nameOf(seat)} swore an Ideal`); if (b) app.view.fx.oath(b.pos, HERO[b.hero].color); return; }
    const A = Object.values(ABILITIES)[e.v]; if (e.k === 0 && b && A) { if (['nova', 'pull', 'root', 'mark'].includes(A.kind)) app.view.fx.nova(b.pos.x, b.pos.z, A.r, A.color); else if (A.kind === 'cone') app.view.fx.cone(b.pos.x, b.pos.z, b.yaw, A.r, A.color); else app.view.fx.aura(b.pos, A.color); }
  },
});
function connect() { if (prefs.online && app.client && app.m && !app.hub.want && !AUTO) app.hub.start(app.client); }
function aid() {
  if (!app.m) return; const now = performance.now(); if (now - (app.aidAt || -1e9) < NET.aidGapMs) { app.hud.feed('Your Light is still gathering'); return; }
  app.aidAt = now; app.hub.op(OP.AID); app.view.fx.aura(app.m.w.p, '#ffe9a0'); app.sfx('aura');
  if (!app.hub.online || !app.hub.peers.length) { for (const a of app.m.w.allies) app.m.w.heal(a, a.maxHp * 0.3); }
}
const zone = m => (m.isArena ? NET.arena : zoneOf(m.at, ENV_IDS.indexOf(m.env)));
function netFrame(dt) {
  const m = app.m, h = app.hub, p = m.w.p, z = zone(m);
  h.update(dt, pack(p, app.view.netAnim(), p.surge ? 1 : 0), HERO[m.hero].index, z);
  const W = h.w, surge = !!W && W.surge > h.now; p.surge = surge;
  const vis = [], list = [];
  for (const q of h.peers) {
    const s = q.s, H = HEROES[s?.h] || HEROES[0]; if (!s) { list.push({ id: q.id, name: q.name, where: 'arriving', color: H.color }); continue; }
    const same = s.z === z, ci = Math.floor((s.z - 10) / 32), env = ENV_IDS[(s.z - 10) % 32], c = app.C.index[ci];
    if (same || (!m.isArena && s.z !== NET.arena && env === m.env)) vis.push({ id: q.id, hero: H.id, name: ARENA_LOOK[H.id], label: q.name, x: s.p[0] / 10, y: s.p[1] / 10, z: s.p[2] / 10, yaw: s.p[3] / 100, anim: s.p[4], ghost: !same });
    const where = same ? 'beside you' : s.z === NET.arena ? 'Oathgate' : c ? `${BOOKS.find(b => b.id === c.book).short} · ${chLabel(c)}` : '';
    list.push({ id: q.id, name: q.name, where, color: H.color, join: same || list.some(l => l.join) ? null : s.z === NET.arena ? () => startArena() : c ? () => startChapter(ci, c.arcs.includes(H.id) ? H.id : 'all') : null });
  }
  if (!app.view.loading) app.view.syncPeers(vis, dt);
  app.hud.net(h.status, h.peers.length, W?.unity || 0, surge, list);
}

// ------------------------------------------------------------ loop
const ABIL = Object.keys(ABILITIES);
async function changeScene() {
  const m = app.m; app.sceneOf = m.w; fade(true); app.switching = true;
  retier();
  try { await app.view.load(m.w.L, m.mood); } catch (e) { console.warn(e); app.switching = false; if (app.m === m) toTitle(); return; } finally { if (app.m === m) { app.switching = false; fade(false); tune(); } else app.switching = false; }
}
function handle(e) {
  const m = app.m;
  switch (e.type) {
    case 'scene': return;
    case 'mood': app.view.setMood(e.mood).then(tune); return;
    case 'hero': body.style.setProperty('--accent', HERO[e.hero].color); break;
    case 'beat': tune(); break;
    case 'play': tune(); break;
    case 'beatDone': app.hub.op(OP.DEED); break;
    case 'kill': if (e.a.team === 1 && !m.isArena && e.src?.hero) app.hub.op(OP.KILL); break;
    case 'cast': app.hub.emit(0, ABIL.indexOf(e.ab.id)); break;
    case 'oath': app.hub.emit(2, e.ideal); app.audio?.sting('oath'); break;
    case 'hurt': buzz(30); break; case 'parry': buzz(50); break;
    case 'complete': app.hub.emit(1, m.at); app.over = true; setTimeout(() => { if (app.m === m) complete(); }, TEST ? 50 : 900); break;
    case 'failed': setTimeout(() => { if (app.m === m && m.phase === 'failed') { if (AUTO) m.fails > 3 ? m.skip() : m.retry(); else failed(e.why); } }, T.retryDelaySec * 1000); break;
    case 'arenaOver': { const best = bankArena(); app.hud.banner('The Oathgate has fallen', `Wave ${e.wave}`, `Score ${e.score.toLocaleString()}${best ? ' · a new best' : ''} · the defence begins again shortly`, 6); app.audio?.sting('fail'); break; }
  }
  app.view.event(e); app.hud.event(e); const c = app.audio?.event(e, m.w.p);
  if (c && prefs.captions && CAPTION[c[0]] && !app.hud.curSub && performance.now() - (app.capAt || 0) > 4000) { app.capAt = performance.now(); app.hud.sub('', `[${CAPTION[c[0]]}]`, 1.5); }
}
const buzz = ms => { if (prefs.haptics && app.input.device === 'touch') navigator.vibrate?.(ms); };
const thunder = () => { app.sfx('thunder', 0.5); if (prefs.captions && !app.hud.curSub) app.hud.sub('', '[Thunder]', 1.5); };

function stepGame(dt) {
  const m = app.m; m.w.viewYaw = app.view.cam.yaw;
  if (AUTO || TEST && Q.has('bot')) {
    if (m.ui) { app.botT = (app.botT || 0) + dt; if (app.botT > 0.15 || m.ui.kind === 'game' || m.ui.kind === 'hold') { app.botT = 0; botUi(m); } }
    m.step(dt, m.isArena ? fightBot(m) : botInput(m));
  } else {
    if (prefs.autoGame && m.ui?.kind === 'game') m.act('auto');
    const inp = m.ui ? noInput() : app.input.read(app.view.cam.yaw, m.w.p.mode === 'fly');
    m.step(dt, inp);
  }
  if (m.w !== app.sceneOf) { m.events = m.events.filter(e => !e.a && e.x === undefined); changeScene(); }
  const ev = m.events; if (ev.length) { m.events = []; for (const e of ev) { handle(e); if (app.m !== m) return; } }
}
const fightBot = m => fightInput(m.w, noInput(), (m.mem ||= {}));

let last = performance.now(); const pace = new Pace();
const retier = () => { if (!Q.get('q') && !TEST) app.gfx.setTier(QUALITY[prefs.quality] ? prefs.quality : app.autoTier); };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  try { tick(dt, raw); } catch (e) { console.error(e); app.errors = (app.errors || 0) + 1; body.dataset.errors = app.errors; if (app.errors > 20) fatal(e); }
}
function tick(dt, raw) {
  if (app.screen === 'error') return;
  app.input.poll(dt); app.voice.tick();
  const m = app.m;
  if (!m) { if (app.view.W && !app.view.loading && !(TEST && app.frames++ % 4)) menuFrame(dt); return; }
  if (!app.ready) return;
  const live = app.screen === 'play' || (m.isArena && app.hub.online && app.screen === 'pause');
  const [lx, ly, z] = app.input.takeLook(); if (lx || ly) app.view.look(lx, ly); if (z) app.view.zoom(z);
  if (live && !app.switching && !app.view.loading) {
    const rate = (m.isArena ? 1 : prefs.speed) * (TEST && !m.isArena ? 3 : 1);
    app.acc += dt * rate; let n = 0; const max = T.maxCatchUpSteps * (TEST ? 4 : 1.2);
    while (app.acc >= T.stepSec && n++ < max) { app.acc -= T.stepSec; stepGame(T.stepSec); if (app.m !== m || app.switching) break; }
    if (n >= max) app.acc = 0;
    if (app.m !== m) return;
    remember(); netFrame(dt);
  }
  if (app.switching || app.view.loading) return;
  const draw = !TEST || (app.frames = (app.frames || 0) + 1) % 3 === 0;
  app.view.frame(live ? dt : 0, draw);
  if (live) { app.hud.update(dt); expose(dt); }
  // trade resolution for a steady frame rate
  const g = app.gfx, r = !TEST && live ? pace.feed(raw, g.scale) : null;
  if (r) {
    if (r.scale !== g.scale) { g.scale = r.scale; g.resize(innerWidth, innerHeight); }
    if (r.lower && prefs.quality === 'auto' && !Q.get('q') && g.tier === app.autoTier) app.autoTier = lowerTier(TIERS, g.tier);
  }
}

app.frames = 0;
let expT = 0;
function expose(dt) {
  if ((expT -= dt) > 0) return; expT = 0.1; const m = app.m, p = m.w.p;
  Object.assign($('hud').dataset, { ch: m.ch.id, beat: m.i, beats: m.beats.length, type: m.beat?.type || '', phase: m.phase, ui: m.ui?.kind || '', hp: Math.ceil(p.hp), maxhp: p.maxHp, light: Math.floor(p.light), maxlight: p.maxLight, x: p.x.toFixed(1), z: p.z.toFixed(1), y: p.y.toFixed(1), env: m.env, foes: m.w.foes.length, hero: m.hero, lvl: m.w.S.level, net: app.hub.status, peers: app.hub.peers.length, seen: app.view.peers.size, unity: app.hub.w?.unity || 0, wave: m.isArena ? m.wave : 0, score: m.isArena ? m.score : 0, done: R.countDone(app.save), st: p.st, voice: app.voice.state, spoken: app.voice.played, speaking: app.voice.cur ? 1 : 0,
    carried: app.carried || 0, focus: app.gfx.dof.focus.toFixed(2), blur: app.gfx.dof.amount.toFixed(2), lens: prefs.dof, shaders: app.gfx.shaderErrors });
}

// ------------------------------------------------------------ prefs & wiring
app.applyPrefs = () => {
  document.documentElement.style.setProperty('--u', prefs.scale);
  if (app.view) Object.assign(app.view.opts, { shake: prefs.shake, flash: prefs.flash, fov: prefs.fov, autoCam: prefs.autoCam, dof: prefs.dof });
  app.audio?.apply(); app.hud?.syncVoiceUi();
  if (app.m && !app.m.isArena && app.voice?.on && !app.voice.id && (!TEST || Q.has('voice')) && !AUTO) app.voice.load(app.m.ch.id);
  if (app.gfx && !Q.get('q')) { const t = QUALITY[prefs.quality] ? prefs.quality : app.autoTier; if (t !== app.gfx.tier) { app.gfx.setTier(t); app.retier = true; } }
  if (app.m) { app.m.w.diff = DIFF(prefs.diff); if (!app.m.isArena) app.m.o.diff = prefs.diff; tune(); if (prefs.online && app.screen === 'play') connect(); if (!prefs.online) app.hub.stop(); }
  if (!TEST) storage.set('stormlight.prefs', JSON.stringify(prefs));
};
const DIFF = i => DIFFICULTY[i] || DIFFICULTY[1];
app.panelClosed = () => { if (app.retier && app.m) { app.retier = false; changeScene(); } if (app.quickPanel) { app.quickPanel = false; resume(); } };
app.uiOpened = () => { app.input?.clear(); };
app.uiClosed = () => { app.input?.clear(); };

function wire() {
  on('m-continue', () => { const r = resumePoint(), arc = ARCS[app.save.arc] || 'kaladin'; if (r) carryOn(r); else startChapter(nextFor(arc), arc); }, 'confirm');
  on('m-play', () => openSelect('story')); on('m-arena', () => openSelect('arena')); on('m-chapters', () => openChapters(R.countDone(app.save) ? app.arc : 'all', 'title'));
  on('m-sheet', sheet); on('m-codex', () => app.panels.codex(app.C.index[app.save.ch]?.book)); on('m-help', () => app.panels.help()); on('m-settings', () => app.panels.settings());
  on('s-back', toTitle, 'back'); on('s-go', () => (app.selMode === 'arena' ? startArena(app.arc) : marks.at[app.arc] ? carryOn(marks.at[app.arc]) : startChapter(nextFor(app.arc), app.arc)), 'confirm'); on('s-chapters', () => openChapters(app.arc, 'select'));
  $('c-arc').replaceChildren(...['all', ...ARCS.slice(0, -1)].map(id => el('option', { value: id, text: arcDef(id).name })));
  $('c-arc').onchange = e => { cb.arc = e.target.value; cb.sel = nextFor(cb.arc); cb.book = app.C.index[cb.sel].book; listChapters(true); info(cb.sel); };
  $('c-find').oninput = () => listChapters();
  on('c-back', () => (cb.back === 'title' ? toTitle() : show(cb.back)), 'back');
  on('i-go', enter, 'confirm'); $('i-epi').onclick = () => { const t = app.m?.ch.epigraph; if (t) app.voice.say('', t); }; on('i-back', toTitle, 'back');
  const quick = f => () => { if (app.screen !== 'play') return; pause(); app.quickPanel = true; f(); };
  app.openSheet = quick(sheet); app.openJournal = quick(() => (app.m.isArena ? app.panels.help() : app.panels.journal(app.m)));
  on('h-pause', pause); on('h-sheet', app.openSheet); on('h-journal', app.openJournal); on('h-aid', aid, 'ui');
  on('p-resume', resume); on('p-sheet', sheet); on('p-journal', () => app.panels.journal(app.m)); on('p-chapters', () => openChapters(app.arc, 'pause'));
  on('p-skip', () => { resume(); app.voice.stop(); app.hud.curSub = null; app.hud.subs = []; $('h-subs').replaceChildren(); app.m.skip(); }); on('p-restart', () => startChapter(app.m.at, app.arc)); on('p-help', () => app.panels.help()); on('p-settings', () => app.panels.settings()); on('p-quit', toTitle, 'back');
  on('f-retry', () => { app.m.retry(); show('play'); }, 'confirm'); on('f-skip', () => { app.m.skip(); show('play'); }); on('f-quit', toTitle, 'back');
  on('r-next', () => startChapter(+$('r-next').dataset.i, app.arc), 'confirm'); on('r-sheet', sheet); on('r-chapters', () => openChapters(app.arc, 'results')); on('r-menu', toTitle, 'back');
  $('h-prompt').style.pointerEvents = 'auto'; $('h-prompt').onclick = () => { app.input.hits.interact = true; };

  app.input = new Input($('stage'), prefs, {
    device: d => { body.dataset.device = d; $('touch').hidden = !(app.screen === 'play' && d === 'touch'); },
    key: e => {
      if (app.panels.capture) { app.panels.capture(e.code); return true; }
      if (app.busy && !app.ready) return true;
      if (app.panels.open) { if (e.code === 'Escape' || (e.code === prefs.keys.sheet && app.panels.kind === 'sheet') || (e.code === prefs.keys.journal && app.panels.kind === 'journal')) { app.panels.close(); return true; } return false; }
      if (e.code === 'Escape' || (e.code === 'KeyP' && app.screen === 'play')) { ({ play: pause, pause: resume, select: toTitle, chapters: () => $('c-back').click(), intro: toTitle })[app.screen]?.(); return true; }
      if (app.screen !== 'play' || !app.m) return false;
      if (app.m.ui) { app.hud.syncUi(); if (app.hud.key(e.code, true)) return true; }
      if (e.code === prefs.keys.sheet) { app.openSheet(); return true; } if (e.code === prefs.keys.journal) { app.openJournal(); return true; } if (e.code === prefs.keys.aid) { aid(); return true; }
      return !!app.m.ui && e.code !== 'Tab';
    },
    keyUp: e => { if (app.m?.ui) app.hud.key(e.code, false); },
    pad: (i, down) => {
      if (app.busy && down && !app.ready) return true;
      if (app.screen === 'play' && app.m?.ui) {
        const u = app.m.ui; app.hud.syncUi();
        if (app.hud.pend) { if (down && i === 0) app.hud.advance(); return i !== 9; }
        if (u.kind === 'choice' || u.kind === 'debate') { if (down) { const bs = [...$('d-body').querySelectorAll('button:not(:disabled)')], k = bs.indexOf(document.activeElement); if (i === 12 || i === 13) bs[(k + (i === 13 ? 1 : bs.length - 1)) % bs.length]?.focus(); if (i === 0) (bs[k] || bs[0])?.click(); } return i !== 9; }
        if (u.kind === 'game' && u.game === 'seq') { if (down && i < 4) app.hud.key('Digit' + (i + 1), true); return i !== 9; }
        if (i === 0) { app.hud.key('Space', down); return true; } return false;
      }
      if (app.screen !== 'play' && down && i === 0) { const a = document.activeElement; (a && a !== body ? a : document.querySelector('.screen:not([hidden]) button.primary'))?.click(); return true; }
      if (app.screen !== 'play' && down && (i === 12 || i === 13)) { const root = app.panels.open ? $('panel') : $(app.screen); const bs = [...(root?.querySelectorAll('button:not(:disabled)') || [])].filter(b => b.offsetParent); const k = bs.indexOf(document.activeElement); bs[(k + (i === 13 ? 1 : bs.length - 1)) % bs.length]?.focus(); return true; }
      if (app.panels.open && down && i === 1) { app.panels.close(); return true; }
      return false;
    },
    tap: () => { const f = app.m?.focus(); if (f && f.kind !== 'lure') app.input.hits.interact = true; },
  });
  if (Q.has('touch')) app.input.device = 'touch'; body.dataset.device = app.input.device;
  app.touch = new TouchUi(app.input, $('touch'));
  const fit = () => { if (innerWidth && innerHeight && (app.gfx.w !== innerWidth || app.gfx.h !== innerHeight)) { app.gfx.resize(innerWidth, innerHeight); app.hud.resize(); } };
  addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit);
  addEventListener('orientationchange', () => { fit(); setTimeout(fit, 300); setTimeout(fit, 800); }); // iOS settles late
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); remember(); fatal({ user: 'The graphics context was lost. Reload to carry on from this objective.' }); });
  addEventListener('pagehide', () => remember(true));
  lifecycle(() => { app.input.clear(); remember(true); if (app.screen === 'play' && !TEST) { pause(); app.hub.stop(); } }, () => { last = performance.now(); });
}

async function boot() {
  try {
    load(0.1, 'Opening the chronicle…');
    const idx = json('data/index.json');
    const g = app.gfx = new Gfx($('scene'), Q.get('q') || (TEST ? 'min' : TRAILER ? 'high' : prefs.quality));
    app.autoTier = autoTier(g.r.getContext()); if (TRAILER || Q.has('shot')) g.force = 1; g.resize(innerWidth, innerHeight);
    await g.init(); load(0.3, 'Shaping stone and storm…');
    const low = g.tier === 'min' || g.tier === 'low';
    const [index] = await Promise.all([idx, loadModels(g).then(() => load(0.6, 'Waking the Radiants…')), loadKit(low, g.tier === 'min')]);
    app.C = R.chronicle(index); app.view = new View(g); app.view.onThunder = thunder;
    app.hud = new Hud(app); app.panels = new Panels(app);
    if (TRAILER) { app.save = R.newSave(); body.dataset.trailer = '1'; body.dataset.screen = app.screen = 'trailer'; $('loading').hidden = true; (await import('./trailer.js')).install(app); return; }
    app.progress = createProgress('stormlight', { initial: R.newSave(), valid: R.validSave, legacy: () => null, describe });
    app.save = R.clone(app.progress.data); app.arc = ARCS[app.save.arc] || 'kaladin';
    if (!TEST) { marks = readMarks(read('stormlight.at'), app.C, ARCS); if (marks.last) app.arc = marks.last; }
    app.audio = new Audio(prefs); app.voice = new Voice(app.audio, prefs); wire(); app.applyPrefs();
    load(0.85, 'The highstorm passes…');
    const direct = Q.get('ch') === 'ed-prologue' ? 'wor-i9' : Q.get('ch');
    if (!(direct && app.C.at[direct] !== undefined)) { await backdrop(); showcase(app.arc); }
    $('loading').hidden = true; refreshTitle(); show('title'); app.audio.score('title');
    requestAnimationFrame(frame);
    app.progress.mount({ hosts: [$('m-settings')], boards: { 'oathgate-v1': 'Hold the Oathgate' }, describe, apply: (d, reset) => { app.save = R.clone(d); if (reset) { marks = readMarks(null); keepMarks(); } refreshTitle(); }, ready: c => { app.client = c; if (app.screen === 'play') connect(); } });
    if (direct && app.C.at[direct] !== undefined) startChapter(app.C.at[direct], ARCS.includes(Q.get('arc')) ? Q.get('arc') : 'all', +Q.get('beat') || 0);
    else if (Q.has('arena')) startArena(HERO[Q.get('arena')] ? Q.get('arena') : 'kaladin');
  } catch (e) { fatal(e); }
}
boot();
