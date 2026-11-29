#!/bin/sh
# Writes medrec's own views into the folder named by $1, from a throwaway
# profile in a scratch home, with the medrec in $MEDREC (else on PATH), so
# nothing of this machine's medrec is read or changed. For VIEWS_WRITER
# (docs/views.md).
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
export HOME="$d" XDG_CONFIG_HOME="$d/.config" XDG_CACHE_HOME="$d/.cache"
B=${MEDREC:-medrec}
"$B" profiles add t --json >/dev/null
"$B" --profile t config set folder "${1:?a folder}" --json >/dev/null
"$B" --profile t views write --json >/dev/null
