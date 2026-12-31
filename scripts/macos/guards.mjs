export function verifyCI(run, jobs, sha) {
  const required=['check (Node 25.9.0)','check (Node 26.14.0)'];
  const parallel=['integration (Node 26.14.0)','browser A','browser B'];
  if(!Array.isArray(jobs)||jobs.some(job=>!job||
    (Object.hasOwn(job,'head_sha')&&job.head_sha!==sha)||
    (Object.hasOwn(job,'run_id')&&(!Number.isSafeInteger(job.run_id)||job.run_id!==run?.id))))return false;
  // Legacy runs have only the matrix. A parallel gate must be backed by every prerequisite.
  if(jobs.some(job=>parallel.includes(job.name)||
    job.steps?.some(s=>s.name==='Run node scripts/verification/browser.mjs gate')))required.push(...parallel);
  return /^[a-f0-9]{40}$/.test(sha) && run?.head_sha === sha && run.head_branch === 'main'
    && run.event === 'push' && run.path === '.github/workflows/ci.yml'
    && run.status === 'completed' && run.conclusion === 'success'
    && required.every(name=>{
      const rows=jobs.filter(job=>job.name===name);
      return rows.length===1&&rows[0].status==='completed'&&rows[0].conclusion==='success';
    });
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
