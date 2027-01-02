// Azad: start-up, menus and the flow between scenes, lesser games and boards.
import { $, h, fill, btn, fmt, icon, ibtn } from './ui.js';
import { loadPrefs, savePrefs, store } from './prefs.js';
import { Sound, SCORE } from './audio.js';
import { Stage } from './stage.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Talk } from './talk.js';
import { Game } from './game.js';
import { Director } from './director.js';
import { LesserTable } from './lesser-ui.js';
import { Lobby, Hall, EMOTES, explain } from './net.js';
import * as M from './menus.js';
import * as E from '../core/engine.js';
import * as AI from '../core/ai.js';
import { BOARDS, SIGILS } from '../core/data.js';
import { geometry } from '../core/board.js';
import { blank, validRecord, bits, bump, MAX_SCORE } from '../core/record.js';
import { CHAPTERS, PEOPLE, DIFFICULTY, build, verdict, goalText } from './campaign.js';
import { PUZZLES } from './puzzles.js';
import { LESSONS, practice } from './tutorial.js';
import { LESSER } from '../core/lesser.js';
import { VENUES, VENUE_NAMES } from './gfx/venues.js';
import { chapterOf, ann, ANN } from './lines.js';
import { T, ON } from './tuning.js';
import { clearRun } from './rig.js';

const Q = new URLSearchParams(location.search);
const RUN = 'azad.run-v1';
const RIVALS = ['Lo Varrin Esk', 'Ithra Mol', 'Kessan Dru', 'Ommery Tal', 'Sabeth Unn', 'Drevin Osk', 'Pellan Roe', 'Corvan Yel', 'Isheth Marr'];
const STYLES = ['even', 'rash', 'wary', 'wily', 'cruel', 'even', 'turtle', 'wild', 'even'];
const BOARD_SCORE = ['origin', 'form', 'becoming'];
const LEVEL_K = [0.5, 0.8, 1.1, 1.5, 2];
const seedNow = () => 1 + Math.floor(Math.random() * 99999);

const app = { prefs: loadPrefs(), screen: 'loading', paused: false, game: null, table: null, flow: 0, quick: Q.has('quick'), auto: Q.has('quick') && !Q.has('manual'), run: null, triumphs: 0, T, ON };
const kept = app.prefs.quality; let forced = Q.get('q');
app.savePrefs = () => savePrefs(forced && app.prefs.quality === forced ? { ...app.prefs, quality: kept } : app.prefs);
if (forced) app.prefs.quality = forced;
const describe = d => `${bits(d.done)} of ${CHAPTERS.length} chapters · ${bits(d.solved)} of ${PUZZLES.length} set pieces · ${d.wins} wins in ${d.games} games · best ${fmt(d.best)}`;
let progress = { data: blank(), checkpoint(d) { this.data = d; }, start() {}, finish(s, d) { if (d) this.data = d; }, menu() {}, hold() {} };
app.rec = () => progress.data;
let had = false; const any = d => Object.values(d).some(Boolean);
app.keep = patch => { if (!app.quick) { progress.checkpoint(bump(progress.data, patch)); had = any(progress.data); } };

// ------------------------------------------------------------ screens
// The shared leaderboard launcher is kept aside and lent to whichever menu is open.
const holder = h('div#holder', { hidden: true }, h('span#labs-anchor'));
function screen(name, ...kids) {
  if (holder.parentNode !== document.body && document.body.contains(holder)) document.body.append(holder);
  app.screen = name; document.body.dataset.screen = name;
  const el = $('#screen'); el.className = name; fill(el, kids);
  app.input.enabled = name === 'play' && !!app.game; if (!app.input.enabled) app.input.clear();
  document.body.dataset.done = bits(progress.data.done);
  if (app.talk) { if (name === 'result') app.talk.dock(document.body); else if (name === 'play') app.hud.place(); }
  const slot = $('#host'); if (slot) { slot.append(holder); holder.hidden = false; } else holder.hidden = true;
}
app.go = screen;
app.toast = (t, ms = 3500) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(app.toastT); app.toastT = setTimeout(() => e.classList.remove('on'), ms); };
const click = (f, snd = 'click') => (...a) => { app.sound.play(snd); return f(...a); };
app.click = click;

function stopAll(keepTalk) {
  delete document.body.dataset.step;
  app.flow++; app.paused = false; if (!keepTalk) app.talk.stop(); else app.talk.dock(document.body);
  app.game?.destroy(keepTalk); app.game = null; app.table?.destroy(); app.table = null;
  app.dir.clear(); app.dir.extra = null; app.hall.leave(); app.lobby?.leave(); app.ctx = null; app.attract = null;
  app.stage.pieces.speed = 1; app.sound.setHeat(0); document.body.classList.remove('paused');
  return app.flow;
}
const alive = f => () => f === app.flow;

async function open(venue, s, o) {
  const f = app.flow, st = app.stage;
  document.body.dataset.busy = '1';
  if (!app.quick && st.venue) await st.fadeOut(0.22);
  if (f !== app.flow) return false;
  let ok; try { ok = await st.open(venue, s, o); } catch (e) { console.error(e); ok = false; if (f === app.flow) fail('The hall could not be loaded. Check your connection and reload.'); }
  if (f !== app.flow || !ok) return false;
  delete document.body.dataset.busy; st.fadeIn(app.quick ? 0.01 : 0.45);
  return true;
}
function fail(msg) { document.body.dataset.screen = 'error'; app.screen = 'error'; fill($('#screen'), h('div.sheet.center', h('h2', 'Azad'), h('p', msg), btn('Reload', () => location.reload(), 'primary'))); $('#screen').className = 'error'; }

