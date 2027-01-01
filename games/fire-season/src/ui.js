// HTML builders for the desk, dialogs and cards.
import { T } from './tuning.js';
import { CREW, AIRCRAFT, AIR_ORDER, HR, RATINGS, MEDALS, SUSPECTS } from './content.js';
import { windName } from './sim.js';
import { portrait } from './portraits.js';
import { readOverview } from './link.js';
import { clamp } from './rng.js';

export const $ = id => document.getElementById(id);
export const money = n => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-AU')}`;
export const num = n => Math.round(n).toLocaleString('en-AU');
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const icon = n => `<svg class="ic"><use href="#i-${n}"/></svg>`;
const kmh = w => Math.round(10 + w.str * 45);

export function gaugeSvg() {
  const seg = (i, col) => {
    const a0 = Math.PI + (i / 4) * Math.PI + 0.03, a1 = Math.PI + ((i + 1) / 4) * Math.PI - 0.03, R = 29, r = 15;
    const p = (a, q) => `${(32 + Math.cos(a) * q).toFixed(1)} ${(33 + Math.sin(a) * q).toFixed(1)}`;
    return `<path d="M${p(a0, R)}A${R} ${R} 0 0 1 ${p(a1, R)}L${p(a1, r)}A${r} ${r} 0 0 0 ${p(a0, r)}Z" fill="${col}" stroke="#2b1a12" stroke-width="1.5"/>`;
  };
  return RATINGS.map((r, i) => seg(i, r.color)).join('') + `<g class="ndl" id="gNeedle"><path d="M32 30 6 33l26 3z" fill="#2b1a12"/></g><circle cx="32" cy="33" r="4.5" fill="#2b1a12"/>`;
}

const meter = (label, v, cls = '') => `<div class="meter ${cls}"><span>${label}</span><i><u style="width:${Math.round(v)}%"></u></i><output>${Math.round(v)}</output></div>`;
const btn = (act, label, { cls = '', arg = '', off = false, id = '' } = {}) =>
  `<button class="btn-s ${cls}${off ? ' off' : ''}" data-act="${act}" data-arg="${arg}"${off ? ' aria-disabled="true"' : ''}${id ? ` id="${id}"` : ''}>${label}</button>`;

export function tabsFor(g) {
  return g.phase === 'fire'
    ? [['units', 'Units', 'truck'], ['mates', 'Neighbours', 'hands']]
    : [['plan', 'Plan', 'list'], ['crew', 'Crew', 'crew'], ['air', 'Aircraft', 'plane'], ['mates', 'Mates', 'hands']];
}

export function checklist(g) {
  const graded = g.map.trails.filter(t => t.cond === 2).length;
  return [
    { act: 'tool', arg: 'break', done: g.stats.breaks >= 8, t: 'Cut fire breaks', d: `Drag lines of bare earth around what matters. ${money(T.breakCost)} a length.` },
    { act: 'tool', arg: 'trail', done: g.stats.trails > 0, t: 'Grade the fire trails', d: `Trucks can't pass overgrown trails. ${graded}/${g.map.trails.length} graded.` },
    { act: 'tool', arg: 'burn', done: g.stats.burns > 0, t: 'Hazard-reduction burn', d: 'Cheap, tiring, and takes the sting out of a fire.' },
    { act: 'tab', arg: 'air', done: g.fleet.length > 0, t: 'Lease a water bomber', d: 'Reaches fires your trucks can\u2019t. Cheaper before summer.' },
    { act: 'tab', arg: 'crew', done: !!g.seenCrew, t: 'Check the roster', d: `${g.tankers.length} trucks, ${g.active.length} volunteers. Rotate the tired ones.` },
  ];
}

function forecastStrip(g) {
  return `<div class="fc">${g.season.map((d, i) => { const r = RATINGS[d.rating]; return `<div class="${i === g.day ? 'now' : i < g.day ? 'past' : ''}" style="background:${r.color};color:${r.ink}" title="${r.name}"><small>Day ${i + 1}</small>${r.short}</div>`; }).join('')}</div>`;
}

