#!/bin/bash
# One command to rebake the light of every set. See rebake.py for options.
#   bash tests/dark-city/bake/rebake.sh [--only 'hotel|home'] [--from capture|bake|pack] [--fast]
set -e
D="$(cd "$(dirname "$0")" && pwd)"
export BAKE_HOME=${BAKE_HOME:-/tmp/dcbake}
bash "$D/setup.sh"
exec "$BAKE_HOME/env/bin/python" "$D/rebake.py" "$@"
