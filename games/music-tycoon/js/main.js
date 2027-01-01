// Chart Toppers: glues the simulation, the view, audio, the scene and the interface together.
import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { T } from './tuning.js';
import * as D from './data.js';
import { Game, END_TICK, dateOf, yearOf, memberName, bestSliders, packMix } from './sim.js';
import { EVENTS, LABELS, NEWS, rankFor } from './content.js';
import { encode, decode, validSave, EMPTY, MAX_LEGACY } from './save.js';
import { Link, FESTS, ACTIVITY, unpackSong, feedText } from './link.js';
import { FEED } from './scene.js';
import { Net } from './net.js';
import { View } from './view.js';
import { Audio } from './audio.js';
import { botStep, bestFormat, autoplay } from './bot.js';
import { ROOMS, paintRoom } from './rooms.js';
import { drawPerson, lookOf } from './people.js';
import { canvas } from './art.js';
import { clamp } from './rng.js';
import * as P from './panels.js';
import { $, icon, esc, num, money, sc, CERTS, btn, setText, setHTML, bump, face, cover, titleOf, genreOf, descOf, sparkline, mmss } from './ui.js';

const { GENRES, THEMES, ERAS, ACT_NAMES, RESEARCH, STAGES, AREAS, FORMATS, STUDIOS } = D;
const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer'), QUICK = Q.has('quick'), DEBUG = Q.has('debug') || QUICK;
const PREF_KEY = 'music-tycoon.prefs-v1';

const calmDefault = matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = { music: 0.8, sfx: 0.8, muted: false, bgm: true, shake: calmDefault ? 0 : 0.7, flash: calmDefault ? 0.2 : 0.7, calm: calmDefault, large: false, autoSpark: false, quickSl: false, assist: false, hints: true, online: true, open: true, seen: {} };
if (!TRAILER) { const p = read(PREF_KEY); if (p && typeof p === 'object') for (const k in prefs) if (typeof p[k] === typeof prefs[k] && p[k] !== null) prefs[k] = p[k]; }
const savePrefs = () => { if (!TRAILER) storage.set(PREF_KEY, JSON.stringify(prefs)); };

const describe = d => { const s = d.run && decode(d.run); return (s ? `${ACT_NAMES[s.act]} · ${yearOf(s.tick)} · ${STUDIOS[s.tier].name} · ${s.stats.releases} releases` : 'No career in progress') + (d.best ? ` · best legacy ${d.best.toLocaleString('en-US')}` : ''); };
const memProgress = () => { let data = EMPTY; return { get data() { return data; }, checkpoint(v) { data = v; }, hold() {}, menu() {}, start() {}, finish(s, v) { if (v) data = v; }, mount() {} }; };
const progress = TRAILER || QUICK ? memProgress() : createProgress('music-tycoon', { initial: EMPTY, valid: validSave, legacy: () => null, describe });

const silent = { play() {}, stop() {}, shape() {}, play1() {}, note() {}, duck() {}, applyPrefs() {}, pos: () => 0, spectrum: () => null, playing: false, cur: null, want: null };
const audio = TRAILER ? silent : new Audio(prefs);
const view = new View($('view'));
view.nameOf = memberName;

const app = window.__ct = {
  prefs, view, audio, progress, T, game: null, link: null, net: null, client: null,
  screen: 'title', modal: null, stack: [], speed: 1, prevSpeed: 1, tab: 'scene', news: [], shown: { cash: 0, fans: 0 },
  listeningKey: null, idle: 0, saveClock: 0, hudClock: 0, sideClock: 0, runs: 0, rate: QUICK ? T.quickRate : 1, timers: [], thumbs: {},
};

// ------------------------------------------------------------ small services
const sfx = (n, o) => { audio.play1(n, o); app.onSfx?.(n, o); };
function later(sec, fn) { app.timers.push({ at: view.t + sec, fn }); }
function toast(html, { ic = 'note', kind = '', sub = '', life = T.toastSec } = {}) {
  const box = $('toasts'), el = document.createElement('div');
  el.className = 'toast ' + kind; el.innerHTML = `${icon(ic)}<span>${html}${sub ? `<small>${sub}</small>` : ''}</span>`;
  box.append(el);
  while (box.children.length > (innerWidth < 760 ? 2 : 3)) box.firstChild.remove();
  later(life, () => { el.classList.add('out'); later(0.3, () => el.remove()); });
}
function banner(kicker, title, text = '', sec = 3) {
  const b = $('banner'); b.innerHTML = `<div class="ban" style="animation-duration:${sec}s"><small>${kicker}</small><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>`;
  const el = b.firstChild; later(sec, () => el.remove());
}
function refuse(why, el) {
  const now = performance.now();
  if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
  if (now - (app.lastNo ?? 0) < T.refuseGapMs) return;
  app.lastNo = now; sfx('refuse');
  if (why) { if (app.modal) modalNote(why); else toast(esc(why), { ic: 'close', kind: 'bad', life: 2.2 }); }
}
function modalNote(why) {
  let n = $('cardNote');
  if (!n) { n = document.createElement('div'); n.id = 'cardNote'; n.setAttribute('role', 'status'); n.style.cssText = 'background:#ffe0dc;color:#a3201a;font-weight:700;padding:8px 18px;text-align:center;flex:none'; const cf = $('card').querySelector('.cf'); cf ? cf.before(n) : $('card').append(n); }
  n.textContent = why; clearTimeout(n._t); n._t = setTimeout(() => n.remove(), 2400);
}
const attempt = (res, el, sound = 'click') => { if (res.ok) { if (sound) sfx(sound); return true; } refuse(res.why, el); return false; };
function addNews(title, text, year = app.game.year) { app.news.unshift({ title, text, year }); if (app.news.length > 40) app.news.pop(); }

// ------------------------------------------------------------ modals
const PANELS = { setup: P.setupPanel, compose: P.composePanel, stage: P.stagePanel, review: P.reviewPanel, research: P.researchPanel, work: P.workPanel, deal: P.dealPanel, band: P.bandPanel,
  studio: P.studioPanel, records: P.recordsPanel, event: P.eventPanel, awards: P.awardsPanel, debt: P.debtPanel, era: P.eraPanel, finale: P.finalePanel, confirm: P.confirmPanel, menu: P.menuPanel, settings: P.settingsPanel, help: P.helpPanel };
const PAUSING = new Set(['menu', 'settings', 'help', 'confirm']);

function open(name, { push = false } = {}) {
  if (push && app.modal) app.stack.push(app.modal); else if (!push) app.stack = [];
  if (!app.modal) app.returnFocus = document.activeElement;
  if (name !== app.modal) { app.filter = null; if (!['review', 'stage', 'awards', 'era', 'finale', 'event'].includes(name)) sfx('open'); }
  app.modal = name;
  if (name === 'compose' || name === 'review') $('banner').innerHTML = '';
  $('left').style.visibility = name === 'stage' ? 'hidden' : '';
  renderModal(true);
  if (name === 'menu') { save(); app.net?.pause(); }
  syncBody();
}
function renderModal(fresh = false) {
  if (!app.modal) return;
  const m = PANELS[app.modal](app), card = $('card'), wrap = $('modal');
  const old = card.querySelector('.cb'), top = old && !fresh ? old.scrollTop : 0;
  const foc = !fresh && card.contains(document.activeElement) ? document.activeElement : null;
  const fkey = foc && (foc.id ? '#' + foc.id : foc.dataset.act ? `[data-act="${foc.dataset.act}"][data-arg="${foc.dataset.arg ?? ''}"]` : null);
  app.noClose = !!m.noClose;
  card.className = m.cls ?? '';
  card.innerHTML = (m.noHead ? '' : `<header class="ch"><div style="flex:1;min-width:0"><h2 id="cardTitle">${m.title}</h2>${m.sub ? `<p>${m.sub}</p>` : ''}</div>${m.noClose ? '' : `<button class="ib" data-act="close" aria-label="Close">${icon('close')}</button>`}</header>`) +
    `<div class="cb">${m.body}</div>${m.foot ? `<footer class="cf">${m.foot}</footer>` : ''}`;
  wrap.className = m.side ? 'side' : '';
  wrap.hidden = false;
  const cb = card.querySelector('.cb'); cb.scrollTop = top;
  if (fresh) { card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; if (!TRAILER) { const f = ['.cf .primary', '.opt', '.cf .btn', '.ch .ib'].map(q => card.querySelector(q)).find(Boolean); (app.kbd || !matchMedia('(pointer: coarse)').matches) && f?.focus({ preventScroll: true }); } }
  else if (fkey) { try { card.querySelector(fkey)?.focus({ preventScroll: true }); } catch { /* odd selector */ } }
  layout();
}
function close(all = false) {
  if (!app.modal) return;
  const was = app.modal;
  if (was === 'compose' && app.listeningKey === 'draft') stopListening();
  if (was === 'event') app.outcome = null;
  if (!all && app.stack.length) { if (was === 'menu') resumeNet(); app.modal = app.stack.pop(); app.filter = null; renderModal(true); sfx('close'); syncBody(); return; }
  app.modal = null; app.stack = []; $('left').style.visibility = '';
  $('modal').hidden = true; $('card').innerHTML = '';
  if (was === 'menu' || PAUSING.has(was)) resumeNet();
  if (!['review', 'stage'].includes(was)) sfx('close', { vol: 0.6 });
  if (app.returnFocus?.isConnected && app.kbd) app.returnFocus.focus({ preventScroll: true }); else document.activeElement?.blur?.();
  app.idle = 0; syncBody(); layout(); refreshHud(true);
}
function ask(title, text, yes, fn) { app.confirm = { title, text, yes, fn }; open('confirm', { push: !!app.modal }); }

// ------------------------------------------------------------ flow of screens
function setScreen(s) { app.screen = s; $('title').hidden = s !== 'title'; $('hud').hidden = s !== 'play'; syncBody(); layout(); }
function syncBody() {
  const b = document.body, g = app.game, d = b.dataset;
  d.screen = app.screen; d.modal = app.modal ?? '';
  if (g && app.screen === 'play') {
    const s = g.s, j = s.job;
    d.cash = s.cash; d.fans = s.fans; d.muse = Math.floor(s.muse); d.tick = s.tick; d.tier = s.tier; d.crew = s.crew.length; d.releases = s.stats.releases;
    d.job = j ? j.kind : ''; d.stage = j?.kind === 'rec' ? j.stage : ''; d.lab = s.lab ? 1 : 0; d.tech = s.tech.length; d.speed = app.speed;
    d.live = !!app.link?.live; d.peers = app.link?.humans ?? 0; d.over = s.retired ? 1 : 0;
    b.classList.toggle('busy', !!j);
  } else { b.classList.remove('busy'); for (const k of ['job', 'stage']) d[k] = ''; d.live = false; d.peers = 0; }
}

