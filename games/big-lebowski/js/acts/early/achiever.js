// 3. Achiever of the Year (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "Achiever of the Year", set: 'manor', look: 'day', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
