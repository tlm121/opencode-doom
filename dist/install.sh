#!/bin/sh
set -e
c=${XDG_CONFIG_HOME:-$HOME/.config}/opencode
mkdir -p "$c/doom"
cp "$(dirname "$0")/tui.tsx" "$c/doom"
node -e 'let f=process.argv[1],p=process.argv[2],s=require("fs"),j={};try{j=JSON.parse(s.readFileSync(f))}catch{};j.plugins??=["*"];j.plugins.includes(p)||j.plugins.push(p);s.writeFileSync(f,JSON.stringify(j,null,2))' "$c/cli.json" "$c/doom"
echo "Restart OpenCode, then run /doom"
