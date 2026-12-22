#!/usr/bin/env bash
# Builds the project as Vercel would (Linux, no symlink restrictions) and prints the route table
# of .vercel/output/config.json. Usage: scripts/vercel-routes-in-docker.sh
set -euo pipefail
cd "$(dirname "$0")/.."
git ls-files -z | tar --null -T - -cf - | docker run --rm -i \
  -e SUPABASE_URL=http://127.0.0.1:54321 -e SUPABASE_KEY=x -e SUPABASE_SECRET_KEY=x \
  node:22-bookworm bash -c '
    set -e
    mkdir /work && cd /work && tar -xf -
    corepack enable >/dev/null 2>&1
    pnpm install --frozen-lockfile >/dev/null 2>&1
    pnpm build >/tmp/build.log 2>&1 || { tail -30 /tmp/build.log; exit 1; }
    node -e "
      const c = require(\"./.vercel/output/config.json\");
      for (const r of c.routes) console.log(JSON.stringify(r));
    "'
