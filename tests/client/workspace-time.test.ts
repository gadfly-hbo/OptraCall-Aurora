import test from 'node:test';import assert from 'node:assert/strict';import {formatWorkspaceTime} from '../../src/client/workspace-time.ts';
test('WH DM19 visible dates include year and actual offset across calendar boundary and non-hour zones, without inventing an unknown time',()=>{
 const at='2026-01-01T00:30:00.000Z';
 // ICU may place the offset before or after the clock on different platforms.
 for(const [zone,date,clock,offset] of [
  ['UTC',/2026\/01\/01/u,/00:30/u,/GMT(?:\+0)?(?:\s|$)/u],
  ['America/Los_Angeles',/2025\/12\/31/u,/16:30/u,/GMT-8(?:\s|$)/u],
  ['Asia/Kathmandu',/2026\/01\/01/u,/06:15/u,/GMT\+5:45(?:\s|$)/u],
 ] as const){const actual=formatWorkspaceTime(at,zone);assert.match(actual,date);assert.match(actual,clock);assert.match(actual,offset);}
 assert.equal(formatWorkspaceTime('unknown'),'时间待核对');
});
