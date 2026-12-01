"use client";
import {useEffect,useRef,useState} from 'react';
import {Copy,FolderInput,Pencil,Trash2,Sparkles,Layers} from 'lucide-react';
import {useEditorStore} from '@/lib/store';
import {applyTimelineVersion,forgetVersionHistory,prepareVersionChange} from '@/lib/version-session';
import type {DesktopProjects} from '@/types/project-api';
import Dropdown from './Dropdown';
import Button from './Button';
import AgentModal from './AgentModal';
import AgentImportDialog from './AgentImportDialog';
import {useForkI18n} from './I18nProvider';

type Listing=Awaited<ReturnType<DesktopProjects['listVersions']>>;
type Preview=NonNullable<Awaited<ReturnType<DesktopProjects['previewProjectVersions']>>>;
export default function TimelineVersions(){
 const f=useForkI18n(),id=useEditorStore(s=>s.projectId),active=useEditorStore(s=>s.activeVersionId),status=useEditorStore(s=>s.status);
 const [listing,setListing]=useState<Listing|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [editing,setEditing]=useState<'create'|'rename'|null>(null),[name,setName]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[selected,setSelected]=useState<string[]>([]),[importAI,setImportAI]=useState(false);
 const running=useRef(false),api=typeof window!=='undefined'?window.rescriptDesktop?.projects:undefined;
 useEffect(()=>{
  if(!id||!api)return;let disposed=false;
  const load=()=>void api.listVersions(id).then(value=>{if(!disposed)setListing(value);}).catch(e=>{if(!disposed)setError(String(e));});
  load();window.addEventListener('rescript:version-changed',load);return()=>{disposed=true;window.removeEventListener('rescript:version-changed',load);};
 },[id,active,api]);
 if(!id||!api)return null;
 const act=async(fn:()=>Promise<void>)=>{
  if(running.current)return;running.current=true;setBusy(true);setError('');
  try{await fn();setListing(await api.listVersions(id));}catch(e){setError(e instanceof Error?e.message:String(e));}
  finally{useEditorStore.setState({versionTransitioning:false});running.current=false;setBusy(false);}
 };
 const current=active??listing?.activeVersionId??'original',versions=listing?.versions??[];
 const change=(value:string)=>{
  if(value==='@create'||value==='@rename'){setName(value==='@rename'?versions.find(v=>v.id===current)?.name??'':`${versions.find(v=>v.id===current)?.name??'Original'} copy`);setEditing(value==='@create'?'create':'rename');return;}
  if(value==='@agent'){setImportAI(true);return;}
  void act(async()=>{
   if(value==='@delete'){
    if(!window.confirm(f('Delete this timeline version? Shared media and other versions will remain.')))return;
    if(!await prepareVersionChange())return;
    const doc=await api.deleteVersion(id,current);forgetVersionHistory(current);applyTimelineVersion(doc);return;
   }
   if(value==='@import'){
    const result=await api.previewProjectVersions(id);if(result){setPreview(result);setSelected(result.entries.filter(e=>e.compatible).map(e=>e.id));}return;
   }
   if(value!==current&&await prepareVersionChange())applyTimelineVersion(await api.selectVersion(id,value));
  });
 };
 return <div className="relative min-w-0 max-w-48">
  <Dropdown variant="button" label={f('Timeline version')} value={current} disabled={busy||status==='exporting'} options={[
   ...versions.map(v=>({value:v.id,label:v.name,group:f('Versions'),icon:<Layers size={13}/>})),
   {value:'@create',label:f('Create version…'),group:f('Manage versions'),icon:<Copy size={13}/>},
   {value:'@rename',label:f('Rename version…'),group:f('Manage versions'),icon:<Pencil size={13}/>},
   {value:'@import',label:f('Add versions from projects…'),group:f('Import'),icon:<FolderInput size={13}/>},
   {value:'@agent',label:f('Import AI project…'),group:f('Import'),icon:<Sparkles size={13}/>},
   {value:'@delete',label:f('Delete version…'),group:f('Manage'),icon:<Trash2 size={13}/>,disabled:versions.length<2},
  ]} onChange={change}/>
  {error&&<p role="alert" className="absolute right-0 top-full z-50 w-72 rounded-lg border bg-white p-3 text-xs text-red-600 dark:bg-zinc-900">{error}<Button onClick={()=>setError('')}>{f('Close')}</Button></p>}
  {editing&&<AgentModal title={f(editing==='create'?'Create version':'Rename version')} onClose={()=>{if(!busy)setEditing(null);}}>
   <form onSubmit={e=>{e.preventDefault();void act(async()=>{
    if(!name.trim())return;
    if(!await prepareVersionChange())return;
    const doc=editing==='create'?await api.createVersion(id,name.trim()):await api.renameVersion(id,current,name.trim());
    applyTimelineVersion(doc);setEditing(null);
   });}}>
    <label className="block text-xs text-zinc-500">{f('Version name')}<input autoFocus maxLength={120} value={name} onChange={e=>setName(e.target.value)} className="my-2 w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:text-zinc-100"/></label>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="mt-3 flex justify-end"><Button type="submit" disabled={busy||!name.trim()}>{f(busy?'Saving…':'Save')}</Button></div>
   </form>
  </AgentModal>}
  {preview&&<AgentModal title={f('Add versions from projects')} onClose={()=>{if(!busy)setPreview(null);}}>
   <div className="max-h-[45vh] overflow-y-auto">{preview.entries.map(entry=><label key={entry.id} className="my-2 flex items-start gap-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-700">
    <input type="checkbox" disabled={!entry.compatible||busy} checked={selected.includes(entry.id)} onChange={e=>setSelected(e.target.checked?[...selected,entry.id]:selected.filter(id=>id!==entry.id))}/>
    <span><span className="block font-medium">{entry.name}</span><span className="text-xs text-zinc-500">{entry.sourceProjectName}</span>{entry.error&&<span className="block text-xs text-red-600">{entry.error}</span>}</span>
   </label>)}</div>
   {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
   <div className="mt-3 flex justify-end"><Button disabled={busy||!selected.length} onClick={()=>void act(async()=>{if(!await prepareVersionChange())return;applyTimelineVersion(await api.commitProjectVersions(id,preview.token,selected));setPreview(null);})}>{f(busy?'Importing…':'Add versions')}</Button></div>
  </AgentModal>}
  {importAI&&<AgentImportDialog onClose={()=>setImportAI(false)} onImported={async doc=>{if(doc.id===id)applyTimelineVersion(doc);else await useEditorStore.getState().openProject(doc.id);setImportAI(false);}}/>}
 </div>;
}
