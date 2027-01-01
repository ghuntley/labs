// Exploded line drawing of the specimen, in the manner of a patent plate.
const NS = 'http://www.w3.org/2000/svg';

// Each part: [id, explode offset x,y, paths]. Drawn head-up around (0,0), mirrored where `m`.
const PARTS = [
  ['antennae', 0, -70, true, 'M8 -118 C 20 -170 60 -215 118 -238 M8 -118 C 14 -150 30 -175 44 -190'],
  ['jaws', 0, -48, false, 'M-22 -112 C -24 -136 24 -136 22 -112 C 20 -96 8 -88 0 -88 C -8 -88 -20 -96 -22 -112 Z M-14 -116 a6 9 0 1 0 0.1 0 M14 -116 a6 9 0 1 0 0.1 0 M-8 -92 L-12 -78 L-3 -86 M8 -92 L12 -78 L3 -86 M-14 -100 L-26 -90 L-30 -80 M14 -100 L26 -90 L30 -80'],
  ['shell', 0, -26, false, 'M0 -128 C 40 -128 66 -104 64 -80 C 62 -62 30 -58 0 -60 C -30 -58 -62 -62 -64 -80 C -66 -104 -40 -128 0 -128 Z M0 -118 C 32 -118 54 -100 53 -82 C 50 -70 26 -68 0 -69 C -26 -68 -50 -70 -53 -82 C -54 -100 -32 -118 0 -118 Z M-8 -108 C -30 -110 -36 -84 -18 -78 C -8 -76 -6 -96 -8 -108 Z M8 -108 C 30 -110 36 -84 18 -78 C 8 -76 6 -96 8 -108 Z'],
  ['wings', 0, 0, 'split', 'M4 -56 C 40 -60 62 -30 62 20 C 62 80 50 130 22 150 C 10 156 2 140 2 120 Z M10 -50 C 30 -10 34 60 22 146 M22 -50 C 44 -10 48 60 34 138 M36 -44 C 54 -6 56 50 46 120 M4 -40 C 20 -20 26 0 4 30 M14 0 L30 8 M18 30 L38 36 M20 60 L42 66 M22 90 L42 94 M40 20 L54 30 M44 60 L58 68 M42 100 L54 104'],
  ['gut', 0, 10, false, 'M0 -60 C 30 -60 44 -40 46 0 C 50 60 36 120 0 134 C -36 120 -50 60 -46 0 C -44 -40 -30 -60 0 -60 Z M-44 -10 Q0 0 44 -10 M-47 12 Q0 24 47 12 M-47 34 Q0 46 47 34 M-45 56 Q0 68 45 56 M-41 78 Q0 90 41 78 M-34 98 Q0 110 34 98 M-22 116 Q0 124 22 116 M0 -50 C 10 -30 -12 -10 0 10 C 14 30 -14 50 0 70 C 10 86 -6 100 0 112'],
  ['spiracles', 0, 10, true, 'M50 4 l10 -2 M52 26 l10 0 M51 48 l10 1 M48 70 l10 2 M42 92 l10 3 M66 0 l8 -4 M68 26 l9 0 M67 50 l9 2 M64 74 l8 4 M57 98 l8 6'],
  ['cerci', 0, 50, true, 'M8 128 L26 170 L16 126 M14 140 l6 -2 M18 150 l5 -2 M22 160 l3 -1'],
  ['legs', 0, 0, 'split', 'M30 -44 L62 -70 L84 -112 L96 -128 M62 -70 l-6 -6 M70 -86 l-8 -3 M76 -98 l8 2 M36 -14 L80 -18 L118 6 L138 14 M80 -18 l2 -9 M94 -9 l6 -8 M106 -1 l-3 9 M34 16 L78 44 L104 112 L112 140 M78 44 l8 -6 M86 64 l10 -2 M93 82 l-10 4 M99 98 l10 -1'],
];

export function blueprint() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-240 -320 480 560'); svg.setAttribute('class', 'blueprint'); svg.setAttribute('aria-hidden', 'true');
  const mk = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  mk('path', { d: 'M0 -320 V240 M-250 0 H250', class: 'axis' });
  mk('circle', { r: 200, class: 'axis' }); mk('circle', { r: 150, class: 'axis' });
  for (const [id, x, y, m, d] of PARTS) {
    const g = mk('g', { 'data-part': id, class: 'part' });
    const sides = m ? [1, -1] : [1];
    for (const s of sides) {
      const w = mk('g', { class: 'ex' }, g);
      const ox = m === 'split' ? (id === 'wings' ? 120 : 70) * s : id === 'spiracles' ? 26 * s : x, oy = id === 'wings' ? -20 : id === 'legs' ? 40 : y;
      w.style.setProperty('--x', ox + 'px'); w.style.setProperty('--y', oy + 'px');
      mk('path', { d, transform: s < 0 ? 'scale(-1 1)' : '', pathLength: 1 }, w);
    }
  }
  return svg;
}
export function highlight(svg, part) { for (const g of svg.querySelectorAll('.part')) g.classList.toggle('hot', g.dataset.part === part); }
