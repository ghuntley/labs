// Markup for every dialog. State lives on the app; clicks come back through data-act.
import { T } from './tuning.js';
import * as D from './data.js';
import { EVENTS, LABELS, RIVALS, rankFor } from './content.js';
import { comboFit, idealFocus, memberName, yearOf, dateOf, eraOf } from './sim.js';
import { icon, esc, num, money, sc, scoreCol, CERTS, btn, pickB, face, cover, titleOf, genreOf } from './ui.js';

const { GENRES, THEMES, AREAS, STAGES, FORMATS, SIZES, STUDIOS, ROLES, TRAITS, RESEARCH, STATS, ERAS, ACT_NAMES, FIT_NAMES } = D;
const FIT_MARK = ['✕✕', '✕', '•', '♥', '★'];
export const fitTag = f => (f < 0 ? '<em class="fit fitx" title="Unknown combination">?</em>' : `<em class="fit fit${f}">${FIT_MARK[f]} ${FIT_NAMES[f]}</em>`);
const IMP = ['', 'Minor', 'Useful', 'Vital'], IMP_MARK = ['', '▼', '●', '▲'];
export const impTag = v => (v ? `<span class="imp imp${v}">${IMP_MARK[v]} ${IMP[v]}</span>` : '<span class="imp imp0">? Unknown</span>');
const STAT_COL = ['#ff5fa2', '#35c6e8', '#3fbf6f', '#ffb02e'];
const SIZENOTE = ['Quick', 'Bigger sales', 'The big statement'];

// ------------------------------------------------------------ new career
export function setupPanel(app) {
  const d = app.draftNew;
  return { title: 'Who’s making noise?', cls: 'w2', body: `<div class="setup">
    <div class="stagebox"><canvas id="setupCv" width="440" height="540"></canvas>${btn('rollLook', icon('dice') + 'New look', { id: 'b-look', cls: 'sm' })}</div>
    <div class="items" style="gap:16px">
      <div><div class="lbl">Stage name</div><div class="nameRow"><output id="setupName">${esc(ACT_NAMES[d.act])}</output>${btn('rollName', icon('dice'), { id: 'b-rollName', title: 'Another name' })}</div></div>
      <div><div class="lbl">Your instrument</div><div class="grid">${ROLES.map((r, i) => pickB('role', i, d.role === i, `<span class="tx">${r.name}<small>${STATS[r.lean.indexOf(Math.max(...r.lean))]} focus</small></span>`)).join('')}</div></div>
      <p class="muted">It’s January 1966. You have ${money(T.startCash)}, a second-hand amp and a bedroom with questionable acoustics. Sixty years of music history are waiting.</p>
    </div></div>`, foot: btn('close', 'Back', { cls: 'ghost' }) + btn('begin', icon('play') + 'Start in 1966', { cls: 'primary big', id: 'b-begin' }) };
}