// A board to stand behind menus and scenes.
const backdrops = {};
function backdrop(board = 0, n = 2, seed = 7, turns = 6) {
  const k = [board, n, seed, turns].join();
  if (!backdrops[k]) { const s = E.createGame({ seed, board, players: [...Array(n)].map((_, i) => ({ pr: (i + 1) % 6, ai: { lv: 1 } })) }); for (let i = 0; i < turns; i++) AI.playTurn(s); backdrops[k] = s; }
  return JSON.parse(JSON.stringify(backdrops[k]));
}

// ------------------------------------------------------------ title
async function attract() {
  const s = backdrop(2, 2, 12, 6);
  if (!(await open('prow', s))) return;
  app.attract = { s, t: 2, a: 0.6 };
  app.stage.director = dt => {
    const A = app.attract; if (!A) return; A.a += dt * 0.04; const d = app.stage.R + 6;
    const x = Math.sin(A.a) * d, z = Math.cos(A.a) * d, k = clearRun(app.stage.venue.inside, 0, 1, 0, x, 7.5, z);
    app.stage.rig.cine = { x: x * k, y: 1 + 6.5 * k, z: z * k, tx: 0, ty: 1, tz: 0, fov: 50 };
    if ((A.t -= dt) < 0 && !app.quick) {
      A.t = 2.2; if (A.s.over || A.s.round > 8) { A.s = backdrop(2, 2, 12, 4); app.stage.sync(A.s, true); return; }
      A.gen ||= AI.turn(A.s); const n = A.gen.next(); if (n.done) { A.gen = null; return; }
      app.stage.play(n.value.ev, E.clone(A.s), { me: -1 });
    }
  };
}
function savedRun() { const r = store.get(RUN); return r && r.v === 1 && (r.kind === 'story' ? CHAPTERS[r.ch] : r.kind === 'skirmish' && r.s) ? r : null; }
const saveRun = r => { app.run = r; if (!app.quick) store.set(RUN, r); };
const validState = s => { try { return s && s.v === 1 && !s.over && s.ter.length === geometry(s.rad).n && s.pl.length >= 2 && Array.isArray(s.pcs) && (E.tally(s), true); } catch { return false; } };

function title() {
  stopAll(); progress.menu(); app.run = null;
  drawTitle(); app.sound.score('theme'); attract();
}
app.title = title;
function drawTitle() {
  const d = progress.data, run = savedRun(), fresh = !run && !d.done && !d.learn && !d.games;
  const where = run ? (run.kind === 'story' ? `${CHAPTERS[run.ch].title}${run.s ? ` · round ${run.s.round}` : ''}` : `Free play · round ${run.s.round}`) : d.at || d.step ? CHAPTERS[Math.min(d.at, CHAPTERS.length - 1)].title : '';
  const item = (id, label, sub, f, cls = '') => btn([h('b', label), sub ? h('small', sub) : null], click(f, 'open'), 'item ' + cls, { id });
  screen('title', h('nav.menu#menu', h('h1', 'Azad'), h('p.sub', 'The game that rules an empire'),
    h('div.items',
      where ? item('m-continue', 'Continue', where, resume, 'primary') : item('m-continue', fresh ? 'Learn to play' : 'Play', fresh ? 'Lessons aboard the Limiting Factor' : 'The Main Series', fresh ? () => learn(0) : () => story(0), 'primary'),
      item('m-story', 'The Main Series', `${bits(d.done)} of ${CHAPTERS.length} chapters won`, () => M.chapters(app)),
      item('m-free', 'Free play', 'Any board, up to ten players', () => M.free(app)),
      item('m-live', 'Live play', 'Face other players', () => M.live(app)),
      item('m-puzzles', 'Set pieces', `${bits(d.solved)} of ${PUZZLES.length} solved`, () => M.puzzles(app)),
      item('m-lesser', 'Lesser games', `${bits(d.won)} of 6 won`, () => M.lesser(app)),
      where || !fresh ? item('m-learn', 'Lessons', d.learn > LESSONS.length ? 'Completed' : d.learn ? `Lesson ${Math.min(d.learn + 1, LESSONS.length)} of ${LESSONS.length}` : 'Aboard the Limiting Factor', () => learn(d.learn > LESSONS.length ? 0 : d.learn)) : null),
    h('div.foot', btn('Codex', click(() => M.codex(app, drawTitle)), '', { id: 'm-codex' }), btn('Settings', click(() => M.settings(app, drawTitle)), '', { id: 'm-settings' }), h('span#host'))));
}
app.drawTitle = drawTitle;

function resume() {
  const run = savedRun(), d = progress.data;
  if (run?.kind === 'skirmish') { if (validState(run.s)) return skirmish(run.cfg, run); saveRun(null); return drawTitle(); }
  if (run) return story(run.ch, run.step, run);
  story(Math.min(d.at, CHAPTERS.length - 1), d.step);
}

