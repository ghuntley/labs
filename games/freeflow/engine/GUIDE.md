# Freeflow modding guide

Freeflow is a free-flow fighting engine for the browser. Fighters leap between opponents on the ground and in the air, chain combos, counter and throw telegraphed attackers, stun and beat down foes, trade energy beams and break the scenery. The engine contains no characters of its own. Everything you see in a fight comes from a **content pack**, which is plain JSON.

Times are in seconds, distances in metres and colours are `"#rrggbb"`.

## Quick start

1. Open **Content packs** on the title screen.
2. Press **New from template**. You get a small pack that adds one fighter, one move and one fight on top of a built-in pack.
3. Change a few values, for example the colours or `"hp"`.
4. Press **Load and play**. Mistakes are listed under the editor with the path of the field that caused them.

This is a complete pack that builds on the starter kit:

```json
{
  "format": 1,
  "name": "Storm caller",
  "extends": "starter",
  "fx": { "storm": { "core": "#ffffff", "glow": "#7a8cff", "arcs": true } },
  "moves": {
    "thunder": { "extends": "lance", "name": "Thunder lance", "fx": "storm", "damage": 140, "radius": 2.2 },
    "blink": { "extends": "kick", "name": "Blink kick", "flags": ["vanish", "guardbreak"], "toss": 3.5 }
  },
  "looks": {
    "caller": {
      "body": { "lean": 0.6, "hero": 0.4 },
      "skin": { "human": true, "color": "#d8a888" },
      "eyes": { "color": "#8090ff", "glow": 0.6 },
      "hair": { "style": "mane", "color": "#e8e8ff" },
      "outfit": [
        { "type": "suit", "color": "#1c2040" },
        { "type": "vest", "color": "#7a8cff", "mat": "metal" }
      ],
      "parts": [{ "type": "cape", "color": "#7a8cff", "color2": "#1c2040" }]
    }
  },
  "fighters": {
    "caller": {
      "extends": "warden", "name": "Caller", "title": "Voice of the storm", "hp": 360,
      "look": { "model": "caller", "aura": "#a0b0ff", "ki": "storm" },
      "moves": { "beam": "thunder", "smash": "blink", "stun": "blink" }
    }
  },
  "encounters": {
    "storm": {
      "name": "Into the storm", "mode": "crowd", "order": -1, "arena": "ruins", "player": "caller",
      "stages": [
        { "title": "First wave", "flags": ["checkpoint"], "spawn": [{ "fighter": "husk", "count": 6 }] },
        { "title": "Sky battle", "heal": 0.3, "flags": ["airborne"], "spawn": [{ "fighter": "colossus", "alt": 20 }, { "fighter": "spitter", "count": 3, "alt": 20 }] }
      ]
    }
  }
}
```

To start from nothing, press **Copy starter kit**. That loads `content/starter/pack.json`, a short self-contained pack with an original cast. It is the best file to read alongside this guide.

## How the engine is laid out

| Path | Contents |
| --- | --- |
| `engine/core/` | Rust source of the simulation: targeting, combat, energy, AI, destruction and staged encounters. `flow.rs` holds move choice, approaches, paired moves, knockdowns, vaults and beatdowns |
| `engine/freeflow.wasm` | The compiled simulation |
| `engine/js/core.js` | JavaScript binding for the simulation |
| `engine/js/content.js` | Loads, validates and compiles packs |
| `engine/js/tuning.js` | Every combat rule and presentation constant |
| `engine/js/scene.js` | Runs a fight and ties simulation, animation, effects and camera together |
| `engine/js/renderer.js`, `raytrace.js`, `shaders.js`, `post.js` | WebGL 2 renderer and traced lighting |
| `engine/js/character.js`, `parts.js` | Builds skinned characters from a description |
| `engine/js/choreo.js`, `clips.js`, `rig.js` | Hand-keyed fight choreography, its playback and the full-body solver |
| `engine/js/anim.js`, `poses.js`, `animator.js` | Skeleton, authored poses and the animation state machine |
| `engine/js/terrain.js`, `scenery.js` | Terrain and destructible props |
| `engine/js/camera.js`, `effects.js`, `fx.js`, `endings.js` | Cameras, effects and closing shots |
| `engine/kit/` | Shared body shapes, motion capture and textures |
| `content/` | The built-in packs |
| `js/` | The game around the engine: menus, input, HUD, sound and networking |

## Packs

A pack is one JSON object. Only `moves`, `fighters`, `arenas` and `encounters` are required.

| Field | Meaning |
| --- | --- |
| `format` | Always `1` |
| `id`, `name`, `author`, `tagline` | Identity. The tagline appears under the title |
| `extends` | A pack to build on. In the editor use `"dbz"` or `"starter"` |
| `files` | For packs on disk: `{ "moves": "moves.json" }` loads a section from another file |
| `rules` | Overrides for any rule in `engine/js/tuning.js` |
| `moves`, `fighters`, `arenas`, `encounters` | The game itself |
| `looks`, `fx`, `anims` | Appearance, energy colours and animation |
| `live` | Setup for the live arenas |

Each section maps ids to objects. When a pack extends another, an entry with an existing id replaces it. Add `"merge": true` to that entry to change only the fields you name.

Moves and fighters can inherit with `"extends": "otherId"`. Set `"abstract": true` on a base that should never appear in play. A child fighter's `moves`, `look` and `ai` are merged key by key with its parent's. Every other field is replaced.

