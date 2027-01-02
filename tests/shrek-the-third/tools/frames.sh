#!/bin/sh
# Reference frames for study only.
#   sh frames.sh get [from] [to]            unpack into /tmp/ref/frames/000123.jpg
#   sh frames.sh sheet <from> <count> [step] [out.jpg]   labelled contact sheet
R=${S3_STORE:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/shrek-the-third}/reference
D=/tmp/ref/frames; mkdir -p $D
get() { a=$1; b=$2; s=$((a/600*600)); while [ $s -le "$b" ] && [ $s -le 5586 ]; do
  f=$(printf "$D/%06d.jpg" $s); [ -f "$f" ] || unzip -qo "$(ls $R/frames-$(printf %04d $s)-*.zip)" -d $D; s=$((s+600)); done; }
case "$1" in
get) get "${2:-0}" "${3:-5586}"; echo $D ;;
sheet) a=$2; n=$3; st=${4:-1}; o=${5:-/tmp/ref/sheet-$a.jpg}; get "$a" $((a+n*st)); t=$(mktemp -d); i=0
  while [ $i -lt "$n" ]; do ln -s "$(printf "$D/%06d.jpg" $((a+i*st)))" "$t/$(printf %04d $i).jpg"; i=$((i+1)); done
  ffmpeg -loglevel error -y -i "$t/%04d.jpg" -vf "scale=320:-1,drawtext=text='%{eif\:$a+n*$st\:d}':x=4:y=4:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.7,tile=6x$(( (n+5)/6 ))" -frames:v 1 -q:v 3 "$o"; rm -rf "$t"; echo "$o" ;;
*) sed -n 2,4p "$0" ;;
esac
