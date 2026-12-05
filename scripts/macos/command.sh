#!/bin/bash
set -u
aurora_repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# Finder does not inherit interactive shell initialization. Use existing tools only.
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin:$HOME/Dev/Env/homebrew/bin:${PATH:-}"
bash "$aurora_repo/scripts/run-with-node.sh" node "$aurora_repo/scripts/macos/launcher.mjs" "$1"
aurora_result=$?
if [[ -t 0 && -t 1 ]]; then
  echo
  if [[ $aurora_result -eq 0 ]]; then echo 'OptraCall-Aurora 操作完成。'; else echo 'OptraCall-Aurora 操作失败，请查看上方信息；现场与数据已保留。'; fi
  read -r -p '按回车关闭此窗口…' _
fi
exit "$aurora_result"
