// Boot, flow between screens, saving and the main loop.
import { Game, flush } from '../core/game.js';
import { CHAPTERS, ACTS, chapterIndex, chapterInfo } from '../core/chapters.js';
import { STAGES, ACT_MODELS, LOADERS, loadChapter, fixture } from '../core/registry.js';
import { makeEnv } from '../core/autoplay.js';
import { TUNE } from '../core/tuning.js';
import { N, BOARD, RUMBLE_BOARD, validSave } from '../core/net.js';
import { fresh, encode, decode, BLANK, checkpoint, complete, recordRumble, totals, flair, describe, createJournal } from '../core/save.js';
import { Coop, peerColor } from '../core/coop.js';
import { Rumble, RUMBLE_HEROES } from '../core/rumble.js';
import { speakerName } from '../core/ids.js';
import { createView } from './view.js';
import { createAudio } from '../audio/index.js';
import { Controls } from './controls.js';
import { Hud } from './hud.js';
import { Link } from './live.js';
import { Menus, $, el, fmt, clock } from './menu.js';
import { store, loadSettings, saveSettings, TIERS, CAPTIONS } from './settings.js';
import { backdrop } from './backdrop.js';
import { assets } from './assets.js';

const Q = new URLSearchParams(location.search), CAPTURE = Q.has('trailer'), AUTO = Q.has('auto'), QUICK = Q.has('quick');
// Scripted runs leave progress alone unless asked to keep it.
const KEEP = !CAPTURE && (Q.has('save') || !(AUTO || QUICK));
const settings = loadSettings(CAPTURE);
let forced = TIERS.includes(Q.get('q')) ? Q.get('q') : null;
if (Q.has('solo')) settings.online = false;
fixture.on = Q.has('fixture');
const app = (window.__S2__ = { settings, g: null, V: null, screen: 'loading', chapter: null, save: fresh(), run: null });
const audio = (app.audio = createAudio({ capture: CAPTURE, assets }));
const sfx = (n, vol = 0.7, rate = 1) => { try { audio.sound(n, { vol, rate }); } catch {} };
const coarse = matchMedia('(pointer: coarse)').matches;
const focus = id => { if (!coarse) $(id)?.focus({ preventScroll: true }); };

// ------------------------------------------------------------ screens
const SCREENS = { title: 'title', paused: 'pausemenu', result: 'result' };
function show(s) {
  app.screen = s; document.body.dataset.screen = s;
  for (const [k, id] of Object.entries(SCREENS)) $(id).hidden = k !== s;
  $('loading').hidden = s !== 'loading'; document.body.classList.remove('veil');
  $('hud').hidden = !(s === 'play' || s === 'paused') || !!app.hideHud; $('pause').hidden = s !== 'play';
  if (s !== 'play') { app.controls.clear(); app.controls.unlock(); $('touch').hidden = true; }
  else document.activeElement?.blur?.();
}
const TIPS = ['Ogres have layers. So does this loading screen.', 'Poke around odd corners. Secrets pay well.', 'Dodge just as a foe swings.', 'Hold Skip to pass a cutscene. Story so far keeps what you missed.',
  'Every scene is a checkpoint. Leave whenever you like.', 'Cheer on other travellers to fill the shared meter.', 'Press as the bar crosses the bright band for a perfect hit.', 'In Far Far Away, even the traffic wardens wear armour.'];