## Moves

```json
"moves": {
  "cometKick": {
    "kind": "melee", "name": "Comet kick", "anim": "roundhouse", "airAnim": "airRound",
    "startup": 0.22, "recover": 0.6, "damage": 26, "toss": 3.2, "maxRange": 3.5
  },
  "cometFlip": { "kind": "counter", "name": "Comet flip", "anim": "hipThrow", "domain": "ground", "damage": 24 }
}
```

### Kinds

| `kind` | Behaviour |
| --- | --- |
| `melee` | Closes the distance in one motion and strikes on arrival. `ticks` above 1 makes a flurry |
| `counter` | A melee move with defaults suited to ripostes. With a paired animation it takes hold of the attacker |
| `finisher` | A takedown. Holds the target through a paired animation or `ticks` hits. Knocks out ordinary foes and damages bosses |
| `blast` | Fires `count` projectiles spread over `active` seconds |
| `beam` | Charges for `startup`, then fires for `active`. Opposing beams start a struggle |
| `burst` | Hits everything within `radius` and clears hostile projectiles |
| `rush` | Charges forward at `speed` for `active` seconds |
| `hex` | Stuns one target within `range` |
| `rain` | Drops `count` projectiles from above, scattered `spread` metres around the target |

Each kind has its own sensible defaults, so you only need to write what differs.

### Fields

| Field | Meaning |
| --- | --- |
| `name`, `anim`, `airAnim`, `fx` | Display name, animation, optional animation in the air, energy colours |
| `react` | How the target flinches: a keyed reaction such as `fold`, or one of `head`, `body`, `spin`, `stagger`, `up`, `down` |
| `fall` | The keyed knockdown played when the target is thrown |
| `startup`, `active`, `recover` | Time before contact, time spent hitting, time after. A longer approach stretches `startup` |
| `cancel` | Seconds after contact before the player may act again. Never less than `chainGapSec` unless the move is `quick` |
| `hold` | Extra seconds a beam may be charged for a wider, longer beam |
| `damage` | Total damage. Split across `ticks`, but applied in full by each projectile |
| `knock`, `lift` | Push along the hit and upward speed on a launch |
| `toss`, `tossTime`, `tossAngle` | Knocks the target off their feet and throws them `toss` metres in a low arc. `tossTime` is the flight time and `tossAngle` turns the throw in degrees |
| `hitstun`, `hitstop`, `stun` | Flinch time, freeze on impact (0 by default for melee), and a longer daze. Use `guardbreak` to get past armour |
| `contact` | Distance between the two bodies when the blow lands, for a 1.8 m fighter. Keyed animations work it out themselves |
| `reach` | Gap kept at contact when there is no `contact` |
| `hop` | Height of the arc on the way in |
| `cost`, `gain`, `meter`, `score` | Energy spent, energy and power earned on hit, bonus score |
| `speed`, `radius`, `count`, `spread`, `homing`, `life`, `range` | Projectile and beam shape. `spread` is degrees for blasts |
| `ticks` | Number of hits in a melee move, finisher or beam |
| `crater`, `propDmg`, `shake` | Crater radius, damage to scenery, extra camera shake |
| `sound` | Replaces the sound played when the move starts |
| `windup` | Warning time when the AI uses the move |
| `weight`, `minRange`, `maxRange` | How often the move is picked and from what distance. Applies to players and the AI |
| `minTurn`, `maxTurn` | Degrees the player must turn to reach the target. Use `minTurn` for spinning moves |
| `domain` | `ground`, `air` or `any` |
| `versus` | `brawl` for ordinary foes and named bosses, `duel` for duelists and other players, or `any` |
| `release` | Overrides how a paired animation ends: `toss`, `down` or `stand` |
| `cooldown`, `belowHp` | When the AI picks the move. `belowHp` is a fraction of health |

### Flags

| Flag | Effect |
| --- | --- |
| `unblockable` | Shows a red warning. Must be evaded. Beams, bursts, hexes and rain are always unblockable |
| `guardbreak` | Ignores armour and guard |
| `launch`, `lift` | Hurls the target with physics. `lift` is meant to be paired with a `lift` value. Against ordinary foes a player's launch becomes a short `toss` |
| `slam` | Drives the target into the ground and leaves a crater |
| `through` | Bends the launch toward nearby scenery |
| `chase` | Gives extra combo time to follow a launched target |
| `armor` | The user cannot be interrupted during the move |
| `vanish` | Appears behind the target first |
| `explode` | Projectiles splash |
| `pierce` | Beams pass through targets and scenery. Rushes pass through bystanders |
| `drain` | Steals up to 15 energy |
| `ultimate` | Spends the power meter |
| `noToken` | The AI may use it without an attack token |
| `daze` | With `stun`, leaves the target open to a beatdown |
| `quick` | Ignores the minimum gap between strikes. Meant for beatdown blows |
| `execute` | Knocks out an ordinary foe outright |

## Fighters

