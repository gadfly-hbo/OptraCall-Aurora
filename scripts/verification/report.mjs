import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';

const day = seconds => new Date(seconds * 1000).toISOString().slice(0,10);
const elapsed = (a,b) => Number.isFinite(a) && Number.isFinite(b) && b>=a ? b-a : null;
const sum = values => values.reduce((a,b)=>a+b,0);
function stats(values) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  const rank=p=>sorted[Math.ceil(sorted.length*p)-1]??null;
  return {n:sorted.length,total:sum(sorted),p50:rank(.5),p90:rank(.9)};
}
function unique(rows,key) {
  const seen=new Map();
  for (const row of rows) {
    const id=row[key];
    if (!Number.isSafeInteger(id) || id<1) throw Error('invalid '+key);
    if (seen.has(id) && !isDeepStrictEqual(row,seen.get(id))) throw Error('conflict '+key+' '+id);
    seen.set(id,row);
  }
  return [...seen.values()].sort((a,b)=>a[key]-b[key]);
}
const counts=values=>Object.fromEntries(Object.entries(Object.groupBy(values,x=>x??'unknown')).map(([k,v])=>[k,v.length]));
const stepStats=steps=>Object.fromEntries(Object.entries(Object.groupBy(steps,s=>s[0]))
  .map(([key,rows])=>[key,{...stats(rows.map(s=>s[2])),results:counts(rows.map(s=>s[1]))}]));
const kind=r=>r.event==='push' ? (r.branch==='main'?'main':'branch') : r.event;
const pair=r=>JSON.stringify([r.branch,r.head]);

// A failing step localizes the incident. It does not establish fault or authorize a retry.
function stage(job) {
  if (job.timeout || job.result==='timed_out') return 'timeout';
  if (job.result==='cancelled') return job.reason==='concurrency'?'concurrency':'cancelled';
  const step=job.steps.find(([,result])=>result==='failure')?.[0]??'';
  if (step.includes('verification/quick.mjs')) return 'quick';
  if (step.includes('Verify main development numbers')) return 'version';
  if (step.includes('npm audit')) return 'audit';
  if (step.includes('verification/browser.mjs gate')) return 'gate';
  if (step.includes('verification/browser.mjs')) return job.name.startsWith('browser ')?'browser':'build';
  if (step.includes('npm run build')) return 'build';
  if (step.includes('test:browser')) return 'browser';
  if (step.includes('npm run check')) return 'check';
  if (/setup-node|checkout|npm ci|CPython|fonts|Chrome/.test(step)) return 'environment';
  return job.result??'unknown';
}

