// Boot, screens, saving and the main loop.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import * as R from './rules.js';
import { Game, NO_INPUT, loadSite, chapterOf, castOf } from './game.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link } from './live.js';
import { MODE, ACT, EMOTE, QUARRY, peerColor, packHero, unpackHero, SITE_IDS, blank, validSave, checkpoint, describe } from './net.js';
import { Sound, fightCues, trialCues } from './audio.js';
import { Hud, hintFor, $, el, btn } from './hud.js';
import { Sheets, Creator } from './menus.js';
import { ABIL, COMPANIONS, PARTY, CLASSES, ANCESTRY, TRAITS } from './data.js';
import { CHAPTERS, SITES } from '../story/index.js';
import { clamp } from './util.js';
import { buildLayout } from './world.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: an autopilot hurries through the campaign for automated tests. Nothing is recorded.
// ?quick=flow also waits at the harbor to be paused.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clone = o => JSON.parse(JSON.stringify(o));
const PLAYABLE = CHAPTERS.filter(c => R.CHAPTER_START[c.id]);

// ---------------------------------------------------------------- preferences and saves
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } } };
const PREF = 'tomb-of-annihilation.prefs-v1', SAVE = 'tomb-of-annihilation.save-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', voice: 1, music: 0.7, sfx: 0.8, muted: false, auto: true, subs: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.3 : 1, dof: 1, rumble: true, invertFly: false, sens: 1,
  difficulty: 'normal', pace: 1, hints: true, toggleRun: false, text: 1, live: true, fast: false, keys: clone(DEFAULT_KEYS) };
const savedPrefs = TRAILER ? null : store.get(PREF);
if (savedPrefs && typeof savedPrefs === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof savedPrefs[k] === typeof prefs[k]) prefs[k] = savedPrefs[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(savedPrefs.keys?.[k]) && savedPrefs.keys[k].length) prefs.keys[k] = savedPrefs.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!DIFFICULTY[prefs.difficulty]) prefs.difficulty = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
let local = (() => { const s = TRAILER ? null : store.get(SAVE); return R.validGame(s) ? s : null; })();

// ---------------------------------------------------------------- state
let view, hud, input, sound, link, sheets, creator;
let game = null, demo = null, screen = 'loading', runId = 0, acc = 0, last = 0, chain = Promise.resolve(), aidCd = 0, netT = 0, pick = 0, card = null, journey = null, emoteI = 0, keptT = 0, lastCh = '';
const taught = new Set(), perf = { t: 0, n: 0, good: 0 };
const presence = { site: 'harbor', x: 0, z: 0, yaw: 0, act: 0, lvl: 1, hero: 0 };

function fail(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
function loading(on, kicker, text, tip) {
  const l = $('loading');
  if (on) { $('loadkicker').textContent = kicker; $('loadtext').textContent = text; $('loadtip').textContent = tip || ''; $('loadbar').style.setProperty('--v', 0.15); l.hidden = false; l.classList.remove('done'); requestAnimationFrame(() => $('loadbar').style.setProperty('--v', 0.8)); }
  else { $('loadbar').style.setProperty('--v', 1); l.classList.add('done'); setTimeout(() => { if (l.classList.contains('done')) l.hidden = true; }, 460); }
}
// One world is built at a time.
function build(fn) { const job = chain.then(fn); chain = job.catch(() => {}); return job; }

const SCREENS = ['title', 'select', 'create', 'pausemenu', 'ending'];
function show(name) {
  screen = name; document.body.dataset.screen = name;
  for (const s of SCREENS) $(s).hidden = s !== (name === 'paused' ? 'pausemenu' : name);
  $('hud').hidden = !(name === 'play' || name === 'paused');
  if ($('hud').hidden) hud.clearMarks();
  input.enabled = name === 'play'; input.clear(); game?.clearInput();
  if (document.activeElement?.closest?.('[hidden]')) document.activeElement.blur();
  syncInput();
  if (name !== 'play') sound.update(null, 0);
}
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };
const sfx = (n, v, r) => sound.play(n, v, r);

function inputMode(g) {
  if (!g) return '';
  if (card) return 'menu';
  if (g.mode === 'trial') { const tr = g.trial.tr; return tr.board ? 'board' : tr.things ? 'lanes' : tr.kind === 'flight' ? 'flight' : tr.kind === 'ritual' ? 'rhythm' : 'balance'; }
  return g.mode;
}
function syncInput() {
  const t = input.device === 'touch', m = inputMode(game);
  if (m !== input.mode) { input.mode = m; input.clear(); }
  input.maze = game?.trial?.tr.kind === 'maze';
  document.body.classList.toggle('touch', t); document.body.dataset.input = m;
  const on = t && screen === 'play' && ['walk', 'lanes', 'flight', 'balance', 'rhythm'].includes(m);
  $('touch').hidden = !on;
  if (!on) return;
  $('stickzone').hidden = !(m === 'walk' || m === 'flight');
  $('t-left').hidden = $('t-right').hidden = !(m === 'lanes' || m === 'balance');
  const l = { lanes: 'Jump', flight: 'Soar', rhythm: 'Beat' }[m];
  $('t-act').hidden = !l; if (l) $('t-act').firstChild.textContent = l;
}

