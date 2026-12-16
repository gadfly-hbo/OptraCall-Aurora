#!/bin/bash
set -eu
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec bash "$repo/scripts/run-with-node.sh" node src/server/market-agent-cli.ts "$@"