// ------------------------------------------------------------ new release
export function composePanel(app) {
  const g = app.game, s = g.s, d = app.draft, L = app.link;
  const fest = L?.fest?.st === 0 ? L.fest.th : [];
  const cost = g.costOf(d), fit = d.g >= 0 && d.t >= 0 ? (g.knowsFit(d.g, d.t) ? comboFit(d.g, d.t, d.g2) : -1) : -1;
  const genres = s.genres.map(i => {
    const G = GENRES[i], taste = G.taste[g.era];
    const flag = s.deal?.g === i ? '<span class="flag d">DEAL</span>' : g.activeTrend === i ? '<span class="flag">HOT</span>' : '';
    return pickB('dGenre', i, d.g === i, `${flag}<i class="sw" style="background:${G.color}"></i><span class="tx">${G.name}<small>${taste > 0 ? '▲'.repeat(taste) + ' popular' : taste < 0 ? '▼'.repeat(-taste) + ' niche' : 'steady'}</small></span>`, { id: 'g-' + i, title: G.blurb });
  }).join('');
  const themes = [...s.themes].sort((a, b) => (fest.includes(b) - fest.includes(a)) || 0).map(i => {
    const th = THEMES[i], f = g.knowsFit(d.g, i) ? comboFit(d.g, i, d.g2) : -1;
    return pickB('dTheme', i, d.t === i, `${fest.includes(i) ? '<span class="flag f">FEST</span>' : ''}${icon(th.icon)}<span class="tx">${th.name}<small>${f < 0 ? D.MOODS[th.mood] : fitTag(f)}</small></span>`, { id: 't-' + i });
  }).join('');
  const fmts = g.formats().map(f => {
    const lic = g.licence(f.i), [a, peak, fade] = f.life, y = g.year;
    const phase = f.i === D.OWN_FORMAT ? 'Yours' : y < peak ? 'Rising' : y <= fade ? 'At its peak' : 'Fading';
    return pickB('dFmt', f.i, d.f === f.i, `<span class="tx">${f.name}<small>${phase} · reach ${Math.round(f.reach * (0.5 + 0.5 * f.str) * 100)}% · pay ${Math.round(f.pay * 100)}%${lic ? ` · +${money(lic)} licence` : ''}</small></span>`, { title: f.blurb, id: 'f-' + f.i });
  }).join('');
  const sizes = SIZES.map((z, i) => { if (i && !g.has(i === 1 ? 'ep' : 'album')) return ''; const ok = g.sizeOk(i); return pickB('dSize', i, d.size === i, `<span class="tx">${z.name}<small>${ok.ok ? SIZENOTE[i] : ok.why}</small></span>`, { off: !ok.ok, id: 'z-' + i }); }).join('');
  const gear = s.tech.filter(i => RESEARCH[i].kind === 'gear');
  const expect = Math.min(6, g.years / 9);
  let extra = '';
  if (gear.length) extra += `<div><div class="lbl"><span>Studio gear · boosts quality and colours the sound</span><span>${d.gear.length} on${expect >= 1 ? ` · critics expect ${Math.round(expect)}` : ''}</span></div><div class="grid">${gear.map(i => pickB('dGear', i, d.gear.includes(i), `<span class="tx">${RESEARCH[i].name}<small>${AREAS[RESEARCH[i].area].name} · ${money(g.gearCost(i, d.size))}</small></span>`, { title: RESEARCH[i].desc })).join('')}</div></div>`;
  if (g.has('target')) extra += `<div><div class="lbl">Audience</div><div class="seg">${D.AUDIENCES.map((a, i) => pickB('dAud', i, d.aud === i, `<span class="tx">${a.name}<small>${a.desc}</small></span>`)).join('')}</div></div>`;
  if (g.has('fusion')) extra += `<div><div class="lbl">Genre fusion</div><div class="seg">${pickB('dFuse', -1, d.g2 < 0, '<span class="tx">None</span>')}${s.genres.filter(i => i !== d.g).map(i => pickB('dFuse', i, d.g2 === i, `<i class="sw" style="background:${GENRES[i].color};min-height:18px"></i><span class="tx">${GENRES[i].name}</span>`)).join('')}</div></div>`;
  const seqs = g.sequelable();
  if (seqs.length) extra += `<div><div class="lbl">Follow up a hit</div><div class="seg">${pickB('dSeq', 0, !d.seq, '<span class="tx">Original</span>')}${seqs.slice(-4).map(x => pickB('dSeq', x.id, d.seq === x.id, `<span class="tx">${esc(titleOf(x))} II<small>${sc(x.score)} original</small></span>`)).join('')}</div></div>`;
  if (g.has('legend') && d.size === 2) extra += `<div class="seg">${pickB('dEpic', 1, d.epic, `<span class="tx">${icon('star')} Make it a Rock Opera<small>Double cost, more than double the sales, higher expectations</small></span>`)}</div>`;
  const guests = L ? L.others.filter(a => a.o) : [];
  const collab = guests.length ? `<div><div class="lbl"><span>Guest feature · optional boost</span>${L.featCool > 0 ? '<span>Next guest available soon</span>' : ''}</div><div class="grid">${guests.map(a => pickB('dFeat', a.id, d.feat?.id === a.id, `<img src="${face(a.l, a.e)}" alt="" width="32" height="32" style="border-radius:50%"><span class="tx">${esc(ACT_NAMES[a.a])}<small>${a.bot ? 'Scene regular' : '● Live player'}</small></span>`, { off: L.featCool > 0, cls: 'guest' })).join('')}</div></div>` : '';

  const pv = { g: d.g, g2: d.g2, t: d.t, seed: d.seed, n: d.n, era: g.era, isSeq: d.seq ? 1 : 0 };
  const rep = !d.seq && s.songs.slice(-T.staleWindow).some(x => x.g === d.g && x.t === d.t);
  const short = s.cash < cost, broke = short && s.cash - cost < T.debtLimit[s.tier] * 0.5;
  const listening = app.listeningKey === 'draft';
  return { title: 'New release', cls: 'w3', body: `<div class="cols"><div>
      <div><div class="lbl"><span>Genre</span><span class="opt2">${esc(GENRES[d.g].blurb)}</span></div><div class="grid">${genres}</div></div>
      <div><div class="lbl"><span>Theme</span><span class="opt2">${fest.length ? 'FEST themes help the co-op festival' : 'Find the combinations critics love'}</span></div><div class="grid">${themes}</div></div>
      ${collab}
      <div><div class="lbl">Format</div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(190px,1fr))">${fmts}</div></div>
      ${sizes.includes('z-1') || sizes.includes('z-2') ? `<div><div class="lbl">Size</div><div class="seg">${sizes}</div></div>` : ''}
      ${extra}
    </div><div class="preview">
      <div class="sleeve"><img src="${cover(pv, 320, true, ACT_NAMES[s.act])}" alt="Cover art"></div>
      <div class="nameRow"><h3 style="flex:1">${esc(titleOf(pv))}</h3>${d.seq ? '' : btn('dTitle', icon('dice'), { cls: 'sm', title: 'Another title', id: 'b-title' })}</div>
      ${btn('dListen', icon(listening ? 'stop' : 'play') + (listening ? 'Stop demo' : 'Hear a demo'), { cls: 'sm', id: 'b-demo' })}
      <ul class="facts">
        <li><span>Combo</span>${fitTag(fit)}</li>
        <li><span>Sound</span><b>${genreOf(d)} · ${D.MOODS[THEMES[d.t].mood]}</b></li>
        <li><span>Release</span><b>${d.epic ? 'Rock Opera' : SIZES[d.size].name} on ${FORMATS[d.f].name}</b></li>
        ${g.activeTrend === d.g || g.activeTrend === d.g2 ? '<li class="g"><span>Trending</span><b>+25% sales</b></li>' : ''}
        ${s.hype >= 1 ? `<li class="g"><span>Hype</span><b>+${Math.round(s.hype * T.hypeSales * 100)}% sales</b></li>` : ''}
        ${s.deal ? `<li class="${s.deal.g === d.g || s.deal.g === d.g2 ? 'g' : 'r'}"><span>Deal</span><b>${GENRES[s.deal.g].name}, ${sc(s.deal.min)}+</b></li>` : ''}
        ${rep ? '<li class="r"><span>Used recently</span><b>Critics groan</b></li>' : ''}
      </ul>
    </div></div>`,
    foot: `<div class="sum ${short ? 'short' : ''}"><b id="cost">${money(cost)} <span class="sumFit">${fitTag(fit)}</span></b><small>${broke ? 'Not enough cash. Play a gig.' : short ? 'This dips into your overdraft' : `${FORMATS[d.f].name} · you have ${money(s.cash)}`}</small></div>${btn('record', icon('mic') + 'Start writing', { cls: 'primary big', id: 'b-record', off: broke })}` };
}

