import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

export interface LocalConfig {
  dataDir: string;
  port: number;
  host: '127.0.0.1';
}

export function validateDataDirectory(value: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0') || !isAbsolute(value)) {
    throw new Error('AURORA_DATA_DIR must be an absolute directory path.');
  }
  return resolve(value);
}

export function validatePort(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 65535) {
    throw new Error('AURORA_PORT must be an integer from 0 through 65535.');
  }
  return value;
}

export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  userHome: string = homedir(),
): LocalConfig {
  let dataDir: string;
  if (environment.AURORA_DATA_DIR !== undefined) {
    dataDir = validateDataDirectory(environment.AURORA_DATA_DIR);
  } else if (platform === 'darwin') {
    dataDir = validateDataDirectory(join(userHome, 'Library', 'Application Support', 'OptraCall-Aurora'));
  } else if (platform === 'linux') {
    const xdgRoot = environment.XDG_DATA_HOME;
    dataDir = validateDataDirectory(xdgRoot
      ? join(validateDataDirectory(xdgRoot), 'OptraCall-Aurora')
      : join(userHome, '.local', 'share', 'OptraCall-Aurora'));
  } else {
    throw new Error('This Aurora host currently supports Linux and macOS.');
  }

  const configuredPort = environment.AURORA_PORT;
  if (configuredPort !== undefined && !/^(0|[1-9]\d{0,4})$/.test(configuredPort)) {
    throw new Error('AURORA_PORT must be an integer from 0 through 65535.');
  }
  if (environment.AURORA_HOST !== undefined && environment.AURORA_HOST !== '127.0.0.1') {
    throw new Error('Aurora local host must bind to 127.0.0.1.');
  }
  return { dataDir, port: validatePort(configuredPort === undefined ? 4319 : Number(configuredPort)), host: '127.0.0.1' };
}
