// 15. Is This Your Homework? (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "Is This Your Homework?", set: 'sellers', look: 'night', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