// ------------------------------------------------------------ stage focus
export function stagePanel(app) {
  const g = app.game, j = g.s.job, st = STAGES[j.stage], ideal = idealFocus(j.g, j.g2);
  const known = st.areas.some(a => g.knowsArea(j.g, a));
  const tot = st.areas.reduce((a, i) => a + j.sl[i], 0) || 1, soul = st.areas.reduce((a, i) => a + AREAS[i].soul * j.sl[i], 0) / tot;
  return { title: `${j.stage + 1}/3 · ${st.name}`, sub: `${esc(titleOf({ ...j, isSeq: j.seq }))} · ${genreOf(j)} about ${THEMES[j.t].name.toLowerCase()}`, side: true, noClose: true,
    body: `<p class="muted">${known ? `Lean into what ${GENRES[j.g].name} fans care about.` : `Where should the band put its effort? Each genre has its own priorities. You’ll learn them as you release.`}</p>
    <div class="faders">${st.areas.map(a => { const A = AREAS[a], v = j.sl[a]; return `<div class="fader"><header><i class="si ${A.soul > 0.5 ? 'soul' : 'craft'}" style="width:26px;height:26px">${icon(A.soul > 0.5 ? 'heart' : 'gear')}</i><b><label for="sl-${a}">${A.name}</label></b>${impTag(g.knowsArea(j.g, a) ? Math.round(ideal[a]) : 0)}<output id="so-${a}">${Math.round(v / tot * 100)}%</output></header><p>${A.hint}</p>
      <input type="range" id="sl-${a}" data-sl="${a}" min="0" max="10" step="1" value="${v}" style="--p:${v * 10}%;--c:${A.soul > 0.5 ? '#ff5fa2' : '#35c6e8'}"></div>`; }).join('')}</div>
    <div><div class="lbl"><span>♥ Soul</span><span>◆ Craft</span></div><div class="mixbar"><i id="mixA" style="width:${soul * 100}%"></i><i style="flex:1"></i></div></div>`,
    foot: (j.stage === 0 ? btn('scrapAsk', 'Scrap', { cls: 'ghost sm' }) : '') + (known ? btn('autoSl', 'Use notes', { cls: 'sm', id: 'b-auto' }) : '') + `<span style="flex:1"></span>` + btn('goStage', icon(j.stage === 1 ? 'mic' : 'play') + ['Start writing', 'Hit record', 'Start mixing'][j.stage], { cls: 'primary', id: 'b-go', key: 'Enter' }) };
}

// ------------------------------------------------------------ reviews
export function reviewPanel(app) {
  const R = app.review, g = app.game, x = R.song, ev = R.ev, avg = x.score / 10;
  const col = scoreCol(avg);
  const head = `<div class="relHead"><img src="${cover(x, 300, true, ACT_NAMES[g.s.act])}" alt="Cover art"><div><h2 id="cardTitle">${esc(titleOf(x))}</h2>
    <div class="chips"><span class="chip" style="background:${GENRES[x.g].color};color:#1c1030">${genreOf(x)}</span><span class="chip">${icon(THEMES[x.t].icon)}${THEMES[x.t].name}</span><span class="chip">${SIZES[x.size].name} · ${FORMATS[x.f].name}</span>${x.feat >= 0 ? `<span class="chip">feat. ${esc(ACT_NAMES[x.feat])}</span>` : ''}</div>
    ${btn('listen', icon(app.listeningKey === 'r' + x.id ? 'stop' : 'play') + (app.listeningKey === 'r' + x.id ? 'Stop' : 'Listen'), { arg: x.id, cls: 'sm', id: 'b-listen' })}</div>
    <div class="score" id="score" style="--sc:${col};--v:${R.shown ? x.score : 0}"><b>${R.shown ? sc(x.score) : '–'}</b><small>${R.shown ? verdict(avg) : 'Critics'}</small></div></div>`;
  const revs = `<div class="reviews">${R.reviews.map((r, i) => `<div class="rev ${R.shown ? 'in' : ''}" style="--rc:${scoreCol(r.v)}${R.shown ? ';animation:none;opacity:1;transform:none' : ''}" data-i="${i}"><div class="v">${r.v}</div><div><b>${esc(r.name)}</b><p>“${esc(r.quip)}”</p></div></div>`).join('')}</div>`;
  return { cls: 'w2 darkc', noHead: true, noClose: true, body: head + revs + `<div id="notesBox">${R.shown ? notes(app) : ''}</div>`,
    foot: `<div class="sum" id="relSum">${R.shown ? relSum(R) : '<small>The reviews are coming in…</small>'}</div>` + btn('afterReview', R.shown ? 'Continue' : 'Skip', { cls: 'primary', id: 'b-done', key: 'Enter' }) };
}
const verdict = v => (v >= 9.5 ? 'Classic' : v >= 8.5 ? 'Superb' : v >= 7.5 ? 'Great' : v >= 6.5 ? 'Good' : v >= 5 ? 'Mixed' : v >= 3.5 ? 'Weak' : 'Flop');
export const relSum = R => `<b>${R.song.peak ? `Enters at #${R.song.peak}` : 'Outside the Top 20'}</b><small>${num(R.song.sold)} sold on day one</small>`;
export function notes(app) {
  const { ev, learned, song: x, trend, dealRes } = app.review, li = [];
  const add = (c, ic, s) => li.push(`<li><span class="${c}">${icon(ic)}</span><span>${s}</span></li>`);
  add(ev.fit >= 3 ? 'g' : ev.fit === 2 ? 'y' : 'r', THEMES[x.t].icon, `${genreOf(x)} + ${THEMES[x.t].name}: ${fitTag(ev.fit)}${learned.isNew ? ' <span class="muted">new discovery</span>' : ''}`);
  for (const a of learned.areas) add('y', 'bulb', `${GENRES[x.g].name} · ${AREAS[a].name} is ${impTag(GENRES[x.g].focus[a])}`);
  const worst = ev.stages.indexOf(Math.min(...ev.stages));
  if (ev.qf > 0.85) add('g', 'check', 'Your focus suited the genre perfectly.');
  else if (ev.stages[worst] < 0.6) add('r', 'gear', `The ${STAGES[worst].name.toLowerCase()} stage had the wrong priorities.`);
  if (ev.ratio < 0.8 && app.game.s.stats.releases > 1) add('r', 'down', 'Not enough ideas to meet today’s standards. Train, hire or catch more sparks.');
  else if (ev.ratio > 1.2) add('g', 'up', 'Overflowing with ideas. Well above expectations.');
  if (ev.flubPen > 0.03) add('r', 'bug', 'Unfixed flubs dragged the score down.');
  if (ev.rep) add('r', 'disc', ev.rep >= T.repeatPenalty ? 'Repeating the same combo bored the critics.' : ev.rep >= T.stalePenalty ? 'You used this combo recently. It felt familiar.' : 'Same genre twice in a row felt a little stale.');
  const expect = Math.min(6, app.game.years / 9), used = x.fx.toString(2).replace(/0/g, '').length;
  if (expect - used >= 1.5) add('r', 'gear', 'Sounds dated. Research and switch on more studio gear.');
  if (ev.mercy) add('g', 'heart', 'Critics went easy after your rough patch.');
  if (trend) add('g', 'flame', 'Right on trend: sales boosted.');
  if (dealRes) add(dealRes.won ? 'g' : 'r', 'deal', dealRes.won ? `${LABELS[dealRes.label]} paid a ${money(dealRes.bonus)} bonus!` : `${LABELS[dealRes.label]} wanted ${sc(dealRes.min)}. No bonus.`);
  if (!app.game.has('report')) add('y', 'flask', '<span class="muted">Research Liner Notes to learn four things per release.</span>');
  return `<div class="notes"><h3>Liner notes</h3><ul>${li.join('')}</ul></div>`;
}

