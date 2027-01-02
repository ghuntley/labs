// Boot, screens and the flow of the chronicle.
import { T } from '../core/tuning.js';
import { Sim } from '../core/sim.js';
import { Ride } from '../core/ride.js';
import { Purge } from '../core/purge.js';
import { bot } from '../core/bot.js';
import { rng, clamp } from '../core/util.js';
import { STANCES, PERKS, MAX_RANK, stance, stats, shift, applyChoice, takePerk, perkOffer, forbidName, verdict } from '../core/data.js';
import { fresh, nowhere, openBeat, markBeat, rewindBeat, midway, resumeAt, encode, decode, sceneId, sceneOf } from '../core/save.js';
import { createKeeper } from '../core/keeper.js';
import { N, EV, BOARD, PURGE_BOARD, PURGE_KINDS, PURGE_BOSSES, validSave } from '../core/net.js';
import { flatten, steps, isRide, context, seedHistory, offersPerk, scaleFor, TYPE_NAME } from '../core/campaign.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Link, IDLE } from './live.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { ambienceFor, scoreFor } from './cues.js';
import { Hud, $, el, fmt, esc, peerColor } from './hud.js';
import { Story, fullName } from './ui.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1: a scripted player rushes through shortened scenes for automated tests. Nothing is recorded.
const QUICK = params.has('quick');
const AUTO = QUICK || params.has('autoplay');
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'eisenhorn.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra'];
const prefs = { quality: 'auto', music: 0.7, sfx: 0.9, voice: 1, muted: false, subtitles: true, autoVoice: true, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, rumble: true,
  difficulty: 'normal', hints: true, numbers: true, captions: false, textSpeed: 1, textSize: 1, autoText: false, toggle: false, autoFire: true, online: true, keys: clone(DEFAULT_KEYS) };
const savedPrefs = TRAILER ? null : store.get(PREF);
if (savedPrefs && typeof savedPrefs === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof savedPrefs[k] === typeof prefs[k]) prefs[k] = savedPrefs[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(savedPrefs.keys?.[k])) prefs.keys[k] = savedPrefs.keys[k].filter(c => typeof c === 'string').slice(0, 3);
}
if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
if (!T.difficulty[prefs.difficulty]) prefs.difficulty = 'normal';
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

// ---------------------------------------------------------------- state
let view, hud, input, sound, voice, link, story, G, order = [], books = [], gov;
let save = fresh();
const JOURNAL = 'eisenhorn.journal-v1';
// Stands in if the shared progress module cannot load; the journal alone then keeps progress.
const local = { data: null, start() {}, finish() {}, checkpoint() {}, menu() {}, hold() {} };
let progress = local;
let screen = 'loading', run = 0, sim = null, cur = null, acting = null, acc = 0, last = 0, scene = IDLE, mode = 'story';
const taught = new Set();
const ABORT = Symbol('abort');

const blank = encode(fresh());
const isBlank = d => JSON.stringify(d) === JSON.stringify(blank);
const loadSave = d => { save = (!d || isBlank(d) ? null : decode(d)) || fresh(); if (order.length) save.ch = clamp(save.ch, 0, order.length - 1); };
const persist = () => { save.started = true; if (!AUTO) progress.checkpoint(encode(save)); };
// Progress saves itself: every step, every spoken line and every piece of evidence.
function mark(step, line = 0, found = 0) {
  if (!cur) return;
  cur.step = step; markBeat(save, step, cur, line, found); persist();
  $('hud').dataset.at = `${cur.idx}.${cur.beat}.${step}.${line}.${found}`;
}
const describe = d => { const s = decode(d); return s ? `${s.done.size}/${order.length || 79} chapters · ${STANCES[stance(s.rad)].name} · ${fmt(s.score)} pts` : ''; };
const describeAt = d => { const s = decode(d), c = s && order[s.ch]; return c ? `${c.title}, scene ${Math.min(s.beat, c.n - 1) + 1} · ${describe(d)}` : describe(d); };

const book = id => G.json(`story/${id}.json`);
async function chapter(i) { const c = order[i]; return (await book(c.book))[c.i]; }