// ------------------------------------------------------------ playing a board
async function playBoard(o) {
  const f = app.flow;
  screen('play');
  const view = o.net ? o.s : E.view(o.s, o.me || 0);
  if (!(await open(o.venue, view))) return null;
  await Promise.race([app.stage.castReady, new Promise(r => setTimeout(r, 4000))]);
  if (f !== app.flow) return null;
  const st = app.stage; st.rig.setMode('walk', true); st.seatPlayers(o.s, o.me || 0, o.dress || {});
  if (st.cast === undefined) st.castReady.then(ok => { // the cast arrived late: stand everyone up without moving the player
    if (!ok || f !== app.flow || !app.game) return;
    const { x, z, yaw } = st.rig, seat = { ...st.rig.seat }; st.clearActors(); st.seatPlayers(o.s, o.me || 0, o.dress || {});
    Object.assign(st.rig, { x, z, yaw }); Object.assign(st.rig.seat, seat);
  });
  if ((o.view || app.prefs.view) === 'seat') st.rig.setMode('seat', true);
  if (o.small) { st.rig.seat.tdist = st.rig.seat.dist = st.rig.fitDist * 0.85; }
  const g = app.game = new Game(app, { ...o, social: !o.net && app.prefs.hall && o.kind !== 'learn' });
  app.input.enabled = true; app.sound.score(o.score || BOARD_SCORE[o.s.board]);
  if (g.social) app.hall.attach();
  g.start(o.resumed);
  return g;
}
function endBoard() { app.game?.destroy(); app.game = null; app.input.enabled = false; app.input.clear(); app.hall.leave(); }

function standings(s, me) {
  const t = E.tally(s), order = E.placings(s);
  return h('table.stand', h('thead', h('tr', ['', 'Player', 'Banked', 'Ground', 'Pieces', 'Total'].map(x => h('th', x)))),
    h('tbody', order.map((i, r) => h('tr' + (i === me ? '.me' : ''), h('td', r + 1), h('td', h('span.sg', { style: { color: app.stage.color(i) } }, SIGILS[i]), ' ', s.pl[i].name), h('td', fmt(t[i].bank)), h('td', fmt(t[i].land)), h('td', fmt(t[i].mat)), h('td', h('b', fmt(t[i].total)))))));
}
// What has been played to an end in this visit, for tests to follow.
function finished(kind) { const d = document.body.dataset; d.results = +(d.results || 0) + 1; d.last = kind; if (!(d.seen || '').split(' ').includes(kind)) d.seen = `${d.seen || ''} ${kind}`.trim(); }
function result({ won, title: ttl, text, s, me = 0, buttons, extra, ranked }) {
  if (app.paused) { app.paused = false; document.body.classList.remove('paused'); app.talk.pause(false); }
  app.input.enabled = false; app.input.clear(); app.hud.show(false);
  const el = h('div.sheet.side#result', { data: { won: won ? 1 : 0, score: s ? E.scores(s)[me] : 0 } }, h('h2', ttl), text ? h('p', text) : null, extra, s ? h('div.scrollx', standings(s, me)) : null,
    s ? h('p.fine', `Destroyed ${s.pl[me].kills} · turned ${s.pl[me].spared} · lost ${s.pl[me].lost || 0}`) : null,
    h('div.btns', buttons.filter(Boolean).map(([id, label, f], i) => btn(label, click(f), i ? '' : 'primary', { id })), ranked ? h('span#host') : null));
  finished(app.ctx?.kind || '');
  screen('result', el);
}
const tallyGame = (won, extra = {}) => { const d = progress.data; return { games: d.games + 1, wins: d.wins + (won ? 1 : 0), ...extra }; };

// ------------------------------------------------------------ lessons
async function learn(i, keepTalk = false) {
  const f = stopAll(keepTalk); app.ctx = { kind: 'learn', i, restart: () => learn(i), skip: () => (i + 1 < LESSONS.length ? learn(i + 1) : learn(LESSONS.length)) };
  progress.hold(); app.talk.load('learn', 'common');
  if (i >= LESSONS.length) return trial(0, keepTalk);
  if (i === 0) {
    screen('scene'); app.sound.score('voyage');
    if (!(await open('ship', backdrop(0, 2, 5, 4)))) return;
    await app.stage.castReady; if (f !== app.flow) return;
    await app.dir.scene('learn.intro', ['Lessons in Azad', VENUE_NAMES.ship]); if (f !== app.flow) return;
    app.dir.clear();
  }
  // lessons that continue an earlier board restart from its beginning
  while (i > 0 && LESSONS[i].keep) i--;
  await playBoard({ kind: 'learn', s: LESSONS[i].make(), lesson: i, keepTalk, title: 'Lessons in Azad', venue: 'ship', score: 'voyage', small: true, view: i === 0 ? 'walk' : undefined,
    onLesson: n => { app.ctx.i = n; app.keep({ learn: Math.max(progress.data.learn, n) }); },
    onNext: (n, keep) => learn(n, keep), onEnd: () => learn(LESSONS.length, true) });
}
app.learn = learn;
async function trial(attempt, keepTalk = false) {
  const f = stopAll(keepTalk); app.ctx = { kind: 'learn', i: LESSONS.length, restart: () => trial(attempt + 1), skip: title };
  app.keep({ learn: Math.max(progress.data.learn, LESSONS.length) });
  const s = practice(attempt); if (app.quick) { s.rounds = 2; s.pl[0].pts += 20000; }
  const g = await playBoard({ kind: 'learn', s, title: 'A short game', goal: 'Beat the Limiting Factor', venue: 'ship', score: 'voyage', chatter: true,
    onEnd: r => { app.keep({ learn: LESSONS.length + 1 }); app.talk.bark(r.won ? 'learn.won' : 'learn.lost', { now: true });
      result({ won: r.won, s: r.s, title: r.won ? 'Lesson complete' : 'A first attempt', text: r.won ? 'You are ready for the Main Series.' : 'The ship had the better of it. You know enough to go on.',
        buttons: [['r-next', 'Begin the Main Series', () => story(0)], ['r-again', 'Play again', () => trial(attempt + 1)], ['r-menu', 'Menu', title]] }); } });
  if (g && f === app.flow) app.talk.bark('learn.play', { now: !keepTalk });
}

