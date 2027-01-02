// How each mood shows in the seated body.
export { EXPRESS, moodOf, express } from '../fig/express.js';

const SEATED = {};
for (const [clip, list] of Object.entries({
  sitAngry: 'angry furious outraged shout irritated exasperated contempt defiant',
  sitLaugh: 'laugh joy excited',
  sitForward: 'urgent earnest pleading anxious curious incredulous surprise',
  sitSlouch: 'weary bored sad grief mellow dazed groan',
})) for (const n of list.split(' ')) SEATED[n] = clip;
export const sitTalk = mood => SEATED[mood] || 'sitTalk';