// ---------------------------------------------------------------- title
async function startDemo() {
  const id = runId;
  try {
    const S = R.startAt('mezro', R.defaultHero(), 3), g = new Game(S, { followers: 5 });
    const site = { id: 'title', theme: 'ruins', spots: [] }, L = buildLayout(site); L.env = 'title';
    const cast = g.populate({ id: 'mezro' }, L);
    cast.actors = cast.actors.filter(a => a.lead || a.follow !== undefined);
    cast.actors.forEach((a, i) => { const s = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) : 0; Object.assign(a, { x: 1 + s * 1.15, z: 2 - Math.abs(s) * 0.6, yaw: -s * 0.15 }); delete a.follow; });
    cast.actors.push({ key: 'rex', id: 'kingfeathers', look: 'kingfeathers', x: 4, z: -8, yaw: -1.0, speed: 0 });
    const ok = await build(() => (id === runId ? view.load(g, L, cast.actors) : false));
    if (!ok || id !== runId) return;
    g.L = L; g.site = site; g.kind = 'site'; g.actors = cast.actors; g.me = cast.actors[0]; g.mode = 'demo'; Object.assign(g.p, { x: 2, z: 3 });
    demo = g; view.noMarks = true; view.fade = 1; view.peers = []; view.inset.x = view.inset.y = 0;
    view.cine = demoCam; view.begin(false);
    if (screen === 'create') creator.changed(false);
  } catch (e) { console.warn(e); }
}
function demoCam(v, g) {
  const V = v.camPos.constructor, wide = v.w > v.h;
  for (const a of g.actors) if (a !== v.model) a.hidden = screen === 'create';
  if (screen === 'create') {
    if (v.model) v.model.yaw = v.pvYaw ?? 0.3;
    return wide ? { pos: new V(1.25, 1.2, 6.2), look: new V(1.25, 0.95, 2), fov: 36, dof: 0.8, dofR: 0.25, focus: 4.2 } : { pos: new V(0, 1.1, 8), look: new V(0, -0.75, 2), fov: 52, dof: 0.8, dofR: 0.25, focus: 6 };
  }
  const a = 0.25 + Math.sin(v.time * 0.07) * 0.15 * prefs.motion, r = wide ? 8.5 : 9;
  return { pos: new V(1 + Math.sin(a) * r, 1.5, 2 + Math.cos(a) * r), look: new V(wide ? -3.2 : 1, wide ? 2.0 : -4.5, -2), fov: wide ? 45 : 60, dof: 0.35, dofR: 0.5, focus: r };
}
function leaveGame() {
  if (game) keep();
  runId++; link.leave(); sound.say(null); game = null; card = null; journey = null; view.peers = []; sheets.close(); hud.cache = {};
  for (const id of ['card', 'talk', 'fight', 'board', 'trialhead', 'meterbox']) $(id).hidden = true;
  $('hud').className = ''; hud.resize(view.w, view.h);
}
function toTitle() {
  leaveGame(); view.unpreview(); progress.menu(); refresh(); show('title'); sound.score('theme'); focus('play');
  if (!demo) startDemo();
}
const resumable = () => !!local || progress.data.lvl > 0;
function refresh() {
  const d = progress.data, has = resumable();
  $('playlabel').textContent = has ? 'Continue' : 'Begin the expedition';
  $('playsub').textContent = local ? `${local.hero.name} · level ${local.lvl} · ${SITES[local.next?.next || (local.next?.camp ? local.site : local.next?.id) || local.site]?.t || ''}` : d.lvl ? describe(d) : 'Make your hero and answer Syndra’s summons';
  $('newgame').hidden = !has;
  $('chapsub').textContent = `${PLAYABLE.length} chapters, ${Object.values(SITES).filter(s => !s.hidden).length} places`;
  $('record').textContent = d.best ? `Best renown ${fmt(d.best)}${d.wins ? ` · curse broken ${d.wins}×` : ''}` : '';
  $('m-live').setAttribute('aria-checked', String(prefs.live)); $('m-solo').setAttribute('aria-checked', String(!prefs.live));
}
function continueGame() {
  if (local) return launch(clone(local));
  const d = progress.data; if (!d.lvl) return openCreate('manor');
  // another device's checkpoint: rebuild a company at that point
  let site = SITE_IDS[d.site] || 'manor'; if (site === 'camp' || site === 'wilds' || site === 'bay') site = 'harbor';
  const S = R.startAt(site, unpackHero(d.hero, 'Rowan'), seed());
  R.setLevel(S, d.lvl); S.day = Math.max(1, d.day);
  if (d.cubes > S.cubes.length) S.cubes = [...R.SHRINES.map(k => SITES[k].god).slice(0, 8), 'ninth'].slice(0, d.cubes);
  if (d.love) { S.romance = PARTY[d.love - 1]; S.stage[S.romance] = 3; S.bond[S.romance] = 50; }
  launch(S);
}
const seed = () => (AUTO ? 7 : (Math.random() * 1e9) >>> 0);

function openSelect() {
  if (game) { leaveGame(); progress.menu(); refresh(); if (!demo) startDemo(); }
  const at = local ? SITES[local.site].ch : null; pick = Math.max(0, PLAYABLE.findIndex(c => c.id === at));
  show('select'); buildSelect(); sound.score('theme'); focus('back');
}
function buildSelect() {
  $('chaplist').replaceChildren(...PLAYABLE.map((c, i) => {
    const li = el('li'), b = btn('', () => { pick = i; sfx('click'); buildSelect(); }); b.dataset.ch = c.id; b.setAttribute('aria-current', String(i === pick));
    b.append(el('b', '', c.title), el('small', '', `Chapter ${i + 1}`), el('em', '', `Lv ${R.CHAPTER_START[c.id][1]}`)); li.append(b); return li;
  }));
  const c = PLAYABLE[pick];
  $('chapkicker').textContent = `Chapter ${pick + 1}`; $('chaptitle').textContent = c.title; $('chapwho').textContent = c.sub;
  $('sitelist').replaceChildren(...c.sites.filter(s => s !== 'bay' && s !== 'epilogue').map(s => {
    const li = el('li', local?.seen[s] ? 'done' : ''), b = btn('', () => { sfx('click'); openCreate(s); }); b.dataset.site = s;
    b.append(el('b', '', SITES[s].t), el('small', '', `Level ${SITES[s].lvl || R.CHAPTER_START[c.id][1]}`), el('em', '', local?.seen[s] ? '✓' : '›')); li.append(b); return li;
  }));
}
let startSite = 'manor';
function openCreate(site) {
  startSite = site; progress.hold();
  show('create'); if (!demo) startDemo();
  $('cgo').textContent = site === 'manor' ? 'Set out' : `Begin at ${SITES[site].t}`;
  creator.open(local?.hero || R.defaultHero(), prefs.difficulty); focus('cgo');
}

// ---------------------------------------------------------------- flow
const voiced = () => !QUICK && !prefs.muted && prefs.voice > 0;
function keep() {
  if (AUTO || !game || game.mode === 'end') return;
  const raw = game.snapshot(); keptT = game.t;
  local = JSON.parse(raw); store.set(SAVE, raw);
  progress.checkpoint(checkpoint(local, progress.data, R.renown(local)));
}
async function launch(S) {
  const id = ++runId;
  demo = null; card = null; journey = null; lastCh = ''; sound.say(null); view.unpreview();
  loading(true, 'Tomb of Annihilation', SITES[S.site].t, ''); show('loading');
  const g = new Game(S, { diff: prefs.difficulty, auto: prefs.auto || AUTO, quick: QUICK, bot: AUTO, pace: prefs.pace, voiceLen: l => (voiced() ? sound.voices.len(l) : 0), aid: pickAid, followers: view.R.q.detail ? 3 : 2 });
  g.fast = prefs.fast;
  try { [g.wilds, g.bonds] = await Promise.all([loadSite('wilds'), loadSite('camp')]); }
  catch (e) { console.warn(e); if (id === runId) fail('The story failed to load. Check your connection and try again.'); return; }
  if (id !== runId) return;
  if (!QUICK) { sound.voices.load('wilds'); sound.voices.load('bonds'); }
  game = g; acc = 0; keptT = 0; hud.reset(g); syncAuto();
  presence.hero = packHero(S.hero); presence.site = S.site; presence.lvl = S.lvl;
  if (!AUTO) progress.start(MODE);
  document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1);
  g.start(); onEvents(g);
  if (prefs.live) link.attach(presence); else link.leave();
  netLabel(true);
}