// ------------------------------------------------------------ the Main Series
async function story(ch, step = 0, run = null) {
  const f = stopAll(), live = alive(f), C = CHAPTERS[ch];
  if (!C) return title();
  run = { v: 1, kind: 'story', ch, step: Math.min(step, C.steps.length - 1), net: run?.net || 0, li: run?.li || 0, att: run?.att || 0, s: run?.s || null, bio: run?.bio || 0 };
  progress.hold(); app.talk.load('common', C.id); if (ch === 0 && run.step < 2) app.talk.load('arrival');
  app.ctx = { kind: 'story', ch, restart: () => story(ch, run.step, { ...run, s: null, att: run.att + 1 }), skip: () => story(ch, run.step + 1 >= C.steps.length ? run.step : run.step + 1, { ...run, s: null, li: 0, att: 0 }) };
  let first = true;
  for (; run.step < C.steps.length; run.step++, run.li = 0, run.att = 0, run.s = null) {
    if (!live()) return;
    const st = C.steps[run.step]; saveRun(run); app.keep({ at: ch, step: run.step }); document.body.dataset.step = `${C.id}.${run.step}`;
    const nextBoard = C.steps.slice(run.step).find(x => x.board !== undefined)?.board ?? [...C.steps].reverse().find(x => x.board !== undefined).board;
    if (st.say) {
      screen('scene'); const venue = st.venue || C.venue;
      app.sound.score(st.say.includes('night') || st.say.includes('wager') || st.say.includes('island') || st.say.includes('hamin') ? 'intrigue' : SCORE[venue] === 'origin' ? 'theme' : SCORE[venue]);
      if (!(await open(venue, venue === 'tower' ? null : backdrop(nextBoard, 2, 3 + ch, 6), { R: 8 }))) return;
      await app.stage.castReady; if (!live()) return;
      app.talk.load(chapterOf(st.say));
      if (app.quick && !Q.has('talk')) { first = false; continue; }
      await app.dir.scene(st.say, first || run.step === 0 ? [C.title, C.sub] : ''); if (!live()) return;
      app.dir.clear();
    } else if (st.lesser) {
      screen('lesser'); app.sound.score('lesser');
      if (!(await open(C.venue, backdrop(0, 2, 3 + ch, 2)))) return;
      app.dir.wide(1);
      for (; run.li < st.lesser.length; run.li++) {
        saveRun(run); const id = st.lesser[run.li];
        const r = await new Promise(res => { app.table = new LesserTable(app, { id, lv: st.lv + app.prefs.diff - 1, vs: PEOPLE[st.vs].name, seed: ch * 100 + run.li * 7 + 3, label: `${C.title} · lesser game ${run.li + 1} of ${st.lesser.length}`, first: run.li === 0, canSkip: true, onMenu: () => app.pause(), onEnd: res }); });
        if (!live()) return;
        app.table.destroy(); app.table = null; run.net += r; if (r > 0) app.keep({ won: progress.data.won | (1 << LESSER.findIndex(g => g.id === id)) });
      }
    } else if (st.fire) {
      screen('scene'); app.sound.score('fire');
      if (!(await open('inferno', backdrop(2, 2, 93, 12)))) return;
      await app.stage.castReady; if (!live()) return;
      await app.dir.fire(live); if (!live()) return;
      app.dir.clear();
    } else if (st.board !== undefined) {
      for (;;) {
        const resumed = validState(run.s) && run.s.story?.id === st.id;
        if (!resumed) {
          screen('brief'); if (!(await open(C.venue, E.view(build(st, { diff: app.prefs.diff, net: run.net, attempt: run.att, bio: run.bio }), 0)))) return;
          app.dir.wide(run.step); await brief(st, run); if (!live()) return; app.dir.clear();
        }
        const s = resumed ? run.s : build(st, { diff: app.prefs.diff, net: run.net, attempt: run.att, bio: run.bio });
        if (app.quick) { s.rounds = Math.min(s.rounds, 2); s.pl[0].pts += 20000; }
        const r = await new Promise(res => playBoard({ kind: 'story', s, spec: st, resumed, title: st.title, goal: goalText(st.goal), venue: C.venue, chatter: true, score: C.id === 'emperor' ? 'emperor' : undefined,
          watch: st.goal.who ? s.pl.findIndex(p => p.who === st.goal.who) : -1, judge: x => (app.quick ? { ...verdict(x, st.goal), won: true } : verdict(x, st.goal)),
          onSave: x => { run.s = x; saveRun(run); }, onEnd: res }));
        if (!live()) return;
        run.s = null;
        // a won board need not be played again by anyone who leaves from its result
        if (r.won && run.step + 1 < C.steps.length) { saveRun({ ...run, step: run.step + 1, li: 0, att: 0 }); app.run = run; app.keep({ step: run.step + 1 }); } else saveRun(run);
        app.keep(tallyGame(r.won));
        if (!r.won) { app.talk.quiet(); app.talk.bark(`${C.id}.lost`, { now: true }); }
        const choice = await new Promise(res => result({ won: r.won, s: r.s, title: r.won ? 'The board is yours' : 'The board is lost', text: `${goalText(st.goal)}. You finished ${ordinal(r.place)}${r.gap < 0 ? `, ${fmt(-r.gap)} behind` : ''}.`,
          buttons: r.won ? [['r-next', 'Continue', () => res('next')], ['r-again', 'Play again', () => res('again')], ['r-menu', 'Menu', title]]
            : [['r-again', 'Try again', () => res('again')], ['r-next', 'Go on with the story', () => res('next')], ['r-menu', 'Menu', title]] }));
        if (!live()) return;
        endBoard();
        if (r.won) app.triumphs++;
        if (choice === 'next') break;
        run.att++;
      }
    }
    first = false;
  }
  const nx = ch + 1; saveRun(null); finished('chapter');
  app.keep({ done: progress.data.done | (1 << ch), at: Math.min(nx, CHAPTERS.length - 1), step: 0 });
  if (nx < CHAPTERS.length) { if (app.quick && !Q.has('on')) { result({ won: true, title: `${C.title} complete`, buttons: [['r-next', 'Next chapter', () => story(nx)], ['r-menu', 'Menu', title]] }); return; } return story(nx); }
  app.sound.score('theme');
  result({ won: true, title: 'The game is over', text: 'You have played the Main Series from the first round to the fire at Castle Klaff.', extra: h('p.fine', describe(progress.data)), buttons: [['r-menu', 'Return to the menu', title], ['r-free', 'Free play', () => { title(); M.free(app); }]] });
}
app.story = story;
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');