// ---------------------------------------------------------------- screens
function setLoad(f, text, kicker) { $('loadbar').parentNode.style.setProperty('--v', f); if (text) $('loadtext').textContent = text; if (kicker) $('loadkicker').textContent = kicker; }
let loadTimer;
function loading(on, text, kicker) {
  const l = $('loading'); clearTimeout(loadTimer);
  if (on) { setLoad(0.3, text, kicker); document.body.dataset.loading = '1'; loadTimer = setTimeout(() => { l.hidden = false; l.classList.remove('done'); }, 350); }
  else { delete document.body.dataset.loading; l.classList.add('done'); loadTimer = setTimeout(() => { l.hidden = true; }, 400); }
}
function fail(msg) { console.warn(msg); $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

function show(name) {
  screen = name; document.body.dataset.screen = name;
  $('title').hidden = name !== 'title'; $('pausemenu').hidden = name !== 'paused'; $('card').hidden = name !== 'card'; $('summary').hidden = name !== 'summary';
  $('hud').hidden = !(name === 'play' || name === 'paused');
  syncInput();
}
function syncInput() {
  const on = screen === 'play' && !!acting && !acting.held;
  if (input.enabled !== on) { input.enabled = on; input.clear(); }
  const t = input.device === 'touch'; document.body.classList.toggle('touch', t); hud.arrange();
  $('touch').hidden = !(t && on);
  if (acting && !acting.held) document.body.dataset.phase = 'act';
}
const focus = id => { if (!coarse) $(id).focus({ preventScroll: true }); };

// ---------------------------------------------------------------- title
const TITLE = { type: 'talk', env: 'cathedral', mood: 'gold', place: 'Title', goal: 'title', set: ['throne', 'banners', 'candles'] };
async function backdrop() {
  const s = new Sim(TITLE, { seed: 'title' });
  const late = save.ch > order.length / 2;
  if (!await view.enter(s, { id: 'title', era: late ? 2 : 0, gifts: late ? { staff: true } : {}, rad: save.rad })) return;
  sim = s; s.p.x = 0; s.p.z = -1; s.p.yaw = 0.5; view.heroPose = null;
  view.cine = (t, v, pos, look) => {
    const wide = innerWidth > innerHeight, a = 0.25 + Math.sin(t * 0.08) * 0.25;
    s.p.yaw = 0.35;
    if (wide) { pos.set(Math.sin(a) * 4.2, 1.5, s.p.z + Math.cos(a) * 4.2); look.set(-1.5, 1.45, s.p.z); return { fov: 40, dof: 0.6 }; }
    const box = document.querySelector('.titlebox'), free = box.offsetHeight ? clamp(box.offsetTop / innerHeight, 0.2, 0.6) : 0.4;
    // stand the hero in whatever the menu leaves uncovered
    const fov = 50, d = clamp(2.3 / (free * 2 * Math.tan(fov * Math.PI / 360)) * 1.15, 3.5, 9), half = d * Math.tan(fov * Math.PI / 360);
    pos.set(Math.sin(a) * d, 1.5, s.p.z + Math.cos(a) * d); look.set(0, 1.15 - half * (1 - free), s.p.z); return { fov };
  };
  view.hero.look.carry = true; view.cam.snap = true;
}
function refreshTitle() {
  const c = order[save.ch];
  $('play').firstChild.textContent = save.started ? 'Continue' : 'Begin the chronicle';
  $('playsub').textContent = c ? `${c.bookTitle} · ${c.title}${save.started && c.n > 1 ? ` · scene ${Math.min(save.beat, c.n - 1) + 1} of ${c.n}` : ''}` : '';
  $('play').dataset.at = save.started ? `${save.ch}.${save.beat}.${save.at.step}.${save.at.line}.${save.at.found}` : '';
  $('record').textContent = save.started ? describe(encode(save)) + (save.purge ? ` · Purge wave ${save.purge}` : '') : `${order.length} chapters across three novels and two short stories`;
}
function stopRun() { run++; story.cancel(); voice.stop(); acting = null; cur = null; scene = IDLE; link.leave(); sound.update(null); delete document.body.dataset.phase; for (const k in $('hud').dataset) delete $('hud').dataset[k]; hud.reset(); }
async function toTitle() {
  stopRun(); progress.menu(); mode = 'story';
  const id = run; show('loading'); loading(true, 'Eisenhorn', 'Ordo Xenos');
  try { await backdrop(); } catch (e) { console.error(e); return fail('The scene failed to load. Check your connection and try again.'); }
  if (id !== run) return;
  loading(false); refreshTitle(); show('title'); sound.score('theme'); sound.ambience('hall'); view.fade = 1; focus('play');
}

// ---------------------------------------------------------------- flow helpers
const guard = id => v => { if (id !== run) throw ABORT; return v; };
const sleep = (ms, id) => new Promise(r => setTimeout(r, ms)).then(guard(id));
function launch(fn) { const id = ++run; fn(id).catch(e => { if (e === ABORT) return; console.error(e); fail('Something went wrong loading this scene. Your progress is saved.'); }); }
function begin() { stopRun(); document.body.dataset.runs = String(+(document.body.dataset.runs || 0) + 1); if (prefs.online) link.attach(); netLabel(); }

function waitButton(name, setup) {
  return new Promise(res => { setup(res); show(name); });
}
function summary({ kick, title, text = '', rows = [], go = 'Continue', quit = 'Title', lost = false, perks = null }) {
  return waitButton('summary', res => {
    const S = $('summary'); S.classList.toggle('lost', lost); S.dataset.kind = lost ? 'lost' : 'won';
    $('skick').textContent = kick; $('stitle').textContent = title; $('stext').textContent = text; $('stext').hidden = !text;
    $('sstats').replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }))));
    $('sgo').textContent = go; $('squit').textContent = quit; $('sgo').hidden = !!perks;
    $('sperks').replaceChildren(...(perks ? [el('h3', { text: 'Adopt a doctrine' }), ...perks.map(id => { const P = PERKS[id], r = save.perks[id] || 0; return el('button', { class: 'perk side-' + P.side, 'data-perk': id, onclick: () => { sound.play(P.side === 'r' ? 'dark' : 'choice', 0.7); res(id); } }, el('span', { class: 'lbl', text: { p: 'Puritan', n: 'Pragmatic', r: 'Radical' }[P.side] }), el('b', { text: P.name + (r ? ` ${'I'.repeat(r + 1)}` : '') }), el('span', { text: P.desc })); })] : []));
    $('sgo').onclick = () => { sound.play('ui'); res('go'); };
    $('squit').onclick = () => { sound.play('back'); res('quit'); };
    setTimeout(() => (perks ? !coarse && $('sperks').querySelector('button')?.focus({ preventScroll: true }) : focus('sgo')), 0);
  });
}

// ---------------------------------------------------------------- campaign
// how: 'resume' carries on from the saved place inside the beat, 'again' does the same without the chapter card.
function play(idx, beat = 0, how = '') {
  begin(); mode = 'story'; progress.hold();
  if (seedHistory(save, idx, order.length)) setTimeout(() => hud.toast('A history assumed', 'You arrive with the convictions and doctrines of a veteran inquisitor.'), 1500);
  const back = how && save.started && save.ch === idx && save.beat === beat;
  launch(id => campaign(id, idx, beat, back ? how : ''));
}
const carryOn = () => play(save.ch, save.beat, 'resume');
const stepsOf = b => { const l = steps(b); return QUICK && l.length > 3 ? l.filter(s => s !== 'post') : l; };
const offerFor = i => perkOffer(save, rng(order[i].id + save.done.size));

