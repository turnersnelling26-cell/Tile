#!/usr/bin/env bash
# The address with the code for the first owner. For an owner who forgot the password: add --sign-in-off, which signs everybody out until the new password is chosen.
set -euo pipefail
cd /opt/ceramic/current/app
set -a; . /etc/ceramic.env; set +a
exec runuser -u ceramic -- /usr/bin/node server/launch.ts --owner-code "$@"
