// The six chapters of a life. Each is a list of phases; every phase start is a checkpoint.
import { World } from './sim.js';
import { T } from './tuning.js';
import { clamp, damp, sign, approach, lerp } from './util.js';
import { SIBLINGS } from './content.js';

const W = 1600;
const near = (h, x, r = 90) => Math.abs(h.x - x) < r;
const hostiles = w => w.foes.filter(f => !f.dead && !f.objective && !f.part);

// Drip-feed a list of foes, keeping at most `cap` alive.
function waves(list, cap = 3, gap = 1.2) { return { list: [...list], cap, gap, cd: 0.5, total: list.length }; }
function feed(w, q, dt) {
  q.cd -= dt;
  const alive = hostiles(w).length;
  if (q.list.length && alive < q.cap && (q.cd <= 0 || alive === 0)) {
    const kind = q.list.shift(); q.cd = q.gap;
    spawnEdge(w, kind, q.list.length);
  }
  return !q.list.length && hostiles(w).length === 0;
}
export function spawnEdge(w, kind, i = 0) {
  const left = w.me.x > w.W * 0.65 ? true : w.me.x < w.W * 0.35 ? false : i % 2 === 0;
  const x = left ? -40 : w.W + 40;
  if (kind === 'harpy' || kind === 'wisp') return w.spawn(kind, x, w.r.range(280, 420));
  if (kind === 'ember') return w.spawn(kind, x, w.r.range(150, 350));
  return w.spawn(kind, x, 0);
}
const scaleList = (w, list) => (w.quick ? list.slice(0, Math.max(1, Math.ceil(list.length / 4))) : list);

function boss(w, kind, x, y = 0) {
  const f = w.spawn(kind, x, y, { hpK: w.quick ? 0.12 : (w.vars.bossK || 1) });
  w.boss = f; w.vars.aid = 3; w.emit('bossIn', { f, kind, name: f.D.name, title: f.D.title, x: f.x, y: f.y });
  return f;
}
function bossDown(w, f) {
  w.clearThreats(); w.timers = [];
  for (const g of w.foes) if (g !== f && !g.dead) { g.dead = true; g.deadT = 0; if (!g.part) w.emit('kill', { f: g, kind: g.kind, x: g.x, y: g.y + 40, dir: 1 }); }
  w.emit('bossDown', { f, kind: f.kind, x: f.x, y: f.y + (f.ay ?? 100) });
}
function exitGate(w, x, label) { w.vars.exit = w.prop('exit', x, 0, { label }); w.emit('exitOpen', { x, y: 100 }); }
const atExit = w => w.vars.exit && near(w.me, w.vars.exit.x, 70);
function marker(w, x, y, label) { w.mark = x == null ? null : { x, y, label }; }

// A press-driven beat used for the first spark and the false ending.
function mash(w, h, I, need, kind) {
  const v = w.vars;
  if ((I.strikeP || I.jumpP || I.smiteP || I.dashP) && w.dir.pt > (v.mashDelay ?? 0.6) && v.mash < need && w.t - (v.mashT ?? -1) > 0.25) {
    v.mash++; v.mashT = w.t; w.emit(kind, { n: v.mash, of: need, x: w.W / 2, y: 330 });
  }
  return true;
}