function savedRun() { const d = progress.data; return d?.run ? decode(d.run) : null; }
function showTitle() {
  close(true); stopListening(true);
  app.net?.stop(); app.link = null; app.game = null; app.queue = [];
  view.forceScene = null; view.free = null; view.guest = null;
  document.body.classList.remove('sideOpen');
  $('toasts').innerHTML = ''; $('banner').innerHTML = '';
  setScreen('title');
  progress.menu();
  refreshTitle();
  attract();
}
function refreshTitle() {
  const s = savedRun(), live = s && !s.retired;
  $('b-continue').hidden = !live; $('contInfo').hidden = !live;
  if (live) $('contInfo').textContent = `${ACT_NAMES[s.act]} · ${dateOf(s.tick)} · ${STUDIOS[s.tier].name}`;
  setText($('b-new'), live ? 'New career' : 'Start your career');
  $('b-new').className = 'btn big ' + (live ? '' : 'primary');
  const best = progress.data?.best ?? 0;
  setText($('legacyBest'), best ? `Best legacy ${best.toLocaleString('en-US')} · ${rankFor(best)}` : '');
}
// A living diorama behind the title.
function attract() {
  const s = savedRun();
  let g;
  if (s && !s.retired) g = new Game({ state: s });
  else { g = new Game({ seed: 1966 + Math.floor(Math.random() * 50), act: 1 }); g.s.tick = 6 * 14; g.s.tier = 2; g.s.cash = 1e6; for (let i = 0; i < 3; i++) { const m = g.makeMember([2, 0, 3][i], 50); g.s.crew.push(m); } g.s.crew[0].role = 1; g.s.stats.gold = 4; g.s.stats.awards = 3; g.s.genres.push(9); }
  g.s.job = null; g.s.pending = null;
  app.demo = g; view.setGame(g); view.forcePlay = true; view.cut = true; view.scene = 'room';
  const last = g.s.songs[g.s.songs.length - 1];
  app.demoSong = last ? descOf(last) : { g: 9, g2: -1, t: 4, seed: 21, score: 90, era: 1, mix: 0b10111010, fx: 0, n: 0 };
  layout();
  if (!TRAILER && audio.ctx) titleMusic();
}
function titleMusic() { if (app.screen === 'title' && prefs.bgm && app.demoSong) { audio.shape([1, 1, 1], 1, 0.8); audio.play(app.demoSong, { title: titleOf(app.demoSong) }, { from: 'chorus' }); } }

function newDraft() { return { act: Math.floor(Math.random() * ACT_NAMES.length), look: Math.floor(Math.random() * D.LOOKS), role: 1 }; }
function startGame(g, fresh) {
  close(true); stopListening(true);
  Object.assign(app, { game: g, news: [], queue: [], speed: 1, idle: 0, review: null, outcome: null, posted: '', canPost: false, runId: null, saveClock: 0, lastDraft: null });
  app.runs++; document.body.dataset.runs = app.runs;
  g.manual = true; applyPrefs();
  view.forcePlay = false; view.forceScene = null; view.cut = false; view.setGame(g); view.zk = 0;
  app.shown = { cash: g.s.cash, fans: g.s.fans };
  app.link = new Link(g, { seed: (g.s.seed ^ Date.now()) >>> 0, open: prefs.open });
  if (TRAILER) app.link = new Link(g, { seed: 5, open: true });
  for (const n of NEWS) if (n[0] <= g.year && n[0] > g.year - 6) addNews(n[1], n[2], n[0]);
  progress.start('legacy-v1');
  setScreen('play');
  buildDock(); refreshHud(true); renderSide(true);
  resumeNet();
  if (g.s.job?.ready) later(0.5, () => { if (app.game === g && g.s.job?.ready) g.release(); });
  if (fresh) { later(0.4, () => banner('January 1966', ERAS[0].name, ERAS[0].blurb, 3.6)); sfx('era'); g.s.news = 1; save(); }
  else toast(`Welcome back to ${esc(ACT_NAMES[g.s.act])}`, { ic: 'note', sub: goalText().text });
  bgm();
}
function resumeNet() { if (app.net && app.link && app.screen === 'play' && prefs.online && !app.game.over && !document.hidden) app.net.attach(app.link); }

function save() {
  const g = app.game; if (!g || TRAILER || app.screen !== 'play') return;
  app.saveClock = 0;
  const d = progress.data;
  progress.checkpoint({ best: d.best, careers: d.careers, run: encode(g.s) });
}

// ------------------------------------------------------------ music
function jobDesc(j) {
  const fx = j.gear.reduce((a, i) => a | (1 << D.GEAR.indexOf(i)), 0);
  return { g: j.g, g2: j.g2, t: j.t, seed: j.seed, n: j.n, score: 80, era: app.game.era, mix: app.jobMix ?? packMix(j.sl), fx };
}
const SHAPES = [[[1, 0.0, 0], 0.62, 0.9], [[1, 1, 0.25], 0.8, 0.95], [[1, 1, 1], 1, 1], [[1, 1, 1], 1, 0.9]];
function sessionMusic(keepPos) {
  const j = app.game?.s.job; if (j?.kind !== 'rec') return;
  app.listeningKey = null;
  // Re-render with the chosen focus once per stage, keeping our place in the song.
  app.jobMix = packMix(j.sl);
  audio.shape(...SHAPES[Math.min(3, j.stage)]);
  audio.play(jobDesc(j), { title: titleOf(j), sub: `${STAGES[j.stage]?.verb ?? 'Mastering'}…`, d: jobDesc(j), session: true }, { stems: true, keepPos, from: j.stage >= 2 && !keepPos ? 'chorus' : 0 });
}
function bgm() {
  const g = app.game; if (!g || app.listeningKey) return;
  const j = g.s.job;
  if (j?.kind === 'rec') { if (!audio.want?.meta?.session) sessionMusic(false); return; }
  const last = g.s.songs[g.s.songs.length - 1];
  const onStage = j && (j.kind === 'gig' || j.kind === 'tour');
  if (onStage) { const d = last ? descOf(last) : { g: g.s.genres[0], g2: -1, t: 4, seed: g.s.seed & 0xffff, n: 1, score: 70, era: g.era, mix: 170, fx: 0 }; audio.shape([1, 1, 1], 1, 0.9); audio.play({ ...d, score: Math.max(60, d.score) }, { title: titleOf(d), sub: 'Live on stage', d, bg: true }, { from: 'chorus' }); return; }
  if (!prefs.bgm) { audio.stop(); return; }
  if (last) { const d = descOf(last); audio.shape([1, 1, 1], 0.72, 0.5); audio.play({ ...d, score: Math.max(d.score, 55) }, { title: titleOf(last), sub: 'On the radio', d, bg: true }); }
  else { const d = { g: 3, g2: -1, t: 8, seed: 4, n: 0, score: 80, era: g.era, mix: 170, fx: 0 }; audio.shape([1, 1, 1], 0.6, 0.45); audio.play(d, { title: 'Radio warming up', sub: '', d, bg: true, hide: true }); }
}
function listen(key, d, title, sub) {
  if (app.listeningKey === key) { stopListening(); return; }
  app.listeningKey = key;
  audio.shape([1, 1, 1], 1, 1);
  audio.play(d, { title, sub, d }, { from: key === 'draft' ? 'chorus' : 0 });
  if (prefs.muted) toast('Sound is muted. Press M or the speaker to listen.', { ic: 'mute' });
  syncPlayer();
}
function stopListening(quiet) {
  const had = app.listeningKey; app.listeningKey = null;
  if (quiet) { audio.stop(); syncPlayer(); return; }
  if (had) { if (app.game?.s.job?.kind === 'rec') sessionMusic(false); else { audio.stop(); bgm(); } }
  syncPlayer();
}
audio.onChange = () => syncPlayer();
function syncPlayer() {
  const w = audio.want, m = w?.meta, el = $('player');
  const show = !!m && !m.hide && !!m.d && app.screen === 'play';
  el.hidden = !show; if (!show) return;
  const src = cover(m.d, 104); if ($('pl-cover').getAttribute('src') !== src) $('pl-cover').src = src;
  setText($('pl-title'), m.title);
  const map = audio.cur?.key === w.key ? audio.cur.map : null;
  setText($('pl-sub'), audio.loading || !audio.ctx ? 'Cueing up…' : [m.sub, map && `${map.bpm} bpm · ${map.key}`].filter(Boolean).join(' · '));
  setHTML($('pl-stop'), icon(app.listeningKey ? 'stop' : m.session ? 'mic' : 'sound'));
  $('pl-stop').setAttribute('aria-label', app.listeningKey ? 'Stop listening' : 'Turn background music off');
}

// ------------------------------------------------------------ HUD
const DOCK = [['compose', 'mic', 'New song', 'N'], ['research', 'flask', 'Research', 'R'], ['work', 'bus', 'Gigs', 'G'], ['band', 'hands', 'Band', 'B'], ['studio', 'home', 'Studio', 'U'], ['records', 'disc', 'Records', 'D'], ['side', 'globe', 'Scene', 'C']];
function buildDock() {
  $('dock').innerHTML = DOCK.map(([a, ic, l, k], i) => `<button id="d-${a}" data-act="dock" data-arg="${a}" class="${i ? '' : 'main'} ${a === 'side' ? 'onlyNarrow' : ''}" title="${l} (${k})" aria-label="${l}">${icon(ic)}<span>${l}</span><em class="badge" hidden></em></button>`).join('');
  for (const id of ['session', 'goal', 'lab', 'sales', 'notices', 'sidePanel']) $(id)._h = null;
}
function goalText() {
  const g = app.game, s = g.s, n = g.nextStudio;
  if (!s.stats.releases) return { h: 'First steps', text: 'Write and release your debut single.', p: 0 };
  if (!g.has('report') && !s.lab && s.muse >= 4 && s.stats.releases < 4) return { h: 'Learn the craft', text: 'Research Liner Notes to discover what critics want.', p: s.stats.releases / 4 };
  if (s.crew.length < g.studio.seats) return { h: 'Auditions', text: `You have room for ${g.studio.seats - s.crew.length} more. Hold auditions in the Band menu.`, p: s.crew.length / g.studio.seats };
  if (n) { const p = Math.min(1, s.cash / n.cost) * 0.5 + Math.min(1, s.fans / n.fans) * 0.5; return g.canMove().ok || (s.cash >= n.cost && s.fans >= n.fans) ? { h: 'Moving up', text: `You can afford the ${n.name}!`, p: 1, sub: 'Open Studio to move in.' } : { h: `Next: ${n.name}`, text: `${money(Math.max(0, Math.min(s.cash, n.cost)))} / ${money(n.cost)} · ${num(Math.min(s.fans, n.fans))} / ${num(n.fans)} fans`, p }; }
  if (!s.stats.ones) return { h: 'Top of the world', text: 'Land a number one hit.', p: 0.5 };
  return { h: rankFor(g.legacy), text: `Legacy ${num(g.legacy)}. ${s.endless ? 'Playing on in free play.' : `${Math.max(0, 2026 - g.year)} years to immortality.`}`, p: clamp(s.tick / END_TICK, 0, 1) };
}