| Field | Default | Meaning |
| --- | --- | --- |
| `name`, `title`, `blurb` | | Text for menus. A boss's `title` is announced when it arrives |
| `playable` | false | Offered in the fighter menu |
| `hp`, `ki`, `kiStart`, `regen` | 100, 100, 0.5, 0 | Health, energy, starting fraction of energy, extra energy per second |
| `speed`, `flySpeed`, `flies` | 9, 20, true | Movement. `"flies": false` keeps a fighter on the ground |
| `height`, `radius`, `mass` | 1.8, 0.4, 1 | Size. Heavier fighters are pushed less |
| `power`, `defense` | 1, 1 | Multipliers on damage dealt and damage **taken**, so a lower `defense` is tougher |
| `armor`, `poise` | 0, 0 | With `armor` 1 the fighter shrugs off light hits until `poise` damage is absorbed |
| `lunge` | 1 | Multiplier on strike reach |
| `score` | 0 | Bonus for knocking this fighter out |
| `boss` | false | `true` for a named foe, `"duelist"` for a one-on-one rival |
| `stance` | by role | Fighting stance: `guard`, `thug`, `brute` or one of your own |
| `look`, `moves`, `ai`, `transform`, `form` | | Described below |

### Move slots

Each slot takes one move id or a list. For strikes, counters and finishers the engine picks from the list by distance, turn, domain and opponent, and avoids whatever was used lately. Other lists are cycled through.

| Slot | Used for |
| --- | --- |
| `light`, `air` | Ordinary strikes on the ground and in the air |
| `heavy` | Power strikes. In a brawl every critical strike and many others once flow starts. In a duel every fifth strike |
| `gap` | Strikes that start from a distance |
| `stun` | The heavy button against a crowd |
| `smash` | The heavy button in a duel, or when there is no `stun` |
| `beatdown`, `ender` | Rapid blows on a dazed foe and the blow that ends them |
| `floor` | Strikes on a foe lying on the ground |
| `counter` | Ripostes |
| `multi` | One counter that takes two attackers at once |
| `blast`, `beam` | Tapping and holding the energy button |
| `finisher` | Special, once enough combo credit is banked |
| `ultimate` | Special at full power, when no transformation is waiting |
| `burst` | Special the rest of the time |
| `ai` | Everything the computer may choose |

A fighter without an `ai` slot borrows its player moves and fights like a duelist, so any playable fighter can be an opponent.

### AI

Put these in `ai` or directly on the fighter.

| Field | Meaning |
| --- | --- |
| `aiGap`, `aggression` | Seconds between attacks, and a multiplier on attack rate |
| `preferRange`, `preferAlt` | Where the fighter waits around its target. Leave `preferRange` out to stand in the crowd's ring |
| `role` | `brawler`, `brute`, `blaster`, `dasher`, `trickster` or `elite`. Mostly a label. Blasters wait further out by default |
| `guard`, `evade`, `counter`, `vanish` | Chances of defending against a strike |
| `chain` | Length of a duelist's attack strings |
| `breakout` | Hits absorbed before escaping a combo and striking back |
| `tenacity` | Chance of pushing through light hits while attacking |

### Transformations

`"transform": { "into": "otherFighter", "name": "Awaken", "cost": 100, "time": 1.6 }` swaps in another fighter when the power meter reaches `cost`. Give the target fighter a `"form": { "power": 1.5, "speed": 1.2, "drain": 3 }`. Leave out `into` and put `power`, `speed` and `drain` on `transform` itself to power up in place. `drain` is meter lost per second. With no drain the form is permanent.

## Looks

Characters are assembled at load time from a shared body. A fighter's `look` can be the id of an entry in `looks`, a full description, or `{ "model": "id", "variant": "name", ... }` with overrides. These fields work in any of those forms:

- `aura` is the glow colour. `ki` names the default entry in `fx`.
- `tint` multiplies every colour, which is a cheap way to vary a crowd.
- `arcs` adds lightning to the aura.

`variants` inside a look holds named sets of overrides for transformations.

### Body and face

| Field | Meaning |
| --- | --- |
| `body` | One of `hero`, `lean`, `bulk`, `lanky`, `stout`, `alien`, `imp`, `brute`, `plain`, or a blend such as `{ "bulk": 0.6, "hero": 0.4 }` |
| `girth`, `headScale` | Proportion tweaks around 1 |
| `skin` | `human` (use the photographic texture), `color`, `rough`, `muscle`, `lips`, `brow` (colour), `brows` (strength), `scalp` |
| `skin.pattern` | Non-human skin only: 1 spots in `color2`, 2 striations, 3 scales |
| `eyes` | `color`, `glow`, `size`, or `none` |
| `face` | Resting expression weights: `grit`, `shout`, `pain`, `blink` |

### Hair

`hair` takes a `style` (`wild`, `risen`, `flame`, `mane`, `crop`, `short`, `mohawk`, `tail`) plus `color`, `tip`, `glow`, `length` and `scale`. For your own style, supply `spikes` or `locks` directly:

- A spike is `[azimuth, elevation, tipX, tipY, tipZ, width, bend]`. The tip is in skull radii from the centre of the head.
- A lock is `[azimuth, elevation, length, width, lift, sweep, droop]`.
- `bangs` are `[azimuth, elevation, x, y, z, width]`. `mane` and `pony` add hanging hair of that length.

Azimuth 0 is the face and 90 is the character's left.

### Outfit

`outfit` is a list of garments layered from the inside out. They are cut from the body, so one outfit fits every shape. Positions use a reference T-pose about 1.8 m tall: hips near y 1.0, chest 1.35, shoulders 1.45, eyes 1.67. Along the arm, 0 is the shoulder and 1 the wrist.

