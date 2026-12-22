// Shared, resolution independent HUD pictograms.
const paths = {
  audio: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',
  full: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  play: 'M6 4q0-2 2-1l13 8q1 1 0 2L8 21q-2 1-2-1Z',
  reset: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
  undo: 'M9 4L3 10l6 6 M3 10h11q7 0 7 9',
  quests: 'M8 5H5v16h14V5h-3M9 3h6v4H9z M8 13l3 3 5-6',
  nose: 'M5 18Q6 9 12 2q6 7 7 16l-1 2q-6 3-12 0Z M6 17q6 3 12 0',
  body: 'M9 3h6v4q3 2 3 5v8q-6 3-12 0v-8q0-3 3-5Z M6 13h12 M6 18h12 M9 6h6',
  fins: 'M3 17L16 4h4v15H3Z M16 5v14 M17 16l4 5',
  fuel: 'M12 2q-1 5-5 8-7 8 4 12-4-5 2-9 0 4 3 4 3-4 1-7 8 9-2 12 M12 2q4 3 3 7',
  nozzle: 'M6 3h12v5H6z M8 8l2 5h4l2-5 M10 13q-4 2-5 7 7 3 14 0-1-5-5-7Z',
  paint: 'M4 4h14v7H4z M18 7h3v6l-9 2v2 M10 17h4v5h-4z',
  chores: 'M8 18C-3 6 15 6 20 3q3 20-12 15Zm-5 4L15 10',
  kitchen: 'M6 14a5 5 0 1 1 2-9 5 5 0 0 1 8 0 5 5 0 1 1 2 9v7H6z M6 17h12',
  fuellab: 'M8 2h8M9 3v7L3 20q0 2 2 2h14q2 0 2-2l-6-10V3 M7 14h10',
  laptop: 'M4 4h16v12H4z M4 16l-3 4h22l-3-4',
  shop: 'M4 10v11h16V10 M2 10l3-7h14l3 7Q20 14 17 10Q14 14 12 10Q10 14 7 10Q4 14 2 10Z M9 21v-6h6v6',
  rocket: 'M8 15C8 9 15 3 22 2q-1 11-13 14Z M10 10l-4-1-4 5 5 1 M14 15l1 4-5 4-1-6 M6 18l-3 3 M16 7a1 1 0 1 0 1 1',
  pump: 'M5 3h14M12 3v5M9 8h6v13H9z M5 21h14M15 18q6 0 6-6V8',
  water: 'M12 2Q5 11 5 15a7 7 0 1 0 14 0q0-4-7-13Z M9 15q0 2 2 3',
  camera: 'M3 5h12v14H3zM15 10l7-4v12l-7-4Z',
  wing: 'M2 20l5-6h4l4-11 7 17z',
  check: 'M4 12l5 5L20 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4M11 5l-7 7 7 7',
  rotate: 'M6 8q-4 1-4 4a10 5 0 1 0 20 0q0-3-5-4M6 4v5H1M12 5v14',
  close: 'M5 5l14 14M19 5 5 19',
  chute: 'M2 13a10 10 0 0 1 20 0z M8 13q0-10 4-10t4 10 M2 13l10 9 10-9M8 13l4 9 4-9',
  chip: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',
  mow: 'M4 19a2 2 0 1 1 4 0 2 2 0 0 1-4 0M15 19a2 2 0 1 1 4 0 2 2 0 0 1-4 0M4 16l1-4h13l3 4M9 12V8h6v4M18 13l3-10h-4',
  trash: 'M3 6h18M8 5V3h8v2M5 7l2 14h10l2-14M10 10v7m4-7v7',
  paper: 'M4 7H2v13h18q2 0 2-2V4H6v15M10 8h8m-8 4h8m-8 4h4',
  garage: 'M2 9l10-6 10 6M4 9v12h16V9M7 13h10m-10 4h10',
  up: 'M5 10l7-7 7 7M12 3v16M4 21h16',
  bolt: 'M14 2L4 14h7l-1 8 10-12h-7Z',
};
export function icon(name, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name === 'play' || name === 'bolt' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name] || paths.rocket}"/></svg>`;
}
// Small catalogue renders; transparent 2x artwork, independent of the main camera.
const previews = new Map();
export function partPreview(kind, part) {
  if (previews.has(part.id)) return previews.get(part.id);
  const c = document.createElement('canvas');
  c.width = c.height = 120;
  const ctx = c.getContext('2d'),
    id = part.id;
  const rgb = part.color ? '#' + part.color.toString(16).padStart(6, '0') : '#e9ebe2';
  ctx.translate(60, 60);
  ctx.rotate(kind === 'fins' ? -0.23 : 0.32);
  const draw = (shape, paint) => {
    const path = new Path2D(shape);
    ctx.fillStyle = paint;
    ctx.fill(path);
    ctx.strokeStyle = '#ffffff4f';
    ctx.lineWidth = 1.3;
    ctx.stroke(path);
  };
  const shade = (color, w) => {
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    [
      [0, '#ffffff00'],
      [0.25, '#ffffff92'],
      [0.4, '#ffffff00'],
      [0.85, '#04132c75'],
      [1, '#ffffff29'],
    ].forEach(([p, v]) => g.addColorStop(p, v));
    ctx.fillStyle = color;
    ctx.fillRect(-w, -70, w * 2, 140);
    ctx.fillStyle = g;
    ctx.fillRect(-w, -70, w * 2, 140);
  };
  const solid = (path, col, w) => {
    ctx.save();
    ctx.clip(new Path2D(path));
    shade(col, w);
    ctx.restore();
  };
  if (kind === 'nose') {
    let outline = 'M-29 30Q-29 -6 0 -48Q29 -6 29 30Q0 44 -29 30';
    if (id === 'paper') outline = 'M-30 34L0 -46L30 34Q0 47 -30 34';
    if (id === 'cap') outline = 'M-34 21Q-35 -5 0 -34Q35 -5 34 21Q0 36 -34 21';
    if (id === 'titanium') outline = 'M-23 32V-14Q-22 -34 0 -44Q22 -34 23 -14V32Q0 45 -23 32';
    if (id === 'fiberglass') ctx.scale(0.78, 1.1);
    solid(outline, rgb, 34);
    if (id === 'cap') draw('M-34 20Q0 33 34 20L34 27Q0 41 -34 27Z', '#c0c5c4');
    if (id === 'titanium') draw('M-23 0Q0 5 23 0V9Q0 14 -23 9Z', '#eca33c');
  } else if (kind === 'body') {
    const water = part.kind === 'water',
      tall = !!part.hasStage;
    const outline = water
      ? 'M-20 -37Q0 -47 20 -37L20 16Q18 27 7 33V43H-7V33Q-18 27 -20 16Z'
      : 'M-17 -43Q0 -48 17 -43V43H-17Z';
    if (id === 'soda500') ctx.scale(0.92, 0.84);
    solid(outline, water ? '#859c9a' : '#e3e2df', 20);
    solid('M-20 -23H20V3H-20Z', water ? '#db382a' : '#feaf37', 20);
    if (id === 'tandem') solid('M-20 6H20V14H-20Z', '#b4b5b3', 20);
    if (tall) solid('M-17 13H17V19H-17Z', '#303b43', 17);
    if (part.sideBoosters)
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(20 * s, 14);
        solid('M-8 31V-20L0 -35L8 -20V31Z', '#f7ece0', 8);
        ctx.restore();
      }
  } else if (kind === 'fins') {
    draw('M-31 27L12 -42L34 -38L33 36L-31 33Z', '#6c5c49');
    draw(`M-36 29L-33 ${part.tier > 1 ? 11 : -4}L16 -42L18 30Z`, rgb);
    draw('M16 -42L29 -37L29 35L18 30Z', '#ffffff47');
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = '#150f0644';
      ctx.fillRect(-32 + i * 6, 29, 2, 4);
    }
  } else if (kind === 'fuel') {
    if (part.mode === 'water') solid('M0 -43Q-54 34 0 42Q54 34 0 -43', id === 'water' ? '#1eaeed' : '#db6738', 25);
    else {
      solid('M-25 33Q-26 44 0 43Q26 44 25 33V-30Q0 -48 -25 -30Z', part.mode === 'solid' ? '#d8ae70' : '#eaf0f6', 25);
      solid('M-25 -18Q0 -12 25 -18V18Q0 25 -25 18Z', id === 'hyper' ? '#d93c25' : '#3384c8', 25);
      draw('M-25 -30Q0 -11 25 -30Q0 -48 -25 -30', '#626367');
    }
  } else {
    const cork = id === 'cork';
    solid('M-27 -24L-15 -6H15L27 -24V-32H-27Z', '#d4dce1', 26);
    solid(
      cork ? 'M-20 -11L-14 27H14L20 -11Z' : 'M-12 -9Q-29 10 -31 34Q0 45 31 34Q29 10 12 -9Z',
      cork ? '#c79362' : '#78828d',
      31,
    );
    solid('M-19 -15H19V-6H-19Z', part.hasChute ? '#ff6338' : '#c9b99c', 19);
  }
  const src = c.toDataURL();
  previews.set(id, src);
  return src;
}
export function initIcons() {
  for (const el of document.querySelectorAll('[data-icon]'))
    el.innerHTML = icon(el.dataset.icon, el.dataset.size || 22);
  for (const el of document.querySelectorAll('.cat-tab,.hub-btn'))
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.cat || el.dataset.modal || 'rocket', 25));
}
