import { createProgress, formats, lifecycle, storage } from '../progress.js';
import { drawOffice, drawAngel, drawFounder } from './studio.js';
import { dealFlow, remark } from './deals.js';
import { pages, labels, fieldText, rules, adjudicate, ledger, closeWeek, target,
  boardFor, CHECK, RENT, PODS, BONUS } from './rules.js';
import { audible, toggle, sound, silence, stopEffects } from './audio.js';
import { bindDeskInput, clickedButton } from './input.js';
import { locations, selectEvidence } from './inspection.js';
import { tuning, verdictTiming } from './tuning.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const money = n => `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
const num = n => String(n).padStart(2, '0');
const game = $('game');
const progress = createProgress('decks-please');
const documents = [$('deck'), $('dossier'), $('memo')];
const weekIds = [51, 52, 53, 54, 55];
let week, endless, selection = progress.data.unlocked, deals, calls, deal, result, settled, streak;
let tabs, inspecting, picked, finding, questioned, seenMemo, talkTimer, reaction;
const at = screen => game.dataset.screen === screen;
const playing = () => at('review') || at('verdict');
const visible = (id, yes) => { $(id).hidden = !yes; };
const set = (id, text) => { $(id).textContent = text; };
const press = (button, yes) => button.setAttribute('aria-pressed', String(yes));
for (const el of game.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon);

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let motionOff = storage.get('decks-please:motion') === 'off';
function syncMotion() {
  const reduced = motionOff || motionQuery.matches;
  game.classList.toggle('still', reduced);
  press($('motion'), reduced);
  $('motion').disabled = motionQuery.matches;
  set('motion', `Reduce motion: ${motionQuery.matches ? 'On (system)' : reduced ? 'On' : 'Off'}`);
  if (reduced) stopTalking();
}
const timing = verdictTiming();
game.style.setProperty('--strike', `${timing.strikeSec}s`);
game.style.setProperty('--recoil', `${timing.recoilPx}px`);
game.style.setProperty('--print', `${timing.printSec}s`);
game.style.setProperty('--print-delay', `${timing.printDelaySec}s`);
game.style.setProperty('--turn', `${tuning.pageTurnSec}s`);
game.style.setProperty('--paper-offset', `${tuning.pageTravelPx}px`);
game.style.setProperty('--reveal', `${tuning.ledgerRevealSec}s`);

