#!/usr/bin/env bash
# Puts a newer version in place, as root:   bash /opt/ceramic/current/hosting/update.sh ceramic-studio-….tar.gz
# The jobs are copied first. When the newer version does not answer within a minute, the one before is started again.
set -euo pipefail
GIVEN="${1:-}"; TOP=/opt/ceramic; NOW="$TOP/current"
stop() { echo "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || stop "Run this as root."
[[ -e "$GIVEN" ]] || stop "Give the package: bash update.sh ceramic-studio-….tar.gz"
work="$(mktemp -d "$TOP/releases/.new-XXXXXX")"; down=""; trap 'rm -rf "$work"; [[ -z "$down" ]] || systemctl start ceramic' EXIT
if [[ -d "$GIVEN" ]]; then cp -a "$GIVEN" "$work/it"; from="$work/it"
else
  if [[ -e "$GIVEN.sha256" ]]; then (cd "$(dirname "$GIVEN")" && sha256sum -c --quiet "$(basename "$GIVEN").sha256") || stop "The package did not arrive whole. Copy it again."; fi
  tar -xzf "$GIVEN" -C "$work" --no-same-owner; from="$(find "$work" -mindepth 1 -maxdepth 1 -type d -name 'ceramic-studio-*')"
fi
version="$(tr -cd 'a-z0-9' < "$from/version.txt")"; [[ -n "$version" ]] || stop "This is not a package of Ceramic Studio."
new="$TOP/releases/$version"; was=""; [[ ! -d "$NOW" ]] || was="$(readlink -f "$NOW")"
videos() { # the reader of room videos; everything else works without it
  [[ -x "$TOP/venv/bin/python" ]] || python3 -m venv "$TOP/venv"
  "$TOP/venv/bin/pip" install -q --disable-pip-version-check $(python3 -c 'import sys,tomllib; print(*tomllib.load(open(sys.argv[1],"rb"))["project"]["dependencies"])' "$1/scan/pyproject.toml") || echo "The part that reads room videos could not be set up. Run this again later with the same package."
}
if [[ "$was" == "$new" ]]; then videos "$new"; systemctl start ceramic; echo "This version is in place already."; exit 0; fi

echo "Fetching the parts of others it is built on"
chown -R root:root "$from"; chmod -R u=rwX,go=rX "$from"
(cd "$from/app" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
videos "$from"
ln -sfn "$TOP/venv" "$from/.venv"
rm -rf "$new"; mv "$from" "$new"

echo "Copying the jobs, then changing over"
need=$(( $(du -sm --exclude=_scans /var/lib/ceramic/jobs | cut -f1) + 200 )); free=$(df -m --output=avail /var/backups | tail -1)
(( free > need )) || stop "The disk is too full to copy the jobs first: $free MB are free and $need are needed. Nothing was changed."
[[ -z "$was" ]] || down=yes
systemctl stop ceramic 2>/dev/null || true
keep="/var/backups/ceramic/before-$version-$(date +%Y%m%d-%H%M%S).tar.gz"
tar -czf "$keep" -C /var/lib/ceramic --exclude='jobs/_scans' jobs; chmod 600 "$keep"
ls -1t /var/backups/ceramic/before-*.tar.gz | tail -n +6 | xargs -r rm -f
ln -sfn "$new" "$NOW"; systemctl start ceramic; down=""
for _ in $(seq 60); do
  if curl -fsS -m 2 http://127.0.0.1:8317/api/hello 2>/dev/null | grep -q "\"version\":\"$version\""; then
    echo "Ceramic Studio $version is running."
    find "$TOP/releases" -mindepth 1 -maxdepth 1 -type d ! -path "$new" ! -path "$was" ! -name '.new-*' -exec rm -rf {} +
    exit 0
  fi; sleep 1
done
journalctl -u ceramic -n 20 --no-pager >&2 || true
if [[ -n "$was" && -d "$was" ]]; then ln -sfn "$was" "$NOW"; systemctl restart ceramic; stop "The newer version did not start, so the one before is running again. The jobs as they were: $keep"; fi
stop "It did not start. What it said is above."
