#!/bin/sh
# Unpacks the cast library into /tmp/kit/lib/cast (served at /lib/cast/ by tools/shoot.mjs).
#   sh tools/cast/fetch.sh [archive or id ...] [--to <dir>]
# --to copies the runtime files of the chosen ids (all when none given) into <dir>, e.g. games/<slug>/assets/kit/cast.
LIB=${CAST_LIB:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/cast}
DEST=${KIT_HOME:-/tmp/kit}/lib/cast
exec "${PYTHON:-python3}" "$(dirname "$0")/fetch.py" "$LIB" "$DEST" "$@"
