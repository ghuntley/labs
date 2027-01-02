// The Convocation's instruments over the map.
import { $, el, text, show, bar, fmt, pct, stat, retrigger, data } from './dom.js';
import { T } from '../core/tuning.js';
import { SECTORS, N_SECTORS as N, region } from '../core/galaxy.js';
import { STATS, STAT_NAMES, DOCTRINES, ACTS, CRISES, instrument, crisisOdds, canAct, advised } from '../core/sim.js';
import { OP, DOCTRINE_COST } from '../core/convocation.js';
import { fitClass } from './radiant-ui.js';

export const ACT_COL = ['#8fd8ff', '#7fe0b0', '#e8c060', '#c890ff', '#ff8a6a'];
const STAT_COL = { tech: '#6fdcff', faith: '#e8c060', trade: '#7fe0b0', arms: '#ff7a7a', unity: '#c8b8ff', wealth: '#f0d890', chaos: '#ff4a6a' };
export const EV_COL = { join: '#6fdcff', war: '#ff7a7a', revolt: '#e8a060', fall: '#ff4a6a', crisis: '#ff6b6b', 'crisis-won': '#7fe0b0', 'crisis-lost': '#ff6b6b', trade: '#7fe0b0', second: '#ffd870', act: '#8fd8ff', peer: '#7fe0b0', echo: '#7fe0b0' };
export const MODES = [['political', 'Realms'], ['influence', 'Influence'], ['tech', 'Science'], ['unrest', 'Unrest'], ['wealth', 'Wealth'], ['hold', 'Forecast']];
const SPEEDS = [['II', 'Pause'], ['▶', 'Slow'], ['▶▶', 'Steady'], ['▶▶▶', 'Fast'], ['»', 'Fastest']];

export class Hud {
  constructor(app) {
    this.app = app; this.feed = []; this.armed = -1; this.t = 0;
    $('speeds').replaceChildren(...SPEEDS.map(([g, n], i) => el('button', { 'data-sp': i, 'aria-label': n, title: `${n}${i ? ` · ${T.yearsPerSec[i]} years a second` : ''}`, 'aria-pressed': 'false', onclick: e => app.command([OP.SPEED, i, 0], e.currentTarget) && app.sfx('tick', 1) }, g)));
    this.stats = {}; for (const k of [...STATS, 'chaos']) { this.stats[k] = stat(STAT_NAMES[k], STAT_COL[k]); $('stats').append(this.stats[k].row); }
    this.docs = DOCTRINES.map((d, i) => { const b = el('button', { 'data-d': i, 'aria-pressed': 'false', onclick: () => this.doctrine(i), onpointerenter: () => this.describe(i), onfocus: () => this.describe(i) }, d.name, el('i')); $('doctrines').append(b); return b; });
    $('doctrines').addEventListener('pointerleave', () => { if (this.armed < 0) this.describe(-1); });
    $('realmhead').onclick = () => { app.sfx('ui'); $('realmhead').setAttribute('aria-expanded', String($('realmhead').getAttribute('aria-expanded') !== 'true')); };
    this.outlook = el('button', { id: 'outlookb', onclick: () => app.setView('radiant') }); $('outlook').append(this.outlook);

    $('modes').replaceChildren(...MODES.map(([k, n]) => el('button', { role: 'radio', 'data-m': k, 'aria-checked': 'false', onclick: () => { app.sfx('ui'); app.setMode(k); } }, n)));
    this.sb = { infl: stat('Influence', '#6fdcff'), tech: stat('Science', '#c8b8ff'), dev: stat('Wealth', '#f0d890'), unrest: stat('Unrest', '#ff7a7a'), fort: stat('Defence', '#e8c060') };
    $('sbars').append(...Object.values(this.sb).map(s => s.row));
    this.acts = ACTS.map((a, i) => { const b = el('button', { 'data-a': i, style: `--c:${ACT_COL[i]}`, onclick: () => app.act(i, b), onpointerenter: () => this.actInfo(i), onfocus: () => this.actInfo(i) }, el('span', a.name), el('em', a.cost)); $('acts').append(b); return b; });
  }
  reset() { $('feed').replaceChildren(); this.feed = []; this.armed = -1; this.cr = -1; this.seatSig = ''; this.lastIns = -1; this.describe(-1); show('crisis', false); show('crshow', false); show('ending', false); document.body.classList.remove('deciding'); this.hidden = false; this.t = 0; }

