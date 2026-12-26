import { lettering, logo } from './lettering.js';
import { parts } from './rail.js';
import { railLimit } from '../../progress.js';
import { sweet } from './ride.js';
import { lean } from './tuning.js';
import { drawGarage } from './garage.js';

export const $ = (id) => document.getElementById(id);
const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#${id}"/></svg>`;
const button = (action, label, symbol, primary = false, extra = '') =>
  `<button class="slab ${primary ? 'primary' : ''} ${extra}" aria-label="${label}" data-action="${action}">${icon(symbol)}<span>${lettering(label)}</span></button>`;
const title = (label, action = 'back') =>
  `<div class="heading"><h2>${lettering(label)}</h2><button class="round" data-action="${action}" aria-label="Close">${icon('close')}</button></div>`;
const touch = matchMedia('(pointer:coarse)');
const diagrams = {
  straight: 'M5 29L65 7M14 26V37M55 11V22M8 36L20 38M49 20L61 23',
  curve: 'M4 28Q22 1 65 11M11 21V34M55 10V23M5 33L17 36M49 22L61 24',
  bend: 'M4 28C-1 3 72 36 65 6M10 20V34M55 19V30M4 33L16 35M49 29L61 31',
  runway: 'M5 25L44 5 65 15 25 36ZM5 25V30L25 41 65 20V15M20 17L40 28M33 11L52 21',
  wax: 'M14 15L39 5 55 13 30 24ZM14 15V29L30 38 55 26V13M30 24V38M59 29V39M54 34H64M13 3V11M9 7H17',
};
function item(id, data) {
  const part = parts[id],
    full = part.length && data.extensions.length >= railLimit,
    installed = full || (!part.length && data[id]);
  return `<button class="part ${data.pipe < part.cost ? 'poor' : ''}" data-action="buy" data-id="${id}" ${installed ? 'disabled' : ''}>
    <svg class="diagram" viewBox="0 0 70 44"><path d="${diagrams[id]}"/></svg>
    <span>${part.name}<small>${part.length ? `<b>+${part.length} ft</b> · ` : ''}${part.note}</small></span>
    <strong>${full ? 'MAX' : installed ? icon('tick') : icon('pipe') + part.cost}</strong></button>`;
}
const section = (title, body) => `<div><h3>${title}</h3>${body}</div>`;
function workshop(data) {
  return `${title('Workshop', 'home')}
    <div class="shopGrid">
    ${section('Build rail', ['straight', 'curve', 'bend'].map((id) => item(id, data)).join(''))}
    ${section('Upgrades', ['runway', 'wax'].map((id) => item(id, data)).join('') + '<p id="feedback" role="status">Grind farther to earn more Pipe.</p>')}
    </div>${button('start', 'Skate', 'play', true)}`;
}
function garage(job) {
  return `${title(job.part.name)}
    <div class="steps"><b>1 · Cut</b><b>2 · Weld</b><b>3 · Install</b></div>
    <div class="workArea"><canvas id="bench" data-game-controls width="960" height="500" aria-label="Fabrication bench"></canvas>
    <div class="operation"><div id="caption"></div><div class="track"><i id="workDone"></i></div>
    <div id="operate"></div></div></div>`;
}
function summary(result, data) {
  const { ft, clear, reward, record } = result;
  const available = data.pipe >= parts.straight.cost;
  return `${title(clear ? 'Rail cleared!' : 'Bailed!', 'home')}
    <div class="results"><div class="score">${lettering(ft + ' FT')}
      <div class="record">${icon('trophy')}${record ? 'New best' : 'Best'} · ${data.best} ft</div></div>
    <div class="breakdown">
      <div>Distance <b>+${reward.base}</b></div><div>Length bonus <b>+${reward.length}</b></div>
      <div>Curve bonus <b>+${reward.curves}</b></div><div>Clear bonus <b>+${reward.bonus}</b></div>
      <div class="earned">${icon('pipe')} Pipe earned <b>+${reward.total} ft</b></div>
    </div></div>
    <div class="split">${button('start', 'Skate Again', 'retry', true)}
    ${button('workshop', 'Workshop', 'tools', false, available ? 'afford' : '')}</div>
    ${available ? '<p class="ready">Enough Pipe to build more rail!</p>' : ''}`;
}
function help() {
  return `${title('How to play', 'home')}
    <div class="rules">
      ${section('01 · Push & ollie', 'Hold the screen or <b>Space / ↑</b> to push. Release in the green zone to jump onto the rail with a speed boost.')}
      ${section('02 · Balance', 'Tap either side or <b>← → / A D</b> for a nudge, even just before landing. Hold or drag to lean into turns. Keep the needle centered.')}
      ${section('03 · Extend the trail', 'Grind for Pipe. Clear the rail for a bonus. In the workshop, hold to cut and weld, then install your new section.')}
      <p><b>R</b> Retry &nbsp; · &nbsp; <b>W</b> Workshop &nbsp; · &nbsp; <b>Esc</b> Pause</p>
    </div>${button('start', 'Play', 'play', true)}`;
}
function paused() {
  return `${title('Paused', 'resume')}<div class="choices">${button('resume', 'Resume', 'play', true)}${button('start', 'Retry', 'retry')}${button('workshop', 'Workshop', 'tools')}</div><button class="link" data-action="home">Back to title</button>`;
}
export function initUI() {
  $('gauge').style.setProperty('--green-start', `${sweet[0] * 100}%`);
  $('gauge').style.setProperty('--green-end', `${sweet[1] * 100}%`);
  document.querySelector('h1').innerHTML = logo();
  document.querySelectorAll('[data-text]').forEach((el) => {
    el.innerHTML = lettering(el.dataset.text);
  });
}
export function refresh(data, rail) {
  $('pipeStock').textContent = data.pipe + ' FT';
  $('railStock').textContent = rail.length + ' FT';
  $('best').textContent = data.best + ' FT';
  $('sound').setAttribute('aria-label', data.muted ? 'Unmute sound' : 'Mute sound');
  $('sound')
    .querySelector('use')
    .setAttribute('href', data.muted ? '#silent' : '#audio');
}
export function show(screen, data, rail, job, result) {
  const titleScreen = screen === 'title',
    play = screen === 'play',
    panel = !titleScreen && !play;
  $('game').dataset.screen = screen;
  $('title').hidden = !titleScreen;
  $('help').hidden = !titleScreen;
  $('stock').hidden = play;
  $('pauseGame').hidden = !play;
  $('motion').hidden = screen !== 'help' && screen !== 'paused';
  $('hud').hidden = !play;
  $('panel').hidden = $('scrim').hidden = !panel;
  $('total').textContent = '/ ' + rail.length + ' FT';
  refresh(data, rail);
  if (panel) {
    const view = {
      workshop: () => workshop(data),
      fabrication: () => garage(job),
      summary: () => summary(result, data),
      help,
      paused,
    };
    $('card-content').parentElement.className = `card ${screen}`;
    $('card-content').innerHTML = view[screen]();
  } else $('card-content').replaceChildren();
}
export function jobStep(job) {
  const { part, phase, next } = job;
  const buttons = $('operate'),
    steps = document.querySelectorAll('.steps b');
  const index = phase === 'cut' ? 0 : phase === 'weld' ? 1 : 2;
  steps.forEach((el, i) => el.classList.toggle('active', i <= index));
  const caption = $('caption');
  if (index < 2) {
    caption.innerHTML = phase === 'cut' ? 'Cut the steel pipe' : 'Weld the feet & joint';
    if (!buttons.children.length) {
      buttons.innerHTML = button('hold', 'Hold to cut', 'bolt', true);
      buttons.firstElementChild.setAttribute('data-game-controls', '');
    }
    const label = phase === 'cut' ? 'Hold to cut' : 'Hold to weld';
    buttons.firstElementChild.setAttribute('aria-label', label);
    buttons.querySelector('span').innerHTML = lettering(label);
    if (!touch.matches) caption.innerHTML += '<small>Hold Space or press below</small>';
  } else {
    caption.innerHTML = `${phase === 'install' ? 'Forest trail' : 'Rail installed!'}<strong>${next.length - part.length} ft → ${next.length} ft</strong>`;
    buttons.innerHTML =
      phase === 'install'
        ? button('install', 'Install', 'tools', true)
        : `<div class="split">${button('start', 'Skate', 'play', true)}${button('workshop', 'Workshop', 'tools')}</div>`;
  }
}
export function fabrication(job, working, time) {
  const { phase, progress } = job;
  $('workDone').style.transform =
    `scaleX(${phase === 'cut' ? progress * 0.4 : phase === 'weld' ? 0.4 + progress * 0.4 : phase === 'install' ? 0.8 : 0.8 + 0.2 * Math.min(1, job.age * 1.45)})`;
  drawGarage($('bench'), job, working, time);
}
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
function label(id, value) {
  const el = $(id);
  if (el.dataset.label !== value) {
    el.dataset.label = value;
    el.innerHTML = value ? lettering(value) : '';
  }
}
export function hud(run) {
  const { speed, ft, phase, tilt, segment } = run;
  const runway = phase === 'runway',
    grind = phase === 'grind';
  text('speed', Math.round(speed * 0.681818));
  text('distance', Math.floor(ft));
  text(
    'current',
    runway ? 'Runway' : grind ? (segment.multiplier > 1 ? segment.multiplier + '× Pipe' : '50-50 grind') : ''
  );
  $('covered').style.transform = `scaleX(${ft / run.rail.length})`;
  $('steer').hidden = !grind && !run.acceptingLean;
  const arrows = $('steer').children;
  arrows[0].classList.toggle('on', run.input < -lean.arrowThresholdRatio);
  arrows[1].classList.toggle('on', run.input > lean.arrowThresholdRatio);
  $('guide').hidden = !runway && !grind;
  $('guide').classList.toggle('launch', runway);
  $('guide').classList.toggle('danger', grind && Math.abs(tilt) > lean.dangerTiltRatio);
  let prompt = 'Balance';
  if (runway) {
    prompt = !run.pushing ? 'Hold to push' : run.inGreen ? 'Release!' : 'Get ready';
  } else if (grind) {
    const curve = run.rail.curve(ft + speed * lean.turnPreviewSec);
    if (Math.abs(curve) > lean.turnThresholdPerFt) prompt = curve > 0 ? 'Right turn' : 'Left turn';
  }
  label('prompt', prompt);
  $('needle').style.left = (runway ? run.progress : 0.5 + 0.5 * tilt) * 100 + '%';
  text(
    'hint',
    runway
      ? (touch.matches ? 'Hold anywhere' : 'Hold Space or ↑') + ' · Release on green'
      : (touch.matches ? 'Tap, drag or hold' : '← → or A / D') + ' to balance'
  );
  const cue = phase === 'ollie' || run.noticeTime > 0 ? run.notice : '';
  label('cue', phase === 'bail' ? 'Bailed!' : phase === 'clear' ? 'Rail cleared!' : cue);
}
