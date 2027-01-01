// An autopilot that plays through the same inputs and dialogs as a person.
// Used for balance tests, the attract mode and capture.
import { T } from './tuning.js';
import { SPOT, STATION, LOBBY } from './building.js';

export class Bot {
  constructor(w, { skill = 0.8, social = 1 } = {}) { this.w = w; this.skill = skill; this.social = social; this.cd = 0; w.pilot = skill > 0.3; this.think = 0.25; }

  pick(d) {
    const w = this.w, o = d.options, ok = i => o[i] && !o[i].off;
    const find = f => o.findIndex((x, i) => ok(i) && f(x));
    const id = k => find(x => x.id === k);
    const back = o.findIndex(x => x.back);
    let i = -1;
    switch (d.kind) {
      case 'wiki': {
        if (d.known >= 0) { i = 0; break; }
        if (d.doc.missing) { i = 0; break; }
        if (d.doc.truth === null) {
          const trusts = this.skill < 0.5 ? true : d.doc.flags === 0 ? true : d.doc.flags >= 2 ? false : null;
          i = trusts === null ? 2 : trusts ? 0 : 1;
        } else i = 0;
        break;
      }
      case 'silo': {
        if (!d.locked) return back;
        const st = w.staff(d.dept, 'steward');
        if (st && ok(id('ask')) && st.aff >= w.askNeed(st)) return id('ask');
        for (const k of ['favor', 'live']) if (id(k) >= 0) return id(k);
        if (id('quid') >= 0 && this.skill > 0.5 && w.s.nid % 3) return id('quid');
        if (id('sneak') >= 0 && w.sneakRisk(d.dept) <= 0.25) return id('sneak');
        if (st && ok(id('ask')) && st.aff >= w.askNeed(st) - 24 && (w.s.p.coffees > 0 || st.chats < 1) && st.gifts < 2 && st.chats < 2) return id('ask');
        if (id('ticket') >= 0) return id('ticket');
        if (id('rank') >= 0 && w.s.vis > (w.req()?.vis ?? 0) + 30) return id('rank');
        if (id('sneak') >= 0 && w.sneakRisk(d.dept) <= 0.4 && this.skill > 0.5) return id('sneak');
        return back;
      }
      case 'talk': {
        for (const k of ['vouch', 'deliver', 'promo', 'sign', 'intel', 'data', 'favorDone', 'block', 'assist']) if (id(k) >= 0) { if (k === 'data' && this.triedData === `${w.s.day}:${Math.floor(w.s.t / 60)}`) continue; if (k === 'data') this.triedData = `${w.s.day}:${Math.floor(w.s.t / 60)}`; return id(k); }
        const n = w.npc(d.who);
        i = find(x => x.hot); if (i >= 0) return i;
        if (n && !n.out) {
          const wooing = find(x => x.label === 'Other options') >= 0;
          if (wooing || this.wooing === n.id) {
            if (id('gift') >= 0 && n.gifts < 1) return id('gift');
            if (id('favor') >= 0) return id('favor');
            if (id('chat') >= 0 && n.chats < (wooing ? 2 : 1)) { if (!wooing) this.wooing = 0; return id('chat'); }
            this.wooing = 0;
            if (wooing) return find(x => x.label === 'Other options');
          }
        }
        if (id('more') >= 0 && w.s.tasks.length < 1 + (this.skill > 0.6 ? 1 : 0)) return id('more');
        if (!d.who && o.length > 1) return 0;
        if (d.tone && o.length && !o[0].id) return 0;
        return back >= 0 ? back : 0;
      }
      case 'desk': {
        i = find(x => x.pri); if (i >= 0) return i;
        i = find(x => x.label.startsWith('Email')); if (i >= 0) return i;
        i = find(x => x.label.startsWith('Pull')); if (i >= 0 && w.s.tasks.length < w.maxTasks && w.s.t < 400) return i;
        i = find(x => x.label.startsWith('Fix')); if (i >= 0) return i;
        return find(x => x.label.startsWith('Wait'));
      }
      case 'backlog': return w.s.day >= T.days - 1 || w.s.t > 300 ? 0 : this.skill > 0.6 ? (w.s.tasks.length ? 0 : 1 + (w.s.nid % 2)) : 0;
      case 'vendor': for (const k of ['po', 'misdirect', 'bake']) if (id(k) >= 0) return id(k); return find(x => x.label === 'Let it happen');
      case 'cafe': return ok(0) ? 0 : back;
      case 'promoted': return Math.floor(w.r.f() * o.length);
      case 'pitch': return 2;
      case 'lift': return back;
      case 'ambush': return w.soonMeeting(20) ? 1 : 0;
      default: i = find(x => !x.back); return i >= 0 ? i : 0;
    }
    return ok(i) ? i : back >= 0 ? back : 0;
  }

