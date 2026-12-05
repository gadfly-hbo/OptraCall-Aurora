#!/usr/bin/env bash
set -euo pipefail
aurora_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
aurora_version="$(tr -d '[:space:]' < "$aurora_repo/.node-version")"
if [[ ! "$aurora_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then echo 'Invalid pinned Node version.' >&2; exit 1; fi
case "$(uname -s)" in Linux) aurora_os=linux ;; Darwin) aurora_os=darwin ;; *) echo 'Unsupported operating system.' >&2; exit 1 ;; esac
case "$(uname -m)" in x86_64|amd64) aurora_arch=x64 ;; aarch64|arm64) aurora_arch=arm64 ;; *) echo 'Unsupported CPU architecture.' >&2; exit 1 ;; esac
aurora_name="node-v$aurora_version-$aurora_os-$aurora_arch"
aurora_tools="$aurora_repo/.local/toolchain"
aurora_node="$aurora_tools/$aurora_name/bin/node"
if [[ -x "$aurora_node" ]] && [[ "$("$aurora_node" --version)" != "v$aurora_version" ]]; then
  echo 'Existing project Node does not match its pinned version; preserving it.' >&2; exit 1
fi
if [[ ! -x "$aurora_node" ]]; then
  mkdir -p "$aurora_tools"
  aurora_tmp="$(mktemp -d "$aurora_tools/.download.XXXXXX")"
  trap 'rm -rf "$aurora_tmp"' EXIT
  aurora_archive="$aurora_name.tar.gz"
  curl --fail --silent --show-error --location --max-time 120 "https://nodejs.org/dist/v$aurora_version/$aurora_archive" -o "$aurora_tmp/$aurora_archive"
  curl --fail --silent --show-error --location --max-time 30 "https://nodejs.org/dist/v$aurora_version/SHASUMS256.txt" -o "$aurora_tmp/SHASUMS256.txt"
  aurora_expected="$(awk -v file="$aurora_archive" '$2 == file {print $1}' "$aurora_tmp/SHASUMS256.txt")"
  if [[ ! "$aurora_expected" =~ ^[a-f0-9]{64}$ ]]; then echo 'Official archive checksum is missing.' >&2; exit 1; fi
  if command -v sha256sum >/dev/null; then aurora_actual="$(sha256sum "$aurora_tmp/$aurora_archive")";
  else aurora_actual="$(shasum -a 256 "$aurora_tmp/$aurora_archive")"; fi
  if [[ "${aurora_actual%% *}" != "$aurora_expected" ]]; then echo 'Official Node archive checksum mismatch.' >&2; exit 1; fi
  tar -xzf "$aurora_tmp/$aurora_archive" -C "$aurora_tmp"
  if [[ -e "$aurora_tools/$aurora_name" ]]; then echo 'Existing incomplete toolchain preserved; inspect before retrying.' >&2; exit 1; fi
  mv "$aurora_tmp/$aurora_name" "$aurora_tools/$aurora_name"
fi
export PATH="$aurora_tools/$aurora_name/bin:$PATH"
cd "$aurora_repo"
node scripts/check-node.mjs
npm ci
npm run check
echo 'Aurora engineering setup passed. Isolated checks finished; no persistent Aurora service, model or cloud/device service was left running.'
