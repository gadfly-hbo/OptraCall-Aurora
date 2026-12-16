export interface LocalValues {
  assistant: string;
  recipient: string;
  channel: 'manual' | 'copy' | 'directed' | 'open';
}
export interface LocalSettings extends LocalValues {
  contract: 'aurora.local-settings/1';
  workspaceId: string;
  actorId: string;
  revision: number;
  savedAt: string | null;
}
export interface SaveSettings extends LocalValues {
  workspaceId: string;
  actorId: string;
  expectedRevision: number;
  operationId: string;
}
export interface SettingsReceipt extends LocalSettings {
  operationId: string;
}
export function validValues(x: Partial<Record<keyof LocalValues,unknown>>): x is LocalValues {
  const line = (s:unknown,max:number) => typeof s==='string' && s.length<=max && !/[\u0000-\u001f\u007f]/u.test(s) && s===s.trim();
  return line(x.assistant,80) && line(x.recipient,200) && (x.channel==='manual'||x.channel==='copy'||x.channel==='directed'||x.channel==='open');
}
