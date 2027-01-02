// 11. New Information (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "New Information", set: 'limo', look: 'day', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
