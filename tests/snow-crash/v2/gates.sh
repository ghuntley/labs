#!/bin/sh
# Checks before a deploy, listed in deploy.json beside this file. Pushes nothing.
#   gates.sh            stamps, unit tests, baseline save, Bombadil, browser suite, min tier, Nix build
#   gates.sh --quick    stamps, unit tests and the baseline save
#   gates.sh --full     adds the remaining Bombadil runs, WebKit and a sweep of every scene
#   gates.sh --plan     lists the gates
# Add --push only once deploying to trunk is approved.
exec node "$(dirname "$0")/loop.mjs" studio deploy snow-crash "$@"