function brief(st, run) {
  return new Promise(res => {
    const carry = Math.round(run.net * (st.carry ?? 1));
    const draw = () => screen('brief', h('div.sheet.side#brief', h('small.kick', BOARDS[st.board].name), h('h2', st.title), h('p', st.brief),
      h('dl', h('dt', 'Goal'), h('dd', goalText(st.goal)), h('dt', 'Length'), h('dd', `${st.rounds} rounds`), h('dt', 'Opponents'), h('dd', st.foes.length > 3 ? `${st.foes[0].name} and ${st.foes.length - 1} others` : st.foes.map(f => f.name).join(' and ')),
        carry ? [h('dt', 'Lesser games'), h('dd', carry > 0 ? 'You carry an advantage in pieces and cards' : 'You begin a piece short')] : null),
      h('p.fine', BOARDS[st.board].text),
      carry > 0 ? M.seg('Biotechs', [[-1, 'Fewer'], [0, 'Usual'], [1, 'More']], run.bio, v => { run.bio = v; draw(); }) : null,
      M.seg('Challenge', DIFFICULTY.map((d, i) => [i, d]), app.prefs.diff, v => { app.prefs.diff = v; app.savePrefs(); draw(); }),
      h('div.btns', btn('Take your place', click(res, 'open'), 'primary', { id: 'go' }), btn('Rules', click(() => M.codex(app, draw, 'rules')), '', { id: 'brief-rules' }), btn('Menu', click(title, 'back'), '', { id: 'brief-menu' }))));
    draw();
  });
}

