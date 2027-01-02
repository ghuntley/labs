import lines from './lines/invitation.js';
// PLACEHOLDER
export default { id: 'invitation', lines, stages: ['meadow'], cast: ['shrek'], scenes: [
  { id: 'start', title: "The Royal Invitation", film: [450, 570], stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); await g.say('intro.1'); await g.reach('c', 'Walk to the marker');
  } },
] };
