import { createProgress, lifecycle, storage } from '../../progress.js';
import {
  rider, cue, balance, step, cancelOllie, olliePower, clamp, course, STEP, MAX_CARVE, LAND_SPEED,
  bestOf, records, timeScore, timeLabel,
} from './course.js';
import { controls } from './input.js';
import { tuning } from './tuning.js';
import { Effects } from './audio.js';
import { basin } from './net.js';

const $ = id => document.getElementById(id);
const say = (id, str) => {
  if ($(id).textContent !== str) $(id).textContent = str;
};
const audio = new Effects(storage.get('million-jump.muted') !== 'yes');
const progress = createProgress('million-jump', records);
const coarse = matchMedia('(pointer: coarse)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let effectsOn = storage.get('million-jump.effects') !== 'off';
const choices = Array.from($('styles').children);
const ticks = course.slice(1).map(() => $('ticks').appendChild(document.createElement('i')));
const airInset = `${50 * (1 - LAND_SPEED / MAX_CARVE)}%`;
const calls = { go: 'Go!', perfect: 'Perfect!', clean: 'Clean!', edge: 'Edge save!', win: 'Clean run!', combo: 'Full combo!' };
const advice = {
  late: 'Missed the edge. Release a little sooner.',
  short: 'Came up short. Hold longer or pop later.',
  long: 'Overshot it. Pop earlier or tap for less air.',
  edge: 'Clipped the rim. Keep all four wheels inside.',
  balance: 'Slipped out. Ease off early and avoid leaning downhill.',
};
let view,
  live,
  screen,
  run = 0,
  me,
  countdown,
  last,
  lastSent,
  elapsed,
  clock = 0,
  noticeTimer;
let pendingDrop = false;
const input = controls(command, () => audio.unlock(), () => cancelOllie(me));
function notice(message) {
  say('notice', message);
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    $('notice').hidden = true;
  }, 3200);
}
function soundIcon() {
  $('sound').setAttribute('aria-pressed', String(audio.enabled));
  $('sound')
    .querySelector('use')
    .setAttribute('href', audio.enabled ? '#volume' : '#quiet');
}
function syncEffects() {
  const enabled = effectsOn && !reducedMotion.matches;
  document.body.dataset.effects = enabled ? 'on' : 'off';
  const button = $('effects');
  button.setAttribute('aria-pressed', String(enabled));
  button.disabled = reducedMotion.matches;
  button.title = button.disabled ? 'FX off · System reduced motion' : button.getAttribute('aria-label');
  audio.reducedMotion = !enabled;
  if (view) view.reducedMotion = !enabled;
}
function record(data) {
  $('record').hidden = !data.best;
  say('record', records.describe(data));
}
function presence(n) {
  if (!n) $('labels').replaceChildren();
  $('presence').classList.toggle('online', !!n);
  say('live', n ? `${n} live` : 'Solo');
}
function show(name) {
  screen = document.body.dataset.screen = name;
  for (const id of ['title', 'hud', 'paused', 'result']) $(id).hidden = id !== (name === 'play' ? 'hud' : name);
  for (const id of ['rank', 'help']) $(id).hidden = name !== 'title';
  for (const id of ['pause', 'restart']) $(id).hidden = name !== 'play';
  $('effects').hidden = name === 'play';
  last = 0;
  input.clear();
  audio.rolling(null);
  if (name === 'paused') live?.leave();
  else if (!document.hidden) live?.enter();
}
function menu(style) {
  run++;
  me = { ...rider(style), state: 'ready' };
  choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === style)));
  show('title');
  progress.menu();
  record(progress.data);
}
function drop(retry) {
  run++;
  me = rider(me.style);
  countdown = retry ? 0 : 0.96;
  elapsed = 0;
  lastSent = -Infinity;
  show('play');
  progress.start('clean-v1');
  audio.reset();
  audio.hit(retry ? 'go' : 'tick');
  hud();
}
function finish() {
  const won = me.state === 'win',
    ms = Math.round(me.time * 1000);
  const best = bestOf(progress.data, me);
  // The simulation can enter a terminal state only once. Network callbacks,
  // re-opening the board and retries never finalize or republish a run.
  progress.finish(won ? timeScore(ms) : null, best);
  record(best);
  $('result').classList.toggle('won', won);
  say('verdict', won ? 'Stuck it!' : 'Wipeout!');
  say('finish', `${me.count}/8  ·  ${timeLabel(ms)}`);
  $('chainBest').hidden = me.bestStreak < 2;
  say('chainBest', `Best streak ×${me.bestStreak}`);
  say('hint', won ? `Personal best  ·  ${timeLabel(best.ms)}` : advice[me.reason]);
  input.clear();
}
function command(id) {
  if (id === 'close') return $('guide').close();
  if (document.querySelector('dialog[open]')) return;
  if (id === 'sound') {
    audio.toggle();
    soundIcon();
    storage.set('million-jump.muted', audio.enabled ? 'no' : 'yes');
    return;
  }
  if (id === 'effects') {
    effectsOn = !effectsOn;
    storage.set('million-jump.effects', effectsOn ? 'on' : 'off');
    syncEffects();
    return;
  }
  if (id === 'help') return $('guide').showModal();
  if (id === 'rank' || id === 'scores') {
    if ($('labs-open')) $('labs-open').click();
    else notice('Leaderboard unavailable · Free skate is open');
    return;
  }
  const style = choices.findIndex(b => b.id === id);
  if (style !== -1 && screen === 'title') return menu(style);
  if (!view) {
    if (id === 'play' || id === 'restart') {
      pendingDrop = true;
      $('play').setAttribute('aria-busy', 'true');
      $('play').firstChild.textContent = 'Loading…';
    }
    return;
  }
  if (id === 'home' || id === 'quit') return menu(me.style);
  if (['restart', 'retry', 'play', 'again', 'quick'].includes(id)) return drop(screen !== 'title');
  if (id === 'pause' && screen === 'play') {
    say('split', `${me.count}/8  ·  ${timeLabel(Math.round(me.time * 1000))}`);
    show('paused');
  }
  if (id === 'resume' && screen === 'paused') {
    show('play');
    hud();
  }
}
function callout() {
  if (countdown) return String(Math.ceil(countdown / 0.32));
  if (me.state === 'win') return me.age >= 0.92 ? '' : me.streak === 8 ? 'combo' : 'win';
  if (me.time < 0.35) return 'go';
  return me.landing && me.time - me.landing.time < 0.56 ? me.landing.grade : '';
}
function hud() {
  const air = me.state === 'air',
    done = me.state === 'win' || me.state === 'fall';
  $('hud').dataset.state = me.state;
  $('hud').dataset.run = String(run);
  $('drive').hidden = done;
  $('quick').hidden = !done;
  const power = olliePower(me);
  $('drive').style.setProperty('--charge', `${100 * power}%`);
  say('count', String(me.count));
  ticks.forEach((tick, i) => {
    tick.classList.toggle('lit', i < me.count);
    tick.classList.toggle('chain', i < me.count && i >= me.count - me.streak);
  });
  say('timer', me.time.toFixed(3));
  say('kmh', String(countdown || done ? 0 : Math.round(me.speed * 3.6)));
  $('speed').classList.toggle('boost', !done && !!me.landing && me.streak > 0 && me.impact > 0);
  const call = callout();
  if ($('feedback').dataset.call !== call) $('feedback').dataset.call = call;
  say('grade', calls[call] || call);
  say('streak', call && me.streak > 1 ? `×${me.streak} streak!` : '');
  if (done) return;
  const { ready, left, dx, cross, reach, latest } = cue(me);
  if (air) {
    // The needle shows lateral momentum, not stick position. A green label
    // also requires a safe lean for the bank we're about to touch down on.
    const { stable } = balance(course[me.count + 1], me);
    $('zone').style.left = $('zone').style.right = airInset;
    $('needle').style.left = `${50 * (1 + me.vx / MAX_CARVE)}%`;
    const easeOff = !stable || (me.count < 2 && Math.abs(input.keys.steer) > 0.4);
    $('meter').classList.toggle('hot', !easeOff);
    say('cue', cross ? (dx > 0 ? 'Right →' : '← Left') : easeOff ? 'Ease off' : 'Balanced');
    const next = me.buffer ? 'Ollie queued' : power === 1 ? 'Ollie charged' : 'Charge next ollie';
    say('tip', cross ? 'Steer across' : easeOff ? 'Slow your slide' : me.count < 7 ? next : 'Stick the dock');
    return;
  }
  const p = course[me.count],
    length = Math.min(6, p.length);
  $('zone').style.left = `${100 * (1 - clamp(reach / length))}%`;
  $('zone').style.right = `${100 * clamp(latest / length)}%`;
  $('needle').style.left = `${100 * clamp(1 - left / length)}%`;
  $('meter').classList.toggle('hot', ready);
  let prompt = coarse.matches ? 'Hold ollie' : 'Hold space';
  if (input.keys.hold) prompt = me.charge === 1 ? 'Charged' : 'Charging';
  if (ready) prompt = input.keys.hold ? 'Release!' : 'Tap now!';
  say('cue', prompt);
  const bank = p.normal.x < 0 ? '← Bank pulls left' : 'Bank pulls right →';
  const pop = me.count === 0 ? 'Then flick right' : me.count === 1 ? 'Then flick left' : 'Pop off the edge';
  say('tip', ready ? pop : p.normal.x ? bank : 'Release in green');
}
function tick(keys) {
  if (countdown) {
    const before = Math.ceil(countdown / 0.32);
    countdown = Math.max(0, countdown - STEP);
    if (before !== Math.ceil(countdown / 0.32)) audio.hit(countdown ? 'tick' : 'go');
    return;
  }
  const event = step(me, keys);
  if (event) audio.hit(event, me);
  if (event === 'slip' || event === 'win') finish();
  if (!audio.reducedMotion && me.state === 'win' && me.age >= 1.45 && me.age - STEP < 1.45) audio.hit('bump');
  if (me.age >= (me.state === 'win' ? 2.45 : 0.92)) {
    show('result');
    progress.menu();
  }
}
function field(now) {
  const skaters = [];
  const peers = live?.peers;
  for (const tag of [...$('labels').children]) if (!peers?.has(Number(tag.dataset.seat))) tag.remove();
  if (peers)
    for (const [seat, peer] of peers) {
      const pose = peer.sample(now);
      if (!pose) continue;
      if (!peer.tag) {
        peer.tag = document.createElement('b');
        peer.tag.dataset.seat = seat;
        $('labels').append(peer.tag);
      }
      skaters.push({ name: peer.name, pose, tag: peer.tag });
    }
  return skaters;
}
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const dt = last ? clamp((now - last) / 1000, 0, tuning.timedInput.maxCatchUpSec) : 0;
  if (screen !== 'play' && last && dt < 1 / 24) return;
  last = now;
  if (screen === 'paused') return;
  clock += dt;
  if (screen === 'play') {
    elapsed += dt;
    while (elapsed >= STEP && screen === 'play') {
      elapsed -= STEP;
      tick(input.sample(now / 1000 - elapsed));
    }
    hud();
    audio.rolling(countdown ? null : me);
    view.adapt(dt);
  }
  if (now - lastSent >= 100 || !lastSent) {
    lastSent = now;
    live?.send(me, run);
  }
  view.frame(me, field(now), clock, screen === 'title');
}
function suspend() {
  command('pause');
  live?.leave();
  input.clear();
  audio.rolling(null);
}
function foreground() {
  last = 0;
  if (screen !== 'paused') live?.enter();
}
async function start() {
  soundIcon();
  menu(0);
  const [{ View }] = await Promise.all([import('./view.js'), $('logo').decode()]);
  view = new View($('scene'), $('logo'));
  syncEffects();
  reducedMotion.addEventListener('change', syncEffects);
  $('play').removeAttribute('aria-busy');
  $('play').firstChild.textContent = 'Drop in ';
  view.frame(me, [], 0, true);
  $('scene').dataset.engine = 'webgl2';
  window.addEventListener('resize', () => {
    view.resize();
    last = 0;
    if (screen === 'paused') view.frame(me, [], clock, false);
  });
  $('scene').addEventListener('webglcontextlost', suspend);
  lifecycle(suspend, foreground);
  requestAnimationFrame(frame);
  if (pendingDrop && !document.hidden) drop(false);
  progress.mount({
    hosts: [$('host')],
    boards: { 'clean-v1': 'Fastest clean 8/8' },
    describe: records.describe,
    formatScore: score => timeLabel(timeScore(score)),
    apply: record,
    ready(client) {
      live = basin(client, presence);
      foreground();
    },
  });
}
start().catch(() => {
  $('play').removeAttribute('aria-busy');
  $('play').firstChild.textContent = 'Reload ';
  $('play').onclick = () => location.reload();
  say('notice', 'Unable to start. Check WebGL 2 and your connection, then reload.');
  $('notice').hidden = false;
});
