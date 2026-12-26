import {uiLabel} from './language.ts';
import type {ReactNode} from 'react';
export function Card({title,intro,status,children}:{title:string;intro:string;status?:string;children:ReactNode}){
 return <section className="ol-card"><header><div><h2>{title}</h2><p>{intro}</p></div>{status&&<span className="badge subtle">{uiLabel(status)}</span>}</header><div>{children}</div></section>;
}
export function Row({name,text,state}:{name:string;text:string;state:ReactNode}){
 return <div className="ol-row"><div><strong>{name}</strong><p>{text}</p></div><div>{uiLabel(state)}</div></div>;
}
