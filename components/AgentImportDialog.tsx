"use client";
import {useEffect,useRef,useState} from 'react';
import {Layers,FolderPlus} from 'lucide-react';
import type {DesktopProjects} from '@/types/project-api';
import type {ProjectDocument} from '@/electron/project-files';
import {useEditorStore} from '@/lib/store';
import {prepareVersionChange} from '@/lib/version-session';
import AgentModal from './AgentModal';
import Dropdown from './Dropdown';
import Button from './Button';
import {useForkI18n} from './I18nProvider';

type Preview=NonNullable<Awaited<ReturnType<DesktopProjects['previewAIImport']>>>;
export default function AgentImportDialog({onClose,onImported}:{onClose:()=>void;onImported:(doc:ProjectDocument)=>Promise<void>|void}){
 const f=useForkI18n(),[preview,setPreview]=useState<Preview|null>(null),[mode,setMode]=useState<'version'|'project'>('version'),[target,setTarget]=useState(''),[busy,setBusy]=useState(true),[error,setError]=useState(''),[repeat,setRepeat]=useState(false);
 const started=useRef(false),running=useRef(false);
 useEffect(()=>{if(started.current)return;started.current=true;void window.rescriptDesktop!.projects.previewAIImport().then(value=>{if(!value){onClose();return;}setPreview(value);setTarget(value.compatibleProjects.find(p=>p.id===value.sourceProjectId)?.id??value.compatibleProjects[0]?.id??'');if(!value.compatibleProjects.length)setMode('project');}).catch(e=>setError(String(e))).finally(()=>setBusy(false));},[onClose]);
 const duplicate=mode==='version'&&preview?.compatibleProjects.find(p=>p.id===target)?.duplicate;
 const submit=async()=>{
  if(!preview||running.current)return;running.current=true;setBusy(true);setError('');
  try{
   if(useEditorStore.getState().projectId&&!await prepareVersionChange())return;
   if(mode==='version'&&target!==useEditorStore.getState().projectId){
    const jobs=window.rescriptDesktop!.jobs,listing=await window.rescriptDesktop!.projects.listVersions(target);
    const running=(await Promise.all(listing.versions.map(v=>jobs.read(target,v.id)))).filter(job=>job?.status==='running'||job?.status==='preparing');
    if(running.length){
     if(!window.confirm(f('Pause processing in the destination project before importing?')))return;
     for(const job of running)await jobs.pause(target,job!.versionId);
    }
   }
   const doc=await window.rescriptDesktop!.projects.commitAIImport(preview.token,{projectId:mode==='version'?target:undefined,allowRepeat:repeat});
   window.dispatchEvent(new Event('rescript:projects-changed'));await onImported(doc);
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{useEditorStore.setState({versionTransitioning:false});running.current=false;setBusy(false);}
 };
 return <AgentModal title={f('Import AI project')} onClose={()=>{if(!busy)onClose();}}>
  {preview&&<>
   <p className="mb-3 text-sm text-zinc-500">{preview.name}</p>
   <div className="grid grid-cols-2 gap-3">{(['version','project'] as const).map(value=><button type="button" key={value} disabled={busy||(value==='version'&&!preview.compatibleProjects.length)} aria-pressed={mode===value} onClick={()=>{setMode(value);setRepeat(false);}} className={`rounded-xl border p-4 text-left text-sm transition disabled:opacity-40 ${mode===value?'border-blue-500 bg-blue-50 dark:bg-blue-950':'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800'}`}>
    {value==='version'?<Layers size={20}/>:<FolderPlus size={20}/>}<span className="mt-2 block font-medium">{f(value==='version'?'Add version to project':'Create separate project')}</span>
   </button>)}</div>
   {mode==='version'&&<div className="mt-4"><Dropdown label={f('Project')} value={target} onChange={value=>{setTarget(value);setRepeat(false);}} options={preview.compatibleProjects.map(p=>({value:p.id,label:p.name}))}/></div>}
   {duplicate&&<label className="mt-3 flex gap-2 text-sm"><input type="checkbox" checked={repeat} onChange={e=>setRepeat(e.target.checked)}/>{f('This result was already imported. Add another version.')}</label>}
  </>}
  {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
  {busy&&!preview&&<p role="status" className="text-sm text-zinc-500">{f('Reading project…')}</p>}
  <div className="mt-4 flex justify-end"><Button disabled={busy||!preview||(mode==='version'&&!target)||(duplicate&&!repeat)} onClick={()=>void submit()}>{f(busy?'Importing…':'Import')}</Button></div>
 </AgentModal>;
}