async function campaign(id, idx, from, how = '') {
  const ok = guard(id);
  // a doctrine left unchosen when the player quit
  if (save.at.owed) {
    const was = order[save.at.owed - 1], offer = was ? offerFor(was.idx) : [];
    let r = null;
    if (offer.length) {
      $('summary').dataset.score = 0;
      r = await summary({ kick: `${was.bookTitle} · chapter closed`, title: was.title, text: STANCES[stance(save.rad)].creed,
        rows: [['Chapters', `${save.done.size}/${order.length}`], ['Total score', fmt(save.score)], ['Foes felled', fmt(save.kills)], ['Conviction', STANCES[stance(save.rad)].name], ['Retinue trust', Math.round(save.trust)]], perks: offer }).then(ok);
      if (r === 'quit') return toTitle();
    }
    adopt(r);
    if (how) Object.assign(save.at, { rad0: save.rad * 10, r1: save.rad * 10, t1: save.trust * 10 });
  }
  for (; idx < order.length; idx++, from = 0, how = '') {
    const meta = order[idx];
    show('loading'); loading(true, meta.title, meta.bookTitle);
    const voices = voice.load(meta.id);
    const ch = await chapter(idx).then(ok);
    from = clamp(from, 0, ch.beats.length - 1);
    let here = how ? resumeAt(ch.beats, from, save.at, stepsOf) : null;
    if (here) from = here.beat;
    const A = here ? save.at : { score: 0, kills: 0, clues: 0, rad0: save.rad * 10, full: from === 0 };
    cur = { idx, meta, ch, beat: from, step: 0, score: A.score, kills: A.kills, clues: A.clues, rad0: A.rad0 / 10, deaths: 0, full: !!A.full };
    progress.start(BOARD);
    if (!here || here.moved) openBeat(save, idx, from, { ...cur, rad0: cur.rad0 * 10 });
    mark(here?.step || 0, here?.line || 0, here?.found || 0);
    hud.reset(); hud.setScore(cur.score, true); hud.setStance(save.rad); story.log = [];
    $('hud').dataset.ch = idx;
    // load the first scene behind the chapter card
    await enterScene(id, ch.beats[from], from).then(ok);
    if (here) settle(here);
    await Promise.race([voices, new Promise(r => setTimeout(r, T.voiceLoadWaitMs))]).then(ok);
    loading(false);
    $('ckick').textContent = `${meta.bookTitle} · ${meta.date} · ${meta.world}`; $('ctitle').textContent = meta.title;
    const mid = !!here && midway(save);
    $('csub').textContent = mid ? `Scene ${from + 1} of ${ch.beats.length}  ·  ${ch.beats[from].place}\n${ch.beats[from].goal}` : (ch.sub || []).map(t => t.replace(/\.$/, '')).join('  ·  ');
    $('cgo').textContent = mid ? 'Resume' : 'Begin'; $('cagain').hidden = !mid;
    view.fade = 1; sound.score(scoreFor(ch.beats[from]) === 'battle' ? 'dread' : scoreFor(ch.beats[from]));
    if (how !== 'again') {
      const go = await waitButton('card', res => {
        $('cgo').onclick = () => { sound.play('ui'); res(true); }; $('cagain').onclick = () => { sound.play('back'); res(false); };
        setTimeout(() => focus('cgo'), 0);
      }).then(ok);
      if (!go) { play(idx, 0); return; }
    }
    show('play');
    setTimeout(() => { if (id === run) voice.prefetch(order[idx + 1]?.id); }, 20000);
    for (let b = from; b < ch.beats.length; b++) {
      if (b !== from) { await fadeOut(id); cur.beat = b; openBeat(save, idx, b, { ...cur, rad0: cur.rad0 * 10 }); mark(0); await enterScene(id, ch.beats[b], b).then(ok); }
      const at = here; here = null;
      await runBeat(id, ch.beats[b], b, at).then(ok);
    }
    // chapter complete
    scene = IDLE; acting = null; syncInput(); hud.idle();
    save.done.add(idx); save.score += cur.score; save.kills += cur.kills; save.clues += cur.clues;
    const sc = Math.min(1e7, Math.round(cur.score)); save.best = Math.max(save.best, sc);
    const offer = offersPerk(ch, idx) || (QUICK && idx === 0) ? offerFor(idx) : [];
    save.ch = Math.min(order.length - 1, idx + 1); save.beat = 0; save.at = nowhere({ owed: offer.length ? idx + 1 : 0 });
    openBeat(save, save.ch, 0, { full: 1 });
    if (!AUTO) progress.finish(cur.full && sc > 0 && prefs.difficulty !== 'story' ? sc : null, encode(save));
    sound.score(null); sound.sting('victory');
    const dr = Math.round(save.rad - cur.rad0), next = order[idx + 1];
    $('summary').dataset.score = sc;
    const r = await summary({ kick: `${meta.bookTitle} · chapter closed`, title: meta.title,
      text: next && next.book !== meta.book ? `Here ends ${meta.bookTitle}. ${next.bookTitle} begins in ${next.date}.` : STANCES[stance(save.rad)].creed,
      rows: [['Score', fmt(sc)], ['Foes felled', cur.kills], ['Evidence', cur.clues], ['Conviction', `${STANCES[stance(save.rad)].name}${dr ? ` (${dr > 0 ? '+' : '−'}${Math.abs(dr)})` : ''}`], ['Retinue trust', Math.round(save.trust)]],
      go: next ? 'Next chapter' : 'The verdict', perks: offer.length ? offer : null }).then(ok);
    if (r === 'quit') return toTitle();
    adopt(r);
  }
  const v = verdict(save);
  sound.score('theme');
  voice.load('verdict').then(() => { if (id === run) voice.play([`v.${v.stance}`, `coda.${save.trust >= 50 ? 1 : 0}`], { delay: 0.6 }); });
  await summary({ kick: 'The verdict of history', title: v.title, text: `${v.text} ${v.coda}`, rows: [['Chapters', `${save.done.size}/${order.length}`], ['Total score', fmt(save.score)], ['Foes felled', fmt(save.kills)], ['Evidence', fmt(save.clues)], ['Conviction', STANCES[v.stance].name]], go: 'Return to title', quit: 'Title' }).then(ok);
  toTitle();
}

function adopt(r) { if (PERKS[r]) takePerk(save, r); save.at.owed = 0; persist(); }
// Bring a freshly built scene up to where the player left it.
function settle(at) {
  const list = stepsOf(sim.beat), k = list.indexOf('act');
  if (k < 0 || at.step < k) return;
  if (at.step === k) { if (at.found) sim.restoreClues?.(at.found); return; }
  if (sim.ride) sim.done = true; else { sim.settle(); view.cam.snap = true; }
}

async function fadeOut(id) { view.fadeTo = 1; await sleep(QUICK ? 30 : 320, id); }

function makeSim(b, i) {
  const ctx = context(order, cur.idx, i, save);
  const o = { seed: `${ctx.id}.${i}`, difficulty: prefs.difficulty, save, gifts: ctx.gifts, quick: QUICK, scale: scaleFor(cur.idx, order.length), limp: ctx.limp };
  const s = isRide(b) ? new Ride(b, o) : new Sim(b, o);
  if (AUTO) s.god = true;
  s.holdSearch = true; s.ctx = ctx;
  return s;
}
async function enterScene(id, b, i) {
  const s = makeSim(b, i);
  loading(true, b.place, cur.meta.bookTitle);
  await view.enter(s, { ...s.ctx, live: link.peers.size > 0 });
  if (id !== run) throw ABORT;
  loading(false);
  sim = s; view.fade = 1; view.fadeTo = 0; hud.idle();
  scene = sceneId(cur.idx, i);
  hud.scene(`${cur.meta.title} · ${i + 1}/${cur.ch.beats.length}`, b.place, b.goal);
  Object.assign($('hud').dataset, { beat: i, type: b.type });
  for (const k of ['hp', 'max', 'foes', 'found', 'mode']) delete $('hud').dataset[k];
  sound.ambience(ambienceFor(b));
}

function award(n) { cur.score = Math.max(0, cur.score + Math.round(n)); hud.setScore(cur.score); }
function sway(rad, trust) {
  const before = stance(save.rad); shift(save, rad, trust); hud.setStance(save.rad);
  const now = stance(save.rad); if (now !== before) hud.toast(`You are now a ${STANCES[now].name}`, STANCES[now].creed, now === 'radical' ? 'r' : 'p');
}

