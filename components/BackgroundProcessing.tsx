"use client";
import {useEffect,useState} from 'react';
import {Square} from 'lucide-react';
import type {ActiveProcessingJob} from '@/types/job-api';
import {localizeRuntimeMessage} from '@/lib/i18n';
import {useForkI18n,useI18n} from './I18nProvider';
import Button from './Button';

export default function BackgroundProcessing(){
  const f=useForkI18n(),{t}=useI18n();
  const [job,setJob]=useState<ActiveProcessingJob|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{
    const api=window.rescriptDesktop?.jobs;if(!api)return;
    let alive=true,sequence=0;
    const refresh=()=>{const current=++sequence;void api.active().then(value=>{if(alive&&current===sequence)setJob(value);}).catch(e=>{if(alive&&current===sequence)setError(String(e));});};
    const off=api.onChanged(refresh);refresh();return()=>{alive=false;off();};
  },[]);
  const stop=async()=>{if(!job)return;setBusy(true);setError('');try{await window.rescriptDesktop!.jobs.stopActive(job.projectId);setJob(await window.rescriptDesktop!.jobs.active());}catch(e){setError(String(e));}finally{setBusy(false);}};
  const fraction=job?.progress.value;
  return <>{job&&<aside aria-label={f('Background processing')} className="mb-4 rounded-xl border border-zinc-200 p-3 dark:border-zinc-700">
    <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="text-xs text-zinc-500">{f('Background processing')}</p><p className="truncate text-sm font-medium" title={job.name}>{job.name}</p></div><Button disabled={busy} onClick={()=>void stop()}><Square size={14}/>{f(busy?'Stopping…':'Stop processing')}</Button></div>
    <p role="status" className="mt-1 text-xs text-zinc-500">{f(localizeRuntimeMessage(job.progress.message,t))}{typeof fraction==='number'&&Number.isFinite(fraction)?` · ${Math.round(Math.max(0,Math.min(1,fraction))*100)}%`:''}</p>
    <p className="mt-1 text-xs text-zinc-500">{f('Stopping keeps completed batches. Reopen the project to resume.')}</p>
  </aside>}{error&&<p role="alert" className="mb-3 text-xs text-red-600">{f(localizeRuntimeMessage(error,t))}</p>}</>;
}