export function planPanel(g) {
  const p = g.plan, r = RATINGS[p.rating];
  let h = '';
  if (g.hr) h += `<button class="mail" data-act="hr" id="b-hr">${icon('mail')}<span>HR matter: ${esc(HR[g.hr.n].title)}<small>Needs a decision before the shift</small></span></button>`;
  h += `<h3>${g.day === 0 ? 'Summer outlook' : 'Tomorrow\u2019s outlook'}<small>${p.temp}\u00b0C</small></h3>${forecastStrip(g)}`;
  const n = p.ign.filter(i => !(i.extra && (g.ban || p.rating === 0))).length;
  h += `<div class="box"><div class="kv"><span>Danger</span><b>${r.name}</b></div>
    <div class="kv"><span>Wind</span><b>${windName(p.wind.angle)} ${kmh(p.wind)} km/h${p.next ? `, turning ${windName(p.next.angle)}` : ''}</b></div>
    <div class="kv"><span>Expected fires</span><b>${n}${p.arson ? ' + a firebug' : ''}</b></div>
    ${p.rating >= 2 ? `<div class="kv"><span>Spot fires</span><b>Embers may jump breaks</b></div>` : ''}
    <p class="note" style="margin:4px 0 0">Likely starts: ${p.spots.map(s => g.map.hotspots[s].name).join(', ')}.</p></div>`;
  const forced = p.rating >= 2;
  if (p.rating >= 1) h += `<button class="switch" role="switch" aria-checked="${g.ban}" data-act="ban" id="b-ban" style="margin-bottom:10px"><span>Declare a Total Fire Ban<br><small style="font-weight:600">${forced ? `Mandatory on ${r.name} days.` : `One fewer fire. Costs ${money(T.banTourismCost)} in tourism.`}</small></span><i></i></button>`;
  if (g.day === 0) {
    h += `<h3>Get the shire ready</h3>` + checklist(g).map(c => `<button class="todo${c.done ? ' done' : ''}" data-act="${c.act}" data-arg="${c.arg}"><span class="tick">${c.done ? '\u2713' : ''}</span><span><b>${c.t}</b>${c.d}</span></button>`).join('');
  } else {
    const worn = g.map.trails.filter(t => t.cond < 2);
    h += `<h3>Odd jobs</h3>`;
    h += `<button class="todo" data-act="tool" data-arg="trail"><span class="tick">\u2192</span><span><b>Fire trails</b>${worn.length ? `${worn.length} need grading` : 'All graded. Lovely.'}</span></button>`;
    h += `<p class="note">${g.burnRisk >= 1 ? 'No hazard-reduction permits before a day this dangerous.' : `Hazard-reduction escape risk today: ${Math.round(g.burnRisk * 100)}%.`}</p>`;
  }
  return h;
}

export function crewPanel(g) {
  const on = g.tankers.filter(t => t.vol).length;
  let h = `<h3>Roster<small>${on}/${g.tankers.length} trucks crewed</small></h3><p class="note">Each truck needs a crew leader. Resting clears ${T.restRecover} fatigue. Over ${T.exhausted} they sit out; under ${T.quitMorale} morale they quit.</p>`;
  for (const v of g.active) {
    const c = CREW[v.c], duty = g.rostered(v), ok = g.available(v);
    h += `<div class="box${duty ? ' hl' : ''}" data-vol="${v.uid}"><div class="item"><div class="pic">${portrait(c.look, v.morale / 100)}</div><div class="grow"><h4>${c.name}</h4><span class="tagline">${c.traitName}</span><p>${c.desc}</p></div></div>
      ${meter('Morale', v.morale, v.morale < 35 ? 'bad' : '')}${meter('Fatigue', v.fatigue, v.fatigue > 65 ? 'bad' : 'f')}
      <div class="item"><p class="bio grow" style="margin:0">${c.bio}</p>${btn('roster', duty ? 'On shift' : v.off ? 'Day off' : !ok ? 'Cooked' : 'Resting', { arg: v.uid, cls: duty ? 'green' : '', off: !ok && !duty })}</div></div>`;
  }
  h += `<h3>Shed business</h3><div class="row" style="margin-bottom:8px">${btn('barbie', `Crew barbie ${money(T.barbieCost)}`, { off: g.barbied || !g.canPay(T.barbieCost) })}${btn('sizzle', `Sausage sizzle +${money(T.sizzleCash)}`, { off: g.sizzled })}</div>
  <p class="note">Barbie: +${T.barbieMorale} morale for all. Sizzle: cash, but +${T.fatigueSizzle} fatigue each.</p>
  <div class="row">${btn('recruit', `Recruit ${money(T.recruitCost)}`, { off: g.active.length >= 7 || !g.canPay(T.recruitCost) })}${btn('tanker', g.tankers.length >= T.maxTankers ? 'Shed full' : `Extra truck ${money(T.tankerCost)}`, { off: g.tankers.length >= T.maxTankers || !g.canPay(T.tankerCost) })}</div>`;
  return h;
}