const TIPS = ['Flank a foe with an ally for +2 to hit.', 'Striped red ground means a heavy blow is coming. Move away.', 'Camp often. Your companions have more to say as trust grows.', 'Every companion has a favourite way to spend an evening.', 'The best hand in your company takes each check.', 'A fallen hero can be raised with a potion.', 'Guides know roads that no map shows.'];
async function travelTo(g, req) {
  const id = runId, ch = chapterOf(req.id);
  sound.say(null);
  let kicker = ch.title, title = SITES[req.id].t, tip = TIPS[Math.floor(Math.random() * TIPS.length)];
  if (req.enc) { kicker = journey ? `${journey.days} day${journey.days > 1 ? 's' : ''} toward ${SITES[req.next].t}` : 'On the road'; title = req.enc === 'robbed' ? 'Too late' : req.enc === 'ambush' ? 'Ambush!' : 'Trouble on the road'; }
  else if (req.camp) { kicker = `Night ${g.S.campDay}`; title = 'Making camp'; }
  else if (req.course) { kicker = 'Challenge'; title = g.trial.tr.title; tip = g.trial.tr.tip; }
  else if (journey) { kicker = `${journey.days} day${journey.days > 1 ? 's' : ''} on the road${journey.lost ? ' · lost for a while' : ''}`; }
  if (!req.enc) journey = null;
  loading(true, kicker, title, tip);
  try {
    const voices = QUICK ? null : sound.voices.use(ch.id);
    const site = await loadSite(req.id); if (id !== runId) return;
    const L = g.prepare(req, site), cast = g.populate(req, L);
    const ok = await build(() => (id === runId ? view.load(g, L, cast.actors, req.course || QUICK ? [] : castOf(site, req.enc)) : false));
    if (!ok || id !== runId) return;
    if (voices) {
      const late = () => { if (id === runId && g.talk?.line && !g.talk.opts) { g.talk.dur = g.lineTime(g.talk.line); if (g.talk.t < 1.5 && screen === 'play') { g.talk.t = 0; sound.say(g.talk.line); } } };
      const got = await Promise.race([voices, new Promise(r => setTimeout(() => r('late'), 6000))]);
      if (got === 'late') voices.then(late);
      if (id !== runId) return;
    }
    view.cine = null; view.noMarks = false; view.fade = 1;
    const first = !g.S.seen[req.id];
    if (req.course) g.enterCourse(req, L); else g.enter(req, site, L, cast);
    view.begin(first && !QUICK && !AUTO && g.kind === 'site');
    arrived(g);
    if (QUICK && params.get('quick') === 'flow' && req.id === 'harbor') g.halt = true;
    if (!req.course && !req.enc && !req.camp) {
      const fresh = ch.id !== lastCh; lastCh = ch.id;
      hud.banner(fresh ? `Chapter ${PLAYABLE.indexOf(ch) + 1} · ${ch.title}` : `Day ${g.S.day}`, SITES[req.id].t, fresh && first ? ch.sub : '', QUICK ? 0.3 : T.bannerS);
    } else if (req.camp) hud.banner(`Day ${g.S.day}`, 'Camp', 'The company rests.', QUICK ? 0.3 : 2.4);
    if (params.has('fight') && !g.tested && g.mode === 'walk') { g.tested = true; g.converse(site, { id: 'test', body: [{ fight: params.get('fight').replace(/,/g, ' ') }] }, { loose: true }); }
    if (params.has('trial') && !g.tested && g.mode === 'walk') { g.tested = true; g.converse(site, { id: 'test', body: [{ play: params.get('trial').replace(/_/g, ' ') }] }, { loose: true }); }
    if (params.has('camp') && !g.tested && g.mode === 'walk') { g.tested = true; g.camp(); }
  } catch (e) { console.warn(e); if (id === runId) fail('This place failed to load. Check your connection and try again.'); }
}
async function restore(g, e) {
  const id = runId; loading(true, chapterOf(e.s.req.id).title, SITES[e.s.req.id].t, '');
  try {
    const ok = await build(() => (id === runId ? view.load(g, e.s.L, e.s.actors) : false));
    if (!ok || id !== runId) return;
    view.fade = 1; e.then(); view.begin(false); arrived(g);
  } catch (err) { console.warn(err); if (id === runId) fail('This place failed to load. Check your connection and try again.'); }
}
function arrived(g) {
  acc = 0; last = performance.now(); sound.score(g.L.music);
  if (screen === 'loading') show('play');
  loading(false); netLabel(true);
  if (g.mode === 'walk') teach(g);
}
function teach(g, kind) {
  if (AUTO) return;
  kind ||= g.kind === 'camp' ? 'camp' : 'walk';
  if (taught.has(kind) && (kind === 'walk' || kind === 'camp' || kind === 'fight')) return;
  const h = hintFor(kind, input.device, prefs.keys);
  if (kind === 'fight' && (view.w < view.h || view.h <= 520)) hud.lesson = h; else hud.hint(h, taught.has(kind) ? 4 : 9);
  taught.add(kind);
}

function pause() {
  if (screen !== 'play' || !game || game.mode === 'load') return;
  const others = [...link.peers.values()].filter(p => p.site !== game.S.site && game.S.known[p.site] && R.canTravel(game.S.site) && game.mode === 'walk' && game.kind === 'site');
  keep(); link.leave(); sound.pause();
  $('pausekicker').textContent = `${chapterOf(game.S.site).title} · day ${game.S.day}`;
  $('pausenote').textContent = R.goal(game.S);
  $('qvoice').value = prefs.voice;
  $('follow').replaceChildren(...others.slice(0, 3).map(p => btn(`Travel to ${p.name} at ${SITES[p.site].t}`, () => { resume(); game.travel(p.site); })));
  const sk = $('skipnow'); sk.hidden = !(game.fight && !game.fight.over) && !game.trial;
  sk.textContent = game.fight ? 'Skip this battle' : 'Skip this challenge';
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); last = performance.now(); acc = 0; sound.resume();
  if (prefs.live) link.attach(presence);
}
function skipNow() {
  const g = game; resume(); closeCard();
  if (g.fight) { g.fight.loot ||= []; g.finishFight('skip'); } else if (g.trial) g.finishTrial('skip');
}

