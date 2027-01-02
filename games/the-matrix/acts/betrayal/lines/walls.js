// Inside the Walls (4878–5108 s)
export default {

  // Search
  'search.1': { who: 'brown', text: "Where have they gone?", emo: 'cold', int: 0.6, dir: "Flat, mechanical puzzlement." },
  'search.2': { who: 'morpheus', text: "Down. Slowly. Not a sound.", emo: 'whisper', int: 0.6, dir: "The faintest whisper in the dark." },
  'search.3': { who: 'trinity', text: "Hold still. They're right outside.", emo: 'whisper', int: 0.6, dir: "Breath against his ear.", to: "neo" },
  'slip.1': { who: 'cypher', text: "My foot slipped.", emo: 'pained', int: 0.6, dir: "A strangled grunt as he slips." },
  'slip.2': { who: 'morpheus', text: "Quiet.", emo: 'whisper', int: 0.8, dir: "Fierce hiss.", to: "cypher" },
  'cough.1': { who: 'cypher', text: "I can't... the dust...", emo: 'pained', int: 0.7, dir: "Choking it back, throat full of grit." },
  'cough.2': { who: 'cypher', text: "Ah... ahh... I am sorry!", emo: 'desperate', int: 0.9, dir: "Gasping build-up he can no longer hold back, breaking into a ragged apology." },

  // Discovered
  'found.1': { who: 'smith', text: "Inside the walls.", emo: 'cold', int: 0.7, dir: "Soft, almost pleased realisation." },
  'found.2': { who: 'swat', text: "The walls! They're hiding in the walls!", emo: 'shouting', int: 1.0, dir: "Full-throated alarm.", actor: "cop0" },
  'fire.1': { who: 'trinity', text: "Neo, shoot back!", emo: 'shouting', int: 0.9, dir: "Yelling through the gunfire.", to: "neo" },
  'fire.2': { who: 'apoc', text: "Keep them off the plaster!", emo: 'shouting', int: 0.8, dir: "Shouted from below." },

  // Agent
  'grab.1': { who: 'cypher', text: "Agent! It's an Agent!", emo: 'panicked', int: 1.0, dir: "Shrill terror." },
  'grab.2': { who: 'neo', text: "Can't... breathe...", emo: 'pained', int: 0.9, dir: "Strangled, fingers crushing his throat." },

  // Sacrifice
  'go.1': { who: 'trinity', text: "Morpheus!", emo: 'desperate', int: 0.9, dir: "Crying out through the broken wall." },
  'go.2': { who: 'morpheus', text: "Get Neo out! Only he matters!", emo: 'commanding', int: 1.0, dir: "Straining with every muscle while pinning Smith.", to: "trinity" },
  'go.3': { who: 'neo', text: "Morpheus, no! Stop!", emo: 'desperate', int: 1.0, dir: "Anguished; the prophecy is coming true." },
  'go.4': { who: 'morpheus', text: "Trinity! Now! Go!", emo: 'shouting', int: 1.0, dir: "An order that allows no argument." },
  'go.5': { who: 'trinity', text: "Move! Everybody down!", emo: 'desperate', int: 0.9, dir: "Forcing herself to obey." },
  'go.6': { who: 'neo', text: "We can't just abandon him!", emo: 'pleading', int: 0.9, dir: "Protesting as she drags him.", to: "trinity" },
  'go.7': { who: 'trinity', text: "We don't have a choice!", emo: 'grieving', int: 0.9, dir: "Torn apart, shouting through it.", to: "neo" },

  // Basement
  'base.1': { who: 'swat', text: "Gas! Gas out!", emo: 'shouting', int: 0.8, dir: "Muffled behind a gas mask.", actor: "gas0" },
  'base.2': { who: 'trinity', text: "The drain! Help me lift this!", emo: 'urgent', int: 0.9, dir: "Coughing through smoke, commanding." },
  'base.4': { who: 'trinity', text: "Cypher! Move it!", emo: 'shouting', int: 0.9, dir: "Yelling back into the smoke." },

  // Duel
  'meet.1': { who: 'smith', text: "The legendary Morpheus. At last.", emo: 'smug', int: 0.7, dir: "Silky contempt, savouring each syllable even in a chokehold.", to: "morpheus" },
  'meet.2': { who: 'morpheus', text: "And what do they call you?", emo: 'cold', int: 0.7, dir: "Strained through clenched effort.", to: "smith" },
  'meet.3': { who: 'smith', text: "Smith. Agent Smith.", emo: 'cold', int: 0.7, dir: "Precise, offended pride.", to: "morpheus" },
  'meet.4': { who: 'morpheus', text: "Hard to tell one machine from another.", emo: 'disgusted', int: 0.8, dir: "Contempt spat back.", to: "smith" },
  'duel.1': { who: 'smith', text: "You cannot win this.", emo: 'menacing', int: 0.7, dir: "Calm mid-fight, not even winded.", to: "morpheus" },
  'duel.2': { who: 'morpheus', text: "I only have to keep you busy.", emo: 'determined', int: 0.9, dir: "Defiant, breathing hard.", to: "smith" },
  'duel.3': { who: 'smith', text: "Is that the best your kind can offer?", emo: 'smug', int: 0.7, dir: "Mocking after taking a blow.", to: "morpheus" },
  'take.1': { who: 'smith', text: "He's yours.", emo: 'cold', int: 0.7, dir: "Indifferent dismissal to the waiting soldiers." },
  'take.2': { who: 'tank', text: "No!", emo: 'desperate', int: 1.0, dir: "A helpless cry at the monitors." },
};
