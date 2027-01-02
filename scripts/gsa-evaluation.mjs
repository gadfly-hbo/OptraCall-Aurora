// Offline validation of the frozen evaluation only. No network or product imports.
// 1.178M tokens x $1.50/M < $1.80. Integer microdollars, rounded up per request.
import assert from 'node:assert/strict';

const hold = 1800000;
export function account(events) {
  return ledger(events, 72);
}

function ledger(events, limit) {
  const turns = new Map(), rounds = new Map(), pending = new Set();
  let tokens = 0, micro = 0, requests = 0;
  for (const {kind, id, label, round, key, tokens: used, micro: reported} of events) {
    if (kind === 'turn') {
      assert(typeof id === 'string' && id && !turns.has(id) && turns.size < limit);
      assert(typeof label === 'string' && label.trim());
      assert.equal(round, (rounds.get(label) ?? 0) + 1);
      rounds.set(label, round);
      turns.set(id, {label, round, count: 0});
    } else if (kind === 'reserve') {
      const turn = turns.get(id);
      assert(turn && turn.label === label && turn.round === round && turn.count < 6);
      assert.equal(key, id + '-' + (turn.count + 1));
      turn.count++;
      requests++;
      pending.add(key);
      micro += hold;
    } else {
      assert(kind === 'settle' && pending.delete(key));
      assert(Number.isSafeInteger(used) && used > 0 && used <= 1178000);
      tokens += used;
      micro += Math.ceil(used * 1.5) - hold;
    }
    assert(micro >= 0 && micro <= 15000000);
    assert.equal(reported, micro);
  }
  return {turns: turns.size, requests, pending: pending.size, tokens, micro};
}

// Explicit untested results count against the denominator. Missing slots are invalid.
function slots(values, length) {
  assert(Array.isArray(values) && values.length === length);
  for (let i = 0; i < length; i++) assert(Object.hasOwn(values, i));
}

export function grade(rows, blind) {
  slots(rows, 7);
  slots(blind, 2);
  for (const group of rows) slots(group, 3);
  const firstByClass = rows.map(group => group.filter(x => x.first === true).length);
  const first = firstByClass.reduce((n, x) => n + x, 0);
  const final = rows.flat().filter(x => x.final === true).length;
  const unseen = blind.filter(x => x === true).length;
  const pass = first >= 19 && firstByClass.every(n => n >= 2) && final === 21 && unseen === 2;
  return {firstByClass, first, final, unseen, pass};
}

// Each request carries the preceding tool transcript. Without call IDs we
// cannot pair a mixed parallel block safely. Leave ambiguous evidence ungraded.
export function replayTurn(snapshots) {
  assert(Array.isArray(snapshots) && snapshots.length > 0 && snapshots.length <= 6);
  const attempts = [];
  let previous = [];
  for (const [step, snapshot] of snapshots.entries()) {
    assert(Array.isArray(snapshot));
    assert.deepEqual(snapshot.slice(0, previous.length), previous);
    const delta = snapshot.slice(previous.length);
    if (step) assert(delta.length > 0);
    previous = snapshot;
    let i = 0;
    while (i < delta.length) {
      const start = i;
      while (delta[i]?.name) {
        assert(typeof delta[i].args === 'string' && !Object.hasOwn(delta[i], 'output'));
        i++;
      }
      const size = i - start;
      assert(size > 0);
      const search = delta[start].name === 'aurora_search_sources';
      assert(search || (size === 1 && delta[start].name === 'aurora_propose_gsa_patch'));
      for (let j = 0; j < size; j++) {
        assert.equal(delta[start + j].name, delta[start].name);
        const receipt = delta[i++];
        assert(typeof receipt?.output === 'string' && !Object.hasOwn(receipt, 'name'));
        const text = receipt.output;
        if (search) {
          checkSearch(text);
          continue;
        }
        const result = proposalResult(text);
        // The first request can include several previously completed turns.
        if (step) {
          assert(!attempts.includes('accepted'));
          attempts.push(result);
        }
      }
    }
  }
  return attempts;
}

// Candidate groups only, in the same frozen seven-class order. Never infer
// an unobserved score. This decision does not authorize spending.
export function nextStage(groups) {
  assert(Array.isArray(groups) && groups.length >= 1 && groups.length <= 3);
  const misses = Array(7).fill(0);
  let failed = false;
  for (const group of groups) {
    slots(group, 7);
    for (const [index, score] of group.entries()) {
      assert(typeof score.first === 'boolean' && typeof score.final === 'boolean');
      if (!score.first) misses[index]++;
      if (!score.final) failed = true;
    }
  }
  if (failed || misses.some(n => n > 1) || misses.reduce((a,b) => a + b, 0) > 2) return 'stop';
  return groups.length === 3 ? 'blind' : 'continue';
}

const searchError = '参数错误，未执行。查询须为文本，起点为非负整数字符串。';
const count = n => Number.isSafeInteger(n) && n >= 0;
function checkSearch(text) {
  if (text === searchError) return;
  const x = JSON.parse(text);
  assert(count(x.total) && !Object.hasOwn(x, 'pending'));
  if (Array.isArray(x.items)) {
    assert(x.items.length <= x.total);
    if (x.start === undefined) {
      assert(x.total === 0 && typeof x.notice === 'string' && x.notice.length > 0);
    } else {
      assert(x.scope === 'authorized' && count(x.start) && count(x.textHits));
      assert(typeof x.complete === 'boolean' && (x.nextOffset === null || count(x.nextOffset)));
    }
  } else {
    assert(typeof x.key === 'string' && x.key && typeof x.text === 'string');
    assert(typeof x.title === 'string' && typeof x.level === 'string' && typeof x.complete === 'boolean');
    assert(count(x.start) && count(x.endExclusive) && x.endExclusive <= x.total);
    assert(x.text.length === Math.max(0, x.endExclusive - x.start));
    assert(x.nextOffset === null || count(x.nextOffset));
  }
}