| `type` | Shape fields |
| --- | --- |
| `shirt` | `sleeve` (0 to 1), `hem`, `neck`, `armhole` |
| `pants` | `waist`, `cuff` |
| `suit` | `sleeve`, `cuff`, `neck` |
| `vest` | `hem`, `width`, `point`, `strap`, `neck` |
| `boots` | `top` |
| `gloves` | `from` |
| `briefs` | `waist`, `low`, `rise` |
| `band` | `on` (`arm`, `leg` or torso), `at`, `width` |
| `cap` | `center`, `tilt`, `width` |
| `blob` | `center`, `size`, `rot`, `diamond`, `mirror` |
| `region` | `x`, `y`, `z` ranges and `only`, a list of `head`, `neck`, `torso`, `arm`, `hand`, `leg`, `foot` |
| `all`, `any`, `not` | Combine the shapes listed in `of` |

`neck` is `crew`, `high`, `v`, `wrap`, `scoop` or `open`, sized by `vDepth` and `vWidth`.

Every garment accepts `color`, `mat`, `rough`, `thick`, `loose`, `folds`, `flare`, `bevel`, `dome` and `trim`. `paint: true` makes a flat marking. `zones` recolours parts of a garment and `color2` with `grad: [y0, y1]` makes a gradient.

Materials: `cloth`, `suit`, `leather`, `armor`, `metal`, `gem`, `hide`, `glow`. `pattern` 1 gives cloth wraps, suit ribs, abdominal plates on armour or laces on boots. On armour, 2 is spots and 3 and 4 are ridges. On `glow` it sets brightness.

### Parts

`parts` are attachments. All take `color`, `mat`, `rough` and `pattern`.

| `type` | Fields |
| --- | --- |
| `cape` | `length`, `width`, `color2` |
| `tail` | `length`, `radius`, `color2`, `stiff` |
| `belt` | `at`, `width`, `thick`, `tails` (sash length), `knotAt` |
| `pads` | `size`, `span`, `width`, `droop`, `rise`, `ribs`, `color2` |
| `tassets` | `count`, `angles`, `length`, `arc`, `flare` |
| `cuff` | `on` (`arm`, `leg`, `neck`), `upper`, `from`, `to`, `flare` |
| `horns` | `az`, `el`, `length`, `radius`, `curl`, `out`, `up`, `fwd` |
| `crest` | `height`, `size`, `color2` |
| `wings` | `length` |
| `scouter` | `lens`, `right` |
| `eyes` | `at`: a list of `[azimuth, elevation, radius]` |
| `emblem` | `at` (negative z for the back), `radius`, `glyph` (0 or 1) |
| `stud` | Any extra shape at surface point `at`: an ellipsoid of `size` or a `spike` of that length. Also `dir`, `bend`, `lift`, `mirror`, `bone` |

Capes, tails, sashes and long hair swing on simulated bones. A character may have 64 bones in total and the body uses 34.

## Energy effects

An entry in `fx` has `core` and `glow` colours, optional `arcs` for lightning and `size` to scale projectiles.

## Choreography

Most fighting is hand-keyed. A strike is a run of poses timed around the moment of contact, and a grapple is one timeline shared by attacker and victim. The engine reads spacing, timing and the path of both bodies from the same data, so what you see is what the simulation does.

### Built-in clips

A move's `anim` can name any of these. Add `~` to mirror one, as in `"cross~"`.

- Close strikes: `jab`, `cross`, `hook`, `bodyBlow`, `elbow`, `knee`, `backfist`, `frontKick`, `lowKick`.
- Power strikes: `roundhouse`, `sideKick`, `spinKick`, `hookKick`, `spinBackfist`, `palm`, `doublePalm`, `haymaker`, `uppercut`, `hammer`, `axeKick`, `sweep`, `shoulder`.
- Leaping strikes: `dashPunch`, `leapKick`, `dashKnee`, `flyingKick`, `dropKick`, `superman`, `flyingKnee`, `tornadoKick`, `diveHammer`, `lariat`.
- In flight: `airCross`, `airHook`, `airElbow`, `airKnee`, `airRound`, `airSide`, `airUpper`, `airHammer`, `airPalm`, `airDash`, `airFlyKick`, `airFlipKick`.
- Stuns, beatdowns and floor strikes: `stunSweep`, `stunPalm`, `pummel`, `pummelHook`, `pummelGut`, `pummelElbow`, `enderUpper`, `enderKick`, `enderHook`, `groundPound`, `stomp`.
- For opponents: `thugSwing`, `thugJab`, `thugKick`, `thugSmash`.
- Paired counters: `catchStrike`, `hipThrow`, `armDrag`, `duckSweep`, `kneeCounter`, `clothesline`.
- Paired counters for two attackers: `twinThrow`, `twinFlip`, `twinClash`.
- Paired throw and takedowns: `shoulderThrow`, `bodySlam`, `comboBreaker`, `suplex`, `airDriver`.

`react` takes `snapBack`, `snapSide`, `fold`, `reel`, `buckle`, `lift`, `crush`, `dazed`, `jolt`, `joltSide` or `joltGut`. `fall` takes `fallBack`, `fallFold`, `fallUp`, `fallSpin`, `fallDown` or `fallSweep`. Each strike already names the ones that suit it.

### Writing your own

Put clips in `anims`. Reusing a built-in name replaces it.

