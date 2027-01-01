import { resolve } from 'node:path';

/** Everything the server reads from its environment (design.md, section 3). No default holds a secret. */
export interface ServerConfig {
  database: 'memory' | 'postgres' | 'mongo';
  postgresUrl?: string;
  mongoUrl?: string;
  port: number;
  host: string;
  /** True only when `PF_ALLOW_NETWORK` is set on purpose (D-14). */
  allowNetwork: boolean;
  /** Host names besides the loopback names and `host` that a request may use. */
  allowedHosts: string[];
  /** Answers per client in one window (NF-SEC-04). */
  rateLimit: { max: number; windowMs: number };
  /** Folder of the built web files, read into memory at start. */
  webDir: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function isLoopback(host: string): boolean {
  return LOOPBACK.has(host.toLowerCase());
}

export function defaultConfig(): ServerConfig {
  return {
    database: 'memory',
    port: 3000,
    host: '127.0.0.1',
    allowNetwork: false,
    allowedHosts: [],
    rateLimit: { max: 60, windowMs: 60_000 },
    webDir: resolve(import.meta.dirname, '../../web/dist'),
  };
}

type Env = Record<string, string | undefined>;

function parsePort(text: string): number {
  if (!/^\d{1,5}$/.test(text) || Number(text) > 65535) throw new ConfigError('PF_PORT must be a whole number from 0 to 65535.');
  return Number(text);
}

/** Reads the settings. Refuses a network address unless the network setting is on (D-14). */
export function loadConfig(env: Env): ServerConfig {
  const config = defaultConfig();
  const database = env['PF_DATABASE'];
  if (database !== undefined && database !== '') {
    if (database !== 'memory' && database !== 'postgres' && database !== 'mongo') throw new ConfigError('PF_DATABASE must be memory, postgres or mongo.');
    config.database = database;
  }
  const postgresUrl = env['PF_POSTGRES_URL'];
  const mongoUrl = env['PF_MONGO_URL'];
  if (postgresUrl) config.postgresUrl = postgresUrl;
  if (mongoUrl) config.mongoUrl = mongoUrl;
  if (config.database === 'postgres' && !config.postgresUrl) throw new ConfigError('PF_DATABASE is postgres, so PF_POSTGRES_URL must be set.');
  if (config.database === 'mongo' && !config.mongoUrl) throw new ConfigError('PF_DATABASE is mongo, so PF_MONGO_URL must be set.');
  if (env['PF_PORT']) config.port = parsePort(env['PF_PORT']);
  if (env['PF_HOST']) config.host = env['PF_HOST'];
  const allow = env['PF_ALLOW_NETWORK'];
  config.allowNetwork = allow === '1' || allow === 'yes';
  if (env['PF_ALLOWED_HOSTS']) {
    config.allowedHosts = env['PF_ALLOWED_HOSTS']
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter((h) => h !== '');
  }
  if (env['PF_WEB_DIR']) config.webDir = resolve(env['PF_WEB_DIR']);
  if (!isLoopback(config.host) && !config.allowNetwork) {
    throw new ConfigError(`PF_HOST is ${config.host}, which is not this computer only. Set PF_ALLOW_NETWORK=1 if that is meant.`);
  }
  return config;
}

/** The line printed at start when the server is open to a network. Undefined on loopback. */
export function networkWarning(config: ServerConfig): string | undefined {
  if (isLoopback(config.host)) return undefined;
  return `WARNING: listening on ${config.host}:${config.port}. There is no login, so anyone who can reach this address can read and delete every form and answer.`;
}