export function airPanel(g) {
  const peak = Math.max(...g.season.slice(g.day).map(d => d.count));
  const need = clamp(Math.ceil(peak / 2), 1, T.maxAircraft);
  let h = `<h3>Air desk<small>${g.fleet.length}/${T.maxAircraft} leased</small></h3><div class="${g.fleet.length >= need ? 'box' : 'ask'}" style="margin:0 0 8px">${g.fleet.length >= need ? '\u2713 Fleet covers the forecast.' : `Forecast peaks at ${peak} fires a day. Firecom recommends ${need} aircraft.`}</div><p class="note">${g.day === 0 ? `Lock in aircraft now. Mid-summer leases cost ${Math.round((T.lateLeaseMul - 1) * 100)}% more.` : 'Mid-summer rates apply.'} Leases cover the whole summer.</p>`;
  for (const a of g.fleet) {
    const s = AIRCRAFT[a.kind];
    h += `<div class="box hl"><div class="item"><canvas class="pic" data-craft="${a.kind}" width="104" height="104"></canvas><div class="grow"><h4>\u201c${a.name}\u201d</h4><p>${s.name} \u00b7 on contract</p></div>${a.day === g.day ? btn('unlease', 'Cancel', { arg: a.id }) : ''}</div></div>`;
  }
  for (const k of AIR_ORDER) {
    const s = AIRCRAFT[k], price = g.leasePrice(k);
    h += `<div class="box"><div class="item"><canvas class="pic" data-craft="${k}" width="104" height="104"></canvas><div class="grow"><h4>${s.name}</h4><p>${s.desc}</p></div></div>
    <div class="item"><p class="grow">${money(s.sortie)} a drop \u00b7 ~${s.reload}s turnaround</p>${btn('lease', `Lease ${money(price)}`, { arg: k, cls: 'gold', off: !g.canPay(price) || g.fleet.length >= T.maxAircraft, id: `lease-${k}` })}</div></div>`;
  }
  return h;
}

export function matesPanel(g, net, link) {
  const status = !net ? 'Offline. Local captains have the neighbouring shires.' : net.live ? (link.peers ? `Live in the valley with ${link.peers} other commander${link.peers > 1 ? 's' : ''}.` : 'Live. Waiting for other commanders to drop in\u2026') : net.status === 'off' ? 'Playing solo with local captains.' : 'Connecting to the valley\u2026';
  let h = `<h3>Over the fence</h3><p class="note" id="netNote">${status}${link?.won ? ` Valley joint saves: ${link.won}.` : ''}</p>`;
  for (const s of g.sides) {
    const load = g.phase === 'fire' ? g.sideLoad(s.k) : 0;
    h += `<div class="box nb" style="--c:${s.color}" data-side="${s.k}"><div class="item"><div class="grow"><h4>${s.k ? 'East' : 'West'}: ${esc(s.name)}${s.live ? '<span class="live">LIVE</span>' : ''}</h4><p>${esc(s.boss)}${s.live ? ` \u00b7 ${esc(s.status)}` : ''}</p></div></div>`;
    if (s.live && s.remote) {
      h += `<div class="mini" title="Fires in ${esc(s.name)}">${readOverview(s.remote.m).map(b => `<i class="${b ? 'on' : ''}"></i>`).join('')}</div><p class="note" style="margin:0">${s.homesPct}% of their properties standing \u00b7 ${num(s.remote.s)} pts</p>`;
    } else if (!s.live && g.phase !== 'fire') h += `<p class="bio">\u201c${s.hello}\u201d</p>`;
    if (g.phase === 'fire') {
      if (s.joint) h += `<div class="ask">Joint boundary fire! Put out your side.</div>`;
      if (s.ask > 0) h += `<div class="ask">Asking for help! Thanks pays ${money(T.aidThanks)}.</div>`;
      else if (!s.live) h += `<p class="note" style="margin:6px 0 0">${load > 10 ? `Smoke along the border (${load} alight).` : 'Quiet along the border.'}</p>`;
      h += `<div class="row">${btn('aid', `${icon('truck')} Send crew`, { arg: `${s.k}0`, off: !!g.canAid(s.k, 0), cls: s.ask > 0 ? 'gold' : '' })}${btn('aid', `${icon('plane')} Air drop`, { arg: `${s.k}1`, off: !!g.canAid(s.k, 1) })}</div>`;
    }
    h += `</div>`;
  }
  if (g.phase === 'fire') {
    h += btn('ask', g.askT > 0 ? 'Call is out\u2026' : 'Call for mutual aid', { cls: 'blue', off: !g.canAsk(), id: 'b-ask' });
    h += `<p class="note" style="margin-top:8px">A lent crew is gone for ${T.aidSec}s. Fire crosses the border both ways, so a hand over the fence protects you too.</p>`;
  } else {
    h += `<p class="note">During a shift, fires can cross these borders. Lend crews and aircraft for thanks, points and a quieter fence line. When two live commanders are on shift together, joint boundary fires break out between them.</p>`;
    if (link?.banked.length) h += `<div class="ask">${link.banked.length} aid crew standing by for your next shift.</div>`;
  }
  return h;
}