// ====================================================================== I
const birth = {
  form: 'baby', startX: 800,
  phases: [
    { id: 'spark', scene: 'void', music: 'void',
      enter(w) { w.vars.mash = 0; w.vars.mashDelay = 0.8; w.me.frozen = true; w.me.hiddenSelf = true; w.setGoal(null); w.prompt = { act: 'strike', text: 'Kindle your spark' };
        w.say('muse', 'Before the first breath, there is only darkness. And something hungry in it.', 4); },
      input(w, h, I) { return mash(w, h, I, 3, 'kindle'); },
      update(w) {
        if (w.vars.mash === 1 && !w.vars.s1) { w.vars.s1 = 1; w.sayNow('rhea', 'Hush, little one. Not yet.', 2); }
        if (w.vars.mash === 2 && !w.vars.s2) { w.vars.s2 = 1; w.sayNow('cronus', 'RHEA. BRING ME THE CHILD.', 2.2); }
        if (w.vars.mash >= 3 && w.t - w.vars.mashT > 1.1) w.dir.next();
      } },

    { id: 'swap', scene: 'chamber', music: 'dread', x: 520,
      enter(w) {
        const v = w.vars; v.dodges = 0; v.need = w.quick ? 1 : 2; v.handCd = 3.2; v.stage = 'dodge';
        w.prop('npc', 170, 0, { look: 'rhea', face: 1, act: 'offer', name: 'rhea' });
        v.hand = w.prop('bighand', 1000, 620, { pose: 'open', a: 0 });
        w.setGoal('Dodge your father’s hand', 0, v.need);
        w.say('rhea', 'He is reaching for you. Move, my darling!', 2.6);
        w.prompt = { act: 'move', text: 'Crawl away from the shadow' };
        w.emit('born', { x: w.me.x, y: 40 });
      },
      update(w, dt) {
        const v = w.vars, h = w.me, hand = v.hand;
        hand.a = damp(hand.a, v.stage === 'gone' ? 0 : 1, 4, dt);
        if (w.dir.pt > 5 && v.stage === 'dodge') w.prompt = null;
        if (!v.grab && v.stage !== 'gone' && v.stage !== 'gulp') {
          hand.x = damp(hand.x, h.x, 1.5, dt); hand.y = damp(hand.y, 470 + Math.sin(w.t * 2) * 20, 3, dt); hand.pose = 'open';
          v.handCd -= dt;
          if (v.handCd <= 0) grab(w);
        }
        if (v.stage === 'gulp') {
          hand.y = approach(hand.y, 900, 500 * dt);
          if (v.stone) { v.stone.x = hand.x; v.stone.y = hand.y - 10; }
        }
      },
      way(w) {
        const v = w.vars;
        if (v.stage === 'lure' && v.stone) return v.grab && v.grab.t > v.grab.warn - 0.75 ? { x: v.grab.x + (v.grab.x > 800 ? -300 : 300), y: 0 } : { x: v.stone.x + 30, y: 0, hold: true };
        return null;
      } },

    { id: 'cave', scene: 'cave', music: 'cave', x: 300, form: 'baby',
      enter(w, d) {
        const v = w.vars; v.grow = d.cp?.grow ?? 0; v.goalN = w.quick ? 6 : 60; v.dropCd = 1; v.impCd = 9; v.gazeCd = w.quick ? 99 : 13; v.clash = 0; v.noise = 0;
        w.plats = [{ x: 560, y: 120, w: 240 }, { x: 1080, y: 120, w: 240 }, { x: 820, y: 250, w: 220 }];
        w.prop('npc', 60, 0, { look: 'kourete', face: 1, act: 'clash', dancer: 0 });
        w.prop('npc', 1545, 0, { look: 'kourete', face: -1, act: 'clash', dancer: 1 });
        v.cover = [w.prop('fern', 290, 0, { r: 95 }), w.prop('goat', 1320, 0, { r: 105, face: -1 }), w.prop('fern', 820, 0, { r: 85 })];
        v.combs = [[560, 320], [820, 440], [1080, 320], [400, 240], [1220, 250]].map(([x, y], i) => w.prop('comb', x, y, { full: true, cd: 0, i }));
        if (v.grow >= 0.5) w.me.form = 'child';
        w.setGoal('Eat honey and ambrosia to grow', Math.round(v.grow * 100), 100); w.goal.pct = true;
        w.say('muse', 'Rhea hid you on Crete. A goat for a nurse, and warriors clashing shields to drown your cries.', 4.5);
        w.say('amalthea', 'Maa. (Eat, child. Gods grow on honey.)', 3);
        w.prompt = { act: 'strike', text: 'Wail beneath a honeycomb' };
        for (let i = 0; i < 3; i++) w.pickup('ambrosia', 420 + i * 70, 60 + i * 30, { vx: 0, vy: 0, float: true, life: 999 });
      },
      wailed(w, h, R) {
        const v = w.vars; w.prompt = null;
        for (const c of v.combs) if (c.full && Math.abs(c.x - h.x) < 150 && c.y - h.y < R + 190) dropComb(w, c);
        // Crying under the clash of shields is hidden; crying in the quiet is not.
        const ph = v.clash % 1;
        if (ph < 0.22 || ph > 0.86) { v.masked = (v.masked || 0) + 1; w.award(h, 60, h.x, h.y + 120, 'Masked!'); w.emit('masked', { x: h.x, y: h.y + 60 }); }
        else if (!v.gaze) v.gazeCd -= 1.2;
      },
      update(w, dt) {
        const v = w.vars, h = w.me;
        const before = Math.floor(v.clash); v.clash += dt / 1.6;
        if (Math.floor(v.clash) !== before) w.emit('clash', { x: 70, y: 100 });
        if (w.dir.pt > 10) w.prompt = w.prompt?.act === 'strike' ? null : w.prompt;
        for (const c of v.combs) {
          if (!c.full) { c.cd -= dt; if (c.cd <= 0) c.full = true; continue; }
          if (h.form !== 'baby' && w.shots.some(s => Math.hypot(s.x - c.x, s.y - c.y) < 70)) dropComb(w, c);
          else if (h.form !== 'baby' && Math.abs(h.x - c.x) < 60 && Math.abs(h.y + 60 - c.y) < 90) dropComb(w, c);
        }
        v.dropCd -= dt;
        if (v.dropCd <= 0 && w.pickups.length < 7) {
          v.dropCd = w.quick ? 0.3 : 1.7;
          const pl = w.r.chance(0.45) ? w.r.pick(w.plats) : null;
          if (h.form === 'baby' && pl && pl.y > 200) w.pickup('ambrosia', w.r.range(200, 1400), 500, { vx: 0, vy: 0, life: 16 });
          else w.pickup('ambrosia', pl ? pl.x + w.r.range(-80, 80) : w.r.range(200, 1400), pl ? pl.y + 200 : 520, { vx: 0, vy: 0, life: 16 });
        }
        // spies
        v.impCd -= dt;
        if (v.impCd <= 0 && !v.gaze) {
          v.impCd = w.r.range(6, 9) * (h.form === 'baby' ? 1.2 : 0.8);
          if (hostiles(w).length < 3) { spawnEdge(w, 'imp', w.r.int(0, 1)); if (v.grow > 0.5) spawnEdge(w, w.r.chance(0.5) ? 'harpy' : 'imp', 1); }
          if (!v.sawImp) { v.sawImp = 1; w.say('muse', 'Your father’s spies. Give them a piece of your mind.', 3); }
        }
        gaze(w, dt);
        w.progress(Math.min(100, Math.round(v.grow * 100)));
        if (v.grow >= 0.5 && h.form === 'baby') {
          w.setForm(h, 'child'); w.dir.cp = { grow: 0.5 }; w.emit('checkpoint', {});
          w.sayNow('zeus', 'Ba! ...Lightning?', 2.4); w.say('muse', 'Most children walk at this age. You crackle.', 3);
          w.prompt = { act: 'strike', text: 'Hold to throw sparks' }; w.after(5, () => { w.prompt = null; });
        }
        if (v.grow >= 1) w.dir.next();
      },
      collected(w, h, p) {
        if (p.kind !== 'honey' && p.kind !== 'ambrosia') return;
        w.vars.grow = Math.min(1, w.vars.grow + (p.kind === 'honey' ? 1.5 : 1) / w.vars.goalN + 1e-6);
        w.addCombo(h); w.award(h, (p.kind === 'honey' ? 60 : 40) * w.multK(h), p.x, p.y + 40);
      },
      way(w) {
        const v = w.vars, h = w.me;
        if (v.gaze) { const c = [...v.cover].sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0]; return { x: c.x, y: 0, hold: true, urgent: true }; }
        return null;
      },
      idle(w) {
        const h = w.me, c = w.vars.combs.filter(c => c.full && (h.form !== 'baby' || c.y < 400)).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
        if (!c) return null;
        return h.form === 'baby' ? { x: c.x, y: 0, act: Math.abs(c.x - h.x) < 100 ? 'strike' : null } : { x: c.x, y: c.y - 60 };
      } },

    { id: 'leave', scene: 'cave', music: 'cave', x: 700, form: 'youth',
      enter(w) {
        w.vars.dawn = 1;
        w.prop('goat', 1330, 0, { r: 105, face: -1 });
        w.prop('npc', 70, 0, { look: 'kourete', face: 1, act: 'cheer' });
        w.emit('grow', { h: w.me, form: 'youth', x: w.me.x, y: w.me.y });
        w.vars.q = waves(scaleList(w, ['shade', 'shade', 'harpy', 'shade', 'slinger', 'shade', 'harpy', 'shade', 'slinger']), 3, 1.6);
        w.vars.q.cd = 2;
        w.setGoal('Drive off Cronus’s scouts', 0, w.vars.q.total);
        w.sayNow('muse', 'In one year you grew to manhood. Gods are in a hurry.', 3.2);
        w.say('zeus', 'Time I paid Father a visit.', 2.4);
        w.prompt = { act: 'dash', text: 'Dash through attacks. Jump again in mid-air' };
        w.after(6, () => { w.prompt = { act: 'smite', text: 'Release a thunderclap' }; });
        w.after(11, () => { w.prompt = null; });
      },
      update(w, dt) {
        const v = w.vars;
        if (w.dir.pt < 1.5) return;
        const clear = feed(w, v.q, dt); w.progress(v.q.total - v.q.list.length - hostiles(w).length);
        if (clear && !v.exit) { exitGate(w, 1480, 'Leave Crete'); w.setGoal('Walk into the dawn'); w.say('amalthea', 'Maaaa. (Write to your mother.)', 3); w.prompt = null; }
        if (atExit(w)) w.dir.next();
      } },
  ],
};

