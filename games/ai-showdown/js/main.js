import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, FX, clamp } from './tuning.js';
import { VENUES, offerPerks, hash } from './rules.js';
import { Match } from './sim.js';
import { driveBot } from './ai.js';
import { View } from './view.js';
import { Sound } from './audio.js';
import { Cues } from './cues.js';
import { Crew, randomSeed } from './net.js';
import { Input, ACTIONS, DEFAULT_KEYS, keyLabel } from './input.js';
import { blank, validRecord, bank, describe } from './records.js';
import { VENUE_TEXT, MOVE_TEXT, PERK_TEXT, LOOK_REQ, lookOpen, rankFor } from './content.js';
import { LOOKS, CREW, drawChar, crewMark } from './chars.js';
import { drawTitle, drawVictory } from './scenes.js';
import { icon } from './hud.js';
import { gpu } from './props.js';
import { INK, circ, fs, text, rr } from './paint.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;

if (params.has('trailer')) import('./trailer.js').then(m => m.boot($('view')));
else boot();

function boot() {
  // ?quick=1 shortens rounds for automated runs and records nothing.
  const quick = params.has('quick'), auto = params.has('auto');
  const PREFS = 'ai-showdown.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.6, sfx: 0.8, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: calm ? 0 : 1, speed: 1, vibe: true, hints: true,
    captions: false, big: false, assist: true, autoViral: false, swap: false, muted: false, look: 0, diff: 'normal', keys: { ...DEFAULT_KEYS } };
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && k !== 'keys') prefs[k] = saved[k];
    for (const k in DEFAULT_KEYS) if (typeof saved.keys?.[k] === 'string') prefs.keys[k] = saved.keys[k];
    prefs.speed = clamp(prefs.speed || 1, 0.6, 1);
  }
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));

  const progress = createProgress('ai-showdown', { initial: blank(), valid: validRecord, legacy: () => null });
  let mem = null; // quick runs keep records in memory only
  const rec = () => mem ?? progress.data;
  const look = () => (LOOKS[prefs.look] && lookOpen(prefs.look, rec()) ? prefs.look : 0);

  const view = new View($('view'), prefs);
  const sound = new Sound(prefs);
  let cues = new Cues();
  let touch = matchMedia('(pointer: coarse)').matches;
  let screen = 'title', mode = 'none', m = null, me = null, run = null;
  let acc = 0, last = performance.now(), endClock = 0, banked = false, sceneT = 0, lastTick = -1, shownAt = 0, cupScene = false;
  const fmt = n => Math.round(n).toLocaleString('en-US');

  view.keyName = a => keyLabel(prefs.keys[a]);
  view.onClink = () => { const c = cues.clink(view.t); if (c && screen === 'play') sound.cue([c]); };
  view.onSpeak = (who, s) => sound.play(who === 'dario' ? 'babbleD' : 'babbleE', s.length % 3, 0.8, who === 'dario' ? 0.4 : -0.4);
  view.onLand = () => { if (screen === 'play') sound.play('land', 0, 0.7); };

  // ------------------------------------------------------------ layout
  let quality = 1, slowFrames = 0, sampled = 0;
  function resize() {
    const cs = getComputedStyle($('safe'));
    view.insets = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    const w = innerWidth, h = innerHeight;
    const dpr = Math.max(0.75, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.7e6 / (w * h))) * quality);
    view.cornerW = 118;
    view.resize(w, h, dpr, touch);
  }
  addEventListener('resize', resize);
  function setTouch(on) {
    if (touch === on && body.classList.contains('isTouch') === on) return;
    touch = on; body.classList.toggle('isTouch', on); resize(); syncChrome();
    if (me) me.cone = touch ? T.postTouchConeDeg : T.postAimConeDeg;
  }

  // ------------------------------------------------------------ chrome
  const SCREENS = ['title', 'result', 'perks', 'podium'];
  function show(s) {
    screen = s; shownAt = performance.now();
    body.dataset.screen = s; body.dataset.mode = mode;
    for (const id of SCREENS) $(id).hidden = id !== s;
    syncChrome();
    if (s !== 'play') input.clear();
    const focus = { result: 'next', perks: null, podium: null }[s];
    if (document.activeElement && document.activeElement !== body && !document.activeElement.closest('dialog')) document.activeElement.blur();
    if (focus && !touch) $(focus).focus({ preventScroll: true });
    publish();
  }
  function syncChrome() {
    const inGame = screen === 'play';
    body.classList.toggle('playing', inGame);
    $('pause').hidden = !inGame;
    $('help').hidden = $('settings').hidden = inGame || screen === 'paused';
    $('bar').hidden = screen === 'paused';
    $('touch').hidden = !(touch && inGame && m && !m.over);
    $('net').hidden = mode !== 'coop' || inGame;
  }
  const say = s => { $('announce').textContent = s; };
  const openDialog = () => document.querySelector('dialog[open]');
  function open(id) { const d = $(id); if (!d.open) { d.showModal(); d.scrollTop = 0; } }
  function buzz(ms) { if (prefs.vibe && touch && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(ms); } catch { /* unsupported */ } }

  // ------------------------------------------------------------ title
  function refreshTitle() {
    const r = rec();
    $('record').textContent = r.rounds ? `${describe(r)}` : '';
    $('playSub').textContent = `Five-round cup${prefs.diff === 'chill' ? ' · Relaxed' : prefs.diff === 'hard' ? ' · Spicy' : ''}`;
  }
  function closeRun() {
    // A ranked run posts once, whether it ends with the cup or is abandoned.
    if (run && !run.closed && !quick) { run.closed = true; progress.finish(run.ranked && run.score > 0 ? run.score : null); }
  }
  function toTitle() {
    closeRun();
    crew.stop();
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'labs-panel') d.close();
    mode = 'none'; m = me = run = null; cupScene = false;
    view.reset(null);
    if (!quick) progress.menu();
    refreshTitle();
    sound.song(5); sound.layers({ base: 1, drive: 0, hype: 0 }, true); sound.fade(1);
    show('title');
  }

  // ------------------------------------------------------------ solo
  function startRun(from = 0) {
    const seed = randomSeed();
    run = { seed, round: from, from, perks: [], score: 0, tries: 0, ranked: from === 0 && prefs.diff !== 'chill' && prefs.speed === 1,
      assist: prefs.diff === 'chill' ? 0.88 : prefs.diff === 'hard' ? 1.06 : 1 };
    // Starting late comes with a few upgrades already in hand.
    for (let i = 0; i < from; i++) run.perks.push(offerPerks(seed, i, run.perks)[0]);
    mode = 'solo'; cupScene = false;
    if (!quick) { if (run.ranked) progress.start('cup-v1'); else progress.hold(); }
    startRound();
  }
  function startRound() {
    const first = !rec().rounds && run.round === 0;
    m = new Match({ seed: hash(run.seed, run.round * 10 + run.tries), venue: run.round, assist: quick && auto ? 0.6 : run.assist,
      countdown: quick ? 0.8 : run.tries ? 1.6 : first ? 3.2 : T.countdownSec, target: quick ? 120 : undefined, length: quick ? 15 : undefined });
    me = m.addPlayer(1, { perks: run.perks, look: look() });
    attach();
    view.roundLabel = `Round ${run.round + 1} of 5`;
    view.runScore = run.score;
    view.guide = run.round === 0 || rec().cleared < 1;
    if (run.ranked && prefs.speed < 1) run.ranked = false;
  }
  function attach(carried) {
    banked = false; endClock = 0; acc = 0; lastTick = -1;
    cues = new Cues();
    view.reset(m, me);
    view.countTotal = Math.max(0.1, -m.t);
    view.runScore = undefined; view.guide = false;
    if (me) { me.cone = touch ? T.postTouchConeDeg : T.postAimConeDeg; me.assistAim = prefs.assist; me.look = look(); }
    if (carried) view.announce('RECONNECTING…', 'Carrying on offline', '#8fe6ff', 1.6);
    sound.song(m.vi); sound.fade(1); sound.layers({ base: 1, drive: 0, hype: 0 }, true);
    if (m.t < -0.5) sound.play('count', 0, 0.8);
    say(`${VENUE_TEXT[m.vi].name}. ${VENUE_TEXT[m.vi].bench}.`);
    show('play');
  }

  function record(r) {
    const before = rec(), after = bank(before, r);
    if (quick) mem = after; else progress.checkpoint(after);
    return LOOKS.filter((_, i) => !lookOpen(i, before) && lookOpen(i, after)).map(l => l.name);
  }

  function finishSolo() {
    if (banked) return;
    banked = true;
    const won = m.winner === 0, st = me.stats, last = run.round === VENUES.length - 1, cup = won && last;
    const gained = won ? me.pts : 0;
    run.score = Math.min(T.maxScore, run.score + gained);
    run.won = won;
    const unlocks = record({ won, venue: run.round, cup, gold: st.golds, dodges: st.dodges, total: run.from === 0 && run.ranked ? run.score : 0 });
    if (cup) {
      cupScene = true; sceneT = 0;
      closeRun();
      if (!quick) progress.menu();
    }
    const margin = (m.score[0] - m.score[1]) / m.target;
    const rank = rankFor(won, margin, st.caught);
    $('result').classList.toggle('lost', !won);
    $('result').classList.toggle('cup', cup);
    $('resKicker').textContent = cup ? 'Champion of compute' : `Round ${run.round + 1} · ${VENUE_TEXT[run.round].bench}`;
    $('resTitle').textContent = cup ? 'Elon wins the cup!' : won ? ['Flawless scaling!', 'Elon wins!', 'Elon takes it!', 'Photo finish!']['SABC'.indexOf(rank)] : 'Dario takes this one';
    $('resA').textContent = fmt(m.score[0]); $('resB').textContent = fmt(m.score[1]);
    $('resRank').textContent = rank || 'vs'; $('resRank').dataset.r = rank;
    let why = '';
    if (cup) why = 'Five benchmarks, one very tall cluster. Dario has graciously requested a rematch.' + (run.ranked ? '' : ' Only full-speed cups from round 1 on Standard or Spicy are ranked.');
    else if (!won) {
      const worst = st.by.indexOf(Math.max(...st.by));
      why = st.caught >= 3 && MOVE_TEXT[worst].why ? MOVE_TEXT[worst].why
        : st.best < 6 ? 'Your hauls were small. Carry 6 or more before banking for ×1.5.'
        : st.posts < 2 ? `Dario worked undisturbed. Post at him (${touch ? 'POST' : keyLabel(prefs.keys.post)}) to make him stop and reply.`
        : st.golds === 0 ? 'Dario grabbed the golden GPUs. Race him to the gold beam.' : 'So close. Chain bigger hauls and save Go Viral for a crowded floor.';
    }
    $('resWhy').textContent = why;
    const stats = [['Best haul', st.best], ['Gold GPUs', st.golds], ['Close calls', st.dodges], ['Yoinks', st.snags], ['Hot takes', st.posts], ['Points', won ? fmt(gained) : '0']];
    $('resStats').replaceChildren(...stats.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
    $('resUnlock').hidden = !unlocks.length;
    $('resUnlock').textContent = unlocks.length ? `New outfit unlocked: ${unlocks.join(', ')}` : '';
    $('next').firstElementChild.textContent = cup ? 'Play again' : won ? 'Choose upgrade' : 'Try again';
    $('home').textContent = !won && run.score > 0 ? 'End run' : 'Menu';
    const lb = $('labs-results'); if (lb) lb.hidden = !cup;
    countUp($('resTotal'), run.score - gained, run.score);
    say(`${$('resTitle').textContent}. ${m.score[0]} to ${m.score[1]}.`);
    sound.fade(0.5);
    show('result');
  }
  let counting = 0;
  function countUp(el, a, b) {
    const id = ++counting, t0 = performance.now();
    el.dataset.v = b;
    if (a === b || calm) { el.textContent = fmt(b); return; }
    let tickAt = 0;
    const f = now => {
      if (id !== counting) return;
      const k = clamp((now - t0) / (FX.countUpSec * 1000), 0, 1);
      el.textContent = fmt(a + (b - a) * (1 - (1 - k) ** 3));
      if (now - tickAt > 60 && k < 1) { tickAt = now; sound.play('tally'); }
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  function next() {
    if (screen !== 'result' || performance.now() - shownAt < 350) return;
    sound.play('click');
    if (cupScene) return startRun(0);
    if (!run.won) { run.tries++; return startRound(); }
    showPerks();
  }
  const ROUNDS = ['Seed round', 'Series A', 'Series B', 'Series C', 'Series D'];
  function showPerks() {
    const offer = offerPerks(run.seed, run.round, run.perks);
    $('perkKicker').textContent = `${ROUNDS[run.round]} · next up: ${VENUE_TEXT[run.round + 1].name}`;
    $('perkList').replaceChildren(...offer.map((id, i) => {
      const P = PERK_TEXT[id], b = document.createElement('button');
      b.className = 'perk'; b.dataset.perk = id;
      const cv = document.createElement('canvas'); cv.width = cv.height = 168;
      const c = cv.getContext('2d');
      circ(c, 84, 84, 74); fs(c, ['#ff9d3a', '#3aa8ff', '#c46bff'][i], 8);
      icon(c, P.icon, 84, 84, 84, '#fff');
      const k = document.createElement('kbd'); k.textContent = i + 1;
      const n = document.createElement('b'); n.textContent = P.name;
      const d = document.createElement('span'); d.textContent = P.desc;
      b.append(k, cv, n, d);
      b.onclick = () => pickPerk(id);
      return b;
    }));
    $('owned').textContent = run.perks.length ? 'Your stack: ' + run.perks.map(p => PERK_TEXT[p].name).join(' · ') : VENUE_TEXT[run.round + 1].tip;
    show('perks');
  }
  function pickPerk(id) {
    if (screen !== 'perks' || performance.now() - shownAt < 300) return;
    sound.play('perk');
    run.perks.push(id); run.round++; run.tries = 0;
    startRound();
  }

  // ------------------------------------------------------------ co-op
  const crew = new Crew({
    look, length: quick ? 20 : undefined,
    onRound(match, self, carried) {
      if (mode !== 'coop') return;
      const hadCompany = m && screen === 'play' && !carried && crew.humans > 1 && m !== match && m.t > 0 && !m.over;
      m = match; me = self;
      if (quick && crew.local) { m.baseTarget = 100; m.rescale(); }
      attach(carried);
      view.roundLabel = 'Live co-op';
      if (hadCompany) view.announce('TEAMMATE FOUND!', 'Joining their arena', '#7dff6a', 1.8);
      else if (me?.late) view.announce('DROPPING IN', 'Help Team Elon finish this round', '#8fe6ff', 1.6);
      if (!quick) progress.start('crew-v1');
    },
  });
  function startCoop() {
    run = null; cupScene = false; mode = 'coop'; m = null;
    crew.start();
  }
  const MARKS = ['●', '▲', '◆', '★'];
  function finishCoop() {
    if (banked || !me) return;
    banked = true;
    const won = m.winner === 0;
    const r = { coop: true, won, score: me.pts, gold: me.stats.golds, dodges: me.stats.dodges };
    const eligible = !me.late && !me.carried;
    if (!me.spectator) {
      if (quick) mem = bank(rec(), r);
      else progress.finish(eligible && me.pts > 0 ? me.pts : null, bank(rec(), r));
    }
    $('podium').classList.toggle('lost', !won);
    $('podKicker').textContent = `Live co-op · ${VENUE_TEXT[m.vi].name}`;
    $('podTitle').textContent = won ? 'Team Elon wins!' : 'Dario takes this one';
    $('podA').textContent = fmt(m.score[0]); $('podB').textContent = fmt(m.score[1]);
    drawStandings();
    say($('podTitle').textContent);
    sound.fade(0.5);
    show('podium');
  }
  function drawStandings() {
    const rows = [...m.players].sort((a, b) => b.banked - a.banked);
    $('standings').replaceChildren(...rows.map(p => {
      const li = document.createElement('li'); if (p === me) li.className = 'me';
      const i = document.createElement('i'); i.textContent = MARKS[p.slot % 4]; i.style.color = CREW[p.slot % 4];
      const n = document.createElement('span'); n.textContent = p === me ? 'You' : p.name + (p.bot || p.id < 0 ? ' (bot)' : '');
      const helps = p.helps ?? p.stats.syncs + p.stats.rescues;
      const s = document.createElement('small'); s.textContent = helps ? `${helps} team ${helps === 1 ? 'play' : 'plays'}` : '';
      const b = document.createElement('b'); b.textContent = fmt(p.banked);
      li.append(i, n, s, b); return li;
    }));
  }

  // ------------------------------------------------------------ pause
  function pause() {
    if (screen !== 'play' || !m || m.over) return;
    input.clear(); m.clearInput(me);
    if (mode === 'coop') { crew.drop(); crew.active = false; }
    $('pauseNote').textContent = mode === 'coop' ? 'You stepped out of the live arena. Resume to drop back in.' : `${VENUE_TEXT[m.vi].name}: first to ${fmt(m.target)} compute wins. ${VENUE_TEXT[m.vi].tip}`;
    $('restart').hidden = mode === 'coop';
    show('paused');
    sound.fade(0.35);
    open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    $('pauseMenu').close();
    last = performance.now(); acc = 0;
    sound.fade(1);
    if (mode === 'coop') {
      crew.active = true; crew.stopped = false; crew.errors = 0;
      if (!crew.local) { show('play'); crew.goLocal(m); } else show('play');
      crew.join();
      return;
    }
    show('play');
  }
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('pauseMenu').addEventListener('close', () => { if (screen === 'paused' && !$('pauseMenu').open) resume(); });

  // ------------------------------------------------------------ input
  function press(act, at) {
    if (!m || !me || screen !== 'play') return;
    steer();
    if (act === 'post') {
      if (at) { const [x, y] = view.L.unmap(at.x, at.y); me.aim = { x, y, soft: true }; }
      else me.aim = null;
    }
    m.press(me, act);
    if (act === 'boost') buzz(FX.vibrateTapMs);
    drain();
  }
  function steer() {
    if (!me || auto) return;
    const [x, y] = input.vector();
    [me.ix, me.iy] = view.L.dir(x, y);
  }
  let binding = null;
  const input = new Input({
    keys: prefs.keys, onPress: press, active: () => screen === 'play' && !!m && !m.over,
    onTouch: () => setTouch(true),
    onKey(e, a) {
      if (binding) { finishBind(e.code); return true; }
      const dlg = openDialog();
      if (e.code === 'KeyM' && !a && !e.repeat && (!dlg || dlg.id === 'pauseMenu')) { toggleMute(); return true; }
      if (dlg) {
        if (dlg.id === 'pauseMenu' && (e.code === 'KeyP' || (e.pad && e.code === 'Escape'))) { resume(); return true; }
        if (e.pad && e.code === 'Enter') { (document.activeElement?.closest('dialog') ? document.activeElement : dlg.querySelector('button')).click(); return true; }
        return false;
      }
      if (e.repeat) return screen === 'play' && !!a;
      if (screen === 'play') {
        if (e.code === 'Escape' || (e.code === 'KeyP' && !a)) { pause(); return true; }
        if (e.code === 'KeyR' && !a && mode === 'solo' && !m.over) { run.tries++; startRound(); return true; }
        if (m.over && (e.code === 'Space' || e.code === 'Enter') && endClock > 0.8) { endClock = 99; return true; }
        return false;
      }
      const onButton = document.activeElement?.tagName === 'BUTTON';
      const go = (e.code === 'Enter' || e.code === 'Space') && (!onButton || e.pad);
      if (screen === 'title' && go) { sound.play('click'); startRun(0); return true; }
      if (screen === 'result') { if (go) { next(); return true; } if (e.code === 'Escape') { toTitle(); return true; } }
      if (screen === 'perks') {
        const i = ['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].indexOf(e.code) % 3;
        const list = [...$('perkList').children];
        if (/^(Digit|Numpad)[123]$/.test(e.code)) { pickPerk(list[i].dataset.perk); return true; }
        if (['left', 'right', 'up', 'down'].includes(a)) {
          const cur = list.indexOf(document.activeElement), d = a === 'left' || a === 'up' ? -1 : 1;
          list[cur < 0 ? (d > 0 ? 0 : 2) : (cur + d + 3) % 3].focus(); sound.play('hover'); return true;
        }
        if (e.pad && go) { (list.includes(document.activeElement) ? document.activeElement : list[0]).click(); return true; }
      }
      if (screen === 'podium' && go) { crew.skip(); return true; }
      return false;
    },
  });

  // ------------------------------------------------------------ loop
  function drain() {
    if (!m) return;
    const evs = m.events;
    if (!evs.length) return;
    m.events = [];
    for (const e of evs) {
      view.handle(e);
      sound.cue(cues.map(e, m, me));
      react(e);
    }
  }
  function react(e) {
    const mine = me && e.id === me.id;
    switch (e.type) {
      case 'count':
        if (e.n === 0) {
          sound.layers({ drive: 1 });
          if (mode === 'solo') view.tip(run.round === 0 ? `${touch ? (prefs.swap ? 'Drag on the right' : 'Drag on the left') : 'Move with WASD or arrows'} to grab GPUs!` : VENUE_TEXT[run.round].tip, 3.6);
          else view.tip('Team up! Bank GPUs at the blue pad. Touch stuck teammates to free them.', 3.6, 'coop');
        }
        break;
      case 'grab':
        if (mine && mode === 'solo' && run.round === 0 && me.stats.grabs === 3 && !me.stats.boosts) view.tip(`${touch ? 'Tap BOOST' : `Press ${keyLabel(prefs.keys.boost)}`} to boost. Grab a few, then head home.`, 3.4, 'boost');
        break;
      case 'bank':
        if (mine) {
          buzz(30 + e.tier * 25);
          if (me.stats.banks === 1 && !me.stats.posts && mode === 'solo') view.tip(`${touch ? 'Tap POST' : `Press ${keyLabel(prefs.keys.post)} or click`} to post at Dario. He can't resist replying.`, 3.8, 'post');
          if (me.stats.banks >= 2) view.guide = false;
        }
        break;
      case 'caught': if (mine) buzz(FX.vibrateHitMs); break;
      case 'refuse':
        if (mine && touch) { const b = $(e.act === 'boost' ? 'tBoost' : 'tPost'); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }
        break;
      case 'viral': buzz([40, 40, 80]); break;
      case 'end':
        input.clear(); syncChrome(); buzz(e.winner === 0 ? [60, 50, 120] : 200);
        sound.fade(0.25);
        break;
    }
  }

  function tick(dt) {
    if (auto && me && m.t >= 0 && !m.over) { me.ai.skill = 0.8; driveBot(m, me, dt); }
    else steer();
    if (prefs.autoViral && me && m.hype >= T.hypeMax && m.viralT <= 0 && m.t > 0) m.tryPost(me);
    if (mode === 'coop') crew.step(dt); else m.step(dt);
    drain();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const gap = Math.max(0, (now - last) / 1000), raw = Math.min(0.1, gap);
    last = now;
    // Trade sharpness for a steady frame rate on struggling devices.
    if (screen === 'play' && view.dpr > 1.05 && gap < 0.25) {
      sampled++; if (gap > 0.024) slowFrames++;
      if (sampled >= 150) { if (slowFrames > 90) { quality = Math.max(quality * 0.75, quality / view.dpr); resize(); } sampled = slowFrames = 0; }
    }
    input.poll();
    sceneT += raw;
    if (screen === 'title' || !m) {
      const c = view.c; c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      drawTitle(c, view.L.w, view.L.h, sceneT, { look: look(), room: titleRoom });
      return;
    }
    if (cupScene && screen === 'result') {
      const c = view.c; c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      const card = $('result').firstElementChild, W = view.L.w, H = view.L.h;
      const box = H > W ? { x: 0, y: 40, w: W, h: Math.max(150, card.offsetTop - 48) } : { x: 8, y: 0, w: Math.max(200, card.offsetLeft - 16), h: H };
      drawVictory(c, W, H, sceneT, { look: look(), box });
      return;
    }
    if (screen !== 'paused') {
      let dt = raw * (mode === 'solo' ? prefs.speed : 1);
      if (mode === 'solo') {
        if (view.hitStop > 0) { view.hitStop -= raw; dt = 0; }
        else if (view.slow > 0) { view.slow -= raw; dt *= m.over ? FX.slowMoScale + (1 - FX.slowMoScale) * clamp(1 - view.slow / FX.slowMoSec, 0, 1) ** 2 : 0.45; }
      } else { view.hitStop = 0; view.slow = 0; }
      acc += dt * (quick && auto ? 2 : 1);
      let n = 0;
      const cap = quick && auto ? 14 : T.maxCatchUpSteps;
      while (acc >= T.stepSec - 1e-6 && n < cap) { tick(T.stepSec); acc -= T.stepSec; n++; }
      if (n >= cap) acc = 0;
      view.update(dt, raw);
      direct(raw);
    }
    view.me = me;
    view.hud = screen === 'play' || screen === 'paused';
    view.hideWords = !view.hud;
    view.draw();
    hudSync();
  }

  function direct(raw) {
    if (!m.over) {
      if (m.t >= 0) {
        const hot = m.viralT > 0 || m.surged || m.phase2 || Math.max(m.score[0], m.score[1]) > m.target * 0.75;
        sound.layers({ base: 1, drive: 1, hype: hot ? 1 : 0 }, m.viralT > 0);
        const left = Math.ceil(m.length - m.t);
        if (left <= 5 && left > 0 && left !== lastTick) { lastTick = left; sound.play('tick'); }
        // Nudge a dawdler.
        if (mode === 'solo' && me.load >= 4 && !view.hint) {
          idle = Math.hypot(me.vx, me.vy) < 20 ? idle + raw : 0;
          if (idle > 4) { idle = -10; view.guide = true; view.tip('Carry your haul back to the blue pad to score.', 3); }
        }
      }
      return;
    }
    endClock += raw;
    if (endClock > 0.5 && !view.banner && endClock < 5 && screen === 'play') {
      view.announce(m.winner === 0 ? (mode === 'coop' ? 'TEAM ELON WINS!' : 'ELON WINS!') : 'DARIO WINS', m.winner === 0 ? `${fmt(m.score[0])} to ${fmt(m.score[1])}` : 'Shake it off. Run it back.', m.winner === 0 ? '#ffd23f' : '#ff9a6a', 30, { big: 1 });
    }
    if (endClock > (quick ? 1 : m.winner === 0 ? 3 : 2.4) && !banked) { if (mode === 'solo') finishSolo(); else finishCoop(); }
    if (screen === 'podium') {
      const s = `Next round in ${Math.ceil(crew.wait)}…`;
      if ($('podNext').textContent !== s) { $('podNext').textContent = s; drawStandings(); $('podA').textContent = fmt(m.score[0]); $('podB').textContent = fmt(m.score[1]); }
      $('skip').hidden = !crew.canSkip;
    }
  }
  let idle = 0;

  const tstate = {};
  function setT(el, k, v, fn) { if (tstate[k] !== v) { tstate[k] = v; fn(el, v); } }
  function hudSync() {
    if (touch && me && screen === 'play') {
      const viral = m.viralT > 0, full = m.hype >= T.hypeMax && !viral;
      setT($('tBoost'), 'bc', viral ? '∞' : String(me.charges), (el, v) => { $('tCharges').textContent = v; el.classList.toggle('off', v === '0'); });
      setT($('tBoost'), 'bf', viral || me.charges ? 1 : +(me.recharge / T.boostRechargeSec).toFixed(2), (el, v) => el.style.setProperty('--f', v));
      setT($('tPost'), 'pf', full ? 1 : +(1 - me.postCd / (T.postCooldownSec * me.mods.postCd)).toFixed(2), (el, v) => { el.style.setProperty('--f', v); el.classList.toggle('off', v < 1); });
      setT($('tPost'), 'pv', full, (el, v) => { el.classList.toggle('full', v); el.querySelector('b').textContent = v ? 'VIRAL!' : 'POST'; });
    }
    if (mode === 'coop') {
      const st = crew.status, label = st === 'live' ? `${crew.humans} live` : st === 'open' ? 'Live · open to all' : st === 'joining' ? 'Connecting…' : 'Offline · with a bot';
      setT($('netText'), 'net', label, (el, v) => { el.textContent = v; });
      view.net = { st, label };
    } else view.net = null;
    publish();
  }
  function publish() {
    const d = body.dataset, r = rec();
    const put = (k, v) => { v = String(v); if (d[k] !== v) d[k] = v; };
    put('mode', mode); put('best', r.best); put('cleared', r.cleared); put('rounds', r.rounds); put('cups', r.cups);
    put('net', mode === 'coop' ? crew.status : '');
    if (!m || !me) { for (const k of ['phase', 'a', 'b', 'load', 'round', 'peers', 'crew', 'x', 'y', 'boosts', 'seed', 'target', 'perks', 'total']) put(k, k === 'phase' ? '' : 0); return; }
    put('phase', m.over ? 'over' : m.t < 0 ? 'count' : 'play');
    put('a', m.score[0]); put('b', m.score[1]); put('target', m.target); put('load', me.load); put('round', m.vi);
    put('x', Math.round(me.x)); put('y', Math.round(me.y)); put('boosts', me.stats.boosts); put('seed', m.seed);
    put('crew', m.players.length); put('peers', mode === 'coop' ? m.players.filter(p => p !== me && p.id > 0).length : 0);
    put('perks', run ? run.perks.length : 0); put('total', run ? run.score : me.pts);
  }

  // ------------------------------------------------------------ menus
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { if (snd) sound.play(snd); fn(e); });
  click('play', () => startRun(0));
  click('coop', startCoop);
  click('next', next, null);
  click('home', toTitle, 'back');
  click('leave', toTitle, 'back');
  click('skip', () => crew.skip());
  click('pause', pause);
  click('resume', resume);
  click('restart', () => { screen = 'play'; $('pauseMenu').close(); run.tries++; startRound(); });
  click('quit', () => { screen = 'title'; $('pauseMenu').close(); toTitle(); }, 'back');
  const help = () => { drawHelp(); open('helpMenu'); };
  click('help', help); click('pauseHelp', help);
  const settings = () => { fillSettings(); open('settingsMenu'); };
  click('settings', settings); click('pauseSettings', settings);
  click('rounds', () => { fillRounds(); open('roundsMenu'); });
  click('wardrobe', () => { fillLooks(); open('wardrobeMenu'); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { sound.play('back'); b.closest('dialog').close(); });
  for (const d of document.querySelectorAll('dialog.card')) {
    if (d.id === 'pauseMenu') continue;
    d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
  }
  function toggleMute() {
    prefs.muted = !prefs.muted; savePrefs(); applyPrefs();
  }
  click('mute', toggleMute, null);

  function applyPrefs() {
    sound.apply();
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    body.classList.toggle('swap', prefs.swap);
    if (me) me.assistAim = prefs.assist;
    if (run && prefs.speed < 1) run.ranked = false;
  }

  const SLIDERS = { oMusic: 'music', oSfx: 'sfx', oShake: 'shake', oFlash: 'flash', oMotion: 'motion' };
  const CHECKS = { oVibe: 'vibe', oHints: 'hints', oCaptions: 'captions', oBig: 'big', oAssist: 'assist', oAutoViral: 'autoViral', oSwap: 'swap' };
  for (const [id, k] of Object.entries(SLIDERS)) $(id).addEventListener('input', e => { prefs[k] = +e.target.value; applyPrefs(); savePrefs(); });
  $('oSfx').addEventListener('change', () => sound.play('grab', 4));
  for (const [id, k] of Object.entries(CHECKS)) $(id).addEventListener('change', e => { prefs[k] = e.target.checked; applyPrefs(); savePrefs(); if (k === 'big') resize(); });
  $('oSpeed').addEventListener('change', e => { prefs.speed = +e.target.value; applyPrefs(); savePrefs(); });
  function fillSettings() {
    for (const [id, k] of Object.entries(SLIDERS)) $(id).value = prefs[k];
    for (const [id, k] of Object.entries(CHECKS)) $(id).checked = prefs[k];
    $('oSpeed').value = String(prefs.speed);
    binding = null; $('bindNote').textContent = '';
    fillBinds();
  }
  function fillBinds() {
    $('bindList').replaceChildren(...Object.entries(ACTIONS).map(([a, label]) => {
      const b = document.createElement('button'), k = document.createElement('kbd');
      b.textContent = label; k.textContent = binding === a ? '…' : keyLabel(prefs.keys[a]); b.append(k);
      if (binding === a) b.className = 'wait';
      b.onclick = () => { binding = a; $('bindNote').textContent = `Press a key for ${label}. Esc cancels.`; fillBinds(); };
      return b;
    }));
  }
  function finishBind(code) {
    const a = binding; binding = null;
    if (code !== 'Escape') {
      const other = Object.keys(prefs.keys).find(k => k !== a && prefs.keys[k] === code);
      if (other) { prefs.keys[other] = prefs.keys[a]; $('bindNote').textContent = `${keyLabel(code)} was on ${ACTIONS[other]}, so the two keys swapped.`; }
      else $('bindNote').textContent = `${ACTIONS[a]} is now ${keyLabel(code)}.`;
      prefs.keys[a] = code; savePrefs();
    } else $('bindNote').textContent = '';
    fillBinds();
  }
  click('bindReset', () => { Object.assign(prefs.keys, DEFAULT_KEYS); binding = null; savePrefs(); fillBinds(); $('bindNote').textContent = 'Default keys restored.'; });
  $('settingsMenu').addEventListener('close', () => { binding = null; });

  function fillRounds() {
    const r = rec();
    $('roundList').replaceChildren(...VENUE_TEXT.map((v, i) => {
      const b = document.createElement('button'), locked = i > r.cleared;
      b.disabled = locked; b.dataset.round = i;
      const n = document.createElement('em'); n.textContent = i + 1;
      const d = document.createElement('div'), t = document.createElement('b'), s = document.createElement('small');
      t.textContent = v.name; s.textContent = locked ? `Win round ${i} to unlock` : `${v.bench} · ${i < r.cleared ? 'Cleared ✓' : v.blurb}`;
      d.append(t, s); b.append(n, d);
      b.onclick = () => { sound.play('click'); $('roundsMenu').close(); startRun(i); };
      return b;
    }));
    for (const i of document.querySelectorAll('input[name=diff]')) i.checked = i.value === prefs.diff;
  }
  for (const i of document.querySelectorAll('input[name=diff]')) i.addEventListener('change', () => { prefs.diff = i.value; savePrefs(); refreshTitle(); sound.play('click'); });

  function fillLooks() {
    $('lookList').replaceChildren(...LOOKS.map((L, i) => {
      const b = document.createElement('button'), ok = lookOpen(i, rec());
      b.disabled = !ok; b.setAttribute('aria-pressed', String(i === look()));
      const cv = document.createElement('canvas'); cv.width = 200; cv.height = 220;
      drawChar(cv.getContext('2d'), { who: 'elon', x: 100, y: 212, s: 1.3, look: i, t: 1, blink: false, pose: i === look() ? 'wave' : 'idle' });
      const n = document.createElement('span'); n.textContent = L.name; b.append(cv, n);
      if (!ok) { const s = document.createElement('small'); s.textContent = LOOK_REQ[i].text; b.append(s); }
      b.onclick = () => { prefs.look = i; savePrefs(); sound.play('perk', 0, 0.5); fillLooks(); };
      return b;
    }));
  }
  function drawHelp() {
    for (const k of document.querySelectorAll('[data-key]')) k.textContent = keyLabel(prefs.keys[k.dataset.key]);
    for (const cv of document.querySelectorAll('[data-ico]')) {
      const c = cv.getContext('2d'), k = cv.dataset.ico;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 96, 96);
      rr(c, 4, 4, 88, 88, 20); fs(c, { gpu: '#2c2766', boost: '#1fa8f0', post: '#f4f6ff', fire: '#ff5fd2', gold: '#5a3a10', warn: '#7a2410', coop: '#2c2766' }[k], 5);
      c.save(); c.translate(48, 48);
      if (k === 'gpu' || k === 'gold') { c.scale(1.25, 1.25); gpu(c, k === 'gold', 0.4); }
      else if (k === 'warn') { circ(c, 0, 0, 30); fs(c, 'rgba(255,90,60,.6)', 5, '#ffef5a'); text(c, '!', 0, 3, 40, { fill: '#ffef5a', stroke: INK }); }
      else if (k === 'coop') for (let i = 0; i < 4; i++) crewMark(c, i, (i % 2 ? 16 : -16), (i < 2 ? -16 : 16), 11);
      else icon(c, k, 0, 0, 54, k === 'post' ? '#8fe6ff' : k === 'fire' ? '#ffe14d' : '#fff');
      c.restore();
    }
  }

  // ------------------------------------------------------------ lifecycle
  let titleRoom = innerHeight * 0.36;
  const measure = () => { const r = document.querySelector('.titleBox').getBoundingClientRect(); if (r.height) titleRoom = document.querySelector('.titleBox').offsetTop; };
  new ResizeObserver(measure).observe(document.querySelector('.titleBox'));
  addEventListener('resize', measure);

  lifecycle(() => { input.clear(); if (m) m.clearInput(me); if (screen === 'play') { if (m && !m.over) pause(); else if (mode === 'coop') { crew.stop(); away = true; } } },
    () => { last = performance.now(); acc = 0; if (away) { away = false; if (mode === 'coop') crew.start(); } });
  let away = false;

  body.classList.toggle('isTouch', touch);
  resize(); applyPrefs();
  if (quick) mem = blank();
  if (quick || params.has('debug')) { window.lc = { get m() { return m; }, get me() { return me; }, view, crew, get run() { return run; }, driveBot, input }; }
  toTitle();
  requestAnimationFrame(frame);
  if (!quick || params.has('online')) progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'cup-v1': 'Best cup score', 'crew-v1': 'Best co-op round' },
    describe,
    apply: () => { refreshTitle(); publish(); },
    ready: client => crew.setClient(client),
  });
}
