// The exact place a player left off, kept on this device beside the campaign
// save. The save holds the beat; the bookmark adds the line, the choices made
// since that beat began, work done inside an objective and where they stood.
// It only applies to the save it was written with.
export const KEY = 'forever-war.mark-v1';
const sig = d => Object.keys(d).sort().map(k => `${k}=${d[k]}`).join(',');

export class Bookmarks {
  constructor(store) { this.store = store; this.mem = null; }
  read() {
    if (this.mem) return this.mem;
    try { this.mem = JSON.parse(this.store?.getItem(KEY) || 'null'); } catch { this.mem = null; }
    return this.mem;
  }
  write(save, mark) {
    if (!mark) return;
    this.mem = { ...mark, sig: sig(save) };
    try { this.store?.setItem(KEY, JSON.stringify(this.mem)); } catch { /* kept in memory */ }
  }
  clear() { this.mem = null; try { this.store?.removeItem(KEY); } catch { /* nothing stored */ } }
  // The bookmark for this save, or null when it belongs to another.
  find(save, chapters) {
    const m = this.read(), ch = chapters[save.ch];
    return m && ch && m.id === ch.id && m.bi === save.beat && m.sig === sig(save) ? m : null;
  }
}

// A few words on where a bookmark leads.
export function whereabouts(ch, bi) {
  for (let i = bi; i < ch.beats.length; i++) {
    const b = ch.beats[i];
    if (b.k === 'do' || b.k === 'ride') return i === bi ? b.text : 'In conversation';
    if (b.k === 'task' || b.k === 'cmd') return i === bi ? b.title : 'In conversation';
    if (b.k === 'transit') return i === bi ? `Crossing to ${b.to}` : 'In conversation';
    if (i > bi && (b.k === 'scene' || b.k === 'vista')) break;
  }
  return 'In conversation';
}