async function runBeat(id, b, i, at = null) {
  const ok = guard(id), S = stats(save), ease = prefs.difficulty === 'story' ? 1.4 : prefs.difficulty === 'hard' ? 0.85 : 1;
  const seed = `${cur.meta.id}.${i}`, music = scoreFor(b);
  sound.score(music === 'battle' ? 'dread' : music);
  story.beat = i;
  if (!sim.ride && sim.kind !== 'stage') view.cam.mode = 'talk';
  const list = stepsOf(b), first = at ? at.step : 0;
  if (list.indexOf('act') >= 0 && first > list.indexOf('act') && music === 'battle') sound.score('inquest');
  for (let n = first; n < list.length; n++) {
    const st = list[n];
    $('hud').dataset.step = st;
    const keep = { from: n === first && at ? at.line : 0, onLine: l => mark(n, l) };
    if (st === 'pre' || st === 'mid' || st === 'post') {
      if (!sim.ride && sim.kind !== 'stage') { view.cam.mode = 'talk'; view.cam.key = ''; }
      view.converse(st);
      await story.talk(b[st], { key: st, ...keep, last: st === 'pre' && list[list.indexOf(st) + 1] === 'act' ? 'Act' : 'Continue' }).then(ok);
      view.dismiss();
    } else if (st === 'vision') {
      view.psi = 1; sound.play('reveal'); await story.talk(b.clues.map(c => ['', c.d]), { key: 'k', ...keep, title: b.clues[0].t }).then(ok);
    } else if (st === 'choice') {
      await story.choice(b.choice, { onPick: o => {
        const r0 = save.rad, t0 = save.trust; applyChoice(save, o.k); const r1 = save.rad, t1 = save.trust; save.rad = r0; save.trust = t0; sway(r1 - r0, t1 - t0);
        mark(n + 1);
      } }).then(ok);
    } else if (st === 'deduce') {
      const D = await story.deduce(b.qs, { seed, insight: S.insight }).then(ok); award(D.score); link.deed(2);
    } else if (st === 'probe') {
      const P = await story.probe(b, { seed, insight: S.insight, ease, canForce: !b.hero }).then(ok);
      award(P.score); sway(P.rad, P.trust); link.deed(2);
    } else if (st === 'rite') {
      const R = await story.rite(b, { seed, ease, quick: QUICK }).then(ok); award(R.score); link.deed(2);
    } else if (st === 'act') {
      let tries = 0;
      for (;;) {
        sound.score(music, b.boss ? 0.8 : 0.3);
        const won = await act(id).then(ok);
        if (won) break;
        cur.deaths++; tries++;
        sound.score(null); sound.sting('defeat');
        const r = await summary({ lost: true, kick: 'The chronicle falters', title: sim.cause || 'Defeated', text: advice(sim, tries), go: 'Try again', quit: tries >= 2 ? 'Skip scene' : 'Save and quit' }).then(ok);
        if (r === 'quit') { if (tries >= 2) { show('play'); break; } toTitle(); throw ABORT; }
        award(-Math.min(T.deathPenalty, cur.score)); mark(n);
        show('loading'); await enterScene(id, b, i).then(ok); show('play');
        sim.relief = Math.max(0.6, 1 - tries * 0.12); // quiet mercy after repeated failures
      }
      award(sim.score); cur.kills += sim.kills; cur.clues += sim.found;
      if (sim.radGain) sway(sim.radGain, 0);
      link.deed(2); sound.score(music === 'battle' ? 'inquest' : music);
    }
    mark(n + 1);
  }
  for (const [t, d] of b.lore || []) hud.toast(`Codex · ${t}`, d);
}
function advice(s, tries) {
  const tip = s.ride ? 'Watch the road ahead and evade through danger.' : s.kind === 'run' ? 'Keep moving and dodge out of the marked ground.' : 'Watch for red markings, dodge at the last moment, and use the Will to break up a crowd.';
  return tip + (tries >= 2 ? ' You may skip this scene, or lower the difficulty in Settings.' : '');
}

// Run the live part of a beat.
function act(id) {
  return new Promise(res => {
    acting = { res, held: false, queue: [], endT: -1, base: cur ? cur.score : 0 };
    acc = 0; view.cam.mode = 'follow'; view.cam.snap = true; view.say(null);
    input.repeat = !sim.ride && sim.combat;
    syncInput(); hud.update(sim, 0, keyFor, forbidLabel());
    const b = sim.beat;
    if (!sim.external) hud.banner(b.hero ? `Playing as ${fullName(b.hero)}` : '', TYPE_NAME[b.type], '', 2.6);
    teachStart(sim);
  });
}
const forbidLabel = () => (sim?.mode === 'necroteuch' ? 'Necroteuch' : sim?.mode === 'unleash' ? 'Cherubael' : forbidName(sim?.gifts || {}));
function keyFor(a) {
  if (input.device === 'mouse' && a === 'strike') return 'LMB';
  if (input.device === 'mouse' && a === 'shoot') return 'RMB';
  if (input.device === 'pad') return { strike: 'X', shoot: 'RT', dodge: 'A', will: 'Y', forbid: 'RB', use: 'B', walk: 'LB' }[a] || '';
  return keyName(prefs.keys[a]?.[0]);
}