// ------------------------------------------------------------ free play
function skirmishState(c) {
  const players = [{ name: 'You', pr: c.pr }];
  for (let i = 1; i < c.n; i++) players.push({ name: RIVALS[i - 1], pr: (c.pr + 1 + ((i - 1 + c.seed) % 5)) % 6, ai: { lv: c.lv, st: STYLES[(i + c.seed) % STYLES.length] } });
  players[0].adv = Math.max(-1, Math.min(2, c.net || 0));
  const first = c.n === 2 ? c.seed % 2 : 0;
  return E.createGame({ seed: c.seed, board: c.board, rounds: c.rounds, players, order: players.map((_, i) => (i + first) % c.n) });
}
async function skirmish(cfg, run) {
  const f = stopAll(), live = alive(f), c = { seed: seedNow(), ...cfg };
  app.ctx = { kind: 'free', restart: () => skirmish({ ...cfg, seed: seedNow() }) };
  app.talk.load('common'); progress.start('azad-v1');
  if (c.lesser && !run && c.net === undefined) {
    screen('lesser'); app.sound.score('lesser');
    if (!(await open(c.venue, backdrop(c.board, 2, 4, 2)))) return;
    app.dir.wide(2); c.net = 0;
    const ids = [0, 1, 2].map(i => LESSER[(c.seed + i * 2) % 6].id);
    for (let i = 0; i < 3; i++) {
      c.net += await new Promise(res => { app.table = new LesserTable(app, { id: ids[i], lv: c.lv, vs: RIVALS[0], seed: c.seed + i, label: `Lesser game ${i + 1} of 3`, first: i === 0, canSkip: true, onMenu: () => app.pause(), onEnd: res }); });
      if (!live()) return; app.table.destroy(); app.table = null;
    }
    app.dir.clear();
  }
  const s = run ? run.s : skirmishState(c);
  if (app.auto) s.rounds = 2;
  await playBoard({ kind: 'free', s, resumed: !!run, title: c.n === 2 ? `Duel with ${RIVALS[0]}` : `A table of ${c.n}`, goal: `Finish first · ${AI.LEVELS[c.lv].name}`, venue: c.venue, chatter: true,
    onSave: x => saveRun({ v: 1, kind: 'skirmish', cfg: c, s: x }),
    onEnd: r => {
      saveRun(null); const raw = E.scores(r.s)[0], score = Math.min(MAX_SCORE, Math.round(raw * LEVEL_K[c.lv] * (10 / Math.max(6, c.rounds))));
      const ranked = r.won && !run && !app.quick && c.rounds >= 8;
      if (!app.quick) had = true;
      if (!app.quick) progress.finish(ranked ? score : null, bump(progress.data, tallyGame(r.won, ranked ? { best: Math.max(progress.data.best, score) } : {})));
      if (r.won) app.triumphs++;
      result({ won: r.won, s: r.s, ranked, title: r.won ? 'Victory' : 'Defeat', text: ranked ? `Casual ranked score ${fmt(score)}.` : r.won ? 'The board is yours.' : `${r.s.pl[E.placings(r.s)[0]].name} takes the board.`,
        buttons: [['r-again', 'Play again', () => skirmish({ ...cfg, seed: seedNow(), net: undefined })], ['r-setup', 'Change table', () => { title(); M.free(app); }], ['r-menu', 'Menu', title]] });
    } });
}
app.skirmish = skirmish;

async function puzzle(i) {
  const f = stopAll(), P = PUZZLES[i];
  app.ctx = { kind: 'puzzle', restart: () => puzzle(i) }; progress.hold(); app.talk.load('common');
  const s = P.make();
  await playBoard({ kind: 'puzzle', s, puzzle: P, title: P.name, goal: P.text, venue: 'ship', score: 'voyage', small: true, view: 'seat',
    onEnd: r => {
      if (f !== app.flow) return;
      if (r.quit) { title(); M.puzzles(app); return; }
      if (r.won) app.keep({ solved: progress.data.solved | (1 << i) });
      result({ won: r.won, title: r.won ? 'Solved' : 'Unsolved', text: r.won ? `${P.name}. ${bits(progress.data.solved)} of ${PUZZLES.length} solved.` : P.text,
        buttons: [r.won && PUZZLES[i + 1] ? ['r-next', 'Next set piece', () => puzzle(i + 1)] : null, ['r-again', r.won ? 'Play again' : 'Try again', () => puzzle(i)], ['r-menu', 'All set pieces', () => { title(); M.puzzles(app); }]] });
    } });
}
app.puzzle = puzzle;

async function practise(id, lv = 1) {
  const f = stopAll(); app.ctx = { kind: 'lesser', restart: () => practise(id, lv) }; progress.hold(); app.talk.load('common');
  screen('lesser'); app.sound.score('lesser');
  if (!(await open('hall', backdrop(0, 2, 4, 2)))) return; app.dir.wide(3);
  const mark = r => { finished('lesser'); if (r > 0) app.keep({ won: progress.data.won | (1 << LESSER.findIndex(g => g.id === id)) }); };
  const back = () => { title(); M.lesser(app); };
  app.ctx.quit = back;
  app.table = new LesserTable(app, { id, lv, vs: RIVALS[lv % 9], seed: seedNow(), label: `Practice · ${AI.LEVELS[lv].name}`, onMenu: () => app.pause(), again: r => { mark(r); practise(id, lv); }, onEnd: r => { mark(r); if (f === app.flow) back(); } });
}
app.practise = practise;

// ------------------------------------------------------------ live tables
app.enterLive = o => {
  if (!app.lobby) return app.toast(explain('offline'));
  stopAll(); app.ctx = { kind: 'live', o }; app.liveOpts = o; progress.hold(); app.talk.load('common');
  M.lobby(app, null, null, o);
  app.lobby.enter(o);
};
function wireLobby(client) {
  app.lobby = new Lobby(client, {
    lobby: (v, L) => { if (app.ctx?.kind === 'live' && !app.game) M.lobby(app, v, L, app.liveOpts); },
    problem: c => app.toast(explain(c)),
    closed: r => {
      if (app.ctx?.kind !== 'live') return;
      const o = app.liveOpts;
      if (o.quick && r === 'expired') { M.noRival(app, o); return; }
      title(); M.live(app); app.toast(explain(r), 5000);
    },
    start: async net => {
      const f = app.flow, venue = ['castle', 'palace', 'prow', 'marquee'][net.state.seed % 4];
      await playBoard({ kind: 'live', s: net.state, me: net.me, net, title: 'Live table', goal: 'Finish first', venue,
        onClosed: r => { if (f !== app.flow) return; result({ won: false, title: 'The table has closed', text: explain(r), buttons: [['r-menu', 'Menu', title]] }); },
        onEnd: r => {
          if (f !== app.flow) return; app.keep(tallyGame(r.won, { live: progress.data.live + (r.won ? 1 : 0) }));
          result({ won: r.won, s: r.s, me: net.me, title: r.won ? 'Victory' : 'Defeat', text: r.s.why === 'left' ? 'Your rival left the table.' : r.won ? 'The board is yours.' : `${r.s.pl[E.placings(r.s)[0]].name} takes the board.`,
            buttons: [['r-again', 'Find another game', () => app.enterLive({ ...app.liveOpts, quick: true, code: undefined })], ['r-menu', 'Menu', title]] });
        } });
    },
  });
}

