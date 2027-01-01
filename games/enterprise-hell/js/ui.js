// DOM for the HUD, dialogs, planners and end-of-day cards.
import { T } from './tuning.js';
import * as C from './content.js';
import { DEPTS, PERKS, EVENTS, RANKS, TRAITS } from './content.js';
import { clock, dur, dayName, tier, TIERS, ACTS, WEEK, clamp } from './sim.js';
import { floorLabel, floorTitle, FLOOR_NAMES, EXEC } from './building.js';
import { icon } from './icons.js';
export { icon };
import { drawPortrait, lookFor } from './people.js';
import { npcLook, playerLook } from './view.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = n => Math.round(n).toLocaleString('en-US');
const paras = s => String(s ?? '').split('\n').filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
export function hydrate(root = document) { for (const i of root.querySelectorAll('i[data-i]')) i.outerHTML = icon(i.dataset.i); }
export function portrait(cv, L, o) { const c = cv.getContext('2d'); drawPortrait(c, L, cv.width, o); }
const setText = (el, s) => { s = String(s); if (el._t !== s) { el._t = s; el.textContent = s; } };
const setHTML = (el, s) => { if (el._h !== s) { el._h = s; el.innerHTML = s; return true; } return false; };
const pct = v => `${Math.round(clamp(v, 0, 1) * 100)}%`;
export const floorTag = f => `<span class="ftag">${FLOOR_NAMES[f]}</span>`;
const deptChip = d => (d < 0 || d == null ? `<span class="chip" style="--c:#a8843a">${icon('star')}Executive</span>` : `<span class="chip" style="--c:${DEPTS[d].dark}">${icon(DEPTS[d].icon)}${esc(DEPTS[d].name)}</span>`);
const pips = a => `<span class="pips t${tier(a)}" title="${TIERS[tier(a)]}">${[0, 1, 2].map(i => `<i class="${i < tier(a) ? 'on' : ''}"></i>`).join('')}<em>${TIERS[tier(a)]}</em></span>`;

export const STANCES = [['speak', 'Speak up', 'mega', '+Visibility, −energy'], ['multi', 'Multitask', 'laptop', 'Secret desk work. Dodge their glare!'], ['network', 'Network', 'heart', '+Rapport with the room'], ['nod', 'Nod along', 'zz', '+Energy']];

export class UI {
  constructor(game) {
    this.g = game; this.feed = []; this.shownScore = 0; this.dlgRef = null; this.slow = 0;
    hydrate();
  }
  key(a) { return this.g.keyName(a); }
  bind(w) { this.w = w; this.shownScore = w.s.score; this.faceKey = ''; this.dlgRef = undefined; $('feed').innerHTML = ''; this.feed = []; for (const id of ['ladder', 'tasks', 'alerts', 'strip', 'dock']) $(id)._h = null; this.safeLag = w.s.standing; this.bannerT = 0; $('banner').hidden = true; $('caption').hidden = true; this.capT = 0; }