// ---------------------------------------------------------------- teaching
const K = a => (input.device === 'touch' ? `<b>${{ strike: 'the red button', shoot: 'Fire', dodge: 'Dodge', will: 'Will', forbid: 'Warp', use: 'the prompt', walk: 'Sneak' }[a]}</b>` : `<kbd>${esc(keyFor(a))}</kbd>`);
function teach(k, html, d = 6) { if (!prefs.hints || AUTO || taught.has(k)) return; taught.add(k); hud.hint(html, d); }
function teachStart(s) {
  const mv = input.device === 'touch' ? 'Drag on the left to move' : `<kbd>${keyName(prefs.keys.up[0])}</kbd><kbd>${keyName(prefs.keys.left[0])}</kbd><kbd>${keyName(prefs.keys.down[0])}</kbd><kbd>${keyName(prefs.keys.right[0])}</kbd> to move`;
  const mouse = input.device !== 'touch' && input.device !== 'pad';
  if (s.ride) return s.combat ? teach('dog', `${mv}. Line up with a fighter and hold ${mouse ? '<kbd>LMB</kbd>' : K('strike')} to fire. ${K('dodge')} evades.`) : teach('ride', `${mv}. Pass through gold gates, hold ${mouse ? '<kbd>Shift</kbd>' : K('strike')} to boost, ${K('dodge')} to evade.`);
  if (s.mode === 'unleash') return hud.hint(`Unleash Cherubael with ${K('forbid')}.`, 6);
  if (s.mode === 'null') return hud.hint('Your psychic powers are smothered here. Rely on steel.', 5);
  if (s.mode === 'survive') hud.hint('You cannot win this fight. Survive until the timer runs out.', 5);
  if (s.kind === 'search') teach('search', `${mv}. ${K('use')} examines evidence. ${K('will')} opens your psychic sight${s.clues.some(c => c.h) ? ' to find what is hidden' : ''}.`, 7);
  else if (s.kind === 'sneak') teach('sneak', `Stay out of the guards' sight. Hold ${K('walk')} to move quietly. ${s.psyker ? `${K('will')} clouds a guard's mind.` : ''} Strike from behind to subdue.`, 7);
  else if (s.kind === 'run') teach('run', `Keep running. ${K('dodge')} dodges through danger.`, 5);
  else if (s.combat) teach('fight', `${mv}. ${mouse ? '<kbd>LMB</kbd>' : K('strike')} strikes, ${mouse ? '<kbd>RMB</kbd>' : K('shoot')} fires, ${K('dodge')} dodges${s.psyker ? `, ${K('will')} unleashes the Will` : ''}.`, 8);
}

function onEvents(s, evs, n) {
  for (const e of evs) {
    view.handle(e); hud.handle(s, e);
    switch (e.type) {
      case 'kill': input.rumble(e.f.boss ? 0.9 : 0.3, e.f.boss ? 300 : 60); if (e.how !== 'net' && e.how !== 'ally' && !s.external) link.deed(e.f.boss ? 5 : 1); break;
      case 'hurt': input.rumble(0.5, 90); if (s.canForbid?.() && s.p.hp < s.p.max * 0.5 && s.mode !== 'necroteuch') teach('forbid', `Desperate? ${K('forbid')} calls on forbidden power. It heals you, and it changes you.`); break;
      case 'forbid': input.rumble(0.8, 200); link.emit(EV.FX, scene, 1); break;
      case 'will': link.emit(EV.FX, scene, 0); break;
      case 'wind': if (e.move === 'strike' || e.move === 'slam') teach('dodge', `Red on the ground marks a coming blow. ${K('dodge')} dodges through it.`, 4); break;
      case 'guard': if (s.psyker) teach('guard', `Your blows are being parried. ${K('will')} breaks a guard, or strike while they recover.`); break;
      case 'exposed': hud.banner('', 'Mandragore falters', '', 3); hud.hint(`Use the Necroteuch now: ${K('forbid')}`, 8); break;
      case 'boss': sound.score('battle', 1); break;
      case 'alarm': input.repeat = true; sound.score('battle', 0.5); break;
      case 'netHit': link.share(scene, e.f.id, e.n / e.f.max); break;
      case 'clue':
        if (!e.shared) { link.emit(EV.CLUE, scene, e.c.i); link.deed(1); }
        acting.queue.push(e);
        if (cur) mark(cur.step, 0, s.clueMask);
        break;
      case 'peril': hud.hint('Peril is near its limit. Reaching into the Warp again too soon will bring backlash.', 5); break;
      case 'perfect': if (s.combat) teach('riposte', `A perfect dodge opens a riposte. ${K('strike')} now for heavier blows.`, 4); break;
      case 'reveal': teach('reveal', 'Something hidden has surfaced.', 3); break;
    }
  }
  sound.update(s, evs, T.stepSec * n);
}

async function readClues() {
  const A = acting; if (A.held) return;
  A.held = true; syncInput(); hud.clearOverlay(); $('prompt').hidden = true; $('leave').hidden = true;
  while (A.queue.length) {
    const e = A.queue.shift(); view.talkClue = e.c;
    await story.talk([['', e.c.d]], { keys: [`k${e.c.i}`], title: (e.shared ? 'Shared · ' : e.c.h ? 'Revealed · ' : '') + e.c.t });
    if (acting !== A) return;
  }
  A.held = false; syncInput();
  if (sim.searchClear && sim.clues.every(c => c.got)) sim.finishSearch();
  else if (sim.searchClear) hud.hint('You have what you need. Search on for hidden truths, or move on.', 5);
}
function endAct(won) { const A = acting; acting = null; syncInput(); hud.idle(); sound.update(null); A.res(won); }

// ---------------------------------------------------------------- the Purge
function purge() {
  begin(); mode = 'purge';
  launch(async id => {
    const ok = guard(id);
    show('loading'); loading(true, 'The Purge', 'Conclave');
    // give the Conclave a moment so everyone lands on the same field
    for (let i = 0; i < 20 && prefs.online && !link.live && link.status === 'connecting'; i++) await sleep(100, id);
    const seed = link.shared ? link.shared.seed : (Math.random() * 1e5) | 0;
    const s = new Purge(seed, { difficulty: prefs.difficulty, save: { rad: save.started ? save.rad : 45, trust: save.trust, perks: save.perks }, quick: QUICK });
    await view.enter(s, { id: 'h10', era: 2, gifts: s.gifts, rad: save.rad, kinds: PURGE_KINDS, bosses: PURGE_BOSSES, live: true }).then(ok);
    sim = s; scene = N.purge; view.fade = 1; view.fadeTo = 0; loading(false);
    hud.reset(); hud.setScore(0, true); hud.setStance(save.rad); hud.scene('Conclave', 'The Purge', s.beat.goal); $('hud').dataset.type = 'purge';
    progress.start(PURGE_BOARD);
    show('play'); sound.score('battle', 0.6); sound.ambience(ambienceFor(s.beat));
    joinPurge();
    await act(id).then(ok);
    scene = IDLE; link.leave();
    const sc = Math.min(1e7, Math.round(s.score)); save.purge = Math.max(save.purge, s.cleared);
    if (!AUTO) progress.finish(sc > 0 && prefs.difficulty !== 'story' ? sc : null, encode(save));
    sound.score(null); sound.sting('defeat'); $('summary').dataset.score = sc;
    const r = await summary({ lost: true, kick: 'The Purge', title: s.cleared ? `${s.cleared} wave${s.cleared > 1 ? 's' : ''} purged` : 'Overrun', text: `Felled by: ${s.cause}.`, rows: [['Score', fmt(sc)], ['Waves', s.cleared], ['Foes felled', s.kills], ['Best', save.purge]], go: 'Purge again' }).then(ok);
    if (r === 'go') purge(); else toTitle();
  });
}
// Share the field once another inquisitor is on it.
function joinPurge() {
  const s = sim; if (!s?.external || !link.live || !link.shared) return;
  const others = link.here(N.purge);
  if (!s.net && others > 0) {
    if (link.shared.seed !== s.pseed) { if (s.netOff) return; s.netOff = true; hud.toast('A different field', 'Rejoin the Purge to fight beside the others.'); return; }
    s.attach({ hit: (w, i, n) => link.hit(w, i, n), peers: () => link.here(N.purge) });
    hud.toast('Reinforcements', 'The Conclave fights beside you.', 'g');
  }
  if (s.net) s.adopt(link.shared);
}

// ---------------------------------------------------------------- network glue
const host = {
  me() {
    const p = sim?.p, live = p && scene !== IDLE;
    return { scene: live ? scene : IDLE, x: live && !sim.ride ? p.x : 0, z: live && !sim.ride ? p.z : 0, yaw: live ? p.yaw || 0 : 0, act: live ? (view.heroPose || p.st) : 'move', hp: live ? p.hp / p.max : 1, rad: save.rad };
  },
  status: () => netLabel(),
  world: () => { if (mode === 'purge') joinPurge(); netLabel(); },
  lost: () => { sim?.detach?.(); for (const id of [...view.peers.keys()]) view.dropPeer(id); netLabel(); },
  sanction: () => { if (acting && sim && !sim.ride && sim.p.st !== 'dead') sim.bless(N.sanctionMs / 1000); else hud.toast('Sanction granted', 'The Conclave\'s resolve overflows.', 'g'); },
  event(e, pr) {
    if (e.s !== scene || !sim || sim.ride) return;
    if (e.k === EV.HIT && acting && !sim.external) sim.peerHit(e.i, e.v / 1000);
    else if (e.k === EV.CLUE && acting) sim.peerClue(e.i);
    else if (e.k === EV.FX) view.peerFx(pr.id, e.i);
    else if (e.k === EV.PING) { view.peerFx(pr.id, 2); hud.toast(pr.name, 'calls for aid.', 'g'); }
  },
};
const whereIs = s => { if (s === N.purge) return 'The Purge'; if (s === IDLE) return 'In council'; const { ch } = sceneOf(s); return order[ch]?.title || ''; };
function netLabel() {
  const n = $('net'), s = link.status, k = link.peers.size + 1;
  const t = s === 'live' ? (k > 1 ? `Live · ${k} inquisitors` : 'Live · awaiting allies') : { off: prefs.online ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s];
  if (n.textContent !== t) { n.textContent = t; n.dataset.s = s; }
  $('hud').dataset.peers = link.peers.size;
  const key = [...link.peers.values()].map(p => p.id + ':' + p.scene).join();
  if (key !== netLabel.k) { netLabel.k = key; $('peers').replaceChildren(...[...link.peers.values()].slice(0, 5).map(p => { const sw = el('i'); sw.style.background = peerColor(p.id); return el('div', {}, p.scene === scene ? sw : null, p.name + ' ', el('span', { text: p.scene === scene ? '· beside you' : '· ' + whereIs(p.scene) })); })); }
  const w = link.shared, on = !!w && link.peers.size > 0; $('resolve').hidden = !on;
  if (on) { $('resolve').classList.toggle('on', !!w.until); $('resolve').querySelector('.bar').style.setProperty('--v', w.res / N.resolveGoal); $('resolvelbl').textContent = w.until ? 'Sanction' : 'Conclave resolve'; }
}
function syncPeers() {
  if (!sim || sim.ride) return;
  let here = 0;
  for (const p of link.peers.values()) if (p.scene === scene) { here++; view.setPeer(p.id, p.name, p); p.fresh = false; }
  for (const id of [...view.peers.keys()]) if (link.peers.get(id)?.scene !== scene) view.dropPeer(id);
  if (!sim.external) sim.coop = here > 0;
}

// ---------------------------------------------------------------- pause
function pause() {
  if (screen !== 'play') return;
  const shared = link.live && link.peers.size > 0;
  $('pausenote').textContent = (cur ? `${cur.meta.bookTitle} · ${cur.meta.title}. ${sim.beat.goal}. Your progress is saved automatically.` : 'The Purge.') + (shared ? ' The Conclave carries on without you.' : '');
  $('restart').hidden = $('skipbeat').hidden = !cur;
  $('joinlist').replaceChildren(...[...link.peers.values()].filter(p => p.scene !== scene && p.scene !== IDLE).slice(0, 3).map(p => el('button', { text: `Reinforce ${p.name} · ${whereIs(p.scene)}`, onclick: () => { if (p.scene === N.purge) purge(); else { const { ch, beat } = sceneOf(p.scene); if (order[ch]) play(ch, beat); } } })));
  link.leave(); sound.update(null); voice.pause(true);
  show('paused'); focus('resume');
}
function resume() { if (screen !== 'paused') return; show('play'); voice.pause(false); last = performance.now(); acc = 0; if (prefs.online) link.attach(); netLabel(); }
// Move within the chapter, keeping what earlier scenes earned.
function jumpTo(beat) { openBeat(save, cur.idx, beat, { ...cur, rad0: cur.rad0 * 10 }); persist(); play(cur.idx, beat, 'again'); }
function restartScene() { if (!cur) return; rewindBeat(save); persist(); play(cur.idx, cur.beat, 'again'); }
function skipScene() { if (!cur) return; const { idx, beat, ch } = cur; if (beat + 1 < ch.beats.length) { cur.full = false; jumpTo(beat + 1); } else if (idx + 1 < order.length) play(idx + 1, 0); else toTitle(); }

// ---------------------------------------------------------------- dialogs
function openChapters(b = order[save.ch]?.b || 0) {
  $('tabs').replaceChildren(...books.map((bk, i) => el('button', { role: 'tab', 'aria-selected': String(i === b), text: bk.title, onclick: () => { sound.play('ui'); openChapters(i); } })));
  const bk = books[b]; $('blurb').textContent = `${bk.kind} · ${bk.years}. ${bk.blurb}`;
  $('chlist').replaceChildren(...order.filter(c => c.b === b).map(c => {
    const done = save.done.has(c.idx), here = save.started && save.ch === c.idx;
    return el('li', {}, el('button', { class: (done ? 'done ' : '') + (here ? 'cur' : ''), 'data-ch': c.id, onclick: () => { sound.play('ui'); $('dlg-chapters').close(); if (here) carryOn(); else play(c.idx, 0); } },
      el('span', { class: 'num', text: done ? '✓' : c.i + 1 }), el('span', {}, c.title, el('small', { text: `${c.date} · ${c.world}` })), el('small', { text: here ? (midway(save) ? `Resume ${Math.min(save.beat, c.n - 1) + 1}/${c.n}` : 'Current') : `${c.n} scenes` })));
  }));
  if (!$('dlg-chapters').open) $('dlg-chapters').showModal();
  $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' });
}
async function openCodex() {
  const body = $('codexbody'), st = STANCES[stance(save.rad)], S = stats(save);
  const meter = el('div', { class: 'meter' }, el('i')); meter.style.setProperty('--v', save.rad + '%'); meter.style.margin = '1em 0';
  const perks = Object.entries(save.perks).filter(([, r]) => r > 0);
  const lore = el('div', {}, el('p', { class: 'note', text: 'Opening the archives…' }));
  body.replaceChildren(
    el('h3', { text: `Conviction: ${st.name}` }), meter, el('p', { text: st.creed }),
    el('p', { class: 'note', text: `Radicalism ${Math.round(save.rad)}/100 · Retinue trust ${Math.round(save.trust)}/100 · Vigour ${S.hpMax} · Damage taken ${Math.round(S.armor * 100)}% · Will power ${Math.round(S.willPow * 100)}%` }),
    el('h3', { text: 'Doctrines' }), perks.length ? el('ul', {}, perks.map(([id, r]) => el('li', {}, el('b', { text: `${PERKS[id].name} ${r}/${MAX_RANK}. ` }), PERKS[id].desc))) : el('p', { class: 'note', text: 'None yet. Doctrines are offered as chapters close.' }),
    ...(story.log.length && cur ? [el('h3', { text: 'Recent record' }), ...story.log.slice(-12).map(([w, t]) => el('p', {}, w ? el('b', { text: w + ': ' }) : null, t))] : []),
    el('h3', { text: 'Case notes' }), lore);
  $('dlg-codex').showModal();
  try {
    const reach = Math.max(save.started ? save.ch : -1, ...save.done, cur ? cur.idx : -1);
    const need = [...new Set(order.filter(c => c.idx <= reach).map(c => c.book))];
    const data = Object.fromEntries(await Promise.all(need.map(async id => [id, await book(id)])));
    const out = [];
    for (const c of order) {
      if (c.idx > reach) break;
      const upto = save.done.has(c.idx) || c.idx < reach ? 99 : cur ? cur.beat : save.beat;
      data[c.book][c.i].beats.forEach((b, i) => { if (i < upto) for (const [t, d] of b.lore || []) out.unshift(el('div', { class: 'entry' }, el('b', { text: t }), el('div', { text: d }))); });
    }
    lore.replaceChildren(...(out.length ? out : [el('p', { class: 'note', text: 'Notes gather here as the chronicle unfolds.' })]));
  } catch { lore.replaceChildren(el('p', { class: 'note', text: 'The archives could not be reached.' })); }
}

function applyPrefs() {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  hud.numbers = prefs.numbers; sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx); sound.setVolume('voice', prefs.voice); voice.wake();
  if (voice.busy) $('talk').classList.toggle('nosubs', !prefs.subtitles);
  sound.onCaption = prefs.captions ? c => hud.caption(c) : null;
  document.documentElement.style.setProperty('--ts', prefs.textSize);
}
const wantQuality = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? null : prefs.quality; };

