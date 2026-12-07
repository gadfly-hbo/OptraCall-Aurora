export type ContentErrorCode='CONTENT_TOO_LARGE'|'CONTENT_MISMATCH'|'CONTENT_MISSING'|'CONTENT_CHANGED'|'CONTENT_NOT_READY'|'UNSAFE_CONTENT_STORAGE'|'ABORTED'|'INVALID_CONTENT';
export class ContentError extends Error {readonly code:ContentErrorCode;constructor(code:ContentErrorCode){super(`Aurora content: ${code}`);this.name='ContentError';this.code=code;}}
export function checkContentSignal(signal?:AbortSignal){if(signal?.aborted)throw new ContentError('ABORTED');}