```json
"anims": {
  "crane": { "base": "guard", "at": [0, 0.95, 0], "r": { "c": [0.05, -0.4, 0.3] }, "l": [0.1, 0] },
  "craneKick": {
    "limb": "footR", "aim": "chest", "react": "fold", "fall": "fallFold", "alt": true,
    "keys": [
      [-0.25, "crane"],
      [0, { "at": [0, 0.95, 0], "body": [-30, 0, 0], "bend": [20, 0, 0], "r": [0, 1.55, 1.0], "l": [0.1, 0], "L": { "d": [[0.8, -0.4, -0.4]] }, "R": { "d": [[0.8, -0.4, -0.4]] } }, "in"],
      [0.25, { "at": [0, 0.94, 0.04], "body": [-32, 0, 0], "bend": [20, 0, 0], "r": [0, 1.58, 1.05], "l": [0.1, 0], "L": { "d": [[0.8, -0.5, -0.4]] }, "R": { "d": [[0.8, -0.5, -0.4]] } }, "out"],
      [0.7, "settle"]
    ]
  },
  "craneShove": {
    "dur": 0.7, "release": "toss", "toss": 2.5, "fall": "fallFold", "limb": "both",
    "path": [[0, 0, 0, 0.9, 180], [0.3, 0, 0, 0.75, 180, { "hit": 1 }], [0.7, 0, 0.05, 1.0, 180]],
    "grips": [["a", "handL", "chest", 0, 0.6]],
    "a": [
      [-0.15, "guard"],
      [0, { "base": "guard", "L": { "w": [0.1, 1.3, 0.7] } }, "snap"],
      [0.3, { "base": "guard", "at": [0, 0.75, 0.05], "R": { "w": [0, 1.1, 0.6] } }, "in"],
      [0.7, { "base": "guard", "at": [0, 0.75, 0.1], "body": [15, 0, 0], "L": [0.15, 1.3, 0.8], "R": [-0.15, 1.3, 0.8] }, "in"],
      [1.2, "settle"]
    ],
    "v": [[0, "swing"], [0.35, "thrownFold", "out"], [0.7, "thrownFold"]]
  }
}
```

A **strike** has `keys` of `[seconds, pose, easing]`. Time 0 is contact. Negative times are the wind-up, which stretches to fill the approach. Hold the follow-through for about 0.2 s before settling.

| Field | Meaning |
| --- | --- |
| `limb` | What strikes: `handL`, `handR`, `footL`, `footR`, `elbowL`, `elbowR`, `kneeL`, `kneeR`, `both`, `head` or `chest` |
| `aim` | Where it lands: `head`, `neck`, `chest`, `gut`, `hips`, `back` or `legs`. The limb is steered onto that spot at contact |
| `react`, `fall`, `toss`, `tossAngle`, `hop`, `contact` | Defaults for every move that uses the clip |
| `alt` | The engine may mirror the clip to follow a turn or alternate sides |
| `air` | The legs are posed for the air. Otherwise they hang loosely in flight |
| `loop` | Repeats |

A **reaction** starts at 0. A **knockdown** runs from 0 to 1 over the flight of the toss and names the `lie` it ends in, `lieBack` or `lieFront`. `vaultFlip`, `vaultSide`, `roll` and `airRoll` also run from 0 to 1. A vault passes over the foe at 0.5, and `"hold": [0.2, 0.4]` plants the hands on their shoulders for that stretch.

Easing shapes the way into a key: `io` (default), `in`, `out`, `lin`, `snap`, `whip` or `hold`. In place of the name you can give `{ "e": "in", "spin": 180, "flip": 0, "tilt": 0 }` to turn the whole body about its vertical, sideways and forward axes. Turns carry over to later keys.

### Paired clips

A paired clip moves both fighters in one frame fixed when they meet. The attacker starts at the origin facing +z, and time 0 is the moment of contact.

| Field | Meaning |
| --- | --- |
| `dur` | Seconds from contact to release. Defaults to the last path key and replaces the move's `active` |
| `path` | `[t, x, y, z, yaw]` for the victim. Add `{ "a": [x, y, z, yaw], "hit": 1 }` to move the attacker or land a blow. The release is always the last blow |
| `a`, `v` | Keys for attacker and victim. Attacker keys may start before 0 and run past `dur` |
| `grips` | `[who, limb, point, from, to]` pins a limb of `"a"` or `"v"` to the other body. `point` is an aim or a bone such as `handR` or `upperArmL` |
| `release`, `toss`, `tossAngle`, `fall`, `lie` | How the victim leaves: thrown, lying on the floor, or standing |
| `count` | `2` for two victims. Author the one on the left (+x). The other mirrors it, and a sixth grip entry of `1` refers to it |
| `cam` | `"low"` pushes the camera in, as takedowns do |
| `recover`, `limb`, `air` | Time after release, the limb effects come from, and whether legs are posed for flight |

### Poses

Poses describe a 1.8 m body facing +z with +x to its left, and fit every body shape. A key can hold a pose or name one: `guard`, `settle`, `settle2`, `land`, `thug`, `brute`, `duck`, `brace`, `block`, `daze`, `hover`, `swing`, `cock`, `thrown`, `thrownFold`, `lieBack`, `lieFront`. `"base": "guard"` starts from a named pose. An entry in `anims` with `at` and no keys is a new pose, and a fighter can use it as its `stance`.

