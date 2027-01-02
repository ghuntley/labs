#!/bin/bash
# Join the shared voice queue:  bash run.sh NAME
# Installs whatever the studio in /tmp/hv lacks, then records queued lines until the queue is empty
# (or STOP / STOP.NAME exists in this folder). Safe to stop and start again.
Q=$(cd "$(dirname "$0")" && pwd)
N=${1:-$(hostname)}
[ -d "$Q/kit" ] || { echo "run.sh belongs in the published queue folder" >&2; exit 1; }
mkdir -p "$Q/logs"
L=/tmp/shrek-voice-$N.log
echo "Recording as $N. Log: $L"
( while sleep 120; do tail -c 20000 "$L" > "$Q/logs/$N.log" 2>/dev/null; done ) >/dev/null 2>&1 </dev/null &
T=$!
HV_IDLE=${HV_IDLE:-900} bash "$Q/kit/setup.sh" "$Q" "$N" 2>&1 | tee -a "$L"
code=${PIPESTATUS[0]}
kill $T 2>/dev/null
tail -c 20000 "$L" > "$Q/logs/$N.log" 2>/dev/null
echo "Worker $N finished (exit $code)."
exit $code
