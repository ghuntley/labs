// Screens, input, the run structure and the frame loop.
import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T } from './tuning.js';
import { World, makePet, MAX_SCORE } from './sim.js';
import { View } from './view.js';
import { Bot } from './bot.js';
import { Sound } from './audio.js';
import { Session } from './live.js';
import { makeTutorial } from './tutorial.js';
import { R } from './referee.js';
import { PARTY_MUTS } from './party.js';
import { DAYS, ICONS, LINES, GOALS, MUTATIONS, MUT, FORMS, SKINS, formName, rankFor } from './content.js';
import { blank, validRecord, bankRun, bankParty, describe, countForms, packRun, unpackRun } from './records.js';
import { drawTitle, drawCard, drawEnding, drawFaint, portrait, iconCanvas } from './egg.js';
import { rng } from './rng.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const view = new View($('view'));
const fontsReady = Promise.race([
  Promise.all(['40px Bagel', '800 20px Nunito', '900 20px Nunito', '700 20px Silk'].map(f => document.fonts.load(f))).catch(() => {}),
  new Promise(r => setTimeout(r, 2500)),
]);

if (params.has('trailer')) {
  document.body.dataset.screen = 'trailer';
  $('bar').hidden = true;
  const { boot } = await import('./trailer.js');
  await fontsReady;
  boot(view);
} else start();

