// Shell: menus, saves, the frame loop and live play.
import { Game, flush } from '../core/game.js';
import { T } from '../core/tuning.js';
import { CHAPTERS, ACTS, chapterIndex } from '../core/chapters.js';
import { CAST } from '../core/vocab.js';
import { SETS, MODELS, LOADERS, loadChapter } from '../core/registry.js';
import { makeEnv } from '../core/headless.js';
import { BOARDS, EMOTES, ROSTER, NET, blankSave, validSave } from '../core/net.js';
import * as Save from '../core/save.js';
import { PartySession, BrawlSession, RushSession } from '../core/session.js';
import { MODES, HELP, LIVE } from '../play/modes.js';
import { TUNE } from '../play/tuning.js';
import { createAudio } from '../audio/index.js';
import { guessLips } from '../audio/lips.js';
import { createView } from './view.js';
import { Devices, DEFAULT_KEYS, NAMES, keyName } from './input.js';
import { Hud, el } from './hud.js';
import { Link } from './live.js';
import * as ST from './stamps.js';
const { THUMBS, CREDITS = [] } = ST;
import { url } from './assets.js';
import { CAPTIONS } from './captions.js';
import titleScene from './title.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TRAILER = Q.has('trailer'), QUICK = Q.has('quick'), AUTO = Q.has('auto'), DEBUG = Q.has('debug');
const body = document.body;
const SLUG = 'shrek-the-third', PREFS = 'shrek-the-third.prefs-v1';

// ------------------------------------------------------------ preferences
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { tier: 'auto', dof: 1, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, master: 0.9, music: 0.6, sfx: 0.8, voice: 1, mute: false,
  subs: true, subSize: 1, subBg: 0.7, captions: false, uiScale: 1, diff: 1, hints: true, assist: true, autoMash: false, holdCombo: false, toggle: false, sens: 1, invert: false, rumble: true, online: true, who: 0 };
const prefs = { ...DEFAULTS, keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)) };
try { const p = JSON.parse(localStorage.getItem(PREFS) || '{}'); for (const k in DEFAULTS) if (typeof p[k] === typeof DEFAULTS[k]) prefs[k] = p[k]; for (const k in DEFAULT_KEYS) if (Array.isArray(p.keys?.[k]) && p.keys[k].every(c => typeof c === 'string')) prefs.keys[k] = p.keys[k]; } catch { /* defaults */ }
if (TRAILER) Object.assign(prefs, DEFAULTS, { hints: false });
const savePrefs = () => { if (!TRAILER) try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* memory only */ } };

let V, dev, hud, audio, sound, link, g = null, bg = null, run = null, screen = 'boot', back = null, party = null, token = 0, acc = 0, last = 0, capT = -60, caption = '', emoteI = 0;
let mem = blankSave();
let progress = { get data() { return mem; }, checkpoint(d) { if (validSave(d)) mem = d; }, start() {}, hold() {}, menu() {}, finish(s, d) { if (d) this.checkpoint(d); } };

const sfx = n => { try { audio?.sfx(n); } catch { /* optional */ } };
const call = (f, ...a) => { try { return audio?.[f]?.(...a); } catch (e) { console.warn('audio', e); } };
function applyPrefs() {
  Object.assign(V.settings, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof });
  call('setVolumes', { master: prefs.master, music: prefs.music, sfx: prefs.sfx, voice: prefs.voice }); sound?.mute(prefs.mute);
  body.style.setProperty('--ss', prefs.subSize); body.style.setProperty('--subbg', prefs.subBg); body.style.setProperty('--us', prefs.uiScale); body.classList.toggle('calm', !prefs.motion);
  if (TUNE.opts) Object.assign(TUNE.opts, { holdToCombo: prefs.holdCombo, hints: prefs.hints, assist: prefs.assist ? 1 : 0, cinematic: !!prefs.motion });
  if (g) Object.assign(g.opts, { hints: prefs.hints, autoMash: prefs.autoMash });
  dev.rebind(); hud.c = {}; hud.dirty = true;
}
function setScreen(s) {
  screen = s; body.dataset.screen = s;
  const play = s === 'play';
  $('hud').hidden = !(play || s === 'paused' || s === 'trailer'); $('touch').hidden = !play || dev.device !== 'touch';
  $('menu').hidden = play || s === 'loading' || s === 'trailer' || s === 'boot'; $('loading').hidden = !(s === 'loading' || s === 'boot' || s === 'error');
  dev.enabled = play; if (!play) dev.clear(); else document.activeElement?.blur?.();
}
function loading(title, text) { $('ltitle').textContent = title; $('ltext').textContent = text || ''; $('lbar').style.setProperty('--v', 0.05); $('lretry').hidden = true; setScreen('loading'); }
function fatal(msg) { loading('Oh bother', msg); $('lretry').hidden = false; $('lretry').onclick = () => location.reload(); setScreen('error'); }

