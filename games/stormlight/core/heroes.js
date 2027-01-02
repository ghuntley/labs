// Adult leads with a head of their own (js/hero.js). Only adults belong on this list.
export const HEROES = { Kaladin: 'kaladin', Dalinar: 'dalinar', Jasnah: 'jasnah' };

// Memories from more than a year and a half back may show someone younger, so they keep the kit's faces.
const RECENT = /^(One year|One and a half years|A year and a half|Fourteen months) ago$/;
const YOUNG = /\b(as a (child|boy|girl|youth)|teen|teenage|teenager|child|adolescent|little (boy|girl)|young (boy|girl))\b|^(boy|girl)\b/i;

/** Marks a look with its hero head when this appearance is of the grown person. */
export function heroOf(l, name, x = {}) {
  const hero = Object.hasOwn(HEROES, name) && HEROES[name];
  if (!hero || !l.parts?.includes('head') || l.kind || l.marble || (l.body !== 'm' && l.body !== 'f')) return l;
  if ((x.era && !RECENT.test(x.era)) || x.look === 'child' || YOUNG.test(x.note || '')) return l;
  return { ...l, hero };
}