function grab(w) {
  const v = w.vars, h = w.me, hand = v.hand, lure = v.stage === 'lure';
  hand.pose = 'reach';
  const helped = (v.misses || 0) >= 3;
  v.grab = w.hazard({ x: clamp(h.x, 150, w.W - 150), y: 0, w: 200, h: 260, warn: lure ? 2.4 : 2.0, live: 0.2, kind: 'grab', cause: 'hand', track: h, trackK: 3, lockFor: 1.05, dmg: 1,
    follow: (w, z, dt) => {
      if (lure && v.stone && (helped || Math.abs(z.x - v.stone.x) < 220) && z.t > z.warn - 1.5) { z.track = null; z.x = damp(z.x, v.stone.x, 10, dt); }
      hand.x = damp(hand.x, z.x, 10, dt); hand.y = damp(hand.y, 330 + (1 - z.t / z.warn) * 120, 8, dt);
    },
    onFire: (w, z) => {
      hand.x = z.x; hand.y = 60; hand.pose = 'fist'; v.grab = null;
      if (lure && v.stone && Math.abs(z.x - v.stone.x) < 130) {
        z.dmg = 0; v.stage = 'gulp'; w.prompt = null; marker(w, null); w.setGoal(null);
        w.award(h, 1000, z.x, 250, 'Switched!');
        w.emit('gulp', { x: z.x, y: 100 });
        w.sayNow('cronus', '*GULP* ...A bit gritty. No matter!', 2.8);
        w.say('rhea', 'He didn’t even chew. To Crete, quickly!', 2.6);
        w.after(1.2, () => { v.stage = 'gone'; v.stone.gone = true; w.emit('swallow', { x: 800, y: 600 }); });
        w.after(w.quick ? 1.5 : 5, () => w.dir.next());
        return;
      }
      const caught = w.inHazard(z, h);
      // Rhea will not let the story end in the cradle.
      if (h.hp <= 1) z.dmg = 0;
      w.after(0.05, () => {
        if (caught && !h.dodged) {
          v.misses = (v.misses || 0) + 1; v.handCd = 2.2; w.sayNow('rhea', 'Not this one! I have you.', 2);
          if (lure || v.misses < 3) { w.prompt = { act: 'move', text: lure ? 'Wait by the stone, then run when the hand commits' : 'Keep crawling while the hand follows you' }; return; }
          v.dodges = v.need;
        } else if (lure) { v.misses = (v.misses || 0) + 1; v.handCd = 1.2; w.sayNow('rhea', 'Stand by the stone, then slip away!', 2.4); return; }
        else {
          v.dodges++; w.progress(v.dodges); w.award(h, 300, h.x, 160, 'Dodged'); v.handCd = 1.6;
          w.emit('escaped', { x: h.x, y: 80 });
          if (v.dodges === 1 && v.need > 1) { w.sayNow('cronus', 'Hold still, breakfast.', 2.2); w.prompt = { act: 'dash', text: 'Tumble clear' }; }
        }
        if (v.dodges >= v.need) {
          v.stage = 'lure'; v.handCd = 2.6; v.misses = 0;
          v.stone = w.prop('stone', h.x < 800 ? 1080 : 560, 26);
          w.emit('stoneIn', { x: v.stone.x, y: 30 });
          w.setGoal('Lure the hand onto the swaddled stone');
          w.sayNow('rhea', 'A stone in swaddling clothes. Lead his hand to it!', 3.2);
          w.prompt = { act: 'move', text: 'Wait by the stone, then run when the hand commits' };
          marker(w, v.stone.x, 120, 'Lure');
        }
      });
    } });
}
function dropComb(w, c) {
  c.full = false; c.cd = w.quick ? 2 : 7;
  w.emit('combDrop', { x: c.x, y: c.y });
  for (let i = 0; i < 2; i++) w.pickup('honey', c.x + (i ? 20 : -20), c.y - 20, { vx: i ? 90 : -90, vy: 100, life: 16 });
}
function gaze(w, dt) {
  const v = w.vars, h = w.me;
  h.hidden = v.cover.some(c => Math.abs(c.x - h.x) < c.r && h.y < 60);
  if (!v.gaze) {
    v.gazeCd -= dt; v.eye = damp(v.eye || 0, 0, 4, dt);
    if (v.gazeCd <= 0) {
      const dir = h.x < w.W / 2 ? -1 : 1;
      v.gaze = { t: 0, warn: 2.6, dur: 4.2, dir, x: dir > 0 ? -100 : w.W + 100, seen: 0, caught: false };
      w.emit('gazeWarn', { x: w.W / 2, y: 500 });
      w.sayNow('cronus', w.r.pick(['I hear something on Crete...', 'Who is crying down there?', 'Is that... a baby?']), 2.4);
      w.prompt = { act: 'move', text: 'Hide in the ferns or behind Amalthea!' };
    }
    return;
  }
  const g = v.gaze; g.t += dt; v.eye = damp(v.eye || 0, 1, 5, dt);
  if (g.t > g.warn) {
    const u = (g.t - g.warn) / g.dur; g.on = true;
    g.x = g.dir > 0 ? lerp(-100, w.W + 100, u) : lerp(w.W + 100, -100, u);
    if (!g.caught && Math.abs(g.x - h.x) < 120 && !h.hidden) {
      g.seen += dt;
      if (g.seen > 0.25) {
        g.caught = true; w.hurt(h, 1, 'gaze', g.x - g.dir * 10);
        const lost = Math.min(v.grow - (h.form === 'baby' ? 0 : 0.5), 3 / v.goalN);
        if (lost > 0) { v.grow -= lost; for (let i = 0; i < 3; i++) w.pickup('ambrosia', h.x, h.y + 60, { delay: 1, vx: (i - 1) * 300, vy: 600 }); }
        w.sayNow('cronus', 'What was THAT?', 1.8);
      }
    }
    if (u >= 1) {
      if (!g.caught) { w.award(h, 400, h.x, h.y + 150, 'Unseen'); w.emit('unseen', { x: h.x, y: 80 }); w.sayNow('cronus', 'Hmph. Only goats.', 2); }
      v.gaze = null; v.gazeCd = w.r.range(17, 22); w.prompt = null; h.hidden = false;
    }
  }
}