export function fxChips(g, fx) {
  const a = g.hrText('{a}'), b = g.hrText('{b}'), out = [];
  const add = (t, good) => out.push(`<i class="${good ? '' : 'neg'}">${t}</i>`);
  const sg = n => (n > 0 ? `+${n}` : `\u2212${-n}`);
  if (fx.$) add(`${fx.$ > 0 ? '+' : '\u2212'}${money(Math.abs(fx.$))}`, fx.$ > 0);
  if (fx.m) add(`${a} morale ${sg(fx.m)}`, fx.m > 0);
  if (fx.o) add(`${b} morale ${sg(fx.o)}`, fx.o > 0);
  if (fx.all) add(`Crew morale ${sg(fx.all)}`, fx.all > 0);
  if (fx.f) add(`${a} fatigue ${sg(fx.f)}`, fx.f < 0);
  if (fx.fo) add(`${b} fatigue ${sg(fx.fo)}`, fx.fo < 0);
  if (fx.fa) add(`Crew fatigue ${sg(fx.fa)}`, fx.fa < 0);
  if (fx.off) add(`${a} misses next shift`, false);
  if (fx.trail) add('Fixes a trail', true);
  if (fx.recruit) add('+1 volunteer', true);
  if (fx.pts) add(`+${fx.pts} pts`, true);
  return `<span class="fx">${out.join('')}</span>`;
}

export function hrCard(g) {
  const inc = HR[g.hr.n], A = g.vol(g.hr.a), B = g.vol(g.hr.b), two = inc.text.includes('{b}') || inc.opts.some(o => o.fx.o || o.fx.fo || o.t.includes('{b}'));
  const ca = CREW[A.c], cb = CREW[B.c];
  return `<div class="head"><span>People &amp; Culture \u00b7 Informal</span><span>Form 27-B/Sausage</span></div>
  <div class="cast"><div class="pic">${portrait(ca.look, 0.3)}</div>${two ? `<span class="vs">&amp;</span><div class="pic">${portrait(cb.look, 0.45)}</div>` : ''}<div class="who">${ca.name}${two ? `<br>${cb.name}` : `<small>${ca.traitName}</small>`}</div></div>
  <h2>${esc(inc.title)}</h2><p>${esc(g.hrText(inc.text))}</p>
  ${inc.opts.map((o, i) => { const no = o.fx.$ < 0 && !g.canPay(-o.fx.$); return `<button class="opt${no ? ' off' : ''}" data-act="hrOpt" data-arg="${i}"><kbd>${i + 1}</kbd> ${esc(g.hrText(o.t))}${fxChips(g, o.fx)}</button>`; }).join('')}
  <div class="actions"><button data-act="close">Later</button></div>`;
}

