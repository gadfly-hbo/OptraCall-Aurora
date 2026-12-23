export class CollaborationError extends Error {
 readonly code:'OUTBOUND_BLOCKED'|'MATERIAL_UNAVAILABLE'|'REQUIREMENTS_CONFIRMATION'|'ACTIVE_EXECUTOR'|'INVALID_REFERENCE'|'HANDOFF_CONFLICT'|'MAIL_IN_FLIGHT';
 constructor(code:CollaborationError['code']){super(code);this.code=code;}
}
