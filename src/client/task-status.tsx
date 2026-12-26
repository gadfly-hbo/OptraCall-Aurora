import {uiText,uiLabel} from './language.ts';
import type {TaskRoot} from '../shared/root-contracts.ts';
export const taskStatusLabels:Record<TaskRoot['status'],string>={draft:'待完善',ready:'待外发',queued:'待承接',running:'外部执行中',review:'待验收',changes:'需补充',done:'已完成',terminated:'已终止'};
export function TaskStatus({item,accepted=false}:{item:TaskRoot;accepted?:boolean}){return <span className={`badge task-status task-status-${item.status}`}><i/>{item.status==='queued'&&accepted?uiText('已承接待开始'):uiLabel(taskStatusLabels[item.status])??uiText('待核对')}</span>;}
