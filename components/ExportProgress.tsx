"use client";
import {useEffect,useRef,useState} from 'react';
import {useForkI18n} from './I18nProvider';
export default function ExportProgress({stage,progress}:{stage:string;progress:number|null}){
  const f=useForkI18n(),root=useRef<HTMLDivElement>(null),[seconds,setSeconds]=useState(0);
  useEffect(()=>{root.current?.scrollIntoView({block:'nearest'});const start=Date.now();const timer=setInterval(()=>setSeconds(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer);},[]);
  const value=progress===null||!Number.isFinite(progress)?null:Math.max(0,Math.min(1,progress));
  return <div ref={root} className="sticky top-0 z-10 mb-4 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
    <div role="status" className="mb-2 flex items-center justify-between gap-3 text-sm"><span>{f(stage)}</span><span className="tabular-nums">{value===null?f('Working…'):`${Math.floor(value*100)}%`}</span></div>
    <div role="progressbar" aria-label={f('Export progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value===null?undefined:Math.floor(value*100)} aria-valuetext={f(stage)} className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"><div className={`h-full rounded-full bg-blue-500 ${value===null?'w-full animate-pulse':'transition-[width]'}`} style={value===null?undefined:{width:`${value*100}%`}}/></div>
    <p className="mt-2 text-xs text-zinc-500">{f('Elapsed: {seconds}s',{seconds})} · {f(value===null?'Percentage is unavailable for this stage.':'Progress applies to the current stage.')}</p>
  </div>;
}
