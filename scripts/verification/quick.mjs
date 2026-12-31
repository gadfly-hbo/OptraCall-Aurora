import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';

// Local feedback only. Installation and registry audit are separate CI gates.
const tests=readdirSync('tests/engineering').filter(name=>/^verification-.*\.test\.mjs$/.test(name)).sort();
if (!tests.length) throw Error('No verification tests found');
for (const [command,...args] of [
  ['npm','run','typecheck'],
  ['npm','run','check:boundaries'],
  ['python3','scripts/check-v010-coverage.py','--self-test'],
  [process.execPath,'--test',...tests.map(name=>'tests/engineering/'+name)],
]) {
  console.log('+',command,...args);
  try {
    execFileSync(command,args,{stdio:'inherit'});
  } catch (error) {
    console.error('Quick check failed:',command,args[0],error.signal??error.code??error.status);
    process.exit(error.status || 1);
  }
}