// ------------------------------------------------------------ research
const TAG = { gear: ['Studio gear', 'gear', '#d6f1fa'], perk: ['Perk', 'star', '#dff5e6'], unlock: ['Unlock', 'lock', '#ffe9c7'], genre: ['Genre', 'note', '#ffd9e8'], theme: ['Theme', 'bulb', '#ebe0ff'] };
export function researchPanel(app) {
  const g = app.game, s = g.s, f = app.filter ?? 'all';
  let list = g.researchList();
  const groups = { all: () => true, tech: x => x.kind === 'tech', genre: x => x.kind !== 'tech' };
  list = list.filter(groups[f] ?? groups.all).sort((a, b) => (a.kind === 'theme' ? -1 : 0) - (b.kind === 'theme' ? -1 : 0) || a.muse - b.muse);
  const lab = s.lab, labName = lab && (lab.what === 'tech' ? RESEARCH[lab.i].name : lab.what === 'genre' ? GENRES[lab.i].name : 'a new theme');
  const soon = [...RESEARCH.filter((r, i) => !s.tech.includes(i) && r.year > g.year).map(r => [r.year, r.name]), ...GENRES.filter(x => x.year > g.year).map(x => [x.year, '???'])].sort((a, b) => a[0] - b[0])[0];
  const locked = RESEARCH.filter((r, i) => !s.tech.includes(i) && r.year <= g.year && r.tier > s.tier);
  return { title: 'Research', sub: `${icon('bulb')} ${Math.floor(s.muse)} inspiration · research runs while you work`, cls: 'w2',
    body: (lab ? `<div class="item"><div class="ico">${icon('flask')}</div><div class="tx"><b>Researching ${labName}</b><div class="bar" style="background:#eee3f3;height:10px;margin-top:8px"><u style="width:${lab.t / lab.len * 100}%"></u></div></div></div>` : '') +
      `<div class="filters">${[['all', 'All'], ['tech', 'Studio & business'], ['genre', 'Genres & themes']].map(([k, n]) => `<button data-act="filter" data-arg="${k}" aria-pressed="${f === k}">${n}</button>`).join('')}</div>
      <div class="items two">${list.map(x => { const [tn, ic, bg] = TAG[x.tag], can = !lab && s.muse >= x.muse && s.cash >= x.cost;
        return `<div class="item"><div class="ico" style="background:${x.kind === 'genre' ? GENRES[x.i].color : bg}">${icon(ic)}</div><div class="tx"><b>${x.name}</b><p><b style="font-size:.75rem;text-transform:uppercase;letter-spacing:.06em">${tn}</b> · ${x.desc}</p></div>${btn('research', `<span>${icon('bulb')} ${x.muse}</span>${x.cost ? `<small>${money(x.cost)}</small>` : ''}`, { arg: x.kind + ':' + x.i, cls: 'sm ' + (can ? 'primary' : ''), off: !can, id: `r-${x.kind}-${x.i}` })}</div>`; }).join('') || '<p class="muted">Nothing left to research here for now.</p>'}</div>
      <p class="muted">${soon ? `Something new arrives around ${soon[0]}. ` : ''}${locked.length ? `${locked.length} more project${locked.length > 1 ? 's' : ''} need a bigger studio.` : ''} Inspiration comes from making music.</p>` };
}

