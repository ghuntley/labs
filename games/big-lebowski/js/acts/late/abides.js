// 23. The Dude Abides (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "The Dude Abides", set: 'cliff', look: 'coast', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
