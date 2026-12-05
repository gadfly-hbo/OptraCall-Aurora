export function verifyCI(run, jobs, sha) {
  return /^[a-f0-9]{40}$/.test(sha) && run?.head_sha === sha && run.head_branch === 'main'
    && run.event === 'push' && run.path === '.github/workflows/ci.yml'
    && run.status === 'completed' && run.conclusion === 'success'
    && ['25.9.0', '26.14.0'].every(version => jobs.some(job =>
      job.name === `check (Node ${version})` && job.status === 'completed' && job.conclusion === 'success'));
}
export function matchesProcess(record, snapshot) {
  return Number.isInteger(record?.pid) && record.pid > 1 && typeof record.token === 'string'
    && record.token.length > 0 && typeof record.worker === 'string' && record.worker.length > 0
    && typeof snapshot === 'string' && snapshot.length > 0 && snapshot === record.snapshot
    && snapshot.includes(`${record.worker} ${record.token}`);
}

export function processIdentityEnvironment() {
  // ps lstart is display text. Keep creation and observation independent of
  // Terminal/Finder locale and caller TZ, without changing the Host environment.
  const environment = { ...process.env, LC_ALL: 'C' };
  delete environment.TZ;
  return environment;
}
