// What clothes are made of. f: weave in kit/fabric.webp, r: roughness, m: metalness, s: sheen, k: family, w: wear, sc: weave scale.
// Families: 0 cloth, 1 leather, 2 hard, 3 metal, 4 skin, 5 lamp, 6 moving picture, 7 glass.
export const CLOTH = {
  cotton: { f: 'cotton', r: 0.86, s: 0.25 },
  shirt: { f: 'cotton', r: 0.74, s: 0.2, sc: 0.8 },
  jersey: { f: 'jersey', r: 0.9, s: 0.35 },
  wool: { f: 'wool', r: 0.84, s: 0.45 },
  suit: { f: 'wool', r: 0.7, s: 0.35, sc: 0.8 },
  stripe: { f: 'stripe', r: 0.7, s: 0.35 },
  tweed: { f: 'wool', r: 0.92, s: 0.55, sc: 2.2 },
  coat: { f: 'wool', r: 0.92, s: 0.6, sc: 1.8 },
  denim: { f: 'denim', r: 0.86, s: 0.2, w: 0.3 },
  canvas: { f: 'canvas', r: 0.9, s: 0.2, w: 0.15 },
  linen: { f: 'linen', r: 0.9, s: 0.25 },
  knit: { f: 'knit', r: 0.95, s: 0.6 },
  rag: { f: 'worn', r: 0.97, s: 0.5, w: 0.7 },
  rib: { f: 'rib', r: 0.95, s: 0.5 },
  plaid: { f: 'plaid', r: 0.9, s: 0.3 },
  print: { f: 'print', r: 0.86, s: 0.3 },
  nylon: { f: 'nylon', r: 0.58, s: 0.3 },
  tech: { f: 'jersey', r: 0.62, s: 0.5, sc: 0.7 },
  quilt: { f: 'quilt', r: 0.62, s: 0.3 },
  satin: { f: 'satin', r: 0.38, s: 0.8 },
  silk: { f: 'satin', r: 0.34, s: 0.7 },
  velvet: { f: 'satin', r: 0.9, s: 1 },
  leather: { f: 'leather', r: 0.56, k: 1, w: 0.15 },
  hide: { f: 'leather', r: 0.66, k: 1, w: 0.2, sc: 1.5 },
  suede: { f: 'leather', r: 0.75, s: 0.4, k: 1, w: 0.2 },
  rubber: { f: 'smooth', r: 0.62, k: 2 },
  plastic: { f: 'smooth', r: 0.36, k: 2 },
  gloss: { f: 'smooth', r: 0.16, k: 2 },
  shell: { f: 'smooth', r: 0.42, k: 2, w: 0.15 },
  metal: { f: 'metal', r: 0.32, m: 1, k: 3, c: '#b8bcc0' },
  gold: { f: 'metal', r: 0.3, m: 1, k: 3, c: '#d4a850' },
  gunmetal: { f: 'metal', r: 0.42, m: 1, k: 3, c: '#4a4d52' },
  lamp: { f: 'smooth', r: 0.4, k: 5 },
  screen: { f: 'jersey', r: 0.6, s: 0.4, k: 6, sc: 0.7 },
  glass: { f: 'smooth', r: 0.08, m: 0.6, k: 7, c: '#101820' },
  lens: { f: 'smooth', r: 0.05, k: 8, c: '#8090a0', o: 0.1 },
  thicklens: { f: 'smooth', r: 0.05, k: 8, c: '#a0b0b8', o: 0.22 },
  visor: { f: 'smooth', r: 0.05, k: 8, c: '#6080a0', o: 0.16 },
};
// Colours the game supplies: $dye, $trim and $lamp come from the wearer's fleet.
export function cloth(spec) {
  const [t, c, c2] = spec.split(':'), b = CLOTH[t] || CLOTH.cotton;
  return { k: 0, m: 0, s: 0, sc: 1, w: 0.08, ...b, c: c || b.c || '#444444', c2: c2 || c || b.c || '#444444' };
}
