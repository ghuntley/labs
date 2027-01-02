// Stand-in for a chapter nobody has staged yet: plays its dialogue on a bare stage.
import { chapter } from '../core/chapters.js';
import { VOICES, CAST } from '../core/vocab.js';
export function stub(id) {
  const C = chapter(id);
  return { id, stub: true, scenes: [{ id: 'stub', title: C.title, src: C.src[0], set: 'studio', async run(g) {
    const groups = Object.keys(g.lines), who = [...new Set(Object.values(g.lines).flat().map(l => l.as || VOICES[l.who]?.a).filter(k => CAST[k]))].slice(0, 6);
    if (!who.length) who.push('starr', 'barf');
    who.forEach((k, i) => { const a = (i / who.length - 0.5 + 0.5 / who.length) * 2.4; g.spawn(k, k, [Math.sin(a) * 3, 0, 3 - Math.cos(a) * 3 + 1], { face: [0, 2] }); });
    g.cam.shot('est'); g.title(C.title, C.blurb);
    await g.cut(async () => { for (const k of groups) await g.talk(k); if (!groups.length) await g.wait(2); });
  } }] };
}
