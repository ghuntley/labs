#!/bin/bash
# One-line entry for helper machines.
#   bash start.sh            start recording in the background (safe to repeat)
#   bash start.sh wait [S]   wait up to S seconds (default 1500), then report progress
#   bash start.sh stop       stop this machine's recorder
Q=$(dirname "$(readlink -f "$0")"); L=/tmp/studio.log
T="tmux"; [ -f /exec-daemon/tmux.portal.conf ] && T="tmux -f /exec-daemon/tmux.portal.conf"
case "$1" in
  wait)
    end=$((SECONDS + ${2:-1500}))
    while [ $SECONDS -lt $end ] && ! grep -q '^EXIT' $L 2>/dev/null; do sleep 15; done
    grep -E 'takes,|EXIT|FINISHED|failed|Error' $L | tail -n 4; tail -n 2 $L | cut -c1-200
    grep -q '^EXIT' $L && echo "Recorder has stopped." || echo "Recorder still running. Run: bash $Q/start.sh wait"
    ;;
  stop) touch "$Q/LEAVE.$(cat /tmp/studio/name)" ;;
  *)
    if $T has-session -t "=voice-studio" 2>/dev/null; then echo "Already running."; else
      : > $L
      $T new-session -d -s voice-studio "bash '$Q/kit/studio.sh' '$Q' >> $L 2>&1; echo EXIT \$? >> $L"
      echo "Recorder started."
    fi
    echo "Next: bash $Q/start.sh wait"
    ;;
esac