function start() {
  const quick = params.has('quick'), debug = params.has('debug') || quick;
  const PREFS = 'you-are-the-pet.prefs-v1', RUN = 'you-are-the-pet.run-v1';
  const keeps = !quick && !params.has('day');
  const DEFAULT_KEYS = { left: 'KeyA', right: 'KeyD', jump: 'Space', beep: 'KeyE', kick: 'KeyJ', poop: 'KeyS' };
  const ALT = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', KeyW: 'jump', ArrowDown: 'poop', KeyK: 'kick', ShiftLeft: 'kick', ShiftRight: 'kick', KeyF: 'kick', KeyL: 'beep', KeyB: 'beep', Enter: 'beep' };
  const NAMES = { left: 'Move left', right: 'Move right', jump: 'Jump / bonk', beep: 'Beep', kick: 'Kick', poop: 'Poop' };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { muted: false, music: 0.7, sfx: 0.9, shake: reduced ? 0 : 0.8, flash: reduced ? 0.3 : 1, motion: !reduced, captions: true, hints: true, large: false, vibe: true, touch: 'auto', speed: 100, assist: false, keys: { ...DEFAULT_KEYS }, skin: 0, pmut: 'ears', taught: false };
  const saved = read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && saved[k] !== null) prefs[k] = saved[k];
    prefs.keys = { ...DEFAULT_KEYS };
    for (const k in DEFAULT_KEYS) if (typeof saved.keys?.[k] === 'string' && /^[A-Za-z0-9]{1,20}$/.test(saved.keys[k])) prefs.keys[k] = saved.keys[k];
    for (const k of ['music', 'sfx', 'shake', 'flash']) prefs[k] = Math.min(1, Math.max(0, prefs[k] || 0));
    if (![60, 70, 80, 90, 100].includes(prefs.speed)) prefs.speed = 100;
    if (!SKINS[prefs.skin]) prefs.skin = 0;
    if (!PARTY_MUTS.includes(prefs.pmut)) prefs.pmut = 'ears';
  }
  const save = () => storage.set(PREFS, JSON.stringify(prefs));

  const progress = createProgress('you-are-the-pet', { initial: blank(), valid: validRecord, legacy: () => null });
  const rec = () => progress.data;
  const skin = () => (rec().total >= SKINS[prefs.skin].need ? prefs.skin : 0);
  const sound = new Sound(prefs);
  const coarse = matchMedia('(pointer: coarse)');
  let touched = false;

  let shownAt = 0, screen = '', mode = 'solo', world = null, me = null, run = null, acc = 0, last = 0, stop = 0, slow = 0, endT = 0, auto = null, podiumFor = -1, clockT = 0;
  const title = { skin: 0, boop: -9 };
  const body = document.body;

  // ------------------------------------------------------------ helpers
  const keyLabel = code => ({ Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', Enter: 'ENTER', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ControlLeft: 'CTRL', AltLeft: 'ALT', Tab: 'TAB', Backspace: 'BKSP' })[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'NUM').toUpperCase();
  const touchOn = () => prefs.touch === 'on' || (prefs.touch === 'auto' && (coarse.matches || touched));
  const roomShape = () => (innerHeight > innerWidth * 1.05 ? 'snug' : 'wide');
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const announce = t => { $('announce').textContent = t; };
  const buzz = ms => { if (prefs.vibe && touchOn() && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(ms); } catch { /* unsupported */ } };
  const MAIN = { title: 'play', card: 'go', over: 'retry', ending: 'again' };
  const SCREENS = ['title', 'card', 'evolve', 'over', 'ending', 'podium'];

  function show(s) {
    screen = s; body.dataset.screen = s; body.dataset.mode = mode;
    for (const id of SCREENS) $(id).hidden = id !== s;
    const playing = s === 'play';
    $('pause').hidden = !playing; $('settings').hidden = playing;
    $('net').hidden = !(playing && mode === 'party');
    syncTouch();
    if (!playing) releaseAll();
    shownAt = performance.now();
    if ($(s) && SCREENS.includes(s)) $(s).scrollTop = 0;
    publish();
  }
  function focus(id) { if (!touchOn()) $(id)?.focus({ preventScroll: true }); }
  function syncTouch() {
    const on = touchOn();
    $('touch').hidden = !(on && screen === 'play');
    $('skipLesson').hidden = !(screen === 'play' && world?.script);
    if (view.touch !== on) { view.touch = on; resize(); }
    view.btnSpace = 108;
  }
  function applyPrefs() {
    Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0, captions: prefs.captions, hints: prefs.hints, text: prefs.large ? 1.2 : 1 });
    title.motion = prefs.motion ? 1 : 0;
    body.classList.toggle('large', prefs.large);
    const k = prefs.keys;
    view.keys = { jump: keyLabel(k.jump), beep: keyLabel(k.beep), kick: keyLabel(k.kick), poop: keyLabel(k.poop), move: `${keyLabel(k.left)} / ${keyLabel(k.right)}` };
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    sound.mix(); syncTouch();
  }

  let dprCap = 2;
  function resize() {
    const w = innerWidth, h = innerHeight;
    view.inset.top = Math.max(0, (parseFloat(getComputedStyle($('bar')).top) || 12) - 12);
    const dpr = Math.min(devicePixelRatio || 1, dprCap, Math.sqrt(4.2e6 / (w * h)) + 0.01);
    view.resize(w, h, Math.max(1, dpr));
  }
  addEventListener('resize', resize);

  // ------------------------------------------------------------ title
  function refreshTitle() {
    const r = rec(); title.skin = skin();
    $('bestLine').textContent = r.runs || r.party ? [r.best ? `Best ${fmt(r.best)}` : '', r.wins ? `${countForms(r.forms)}/12 forms raised` : r.runs ? `Reached day ${r.day + 1}` : ''].filter(Boolean).join(' · ') : '';
    const saved = keeps ? unpackRun(read(RUN), Object.keys(MUT)) : null;
    $('resumeRun').hidden = !saved;
    if (saved) $('resumeSub').textContent = `Day ${saved.day + 1} · ${formName(saved.muts.slice(0, 1))} · ${fmt(saved.score)}`;
    $('play').firstElementChild.textContent = saved ? 'Start over' : 'Hatch!';
    $('play').classList.toggle('primary', !saved); $('play').classList.toggle('small', !!saved);
    $('playSub').textContent = r.wins ? 'Hatch a new weirdo' : 'Five days in Duncan’s pocket';
  }
  function continueRun() {
    const saved = unpackRun(read(RUN), Object.keys(MUT)); if (!saved) return newRun();
    closeAll(); session.stop(); mode = 'solo'; run = saved;
    progress.start('life-v1'); openDay();
  }
  function toTitle() {
    closeAll();
    session.stop(); world = me = run = auto = null; mode = 'solo'; view.world = null;
    progress.menu(); refreshTitle(); sound.music(0); sound.hush(false);
    show('title'); focus($('resumeRun').hidden ? 'play' : 'resumeRun');
  }

  // ------------------------------------------------------------ solo run
  const daySeed = () => (quick ? 7 : (Math.random() * 1e9) >>> 0);
  function newRun() {
    closeAll(); session.stop(); mode = 'solo';
    run = { seed: daySeed(), day: Math.min(4, Math.max(0, +params.get('day') || 0)), score: 0, muts: [], wisdom: {}, hearts: T.maxHearts, trained: 0, stats: { trained: 0, catches: 0, splats: 0, poops: 0, hacks: 0, stars: 0 }, retries: 0, ranked: true, banked: false, bonus: 0 };
    run.ranked = run.day === 0;
    if (run.day > 0) run.muts = MUTATIONS.slice(0, run.day).map(m => m.id);
    progress.start('life-v1');
    openDay();
  }
  function buildDay() {
    const lesson = run.day === 0 && !prefs.taught && !quick;
    world = new World({ seed: run.seed + run.day * 101 + run.retries, day: run.day, wisdom: run.wisdom, room: roomShape(), len: quick ? 6 : undefined, assist: prefs.assist, remix: rec().runs > 0 && !quick ? run.seed + 1 : 0 });
    if (prefs.assist || prefs.speed < 100) run.ranked = false;
    me = world.add(makePet({ skin: skin(), muts: run.muts, hearts: run.hearts, score: run.score, x: world.W * 0.42 }));
    if (lesson) makeTutorial(world);
    if (quick) world.owner.next = 0.5;
    auto = auto && debug ? new Bot(world, me, { skill: 0.9 }) : null;
    bindWorld();
  }
  // Late hints: only offered once somebody seems stuck.
  let hints = {};
  function hint(key, text, after = 1) {
    if (!prefs.hints || world.script || auto) return;
    hints[key] = (hints[key] ?? 0) + 1;
    if (hints[key] === after || hints[key] === after + 6) view.toast(text, '#8ff5ff', 'star');
  }
  function watchForHints(e) {
    const k = a => view.keyName(a);
    if (e.type === 'land' && world.owner.state === 'choose' && !world.owner.by && hints.peak < 110 && world.buttons.some(b => Math.abs(b.x - me.x) < 60)) hint('hold', `Hold ${k('jump')} longer to reach the buttons`, 2);
    if (e.type === 'jump') hints.peak = 0;
    if (e.type === 'noZap') hint('zap', `Out of Zap. ${k('beep')} calls your human for free`, 2);
    if (e.type === 'swept') hint('wave', `Tap ${k('jump')} just before the wave hits`, 2);
    if (e.type === 'hurt' && e.cause === 'germ') hint('germ', `${k('kick')} kicks germs away`, 2);
    if (e.type === 'hurt' && (e.cause === 'hungry' || e.cause === 'bored')) hint('need', `Press ${k('beep')} to call for help`, 1);
    if (e.type === 'busted') hint('bust', e.who === 'dad' ? 'Space your beeps out, or hack quietly with Zap' : 'Wait until Mrs Pruitt turns back', 1);
  }
  function bindWorld() { hints = { peak: 0 }; view.bind(world, me); acc = 0; stop = 0; slow = 0; endT = 0; releaseAll(); resize(); }
  function goalList(ul, w, final) {
    ul.replaceChildren(...(w.day.goals ?? []).map(g => {
      const G = GOALS[g], v = w.me.stats[G.stat], done = w.goalsDone.has(g), failed = G.max != null && v > G.max;
      const li = el('li', { className: done ? 'done' : final || failed ? 'miss' : '' }, G.text);
      if (!final && G.n != null && w.t > 0) li.append(el('span', { textContent: `${Math.min(v, G.n)}/${G.n}` }));
      return li;
    }));
  }
  function openDay() {
    if (keeps) storage.set(RUN, run.day > 0 ? packRun(run) : '');
    buildDay();
    const D = DAYS[run.day];
    $('cardKicker').textContent = `Day ${run.day + 1} of 5 · ${D.place}`;
    $('cardTitle').textContent = D.title; $('cardText').textContent = D.card;
    goalList($('cardGoals'), world);
    $('go').firstElementChild.textContent = run.day === 0 ? 'Hatch' : run.day === 4 ? 'Take the stage' : 'Let’s go';
    drawCard($('cardArt'), D, me.skin, me.muts);
    sound.music(D.song); sound.hush(true);
    show('card'); focus('go');
    announce(`Day ${run.day + 1}: ${D.title}. ${D.card}`);
  }
  function go() {
    if (screen !== 'card') return;
    sound.play('yes', 0.5); sound.hush(false);
    show('play'); document.activeElement?.blur?.();
    view.showBanner(`DAY ${run.day + 1}`, DAYS[run.day].title, '#ffd23f', 1.8);
    if (run.day + 1 < 5) sound.ask(DAYS[run.day + 1].song);
  }

  function dayWon() {
    const s = me.stats;
    run.score = me.score; run.wisdom = { ...world.wisdom };
    for (const k of ['trained', 'catches', 'splats', 'poops', 'hacks']) run.stats[k] += s[k];
    run.stats.stars += world.goalsDone.size;
    run.hearts = Math.min(T.maxHearts, me.hearts + 2);
    if (run.day >= DAYS.length - 1) return finishRun(true);
    // offer three mutations not yet owned
    const r = rng(run.seed + run.day * 7 + 1), pool = MUTATIONS.filter(m => !run.muts.includes(m.id));
    const offer = []; while (offer.length < 3) offer.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    run.offer = offer;
    $('evoKicker').textContent = `Day ${run.day + 1} survived · +${fmt(run.bonus)} survival bonus`;
    $('evoTitle').textContent = ['', 'Something’s sprouting!', 'Puberty hits different', 'A bold new look', 'Final form time!'][run.day + 1];
    goalList($('evoGoals'), world, true);
    $('evoStats').textContent = `${fmt(run.score)} points · ${run.hearts} ♥ tomorrow`;
    $('choices').replaceChildren(...offer.map((m, i) => {
      const cv = el('canvas', { width: 240, height: 240 });
      portrait(cv, { skin: me.skin, muts: [...run.muts, m.id], mood: ['happy', 'smug', 'love'][i], zoom: 0.92 });
      const b = el('button', { type: 'button' }, cv, el('span', { className: 'chip', textContent: m.tag }), el('strong', { textContent: m.name }), el('em', { textContent: m.text }), el('small', { textContent: `“${m.quip}”` }));
      b.dataset.mut = m.id; b.onclick = () => pick(m.id);
      return b;
    }));
    sound.hush(true); sound.play('learn', 0.6);
    show('evolve'); if (!touchOn()) $('choices').firstElementChild.focus({ preventScroll: true });
  }
  function pick(id) {
    if (screen !== 'evolve' || !run.offer?.some(m => m.id === id)) return;
    run.offer = null; run.muts = [...run.muts, id];
    if (id === 'spikes') run.hearts = Math.min(T.maxHearts, run.hearts + 1);
    run.day++; run.justGrew = MUTATIONS[MUT[id]].name;
    sound.play('evolve', 0.7);
    openDay();
    $('cardKicker').textContent = `${run.justGrew} grew in! · Day ${run.day + 1} of 5`;
  }

  const WHY = {
    hungry: ['Your tummy ran completely empty.', 'Beep early and steer your human to MEAL. Crackers drift down now and then, too.'],
    bored: ['Bored stiff. Extremely stiff.', 'TOY and CAKE refill Fun. Flush poop quickly, because the smell drains it.'],
    germ: ['A germ got the better of you.', 'Kick germs, jump on them, or beep to daze them. Old poop hatches more.'],
    fly: ['Taken down by a fly. Embarrassing.', 'Beep when a fly buzzes close. It shivers before it dives.'],
    glitch: ['Zapped by a corrupted pixel.', 'Step out of the column once the glitch locks on and turns pink.'],
    poke: ['Tank booped you into next week.', 'Leave the red zone before the finger lands. A kick dashes you clear.'],
    drop: ['Flattened by an alphabet block.', 'Watch for shadows and red columns when Tank shakes the egg.'],
  };
  function dayLost() {
    const [why, tip] = WHY[me.lastHit] ?? WHY.germ;
    $('overWhy').textContent = why; $('overTip').textContent = tip;
    drawFaint($('overArt'), me.skin, me.muts);
    sound.hush(true); show('over'); focus('retry'); announce(`You fainted. ${why}`);
  }
  function retry() { if (screen !== 'over') return; run.retries++; run.hearts = Math.max(run.hearts, 4); buildDay(); sound.hush(false); sound.play('power', 0.6); show('play'); document.activeElement?.blur?.(); view.showBanner('REBOOTED', 'Nobody saw that', '#8ff5ff', 1.5); }

  function finishRun(won) {
    if (!run || run.banked) return;
    run.banked = true;
    if (keeps) storage.set(RUN, '');
    const score = Math.min(MAX_SCORE, won ? run.score : Math.max(run.score, me?.score ?? 0));
    if (!won && me) for (const k of ['trained', 'catches', 'splats', 'poops', 'hacks']) run.stats[k] += me.stats[k];
    const before = rec(), form = won && run.muts[0] ? MUT[run.muts[0]] : -1;
    const after = bankRun(before, { score, won, trained: run.stats.trained, form, day: run.day, ranked: run.ranked });
    progress.finish(run.ranked && score > 0 && !quick ? score : null, after);
    const [, grade, rank] = rankFor(won ? score : Math.min(score, 24999));
    $('endKicker').textContent = won ? 'Fully grown after five days' : `Rebooted on day ${run.day + 1}`;
    $('endForm').textContent = won ? formName(run.muts) : run.muts.length ? `Half-baked ${FORMS[run.muts[0]]}` : 'Factory Default';
    const iq = Object.values(run.wisdom).reduce((a, b) => a + b, 0) / 3.5;
    $('endQuip').textContent = !won ? 'Duncan is shaking the egg and whispering “no no no”. He’ll buy new batteries.' :
      iq > 0.5 ? 'Duncan now feeds you before you even beep. He’s telling everyone it was his idea.' : run.stats.hacks > run.stats.trained ? 'You did everything yourself. Duncan got a gold star for responsibility.' : 'Duncan cried at Show and Tell. Growth, for both of you.';
    $('endGrade').textContent = grade; $('endRank').textContent = rank;
    const S = run.stats;
    $('endStats').replaceChildren(...[['Lessons taught', S.trained], ['Human IQ gained', `${Math.round(iq * 100)}%`], ['Mid-air catches', S.catches], ['Pests splatted', S.splats], ['Buttons hacked', S.hacks], ['Poops deployed', S.poops], ['Goal stars', `${S.stars}/15`]].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })]));
    $('finalScore').dataset.v = score; $('finalScore').textContent = fmt(score); run.tally = 0; run.final = score; run.won = won;
    $('finalNote').textContent = !run.ranked ? 'Unranked run' : score > before.best && score > 0 ? (before.best ? 'New best!' : 'First life on record') : `Best ${fmt(before.best)}`;
    const un = SKINS.filter(s => s.need > before.total && s.need <= after.total).map(s => `${s.name} colour`);
    if (form >= 0 && !(before.forms & (1 << form))) un.unshift(`${FORMS[run.muts[0]]} discovered`);
    $('endUnlock').hidden = !un.length; $('endUnlock').textContent = `Unlocked: ${un.join(' · ')}`;
    sound.hush(false); sound.music(0); if (won) sound.play('win', 0.8);
    show('ending'); focus('again');
  }

  // ------------------------------------------------------------ roommates
  const session = new Session({
    setup: () => ({ room: roomShape(), skin: skin(), mut: prefs.pmut, bots: 3 }),
    onWorld: (w, p) => {
      world = w; me = p; podiumFor = -1; overAt = 0;
      bindWorld();
      if (quick) shorten();
      auto = auto && debug ? new Bot(world, me, { skill: 0.9 }) : null;
      progress.start('roomies-v1');
      sound.music(w.day.song); sound.hush(false);
      if (screen === 'podium' || screen === 'play') show('play');
      view.showBanner(session.shared ? 'LIVE ROOMMATES' : 'ROOMMATES', `${w.day.title} · grab the most points`, '#8ff5ff', 2.2);
    },
  });
  function shorten() { const L = session.local; if (L && !session.shared) { L.ref.end = L.ref.start + 12000; L.ref.next = L.ref.end + R.podiumMs; L.w.len = 12; } }
  function startParty() { closeAll(); run = null; mode = 'party'; world = null; show('play'); document.activeElement?.blur?.(); session.start(); show('play'); }
  function podium() {
    const ref = session.ref; podiumFor = ref.round + (session.shared ? 0 : 0.5);
    const rows = session.standings(), place = rows.findIndex(r => r.me), score = Math.min(R.maxScore, Math.round(me.score));
    const won = place === 0 && rows.length > 1 && score > 0;
    progress.finish(score > 0 && !quick ? score : null, bankParty(rec(), { score, won }));
    $('podTitle').textContent = won ? 'Favourite pet!' : place === 1 ? 'So close!' : `${['1st', '2nd', '3rd'][place] ?? place + 1 + 'th'} of the litter`;
    fillStandings(rows);
    sound.play(won ? 'win' : 'goal', 0.7); sound.hush(true);
    if ($('pauseMenu').open || document.querySelector('dialog[open]:not(#labs-panel)')) return;
    show('podium'); focus(session.shared && session.humans > 1 ? 'leave' : 'next');
  }
  function fillStandings(rows) {
    const key = rows.map(r => r.id + ':' + r.score).join();
    if ($('standings').dataset.k === key) return; $('standings').dataset.k = key;
    $('standings').replaceChildren(...rows.slice(0, 8).map(r => { const cv = el('canvas', { width: 88, height: 88 }); portrait(cv, { skin: r.skin, muts: r.muts, mood: r === rows[0] ? 'happy' : 'idle' }); return el('li', { className: r.me ? 'me' : '' }, cv, el('span', { textContent: r.name }), el('b', { textContent: fmt(r.score) })); }));
  }

  // ------------------------------------------------------------ pause & dialogs
  const dialogs = ['pauseMenu', 'helpMenu', 'closetMenu', 'settingsMenu'].map($);
  function closeAll() { for (const d of dialogs) if (d.open) d.close(); }
  function openDlg(id) { const d = $(id); if (!d.open) { d.showModal(); d.querySelector('.scroll')?.scrollTo(0, 0); } sound.play('ui', 0.6); publish(); }
  for (const d of dialogs) {
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); else if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.addEventListener('close', () => { binding = null; sound.play('back', 0.5); if (d.id === 'pauseMenu') resume(); publish(); });
  }
  function pause() {
    if (screen !== 'play' || !world || (mode === 'solo' && world.over)) return;
    releaseAll();
    const party = mode === 'party';
    $('pauseH').textContent = party ? 'Roommates' : `Day ${run.day + 1}: ${world.day.title}`;
    $('pauseNote').textContent = party ? (session.shared ? 'The round keeps going while this is open.' : world.day.title) : world.script ? 'First-day lesson. The clock is waiting for you.' : world.day.card;
    if (party) $('pauseGoals').replaceChildren(); else goalList($('pauseGoals'), world);
    $('restart').hidden = party; $('quit').textContent = party ? 'Move out' : keeps && run.day > 0 ? 'Save and quit' : 'Quit to title';
    screen = 'paused'; body.dataset.screen = 'paused'; $('touch').hidden = true;
    sound.hush(true); openDlg('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    for (const d of dialogs) if (d.open) d.close();
    sound.hush(false); last = performance.now(); acc = 0;
    show(mode === 'party' && podiumFor !== -1 ? 'podium' : 'play');
    if (screen === 'podium') sound.hush(true);
    document.activeElement?.blur?.();
  }

  // ------------------------------------------------------------ input
  const held = []; // directions in press order; newest wins
  const keysDown = new Set();
  const canAct = () => screen === 'play' && me && world && !world.over;
  function setX() { if (me) me.in.x = held.length ? held[held.length - 1].d : padX; }
  let padX = 0;
  function press(act, src) {
    if (!canAct()) return;
    const I = me.in;
    if (act === 'left' || act === 'right') { if (!held.some(h => h.src === src)) held.push({ src, d: act === 'left' ? -1 : 1 }); setX(); return; }
    if (act === 'jump') { I.jumpP = true; I.jump = true; }
    else I[act + 'P'] = true;
    // respond on this very event rather than waiting for the next frame
    if (stop <= 0 && mode === 'solo' && !auto) tickOnce();
  }
  function release(act, src) {
    if (act === 'left' || act === 'right') { const i = held.findIndex(h => h.src === src); if (i >= 0) held.splice(i, 1); setX(); }
    else if (act === 'jump' && me) me.in.jump = false;
  }
  function releaseAll() { held.length = 0; keysDown.clear(); padX = 0; padPtr = null; for (const a of actPtr.values()) a.classList.remove('on'); actPtr.clear(); paintPad(); if (me && world) world.clearInput(me); }
  const actFor = code => { for (const k in prefs.keys) if (prefs.keys[k] === code) return k; return ALT[code]; };

  addEventListener('keydown', e => {
    if (binding) { e.preventDefault(); return bindKey(e.code); }
    if (e.ctrlKey || e.metaKey || e.altKey) { if (!actFor(e.code) || e.metaKey || screen !== 'play') return; }
    if (document.getElementById('labs-panel')?.open) return;
    const code = e.code;
    if (code === 'KeyM' && !e.repeat && !(screen === 'play' && actFor(code) && Object.values(prefs.keys).includes(code))) { toggleMute(); return; }
    if (screen === 'play') {
      if (code === 'Escape' || (code === 'KeyP' && !Object.values(prefs.keys).includes(code))) { e.preventDefault(); return pause(); }
      const act = actFor(code);
      if (act) { e.preventDefault(); if (e.repeat || keysDown.has(code)) return; keysDown.add(code); press(act, code); }
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (e.repeat) { if (code === 'Space' || code === 'Enter') e.preventDefault(); return; }
    const onBtn = document.activeElement?.tagName === 'BUTTON';
    if ((code === 'Space' || code === 'Enter' || code === 'NumpadEnter') && !onBtn) {
      const b = screen === 'title' && !$('resumeRun').hidden ? 'resumeRun' : MAIN[screen];
      if (b && performance.now() - shownAt > 350) { e.preventDefault(); $(b).click(); }
    }
    if (code === 'KeyR' && screen === 'over') retry();
    if (screen === 'evolve' && /^Digit[123]$/.test(code)) $('choices').children[+code[5] - 1]?.click();
  });
  addEventListener('keyup', e => { if (keysDown.delete(e.code)) { const act = actFor(e.code); if (act) release(act, e.code); } });
  addEventListener('blur', releaseAll);

  // touch pad: one thumb can roll between left and right
  const pad = $('pad'), padBtns = [...pad.children]; let padPtr = null; const actPtr = new Map();
  function paintPad() { for (const b of padBtns) b.classList.toggle('on', held.some(h => h.src === 'pad' && h.d === +b.dataset.dir)); }
  function padMove(e) {
    const r = pad.getBoundingClientRect(), d = e.clientX < r.left + r.width / 2 ? -1 : 1;
    const h = held.find(h => h.src === 'pad');
    if (h) { if (h.d !== d) { h.d = d; setX(); } } else press(d < 0 ? 'left' : 'right', 'pad');
    paintPad();
  }
  const capture = (n, e) => { try { n.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); padPtr = e.pointerId; capture(pad, e); padMove(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padPtr) padMove(e); });
  const padUp = e => { if (e.pointerId !== padPtr) return; padPtr = null; release('left', 'pad'); paintPad(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, padUp);
  const acts = Object.fromEntries([...document.querySelectorAll('.act')].map(b => [b.dataset.act, b]));
  for (const [act, b] of Object.entries(acts)) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); capture(b, e); actPtr.set(e.pointerId, b); b.classList.add('on'); press(act, 'touch'); });
    const up = e => { if (actPtr.get(e.pointerId) !== b) return; actPtr.delete(e.pointerId); b.classList.remove('on'); release(act, 'touch'); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
  $('touch').addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touched) { touched = true; syncTouch(); } }, true);

  // gamepad
  let padPrev = [];
  function pollGamepad() {
    const gp = navigator.getGamepads?.() && [...navigator.getGamepads()].find(g => g && g.connected); if (!gp) return;
    const b = i => !!gp.buttons[i]?.pressed, now = [0, 1, 2, 3, 5, 7, 9, 12, 13, 14, 15].reduce((o, i) => ((o[i] = b(i)), o), []);
    const hit = i => now[i] && !padPrev[i];
    if (screen === 'play') {
      const ax = gp.axes[0] ?? 0; const nx = now[14] ? -1 : now[15] ? 1 : Math.abs(ax) > 0.25 ? Math.sign(ax) * Math.min(1, (Math.abs(ax) - 0.25) / 0.5 + 0.3) : 0;
      if (nx !== padX) { padX = nx; setX(); }
      if (hit(0)) press('jump', 'gp'); if (!now[0] && padPrev[0]) release('jump', 'gp');
      if (hit(2) || hit(7)) press('kick', 'gp'); if (hit(1) || hit(3) || hit(5)) press('beep', 'gp'); if (hit(13)) press('poop', 'gp'); if (hit(9)) pause();
    } else if (hit(0) || hit(9)) {
      const f = document.activeElement, main = MAIN[screen];
      if (screen === 'paused' && hit(9)) $('pauseMenu').close();
      else if (f?.tagName === 'BUTTON') f.click();
      else if (main) $(main).click();
      else if (screen === 'evolve') $('choices').firstElementChild?.focus();
    }
    else if (hit(14) || hit(15) || hit(12) || hit(13)) { const list = [...(document.querySelector('dialog[open]') ?? $(screen) ?? body).querySelectorAll('button')].filter(x => x.offsetParent); const i = list.indexOf(document.activeElement); list[(i + (hit(14) || hit(12) ? -1 : 1) + list.length) % list.length]?.focus(); }
    padPrev = now;
  }

  // ------------------------------------------------------------ wiring
  const click = (id, fn) => $(id).addEventListener('click', e => { sound.play('ui', 0.5); fn(e); });
  function toggleMute() { prefs.muted = !prefs.muted; save(); applyPrefs(); }
  click('play', newRun); click('resumeRun', continueRun); click('again', newRun); click('party', startParty); click('endParty', startParty);
  $('go').onclick = go; $('retry').onclick = retry;
  click('giveUp', () => finishRun(false)); click('home', toTitle); click('leave', toTitle);
  click('next', () => session.skip());
  $('pause').onclick = pause; $('mute').onclick = toggleMute;
  $('resume').onclick = () => $('pauseMenu').close();
  click('restart', () => { if (!run) return; screen = 'x'; closeAll(); run.retries++; buildDay(); sound.hush(false); show('play'); });
  click('quit', () => { screen = 'x'; toTitle(); });
  click('skipLesson', () => { world?.script?.end(); drain(); syncTouch(); document.activeElement?.blur?.(); });
  const openHelp = () => { fillHelp(); openDlg('helpMenu'); };
  click('help', openHelp); click('pauseHelp', openHelp);
  click('replayLesson', () => { prefs.taught = false; save(); $('replayLesson').textContent = 'Lesson will play next hatch'; });
  const openSettings = () => { fillSettings(); openDlg('settingsMenu'); };
  click('settings', openSettings); click('pauseSettings', openSettings);
  click('closet', () => { fillCloset(); openDlg('closetMenu'); });
  $('title').addEventListener('click', e => { if (e.target.closest('button, a') || !title.hit) return; if (Math.hypot(e.clientX - title.hit.x, e.clientY - title.hit.y) < title.hit.r) { title.boop = clockT; sound.play('beep', 0.6); } });

  const LEGEND = { meal: 'Two snacks. Fills Tummy.', cake: 'Fun, a little food and a sugar rush.', flush: 'Washes poop and germs away. Hop over it!', toy: 'A ball to juggle for Fun.', meds: 'Jabs the nearest pest. Keep clear.' };
  function fillHelp() {
    const k = prefs.keys, t = touchOn();
    const rows = t ? [['◀ ▶', 'Move'], ['JUMP', 'Jump. Hold to jump high and bonk'], ['BEEP', 'Call your human'], ['KICK', 'Kick and dash. Flip in mid-air'], ['POOP', 'Poop on cue']]
      : [[[k.left, k.right], 'Move (or arrow keys)'], [[k.jump], 'Jump. Hold to jump high and bonk (or ↑)'], [[k.beep], 'Call your human (or L)'], [[k.kick], 'Kick and dash (or K, Shift)'], [[k.poop], 'Poop on cue (or ↓)'], [['Escape'], 'Pause · M mutes']];
    $('helpKeys').replaceChildren(...rows.flatMap(([a, b]) => [el('dt', {}, ...[a].flat().flatMap((c, i) => [i ? ' ' : '', el('kbd', { textContent: t ? c : c === 'Escape' ? 'ESC' : keyLabel(c) })])), el('dd', { textContent: b })]));
    if (!$('legend').childElementCount) $('legend').append(...ICONS.map(i => el('li', {}, iconCanvas(i.id), el('span', {}, el('b', { textContent: i.name + ' ' }), LEGEND[i.id]))), el('li', {}, iconCanvas('zap'), el('span', {}, el('b', { textContent: 'ZAP ' }), 'Pays for hacking a button yourself.')));
    $('replayLesson').hidden = screen !== 'title'; $('replayLesson').textContent = 'Replay first-day lesson';
  }
  function fillCloset() {
    const r = rec();
    const nextSkin = SKINS.find(s => s.need > r.total);
    $('closetNote').textContent = `${fmt(r.total)} lifetime points.` + (nextSkin ? ` ${nextSkin.name} unlocks at ${fmt(nextSkin.need)}.` : ' Every colour unlocked!');
    $('skins').replaceChildren(...SKINS.map((s, i) => {
      const lock = r.total < s.need, cv = el('canvas', { width: 168, height: 168 }); portrait(cv, { skin: i, mood: lock ? 'sleep' : i === skin() ? 'happy' : 'idle' });
      const b = el('button', { type: 'button' }, cv, s.name, el('small', { textContent: lock ? `${fmt(s.need)} pts` : i === skin() ? 'Wearing' : 'Wear' }));
      b.setAttribute('aria-pressed', String(i === skin())); if (lock) b.setAttribute('aria-disabled', 'true');
      b.onclick = () => { if (lock) return sound.play('refuse', 0.5); prefs.skin = i; save(); title.skin = i; sound.play('beep', 0.4); fillCloset(); $('skins').children[i].focus({ preventScroll: true }); };
      return b;
    }));
    $('partyMuts').replaceChildren(...PARTY_MUTS.map((id, i) => { const m = MUTATIONS[MUT[id]]; const b = el('button', { type: 'button', textContent: m.name, title: m.text }); b.setAttribute('aria-pressed', String(prefs.pmut === id)); b.onclick = () => { prefs.pmut = id; save(); sound.play('ui'); fillCloset(); $('partyMuts').children[i].focus({ preventScroll: true }); $('closetNote').textContent = `${m.name}: ${m.text}`; }; return b; }));
    $('formCount').textContent = `${countForms(r.forms)}/12 · your first mutation decides`;
    $('forms').replaceChildren(...MUTATIONS.map((m, i) => { const got = r.forms & (1 << i), cv = el('canvas', { width: 168, height: 168 }); portrait(cv, { skin: skin(), muts: [m.id], silhouette: !got, mood: 'happy' }); return el('div', { className: 'form' }, cv, got ? FORMS[m.id] : '???', el('small', { textContent: m.name })); }));
  }

  // settings
  const ranges = { oMusic: 'music', oSfx: 'sfx', oShake: 'shake', oFlash: 'flash' }, checks = { oMotion: 'motion', oCaptions: 'captions', oHints: 'hints', oText: 'large', oVibe: 'vibe', oAssist: 'assist' };
  for (const [id, k] of Object.entries(ranges)) $(id).addEventListener('input', e => { prefs[k] = e.target.value / 100; if (k === 'sfx' || k === 'music') prefs.muted = false; applyPrefs(); save(); });
  $('oSfx').addEventListener('change', () => sound.play('beep', 0.5));
  for (const [id, k] of Object.entries(checks)) $(id).addEventListener('change', e => { prefs[k] = e.target.checked; if (k === 'assist' && prefs.assist && run && world) { run.ranked = false; world.assist = true; } applyPrefs(); save(); });
  $('oTouch').onchange = e => { prefs.touch = e.target.value; save(); applyPrefs(); };
  $('oSpeed').onchange = e => { prefs.speed = +e.target.value; if (run && prefs.speed < 100) run.ranked = false; save(); };
  let binding = null;
  function fillSettings() {
    for (const [id, k] of Object.entries(ranges)) $(id).value = Math.round(prefs[k] * 100);
    for (const [id, k] of Object.entries(checks)) $(id).checked = prefs[k];
    $('oTouch').value = prefs.touch; $('oSpeed').value = prefs.speed; fillBinds();
  }
  function fillBinds() {
    $('binds').replaceChildren(...Object.keys(NAMES).map(a => { const b = el('button', { type: 'button', className: binding === a ? 'wait' : '' }, NAMES[a], el('kbd', { textContent: binding === a ? '…' : keyLabel(prefs.keys[a]) })); b.onclick = () => { binding = a; $('bindNote').textContent = `Press a key for ${NAMES[a]}. Esc cancels.`; fillBinds(); }; return b; }));
  }
  function bindKey(code) {
    const a = binding; binding = null; let note = '';
    if (code !== 'Escape' && /^[A-Za-z0-9]{1,20}$/.test(code)) {
      const other = Object.keys(prefs.keys).find(k => k !== a && prefs.keys[k] === code);
      if (other) { prefs.keys[other] = prefs.keys[a]; note = `Swapped with ${NAMES[other]}.`; }
      prefs.keys[a] = code; save(); applyPrefs();
    }
    $('bindNote').textContent = note; fillBinds();
    $('binds').children[Object.keys(NAMES).indexOf(a)]?.focus();
  }
  $('resetKeys').onclick = () => { prefs.keys = { ...DEFAULT_KEYS }; binding = null; $('bindNote').textContent = ''; save(); applyPrefs(); fillBinds(); };

  // ------------------------------------------------------------ simulation → presentation
  const STOPS = { splat: T.hitStopMedSec, hurt: T.hitStopHeavySec, explode: T.hitStopMedSec, trained: T.hitStopLightSec, bonk: T.hitStopLightSec * 0.6, jabbed: T.hitStopMedSec };
  function drain() {
    if (!world) return;
    const evs = world.events; if (!evs.length) return; world.events = [];
    for (const e of evs) {
      const mine = !e.p || e.p === me;
      view.on(e); sound.event(e, mine, world.W);
      if (e.p === me) watchForHints(e);
      if (mine && mode === 'solo') {
        if (T.on.hitStop && STOPS[e.type]) stop = Math.max(stop, STOPS[e.type]);
        if (e.type === 'hurt') buzz(60); else if (e.type === 'trained' || e.type === 'splat') buzz(18);
        if (e.type === 'faint' && T.on.slowMo) slow = T.slowMoSec;
        if (e.type === 'dayEnd') { run.bonus = e.bonus; view.showBanner(run.day === 4 ? 'ENCORE!' : 'DAY SURVIVED!', run.day === 4 ? 'Duncan takes a bow. You did the work.' : `+${fmt(e.bonus)} bonus`, '#8ff58a', 2.4); if (run.day === 4) view.speak({ text: LINES.showWin[1], who: 'duncan', pri: 5 }); world.owner.mood = 'love'; }
      } else if (mine && e.type === 'hurt') buzz(50);
      if (e.type === 'lessonDone') { prefs.taught = true; save(); syncTouch(); view.toast('You’re on your own. Survive the day!', '#ffd23f', 'star'); }
      if (e.type === 'say' && e.pri >= 2) announce(e.text);
      if (e.type === 'goal') announce(`Goal complete: ${e.text}`);
    }
  }
  function tickOnce() {
    if (mode === 'party') { if (auto) auto.update(T.stepSec); const w0 = world; session.step(T.stepSec); if (w0 !== world) return; }
    else { if (auto) auto.update(T.stepSec); world.step(T.stepSec); }
    if (!me.ground) hints.peak = Math.max(hints.peak ?? 0, (T.floorY - me.y) / world.room.lift);
    drain();
  }

  let slowFrames = 0, frames = 0, pubT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(raw, 0.1); clockT += dt;
    pollGamepad();
    // shed resolution if this device can't keep up
    if (screen === 'play' && raw < 0.5) { frames++; if (raw > 0.026) slowFrames++; if (frames >= 150) { if (slowFrames > 80 && view.dpr > 1) { dprCap = Math.max(1, view.dpr - 0.5); view.fx.budget = 0.6; resize(); } frames = slowFrames = 0; } }

    if (screen === 'title' || !world) {
      const c = view.c; c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.globalAlpha = 1;
      if (innerHeight > innerWidth * 1.05) measureTitle();
      drawTitle(c, view.w, view.h, clockT, title);
      return;
    }
    const live = mode === 'party' && session.shared;
    const running = screen === 'play' || (mode === 'party' && (screen === 'podium' || (screen === 'paused' && live)));
    if (running) {
      let sdt = dt * (mode === 'solo' ? prefs.speed / 100 : 1);
      if (slow > 0) { slow -= dt; sdt *= T.slowMoScale; }
      if (stop > 0) { stop -= dt; sdt = 0; }
      if (live) sdt = Math.min(raw, 0.25);
      acc += sdt; let n = 0; const cap = live ? 30 : T.maxCatchUpSteps;
      while (acc >= T.stepSec && n < cap) { tickOnce(); acc -= T.stepSec; n++; if (stop > 0) { acc = 0; break; } }
      if (n >= cap) acc = 0;
      if (mode === 'solo' && world.over) {
        endT += dt;
        for (const p of world.pets) { p.px = p.x; p.py = p.y; }
        if (world.won) { me.vx = 0; if (endT % 0.6 < dt && endT < 1.8) view.fx.confetti(world.W * (0.2 + Math.random() * 0.6), world.top, 24); view.own.near = Math.min(1, view.own.near + dt); }
        if (endT > (quick ? 0.4 : world.won ? 2.3 : 1.5)) { world.won ? dayWon() : dayLost(); }
      }
      if (mode === 'party') partyFrame(dt);
    }
    if (!world) return;
    if (screen !== 'paused' || live) view.update(stop > 0 ? dt * 0.15 : dt);
    if (screen === 'card' && Math.floor(clockT * 12) !== Math.floor((clockT - dt) * 12)) drawCard($('cardArt'), DAYS[run.day], me.skin, me.muts, prefs.motion ? clockT : 1);
    if (screen === 'ending') {
      drawEnding($('endArt'), { skin: me.skin, muts: run.muts, won: run.won, t: prefs.motion ? clockT : 1 });
      if (run.tally < 1) { run.tally = Math.min(1, run.tally + dt / 1.1); $('finalScore').textContent = fmt(run.final * (1 - (1 - run.tally) ** 3)); }
    }
    view.opts.hud = screen === 'play' || screen === 'paused';
    // behind a menu, a few frames a second is plenty
    if (screen === 'play' || bgT <= 0 || drawnFor !== world) { bgT = 0.1; drawnFor = world; view.draw(running && stop <= 0 && !world.over ? Math.min(1, acc / T.stepSec) : 1); }
    bgT -= dt;
    if ((pubT -= dt) <= 0) { pubT = 0.1; publish(); hudSync(); }
  }
  let drawnFor = null, bgT = 0;
  let measured = '';
  function measureTitle() {
    const key = innerWidth + 'x' + innerHeight + prefs.large + $('bestLine').textContent + !!$('labs-open');
    if (key === measured || screen !== 'title') return; measured = key;
    const a = document.querySelector('.logo').getBoundingClientRect().bottom, tag = document.querySelector('.tag'), b = tag.getBoundingClientRect().top;
    title.cy = ((a + b) / 2 + 6) / innerHeight; title.room = Math.max(0.16, (b - a) / innerHeight);
  }
  addEventListener('resize', () => { if (world) view.draw(1); });

  let overAt = 0;
  function partyFrame() {
    if (!session.ref) return;
    if (!session.over) overAt = 0;
    else if (podiumFor === -1) {
      if (!overAt) { overAt = clockT; view.showBanner('TIME!', '', '#ffd23f', 1.4); sound.play('press', 0.8); releaseAll(); }
      if (clockT - overAt > (session.shared ? 1.6 : 1.0)) { overAt = 0; podium(); }
    }
    if (screen === 'podium') {
      const alone = !session.shared || session.humans < 2;
      $('next').hidden = !alone;
      const txt = `Next round in ${Math.ceil(session.nextIn)}…`; if ($('nextIn').textContent !== txt) $('nextIn').textContent = txt;
      if (session.shared) fillStandings(session.standings());
    }
  }

  function hudSync() {
    const skip = screen === 'play' && !!world?.script;
    if ($('skipLesson').hidden === skip) $('skipLesson').hidden = !skip;
    view.barW = Math.max(110, $('bar').offsetWidth);
    if (!me || $('touch').hidden) return;
    acts.poop.classList.toggle('off', me.digest < T.poopMin);
    const id = world.script?.id, want = { beep: 'beep', call2: 'beep', steer: 'jump', confirm: 'jump', flush: 'jump', hop: 'jump', hack: 'jump', poop: 'poop', pest: 'kick' }[id] ?? (me.urge > 0 ? 'poop' : world.show?.trick === 'poop' ? 'poop' : world.show?.trick === 'beep' ? 'beep' : '');
    for (const k in acts) acts[k].classList.toggle('hot', k === want);
  }

  function publish() {
    const d = body.dataset, r = rec();
    d.best = r.best; d.runs = r.runs; d.wins = r.wins;
    if (world && me) {
      d.score = Math.round(me.score); d.hearts = me.hearts; d.tummy = Math.round(me.tummy); d.fun = Math.round(me.fun); d.zaps = me.zaps;
      d.x = Math.round(me.x); d.y = Math.round(T.floorY - me.y); d.w = world.W; d.owner = world.owner.state; d.beeps = me.stats.beeps; d.day = run ? run.day + 1 : 0; d.muts = run ? run.muts.length : me.muts.length;
      d.lesson = world.script?.id ?? ''; d.clock = Math.floor(world.clock); d.trained = me.stats.trained;
    } else for (const k of ['score', 'hearts', 'tummy', 'fun', 'zaps', 'x', 'y', 'w', 'owner', 'beeps', 'day', 'muts', 'lesson', 'clock', 'trained']) delete d[k];
    if (mode === 'party' && world && session.ref) {
      const st = session.status; d.net = st; d.peers = session.dir.peers.size; d.pets = world.pets.length; d.round = session.ref.round; d.shared = session.shared ? 1 : 0; d.phase = session.over ? 'over' : 'play'; d.venue = session.ref.venue; d.cursor = session.ref.own.cur;
      const label = st === 'live' ? `LIVE · ${session.humans} pets` : st === 'open' ? 'Open room · bots till friends come' : st === 'joining' ? 'Looking for roommates…' : 'Offline · bot roommates';
      if ($('netText').textContent !== label) $('netText').textContent = label; $('net').dataset.s = st;
    } else for (const k of ['net', 'peers', 'pets', 'round', 'shared', 'phase', 'venue', 'cursor']) delete d[k];
  }

  lifecycle(() => { releaseAll(); if (screen === 'play') { if (mode === 'party') { session.drop(); session.lost(); } pause(); } },
    () => { last = performance.now(); acc = 0; if (mode === 'party' && session.active) session.join(); });

  // ------------------------------------------------------------ boot
  applyPrefs(); resize(); refreshTitle(); show('title'); sound.music(0);
  progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'life-v1': 'Best life', 'roomies-v1': 'Best Roommates round' },
    describe, apply: () => { refreshTitle(); if ($('closetMenu').open) fillCloset(); },
    ready: client => session.setClient(client),
  });
  fontsReady.then(() => { view.pane = null; measured = ''; });
  if (debug) window.pet = {
    get world() { return world; }, get me() { return me; }, get run() { return run; }, get screen() { return screen; }, session, view, T, Bot, prefs,
    auto(on = true) { auto = on && world ? new Bot(world, me, { skill: 0.9 }) : null; if (!on) releaseAll(); },
    get piloted() { return !!auto; },
    end(win = true) { if (!world || mode !== 'solo') return; world.script?.end(); if (win) world.finish(true); else { me.hearts = 1; me.mercy = 0; me.ward = false; world.assist = false; world.hurt(me, 'germ', 1); } drain(); },
  };
  requestAnimationFrame(t => { last = t; frame(t); });
}