// ------------------------------------------------------------ menu helpers
const btn = (label, fn, o = {}) => { const b = el('button', 'btn' + (o.main ? ' main' : ''), label); b.type = 'button'; if (o.id) b.id = o.id; if (o.sub) b.append(el('small', '', o.sub)); b.onclick = () => { sfx(o.sound || 'ui_ok'); fn(b); }; return b; };
const box = (c, ...k) => { const d = el('div', c); d.append(...k.filter(Boolean)); return d; };
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const facts = rows => { const d = el('dl'); for (const [k, v] of rows) d.append(el('dt', '', k), el('dd', '', String(v))); return d; };
function show(name, kids, o = {}) {
  setScreen(name); back = o.back || null;
  $('menu').className = o.wide ? 'wide' : name === 'title' ? 'title' : '';
  $('foot').hidden = !(name === 'title' || name === 'results');
  const p = $('panel'); p.replaceChildren(...kids.filter(Boolean)); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
  $('menu').scrollTop = 0;
  if (dev.device !== 'touch') (p.querySelector('.main') || p.querySelector('button'))?.focus({ preventScroll: true });
}
const head = (t, fn) => box('head', el('h2', '', t), btn('Back', fn, { id: 'back', sound: 'ui_back' }));

// ------------------------------------------------------------ screens
function title() {
  const d = progress.data, on = Save.started(d), h = el('h1', '', 'Shrek'); h.append(el('small', '', 'the Third'));
  show('title', [h, el('p', on ? '' : 'pitch', on ? `${Save.cleared(d)} of ${CHAPTERS.length} chapters · ${Save.starTotal(d)} stars · ${d.onions} golden onion${d.onions === 1 ? '' : 's'}` : 'Find an heir, dodge the crown and save Far Far Away.'),
    box('menu', btn(on ? 'Continue' : 'Play', () => play(CHAPTERS[d.ch].id, d.b), { main: true, id: 'play', sub: CHAPTERS[d.ch].title }),
      btn('Chapters', chapters, { id: 'chapters' }), btn('Play together', together, { id: 'together', sub: 'Live brawls and races' }),
      btn('Settings', () => settings(title), { id: 'settings' }), btn('How to play', () => help(title), { id: 'help' }), btn('Credits', credits, { id: 'credits' }))]);
}
function chapters() {
  const d = progress.data, kids = [head('Chapters', title)];
  for (const a of ACTS) {
    kids.push(el('h3', '', a.title), box('grid', ...CHAPTERS.map((c, i) => [c, i]).filter(([c]) => c.act === a.id).map(([c, i]) => {
      const b = el('button', 'card' + (i === d.ch ? ' now' : '')); b.dataset.ch = c.id; b.style.setProperty('--h', (i * 37 + 80) % 360);
      let pic; if (THUMBS[c.id]) { pic = el('img', 'pic'); pic.loading = 'lazy'; pic.alt = ''; pic.src = url(THUMBS[c.id]); } else pic = el('div', 'pic', String(i + 1));
      const em = el('em'); em.append(el('span', '', `${c.hero} · ${clock(c.film[0])}`), el('span', 'stars', stars(+d.s[i])));
      b.append(pic, box('txt', el('b', '', `${i + 1}. ${c.title}`), em, el('span', '', c.blurb))); b.onclick = () => { sfx('page'); chapter(i); }; return b;
    })));
  }
  show('chapters', kids, { wide: true, back: title });
}
async function chapter(i) {
  const c = CHAPTERS[i], d = progress.data, list = box('list');
  const here = d.ch === i && d.b > 0;
  show('chapter', [head(c.title, chapters), el('p', '', `${c.blurb} Playing as ${c.hero}. Film ${clock(c.film[0])}–${clock(c.film[1])}.`),
    box('btns', here && btn('Continue', () => play(c.id, d.b), { main: true, id: 'resume-ch' }), btn(here ? 'From the start' : 'Play chapter', () => play(c.id, 0), { main: !here, id: 'start-ch' })), el('h3', '', 'Scenes'), list], { wide: true, back: chapters });
  try { const ch = await loadChapter(c.id); if (screen === 'chapter') list.replaceChildren(...ch.beats.map((b, k) => btn(`${k + 1}. ${b.title || b.id}`, () => play(c.id, k), { sub: b.film ? `Film ${clock(b.film[0])}` : '' }))); }
  catch { list.textContent = 'Could not load the scene list.'; }
}
function together() {
  const d = progress.data, pick = box('pick', ...ROSTER.map((r, i) => { const b = el('button', '', CAST[r.split(':')[0]][0]); b.setAttribute('aria-pressed', i === prefs.who); b.onclick = () => { prefs.who = i; savePrefs(); sfx('ui_move'); [...pick.children].forEach((x, k) => x.setAttribute('aria-pressed', k === i)); }; return b; }));
  show('together', [head('Play together', title), el('p', '', prefs.online ? 'Other players drop in automatically. You can also play alone, and friends join your story chapters whenever they are in the same scene.' : 'Online play is off in Settings, so you will play alone.'),
    el('h3', '', 'Choose your hero'), pick,
    box('list', btn('Hold the Swamp', () => arena('brawl'), { main: true, id: 'brawl', sub: `Up to ${NET.brawlSeats} players fight off endless waves. Best: wave ${d.wave}` }),
      btn('Onion Rush', () => arena('rush'), { id: 'rush', sub: `Up to ${NET.rushSeats} players race for onions. Best: ${d.rush}` })),
    Object.keys(MODES).length ? el('h3', '', 'Extra challenges') : null,
    box('list', ...Object.entries(MODES).map(([id, m]) => { const b = btn(m.title, () => play(id, 0), { sub: m.blurb }); b.dataset.mode = id; return b; }))], { wide: true, back: title });
}
function help(ret) {
  const ul = el('ul', 'help'), li = t => ul.append(el('li', '', t));
  if (dev.device === 'touch') ['Drag on the left to move. Push further to run.', 'Drag on the right to look around.', 'Use the buttons on the right to jump, hit and act.', 'Tap during a scene to move on, or hold Skip.'].forEach(li);
  else ['up', 'jump', 'attack', 'heavy', 'dodge', 'special', 'grab', 'use', 'sprint', 'sneak', 'skip'].forEach(a => li(`${a === 'up' ? 'Move' : NAMES[a]}: ${dev.label(a === 'up' ? 'move' : a)}`)), li('Look around: drag with the mouse, or use R and T. Esc pauses.');
  HELP.forEach(li); li('Every chapter hides a golden onion. Progress saves at each scene.'); li('In story chapters, friends online fill a shared Team spirit meter. When it fills, everyone gets Ogre power.');
  show('help', [head('How to play', ret), ul], { wide: true, back: ret });
}
async function credits() {
  const list = box('credits');
  show('credits', [head('Credits', title), el('p', '', 'An unofficial fan adaptation. Dialogue, music and staging were written for this game. All voices are original and synthetic.'), el('p', '', 'Built with Fish Audio.'), list], { wide: true, back: title });
  const files = await Promise.all(CREDITS.map(f => fetch(url(f)).then(r => (r.ok ? r.text() : ''), () => '')));
  for (const t of files) for (const raw of t.split('\n')) {
    const l = raw.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/[*`]/g, '').trim(); if (!l || /^\|?[-| :]+$/.test(l)) continue;
    list.append(/^#/.test(l) ? el('h3', '', l.replace(/^#+\s*/, '')) : el('p', '', l.replace(/^[-*]\s+/, '• ')));
  }
}
let tab = 'Game';
function settings(ret) {
  const ch = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const row = (l, c) => { const r = el('label', 'opt'); r.append(el('span', '', l), c); return r; };
  const range = (l, k, a = 0, b = 1, s = 0.05) => { const i = el('input'); Object.assign(i, { type: 'range', min: a, max: b, step: s, value: prefs[k] }); i.dataset.k = k; i.oninput = () => ch(k, +i.value); return row(l, i); };
  const tick = (l, k) => { const i = el('input'); i.type = 'checkbox'; i.checked = prefs[k]; i.dataset.k = k; i.onchange = () => { ch(k, i.checked); sfx('ui_move'); }; return row(l, i); };
  const pick = (l, k, opts, after) => { const s = el('select'); s.dataset.k = k; for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; s.append(o); } s.value = prefs[k]; s.onchange = () => { ch(k, typeof DEFAULTS[k] === 'number' ? +s.value : s.value); after?.(); }; return row(l, s); };
  const TABS = {
    Game: () => [pick('Difficulty', 'diff', Save.DIFFS.map((n, i) => [i, n]), () => { if (g) g.difficulty = prefs.diff; }), tick('Hints', 'hints'), tick('Aim help on touch and gamepad', 'assist'), tick('Hold instead of tapping fast', 'autoMash'), tick('Hold attack to keep hitting', 'holdCombo'), tick('Play online', 'online')],
    Picture: () => [pick('Quality', 'tier', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], () => V.R.setTier(prefs.tier)), range('Depth of field', 'dof'), range('Screen shake', 'shake'), range('Flashes', 'flash'), range('Camera motion', 'motion'), range('Interface size', 'uiScale', 0.8, 1.3)],
    Sound: () => [tick('Mute', 'mute'), range('Volume', 'master'), range('Voices', 'voice'), range('Music', 'music'), range('Effects', 'sfx'), tick('Subtitles', 'subs'), range('Subtitle size', 'subSize', 0.8, 1.5), range('Subtitle background', 'subBg'), tick('Sound captions', 'captions')],
    Controls: () => [range('Camera speed', 'sens', 0.3, 2.5), tick('Invert camera', 'invert'), tick('Toggle running', 'toggle'), tick('Vibration', 'rumble'),
      ...Object.keys(DEFAULT_KEYS).map(a => { const b = btn(prefs.keys[a].map(keyName).join(' / ') || '—', () => { b.textContent = 'Press a key…'; dev.capture = code => { if (code !== 'Escape') { for (const k in prefs.keys) prefs.keys[k] = prefs.keys[k].filter(c => c !== code); prefs.keys[a] = [code, ...prefs.keys[a].filter(c => c.startsWith('Mouse'))]; savePrefs(); applyPrefs(); } settings(ret); }; }); return row(NAMES[a], b); }),
      box('btns', btn('Reset controls', () => { prefs.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); savePrefs(); applyPrefs(); settings(ret); }))],
  };
  const out = () => { dev.capture = null; ret(); };
  show('settings', [head('Settings', out), box('tabs', ...Object.keys(TABS).map(t => { const b = el('button', '', t); b.setAttribute('aria-pressed', t === tab); b.onclick = () => { tab = t; sfx('ui_move'); settings(ret); }; return b; })), ...TABS[tab]()], { wide: true, back: out });
}

// ------------------------------------------------------------ running
const env = () => makeEnv({ loadSet: (g, def, o) => V.loadSet(g, def, o), voice: (c, id) => call('voiceDur', c, id) || 0, mouth: l => call('mouth', l) ?? guessLips(l) });
function newGame(o = {}) { return new Game(env(), { difficulty: prefs.diff, quick: QUICK, auto: AUTO, hints: prefs.hints, autoMash: prefs.autoMash, aspect: innerWidth / innerHeight, seed: 1 + ((Math.random() * 1e6) | 0), who: prefs.who, ...o }); }
function teardown(keepLink) {
  if (run?.s) { run.s.unbind(); if (!keepLink) { link.leave(); if (run.s === party) party = null; } }
  if (g) { g.stop(); g = null; } if (bg) { bg.stop(); bg = null; }
  if (run?.id) call('unloadChapter', run.id);
  dev.g = null; run = null; V.sweep(); call('stopAll'); hud.clearOverlay(); hud.reset();
}
const hooks = {
  join: p => hud.feed(`${p.name} joined`), leave: p => hud.feed(`${p.name} left`), feed: m => hud.feed(m),
  power: who => { g?.banner('Ogre power!', 'Team spirit is full', 3); sfx('fanfare'); },
  emote: (p, t) => { hud.feed(`${p.name}: ${t}`); p.body?.anim('wave'); sfx('chime'); },
};
async function launch(r, get, o) {
  const my = ++token, keep = r.idx >= 0 && party;
  teardown(keep); run = r; loading(r.title, r.blurb);
  const tick = setInterval(() => { const P = V.assets.progress; $('lbar').style.setProperty('--v', 0.1 + 0.8 * (P.total ? P.done / P.total : 0.5)); }, 100);
  try {
    const ch = r.ch = await get();
    const packs = [ch.id, ...(ch.packs || []), 'barks'];
    await Promise.all([V.preload(ch), ...packs.map(p => Promise.race([Promise.resolve(call('loadChapter', p)).catch(e => console.warn(e)), new Promise(f => setTimeout(f, 12000))]))]);
    if (my !== token) return;
    g = newGame(o); dev.g = g; hud.instant = false;
    r.beat = Math.min(r.beat || 0, ch.beats.length - 1); r.from = r.beat;
    r.before?.(g);
    await g.start(ch, r.beat);
    for (let i = 0; i < 20 && (g.loading || !g.setId); i++) { if (g.loading) await g.loading; await flush(); if (g.state !== 'play') break; }
    if (my !== token) return;
    await Promise.race([Promise.resolve(V.cast.ready()), new Promise(f => setTimeout(f, 8000))]).catch(() => {});
    $('lbar').style.setProperty('--v', 1);
    acc = 0; last = performance.now(); Object.assign(body.dataset, { ch: r.id, beat: g.beat, ctrl: '', task: '', act: '' }); setScreen('play');
    if (r.s && prefs.online && !Q.has('solo')) link.attach(r.s);
    if (r.idx >= 0 && !g.ui.banner) g.banner(ch.beats[r.beat] && r.beat ? ch.beats[r.beat].title : r.title, r.beat ? r.title : `Chapter ${r.idx + 1}`, 3);
  } catch (e) { console.error(e); if (my === token) { teardown(); show('failed', [el('h2', '', 'That page is stuck'), el('p', '', 'This chapter could not be loaded. Check your connection and try again.'), box('menu', btn('Back to menu', toTitle, { main: true }))]); } }
  finally { clearInterval(tick); }
}
function play(id, beat = 0) {
  const idx = chapterIndex(id), c = CHAPTERS[idx], d = progress.data, res = idx >= 0 ? Save.resume(d, idx, beat) : null;
  const r = { id, idx, beat, title: c?.title || MODES[id]?.title || 'Practice', blurb: c?.blurb || MODES[id]?.blurb || '', skips: res?.skips || 0, ranked: res ? res.ranked : beat === 0, had: new Set(Save.foundIn(d)) };
  if (idx >= 0) {
    progress.start(BOARDS.story); r.s = party ||= new PartySession(hooks);
    r.before = g => { r.s.bind(g, idx); if (res) { Object.assign(g.stats, res.stats); } };
  } else progress.hold();
  r.start = res ? res.from : beat;
  return launch(r, () => loadChapter(id), { carry: Save.carried(d), found: [...r.had], vars: res?.vars });
}
function arena(kind) {
  const C = kind === 'brawl' ? BrawlSession : RushSession, board = BOARDS[kind];
  const s = new C({ ...hooks, wave: n => { const d = progress.data; if (n > d.wave) progress.checkpoint({ ...d, wave: Math.min(1000, n) }); },
    over: n => { n = Math.max(0, Math.min(NET.maxScore, Math.round(n))); const d = progress.data; progress.finish(n || null, kind === 'rush' && n > d.rush ? { ...d, rush: Math.min(10000, n) } : undefined); progress.start(board); } }, { who: prefs.who, place: LIVE[kind] });
  progress.start(board);
  return launch({ id: s.mode, idx: -1, kind, s, title: kind === 'brawl' ? 'Hold the Swamp' : 'Onion Rush', blurb: '', before: g => s.bind(g) }, () => s.chapter(), {});
}
function checkpoint() {
  if (!run || run.idx < 0 || !g || run.saved === g.beat || g.state !== 'play') return;
  run.saved = g.beat;
  progress.checkpoint(Save.mark(progress.data, run.idx, g.beat, { vars: g.checkpointVars, carry: g.carry, stats: g.stats, from: run.start, skips: run.skips, ranked: run.ranked, found: [...g.found] }));
}
function pause() {
  if (screen !== 'play') return;
  run.friends = run.idx >= 0 && run.s ? [...run.s.peers.values()].filter(p => p.s && p.s.k !== run.s.key && CHAPTERS[Math.floor(p.s.k / 32)]).slice(0, 3).map(p => ({ name: p.name, ch: Math.floor(p.s.k / 32), b: p.s.k % 32 })) : [];
  link.leave(); call('pause', true); pauseMenu();
}
function pauseMenu() {
  const r = run, b = r.ch.beats[g.beat];
  show('paused', [el('h2', '', 'Paused'), el('p', '', r.kind ? r.title : `${r.title} · ${b.title || ''} (scene ${g.beat + 1} of ${r.ch.beats.length})`), g.ui.objective ? el('p', '', 'Now: ' + hud.fmt(g.ui.objective)) : null,
    box('menu', btn('Resume', unpause, { main: true, id: 'resume' }), !r.kind && btn('Restart scene', () => { unpause(); g.retry(); }, { id: 'restart' }), !r.kind && btn('Skip scene', () => { unpause(); skipScene(); }, { id: 'skipscene' }),
      ...(r.friends || []).map(f => { const b = btn(`Join ${f.name}`, () => { call('pause', false); play(CHAPTERS[f.ch].id, f.b); }, { sub: CHAPTERS[f.ch].title }); b.dataset.join = f.ch; return b; }),
      btn('Settings', () => settings(pauseMenu), { id: 'psettings' }), btn('How to play', () => help(pauseMenu)), btn('Quit to menu', toTitle, { id: 'quit', sound: 'ui_back' }))], { back: unpause });
}
function unpause() { call('pause', false); last = performance.now(); acc = 0; setScreen('play'); if (run?.s && prefs.online && !Q.has('solo')) link.attach(run.s); }
function skipScene() { run.skips++; run.ranked = false; g.skipBeat(); }
function failed() {
  link.leave(); const err = g.state === 'error';
  show('failed', [el('h2', '', err ? 'Something went sideways' : 'Oof!'), el('p', '', err ? 'This scene hit a snag. Try it again or skip ahead.' : g.failReason),
    box('menu', btn('Try again', () => { unpause(); g.retry(); }, { main: true, id: 'retry' }), btn('Skip scene', () => { unpause(); skipScene(); }, { id: 'skipscene' }), btn('Quit to menu', toTitle, { id: 'quit' }))]);
}
function finished() {
  const r = run, st = g.stats, d = progress.data;
  if (r.idx < 0) {
    const R = g.vars.result || {};
    return show('results', [el('h2', '', R.title || 'Well done!'), R.text ? el('p', '', R.text) : null, facts(R.stats || [['Score', st.score], ['Time', clock(st.time)]]), box('menu', btn('Play again', () => play(r.id), { main: true, id: 'again' }), btn('Menu', toTitle, { id: 'quit' }))]);
  }
  const t = Save.tally(st, { id: r.id, beats: r.ch.beats.length, from: r.start, skips: r.skips, difficulty: g.difficulty });
  const fresh = [...g.found].filter(k => !r.had.has(k)).length;
  progress.finish(r.ranked && !AUTO && !QUICK ? t.score : null, Save.complete(d, r.idx, t, { carry: g.carry, found: [...g.found], fresh }));
  const next = CHAPTERS[r.idx + 1], big = el('div', 'bigstars');
  for (let i = 0; i < 3; i++) { const s = el('i', i < t.stars ? '' : 'off', '★'); s.style.animationDelay = 0.2 + i * 0.25 + 's'; big.append(s); }
  big.setAttribute('aria-label', `${t.stars} of 3 stars`);
  const rows = [['Score', t.score.toLocaleString('en-US')], ['Time', clock(st.time)]];
  if (st.coins) rows.push(['Coins', st.coins]); if (st.kos) rows.push(['Foes bonked', st.kos]); if (st.combo > 2) rows.push(['Best combo', st.combo]); if (st.perfect) rows.push(['Perfect moments', st.perfect]); if (st.secrets) rows.push(['Golden onions', st.secrets]);
  sfx('tada'); call('music', 'triumph', { level: 0.5 });
  show('results', [el('h2', '', next ? r.title : 'Happily ever after'), big, next ? null : el('p', '', `You played the whole tale. ${Save.starTotal(progress.data)} stars and ${progress.data.onions} golden onions so far.`), facts(rows),
    box('menu', next && btn('Next chapter', () => play(next.id, 0), { main: true, id: 'next', sub: next.title }), btn('Play again', () => play(r.id, 0), { id: 'again', main: !next }), btn('Menu', toTitle, { id: 'quit' }))]);
  body.dataset.stars = t.stars; body.dataset.done = r.id;
}
async function toTitle() {
  const my = ++token; teardown(); progress.menu(); call('pause', false); title(); call('music', 'title', { level: 0.5 });
  if (Q.has('nobg')) return;
  const ch = titleScene(), b = newGame({ auto: false, quick: false }); bg = b;
  try { await V.preload(ch); if (my !== token) return; await b.start(ch); } catch (e) { console.warn(e); }
}

// ------------------------------------------------------------ frame
function extras() {
  const r = run, s = r.s, x = { where: r.idx >= 0 ? `${r.idx + 1}. ${r.title}` : r.title, caption, voiced: !!(g.line && !prefs.mute && prefs.voice > 0 && prefs.master > 0 && call('voiceDur', g.line.pack || g.chapter.id, g.line.id)) };
  if (!s) return x;
  x.peers = s.bodies;
  if (r.kind) x.score = s.score;
  if (r.kind === 'rush') x.crew = s.table().slice(0, 5).map(t => ({ text: `${t.name} ${t.s}`, here: t.me }));
  else x.crew = [...s.peers.values()].map(p => ({ here: !!p.body, text: r.kind || !p.s ? p.name : `${p.name} · ${p.body ? 'here' : 'ch. ' + (Math.floor(p.s.k / 32) + 1)}` }));
  if (!r.kind) { x.cheer = s.cheer; x.cheerOn = s.powerT > 0; }
  return x;
}
function watch(g) {
  for (const e of g.events) {
    if (e.type === 'sfx' && prefs.captions && CAPTIONS[e.name] && capT < T.captionSec - T.captionGapSec) { if (!e.o.pos || Math.hypot(e.o.pos[0] - g.cam.pos[0], e.o.pos[2] - g.cam.pos[2]) < T.captionRangeM) { caption = `[${CAPTIONS[e.name]}]`; capT = T.captionSec; } }
    else if (e.type === 'bark' && (prefs.captions || prefs.mute || !prefs.voice)) { caption = `${e.line.name}: ${e.line.text}`; capT = Math.max(T.captionSec, e.line.dur); }
    else if (e.type === 'hit' && e.target === g.player) dev.rumble(0.6, 120);
    else if (e.type === 'hit' && e.src === g.player && e.heavy) dev.rumble(0.4, 80);
    else if (e.type === 'ko' && e.src === g.player) dev.rumble(0.7, 150);
  }
}
function draw(g, dt, rdt) {
  const f = g.post.flash, h = g.post.hurt; g.post.flash = f * prefs.flash; g.post.hurt = h * Math.max(0.3, prefs.flash);
  V.frame(g, dt, rdt); g.post.flash = f; g.post.hurt = h;
  if (!V.R.handlesFade) { const v = $('veil'), c = g.post.fade > 0.01 ? g.post.fadeColor : g.post.whiteout > 0.01 ? [1, 1, 1] : g.post.flashColor, a = Math.max(g.post.fade, g.post.whiteout, f * prefs.flash * 0.6); v.style.opacity = a.toFixed(3); if (a > 0.005) v.style.background = `rgb(${c.map(k => Math.round(k * 255)).join()})`; }
}
function step(g, dt) {
  acc += dt; let n = 0; const max = QUICK ? 12 : T.maxStepsPerFrame;
  while (acc >= T.stepSec && n < max) { if (n === 0 && dev.enabled) dev.apply(Math.max(dt, T.stepSec)); g.step(T.stepSec); acc -= T.stepSec; n++; }
  if (n === max) acc = 0;
  return n * T.stepSec;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  dev.poll();
  if (screen === 'play' && g) {
    const sim = step(g, QUICK ? dt * 3 : dt);
    if ((capT -= dt) <= 0) caption = '';
    watch(g);
    if (run.s) { if (link.s === run.s) link.update(dt); else run.s.update(dt); }
    checkpoint();
    draw(g, sim * g.scale, sim);
    hud.update(g, dt, extras());
    const D = body.dataset; D.act = g.ui.activity?.kind || (g.play?.enc ? 'brawl' : ''); D.beat = g.beat; D.ch = run.id; D.peers = run.s ? run.s.peers.size : 0; D.seen = g.remotes.size; D.ctrl = g.cine ? 'cine' : g.ctrl; D.task = g.tasks.find(t => t.bot)?.kind || '';
    D.faults = V.faults.length; D.figs = V.figs.size; const L = g.line?.actorRef?.speaking === g.line ? g.line?.lips : null; D.lips = L ? Math.round(L.open * 100) : '';
    if (g.state === 'done') finished(); else if (g.state === 'failed' || g.state === 'error') { run.failT = (run.failT || 0) + dt; if (run.failT > 1.2 || g.state === 'error') { run.failT = 0; failed(); } }
  } else if (bg && !g && bg.state === 'play' && (screen === 'title' || !bg.drawn)) { if (!bg.loading && bg.setId) bg.drawn = true; const sim = step(bg, dt); draw(bg, sim, sim); }
}
function resize() { V.resize(innerWidth, innerHeight); for (const x of [g, bg]) if (x) x.aspect = innerWidth / innerHeight; hud.dirty = true; dev.padKey = dev.sig = null; }
function netLabel(s) { body.dataset.net = s; $('net').textContent = { connecting: 'Connecting…', live: 'Online', retrying: 'Reconnecting…' }[s] || ''; }
function emote() { const k = emoteI++ % EMOTES.length; if (link.emote(k)) { hud.feed(`You: ${EMOTES[k]}`); if (g?.player && !g.play?.enc) g.player.anim('wave'); } }
function menuNav(d) { const l = [...$('menu').querySelectorAll('button,input,select')].filter(e => e.offsetParent); if (!l.length) return; const i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length].focus(); sfx('ui_move'); }

async function boot() {
  try { audio = createAudio({ url: p => url(p), capture: TRAILER }); } catch (e) { console.error(e); audio = null; }
  try { V = await createView($('scene'), { tier: Q.get('q') || prefs.tier, capture: TRAILER, audio, settings: { ...prefs }, sets: SETS, models: MODELS }); }
  catch (e) { console.error(e); return fatal('This game needs WebGL 2. Try another browser or turn on hardware acceleration.'); }
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('The graphics stopped. Your progress is saved.'); });
  dev = new Devices($('scene'), prefs); dev.bindTouch($('touch')); hud = new Hud(V, dev, prefs); link = new Link(netLabel);
  const onDev = d => { body.classList.toggle('touch', d === 'touch'); $('touch').hidden = screen !== 'play' || d !== 'touch'; dev.padKey = dev.sig = null; hud.c = {}; hud.dirty = true; };
  dev.onDevice = onDev; onDev(dev.device);
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') dev.setDevice('touch'); }, true);
  applyPrefs(); resize(); addEventListener('resize', resize);
  if (TRAILER) { const { install } = await import('./capture.js'); setScreen('trailer'); return install({ V, hud, dev, audio, env, draw, prefs }); }
  try { const { audioSession } = await import('../../audio-session.js'); sound = audioSession({ muted: prefs.mute, connect: (c, m) => { call('attach', c, m); applyPrefs(); if (screen === 'title') call('music', 'title', { level: 0.5 }); else if (g) { call('music', g.musicId, { level: g.musicLevel }); call('ambience', g.ambId); } } }); } catch (e) { console.warn(e); }
  if (!QUICK) try { const { createProgress } = await import('../../progress.js'); progress = createProgress(SLUG, { initial: blankSave(), valid: validSave, legacy: () => null, describe: Save.describe }); } catch (e) { console.warn(e); }
  dev.onPause = pause; dev.onChoiceKey = c => hud.choiceKey(c); dev.onEmote = emote;
  dev.onPadMenu = i => { if ($('menu').hidden) return; if (i === 12 || i === 14) menuNav(-1); if (i === 13 || i === 15) menuNav(1); if (i === 0) document.activeElement?.click?.(); if (i === 1) back?.(); if (i === 9 && screen === 'paused') unpause(); };
  $('pause').onclick = pause; $('emote').onclick = emote;
  addEventListener('keydown', e => {
    if (e.defaultPrevented || $('menu').hidden || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape' || (e.code === 'KeyP' && screen === 'paused')) { if (back) { e.preventDefault(); sfx('ui_back'); back(); } return; }
    if (/^Arrow(Up|Down)$/.test(e.code) && !e.composedPath().some(n => n.matches?.('input,select'))) { e.preventDefault(); menuNav(e.code === 'ArrowUp' ? -1 : 1); }
  });
  const hide = () => { if (!Q.has('nopause')) pause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide); addEventListener('pageshow', () => { last = performance.now(); });
  const want = Q.get('ch'), mode = Q.get('mode');
  if (Q.has('set') || Q.has('game') || Q.has('foes')) { const { sandbox } = await import('./sandbox.js'); launch({ id: 'sandbox', idx: -1, title: 'Sandbox', blurb: '', skips: 0 }, () => sandbox(Q), {}); }
  else if (want && LOADERS[want]) play(want, +Q.get('beat') || 0); else if (mode === 'brawl' || mode === 'rush') arena(mode); else toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  if (progress.mount) progress.mount({ hosts: [$('host')], boards: { [BOARDS.story]: 'Best chapter', [BOARDS.brawl]: 'Hold the Swamp', [BOARDS.rush]: 'Onion Rush' }, describe: Save.describe, apply: () => { if (screen === 'title') title(); else if (screen === 'chapters') chapters(); }, ready: c => link.setClient(c) });
  else if (QUICK) import('/sdk/labs.js').then(m => link.setClient(m.createLabs({ game: SLUG }))).catch(() => link.offline());
  else link.offline();
  setTimeout(() => link.offline(), 8000);
  window.S3 = { get g() { return g; }, get run() { return run; }, get screen() { return screen; }, get save() { return progress.data; }, V, dev, hud, link, audio, prefs, play, arena, pause, unpause, toTitle, skipScene };
}
boot().catch(e => { console.error(e); fatal('The game failed to start. Please reload.'); });
