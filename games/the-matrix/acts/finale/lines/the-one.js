// Death and return. Spoken lines for chapter 'the-one'.
const L = (who, text, emo, int, dir, x = {}) => ({ who, text, emo, int, dir, ...x });
export default {
  'ambush.1': L('smith', 'Mister Anderson.', 'cold', 0.5, 'Barely a murmur from the dark doorway.'),
  'flat.1': L('trinity', 'No! Neo!', 'desperate', 1.0, 'A raw cry as the monitor flatlines.'),
  'flat.2': L('morpheus', 'This... this can\'t be happening.', 'grieving', 0.8, 'Stunned, faith collapsing; voice hollow.'),
  'flat.3': L('tank', 'He\'s flatlined. There\'s nothing.', 'grieving', 0.7, 'Numb disbelief.'),

  'check.1': L('smith', 'Make sure.', 'cold', 0.5, 'Curt order, gun still levelled.'),
  'check.2': L('brown', 'No pulse. He\'s finished.', 'cold', 0.4, 'Clinical and indifferent.'),
  'check.3': L('smith', 'Goodbye, Mister Anderson.', 'smug', 0.6, 'Quiet satisfaction, savouring the victory.'),

  'love.1': L('trinity', 'Neo...', 'tender', 0.6, 'A whisper at his ear, trembling.'),
  'love.2': L('trinity', 'I\'m done being afraid.', 'determined', 0.6, 'Soft but resolved, through tears.'),
  'love.3': L('trinity', 'The Oracle said I would fall in love. And that whoever I loved... would be the One.', 'tender', 0.7, 'Intimate, unhurried despite the chaos around her.'),
  'love.4': L('trinity', 'So don\'t you see? You can\'t be gone.', 'pleading', 0.8, 'Voice catching.'),
  'love.5': L('trinity', 'You can\'t be. Because I love you.', 'grieving', 0.9, 'Breaking open, every word meant.'),
  'love.6': L('trinity', 'Do you hear me, Neo? I love you.', 'desperate', 0.9, 'Closer, fiercer, a last appeal.'),
  'love.7': L('tank', 'Wait... I\'ve got a heartbeat!', 'awed', 0.9, 'Incredulous joy.'),
  'love.8': L('trinity', 'Now stand up.', 'commanding', 0.8, 'Low, certain, with steel in it.'),

  'stop.1': L('neo', 'No.', 'calm', 0.7, 'One quiet word of absolute refusal. No effort in it.'),
  'stop.2': L('smith', 'Impossible.', 'afraid', 0.7, 'A shaken whisper; the first crack in him.'),
  'how.1': L('tank', 'How is he doing that?', 'awed', 0.8, 'Mouth open at the screens.'),
  'how.2': L('morpheus', 'He is the One.', 'reverent', 0.9, 'Deep, hushed, fulfilled faith.'),

  'rage.1': L('smith', 'You are nothing!', 'furious', 1.0, 'All composure gone, screaming as he charges.'),
  'rage.2': L('smith', 'What are you?', 'afraid', 0.8, 'Backing away, bewildered.'),
  'rage.3': L('neo', 'Awake.', 'calm', 0.6, 'Simple and serene.'),
  'rage.4': L('neo', 'Free.', 'calm', 0.6, 'Simple and serene.'),
  'flee.1': L('jones', 'We should go.', 'afraid', 0.7, 'Terse, already turning to run.'),

  'emp.1': L('trinity', 'Neo! Now!', 'shouting', 1.0, 'Desperate cry over the Sentinels.'),
  'emp.2': L('tank', 'He\'s on the line! Fire it!', 'shouting', 1.0, 'At the top of his lungs.'),

  'wake.1': L('trinity', 'Neo?', 'tender', 0.6, 'In the sudden silence, hopeful and afraid.'),
  'wake.2': L('neo', 'I heard you.', 'tender', 0.6, 'Weak, warm, just waking.'),
  'wake.3': L('neo', 'I\'m here.', 'tender', 0.6, 'A breath and a smile.'),
  'wake.4': L('morpheus', 'Welcome home.', 'warm', 0.6, 'Quiet joy in the dark.'),
};
