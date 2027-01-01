// What a line of orc_heard may say behind its numbers (../CONTRACT.md, "Sound"): one reader for the page, the film and the plays.
/** What may stand behind the numbers of a line, `late=0.004 below=800`: from where to where each goes. */
export const EXTRAS = { late: [0, 0.1], below: [20, 20000], above: [20, 20000], ring: [20, 20000], narrow: [0.5, 30], side: [-1, 1], in: [0, 10], out: [0, 10], long: [0.01, 60], who: [0, 4294967295] };
export function readWho(word) {
  return /^\d+$/.test(word) && Number(word) <= EXTRAS.who[1] ? Number(word) : null;
}
// A sound name cannot contain a space.
export const playKey = (name, who) => who === undefined ? name : `${name} ${who}`;

/** What stands behind the numbers of a line, or null if one of it can't be read. */
export function readExtras(words) {
  const out = {};
  for (const w of words) {
    const [, name, x] = /^([a-z]+)=(-?\d+(?:\.\d+)?)$/.exec(w) ?? [], range = Object.hasOwn(EXTRAS, name ?? '') ? EXTRAS[name] : null;
    if (!range || (name === 'who' && readWho(x) === null)) return null;
    out[name] = Math.max(range[0], Math.min(range[1], Number(x)));
  }
  return out;
}
