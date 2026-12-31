// Haru and the river inn crew. All the little pieces share one light source
// (the orb in the right paw). Separate pivots keep the feet planted on the pier.
export const crew = [
  ['Haru', '#ff5b45', '#a71d36', '#ffac73'],
  ['Sora', '#31d0be', '#146186', '#98fbee'],
  ['Mugi', '#ffbb32', '#b24a14', '#ffe788'],
  ['Yuki', '#c398ff', '#65419d', '#ffd7fb'],
];
const fur = `
<svg viewBox="0 0 300 220" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
<defs>
  <radialGradient id="sable" cx="70%" cy="13%" r="83%"><stop stop-color="#ffd997"/><stop offset=".29" stop-color="#eaa26b"/><stop offset=".73" stop-color="#a76349"/><stop offset="1" stop-color="#693c39"/></radialGradient>
  <linearGradient id="coal" x2="0.28" y2="1"><stop stop-color="#653f38"/><stop offset=".5" stop-color="#392531"/><stop offset="1" stop-color="#24192c"/></linearGradient>
  <linearGradient id="cream" x2="0.33" y2="1"><stop stop-color="#ffffdc"/><stop offset=".54" stop-color="#fff1c7"/><stop offset="1" stop-color="#d5956e"/></linearGradient>
  <linearGradient id="coat" x2="1" y2=".7"><stop stop-color="#3e6475"/><stop offset=".34" stop-color="#223957"/><stop offset="1" stop-color="#50819a"/></linearGradient>
  <linearGradient id="silk" x2=".1" y2="1"><stop style="stop-color:var(--edge)"/><stop offset=".33" style="stop-color:var(--silk)"/><stop offset="1" style="stop-color:var(--fold)"/></linearGradient>
  <radialGradient id="eyeLight" cy="100%"><stop stop-color="#ffbe52"/><stop offset=".53" stop-color="#be5c2e"/><stop offset="1" stop-color="#190f20"/></radialGradient>
  <linearGradient id="gold" x2=".33" y2="1"><stop stop-color="#fff9ba"/><stop offset=".6" stop-color="#ffc039"/><stop offset="1" stop-color="#c76722"/></linearGradient>
  <path id="tailEdge" d="M115 184Q81 213 46 191L48 197Q14 181 13 150L9 155Q6 141 10 128L6 130Q14 87 54 104C77 113 75 141 91 149Q106 154 120 158Z"/>
  <clipPath id="rings"><use href="#tailEdge"/></clipPath>
  <g id="ear"><path d="M86 62C63 54 62 11 80 8Q97 5 118 38L116 63" fill="url(#sable)" stroke="#321c2a" stroke-width="4"/><path d="M86 57Q67 35 78 18Q91 10 109 43" fill="url(#coal)"/><path d="M88 52Q74 32 81 23Q88 19 101 43" fill="#bd6b63"/><path d="M80 37L92 44L91 35L104 49L85 54" fill="url(#cream)"/><path d="M72 26Q76 0 96 18" fill="none" stroke="#ffdb90" stroke-width="2.6"/></g>
  <g id="pupil">
    <path d="M-14 0C-14-21 13-23 14-2C16 17-11 21-14 0" fill="#ffebc4"/>
    <path d="M-12-1C-12-23 13-24 13-3C14 16-11 18-12-1" fill="url(#eyeLight)" stroke="#1b1020" stroke-width="1.7"/>
    <path d="M-15-8Q-2-26 13-11Q3-25-13-14L-18-16L-15-12L-19-12Z" fill="#241122"/>
    <ellipse cx="2" cy="-4" rx="9.4" ry="11.7" fill="#190f1c"/>
    <path d="M-7 8Q-2 13 6 8L2 7L-1 9L-3 6Z" fill="#ffce75"/>
    <circle cx="5" cy="-10" r="4.8" fill="#fff"/><circle cx="-6" cy="1" r="2.1" fill="#fffbd9"/>
  </g>
  <g id="petal" fill="#fff1b1"><path d="M0 0C-9-9-3-14 0-11C3-14 9-9 0 0"/></g>
  <g id="bloom"><use href="#petal"/><use href="#petal" transform="rotate(72)"/><use href="#petal" transform="rotate(144)"/><use href="#petal" transform="rotate(216)"/><use href="#petal" transform="rotate(288)"/><circle r="3.5" fill="#f89537"/></g>
</defs>
<g id="tail">
 <use href="#tailEdge" fill="url(#sable)" stroke="#2d1829" stroke-width="4"/>
 <g clip-path="url(#rings)" fill="url(#coal)">
  <path d="M11 158Q23 107 80 119L51 88L-12 103Z M13 170Q29 125 79 127L86 144Q38 144 33 189Z M49 196Q47 164 89 143L105 151Q75 166 79 203Z"/>
  <path fill="#ffc489" d="M9 151Q12 120 48 116L40 120L49 120Q22 128 9 151 M35 176Q44 149 76 144L57 154L61 154Z M18 131L15 116L61 95L69 110Q34 98 18 131" opacity=".78"/>
  <path d="M4 122Q17 181 53 174L50 178Q81 178 98 143L122 189L69 210L10 189Z" opacity=".27"/>
  <path d="M17 145Q24 163 52 150M52 176L69 158M21 111L36 108M43 180L47 166" fill="none" stroke="#fff9a3" stroke-width="1.3" opacity=".48"/>
 </g>
</g>
<path d="M101 173Q83 188 87 198Q87 206 111 207Q124 206 129 193L144 188Q149 206 159 206Q185 208 187 199Q188 184 171 181L174 159Z" fill="url(#coal)" stroke="#23172a" stroke-width="4"/>
<path d="M98 203Q87 196 102 195M108 204Q96 197 109 196M164 205Q166 194 175 197M173 204Q176 194 183 199" stroke="#945a44" stroke-width="2.8" fill="none"/>
<g id="breath">
 <path d="M104 121Q68 152 91 188Q119 203 166 192L181 184Q182 135 157 119Z" fill="url(#coat)" stroke="#21172b" stroke-width="4"/>
 <path d="M107 128L140 166L174 132L174 142L128 188L119 184L133 172L99 142Z" fill="#a1c3bf"/><path d="M105 142L136 172L169 138M91 181Q134 198 179 179" fill="none" stroke="#6cb5bb" stroke-width="2"/>
 <path d="M90 165Q134 176 179 159L180 175Q130 193 89 179Z" fill="#a93a30" stroke="#492132" stroke-width="2"/>
 <path d="M90 171Q124 183 177 165" fill="none" stroke="#ffb434" stroke-width="3"/>
 <path d="M161 144Q174 123 202 107L215 145L182 162Z" fill="url(#coat)" stroke="#25172b" stroke-width="3"/>
 <path d="M190 119L198 111L213 145L204 149Z" fill="#80b2b5"/>
 <path id="reach" d="M202 120C207 100 222 105 223 94Q222 80 231 81Q237 85 239 92Q242 85 249 93Q252 86 257 91Q264 86 266 95Q265 115 247 119Q230 122 211 140Z" fill="url(#coal)" stroke="#2e1729" stroke-width="3.4"/>
 <path d="M229 87Q236 105 246 102M261 94Q261 104 249 106M256 92L252 100" fill="none" stroke="#eea363" stroke-width="3"/>
 <path d="M99 115Q73 115 62 99Q41 105 55 123Q65 143 94 135Q75 147 66 156L87 166L101 142Z" fill="url(#silk)" stroke="#42162a" stroke-width="3"/>
 <use href="#bloom" transform="translate(69 122) scale(.62)"/>
 <path d="M88 117Q78 131 103 141Q155 162 190 131L182 116Q113 134 88 117Z" fill="url(#silk)" stroke="#47172c" stroke-width="3"/>
 <path d="M97 133Q126 149 170 134" fill="none" stroke="var(--edge)" stroke-width="3"/>
 <use href="#bloom" transform="translate(116 139) scale(.55)"/>
 <g transform="translate(154 148)"><circle r="10.5" fill="url(#gold)" stroke="#5a2931" stroke-width="2.4"/><path d="M-9 2H9M0 4V10" stroke="#6e3031" stroke-width="2"/><circle cy="4" r="2.6" fill="#4f2225"/><circle cx="4" cy="-5" r="2" fill="white"/></g>
 <path d="M104 142C76 135 65 161 84 174Q105 184 122 165" fill="url(#coat)" stroke="#211325" stroke-width="3"/>
 <path d="M96 153Q95 167 112 172" stroke="#abd4c6" fill="none" stroke-width="5"/>
 <path d="M101 156Q121 136 125 151Q137 148 135 155Q144 159 134 166Q115 181 101 156Z" fill="url(#coal)" stroke="#261424" stroke-width="2.7"/><path d="M125 151L119 156M134 155L129 160" stroke="#a86245" stroke-width="2"/>
 <g id="head">
  <use href="#ear"/><use href="#ear" transform="translate(277 -3) scale(-1 1)"/>
  <path d="M81 56Q89 30 120 28L113 20L132 23Q125 20 130 14Q138 20 156 24L158 18Q184 24 199 55L202 48Q210 59 211 73L219 68L216 83L222 80Q224 100 204 112L211 113Q194 130 163 132Q101 142 75 115L81 115Q57 106 57 85L64 89L63 73L69 78Q69 63 81 47Z" fill="url(#sable)" stroke="#361e2a" stroke-width="4"/>
  <path d="M74 67L79 56L82 63Q88 40 110 35L103 42Q123 28 144 32L135 26L150 30L161 26Q185 35 195 57L187 52L191 60Q137 34 74 67Z" fill="#ffbf7b" opacity=".74"/>
  <path d="M134 30L129 26M122 41L112 46M93 54L87 65M176 39Q198 52 200 67M200 54L206 66" stroke="#ffdf97" fill="none" stroke-width="2.7"/>
  <path d="M75 85Q89 58 115 61Q138 63 149 83Q163 54 185 56Q195 56 210 80L215 76L212 90L219 88Q216 105 193 114L201 115Q184 131 150 131Q119 137 88 117L96 117Q67 111 62 92L71 96L67 82Z" fill="url(#cream)"/>
  <path d="M73 93Q81 89 86 80C103 55 128 65 145 84Q149 92 133 100C113 119 91 109 80 99L74 99L79 96Z M157 81Q182 44 202 77L214 88L208 88L212 93Q195 111 173 100L157 94Z" fill="url(#coal)"/>
  <path d="M95 66Q100 53 115 55Q127 55 129 61Q116 59 95 66M167 54Q179 42 192 59Q180 54 167 58" fill="#fff5cb"/>
  <g id="eyes"><g id="look"><use href="#pupil" transform="translate(118 88)"/><use href="#pupil" transform="translate(182 82) scale(.92 .96)"/></g></g>
  <path id="smileEyes" d="M105 90Q115 73 129 88M172 82Q181 68 192 81" fill="none" stroke="#fff1bb" stroke-width="4"/>
  <path d="M127 106Q125 97 141 94Q150 86 164 91Q181 97 174 106Q166 124 152 123Q136 125 127 106Z" fill="#fff6d6"/>
  <path d="M145 105Q154 112 166 102Q164 119 156 119Q149 119 145 105Z" fill="#621f31"/><path d="M151 115Q157 110 162 114Q156 122 151 115" fill="#ff7b75"/>
  <path d="M155 99Q152 110 140 105M155 99Q159 107 168 102" fill="none" stroke="#331c28" stroke-width="2.5"/>
  <path d="M143 94C140 87 164 83 165 91Q165 96 155 100Q148 101 143 94" fill="#301d2a"/><path d="M148 91Q151 89 156 89" fill="none" stroke="#dcafa2" stroke-width="2.6"/>
  <path d="M83 101Q94 98 105 106Q95 115 83 101M191 100Q198 91 206 94Q199 105 191 100" fill="#f29184" opacity=".93"/>
  <path d="M90 103L87 106M95 105L92 108M101 105L98 109M196 97L195 99M201 96L200 98" stroke="#dd635f" stroke-width="1.5"/>
  <path d="M87 97L51 94M85 101L55 108M204 89L230 81M205 93L229 94" stroke="#ffedbf" stroke-width="1.7"/>
  <g transform="translate(96 43) rotate(-18)">
   <path d="M0 0Q-16-28-38-19Q-37 1-10 1Q-31 10-27 22Q-6 21 0 0" fill="url(#silk)" stroke="#51203a" stroke-width="3"/>
   <path d="M-33-16L-4-1L-23 15" fill="none" stroke="var(--fold)" stroke-width="2"/>
   <circle r="13" fill="var(--silk)" stroke="var(--fold)" stroke-width="2"/>
   <use href="#bloom" class="pin pin0"/><path class="pin pin1" d="M-7-7Q0-12 5-3Q9 4 7 8Q-7 9-7-7M2-5L6-10L8-3Z" fill="#fffac1"/>
   <path class="pin pin2" d="M0-11L3-4L11-3L6 2L7 10L0 6L-8 10L-6 2L-11-3L-4-4Z" fill="#fff5b1"/>
   <path class="pin pin3" d="M0-11Q-5 0 10 1A10 10 0 1 1 0-11" fill="#fff4c3"/>
  </g>
 </g>
</g></svg>`;