| Field | Meaning |
| --- | --- |
| `at` | Position of the pelvis |
| `body`, `bend`, `look`, `neck` | `[pitch, yaw, roll]` in degrees for the pelvis, the spine and the head. `look` is in the fighter's axes and `neck` relative to the chest. Positive pitch leans forward and positive yaw turns left |
| `lean` | `[forward, left]` degrees, applied after `body` |
| `L`, `R`, `l`, `r` | Left and right hands, left and right feet |
| `eL`, `eR`, `kl`, `kr` | The direction each elbow or knee points |
| `pL`, `pR`, `wL`, `wR` | Palm direction and wrist bend |
| `fl`, `fr`, `yl`, `yr` | Foot pitch, or the heading of a planted foot |
| `fist` | 0 open to 1 closed, or `[left, right]` |

A hand or foot target is one of:

- `[x, y, z]`, a point. `[x, z]` plants a foot on the floor.
- `{ "c": [out, up, forward] }`, an offset from the shoulder or hip that turns with the trunk.
- `{ "o": [x, y, z] }`, an offset from the shoulder or hip in the fighter's axes.
- `{ "d": [upper, lower] }`, directions of the two bones in trunk axes. `{ "g": [upper, lower] }` uses the fighter's axes.
- `{ "w": [x, y, z] }`, a point in the shared frame of a paired clip.

## Animation

Energy attacks, flurries and older packs use a simpler set. A move's `anim` can also name any of these.

- Motion capture: `pushKick`, `lowRound`, `crescent`, `highKick`, `capoeira`, `backKick`, `cast`.
- Authored moves: `punch`, `punchL`, `straight`, `counter`, `counterKick`, `upper`, `flurry`, `blast`, `barrage`, `beam`, `fingerBeam`, `burst`, `roar`, `hex`, `rush`, `hurl`, `toss`, `finisher`, `finisher2`.

Add your own under `anims`. A list picks a different animation on each swing, and may mix in keyed strikes. An object with `hit` is a move. Any other object is a single pose, and reusing a built-in pose name such as `ready`, `hover` or `guard` replaces it.

```json
"anims": {
  "mixup": ["jab", "hook", "axeKick"],
  "skyUpper": {
    "limb": "handL",
    "wind": { "spine": [25, 20, 0], "armL": [[0.3, -1, 0], [0, 0.2, 1]], "legs": [[0.35, -0.7, 0.6], [0.2, -1, -0.25]] },
    "hit": { "spine": [-15, -30, 0], "armSpace": "body", "armL": [[-0.1, 0.8, 0.6], [-0.1, 1, 0.1]], "legL": [[0.15, -0.5, 0.85], [0.1, -1, -0.3], 40] }
  }
}
```

A move has `wind`, `hit` and optional `follow` poses, each inline or named. `limb` is where effects appear: `handL`, `handR`, `footL`, `footR`, `both` or `head`. `cycle` with `rate` alternates other authored moves, and `end` names the closing one.

In a pose:

- `hips`, `spine` and `head` are `[pitch, yaw, roll]` in degrees. Positive pitch leans forward and positive yaw turns left.
- `armL`, `armR` or `arms` is `[upper, fore, palm]`. `legL`, `legR` or `legs` is `[thigh, shin, footPitch]`. Directions are `[outward, up, forward]` and the right side mirrors itself.
- `armSpace` and `legSpace` set to `"body"` ignore the turn of the torso.
- `reachL` and `reachR` place a wrist at a point relative to the hips, with `poleL` and `poleR` aiming the elbow.
- `fist` runs from 0 (open) to 1. `air: true` stops the feet being planted.

## Arenas

```json
"arenas": {
  "isles": {
    "name": "Glass isles", "radius": 150, "ceiling": 200,
    "terrain": { "seed": 3, "islands": { "scale": 100, "height": 8 }, "flats": [{ "x": 0, "z": 0, "r": 40, "h": 6 }] },
    "water": { "level": 0, "color": "#3f8fa0", "deep": "#10304a" },
    "ground": { "low": "#6f8a70", "high": "#90a080", "rock": "#707080", "texture": "grass" },
    "sky": { "sun": [25, 200], "sunColor": "#ffe0c0", "zenith": "#40508a", "horizon": "#e0b8c0", "clouds": 0.4 },
    "palette": { "crystal": "#ff80c0" },
    "props": [{ "kind": "tower", "x": 0, "z": 30, "radius": 4, "height": 30 }],
    "scatter": [{ "kind": "crystal", "count": 20, "min": 20, "max": 140, "scale": [0.7, 1.4] }]
  }
}
```

- `radius` bounds the fight and `ceiling` caps flight.
- `terrain`: `seed`, `size` and `grid` of the simulated square, `base`, `detail`, `hills` (`height`, `scale`, `erode`), `flats` (`x`, `z`, `r`, `h`, `edge`), `islands` (`scale`, `shore`, `edge`, `height`, `depth`, `bias`), `mountains` (`start`, `end`, `height`, `scale`, `sharp`, `erode`), `channel` to cut a valley (`angle`, `width`, `meander`, `wave`) and `terrace`.
- `ground`: `low`, `high`, `rock` and `dust` colours, `texture` (`desert`, `scrub`, `grass`), `strata` and a tiled `plaza` (`x`, `z`, `half`).
- `sky`: `sun` as `[elevation, azimuth]`, `sunColor`, `sunPower`, `zenith`, `horizon`, `haze`, `fog`, `clouds`, `exposure`, `ambient`.
- `water`: `level`, `color`, `deep`.
- `palette`: `leaf`, `bark`, `shell`, `stone`, `crystal`.