function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', { text: t }));
  const row = (label, ctl, note) => { ctl[0].setAttribute('aria-label', label); box.append(el('div', { class: 'opt' }, el('label', {}, label, note && el('small', { text: note })), el('div', { class: 'ctl' }, ctl))); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, label, lo = 0, hi = 1, note) => { const i = el('input', { type: 'range', min: lo, max: hi, step: 0.05, id: 'o-' + k }), o = el('output'); i.value = prefs[k]; const f = () => { o.textContent = Math.round(i.value * 100) + '%'; }; f(); i.oninput = () => { f(); set(k, +i.value); }; row(label, [i, o], note); };
  const toggle = (k, label, note) => { const b = el('button', { id: 'o-' + k }); const f = () => { b.setAttribute('aria-pressed', String(prefs[k])); b.textContent = prefs[k] ? 'On' : 'Off'; }; f(); b.onclick = () => { set(k, !prefs[k]); f(); sound.play('ui'); }; row(label, [b], note); };
  const select = (k, label, opts, note, after) => { const s = el('select', { id: 'o-' + k }); for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; s.onchange = () => { set(k, typeof prefs[k] === 'number' ? +s.value : s.value); after?.(); }; row(label, [s], note); };
  head('Play');
  select('difficulty', 'Difficulty', [['story', 'Story'], ['normal', 'Inquisitor'], ['hard', 'Ordo Hereticus']], 'Applies from the next scene. Story scores stay off the leaderboard.');
  toggle('online', 'Join the live Conclave', 'Play alongside other inquisitors when online');
  toggle('hints', 'Guidance', 'Control hints and interrogation reads');
  toggle('numbers', 'Damage readout', 'Tallies your chain of blows at the top of the screen');
  head('Voices and story');
  slider('voice', 'Voice volume', 0, 1, 'Narration and dialogue. Zero turns voices off.');
  toggle('subtitles', 'Subtitles', 'Show the words while they are spoken');
  toggle('autoVoice', 'Continue after each spoken line', 'Plays scenes through like an audiobook');
  select('textSpeed', 'Text speed', [[0.6, 'Slow'], [1, 'Normal'], [2, 'Fast'], [3, 'Instant']]);
  select('textSize', 'Text size', [[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Largest']]);
  toggle('autoText', 'Advance unspoken dialogue automatically');
  head('Graphics');
  const names = { min: 'Minimal', low: 'Low (phones)', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  select('quality', 'Quality', LEVELS.map(l => [l, l === 'auto' ? `Auto (${names[view.R.auto]})` : names[l]]), 'Lower this if the frame rate drops.', () => { const q = wantQuality() || view.R.auto; if (q !== view.R.level) { view.setQuality(q); gov.reset(); if (sim) view.render(0); } });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera and warp motion');
  head('Audio');
  toggle('muted', 'Mute all'); slider('music', 'Music'); slider('sfx', 'Effects'); toggle('captions', 'Sound captions');
  head('Controls');
  toggle('toggle', 'Toggle sneak and boost', 'Press once instead of holding'); toggle('autoFire', 'Auto-fire in flight on touch'); toggle('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const [a, label] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, text: prefs.keys[a].map(keyName).join(' / ') });
      b.onclick = () => { b.textContent = 'Press a key…'; input.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter(c => c !== code && !Object.values(prefs.keys).some(l => l.includes(c)))]; if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape']; savePrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; };
      row(label, [b]);
    }
    row('', [el('button', { text: 'Reset keys', onclick: () => { prefs.keys = clone(DEFAULT_KEYS); savePrefs(); buildOptions(); } })]);
  }
}
function buildHelp() {
  const k = a => prefs.keys[a].map(c => `<kbd>${esc(keyName(c))}</kbd>`).join('');
  const rows = [['Move', k('up') + k('left') + k('down') + k('right'), 'Left stick', 'Left stick'], ['Strike', `Left click · ${k('strike')}`, 'Strike', 'X'], ['Fire', `Right click · ${k('shoot')}`, 'Fire', 'RT'], ['Dodge', k('dodge'), 'Dodge', 'A'],
    ['The Will', `Middle click · ${k('will')}`, 'Will', 'Y'], ['Forbidden power', k('forbid'), 'Warp', 'RB'], ['Interact', k('use'), 'Tap prompt', 'B'], ['Sneak / boost', k('walk'), 'Sneak', 'LB'], ['Signal allies', k('ping'), 'Signal', 'Back'], ['Advance text', '<kbd>Space</kbd> <kbd>Enter</kbd> · <kbd>1</kbd>–<kbd>9</kbd> choose', 'Tap', 'A'], ['Replay spoken line', '<kbd>V</kbd>', 'Replay', '—'], ['Pause', k('pause'), 'II', 'Start']];
  $('helptable').innerHTML = '<tr><th></th><th>Keyboard & mouse</th><th>Touch</th><th>Gamepad</th></tr>' + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

function onAct(a, held) {
  if (!acting || acting.held || !sim || AUTO) return;
  if (a === 'ping') { link.emit(EV.PING, scene); if (link.peers.size) hud.toast('Signal sent', '', 'g'); return; }
  sim.input = readInput(0);
  if (sim.kind === 'search' && a === 'strike') a = 'use';
  if (held && sim.ride) return;
  if (sim.ride && a === 'strike' && !sim.combat) return;
  sim.press(a);
}
function readInput(dt) {
  if (AUTO) return bot(sim);
  const i = input.read(dt);
  if (sim.ride) { i.auto = input.device === 'touch' && prefs.autoFire; if (sim.combat) i.boost = false; return i; }
  if (input.device === 'mouse' && input.mouse && sim.combat) i.aim = view.ground(input.mouse[0], input.mouse[1]);
  // gentle stick on touch walks quietly
  if (sim.kind === 'sneak' && input.device === 'touch' && !i.walk) { const m = Math.hypot(i.mx, i.mz); if (m > 0 && m < 0.75) i.walk = true; }
  const yaw = view.cam.yaw;
  if (yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), x = i.mx || 0, z = i.mz || 0; i.mx = x * c + z * s; i.mz = z * c - x * s; }
  return i;
}

function bindUi() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd); fn(); });
  on('play', carryOn); on('chapters', () => openChapters()); on('purge', purge);
  on('pause', pause); on('resume', resume); on('restart', restartScene); on('skipbeat', skipScene); on('quit', toTitle, 'back');
  on('prompt', () => onAct('use')); on('leave', () => sim?.finishSearch?.());
  for (const s of ['', '2']) {
    on('settings' + s, () => { buildOptions(); $('dlg-settings').showModal(); });
    on('help' + s, () => { buildHelp(); $('dlg-help').showModal(); });
    on('codex' + s, openCodex);
  }
  for (const d of document.querySelectorAll('dialog[id^=dlg-]')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
  }
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === 'paused') { if (!e.repeat && (e.code === 'Escape' || prefs.keys.pause.includes(e.code))) { e.preventDefault(); resume(); } return; }
    if (screen === 'card' && ['Space', 'Enter', 'KeyE'].includes(e.code) && !e.repeat) { if (document.activeElement?.id === 'cagain') return; e.preventDefault(); $('cgo').click(); return; }
    if (screen !== 'play' || input.enabled) return;
    if (e.code === 'Escape' || (prefs.keys.pause.includes(e.code) && !e.repeat)) { e.preventDefault(); pause(); return; }
    if (e.code === 'Enter' && document.activeElement?.closest?.('.talkbar') && document.activeElement.id !== 'next') return;
    if (e.code === 'KeyV' && !e.repeat && story.cur?.replay) { story.cur.replay(); return; }
    if (story.key(e)) e.preventDefault();
  });
  input.onAct = onAct; input.onPause = () => setTimeout(pause, 0); input.onDevice = () => { hud.mode = ''; syncInput(); };
  input.onPadMenu = i => {
    const d = document.querySelector('dialog[open]'); if (d) { if (i === 1) d.close(); return; }
    if (screen === 'title' && (i === 0 || i === 9)) carryOn();
    else if (screen === 'paused' && (i === 0 || i === 9)) resume();
    else if (screen === 'card' && i === 0) $('cgo').click();
    else if (screen === 'summary') { const bs = [...$('summary').querySelectorAll('button:not([hidden])')], k = bs.indexOf(document.activeElement); if (i === 0) (bs[k] || bs[0]).click(); else if (i === 12 || i === 13) bs[(k + (i === 13 ? 1 : bs.length - 1)) % bs.length].focus(); }
    else if (screen === 'play') { if (i === 9) pause(); else story.pad(i); }
  };
  const hide = () => { if (screen === 'play' && !QUICK) pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}
