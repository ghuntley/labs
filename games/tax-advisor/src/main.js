import * as S from './sim.js';
import { T, FX } from './tuning.js';
import { View, portrait, badge } from './view.js';
import { Office } from './office.js';
import { Sound } from './audio.js';
import { Live, records, decode, merge } from './live.js';
import { RULES, CLAIMS, SOURCES, TOPICS, sourceUrl } from './rules.js';
import { SHIFTS, CLIENTS, PERKS, VILLAINS } from './cast.js';
import { LOG } from './firm.js';
import { clearWraps, SEAT_COLORS } from './art.js';
import { createProgress, lifecycle, storage, read } from '../../progress.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;
const fmt = n => Math.round(n).toLocaleString('en-CA');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const canvas = $('stage');
const view = new View(canvas);
const fontsReady = Promise.race([
  Promise.all(['40px "Lilita One"', '700 20px Figtree', '800 20px Figtree'].map(f => document.fonts?.load(f))).catch(() => {}),
  new Promise(r => setTimeout(r, 2500)),
]).then(() => { clearWraps(); view.cache = {}; });

function safeArea() {
  const p = el('div'); p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
  body.append(p); const cs = getComputedStyle(p); const r = { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 }; p.remove(); return r;
}
function resize() {
  const w = innerWidth, h = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)));
  view.resize(w, h, Math.max(1, dpr), safeArea());
}

// Shared by live play and trailer capture.
function pump(g, office, onEvent, onFirm) {
  while (g.events.length || office.events.length) {
    for (const e of g.events.splice(0)) { office.observe(e); view.on(e, g); onEvent?.(e); }
    for (const e of office.events.splice(0)) { view.onFirm(e, g, office); onFirm?.(e); }
  }
}

if (params.has('trailer')) {
  body.classList.add('trailer');
  import('./trailer.js').then(m => fontsReady.then(() => m.boot({ view, pump, canvas })));
} else boot();

