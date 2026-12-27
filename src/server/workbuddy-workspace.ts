import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { originalWorkspaceId,validateDatabase } from './core-storage.ts';
import { pendingDeviceJob } from './device-eligibility.ts';
import { SCHEMA_VERSION } from './root-schema.ts';
import { generation, regular } from './workspace-generation.ts';

const present = (path: string) => lstatSync(path, {throwIfNoEntry:false});
const busy = () => new Error('空间正在使用或需核对后台任务，请返回原入口，释放后重试。');
const unsafe = () => new Error('无法确认空间身份或兼容版本，请返回原入口核对。');

// A child root would have an independent lease and could prevent its parent
// from reopening. Check before any recursive mkdir, also at handover time.
export function checkWorkspaceLocation(path: string) {
  const root = resolve(path);
  if (root.split('/').some(part=>/^restored-[a-f0-9-]{36}$/i.test(part))) throw unsafe();
  for (let dir = dirname(root); dir !== dirname(dir); dir = dirname(dir)) {
    if (['host-lease.sqlite','aurora.sqlite','workbuddy-workspace','aurora-active']
      .some(name=>present(join(dir,name)))) throw Error('不能在已有工作空间内另建或接入空间。');
  }
}

function privateDirectory(dir: string, uid: number) {
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== uid || (stat.mode & 0o077) || realpathSync(dir) !== dir) throw unsafe();
}

// S1 is the first paired release. An older database still needs Core validation.
export function earlierBuddySchema(version:unknown,target:number){
  return typeof version==='number' && Number.isSafeInteger(version) && version>=36 && version<target;
}

function check(root: string, uid: number) {
  if (present(join(root,'launcher','operation.lock'))) throw busy();
  const {dir,token} = generation(root);
  if (token && (regular(join(root,'aurora-active')).uid !== uid || present(join(dir,'host-lease.sqlite')))) throw unsafe();
  const id = originalWorkspaceId(root);
  const marker = join(root,'workbuddy-workspace');
  if (present(marker)) {
    const stat = regular(marker);
    if (stat.uid !== uid || stat.size !== 36 || readFileSync(marker,'utf8') !== id) throw unsafe();
  }
  for (const base of new Set([root,dir])) {
    privateDirectory(base,uid);
    if (base !== root && originalWorkspaceId(base) !== id) throw unsafe();
    // The legacy mail ledger may contain credentials along with execution state.
    // Without a separate safe occupancy signal, leave it entirely with its Host.
    if (present(join(base,'agent-mail-devices')) || present(join(base,'agent-mail-runner','active'))) throw busy();
  }
  if (pendingDeviceJob(root,dir,id)) throw busy();
  const file = join(dir,'aurora.sqlite');
  const db = new DatabaseSync(file,{readOnly:true});
  try {
    const schema=db.prepare('PRAGMA user_version').get()?.user_version;
    if (schema!==SCHEMA_VERSION) {
      if (schema!==35 && !earlierBuddySchema(schema,SCHEMA_VERSION)) throw unsafe();
      if (validateDatabase(db).workspace.id!==id) throw unsafe();
    }
  } finally { db.close(); }
  // Reject a replaced file even if it is a copy with the same logical workspace ID.
  const {dev,ino} = regular(file);
  return {id,token,dev,ino,uid};
}

// Only a trusted local chooser can supply a canonical path. Never create a lost root,
// migrate an older workspace, recover a journal or retain the lock during a prompt.
export function inspectWorkBuddySpace(root: string) {
  const {uid} = userInfo();
  if (uid < 0) throw unsafe();
  checkWorkspaceLocation(root);
  privateDirectory(root,uid);
  const path = join(root,'host-lease.sqlite');
  const stat = regular(path);
  if (stat.uid !== uid || stat.size !== 0 || present(path+'-wal') || present(path+'-shm')) throw unsafe();
  if (present(path+'-journal')) throw busy();
  const lease = new DatabaseSync(path);
  try {
    try { lease.exec('BEGIN IMMEDIATE'); } catch { throw busy(); }
    const identity = check(root,uid);
    return {identity,lease};
  } catch (error) {
    lease.close();
    throw error;
  }
}
