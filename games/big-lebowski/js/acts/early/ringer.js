// 8. The Ringer (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "The Ringer", set: 'freeway', look: 'night', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
