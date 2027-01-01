// Glue shared by live play and deterministic capture: turns sim events into feedback.
import { EVENTS } from './content.js';
import { dayName, dur } from './sim.js';
import { floorLabel } from './building.js';
import { T } from './tuning.js';

export function react(e, w, view, ui, sound, prefs = {}) {
  view.on(e);
  const c = sound?.event(e, w);
  if (prefs.captions && c?.[2]?.cap) ui.caption(c[2].cap);
  const buzz = ms => { if (prefs.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } };
  switch (e.type) {
    case 'note': if (!e.quiet) ui.toast(e.text, e.tone); break;
    case 'refuse': ui.toast(e.why, 'no', 'x'); break;
    case 'day': { const E = EVENTS[e.event]; ui.banner(`${dayName(e.day)} · Day ${e.day + 1} of ${T.days}`, E.name, E.desc, '', 3.4); break; }
    case 'vendor': ui.banner('Build vs. buy', `${e.saas} wants your project`, `Stop ${e.name} within ${dur(w.vendorLeft())}`, 'bad', 3); buzz(120); break;
    case 'cancelled': buzz([80, 40, 160]); break;
    case 'shipped': ui.bump('score'); buzz(40); break;
    case 'promoted': buzz([60, 40, 60, 40, 200]); break;
    case 'ready': if (!w.toldReady || w.toldReady !== w.s.rank + 1) { w.toldReady = w.s.rank + 1; ui.banner('Promotion unlocked', w.D.titles[w.s.rank + 1] ?? '', `Go and ask ${w.boss().first}`, 'good'); } break;
    case 'missed': ui.toast(`You missed “${e.title}”.`, 'bad', 'cal'); break;
    case 'meetEnd': ui.toast(`“${e.title}” is over. It could have been an email.${e.v ? ` +${e.v} Visibility.` : ''}`, 'info', 'cal'); break;
    case 'invite': ui.bump('clockbox'); break;
    case 'assigned': ui.bump('tasks'); break;
    case 'data': ui.bump('tasks'); buzz(25); break;
    case 'hit': if (e.perfect) buzz(12); break;
    case 'wrong': case 'caught': buzz(100); break;
    case 'liveOn': ui.toast(`${e.n} live coworker${e.n > 1 ? 's are' : ' is'} in the building.`, 'live'); break;
    case 'incDone': ui.toast(e.text, 'live', 'check'); break;
    case 'party': ui.banner('Shared goal smashed', 'Pizza party!', 'Everyone works 50% faster', 'good'); break;
    case 'flow': buzz(60); break;
  }
}
export function musicFor(w) {
  if (!w) return 'title';
  if (w.s.phase !== 'play') return w.s.result?.how === 'won' ? 'hype' : 'night';
  if (w.s.vendor) return 'danger';
  if (w.work?.flow > 0 || w.buff > 0) return 'hype';
  return w.s.rank >= 3 || w.s.day >= 5 ? 'climb' : 'day';
}

// Contextual coaching. Each tip shows until its lesson has been practised.
export function coach(w, K, touch, seen) {
  const s = w.s, t = w.focusTask(), g = w.focusGoal();
  const act = touch ? 'Tap <b>Use</b>' : `Press ${K('act')}`;
  if (w.dialog || s.phase !== 'play') return null;
  if (w.ambush) return seen.dodged ? null : ['ambush', `<b>Ambush!</b> ${touch ? 'Tap <b>Rush</b>' : `Press ${K('dash')}`} to power walk straight past.`];
  if (w.mode === 'meet') return seen.meet ? null : ['meet', 'Meetings eat half the day, so make them pay. <b>Speak up</b> builds Visibility. Jump in when a line appears.'];
  if (w.mode !== 'walk') return null;
  if (s.pages.length && !seen.page) return ['page', 'Your work is in the wind. <b>Run through the pages</b> to salvage some Impact.'];
  if (s.vendor && !seen.vendor) return ['vendor', `A SaaS rep is here to replace your project. <b>Catch ${s.vendor.name}</b> before the deal closes.`];
  if (g?.promo) return seen.promoted ? null : ['promo', 'You’ve earned it. <b>Ask your boss for a promotion.</b>'];
  if (g?.kind === 'room') return seen.meet ? null : ['room', `You’re double-booked by design. <b>Get to the meeting room</b>${g.f !== s.p.f ? ` on ${floorLabel(g.f)}` : ''} before it starts.`];
  if (!seen.moved && !seen.read && s.day === 0 && s.t < 40) return ['move', touch ? '<b>Welcome to Mammoth Global.</b> Walk with the arrows, or tap the goal above to head there.' : `<b>Welcome to Mammoth Global.</b> Walk with ${K('left')} ${K('right')}, or press ${K('go')} to head for your goal.`];
  if (t && !seen.shipped) {
    const st = w.stage(t), n = t.needs[0];
    if (st === 'gather' && n && !n.read) return ['doc', `Every project starts with documentation. ${g?.f !== s.p.f ? `${touch ? 'Use the arrows' : `${K('up')} ${K('down')}`} to change floors. ` : ''}${act} at ${g?.st === 'kiosk' ? 'the wiki kiosk' : 'your desk'}.`];
    if (st === 'gather' && n?.ticket) return ['ticket', 'Tickets take hours. Meanwhile, <b>make a friend</b>, take a second project, or wait it out from the Calendar.'];
    if (st === 'gather') return ['silo', `That data is locked in another team’s <b>silo</b>. Go there and find a way in.`];
    if (st === 'work') return ['work', 'Data in hand. <b>Head back to your desk</b> and do the work.'];
    if (st === 'deliver') return ['deliver', `<b>Deliver it to ${w.boss().first}</b> in person for extra Visibility.`];
  }
  const q = w.req();
  if (q && !seen.friend && w.backers().length < q.backers && s.impact >= q.impact * 0.6) return ['friend', `You need ${q.backers} backer${q.backers > 1 ? 's' : ''}. Bring colleagues coffee, do favors (the handshake icons) or network in meetings.`];
  if (q && !seen.vis && s.impact >= q.impact && s.vis < q.vis) return ['vis', 'Great work that nobody saw. <b>Speak up in meetings</b> to build Visibility.'];
  return null;
}