// ------------------------------------------------------------ gigs & business
export function workPanel(app) {
  const g = app.game, s = g.s, busy = !!s.job;
  let h = `<div><div class="lbl">Gigs and session work · half the time of a single</div><div class="items">${s.gigs.map((x, i) => `<div class="item"><div class="ico">${icon(i ? 'mic' : 'note')}</div><div class="tx"><b>${g.gigName(x)}</b><p>${x.need ? `Needs ${x.need} ${x.stat ? '◆ Craft' : '♥ Soul'} points, or only 40% is paid.` : 'Guaranteed pay. Good for exposure.'}</p></div>${btn('gig', money(x.pay), { arg: i, cls: 'go sm', off: busy, id: 'gig-' + i })}</div>`).join('')}</div></div>`;
  const tv = g.tourValue(), cool = s.tick - (s.touredAt ?? -99) < 18;
  h += `<div><div class="lbl">Touring</div><div class="item"><div class="ico">${icon('bus')}</div><div class="tx"><b>${['Pub crawl', 'Club tour', 'National tour', 'World tour'][s.tier]}</b><p>${!g.has('tour') ? (s.tier ? 'Research Touring to hit the road.' : 'Move to a Garage to start touring.') : cool ? 'Your fans need time to miss you.' : `Costs ${money(g.tourCost)}. Recent hits sell tickets. Builds fans and hype.`}</p></div>${g.has('tour') ? btn('tour', `<span>~${money(Math.min(tv.pay, g.tourCost * 6 + 1000))}</span><small>6 stops</small>`, { cls: 'hot sm', off: busy || cool || s.cash < g.tourCost, id: 'b-tour' }) : icon('lock')}</div></div>`;
  const promos = [['Posters & flyers', 'Street teams and fanzines'], ['Magazine spread', 'Full pages and radio spots'], [g.era >= 4 ? 'Viral campaign' : 'Music video', g.era >= 4 ? 'Influencers everywhere' : 'Prime-time rotation']];
  h += `<div><div class="lbl"><span>Promotion · hype ${Math.round(s.hype)}/100</span><span>+${Math.round(s.hype * T.hypeSales * 100)}% sales on the next release</span></div>`;
  h += g.has('promo') ? `<div class="items">${promos.map(([n, d], k) => g.promoOk(k) ? `<div class="item"><div class="ico">${icon('mega')}</div><div class="tx"><b>${n}</b><p>${d}. +${T.promoHype[k]} hype.</p></div>${btn('promo', money(g.promoCost(k)), { arg: k, cls: 'sm', off: s.cash < g.promoCost(k) || s.hype >= 100, id: 'promo-' + k })}</div>` : '').join('')}</div>` : `<p class="muted">${icon('lock')} Research Posters & Press to run campaigns.</p>`;
  h += '</div>';
  if (s.deal) h += `<div><div class="lbl">Record deal</div>${dealCard(s.deal, true)}</div>`;
  else if (s.offer) h += `<div><div class="lbl">Record deal on the table</div>${dealCard(s.offer)}</div>`;
  const tired = Math.round(s.crew.reduce((a, m) => a + m.en, 0) / s.crew.length);
  h += `<div><div class="lbl">Downtime</div><div class="item"><div class="ico">${icon('cup')}</div><div class="tx"><b>Take a break</b><p>Band energy is ${tired}%. Tired players make less and slip up more.</p></div>${btn('rest', 'Rest', { cls: 'sm', off: busy, id: 'b-rest' })}</div></div>`;
  return { title: 'Gigs & business', body: h };
}
const dealCard = (d, active) => `<div class="item" style="flex-wrap:wrap"><div class="ico" style="background:#ffe9c7">${icon('deal')}</div><div class="tx"><b>${LABELS[d.label]}</b><p>${active ? 'Deliver' : `Advance ${money(d.adv)} now. Deliver`} a <b style="font-size:inherit">${GENRES[d.g].name}</b> release scoring ${sc(d.min)}+ ${active ? `by ${dateOf(d.until)}` : 'within six years'} for a ${money(d.bonus)} bonus. They boost sales 30% and keep ${Math.round(d.cut * 100)}%.</p></div>${active ? '' : `<div class="row" style="width:100%">${btn('decline', 'Decline', { cls: 'ghost sm' })}${btn('sign', 'Sign for ' + money(d.adv), { cls: 'primary sm', id: 'b-sign' })}</div>`}</div>`;
export const dealPanel = app => ({ title: 'A label comes knocking', body: `<p class="lead">An A&R rep in enormous sunglasses slides a contract across the table.</p>${dealCard(app.game.s.offer)}<p class="muted">Miss the deadline and you repay half the advance.</p>` });

// ------------------------------------------------------------ band
function memberCard(app, m, i, cand) {
  const g = app.game, tr = TRAITS[m.trait], top = Math.max(60, ...g.s.crew.concat(g.s.cands).flatMap(x => x.st));
  const canTrain = !cand && g.has('training');
  return `<div class="member"><img src="${face(m.look, g.era)}" alt=""><div style="min-width:0"><h3>${memberName(m)}${m.boss ? ' <span class="muted" style="font-size:.8rem">(you)</span>' : ''}</h3>
    <div class="sub">${ROLES[m.role].name} · Level ${m.lvl}${m.boss ? '' : ` · ${money(m.pay * T.ticksPerYear)}/yr`}</div>
    <div class="bars">${m.st.map((v, k) => `<span>${STATS[k]}</span><i class="bar"><u style="width:${v / top * 100}%;--c:${STAT_COL[k]}"></u></i><output>${v}</output>${canTrain ? `<button class="btn sm" style="padding:0;min-width:44px" data-act="train" data-arg="${i}:${k}" aria-label="Train ${STATS[k]}" title="Train ${STATS[k]} for ${money(g.trainCost(m))}" ${m.away || g.s.cash < g.trainCost(m) ? 'aria-disabled="true"' : ''}>${icon('plus')}</button>` : '<span></span>'}`).join('')}
    ${cand ? '' : `<span>Energy</span><i class="bar"><u style="width:${m.en}%;--c:${m.en < T.tiredBelow ? '#ef4b3f' : '#9b6bff'}"></u></i><output>${Math.round(m.en)}</output><span></span>`}</div>
    <div class="trait"><b>${tr.name}:</b> ${tr.desc}</div>
    ${m.away ? `<p class="y" style="margin-top:8px;font-weight:700">Away training ${STATS[m.awayStat]}…</p>` : ''}
    <div class="row">${cand ? btn('hire', 'Hire ' + D.FIRST[m.first], { arg: i, cls: 'go sm', id: 'hire-' + i }) : (canTrain ? `<small class="muted" style="margin-right:auto">Train +${T.trainGain} for ${money(g.trainCost(m))}</small>` : '<span style="flex:1"></span>') + (m.boss ? '' : btn('fireAsk', 'Let go', { arg: i, cls: 'ghost sm auto' }))}</div></div></div>`;
}
export function bandPanel(app) {
  const g = app.game, s = g.s, free = g.studio.seats - s.crew.length;
  let h = `<div class="items two">${s.crew.map((m, i) => memberCard(app, m, i)).join('')}</div>`;
  if (!g.has('training')) h += `<p class="muted">${icon('lock')} Research Lessons to train individual stats. Everyone also improves by working.</p>`;
  if (free > 0) {
    h += `<div><div class="lbl">Auditions · ${free} free seat${free > 1 ? 's' : ''}</div><div class="row">${['Flyers in town', 'Ads in the music press', 'Call a headhunter'].map((n, q) => btn('search', `${n} · ${money(g.searchCost(q))}`, { arg: q, cls: 'sm' + (q === 1 ? ' primary' : ''), off: s.cash < g.searchCost(q), id: 'search-' + q })).join('')}</div></div>`;
    if (s.cands.length) h += `<div class="items two">${s.cands.map((m, i) => memberCard(app, m, i, true)).join('')}</div>`;
  } else h += `<p class="muted">${s.tier < 3 ? `${icon('lock')} Every seat is taken. A bigger studio has room for more players.` : 'The band is complete.'}</p>`;
  return { title: 'The band', sub: `${s.crew.length} of ${g.studio.seats} seats in the ${g.studio.name}`, cls: s.crew.length > 1 || free ? 'w3' : '', body: h };
}

