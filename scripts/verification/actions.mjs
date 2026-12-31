// Read-only sampler for this repository. No PR titles, bodies, raw logs or tokens in exports.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {report} from './report.mjs';
import {identity,matching} from './local.mjs';

const utc=s=>Number.isFinite(Date.parse(s))?Date.parse(s)/1000:null;
const repo='gadfly-hbo/OptraCall-Aurora';
function gh(path,...args){
  return execFileSync('gh',['api','--hostname','github.com','--method','GET',...args,'repos/'+repo+'/'+path],
    {encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']});
}
const get=path=>JSON.parse(gh(path));
function pages(path,key){
  const rows=[];
  for(let page=1;;page++){
    const res=get(path+'&per_page=100&page='+page);
    if(res.total_count>1000)throw Error('Split the observation window');
    rows.push(...res[key]);
    if(rows.length===res.total_count)return rows;
    if(!res[key].length||rows.length>res.total_count)throw Error('Incomplete pagination');
  }
}

function job(j){
  const steps=j.steps.map(s=>{
    const start=utc(s.started_at),end=utc(s.completed_at);
    const seconds=start!==null&&end!==null&&end>=start&&s.conclusion!=='skipped'?end-start:null;
    return [s.name.split('@')[0],s.conclusion,seconds];
  });
  return {id:j.id,name:j.name,result:j.conclusion,created:utc(j.created_at),start:utc(j.started_at),end:utc(j.completed_at),
    steps,...j.timeout?{timeout:true}:{},...j.reason?{reason:j.reason}:{}};
}

export function snapshot(rounds,jobs,log=''){
  const first=rounds[0],{id,event,head_sha:head,head_branch:branch}=first;
  const out={id,event,branch,head,created:utc(first.created_at),base:null,tested:event==='push'?head:null};
  if(event==='pull_request'){
    const m=log.match(/Z event=pull_request ref=refs\/pull\/(\d+)\/merge tested=([a-f0-9]{40}) head=([a-f0-9]{40}) base=([a-f0-9]{40})\s/);
    if(m&&m[3]===head)Object.assign(out,{pr:Number(m[1]),tested:m[2],base:m[4]});
  }
  if(jobs.some(j=>!rounds[j.run_attempt-1]))throw Error('Unexpected job attempt');
  out.attempts=rounds.map((r,i)=>{
    if(r.id!==id||r.head_sha!==head||r.run_attempt!==i+1||!r.conclusion)throw Error('Incomplete attempts');
    return {number:i+1,start:utc(r.run_started_at),end:utc(r.updated_at),result:r.conclusion,
      jobs:jobs.filter(j=>j.run_attempt===i+1).map(job)};
  });
  return out;
}

function sample(run){
  const path='actions/runs/'+run.id;
  const rounds=Array.from({length:run.run_attempt},(_,i)=>i+1===run.run_attempt?run:get(path+'/attempts/'+(i+1)));
  const jobs=pages(path+'/jobs?filter=all','jobs');
  for(const j of jobs.filter(j=>['cancelled','failure','timed_out'].includes(j.conclusion))){
    const notes=get('check-runs/'+j.id+'/annotations?per_page=100');
    j.timeout=notes.some(n=>/exceeded the maximum execution time|timed out after/i.test(n.message));
    if(notes.some(n=>/concurrency group|higher priority waiting request/i.test(n.message)))j.reason='concurrency';
  }
  const first=jobs.find(j=>j.run_attempt===1&&j.name==='check (Node 25.9.0)');
  let log='';
  if(run.event==='pull_request'&&first){
    try{log=gh('actions/jobs/'+first.id+'/logs','--allow-escape-sequences','-H','Range: bytes=0-55000')}
    catch{console.error('Unavailable checkout log',first.id)}
  }
  const row=snapshot(rounds,jobs,log);
  if(row.event==='push'&&row.branch==='main'){
    const prs=get('commits/'+row.head+'/pulls?per_page=100');
    row.merged=prs.find(p=>p.merged_at&&p.merge_commit_sha===row.head&&p.base.ref==='main'&&
      p.base.repo.full_name===repo)?.number??null;
  }
  return row;
}

function windowRows(start,end){
  if(![start,end].every(x=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x)&&utc(x)!==null)||start>end)
    throw Error('Expected UTC boundaries YYYY-MM-DDTHH:mm:ssZ');
  const list=()=>pages('actions/workflows/ci.yml/runs?created='+start+'..'+end,'workflow_runs').sort((a,b)=>a.id-b.id);
  const before=list();
  if(before.some(r=>!r.conclusion))throw Error('Window contains active runs');
  const rows=before.map(sample);
  const fingerprint=r=>[r.id,r.run_attempt,r.updated_at,r.conclusion];
  if(!isDeepStrictEqual(before.map(fingerprint),list().map(fingerprint)))throw Error('Window changed. Preserve and resample.');
  return rows;
}

export function overview(rows){
  const total=report(rows);
  const unique=[...new Map(rows.map(r=>[r.id,r])).values()];
  const prs=unique.filter(r=>r.event==='pull_request');
  const main=unique.filter(r=>r.event==='push'&&r.branch==='main');
  const distinctPRs=new Set(prs.map(r=>r.pr).filter(Number.isSafeInteger)).size;
  const merges=new Set(main.map(r=>r.merged).filter(Number.isSafeInteger)).size;
  return {total,distinctPRs,merges,missingPRs:Math.max(0,20-distinctPRs),missingMain:Math.max(0,10-merges),
    unverifiedPRs:prs.filter(r=>!r.pr).length,unverifiedMerges:main.filter(r=>!r.merged).length,
    integration:report([...prs,...main]),branch:report(unique.filter(r=>r.event==='push'&&r.branch!=='main'))};
}

if(import.meta.main){
  const [arg,a,b,...rest]=process.argv.slice(2);
  if(arg==='--inspect'){
    const evidence=JSON.parse(readFileSync(a,'utf8'));
    const match=matching(evidence,identity(),b);
    console.log(JSON.stringify({match,scope:b,authority:false,requires:'independent source, coverage and results review'}));
    if(!match)process.exitCode=1;
  }else if(arg==='--actions'){
    if(rest.length)throw Error('Unexpected options');
    for(const row of windowRows(a,b))console.log(JSON.stringify(row));
  }else{
    if(a||arg?.startsWith('-'))throw Error('Expected a frozen NDJSON file');
    const file=arg??'openspec/changes/verification-v1/runs.ndjson';
    const runs=readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
    console.log(JSON.stringify(overview(runs),null,2));
  }
}
