// Studio adapter for __SLUG__. Runs inside the game page, over its ?trailer=1 hook.
// Every member is optional. Delete what the generic defaults already get right:
//   studio probe tests/__SLUG__/v2/adapter.mjs --scene <id>
// The same file drives the untouched baseline and your overhauled game, so guard
// anything that moved (ctx.baseline is true under --baseline, ctx.engine is the kit engine).
export default async ctx => {
  // const { SCENES } = await ctx.import('js/campaign.js');

  return {
    slug: '__SLUG__',
    // title: 'Game Title',
    // query: 'trailer=1', tierParam: 'q', hook: '__TRAILER__',

    // Open one shot. shot.scene and shot.opts come from the shot list.
    async load(shot) {
      // return ctx.T.scene(shot.scene, { seed: shot.seed, ...shot.opts, hud: shot.hud });
      return ctx.generic.load(shot);
    },

    // step: (dt, { speed, draw }) => ctx.T.step(dt, speed),
    // skip: sec => ctx.T.skip(sec),

    // fn() returns { pos, look, fov, roll, focus, dof }. ctx.nativePose(p) converts to THREE vectors.
    // Return false to let studio drive the camera itself.
    // camera: fn => ctx.T.camera(fn && ((view, g, dt) => ctx.nativePose(fn(dt)))),

    // After adopting the kit, expose the engine if studio does not find it.
    // engine: () => ctx.view.engine,

    // Named characters for face close-ups and follow cameras. Give `root` and the head is found for you.
    // actors: () => [...ctx.view.figs].map(([id, f]) => ({ id, root: f.root, headBone: f.bone?.('head'), hero: id === ctx.g.p.id })),

    // Keep derived cameras out of walls.
    // clampCamera: (from, to) => ctx.view.clampCam(ctx.v3(from), ctx.v3(to)),

    // Every scene, for `studio survey`.
    // scenes: () => SCENES.map(s => ({ id: s.id, label: s.title, group: s.set, scene: s.id, at: 2 })),

    // Named triggers usable from shots and trailers: { "do": "wave" }
    actions: {},

    // Trailer audio. Without these, the hook's mix()/audio()/sfx()/music() and a voices.jsonl manifest are used.
    // audio: {
    //   lines: () => [...],                       // [{ id, text, speaker, file, offset, duration, byteOffset, byteLength }]
    //   voice: line => ({ file: 'assets/voice/c01.bin', byteOffset: 0, byteLength: 9000, text: '...' }),
    //   music: name => ({ file: `assets/audio/${name}.mp3`, bpm: 120 }),
    //   tracks: () => [{ id: 'theme', bpm: 120 }],
    // },
    // say: (line, { delay, env }) => {},          // lip sync; env holds 50 loudness values a second
  };
};
