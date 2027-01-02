// Boot, screens, the campaign flow and the main loop.
import { T, FEEL } from '../core/tuning.js';
import { CHAPTERS, MISSIONS, POV, MODES, ACTS, NOTE_COUNT, chapterLabel } from '../core/story.js';
import * as Save from '../core/save.js';
import * as N from '../core/net.js';
import { createMission, isArena } from '../core/games/index.js';
import { arenaFor } from '../core/games/arena.js';
import { Dig, DIG_SET, LocalDig, BOT_NAMES } from '../core/games/dig.js';
import { heroLook, lookFor } from '../core/cast.js';
import { clamp, damp, wrapAngle, rng } from '../core/util.js';
import { $, h, btn, text, show, fmt } from './dom.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { Sound } from './audio.js';
import { Link } from './live.js';
import { Desk } from './desk.js';
import { Voice } from './voice.js';
import { chapterCues, heardFrom, linesOf, speaker, heroVoice, barkFor } from '../core/voice.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');

// ---------------------------------------------------------------- preferences
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const PREF = 'cryptonomicon.prefs-v1', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEVELS = { auto: 'Automatic', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const prefs = { quality: 'auto', voice: 1, subs: true, listen: false, barks: true, music: 0.6, sfx: 0.85, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0.2 : 1, dof: 1, sens: 1, invert: false, toggleHold: false, rumble: true,
  diff: 'normal', speed: 1, textSize: 1, typewriter: !calm, autoGuide: false, autoCam: true, online: true, tips: true, keys: structuredClone(DEFAULT_KEYS) };
const saved = TRAILER ? null : store.get(PREF);
if (saved && typeof saved === 'object') {
  for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
  for (const k in DEFAULT_KEYS) if (Array.isArray(saved.keys?.[k])) prefs.keys[k] = saved.keys[k].filter(c => typeof c === 'string').slice(0, 2);
}
if (!LEVELS[prefs.quality]) prefs.quality = 'auto';
prefs.speed = clamp(prefs.speed, 0.5, 1); prefs.voice = clamp(prefs.voice, 0, 1); prefs.textSize = clamp(prefs.textSize, 0.85, 1.5);
const savePrefs = () => { if (!TRAILER) store.set(PREF, prefs); };

let progress = { data: Save.blankSave(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, hold() {}, menu() {} };
let save = Save.blankSave();
const commit = d => { save = d; if (!AUTO && !TRAILER) progress.checkpoint(d); };
const MARKS = 'cryptonomicon.marks-v1';
let marks = AUTO || TRAILER ? {} : Save.readMarks(store.get(MARKS));
const placeOf = ch => (ch === save.ch ? save.st : marks[ch]?.st || 0);
function setMark(ch, st, run) { marks = Save.mark(marks, ch, st, run); if (!AUTO && !TRAILER) store.set(MARKS, marks); }
function keepPlace(st, run = G.run) { commit(Save.at(save, G.ch.id, st)); setMark(G.ch.id, st, run); document.body.dataset.saved = `${save.ch}:${save.st}`; }
// notes found between pages count toward the tally kept for this chapter
function keepTally() { if (G.ch && !G.single && save.ch === G.ch.id && save.st > 0 && save.st < G.ch.steps.length) setMark(G.ch.id, save.st, G.run); }
function bankChapter(ch, run) {
  setMark(ch.id, 0); const nx = CHAPTERS[ch.id + 1] ? ch.id + 1 : ch.id;
  commit(Save.at(Save.finish(save, ch.id, Save.runStars(run), run.score + T.ptsChapter, nx), nx, marks[nx]?.st || 0));
  document.body.dataset.cleared = String(Save.cleared(save)); document.body.dataset.saved = `${save.ch}:${save.st}`;
}

// ---------------------------------------------------------------- state
const G = { screen: 'loading', mode: 'none', ch: null, step: 0, ex: null, m: null, view: null, def: null, run: null, intel: 1, follow: 0, busy: false, token: 0, attempt: 0, single: false, autoT: 0, endT: 0 };
let W, X, input, sound, voice, link, gov, last = 0, acc = 0;
const body = document.body;

// pausing or opening a dialog holds the voice, except one started from the journal
function holdVoice() { const jr = voice.run?.o.kind === 'journal'; voice.hold(G.screen === 'paused' ? !jr : !!document.querySelector('dialog[open]') && !jr); }
function setScreen(s) {
  G.screen = s; body.dataset.screen = s; if (voice) holdVoice();
  show($('title'), s === 'title'); show($('pausemenu'), s === 'paused'); show($('hud'), s === 'play' || s === 'paused');
  if (s !== 'play') { show($('card'), false); }
  syncUi();
}
function setMode(m) { G.mode = m; body.dataset.mode = m; syncUi(); }
function syncUi() {
  const play = G.screen === 'play', m = G.m, desk = G.mode === 'mission' && m && (m.view === 'desk' || m.view === 'tunnel');
  show($('talk'), play && G.mode === 'talk'); show($('desk'), (play || G.screen === 'paused') && !!desk && !G.cardOpen); show($('card'), play && !!G.cardOpen);
  body.dataset.view = G.mode === 'mission' && m ? m.view : G.mode; body.classList.toggle('carded', play && !!G.cardOpen);
  const world = play && !G.cardOpen && !G.busy && (G.mode === 'explore' || G.mode === 'dig' || (G.mode === 'mission' && !desk));
  if (input) { const en = play && !G.cardOpen && !G.busy && G.mode !== 'talk'; if (input.enabled && !en) input.clear(); input.enabled = en; input.combat = !!(world && m?.armed); }
  const touch = world && input?.device === 'touch'; show($('touch'), touch); body.classList.toggle('touch', input?.device === 'touch');
  if (touch) {
    const on = { use: true, fire: false, roll: false, alt: false, sprint: true, sneak: false }, lab = { use: 'Use', fire: 'Fire', alt: 'Special', sprint: 'Run', roll: 'Roll' };
    if (m?.view === 'arena') { Object.assign(on, { fire: m.armed, roll: !m.hunt, alt: m.armed, sneak: !!m.S.sneak, use: !m.armed || !!m.w, sprint: !m.S.sneak }); Object.assign(lab, { fire: m.melee ? 'Strike' : 'Fire', alt: m.melee ? 'Throw' : 'Grenade' }); }
    if (m?.view === 'drive') { Object.assign(on, { use: !!m.C.dive, sprint: !m.C.air }); Object.assign(lab, { use: m.C.dive, sprint: 'Boost' }); }
    for (const b of $('pads').children) { const a = b.dataset.act; show(b, on[a]); if (lab[a]) text(b, lab[a]); }
  }
  fitPads();
  const fighting = !!m && (m.view === 'arena' || m.view === 'drive') && (G.mode === 'mission' || G.mode === 'dig');
  show($('bl'), fighting); show($('br'), fighting);
  show($('kreload'), fighting && m.view === 'arena' && !!m.armed && !m.melee); show($('kping'), G.mode === 'dig'); if (!fighting) show($('kwind'), false);
  show($('reticle'), fighting && !!m.armed && !m.melee);
  show($('guide'), G.mode === 'explore'); show($('journalbtn'), !!G.ch && G.mode !== 'dig');
  if (!world) { text($('objdist'), ''); show($('prompt'), false); show($('waypoint'), false); show($('compass'), false); show($('tags'), false); } else show($('tags'), true);
  if (G.mode !== 'dig') show($('puzzle'), false);
  body.classList.toggle('solving', !$('puzzle').hidden);
}

// On an upright phone the thumbs own the bottom edge, so tips and subtitles join the top edge.
const upright = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
function fitPads() {
  const hgt = $('pads').offsetHeight; if (hgt) $('hud').style.setProperty('--padh', hgt + 'px');
  const up = upright.matches && !(innerHeight <= 520 && innerWidth >= innerHeight) && input?.device === 'touch' && !G.cardOpen && !TRAILER && !['desk', 'tunnel'].includes(body.dataset.view);
  const to = $(up ? 'topbar' : 'low'); if ($('subs').parentNode !== to) { if (up) to.append($('subs'), $('tip')); else to.prepend($('tip'), $('subs')); }
}

// ---------------------------------------------------------------- feedback
function toast(msg, kind = '', sub) {
  if (TRAILER) return;
  const t = h('div.toast' + (kind ? '.' + kind : ''), h('b', msg), sub ? [].concat(sub).map(s => h('span', s)) : null); $('toasts').append(t);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => t.classList.add('out'), sub ? 6000 : 2800); setTimeout(() => t.remove(), sub ? 6600 : 3400);
}
let bannerT, tipT;
function banner(k, t, s = '', dur = T.bannerS) { text($('bkicker'), k); text($('btitle'), t); text($('bsub'), s); const b = $('banner'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), dur * 1000); }
const taught = new Set();
function tip(id, msg, dur = 6) { if (TRAILER || !prefs.tips || (id && taught.has(id))) return; if (id) taught.add(id); text($('tip'), msg); $('tip').classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => $('tip').classList.remove('on'), dur * 1000); }
const keyFor = a => (input.device === 'touch' ? 'tap' : keyName(prefs.keys[a][0]));
const sfx = (n, o) => sound?.play(n, o);

function card({ kicker = '', title, stars = -1, body: msg = '', stats = [], buttons, kind = '' }) {
  G.cardOpen = true; G.cardKind = kind; const c = $('card'); c.dataset.kind = kind;
  text($('ckicker'), kicker); text($('ctitle'), title); text($('ctext'), msg); show($('ctext'), !!msg);
  text($('cstars'), stars < 0 ? '' : '★'.repeat(stars) + '☆'.repeat(3 - stars)); $('cstars').setAttribute('aria-label', stars < 0 ? '' : `${stars} of 3 stars`);
  $('cstats').replaceChildren(...stats.flatMap(([k, v]) => [h('dt', k), h('dd', v)]));
  c.dataset.stars = String(stars); c.dataset.score = String(G.m && kind === 'won' ? G.m.score : G.run?.score || 0);
  $('cbtns').replaceChildren(...buttons.map(([label, fn, id], i) => btn(h('b', label), () => { sfx('click'); closeCard(); fn(); }, i ? '' : 'primary', { id })));
  G.cardAt = performance.now(); syncUi();
  if (input.device !== 'touch') $('cbtns').firstChild?.focus({ preventScroll: true });
}
function closeCard() { G.cardOpen = false; $('card').dataset.kind = ''; syncUi(); }

