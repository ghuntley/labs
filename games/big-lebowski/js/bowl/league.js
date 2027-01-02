// League night: a mode outside the story, built as a one-scene chapter so it shares the stage, HUD and input.
// `league(ctx)` returns a chapter definition. ctx: { link, live, board: { start(), finish(score) }, best, seed, quick }.
// The scene talks to the network through ctx.link (see app/live.js) and must work with no network at all.
import { Card, Co, HELP, delivery, react, callout } from './index.js';
import { LaneRun, BALLS } from './runner.js';
import { Echo } from './plan.js';
import { unpack, pack } from './aim.js';
import { rig, fit } from './camera.js';
import { sheetPanel } from './hud.js';
import { turn, liveTotal, quickTotal } from './score.js';
import { ALLPINS, maskOf, pinsOf, laneX } from './lane.js';
import { Room, MODE, FORMATS, STATUS, EMOTE, GESTURES, EMOTES } from './net.js';
import { BT, LT } from './tuning.js';
import { mulberry } from '../core/world.js';
import lines from './heckle.js';

export const LEAGUE = MODE;

export const REGULARS = [
  { id: 'walter', name: 'Walter', style: 'power', skill: 0.72 },
  { id: 'donny', name: 'Donny', style: 'steady', skill: 0.8 },
  { id: 'quintana', name: 'Jesus', style: 'showboat', skill: 0.9 },
  { id: 'smokey', name: 'Smokey', style: 'straight', skill: 0.6 },
];
// Bodies other players appear in, by their choice or seat.
export const GUESTS = ['bowler', 'bowler2', 'marty', 'bowler4', 'liam', 'bowler3', 'brandt', 'dafino'];
const GUEST_BALLS = ['#1f8f8b', '#c77d1a', '#8e2c78', '#3f9d3a'];
const HOME = 1, LANES = [2, 0, 3];
const LABEL = ['Quick three', 'Five frames', 'Full game · ten frames'];
const SHORT = ['Quick three', 'Five frames', 'Full game'];
const WORDS = { 3: 'three', 5: 'five', 10: 'ten' };

const ordinal = n => ['1st', '2nd', '3rd', '4th', '5th'][n] || `${n + 1}th`;
// A plausible leave of n pins when all we know is the count.
const someLeave = n => ALLPINS.slice(10 - n);
const rackFor = (rolls, count, mask) => {
  const t = turn(rolls, count); if (t.done || t.standing === 10) return ALLPINS.slice();
  const p = pinsOf(mask || 0); return p.length === t.standing ? p : someLeave(t.standing);
};

