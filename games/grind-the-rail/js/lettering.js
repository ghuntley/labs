import { random } from './art.js';

// Original chamfered display alphabet. All glyphs are drawn on a 38 x 56 grid.
const glyph = {
  A: 'M0 56L10 0H28L38 56H24L23 45H15L13 56ZM16 34H22L19 11Z',
  B: 'M2 0H29L36 7V23L31 27 36 31V49L29 56H2ZM15 11V22H21L23 20V13L21 11ZM15 33V45H21L23 43V35L21 33Z',
  C: 'M9 0H29L36 7V21H22V13L20 11H17L15 13V43L17 45H20L22 43V35H36V49L29 56H9L2 49V7Z',
  D: 'M2 0H27L36 9V47L27 56H2ZM15 11V45H20L23 42V14L20 11Z',
  E: 'M2 0H35V11H15V22H31V33H15V45H35V56H2Z',
  F: 'M2 0H35V11H15V23H32V34H15V56H2Z',
  G: 'M9 0H29L36 7V18H22V13L20 11H17L15 13V43L17 45H22V34H18V24H36V56H9L2 49V7Z',
  H: 'M2 0H15V22H23V0H36V56H23V33H15V56H2Z',
  I: 'M2 0H16V56H2Z',
  J: 'M22 0H36V49L29 56H8L2 49V35H15V43L17 45H20L22 43Z',
  K: 'M2 0H15V22L24 0H38L26 26 38 56H23L17 36 15 40V56H2Z',
  L: 'M2 0H16V44H33V56H2Z',
  M: 'M2 0H18L24 26 30 0H46V56H33V25L27 48H20L14 25V56H2Z',
  N: 'M2 0H15L24 27V0H36V56H23L14 29V56H2Z',
  O: 'M9 0H29L36 7V49L29 56H9L2 49V7ZM15 13V43L17 45H21L23 43V13L21 11H17Z',
  P: 'M2 0H29L36 7V29L29 36H15V56H2ZM15 11V25H21L23 23V13L21 11Z',
  Q: 'M9 0H29L36 7V49L33 52 38 59H23L21 56H9L2 49V7ZM15 13V43L17 45H21L23 43V13L21 11H17Z',
  R: 'M2 0H29L36 7V27L30 32 37 56H23L18 35H15V56H2ZM15 11V24H21L23 22V13L21 11Z',
  S: 'M9 0H29L36 7V18H22V13L20 11H17L15 13V18L36 32V49L29 56H9L2 49V37H15V43L17 45H20L22 43V38L2 24V7Z',
  T: 'M0 0H36V12H25V56H11V12H0Z',
  U: 'M2 0H15V43L17 45H21L23 43V0H36V49L29 56H9L2 49V0Z',
  V: 'M0 0H14L19 39 24 0H38L28 56H10Z',
  W: 'M0 0H13L16 32 21 0H32L37 32 40 0H53L44 56H30L26 32 22 56H8Z',
  X: 'M0 0H14L19 17 24 0H38L27 28 38 56H24L19 39 14 56H0L11 28Z',
  Y: 'M0 0H14L20 20 25 0H39L26 34V56H13V34Z',
  Z: 'M1 0H35V11L15 45H35V56H1V45L21 11H1Z',
  1: 'M1 7L13 0H24V56H10V14L1 18Z',
  2: 'M2 7L9 0H29L36 7V27L15 42V45H36V56H2V36L23 21V13L21 11H17L15 13V18H2Z',
  3: 'M2 7L9 0H29L36 7V23L31 27 36 31V49L29 56H9L2 49V37H15V43L17 45H21L23 43V35L21 33H12V22H21L23 20V13L21 11H17L15 13V18H2Z',
  4: 'M16 0H32V32H38V43H32V56H19V43H1V32ZM12 32H19V15Z',
  5: 'M3 0H35V11H15V21L28 20 36 27V49L29 56H9L2 49V38H15V43L17 45H21L23 43V33L21 31H2Z',
  6: 'M9 0H30L36 7V16H23V13L21 11H17L15 13V22H30L36 28V49L29 56H9L2 49V7ZM15 33V43L17 45H21L23 43V33Z',
  7: 'M1 0H36V11L19 56H5L21 12H1Z',
  8: 'M9 0H29L36 7V23L31 27 36 31V49L29 56H9L2 49V31L7 27 2 23V7ZM15 11V22H23V11ZM15 33V45H23V33Z',
  9: 'M9 0H29L36 7V49L29 56H8L2 49V40H15V43L17 45H21L23 43V34H8L2 28V7ZM15 23H23V13L21 11H17L15 13Z',
  '+': 'M11 10H22V23H33V34H22V47H11V34H0V23H11Z',
  '!': 'M2 0H16L14 37H4ZM2 43H16V56H2Z',
  ' ': '',
};
glyph['0'] = glyph.O;
function typeset(text) {
  let width = 0,
    paths = '';
  for (const ch of text.toUpperCase()) {
    if (!(ch in glyph)) continue;
    paths += `<path transform="translate(${width} 0)" d="${glyph[ch]}"/>`;
    width += ({ I: 18, ' ': 17, '!': 18, L: 34, M: 48, W: 53, 1: 28 }[ch] || 38) + 2;
  }
  return { paths, width: width - 2 };
}
export function lettering(text) {
  const { paths, width } = typeset(text);
  return `<svg class="type" aria-label="${text}" role="img" viewBox="0 0 ${width} 56" style="aspect-ratio:${width}/56" fill="currentColor" fill-rule="evenodd">${paths}</svg>`;
}
export function logo() {
  const r = random(821),
    { paths } = typeset('THE');
  let grit = '',
    rush = '';
  for (let i = 0; i < 1800; i++) {
    const x = Math.round(r() * 510),
      y = Math.round(r() * 310),
      size = 0.3 + r() ** 4 * 3;
    grit += `M${x} ${y}l${(size * 1.7).toFixed(1)} -${size.toFixed(1)}v${size.toFixed(1)}z`;
  }
  for (let i = 0; i < 18; i++) {
    const x = i % 2 ? -10 : 502,
      sign = i % 2 ? -1 : 1,
      y = r() * 272 + 13,
      d = sign * (r() * 59 + 13);
    rush += `<path d="M${x} ${y}l${d} -3 ${-d - sign * 12} ${r() * 11 + 3}Z"/>`;
  }
  return `<svg aria-hidden="true" viewBox="0 0 660 386" class="logo" fill-rule="evenodd">
  <defs>
   <linearGradient id="paper" x2="0" y2="1"><stop stop-color="#fffef0"/><stop offset="1" stop-color="#ffefc9"/></linearGradient>
   <linearGradient id="gold" x2=".12" y2="1"><stop stop-color="#ffeb51"/><stop offset=".52" stop-color="#ffcb14"/><stop offset="1" stop-color="#ff9c0a"/></linearGradient>
   <g id="grind">
    <path d="M24 0H89L109 21V53H66V38L62 34H48L43 39V104L48 109H66V88H54V62H109V144H21L0 123V24Z"/>
    <path d="M117 0H205L225 20V73L207 87 229 144H183L167 95H159V144H117ZM159 33V64H177L182 59V38L177 33Z"/>
    <path d="M234 0H278V144H234Z"/>
    <path d="M287 0H327L358 69V0H396V144H355L325 75V144H287Z"/>
    <path d="M405 0H489L513 24V119L489 144H405ZM447 34V110H463L470 103V41L463 34Z"/>
   </g>
   <g id="railWord" transform="translate(124 154)">
    <path d="M0 0H91L112 19V77L93 90 118 149H69L52 97H44V149H0ZM44 34V65H62L68 59V40L62 34Z"/>
    <path d="M119 149L148 0H221L248 149H201L197 121H168L165 149ZM173 89H193L183 31Z"/>
    <path d="M254 0H299V149H254Z"/>
    <path d="M308 0H352V110H405L393 149H308Z"/>
   </g>
   <g id="the"><path d="M-34 186L115 161V186ZM-51 206L115 191V201ZM-41 266H115V277ZM-63 286H115V302Z"/><g transform="translate(-1 207) scale(1.062 .96)">${paths}</g></g>
   <g id="all"><use href="#grind"/><use href="#railWord"/><use href="#the"/></g>
   <pattern id="wear" patternUnits="userSpaceOnUse" width="515" height="310"><path d="${grit}" fill="#23191a" opacity=".42"/></pattern>
  </defs>
  <g transform="translate(110 57) skewY(-5.4) skewX(-11)">
   <g fill="#ffbe12">${rush}<path d="M-3 0L-13 53-57-26-18 12-12-23ZM510 151L570 104 557 130 591 124ZM3 110L-88 121-17 126ZM476 289L548 308 530 284Z"/></g>
   <g fill="#0a1720" stroke="#0a1720" stroke-linejoin="round">
    <path d="M1 28L488 9 509 136 498 301 6 311-19 184Z"/>
    <use href="#all" stroke-width="24" transform="translate(-6 13)"/><use href="#all" stroke-width="19"/>
   </g>
   <use href="#grind" fill="#9f9076" y="6"/><use href="#grind" fill="url(#paper)"/>
   <use href="#railWord" fill="#d85011" y="7"/><use href="#railWord" fill="url(#gold)"/>
   <use href="#the" fill="#fff8d9"/>
   <use href="#all" fill="url(#wear)"/>
   <path fill="#101c25" d="M-2 114L32 103-2 118ZM513 82L465 99 514 87ZM289 124L312 116 284 128ZM114 260L143 254 117 265ZM527 279L467 293 529 283ZM210 246L237 239 217 245ZM-2 89L10 86-5 92Z"/>
   <path fill="#fffdf1" d="M444 2L479 0 489-21 491-1 518 0 495 4 490 25 485 5Z"/>
  </g></svg>`;
}
