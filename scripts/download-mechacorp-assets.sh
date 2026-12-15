#!/usr/bin/env bash
# Downloads every asset the mechacorp.ai clone uses into public/sites/mechacorp,
# preserving the source path (https://www.mechacorp.ai/<path> -> public/sites/mechacorp/<path>).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LIST="$ROOT/docs/research/mechacorp/asset-urls.txt"
DEST="$ROOT/public/sites/mechacorp"
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36"
mkdir -p "$DEST"
fetch() {
  local p="$1" out="$DEST$1"
  [ -s "$out" ] && return 0
  mkdir -p "$(dirname "$out")"
  curl -sfL -A "$UA" "https://www.mechacorp.ai$p" -o "$out.part" && mv "$out.part" "$out" || { echo "FAILED $p"; rm -f "$out.part"; }
}
export -f fetch; export DEST UA
grep -v '^\s*$' "$LIST" | xargs -P 8 -I{} bash -c 'fetch "$@"' _ {}
echo "done: $(find "$DEST" -type f | wc -l) files, $(du -sh "$DEST" | cut -f1)"