  // ---------- HUD ----------
  frame(dt) {
    const w = this.w, s = w.s;
    // score rolls up
    const d = s.score - this.shownScore; this.shownScore = Math.abs(d) < 1 ? s.score : this.shownScore + d * (1 - Math.exp(-7 * dt)) + Math.sign(d) * Math.min(Math.abs(d), 30 * dt);
    if ((d > 0 && this.shownScore > s.score) || (d < 0 && this.shownScore < s.score)) this.shownScore = s.score;
    setText($('score'), fmt(this.shownScore));
    setText($('clock'), clock(s.t));
    const now = $('strip').querySelector('.now'); if (now) now.style.left = `${(clamp(s.t / T.dayMin, 0, 1) * 100).toFixed(2)}%`;
    this.meter('mEnergy', s.p.energy / 100, Math.round(s.p.energy));
    if (s.standing < this.safeLag) { this.lagT = (this.lagT ?? 0) + dt; if (this.lagT > 0.45) this.safeLag = Math.max(s.standing, this.safeLag - 40 * dt); } else { this.safeLag = s.standing; this.lagT = 0; }
    this.meter('mSafe', s.standing / 100, s.pip ? `PIP ${Math.round(s.standing)}` : Math.round(s.standing));
    $('mSafe').querySelector('s').style.width = pct(this.safeLag / 100);
    $('mSafe').classList.toggle('low', s.standing < 30 || !!s.pip); $('mEnergy').classList.toggle('low', s.p.energy < 20);
    this.dock(dt);
    if ((this.slow -= dt) <= 0) { this.slow = 0.15; this.refresh(); }
    // transient
    for (const f of this.feed) { f.t -= dt; if (f.t <= 0 && !f.out) { f.out = true; f.el.classList.add('out'); } if (f.t < -0.4) f.el.remove(); }
    this.feed = this.feed.filter(f => f.t >= -0.4);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').hidden = true;
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').hidden = true;
  }
  meter(id, v, label) { const el = $(id); el.querySelector('b').style.width = `${(clamp(v, 0, 1) * 100).toFixed(1)}%`; setText(el.querySelector('span'), label); }
  bump(id) { const el = $(id); if (!el || this.g.prefs.motion === 0) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  refresh() {
    const w = this.w, s = w.s, D = DEPTS[s.dept];
    const fk = `${s.look}|${s.rank}|${s.start}`;
    if (fk !== this.faceKey) { this.faceKey = fk; portrait($('face'), playerLook(s), { bg: '#ffe2a8' }); $('badge').style.setProperty('--c', D.color); }
    setText($('myTitle'), w.title()); setText($('myDept'), `${D.name} · $${C.SALARY[s.rank]}k`);
    setText($('dayName'), `${WEEK[s.day % 5]} · Day ${s.day + 1}/${T.days}`);
    const E = EVENTS[w.event]; setHTML($('dayEvent'), `${icon(E.icon)}${esc(E.short)}`);
    setText($('cups'), s.p.coffees); setText($('favN'), s.favors);
    $('cupBtn').classList.toggle('empty', !s.p.coffees);
    // ladder
    const q = w.req();
    if (q) {
      const b = w.backers().length, ready = w.canPromote();
      const row = (ic, name, v, max, cls) => `<div class="req ${cls} ${v >= max ? 'met' : ''}">${icon(v >= max ? 'check' : ic)}<span>${name}</span><div class="bar"><b style="width:${pct(max ? v / max : 1)}"></b></div><em>${Math.floor(v)}/${max}</em></div>`;
      setHTML($('ladder'), `<div class="next">${ready ? `<button class="promo" data-do="go">${icon('up')}Ready! Ask for promotion</button>` : `<span>Next: <b>${esc(D.titles[s.rank + 1])}</b></span>`}<span class="rungs" title="Rung ${s.rank + 1} of 6">${RANKS.map((_, i) => `<i class="${i <= s.rank ? 'on' : ''}"></i>`).join('')}</span></div>${row('bolt', 'Impact', s.impact, q.impact, 'imp')}${row('eye', 'Visibility', s.vis, q.vis, 'vis')}${q.backers ? row('heart', 'Backers', b, q.backers, 'bak') : ''}`);
    }
    // strip
    const strip = s.cal.filter(m => m.state !== 'declined').map(m => `<i class="${m.state} ${m.kind}" style="left:${(m.a / T.dayMin) * 100}%;width:${((m.b - m.a) / T.dayMin) * 100}%"></i>`).join('') +
      s.tasks.filter(t => t.due - s.day * T.dayMin <= T.dayMin && t.due >= s.day * T.dayMin).map(t => `<u style="left:${((t.due - s.day * T.dayMin) / T.dayMin) * 100}%"></u>`).join('') + '<s class="now"></s>';
    if (setHTML($('strip'), strip)) $('strip').querySelector('.now').style.left = `${(s.t / T.dayMin) * 100}%`;
    // goal
    const g = w.focusGoal();
    $('goal').hidden = !g || w.mode === 'meet' || (w.mode === 'work' && g.kind === 'desk');
    if (g) { if (!(g.kind === 'vendor' || g.kind === 'room')) { $('goalText')._h = null; setText($('goalText'), g.text); } else $('goalText')._t = null; $('goal').className = g.urgent ? 'urgent' : g.promo ? 'promo' : g.wait ? 'wait' : ''; }
    // alerts
    let al = '';
    if (s.vendor && g?.kind === 'vendor') setText($('goalText'), `${g.text} · ${dur(w.vendorLeft())} left`);
    else if (s.vendor) { const t = w.task(s.vendor.task), v = w.vendorPos(); al += `<button class="alert bad" data-do="vendor">${icon('cloud')}<span><b>${esc(C.SAAS[s.vendor.saas][0])} is pitching!</b>“${esc(t?.title)}” dies in ${dur(w.vendorLeft())}. Stop ${esc(s.vendor.name)} on ${floorLabel(v.f)}.</span></button>`; }
    const m = w.soonMeeting(30);
    if (m && w.mode !== 'meet' && g?.kind === 'room') setHTML($('goalText'), `${esc(g.text)} ${floorTag(m.f)}`);
    else if (m && w.mode !== 'meet') al += `<button class="alert meet" data-do="meet">${icon('cal')}<span><b>${esc(m.title)} · ${s.t < m.a ? `in ${dur(m.a - s.t)}` : 'NOW'}</b>${floorTag(m.f)} ${esc(m.f === 1 ? 'Town Hall stage' : floorTitle(m.f))}${m.must ? ' · mandatory' : ''}</span></button>`;
    const marked = s.npcs.find(n => n.marked === s.day && !n.out);
    if (marked) { const cut = s.plan.find(p => p.k === 'fire' && p.id === marked.id); if (cut) al += `<button class="alert bad" data-do="find" data-id="${marked.id}">${icon('box')}<span><b>${esc(marked.first)} gets cut at ${clock(cut.at)}</b>Reach them in time to vouch for them.</span></button>`; }
    const inc = w.ext?.incident;
    if (inc) al += `<button class="alert live" data-do="inc">${icon(inc.icon)}<span><b>${esc(inc.name)} · ${inc.hp}/${inc.need}</b>${floorTag(inc.f)} Help out for shared credit · ${Math.ceil(inc.left)}s</span></button>`;
    for (const p of w.peers) if (p.ask >= 0 && (p.ask === s.dept || !p.bot)) { al += `<button class="alert live" data-do="give" data-id="${p.id}">${icon('silo')}<span><b>${esc(p.name)} needs ${esc(DEPTS[p.ask].name)} data</b>${w.ext.canGive(p.id) ? 'Tap to unblock them · +Impact' : `${floorTag(p.f)} Walk over to help`}</span></button>`; break; }
    if (w.buff > 0) al += `<div class="alert party">${icon('star')}<span><b>Pizza party!</b>Work speed +50% · ${Math.ceil(w.buff)}s</span></div>`;
    setHTML($('alerts'), al);
    // tasks
    const foc = w.focusTask();
    let th = s.tasks.map(t => this.taskCard(t, t === foc && w.focus !== 'favor')).join('');
    const fav = s.npcs.find(n => n.favor?.taken);
    if (fav) th += `<button class="task fav ${w.focus === 'favor' ? 'focus' : ''}" data-do="favor"><div class="th"><b>${icon('hand2')} Favor for ${esc(fav.first)}</b></div><div class="step">${esc(fav.favor.ready ? `Bring it back to ${fav.first}` : fav.favor.text)}</div></button>`;
    if (s.tasks.length < w.maxTasks) th += `<button class="task add" data-do="more">${icon('stack')} Take on ${s.tasks.length ? 'another' : 'a'} project</button>`;
    setHTML($('tasks'), th);
    const st = this.g.session?.status ?? 'off'; $('netDot').className = st;
    this.layout();
  }
  layout() {
    const b = $('badge'); if (!b.offsetHeight) return;
    const bottom = b.offsetTop + b.offsetHeight, k = `${bottom}|${innerWidth}|${innerHeight}`; if (k === this.lk) return; this.lk = k;
    $('hud').style.setProperty('--under', `${bottom}px`);
  }
  taskCard(t, focus) {
    const w = this.w, s = w.s, st = w.stage(t), left = t.due - w.abs, g = w.goal(t);
    const steps = [];
    for (const n of t.needs) { const top = s.topics[n.topic]; steps.push(`<li class="${n.got ? 'done' : n.ticket ? 'wait' : 'cur'}">${icon(n.got ? 'check' : n.ticket ? 'ticket' : n.lead >= 0 ? 'silo' : 'doc')}<span>${esc(top.name)}</span>${n.got || n.lead >= 0 ? `<i class="dot" style="--c:${DEPTS[n.got ? top.home : n.lead].color}">${DEPTS[n.got ? top.home : n.lead].short}${!n.got && !n.sure ? '?' : ''}</i>` : ''}</li>`); }
    steps.push(`<li class="${st === 'work' ? 'cur' : t.work >= t.need ? 'done' : ''}">${icon(t.work >= t.need ? 'check' : 'laptop')}<span>Do the work</span><i class="num">${Math.floor((t.work / t.need) * 100)}%</i></li>`);
    if (t.sign) steps.push(`<li class="${t.signed ? 'done' : st === 'sign' ? 'cur' : ''}">${icon(t.signed ? 'check' : 'doc')}<span>Sign-off: ${esc(w.npc(t.sign)?.first)}</span></li>`);
    steps.push(`<li class="${st === 'deliver' ? 'cur' : ''}">${icon('mail')}<span>Deliver to ${esc(w.boss().first)}</span></li>`);
    const doomed = s.vendor?.task === t.id;
    return `<button class="task ${focus ? 'focus' : ''} ${doomed ? 'doomed' : ''}" data-do="task" data-id="${t.id}"><div class="th"><b>${esc(t.title)}</b><span class="due ${left < 0 ? 'late' : left < 90 ? 'soon' : ''}">${icon('clock')}${left < 0 ? 'Late' : dur(left)}</span></div><div class="bar"><b style="width:${pct(w.progress(t))}"></b></div>${focus ? `<ol>${steps.join('')}</ol>` : `<div class="step">${esc(g?.text ?? '')}</div>`}<div class="worth">${icon('bolt')}${Math.round(w.reward(t) * (w.st.impact ?? 1))}</div></button>`;
  }

  // ---------- contextual dock ----------
  dock() {
    const w = this.w, el = $('dock'), mode = w.dialog ? 'walk' : w.mode;
    const show = mode === 'work' || mode === 'meet' || mode === 'wait';
    if (el.hidden === show) el.hidden = !show;
    document.body.classList.toggle('docked', show);
    this.g.view.dockH = show ? Math.max(0, el.offsetHeight - this.g.view.inset.b) : 0;
    if (!show) { if (el._h) { el._h = null; el.innerHTML = ''; } return; }
    const K = a => `<kbd>${esc(this.key(a))}</kbd>`;
    if (mode === 'work') {
      const W = w.work, t = w.task(W.id); if (!t) return;
      setHTML(el, `<div class="work"><div class="dh"><b>${esc(t.title)}</b><span class="combo"></span><button class="mini" data-do="leave">Stand up ${K('leave')}</button></div>
        <div class="bar big"><b></b><span></span></div>
        <button class="sweep" data-do="hit" aria-label="Focus"><i class="zone"><i class="perf"></i></i><i class="cur"></i></button>
        <p class="tip">${this.g.touch ? 'Tap' : `Press ${K('act')}`} in the zone to work faster. Chain ${T.flowCombo} to enter the zone.</p></div>`);
      const zw = w.zoneW, q = s => el.querySelector(s);
      q('.zone').style.cssText = `left:${(W.zone - zw / 2) * 100}%;width:${zw * 100}%`; q('.perf').style.width = `${(T.perfectWidth / zw) * 100}%`;
      q('.cur').style.left = `${W.cur * 100}%`;
      q('.bar b').style.width = pct(t.work / t.need); setText(q('.bar span'), pct(t.work / t.need));
      setText(q('.combo'), W.flow > 0 ? 'IN THE ZONE ×' + T.flowMult : W.combo > 1 ? `Streak ${W.combo}` : '');
      q('.work').classList.toggle('flow', W.flow > 0); q('.sweep').classList.toggle('lock', W.lock > 0 && W.flow <= 0);
    } else if (mode === 'meet') {
      const M = w.meet, m = w.curMeeting; if (!m) return;
      const canMulti = w.s.tasks.some(t => w.stage(t) === 'work');
      setHTML(el, `<div class="meeting"><div class="dh"><b>${icon('cal')} ${esc(m.title)}</b><span class="earned"></span><button class="mini" data-do="leave">Slip out ${K('leave')}</button></div>
        <div class="bar"><b></b></div><p class="agenda"></p>
        <button class="interject" data-do="hit"></button>
        <div class="stances">${STANCES.map(([k, n, ic, h], i) => `<button data-do="stance" data-id="${k}" class="${M.stance === k ? 'on' : ''} ${k === 'multi' && !canMulti ? 'dim' : ''}" aria-pressed="${M.stance === k}"><kbd>${i + 1}</kbd>${icon(ic)}<b>${n}</b><small>${h}</small></button>`).join('')}</div></div>`);
      const q = s => el.querySelector(s), early = w.s.t < m.a;
      q('.bar b').style.width = pct((w.s.t - m.a) / (m.b - m.a));
      setText(q('.earned'), `+${Math.round(M.earned)} Visibility`);
      setText(q('.agenda'), early ? `You’re early. It starts in ${dur(m.a - w.s.t)}.` : `“${M.line}…”`);
      const ib = q('.interject'), state = M.glare ? 'glare' : M.prompt ? 'prompt' : 'idle';
      setHTML(ib, state === 'glare' ? `${K('act')} <b>They’re looking! Act natural!</b><i></i>` : state === 'prompt' ? `${K('act')} <b>“${esc(M.prompt.text)}”</b><i></i>` : `<span>${M.stance === 'multi' ? 'Typing very quietly…' : M.stance === 'nod' ? 'Nodding at a plausible frequency…' : M.stance === 'network' ? 'Building bridges, one nod at a time…' : 'Waiting for a gap to say something strategic…'}</span>`);
      ib.className = `interject ${state}`;
      const fill = ib.querySelector('i'); if (fill) fill.style.width = pct(M.glare ? M.glare.t / (T.glareWarnSec + 0.4) : M.prompt.t / T.promptWindowSec);
    } else setHTML(el, `<div class="waiting">${icon('clock')}<b>Letting the clock run</b><button class="mini" data-do="leave">Stop</button></div>`);
  }

  toast(text, tone = 'info', ic) {
    if (this.feed.some(f => f.text === text)) return;
    const el = document.createElement('div'); el.className = `toast ${tone}`;
    el.innerHTML = `${icon(ic ?? { good: 'check', bad: 'warn', warn: 'warn', hire: 'door', fire: 'box', live: 'globe' }[tone] ?? 'mail')}<span>${esc(text)}</span>`;
    $('feed').prepend(el); this.feed.unshift({ el, text, t: (tone === 'no' ? 2.6 : T.toastSec) + Math.min(2.5, text.length / 50) });
    const max = innerWidth < 700 || innerHeight < 500 ? 2 : 3; while (this.feed.length > max) this.feed.pop().el.remove();
  }
  banner(kicker, title, sub = '', tone = '', sec = T.bannerSec) {
    const b = $('banner'); b.className = tone; b.innerHTML = `<small>${esc(kicker)}</small><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; b.hidden = false;
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; this.bannerT = sec;
  }
  caption(s) { const c = $('caption'); c.textContent = `[${s}]`; c.hidden = false; this.capT = 2.5; }
  hint(html) { const h = $('hint'); if (!html) { h.hidden = true; h._h = null; return; } h.hidden = false; setHTML(h, html); }

  // ---------- dialogs ----------
  dialog() {
    const w = this.w, d = w?.dialog ?? null;
    if (d === this.dlgRef) return; this.dlgRef = d;
    const M = $('modal'), el = $('dlg');
    M.hidden = !d; document.body.classList.toggle('indialog', !!d);
    if (!d) { el.innerHTML = ''; return; }
    const n = d.who ? w.npc(d.who) : null;
    let head = '', body = paras(d.body), face = null;
    if (n) face = [npcLook(n), { bg: n.dept >= 0 ? DEPTS[n.dept].color : '#e8b84a', mood: d.tone === 'bad' || n.nemesis && n.aff < 30 ? 'angry' : n.out ? 'sad' : n.aff >= 40 || d.tone === 'good' ? 'happy' : 'idle' }];
    if (d.kind === 'vendor' && w.s.vendor) face = [lookFor(1, { role: 'vendor' }), { bg: '#ff8a7a' }];
    if (d.peer) { const p = w.peers.find(q => q.id === d.peer); if (p) face = [lookFor(p.look, { role: 'player', rank: Math.max(1, p.rank) }), { bg: '#c3a6ff' }]; }
    if (d.kind === 'promoted') face = [playerLook(w.s), { bg: '#ffcf3f', mood: 'cheer' }];
    const rel = n && !n.out ? `<div class="rel">${pips(n.aff)}<div class="bar"><b style="width:${pct(n.aff / 100)}"></b><s style="left:${T.friendAt}%"></s><s style="left:${T.allyAt}%"></s></div><em>${Math.floor(n.aff)}</em></div>` : '';
    const kicker = { wiki: 'mammoth.wiki / ' + (d.sub ?? 'home'), silo: 'Restricted data', saas: 'Inbox · All staff · High importance', promoted: 'You’re moving up', pitch: 'Career conversation', vendor: 'Unsolicited demo', ambush: 'Hallway ambush', backlog: 'Choose wisely. Or don’t.', alert: 'Notice', hire: 'Headcount approved' }[d.kind];
    head = `<header>${face ? '<canvas class="pface" width="128" height="128"></canvas>' : d.kind === 'silo' ? `<div class="sigil" style="--c:${DEPTS[d.dept].color}">${icon(d.locked ? 'lock' : 'silo')}</div>` : ''}<div class="ht">${kicker ? `<small>${esc(kicker)}</small>` : ''}<h2 id="dlgTitle">${esc(d.title)}</h2>${d.sub && d.kind !== 'wiki' ? `<p class="sub">${esc(d.sub)}</p>` : ''}${rel}</div></header>`;
    if (d.kind === 'wiki') body = this.docHTML(d);
    if (d.kind === 'saas') body = `<div class="saas"><div class="logo-saas">${icon('cloud')}<b>${esc(d.saas)}</b></div><em>${esc(d.tag)}</em><span class="stamp">CANCELLED</span></div>${body}`;
    if (d.kind === 'silo' && d.locked) { const o = w.staff(d.dept, 'steward'); if (o && !n) body += `<div class="owner"><canvas class="oface" width="72" height="72"></canvas><div><b>${esc(o.first)} ${esc(o.last)}</b><small>${esc(ACTS[o.act] ?? '')} · opens up at ${w.askNeed(o)} rapport</small><div class="rel"><div class="bar"><b style="width:${pct(o.aff / 100)}"></b><s style="left:${w.askNeed(o)}%"></s></div><em>${Math.floor(o.aff)}</em></div></div></div>`; }
    const opts = d.options.map((o, i) => `<button class="opt ${o.hot ? 'hot' : ''} ${o.back ? 'back' : ''} ${o.off ? 'off' : ''} ${o.perk ? 'perk' : ''}" data-i="${i}" ${o.off ? 'aria-disabled="true"' : ''}><kbd>${o.back ? 'Esc' : i + 1}</kbd>${o.icon ? icon(o.icon) : ''}<span><b>${esc(o.label)}</b>${o.hint || o.off ? `<small>${esc(o.off || o.hint)}</small>` : ''}</span>${o.tag ? `<em>${esc(o.tag)}</em>` : ''}${o.off ? icon('lock', 'lk') : ''}</button>`).join('');
    el.className = `k-${d.kind} ${d.tone ? `tone-${d.tone}` : ''}`;
    el.style.setProperty('--c', d.dept != null ? DEPTS[d.dept].color : '');
    el.innerHTML = `${d.kind === 'promoted' ? '<div class="rays"></div>' : ''}${head}<div class="dbody scroll">${body}<div class="opts">${opts}</div></div>`;
    if (d.kind === 'lift') el.querySelector('.dbody').classList.add('liftgrid');
    if (face) portrait(el.querySelector('.pface'), face[0], face[1]);
    const of = el.querySelector('.oface'); if (of) { const o = w.staff(d.dept, 'steward'); portrait(of, npcLook(o), { bg: DEPTS[d.dept].color, mood: 'idle' }); }
    this.sel = Math.max(0, d.options.findIndex(o => !o.off)); this.markSel(false);
    $('announce').textContent = `${d.title}. ${d.body ?? d.doc?.text ?? ''}`;
  }
  markSel(show = true) { [...$('dlg').querySelectorAll('.opt')].forEach((b, i) => { b.classList.toggle('sel', show && i === this.sel); if (show && i === this.sel) b.scrollIntoView({ block: 'nearest' }); }); }
  docHTML(d) {
    const v = d.doc;
    let h = `<article class="doc ${v.missing ? 'missing' : ''}"><h3>${esc(v.title)}</h3>`;
    if (v.missing) h += `<div class="hole">${icon('doc')}<p>${esc(v.text)}</p></div>${v.hint ? `<p class="hist">${icon('people')}${esc(v.hint)}</p>` : ''}`;
    else {
      h += `<div class="meta"><span class="${v.stale ? 'flag' : ''}">${icon('clock')}Edited ${esc(v.age)}</span><span class="${v.gone ? 'flag' : ''}">${icon('people')}${esc(v.author)}</span></div><p class="dtext">${esc(v.text)}</p><div class="points">${icon('right')} Points to ${deptChip(v.says)} ${floorTag(DEPTS[v.says].floor)}</div>`;
      const notes = v.clues.filter(c => !c.startsWith('Last edited') && !c.startsWith('Author'));
      if (notes.length || v.good) h += `<ul class="clues">${v.good ? `<li class="ok">${icon('check')}${esc(v.good)}</li>` : ''}${notes.map(c => `<li>${icon('warn')}${esc(c)}</li>`).join('')}</ul>`;
      if (v.truth === null) h += `<div class="trust f${Math.min(2, v.flags)}"><span>${v.flags} red flag${v.flags === 1 ? '' : 's'}</span><div class="bar"><b style="width:${pct(v.trust)}"></b></div><em>~${Math.round(v.trust * 100)}% trustworthy</em></div>`;
      else h += `<div class="verdict ${v.truth ? 'ok' : 'no'}">${icon(v.truth ? 'check' : 'x')}${v.truth ? 'Verified accurate' : 'This page is wrong'}</div>`;
    }
    if (d.known >= 0) h += `<div class="known">${icon('key')} You know it lives in ${deptChip(d.known)}</div>`;
    return h + '</article>';
  }

  // ---------- planner panels ----------
  openPanel(kind, arg) {
    this.panel = kind; this.parg = arg; $('panel').hidden = false; document.body.classList.add('inpanel');
    this.renderPanel(); $('sheetBody').scrollTop = 0;
    if (kind === 'people' && arg) $('sheetBody').querySelector('.person.open')?.scrollIntoView({ block: 'center' });
  }
  closePanel() { this.panel = null; $('panel').hidden = true; document.body.classList.remove('inpanel'); }
  renderPanel() {
    const k = this.panel, titles = { cal: 'Calendar', time: 'Timeline', people: 'People', office: 'Shared office', help: 'Employee handbook', settings: 'Settings', pause: 'Paused' };
    $('sheetTitle').textContent = titles[k]; $('sheet').className = `p-${k}`;
    const tabs = ['cal', 'time', 'people', 'office'];
    $('tabs').innerHTML = tabs.includes(k) ? tabs.map(t => `<button data-tab="${t}" aria-pressed="${t === k}">${icon({ cal: 'cal', time: 'timeline', people: 'people', office: 'globe' }[t])}<span>${{ cal: 'Today', time: 'Timeline', people: 'People', office: 'Office' }[t]}</span></button>`).join('') : '';
    const body = $('sheetBody'), top = body.scrollTop;
    body.innerHTML = this[`p_${k}`]();
    body.scrollTop = top;
    for (const cv of body.querySelectorAll('canvas[data-n]')) { const n = this.w.npc(+cv.dataset.n); if (n) portrait(cv, npcLook(n), { bg: n.dept >= 0 ? DEPTS[n.dept].color : '#e8b84a', mood: n.aff >= 50 ? 'happy' : 'idle' }); }
  }
  p_cal() {
    const w = this.w, s = w.s, booked = w.booked();
    const rows = s.cal.map(m => {
      const o = w.npc(m.org), st = { due: s.t >= m.a ? 'Now' : `in ${dur(m.a - s.t)}`, in: 'You’re here', left: 'Left early', done: 'Attended', missed: 'Missed', declined: m.cancelled ? 'Cancelled' : 'Declined', covered: 'Covered' }[m.state];
      return `<li class="ev ${m.state} ${m.kind}"><time>${clock(m.a)}<small>${clock(m.b)}</small></time><div class="evb"><b>${esc(m.title)}</b><small>${floorTag(m.f)} ${esc(m.f === 1 ? 'Lobby stage' : m.f === EXEC ? 'The Boardroom' : `Room “${DEPTS.find(d => d.floor === m.f).room}”`)} · ${esc(o ? `${o.first} ${o.last}` : 'Former employee')}${m.must ? ' · <u>Mandatory</u>' : ''}</small></div><span class="st">${st}</span>${m.state === 'due' ? `<div class="eva"><button class="mini" data-do="gomeet" data-id="${m.id}">Go</button>${m.kind !== 'hall' && (!m.must || w.has('decline')) ? `<button class="mini ghost" data-do="decline" data-id="${m.id}" title="${w.has('decline') ? 'Free' : `−${T.declineStanding} security`}">Decline</button>` : ''}</div>` : ''}</li>`;
    }).join('');
    const extra = [];
    for (const t of s.tasks) { extra.push(`<li>${icon('bolt')}<b>${esc(t.title)}</b> due ${esc(w.when(t.due))}</li>`); for (const n of t.needs) if (n.ticket && !n.got) extra.push(`<li>${icon('ticket')}Ticket #${n.ticketNo} for ${esc(s.topics[n.topic].name)} · ${esc(w.when(n.ticket))}</li>`); }
    const nx = s.cal.find(m => m.state === 'due' && m.a > s.t);
    return `<div class="calsum"><div class="donut" style="--p:${booked / T.dayMin}"><b>${Math.round((booked / T.dayMin) * 100)}%</b></div><p><b>${dur(booked)} of your day is meetings.</b><br>That leaves ${dur(T.dayMin - booked)} for actual work. Missing one costs ${T.missStanding} security; declining costs ${w.has('decline') ? 'nothing' : T.declineStanding}.</p></div>
      <ol class="agenda-list">${rows || '<li>No meetings. Suspicious.</li>'}</ol>
      ${extra.length ? `<h4>Deadlines & tickets</h4><ul class="plain">${extra.join('')}</ul>` : ''}
      <div class="row"><button class="btn small" data-do="wait" data-id="30" ${w.mode !== 'walk' ? 'disabled' : ''}>${icon('clock')} Wait 30 min</button>${nx ? `<button class="btn small" data-do="wait" data-id="${Math.max(1, Math.floor(nx.a - s.t - 15))}" ${w.mode !== 'walk' || nx.a - s.t < 20 ? 'disabled' : ''}>Wait for next meeting</button>` : ''}</div>`;
  }
  p_time() {
    const w = this.w, s = w.s, span = T.days * T.dayMin, X = a => `${(clamp(a / span, 0, 1) * 100).toFixed(2)}%`;
    const cols = s.timeline.map((e, i) => `<div class="tcol ${i === s.day ? 'today' : i < s.day ? 'past' : ''}"><b>${WEEK[i % 5]}</b><small>${i + 1}</small></div>`).join('');
    const lane = (label, a, b, cls, ic) => `<div class="lane"><span>${icon(ic)}${esc(label)}</span><div class="track"><i class="${cls}" style="left:${X(a)};width:max(6px, ${X(b - a)})"></i></div></div>`;
    let lanes = s.tasks.map(t => lane(t.title, t.start, t.due, t.late ? 'late' : 'proj', 'bolt')).join('');
    for (const t of s.tasks) for (const n of t.needs) if (n.ticket && !n.got) lanes += lane(`Ticket #${n.ticketNo}`, w.abs, n.ticket, 'tick', 'ticket');
    if (s.pip) lanes += lane('Performance plan', (s.pip - T.pipDays) * T.dayMin, s.pip * T.dayMin, 'late', 'warn');
    lanes += lane('Your career so far', 0, w.abs, 'career', 'up');
    const evs = s.timeline.map((e, i) => { const E = EVENTS[e]; return `<li class="${i === s.day ? 'today' : i < s.day ? 'past' : ''}"><div class="eic">${icon(E.icon)}</div><div><small>Day ${i + 1} · ${dayName(i)}${i === s.day ? ' · TODAY' : ''}</small><b>${esc(E.name)}</b><p>${esc(E.desc)}</p></div></li>`; }).join('');
    return `<div class="gantt"><div class="lane head"><span>Roadmap</span><div class="track cols">${cols}</div></div><div class="lanes"><div class="lane evlane"><span>${icon('star')}Milestones</span><div class="track cols">${s.timeline.map((e, i) => `<div class="tcol ev-${e} ${i === s.day ? 'today' : i < s.day ? 'past' : ''}" title="${esc(EVENTS[e].name)}">${icon(EVENTS[e].icon)}</div>`).join('')}</div></div>${lanes}<div class="nowline" style="--x:${clamp(w.abs / span, 0, 1)}"></div></div></div>
      <h4>Company milestones</h4><ol class="miles">${evs}</ol>
      <h4>Your story</h4><ul class="plain">${s.history.slice().reverse().map(h => `<li><small>Day ${h.day + 1}</small> ${esc(h.text)}</li>`).join('')}</ul>
      ${s.perks.length ? `<h4>Perks</h4><ul class="plain">${s.perks.map(id => { const p = PERKS.find(q => q.id === id); return `<li>${icon(p.icon)}<b>${esc(p.name)}</b> ${esc(p.desc)}</li>`; }).join('')}</ul>` : ''}`;
  }
  schedBar(n) {
    const w = this.w;
    return `<div class="sched">${n.sched.map(b => `<i class="a-${b.k}" style="left:${(b.a / T.dayMin) * 100}%;width:${((Math.min(b.b, T.dayMin) - b.a) / T.dayMin) * 100}%" title="${clock(b.a)}–${clock(Math.min(b.b, T.dayMin))} ${esc(b.title ?? ACTS[b.k])}"></i>`).join('')}<s style="left:${(w.s.t / T.dayMin) * 100}%"></s></div>`;
  }
  p_people() {
    const w = this.w, s = w.s, boss = w.boss();
    const groups = [s.dept, ...[0, 1, 2, 3, 4].filter(d => d !== s.dept), -1];
    const legend = `<div class="legend">${[['desk', 'At desk'], ['meet', 'Meeting'], ['lunch', 'Lunch / coffee'], ['focus', 'Heads-down'], ['away', 'Out']].map(([k, l]) => `<span><i class="a-${k}"></i>${l}</span>`).join('')}<span class="bk">${icon('heart')} ${w.backers().length} backer${w.backers().length === 1 ? '' : 's'}</span></div>`;
    return legend + groups.map(d => {
      const ppl = s.npcs.filter(n => n.dept === d && !n.out), vac = (s.vacancies ?? []).filter(v => v.dept === d).length;
      return `<h4>${deptChip(d)} ${d >= 0 ? floorTag(DEPTS[d].floor) : floorTag(EXEC)}${vac ? `<small>${vac} open role${vac > 1 ? 's' : ''}</small>` : ''}</h4><div class="ppl">${ppl.map(n => {
        const open = this.parg === n.id, nf = w.nextFree(n), free = w.reachable(n);
        return `<div class="person ${open ? 'open' : ''}"><button class="prow" data-do="person" data-id="${n.id}" aria-expanded="${open}"><canvas data-n="${n.id}" width="64" height="64"></canvas><div class="pn"><b>${esc(n.first)} ${esc(n.last)}${n === boss ? ' <u>Your boss</u>' : ''}${n.hired === s.day ? ' <u class="new">New</u>' : ''}${n.favor && !n.favor.taken ? ' <u class="fv">Favor</u>' : ''}</b><small>${esc(w.roleName(n))}</small>${this.schedBar(n)}</div><div class="pr">${pips(n.aff)}<small class="${free ? 'free' : 'busy'}">${esc(ACTS[n.act] ?? '')}${!free && nf > 0 ? ` · ${dur(nf)}` : ''}</small></div></button>
        ${open ? `<div class="pdet"><p>${esc(TRAITS[n.trait].name)} · rapport ${Math.floor(n.aff)}/100. ${n.aff >= T.allyAt ? 'Allies help with your desk work once a day.' : n.aff >= T.friendAt ? 'Friends back your promotion, share intel and cover meetings.' : `Reach ${T.friendAt} to make them a backer.`}</p><ol>${n.sched.filter(b => b.k !== 'desk').map(b => `<li class="${s.t >= b.a && s.t < b.b ? 'cur' : ''}"><time>${clock(b.a)}–${clock(Math.min(T.dayMin, b.b))}</time><i class="a-${b.k}"></i>${esc(b.title ?? ACTS[b.k])}<small>${['away', 'gone', 'off'].includes(b.k) ? '' : esc(floorTitle(b.f))}</small></li>`).join('')}</ol><button class="btn small primary" data-do="find" data-id="${n.id}">${icon('target')} Find ${esc(n.first)}</button></div>` : ''}</div>`;
      }).join('')}</div>`;
    }).join('');
  }
  p_office() {
    const w = this.w, ses = this.g.session, crew = ses?.crew, st = ses?.status ?? 'off';
    if (!crew?.ref) return `<p class="empty">You’re working from home. Turn on the shared office when you start a career.</p>`;
    const ref = crew.ref, label = { live: `Live with ${ses.others} other player${ses.others === 1 ? '' : 's'}`, open: 'Connected. Computer coworkers fill in until someone joins.', joining: 'Connecting… computer coworkers meanwhile.', offline: 'Offline. These coworkers are from the satellite office.' }[st] ?? '';
    const rows = ref.rows.filter(r => ref.live.includes(r.id)).sort((a, b) => b.s - a.s);
    const inc = crew.incident;
    return `<p class="netline ${st}"><i></i>${esc(label)}</p>
      <div class="okr"><div><small>Shared goal · Q${ref.quarter}</small><b>${ref.party ? 'Pizza party in progress!' : 'Synergy Drive'}</b><p>Shipping, unblocking coworkers, kudos and incidents all fill it. Hit the goal for a pizza party: +50% work speed for everyone.</p></div><div class="bar big"><b style="width:${pct(ref.party ? 1 : ref.okr / ref.goal)}"></b><span>${ref.party ? 'Done!' : `${ref.okr}/${ref.goal}`}</span></div></div>
      ${inc ? `<div class="alert live">${icon(inc.icon)}<span><b>${esc(inc.name)} on ${esc(floorLabel(inc.f))}</b>${inc.hp}/${inc.need} handled · ${Math.ceil(inc.left)}s left</span><button class="mini" data-do="inc">Go help</button></div>` : ''}
      <h4>Stack ranking <small>casual, and legally not a stack ranking</small></h4>
      <ol class="rank">${rows.map((r, i) => { const me = r.id === crew.me, p = crew.peers.get(r.id); return `<li class="${me ? 'me' : ''}"><em>${i + 1}</em><div><b>${esc(me ? 'You' : crew.nameOf(r.id))}</b><small>${deptChip(r.d)} ${esc(DEPTS[r.d].titles[r.r])}${p ? ` · ${floorTag(p.f)}` : ''}</small>${r.ask >= 0 ? `<small class="ask">${icon('silo')} Needs ${esc(DEPTS[r.ask].name)} data</small>` : ''}</div><strong>${fmt(me ? w.s.score : r.s)}</strong>${me ? '<span></span>' : `<div class="eva">${r.ask >= 0 ? `<button class="mini" data-do="give" data-id="${r.id}">${crew.canGive(r.id) ? 'Unblock' : 'Go help'}</button>` : `<button class="mini ghost" data-do="visit" data-id="${r.id}">Visit</button>`}<button class="mini ghost" data-do="kudos" data-id="${r.id}">Kudos</button></div>`}</li>`; }).join('')}</ol>
      <p class="fine">Backchannel requests left: <b>${crew.credit}</b>. You get one a day and earn another each time you unblock someone. Anyone from the owning department can answer from anywhere; everyone else walks over.</p>
      <h4>Say something</h4><div class="emotes">${C.EMOTES.map((e, i) => `<button class="mini ghost" data-do="emote" data-id="${i}">${esc(e)}</button>`).join('')}</div>`;
  }
  p_help() { return helpHTML(a => `<kbd>${esc(this.key(a))}</kbd>`); }
  p_pause() {
    const w = this.w, g = w.focusGoal();
    return `<div class="pausebox"><p class="remind">${icon('target')} ${esc(g?.text ?? 'Climb the ladder.')}</p>
      <button class="btn primary" data-do="resume" id="resume">Back to work</button>
      <button class="btn" data-do="help">Handbook</button><button class="btn" data-do="settings">Settings</button>
      ${w.s.t >= 240 ? `<button class="btn" data-do="endday">Call it a day</button>` : ''}
      <button class="btn" data-do="quit" id="quit">Save & quit to title</button></div>`;
  }
  p_settings() { return this.g.settingsHTML(); }
}

export function helpHTML(K) {
  const sec = (ic, h, p) => `<section>${icon(ic)}<div><h4>${h}</h4><p>${p}</p></div></section>`;
  return `<div class="help">
  ${sec('up', 'Get promoted', `Fill <b>Impact</b> by shipping projects and <b>Visibility</b> by speaking up in meetings and delivering in person. Make friends to be your <b>Backers</b>. Then ask your boss. Reach the C-suite within ${T.days} working days.`)}
  ${sec('run', 'Getting around', `${K('left')} ${K('right')} walk, ${K('up')} ${K('down')} change floors, ${K('act')} interact, ${K('dash')} power walk, ${K('go')} auto-walk to your goal, ${K('coffee')} drink coffee, ${K('map')} map. Or just click or tap where you want to go. The executive floor needs a Manager badge or an invitation.`)}
  ${sec('doc', 'The docs lie', 'Every project starts at the wiki. Old edits, departed authors and worried comments are red flags. Trust a clean page, doubt a dirty one, or spend time cross-checking. When a page is blank, find the one person who knows, or dig in the Archive.')}
  ${sec('silo', 'Data lives in silos', 'Each department locks its data in a silo. Befriend the steward, trade a favor, call in a Favor, raise a slow ticket, escalate, ask a live coworker, or sneak an export while the steward is at lunch.')}
  ${sec('cal', 'Half your day is meetings', `Be in the room when they start. Pick a stance: speak up for Visibility, network for rapport, nod along for energy, or secretly work. If the organiser looks over, hit ${K('act')}.`)}
  ${sec('cloud', 'Someone will buy a SaaS', 'Vendors in gilets glad-hand their way up the tower. Catch them before they close, or your project is shredded. Sometimes there’s no warning at all. Grab the flying pages to salvage learnings.')}
  ${sec('clock', 'Schedules and timelines', `Everyone keeps a calendar. Check ${K('people')} People before you cross the building. The ${K('time')} Timeline shows reorgs, layoffs and audits days ahead.`)}
  ${sec('heart', 'People come and go', 'Chat, bring coffee and do favors. Friends open silos, share intel, cover meetings and back your promotion. Colleagues get hired and fired; catch leavers on their way out for their notes, and welcome new hires early.')}
  ${sec('shield', 'Keep your job', 'Missed meetings, blown deadlines and getting caught drain job security. Hit zero and you’re on a performance plan.')}
  ${sec('globe', 'Shared office', 'Other players roam the same tower. Unblock each other’s data requests, swap coffee and kudos, fight incidents together and fill the shared goal.')}
  </div>`;
}