export function raccoon(el) {
  el.innerHTML = fur;
  const part = id => el.querySelector('#' + id);
  const head = part('head'),
    eyes = part('eyes'),
    smile = part('smileEyes'),
    look = part('look');
  const breath = part('breath'),
    tail = part('tail'),
    reach = part('reach');
  let coat = -1,
    closed;
  return (style, tilt, blink, lift, wave, joy, kick) => {
    if (style !== coat) {
      coat = style;
      ['--silk', '--fold', '--edge'].forEach((p, i) => el.style.setProperty(p, crew[coat][i + 1]));
      el.querySelectorAll('.pin').forEach(n => (n.style.display = n.classList.contains('pin' + coat) ? '' : 'none'));
    }
    if (closed !== (blink || joy > 0.15)) {
      closed = blink || joy > 0.15;
      eyes.style.display = closed ? 'none' : '';
      smile.style.display = closed ? '' : 'none';
    }
    head.style.transform = `rotate(${tilt * 5 - 5 - joy * 8}deg) translateY(${-joy * 4}px)`;
    look.style.transform = `translate(${tilt * 3}px,-3px)`;
    breath.style.transform = `translateY(${lift - joy * 8 + kick * 4}px) scale(${1 + kick * 0.04},${1 - kick * 0.065})`;
    reach.style.transform = `rotate(${-kick * 16}deg)`;
    tail.style.transform = `rotate(${wave * 4 + joy * 16}deg)`;
  };
}
