import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, F, clamp } from './tuning.js';
import { ERAS, SHOTS, eraOf, loopOf } from './eras.js';
import { Game } from './game.js';
import { Bot } from './bot.js';
import { Renderer } from './render.js';
import { LOOKS } from './sky.js';
import { COATS } from './art.js';
import { Input, DEFAULT_KEYS, ACTIONS, keyName } from './input.js';
import { Sound } from './audio.js';
import { Link } from './net.js';
import { records, merge } from './records.js';

const $ = id => document.getElementById(id);
const body = document.body;
const params = new URLSearchParams(location.search);
const fmt = n => Math.round(n).toLocaleString('en-US');
const STEP = 1 / T.stepHz;

// ------------------------------------------------------------------ prefs
const PREF_KEY = 'time-pilot.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { music: 0.6, sfx: 0.8, muted: false, captions: false, autofire: 'auto', steer: 'direct', mouseAim: true, assist: true,
  shake: calm ? 0 : 0.7, flash: calm ? 0.3 : 0.8, rumble: true, hints: true, quality: 'auto', shield: false, speed: 1, keys: { ...DEFAULT_KEYS } };
const prefs = { ...DEFAULTS, keys: { ...DEFAULT_KEYS } };
function loadPrefs() {
  const saved = read(PREF_KEY);
  if (!saved || typeof saved !== 'object') return;
  for (const k in DEFAULTS) {
    if (k === 'keys') { for (const a in DEFAULT_KEYS) if (typeof saved.keys?.[a] === 'string' && saved.keys[a].length < 24) prefs.keys[a] = saved.keys[a]; }
    else if (typeof saved[k] === typeof DEFAULTS[k]) prefs[k] = typeof saved[k] === 'number' ? clamp(saved[k], k === 'speed' ? 0.7 : 0, 1) : saved[k];
  }
}
const savePrefs = () => storage.set(PREF_KEY, JSON.stringify(prefs));

const view = new Renderer($('sky'));

if (params.get('trailer') === '1') {
  body.classList.add('trailer');
  $('title').hidden = true;
  import('./trailer.js').then(m => m.boot(view));
} else boot();

