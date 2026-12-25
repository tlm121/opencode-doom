#!/bin/sh
set -eu
d=$(dirname "$0")
c=${XDG_CONFIG_HOME:-$HOME/.config}/opencode
mkdir -p "$c/doom"
cp "$d/tui.tsx" "$c/doom/"
node -e 'const f=process.argv[1],p=process.argv[2],fs=require("fs");let j={};try{j=JSON.parse(fs.readFileSync(f))}catch{};(j.plugins=j.plugins||["*"]).includes(p)||j.plugins.push(p);fs.writeFileSync(f,JSON.stringify(j,null,2))' "$c/cli.json" "$c/doom"
echo "Restart OpenCode, then run /doom"