// ---------------------------------------------------------------- loading stages
async function stage(fn, label) {
  const tok = ++G.token; G.busy = true; body.dataset.loading = '1'; syncUi();
  $('fade').classList.add('on'); text($('fade'), label || '');
  await new Promise(r => setTimeout(r, QUICK || TRAILER ? 0 : 220));
  if (tok !== G.token) return false;
  try { await fn(() => tok === G.token); }
  catch (e) { console.error(e); if (tok === G.token) { G.busy = false; fail('This scene failed to load. Check your connection and try again.'); } return false; }
  if (tok !== G.token) return false;
  G.busy = false; delete body.dataset.loading; $('fade').classList.remove('on'); acc = 0; gov?.reset(); syncUi(); return true;
}
// ---------------------------------------------------------------- voices
const cuesOf = ch => (ch.cues ||= new Map(chapterCues(ch).map(c => [c.id, c])));
const cue = (ch, id) => cuesOf(ch).get(String(id));
const voiced = () => !!voice && voice.on && !!sound.ctx;
const listening = () => prefs.listen && voiced();
const canHear = () => voiced() && !!G.ch && voice.has(G.ch.id);
function say(ch, ids, o) { return voice ? voice.play(ch.id, [].concat(ids).map(i => cue(ch, i)).filter(Boolean), o) : false; }
function bark(ev, force = false, who, delay) {
  if (!voice || !prefs.barks || (!force && Math.random() > T.barkChance)) return;
  voice.bark(barkFor(who ?? (G.ch ? heroVoice(G.ch.pov) : ''), ev), force, delay);
}
let subT = 0;
function subtitle(c) {
  const el = $('subs');
  if (!c || !prefs.subs) { el.classList.remove('on'); return; }
  text(el.firstChild, c.who === 'narr' ? '' : speaker(c.who)); text(el.lastChild, c.text); el.classList.add('on'); subT = 0;
}
function markLine(i) {
  const rows = [...$('ttext').children];
  rows.forEach((r, k) => { r.classList.toggle('now', k === i); r.classList.toggle('said', i >= 0 && k < i); });
  $('ttext').classList.toggle('live', i >= 0); $('talk').classList.toggle('hush', i >= 0 && !prefs.subs && !G.peek);
  const r = rows[i], b = $('tbody');
  if (r && b.scrollHeight > b.clientHeight) b.scrollTo({ top: Math.max(0, r.offsetTop - 12), behavior: prefs.motion > 0.3 ? 'smooth' : 'auto' });
}
function wireVoice() {
  voice.onLine = (c, r, i) => {
    const d = body.dataset; d.voice = c.who; d.heard = String(voice.played);
    const cur = voice.cur, line = W && c.who !== 'narr' && !c.via ? W.spoken(r.key, c, () => (voice.cur === cur ? voice.time : -1)) : null;
    if (r.o.kind === 'talk') {
      const k = r.o.from + i, name = c.who === 'narr' ? '' : speaker(c.who);
      markLine(k); text($('twho'), name || 'Narrator'); G.ex?.speak(c.via ? '' : name, line);
    } else if (r.o.kind === 'notes') { for (const li of $('tnotes').lastChild.children) li.classList.toggle('now', li.dataset.cue === c.id); }
    else if (r.o.kind === 'journal') { for (const a of $('jbody').querySelectorAll('[data-cue]')) a.classList.toggle('now', a.dataset.cue === c.id); }
    else if (c.kind === 'bark') { subtitle(c); if (line && G.ch && c.who === heroVoice(G.ch.pov)) (G.view?.me || G.view?.man)?.say?.(line); }
  };
  voice.onEnd = (r, done) => {
    delete body.dataset.voice;
    if (r.o.kind === 'talk') { markLine(-1); if (G.ex) { G.ex.speak(done ? '' : undefined); } if (!done) G.cut = r.o.from + Math.max(0, r.i); }
    for (const a of document.querySelectorAll('[data-cue].now')) a.classList.remove('now');
    if ($('subs').classList.contains('on')) subT = T.subHoldS;
  };
}
function speakStep(from = 0) {
  const s = curStep(), ch = G.ch; G.listenT = 0;
  if (!canHear()) { voice?.stop(); G.ex?.speak(undefined); return false; }
  const then = () => { if (G.mode === 'talk' && curStep() === s) G.listenT = T.listenPauseS; };
  if (s.t === 'q') return say(ch, s.i, { kind: 'ask', delay: T.voiceLeadS });
  const L = linesOf(s);
  const ok = say(ch, L.map((_, k) => `${s.i}.${k}`).slice(from), { kind: 'talk', from, delay: from ? 0.05 : T.voiceLeadS, then, fail: () => { syncListen(); G.cut = -1; G.listenT = T.listenPauseS * 4; } });
  G.cut = -1;
  if (ok) { G.ex?.speak(''); $('talk').classList.toggle('hush', !prefs.subs && !G.peek); }
  return ok;
}
function setListen(on) {
  prefs.listen = on; savePrefs(); syncListen();
  if (on && G.mode === 'talk' && !voice?.busy && !(G.cut >= 0)) G.listenT = 0.4;
  if (on && G.mode === 'done' && G.cardKind === 'chapter') G.listenT = T.listenChapterS;
  if (on && !canHear() && G.mode === 'explore') G.ex?.guide();
  else if (on && G.mode === 'explore' && G.ex && !voice?.busy) G.ex.guide();
}
function syncListen() {
  for (const id of ['listen', 'tlisten']) { $(id).classList.toggle('on', prefs.listen); $(id).setAttribute('aria-pressed', String(prefs.listen)); }
  $('listenbox').checked = prefs.listen; show($('treplay'), canHear());
}

function teardown() {
  voice?.stop(); subtitle(null);
  G.view?.destroy(); G.ex?.destroy(); G.view = G.ex = G.m = null; G.cardOpen = false; clearPeers(); W.clearDyn(); W.fov = 0; W.fovAdd = 0;
  $('toasts').replaceChildren(); $('tip').classList.remove('on');
}
function fail(msg) { text($('errmsg'), msg); show($('error'), true); show($('loading'), false); body.dataset.screen = 'error'; G.screen = 'error'; $('reload').onclick = () => location.reload(); }

// ---------------------------------------------------------------- title
const TITLE_SET = { set: 'gorge', v: { gold: true }, era: 90, seed: 4242 };
async function toTitle() {
  link.stop(); G.follow = 0; G.single = false;
  progress.menu(); if (!AUTO) save = progress.data;
  const ok = await stage(async () => { teardown(); G.ch = null; setMode('title'); await pendingTier(); await W.setStage(TITLE_SET); G.titleT = 0; titleCam(0); W.render(0); });
  if (!ok) return;
  sound.setMood('title'); sound.setAmb('river'); refreshTitle(); setScreen('title');
}
function titleCam(dt) {
  G.titleT += dt * (0.3 + prefs.motion * 0.7); const t = G.titleT * 0.05;
  W.cut = true; const wide = W.cam.aspect > 1;
  W.place(new X.THREE.Vector3(6 + Math.sin(t) * 1.5, 2.6 + Math.sin(t * 0.7) * 0.4, 14 - (Math.sin(t * 0.5) * 0.5 + 0.5) * 8), new X.THREE.Vector3(wide ? -7 : 0, wide ? 5 : 1, -24), dt); W.R.focus.set(2, 0, 0);
}
function refreshTitle() {
  if (!AUTO && G.mode === 'title') save = progress.data;
  const c = CHAPTERS[save.ch] || CHAPTERS[0], going = save.ch > 0 || save.st > 0 || Save.cleared(save) > 0;
  body.dataset.saved = `${save.ch}:${save.st}`;
  text($('play').firstChild, going ? 'Continue' : 'Begin'); text($('play').lastChild, going ? `${chapterLabel(c)} · ${c.title}${save.st > 0 && c.steps[save.st] ? ` · p. ${c.steps[save.st].page}` : ''}` : 'Shanghai, 28 November 1941');
  text($('record'), going || save.dig ? Save.describe(save) : `${CHAPTERS.length - 2} chapters · ${MISSIONS.length} operations · ${NOTE_COUNT} notes`);
}

// ---------------------------------------------------------------- campaign
const MOOD = ch => (ch.scenes[0].set === 'cemetery' || [96, 101].includes(ch.id) ? 'sorrow' : ch.id === 102 ? 'gold' : ch.pov === 'goto' || ch.pov === 'yamamoto' || ch.pov === 'radio' ? 'east' : ch.era === 90 ? 'modern' : ch.pov === 'lawrence' || ch.pov === 'comstock' ? 'noir' : 'war');

function startChapter(id, step = 0) {
  closeDialogs(); G.single = false;
  const ch = CHAPTERS[clamp(id, 0, CHAPTERS.length - 1)];
  G.ch = ch; G.step = clamp(step, 0, ch.steps.length - 1); G.run = Save.resumeRun(marks, ch.id, G.step);
  progress.hold(); keepPlace(G.step);
  body.dataset.runs = String(+(body.dataset.runs || 0) + 1);
  if (voice?.on) { voice.load(ch.id); voice.load('barks'); }
  setScreen('play'); goOnline(); sfx('chapter');
  return enterScene(true);
}
const curStep = () => G.ch.steps[G.step];
async function enterScene(first) {
  const ch = G.ch, sc = ch.scenes[curStep().scene];
  const ok = await stage(async live => {
    teardown(); setMode('explore'); await pendingTier();
    await W.setStage({ set: sc.set, v: sc.v, era: ch.era, seed: sc.seed }); if (!live()) return;
    G.ex = new X.Explore(W, ch, sc, save, sound); G.ex.onNotes = collect; G.ex.focus(curStep().station);
    if (G.step > sc.first) G.ex.placeNear();
    W.snapCam(G.ex.p.x, G.ex.p.z, G.ex.p.yaw, true); G.ex.camera(0.016);
    await Promise.race([Promise.all([...W.actors].map(a => a.loaded)), new Promise(r => setTimeout(r, 4000))]);
    G.reveal = first && !QUICK && !TRAILER && prefs.motion > 0.3 ? T.revealS : 0;
  }, sc.title);
  if (!ok) return;
  hudChapter(); sound.setMood(MOOD(ch)); sound.setAmb(W.set.amb, W.set.weather === 'rain');
  if (TRAILER) { /* the director adds its own titles */ } else if (first) banner(`${chapterLabel(ch)} · ${POV[ch.pov].name}`, ch.title, `${ch.date} · ${sc.title}`); else banner(ch.title, sc.title, ch.date, 2.4);
  tip('move', input.device === 'touch' ? 'Drag on the left to walk and on the right to look. Head for the gold marker.' : `Walk with WASD and drag to look around. Follow the gold marker, or press ${keyFor('guide')} to be led there.`, 8);
  objective();
  const lead = () => { if ((prefs.autoGuide || prefs.listen) && G.ch === ch && G.mode === 'explore' && G.ex && !G.ex.moved) G.ex.guide(); };
  if (first && voiced()) say(ch, 'title', { kind: 'title', delay: 0.5, then: lead, fail: lead });
  else if (prefs.autoGuide || listening()) G.ex.guide();
  if (first && CHAPTERS[ch.id + 1] && voiced()) setTimeout(() => { if (G.ch === ch) voice.load(ch.id + 1); }, 15000);
  hud(0);
}
function hudChapter() {
  const ch = G.ch, sc = ch.scenes[curStep()?.scene ?? 0];
  text($('kicker'), `${chapterLabel(ch)} · ${POV[ch.pov].name}`); $('kicker').style.color = POV[ch.pov].color; text($('chtitle'), ch.title); text($('where'), `${sc.title} · ${ch.date}`);
}
function objective() {
  const s = curStep(); if (!s || !G.ex) return; const st = G.ex.cur?.st;
  text($('objective'), s.t === 'm' ? `${MODES[s.mode].icon} ${s.goal}` : st?.who ? `Meet ${st.who}` : `Investigate: ${s.title || 'a question'}`);
  text($('objsub'), `${G.step + 1} / ${G.ch.steps.length}`); $('objbar').style.width = (G.step / G.ch.steps.length * 100) + '%';
}
function collect(list) {
  let d = save; for (const n of list) d = Save.addNote(d, n.id); if (d === save) return;
  commit(d); G.run.notes += list.length; G.run.score += list.length * T.ptsNote; keepTally(); sfx('note');
  // a note picked up on the way is read aloud, unless the chapter is still being announced
  if (voiced() && G.mode === 'explore' && voice.run?.o.kind !== 'title') voice.queue(G.ch.id, list.slice(0, 3).map(n => cue(G.ch, 'n' + n.id)), { kind: 'found' });
  toast(list.length > 1 ? `${list.length} notes recovered` : 'Note recovered', 'note', list.slice(0, 3).map(n => n.text).concat(list.length > 3 ? [`and ${list.length - 3} more in the journal`] : []));
}

