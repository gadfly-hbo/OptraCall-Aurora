// Advice only. No process in this module executes code from the inspected trees.
import {spawnSync} from 'node:child_process';
import {posix} from 'node:path';
import {parse} from '@babel/parser';

const outside=['independent review','applicable UI and screenshot confirmation','devices','release','product acceptance'];
const full=['high audit','Node 25 + 26 check','Semantica','production browser A + B','integrity gate'];
const docs=['UTF-8','format','scope and consistency review','local links','consumer review'];
const levels=['R0','R1','R2','R3'];
const decode=bytes=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
function repository(cwd){
  return (args,allowMissing=false)=>{
    const r=spawnSync('git',['--no-replace-objects',...args],{cwd,maxBuffer:16*1024*1024});
    if(allowMissing && r.status===1 && !r.stderr.length)return '';
    if(r.status!==0||r.stderr.length)throw Error('incomplete Git evidence');
    return decode(r.stdout);
  };
}

function diff(git,base,ref){
  const fields=git(['diff','--raw','-z','--no-abbrev','-M','--no-ext-diff','--no-textconv',
    '--ignore-submodules=none',base,ref,'--']).split('\0');
  const rows=[];
  for(let i=0;i<fields.length-1;){
    const [,mode,,oid,code]=fields[i++].slice(1).split(' ');
    const status=code[0],old=status==='R'||status==='C'?fields[i++]:undefined;
    const path=fields[i++];
    if(!path)throw Error('invalid Git path');
    rows.push({status,old,path,mode,oid,ref});
  }
  return rows;
}

// Test additions are not product inputs. Recognize only literal examples for a
// reviewed view helper. Unrecognized syntax or a different module stays full.
function localExample(text){
  const {body}=parse(text,{sourceType:'module',plugins:['typescript']}).program;
  const imports=body.filter(n=>n.type==='ImportDeclaration');
  const names=new Map([['node:test','test'],['node:assert/strict','assert'],
    ['../../src/client/decision-map-view.ts','decisionTitle']]);
  if(imports.length!==names.size)return false;
  for(const n of imports){
    const name=names.get(n.source.value),s=n.specifiers[0];
    if(!name||n.specifiers.length!==1||s.local.name!==name||n.importKind==='type'||s.importKind==='type'||
      (name==='assert'?s.type!=='ImportDefaultSpecifier':s.imported?.name!==name))return false;
    names.delete(n.source.value);
  }
  const tests=body.filter(n=>n.type!=='ImportDeclaration');
  return tests.length>0&&tests.every(n=>{
    const call=n.expression;
    if(call?.type!=='CallExpression'||call.callee.name!=='test'||call.arguments.length!==2)return false;
    const [label,fn]=call.arguments;
    if(label.type!=='StringLiteral'||fn.type!=='ArrowFunctionExpression'||fn.params.length)return false;
    const a=fn.body,m=a.callee;
    if(a.type!=='CallExpression'||m.type!=='MemberExpression'||m.computed||
      m.object.name!=='assert'||m.property.name!=='equal'||a.arguments.length!==2)return false;
    const [value,expected]=a.arguments;
    return value.type==='CallExpression'&&value.callee.name==='decisionTitle'&&value.arguments.length===1&&
      value.arguments[0].type==='StringLiteral'&&expected.type==='StringLiteral';
  });
}

function consumers(git,ref,word){
  return git(['grep','--no-textconv','-ilzF','-e',word,ref,'--',
    '.github','AGENTS*','package*.json','scripts','src','contracts','tests','docs','receiver','provenance',
    ...['js','mjs','cjs','ts','tsx','jsx','py','sh','html','yaml','yml','json'].map(ext=>'openspec/*.'+ext)],true)
    .split('\0').filter(Boolean).map(p=>p.slice(ref.length+1));
}

function record(git,row,text){
  if(!/^# \S/.test(text)||!text.endsWith('\n')||/[\u0000-\u0008\r]|[ \t]$|\{\{|<script|^---$|^```|冻结|frozen|界面规格|UI\s*(contract|baseline|spec|规格)|系统提示词|正式规范/im.test(text))return false;
  // Unresolved reference-style links and malformed destinations need full review.
  if(/\]\[|^\s*\[[^\]]+\]:|\]\(/m.test(text.replace(/\]\([^\s()]+\)/g,'')))return false;
  for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)){
    if(link.startsWith('https://')){new URL(link);continue;}
    if(link.includes('\\')||link.includes('?')||link.split('#').length>2)return false;
    const [file,anchor]=link.split('#');
    const path=posix.join(posix.dirname(row.path),decodeURIComponent(file));
    if(!file||path.startsWith('../')||file.startsWith('/')||file.includes(':'))return false;
    const entry=git(['--literal-pathspecs','ls-tree','-z',row.ref,'--',path]);
    if(!/^100(644|755) blob /.test(entry))return false;
    if(anchor&&(!/^L[1-9]\d*$/.test(anchor)||
      (git(['cat-file','blob',row.ref+':'+path]).match(/[^\n]*\n|[^\n]+$/g)?.length??0)<Number(anchor.slice(1))))return false;
  }
  return true;
}

