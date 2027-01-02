#!/bin/sh
# Renders the craft comparison shots: sh tests/blindsight/craft/shoot.sh <outdir> [regex] [bench options]
OUT=$1; RX=${2:-.}; [ $# -ge 2 ] && shift 2 || shift
D=$(dirname "$0"); B=$D/../bench/bench.mjs
node -e '
const fs=require("fs"),[d,rx]=process.argv.slice(1);
const fixed=JSON.parse(fs.readFileSync(d+"/../bench/shots.json")).filter(s=>s.tags.includes("space")||["19-grunts","x-pod"].includes(s.id));
const all=[...fixed,...JSON.parse(fs.readFileSync(d+"/shots.json"))].filter(s=>new RegExp(rx).test(s.id)||s.tags.some(t=>"@"+t===rx));
fs.writeFileSync("/tmp/craft-shots.json",JSON.stringify(all));' "$D" "$RX"
node "$B" "$OUT" --list /tmp/craft-shots.json --force "$@"
