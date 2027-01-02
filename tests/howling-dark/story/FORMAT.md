# Script format

One file per chapter, `NN.txt`. `../compile.mjs` turns them into `games/howling-dark/js/story.js` and the list of lines to voice.

## Frame

```
# 12 | Chapter title | 103-112
: One-sentence summary for the chapter menu (imperative, second person, no spoilers of the ending).
^ {dread} Opening aside from the memoirist, heard while the player takes the first steps.
@ council | The Pharaoh, council chamber
+ valka switch
> talk lin | Objective shown on screen | 103-105
```

- `@ env | name` sets the location for following steps. `+ a b` (or `+ none`) sets companions who walk with the player. `! valka` changes who the player controls.
- Lines after `>` play before the action (for `talk`, `debate`, `quiz` and `ask`, on arrival). Lines after `>>` play once the action is done.
- `% note` records an omission or adaptation for the coverage map. `// comment` is ignored.
- Every page of the chapter must fall inside some step's page range.

## Lines

```
valka: {wry} You finally have what you wanted, and you're miserable.
~ {grief3 slow} I could have ended him there. [pause] I didn't.
smythe/holo: {command loud} Hold your ground.
```

- `~` is the narrator: the old Hadrian Marlowe recalling his life in the first person, past tense.
- Every spoken line carries a direction `{emotion}`. Add an intensity digit when it matters: `1` subtle, `2` clear (the default), `3` at full force. Add any of the modifiers `soft loud slow fast hush`. A free-form note after a colon replaces the stock direction: `{wry: amused despite himself}`.
- Emotions: `calm think warm tender happy joke wry sly proud mock scorn angry shout command firm cold menace sad grief bitter tired relief fear nervous tense dread urgent plead surprise awe curious doubt whisper pain flat`.
- Optional vocal events inside the text, at most one per line: `[pause] [hesitates] [sighs] [laughs] [chuckles] [gasps] [scoffs] [sobs] [groans] [coughs] [exhales]`.
- Optional spans: `<emphasis>one word</emphasis>` stresses a word, `<whisper>a few words</whisper>` hushes a phrase and `<slow>...</slow>` draws it out.
- Guises: `who/off` is heard but not seen (radio, another room). `who/holo` appears as a hologram. `who/ghost` appears as a memory or vision.
- Write numbers as words in spoken lines. Keep each line under about 40 words; split longer speeches.

## Staging

`$ who cue` and `$ fx effect` between lines take effect as the next line begins.

- Cues: `kneel sit lie fall rise stand cheer guard aim draw sheathe shrug nod shake wave drink reach stagger enter leave`. `kneel sit lie cheer guard aim` hold until `stand` or `rise`.
- Effects: `flash red shake boom thunder dread dark light chime alarm clash shot rumble fade`.

## Choices

```
? {tense} The insult landed. My hands closed into fists.
* guile | {mock} One woman hardly makes a court, Captain. | ~ {wry} I didn't look back.
* valor | {angry} Leave Jinan out of this.
lin: {cold} Then keep her out of my operations.
~ {bitter} I left before I said worse.
* mercy 4 | {act} Bow and say nothing. | lin: {tired} Dismissed.
.
```

- The prompt is voiced by the narrator, so write it in his first-person past tense.
- Virtues: `mercy`, `guile`, `valor`. A number after the virtue (`mercy 4`) locks the option until the player has that many points in it. Keep at least two unlocked options.
- The option is spoken by the player character. `{act}` marks an unspoken action. Text in double quotes inside an option is the only part spoken.
- Lines after an option belong to that branch until the next option or a lone `.`.

## Banter

`& valka: {emotion} ...` or `& ~ {emotion} ...` plays in order while the action is under way, without stopping play. Use it in `go`, `follow`, `talk`, `search`, `escape`, `sneak`, `chase`, fights and minigames.

## Memories

`= Title | {emotion} text` is an optional find placed near the nearest walking step, read by the narrator. Two to four per chapter.

## Epilogue

`_ mercy | {emotion} text` in the last chapter is read by the narrator on the closing screen when that virtue leads. `_ none` is read when no virtue was earned.

## Steps

| Step | Meaning |
| --- | --- |
| `talk who` | Walk to someone and converse. |
| `here` | A scene that plays where the player stands. |
| `go` | Walk to a destination. |
| `follow who` | Someone leads the way and waits if the player lags. Pair with banter. |
| `search` | Examine every item: `- Label [prop] \| line`. More lines may follow. If the first line is spoken by a character, that character stands there. Props: `memory book letter holo console crate relic sword cup candle plant body mask stone terminal sketch`. |
| `ask who N` | A hub of optional topics with one person: `- Topic label \| line`, followed by more lines. The player must hear N and may hear all. |
| `deduce` | Link pairs of clues: `+ Clue A + Clue B \| conclusion`. Add one or two decoys as `- Clue C`. At most 4 pairs. |
| `debate who N` | Find N winning arguments: `+ {emotion} argument \| reply` and `- {emotion} weak argument \| reply`. At most 6 options. |
| `quiz who` | `Q {emotion} question` then `+ right` and `- wrong` answers (unspoken, short). |
| `focus N` | Time N presses as a ring closes: a strike, a throw, a shot. |
| `struggle N` | Mash to break free, N rounds: grapples, numbness, restraints. |
| `steady N` | Hold a wavering needle steady for N stretches: composure, careful handwork, drawing, scanning. |
| `puzzle druaja` | A short endgame of labyrinth chess. |
| `puzzle chart` | Plot a course across a star chart. |
| `puzzle cipher` | Align the rings of a lock, console or signal. |
| `puzzle glyph` | Recall a sequence of alien glyphs or remembered images. |
| `collect N` | Gather N drifting lights or objects. |
| `fight foe*N foe*N` | Defeat a group. Foes: `som somgun jaddian legion cielcin brute nahute`. |
| `survive S foe` | Hold out for S seconds (15 to 30). |
| `defend who S foe*N` | Protect someone for S seconds. |
| `duel who` | One on one: `lin siran pallino oalicomn ghen switch`. |
| `boss calvert`, `doom aranata` | Set pieces. |
| `sneak guard*N` | Slip past sentries. `sneak` alone creeps up on the next step's target. |
| `escape` | Run through falling fire. |
| `chase who` | Keep up with a fleeing figure. |

Fights, escapes and chases need a roomy location.