// A card at the edge for results and briefings.
function openCard(o) {
  card = o;
  $('ckicker').textContent = o.kicker || ''; $('ctitle').textContent = o.title; $('ctext').textContent = o.text || '';
  $('cloot').replaceChildren(...(o.loot || []).map((t, i) => { const li = el('li', '', t); li.style.animationDelay = i * 0.12 + 's'; return li; }));
  $('cbtns').replaceChildren(...o.buttons.map(([t, fn, id], i) => { const b = btn(t, () => { sfx('click'); closeCard(); fn(); }, i ? '' : 'primary'); b.id = id || (i ? 'calt' + i : 'cgo2'); return b; }));
  $('card').className = o.lost ? 'lost' : ''; $('card').dataset.kind = o.kind;
  hud.vis('card', true); hud.cls('hud', 'over', true); syncInput(); focus($('cbtns').firstChild.id);
}
function closeCard() { if (!card) return; card = null; if ($('card').contains(document.activeElement)) document.activeElement.blur(); hud.vis('card', false); hud.cls('hud', 'over', false); syncInput(); }

function ending() {
  const S = game.S, score = R.renown(S);
  if (!AUTO) { const d = checkpoint(S, progress.data, score); progress.finish(prefs.difficulty !== 'story' ? score : null, { ...blank(), best: d.best, wins: Math.min(100000, d.wins + 1) }); local = null; store.del(SAVE); }
  const top = Object.entries(S.traits).sort((a, b) => b[1] - a[1])[0];
  $('etext').textContent = `${S.hero.name}, ${top ? `remembered as ${TRAITS[top[0]].toLowerCase()}, ` : ''}ended the death curse on day ${S.curedDay || S.day}. ` + (S.romance ? `${COMPANIONS[S.romance].full} walks out of the jungle at your side.` : S.pair ? 'Two of your companions found each other along the way.' : 'Five friends walk out of the jungle beside you.');
  const st = S.stats;
  $('estats').replaceChildren(...[['Renown', fmt(score)], ['Level', S.lvl], ['Places visited', Object.keys(S.seen).length], ['Battles won', st.fights], ['Foes defeated', st.kills], ['Checks passed', `${st.passed} / ${st.checks}`], ['Challenges met', st.trials], ['Miles travelled', fmt(st.miles)], ['Promises kept', R.leads(S).filter(l => l.done).length]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  document.body.dataset.won = '1';
  leaveGame(); refresh(); show('ending'); sound.score('finale'); focus('ehome'); startDemo();
}

// ---------------------------------------------------------------- multiplayer
const WANDERERS = ['Kesi', 'Old Marlow', 'Tavi', 'Sister Amari', 'Jory', 'Nala'];
function pickAid() {
  const g = game; if (!g) return null;
  const p = link.here[0] || [...link.peers.values()][0];
  if (p && (link.here.length || Math.random() < 0.5)) { const h = unpackHero(p.hero, p.name); return { name: p.name, cls: h.cls, hero: h, live: true }; }
  // alone, a wandering adventurer sometimes lends a hand on the road
  if (!link.peers.size && g.kind === 'enc' && !AUTO && g.S.rolls % 3 === 0) { const n = g.S.rolls + g.S.day, h = unpackHero((n * 2654435761) >>> 2, WANDERERS[n % WANDERERS.length]); return { name: h.name, cls: h.cls, hero: h }; }
  return null;
}
function sendAid() {
  if (!game || screen !== 'play' || !link.live || !link.peers.size) return;
  if (aidCd > 0) { sfx('deny'); return; }
  if (link.aid()) { aidCd = T.aidCooldownS; hud.feed('Aid sent to every expedition'); sfx('heal', 0.7); netLabel(); }
}
function emote() { if (!game || !link.live) return; const k = 1 + (emoteI++ % 5); if (link.emit(k)) { view.selfEmote(k); sfx('bond', 0.5); } }
function netLabel(force) {
  if (!game) return;
  const s = link.status, n = link.peers.size;
  hud.text('net', !prefs.live ? 'Solo' : s === 'live' ? `Live · ${n + 1}` : s === 'off' ? 'Offline' : s === 'retrying' ? 'Reconnecting' : 'Connecting');
  hud.cls('net', 'live', s === 'live'); hud.data('peers', n); hud.data('net', s);
  const w = link.world, on = s === 'live' && n > 0 && !!w;
  hud.vis('party', on); view.peers = on ? link.here : [];
  if (!on) return;
  const H = w.hunt;
  hud.bar('huntbar', H.hp / H.max); hud.text('huntname', H.rest ? 'Quarry slain!' : `Hunt: ${QUARRY[H.kind % 6][1]}`); hud.data('hunt', H.hp);
  const key = [...link.peers.values()].map(p => p.id + ':' + p.site + ':' + p.act).join();
  if (force || key !== netLabel.key) {
    netLabel.key = key;
    $('roster').replaceChildren(...[...link.peers.values()].map(p => { const here = p.site === presence.site, li = el('li', here ? 'here' : ''); li.style.setProperty('--c', '#' + peerColor(p.id).toString(16).padStart(6, '0')); li.append(el('span', '', p.name), el('span', '', (p.act === ACT.fight ? '⚔ ' : p.act === ACT.camp ? '🔥 ' : '') + (here ? 'here' : SITES[p.site]?.t || ''))); return li; }));
  }
  hud.text('aid', aidCd > 0 ? `Aid in ${Math.ceil(aidCd)}` : 'Send aid' + (input.device === 'keys' ? ` (${keyName(prefs.keys.aid[0])})` : ''));
  $('aid').disabled = aidCd > 0;
}
const net = {
  status: () => netLabel(true),
  join: p => hud.feed(`${p.name} arrives in Chult`),
  part: p => hud.feed(`${p.name} has left Chult`),
  move: p => { if (game && p.site === presence.site) hud.feed(`${p.name} is here`); },
  aid: p => { if (!game) return; const helped = game.aid(); if (!helped && !game.talk) game.S.sup = Math.min(999, game.S.sup + 1); hud.feed(`${p?.name || 'An ally'} sends aid${helped ? '' : ': +1 supply'}`); view.handle(game, { type: 'aid' }); sfx('heal', 0.7); hud.refresh(game); },
  slain: (h, mine) => {
    if (!game) return; const name = QUARRY[h.kind % 6][1];
    if (mine) { const gold = 40 + game.S.lvl * 10; game.S.gold += gold; game.S.pot++; if (game.fight) game.fight.B.pot++; hud.note({ k: 'gold', t: `${name} is slain! +${gold} gold, +1 potion` }); sfx('won', 0.6); hud.refresh(game); }
    else hud.feed(`${name} has been slain`);
  },
  event: (k, p) => { if (game && p.site === presence.site) { view.emote(p.id, k); if (EMOTE[k]?.[1]) hud.feed(`${p.name} ${EMOTE[k][1]}`); } },
};
function syncPresence(g) {
  presence.site = g.S.site; presence.lvl = g.S.lvl;
  if (g.kind === 'site') { presence.x = g.p.x; presence.z = g.p.z; presence.yaw = g.p.yaw; }
  presence.act = g.mode === 'fight' ? ACT.fight : g.kind === 'camp' ? ACT.camp : g.mode === 'talk' ? ACT.talk : g.p.speed > 0.5 ? ACT.move : ACT.idle;
}

// ---------------------------------------------------------------- events
const NOTE = { level: 'level', xp: 'xp', gold: 'coin', item: 'item', charm: 'charm', cube: 'cube', bond: 'bond', rift: 'rift', love: 'love', map: 'map', hurt: 'hit', heal: 'heal', day: 'page' };
const tally = k => { document.body.dataset[k] = String(+(document.body.dataset[k] || 0) + 1); };
function onEvents(g) {
  const evs = g.events.splice(0);
  for (const e of evs) {
    if (game !== g) return;
    view.handle(g, e); hud.handle(g, e);
    switch (e.type) {
      case 'go': travelTo(g, e.req); break;
      case 'restore': restore(g, e); break;
      case 'save': keep(); break;
      case 'journey': journey = e; sfx('map'); break;
      case 'visit': sfx(e.spot.fig ? 'open' : 'page', 0.7); break;
      case 'line': {
        sound.say(e.line); if (voiced()) sound.warm(e.ahead);
        const k = g.talk; if (k && (k.o.tender || /love$/.test(k.T.jumped || '') || (g.kind === 'camp' && /[a-z]4$/.test(k.def.id)))) sound.score('love');
        break;
      }
      case 'choice': sfx('open', 0.5); break;
      case 'chose': tally('choices'); sfx('click'); sound.say(null); break;
      case 'roll': sfx('dice'); break;
      case 'hush': sound.say(null); break;
      case 'talkEnd': sound.say(null); if (!e.inner) { sound.score(g.L.music); if (g.mode === 'walk') teach(g); } break;
      case 'bark': if (e.line) sound.say(e.line); break;
      case 'note': sfx(NOTE[e.k] || 'item', 0.8); if (e.k === 'level') hud.banner('The company grows stronger', e.t, '', 2.4); break;
      case 'vfx': sfx(e.id); input.rumble(0.6, 300); break;
      case 'sfx': sfx(e.n, e.v); break;
      case 'deny': sfx('deny'); break;
      case 'idle': { const o = g.objective; hud.hint(o ? `Try ${o.label}.` : g.kind === 'camp' ? 'Break camp when you are ready.' : R.goal(g.S) + '.', 6); break; }
      case 'menu': sfx('open'); sheets.open(g, e.m); break;
      case 'menuClose': sfx('close'); sheets.close(); sound.say(null); hud.refresh(g); break;
      case 'fightStart': {
        const F = e.F; sfx('battle'); if (F.boss) sfx('roar', 0.9, F.boss.big ? 0.8 : 1.2);
        sound.score(F.boss ? 'boss' : 'fight');
        const names = [...new Set(F.B.units.filter(u => u.side).map(u => u.name))];
        hud.banner(F.losses ? `Attempt ${F.losses + 1} · the foe weakens` : F.boss ? 'A deadly foe' : 'Battle', F.boss ? F.boss.name : names[0] + (names.length > 1 ? ' and others' : ''), [F.aid ? `${F.aid.name} fights beside you` : '', ...F.B.edges].filter(Boolean).join(' · '), 2.4);
        teach(g, 'fight');
        if (voiced()) sound.warm(g.S.active.map(c => g.bonds.spots.find(s => s.id === c + '_win')?.body[0]));
        break;
      }
      case 'fx': for (const c of fightCues(e)) sfx(...c); if (e.e.type === 'hurt' && e.v.u.ctl) input.rumble(e.e.crit ? 0.8 : 0.4, 100); else if (e.e.type === 'land') input.rumble(0.8, 200); else if (e.e.type === 'down') input.rumble(0.8, 250); else if (e.e.type === 'over') { if (e.e.won) link.won(); sound.score(null); } break;
      case 'dealt': link.strike(e.n * 0.6); if (Math.random() < 0.2) link.emit(0); break;
      case 'fightEnd':
        if (e.won) openCard({ kind: 'won', kicker: `Won in ${e.F.B.round} round${e.F.B.round > 1 ? 's' : ''}`, title: 'Victory', loot: e.F.loot.map(n => n.t), buttons: [['Continue', () => g.finishFight('done')]] });
        else openCard({ kind: 'lost', lost: true, kicker: 'The company has fallen', title: 'Defeat', text: 'Each new attempt weakens your foes a little. You can also fall back and prepare.', buttons: [['Try again', () => g.finishFight('retry')], ['Fall back', () => g.finishFight('back')], ...(e.F.losses >= 1 || prefs.difficulty === 'story' ? [['Skip battle', () => g.finishFight('skip')]] : [])] });
        break;
      case 'fightClose': tally('fights'); hud.lesson = ''; hud.hintT = 0.01; sound.score(g.L.music); break;
      case 'trialStart': {
        const tr = e.tr, m = tr.board ? 'board' : tr.things ? 'lanes' : tr.kind === 'flight' ? 'flight' : tr.kind === 'ritual' ? 'rhythm' : 'balance';
        if (m === 'rhythm') sound.score(null); else if (!tr.board) sound.score('race');
        if (g.trial.intro && !AUTO) openCard({ kind: 'intro', kicker: g.trial.tries ? 'A gentler attempt' : 'Challenge', title: tr.title, text: `${tr.tip} ${hintFor(m, input.device, prefs.keys)}`, buttons: [['Begin', () => g.beginTrial()], ...(g.trial.tries ? [['Skip', () => g.finishTrial('skip')]] : [])] });
        else if (g.trial.intro) g.beginTrial();
        if (tr.board && input.device !== 'touch') setTimeout(() => $('grid').querySelector('button:not(:disabled)')?.focus({ preventScroll: true }), 50);
        break;
      }
      case 'tfx': {
        for (const c of trialCues(e.e)) sfx(...c);
        break;
      }
      case 'trialEnd': openCard({ kind: 'failed', lost: true, kicker: e.tr.title, title: 'Not this time', text: `${e.tr.why} Each retry is a little gentler.`, buttons: [['Try again', () => g.finishTrial('retry')], g.trial.canFail ? ['Carry on anyway', () => g.finishTrial('done')] : ['Skip', () => g.finishTrial('skip')]] }); break;
      case 'trialClose': tally('trials'); if (g.kind !== 'course') sound.score(g.L.music); break;
      case 'credits': ending(); return;
    }
  }
  if (evs.length) { syncInput(); if (g.L) hud.mode(g.mode); }
}

// ---------------------------------------------------------------- loop
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q')) return;
  perf.t += raw; perf.n++; if (perf.t < 3) return;
  const fps = perf.n / perf.t, Rr = view.R; perf.t = perf.n = 0;
  let d = Rr.dyn;
  if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); perf.good = 0; }
  else if (fps > 56 && d < 1 && ++perf.good > 3) { d = Math.min(1, d + 0.05); perf.good = 0; }
  if (d !== Rr.dyn) { Rr.dyn = d; Rr.resize(view.w, view.h, devicePixelRatio || 1); }
  // still struggling at the lowest resolution: step down a level
  perf.bad = fps < 24 && Rr.dyn <= 0.6 ? (perf.bad || 0) + 1 : 0;
  const lower = LEVELS[LEVELS.indexOf(Rr.level) - 1];
  if (perf.bad >= 3 && lower !== 'auto' && lower !== 'min') { perf.bad = 0; Rr.auto = lower; view.setQuality(lower); $('scene').dataset.quality = lower; }
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  input.pollPad(dt);
  if (demo && ['title', 'ending', 'select', 'create'].includes(screen)) { if (window.TOA?.hold) return; view.fade = Math.max(0, view.fade - dt * 0.8); view.render(demo, dt); adapt(raw); return; }
  if (screen !== 'play' || !game) return;
  const g = game, h = 1 / T.stepHz;
  onEvents(g); if (game !== g) return;
  if (g.mode === 'load') return;
  const [lx, ly] = input.takeLook(dt); if (g.mode === 'walk' || g.mode === 'fight') view.look(lx, ly);
  if (input.zoom) { view.zoomBy(input.zoom); input.zoom = 0; }
  // keep step with the recorded voice on slow frames
  const talking = g.mode === 'talk', speed = QUICK ? 3 : 1;
  acc += (QUICK ? Math.min(raw, 0.25) : talking ? Math.min(raw, 1) : dt) * speed;
  let n = 0; const maxN = talking && !QUICK ? 60 : T.maxCatchUpSteps * speed * (QUICK ? 3 : 1);
  while (acc >= h - 1e-6 && n++ < maxN && g.mode !== 'load' && !g.halt) { g.step(h, AUTO || card ? NO_INPUT : input.read()); acc -= h; }
  if (n >= maxN || g.mode === 'load') acc = 0;
  onEvents(g); if (game !== g || g.mode === 'load') return;
  aidCd = Math.max(0, aidCd - dt);
  syncPresence(g); link.update(dt); netT -= dt; if (netT <= 0) { netT = 0.25; netLabel(); }
  if (g.mode === 'walk' && g.t - keptT > 60) keep();
  sound.update(g.L.amb, dt, g.mode === 'walk' ? g.p.speed : 0, g.L.surface);
  const line = g.mode === 'talk' ? g.talk?.line : g.barkLine, m = sound.voices.mouth();
  view.mouth = m !== null ? m : voiced() && sound.c && line && sound.voices.has(line) ? 0 : null;
  // make room for docked panels
  const side = (g.mode === 'trial' && g.trial.tr.board) || (g.mode === 'menu' && g.menuOpen?.id === 'companion'), tall = view.w < view.h;
  view.inset.x = side && !tall ? Math.min(520, view.w * 0.48) / view.w : !tall && g.mode === 'talk' && g.talk?.opts ? 0.2 : 0;
  const cmdH = g.mode === 'fight' ? $('cmd').offsetHeight : 0;
  if (cmdH && cmdH !== hud.cmdH) { hud.cmdH = cmdH; $('hud').style.setProperty('--cmdh', cmdH + 'px'); }
  view.inset.y = side && tall ? 0.5 : cmdH ? clamp(cmdH / view.h, 0.12, 0.32) : 0;
  view.fade = Math.max(0, view.fade - dt * 2);
  if (!window.TOA?.hold) view.render(g, dt);
  hud.update(g, dt, input.device);
  adapt(raw);
}