// ------------------------------------------------------------ studio
export function studioPanel(app) {
  const g = app.game, s = g.s, n = g.nextStudio, can = g.canMove();
  const req = (ok, t) => `<span class="req ${ok ? 'g' : 'r'}">${icon(ok ? 'check' : 'close')}${t}</span>`;
  return { title: 'Studios', sub: `Upkeep ${money(g.upkeep * T.ticksPerYear)} a year including wages`, cls: 'w3',
    body: `<div class="studios">${STUDIOS.map((st, i) => `<div class="studio ${i === s.tier ? 'cur' : i > s.tier + 1 ? 'locked' : ''}"><img alt="" src="${app.thumb(i)}"><div><h3>${st.name}</h3><span class="muted">${st.blurb}</span><b>${icon('user')} ${st.seats} ${st.seats > 1 ? 'players' : 'player'}</b>${i === s.tier ? '<span class="g"><b>You are here</b></span>' : i < s.tier ? '<span class="muted">Old haunt</span>' : `<span>${money(st.cost)} · ${num(st.fans)} fans</span>`}</div></div>`).join('')}</div>` +
      (n ? `<div class="item" style="flex-wrap:wrap"><div class="tx"><b>Move to the ${n.name}</b><p>Bigger rooms reach far bigger audiences. Costs rise too.</p><div class="row" style="margin-top:6px;gap:16px">${req(s.cash >= n.cost, money(n.cost))}${req(s.fans >= n.fans, num(n.fans) + ' fans')}${s.job ? req(false, 'Finish current work') : ''}</div></div></div>` : '<p class="lead">This is as grand as studios get.</p>'),
    foot: n ? btn('move', icon('home') + `Move in for ${money(n.cost)}`, { cls: 'primary big', off: !can.ok, id: 'b-move' }) : '' };
}

// ------------------------------------------------------------ records
export function recordsPanel(app) {
  const g = app.game, s = g.s, st = s.stats, tab = app.filter ?? 'shelf';
  const tabs = `<div class="filters">${[['shelf', 'Discography'], ['book', 'Combo book'], ['stats', 'Career']].map(([k, n]) => `<button data-act="filter" data-arg="${k}" aria-pressed="${tab === k}" id="rf-${k}">${n}</button>`).join('')}</div>`;
  let h = '';
  if (tab === 'shelf') h = s.songs.length ? `<div class="shelf">${[...s.songs].reverse().map(x => `<button class="rec ${app.listeningKey === 'r' + x.id ? 'on' : ''}" data-act="listen" data-arg="${x.id}" aria-label="Play ${esc(titleOf(x))}"><img loading="lazy" src="${cover(x, 200, true)}" alt=""><span class="sc" style="background:${scoreCol(x.score / 10)}">${sc(x.score)}</span>${x.cert ? `<i class="cert cert${x.cert}" title="${CERTS[x.cert]}"></i>` : ''}<b>${esc(titleOf(x))}</b><small>${yearOf(x.at)} · ${genreOf(x)} · ${SIZES[x.size].name}</small><small>${num(x.sold)} sold${x.peak ? ` · peak #${x.peak}` : ''}${x.cert ? ' · ' + CERTS[x.cert] : ''}${x.award ? ' · ★ Award' : ''}</small></button>`).join('')}</div>` : '<p class="lead muted">Your shelf is empty. Go and make some noise.</p>';
  if (tab === 'book') {
    const gi = s.genres.includes(app.bookG) ? app.bookG : s.genres[0];
    h = `<div class="seg">${s.genres.map(i => pickB('bookG', i, i === gi, `<i class="sw" style="background:${GENRES[i].color};min-height:18px"></i><span class="tx">${GENRES[i].name}</span>`)).join('')}</div>
      <div class="items two" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${STAGES.map(stg => `<div class="item" style="display:block"><b>${stg.name}</b>${stg.areas.map(a => `<div style="display:flex;justify-content:space-between;margin-top:6px"><span>${AREAS[a].name}</span>${impTag(g.knowsArea(gi, a) ? GENRES[gi].focus[a] : 0)}</div>`).join('')}</div>`).join('')}</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${s.themes.map(t => `<div class="item" style="padding:8px 10px">${icon(THEMES[t].icon)}<span class="tx">${THEMES[t].name}</span>${fitTag(g.knowsFit(gi, t) ? comboFit(gi, t) : -1)}</div>`).join('')}</div>`;
  }
  if (tab === 'stats') h = careerTiles(g) + timeline(g);
  return { title: 'Records', sub: tab === 'shelf' && s.songs.length ? 'Tap a sleeve to listen' : '', cls: 'w3', body: tabs + h };
}
const tile = (v, l) => `<div class="tile"><b>${v}</b><small>${l}</small></div>`;
export function careerTiles(g) {
  const st = g.s.stats;
  return `<div class="tiles">${tile(num(g.legacy), 'Legacy · ' + rankFor(g.legacy))}${tile(st.releases, 'Releases')}${tile(st.releases ? (st.scoreSum / st.releases / 10).toFixed(1) : '–', 'Average review')}${tile(st.ones, 'Number ones')}${tile(num(st.units), 'Records sold')}${tile(money(st.earned), 'Earned')}${tile(`${st.gold} / ${st.plat} / ${st.diamond}`, 'Gold / Plat / Diamond')}${tile(st.awards, 'Golden Needle awards')}${tile(st.collabs, 'Collaborations')}${tile(num(g.s.fans), 'Fans')}</div>`;
}
const timeline = g => `<div><div class="lbl">Best review in each era</div><div class="timeline" style="padding-top:20px;height:150px">${ERAS.map((e, i) => `<div><i style="--c:${e.color};height:${g.s.eraBest[i]}%">${g.s.eraBest[i] ? `<b>${sc(g.s.eraBest[i])}</b>` : ''}</i><span>${e.from}</span></div>`).join('')}</div></div>`;