// ---------------------------------------------------------------- reading
function interact() {
  const s = curStep(); if (!s || G.mode !== 'explore') return;
  G.reveal = 0; $('banner').classList.remove('on');
  if (G.ex.dist > T.reachM + 1) G.ex.placeNear();
  if (s.t === 'm') return brief(s);
  G.ex.talkCam(true); setMode('talk'); sfx('open'); showStep();
}
function showStep() {
  const s = curStep(), st = G.ch.scenes[s.scene].stations[s.station];
  text($('twho'), st.who || POV[G.ch.pov].name); text($('tpage'), `p. ${s.page}`);
  const ch = $('tchoices'); ch.replaceChildren(); $('tnext').disabled = false; G.typing = null;
  const notes = $('tnotes'); show(notes, false); notes.open = false;
  voice?.stop(); G.listenT = 0; G.cut = -1; G.peek = false; markLine(-1); syncListen();
  if (s.t === 'b') {
    const L = linesOf(s);
    text($('ttitle'), s.title); G.full = s.text;
    $('ttext').replaceChildren(...L.map(([who, , line], k) => h(who ? 'span.ln.say' : 'span.ln', { 'data-who': who || 'narr', onclick: () => { if (!finishTyping() && canHear()) speakStep(k); } }, who ? h('b', speaker(who)) : null, h('span', line))));
    G.ex?.gather(L.map(l => l[0] && !heardFrom(s.page, l[0]) && speaker(l[0])));
    if (speakStep()) text($('twho'), L[0][0] ? speaker(L[0][0]) : 'Narrator');
    else if (prefs.typewriter && !AUTO && !TRAILER) { G.typing = 0; typeTo(0); }
    if (s.notes.length) { show(notes, true); text(notes.firstChild, `${s.notes.length} marginal ${s.notes.length > 1 ? 'notes' : 'note'}`); notes.lastChild.replaceChildren(...s.notes.map(n => h('li', { 'data-cue': 'n' + n.id, onclick: () => { if (canHear()) say(G.ch, 'n' + n.id, { kind: 'notes' }); } }, n.text))); }
    if (!G.seen?.has(s)) { (G.seen ||= new WeakSet()).add(s); G.run.score += T.ptsBeat; }
  } else {
    text($('ttitle'), 'A question'); text($('ttext'), s.q); G.full = s.q; $('tnext').disabled = true; speakStep();
    const order = rng(s.page * 31 + s.i).shuffle([0, 1, 2]); let tries = 0;
    order.forEach((k, i) => ch.append(btn([h('kbd', i + 1), s.a[k]], e => {
      const b = e.currentTarget; if (!$('tnext').disabled) return;
      if (k === 0) { b.classList.add('right'); sfx('good'); if (!tries) { G.run.score += T.ptsQuiz; G.run.quiz++; } $('tnext').disabled = false; for (const o of ch.children) o.disabled = o !== b; if (voiced()) voice.bark(barkFor('narr', 'right'), true); G.listenT = T.listenPauseS * 2.5; }
      else { tries++; b.classList.add('wrong'); b.disabled = true; sfx('bad'); if (voiced()) voice.bark(barkFor('narr', 'wrong'), true); }
    }, 'opt')));
  }
  const inSt = st.steps.filter(x => x.t !== 'm'); text($('tdots'), inSt.map(x => (x === s ? '◆' : x.i < s.i ? '◇' : '·')).join(' '));
  const prev = G.ch.steps[G.step - 1]; show($('tback'), !!prev && prev.t === 'b' && prev.scene === s.scene);
  const nx = G.ch.steps[G.step + 1]; text($('tnext'), !nx ? 'Finish' : nx.t === 'm' ? 'Onward' : 'Continue');
  $('tbody').scrollTop = 0; $('talk').dataset.step = G.step;
}
// reveal the first n characters across the lines of a passage; returns whether all are shown
function typeTo(n) {
  let left = n;
  for (const r of $('ttext').children) {
    const t = r.lastChild, full = t.full ??= t.textContent, k = clamp(left, 0, full.length); left -= full.length;
    r.hidden = k === 0 && r !== $('ttext').firstChild; text(t, k < full.length ? full.slice(0, k) : full);
  }
  return left >= 0;
}
function finishTyping() { if (G.typing != null) { G.typing = null; typeTo(Infinity); return true; } return false; }
function next() {
  if (G.mode !== 'talk' || G.busy) return;
  if (finishTyping()) return; if ($('tnext').disabled) return sfx('deny');
  sfx('page'); advance();
}
function back() { if (G.mode === 'talk' && !$('tback').hidden) { G.step--; $('hud').dataset.step = G.step; sfx('page'); showStep(); } }
function advance() {
  const was = curStep(); G.step++;
  if (G.step >= G.ch.steps.length) return endChapter();
  const s = curStep(); keepPlace(G.step);
  if (!G.ex || s.scene !== was.scene) return enterScene(false);
  G.ex.focus(s.station); objective();
  $('hud').dataset.step = G.step;
  if (s.station === was.station && G.mode === 'talk') { if (s.t === 'm') { leaveTalk(); return brief(s); } return showStep(); }
  leaveTalk(); if (prefs.autoGuide || listening()) G.ex.guide(); hud(0);
}
function leaveTalk() { if (G.mode === 'talk') { voice?.stop(); G.listenT = 0; G.ex?.talkCam(false); setMode('explore'); } }

function endChapter() {
  const ch = G.ch, r = G.run, nx = CHAPTERS[ch.id + 1];
  const stars = Save.runStars(r);
  if (!r.banked) bankChapter(ch, r);
  r.score += T.ptsChapter; leaveTalk(); setMode('done'); sfx('win');
  link.send([[N.OP.INTEL, 0]]); G.intel = Math.min(5, G.intel + 1); hud(0);
  const last = ch.id === 102;
  if (last && voiced()) voice.bark(barkFor('narr', 'end'), true);
  G.listenT = !last && nx ? T.listenChapterS : 0;
  card({ kind: 'chapter', kicker: last ? 'The end' : `${chapterLabel(ch)} complete`, title: last ? 'A river of gold' : ch.title, stars,
    body: last ? 'You have followed the Waterhouses, the Shaftoes and Goto Dengo from Shanghai in 1941 to the river below Golgotha. The appendix on Solitaire is open if you want one more cipher.' : nx ? `Next · ${chapterLabel(nx)}: ${nx.title}. ${POV[nx.pov].name}, ${nx.place}.` : 'Every page has been turned.',
    stats: [['Score', fmt(r.score)], ['Operations', String(r.stars.length)], ['Notes found', `${r.notes} / ${ch.notes}`], ['Book', `${Save.cleared(save)} / ${CHAPTERS.length}`]],
    buttons: [nx ? [last ? 'Open the appendix' : 'Next chapter', () => startChapter(nx.id, marks[nx.id]?.st || 0), 'cnext'] : null, ['Chapters', () => { G.cardOpen = true; syncUi(); openChapters(); }, 'cchapters'], ['Title screen', toTitle, 'cquit']].filter(Boolean) });
}

// ---------------------------------------------------------------- missions
function brief(d) {
  G.def = d; G.attempt = 0; const M = MODES[d.mode];
  let probe; try { probe = createMission(d, { easy: prefs.diff === 'story' }); } catch (e) { console.error(e); return afterMission(d, null); }
  setMode('brief');
  card({ kind: 'brief', kicker: `${M.icon} ${M.name}`, title: probe.title, body: `${d.goal}. ${probe.help}`, buttons: [['Begin', () => startMission(d), 'cgo'], ['Skip', () => afterMission(d, null), 'cskip']] });
  say(CHAPTERS[d.ch], d.i, { kind: 'goal', delay: T.voiceLeadS });
}
async function startMission(d) {
  const ch = CHAPTERS[d.ch], sc = ch.scenes[d.scene]; G.def = d; voice?.stop();
  const o = { easy: prefs.diff === 'story', attempt: G.attempt, short: QUICK, autoGap: QUICK ? 0.05 : 0.3 };
  const hero = heroLook(ch.pov, ch.id);
  const keep = G.ex && !isArena(d) && d.mode !== 'drive' && d.mode !== 'tunnel';
  const build = async live => {
    if (keep) { G.view?.destroy(); G.view = null; if (G.ex.beacon) G.ex.beacon.visible = false; } else { teardown(); await pendingTier(); }
    let m;
    if (isArena(d)) { const a = arenaFor(d, sc, ch.era); const set = await W.setStage(a); if (!live()) return; m = createMission(d, { ...o, set, over: a.over }); G.m = m; G.view = new X.ArenaView(W, m, hero, sound, ch.era); G.view.onHurt = rumble; }
    else {
      m = G.m = createMission(d, o);
      if (m.view === 'drive') { G.view = new X.DriveView(W, m, hero, sound); await G.view.init(ch.era); G.view.onHurt = rumble; }
      else if (m.view === 'tunnel') { G.view = new X.TunnelView(W, $('dbody'), m); await G.view.init(); }
      else { if (!W.set) await W.setStage({ set: sc.set, v: sc.v, era: ch.era, seed: sc.seed }); G.view = new Desk($('dbody'), m); deskCam(0); }
    }
    if (G.view && m.view !== 'desk') await Promise.race([Promise.all([...W.actors].map(a => a.loaded)), new Promise(r => setTimeout(r, 3000))]);
  };
  G.endT = 0; G.cardOpen = false; lag = 1;
  if (keep) { G.m = null; try { await build(() => true); } catch (e) { console.error(e); G.view = G.m = null; toast('That operation could not start', 'warn'); return afterMission(d, null); } } else { setMode('loading'); if (!(await stage(build, d.goal))) return; }
  const m = G.m; setMode('mission'); if (G.ch && !G.single) hudChapter();
  const M = MODES[d.mode];
  text($('dkicker'), `${M.icon} ${M.name} · ${d.goal}`); text($('dtitle'), m.title); text($('dhelp'), m.help); $('desk').dataset.ui = m.ui || m.view; $('desk').dataset.era = ch.era;
  show($('dhint'), !!m.solve); show($('dshare'), false); $('dbody').scrollTop = 0;
  if (m.view === 'desk' || m.view === 'tunnel') { sound.setMood('think'); G.view.frame(0); for (const e of m.events.splice(0)) deskEvent(e); }
  else {
    if (G.single) { text($('kicker'), `${M.icon} ${M.name}`); $('kicker').style.color = ''; text($('chtitle'), m.title); text($('where'), `${chapterLabel(ch)} · ${ch.title}`); }
    if (W.set) sound.setAmb(W.set.amb, W.set.weather === 'rain');
    sound.setMood(m.view === 'drive' ? (m.C.obs.length || m.C.strikes ? 'drive' : 'tense') : m.armed ? 'action' : m.hunt ? 'think' : 'tense');
    if (!TRAILER) { banner(M.name, m.title, m.help, T.briefBannerS); tip('', controlsFor(m), 9); }
  }
  if (!quiet(m)) bark('start', false, heroVoice(ch.pov), m.view === 'desk' || m.view === 'tunnel' ? undefined : T.briefBannerS);
  hud(0);
}
// no chatter over puzzles that are played by ear
const quiet = m => ['rhythm', 'morse', 'safe', 'gauge'].includes(m.ui);
function controlsFor(m) {
  const t = input.device === 'touch', k = keyFor;
  if (m.view === 'drive') return t ? `Steer with the stick.${m.C.dive ? ` Hold ${m.C.dive}.` : m.C.air ? '' : ' Hold Boost for speed.'}` : `${m.C.air ? 'Steer and climb with WASD.' : 'A and D steer, W boosts, S brakes.'}${m.C.dive ? ` Hold ${k('use')} or F: ${m.C.dive}.` : ''}`;
  if (m.melee) return t ? 'Strike, roll away from glowing attackers, and use Throw.' : `Click or ${k('fire')} to strike · ${k('roll')} to roll · ${k('alt')} for a judo throw`;
  if (m.armed) return t ? `Hold Fire to shoot the nearest enemy in view. Drag from Fire to aim.${G.intel ? ' Second wind spends intel.' : ''}` : `Click or hold ${k('fire')} to fire · ${k('roll')} roll · ${k('alt')} grenade · ${k('reload')} reload · ${k('use')} second wind (${G.intel} intel)`;
  if (m.S.sneak) return t ? 'Hold Sneak near guards.' : `Hold ${k('sneak')} to sneak · ${k('use')} to act`;
  return t ? 'Walk up to a find and hold Use.' : `Hold ${k('use')} to act · ${k('sprint')} to sprint`;
}
function rumble() {
  if (prefs.rumble && input.device === 'touch') navigator.vibrate?.(60);
  if (W.R.q.lite && prefs.flash > 0) { const f = $('hurtfx'); f.style.transition = 'none'; f.style.opacity = 0.6 * prefs.flash; void f.offsetWidth; f.style.transition = ''; f.style.opacity = 0; }
}
function deskCam(dt) {
  G.deskT = (G.deskT || 0) + dt; const S = W.set; if (!S) return;
  if (G.ex) { G.ex.update(dt, {}, true); const p = G.ex.p; W.orbit.yaw += dt * 0.03; W.follow({ x: p.x, z: p.z, y: G.ex.y(p.x, p.z), yaw: p.yaw, speed: 0 }, dt); return; }
  const a = G.deskT * 0.04, sp = S.spawn; W.cut = true; W.orbit.yaw = sp.yaw + Math.sin(a) * 0.6; W.follow({ x: sp.x, z: sp.z, yaw: 0, speed: 0 }, 0.016);
}
const DESK_SFX = { good: 'good', bad: 'bad', deny: 'deny', click: 'click', tick: 'tick', card: 'card', dit: 'dit', dah: 'dah', hint: 'hint', lay: 'lay', dig: 'dig', flood: 'flood', swim: 'swim', ping: 'ping', blast: 'blast', miss: 'deny', slip: 'bad', round: 'collect', stage: 'collect' };
function deskEvent(e) {
  G.view?.event?.(e);
  if (e.type === 'morse') { if (!G.m.send) sound.morse(e.code); }
  else if (e.type === 'note') sound.note(e.voice, e.midi, e.voice === 'morse' ? (e.lane ? 0.25 : 0.08) : 0.35);
  else if (e.type === 'dial') sfx('dial', { n: e.k, gap: 0.03 });
  else if (DESK_SFX[e.type]) sfx(DESK_SFX[e.type], e.type === 'blast' ? { vol: 0.4 } : {});
  if (e.type === 'stage') text($('dhelp'), G.m.help);
  if (e.type === 'bad' && !quiet(G.m)) bark('bad');
}
function useHint() {
  const m = G.m; if (!m || m.over) return;
  if (G.intel > 0) { G.intel--; m.hint(); m.hints--; toast('Intel spent on a free hint', 'intel'); } else m.hint();
}
// A win is saved the moment it happens, so closing the page before pressing Continue loses nothing.
function bankWin(d, m) {
  if (m.banked || G.single || !G.ch || TRAILER) return; m.banked = true;
  const run = { ...G.run, stars: [...G.run.stars, m.stars], score: G.run.score + m.score };
  if (d.i + 1 < G.ch.steps.length) keepPlace(d.i + 1, run); else { bankChapter(G.ch, run); G.run.banked = true; }
}
function endMission() {
  const m = G.m, d = G.def;
  bark(m.status === 'won' ? 'win' : 'lose', true, heroVoice(CHAPTERS[d.ch].pov));
  if (m.status === 'won') {
    body.dataset.wins = String(+(body.dataset.wins || 0) + 1); body.dataset.won = `${body.dataset.won || ''} ${m.view}`.trim().slice(-200);
    sfx('win'); link.emit(1, d.mid, 0); link.send([[N.OP.INTEL, 0]]);
    card({ kind: 'won', kicker: 'Operation complete', title: m.title, stars: m.stars, body: d.goal + '.', stats: [['Score', fmt(m.score)], ['Time', `${Math.floor(m.t / 60)}:${String(Math.floor(m.t % 60)).padStart(2, '0')}`], ...(m.view === 'arena' && m.armed ? [['Enemies overcome', String(m.kills)]] : [['Mistakes', String(m.mistakes)]])],
      buttons: G.single ? [['Operations', () => leaveSingle(true), 'cnext'], ['Play again', () => startMission(d), 'cagain']] : [['Continue', () => afterMission(d, m), 'cnext']] });
  } else {
    sfx('lose'); G.attempt++;
    card({ kind: 'lost', kicker: 'Operation failed', title: m.title, body: m.reason + (G.attempt >= 2 && prefs.diff !== 'story' ? ' Try Story difficulty in Settings for a gentler run, or skip ahead.' : ''),
      buttons: [['Try again', () => startMission(d), 'cretry'], [G.single ? 'Leave' : 'Skip ahead', () => (G.single ? leaveSingle(true) : afterMission(d, null)), 'cskip']] });
  }
}
function afterMission(d, m) {
  if (G.single) return leaveSingle(true);
  voice?.stop();
  G.run.stars.push(m ? m.stars : 0); if (m) G.run.score += m.score;
  G.view?.destroy(); G.view = G.m = null; G.step = d.i;
  if (G.ex) { setMode('explore'); sound.setMood(MOOD(G.ch)); W.reframe(); if (G.ex.beacon) G.ex.beacon.visible = true; }
  advance();
}
function playSingle(d) { closeDialogs(); if (voice?.on) voice.load('barks'); G.follow = 0; G.single = true; G.ch = CHAPTERS[d.ch]; G.step = d.i; G.run = { score: 0, stars: [], notes: 0 }; G.def = d; G.attempt = 0; progress.hold(); setScreen('play'); goOnline(); startMission(d); }
async function leaveSingle(list) { await toTitle(); if (list) openOps(); }