// ====================================================================== II
const cup = {
  form: 'cupbearer', startX: 260,
  setup(w) { w.prop('throne', 1150, 0, { mood: 'feast' }); },
  phases: [
    { id: 'herbs', scene: 'hall', music: 'hall',
      enter(w) {
        const v = w.vars;
        w.plats = [{ x: 480, y: 170, w: 240 }, { x: 860, y: 320, w: 240 }, { x: 1240, y: 170, w: 240 }];
        v.metis = w.prop('npc', 150, 0, { look: 'metis', face: 1, name: 'metis' });
        w.prop('krater', 250, 0);
        const spots = w.quick ? [[480, 170, 'mustard']] : [[480, 170, 'mustard'], [860, 320, 'salt'], [1240, 170, 'rue']];
        v.herbs = spots.map(([x, y, k]) => w.prop('herb', x, y + 50, { herb: k }));
        v.got = 0; v.total = spots.length;
        w.setGoal('Gather herbs for Metis’s draught', 0, v.total);
        w.say('metis', 'Mustard, sea salt and bitter rue. Fetch them and your father will return everything he ate.', 4.5);
        w.say('cronus', 'CUPBEARER! More wine!', 2.2);
        v.q = waves(scaleList(w, ['shade', 'slinger', 'shade', 'hoplite', 'harpy']), 2, 5); v.q.cd = 4;
      },
      update(w, dt) {
        const v = w.vars, h = w.me; feed(w, v.q, dt);
        for (const p of v.herbs) if (!p.gone && Math.abs(p.x - h.x) < 70 && Math.abs(p.y - (h.y + 60)) < 100) {
          p.gone = true; v.got++; w.progress(v.got); w.emit('herb', { x: p.x, y: p.y, herb: p.herb }); w.award(h, 300, p.x, p.y + 60);
          if (v.got === v.total) { w.setGoal('Bring the herbs to Metis'); marker(w, 200, 220, 'Metis'); }
        }
        if (v.got === v.total && near(h, 220, 130) && h.y < 50) { w.emit('brew', { x: 250, y: 80 }); w.dir.next(); }
      },
      way(w) {
        const h = w.me, left = w.vars.herbs.filter(p => !p.gone).sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
        return left[0] ? { x: left[0].x, y: left[0].y - 50, urgent: w.quick } : { x: 220, y: 0, urgent: true };
      } },

    { id: 'serve', scene: 'hall', music: 'hall', x: 260,
      enter(w) {
        const v = w.vars;
        w.prop('npc', 150, 0, { look: 'metis', face: 1, name: 'metis', act: 'offer' });
        w.prop('krater', 250, 0);
        w.prop('table', 1000, 0);
        w.me.carry = 'cup';
        w.setGoal('Carry the draught to Cronus’s table'); marker(w, 1000, 230, 'Serve');
        w.sayNow('metis', 'Walk it over. Smile. Do not spill.', 2.8);
        if (!w.quick) { w.spawn('hoplite', w.W + 40, 0); w.spawn('shade', 760, 0); }
        v.slamCd = 2.5;
      },
      strike(w, h) {
        if (!near(h, 1000, 150) || w.vars.served) return false;
        serve(w); return true;
      },
      update(w, dt) {
        const v = w.vars, h = w.me;
        if (v.served) return;
        w.prompt = near(h, 1000, 150) ? { act: 'strike', text: 'Serve the draught' } : null;
        v.slamCd -= dt;
        if (v.slamCd <= 0 && !w.quick) { v.slamCd = 3.4; w.hazard({ x: h.x + h.face * 120, y: 0, w: 150, h: 900, warn: 1.1, live: 0.2, kind: 'goblet', cause: 'rock' }); if (!v.warned) { v.warned = 1; w.say('cronus', 'Too slow! *hic*', 1.8); } }
      },
      way(w) { return w.vars.served ? null : { x: 960, y: 0, act: near(w.me, 1000, 120) ? 'strike' : null, urgent: true }; } },

    { id: 'purge', scene: 'hall', music: 'battle', x: 800,
      enter(w, d) {
        const v = w.vars; v.freed = d.cp?.freed ?? 0; v.out = null; v.cd = 1.5;
        v.order = w.quick ? [SIBLINGS[0], SIBLINGS[4]] : SIBLINGS;
        w.props[0].mood = 'sick';
        w.plats = [{ x: 330, y: 170, w: 220 }, { x: 1270, y: 170, w: 220 }];
        for (let i = 0; i < v.freed; i++) w.ally(v.order[i][0], 500 + i * 120, 0, { off: (i - 2) * 110 });
        w.setGoal('Rally your swallowed siblings', v.freed, v.order.length);
        if (!v.freed) w.sayNow('cronus', 'HRRRK. What was IN that?!', 2.4);
      },
      update(w, dt) {
        const v = w.vars, h = w.me;
        if (!v.out) {
          v.cd -= dt;
          if (v.cd <= 0) {
            if (v.freed >= v.order.length) return w.dir.next();
            const [god, line] = v.order[v.freed];
            const tx = [380, 1250, 600, 1050, 300][v.freed % 5], T2 = 1.1;
            v.out = w.ally(god, 1180, 430, { state: 'dazed', vx: (tx - 1180) / T2, vy: (0 - 430) / T2 + 0.5 * 2400 * T2, line, off: (v.freed - 2) * 120 });
            w.emit('spew', { x: 1180, y: 450, god });
            const packs = [['shade', 'shade', 'shade'], ['hoplite', 'slinger', 'shade'], ['harpy', 'shade', 'harpy', 'shade'], ['hoplite', 'harpy', 'slinger', 'shade'], ['brute', 'shade', 'slinger']];
            v.q = waves(scaleList(w, packs[v.freed % 5]), 3, 1.0);
          }
          return;
        }
        const clear = feed(w, v.q, dt);
        const a = v.out;
        if (a.state === 'dazed') {
          a.guarded = !clear;
          marker(w, a.x, 200, clear ? 'Rally' : null);
          if (clear && !a.called) { a.called = true; w.emit('rallyReady', { x: a.x, y: 100 }); }
          if (clear && a.y <= 0 && near(h, a.x, 90) && h.y < 120) {
            a.state = 'fight'; v.freed++; v.out = null; v.cd = 1.6; marker(w, null);
            w.progress(v.freed); w.award(h, 600, a.x, 200, 'Freed!'); w.emit('rally', { x: a.x, y: 80, god: a.god });
            w.sayNow(a.god, a.line, 2.8); w.heal(h, 1);
            if (v.freed === 2 || v.freed === 4) { w.dir.cp = { freed: v.freed }; w.emit('checkpoint', {}); }
          }
        }
        if (v.freed >= 2 && !w.quick) { v.slam = (v.slam ?? 5) - dt; if (v.slam <= 0) { v.slam = 6; w.hazard({ x: h.x, y: 0, w: 150, h: 900, warn: 1.1, live: 0.2, kind: 'goblet', cause: 'rock' }); } }
      },
      way(w) { const a = w.vars.out; return a && !a.guarded && a.called ? { x: a.x, y: 0, urgent: true } : null; } },

    { id: 'flee', scene: 'hall', music: 'battle', x: 900,
      enter(w) {
        w.props[0].mood = 'rage';
        const ex = w.me.x < 800 ? 1500 : 100;
        SIBLINGS.forEach(([g], i) => w.ally(g, 500 + i * 150, 0, { home: ex + (ex > 800 ? -1 : 1) * (40 + i * 50) }));
        exitGate(w, w.me.x < 800 ? 1500 : 100, 'Escape'); w.setGoal('Flee Mount Othrys with your family');
        w.sayNow('cronus', 'GUARDS! SEIZE THEM! ...after I lie down.', 3);
      },
      update(w) { if (atExit(w)) w.dir.next(); } },
  ],
};
function serve(w) {
  const v = w.vars, h = w.me; v.served = true; h.carry = null; w.prompt = null; marker(w, null); w.clearThreats();
  for (const f of hostiles(w)) { f.dead = true; f.deadT = 0; w.emit('kill', { f, kind: f.kind, x: f.x, y: f.y + 50, dir: 1 }); }
  w.setAct(h, 'raise', 0.8); w.emit('served', { x: 1000, y: 150 }); w.award(h, 800, 1000, 260, 'Served');
  w.props[0].mood = 'drink';
  w.sayNow('zeus', 'Your wine, Father. A bold vintage.', 2.2); w.say('cronus', 'Hm! Notes of oak. And mustard?', 2.2);
  w.after(w.quick ? 0.5 : 2.4, () => { w.props[0].mood = 'sick'; w.emit('rumble', { x: 1180, y: 400 }); });
  w.after(w.quick ? 1 : 4.6, () => w.dir.next());
}

