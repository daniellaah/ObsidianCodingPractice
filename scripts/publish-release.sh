#!/usr/bin/env bash
set -euo pipefail

tag=${1:?Expected a release tag}
if [[ ! $tag =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] ||
   [[ $(jq -er .version manifest.json) != "$tag" ]]; then
  echo "The release tag must match the x.y.z version in manifest.json." >&2
  exit 1
fi

cmp manifest.json dist/manifest.json
files=(dist/main.js dist/manifest.json dist/styles.css)
for file in "${files[@]}"; do
  test -s "$file" || { echo "Missing or empty attachment: $file" >&2; exit 1; }
done

notes="docs/releases/$tag.md"
if ! draft=$(gh release view "$tag" --json isDraft --jq '.isDraft'); then
  test -s "$notes" || { echo "Missing release notes: $notes" >&2; exit 1; }
  gh release create "$tag" --draft --verify-tag --title "Coding Practice $tag" --notes-file "$notes"
  draft=true
fi

if [[ $draft == true ]]; then
  gh release upload "$tag" "${files[@]}" --clobber
fi

# A rerun verifies an existing public release without replacing its attachments.
expected=$(cd dist && sha256sum main.js manifest.json styles.css | sort)
actual=$(gh release view "$tag" --json assets \
  --jq '.assets[] | (.digest | ltrimstr("sha256:")) + "  " + .name' | sort)
if [[ $actual != "$expected" ]]; then
  echo "Release attachments differ from the verified build." >&2
  exit 1
fi
if [[ $draft == true ]]; then
  gh release edit "$tag" --draft=false
fi
