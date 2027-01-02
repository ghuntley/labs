// Controls and readings around the projection.
import { $, el, text, show, fmt, pct, data } from './dom.js';
import { T } from '../core/tuning.js';
import { FAMILIES } from '../core/project.js';
import { DOCTRINES, CRISES, ACTS, STAT_NAMES, reach, fitness, crisisOdds, advised } from '../core/sim.js';
import { OP, DOCTRINE_COST, FORECAST_YEARS, FORECAST_STAKE, forecastBands } from '../core/convocation.js';
import { SECTORS } from '../core/galaxy.js';

export const SERIES_UI = [['found', 'Foundation', 'Share of the Galaxy held by the Foundation'], ['empire', 'Empire', 'Share held by the old Galactic Empire'], ['know', 'Knowledge', 'Average level of science across the Galaxy'],
  ['dev', 'Prosperity', 'Average development across the Galaxy'], ['unrest', 'Unrest', 'Average unrest across the Galaxy'], ['chaos', 'Deviation', 'Drift from the Seldon Plan'], ['other', 'Unforeseen', 'Share seized by an unforeseeable conqueror']];
export const fitClass = (d, y) => { const f = fitness(d, y); return f >= 1.2 ? ['fit2', '▲ timely'] : f < 0.95 ? ['fit0', '▼ untimely'] : ['fit1', '● steady']; };
const oddsColor = p => p >= 0.7 ? '#7fe0b0' : p >= 0.45 ? '#e8c060' : '#ff7a7a';
export const bandText = (lo, hi) => [`Under ${lo}`, `${lo}–${hi - 1}`, `${hi} or more`];

