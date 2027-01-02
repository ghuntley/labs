#!/bin/sh
# Renders the fixed comparison shots of the cast into DIR.   sh compare.sh DIR [tier]
D=${1:-/tmp/cast-shots}; Q=${2:-high}
cd "$(dirname "$0")/../../../.." || exit 1
B="mods=cast&scene=./cast.js&q=$Q"
node tests/gravitys-rainbow/art/gfx/shoot.mjs "$D" --size 960x540 --steps 12 \
  "set=london&mark=desk2&$B&name=office#tantivy.talk.talk.warm.1.1,tantivy.face" \
  "set=london&mark=cordon&$B&name=street#warden.talk.talk.weary.1.2,warden.body" \
  "set=roof&mark=side&$B&name=kitchen#bloat.talk.talk.smug.1.0" \
  "set=roof&mark=table&$B&name=kitchen2#osbie.talk.talk.curious.1.4" \
  "set=visitation&mark=window&$B&name=window#jessica.talk.talk.wry.1.3" \
  "set=visitation&mark=bench&$B&name=lab#pointsman.talk.talk.cold.1.2" \
  "set=visitation&mark=medium&$B&name=parlour#eventyr.talk.sittalk.eerie.1.5" \
  "$B&name=studio#jessica.face,dodson.face,tchitch.body.walk.-.0.6,crowd.london.16.8"
