// 7. High and Dry (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "High and Dry", set: 'bungalow', look: 'day', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