// ------------------------------------------------------------ pause
app.pause = () => {
  if (app.paused || !app.ctx) return;
  app.paused = true; app.back = app.screen; app.input.enabled = false; app.input.clear(); app.talk.pause(true); document.body.classList.add('paused'); app.hall.leave();
  drawPause();
};
function drawPause() {
  const c = app.ctx, g = app.game;
  screen('paused', h('nav.menu#pausemenu', h('h2', 'Paused'), g ? h('p.sub', g.goal()) : null, c.kind === 'live' ? h('p.fine', 'The clock keeps running at a live table.') : null,
    h('div.items', btn('Resume', click(unpause, 'back'), 'item primary', { id: 'p-resume' }),
      c.restart ? btn(c.kind === 'story' ? 'Restart this step' : 'Restart', click(c.restart), 'item', { id: 'p-restart' }) : null,
      c.skip && !(c.kind === 'story' && c.ch === CHAPTERS.length - 1 && app.run?.step >= CHAPTERS[c.ch].steps.length - 1) ? btn(c.kind === 'story' ? 'Skip this step' : 'Skip this lesson', click(c.skip), 'item', { id: 'p-skip' }) : null,
      btn('Codex', click(() => M.codex(app, drawPause, 'rules')), 'item', { id: 'p-codex' }), btn('Settings', click(() => M.settings(app, drawPause)), 'item', { id: 'p-settings' }),
      g && !g.oneTurn && g.state === 'play' ? btn('Concede', click(() => { unpause(); g.concede(); }), 'item', { id: 'p-concede' }) : null,
      btn(c.kind === 'live' ? 'Leave the table' : 'Leave to menu', click(c.quit || title, 'back'), 'item', { id: 'p-quit' })),
    c.kind === 'story' || c.kind === 'free' ? h('p.fine', 'Your place is saved.') : null));
}
function unpause() { if (!app.paused) return; app.paused = false; document.body.classList.remove('paused'); app.talk.pause(false); screen(app.back); app.game?.refresh(); if (app.game?.social && !app.game.S.net) app.hall.attach(); }
app.unpause = unpause;
app.applyPrefs = () => { app.sound.apply(); app.stage.apply(); app.stage.setQuality(app.prefs.quality); app.talk.syncAuto(); document.documentElement.style.setProperty('--ui', app.prefs.ui); app.savePrefs(); };

// ------------------------------------------------------------ input
function bindInput() {
  const rig = app.stage.rig;
  app.input = new Input($('#scene'), $('#stick'), app.prefs, {
    action: a => app.game?.action(a),
    tap: (x, y, t) => { app.stage.touched = t; app.game?.tap(x, y, t); },
    hover: (x, y) => { app.hoverAt = [x, y]; },
    drag: (dx, dy, o) => { if (app.game) app.game.turnTo = undefined; if (rig.mode === 'seat' && !o.alt) rig.pan(dx, dy, innerHeight); else rig.look(dx * o.k, dy * o.k * o.inv); },
    twist: (da, dx, dy) => { if (rig.mode === 'seat') { rig.look(-da, dy * 0.004); } else rig.look(dx * 0.004, 0); },
    look: (dx, dy) => rig.look(dx, dy), zoom: k => rig.zoom(k),
    idleTap: () => { if (app.screen === 'scene' && app.talk.active) app.talk.next(); },
    menuKey: a => {
      if (app.screen === 'scene') { if (a === 'menu') app.pause(); else if (a === 'confirm' || a === 'end') app.talk.next(); else return false; return true; }
      if (app.screen === 'lesser' && a === 'menu') { app.pause(); return true; }
      if (app.screen === 'paused' && (a === 'menu' || a === 'cancel')) { unpause(); return true; }
      if (a === 'menu' || a === 'cancel') { const b = $('#screen [data-back]'); if (b) { b.click(); return true; } }
      return false;
    },
  });
  $('#talk').prepend(ibtn('menu', 'Menu', () => app.pause(), { id: 't-menu' }));
}

