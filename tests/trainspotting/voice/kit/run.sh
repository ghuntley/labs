#!/bin/bash
# Serves a shared recording queue in the background.
#   bash run.sh start NAME [QUEUE]   install the studio in /tmp/dr and record as worker NAME
#   bash run.sh wait [SECS]          wait, then print recent progress
#   bash run.sh stop NAME            stop that worker after its current round
K=$(dirname "$(readlink -f "$0")"); Q=$(readlink -f "${3:-${Q:-$K/..}}"); H=${STUDIO:-/tmp/dr}; L=/tmp/voice-worker.log
case "$1" in
  start)
    T=tmux; [ -f /exec-daemon/tmux.portal.conf ] && T="tmux -f /exec-daemon/tmux.portal.conf"
    rm -f "$Q/STOP.${2:?worker name}"
    S=$K/studio.sh; [ -f "$S" ] || S=$K/../studio.sh
    $T has-session -t voice-worker 2>/dev/null || { rm -f $L; $T new-session -d -s voice-worker "KIT='$K' STUDIO='$H' D3SRV='$D3SRV' STUDIO_IDLE='${STUDIO_IDLE:-3600}' bash '$S' '$Q' '$2' >> $L 2>&1; echo EXIT \$? >> $L"; }
    echo "worker $2 started; log in $L" ;;
  wait)
    end=$((SECONDS + ${2:-1500}))
    while [ $SECONDS -lt $end ] && ! grep -q '^EXIT' $L 2>/dev/null; do sleep 15; done
    tail -n 5 $L; echo "$(ls "$Q"/done/*.fin 2>/dev/null | wc -l) of $(ls "$Q"/batch/*.json 2>/dev/null | wc -l) batches finished" ;;
  stop) touch "$Q/STOP.${2:?worker name}" ;;
  *) sed -n 2,5p "$0" ;;
esac
