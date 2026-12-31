import {homedir} from 'node:os';
import { readFileSync, mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { dedicatedOpenAIFile } from './host-credential.ts';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.ts';
import { startLocalHost } from './local-host.ts';
import {sha256} from './build-identity.ts';
import {verifyStandalone} from './standalone-build.ts';
declare const __AURORA_BUILD_SEAL__:string;

type LaunchProfile = 'standard' | 'product' | 'model-trial';

function launchOptions(profile: LaunchProfile): Parameters<typeof startLocalHost>[0] {
  if (profile === 'standard') return loadConfig();
  if (profile === 'model-trial') {
    return {
      dataDir: mkdtempSync(join(realpathSync(tmpdir()), 'aurora-model-trial-')),
      host: '127.0.0.1', port: 0,
      modelEnvironment: { AURORA_OPENAI_CREDENTIAL_FILE: dedicatedOpenAIFile() },
      cloudEnvironment: {},
    };
  }
  const config=loadConfig();
  const environment = {
    ...process.env,
    AURORA_OPENAI_CREDENTIAL_FILE: process.env.AURORA_OPENAI_CREDENTIAL_FILE ?? dedicatedOpenAIFile(),
  };
  return { ...config, modelEnvironment: environment, cloudEnvironment: environment };
}

export async function runLocalHost(profile: LaunchProfile = 'standard') {
  let running;
  if(typeof __AURORA_BUILD_SEAL__==='string'){
    const dist=fileURLToPath(new URL('../',import.meta.url));
    const path=join(dist,'build.json'),raw=readFileSync(path),meta=JSON.parse(raw.toString());
    verifyStandalone(dist,meta,__AURORA_BUILD_SEAL__);
    const manifest=sha256(raw);
    running={identity:meta.identity,manifest,changed(){
      const next=readFileSync(path);
      if(sha256(next)===manifest)return false;
      const replacement=JSON.parse(next.toString());
      verifyStandalone(dist,replacement);
      return replacement.identity.buildId!==meta.identity.buildId;
    }};
  }
  const options=launchOptions(profile);
  if(running)options.running=running;
  if(profile!=='model-trial'&&(profile==='product'||!process.env.AURORA_DATA_DIR||process.env.AURORA_LINK_DIR)){
    options.linkDir=process.env.AURORA_LINK_DIR||join(homedir(),'.aurora-link');
  }
  if(profile!=='model-trial'&&(profile==='product'||!process.env.AURORA_DATA_DIR||process.env.AURORA_BUSINESS_HOME)){
    options.businessHome=realpathSync(process.env.AURORA_BUSINESS_HOME||homedir());
  }
  const host = await startLocalHost(options);
  let stopping = false;
  const stop = (): void => {
    if (stopping) return;
    stopping = true;
    void host.close().then(() => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      process.stdout.write(`${JSON.stringify({ event: 'stopped' })}\n`);
    }).catch(() => {
      process.stderr.write(`${JSON.stringify({ event: 'error', code: 'HOST_STOP_FAILED', message: 'Aurora local host could not close normally.' })}\n`);
      process.exitCode = 1;
    });
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.stdout.write(`${JSON.stringify({ event: 'listening', origin: host.origin })}\n`);
  return {beginUpdate:host.beginUpdate,recheckAfterUpdate:host.recheckAfterUpdate,async finishUpdate(){
    if(stopping)throw Error('Already stopping.');
    stop();
    await host.close();
  }};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const start = async () => {
    if (!args.length) return runLocalHost();
    if (args.length === 1 && args[0] === '--model-trial') return runLocalHost('model-trial');
    throw new Error('Unsupported launch arguments.');
  };
  void start().catch(() => {
    process.stderr.write(`${JSON.stringify({ event: 'error', code: 'HOST_START_FAILED', message: 'Aurora local host could not start. Check configuration, storage, and port availability.' })}\n`);
    process.exitCode = 1;
  });
}
