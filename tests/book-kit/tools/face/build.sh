#!/bin/sh
# Builds facial performance tracks. See py/face/build.py --help and runtime/face/README.md.
#   sh tests/book-kit/tools/face/build.sh lines.json --out games/<slug>/assets/kit/face --split group --report /tmp/face-report.json
K=$(cd "$(dirname "$0")/../.." && pwd)
PY=${FACE_HOME:-/tmp/kit/face}/venv/bin/python
[ -x "$PY" ] || { echo "run sh $K/tools/face/setup.sh first" >&2; exit 1; }
exec "$PY" "$K/py/face/build.py" "$@"