function sessionHTML(j) {
  const g = app.game;
  if (j.kind === 'rec') {
    const x = { ...j, era: g.era, isSeq: j.seq };
    return `<div class="sesHead"><img src="${cover(x, 128)}" alt=""><div style="min-width:0"><small><i class="recDot"></i><span id="sesState"></span></small><b>${esc(titleOf(x))}</b><small>${genreOf(j)} · ${THEMES[j.t].name}</small></div></div>
    <div class="steps">${['Write', 'Record', 'Mix', 'Polish'].map((n, i) => `<div id="st-${i}"><i><u></u></i>${n}</div>`).join('')}</div>
    <div class="counts">${[['soul', 'heart', 'Soul'], ['craft', 'gear', 'Craft'], ['flub', 'bug', 'Flubs']].map(([k, ic, l]) => `<div class="count"><i class="si ${k}" id="o-${k}">${icon(ic)}</i><b id="n-${k}">0</b><small>${l}</small></div>`).join('')}</div>
    <button class="btn flow" id="b-flow" data-act="flow"><u></u><span>${icon('bolt')}<b id="flowTxt">Flow</b></span></button>
    <div class="sesBtns" id="sesBtns"></div>`;
  }
  const [ic, t, sub] = j.kind === 'gig' ? ['mic', g.gigName(j), j.need ? `Needs ${j.need} ${j.stat ? 'Craft' : 'Soul'} · pays ${money(j.pay)}` : `Pays ${money(j.pay)}`] : j.kind === 'tour' ? ['bus', 'On tour', 'Six stops, one very tired bus driver'] : ['cup', 'Taking a break', 'Energy is coming back'];
  return `<div class="sesHead"><i class="si hype" style="width:48px;height:48px;font-size:1.5rem">${icon(ic)}</i><div><b>${t}</b><small>${sub}</small></div></div><div class="bar" style="height:10px;margin:12px 0 6px"><u id="jobFill"></u></div><small id="jobTxt" class="muted" style="color:#cdbbe0"></small>`;
}

