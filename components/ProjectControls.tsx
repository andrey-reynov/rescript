"use client";
import {useI18n,useForkI18n} from "./I18nProvider";
import ProcessingStatus from './ProcessingStatus';
import {localizeRuntimeMessage} from "@/lib/i18n";
import { useEffect, useState } from 'react';
import { Save, FolderOpen, Copy, Sparkles, FolderInput, X, Pause, Play, AudioLines } from 'lucide-react';
import { useEditorStore } from '@/lib/store';
import RetranscribeSelection from './RetranscribeSelection';
import ActionMenu from './ActionMenu';
import {openAgentExport} from './AgentExportDialog';
import { flushProjectAutosave, saveProjectAs, closeCurrentProject } from '@/lib/autosave';

export default function ProjectControls({mode='status'}:{mode?:'status'|'menu'}) {
  const f=useForkI18n(); const {t}=useI18n();
  const file=useEditorStore(s=>s.videoFile);
  const state=useEditorStore(s=>s.saveState);
  const status=useEditorStore(s=>s.status);
  const silenceJob=useEditorStore(s=>s.silenceJob);
  const job=useEditorStore(s=>s.jobState);
  const error=useEditorStore(s=>s.saveError);
  const [busy,setBusy]=useState(false);
  const [actionError,setActionError]=useState<string|null>(null);
  const act=async(action:()=>Promise<void>)=>{setBusy(true);setActionError(null);try{await action();}catch(e){setActionError(e instanceof Error?e.message:'Project action failed.');}finally{setBusy(false);}};
  useEffect(()=>{
    if(mode!=='menu')return;
    const handler=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
        event.preventDefault();void act(event.shiftKey?saveProjectAs:flushProjectAutosave);
      }
    };
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
  },[mode]);
  if(!file)return null;
  if(mode==='menu')return <div className="relative"><RetranscribeSelection scope="all">{retranscribe=><ActionMenu label={f('Project actions')} actions={[
    {id:'save',label:f('Save'),icon:<Save size={14}/>,shortcut:'Ctrl/⌘ S',disabled:busy,run:()=>void act(flushProjectAutosave)},
    ...(typeof window!=='undefined'&&window.rescriptDesktop?[
     {id:'open',label:f('Open project…'),icon:<FolderInput size={14}/>,shortcut:'Ctrl/⌘ O',disabled:busy,run:()=>void act(async()=>{await flushProjectAutosave();const id=await window.rescriptDesktop!.projects.open();if(id)await useEditorStore.getState().openProject(id);})},
     {id:'save-as',label:f('Save As…'),icon:<Copy size={14}/>,shortcut:'Ctrl/⌘ Shift S',disabled:busy,run:()=>void act(saveProjectAs)},
     {id:'location',label:f('Show project location'),icon:<FolderOpen size={14}/>,disabled:busy,run:()=>void act(async()=>{await flushProjectAutosave();await window.rescriptDesktop!.projects.show(useEditorStore.getState().projectId!);})},
    ]:[]),
    {id:'close',label:f('Close Project'),icon:<X size={14}/>,disabled:busy,run:()=>void act(closeCurrentProject)},
    ...(job&&job!=='complete'?[{id:'processing',label:f(job==='running'||job==='preparing'?'Pause processing':'Resume processing'),icon:job==='running'||job==='preparing'?<Pause size={14}/>:<Play size={14}/>,disabled:busy,run:()=>void act(async()=>{await flushProjectAutosave();const s=useEditorStore.getState();if(job==='running'||job==='preparing')await window.rescriptDesktop!.jobs.pause(s.projectId!);else{const previous=await window.rescriptDesktop!.jobs.read(s.projectId!);if(previous)await window.rescriptDesktop!.jobs.start(s.projectId!,previous.model,previous.language,previous.transcribe);}})}]:[]),
    ...(silenceJob&&silenceJob.status!=='complete'?[{id:'silence-processing',label:f(silenceJob.status==='running'?'Pause detection':'Resume detection'),icon:<AudioLines size={14}/>,disabled:busy,run:()=>void act(async()=>{const id=useEditorStore.getState().projectId!;if(silenceJob.status==='running')await window.rescriptDesktop!.silence.pause(id);else await window.rescriptDesktop!.silence.start(id);})}]:[]),
    {id:'retranscribe-all',label:f('Retranscribe all'),icon:<AudioLines size={14}/>,disabled:busy||retranscribe.disabled,run:retranscribe.open},
    ...(typeof window!=='undefined'&&window.rescriptDesktop?[{id:'export-ai',label:f('Review with agent…'),icon:<Sparkles size={14}/>,disabled:status!=='ready',run:openAgentExport}]:[]),
  ]}/>}</RetranscribeSelection>{actionError&&<p role="alert" className="absolute right-0 top-full z-50 w-72 rounded bg-white p-2 text-xs text-red-600 dark:bg-zinc-900">{f(localizeRuntimeMessage(actionError,t))}</p>}</div>;
  return <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-xs">

    <span role="status" className={state==='error'?'text-red-600':'text-zinc-500'}>{state==='saved'?f('Saved'):state==='saving'?f('Saving…'):state==='error'?f('Save failed'):f('Unsaved changes · autosave within 0.5s')}</span>
    <ProcessingStatus/>
    {silenceJob&&silenceJob.status!=='complete'&&<span role="status" className="text-zinc-500">{f(silenceJob.message)} · {Math.floor(silenceJob.progress*100)}%</span>}
    {(error||actionError)&&<p role="alert" className="w-full text-red-600">{f(localizeRuntimeMessage(error||actionError,t))} {f("Your work is still open; retry saving before closing.")}</p>}
  </div>;
}
