#!/bin/zsh
# Double-click this file to run ProofPoint on http://localhost:8080
# Close the Terminal window (or press Ctrl + C) to stop it.
cd "$(dirname "$0")" || exit 1

PORT=8080
echo "Starting ProofPoint at http://localhost:$PORT"
echo "Keep this window open. Press Ctrl + C to stop."
echo ""

(sleep 1; open "http://localhost:$PORT") &
exec python3 -m http.server "$PORT"