Props come in ten kinds: `spire`, `mesa`, `pillar`, `tree`, `dome`, `boulder`, `tower`, `tile`, `crystal` and `wall`. Each is a stack of `segs` segments (1 to 8) with `hp` apiece. Breaking one brings down everything above it. Other fields are `radius`, `height`, `taper`, `scale`, `yaw`, `style` (draw it as another kind, or as `hoodoo`) and `solid` (0 passes through, 1 is normal, 2 is indestructible).

`scatter` groups take the same fields plus `count`, a centre `x`, `z`, a ring from `min` to `max`, ranges for `scale` and `stretch`, `gap`, `maxGround`, `wet` to allow water and `avoid`, a list of `{ "x", "z", "r" }`.

## Encounters

| Field | Meaning |
| --- | --- |
| `name`, `blurb`, `order`, `hidden` | Menu entry. Lower `order` comes first |
| `mode` | `crowd`, `duel` (locks the camera on the rival) or `training` |
| `arena`, `player`, `lockPlayer`, `allies` | Where and who. Allies fight on your side |
| `start`, `facing` | Starting `[x, height above ground, z]` and heading in radians |
| `rules` | Rule overrides for this fight |
| `music` | `battle`, `duel`, `awaken`, `calm` or `menu` |
| `victory`, `par` | Text for a win and the expected duration used for scoring |
| `ending` | `"planetSplit"` plays a closing shot after a `finale` stage |
| `stages` | Played in order. Clearing the last one wins |

### Stages

In every position below, y is height above the ground.

| Field | Meaning |
| --- | --- |
| `title`, `caption`, `hint`, `music` | Banner, teaching hint (`strike`, `counter`, `evade`, `vault`, `stun`, `heavy`, `deflect`, `special`, `fly`, `duel`, `beam`) and music |
| `spawn` | Groups of `{ fighter, count, delay, hp, around, alt }` or `{ fighter, at, spread }`. `hp` is a multiplier. `around` spreads them in a circle that many metres from the player, 12 by default |
| `until`, `value` | `cleared` (default), `rivalHp` below `value`, `eitherHp`, `time` after `value` seconds, or `never` |
| `minTime`, `maxTime` | Bounds on how long the stage lasts |
| `playerFloor`, `rivalFloor` | Health fractions that cannot be crossed |
| `heal`, `meter`, `ki` | Given to the player on entry |
| `damage`, `taken`, `aggression`, `tokens` | Tuning for this stage |
| `at`, `rivalAt`, `place` | Marks for staged beats. `place: true` moves both fighters there |

Flags: `checkpoint`, `keepRival` (spawn at once and bring the rival back when resuming later), `airborne`, `grounded`, `barrage` (favours ranged attacks), `noTransform`, `form` (enter transformed), `endless` (on the last stage, loop with tougher foes), `passive`, `clearOnExit`, `lead` (the rival carries the fight to `rivalAt`, sweeping the player to `at`, and keeps it within `radius`).

### Staged beats

Set `kind` to direct a moment between the player and the rival, which is the first living boss. These stages are skipped if there is no rival.

| `kind` | What happens |
| --- | --- |
| `opening` | Both rush together and collide |
| `crater` | The rival slams the player down at `at` and fires `move` from above. `radius` sizes the crater and `value` is the health lost |
| `standoff` | The player kneels for `minTime`, rises and transforms. `radius` is the distance between them |
| `pursuit` | The rival flees toward `rivalAt`, firing `move` or its blast. Ends when caught within `radius`. `grounded` keeps it low and `barrage` fills the path with fire |
| `finale` | A deciding beam struggle between `at` and `rivalAt`. Each side fires its ultimate if that is a beam, otherwise its `beam`. `move` overrides the player's choice |

## Rules worth tuning

Open **Tuning bench** from the pause menu to try values live and copy them into a pack.

| Rule | Default | Effect |
| --- | --- | --- |
| `chainGapSec`, `tempo` | 0.44, 1 | Least time between contact and the next strike, and a multiplier on the whole pace |
| `reachOpenM`, `reachFlowM` | 4.5, 7.5 | Strike reach before and during flow. `chaseRangeM` (16) lets a strike run in from further away |
| `lungeSpeedMps`, `lungeBaseSec`, `lungeMaxSec` | 15, 0.12, 0.55 | An approach takes the base time plus the gap divided by the speed, up to the limit |
| `flowAt`, `comboTimeoutSec` | 3, 2.2 | Hits needed for flow and time allowed between hits |
| `critWindowSec`, `critMult`, `flowHeavy` | 0.7, 1.4, 0.6 | Rhythm window and reward for critical strikes, and how often other strikes in flow are power strikes |
| `duelGapSec`, `duelSpeed` | 0.3, 1.5 | Quicker gap and faster approaches against duelists |
| `tossScale`, `tossTimeSec`, `downTimeSec` | 1, 0.52, 1.5 | Distance and flight of knockdowns, and time spent on the floor. Foes rise sooner when much of the crowd is down |
| `vaultTimeSec`, `vaultRangeM` | 0.72, 4.5 | Length and reach of vaults. A time of 0 turns them off |
| `beatdownHits`, `beatdownGraceSec` | 8, 0.7 | Blows in a beatdown and how long it waits for the next press |
| `finisherAt`, `finisherCost` | 10, 10 | Combo credit needed and spent |
| `perfectWindowSec` | 0.2 | Window for perfect counters |
| `evadeIframesSec`, `evadeDistM` | 0.4, 3.6 | Evade safety and distance |
| `ringMinM`, `ringMaxM`, `ringSpacingM` | 2.6, 4.6, 1.7 | Where the crowd waits |
| `meleeTokens`, `rangedTokens` | 2, 1 | How many foes may attack one player at once |
| `attackGapSec`, `attackGapVarSec`, `pairChance` | 2.5, 2.4, 0.3 | Time between crowd attacks, random extra time, and the chance two attack together |
| `maxAlive` | 10 | Size of crowds |
| `gravityMps2`, `boostMult` | 22, 3.2 | Weight and flight boost |
| `craterScale` | 1 | Size of craters. 0 turns them off |