// ---------------------------------------------------------------- the dig
async function startDig() {
  closeDialogs(); teardown(); G.single = false; G.ch = null; setMode('loading'); if (voice?.on) voice.load('barks'); setScreen('play'); goOnline(); body.dataset.runs = String(+(body.dataset.runs || 0) + 1);
  const ok = await stage(async live => {
    await pendingTier(); const set = await W.setStage(DIG_SET); if (!live()) return;
    link.me.w = N.WHERE.DIG; link.flush();
    G.m = new Dig({}, { set, easy: prefs.diff === 'story', src: link.live ? link.digSource() : new LocalDig() });
    G.view = new X.ArenaView(W, G.m, heroLook('randy', 97), sound, 90); G.view.onHurt = rumble;
    await Promise.race([G.view.me.loaded, new Promise(r => setTimeout(r, 3000))]);
  }, 'Golgotha Dig');
  if (!ok) return;
  setMode('dig'); progress.start(N.MODE); if (link.live && G.m.src instanceof LocalDig) digSource(true);
  text($('kicker'), 'Co-operative operation'); $('kicker').style.color = ''; text($('chtitle'), 'Golgotha Dig'); text($('where'), 'Below Mount Calvary, Luzon');
  hud(0); sound.setMood('action'); sound.setAmb('jungle'); if (!TRAILER) { banner('Co-operative operation', 'Golgotha Dig', G.m.help, 4.5); bark('dig.start', true, '', 4.5); }
  tip('', input.device === 'touch' ? 'Use the blue radio posts first. Hold Use to dig.' : `${keyFor('use')} to decode, dig and lift · Click or ${keyFor('fire')} to fire · ${keyFor('ping')} to signal your crew`, 9);
}
function digSource(live) { if (G.mode !== 'dig' || !G.m) return; if (live) { link.me.w = N.WHERE.DIG; link.flush(); } Object.assign(G.m, { src: live ? link.digSource() : new LocalDig(), round: -1, puzzle: null, foes: [], prev: null, rv: -1, ended: false }); G.view.event({ type: 'round' }); drawPuzzle(); }
function digEvent(e) {
  const say = { found: 'Cache located', opened: 'Gold uncovered', banked: e.mine ? 'You banked the gold' : 'Your crew banked gold', lost: 'Rivals carried off a cache', rivals: 'Rival surveyors are moving on a cache!', downed: 'You were driven back to camp', taken: e.mine ? 'Carry the gold to the green drop' : '' }[e.type];
  if (say) toast(say, ['lost', 'rivals', 'downed'].includes(e.type) ? 'warn' : 'gold');
  if (['found', 'opened', 'banked', 'lost', 'rivals', 'downed', 'taken'].includes(e.type)) bark('dig.' + e.type, e.type === 'rivals' || e.type === 'downed', '');
  if (e.type === 'result') bark(e.won ? 'dig.won' : 'dig.lostround', true, '');
  if (e.type === 'puzzle' || e.type === 'answered') drawPuzzle();
  if (e.type === 'round') drawPuzzle();
  if (e.type === 'round' && G.m.rounds) { progress.start(N.MODE); banner('New survey', 'Fresh intercepts', 'Another field of caches is waiting.'); }
  if (e.type === 'result') {
    G.m.puzzle = null; drawPuzzle();
    const d = Save.dug(save, e.score, e.won); save = d; if (!AUTO && !TRAILER) progress.finish(e.score > 0 && !G.m.easy ? Math.min(9_999_999, Math.round(e.score)) : null, d);
    banner(e.won ? 'The dig succeeded' : 'The dig failed', e.won ? `${fmt(e.score)} points` : `${e.banked} of ${N.R.goal} banked`, `Your score ${fmt(e.score)} · next survey in ${N.R.restMs / 1000} seconds`, 6);
  }
}
function drawPuzzle() {
  const z = G.m?.puzzle, el = $('puzzle'); show(el, !!z); body.classList.toggle('solving', !!z); if (!z) return;
  el.replaceChildren(h('div.lbl', `Intercept · shifted ${z.shift} letters`), h('div.mono.big', z.cipher), h('p', `Shift each letter back ${z.shift} places in the alphabet. ${z.cipher[0]} becomes ${z.word[0]}.`),
    h('div.opts', z.opts.map((o, i) => btn([h('kbd', i + 1), o || '—'], () => { G.m.answer(i); }, 'opt', { disabled: !o }))));
}