  describe(i) {
    const S = this.app.session; if (!S) return;
    const d = i < 0 ? S.sim.doctrine : i, D = DOCTRINES[d];
    text('docdesc', this.armed === d ? `Press again to adopt ${D.name} for ${DOCTRINE_COST} Insight. ${D.desc}` : D.desc);
  }
  doctrine(i) {
    const S = this.app.session; if (!S) return;
    if (i === S.sim.doctrine) { this.armed = -1; this.describe(i); this.app.sfx('ui'); return this.refresh(); }
    if (this.armed !== i) { this.armed = i; this.app.sfx('ui'); this.describe(i); return this.refresh(); }
    this.armed = -1; this.app.command([OP.DOCTRINE, i, 0], this.docs[i]); this.describe(-1); this.refresh();
  }
  actInfo(i) {
    const sim = this.app.sim(), sel = this.app.sel; if (!sim || sel < 0) return;
    if (this.app.chron) return text('actdesc', ACTS[i].desc);
    text('actdesc', canAct(sim, i, sel) || ACTS[i].desc);
  }

  sector() {
    const app = this.app, i = app.sel, sim = app.sim();
    show('sector', i >= 0); document.body.classList.toggle('picked', i >= 0);
    if (i < 0) return;
    const w = SECTORS[i], f = sim.f[sim.own[i]], task = app.chron?.task;
    text('sname', w.name); text('sowner', `${f.name} · ${region(w)}${sim.embargo[f.i] > sim.year ? ' · Embargoed' : ''}`); $('sowner').style.color = f.color;
    text('sblurb', w.blurb);
    this.sb.infl.set(sim.own[i] === 1 ? 1 : sim.infl[i]); this.sb.tech.set(sim.tech[i]); this.sb.dev.set(sim.dev[i]); this.sb.unrest.set(sim.unrest[i]); this.sb.fort.set(sim.fort[i]);
    const acting = !app.chron || (task?.kind === 'act' && !task.done);
    show('acts', acting); show('actdesc', acting);
    if (acting) this.acts.forEach((b, a) => {
      const why = app.chron ? '' : app.session.check([OP.ACT, a, i]);
      if (b.getAttribute('aria-disabled') !== String(!!why)) b.setAttribute('aria-disabled', String(!!why));
      b.classList.toggle('want', !!app.chron && task.act === a && task.ids[0] === i);
      text(b.lastChild, app.chron ? '' : ACTS[a].cost);
    });
    if (this.selShown !== i) { this.selShown = i; text('actdesc', app.chron ? 'Choose the intervention this moment calls for.' : 'Choose an intervention. Costs are paid in Insight.'); }
    show('whatif', !app.chron); show('pingb', !app.chron && !!app.session?.live); show('visit', !app.chron);
    data($('sector'), 'i', i);
  }

  push(y, t, type, at = -1) {
    const li = el('li', { style: `--c:${EV_COL[type] || '#888'}`, onclick: () => { if (at >= 0) this.app.select(at, true); } }, el('time', y), t);
    $('feed').append(li); this.feed.push({ li, age: 0, keep: type === 'echo' });
    while (this.feed.length > T.feedMax) { const i = this.feed.findIndex(f => !f.keep || f.age > T.feedFadeSec); this.feed.splice(Math.max(0, i), 1)[0].li.remove(); }
  }