function refreshHud(force) {
  const g = app.game; if (!g || app.screen !== 'play') return;
  const s = g.s, j = s.job;
  setText($('actName'), ACT_NAMES[s.act]); setText($('studioName'), `${g.studio.name} · ${rankFor(g.legacy)}`);
  setText($('muse'), Math.floor(s.muse)); setText($('hype'), Math.round(s.hype));
  setText($('upkeep'), `−${money(g.upkeep * T.ticksPerYear)}/yr`);
  $('s-cash').classList.toggle('neg', s.cash < 0);
  setText($('date'), dateOf(s.tick)); setText($('eraName'), ERAS[g.era].short);
  $('eraFill').style.width = (s.endless ? 100 : ((s.tick % 60) + (g.phase ?? 0) / 8) / 60 * 100) + '%';
  for (let i = 0; i < 4; i++) $('sp-' + i).setAttribute('aria-pressed', String(app.speed === i));

  const ses = $('session'), key = j ? (j.kind === 'rec' ? `r${j.seed}.${j.g}.${j.t}` : j.kind + (j.n ?? '')) : '';
  if (ses._k !== key || force && !j) { ses._k = key; ses.hidden = !j; ses.innerHTML = j ? sessionHTML(j) : ''; if ($('sesBtns')) $('sesBtns')._h = null; layout(); }
  if (j?.kind === 'rec') {
    setText($('sesState'), j.wait ? 'Ready when you are' : j.stage < 3 ? STAGES[j.stage].verb + '…' : j.ready ? 'Ready to release' : 'Fixing flubs…');
    for (let i = 0; i < 4; i++) { const e = $('st-' + i); e.className = i < j.stage ? 'done' : i === j.stage ? 'on' : ''; if (i === j.stage) e.querySelector('u').style.width = (i < 3 ? j.p / j.len : Math.min(1, j.p / (T.cleanupTicks[j.size] * T.pulsesPerTick))) * 100 + '%'; else if (i > j.stage) e.querySelector('u').style.width = '0'; else e.querySelector('u').style.width = '100%'; }
    const lag = k => view.orbs.reduce((a, o) => a + (o.k === k), 0);
    const per = Math.max(0, (j.soul + j.craft)) / Math.max(1, (j.stage * j.len + j.p)) * 0.9 / Math.max(1, g.working.length);
    setText($('n-soul'), Math.max(0, Math.floor(j.soul - Math.min(j.soul, lag(0) * per)))); setText($('n-craft'), Math.max(0, Math.floor(j.craft - Math.min(j.craft, lag(1) * per)))); setText($('n-flub'), j.flub);
    const fb = $('b-flow'), on = g.flowLeft > 0, ready = g.flow >= 100 && !on;
    fb.hidden = j.stage >= 3;
    fb.querySelector('u').style.transform = `scaleX(${on ? g.flowLeft / T.flowSec : g.flow / 100})`;
    fb.classList.toggle('ready', ready); fb.setAttribute('aria-disabled', String(!ready));
    setText($('flowTxt'), on ? 'IN THE FLOW!' : ready ? 'Unleash Flow!' : `Flow ${Math.floor(g.flow)}% · catch sparks`);
    if (setHTML($('sesBtns'), j.stage >= 3 ? btn('release', icon('disc') + (j.ready || !j.flub ? 'Release now' : 'Release early'), { cls: j.ready ? 'primary' : 'sm', id: 'b-release', key: 'Enter' }) : '')) layout();
  } else if (j) {
    $('jobFill').style.width = g.progress * 100 + '%';
    setText($('jobTxt'), j.kind === 'gig' ? (j.need ? `${Math.floor(j.got)} / ${j.need} points` : 'The crowd is warming up') : j.kind === 'tour' ? `${money(j.got)} earned` : `Energy ${Math.round(s.crew.reduce((a, m) => a + m.en, 0) / s.crew.length)}%`);
  }
  if (force || !app.slowClock || view.t - app.slowClock > 0.25) {
    app.slowClock = view.t;
    const G = goalText(), tr = g.activeTrend;
    setHTML($('goal'), `<h4>${icon('star')}${G.h}</h4><p>${G.text}</p>${G.p ? `<i class="bar"><u style="width:${G.p * 100}%"></u></i>` : ''}${G.sub ? `<small>${G.sub}</small>` : ''}${tr >= 0 ? `<div class="trend">${icon('flame')}Trending: ${GENRES[tr].name}</div>` : ''}`);
    const lab = s.lab; $('lab').hidden = !lab;
    if (lab) { setHTML($('lab'), `<div>${icon('flask')}<span>Researching <b>${lab.what === 'tech' ? RESEARCH[lab.i].name : lab.what === 'genre' ? GENRES[lab.i].name : 'a new theme'}</b></span></div><i class="bar"><u></u></i>`); $('lab').querySelector('u').style.width = lab.t / lab.len * 100 + '%'; }
    const live = s.songs.filter(x => x.live).slice(-3).reverse();
    setHTML($('sales'), live.map(x => `<button class="sale" data-act="listen" data-arg="${x.id}" title="Listen"><img src="${cover(x, 88)}" alt=""><span><b>${esc(titleOf(x))}</b><small>${num(x.sold)} sold · ${money(x.rev)}</small>${sparkline(x.hist)}</span><span class="pos ${x.pos ? '' : 'none'}">${x.pos ? '#' + x.pos : '–'}<small>${x.cert ? CERTS[x.cert] : x.pos ? 'chart' : 'unlisted'}</small></span></button>`).join(''));
    setHTML($('notices'), (s.offer ? btn('deal', `${icon('deal')}<span>${LABELS[s.offer.label]} wants to sign you</span>`, { cls: 'hot sm', id: 'b-offer' }) : '') + (s.deal ? `<div class="glass" style="padding:8px 12px;font-size:.85rem">${icon('deal')} Deliver ${GENRES[s.deal.g].name} ${sc(s.deal.min)}+ by ${dateOf(s.deal.until)}</div>` : ''));
    // dock state
    const badge = (a, v) => { const e = $('d-' + a)?.querySelector('.badge'); if (!e) return; e.hidden = !v; setText(e, v || ''); };
    const afford = s.lab ? 0 : g.researchList().filter(x => x.muse <= s.muse && x.cost <= s.cash).length;
    badge('research', afford); badge('band', g.studio.seats - s.crew.length); badge('studio', g.canMove().ok ? '!' : 0); badge('work', s.offer ? '!' : 0);
    badge('side', app.link?.humans || 0);
    const main = $('d-compose'); main.setAttribute('aria-disabled', String(!!j)); main.classList.toggle('call', !j && !s.stats.releases && prefs.hints);
  }
  syncBody();
}
function measureTargets() {
  const c = id => { const e = $(id); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const fb = [view.w / 2, 60];
  view.targets = { 0: c('o-soul') ?? fb, 1: c('o-craft') ?? fb, 2: c('s-muse') ?? fb, 3: c('o-flub') ?? fb };
}
let orbN = 0;
view.onOrb = (k, silentHit) => {
  if (silentHit) return;
  bump($(['o-soul', 'o-craft', 's-muse', 'o-flub'][k]));
  if (k === 3) sfx('orb3', { vol: 0.7 }); else if (app.speed < 3 || k === 2) { if (TRAILER) return; audio.note('orb' + k, [0, 2, 1, 3, 4, 2, 3, 5][orbN++ % 8], { vol: k === 2 ? 0.8 : 0.55 }); }
};

// ------------------------------------------------------------ side panel
function renderSide(force) {
  const g = app.game, L = app.link; if (!g || !L) return;
  for (const t of ['scene', 'chart', 'news']) $('tab-' + t).setAttribute('aria-selected', String(app.tab === t));
  const dot = $('liveDot'); setText(dot, L.live ? (L.humans ? `${L.humans + 1} live` : 'live') : ''); dot.classList.toggle('live', L.live);
  const el = $('sidePanel');
  if (!force && el.matches(':active')) return;
  let h = '';
  const playable = (key, d) => `<button class="playc ${app.listeningKey === key ? 'on' : ''}" data-act="hear" data-arg="${key}" aria-label="Listen to ${esc(titleOf(d))}"><img src="${cover(d, 88)}" alt=""><i>${icon(app.listeningKey === key ? 'stop' : 'play')}</i></button>`;
  if (app.tab === 'scene') {
    const st = app.net?.status, n = L.humans;
    const status = !prefs.online ? 'Offline scene · computer acts' : L.live ? (n ? `Live with ${n} other player${n > 1 ? 's' : ''}` : 'Live · waiting for other players') : st === 'joining' ? 'Joining the live scene…' : 'Local scene · computer acts';
    h += `<div class="net ${L.live ? 'live' : ''}" id="netStatus"><i></i>${status}</div>`;
    const f = L.fest;
    if (f) {
      const mine = f.by.find(r => r[0] === L.me)?.[1] ?? 0, left = `<span data-until="${f.until}"></span>`;
      h += f.st === 0 ? `<div class="fest"><h3>${FESTS[f.name]}<small>${left}</small></h3><p>Co-op festival. Release songs and hype others to fill it. On-theme songs count extra.${mine ? ` <b>You: ${mine}</b>` : ''}</p><div class="chips">${f.th.map(t => `<span class="chip">${icon(THEMES[t].icon)}${THEMES[t].name}</span>`).join('')}</div><i class="bar" style="margin-top:10px"><u style="width:${f.meter / f.goal * 100}%"></u></i></div>`
        : `<div class="fest ${f.st === 1 ? 'won' : ''}"><h3>${FESTS[f.name]}<small>${left}</small></h3><p>${f.st === 1 ? (mine ? 'Sold out! Everyone who pitched in got paid.' : 'Sold out without you. Join the next one!') : 'Not enough buzz this time. The next festival opens soon.'}</p></div>`;
    }
    h += `<div class="sec"><span>${icon('flame')} Trending: <b style="color:${GENRES[L.world.trend.g].color}">${GENRES[L.world.trend.g].name}</b></span><span data-until="${L.world.trend.until}"></span></div>`;
    h += `<div class="sec"><span>Scene chart</span><span>Hype earns inspo</span></div><div class="list" id="sceneChart">${L.chart.slice(0, 8).map((e, i) => { const d = unpackSong(e.s), me = e.by === L.me, can = L.canHype(e);
      return `<div class="entry ${me ? 'me' : ''}" data-n="${e.n}" data-by="${me ? 'me' : e.bot ? 'bot' : 'peer'}"><span class="n ${i ? '' : 'top'}">${i + 1}</span>${playable('s' + e.n, d)}<span class="meta"><b>${esc(titleOf(d))}</b><small>${!e.bot && !me ? '<i class="who" title="Live player"></i>' : ''}${me ? 'You' : esc(ACT_NAMES[e.an])}${e.fn >= 0 ? ' ft. ' + esc(ACT_NAMES[e.fn]) : ''}</small><small>${GENRES[d.g].name} · ${sc(d.score)} · heat ${e.heat}</small></span>${me ? `<span class="hypeB done" title="Hypes received">${icon('flame')}${e.hy.length}</span>` : `<button class="hypeB ${can ? '' : 'done'}" data-act="hype" data-arg="${e.n}" aria-label="Hype ${esc(titleOf(d))}" ${can ? '' : 'aria-disabled="true"'}>${icon('flame')}${e.hy.length || ''}</button>`}</div>`; }).join('') || '<p class="empty">The chart is quiet. Release something!</p>'}</div>`;
    h += `<div class="sec"><span>Around the scene</span></div><div class="list" id="sceneActs">${[...L.others].sort((a, b) => a.bot - b.bot).map(a => `<div class="act"><img src="${face(a.l, a.e)}" alt=""><span><b>${a.bot ? '' : '<i class="who"></i>'}${esc(ACT_NAMES[a.a])}</b><small>${a.bot ? STUDIOS[a.t].name : 'Live · ' + esc(L.names?.[a.id] ?? 'player')} · ${ACTIVITY[a.w]}${a.g && a.w >= 1 && a.w <= 4 ? ' ' + GENRES[a.g - 1].name : ''}</small></span>${a.crowns ? `<span class="chip" title="Times at the top">${icon('trophy')}${a.crowns}</span>` : '<span></span>'}</div>`).join('')}</div>`;
    const feed = L.world.feed.slice(-5).reverse().map(f => feedText(f, L.me)).filter(Boolean);
    if (feed.length) h += `<ul class="feed">${feed.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  } else if (app.tab === 'chart') {
    h += `<div class="sec"><span>National Top 20</span><span>${dateOf(g.s.tick)}</span></div><div class="list">${g.chart(20).map(r => { const d = r.mine ? descOf(r.mine) : { g: r.g, t: r.t, seed: r.seed, n: r.n, era: g.era };
      return `<div class="entry ${r.mine ? 'me' : ''}"><span class="n">${r.pos}</span>${playable(r.mine ? 'r' + r.mine.id : `c${r.seed}.${r.g}.${r.t}.${r.n}`, d)}<span class="meta"><b>${esc(titleOf(r.mine ?? d))}</b><small>${r.mine ? 'You' : esc(r.artist)} · ${GENRES[d.g].name}</small></span><small class="muted" style="color:#bfaed4;padding-right:6px">${num(r.wk)}</small></div>`; }).join('')}</div>`;
  } else h = app.news.map(n => `<div class="newsI"><small>${n.year}</small><b>${esc(n.title)}</b>${esc(n.text)}</div>`).join('') || '<p class="empty">No news yet.</p>';
  if (el._h !== h) {
    const a = document.activeElement, k = el.contains(a) && a.dataset.act ? `[data-act="${a.dataset.act}"][data-arg="${a.dataset.arg}"]` : null;
    setHTML(el, h);
    if (k) el.querySelector(k)?.focus({ preventScroll: true });
  }
  for (const t of el.querySelectorAll('[data-until]')) setText(t, mmss(t.dataset.until - L.now));
}

// ------------------------------------------------------------ simulation events
function celebrate(level) {
  if (level >= 1) view.confetti(level);
  if (level >= 2) { view.cheer(T.celebrateSec[level]); view.shake(T.shakeOnBig * (level / 3)); view.flash('#fff2c0', 0.25); }
  const snd = ['good', 'good', 'mid', 'big'][level]; sfx(snd, { vary: 0 }); if (level >= 2) audio.duck(8, level === 3 ? 2.5 : 1.2);
  if (level >= 2 && navigator.vibrate && prefs.shake > 0 && !TRAILER) try { navigator.vibrate(level === 3 ? [40, 40, 80] : 30); } catch { /* unsupported */ }
}
function headFloat(i, txt, col, size) { const [x, y] = view.headOf(i); view.float(x, y - 20, txt, col, size); }

function pump() {
  const g = app.game; if (!g) return;
  const evs = g.events.splice(0);
  for (const e of evs) {
    app.onEvent?.(e);
    switch (e.type) {
      case 'orb': if (g.s.job?.kind === 'rec') view.orb(e.i, e.k); break;
      case 'fix': sfx('fix', { vol: 0.6 }); headFloat(e.i, 'Fixed!', '#9be8b0', 24); break;
      case 'spark': sfx('sparkIn'); hintOnce('spark', 'Tap the golden spark for bonus points!' + (matchMedia('(pointer: coarse)').matches ? '' : ' (or press Space)')); break;
      case 'caught': { const [x, y] = view.sparkPos(e.sp); view.burst(x, y, '#ffd34d', 18, 380, 'star'); view.float(x, y - 30, e.streak > 1 ? `+${Math.round(e.pts)}  ×${e.streak}` : `+${Math.round(e.pts)}`, '#ffe27a', 38); audio.note('spark', Math.min(7, e.streak - 1) % 5, { vol: 0.8 }); app.onSfx?.('spark'); view.actor(e.sp.i).sq = -0.12; prefs.seen.spark = 1; if (g.flow >= 100) hintOnce('flow', 'Flow is full. Unleash it!'); break; }
      case 'flow': sfx('flow', { vary: 0 }); view.flash('#ffcf70', 0.3); view.shake(0.25); banner('In the zone', 'Flow!', '', 1.6); audio.shape([1, 1, 1], 1, 1.1); break;
      case 'flowEnding': sfx('flowEnd', { vol: 0.5 }); break;
      case 'flowEnd': if (g.s.job?.kind === 'rec') audio.shape(...SHAPES[g.s.job.stage]); break;
      case 'start':
        if (e.kind === 'rec') { stopListening(true); app.jobMix = null; sessionMusic(false); audio.shape([0.8, 0, 0], 0.5, 0.6); }
        else if (e.kind !== 'research') { sfx(e.kind === 'rest' ? 'select' : 'cheer', { vol: 0.6 }); if (e.kind !== 'rest') { app.listeningKey = null; bgm(); } }
        break;
      case 'stage': sfx(e.stage === 1 ? 'start' : 'stage', { vary: 0 }); sessionMusic(true); if (g.flowLeft > 0) audio.shape([1, 1, 1], 1, 1.1); break;
      case 'cleanup': sfx('stage'); audio.shape(...SHAPES[3]); if (g.s.job.flub > 2) hintOnce('flub', 'The band is fixing flubs. Wait for a cleaner record, or release now.'); break;
      case 'ready': later(QUICK ? 0.05 : 0.5, () => { if (app.game === g && g.s.job?.ready) g.release(); }); break;
      case 'release': onRelease(e); break;
      case 'chart':
        if (e.song.at === g.s.tick) break; // announced on the review card
        if (e.pos === 1) { celebrate(3); banner('Number one!', esc(titleOf(e.song)), 'Top of the national chart', 3); addNews(`#1: ${titleOf(e.song)}`, 'Your song tops the national chart.'); }
        else if (e.pos <= 10 && (!e.was || e.was > 10)) { sfx('mid', { vol: 0.6 }); toast(`Top 10! <b>${esc(titleOf(e.song))}</b> climbs to #${e.pos}`, { ic: 'chart', kind: 'good' }); }
        break;
      case 'cert': celebrate(e.cert === 1 ? 1 : 2); sfx('cash'); toast(`<b>${esc(titleOf(e.song))}</b> went ${CERTS[e.cert]}!`, { ic: 'disc', kind: 'good', sub: `${num(e.song.sold)} copies sold` }); addNews(`${CERTS[e.cert]} record`, `${titleOf(e.song)} passed ${num(e.song.sold)} sales.`); view.bgKey = ''; break;
      case 'offchart': addNews(`${titleOf(e.song)} leaves the shops`, `${num(e.song.sold)} sold, ${money(e.song.rev)} earned${e.song.peak ? `, peaked at #${e.song.peak}` : ''}.`, g.year); break;
      case 'royalties': if (e.cash > 50) toast(`Catalogue royalties +${money(e.cash)}`, { ic: 'coin', kind: 'good', life: 2.4 }); break;
      case 'level': sfx('level', { vol: 0.6 }); headFloat(e.i, 'Level up!', '#9ae8ff', 30); break;
      case 'trained': sfx('level'); toast(`${D.FIRST[g.s.crew[e.i].first]} finished training: +${T.trainGain} ${D.STATS[e.stat]}`, { ic: 'up', kind: 'good' }); break;
      case 'researched': sfx('research', { vary: 0 }); toast(`${e.what === 'tech' ? 'Researched' : e.what === 'genre' ? 'New genre' : 'New theme'}: <b>${e.name}</b>`, { ic: e.what === 'theme' ? THEMES[e.i].icon : 'flask', kind: 'good', sub: e.what === 'tech' ? RESEARCH[e.i].desc : e.what === 'genre' ? GENRES[e.i].blurb : '' }); if (['research', 'compose'].includes(app.modal)) renderModal(); save(); break;
      case 'gigDone': sfx(e.won ? 'cash' : 'bad'); if (e.won) view.cheer(1.5); toast(e.won ? `Gig paid ${money(e.pay)}` : `Rough gig. Only ${money(e.pay)} paid.`, { ic: 'coin', kind: e.won ? 'good' : 'bad', sub: esc(e.name) }); bgm(); save(); break;
      case 'tourStop': sfx('coin'); view.float(800 + (e.n % 2 ? 200 : -200), 420, '+' + money(e.pay), '#9be8b0', 54); if (e.n % 2) view.pyro(); break;
      case 'tourDone': celebrate(2); toast(`Tour complete: ${money(e.pay)}`, { ic: 'bus', kind: 'good' }); addNews('Tour wraps up', `The road brought in ${money(e.pay)}.`); bgm(); save(); break;
      case 'rested': sfx('good', { vol: 0.5 }); break;
      case 'news': addNews(e.title, e.text, e.year); sfx('news', { vol: 0.5 }); toast(`<b>${e.year}: ${esc(e.title)}</b>`, { ic: 'news', sub: esc(e.text), life: 5.5 }); break;
      case 'format': addNews(`New format: ${FORMATS[e.i].name}`, FORMATS[e.i].blurb); break;
      case 'era': app.queue.push(() => { app.eraShown = e.era; sfx('era', { vary: 0 }); view.flash(ERAS[e.era].color, 0.4); open('era'); }); save(); break;
      case 'awards': if ((e.won || g.s.stats.releases) && !(QUICK && !e.won)) app.queue.push(() => { app.awards = e; g.dismiss(); open('awards'); if (e.won) { celebrate(3); addNews(`Golden Needle glory`, `You won ${e.won} award${e.won > 1 ? 's' : ''}.`); } else sfx('event'); }); else g.dismiss(); break;
      case 'offer': sfx('event'); break;
      case 'dealFail': sfx('bad'); toast(`${LABELS[e.label]} dropped you`, { ic: 'deal', kind: 'bad', sub: `You repaid ${money(e.pen)}.` }); break;
      case 'move': sfx('move', { vary: 0 }); view.reveal = 1; celebrate(3); banner('Moving up', STUDIOS[e.tier].name, STUDIOS[e.tier].blurb, 3.4); addNews(`Moved into the ${STUDIOS[e.tier].name}`, STUDIOS[e.tier].blurb); layout(); save(); break;
      case 'hire': { sfx('hire'); const a = view.actor(e.i); a.enter = 1; later(0.4, () => { a.sq = 0.2; headFloat(e.i, 'Hello!', '#fff', 30); }); break; }
      case 'retired': onRetired(e); break;
      case 'scrap': stopListening(true); bgm(); break;
    }
  }
  if (app.link) for (const e of app.link.events.splice(0)) onLink(e);
}
function onLink(e) {
  const who = e.from >= 0 ? esc(ACT_NAMES[e.from]) : 'Someone';
  if (e.type === 'pay') {
    const bits = [e.cash && '+' + money(e.cash), e.fans && `+${num(e.fans)} fans`, e.muse && `+${e.muse} inspo`].filter(Boolean).join(' · ');
    if (e.kind === 'hyped') { sfx('hype', { vol: 0.5 }); toast(`${who} hyped your track`, { ic: 'flame', kind: 'social', sub: bits, life: 2.6 }); }
    if (e.kind === 'featured') { sfx('cash'); toast(`${who} featured you on their new track!`, { ic: 'hands', kind: 'social', sub: bits }); addNews('Guest spot', `You featured on a track by ${ACT_NAMES[e.from] ?? 'a friend'}.`); }
    if (e.kind === 'fest') { celebrate(2); banner('Festival sold out', FESTS[app.link.fest.name], bits, 3); addNews('Festival triumph', `${FESTS[app.link.fest.name]} sold out. ${bits}.`); }
    if (e.kind === 'crown') { celebrate(1); sfx('mid'); toast('You rule the Scene chart!', { ic: 'trophy', kind: 'social', sub: bits }); }
  } else if (e.type === 'feed' && e.f.k === FEED.join && e.f.a !== app.link.me && app.link.live) { sfx('join'); toast(`${esc(ACT_NAMES[e.f.an])} joined the scene`, { ic: 'globe', kind: 'social' }); }
  else if (e.type === 'feed' && e.f.k === FEED.fest && app.game.s.stats.releases) toast(`${FESTS[e.f.v]} festival is open`, { ic: 'star', kind: 'social', sub: 'Themes: ' + app.link.fest.th.map(t => THEMES[t].name).join(', ') });
  if (e.type === 'joined' || e.type === 'left') renderSide(true);
}

function onRelease(e) {
  const g = app.game;
  app.review = { ...e, shown: false };
  app.link.release(e.song, e.featRef);
  app.net?.push();
  view.orbs = [];
  const d = descOf(e.song);
  app.listeningKey = 'r' + e.song.id;
  audio.shape([1, 1, 1], 1, 0.85); audio.play(d, { title: titleOf(e.song), sub: ACT_NAMES[g.s.act], d }, { from: 'chorus' });
  addNews(`Released ${titleOf(e.song)}`, `${genreOf(e.song)} · critics gave it ${sc(e.song.score)}.`);
  save();
  open('review'); syncPlayer();
  const gap = QUICK ? 0.05 : T.reviewStaggerMs / 1000, R = app.review;
  audio.duck(6, gap * 4 + 0.4);
  R.reviews.forEach((r, i) => later(0.25 * (QUICK ? 0.1 : 1) + i * gap, () => {
    if (app.review !== R || R.shown || app.modal !== 'review') return;
    $('card').querySelector(`.rev[data-i="${i}"]`)?.classList.add('in');
    sfx(r.v >= 8 ? 'reviewHi' : r.v <= 4 ? 'reviewLo' : 'review', { rate: 1 + i * 0.06, vary: 0 });
    if (r.v === 10) view.shake(0.15);
  }));
  later(0.25 + 4 * gap + (QUICK ? 0 : T.reviewHoldMs / 1000), () => { if (app.review === R && !R.shown) revealScore(); });
}
function revealScore() {
  const R = app.review; if (!R || R.shown) return;
  R.shown = true;
  if (app.modal === 'review') {
    renderModal();
    const el = $('score'), b = el.querySelector('b'), end = R.song.score, t0 = view.t;
    if (T.feel.countUp && !prefs.calm && !QUICK) { const step = () => { if (!el.isConnected) return; const u = Math.min(1, (view.t - t0) / T.countUpSec), v = end * (1 - (1 - u) ** 3); el.style.setProperty('--v', v); b.textContent = (v / 10).toFixed(1); if (u < 1) later(0.016, step); }; step(); }
  }
  const v = R.song.score / 10;
  if (R.song.peak === 1) { celebrate(3); addNews(`Straight in at #1`, `${titleOf(R.song)} debuts on top.`); }
  else if (v >= 8.5) celebrate(3); else if (v >= 7) celebrate(2); else if (v >= 5.5) celebrate(1);
  else { sfx('flop', { vary: 0, vol: 0.7 }); audio.duck(8, 1.8); view.slump(2.5); }
}
function onRetired(e) {
  const g = app.game, d = progress.data;
  app.net?.stop(); app.queue = [];
  const first = !g.s.endless;
  const score = Math.min(MAX_LEGACY, e.legacy);
  const doc = { best: Math.max(d.best, g.s.assisted ? 0 : score), careers: Math.min(1e6, d.careers + (first ? 1 : 0)), run: encode(g.s) };
  progress.finish(null, doc); progress.checkpoint(doc);
  app.canPost = !!app.client && first && !g.s.assisted && score > 0 && !QUICK; app.posted = ''; app.postScore = score;
  app.runId = app.canPost && crypto.randomUUID ? crypto.randomUUID() : null; if (!app.runId) app.canPost = false;
  close(true);
  if (e.complete) { view.forceScene = 'stage'; view.forceStage = 3; celebrate(3); later(0.6, () => view.pyro()); later(1.6, () => view.pyro()); }
  later(e.complete && !QUICK && !TRAILER ? 2.2 : 0, () => { if (app.game === g && g.over) open('finale'); });
  if (e.complete && !QUICK) banner('Sixty years of music', esc(ACT_NAMES[g.s.act]), '', 2.4);
}

// ------------------------------------------------------------ actions
function makeDraft() {
  const g = app.game, s = g.s, prev = app.lastDraft;
  const fm = g.formats();
  const f = prev && fm.some(x => x.i === prev.f) && !QUICK ? prev.f : (s.stats.releases ? bestFormat(g) : fm[0].i);
  const gi = s.deal?.g ?? prev?.g ?? s.genres[0];
  const owned = s.tech.filter(i => RESEARCH[i].kind === 'gear');
  // Keep the player's picks, add anything new and drop the oldest once the bonus is maxed out.
  const gear = prev ? [...new Set([...prev.gear, ...owned.filter(i => !prev.known.includes(i))])] : [...owned];
  if (!prev || gear.length > prev.gear.length) while (gear.length > Math.max(T.gearDefaultMax, prev?.gear.length ?? 0)) gear.shift();
  const t = prev ? (s.themes.find(t => `${gi},${t}` !== s.lastCombo && !g.knowsFit(gi, t)) ?? prev.t) : s.themes[0];
  const size = prev && g.sizeOk(prev.size).ok ? prev.size : 0;
  const d = { g: gi, g2: -1, t, f, size, gear, known: owned, aud: 0, n: g.freshTitle(t, Math.floor(Math.random() * 6)), seed: Math.floor(Math.random() * 65536), seq: 0, feat: null, epic: false };
  while (d.gear.length && g.costOf(d) > s.cash) d.gear.shift();
  return d;
}
const draftDesc = d => ({ g: d.g, g2: d.g2, t: d.t, seed: d.seed, n: d.n, score: 80, era: app.game.era, mix: packMix(app.game.s.sliders[d.g] ?? Array(9).fill(5)), fx: d.gear.reduce((a, i) => a | (1 << D.GEAR.indexOf(i)), 0) });
function editDraft(fn, audible = true) {
  fn(app.draft); sfx('select', { vol: 0.6 });
  if (audible && app.listeningKey === 'draft') { clearTimeout(app.demoT); app.demoT = setTimeout(() => { if (app.listeningKey === 'draft') { const d = draftDesc(app.draft); audio.play(d, { title: titleOf(d), sub: 'Demo', d }, { from: 'chorus' }); } }, 350); }
  renderModal();
}
function nextStage() {
  const g = app.game, j = g.s.job;
  if (j?.kind !== 'rec' || !j.wait || app.modal) return;
  if (prefs.quickSl && hasSliders(g, j)) { g.confirmStage(); return; }
  open('stage');
}
const hasSliders = (g, j) => !!g.s.sliders[j.g];
function updateFaders() {
  const j = app.game.s.job, ids = STAGES[j.stage].areas, tot = ids.reduce((a, i) => a + j.sl[i], 0) || 1;
  for (const a of ids) { setText($('so-' + a), Math.round(j.sl[a] / tot * 100) + '%'); const el = $('sl-' + a); el.value = j.sl[a]; el.style.setProperty('--p', j.sl[a] * 10 + '%'); }
  $('mixA').style.width = ids.reduce((a, i) => a + AREAS[i].soul * j.sl[i], 0) / tot * 100 + '%';
}
function catchAny() { const sp = app.game?.sparks[0]; if (sp) app.game.catchSpark(sp.id); return !!sp; }

const A = {
  close: () => close(),
  confirmed: () => { const fn = app.confirm.fn; app.stack = []; close(true); fn(); },
  help: () => open('help', { push: true }),
  settings: () => open('settings', { push: true }),
  rollLook: () => { app.draftNew.look = Math.floor(Math.random() * D.LOOKS); app.setupPop = view.t; sfx('select'); },
  rollName: () => { const d = app.draftNew; d.act = (d.act + 1 + Math.floor(Math.random() * (ACT_NAMES.length - 1))) % ACT_NAMES.length; setText($('setupName'), ACT_NAMES[d.act]); sfx('select'); },
  role: a => { app.draftNew.role = +a; app.setupPop = view.t; sfx('select'); renderModal(); },
  begin: () => {
    const seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 2 ** 31) >>> 0, g = new Game({ seed, ...app.draftNew, endTick: endTick() });
    if (QUICK) { g.s.cash = 60000; g.s.fans = 2000; g.s.muse = 40; } // test shortcut: a compressed career with a head start
    startGame(g, true);
  },
  dock: (a, el) => {
    const g = app.game;
    if (a === 'side') { toggleSide(); return; }
    if (g.over) return;
    if (a === 'compose') {
      if (g.s.job) return refuse(g.s.job.kind === 'rec' ? 'You’re already in the studio.' : 'Finish what you’re doing first.', el);
      if (!g.working.length) return refuse('Everyone is away training.', el);
      app.draft = makeDraft();
    }
    toggleSide(false); open(a);
  },
  filter: a => { app.filter = a; sfx('click'); renderModal(); },
  bookG: a => { app.bookG = +a; sfx('click'); renderModal(); },
  dGenre: a => editDraft(d => { d.g = +a; if (d.g2 === d.g) d.g2 = -1; d.seq = 0; }),
  dTheme: a => editDraft(d => { d.t = +a; d.seq = 0; d.n = app.game.freshTitle(d.t, d.n); }),
  dFuse: a => editDraft(d => { d.g2 = +a; }),
  dFmt: a => editDraft(d => { d.f = +a; }, false),
  dSize: (a, el) => { const r = app.game.sizeOk(+a); if (!r.ok) return refuse(r.why, el); editDraft(d => { d.size = +a; if (d.size < 2) d.epic = false; }, false); },
  dGear: a => editDraft(d => { a = +a; d.gear = d.gear.includes(a) ? d.gear.filter(i => i !== a) : [...d.gear, a]; }),
  dAud: a => editDraft(d => { d.aud = +a; }, false),
  dEpic: () => editDraft(d => { d.epic = !d.epic; }, false),
  dSeq: a => editDraft(d => { d.seq = +a; const x = app.game.s.songs.find(s => s.id === d.seq); if (x) Object.assign(d, { g: x.g, t: x.t, n: x.n, g2: -1 }); }),
  dFeat: (a, el) => { const L = app.link, id = +a; if (app.draft.feat?.id === id) return editDraft(d => { d.feat = null; }, false); if (!L.canFeature(id)) return refuse('Give your last guest a little time.', el); const p = L.others.find(o => o.id === id); editDraft(d => { d.feat = { id, name: p.a, look: p.l }; }, false); },
  dTitle: () => editDraft(d => { d.n = (d.n + 1) % 6; }, false),
  dListen: () => { const d = draftDesc(app.draft); listen('draft', d, titleOf(d), 'Demo'); renderModal(); },
  record: (a, el) => { const d = app.draft; if (app.listeningKey === 'draft') app.listeningKey = null; const r = app.game.startRelease({ ...d, feat: d.feat && { ...d.feat } }); if (!r.ok) return refuse(r.why, el); app.lastDraft = d; sfx('rec'); close(true); pump(); nextStage(); save(); },
  autoSl: () => { const g = app.game, j = g.s.job, b = bestSliders(j.g, j.g2); for (const i of STAGES[j.stage].areas) if (g.knowsArea(j.g, i)) g.setSlider(i, b[i]); sfx('select'); updateFaders(); },
  goStage: () => { close(true); app.game.confirmStage(); pump(); refreshHud(true); measureTargets(); },
  scrapAsk: () => ask('Scrap this release?', 'You’ll get about half the budget back.', 'Scrap it', () => { app.game.scrap(); pump(); save(); }),
  flow: (a, el) => { if (attempt(app.game.startFlow(), el, null)) pump(); },
  release: () => { if (app.game.release().ok) pump(); },
  afterReview: () => {
    if (!app.review.shown) return revealScore();
    const x = app.review.song; close(true);
    // Let the new song ring out for a while, then settle into the background.
    const key = app.listeningKey; later(14, () => { if (app.listeningKey === key && key === 'r' + x.id && !app.modal) stopListening(); });
    if (x.peak === 1) banner('Straight in at', 'Number 1!', esc(titleOf(x)), 2.6);
    if (app.game.s.stats.releases === 1) hintOnce('after1', 'Sales roll in over the coming months. Try Research or make another song.');
  },
  listen: a => { const x = app.game.s.songs.find(s => s.id === +a); if (!x) return; listen('r' + x.id, descOf(x), titleOf(x), `${ACT_NAMES[app.game.s.act]} · ${yearOf(x.at)}`); if (app.modal) renderModal(); renderSide(true); },
  hear: key => {
    if (key[0] === 'r') return A.listen(key.slice(1));
    if (key[0] === 's') { const e = app.link.chart.find(c => c.n === +key.slice(1)); if (!e) return; const d = unpackSong(e.s); listen(key, d, titleOf(d), e.by === app.link.me ? 'You' : ACT_NAMES[e.an]); }
    else { const [seed, g, t, n] = key.slice(1).split('.').map(Number), row = app.game.chart(20).find(r => r.seed === seed); const d = { g, t, seed, n, g2: -1, era: app.game.era, score: 80, mix: 170, fx: 0 }; listen(key, d, titleOf(d), row?.artist ?? 'On the chart'); }
    renderSide(true);
  },
  hype: (a, el) => { if (attempt(app.link.hype(+a), el, 'hype')) { app.net?.push(); bump($('s-muse')); renderSide(true); refreshHud(); } },
  research: (a, el) => { const [k, i] = a.split(':'); if (attempt(app.game.research(k, +i), el, 'buy')) { close(true); pump(); save(); } },
  gig: (a, el) => { if (attempt(app.game.startGig(+a), el, null)) { close(true); pump(); } },
  tour: (a, el) => { if (attempt(app.game.startTour(), el, null)) { close(true); pump(); } },
  rest: (a, el) => { if (attempt(app.game.rest(), el, null)) { close(true); pump(); } },
  promo: (a, el) => { if (attempt(app.game.promo(+a), el, 'hype')) { bump($('s-hype')); renderModal(); refreshHud(); } },
  deal: () => app.game.s.offer && open('deal'),
  sign: (a, el) => { if (attempt(app.game.acceptDeal(), el, 'cash')) { toast(`Signed with ${LABELS[app.game.s.deal.label]}`, { ic: 'deal', kind: 'good' }); close(true); save(); } },
  decline: () => { app.game.declineDeal(); close(true); },
  search: (a, el) => { if (attempt(app.game.search(+a), el, 'buy')) { renderModal(); $('hire-0')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
  hire: (a, el) => { if (attempt(app.game.hire(+a), el, null)) { pump(); renderModal(); save(); } },
  fireAsk: a => { const m = app.game.s.crew[+a]; if (app.game.s.job?.kind === 'rec') return refuse('Finish the release first.'); ask(`Let ${D.FIRST[m.first]} go?`, 'They’ll pack up their things and leave the band for good.', 'Let go', () => { attempt(app.game.fire(+a)); view.actors = []; open('band'); save(); }); },
  train: (a, el) => { const [i, k] = a.split(':').map(Number); if (attempt(app.game.train(i, k), el, 'buy')) { renderModal(); save(); } },
  move: (a, el) => { const r = app.game.canMove(); if (!r.ok) return refuse(r.why, el); close(true); app.game.move(); app.thumbs = {}; pump(); },
  choose: (a, el) => { const g = app.game, title = EVENTS[g.s.pending.i].title, r = g.choose(+a); if (!r.ok) return refuse(r.why, el); sfx(r.won === false ? 'bad' : r.won ? 'good' : 'select'); app.outcome = { ...r, title }; renderModal(true); refreshHud(true); save(); },
  rescue: () => { app.game.rescue(); sfx('cash'); close(true); save(); },
  retire: () => { app.game.retire(false); pump(); },
  retireAsk: () => ask('Retire from music?', `Your career ends here with a legacy of ${app.game.legacy.toLocaleString('en-US')}.`, 'Retire', () => A.retire()),
  toTitle: () => { save(); showTitle(); },
  endless: () => { app.game.keepPlaying(); view.forceScene = null; view.forceStage = null; close(true); progress.hold(); resumeNet(); save(); },
  again: () => { showTitle(); app.draftNew = newDraft(); open('setup'); },
  post: async () => {
    if (!app.canPost || app.posted === 'Posted!' || app.posting) return;
    app.posting = true; app.posted = 'Posting…'; renderModal();
    try { await app.client.board('legacy-v1').submit({ runId: app.runId, score: app.postScore, stats: {} }); app.posted = 'Posted!'; }
    catch { app.posted = ''; toast('Couldn’t confirm the score. Try again.', { ic: 'close', kind: 'bad' }); if (app.modal === 'finale') { renderModal(); modalNote('Score not confirmed. You can try again.'); } app.posting = false; return; }
    app.posting = false; if (app.modal === 'finale') renderModal();
  },
};
const endTick = () => (QUICK ? clamp(Math.round(+Q.get('quick')) || 34, 10, END_TICK) : END_TICK);
function toggleSide(on = !document.body.classList.contains('sideOpen')) {
  if (on === document.body.classList.contains('sideOpen')) return;
  document.body.classList.toggle('sideOpen', on); sfx(on ? 'open' : 'close', { vol: 0.6 }); if (on) renderSide(true);
}
app.thumb = i => {
  const k = i + '.' + app.game.era;
  if (!app.thumbs[k]) { const c = canvas(400, 250), x = c.getContext('2d'), [fx, fy, fw, fh] = ROOMS[i].front, z = Math.max(400 / fw, 250 / (fh - fy + 20)); x.fillStyle = '#2a1a40'; x.fillRect(0, 0, 400, 250); x.translate(200, 125); x.scale(z, z); x.translate(-(fx + fw / 2), -(fy + fh) / 2 - 10); paintRoom(x, i, { era: app.game.era, certs: [], awards: 0, gear: new Set() }); app.thumbs[k] = c.toDataURL('image/jpeg', 0.85); }
  return app.thumbs[k];
};

// ------------------------------------------------------------ hints & prefs
function hint(text, sec = 5) { if (!prefs.hints || TRAILER && !app.forceHint) return; const h = $('hint'); h.textContent = text; h.hidden = false; app.hintUntil = view.t + sec; }
function hintOnce(k, text) { if (prefs.seen[k] || !prefs.hints) return; prefs.seen[k] = 1; savePrefs(); hint(text); }
function applyPrefs() {
  document.documentElement.style.setProperty('--ui', prefs.large ? 1.15 : 1);
  document.body.classList.toggle('calm', !!prefs.calm);
  Object.assign(view.prefs, { shake: prefs.shake, flash: prefs.flash, motion: prefs.calm ? 0 : 1 });
  if (app.game) { app.game.autoSparks = prefs.autoSpark; app.game.assist = prefs.assist; }
  if (app.link) app.link.open = prefs.open;
  audio.applyPrefs();
  setHTML($('b-mute'), icon(prefs.muted ? 'mute' : 'sound')); $('b-mute').setAttribute('aria-pressed', String(prefs.muted));
}
function setSpeed(i) { if (i === app.speed) return; if (i === 0) app.prevSpeed = app.speed; app.speed = i; sfx('click'); refreshHud(); }

// ------------------------------------------------------------ input
document.addEventListener('click', e => {
  const el = e.target.closest?.('[data-act],[data-speed],[data-tab]');
  if (app.screen === 'title' && !audio.want && !TRAILER) setTimeout(titleMusic, 50);
  if (!el) { if (e.target.id === 'modal' && !app.noClose && app.downOnModal) close(); return; }
  app.idle = 0;
  if (el.dataset.speed !== undefined) return setSpeed(+el.dataset.speed);
  if (el.dataset.tab) { app.tab = el.dataset.tab; sfx('click'); $('sidePanel').scrollTop = 0; return renderSide(true); }
  A[el.dataset.act]?.(el.dataset.arg, el);
});
document.addEventListener('pointerdown', e => { app.downOnModal = e.target.id === 'modal'; app.kbd = false; }, true);
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.sl !== undefined && app.game?.s.job) { app.game.setSlider(+el.dataset.sl, +el.value); updateFaders(); audio.note('orb1', +el.value >> 1, { vol: 0.8 }); }
  const k = el.dataset.set; if (!k) return;
  if (el.type === 'checkbox') prefs[k] = el.checked; else { prefs[k] = el.value / 100; el.style.setProperty('--p', el.value + '%'); }
  applyPrefs(); savePrefs();
  if (k === 'online') { if (prefs.online) { if (!app.stack.includes('menu')) resumeNet(); } else app.net?.stop(); }
  if (k === 'bgm') { if (app.screen === 'title') prefs.bgm ? titleMusic() : audio.stop(); else bgm(); }
  if (k === 'large') layout();
  if (el.type === 'checkbox') sfx('click');
});
document.addEventListener('change', e => { if (e.target.dataset.set === 'sfx') sfx('good'); });