// ---------------------------------------------------------------- companions
function goOnline() { if (prefs.online && !TRAILER) link.start(); else link.stop(); netLabel(); }
function netLabel() {
  const n = link.peers.size + 1, s = link.status;
  text($('net'), !prefs.online ? 'Solo' : s === 'live' ? (n > 1 ? `Live · ${n} readers` : 'Live · waiting') : s === 'connecting' ? 'Connecting' : s === 'retrying' ? 'Reconnecting' : 'Offline');
  $('net').dataset.s = prefs.online ? s : 'solo';
}
const peerActors = new Map();
function clearPeers() { for (const v of peerActors.values()) { W.drop(v.a); v.tag.remove(); } peerActors.clear(); }
const sameScene = p => G.mode === 'dig' ? p.w === N.WHERE.DIG : !!G.ex && G.ch && p.c === G.ch.id && (p.w === N.WHERE.STORY) && G.ch.steps[p.s]?.scene === G.ex.sc.i;
function peersChanged() {
  netLabel(); drawCrew(); if ($('dlg-crew').open) drawCrewDialog();
  if (G.follow && link.live && !link.peers.has(G.follow)) { G.follow = 0; toast('Your companion left'); }
}
function whereIs(p) { return p.w === N.WHERE.DIG ? 'Golgotha Dig' : p.w === N.WHERE.MENU ? 'In the menus' : `${chapterLabel(CHAPTERS[p.c])}${p.w === N.WHERE.MISSION ? ' · in action' : ''}`; }
function drawCrew() {
  const el = $('crew'); let rows = [];
  if (G.mode === 'dig' && G.m?.src.w) rows = G.m.src.w.p.filter(r => r[3] === N.WHERE.DIG).map(r => [r[0] === G.m.src.seat ? 'You' : r[0] < 0 ? BOT_NAMES[-r[0] - 1] + ' (AI)' : link.peers.get(r[0])?.name || 'Partner', fmt(r[1]), r[0] === G.m.src.seat]);
  else rows = [...link.peers.values()].slice(0, 5).map(p => [p.name, whereIs(p), sameScene(p)]);
  const key = JSON.stringify(rows); if (el.dataset.k === key) return; el.dataset.k = key;
  el.replaceChildren(...rows.map(([a, b, on]) => h('li' + (on ? '.on' : ''), h('span', a), h('b', b))));
}
function travel(p) { closeDialogs(); if (G.screen === 'paused') resume(); if (p.w === N.WHERE.DIG) { if (G.mode !== 'dig') startDig(); } else if (p.w !== N.WHERE.MENU) startChapter(p.c, p.s); }
function drawCrewDialog() {
  const b = $('crewbody'), list = [...link.peers.values()];
  const key = JSON.stringify([link.live, prefs.online, G.intel, G.follow, list.map(p => [p.id, p.w, p.c])]); if (b.dataset.k === key) return; b.dataset.k = key;
  b.replaceChildren(h('p', !prefs.online ? 'You are reading alone. Turn on live companions from the title screen.' : !link.live ? 'Not connected. The story carries on offline.' : list.length ? 'Readers sharing this room with you.' : 'Nobody else is here yet. Others who open the book will appear.'),
    h('p.lbl', `Intel charges: ${G.intel}. Each pays for a free hint or a second wind in the field.`),
    ...list.map(p => h('div.peer', h('div', h('b', p.name), h('small', whereIs(p) + (p.w === N.WHERE.STORY || p.w === N.WHERE.MISSION ? ` · ${CHAPTERS[p.c].title}` : ''))),
      btn('Travel', () => travel(p), '', { disabled: p.w === N.WHERE.MENU }),
      btn(G.follow === p.id ? 'Unfollow' : 'Follow', () => { G.follow = G.follow === p.id ? 0 : p.id; if (G.follow) travel(p); else drawCrewDialog(); }, G.follow === p.id ? 'on' : '', { disabled: p.w === N.WHERE.MENU }))),
    ...(list.some(sameScene) && (G.mode === 'explore' || G.mode === 'dig') ? [btn('Signal your position', () => { closeDialogs(); const p = G.m?.p || G.ex?.p; if (p) signal(p); }, 'ghost', { id: 'csignal' })] : []),
    ...(list.length ? [btn('Salute the crew', () => { link.emit(2); toast('You saluted the crew'); closeDialogs(); }, 'ghost', { id: 'salute' })] : []));
}
function onPeerEvent(e, p) {
  if (!p) return;
  if (e.k === 1) { const d = MISSIONS[e.a]; if (!d) return; toast(`${p.name} completed an operation`, 'intel', d.goal); if (G.def === d && G.mode === 'mission' && G.m && !G.m.over && !G.single && (G.follow === p.id || G.ch?.id === p.c)) {
      G.helped = p.name; G.m.shared = true; if (G.follow === p.id) G.m.win(); else { toast('You can accept their result and move on', 'intel'); show($('dshare'), true); }
    } }
  if (e.k === 0 && sameScene(p) && !G.busy && W.set) { const x = e.a / 10, z = e.b / 10, b = W.beacon(x, z, 0xff60c0, { r: 1.5, h: 12 }); sfx('ping'); toast(`${p.name} signalled`); setTimeout(() => W.remove(b), 5000); }
  if (e.k === 2) toast(`${p.name} salutes you`);
}
function syncPeers(dt) {
  const L = link.me;
  if (G.mode === 'dig') Object.assign(L, { w: N.WHERE.DIG, x: G.m.p.x, z: G.m.p.z, yaw: G.m.p.yaw, f: (G.m.p.carry ? 1 : 0) | (G.m.p.digging > 0 ? 2 : 0) });
  else if (G.ch && G.screen === 'play') Object.assign(L, { w: G.mode === 'mission' || G.single ? N.WHERE.MISSION : N.WHERE.STORY, c: G.ch.id, s: Math.min(G.step, G.ch.steps.length - 1), x: G.ex?.p.x || 0, z: G.ex?.p.z || 0, yaw: G.ex?.p.yaw || 0, f: 0 });
  link.update(dt);
  for (const p of link.peers.values()) {
    let v = peerActors.get(p.id); const here = !G.busy && sameScene(p) && G.mode !== 'mission';
    if (!here) { if (v) { W.drop(v.a); v.tag.remove(); peerActors.delete(p.id); } continue; }
    if (!v) { const look = G.mode === 'dig' ? lookFor(['John Cantrell', 'Tom Howard', 'Beryl Hagen', 'Avi', 'Eberhard Föhr'][p.id % 5], 90) : { ...heroLook(G.ch.pov, G.ch.id) }; v = { a: W.actor(look, p.x, p.z, p.yaw), tag: h('div.tag.peer', { title: p.name }, h('i')) }; $('tags').append(v.tag); peerActors.set(p.id, v); }
    const a = v.a; a.x = p.x; a.z = p.z; a.y = W.h(p.x, p.z) + (W.set?.swim ? 1.4 : 0); a.yaw = p.yaw; a.speed = p.speed || 0; a.setRim(0x60c0ff, 1.2);
    a.digKit(!!(p.f & 2), !!(p.f & 1));
    placeTag(v.tag, a.x, a.y + 2.15, a.z);
  }
  for (const [id, v] of peerActors) if (!link.peers.has(id)) { W.drop(v.a); v.tag.remove(); peerActors.delete(id); }
  // following a companion through the book
  const f = G.follow && link.peers.get(G.follow);
  if (f && !G.busy && G.screen === 'play' && !G.single && ['explore', 'talk', 'brief', 'done'].includes(G.mode)) {
    if (f.w === N.WHERE.DIG) { closeCard(); startDig(); }
    else if (f.w !== N.WHERE.MENU && G.ch && (f.c !== G.ch.id || f.s > G.step)) {
      if ((G.followT = (G.followT || 0) + dt) > 1.2) { G.followT = 0; closeCard();
        if (f.c !== G.ch.id || G.mode === 'done') startChapter(f.c, f.s);
        else { const was = curStep(); G.step = Math.min(f.s, G.ch.steps.length - 1); keepPlace(G.step); if (G.mode === 'brief') setMode('explore'); if (!G.ex || curStep().scene !== was.scene) enterScene(false); else { voice?.stop(); G.ex.focus(curStep().station); G.ex.placeNear(); objective(); if (G.mode === 'talk') { if (curStep().t === 'm') leaveTalk(); else showStep(); } } } }
    }
  }
}
function signal(p) {
  if (performance.now() - (G.pingAt || 0) < T.pingGapS * 1000) return; G.pingAt = performance.now();
  const x = p.x + Math.sin(W.orbit.yaw) * 6, z = p.z + Math.cos(W.orbit.yaw) * 6; link.emit(0, x * 10, z * 10);
  const b = W.beacon(x, z, 0xff60c0, { r: 1.2, h: 8 }); sfx('ping'); setTimeout(() => W.remove(b), 4000);
}
const _p = {};
function placeTag(el, x, y, z) { W.project(x, y, z, _p); el.style.display = _p.on ? '' : 'none'; if (_p.on) el.style.transform = `translate(${_p.x | 0}px,${_p.y | 0}px) translate(-50%,-100%)`; }