// Input is a frozen export. Never contact GitHub or infer human waiting time.
export function report(input,utcDay) {
  const runs=unique(input,'id').filter(r=>{
    if (!Number.isFinite(r.created)) throw Error('missing run creation');
    return !utcDay || day(r.created)===utcDay;
  });
  const branches=runs.filter(r=>kind(r)==='branch' && r.head && r.branch);
  const prs=runs.filter(r=>kind(r)==='pull_request');
  const paired=prs.filter(pr=>branches.some(b=>pair(b)===pair(pr)));
  const pairedIds=new Set(branches.filter(b=>paired.some(pr=>pair(pr)===pair(b))).map(b=>b.id));
  const issues=[], jobs=[], attempts=[], first=[], durations=[], seenJobs=new Set();
  let skippedJobs=0, reused=0, unknownCopies=0, crossDay=0, emptyAttempts=0;
  for (const run of runs) {
    const history=[];
    const rounds=unique(run.attempts,'number');
    if (!rounds.length) throw Error('missing attempts');
    for (const [index,a] of rounds.entries()) {
      if (a.number!==index+1) throw Error('missing attempt');
      const start=index===0 ? run.created : a.start;
      const wall=elapsed(start,a.end);
      if (index && Number.isFinite(start) && day(start)!==day(run.created)) crossDay++;
      const actual=[];
      for (const j of unique(a.jobs,'id')) {
        if (seenJobs.has(j.id)) throw Error('conflict job '+j.id);
        seenJobs.add(j.id);
        // A skipped matrix is a placeholder. Its end may even precede its start.
        if (j.result==='skipped') {
          skippedJobs++;
          continue;
        }
        // Partial reruns can copy a successful execution, even its original created time.
        if (index && Number.isFinite(j.start)) {
          const anchors=[start,j.created].filter(Number.isFinite);
          const prior=j.result==='success' && Number.isFinite(j.end) &&
            history.some(h=>h.name===j.name && h.result===j.result && h.start===j.start && h.end===j.end);
          if (anchors.some(t=>j.start<t) || prior) {
            if (prior && anchors.some(t=>j.start<t && j.end<=t)) reused++;
            else unknownCopies++;
            continue;
          }
        }
        const seconds=elapsed(j.start,j.end);
        actual.push({...j,seconds,retry:index>0,queue:elapsed(j.created,j.start),run:run.id});
      }
      if (!actual.length) emptyAttempts++;
      const abnormal=actual.filter(j=>j.result!=='success');
      const result=a.result==='success' && (!actual.length || abnormal.length) ? 'inconsistent' : a.result;
      attempts.push({wall,result,event:kind(run)});
      if (index===0) first.push(result);
      for (const j of abnormal) {
        issues.push({run:run.id,attempt:a.number,job:j.id,stage:stage(j),retryApproved:false});
      }
      if (!abnormal.length && (a.result!=='success'||!actual.length)) {
        issues.push({run:run.id,attempt:a.number,job:null,stage:a.result==='success'?'missing':stage({...a,steps:[]}),retryApproved:false});
      }
      history.push(...actual);
      jobs.push(...actual);
    }
    durations.push(elapsed(run.created,rounds.at(-1).end));
  }
  const runner=sum(jobs.map(j=>j.seconds??0));
  const rerun=sum(jobs.filter(j=>j.retry).map(j=>j.seconds??0));
  const missingJobTime=jobs.filter(j=>j.seconds===null).length;
  const node26=jobs.filter(j=>!j.retry && j.result==='success' &&
    (j.name==='integration (Node 26.14.0)' || (j.name==='check (Node 26.14.0)' &&
      !j.steps.some(([step])=>step.includes('verification/browser.mjs gate')))));
  return {
    runs:runs.length,events:counts(runs.map(kind)),pairedPRs:paired.length,
    pairedBranchFirst:sum(jobs.filter(j=>!j.retry&&pairedIds.has(j.run)).map(j=>j.seconds??0)),
    missingPRIdentity:prs.filter(r=>!r.head||!r.base||!r.tested).length,
    attempts:attempts.length,crossDay,outcomes:counts(attempts.map(a=>a.result)),
    first:counts(first),firstFailureRate:first.length?first.filter(x=>x==='failure').length/first.length:null,
    successWall:stats(attempts.filter(a=>a.result==='success').map(a=>a.wall)),
    wall:stats(attempts.map(a=>a.wall)),byEvent:Object.fromEntries(Object.entries(Object.groupBy(attempts,a=>a.event))
      .map(([k,v])=>[k,stats(v.map(a=>a.wall))])),throughLast:stats(durations),
    issues,jobs:jobs.length,skippedJobs,reused,unknownCopies,emptyAttempts,missingJobTime,jobResults:counts(jobs.map(j=>j.result)),
    timeouts:jobs.filter(j=>j.timeout||j.result==='timed_out').length,
    queue:stats(jobs.map(j=>j.queue)),runner,rerun,
    rerunShare:runner && !missingJobTime && !unknownCopies && !emptyAttempts ? rerun/runner : null,
    steps:stepStats(jobs.flatMap(j=>j.steps)),
    firstSuccessful26:{...stats(node26.map(j=>j.seconds)),steps:stepStats(node26.flatMap(j=>j.steps))},
  };
}
if (import.meta.main) {
  const [file,date]=process.argv.slice(2);
  const runs=readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
  console.log(JSON.stringify(report(runs,date),null,2));
}