// ====================================================================== III
const CYC = [[330, 'Brontes'], [800, 'Steropes'], [1270, 'Arges']];
const tartarus = {
  form: 'rebel', startX: 140,
  phases: [
    { id: 'chains', scene: 'tartarus', music: 'pit',
      enter(w) {
        const v = w.vars; v.broken = 0;
        w.plats = [{ x: 565, y: 180, w: 200 }, { x: 1035, y: 180, w: 200 }];
        v.cyc = CYC.map(([x, name], i) => {
          const c = w.prop('npc', x, 0, { look: 'cyclops', face: x > 800 ? -1 : 1, act: 'bound', name, back: true, prop: null });
          const y = i === 1 ? 330 : 150, ax = i === 1 ? x : x + (i ? -150 : 150);
          c.anchor = w.spawn('target', ax, y - 50, { kind: 'anchor', hp: w.quick ? 30 : 260, w: 80, h: 100, ay: 50, hitR: 55, link: c, prio: -50,
            onDeath: w => { c.act = 'cheer'; c.prop = null; v.broken++; w.progress(v.broken); w.award(w.me, 600, ax, y + 80, `${name} freed`); w.emit('unchain', { x: ax, y });
              w.sayNow('brontes', ['Thunder thanks you!', 'Lightning thanks you!', 'Brightness thanks you! Also, ow. My wrists.'][i], 2.6);
              w.lines[0].name = name; } });
          return c;
        });
        w.setGoal('Break the Cyclopes’ chains', 0, 3);
        w.say('muse', 'Tartarus. As far beneath the earth as the earth is beneath the sky.', 3.6);
        w.say('brontes', 'A son of Cronus? Break these chains and we will arm you!', 3.2);
        v.q = waves(scaleList(w, ['shade', 'ember', 'shade', 'harpy', 'ember', 'slinger', 'shade', 'ember', 'brute']), 3, 3.2); v.q.cd = 3;
      },
      update(w, dt) {
        feed(w, w.vars.q, dt);
        if (w.vars.broken >= 3 && !w.vars.doneT) {
          w.vars.doneT = 1; for (const f of hostiles(w)) w.kill(f, null);
          w.sayNow('kampe', 'Who touches MY prisoners?', 2.4); w.emit('rumble', { x: 800, y: 200 });
          w.after(w.quick ? 0.5 : 2.8, () => w.dir.next());
        }
      } },
    { id: 'kampe', scene: 'tartarus', music: 'boss', x: 350,
      enter(w) {
        w.plats = [{ x: 400, y: 190, w: 220 }, { x: 1200, y: 190, w: 220 }];
        w.setGoal(null); boss(w, 'kampe', 1200);
        w.say('kampe', 'Back in your chains, little god!', 2.4);
        w.say('zeus', 'I’ve never worn any. Not starting today.', 2.6);
      },
      killed(w, f) { if (f.kind === 'kampe') { bossDown(w, f); w.after(w.quick ? 0.6 : 3, () => w.dir.next()); } } },
    { id: 'forge', scene: 'tartarus', music: 'pit', x: 400,
      enter(w) {
        CYC.forEach(([x, name], i) => w.prop('npc', [560, 1040, 1300][i], 0, { look: 'cyclops', face: i ? -1 : 1, act: 'idle', name, back: true }));
        w.prop('anvil', 800, 0); w.vars.bolt = w.prop('relic', 800, 190);
        w.setGoal('Take the thunderbolt');
        w.sayNow('brontes', 'Thunder, lightning and bright flame, folded into one. Take it.', 3.4);
      },
      update(w) {
        const v = w.vars, h = w.me;
        if (!v.took && near(h, 800, 90)) {
          v.took = true; v.bolt.gone = true; marker(w, null); w.setGoal(null);
          w.setForm(h, 'storm'); h.storm = T.stormMax; h.hp = h.maxHp; w.setAct(h, 'raise', 2); h.frozen = true;
          for (const p of w.props) if (p.look === 'cyclops') { p.act = 'cheer'; p.prop = null; }
          w.emit('ascend', { x: h.x, y: 100 }); w.award(h, 1500, h.x, 260, 'Thunderbearer');
          w.sayNow('zeus', 'Oh. Oh, I LIKE this.', 2.4);
          w.after(w.quick ? 0.5 : 2.6, () => { h.frozen = false; w.dir.next(); });
        }
      },
      way: w => (w.vars.took ? null : { x: 800, y: 0, urgent: true }) },
    { id: 'rampage', scene: 'tartarus', music: 'battle', x: 800, form: 'storm',
      enter(w) {
        const h = w.me; h.rampage = w.quick ? 3 : 14; w.vars.len = h.rampage; w.vars.cd = 0;
        w.setGoal('Unleash the storm!', 0, 100); w.goal.pct = true;
        w.prompt = { act: 'smite', text: 'Smite! Call the thunderbolt down' };
        w.sayNow('muse', 'And for the first time, the pit knew daylight.', 3);
        w.emit('rampage', { x: h.x, y: 100 });
      },
      update(w, dt) {
        const v = w.vars, h = w.me; v.cd -= dt;
        w.progress(Math.round(clamp(1 - h.rampage / v.len, 0, 1) * 100));
        if (w.dir.pt > 5) w.prompt = null;
        if (h.rampage > 0.6 && v.cd <= 0 && hostiles(w).length < 7) { v.cd = 0.45; const f = spawnEdge(w, w.r.pick(['shade', 'shade', 'harpy', 'hoplite', 'imp']), w.r.int(0, 1)); f.wake = 0.1; f.pts = 30; f.noDrop = true; }
        if (h.rampage > 0 && h.rampage < 3 && !v.warnedEnd) { v.warnedEnd = 1; w.emit('rampageEnd', {}); }
        if (h.rampage <= 0) { for (const f of hostiles(w)) w.kill(f, null); w.dir.next(); }
      } },
  ],
};

// ====================================================================== IV
const war = {
  form: 'storm', startX: 400,
  setup(w) { w.vars.year = 1; },
  phases: [
    { id: 'war', scene: 'war', music: 'battle',
      enter(w, d) {
        const v = w.vars;
        const all = ['shade', 'hoplite', 'shade', 'slinger', 'hoplite', 'harpy', 'shade', 'brute', 'hoplite', 'harpy', 'ember', 'slinger', 'hoplite', 'shade', 'ember', 'harpy', 'brute', 'hoplite', 'slinger', 'shade', 'harpy', 'ember', 'hoplite', 'brute', 'slinger', 'hoplite', 'harpy', 'brute'];
        v.from = d.cp?.from ?? 0;
        v.q = waves(scaleList(w, all.slice(v.from)), 4, 1.8); v.q.cd = 2; v.base = w.quick ? 0 : v.from; v.all = w.quick ? v.q.total : all.length;
        w.vars.extraTokens = 0; w.vars.hpK = (w.vars.hpK || 1) * 1.35;
        w.plats = [{ x: 380, y: 180, w: 240 }, { x: 1220, y: 180, w: 240 }, { x: 800, y: 330, w: 220 }];
        w.ally('poseidon', 250, 0, { off: -220 }); w.ally('hera', 550, 0, { off: 200 }); w.ally('hades', 150, 0, { off: -380 });
        w.setGoal('Break the Titan lines', 0, 10); v.boulder = 6;
        w.say('poseidon', 'Ten years of this? Fine. I brought waves.', 2.8);
        w.say('hades', 'Do keep them dying in an orderly fashion.', 2.8);
      },
      update(w, dt) {
        const v = w.vars, clear = feed(w, v.q, dt);
        const killed = v.base + (v.q.total - v.q.list.length - hostiles(w).length);
        const yr = clamp(1 + Math.floor((killed / v.all) * 10), 1, 10);
        if (yr !== v.year) { v.year = yr; w.emit('year', { n: yr }); if (yr === 4) w.say('hera', 'Year four. Someone should write this down.', 2.6); if (yr === 8) w.say('zeus', 'Is it just me or is Othrys getting smaller?', 2.8); }
        w.progress(Math.floor((killed / v.all) * 10));
        if (!w.quick && killed >= 13 && !v.from) { v.from = 13; w.dir.cp = { from: 13 }; w.emit('checkpoint', {}); w.pickup('nectar', 800, 400); }
        // The Hundred-Handers join in.
        v.boulder -= dt;
        const hs = hostiles(w).filter(f => f.state !== 'enter');
        if (v.boulder <= 0 && hs.length) {
          v.boulder = 7; if (!v.hh) { v.hh = 1; w.say('muse', 'The Hundred-Handed Ones answer, three hundred boulders at a time.', 3.2); }
          w.emit('hundred', {});
          hs.slice(0, 3).forEach((f, i) => w.after(0.5 + i * 0.25, () => { if (f.dead) return; w.emit('boulder', { x: f.x, y: f.y }); w.damage(f, 40, null, { kind: 'smite', x: f.x, y: f.y + 60, dir: 1 }); }));
        }
        if (clear && !v.end) { v.end = 1; w.setGoal(null); w.emit('hush', {}); w.sayNow('cronus', 'ENOUGH.', 1.8); w.after(w.quick ? 0.4 : 2.4, () => w.dir.next()); }
      } },
    { id: 'cronus', scene: 'war', music: 'boss', x: 300,
      enter(w) {
        w.vars.year = 10; w.vars.storm = 1;
        w.plats = [{ x: 260, y: 200, w: 220 }, { x: 1340, y: 200, w: 220 }];
        w.ally('poseidon', 150, 0, { off: -200, dmg: 5 }); w.ally('hera', 1450, 0, { off: 250, dmg: 5 });
        w.setGoal(null); boss(w, 'cronus', 800);
        w.say('cronus', 'I should have chewed.', 2.2);
        w.say('zeus', 'Hello, Father. You’ve gotten old. I’ve gotten this.', 3);
        w.after(6, () => { if (w.boss && !w.boss.dead) { w.prompt = { act: 'strike', text: 'Strike his fists when they rest on the ground' }; w.after(5, () => { w.prompt = null; }); } });
      },
      killed(w, f) {
        if (f.kind !== 'cronus') return;
        bossDown(w, f); w.prompt = null;
        w.sayNow('cronus', 'One day... your own child... will come for you...', 3.2);
        w.say('zeus', 'Then I’ll be a better father. Probably.', 2.6);
        w.after(w.quick ? 0.6 : 5.5, () => w.dir.next());
      } },
  ],
};