// ------------------------------------------------------------ story cards
function fxChips(g, fx) {
  const out = [], c = (good, t) => out.push(`<span class="chip ${good ? 'g' : 'r'}">${t}</span>`);
  if (fx.cash) c(fx.cash > 0, (fx.cash > 0 ? '+' : '−') + money(Math.abs(g.fxCash(fx.cash))));
  if (fx.fans) c(fx.fans > 0, `${fx.fans > 0 ? '+' : '−'}${Math.round(Math.abs(fx.fans) * 100)}% fans`);
  if (fx.muse) c(true, `+${fx.muse} inspiration`);
  if (fx.hype) c(true, `+${fx.hype} hype`);
  if (fx.energy) c(fx.energy > 0, `${fx.energy > 0 ? '+' : '−'}${Math.abs(fx.energy)} energy`);
  if (fx.xp) c(true, '+ experience');
  if (fx.stat) c(true, `+${fx.stat[1]} ${STATS[fx.stat[0]]}`);
  return out.join('');
}
export function eventPanel(app) {
  const g = app.game;
  if (app.outcome) { const o = app.outcome; return { title: esc(o.title), noClose: true, body: `<p class="lead"><b class="${o.won === false ? 'r' : o.won ? 'g' : ''}">${o.won === true ? 'It paid off! ' : o.won === false ? 'Ouch. ' : ''}</b>${esc(o.text)}</p>`, foot: btn('close', 'Onwards', { cls: 'primary', id: 'b-ok', key: 'Enter' }) }; }
  const e = EVENTS[g.s.pending.i];
  return { title: esc(e.title), sub: dateOf(g.s.tick), noClose: true, body: `<p class="lead">${esc(e.text)}</p><div class="opts">${e.opts.map((o, k) => `<button class="opt" data-act="choose" data-arg="${k}" id="opt-${k}" ${g.canChoose(o) ? '' : 'aria-disabled="true"'}><b>${esc(o.label)}<kbd>${k + 1}</kbd></b><span class="chips">${fxChips(g, o.fx)}${o.risk ? `<span class="chip">${icon('dice')} ${Math.round(o.risk[0] * 100)}% chance: ${fxChips(g, o.risk[1]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}</span>` : ''}${!Object.keys(o.fx).length && !o.risk ? '<span class="chip">No effect</span>' : ''}</span></button>`).join('')}</div>` };
}
export function awardsPanel(app) {
  const g = app.game, a = app.awards, x = g.s.songs.find(s => s.id === a.song), rival = RIVALS[eraOf(g.s.tick)][a.rival];
  const cats = ['Best New Sound', 'Song of the Year', 'Artist of the Year'].slice(0, a.won);
  return { cls: 'darkc', noHead: true, noClose: true, body: `<div class="hero"><span class="kicker">${a.year} Golden Needle Awards</span>${icon('trophy', 'big-ic')}
    <h2 id="cardTitle">${a.won ? (a.won > 1 ? `You won ${a.won} awards!` : 'And the winner is you!') : a.nominated ? 'So close!' : 'Watching from home'}</h2>
    ${x && a.nominated ? `<img src="${cover(x, 240, true)}" alt="" width="150" height="150" style="border-radius:10px">` : ''}
    <p class="lead">${a.won ? `“${esc(titleOf(x))}” takes ${cats.join(', ')}. Enjoy ${money(a.cash)}, a wave of new fans and plenty of hype.` : a.nominated ? `“${esc(titleOf(x))}” was nominated, but ${esc(rival)} took the trophy. Aim higher next time.` : `${esc(rival)} swept the night. A release scoring around ${(8 + Math.min(0.6, g.years / 90)).toFixed(1)} or better gets you on that stage.`}</p></div>`,
    foot: btn('close', a.won ? 'Take a bow' : 'Next time', { cls: 'primary', id: 'b-ok', key: 'Enter' }) };
}
export function debtPanel(app) {
  const g = app.game, n = g.s.bailouts;
  return { title: n ? 'Broke. Again.' : 'The money’s run out', noClose: true, body: `<p class="lead">${n ? `The bank won’t wait any longer. You can pawn the good gear, take a long day job and come back with ${money(T.bailoutCash[g.s.tier])}. You’ll lose ${Math.round(T.comebackFanLoss * 100)}% of your fans and the band will accept lower wages.` : `Your landlord is playing your amp through the wall out of spite. Luckily, Aunt Vera believes in you and wires ${money(T.bailoutCash[g.s.tier])}. She only does this once.`}</p>`,
    foot: btn('retire', 'Retire', { cls: 'ghost' }) + btn('rescue', n ? 'Stage a comeback' : 'Thank Aunt Vera', { cls: 'primary', id: 'b-rescue' }) };
}
export function eraPanel(app) {
  const g = app.game, e = ERAS[app.eraShown], i = app.eraShown;
  const hot = GENRES.filter(x => x.year <= e.from + 9 && x.taste[i] >= 2).map(x => x.name), cold = GENRES.filter(x => x.year < e.from && x.taste[i] < 0 && x.taste[i - 1] >= 0).map(x => x.name);
  const fm = FORMATS.filter(f => f.life[0] >= e.from && f.life[0] < e.from + 10 && f.id !== 'own').map(f => f.name);
  return { cls: 'darkc', noHead: true, body: `<div class="hero"><span class="kicker">${e.from} – ${e.from + 9}</span><h2 id="cardTitle" style="color:${e.color};text-shadow:0 4px 0 rgba(0,0,0,.4)">${e.name}</h2><p class="lead">${e.blurb}</p></div>
    <ul class="facts"><li><span>Riding high</span><b>${hot.join(', ') || 'Everything'}</b></li>${cold.length ? `<li><span>Cooling off</span><b>${cold.join(', ')}</b></li>` : ''}${fm.length ? `<li><span>Coming formats</span><b>${fm.join(', ')}</b></li>` : ''}<li><span>Your legacy so far</span><b>${num(g.legacy)}</b></li></ul>`,
    foot: btn('close', 'Play on', { cls: 'primary', id: 'b-ok', key: 'Enter' }) };
}
export function finalePanel(app) {
  const g = app.game, s = g.s, best = [...s.songs].sort((a, b) => b.score - a.score).slice(0, 5);
  return { cls: 'w2 darkc', noHead: true, noClose: true, body: `<div class="hero"><span class="kicker">${s.complete ? '1966 – 2026 · A complete career' : `Retired in ${g.year}`}</span>${icon('trophy', 'big-ic')}<h2 id="cardTitle">${rankFor(g.legacy)}</h2><p class="lead">${esc(ACT_NAMES[s.act])} · Legacy <b id="finalScore">${g.legacy.toLocaleString('en-US')}</b></p>
    ${app.canPost ? btn('post', icon('globe') + (app.posted ? app.posted : 'Post to the leaderboard'), { cls: 'sm', id: 'b-post', off: !!app.posted }) : ''}</div>
    ${careerTiles(g)}${timeline(g)}
    ${best.length ? `<div><div class="lbl">Greatest hits · tap to listen</div><div class="shelf" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))">${best.map(x => `<button class="rec ${app.listeningKey === 'r' + x.id ? 'on' : ''}" data-act="listen" data-arg="${x.id}"><img src="${cover(x, 200, true)}" alt=""><b>${esc(titleOf(x))}</b><small>${yearOf(x.at)} · ${sc(x.score)}</small></button>`).join('')}</div></div>` : ''}`,
    foot: btn('toTitle', 'Title screen', { cls: 'ghost', id: 'b-totitle' }) + (s.complete ? btn('endless', 'Keep playing', { id: 'b-endless' }) : '') + btn('again', 'New career', { cls: 'primary', id: 'b-again' }) };
}