function proposalResult(text) {
  if (text === '依据或许可已变化。停用旧依据，只能在当前许可内重新核实。') return 'revisionConflict';
  if (text.startsWith('参数错误')) {
    const failure = text.match(/^参数错误，未执行。(expectedRevision|nodeId|sources|constraints|nodeIdEmpty|patchJSON|sourcesJSON|patchShape|dates|existingSingle|pendingCase|existingTree|outlineShape|actionFields|dependency|batch|linkedGoal|addShape|matches) .+。$/u);
    if (failure) return failure[1];
    assert(/^参数错误，未执行。先核对 patch 与 sources .+。$/u.test(text));
    return 'invalid';
  }
  const x = JSON.parse(text);
  assert.deepEqual(Object.keys(x).sort(), ['changed','newNodes','pending','requiresOwner']);
  assert(x.pending === true && count(x.newNodes));
  assert(Array.isArray(x.changed) && x.changed.every(key => typeof key === 'string'));
  assert(Array.isArray(x.requiresOwner) && x.requiresOwner.every(pair =>
    Array.isArray(pair) && pair.length === 2 && pair.every(value => typeof value === 'string')));
  return 'accepted';
}

// R1. Keep the historical accounting entry point unchanged. Only an explicit
// M5 verdict can separate the extra turn from the 72 scored turns. Group
// quality gates remain independent of this offline accounting check.
const journeyLengths = {
  single: 1, source: 2, manual: 3, reuse: 2, recall: 5, new: 2, rework: 2
};
const journeys = Object.keys(journeyLengths);
const order = [
  'M5',
  ...journeys.flatMap((name, i) => (i % 2 ? ['C1', 'base'] : ['base', 'C1']).map(g => g + '-' + name)),
  ...['C2', 'C3'].flatMap(g => journeys.map(name => g + '-' + name)),
  'blind-A', 'blind-B'
];

export function accountV3(events) {
  const charges = [], held = new Set();
  let current, group = -1, decision, tokens = 0, requests = 0;
  for (const event of events) {
    const {kind, id, label, round, key} = event;
    if (kind === 'm5') {
      assert(group === 0 && decision === undefined && current.id === id);
      assert(typeof event.pass === 'boolean' && requests > 0 && held.size === 0);
      assert.equal(event.micro, charges.at(-1).micro);
      decision = event.pass;
      continue;
    }
    if (kind === 'turn') {
      if (current) assert(decision === true && requests > 0 && held.size === 0);
      // A failed journey may omit later questions but cannot be reopened.
      if (current?.label !== label) group++;
      assert(group >= 0 && group < order.length && order[group] === label);
      const max = group === 0 ? 1 : label.startsWith('blind-') ? 2 : journeyLengths[label.split('-')[1]];
      assert(round <= max);
      current = event;
      tokens = requests = 0;
    } else if (kind === 'reserve') {
      assert(current && current.id === id && (group !== 0 || decision === undefined));
      held.add(key);
      requests++;
    } else {
      assert(kind === 'settle' && held.delete(key));
      tokens += event.tokens;
      assert(tokens <= 300000);
    }
    charges.push(event);
  }
  const sum = ledger(charges, 73);
  const m5 = current ? 1 : 0;
  return {...sum, m5, main: sum.turns - m5};
}

// Evidence consistency only. The independent reader still has to judge
// authorization, content, dates relative to the run, and required dependencies.
export function checkReadback({nodes,receipt,items,duties}) {
  assert.equal(receipt.state,'committed');
  assert.equal(receipt.newCase,true);
  const index=(rows,n)=>{
    slots(rows,n);
    const result=new Map(rows.map(x=>[x.nodeId,x]));
    assert.equal(result.size,n);
    return result;
  };
  const plan=index(nodes,7),bindings=index(receipt.bindings,7),actual=index(items,7);
  const assignments=index(duties,4),schedule=index(receipt.intents,2);
  assert.equal(new Set(receipt.bindings.map(b=>b.id)).size,7);
  assert.deepEqual(nodes.map(n=>n.kind).sort(),['action','action','action','action','goal','strategy','strategy']);
  for(const [key,n] of plan){
    const b=bindings.get(key),a=actual.get(key);
    assert(key&&b?.id&&a?.current);
    for(const k of ['id','kind','effect'])assert.equal(b[k],a[k]);
    assert.equal(b.kind,n.kind);
    assert.equal(b.effect,'new');
    if(n.kind!=='action')continue;
    const d=assignments.get(key),i=schedule.get(key);
    assert(d&&d.object===b.id&&d.brief.current===''&&d.brief.draft.trim());
    assert(n.mode==='self'||n.mode==='handoff');
    assert.deepEqual(a.dependencies,n.dependencies);
    for(const k of ['day','due','mode','recipient'])assert.equal(a[k],n[k]??'');
    assert.equal(a.current.due,n.due);
    assert.equal(d.duty.mode,n.mode);
    assert.equal(d.duty.recipient,n.recipient??'');
    if(n.day)assert(i&&i.taskId===b.id&&i.day===n.day&&i.action===(n.mode==='self'?'self':'prepare'));
    else assert.equal(i,undefined);
  }
  for(const key of schedule.keys())assert(assignments.has(key));
  return true;
}