export function league(ctx = {}) {
  const room = ctx.live && ctx.link ? new Room(ctx.link) : null;
  const rand = mulberry(ctx.seed || 1);
  const pickOne = a => a[Math.floor(rand() * a.length) % a.length];
  if (room) room.me.c = Math.floor(rand() * GUESTS.length);
  let best = ctx.best || 0;

  return {
    id: 'league', title: 'League Night', lines, session: room ? room.session : null, room,
    scenes: [{
      id: 'league', title: 'League Night', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', me: ['dude', 'lane1'], quiet: true,
      models: [...REGULARS.map(r => r.id), ...(room ? GUESTS : [])],
      *run(g) {
        const quick = !!(ctx.quick || g.quick);
        const L = g.state.league = { others: [], count: 5, card: null, phase: 'menu', room, games: 0, last: -99, said: {} };
        const me = g.me;
        let run = null, cam = null, c = {};

        // ------------------------------------------------------------ chatter
        const heckle = (who, what, force = false) => {
          if (quick) return false;
          const opts = [`${who}_${what}`, `${who}_${what}2`].filter(b => g.ch.blocks[b]);
          if (!opts.length) return false;
          if (!force && (g.time - L.last < LT.heckleGapSec || g.speaking || rand() > LT.heckleChance)) return false;
          const i = (L.said[who + what] = (L.said[who + what] ?? Math.floor(rand() * 2)) + 1);
          L.last = g.time; g.say(opts[i % opts.length], { now: force, drop: !force }); return true;
        };
        const ais = () => L.others.filter(o => o.ai);
        const anyAi = what => { const a = ais(); if (a.length) heckle(pickOne(a).id, what); };

        // ------------------------------------------------------------ scoreboard
        const rows = () => {
          const out = [{ name: 'You', rolls: L.card ? L.card.all : [], me: true, color: BALLS.dude }];
          for (const o of L.others) out.push({ name: o.name, rolls: o.shown, color: o.color, off: o.peer && !o.peer.on, o });
          for (const r of out) r.total = liveTotal(r.rolls, L.count);
          return out;
        };
        const board = (final = false) => {
          const R = rows();
          if (run && L.card) run.st.sheet = { name: 'You', rolls: L.card.all.slice(), count: L.count, total: R[0].total };
          for (const o of L.others) if (o.run) o.run.st.sheet = { name: o.name, rolls: o.shown.slice(), count: L.count, total: liveTotal(o.shown, L.count) };
          if (final) { R.sort((a, b) => b.total - a.total); for (const r of R) r.win = R[0].total > 0 && r.total === R[0].total; }
          const online = room?.together && room.count;
          const foot = `<span>${online ? `Live · ${room.count + 1} bowling` : 'Against the regulars'}</span><span>${best ? `Best ${best}` : L.count < 10 ? 'X = 20 · / = 15' : ''}</span>`;
          g.hud.panel = sheetPanel(R, L.count, { title: final ? 'Final standings' : '', foot });
          return R;
        };

        // ------------------------------------------------------------ the other lanes
        const freeLane = () => LANES.find(l => !L.others.some(o => o.lane === l));
        const rest = lane => ({ x: laneX(lane) + 0.2, y: 0, z: 4.7, ry: Math.PI });
        function seat(o) {
          o.lane = freeLane(); if (o.lane === undefined) return null;
          o.who = g.add(o.key, rest(o.lane), 'idle', { model: o.model, name: o.name, extra: !o.ai, fixed: true });
          o.run = new LaneRun(g, { lane: o.lane, who: o.who, ball: o.color, style: o.style || 'steady', bg: true, vol: o.ai ? LT.aiVolume : LT.peerVolume, quick });
          o.shown = []; o.run.setRack(ALLPINS);
          L.others.push(o); L.others.sort((a, b) => LANES.indexOf(a.lane) - LANES.indexOf(b.lane));
          o.co = new Co(o.ai ? aiLoop(o) : peerLoop(o));
          return o;
        }
        function unseat(o) {
          o.run.dispose(); g.drop(o.key); L.others = L.others.filter(x => x !== o); o.gone = true;
        }
        const clearLanes = () => { for (const o of L.others.slice()) unseat(o); };
        function* walkBack(o) {
          const w = o.who; o.run.land();
          if (quick) return;
          const t = w.walk(rest(o.lane), { speed: 1.5, direct: true, face: Math.PI });
          let n = 0; while (!t.done && n < 4) { n += g.dt; yield; }
          w.stop(); w.face(Math.PI);
        }
        function* afterRoll(o, r, next, more) {
          o.run.st.call = r.strike ? 'Strike!' : r.spare ? 'Spare!' : '';
          react(o.run, r); board();
          yield quick ? 0.2 : 1.0;
          o.run.st.call = ''; o.who.feel(null);
          if (more) { o.back = new Co(walkBack(o)); yield o.run.sweep(next, quick ? 0.5 : 1.6); }
          else yield walkBack(o);
        }

        function* aiLoop(o) {
          const card = o.card = new Card({ frames: L.count });
          yield quick ? 0.3 : 1.5 + LANES.indexOf(o.lane) * 1.7 + rand();
          while (card.more) {
            // keep roughly in step with the player
            const mine = L.card ? L.card.frame : 0, ahead = card.frame - mine, iDone = !L.card?.more;
            if (!quick && !iDone && ahead > 1) { let t = 0; while (t < LT.aiAheadSec && L.card?.more && card.frame - L.card.frame > 1) { t += g.dt; yield; } }
            const hurry = quick || iDone || ahead < -LT.aiBehindFrames;
            while (o.back && !o.back.done && !hurry) yield;
            o.back = null; o.who.stop();
            const before = card.rack.length;
            const out = yield delivery(g, o.run, { cpu: true, skill: o.skill, quick: hurry, wait: hurry ? 0.3 : 0.8 });
            const r = card.add(out.left, { gutter: out.gutter }); o.shown = card.all.slice();
            if (r.strike) heckle(o.id, 'strike'); else if ((before === 10 && r.pins < 6) || (before < 10 && r.left.length && r.pins === 0)) heckle(o.id, 'miss');
            yield afterRoll(o, r, card.rack, card.more);
            if (card.more && !hurry) yield LT.aiGapMinSec + rand() * (LT.aiGapMaxSec - LT.aiGapMinSec);
          }
          o.done = true;
        }

        function* peerLoop(o) {
          const p = o.peer; let streak = 0;
          const sync = () => { o.shown = p.rolls.slice(); o.run.setRack(rackFor(p.rolls, L.count, p.k)); board(); };
          p.queue = []; p.reset = false; sync();
          for (;;) {
            if (p.reset) { p.reset = false; streak = 0; sync(); }
            const q = p.queue.shift();
            if (!q) {
              if (o.shown.length !== p.rolls.length) sync();
              const idle = p.on && p.in && !p.done && p.s === STATUS.aiming;
              if (idle && !o.back) {
                if (o.run.st.phase !== 'ready') { o.who.stop(); o.run.ready(p.x); }
                else if (Math.abs(o.run.relX - p.x) > 0.005) o.run.shift(o.run.relX + (p.x - o.run.relX) * Math.min(1, g.dt * 6));
              }
              yield; continue;
            }
            if (q.n !== o.shown.length + 1) { o.shown = p.rolls.slice(0, q.n - 1); }
            const rack = pinsOf(q.m), left = pinsOf(q.k), Lq = unpack(q.t);
            o.back = null; o.who.stop(); o.run.setRack(rack);
            const out = yield delivery(g, o.run, { cpu: true, launch: Lq, job: new Echo(Lq, rack, left), wait: 0.15, quick: quick || p.queue.length > 0 });
            const n = rack.length - left.length, r = { pins: n, strike: rack.length === 10 && n === 10, spare: rack.length < 10 && !left.length, left, i: q.n, gutter: !n };
            streak = r.strike ? streak + 1 : 0;
            o.shown = p.rolls.slice(0, q.n);
            if (r.strike || r.spare) g.toast(`${o.name}: ${callout(r, streak, rack.length)}`);
            const more = !turn(o.shown, L.count).done;
            yield afterRoll(o, r, rackFor(o.shown, L.count, maskOf(out.left)), more);
          }
        }

        function fillAi() {
          const pool = REGULARS.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          // Walter or Donny is always about
          const lead = pool.findIndex(r => r.id === 'walter' || r.id === 'donny'); pool.unshift(...pool.splice(lead, 1));
          for (const r of pool.slice(0, 3)) seat({ ai: true, key: r.id, id: r.id, name: r.name, model: r.id, style: r.style, skill: r.skill, color: BALLS[r.id] });
        }
        const company = () => !!(room && room.together && room.others.some(p => p.in || p.rolls.length));
        function syncPeers() {
          if (!room || L.phase === 'menu' || L.phase === 'final') return;
          const want = room.together ? [...room.peers.values()].filter(p => (p.on && p.in) || p.rolls.length) : [];
          for (const o of L.others.slice()) if (o.peer && !want.includes(o.peer)) { unseat(o); board(); }
          if (want.length && ais().length) { for (const o of ais()) unseat(o); g.quiet(); }
          for (const p of want) if (!L.others.some(o => o.peer === p)) {
            const used = new Set(L.others.map(o => o.model)); let m = GUESTS[p.c % GUESTS.length];
            for (let i = 0; used.has(m) && i < GUESTS.length; i++) m = GUESTS[(p.c + i + 1) % GUESTS.length];
            seat({ peer: p, key: 'peer' + p.id, name: p.name, model: m, color: GUEST_BALLS[p.lane % 4] }); board();
          }
          // left alone early in a game: the regulars step in
          if (!L.others.length && L.phase === 'play' && L.card && L.card.frame < 2 && !L.refill) { L.refill = g.time + 3; }
          if (L.refill && g.time > L.refill) { L.refill = 0; if (!L.others.length && L.phase === 'play') { fillAi(); board(); } }
        }

        let syncT = 0;
        g.tick(dt => {
          if (room) for (const e of room.take()) {
            if (e.k === 'join') g.toast(`${e.p.name} walked in`);
            else if (e.k === 'leave') g.toast(`${e.p.name} headed out`);
            else if (e.k === 'emote') { const o = L.others.find(x => x.peer === e.p); if (o && !o.run.walking) o.who.act(GESTURES[e.e], 1.3); g.toast(`${e.p.name} ${EMOTES[e.e]}`); }
            else if (e.k === 'apart' && L.phase === 'play') { if (!L.card.all.length && !L.rolling) L.switchTo = room.fixed; else g.toast('The room is playing another format. You’ll join the next game.'); }
            else if (e.k === 'round' && L.phase === 'play' && L.card) {
              // the room moved on without us: carry an unfinished card into the new round
              if (room.w.ph === 0 || room.w.f === room.me.f) { room.me.g = room.w.g; room.send(); }
            }
          }
          if ((syncT -= dt) <= 0) {
            syncT = 0.25; syncPeers();
            // someone else fixed the format before we rolled
            if (room?.together && L.phase === 'play' && room.fixed >= 0 && room.fixed !== room.me.f && !L.card.all.length && !L.rolling) L.switchTo = room.fixed;
          }
          for (const o of L.others) {
            if (o.back) { o.back.step(dt); if (o.back.done) o.back = null; }
            o.co.step(dt);
          }
        });

        // ------------------------------------------------------------ choosing
        const lobbyCam = () => { let t = 0; return dt => { t += dt; const a = Math.sin(t * 0.08); return { pos: [2.5 + a * 2.5, 2.3, 9.5], at: [1.7 + a, 0.6, -8], fov: 52, k: 2 }; }; };
        function* choose() {
          L.phase = 'menu'; L.card = null; g.camera(lobbyCam());
          me.place(rest(HOME), 'idle');
          if (room) { Object.assign(room.me, { s: STATUS.choosing, rolls: [], t: [] }); room.send(); }
          if (quick) return 0;
          if (room && !room.live) { yield; yield g.till(() => room.live || ctx.link.unavailable || ctx.link.stopped || ctx.link.status === 'retrying', LT.connectWaitSec); }
          for (;;) {
            if (room?.live && room.w.ph === 2 && room.count) {
              // between games: ask for the next one
              Object.assign(room.me, { g: room.w.g, f: room.w.f, s: STATUS.ready, rolls: [], t: [] }); room.send();
              g.goal('Next game starts shortly');
              const stop = g.tick(() => { g.hud.timer = Math.ceil(room.left); });
              yield g.till(() => !room.live || room.w.ph !== 2 || !room.count, 25); stop(); g.hud.timer = null; g.goal('');
            }
            if (room?.live && room.w.ph === 2) { Object.assign(room.me, { g: room.w.g, f: room.w.f, s: STATUS.ready, rolls: [], t: [] }); room.send(); yield g.till(() => !room.live || room.w.ph !== 2, 2); }
            const fixed = room ? room.fixed : -1;
            if (fixed >= 0) {
              const i = yield g.choose([{ text: `Join the game · ${WORDS[FORMATS[fixed]]} frames` }, { text: 'Leave the alley' }], { prompt: `${room.count} ${room.count === 1 ? 'bowler' : 'bowlers'} on the lanes` });
              if (i === 1) return -1;
              if (room.live && room.w.ph === 2) continue;
              return room.fixed >= 0 ? room.fixed : fixed;
            }
            const order = [1, 2, 0];
            const ask = g.choose(order.map(f => ({ text: LABEL[f] })), { prompt: room?.count ? 'How long a game?' : 'How long a game against the regulars?' });
            // if someone else starts meanwhile, offer to join instead
            let moved = false;
            const watch = g.tick(() => { if (g.ask && room && (room.fixed >= 0 || (room.live && room.w.ph === 2))) { moved = true; g.ask.pick = 0; } });
            const i = yield ask; watch();
            if (moved || (room && room.fixed >= 0)) continue;
            return order[i];
          }
        }

        // ------------------------------------------------------------ one game
        function* play() {
          const card = L.card; let prev = null, sinceReplay = LT.replayEvery;
          run.setRack(card.rack); board();
          const status = () => { g.hud.count = `Frame ${card.frame + 1} of ${L.count}`; };
          while (card.more) {
            status(); run.st.call = ''; me.feel(null);
            const before = card.rack.length, rack = card.rack.slice(); let idle = 0;
            c = { quick, cam, drama: !quick, buttons: { act: 'Set' },
              ctl: { easy: g.assist, prev, win: 1, help: 0.15, magnet: 0.6 },
              idle: ctl => {
                idle += g.dt;
                if (room) { room.me.x = ctl.I.from; room.me.s = STATUS.aiming; }
                if (idle > LT.idleNudgeSec) { idle = 0; anyAi('poor'); }
              },
              abort: () => L.switchTo >= 0,
              onStart: r => { L.rolling = true; if (room) { room.me.s = STATUS.rolling; } },
              onLaunch: out => {
                // tell the others as the ball leaves the hand, so they see it alongside
                if (room) { Object.assign(room.me, { rolls: card.all.concat(out.count), t: pack(out.launch), m: maskOf(rack), k: maskOf(out.left) }); room.send(); }
              } };
            const out = yield delivery(g, run, c);
            if (!out) return 'switch';
            prev = c.prev || prev;
            const r = card.add(out.left, { gutter: out.gutter }); L.rolling = false;
            board(); run.st.call = r.strike ? 'Strike!' : r.spare ? 'Spare!' : '';
            g.judge(r.strike || r.spare ? 2 : r.pins >= Math.min(6, Math.ceil(before * 0.6)) ? 1 : 0, callout(r, card.streak, before));
            if (r.strike) { if (!quick) g.sfx('cheer', 0.4); anyAi('nice'); }
            else if ((before === 10 && r.pins < 5) || (before < 10 && !r.pins)) anyAi('poor');
            react(run, r);
            sinceReplay++;
            if (r.strike && !quick && sinceReplay >= LT.replayEvery && (card.streak >= 2 || !card.more)) {
              sinceReplay = 0; yield 0.4;
              cam.rig.n = (g.state.replays = (g.state.replays || 0) + 1); run.replay(); cam.rig.set('replay', { side: 1 }); g.hud.count = 'Replay';
              let t = 0; while (!run.tick(g.dt, BT.replayRate)) { t += g.dt; if (t > 0.4 && (g.inp.press || g.inp.ppress)) break; yield; }
              run.endReplay(); status(); cam.rig.set('deck');
            }
            let t = 0; const hold = quick ? 0.2 : LT.holdSec + (r.strike ? 0.3 : 0);
            while (t < hold) { t += g.dt; run.tick(g.dt); if (t > 0.3 && (g.inp.press || g.inp.ppress)) break; yield; }
            run.land();
            if (card.more) {
              if (quick) run.setRack(card.rack);
              else { cam.rig.set('aim'); me.place(run.stance(run.relX || 0), 'idle'); run.st.ball.on = false; yield run.sweep(card.rack, LT.sweepSec); }
            }
          }
          return 'done';
        }

        // Waits for the others to finish, watching whoever is still bowling.
        function* waitOthers() {
          L.phase = 'wait';
          const going = () => L.others.filter(o => (o.ai ? !o.done : o.peer.on && o.peer.in && !o.peer.done) || (o.peer && o.peer.queue.length));
          run.st.ball.on = false; run.st.call = '';
          me.walk(rest(HOME), { speed: 1.4, direct: true, face: Math.PI });
          let t = 0, focus = null, focusT = 0, view = null;
          const showing = () => L.others.some(o => o.peer && o.shown.length < o.peer.rolls.length);
          const over = () => !showing() && (!going().length || (room?.together && room.w.ph === 2));
          if (over()) return;
          g.ctl = 'tap';
          while (!over() && t < (quick ? 20 : LT.waitMaxSec)) {
            yield; t += g.dt; focusT -= g.dt;
            const G = going(); if (!G.length) G.push(...L.others.filter(o => o.peer && o.shown.length < o.peer.rolls.length)); if (!G.length) break;
            g.hud.goal = `Waiting for ${G.map(o => o.name).join(', ')}`; g.hud.count = '';
            g.hud.buttons = room?.together && room.count ? { act: 'Cheer', alt: 'Skip' } : { alt: 'Skip' };
            g.hud.hint = room?.together && room.count ? { keys: 'Space to cheer · Q to skip ahead', touch: '', pad: 'A to cheer · X to skip ahead' } : { keys: 'Q to skip ahead', touch: '', pad: 'X to skip ahead' };
            if (g.inp.press && t > 0.5 && room?.emote(EMOTE.cheer)) me.act('cheerOnce', 1.2);
            if (g.inp.alt && t > 0.5) break;
            if (!G.includes(focus) || (focusT <= 0 && focus.run.st.phase !== 'roll')) {
              focus = G.find(o => o !== focus && o.run.st.phase === 'roll') || G.find(o => o !== focus) || G[0];
              view = rig(focus.run, g); view.rig.set('side'); g.camera(view); focusT = 8;
            }
            const ph = focus.run.st.phase;
            view.rig.set(ph === 'roll' ? (focus.run.st.ball.d > 12 ? 'deck' : 'follow') : ph === 'settled' ? 'deck' : 'side');
          }
          g.hud.hint = ''; g.hud.buttons = null; g.hud.goal = '';
          // regulars still out there finish off screen
          for (const o of ais()) if (!o.done) {
            while (o.card.more) { const n = o.card.rack.length, k = Math.min(n, Math.round(n * (o.skill + (rand() - 0.4) * 0.5))); o.card.add(o.card.rack.slice(Math.max(0, k))); }
            o.shown = o.card.all.slice(); o.done = true; o.co.done = true; o.run.land(); o.run.setRack(ALLPINS); o.run.st.ball.on = false; o.run.st.phase = 'idle';
            o.run.st.sweep.on = false; o.who.place(rest(o.lane), 'idle');
          }
        }

        // ------------------------------------------------------------ the evening
        for (;;) {
          let f = yield choose();
          if (f < 0) return;
          for (;;) {
            L.count = FORMATS[f]; L.card = new Card({ frames: L.count }); L.switchTo = -1; L.rolling = false; L.refill = 0; L.phase = 'play';
            clearLanes();
            if (room) { room.begin(f); if (room.live && room.w.ph === 2) room.me.g = 0; }
            ctx.board?.start();
            run = new LaneRun(g, { lane: HOME, who: me, ball: BALLS.dude, style: 'steady', quick });
            cam = rig(run, g);
            if (company()) syncPeers(); else { fillAi(); if (!L.games) g.after(2.5, () => { if (ais()[0] && L.phase === 'play') heckle(ais()[0].id, 'hello', true); }); }
            g.toast(company() ? `${SHORT[f]} · live league` : `${SHORT[f]} against ${ais().map(o => o.name).join(', ')}`);
            let co;
            const res = yield g.play({
              kind: 'bowl', mode: 'drag', buttons: { act: g.assist ? 'Roll' : 'Set' }, goal: `Bowl ${WORDS[L.count]} frames`, help: HELP[g.assist ? 'easy' : 'full'], points: 0,
              start() { g.camera(cam); co = new Co((function* () { const r = yield play(); if (r === 'done') { L.score = quickTotal(L.card.all, L.count); ctx.board?.finish(Math.max(0, Math.min(300, L.score))); yield waitOthers(); } return r; })()); co.step(0); },
              update(dt) { const r = co.step(dt); return co.done ? r : undefined; },
              auto: () => (c.live ? c.live.auto(quick ? 0.2 : 0.8) : {}),
              skip: 'done',
            });
            if (res === 'switch') { if (L.switchTo >= 0) f = L.switchTo; run.dispose(); continue; }
            break;
          }

          // standings
          L.phase = 'final'; L.games++;
          for (const o of L.others) if (o.peer && o.peer.g === room.me.g) o.shown = o.peer.rolls.slice();
          const R = board(true), top = R[0], place = R.filter(r => r.total > L.score).length, tie = R.filter(r => r.total === top.total).length > 1;
          const record = L.score > best; if (record) { best = L.score; board(true); }
          L.result = { score: L.score, place, rows: R.map(r => [r.name, r.total]) };
          const all = [{ who: me, lane: HOME }, ...L.others];
          const spots = [0.9, 2.5, -0.7, 4.1];
          all.forEach((o, i) => { if (o.run) { o.co.done = true; o.back = null; o.run.land(); o.run.st.ball.on = false; o.run.st.sweep.on = false; o.run.st.phase = 'idle'; o.run.setRack(ALLPINS); } o.who.stop(); o.who.place({ x: spots[i], y: 0, z: 1.5 + (i % 2) * 0.3, ry: 0 }, 'idle'); });
          const winner = top.me ? me : top.o.who;
          winner.pose(winner.role === 'quintana' ? 'strut' : 'cheer').feel('joy');
          for (const o of all) if (o.who !== winner) { o.who.face(winner, true); o.who.act(o.id === 'quintana' || o.id === 'walter' ? 'headshake' : 'clap', 1.6); }
          const cx = (Math.min(...spots.slice(0, all.length)) + Math.max(...spots.slice(0, all.length))) / 2, span = 1.6 * all.length + 1;
          const fov = fit(40, g.aspect, span, 4.6);
          g.camera({ pos: [cx - 0.4, 1.45, 6.4], at: [cx, 1.15, 1.6], to: [cx + 0.4, 1.55, 6.0], sec: 10, fov, keepFov: true });
          g.sfx(place === 0 ? 'tada' : 'applause', 0.6);
          if (place === 0) { g.burst('confetti', [winner.x, 2.4, winner.z], { n: 40 }); const a = ais()[0]; if (a) heckle(a.id, 'lose', true); }
          else if (top.o.ai) heckle(top.o.id, 'win', true);
          const title = R.length === 1 ? `${L.score} pins` : tie ? (place === 0 ? 'It’s a tie!' : 'Tied at the top') : place === 0 ? 'You win!' : `${top.name} wins`;
          g.banner(title, `${L.score} pins${R.length > 1 ? ` · ${ordinal(place)} of ${R.length}` : ''}${record && L.score ? ' · New best' : ''}`, 'Final');
          yield quick ? 0.5 : LT.resultSec;
          const i = yield g.choose([{ text: 'Bowl again' }, { text: 'Call it a night' }], { prompt: `${title} · you scored ${L.score}` });
          g.hud.panel = null; g.quiet();
          for (const o of all) { o.who.pose('idle').feel(null); }
          run.dispose(); run = null; clearLanes();
          if (i === 1) return;
        }
      },
    }],
  };
}
