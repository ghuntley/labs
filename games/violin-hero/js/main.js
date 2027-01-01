// Bowstorm: screens, the run loop, and glue between engine, stage and sound.
import { T, LEVELS, STRINGS } from './tuning.js';
import { SONGS } from './songs.js';
import { compile, sectionAt } from './score.js';
import { buildChart } from './chart.js';
import { Engine } from './engine.js';
import { Bot } from './bot.js';
import { View } from './view.js';
import { clamp } from './paint.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = new View($('game'));

if (params.get('trailer') === '1') import('./trailer.js').then(m => m.boot(view));
else boot();

async function boot() {
  const [{ Sound }, { Input, ACTIONS, LAYOUTS, keyName }, R, { Ensemble }, { Link }, { VENUES }, { LOOKS, Player }, { lessonChart, lessonText, lessonBacking }, { follow }, { gem }, Q] = await Promise.all(
    ['./audio.js', './input.js', './records.js', './ensemble.js', './live.js', './venues.js', './cast.js', './lesson.js', './mates.js', './highway.js', './quartet.js'].map(p => import(p)));

  // ------------------------------------------------------------ preferences
  const PREFS = 'violin-hero.prefs-v1';
  const coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.8, violin: 0.85, sfx: 0.7, muted: false, shake: calm ? 0 : 0.7, flash: calm ? 0.3 : 1, motion: !calm, offset: 0, speed: 1, quality: 'auto',
    style: coarse ? 'quick' : 'maestro', level: 1, song: 0, look: -1, noFail: false, autoVib: false, hints: true, keys: true, timing: true, haptics: true, binds: {}, taught: {}, runs: 0 };
  try { const s = JSON.parse(localStorage.getItem(PREFS) || '{}'); for (const k in prefs) if (typeof s[k] === typeof prefs[k] && s[k] !== null) prefs[k] = s[k]; } catch { /* defaults */ }
  prefs.level = clamp(Math.round(prefs.level), 0, 3); prefs.song = clamp(Math.round(prefs.song), 0, SONGS.length - 1);
  if (!LAYOUTS[prefs.style]) prefs.style = 'quick';
  const save = () => { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* private mode */ } };

  const sound = new Sound({ muted: prefs.muted });
  sound.setVolumes({ music: prefs.music, violin: prefs.violin, sfx: prefs.sfx });
  const input = new Input($('game'), view);
  let touch = coarse;

  // ------------------------------------------------------------ progress
  let progress = { data: R.blank(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = d; }, menu() {}, hold() {} };
  let life = (hide, show) => { document.addEventListener('visibilitychange', () => document.hidden ? hide() : show()); };
  try {
    const mod = await import('../../progress.js');
    progress = mod.createProgress('violin-hero', { initial: R.blank(), valid: R.validRecord, legacy: () => null });
    life = mod.lifecycle;
  } catch { /* memory only */ }
  const rec = () => progress.data;
  const boardId = (s, l) => `${SONGS[s].id}-${LEVELS[l].id}-v1`;

  // ------------------------------------------------------------ state
  let screen = '', run = null, ens = null, last = performance.now(), pickFor = 'solo', afterLesson = null, lowQ = false, slow = 0, frames = 0;
  const body = document.body;
  const DEBUG = params.has('debug');
  const link = new Link(s => { body.dataset.net = s; paintNet(); });

  function show(name) {
    screen = name; body.dataset.screen = name;
    for (const id of ['title', 'setlist', 'loading', 'results']) $(id).hidden = id !== name;
    $('pause').hidden = name !== 'play';
    input.enabled = name === 'play';
    if (name !== 'play') input.clear();
  }
  let toastT;
  function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }

  const lookFor = song => (prefs.look >= 0 && prefs.look < LOOKS.length && R.totalStars(rec()) >= R.UNLOCK[prefs.look]) ? prefs.look : SONGS[song]?.look ?? 0;
  const manualFor = level => prefs.style === 'maestro' && LEVELS[level].handBow > 0;
  const layoutFor = manual => manual ? 'maestro' : 'quick';
  function useLayout(manual) { const l = layoutFor(manual); input.setLayout(l, prefs.binds[l]); view.opts.labels = input.labels; }

  function applyPrefs() {
    sound.setVolumes({ music: prefs.music, violin: prefs.violin, sfx: prefs.sfx }); sound.mute(prefs.muted);
    $('mute').setAttribute('aria-pressed', String(prefs.muted)); $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute');
    const q = prefs.quality === 'low' || (prefs.quality === 'auto' && lowQ) ? 0.5 : 1;
    view.applyOpts({ shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0, hints: prefs.hints, keys: prefs.keys, timing: prefs.timing, speed: prefs.speed, touch, quality: q, sharp: prefs.quality === 'high' });
    resize();
  }
  function resize() {
    const cap = view.opts.quality < 1 ? 1 : touch ? 2 : 1.75;
    let dpr = Math.min(devicePixelRatio || 1, cap);
    const px = innerWidth * innerHeight * dpr * dpr; if (px > 3.7e6) dpr = Math.sqrt(3.7e6 / (innerWidth * innerHeight));
    view.resize(innerWidth, innerHeight, dpr);
    if (run && screen !== 'title') { const want = view.tall ? 'tall' : view.stage.cast.length > 1 ? 'wide' : 'solo'; view.stage.marks = want; }
    else frameMenu();
  }
  addEventListener('resize', resize);
  input.onDevice = d => { const t = d === 'touch'; if (t !== touch) { touch = t; view.applyOpts({ touch }); } };

  // ------------------------------------------------------------ attract mode behind menus
  const attract = { cur: {}, t: 0, chart: null, sc: null };
  function frameMenu() {
    if (view.mode !== 'menu') return;
    view.stage.marks = view.tall ? 'tall' : 'hero'; view.menuTall = view.tall;
  }
  function setAttract(song) {
    const sc = compile(SONGS[song]);
    view.mode = 'menu'; view.e = null; view.mates = []; view.ens = null;
    if (view.stage.venue !== sc.song.venue || !view.stage.art) view.stage.setVenue(sc.song.venue);
    view.stage.setCast([lookFor(song)], 'hero');
    const p = view.stage.cast[0]; p.cheer = 0; p.mood = 0; p.ownPower = 0;
    Object.assign(view.stage, { dark: 0, power: 0, energyT: 0.6, hype: 0.6 });
    attract.sc = sc; attract.chart = buildChart(sc, 2); attract.cur = {};
    attract.from = (sc.sections.find(s => s.energy >= 0.85) || sc.sections[1]).t; attract.t = attract.from;
    document.documentElement.style.setProperty('--accent', VENUES[sc.song.venue].accent);
    frameMenu();
  }
  function stepAttract(dt) {
    if (!attract.chart) return;
    const pv = sound.preview;
    if (pv?.at !== undefined && pv.id === attract.sc.id) attract.t = attract.from + (sound.ctx.currentTime - pv.at);
    else { attract.t += dt; if (attract.t > attract.from + 18) attract.t = attract.from; }
    follow(view.stage.cast[0], attract.chart, attract.cur, attract.t, true);
  }
  let previewT;
  function preview(delay = 350) {
    clearTimeout(previewT);
    previewT = setTimeout(() => { if ((screen === 'setlist' || screen === 'title') && sound.ctx && sound.preview?.id !== attract.sc.id) sound.playPreview(attract.sc, attract.from); }, delay);
  }
  function hush() { clearTimeout(previewT); sound.stopPreview(); }
  sound.onReady = () => { sound.fetch(SONGS[prefs.song].id + '.mp3').catch(() => {}); setTimeout(() => preview(100), 150); };

  // ------------------------------------------------------------ title
  function paintRank() {
    const st = R.totalStars(rec()), r = R.rankFor(st);
    for (const id of ['rank', 'rank2']) {
      const el = $(id); el.replaceChildren();
      const b = document.createElement('b'); b.textContent = r.name;
      const s = document.createElement('span'); s.textContent = `★ ${st}`;
      const m = document.createElement('small'); m.textContent = r.next ? `  ·  ${r.need} more to ${r.next}` : '  ·  Every hall is yours';
      const bar = document.createElement('div'); bar.className = 'meter'; const i = document.createElement('i'); i.style.width = `${Math.round(r.frac * 100)}%`; bar.append(i);
      el.append(b, s, m, bar);
    }
    body.dataset.stars = st; body.dataset.plays = rec().plays;
  }
  function toTitle() {
    endRun(); leaveLive();
    setAttract(prefs.song); show('title'); paintRank(); progress.menu(); preview(600);
    if (!touch) $('play').focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ setlist
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const starStr = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  SONGS.forEach((s, i) => {
    const li = el('li'), b = el('button'); b.type = 'button'; b.dataset.song = s.id; b.style.setProperty('--c', VENUES[s.venue].accent);
    const mid = el('span'); mid.append(el('span', 'nm', s.title), el('span', 'sub', `${s.genre} · ${s.bpm} bpm `), el('span', 'pips', '◆'.repeat(s.tier) + '◇'.repeat(5 - s.tier)));
    b.append(el('span', 'num', String(i + 1)), mid, el('span', 'sc'));
    b.onclick = () => pick(i);
    b.ondblclick = () => go();
    li.append(b); $('songs').append(li);
  });
  LEVELS.forEach((L, i) => { const b = el('button'); b.type = 'button'; b.dataset.level = L.id; b.append(el('b', '', L.name), el('small', '', L.sub)); b.onclick = () => { prefs.level = i; save(); sound.play('tick', 0.4); paintSet(); }; $('levels').append(b); });
  for (const b of $('styles').children) b.onclick = () => { prefs.style = b.dataset.style; save(); sound.play('tick', 0.4); paintSet(); };

  function openSet(kind = 'solo') {
    endRun(); leaveLive(); pickFor = kind;
    $('setTitle').textContent = kind === 'live' ? 'Live quartet' : 'Setlist';
    $('go').textContent = kind === 'live' ? 'Join the quartet' : 'Perform';
    show('setlist'); setAttract(prefs.song); paintSet(); paintRank(); progress.menu(); preview();
    const cur = $('songs').querySelector('[aria-current="true"]'); cur?.scrollIntoView({ block: 'nearest' });
    if (!touch) $('go').focus({ preventScroll: true });
  }
  function pick(i) {
    i = (i + SONGS.length) % SONGS.length;
    if (i !== prefs.song) { prefs.song = i; save(); sound.play('hover', 0.5); hush(); setAttract(i); preview(); }
    paintSet();
    $('songs').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function keysHelp(manual, target) {
    const l = layoutFor(manual), k = Object.fromEntries(Object.entries({ ...LAYOUTS[l], ...prefs.binds[l] }).map(([a, c]) => [a, keyName(c)]));
    target.replaceChildren();
    const add = (codes, text) => { for (const c of codes) target.append(el('kbd', '', c)); target.append(` ${text}   `); };
    if (touch) { target.textContent = manual ? 'Hold a string with one thumb and tap a bow pad with the other. Wiggle a held note for vibrato.' : 'Tap the strings in time. Hold long notes and wiggle for vibrato.'; return; }
    add([k.s0, k.s1, k.s2, k.s3], manual ? 'finger' : 'play');
    if (manual) add([k.bowL, k.bowR], 'bow ← →');
    add([k.vib], 'vibrato'); add([k.cresc], 'crescendo');
  }
  function paintSet() {
    const s = SONGS[prefs.song], sc = compile(s), L = LEVELS[prefs.level], manual = manualFor(prefs.level);
    [...$('songs').querySelectorAll('button')].forEach((b, i) => {
      b.setAttribute('aria-current', String(i === prefs.song));
      const best = R.bestOf(rec(), i, prefs.level), c = b.querySelector('.sc'); c.replaceChildren(el('b', '', starStr(best.stars)), best.score ? fmt(best.score) : mmss(compile(SONGS[i]).length));
    });
    $('pickVenue').textContent = VENUES[s.venue].name; $('pickTitle').textContent = s.title; $('pickBlurb').textContent = s.blurb;
    $('pickMeta').textContent = `${s.genre} · ${s.key} · ${s.bpm} bpm · ${mmss(sc.length)}`;
    [...$('levels').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === prefs.level)));
    for (const b of $('styles').children) b.setAttribute('aria-pressed', String(b.dataset.style === prefs.style));
    $('styleBox').hidden = L.handBow === 0;
    const n = buildChart(sc, prefs.level).notes.length;
    $('levelBlurb').textContent = `${manual || !L.handBow ? L.blurb : ['', 'The tune, with room to breathe.', 'Busier runs and double stops.', 'Every note of the part.'][prefs.level]} ${n} notes.`;
    keysHelp(manual, $('pickKeys'));
    const best = R.bestOf(rec(), prefs.song, prefs.level);
    $('pickBest').textContent = pickFor === 'live' ? 'Up to four soloists share one stage. If a quartet is mid-piece, you join in.' : best.score ? `Best ${fmt(best.score)}  ${starStr(best.stars)}` : prefs.noFail ? 'No-fail is on: scores stay off the leaderboard.' : 'No record yet on this difficulty.';
    body.dataset.song = s.id; body.dataset.level = L.id; body.dataset.style = manual ? 'maestro' : 'quick';
  }
  function go() {
    if (screen !== 'setlist') return;
    sound.play('select', 0.4);
    const style = layoutFor(manualFor(prefs.level));
    if (pickFor === 'solo' && !prefs.taught[style] && prefs.hints && !params.has('skip')) { openLearn(() => startSolo(prefs.song, prefs.level)); return; }
    if (pickFor === 'live') startLive(); else startSolo(prefs.song, prefs.level);
  }

  // ------------------------------------------------------------ running a piece
  function endRun() {
    if (run) { run.dead = true; run = null; }
    delete body.dataset.loading; delete body.dataset.step; for (const id of ['title', 'setlist', 'results']) $(id).inert = false;
    input.target = null; sound.stop(); view.count = '';
    if ($('pauseMenu').open) $('pauseMenu').close();
  }
  async function loadTrack(r) {
    // The context appears on the first gesture; give it a moment.
    for (let i = 0; i < 20 && !sound.ctx; i++) await new Promise(f => setTimeout(f, 25));
    if (!sound.ctx) return null;
    let slowLoad, limit;
    try {
      if (!r.live) { slowLoad = setTimeout(() => { if (!r.dead) show('loading'); }, 150); $('loadText').textContent = `Tuning up · ${r.sc.song.title}`; }
      const job = r.lesson ? sound.loadBank().then(() => lessonBacking(sound.ctx, r.sc)) : sound.load(r.sc.id);
      return await Promise.race([job, new Promise((_, no) => { limit = setTimeout(() => no(new Error('timeout')), 20000); })]);
    } catch { if (!r.dead) toast('The music could not be loaded, so this run is silent.'); return null; }
    finally { clearTimeout(slowLoad); clearTimeout(limit); }
  }

  function makeRun(o) {
    endRun(); hush();
    const r = run = { t: -T.leadInSec, paused: false, ended: false, endT: 0, taughtNow: {}, misses: { bow: 0, finger: 0, way: 0 }, ...o };
    r.e = new Engine(r.chart, { auto: !r.manual, autoVib: prefs.autoVib, noFail: r.live || r.lesson || prefs.noFail, solo: !r.live, startAt: r.startAt ?? -Infinity, on: ev => onEvent(r, ev) });
    r.ranked = !r.live && !r.lesson && !prefs.noFail;
    body.dataset.mode = r.live ? 'live' : r.lesson ? 'lesson' : 'solo';
    useLayout(r.manual);
    input.target = {
      engine: r.e,
      now: stamp => { if (r !== run || !r.started || r.paused || r.ended) return null; return clockAt(r, stamp); },
      press: (l, t) => r.e.press(l, t), release: (l, t) => { if (r === run) r.e.release(l, t); },
      bow: (d, t) => r.e.bow(d, t), vibrato: (on, t) => r.e.vibrato(on, t), crescendo: t => r.e.crescendo(t),
    };
    return r;
  }
  // Song clock. Audio leads when present; otherwise the wall clock does.
  function rawClock(r) {
    if (r.audio && sound.cur) return sound.time();
    return r.base + (performance.now() - r.wall) / 1000;
  }
  function clockAt(r, stamp) {
    const now = performance.now(), t = rawClock(r) - prefs.offset / 1000;
    const back = stamp > 0 && stamp <= now ? Math.min(T.maxDispatchSec, (now - stamp) / 1000) : 0;
    return Math.max(t - back, r.e.t === -Infinity ? -1e9 : r.e.t);
  }
  function startClock(r, from) {
    r.base = from; r.wall = performance.now(); r.t = from;
    r.audio = false; r.lostAudio = false;
    if (sound.ctx && sound.running && (r.track || sound.bank)) { sound.start(r.sc, r.track, r.e, from, 0.03); r.audio = true; r.wall = performance.now() + 30; }
    else if (sound.ctx && (r.track || sound.bank)) r.lostAudio = true; // still waking up
    r.started = true;
  }

  async function begin(r, looks) {
    body.dataset.song = r.sc.id; body.dataset.loading = '1';
    for (const id of ['title', 'setlist', 'results']) $(id).inert = true;
    const tr = await loadTrack(r);
    if (r.dead || r !== run) return false;
    delete body.dataset.loading; for (const id of ['title', 'setlist', 'results']) $(id).inert = false;
    view.hideHw = false; view.bind(r.e, r.sc, { looks });
    r.track = tr;
    show('play'); document.activeElement?.blur?.();
    return true;
  }

  async function startSolo(song, level) {
    leaveLive();
    const sc = compile(SONGS[song]), manual = manualFor(level);
    const r = makeRun({ song, level, sc, chart: buildChart(sc, level), manual });
    progress.start(boardId(song, level));
    if (!await begin(r, [lookFor(song)])) return;
    startClock(r, -T.leadInSec);
    view.say(sc.song.title, `${LEVELS[level].name} · ${VENUES[sc.song.venue].name}`, '#ffffff', 2.2, false, true);
    publish();
  }

  async function startLesson(then, manual = prefs.style === 'maestro') {
    leaveLive(); afterLesson = then || null;
    const { sc, chart } = lessonChart(manual);
    const r = makeRun({ song: 0, level: 1, sc, chart, manual, lesson: true });
    progress.hold();
    if (!await begin(r, [lookFor(0)])) return;
    startClock(r, -1.2); publish();
  }

  // ------------------------------------------------------------ live quartet
  function startLive() {
    leaveLive();
    const look = lookFor(prefs.song);
    ens = new Ensemble({ song: prefs.song, level: prefs.level, look, now: () => performance.now(), seed: (Math.random() * 1000) | 0, onEvent: onEns });
    progress.hold();
    liveRound();
    link.attach(ens);
  }
  function leaveLive() { if (!ens) return; link.leave(); ens = null; body.dataset.net = 'off'; for (const k of ['peers', 'mates', 'harmony', 'tutti', 'round']) delete body.dataset[k]; $('encore').hidden = true; }
  const NET = { live: 'LIVE', open: 'LIVE · WAITING FOR PLAYERS', connecting: 'CONNECTING…', retrying: 'RECONNECTING…', offline: 'OFFLINE · COMPUTER BANDMATES', off: 'OFFLINE · COMPUTER BANDMATES' };
  function paintNet() { if (ens) publish(); if (screen === 'results' && ens) paintStandings(); }
  async function liveRound() {
    if (!ens) return;
    const E = ens, t = E.t, sc = E.sc;
    const r = makeRun({ song: E.song, level: E.level, sc, chart: buildChart(sc, E.level), manual: manualFor(E.level), live: true, startAt: t > 0.5 ? t + 1.5 : -Infinity });
    $('encore').hidden = true;
    const looks = [E.look, ...E.members().map(m => m.look)];
    r.looks = looks.join();
    // Never keep the quartet waiting on a download: start now, drop the audio in when ready.
    view.hideHw = false; view.bind(r.e, sc, { looks, marks: view.tall ? 'tall' : 'wide' });
    body.dataset.song = sc.id; body.dataset.round = E.round;
    show('play'); document.activeElement?.blur?.();
    startClock(r, E.t); publish();
    view.say(sc.song.title, t > 1 ? 'Joining in progress' : VENUES[sc.song.venue].name, '#ffffff', 2.4, false, true);
    if (E.w.done) { r.e.finish(); finishLive(r); return; }
    const tr = await loadTrack(r);
    if (r.dead || !tr || r.ended) return;
    r.track = tr;
    if (!r.away) startClock(r, E.t);
  }
  function onEns(ev) {
    if (!ens) return;
    const r = run;
    switch (ev.type) {
      case 'round': for (const d of document.querySelectorAll('dialog[open]')) d.close(); liveRound(); break;
      case 'retime': if (r?.live) { r.audio = false; sound.stop(); const t = ens.t; if (t > r.e.t + 0.5) r.e.skipTo(t + 0.5); startClock(r, t); } break;
      case 'done': if (r?.live && !r.banked) { r.e.finish(); finishLive(r); } break;
      case 'tutti': if (r?.live && screen === 'play') { view.say('TUTTI!', 'Everyone scores ×1.5', '#ffd45e', 2, true); view.stage.power = 1; view.stage.fireworks(6, 'fire', 1.2); view.stage.flash('#ffb040', 0.8); sound.play('boom', 0.5); sound.play('cheer', 0.5); } break;
      case 'tuttiEnd': if (r?.live) view.stage.power = r.e.cresc ? 1 : 0; break;
      case 'lift':
        if (ev.toMe) { view.say('LIFTED!', `${ev.from} brought you back`, '#8ff5d0', 1.8, true); sound.play('chime', 0.4); }
        else if (ev.mine) { view.callout(`You lifted ${ev.to[0]} +${fmt(Q.Q.liftPts * ev.to.length)}`, '#8ff5d0'); sound.play('chime', 0.3); }
        else view.callout(`${ev.from} lifted ${ev.to[0]}`, '#8ff5d0');
        break;
      case 'join': toast(`${ev.name} joined the quartet`); break;
      case 'leave': toast(`${ev.name} left the stage`); break;
    }
  }

  // ------------------------------------------------------------ feedback & teaching
  function hint(r, id, text, life = 3.2, col) {
    if (!prefs.hints || r.taughtNow[id] || (prefs.taught[id] && !r.lesson)) return false;
    if (view.hint && view.hint.age < 1.5) return false;
    r.taughtNow[id] = 1; view.hint = { text, life, age: 0, col }; return true;
  }
  const learned = id => { if (!prefs.taught[id]) { prefs.taught[id] = 1; save(); } };
  function buzz(ms) { if (prefs.haptics && touch && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } }

  function onEvent(r, ev) {
    if (r !== run) return;
    view.on(ev); sound.handle(ev);
    const k = input.labels, n = ev.n;
    switch (ev.type) {
      case 'hit':
        if (n.kind === 'open') buzz(25);
        if (n.hand && r.manual) { r.bowHits = (r.bowHits || 0) + 1; if (r.bowHits > 6) learned('bow'); }
        if (n.kind === 'turn') learned('turn'); if (n.kind === 'open') learned('open'); if (n.lane2 >= 0) learned('chord'); if (n.kind === 'slur' && r.manual) learned('slur');
        break;
      case 'held': learned('hold'); if (n.vib && n.vtime > 0.3) learned('vib'); break;
      case 'miss':
        buzz(30);
        if (ev.why) r.misses[ev.why] = (r.misses[ev.why] || 0) + 1;
        if (r.manual && !r.lesson) {
          const recent = r.e.notes.slice(Math.max(0, n.i - 8), n.i + 1).filter(m => m.hand);
          const lost = recent.filter(m => m.st === 2).length;
          if (lost >= 5 && (!view.hint || view.hint.age > 3) && (r.nagged || 0) < 3 && r.t - (r.nagAt ?? -99) > 12) {
            r.nagged = (r.nagged || 0) + 1; r.nagAt = r.t;
            const how = ev.why === 'way' ? `Bow the way the arrow points\n${touch ? 'Left pad ← · right pad →' : `${k.bowL} = ←    ${k.bowR} = →`}` : ev.why === 'bow' ? `Now draw the bow!\nHold the string and ${touch ? 'tap a bow pad' : `press ${k.bowL} or ${k.bowR}`}` : `Hold the string, then bow\n${touch ? 'One thumb on each' : `${k.s0}${k.s1}${k.s2}${k.s3} + ${k.bowL}/${k.bowR}`}`;
            view.hint = { text: r.nagged > 1 && !r.live ? `${how.split('\n')[0]}\nOr pause and switch to Quick bow` : how, life: 3.5, age: 0, col: '#ffb0a0' };
          }
        }
        break;
      case 'crescOn': buzz([30, 40, 60]); learned('cresc'); break;
      case 'ready': if (!r.lesson && !prefs.taught.cresc) { view.hint = null; r.taughtNow.cresc = 0; hint(r, 'cresc', `Crescendo ready!\n${touch ? 'Tap the gold meter' : `Press ${k.cresc}`} to double your score`, 4); } break;
      case 'fail': view.hint = null; r.ended = true; r.endT = T.failDelaySec + 0.6; input.clear(); sound.stop(0.25); r.audio = false; r.base = r.t; r.wall = performance.now(); view.say('CURTAIN!', 'The crowd has heard enough', '#ff6b7a', 2.4, true); break;
    }
  }
  // Look ahead for the first appearance of each technique.
  function teach(r) {
    const e = r.e, k = input.labels;
    if (r.lesson) {
      const si = sectionAt(r.sc, Math.max(0, r.t + 1.6)), name = r.sc.sections[si].name;
      if (name !== r.step) { r.step = name; const tx = lessonText(name, { manual: r.manual, touch, k }); if (tx) view.hint = { text: tx.join('\n'), life: 99, age: 0, force: true }; body.dataset.step = name; }
      if (name === 'grand' && !r.gave && r.t > r.sc.sections[si].t + 1.5) { r.gave = true; e.charge = 0; e.addCharge(0.6); view.hint = { text: `Crescendo!\n${touch ? 'Tap the gold meter' : `Press ${k.cresc}`} for double score`, life: 99, age: 0, force: true }; }
      return;
    }
    if (!prefs.hints || view.hint) return;
    for (let i = e.next; i < e.notes.length; i++) {
      const n = e.notes[i]; if (n.t - r.t > 2.2) break; if (n.st !== 0 || n.t < r.t) continue;
      const bowK = touch ? 'tap a bow pad' : `press ${k.bowL} or ${k.bowR}`;
      if (n.kind === 'open') { if (hint(r, 'open', r.manual ? `Grand stroke\nNo string needed, just ${bowK}` : `Grand stroke\n${touch ? 'Tap' : 'Hit'} any string`)) return; continue; }
      if (n.hand && r.manual && n.kind !== 'turn' && hint(r, 'bow', r.chart.L.anyWay ? `Arrow notes: hold ${touch ? 'the string' : k['s' + n.lane]} and ${bowK}` : `Hold ${touch ? 'the string' : 'its key'} and bow with the arrow\n${touch ? '← left pad · right pad →' : `${k.bowL} = ←    ${k.bowR} = →`}`, 4)) return;
      if (!r.manual && i < 3 && r.e.hits === 0 && prefs.runs === 0 && hint(r, 'tap', touch ? 'Tap each string as the note lands' : `Hit ${k.s0} ${k.s1} ${k.s2} ${k.s3} as the notes land`)) return;
      if (n.kind === 'turn' && hint(r, 'turn', r.manual ? `Bow change ahead\nKeep holding and ${bowK} at the marker` : `Bow change ahead\n${touch ? 'Tap' : 'Press'} again at the marker`)) return;
      if (n.vib && !prefs.autoVib && hint(r, 'vib', touch ? 'Wavy tail: add vibrato\nWiggle your finger or hold VIBRATO' : `Wavy tail: add vibrato\nHold ${k.vib} while sustaining`)) return;
      if (n.len && hint(r, 'hold', 'Long note\nHold it to the end of the tail', 2.5)) return;
      if (n.lane2 >= 0 && hint(r, 'chord', 'Double stop\nTwo strings at once', 2.5)) return;
      if (n.kind === 'slur' && r.manual && (r.bowHits || 0) > 2 && hint(r, 'slur', 'Small notes are slurred\nJust finger them, no new bow stroke')) return;
    }
  }

  // ------------------------------------------------------------ pause
  function pause() {
    const r = run; if (!r || screen !== 'play' || !r.started || r.ended) return;
    r.paused = true; input.clear(); r.e.clear();
    if (!r.live) { sound.stop(); r.audio = false; }
    else if (sound.cur) sound.cur.gain.gain.setTargetAtTime(0.25, sound.ctx.currentTime, 0.1);
    show('paused');
    $('pauseTitle').textContent = r.live ? 'Step off stage?' : 'Paused';
    $('pauseNote').textContent = r.live ? 'The quartet plays on without you.' : `${r.sc.song.title} · ${fmt(r.e.score)}`;
    $('restart').hidden = !!r.live;
    $('swapStyle').hidden = !!r.live || (!r.lesson && !LEVELS[r.level].handBow);
    $('swapStyle').textContent = r.manual ? 'Restart with Quick bow' : 'Restart with True bow';
    $('pauseMenu').showModal(); $('resume').focus();
  }
  function resume() {
    const r = run; if ($('pauseMenu').open) $('pauseMenu').close();
    if (!r || !r.paused) return;
    r.paused = false; show('play'); document.activeElement?.blur?.();
    if (r.live) { if (sound.cur) sound.cur.gain.gain.setTargetAtTime(1, sound.ctx.currentTime, 0.1); r.e.skipTo(ens.t + 0.3); r.e.total = r.e.notes.filter(n => n.st !== 3).length; startClock(r, ens.t); return; }
    // Rewind a moment so the hands can find their place; judged notes stay judged.
    const back = Math.min(T.resumeSec, Math.max(0, r.t + 1));
    r.frozen = r.t; startClock(r, r.t - back);
  }
  function restart() { const r = run; if (!r || r.live) return; if ($('pauseMenu').open) $('pauseMenu').close(); if (r.lesson) startLesson(afterLesson, r.manual); else startSolo(r.song, r.level); }

  // ------------------------------------------------------------ results
  let rollId = 0;
  function rollScore(v) {
    const id = ++rollId, elS = $('resScore'), t0 = performance.now(); elS.dataset.v = v;
    const f = now => { if (id !== rollId) return; const u = clamp((now - t0) / 900); elS.textContent = fmt(v * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(f); };
    elS.textContent = '0'; requestAnimationFrame(f);
  }
  function fillStats(res) {
    const rows = [['Accuracy', `${Math.round(res.acc * 100)}%`], ['Best streak', res.maxCombo], ['Perfect', res.counts.perfect], ['Great', res.counts.great], ['Good', res.counts.good], ['Missed', res.counts.miss], ['Sustains', `${res.holdsDone}/${res.holds}`], ['Vibrato', `${res.vibSec.toFixed(1)}s`]];
    $('resStats').replaceChildren(...rows.map(([a, b]) => { const d = el('div'); d.append(el('dt', '', a), el('dd', '', String(b))); return d; }));
  }
  function fillStars(n, animate = true) {
    const box = $('resStars'); box.replaceChildren(); box.setAttribute('aria-label', `${n} of 5 stars`); box.dataset.n = n; box.hidden = false;
    for (let i = 0; i < 5; i++) { const s = el('i', i < n ? 'on' : '', '★'); if (i < n && animate) { s.style.animationDelay = `${0.3 + i * 0.22}s`; setTimeout(() => { if (screen === 'results') sound.play('star', 0.3, 1 + i * 0.12); }, 300 + i * 220); } box.append(s); }
  }
  function news(before, after) {
    const out = [], a = R.totalStars(before), b = R.totalStars(after);
    if (R.rankFor(b).i > R.rankFor(a).i) out.push(`Promoted to ${R.rankFor(b).name}!`);
    R.UNLOCK.forEach((u, i) => { if (a < u && b >= u) out.push(`New soloist unlocked: ${LOOKS[i].name}`); });
    return out;
  }
  function setNews(list) { $('resNews').replaceChildren(...list.map(s => el('li', '', s))); }
  function tipFor(r, res) {
    if (res.failed) return r.manual && r.misses.finger + r.misses.bow > res.counts.miss * 0.5 ? 'Arrow notes need both hands: hold the string, then bow. Quick bow in the setlist lets you just tap.' : 'Try an easier difficulty, warm up first, or turn on No-fail in Settings.';
    if (res.hits > 20 && Math.abs(res.offsetMs) > 35) return `You tended to play ${Math.abs(res.offsetMs)} ms ${res.offsetMs > 0 ? 'late' : 'early'}. Timing offset in Settings can correct that.`;
    if (r.chart.notes.some(n => n.vib) && res.vibSec < 1 && !prefs.autoVib) return `Add vibrato on wavy tails (${touch ? 'wiggle or hold VIBRATO' : 'hold ' + input.labels.vib}) to charge Crescendo faster.`;
    if (res.crescendos === 0 && r.e.charge >= T.crescendoMin) return `You saved a full Crescendo. ${touch ? 'Tap the gold meter' : 'Press ' + input.labels.cresc} to unleash it for double points.`;
    if (res.holds > 4 && res.holdsDone < res.holds * 0.6) return 'Ride each sustain to the end of its tail for extra points.';
    return '';
  }
  function celebrate(good, big) {
    const p = view.stage.cast[0]; view.stage.power = 0;
    if (good) { if (p) { p.cheer = 1; p.mood = 0; } view.stage.hype = 1; view.stage.energyT = 1; sound.play(big ? 'ovation' : 'cheer', 0.6); if (big) { view.stage.confetti(160); view.stage.fireworks(6, 'spark', 1.2); } }
  }
  function showResults() {
    show('results'); view.hideHw = true; view.banner = null; view.hint = null;
    if (!touch) ($('again').hidden ? $('toSet') : $('again')).focus({ preventScroll: true });
  }

  function finish(r) {
    if (r.banked) return; r.banked = true;
    const res = r.e.result(); r.res = res;
    sound.stop(0.6); r.audio = false; r.base = r.t; r.wall = performance.now();
    $('standings').hidden = true; $('encore').hidden = true; $('again').hidden = false; $('nextSong').hidden = false; $('resStats').hidden = false;
    $('again').textContent = 'Play again'; $('nextSong').textContent = 'Next piece'; $('toSet').textContent = 'Setlist';
    if (r.lesson) {
      prefs.taught[layoutFor(r.manual)] = 1; for (const id of ['bow', 'hold', 'turn', 'tap']) prefs.taught[id] = 1; save();
      $('resKicker').textContent = 'Warm-up complete'; $('resTitle').textContent = res.acc > 0.7 ? 'Ready for the stage' : 'Good practice';
      fillStars(res.stars); rollScore(res.score); $('resBest').textContent = `${res.hits} of ${res.total} notes`; fillStats(res);
      $('resTip').textContent = res.acc > 0.7 ? 'You have every technique you need. Go and earn an ovation.' : r.manual ? 'True bow takes a little practice. Run it again, or pick Quick bow in the setlist.' : 'Run it once more, or dive straight in on Easy.';
      setNews([]); $('again').textContent = 'Warm up again'; $('nextSong').textContent = afterLesson ? `Play ${SONGS[prefs.song].title}` : 'Choose a piece'; $('nextSong').classList.add('primary'); $('again').classList.remove('primary');
      progress.menu(); showResults(); if (!touch) $('nextSong').focus(); publish(); return;
    }
    $('nextSong').classList.remove('primary'); $('again').classList.add('primary');
    const before = rec(), prev = R.bestOf(before, r.song, r.level);
    // No-fail keeps local stars and records; only the public board is withheld.
    const after = R.bank(before, { song: r.song, level: r.level, res });
    progress.finish(r.ranked && !res.failed && res.score > 0 ? Math.min(R.MAX_SCORE, res.score) : null, after);
    prefs.runs++; save();
    const heads = ['A quiet house', 'Polite applause', 'Warm applause', 'Bravo!', 'Bravissimo!', 'Standing ovation!'];
    $('resKicker').textContent = `${r.sc.song.title} · ${LEVELS[r.level].name}${r.manual ? ' · True bow' : ''}`;
    $('resTitle').textContent = res.failed ? 'Cut short' : res.full ? 'Flawless!' : heads[res.stars];
    fillStars(res.failed ? 0 : res.stars); rollScore(res.score); fillStats(res);
    const best = !res.failed && res.score > prev.score;
    $('resBest').textContent = res.failed ? `You reached ${mmss(Math.max(0, r.e.t))} of ${mmss(r.sc.length)}` : best ? (prev.score ? `New best! +${fmt(res.score - prev.score)}` : 'First record set!') : `Best ${fmt(prev.score)} · ${fmt(prev.score - res.score)} to beat`;
    $('resTip').textContent = tipFor(r, res);
    setNews([...(res.full ? ['Full combo: not a single note missed.'] : []), ...news(before, after)]);
    $('nextSong').hidden = res.failed;
    showResults(); paintRank(); publish();
  }
  function paintStandings() {
    if (!ens) return;
    const rows = ens.standings();
    $('standings').replaceChildren(...rows.map(s => { const li = el('li', s.me ? 'me' : ''); const nm = el('span', '', s.name); nm.append(el('small', '', LEVELS[s.level]?.name + (s.crowns ? ` · ${'♛'.repeat(Math.min(3, s.crowns))}${s.crowns > 3 ? s.crowns : ''}` : ''))); li.append(nm, el('b', '', fmt(s.score))); return li; }));
  }
  function finishLive(r) {
    if (r.banked || !ens) return; r.banked = true; r.ended = true;
    if ($('pauseMenu').open) $('pauseMenu').close();
    r.paused = false; sound.stop(0.5); r.audio = false; r.base = r.t; r.wall = performance.now();
    const res = r.e.result(), rows = ens.standings(), place = rows.findIndex(s => s.me), won = place === 0 && rows.length > 1 && rows[0].score > 0;
    if (res.hits > 0) { progress.checkpoint?.(R.bank(rec(), { song: r.song, level: r.level, res, live: true, won })); }
    $('resKicker').textContent = `Live quartet · ${r.sc.song.title}`;
    $('resTitle').textContent = won ? 'First chair!' : place > 0 ? ['', 'Second chair', 'Third chair', 'Fourth chair'][place] || 'Well played' : 'Well played';
    fillStars(res.stars); $('resStars').hidden = true; rollScore(rows[place]?.score ?? 0);
    $('resBest').textContent = `${Math.round(res.acc * 100)}% accuracy · best streak ${res.maxCombo}${ens.world.tuttis ? ` · ${ens.world.tuttis} tutti` : ''}`;
    $('standings').hidden = false; paintStandings(); $('resStats').hidden = true; $('resTip').textContent = ''; setNews([]);
    $('again').hidden = true; $('nextSong').hidden = true; $('toSet').textContent = 'Leave quartet'; $('encore').hidden = false;
    celebrate(true, won); showResults(); paintRank(); publish();
  }

  // ------------------------------------------------------------ frame loop
  function publish() {
    const r = run, d = body.dataset;
    if (r) { const e = r.e; d.score = e.score; d.combo = e.combo; d.hits = e.hits; d.miss = e.counts.miss; d.crowd = Math.round(e.crowd * 100); d.charge = Math.round(e.charge * 100); d.mult = e.mult; d.t = r.t.toFixed(1); d.cresc = e.cresc ? 1 : 0; d.judged = e.judged; d.total = e.notes.length; d.bowing = e.auto ? 'quick' : 'maestro'; d.held = e.down.reduce((a, b) => a + b, 0); d.vib = e.vibrating ? 1 : 0; }
    if (ens) { d.peers = ens.peers.size; d.mates = ens.members().length; d.harmony = Math.min(100, Math.round(ens.world.harm / ens.world.need * 100)); d.tutti = ens.isTutti() ? 1 : 0; }
    else { delete d.peers; delete d.mates; delete d.harmony; delete d.tutti; delete d.round; }
  }
  let pubT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.1); last = now;
    // Drop resolution if this device is struggling.
    if ((screen === 'play' || screen === 'title') && prefs.quality === 'auto' && !lowQ && dt > 0 && !document.hidden) {
      frames++; if (dt > 0.024) slow++;
      if (frames > 150) { if (slow > 80) { if (!view.stage.soft) { view.stage.soft = 800; view.fx.max = view.stage.fx.max = 400; } else { lowQ = true; applyPrefs(); } } frames = slow = 0; }
    }
    const r = run;
    if (ens) {
      ens.update(dt, r?.live && !r.banked ? r.e : null);
      if (r?.live && run === r) link.update(dt, r.banked ? null : r.e);
      if (screen === 'results' && ens) { const s = Math.max(0, Math.ceil((ens.w.next - ens.now()) / 1000)); const nx = SONGS[(ens.w.song + 1) % SONGS.length].title; const tx = `Next up: ${nx}${s ? ` in ${s}s` : '…'}`; if ($('encore').textContent !== tx) $('encore').textContent = tx; }
    }
    const R2 = run;
    if (R2 && R2.started && view.mode === 'play') {
      if (!R2.paused || R2.live) step(R2, dt);
      view.draw(R2.viewT ?? R2.t);
    } else if (R2 && !R2.started) { view.update(dt, R2.t); view.draw(R2.t); }
    else { stepAttract(dt); view.update(dt, 0); view.draw(0); }
    if ((pubT += dt) > 0.1) { pubT = 0; publish(); }
  }
  function step(r, dt) {
    // Audio may wake up late or be interrupted; hand the clock over cleanly.
    if (r.audio && !sound.running) { r.audio = false; r.base = r.t + prefs.offset / 1000; r.wall = performance.now(); sound.stop(); r.lostAudio = true; }
    else if (!r.audio && r.lostAudio && sound.running && !r.ended) { r.lostAudio = false; startClock(r, rawClock(r)); }
    let t = rawClock(r) - prefs.offset / 1000;
    if (r.live && ens && !r.ended) {
      const drift = ens.t - rawClock(r);
      if (Math.abs(drift) > 0.25 && (r.resync = (r.resync || 0) + dt) > 0.5) { r.resync = 0; startClock(r, ens.t); t = ens.t; }
      else if (Math.abs(drift) <= 0.25) r.resync = 0;
    }
    r.t = t; r.viewT = t;
    if (!r.ended) {
      if (r.bot) r.bot.update(t);
      input.poll(t);
      if (!(r.live && r.paused)) r.e.update(t); else { r.e.skipTo(t); }
      if (r.audio) sound.update(t, r.e);
      if (!r.paused) teach(r);
      const cdown = r.frozen !== undefined && t < r.frozen ? r.frozen - t : t < 0 && !r.lesson ? -t : 0;
      if (cdown > 0 && cdown <= 3) { const c = String(Math.ceil(cdown)); if (c !== view.count) sound.play('knock', 0.35); view.count = c; view.countK = 1 - (cdown - Math.floor(cdown)); } else view.count = '';
      if (!r.live && !r.ended && t > r.sc.length + 0.3) { r.e.finish(); r.ended = true; r.endT = T.outroSec; const good = r.e.stars >= 1; view.count = ''; celebrate(good || r.lesson, r.e.stars >= 4); if (!r.lesson) view.say(r.e.counts.miss === 0 && r.e.hits ? 'FLAWLESS!' : good ? 'BRAVO!' : 'FIN', '', good ? '#ffd45e' : '#ffffff', 2.2, true); view.hint = null; }
      if (r.live && t > r.sc.length + 0.3 && !r.cheered) { r.cheered = true; r.e.finish(); celebrate(true, false); view.say('BRAVO!', '', '#ffd45e', 2, true); }
    } else if (!r.live && !r.banked) { r.endT -= dt; if (r.endT <= 0) finish(r); }
    if (r.live && ens && !r.banked) {
      const ms = ens.present(view, r.e); view.ens.net = NET[link.status] || '';
      const looks = [ens.look, ...ms.map(m => m.look)];
      if (looks.join() !== r.looks) { r.looks = looks.join(); view.stage.setCast(looks, view.stage.marks); }
    }
    if (r.banked) { view.stage.update(dt, view.stage.S.beat + dt / r.sc.spb, r.sc.spb); return; }
    view.update(dt, t);
  }

  // ------------------------------------------------------------ dialogs
  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === d && d.id !== 'pauseMenu')) { sound.play('back', 0.3); d.close(); } });
  }
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('settingsMenu').addEventListener('close', () => { binding = null; save(); if (screen === 'setlist') paintSet(); });

  function openLearn(then) {
    const manual = then ? manualFor(prefs.level) : prefs.style === 'maestro';
    const l = layoutFor(manual), k = Object.fromEntries(Object.entries({ ...LAYOUTS[l], ...prefs.binds[l] }).map(([a, c]) => [a, keyName(c)]));
    const S = `${k.s0} ${k.s1} ${k.s2} ${k.s3}`;
    const items = manual ? [
      ['bowR', 1, 'Finger, then bow', touch ? 'Hold the string under an arrow note and tap the matching bow pad. On Medium either direction works.' : `Hold the string (${S}) and draw the bow with ${k.bowL} ← or ${k.bowR} →. On Medium either direction works.`],
      ['slur', 2, 'Slurs', 'Small round notes hang off the stroke before. Just finger them.'],
      ['hold', 0, 'Sustains & bow changes', `Keep the string down for the whole tail. When the bow runs out, ${touch ? 'tap the other pad' : 'bow back'} at the marker.`],
      ['vib', 3, 'Vibrato', `${touch ? 'Wiggle your finger or hold VIBRATO' : `Hold ${k.vib}`} on wavy tails to charge Crescendo.`],
      ['gold', 1, 'Crescendo', `Clear gold phrases to fill the meter, then ${touch ? 'tap it' : `press ${k.cresc}`} for double score.`],
    ] : [
      ['tap', 1, 'Play the four strings', touch ? 'Tap G, D, A or E as each note reaches its ring.' : `Press ${S} as each note reaches its ring.`],
      ['hold', 0, 'Sustains & bow changes', 'Hold long notes. A bow only lasts so long, so strike again at each bow-change marker.'],
      ['vib', 3, 'Vibrato', `${touch ? 'Wiggle your finger or hold VIBRATO' : `Hold ${k.vib}`} on wavy tails to charge Crescendo.`],
      ['gold', 2, 'Crescendo', `Clear gold phrases to fill the meter, then ${touch ? 'tap it' : `press ${k.cresc}`} for double score.`],
    ];
    $('learnBody').replaceChildren(...items.map(([kind, lane, h, p]) => {
      const row = el('div', 'lesson'), c = el('canvas'); c.width = 168; c.height = 112; const g = c.getContext('2d'), col = STRINGS[lane].color;
      if (kind === 'hold' || kind === 'vib') { g.strokeStyle = col; g.lineWidth = 22; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 30; i++) g.lineTo(84 + (kind === 'vib' ? Math.sin(i * 0.9) * 9 : 0), 84 - i * 2.8); g.stroke(); if (kind === 'hold') { g.fillStyle = '#17101c'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(84, 30, 15, 0, 7); g.fill(); g.stroke(); } g.drawImage(gem(lane, 'tap', false), 34, 50, 100, 75); }
      else g.drawImage(gem(lane, kind === 'gold' ? 'tap' : kind, kind === 'gold'), 14, 4, 140, 105);
      const tx = el('div'); tx.append(el('b', '', h), el('p', '', p)); row.append(c, tx); return row;
    }));
    $('skipLesson').hidden = !then;
    $('startLesson').onclick = () => { $('learnMenu').close(); startLesson(then, manual); };
    $('skipLesson').onclick = () => { $('learnMenu').close(); prefs.taught[l] = 1; save(); then?.(); };
    $('learnMenu').showModal();
  }

  function openRoster() {
    const st = R.totalStars(rec()), list = $('rosterList'); list.replaceChildren();
    [-1, 0, 1, 2, 3, 4, 5].forEach(i => {
      const lock = i >= 0 && st < R.UNLOCK[i], b = el('button'); b.type = 'button';
      b.setAttribute('aria-pressed', String(prefs.look === i || (i === -1 && !(prefs.look >= 0)))); if (lock) b.setAttribute('aria-disabled', 'true');
      const c = el('canvas'); c.width = 240; c.height = 320; const g = c.getContext('2d');
      const p = new Player(i < 0 ? SONGS[prefs.song].look : i, i + 2); p.stroke(1, 0.5, 1 + (i % 3), 74); for (let k = 0; k < 20; k++) p.update(1 / 60, k / 20, 0.6); p.bow = 0.3 + ((i + 6) % 3) * 0.15;
      p.draw(g, 92, 420, 0.98);
      b.append(c, el('b', '', i < 0 ? 'By venue' : LOOKS[i].name), el('small', '', lock ? `Needs ★ ${R.UNLOCK[i]}` : i < 0 ? 'Auto' : ['Fiery romantic', 'Tango rogue', 'Velvet tone', 'Neon shredder', 'Storm caller', 'The old maestro'][i]));
      b.onclick = () => { if (lock) { sound.play('refuse', 0.4); return; } prefs.look = i; save(); sound.pluck(67 + i * 2); for (const o of list.children) o.setAttribute('aria-pressed', String(o === b)); setAttract(prefs.song); };
      list.append(b);
    });
    $('rosterMenu').showModal();
  }

  let binding = null;
  function openSettings() {
    const B = $('settingsBody'); B.replaceChildren();
    const group = title => { B.append(el('h4', '', title)); const g = el('div', 'opts'); B.append(g); return g; };
    const row = (g, label, sub, ...kids) => { const l = el('label', 'opt'), s = el('span', '', label); if (sub) s.append(el('small', '', sub)); l.append(s, ...kids); g.append(l); return l; };
    const range = (g, key, label, min, max, stepv, f, sub) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = stepv; i.value = prefs[key]; i.id = 'o-' + key; const o = el('output', '', f(prefs[key])); i.oninput = () => { prefs[key] = +i.value; o.textContent = f(prefs[key]); applyPrefs(); }; i.onchange = () => { save(); sound.play('tick', 0.5); }; row(g, label, sub, i, o); };
    const check = (g, key, label, sub) => { const i = el('input'); i.type = 'checkbox'; i.checked = prefs[key]; i.id = 'o-' + key; i.onchange = () => { prefs[key] = i.checked; applyPrefs(); save(); if (key === 'autoVib' && run) run.e.autoVib = i.checked; }; row(g, label, sub, i); };
    const pct = v => `${Math.round(v * 100)}%`;
    let g = group('Sound');
    range(g, 'music', 'Band volume', 0, 1, 0.05, pct); range(g, 'violin', 'Violin volume', 0, 1, 0.05, pct); range(g, 'sfx', 'Effects volume', 0, 1, 0.05, pct);
    range(g, 'offset', 'Timing offset', -200, 200, 5, v => `${v > 0 ? '+' : ''}${v} ms`, 'Raise it if you always hit late');
    g = group('Play');
    range(g, 'speed', 'Note speed', 0.7, 1.6, 0.05, v => `${v.toFixed(2)}×`);
    check(g, 'noFail', 'No-fail', 'The show always goes on. Scores stay off leaderboards.');
    check(g, 'autoVib', 'Automatic vibrato', 'Applies vibrato on marked sustains');
    check(g, 'hints', 'Hints'); check(g, 'keys', 'Show keys on stage'); check(g, 'timing', 'Show early / late');
    if (navigator.vibrate && coarse) check(g, 'haptics', 'Vibration');
    g = group('Picture');
    range(g, 'shake', 'Screen shake', 0, 1, 0.1, pct); range(g, 'flash', 'Flashes', 0, 1, 0.1, pct); check(g, 'motion', 'Camera drift');
    const sel = el('select'); sel.id = 'o-quality'; for (const [v, t] of [['auto', 'Auto'], ['high', 'High'], ['low', 'Fast']]) sel.add(new Option(t, v)); sel.value = prefs.quality; sel.onchange = () => { prefs.quality = sel.value; applyPrefs(); save(); }; row(g, 'Effects quality', '', sel);
    for (const [l, title] of [['maestro', 'Keys · True bow'], ['quick', 'Keys · Quick bow']]) {
      B.append(el('h4', '', title)); const bg = el('div', 'binds'); B.append(bg);
      for (const [a, name] of ACTIONS) {
        if (l === 'quick' && a.startsWith('bow')) continue;
        const cur = { ...LAYOUTS[l], ...prefs.binds[l] }, b = el('button', 'bind', keyName(cur[a])); b.type = 'button';
        const w = el('div', 'opt'); w.append(el('span', '', name), b); bg.append(w);
        b.onclick = () => { binding = { l, a, b }; b.classList.add('wait'); b.textContent = 'Press a key'; };
      }
    }
    const reset = el('button', 'btn', 'Reset keys'); reset.style.margin = '14px 0 6px'; reset.onclick = () => { prefs.binds = {}; save(); if (run) useLayout(run.manual); openSettings(); }; B.append(reset);
    const cred = el('p', 'note', 'Original music composed for Bowstorm. Solo violin from VSCO 2 Community Edition by Versilian Studios (CC0); backing rendered with the MuseScore General soundfont by S. Christian Collins (MIT). Fonts: Playfair Display and Barlow (OFL).'); B.append(cred);
    if (!$('settingsMenu').open) $('settingsMenu').showModal();
  }
  addEventListener('keydown', e => {
    if (!binding) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const { l, a } = binding; binding = null;
    if (e.code !== 'Escape') {
      const cur = { ...LAYOUTS[l], ...prefs.binds[l] }, other = Object.keys(cur).find(k => cur[k] === e.code && k !== a);
      const mine = prefs.binds[l] = { ...prefs.binds[l], [a]: e.code };
      if (other) { mine[other] = cur[a]; toast(`Swapped with ${ACTIONS.find(x => x[0] === other)[1]}`); }
      save(); if (run) useLayout(run.manual);
    }
    const y = $('settingsBody').scrollTop; openSettings(); $('settingsBody').scrollTop = y;
  }, true);

  // ------------------------------------------------------------ wiring
  const click = (id, fn, snd = 'select') => $(id).addEventListener('click', () => { if (snd) sound.play(snd, 0.35); fn(); });
  click('play', () => openSet('solo')); click('live', () => openSet('live')); click('learn', () => openLearn(null)); click('roster', openRoster); click('settings', openSettings);
  click('setBack', toTitle, 'back'); $('go').onclick = go;
  click('pause', pause, null); click('resume', resume, null); click('restart', restart); click('pauseSettings', openSettings);
  click('swapStyle', () => { const r = run; prefs.style = r.manual ? 'quick' : 'maestro'; save(); if (r.lesson) { $('pauseMenu').close(); startLesson(afterLesson, !r.manual); } else { prefs.taught[prefs.style] = 1; save(); restart(); } });
  click('quit', () => { const r = run; $('pauseMenu').close(); if (r?.live) { leaveLive(); openSet('live'); } else if (r?.lesson && !afterLesson) toTitle(); else openSet('solo'); }, 'back');
  click('again', () => { const r = run; if (r.lesson) startLesson(afterLesson, r.manual); else startSolo(r.song, r.level); });
  click('nextSong', () => { const r = run; if (r.lesson) { if (afterLesson) afterLesson(); else openSet('solo'); return; } prefs.song = (r.song + 1) % SONGS.length; save(); startSolo(prefs.song, r.level); });
  click('toSet', () => openSet(run?.live ? 'live' : 'solo'), 'back');
  const toggleMute = () => { prefs.muted = !prefs.muted; save(); applyPrefs(); };
  $('mute').onclick = () => { toggleMute(); if (screen === 'play') $('mute').blur(); };
  document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest?.('.btn') && !e.target.closest('.btn').contains(e.relatedTarget)) sound.play('hover', 0.12); });

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const open = document.querySelector('dialog[open]');
    if (open) { if (open.id === 'pauseMenu' && e.code === 'KeyR') restart(); else if (open.id === 'pauseMenu' && e.code === 'KeyP') resume(); return; }
    if (e.code === 'KeyM' && !(screen === 'play' && input.map.has('KeyM'))) return toggleMute();
    if (screen === 'play') { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pause(); } return; }
    if (screen === 'setlist') {
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.code], h = { ArrowRight: 1, ArrowLeft: -1 }[e.code];
      if (d) { e.preventDefault(); pick(prefs.song + d); $('go').focus({ preventScroll: true }); }
      else if (h) { e.preventDefault(); prefs.level = clamp(prefs.level + h, 0, 3); save(); sound.play('tick', 0.4); paintSet(); }
      else if (e.code === 'Escape') { sound.play('back', 0.3); toTitle(); }
      else if (e.code === 'Enter' && document.activeElement?.closest?.('#songs, #levels, #styles')) { e.preventDefault(); go(); }
      return;
    }
    if (screen === 'results') { if (e.code === 'Escape') $('toSet').click(); else if (e.code === 'KeyR' && !$('again').hidden) $('again').click(); }
  });
  addEventListener('blur', () => { if (run && !run.live && screen === 'play' && !DEBUG) pause(); });
  life(() => {
    if (run?.live) { link.leave(); run.away = true; input.clear(); sound.stop(); run.audio = false; run.base = run.t; run.wall = performance.now(); }
    else if (run && screen === 'play') pause();
  }, () => {
    last = performance.now();
    if (run?.live && run.away && ens) { run.away = false; if (!run.banked) { run.e.skipTo(ens.t + 0.5); startClock(run, ens.t); } link.attach(ens); }
  });

  // ------------------------------------------------------------ go
  applyPrefs(); useLayout(false);
  body.dataset.net = 'off'; body.dataset.mode = 'solo';
  try { await Promise.race([Promise.all([document.fonts.load('italic 800 20px "Barlow Condensed"'), document.fonts.load('italic 900 20px "Playfair Display"')]), new Promise(f => setTimeout(f, 1200))]); } catch { /* fallback fonts */ }
  toTitle();
  requestAnimationFrame(t => { last = t; frame(t); });

  if (DEBUG) window.bow = { view, input, sound, prefs, link, Engine, Bot, get run() { return run; }, get ens() { return ens; }, get screen() { return screen; },
    auto(skill = 1) { if (run) run.bot = new Bot(run.e, { skill, io: run.e }); return !!run; },
    seek(t) { const r = run; r.e.skipTo(t); if (r.bot) { r.bot.i = r.e.next; r.bot.q = []; } startClock(r, t); },
    startSolo, startLive, publish, get rec() { return rec(); } };

  const boards = {}; SONGS.forEach((s, i) => LEVELS.forEach((L, l) => { boards[boardId(i, l)] = `${s.title} · ${L.name}`; }));
  progress.mount?.({ hosts: [$('boardHost'), $('boardHost2')], boards, describe: R.describe,
    apply: () => { paintRank(); if (screen === 'setlist') paintSet(); },
    ready: client => link.setClient(client) });
  setTimeout(() => { if (!link.client && !$('labs-open')) link.unavailable(); }, 5000);
  new MutationObserver(() => { if (document.querySelector('.labs-offline')) link.unavailable(); }).observe($('title'), { childList: true, subtree: true });
}
