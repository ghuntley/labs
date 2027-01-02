// Chapter 22: the lobby and the elevator shaft. Paraphrased dialogue.
export default {
  'enter.1': { who: 'trinity', text: "Elevators are past the checkpoint. Stay close.", emo: 'cold', int: 0.5, to: 'neo', dir: 'Low and even, walking, eyes forward.' },
  'enter.2': { who: 'tank', text: "Morpheus is up near the top floor. Make it quick.", emo: 'urgent', int: 0.6, radio: true, vo: true, dir: 'Tense operator in their ears.' },

  'guard.1': { who: 'guard', actor: 'guard1', text: "Sir, empty your pockets. Keys, coins, anything metal.", emo: 'weary', int: 0.3, to: 'neo', dir: 'Bored routine, said a thousand times today.' },
  'guard.2': { who: 'guard', actor: 'guard1', text: "Oh, hell...", emo: 'afraid', int: 0.9, to: 'neo', dir: 'Stunned exhale as the coat opens.' },
  'backup.1': { who: 'man', actor: 'guard4', name: 'Guard', text: "Backup! We need backup down here!", emo: 'panicked', int: 1.0, dir: 'Screaming into a radio, crouched behind a desk.' },

  'freeze.1': { who: 'soldier', text: "Hold it right there!", emo: 'shouting', int: 1.0, dir: 'Full-throated command over a rifle barrel.' },
  'wave.1': { who: 'trinity', text: "More coming through! Use the pillars!", emo: 'shouting', int: 0.9, to: 'neo', dir: 'Shouted over gunfire, controlled.' },
  'wave.2': { who: 'swat', name: 'Soldier', text: "Flank them! Move up the left side!", emo: 'shouting', int: 0.9, vo: true, dir: 'Squad leader barking through the din.' },
  'wave.3': { who: 'neo', text: "Cover me. I'm going through.", emo: 'determined', int: 0.8, to: 'trinity', dir: 'Raised voice, steady.' },
  'wave.4': { who: 'trinity', text: "Last squad by the elevators. Push!", emo: 'commanding', int: 0.9, to: 'neo', dir: 'Driving forward.' },
  'clear.1': { who: 'trinity', text: "Elevator. Now.", emo: 'urgent', int: 0.7, to: 'neo', dir: 'Clipped, in the sudden quiet.' },

  'caught.1': { who: 'brown', text: "What exactly were you doing?", emo: 'cold', int: 0.6, to: 'smith', dir: 'Suspicious, probing.' },
  'caught.2': { who: 'jones', text: "He hasn't heard.", emo: 'cold', int: 0.5, to: 'brown', dir: 'Flat observation.' },
  'caught.3': { who: 'smith', text: "Heard what?", emo: 'cold', int: 0.6, to: 'jones', dir: 'Recovering composure too quickly.' },

  'lift.1': { who: 'trinity', text: "Stop the car and open the hatch. I'll arm this.", emo: 'urgent', int: 0.7, to: 'neo', dir: 'Fast and practised, already working.' },
  'lift.2': { who: 'trinity', text: "Charge is live. Up you go.", emo: 'determined', int: 0.7, to: 'neo', dir: 'Short, satisfied.' },
  'save.1': { who: 'brown', text: "I believe this is a rescue attempt.", emo: 'surprised', int: 0.4, to: 'smith', dir: 'The faintest disbelief in an otherwise level voice.' },

  'cable.1': { who: 'trinity', text: "Clip on. Both of us.", emo: 'urgent', int: 0.7, to: 'neo', dir: 'Breathless, echoing shaft.' },
  'spoon.1': { who: 'neo', text: "There is no spoon.", emo: 'calm', int: 0.6, dir: 'A private mantra after a deep breath, looking up into the dark.' },
  'ride.1': { who: 'trinity', text: "Hold on!", emo: 'shouting', int: 1.0, to: 'neo', dir: 'Torn away by rushing air.' },

  'destroy.1': { who: 'smith', text: "Hunt them down. Destroy them.", emo: 'furious', int: 0.9, dir: 'Cold fury over alarms and running water.' },
  'attack.1': { who: 'pilot', text: "Mayday, we're under attack up here!", emo: 'panicked', int: 1.0, radio: true, dir: 'Yelling into a headset over rotor noise.' },
};
