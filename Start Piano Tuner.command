#!/bin/zsh
# Double-click to open Piano Tuner in your browser. Close this window to stop it.
cd "$(dirname "$0")"
(sleep 1 && open "http://localhost:8088/") &
python3 -m http.server 8088 --bind 127.0.0.1
