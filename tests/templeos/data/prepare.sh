#!/bin/sh
# Fetch the TempleOS sources that extract.py reads. Nothing from them is executed.
# usage: sh prepare.sh WORK
set -e
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"; cd "$1"
[ -d src ] || git -c core.hooksPath=/dev/null clone -q -b archive https://github.com/cia-foundation/TempleOS src
git -C src -c core.hooksPath=/dev/null checkout -q c26482bb6ad3f80106d28504ec5db3c6a360732c
python3 "$here/strip.py" src t
take() { # commit path dest
  rm -rf raw; mkdir -p raw
  git -C src archive "$1" "$2" | tar -x -C raw
  python3 "$here/strip.py" "raw/$2" "$3"
}
take f8c05f98 Apps/Psalmody/Examples hymns
take f8c05f98 Apps/AfterEgypt/Comics comics
take 122df633 Apps/AfterEgypt ae
take 122df633 Demo/MultiCore mc
cp mc/Clouds.HC ae/Clouds.HC
rm -rf raw mc
