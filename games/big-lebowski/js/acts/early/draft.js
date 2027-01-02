// Placeholder staging while a chapter's dialogue is being voiced.
export const draft = (lines, set = 'bungalow') => ({
  lines,
  scenes: [{ id: 'draft', title: 'Draft', set, *run(g) { for (const id in g.ch.blocks) yield g.talk(id, new Proxy({}, { get: (o, k) => (k === 'cams' || k === 'keepCam' || k === 'free' || k === 'then' ? undefined : () => {}) })); } }],
});