  update(dt) {
    for (const f of this.feed) { f.age += dt; if (f.age > T.feedFadeSec && !f.old) { f.old = true; f.li.classList.add('old'); } }
    while (this.feed.length && this.feed[0].age > T.feedFadeSec * 3) this.feed.shift().li.remove();
    const S = this.app.session; if (!S) return;
    const y = Math.floor(S.shown);
    if (y !== this.y) { this.y = y; $('year').replaceChildren(String(y), el('small', 'F.E.')); }
    this.t -= dt; if (this.t <= 0) { this.t = 0.2; this.refresh(); }
  }
  refresh() {
    const app = this.app, S = app.session; if (!S) return;
    const s = S.sim, m = S.mine, h = $('hud');
    text('era', s.second ? 'The Second Empire' : s.year < 50 ? 'Exile on Terminus' : s.f[0].n > 90 ? 'The Empire wanes' : s.f[0].n > 0 ? 'The long interregnum' : 'After the Empire');
    [...$('speeds').children].forEach((b, i) => { const on = String(S.free ? S.speed === i : i === 2); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    $('speeds').classList.toggle('locked', !S.free);
    if (m.ins !== this.lastIns) { if (m.ins > this.lastIns + 3 && this.lastIns >= 0) retrigger($('insv'), 'bump'); this.lastIns = m.ins; text('insv', m.ins); bar($('insbar'), m.ins / T.insightMax); bar($('inslag'), m.ins / T.insightMax); }
    text('realmshare', pct(s.f[1].n / N) === '1%' && s.f[1].n === 1 ? '1 world' : pct(s.f[1].n / N)); text('realminst', instrument(s));
    for (const k in this.stats) this.stats[k].set(s.g[k] / 100);
    this.docs.forEach((b, i) => { const [c, t] = fitClass(i, s.year); b.setAttribute('aria-pressed', String(i === s.doctrine)); b.classList.toggle('armed', i === this.armed); if (b.lastChild.className !== c) { b.lastChild.className = c; b.lastChild.textContent = t; } });
    const P = app.oracle.base, next = CRISES[s.crisis];
    const adv = advised(s);
    const line = (P?.out && !s.second ? `Second Empire c. <b>${fmt(P.out.median)} F.E.</b> · ${pct(P.out.by1000)} by 1000` : s.second ? `Proclaimed in <b>${s.second} F.E.</b>` : 'Open the projection') +
      (next && !s.second ? `<br><span class="note">Next crisis: ${next.name}, c. ${next.year}</span>` : '') + (adv !== s.doctrine && !s.second ? `<br><span class="note">The age favours ${DOCTRINES[adv].name}.</span>` : '');
    if (line !== this.line) { this.line = line; this.outlook.innerHTML = line; }

    const seats = S.seats.filter(p => !p.away || p.me).sort((a, b) => b.pts - a.pts);
    const sig = seats.map(p => p.id + p.name + p.pts).join() + S.concord;
    if (sig !== this.seatSig) { this.seatSig = sig; $('seatlist').replaceChildren(...seats.map(p => el('li' + (p.me ? '.me' : p.ai ? '' : '.human'), el('span', (p.me ? '◆ ' : p.ai ? '○ ' : '● ') + p.name), el('span', fmt(p.pts))))); text('concord', S.concord ? `${S.concord} concord` : ''); }
    show('undo', !!S.undoable); if (S.undoable) text('undo', `Undo ${S.undoable.label}`);
    this.sector(); this.crisis();
    data(h, 'year', s.year); data(h, 'ins', m.ins); data(h, 'found', s.f[1].n); data(h, 'seats', seats.length); data(h, 'humans', seats.filter(p => !p.ai).length);
    data(h, 'crisis', s.pending); data(h, 'speed', S.speed); data(h, 'over', S.over ? 1 : 0); data(h, 'doc', s.doctrine); data(h, 'score', m.pts); data(h, 'sel', app.sel); data(h, 'live', S.live ? 1 : 0);
  }

  crisis() {
    const app = this.app, S = app.session, s = S.sim, ci = S.over ? -1 : s.pending;
    if (ci !== this.cr) {
      this.cr = ci; this.hidden = false;
      if (ci >= 0) {
        const C = CRISES[ci]; text('crname', C.name); text('crtext', C.text);
        $('cropts').replaceChildren(...C.opts.map((o, i) => el('button', { 'data-o': i, 'aria-pressed': 'false', onclick: e => { app.command([OP.VOTE, ci, i], e.currentTarget); this.crisis(); } }, el('span', o[0]), el('strong'), el('small'))));
      }
    }
    const vis = ci >= 0 && !this.hidden && app.view !== 'radiant';
    if ($('crisis').hidden === vis) app.lay.due = true;
    show('crisis', vis); show('crshow', ci >= 0 && !vis);
    document.body.classList.toggle('deciding', vis || !$('ending').hidden);
    if (ci < 0) return;
    const C = CRISES[ci], v = S.votes, m = S.mine;
    [...$('cropts').children].forEach((b, i) => {
      const p = crisisOdds(s, ci, i); text(b.children[1], pct(p)); b.style.setProperty('--c', p >= 0.7 ? '#7fe0b0' : p >= 0.45 ? '#e8c060' : '#ff7a7a');
      text(b.children[2], `Relies on ${STAT_NAMES[C.opts[i][1]]} (${Math.round(s.g[C.opts[i][1]])})${v[i] ? ` · ${v[i]} vote${v[i] === 1 ? '' : 's'}` : ''}`);
      b.setAttribute('aria-pressed', String(m.vote === i));
    });
    const left = Math.max(0, s.waitYears - s.pendingT); bar($('crbar'), left / s.waitYears);
    text('crleft', m.vote >= 0 ? 'Waiting for the others…' : `History decides in ${left} years`);
  }
}
