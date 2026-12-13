#!/usr/bin/env bash
# Explicit engineering setup only. Never install over an existing interpreter.
set -eu
umask 077
root=${1:?supply a new absolute private directory}
case "$root" in /*) ;; *) exit 2 ;; esac
here=$(cd "$(dirname "$0")" && pwd)
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    lock=macos-arm64
    triple=aarch64-apple-darwin
    sha=c2edb321cd32ec2b170df208db0446dccc4398db602ca27cf2079098fb1f7d9d ;;
  Linux-x86_64)
    lock=linux-x64
    triple=x86_64-unknown-linux-gnu
    sha=269b2c99e4db15b242bf01832f4fea1e8f1a664f273cff519393f296e9820b41 ;;
  *) echo 'No locked platform' >&2; exit 2 ;;
esac
mkdir "$root"
cd "$root"
curl --fail --silent --show-error --location --retry 2 --proto '=https' \
  "https://github.com/astral-sh/python-build-standalone/releases/download/20260924/cpython-3.12.14%2B20260924-${triple}-install_only_stripped.tar.gz" -o python.tar.gz
echo "$sha  python.tar.gz" | shasum -a 256 -c -
tar -xzf python.tar.gz
python/bin/python3.12 -I -m venv venv
venv/bin/python -I -m pip --isolated --disable-pip-version-check install --no-cache-dir --only-binary=:all: \
  --index-url https://pypi.org/simple --require-hashes -r "$here/$lock.lock"
venv/bin/python -I -B "$here/verify.py"
