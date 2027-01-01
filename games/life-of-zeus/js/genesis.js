// Entry point: screens, input, the course of a life and the frame loop.
import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T } from './tuning.js';
import { View } from './view.js';
import { Bot } from './bot.js';
import { Sound } from './audio.js';
import { Session } from './live.js';
import { R } from './referee.js';
import { createChapter, SCRIPTS } from './chapters.js';
import { CHAPTERS, BOON, CAUSES, FORMS, GODS, MANTLES, rankFor } from './content.js';
import { blank, validRecord, bankChapter, bankRun, bankCoop, describe, laurelOf, laurelCount, packRun, unpackRun } from './records.js';
import * as Run from './run.js';
import { drawTitle } from './title.js';
import { icon } from './beasts.js';
import { figure } from './props.js';
import { LOOKS } from './rig.js';
import { glow, circle, rad } from './paint.js';
import { fmt, roman, clamp } from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = new View($('view'));
const fontsReady = Promise.race([
  Promise.all(['800 40px Cinzel', '500 20px Alegreya', '800 20px Alegreya'].map(f => document.fonts.load(f))).catch(() => {}),
  new Promise(r => setTimeout(r, 2500)),
]);

if (params.has('trailer')) {
  document.body.dataset.screen = 'trailer'; $('bar').hidden = true;
  const { boot } = await import('./trailer.js');
  await fontsReady; boot(view);
} else start();

