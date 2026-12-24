#!/bin/bash
# sheet.sh <name> a b c d : four shots on one page
cd "$(dirname "$0")/../shots"; n=$1; shift; { echo "<body style='margin:0;display:flex;flex-wrap:wrap;background:#222'>"; for i in "$@"; do echo "<img src='$i.png' width=960>"; done; } > $n.html; rm -f $n.png
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --allow-file-access-from-files --user-data-dir=${TMPDIR:-/tmp}/sh$n --window-size=1920,1080 --screenshot=$PWD/$n.png file://$PWD/$n.html >/dev/null 2>&1 & P=$!; for i in $(seq 1 30); do [ -s $n.png ] && break; perl -e 'select(undef,undef,undef,1)'; done; kill $P 2>/dev/null; rm -f $n.html
