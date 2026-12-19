#!/usr/bin/env bash
# Run by the "Update Elevate" job in a studio's own copy:   bash apply-update.sh NEW_FOLDER MY_FOLDER
# It copies the newest version over this copy and saves it. Cloudflare then publishes it by itself.
# It never touches the data (that lives in the Cloudflare database), wrangler.jsonc (which database and address are
# yours), CUSTOM.md, or the update job itself.
set -euo pipefail
new_dir="${1:?the folder holding the newest version}"; my_dir="${2:-.}"
new=$(node -p "require('$new_dir/package.json').version"); old=$(node -p "require('$my_dir/package.json').version")
echo "This copy: $old. Newest: $new."
case "$new" in ''|*[!0-9.]*) echo "The newest version number could not be read. Nothing was changed."; exit 0;; esac
if [ "$new" = "$old" ] || [ "$(printf '%s\n%s\n' "$old" "$new" | sort -V | tail -n 1)" != "$new" ]; then echo "Already up to date."; exit 0; fi
keep='^(\.github/|docs/|wrangler\.(jsonc|json|toml)$|CUSTOM\.md$|\.dev\.vars$)'
# Out with the old program files (only ones this copy tracks, never the kept ones), in with the new.
(cd "$my_dir" && git ls-files -z | grep -zvE "$keep" | xargs -0 -r rm -f)
(cd "$new_dir" && tar cf - --exclude=./.git --exclude=./.github --exclude=./node_modules --exclude=./docs \
  --exclude=./wrangler.jsonc --exclude=./wrangler.json --exclude=./wrangler.toml --exclude=./CUSTOM.md --exclude=./.dev.vars .) | (cd "$my_dir" && tar xf -)
cd "$my_dir"
git config user.name "Elevate updater"; git config user.email "elevate-updater@users.noreply.github.com"
git add -A
if git diff --cached --quiet; then echo "Nothing to change."; exit 0; fi
git commit -q -m "Update Elevate to $new"
git push -q
echo "Updated to $new. Cloudflare publishes it in a few minutes."
