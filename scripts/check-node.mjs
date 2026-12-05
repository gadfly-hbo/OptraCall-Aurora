const major = Number(process.versions.node.split('.')[0]);
if (!Number.isInteger(major) || major < 25) {
  console.error('OptraCall-Aurora requires Node >=25; use scripts/codex-setup.sh or the version in .node-version.');
  process.exitCode = 1;
}