export function hrOutcome(look, title, text, chips, good) {
  return `<div class="outcome"><div class="stamp ${good ? 'g' : ''}">${good ? 'Sorted' : 'Handled\u2026 ish'}</div><div class="pic">${portrait(look, good ? 0.9 : 0.4)}</div><h2>${esc(title)}</h2><p style="font-size:18px;margin:10px 0">${esc(text)}</p><div style="display:flex;justify-content:center">${chips}</div></div>
  <div class="actions"><button class="big red" data-act="close" id="b-ok">Righto</button></div>`;
}

export function reportCard(g) {
  const r = g.report, next = g.season[g.day + 1], nr = RATINGS[next.rating];
  const head = r.lost === 0 ? (r.clear ? 'Not a sausage singed' : 'Held the line') : r.lost < 4 ? 'A rough one, but we\u2019re standing' : 'Smoko\u2019s going to be quiet';
  return `<div class="kicker">Day ${r.day + 1} wrap-up \u00b7 ${g.season[r.day].title}</div><h2>${head}</h2>
  <div class="big3"><div><b>${r.contained}</b>Fires out</div><div><b>${r.lost}</b>Properties lost</div><div><b>${Math.round(r.burnt * 100)}%</b>Country burnt</div></div>
  <table class="ledger"><tr><td>Council grant</td><td>${money(r.grant)}</td></tr>${r.mop ? `<tr><td>Overnight mop-up (${r.left} still alight)</td><td>${money(-r.mop)}</td></tr>` : ''}
  <tr><td>Points today${r.quick ? ` (${r.quick} quick knockdown${r.quick > 1 ? 's' : ''})` : ''}</td><td>+${num(r.score)}</td></tr><tr class="tot"><td>In the bank</td><td>${money(g.budget)}</td></tr></table>
  ${r.notes.length ? `<ul class="notes">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
  <div class="box" style="border-color:${nr.color};border-width:3px"><b>Tomorrow: ${next.title}.</b> ${nr.name} danger, ${next.temp}\u00b0C${next.arson ? ', and reports of a firebug about' : ''}.</div>
  <div class="actions"><button class="big red" data-act="next" id="b-next">On to day ${g.day + 2}</button></div>`;
}

export function medalsHtml(bits, only) {
  return `<div class="medals">${MEDALS.filter(m => !only || bits & (1 << m.bit)).map(m => `<span class="medal${bits & (1 << m.bit) ? ' got' : ''}" title="${m.desc}">${bits & (1 << m.bit) ? '\u2605 ' : ''}${m.name}</span>`).join('')}</div>`;
}

export function overCard(g, best, isBest) {
  const r = g.result, s = g.stats;
  return `<div style="text-align:center"><div class="kicker">${r.won ? 'Autumn rain has arrived' : `Day ${r.day + 1}: the line broke`}</div><h2>${r.rank}</h2><p style="font-size:17px;margin:6px 0">${r.blurb}</p></div>
  <div class="total" id="finalScore">${num(r.score)}</div><p style="text-align:center;margin:0;font-weight:800">${isBest ? '\u2605 New personal best! \u2605' : `Personal best ${num(best)}`}</p>
  ${r.won ? '' : `<p class="note" style="text-align:center">You lost ${s.lost} of ${r.total} properties. Breaks close to town, graded trails and an aircraft or two make the hot days manageable.</p>`}
  <div class="big3"><div><b>${r.standing}/${r.total}</b>Standing</div><div><b>${s.contained}</b>Fires out</div><div><b>${s.busts}</b>Busts</div><div><b>${s.drops}</b>Air drops</div><div><b>${s.aid}</b>Aid sent</div><div><b>${Math.round(g.avgMorale)}</b>Morale</div></div>
  ${r.bonus ? `<p class="note" style="text-align:center">Includes ${num(r.bonus)} points for unspent budget.</p>` : ''}
  ${medalsHtml(r.medals)}
  <div class="actions"><button class="big red" data-act="again" id="b-again">Another summer</button><button data-act="title" id="b-title">Main menu</button></div><div id="overHost" style="text-align:center"></div>`;
}

export function helpCard() {
  const row = (i, t, d) => `<div class="hi">${icon(i)}</div><p><b>${t}.</b> ${d}</p>`;
  return `<div class="kicker">Brigade handbook</div><h2>How to run a summer</h2><p>Five dangerous days are coming for the Shire of Muddle Creek. Prepare in the off-season, then hold the line. Lose ${Math.round(T.loseFraction * 100)}% of the properties and the state takes over.</p>
  <div class="help">
  ${row('break', 'Fire breaks', 'Drag across the map, or tap, to scrape bare earth. Ground fire can\u2019t cross it. On Extreme and Catastrophic days the odd ember can.')}
  ${row('trail', 'Fire trails', 'Trucks fly along graded trails, crawl on rough ones and can\u2019t enter overgrown ones. Thick forest is off-limits without a trail.')}
  ${row('burn', 'Hazard reduction', 'A cool burn starves future fires. It\u2019s cheap but tires the crew, and on warmer days it can get away from you.')}
  ${row('truck', 'Crews', 'During a shift, tap a fire to send the nearest truck. Pick a crew first to send that one. Trucks refill when empty.')}
  ${row('plane', 'Aircraft', 'Lease up to three. Tap to drop, or drag to lay the run exactly where you want it.')}
  ${row('crew', 'Volunteers', 'Rotate tired leaders, keep morale up and settle the HR dramas that land on your desk.')}
  ${row('hands', 'Neighbours', 'Fire crosses borders. Trade mutual aid with other players online, or with local captains offline.')}
  ${row('flame', 'Firebugs', 'When a suspect bolts, give chase. Ram them or ride their tail to fill the bust meter.')}
  </div>
  <p class="note">Keys: 1\u20134 tools \u00b7 arrows move the cursor, Enter acts \u00b7 Z undo \u00b7 Space hold \u00b7 F fast forward \u00b7 C chase \u00b7 H call for aid \u00b7 M mute \u00b7 Esc menu. Scroll or +/\u2212 to zoom; right-drag or use two fingers to pan.</p>
  <div class="actions"><button class="big red" data-act="close" id="b-ok">Got it</button></div>`;
}

export function settingsCard(p, inGame) {
  const range = (k, label, min = 0, max = 100, step = 10) => `<label class="setting">${label}<input type="range" min="${min}" max="${max}" step="${step}" value="${Math.round(p[k] * 100)}" data-set="${k}" id="set-${k}"></label>`;
  const check = (k, label) => `<label class="setting">${label}<input type="checkbox" ${p[k] ? 'checked' : ''} data-set="${k}" id="set-${k}"></label>`;
  return `<h2>${inGame ? 'Smoko break' : 'Settings'}</h2>${inGame ? '<p class="note">The clock is stopped.</p>' : ''}
  ${range('music', 'Music')}${range('sfx', 'Sound effects')}${range('shake', 'Screen shake')}${range('flash', 'Flashes &amp; glow')}${range('speed', 'Game speed', 50, 100)}
  ${check('reduced', 'Reduced motion')}${check('forecast', 'Show fire spread forecast')}${check('assist', 'Pursuit assist (slower suspects, more time)')}${check('hints', 'Radio tips from Dot')}${check('online', 'Play alongside live neighbours')}
  <div class="actions"><button class="big red" data-act="close" id="b-resume">${inGame ? 'Back to it' : 'Done'}</button></div>
  ${inGame ? `<div class="actions" style="margin-top:10px"><button data-act="help">How to play</button><button data-act="quit" id="b-quit">Abandon summer</button></div>` : ''}`;
}

export function passedCard(res, ch, sub) {
  const s = SUSPECTS[res.suspect];
  if (res.caught) return `<div class="band"><span class="script">Too right!</span><h2>Mission passed</h2><div class="sub">${esc(s.name)}, a.k.a. ${esc(s.alias)}, nicked for ${esc(s.charge)}.</div>
  <div class="tally"><div class="s"><b>${'\u2605'.repeat(ch.stars)}</b>Wanted level</div><div><b>+${money(res.cash)}</b>Bounty</div><div><b>+${num(res.pts)}</b>Respect</div><div><b>${ch.rams}</b>Rams</div></div></div><button id="b-after">Back to the fireground</button>`;
  return `<div class="band"><span class="script">Slipped away</span><h2>Mission failed</h2><div class="sub">${esc(sub)} Smoke is rising back in the shire.</div></div><button id="b-after">Back to the fireground</button>`;
}