  update(dt) {
    const w = this.w, s = w.s;
    if (s.phase === 'night') { if ((this.cd -= dt) <= 0) { w.nextDay(); this.cd = 0.5; } return; }
    if (s.phase !== 'play') return;
    this.cd -= dt;
    if (w.dialog) { if (this.cd <= 0) { this.cd = this.think; const i = this.pick(w.dialog); if (!w.choose(i)) { const b = w.dialog.options.findIndex(x => !x.off); w.choose(b); } } return; }
    if (this.cd > 0) return;
    this.cd = 0.2;
    if (s.p.energy < 30 && s.p.coffees > 0) w.drink();
    const q = w.req() ?? { impact: 1e9, vis: 1e9, backers: 0 };
    if (w.mode === 'meet') {
      const M = w.meet;
      if (M.glare) { w.interject(); return; }
      const needB = w.backers().length < q.backers;
      const want = s.p.energy < 15 ? 'nod' : s.vis < q.vis ? 'speak' : needB ? 'network' : s.tasks.some(t => w.stage(t) === 'work') && this.skill > 0.6 ? 'multi' : 'speak';
      if (M.stance !== want) w.setStance(want);
      return;
    }
    const soon = w.soonMeeting(15);
    if (w.mode === 'work') { if ((soon && this.skill > 0.3) || (s.vendor && !s.vendor.ignored && this.skill > 0.6)) w.stopMode(); return; }
    if (w.mode === 'wait') { if (soon) w.stopMode(); return; }
    if (w.mode !== 'walk' || w.travel) return;
    if (w.ambush && this.skill > 0.6) { const n = w.npc(w.ambush.id); if (n && Math.abs(n.x - s.p.x) < 150) { const a = w.auto; w.tryDash(); w.auto = a; } return; }
    if (w.auto) { if (soon && !this.goingMeet) w.auto = null; else return; }
    this.goingMeet = false;
    // collect salvage
    const pg = s.pages.find(p => p.f === s.p.f) ?? (this.skill > 0.6 ? s.pages[0] : null);
    if (pg && !soon) { w.walkTo(pg.f, pg.x); return; }
    if (soon && this.skill > 0.3) {
      this.goingMeet = true; const x = STATION[`room${soon.f}`].x;
      if (s.t < soon.a - 10) { if (s.p.f !== soon.f || Math.abs(s.p.x - x) > 100) w.walkTo(soon.f, x); else w.wait(5); return; }
      w.walkTo(soon.f, x, { kind: 'room', x }); return;
    }
    if (s.vendor && this.skill <= 0.6) s.vendor.ignored = true;
    let g = w.focusGoal();
    const stuck = !g || g.wait || (g.npc && !w.reachable(w.npc(g.npc)) && !w.npc(g.npc).out);
    // a silo we just failed to open
    const key = g && `${g.text}`;
    if (g && g.kind === 'silo' && this.lastSilo === key && w.abs - this.lastSiloT < 60) g = null;
    else if (stuck) g = this.alt();
    if (!g) g = this.alt();
    if (s.p.coffees === 0 && s.p.energy < 50 && !(w.event === 'freeze' && s.t > 180)) { const f = s.p.f === LOBBY ? 2 : s.p.f; w.walkTo(f, SPOT.coffee, { kind: 'coffee', x: SPOT.coffee }); return; }
    // keep a second project warm, and tend relationships
    const needB = w.backers().length < q.backers;
    if (g && !g.urgent && !g.promo && needB && this.social && (this.socialT ?? 0) < w.abs && s.impact > q.impact * 0.5) { const a = this.woo(); if (a) { this.socialT = w.abs + 70; return; } }
    if (!g) {
      if (s.tasks.length < w.maxTasks && s.t < 380 && this.skill > 0.4) { const d = w.desk; w.pursue({ ...d, kind: 'desk' }); return; }
      if (s.t > 150 && s.t < 290 && !s.today.lunch) { w.pursue({ f: LOBBY, x: STATION.cafe.x, st: 'cafe' }); return; }
      if (this.woo()) return;
      if (s.t > 400 && !s.cal.some(m => m.state === 'due')) { w.endDay(); return; }
      w.wait(20); return;
    }
    if (g.kind === 'silo') { this.lastSilo = key; this.lastSiloT = w.abs; }
    if (!w.pursue(g)) w.wait(10);
  }
  alt() {
    const w = this.w;
    for (const t of w.s.tasks) { const g = w.goal(t); if (!g || g.wait) continue; if (g.npc) { const n = w.npc(g.npc); if (!w.reachable(n) && !n.out) continue; if (!w.canEnter(n.f)) continue; } if (g.kind === 'silo' && this.lastSilo === g.text && w.abs - this.lastSiloT < 60) continue; w.focus = t.id; return g; }
    const f = w.s.npcs.find(n => n.favor?.taken); if (f) { const g = w.favorGoal(f); if (!g.npc || w.reachable(f)) return g; }
    const t = w.s.tasks.find(t => w.stage(t) === 'deliver'); if (t) return { ...w.desk, kind: 'desk', text: 'mail' };
    return null;
  }
  woo() {
    const w = this.w, s = w.s;
    if (!this.social) return false;
    if (s.p.coffees === 0 && !(w.event === 'freeze' && s.t > 180) && s.p.f !== LOBBY) { w.walkTo(s.p.f, SPOT.coffee, { kind: 'coffee', x: SPOT.coffee }); return true; }
    const c = s.npcs.filter(n => w.reachable(n) && w.canEnter(n.f) && n.aff < T.friendAt + 5 && (n.chats < 1 || (n.gifts < 1 && s.p.coffees) || (n.favor && !n.favor.taken && n.favor.kind === 'help')) && n.act !== 'focus' && !n.nemesis);
    c.sort((a, b) => (b.aff + (b.favor ? 15 : 0) - Math.abs(b.f - s.p.f) * 6) - (a.aff + (a.favor ? 15 : 0) - Math.abs(a.f - s.p.f) * 6));
    const n = c[0]; if (!n) return false;
    this.wooing = n.id; return w.pursue({ npc: n.id });
  }
}
