#!/bin/bash
aurora_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec /bin/bash "$aurora_repo/scripts/macos/command.sh" update
