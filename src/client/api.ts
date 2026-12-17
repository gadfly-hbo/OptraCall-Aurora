import { API_ROUTES } from '../shared/contracts.ts';
import type { HealthResponse, WorkspaceResponse } from '../shared/contracts.ts';

export type AuroraClientErrorCode = 'HTTP_ERROR' | 'INVALID_RESPONSE' | 'NETWORK_ERROR' | 'ABORTED' | 'INVALID_CONFIGURATION';

export class AuroraClientError extends Error {
  readonly code: AuroraClientErrorCode;
  readonly status: number | undefined;

  constructor(code: AuroraClientErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'AuroraClientError';
    this.code = code;
    this.status = status;
  }
}

export interface AuroraClientOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

export interface AuroraRequestOptions {
  signal?: AbortSignal;
}

export interface AuroraClient {
  getHealth(options?: AuroraRequestOptions): Promise<HealthResponse>;
  getWorkspace(options?: AuroraRequestOptions): Promise<WorkspaceResponse>;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function healthResponse(value: unknown): value is HealthResponse {
  if (!record(value) || value.contract !== 'aurora.health/1' || value.service !== 'optracall-aurora-local' || value.status !== 'ok') return false;
  if (!record(value.storage) || value.storage.state !== 'ready' || value.storage.schemaVersion !== 34) return false;
  const integrations = value.integrations;
  if (!record(integrations)) return false;
  return record(integrations.pi) && integrations.pi.targetVersion === '1.10.0' && (integrations.pi.state === 'not_connected'||integrations.pi.state==='verified')
    && record(integrations.semantica) && integrations.semantica.targetVersion === '0.7.0' && (integrations.semantica.state === 'not_connected' || integrations.semantica.state === 'verified')
    && record(integrations.cloudKnowledge) && (integrations.cloudKnowledge.state === 'not_configured'||integrations.cloudKnowledge.state === 'configured'||integrations.cloudKnowledge.state === 'identity_verified')
    && record(integrations.externalExecution) && integrations.externalExecution.state === 'not_configured';
}

function workspaceResponse(value: unknown): value is WorkspaceResponse {
  if (!record(value) || value.contract !== 'aurora.workspace/1' || !record(value.workspace)) return false;
  const workspace = value.workspace;
  return nonempty(workspace.id) && nonempty(workspace.name)
    && typeof workspace.createdAt === 'string' && Number.isFinite(Date.parse(workspace.createdAt));
}

function normalizeBaseUrl(value: string | undefined): string {
  if (value === undefined || value === '') return '';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
    return url.href.replace(/\/+$/u, '');
  } catch {
    throw new AuroraClientError('INVALID_CONFIGURATION', 'The local service address is invalid.');
  }
}

function cancelled(): AuroraClientError {
  return new AuroraClientError('ABORTED', 'The local service request was cancelled.');
}

/** Read-only transport. Construction does not perform network requests or create data. */
export function createAuroraClient(options: AuroraClientOptions = {}): AuroraClient {
  const fetchRequest = options.fetch ?? globalThis.fetch;
  if (typeof fetchRequest !== 'function') throw new AuroraClientError('INVALID_CONFIGURATION', 'A fetch implementation is required.');
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  async function read<T>(route: string, validate: (value: unknown) => value is T, request: AuroraRequestOptions = {}): Promise<T> {
    if (request.signal?.aborted) throw cancelled();
    let response: Response;
    try {
      response = await fetchRequest(baseUrl + route, {
        method: 'GET',
        ...(request.signal === undefined ? {} : { signal: request.signal }),
      });
    } catch {
      if (request.signal?.aborted) throw cancelled();
      throw new AuroraClientError('NETWORK_ERROR', 'The local service could not be reached.');
    }
    if (request.signal?.aborted) throw cancelled();
    if (!response.ok) throw new AuroraClientError('HTTP_ERROR', 'The local service rejected the request.', response.status);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      if (request.signal?.aborted) throw cancelled();
      throw new AuroraClientError('INVALID_RESPONSE', 'The local service returned an invalid response.');
    }
    if (request.signal?.aborted) throw cancelled();
    if (!validate(body)) throw new AuroraClientError('INVALID_RESPONSE', 'The local service returned an incompatible response.');
    return body;
  }
  return {
    getHealth: request => read(API_ROUTES.health, healthResponse, request),
    getWorkspace: request => read(API_ROUTES.workspace, workspaceResponse, request),
  };
}