let loadBase = 0, loadFrom = 0;
function loading(kicker, title) {
  $('loadkicker').textContent = kicker; $('loadtext').textContent = title; $('loadtip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  loadBase = 0.08; loadFrom = assets.progress.done; progress();
}
function progress() {
  const P = assets.progress, total = P.total - loadFrom, f = total > 0 ? (P.done - loadFrom) / total : 0;
  loadBase = Math.max(loadBase, Math.min(0.95, 0.1 + f * 0.8)); $('loadfill').style.width = (loadBase * 100).toFixed(0) + '%';
}
assets.progress.onchange = progress;
function fatal(msg) { $('errmsg').textContent = msg; $('error').hidden = false; $('loading').hidden = true; app.screen = document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }

// ------------------------------------------------------------ progress
const nowhere = () => ({ data: BLANK, start() {}, finish() {}, checkpoint() {}, menu() {}, hold() {} });
let journal = createJournal(nowhere(), { read: () => null, write() {} });
function adopt(d) {
  app.save = decode(d) || fresh(); const x = journal.extra;
  if (x && x.c === app.save.ch && x.s === app.save.scene) { if (x.vars && typeof x.vars === 'object') app.save.vars = x.vars; if (x.memo && typeof x.memo === 'object') app.save.memo = x.memo; }
}
const packed = () => { const s = app.save, x = { c: s.ch, s: s.scene, vars: s.vars, memo: s.memo }; let big = true; try { big = JSON.stringify(x).length > 20000; } catch {} return [encode(s), big ? undefined : x]; };
const persist = () => { if (KEEP) journal.checkpoint(...packed()); };

// ------------------------------------------------------------ loading a run
let chain = Promise.resolve(), gen = 0, back = null;
const serial = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
function teardown() {
  app.coop?.unbind();
  if (app.g) { app.g.tap = null; app.g.stop(); app.g = null; }
  if (back) { back.stop(); back = null; }
  document.body.classList.remove('diorama');
  if (app.voicedCh) { try { audio.unload(app.voicedCh); } catch {} app.voicedCh = null; }
  app.V.sweep();
}
const env = () => makeEnv({ loadStage: (g, d, p) => app.V.loadStage(g, d, p), voice: (c, l) => audio.duration(c, l), mouth: l => audio.mouth(l) });
async function settle(g) { for (let i = 0; i < 5; i++) { while (g.loading) await g.loading; await flush(); } }
const goLive = () => { if (app.coop?.g && app.coop.g === app.g && settings.online && !document.hidden) app.link.attach(); };

// load(id | chapter, scene, gameOptions, run)
async function load(id, scene = 0, o = {}, run = {}) {
  const my = ++gen, info = chapterInfo(typeof id === 'string' ? id : id.id);
  app.menus?.closeAll(); clearTimeout(app.endT); app.ending = false;
  loading(info ? `Chapter ${chapterIndex(info.id) + 1}` : run.rumble ? 'Royal Rumble' : 'Once upon a time', info?.title || run.title || 'Turning the page');
  show('loading'); audio.pause(false);
  return serial(async () => {
    if (my !== gen) return null;
    teardown(); audio.stopAll(); delete $('hud').dataset.at;
    const ch = typeof id === 'string' ? await loadChapter(id) : id; app.chapter = ch.id;
    const ci = chapterIndex(ch.id);
    const g = new Game(env(), { auto: AUTO, quick: QUICK, seed: +(Q.get('seed') || 1), difficulty: settings.difficulty, aspect: innerWidth / innerHeight, hints: settings.hints, autoMash: settings.assist, ...o });
    app.g = g; app.controls.bind(g); hud.reset();
    const R = (app.run = { ch: ci, id: ch.id, skipped: 0, full: scene === 0 ? 1 : 0, log: [], fails: 0, ...run });
    if (run.tally) { for (const k in g.stats) g.stats[k] = run.tally[k] || 0; R.skipped = run.tally.skipped || 0; R.full = run.tally.full || 0; }
    g.tap = e => tap(g, e);
    if (app.coop && (ci >= 0 || R.rumble || Q.has('live'))) app.coop.bind(g, { rumble: R.rumble, ch: ci >= 0 ? ci : 31 });
    const voice = ci >= 0 || ch.voiced ? ch.id : null;
    await Promise.all([app.V.preload(ch), voice && Promise.resolve().then(() => audio.load(voice)).then(() => { app.voicedCh = voice; }, e => console.warn('voices', e))]);
    loadBase = Math.max(loadBase, 0.6); progress();
    g.post.fade = CAPTURE ? 0 : 1;
    await g.start(ch, scene); await settle(g);
    if (my !== gen) return g;
    if (info && !CAPTURE) g.banner(info.title, scene ? g.scene?.title || '' : `Chapter ${ci + 1}`, 3.5);
    applySpeed();
    show('play'); last = performance.now(); acc = 0;
    goLive();
    return g;
  }).catch(e => { console.error(e); if (my === gen) fatal(`This chapter would not open (${e.message}). Check your connection and try again.`); throw e; });
}
const tally = g => ({ ...g.stats, skipped: app.run.skipped, full: app.run.full });
function tap(g, e) {
  const R = app.run; if (g !== app.g || !R) return;
  if (app.coop?.g === g) app.coop.tap(e);
  switch (e.type) {
    case 'scene':
      R.at = { ...g.stats }; R.skippedAt = R.skipped;
      if (R.ch >= 0 && !CAPTURE) { checkpoint(app.save, R.ch, e.index, tally(g), g.saved, g.memo); persist(); R.saved = `${R.ch}.${e.index}`; }
      break;
    case 'line': case 'lineSkipped': if (e.line?.text && !e.bark && e.chapter !== 'barks') { R.log.push({ who: e.line.name || speakerName(e.line.who), text: e.line.text }); if (R.log.length > 80) R.log.shift(); } break;
    case 'sound': if (settings.captions && CAPTIONS[e.name]) hud.caption(CAPTIONS[e.name]); break;
    case 'hit': if (e.target === g.player) app.controls.buzz(60, 0.7); else if (e.src === g.player && e.heavy) app.controls.buzz(25, 0.4); break;
    case 'fail': R.fails++; break;
  }
}

function begin(i, scene = 0, resume = false) {
  const S = app.save, memo = JSON.parse(JSON.stringify(S.memo || {}));
  bank(); sfx('page_turn');
  if (KEEP) journal.start(BOARD);
  return load(CHAPTERS[i].id, scene, { memo, vars: resume ? S.vars : undefined }, resume ? { tally: S.tally } : {}).catch(() => {});
}
function rumble(hero = settings.hero) {
  hero = RUMBLE_HEROES[hero] ? hero : 0; settings.hero = hero; saveSettings(settings); bank();
  const R = new Rumble({ hero, seed: +(Q.get('seed') || (Date.now() % 99991)) });
  if (KEEP) journal.start(RUMBLE_BOARD);
  return load(R.chapter(), 0, {}, { rumble: R, title: RUMBLE_HEROES[hero].name }).catch(() => {});
}
function sandbox(id, o = {}) {
  const def = STAGES[id]; if (!def) throw new Error('unknown stage ' + id);
  const marks = Object.keys(def.marks || {}), cast = String(o.cast || Q.get('cast') || 'shrek,donkey').split(',').filter(Boolean);
  return { id: 'sandbox', lines: {}, stages: [id], cast, scenes: [{ id: 'look', stage: id, variant: o.variant ?? Q.get('variant') ?? '', async run(g) {
    if (cast[0]) g.hero(cast[0], marks[0] || [0, 0, 0], { kit: 'auto' });
    cast.slice(1).forEach((c, i) => g.spawn('npc' + i, c, g.player.at(1.6 * (i + 1) * (i % 2 ? -0.6 : 1), 0, 2.5)));
    await g.until(() => false);
  } }] };
}

// ------------------------------------------------------------ title
function refreshTitle() {
  const S = app.save, c = CHAPTERS[S.ch], t = totals(S);
  $('play').firstChild.textContent = S.started ? 'Continue' : 'Once upon a time';
  $('playsub').textContent = S.started ? `Chapter ${S.ch + 1}: ${c.title}${S.scene ? ` · scene ${S.scene + 1}` : ''}` : `Begin with ${c.title}`;
  $('play').dataset.at = S.started ? `${S.ch}.${S.scene}` : '';
  $('chapsub').textContent = t.done ? `${t.done} of ${t.of} finished · ${t.stars} ★` : `All ${t.of} chapters, open from the start`;
  $('rumblesub').textContent = S.rumble ? `Best ${fmt(S.rumble)} · ${S.wave} of ${N.waves} waves` : 'Eight waves of slapstick, solo or with friends';
  $('record').textContent = [t.score && `${fmt(t.score)} points`, S.coins && `${fmt(S.coins)} coins`, S.secrets && `${S.secrets} secret${S.secrets === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
}
function bank() { const R = app.run?.rumble; if (R && R.score > 0 && !app.run.banked) { app.run.banked = true; recordRumble(app.save, R.score, R.cleared); persist(); } }
function title() {
  bank(); const my = ++gen; clearTimeout(app.endT); app.ending = false;
  app.menus.closeAll(); app.link.leave(); app.coop.unbind();
  if (app.g) { app.g.tap = null; app.g.stop(); }
  app.run = null; delete $('hud').dataset.at; document.body.style.setProperty('--bars', 0);
  audio.pause(false); audio.stopAll(); audio.music('title');
  journal.menu(); refreshTitle(); app.menus.tab = null;
  show('title'); focus('play');
  serial(async () => {
    if (my !== gen) return;
    teardown();
    if (app.V.q.level < 1 || Q.has('plain')) return;
    const S = app.save, set = S.stars[CHAPTERS.length - 1] ? 3 : Math.max(0, ACTS.findIndex(a => a.id === CHAPTERS[S.ch].act));
    const ch = backdrop(set, freeSpace), g = new Game(env(), { seed: 3, quiet: true, aspect: innerWidth / innerHeight });
    try {
      await app.V.preload(ch); if (my !== gen) return;
      await g.start(ch, 0); await settle(g);
      if (my !== gen || g.state !== 'play') { g.stop(); return; }
      hush(g); back = g; app.V.frame(g, 1 / 60, 1 / 60); document.body.classList.add('diorama');
    } catch (e) { console.warn('backdrop', e); }
  });
}
const hush = g => { g.events = g.events.filter(e => !/^(music|sound|line|ambience)$/.test(e.type)); };
let space = { tall: false, mid: 0.68, size: 0.5 }, spaceAt = -1e9;
function freeSpace() {
  const now = performance.now(); if (now - spaceAt < 500) return space; spaceAt = now;
  const r = document.querySelector('.titlebox').getBoundingClientRect(), tall = innerHeight > innerWidth * 1.05;
  space = tall ? { tall, size: Math.max(0.25, r.top / innerHeight), mid: Math.max(0.14, r.top / innerHeight / 2) } : { tall, size: 1 - r.right / innerWidth, mid: Math.min(0.75, (r.right / innerWidth + 1) / 2) };
  return space;
}

// ------------------------------------------------------------ pause
function pause() {
  if (app.screen === 'paused') { if (performance.now() - (app.lockPause || 0) > 300) resume(); return; }
  if (app.screen !== 'play' || CAPTURE || app.ending || !app.g) return;
  const g = app.g, R = app.run, c = CHAPTERS[R.ch];
  show('paused'); audio.pause(true);
  $('pausekick').textContent = c ? `Chapter ${R.ch + 1} · ${c.title}` : R.rumble ? 'Royal Rumble' : '';
  $('pausenote').textContent = R.rumble ? `Wave ${R.rumble.wave + 1} of ${N.waves}.${R.rumble.crew ? ' Your friends fight on while you rest.' : ''}` : (g.ui.goal || g.scene?.title || c?.blurb || '').replace(/\{(\w+)\}/g, (_, a) => g.input.label(a));
  $('skipscene').hidden = $('recap').hidden = !!R.rumble; $('restart').textContent = R.rumble ? 'Start over' : 'Restart scene';
  $('quit').textContent = c && KEEP ? 'Save and quit' : 'Quit to menu';
  const others = app.coop.g === g ? app.coop.peers.filter(p => !app.coop.sameScene(p) && (CHAPTERS[p.ch] || p.ch === N.rumble)) : [];
  $('joinlist').replaceChildren(...others.map(p => el('button', { class: 'join', style: `--c:${peerColor(p.id)}`, onclick: () => (p.ch === N.rumble ? rumble() : begin(p.ch, p.scene)) },
    el('b', {}, `Join ${p.name}`), el('small', {}, p.ch === N.rumble ? 'Royal Rumble' : `${CHAPTERS[p.ch].title} · scene ${p.scene + 1}`))));
  app.link.leave();
  focus('resume');
}
function resume() {
  if (app.screen !== 'paused') return;
  app.menus.closeAll(); show('play'); audio.pause(false); last = performance.now(); acc = 0; goLive();
}
function retry() {
  const g = app.g, R = app.run; if (!g) return;
  if (R.at && !R.rumble) Object.assign(g.stats, R.at, { fails: g.stats.fails, time: g.stats.time });
  R.skipped = R.skippedAt || 0; R.banked = false; app.ending = false;
  if (R.rumble && KEEP) journal.start(RUMBLE_BOARD);
  g.difficulty = settings.difficulty; g.retry(); hud.reset();
  if (app.screen === 'paused') resume(); else { show('play'); last = performance.now(); acc = 0; goLive(); }
}
function skip() {
  const g = app.g; if (!g) return; app.run.skipped++; app.ending = false;
  if (app.screen === 'paused') resume(); else { show('play'); last = performance.now(); }
  g.state = 'play'; g.skipScene();
}

// ------------------------------------------------------------ results
let roll = 0;
function countUp(n) {
  cancelAnimationFrame(roll); const out = $('rscore'), t0 = performance.now(), dur = QUICK ? 1 : TUNE.countUpSec * 1000; let tickAt = 0;
  const f = now => { const u = Math.min(1, Math.max(0, (now - t0) / dur)); out.textContent = fmt(n * (1 - (1 - u) ** 3)); if (u < 1) { if (now - tickAt > 70 && n) { tickAt = now; sfx('tick', 0.25); } roll = requestAnimationFrame(f); } };
  f(t0);
}
function result(o) {
  const box = $('result'); box.dataset.kind = o.kind; box.dataset.score = o.score ?? 0; box.dataset.stars = o.stars ?? 0;
  $('rkick').textContent = o.kicker || ''; $('rtitle').textContent = o.title; $('rtext').textContent = o.text || '';
  $('rstars').hidden = o.stars === undefined; $('rstars').setAttribute('aria-label', `${o.stars || 0} of 3 stars`);
  $('rstars').replaceChildren(...[0, 1, 2].map(i => {
    const on = i < (o.stars || 0), at = 0.3 + i * TUNE.starGapSec;
    if (on && !QUICK) setTimeout(() => app.screen === 'result' && sfx('coin', 0.6, 1 + i * 0.25), at * 1000);
    return el('i', { class: on ? 'on' : '', style: `animation-delay:${at}s` }, on ? '★' : '☆');
  }));
  $('rscore').hidden = o.score === undefined; if (o.score !== undefined) countUp(o.score);
  $('rstats').replaceChildren(...(o.stats || []).filter(Boolean).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))]));
  const shown = performance.now();
  for (const id of ['next', 'retry', 'again', 'easier', 'skipfail', 'tomenu']) {
    const b = $(id), a = o[id]; b.hidden = !a;
    b.onclick = a ? () => { if (performance.now() - shown < TUNE.resultGuardMs && !QUICK) return; sfx('ui_ok'); a(); } : null;
  }
  if (o.next) { $('next').firstChild.textContent = o.nextLabel || 'Continue'; $('nextsub').textContent = o.nextSub || ''; }
  if (o.retry) $('retry').lastChild.textContent = o.retrySub || 'From the start of this scene';
  show('result'); focus(o.next ? 'next' : o.retry ? 'retry' : 'tomenu');
}
function finish(g) {
  const R = app.run, won = g.state === 'done', ranked = KEEP && settings.difficulty > 0 && settings.speed >= 1;
  if (g.state === 'error') return result({ kind: 'error', kicker: 'A page is torn', title: 'Something went wrong', text: Q.has('debug') || AUTO ? String(g.error?.stack || g.error) : 'This scene stumbled. Try it again or skip ahead.', retry, skipfail: R.rumble ? null : skip, tomenu: title });
  if (R.rumble) {
    const M = R.rumble, r = recordRumble(app.save, M.score, M.cleared); R.banked = true;
    if (KEEP) journal.finish(ranked && M.score > 0 ? Math.min(N.score, M.score) : null, ...packed());
    app.link.leave();
    return result({ kind: won ? 'won' : 'lost', kicker: 'Royal Rumble', title: won ? 'Champion of Far Far Away!' : 'Flattened!', score: M.score,
      text: r.improved && r.before ? `A new best, up from ${fmt(r.before)}.` : r.before ? `Your best is ${fmt(r.before)}.` : won ? 'The forecourt is yours.' : 'Shake it off and have another go.',
      stats: [['Waves cleared', `${M.cleared} / ${N.waves}`], ['Foes bonked', M.kos], ['Best combo', g.stats.combo], ['Time', clock(g.stats.time)]],
      retry, retrySub: 'Fight again from wave 1', tomenu: title });
  }
  const c = CHAPTERS[R.ch];
  if (!won) return result({ kind: 'lost', kicker: c?.title || '', title: 'Oh, bother!', text: g.failText, retry, skipfail: skip, tomenu: title,
    easier: R.fails >= 2 && settings.difficulty > 0 ? () => { settings.difficulty = 0; applySettings('difficulty'); retry(); } : null });
  const t = tally(g), stats = [['Time', clock(t.time)], t.coins && ['Coins', t.coins], t.kos && ['Foes bonked', t.kos], t.perfect && ['Perfect hits', t.perfect], t.tries && ['Flair', `${Math.round(flair(t) * 100)}%`], t.secrets && ['Secrets', t.secrets], t.combo > 2 && ['Best combo', t.combo], t.fails && ['Retries', t.fails]];
  if (!c) return result({ kind: 'won', kicker: 'Well done', title: 'Complete', score: t.score, stats, next: title, nextLabel: 'Back to menu', again: () => load(g.chapter).catch(() => {}) });
  const r = complete(app.save, R.ch, t, g.memo);
  if (KEEP) journal.finish(ranked && t.full && !t.skipped ? r.score : null, ...packed());
  sfx(r.last ? 'fanfare' : 'success');
  const nx = CHAPTERS[R.ch + 1], T = totals(app.save);
  const why = r.stars === 3 ? 'Told with real flair!' : t.skipped ? 'Play every scene to earn more stars.' : r.stars === 1 ? `Finish with ${TUNE.starMaxFails} retries or fewer for a second star.` : t.fails > 1 ? 'Finish with one retry at most for the third star.' : 'Sharper timing, cleaner challenges, coins or a secret earn the third star.';
  result({ kind: 'won', kicker: r.last ? 'The end' : `Chapter ${R.ch + 1} complete`, title: r.last ? 'Happily Ever After' : c.title, stars: r.stars, score: r.score,
    text: [r.last ? `You have ${T.stars} of ${T.of * 3} stars across ${T.done} chapters.` : '', !r.first && r.improved ? `New best! Up from ${fmt(r.before)}.` : !r.first && r.before > r.score ? `Your best is ${fmt(r.before)}.` : '', why].filter(Boolean).join(' '),
    stats, next: nx ? () => begin(R.ch + 1) : title, nextLabel: nx ? 'Continue' : 'Back to the swamp', nextSub: nx ? `Chapter ${R.ch + 2}: ${nx.title}` : '', again: () => begin(R.ch), tomenu: nx ? title : null });
}

// ------------------------------------------------------------ settings
function applySpeed() { if (app.g && !CAPTURE) app.g.userSpeed = settings.speed; }
function applySettings(k) {
  const C = app.controls, S = settings;
  Object.assign(C, { sens: S.sens, invert: S.invert, assist: S.assist, rumble: S.rumble, autoRun: S.autoRun });
  if (!k || k === 'keys') C.remap(S.keys);
  document.documentElement.style.setProperty('--ts', S.textScale);
  document.body.classList.toggle('calm', S.motion < 0.5);
  try { audio.volumes({ music: S.music, sfx: S.sfx, voice: S.voice }); } catch (e) { console.warn(e); }
  app.session?.mute(S.muted);
  if (k === 'tier') { forced = null; try { app.V.R.setTier(S.tier); } catch (e) { console.warn(e); } }
  if (app.g && !CAPTURE) { app.g.opts.hints = S.hints; app.g.opts.autoMash = S.assist; if (k === 'difficulty') app.g.difficulty = S.difficulty; applySpeed(); }
  if (k && !CAPTURE) saveSettings(S);
}

// ------------------------------------------------------------ gamepad in menus
let padPrev = [], padT = 0;
function padMenu(now) {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p?.connected) : null; if (!gp) return;
  const on = i => !!gp.buttons[i]?.pressed, hit = i => on(i) && !padPrev[i];
  const scope = document.querySelector('dialog[open]') || $(SCREENS[app.screen]);
  if (scope) {
    const items = [...scope.querySelectorAll('button, input')].filter(e => !e.disabled && e.getClientRects().length), cur = items.indexOf(document.activeElement);
    const dy = (on(13) || gp.axes[1] > 0.6 ? 1 : 0) - (on(12) || gp.axes[1] < -0.6 ? 1 : 0), dx = (on(15) || gp.axes[0] > 0.6 ? 1 : 0) - (on(14) || gp.axes[0] < -0.6 ? 1 : 0);
    if ((dx || dy) && now > padT && items.length) {
      padT = now + 220; app.controls.setDevice('pad'); const a = document.activeElement;
      if (dx && a?.type === 'range') { dx > 0 ? a.stepUp() : a.stepDown(); a.dispatchEvent(new Event('input')); }
      else { const n = items[cur < 0 ? 0 : (cur + (dy || dx) + items.length) % items.length]; n.focus(); n.scrollIntoView({ block: 'nearest' }); sfx('ui_move', 0.4); }
    }
    if (!dx && !dy) padT = 0;
    if (hit(0)) { app.controls.setDevice('pad'); (cur >= 0 ? items[cur] : items[0])?.click(); }
    else if (hit(1)) { if (scope.tagName === 'DIALOG') scope.close(); else if (app.screen === 'paused') resume(); }
    else if (hit(9) && app.screen === 'paused') resume();
  }
  padPrev = gp.buttons.map(b => b.pressed);
  app.controls.prevPad = [...padPrev];
}

// ------------------------------------------------------------ loop
let last = 0, acc = 0, busy = false, hud, veilT = 0;
async function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (app.screen !== 'play') {
    padMenu(now);
    if (app.screen === 'title' && back && !busy && !document.hidden) { busy = true; try { back.step(dt || 1 / 60); await flush(); if (back) { hush(back); app.V.frame(back, dt, dt); } } finally { busy = false; } }
    return;
  }
  const g = app.g; if (busy || !g) return; busy = true;
  try {
    acc = Math.min(acc + dt, TUNE.stepSec * TUNE.maxCatchUpSteps); let n = 0; const mul = g.quick ? 4 : 1;
    while (acc >= TUNE.stepSec - 1e-4) { for (let i = 0; i < mul; i++) { app.controls.poll(g); g.step(TUNE.stepSec); await flush(); } acc -= TUNE.stepSec; n += mul; }
    padPrev = app.controls.prevPad;
    if (g !== app.g) return;
    // A slow change of stage mid-chapter gets a curtain.
    veilT = g.loading ? veilT + dt : 0; document.body.classList.toggle('veil', veilT > 0.5);
    const adv = n * TUNE.stepSec;
    app.coop.update(dt); app.link.update(dt);
    app.V.frame(g, adv * g.timeScale * g.userSpeed, adv); app.hud(g, dt);
    if (!app.ending && (g.state === 'done' || g.state === 'failed' || g.state === 'error')) {
      app.ending = true; const wait = QUICK || g.state === 'error' ? 0 : (g.state === 'done' ? TUNE.resultDelaySec : TUNE.failDelaySec) * 1000;
      app.endT = setTimeout(() => { app.ending = false; if (g === app.g && app.screen === 'play') finish(g); }, wait);
    }
  } finally { busy = false; }
}

function bindUi() {
  const on = (id, fn, snd = 'ui_ok') => { $(id).onclick = () => { if (snd) sfx(snd); fn(); }; };
  on('play', () => begin(app.save.started ? app.save.ch : 0, app.save.started ? app.save.scene : 0, app.save.started), null);
  on('chapters', () => app.menus.open('chapters')); on('rumble', () => app.menus.open('rumble'));
  for (const s of ['', '2']) { on('settings' + s, () => app.menus.open('settings')); on('help' + s, () => app.menus.open('help')); }
  on('recap', () => app.menus.open('recap'));
  on('pause', pause, 'ui_move'); on('resume', resume, 'ui_back'); on('restart', retry); on('skipscene', skip); on('quit', title, 'ui_back');
  addEventListener('keydown', e => {
    if (!SCREENS[app.screen] || document.querySelector('dialog[open]') || !/^Arrow(Up|Down)$/.test(e.code)) return;
    const items = [...$(SCREENS[app.screen]).querySelectorAll('button')].filter(b => b.getClientRects().length); if (!items.length) return;
    e.preventDefault(); const i = items.indexOf(document.activeElement); items[(i + (e.code === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); sfx('ui_move', 0.4);
  });
}

async function boot() {
  app.controls = new Controls({ canvas: $('scene'), pad: $('touch'), active: () => app.screen === 'play', onPause: pause, game: () => app.g, onMeta: a => (a === 'cheer' ? app.coop?.cheer() : app.coop?.gesture()) });
  if (Q.has('nolock') || AUTO) app.controls.lock = false;
  app.setDevice = d => app.controls.setDevice(d); app.setDevice(app.controls.device);
  hud = app.hudView = new Hud($('hud'), $('overlay'), app); app.hud = (g, dt) => { hud.update(g, dt); app.controls.draw(g); };
  // Lines without a recording keep their subtitles.
  app.voiced = g => !!g.line?.id && !!audio.duration(g.line.chapter || g.chapter?.id, g.line.id);
  if (!CAPTURE) import('../../audio-session.js').then(m => { app.session = m.audioSession({ muted: settings.muted, connect: (c, out) => { audio.attach(c, out); applySettings(); } }); }).catch(() => {});
  applySettings(); loading('Once upon a time', 'Opening the storybook');
  try { app.V = await createView($('scene'), { tier: forced || settings.tier, capture: CAPTURE, settings, audio, stages: STAGES, models: ACT_MODELS }); }
  catch (e) { console.error(e); return fatal('This game needs WebGL 2, which your browser could not start. ' + (e?.message || '')); }
  const fit = () => { app.V.resize(innerWidth, innerHeight); for (const g of [app.g, back]) if (g) g.aspect = innerWidth / innerHeight; }; fit(); addEventListener('resize', fit);
  Object.assign(app, { load, title, begin, rumble, pause, resume, applySettings });
  if (CAPTURE) { document.body.classList.add('capture'); (await import('./capture.js')).installCapture({ app, load, sandbox, show }); show('play'); return; }

  app.link = new Link({}); app.coop = new Coop(app.link); app.menus = new Menus(app);
  bindUi();
  let inner = nowhere();
  try { inner = (await import('../../progress.js')).createProgress('shrek-2', { initial: BLANK, valid: validSave, legacy: () => null, describe }); } catch {}
  const J = 'shrek-2.journal-v1';
  journal = KEEP ? createJournal(inner, { read: () => store.get(J), write: j => store.set(J, j) })
    : createJournal({ ...inner, data: BLANK, checkpoint() {}, finish() {}, start() {}, hold() {} }, { read: () => null, write() {} });
  if (KEEP) adopt(journal.data);
  app.erase = () => { if (inner.requestReset && KEEP) inner.requestReset(); else if (confirm('Erase all progress on this device?')) { if (inner.requestReset) { adopt(BLANK); refreshTitle(); } else journal.reset(); } };

  const away = () => { if (app.screen === 'play' && !AUTO) pause(); app.link.leave(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else { last = performance.now(); if (app.screen === 'play') goLive(); } });
  // Escape releases the mouse before the page hears it.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !app.controls.freed && app.screen === 'play' && !AUTO) { app.lockPause = performance.now(); pause(); } app.controls.freed = false; });
  addEventListener('pagehide', away); addEventListener('pageshow', () => { last = performance.now(); });
  requestAnimationFrame(loop);

  const ch = Q.get('ch');
  if (ch === 'rumble') rumble(+(Q.get('hero') || 0));
  else if (ch && chapterInfo(ch)) begin(chapterIndex(ch), +(Q.get('scene') || 0));
  else if (ch && LOADERS[ch]) load(ch, +(Q.get('scene') || 0)).catch(() => {});
  else if (Q.get('stage') && STAGES[Q.get('stage')]) load(sandbox(Q.get('stage'))).catch(() => {});
  else title();

  journal.mount({ hosts: [$('host')], boards: { [BOARD]: 'Best chapter score', [RUMBLE_BOARD]: 'Best Royal Rumble' }, describe, formatScore: fmt,
    apply: d => { if (!KEEP) return; adopt(d); refreshTitle(); if ($('dlg-chapters').open) app.menus.chapters(); },
    ready: c => { app.client = c; app.link.setClient(c); } });
  const offline = () => { if (!app.link.client) { journal.ready(); app.link.offline(); } };
  const watch = new MutationObserver(() => { if (document.querySelector('.labs-offline')) { offline(); watch.disconnect(); } });
  watch.observe($('host').parentNode, { childList: true });
  if (!inner.mount) offline(); else setTimeout(() => app.link.offline(), 8000);
}
boot().catch(e => { console.error(e); fatal('Could not start: ' + e.message); });
