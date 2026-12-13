import {validValues,type LocalSettings,type SaveSettings,type SettingsReceipt} from '../shared/local-settings.ts';
import {createManagementClient,managementValidation as v} from './management-api.ts';

const path='/api/workspace/local-settings';
const {request}=createManagementClient();
function settings(x:unknown,w:string,a:string):x is LocalSettings {
  return v.record(x)&&x.contract==='aurora.local-settings/1'&&x.workspaceId===w&&x.actorId===a&&
    validValues(x)&&v.integer(x.revision)&&(x.revision===0?x.savedAt===null:v.instant(x.savedAt));
}
export function validInput(x:unknown,w:string,a:string):x is SaveSettings {
  return v.record(x)&&Object.keys(x).length===7&&x.workspaceId===w&&x.actorId===a&&
    v.id(x.operationId)&&v.integer(x.expectedRevision)&&validValues(x);
}
function matches(x:unknown,input:SaveSettings):x is SettingsReceipt {
  return v.record(x)&&x.operationId===input.operationId&&settings(x,input.workspaceId,input.actorId)&&
    x.revision===input.expectedRevision+1&&x.assistant===input.assistant&&x.recipient===input.recipient&&x.channel===input.channel;
}
export function readSettings(w:string,a:string,signal?:AbortSignal) {
  return request(path,(x):x is LocalSettings=>settings(x,w,a),undefined,signal);
}
export function saveSettings(input:SaveSettings) {
  return request(path,(x):x is SettingsReceipt=>matches(x,input),input);
}
export async function checkSettings(input:SaveSettings) {
  const result=await request('/api/operations/'+input.operationId,(x):x is {item:SettingsReceipt|null}=>
    v.record(x)&&x.contract==='aurora.operation/1'&&x.operationId===input.operationId&&x.workspaceId===input.workspaceId&&
    (x.state==='committed'&&matches(x.item,input)||x.state==='not_found'&&x.item===null));
  return result.item;
}
