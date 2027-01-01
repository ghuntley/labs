// Markup for the blitz ladder, shared by the menus and the capture hook.
import { LADDER, OPENINGS, TITLES, ratingFor } from '../core/ladder.js';
import { HEROES, HERO_INDEX } from '../core/data.js';
import { icon } from './icons.js';
import { current, unlocked, hasOpening, totalStars, titleOf } from './records.js';

const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const stars = (n, cls = '') => `<span class="stars ${cls}" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}" style="--i:${i}">${icon('award')}</i>`).join('')}</span>`;
export const reward = i => OPENINGS.find(o => o.need === i + 1) || null;

export function rivalFace(portraits, r, cls = '') {
  const url = portraits?.get(r.face, 1);
  return url ? `<img class="face ${cls}" src="${url}" alt="">` : `<span class="face glyph ${cls}">${icon(r.face)}</span>`;
}
const trio = r => `<span class="trio">${r.trio.map(k => `<i style="color:${HEROES[HERO_INDEX[k]].color}" title="${HEROES[HERO_INDEX[k]].name}">${icon(k)}</i>`).join('')}</span>`;
const odds = r => (r.clock[0] !== r.clock[1] ? ` · theirs ${mmss(r.clock[1])}` : '');

// A compact strip of the eight rungs.
export function strip(d, sel = current(d), live = true) {
  return `<div class="strip" role="${live ? 'radiogroup' : 'list'}" aria-label="Blitz ladder">${LADDER.map(r => {
    const st = r.i < d.rung ? 'done' : r.i === d.rung ? 'now' : 'locked';
    const inner = st === 'done' ? icon('check') : st === 'now' ? icon(r.face) : icon('lock');
    return live ? `<button class="rung ${st}" role="radio" id="rung-${r.i}" data-r="${r.i}" aria-checked="${r.i === sel}" aria-disabled="${st === 'locked'}" aria-label="Rival ${r.i + 1}: ${r.name}${st === 'locked' ? ', locked' : st === 'done' ? ', beaten' : ''}" title="${r.name} (${r.rating})">${inner}</button>`
      : `<span class="rung ${st} ${r.i === sel ? 'sel' : ''}" role="listitem">${inner}</span>`;
  }).join('')}</div>`;
}

export function rivalCard(portraits, d, i) {
  const r = LADDER[i];
  return `<div class="rv-top"><span class="rv-face">${rivalFace(portraits, r)}</span>
    <div class="rv-id"><small>Rival ${i + 1} of ${LADDER.length}${i < d.rung ? ' · beaten' : ''}</small><b id="rival-name">${r.name}</b><span>${r.title} · ${r.rating}</span></div>
    <div class="rv-ctl"><b>${icon('bolt')}${r.control}</b>${i < d.rung ? stars(d.stars[i]) : trio(r)}</div></div>
    <p class="rv-rule"><b>${r.twist}.</b> ${r.rule}</p>${strip(d, i)}`;
}

export function ladderPanel(portraits, d, sel, opening) {
  const rows = [...LADDER].reverse().map(r => {
    const open = unlocked(d, r.i), st = r.i < d.rung ? 'done' : open ? 'now' : 'locked', rw = reward(r.i);
    return `<li class="step ${st} ${r.i === sel ? 'sel' : ''}" id="step-${r.i}">
      <span class="step-n">${st === 'locked' ? icon('lock') : r.i + 1}</span>
      <span class="rv-face">${rivalFace(portraits, r)}</span>
      <div class="step-b"><div class="step-h"><b>${r.name}</b><span>${r.title}</span><em>${r.rating}</em></div>
        <p class="step-m"><span class="ctl-tag">${icon('bolt')}${r.control}${odds(r)}</span>${trio(r)}<span>${r.twist}: ${r.rule}</span></p>
        <p class="step-r">${rw ? `${icon(rw.icon)} ${st === 'done' ? 'Earned' : 'Unlocks'} ${rw.name}` : `${icon('king')} ${st === 'done' ? 'The crown is yours' : 'Win the crown'}`}<span> · 3 stars: checkmate within ${mmss(r.par)}</span></p></div>
      <div class="step-a">${st === 'done' ? stars(d.stars[r.i]) : ''}${open ? `<button class="btn small ${st === 'now' ? 'primary' : ''}" id="go-${r.i}" data-go="${r.i}">${st === 'now' ? 'Challenge' : 'Rematch'}</button>` : `<small>Beat ${LADDER[r.i - 1].name}</small>`}</div></li>`;
  }).join('');
  return `<div class="lad-head"><div><small>Your title</small><b id="lad-title">${titleOf(d)}</b></div><div><small>Ladder rating</small><b>${ratingFor(d.rung)}</b></div><div><small>Rivals beaten</small><b>${d.rung}/${LADDER.length}</b></div><div><small>Stars</small><b>${totalStars(d)}/${LADDER.length * 3}</b></div>${d.rated ? `<div><small>Live rating</small><b>${d.rating}</b></div>` : ''}</div>
  <div class="lad-jump"><p class="fine">Beat each rival before your clock runs out to unlock the next. One star for any win, two for checkmate, three for a swift checkmate.</p><button class="btn small" id="lad-jump" data-jump="1">${icon(OPENINGS[opening].icon)}<span>Opening: <b id="lad-op">${OPENINGS[opening].name}</b></span></button></div>
  <h3>The climb</h3><ol class="ladder">${rows}</ol>
  <h3 id="lad-ops">Opening preparation</h3><p class="fine">Openings prepare your own piece in solo ladder matches.</p>
  <div class="openings" role="radiogroup" aria-label="Opening">${OPENINGS.map(o => { const has = hasOpening(d, o.i); return `<button class="opening" role="radio" id="op-${o.i}" data-o="${o.i}" aria-checked="${o.i === opening}" aria-disabled="${!has}">${icon(has ? o.icon : 'lock')}<span><b>${o.name}</b><small>${has ? o.text : `Beat ${LADDER[o.need - 1].name} to learn it.`}</small></span></button>`; }).join('')}</div>`;
}

// The progression block on the results screen.
export function resultBlock(portraits, before, after, i, won, got) {
  const r = LADDER[i]; if (!r) return '';
  const climbed = after.rung > before.rung, next = LADDER[after.rung], rw = climbed ? reward(before.rung) : null;
  let body;
  if (!won) body = `<b>${r.name} holds the rung</b><p>“${r.taunt}”</p><p class="fine">${i < before.rung ? 'Your place on the ladder is safe.' : LADDER[before.rung + 1] ? `Beat ${LADDER[before.rung].name} to unlock ${LADDER[before.rung + 1].name}.` : `Beat ${LADDER[before.rung].name} to take the crown.`}</p>`;
  else if (climbed && !next) body = `<b id="r-unlock">You are the Blitz Champion</b><p>“${r.beaten}”</p><p class="fine">Every rival has fallen. Replay any of them for the remaining stars.</p>`;
  else if (climbed) body = `<b id="r-unlock">${next.name} unlocked</b><p>${next.title} · ${next.rating} · ${icon('bolt')}${next.control}. ${next.rule}</p><p class="fine">You are now ${/^[AEIOU]/.test(TITLES[after.rung]) ? 'an' : 'a'} ${TITLES[after.rung]} (${ratingFor(after.rung)}).${rw ? ` New opening: <strong>${rw.name}</strong>. ${rw.text}` : ''}</p>`;
  else body = `<b>${r.name} beaten again</b><p>“${r.beaten}”</p><p class="fine">${(after.stars[i] || got) < 3 ? `For three stars, deliver checkmate within ${mmss(r.par)}.` : 'A perfect result against this rival.'}</p>`;
  const shown = climbed && next ? next : r;
  return `<div class="r-lad ${climbed ? 'up' : ''}" id="r-lad"><span class="rv-face">${rivalFace(portraits, shown)}</span><div class="r-lad-b">${won ? stars(got, 'big') : ''}${body}</div>${strip(after, climbed ? current(after) : Math.min(i, current(after)), false)}</div>`;
}