function resize() { view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); hud.resize(innerWidth, innerHeight); if (screen === 'paused' && sim) view.render(0); }

// ---------------------------------------------------------------- loop
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  const dt = Math.min(raw, 0.1);
  input.pollPad();
  if (!sim || sim !== view.sim || screen === 'paused' || screen === 'loading') return;
  view.fade = view.fadeTo ? Math.min(1, view.fade + dt * 3.5) : Math.max(0, view.fade - dt * 2.5);
  if (screen === 'play') {
    link.update(dt); hud.tick(dt); story.update(dt); syncPeers();
    const A = acting;
    if (A && !A.held) {
      acc += dt * (QUICK ? 2 : 1); let n = 0; const evs = [];
      while (acc >= T.stepSec && n < T.maxCatchUpSteps * (QUICK ? 3 : 1)) {
        sim.update(T.stepSec, readInput(T.stepSec)); acc -= T.stepSec; n++;
        if (sim.events.length) evs.push(...sim.events.splice(0));
      }
      if (n >= T.maxCatchUpSteps) acc = 0;
      if (n) onEvents(sim, evs, n);
      hud.setScore(A.base + sim.score);
      hud.update(sim, dt, keyFor, forbidLabel());
      if (A.queue.length) readClues();
      else if (sim.done) { if (A.endT < 0) A.endT = sim.kind === 'search' ? 0.2 : 1.1; if ((A.endT -= dt) <= 0) endAct(true); }
      else if (sim.failed && !(sim.external && sim.net && sim.net.peers() > 0)) endAct(false);
    } else if (!A && !sim.ride && sim.kind !== 'stage' && sim.done) { sim.update(dt, {}); sim.events.length = 0; }
  }
  view.render(dt);
  if (!params.has('q') && prefs.quality === 'auto') {
    const r = gov.sample(raw);
    if (r === 'resize') { view.R.dyn = gov.dyn; view.R.resize(innerWidth, innerHeight, devicePixelRatio || 1); }
    else if (r === 'lower') {
      const i = LEVELS.indexOf(view.R.level);
      if (i > 2) { view.setQuality(LEVELS[i - 1]); gov.reset(); }
      else if (i === 2 && !view.R.eased) { view.ease(); gov.reset(); }
    }
  }
}

