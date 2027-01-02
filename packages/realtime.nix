{
  lib,
  buildNpmPackage,
  nodejs_22,
}:
let
  root = ../services/realtime;
in
buildNpmPackage {
  pname = "labs-realtime";
  version = "1.0.0";
  nodejs = nodejs_22;
  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      (lib.fileset.difference (lib.fileset.fileFilter (file: file.hasExt "mjs") root) (
        lib.fileset.maybeMissing (root + "/node_modules")
      ))
      (root + "/package.json")
      (root + "/package-lock.json")
    ];
  };
  npmDepsHash = "sha256-IDKDUZNL836UqkYwY7kgkjxsyPiS6V4adqXlwDy11bI=";
  npmFlags = [
    "--ignore-scripts"
    "--omit=optional"
  ];
  dontNpmBuild = true;
  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib/labs-realtime $out/bin
    cp -r *.mjs package.json node_modules $out/lib/labs-realtime/
    # Hard Graft's shared pit rules, coal catalogue and plan of the workings.
    mkdir -p $out/games/coal-mine/js
    cp ${../games/coal-mine/js/pit.js} $out/games/coal-mine/js/pit.js
    cp ${../games/coal-mine/js/coal.js} $out/games/coal-mine/js/coal.js
    cp ${../games/coal-mine/js/mine.js} $out/games/coal-mine/js/mine.js
    # Preserve the referee's relative imports. Ship only the pure rules, not
    # the browser client, and use the same source as the offline opponent.
    paw=$out/games/raccoon-sudoku/js
    mkdir -p "$paw"
    cp ${../games/raccoon-sudoku/js/battle.js} "$paw/battle.js"
    cp ${../games/raccoon-sudoku/js/sudoku.js} "$paw/sudoku.js"
    cp ${../games/raccoon-sudoku/js/tuning.js} "$paw/tuning.js"
    # Shared round rules for the Event Horizon Golf live course.
    mkdir -p $out/games/event-horizon-golf/js
    cp ${../games/event-horizon-golf/js/round.js} $out/games/event-horizon-golf/js/round.js
    # One copy of the deterministic crew rules for prediction and the live hub.
    mkdir -p $out/games/grand-theft-raccoon
    cp ${../games/grand-theft-raccoon/rules.js} $out/games/grand-theft-raccoon/rules.js
    cp ${../games/grand-theft-raccoon/tuning.js} $out/games/grand-theft-raccoon/tuning.js
    # Expedition rounds advance identically offline and on the hub.
    mkdir -p $out/games/earth/js
    cp ${../games/earth/js/rules.js} $out/games/earth/js/rules.js
    # Ludicrous Compute's co-op arena, shared with offline play.
    cup=$out/games/ai-showdown/js
    mkdir -p "$cup"
    cp ${../games/ai-showdown/js/ai.js} "$cup/ai.js"
    cp ${../games/ai-showdown/js/arena.js} "$cup/arena.js"
    cp ${../games/ai-showdown/js/records.js} "$cup/records.js"
    cp ${../games/ai-showdown/js/rules.js} "$cup/rules.js"
    cp ${../games/ai-showdown/js/sim.js} "$cup/sim.js"
    cp ${../games/ai-showdown/js/tuning.js} "$cup/tuning.js"
    # The live quartet's setlist clock, shared with offline bandmates.
    mkdir -p $out/games/violin-hero/js
    cp ${../games/violin-hero/js/quartet.js} $out/games/violin-hero/js/quartet.js
    # Overclocked Kitchen's shared kitchen and autopilot chef.
    duo=$out/games/overcooked-duo/core
    mkdir -p "$duo"
    cp ${../games/overcooked-duo/core/tuning.js} "$duo/tuning.js"
    cp ${../games/overcooked-duo/core/menu.js} "$duo/menu.js"
    cp ${../games/overcooked-duo/core/levels.js} "$duo/levels.js"
    cp ${../games/overcooked-duo/core/sim.js} "$duo/sim.js"
    cp ${../games/overcooked-duo/core/ai.js} "$duo/ai.js"
    cp ${../games/overcooked-duo/core/live.js} "$duo/live.js"
    cp ${../games/overcooked-duo/core/records.js} "$duo/records.js"
    # Use the exact same shot solver on the hub and in the browser preview.
    rules=$out/games/lantern-pop/js
    mkdir -p "$rules"
    cp ${../games/lantern-pop/js/rules.js} "$rules/rules.js"
    cp ${../games/lantern-pop/js/tuning.js} "$rules/tuning.js"
    # Aeon Requiem's co-op battles run the browser's own battle simulation.
    aeon=$out/games/chrono-fantasy/js
    mkdir -p "$aeon"
    cp ${../games/chrono-fantasy/js/coop.js} "$aeon/coop.js"
    cp ${../games/chrono-fantasy/js/battle.js} "$aeon/battle.js"
    cp ${../games/chrono-fantasy/js/data.js} "$aeon/data.js"
    cp ${../games/chrono-fantasy/js/state.js} "$aeon/state.js"
    cp ${../games/chrono-fantasy/js/tuning.js} "$aeon/tuning.js"
    # Raise Your Human referees shared rooms with the offline rules.
    mkdir -p $out/games/you-are-the-pet/js
    cp ${../games/you-are-the-pet/js/referee.js} $out/games/you-are-the-pet/js/referee.js
    # Until First Light links neighbouring posts with the same front rules.
    mkdir -p $out/games/trench-dawn/js
    cp ${../games/trench-dawn/js/front.js} $out/games/trench-dawn/js/front.js
    # Long Live Zeus referees the shared defence of Olympus.
    mkdir -p $out/games/life-of-zeus/js
    cp ${../games/life-of-zeus/js/referee.js} $out/games/life-of-zeus/js/referee.js
    cp ${../games/life-of-zeus/js/records.js} $out/games/life-of-zeus/js/records.js
    # The co-op yard runs the same factory simulation as solo play.
    yard=$out/games/rocket-factory/js
    mkdir -p "$yard"
    cp ${../games/rocket-factory/js/sim.js} "$yard/sim.js"
    cp ${../games/rocket-factory/js/data.js} "$yard/data.js"
    cp ${../games/rocket-factory/js/save.js} "$yard/save.js"
    cp ${../games/rocket-factory/js/tuning.js} "$yard/tuning.js"
    # Mindforge's Concord referee and checkpoint validator, shared with offline play.
    mind=$out/games/asi-factory/js
    mkdir -p "$mind"
    cp ${../games/asi-factory/js/concord.js} "$mind/concord.js"
    cp ${../games/asi-factory/js/record.js} "$mind/record.js"
    cp ${../games/asi-factory/js/codec.js} "$mind/codec.js"
    cp ${../games/asi-factory/js/data.js} "$mind/data.js"
    cp ${../games/asi-factory/js/tuning.js} "$mind/tuning.js"
    # Street events in Kesarabad run the same rules online and offline.
    mkdir -p $out/games/india-traffic/js
    cp ${../games/india-traffic/js/rules.js} $out/games/india-traffic/js/rules.js
    # Circle Back's shared office rules, the same ones that run offline.
    mkdir -p $out/games/enterprise-hell/js
    cp ${../games/enterprise-hell/js/office.js} $out/games/enterprise-hell/js/office.js
    # The hub flies the same sky simulation the browser runs solo.
    sky=$out/games/time-pilot/js
    mkdir -p "$sky"
    cp ${../games/time-pilot/js/squad.js} "$sky/squad.js"
    cp ${../games/time-pilot/js/world.js} "$sky/world.js"
    cp ${../games/time-pilot/js/eras.js} "$sky/eras.js"
    cp ${../games/time-pilot/js/tuning.js} "$sky/tuning.js"
    # Great Question!'s press conference referee and record format.
    desk=$out/games/ask-the-ai/js
    mkdir -p "$desk"
    cp ${../games/ask-the-ai/js/room.js} "$desk/room.js"
    cp ${../games/ask-the-ai/js/rules.js} "$desk/rules.js"
    cp ${../games/ask-the-ai/js/tuning.js} "$desk/tuning.js"
    cp ${../games/ask-the-ai/js/records.js} "$desk/records.js"
    # Grand Redirect's plaza referee, shared with offline play.
    mkdir -p $out/games/oauth2/js
    cp ${../games/oauth2/js/rules.js} $out/games/oauth2/js/rules.js
    # The firm's referee and answer key, shared with offline colleagues.
    firm=$out/games/tax-advisor/src
    mkdir -p "$firm"
    cp ${../games/tax-advisor/src/firm.js} "$firm/firm.js"
    cp ${../games/tax-advisor/src/key.js} "$firm/key.js"
    cp ${../games/tax-advisor/src/tuning.js} "$firm/tuning.js"
    # The hub keeps the same colony the browser runs alone.
    nest=$out/games/cockroach-sim/js
    mkdir -p "$nest"
    cp ${../games/cockroach-sim/js/hub.js} "$nest/hub.js"
    cp ${../games/cockroach-sim/js/colony.js} "$nest/colony.js"
    cp ${../games/cockroach-sim/js/layout.js} "$nest/layout.js"
    cp ${../games/cockroach-sim/js/tuning.js} "$nest/tuning.js"
    # The Atomic Bomberman referee runs the same arena rules and bots.
    arena=$out/games/atomic-bomberman/core
    mkdir -p "$arena"
    cp ${../games/atomic-bomberman/core/arenas.js} "$arena/arenas.js"
    cp ${../games/atomic-bomberman/core/bots.js} "$arena/bots.js"
    cp ${../games/atomic-bomberman/core/sim.js} "$arena/sim.js"
    cp ${../games/atomic-bomberman/core/tuning.js} "$arena/tuning.js"
    cp ${../games/atomic-bomberman/core/wire.js} "$arena/wire.js"
    # Bannerbreak's live conquest runs the same battle simulation as offline play.
    banner=$out/games/medieval-battlebit/core
    mkdir -p "$banner"
    cp ${../games/medieval-battlebit/core/wire.js} "$banner/wire.js"
    cp ${../games/medieval-battlebit/core/sim.js} "$banner/sim.js"
    cp ${../games/medieval-battlebit/core/bots.js} "$banner/bots.js"
    cp ${../games/medieval-battlebit/core/world.js} "$banner/world.js"
    cp ${../games/medieval-battlebit/core/map.js} "$banner/map.js"
    cp ${../games/medieval-battlebit/core/data.js} "$banner/data.js"
    cp ${../games/medieval-battlebit/core/util.js} "$banner/util.js"
    cp ${../games/medieval-battlebit/core/tuning.js} "$banner/tuning.js"
    cp ${../games/medieval-battlebit/core/save.js} "$banner/save.js"
    # The cove referee is shared with the offline rogues.
    mkdir -p $out/games/monkey-island/js
    cp ${../games/monkey-island/js/cove.js} $out/games/monkey-island/js/cove.js
    cp ${../games/monkey-island/js/tuning.js} $out/games/monkey-island/js/tuning.js
    # Higher Dimensions referees its live race and checks saves with the browser's rules.
    mkdir -p $out/games/nd-journey/js
    cp ${../games/nd-journey/js/circle.js} $out/games/nd-journey/js/circle.js
    cp ${../games/nd-journey/js/records.js} $out/games/nd-journey/js/records.js
    # The Gambitfall referee plays the same match, with the same bots, as offline play.
    gambit=$out/games/chess-dota/core
    mkdir -p "$gambit"
    cp ${../games/chess-dota/core/rules.js} "$gambit/rules.js"
    cp ${../games/chess-dota/core/data.js} "$gambit/data.js"
    cp ${../games/chess-dota/core/map.js} "$gambit/map.js"
    cp ${../games/chess-dota/core/chess.js} "$gambit/chess.js"
    cp ${../games/chess-dota/core/sim.js} "$gambit/sim.js"
    cp ${../games/chess-dota/core/bots.js} "$gambit/bots.js"
    cp ${../games/chess-dota/core/ladder.js} "$gambit/ladder.js"
    cp ${../games/chess-dota/core/wire.js} "$gambit/wire.js"
    cp ${../games/chess-dota/core/referee.js} "$gambit/referee.js"
    # The same realm simulation drives offline play and the live Vale.
    mkdir -p $out/games/bloodcraft/src
    cp ${../games/bloodcraft/src/realm.js} $out/games/bloodcraft/src/realm.js
    # Just Send It! referees live races with the same round rules.
    mkdir -p $out/games/just-send-it/js
    cp ${../games/just-send-it/js/cup.js} $out/games/just-send-it/js/cup.js
    # Burn Vector's sortie clock and combat ledger.
    mkdir -p $out/games/afterburner/js
    cp ${../games/afterburner/js/rules.js} $out/games/afterburner/js/rules.js
    # Electric Sheep's shared checkpoint and save format.
    es=$out/games/electric-sheep/core
    mkdir -p "$es"
    cp ${../games/electric-sheep/core/net.js} "$es/net.js"
    cp ${../games/electric-sheep/core/suspects.js} "$es/suspects.js"
    cp ${../games/electric-sheep/core/bank.js} "$es/bank.js"
    cp ${../games/electric-sheep/core/vk.js} "$es/vk.js"
    cp ${../games/electric-sheep/core/rng.js} "$es/rng.js"
    cp ${../games/electric-sheep/core/tuning.js} "$es/tuning.js"
    cp ${../games/electric-sheep/core/rpg.js} "$es/rpg.js"
    # Ready Player One's world boss clock and save format.
    mkdir -p $out/games/ready-player-one/core
    cp ${../games/ready-player-one/core/live.js} $out/games/ready-player-one/core/live.js
    # Eisenhorn's Conclave rules and checkpoint format.
    mkdir -p $out/games/eisenhorn/core
    cp ${../games/eisenhorn/core/net.js} $out/games/eisenhorn/core/net.js
    # The Martian's shared rescue network.
    mkdir -p $out/games/the-martian/core
    cp ${../games/the-martian/core/net.js} $out/games/the-martian/core/net.js
    # X-Wing Squadron's shared battle runs identically offline and on the hub.
    xw=$out/games/xwing/core
    mkdir -p "$xw"
    cp ${../games/xwing/core/tuning.js} "$xw/tuning.js"
    cp ${../games/xwing/core/world.js} "$xw/world.js"
    cp ${../games/xwing/core/hulls.js} "$xw/hulls.js"
    cp ${../games/xwing/core/coast.js} "$xw/coast.js"
    cp ${../games/xwing/core/battle.js} "$xw/battle.js"
    cp ${../games/xwing/core/net.js} "$xw/net.js"
    # Dungeon Crawler Carl's shared ratings meter and World Event boss.
    mkdir -p $out/games/dungeon-crawler-carl/core
    cp ${../games/dungeon-crawler-carl/core/net.js} $out/games/dungeon-crawler-carl/core/net.js
    # Snow Crash's shared uplink and race referee run identically offline and on the hub.
    mkdir -p $out/games/snow-crash/core
    cp ${../games/snow-crash/core/net.js} $out/games/snow-crash/core/net.js
    # Neuromancer's shared link and co-op raid rules.
    mkdir -p $out/games/neuromancer/core
    cp ${../games/neuromancer/core/net.js} $out/games/neuromancer/core/net.js
    mkdir -p $out/games/recursion/core
    cp ${../games/recursion/core/net.js} $out/games/recursion/core/net.js
    # Hammer's Slammers regiment net and joint operation rules.
    mkdir -p $out/games/hammers-slammers/core
    cp ${../games/hammers-slammers/core/net.js} $out/games/hammers-slammers/core/net.js
    # The Player of Games: Azad rules and opponents run identically offline and on the hub.
    pog=$out/games/player-of-games/core
    mkdir -p "$pog"
    cp ${../games/player-of-games/core/azad.js} "$pog/azad.js"
    cp ${../games/player-of-games/core/ai.js} "$pog/ai.js"
    cp ${../games/player-of-games/core/net.js} "$pog/net.js"
    cp ${../games/player-of-games/core/save.js} "$pog/save.js"
    # Slaughterhouse-Five's shared glow and page referee run identically offline and on the hub.
    mkdir -p $out/games/slaughterhouse-five/core
    cp ${../games/slaughterhouse-five/core/net.js} $out/games/slaughterhouse-five/core/net.js
    # Diaspora's shared trail and co-op pursuit rules.
    mkdir -p $out/games/diaspora/js
    cp ${../games/diaspora/js/net.js} $out/games/diaspora/js/net.js
    # The Matrix referees its broadcast, sparring and siege with the browser's rules.
    mkdir -p $out/games/the-matrix/core
    cp ${../games/the-matrix/core/net.js} $out/games/the-matrix/core/net.js
    # Service Model's mutual-aid rota and checkpoint format.
    mkdir -p $out/games/service-model/js
    cp ${../games/service-model/js/rules.js} $out/games/service-model/js/rules.js
    # House of Leaves' expedition ledger and bookmark format.
    mkdir -p $out/games/house-of-leaves/core
    cp ${../games/house-of-leaves/core/net.js} $out/games/house-of-leaves/core/net.js
    # The Integral Trees runs the same skirmish on the hub and offline.
    ring=$out/games/integral-trees/core
    mkdir -p "$ring"
    cp ${../games/integral-trees/core/math.js} "$ring/math.js"
    cp ${../games/integral-trees/core/tuning.js} "$ring/tuning.js"
    cp ${../games/integral-trees/core/world.js} "$ring/world.js"
    cp ${../games/integral-trees/core/sim.js} "$ring/sim.js"
    cp ${../games/integral-trees/core/ai.js} "$ring/ai.js"
    cp ${../games/integral-trees/core/arenas.js} "$ring/arenas.js"
    cp ${../games/integral-trees/core/skirmish.js} "$ring/skirmish.js"
    cp ${../games/integral-trees/core/net.js} "$ring/net.js"
    cp ${../games/integral-trees/core/save.js} "$ring/save.js"
    # Electric Sheep: The Hunt's shared Fusion meter and co-op sweep rules.
    mkdir -p $out/games/electric-sheep-fps/core
    cp ${../games/electric-sheep-fps/core/net.js} $out/games/electric-sheep-fps/core/net.js
    # The Adolescence of P-1's shared charge and co-op map rules.
    mkdir -p $out/games/adolescence-of-p1/core
    cp ${../games/adolescence-of-p1/core/net.js} $out/games/adolescence-of-p1/core/net.js
    # Cryptonomicon's shared dig and save format run identically offline and on the hub.
    mkdir -p $out/games/cryptonomicon/core
    cp ${../games/cryptonomicon/core/net.js} $out/games/cryptonomicon/core/net.js
    # Shrek the Third's party, brawl and onion race referees.
    mkdir -p $out/games/shrek-the-third/core
    cp ${../games/shrek-the-third/core/net.js} $out/games/shrek-the-third/core/net.js
    # The live music scene and its career checkpoint format.
    scene=$out/games/music-tycoon/js
    mkdir -p "$scene"
    cp ${../games/music-tycoon/js/scene.js} "$scene/scene.js"
    cp ${../games/music-tycoon/js/save.js} "$scene/save.js"
    cp ${../games/music-tycoon/js/data.js} "$scene/data.js"
    cp ${../games/music-tycoon/js/content.js} "$scene/content.js"
    cp ${../games/music-tycoon/js/tuning.js} "$scene/tuning.js"
    # Ghost Driver's heat clock, relics and Enforcer health.
    mkdir -p $out/games/ghost-driver/js
    cp ${../games/ghost-driver/js/rules.js} $out/games/ghost-driver/js/rules.js
    # My Barking Bestie's pack referee and checkpoint validator.
    pack=$out/games/barking-bestie/js
    mkdir -p "$pack"
    cp ${../games/barking-bestie/js/pack.js} "$pack/pack.js"
    cp ${../games/barking-bestie/js/save.js} "$pack/save.js"
    cp ${../games/barking-bestie/js/sim.js} "$pack/sim.js"
    cp ${../games/barking-bestie/js/content.js} "$pack/content.js"
    cp ${../games/barking-bestie/js/bosses.js} "$pack/bosses.js"
    cp ${../games/barking-bestie/js/tuning.js} "$pack/tuning.js"
    cp ${../games/barking-bestie/js/util.js} "$pack/util.js"
    # Eureka Rush squads share the arena rules; the code interpreter stays in the browser.
    lab=$out/games/stem-action/js
    mkdir -p "$lab"
    cp ${../games/stem-action/js/world.js} "$lab/world.js"
    cp ${../games/stem-action/js/wire.js} "$lab/wire.js"
    cp ${../games/stem-action/js/math.js} "$lab/math.js"
    cp ${../games/stem-action/js/arena.js} "$lab/arena.js"
    cp ${../games/stem-action/js/content.js} "$lab/content.js"
    cp ${../games/stem-action/js/tuning.js} "$lab/tuning.js"
    # The Crownswell referee runs the same battle simulation as offline play.
    tide=$out/games/rts-revival/core
    mkdir -p "$tide"
    cp ${../games/rts-revival/core/rules.js} "$tide/rules.js"
    cp ${../games/rts-revival/core/data.js} "$tide/data.js"
    cp ${../games/rts-revival/core/map.js} "$tide/map.js"
    cp ${../games/rts-revival/core/nav.js} "$tide/nav.js"
    cp ${../games/rts-revival/core/sim.js} "$tide/sim.js"
    cp ${../games/rts-revival/core/wire.js} "$tide/wire.js"
    # Foundation's shared Galaxy runs identically offline and on the hub.
    fnd=$out/games/foundation/core
    mkdir -p "$fnd"
    cp ${../games/foundation/core/tuning.js} "$fnd/tuning.js"
    cp ${../games/foundation/core/galaxy.js} "$fnd/galaxy.js"
    cp ${../games/foundation/core/sim.js} "$fnd/sim.js"
    cp ${../games/foundation/core/codec.js} "$fnd/codec.js"
    cp ${../games/foundation/core/convocation.js} "$fnd/convocation.js"
    cp ${../games/foundation/core/net.js} "$fnd/net.js"
    cp ${../games/foundation/core/save.js} "$fnd/save.js"
    # Princess Flickerbeams runs the same expedition on the hub and offline.
    beams=$out/games/flickerbeams/js
    mkdir -p "$beams"
    cp ${../games/flickerbeams/js/wire.js} "$beams/wire.js"
    cp ${../games/flickerbeams/js/realm.js} "$beams/realm.js"
    cp ${../games/flickerbeams/js/attacks.js} "$beams/attacks.js"
    cp ${../games/flickerbeams/js/world.js} "$beams/world.js"
    cp ${../games/flickerbeams/js/save.js} "$beams/save.js"
    cp ${../games/flickerbeams/js/tuning.js} "$beams/tuning.js"
    cp ${../games/flickerbeams/js/util.js} "$beams/util.js"
    # Three Levels Down runs the same heist on the hub and offline.
    dream=$out/games/inception/js
    mkdir -p "$dream"
    cp ${../games/inception/js/wire.js} "$dream/wire.js"
    cp ${../games/inception/js/sim.js} "$dream/sim.js"
    cp ${../games/inception/js/levels.js} "$dream/levels.js"
    cp ${../games/inception/js/physics.js} "$dream/physics.js"
    cp ${../games/inception/js/tuning.js} "$dream/tuning.js"
    cp ${../games/inception/js/util.js} "$dream/util.js"
    cp ${../games/inception/js/save.js} "$dream/save.js"
    # Six O'Clock Menace referees the same street events on the hub and offline.
    mkdir -p $out/games/skate-1997/js
    cp ${../games/skate-1997/js/rules.js} $out/games/skate-1997/js/rules.js
    # Tusk & Chain runs the same arena on the hub and offline.
    pit=$out/games/orc-gladiators/js
    mkdir -p "$pit"
    cp ${../games/orc-gladiators/js/wire.js} "$pit/wire.js"
    cp ${../games/orc-gladiators/js/sim.js} "$pit/sim.js"
    cp ${../games/orc-gladiators/js/bots.js} "$pit/bots.js"
    cp ${../games/orc-gladiators/js/data.js} "$pit/data.js"
    cp ${../games/orc-gladiators/js/save.js} "$pit/save.js"
    cp ${../games/orc-gladiators/js/tuning.js} "$pit/tuning.js"
    cp ${../games/orc-gladiators/js/util.js} "$pit/util.js"
    # Fourfold runs the same valley simulation on the hub and offline.
    vale=$out/games/bending-sim/js
    mkdir -p "$vale"
    cp ${../games/bending-sim/js/arena.js} "$vale/arena.js"
    cp ${../games/bending-sim/js/battle.js} "$vale/battle.js"
    cp ${../games/bending-sim/js/bend.js} "$vale/bend.js"
    cp ${../games/bending-sim/js/bot.js} "$vale/bot.js"
    cp ${../games/bending-sim/js/codec.js} "$vale/codec.js"
    cp ${../games/bending-sim/js/maps.js} "$vale/maps.js"
    cp ${../games/bending-sim/js/nav.js} "$vale/nav.js"
    cp ${../games/bending-sim/js/records.js} "$vale/records.js"
    cp ${../games/bending-sim/js/sim.js} "$vale/sim.js"
    cp ${../games/bending-sim/js/tuning.js} "$vale/tuning.js"
    cp ${../games/bending-sim/js/util.js} "$vale/util.js"
    # html_fishgame runs the same tide on the hub and offline.
    cove=$out/games/html-fishgame/js
    mkdir -p "$cove"
    cp ${../games/html-fishgame/js/tide.js} "$cove/tide.js"
    cp ${../games/html-fishgame/js/save.js} "$cove/save.js"
    # Jumper's co-op rescue is refereed by the same rules the browser runs alone.
    mkdir -p $out/games/jumper/js
    cp ${../games/jumper/js/rules.js} $out/games/jumper/js/rules.js
    # Freeflow's referee for live duels and co-op waves.
    mkdir -p $out/games/freeflow/js
    cp ${../games/freeflow/js/referee.js} $out/games/freeflow/js/referee.js
    # Anathem's Periklyne referee, answer key and checkpoint format.
    an=$out/games/anathem/core
    mkdir -p "$an"
    cp ${../games/anathem/core/net.js} "$an/net.js"
    cp ${../games/anathem/core/arena.js} "$an/arena.js"
    cp ${../games/anathem/core/deck.js} "$an/deck.js"
    cp ${../games/anathem/core/field.js} "$an/field.js"
    cp ${../games/anathem/core/powers.js} "$an/powers.js"
    cp ${../games/anathem/core/save.js} "$an/save.js"
    cp ${../games/anathem/core/tuning.js} "$an/tuning.js"
    cp ${../games/anathem/core/util.js} "$an/util.js"
    # The Azad referee runs the same rules and house players as offline play.
    azad=$out/games/azad/core
    mkdir -p "$azad"
    cp ${../games/azad/core/data.js} "$azad/data.js"
    cp ${../games/azad/core/rules.js} "$azad/rules.js"
    cp ${../games/azad/core/board.js} "$azad/board.js"
    cp ${../games/azad/core/engine.js} "$azad/engine.js"
    cp ${../games/azad/core/ai.js} "$azad/ai.js"
    cp ${../games/azad/core/wire.js} "$azad/wire.js"
    cp ${../games/azad/core/referee.js} "$azad/referee.js"
    cp ${../games/azad/core/record.js} "$azad/record.js"
    # Dark City's shared Will and Midnight Shift run the same rules offline and on the hub.
    mkdir -p $out/games/dark-city/js/core
    cp ${../games/dark-city/js/core/rules.js} $out/games/dark-city/js/core/rules.js
    ln -s ${nodejs_22}/bin/node $out/bin/node
    runHook postInstall
  '';
}
