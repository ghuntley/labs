# labs: NixOS configuration for host `labs-ghuntley-com`

This repo holds the whole system configuration for this machine as a flake. devenv provides the tooling around it.

```
flake.nix                    nixosConfigurations.labs-ghuntley-com (nixpkgs pinned in flake.lock)
nixos/configuration.nix      entry point: imports + stateVersion
nixos/hardware-configuration.nix
nixos/boot.nix               GRUB
nixos/networking.nix         hostname, static IP 10.10.10.250, NetworkManager, Tailscale
nixos/ssh.nix                key-only OpenSSH, mosh
nixos/locale.nix             timezone, locale
nixos/desktop.nix            XFCE, PipeWire, printing, Firefox
nixos/users.nix              users, SSH keys, sudo
nixos/nix.nix                nix settings, allowUnfree
nixos/packages.nix           system packages, neovim, tmux
nixos/dev.nix                nix-ld, vscode-server
nixos/web.nix                nginx: serves srv/ and noyaml.com over http on port 80 (LAN, Tailscale, tunnel)
nixos/realtime.nix           loopback-only game service with persistent SQLite
nixos/tunnel.nix             Cloudflare Tunnel: labs.ghuntley.com, noyaml.com and www.noyaml.com -> nginx (ISP is CGNAT)
nixos/modules/auto-update.nix  pull-based auto-deploy (systemd timer)
packages/realtime.nix        packages services/realtime/ with Node 22 and ws
packages/site.nix            packages srv/ as a derivation
packages/noyaml.nix          packages the static site from github:ghuntley/noyaml
packages/games.nix           packages games/ (each game served at /games/<name>/)
srv/                         static site content (index.html, art/, ...)
games/chrono-fantasy/        Aeon Requiem: time-travelling 16-bit RPG with combo techs, summons, five endings and live co-op battles (ES modules, Canvas 2D + Web Audio)
games/atomic-bomberman/      Atomic Bomberman: ten-player grid battles with a server referee (ES modules, pre-rendered sprites on Canvas 2D + Web Audio)
games/fire-season/           Total Fire Ban: bushfire brigade management, volunteer HR and neon pursuits with live neighbouring shires (ES modules, Canvas 2D + Web Audio)
games/raccoon-sudoku/        Paw Pop Sudoku: 2–8 raccoons race private grids and fire ink at rival radars (ES modules, SVG + Web Audio)
games/grand-theft-raccoon/   Grand Theft Raccoon: open-world co-op heists in the infinite Sunset Keys (ES modules + local Three.js + Web Audio)
games/farty-bird/            Farty Bird: one-button bean-powered flight with smashable barricades and live one-minute flock heats (plain ES modules, Canvas 2D + Web Audio)
games/monkey-island/         The Jinx of Gibber Isle: point-and-click pirate adventure with insult duels, solo or in a shared live cove (ES modules, Canvas 2D + Web Audio)
games/you-are-the-pet/       Raise Your Human: be the virtual pet and train your owner from inside the toy, solo or with live roommates (ES modules, Canvas 2D + Web Audio)
games/lantern-pop/           Lantern Pop: riverside raccoon bubble shooter, solo or turn-based co-op (ES modules, Canvas 2D, SVG + Web Audio)
games/afterburner/           Burn Vector: supersonic on-rails jet combat across five theatres, solo or in a live co-op squadron (ES modules, custom WebGL 2 renderer + Web Audio)
games/swoopy/                Swoopy Boi: one-tap 3D magpie swooping with live races on a shared seeded street (ES modules + local Three.js + Web Audio)
games/frog-crossing/         Leapfrog Rally: endless 3D frog-crossing race with charged leaps, tongue grabs and live sprints (ES modules + local Three.js + Web Audio)
games/event-horizon-golf/    Event Horizon Golf: nine holes of orbital golf around black holes, solo or live (ES modules, custom WebGL 2 + Web Audio)
games/rocket-factory/        Orbital Joyride: 3D factory builder that ends by launching a car into space, solo or live co-op (ES modules + local Three.js + Web Audio)
games/coal-mine/             Hard Graft: laborious 3D coal mining with grid packing and heavy hauling, solo or in a live crew (ES modules + local Three.js + Web Audio)
games/chalk-walk/            Chalk Walk: relaxed solo chalking and live three-row sidewalk battles (plain ES modules, Canvas 2D + Web Audio)
games/one-more-hug/          One More Hug: a 31-second cooperative bedtime rhythm game (ES modules, Canvas 2D + Web Audio)
games/tax-advisor/           Filing Frenzy: shred bad Canadian tax advice from posts and chatbots, solo or in a live co-op firm (ES modules, Canvas 2D + Web Audio)
games/ping-zero/             Ping Zero: stealth sonar hunt in the Mariana Trench (plain ES modules, Canvas 2D + Web Audio)
games/cockroach-sim/         Underfoot: 3D cockroach simulator across four habitats, solo or in a live co-op colony (ES modules + shared Three.js + Web Audio)
games/india-traffic/         Horn OK Please: open-world driving caper through lane-free Indian traffic with live street events (ES modules + local Three.js + Web Audio)
games/music-tycoon/          Chart Toppers: music career tycoon from a 1966 bedroom to 2026, with audible songs and a shared live chart (ES modules, Canvas 2D + Web Audio)
games/time-pilot/            Time Pilot: multidirectional arcade dogfight across five eras, solo or in a live co-op squadron (ES modules, Canvas 2D + Web Audio)
games/golem-duel/            Golem Duel: third-person boss duel against a basalt colossus with live rivals (WebAssembly, WebGPU + Canvas 2D fallback)
games/hands-on/              Hands On: lifelike first-person hands at a shared table, flying a drone, sipping coffee and tossing a ball (ES modules + local Three.js + Web Audio)
games/wingline/              Wingline: Dubai BASE jump, 18 wingsuit gates and a precision parachute landing (ES modules + local Three.js)
games/earth/                 Down to Earth: true 1:1 scale Earth with a continuous zoom from orbit to the ground and live survey descents (ES modules + WebGL 2 + Web Audio)
games/maker-drift/           Maker Drift: live sandworm cutoff battles on Arrakis (ES modules + WebGL 2 + Web Audio)
games/million-jump/          Million Jump: floating skate course over an urban basin for up to eight live skaters (ES modules + local Three.js)
games/megadrop/              MEGA DROP: fisheye skyscraper skate ramp and live three-frame tenpin bowling (ES modules + local Three.js)
games/arch-600/              Arch 600: QWOP-style four-limb crossing under Bloukrans Bridge (ES modules + local Three.js)
games/decks-please/          Decks, Please: inspect pitch decks as the $5k Angel Investor (ES modules, pixel art + Web Audio)
games/doof-screen/           DOOF SCREEN: bush-doof pole balancing, LED meme deck and shed upgrades (plain ES modules + Canvas 2D)
games/hydroplane/            Hydroplane: skip across the harbor and wreck on the ferry in 11 cars (plain ES modules + local Three.js)
games/gapshift/              Gapshift: tow an MTB into a sub-second moving tunnel between two driverless trucks (ES modules + local Three.js)
games/railwing/              Railwing: live prop-plane touch-and-go on a moving freight train (ES modules + local Three.js)
games/skyspine/              Skyspine: endless downhill MTB, seeded alpine jumps and a streaming inverted city (ES modules + local Three.js)
games/sniper/                Sniper: Val d’Acier, a 3D WWII Alpine sniper valley with drop-in PvP, garrison patrols and replayable X-ray kill shots (ES modules + local Three.js)
games/rambo/                 rambo: blood yard, third-person survival shooter with mercenary waves and live drop-in PvP for up to eight players (plain ES modules + three.js)
games/surf/                  surf: music-driven track racer (plain ES modules + three.js)
games/thongs/                thongs of thunder: pub-rock rhythm game (plain ES modules + canvas 2D)
games/ute/                   nullarbor night run: 3D ute drive across the Nullarbor (plain ES modules + three.js)
games/ibis/                  bin chicken: ibis chip heist at Circular Quay (plain ES modules + canvas 2D)
games/roo/                   box the roo: first-person kangaroo boxing (plain ES modules + three.js)
games/esky/                  defend the esky: pixel-art backyard tower defence (plain ES modules + canvas 2D)
games/bunyip/                bunyip below: ASCII roguelike under the billabong (plain ES modules + canvas 2D)
games/skycat/                skycat: realistic 3D Ragdoll cat skydiving with Tony Hawk combos (plain ES modules + three.js)
games/toward-the-sky/        toward the sky: 3D backyard bottle-rocket crafting & life sim (plain ES modules + three.js)
games/trash-panda/           trash panda: nocturnal suburban raccoon stealth-heist (plain ES modules + canvas 2D)
games/grind-the-rail/        grind the rail: downhill forest skateboarding & workshop rail-building game (plain ES modules + canvas 2D)
tests/surf/                  Bombadil spec (spec.ts) + node unit tests + local server
devenv.nix                   dev shell: node, typescript, rust, chromium, bombadil, scripts
AGENTS.md                    rules for coding agents (Bombadil for property-based testing)
```

## Games / realtime

