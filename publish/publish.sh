#!/bin/bash
# Pushes a desktop that was built on this computer to https://santas-workshop.opencharly.ai:
#   publish/publish.sh [DIR]        DIR holds page/ and state/ (default desktop/work; see "Build it" in docs/workshop.md)
# .env in the repository holds CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. The token needs, for the account, to edit
# Cloudflare Pages and Workers R2 Storage, and for the zone opencharly.ai to edit DNS.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd) root=$(dirname "$here"); dir=$(realpath "${1:-$root/desktop/work}")
[ -d "$here/node_modules/wrangler" ] || npm ci --prefix "$here" --no-audit --no-fund
node "$here/check.mjs" "$dir"
node --env-file-if-exists="$root/.env" "$here/publish.mjs" "$dir"
node "$here/check.mjs" "$dir" https://santas-workshop.opencharly.ai