// ---------------------------------------------------------------- HUD
function waypoint(x, y, z, label) {
  const el = $('waypoint'); text($('objdist'), x == null ? '' : label); if (x == null) return show(el, false); show(el, true);
  W.project(x, y, z, _p); let sx = _p.x, sy = _p.y; const w = W.W, hh = W.H, m = 40;
  if (_p.behind) { sx = w - sx; sy = hh - m; }
  const edge = _p.behind || sx < m || sx > w - m || sy < 90 || sy > hh - m;
  sx = clamp(sx, m + 20, w - m - 20); sy = clamp(sy, Math.min(w < hh ? 190 : 110, hh * 0.3), hh - Math.min(input.device === 'touch' ? 220 : 90, hh * 0.3));
  el.classList.toggle('edge', edge); el.style.transform = `translate(${sx | 0}px,${sy | 0}px)`;
}
function prompt(label, fill = 0) { const el = $('prompt'); show(el, !!label); if (!label) return; text($('ptext'), label); text($('pkey'), input.device === 'touch' ? '●' : input.device === 'pad' ? 'A' : keyFor('use')); $('pfill').style.width = fill * 100 + '%'; }
let lag = 1, shownScore = 0;
function meters(v, max, label, v2, l2, t2, cls = '') {
  const f = clamp(v / max, 0, 1); $('hpbar').style.width = f * 100 + '%'; lag = f > lag ? f : damp(lag, f, 2.5, G.dt || 1 / 60); $('hplag').style.width = lag * 100 + '%';
  text($('hpv'), Math.ceil(v)); text($('hplabel'), label); $('bl').classList.toggle('low', f < 0.3);
  show($('m2'), v2 != null); if (v2 != null) { text($('m2label'), l2); $('m2bar').style.width = clamp(v2, 0, 1) * 100 + '%'; text($('m2v'), t2 ?? ''); $('m2').className = 'meter ' + cls; }
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(dt) {
  const m = G.m, d = $('hud').dataset; G.dt = dt;
  const target = G.mode === 'dig' ? (m.src.w ? m.score : 0) : (G.run?.score || 0) + (m && G.mode === 'mission' ? Math.round(m.bonus) : 0);
  shownScore = Math.abs(target - shownScore) < 1 || target < shownScore ? target : Math.min(target, shownScore + (target - shownScore) * Math.min(1, dt * 8) + 0.5); text($('score'), fmt(Math.floor(shownScore)));
  d.ch = G.ch ? G.ch.id : ''; d.step = G.ch ? G.step : ''; d.steps = G.ch ? G.ch.steps.length : ''; d.score = Math.round(target); d.peers = link.peers.size; d.near = peerActors.size; d.intel = G.intel;
  let mouths = 0, lost = 0; for (const a of W.actors) { if (a.line && a.line.at() >= 0) mouths++; if (a.lost) lost++; }
  d.mouths = mouths; d.lost = lost; d.fov = Math.round(W.cam.fov);
  if (G.mode === 'explore' && G.ex) {
    const s = G.ex.cur, reach = G.ex.inReach, st = curStep();
    prompt(reach ? (st.t === 'm' ? `Begin: ${MODES[st.mode].name}` : s.st.who ? `Talk with ${s.st.who}` : 'Investigate') : '');
    show($('guide'), !reach && !G.ex.guided);
    if (s && !reach) waypoint(s.x, G.ex.y(s.x, s.z) + 2.9, s.z, `${Math.round(G.ex.dist)} m`); else waypoint(null);
    d.dist = Math.round(G.ex.dist);
  }
  if (!m || !(G.mode === 'mission' || G.mode === 'dig')) { for (const k of ['hp', 'prog', 'status', 'kind', 'banked']) delete d[k]; return; }
  if (G.mode === 'dig' && !m.src.w) return;
  const prog = clamp(m.progress, 0, 1); d.prog = prog.toFixed(2); d.status = m.status; d.kind = `${m.def.mode}:${m.def.kind}`;
  if (m.view === 'desk' || m.view === 'tunnel') { $('dbar').style.width = prog * 100 + '%'; $('dhint').classList.toggle('glow', m.wantsHint); text($('dhint'), G.intel > 0 ? `Hint · free (${G.intel})` : 'Hint · −50'); return; }
  $('objbar').style.width = prog * 100 + '%';
  if (m.view === 'drive') {
    text($('objective'), G.def.goal); text($('objsub'), `${Math.round(prog * 100)}%` + (m.total ? ` · ${m.got}${m.need ? ' / ' + m.need : ''} ${m.C.softName || 'markers'}` : ''));
    meters(m.hits, m.maxHits, 'Condition', m.C.lead ? m.meter : m.C.dive ? m.breath : m.C.air ? null : m.boost, m.C.lead ? 'Contact' : m.C.dive ? 'Breath' : 'Boost', m.C.lead ? (m.inside ? 'Holding' : 'Drifting!') : '', m.C.lead && !m.inside ? 'danger' : '');
    $('br').classList.add('words'); text($('ammo'), m.shark ? (m.shark.t < m.shark.warn ? 'Shark! Float still' : 'Stay still…') : m.strikes.length ? (m.C.dive ? 'Dive!' : 'Get clear!') : ''); text($('kit'), `${Math.round(m.v * 3.6)} km/h`); d.hp = m.hits; prompt(''); waypoint(null); return;
  }
  const p = m.p; d.hp = Math.ceil(p.hp);
  $('reticle').classList.toggle('hit', G.view.marker > 0);
  if (G.mode === 'dig') {
    const w = m.src.w; if (!w) return; const t = m.target, s = m.spot, banked = N.count(w, N.CS.BANKED);
    text($('objective'), w.ph === N.PH.PLAY ? (t ? { Drop: 'Carry the gold to the drop', Gold: 'Pick up the gold', Rivals: 'Drive off the rival surveyors', Cache: 'Dig up the cache', 'Radio post': 'Decode an intercept at a radio post' }[t.what] : 'Help your crew finish') : w.ph === N.PH.IDLE ? 'Setting out' : 'Next survey soon');
    text($('objsub'), `${banked} / ${N.R.goal} banked · ${clock(m.left)}`);
    meters(p.hp, T.hp, 'Health', w.rv.length ? (w.rv[1] - m.src.now) / N.R.rivalFuseMs : null, 'Rivals digging', w.rv.length ? clock(Math.max(0, (w.rv[1] - m.src.now) / 1000)) : '', 'danger');
    prompt(s && !m.puzzle && s.op !== N.OP.BANK ? s.verb : '', s?.op === N.OP.DIG ? w.c[s.a][1] / N.R.digNeed : 0);
    if (t) waypoint(t.x, W.h(t.x, t.z) + 3, t.z, `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m`); else waypoint(null);
    drawCrew(); d.banked = banked;
  } else {
    const S = m.S, live = m.live.length;
    text($('objective'), m.exit?.open && (m.need || S.waves) ? (S.waves ? S.goal : 'Reach the exit') : S.goal);
    text($('objsub'), [S.waves ? (m.wave < S.waves.length ? `Wave ${Math.max(1, m.wave + 1)} / ${S.waves.length} · ${live} left` : 'Area clear') : m.need ? `${m.done} / ${m.need}` : '', m.time ? clock(m.time) : ''].filter(Boolean).join(' · '));
    const sense = m.hunt && ['metal', 'sound', 'glow'].includes(S.sense);
    if (m.hunt) { if (m.mines.length) meters(p.hp, T.hp, 'Health', m.signal, 'Detector', m.signal > 0.6 ? 'Danger' : '', 'danger'); else { meters(m.done, m.need, 'Found', sense ? m.signal : null, S.sense === 'sound' ? 'Sound' : S.sense === 'glow' ? 'Glow' : 'Signal'); } }
    else if (S.sneak) meters(m.strikes, T.strikes + (m.easy ? 2 : 0), 'Chances', m.alert, 'Alert', m.alert > 0.25 ? 'Seen!' : 'Hidden', 'danger');
    else meters(p.hp, T.hp, 'Health', null);
    const it = m.near; prompt(it ? (S.verb || 'Use') + (S.decoys ? (S.prop === 'mcrate' ? ` · No. ${it.tag}` : it.decoy ? ' · flat red' : ' · tall green') : '') : '', p.use);
    const t = m.target, hiddenT = t && (t.hidden || S.decoys);
    if (t && !hiddenT && !it && S.sense !== 'gps' && S.sense !== 'sound') waypoint(t.x, G.view.y(t.x, t.z) + 3, t.z, `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m`); else waypoint(null);
    const comp = !!t && (S.sense === 'gps' || S.sense === 'sound' || (m.hunt && S.hidden && (m.idle > T.compassAfterS || m.easy)));
    show($('compass'), comp); if (comp) { const a = wrapAngle(Math.atan2(t.x - p.x, t.z - p.z) - W.orbit.yaw); $('needle').style.transform = `rotate(${-a}rad)`; text($('cdist'), `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m`); }
  }
  $('br').classList.toggle('words', !m.armed);
  text($('ammo'), !m.armed ? (m.S.decoys ? (m.S.prop === 'mcrate' ? 'Wanted: No. 27xx' : 'Take tall green, avoid flat red') : '') : m.melee ? '' : p.reload > 0 ? 'Reloading' : `${p.ammo} / ${m.mag}`);
  show($('kwind'), !!m.armed && G.mode === 'mission' && G.intel > 0); if (!$('kwind').hidden) text($('kwind'), `Second wind · ${G.intel}`);
  text($('kit'), m.S.decoys && m.S.prop === 'mcrate' ? stencilNear(m) : m.armed ? `${m.melee ? 'Throw' : 'Grenade'} ${p.nade > 0 ? Math.ceil(p.nade) + 's' : 'ready'}${G.intel && G.mode !== 'dig' && input.device !== 'touch' ? ` · Intel ${G.intel}` : ''}` : '');
}

// the number on the crate in front of the player, read out at the edge of the screen
function stencilNear(m) {
  let best = null, bd = T.stencilReadM;
  for (const i of m.active) { const dx = i.x - m.p.x, dz = i.z - m.p.z, d = Math.hypot(dx, dz) * (1 + Math.abs(wrapAngle(Math.atan2(dx, dz) - W.orbit.yaw)) * 0.6); if (d < bd) { bd = d; best = i; } }
  return best ? `Nearest crate: No. ${best.tag}` : 'Walk up to a crate to read it';
}

// ---------------------------------------------------------------- loop
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (G.screen === 'error') return;
  if (W.R.shaderErrors && W.R.tier !== 'min' && !pinned() && prefs.quality === 'auto' && !G.busy) { G.autoTier = 'min'; applyTier(); if (W.R.tier === 'min') W.R.shaderErrors = 0; } // this GPU refused a shader
  if (G.screen === 'play' && !G.busy && G.m?.view !== 'desk' && prefs.quality === 'auto' && !params.has('q')) { const r = gov.sample(dt); if (r === 'resize') { W.R.dyn = gov.dyn; resize(); } else if (r === 'lower') lowerTier(); }
  if (voice) {
    holdVoice();
    if (!(G.busy && G.screen === 'play')) voice.update(dt);
    if (subT > 0 && (subT -= dt) <= 0) subtitle(null);
  }
  tick(dt);
}
function tick(dt) {
  if (G.busy && !W.set && !G.view) return;
  if (G.mode === 'title') { if (!G.busy) { if (G.screen === 'title' && !document.querySelector('dialog[open]')) input.pad(); if (G.busy) return; titleCam(dt); W.render(dt); } return; }
  if (G.screen !== 'play' || G.busy) { if (!G.busy) { link.update(dt); if (G.screen === 'paused') input.pad(); if (G.dirty) { G.dirty = false; W.render(0); } } return; }
  step(dt);
  // the blurred backdrop of a desk puzzle needs few frames
  if (G.mode === 'mission' && G.m?.view === 'desk' && !TRAILER) { G.slowR = (G.slowR || 0) + dt; if (G.slowR < 0.2 && !G.dirty) return; dt = G.slowR; G.slowR = 0; G.dirty = false; }
  W.render(G.view?.scale !== undefined && G.m && !G.m.over ? dt * G.view.scale : dt);
}
function autoInput(dt) {
  G.autoT -= dt; const fire = G.autoT <= 0; if (fire) G.autoT = QUICK ? 0.25 : 1.2;
  if (G.cardOpen) { if (fire && !(QUICK && G.cardKind === 'chapter')) $('cbtns').firstChild?.click(); return {}; }
  if (G.mode === 'talk') { if (fire) { if ($('tnext').disabled) [...$('tchoices').children].find(b => b.lastChild.textContent === curStep().a[0])?.click(); else next(); } return {}; }
  if (G.mode === 'explore') { if (QUICK ? G.ex.inReach : G.ex.inReach && G.ex.dist < 2.4) { if (fire) interact(); } else if (!G.ex.path) { if (QUICK) G.ex.placeNear(); else G.ex.guide(); } return {}; }
  return null;
}
function step(dt) {
  let I = input.read(W.orbit.yaw, dt);
  if (input.enabled) I.look[0] += ((input.down.has('KeyX') ? 1 : 0) - (input.down.has('KeyZ') ? 1 : 0)) * 2.2 * dt;
  if (TRAILER) { if (G.drive) I = { ...I, ...G.drive(dt) }; }
  else if (AUTO || G.pilot) { const a = autoInput(dt); if (a) I = { ...I, ...a, look: [0, 0] }; if (G.busy || G.screen !== 'play') return; }
  syncPeers(dt);
  if (G.mode === 'explore' || G.mode === 'talk' || G.mode === 'brief' || G.mode === 'done') {
    if (!G.ex) return;
    if (G.mode === 'explore' && !G.cardOpen) {
      W.turn(I.look[0], I.look[1]);
      if (Math.hypot(I.mx, I.mz) > 0.2 || I.useP || I.guideP) { G.reveal = 0; G.ex.moved = true; }
      if (I.guideP) { G.ex.guide(); sfx('click'); }
      if (I.pingP) signal(G.ex.p);
      if (I.useP || (I.fireP && input.device !== 'keys')) { if (G.ex.inReach) interact(); else { G.ex.guide(); } }
    } else I = {};
    if (G.mode === 'talk' && G.typing != null) { G.typing += dt * T.textCharsPerS * 1.6; if (typeTo(Math.floor(G.typing))) finishTyping(); }
    // a passage that notes or the journal interrupted picks up again; listening mode turns the page once the voices fall quiet
    if (G.mode === 'talk' && G.cut >= 0 && voiced() && !voice.busy && !$('tnotes').open && !document.querySelector('dialog[open]')) { if (!speakStep(G.cut)) { G.cut = -1; G.listenT = T.listenPauseS; } }
    if (G.mode === 'talk' && G.listenT > 0 && listening() && !voice.busy && !document.querySelector('dialog[open]') && !$('tnotes').open && (G.listenT -= dt) <= 0) { G.listenT = 0; if (!$('tnext').disabled) next(); }
    if (G.mode === 'done' && G.listenT > 0 && listening() && G.cardOpen && !voice.busy && !document.querySelector('dialog[open]') && (G.listenT -= dt) <= 0) { G.listenT = 0; $('cnext')?.click(); return; }
    if (!G.ex) return;
    if (G.ex.update(dt, I, G.mode !== 'explore') === 'arrive' && !TRAILER) interact();
    if (G.reveal > 0) { G.reveal -= dt; revealCam(dt); } else G.ex.camera(dt, prefs.autoCam && input.device !== 'keys' || !!G.pilot);
  } else if ((G.mode === 'mission' || G.mode === 'dig') && G.m) {
    const m = G.m, v = G.view, world = m.view === 'arena';
    if (G.cardOpen && m.over) { if (world) v.frame(dt); return; }
    const speed = (world || m.view === 'drive' || m.ui === 'rhythm' || m.ui === 'gauge') && G.mode !== 'dig' ? prefs.speed : 1;
    const sdt = dt * speed * (world ? v.scale : 1) * (QUICK && (world || m.view === 'drive') ? 3 : 1);
    if (world) {
      W.turn(...I.look); I.aim = I.cam = W.orbit.yaw; v.autoCam = prefs.autoCam && input.device !== 'keys';
      if (m.armed && G.mode === 'mission' && I.useP && !m.near && G.intel > 0) { if (G.intel > 0 && needsWind(m)) { G.intel--; m.p.hp = T.hp; m.p.ammo = m.mag; m.p.nade = 0; sfx('collect'); toast('Second wind', 'intel'); } else sfx('deny'); }
      if (I.pingP) signal(m.p);
      if (G.mode === 'dig' && !m.src.w) digSource(false);
    } else I = { ...I, mz: I.y, mx: I.x };
    const pilot = AUTO || G.pilot;
    acc += sdt; let n = 0; const maxN = QUICK ? 20 : T.maxCatchUpSteps * 2;
    while (acc >= T.stepS && n < maxN) {
      let inp = I; if (pilot) { inp = m.auto(T.stepS); if (QUICK) m.o.god = true; if (G.script) inp = G.script(m, inp) || inp; }
      m.update(T.stepS, inp); acc -= T.stepS; n++;
      if (!pilot && n === 1) I = { ...I, fireP: false, rollP: false, useP: false, altP: false, reloadP: false };
      for (const e of m.events.splice(0)) { if (world || m.view === 'drive') { v.event(e); if (G.mode === 'dig') digEvent(e); else arenaEvent(e); } else deskEvent(e); }
    }
    if (n === 0 && !pilot) for (const [k, a] of [['fireP', 'fire'], ['rollP', 'roll'], ['useP', 'use'], ['altP', 'alt'], ['reloadP', 'reload']]) if (I[k]) input.pressed.add(a);
    if (n >= maxN) acc = 0;
    for (const e of m.events.splice(0)) { if (world || m.view === 'drive') v.event(e); else deskEvent(e); }
    if (pilot && world && m.p.speed > 1 || pilot && world && m.p.aim > 0) { const want = m.p.aim > 0 ? m.p.faceA : m.p.yaw; W.orbit.yaw += wrapAngle(want - W.orbit.yaw) * Math.min(1, dt * 3); }
    if (m.view === 'desk') { v.frame(dt); deskCam(dt); } else if (world) v.frame(sdt, dt); else v.frame(dt);
    if (m.over && G.mode === 'mission' && !G.cardOpen && !TRAILER) { if (m.status === 'won') bankWin(G.def, m); G.endT += dt; if (G.endT === dt && m.status === 'won' && !world && m.view !== 'drive') sfx('collect'); if (G.endT > (QUICK ? 0.1 : world || m.view === 'drive' ? 1.6 : 1.1)) endMission(); }
  }
  if (G.camHook) G.camHook(dt);
  hud(dt);
}
const needsWind = m => m.p.hp < T.hp || m.p.nade > 0;
const BARK = { hurt: 'hurt', wave: 'wave', spotted: 'spotted', collect: 'collect', crash: 'crash' };
function arenaEvent(e) {
  if (BARK[e.type] && !(e.type === 'wave' && e.n < 2) && !G.m.over) bark(BARK[e.type]);
  if (e.type === 'wave') toast(`Wave ${e.n} of ${e.of}`, 'warn');
  else if (e.type === 'objective') toast(e.text, 'gold');
  else if (e.type === 'spotted') toast(e.left > 0 ? `Spotted! ${e.left} ${e.left > 1 ? 'chances' : 'chance'} left` : 'Spotted!', 'warn');
  else if (e.type === 'decoy') toast(G.m.time ? 'Wrong one. Five seconds lost.' : 'Wrong stencil number', 'warn');
  else if (e.type === 'dodge') tip('', 'Close call +20', 1.2);
  else if (e.type === 'near') tip('', 'Near miss +15', 1.2);
  else if (e.type === 'roar') tip('', 'The lizard is about to charge. Roll aside!', 1.5);
  else if (e.type === 'passed') toast('You overtook the truck', 'gold');
  else if (e.type === 'collect' && G.m.need > 1) tip('', `${e.n} of ${G.m.need}`, 1.5);
}
function revealCam(dt) {
  const p = G.ex.p, k = 1 - G.reveal / T.revealS, S = W.set, y = G.ex.y(p.x, p.z);
  G.ex.camera(dt); const end = W.cpos.clone(), at = W.cat.clone();
  const a = W.orbit.yaw + (1 - k) * 0.9, mid = new X.THREE.Vector3(p.x, y + 1.6, p.z), dir = new X.THREE.Vector3(-Math.sin(a), 0.35, -Math.cos(a)).normalize();
  const far = mid.clone().addScaledVector(dir, W.reach(mid, dir, S.indoor ? 5 : 11)), e = k * k * (3 - 2 * k);
  W.cpos.lerpVectors(far, end, e); W.cat.lerpVectors(mid, at, e); W.clearCut();
}

