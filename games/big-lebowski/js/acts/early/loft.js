// 10. Strongly Expressed (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "Strongly Expressed", set: 'loft', look: 'night', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
