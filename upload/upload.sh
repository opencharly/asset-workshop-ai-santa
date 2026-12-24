#!/bin/bash
# `npm run upload`: puts the workshop that was built on this computer on https://santas-workshop.opencharly.ai
#   upload/upload.sh [DIR]        DIR holds page/ and state/ (default santas-workshop/work; see "Build it" in docs/workshop.md)
# .env in the repository holds CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, and SITE for another address (.env.example). The token needs,
# for the account, to edit Cloudflare Pages and Workers R2 Storage, and for the domain to read the zone and edit its DNS.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd) root=$(dirname "$here")
# shellcheck source=santas-workshop/settings.sh
. "$root/santas-workshop/settings.sh"; dir=$(realpath "${1:-${WORK:-$root/santas-workshop/work}}")
[ -d "$here/node_modules/wrangler" ] || npm ci --prefix "$here" --no-audit --no-fund
node "$here/check.mjs" "$dir"
node --env-file-if-exists="$root/.env" "$here/upload.mjs" "$dir"
node "$here/check.mjs" "$dir" "${SITE:-https://santas-workshop.opencharly.ai}"