function screen(name) {
  // Only the same-spot guard crosses the tray ↔ Next handoff.
  resetInput(name === 'verdict' || (at('verdict') && name !== 'title'));
  stopEffects(); stopTalking();
  game.dataset.screen = name;
  visible('title', name === 'title'); visible('ledger', name === 'ledger'); visible('desk', playing());
  game.classList.toggle('at-desk', playing());
}
function savedMenu() {
  const d = progress.data;
  set('selection', `Week ${selection}`);
  for (const id of ['earlier', 'later']) visible(id, d.unlocked > 51);
  $('earlier').disabled = selection === 51;
  $('later').disabled = selection === d.unlocked;
  $('totals').innerHTML = entries([
    ['Campaign', d.completed ? 'Cleared' : `Week ${d.unlocked}`], ['Best ledger', money(d.bestCarry)],
    ['Best endless streak', d.bestStreak], ['Deals reviewed', d.reviewed], ['Checks wired', d.wired], ['Citations', d.citations],
  ]);
}
function title() {
  screen('title');
  drawOffice($('office'));
  progress.menu();
  selection = progress.data.unlocked;
  savedMenu();
  $('title').scrollTop = 0;
}
function entries(rows) {
  return `<dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function showInfo(records = false) {
  resetInput(); stopEffects(); stopTalking();
  set('info-title', records ? 'Records' : playing() ? 'Desk menu' : 'How to play');
  visible('stats', records); visible('guide', !records);
  visible('resume', playing()); visible('quit', playing());
  set('quit', settled ? 'Main menu' : 'Abandon week');
  $('info').showModal();
  $('info').querySelector('.dialog-body').scrollTop = 0;
}
function stopTalking() {
  if (!talkTimer) return;
  clearTimeout(talkTimer);
  talkTimer = null;
  drawFounder($('founder'), deal.face, false);
}
function speaker(text) {
  set('pitch', text);
  clearTimeout(talkTimer);
  const talking = !game.classList.contains('still');
  drawFounder($('founder'), deal.face, talking);
  if (talking) talkTimer = setTimeout(stopTalking, tuning.founderTalkSec * 1000);
}
function investor(text, mood = 'idle') {
  set('response', text);
  reaction = mood;
  drawAngel($('angel'), reaction);
}
function hud() {
  const tally = ledger(calls, streak);
  set('week', endless ? 'Endless' : `Week ${week}`);
  set('number', `Deck ${num(calls.length + Number(!result))}/${num(deals.length)}`);
  set('balanceLabel', endless ? 'Streak' : 'Carry');
  set('balance', endless ? tally.streak : money(tally.net + RENT + PODS));
  Object.assign(game.dataset, { week, endless, count: deals.length, reviewed: calls.length, wired: tally.wired,
    citations: tally.citations, correct: tally.correct, streak: tally.streak, net: tally.net });
}
function start(w, infinite, chain = 0) {
  week = w; endless = infinite; streak = chain;
  progress.start(boardFor(week, endless));
  deals = dealFlow(week, endless);
  calls = []; settled = null; seenMemo = false;
  review();
}
function review() {
  deal = deals[calls.length];
  result = null; inspecting = false; picked = []; finding = null; questioned = [];
  tabs = [0, 0, week - 51];
  screen('review');
  visible('decision', false); visible('papers', true); visible('tools', true); visible('next', false);
  set('speaker', `${deal.founder} · Founder`);
  speaker(deal.pitch);
  const intros = ['You guys want to change the world. I want to make money.',
    'I have a tap. Go on.', 'Who did the due diligence?'];
  investor(week === 51 ? intros[calls.length] : !calls.length ? endless ? 'All five memos apply. My calendar is clear.' :
    `Week ${week}. New rules in the memo. The old ones still count.` :
    ['My time is extremely billable.', 'I’ll need to see the filing.', 'You have until my food arrives.',
      'I’m listening. This is my listening face.', 'Tell me more. Preferably less.', 'Last one. My AirPods are at 2%.'][calls.length - 1]);
  hud();
  documents.forEach((_, i) => renderDoc(i));
  openDoc(0);
  syncInspect();
  sound('paper');
}

// Document HTML is exclusively from the local case files. SDK names and save
// descriptions stay in the shared panel, never interpolated into a case.
const logos = ['chip', 'drop', 'dollar', 'deck', 'alert', 'endless', 'trophy'];
function masthead(i) {
  const serial = num(calls.length + Number(!result));
  const glyph = i === 2 ? 'book' : i === 1 ? 'file' : logos[deal.face % logos.length];
  const tag = ['Pitch deck', 'Due diligence', 'Standards memo'][i];
  const title = [deal.name, 'Dossier', 'Investment Standards'][i];
  return `<header class="mast"><span class="seal mark-${deal.face % 4}">${icon(glyph)}</span>
    <div><small>${tag} · ${endless ? '∞' : week}-${serial}</small><h2>${title}</h2></div></header>`;
}
function marginalia(i) {
  if (i === 2) return '<div class="signature">Wire only if all checks pass.</div>';
  if (i === 1) return `<div class="barcode"></div><span>SYNDICATE COPY · ${num(deal.face)}${week}B</span>`;
  return `<span>5-YEAR FORECAST<br>(NOT TO SCALE)</span>
    <svg viewBox="0 0 112 27" aria-hidden="true"><path d="M1 0v26h111M1 9h111M1 18h111" stroke="currentColor" opacity=".35" fill="none"/>
    <path d="M2 23l18-1 10 2 15-5 14 2 14-6 9 2 18-15m-8 1 9-2-2 9" fill="none" stroke="#a04732" stroke-width="2"/></svg>`;
}
function renderDoc(i) {
  const page = tabs[i];
  const list = i === 2 ? weekIds.slice(0, week - 50).map(w => `W${w}`) : pages[i].map(p => p[0]);
  const nav = list.length === 1 ? '<div class="ribbon">Week 51 &nbsp; / &nbsp; Standing orders</div>' :
    `<nav class="tabs" aria-label="${['Deck', 'Dossier', 'Memo'][i]} pages">${list.map((label, k) =>
      `<button data-page="${k}" aria-pressed="${k === page}">${label}</button>`).join('')}</nav>`;
  const rows = i === 2 ? rules.filter(r => r.week === 51 + page).map(r =>
    `<button class="field clause" data-field="r${r.id}"><b>${num(r.id)}</b><span>${r.text}</span></button>`) :
    pages[i][page].slice(1).map(key =>
      `<button class="field" data-field="${key}"><span>${labels[key]}</span><strong>${fieldText(deal, key)}</strong></button>`);
  documents[i].innerHTML = `${masthead(i)}${nav}<div class="leaf"><div class="fields">${rows.join('')}</div>
    <div class="footnote">${marginalia(i)}</div></div>`;
  documents[i].scrollTop = 0;
}
function openDoc(i) {
  if (i === 2) seenMemo = true;
  visible('newRules', !seenMemo);
  for (const btn of $('documents').children) press(btn, Number(btn.dataset.doc) === i);
  documents.forEach((paper, index) => paper.classList.toggle('active', i === index));
}
function focusPage(paper) {
  (paper.querySelector('[data-page][aria-pressed=true]') || paper.querySelector('.field')).focus();
}
function turn(paper, direction, focus = false) {
  const i = documents.indexOf(paper);
  const page = tabs[i] + direction;
  if (!direction || !paper.querySelector(`[data-page="${page}"]`)) return false;
  tabs[i] = page;
  openDoc(i);
  renderDoc(i);
  if (direction < 0) paper.querySelector('.leaf').style.setProperty('--paper-offset', `${-tuning.pageTravelPx}px`);
  syncInspect($('status').textContent);
  if (focus) focusPage(paper);
  sound('paper');
  return true;
}
function navigate(key) {
  const paper = documents.find(doc => doc.contains(document.activeElement)) || $('papers').querySelector('.active');
  const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  if (key === 'ArrowLeft' || key === 'ArrowRight') return turn(paper, direction, true);
  const fields = [...paper.querySelectorAll('.field')];
  const i = fields.indexOf(document.activeElement);
  const next = i < 0 ? (direction > 0 ? 0 : fields.length - 1) : i + direction;
  if (!fields[next]) return false;
  fields[next].focus();
  return true;
}
function defaultTip() {
  if (questioned.length) return `On record: ${money(questioned.length * BONUS)} bonus if correct.`;
  if (endless) return 'All five memos apply. One mistake resets your streak.';
  return week === 51 ? 'Read the memo. Pass if any rule fails.' : `Check W${week} + earlier memos. Get ${target(deals.length)} right to advance.`;
}
function markPin(btn, pinned) {
  btn.toggleAttribute('data-pinned', pinned);
  if (pinned) btn.setAttribute('aria-description', 'Contains selected evidence');
  else btn.removeAttribute('aria-description');
}
function syncInspect(message) {
  const mode = finding ? 'found' : inspecting ? 'search' : 'off';
  if (tuning.evidencePins.enabled) {
    const pins = picked.map(field => locations.get(field));
    documents.forEach((doc, i) => {
      markPin($('documents').children[i], pins.some(pin => pin.doc === i));
      for (const btn of doc.querySelectorAll('[data-page]')) {
        markPin(btn, pins.some(pin => pin.doc === i && pin.page === Number(btn.dataset.page)));
      }
    });
  }
  game.dataset.inspect = mode;
  game.dataset.picked = picked.length;
  game.dataset.interrogated = questioned.length;
  for (const btn of game.querySelectorAll('[data-field]')) {
    press(btn, picked.includes(btn.dataset.field));
    btn.classList.toggle('noted', questioned.some(id => `r${id}` === btn.dataset.field));
  }
  if ($('inspect').dataset.mode !== mode) {
    $('inspect').dataset.mode = mode;
    press($('inspect'), inspecting);
    $('inspect').innerHTML = finding ? `${icon('alert')}Interrogate` : inspecting ? `${icon('cross')}Cancel` : `${icon('inspect')}Inspect`;
  }
  set('status', message || (inspecting ? 'Pick two fields, or a field and a memo rule.' : defaultTip()));
}
function fieldName(field) {
  return labels[field] ? fieldText(deal, field) : `Rule ${field.slice(1)}`;
}
function pick(field) {
  inspecting = true;
  const evidence = selectEvidence(deal, week, picked, field, questioned);
  picked = evidence.picked;
  finding = evidence.finding;
  const { kind } = evidence;
  if (finding) {
    syncInspect(`${kind === 'verified' ? 'FBI verified' : `Discrepancy §${finding.id}`} · ${picked.map(fieldName).join(' / ')}`);
    sound('bell');
  } else if (kind) {
    const reason = kind === 'recorded' ? 'Already on record' : kind === 'match' ? 'No conflict' : 'Unrelated';
    const tip = picked.length ? `${labels[picked[0]] || fieldName(picked[0])} still pinned.` : 'Pick another pair.';
    syncInspect(`${reason} · ${tip}`);
    sound('refuse');
  } else {
    syncInspect(picked.length ? `“${fieldName(picked[0])}” · Pick a field or rule.` : null);
    sound('tap');
  }
}
function inspect() {
  if (finding) {
    questioned.push(finding.id);
    speaker(deal.excuse ?? finding.excuse);
    investor(finding.id === 3 ? 'That’s an unusually thorough reference.' : `Rule ${finding.id}. I’m putting that on the record.`,'pass');
  }
  inspecting = !inspecting; finding = null; picked = [];
  syncInspect(); sound('tap');
}
function stamp(wire) {
  if (!at('review')) return;
  result = adjudicate(deal, week, wire, questioned);
  calls.push(result);
  const last = calls.length === deals.length;
  if (last) {
    settled = closeWeek(progress.data, week, endless, calls, streak);
    progress.finish(settled.score, settled.data);
  }
  screen('verdict'); hud();
  const { correct, clauses, citation, net, bonus } = result;
  const detail = citation ? (clauses.length ? `§${clauses[0]} · ${citation}` : citation) :
    wire ? 'All checks clear. Wire released.' : `Pass upheld. Rule ${clauses.join(' / ')}.`;
  const mark = wire ? 'Wired $5K' : 'Passed';
  const footer = correct ? `+${money(net)}${bonus ? ` incl. ${money(bonus)} bonus` : ''}` : `${money(net)} fine`;
  game.dataset.inspect = 'off';
  visible('papers', false); visible('decision', true); visible('tools', false); visible('next', true);
  $('decision').innerHTML = `<div class="impression">${masthead(0)}
    <div class="ink ${wire ? 'green' : 'red'}">${mark}<small>${wire ? 'I’m in' : 'Loser round'}</small></div></div>
    <div class="printer"><div class="slip ${correct ? 'receipt' : 'citation'}">
      <h2>${correct ? 'Syndicate receipt' : 'Syndicate citation'}</h2>
      <p>${detail}</p><strong>${footer}</strong></div></div>`;
  set('status', tuning.quickVerdict.enabled ? `${correct ? 'Correct' : 'Citation'} · ${footer}` :
    correct ? 'Filed with the syndicate.' : 'Citation issued. No appeals from the couch.');
  $('next').innerHTML = `${last ? 'Week ledger' : 'Next deck'}${icon('arrow')}`;
  set('speaker', `${deal.founder} · ${wire ? 'Funded' : 'Passed'}`);
  if (week !== 51) set('pitch', wire ? 'Can we put your name on the slide before the money clears?' : 'Is that a no, or should I keep you on the updates?');
  const regret = week !== 51 ? 'I would like to retract my conviction.' : [
    'I just paid $5,000 to start a group chat.', 'L stands for loser. Apparently that’s me.',
    'I just passed on the one firm that actually did diligence.',
  ][calls.length - 1];
  investor(correct ? remark(deal, wire) : regret, correct && wire ? 'wire' : 'pass');
  sound('stamp');
  if (!correct) sound('print');
}
function next() {
  if (!at('verdict')) return;
  if (!settled) return review();
  const { book: b, cleared } = settled;
  const status = endless ? `Streak ${b.streak}` : !cleared ? 'Retry' : week === 55 ? 'Complete' : 'Cleared';
  screen('ledger');
  $('statement').innerHTML = `<div class="ledger-title"><div><small>${endless ? 'Endless Deal Flow' : `Week ${week} / 55`}</small>
    <h2>Weekly Ledger</h2></div><b class="rubric ${!endless && !cleared ? 'red' : 'green'}">${status}</b></div>
    ${entries([['Deals reviewed', `${b.reviewed} · ${b.correct} right`], ['$5K checks wired', `${b.wired} · ${money(CHECK * b.wired)}`],
      ['Paper markup', money(b.markup)], ['Carry (20%)', money(b.carry)], ['Pass fees', money(b.fees)], ['Interrogations', money(b.bonus)],
      [`Citation fines (${b.citations})`, money(-b.fines)], ['Couch rent', money(-RENT)], ['AirPods upkeep', money(-PODS)]])}
    <div class="net">Net carry <strong>${money(b.net)}</strong></div>
    <p>${endless ? `Best streak this batch: ${b.best}. Keep going?` : !cleared ? `You need ${target(b.reviewed)} right. The couch is on probation.` :
      week === 55 ? 'Campaign complete. You’ve earned the right to work forever.' : `Week ${week + 1} unlocked. Your standards just went up.`}</p>`;
  const label = endless ? 'Next batch' : !cleared ? 'Retry week' : week === 55 ? 'Endless Deal Flow' : 'Next week';
  $('advance').innerHTML = label + icon('arrow');
  $('ledger').scrollTop = 0;
  drawOffice($('office'));
  sound('bell');
}
function advance() {
  if (endless || week === 55 && settled.cleared) start(55, true, endless ? settled.book.streak : 0);
  else start(week + Number(settled.cleared), false);
}
function audioButton() {
  $('audio').innerHTML = icon(audible() ? 'sound' : 'mute');
  press($('audio'), audible());
}

// Native click is the only activation path for pointer/touch input. In
// particular, PLAY doesn't depend on a pointer-up race or an async handshake.
$('play').onclick = () => start(selection, false);
$('endless').onclick = () => start(55, true);
$('earlier').onclick = () => { selection--; savedMenu(); sound('tap'); };
$('later').onclick = () => { selection++; savedMenu(); sound('tap'); };
$('audio').onclick = () => { toggle(); audioButton(); };
$('motion').onclick = () => {
  motionOff = !motionOff;
  storage.set('decks-please:motion', motionOff ? 'off' : 'on');
  syncMotion(); sound('tap');
};
motionQuery.addEventListener('change', syncMotion);
$('help').onclick = $('menu').onclick = () => showInfo();
$('records').onclick = () => showInfo(true);
$('close').onclick = $('resume').onclick = () => { $('info').close(); sound('tap'); };
$('quit').onclick = () => { $('info').close(); title(); };
$('home').onclick = title;
$('advance').onclick = advance;
$('next').onclick = next;
$('wire').onclick = () => stamp(true);
$('pass').onclick = () => stamp(false);
$('inspect').onclick = inspect;
$('documents').onclick = e => {
  const btn = clickedButton(e);
  if (btn) { openDoc(Number(btn.dataset.doc)); sound('paper'); }
};
documents.forEach((paper, i) => {
  paper.onclick = e => {
    const btn = clickedButton(e);
    if (!btn || !at('review')) return;
    if (btn.dataset.field) { openDoc(i); pick(btn.dataset.field); }
    else turn(paper, Number(btn.dataset.page) - tabs[i], e.detail === 0);
  };
});
const resetInput = bindDeskInput(game, { navigate, turn, shortcut, refuse: () => sound('refuse') });
function shortcut(key, event) {
  if (key === 'escape' && playing()) {
    event.preventDefault(); // Don't dismiss the menu on the same Escape that opens it.
    return showInfo();
  }
  if (at('title') && key === 'p') start(selection, false);
  else if (at('review')) {
    if (key === 'w' || key === 'p') stamp(key === 'w');
    else if (key === 'i') inspect();
    else if (['1','2','3'].includes(key)) {
      const index = Number(key) - 1;
      openDoc(index);
      focusPage(documents[index]);
      sound('paper');
    }
  } else if (key === 'n' && at('verdict')) next();
  else if (key === 'n' && at('ledger')) advance();
}

const nonPassive = { passive: false };
for (const event of ['gesturestart', 'gesturechange', 'gestureend']) game.addEventListener(event, e => e.preventDefault(), nonPassive);
// Only canvas surfaces need an extra Safari double-tap guard. Never cancel
// touchstart/end on a button, its SVG/text descendants, or scrolling menus.
for (const surface of game.querySelectorAll('canvas')) {
  let last = -Infinity;
  surface.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault(); }, nonPassive);
  surface.addEventListener('touchend', e => {
    if ((e.timeStamp - last) / 1000 < tuning.doubleTapZoomSec) e.preventDefault();
    last = e.timeStamp;
  }, nonPassive);
}
function redraw() {
  if (playing()) {
    drawFounder($('founder'), deal.face, false); drawAngel($('angel'), reaction);
  } else drawOffice($('office'));
}
new ResizeObserver(redraw).observe(game);
lifecycle(() => {
  resetInput(); silence();
  if (playing() && !$('info').open) showInfo();
}, redraw);
syncMotion(); audioButton(); title();
const boards = Object.fromEntries(weekIds.map(w => [boardFor(w, false), `Week ${w} · net carry`]));
boards['streak-v1'] = 'Endless · best streak';
progress.mount({ hosts: [$('labs')], boards, describe: formats['decks-please'].describe,
  formatScore: (n, id) => id === 'streak-v1' ? `${n} deals` : money(n),
  apply(d) { selection = d.unlocked; savedMenu(); },
});