function start() {
  const quick = params.has('quick'), debug = params.has('debug') || quick;
  const PREFS = 'life-of-zeus.prefs-v1', SAVE = 'life-of-zeus.run-v1';
  const keeps = !quick;
  if (quick) view.low = true;
  const DEFAULT_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'Space', strike: 'KeyJ', dash: 'KeyK', smite: 'KeyL', down: 'KeyS' };
  const ALT = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', ArrowDown: 'down', KeyX: 'strike', KeyF: 'strike', Enter: 'strike', KeyC: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'smite', KeyV: 'smite', KeyQ: 'smite' };
  const NAMES = { left: 'Move left', right: 'Move right', jump: 'Jump', down: 'Drop down', strike: 'Strike', dash: 'Dash', smite: 'Smite' };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { muted: false, music: 0.7, sfx: 0.85, shake: reduced ? 0 : 0.8, flash: reduced ? 0.25 : 0.9, motion: !reduced, captions: true, hints: true, numbers: true, large: false, vibe: true, auto: false, touch: 'auto', speed: 100, assist: false, skip: false, keys: { ...DEFAULT_KEYS }, mantle: 0, god: 0 };
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
    for (const k in DEFAULT_KEYS) if (typeof saved.keys?.[k] === 'string' && /^[A-Za-z0-9]{1,20}$/.test(saved.keys[k])) prefs.keys[k] = saved.keys[k];
    for (const k of ['music', 'sfx', 'shake', 'flash']) prefs[k] = clamp(+prefs[k] || 0, 0, 1);
    if (![60, 70, 80, 90, 100].includes(prefs.speed)) prefs.speed = 100;
    if (!['auto', 'on', 'off'].includes(prefs.touch)) prefs.touch = 'auto';
    if (!MANTLES[prefs.mantle]) prefs.mantle = 0; if (!GODS[prefs.god]) prefs.god = 0;
  }
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));
  const progress = createProgress('life-of-zeus', { initial: blank(), valid: validRecord, legacy: () => null });
  const rec = () => progress.data;
  const mantle = () => (rec().total >= MANTLES[prefs.mantle].need ? prefs.mantle : 0);
  const sound = new Sound(prefs);
  const coarse = matchMedia('(pointer: coarse)');
  const body = document.body;

  let touched = false, screen = '', mode = 'solo', world = null, me = null, run = null, auto = null;
  let acc = 0, last = 0, stop = 0, slow = 0, slowK = 1, endT = 0, clock = 0, shownAt = 0, podiumDone = false, overAt = 0, kills0 = 0, startTotal = 0, hints = {}, hintT = 0;
  const title = { zap: null };

  // ------------------------------------------------------------ helpers
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const keyLabel = c => ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', Enter: 'ENTER', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ControlLeft: 'CTRL', Tab: 'TAB', Backspace: 'BKSP' })[c] ?? c.replace(/^Key|^Digit/, '').replace('Numpad', 'NUM ').toUpperCase();
  const touchOn = () => prefs.touch === 'on' || (prefs.touch === 'auto' && (coarse.matches || touched));
  const announce = t => { $('announce').textContent = t; };
  const buzz = ms => { if (prefs.vibe && touchOn() && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(ms); } catch { /* unsupported */ } };
  const SCREENS = ['title', 'card', 'boon', 'over', 'ending', 'podium'];
  const MAIN = { title: 'play', card: 'go', over: 'retry', ending: 'again', podium: 'next' };
  const assisted = () => prefs.assist || prefs.speed < 100;

  function show(s) {
    screen = s; body.dataset.screen = s; body.dataset.mode = mode;
    for (const id of SCREENS) $(id).hidden = id !== s;
    const playing = s === 'play';
    $('pause').hidden = !playing; $('settings').hidden = playing || s === 'paused';
    if (!playing) releaseAll();
    syncTouch(); shownAt = performance.now();
    if (SCREENS.includes(s)) $(s).scrollTop = 0;
    layout(); publish();
    if (world && !playing) { view.opts.hud = s === 'paused'; view.opts.captions = false; view.draw(1); }
  }

  const guarded = () => !quick && ['boon', 'over', 'ending', 'podium'].includes(screen) && performance.now() - shownAt < 450;
  const focus = id => { if (!touchOn()) $(id)?.focus({ preventScroll: true }); };
  const laurelIcons = n => { const s = el('span', { className: 'laurels' }); s.setAttribute('aria-label', `${n} of 3 laurels`); for (let i = 0; i < 3; i++) s.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}" aria-hidden="true"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z"/></svg>`); return s; };
  const boonChips = (ul, ids) => ul.replaceChildren(...ids.map(id => el('li', { textContent: BOON[id].name, title: BOON[id].text })));

  function applyPrefs() {
    Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0, captions: prefs.captions, hints: prefs.hints, numbers: prefs.numbers, text: prefs.large ? 1.18 : 1 });
    document.documentElement.classList.toggle('large', prefs.large);
    const k = prefs.keys; view.keys = { jump: keyLabel(k.jump), strike: keyLabel(k.strike), dash: keyLabel(k.dash), smite: keyLabel(k.smite), move: `${keyLabel(k.left)} / ${keyLabel(k.right)}` };
    $('mute').setAttribute('aria-pressed', String(prefs.muted)); $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    if (run && assisted()) run.ranked = false;
    sound.mix(); syncTouch(); layout();
  }
  let dprCap = 2;
  function layout() {
    const w = innerWidth, h = innerHeight, dpr = Math.max(1, Math.min(devicePixelRatio || 1, dprCap, Math.sqrt(3.7e6 / (w * h))));
    if (w !== view.w || h !== view.h || dpr !== view.dpr || !view.sized) { view.resize(w, h, dpr); view.sized = true; view.camX = null; }
    const cs = getComputedStyle($('bar'));
    view.inset.top = Math.max(0, parseFloat(cs.top) - 10); view.inset.right = Math.max(0, parseFloat(cs.right) - 10); view.inset.left = view.inset.right;
    view.barH = 50;
    const on = touchOn(); view.touch = on;
    view.bottomPad = on && h > w ? $('acts').getBoundingClientRect().height + 20 || 180 : 0;
    if (world && screen !== 'play') view.draw(1);
  }
  addEventListener('resize', layout);
  function syncTouch() { $('touch').hidden = !(touchOn() && screen === 'play'); }

  // ------------------------------------------------------------ title
  const loadRun = () => (keeps ? unpackRun(read(SAVE), Object.keys(BOON), Run.PHASES) : null);
  const storeRun = () => { if (keeps && run) storage.set(SAVE, packRun(run)); };
  function refreshTitle() {
    const r = rec(), s = loadRun();
    $('resumeRun').hidden = !s;
    if (s) $('resumeSub').textContent = `${roman(s.ch + 1)} · ${CHAPTERS[s.ch].title} · ${fmt(s.score)} glory`;
    $('play').firstElementChild.textContent = s ? 'Start over' : r.lives ? 'Live again' : 'Be born';
    $('play').classList.toggle('primary', !s);
    $('bestLine').textContent = [r.best ? `Best ${fmt(r.best)}` : '', laurelCount(r) ? `★ ${laurelCount(r)}/18` : '', r.lives ? `${r.lives} ${r.lives === 1 ? 'life' : 'lives'} lived` : ''].filter(Boolean).join('  ·  ');
    publish();
  }
  function toTitle() {
    closeAll(); session.stop(); world = me = run = auto = null; mode = 'solo'; view.world = null; view.hint = null;
    progress.menu(); refreshTitle(); sound.music('title'); sound.hush(false); sound.slow = 1;
    show('title'); focus($('resumeRun').hidden ? 'play' : 'resumeRun');
  }

  // ------------------------------------------------------------ a life
  function begin(opts = {}) {
    closeAll(); session.stop(); mode = 'solo';
    run = Run.newRun({ seed: quick ? 7 : (Math.random() * 2 ** 31) >>> 0, ...opts });
    enterRun();
  }
  function resume() { const s = loadRun(); if (!s) return begin(); closeAll(); session.stop(); mode = 'solo'; run = s; enterRun(); }
  function enterRun() { startTotal = rec().total; kills0 = run.stats.kills; progress.start('life-v1'); auto = null; build(); openCard(); }
  function build(cp = null, score = run.score) {
    if (assisted()) run.ranked = false;
    if (!cp && run.phase === 0) kills0 = run.stats.kills;
    world = createChapter({ ch: run.ch, phase: run.phase, cp, seed: run.seed + run.stats.falls * 13, boons: run.boons, score, assist: prefs.assist, quick, god: quick && !!auto, cycle: run.cycle });
    bindWorld();
  }
  function bindWorld() {
    me = world.me; view.bind(world); view.mantle = mantle(); view.hint = null; view.net = null;
    acc = stop = slow = endT = 0; hints = {}; hintT = 0; releaseAll();
    if (auto) auto = new Bot(world, me, { skill: 0.95 });
    layout();
  }
  function openCard() {
    const C = CHAPTERS[run.ch];
    $('cardNum').textContent = roman(run.ch + 1);
    $('cardKicker').textContent = `${C.place} · ${C.age}${run.cycle ? ` · Retelling ${run.cycle + 1}` : ''}`;
    $('cardTitle').textContent = C.title; $('cardText').textContent = C.card; $('cardGoal').textContent = C.goal;
    boonChips($('cardBoons'), run.boons);
    $('go').firstElementChild.textContent = run.phase > 0 ? 'Continue' : ['Let there be light', 'Pour the wine', 'Descend', 'To war', 'Ascend the throne', 'Face the Fates'][run.ch];
    const song = SCRIPTS[run.ch].phases[run.phase].music; if (song !== 'none') sound.music(song);
    sound.hush(true);
    storeRun(); show('card'); focus('go'); view.camX = null; view.fade = 0;
    announce(`Chapter ${run.ch + 1}: ${C.title}. ${C.card}`);
  }
  function go() {
    if (screen !== 'card') return;
    sound.play('confirm', 0.7); sound.hush(false);
    show('play'); document.activeElement?.blur?.();
    const C = CHAPTERS[run.ch];
    if (world.scene !== 'void' && world.dir.phase.era == null && !world.boss) view.showBanner(C.title, C.place, { kicker: `CHAPTER ${roman(run.ch + 1)}`, dur: 2.8 });
    view.fade = world.scene === 'void' ? 0 : 0.8;
  }

  function chapterDone(skipped = false) {
    Run.addStats(run, me.stats);
    const res = Run.closeChapter(run, me.score, skipped);
    if (!skipped) progress.checkpoint(bankChapter(rec(), { ch: res.ch, laurels: res.laurels, gained: res.gained, kills: Math.max(0, run.stats.kills - kills0) }));
    if (run.ch >= CHAPTERS.length - 1) return finish();
    run.offer = Run.offer(run);
    $('boonKicker').textContent = `${CHAPTERS[res.ch].title} · complete`;
    $('boonLaurels').replaceChildren(laurelIcons(res.laurels));
    const C = CHAPTERS[res.ch];
    $('boonStats').textContent = skipped ? 'Chapter skipped' : [`+${fmt(res.gained)} glory`, res.falls ? `cast down ${res.falls}×` : 'never cast down', `${clockStr(res.time)}${res.time <= C.par ? ' · swift' : ` · par ${clockStr(C.par)}`}`].join('  ·  ');
    $('choices').replaceChildren(...run.offer.map((b, i) => {
      const cv = el('canvas', { width: 152, height: 152 }), c = cv.getContext('2d');
      c.fillStyle = rad(c, 76, 76, 10, 74, ['#3a4a9a', '#141236']); circle(c, 76, 76, 70); c.fill(); c.strokeStyle = '#e8b85a'; c.lineWidth = 5; c.stroke();
      glow(c, 76, 76, 70, '#58b8ff', 0.5); icon(c, b.icon, 76, 76, 74, '#ffe9a8');
      const btn = el('button', { type: 'button' }, cv, el('strong', { textContent: `Zeus ${b.name}` }), el('em', { textContent: b.sub }), el('span', { textContent: b.text }), el('kbd', { textContent: String(i + 1) }));
      btn.dataset.boon = b.id; btn.onclick = () => choose(b.id); return btn;
    }));
    // If the tab closes here, resume at the next chapter with the first offer.
    if (keeps) storage.set(SAVE, packRun({ ...run, ch: run.ch + 1, boons: [...run.boons, run.offer[0].id] }));
    sound.hush(true); show('boon'); if (!touchOn()) $('choices').firstElementChild.focus({ preventScroll: true });
  }
  const clockStr = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function choose(id) {
    if (screen !== 'boon' || !run.offer?.some(b => b.id === id)) return;
    run.boons = [...run.boons, id]; run.offer = null; run.ch++;
    sound.play('chime', 0.8); build(); openCard();
  }
  function castDown() {
    const [why, tip] = CAUSES[me.lastHit] || ['Even gods stumble.', 'Watch for the wind-up and dash through it.'];
    $('overWhy').textContent = why; $('overTip').textContent = run.falls >= 3 && !prefs.assist ? `${tip} Assists in Settings can lend you extra ichor or slow time.` : tip;
    sound.hush(true); show('over'); focus('retry'); announce(`Cast down. ${why} ${tip}`);
  }
  function retry(fromPause = false) {
    if (!run || (!fromPause && screen !== 'over')) return;
    const e = world.dir.entry; Run.addStats(run, me.stats);
    run.phase = e.phase; build(e.cp, e.score);
    sound.hush(false); sound.slow = 1; sound.play('confirm', 0.6);
    show('play'); document.activeElement?.blur?.(); view.fade = 0.7;
  }
  function finish() {
    if (run.banked) return; run.banked = true;
    if (keeps) storage.set(SAVE, '');
    const before = rec(), score = run.score;
    progress.finish(run.ranked && score > 0 && !quick ? score : null, bankRun(before, { score, won: true, ranked: run.ranked }));
    const [, grade, rank] = rankFor(score), S = run.stats, lau = run.laurels.reduce((a, b) => a + (b || 0), 0);
    $('endQuip').textContent = S.falls === 0 ? 'Not once cast down. The Fates have filed a complaint.' : S.dodges > 25 ? 'You dodged everything except the passage of time, and then you dodged that too.' : 'Cause of death: none. Next of kin: most of Greece.';
    $('endGrade').textContent = grade; $('endRank').textContent = rank;
    const rows = [['Born', 'In secret'], ['Died', 'Never'], ['Age at death', 'Not applicable'], ['Foes vanquished', fmt(S.kills)], ['Perfect dodges', fmt(S.dodges)], ['Times cast down', fmt(S.falls)], ['Laurels', `${lau} / 18`], ['Time played', clockStr(S.time)]];
    $('endStats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
    $('finalScore').dataset.v = score; $('finalScore').textContent = fmt(score); run.tally = 0;
    $('finalNote').textContent = !run.ranked ? 'Unranked telling' : score > before.best ? (before.best ? 'A new best!' : 'Your first life on record') : `Best ${fmt(before.best)}`;
    const un = MANTLES.filter(m => m.need > startTotal && m.need <= rec().total).map(m => m.name);
    $('endUnlock').hidden = !un.length; $('endUnlock').textContent = `New mantle unlocked: ${un.join(', ')}`;
    sound.hush(false); sound.music('title'); sound.play('fanfare', 0.7);
    show('ending'); focus('again');
  }

  // ------------------------------------------------------------ pantheon
  const session = new Session({
    setup: () => ({ god: prefs.god, bots: 3, skipTo: quick ? R.waves * (R.waveMs + R.restMs) - 5000 : 0 }),
    onWorld: (w, h) => {
      const keep = screen === 'play' && me && world && !auto ? { held: [...held], keys: [...keysDown], src: [...srcHeld], padX, padPtr, act: [...actPtr] } : null;
    world = w; podiumDone = false; overAt = 0; bindWorld();
    if (keep) { // carry held controls into the new battle
      held.push(...keep.held); for (const k of keep.keys) keysDown.add(k); padX = keep.padX; padPtr = keep.padPtr;
      for (const [k, a] of keep.src) { srcHeld.set(k, a); if (a in me.in) me.in[a] = true; }
      for (const [k, b] of keep.act) { actPtr.set(k, b); b.classList.add('on'); }
      setX(); paintPad();
    }
      progress.start('pantheon-v1'); sound.music('battle'); sound.hush(false);
      if (screen === 'podium') show('play');
      view.showBanner(session.shared ? 'The Pantheon gathers' : 'Pantheon', session.shared ? `${session.humans} gods stand together` : `You fight as ${GODS[h.gi].name}`, { dur: 2.4 });
    },
  });
  function startCoop() { closeAll(); run = null; auto = null; mode = 'coop'; world = null; session.start(); show('play'); document.activeElement?.blur?.(); }
  function fillStandings(rows) {
    const key = rows.map(r => r.id + ':' + r.score).join(); if ($('standings').dataset.k === key) return; $('standings').dataset.k = key;
    $('standings').replaceChildren(...rows.slice(0, 8).map(r => {
      const n = el('span', { textContent: r.name }, el('small', { textContent: r.name === r.god ? '' : r.god ?? '' })); n.style.color = GODS[r.g]?.col ?? '';
      return el('li', { className: r.me ? 'me' : '' }, n, el('b', { textContent: fmt(r.score) }));
    }));
  }
  function podium() {
    podiumDone = true; const ref = session.ref, rows = session.standings(), mine = rows.find(r => r.me), score = clamp(Math.round(mine?.score ?? 0), 0, R.maxScore);
    progress.finish(score > 0 && !quick ? score : null, bankCoop(rec(), { score, won: ref.won, kills: mine?.kills ?? 0 }));
    $('podTitle').textContent = ref.won ? 'Olympus stands!' : ref.hearth <= 0 ? 'The Hearth went out' : 'The Titan endures';
    fillStandings(rows); sound.play(ref.won ? 'fanfare' : 'fall', 0.7); sound.hush(true);
    if (screen === 'play') { show('podium'); focus(session.shared ? 'leave' : 'next'); }
  }
  function coopFrame() {
    const ref = session.ref; if (!ref) return;
    if (quick && session.local && ref.thp > 400) ref.thp = 400;
    if (ref.wave > R.waves && !ref.done) sound.music('boss');
    if (ref.done && !podiumDone) { if (!overAt) { overAt = clock; releaseAll(); if (!ref.won) view.showBanner('Defeat', 'Olympus will rise again', { boss: true }); } if (clock - overAt > (quick ? 0.5 : 2.6)) podium(); }
    if (screen === 'podium') {
      $('next').hidden = session.shared && session.humans > 1;
      const t = `Next battle in ${Math.max(0, Math.ceil((ref.next - session.now) / 1000))}…`; if ($('nextIn').textContent !== t) $('nextIn').textContent = t;
      fillStandings(session.standings());
    }
  }

  // ------------------------------------------------------------ dialogs
  const dialogs = ['pauseMenu', 'helpMenu', 'chapterMenu', 'wardrobeMenu', 'settingsMenu'].map($);
  let binding = null;
  function closeAll() { for (const d of dialogs) if (d.open) d.close(); }
  function openDlg(id) { const d = $(id); if (!d.open) { d.showModal(); d.querySelector('.scroll')?.scrollTo(0, 0); } }
  for (const d of dialogs) {
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) return d.close(); if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { binding = null; sound.play('back', 0.5); if (d.id === 'pauseMenu') unpause(); });
  }
  function pause() {
    if (screen !== 'play' || !world || (mode === 'solo' && world.over)) return;
    releaseAll(); const co = mode === 'coop';
    $('pauseH').textContent = co ? 'Pantheon' : CHAPTERS[run.ch].title;
    $('pauseNote').textContent = co ? 'You step away from the battle while this is open.' : world.goal?.text || (world.boss && !world.boss.dead ? `Defeat ${world.boss.D.name}.` : CHAPTERS[run.ch].goal);
    boonChips($('pauseBoons'), co ? [] : run.boons);
    for (const [i, li] of [...$('pauseBoons').children].entries()) li.textContent = `${BOON[run.boons[i]].name}: ${BOON[run.boons[i]].text}`;
    $('restart').hidden = co; $('skipCh').hidden = co || !prefs.skip; $('quit').textContent = co ? 'Leave the Pantheon' : keeps ? 'Save and quit' : 'Quit to title';
    if (co) session.suspend();
    screen = 'paused'; body.dataset.screen = 'paused'; syncTouch(); $('pause').hidden = true;
    sound.hush(true); openDlg('pauseMenu'); publish();
  }
  function unpause() {
    if (screen !== 'paused') return;
    closeAll(); sound.hush(false); last = performance.now(); acc = 0;
    if (mode === 'coop') session.resume();
    show(mode === 'coop' && podiumDone ? 'podium' : 'play'); document.activeElement?.blur?.();
  }

  // ------------------------------------------------------------ input
  const held = [], keysDown = new Set(), srcHeld = new Map(); let padX = 0, padPtr = null; const actPtr = new Map();
  const canAct = () => screen === 'play' && me && world && !(mode === 'solo' && world.over);
  const setX = () => { if (me && !auto) me.in.x = held.length ? held[held.length - 1].d : padX; };
  const isHeld = a => [...srcHeld.values()].includes(a);
  function press(a, src) {
    if (!canAct() || auto) return; const I = me.in;
    if (a === 'left' || a === 'right') { if (!held.some(h => h.src === src)) held.push({ src, d: a === 'left' ? -1 : 1 }); return setX(); }
    srcHeld.set(src, a);
    if (a === 'down') { I.down = true; if (me.ground && me.plat) I.jumpP = true; return; }
    I[a + 'P'] = true; if (a === 'jump' || a === 'strike') I[a] = true;
  }
  function release(a, src) {
    if (a === 'left' || a === 'right') { const i = held.findIndex(h => h.src === src); if (i >= 0) held.splice(i, 1); return setX(); }
    srcHeld.delete(src);
    if (me && !auto && !isHeld(a) && a in me.in) me.in[a] = false;
  }
  function releaseAll() { held.length = 0; keysDown.clear(); srcHeld.clear(); padX = 0; padPtr = null; for (const b of actPtr.values()) b.classList.remove('on'); actPtr.clear(); paintPad(); if (me && world) world.clearInput(me); }
  const actFor = code => { for (const k in prefs.keys) if (prefs.keys[k] === code) return k; return ALT[code]; };

  addEventListener('keydown', e => {
    if (binding) { e.preventDefault(); return bindKey(e.code); }
    if (e.metaKey || e.ctrlKey || e.altKey || $('labs-panel')?.open) return;
    const code = e.code, custom = Object.values(prefs.keys).includes(code);
    if (code === 'KeyM' && !e.repeat && !custom) return toggleMute();
    if (screen === 'play') {
      if (code === 'Escape' || (code === 'KeyP' && !custom)) { e.preventDefault(); return pause(); }
      const a = actFor(code); if (!a) return;
      e.preventDefault(); if (e.repeat || keysDown.has(code)) return; keysDown.add(code); press(a, code); return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (e.repeat) { if (code === 'Space' || code === 'Enter') e.preventDefault(); return; }
    const onBtn = document.activeElement?.tagName === 'BUTTON';
    // A jump or click still in flight must not choose for the player.
    if ((code === 'Space' || code === 'Enter' || code === 'NumpadEnter') && guarded()) { e.preventDefault(); return; }
    if ((code === 'Space' || code === 'Enter' || code === 'NumpadEnter') && !onBtn) {
      const b = screen === 'title' && !$('resumeRun').hidden ? 'resumeRun' : MAIN[screen];
      if (b && !$(b).hidden && performance.now() - shownAt > 400) { e.preventDefault(); $(b).click(); }
    }
    if (code === 'KeyR' && screen === 'over') retry();
    if (screen === 'boon' && /^Digit[123]$/.test(code) && performance.now() - shownAt > 300) $('choices').children[+code[5] - 1]?.click();
  });
  addEventListener('keyup', e => { if (keysDown.delete(e.code)) { const a = actFor(e.code); if (a) release(a, e.code); } });
  addEventListener('blur', releaseAll);

  // mouse: left strikes, right smites
  const stage = $('game');
  stage.addEventListener('pointerdown', e => {
    if (!canAct()) return;
    if (e.pointerType === 'mouse') { const a = e.button === 2 ? 'smite' : e.button === 0 ? 'strike' : null; if (a) { e.preventDefault(); press(a, 'mouse'); } }
    // In the wordless beats a tap anywhere answers.
    else if (world.dir?.phase.input) { press('strike', 'tap'); release('strike', 'tap'); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerType === 'mouse' && srcHeld.has('mouse')) release(srcHeld.get('mouse'), 'mouse'); });

  const capture = (n, e) => { try { n.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } };
  const pad = $('pad'), padBtns = [...pad.children];
  function paintPad() { for (const b of padBtns) b.classList.toggle('on', held.some(h => h.src === 'pad' && h.d === +b.dataset.dir)); }
  function padMove(e) {
    const r = pad.getBoundingClientRect(), d = e.clientX < r.left + r.width / 2 ? -1 : 1, h = held.find(h => h.src === 'pad');
    if (h) { if (h.d !== d) { h.d = d; setX(); } } else press(d < 0 ? 'left' : 'right', 'pad');
    paintPad();
  }
  pad.addEventListener('pointerdown', e => { e.preventDefault(); padPtr = e.pointerId; capture(pad, e); padMove(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padPtr) padMove(e); });
  const padUp = e => { if (e.pointerId !== padPtr) return; padPtr = null; release('left', 'pad'); paintPad(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, padUp);
  const acts = Object.fromEntries([...document.querySelectorAll('.act')].map(b => [b.dataset.act, b]));
  for (const [a, b] of Object.entries(acts)) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); capture(b, e); actPtr.set(e.pointerId, b); b.classList.add('on'); press(a, 't' + e.pointerId); });
    const up = e => { if (actPtr.get(e.pointerId) !== b) return; actPtr.delete(e.pointerId); b.classList.remove('on'); release(a, 't' + e.pointerId); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touched) { touched = true; syncTouch(); layout(); } }, true);

  let gpPrev = [];
  function pollGamepad() {
    const gp = navigator.getGamepads && [...navigator.getGamepads()].find(g => g?.connected); if (!gp) return;
    const now = gp.buttons.map(b => b.pressed), hit = i => now[i] && !gpPrev[i], up = i => !now[i] && gpPrev[i];
    if (screen === 'play') {
      const ax = gp.axes[0] || 0, mag = Math.abs(ax), nx = now[14] ? -1 : now[15] ? 1 : mag > 0.2 ? Math.sign(ax) * Math.min(1, ((mag - 0.2) / 0.6) ** 1.5 + 0.25) : 0;
      if (nx !== padX) { padX = nx; setX(); }
      for (const [i, a] of [[0, 'jump'], [2, 'strike'], [7, 'strike'], [1, 'dash'], [5, 'dash'], [3, 'smite'], [6, 'smite'], [13, 'down']]) { if (hit(i)) press(a, 'g' + i); if (up(i)) release(a, 'g' + i); }
      if (hit(9)) pause();
    } else {
      const dlg = [...document.querySelectorAll('dialog[open]')].pop();
      if (hit(9) && screen === 'paused') closeAll();
      else if (hit(1) && dlg) dlg.close();
      else if (hit(0)) { const f = document.activeElement; if (f?.tagName === 'BUTTON') f.click(); else if (MAIN[screen]) $(MAIN[screen]).click(); }
      else if (hit(12) || hit(13) || hit(14) || hit(15)) { const list = [...(dlg || $(screen) || body).querySelectorAll('button')].filter(b => b.offsetParent); const i = list.indexOf(document.activeElement); list[(i + (hit(12) || hit(14) ? -1 : 1) + list.length) % list.length]?.focus(); }
    }
    gpPrev = now;
  }

  // ------------------------------------------------------------ wiring
  for (const id of ['boon', 'over', 'ending', 'podium']) $(id).addEventListener('click', e => { if (guarded()) { e.stopPropagation(); e.preventDefault(); } }, true);
  const click = (id, fn) => $(id).addEventListener('click', e => { sound.play('ui', 0.6); fn(e); });
  function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); }
  click('play', () => begin()); click('resumeRun', resume); click('again', () => begin({ cycle: Math.min(1000, (run?.cycle ?? 0) + 1) }));
  click('coop', startCoop); click('endCoop', startCoop);
  $('go').onclick = go; $('retry').onclick = () => retry();
  click('overQuit', toTitle); click('home', toTitle); click('leave', toTitle); click('next', () => session.skip());
  $('pause').onclick = pause; $('mute').onclick = toggleMute; $('resume').onclick = () => $('pauseMenu').close();
  click('restart', () => { screen = 'x'; closeAll(); retry(true); });
  click('skipCh', () => { if (!run) return; screen = 'x'; closeAll(); run.ranked = false; chapterDone(true); });
  click('quit', () => { if (run && world && !run.banked) { Run.addStats(run, me.stats); run.phase = world.dir.i; run.score = Math.round(world.dir.entry.score); storeRun(); } screen = 'x'; toTitle(); });
  const openHelp = () => { fillHelp(); openDlg('helpMenu'); }, openSettings = () => { fillSettings(); openDlg('settingsMenu'); };
  click('help', openHelp); click('pauseHelp', openHelp); click('settings', openSettings); click('pauseSettings', openSettings);
  click('chapters', () => { fillChapters(); openDlg('chapterMenu'); });
  click('wardrobe', () => { fillWardrobe(); openDlg('wardrobeMenu'); });
  $('title').addEventListener('click', e => { if (e.target.closest('button, a, .menu')) return; title.zap = clock; sound.play('smite', 0.5); });

  function fillHelp() {
    const k = prefs.keys, t = touchOn();
    const rows = t ? [[['◀ ▶'], 'Move'], [['JUMP'], 'Jump. Hold for height, press again in the air'], [['STRIKE'], 'Attack. Hold to keep attacking'], [['DASH'], 'Dash through danger'], [['SMITE'], 'Spend Storm on your special']]
      : [[[k.left, k.right], 'Move (or arrow keys)'], [[k.jump], 'Jump (or W, ↑). Hold for height, press again in the air'], [[k.down], 'Drop through a ledge'], [[k.strike], 'Attack (or X, left click). Hold to keep attacking'], [[k.dash], 'Dash (or Shift, C)'], [[k.smite], 'Special (or E, right click)'], [['ESC'], 'Pause. M mutes']];
    $('helpKeys').replaceChildren(...rows.flatMap(([ks, d]) => [el('dt', {}, ...ks.flatMap((c, i) => [i ? ' ' : '', el('kbd', { textContent: t || c === 'ESC' ? c : keyLabel(c) })])), el('dd', { textContent: d })]));
  }
  function fillChapters() {
    const r = rec();
    $('chapterList').replaceChildren(...CHAPTERS.map((C, i) => {
      const open = i <= r.reached;
      const b = el('button', { type: 'button' }, el('b', { textContent: roman(i + 1) }), el('span', {}, el('strong', { textContent: open ? C.title : 'Unwritten' }), el('small', { textContent: open ? C.place : 'Reach this chapter to replay it' })), laurelIcons(laurelOf(r, i)));
      if (!open) b.setAttribute('aria-disabled', 'true');
      b.onclick = () => { if (!open) return sound.play('refuse'); sound.play('confirm', 0.6); begin({ ch: i }); };
      return el('li', {}, b);
    }));
  }
  function portrait(look, bolt) { const cv = el('canvas', { width: 168, height: 192 }), c = cv.getContext('2d'); glow(c, 84, 100, 90, bolt, 0.35); figure(c, look, 80, 200, 1, { t: 1 }, { s: 1.12, boltCol: bolt }); return cv; }
  function fillWardrobe(focusSel) {
    const r = rec(), nxt = MANTLES.find(m => m.need > r.total);
    $('wdNote').textContent = `${fmt(r.total)} lifetime glory. ` + (nxt ? `The ${nxt.name} mantle unlocks at ${fmt(nxt.need)}.` : 'Every mantle is yours.');
    const pick = (list, box, cur, set) => $(box).replaceChildren(...list.map((it, i) => {
      const b = el('button', { type: 'button' }, it.cv, it.name, el('small', { textContent: it.sub }));
      b.setAttribute('aria-pressed', String(i === cur)); if (it.lock) b.setAttribute('aria-disabled', 'true');
      b.onclick = () => { if (it.lock) return sound.play('refuse'); set(i); savePrefs(); sound.play('ui'); fillWardrobe([box, i]); };
      return b;
    }));
    pick(MANTLES.map((m, i) => ({ name: m.name, lock: r.total < m.need, sub: r.total < m.need ? `${fmt(m.need)} glory` : i === mantle() ? 'Worn' : 'Wear', cv: portrait({ ...LOOKS.zeus, cape: m.cape }, m.bolt) })), 'mantles', mantle(), i => { prefs.mantle = i; });
    pick(GODS.map(g => ({ name: g.name, sub: g.realm, cv: portrait(LOOKS[g.id], g.col) })), 'gods', prefs.god, i => { prefs.god = i; });
    if (focusSel) $(focusSel[0]).children[focusSel[1]].focus({ preventScroll: true });
  }

  const ranges = { oMusic: 'music', oSfx: 'sfx', oShake: 'shake', oFlash: 'flash' }, checks = { oMotion: 'motion', oCaptions: 'captions', oHints: 'hints', oNumbers: 'numbers', oText: 'large', oVibe: 'vibe', oAuto: 'auto', oAssist: 'assist', oSkip: 'skip' };
  for (const [id, k] of Object.entries(ranges)) $(id).addEventListener('input', e => { prefs[k] = e.target.value / 100; if (k === 'sfx' || k === 'music') prefs.muted = false; applyPrefs(); savePrefs(); });
  $('oSfx').addEventListener('change', () => sound.play('confirm', 0.6));
  for (const [id, k] of Object.entries(checks)) $(id).addEventListener('change', e => {
    prefs[k] = e.target.checked; applyPrefs(); savePrefs();
    if (k === 'assist' && prefs.assist && run && world && !world.assist) { world.assist = true; me.maxHp += T.assistHp; me.hp += T.assistHp; }
    if (k === 'skip') $('skipCh').hidden = !run || !prefs.skip;
  });
  $('oTouch').onchange = e => { prefs.touch = e.target.value; savePrefs(); applyPrefs(); };
  $('oSpeed').onchange = e => { prefs.speed = +e.target.value; savePrefs(); applyPrefs(); };
  function fillSettings() { for (const [id, k] of Object.entries(ranges)) $(id).value = Math.round(prefs[k] * 100); for (const [id, k] of Object.entries(checks)) $(id).checked = prefs[k]; $('oTouch').value = prefs.touch; $('oSpeed').value = prefs.speed; $('bindNote').textContent = ''; fillBinds(); }
  function fillBinds() { $('binds').replaceChildren(...Object.keys(NAMES).map(a => { const b = el('button', { type: 'button', className: binding === a ? 'wait' : '' }, NAMES[a], el('kbd', { textContent: binding === a ? '…' : keyLabel(prefs.keys[a]) })); b.onclick = () => { binding = a; $('bindNote').textContent = `Press a key for ${NAMES[a]}. Esc cancels.`; fillBinds(); }; return b; })); }
  function bindKey(code) {
    const a = binding; binding = null; let note = '';
    if (code !== 'Escape' && /^[A-Za-z0-9]{1,20}$/.test(code)) { const o = Object.keys(prefs.keys).find(k => k !== a && prefs.keys[k] === code); if (o) { prefs.keys[o] = prefs.keys[a]; note = `Swapped with ${NAMES[o]}.`; } prefs.keys[a] = code; savePrefs(); applyPrefs(); }
    $('bindNote').textContent = note; fillBinds(); $('binds').children[Object.keys(NAMES).indexOf(a)]?.focus();
  }
  $('resetKeys').onclick = () => { prefs.keys = { ...DEFAULT_KEYS }; binding = null; $('bindNote').textContent = ''; savePrefs(); applyPrefs(); fillBinds(); };

  // ------------------------------------------------------------ simulation → senses
  function hint(key, act, text, after = 1, dur = 4) {
    if (!prefs.hints || auto) return; hints[key] = (hints[key] || 0) + 1;
    if (hints[key] === after) { view.hint = { act, text }; hintT = dur; }
  }
  function onEvent(e) {
    const mine = !e.h || e.h === me;
    view.on(e); sound.event(e, mine, view.camX ?? 800);
    if (mode === 'coop') { session.relay(e); if (mine && e.type === 'hurt') buzz(50); if (e.type === 'wave' && e.n === 1) hint('coop', 'strike', 'Stop foes before they reach the Hearth', 1, 5); return; }
    const hs = T.on.hitStop && !quick;
    switch (e.type) {
      case 'phase':
        sound.music(e.music); view.hint = null;
        { const nx = SCRIPTS[run.ch].phases[e.i + 1]; if (nx) sound.ask(nx.music); }
        if (e.i !== run.phase) { run.phase = e.i; run.score = Math.round(me.score); Run.addStats(run, me.stats); storeRun(); }
        break;
      case 'hit': if (hs && mine && e.h) { if (e.kind === 'heavy') stop = Math.max(stop, T.hitStopLightSec); else if (e.kind === 'smite') stop = Math.max(stop, T.hitStopMedSec); } break;
      case 'block': if (mine && e.h) { if (e.f.kind === 'hoplite') hint('shield', 'dash', 'Dash through guards to get behind their shields', 4); } break;
      case 'kill': if (hs && e.h === me && !e.f.objective) stop = Math.max(stop, e.f.heavy ? T.hitStopHeavySec : T.hitStopLightSec * 1.5); if (e.h === me) buzz(15); break;
      case 'smite': case 'blast': if (e.kind !== 'clap') buzz(40); if (view.hint?.act === 'smite') view.hint = null; break;
      case 'hurt': if (hs) stop = Math.max(stop, T.hitStopHeavySec); buzz(80); hint('dash', 'dash', 'Dash just before a hit lands to pass through it', 3); break;
      case 'dodge': if (T.on.slowMo) { slow = T.perfectSlowSec; slowK = 0.35; } buzz(25); break;
      case 'stormReady': if (!me.stats.smites) hint('smite' + run.ch, 'smite', FORMS[me.form].smite ? 'Storm is ready. Smite!' : 'Storm is ready. Unleash a thunderclap', 1); break;
      case 'bossDown': if (T.on.slowMo) { slow = 1.3; slowK = T.slowMoScale; } buzz([60, 40, 120]); break;
      case 'down': run.falls++; run.stats.falls++; if (T.on.slowMo) { slow = T.slowMoSec; slowK = T.slowMoScale; } buzz(200); break;
      case 'ascend': buzz([50, 50, 150]); break;
      case 'hush': sound.hush(true); setTimeout(() => { if (screen === 'play') sound.hush(false); }, 2200); break;
      case 'shatterEnd': sound.music('after'); break;
      case 'clear': if (run.ch < 5) view.showBanner('Chapter complete', CHAPTERS[run.ch].title, { dur: T.clearDelaySec }); break;
      case 'say': announce(`${e.name || e.who}: ${e.text}`); break;
    }
  }
  function drain() { if (!world?.events.length) return; const evs = world.events; world.events = []; for (const e of evs) onEvent(e); }
  function tick() {
    if (auto) { if (auto.w !== world) auto = new Bot(world, me); auto.update(T.stepSec); }
    else if (prefs.auto && !isHeld('strike')) me.in.strike = !world.dir?.phase.input && !me.carry && !!world.findTarget(me, 600);
    if (mode === 'coop') { const w0 = world; session.step(T.stepSec); if (w0 !== world) return; }
    else { world.step(T.stepSec); if (!world.over) run.time += T.stepSec; }
    drain();
  }

  let frames = 0, slowFrames = 0, pubT = 0, bgT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1); clock += dt;
    pollGamepad();
    if (screen === 'play' && raw < 0.5) { frames++; if (raw > 0.024) slowFrames++; if (frames >= 120) { if (slowFrames > 60) { if (view.dpr > 1) { dprCap = Math.max(1, view.dpr - 0.5); layout(); } else view.low = true; view.fx.budget = Math.max(0.4, view.fx.budget - 0.2); } frames = slowFrames = 0; } }

    if (screen === 'title' || !world) {
      const c = view.c; c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      drawTitleFrame(c); return;
    }
    const live = mode === 'coop' && session.shared;
    const running = screen === 'play' || (mode === 'coop' && screen === 'podium');
    if (running) {
      drain();
      let sdt = dt * (mode === 'solo' ? prefs.speed / 100 : 1) * (quick && !live ? 4 : 1);
      if (slow > 0) { slow -= dt; sdt *= slow < 0.25 ? 1 - (1 - slowK) * (slow / 0.25) : slowK; }
      sound.slow = slow > 0 ? 0.8 : 1;
      if (stop > 0) { stop -= dt; sdt = 0; }
      if (live) sdt = Math.min(raw, 0.25);
      acc += sdt; let n = 0; const cap = live || quick ? 30 : T.maxCatchUpSteps;
      while (acc >= T.stepSec && n < cap) { tick(); acc -= T.stepSec; n++; if (stop > 0) { acc = 0; break; } }
      if (n >= cap) acc = 0;
      if (hintT > 0 && (hintT -= dt) <= 0) view.hint = null;
      if (mode === 'solo') {
        if (!world.over && me.idle > T.hintAfterSec && !world.prompt && !me.frozen) { const way = world.dir.way(); if (way) hint('idle' + world.dir.i + Math.floor(world.t / 30), way.act || 'move', world.goal?.text || 'Keep going'); else if (!world.findTarget(me)) hint('idle2' + world.dir.i, 'move', world.goal?.text || 'Explore'); }
        if (world.over) {
          endT += dt; for (const h of world.heroes) { h.px = h.x; h.py = h.y; }
          const wait = quick ? 0.3 : world.won ? (run.ch === 5 ? 0.6 : T.clearDelaySec) : T.retryDelaySec;
          if (endT > wait) { world.won ? chapterDone() : castDown(); }
        }
      } else coopFrame();
    }
    if (!world) return;
    if (running) view.update(stop > 0 ? dt * 0.2 : slow > 0 ? dt * 0.5 : dt);
    if (screen === 'ending' && run.tally < 1) { run.tally = Math.min(1, run.tally + dt / 1.4); $('finalScore').textContent = fmt(run.score * (1 - (1 - run.tally) ** 3)); }
    view.opts.hud = screen === 'play' || screen === 'paused'; view.opts.captions = prefs.captions && view.opts.hud;
    bgT -= dt;
    if (screen === 'play' || (running && bgT <= 0)) { bgT = 0.1; view.draw(running && stop <= 0 && !(mode === 'solo' && world.over) ? clamp(acc / T.stepSec, 0, 1) : 1); }
    if ((pubT -= dt) <= 0) { pubT = 0.1; publish(); syncActs(); }
  }

  let heroBox = null, boxKey = '';
  function drawTitleFrame(c) {
    const W = view.w, H = view.h, M = MANTLES[mantle()], o = { motion: prefs.motion ? 1 : 0, flash: prefs.flash, zap: title.zap, cape: mantle() ? M.cape : null, bolt: M.bolt };
    if (H > W) {
      const key = `${W}x${H}${prefs.large}${$('bestLine').textContent}${!!$('labs-open')}${$('resumeRun').hidden}`;
      if (key !== boxKey) { boxKey = key; const a = document.querySelector('.tag').getBoundingClientRect(), b = document.querySelector('.menu').getBoundingClientRect(); const top = a.top + 30, room = b.top - top; heroBox = room > 90 ? { hx: W / 2, hy: b.top - 8, hs: Math.min(room / 215, W / 260) } : { noHero: true }; }
      Object.assign(o, heroBox);
    } else if (H < 520) Object.assign(o, { hx: W * 0.82, hs: H / 250 });
    drawTitle(c, W, H, prefs.motion || (title.zap != null && clock - title.zap < 1) ? clock : 2, o);
  }

  function syncActs() {
    if (!me || $('touch').hidden) return;
    const F = FORMS[me.form], cine = !!world.dir?.phase.input, can = world.canSmite(me);
    const sl = cine ? (world.scene === 'void' ? 'KINDLE' : 'OBJECT') : F.atk === 'wail' ? 'WAIL' : 'STRIKE', ml = F.smite ? 'SMITE' : 'CLAP';
    view.touchLabel = { strike: sl, smite: ml };
    const set = (b, t) => { const n = b.lastElementChild; if (n.textContent !== t) n.textContent = t; };
    set(acts.strike, sl); set(acts.smite, ml);
    acts.smite.classList.toggle('gone', !can || cine); acts.smite.classList.toggle('off', me.storm < T.smiteCost); acts.smite.classList.toggle('ready', can && me.storm >= T.smiteCost);
    acts.jump.classList.toggle('gone', cine); acts.dash.classList.toggle('gone', cine); pad.style.visibility = cine ? 'hidden' : '';
    const want = (world.prompt || view.hint)?.act; for (const k in acts) acts[k].classList.toggle('hot', k === want); pad.classList.toggle('hot', want === 'move');
  }

  const DYN = ['score', 'hp', 'maxHp', 'storm', 'x', 'y', 'ch', 'phase', 'form', 'foes', 'boons', 'boss', 'net', 'peers', 'gods', 'shared', 'state', 'wave'];
  function publish() {
    const d = body.dataset, r = rec();
    d.best = r.best; d.runs = r.runs; d.lives = r.lives; d.reached = r.reached;
    if (!world || !me) { for (const k of DYN) delete d[k]; return; }
    d.score = Math.round(me.score); d.hp = me.hp; d.maxHp = me.maxHp; d.storm = Math.floor(me.storm); d.x = Math.round(me.x); d.y = Math.round(me.y); d.form = me.form;
    d.foes = world.foes.filter(f => !f.dead).length; d.boss = world.boss && !world.boss.dead ? world.boss.kind : '';
    if (mode === 'solo' && run) { d.ch = run.ch + 1; d.phase = world.dir.phase.id; d.boons = run.boons.length; for (const k of ['net', 'peers', 'gods', 'shared', 'state', 'wave']) delete d[k]; }
    else if (session.ref) {
      for (const k of ['ch', 'phase', 'boons']) delete d[k];
      const st = session.status; d.net = st; d.peers = session.dir.peers.size; d.gods = world.heroes.length; d.shared = session.shared ? 1 : 0; d.state = session.over ? 'over' : 'play'; d.wave = session.ref.wave;
      const label = st === 'live' ? `Live · ${session.humans} gods` : st === 'open' ? 'Open · allies until others join' : st === 'joining' ? 'Seeking gods…' : 'Offline · allied gods';
      view.net = [label, st];
    }
  }

  lifecycle(() => { releaseAll(); if (screen === 'play') pause(); }, () => { last = performance.now(); acc = 0; if (mode === 'coop' && session.active && screen !== 'paused') session.join(); });

  applyPrefs(); refreshTitle(); show('title'); sound.music('title');
  progress.mount({ hosts: [$('boardHost'), $('boardHost2')], boards: { 'life-v1': 'Greatest life', 'pantheon-v1': 'Greatest stand' }, describe, apply: () => refreshTitle(), ready: c => session.setClient(c) });
  if (debug) addEventListener('error', () => { body.dataset.errors = +(body.dataset.errors || 0) + 1; });
  if (debug) window.zeus = {
    get world() { return world; }, get me() { return me; }, get run() { return run; }, get screen() { return screen; }, get piloted() { return !!auto; }, session, view, T, prefs,
    auto(on = true) { auto = on && world ? new Bot(world, me, { skill: 0.95 }) : null; if (world && quick) world.god = !!auto; if (!on) releaseAll(); },
    start(ch, phase = 0) { begin({ ch }); if (phase) { run.phase = phase; build(); } go(); },
    next() { if (mode === 'solo' && world) { world.dir.next(); drain(); } },
    win() { if (mode === 'solo' && world) { world.finish(true); drain(); } },
    lose() { if (mode === 'solo' && world) { world.god = false; me.revived = true; world.fell(me, 'shade'); me.lastHit = 'shade'; drain(); } },
  };
  requestAnimationFrame(t => { last = t; frame(t); });
}
