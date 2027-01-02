// What a save means to the game that loads it.
export async function expectOf(d, C, Game) {
  const i = C.resumeAt(d), g = new Game(await C.loadScene(i));
  g.resume(d);
  return { scene: g.scene.id, cleared: C.countDone(d), describe: C.describe(d), step: g.si, mode: g.mode, line: g.line?.v || '', look: g.st.look, music: g.st.music, tags: { ...g.st.tags } };
}
