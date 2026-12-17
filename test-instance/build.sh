#!/bin/bash
# Builds this PR Maker from the local TiddlyWiki5 layout branch, with the same steps as .github/workflows/build.yml.
# Usage: bash test-instance/build.sh
set -e
REPO=$(cd "$(dirname "$0")/.." && pwd)
TW=${TW:-/e/git/tiddly/tiddlywiki/TiddlyWiki5}
BRANCH=${BRANCH:-tw5-com-automagic-directory-structure}
OUT=${OUT:-/e/tmp/LLMs/edit.tiddlywiki.com/test-instance}
rm -rf "$OUT"
mkdir -p "$OUT/tiddlywiki" "$OUT/pr-maker"
git -C "$TW" -c core.autocrlf=false archive "$BRANCH" | tar -x -C "$OUT/tiddlywiki"
cp -fr "$REPO/bin" "$REPO/plugins" "$REPO/tiddlers" "$OUT/pr-maker"
cd "$OUT"
node pr-maker/bin/list-files.js tiddlywiki pr-maker/plugins/pr-assistant/config
cp -fr pr-maker/tiddlers tiddlywiki/editions/tw5.com/tiddlers
cp -fr pr-maker/plugins tiddlywiki/editions/tw5.com/plugins
node tiddlywiki/tiddlywiki.js tiddlywiki/editions/tw5.com --output output --build index
ls -la output/index.html