function boot() {
  loadPrefs();
  // `?quick=1` shortens waves for automated flow tests; such runs are never recorded.
  const quick = params.get('quick') === '1';
  const demo = params.get('demo') === '1';
  const progress = createProgress('time-pilot', records);
  const sound = new Sound(prefs);
  const input = new Input($('game'), { stick: $('stick'), knob: $('knob'), fire: $('btn-fire'), roll: $('btn-roll') }, prefs);

  let screen = 'title', game, attract, attractBot, link = null, run = null, startEra = 0;
  let runs = 0;
  let acc = 0, last = performance.now(), stop = 0, slow = 0, shown = 0;
  const pilotBot = demo || quick ? new Bot(11) : null;

  // ---------------------------------------------------------------- layout
  let autoLow = false, sight = null;
  function resize() {
    view.opts.quality = prefs.quality === 'low' || (prefs.quality === 'auto' && autoLow) ? 0.5 : 1;
    view.resize(innerWidth, innerHeight, devicePixelRatio || 1);
    sight = { x: (view.W / 2 / view.base) - 10, y: (view.H / 2 / view.base) - 10 };
    if (game) game.sight = sight;
    view.textScale = Math.max(1, 0.95 / (view.base / view.dpr));
    frameAttract();
  }
  // On the title screen the attract pilot flies beside the menu.
  function frameAttract() {
    const wide = screen === 'title' && innerWidth >= 900 && innerHeight >= 560;
    view.offset.x = wide ? -(((Math.max(innerWidth * 0.06, 24) + 440) / 2 + 40) * view.dpr) / view.base : 0;
  }
  function applyPrefs() {
    view.opts.shake = prefs.shake; view.opts.flash = prefs.flash;
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute sound' : 'Mute sound');
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    sound.apply();
    syncTouch();
    resize();
  }
  function syncTouch() {
    const touch = input.mode === 'touch';
    body.classList.toggle('touch', touch);
    $('touch').hidden = !(touch && screen === 'play');
    $('btn-fire').hidden = input.auto;
  }
  input.onMode = syncTouch;
  addEventListener('resize', resize);

  // ---------------------------------------------------------------- screens
  function show(next) {
    screen = next;
    body.dataset.screen = next;
    $('title').hidden = next !== 'title';
    $('paused').hidden = next !== 'paused';
    $('over').hidden = next !== 'over';
    $('hud').hidden = next === 'title';
    input.enabled = next === 'play';
    frameAttract();
    input.clear();
    game?.clearInput();
    syncTouch();
    const focus = { title: 'play', paused: 'resume', over: 'again' }[next];
    if (focus && input.mode !== 'touch') $(focus).focus({ preventScroll: true });
    if (next === 'play') document.activeElement?.blur?.();
  }

  function newAttract(era = Math.floor(Math.random() * 5)) {
    attract = new Game({ seed: (Math.random() * 1e6) | 0, stage: era, god: true });
    attract.world.setPhase('wave');
    attract.world.squadT = 1; attract.world.rescueT = 3;
    attractBot = new Bot(5);
    for (let i = 0; i < 240; i++) attract.step(1 / 60, attractBot.think(attract, 1 / 60));
    attract.fx.length = 0;
    view.hideHud = true;
    view.reset(attract);
  }

  function drawTitle() {
    const d = progress.data;
    if (startEra > d.era) startEra = 0;
    const tl = $('timeline');
    tl.replaceChildren(...ERAS.map((e, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.textContent = e.year; b.disabled = i > d.era;
      b.title = i > d.era ? `Reach ${e.year} to start here` : `Start a solo run in ${e.year}`;
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(i === startEra));
      b.onclick = () => { startEra = i; sound.play('click'); drawTitle(); if (attract.world.stage % 5 !== i) newAttract(i); };
      li.append(b); return li;
    }));
    $('solo').textContent = startEra ? `Practice from ${ERAS[startEra].year}` : 'Solo run';
    const bits = [];
    if (d.best) bits.push(`Best ${fmt(d.best)}`);
    if (d.squad) bits.push(`Squadron ${fmt(d.squad)}`);
    if (d.rescues) bits.push(`${fmt(d.rescues)} rescued`);
    $('record').textContent = startEra ? 'Practice runs are not ranked.' : bits.join('  ·  ') || 'Reach later eras to practise from them.';
  }

  function toTitle() {
    link?.leave();
    game = null; run = null;
    progress.menu();
    newAttract(startEra || undefined);
    drawTitle();
    show('title');
    sound.music('title', 1);
  }

  // ---------------------------------------------------------------- run
  function start(squad) {
    link?.leave();
    const era = squad ? 0 : startEra;
    const speed = squad ? 1 : prefs.speed;
    game = new Game({ stage: era, shield: prefs.shield, quota: quick ? 4 : 0, lives: quick ? 1 : T.startLives, god: demo });
    const assisted = prefs.shield || speed < 1;
    run = { squad, era, speed, ranked: !assisted && !era && !quick && !demo, done: false, prevBest: squad ? progress.data.squad : progress.data.best, reached: era };
    game.sight = sight;
    progress.start(squad ? 'squadron-v1' : 'solo-v1');
    view.hideHud = false; view.zoom = 1;
    view.reset(game);
    acc = stop = slow = 0; shown = 0;
    hints.reset();
    $('banner').className = ''; $('caption').textContent = '';
    $('roster').replaceChildren(); hudCache.clear();
    hud(0);
    setData('runs', ++runs);
    show('play');
    sound.play('start');
    if (squad) { if (link) link.play(game); else mountOnline(); }
    netStatus();
  }

  function pause() {
    if (screen !== 'play') return;
    const coop = game.coop;
    link?.leave();
    hud(0);
    $('pause-note').textContent = coop ? 'You left the squadron. Resume to drop back in.' : `${game.era.year} · ${game.era.name}. ${goalText(game)}.`;
    show('paused');
    sound.music(null);
  }
  function resume() {
    if (screen !== 'paused') return;
    show('play');
    last = performance.now();
    if (run.squad) link?.play(game);
    netStatus();
  }

  function finish(quit = false) {
    if (!run || run.done) return;
    run.done = true;
    link?.leave();
    hud(0);
    const g = game, score = g.score;
    const next = merge(progress.data, { score, squad: run.squad, ranked: run.ranked, stage: run.reached, rescues: g.stats.rescues });
    if (quick || demo) progress.finish(null);
    else progress.finish(run.ranked && score > 0 ? score : null, next);
    progress.menu();
    const isBest = run.ranked && score > run.prevBest;
    $('over-kicker').textContent = quit ? 'Run ended' : `Downed by ${causeText(g.cause)}`;
    $('over-title').textContent = isBest ? 'New record' : g.stats.bosses >= 5 ? 'Time master' : 'Game over';
    $('over-best').textContent = !run.ranked ? (run.era ? 'Practice run' : 'Unranked run') : isBest ? (run.prevBest ? `Previous best ${fmt(run.prevBest)}` : 'Your first record in the books') : `Best ${fmt(run.prevBest)}`;
    $('over-best').classList.toggle('new', isBest);
    const acc = g.stats.shots ? Math.round((g.stats.hits / g.stats.shots) * 100) : 0;
    const cells = [['Era', eraOf(run.reached).year + (loopOf(run.reached) ? ` +${loopOf(run.reached)}` : '')], ['Kills', g.stats.kills], ['Rescued', g.stats.rescues],
      ['Motherships', g.stats.bosses], run.squad ? ['Saves', g.stats.saves] : ['Formations', g.stats.squadrons], ['Accuracy', acc + '%']];
    $('stats').replaceChildren(...cells.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
    $('final').dataset.v = score;
    tally = { t: 0, to: score };
    $('final').textContent = fmt(quick ? score : 0);
    if (quick) tally = null;
    show('over');
    overAt = performance.now();
    sound.music(null);
  }
  let tally = null, overAt = 0;
  const causeText = c => ({ bullet: 'enemy fire', shell: 'cannon fire', bomb: 'a bomb', missile: 'a missile', rocket: 'a rocket', plasma: 'plasma fire', orb: 'a plasma orb', flak: 'flak' })[c] || c || 'the enemy';

  // ---------------------------------------------------------------- online
  let mounting = false;
  function mountOnline() {
    if (mounting || demo) return;
    mounting = true;
    progress.mount({
      hosts: [$('host-a'), $('host-b')],
      boards: { 'solo-v1': 'Solo · best score', 'squadron-v1': 'Squadron · best score' },
      describe: records.describe,
      apply: () => { if (screen === 'title') drawTitle(); },
      ready(client) {
        link = new Link(client, netStatus);
        if (screen === 'play' && run?.squad && !run.done) link.play(game);
      },
    });
  }
  function netStatus() {
    if (!run) return;
    let s = 'solo', text = 'Solo';
    if (run.squad) {
      s = link ? link.status : 'joining';
      const n = link?.count || 0;
      if (s === 'live') text = n > 1 ? `Squadron · ${n} pilots` : 'Live · waiting for wingmen';
      else if (s === 'joining' || s === 'idle') { text = navigator.onLine === false ? 'Offline · flying solo' : 'Connecting…'; if (!link && performance.now() > 8000) { s = 'offline'; text = 'Offline · flying solo'; } }
      else { s = 'offline'; text = 'Offline · flying solo'; }
    }
    $('net').dataset.s = s; $('net-text').textContent = text;
    body.dataset.live = String(s === 'live');
    body.dataset.pilots = String(s === 'live' ? link.count : 1);
  }

  // ---------------------------------------------------------------- HUD
  const hudCache = new Map(), rollFill = $('roll-gauge').querySelector('i');
  const setText = (id, v) => { v = String(v); if (hudCache.get(id) !== v) { hudCache.set(id, v); $(id).textContent = v; } };
  const setData = (k, v) => { v = String(v); if (body.dataset[k] !== v) body.dataset[k] = v; };
  function goalText(g) {
    const w = g.world;
    switch (w.phase) {
      case 'intro': case 'wave': return `${Math.max(0, w.quota - w.kills)} to go`;
      case 'warning': return 'Mothership approaching';
      case 'boss': return w.boss ? g.era.boss.name : 'Mothership';
      case 'clear': return 'Era cleared';
      default: return 'Warping';
    }
  }
  let bannerT = 0;
  function banner(kicker, title, sub = '', dur = 2.4, cls = '') {
    const b = $('banner');
    $('banner-kicker').textContent = kicker; $('banner-title').textContent = title; $('banner-sub').textContent = sub;
    b.className = ''; void b.offsetWidth;
    b.style.setProperty('--dur', dur + 's'); b.className = 'show ' + cls;
    clearTimeout(bannerT); bannerT = setTimeout(() => (b.className = ''), dur * 1000);
  }
  function eraBanner(g) {
    const e = g.era, loop = loopOf(g.world.stage);
    banner(loop ? `Loop ${loop + 1} · ${e.name}` : e.name, String(e.year), e.blurb, 2.6);
  }
  let capT = 0;
  function caption(text) {
    if (!prefs.captions) return;
    $('caption').textContent = text; clearTimeout(capT); capT = setTimeout(() => ($('caption').textContent = ''), 2200);
  }
  const side = (g, e) => { const dx = e.x - g.p.x, dy = e.y - g.p.y; return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'above' : 'below'; };

  const hints = {
    seen: new Set([read('time-pilot.hints-v1')].flat().filter(x => typeof x === 'string')), t: 0, queue: [],
    reset() { this.t = 0; this.queue = []; this.deaths = 0; this.nagged = false; $('hint').classList.remove('show'); },
    say(id, text, dur = 4, force = false) {
      if (!prefs.hints || demo || (!force && this.seen.has(id))) return;
      if (this.t > 0) { if (!this.queue.some(q => q[0] === id) && this.queue.length < 2) this.queue.push([id, text, dur, force]); return; }
      this.seen.add(id); storage.set('time-pilot.hints-v1', JSON.stringify([...this.seen]));
      $('hint').textContent = text; $('hint').classList.add('show'); this.t = dur;
    },
    update(dt, g) {
      if (this.t > 0 && (this.t -= dt) <= 0) { $('hint').classList.remove('show'); const q = this.queue.shift(); if (q) { this.t = 0; this.say(...q); } }
      const m = input.mode, w = g.world;
      const K = a => keyName(prefs.keys[a]);
      if (g.time > 0.6) this.say('steer', m === 'touch' ? 'Drag anywhere to steer. Your cannon fires on its own.' : m === 'pad' ? 'Steer with the left stick. Hold A to fire.' : `Steer with ${['up', 'left', 'down', 'right'].map(K).join(' ')} or the mouse. Hold ${K('fire')} or click to fire.`, 5);
      if (!input.auto && g.stats.shots === 0 && g.time > 7 && !this.nagged) { this.nagged = true; this.say('fire', m === 'touch' ? 'Hold Fire to shoot' : `Hold ${K('fire')} to shoot`, 4, true); }
      if (w.chutes.some(c => !c.owner) && g.time > 4) this.say('chute', 'Fly into the parachutist to rescue them', 4);
      if (w.enemies.some(e => e.squad && e.t > 1.5)) this.say('squad', '◆ Formation! Down all five for a 2,000 bonus', 4);
      if (g.time > 16 || this.deaths) this.say('roll', `${m === 'touch' ? 'Tap Roll' : m === 'pad' ? 'Press B' : m === 'mouse' ? 'Right-click' : `Press ${K('roll')}`} to roll through danger`, 4);
      if (w.shots.some(s => SHOTS[s.k].id === 'missile')) this.say('missile', 'Homing missile! Shoot it down or roll away', 3.5);
      if (g.coop && g.peers.size) this.say('coop', 'Stay near a wingman for a faster cannon. Catch them if they bail out.', 5);
    },
  };

  function hud(dt) {
    const g = game, w = g.world, p = g.p;
    if (shown !== g.score || !hudCache.has('score')) {
      const diff = g.score - shown;
      shown = diff < 0 || quick ? g.score : Math.min(g.score, shown + Math.max(10, Math.ceil(diff * Math.min(1, dt * 10))));
      setText('score', fmt(shown));
    }
    setText('best', fmt(Math.max(run.prevBest, run.ranked ? g.score : 0)));
    const lives = Math.max(0, g.lives);
    if (hudCache.get('lives') !== lives) {
      hudCache.set('lives', lives);
      $('lives').innerHTML = '<svg aria-hidden="true"><use href="#i-plane"/></svg>'.repeat(lives);
      $('lives').setAttribute('aria-label', `${lives} planes left`);
    }
    setText('era', g.era.year);
    const idx = w.stage % 5;
    if (hudCache.get('idx') !== idx) { hudCache.set('idx', idx); document.documentElement.style.setProperty('--accent', LOOKS[idx].ui); }
    const boss = w.phase === 'boss' && w.boss;
    const frac = boss ? w.boss.hp / w.boss.max : w.phase === 'wave' || w.phase === 'intro' ? w.kills / w.quota : w.phase === 'warning' ? 1 : 0;
    const pct = Math.round(clamp(frac, 0, 1) * 100);
    if (hudCache.get('pct') !== pct || hudCache.get('boss') !== !!boss) {
      if (hudCache.get('boss') !== !!boss) { $('progress').classList.toggle('boss', !!boss); $('progress-lag').style.transition = 'none'; requestAnimationFrame(() => ($('progress-lag').style.transition = '')); }
      hudCache.set('pct', pct); hudCache.set('boss', !!boss);
      $('progress-fill').style.width = pct + '%';
      $('progress-lag').style.width = boss ? pct + '%' : '0%';
      $('progress').setAttribute('aria-valuenow', pct);
      $('progress').setAttribute('aria-label', boss ? 'Mothership health' : 'Wave progress');
    }
    setText('goal', goalText(g));
    const rk = Math.round((1 - p.rollCd / T.rollCooldownSec) * 20) * 5;
    if (hudCache.get('roll') !== rk) {
      hudCache.set('roll', rk);
      rollFill.style.width = rk + '%';
      $('roll-gauge').classList.toggle('cool', rk < 100);
      $('btn-roll').style.setProperty('--p', rk + '%');
    }
    if ($('link-badge').hidden === p.link) $('link-badge').hidden = !p.link;

    // roster
    if (g.coop) {
      const me = w.pilots.get(g.me);
      const rows = [{ name: 'You', score: g.score, coat: me?.coat ?? 0, me: true, down: !p.alive }, ...[...g.peers.values()].map(q => ({ name: q.name, score: q.score || 0, coat: q.coat, down: !q.alive }))].sort((a, b) => b.score - a.score);
      const key = rows.map(r => r.name + r.score + r.down + r.coat).join();
      if (hudCache.get('roster') !== key) {
        hudCache.set('roster', key);
        $('roster').replaceChildren(...rows.map(r => {
          const li = document.createElement('li'), pip = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b');
          const c = COATS[r.coat % 4];
          li.className = (r.me ? 'me ' : '') + (r.down ? 'down' : ''); pip.className = 'pip'; pip.dataset.m = c.mark; pip.style.color = c.glow;
          n.textContent = r.name + (r.down ? ' (down)' : ''); n.style.color = c.glow; b.textContent = fmt(r.score);
          li.append(n, b, pip); return li;
        }));
      }
    } else if (hudCache.get('roster')) { hudCache.set('roster', ''); $('roster').replaceChildren(); }

    setData('score', g.score); setData('lives', lives); setData('era', g.era.year); setData('phase', w.phase);
    setData('kills', g.stats.kills); setData('coop', g.coop); setData('alive', p.alive); setData('peers', g.peers.size);
    setData('heading', Math.round((p.a * 180) / Math.PI)); setData('shots', g.stats.shots); setData('wave', w.kills);
  }

  const rumble = ms => { if (prefs.rumble && input.mode === 'touch' && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };
  const bump = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  function onEvent(e) {
    const g = game;
    view.handle(g, e);
    sound.event(e, g);
    const solo = !g.coop && F.hitStop;
    switch (e.type) {
      case 'phase':
        if (e.k === 0) { eraBanner(g); run.reached = Math.max(run.reached, e.v); }
        if (e.k === 2) { banner('Warning', g.era.boss.name, `${g.era.boss.title} approaching`, 2.8, 'warn'); caption('[Alarm] Mothership approaching'); rumble([60, 80, 60]); }
        if (e.k === 5 && !$('banner').classList.contains('show')) banner('Time warp', String(eraOf(g.world.stage + 1).year), '', 2.2, 'small');
        break;
      case 'kill':
        if (e.mine && !e.quiet) { if (e.k === 3) { if (solo) stop = T.hitStopHeavySec; rumble(40); } if (e.v >= 500) bump($('score'), 'bump'); }
        break;
      case 'rescue': case 'squadron': if (e.mine) { bump($('score'), 'bump'); rumble(25); } break;
      case 'refuse': bump($('roll-gauge'), 'no'); break;
      case 'death':
        hints.deaths++;
        if (solo) stop = T.hitStopDeathSec;
        rumble(180);
        if (g.coop) banner(e.last ? 'Last plane lost' : `${g.lives} left`, 'Bailed out', e.last ? 'Hold on for a wingman, or the next warp' : 'A wingman can catch you sooner', 2.6, 'small');
        else if (!e.last) banner(`Hit by ${causeText(e.cause)}`, g.lives === 1 ? 'Last plane' : `${g.lives} planes left`, '', 1.6, 'small');
        break;
      case 'respawn': if (e.saved) banner('', 'Back in action', '', 1.5, 'small'); break;
      case 'enrage': caption('[Mothership enraged]'); break;
      case 'charge': caption(`[Mothership charging · ${side(g, e)}]`); break;
      case 'bossDown':
        if (solo) stop = T.hitStopBossSec;
        if (!g.coop && F.slowMo) slow = T.bossSlowMoSec;
        rumble([80, 60, 200]);
        setTimeout(() => { if (game === g && screen === 'play') banner(`${g.era.year} cleared`, 'Victory', g.world.stage % 5 === 4 ? 'Every era saved. Time loops again…' : `${g.era.boss.name} destroyed`, 2.2); }, g.coop ? 2300 : 2900);
        caption('[Mothership destroyed]');
        break;
      case 'joined':
        run.reached = Math.max(run.reached, g.world.stage);
        banner('Squadron formed', String(g.era.year), 'Wingmen in your sky', 2.2, 'small');
        break;
      case 'left': if (screen === 'play') banner('', 'Flying solo', 'Your squadron has gone', 1.8, 'small'); break;
      case 'peerDown': caption('[Wingman down]'); break;
      case 'gameOver': finish(); break;
    }
  }

  // ---------------------------------------------------------------- loop
  let perfAcc = 0, perfN = 0, slowFrames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000);
    last = now;
    const dt = Math.min(raw, 0.1);
    input.padState = input.pollPad(onPad);

    if (screen === 'title') {
      tick(attract, dt, () => attractBot.think(attract, STEP), e => view.handle(attract, e));
      if (attract.time > 70 || attract.world.phase === 'warp') newAttract((attract.world.stage + 1) % 5);
      view.draw(attract, dt, acc / STEP);
      sound.update(null, false);
      return;
    }
    if (!game) return;
    if (screen === 'play') {
      // adaptive quality
      if (prefs.quality === 'auto' && !autoLow && raw < 0.5) {
        perfAcc += raw; perfN++;
        if (perfAcc > 2) { slowFrames = perfN / perfAcc < 40 ? slowFrames + 1 : 0; perfAcc = perfN = 0; if (slowFrames >= 2) { autoLow = true; resize(); } }
      }
      let sdt = dt * run.speed * (quick ? 2 : 1);
      if (stop > 0) { stop -= dt; sdt = 0; }
      else if (slow > 0) { slow -= dt; sdt *= slow > 0.3 ? T.bossSlowMoScale : 1 - (1 - T.bossSlowMoScale) * (slow / 0.3); }
      let inp = null;
      const g = game;
      tick(g, sdt, () => {
        inp = pilotBot ? autopilot(g, input.read()) : input.read();
        return inp;
      }, onEvent, quick ? 30 : T.maxCatchUpSteps);
      if (game !== g) return;
      link?.update(dt);
      if (inp && screen === 'play') hints.update(dt, g);
      if (prefs.captions) for (const s of g.world.shots) if (!s.cap && SHOTS[s.k].id === 'missile') { s.cap = true; if (Math.hypot(s.x - g.p.x, s.y - g.p.y) < 600) caption(`[Missile · ${side(g, s)}]`); }
      hud(dt);
      view.draw(g, stop > 0 ? dt * 0.15 : sdt, acc / STEP);
      sound.update(g, screen === 'play');
      return;
    }
    sound.update(null, false);
    if (screen === 'over') {
      if (!game.coop) tick(game, dt, () => IDLE, e => view.handle(game, e));
      view.draw(game, dt, 1);
      if (tally) {
        tally.t += dt;
        const k = Math.min(1, tally.t / 0.9);
        $('final').textContent = fmt(k < 1 ? Math.round((tally.to * (1 - (1 - k) ** 3)) / 10) * 10 : tally.to);
        if (k < 1 && tally.to) sound.play('tick'); else tally = null;
      }
    }
  }
  const IDLE = { aim: null, turn: 0, fire: false };
  // Demo and quick-test autopilot. Human input takes over briefly; a quick run ends itself in 1940.
  function autopilot(g, i) {
    if (!demo && (i.aim !== null || i.turn || i.firePressed || i.roll)) run.human = 1;
    if ((run.human = (run.human || 0) - STEP) > 0) return i;
    if (quick && g.stats.bosses >= 1) {
      g.opts.god = false;
      if (g.p.alive && g.world.phase === 'wave') { g.lives = 1; g.p.shield = 0; g.damage('bullet', g.p); }
      return IDLE;
    }
    g.opts.god = true;
    const o = { ...pilotBot.think(g, STEP) };
    pilotBot.input.roll = false;
    return o;
  }

  function tick(g, dt, read, handle, cap = T.maxCatchUpSteps) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < cap) {
      g.step(STEP, read());
      acc -= STEP; n++;
      if (g.fx.length) { const list = g.fx.splice(0); for (const e of list) handle(e); }
      if (stop > 0 && g === game) { acc = 0; break; }
    }
    if (n >= cap) acc = 0;
  }

  // ---------------------------------------------------------------- wiring
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { if (snd) sound.play(snd); fn(e); });
  click('play', () => start(true), null);
  click('solo', () => start(false), null);
  click('pause', pause);
  click('resume', resume);
  click('restart', () => { const s = run.squad; finish(true); start(s); }, null);
  click('quit', () => finish(true), 'back');
  click('again', () => { if (performance.now() - overAt > 500 || quick) start(run.squad); }, null);
  click('to-title', toTitle, 'back');
  const toggleMute = () => { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); };
  click('mute', e => { toggleMute(); e.currentTarget.blur(); });

  const openSheet = id => { syncSettings(); $(id).showModal(); };
  click('open-settings', () => openSheet('settings'));
  click('pause-settings', () => openSheet('settings'));
  click('open-help', () => openSheet('help'));
  click('pause-help', () => openSheet('help'));
  for (const d of document.querySelectorAll('dialog.sheet')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { binding = null; });
  }

  // settings
  let binding = null;
  const opts = [...document.querySelectorAll('[id^="o-"]')];
  for (const el of opts) {
    const k = el.id.slice(2);
    el.addEventListener('input', () => {
      prefs[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? el.value / 100 : typeof DEFAULTS[k] === 'number' ? +el.value : el.value;
      if ((k === 'music' || k === 'sfx') && prefs[k] > 0) prefs.muted = false;
      savePrefs(); applyPrefs();
    });
    el.addEventListener('change', () => sound.play('click'));
  }
  function syncSettings() {
    for (const el of opts) {
      const v = prefs[el.id.slice(2)];
      if (el.type === 'checkbox') el.checked = v; else if (el.type === 'range') el.value = Math.round(v * 100); else el.value = String(v);
    }
    $('binds').replaceChildren(...Object.keys(ACTIONS).map(a => {
      const b = document.createElement('button'), l = document.createElement('span'), k = document.createElement('kbd');
      l.textContent = ACTIONS[a]; k.textContent = binding === a ? 'Press a key' : keyName(prefs.keys[a]);
      b.className = binding === a ? 'wait' : ''; b.append(l, k);
      b.setAttribute('aria-label', `${ACTIONS[a]}: ${keyName(prefs.keys[a])}. Change key`);
      b.onclick = () => { binding = a; syncSettings(); };
      return b;
    }));
  }
  click('reset-keys', () => { prefs.keys = { ...DEFAULT_KEYS }; binding = null; savePrefs(); syncSettings(); });

  addEventListener('keydown', e => {
    if (binding) {
      e.preventDefault(); e.stopPropagation();
      if (e.code !== 'Escape') {
        const clash = Object.keys(prefs.keys).find(a => prefs.keys[a] === e.code);
        if (clash) prefs.keys[clash] = prefs.keys[binding]; // swap on conflict
        prefs.keys[binding] = e.code; savePrefs();
      }
      binding = null; syncSettings(); return;
    }
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pause(); }
      else if (screen === 'paused') { e.preventDefault(); resume(); }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyM' && !input.actionFor('KeyM')) toggleMute();
    if (screen === 'over' && e.code === 'KeyR') start(run.squad);
    if (screen === 'title' && e.code === 'Enter' && (document.activeElement === body || !document.activeElement)) start(true);
  }, true);

  function onPad(i) {
    if (document.querySelector('dialog[open]')) { if (i === 1) document.querySelector('dialog[open]').close(); return; }
    if (screen === 'play') {
      if (i === 9) pause();
      else if (i === 1 || i === 2 || i === 4 || i === 6) input.rollPressed = true;
      else if (i === 0 || i === 7) input.firePressed = true;
    } else if (screen === 'title') { if (i === 0 || i === 9) start(true); else if (i === 3) start(false); }
    else if (screen === 'paused') { if (i === 0 || i === 9 || i === 1) resume(); }
    else if (screen === 'over' && performance.now() - overAt > 800) { if (i === 0 || i === 9) start(run.squad); else if (i === 1) toTitle(); }
  }

  lifecycle(() => { pause(); input.clear(); }, () => { last = performance.now(); acc = 0; });

  applyPrefs();
  toTitle();
  setData('ready', 'true');
  requestAnimationFrame(t => { last = t; frame(t); });
  mountOnline();
  // Read-only peek for debugging and browser tests.
  window.__timePilot = { get game() { return game; }, get link() { return link; }, view };
}
