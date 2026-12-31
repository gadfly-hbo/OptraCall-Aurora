/** Actual bootstrap read contracts; business command contracts follow their domain slices. */
export const API_ROUTES = { health: '/api/health', workspace: '/api/workspace' } as const;

export interface WorkspaceInfo {
  id: string;
  name: string;
  createdAt: string;
}

export interface HealthResponse {
  contract: 'aurora.health/1';
  service: 'optracall-aurora-local';
  status: 'ok';
  runtime?: { commit: string; version?:string };
  storage: { state: 'ready'; schemaVersion: 36 };
  integrations: {
    pi: { targetVersion: '1.10.0'; state: 'not_connected'|'verified' };
    semantica: { targetVersion: '0.7.0'; state: 'not_connected' | 'verified' };
    cloudKnowledge: { state: 'not_configured'|'configured'|'identity_verified' };
    externalExecution: { state: 'not_configured' };
  };
}

export interface WorkspaceResponse {
  contract: 'aurora.workspace/1';
  workspace: WorkspaceInfo;
}

export type ApiErrorCode = 'INVALID_HOST' | 'INVALID_ORIGIN' | 'METHOD_NOT_ALLOWED' | 'NOT_FOUND' | 'INTERNAL_ERROR';

export interface ApiErrorResponse {
  contract: 'aurora.error/1';
  error: { code: ApiErrorCode; message: string };
}
