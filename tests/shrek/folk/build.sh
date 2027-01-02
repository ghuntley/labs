#!/bin/bash
# Rebuilds every supporting-cast asset. Pass builder names to rebuild only those files' contents.
cd "$(dirname "$0")/../../.."
run=tests/shrek/heroes/kit/run.sh
files=${*:-"people armor creatures named critters props crowd"}
for f in $files; do bash $run tests/shrek/folk/$f.py > /tmp/folk-$f.log 2>&1 & done
wait
cat /tmp/folk-*.log | grep -E "KiB|FAILED|Error" 
! grep -qE "FAILED|Traceback" /tmp/folk-*.log