// ====================================================================== V
const SITES = [200, 500, 800, 1100, 1400];
const reign = {
  form: 'king', startX: 300,
  phases: [
    { id: 'lots', scene: 'olympus', music: 'olympus', x: 250,
      enter(w) {
        w.ally('poseidon', 1250, 0, { state: 'wait', face: -1 }); w.ally('hades', 1420, 0, { state: 'wait', face: -1 });
        w.vars.lots = [560, 760, 960].map((x, i) => w.prop('lot', x, 270, { i }));
        w.setGoal('Draw a lot to divide the cosmos');
        w.say('poseidon', 'Three lots. Sky, sea and underworld. No cheating.', 3);
        w.prompt = { act: 'jump', text: 'Jump to draw a lot' };
      },
      update(w) {
        const v = w.vars, h = w.me; if (v.drawn) return;
        for (const p of v.lots) if (Math.abs(p.x - h.x) < 60 && Math.abs(p.y - (h.y + 90)) < 80) {
          v.drawn = true; w.prompt = null; w.setGoal(null);
          p.reveal = 'sky'; let k = 0; for (const q of v.lots) if (q !== p) q.reveal = k++ ? 'under' : 'sea';
          w.emit('lot', { x: p.x, y: p.y }); w.award(h, 500, p.x, p.y + 80, 'The Sky');
          w.sayNow('zeus', 'The sky! What are the odds?', 2.2);
          w.say('muse', 'The odds were three in three. He packed the lots himself.', 3.2);
          w.say('hades', '...Of course.', 1.8);
          w.after(w.quick ? 0.6 : 6.5, () => w.dir.next());
          break;
        }
      },
      way: w => (w.vars.drawn ? null : { x: 760, y: 180, urgent: true }) },

    { id: 'reign', scene: 'olympus', music: 'olympus', x: 800,
      enter(w) {
        const v = w.vars; v.favor = 0; v.need = w.quick ? 3 : 16; v.cd = 1.5; v.n = 0; v.answered = 0;
        v.sites = SITES.map((x, i) => w.prop('site', x, 0, { i, state: 'ok', st: 0, kindOf: ['field', 'town', 'temple', 'field', 'town'][i] }));
        w.plats = [{ x: 500, y: 170, w: 260 }, { x: 1100, y: 170, w: 260 }];
        w.setGoal('Answer the prayers of mortals', 0, v.need);
        w.say('muse', 'Below, mortals pray. Rain for the parched. Thunder for the arrogant.', 3.8);
        w.prompt = { act: 'strike', text: 'Strike a prayer to answer it' };
      },
      update(w, dt) {
        const v = w.vars; v.cd -= dt;
        for (const s of v.sites) { s.st += dt; if (s.st > 4 && s.state !== 'ok' && !s.req) s.state = 'ok'; }
        const open = v.sites.filter(s => s.req).length;
        if (v.cd <= 0 && open < 3 && !v.closing) {
          const s = w.r.pick(v.sites.filter(s => !s.req && s.state === 'ok')) ; if (s) petition(w, s);
          v.cd = w.quick ? 0.6 : Math.max(1.1, 2.3 - v.favor * 0.07);
        }
        if (v.favor >= 6 && !v.wave1) { v.wave1 = 1; w.say('mortal', 'Monsters! Serpents from the east!', 2.4); w.spawn('serpent', w.W + 40, 0); w.spawn('harpy', -40, 350); }
        if (v.favor >= 11 && !v.wave2) { v.wave2 = 1; w.spawn('serpent', -40, 0); w.spawn('serpent', w.W + 40, 0); w.spawn('harpy', w.W + 40, 380); w.vars.gloom = 0.5; }
        if (v.favor >= v.need && !v.closing) {
          v.closing = true; w.vars.gloom = 1; w.prompt = null;
          for (const s of v.sites) if (s.req) { s.req.dead = true; s.req.deadT = 1; s.req = null; s.state = 'ok'; }
          for (const f of hostiles(w)) w.kill(f, null);
          w.emit('rumble', { x: 800, y: 300 }); w.emit('hush', {});
          w.sayNow('muse', 'But the Earth was not finished bearing children.', 3);
          w.after(w.quick ? 0.5 : 3.2, () => w.dir.next());
        }
      } },

    { id: 'typhon', scene: 'olympus', music: 'boss', x: 500,
      enter(w) {
        w.vars.gloom = 1;
        w.plats = [{ x: 420, y: 180, w: 240 }, { x: 1180, y: 180, w: 240 }];
        w.setGoal(null); boss(w, 'typhon', 800);
        w.say('typhon', 'KNEEL, LITTLE KING.', 2.2); w.say('zeus', 'I just had this sky cleaned.', 2.4);
      },
      killed(w, f) {
        if (f.kind !== 'typhon') return;
        bossDown(w, f); w.vars.gloom = 0;
        w.sayNow('muse', 'You buried Typhon beneath Mount Etna. He still smokes about it.', 3.6);
        w.after(w.quick ? 0.6 : 4.5, () => w.dir.next());
      } },
  ],
};
const PRAYERS = { rain: ['Rain, Cloud-Gatherer!', 'Our fields are dust!', 'Water, lord!'], hubris: ['I am the true Thunderer!', 'Bow to ME, sky!', 'Who needs Zeus?'], blight: ['Locusts, lord! Save us!', 'A fever on our house!'] };
function petition(w, s) {
  const v = w.vars; v.n++;
  const kind = v.n === 1 ? 'rain' : v.n === 2 ? 'hubris' : w.r.pick(s.kindOf === 'field' ? ['rain', 'rain', 'blight'] : ['hubris', 'blight', 'rain', 'hubris']);
  s.state = kind; s.st = 0;
  const life = w.quick ? 30 : 11;
  const f = w.spawn('target', s.x, 60 + (v.n % 2) * 40, { kind: 'prayer', req: kind, hp: kind === 'hubris' ? 45 : 20, w: 90, h: 90, ay: 45, hitR: 55, life, age: 0, prio: 150, noDash: true,
    update: (w, f, dt) => {
      f.age += dt;
      if (f.age > f.life) { f.dead = true; f.deadT = 1; s.req = null; s.state = 'sad'; s.st = 0; w.me.combo = 0; w.emit('unanswered', { x: f.x, y: f.y + 45 }); if (!v.miss) { v.miss = 1; w.say('mortal', 'Perhaps the gods are busy.', 2.2); } }
    },
    onDeath: w => {
      s.req = null; s.state = kind === 'rain' ? 'bloom' : kind === 'hubris' ? 'smitten' : 'cured'; s.st = 0;
      v.favor++; w.progress(Math.min(v.need, v.favor)); w.prompt = null;
      const quickAns = f.age < 4;
      w.award(w.me, (quickAns ? 300 : 200) + 50 * w.mult(w.me), f.x, f.y + 120, quickAns ? 'Swift answer' : undefined);
      w.gainStorm(w.me, 8);
      w.emit('answered', { x: s.x, y: f.y + 45, req: kind });
      if (kind === 'hubris' && !v.salm) { v.salm = 1; w.sayNow('zeus', 'That was Salmoneus. He dragged kettles behind a chariot and called it thunder.', 3.8); }
    } });
  s.req = f; w.emit('prayer', { x: s.x, y: f.y + 45, req: kind });
  if (v.n <= 2 || v.n % 5 === 0) w.say('mortal', w.r.pick(PRAYERS[kind]), 2);
}