function classify(git,base,row){
  const {path,status,mode,ref,oid}=row;
  if(!['A','M'].includes(status)||mode!=='100644')return [3,'removal, move or special mode'];
  if(/^(scripts\/verification\/|tests\/engineering\/verification-|\.github\/)/.test(path))return [3,'selector or CI'];
  if(/^(scripts\/|package[-.]|versions\.json|contracts\/|src\/(server|shared|workbuddy)\/)/.test(path))
    return [3,'build, distribution, SDK, shared contract or Host'];
  if(/^src\/client\/[a-z0-9-]+\.css$/.test(path)&&
    !/@import|(?:url|image(?:-set)?|src)\s*\(|:\/\/|\\/i.test(git(['cat-file','blob',oid]))&&
    !/auth|security|link|policy|agent|access|storage|account|permission|secret|credential|token|dispatch|mail|settings|api|backup|restore/.test(path))
    return [2,'browser runtime and UI review'];
  if(status!=='A')return [3,'existing input, ownership or impact unproven'];
  const doc=path.match(/^openspec\/changes\/([a-z0-9-]+)\/([a-z0-9-]+)\.md$/);
  const unit=path.match(/^tests\/client\/([a-z0-9-]+\.test\.ts)$/);
  if(!doc&&!unit)return [3,'unmapped input or protected rule'];
  const key=(doc??unit)[1];
  if(doc&&(/agent|skill|prompt|template|demo|design|baseline|contract|freeze|frozen|policy|config|(^|\/)ui([-/]|$)/i.test(key+'/'+doc[2])||
    git(['ls-tree',base,'--','openspec/changes/'+key])))return [3,'sensitive or existing specification'];
  for(const tree of [base,ref]){
    const hits=consumers(git,tree,key).filter(p=>p!==path);
    if(hits.length)return [3,'referenced by '+hits.join(', ')];
  }
  const text=git(['cat-file','blob',oid]);
  if(doc&&record(git,row,text))return [0,'new change record, checked local links, no mapped program or policy consumer'];
  if(unit&&localExample(text)&&git(['ls-tree',base,'--','src/client/decision-map-view.ts']).startsWith('100644 blob ')&&
    JSON.parse(git(['cat-file','blob',ref+':package.json'])).scripts.test.includes('tests/client/*.test.ts'))
    return [1,'npm test → isolated client test → decisionTitle, static string examples only'];
  return [3,'format, dependencies or scope unproven'];
}

export function plan({cwd=process.cwd(),base,tested,head,full:force=false}){
  const read=repository(cwd);
  const cache=new Map();
  const git=(args,optional)=>{
    const key=JSON.stringify(args);
    if(args[0]!=='grep')return read(args,optional);
    if(!cache.has(key))cache.set(key,read(args,optional));
    return cache.get(key);
  };
  const changes=[],reasons=[];
  let level=0;
  try{
    for(const id of head===undefined?[base,tested]:[base,head,tested]){
      if(!/^[a-f0-9]{40}$/.test(id)||git(['cat-file','-t',id]).trim()!=='commit')throw Error();
    }
    if(head!==undefined&&git(['show','-s','--format=%P',tested]).trim()!==base+' '+head)throw Error();
    const seen=new Set();
    let integrated;
    for(const ref of new Set([tested,head??tested])){
      const rows=diff(git,base,ref);
      if(integrated!==undefined&&integrated!==JSON.stringify(rows.map(({ref,...row})=>row)))
        reasons.push('head and integrated changes differ');
      else integrated=JSON.stringify(rows.map(({ref,...row})=>row));
      if(!rows.length)reasons.push('empty comparison');
      for(const row of rows){
        const {ref:source,oid,...change}=row;
        const id=JSON.stringify([change,oid]);
        if(seen.has(id))continue;
        seen.add(id);
        let result;
        try{result=classify(git,base,row)}catch{result=[3,'unreadable input or unresolved consumer']}
        const [rank,reason]=result;
        changes.push({...change,source,risk:levels[rank],reason});
        level=Math.max(level,rank);
      }
    }
  }catch{reasons.push('incomplete comparison or mismatched identity')}
  if(force)reasons.push('requested full');
  if(reasons.length||!changes.length)level=3;
  const proposed=level===0?docs:level===1?[...docs,'quick',...changes.filter(c=>c.risk==='R1').map(c=>c.path)]:
    [...full,level===3?'risk-specific checks and owner review':'affected UI and runtime review'];
  return {base,head,tested,risk:levels[level],reasons,changes,proposed,
    proposedOmissions:level<2?full:[],execution:'full',required:full,reduction:false,outside};
}

if(import.meta.main){
  const [arg,ref,option]=process.argv.slice(2);
  const env=process.env,pr=env.GITHUB_EVENT_NAME==='pull_request';
  const input=arg==='--observe'?{base:env.PLAN_BASE,tested:env.GITHUB_SHA,...pr?{head:env.PLAN_HEAD??''}:{}}:
    {base:arg,tested:ref,full:option!==undefined};
  const result=plan(input);
  console.log(JSON.stringify(result));
  if(env.GITHUB_STEP_SUMMARY&&arg==='--observe'){
    const {appendFileSync}=await import('node:fs');
    appendFileSync(env.GITHUB_STEP_SUMMARY,'Risk observation · '+result.risk+' · '+result.changes.length+' differences · full CI · no reductions\n');
  }
}