$('b-continue').onclick = () => { const s = savedRun(); if (s) startGame(new Game({ state: s, endTick: endTick() }), false); };
$('b-new').onclick = () => { const go = () => { app.draftNew = newDraft(); open('setup'); }; const s = savedRun(); if (s && !s.retired) ask('Start over?', `This replaces your ${yearOf(s.tick)} career with ${esc(ACT_NAMES[s.act])}.`, 'Start over', go); else go(); };
$('b-help').onclick = () => open('help');
$('b-settings').onclick = () => open('settings');
$('b-menu').onclick = () => open('menu');
$('b-mute').onclick = toggleMute;
$('b-sideClose').onclick = () => toggleSide(false);
$('pl-stop').onclick = () => { if (app.listeningKey) { stopListening(); renderSide(true); } else if (audio.want?.meta?.session) toggleMute(); else { prefs.bgm = false; savePrefs(); bgm(); toast('Background music off', { ic: 'mute', sub: 'Turn it back on in Settings.' }); } };
function toggleMute() { prefs.muted = !prefs.muted; applyPrefs(); savePrefs(); }

const KEYS = { KeyN: 'compose', KeyR: 'research', KeyG: 'work', KeyB: 'band', KeyU: 'studio', KeyD: 'records', KeyC: 'side' };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || TRAILER) return;
  if (e.target.closest?.('input[type=text],input[type=password],textarea,select,#labs-panel')) return;
  app.kbd = true; app.idle = 0;
  const k = e.code, onRange = e.target.type === 'range';
  if (app.screen === 'title' && !audio.want) setTimeout(titleMusic, 50);
  if (k === 'Escape') {
    e.preventDefault();
    if (app.modal) { if (!app.noClose) close(); else if (app.modal === 'stage' || app.modal === 'event' && !app.outcome) open('menu', { push: true }); }
    else if (document.body.classList.contains('sideOpen')) toggleSide(false);
    else if (app.screen === 'play' && !app.game.over) open('menu');
    return;
  }
  if (k === 'KeyM' && !e.repeat) return toggleMute();
  if (app.modal) {
    if ((k === 'Enter' || k === 'NumpadEnter') && !e.repeat && (onRange || !e.target.closest?.('button'))) { const b = $('card').querySelector('.cf .primary'); if (b) { e.preventDefault(); b.click(); } }
    if (app.modal === 'event' && /^Digit[1-3]$/.test(k)) $('opt-' + (k[5] - 1))?.click();
    if (k === 'Tab') trapFocus(e);
    return;
  }
  if (app.screen !== 'play' || e.repeat) { if (k === 'Space' && app.screen === 'play') e.preventDefault(); return; }
  const g = app.game;
  if (KEYS[k]) { if (k === 'KeyC' && innerWidth > 1100) { app.tab = app.tab === 'scene' ? 'chart' : app.tab === 'chart' ? 'news' : 'scene'; renderSide(true); } else A.dock(KEYS[k], $('d-' + KEYS[k])); }
  else if (k === 'Space') { e.preventDefault(); if (!catchAny() && e.target.closest?.('button')) return; pump(); }
  else if (k === 'KeyF') A.flow(null, $('b-flow'));
  else if (k === 'KeyP') setSpeed(app.speed ? 0 : app.prevSpeed || 1);
  else if (/^Digit[1-3]$/.test(k)) setSpeed(+k[5]);
  else if (k === 'Enter' && g.s.job?.stage >= 3 && !e.target.closest?.('button')) A.release();
  else if (k === 'KeyL') { const x = g.s.songs[g.s.songs.length - 1]; if (app.listeningKey) stopListening(); else if (x) A.listen(x.id); }
});
addEventListener('keyup', e => { if (e.code === 'Space' && app.screen === 'play' && !app.modal && !e.target.closest?.('#labs-panel')) e.preventDefault(); });
function trapFocus(e) {
  const f = [...$('card').querySelectorAll('button, input')].filter(x => x.offsetParent);
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
}