// ---------------------------------------------------------------- pause and dialogs
function pause() {
  if (G.screen !== 'play' || G.busy) return;
  const inM = G.mode === 'mission' && G.m && !G.m.over;
  show($('retry'), !!inM); show($('skipm'), !!inM && !G.single); text($('skipm').firstChild, G.m?.shared ? `Accept ${G.helped}'s result` : 'Skip mission');
  show($('journal2'), !!G.ch && !G.single); show($('restart'), !!G.ch && !G.single && G.step > 0 && G.mode !== 'done'); text($('restart').firstChild, 'Restart chapter'); text($('pausenote'), G.mode === 'dig' ? 'Leaving the dig releases your place. Your crew carries on.' : G.single ? G.def.goal : `${chapterLabel(G.ch)} · ${G.ch.title}. Your place is saved.`);
  link.stop(); clearPeers();
  if (G.m?.p) G.m.p.buf = null;
  setScreen('paused'); sfx('click'); if (input.device !== 'touch') $('resume').focus({ preventScroll: true });
}
function resume() { if (G.screen !== 'paused') return; closeDialogs(); setScreen('play'); if (G.mode === 'dig') digSource(false); goOnline(); document.activeElement?.blur?.(); }
function closeDialogs() { for (const d of document.querySelectorAll('dialog[open]')) if (d.id.startsWith('dlg-')) d.close(); }
function openDialog(id) { sfx('open'); input.clear(); const d = $(id); if (!d.open) d.showModal(); }

let chFilter = 'all', opFilter = 'cipher';
function filters(el, list, cur, fn) { el.replaceChildren(...list.map(([k, l]) => btn(l, () => { sfx('click'); fn(k); }, k === cur ? 'on' : '', { 'aria-pressed': String(k === cur) }))); }
function openChapters() {
  const F = [['all', 'All'], ['40', '1940s'], ['90', '1990s'], ['shaftoe', 'Shaftoe'], ['lawrence', 'Waterhouse'], ['randy', 'Randy'], ['goto', 'Goto'], ['other', 'Others'], ['todo', 'Unplayed']];
  filters($('chfilter'), F, chFilter, k => { chFilter = k; openChapters(); });
  const main4 = ['shaftoe', 'lawrence', 'randy', 'goto'], ok = c => chFilter === 'all' || chFilter === String(c.era) || chFilter === c.pov || (chFilter === 'other' && !main4.includes(c.pov)) || (chFilter === 'todo' && !Save.grade(save, c.id));
  const out = [];
  ACTS.forEach(([, name], ai) => {
    const list = CHAPTERS.filter(c => c.act === ai && ok(c)); if (!list.length) return;
    out.push(h('h3', name), h('div.chgrid', list.map(c => { const g = Save.grade(save, c.id), mid = placeOf(c.id), here = [...link.peers.values()].filter(p => p.c === c.id && (p.w === 1 || p.w === 2)).length;
      return h('button.chap' + (g ? '.done' : '') + (c.id === save.ch ? '.cur' : ''), { type: 'button', 'data-ch': c.id, style: `--c:${POV[c.pov].color}`, onclick: () => { sfx('click'); G.follow = 0; startChapter(c.id, mid); } },
        h('span.num', c.id === 0 ? 'P' : c.id === 103 ? 'A' : c.id), h('span.ct', h('b', c.title), h('small', mid ? `Resume at ${mid + 1} / ${c.steps.length}` : `${POV[c.pov].short} · ${c.date}`), h('small.ic', [...new Set(c.missions.map(m => m.mode))].map(m => MODES[m].icon).join(' '), here ? ` · ${here} live` : '')), h('span.st', g ? (g > 1 ? '★'.repeat(g - 1) : '✓') : '')); })));
  });
  $('chlist').replaceChildren(...(out.length ? out : [h('p', 'Every chapter has been played.')]));
  const was = $('dlg-chapters').open; openDialog('dlg-chapters'); if (!was) $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' });
}
function openOps() {
  filters($('opfilter'), Object.entries(MODES).map(([k, m]) => [k, `${m.icon} ${m.name}`]), opFilter, k => { opFilter = k; openOps(); });
  $('oplist').replaceChildren(h('div.chgrid', MISSIONS.filter(m => m.mode === opFilter).map(m => { const c = CHAPTERS[m.ch]; return h('button.chap', { type: 'button', 'data-op': m.mid, style: `--c:${POV[c.pov].color}`, onclick: () => playSingle(m) }, h('span.num', MODES[m.mode].icon), h('span.ct', h('b', m.goal), h('small', `${chapterLabel(c)} · ${c.title}`))); })));
  openDialog('dlg-ops');
}
function openJournal() {
  const ch = G.ch; if (!ch) return; if (G.screen === 'play' && G.mode === 'mission') pause();
  const upto = G.single || G.mode === 'done' ? ch.steps.length : G.step;
  const hear = id => () => { if (canHear()) say(ch, id, { kind: 'journal' }); };
  $('jbody').replaceChildren(h('div.lbl', `${chapterLabel(ch)} · ${POV[ch.pov].name} · ${ch.date}`), h('h3', ch.title), h('p.dim', `${ch.place}. ${Save.noteCount(save)} of ${NOTE_COUNT} notes collected across the book.`),
    ...ch.scenes.filter(s => s.first <= upto).map(s => h('section.jscene', h('h4', s.title), s.cast.length ? h('p.dim', 'With ' + s.cast.join(', ')) : null,
      ch.steps.filter(x => x.scene === s.i && x.i <= upto && x.t !== 'q').map(x => x.t === 'm' ? h('p.jop', `${MODES[x.mode].icon} ${x.goal}`) : h('article', h('b', x.title), h('small', ` p. ${x.page}`), canHear() ? btn('▶ Listen', hear(linesOf(x).map((_, k) => `${x.i}.${k}`)), 'sm jplay', { 'aria-label': `Listen to ${x.title}` }) : null,
        linesOf(x).map(([who, , line], k) => h(who ? 'p.say' : 'p', { 'data-cue': `${x.i}.${k}` }, who ? h('b', speaker(who) + ': ') : null, line)),
        x.notes.length ? h('ul', x.notes.map(n => h('li' + (Save.hasNote(save, n.id) ? '.got' : ''), { 'data-cue': 'n' + n.id, onclick: hear('n' + n.id) }, n.text))) : null)))));
  openDialog('dlg-journal');
}

