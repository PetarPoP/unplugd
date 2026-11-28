#!/usr/bin/env bash
# Install or update the team loadout on Linux and macOS.
#
# Clones (or updates) https://github.com/omznc/loadout into ~/loadout and
# runs its installer. Safe to run again: it only updates.
#
# Usage, from the repo root:
#   tools/loadout/setup.sh [--force] [--extras] [--no-plugins] [--no-cccc]
set -euo pipefail

upstream=https://github.com/omznc/loadout.git
target=${LOADOUT_DIR:-$HOME/loadout}

if [ -d "$target/.git" ]; then
  echo "Updating loadout in $target"
  git -C "$target" pull --ff-only
  git -C "$target" submodule update --init --depth 1
elif [ -e "$target" ]; then
  echo "$target exists but is not a git clone. Move it away or set LOADOUT_DIR, then run this again." >&2
  exit 1
else
  echo "Cloning loadout into $target"
  git clone --recurse-submodules --shallow-submodules "$upstream" "$target"
fi

exec "$target/install.sh" "$@"