// ====================================================================== VI
export const ERAS = [
  { id: 'rome', name: 'Rome', year: 'AD 100', lines: [['zeus', '“The End.” Honestly. Who writes this?'], ['mortal', 'Hail, Jupiter! Greatest and Best!'], ['zeus', 'New name. Same magnificent beard.']],
    npcs: [['roman', 760, 'cheer'], ['roman', 1000, 'pray'], ['mortalF', 1180, 'cheer']] },
  { id: 'museum', name: 'The Museum', year: 'A few centuries on', lines: [['tourist', 'Is that costume historically accurate?'], ['zeus', 'I GREW this beard.'], ['muse', 'A small sign asks visitors not to touch the gods.']],
    npcs: [['touristF', 620, 'offer'], ['tourist', 1080, 'offer']] },
  { id: 'now', name: 'Tonight', year: 'The present day', lines: [['kid', 'Whoa. I’m playing a game about the whole life of Zeus.'], ['zeus', 'Is it any good?'], ['kid', 'The ending’s kind of weird.']],
    npcs: [['kid', 820, 'offer'], ['tourist', 1200, 'idle']] },
  { id: 'stars', name: 'Eternity', year: 'Beyond the calendar', lines: [['muse', 'Gods do not end, Thunderer.'], ['muse', 'They are only told again.']], npcs: [] },
];
const end = {
  form: 'king', startX: 200,
  phases: [
    { id: 'dusk', scene: 'dusk', music: 'dusk',
      enter(w) {
        const v = w.vars; v.got = 0; v.need = w.quick ? 2 : 7; v.age = 0;
        w.plats = [{ x: 450, y: 170, w: 220 }, { x: 800, y: 300, w: 220 }, { x: 1150, y: 170, w: 220 }];
        const pts = [[450, 230], [800, 360], [1150, 230], [1450, 60], [620, 60], [980, 60], [250, 60]];
        for (const [x, y] of pts.slice(0, v.need)) w.pickup('ember', x, y, { float: true, vx: 0, vy: 0, life: 9999, mag: 0.6 });
        w.setGoal('Gather the last embers of worship', 0, v.need);
        w.say('muse', 'Centuries. The hymns thin out. Nobody looks up when it thunders.', 3.8);
        w.say('zeus', 'Hello? King of the Gods? ...Anyone?', 2.8);
      },
      collected(w, h, p) {
        if (p.kind !== 'ember') return; const v = w.vars; v.got++; w.progress(v.got); w.award(h, 200, p.x, p.y + 50);
        if (v.got === 3 && !w.quick) { w.spawn('wisp', -40, 350); w.spawn('wisp', w.W + 40, 350); w.spawn('shade', w.W + 40, 0); w.say('atropos', 'Forgetting has teeth, Thunderer.', 2.6); }
        if (v.got === 5 && !w.quick) { w.spawn('wisp', -40, 300); w.spawn('shade', -40, 0); w.spawn('wisp', w.W + 40, 400); }
      },
      update(w, dt) {
        const v = w.vars; v.age = damp(v.age, v.got / v.need, 2, dt);
        if (v.got >= v.need && !v.closing) { v.closing = 1; for (const f of hostiles(w)) w.kill(f, null); w.emit('snipFar', {}); w.sayNow('atropos', 'Zeus, son of Cronus. Your measure is spun.', 3); w.after(w.quick ? 0.5 : 3.2, () => w.dir.next()); }
      },
      way(w) { if (hostiles(w).length) return null; const h = w.me, p = [...w.pickups].filter(p => p.kind === 'ember').sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0]; return p && { x: p.x, y: p.y - 60 }; } },

    { id: 'fates', scene: 'loom', music: 'fate', x: 400,
      enter(w) {
        w.plats = [{ x: 400, y: 190, w: 220 }, { x: 1200, y: 190, w: 220 }];
        w.setGoal(null); boss(w, 'atropos', 1150, 200);
        w.say('zeus', 'I am immortal. It’s rather the whole point.', 2.8);
        w.say('atropos', 'Immortal is just a very long thread.', 2.8);
      },
      killed(w, f) { if (f.kind === 'atropos') { bossDown(w, f); w.after(w.quick ? 0.6 : 2.6, () => w.dir.next()); } } },

    { id: 'cut', scene: 'loom', music: 'none', x: 560,
      enter(w) {
        const h = w.me; h.frozen = true; h.face = 1; w.setGoal(null);
        w.vars.ath = w.prop('npc', 1000, 0, { look: 'atropos', face: -1, act: 'windup', big: 1.6 });
        w.vars.cutT = 0;
        w.sayNow('atropos', 'You cannot win against an ending.', 2.4);
      },
      update(w, dt) {
        const v = w.vars, k = w.quick ? 0.25 : 1; v.cutT += dt / k;
        if (v.cutT > 2.4 && !v.cut) { v.cut = 1; v.ath.act = 'snip'; w.hush(); w.emit('snip', { x: 780, y: 120 }); }
        if (v.cutT > 4.2) w.dir.next();
      } },

    { id: 'theend', scene: 'endcard', music: 'none', x: 800,
      enter(w) {
        const v = w.vars; v.mash = 0; v.mashDelay = w.quick ? 0.3 : 3.5; w.me.frozen = true; w.me.hiddenSelf = true; w.setGoal(null);
        w.emit('theend', {});
      },
      input(w, h, I) { return mash(w, h, I, 3, 'crack'); },
      update(w) {
        const v = w.vars;
        if (w.dir.pt > v.mashDelay && !v.mash && !w.prompt) { w.prompt = { act: 'strike', text: 'Object' }; w.emit('knock', {}); }
        if (v.mash >= 1) w.prompt = v.mash < 3 ? { act: 'strike', text: 'Object louder' } : null;
        if (v.mash >= 3 && !v.broke) { v.broke = w.t; w.emit('shatterEnd', { x: 800, y: 330 }); }
        if (v.broke && w.t - v.broke > (w.quick ? 0.8 : 4.2)) w.dir.next();
      } },

    ...ERAS.map((E, i) => ({ id: E.id, scene: E.id, music: 'after', x: 160, era: i,
      enter(w) {
        const v = w.vars, last = i === ERAS.length - 1; v.got = 0; w.me.safe = true; w.me.hp = w.me.maxHp; w.me.face = 1;
        w.hush();
        for (const [who, t] of E.lines) w.say(who, t, 2.6);
        E.npcs.forEach(([look, x, act], k) => w.prop('npc', x, 0, { look, face: -1, act, watch: true, prop: look === 'tourist' && i === 2 ? null : undefined, k }));
        if (i === 1) w.prop('statue', 850, 0);
        w.emit('era', { i, name: E.name, year: E.year });
        if (last) { w.prop('loop', 1150, 250); w.setGoal('Return to the beginning'); w.bounds = [0, 1300]; return; }
        const n = 6; v.total = n;
        for (let k = 0; k < n; k++) w.pickup('memory', 420 + k * 170, 70 + [0, 60, 130, 130, 60, 0][k], { float: true, vx: 0, vy: 0, life: 99999 });
        w.setGoal('Stroll on. Gather what mortals remember', 0, n);
      },
      collected(w, h, p) { if (p.kind === 'memory') { w.vars.got++; w.progress(w.vars.got); w.award(h, 100, p.x, p.y + 50); } },
      update(w) {
        const v = w.vars, h = w.me;
        for (const p of w.props) if (p.watch) p.face = sign(h.x - p.x);
        if (i < ERAS.length - 1) {
          if (!v.exit && w.dir.pt > (w.quick ? 0.2 : v.got >= v.total ? 7.5 : 9)) exitGate(w, 1500, 'Onward');
          if (atExit(w)) w.dir.next();
          return;
        }
        if (h.x > 1080 && !v.closed) { v.closed = w.t; h.frozen = true; w.clearInput(h); w.setAct(h, 'raise', 6); w.setGoal(null); w.emit('loop', { x: 1150, y: 250 }); }
        if (v.closed && w.t - v.closed > (w.quick ? 0.6 : 5)) w.dir.next();
      },
      way(w) {
        if (w.vars.closed) return null;
        if (i === ERAS.length - 1) return { x: 1150, y: 0, urgent: true };
        const p = w.pickups[0]; return p && w.dir.pt > 1.5 ? { x: p.x, y: p.y - 90, urgent: true, stroll: true } : { x: p ? w.me.x : 1300, y: 0, hold: true };
      } })),
  ],
};