function buildOptions() {
  const o = $('opts'), rows = [];
  const range = (k, label, min = 0, max = 1, st = 0.05) => { const out = h('output', Math.round(prefs[k] * 100) + '%'); rows.push(h('label.opt-row', h('span', label), h('input', { type: 'range', id: 'o-' + k, min: String(min), max: String(max), step: String(st), value: String(prefs[k]), oninput: e => { prefs[k] = +e.target.value; text(out, Math.round(prefs[k] * 100) + '%'); applyPrefs(); } }), out)); };
  const check = (k, label) => rows.push(h('label.opt-row', h('span', label), h('input', { type: 'checkbox', id: 'o-' + k, checked: prefs[k], onchange: e => { prefs[k] = e.target.checked; applyPrefs(); } })));
  const select = (k, label, list) => { const s = h('select', { id: 'o-' + k, onchange: e => { prefs[k] = e.target.value; applyPrefs(); } }, Object.entries(list).map(([v, l]) => h('option', { value: v }, l))); s.value = prefs[k]; rows.push(h('label.opt-row', h('span', label), s)); };
  rows.push(h('h3', 'Game')); select('diff', 'Difficulty', { story: 'Story', normal: 'Standard' }); range('speed', 'Action speed', 0.5, 1, 0.1); check('autoGuide', 'Walk to each scene automatically'); check('tips', 'Show tips'); check('typewriter', 'Type out text'); range('textSize', 'Text size', 0.85, 1.5);
  rows.push(h('h3', 'Voices')); range('voice', 'Voice volume'); check('subs', 'Subtitles while voices play'); check('listen', 'Listen: the story plays on by itself'); check('barks', 'Characters speak during operations');
  rows.push(h('h3', 'Picture and sound')); select('quality', 'Graphics quality', LEVELS); range('music', 'Music'); range('sfx', 'Effects'); check('muted', 'Mute everything'); range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('dof', 'Depth of field');
  rows.push(h('h3', 'Controls')); range('sens', 'Look sensitivity', 0.3, 2.5); check('invert', 'Invert look'); check('autoCam', 'Camera follows on touch and gamepad'); check('toggleHold', 'Toggle sprint and sneak'); check('rumble', 'Vibration');
  rows.push(h('div.keys-map', Object.entries(ACTIONS).map(([a, l]) => h('div.opt-row', h('span', l), btn(prefs.keys[a].map(keyName).join(' / '), e => { const b = e.currentTarget; text(b, 'Press a key'); input.capture = code => { input.capture = null; if (code !== 'Escape') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...DEFAULT_KEYS[a].slice(1).filter(c => c !== code && !input.actionFor(c))]; savePrefs(); } buildOptions(); }; }, 'sm', { id: 'k-' + a })))),
    btn('Reset controls', () => { prefs.keys = structuredClone(DEFAULT_KEYS); savePrefs(); buildOptions(); }, 'ghost'));
  o.replaceChildren(...rows);
}
function buildHelp() {
  const t = input.device === 'touch';
  const rows = t ? [['Move', 'Left thumb'], ['Look', 'Drag on the right'], ['Act', 'Tap the prompt or Use'], ['Fight', 'Fire, Roll and Grenade buttons'], ['Reload, second wind', 'Buttons beside your ammunition'], ['Signal', 'In the companions panel'], ['Listening mode', 'Headphones button on the page']] : [['Move', ['up', 'left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' ') + ' or arrows'], ['Look', 'Drag with the mouse, or Z / X'], ...['use', 'guide', 'fire', 'roll', 'alt', 'sprint', 'sneak', 'reload', 'ping'].map(a => [ACTIONS[a], (a === 'fire' ? 'Click / ' : '') + prefs.keys[a].map(keyName).join(' / ')]), ['Journal', 'Tab'], ['Hear again', 'V'], ['Listening mode', 'L'], ['Pause', 'Esc or P']];
  $('helptable').replaceChildren(...rows.map(([a, b]) => h('tr', h('th', a), h('td', b))));
}

// ---------------------------------------------------------------- quality
const pinned = () => (LEVELS[params.get('q')] && params.get('q') !== 'auto' ? params.get('q') : null);
function wantTier() { return pinned() || (prefs.quality !== 'auto' ? prefs.quality : G.autoTier); }
async function applyTier() {
  const t = wantTier(); if (!W || t === W.R.tier || G.busy) return;
  if (G.mode !== 'title' && !(['explore', 'talk', 'dig'].includes(G.mode) || (G.mode === 'mission' && G.m && !G.m.over && G.m.view !== 'desk'))) return; // applied at the next scene
  W.setTier(t); W.R.dyn = 1; $('scene').dataset.quality = t; resize(); await X.loadFoliage();
  // rebuild whatever is on stage with the new materials
  if (G.mode === 'title') { W.clearStage(); await stage(async () => { await W.setStage(TITLE_SET); titleCam(0); }); }
  else if (G.ch && !G.single && G.ex && (G.mode === 'explore' || G.mode === 'talk')) { const paused = G.screen === 'paused'; W.clearStage(); await enterScene(false); if (paused) { G.reveal = 0; W.render(0.016); } }
  else if (G.mode === 'mission' && G.m && !G.m.over && G.m.view !== 'desk') { W.clearStage(); G.ex = null; await startMission(G.def); W.render(0.016); }
  else if (G.mode === 'dig') { W.clearStage(); await startDig(); W.render(0.016); }
  G.dirty = true;
}
async function pendingTier() { const t = wantTier(); if (t !== W.R.tier) { W.setTier(t); W.R.dyn = 1; $('scene').dataset.quality = t; resize(); await X.loadFoliage(); } }
function lowerTier() { const i = X.TIERS.indexOf(W.R.tier); if (i <= 0 || G.mode !== 'explore') return; G.autoTier = X.TIERS[i - 1]; applyTier(); }
function applyPrefs() {
  savePrefs(); sound.apply(); syncListen(); $('talk').classList.toggle('hush', !prefs.subs && !G.peek && voice?.run?.o.kind === 'talk');
  if (voice) { if (!voice.on) voice.stop(); else if (G.ch && G.mode !== 'title') { voice.load(G.ch.id); voice.load('barks'); } if (!prefs.subs) subtitle(null); }
  document.documentElement.style.setProperty('--ts', prefs.textSize); body.classList.toggle('calm', prefs.motion < 0.5);
  if (W) { W.shake = prefs.shake; W.flashK = prefs.flash; W.motion = prefs.motion; W.R.lens.user = clamp(prefs.dof, 0, 1); X.Actor.flashK = 0.18 * prefs.flash; applyTier(); }
}
function resize() { W.resize(innerWidth, innerHeight, devicePixelRatio || 1); fitPads(); G.dirty = true; }

// ---------------------------------------------------------------- wiring
function onKey(e, a) {
  if (document.querySelector('dialog[open]')) return false;
  const c = e.code;
  if (G.screen === 'paused') { if (c === 'Escape' || c === 'KeyP') { resume(); return true; } return false; }
  if (G.screen !== 'play') return false;
  if (c === 'Escape') { pause(); return true; }
  if (G.busy) return false;
  if (G.cardOpen) { if ((c === 'Enter' || c === 'Space') && performance.now() - G.cardAt < 350) return true; if (c === 'KeyE' && !e.repeat && performance.now() - G.cardAt > 350) { $('cbtns').firstChild?.click(); return true; } return false; }
  if (c === 'Tab' && G.ch && !G.single && !(G.mode === 'mission' && G.m.view === 'desk')) { openJournal(); return true; }
  if (G.mode === 'talk') {
    if (e.repeat) return c === 'Space' || c === 'Enter';
    const n = /^Digit([1-3])$/.exec(c); if (n) { $('tchoices').children[n[1] - 1]?.click(); return true; }
    if (c === 'Enter' || c === 'Space' || c === 'KeyE' || c === 'ArrowRight') { if (document.activeElement?.closest?.('#tchoices, #tnotes, #tback, #treplay, #tlisten') && c !== 'KeyE' && c !== 'ArrowRight') return false; next(); return true; }
    if (c === 'ArrowLeft' || c === 'Backspace') { back(); return true; }
    if (c === 'KeyN') { $('tnotes').open = !$('tnotes').open; return true; }
    if (c === 'KeyV') { speakStep(); return true; }
    if (c === 'KeyL') { setListen(!prefs.listen); return true; }
    return false;
  }
  if (G.mode === 'dig' && G.m?.puzzle) { const n = /^Digit([1-3])$/.exec(c); if (n) { G.m.answer(n[1] - 1); return true; } }
  if (G.mode === 'mission' && G.view?.key) { if (G.view.key(e)) return true; if (c === 'KeyH' && G.m.ui !== 'subst' && G.m.solve && !e.repeat) { useHint(); return true; } return false; }
  if (c === 'KeyP' && !a) { pause(); return true; }
  if (c === 'KeyL' && !a && G.mode === 'explore') { setListen(!prefs.listen); return true; }
  if (!a && (c === 'KeyZ' || c === 'KeyX')) { input.down.add(c); return true; }
  return false;
}
function bindUi() {
  const on = (id, fn) => $(id).addEventListener('click', e => { sfx('click'); fn(e); });
  on('play', () => startChapter(save.ch, save.st)); on('chapters', openChapters); on('chapters2', openChapters); on('ops', openOps); on('dig', () => { G.follow = 0; startDig(); });
  for (const id of ['settings', 'settings2']) on(id, () => { buildOptions(); openDialog('dlg-settings'); });
  for (const id of ['help', 'help2']) on(id, () => { buildHelp(); openDialog('dlg-help'); });
  for (const id of ['journalbtn', 'journal2']) on(id, openJournal);
  on('net', () => { if (G.mode === 'mission' && G.m && !G.m.over && G.m.view !== 'desk') pause(); drawCrewDialog(); openDialog('dlg-crew'); });
  on('pause', pause); on('dpause', pause); on('resume', resume); on('quit', toTitle);
  on('restart', () => { const b = $('restart').firstChild; if (b.textContent === 'Restart chapter') return text(b, 'Press again to start over'); G.follow = 0; startChapter(G.ch.id, 0); });
  on('retry', () => { setScreen('play'); goOnline(); startMission(G.def); });
  on('skipm', () => { setScreen('play'); goOnline(); if (G.m?.shared) { G.m.win(); } else afterMission(G.def, null); });
  on('dskip', () => afterMission(G.def, null)); on('dshare', () => G.m?.win()); on('dhint', useHint);
  $('tnext').onclick = next; $('tback').onclick = back; $('ttext').onclick = finishTyping;
  on('treplay', () => speakStep()); on('tpeek', () => { G.peek = true; $('talk').classList.remove('hush'); }); on('tlisten', () => setListen(!prefs.listen)); on('listen', () => setListen(!prefs.listen));
  $('listenbox').onchange = e => setListen(e.target.checked);
  $('dlg-journal').addEventListener('close', () => voice?.stop('journal'));
  $('tnotes').addEventListener('toggle', () => { if (!$('tnotes').open) voice?.stop('notes'); if ($('tnotes').open && G.mode === 'talk') { const s = curStep(); if (s.notes) { if (canHear()) say(G.ch, s.notes.map(n => 'n' + n.id), { kind: 'notes' }); let d = save, k = 0; for (const n of s.notes) if (!Save.hasNote(d, n.id)) { d = Save.addNote(d, n.id); k++; } if (k) { commit(d); G.run.notes += k; G.run.score += k * 5; keepTally(); for (const q of G.ex?.notes || []) { q.list = q.list.filter(n => !Save.hasNote(save, n.id)); if (!q.list.length && !q.got) { q.got = true; W.remove(q.g); } } } } } });
  on('guide', () => G.ex?.guide());
  for (const [id, a] of [['kreload', 'reload'], ['kwind', 'use'], ['kping', 'ping']]) {
    const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (input.enabled) input.press(a); }); b.addEventListener('click', e => { if (!e.detail && input.enabled) input.press(a); });
  }
  const pr = $('prompt');
  pr.addEventListener('pointerdown', e => { if (G.mode === 'explore') return; e.preventDefault(); pr.setPointerCapture?.(e.pointerId); input.held.add('use'); input.press('use'); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pr.addEventListener(t, () => input.held.delete('use'));
  pr.addEventListener('click', e => { if (G.mode === 'explore') interact(); else if (!e.detail) input.press('use'); });
  $('online').checked = prefs.online; $('online').onchange = e => { prefs.online = e.target.checked; savePrefs(); };
  for (const d of document.querySelectorAll('dialog')) { d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); d.addEventListener('close', () => { input.capture = null; }); }
  input.onKey = onKey; input.onPause = () => (G.screen === 'play' ? pause() : resume()); input.onDevice = syncUi;
  input.onPad = a => { if (a !== 'use') return false; if (G.cardOpen) { $('cbtns').firstChild?.click(); return true; } if (G.mode === 'talk') { if ($('tnext').disabled) [...$('tchoices').children].find(b => !b.disabled)?.click(); else next(); return true; } if (G.screen === 'title') { $('play').click(); return true; } if (G.screen === 'paused') { resume(); return true; } return false; };
  input.onTap = (x, y) => {
    if (G.view?.tap && G.mode === 'mission') return G.view.tap(x, y);
    if (G.mode === 'explore' && G.ex) { const s = G.ex.cur; if (!s) return; W.project(s.x, G.ex.y(s.x, s.z) + 1.2, s.z, _p); if (!_p.behind && Math.hypot(_p.x - x, _p.y - y) < 90) { if (G.ex.inReach) interact(); else G.ex.guide(); } }
  };
  const hide = () => { if (G.screen === 'play' && !AUTO) pause(); input.clear(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
}

async function boot() {
  const load = (f, t) => { $('loadbar').style.width = f * 100 + '%'; if (t) text($('loadtext'), t); };
  try {
    load(0.1);
    const [w, q, ex, av, dv, tv, ac, nat] = await Promise.all(['world', 'gfx/quality', 'explore', 'arenaview', 'driveview', 'tunnelview', 'gfx/actors', 'gfx/nature'].map(n => import(`./${n}.js`)));
    X = { ...w, ...q, ...ex, ...av, ...dv, ...tv, Actor: ac.Actor, loadFoliage: nat.loadFoliage };
  } catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) throw new Error('no webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('WEBGL_lose_context')?.loseContext();
    G.autoTier = X.autoQuality({ gpu, hdr, mobile: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8 });
    W = new X.World($('scene'), wantTier());
  } catch (e) { console.warn(e); return fail('Cryptonomicon needs WebGL 2. Try a current browser with hardware acceleration turned on.'); }
  $('scene').dataset.quality = W.R.tier; gov = new X.Governor();
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Your progress is saved; reload to carry on.'); });
  input = new Input($('scene'), prefs); input.bindTouch($('touch'));
  sound = TRAILER ? { play() {}, setMood() {}, setAmb() {}, apply() {}, note() {}, morse() {}, engine() {} } : new Sound(prefs);
  if (!TRAILER && !QUICK) { voice = new Voice(sound, prefs); wireVoice(); }
  link = new Link({ status: netLabel, peers: peersChanged, joined: () => { if (G.mode === 'dig') { link.me.w = N.WHERE.DIG; digSource(true); } }, lost: () => digSource(false), event: onPeerEvent,
    intel: p => { G.intel = Math.min(5, G.intel + 1); toast(`Intel from ${p?.name || 'a companion'} · ${G.intel} held`, 'intel'); } });
  applyPrefs(); resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
  load(0.35, 'Assembling the cast');
  try { await W.load(); } catch (e) { console.error(e); return fail('Game data failed to load. Check your connection and try again.'); }
  load(0.8, 'Descending to Golgotha');
  const api = { G, W, X, T, FEEL, input, link, prefs, sound, voice, speakStep, setListen, markLine, subtitle, startChapter, startMission, startDig, playSingle, interact, next, advance, pause, resume, toTitle, step, tick, CHAPTERS, MISSIONS, get save() { return save; }, closeCard, teardown, setScreen, setMode, hudChapter, banner, syncUi, finishTyping, setSound: s => { sound = s; } };
  if (TRAILER) { const { installTrailer } = await import('./trailer.js'); show($('loading'), false); body.dataset.screen = 'trailer'; return installTrailer(api); }
  bindUi();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('cryptonomicon', { initial: Save.blankSave(), valid: Save.validSave, legacy: () => null, describe: Save.describe }); } catch { const k = 'cryptonomicon.save-v1', d = store.get(k); if (Save.validSave(d)) progress.data = d; progress.checkpoint = v => { progress.data = v; store.set(k, v); }; progress.finish = (s, v) => { if (v) progress.checkpoint(v); }; }
  if (!AUTO) save = progress.data;
  await toTitle(); if (G.screen === 'error') return;
  load(1); $('loading').classList.add('done'); setTimeout(() => show($('loading'), false), 500);
  last = performance.now(); requestAnimationFrame(frame);
  progress.mount?.({ hosts: [$('host')], boards: { [N.MODE]: 'Best Golgotha Dig (casual)' }, describe: Save.describe, apply: (d, gone) => { if (!AUTO) { save = d || progress.data; if (gone) { marks = {}; store.set(MARKS, marks); } refreshTitle(); } }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } }); watch.observe($('host').parentNode, { childList: true });
  if (!progress.mount) offline(); else setTimeout(offline, 8000);
  if (params.has('debug') || AUTO) window.CN = api;
  const jump = params.get('ch'); if (jump !== null && CHAPTERS[+jump]) startChapter(+jump, +params.get('step') || 0);
}
boot();
