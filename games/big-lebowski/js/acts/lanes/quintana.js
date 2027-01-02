// 6. Nobody Messes with Jesus (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "Nobody Messes with Jesus", set: 'alley', look: 'night', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