// ---------------------------------------------------------------- settings and help
function syncAuto() { $('autobtn').setAttribute('aria-pressed', String(prefs.auto)); if (game && !AUTO) game.auto = prefs.auto; }
function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  document.documentElement.style.setProperty('--ts', prefs.text);
  sound.apply(); syncAuto();
  if (game) { game.o.diff = prefs.difficulty; game.o.pace = prefs.pace; }
  const q = wantQuality() || view.R.auto;
  if (q !== view.R.level) { view.setQuality(q); $('scene').dataset.quality = q; }
}
const wantQuality = () => (LEVELS.includes(params.get('q')) && params.get('q') !== 'auto' ? params.get('q') : prefs.quality === 'auto' ? undefined : prefs.quality);
const setPref = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
function buildOpts() {
  const o = $('opts'); o.textContent = '';
  const row = (label, c) => { const r = el('label', 'opt'); r.append(el('span', '', label), c); o.append(r); return c; };
  const range = (k, label, min = 0, max = 1, step = 0.05) => { const i = row(label, el('input')); Object.assign(i, { type: 'range', min, max, step, value: prefs[k], id: 'o-' + k }); i.oninput = () => setPref(k, +i.value); };
  const toggle = (k, label) => { const b = row(label, btn(prefs[k] ? 'On' : 'Off', () => { setPref(k, !prefs[k]); b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(prefs[k])); })); b.id = 'o-' + k; b.setAttribute('aria-pressed', String(prefs[k])); };
  const choice = (k, label, list) => { const s = row(label, el('select')); s.id = 'o-' + k; for (const [v, t] of list) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = prefs[k]; s.onchange = () => setPref(k, s.value); };
  o.append(el('h3', '', 'Sound and story'));
  range('voice', 'Voice volume'); range('music', 'Music'); range('sfx', 'Effects'); toggle('muted', 'Mute everything');
  toggle('subs', 'Subtitles'); toggle('auto', 'Advance the story automatically'); range('text', 'Text size', 0.85, 1.4);
  o.append(el('h3', '', 'Play'));
  choice('difficulty', 'Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]));
  range('pace', 'Speed of action challenges', 0.5, 1, 0.1);
  toggle('hints', 'Show hints'); toggle('toggleRun', 'Press once to run');
  o.append(el('h3', '', 'Picture and comfort'));
  choice('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Automatic (${view.R.auto})` : l[0].toUpperCase() + l.slice(1)]));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('dof', 'Depth of field'); toggle('rumble', 'Vibration');
  range('sens', 'Camera sensitivity', 0.3, 2.5, 0.1); toggle('invertFly', 'Invert flight');
  if (!coarse) {
    o.append(el('h3', '', 'Keys'));
    for (const [a, label] of ACTIONS) {
      const b = row(label, btn(prefs.keys[a].map(keyName).join(' / '), () => { b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape' || a === 'pause') { for (const k in prefs.keys) if (k !== a && prefs.keys[k].length > 1) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code]; savePrefs(); } buildOpts(); }; }));
    }
    row('Restore default keys', btn('Reset', () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOpts(); }));
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(keyName).join(' / ');
  const rows = [['', 'Keyboard and mouse', 'Touch', 'Gamepad'], ['Move', `${['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ')} or click`, 'Stick or tap', 'Left stick'], ['Turn camera', `Drag, ${k('lookL')} ${k('lookR')}, wheel`, 'Drag', 'Right stick'],
    ['Interact, continue, jump', `${k('act')} / click`, 'Tap', 'A'], ['Run', k('run'), 'Push stick far', 'X'], ['Choose', '1–9 / click', 'Tap', 'D-pad, A'], ['Skip dialogue', k('skip'), 'Skip', 'Y'],
    ['Map', k('map'), 'Map icon', 'Y'], ['Camp', k('camp'), 'Fire icon', 'B'], ['Company', k('party'), 'Company icon', 'Back'], ['End turn', k('end'), 'End turn', 'Y'], ['Undo move', k('undo'), 'Undo', 'LB'], ['Send aid', k('aid'), 'Send aid', 'RB'], ['Pause', k('pause'), 'Pause icon', 'Start']];
  $('helptable').replaceChildren(...rows.map((r, i) => { const tr = el('tr'); tr.append(...r.map(c => el(i ? 'td' : 'th', '', c))); return tr; }));
}

// ---------------------------------------------------------------- wiring
function buttons() {
  const dlg = document.querySelector('dialog[open]');
  const root = dlg || (screen === 'play' ? (card ? $('card') : input.mode === 'menu' ? $('sheet') : input.mode === 'board' ? $('board') : input.mode === 'talk' ? $('choices') : null) : $(screen === 'paused' ? 'pausemenu' : screen));
  return root ? [...root.querySelectorAll('button,input,select')].filter(b => !b.disabled && b.getClientRects().length) : [];
}
// Move focus to the nearest control in a direction.
function moveFocus(d) {
  const bs = buttons(); if (!bs.length) return;
  const cur = document.activeElement; if (!bs.includes(cur)) { bs[0].focus(); return; }
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d], c = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [x, y] = c(cur); let best = null, bs0 = 1e9;
  for (const b of bs) { if (b === cur) continue; const [u, v] = c(b), along = (u - x) * dx + (v - y) * dy, across = Math.abs((u - x) * dy + (v - y) * dx); if (along < 4) continue; const s = along + across * 2.5; if (s < bs0) { bs0 = s; best = b; } }
  if (!best && dy) best = bs[(bs.indexOf(cur) + dy + bs.length) % bs.length];
  best?.focus();
}
function openSheet(id) {
  if (!game || screen !== 'play') return;
  if (game.mode === 'menu' && game.menuOpen.id === id) { game.closeMenu(); return; }
  if (game.mode !== 'walk' || (id === 'map' && game.kind !== 'site')) return;
  game.menu(id);
}
function hover(c) { const F = game?.fight; if (!F) return; if (c?.x === F.hover?.x && c?.y === F.hover?.y) return; F.hover = c; hud.describe(game); }
function toggleFast() { game.fast = !game.fast; prefs.fast = game.fast; savePrefs(); hud.fightUi(game); }
function menu(a, i) {
  const dlg = document.querySelector('dialog[open]');
  if (a === 'focus') return moveFocus(i);
  if (a === 'padA') { const bs = buttons(); (bs.includes(document.activeElement) ? document.activeElement : bs[0])?.click(); return; }
  if (dlg) { if (a === 'back') dlg.close(); return; }
  if (a === 'back') { if (screen === 'paused') resume(); else if (screen === 'select' || screen === 'create') toTitle(); return; }
  if (screen !== 'play' || !game) return;
  const g = game, F = g.fight, tr = g.trial?.tr;
  switch (a) {
    case 'pause': if (F && g.cancel()) return; if (g.mode === 'menu') { g.closeMenu(); return; } pause(); break;
    case 'cancel': if (F) g.cancel(); else if (g.mode === 'menu') g.closeMenu(); break;
    case 'map': openSheet('map'); break;
    case 'party': openSheet('party'); break;
    case 'camp': g.camp(); break;
    case 'aid': sendAid(); break;
    case 'skip': g.skipTalk(); break;
    case 'end': g.endTurn(); break;
    case 'undo': if (F) g.undoMove(); else if (tr?.undo) { tr.undo(); hud.drawBoard(); } break;
    case 'hint': if (tr?.board) { tr.hint(); hud.drawBoard(); } break;
    case 'fast': if (F) toggleFast(); break;
    case 'cycle': if (g.myTurn) { const kit = F.B.kit().filter(id => F.B.ready(F.B.cur, id)); const n = kit.indexOf(F.sel) + 1; if (n >= kit.length) g.cancel(); else g.select(kit[n]); } break;
    case 'cursor': if (F) {
      const u = F.B.cur, c = F.hover || { x: u.x, y: u.y }, [dx, dy] = view.tall ? [i[1], i[0]] : [i[0], -i[1]];
      hover({ x: clamp(c.x + dx, 0, F.B.W - 1), y: clamp(c.y + dy, 0, F.B.H - 1) });
    } break;
    case 'pick': if (g.mode === 'talk' && g.talk.opts && hud.order[i] !== undefined) g.choose(hud.order[i]); else if (F && hud.kit[i]) g.select(hud.kit[i]); else if (tr?.board && tr.kind !== 'maze' && i < hud.cells.length) { tr.press(i); hud.drawBoard(); } break;
    case 'next':
      if (F) { if (g.myTurn) { if (F.hover) g.tapCell(F.hover.x, F.hover.y); else hover({ x: F.B.cur.x, y: F.B.cur.y }); } }
      else if (g.talk?.opts) { const bs = buttons(); if (bs.includes(document.activeElement)) document.activeElement.click(); else bs[0]?.focus(); }
      else if (tr?.board) menu('padA');
      else g.advance();
      break;
  }
}
function tap(x, y, type) {
  const g = game; if (!g || screen !== 'play' || card || AUTO) return;
  if (g.mode === 'talk') { g.advance(); return; }
  if (g.mode === 'walk') { const sp = view.spotAt(x, y); if (sp) { g.walkTo(0, 0, sp); sfx('click', 0.5); return; } const q = view.ground(x, y); if (q) g.walkTo(q.x, q.z); return; }
  if (g.mode === 'fight' && g.myTurn) {
    const c = view.cellAt(x, y); if (!c) { g.cancel(); return; }
    const F = g.fight, a = F.sel && ABIL[F.sel];
    // on touch, an area spell is aimed with one tap and cast with the next
    if (type === 'touch' && a?.k === 'blast' && !(F.hover?.x === c.x && F.hover?.y === c.y) && F.B.can(F.B.cur, F.sel, c.x, c.y)) { hover(c); hud.text('tip', `Tap again to cast ${a.name}.`); return; }
    if (g.tapCell(c.x, c.y)) F.hover = null; else if (type === 'touch') F.hover = c;
  }
}

function bindUi() {
  const on = (id, f) => { $(id).onclick = e => { sfx('click'); f(e); }; };
  const quiet = (id, f) => { $(id).onclick = e => { e.stopPropagation(); e.currentTarget.blur(); if (game && screen === 'play') f(e); }; };
  on('play', continueGame); on('newgame', () => openCreate('manor')); on('chapters', openSelect); on('back', toTitle); on('cback', toTitle);
  on('chapgo', () => openCreate(R.CHAPTER_START[PLAYABLE[pick].id][0]));
  on('m-live', () => { prefs.live = true; savePrefs(); refresh(); }); on('m-solo', () => { prefs.live = false; savePrefs(); refresh(); });
  for (const s of ['', '2']) { on('settings' + s, () => { buildOpts(); $('dlg-settings').showModal(); }); on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); }); }
  on('ehome', toTitle); on('echapters', openSelect);
  $('qvoice').oninput = e => setPref('voice', +e.target.value);
  for (const d of document.querySelectorAll('dialog')) { d.querySelector('[data-close]').onclick = () => d.close(); d.addEventListener('close', () => { input.capture = null; }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
  on('pause', pause); on('resume', resume); on('skipnow', skipNow); on('quit', toTitle); on('tochapters', openSelect);
  quiet('b-map', () => openSheet('map')); quiet('b-party', () => openSheet('party')); quiet('b-camp', () => game.camp());
  quiet('aid', sendAid); quiet('emote', emote);
  quiet('next', () => game.advance()); quiet('skiptalk', () => game.skipTalk()); quiet('autobtn', () => setPref('auto', !prefs.auto));
  $('talk').onclick = e => { if (!e.target.closest('button') && screen === 'play') game?.advance(); };
  quiet('prompt', () => game.visit(game.near)); quiet('target', () => { const o = game.objective; if (o) game.walkTo(0, 0, o); });
  quiet('leave', () => (game.kind === 'camp' ? game.leaveCamp() : game.leave()));
  quiet('f-end', () => game.endTurn()); quiet('f-undo', () => game.undoMove()); quiet('f-fast', toggleFast);
  quiet('f-auto', () => { if (game.fight) { game.fight.auto = !game.fight.auto; game.fight.sel = null; hud.fightUi(game); } });
  quiet('p-undo', () => menu('undo')); quiet('p-hint', () => menu('hint')); quiet('p-skip', () => game.finishTrial('skip'));
  hud.onVisit = id => { if (screen === 'play' && game) { const sp = game.open.find(s => s.id === id); if (sp) game.walkTo(0, 0, sp); } };
  hud.onPick = i => { if (screen === 'play') game?.choose(i); };
  hud.onKit = id => { if (screen === 'play') { hud.hoverAb = null; game?.select(id); } };
  hud.onRolled = r => { sfx(r.ok ? 'pass' : 'fail'); if (!r.ok) input.rumble(0.3, 80); };
  hud.voiced = l => voiced() && !!sound.c && sound.voices.has(l);
  input.onMenu = menu; input.onDevice = () => syncInput(); input.onTap = tap;
  input.onHover = (x, y) => {
    if (!game || screen !== 'play') return;
    if (game.mode === 'fight') hover(x < 0 ? null : view.cellAt(x, y));
    else if (game.mode === 'walk' && view.g === game) { hud.hover = x < 0 ? null : view.spotAt(x, y); $('scene').style.cursor = hud.hover ? 'pointer' : ''; }
  };
  // answer clicks and keys in the same frame
  for (const t of ['click', 'keydown', 'pointerup']) addEventListener(t, () => { if (game && screen === 'play' && game.events.length) onEvents(game); });
  // turn the hero on show
  let tx = null; const tt = $('turntable');
  tt.onpointerdown = e => { tx = e.clientX; tt.setPointerCapture(e.pointerId); };
  tt.onpointermove = e => { if (tx !== null) { view.pvYaw = (view.pvYaw ?? 0.3) + (e.clientX - tx) * 0.012; tx = e.clientX; } };
  tt.onpointerup = tt.onpointercancel = () => { tx = null; };
  const suspend = () => { input.clear(); keep(); if (!AUTO) pause(); else link.leave(); };
  addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { last = performance.now(); if (AUTO && game && prefs.live) link.attach(presence); } });
}
function resize() {
  const w = $('game').clientWidth || innerWidth, h = $('game').clientHeight || innerHeight;
  view.resize(w, h, devicePixelRatio || 1); hud.resize(w, h);
}

