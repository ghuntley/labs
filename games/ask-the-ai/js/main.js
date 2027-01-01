import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, FX, clamp } from './tuning.js';
import { ROUNDS, DIFFS, offerPerks, hash } from './rules.js';
import { Duel } from './duel.js';
import { Pilot } from './pilot.js';
import { View } from './view.js';
import { Sound, MENU_SONG } from './audio.js';
import { cuesFor } from './cues.js';
import { Press, randomSeed } from './net.js';
import { blank, validRecord, bank, withEnding, describe, CLIPS, bits, starOf, RANKS } from './records.js';
import * as L from './lines.js';
import { lineOf } from './hud.js';
import { LOOKS, CREW, SHELLS, drawHost, drawFrank } from './chars.js';
import { drawTitle, drawLogo, drawConfess, drawPaper } from './scenes.js';
import { INK, KCOL, circ, rr, fs, icon, badge, clearWrap } from './paint.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;

if (params.has('trailer')) import('./trailer.js').then(m => m.boot($('view')));
else boot();

function boot() {
  // ?quick shortens interviews for automated runs and keeps records in memory.
  const quick = params.has('quick'), auto = params.has('auto');
  const PREFS = 'ask-the-ai.prefs-v1';
  const ACTIONS = { c0: 'Press', c1: 'Focus', c2: 'Receipts', c3: 'Charm', grab: 'Catch', grill: 'Grill' };
  const DEFAULT_KEYS = { c0: 'KeyA', c1: 'KeyS', c2: 'KeyD', c3: 'KeyF', grab: 'Space', grill: 'KeyE' };
  const ALT = { Digit1: 'c0', Digit2: 'c1', Digit3: 'c2', Digit4: 'c3', Numpad1: 'c0', Numpad2: 'c1', Numpad3: 'c2', Numpad4: 'c3', KeyJ: 'c0', KeyK: 'c1', KeyL: 'c2', Semicolon: 'c3' };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.6, sfx: 0.8, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, speed: 1,
    assist: false, autoGrill: false, hints: true, captions: false, big: false, vibe: true, muted: false, look: 0, diff: 'normal', keys: { ...DEFAULT_KEYS } };
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const k in prefs) if (k !== 'keys' && typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k];
    for (const k in DEFAULT_KEYS) if (typeof saved.keys?.[k] === 'string') prefs.keys[k] = saved.keys[k];
    prefs.speed = clamp(prefs.speed || 1, 0.5, 1);
    if (!DIFFS[prefs.diff]) prefs.diff = 'normal';
  }
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));
  const keyLabel = code => ({ Space: 'Space', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Enter: 'Enter', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' })[code] ?? code.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');

  const progress = createProgress('ask-the-ai', { initial: blank(), valid: validRecord, legacy: () => null });
  let mem = quick ? blank() : null;
  const rec = () => mem ?? progress.data;
  const keep = r => { if (quick) mem = r; else progress.checkpoint(r); };
  const LOOK_OPEN = [() => true, r => r.cleared >= 2, r => r.cleared >= 3, r => r.cleared >= 4, r => r.shows >= 1, r => bits(r.endings) >= 3, r => bits(r.clips) >= 10, r => r.gotchas >= 200];
  const look = () => (LOOKS[prefs.look] && LOOK_OPEN[prefs.look](rec()) ? prefs.look : 0);

  const view = new View($('view'), prefs);
  const sound = new Sound(prefs);
  view.keyName = a => keyLabel(prefs.keys[a] ?? '');
  let touch = matchMedia('(pointer: coarse)').matches;
  let screen = 'title', mode = 'none', d = null, seat = null, run = null, pilot = new Pilot(0.9, 3);
  let acc = 0, last = performance.now(), clock = 0, sceneT = 0, shownAt = 0, banked = false, lastTick = -1, ending = null;

  const fmt = n => Math.round(n).toLocaleString('en-US');
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const rich = (node, s) => { node.replaceChildren(...s.split('{bleep}').flatMap((p, i) => i ? [el('span', { className: 'bleep', textContent: '#@$%!' }), p] : [p])); return node; };
  const say = s => { $('announce').textContent = L.plain(s); };

  // ------------------------------------------------------------ layout
  let quality = 1, slowN = 0, sampN = 0;
  function resize() {
    const cs = getComputedStyle($('safe'));
    view.insets = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    const w = innerWidth, h = innerHeight;
    view.resize(w, h, Math.max(0.75, Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)))) * quality, touch);
  }
  addEventListener('resize', resize);
  document.fonts?.ready.then(clearWrap);
  for (const f of ['40px "Bowlby One"', '800 20px "Bricolage Grotesque"', '700 20px "Space Mono"']) document.fonts?.load(f).then(clearWrap, () => {});

  // ------------------------------------------------------------ chrome
  const SCREENS = ['title', 'result', 'perks', 'finale', 'ending', 'podium'];
  function show(s) {
    screen = s; shownAt = performance.now();
    body.dataset.screen = s;
    for (const id of SCREENS) $(id).hidden = id !== s;
    const inGame = s === 'play';
    $('pause').hidden = !inGame;
    $('help').hidden = $('settings').hidden = inGame || s === 'paused' || s === 'ending';
    $('bar').hidden = s === 'paused';
    if (document.activeElement && document.activeElement !== body && !document.activeElement.closest('dialog')) document.activeElement.blur();
    if ($(s)) $(s).scrollTop = 0;
    publish();
  }
  const fresh = (ms = 350) => performance.now() - shownAt < ms;
  const openDialog = () => document.querySelector('dialog[open]');
  const open = id => { const g = $(id); if (!g.open) { g.showModal(); g.scrollTop = 0; } };
  const buzz = p => { if (prefs.vibe && touch && navigator.vibrate) try { navigator.vibrate(p); } catch { /* unsupported */ } };

  // ------------------------------------------------------------ title
  function refreshTitle() {
    const r = rec();
    $('record').textContent = r.rounds ? describe(r) : '';
    $('playSub').textContent = prefs.diff === 'chill' ? 'Five interviews · Friendly chat' : prefs.diff === 'hard' ? 'Five interviews · Hardball' : 'Five interviews, one answer';
  }
  function closeRun() {
    if (run && !run.closed) { run.closed = true; if (!quick) progress.finish(run.ranked && run.score > 0 ? run.score : null); }
  }
  function toTitle() {
    closeRun();
    press.stop();
    mode = 'none'; d = seat = run = ending = null;
    for (const g of document.querySelectorAll('dialog[open]')) if (g.id !== 'labs-panel') g.close();
    view.reset(null);
    if (!quick) progress.menu();
    refreshTitle(); sceneT = 0;
    sound.song(MENU_SONG); sound.layers({ base: 1, drive: 0.8, hype: 0 }, true); sound.fade(1);
    show('title');
  }

  // ------------------------------------------------------------ solo
  const assisted = () => prefs.speed < 1 || prefs.assist;
  function startRun(from = 0) {
    const seed = randomSeed();
    run = { seed, round: from, from, perks: [], score: 0, tries: 0, ranked: from === 0 && prefs.diff !== 'chill' && !assisted(), gotchas: 0, best: 0 };
    for (let i = 0; i < from; i++) run.perks.push(offerPerks(seed, i, run.perks)[0]);
    mode = 'solo'; seat = null; ending = null;
    if (!quick) { if (run.ranked) progress.start('season-v1'); else progress.hold(); }
    startRound();
  }
  function startRound() {
    const R = ROUNDS[run.round], first = rec().cleared <= run.round;
    d = new Duel({ seed: hash(run.seed, run.round * 10 + run.tries), round: run.round, diff: prefs.diff, perks: run.perks,
      intro: quick ? 0.6 : run.tries ? T.retryIntroSec : T.introSec + (run.round === 0 && first ? 0.8 : 0.4),
      teach: run.round === 0 && first && !quick && prefs.hints, hp: quick ? 40 : undefined });
    d.teachNew = R.fresh !== undefined && first && !quick && prefs.hints;
    attach();
    view.coach = run.round === 0 || first;
    if (assisted()) run.ranked = false;
  }
  function attach(s = null) {
    seat = s; banked = false; acc = 0; lastTick = -1;
    view.reset(d, s, { look: look(), nameOf: id => press.name(id) });
    view.coach = false;
    sound.song(d.round % 5); sound.fade(1); sound.layers({ base: 1, drive: 0, hype: 0 }, true);
    if (d.phase === 'intro') { sound.play('host', 1); setTimeout(() => { if (screen === 'play' && d?.phase === 'intro') sound.play('bleep', 0, 0.8); }, 450); }
    say(`${L.ROUND_TEXT[d.round % 5].name}. ${L.QUESTION}`);
    show('play');
  }

  function newsSince(a, b) {
    const out = [];
    CLIPS.forEach((c, i) => { if ((b.clips >> i & 1) && !(a.clips >> i & 1)) out.push(`New clipping: ${c.name}`); });
    LOOKS.forEach((l, i) => { if (LOOK_OPEN[i](b) && !LOOK_OPEN[i](a)) out.push(`New outfit: ${l.name}`); });
    return out;
  }
  const fillNews = (id, list) => $(id).replaceChildren(...(list.length > 3 ? [...list.slice(0, 2), `+${list.length - 2} more in your case file`] : list).map(s => el('li', { textContent: s })));

  function whyLost() {
    const st = d.stats, worst = st.wrong.indexOf(Math.max(...st.wrong)), K = L.KIND_TEXT[worst];
    const left = `${Math.ceil(d.hp / d.maxHp * 100)}% composure left. `;
    if (st.timeouts > st.misses && st.timeouts >= 3) return left + 'Frank ran out the clock while you waited. Any time is fine to answer; gold is just a bonus.';
    if (st.baited >= 2) return left + 'You kept interrupting his confessions. When Frank whispers, wait.';
    if (st.popped >= 3) return left + 'Pop-ups ate your airtime. Swat them as they appear.';
    if (st.wrong[worst] >= 2) return left + `${K.dodge} answers tripped you up. ${K.how} Use ${K.verb}.`;
    return left + 'So close. Aim for the gold zone to earn extra seconds.';
  }

  function finishSolo() {
    if (banked) return;
    banked = true;
    const won = d.won, st = d.stats, R = L.ROUND_TEXT[run.round], fin = won && run.round === ROUNDS.length - 1;
    const acc_ = st.hits / Math.max(1, st.hits + st.misses + st.timeouts);
    const rank = L.rankFor(won, d.air / ROUNDS[run.round].air, acc_);
    const gained = won ? d.score : 0;
    run.score = Math.min(T.maxScore, run.score + gained); run.won = won; run.gained = gained; run.rank = rank;
    if (won) { run.gotchas += st.gotchas; run.best = Math.max(run.best, st.best); }
    const before = rec();
    const after = bank(before, { won, round: run.round, rank, st, show: fin, total: run.ranked ? run.score : 0 });
    keep(after);
    run.news = newsSince(before, after);
    if (fin) return showFinale();
    $('result').classList.toggle('lost', !won);
    $('resKicker').textContent = `Interview ${run.round + 1} of 5 · ${R.name}`;
    $('resTitle').textContent = won ? `${R.name} cracked!` : 'Frank got away';
    $('resRank').textContent = rank; $('resRank').dataset.r = rank;
    rich($('resQuote'), won ? R.confess[0] : '');
    $('resWhy').textContent = won ? '' : whyLost();
    stats([['Gotchas', st.gotchas], ['Best streak', st.best], ['Accuracy', Math.round(acc_ * 100) + '%'], ['Slips caught', st.slips], ['Time bonus', fmt(d.bonus)], ['Points', fmt(gained)]]);
    fillNews('resNews', run.news);
    $('next').firstElementChild.textContent = won ? 'Next interview' : 'Try again';
    $('home').textContent = !won && run.score > 0 ? 'End season' : 'Menu';
    const lb = $('labs-results'); if (lb) lb.hidden = true;
    countUp(run.score - gained, run.score);
    say(`${$('resTitle').textContent} ${won ? R.confess[0] : $('resWhy').textContent}`);
    sceneT = 0; sound.fade(0.45);
    show('result');
  }
  const stats = list => $('resStats').replaceChildren(...list.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  let counting = 0;
  function countUp(a, b) {
    const id = ++counting, t0 = performance.now(), n = $('resTotal');
    n.dataset.v = b; n.textContent = fmt(calm || a === b ? b : a);
    if (a === b || calm) return;
    let tick = 0;
    const f = now => {
      if (id !== counting) return;
      const k = clamp((now - t0) / (FX.countUpSec * 1000), 0, 1);
      n.textContent = fmt(a + (b - a) * (1 - (1 - k) ** 3));
      if (now - tick > 60 && k < 1) { tick = now; sound.play('tally'); }
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  function next() {
    if (screen !== 'result' || fresh()) return;
    sound.play('click');
    if (ending) return startRun(0);
    if (!run.won) { run.tries++; return startRound(); }
    showPerks();
  }

  function iconCanvas(name, col, size = 168) {
    const cv = el('canvas', { width: size, height: size }), c = cv.getContext('2d');
    circ(c, size / 2, size / 2, size * 0.44); fs(c, col, size * 0.05);
    icon(c, name, size / 2, size / 2, size * 0.24, INK, col);
    return cv;
  }
  function showPerks() {
    const offer = offerPerks(run.seed, run.round, run.perks), N = L.ROUND_TEXT[run.round + 1];
    $('perkKicker').textContent = L.ROUND_TEXT[run.round].confess[1];
    $('perkNext').textContent = `Next up: ${N.name} "${N.sub}". ${N.news} Pick one edge.`;
    $('perkList').replaceChildren(...offer.map((id, i) => {
      const [name, desc, ic] = L.PERK_TEXT[id];
      const b = el('button', { className: 'perk' }, el('kbd', { textContent: i + 1 }), iconCanvas(ic, ['#ffb21e', '#22c7b8', '#ff8ab0'][i]), el('b', { textContent: name }), el('span', { textContent: desc }));
      b.dataset.perk = id; b.style.setProperty('--i', i);
      b.onclick = () => pickPerk(id);
      return b;
    }));
    $('owned').textContent = run.perks.length ? 'In your pocket: ' + run.perks.map(p => L.PERK_TEXT[p][0]).join(' · ') : '';
    show('perks');
  }
  function pickPerk(id) {
    if (screen !== 'perks' || fresh(300)) return;
    sound.play('perk');
    run.perks.push(id); run.round++; run.tries = 0;
    startRound();
  }

  // ------------------------------------------------------------ endings
  function showFinale() {
    const seen = rec().endings, all = (seen & 7) === 7;
    $('askList').replaceChildren(...L.ENDINGS.map((E, i) => {
      if (E.secret && !all) return null;
      const b = el('button', { className: E.secret ? 'secret' : '' }, el('kbd', { textContent: i + 1 }), `“${E.q}”`);
      if (seen >> i & 1) b.append(el('small', { textContent: `✓ ${E.title}` }));
      else if (E.secret) b.append(el('small', { textContent: 'Secret question unlocked' }));
      b.style.setProperty('--i', i); b.dataset.end = i;
      b.onclick = () => chooseEnding(i);
      return b;
    }).filter(Boolean));
    sound.fade(0.3); sceneT = 0;
    show('finale');
  }
  function chooseEnding(i) {
    if (screen !== 'finale' || fresh(400)) return;
    sound.play('gotcha', 0, 0.6);
    const before = rec(), after = withEnding(before, i);
    keep(after);
    run.news = [...((before.endings >> i & 1) ? [] : [`Ending found: ${L.ENDINGS[i].title} (${bits(after.endings)}/4)`]), ...newsSince(before, after), ...run.news];
    if ((after.endings & 7) === 7 && (before.endings & 7) !== 7) run.news.unshift('A secret final question is now available!');
    closeRun();
    if (!quick) progress.menu();
    ending = { i, line: -1, E: L.ENDINGS[i] };
    sceneT = 0;
    show('ending');
    advanceEnding(true);
  }
  const MOODS = [[['shrug', 'flat'], ['talk', 'happy'], ['slump', 'sad']], [['whisper', 'sad'], ['panic', 'shock'], ['smug', 'love']], [['slump', 'sad'], ['panic', 'shock'], ['cheer', 'grin']], [['talk', 'love'], ['think', 'shifty'], ['smug', 'smug']]];
  function advanceEnding(force) {
    if (screen !== 'ending' || (!force && fresh(300))) return;
    ending.line++; ending.at = sceneT; shownAt = performance.now();
    const E = ending.E;
    if (ending.line >= E.a.length) return showCredits();
    const s = E.a[ending.line];
    $('endWho').textContent = s.startsWith('FRUNK') ? 'Frunk' : s.startsWith('*') ? 'Meanwhile…' : 'Frank Ultra';
    if (s.startsWith('*')) $('endLine').replaceChildren(el('em', { textContent: s.replaceAll('*', '') }));
    else rich($('endLine'), s.replace(/^FRUNK: /, ''));
    $('endNext').textContent = ending.line === E.a.length - 1 ? 'Print it!' : 'Next';
    sound.play(s.includes('{bleep}') ? 'bleep' : s.startsWith('*') ? 'crack' : 'talk', ending.line);
    if (s.startsWith('*')) ending.twin = sceneT;
    say(s);
  }
  function showCredits() {
    const E = ending.E;
    ending.done = true; ending.at = sceneT = 0;
    sound.play('paper'); setTimeout(() => sound.play('win', 0, 0.8), 500);
    sound.song(MENU_SONG); sound.layers({ base: 1, drive: 1, hype: 0 }, true); sound.fade(0.8);
    $('result').classList.remove('lost');
    $('resKicker').textContent = `Season complete · Ending ${ending.i + 1} of 4`;
    $('resTitle').textContent = E.title;
    $('resRank').textContent = run.rank; $('resRank').dataset.r = run.rank;
    rich($('resQuote'), E.a.at(-1));
    $('resWhy').textContent = run.ranked ? '' : 'Only full seasons from episode 1, at full speed on Standard or Hardball without highlights, go on the leaderboard.';
    stats([['Gotchas', run.gotchas], ['Best streak', run.best], ['Endings', `${bits(rec().endings)}/4`]]);
    fillNews('resNews', run.news);
    $('next').firstElementChild.textContent = 'New season';
    $('home').textContent = 'Menu';
    const lb = $('labs-results'); if (lb) lb.hidden = false;
    countUp(0, run.score);
    say(`Season complete. ${E.title}. ${E.head}`);
    show('result');
  }

  // ------------------------------------------------------------ live
  const press = new Press({
    look, quick,
    onRound(s, why) {
      if (mode !== 'live') return;
      d = s.duel;
      attach(s);
      if (why === 'carried') view.announce('SIGNAL LOST', 'Carrying on with stand-ins', '#8fe6ff', 1.8);
      else if (why === 'found') view.announce('PRESS CORPS FOUND!', 'Joining their conference', '#7dff6a', 1.8);
      else if (s.me?.late && s.room.phase === 'live') view.announce('DROPPING IN', 'Help the press corps finish Frank off', '#8fe6ff', 1.8);
      if (s.room.phase === 'live') sound.layers({ drive: 1 });
      if (!quick) progress.start('press-v1');
    },
  });
  function startLive() { run = null; ending = null; mode = 'live'; d = null; press.start(); }
  function finishLive() {
    if (banked || !seat) return;
    banked = true;
    const r = seat.room, me = seat.me;
    let news = [];
    if (me && !(me.late && me.hits === 0)) {
      const before = rec(), after = bank(before, { live: true, won: r.won, score: me.pts, st: d.stats });
      news = newsSince(before, after);
      if (quick) mem = after;
      else progress.finish(!me.late && !press.carried && me.pts > 0 ? me.pts : null, after);
    }
    $('podium').classList.toggle('lost', !r.won);
    $('podKicker').textContent = `Press conference · ${L.ROUND_TEXT[r.set].name}`;
    $('podTitle').textContent = r.won ? 'The press wins!' : 'Frank walks free';
    $('podWhy').textContent = r.won ? (r.pinner === seat.id ? 'You got the last word in.' : `${press.name(r.pinner)} got the last word in.`) : `Frank held on with ${Math.ceil(r.hp / r.max * 100)}% composure. Chain follow-ups and break his filibusters.`;
    fillNews('podNews', news);
    standings();
    say($('podTitle').textContent);
    sound.fade(0.45);
    show('podium');
  }
  function standings() {
    const rows = [...seat.room.players].sort((a, b) => b.pts - a.pts);
    $('standings').replaceChildren(...rows.map(p => {
      const i = el('i', { textContent: '●▲◆★'[p.slot % 4] }); i.style.color = CREW[p.slot % 4];
      return el('li', { className: p.id === seat.id ? 'me' : '' }, i, el('span', { textContent: press.name(p.id) + (p.bot ? ' (bot)' : '') }),
        el('small', { textContent: `${p.hits} hits · ${p.helps} team ${p.helps === 1 ? 'play' : 'plays'}` }), el('b', { textContent: fmt(p.pts) }));
    }));
  }

  // ------------------------------------------------------------ pause
  function pause() {
    if (screen !== 'play' || !d || d.over) return;
    d.clearInput();
    if (mode === 'live') { press.drop(); press.active = false; }
    rich($('pauseQ'), L.QUESTION);
    const R = L.ROUND_TEXT[d.round % 5];
    $('pauseNote').textContent = mode === 'live' ? 'You stepped out of the press room. Head back in to rejoin.' : `Break ${R.name}'s composure before time runs out. ${R.tip} ${R.news}`;
    $('restart').hidden = mode === 'live';
    show('paused');
    sound.fade(0.35);
    open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    show('play');
    $('pauseMenu').close();
    last = performance.now(); acc = 0;
    sound.fade(1);
    if (mode === 'live') {
      press.active = true; press.stopped = false; press.errors = 0;
      if (!press.local) press.goLocal(seat);
      press.join();
    }
  }
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('pauseMenu').addEventListener('close', () => { if (screen === 'paused' && !$('pauseMenu').open) resume(); });

  // ------------------------------------------------------------ actions
  function act(a, cid) {
    if (screen !== 'play' || !d) return;
    if (d.phase === 'intro' && mode === 'solo' && d.introLen - d.phaseT > 0.5) { d.phaseT = Math.min(d.phaseT, 0.15); return; }
    const tgt = seat ?? d;
    if (a === 'grab') tgt.grab(cid);
    else if (a === 'grill') { if (seat) { if (!d.grilling) { view.handle({ type: 'nope', k: 5 }); view.tip('Frenzy is shared. It fires for everyone when the meter fills.', 2.5); sound.play('nope'); } } else d.grill(); }
    else {
      const k = +a[1];
      if (view.btn[k]) view.btn[k].down = 1;
      tgt.press(k);
    }
    drain();
  }
  function drain() {
    const evs = seat ? seat.events : d?.events;
    if (!evs?.length) return;
    const list = evs.splice(0);
    for (const e of list) {
      view.handle(e);
      sound.cues(cuesFor(e, view));
      react(e);
    }
  }
  function react(e) {
    switch (e.type) {
      case 'begin':
        sound.layers({ drive: 1 });
        if (mode === 'solo' && !d.teach) view.tip(run.round === 0 ? L.ROUND_TEXT[0].tip : `${L.ROUND_TEXT[run.round].tip} ${L.ROUND_TEXT[run.round].news}`, 3.5);
        if (mode === 'live') view.tip('Grill Frank together! Gotchas open follow-ups for colleagues.', 3.5, 'live');
        break;
      case 'ask': {
        const ex = e.ex;
        if (view.coach && mode === 'solo' && run.round === 0 && !ex.lesson && ex.type === 'dodge' && prefs.hints && (view.goldTips = (view.goldTips ?? 0) + 1) <= 2) ex.coach = true;
        if (!ex.grill) say(ex.type === 'chain' ? 'Run-on rant: ' + ex.links.map(l => L.KIND_TEXT[l.kind].dodge).join(', ') : ex.type === 'decoy' ? 'Spot the real Frank among three.' :
          ex.type === 'bait' ? 'Frank is confiding. Wait. ' + lineOf(ex) : ex.type === 'poker' ? lineOf(ex) : `${L.KIND_TEXT[d.showing(ex)].dodge}: ${lineOf(ex)}`);
        break;
      }
      case 'hit': buzz(e.q === 2 ? 35 : FX.vibrateTapMs); break;
      case 'miss': buzz(FX.vibrateHitMs); break;
      case 'grill': buzz([30, 40, 60]); break;
      case 'end': buzz(e.won ? [50, 50, 120] : 200); sound.fade(e.won ? 0.15 : 0.1); break;
    }
  }

  // ------------------------------------------------------------ input
  const cv = $('view');
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !touch) { touch = true; body.classList.add('touch'); resize(); }
    if (screen !== 'play' || e.button > 0) return;
    e.preventDefault();
    const hit = pick(e.clientX, e.clientY);
    if (hit) act(hit.id, hit.cid);
    else if (d?.phase === 'intro') act('grab');
    else if (d?.ex?.done && !seat) { if (d.ex.after >= T.skipReactAfterSec) { d.hurry(); drain(); } }
  });
  function pick(x, y) {
    let best = null, bd = Infinity;
    for (const b of view.buttons) {
      const pad = b.back ? 0 : 6;
      if (x < b.x - pad || x > b.x + b.w + pad || y < b.y - pad || y > b.y + b.h + pad) continue;
      const dist = b.back ? 1e9 : Math.hypot(x - b.x - b.w / 2, y - b.y - b.h / 2) - (b.cid ? 2000 : 0);
      if (dist < bd) { bd = dist; best = b; }
    }
    return best;
  }
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') cv.style.cursor = screen === 'play' && pick(e.clientX, e.clientY) ? 'pointer' : ''; });

  let binding = null;
  const actionFor = code => Object.keys(prefs.keys).find(a => prefs.keys[a] === code) ?? ALT[code];
  function onKey(code, e) {
    const dlg = openDialog();
    if (binding) { finishBind(code); return true; }
    if (dlg?.id === 'labs-panel') return false;
    const a = actionFor(code);
    if (code === 'KeyM' && !a) { toggleMute(); return true; }
    if (dlg) {
      if (dlg.id === 'pauseMenu' && (code === 'Escape' || code === 'KeyP')) { if (!e.repeat) resume(); return true; }
      return false;
    }
    if (e.repeat) return screen === 'play';
    const go = code === 'Enter' || code === 'Space' || code === 'NumpadEnter';
    const onBtn = document.activeElement?.tagName === 'BUTTON' && !e.pad;
    const num = /^(Digit|Numpad)([1-4])$/.exec(code)?.[2] ?? (a && a[0] === 'c' ? String(+a[1] + 1) : null);
    switch (screen) {
      case 'play':
        if (code === 'Escape' || (code === 'KeyP' && !a)) { pause(); return true; }
        if (code === 'KeyR' && !a && mode === 'solo' && !d.over) { run.tries++; startRound(); return true; }
        if (d.over) { if (go && view.endT > 0.8) { view.endT = 99; return true; } return false; }
        if (a) { act(a); return true; }
        if (go && (d.phase === 'pin' || d.phase === 'intro')) { act('grab'); return true; }
        return false;
      case 'title': if (go && !onBtn) { sound.play('click'); startRun(0); return true; } return false;
      case 'result': if (go && !onBtn) { next(); return true; } if (code === 'Escape') { toTitle(); return true; } return false;
      case 'ending': if (go || a) { if (!(go && onBtn)) advanceEnding(); return !(go && onBtn); } return false;
      case 'podium': if (go && !onBtn) { press.skip(); return true; } return false;
      case 'perks': case 'finale': {
        const list = [...$(screen === 'perks' ? 'perkList' : 'askList').children];
        if (num && list[num - 1] && /^(Digit|Numpad)/.test(code)) { list[num - 1].click(); return true; }
        const dir = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[code];
        if (dir) { const i = list.indexOf(document.activeElement); list[i < 0 ? 0 : (i + dir + list.length) % list.length].focus(); sound.play('hover'); return true; }
        if (e.pad && go) { (list.includes(document.activeElement) ? document.activeElement : list[0]).click(); return true; }
        return false;
      }
    }
    return false;
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.composedPath().some(n => n.matches?.('input[type=text], textarea, select'))) return;
    if (onKey(e.code, e)) e.preventDefault();
  });

  // Gamepad: face buttons counter, shoulders catch and grill.
  let padPrev = [];
  const PAD = { 2: 'c0', 3: 'c1', 1: 'c2', 0: 'c3', 5: 'grab', 7: 'grab', 4: 'grill', 6: 'grill' };
  function pollPad() {
    const pads = navigator.getGamepads?.() ?? [];
    const p = [...pads].find(x => x && x.connected);
    if (!p) return;
    const now = p.buttons.map(b => b.pressed);
    now.forEach((on, i) => {
      if (!on || padPrev[i]) return;
      const dlg = openDialog();
      if (screen === 'play' && !dlg) {
        if (i === 9) pause();
        else if (d.over || d.phase !== 'play') { if (i === 0 || PAD[i]) act('grab'); if (d.over && view.endT > 0.8) view.endT = 99; }
        else if (PAD[i]) act(PAD[i]);
        else if (i >= 12 && i <= 15) act('c' + ({ 14: 0, 12: 1, 13: 2, 15: 3 })[i]);
        return;
      }
      if (dlg) { if (i === 0) (document.activeElement?.closest('dialog button') ?? dlg.querySelector('button'))?.click(); else if (i === 1 || i === 9) dlg.id === 'pauseMenu' ? resume() : dlg.close(); return; }
      const code = { 0: 'Enter', 1: 'Escape', 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 3: screen === 'title' ? 'live' : '' }[i];
      if (code === 'live') startLive(); else if (code) onKey(code, { pad: true });
    });
    padPrev = now;
  }

  // ------------------------------------------------------------ loop
  function tick(dt) {
    if (auto && d && !d.over) {
      if (seat) {
        const c = seat.room.scrum;
        if (c && c.t > 0.5 && Math.random() < dt * 2.5) { const j = c.segs.findIndex((x, j) => !c.by[j]); if (j >= 0) seat.press(c.segs[j]); }
        else if (seat.canFree(seat.rescueTarget()) && Math.random() < dt * 2) seat.grab();
        else { pilot.step(d, dt); seat.pump(); }
      } else pilot.step(d, dt);
    } else if (prefs.autoGrill && d?.canGrill) d.grill();
    if (mode === 'live') press.step(dt); else d.step(dt);
    drain();
  }
  function direct() {
    if (!d.over) {
      if (d.phase === 'play') {
        const hot = d.grilling || d.phase2 || !!seat?.room.scrum || view.hpFrac() < 0.25;
        sound.layers({ base: 1, drive: d.ex?.type === 'bait' && !d.ex.done ? 0.2 : 1, hype: hot ? 1 : 0 }, d.grilling);
        const s = Math.ceil(view.air);
        if (s <= 5 && s > 0 && s !== lastTick) { lastTick = s; sound.play('tick'); }
      } else if (d.phase === 'pin') sound.layers({ drive: 0, hype: 0 }, true);
      return;
    }
    const wait = quick ? 0.8 : d.won ? T.outroSec : T.loseOutroSec;
    if (!banked && view.endT > wait) mode === 'solo' ? finishSolo() : finishLive();
    if (screen === 'podium' && seat) {
      const s = `Next conference in ${Math.ceil(seat.room.wait)}…`;
      if ($('podNext').textContent !== s) { $('podNext').textContent = s; standings(); }
      $('skip').hidden = !press.canSkip;
    }
  }

  function sideBox() {
    const card = $('result').firstElementChild, w = view.w, h = view.h;
    return h > w ? { x: 0, y: 16, w, h: Math.max(150, card.offsetTop - 4) } : { x: 0, y: h * 0.08, w: Math.max(240, card.offsetLeft), h: h * 0.86 };
  }
  function drawScene() {
    const c = view.c, { w, h, dpr } = view;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1;
    if (screen === 'title' || !d) {
      const box = $('title').firstElementChild, r = box.getBoundingClientRect();
      const portrait = h > w;
      const set = Math.min(4, rec().cleared);
      drawTitle(c, w, h, clock, { set, look: look(), dpr, box: portrait ? { x: 0, y: 50, w, h: Math.max(180, r.top - 30) } : { x: r.right - 20, y: h * 0.1, w: w - r.right + 20, h: h * 0.9 } });
      const lg = $('logo'), lw = lg.clientWidth, lh = lg.clientHeight;
      if (lw && (lg.width !== Math.round(lw * dpr))) { lg.width = Math.round(lw * dpr); lg.height = Math.round(lh * dpr); }
      const g = lg.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, lw, lh);
      drawLogo(g, lw / 2, lh / 2, Math.min(lw / 6.3, lh / 3.0), prefs.motion ? clock : 0, calm ? 2 : Math.min(2, 0.25 + sceneT * 1.6));
      return;
    }
    const set = d.round % 5;
    if (screen === 'result') {
      const B = sideBox();
      if (ending?.done) {
        drawConfess(c, w, h, clock, { set, box: B, dpr, mood: 'cheer', expr: 'grin' });
        c.fillStyle = 'rgba(15,8,35,.35)'; c.fillRect(0, 0, w, h);
        const pw = Math.min(B.w * 0.86, B.h * 1.2, 640);
        drawPaper(c, B.x + B.w / 2, B.y + B.h / 2, pw, ending.E.head, calm ? 1 : sceneT / 0.9, `LATE EDITION · ${ending.E.title.toUpperCase()}`, clock);
      } else drawConfess(c, w, h, clock, { set, box: B, dpr, lost: !d.won, talk: sceneT < 2.5 });
      return;
    }
    if (screen === 'finale') return drawConfess(c, w, h, clock, { set, dpr, mood: 'panic', expr: 'shock' });
    if (screen === 'ending') {
      const top = $('endTalk').offsetTop;
      const [mood, expr] = MOODS[ending.i][Math.max(0, ending.line)] ?? MOODS[0][0];
      drawConfess(c, w, h, clock, { set, dpr, box: { x: 0, y: 20, w, h: Math.max(200, top + 10) }, mood, expr, talk: sceneT - ending.at < 1.8, twin: ending.twin !== undefined ? Math.max(0.01, (sceneT - ending.twin) / 0.6) : 0 });
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const gap = Math.max(0, (now - last) / 1000), raw = Math.min(0.1, gap);
    last = now; clock += raw; sceneT += raw;
    pollPad();
    if (screen === 'play' && view.dpr > 1.05 && gap < 0.25) {
      sampN++; if (gap > 0.024) slowN++;
      if (sampN >= 150) { if (slowN > 90) { quality = Math.max(0.5, quality * 0.8); resize(); } sampN = slowN = 0; }
    }
    if (d && screen !== 'title' && screen !== 'paused') {
      let dt = raw * (mode === 'solo' ? prefs.speed : 1);
      if (mode === 'solo') {
        if (view.hitStop > 0) { view.hitStop -= raw; dt = 0; }
        else if (view.slow > 0) { view.slow -= raw; dt *= FX.slowMoScale; }
      } else view.hitStop = view.slow = 0;
      const turbo = quick && auto ? 3 : 1;
      acc += dt * turbo;
      let n = 0; const cap = T.maxCatchUpSteps * turbo;
      while (acc >= T.stepSec - 1e-6 && n < cap) { tick(T.stepSec); acc -= T.stepSec; n++; }
      if (n >= cap) acc = 0;
      if (turbo > 1 && d.over) view.endT += raw * 2;
      view.update(dt, raw);
      direct();
    }
    if (screen === 'title' || screen === 'result' || screen === 'finale' || screen === 'ending' || !d) { drawScene(); }
    else {
      if (seat) {
        const st = press.status;
        view.net = { st, label: st === 'live' ? `${press.humans} reporters live` : st === 'open' ? 'Live · waiting for reporters' : st === 'joining' ? 'Connecting…' : 'Offline · with bots' };
      }
      view.hud = screen === 'play';
      view.draw();
    }
    publish();
  }

  function publish() {
    const s = body.dataset, r = rec();
    const put = (k, v) => { v = String(v); if (s[k] !== v) s[k] = v; };
    put('mode', mode); put('best', r.best); put('cleared', r.cleared); put('rounds', r.rounds); put('shows', r.shows); put('endings', bits(r.endings)); put('clips', bits(r.clips));
    put('net', mode === 'live' ? press.status : '');
    if (!d) { for (const k of ['phase', 'ex', 'want']) put(k, ''); for (const k of ['hp', 'air', 'score', 'streak', 'hits', 'misses', 'round', 'perks', 'total', 'crew', 'peers', 'seed', 'heat']) put(k, 0); return; }
    const room = seat?.room;
    put('phase', d.phase); put('ex', d.ex ? (d.ex.done ? 'done' : d.ex.type) : room?.scrum ? 'scrum' : '');
    put('want', window.gq && d.ex && !d.ex.done ? (d.ex.type === 'decoy' ? d.ex.real : d.ex.type === 'bait' ? -1 : d.ex.kind) : '');
    put('hp', Math.ceil(view.hpFrac() * 100)); put('air', Math.ceil(view.air)); put('score', view.score); put('streak', d.streak);
    put('hits', d.stats.hits); put('misses', d.stats.misses); put('round', d.round); put('heat', Math.round(view.heat * 100));
    put('perks', run ? run.perks.length : 0); put('total', run ? run.score : view.score);
    put('crew', room ? room.players.length : 1); put('peers', room ? room.players.filter(p => !p.bot && !p.away && p.id !== seat.id).length : 0);
    put('seed', room ? room.seed : d.seed);
  }

  // ------------------------------------------------------------ menus
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', () => { if (snd) sound.play(snd); fn(); });
  click('play', () => startRun(0));
  click('live', startLive);
  click('next', next, null);
  click('home', toTitle, 'back');
  click('leave', toTitle, 'back');
  click('skip', () => press.skip());
  click('endNext', () => advanceEnding(), null);
  click('pause', pause);
  click('resume', resume);
  click('restart', () => { show('play'); $('pauseMenu').close(); run.tries++; startRound(); });
  click('quit', () => { screen = 'title'; $('pauseMenu').close(); toTitle(); }, 'back');
  const help = () => { fillHelp(); open('helpMenu'); };
  const settings = () => { fillSettings(); open('setMenu'); };
  click('help', help); click('pauseHelp', help); click('settings', settings); click('pauseSettings', settings);
  click('episodes', () => { fillEpisodes(); open('epMenu'); });
  click('files', () => { fillFiles(); open('fileMenu'); });
  click('mute', toggleMute, null);
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { sound.play('back'); b.closest('dialog').close(); });
  for (const g of document.querySelectorAll('dialog.card')) if (g.id !== 'pauseMenu') g.addEventListener('click', e => {
    if (e.target !== g) return; const r = g.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) g.close();
  });

  function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); }
  function applyPrefs() {
    sound.apply();
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    if (body.classList.contains('big') !== prefs.big) { body.classList.toggle('big', prefs.big); view.relayout(); }
    if (run && assisted()) run.ranked = false;
  }
  for (const i of document.querySelectorAll('[data-o]')) {
    const k = i.dataset.o, box = i.type === 'checkbox';
    i.addEventListener(box ? 'change' : 'input', () => { prefs[k] = box ? i.checked : +i.value; applyPrefs(); savePrefs(); });
    if (k === 'sfx') i.addEventListener('change', () => sound.play('grab'));
  }
  $('oSpeed').addEventListener('change', e => { prefs.speed = +e.target.value; applyPrefs(); savePrefs(); });
  function fillSettings() {
    for (const i of document.querySelectorAll('[data-o]')) { if (i.type === 'checkbox') i.checked = prefs[i.dataset.o]; else i.value = prefs[i.dataset.o]; }
    $('oSpeed').value = String(prefs.speed);
    binding = null; $('bindNote').textContent = ''; fillBinds();
  }
  function fillBinds() {
    $('bindList').replaceChildren(...Object.entries(ACTIONS).map(([a, name]) => {
      const b = el('button', { className: binding === a ? 'wait' : '' }, name, el('kbd', { textContent: binding === a ? '…' : keyLabel(prefs.keys[a]) }));
      b.onclick = () => { binding = a; $('bindNote').textContent = `Press a key for ${name}. Esc cancels.`; fillBinds(); };
      return b;
    }));
  }
  function finishBind(code) {
    const a = binding; binding = null;
    if (code === 'Escape') $('bindNote').textContent = '';
    else {
      const other = Object.keys(prefs.keys).find(k => k !== a && prefs.keys[k] === code);
      if (other) prefs.keys[other] = prefs.keys[a];
      $('bindNote').textContent = other ? `${keyLabel(code)} was taken, so ${ACTIONS[other]} moved to ${keyLabel(prefs.keys[other])}.` : `${ACTIONS[a]} is now ${keyLabel(code)}.`;
      prefs.keys[a] = code; savePrefs();
    }
    fillBinds();
  }
  click('bindReset', () => { prefs.keys = { ...DEFAULT_KEYS }; binding = null; savePrefs(); fillBinds(); $('bindNote').textContent = 'Default keys restored.'; });
  $('setMenu').addEventListener('close', () => { binding = null; });
  $('setMenu').addEventListener('cancel', e => { if (binding) { e.preventDefault(); finishBind('Escape'); } });

  function fillEpisodes() {
    const r = rec();
    $('epList').replaceChildren(...L.ROUND_TEXT.map((R, i) => {
      const locked = i > r.cleared;
      const cv = el('canvas', { width: 112, height: 112 }), c = cv.getContext('2d');
      c.fillStyle = SHELLS[i].chair; c.fillRect(0, 0, 112, 112);
      drawFrank(c, { x: 56, y: 178, s: 0.42, shell: i, chair: false, t: 1, lite: true, expr: locked ? 'flat' : 'happy' });
      const b = el('button', { disabled: locked }, cv, el('div', {}, el('b', { textContent: `${R.name}: ${R.sub}` }), el('small', { textContent: locked ? `Pin ${L.ROUND_TEXT[i - 1].name} to unlock` : R.blurb })), el('em', { textContent: RANKS[starOf(r, i)] ?? '' }));
      b.dataset.ep = i;
      b.onclick = () => { sound.play('click'); $('epMenu').close(); startRun(i); };
      return b;
    }));
    for (const i of document.querySelectorAll('input[name=diff]')) i.checked = i.value === prefs.diff;
  }
  for (const i of document.querySelectorAll('input[name=diff]')) i.addEventListener('change', () => { prefs.diff = i.value; savePrefs(); refreshTitle(); sound.play('click'); });

  let tab = 'looks';
  for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { tab = b.dataset.tab; sound.play('click'); fillFiles(); });
  function fillFiles() {
    const r = rec();
    for (const b of document.querySelectorAll('[data-tab]')) {
      b.setAttribute('aria-selected', String(b.dataset.tab === tab));
      b.textContent = { looks: 'Wardrobe', clips: `Clippings ${bits(r.clips)}/16`, ends: `Endings ${bits(r.endings)}/4` }[b.dataset.tab];
    }
    const clip = (on, name, how, i) => { const n = el('div', { className: 'clip' + (on ? '' : ' off') }, el('b', { textContent: name }), el('small', { textContent: how })); n.style.setProperty('--r', ((i * 37) % 5 - 2) * 0.6 + 'deg'); return n; };
    let box;
    if (tab === 'looks') box = el('div', { className: 'grid' }, ...LOOKS.map((Lk, i) => {
      const ok = LOOK_OPEN[i](r), cv = el('canvas', { width: 220, height: 220 });
      drawHost(cv.getContext('2d'), { x: 100, y: 222, s: 0.72, look: i, t: 1, pose: i === look() ? 'cheer' : 'idle', expr: i === look() ? 'happy' : 'idle' });
      const b = el('button', { disabled: !ok }, cv, el('span', { textContent: Lk.name }));
      if (!ok) b.append(el('small', { textContent: Lk.need }));
      b.setAttribute('aria-pressed', String(i === look()));
      b.onclick = () => { prefs.look = i; savePrefs(); sound.play('perk', 0, 0.6); fillFiles(); };
      return b;
    }));
    else if (tab === 'clips') box = el('div', { className: 'clips' }, ...CLIPS.map((c, i) => clip(r.clips >> i & 1, c.name, c.how, i)));
    else box = el('div', { className: 'clips' }, ...L.ENDINGS.map((E, i) => { const on = r.endings >> i & 1; return clip(on, on ? E.title : `Ending ${i + 1}`, on ? E.head : E.secret ? 'Find the other three endings first.' : 'Finish the season and choose a final question.', i); }));
    $('fileBody').replaceChildren(box);
  }

  function fillHelp() {
    rich($('helpQ'), L.QUESTION);
    $('howKinds').replaceChildren(...L.KIND_TEXT.map((K, k) => {
      const cv = el('canvas', { width: 96, height: 96 }); badge(cv.getContext('2d'), k, 48, 48, 36, 6);
      const li = el('li', {}, cv, el('div', {}, el('b', {}, `${K.dodge} → ${K.verb} `, el('kbd', { textContent: keyLabel(prefs.keys['c' + k]) })), `${K.how} ${K.fix}`));
      li.style.setProperty('--c', KCOL[k]); return li;
    }));
    for (const k of document.querySelectorAll('[data-key]')) k.textContent = keyLabel(prefs.keys[k.dataset.key]);
    const cols = { star: '#ffd23f', grab: '#8fe6ff', flame: '#ff7a2e', swerve: '#7dffea', people: '#7dff6a' };
    for (const c0 of document.querySelectorAll('[data-ico]')) { const c = c0.getContext('2d'), n = c0.dataset.ico; c.clearRect(0, 0, 96, 96); rr(c, 5, 5, 86, 86, 22); fs(c, cols[n], 5); icon(c, n, 48, 48, 24, INK, cols[n]); }
  }

  // ------------------------------------------------------------ lifecycle
  let away = false;
  lifecycle(() => {
    d?.clearInput();
    if (screen === 'play' && d && !d.over) pause();
    else if (mode === 'live' && press.active) { press.stop(); away = true; }
  }, () => { last = performance.now(); acc = 0; if (away) { away = false; if (mode === 'live') press.start(); } });

  body.classList.toggle('touch', touch);
  resize(); applyPrefs();
  if (quick || params.has('debug')) window.gq = { get d() { return d; }, get seat() { return seat; }, get run() { return run; }, get screen() { return screen; }, view, press, act, Pilot, startRun, keep, rec };
  toTitle();
  requestAnimationFrame(frame);
  if (!quick || params.has('online')) progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'season-v1': 'Best season', 'press-v1': 'Best press conference' },
    describe,
    apply: () => { refreshTitle(); publish(); },
    ready: client => press.setClient(client),
  });
}
