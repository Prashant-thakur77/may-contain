#!/usr/bin/env bash
# Call the development-only web trigger: scripts/dev.sh '{"op":"rest","path":"/rest/api/3/myself"}'
set -euo pipefail
cd "$(dirname "$0")/.."
curl -sS -X POST -H "x-mc-dev: $(cat .forge/dev-key)" -H 'Content-Type: application/json' --data-binary "$1" "$(cat .forge/dev-url)"
echo