async function boot() {
  try {
    setLoad(0.1);
    const [V, A, Q] = await Promise.all([import('./view.js'), import('./gfx/assets.js'), import('./gfx/quality.js')]);
    G = A; gov = new Q.Governor();
    try { view = new V.View($('scene'), wantQuality(), TRAILER); } catch (e) { console.warn(e); return fail('Eisenhorn needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue from your last scene.'); });
    setLoad(0.3);
    [books] = await Promise.all([G.json('story/index.json'), view.load()]);
    order = flatten(books); setLoad(0.7);
  } catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  hud = new Hud(view); input = new Input($('scene'), prefs); input.bindTouch($('touch')); sound = new Sound(prefs); link = new Link(host);
  voice = new Voice(sound); voice.enabled = !AUTO;
  story = new Story({ view, sound, input, prefs, voice, onPref: (k, v) => { prefs[k] = v; savePrefs(); } }); story.auto = AUTO; view.mouth = () => story.mouth();
  view.onBoom = () => { if (screen === 'play') sound.play('boom', 0.25, 0.6 + Math.random() * 0.2); };
  applyPrefs(); resize(); addEventListener('resize', resize);
  // iOS can report the old size during rotation
  addEventListener('orientationchange', () => setTimeout(resize, 300));
  if (window.ResizeObserver) new ResizeObserver(() => { if (innerWidth !== hud.w || innerHeight !== hud.h) resize(); }).observe($('game'));

  if (TRAILER) {
    const { installTrailer } = await import('./trailer.js');
    $('loading').hidden = true; document.body.dataset.screen = 'trailer';
    await installTrailer({ view, hud, story, order, chapter });
    return;
  }
  sound.start(); bindUi();
  let shared = local;
  try { const mod = await import('../../progress.js'); shared = mod.createProgress('eisenhorn', { initial: blank, valid: validSave, legacy: () => null, describe: describeAt }); } catch { /* saves stay on this device */ }
  if (!AUTO) progress = createKeeper(shared, { initial: blank, valid: validSave, read: () => store.get(JOURNAL), write: j => store.set(JOURNAL, j) });
  else progress = shared;
  if (!AUTO) loadSave(progress.data);
  if (params.has('debug') || QUICK) window.EH = { get sim() { return sim; }, get screen() { return screen; }, get cur() { return cur; }, get save() { return save; }, get acting() { return acting; }, get scene() { return scene; }, view, hud, input, link, story, prefs, sound, voice, order, play, purge, toTitle, T, bot };
  const jump = params.get('ch'); const j = jump ? order.findIndex(c => c.id === jump) : -1;
  if (j >= 0) play(j, +params.get('beat') || 0); else await toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [BOARD]: 'Best chapter score', [PURGE_BOARD]: 'Best Purge' }, describe: describeAt, formatScore: fmt,
    apply: d => { if (AUTO) return; loadSave(d); refreshTitle(); }, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { progress.ready?.(); offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
}
boot();
