// Hand-built SVG portraits for the volunteers.
const SKIN = [['#f6d2b8', '#e0a98a'], ['#eebd94', '#d39a70'], ['#d49a6c', '#b67a50'], ['#a8714a', '#8a5836'], ['#7a4c30', '#5e3822']];

export function portrait(look, mood = 0.6) {
  const [sk, sh] = SKIN[look.skin] || SKIN[1];
  const hair = look.hair, ink = '#2b1a12';
  const happy = mood > 0.55, sad = mood < 0.35;
  let back = '', front = '', top = '';
  switch (look.style) {
    case 'long': back = `<path d="M24 44C20 14 80 14 76 44L80 84H20Z" fill="${hair}"/>`; front = `<path d="M30 42C30 22 70 22 70 42C60 40 52 32 50 28C46 36 38 40 30 42Z" fill="${hair}"/>`; break;
    case 'bob': back = `<path d="M25 62C20 16 80 16 75 62Z" fill="${hair}"/>`; front = `<path d="M29 44C28 20 72 20 71 44C66 34 56 30 44 34C38 36 33 38 29 44Z" fill="${hair}"/>`; break;
    case 'bun': back = `<circle cx="50" cy="17" r="10" fill="${hair}"/>`; front = `<path d="M29 44C27 20 73 20 71 44C66 32 34 32 29 44Z" fill="${hair}"/>`; break;
    case 'pony': back = `<path d="M66 26C90 26 86 60 78 70C78 54 74 44 66 40Z" fill="${hair}"/>`; front = `<path d="M29 44C27 20 73 20 71 44C64 34 50 30 29 44Z" fill="${hair}"/>`; break;
    case 'curly': back = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const a = Math.PI * (0.9 + i * 0.15); return `<circle cx="${50 + Math.cos(a) * 22}" cy="${42 + Math.sin(a) * 22}" r="10" fill="${hair}"/>`; }).join('');
      front = [34, 42, 50, 58, 66].map((x, i) => `<circle cx="${x}" cy="${30 - (i % 2) * 3 - (i === 2 ? 3 : 0)}" r="8" fill="${hair}"/>`).join(''); break;
    case 'short': front = `<path d="M29 44C26 18 74 18 71 44C69 36 66 32 60 31C52 35 40 34 35 32C32 35 30 39 29 44Z" fill="${hair}"/>`; break;
    case 'bald': front = `<path d="M29 48C28 40 30 36 32 35L33 48ZM71 48C72 40 70 36 68 35L67 48Z" fill="${hair}"/>`; break;
  }
  if (look.hat === 'helmet') top = `<path d="M26 36C26 10 74 10 74 36Z" fill="#f4f1e8" stroke="${ink}" stroke-width="2"/><path d="M18 37Q50 30 82 37Q50 42 18 37Z" fill="#e2dccb" stroke="${ink}" stroke-width="2"/><path d="M45 18h10v9l-5 4-5-4Z" fill="#d9302a"/>`;
  if (look.hat === 'cap') top = `<path d="M28 36C28 14 72 14 72 36Z" fill="#c8312a" stroke="${ink}" stroke-width="2"/><path d="M48 34Q72 30 86 38Q66 40 48 37Z" fill="#9c221d" stroke="${ink}" stroke-width="2"/><circle cx="50" cy="27" r="4" fill="#ffd23f"/>`;
  if (look.hat === 'akubra') top = `<path d="M32 34L35 14Q50 20 65 14L68 34Z" fill="#9a6a42" stroke="${ink}" stroke-width="2"/><path d="M33 28H67V33H33Z" fill="#4a2e1c"/><path d="M12 33Q50 44 88 33Q86 28 70 31Q50 35 30 31Q14 28 12 33Z" fill="#86592f" stroke="${ink}" stroke-width="2"/>`;
  const mouth = happy ? `<path d="M42 60Q50 69 58 60Z" fill="#7a2a20" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>`
    : sad ? `<path d="M43 64Q50 58 57 64" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`
      : `<path d="M43 61Q50 65 57 61" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`;
  const brow = sad ? 'M37 43L45 40M63 43L55 40' : happy ? 'M37 41Q41 38 45 41M55 41Q59 38 63 41' : 'M37 42H45M55 42H63';
  return `<svg viewBox="0 0 100 100" class="face" aria-hidden="true" style="border-radius:50%;overflow:hidden">
<circle cx="50" cy="50" r="50" fill="${happy ? '#f7d774' : sad ? '#b9c4cf' : '#cfe0b4'}"/>
${back}
<path d="M14 100C14 78 30 74 50 74S86 78 86 100Z" fill="#f2b51d" stroke="${ink}" stroke-width="2"/>
<path d="M18 90H82" stroke="#eef2f0" stroke-width="5"/><path d="M40 75L50 88L60 75" fill="#d99a10" stroke="${ink}" stroke-width="2"/>
<rect x="43" y="62" width="14" height="16" fill="${sh}"/>
<circle cx="30" cy="50" r="5" fill="${sh}"/><circle cx="70" cy="50" r="5" fill="${sh}"/>
<path d="M30 44C30 24 70 24 70 44V52C70 66 60 73 50 73S30 66 30 52Z" fill="${sk}" stroke="${ink}" stroke-width="2"/>
${look.beard ? `<path d="M30 52C32 70 42 76 50 76S68 70 70 52C66 60 60 57 50 57S34 60 30 52Z" fill="${hair}"/>` : ''}
<ellipse cx="38" cy="56" rx="4" ry="2.5" fill="#ff7a6a" opacity=".3"/><ellipse cx="62" cy="56" rx="4" ry="2.5" fill="#ff7a6a" opacity=".3"/>
${front}
<path d="${brow}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="41" cy="48" r="2.8" fill="${ink}"/><circle cx="59" cy="48" r="2.8" fill="${ink}"/>
<path d="M50 49Q47 55 51 55" fill="none" stroke="${sh}" stroke-width="2.4" stroke-linecap="round"/>
${mouth}
${look.tache || look.beard ? `<path d="M40 59Q45 54 50 57Q55 54 60 59Q55 61 50 59Q45 61 40 59Z" fill="${hair}"/>` : ''}
${look.glasses ? `<g fill="none" stroke="${ink}" stroke-width="2"><circle cx="41" cy="48" r="6.5"/><circle cx="59" cy="48" r="6.5"/><path d="M47.5 48h5"/></g>` : ''}
${top}</svg>`;
}

// Dot, the voice on the radio.
export const DOT = { skin: 1, hair: '#8c8c94', style: 'curly', hat: 'none', glasses: 1 };
