import {createContext} from 'react';
/** Exposes the existing App navigator to deeply nested source readers. */
export const ProductNavigation=createContext<((path:string)=>void)|null>(null);