## Live arenas

`live.duel` and `live.coop` each take `arena`, `name`, `blurb`, `music` and `rules`. `live.mobs` and `live.bosses` list the foes for co-op waves. Online rooms use the showcase pack. Other packs run these arenas as offline practice.

## Limits

384 moves, 48 fighters, 1536 move-slot entries and 2048 paired path keys per pack. 32 fighters alive at once. 320 props per arena. 32 stages and 256 spawn groups per encounter. Custom packs in the editor must be a single file under 2 MB.

## Shipping a pack with the game

Copy `content/starter` to `content/yourpack`, edit it and add an entry to `BUILTIN` in `js/packs.js`. It then appears in the pack menu and opens directly with `?pack=yourpack`.

## Embedding the engine

The `engine/` folder stands alone. Serve it statically and import the modules.

```js
import { loadCore } from './engine/js/core.js';
import { loadPack, compilePack } from './engine/js/content.js';
import { Renderer, loadKit } from './engine/js/renderer.js';
import { Scene } from './engine/js/scene.js';
import { BTN } from './engine/js/consts.js';

const [kit, mod, pack] = await Promise.all([loadKit(), loadCore(), loadPack('content/starter/pack.json')]);
const R = new Renderer(canvas, kit, 'high');
R.resize(innerWidth, innerHeight);
const scene = new Scene(R, mod, compilePack(pack));
scene.on(e => { if (e.type === 'outcome') console.log(e.v === 1 ? 'won' : 'lost'); });
await scene.preload('siege');
await scene.start('siege', { seed: 1 });
scene.input = s => ({ mx: 0, my: 0, mz: 1, cx: 0, cy: 0, cz: 1, pressed: BTN.strike, held: 0, aim: -1 });
let last = performance.now();
requestAnimationFrame(function loop(now) { scene.frame(Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); });
```

`mx, my, mz` is the movement direction in world space, `cx, cy, cz` the camera direction, `pressed` and `held` are `BTN` bits and `aim` is a locked target or -1. Quality is `min`, `low`, `medium`, `high` or `ultra`. Pass `{ adapter: await probeWebGPU() }` from `raytrace.js` as the fourth `Renderer` argument to trace lighting with WebGPU.

To run without graphics, for example in Node:

```js
import { readFile } from 'node:fs/promises';
import { loadCore, Core } from './engine/js/core.js';
import { loadPack, compilePack, setup } from './engine/js/content.js';
import { CTRL } from './engine/js/consts.js';

const core = new Core(await loadCore(await readFile('engine/freeflow.wasm')));
const content = compilePack(await loadPack(new URL('content/starter/pack.json', import.meta.url), async u => JSON.parse(await readFile(new URL(u)))));
setup(core, content, 'siege', { ctrl: CTRL.auto });
while (!core.world.outcome) { core.step(60); core.events(); }
console.log(core.world.outcome, core.world.time);
```

`core.fighters`, `core.projs`, `core.beams`, `core.props`, `core.debris` and `core.world` are live views of simulation memory. Field names are in `engine/core/src/tables.rs`. `core.cmd(name, a, b, x, y, z, k)` covers staging and networking. Useful commands are `place`, `vitals`, `force`, `form`, `crater`, `breakProp`, `ctrl`, `stage`, `daze` and `ko`.

For animation, each fighter reports `clock` (seconds from contact), `act` (one number for a whole approach and strike), `pair` and `pair_u` (role and progress in a paired move), `toss` (progress of a knockdown, or -1), `dazed` and `beat`. The events `grab`, `thud`, `beatdown` and `lastStand` mark the moments worth a sound or a camera move. The same seed and inputs replay the same fight.

### Changing the core

Install Rust with `rustup target add wasm32-unknown-unknown` and run `sh engine/core/build.sh`. It rewrites `engine/freeflow.wasm` and regenerates `engine/js/consts.js`.

- A new move kind: add it to `kind` in `defs.rs`, start it in `start_move` in `combat.rs` and run it in `energy.rs`.
- A new rule: add a field to `Rules` in `tables.rs` and a default with a unit suffix to `RULES` in `tuning.js`.
- New choreography: add it to `choreo.js`. `node --test tests/freeflow/flow.test.mjs` checks that strikes reach and grips hold.
- A new staged beat: add it to `stage` in `defs.rs`, handle it in `director.rs` and give it shots in `stageShot` in `camera.js`.
- New garments, parts and hair styles are entries in `GARMENTS`, `PARTS` and `HAIR`. New endings go in `ENDINGS`.

Before shipping any change to the scripts or styles, run `node tests/freeflow/stamp.mjs` from the repository root so browsers drop their cached copies.