[Ten-second dash](https://labs.ghuntley.com/sdk/demo/) demonstrates invite races,
live client-reported personal bests and optional private progress sync.
[Blood Yard](https://labs.ghuntley.com/games/rambo/) shows how to start local
play immediately and join a live world in the background. Switch between the
M60, pump shotgun and chainsaw with 1–3, Q, the wheel or Swap. Hold Fire to
rev the saw. Spawns favor cover, push campers away and grant a 2.8-second
shield that drops on attack. Use the
[SDK recipes](https://labs.ghuntley.com/sdk/skill.md) and
[agent checklist](https://labs.ghuntley.com/sdk/agent.md) before integrating.
`/sdk/labs.js` is a dependency-free browser module. Games register explicitly in
`services/realtime/registry.mjs`; the service does not discover game directories.

nginx forwards `/realtime/` to `labs-realtime` on `127.0.0.1:8787` only. The
private state directory holds `/var/lib/labs-realtime/labs.sqlite` and its WAL.
Use SQLite online backup before migrations, not a copy of the live main file.
The health path is `/realtime/v1/health`. Local harnesses use throwaway state.

### World of Bloodcraft

Open `/games/bloodcraft/` on `serve-realtime`. Choose a Bloodwarden (tank), Hemomancer (ranged), Veilblade (melee) or Lifebinder (healer) and press **Enter the Vale**. Play starts locally at once and joins the shared Vale when it can. A chain of quests leads from Providence through the Borrowed Wood, the Catchment and Forkspire Heights to Valdris, the Unhandled King, in the Cathedral of Proofs. The town crier knows of one more place.

WASD or the left stick moves, dragging orbits the camera, and the wheel or a pinch zooms. Tab targets, 1–5 use abilities, R seals a Blood Pact, Shift sidesteps, F drinks a flask, E interacts, Space jumps, C opens gear, P the party, M the map and waystone travel, H recalls home, T toggles auto-run and Esc pauses. Every key can be rebound. Basic attacks gather essence and finishers spend it; some rites cost health. Ichor from fallen foes infuses gear with Thirst, Fury or Vigour. Foes follow threat (110% in melee, 130% at range) and telegraph their attacks on the ground. Valdris has three phases with cleaves, pools, a shared soak, an interruptible chant, echoes that ward him and a collapsing ring. Parties hold four; companions fill empty seats.

`vale-v2` seats eight heroes. The hub and offline play run the same simulation, `games/bloodcraft/src/realm.js`, which owns mobs, threat, telegraphs, the boss, parties, pacts and AI adventurers. Clients send a pose and up to six sequenced commands; the hub range-checks and budgets damage. Each client judges its own footing in telegraphs so that dodges feel fair. Emotes are a fixed list. A roster of up to four heroes is saved in schema 2 of the `auto` slot, and schema 1 saves migrate. `valdris-v1` ranks the fastest unassisted victories. Preferences stay on the device (`bloodcraft.prefs.v2`). Models, textures, icons, music and sound are generated in code. Three.js is Skyspine’s vendored build; the fonts are [Cinzel](games/bloodcraft/fonts/OFL-Cinzel.txt) and [Alegreya Sans](games/bloodcraft/fonts/OFL-AlegreyaSans.txt). `?demo=1` runs the autopilot and `?trailer=1` exposes `window.__BLOODCRAFT__` for deterministic capture.

Run `node --test tests/bloodcraft/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation`: `tests/bloodcraft/spec.ts` on `/games/bloodcraft/` and `flow.spec.ts` on `?demo=path` for two minutes each, `boss.spec.ts` on `?demo=boss` for 100 seconds, and `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. Run `node tests/bloodcraft/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` for real touch and two profiles.

### Aeon Requiem

Open `/games/chrono-fantasy/` on `serve-realtime`. An original time-travelling RPG in the spirit of the 16-bit classics: seven chapters across nine maps, five heroes, dual and triple techs, area attacks, Aeon summons that teach spells, and five endings shaped by what you change in the past. WASD/arrows walk, Shift runs, E/Enter/Space confirms, Esc/M opens the menu, G walks to the objective, T lists travellers, 1–8 emote. In battle Space lands a timed strike or guard, F toggles auto-battle, R changes speed and Tab switches hero. On touch, drag to walk, tap to go there and tap A to interact. Gamepads work too.

`ages-v1` on `/realtime/v1/` seats eight travellers who see each other across the ages. Up to three can link parties by request or invite link. The hub then runs their shared battles with the same simulation in `games/chrono-fantasy/js/`: each player commands their own heroes at the host's level, and a combo between two players gains 30% Resonance. Everyone in the room wears down one Echo Raid boss, reachable from the title screen. Solo play starts instantly offline, raids fill with AI allies, and a dropped connection carries the fight on locally. One autosaved chronicle uses the `auto` slot (conflicts are chosen, never merged); settings stay in `chrono-fantasy.settings-v1`. `raid-v1` is an opt-in casual board. All art, the pixel font and 22 music tracks are generated in code.

For silent capture use `?trailer=1`. `window.__AEON__` exposes `load`, `step(seconds = 1/60, n)`, `move`, `walk`, `scene`, `direct`, `next`, `fight`, `act`, `foe`, `auto`, `cinema`, `title`, `hud`, `state` and an audio `log`.

Run `node --test tests/chrono-fantasy/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/chrono-fantasy/socket.mjs`. On an empty `serve-realtime`, run `node tests/chrono-fantasy/browser.mjs` with `CHROME`, `playwright-core` on `NODE_PATH` and optionally `AEON_URL`. Run headless Bombadil with `--instrument-javascript inline --exit-on-violation`: `tests/chrono-fantasy/spec.ts` on the game and `flow.spec.ts` on `?demo=1` for two minutes each, and `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. [Feel checks](tests/chrono-fantasy/feel.md).

### Atomic Bomberman

Open `/games/atomic-bomberman/` on `serve-realtime`. **Battle** starts an offline match against bots at once. **Quick Match** starts locally and moves into a shared arena when another player arrives. **Private Room** creates or joins a match by eight-character code or invite link. **Match Setup** picks one of eight arenas, six layouts, 2–10 bombers, one or two local players, three bot levels, wins needed, round time, closing walls, ghosts and teams.

Arrows or WASD move, Space drops a bomb, and Enter, E or Shift uses an action. Esc pauses and M mutes. Gamepads and touch (stick plus two buttons) work too, and keys can be rebound. With two local players, the first uses arrows, Enter and Right Shift; the second uses WASD, Space and G.

Blasts run in a cross and chain through other bombs. Bricks hide extra bombs, flame, golden flame, skates, kick, boxing glove, power glove, line bomb, jelly bombs, a detonator, mystery boxes and two strengths of contagious curse. Arenas add arrows, conveyors, warps, trampolines, ice and regrowing blocks. Near the end the walls spiral inward. Knocked-out bombers haunt the rim as ghosts and return if one of their bombs scores a kill.

`arena-v2` (drop-in, up to eight people) and `party-v2` (invite, up to ten) are refereed on the hub, which runs the same rules and bots in `games/atomic-bomberman/core/` and fills empty seats with bots. Browsers predict their own movement and send only position and button presses. The hub checks movement, owns bombs, flames, items and scores, and accepts a browser's report of its own hit only where fire recently burned. Hidden items never leave the hub. Cached v1 clients keep their separate modes. Settings (`atomic-bomberman.prefs-v2`) and lifetime totals (`atomic-bomberman.record-v2`) stay on the device. No boards or cloud saves.

Sprites and arenas were modelled and baked in Blender by `tests/atomic-bomberman/art/`. Music and effects are synthesized in the browser. Announcer lines were generated with Kokoro TTS (Apache 2.0). Lettering uses [Titan One](games/atomic-bomberman/assets/titan-OFL.txt) and Paw Pop Sudoku's [Nunito](games/raccoon-sudoku/assets/nunito-OFL.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `scene({arena, seed, players, scheme, warmup})` builds a match, `step(1/60, frames)` advances and draws, `camera(x, y, zoom)` frames it, `ctl` places bombers and bombs, `events()` drains what happened and `titleCard()` shows the end slate.

Run `node --test tests/atomic-bomberman/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/atomic-bomberman/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/atomic-bomberman/spec.ts` on `/games/atomic-bomberman/` (add `--allow-url 'http://localhost:8766/games/atomic-bomberman/*'`) and `flow.spec.ts` on `/games/atomic-bomberman/?quickround=15`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. Separately run `node tests/atomic-bomberman/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` (override `BOMBER_URL`). See [feel checks](tests/atomic-bomberman/feel.md).

### Total Fire Ban

Open `/games/fire-season/` on `serve-realtime`. **Take command** puts you in charge of the brigade in the fictional Shire of Muddle Creek for a five-day summer. Spend the off-season budget on fire breaks that stop ground spread, grading the fire trails trucks need to reach the bush, hazard-reduction burns and up to three leased aircraft. Roster named volunteers around morale and fatigue, settle an HR incident before each shift and decide whether to declare a Total Fire Ban. Each shift brings a fire danger rating, a forecast spread outline and telegraphed wind changes. Send trucks, lay air drops and cut emergency dozer lines. When a firebug is spotted, an optional top-down pursuit with wanted stars, a minimap and a mission card decides between a bounty and more fires.

Mouse or touch: drag (or tap) to cut breaks, tap trails and burn sites, tap a fire to send the nearest truck, tap or drag to aim an air drop, drag or right-drag to pan, scroll or pinch to zoom. Keyboard: 1–4 tools, arrows/WASD move the cursor, Enter or E acts, Z undoes, G starts the shift, Space holds the clock, F fast-forwards, C chases, H calls for aid, M mutes, Esc pauses. In pursuits drive with WASD/arrows, drift with Space and boost with Shift, or use the touch stick and buttons.

Play starts locally. `front-v1` seats up to four commanders as neighbouring shires on one forecast. Each client simulates its own district and reports a bounded summary; the hub (`services/realtime/fire-season.mjs`) assigns borders, keeps the mutual-aid ledger and opens joint boundary fires for pairs on shift together, paying both when both halves are out. Local AI captains hold empty borders and play offline. Pausing leaves the seat. The optional `summer-v1` board takes casual client-reported scores, and the `auto`/1 slot keeps best score, summers, wins, busts and commendations through `games/progress.js`, with no legacy import or automatic merge. Preferences stay in `fire-season.prefs-v2`. Art and audio are generated in code. Fonts: [Alfa Slab One](games/fire-season/fonts/alfa-OFL.txt), [Barlow](games/fire-season/fonts/barlow-OFL.txt), [Barlow Condensed](games/fire-season/fonts/barlowcondensed-OFL.txt) and [Yellowtail](games/fire-season/fonts/yellowtail-LICENSE.txt).

For silent capture use `?trailer=1` and wait for `window.__TRAILER__`. `start(seed)`, `step(seconds = 1/60, frames = 1)`, `skip(seconds)`, `camera(x, y, zoom)`, `hud(on)`, `chase()` and `state()` drive the real game without network or wall-clock time.

Run `node --test tests/fire-season/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/fire-season/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each on `/games/fire-season/` with `tests/fire-season/spec.ts` and on `/games/fire-season/?quick` with `flow.spec.ts`, then `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `?quick` shortens shifts and records nothing. Run `node tests/fire-season/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` for real touch, a full season and two live profiles (override with `FIRE_URL`). See [feel checks](tests/fire-season/feel.md).

### Paw Pop Sudoku

Open `/games/raccoon-sudoku/` on `serve-realtime`. **Quick battle** searches for up to eight seconds, then starts against Mochi if no one joins. **Solo vs AI** starts immediately, including offline. **Play with friends** creates or joins a private 2–8 player room. Share its eight-character invite or link. The host starts once everyone is present.

Finish your own grid first or pop every rival’s seven hearts. Tap a cell and a number; toggle Notes to pencil in candidates. A correct digit gives one charge, plus one per completed row, column or box and every third placement less than 12 seconds apart. Wrong guesses break the combo and lock placement for 1½ seconds. Spend up to seven banked charges on radar: a **Shot** costs two, a **3×3 Paw Splash** costs five and can take two hearts. A hit on any filled square splashes ink and grants four seconds of shielding; solve another square to clear ink early. A miss scans the neighbourhood: aim at `!`, avoid popped `×`. Empty readings can go stale.

Keyboard: arrows or WASD, 1–9, N for notes, Backspace to erase notes, R for radar, Q/E for rival, Space for shot size and Enter to fire. M mutes; Esc pauses solo or opens the online menu without stopping the clock. Settings include three AI speeds, music, effects and motion. Only preferences (`paw-pop.preferences-v1`) stay on device. No score submissions or saved puzzles. Original SVG art and synthesized sound; bundled [Fredoka](games/raccoon-sudoku/assets/fredoka-OFL.txt) and [Nunito](games/raccoon-sudoku/assets/nunito-OFL.txt).

`battle-v1` (invite) and `quick-v1` (automatic queue) use the SDK’s room API. The hub starts a private referee after countdown. A server-only seed and per-seat transformations produce equally difficult puzzles solvable by forced singles. Only commands travel upstream; each player receives their own view, never a solution, rival grid or rival command. The service and local AI use the same rules. Leaving or losing a seat after the 30-second reconnect grace forfeits; the 30-minute room limit ends stalled games without a win.

Run `node --test tests/raccoon-sudoku/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. Against an empty `serve-realtime`, run `node --test tests/raccoon-sudoku/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` (override `PAW_URL` for another localhost port). Run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/raccoon-sudoku/` using `tests/raccoon-sudoku/spec.ts` at 1024×768 and `flow.spec.ts` at 390×844 for two minutes each; run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. See [feel checks](tests/raccoon-sudoku/feel.md).
### Grand Theft Raccoon

Open `/games/grand-theft-raccoon/` on `serve-realtime`. **Hit the streets** starts locally, then drops you into a crew of 1–6. Tip the green bin in front of you, steal the skateboard on the left, or head straight up the sidewalk to Moon Donuts. Gold diamonds mark heists. Crack the vault, taunt nearby or shake the paw patrol, take the jackpot and deliver it at the mint ring. Have a different raccoon distract the guards for a 25% bonus. Each block has another job.

WASD/arrows move, drag to orbit, Shift sprints or boosts, Space jumps, E grabs/tips/delivers, F takes a ride or dismounts, H honks or taunts, M toggles audio and Esc pauses. Push the touch stick to its edge to sprint. Up/down are gas/reverse, left/right steer. Drift a trolley, ollie the board over a bin for a burst, or plough through hedges on the mower or in the truck (hold Space to handbrake). Hide in shrubs, alleys or raided dumpsters to bank hot cash. After a bust, leave the alley hideout and recover the bag. The sliders menu has input remapping, solo play, optional night radio, quality and comfort controls.

`keys-v1` on `/realtime/v1/` uses `/sdk/labs.js`. The hub chooses a seed, owns the expiring prop ledger, car claims, crew heat, loot and job stages, and folds acknowledged contacts in arrival order. Movement, pursuit AI and captures are casual, locally simulated; the hub does not validate physics. Distant blocks regenerate from signed coordinates. The 25 resident blocks share fixed-capacity GPU batches. The hub drops an empty room; pause releases a seat. Run totals are in memory, preferences only in `grand-theft-raccoon.preferences-v1`. No board, public submissions or cloud saves. Original art, lightmaps and sound are generated locally with Skyspine’s [Three.js](games/skyspine/vendor/three.LICENSE.txt) and [Barlow](games/skyspine/assets/OFL.txt) and Arch 600’s [Barlow Condensed](games/arch-600/assets/OFL.txt).

Run `node --test tests/grand-theft-raccoon/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For the real socket fixture, run `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/grand-theft-raccoon/room.test.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/grand-theft-raccoon/` for `tests/grand-theft-raccoon/{spec,flow.spec}.ts` (2m each), and `catalog.spec.ts` from `/` and `/games/` (1024×1100, 25s each). Run `node tests/grand-theft-raccoon/browser.mjs` separately with `CHROME`, `playwright-core` on `NODE_PATH` and an empty local room for real touch events and a two-profile heist. Set `RACCOON_URL` to use another localhost port.
### Farty Bird

Open `/games/farty-bird/` on `serve-realtime`. **Fly!** starts an endless solo flight immediately, including offline. Tap, click, Space, ↑, W or F to toot; hold (or Shift, ↓, S, right click) to spend a pip of gas and rip through the next gap, smashing cracked barricades. Exhaust drifts down and back onto hecklers, candles and air fresheners. Beans and cabbage refill gas, chili grants a few seconds of fiery invincibility and fizz forgives one crash. Style chains a multiplier up to ×5 across four venues. Esc/P pauses, R restarts, M mutes. Settings cover volume, shake, flash, zoom, vibration, hints, hold/double-tap/second-key ripping, a rebindable key and slower solo speed (kept off the leaderboard).

**Flock Battle** starts a 60-second heat at once against three bots and joins `flock-v1` (up to eight seats) in the background. The hub in `services/realtime/farty-bird.mjs` owns the heat clock, shared seed, first-come golden beans, capped standings and crowns; a lone founder may carry in the heat already started. When a second person arrives the bots leave. Flight is client-simulated; the victim of a crop-dusting reports it in state and the culprit is credited from that. Crashed birds drop back in.

Opt in under **Leaderboard · Progress** before a flight to publish to the casual `score-v1` or `battle-v1` boards. The `auto/1` slot and `labs.farty-bird.auto-v1` mirror hold lifetime totals only (unlocks derive from them), with no legacy import or automatic merge. Preferences and chosen cosmetics stay in `farty-bird.prefs-v1`. Original canvas art and synthesized sound and music; [Lilita One](games/farty-bird/assets/lilita-OFL.txt) and Paw Pop Sudoku’s [Nunito](games/raccoon-sudoku/assets/nunito-OFL.txt).

For silent capture use `?trailer=1` and wait for `window.__TRAILER__`: `reset({seed, venue, rivals, at, skin, hat, hud})`, `step(1/60)`, `until('smash')`, `tap()`, `press()`, `release()`, `rip()`, `give('chili')`, `crash()`, `speed(0.3)`, `camera({zoom, x, y, dx, dy})`, `events()` and `state()`.

Run `node --test tests/farty-bird/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each on `/games/farty-bird/` with `tests/farty-bird/spec.ts` and on `/games/farty-bird/?debug` with `flow.spec.ts`; run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. Run `node tests/farty-bird/browser.mjs` on an empty server with `CHROME` and `playwright-core` on `NODE_PATH` (override `FARTY_URL`) for real touch, two profiles, score publication and offline play.

### Swoopy Boi

Open `/games/swoopy/` on `serve-realtime`. An unofficial 3D fan remake of Rohan Nowell’s 2020 magpie game. **Swoop!** starts a Classic run immediately, including offline. Click, tap or Space dives across the street in a U-shaped arc; tap again mid-dive to pull up early. S, ↓ or right-click drops one of ten droppings. E, Shift or K releases the cassowary stampede once the meter is full. M mutes; Esc or P pauses. Each extra head in one swoop multiplies the points, as does swooping the same local again. Armed posties can only be hit from behind, spiky-helmet cyclists can’t be swooped at all, and Cranky Col guards one side at a time. Three feathers. Classic moves from Jacaranda Corner to FreshWay Shops to Banksia Esplanade as the score climbs; lifetime swoops unlock new locals and plumage in the Nest. Settings hold graphics quality (Auto, Low, Medium, High), shake, flash and motion sliders down to zero, volumes, captions, hold-to-dive, a path guide, an unranked assist and key rebinding. Preferences stay in `swoopy.prefs-v1`.

Races last 90 seconds over three legs of one seeded course, where every pedestrian’s path is a pure function of seed and time. `flock-v1` is a public drop-in for up to eight birds: the hub adopts the first racer’s seed and start, owns the round clock and keeps a capped, client-reported score per seat. AI magpies replay deterministic flights to fill the field to four, and a race started offline carries on locally. `mates-v1` is a private invite room for 2–8. Casual scores may go to the `score-v1` and `race-v1` boards; the `auto` slot keeps bests and lifetime totals. Original procedural art, music and sound; Three.js from [Skyspine](games/skyspine/vendor/three.LICENSE.txt), Nunito from [Paw Pop Sudoku](games/raccoon-sudoku/assets/nunito-OFL.txt) and [Lilita One](games/swoopy/assets/OFL.txt). For silent deterministic capture use `?trailer=1`; `window.__TRAILER__` exposes `reset`, `camera`, `step`, `skip`, `swoop` and `events`.

Run `node --test tests/swoopy/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. On an empty `serve-realtime`, run `node tests/swoopy/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` (override `SWOOPY_URL`) for real touch, two live profiles, a private room and offline play. Run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/swoopy/?demo=10` using `tests/swoopy/spec.ts` and `flow.spec.ts` for two minutes each; run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each.

### The Jinx of Gibber Isle

Open `/games/monkey-island/` on `serve-realtime`. **Set sail** starts at once, offline too. Before midnight, ex-clerk Ned Fairweather must win the champion's rosette, recover the Grinning Idol and light a way through the ghost fog to stop Captain Gloam. Click or tap to walk, talk and take; double-tap to hurry. Right-click, long-press or **Look** inspects. Pick or drag an item onto a target, or combine two items. **Spot** (Space) marks what can be used, the lantern (H) gives three strengths of hint, J opens the log, Tab the chart and C the Cove. Arrow keys, Enter and I work the scene from the keyboard; 1–9 pick lines. Insult duels teach you the lines thrown at you and the comebacks used against you. Losing only costs a little renown.

`cove-v1` is a live drop-in for up to eight pirates. Clients report bounded pose, progress and step masks; only indices into fixed tables cross the wire. The hub referees consensual insult duels, bottled hints, thanks and deed news with the same `cove.js` rules that run the local rogues offline. Opt in under **Leaderboard · Progress** to publish to the casual `renown-v1` board. The `auto/1` slot and `labs.monkey-island.auto-v1` mirror keep the current voyage, best renown and finishes, with no legacy import or automatic merge. Preferences stay in `monkey-island.settings-v1`. Art, music and sound are generated in code. Lettering uses bundled [Eczar](games/monkey-island/assets/eczar-OFL.txt) and [Alegreya Sans](games/monkey-island/assets/alegreya-sans-OFL.txt). For silent fixed-step capture use `?trailer=1` and drive `window.__film`.

Run `node --test tests/monkey-island/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/monkey-island/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/monkey-island/spec.ts` on `/games/monkey-island/` and `flow.spec.ts` on `/games/monkey-island/?quick=1`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/monkey-island/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` plays the full story by mouse and covers real touch, two profiles, the leaderboard and capture; set `ISLE_URL` for another port. [Feel checks](tests/monkey-island/feel.md).

### Leapfrog Rally

Open `/games/frog-crossing/` on `serve-realtime`. **Hop in!** starts an endless run at once, online or off. Cross roads, rivers, lily ponds and railways through five biomes while Gertrude the heron closes from behind. You have three hearts; each gate restores one and pays a placing bonus.

Arrows or WASD hop. Hold Space to charge a two- to four-row leap over cars and water (vans, buses, lorries and trains are too tall), press a direction while charging to aim, and nudge sideways once in mid-air. You carry three leaps; they regrow, faster with flies and near misses. E, J, F or right-click works the tongue: it eats flies, zips you to golden grab rings, logs, pads and rivals, and hauls you out if you have just fallen in. Hop into a rival to leapfrog them. Q croaks, M mutes, Esc pauses, R retries. On touch, use the pad and buttons, or tap, swipe and press-and-hold on the course. Gamepads work too.

Rows, snacks, stunts and gates are scored separately. Chained stunts multiply up to ×5. Three rolling missions unlock ten cosmetic frogs. Settings cover rebinding, tap-to-charge, shake, flashes, captions and unranked practice assists.

`rally-v2` seats eight live frogs on one course; computer rivals fill the pack to four. All traffic derives from a shared seed and clock, so none is sent. The hub (`services/realtime/frog-crossing.mjs`) owns that seed and clock, referees contested golden dragonflies and gate crowns, and runs 45-second sprints for most rows gained whenever two or more frogs are racing. Late joiners and stragglers drop in beside the pack. Poses and scores are casual client reports. Opt in at **Leaderboard · Progress** before a run to publish to `rally-v2`. The `auto/2` slot and `labs.frog-crossing.auto-v1` mirror hold records, totals and mission progress; `auto/1` from the first edition is read and replaced at the next checkpoint, with no legacy import or automatic merge. Preferences stay in `frog-crossing.settings-v2`. Art and audio are generated in code, using Skyspine’s [Three.js](games/skyspine/vendor/three.LICENSE.txt) with [Fredoka](games/frog-crossing/fonts/fredoka-OFL.txt) and [Nunito](games/frog-crossing/fonts/nunito-OFL.txt).

For deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({seed, row, x, t, bots, auto, hud, heron})` stages a run, `camera('play' | 'orbit', {yaw, pitch, dist, fov, dur, yaw2, ...})` frames it, `hop`, `leap(n, dir)`, `charge`, `release`, `tongue` and `at(sec, fn)` drive it, `skip(sec)` fast-forwards and `step(dt)` advances and draws. `events()` lists what happened and `audio({seconds, events, music})` renders it offline with the game’s synth.

Run `node --test tests/frog-crossing/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/frog-crossing/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/frog-crossing/` for `tests/frog-crossing/{spec,flow.spec}.ts` (2m each) and `catalog.spec.ts` from `/` and `/games/` (1024×1100, 25s each). On an empty server, `node tests/frog-crossing/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, real multi-touch, two profiles, the leaderboard and capture; set `FROG_URL` for another port. [Feel checks](tests/frog-crossing/feel.md).

### Event Horizon Golf

Open `/games/event-horizon-golf/` on `serve-realtime`. **Tee off** starts a nine-hole solo tour (par 34) at once, including offline. Drag back anywhere and release to swing, or aim with the arrows or WASD (Shift for fine control) and swing with Space. Black holes bend every flight; passing close pays a slingshot boost, and crossing the event horizon costs a stroke. Turf catches the ball and an anchor stops it in the lit grid outside each grip ring. Space or **Drop** stops a drive early. Q switches club, H asks the caddie, C toggles the overview, F fast-forwards, M mutes and Esc pauses. Later holes add orbiting asteroids, spin currents, a wormhole, a white hole, ice, dust, a binary pair and pulsar beams. **Holes** opens any hole for practice. Settings cover shake, flash, camera motion, confirm-to-shoot, guide length and solo assists.

`open-v1` is a live drop-in for up to eight golfers playing the same hole at once; `club-v1` is a private five-hole match for 2–8. The hub owns the clock, hole order, fed mass (each swallowed ball strengthens gravity for everyone), the golden star, the first-in bonus and the points table. Ball flight is casual and simulated on each client from a deterministic fixed-step model; peers replay one another's launch parameters. Bots fill an empty course. Casual tour scores may use the `tour-v1` board. Best scores per hole and tour records use the `auto` slot with optional sync. Preferences and an unfinished tour stay on the device (`event-horizon-golf.prefs-v1`, `event-horizon-golf.run-v1`). Original procedural art and synthesized sound; type is [DM Serif Display](games/event-horizon-golf/fonts/OFL-DMSerifDisplay.txt) and [Outfit](games/event-horizon-golf/fonts/OFL-Outfit.txt). `?trailer=1` exposes `window.__EHG_TRAILER__` for deterministic capture.

Run `node --test tests/event-horizon-golf/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. With `REALTIME_ROOT` pointing at the built package, `live.test.mjs` also runs through real sockets. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/event-horizon-golf/` using `tests/event-horizon-golf/{spec,flow.spec}.ts` for two minutes each, and `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. Run `node tests/event-horizon-golf/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` for real touch and two profiles (override `GOLF_URL`).

### Burn Vector

Open `/games/afterburner/` on `serve-realtime`. A fast on-rails arcade jet combat game: sweep the reticle over up to six enemies to lock them, fire a salvo of homing missiles, and fight through Coral Run, Ember Canyon, Frostfjord, Thunderhead and Cinder Reach to bring down the flying fortress Leviathan. After victory you can fly on into harder loops.

Steer with WASD or the arrows. Hold Space, J or the left mouse button for the cannon; K, F, Enter or the right button fires missiles; Q and E (or a double tap left or right) barrel roll; hold Shift or L for the afterburner. Esc or P pauses and M mutes. Gamepads work, and touch gets a floating stick plus Gun, Missile, Roll and Burn buttons with automatic cannon fire. Rolling just before impact is a perfect dodge. The afterburner quickens locks, multiplies score by 1.5 and outruns missiles. Chained kills raise the multiplier, aces decoy missiles with flares, and an extra jet arrives every 250,000 points. Settings cover graphics quality, shake, flashes, camera motion, music and effects volume, key remapping, inverted pitch, mouse steering, toggle boost, automatic fire, aim assist, subtitles and unranked reinforced armor.

**Launch** starts locally with two AI wingmen and joins `sortie-v1` on `/realtime/v1/` through `/sdk/labs.js`; **Fly solo** stays offline. The hub runs the same rules as the browser (`games/afterburner/js/rules.js`) and owns the sortie clock, the seeded wave schedule, enemy health, kill credit, assists, the shared objective and the Overdrive meter for up to four pilots. Hitting what a wingman just hit is a crossfire for bonus damage. Shooting down the missile chasing a wingman saves them and repairs their armor. Teamwork and close formation charge Overdrive, which gives everyone unlimited missiles and double score. Flight, incoming fire and personal score are simulated by each client; the hub bounds and rate-limits reported damage. AI wingmen leave when a second pilot arrives. Pausing releases the seat, and a dropped connection continues locally.

Opt in under **Leaderboard · Progress** before a run from the first stage to publish to the casual `sortie-v1` board. The `auto/1` slot and `labs.afterburner.auto-v1` mirror keep best score, furthest stage, kills, sorties and wins, with no legacy import or automatic merge. Preferences stay in `afterburner.prefs-v1`. The renderer, models, textures, music and effects are generated in code. Terrain heightfields in `assets/*.bin` were eroded offline by `tests/afterburner/terrain-gen.mjs`. Lettering uses bundled [Chakra Petch](games/afterburner/assets/OFL.txt).

For silent deterministic capture open `?trailer=1` (optionally `&q=ultra`) and wait for `window.__TRAILER__`. `await setup({stage, seed, skip, s0, hud, cam, livery})` stages a scene, `camera(fn)` and `script` direct it, `step(dt = 1/60, speed = 1)` advances and draws, and `cues()` returns sound cues for mixing.

Run `node --test tests/afterburner/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/afterburner/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` (without a GPU, set `REAL_CHROME="$CHROME" CHROME="$PWD/tests/afterburner/chrome-webgl.sh"`) for two minutes each: `tests/afterburner/spec.ts` on `/games/afterburner/?q=min` and `flow.spec.ts` on `/games/afterburner/?quick=1&q=min`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 30 seconds each. `node tests/afterburner/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, real multi-touch, two profiles, the leaderboard, offline play and capture; set `AFTERBURNER_URL` for another port. [Feel checks](tests/afterburner/feel.md).

### Raise Your Human

Open `/games/you-are-the-pet/` on `serve-realtime`. You are the virtual pet inside a cheap keychain egg, and nine-year-old Duncan is holding it. **Hatch!** starts a five-day life at once, offline too: his bedroom, maths class under Mrs Pruitt’s eye, an afternoon with three-year-old Tank, 3 A.M. and Show and Tell. Beep to call your human, then jump into the button you really want to drag his cursor onto it. Good care trains him to choose better. Without him, spend Zap to hack a button yourself. Keep Tummy and Fun up, hop the flush, kick germs and poop, and pick one of three mutations after each day.

A/D or arrows move, Space or W jumps (hold to reach a button), E or L beeps, J, K or Shift kicks, S or ↓ poops. Esc pauses and M mutes. Touch and gamepads work. Settings cover remapping, volume, shake, flashes, tilt, captions, hints, larger text and unranked assists.

**Roommates** starts a 90-second round with bots and joins `roomies-v1` on `/realtime/v1/` through `/sdk/labs.js`. When a second person arrives, up to six pets share the hub’s round. The referee in `games/you-are-the-pet/js/referee.js` runs both and owns the clock, the shared human and cursor, first-come snacks, shoves, hazards and the Hype meter that starts a party. Movement and personal score are simulated by each client; the hub caps scores. Leaving or losing the connection returns you to bots.

Opt in under **Leaderboard · Progress** before a run to publish to the casual `life-v1` or `roomies-v1` board. The `auto/1` slot and `labs.you-are-the-pet.auto-v1` mirror keep best scores, lifetime totals and discovered forms, with no legacy import or automatic merge. An unfinished life (`you-are-the-pet.run-v1`) and preferences (`you-are-the-pet.prefs-v1`) stay on the device. Art, music and sound are generated in code. Lettering uses [Bagel Fat One](games/you-are-the-pet/fonts/bagel-OFL.txt), [Nunito](games/you-are-the-pet/fonts/nunito-OFL.txt) and [Silkscreen](games/you-are-the-pet/fonts/silkscreen-OFL.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({day, seed, muts, at, hud})` or `party({venue, bots, at})` stages a scene; `call(icon)`, `bonk(icon)`, `fire(icon)`, `press(action)`, `input({x})`, `spawn()`, `pest()`, `say()` and `act(fn)` direct it; `camera()`, `rate()` and `overlay()` frame it; `step(1/60)` advances and draws; `events()` drains what happened.

Run `node --test tests/you-are-the-pet/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/you-are-the-pet/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/you-are-the-pet/?quick=1` for two minutes each with `tests/you-are-the-pet/spec.ts` and, on an otherwise empty room, `flow.spec.ts`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/you-are-the-pet/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers real multi-touch, two profiles, the leaderboard, offline play and capture; set `PET_URL` for another port. [Feel checks](tests/you-are-the-pet/feel.md).

### Lantern Pop

Open `/games/lantern-pop/` on `serve-realtime`. Drag and release to shoot; pull back down to cancel. Tap the raccoon or the next bubble to swap. On desktop, aim and click or use A/D or ←/→ (Shift for precision) and Enter/↑. Swap with right-click, Space or S. M mutes; Esc opens settings. Connect three, touch a lantern to pop its ring, or knock out the supports to drop a whole branch. Bank shots earn extra points. A miss costs one heart, three consecutive matches restore one and a stage clear restores two. Don't let a bubble stick below the lower marks.

Play starts locally. `river-v1` seats one to four guests. The hub shares the shot solver and tuning in `games/lantern-pop/js/` with the preview. It decides the next shooter, board, hearts and points. With company, a turn passes on release, disconnect or after 30 seconds idle; solo has no timer. Tap the player count for the breakdown, including departed guests. No saves, public submissions or audio downloads. **River at Dusk** is an original 16-bar loop synthesized by a worker. HUD lettering uses Skyspine's [Barlow](games/skyspine/assets/OFL.txt).

For silent capture at 1920×1080 use `?trailer=1`. After fonts and images load, `window.__LANTERN__` exposes `aim(milliradians)`, `swap()`, `shoot()`, `step(seconds = 1/60)` and `state()`. Capture the page after each step to include the SVG character. No automatic shots, wall clock or network room.

Run `node --test tests/lantern-pop/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For the real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/lantern-pop/socket.mjs`. On an empty `serve-realtime`, run `node tests/lantern-pop/browser.mjs` with `CHROME`, `playwright-core` on `NODE_PATH`, and optionally `LANTERN_URL`. Run headless Bombadil with `--instrument-javascript inline --exit-on-violation` against the game with `tests/lantern-pop/{spec,flow.spec}.ts` for two minutes each. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. [Feel checks](tests/lantern-pop/feel.md).

### Orbital Joyride

Open `/games/rocket-factory/` on `serve-realtime`. **Start building** plays the solo campaign at once, offline too. Put drills on deposits, smelt ore, assemble parts and run belts into the Launch Hub. Five delivery phases raise the tower, stack and fuel a rocket and build a convertible; the payoff is a 30-second launch into orbit, followed by optional encore launches. Machines accept belts on any side and output at the yellow arrow. Belts are free, route themselves around obstacles, bridge crossings and add a splitter when dragged out of a busy line. Power shortages slow the whole factory. Removal refunds everything. **Hint** (or a click on one goal) sketches the next production line and can optionally build it at normal cost.

Click or tap to build and inspect. Drag from a machine (mouse) or use the Belt tool to connect. WASD, right-drag or one-finger drag pans; wheel or pinch zooms; Q/E or a two-finger twist turns the camera and R turns a building. 1–0 pick tools, B belts, Tab cycles recipes, X removes, Z undoes, H hints, Space fires Overdrive, F changes speed, U upgrades, G field guide, P pings in co-op, M mutes, Esc backs out. Arrows and Enter drive a keyboard build cursor. On touch, aim the ghost and press Build.

**Co-op factory** joins the drop-in `yard-v1` world for up to four builders sharing one layout, stockpile and rocket. The hub runs the same deterministic simulation (`games/rocket-factory/js/sim.js`, shipped by `packages/realtime.nix`) and accepts only bounded, sequenced build orders; clients predict their own orders and reconcile. Demolition is rate limited while others are present. The crew site lasts while someone is connected; a hidden tab keeps its seat for the usual 30-second grace.

Solo progress is one compact checkpoint in `auto/1` (mirrored in `labs.rocket-factory.auto-v1`), written every 20 seconds, on each phase and on leaving. Conflicts are chosen by hand, never merged. The first launch of a run may be published, opt-in, to the casual `launch-v1` board (100000 minus seconds played). Preferences stay in `rocket-factory.prefs-v1`. Models, textures, music and sound are generated in code. Three.js is [Skyspine’s build](games/skyspine/vendor/three.LICENSE.txt); type is [Chivo](games/rocket-factory/assets/chivo-OFL.txt) and [Barlow Condensed](games/arch-600/assets/OFL.txt).

`?demo=N` (0–5, with optional `&turbo=10`, `&near=1`, `&auto=1`) starts a throwaway factory that never touches saves. For silent fixed-step capture open `?trailer=1` and drive `window.__ROCKET_TRAILER__`: `scene(phase, lines)`, `orbit({at, from, to, dur})`, `camera(pos, at, fov)`, `build()`, `timelapse()`, `stage(n)`, `crew([...])`, `boost()`, `celebrate()`, `launch(seconds)`, `skip(seconds)` and `step(dt = 1/60)`.

Run `node --test tests/rocket-factory/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For the socket test run `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/rocket-factory/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/rocket-factory/spec.ts` on `/games/rocket-factory/`, `flow.spec.ts` on `?demo=0&turbo=10` and `launch.spec.ts` on `?demo=4&near=1&turbo=10`; run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/rocket-factory/browser.mjs` needs `CHROME`, `playwright-core` on `NODE_PATH` and an empty server (override with `ROCKET_URL`). [Feel checks](tests/rocket-factory/feel.md).

### Hard Graft

Open `/games/coal-mine/` on `serve-realtime`. **Clock on** starts a shift in Blackhollow Colliery No. 4 at once, offline too. Cut irregular lumps out of the coal face one swing at a time, heave them up, rotate and fit them into a gridded carrying frame, then haul the load uphill to the weighbridge without toppling. Kilograms carried earn promotion from Trapper to Overman and open deeper districts. Scrip buys better picks, frames, harnesses, boots, lamps and flasks. Company colliers work alongside a lone player.

WASD walks, the mouse looks (or drag, or ←/→), and holding Space or the left button works: hold and release in the gold band to strike, hold to lever, heave and unload. Q/E brace against a tipping load and Shift grips both straps. Tab packs, C sets the frame down, T drinks tea, R splits or knaps a lump, X picks the next lump, F uses or steps back, G calls out, M mutes and Esc pauses. On the packing board drag or click lumps; R, right-click or the wheel turns, F flips, G finds a gap, Z undoes and X leaves a lump behind. Arrows and Enter work too. Touch gets a stick, drag-look and context buttons; standard gamepads work and keys can be rebound.

Up to eight colliers drop into the `pit-v1` world. The hub runs the same rules as solo play (`games/coal-mine/js/pit.js`, shipped by `packages/realtime.nix`) and owns the coal in each face, loose lumps and the crew wagon. Cutting one lump together gives it to whoever did most and pays the others a share. A lump given up on the packing board is anyone’s. An empty-handed collier can lend a shoulder to a loaded one or help them up, and filled wagons build duckboards, lamps and a haulage rope for everyone. A lone player keeps a private pit until company arrives. A pause in a shared pit holds the seat for up to 30 seconds.

The career is one checkpoint in `auto/1` (mirrored in `labs.coal-mine.auto-v1`), written on pay, purchases and leaving. Conflicts are chosen by hand, never merged. The heaviest load of a shift may be published, opt-in, to the casual `load-v1` board in tenths of a kilogram. Preferences stay in `coal-mine.prefs-v1`. Models, textures, music and sound are original and generated in code. Three.js is [Skyspine’s build](games/skyspine/vendor/three.LICENSE.txt); type is [Alfa Slab One, Oswald and Courier Prime](games/coal-mine/assets/OFL.txt).

`?pace=quick` compresses labour for a throwaway shift that never saves; add `&pilot=1` to have the walking done for you and `&solo=1` to stay offline. `?q=high|medium|low|minimal` fixes graphics quality. For silent fixed-step capture open `?trailer=1` and drive `window.coalTrailer`: `setup({seed, save, bot, mates, clean})`, `at(x, z, yaw)`, `atFace(i)`, `load(codes)`, `extra({coat})`, `drive(fn)`, `cam(pos, look, fov)`, `skip(seconds)`, `warm(seconds)` and `step(dt = 1/60)`, which returns the events of that frame.

Run `node --test tests/coal-mine/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For the socket test run `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/coal-mine/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/coal-mine/spec.ts` on `/games/coal-mine/?pace=quick&pilot=1` and `flow.spec.ts` on `?pace=quick&pilot=1&solo=1`; run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/coal-mine/browser.mjs` needs `CHROME`, `playwright-core` on `NODE_PATH` and an empty server (override with `COAL_URL`). [Feel checks](tests/coal-mine/feel.md).

### Chalk Walk

Open `/games/chalk-walk/` on `serve-realtime`. Pick a stick (1–7) and tap or drag across bricks. A swipe starting on bare clay skips finished bricks. Start on a coloured one to repaint. The striped stick cycles through six pastels. Finish the lowest band of five to scroll. Each new brick counts once; link them within 1.25 seconds for a streak. There's no time limit. Arrows aim, Space colours and advances, M toggles sound and Esc pauses for settings or to restart your own count.

**Competitive mode** starts automatically with 2–8 connected walkers. The hub assigns each a colour and symbol. Finished art stays behind you; the five numbered rows ahead start clean. Drag across all five bricks of any **three adjacent rows** in your colour to score one ↑ push. The street scrolls past the highest row of the triple. Overpaint just one rival brick to break a run; repair it to restore the run. The rail counts consecutive lines. See your pushes against the strongest rival or tap the live count for the full standings. Keys 1–5 target a row, 6 targets E and 7 targets ?. Use arrows and Space as usual.

**Street magic.** Paint E to engrave Elbereth: your chalk in that row resists rivals for just over three seconds. The first walker to paint ? finds a bucket (flood that row) or a blessing (the next three dabs also colour the brick to the right, wrapping at the edge). Finds alternate. The pigeon gives three seconds’ warning before pecking a paver clean. Tap it to shoo it away. The two-line log and street marks show what happened even on mute.

`pavement-v3` runs on `/realtime/v1/` via `/sdk/labs.js`. The server counts online seats, not disconnect reservations. It owns colours, strokes, loot, deadlines and push totals. The bounded strip holds 20 rows behind and 20 ahead (eight colours × nine rub origins). Clients draw immediately, but only the hub can confirm a run or scroll a battle. Ordered 10 Hz samples carry unacknowledged contacts (five at a time in battle, 24 solo). Mode generations discard stale attacks. Old v1/v2 clients keep separate rooms.

Play starts locally. With one walker or offline, the palette returns and any full bottom band scrolls. Personal brick streaks are separate from pushes. Scores last for the seat; pausing leaves the street. Only your best solo streak and preferences stay on this device (`chalk-walk.v1`). No public score submissions or cloud saves. The game generates the street, chalk, lettering and sounds locally and uses Skyspine's [Barlow](games/skyspine/assets/OFL.txt) for the HUD.

Run `node --test tests/chalk-walk/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. Against `serve-realtime`, run headless Bombadil (`--instrument-javascript inline --exit-on-violation`) on `http://localhost:8766/games/chalk-walk/` with `tests/chalk-walk/{spec,flow.spec}.ts` for two minutes each. Run `tests/chalk-walk/catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. For `duel.spec.ts`, first start `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" tests/chalk-walk/rival.mjs 8766` on an empty local street. Stop that opponent after the spec. Separately, `node tests/chalk-walk/browser.mjs` uses `CHROME`, `playwright-core` on `NODE_PATH` and an empty local room for touch, sabotage and repair, loot, pixel comparisons across three independent browser profiles (including a late join), solo transitions and offline checks. Override `CHALK_URL` for another local port.

### One More Hug

Open `/games/one-more-hug/` on `serve-realtime`. Tap anywhere, click, or press Space or F when a star reaches the ring. Hold from the first heart to the second for a hug, release for a kiss, tap six times to tuck the cub in, then stay still. Esc/P pauses, R retries and M toggles sound. Settings include tap-to-toggle hugs, 70% tempo, effects and solo play. The illustration and effects are local, using [Barlow](games/skyspine/assets/OFL.txt) from Skyspine.

Play starts before the SDK loads. Up to four players share `nursery-v1` with independent starts. Each Perfect gives the other players one spare star to cover a missed pat or tuck. Spares do not stack or award Perfect. Scores are casual; only best stars (`one-more-hug.best-v1`) and preferences (`one-more-hug.settings-v1`) are stored locally. No score submissions or cloud saves.

Run `node --test tests/one-more-hug/*.test.mjs` and `test-realtime`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/one-more-hug/` with `tests/one-more-hug/{spec,flow.spec}.ts` for two minutes each and `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. Run `node tests/one-more-hug/browser.mjs` separately with `CHROME` and `playwright-core` on `NODE_PATH` for two independent profiles and a full offline touch run. Set `HUG_URL` to use another local port.

### Filing Frenzy

Open `/games/tax-advisor/` on `serve-realtime`. This is a game, not professional tax advice. You are a Canadian income tax advisor guarding five clients on the way to April 30. Advice flies in from social posts, group chats, viral clips, threads and overconfident chatbots. **Shred** what contradicts published CRA guidance (swipe left, ← or A) and **Approve** what matches it (swipe right, → or D). The trickier rules of each shift are pinned to the desk as notes. **Look up** (Space) spends a charge to reveal the rule and freeze the fuse. **Pass** (E or swipe up) hands a card to a colleague for a shared assist bonus. Switch cards with a tap, ↑ ↓ or Tab. In a fact check, strike out the false lines of a chatbot answer (tap or 1–3) and rebut (Enter). Streaks raise the multiplier, win back trust and fill the Zone meter. Pick one of three perks between shifts and beat the OmniSure chatbot on deadline night. Esc pauses and M mutes. Settings cover volume, shake, flashes, reduced motion, fuse speed, text size, hints and key bindings.

The 100 rules in `games/tax-advisor/src/rules.js` restate CRA pages on canada.ca, each with its source link in the Handbook. Play starts locally with a computer colleague. `firm-v1` seats up to four advisors; the hub runs the same referee as offline play (`src/firm.js`, `src/key.js`, `src/tuning.js`), checks each verdict against the answer key and owns the shared hype wave, cooperative surges, passed files and streak shields. A lone live player keeps the computer colleague until someone joins. Opt in under Leaderboard before a season to publish a casual `season-v1` score. The `auto/1` slot and `labs.tax-advisor.auto-v1` mirror keep best score, best streak, wins, stars per shift and collected rules, with no legacy import or automatic merge. Preferences stay in `tax-advisor.prefs-v2`. Original canvas art and synthesized sound; [Lilita One](games/tax-advisor/fonts/lilita-OFL.txt) and [Figtree](games/tax-advisor/fonts/figtree-OFL.txt) are bundled under the OFL.

For silent fixed-step capture use `?trailer=1` and wait for `window.__TRAILER__`. `setup({shift, mates, score, streak})` stages a shift; `deal(rule, truth, opts)`, `drag(lane, frac)`, `call(lane)`, `pass()`, `mate(i)`, `surge()`, `review(list)`, `strike(i)`, `rebut()`, `boss(attack)` and `camera()` drive it; `step(1/60)` advances and redraws, and `events()` returns what happened for sound sync.

Run `node --test tests/tax-advisor/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/tax-advisor/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` on `/games/tax-advisor/?quick=1` using `tests/tax-advisor/{spec,flow.spec}.ts` for two minutes each, and `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. On an empty `serve-realtime`, run `node tests/tax-advisor/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` (override `TAX_URL`). See [feel checks](tests/tax-advisor/feel.md).

### Ping Zero

Open `/games/ping-zero/` on `serve-realtime`. **Dive in** starts locally against five patrol subs. Steer with the helm, WASD or arrows. Drift to go quiet. Ping (Space) reveals contacts but broadcasts your position. Tap or click a bearing to fire, or use Fire (F/J) along your heading. Boost (Shift) to dodge. Wrecks block torpedoes, vents mask movement and black boxes pay 250 points and repair 10 hull. Chain kills within 5.5 seconds for up to ×5. M mutes, P/Esc pauses and R discards the hunt and retries.

The `trench-v1` scope seats eight live captains. Patrols and salvage are local; captains report hits on their own hulls. Opt in under Leaderboard before a dive to publish a casual `score-v1` on hull loss or **Pause → Surface**. Optional sync is separate. The `auto/1` slot and `labs.ping-zero.auto-v1` mirror keep only the best score, with no legacy import or automatic merge. Settings stay on the device. All visuals and sound are generated locally.

### Underfoot

Open `/games/cockroach-sim/` on `serve-realtime`. A third-person cockroach simulator. Gather food, carry it home to fill the colony larder and migrate through four habitats: a Victorian glasshouse, a city avenue at sunset, the inside of a mainframe and a sunken reef where you hold your breath. Between habitats you molt and choose one of three adaptations.

Move with WASD or the arrows and walk into walls to climb. Space leaps, and holding it glides. Tap Shift or right click to dash through danger, hold to sprint. E grabs or drops a heavy feast, which nestmates help haul, and otherwise hisses to scare hunters. Drag or Q/R to look, C for a high camera, Esc to pause, M to mute. Touch uses a floating stick, drag to look and three buttons; gamepads work. Dodge telegraphed blows, hunters and traffic, hide under cover, and find one golden egg per habitat. Settings cover remapping, toggle sprint, shake, flashes, depth of field, captions, quality and unranked assists.

**Join the colony** starts locally with two AI nestmates and joins `colony-v1` through `/sdk/labs.js`. When a second player arrives the hub runs the same colony code from `games/cockroach-sim/js/` for up to six roaches, starting at the furthest habitat reached. The hub owns forage, the larder, shared hauling, rescues, hunters, falling blows and migration; each client simulates its own body and reports actions. With one seat left, or offline, play continues locally. Pausing leaves the seat.

Opt in under **Leaderboard · Progress** to publish to the casual `solo-v1` or `colony-v1` board. The `auto/1` slot and `labs.cockroach-sim.auto-v1` mirror keep best scores, furthest habitat, completed migrations and golden eggs found, with no legacy import or automatic merge. Preferences stay in `cockroach-sim.prefs-v1`. Models, textures, music and sound are generated in code. Without WebGL 2 the game falls back to a top-down field map. Lettering uses bundled [Instrument Serif](games/cockroach-sim/assets/OFL-serif.txt) and [Geist](games/cockroach-sim/assets/OFL-geist.txt).

For silent deterministic capture open `?trailer=1` (optionally `&q=high`) and wait for `window.__TRAILER__`. `reset({stage, seed, bots, at, yaw, warm, t, hud, stock, carry})` stages a scene; `place`, `mate`, `input`, `direct`, `camera`, `orbit` and `slam` direct it; `step(dt, {speed})` advances and draws; `events()` drains what happened; `audio(sec, cues, score)` renders sound offline.

Run `node --test tests/cockroach-sim/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/cockroach-sim/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/cockroach-sim/spec.ts` on `/games/cockroach-sim/` and `flow.spec.ts` on `?quick=1`, plus `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 30 seconds. On GPU-less hosts set `REAL_CHROME=$CHROME CHROME=$PWD/tests/cockroach-sim/chrome-gl.sh` to exercise WebGL. `node tests/cockroach-sim/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, multi-touch, two profiles, the leaderboard and capture; set `UNDERFOOT_URL` for another port. [Feel checks](tests/cockroach-sim/feel.md).

### Horn OK Please

Open `/games/india-traffic/` on `serve-realtime`. **Hit the road** drops you into Kesarabad, a fictional Indian city of eight districts, at once and without waiting for the network. Traffic ignores lanes: each auto, scooter, bus and painted lorry hunts for its own gap, cuts across junctions and leans on the horn. Seven story jobs pit you against towing tycoon D.K. Bhatia: tiffin runs, a nervous passenger, walking a cow home, film stunts, a lorry breakout, a wedding race and a final chase. Between jobs there are side fares, nine stunt jumps, twenty lost kites, garage upgrades and rotating street events.

WASD or arrows drive and run. Space drifts or jumps, Shift boosts or sprints, H or click honks to part the traffic, F gets in and out, E interacts, J or click swings a cricket bat (or throws a coconut from range), Q or right click dodges, R changes radio station, B routes to the street event, T shouts, M opens the map, V changes camera and Esc pauses. On touch, one thumb on the left stick drives or runs, dragging on the right looks around, and buttons cover the rest. Gamepads work too. Near misses, drifts and air build a style chain that pays rupees and fills the Josh boost. Chaos raises up to five stars of heat, from a lone constable to barricades and a helicopter; break line of sight or respray at a garage. Settings cover graphics, volumes, subtitles, shake, flashes, speed effects, auto-accelerate and a relaxed mode.

With **Live city** on, play starts locally and joins `city-v1` on `/realtime/v1/` through `/sdk/labs.js`, up to eight drivers per instance. Traffic, police and story jobs stay local. Drivers see each other, honk, trade canned shouts, ride as passengers and draw the police off a friend. Alone or offline, a computer crew plays the street events. With company, the hub (`services/realtime/india-traffic.mjs`) runs the same rules from `games/india-traffic/js/rules.js` and owns the event clock, mangoes, tow-truck damage and sprint placings, accepting only claims made nearby. A driver mid-event finishes it before switching. Pausing alone leaves the seat; with company the menu stays live for up to a minute first. Progress and preferences stay on the device (`india-traffic.save`, `india-traffic.settings`, `india-traffic.hints`); there is no leaderboard or cloud save.

Art, music for five radio stations and every sound are generated in code. Lettering uses bundled [Shrikhand, Teko, Baloo 2 and Kalam](games/india-traffic/assets/OFL.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({seed, at, car, speed, hour, traffic, peds, hud, goal})` stages a scene; `traffic()`, `actor()`, `cow()`, `person()`, `heat()`, `drive()`, `input()`, `press()` and `camera()` direct it; `warm(sec)` and `step(dt = 1/60, rate = 1)` advance it; `events()` drains what happened for sound sync. `?demo=1` lets a stand-in driver play.

Run `node --test tests/india-traffic/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/india-traffic/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/india-traffic/spec.ts` on `/games/india-traffic/` and `flow.spec.ts` on `/games/india-traffic/?quick=1`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/india-traffic/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, real multi-touch, two profiles, offline play and capture; set `HORN_URL` for another port. [Feel checks](tests/india-traffic/feel.md).

### Chart Toppers

Open `/games/music-tycoon/` on `serve-realtime`. A management game about a music career, in the spirit of Game Dev Tycoon. Start in a bedroom in 1966 and play through six eras to 2026, from 7″ vinyl and 8-tracks to cassettes, CDs, ringtones, streaming and short clips. Pair one of 14 genres with one of 28 themes, pick a format and studio gear, then split effort across three focus areas in each of Writing, Recording and Production. Soul, Craft and flubs float off the band. Catch golden sparks to build Flow. Four critics review each release, liner notes reveal combo fits and genre priorities, and sales climb a national Top 20. Spend inspiration on 35 research projects and new genres and themes, play gigs and tours, sign record deals, hire and train up to five bandmates and move through a garage and a loft to a grand studio. Every five years the Golden Needle awards are handed out. After 2026 you can keep playing.

Everything works by click or tap. Keys: N new song, R research, G gigs, B band, U studio, D records, C scene, Space catch a spark, F Flow, P and 1–3 game speed, L listen, M mute, Enter confirm, Esc menu. Settings cover volume, shake, flashes, reduced motion, larger text, automatic sparks, skipping known sliders, hints and unranked kind critics.

Every song is composed and synthesized in a Web Worker from its genre, theme, seed, focus, gear and review score (`js/compose.js`, `js/synth.js`, `js/mixer.js`). Layers join as a release moves through its stages, the band animates to the beat, and any song on the shelf or the charts can be played back.

Play starts at once in a local scene and joins `scene-v1` on `/realtime/v1/` through `/sdk/labs.js`. Each player runs their own career. The hub runs the same rules as offline play (`js/scene.js`) for up to six players, with computer acts filling empty spots: a shared chart whose songs anyone can listen to, hype that lifts another act's song, guest features that pay the guest, a common trend, crowns for holding number one and co-op festivals with a shared meter. Only bounded indices cross the wire. Pausing leaves the seat and a dropped connection falls back to the local scene. At the end of a career you can post its legacy to the casual `legacy-v1` board. The `auto/1` slot and `labs.music-tycoon.auto-v1` mirror keep the career in progress, best legacy and careers played, packed under 3 KiB by `js/save.js`, with no legacy import or automatic merge. Preferences stay in `music-tycoon.prefs-v1`. Art and sound are generated in code. Lettering uses bundled [Shrikhand](games/music-tycoon/fonts/shrikhand-OFL.txt) and [Outfit](games/music-tycoon/fonts/outfit-OFL.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `career({seed, year, tier, act, roles})` stages a career; `record({g, t, stage, at})`, `release(boost)`, `spark()`, `peers(list)`, `stage(tier)`, `music(desc)`, `player()`, `cam(x, y, z)`, `hud(on)` and `hold()` direct it; `step(dt = 1/60, n)` advances and draws; `log` lists events and sounds for sync.

Run `node --test tests/music-tycoon/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/music-tycoon/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/music-tycoon/spec.ts` on `/games/music-tycoon/?quick=40` and `flow.spec.ts` on `/games/music-tycoon/?quick=34&seed=4` (`?quick` is a compressed, unsaved test career). Run `catalog.spec.ts` from `/` and `/games/` for 25 seconds each. On an empty `serve-realtime`, run `node tests/music-tycoon/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` for real multi-touch, keyboard, saves, two live profiles and capture; set `MUSIC_URL` for another address and `MUSIC_LIVE_ONLY=1` to skip posting a score. [Feel checks](tests/music-tycoon/feel.md).

### Time Pilot

Open `/games/time-pilot/` on `serve-realtime`. An arcade dogfight in the spirit of the 1982 classic: your plane holds the centre while the sky scrolls in every direction. Clear each wave to summon that era's mothership, then warp from 1910 biplanes through 1940 bombers, 1970 gunships and 1982 jets to 2001 saucers. After 2001 the eras loop, faster.

Steer with WASD, the arrows, the mouse, a gamepad or a drag anywhere on touch. Hold Space, J or the left button to fire; touch fires automatically. Shift, K, right click or the Roll button performs a brief untouchable barrel roll, recharged sooner by near misses. Esc or P pauses, M mutes and R restarts after game over. Rescue parachutists for 1,000 up to 5,000 points and a few seconds of spread fire. Down a whole five-plane formation for 2,000. Missiles, bombs and rockets can be shot down. Extra planes arrive at 10,000, 50,000 and every 50,000 after. Eras you have reached can be replayed as unranked practice. Settings cover remapping, rotate-style steering, autofire, aim assist, captions, shake, flashes, vibration and unranked assists.

**Fly with squadron** starts locally and joins `squadron-v1` on `/realtime/v1/` through `/sdk/labs.js`. Alone, the sky runs in the browser. When a second pilot arrives the hub runs the same simulation from `games/time-pilot/js/` for up to four pilots, starting where the furthest pilot was. The hub owns enemies, ordnance, rescues, mothership health, era changes and points; pilots report their pose, hits and losses, and the hub rate-limits damage. A soft tether keeps the squadron together and flying close quickens both cannons. A downed pilot bails out and a wingman can catch them, including one revival per era after the last plane. When only one seat remains, or the connection drops, play continues locally. Pausing leaves the seat.

Opt in under **Leaderboard · Progress** before a run to publish to the casual `solo-v1` or `squadron-v1` board. The `auto/1` slot and `labs.time-pilot.auto-v1` mirror keep best solo and squadron scores, furthest era and total rescues, with no legacy import or automatic merge. Preferences stay in `time-pilot.prefs-v1`. Art, skies, music and effects are generated in code. Lettering uses bundled [Russo One](games/time-pilot/assets/OFL-russo.txt) and [Chakra Petch](games/time-pilot/assets/OFL-chakra.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({era, seed, wingmen, boss, heading, zoom, warm, quiet})` stages a scene; `squad()`, `spawn(kind, dist, angle)`, `chute()`, `boss(fraction)`, `placeBoss(dx, dy)`, `formation(slots, fire)`, `overdrive()`, `hold()`, `input({aim, fire, roll})` and `zoom(z)` direct it; `step(dt = 1/60)` advances and draws; `events()` drains what happened for sound sync.

Run `node --test tests/time-pilot/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/time-pilot/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/time-pilot/spec.ts` on `/games/time-pilot/` and `flow.spec.ts` on `/games/time-pilot/?quick=1`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/time-pilot/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, real multi-touch, two profiles, the leaderboard, offline play and capture; set `TIMEPILOT_URL` for another port. [Feel checks](tests/time-pilot/feel.md).

### Golem Duel

Open `/games/golem-duel/` on `serve-realtime`. A third-person boss duel in a ruined sandstone arena at sunset. Orrum, the basalt warden, marks every blow on the floor for 0.7 s before it lands. Roll clear, then strike during its recovery. At half health its core ignites and it adds leaps, ember rain, chained blows and wider fissures. You have four pips; one returns at the phase change. A roll in the last moment before a blow is a perfect dodge and doubles the next strike.

WASD or arrows move, the mouse (or Q/E) orbits, Space rolls, left click or J strikes, R restarts, Esc or P pauses and M mutes. On touch, drag on the left half to move, on the right to look, and use the Roll and Strike buttons. Gamepads work too. Settings cover remapping, hold to strike, shake, flashes, captions, larger text, vibration and unranked assists. After reaching phase two you can practise it from the menu.

The duel is compiled from Blood with the ORC BLOOD engine and drawn with WebGPU. Browsers without WebGPU, or that lose the device, get a painted Canvas 2D view of the same simulation (`?view=flat` forces it). The source and rebuild steps are in [tests/golem-duel/source](tests/golem-duel/source/README.md).

Each duel is single-player. Starting one joins `ring-v1` on `/realtime/v1/` through `/sdk/labs.js`, where up to eight knights see each other's warden health, phase, pips and time. The hub checks bounds and that a duel only moves forward. Pausing leaves the seat; the layer can be switched off on the menu. Opt in under **Leaderboard · Progress** before a duel to publish to the casual `fastest-v1` board. The `auto/1` slot and `labs.golem-duel.auto-v1` mirror keep best time, victories, flawless victories and furthest progress, with no legacy import or automatic merge. Preferences stay in `golem-duel.prefs-v1`. Models, music and effects are generated in code. Lettering uses bundled Cinzel and Barlow Semi Condensed (see `games/golem-duel/licences/`).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({seed, auto, fury, health, pips, at, wait, move, hud, rate, clock})` stages a duel; `rivals(list)` stages rivals; `steer(x, z, act)` builds input; `force(move)`, `shot(n, angle, dist, drift)`, `eye(from, to, lens)`, `rate(r)` and `tell(...)` direct it; `skip(steps)` and `until(test)` advance unseen; `step(dt = 1/60)` advances and draws; `events()` and `sounds()` drain what happened.

Run `node --test tests/golem-duel/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/golem-duel/socket.mjs`. Against `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation`: `tests/golem-duel/spec.ts` on `/games/golem-duel/?view=flat` with `--allow-url 'http://localhost:8766/games/golem-duel/*'` for two minutes and `flow.spec.ts` on `/games/golem-duel/?quick=1&view=flat` for 90 seconds. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 25 seconds each. `node tests/golem-duel/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, real multi-touch, two profiles, the leaderboard, offline play and capture; set `GOLEM_URL` for another port. [Feel checks](tests/golem-duel/feel.md).

### Hands On

Open `/games/hands-on/` on `serve-realtime`. A small first-person game about the way hands move. At a round table at dusk you pick up a DualSense-style controller in both hands and work its sticks, triggers and buttons to fly a palm-sized drone through rings and beam in sparks. You can also sip coffee, toss and catch a ball, slide open a drawer and press the rocker switch of a lamp. **Take a seat** deals eight light goals with a speed bonus; **Free play** has none. Slow motion shows the fingers at quarter speed.

Click or tap an object, or press 1–5. Space (or a click) sips, tosses, catches and flips; X or right-click puts things down. WASD flies, E and Q climb and descend, the arrows aim the beam, F sends a magnet pulse, R and C do tricks. G waves, H gives a thumbs up, T slows time, M mutes and Esc pauses. Drag to look around. Touch gets two sticks and hold buttons; a standard gamepad works throughout. Settings cover remapping, skin tone, captions, reduced motion, shake, flashes, vibration, larger text, unranked automatic catching and switches for each animation layer.

The arms are skinned meshes on a 22-bone rig with two-bone IK and forearm twist. Grips are solved at load against the same distance fields that shape the props, so fingers wrap what you see; the thumb and index finger track the live stick and trigger. Every move follows a minimum-jerk curve with anticipation, finger pre-shaping, staggered closing and spring follow-through. Tuning lives in `games/hands-on/js/tuning.js`.

Play starts locally and joins `table-v1` on `/realtime/v1/` through `/sdk/labs.js`. Up to three players share a table and see each other perform the same interactions, replayed from compact snapshots. The hub owns the shared glow meter, which everyone fills and which pays out and speeds up drones when full, and the golden star the drones race for. Waving back, returning a thumbs up or sipping together earns a bonus. Computer companions fill empty seats and keep the same table running offline. Pausing leaves the seat.

After an evening you may post the score to the casual `evening-v1` board. The best score and evening count stay in `hands-on.best-v1` and preferences in `hands-on.preferences-v1`; there is no cloud save. Hands and seated people are adapted from MakeHuman assets (CC0). Props, room, animation, music and sound are generated in code. Rendering uses the vendored Three.js and [Barlow](games/skyspine/assets/OFL.txt) from Skyspine, plus [Fraunces](games/hands-on/assets/fraunces-OFL.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `reset({seed, goals, companions, hud, tone})` stages a table; `use(obj, seat)`, `act(seat)`, `down(seat)`, `press(id, seat)`, `input(axes, seat)`, `auto(seat, {plan})`, `spawnStar(x, y, z)` and `glow()` direct it; `view({pos, at, fov, seat})` moves the camera; `skip(sec)` and `until(cond)` fast-forward; `step(dt = 1/60, scale)` advances and draws; `events` lists what happened for sound sync.

Run `node --test tests/hands-on/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/hands-on/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` for two minutes each: `tests/hands-on/spec.ts` on `/games/hands-on/` (add `--allow-url 'http://localhost:8766/games/hands-on/*'`) and `flow.spec.ts` on `/games/hands-on/?quick=1`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 40 seconds each. `node tests/hands-on/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, mouse, real multi-touch, two profiles, the leaderboard, offline play and capture; set `HANDSON_URL` for another port. [Feel checks](tests/hands-on/feel.md).

### Wingline

Open `/games/wingline/` on `serve-realtime`. **Jump in** launches straight from the rooftop catapult. Drag or use the stick, WASD or arrows. Bank left/right, pull up to stretch your glide and dive down for speed. Hold Tuck (Shift) for faster passes. After gate 18, tap Chute (Space) or wait for the reserve. A manual pull earns 300, or 800 in the late window. Under canopy, counter the crosswind, push up for distance or down to brake. Hold Flare (Space) below 16 m to soften touchdown. R retries, M toggles sound and Esc pauses.

The white arcs mark Perfect. Skim the inside rim for Proximity or fly near a jet wingtip for a Flyby. Tuck adds 60 per gate before the multiplier. The multiplier rises after every three consecutive passes, up to ×5. A clip breaks the streak and costs speed. The barge pays up to 3,000 inside 4 m, plus 600 for a flare.

The `gulf-v1` course has eight live seats with independent starts, shared poses and non-contact pilots. Four local AI pilots pace each descent. Offline play needs no SDK. Use the trophy **before** a jump to publish a casual, client-reported `score-v1` on touchdown. Retries and returns to the menu discard unfinished jumps. Optional progress sync is separate. The `auto/1` slot and `labs.wingline.auto-v1` mirror store best score and longest streak only, with no legacy import or automatic merge. `wingline.mute` is local. Graphics and effects are generated locally using Skyspine’s [Three.js r170](games/skyspine/vendor/three.LICENSE.txt) and [Barlow](games/skyspine/assets/OFL.txt), plus Arch 600’s [Barlow Condensed](games/arch-600/assets/OFL.txt).

Run `node --test tests/wingline/*.test.mjs` and `test-realtime`. Against `serve-realtime`, run headless Bombadil (`--instrument-javascript inline --exit-on-violation`) at `http://localhost:8766/games/wingline/` with `tests/wingline/{spec,flow.spec}.ts` for two minutes each. Run `tests/wingline/catalog.spec.ts` from `/` and `/games/` for 25 seconds each at 1024×1100. Separately run `node tests/wingline/browser.mjs` with `CHROME` set and `playwright-core` on `NODE_PATH` against an empty room for real touch input, independent profiles, leaderboard, local best and offline checks. Set `WINGLINE_URL` for a different local port.

### Down to Earth

Open `/games/earth/` on `serve-realtime`. Earth at true 1:1 scale on the WGS 84 ellipsoid, with one continuous zoom from 60,000 km out down to eye height. **Join expedition** drops you from orbit through ten rings onto one of 24 real landmarks, where you frame a survey photograph. **Free flight** goes anywhere; the atlas finds landmarks, cities or any coordinates, and visiting a landmark charts it.

Drag to move, scroll or double-click to zoom toward the cursor, right-drag to turn and tilt. WASD flies or steers, Q and E turn, R and F tilt, C descends and Space climbs, Shift boosts. G and H run the two on-screen actions, J joins an expedition, Tab opens the atlas, T sets the time of day, P drops a beacon, N faces north, V hides the interface, M mutes and Esc pauses. Touch gets drag, pinch, twist, two-finger tilt, a stick and hold buttons; a standard gamepad works too. Settings cover remapping, steering assist, reduced motion, shake, flash, clouds and detail.

A custom WebGL 2 renderer draws a cube-sphere quadtree in camera-relative coordinates with reversed or logarithmic depth. Tiles are built in workers, morph between levels and crossfade when late data lands. The sky uses precomputed multiple scattering, with volumetric cloud, cascaded shadows and a real sun and moon. Tuning lives in `games/earth/js/tuning.js`.

Play starts locally and joins `survey-v1` on `/realtime/v1/` through `/sdk/labs.js`. Up to eight pilots share one sky and one expedition at a time. The hub owns the round, the chosen landmark, first claims on rings and the crew goal. Countdowns wait briefly so crews launch together, late pilots catch up, and flying in a wake adds speed. Pilots see each other anywhere on the planet and can follow beacons. AI pilots fill empty seats and keep the same rules running offline. Pausing leaves the seat. Finished descents may be posted to the casual `descent-v1` board; the atlas and best score use the shared `auto` save slot, and preferences stay in `earth.preferences-v1`.

About 5 MB of bundled elevation, imagery and landmark patches keep the planet playable offline. When online, finer terrain and imagery stream from `tiles.mapterhorn.com` (open data, CC BY and similar; switch it off in settings). Other sources are NASA public-domain imagery and AWS Terrain Tiles; see [credits](games/earth/data/CREDITS.txt). Music and sound are synthesised. Fonts are [Instrument Serif](games/earth/fonts/OFL-InstrumentSerif.txt) and [Instrument Sans](games/earth/fonts/OFL-InstrumentSans.txt).

For silent deterministic capture open `?trailer=1` and wait for `window.__TRAILER__`. `look({site | lat, lon, range, heading, tilt, sun, clouds})` places the camera, `dive(site, {seed, at, bots, boost})` stages a descent, `fly(site, sec)` starts a guided flight, `tick(dt, n)` advances, `frame(dt)` waits for terrain and draws, `grab()` returns an image, `hud(on)` toggles the interface and `events` lists cues for sound sync.

Run `node --test tests/earth/*.test.mjs tests/games-touch-lock.test.mjs` and `test-realtime`. For real sockets: `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/earth/socket.mjs`. Against an empty `serve-realtime`, run headless Bombadil with `--instrument-javascript inline --exit-on-violation` (without a GPU, set `REAL_CHROME="$CHROME" CHROME="$PWD/tests/earth/chrome-webgl.sh"`) for two minutes each: `tests/earth/spec.ts` on `/games/earth/?fast=1&stream=0` (add `--allow-url 'http://localhost:8766/games/earth/*'`) and `flow.spec.ts` on `/games/earth/?fast=1&auto=1&stream=0`. Run `catalog.spec.ts` from `/` and `/games/` at 1024×1100 for 30 seconds each. `node tests/earth/browser.mjs` with `CHROME` and `playwright-core` on `NODE_PATH` covers keyboard, mouse, real multi-touch, two profiles, the leaderboard, offline play and capture; set `EARTH_URL` for another port. [Feel checks](tests/earth/feel.md).

### Maker Drift

Open `/games/maker-drift/` on `serve-realtime`. **Ride now** starts a 90-second ride immediately. Drag to steer or pull the maker hooks with A/D or ←/→. Hold Surge (Shift, W or ↑) to burn melange for speed. Hold Dive (Space, S or ↓) to slip under a wake and release to breach. C switches between rider and high views, M toggles effects and Esc pauses. Tap your rank for the current field.

Cut across another rider’s line to unseat them with your wake. The first cutoff pays 200 points. Each consecutive knockout adds 50 to that reward, up to 400. A breach pushes nearby riders off course and opens gaps worth 50 points per broken wake. Breach within 12 m of an exposed AI rider to unseat them outright, or shove them into rock. Spice blows replenish surge, add a ring and pay 25. Rock is solid even underground. Respawns reset length and streak but keep points.

The desert is 1,024 m across. The radar shows local spice and wakes out to 220 m, with bearings for more distant riders on the rim. The `erg-v2` world seats eight, separate from cached `erg-v1` clients on the smaller map. The lowest online seat pilots the remaining AI riders; alternating groups of three travel alongside the pilot’s own pose. Riders rebuild wakes from motion history. Victims report their own knockouts; the room validates packets, not physics. Each ride has its own timer. The trophy offers opt-in publication to the casual `score-v1` board before a ride. Time up or **Pause → End ride** banks once. The `auto/1` slot and `labs.maker-drift.auto-v1` mirror keep best points and streak only, with no legacy import or automatic merge. Mute stays local. Procedural art and effects use Skyspine’s [Three.js](games/skyspine/vendor/three.LICENSE.txt) and [Barlow Condensed](games/skyspine/assets/OFL.txt).

Run `node --test tests/maker-drift/*.test.mjs` and `test-realtime`. With `serve-realtime` running, use headless Bombadil (`--instrument-javascript inline --exit-on-violation`) on `http://localhost:8766/games/maker-drift/` with `tests/maker-drift/{spec,flow.spec}.ts` for two minutes each. Run `tests/maker-drift/catalog.spec.ts` from `/` and `/games/` for 25 seconds each at 1024×1024. Separately run `node tests/maker-drift/browser.mjs` on an empty local server with `CHROME` and `playwright-core` on `NODE_PATH` for real touch events, two independent profiles, score publication and offline play.

### Gapshift

Open [Gapshift](https://labs.ghuntley.com/games/gapshift/) or `/games/gapshift/` on `serve-realtime`. Each crossing has two blue semis, one in each direction. Their hollow trailers line up once. Hold Tuck (W, ↑ or Space) through red STOP, steer onto the blue ramp and release on green JUMP. The two gold bars track one trailer each; the lower blue strip shows your line. Carve with A/D, ←/→ or the stick. Use Skyspine’s Flip (S, ↓, F) and Trick (E, J, Shift) controls below, including simultaneous moves and double flips on kickers. Land a tunnel stunt for 8×. C changes camera, Esc pauses and R retries.

The `convoy-v1` field seats eight. A fixed seed and the Labs server clock set the timing of each two-truck pass. Standings are by distance; the trophy offers an optional casual `score-v1` board for finished runs. Best points stay local (`gapshift.best-v1`); no cloud saves. `?demo=1` runs the same course with a deterministic offline clock. The game uses the local Skyspine input, animation math, wire codec, [Barlow](games/skyspine/assets/OFL.txt) and [Three.js](games/skyspine/vendor/three.LICENSE.txt).

Run `node --test tests/gapshift/*.test.mjs` and `test-realtime`. Against `serve-realtime`, use Bombadil with `tests/gapshift/{spec,flow.spec}.ts` on `/games/gapshift/?demo=1` for two minutes each. Run `node tests/gapshift/touch.mjs` and `node tests/gapshift/concurrent.mjs` separately with `CHROME` set and `playwright-core` on `NODE_PATH`.

### Million Jump

Open `/games/million-jump/` on `serve-realtime`. Pick a kit and Drop in. Hold Ollie or Space and release as the marker enters green. Drag the stick or use A/D or ←/→ to steer right for 01, left for 02, right for 03 and left for 04. Carve uphill to resist the slide on each bank. The airborne marker shows sideways speed: ease off early, avoid leaning downhill and land all four wheels inside the rim. Push up to pump, down to slow (W/S or ↑/↓). Preload in the air over the narrow purple pads. R retries, Esc pauses. The course, skaters, effects and sound are generated locally, using [Three.js r170](games/skyspine/vendor/three.LICENSE.txt) and [Barlow](games/skyspine/assets/OFL.txt) from Skyspine.

`basin-v1` is an open, non-contact course for 1–8 live guests. The launch screen joins in the background; pause or leave to free the seat. Poses carry centimetres, outfit, progress and animation phase. Falling and splashing use the same pose age. Opt in at the trophy **before** a run to post a clean dock landing on the casual `clean-v1` board (30,000 minus elapsed milliseconds). The `auto/1` slot saves the most obstacles landed and fastest clean time only. No legacy import or automatic merge. Sound preference stays on the device.

Run `node --test tests/million-jump/*.test.mjs` and `test-realtime`. With `serve-realtime` running, use Bombadil on `http://localhost:8766/games/million-jump/` with `tests/million-jump/{spec,flow.spec}.ts` for two minutes each. Run `node tests/million-jump/browser.mjs` separately on an empty basin with `CHROME` set and `playwright-core` on `NODE_PATH` for real touch input, two profiles, a clean run, score publication, and an offline retry.
### MEGA DROP

Open `/games/megadrop/` on `serve-realtime`. Tap Drop in or Space on yellow. Drag to lean, carve with the stick or A/D and hold Tuck (W) to load hook. Catch the cyan boosts. Release Tuck on the yellow chevrons or tap S to pump. Flip (F) does a backflip or a 360 with steering; Trick (E) adds a grab. Land upright and curve into the green 1–3 or 1–2 pocket. Counter the wind: either gutter scores zero. R restarts the series, C swaps views, M toggles audio and Esc pauses. The art and audio are generated locally, sharing Skyspine’s [Three.js](games/skyspine/vendor/three.LICENSE.txt) and [Barlow](games/skyspine/assets/OFL.txt).

Each height is a three-frame series (90 perfect). A strike adds the next two balls, a spare adds the next one. The total credits bonuses as they arrive; the boxes wait for the complete cumulative score. The last frame awards fill balls. Speed, stunts and split conversions multiply separate style points. Reach the target bowling score to unlock 65, 70 and 85 m.

The public `ramp-v1` seats eight profiles. Each ball gets a new run number. Opponents share the ramp, not the rack. Live standings show frame, strikes, cumulative pinfall and bowling score. The server also accepts the original closed pose from cached clients. Series bests and peak speeds are per height in `megadrop.bowling.v1`; `megadrop.mute` remains a device preference. Opt in before ball one via the trophy or live count to publish once to the height’s casual `bowl-<height>-v1` board. The incompatible carton scores (`megadrop.records.v1`, `drop-<height>-v1`) stay separate. No network is required to ride.

#### Capture

Load `/games/megadrop/?trailer=1`, wait for `window.__MEGADROP_TRAILER__`, then screenshot the **page** after each `step()` to include the helmet overlay. No automatic clock, menus, network or persistence. Each step renders synchronously and returns `{time, mode, rider, rivals}`. For example, in the page:

```js
const t = window.__MEGADROP_TRAILER__;
t.reset(0); // tier index 0–3
t.camera('rack'); // preview both pockets and the ten numbered pins
t.camera('pov');
t.spawnRivals([{ x: -2, delay: 0, stunt: 'spin' }, { x: 2, delay: 0.12, stunt: 'grab' }]);
t.frames(24); // give the pack a head start
t.drop(); // perfect push; use drop(false) to sample the timing needle
t.frames(260); // approach the 55 m kicker
while (t.state().rider.phase === 'plunge') t.step();
t.camera('kicker'); t.trick('flip'); t.trick('grab');
t.frames(45); t.camera('pov');
while (t.state().rider.phase !== 'impact') t.step();
t.camera('impact'); t.step(1 / 240); // quarter speed at 60 output frames/s
```

`step(dt = 1/60, keys = {})` applies one-shot controls; `setInput({steer, tuck, autoPump})` holds them. By default the rider carves through both boosts, tucks, pumps and hooks into 1–3 using the normal simulation. Setting `steer` overrides the scripted carve. `frames(n)` simulates n regular frames before drawing once. `camera` accepts `pov`, `chase`, `kicker`, `rack`, `impact`. `spawnRivals` also accepts a count up to seven. `smash()` skips to pocket entry; advance the clock to watch the knockdowns.

#### Verification

Run `node --test tests/megadrop/*.test.mjs`. For the eight-profile socket test, `pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/megadrop/live.mjs`. Run `tests/megadrop/{spec,flow.spec}.ts` with Bombadil against `http://localhost:8766/games/megadrop/` for two and three minutes respectively (`--instrument-javascript inline` avoids instrumenting Three.js). Separately run `node tests/megadrop/browser.mjs` against an empty `serve-realtime` with `CHROME` set and `playwright-core` on `NODE_PATH` for touch, online/offline, board and deterministic capture checks.

### Railwing

Open `/games/railwing/` on `serve-realtime`. **Fly now** starts immediately and joins the shared `strip-v1` train (eight seats). The multiplayer selector also offers solo practice. Ghost wingmen fill an otherwise empty sky. Distances are relative to the rear of the 96 m runway; clients integrate the same 18-second speed steps from the room's `startsAt` using `client.now()`. Offline the train shifts up on each clean pass instead. Only pilots' poses, phase, pass count and points travel over the socket. Rivals are non-solid.

Steer with A/D and climb/dive with W/S, the arrows or the left stick. Set throttle with Shift/Ctrl, E/Q or the right slider. The first glide is trimmed; on later passes reduce throttle into the green band and counter the wind. Flare with Space or the right button below 2 m. After 20 m of rollout the same button boosts into a climb, or use full throttle and pitch up. C switches cameras, Esc pauses, R retries. Each liftoff checkpoints best points and longest chain (`auto/1`, `labs.railwing.auto-v1`, no legacy import or automatic merge). Crashes or **Pause → End run** finish one run. Publishing to the casual `score-v1` board is opt-in via the trophy before play; cloud sync is separate.

The first trimmed glide threads the gold hoop and slips under the geese for a +150 near miss. Ring, skim, soft-landing and centreline bonuses build a style multiplier up to ×5; approach points stay at risk until lift. Steer through the climb rings for extra points. A wing strike kicks the plane sideways and cuts thrust briefly; add throttle and countersteer. A low strike to the prop or canopy ends the run. From pass two, steer against the wind arrow, clear the signal truss high or low and boost early enough to clear the double stack. All pilots on the same leg see the same corridor at the same train clock, including during climb-out.

For silent fixed-step capture at 1920×1080, open `/games/railwing/?trailer=1` and wait for `window.__TRAILER__`. No menus, animation loop or network. Capture the canvas after each `step(1/60)` (seconds). `seek(t)` replays from zero at 120 Hz; `timeScale(0.25)` slows subsequent steps. `camera(name)` takes `chase`, `tail`, `wheel` (or `underbelly`), `side`, `deck` or `hero`. `spawnRivals(2)` flies an escort; pass `0` to clear or an array of `{x,h,s,bank}` offsets in metres right, above and ahead, and radians. All calls except `timeScale` redraw immediately. Try chase at 1.5 s for the gold burst, 3.1 s for the V, wheel at 7.3 s, side at 8 s, then chase at 11.4–14.6 s for the climb and 18–21 s for the signal bridge. For a wing strike and recovery, call `strike()` then `seek(3.2)`; `strike(false)` returns to the clean take.

Run `node --test tests/railwing/*.test.mjs`, plus Bombadil `tests/railwing/{spec,flow.spec}.ts` for two minutes each against `http://localhost:8766/games/railwing/`. `node tests/railwing/touch.mjs` uses an otherwise empty local train, `CHROME` and `playwright-core` on `NODE_PATH` for real touch events, independent profiles and deterministic trailer frames. Art is generated locally; the game reuses the site's vendored [Three.js and mesh helpers](games/hydroplane/) and [Barlow](games/skyspine/assets/OFL.txt).
### Arch 600

Open `/games/arch-600/` on `serve-realtime`. **Hold Q + P, then switch to W + O on the catch.** Q and W drive the left and right arms; O and P kick the left and right legs. On a phone, alternate the lit pairs with both thumbs. The free arm reaches, the planted arm curls and the opposite hip helps swing the hand through the gold bar. Release the old pair after each catch. Missed a reach? Relax the leg and kick again. Holding both arms too long tangles you up.

**Safety rope for the first 30 bars.** From Bar 0 through Bar 30, a fall costs your streak and some time. The rope catches you after a 2.5 m drop, restores each hand to at least 65% grip and pulls you back to your last secure bar. A missed dyno from Bar 30 is still protected.

**Free solo from Bar 31 to 600.** The first catch beyond Bar 30 unclips the rope, even if a dyno skips the boundary. From then on a fall ends your run in Bloukrans Gorge, up to 216 m below. Press R or tap Retry after impact to start again at Bar 0.

A catch in the mint part of the forward swing earns **Perfect**, conserving grip and extending your streak. For a **dyno**, kick both legs with the reaching arm. A strong forward swing launches up to three bars; keep reaching in flight. C or Shift chalks the free hand. Gusts change the beat, and lingering burns grip. V switches between the drone and helmet cameras; hold S or the eye to look down. Esc pauses, R restarts and M toggles sound. Textures and Web Audio effects are generated locally. The game bundles Three.js r170 (MIT), Barlow and Barlow Condensed (OFL).

Play starts locally. `crossing-v3` admits up to eight humans per ongoing instance. Snapshots carry shoulder and hip angles, torso pitch, swing, grip contacts, airborne movement and falls through impact. The last secure bar determines rope status and position (ties share a place). Seats share one arch with camera-relative lateral spacing so each player sees the exposed outside edge. Opt in at the trophy **before** a run. A finish, wipeout or Pause → End run submits `bars-v3` from bar 1 onward; only a full crossing submits `time-v3` (86,400,000 minus elapsed ms, up to a day). Boards are casual, client-reported and never queued. Cached clients keep separate v1/v2 rooms and boards. Best bar, best ms and mute preference are local-only (`labs.arch-600.bars-v3`, `.ms-v3`, `.mute`); the v2 personal best bar is retained locally, not republished. No resumable save slot.

Run `node --test tests/arch-600/*.test.mjs`, both `tests/arch-600/{spec,flow.spec}.ts` with headless Bombadil for two minutes each, and `node tests/arch-600/browser.mjs` on an otherwise empty local server with `CHROME` and `playwright-core` on `NODE_PATH`. Set `ARCH_URL` if using a different local port. `tests/arch-600/catalog.spec.ts` checks the link from `/` and `/games/` (22 seconds each, 1024×1100).

**Capture:** `/games/arch-600/?trailer=1` is a silent, UI-free, network-free 1920×1080 stage. Wait for `window.__TRAILER__`. No wall clock runs. `reset({time, climber, rivals, mode, camera})` resets and renders. `climber({bar, rate, angle, omega, hand, grip})` sets the hero; `rivals([{bar, rate, x, angle}, ...])` replaces the other seven spots. Rate is scripted bars/second; zero uses live hero physics. `action('q'|'w'|'o'|'p'|'chalk', pressed = true)` takes over from a script. Pass `false` to release a key. `camera(mode, options)` takes `wide`, `title`, `pov`, `drone`, `overtake`, `vertigo` or `finish`; options include `position` and `target` world-space triples, `yaw/pitch/roll` offsets in radians, `fov` in degrees, `down` (0–1 in POV), `azimuth/distance/lift` for drone angles. `step(seconds)` advances in 1/120 s ticks, renders and returns `state()`; `render()` redraws without advancing and returns `canvas`. `size(width,height)` changes the framebuffer. For example, `reset({mode:'drone',climber:{bar:298}})`, `action('q')`, `action('o')`, `action('p')`, `step(.6)` catches a triple. To see a wipeout, set `climber({bar:300})`, hold all four keys with `action` and call `step(4)`. `state()` includes the timing band, pose depth and impact state.

### Skyspine

Open [Skyspine](https://labs.ghuntley.com/games/skyspine/) or `/games/skyspine/` on `serve-realtime`. Play starts locally, then joins the public `ridge-v1` ridge with up to eight live riders. AI pacers fill the field to four, including offline. Live counts humans only. Position is by distance, not start time. Nearby riders appear in 3D, including the pursuing pack in the rear camera.

Every player rides the same endless descent. A fixed seed and absolute 125 m sector number determine turns, dirt and timber kickers, step-downs, canyon gaps, tabletops, rollers, bridges and obstacles. Pooled sections stream around a moving origin, with a larger window for inverted viaducts and the valley. Network poses use absolute centimetres along the trail and height above its surface; no client needs another player's render origin. Materials and sky are generated locally. [Barlow](games/skyspine/assets/OFL.txt) and [Three.js r170](games/skyspine/vendor/three.LICENSE.txt) are bundled.

Carve with the circular stick (left thumb) or A/D or ←/→. Drag farther for a sharper turn. Hold Tuck (W, ↑ or Space) to preload, then release to jump. Tap for a quick hop or charge for a higher ollie. Lips launch automatically; release on the chevrons for a stronger pump. C switches cameras, R restarts, Esc pauses. Keep steering while using the right-thumb buttons.

- **Flip (S / ↓ / F):** tap in the air with the stick centred or down for a backflip. Hold or tap again for a double backflip on big jumps. Push up or hold Tuck for a frontflip, steer left for a 360 cork or right for a barrel roll.
- **Trick (E / J / either Shift):** tap or hold to cycle through tailwhip, barspin, tabletop, superman, no-hander and nac-nac. Push up for barspin or down for no-hander. Steer left for tabletop / nac-nac, right for superman / no-hander. Throw a trick during a flip to combine both moves. Live riders see both animations in the chase, first-person and rear cameras.

Each move multiplies the jump's pending points. Holding chains moves while there's room to finish; an explicit tap commits even on a late approach. Land upright to bank the combo and boost up to the 25 m/s cap. Landing mid-flip loses the chain. The HUD shows distance, vertical drop, score and progress to the next kilometre. Each metre earns 10 points plus speed bonuses; long flights, whips and pumps also add style points.

Kilometre gates checkpoint personal bests without ending or publishing a run. **Pause → End run** banks the current distance and score and counts one run; restarting or returning to the menu discards the partial split. Opt in at the trophy before Play to submit once per casual board (`distance-v1` in metres and `score-v2` in points). The `auto/2` slot holds best distance, best score and runs, not a resumable pose. Existing `auto/1` sprint records are validated and archived separately at the next conditional checkpoint, preserving the run count. The local mirror stays `labs.skyspine.auto-v1`; the old sprint boards remain separate for cached clients. No automatic merge. Sound preference stays local.

Run `node --test tests/skyspine/*.test.mjs` and `test-realtime`. With `serve-realtime` running, use Bombadil at `http://localhost:8766/games/skyspine/` with `tests/skyspine/spec.ts` (2m) and `tests/skyspine/flow.spec.ts` (3m). Run `node tests/skyspine/touch.mjs` and `node tests/skyspine/concurrent.mjs` separately against an otherwise empty course with `CHROME` set and `playwright-core` on `NODE_PATH`. They exercise real touch events, buffer recycling, score publication and three independent browser profiles with projected remote meshes on both cameras across 50 km.

### Decks, Please

Open `/games/decks-please/` on `serve-realtime`. Inspired by @5kangelinvestor’s Week 51: check the pitch deck against the dossier and weekly standards memo. Tap Inspect, then two conflicting fields (or a field and a rule) to interrogate for a bonus. Pass or wire $5K. A majority of correct calls opens the next week, through Week 55. Endless Deal Flow uses all rules and carries a streak across batches. Keyboard: 1–3 for documents, I to inspect/interrogate, P/W to stamp, N to advance, Esc for the desk menu.

Records opens the optional Labs leaderboard and sync controls. One completed ledger is one run: separate weekly boards rank nonnegative net carry, and the endless board ranks consecutive correct calls. The auto/1 slot stores campaign unlocks, completion, personal bests and total reviews, wires and citations. No mid-week save, import or automatic merge. Sound preference stays local. The bundled Jersey 10 font is under the [OFL](games/decks-please/fonts/OFL.txt).

Run `node --test tests/decks-please/*.test.mjs` and both `tests/decks-please/{spec,flow.spec}.ts` with Bombadil against `http://localhost:8766/games/decks-please/`. The focused flow questions a founder, prints a citation and opens Week 52. See `tests/decks-please/touch.mjs` for the mobile and offline smoke test.

### DOOF SCREEN

Open `/games/doof-screen/` on `serve-realtime`. Drag the rig or use A/D or ←/→ to keep the pointer in the green and catch battery packs. Tap the called meme (1–4) on a pulse to rally mates. Esc pauses. Last a minute for the Sunrise Encore. Inspired by @harry.b.t’s DIY doof screen. Original local pixel art, visual beat clock and Web Audio sound effects.

The Shed spends Hype Credits between sets. The auto/1 slot stores only best hype, best streak, credits and four upgrade levels, mirrored at `labs.doof-screen.auto-v1` by `games/progress.js`. No legacy import or automatic wallet merge. Scores → Leaderboard lets you opt in to publishing each finished set on `hype-v1` and `streak-v1` (all rigs, client-reported). Progress sync is separate.

Run `node --test tests/doof-screen/*.test.mjs tests/realtime/*.test.mjs` and both `tests/doof-screen/{spec,flow.spec}.ts` with Bombadil against `http://localhost:8766/games/doof-screen/` for two minutes each. See `tests/doof-screen/touch.mjs` for first-tap and multi-touch checks.

### Hydroplane

Open `/games/hydroplane/` on `serve-realtime`. Hold W or ↑ for gas, A/D or ←/→ to steer, Shift or Space for nitro, Q/E for nose up/down (S or ↓ also lowers it). R retries, N changes cars and Esc pauses. Ferry Crossing ranks individual runs by distance and score, including upgrades. Showdown ranks crossings in one complete 11-car stock gauntlet. The optional auto/1 checkpoint stores stage, cash, owned cars, fleet upgrades and records, never a run in progress. No legacy import or automatic merge of purchases.

Run `node --test tests/hydroplane/*.test.mjs tests/realtime/*.test.mjs` and both `tests/hydroplane/{spec,flow.spec}.ts` with Bombadil against `http://localhost:8766/games/hydroplane/`. Give the focused flow `--time-limit 3m` for the full gauntlet. See `tests/hydroplane/touch.mjs` for touch, offline and score publication checks.

### Sniper: Val d’Acier

Open `/games/sniper/` on `serve-realtime`. Play starts locally, then connects up to eight independent profiles in `valley-v1`. Garrison AI and fuel drums are local. PvP is casual: shooters report hits and victims confirm deaths. Replay is memory-only. The v1 auto slot keeps personal bests and total kills, with no legacy import or automatic merging. Each life is one optional score, longest-shot and streak submission.

Run `node --test tests/realtime/*.test.mjs tests/sniper/*.test.mjs` and both `tests/sniper/{spec,flow.spec}.ts` with Bombadil against `http://localhost:8766/games/sniper/`. See `tests/sniper/touch.mjs` for touch and two-profile checks.

## Workflow

`devenv shell` gives you these scripts:

| script              | what it does                                              |
|---------------------|-----------------------------------------------------------|
| `nixos-build`       | build the system without activating it                    |
| `nixos-diff`        | build, then `nvd diff` against the running system         |
| `nixos-switch`      | `sudo nixos-rebuild switch` from this checkout            |
| `nixos-update`      | `nix flake update` (bump nixpkgs)                         |
| `autoupdate-status` | timer schedule, running revision, recent deploy logs      |
| `autoupdate-now`    | trigger a pull and deploy immediately                     |
| `serve-realtime`    | serve the site and API at http://localhost:8766/sdk/demo/ |
| `test-realtime`     | packaged Node 22 tests + Bombadil exploration, race and save flows |
| `serve-surf`        | serve srv/ and games/ at http://localhost:8000/games/surf/ |
| `test-surf`         | node unit tests + Bombadil properties against serve-surf  |

Normally you just commit and push to `trunk`. The machine deploys the change itself.

## Auto-update

`nixos-autoupdate.timer` runs `nixos-autoupdate.service` one minute after the previous run finishes. Each run does the following:

1. Fetches `trunk` from `https://github.com/ghuntley/labs.git` into `/var/lib/nixos-config`.
2. Exits if that revision is already running (`nixos-version --configuration-revision`) or was already attempted (`/var/lib/nixos-autoupdate/last-attempt`). A broken commit is therefore tried once, not every minute. Push a fix to move on.
3. Otherwise runs `nixos-rebuild switch --flake /var/lib/nixos-config#labs-ghuntley-com`.

To see the logs, run `journalctl -u nixos-autoupdate -f`.

**Security:** anyone who can push to `trunk` gets root on this machine.

## Rollback

```
sudo nixos-rebuild switch --rollback     # or pick an older generation in GRUB
```

After a rollback, the next new commit on `trunk` is still deployed. To stop auto-deploys, run `sudo systemctl stop nixos-autoupdate.timer`.

## Bootstrap (already done once)

```
sudo nixos-rebuild switch --flake .#labs-ghuntley-com --option experimental-features 'nix-command flakes'
```

`/etc/nixos` is no longer used. It is kept only as a historical fallback.