async function boot() {
  $('loadbar').style.setProperty('--v', 0.4);
  try {
    const V = await import('./view.js');
    try { view = new V.View($('scene'), wantQuality() || (TRAILER ? 'high' : undefined)); }
    catch (e) { console.warn(e); return fail('Tomb of Annihilation needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  } catch (e) { console.warn(e); return fail('The game failed to load. Check your connection and try again.'); }
  $('scene').dataset.quality = view.R.level;
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); keep(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  hud = new Hud(view, prefs); input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = new Sound(prefs); link = new Link(net);
  sheets = new Sheets({ sfx, focus: !coarse, peers: () => [...link.peers.values()], changed: () => hud.refresh(game), canSay: l => sound.voices.has(l), say: l => sound.say(l) });
  let pvT = 0;
  creator = new Creator({ sfx, preview: h => { clearTimeout(pvT); pvT = setTimeout(() => { if (screen === 'create' && demo) view.preview(h).catch(e => console.warn(e)); }, 60); },
    done: (hero, diff) => { prefs.difficulty = diff; savePrefs(); sfx('turn'); launch(R.startAt(startSite, hero, seed())); } });
  view.onCue = c => { if (screen === 'play') sfx(c, 0.5); };
  applyPrefs(); resize(); addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 300)); window.visualViewport?.addEventListener('resize', () => { if ($('game').clientWidth !== view.w || $('game').clientHeight !== view.h) resize(); });
  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud });
    return;
  }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('tomb-of-annihilation', { initial: blank(), valid: validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  const direct = params.get('site');
  if (direct && SITES[direct] && direct !== 'camp' && direct !== 'wilds') {
    const S = R.startAt(direct, { ...R.defaultHero(), ...(CLASSES[params.get('cls')] ? { cls: params.get('cls') } : {}), ...(ANCESTRY[params.get('race')] ? { race: params.get('race') } : {}) }, seed());
    if (params.has('lvl')) R.setLevel(S, clamp(+params.get('lvl') || 1, 1, 11));
    if (['fight', 'trial', 'camp', 'skip'].some(k => params.has(k))) { S.done[direct + '.enter'] = 1; S.flags.inside = 1; }
    launch(S);
  } else { toTitle(); loading(false); }
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [MODE]: 'Renown' }, describe, apply: (d, reset) => { if (reset && !game) { local = null; store.del(SAVE); } refresh(); }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || QUICK) window.TOA = { get game() { return game; }, get demo() { return demo; }, get screen() { return screen; }, get progress() { return progress.data; }, view, hud, input, link, prefs, sound, sheets, launch, keep, T, FEEL, R, menu };
}
boot();
