// 18. Stay Out of Malibu (stand-in)
export default {
  standin: true,
  lines: `
#open
stranger [folksy | easygoing storyteller]: This part of the story is still being written.
`,
  scenes: [{
    id: 'open', title: "Stay Out of Malibu", set: 'chief', look: 'night', me: ['dude', 'start'],
    *run(g) { yield g.talk('open'); },
  }],
};
