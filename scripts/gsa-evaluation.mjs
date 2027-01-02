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