// ------------------------------------------------------------ the open hall
function hallTick(dt) {
  const g = app.game, st = app.stage; if (!g || !g.social) return;
  const vi = Math.max(0, VENUES.indexOf(st.venue.id));
  app.hall.update(dt, { x: st.rig.x, z: st.rig.z, r: st.me?.yaw || 0, v: vi, m: g.kind === 'story' ? 1 : g.kind === 'puzzle' ? 2 : 0, p: g.S.scores()[g.S.me], g: bits(progress.data.done), e: app.triumphs });
  const n = app.hall.peers.size, s = app.hall.status;
  g.hud.net(s === 'live' ? (n ? `Live · ${n} other player${n > 1 ? 's' : ''} in the halls` : 'Live · no one else in the halls') : s === 'off' ? 'Offline' : 'Connecting…');
  g.hud.el.dataset.peers = n;
  for (const [k, a] of st.actors) if (k.startsWith('peer') && !app.hall.peers.has(a.peer)) st.dropActor(k);
  let i = 0;
  for (const p of app.hall.peers.values()) {
    // Visitors from other halls stroll the rim; those in this hall walk where they walk.
    const same = p.v === vi, ang = (p.id * 2.4) % 6.283, d = st.R + 3.5;
    let x = same ? p.x : Math.cos(ang) * d + p.x * 0.08, z = same ? p.z : Math.sin(ang) * d + p.z * 0.08; const l = Math.hypot(x, z); if (l > st.venue.roam) { x *= st.venue.roam / l; z *= st.venue.roam / l; }
    let a = st.actors.get('peer' + p.id);
    if (!a) { if (i++ > 5) continue; a = st.actor('peer' + p.id, ['rival1', 'rival2', 'rival3', 'officer'][p.id % 4], { tint: st.color(2 + (p.id % 8)) }); if (!a) continue; a.peer = p.id; a.place(x, st.ground(x, z), z, p.r); }
    const far = Math.hypot(x - a.pos.x, z - a.pos.z); if (far > 15) a.place(x, st.ground(x, z), z); else if (far > 0.4) a.go(x, z, Math.max(2.5, far * 3)); else a.want = p.r;
  }
}

// ------------------------------------------------------------ loop
let last = 0, hoverT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last; last = now; const dt = Math.min(T.maxDtS, Math.max(0, raw / 1000));
  if (document.hidden) return;
  const st = app.stage, inp = app.input.poll(dt), wall = Math.min(0.25, raw / 1000);
  app.talk.update(wall);
  if (app.game && (!app.paused || app.game.S.net)) {
    app.game.update(dt, inp);
    if (app.hoverAt && (hoverT -= dt) <= 0) { hoverT = 0.06; app.game.hover(...app.hoverAt); app.hoverAt = null; }
    hallTick(dt);
  }
  st.update(dt, inp);
  app.sound.update(dt, app.game && st.rig.mode === 'walk' ? Math.hypot(st.rig.vx, st.rig.vz) : 0);
  // behind a full panel, draw less often
  app.skipF = (app.skipF || 0) + 1;
  if (app.screen === 'lesser' && app.skipF % 3) return;
  if (app.auto && now - (app.drawnAt || 0) < 1000) return; app.drawnAt = now;
  st.render(dt); if (app.prefs.quality === 'auto') st.r.pace(raw);
}

async function boot() {
  document.body.append(holder);
  document.documentElement.style.setProperty('--ui', app.prefs.ui);
  fill($('#screen'), h('div.loading', h('h1', 'Azad'), h('p', 'Setting out the boards…')));
  app.sound = new Sound(app.prefs);
  try { app.stage = new Stage($('#scene'), app.prefs, app.sound); } catch (e) { console.warn(e); return fail('Azad needs WebGL 2, which this browser could not start.'); }
  $('#scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Reload to continue; your progress is saved.'); });
  const size = () => app.stage.resize(innerWidth, innerHeight); addEventListener('resize', size); size();
  bindInput(); app.hud = new Hud(app); app.talk = new Talk(app); app.dir = new Director(app);
  app.hall = new Hall({ emote: (p, k) => { const e = EMOTES[k]; if (!e || !app.game) return; app.stage.actors.get('peer' + p.id)?.act(e[1]); app.hud.feed(`${p.name}: ${e[0]}`, '#c8b8e8'); app.sound.play('emote', 0.6); },
    triumph: p => app.game && app.hud.feed(`${p.name} has won a board`, '#c8b8e8') });
  try { await app.stage.load(); } catch (e) { console.error(e); return fail('The game could not be loaded. Check your connection and reload.'); }
  if (Q.has('trailer')) { const m = await import('./trailer.js'); return m.run(app, { backdrop, playBoard, screen }); }
  let lifecycle = (a, b) => document.addEventListener('visibilitychange', () => (document.hidden ? a() : b()));
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('azad', { initial: blank(), valid: validRecord, legacy: () => null, describe }); lifecycle = mod.lifecycle; had = any(progress.data); } catch { /* memory only */ }
  lifecycle(() => { app.input.clear(); if (app.game && !app.game.S.net && app.game.state === 'play' && !app.quick) app.pause(); app.hall.leave(); }, () => { last = performance.now(); if (app.game?.social && !app.game.S.net && !app.paused) app.hall.attach(); });
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  title();
  if (!app.quick || Q.has('net')) {
    progress.mount?.({ hosts: [$('#labs-anchor')], boards: { 'azad-v1': 'Best free-play score (casual)' }, describe, formatScore: fmt,
      apply: (d, reset) => { if (reset && had) saveRun(null); had = any(d); if (app.screen === 'title') drawTitle(); },
      ready: c => { app.client = c; app.hall.setClient(c); wireLobby(c); if (app.screen === 'live') M.live(app); } });
    const off = () => { if (!app.client) { app.hall.unavailable = true; app.offline = true; if (app.screen === 'live') M.live(app); } };
    if (!progress.mount) off(); else setTimeout(off, 8000);
  } else app.offline = true;
  const code = Q.get('table'); if (code && /^[A-Z2-9]{8}$/.test(code)) { app.invite = code; M.live(app); }
}
if (Q.has('debug') || app.quick) window.AZAD = app;
boot();
