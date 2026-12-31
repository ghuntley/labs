// Original paper-cut sprites. A single rig drives the title, HUD and podium.
const icons = {
  play: '<path fill="currentColor" d="M6 4Q6 2 9 4L20 11Q22 12 20 13L9 20Q6 22 6 19Z"/>',
  sound: '<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor"/><path d="M16 9Q19 12 16 15M19 6Q25 12 19 18"/>',
  mute: '<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor"/><path d="M16 10L21 15M16 15L21 10"/>',
  settings: '<path d="M10 2H14L15 5L17 6L20 5L22 9L20 11V13L22 15L20 19L17 18L15 19L14 22H10L9 19L7 18L4 19L2 15L4 13V11L2 9L4 5L7 6L9 5Z"/><circle cx="12" cy="12" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9Q9 6.8 12 6.8C16 6.8 16 10.5 13 12Q12 12.6 12 13.7M12 17v.1"/>',
  close: '<path d="M6 6L18 18M6 18L18 6"/>',
  pause: '<path stroke-width="5" d="M7.5 5V19M16.5 5V19"/>',
  friends: '<circle cx="9" cy="8" r="4"/><path d="M2 20a7 6 0 0 1 14 0M16 5q6.5 3 0 6.5m2 3q4 1 4 5"/>',
  battle: '<path fill="#fff9e0" d="M4 2L7 3L19 16L16 19L3 6Z"/><path d="M13 20l7-7m-3 4 5 5M11 20l-7-7m3 4-5 5"/><path fill="#fff9e0" d="M20 2L17 3L5 16L8 19L21 6Z"/>',
  arrow: '<path d="M9 5L16 12L9 19" stroke-width="3.5"/>',
  bot: '<rect x="3" y="7" width="18" height="14" rx="5"/><path d="M12 7V3M8.5 13v2m7-2v2M1 12v4m22-4v4"/><circle cx="12" cy="3" r="1"/>',
  radar: '<circle cx="12" cy="12" r="9"/><path d="M2 12h4m16 0h-4M12 2v4m0 16v-4M12 12l6-6"/><circle cx="12" cy="12" r="2"/>',
  grid: '<rect x="2.5" y="2.5" width="19" height="19" rx="3"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
  pencil: '<path d="M3 21l1-6L17 2l5 5L9 20ZM14 5l5 5M4 15l5 5"/>',
  bolt: '<path fill="#ffdf61" d="M13 2L4 14h7l-1 8 10-13h-8z"/>',
  shield: '<path fill="#cbf9ec" d="M12 2L3 6Q3 18 12 22Q21 18 21 6Z"/><path d="M8 12l3 3 5-6"/>',
  heart: '<path fill="currentColor" stroke="#773e52" stroke-width="1.7" d="M12 21C-8 9 6-3 12 6C18-3 32 9 12 21Z"/><path stroke="#fff6ee" d="M6 9q0-2 2-2"/>',
  paw: '<g fill="currentColor" stroke="none"><ellipse cx="4" cy="10" rx="2.6" ry="3.5" transform="rotate(-23 4 10)"/><ellipse cx="9" cy="5.7" rx="2.6" ry="3.6"/><ellipse cx="15.4" cy="5.7" rx="2.6" ry="3.6"/><ellipse cx="20.2" cy="10" rx="2.6" ry="3.5" transform="rotate(23 20 10)"/><path d="M4 18C4 15 9 10 12 10S20 15 20 18Q20 23 12 21Q4 23 4 18Z"/></g>',
};
export const icon = key => `<svg class="icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;

const edge = '#543649';
function flower(x, y, size = 1) {
  const petals = Array.from({ length: 5 }, (_, i) => `<path transform="rotate(${i * 72})" d="M-4 2Q-28-30-8-32L0-26L7-32Q28-30 5 2Z"/>`).join('');
  return `<g transform="translate(${x} ${y})scale(${size})" fill="#ff98b2" stroke="#bc5972" stroke-width="3.6" stroke-linejoin="round">${petals}<circle r="11" fill="#ffdb72"/><circle r="5" cx="-3" cy="-3" stroke="none" fill="#fff3bd"/></g>`;
}
const gleam = (x, y, size = 1) => `<path transform="translate(${x} ${y})scale(${size})" fill="#ffe45b" stroke="#9c5761" stroke-width="3" d="M0-23Q3-4 17 0Q3 4 0 23Q-3 4-17 0Q-3-4 0-23Z"/>`;
const mirror = (content, center = 170) => content + `<g transform="translate(${2 * center} 0)scale(-1 1)">${content}</g>`;

function face(blue) {
  const eye = `<g fill="#281e32" stroke-width="3" stroke="#372537"><ellipse cx="118" cy="143" rx="18" ry="22"/><path fill="#af6a60" stroke="none" d="M104 149Q118 157 133 148Q118 174 104 149Z"/><circle cx="112" cy="135" r="8" stroke="none" fill="white"/><circle cx="125" cy="147" r="3.6" stroke="none" fill="white"/></g>`;
  const shut = '<path d="M101 147Q115 119 135 145" fill="none" stroke="#322134" stroke-width="9"/>';
  return `<g class="head">
    ${mirror(`<g class="ear"><path fill="var(--fur)" d="M66 105C31 85 39 9 65 7Q100-2 135 58Z"/><path fill="#ff9b9d" stroke-width="5" d="M72 85Q51 64 66 29Q82 18 116 62Z"/></g>`)}
    ${blue ? '<path fill="#57b6d7" d="M97 51Q44-1 27 20Q23 42 97 62Q28 41 11 68Q46 91 95 65Z"/>' : ''}
    <path fill="var(--fur)" d="M53 122Q56 83 99 54Q118 42 141 40L133 29Q147 26 164 35Q178 18 195 22L191 36Q278 45 288 125Q311 148 300 149L293 151Q308 175 281 191Q206 239 87 209Q28 193 44 157L34 152Z"/>
    <path fill="#fff1d7" stroke="none" d="M52 152Q102 93 139 112Q163 126 169 166Q182 101 219 109Q269 115 292 154Q301 174 277 190Q213 231 95 207Q33 192 49 154Z"/>
    ${mirror(`<path fill="var(--mask)" stroke="none" d="M53 142Q71 116 100 110Q141 93 153 133Q158 173 118 180Q80 184 53 142Z"/>
      <path d="M107 96q13-10 26-5" fill="none" stroke="#ffe5cc" stroke-width="10"/>
      <ellipse cx="84" cy="174" rx="18" ry="10" fill="#ff9c9c" stroke="none"/><path stroke="#f67283" stroke-width="3" d="M76 171l-3 6m13-6-3 6m13-6-3 6"/>`)}
    <g class="regular-eyes">${blue ? shut + `<g transform="translate(340 0)scale(-1 1)">${eye}</g>` : mirror(eye)}</g>
    <g class="smile-eyes">${mirror(shut)}</g>
    <g class="smug-eyes">${mirror('<path d="M100 138Q117 153 135 138" fill="none" stroke="#342032" stroke-width="9"/>')}</g>
    <g class="shock-eyes">${mirror('<circle cx="118" cy="144" r="24" fill="white"/><circle cx="118" cy="144" r="7" fill="#311d30"/>')}</g>
    <path fill="#392634" stroke-width="4" d="M159 153Q160 146 171 147Q188 147 181 155Q170 168 159 153Z"/>
    <g class="mouth" stroke-width="5.5">
      ${blue ? '' : '<path fill="#ff7d8e" d="M152 175Q169 214 188 175Z"/>'}
      <path fill="none" d="M144 170Q155 184 170 169Q184 184 196 170"/>
    </g>
    <ellipse class="gasp" cx="170" cy="185" rx="13" ry="16" fill="#ff8992"/>
    ${blue ? `<path fill="#6bd4f1" stroke-width="6" d="M68 81Q166 29 272 78L285 105Q166 61 56 109Z"/>
      <g transform="translate(150 51)scale(1.7)" fill="#fff3cf" color="#fff3cf">${icons.paw}</g>` : flower(77, 74, 1.16)}
    <path class="sweat" fill="#7fddff" stroke-width="5" d="M265 63Q231 117 268 115Q292 106 265 63Z"/>
    <g class="shine">${gleam(49, 112, 1.4)}${gleam(281, 62)}${gleam(305, 95, .7)}</g>
  </g>`;
}

function props(blue) {
  return blue ? `<g transform="translate(15 9)rotate(8 247 205)" stroke-width="6">
    <rect x="204" y="217" width="50" height="43" rx="14" fill="#f38e85"/>
    <rect x="245" y="166" width="54" height="42" rx="20" fill="#ffda66"/>
    <path fill="#ff85a2" d="M194 196Q183 185 163 193L150 218Q174 233 192 227Z"/>
    <rect x="179" y="185" width="127" height="52" rx="23" fill="#ff8e9e"/>
    <path stroke="#ffdaa6" d="M265 201h17M275 220h9"/>
    <rect x="288" y="188" width="39" height="47" rx="9" fill="#ffda66"/>
    <path d="M299 202v16M314 202v16" stroke-width="4"/>
  </g>` : `<g transform="translate(29 108)rotate(-23)" stroke-width="6">
    <path fill="#ffcf4a" d="M-20 0H20V179H-20Z"/><path fill="#ff98ae" d="M-20 10v-23Q-20-31 0-31Q20-31 20-13V10Z"/>
    <path fill="#ffebbc" d="M-20 170Q-9 158 0 170Q13 158 20 170L0 218Z"/>
    <path stroke="#ffef96" d="M-10 36V154"/><path stroke="#e9983e" d="M10 37V155"/>
    <rect x="-22" y="5" width="44" height="23" rx="6" fill="#8ee4dc"/>
    <path fill="#653f4e" d="M-7 200H7L0 218Z"/>
  </g>`;
}

export function raccoon(blue = false, full = false) {
  const colours = blue ? '--fur:#9497b5;--mask:#565472;--ring:#6ce1ed;--rim:#409ac9' : '--fur:#c6896c;--mask:#6d4547;--ring:#ff93ac;--rim:#e45e86';
  const tail = `<g class="tail"><path fill="var(--fur)" d="M72 277C-57 282-77 126-22 138C22 146 6 208 68 193Z"/>
    <path stroke="none" fill="var(--mask)" d="M-45 171Q-41 121-9 149Q-33 155-45 171M-41 207Q-27 181 6 173L19 190Q-17 207-27 230ZM-6 251Q6 208 39 198L58 197L48 215L18 265Z"/></g>`;
  const ring = `<path fill="var(--fur)" d="M90 247Q90 165 174 173Q241 159 257 251Z"/>
    <path fill="var(--rim)" d="M28 257C22 208 110 217 119 232Q170 260 229 233C261 215 315 216 316 257C321 343 29 330 28 257Z"/>
    <path fill="var(--ring)" stroke="none" d="M32 254Q33 205 110 232Q155 262 232 236Q305 208 312 253C305 316 40 318 32 254Z"/>
    ${mirror('<path fill="#fff1cd" stroke="none" d="M81 226Q46 252 66 288L95 300Q79 252 112 235Z"/><path fill="none" stroke="white" stroke-width="9" d="M109 260l16 6M138 268l1 1"/>')}`;
  const arms = blue ? `<path fill="var(--mask)" d="M197 234Q210 179 245 213C272 243 211 284 197 234Z"/>
    <ellipse fill="var(--mask)" cx="114" cy="225" rx="27" ry="23"/>` : `<path fill="var(--mask)" d="M43 216Q40 187 74 190Q119 199 96 230Q65 253 43 216Z"/>
    <path fill="var(--mask)" d="M209 233Q222 193 255 213C290 250 224 278 209 233Z"/>`;
  return `<g class="mascot" style="${colours}" stroke="${edge}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
    ${full ? tail + ring : ''}${face(blue)}${full ? props(blue) + arms : ''}
  </g>`;
}
export const avatar = blue => `<svg viewBox="26 -6 289 240" aria-hidden="true">${raccoon(blue)}</svg>`;

function spray(x, y) {
  return `<g transform="translate(${x} ${y})" stroke-linejoin="round" fill="#fffef5" stroke="#55bed6" stroke-width="4">
    <ellipse cx="170" cy="322" rx="191" ry="12" fill="#47b7cb" stroke="none" opacity=".6"/>
    ${mirror(`<path d="M178 319Q-56 344-3 307C22 296-58 284-27 264Q-14 255 19 284Q5 242 40 281Q60 312 157 313"/>
      <path d="M-30 245C-64 248-66 214-52 218Q-42 219-30 245Z"/><circle cx="-9" cy="239" r="6"/>`)}
  </g>`;
}
export function scene() {
  const squares = [1, '', 3, '', 'paw', 6, 7, 8, ''].map((n, i) => {
    const x = i % 3 * 52, y = Math.floor(i / 3) * 52;
    const text = n === 'paw' ? `<g transform="translate(6 6)scale(1.68)" color="#f76786">${icons.paw}</g>` : `<text x="26" y="40" stroke="none" text-anchor="middle" font-size="41" fill="${edge}">${n}</text>`;
    return `<g transform="translate(${x} ${y})"><rect width="52" height="52" rx="7" stroke="#93615d" stroke-width="3.5" fill="${n ? '#fffae9' : '#ffdc9a'}"/>${text}</g>`;
  }).join('');
  return `<svg viewBox="0 0 960 364" aria-hidden="true">
    <g class="tile"><g transform="translate(400 94)rotate(9 78 78)">
      <rect x="-15" y="-7" width="187" height="187" rx="24" fill="#c27e57" stroke="${edge}" stroke-width="8"/>
      <rect x="-15" y="-15" width="187" height="187" rx="24" fill="#ffbd67" stroke="${edge}" stroke-width="8"/>${squares}
    </g></g>
    <g class="float"><g transform="translate(80 14)rotate(-5 170 250)">${raccoon(false, true)}</g></g>
    <g class="float rival"><g transform="translate(880 18)scale(-1 1)rotate(-4 170 250)">${raccoon(true, true)}</g></g>
    ${spray(76, 13)}${spray(544, 17)}
    <g stroke-linejoin="round">${gleam(68, 60, 1.1)}${gleam(39, 92, .7)}${gleam(385, 32, .96)}${gleam(570, 43, 1.15)}${gleam(899, 85, 1.5)}${gleam(926, 48, .8)}</g>
    <g fill="#a2edff" stroke="#419ec7" stroke-width="4"><path d="M543 271Q509 231 497 252Q494 271 543 271Z"/><circle cx="526" cy="232" r="9"/><circle cx="473" cy="264" r="7"/></g>
    ${flower(108, 330, .64)}${flower(873, 327, .79)}
  </svg>`;
}

export function logo() {
  // Multiple rounded strokes keep the die-cut edge continuous across letters.
  const letters = (word, size, y, shifts, fill) => [...word].map((letter, i) => {
    const [x, dy, lean] = shifts[i];
    return `<text text-anchor="middle" x="${x}" y="${y + dy}" font-size="${size}" transform="rotate(${lean} ${x} ${y + dy})" fill="${fill(i)}">${letter}</text>`;
  }).join('');
  const top = letters('PawPop', 168, 151, [[89, 4, -12], [182, -6, -8], [290, -11, -3], [468, -9, 4], [564, -5, 7], [664, 0, 11]],
    i => i < 3 ? 'url(#pink)' : 'url(#gold)');
  const bottom = letters('SUDOKU', 111, 254, [[177, 1, -8], [251, -6, -5], [332, -8, -2], [414, -8, 2], [499, -6, 5], [576, 1, 8]], () => '#fff5da');
  return `<svg viewBox="0 0 760 283" aria-hidden="true" stroke-linejoin="round" font-weight="700">
    <defs><linearGradient id="pink" x2="0" y2="1"><stop offset=".35" stop-color="#ffb3c2"/><stop offset=".9" stop-color="#ff6b98"/></linearGradient>
      <linearGradient id="gold" x2="0" y2="1"><stop offset=".32" stop-color="#fff38b"/><stop offset=".89" stop-color="#ffb638"/></linearGradient>
      <g id="type">${top}${bottom}</g></defs>
    <use href="#type" stroke="#7c5d63" opacity=".26" stroke-width="40" y="16"/>
    <use href="#type" stroke="#fffef2" stroke-width="40" y="9"/><use href="#type" stroke="#fffef2" stroke-width="40"/>
    <use href="#type" stroke="${edge}" stroke-width="24" y="9"/><use href="#type" stroke="${edge}" stroke-width="24"/>
    <use href="#type" stroke="#9f5557" stroke-width="4" y="7"/><use href="#type" stroke="#fff5c5" stroke-width="3" y="-3"/><use href="#type"/>
    <g transform="translate(364 43)rotate(10)scale(2.36)" color="#fff0d9"><g stroke="${edge}" stroke-width="4">${icons.paw.replace('stroke="none"', '')}</g>${icons.paw}</g>
    ${gleam(107, 230, 1.25)}${gleam(654, 238, 1.32)}
  </svg>`;
}

const branch = `<svg viewBox="0 0 360 230" aria-hidden="true">
  <path fill="#9f646b" stroke="#704959" stroke-width="6" d="M-16 206Q38 135 123 103L151 122L182 114L139 93Q198 64 327 27L328 14Q195 34 125 61L179-5L106 3L43 82L-9 107Z"/>
  <path fill="#f589ab" d="M-9 191Q29 186 39 142Q101 154 118 95Q149 103 157 72Q209 97 237 41Q305 49 325-12H-9Z"/>
  <path fill="#ffbdca" d="M-9 161Q33 156 34 111Q76 137 95 88Q136 71 139 47Q213 86 229 20Q272 31 301-12H-9Z"/>
  <path fill="#ffdfda" d="M-9 94Q42 107 53 50Q94 78 136 12Q197 51 209-15H-9Z"/>
  ${[[21,60,.8],[94,19,.74],[65,134,.72],[165,53,.89],[237,12,.65],[21,179,.59],[273,57,.5]].map(a => flower(...a)).join('')}
</svg>`;
const pad = `<svg viewBox="0 0 270 152" aria-hidden="true"><ellipse cx="80" cy="95" rx="149" ry="44" fill="#219fac" opacity=".35"/>
  <g stroke="#368e88" stroke-linecap="round" stroke-width="5" stroke-linejoin="round">
    <path fill="#a4e094" d="M50 45C172 26 244 55 162 77L217 83Q191 109 109 103Z"/>
    <path fill="#82d9a7" d="M-9 43Q100 39 151 74Q177 100 90 99L140 121Q84 142-9 124Z"/>
    <path fill="none" stroke="#c8f3a8" d="M-5 64L98 78M-7 86L65 106"/>
  </g>${flower(76, 58, 1.2)}${flower(168, 48, .68)}${flower(236, 119, .46)}
</svg>`;
export function scenery() {
  const petals = Array.from({ length: 17 }, (_, i) => `<i style="left:${(i * 37 + 2) % 100}%;top:${(i * 17 + 2) % 93}%;animation-delay:-${i * .71}s"></i>`).join('');
  return branch + branch + pad + pad + petals;
}