// ------------------------------------------------------------ menus
export function confirmPanel(app) {
  const c = app.confirm;
  return { title: c.title, body: `<p class="lead">${c.text}</p>`, foot: btn('close', 'Cancel', { cls: 'ghost', id: 'b-cancel' }) + btn('confirmed', c.yes, { cls: 'hot', id: 'b-yes' }) };
}
export function menuPanel(app) {
  const g = app.game;
  return { title: 'Paused', sub: `${esc(ACT_NAMES[g.s.act])} · ${dateOf(g.s.tick)} · progress saves automatically`, body: `<div class="menuList">
    ${btn('close', icon('play') + 'Resume', { cls: 'primary big', id: 'b-resume' })}
    ${btn('help', 'How to play', { id: 'b-mhelp' })}${btn('settings', 'Settings', { id: 'b-msettings' })}
    ${btn('retireAsk', 'Retire this career', { cls: 'ghost', id: 'b-retire' })}${btn('toTitle', 'Save and quit to title', { cls: 'ghost', id: 'b-quit' })}</div>` };
}
const range = (k, label, v, sub = '') => `<label class="set"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="range" id="set-${k}" data-set="${k}" min="0" max="100" step="5" value="${Math.round(v * 100)}" style="--p:${v * 100}%"></label>`;
const check = (k, label, v, sub = '') => `<label class="set"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" id="set-${k}" data-set="${k}" ${v ? 'checked' : ''}></label>`;
export function settingsPanel(app) {
  const p = app.prefs;
  return { title: 'Settings', body: `<div class="lbl">Sound</div>${range('music', 'Music', p.music)}${range('sfx', 'Sound effects', p.sfx)}${check('bgm', 'Background music', p.bgm, 'Keeps your latest release playing between sessions')}
    <div class="lbl">Comfort</div>${range('shake', 'Screen shake', p.shake)}${range('flash', 'Flashes', p.flash)}${check('calm', 'Reduce motion', p.calm)}${check('large', 'Larger text', p.large)}
    <div class="lbl">Play style</div>${check('autoSpark', 'Catch sparks automatically', p.autoSpark, 'No tapping needed. Automatic sparks are worth 60%.')}${check('quickSl', 'Skip focus sliders for known genres', p.quickSl, 'Reuses your last settings for that genre')}${check('assist', 'Kind critics', p.assist, 'Adds 0.8 to every review. Careers using this stay off the leaderboard.')}${check('hints', 'Hints', p.hints)}
    <div class="lbl">Online</div>${check('online', 'Join the live scene', p.online, 'Share a chart with other players. Off keeps you with computer acts only.')}${check('open', 'Open to guest features', p.open, 'Other acts can feature you and you earn royalties')}`,
    foot: btn('close', 'Done', { cls: 'primary', id: 'b-ok' }) };
}
export function helpPanel() {
  const H = (ic, t, p) => `<div><h3>${icon(ic)}${t}</h3>${p}</div>`;
  return { title: 'How to play', cls: 'w2', body: `<div class="help">
    ${H('mic', 'Make a record', 'Pick a genre and a theme. Some pairings are magic and some are crimes. Each release goes through <b>Writing</b>, <b>Recording</b> and <b>Production</b>.')}
    ${H('heart', 'Focus', 'In each stage, split effort across three areas. Every genre wants a different balance. Your choices shape the points you earn and the music you hear.')}
    ${H('spark', 'Sparks and Flow', 'Tap the golden notes that float up for bonus points. Fill the meter and unleash <b>Flow</b> for a burst of brilliance.')}
    ${H('star', 'Reviews and charts', 'Four critics score each release. Liner notes teach you what worked. Sales bring cash and fans, and hits climb the Top 20.')}
    ${H('flask', 'Grow', 'Spend inspiration on research: new genres, themes and gear. Play gigs for quick cash, hire bandmates and move up from the bedroom to a grand studio.')}
    ${H('globe', 'The Scene', 'Other players and local acts share a live chart. Hype their songs, feature them on yours, chase the trend and fill the co-op festival meter together.')}
    ${H('disc', 'Sixty years', 'From 1966 to 2026 the industry keeps changing. Watch which genres and formats are rising. Every five years the Golden Needles are handed out.')}
    ${H('menu', 'Keys', `<span class="keys"><kbd>N</kbd>New release<kbd>R</kbd>Research<kbd>G</kbd>Gigs<kbd>B</kbd>Band<kbd>U</kbd>Studio<kbd>D</kbd>Records<kbd>Space</kbd>Catch a spark<kbd>F</kbd>Flow<kbd>P 1 2 3</kbd>Game speed<kbd>L</kbd>Listen<kbd>C</kbd>Scene panel<kbd>M</kbd>Mute<kbd>Esc</kbd>Menu</span>`)}
    </div>`, foot: btn('close', 'Got it', { cls: 'primary', id: 'b-ok' }) };
}
