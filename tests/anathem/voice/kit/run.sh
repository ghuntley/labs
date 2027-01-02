#!/bin/bash
# bash run.sh start QUEUE WORKER   starts the studio in the background
# bash run.sh wait [SECONDS]       waits, then prints the latest progress
L=/tmp/studio.log
if [ "$1" = start ]; then
  K=$(cd "$(dirname "$0")" && pwd)
  tmux has-session -t studio 2>/dev/null || tmux new-session -d -s studio "NO_CAST=1 bash '$K/setup.sh' '$2' '$3' >> $L 2>&1; echo EXIT \$? >> $L"
  exit 0
fi
end=$((SECONDS + ${2:-1500}))
while [ $SECONDS -lt $end ] && ! grep -q '^EXIT' $L 2>/dev/null; do sleep 15; done
tail -n 4 $L
