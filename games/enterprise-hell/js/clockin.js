// Entry point: screens, input, the frame loop, saving and settings.
import { T } from './tuning.js';
import { DEPTS, STARTS, EVENTS, RANKS } from './content.js';
import { World, dur, dayName, WEEK, clamp } from './sim.js';
import { View, playerLook } from './view.js';
import { UI, $, esc, fmt, icon, portrait, STANCES } from './ui.js';
import { STATIONS, STATION, LIFT_X, FH, floorY } from './building.js';
import { PLAYER } from './people.js';
import { Bot } from './bot.js';
import { Session } from './live.js';
import { react, musicFor, coach } from './game.js';
import { blank, validRecord, bank, describe, checkRun } from './records.js';
import { O } from './office.js';

const params = new URLSearchParams(location.search);
const view = new View($('view'));
const fontsReady = Promise.race([Promise.all(['20px "Bowlby One"', '800 16px Figtree', '700 16px Figtree', '700 16px "Courier Prime"'].map(f => document.fonts.load(f))).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

if (params.has('trailer')) {
  fontsReady.then(() => import('./trailer.js')).then(m => m.boot(view));
} else fontsReady.then(boot);

const KEYS = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', act: 'KeyE', dash: 'ShiftLeft', go: 'KeyG', coffee: 'KeyQ', leave: 'KeyX', cal: 'KeyC', time: 'KeyT', people: 'KeyP', office: 'KeyO', map: 'Tab', wait: 'KeyZ' };
const ALT = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'act', Enter: 'act', ShiftRight: 'dash', KeyF: 'dash' };
const NAMES = { left: 'Walk left', right: 'Walk right', up: 'Up a floor', down: 'Down a floor', act: 'Interact', dash: 'Power walk', go: 'Go to goal', coffee: 'Drink coffee', leave: 'Leave desk / meeting', cal: 'Calendar', time: 'Timeline', people: 'People', office: 'Shared office', map: 'Map', wait: 'Wait 15 minutes' };
const keyName = code => ({ ShiftLeft: 'Shift', ShiftRight: 'Shift', Space: 'Space', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Bksp' }[code] ?? code.replace(/^Key|^Digit|^Numpad/, ''));

async function boot() {
  const { createProgress, lifecycle, read, storage } = await import('../../progress.js');
  const { Sound } = await import('./audio.js');
  const quick = params.has('quick');
  const RUN = 'enterprise-hell.run-v1', PREFS = 'enterprise-hell.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { music: 0.6, sfx: 0.8, muted: false, shake: calm ? 0 : 0.7, flash: calm ? 0.3 : 0.8, motion: calm ? 0 : 1, text: 1, hints: true, captions: false, vibrate: true, autoHit: false, assist: 1, relaxed: false, online: true, keys: {}, seen: {}, ...(quick ? {} : read(PREFS) ?? {}) };
  prefs.keys = { ...KEYS, ...prefs.keys }; prefs.seen ??= {};
  const savePrefs = () => { if (!quick) storage.set(PREFS, JSON.stringify(prefs)); };
  const sound = new Sound(prefs);
  const session = new Session();
  const G = window.eh = { prefs, session, view, T, touch: matchMedia('(pointer: coarse)').matches, keyName: a => keyName(prefs.keys[a]), screen: '', w: null, bot: null };
  const ui = G.ui = new UI(G);
  const body = document.body;
  let record = blank(), attract = null, last = performance.now(), acc = 0, saveT = 0, held = [], touchHeld = new Map(), binding = null, pick = { start: prefs.lastStart ?? 0, dept: prefs.lastDept ?? 0, look: prefs.lastLook ?? 0 }, runSave = null, ended = false, idleT = 0;

  const progress = quick ? { data: blank(), mount(o) { import('/sdk/labs.js').then(({ createLabs }) => o.ready(createLabs({ game: 'enterprise-hell' }))).catch(() => {}); const b = document.createElement('i'); b.id = 'labs-open'; b.hidden = true; body.append(b); }, start() {}, finish(sc, d) { if (d) record = d; }, menu() {}, hold() {} }
    : createProgress('enterprise-hell', { initial: blank(), valid: validRecord, legacy: () => null });
  record = progress.data;

  // ---------- layout ----------
  function applyPrefs() {
    Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, text: prefs.text, hints: prefs.hints });
    document.documentElement.style.setProperty('--ts', prefs.text);
    body.classList.toggle('calm', !prefs.motion);
    view.keyLabel = G.touch ? 'USE' : G.keyName('act'); view.upLabel = G.keyName('up'); view.downLabel = G.keyName('down'); view.touch = G.touch;
    for (const k of document.querySelectorAll('#hud kbd[data-k]')) k.textContent = G.keyName(k.dataset.k);
    if (G.w) Object.assign(G.w.opts, { autoHit: prefs.autoHit, assist: prefs.assist, relaxed: prefs.relaxed });
    if (G.w && (prefs.assist < 1 || prefs.relaxed)) G.w.s.assisted = true;
    sound.mix();
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    const mobile = w < 760 || h < 500;
    body.classList.toggle('compact', mobile); body.classList.toggle('portrait', h > w);
    view.inset = G.screen === 'play' ? (mobile ? (h > w ? { l: 0, r: 0, t: 250, b: 120 } : { l: 150, r: 0, t: 50, b: 20 }) : { l: Math.min(300, w * 0.22), r: 0, t: 70, b: 40 }) : { l: 0, r: 0, t: 0, b: 0 };
    const dpr = Math.min(devicePixelRatio || 1, mobile ? 2 : 1.75, Math.sqrt(3.2e6 / (w * h))) * (G.quality ?? 1);
    view.resize(w, h, Math.max(0.75, dpr));
  }
  addEventListener('resize', resize);
  function setTouch(on) { if (G.touch === on && body.classList.contains('touch') === on) return; G.touch = on; body.classList.toggle('touch', on); $('touch').hidden = !(on && G.screen === 'play'); applyPrefs(); }
  body.classList.toggle('touch', G.touch);

  function show(screen) {
    G.screen = screen; body.dataset.screen = screen;
    for (const id of ['title', 'setup', 'card']) $(id).hidden = !(id === screen || (id === 'card' && ['night', 'over', 'intro'].includes(screen)));
    $('hud').hidden = screen !== 'play'; $('touch').hidden = !(G.touch && screen === 'play');
    if (document.activeElement?.closest?.('[hidden]')) document.activeElement.blur();
    if (screen !== 'play') { $('modal').hidden = true; ui.dlgRef = undefined; clearInput(); body.dataset.dialog = ''; }
    resize();
  }

  // ---------- title & attract mode ----------
  function startAttract() {
    const w = new World({ seed: 20 + Math.floor(Math.random() * 50), dept: Math.floor(Math.random() * 5), start: 1 });
    w.noAmbush = true; const bot = new Bot(w); bot.think = 0.6;
    for (let i = 0; i < 60 * 20; i++) { bot.update(1 / 60); w.step(1 / 60); } w.events.length = 0;
    attract = { w, bot, t: 0 }; view.bind(w); view.opts.hud = false;
  }
  function toTitle() {
    session.halt(); G.w = null; G.bot = null; ui.closePanel(); ui.w = null; progress.menu();
    runSave = quick ? runSave : checkRun(read(RUN));
    $('continue').hidden = !runSave; $('play').classList.toggle('primary', !runSave);
    $('play').textContent = runSave ? 'New career' : 'Start your career';
    if (runSave) $('continue').innerHTML = `Continue <small>${esc(DEPTS[runSave.dept].titles[runSave.rank])} · Day ${runSave.day + 1}</small>`;
    showRecord();
    for (const k of ['day', 'rank', 'score', 'mode', 'tasks', 'net', 'peers', 'dialog', 'panel', 'floor', 'x', 'shipped', 'promos', 'clock', 'energy', 'standing']) delete body.dataset[k];
    if (!attract || view.w !== attract.w) startAttract();
    view.camOverride = null; show('title'); sound.music('title');
  }
  function showRecord() { $('record').innerHTML = record.runs ? `${icon('star')} ${esc(describe(record))}` : ''; }

  // ---------- setup ----------
  function openSetup() { show('setup'); renderSetup(); }
  function renderSetup() {
    $('starts').innerHTML = STARTS.map((s, i) => `<button class="pick ${i === pick.start ? 'on' : ''}" data-start="${i}" aria-pressed="${i === pick.start}"><div class="ph"><span class="rk">${esc(RANKS[s.rank])}</span><span class="rungs">${RANKS.map((_, k) => `<i class="${k <= s.rank ? 'on' : ''}"></i>`).join('')}</span></div><b>${esc(s.name)}</b><p>${esc(s.blurb)}</p><ul>${s.pros.map(p => `<li class="pro">${esc(p)}</li>`).join('')}${s.cons.map(p => `<li class="con">${esc(p)}</li>`).join('')}</ul></button>`).join('');
    $('depts').innerHTML = DEPTS.map((d, i) => `<button class="pick dept ${i === pick.dept ? 'on' : ''}" style="--c:${d.color};--d:${d.dark}" data-dept="${i}" aria-pressed="${i === pick.dept}"><div class="ph"><span class="dic">${icon(d.icon)}</span>${record.crowns & (1 << i) ? `<span class="crown" title="Reached the C-suite">${icon('star')}</span>` : ''}</div><b>${esc(d.name)}</b><p>${esc(d.blurb)}</p><p class="perk"><strong>${esc(d.perkName)}.</strong> ${esc(d.perk)}</p></button>`).join('');
    if (!$('looks').children.length) $('looks').innerHTML = PLAYER.map((_, i) => `<button data-look="${i}" aria-label="Look ${i + 1}"><canvas width="96" height="96"></canvas></button>`).join('');
    [...$('looks').children].forEach((b, i) => { b.setAttribute('aria-pressed', i === pick.look); b.classList.toggle('on', i === pick.look); portrait(b.firstChild, playerLook({ look: i, rank: STARTS[pick.start].rank, start: pick.start }), { bg: i === pick.look ? '#ffcf3f' : '#e9e1d3' }); });
    const S = STARTS[pick.start], D = DEPTS[pick.dept];
    $('summary').innerHTML = `<b>${esc(D.titles[S.rank])}</b><small>${5 - S.rank} promotion${5 - S.rank > 1 ? 's' : ''} to ${esc(D.titles[5])} · ${esc(S.spawn)}</small>`;
  }
  $('onlineChk').checked = prefs.online;

  // ---------- run lifecycle ----------
  function begin(w, fresh) {
    G.w = w; w.holdNotices = !quick; G.bot = null; ended = false; attract = null; idleT = 0;
    view.bind(w); view.opts.hud = true; view.camOverride = null; ui.bind(w);
    applyPrefs();
    progress.start('career-v1');
    if (w.s.online === undefined) w.s.online = true;
    session.start(w, w.s.online && !params.has('offline'));
    if (fresh) { w.events.length = 0; intro(); }
    else if (w.s.phase === 'night') night(); else { show('play'); ui.refresh(); const g = w.focusGoal(); ui.banner('Welcome back', dayName(w.s.day), g?.text ?? ''); }
  }
  function newRun() {
    prefs.lastStart = pick.start; prefs.lastDept = pick.dept; prefs.lastLook = pick.look; prefs.online = $('onlineChk').checked; savePrefs();
    const seed = Number(params.get('seed')) || (Date.now() % 1e9);
    const w = new World({ seed, ...pick, quick, opts: { relaxed: prefs.relaxed } }); w.s.online = prefs.online;
    begin(w, true);
  }
  function persist() {
    const w = G.w; if (!w || w.s.phase === 'over') return;
    const s = w.save();
    // transient activity is folded back into a safe standing state
    for (const m of s.cal) if (m.state === 'in') m.state = m.att >= (m.b - m.a) * T.meetAttendShare ? 'done' : 'left';
    for (const n of s.npcs) { n.amb = false; n.hold = 0; if (n.lift > 0) { n.f = n.liftTo; n.lift = 0; } }
    if (s.vendor) s.vendor.hold = false;
    s.p.f = clamp(Math.round(s.p.f), 0, 6);
    if (quick) runSave = s; else storage.set(RUN, JSON.stringify(s));
  }
  function card(html, foot, cls = '') { $('cardBody').className = `paper scroll ${cls}`; $('cardBody').innerHTML = html; $('cardBody').scrollTop = 0; const host = $('labsHost2'), extra = $('labs-results') ?? $('endHost').querySelector('.labs-offline') ?? document.querySelector('#cardFoot .labs-open, #cardFoot .labs-offline'); $('endHost').append(host); if (extra) host.after(extra); $('cardFoot').innerHTML = foot; }
  function intro() {
    const w = G.w, s = w.s, S = STARTS[s.start], b = w.boss(), t = s.tasks[0];
    show('intro');
    card(`<div class="memo-h"><span>MAMMOTH GLOBAL · INTERNAL MEMO</span><span>Day 1 of ${T.days}</span></div>
      <h2>Welcome aboard${s.start === 2 ? '. Again' : s.start === 4 ? ', kiddo' : ''}.</h2>
      <div class="memo-who"><canvas id="introFace" width="128" height="128"></canvas><div><small>Your new badge</small><b>${esc(w.title())}</b><span>${esc(DEPTS[s.dept].name)} · reports to ${esc(b.first)} ${esc(b.last)}</span></div></div>
      <p>${esc(S.spawn)} The annual review is in ${T.days} working days. Your mission, should the calendar allow: <b>become ${esc(w.D.titles[5])}</b>.</p>
      <div class="three"><div>${icon('bolt')}<b>Impact</b><span>Ship projects despite the docs and the silos.</span></div><div>${icon('eye')}<b>Visibility</b><span>Be seen. Mostly this means meetings.</span></div><div>${icon('heart')}<b>Backers</b><span>Make friends before they’re restructured.</span></div></div>
      <p class="first">${icon('stack')}<span>First up: <b>${esc(t.title)}</b>. ${dur(w.booked())} of today is already meetings.</span></p>`,
      `<button class="btn primary" id="clockIn">Clock in</button>`, 'memo');
    portrait($('introFace'), playerLook(s), { bg: '#ffcf3f' });
  }
  function night() {
    const w = G.w, s = w.s, d = s.today, nx = EVENTS[s.timeline[s.day + 1]], q = w.req();
    persist(); show('night'); ui.closePanel();
    const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    const news = s.news.filter(n => n.day === s.day && ['hire', 'fire', 'bad', 'good'].includes(n.tone)).slice(0, 5);
    const quip = d.shipped >= 2 ? 'A suspiciously productive day. Expect more work.' : d.cancelled ? 'Your project is in a better place now. The cloud.' : d.missed >= 2 ? 'Several organisers wrote “???” next to your name.' : d.shipped ? 'You moved the needle. Nobody is sure which one.' : 'You attended, aligned and absorbed. Tomorrow, perhaps, output.';
    card(`<div class="memo-h"><span>END OF DAY ${s.day + 1}</span><span>${esc(dayName(s.day))}</span></div><h2>${d.shipped >= 2 ? 'Crushed it.' : d.cancelled && !d.shipped ? 'Well, that happened.' : 'Clocking out.'}</h2><p class="quip">${quip}</p>
      <div class="stats">${stat('+' + Math.round(d.impact), 'Impact')}${stat('+' + Math.round(d.vis), 'Visibility')}${stat(d.shipped, 'Shipped')}${stat(`${d.attended}/${d.attended + d.missed}`, 'Meetings')}${stat('$' + fmt(d.pay), 'Earned')}${stat('+' + fmt(d.score), 'Score')}</div>
      ${q ? `<div class="nextrank"><b>${esc(w.title())}</b> ${icon('right')} <b>${esc(w.D.titles[s.rank + 1])}</b><span>${w.canPromote() ? 'You’re eligible. Ask first thing tomorrow!' : esc(w.missingText())}</span></div>` : ''}
      ${d.notes.map(n => `<p class="warnline">${icon('warn')}${esc(n)}</p>`).join('')}
      ${news.length ? `<ul class="plain news">${news.map(n => `<li class="${n.tone}">${esc(n.text)}</li>`).join('')}</ul>` : ''}
      <div class="tomorrow">${icon(nx.icon)}<div><small>Tomorrow · ${WEEK[(s.day + 1) % 5]}</small><b>${esc(nx.name)}</b><p>${esc(nx.desc)}</p></div></div>`,
      `<button class="btn" id="nightQuit">Save & quit</button><button class="btn primary" id="nextDay">Start day ${s.day + 2}</button>`, 'nightc');
  }
  function over() {
    const w = G.w, s = w.s, r = s.result; if (ended) return; ended = true;
    const ranked = !s.assisted, score = Math.min(O.maxScore, r.score);
    const best = score > record.best && ranked;
    record = bank(quick ? record : progress.data, s, ranked);
    progress.finish(ranked ? score : null, record);
    runSave = null; if (!quick) storage.set(RUN, '');
    session.halt(); ui.closePanel(); show('over');
    const S = s.stats, stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    card(`<div class="memo-h"><span>${r.how === 'won' ? 'PRESS RELEASE' : r.how === 'fired' ? 'NOTICE OF TERMINATION' : 'ANNUAL REVIEW'}</span><span>Day ${r.day + 1}</span></div>
      <h2>${r.how === 'won' ? 'You made the C-suite!' : r.how === 'fired' ? 'You’ve been let go.' : r.promos ? 'Onward and upward.' : 'Meets some expectations.'}</h2>
      <div class="memo-who"><canvas id="endFace" width="128" height="128"></canvas><div><small>${esc(STARTS[s.start].name)} · ${r.promos} promotion${r.promos === 1 ? '' : 's'}</small><b>${esc(r.title)}</b><span class="rungs big">${RANKS.map((_, i) => `<i class="${i <= r.rank ? 'on' : ''}"></i>`).join('')}</span></div><div class="final"><small>${best ? 'New best!' : 'Career score'}</small><b id="finalScore" data-v="${score}">${fmt(score)}</b>${ranked ? '' : '<small>Assisted run, unranked</small>'}</div></div>
      <p class="quip">${esc(r.epitaph)}</p>
      <div class="stats six">${stat(S.shipped, 'Shipped')}${stat(S.cancelled, 'Killed by SaaS')}${stat(S.blocked, 'Vendors foiled')}${stat(dur(S.meetMin), 'In meetings')}${stat(S.wrong, 'Wrong docs')}${stat(S.coffees, 'Coffees')}${stat(S.favors, 'Favors done')}${stat(S.fired, 'Colleagues lost')}${stat('$' + fmt(S.earned), 'Salary earned')}</div>
      <ol class="story">${s.history.map(h => `<li><small>Day ${h.day + 1}</small>${esc(h.text)}</li>`).join('')}</ol>`,
      `<button class="btn" id="toTitle">Title</button><span id="slot2"></span><button class="btn primary" id="again">New career</button>`, `endc ${r.how}`);
    const host = $('labsHost2'), extra = host.nextElementSibling; $('slot2').replaceWith(host); if (extra) host.after(extra);
    portrait($('endFace'), playerLook(s), { bg: r.how === 'fired' ? '#c9c2d0' : '#ffcf3f', mood: r.how === 'fired' ? 'sad' : r.how === 'won' ? 'cheer' : 'happy' });
  }

  // ---------- input ----------
  const actionFor = code => { for (const a in prefs.keys) if (prefs.keys[a] === code) return a; return ALT[code]; };
  function clearInput() { held = []; touchHeld.clear(); if (G.w) { G.w.input.x = 0; G.w.holdY = 0; } for (const b of document.querySelectorAll('.tb.on')) b.classList.remove('on'); }
  function syncHeld() {
    const w = G.w; if (!w) return;
    const all = [...held, ...touchHeld.values()];
    const hs = [...held.filter(a => a === 'left' || a === 'right'), ...[...touchHeld.values()].filter(a => a === 'left' || a === 'right')];
    const h = hs[hs.length - 1]; w.input.x = h === 'left' ? -1 : h === 'right' ? 1 : 0; // newest direction wins
    w.holdY = all.includes('up') ? 1 : all.includes('down') ? -1 : 0;
  }
  const playing = () => G.screen === 'play' && G.w && !ui.panel;
  function doAct(a) {
    const w = G.w; idleT = 0;
    switch (a) {
      case 'left': case 'right': break;
      case 'act': case 'dash': case 'up': case 'down': case 'coffee': if (a !== 'act') w.track = 0; w.press(a); break;
      case 'go': goGoal(); break;
      case 'leave': if (w.mode !== 'walk') w.stopMode(); break;
      case 'wait': w.wait(15); break;
      case 'map': toggleMap(); break;
      case 'cal': case 'time': case 'people': case 'office': openPanel(a); break;
    }
    afterInput();
  }
  function goGoal(g = G.w.focusGoal()) {
    const w = G.w; if (!g) return; if (w.mode === 'meet') return;
    if (g.wait && g.st) {
      const n = w.openNeeds().filter(q => q.n.ticket).sort((a, b) => a.n.ticket - b.n.ticket)[0];
      if (n) { const left = Math.ceil(n.n.ticket - w.abs) + 1; w.now({ kind: 'talk', title: `Ticket #${n.n.ticketNo}`, sub: 'In progress, allegedly', body: `Your access request is “${['In triage', 'Pending stakeholder alignment', 'With the review board', 'Awaiting a second pair of eyes'][n.n.ticketNo % 4]}”. Expected ${w.when(n.n.ticket)}.`, options: [
        w.s.tasks.length < w.maxTasks && { label: 'Start another project meanwhile', hot: true, fn: () => w.walkTo(w.desk.f, w.desk.x, { kind: 'more', x: w.desk.x }) },
        { label: 'Go back and try another way in', fn: () => w.pursue({ ...g, wait: false }) },
        left < T.dayMin - w.s.t && { label: `Wait ${dur(left)} for it`, fn: () => { w.stopMode(); w.wait(left); } },
        { label: 'Find someone to befriend', fn: () => w.ev('open', { panel: 'people' }) },
        { label: 'Close', back: true }] }); return; }
      w.pursue({ ...g, wait: false }); return;
    } if (g.kind === 'room' && g.wait) { w.walkTo(g.f, g.x); return; } if (w.mode === 'work' && g.kind === 'desk') return; w.pursue(g); }
  function toggleMap(on = !view.overview) { view.overview = on; body.classList.toggle('overview', on); $('mapBtn').classList.toggle('on', on); }
  function openPanel(k, arg) { clearInput(); toggleMap(false); ui.openPanel(k, arg); sound.play('open', 0.5); publish(); }
  function closePanel() {
    const was = ui.panel; binding = null; ui.closePanel(); sound.play('back', 0.5);
    if (G.paused && was !== 'pause') { ui.openPanel('pause'); publish(); return; }
    if (G.paused) { G.paused = false; session.resume(); }
    last = performance.now(); publish(); }
  function pause() { if (G.screen !== 'play' || G.paused || G.ending) return; G.paused = true; persist(); session.pause(); savePrefs(); openPanel('pause'); }
  function afterInput() { pump(); ui.dialog(); ui.slow = 0; publish(); }

  addEventListener('keydown', e => {
    if (e.target.closest?.('input, textarea, select') && e.code !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    if (binding) { e.preventDefault(); if (e.code !== 'Escape') { const other = Object.keys(prefs.keys).find(k => prefs.keys[k] === e.code && k !== binding); if (other) prefs.keys[other] = prefs.keys[binding]; prefs.keys[binding] = e.code; savePrefs(); applyPrefs(); } binding = null; ui.renderPanel(); return; }
    setTouch(false);
    const a = actionFor(e.code), w = G.w;
    if (ui.panel) {
      if (e.code === 'Escape' || (a === ui.panel)) { e.preventDefault(); closePanel(); }
      else if (['cal', 'time', 'people', 'office'].includes(a) && ['cal', 'time', 'people', 'office'].includes(ui.panel)) { e.preventDefault(); ui.openPanel(a); publish(); }
      return;
    }
    if (G.screen !== 'play') { if ((e.code === 'Enter' || e.code === 'Space') && (!e.target.closest?.('button') || e.target.closest('[hidden]')) && ['intro', 'night'].includes(G.screen)) { e.preventDefault(); $('cardFoot').querySelector('.primary')?.click(); } else if (e.code === 'Escape' && G.screen === 'setup') toTitle(); return; }
    if (w.dialog) {
      const d = w.dialog, n = /^(Digit|Numpad)(\d)$/.exec(e.code);
      if (n) { e.preventDefault(); choose(+n[2] - 1); }
      else if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); if (!w.closeDialog()) w.ev('refuse', { why: 'Pick one. There is no escape from this one.' }); else sound.play('back', 0.4); afterInput(); }
      else if (a === 'up' || a === 'down' || ((a === 'left' || a === 'right') && d.kind === 'promoted')) { e.preventDefault(); const k = a === 'up' || a === 'left' ? -1 : 1; ui.sel = (ui.sel + k + d.options.length) % d.options.length; ui.markSel(); ui.kb = true; }
      else if ((a === 'act' || e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); if (performance.now() - (ui.openedAt ?? 0) > 180) choose(ui.sel); }
      return;
    }
    if (e.code === 'Escape') { e.preventDefault(); if (view.overview) toggleMap(false); else pause(); return; }
    if (e.code === 'KeyM' && !a) { prefs.muted = !prefs.muted; sound.mix(); savePrefs(); ui.toast(prefs.muted ? 'Sound off' : 'Sound on', 'info', prefs.muted ? 'mute' : 'sound'); return; }
    const n = /^Digit([1-4])$/.exec(e.code);
    if (n && w.mode === 'meet') { w.setStance(STANCES[+n[1] - 1][0]); afterInput(); return; }
    if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (document.activeElement?.blur && document.activeElement !== body) document.activeElement.blur();
    if (e.repeat) return;
    if (['left', 'right', 'up', 'down'].includes(a)) { held = held.filter(h => h !== a); held.push(a); syncHeld(); if (view.overview) toggleMap(false); }
    doAct(a);
  });
  addEventListener('keyup', e => { const a = actionFor(e.code); if (a) { held = held.filter(h => h !== a); syncHeld(); } });
  addEventListener('blur', clearInput);
  function choose(i) { const w = G.w; if (!w?.dialog) return; clearInput(); w.choose(i); afterInput(); }

  // touch controls: each thumb tracked separately, sliding between directions allowed
  const touchEl = $('touch');
  const tbAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.tb');
  function press(id, b) {
    const a = b.dataset.t; touchHeld.set(id, a); b.classList.add('on'); syncHeld();
    doAct(a);
  }
  function release(id) { const a = touchHeld.get(id); touchHeld.delete(id); if (a && ![...touchHeld.values()].includes(a)) touchEl.querySelector(`[data-t="${a}"]`)?.classList.remove('on'); syncHeld(); }
  touchEl.addEventListener('pointerdown', e => { const b = e.target.closest('.tb'); if (!b || !playing() || G.w.dialog) return; e.preventDefault(); try { touchEl.setPointerCapture(e.pointerId); } catch { } press(e.pointerId, b); });
  touchEl.addEventListener('pointermove', e => { const cur = touchHeld.get(e.pointerId); if (!cur || !['left', 'right', 'up', 'down'].includes(cur)) return; const b = tbAt(e.clientX, e.clientY); if (b && b.dataset.t !== cur && b.closest('#pad')) { release(e.pointerId); press(e.pointerId, b); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) touchEl.addEventListener(t, e => release(e.pointerId));
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);

  // click / tap to go
  $('view').addEventListener('pointerdown', e => {
    if (!playing() || G.w.dialog || e.button > 0) return;
    const w = G.w, p = view.pick(e.clientX, e.clientY); idleT = 0;
    const wp = view.toWorld(e.clientX, e.clientY), pb = view.promptBox;
    if (pb && wp.x > pb.x && wp.x < pb.x + pb.w && wp.y > pb.y && wp.y < pb.y + pb.h) { w.press('act'); afterInput(); return; }
    if (view.edge && Math.hypot(view.edge.x - e.clientX, view.edge.y - e.clientY) < 34) { goGoal(); afterInput(); return; }
    if (!p) { if (view.overview) toggleMap(false); return; }
    if (w.mode === 'meet') { ui.toast('You’re in a meeting. Use “Slip out” to leave.', 'no', 'cal'); return; }
    const wasMap = view.overview; toggleMap(false);
    const R = (G.touch ? 60 : 42) * (wasMap ? 2 : 1);
    if (w.mode !== 'walk') w.stopMode();
    const near = (list, fx = o => o.x) => list.filter(o => Math.abs(fx(o) - p.x) < R).sort((a, b) => Math.abs(fx(a) - p.x) - Math.abs(fx(b) - p.x))[0];
    const v = w.vendorPos(), inc = w.ext?.incident;
    let ok;
    if (!wasMap && v && v.f === p.f && Math.abs(v.x - p.x) < R) ok = w.pursue({ ...v, kind: 'vendor' });
    else if (inc && inc.f === p.f && Math.abs(inc.x - p.x) < 70) ok = w.pursue({ f: inc.f, x: inc.x - 50, kind: 'incident' });
    else {
      const people = w.s.npcs.filter(n => n.f === p.f && !n.hidden && !n.lift && !n.said && (n.out || !['meet', 'hall'].includes(n.act)));
      const n = !wasMap && p.y > 90 && near(people), q = !wasMap && p.y > 90 && near(w.peers.filter(q => q.f === p.f));
      const dk = w.desk, b = w.boss(), [bf, bx] = w.post(b);
      const m = w.s.cal.find(m => m.f === p.f && (m.state === 'due' || m.state === 'left') && w.s.t >= m.a - 10 && w.s.t < m.b);
      const room = STATION[`room${p.f}`];
      const st = near(STATIONS.filter(s => s.f === p.f && s.kind !== 'room' && s.kind !== 'ceo').map(s => s.kind === 'silo' ? [{ ...s }, { ...s, x: s.x + 50, ox: s.x }] : [s]).flat());
      if (m && Math.abs(room.x - p.x) < 170 && !(n && w.urgentFor(n))) ok = w.walkTo(p.f, room.x, { kind: 'room', x: room.x });
      else if (n) ok = w.pursue({ npc: n.id });
      else if (q) ok = w.walkTo(q.f, q.x, { kind: 'peer', id: q.id, x: q.x });
      else if (dk.f === p.f && Math.abs(dk.x + 20 - p.x) < 65) ok = w.pursue({ ...dk, kind: 'desk' });
      else if (bf === p.f && Math.abs(bx + 20 - p.x) < 65) ok = w.pursue({ f: bf, x: bx, kind: 'drop' });
      else if (st) { const x = st.ox ?? st.x; ok = w.walkTo(st.f, st.kind === 'silo' ? x - 40 : x, { kind: st.kind, id: st.id, x }); }
      else if (Math.abs(p.x - LIFT_X) < 55 && p.f === w.s.p.f && !wasMap) ok = w.walkTo(p.f, LIFT_X, { kind: 'lift', x: LIFT_X });
      else ok = w.walkTo(p.f, p.x);
    }
    if (ok) { sound.play('tick', 0.6); view.burst(p.x, floorY(p.f) + 252, 6, { v: 120, g: 200, col: '#fff', size: 4, life: 0.35, spread: 1.4 }); }
    afterInput();
  });
  $('view').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !playing()) return; const p = view.pick(e.clientX, e.clientY); const n = p && p.y > 100 && G.w.s.npcs.find(n => n.f === p.f && !n.hidden && Math.abs(n.x - p.x) < 30); view.hover = n ? n.id : 0; $('view').style.cursor = n ? 'pointer' : ''; });

  // gamepad
  let padPrev = [];
  function pollPad() {
    const gp = navigator.getGamepads?.()[0]; if (!gp || !G.w) return;
    const b = i => !!gp.buttons[i]?.pressed, ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    const now = { left: b(14) || ax < -0.4, right: b(15) || ax > 0.4, up: b(12) || ay < -0.6, down: b(13) || ay > 0.6, act: b(0), dash: b(1) || b(7), go: b(3), coffee: b(2), start: b(9), leave: b(1), map: b(8) };
    const edge = k => now[k] && !padPrev[k]; const w = G.w;
    if (edge('start')) G.paused ? closePanel() : pause();
    else if (G.paused && edge('act')) closePanel();
    else if (playing()) {
      if (w.dialog) { const n = w.dialog.options.length; if (edge('up') || edge('down')) { ui.sel = (ui.sel + (edge('up') ? -1 : 1) + n) % n; ui.markSel(); } if (edge('act')) choose(ui.sel); else if (edge('leave')) { w.closeDialog(); afterInput(); } }
      else {
        const dir = now.left ? 'left' : now.right ? 'right' : null;
        if (dir !== G.padDir) { held = held.filter(h => h !== G.padDir); if (dir) held.push(dir); G.padDir = dir; syncHeld(); }
        for (const k of ['up', 'down', 'act', 'go', 'coffee', 'map']) if (edge(k)) doAct(k);
        if (edge('dash')) doAct(w.mode === 'walk' ? 'dash' : 'leave');
      }
    } else if (edge('act') && ['intro', 'night'].includes(G.screen)) $('cardFoot').querySelector('.primary')?.click();
    padPrev = now;
  }

  // ---------- buttons ----------
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || t.closest('#labs-panel') || t.classList.contains('labs-open')) return;
    const w = G.w;
    if (t.dataset.i != null && t.closest('#dlg')) return choose(+t.dataset.i);
    if (!t.closest('#dock')) sound.play('ui', 0.5);
    switch (t.id) {
      case 'play': return openSetup();
      case 'continue': { try { const w2 = new World({ save: runSave, quick }); w2.focusGoal(); begin(w2, false); } catch (err) { console.warn(err); runSave = null; storage.set(RUN, ''); G.w = null; toTitle(); } return; }
      case 'howBtn': return openPanel('help');
      case 'setBtn': return openPanel('settings');
      case 'setupBack': return toTitle();
      case 'begin': return newRun();
      case 'clockIn': show('play'); w.ev('day', { day: 0, event: w.event }); persist(); afterInput(); return;
      case 'nextDay': w.nextDay(); show('play'); view.snap = true; persist(); afterInput(); return;
      case 'nightQuit': persist(); return toTitle();
      case 'again': toTitle(); return openSetup();
      case 'toTitle': return toTitle();
      case 'pauseBtn': return pause();
      case 'mapBtn': return toggleMap();
      case 'sheetClose': return closePanel();
      case 'goal': goGoal(); return afterInput();
      case 'clockBtn': return openPanel('cal');
      case 'cupBtn': w.drink(); return afterInput();
      case 'skipHints': prefs.hints = false; savePrefs(); applyPrefs(); ui.hint(null); return;
      case 'resetKeys': prefs.keys = { ...KEYS }; savePrefs(); applyPrefs(); return ui.renderPanel();
    }
    if (t.dataset.start) { pick.start = +t.dataset.start; return renderSetup(); }
    if (t.dataset.dept) { pick.dept = +t.dataset.dept; return renderSetup(); }
    if (t.dataset.look) { pick.look = +t.dataset.look; return renderSetup(); }
    if (t.dataset.panel) return openPanel(t.dataset.panel);
    if (t.dataset.tab) { ui.openPanel(t.dataset.tab); return publish(); }
    if (t.dataset.bind) { binding = t.dataset.bind; return ui.renderPanel(); }
    const k = t.dataset.do, id = +t.dataset.id; if (!k || !w) return;
    const leavePanel = () => { if (ui.panel) { ui.closePanel(); } };
    const crew = session.crew;
    switch (k) {
      case 'go': goGoal(); break;
      case 'hit': if (e.detail === 0) w.press('act'); break; // pointer presses fire on pointerdown
      case 'leave': w.stopMode(); break;
      case 'stance': w.setStance(t.dataset.id); break;
      case 'task': if (w.mode === 'meet') break; w.focus = id; w.track = 0; if (w.task(id)) goGoal(w.goal(w.task(id))); break;
      case 'favor': { w.focus = 'favor'; const n = w.s.npcs.find(n => n.favor?.taken); if (n) w.pursue(w.favorGoal(n)); break; }
      case 'more': if (w.mode !== 'meet') { const d = w.desk; w.walkTo(d.f, d.x, { kind: 'more', x: d.x }); } break;
      case 'vendor': if (w.s.vendor) { if (w.mode === 'meet') w.stopMode(); w.s.vendor.ignored = false; w.pursue({ ...w.vendorPos(), kind: 'vendor' }); } break;
      case 'meet': case 'gomeet': { leavePanel(); const m = k === 'meet' ? w.soonMeeting(30) : w.s.cal.find(m => m.id === id); if (m && w.mode !== 'meet') { const r = STATION[`room${m.f}`]; w.walkTo(m.f, r.x, { kind: 'room', x: r.x }); } break; }
      case 'inc': { leavePanel(); const i = crew?.incident; if (i && w.mode !== 'meet') w.pursue({ f: i.f, x: i.x - 50, kind: 'incident' }); break; }
      case 'give': leavePanel(); if (crew && (w.mode !== 'meet' || crew.canGive(id))) crew.give(id); break;
      case 'visit': { leavePanel(); const p = crew?.peers.get(id); if (p && w.mode !== 'meet') w.walkTo(p.f, p.x, { kind: 'peer', id, x: p.x }); break; }
      case 'kudos': crew?.kudos(id); setTimeout(() => ui.panel === 'office' && ui.renderPanel(), 300); break;
      case 'emote': leavePanel(); crew?.emote(id); break;
      case 'decline': w.decline(id); ui.renderPanel(); break;
      case 'wait': leavePanel(); w.wait(id); break;
      case 'person': ui.parg = ui.parg === id ? 0 : id; ui.renderPanel(); break;
      case 'find': leavePanel(); if (w.mode !== 'meet') { w.track = id; if (!w.pursue({ npc: id })) w.track = 0; } break;
      case 'resume': return closePanel();
      case 'help': case 'settings': ui.openPanel(k); break;
      case 'endday': G.paused = false; ui.closePanel(); session.resume(); w.endDay(); break;
      case 'quit': G.paused = false; persist(); savePrefs(); return toTitle();
    }
    afterInput();
  });
  // the timing bar and meeting prompt answer on press, not release
  $('dock').addEventListener('pointerdown', e => { const b = e.target.closest('[data-do="hit"]'); if (b && playing()) { e.preventDefault(); G.w.press('act'); afterInput(); } });

  // ---------- settings ----------
  G.settingsHTML = () => {
    const sl = (k, l, min = 0, max = 1, step = 0.1, f = v => `${Math.round(v * 100)}%`) => `<label class="set"><span>${l}</span><input type="range" data-set="${k}" min="${min}" max="${max}" step="${step}" value="${prefs[k]}"><output>${f(prefs[k])}</output></label>`;
    const ck = (k, l, h = '') => `<label class="set ck"><span>${l}${h ? `<small>${h}</small>` : ''}</span><input type="checkbox" data-set="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
    return `<div class="settings"><h4>Sound</h4>${ck('muted', 'Mute everything', 'Shortcut: M')}${sl('music', 'Music')}${sl('sfx', 'Effects')}${ck('captions', 'Sound captions', 'Describe important sounds on screen')}
      <h4>Comfort</h4>${sl('shake', 'Screen shake')}${sl('flash', 'Flashes')}${ck('motion', 'Camera and menu motion')}${ck('vibrate', 'Vibration')}${sl('text', 'Text size', 0.9, 1.3, 0.05)}${ck('hints', 'Guidance hints')}
      <h4>Assists</h4>${ck('autoHit', 'Automatic focus at your desk', 'Steady progress without timing presses')}${sl('assist', 'Clock speed', 0.5, 1, 0.1)}${ck('relaxed', 'Relaxed deadlines', 'Longer deadlines, fewer vendors, gentler penalties. Clock speed and relaxed runs are unranked.')}
      <h4>Keyboard</h4><div class="binds">${Object.keys(KEYS).map(k => `<button data-bind="${k}" class="${binding === k ? 'on' : ''}"><span>${NAMES[k]}</span><kbd>${binding === k ? 'Press a key…' : esc(keyName(prefs.keys[k]))}</kbd></button>`).join('')}</div><p class="fine">Arrow keys, Space and Enter always work too. Picking a key that’s in use swaps the two.</p><button class="btn small" id="resetKeys">Reset keys</button></div>`;
  };
  $('sheetBody').addEventListener('input', e => {
    const k = e.target.dataset.set; if (!k) return;
    prefs[k] = e.target.type === 'checkbox' ? (k === 'motion' ? +e.target.checked : e.target.checked) : +e.target.value;
    const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = `${Math.round(prefs[k] * 100)}%`;
    applyPrefs(); savePrefs();
  });

  // ---------- loop ----------
  function learn(e) {
    const S = prefs.seen;
    const mark = { read: 'read', join: 'joined', meetEnd: 'meet', shipped: 'shipped', promoted: 'promoted', dodged: 'dodged', page: 'page', vendorOut: 'vendor', cancelled: 'vendor' }[e.type];
    if (mark && !G.bot) S[mark] = 1;
    if (e.type === 'tier' && e.tier >= 2 && S.shipped) S.friend = 1;
    if (e.type === 'buzz' && S.shipped && !G.bot) S.vis = 1;
  }
  function pump() {
    const w = G.w; if (!w) return;
    const evs = w.events.splice(0);
    for (const e of evs) {
      learn(e); react(e, w, view, ui, sound, prefs);
      if (e.type === 'open') openPanel(e.panel, e.id);
      if (e.type === 'dialog') { ui.openedAt = performance.now(); clearInput(); toggleMap(false); }
    }
    if (w.s.phase === 'night' && G.screen === 'play') night();
    else if (w.s.phase === 'over' && G.screen === 'play' && !G.ending) {
      if (w.s.result.how === 'won' && !quick) { G.ending = true; ui.banner('Promoted to the C-suite', w.title(), 'The view is incredible. So is the parking.', 'gold', 3); $('modal').hidden = true; setTimeout(() => { G.ending = false; if (G.w === w) over(); publish(); }, 2800); }
      else over();
    }
  }
  function publish() {
    const w = G.w, d = body.dataset; d.panel = ui.panel ?? ''; d.best = record.best; d.runs = record.runs;
    d.screen = G.paused ? 'paused' : G.screen;
    if (!w) return; const s = w.s;
    Object.assign(d, { day: s.day + 1, rank: s.rank, score: s.score, mode: w.mode, tasks: s.tasks.length, net: session.status, peers: w.peers.length, dialog: w.dialog?.kind ?? '', floor: s.p.f, x: Math.round(s.p.x), shipped: s.stats.shipped, promos: s.promos, clock: Math.floor(s.t), energy: Math.round(s.p.energy), standing: Math.round(s.standing) });
  }
  G.auto = (on = true, speed = 1) => { G.bot = on ? new Bot(G.w, { skill: 0.9 }) : null; if (G.bot) G.bot.think = 0.05; else if (G.w) G.w.pilot = false; G.speed = speed; };
  const perf = { t: 0, n: 0 };
  let pubT = 0, hintT = 0, stepT = 0, keyT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(0.1, Math.max(0, raw)); last = now;
    // trade resolution for frame rate on slow devices
    if (raw < 0.25 && G.screen === 'play') { perf.t += raw; perf.n++; if (perf.t > 3) { if (perf.n / perf.t < 40 && view.dpr > 0.8) { G.quality = (G.quality ?? 1) * 0.8; resize(); } perf.t = perf.n = 0; } }
    pollPad();
    const w = G.w;
    if (w && G.screen === 'play') {
      if (!ui.panel) {
        if (view.stop > 0) view.stop -= dt;
        else {
          acc += dt * (G.speed ?? 1); let n = 0; const cap = T.maxCatchUpSteps * (G.speed ?? 1);
          while (acc >= T.stepSec && n++ < cap) {
            acc -= T.stepSec;
            if (G.bot && w.s.phase === 'play' && !(w.dialog && w.dialog.kind === G.holdFor)) G.bot.update(T.stepSec);
            w.step(T.stepSec); session.step(T.stepSec);
            if (w.events.length) pump();
            if (G.screen !== 'play' || ui.panel) break;
          }
          if (n >= cap) acc = 0;
        }
        if (w.input.x || w.auto) { if (w.s.stats.walked > 250) prefs.seen.moved = 1; }
        // footsteps and typing
        if (Math.abs(w.vx) > 100 && (stepT -= dt * Math.abs(w.vx)) < 0) { stepT = 120; sound.play('step', 0.25, { vary: 0.1 }); }
        if ((w.mode === 'work' || w.busy?.kind === 'type') && !w.dialog && (keyT -= dt) < 0) { keyT = 0.05 + Math.random() * 0.12; sound.play('key', 0.22, { vary: 0.1 }); }
      } else if (!G.paused) session.step(dt);
      if (G.w && G.screen === 'play') {
        if (!G.paused) view.update(dt);
        if (ui.dlgRef !== (w.dialog ?? null)) { ui.dialog(); publish(); }
        ui.frame(ui.panel ? 0 : dt);
        if ((hintT -= dt) <= 0) {
          hintT = 0.4; idleT = w.mode === 'walk' && !w.auto && !w.input.x && !w.dialog ? idleT + 0.4 : 0;
          let h = prefs.hints && !G.bot ? coach(w, a => `<kbd>${esc(G.keyName(a))}</kbd>`, G.touch, prefs.seen) : null;
          if (!h && prefs.hints && idleT > T.hintAfterSec) h = ['idle', `Not sure what’s next? ${G.touch ? 'Tap the goal' : `Press <kbd>${esc(G.keyName('go'))}</kbd>`} and your legs will take you there.`];
          view.footH = h && body.classList.contains('portrait') ? 70 : 0;
          ui.hint(h && `<span>${h[1]}</span><button id="skipHints" aria-label="Hide hints" title="Hide hints">${icon('x')}</button>`);
          if (G.touch) { const t = view.tgt; $('actLabel').textContent = w.mode === 'work' ? 'Focus' : w.mode === 'meet' ? 'Chime in' : t ? ({ npc: 'Talk', desk: 'Desk', silo: 'Access', room: 'Join', coffee: 'Pour', vendor: 'Stop', lift: 'Floors', kiosk: 'Read' }[t.kind] ?? 'Use') : 'Use'; touchEl.classList.toggle('ready', !!t); }
        }
        if ((saveT += dt) > 20) { saveT = 0; persist(); }
      }
      sound.music(musicFor(G.w));
    } else if (w) { view.update(dt); if (G.screen === 'night' || G.screen === 'intro') session.step(dt); sound.music(G.screen === 'intro' ? 'title' : musicFor(w)); }
    else if (attract) {
      const A = attract; A.t += dt; acc += dt; let n = 0;
      while (acc >= T.stepSec && n++ < 4) { acc -= T.stepSec; A.bot.update(T.stepSec); A.w.step(T.stepSec); for (const e of A.w.events) if (['speak', 'shipped', 'data', 'dash', 'cancelled', 'hit'].includes(e.type)) view.on(e); A.w.events.length = 0; }
      if (n >= 4) acc = 0;
      if (A.w.s.phase === 'over' || A.w.s.day > 3) startAttract();
      const wide = innerWidth > 900, z = Math.max(view.baseZoom() * 0.95, 0.6);
      view.camOverride = { z, dx: wide ? -(innerWidth * 0.2) / z : 0, k: 1.5, y: clamp(floorY(attract.w.pf) + FH * 0.45, 300, FH * 7 - 250) };
      view.update(dt);
    }
    view.edge = null;
    view.draw();
    if ((pubT -= dt) <= 0) { pubT = 0.1; publish(); if (ui.panel === 'office' && (G.offT = (G.offT ?? 0) + 0.1) > 1.5) { G.offT = 0; if (!$('sheetBody').matches(':active')) ui.renderPanel(); } }
  }

  lifecycle(() => { clearInput(); if (G.w) { persist(); if (G.screen === 'play' && !quick) pause(); else session.pause(); } savePrefs(); }, () => { last = performance.now(); acc = 0; if (G.w && !G.paused) session.resume(); });
  applyPrefs(); resize(); toTitle(); publish();
  progress.mount({ hosts: [$('labsHost'), $('labsHost2')], boards: { 'career-v1': 'Career score' }, describe, apply: d => { record = d; showRecord(); }, ready: client => session.setClient(client) });
  requestAnimationFrame(t => { last = t; frame(t); });
}
