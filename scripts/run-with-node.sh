#!/usr/bin/env bash
set -euo pipefail
aurora_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
aurora_version="$(tr -d '[:space:]' < "$aurora_repo/.node-version")"
case "$(uname -s)" in Linux) aurora_os=linux ;; Darwin) aurora_os=darwin ;; *) echo 'Unsupported operating system.' >&2; exit 1 ;; esac
case "$(uname -m)" in x86_64|amd64) aurora_arch=x64 ;; aarch64|arm64) aurora_arch=arm64 ;; *) echo 'Unsupported CPU architecture.' >&2; exit 1 ;; esac
aurora_bin="$aurora_repo/.local/toolchain/node-v$aurora_version-$aurora_os-$aurora_arch/bin"
if [[ -x "$aurora_bin/node" ]]; then
  export PATH="$aurora_bin:$PATH"
fi
if ! command -v node >/dev/null || [[ "$(node --version)" != "v$aurora_version" ]]; then
  echo 'Run bash scripts/codex-setup.sh first, or select the exact Node version from .node-version.' >&2
  exit 1
fi
cd "$aurora_repo"
if [[ $# -eq 0 ]]; then echo 'Usage: bash scripts/run-with-node.sh <command> [arguments]' >&2; exit 1; fi
exec "$@"