export class RadiantUI {
  constructor(app) {
    this.app = app; this.series = 'found'; this.k = -1; this.hot = -1; this.rev = -1; this.sig = '';
    $('series').replaceChildren(...SERIES_UI.map(([k, n, d]) => el('button', { role: 'radio', 'data-s': k, title: d, 'aria-checked': 'false', onclick: () => { app.sfx('ui'); this.setSeries(k); } }, n)));
    $('radtoggle').onclick = () => { app.sfx('ui'); this.fold(!$('radpanel').classList.contains('shut')); };
    this.slider = el('input', { type: 'range', min: 0, max: 10, value: 0, 'aria-label': 'Year examined', id: 'scrub', oninput: e => this.cursor(+e.target.value) });
    this.read = el('div'); $('readout').append(this.read, this.slider);
    $('radbody').addEventListener('pointerdown', () => { this.pressing = true; });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (this.pressing) setTimeout(() => { this.pressing = false; }, 60); });
  }
  fold(shut) { $('radpanel').classList.toggle('shut', shut); $('radtoggle').setAttribute('aria-expanded', String(!shut)); this.app.layout(); }
  get O() { return this.app.oracle; }
  open({ series, focus, whatIf } = {}) {
    const O = this.O, sim = this.app.sim();
    if (O.stale(sim) || this.app.dirty) { O.project(sim, 1 + (sim.year % 7)); this.app.dirty = false; }
    if (series) this.series = series;
    this.focus = focus || ''; this.hot = -1; this.k = -1; this.rev = -1; this.sig = '';
    if (whatIf) O.compare(whatIf);
    this.app.stage.rad.reveal = 0;
    this.syncTabs(); this.draw(true);
  }
  syncTabs() { for (const b of $('series').children) b.setAttribute('aria-checked', String(b.dataset.s === this.series)); }
  setSeries(k) { this.series = k; this.syncTabs(); this.draw(true); }
  cursor(k) { this.k = k; this.app.stage.rad.setCursor(k); this.readout(); }
  val(v, key = this.series) { return key === 'chaos' ? String(Math.round(v)) : pct(v); }

  update(dt) {
    this.t = (this.t || 0) - dt;
    // Never rebuild buttons under a pressed pointer.
    if (this.O.rev !== this.rev && !this.pressing && (this.t <= 0 || !this.O.busy)) { this.t = 0.8; this.draw(); }
    if (this.pressing) return;
    const S = this.app.session;
    if (S) { const m = S.mine, sig = `${m.fc}|${m.ins >= DOCTRINE_COST}|${m.ins >= FORECAST_STAKE}|${S.sim.doctrine}|${S.sim.pending}|${m.vote}|${S.over}`; if (sig !== this.sig) { this.sig = sig; this.panel(); } }
  }
  draw(force) {
    const O = this.O, R = this.app.stage.rad, P = O.base, sim = this.app.sim();
    this.rev = O.rev;
    if (P) {
      if (force || R.P !== P || R.shownDone !== P.done) { R.G = O.alt; R.set(P, sim.hist, this.series); R.shownDone = P.done; R.setGhost(O.alt); }
      else R.setGhost(O.alt);
      if (this.k < 0 || this.k >= P.n) this.k = this.defaultK(P);
      R.setCursor(this.k);
      this.slider.max = P.n - 1;
    } else { R.clear(R.dyn); R.setGhost(null); R.labels = []; R.P = null; R.setCursor(-1); }
    data($('rad'), 'runs', P ? P.done : 0); data($('rad'), 'final', P?.final ? 1 : 0); data($('rad'), 'series', this.series); data($('rad'), 'alt', O.alt ? 1 : 0);
    this.readout(); this.legend(); this.panel();
  }
  defaultK(P) {
    const at = y => Math.max(0, Math.min(P.n - 1, Math.round((y - P.y0) / P.dy)));
    if (this.focus === 'fall') return at(400);
    if (this.focus === 'empire') return 0;
    if (this.focus === 'future') return at(400);
    if (this.focus === 'crisis') { const c = P.out.crises.find(c => !c.past && c.p > 0.3); if (c) { this.hot = c.ci; return at(c.year); } }
    return at(P.y0 + 200);
  }
  readout() {
    const P = this.O.base; show($('readout'), !!P); if (!P) return;
    const k = Math.max(0, Math.min(P.n - 1, this.k)), B = P.out.bands[this.series], S = SERIES_UI.find(s => s[0] === this.series);
    this.slider.value = k;
    const A = this.O.alt?.out.bands[this.series];
    this.read.replaceChildren(el('div.big', `${P.y0 + k * P.dy} F.E.`), el('div', S[1], ': ', el('b', this.val(B.mid[k]))), el('div', `Likely range ${this.val(B.lo[k])} – ${this.val(B.hi[k])}`),
      A ? el('div', { style: 'color:#ff8ae0' }, `What if: ${this.val(A.mid[Math.min(k, A.mid.length - 1)])}`) : document.createTextNode(''), el('div', { style: 'color:#8a8478;max-width:240px' }, S[2]));
  }
  legend() {
    const items = [el('span', { style: '--c:#fff' }, 'Median'), ...Object.values(FAMILIES).map(([n, c]) => el('span', { style: `--c:${c}` }, n))];
    if (this.series === 'found') items.push(el('span.dash', { style: '--c:#ffc860' }, 'Seldon Plan'));
    if (this.O.alt) items.push(el('span.dash', { style: '--c:#ff5ad0' }, 'What if'));
    $('radlegend').replaceChildren(...items);
  }

  compare(w) { this.app.sfx('swoosh'); this.O.compare(w); this.draw(); }

  panel() {
    const O = this.O, P = O.base, app = this.app, S = app.session, sim = O.from || app.sim();
    const body = $('radbody'), keep = body.scrollTop;
    if (!P) { $('radsum').replaceChildren(el('span.lbl', 'Projecting'), el('b', '…'), el('small', 'Running futures forward')); body.replaceChildren(); return; }
    const o = P.out;
    const yr = v => v > P.y1 + 400 ? 'Never' : `${fmt(v)} F.E.`;
    $('radsum').replaceChildren(el('span.lbl', sim.second ? 'Second Empire proclaimed' : 'Second Empire expected'), el('b', { id: 'median' }, yr(sim.second || o.median)),
      el('small', sim.second ? `${P.done} futures beyond the founding` : `${pct(o.by1000)} by 1000 F.E. · ${P.done}/${P.runs} futures`));
    const kids = [];
    if (!sim.second) {
      kids.push(el('div.fam', Object.entries(o.fam).filter(([, v]) => v > 0).map(([k, v]) => el('i', { style: `--c:${FAMILIES[k][1]};--v:${v}` }))));
      kids.push(el('div.famkey', Object.entries(o.fam).map(([k, v]) => el('span', { style: `--c:${FAMILIES[k][1]}` }, `${FAMILIES[k][0]} ${pct(v)}`))));
    }
    const kv = (k, v) => el('div.kv', el('span', k), el('b', v));
    const reachBox = this.reachBox(sim);
    if (this.focus === 'faith') kids.push(...reachBox);

    // what-if
    kids.push(el('h3', 'What if'));
    const w = O.whatIf;
    kids.push(el('div.chips', { id: 'whatifs' }, DOCTRINES.map((d, i) => i === sim.doctrine ? null : el('button', { 'data-d': i, 'aria-pressed': String(w?.doctrine === i), title: d.desc, onclick: () => this.compare(w?.doctrine === i ? null : { doctrine: i }) }, d.name, ' ', el('span.' + fitClass(i, sim.year)[0], fitClass(i, sim.year)[1][0])))));
    if (w) kids.push(this.delta(w, P, sim));
    else kids.push(el('p.note', `Now guided by ${DOCTRINES[sim.doctrine].name}. Compare another course for the next ${T.projPlanYears} years, or pick a crisis below.`));

    // forecast
    if (S && !S.over) {
      const m = S.mine; kids.push(el('h3', 'Seal a forecast'));
      if (m.fc) kids.push(el('p.note', { id: 'sealed' }, `Sealed: ${bandText(m.fc[3], m.fc[4])[m.fc[0]]} new sectors by ${m.fc[1]} F.E. So far ${S.sim.f[1].n - m.fc[2]}.`));
      else {
        const n = S.sim.f[1].n, [lo, hi] = forecastBands(n), k = Math.min(P.n - 1, Math.round((S.sim.year + FORECAST_YEARS - P.y0) / P.dy));
        const odds = [0, 0, 0]; for (const p of P.paths) { const d = Math.round(p.f.found[k] * 180) - n; odds[d < lo ? 0 : d < hi ? 1 : 2]++; }
        kids.push(el('p.note', `How many sectors will the Foundation gain in ${FORECAST_YEARS} years? Stake ${FORECAST_STAKE} Insight to win 35.`));
        kids.push(el('div.chips', { id: 'forecasts' }, bandText(lo, hi).map((t, i) => el('button', { 'aria-disabled': String(m.ins < FORECAST_STAKE), onclick: e => { if (app.command([OP.FORECAST, i, 0], e.currentTarget)) app.sfx('good'); } }, `${t} · ${pct(odds[i] / P.paths.length)}`))));
      }
    }

    // crises
    kids.push(el('h3', 'Seldon Crises'));
    const list = el('div.clist');
    for (const c of o.crises) {
      if (!c.past && c.p === 0) continue;
      if (c.past?.skip) continue;
      const win = c.past ? (c.past.ok ? '✓ won' : '✕ lost') : `${pct(c.win)}`;
      list.append(el('button' + (c.past ? '.past' : ''), { style: `--c:${c.past ? (c.past.ok ? '#7fe0b0' : '#ff7a7a') : oddsColor(c.win)}`, 'aria-pressed': String(this.hot === c.ci), 'data-c': c.ci, onclick: () => this.pickCrisis(c) },
        el('span', c.past ? c.past.y : c.year), c.name, el('em', win)));
      if (this.hot === c.ci && !c.past) {
        const C = CRISES[c.ci], live = sim.pending === c.ci;
        list.append(el('div', { style: 'padding:4px 6px 8px' }, el('p.note', C.text), el('div.chips', C.opts.map((op, i) => {
          const on = w && (w.crisis === i && live || w.plan?.ci === c.ci && w.plan.o === i);
          return el('button', { 'aria-pressed': String(!!on), title: `Relies on ${STAT_NAMES[op[1]]}`, onclick: () => this.compare(on ? null : live ? { crisis: i } : { plan: { ci: c.ci, o: i } }) }, op[0], live ? ` · ${pct(crisisOdds(sim, c.ci, i))}` : '');
        }))));
      }
    }
    kids.push(list);

    kids.push(el('h3', 'Readings'));
    if (!sim.second) kids.push(kv('Likely window', `${fmt(o.early)} – ${o.late > P.y1 + 400 ? 'beyond' : fmt(o.late)}`), kv(`By ${P.y1} F.E.`, pct(o.byH)));
    kids.push(kv('Sack of Trantor', sim.sack ? `Fell ${sim.sack} F.E.` : o.sack ? `${pct(o.sack)} · c. ${o.sackYear}` : '0%'));
    if (sim.crisis <= 4) kids.push(kv('An unforeseeable mind', sim.outsider > 0 ? 'Has risen' : pct(o.outsider)));
    kids.push(kv('Deepest loss of knowledge', pct(o.dark)), kv('Advised doctrine', DOCTRINES[advised(sim)].name));
    if (this.focus !== 'faith') kids.push(...reachBox);
    if (S) kids.push(el('div.row', { style: 'margin-top:14px' }, el('button', { id: 'reproject', onclick: () => { app.sfx('radiant'); O.project(app.sim(), 1 + (app.sim().year % 7)); app.stage.rad.reveal = 0; this.k = -1; this.draw(true); } }, 'Project again'),
      el('button', { id: 'holdmap', onclick: () => app.showHold() }, 'Show on map')));
    body.replaceChildren(...kids); body.scrollTop = keep;
  }
  pickCrisis(c) {
    const P = this.O.base; this.app.sfx('select');
    this.hot = this.hot === c.ci ? -1 : c.ci;
    if (!c.past) this.cursor(Math.max(0, Math.min(P.n - 1, Math.round((c.year - P.y0) / P.dy))));
    this.panel();
  }
  delta(w, P, sim) {
    const A = this.O.alt, S = this.app.session, app = this.app;
    const name = w.doctrine !== undefined ? `${DOCTRINES[w.doctrine].name} doctrine` : w.act !== undefined ? `${ACTS[w.act].name}: ${SECTORS[w.at].name}` : w.crisis !== undefined ? CRISES[sim.pending]?.opts[w.crisis][0] : `${CRISES[w.plan.ci].opts[w.plan.o][0]} at ${CRISES[w.plan.ci].name}`;
    const box = el('div.delta', { id: 'delta' }, el('div.lbl', { style: 'color:#ff8ae0' }, name));
    if (!A) { box.append(el('p', 'Computing…')); return box; }
    const k = Math.min(P.n - 1, Math.round(T.projPlanYears / P.dy));
    // compare like with like while the alternative is still filling in
    const m = Math.min(A.done, P.done), mean = (Q, key) => { let s = 0; for (let i = 0; i < m; i++) s += Q.paths[i].f[key][k]; return s / m; };
    const end = Q => { let s = 0; for (let i = 0; i < m; i++) s += Q.paths[i].second || Q.y1 + 400; return s / m; };
    const dg = (mean(A, 'found') - mean(P, 'found')) * 180, dc = mean(A, 'chaos') - mean(P, 'chaos'), raw = end(A) - end(P), dy = Math.abs(raw) < 10 ? 0 : Math.round(raw / 5) * 5;
    const line = (good, t) => el('div.' + good, t);
    box.append(line(dg > 0.3 ? 'up' : dg < -0.3 ? 'down' : 'flat', `${dg > 0.3 ? '▲ +' : dg < -0.3 ? '▼ −' : '● '}${Math.abs(dg).toFixed(1)} sectors in ${T.projPlanYears} years`),
      line(dc < -0.5 ? 'up' : dc > 0.5 ? 'down' : 'flat', `${dc < -0.5 ? '▼ −' : dc > 0.5 ? '▲ +' : '● '}${Math.abs(dc).toFixed(1)} deviation`));
    if (!sim.second) box.append(line(dy < 0 ? 'up' : dy > 0 ? 'down' : 'flat', dy === 0 ? '● Second Empire unchanged' : `${dy < 0 ? '▲' : '▼'} Second Empire ${Math.abs(dy)} years ${dy < 0 ? 'sooner' : 'later'}`));
    let cmd = null, label = '';
    if (S && !S.over) {
      if (w.doctrine !== undefined) { cmd = [OP.DOCTRINE, w.doctrine, 0]; label = `Adopt · ${DOCTRINE_COST}`; }
      if (w.act !== undefined) { cmd = [OP.ACT, w.act, w.at]; label = `Enact · ${ACTS[w.act].cost}`; }
      if (w.crisis !== undefined && S.sim.pending === sim.pending) { cmd = [OP.VOTE, sim.pending, w.crisis]; label = 'Choose this'; }
    }
    box.append(el('div.row', cmd && el('button.primary', { id: 'enact', 'aria-disabled': String(!!S.check(cmd)), onclick: e => { if (app.command(cmd, e.currentTarget)) { app.dirty = true; setTimeout(() => { if (app.view === 'radiant') this.open(); }, S.live ? 700 : 0); } } }, label),
      el('button', { onclick: () => this.compare(null) }, 'Clear')));
    return box;
  }
  reachBox(sim) {
    const cv = el('canvas', { id: 'reach', width: 640, height: 260 }), c = cv.getContext('2d');
    const K = [['faith', 'Faith', '#e8c060'], ['trade', 'Commerce', '#7fe0b0'], ['arms', 'Arms', '#ff7a7a'], ['sci', 'Science', '#6fdcff']];
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 2; c.strokeRect(1, 1, 638, 258);
    const front = 0.08 + sim.f[1].n / 180;
    c.fillStyle = 'rgba(111,220,255,.1)'; c.fillRect(0, 0, Math.min(1, front / 0.8) * 640, 260);
    for (const [k, , col] of K) {
      c.strokeStyle = col; c.lineWidth = 4; c.beginPath();
      for (let i = 0; i <= 64; i++) { const v = reach(sim, i / 64 * 0.8)[k]; c.lineTo(i * 10, 250 - Math.min(1, v) * 230); }
      c.stroke();
    }
    return [el('h3', 'Reach of each instrument'), cv, el('div.famkey', K.map(([, n, col]) => el('span', { style: `--c:${col}` }, n))), el('p.note', 'Strength from Terminus (left) to the far side of the Galaxy. The shaded span is already held.')];
  }
}
