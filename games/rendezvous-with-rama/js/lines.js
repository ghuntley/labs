// Every spoken line of a chapter, in a fixed order. The index of a line here is
// its index in that chapter's voice pack.
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty'];
const num = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
const SAID = { 'NY, Rama': 'N Y, Rama' };
export const titleText = ch => `Chapter ${num(ch.n)}. ${SAID[ch.title] || ch.title}.`;

export function spoken(ch) {
  const out = [];
  const add = l => {
    if (l.fx) return;
    if (l.q !== undefined) { out.push(l); for (const a of l.a) a.r.forEach(add); return; }
    out.push(l);
  };
  if (ch.title) { ch.titleLine ||= { t: titleText(ch), m: 'title', title: 1 }; out.push(ch.titleLine); }
  for (const b of ch.beats) {
    b.intro.forEach(add);
    for (const r of b.radio || []) r.say.forEach(add);
    for (const t of b.tasks) { t.say.forEach(add); (t.after || []).forEach(add); }
    b.outro.forEach(add);
  }
  return out;
}
export const textOf = l => l.t ?? l.q;
export const whoOf = l => l.w || 'Narrator';