export const SCRIPTS = [birth, cup, tartarus, war, reign, end];

// ====================================================================== director
export class Director {
  constructor(w, ch, phase = 0, cp = null) { this.w = w; this.ch = ch; this.S = SCRIPTS[ch]; this.i = phase; this.cp = cp; this.pt = 0; }
  get phase() { return this.S.phases[this.i]; }
  formAt(i) { let f = this.S.form; for (let k = 0; k <= i; k++) if (this.S.phases[k].form) f = this.S.phases[k].form; return f; }
  begin(fresh = true) {
    const w = this.w, P = this.phase, h = w.me;
    const keep = { hpK: w.vars.hpK, bossK: w.vars.bossK };
    const changed = w.scene !== P.scene;
    w.foes = []; w.shots = []; w.orbs = []; w.hazards = []; w.pickups = []; w.props = []; w.allies = []; w.plats = []; w.timers = [];
    w.vars = keep; w.boss = null; w.prompt = null; w.mark = null; w.goal = null; w.W = W; w.bounds = null; w.vars.extraTokens = 0;
    w.scene = P.scene; this.pt = 0;
    h.frozen = false; h.hiddenSelf = false; h.carry = null; h.hidden = false; h.safe = false; h.rampage = 0;
    h.form = this.formAt(this.i);
    if (fresh || changed || P.snap) { h.x = h.px = P.x ?? this.S.startX; h.y = h.py = 0; h.vx = h.vy = 0; h.ground = true; h.plat = null; h.face = h.x > W / 2 ? -1 : 1; }
    if (!h.ground || h.y > 0) { h.ground = false; h.plat = null; }
    if (!fresh) { h.hp = Math.min(h.maxHp, h.hp + 2); }
    if (w.canSmite(h)) h.storm = Math.max(h.storm, T.smiteCost);
    this.S.setup?.(w);
    P.enter(w, this);
    this.entry = { ch: this.ch, phase: this.i, cp: this.cp, score: h.score };
    w.emit('phase', { id: P.id, i: this.i, scene: P.scene, music: P.music, changed: changed || fresh });
  }
  next() {
    if (this.w.over) return;
    if (this.i >= this.S.phases.length - 1) { this.w.finish(true); return; }
    this.i++; this.cp = null; this.begin(false);
  }
  update(w, dt) {
    this.pt += dt;
    if (w.over) return;
    if (this.cp !== this.entry.cp) this.entry = { ch: this.ch, phase: this.i, cp: this.cp, score: w.me.score };
    const b = w.boss;
    if (b && !b.dead && w.vars.aid > 0 && b.hp < b.maxHp * (w.vars.aid / 4)) { if (w.vars.aid !== 2 && w.me.hp < w.me.maxHp) w.pickup('nectar', clamp(w.me.x + (w.me.x < w.W / 2 ? 300 : -300), 100, w.W - 100), 500); w.vars.aid--; }
    this.phase.update?.(w, dt);
  }
  input(w, h, I, dt) { return this.phase.input?.(w, h, I, dt) || false; }
  strike(w, h) { return this.phase.strike?.(w, h) || false; }
  wailed(w, h, R) { this.phase.wailed?.(w, h, R); }
  killed(w, f, h) { this.phase.killed?.(w, f, h); }
  collected(w, h, p) { this.phase.collected?.(w, h, p); }
  way() {
    const w = this.w;
    if (w.vars.exit) return { x: w.vars.exit.x, y: 0, urgent: true };
    return this.phase.way?.(w) || null;
  }
  idle() { return this.phase.idle?.(this.w) || null; }
}

export function createChapter({ ch = 0, phase = 0, cp = null, seed = 1, boons = [], score = 0, assist = false, quick = false, god = false, cycle = 0 } = {}) {
  ch = clamp(ch | 0, 0, SCRIPTS.length - 1);
  phase = clamp(phase | 0, 0, SCRIPTS[ch].phases.length - 1);
  const w = new World({ seed: seed + ch * 977 + phase * 31, W, assist, quick, god, scene: '' });
  w.chapter = ch;
  if (cycle > 0) { w.vars.hpK = 1 + 0.25 * Math.min(cycle, 4); w.vars.bossK = 1 + 0.2 * Math.min(cycle, 4); }
  w.addHero({ form: SCRIPTS[ch].form, boons: [...boons], score, x: SCRIPTS[ch].startX });
  w.dir = w.script = new Director(w, ch, phase, cp);
  w.scene = '';
  w.dir.begin(true);
  return w;
}
export const phaseIndex = (ch, id) => Math.max(0, SCRIPTS[ch].phases.findIndex(p => p.id === id));