const cv = $('view');
cv.addEventListener('pointerdown', e => {
  if (app.screen !== 'play' || !view.frame || app.modal) return;
  app.idle = 0;
  const sp = view.sparkAt(e.clientX, e.clientY);
  if (sp) { app.game.catchSpark(sp.id); pump(); if ($('hint').textContent.includes('spark')) $('hint').hidden = true; return; }
  if (document.body.classList.contains('sideOpen')) return toggleSide(false);
  const i = view.memberAt(e.clientX, e.clientY);
  if (i >= 0) {
    view.poke(i); audio.note('orb1', i * 2 % 7, { vol: 1 });
    if (app.tapI === i && view.t - app.tapT < 0.45 && !app.game.over) { open('band'); app.tapI = -1; return; }
    app.tapI = i; app.tapT = view.t; view.hover = i; app.hoverUntil = view.t + 2;
  }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || app.screen !== 'play' || !view.frame) return;
  const sp = view.sparkAt(e.clientX, e.clientY), i = view.memberAt(e.clientX, e.clientY);
  view.hover = i; cv.classList.toggle('pointer', !!sp || i >= 0);
  view.lookAt = view.toWorld(e.clientX, e.clientY)[0];
});
cv.addEventListener('pointerleave', () => { view.hover = -1; view.lookAt = 0; });

