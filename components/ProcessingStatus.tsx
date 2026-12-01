"use client";
import {useState} from 'react';
import {Pause,Play} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {flushProjectAutosave} from '@/lib/autosave';
import {localizeRuntimeMessage} from '@/lib/i18n';
import {useI18n,useForkI18n} from './I18nProvider';
import Button from './Button';

/** Preparation progress is independent from whether the project has been saved. */
export default function ProcessingStatus(){
  const job=useEditorStore(s=>s.jobState),progress=useEditorStore(s=>s.progress),error=useEditorStore(s=>s.error),id=useEditorStore(s=>s.projectId);
  const [busy,setBusy]=useState(false),[failure,setFailure]=useState('');
  const f=useForkI18n(),{t}=useI18n();
  if(!job||job==='complete')return null;
  const running=job==='running'||job==='preparing';
  const fraction=progress.value===null?null:Math.min(1,Math.max(0,progress.value));
  const act=async()=>{
    const api=window.rescriptDesktop?.jobs;if(!api||!id)return;
    setBusy(true);setFailure('');
    try{await flushProjectAutosave();if(running)await api.pause(id);else{const previous=await api.read(id);if(previous)await api.start(id,previous.model,previous.language,previous.transcribe);}}
    catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
  };
  return <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 border-l border-zinc-200 pl-2 dark:border-zinc-700">
    <div className="min-w-24 max-w-64 flex-1 text-xs text-zinc-500" role="status">
      <span>{running?f(localizeRuntimeMessage(progress.message,t)):f(job==='paused'?'Paused':'Processing interrupted')}{running&&(fraction===null?' · '+f('Working…'):` · ${Math.floor(fraction*100)}%`)}</span>
      {running&&<progress aria-label={f('Processing progress')} value={fraction??undefined} max={1} className="mt-1 block h-1 w-full accent-blue-500"/>}
    </div>
    <Button disabled={busy} onClick={()=>void act()} title={!running&&error?f(localizeRuntimeMessage(error,t)):undefined}>{running?<Pause size={13}/>:<Play size={13}/ >}{f(running?'Pause':'Resume')}</Button>
    {failure&&<p role="alert" className="w-full text-red-600">{failure}</p>}
  </div>;
}
