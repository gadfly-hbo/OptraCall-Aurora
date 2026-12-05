import { spawn } from 'node:child_process';
import { join } from 'node:path';

// Isolate and identify the installation process group. Callers keep their lock
// on every rejected outcome; rejecting cannot prove that descendants stopped.
export function runSetup(repo, onSpawn, timeout = 600_000) {
  return new Promise((resolve, reject) => {
    const child = spawn('/bin/bash', [join(repo, 'scripts/codex-setup.sh')], {cwd:repo, detached:true, stdio:'inherit'});
    let timer;
    let settled = false;
    const fail = message => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.unref();
      reject(new Error(message));
    };
    child.once('error', () => fail('Setup could not start. Operation lock retained; inspect its owner.'));
    child.once('exit', (code, signal) => {
      if (settled) return;
      if (code !== 0) {fail(`Setup failed (${signal ?? code}); descendants may still exist. Operation lock retained.`);return;}
      // Even a zero exit does not prove child resources have finished.
      try {process.kill(-child.pid, 0);} catch (error) {
        if (error.code === 'ESRCH') {settled=true;clearTimeout(timer);resolve();return;}
      }
      fail('Setup exited but its process group may still exist. Operation lock retained.');
    });
    timer = setTimeout(() => {
      // Only signal this spawned setup shell. Never assume its children ended.
      child.kill('SIGTERM');
      fail('Setup timed out; its descendants may still run. Operation lock retained.');
    }, timeout);
    try {if(child.pid) onSpawn(child.pid);} catch {
      child.kill('SIGTERM');
      fail('Setup identity could not be recorded. Operation lock retained.');
    }
  });
}