// ------------------------------------------------------------ layout
function layout() {
  const w = innerWidth, h = innerHeight, narrow = w <= 760 || h <= 520;
  if (app.screen === 'title') { view.inset = narrow ? { l: 0, r: 0, t: 0, b: h * 0.3 } : { l: w * 0.3, r: -w * 0.05, t: h * 0.04, b: h * 0.02 }; return; }
  if (app.inset) { view.inset = app.inset; return; }
  const top = $('top').getBoundingClientRect().bottom, dock = h - $('dock').getBoundingClientRect().top;
  const root = document.documentElement.style;
  root.setProperty('--topH', top + 'px'); root.setProperty('--dockH', dock + 'px');
  if (narrow && w > h) view.inset = { l: app.game?.s.job ? 250 : 120, r: 0, t: top, b: dock };
  else if (narrow) { const ses = $('session').hidden ? 0 : $('session').offsetHeight + 8; view.inset = { l: 0, r: 0, t: top + (ses ? 10 : 70), b: dock + ses }; }
  else {
    const side = w > 1100 ? $('side').offsetWidth + 12 : 0;
    // Let the room tuck a little under the floating panels on tighter screens.
    const leftW = $('left').offsetWidth;
    view.inset = { l: w > 1500 ? leftW * 0.85 : leftW * 0.6, r: side * 0.9, t: top - 6, b: dock - 4 };
    if (app.modal === 'stage') view.inset = { l: 0, r: Math.min(620, w * 0.45), t: top, b: 20 };
  }
  requestAnimationFrame(measureTargets); measureTargets();
}
addEventListener('resize', () => { view.resize(); layout(); });