function boot() {
  // ───────── preferences
  const calmDefault = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DEFAULT_BINDS = { shred: 'KeyA', file: 'KeyD', look: 'Space', pass: 'KeyE', swap: 'Tab' };
  const prefs = { music: 0.7, sfx: 0.9, shake: calmDefault ? 0 : 0.6, flash: calmDefault ? 0.2 : 0.7, speed: 1, calm: calmDefault,
    big: false, hints: true, buzz: true, online: true, muted: false, taught: false, binds: { ...DEFAULT_BINDS } };
  const stored = read('tax-advisor.prefs-v2');
  if (stored && typeof stored === 'object') {
    for (const k in prefs) if (typeof stored[k] === typeof prefs[k] && k !== 'binds') prefs[k] = stored[k];
    for (const k in DEFAULT_BINDS) if (typeof stored.binds?.[k] === 'string') prefs.binds[k] = stored.binds[k];
    for (const k of ['music', 'sfx', 'shake', 'flash']) prefs[k] = Math.min(1, Math.max(0, prefs[k] || 0));
    prefs.speed = Math.min(1, Math.max(0.5, prefs.speed || 1));
  }
  const savePrefs = () => storage.set('tax-advisor.prefs-v2', JSON.stringify(prefs));
  const quick = params.has('quick');
  const fixedSeed = params.has('seed') ? Number(params.get('seed')) >>> 0 : null;

  const sound = new Sound(prefs);
  const progress = createProgress('tax-advisor', records);
  const office = new Office(fixedSeed ?? (Date.now() & 0xffff));
  let runs = 0, live = null, g = null, screen = 'title', overlay = null, assisted = false, ended = false, lastTick = 0;

  function applyPrefs() {
    view.fx.shake = prefs.calm ? 0 : prefs.shake;
    view.fx.flash = prefs.calm ? Math.min(prefs.flash, 0.3) : prefs.flash;
    view.fx.motion = prefs.calm ? 0 : 1;
    view.bigText = prefs.big;
    body.classList.toggle('calm', prefs.calm);
    if (g) { g.speed = prefs.speed; if (prefs.speed < 1) assisted = true; }
    sound.apply();
  }
  applyPrefs();
  view.keys = !matchMedia('(pointer: coarse)').matches;
  resize();
  addEventListener('resize', resize);

  const buzz = ms => { if (prefs.buzz && !prefs.calm && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(ms); } catch {} };

  // ───────── screens
  const SCREENS = ['title', 'clear', 'brief', 'end', 'pause'];
  function show(name) {
    screen = name;
    for (const s of SCREENS) $(s).hidden = s !== name;
    body.dataset.screen = name;
    view.drag = null; view.hideIntro = name === 'brief';
    const first = { title: 'play', brief: 'start', end: 'again', pause: 'resume' }[name];
    if (first && view.keys) $(first).focus({ preventScroll: true });
    else if (document.activeElement && document.activeElement !== body) document.activeElement.blur();
    syncLive();
    mirror();
  }
  function open(name) {
    overlay = name; $(name).hidden = false; body.dataset.overlay = name;
    $(name).querySelector('.sheet').scrollTop = 0;
    if (name === 'settings') fillSettings();
    if (name === 'book') fillBook();
    if (view.keys) $(name).querySelector('[data-close]').focus({ preventScroll: true });
  }
  function close() {
    if (!overlay) return;
    $(overlay).hidden = true; overlay = null; binding = null; delete body.dataset.overlay;
    sound.play('back');
    syncLive();
  }
  function syncLive() {
    if (!live) return;
    const want = prefs.online && g && ['play', 'brief', 'clear'].includes(screen);
    if (want && !live.want) live.enter();
    else if (!want && live.want) live.leave();
  }

  function refreshTitle() {
    const d = progress.data, stars = [...d.stars].reduce((a, b) => a + +b, 0);
    $('bookCount').textContent = `${decode(d.known).filter(i => i < RULES.length).length}/${RULES.length}`;
    $('record').textContent = d.best ? `Best ${fmt(d.best)}  ·  ★ ${stars}/15${d.wins ? `  ·  ${d.wins} season${d.wins > 1 ? 's' : ''} survived` : ''}` : '';
    $('playLabel').textContent = d.best ? 'New tax season' : 'Open the office';
  }

  // ───────── run lifecycle
  function newRun() {
    const seed = fixedSeed ?? (Math.random() * 2 ** 32) >>> 0;
    const tutorial = params.has('tutorial') ? params.get('tutorial') !== '0' : !prefs.taught && !quick;
    if (!office.live) office.local(seed & 0xffff);
    view.reset(); view.shown = 0;
    g = S.createRun({ seed, tutorial, speed: prefs.speed, known: decode(progress.data.known), quick });
    g.coach = {}; runs++;
    assisted = prefs.speed < 1; ended = false;
    office.bind(g);
    progress.start('season-v1');
    pump(g, office, onEvent, onFirm);
    if (tutorial || quick) show('play'); else brief();
  }
  function toTitle() {
    g = null; office.bind(null); office.events.length = 0;
    progress.menu(); refreshTitle(); show('title');
    sound.music('menu');
  }
  function checkpoint(won) {
    if (quick) return;
    progress.checkpoint(merge(progress.data, g, won));
  }

  const TIPS = [
    'Two cards can be in the air at once. Handle the one with the shortest fuse, or tap the other to switch.',
    'Pink viral clips burn fast but pay 50% more. Clear a whole thread without a slip for a bonus.',
    'Chatbots now ramble. In a fact check, strike out every false line before you rebut.',
    'Threads, fact checks and faster fuses. Lean on your notes and pass tough calls to a colleague.',
    'Watch OmniSure’s wind-up. When an Overload charges, land three right calls before it fires.',
  ];
  function brief() {
    const d = g.def, c = CLIENTS[d.client];
    $('briefKicker').textContent = `${d.date} · ${d.boss ? 'Final shift' : `Shift ${g.shift + 1} of ${SHIFTS.length}`}`;
    $('briefTitle').textContent = d.name;
    $('briefText').textContent = `${c.name}, ${c.job.toLowerCase()}. ${d.brief}`;
    portrait($('briefFace'), d.boss ? 'boss' : d.client, 'idle');
    $('briefNotes').replaceChildren(...g.memos.map(i => el('li', {}, el('b', { textContent: RULES[i].memo }), el('span', { textContent: RULES[i].why }))));
    $('briefTip').textContent = prefs.hints ? TIPS[g.shift] : '';
    show('brief');
    $('brief').querySelector('.sheet').scrollTop = 0;
  }

  const tally = (id, rows) => $(id).replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
  const PERK_COL = ['#e5432f', '#2bb3c0', '#8a5cf0', '#f0a030', '#3d7be0', '#23a36b'];
  function showClear() {
    const st = g.stats, c = CLIENTS[g.def.client];
    $('clearKicker').textContent = `${g.def.date} · ${g.def.name}`;
    $('clearTitle').textContent = `${c.name}’s return is filed!`;
    $('clearStars').replaceChildren(...[0, 1, 2].map(i => el('i', { className: i < st.stars ? 'on' : '', textContent: '★' })));
    $('clearStars').setAttribute('aria-label', `${st.stars} of 3 stars`);
    const rows = [['Right calls', `${st.right}/${st.right + st.wrong}`], ['Earned', fmt(st.earned)], ['Trust', `${g.hearts} ♥`], ['Score', fmt(g.score)]];
    if (st.perfect) rows.splice(2, 0, ['Flawless', '+' + fmt(st.perfect)]);
    tally('tally', rows);
    $('perks').replaceChildren(...g.offer.map((id, i) => {
      const p = PERKS.find(q => q.id === id), idx = PERKS.indexOf(p), col = PERK_COL[idx % PERK_COL.length];
      const cv = el('canvas', { width: 128, height: 128 }); badge(cv, p.icon, col);
      const b = el('button', { className: 'perk', onclick: () => pickPerk(id) }, cv, el('strong', { textContent: p.name }), el('span', { textContent: p.text }));
      if (view.keys) b.append(el('kbd', { textContent: i + 1 }));
      b.style.setProperty('--i', i); b.style.setProperty('--pc', col); b.dataset.perk = id;
      return b;
    }));
    const n = SHIFTS[g.shift + 1];
    $('nextUp').textContent = `Next: ${n.date} · ${n.name}`;
    show('clear');
    $('clear').querySelector('.sheet').scrollTop = 0;
    clearAt = performance.now();
  }
  let clearAt = 0;
  function pickPerk(id) {
    if (screen !== 'clear' || performance.now() - clearAt < 350) return;
    if (!S.choose(g, id)) return;
    pump(g, office, onEvent, onFirm);
    if (quick) show('play'); else brief();
  }

  function showEnd(won) {
    if (ended) return;
    ended = true;
    const prev = progress.data.best;
    const c = CLIENTS[g.def.client];
    $('endKicker').textContent = won ? 'April 30 · 11:59 PM' : `${g.def.date} · ${g.def.name}`;
    $('endTitle').textContent = won ? 'Tax season survived!' : `${c.name} went with the chatbot.`;
    $('endText').textContent = won ? rank(g.score) : 'Every client has their limits. Brush up on the rules below and take the shift again.';
    portrait($('endFace'), won ? 'boss' : g.def.client, won ? 'dead' : 'sad');
    $('endBest').textContent = g.score > prev && !quick ? 'New personal best!' : prev ? `Personal best ${fmt(Math.max(prev, g.score))}` : '';
    const t = g.total, acc = Math.round(100 * t.right / Math.max(1, t.right + t.wrong));
    tally('endTally', [['Accuracy', acc + '%'], ['Myths shredded', t.shred], ['Best streak', g.best], ['Assists', t.assists]]);
    $('again').textContent = won ? 'Play another season' : 'Retry this shift';
    const miss = g.missed.slice(-6).reverse();
    $('recap').replaceChildren(...(miss.length ? [el('h3', { textContent: 'Rules to remember' }), el('ul', {}, ...miss.map(i => el('li', {}, el('b', { textContent: RULES[i].memo }), RULES[i].why, el('br'), srcLink(i))))] : []));
    if (!quick) {
      const next = merge(progress.data, g, won);
      if (won) progress.finish(!assisted && g.score > 0 ? g.score : null, next);
      else progress.checkpoint(next);
    }
    countTo($('endScore'), g.score);
    show('end');
    $('end').querySelector('.sheet').scrollTop = 0;
    clearAt = performance.now();
  }
  const rank = s => s > 60000 ? 'Senior Partner. The feed trembles at your name.' : s > 40000 ? 'Principal Advisor. Chatbots cite you now.' : s > 25000 ? 'Chartered Myth Buster. Your clients sleep soundly.' : 'Associate Advisor. The returns are in, and that’s what counts.';
  function countTo(node, n) {
    const t0 = performance.now();
    node.dataset.value = n;
    const f = now => { const k = Math.min(1, (now - t0) / 900); node.textContent = fmt(n * (1 - (1 - k) ** 3)); if (k < 1 && !prefs.calm) requestAnimationFrame(f); else node.textContent = fmt(n); };
    requestAnimationFrame(f);
  }
  const srcLink = i => el('a', { href: sourceUrl(RULES[i].src), target: '_blank', rel: 'noopener noreferrer', textContent: `CRA: ${SOURCES[RULES[i].src][0]} ↗` });

  function again() {
    if (performance.now() - clearAt < 400) return;
    if (g.phase === 'lost') {
      ended = false;
      S.retryShift(g);
      pump(g, office, onEvent, onFirm);
      if (quick) show('play'); else brief();
    } else newRun();
  }

  function pause() {
    if (screen !== 'play' || !g || g.phase === 'lost') return;
    const d = g.def;
    $('pauseGoal').textContent = g.boss ? `Break OmniSure’s confidence: ${g.boss.hp} of ${g.boss.max} left.` : `${d.name}: protect ${CLIENTS[d.client].name}. ${Math.max(0, Math.max(g.goal, g.dealt) - g.resolved)} calls to go.`;
    const w = office.w;
    const rows = w.players.filter(p => p.on).map(p => {
      const r = el('div', {}, el('span', { textContent: office.name(p.s) + (p.s !== office.me && !office.live ? ' (computer)' : '') }), el('b', { textContent: `${p.hits} hits` }));
      r.style.setProperty('--c', SEAT_COLORS[p.c % 4]); return r;
    });
    $('pauseMates').replaceChildren(el('p', { textContent: `${office.live ? 'Live firm' : 'Your firm'} vs ${VILLAINS[w.villain].name} · ${w.won} wave${w.won === 1 ? '' : 's'} beaten` }), ...rows);
    $('pausePerks').replaceChildren(...g.perks.map(id => { const p = PERKS.find(q => q.id === id); return el('span', { textContent: p.name, title: p.text }); }));
    sound.play('click');
    show('pause');
  }
  const resume = () => { if (screen === 'pause') { last = 0; show('play'); } };

  // ───────── feedback
  const say = s => { $('sr').textContent = s; };
  function onEvent(e) {
    const P = (n, v, d) => sound.play(n, v, d);
    switch (e.type) {
      case 'shift': P('intro'); say(`${g.def.name}. ${g.def.brief}`); break;
      case 'deal':
        P(e.card.gold ? 'gold' : e.card.kind === 'bot' ? 'botdeal' : e.card.kind === 'clip' ? 'clip' : 'deal');
        say(`${e.card.who}: ${CLAIMS[e.card.claim].text}`);
        if (g.cards.length === 2 && !g.coach.two && g.shift === 0 && prefs.hints) coach('two', view.keys ? 'Two at once! ↑ ↓ or Tab switches cards.' : 'Two at once! Swipe either card.');
        if (g.boss) break;
        if (e.card.kind === 'clip' && prefs.hints) coach('clip', 'Viral clip! Short fuse, bonus points.');
        if (e.card.kind === 'thread' && prefs.hints) coach('thread', 'A thread! Judge each post in turn.');
        if (e.card.from && prefs.hints) coach('from', 'A colleague needs a hand. No risk to you!');
        break;
      case 'next': P('deal'); say(CLAIMS[e.card.claim].text); break;
      case 'right':
        P(e.approve ? 'file' : 'shred', (e.streak - 1) % 9, true); buzz(18);
        if (e.streak % 5 === 0) P('streak');
        if (e.card.lesson === 'lookup') { prefs.taught = true; savePrefs(); coach('go', 'You’re on your own now. Mind the fuses!'); }
        else if (!g.coach.pass && g.shift === 1 && g.resolved === 3 && prefs.hints && g.canPass) coach('pass', view.keys ? 'Swamped? Press E to pass a card to a colleague.' : 'Swamped? Swipe a card up to pass it along.');
        break;
      case 'wrong': P(e.blocked ? 'block' : 'wrong', 0, true); buzz(e.blocked ? 30 : [60, 40, 90]); say(`Mistake. ${RULES[CLAIMS[g.fix.claim].rule].why}`); break;
      case 'fumble': case 'lapse': P('lapse'); break;
      case 'lookup': P('lookup'); buzz(12); if (e.card) say(RULES[CLAIMS[e.card.claim].rule].why); break;
      case 'pass': P('pass'); buzz(15); break;
      case 'refuse': case 'nudge': P('refuse'); break;
      case 'focus': P('tick'); break;
      case 'heal': P('heal'); break;
      case 'warn': P('warn'); break;
      case 'zone': if (e.on) { P('zone', 0, true); buzz([30, 30, 30]); } break;
      case 'sweep': P('assist'); break;
      case 'review': P('botdeal'); say('Fact check. ' + e.review.lines.map((l, i) => `${i + 1}: ${CLAIMS[l.claim].text}`).join(' ')); break;
      case 'strike': P(e.on ? 'strike' : 'back'); break;
      case 'reviewed': P(e.review.perfect ? 'streak' : 'stamp', 0, true); buzz(40); break;
      case 'wind': P('wind'); break;
      case 'attack': P(e.attack === 'overload' ? 'alarm' : 'zap'); break;
      case 'bossHit': P('bosshit'); break;
      case 'bossPhase': P('boom', 0, true); break;
      case 'overloadBroken': P('boom', 0, true); break;
      case 'bossDown': P('boom', 0, true); buzz([80, 50, 200]); setTimeout(() => sound.play('clear', 0, true), 900); break;
      case 'outro': P('stamp'); P('clear', 0, true); buzz([40, 40, 80]); break;
      case 'clear': checkpoint(false); showClear(); break;
      case 'perk': P('perk'); break;
      case 'won': showEnd(true); break;
      case 'lost': P('lose', 0, true); break;
    }
  }
  let coachT = 0;
  function coach(id, msg) { if (g.coach[id]) return; g.coach[id] = 1; view.coach = msg; coachT = 3.5; }
  function onFirm(e) {
    if (e.k === LOG.ASSIST && (e.mine || e.toMe) || e.k === LOG.COVER && e.toMe) sound.play('assist');
    if (e.k === LOG.PASS && e.toMe) sound.play('pass');
    if (e.k === LOG.SURGE) sound.play('alarm');
    if (e.k === LOG.BROKE) sound.play('streak', 0, true);
    if (e.k === LOG.WON) sound.play('perk', 0, true);
  }

  // ───────── input
  function act(a, uid) {
    if (!g || screen !== 'play' || overlay) return;
    if (g.phase === 'intro') { if (g.phaseT > 0.3) S.skipIntro(g); }
    else if (g.fix) S.dismiss(g);
    else if (g.review) {
      const rv = g.review;
      if (a === 'file' || a === 'ok') S.submitReview(g);
      else if (a === 'shred') S.strike(g, rv.cursor);
      else if (a === 'look') S.lookup(g);
      else if (a === 'swap' || a === 'down') { rv.cursor = (rv.cursor + 1) % 3; sound.play('tick'); }
      else if (a === 'up') { rv.cursor = (rv.cursor + 2) % 3; sound.play('tick'); }
      else if (a === 'pass') sound.play('refuse');
    } else if (g.phase === 'play') {
      const id = uid ?? g.focus;
      if (a === 'shred') S.judge(g, false, id);
      else if (a === 'file') S.judge(g, true, id);
      else if (a === 'look') S.lookup(g, id);
      else if (a === 'pass') S.pass(g, id);
      else if (a === 'swap' || a === 'up' || a === 'down') { if (!S.cycle(g)) sound.play('refuse'); }
    }
    pump(g, office, onEvent, onFirm);
    mirror();
  }

  const FIXED = { ArrowLeft: 'shred', ArrowRight: 'file', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', NumpadEnter: 'ok' };
  const actionFor = code => Object.keys(prefs.binds).find(k => prefs.binds[k] === code) ?? FIXED[code];

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ($('labs-panel')?.open) return;
    if (binding) { e.preventDefault(); bindKey(e.code); return; }
    view.keys = true;
    if (e.code === 'Escape' || (e.code === 'KeyP' && !actionFor('KeyP'))) {
      if (overlay) close(); else if (screen === 'play') pause(); else if (screen === 'pause') resume();
      return;
    }
    if (e.code === 'KeyM' && !actionFor('KeyM')) { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); if (overlay === 'settings') fillSettings(); return; }
    if (overlay) return;
    const onButton = e.target instanceof HTMLButtonElement;
    if (screen === 'clear' && /^Digit[1-3]$/.test(e.code)) { pickPerk(g.offer[+e.code[5] - 1]); return; }
    if (screen !== 'play') {
      if (!onButton && (e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        const b = { title: 'play', brief: 'start', end: 'again', pause: 'resume' }[screen];
        if (b) { e.preventDefault(); $(b).click(); }
      }
      return;
    }
    if (g.review && /^Digit[1-3]$/.test(e.code)) { S.strike(g, +e.code[5] - 1); pump(g, office, onEvent, onFirm); return; }
    const a = actionFor(e.code);
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    act(a);
  });

  // Pointer: buttons fire on press; cards drag with capture.
  canvas.addEventListener('pointerdown', e => {
    if (screen !== 'play' || overlay || !g) return;
    if (e.pointerType === 'touch') view.keys = false;
    e.preventDefault();
    const h = view.hit(e.clientX, e.clientY);
    if (h?.id === 'pause') return pause();
    if (g.fix || g.phase === 'intro') return act('ok');
    if (!h) return;
    if (h.id === 'line') { S.strike(g, h.i); pump(g, office, onEvent, onFirm); mirror(); return; }
    if (h.id === 'card') {
      if (view.drag) return;
      S.focus(g, h.uid);
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      view.drag = { uid: h.uid, id: e.pointerId, x0: e.clientX, y0: e.clientY, hist: [[e.timeStamp, e.clientX]], moved: false };
      pump(g, office, onEvent, onFirm);
      return;
    }
    if (g.review && h.id === 'shred') return sound.play('refuse');
    act(h.id);
  });
  canvas.addEventListener('pointermove', e => {
    const d = view.drag;
    if (!d) { if (e.pointerType === 'mouse' && screen === 'play') canvas.style.cursor = view.hit(e.clientX, e.clientY) ? 'pointer' : ''; return; }
    if (d.id !== e.pointerId) return;
    const v = view.vis.get(d.uid);
    if (!v) { view.drag = null; return; }
    const dx = e.clientX - d.x0;
    if (Math.hypot(dx, e.clientY - d.y0) > FX.tapSlopPx) d.moved = true;
    v.ox = dx / view.L.k; v.vx = 0;
    d.hist.push([e.timeStamp, e.clientX]);
    while (d.hist.length > 2 && e.timeStamp - d.hist[0][0] > 90) d.hist.shift();
    const armed = Math.abs(v.ox) > view.L.cardW * FX.swipeFrac;
    if (armed !== !!d.armed) { d.armed = armed; if (armed) { sound.play('tick'); buzz(8); } }
  });
  function release(e, cancel) {
    const d = view.drag;
    if (!d || d.id !== e.pointerId) return;
    view.drag = null;
    if (cancel || !g) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0, k = view.L.k;
    const [t0, x0] = d.hist[0];
    const vel = (e.clientX - x0) / Math.max(8, e.timeStamp - t0) * 1000;
    const far = Math.abs(dx / k) > view.L.cardW * FX.swipeFrac;
    const flick = Math.abs(dx) > FX.flickMinPx && Math.abs(vel) > FX.flickPxPerSec && Math.sign(vel) === Math.sign(dx);
    if ((far || flick) && Math.abs(dx) > Math.abs(dy) * 0.8) {
      const c = g.cards.find(c => c.uid === d.uid);
      if (c) c.age = Math.max(c.age, T.readGuardSec); // a deliberate drag is never a double tap
      act(dx > 0 ? 'file' : 'shred', d.uid);
    } else if (dy / k < -70 && Math.abs(dy) > Math.abs(dx) * 1.5) act('pass', d.uid);
  }
  canvas.addEventListener('pointerup', e => release(e, false));
  canvas.addEventListener('pointercancel', e => release(e, true));
  canvas.addEventListener('lostpointercapture', e => release(e, true));

  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', () => { if (snd) sound.play(snd); fn(); });
  click('play', newRun, 'perk');
  click('start', () => { last = 0; show('play'); });
  click('again', again);
  click('home', () => { if (g.phase === 'lost' && !quick) progress.finish(!assisted && g.score > 0 ? g.score : null); toTitle(); });
  click('resume', resume);
  click('restart', newRun);
  click('quit', toTitle);
  click('openBook', () => open('book'));
  click('openHelp', () => open('help')); click('pauseHelp', () => open('help'));
  click('openSettings', () => open('settings')); click('pauseSettings', () => open('settings'));
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', close);
  for (const id of ['settings', 'help', 'book']) $(id).addEventListener('click', e => { if (e.target.id === id) close(); });

  // ───────── settings
  const RANGES = { sMusic: 'music', sSfx: 'sfx', sShake: 'shake', sFlash: 'flash', sSpeed: 'speed' };
  const CHECKS = { sCalm: 'calm', sBig: 'big', sHints: 'hints', sBuzz: 'buzz', sOnline: 'online' };
  const NAMES = { shred: 'Shred', file: 'Approve', look: 'Look up', pass: 'Pass', swap: 'Switch card' };
  let binding = null;
  const keyName = c => c.replace(/^Key|^Digit/, '').replace('Arrow', '');
  function fillSettings() {
    for (const [id, k] of Object.entries(RANGES)) $(id).value = Math.round((k === 'music' || k === 'sfx') && prefs.muted ? 0 : prefs[k] * 100);
    for (const [id, k] of Object.entries(CHECKS)) $(id).checked = prefs[k];
    $('sShake').disabled = prefs.calm;
    if (prefs.calm) $('sShake').value = 0;
    $('oSpeed').textContent = Math.round(prefs.speed * 100) + '%';
    $('binds').replaceChildren(...Object.keys(NAMES).map(k => el('div', {}, el('span', { textContent: NAMES[k] }),
      el('button', { className: 'btn small', textContent: binding === k ? 'Press a key…' : keyName(prefs.binds[k]), onclick: () => { binding = k; fillSettings(); } }))));
  }
  function bindKey(code) {
    if (code !== 'Escape' && !FIXED[code]) {
      const other = Object.keys(prefs.binds).find(k => prefs.binds[k] === code);
      if (other) prefs.binds[other] = prefs.binds[binding]; // swap on conflict
      prefs.binds[binding] = code; savePrefs();
    }
    binding = null; fillSettings();
  }
  $('resetBinds').onclick = () => { prefs.binds = { ...DEFAULT_BINDS }; savePrefs(); fillSettings(); };
  for (const [id, k] of Object.entries(RANGES)) {
    $(id).addEventListener('input', () => {
      if ((k === 'music' || k === 'sfx') && prefs.muted) { prefs.muted = false; prefs[k === 'music' ? 'sfx' : 'music'] = 0; }
      prefs[k] = $(id).value / 100; $('oSpeed').textContent = Math.round(prefs.speed * 100) + '%'; applyPrefs(); savePrefs();
    });
    $(id).addEventListener('change', () => sound.play('click'));
  }
  for (const [id, k] of Object.entries(CHECKS)) $(id).addEventListener('change', () => { prefs[k] = $(id).checked; applyPrefs(); savePrefs(); fillSettings(); sound.play('click'); });

  // ───────── handbook
  let tab = 0;
  function fillBook() {
    const known = new Set(decode(progress.data.known));
    const n = RULES.filter(r => known.has(r.index)).length;
    $('bookInfo').textContent = `${n} of ${RULES.length} rules collected. Every call you judge adds its rule here.`;
    $('tabs').replaceChildren(...TOPICS.map((t, i) => {
      const all = RULES.filter(r => r.topic === i);
      const b = el('button', { className: 'tab', textContent: `${t} ${all.filter(r => known.has(r.index)).length}/${all.length}`, onclick: () => { tab = i; sound.play('click'); fillBook(); } });
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === tab); return b;
    }));
    const list = RULES.filter(r => r.topic === tab).sort((a, b) => known.has(b.index) - known.has(a.index));
    $('entries').replaceChildren(...list.map(r => known.has(r.index)
      ? el('li', {}, el('b', { textContent: r.memo }), r.why, el('br'), srcLink(r.index))
      : el('li', { className: 'locked', textContent: '? Not seen yet' })));
  }

  // ───────── state mirror for assistive tech and tests
  function mirror() {
    const d = body.dataset;
    const set = (k, v) => { v = String(v); if (d[k] !== v) d[k] = v; };
    set('live', office.live); set('seated', !!live?.seated); set('mates', g ? office.mates().length : 0);
    if (!g) { for (const k of ['phase', 'score', 'hearts', 'cards', 'shift', 'answer', 'fix', 'streak', 'judged', 'review', 'lookups', 'wave']) delete d[k]; return; }
    const c = S.focused(g);
    set('phase', g.phase); set('score', g.score); set('hearts', g.hearts); set('cards', g.cards.length); set('shift', g.shift);
    set('streak', g.streak); set('fix', !!g.fix); set('judged', g.total.right + g.total.wrong); set('lookups', g.lookups);
    set('review', g.review ? (g.review.done ? 'done' : 'open') : '');
    set('hits', office.self()?.hits ?? 0);
    set('wave', office.w.hp);
    // Only the guided test modes reveal answers.
    if (quick) set('runs', runs);
    if (quick) set('answer', c && c.age > T.readGuardSec && !g.fix ? (CLAIMS[c.claim].truth ? 'file' : 'shred') : '');
  }

  // ───────── loop
  let last = 0, acc = 0;
  const STEP = 1 / T.stepHz;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    if (!g) { view.drawTitle(dt); return; }
    if (screen === 'play' && !overlay) {
      const scale = view.timeScale(dt);
      acc += dt * scale;
      let n = 0;
      while (acc >= STEP && n++ < T.maxCatchUpSteps) {
        S.step(g, STEP); acc -= STEP;
        if (g.events.length) { pump(g, office, onEvent, onFirm); if (screen !== 'play') break; }
      }
      if (n >= T.maxCatchUpSteps) acc = 0;
      office.update(dt);
      pump(g, office, onEvent, onFirm);
      view.update(scale === 0 ? dt * 0.15 : dt * Math.max(scale, 0.5), g, office);
      const c = S.focused(g);
      view.hint = prefs.hints && !!c && !c.lesson && (g.missRun >= T.hintAfterMisses || c.age > T.hintIdleSec + 2) && g.lookups > 0;
      if ((coachT -= dt) <= 0) view.coach = null;
      if (c && !c.lesson && c.left < T.warnFuseSec && c.left > 0 && !g.fix && Math.ceil(c.left * 2) !== lastTick) { lastTick = Math.ceil(c.left * 2); sound.play('tick'); }
      const lvl = g.zone > 0 ? 3 : g.boss ? g.boss.phase : g.streak >= 6 || office.w.surgeEnd ? 2 : 1;
      sound.music(g.phase === 'lost' ? null : g.boss ? (g.boss.hp ? 'boss' : null) : g.shift >= 2 ? 'rush' : 'day', lvl);
    } else {
      if (office.live) office.update(0);
      if (office.events.length) pump(g, office, onEvent, onFirm);
      if (screen !== 'pause') view.update(dt, g, office);
      if (screen === 'brief' || screen === 'clear' || screen === 'end') sound.music('menu');
    }
    if (screen === 'play' && g.phase === 'lost' && g.phaseT > 0.9) showEnd(false);
    view.draw(g, office);
    mirror();
  }

  lifecycle(() => { view.drag = null; if (screen === 'play') pause(); live?.leave(); }, () => { last = 0; syncLive(); });

  refreshTitle();
  show('title');
  requestAnimationFrame(frame);
  progress.mount({
    hosts: [$('host'), $('host2')], boards: { 'season-v1': 'Best tax season' }, describe: records.describe,
    apply: () => refreshTitle(),
    ready(client) { live = new Live(client, office, mirror); syncLive(); },
  });
  if (quick || params.has('debug')) window.__tax = { get g() { return g; }, office, view, S, act, get live() { return live; } };
}
