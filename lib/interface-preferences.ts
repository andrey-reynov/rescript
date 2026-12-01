"use client";
import {useSyncExternalStore} from 'react';

export type TimingLayout = 'below' | 'right';
const key='rescript:timing-layout';
const eventName='rescript:interface-preferences';
function read():TimingLayout {try{return localStorage.getItem(key)==='right'?'right':'below';}catch{return 'below';}}
function subscribe(notify:()=>void){window.addEventListener('storage',notify);window.addEventListener(eventName,notify);return()=>{window.removeEventListener('storage',notify);window.removeEventListener(eventName,notify);};}
/** Local display preference only; never included in project history or export. */
export function useTimingLayout(){
 const layout=useSyncExternalStore(subscribe,read,():TimingLayout=>'below');
 const setLayout=(value:TimingLayout)=>{try{localStorage.setItem(key,value);window.dispatchEvent(new Event(eventName));}catch{/* Storage may be unavailable in a restricted web session. */}};
 return [layout,setLayout] as const;
}