// ------------------------------------------------------------ main loop
function drawSetup() {
  const c = $('setupCv'); if (!c) return;
  const x = c.getContext('2d'), d = app.draftNew, pop = Math.max(0, 1 - (view.t - (app.setupPop ?? -9)) * 4);
  x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, 220, 270);
  const inst = D.ROLES[d.role].inst, b = view.t * 2;
  drawPerson(x, inst === 'guitar' || inst === 'bass' ? 122 : 110, 258, inst === 'keys' || inst === 'deck' || inst === 'drums' ? 0.92 : 1, lookOf(d.look, 0), { t: view.t, inst, mode: 'play', play: 1, beat: b % 1, bar: b | 0, hit: Math.exp(-(b % 1) * 5), sing: inst === 'mic' ? 0.5 + Math.sin(view.t * 8) * 0.4 : 0, color: '#e8453c', squash: Math.sin(pop * 9) * 0.08 * pop });
}
function step(dt) {
  for (let i = 0; i < app.timers.length; i++) if (app.timers[i].at <= view.t) { const [t] = app.timers.splice(i--, 1); t.fn(); }
  const g = app.game;
  if (g && app.screen === 'play') {
    const held = !!app.modal || app.hold;
    // The calendar waits for a newcomer to make their first move.
    const fresh = !g.s.tick && !g.s.job && !g.s.lab && !g.s.stats.releases && !g.s.tech.length;
    const rate = held || fresh ? 0 : (app.speed ? T.speeds[app.speed - 1] : 0) * app.rate;
    if (app.auto && !held) botStep(g, 1);
    if (rate > 0) {
      // Long frames in test fast-forward still visit every pulse.
      let left = dt * rate; const chunk = T.tickSec / T.pulsesPerTick * 4;
      while (left > 1e-6) { const c = Math.min(left, chunk); g.advance(c); left -= c; if (g.blocked) break; if (app.auto) botStep(g, 1); }
      g.feel(dt * (app.speed > 1 ? 1.3 : 1) * (QUICK ? 3 : 1));
    }
    if (!PAUSING.has(app.modal)) app.link.update(dt);
    app.net?.update(dt);
    pump();
    if (!app.modal && !g.over) {
      const p = g.s.pending;
      if (app.queue.length) app.queue.shift()();
      else if (p?.kind === 'event') { sfx('event'); open('event'); }
      else if (p?.kind === 'debt') { sfx('bad'); open('debt'); }
      else if (p?.kind === 'awards') g.dismiss();
      else nextStage();
    }
    // eased counters
    for (const k of ['cash', 'fans']) { const tgt = g.s[k], cur = app.shown[k]; app.shown[k] = Math.abs(tgt - cur) < 1 || !T.feel.countUp ? tgt : cur + (tgt - cur) * (1 - Math.exp(-dt * 9)); if (Math.abs(tgt - app.shown[k]) < Math.max(1, Math.abs(tgt) * 0.0005)) app.shown[k] = tgt; }
    setText($('cash'), money(Math.round(app.shown.cash))); setText($('fans'), num(Math.round(app.shown.fans)));
    app.hudClock -= dt; app.sideClock -= dt;
    if (app.hudClock <= 0) { app.hudClock = 0.1; refreshHud(); }
    if (app.sideClock <= 0) { app.sideClock = 0.5; if ($('side').offsetParent || innerWidth > 1100) renderSide(); measureTargets(); }
    if (!held) {
      app.idle += dt; app.saveClock += dt;
      if (app.saveClock > T.autosaveSec) save();
      if (!g.s.job && !g.s.stats.releases && app.idle > 4 && view.t > 0) { if (!app.toldFirst) { app.toldFirst = true; hint('Press “New song” to write your first hit.', 7); } }
      if (!g.s.job && app.idle > T.hintIdleSec) { app.idle = 0; hint(g.s.cash < g.costOf({ f: g.formats()[0].i }) ? 'Short on cash? Open Gigs to earn some.' : g.canMove().ok ? 'You can move to a bigger studio!' : 'The studio is quiet. Time for a new song?'); }
      if (!app.speed && app.idle > 6) { app.idle = 0; hint('The clock is on hold. Press play to carry on.'); }
    }
    if (app.hintUntil && view.t > app.hintUntil) { $('hint').hidden = true; app.hintUntil = 0; }
    if (app.hoverUntil && view.t > app.hoverUntil) { view.hover = -1; app.hoverUntil = 0; }
  }
  let music = app.fakeMusic?.() ?? null;
  if (!music && audio.playing && audio.cur) music = { map: audio.cur.map, pos: audio.pos(), g: audio.cur.desc.g, listen: !!app.listeningKey };
  view.dt = dt; view.update(dt, music);
  if (!app.skipDraw) { view.draw(); drawViz(music); if (app.modal === 'setup') drawSetup(); }
}
function drawViz(music) {
  if ($('player').hidden) return;
  const c = $('pl-viz').getContext('2d'), sp = audio.spectrum(24) ?? Array.from({ length: 24 }, (_, i) => music ? 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7 + view.t * 7) * Math.exp(-((music.pos * 2) % 1) * 2)) : 0.08);
  c.clearRect(0, 0, 160, 28);
  const col = GENRES[music?.g ?? 0].color; c.fillStyle = col;
  sp.forEach((v, i) => { const h = Math.max(2, v * 28); c.fillRect(i * 6.67, 28 - h, 4.5, h); });
}

// ------------------------------------------------------------ boot
for (const e of document.querySelectorAll('[data-ic]')) e.innerHTML = icon(e.dataset.ic);
$('sp-0').innerHTML = icon('pause'); $('sp-1').innerHTML = icon('play'); $('b-menu').innerHTML = icon('menu'); $('b-sideClose').innerHTML = icon('close');
applyPrefs();
Object.assign(app, { A, open, close, startGame, showTitle, step, pump, refreshHud, renderSide, renderModal, layout, banner, toast, celebrate, listen, stopListening, makeDraft, revealScore, hint, Game, autoplay, botStep, save, later });

if (TRAILER) {
  import('./trailer.js').then(m => m.direct(app));
} else {
  let last = performance.now(), slow = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(0.1, Math.max(0, raw));
    // Drop resolution if frames run long for a while.
    slow = raw > 0.034 ? slow + raw : Math.max(0, slow - raw * 0.5);
    if (slow > 4 && view.quality > 0.6 && view.dpr > 1) { view.quality -= 0.25; slow = 0; view.resize(); }
    step(dt);
  };
  lifecycle(() => { if (app.screen === 'play') { save(); app.net?.pause(); } }, () => { last = performance.now(); if (app.screen === 'play' && !PAUSING.has(app.modal)) resumeNet(); });
  showTitle();
  requestAnimationFrame(frame);
  Promise.all([document.fonts.load('20px Shrikhand'), document.fonts.load('700 20px Outfit')]).catch(() => {}).then(() => { view.bgKey = ''; layout(); });
  document.body.dataset.ready = '1';
  progress.mount({ hosts: [$('labsHost')], boards: { 'legacy-v1': 'Career legacy' }, describe,
    apply: () => { if (app.screen === 'title') { refreshTitle(); attract(); } },
    ready: client => { app.client = client; app.net = new Net(client, s => { if (s !== 'view') { renderSide(true); syncBody(); } }); if (!PAUSING.has(app.modal)) resumeNet(); } });
  if (DEBUG && Q.has('auto')) app.auto = true;
}
