// Offline validation of the frozen evaluation only. No network or product imports.
// 1.178M tokens x $1.50/M < $1.80. Integer microdollars, rounded up per request.
import assert from 'node:assert/strict';

const hold = 1800000;
export function account(events) {
  const turns = new Map(), rounds = new Map(), pending = new Set();
  let tokens = 0, micro = 0, requests = 0;
  for (const {kind, id, label, round, key, tokens: used, micro: reported} of events) {
    if (kind === 'turn') {
      assert(typeof id === 'string' && id && !turns.has(id) && turns.size < 72);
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
  let previous = snapshots[0];
  assert(Array.isArray(previous));
  for (const snapshot of snapshots.slice(1)) {
    assert(Array.isArray(snapshot));
    assert.deepEqual(snapshot.slice(0, previous.length), previous);
    const delta = snapshot.slice(previous.length);
    assert(delta.length > 0);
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
          if (!text.startsWith('参数错误')) {
            const result = JSON.parse(text);
            assert(result && typeof result === 'object' && !Object.hasOwn(result, 'pending'));
          }
          continue;
        }
        assert(!attempts.includes('accepted'));
        if (text.startsWith('参数错误')) {
          const field = text.match(/^参数错误，未执行。(expectedRevision|nodeId|sources|constraints)\s/u);
          attempts.push(field?.[1] ?? 'invalid');
        } else {
          assert.equal(JSON.parse(text).pending, true);
          attempts.push('accepted');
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
