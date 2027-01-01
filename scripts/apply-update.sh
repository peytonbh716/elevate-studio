#!/usr/bin/env bash
# Run by the "Update Elevate" job in a studio's own copy:   bash apply-update.sh NEW_FOLDER MY_FOLDER
# It copies the newest version over this copy and saves it. Cloudflare then publishes it by itself.
# It never touches the data (that lives in the Cloudflare database), wrangler.jsonc (which database and address are
# yours), CUSTOM.md, early-updates.txt, or the update job itself.
# A copy gets the steady version: one the test group has used for a few days. A copy with a file called early-updates.txt
# is in the test group and gets each version as soon as it is out.
set -euo pipefail
main() {   # all in one function, so the file is read to the end before anything below replaces it
  new_dir="${1:?the folder holding the newest version}"; my_dir="${2:-.}"
  # Every copy from before the public beta (older than 3.45.0) belongs to somebody in the beta group, so it gets new versions right away.
  # This happens once: after the update the copy is 3.45.0 or newer, and somebody who deletes the file is left alone.
  was=$(node -p "require('$my_dir/package.json').version")
  case "$was" in ''|*[!0-9.]*) ;; *) if [ ! -f "$my_dir/early-updates.txt" ] && [ "$was" != "3.45.0" ] && [ "$(printf '%s\n3.45.0\n' "$was" | sort -V | head -n 1)" = "$was" ]; then
    echo "This copy of Elevate gets new versions early. Delete this file to stop." > "$my_dir/early-updates.txt"; fi;; esac
  if [ -f "$my_dir/early-updates.txt" ]; then echo "Early updates are on for this copy."
  else
    if ! git -C "$new_dir" fetch -q --depth 1 origin steady; then echo "The steady version could not be read. Nothing was changed. It tries again tomorrow."; exit 0; fi
    git -C "$new_dir" checkout -q -f FETCH_HEAD
  fi
  new=$(node -p "require('$new_dir/package.json').version"); old=$(node -p "require('$my_dir/package.json').version")
  echo "This copy: $old. Newest for it: $new."
  case "$new" in ''|*[!0-9.]*) echo "The newest version number could not be read. Nothing was changed."; exit 0;; esac
  if [ "$new" = "$old" ] || [ "$(printf '%s\n%s\n' "$old" "$new" | sort -V | tail -n 1)" != "$new" ]; then echo "Already up to date."; exit 0; fi
  keep='^(\.github/|docs/|wrangler\.(jsonc|json|toml)$|CUSTOM\.md$|early-updates\.txt$|\.dev\.vars$)'
  # Out with the old program files (only ones this copy tracks, never the kept ones), in with the new.
  (cd "$my_dir" && git ls-files -z | grep -zvE "$keep" | xargs -0 -r rm -f)
  (cd "$new_dir" && tar cf - --exclude=./.git --exclude=./.github --exclude=./node_modules --exclude=./docs \
    --exclude=./wrangler.jsonc --exclude=./wrangler.json --exclude=./wrangler.toml --exclude=./CUSTOM.md --exclude=./early-updates.txt --exclude=./.dev.vars .) | (cd "$my_dir" && tar xf -)
  cd "$my_dir"
  git config user.name "Elevate updater"; git config user.email "elevate-updater@users.noreply.github.com"
  git add -A
  if git diff --cached --quiet; then echo "Nothing to change."; exit 0; fi
  git commit -q -m "Update Elevate to $new"
  git push -q
  echo "Updated to $new. Cloudflare publishes it in a few minutes."
}
main "$@"; exit
